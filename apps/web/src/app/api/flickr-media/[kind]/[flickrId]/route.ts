import fs from 'node:fs';
import path from 'node:path';
import { NextRequest, NextResponse } from 'next/server';
import { loadFlickrPhotosCatalog } from '@/lib/vault-loader';

function resolveFlickrArchiveRoot(): string | null {
  const candidates = [
    path.resolve(process.cwd(), '.data', 'flickr-archive'),
    path.resolve(process.cwd(), '..', '..', '.data', 'flickr-archive'),
    path.resolve(process.cwd(), '..', '.data', 'flickr-archive'),
  ];
  for (const c of candidates) {
    if (fs.existsSync(c)) return c;
  }
  return null;
}

export async function GET(
  _request: NextRequest,
  context: { params: Promise<{ kind: string; flickrId: string }> }
) {
  const { kind, flickrId } = await context.params;
  if (kind !== 'originals' && kind !== 'thumbs') {
    return NextResponse.json({ error: 'Invalid media kind' }, { status: 400 });
  }
  const cleanId = flickrId.replace(/[^0-9]/g, '');
  if (!cleanId) {
    return NextResponse.json({ error: 'Invalid Flickr ID' }, { status: 400 });
  }

  const catalog = loadFlickrPhotosCatalog();
  const entry = catalog.photos.find((p) => p.flickrId === cleanId);
  if (!entry) {
    return NextResponse.json({ error: 'Photo not found' }, { status: 404 });
  }

  // Prefer CDN (Cloudflare R2 or Vercel Blob) if promoted
  const cdnUrl = kind === 'thumbs' ? entry.cdnThumbUrl || entry.cdnOriginalUrl : entry.cdnOriginalUrl;
  if (cdnUrl && cdnUrl.startsWith('https://')) {
    return NextResponse.redirect(cdnUrl, { status: 307 });
  }

  // Serve directly from local archival mirror when running on local machine / dedicated server
  const archiveRoot = resolveFlickrArchiveRoot();
  const relPath = kind === 'thumbs' ? entry.localThumbRelPath : entry.localOriginalRelPath;
  if (archiveRoot && relPath) {
    const absPath = path.resolve(archiveRoot, relPath);
    if (absPath.startsWith(archiveRoot) && fs.existsSync(absPath)) {
      const buf = fs.readFileSync(absPath);
      const mime = kind === 'thumbs' ? 'image/webp' : entry.mimeType || 'image/jpeg';
      return new NextResponse(new Uint8Array(buf), {
        status: 200,
        headers: {
          'Content-Type': mime,
          'Content-Length': String(buf.length),
          'Cache-Control': 'public, max-age=31536000, immutable',
          'X-Content-Type-Options': 'nosniff',
        },
      });
    }
  }

  // Seamless fallback on temporary Vercel serverless before R2/Blob migration: serve original Flickr static CDN URL
  const fallbackUrl = kind === 'thumbs' ? entry.flickrThumbUrl || entry.flickrOriginalUrl : entry.flickrOriginalUrl;
  if (fallbackUrl && fallbackUrl.startsWith('https://')) {
    return NextResponse.redirect(fallbackUrl, { status: 307 });
  }

  return NextResponse.json({ error: 'Binary unavailable' }, { status: 404 });
}
