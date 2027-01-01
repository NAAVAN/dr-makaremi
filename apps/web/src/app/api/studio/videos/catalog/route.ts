import { NextRequest, NextResponse } from 'next/server';
import { isStudioRequestAuthorized } from '@/lib/studio/auth';
import { getVideoSpeeches, VIDEO_SERIES_CATALOG } from '@/lib/cms';
import { resolveVideoSpokenLanguage } from '@/lib/video-language';
import {
  getDynamicVideoPublishStatesSync,
  getDynamicVideoTranscriptsSync,
  hydrateDynamicCmsFromNeonIfNeeded,
} from '@/lib/studio/neon-cms-store';
import {
  loadVideoTranscriptPublishOverlay,
  loadVideoTranscriptsPack,
} from '@/lib/vault-loader';

function isSubstantive(raw?: string | null): boolean {
  if (!raw) return false;
  return raw.replace(/https?:\/\/\S+/gi, '').replace(/\s+/g, ' ').trim().length >= 120;
}

export async function GET(request: NextRequest) {
  if (!isStudioRequestAuthorized(request)) {
    return NextResponse.json({ ok: false, error: 'Unauthorized' }, { status: 401 });
  }

  await hydrateDynamicCmsFromNeonIfNeeded();
  const [videos, pack, publishOverlay] = await Promise.all([
    getVideoSpeeches('fa'),
    Promise.resolve(loadVideoTranscriptsPack()),
    Promise.resolve(loadVideoTranscriptPublishOverlay()),
  ]);
  const dynamicTr = getDynamicVideoTranscriptsSync();
  const dynamicPub = getDynamicVideoPublishStatesSync();

  const url = request.nextUrl;
  const langFilter = (url.searchParams.get('lang') || 'all').toLowerCase();
  const seriesFilter = (url.searchParams.get('series') || 'all').trim();
  const pillarFilter = (url.searchParams.get('pillar') || 'all').trim();
  const statusFilter = (url.searchParams.get('status') || 'all').toLowerCase(); // all | published | draft_ready | missing | vault_editorial
  const q = (url.searchParams.get('q') || '').trim().toLowerCase();
  const page = Math.max(1, Number(url.searchParams.get('page') || 1));
  const pageSize = Math.min(100, Math.max(10, Number(url.searchParams.get('pageSize') || 30)));

  const visible = videos.filter((v) => v.slug !== '5668');

  const summary = {
    totalVideos: visible.length,
    publishedCount: 0,
    draftReadyCount: 0,
    missingTranscriptCount: 0,
    vaultEditorialCount: 0,
    byLanguage: { fa: 0, fr: 0, en: 0, bilingual: 0 } as Record<string, number>,
    byPillar: {} as Record<string, number>,
    bySeries: {} as Record<string, number>,
  };

  const catalogItems = visible.map((v) => {
    const ytId = v.youtube_video_id?.trim() || null;
    const key = ytId || v.slug;
    const trRec =
      (ytId ? dynamicTr[ytId] : undefined) ||
      dynamicTr[v.slug] ||
      (ytId ? pack[ytId] : undefined) ||
      pack[v.slug];
    const pubMeta =
      (ytId ? dynamicPub[ytId] : undefined) ||
      dynamicPub[v.slug] ||
      (ytId ? publishOverlay.byKey?.[ytId] : undefined) ||
      publishOverlay.byKey?.[v.slug];

    const spokenLang = resolveVideoSpokenLanguage(v);
    const trFa =
      v.translations?.find((t) => t.languages_code.startsWith('fa')) || v.translations?.[0];
    const title = trFa?.title || v.slug;

    const hasTranscript =
      Boolean(trRec?.segments?.length) ||
      Boolean(trRec?.transcriptMarkdown && isSubstantive(trRec.transcriptMarkdown)) ||
      (v.translations || []).some((t) => isSubstantive(t.transcript_markdown));

    const publishStatus = v.transcript_publish_status || 'draft_hidden';
    const method = trRec?.method || v.transcript_method || (hasTranscript ? 'vault_editorial' : null);
    const wordCount =
      trRec?.wordCount ||
      (trFa?.transcript_markdown
        ? trFa.transcript_markdown.trim().split(/\s+/).filter(Boolean).length
        : 0);
    const segmentCount = trRec?.segments?.length || v.transcript_segments?.length || 0;

    summary.byLanguage[spokenLang] = (summary.byLanguage[spokenLang] || 0) + 1;
    summary.byPillar[v.pillar] = (summary.byPillar[v.pillar] || 0) + 1;
    const seriesKey = v.series_slug || 'general';
    summary.bySeries[seriesKey] = (summary.bySeries[seriesKey] || 0) + 1;

    if (publishStatus === 'published' && hasTranscript) summary.publishedCount += 1;
    else if (hasTranscript) summary.draftReadyCount += 1;
    else summary.missingTranscriptCount += 1;
    if (method === 'vault_editorial') summary.vaultEditorialCount += 1;

    const publicHref =
      v.pillar === 'human_rights_dadkhahi'
        ? `/fa/human-rights/speeches/${v.slug}`
        : `/fa/media/videos/${v.slug}`;

    return {
      key,
      slug: v.slug,
      youtubeVideoId: ytId,
      vimeoUrl: v.vimeo_url || null,
      title,
      pillar: v.pillar,
      seriesSlug: v.series_slug || null,
      spokenLanguage: spokenLang,
      eventDate: v.event_date,
      durationSeconds: v.duration_seconds || trRec?.durationSec || null,
      thumbnailUrl:
        v.thumbnail_url ||
        (ytId ? `https://i.ytimg.com/vi/${ytId}/mqdefault.jpg` : null),
      hasTranscript,
      transcriptPublishStatus: publishStatus,
      transcriptMethod: method,
      wordCount,
      segmentCount,
      publishedAt: pubMeta?.publishedAt || null,
      updatedAt: trRec?.updatedAt || pubMeta?.updatedAt || v.created_at,
      editorNote: pubMeta?.editorNote || null,
      publicHref,
    };
  });

  const filtered = catalogItems.filter((item) => {
    if (langFilter !== 'all' && item.spokenLanguage !== langFilter) return false;
    if (pillarFilter !== 'all' && item.pillar !== pillarFilter) return false;
    if (seriesFilter !== 'all') {
      if (seriesFilter === 'general') {
        if (item.seriesSlug && item.seriesSlug !== 'general') return false;
      } else if (item.seriesSlug !== seriesFilter) {
        return false;
      }
    }
    if (statusFilter === 'published' && !(item.transcriptPublishStatus === 'published' && item.hasTranscript)) return false;
    if (statusFilter === 'draft_ready' && !(item.transcriptPublishStatus !== 'published' && item.hasTranscript)) return false;
    if (statusFilter === 'missing' && item.hasTranscript) return false;
    if (statusFilter === 'vault_editorial' && item.transcriptMethod !== 'vault_editorial') return false;
    if (q) {
      const hay = `${item.title} ${item.slug} ${item.youtubeVideoId || ''} ${item.seriesSlug || ''}`.toLowerCase();
      if (!hay.includes(q)) return false;
    }
    return true;
  });

  const totalFiltered = filtered.length;
  const totalPages = Math.max(1, Math.ceil(totalFiltered / pageSize));
  const safePage = Math.min(page, totalPages);
  const items = filtered.slice((safePage - 1) * pageSize, safePage * pageSize);

  return NextResponse.json(
    {
      ok: true,
      page: safePage,
      pageSize,
      totalFiltered,
      totalPages,
      summary,
      seriesCatalog: VIDEO_SERIES_CATALOG.map((s) => ({
        slug: s.slug,
        titleFa: s.title.fa,
        count: summary.bySeries[s.slug] || 0,
      })),
      items,
    },
    { headers: { 'Cache-Control': 'no-store' } }
  );
}
