#!/usr/bin/env node
/**
 * Phase 3A — Safe Registration of Approved Official YouTube Channel Videos
 * - Reads `packages/shared/src/data/curator-overlays/youtube-channel-diff-manifest.json`
 * - Excludes raw clips < 15 seconds (registers exact 330 main lectures & videos)
 * - Preserves 100% immutability of `packages/shared/src/data/vault/videos.json` (0 diff lines)
 * - Writes typed `VideoSpeech[]` to `packages/shared/src/data/curator-overlays/youtube-channel-videos.json`
 * - Writes playlist series lookup `packages/shared/src/data/curator-overlays/youtube-playlist-series-map.json`
 */

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT = path.resolve(__dirname, '..');

const VAULT_VIDEOS_PATH = path.join(ROOT, 'packages/shared/src/data/vault/videos.json');
const DIFF_MANIFEST_PATH = path.join(
  ROOT,
  'packages/shared/src/data/curator-overlays/youtube-channel-diff-manifest.json'
);
const CHANNEL_VIDEOS_OUT_PATH = path.join(
  ROOT,
  'packages/shared/src/data/curator-overlays/youtube-channel-videos.json'
);
const PLAYLIST_SERIES_MAP_OUT_PATH = path.join(
  ROOT,
  'packages/shared/src/data/curator-overlays/youtube-playlist-series-map.json'
);

const MIN_DURATION_SEC = 15;

function normalizePersianTitle(raw) {
  if (!raw) return '';
  return String(raw)
    .replace(/[\u064A\u0649]/g, 'ی')
    .replace(/\u0643/g, 'ک')
    .replace(/\u0640/g, '')
    .replace(/\u00A0/g, ' ')
    .replace(/[ \t]{2,}/g, ' ')
    .replace(/روان\s*کاوی/g, 'روان‌کاوی')
    .replace(/روان\s*کاو(?=\s|[،.:؟!]|$)/g, 'روان‌کاو')
    .replace(/روان\s*پژوهی/g, 'روان‌پژوهی')
    .replace(/ژاک\s+لاکان/g, 'ژاک لکان')
    .trim();
}

function toDbLangCode(lang) {
  if (lang === 'fr') return 'fr-FR';
  if (lang === 'en') return 'en-US';
  return 'fa-IR';
}

function mapPlaylistToSeriesAndPillar(playlistTitles, title, fallbackPillar, fallbackSeries) {
  const normPlaylists = (playlistTitles || []).map((p) => normalizePersianTitle(p));
  const normTitle = normalizePersianTitle(title).toLowerCase();

  let pillar = fallbackPillar || 'cultural_strategy';
  let series = fallbackSeries || 'general';

  if (normPlaylists.some((p) => /در روان.?پژوهی/.test(p))) {
    pillar = 'psychoanalysis';
    series = 'dar-ravanpajoohi-ba-makaremi';
  } else if (normPlaylists.some((p) => /نگاه روان.?کاو/.test(p))) {
    pillar = 'psychoanalysis';
    series = 'negah-e-ravankav';
  } else if (normPlaylists.some((p) => /روان.?کاوی کاربردی|روان.?کاوی ژاک لکان/.test(p))) {
    pillar = /خاوران|دادخواهی|اعدام|حقوق\s*بشر/.test(normTitle)
      ? 'human_rights_dadkhahi'
      : 'psychoanalysis';
    series = 'ravankavi-karbordi';
  } else if (normPlaylists.some((p) => /صدای سخن عشق/.test(p))) {
    pillar = 'art_calligraphy';
    series = 'sedaye-sokhan-eshgh-hafez';
  } else if (normPlaylists.some((p) => /خط\s*نقاشی/.test(p))) {
    pillar = 'art_calligraphy';
    if (/unesco|یونسکو/.test(normTitle)) {
      series = 'unesco-2009';
    } else if (/نمادپردازی|نستعلیق/.test(normTitle)) {
      series = 'az-namadpardazi-ta-nastaaliq';
    } else {
      series = 'khat-naghashi';
    }
  } else if (normPlaylists.some((p) => /نگاه به جامعه/.test(p))) {
    pillar = /خاوران|دادخواهی|اعدام|شکنجه|کشتار/.test(normTitle)
      ? 'human_rights_dadkhahi'
      : 'cultural_strategy';
    series = 'negah-be-jameeh';
  } else if (normPlaylists.some((p) => /حقوق بشر/.test(p))) {
    pillar = 'human_rights_dadkhahi';
    series = 'human-rights-speeches';
  } else if (pillar === 'art_calligraphy' && series === 'general') {
    series = 'khat-naghashi';
  }

  return { pillar, series };
}

