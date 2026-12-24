import { NextRequest, NextResponse } from 'next/server';
import { handleUpload, type HandleUploadBody } from '@vercel/blob/client';
import { checkRateLimit } from '@/lib/rate-limit';
import { isStudioRequestAuthorized } from '@/lib/studio/auth';

const HEADERS = {
  'Content-Type': 'application/json; charset=utf-8',
  'Cache-Control': 'no-store, no-cache, must-revalidate, max-age=0',
  'X-Content-Type-Options': 'nosniff',
};

const ALLOWED_AUDIO_MIMES = [
  'audio/webm',
  'audio/mp4',
  'audio/x-m4a',
  'audio/mpeg',
  'audio/ogg',
  'audio/wav',
  'video/mp4',
];

export async function GET(request: NextRequest) {
  if (!isStudioRequestAuthorized(request)) {
    return NextResponse.json({ ok: false, error: 'Unauthorized studio access' }, { status: 401, headers: HEADERS });
  }

  const enabled = Boolean((process.env.BLOB_READ_WRITE_TOKEN || '').trim());
  return NextResponse.json(
    {
      ok: true,
      enabled,
      tier1Provider: enabled ? 'vercel_blob' : null,
      tier2Provider: 'neon_chunks',
      maxTier1Bytes: 5 * 1024 * 1024 * 1024, // 5 GB per single audio recording (~350 hours speech)
      maxTier2Bytes: 500 * 1024 * 1024, // 500 MB (~35 hours Opus 32kbps speech)
    },
    { status: 200, headers: HEADERS }
  );
}

export async function POST(request: NextRequest) {
  const rl = checkRateLimit(request, { windowMs: 60000, maxRequests: 60 }, 'studio_blob_token');
  if (!rl.allowed) return rl.response!;

  if (!(process.env.BLOB_READ_WRITE_TOKEN || '').trim()) {
    return NextResponse.json(
      { ok: false, error: 'BLOB_READ_WRITE_TOKEN is not configured; use chunked Tier 2 upload' },
      { status: 503, headers: HEADERS }
    );
  }

  let body: HandleUploadBody;
  try {
    body = (await request.json()) as HandleUploadBody;
  } catch {
    return NextResponse.json({ ok: false, error: 'Invalid upload token request body' }, { status: 400, headers: HEADERS });
  }

  // Gate client token generation behind authenticated professor studio cookie
  if (body?.type === 'blob.generate-client-token' && !isStudioRequestAuthorized(request)) {
    return NextResponse.json({ ok: false, error: 'Unauthorized studio access' }, { status: 401, headers: HEADERS });
  }

  try {
    const jsonResponse = await handleUpload({
      body,
      request,
      onBeforeGenerateToken: async (pathname) => {
        if (!isStudioRequestAuthorized(request)) {
          throw new Error('Unauthorized studio session');
        }
        if (!pathname.startsWith('studio/voice/')) {
          throw new Error('Disallowed upload pathname prefix');
        }
        return {
          allowedContentTypes: ALLOWED_AUDIO_MIMES,
          maximumSizeInBytes: 5 * 1024 * 1024 * 1024, // 5 GB per voice recording
          addRandomSuffix: true,
        };
      },
      onUploadCompleted: async () => {
        // Metadata is persisted explicitly by /api/studio/artworks/voice with Ed25519 signature
      },
    });
    return NextResponse.json(jsonResponse, { status: 200, headers: HEADERS });
  } catch (err) {
    return NextResponse.json(
      {
        ok: false,
        error: err instanceof Error ? err.message : 'Blob upload token generation failed',
      },
      { status: 400, headers: HEADERS }
    );
  }
}
