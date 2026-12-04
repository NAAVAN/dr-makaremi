import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import type { StudioWorkDraft } from '@makaremi/shared';
import { checkRateLimit } from '@/lib/rate-limit';
import { hasPrototypePollution } from '@/lib/etl/types';
import { isStudioRequestAuthorized } from '@/lib/studio/auth';
import { validateDataUrlServerSide, normaliseExternalVideoUrl, MEDIA_UPLOAD_POLICIES } from '@/lib/studio/media-gatekeeper';
import { getStoredBinaryAsset } from '@/lib/studio/blob-storage';
import { publishOrQueueStudioDraft, buildCustomArticleFromDraft } from '@/lib/studio/overlays';
import { revalidatePublicWorkPaths } from '@/lib/studio/works-index';
import { syncEntityToRagKnowledgeBase, tryAutoExtractVideoTranscript } from '@/lib/rag/auto-indexer';
import { dispatchStudioOmnichannelBundle, type StudioOmnichannelBundleResult } from '@/lib/agents/omnichannel-publisher';

const MAX_PUBLISH_BYTES = 32 * 1024 * 1024;

const SingleDraftSchema = z
  .object({
    id: z.string().min(1).max(160),
    workType: z.enum(['article', 'book', 'poem', 'video', 'artwork', 'exhibition', 'page']),
    pillar: z.enum(['psychoanalysis', 'art_calligraphy', 'cultural_strategy', 'human_rights_dadkhahi']),
    originalLocale: z.enum(['fa', 'fr', 'en']),
    primary: z
      .object({
        languages_code: z.string().max(16),
        title: z.string().min(1).max(500),
      })
      .passthrough(),
  })
  .passthrough();

const PublishRequestSchema = z.object({
  drafts: z.array(SingleDraftSchema).min(1).max(25),
});

const HEADERS = {
  'Content-Type': 'application/json; charset=utf-8',
  'Cache-Control': 'no-store, no-cache, must-revalidate, max-age=0',
  'X-Content-Type-Options': 'nosniff',
};

