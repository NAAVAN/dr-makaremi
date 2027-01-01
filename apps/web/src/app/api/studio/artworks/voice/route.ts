import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import type { ArtworkVoiceMessage } from '@makaremi/shared';
import { checkRateLimit } from '@/lib/rate-limit';
import { hasPrototypePollution } from '@/lib/etl/types';
import { isStudioRequestAuthorized } from '@/lib/studio/auth';
import { normaliseStudioText, validateDataUrlServerSide } from '@/lib/studio/media-gatekeeper';
import { getStoredBinaryAsset } from '@/lib/studio/blob-storage';
import { loadWorkEnrichmentsMap, saveWorkEnrichmentEntry } from '@/lib/studio/overlays';
import { persistWorkEnrichmentToNeon, hydrateDynamicCmsFromNeonIfNeeded } from '@/lib/studio/neon-cms-store';
import { revalidatePublicWorkPaths } from '@/lib/studio/works-index';
import { syncEntityToRagKnowledgeBase } from '@/lib/rag/auto-indexer';
import { getArtworks } from '@/lib/cms';
import { isNeonDatabaseConfigured } from '@/lib/commerce/db';

const HEADERS = {
  'Content-Type': 'application/json; charset=utf-8',
  'Cache-Control': 'no-store, no-cache, must-revalidate, max-age=0',
  'X-Content-Type-Options': 'nosniff',
};

const SaveVoiceMessageSchema = z.object({
  id: z.string().min(3).max(80).optional(),
  artworkSlug: z.string().min(1).max(200),
  plateId: z.string().max(120).nullable().optional(),
  photoAssetId: z.string().max(200).nullable().optional(),
  plateIndex: z.number().int().min(0).max(500).nullable().optional(),
  plateImageUrl: z.string().max(2048).nullable().optional(),
  locale: z.enum(['fa', 'fr', 'en']).default('fa'),
  title: z.string().max(240).optional(),
  audioUrl: z.string().min(1).max(2048),
  assetId: z.string().max(100).optional(),
  mimeType: z.string().min(3).max(120),
  sizeBytes: z.number().nonnegative(),
  durationSeconds: z.number().nonnegative().max(360000), // Up to 100 hours
  waveformPeaks: z.array(z.number().min(0).max(1)).max(128).optional(),
  transcriptMarkdown: z.string().max(250000).optional(),
  storageBackend: z.enum(['vercel_blob', 'neon_chunks', 'local_fs', 'inline_data_url']).optional(),
});

const DeleteVoiceMessageSchema = z.object({
  artworkSlug: z.string().min(1).max(200),
  messageId: z.string().min(3).max(80),
});

export async function GET(request: NextRequest) {
  if (!isStudioRequestAuthorized(request)) {
    return NextResponse.json({ ok: false, error: 'Unauthorized studio access' }, { status: 401, headers: HEADERS });
  }

  await hydrateDynamicCmsFromNeonIfNeeded().catch(() => {});
  const artworks = await getArtworks('fa');

  const items = artworks.map((art) => {
    const trFa = art.translations?.find((t) => t.languages_code.startsWith('fa')) || art.translations?.[0];
    const trFr = art.translations?.find((t) => t.languages_code.startsWith('fr'));
    const trEn = art.translations?.find((t) => t.languages_code.startsWith('en'));
    return {
      id: art.id,
      slug: art.slug,
      year: art.year,
      medium: art.medium,
      dimensions: art.dimensions,
      imageUrl: art.image_url || art.gallery_images?.[0]?.url || null,
      titleFa: trFa?.title || art.slug,
      titleFr: trFr?.title || trFa?.title || art.slug,
      titleEn: trEn?.title || trFa?.title || art.slug,
      plates: (art.gallery_images || []).map((img, idx) => ({
        index: idx,
        id: String(img.id ?? idx),
        url: img.url,
        title: img.title || img.alt || `اثر ${idx + 1}`,
        alt: img.alt || img.title || '',
      })),
      voiceMessages: art.voice_messages || [],
    };
  });

  const totalPlates = items.reduce((sum, item) => sum + item.plates.length, 0);
  const totalVoiceMessages = items.reduce((sum, item) => sum + item.voiceMessages.length, 0);
  const seriesWithVoice = items.filter((item) => item.voiceMessages.length > 0).length;

  return NextResponse.json(
    {
      ok: true,
      artworks: items,
      stats: {
        totalSeries: items.length,
        totalPlates,
        totalVoiceMessages,
        seriesWithVoice,
      },
      storage: {
        vercelBlobEnabled: Boolean((process.env.BLOB_READ_WRITE_TOKEN || '').trim()),
        neonEnabled: isNeonDatabaseConfigured(),
      },
    },
    { status: 200, headers: HEADERS }
  );
}

