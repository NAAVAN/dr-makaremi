import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import type { MediaSlotKey } from '@makaremi/shared';
import { getNeonSql, isNeonDatabaseConfigured } from '@/lib/commerce/db';

export const STUDIO_UPLOAD_CHUNK_BYTES = 2 * 1024 * 1024; // 2 MiB raw binary (~2.67 MB base64 JSON, well below Vercel 4.5 MB limit)
export const MAX_SINGLE_CHUNK_BYTES = Math.floor(2.75 * 1024 * 1024);
export const MAX_STUDIO_UPLOAD_CHUNKS = 2000; // Up to ~4 GB theoretical chunked stream ceiling
const BLOB_PROMOTE_MAX_BYTES = 24 * 1024 * 1024; // Files > 24 MB use direct client Vercel Blob upload when token is configured

export interface StoredBinaryAssetMeta {
  assetId: string;
  slot: MediaSlotKey;
  fileName: string;
  safeFileName: string;
  mimeType: string;
  totalBytes: number;
  originalSizeBytes: number;
  chunkCount: number;
  sha256Hex: string | null;
  width: number | null;
  height: number | null;
  wasConvertedToWebP: boolean;
  storageBackend: 'vercel_blob' | 'neon_chunks' | 'local_fs';
  externalBlobUrl: string | null;
  status: 'uploading' | 'ready';
  createdAt: string;
}

let studioAssetsSchemaReady = false;

function getLocalAssetsRoot(): string {
  const candidates = [
    path.join(process.cwd(), '.data', 'studio-assets'),
    path.join(os.tmpdir(), 'makaremi-studio-assets'),
  ];
  for (const dir of candidates) {
    try {
      fs.mkdirSync(dir, { recursive: true });
      return dir;
    } catch {
      // Fall through to serverless /tmp
    }
  }
  return path.join(os.tmpdir(), 'makaremi-studio-assets');
}

export function sanitiseAssetFileName(rawName: string): string {
  const base = path.basename(rawName || 'asset.bin').trim();
  const extMatch = /\.([a-zA-Z0-9]{1,8})$/.exec(base);
  const ext = extMatch ? `.${extMatch[1].toLowerCase()}` : '';
  const stem = (ext ? base.slice(0, -ext.length) : base)
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-zA-Z0-9._\u0600-\u06FF-]+/g, '-')
    .replace(/-+/g, '-')
    .replace(/^-|-$/g, '')
    .slice(0, 64);

  const asciiStem = stem.replace(/[^\x20-\x7E]/g, '').replace(/[^a-zA-Z0-9._-]+/g, '-').replace(/^-|-$/g, '');
  return `${asciiStem || 'makaremi-asset'}${ext}`;
}

export function buildPublicAssetUrl(assetId: string, safeFileName: string): string {
  return `/api/assets/${encodeURIComponent(assetId)}/${encodeURIComponent(safeFileName)}`;
}

export async function ensureStudioAssetsSchema(): Promise<void> {
  if (studioAssetsSchemaReady || !isNeonDatabaseConfigured()) return;
  const sql = getNeonSql();

  await sql`
    CREATE TABLE IF NOT EXISTS cms_binary_assets (
      asset_id TEXT PRIMARY KEY,
      slot TEXT NOT NULL,
      file_name TEXT NOT NULL,
      safe_file_name TEXT NOT NULL,
      mime_type TEXT NOT NULL,
      total_bytes INTEGER NOT NULL,
      original_size_bytes INTEGER NOT NULL DEFAULT 0,
      chunk_count INTEGER NOT NULL DEFAULT 0,
      sha256_hex TEXT,
      width INTEGER,
      height INTEGER,
      was_converted_webp BOOLEAN NOT NULL DEFAULT FALSE,
      storage_backend TEXT NOT NULL DEFAULT 'neon_chunks',
      external_blob_url TEXT,
      status TEXT NOT NULL DEFAULT 'uploading',
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    )
  `;

  await sql`
    CREATE TABLE IF NOT EXISTS cms_binary_asset_chunks (
      asset_id TEXT NOT NULL REFERENCES cms_binary_assets(asset_id) ON DELETE CASCADE,
      chunk_index INTEGER NOT NULL,
      chunk_b64 TEXT NOT NULL,
      byte_length INTEGER NOT NULL,
      PRIMARY KEY (asset_id, chunk_index)
    )
  `;

  studioAssetsSchemaReady = true;
}