function buildDeterministicSlug(item, seriesSlug, usedSlugs) {
  const ytSuffix = String(item.youtube_video_id)
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '')
    .slice(0, 11);

  const asciiTitle = String(item.title || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/-+/g, '-')
    .replace(/^-|-$/g, '');

  const seriesPrefixMap = {
    'dar-ravanpajoohi-ba-makaremi': 'ravanpajoohi',
    'negah-e-ravankav': 'negah-ravankav',
    'ravankavi-karbordi': 'ravankavi-karbordi',
    'sedaye-sokhan-eshgh-hafez': 'sedaye-eshgh',
    'khat-naghashi': 'khat-naghashi',
    'az-namadpardazi-ta-nastaaliq': 'nastaaliq',
    'unesco-2009': 'unesco-2009',
    'negah-be-jameeh': 'negah-jameeh',
    'human-rights-speeches': 'dadkhahi',
    'morouri-bar-60-sal-zendegi': 'zendegi-60',
    'video-poems': 'video-poem',
    general: 'sokhanrani',
  };

  const basePrefix =
    asciiTitle && /[a-z]{3}/.test(asciiTitle)
      ? asciiTitle.slice(0, 38).replace(/-$/g, '')
      : seriesPrefixMap[seriesSlug] || 'sokhanrani';

  let candidate = `${basePrefix}-${ytSuffix}`.replace(/-+/g, '-').replace(/^-|-$/g, '');
  let counter = 2;
  while (usedSlugs.has(candidate)) {
    candidate = `${basePrefix}-${ytSuffix}-${counter++}`;
  }
  usedSlugs.add(candidate);
  return candidate;
}

function buildDefaultDescription(lang, playlistTitles) {
  const pl = playlistTitles?.[0] ? normalizePersianTitle(playlistTitles[0]) : '';
  if (lang === 'fr') {
    return pl
      ? `Conférence vidéo du Dr Hassan Makaremi — collection officielle « ${pl} » (YouTube @HassanMakaremiOfficial).`
      : 'Conférence et entretien vidéo du Dr Hassan Makaremi sur sa chaîne officielle YouTube.';
  }
  if (lang === 'en') {
    return pl
      ? `Video lecture by Dr. Hassan Makaremi from the official YouTube playlist "${pl}" (@HassanMakaremiOfficial).`
      : 'Official YouTube video lecture and presentation by Dr. Hassan Makaremi.';
  }
  return pl
    ? `سخنرانی و گفتار ویدیویی دکتر حسن مکارمی از فهرست پخش رسمی «${pl}» در کانال یوتیوب.`
    : 'سخنرانی و گفتار ویدیویی دکتر حسن مکارمی در کانال رسمی یوتیوب.';
}

