import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { revalidatePath } from 'next/cache';
import type {
  VideoSpokenLanguage,
  VideoTranscriptChapter,
  VideoTranscriptPublishStatus,
  VideoTranscriptRecord,
  VideoTranscriptSegment,
} from '@makaremi/shared';
import { isStudioRequestAuthorized } from '@/lib/studio/auth';
import {
  getVideoSpeechBySlug,
  getVideoSpeeches,
  invalidateCmsCollectionsCache,
} from '@/lib/cms';
import {
  loadVideoTranscriptPublishOverlay,
  loadVideoTranscriptsPack,
  writeVideoTranscriptEntry,
  writeVideoTranscriptPublishOverlay,
} from '@/lib/vault-loader';
import {
  bumpKnowledgeBaseVersion,
  getDynamicVideoPublishStatesSync,
  getDynamicVideoTranscriptsSync,
  getVideoTranscriptRevisionsFromNeon,
  hydrateDynamicCmsFromNeonIfNeeded,
  persistVideoPublishStateToNeon,
  persistVideoTranscriptToNeon,
  saveVideoTranscriptRevisionToNeon,
} from '@/lib/studio/neon-cms-store';
import { countWords, normalizePersianText } from '@/lib/etl/persian-normalizer';
import { resolveVideoSpokenLanguage } from '@/lib/video-language';

const SegmentSchema = z.object({
  startSec: z.number().min(0),
  endSec: z.number().min(0),
  text: z.string(),
});

const PatchTranscriptSchema = z.object({
  slug: z.string().trim().min(1).max(200),
  youtubeVideoId: z.string().trim().max(40).nullable().optional(),
  action: z.enum(['save_draft', 'publish', 'unpublish', 'update_meta']).default('save_draft'),
  sourceLang: z.enum(['fa', 'fr', 'en']).optional(),
  spokenLanguage: z.enum(['fa', 'fr', 'en', 'bilingual']).optional(),
  seriesSlug: z.string().trim().max(120).nullable().optional(),
  editorNote: z.string().trim().max(1000).nullable().optional(),
  applyPersianNormalization: z.boolean().default(false),
  segments: z.array(SegmentSchema).optional(),
  transcriptMarkdown: z.string().max(600000).optional(),
});