export function verifyBinaryMagicHeader(
  headerBuf: Buffer,
  mimeType: string
): { ok: true } | { ok: false; error: string } {
  const mimeLower = (mimeType || '').toLowerCase();
  if (
    mimeLower.includes('svg') ||
    mimeLower.includes('html') ||
    mimeLower.includes('javascript') ||
    mimeLower.includes('ecmascript')
  ) {
    return { ok: false, error: 'Executable, HTML, or SVG content is blocked by Media Gatekeeper' };
  }

  if (headerBuf.length < 4) {
    return { ok: false, error: 'Uploaded binary file is empty or truncated' };
  }

  const hex = headerBuf.subarray(0, 12).toString('hex').toLowerCase();
  const ascii4 = headerBuf.subarray(0, 4).toString('ascii');

  if (mimeLower.startsWith('image/')) {
    const isWebP = ascii4 === 'RIFF' && headerBuf.length >= 12 && headerBuf.subarray(8, 12).toString('ascii') === 'WEBP';
    const isJpeg = hex.startsWith('ffd8ff');
    const isPng = hex.startsWith('89504e47');
    const isTiff = hex.startsWith('49492a00') || hex.startsWith('4d4d002a');
    if (!isWebP && !isJpeg && !isPng && !isTiff) {
      return { ok: false, error: 'Image magic-byte header verification failed' };
    }
  } else if (mimeLower === 'application/pdf') {
    if (!ascii4.startsWith('%PDF')) {
      return { ok: false, error: 'PDF header signature (%PDF) missing' };
    }
  } else if (
    mimeLower === 'application/vnd.openxmlformats-officedocument.wordprocessingml.document'
  ) {
    // .docx is a ZIP container starting with PK\x03\x04
    if (!hex.startsWith('504b0304')) {
      return { ok: false, error: 'DOCX archive header signature (PK) missing' };
    }
  } else if (mimeLower === 'application/msword') {
    // Legacy .doc OLE2 Compound Document D0CF11E0
    if (!hex.startsWith('d0cf11e0')) {
      return { ok: false, error: 'DOC Compound File header signature missing' };
    }
  }

  return { ok: true };
}

async function tryPromoteToVercelBlob(
  assetId: string,
  safeFileName: string,
  mimeType: string,
  fullBuffer: Buffer
): Promise<string | null> {
  const token = (process.env.BLOB_READ_WRITE_TOKEN || '').trim();
  if (!token) return null;

  try {
    const pathname = `studio/${assetId}/${safeFileName}`;
    const res = await fetch(`https://blob.vercel-storage.com/${pathname}`, {
      method: 'PUT',
      headers: {
        Authorization: `Bearer ${token}`,
        'x-api-version': '7',
        'x-content-type': mimeType,
        'x-add-random-suffix': '0',
        'x-cache-control-max-age': '31536000',
      },
      body: new Uint8Array(fullBuffer),
    });
    if (!res.ok) return null;
    const json = (await res.json()) as { url?: string };
    return typeof json?.url === 'string' && json.url.startsWith('https://') ? json.url : null;
  } catch {
    return null;
  }
}