export async function POST(request: NextRequest) {
  const rl = checkRateLimit(request, { windowMs: 60000, maxRequests: 40 }, 'studio_artwork_voice_post');
  if (!rl.allowed) return rl.response!;

  if (!isStudioRequestAuthorized(request)) {
    return NextResponse.json({ ok: false, error: 'Unauthorized studio access' }, { status: 401, headers: HEADERS });
  }

  const raw = await request.text().catch(() => '');
  if (!raw || Buffer.byteLength(raw, 'utf8') > 2 * 1024 * 1024) {
    return NextResponse.json({ ok: false, error: 'Voice metadata payload invalid or too large' }, { status: 413, headers: HEADERS });
  }
  if (hasPrototypePollution(raw)) {
    return NextResponse.json({ ok: false, error: 'Disallowed payload' }, { status: 400, headers: HEADERS });
  }

  let parsedJson: unknown;
  try {
    parsedJson = JSON.parse(raw);
  } catch {
    return NextResponse.json({ ok: false, error: 'Invalid JSON' }, { status: 400, headers: HEADERS });
  }

  const parsed = SaveVoiceMessageSchema.safeParse(parsedJson);
  if (!parsed.success) {
    return NextResponse.json(
      { ok: false, error: 'Invalid voice message schema', details: parsed.error.issues },
      { status: 400, headers: HEADERS }
    );
  }

  const data = parsed.data;
  const gate = validateDataUrlServerSide(data.audioUrl, 'artwork_voice_message');
  if (!gate.ok) {
    return NextResponse.json({ ok: false, error: gate.error }, { status: 400, headers: HEADERS });
  }
  if (gate.assetId) {
    const stored = await getStoredBinaryAsset(gate.assetId, false);
    if (!stored) {
      return NextResponse.json(
        { ok: false, error: 'Uploaded voice audio asset was not found on storage' },
        { status: 400, headers: HEADERS }
      );
    }
  }

  await hydrateDynamicCmsFromNeonIfNeeded().catch(() => {});
  const key = `artworks:${data.artworkSlug}`;
  const existing = loadWorkEnrichmentsMap()[key] || {
    collection: 'artworks' as const,
    slug: data.artworkSlug,
    links: [],
    notes: [],
    documents: [],
    artworkVoiceMessages: [],
  };

  const nowIso = new Date().toISOString();
  const inferredFlickrMatch = data.plateImageUrl
    ? /\/api\/flickr-media\/(?:originals|thumbs)\/(\d+)|staticflickr\.com\/\d+\/(\d+)_/.exec(data.plateImageUrl)
    : null;
  const resolvedPhotoAssetId =
    data.photoAssetId ||
    (inferredFlickrMatch ? `flickr:${inferredFlickrMatch[1] || inferredFlickrMatch[2]}` : null) ||
    (data.plateId ? `vault:${data.artworkSlug}:${data.plateId}` : null);

  const newMessage: ArtworkVoiceMessage = {
    id: data.id || `avm_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`,
    artworkSlug: data.artworkSlug,
    plateId: data.plateId ?? null,
    photoAssetId: resolvedPhotoAssetId,
    plateIndex: data.plateIndex ?? null,
    plateImageUrl: data.plateImageUrl ?? null,
    locale: data.locale,
    title: data.title ? normaliseStudioText(data.title, data.locale) : undefined,
    audioUrl: data.audioUrl.trim(),
    assetId: data.assetId || gate.assetId,
    mimeType: data.mimeType,
    sizeBytes: data.sizeBytes,
    durationSeconds: Math.round(data.durationSeconds),
    waveformPeaks: data.waveformPeaks,
    transcriptMarkdown: data.transcriptMarkdown
      ? normaliseStudioText(data.transcriptMarkdown, data.locale)
      : undefined,
    storageBackend: data.storageBackend || (data.audioUrl.includes('blob.vercel-storage.com') ? 'vercel_blob' : 'neon_chunks'),
    recordedAt: nowIso,
  };

  const currentList = [...(existing.artworkVoiceMessages || [])];
  const replaceIdx = currentList.findIndex((m) => m.id === newMessage.id);
  if (replaceIdx >= 0) {
    currentList[replaceIdx] = newMessage;
  } else {
    currentList.unshift(newMessage);
  }

  const saved = saveWorkEnrichmentEntry({
    collection: 'artworks',
    slug: data.artworkSlug,
    links: existing.links || [],
    notes: existing.notes || [],
    documents: existing.documents || [],
    bookCoverOverrides: existing.bookCoverOverrides,
    artworkVoiceMessages: currentList,
  });

  await persistWorkEnrichmentToNeon(saved);
  revalidatePublicWorkPaths('artworks', data.artworkSlug);
  await syncEntityToRagKnowledgeBase({
    collection: 'artworks',
    slug: data.artworkSlug,
    action: 'enrich',
    summary: `artwork_voice:${data.artworkSlug}:${newMessage.id}`,
  }).catch(() => undefined);

  return NextResponse.json(
    {
      ok: true,
      voiceMessage: newMessage,
      voiceMessages: saved.artworkVoiceMessages || [],
      message: 'پیام صوتی استاد با امضای دیجیتال Ed25519 ثبت شد و بلافاصله روی تابلوی خط‌نقاشی در گالری منتشر گردید.',
    },
    { status: 200, headers: HEADERS }
  );
}

