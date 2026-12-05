import type { VideoSpeech, VideoTranscriptRecord } from '@makaremi/shared';
import { getVideoHealthManifest, getVideoSpeeches } from './cms';
import {
  loadAsrPendingQueue,
  loadAsrSkippedUnavailable,
  loadVideoTranscriptsPack,
} from './vault-loader';

export interface LatestTranscribedVideoItem {
  key: string;
  slug: string | null;
  href: string | null;
  title: string;
  wordCount: number;
  segmentCount: number;
  method: VideoTranscriptRecord['method'];
  sourceLang: 'fa' | 'fr' | 'en';
  updatedAt: string;
}

export interface NextPendingVideoItem {
  youtubeVideoId: string;
  slug: string;
  title: string;
  durationSec: number;
  sourceLang: 'fa' | 'fr' | 'en';
}

export interface VideoTranscriptionProgressSnapshot {
  totalVideosInArchive: number;
  uniqueYoutubeVideos: number;
  transcribedVideosCount: number;
  transcriptPackCount: number;
  totalTranscriptWords: number;
  totalTranscriptSegments: number;
  asrQueueTotalItems: number;
  asrPendingRemainingCount: number;
  asrPendingRemainingHours: number;
  asrSkippedUnavailableCount: number;
  asrSkippedMusicOnlyCount: number;
  completionPercent: number;
  methodsBreakdown: {
    asrVerified: number;
    vaultEditorial: number;
    youtubeCaptions: number;
    professorEdited: number;
  };
  lastTranscriptUpdatedAt: string | null;
  latestTranscribed: LatestTranscribedVideoItem[];
  nextPendingSample: NextPendingVideoItem[];
  flaggedForStudioCount: number;
  healthyStreamsCount: number;
  generatedAt: string;
}

function isSubstantiveTranscript(raw?: string | null): boolean {
  if (!raw) return false;
  return raw.replace(/https?:\/\/\S+/gi, '').replace(/\s+/g, ' ').trim().length >= 300;
}

/**
 * Single Source of Truth for live video archive & YouTube ASR transcription progress.
 * Reads directly from mtime-tracked `videos.json`, `asr-pending-queue.json`, and
 * `asr-skipped-unavailable.json` so Pishkhan, System Status, Media Hub, `/api/health`,
 * OpenGraph, and `/llms.txt` automatically reflect every 6-hour ASR batch with zero
 * manual edits.
 */