export async function initChunkedAssetUpload(input: {
  slot: MediaSlotKey;
  fileName: string;
  mimeType: string;
  totalBytes: number;
  originalSizeBytes?: number;
  width?: number;
  height?: number;
  wasConvertedToWebP?: boolean;
}): Promise<{ assetId: string; safeFileName: string; chunkSizeBytes: number }> {
  const rand = crypto.randomBytes(5).toString('hex');
  const assetId = `ast_${Date.now().toString(36)}_${rand}`;
  const safeFileName = sanitiseAssetFileName(input.fileName);
  const nowIso = new Date().toISOString();

  if (isNeonDatabaseConfigured()) {
    await ensureStudioAssetsSchema();
    const sql = getNeonSql();
    await sql`
      INSERT INTO cms_binary_assets (
        asset_id, slot, file_name, safe_file_name, mime_type,
        total_bytes, original_size_bytes, width, height,
        was_converted_webp, storage_backend, status
      ) VALUES (
        ${assetId},
        ${input.slot},
        ${input.fileName},
        ${safeFileName},
        ${input.mimeType},
        ${input.totalBytes},
        ${input.originalSizeBytes ?? input.totalBytes},
        ${input.width ?? null},
        ${input.height ?? null},
        ${Boolean(input.wasConvertedToWebP)},
        'neon_chunks',
        'uploading'
      )
    `;
  } else {
    const assetDir = path.join(getLocalAssetsRoot(), assetId);
    fs.mkdirSync(assetDir, { recursive: true });
    const meta: StoredBinaryAssetMeta = {
      assetId,
      slot: input.slot,
      fileName: input.fileName,
      safeFileName,
      mimeType: input.mimeType,
      totalBytes: input.totalBytes,
      originalSizeBytes: input.originalSizeBytes ?? input.totalBytes,
      chunkCount: 0,
      sha256Hex: null,
      width: input.width ?? null,
      height: input.height ?? null,
      wasConvertedToWebP: Boolean(input.wasConvertedToWebP),
      storageBackend: 'local_fs',
      externalBlobUrl: null,
      status: 'uploading',
      createdAt: nowIso,
    };
    fs.writeFileSync(path.join(assetDir, 'meta.json'), JSON.stringify(meta, null, 2), 'utf8');
  }

  return {
    assetId,
    safeFileName,
    chunkSizeBytes: STUDIO_UPLOAD_CHUNK_BYTES,
  };
}

export async function appendAssetChunk(input: {
  assetId: string;
  chunkIndex: number;
  chunkBase64: string;
}): Promise<{ ok: true; byteLength: number } | { ok: false; error: string }> {
  if (!/^ast_[a-z0-9_]+$/i.test(input.assetId)) {
    return { ok: false, error: 'Invalid assetId format' };
  }
  if (!Number.isInteger(input.chunkIndex) || input.chunkIndex < 0 || input.chunkIndex > MAX_STUDIO_UPLOAD_CHUNKS) {
    return { ok: false, error: 'Invalid chunkIndex' };
  }

  const cleanB64 = input.chunkBase64.replace(/^data:[^;]+;base64,/, '').trim();
  const buf = Buffer.from(cleanB64, 'base64');
  if (buf.length === 0 || buf.length > MAX_SINGLE_CHUNK_BYTES) {
    return { ok: false, error: `Chunk byte length (${buf.length}) out of allowed bounds` };
  }

  if (isNeonDatabaseConfigured()) {
    await ensureStudioAssetsSchema();
    const sql = getNeonSql();
    const existsRows = (await sql`
      SELECT mime_type FROM cms_binary_assets WHERE asset_id = ${input.assetId} LIMIT 1
    `) as Array<{ mime_type: string }>;
    if (!existsRows.length) {
      return { ok: false, error: 'Upload session not found' };
    }
    if (input.chunkIndex === 0) {
      const magic = verifyBinaryMagicHeader(buf, existsRows[0].mime_type);
      if (!magic.ok) return magic;
    }
    await sql`
      INSERT INTO cms_binary_asset_chunks (asset_id, chunk_index, chunk_b64, byte_length)
      VALUES (${input.assetId}, ${input.chunkIndex}, ${cleanB64}, ${buf.length})
      ON CONFLICT (asset_id, chunk_index) DO UPDATE SET
        chunk_b64 = EXCLUDED.chunk_b64,
        byte_length = EXCLUDED.byte_length
    `;
  } else {
    const assetDir = path.join(getLocalAssetsRoot(), input.assetId);
    const metaPath = path.join(assetDir, 'meta.json');
    if (!fs.existsSync(metaPath)) {
      return { ok: false, error: 'Local upload session not found' };
    }
    const meta = JSON.parse(fs.readFileSync(metaPath, 'utf8')) as StoredBinaryAssetMeta;
    if (input.chunkIndex === 0) {
      const magic = verifyBinaryMagicHeader(buf, meta.mimeType);
      if (!magic.ok) return magic;
    }
    fs.writeFileSync(path.join(assetDir, `chunk_${String(input.chunkIndex).padStart(4, '0')}.bin`), buf);
  }

  return { ok: true, byteLength: buf.length };
}

export async function completeChunkedAssetUpload(input: {
  assetId: string;
  expectedChunks: number;
  maxPolicyBytes: number;
}): Promise<
  | { ok: true; meta: StoredBinaryAssetMeta; publicUrl: string }
  | { ok: false; error: string }