function formatClock(sec: number): string {
  const s = Math.max(0, Math.floor(sec));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const r = s % 60;
  if (h > 0) {
    return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}:${String(r).padStart(2, '0')}`;
  }
  return `${String(m).padStart(2, '0')}:${String(r).padStart(2, '0')}`;
}

function buildMarkdownAndChaptersFromSegments(
  segments: VideoTranscriptSegment[],
  normalizeFa: boolean
): { markdown: string; chapters: VideoTranscriptChapter[]; cleanSegments: VideoTranscriptSegment[] } {
  const cleanSegments: VideoTranscriptSegment[] = [];
  for (const s of segments) {
    const rawText = (s.text || '').trim();
    if (!rawText) continue;
    const text = normalizeFa ? normalizePersianText(rawText) : rawText;
    const startSec = Number(Math.max(0, s.startSec).toFixed(2));
    const endSec = Number(Math.max(startSec + 0.5, s.endSec).toFixed(2));
    cleanSegments.push({ startSec, endSec, text });
  }

  const paragraphs: string[] = [];
  const chapters: VideoTranscriptChapter[] = [];
  let bucket: string[] = [];
  let bucketStart = cleanSegments[0]?.startSec ?? 0;
  let lastChapterSec = -999;

  for (let i = 0; i < cleanSegments.length; i++) {
    const seg = cleanSegments[i];
    if (bucket.length === 0) bucketStart = seg.startSec;
    bucket.push(seg.text);
    const joined = bucket.join(' ');
    const isLast = i === cleanSegments.length - 1;
    if (isLast || seg.endSec - bucketStart >= 45 || joined.length >= 460) {
      paragraphs.push(`**[${formatClock(bucketStart)}]** ${joined}`);
      if (bucketStart - lastChapterSec >= 300 || chapters.length === 0) {
        chapters.push({
          startSec: Math.floor(bucketStart),
          title: joined.split(/\s+/).slice(0, 9).join(' '),
        });
        lastChapterSec = bucketStart;
      }
      bucket = [];
    }
  }

  return {
    markdown: paragraphs.join('\n\n'),
    chapters: chapters.slice(0, 12),
    cleanSegments,
  };
}

function parseTimestampedMarkdownToSegments(
  markdown: string,
  durationSec?: number | null
): VideoTranscriptSegment[] {
  const re = /\*\*?\[(\d{1,2}:\d{2}(?::\d{2})?)\]\*\*?\s*/g;
  const matches: Array<{ startSec: number; idx: number; endIdx: number }> = [];
  let m: RegExpExecArray | null;
  while ((m = re.exec(markdown)) !== null) {
    const parts = m[1].split(':').map((p) => Number(p));
    const sec =
      parts.length === 3
        ? parts[0] * 3600 + parts[1] * 60 + parts[2]
        : parts[0] * 60 + parts[1];
    matches.push({ startSec: sec, idx: m.index, endIdx: m.index + m[0].length });
  }
  if (matches.length === 0) return [];
  const segs: VideoTranscriptSegment[] = [];
  for (let i = 0; i < matches.length; i++) {
    const cur = matches[i];
    const next = matches[i + 1];
    const text = markdown
      .slice(cur.endIdx, next ? next.idx : markdown.length)
      .replace(/\s+/g, ' ')
      .trim();
    if (!text) continue;
    const endSec = next
      ? Math.max(cur.startSec + 1, next.startSec)
      : Math.max(cur.startSec + 15, durationSec || cur.startSec + 30);
    segs.push({ startSec: cur.startSec, endSec, text });
  }
  return segs;
}

export async function GET(request: NextRequest) {
  if (!isStudioRequestAuthorized(request)) {
    return NextResponse.json({ ok: false, error: 'Unauthorized' }, { status: 401 });
  }

  await hydrateDynamicCmsFromNeonIfNeeded();
  const slug = (request.nextUrl.searchParams.get('slug') || '').trim();
  const keyParam = (request.nextUrl.searchParams.get('key') || '').trim();
  if (!slug && !keyParam) {
    return NextResponse.json({ ok: false, error: 'slug یا key الزامی است.' }, { status: 400 });
  }

  let video = slug ? await getVideoSpeechBySlug(slug, 'fa') : undefined;
  if (!video && keyParam) {
    const all = await getVideoSpeeches('fa');
    video = all.find((v) => v.youtube_video_id === keyParam || v.slug === keyParam);
  }
  if (!video) {
    return NextResponse.json({ ok: false, error: 'ویدیو یافت نشد.' }, { status: 404 });
  }

  const ytId = video.youtube_video_id?.trim() || null;
  const key = ytId || video.slug;
  const pack = loadVideoTranscriptsPack();
  const dynamicTr = getDynamicVideoTranscriptsSync();
  const publishOverlay = loadVideoTranscriptPublishOverlay();
  const dynamicPub = getDynamicVideoPublishStatesSync();

  const trRec =
    (ytId ? dynamicTr[ytId] : undefined) ||
    dynamicTr[video.slug] ||
    (ytId ? pack[ytId] : undefined) ||
    pack[video.slug] ||
    null;

  const pubMeta =
    (ytId ? dynamicPub[ytId] : undefined) ||
    dynamicPub[video.slug] ||
    (ytId ? publishOverlay.byKey?.[ytId] : undefined) ||
    publishOverlay.byKey?.[video.slug] ||
    null;

  const trFa =
    video.translations?.find((t) => t.languages_code.startsWith('fa')) ||
    video.translations?.[0];

  const transcriptMarkdown =
    trRec?.transcriptMarkdown || trFa?.transcript_markdown || '';
  const segments =
    trRec?.segments?.length
      ? trRec.segments
      : parseTimestampedMarkdownToSegments(transcriptMarkdown, video.duration_seconds);

  const revisions = await getVideoTranscriptRevisionsFromNeon(key, 10);

  const publicHref =
    video.pillar === 'human_rights_dadkhahi'
      ? `/fa/human-rights/speeches/${video.slug}`
      : `/fa/media/videos/${video.slug}`;

  return NextResponse.json(
    {
      ok: true,
      video: {
        key,
        slug: video.slug,
        youtubeVideoId: ytId,
        vimeoUrl: video.vimeo_url || null,
        selfHostedAudio: video.self_hosted_audio_url || null,
        selfHostedHls: video.self_hosted_hls_url || null,
        title: trFa?.title || video.slug,
        description: trFa?.description || null,
        pillar: video.pillar,
        seriesSlug: video.series_slug || null,
        spokenLanguage: resolveVideoSpokenLanguage(video),
        durationSeconds: video.duration_seconds || trRec?.durationSec || null,
        eventDate: video.event_date,
        publicHref,
      },
      transcript: {
        sourceLang: trRec?.sourceLang || (resolveVideoSpokenLanguage(video) === 'fr' ? 'fr' : resolveVideoSpokenLanguage(video) === 'en' ? 'en' : 'fa'),
        method: trRec?.method || video.transcript_method || null,
        wordCount: trRec?.wordCount || countWords(transcriptMarkdown),
        segments,
        chapters: trRec?.chapters || video.transcript_chapters || [],
        transcriptMarkdown,
        updatedAt: trRec?.updatedAt || null,
      },
      publishState: {
        status: video.transcript_publish_status || 'draft_hidden',
        publishedAt: pubMeta?.publishedAt || null,
        updatedAt: pubMeta?.updatedAt || null,
        editorNote: pubMeta?.editorNote || null,
      },
      revisions,
    },
    { headers: { 'Cache-Control': 'no-store' } }
  );
}

export async function PATCH(request: NextRequest) {
  if (!isStudioRequestAuthorized(request)) {
    return NextResponse.json({ ok: false, error: 'Unauthorized' }, { status: 401 });
  }

  try {
    await hydrateDynamicCmsFromNeonIfNeeded();
    const raw = await request.json();
    const parsed = PatchTranscriptSchema.safeParse(raw);
    if (!parsed.success) {
      return NextResponse.json(
        { ok: false, error: 'داده‌های ارسالی معتبر نیست.', issues: parsed.error.issues },
        { status: 400 }
      );
    }

    const d = parsed.data;
    const video = await getVideoSpeechBySlug(d.slug, 'fa');
    const ytId = d.youtubeVideoId?.trim() || video?.youtube_video_id?.trim() || null;
    const key = ytId || d.slug;
    const nowIso = new Date().toISOString();

    const pack = loadVideoTranscriptsPack();
    const dynamicTr = getDynamicVideoTranscriptsSync();
    const existingTr =
      (ytId ? dynamicTr[ytId] : undefined) ||
      dynamicTr[d.slug] ||
      (ytId ? pack[ytId] : undefined) ||
      pack[d.slug] ||
      null;

    const effectiveSpokenLang: VideoSpokenLanguage =
      d.spokenLanguage || (video ? resolveVideoSpokenLanguage(video) : 'fa');
    const effectiveSourceLang: 'fa' | 'fr' | 'en' =
      d.sourceLang ||
      (effectiveSpokenLang === 'fr' ? 'fr' : effectiveSpokenLang === 'en' ? 'en' : 'fa');

    let finalRecord: VideoTranscriptRecord | null = existingTr;

    // Update transcript content when segments or markdown are provided
    if (d.segments !== undefined || d.transcriptMarkdown !== undefined) {
      let cleanSegments: VideoTranscriptSegment[] = existingTr?.segments || [];
      let finalMarkdown = existingTr?.transcriptMarkdown || '';
      let finalChapters: VideoTranscriptChapter[] = existingTr?.chapters || [];

      if (d.segments && d.segments.length > 0) {
        const built = buildMarkdownAndChaptersFromSegments(
          d.segments,
          d.applyPersianNormalization && effectiveSourceLang === 'fa'
        );
        cleanSegments = built.cleanSegments;
        finalMarkdown = built.markdown;
        finalChapters = built.chapters;
      } else if (typeof d.transcriptMarkdown === 'string') {
        finalMarkdown =
          d.applyPersianNormalization && effectiveSourceLang === 'fa'
            ? normalizePersianText(d.transcriptMarkdown)
            : d.transcriptMarkdown.trim();
        const parsedSegs = parseTimestampedMarkdownToSegments(
          finalMarkdown,
          existingTr?.durationSec || video?.duration_seconds
        );
        if (parsedSegs.length > 0) {
          cleanSegments = parsedSegs;
        }
      }

      if (existingTr) {
        await saveVideoTranscriptRevisionToNeon(
          key,
          existingTr,
          d.action === 'publish' ? 'نسخهٔ پیش از انتشار رسمی' : 'ذخیرهٔ پیش‌نویس قبلی'
        );
      }

      finalRecord = {
        key,
        sourceLang: effectiveSourceLang,
        method: 'professor_edited',
        durationSec: existingTr?.durationSec || video?.duration_seconds || undefined,
        wordCount: countWords(finalMarkdown),
        chapters: finalChapters,
        segments: cleanSegments,
        transcriptMarkdown: finalMarkdown,
        updatedAt: nowIso,
      };

      writeVideoTranscriptEntry(key, finalRecord);
      await persistVideoTranscriptToNeon(key, finalRecord, d.slug);
    }

    // Update publish visibility state + optional language/series overrides
    const overlay = structuredClone(loadVideoTranscriptPublishOverlay());
    const dynamicPub = getDynamicVideoPublishStatesSync();
    const prevPub = dynamicPub[key] || overlay.byKey[key];

    let nextStatus: VideoTranscriptPublishStatus =
      prevPub?.status || overlay.defaultPublicPolicy || 'draft_hidden';
    if (d.action === 'publish') {
      if (!finalRecord || (!finalRecord.transcriptMarkdown?.trim() && !finalRecord.segments?.length)) {
        return NextResponse.json(
          { ok: false, error: 'برای انتشار، متن ویدیو نمی‌تواند خالی باشد.' },
          { status: 400 }
        );
      }
      nextStatus = 'published';
    } else if (d.action === 'unpublish') {
      nextStatus = 'draft_hidden';
    }

    const nextPubEntry = {
      status: nextStatus,
      publishedAt: nextStatus === 'published' ? nowIso : prevPub?.publishedAt ?? null,
      updatedAt: nowIso,
      spokenLanguageOverride: d.spokenLanguage ?? prevPub?.spokenLanguageOverride ?? null,
      seriesSlugOverride: d.seriesSlug !== undefined ? d.seriesSlug : (prevPub?.seriesSlugOverride ?? null),
      editorNote: d.editorNote !== undefined ? d.editorNote : (prevPub?.editorNote ?? null),
    };

    overlay.byKey[key] = nextPubEntry;
    overlay.updatedAt = nowIso;
    writeVideoTranscriptPublishOverlay(overlay);
    await persistVideoPublishStateToNeon(key, nextPubEntry);
    await bumpKnowledgeBaseVersion(`video_transcript_${d.action}:${d.slug}`, 'videos', d.slug);

    invalidateCmsCollectionsCache('videos');

    // Revalidate public routes instantaneously
    for (const loc of ['fa', 'fr', 'en']) {
      revalidatePath(`/${loc}/media`);
      revalidatePath(`/${loc}/media/videos/${d.slug}`);
      revalidatePath(`/${loc}/human-rights`);
      revalidatePath(`/${loc}/human-rights/speeches/${d.slug}`);
      revalidatePath(`/${loc}/hafez`);
    }

    return NextResponse.json({
      ok: true,
      key,
      slug: d.slug,
      status: nextStatus,
      wordCount: finalRecord?.wordCount || 0,
      segmentCount: finalRecord?.segments?.length || 0,
      publishedAt: nextPubEntry.publishedAt,
      updatedAt: nowIso,
    });
  } catch (err) {
    return NextResponse.json(
      { ok: false, error: err instanceof Error ? err.message : 'خطا در ذخیره یا انتشار متن ویدیو' },
      { status: 500 }
    );
  }
}
