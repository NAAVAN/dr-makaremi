import { NextRequest, NextResponse } from 'next/server';
import {
  createStoredBinaryAssetStream,
  getStoredBinaryAsset,
  getStoredBinaryAssetRange,
} from '@/lib/studio/blob-storage';

const STREAM_RANGE_WINDOW_BYTES = 4 * 1024 * 1024; // 4 MiB progressive window for open-ended Range requests

function buildDispositionHeader(safeFileName: string, originalFileName: string): string {
  const encodedOriginal = encodeURIComponent(originalFileName || safeFileName);
  return `inline; filename="${safeFileName.replace(/"/g, '')}"; filename*=UTF-8''${encodedOriginal}`;
}

export async function HEAD(
  _request: NextRequest,
  context: { params: Promise<{ assetId: string; filename: string }> }
) {
  const { assetId } = await context.params;
  const found = await getStoredBinaryAsset(assetId, false);
  if (!found) {
    return new NextResponse(null, { status: 404 });
  }

  const { meta } = found;
  if (meta.externalBlobUrl) {
    return NextResponse.redirect(meta.externalBlobUrl, 307);
  }

  return new NextResponse(null, {
    status: 200,
    headers: {
      'Content-Type': meta.mimeType,
      'Content-Length': String(meta.totalBytes),
      'Content-Disposition': buildDispositionHeader(meta.safeFileName, meta.fileName),
      'Accept-Ranges': 'bytes',
      ...(meta.sha256Hex ? { ETag: `"${meta.sha256Hex}"` } : {}),
      'Cache-Control': 'public, max-age=31536000, immutable',
      'X-Content-Type-Options': 'nosniff',
    },
  });
}

export async function GET(
  request: NextRequest,
  context: { params: Promise<{ assetId: string; filename: string }> }
) {
  const { assetId } = await context.params;
  const metaCheck = await getStoredBinaryAsset(assetId, false);
  if (!metaCheck) {
    return NextResponse.json({ ok: false, error: 'Asset not found' }, { status: 404 });
  }

  const { meta } = metaCheck;

  // If promoted to Vercel Blob CDN, redirect seamlessly to global edge blob URL
  if (meta.externalBlobUrl) {
    return NextResponse.redirect(meta.externalBlobUrl, 307);
  }

  const etag = meta.sha256Hex ? `"${meta.sha256Hex}"` : null;
  const ifNoneMatch = request.headers.get('if-none-match');
  if (etag && ifNoneMatch === etag) {
    return new NextResponse(null, {
      status: 304,
      headers: {
        ETag: etag,
        'Cache-Control': 'public, max-age=31536000, immutable',
      },
    });
  }

  const baseHeaders: Record<string, string> = {
    'Content-Type': meta.mimeType,
    'Content-Disposition': buildDispositionHeader(meta.safeFileName, meta.fileName),
    'Accept-Ranges': 'bytes',
    'Cache-Control': 'public, max-age=31536000, immutable',
    'X-Content-Type-Options': 'nosniff',
  };
  if (etag) baseHeaders.ETag = etag;

  // Support HTTP byte-range requests for instant audio seeking & progressive streaming (reads ONLY overlapping chunks!)
  const rangeHeader = request.headers.get('range');
  if (rangeHeader && rangeHeader.startsWith('bytes=') && meta.totalBytes > 0) {
    const [startStr, endStr] = rangeHeader.replace('bytes=', '').split('-');
    const parsedStart = Number.parseInt(startStr, 10);
    const start = Number.isFinite(parsedStart) && parsedStart >= 0 ? parsedStart : 0;
    const requestedEnd = endStr ? Number.parseInt(endStr, 10) : NaN;
    const end = Number.isFinite(requestedEnd)
      ? Math.min(meta.totalBytes - 1, requestedEnd)
      : Math.min(meta.totalBytes - 1, start + STREAM_RANGE_WINDOW_BYTES - 1);

    if (start >= meta.totalBytes || end < start) {
      return new NextResponse(null, {
        status: 416,
        headers: {
          'Content-Range': `bytes */${meta.totalBytes}`,
        },
      });
    }

    const slice = await getStoredBinaryAssetRange(assetId, meta, start, end);
    if (!slice) {
      return NextResponse.json({ ok: false, error: 'Asset range missing' }, { status: 404 });
    }

    const actualEnd = start + slice.length - 1;
    return new NextResponse(new Uint8Array(slice), {
      status: 206,
      headers: {
        ...baseHeaders,
        'Content-Range': `bytes ${start}-${actualEnd}/${meta.totalBytes}`,
        'Content-Length': String(slice.length),
      },
    });
  }

  // Stream full 200 OK chunk-by-chunk (supports multi-hour audio files without RAM spikes)
  const stream = createStoredBinaryAssetStream(assetId, meta);
  return new NextResponse(stream, {
    status: 200,
    headers: {
      ...baseHeaders,
      'Content-Length': String(meta.totalBytes),
    },
  });
}