export async function POST(request: NextRequest) {
  const rl = checkRateLimit(request, { windowMs: 60000, maxRequests: 20 }, 'studio_publish_post');
  if (!rl.allowed) return rl.response!;

  if (!isStudioRequestAuthorized(request)) {
    return NextResponse.json({ ok: false, error: 'Unauthorized studio access' }, { status: 401, headers: HEADERS });
  }

  const raw = await request.text().catch(() => '');
  if (!raw || Buffer.byteLength(raw, 'utf8') > MAX_PUBLISH_BYTES) {
    return NextResponse.json(
      { ok: false, error: 'Payload missing or exceeds 32 MB batch limit' },
      { status: 413, headers: HEADERS }
    );
  }
  if (hasPrototypePollution(raw)) {
    return NextResponse.json({ ok: false, error: 'Disallowed payload' }, { status: 400, headers: HEADERS });
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    return NextResponse.json({ ok: false, error: 'Invalid JSON payload' }, { status: 400, headers: HEADERS });
  }

  const bodyInput =
    parsed && typeof parsed === 'object' && !Array.isArray(parsed) && 'drafts' in parsed
      ? parsed
      : { drafts: [parsed] };

  const validation = PublishRequestSchema.safeParse(bodyInput);
  if (!validation.success) {
    return NextResponse.json(
      { ok: false, error: 'Invalid draft structure', details: validation.error.issues },
      { status: 400, headers: HEADERS }
    );
  }

  const drafts = validation.data.drafts as unknown as StudioWorkDraft[];

  // Server-side media gatekeeper validation on uploaded Cloud/Neon Asset URLs or legacy Data URLs
  for (const d of drafts) {
    const assetsToVerify = [
      d.primaryAsset,
      d.documentAsset,
      d.book3DSpec?.frontCover,
      d.book3DSpec?.backCover,
      d.book3DSpec?.spineImage,
      d.book3DSpec?.samplePagesFile,
    ];
    for (const asset of assetsToVerify) {
      const refUrl = asset?.url || asset?.dataUrl;
      if (asset && refUrl) {
        const res = validateDataUrlServerSide(refUrl, asset.slot);
        if (!res.ok) {
          return NextResponse.json(
            { ok: false, error: `Media gatekeeper rejected ${asset.fileName}: ${res.error}` },
            { status: 400, headers: HEADERS }
          );
        }
        if (res.assetId) {
          const stored = await getStoredBinaryAsset(res.assetId, false);
          if (!stored || stored.meta.totalBytes > MEDIA_UPLOAD_POLICIES[asset.slot].maxBytes) {
            return NextResponse.json(
              { ok: false, error: `Uploaded studio asset ${asset.fileName} not found or exceeds policy` },
              { status: 400, headers: HEADERS }
            );
          }
        }
      }
    }
  }

  const results = [];
  for (const draft of drafts) {
    const outcome = await publishOrQueueStudioDraft(draft);
    revalidatePublicWorkPaths(outcome.collection, outcome.slug, draft.pillar);

    let autoTranscript: { extracted: boolean; wordCount: number; segmentCount: number } | undefined;
    if (draft.workType === 'video' && !(draft.primary.body_markdown || '').trim()) {
      const parsedVid = normaliseExternalVideoUrl(draft.youtubeOrVideoUrl || draft.externalUrl || '');
      if (parsedVid.youtubeId) {
        autoTranscript = await tryAutoExtractVideoTranscript({
          slug: outcome.slug,
          youtubeVideoId: parsedVid.youtubeId,
          title: draft.primary.title,
          preferredLocale: draft.originalLocale,
        }).catch(() => ({ extracted: false, wordCount: 0, segmentCount: 0 }));
      }
    }

    const kbSync = await syncEntityToRagKnowledgeBase({
      collection: outcome.collection,
      slug: outcome.slug,
      action: 'publish',
      summary: `publish:${outcome.collection}/${outcome.slug}`,
    }).catch(() => undefined);

    let omnichannelBundle: StudioOmnichannelBundleResult | undefined;
    if (draft.workType === 'article' && draft.omnichannelDispatch?.enabled) {
      const built = buildCustomArticleFromDraft(outcome.publishedDraft);
      omnichannelBundle = await dispatchStudioOmnichannelBundle({
        slug: outcome.slug,
        pillar: draft.pillar,
        locale: draft.originalLocale,
        title: outcome.publishedDraft.primary.title,
        subtitle: outcome.publishedDraft.primary.subtitle,
        summary: outcome.publishedDraft.primary.summary || '',
        bodyMarkdown: outcome.publishedDraft.primary.body_markdown || '',
        coverImageUrl: built.cover_image_url,
        sha256Digest: built.content_sha256,
        channels: {
          telegram: draft.omnichannelDispatch.telegram ?? true,
          facebook: draft.omnichannelDispatch.facebook ?? true,
          instagram: draft.omnichannelDispatch.instagram ?? true,
          linkedin: draft.omnichannelDispatch.linkedin ?? true,
          newsletter: draft.omnichannelDispatch.newsletter ?? true,
        },
      }).catch(() => undefined);
    }

    results.push({
      draftId: draft.id,
      slug: outcome.slug,
      collection: outcome.collection,
      queuedManualTargets: outcome.queuedManualTargets,
      autoTranslatedTargets: outcome.autoTranslatedTargets,
      kbSynced: Boolean(kbSync?.ok),
      kbVersion: kbSync?.kbVersion,
      autoTranscript,
      omnichannelBundle,
    });
  }

  return NextResponse.json(
    {
      ok: true,
      publishedCount: results.length,
      results,
      message: `${results.length} اثر با موفقیت در سایت ثبت و استانداردسازی شد.`,
    },
    { status: 200, headers: HEADERS }
  );
}