> {
  if (!/^ast_[a-z0-9_]+$/i.test(input.assetId)) {
    return { ok: false, error: 'Invalid assetId format' };
  }

  if (isNeonDatabaseConfigured()) {
    await ensureStudioAssetsSchema();
    const sql = getNeonSql();
    const metaRows = (await sql`
      SELECT * FROM cms_binary_assets WHERE asset_id = ${input.assetId} LIMIT 1
    `) as Array<Record<string, unknown>>;
    if (!metaRows.length) {
      return { ok: false, error: 'Upload session not found' };
    }
    const row = metaRows[0];
    const chunkMetaRows = (await sql`
      SELECT chunk_index, byte_length
      FROM cms_binary_asset_chunks
      WHERE asset_id = ${input.assetId}
      ORDER BY chunk_index ASC
    `) as Array<{ chunk_index: number; byte_length: number }>;

    if (chunkMetaRows.length !== input.expectedChunks || chunkMetaRows.length === 0) {
      return {
        ok: false,
        error: `Expected ${input.expectedChunks} chunks, received ${chunkMetaRows.length}`,
      };
    }

    let assembledBytes = 0;
    for (let i = 0; i < chunkMetaRows.length; i++) {
      if (Number(chunkMetaRows[i].chunk_index) !== i) {
        return { ok: false, error: `Missing chunk sequence at index ${i}` };
      }
      assembledBytes += Number(chunkMetaRows[i].byte_length || 0);
    }

    if (assembledBytes > input.maxPolicyBytes) {
      await sql`DELETE FROM cms_binary_assets WHERE asset_id = ${input.assetId}`;
      return { ok: false, error: `Assembled file exceeds ${input.maxPolicyBytes} byte policy ceiling` };
    }

    const mimeType = String(row.mime_type || 'application/octet-stream');
    const safeFileName = String(row.safe_file_name || 'asset.bin');
    const hash = crypto.createHash('sha256');
    const shouldCollectForBlob =
      Boolean((process.env.BLOB_READ_WRITE_TOKEN || '').trim()) &&
      assembledBytes <= BLOB_PROMOTE_MAX_BYTES;
    const buffersForBlob: Buffer[] = [];
    let verifiedTotalBytes = 0;

    // Stream chunk-by-chunk in small batches to avoid RAM spikes on multi-hour voice recordings
    const BATCH_SIZE = 4;
    for (let startIdx = 0; startIdx < chunkMetaRows.length; startIdx += BATCH_SIZE) {
      const endIdx = Math.min(chunkMetaRows.length - 1, startIdx + BATCH_SIZE - 1);
      const batchRows = (await sql`
        SELECT chunk_index, chunk_b64
        FROM cms_binary_asset_chunks
        WHERE asset_id = ${input.assetId}
          AND chunk_index >= ${startIdx}
          AND chunk_index <= ${endIdx}
        ORDER BY chunk_index ASC
      `) as Array<{ chunk_index: number; chunk_b64: string }>;

      for (const bRow of batchRows) {
        const buf = Buffer.from(bRow.chunk_b64, 'base64');
        if (Number(bRow.chunk_index) === 0) {
          const magic = verifyBinaryMagicHeader(buf, mimeType);
          if (!magic.ok) {
            await sql`DELETE FROM cms_binary_assets WHERE asset_id = ${input.assetId}`;
            return magic;
          }
        }
        verifiedTotalBytes += buf.length;
        hash.update(buf);
        if (shouldCollectForBlob) {
          buffersForBlob.push(buf);
        }
      }
    }

    if (verifiedTotalBytes > input.maxPolicyBytes) {
      await sql`DELETE FROM cms_binary_assets WHERE asset_id = ${input.assetId}`;
      return { ok: false, error: `Assembled file exceeds ${input.maxPolicyBytes} byte policy ceiling` };
    }

    const sha256Hex = hash.digest('hex');
    const blobUrl = shouldCollectForBlob
      ? await tryPromoteToVercelBlob(input.assetId, safeFileName, mimeType, Buffer.concat(buffersForBlob))
      : null;
    const backend: StoredBinaryAssetMeta['storageBackend'] = blobUrl ? 'vercel_blob' : 'neon_chunks';

    await sql`
      UPDATE cms_binary_assets
      SET
        total_bytes = ${verifiedTotalBytes},
        chunk_count = ${chunkMetaRows.length},
        sha256_hex = ${sha256Hex},
        storage_backend = ${backend},
        external_blob_url = ${blobUrl},
        status = 'ready'
      WHERE asset_id = ${input.assetId}
    `;

    // If promoted to Vercel Blob CDN, free chunk rows in Postgres while keeping metadata row
    if (blobUrl) {
      await sql`DELETE FROM cms_binary_asset_chunks WHERE asset_id = ${input.assetId}`;
    }

    const meta: StoredBinaryAssetMeta = {
      assetId: input.assetId,
      slot: String(row.slot) as MediaSlotKey,
      fileName: String(row.file_name),
      safeFileName,
      mimeType,
      totalBytes: verifiedTotalBytes,
      originalSizeBytes: Number(row.original_size_bytes || verifiedTotalBytes),
      chunkCount: chunkMetaRows.length,
      sha256Hex,
      width: row.width !== null && row.width !== undefined ? Number(row.width) : null,
      height: row.height !== null && row.height !== undefined ? Number(row.height) : null,
      wasConvertedToWebP: Boolean(row.was_converted_webp),
      storageBackend: backend,
      externalBlobUrl: blobUrl,
      status: 'ready',
      createdAt: new Date(String(row.created_at)).toISOString(),
    };

    return {
      ok: true,
      meta,
      publicUrl: buildPublicAssetUrl(input.assetId, safeFileName),
    };
  }

  // Local filesystem fallback (streaming sequential assembly — zero giant RAM spike)
  const assetDir = path.join(getLocalAssetsRoot(), input.assetId);
  const metaPath = path.join(assetDir, 'meta.json');
  if (!fs.existsSync(metaPath)) {
    return { ok: false, error: 'Local upload session not found' };
  }
  const meta = JSON.parse(fs.readFileSync(metaPath, 'utf8')) as StoredBinaryAssetMeta;
  const assembledPath = path.join(assetDir, 'payload.bin');
  const hash = crypto.createHash('sha256');
  let totalLocalBytes = 0;

  const outFd = fs.openSync(assembledPath, 'w');
  try {
    for (let i = 0; i < input.expectedChunks; i++) {
      const chunkPath = path.join(assetDir, `chunk_${String(i).padStart(4, '0')}.bin`);
      if (!fs.existsSync(chunkPath)) {
        fs.closeSync(outFd);
        fs.rmSync(assembledPath, { force: true });
        return { ok: false, error: `Missing local chunk at index ${i}` };
      }
      const chunkBuf = fs.readFileSync(chunkPath);
      if (i === 0) {
        const magic = verifyBinaryMagicHeader(chunkBuf, meta.mimeType);
        if (!magic.ok) {
          fs.closeSync(outFd);
          fs.rmSync(assetDir, { recursive: true, force: true });
          return magic;
        }
      }
      totalLocalBytes += chunkBuf.length;
      if (totalLocalBytes > input.maxPolicyBytes) {
        fs.closeSync(outFd);
        fs.rmSync(assetDir, { recursive: true, force: true });
        return { ok: false, error: `Assembled file exceeds ${input.maxPolicyBytes} byte policy ceiling` };
      }
      hash.update(chunkBuf);
      fs.writeSync(outFd, chunkBuf);
    }
  } finally {
    try {
      fs.closeSync(outFd);
    } catch {
      // already closed on error path
    }
  }

  const sha256Hex = hash.digest('hex');
  const blobUrl =
    Boolean((process.env.BLOB_READ_WRITE_TOKEN || '').trim()) && totalLocalBytes <= BLOB_PROMOTE_MAX_BYTES
      ? await tryPromoteToVercelBlob(
          input.assetId,
          meta.safeFileName,
          meta.mimeType,
          fs.readFileSync(assembledPath)
        )
      : null;

  for (let i = 0; i < input.expectedChunks; i++) {
    const chunkPath = path.join(assetDir, `chunk_${String(i).padStart(4, '0')}.bin`);
    if (fs.existsSync(chunkPath)) fs.unlinkSync(chunkPath);
  }

  const updatedMeta: StoredBinaryAssetMeta = {
    ...meta,
    totalBytes: totalLocalBytes,
    chunkCount: input.expectedChunks,
    sha256Hex,
    storageBackend: blobUrl ? 'vercel_blob' : 'local_fs',
    externalBlobUrl: blobUrl,
    status: 'ready',
  };
  fs.writeFileSync(metaPath, JSON.stringify(updatedMeta, null, 2), 'utf8');

  return {
    ok: true,
    meta: updatedMeta,
    publicUrl: buildPublicAssetUrl(input.assetId, meta.safeFileName),
  };
}