export async function DELETE(request: NextRequest) {
  const rl = checkRateLimit(request, { windowMs: 60000, maxRequests: 40 }, 'studio_artwork_voice_delete');
  if (!rl.allowed) return rl.response!;

  if (!isStudioRequestAuthorized(request)) {
    return NextResponse.json({ ok: false, error: 'Unauthorized studio access' }, { status: 401, headers: HEADERS });
  }

  let parsedJson: unknown;
  try {
    parsedJson = await request.json();
  } catch {
    return NextResponse.json({ ok: false, error: 'Invalid JSON' }, { status: 400, headers: HEADERS });
  }

  const parsed = DeleteVoiceMessageSchema.safeParse(parsedJson);
  if (!parsed.success) {
    return NextResponse.json({ ok: false, error: 'Invalid delete payload' }, { status: 400, headers: HEADERS });
  }

  const { artworkSlug, messageId } = parsed.data;
  await hydrateDynamicCmsFromNeonIfNeeded().catch(() => {});
  const key = `artworks:${artworkSlug}`;
  const existing = loadWorkEnrichmentsMap()[key];
  if (!existing) {
    return NextResponse.json({ ok: false, error: 'Artwork enrichment not found' }, { status: 404, headers: HEADERS });
  }

  const nextVoiceMessages = (existing.artworkVoiceMessages || []).filter((m) => m.id !== messageId);
  const saved = saveWorkEnrichmentEntry({
    collection: 'artworks',
    slug: artworkSlug,
    links: existing.links || [],
    notes: existing.notes || [],
    documents: existing.documents || [],
    bookCoverOverrides: existing.bookCoverOverrides,
    artworkVoiceMessages: nextVoiceMessages,
  });

  await persistWorkEnrichmentToNeon(saved);
  revalidatePublicWorkPaths('artworks', artworkSlug);

  return NextResponse.json(
    {
      ok: true,
      voiceMessages: saved.artworkVoiceMessages || [],
      message: 'پیام صوتی انتخاب‌شده از این خط‌نقاشی حذف شد.',
    },
    { status: 200, headers: HEADERS }
  );
}
