import { NextRequest, NextResponse } from 'next/server';
import { getStoredBinaryAsset } from '@/lib/studio/blob-storage';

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

  // If promoted to Vercel Blob CDN, redirect seamlessly to global edge blob URL
  if (metaCheck.meta.externalBlobUrl) {
    return NextResponse.redirect(metaCheck.meta.externalBlobUrl, 307);
  }

  const etag = metaCheck.meta.sha256Hex ? `"${metaCheck.meta.sha256Hex}"` : null;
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

  const full = await getStoredBinaryAsset(assetId, true);
  if (!full || !full.buffer) {
    return NextResponse.json({ ok: false, error: 'Asset payload missing' }, { status: 404 });
  }

  const { meta, buffer } = full;
  const baseHeaders: Record<string, string> = {
    'Content-Type': meta.mimeType,
    'Content-Disposition': buildDispositionHeader(meta.safeFileName, meta.fileName),
    'Accept-Ranges': 'bytes',
    'Cache-Control': 'public, max-age=31536000, immutable',
    'X-Content-Type-Options': 'nosniff',
  };
  if (etag) baseHeaders.ETag = etag;

  // Support HTTP byte-range requests for audio seeking & progressive PDF streaming
  const rangeHeader = request.headers.get('range');
  if (rangeHeader && rangeHeader.startsWith('bytes=')) {
    const [startStr, endStr] = rangeHeader.replace('bytes=', '').split('-');
    const start = Number.parseInt(startStr, 10);
    const end = endStr ? Number.parseInt(endStr, 10) : buffer.length - 1;

    if (
      Number.isFinite(start) &&
      Number.isFinite(end) &&
      start >= 0 &&
      end >= start &&
      end < buffer.length
    ) {
      const slice = buffer.subarray(start, end + 1);
      return new NextResponse(new Uint8Array(slice), {
        status: 206,
        headers: {
          ...baseHeaders,
          'Content-Range': `bytes ${start}-${end}/${buffer.length}`,
          'Content-Length': String(slice.length),
        },
      });
    }
  }

  return new NextResponse(new Uint8Array(buffer), {
    status: 200,
    headers: {
      ...baseHeaders,
      'Content-Length': String(buffer.length),
    },
  });
}