function main() {
  if (!fs.existsSync(DIFF_MANIFEST_PATH)) {
    throw new Error(`Missing diff manifest at ${DIFF_MANIFEST_PATH}. Run discover-youtube-channel-diff.mjs first.`);
  }

  const vaultVideos = JSON.parse(fs.readFileSync(VAULT_VIDEOS_PATH, 'utf8'));
  const diffManifest = JSON.parse(fs.readFileSync(DIFF_MANIFEST_PATH, 'utf8'));

  const usedSlugs = new Set(vaultVideos.map((v) => v.slug));
  const vaultYtIds = new Set(vaultVideos.map((v) => v.youtube_video_id?.trim()).filter(Boolean));

  // Build playlist->series map across BOTH already-in-site and new channel videos
  const playlistSeriesMap = {};
  for (const existingItem of diffManifest.categories.ALREADY_IN_SITE_WITH_TRANSCRIPT || []) {
    const pTitles = (existingItem.playlists || []).map((p) => p.title);
    if (pTitles.length > 0) {
      const { series } = mapPlaylistToSeriesAndPillar(
        pTitles,
        existingItem.title,
        existingItem.vault_pillar,
        existingItem.vault_series_slug
      );
      if (series && series !== 'general') {
        playlistSeriesMap[existingItem.youtube_video_id] = series;
      }
    }
  }

  const allNewCandidates = diffManifest.categories.NEW_FROM_CHANNEL_NOT_IN_SITE_FLAT || [];
  const excludedShortClips = [];
  const registeredVideos = [];

  for (const item of allNewCandidates) {
    const ytId = String(item.youtube_video_id || '').trim();
    if (!ytId || vaultYtIds.has(ytId)) continue;

    const dur = Number(item.duration_seconds || 0);
    if (dur > 0 && dur < MIN_DURATION_SEC) {
      excludedShortClips.push({
        youtube_video_id: ytId,
        duration_seconds: dur,
        title: item.title,
      });
      continue;
    }

    const playlistTitles = (item.playlists || []).map((p) => normalizePersianTitle(p.title));
    const lang = item.detected_lang === 'fr' || item.detected_lang === 'en' ? item.detected_lang : 'fa';
    const cleanTitle = lang === 'fa' ? normalizePersianTitle(item.title) : String(item.title || ytId).trim();
    const { pillar, series } = mapPlaylistToSeriesAndPillar(
      playlistTitles,
      cleanTitle,
      item.proposed_pillar,
      item.proposed_series_slug
    );
    const slug = buildDeterministicSlug(item, series, usedSlugs);
    const eventDate = item.published_at || '2023-01-01';
    const createdAt = `${eventDate}T12:00:00.000Z`;
    const recordId = `yt-channel-${ytId}`;

    if (series && series !== 'general') {
      playlistSeriesMap[ytId] = series;
    }

    registeredVideos.push({
      id: recordId,
      slug,
      event_date: eventDate,
      event_location: null,
      pillar,
      youtube_video_id: ytId,
      vimeo_url: null,
      thumbnail_url: `https://i.ytimg.com/vi/${ytId}/hqdefault.jpg`,
      themes: playlistTitles.length > 0 ? playlistTitles : ['کانال رسمی یوتیوب'],
      series_slug: series,
      legacy_wp_slug: null,
      duration_seconds: dur > 0 ? dur : null,
      status: 'published',
      created_at: createdAt,
      translations: [
        {
          id: `yt-channel-tr-${ytId}-${lang}`,
          videos_speeches_id: recordId,
          languages_code: toDbLangCode(lang),
          title: cleanTitle,
          description: buildDefaultDescription(lang, playlistTitles),
          transcript_markdown: null,
        },
      ],
    });
  }

  // Sort newest first by event_date so recent channel lectures surface cleanly
  registeredVideos.sort((a, b) => String(b.event_date).localeCompare(String(a.event_date)));

  fs.mkdirSync(path.dirname(CHANNEL_VIDEOS_OUT_PATH), { recursive: true });
  fs.writeFileSync(CHANNEL_VIDEOS_OUT_PATH, JSON.stringify(registeredVideos, null, 2), 'utf8');
  fs.writeFileSync(PLAYLIST_SERIES_MAP_OUT_PATH, JSON.stringify(playlistSeriesMap, null, 2), 'utf8');

  const bySeries = {};
  const byPillar = {};
  for (const v of registeredVideos) {
    bySeries[v.series_slug] = (bySeries[v.series_slug] || 0) + 1;
    byPillar[v.pillar] = (byPillar[v.pillar] || 0) + 1;
  }

  console.log('\n=== PHASE 3A: SAFE CHANNEL VIDEO REGISTRATION COMPLETE ===');
  console.log(`Registered playable channel videos : ${registeredVideos.length}`);
  console.log(`Excluded raw clips (< ${MIN_DURATION_SEC}s)       : ${excludedShortClips.length}`);
  for (const ex of excludedShortClips) {
    console.log(`  - [EXCLUDED ${ex.duration_seconds}s] ${ex.youtube_video_id} : ${ex.title}`);
  }
  console.log(`By Pillar : ${JSON.stringify(byPillar)}`);
  console.log(`By Series : ${JSON.stringify(bySeries)}`);
  console.log(`Playlist series lookup entries     : ${Object.keys(playlistSeriesMap).length}`);
  console.log(`Saved overlay -> ${CHANNEL_VIDEOS_OUT_PATH}`);
}

main();