export async function getVideoTranscriptionProgress(
  preloadedVideos?: VideoSpeech[]
): Promise<VideoTranscriptionProgressSnapshot> {
  const videos = (preloadedVideos || (await getVideoSpeeches('fa'))).filter(
    (v) => v.slug !== '5668'
  );
  const pack = loadVideoTranscriptsPack();
  const queue = loadAsrPendingQueue();
  const skipped = loadAsrSkippedUnavailable();
  const healthManifest = getVideoHealthManifest();

  const videoByYtId = new Map<string, VideoSpeech>();
  const videoBySlug = new Map<string, VideoSpeech>();
  const uniqueYtIds = new Set<string>();

  for (const v of videos) {
    videoBySlug.set(v.slug, v);
    const yt = v.youtube_video_id?.trim();
    if (yt) {
      uniqueYtIds.add(yt);
      if (!videoByYtId.has(yt)) videoByYtId.set(yt, v);
    }
  }

  const doneKeySet = new Set<string>();
  let totalTranscriptWords = 0;
  let totalTranscriptSegments = 0;
  const methodsBreakdown = {
    asrVerified: 0,
    vaultEditorial: 0,
    youtubeCaptions: 0,
    professorEdited: 0,
  };

  let lastTranscriptUpdatedAt: string | null = null;
  const recentCandidates: LatestTranscribedVideoItem[] = [];

  for (const [rawKey, rec] of Object.entries(pack)) {
    if (!rec || typeof rec !== 'object') continue;
    const cleanKey = rawKey.replace(/^yt:/i, '');
    doneKeySet.add(rawKey);
    doneKeySet.add(cleanKey);

    const wc = Number(rec.wordCount) || 0;
    const sc = Array.isArray(rec.segments) ? rec.segments.length : 0;
    totalTranscriptWords += wc;
    totalTranscriptSegments += sc;

    if (rec.method === 'asr_verified') methodsBreakdown.asrVerified += 1;
    else if (rec.method === 'vault_editorial') methodsBreakdown.vaultEditorial += 1;
    else if (rec.method === 'youtube_captions') methodsBreakdown.youtubeCaptions += 1;
    else if (rec.method === 'professor_edited') methodsBreakdown.professorEdited += 1;

    if (rec.updatedAt && (!lastTranscriptUpdatedAt || rec.updatedAt > lastTranscriptUpdatedAt)) {
      lastTranscriptUpdatedAt = rec.updatedAt;
    }

    const matchedVideo = videoByYtId.get(cleanKey) || videoBySlug.get(cleanKey) || null;
    const trFa =
      matchedVideo?.translations?.find((t) => t.languages_code.startsWith('fa')) ||
      matchedVideo?.translations?.[0];
    const slug = matchedVideo?.slug || null;
    const href = slug
      ? matchedVideo?.pillar === 'human_rights_dadkhahi'
        ? `/fa/human-rights/speeches/${slug}`
        : `/fa/media/videos/${slug}`
      : null;

    recentCandidates.push({
      key: cleanKey,
      slug,
      href,
      title: trFa?.title || cleanKey,
      wordCount: wc,
      segmentCount: sc,
      method: rec.method || 'asr_verified',
      sourceLang: rec.sourceLang || 'fa',
      updatedAt: rec.updatedAt || '',
    });
  }

  recentCandidates.sort((a, b) => (b.updatedAt || '').localeCompare(a.updatedAt || ''));

  const skippedIdSet = new Set<string>();
  let asrSkippedMusicOnlyCount = 0;
  let asrSkippedPrivateOrDeletedCount = 0;
  for (const [k, entry] of Object.entries(skipped)) {
    const clean = k.replace(/^yt:/i, '');
    skippedIdSet.add(k);
    skippedIdSet.add(clean);
    if (entry?.youtubeVideoId) skippedIdSet.add(entry.youtubeVideoId);
    if ((entry?.reason || '').toLowerCase().includes('no_speech_or_music_only')) {
      asrSkippedMusicOnlyCount += 1;
    } else {
      asrSkippedPrivateOrDeletedCount += 1;
    }
  }

  const queueItems = Array.isArray(queue?.items) ? queue.items : [];
  const pendingItems = queueItems.filter((item) => {
    const id = item.youtubeVideoId?.trim();
    if (!id) return false;
    return !doneKeySet.has(id) && !doneKeySet.has(`yt:${id}`) && !skippedIdSet.has(id);
  });

  const pendingDurationSec = pendingItems.reduce((acc, it) => acc + (Number(it.durationSec) || 0), 0);
  const asrPendingRemainingHours = Number((pendingDurationSec / 3600).toFixed(1));

  const videosWithSubstantiveTranscript = videos.filter((v) =>
    (v.translations || []).some((t) => isSubstantiveTranscript(t.transcript_markdown))
  ).length;

  const transcriptPackCount = Object.keys(pack).length;
  const transcribedVideosCount = Math.max(transcriptPackCount, videosWithSubstantiveTranscript);
  const effectiveDenominator = Math.max(1, transcriptPackCount + pendingItems.length);
  const completionPercent = Math.min(
    100,
    Number(((transcriptPackCount / effectiveDenominator) * 100).toFixed(1))
  );

  const flaggedCount = healthManifest?.flaggedForStudio?.length ?? asrSkippedPrivateOrDeletedCount;
  const healthyStreamsCount = Math.max(
    healthManifest?.healthyCount ?? 0,
    Math.max(0, uniqueYtIds.size - asrSkippedPrivateOrDeletedCount)
  );

  return {
    totalVideosInArchive: videos.length,
    uniqueYoutubeVideos: uniqueYtIds.size,
    transcribedVideosCount,
    transcriptPackCount,
    totalTranscriptWords,
    totalTranscriptSegments,
    asrQueueTotalItems: queueItems.length,
    asrPendingRemainingCount: pendingItems.length,
    asrPendingRemainingHours,
    asrSkippedUnavailableCount: Object.keys(skipped).length,
    asrSkippedMusicOnlyCount,
    completionPercent,
    methodsBreakdown,
    lastTranscriptUpdatedAt,
    latestTranscribed: recentCandidates.slice(0, 6),
    nextPendingSample: pendingItems.slice(0, 4).map((it) => ({
      youtubeVideoId: it.youtubeVideoId,
      slug: it.slug,
      title: it.titleFa || it.slug,
      durationSec: Number(it.durationSec) || 0,
      sourceLang: it.sourceLang || 'fa',
    })),
    flaggedForStudioCount: flaggedCount,
    healthyStreamsCount,
    generatedAt: new Date().toISOString(),
  };
}