export async function getStoredBinaryAsset(
  assetId: string,
  includeBuffer: boolean
): Promise<{ meta: StoredBinaryAssetMeta; buffer?: Buffer } | null> {
  if (!/^ast_[a-z0-9_]+$/i.test(assetId)) return null;

  // Check local filesystem cache first (fast dev/CI path)
  const localDir = path.join(getLocalAssetsRoot(), assetId);
  const localMetaPath = path.join(localDir, 'meta.json');
  if (fs.existsSync(localMetaPath)) {
    try {
      const meta = JSON.parse(fs.readFileSync(localMetaPath, 'utf8')) as StoredBinaryAssetMeta;
      if (meta.status !== 'ready') return null;
      if (!includeBuffer || meta.externalBlobUrl) {
        return { meta };
      }
      const payloadPath = path.join(localDir, 'payload.bin');
      if (fs.existsSync(payloadPath)) {
        return { meta, buffer: fs.readFileSync(payloadPath) };
      }
    } catch {
      // Fall through to Neon
    }
  }

  if (!isNeonDatabaseConfigured()) return null;

  await ensureStudioAssetsSchema();
  const sql = getNeonSql();
  const rows = (await sql`
    SELECT * FROM cms_binary_assets
    WHERE asset_id = ${assetId} AND status = 'ready'
    LIMIT 1
  `) as Array<Record<string, unknown>>;

  if (!rows.length) return null;
  const row = rows[0];
  const meta: StoredBinaryAssetMeta = {
    assetId: String(row.asset_id),
    slot: String(row.slot) as MediaSlotKey,
    fileName: String(row.file_name),
    safeFileName: String(row.safe_file_name),
    mimeType: String(row.mime_type),
    totalBytes: Number(row.total_bytes || 0),
    originalSizeBytes: Number(row.original_size_bytes || 0),
    chunkCount: Number(row.chunk_count || 0),
    sha256Hex: row.sha256_hex ? String(row.sha256_hex) : null,
    width: row.width !== null && row.width !== undefined ? Number(row.width) : null,
    height: row.height !== null && row.height !== undefined ? Number(row.height) : null,
    wasConvertedToWebP: Boolean(row.was_converted_webp),
    storageBackend: String(row.storage_backend || 'neon_chunks') as StoredBinaryAssetMeta['storageBackend'],
    externalBlobUrl: row.external_blob_url ? String(row.external_blob_url) : null,
    status: 'ready',
    createdAt: new Date(String(row.created_at)).toISOString(),
  };

  if (!includeBuffer || meta.externalBlobUrl) {
    return { meta };
  }

  const chunkRows = (await sql`
    SELECT chunk_b64
    FROM cms_binary_asset_chunks
    WHERE asset_id = ${assetId}
    ORDER BY chunk_index ASC
  `) as Array<{ chunk_b64: string }>;

  if (!chunkRows.length) return null;
  const buffer = Buffer.concat(chunkRows.map((c) => Buffer.from(c.chunk_b64, 'base64')));
  return { meta, buffer };
}

