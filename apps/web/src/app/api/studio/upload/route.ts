import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import type { MediaSlotKey, StudioStandardisedAsset } from '@makaremi/shared';
import { checkRateLimit } from '@/lib/rate-limit';
import { hasPrototypePollution } from '@/lib/etl/types';
import { isStudioRequestAuthorized } from '@/lib/studio/auth';
import { MEDIA_UPLOAD_POLICIES } from '@/lib/studio/media-gatekeeper';
import {
  appendAssetChunk,
  completeChunkedAssetUpload,
  initChunkedAssetUpload,
} from '@/lib/studio/blob-storage';

const MAX_CHUNK_REQUEST_BYTES = 4 * 1024 * 1024; // Strictly under Vercel 4.5 MB serverless body limit

const MEDIA_SLOT_ENUM = z.enum([
  'artwork_iiif',
  'book_front_cover',
  'book_back_cover',
  'book_spine',
  'article_or_exhibition_cover',
  'document_pdf',
  'audio_intro',
  'artwork_voice_message',
  'video_asset',
]);

const UploadActionSchema = z.discriminatedUnion('action', [
  z.object({
    action: z.literal('init'),
    slot: MEDIA_SLOT_ENUM,
    fileName: z.string().min(1).max(260),
    mimeType: z.string().min(1).max(140),
    totalBytes: z.number().int().positive().max(500 * 1024 * 1024),
    originalSizeBytes: z.number().int().positive().max(500 * 1024 * 1024).optional(),
    width: z.number().int().positive().max(20000).optional(),
    height: z.number().int().positive().max(20000).optional(),
    wasConvertedToWebP: z.boolean().optional(),
  }),
  z.object({
    action: z.literal('chunk'),
    assetId: z.string().min(5).max(80),
    chunkIndex: z.number().int().min(0).max(2000),
    chunkBase64: z.string().min(1).max(3_900_000),
  }),
  z.object({
    action: z.literal('complete'),
    assetId: z.string().min(5).max(80),
    slot: MEDIA_SLOT_ENUM,
    expectedChunks: z.number().int().min(1).max(2000),
  }),
]);

const HEADERS = {
  'Content-Type': 'application/json; charset=utf-8',
  'Cache-Control': 'no-store, no-cache, must-revalidate, max-age=0',
  'X-Content-Type-Options': 'nosniff',
};

export async function POST(request: NextRequest) {
  const rl = checkRateLimit(request, { windowMs: 60000, maxRequests: 600 }, 'studio_upload_post');
  if (!rl.allowed) return rl.response!;

  if (!isStudioRequestAuthorized(request)) {
    return NextResponse.json(
      { ok: false, error: 'Unauthorized studio upload access' },
      { status: 401, headers: HEADERS }
    );
  }

  const raw = await request.text().catch(() => '');
  if (!raw || Buffer.byteLength(raw, 'utf8') > MAX_CHUNK_REQUEST_BYTES) {
    return NextResponse.json(
      { ok: false, error: 'Upload chunk payload missing or exceeds 4 MB safety envelope' },
      { status: 413, headers: HEADERS }
    );
  }
  if (hasPrototypePollution(raw)) {
    return NextResponse.json({ ok: false, error: 'Disallowed payload' }, { status: 400, headers: HEADERS });
  }

  let parsedJson: unknown;
  try {
    parsedJson = JSON.parse(raw);
  } catch {
    return NextResponse.json({ ok: false, error: 'Invalid JSON payload' }, { status: 400, headers: HEADERS });
  }

  const parsed = UploadActionSchema.safeParse(parsedJson);
  if (!parsed.success) {
    return NextResponse.json(
      { ok: false, error: 'Invalid upload request schema', details: parsed.error.issues },
      { status: 400, headers: HEADERS }
    );
  }

  const body = parsed.data;

  if (body.action === 'init') {
    const policy = MEDIA_UPLOAD_POLICIES[body.slot as MediaSlotKey];
    if (!policy) {
      return NextResponse.json({ ok: false, error: 'Unknown media slot' }, { status: 400, headers: HEADERS });
    }
    if (body.totalBytes > policy.maxBytes) {
      return NextResponse.json(
        { ok: false, error: `حجم فایل از سقف مجاز (${policy.maxSizeLabelFa}) بیشتر است.` },
        { status: 413, headers: HEADERS }
      );
    }
    const mimeLower = body.mimeType.toLowerCase();
    if (mimeLower.includes('svg') || mimeLower.includes('html') || mimeLower.includes('javascript')) {
      return NextResponse.json(
        { ok: false, error: 'فرمت اجرایی یا SVG به دلایل امنیتی مسدود است.' },
        { status: 400, headers: HEADERS }
      );
    }

    const session = await initChunkedAssetUpload({
      slot: body.slot,
      fileName: body.fileName,
      mimeType: body.mimeType,
      totalBytes: body.totalBytes,
      originalSizeBytes: body.originalSizeBytes,
      width: body.width,
      height: body.height,
      wasConvertedToWebP: body.wasConvertedToWebP,
    });

    return NextResponse.json({ ok: true, ...session }, { status: 200, headers: HEADERS });
  }

  if (body.action === 'chunk') {
    const chunkRes = await appendAssetChunk({
      assetId: body.assetId,
      chunkIndex: body.chunkIndex,
      chunkBase64: body.chunkBase64,
    });
    if (!chunkRes.ok) {
      return NextResponse.json({ ok: false, error: chunkRes.error }, { status: 400, headers: HEADERS });
    }
    return NextResponse.json({ ok: true, byteLength: chunkRes.byteLength }, { status: 200, headers: HEADERS });
  }

  const policy = MEDIA_UPLOAD_POLICIES[body.slot as MediaSlotKey];
  const completeRes = await completeChunkedAssetUpload({
    assetId: body.assetId,
    expectedChunks: body.expectedChunks,
    maxPolicyBytes: policy.maxBytes,
  });

  if (!completeRes.ok) {
    return NextResponse.json({ ok: false, error: completeRes.error }, { status: 400, headers: HEADERS });
  }

  const { meta, publicUrl } = completeRes;
  const standardisedAsset: StudioStandardisedAsset = {
    assetId: meta.assetId,
    url: publicUrl,
    dataUrl: publicUrl,
    sha256: meta.sha256Hex || undefined,
    storageBackend: meta.storageBackend,
    slot: meta.slot,
    fileName: meta.fileName,
    mimeType: meta.mimeType,
    sizeBytes: meta.totalBytes,
    originalSizeBytes: meta.originalSizeBytes,
    width: meta.width ?? undefined,
    height: meta.height ?? undefined,
    wasConvertedToWebP: meta.wasConvertedToWebP,
  };

  return NextResponse.json(
    {
      ok: true,
      asset: standardisedAsset,
      storageBackend: meta.storageBackend,
      blobPromoted: Boolean(meta.externalBlobUrl),
    },
    { status: 200, headers: HEADERS }
  );
}