/**
 * Memory-safe byte-range reader for 206 Partial Content audio/PDF streaming.
 * Reads ONLY the exact byte slice from local FS or ONLY the overlapping 1–2 chunks from Neon Postgres.
 */
export async function getStoredBinaryAssetRange(
  assetId: string,
  meta: StoredBinaryAssetMeta,
  startByte: number,
  endByte: number
): Promise<Buffer | null> {
  if (!/^ast_[a-z0-9_]+$/i.test(assetId)) return null;
  const clampedStart = Math.max(0, startByte);
  const clampedEnd = Math.min(meta.totalBytes - 1, endByte);
  if (clampedEnd < clampedStart) return null;
  const wantedLen = clampedEnd - clampedStart + 1;

  // Local FS direct file slice (O(1) seek, never reads entire file)
  const localDir = path.join(getLocalAssetsRoot(), assetId);
  const payloadPath = path.join(localDir, 'payload.bin');
  if (fs.existsSync(payloadPath)) {
    const fd = fs.openSync(payloadPath, 'r');
    try {
      const out = Buffer.alloc(wantedLen);
      const bytesRead = fs.readSync(fd, out, 0, wantedLen, clampedStart);
      return out.subarray(0, bytesRead);
    } finally {
      fs.closeSync(fd);
    }
  }

  if (!isNeonDatabaseConfigured()) return null;

  await ensureStudioAssetsSchema();
  const sql = getNeonSql();
  const indexRows = (await sql`
    SELECT chunk_index, byte_length
    FROM cms_binary_asset_chunks
    WHERE asset_id = ${assetId}
    ORDER BY chunk_index ASC
  `) as Array<{ chunk_index: number; byte_length: number }>;

  if (!indexRows.length) return null;

  let cursor = 0;
  const overlapping: Array<{ chunkIndex: number; chunkStart: number; chunkEnd: number }> = [];
  for (const r of indexRows) {
    const len = Number(r.byte_length || 0);
    const cStart = cursor;
    const cEnd = cursor + len - 1;
    if (cEnd >= clampedStart && cStart <= clampedEnd) {
      overlapping.push({ chunkIndex: Number(r.chunk_index), chunkStart: cStart, chunkEnd: cEnd });
    }
    cursor += len;
    if (cStart > clampedEnd) break;
  }

  if (!overlapping.length) return null;
  const firstIdx = overlapping[0].chunkIndex;
  const lastIdx = overlapping[overlapping.length - 1].chunkIndex;

  const dataRows = (await sql`
    SELECT chunk_index, chunk_b64
    FROM cms_binary_asset_chunks
    WHERE asset_id = ${assetId}
      AND chunk_index >= ${firstIdx}
      AND chunk_index <= ${lastIdx}
    ORDER BY chunk_index ASC
  `) as Array<{ chunk_index: number; chunk_b64: string }>;

  const chunkMap = new Map<number, Buffer>();
  for (const row of dataRows) {
    chunkMap.set(Number(row.chunk_index), Buffer.from(row.chunk_b64, 'base64'));
  }

  const slices: Buffer[] = [];
  for (const span of overlapping) {
    const buf = chunkMap.get(span.chunkIndex);
    if (!buf) continue;
    const localStart = Math.max(0, clampedStart - span.chunkStart);
    const localEnd = Math.min(buf.length - 1, clampedEnd - span.chunkStart);
    if (localEnd >= localStart) {
      slices.push(buf.subarray(localStart, localEnd + 1));
    }
  }

  return slices.length ? Buffer.concat(slices) : null;
}

/**
 * Creates a chunk-by-chunk ReadableStream for full 200 OK downloads without loading multi-hour recordings into RAM.
 */
export function createStoredBinaryAssetStream(
  assetId: string,
  meta: StoredBinaryAssetMeta
): ReadableStream<Uint8Array> {
  const localDir = path.join(getLocalAssetsRoot(), assetId);
  const payloadPath = path.join(localDir, 'payload.bin');

  if (fs.existsSync(payloadPath)) {
    const nodeStream = fs.createReadStream(payloadPath, { highWaterMark: 512 * 1024 });
    return new ReadableStream<Uint8Array>({
      start(controller) {
        nodeStream.on('data', (chunk) => {
          controller.enqueue(new Uint8Array(typeof chunk === 'string' ? Buffer.from(chunk) : chunk));
        });
        nodeStream.on('end', () => controller.close());
        nodeStream.on('error', (err) => controller.error(err));
      },
      cancel() {
        nodeStream.destroy();
      },
    });
  }

  let nextChunkIndex = 0;
  const totalChunks = Math.max(1, meta.chunkCount || 1);
  return new ReadableStream<Uint8Array>({
    async pull(controller) {
      if (nextChunkIndex >= totalChunks || !isNeonDatabaseConfigured()) {
        controller.close();
        return;
      }
      try {
        await ensureStudioAssetsSchema();
        const sql = getNeonSql();
        const rows = (await sql`
          SELECT chunk_b64
          FROM cms_binary_asset_chunks
          WHERE asset_id = ${assetId} AND chunk_index = ${nextChunkIndex}
          LIMIT 1
        `) as Array<{ chunk_b64: string }>;
        nextChunkIndex++;
        if (!rows.length) {
          controller.close();
          return;
        }
        controller.enqueue(new Uint8Array(Buffer.from(rows[0].chunk_b64, 'base64')));
      } catch (err) {
        controller.error(err);
      }
    },
  });
}
