#!/usr/bin/env node
/**
 * Phase 1 — Official YouTube Channel Discovery, Playlist Inventory & Diff Auditor
 * Target Channel: https://www.youtube.com/@HassanMakaremiOfficial
 *   - /playlists (plus full flat-playlist expansion of each playlist)
 *   - /videos
 *   - /streams
 *
 * Architectural Guarantees:
 *   - Uses `python -m yt_dlp --flat-playlist --dump-single-json` ONLY (0 audio/video downloads).
 *   - Read-only against `packages/shared/src/data/vault/videos.json` (261 records / 235 unique YT IDs)
 *     and `packages/shared/src/data/transcripts/videos.json` (229 transcripts).
 *   - Classifies every discovered video into:
 *       1. ALREADY_IN_SITE_WITH_TRANSCRIPT
 *       2. IN_SITE_MISSING_TRANSCRIPT
 *       3. NEW_FROM_CHANNEL_NOT_IN_SITE (grouped by playlist + mapped via classifyPillar & classifyVideoSeries)
 *   - Writes full JSON manifest to:
 *       `packages/shared/src/data/curator-overlays/youtube-channel-diff-manifest.json`
 */

import fs from 'node:fs';
import path from 'node:path';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { fileURLToPath } from 'node:url';

const execFileAsync = promisify(execFile);

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT = path.resolve(__dirname, '..');

const VAULT_VIDEOS_PATH = path.join(ROOT, 'packages/shared/src/data/vault/videos.json');
const VAULT_ARTICLES_PATH = path.join(ROOT, 'packages/shared/src/data/vault/articles.json');
const TRANSCRIPTS_PATH = path.join(ROOT, 'packages/shared/src/data/transcripts/videos.json');
const SKIPPED_UNAVAILABLE_PATH = path.join(
  ROOT,
  'packages/shared/src/data/transcripts/asr-skipped-unavailable.json'
);
const HEALTH_MANIFEST_PATH = path.join(
  ROOT,
  'packages/shared/src/data/curator-overlays/video-health-manifest.json'
);
const CUSTOM_WORKS_PATH = path.join(
  ROOT,
  'packages/shared/src/data/curator-overlays/custom-works.json'
);
const MANIFEST_OUT_PATH = path.join(
  ROOT,
  'packages/shared/src/data/curator-overlays/youtube-channel-diff-manifest.json'
);

const CHANNEL_HANDLE = '@HassanMakaremiOfficial';
const CHANNEL_BASE = `https://www.youtube.com/${CHANNEL_HANDLE}`;
const TAB_URLS = {
  playlists: `${CHANNEL_BASE}/playlists`,
  videos: `${CHANNEL_BASE}/videos`,
  streams: `${CHANNEL_BASE}/streams`,
};

const PYTHON_BIN = fs.existsSync(path.join(ROOT, '.venv/Scripts/python.exe'))
  ? path.join(ROOT, '.venv/Scripts/python.exe')
  : 'python';

const COOKIES_FROM_BROWSER = process.env.YT_COOKIES_FROM_BROWSER || '';
const COOKIES_FILE = process.env.YT_COOKIES_FILE || '';

// ---------------------------------------------------------------------------
// Exact Classification Helpers (Mirrored from scripts/migrate-wp-complete-vault.js)
// ---------------------------------------------------------------------------
function normalizeArabicChars(str) {
  return String(str || '')
    .replace(/[\u064A\u0649]/g, 'ی')
    .replace(/\u0643/g, 'ک')
    .replace(/\u06C0/g, 'هٔ');
}

function detectLanguageFromTitle(title, playlistTitles = []) {
  const sample = `${title || ''} ${playlistTitles.join(' ')}`.trim();
  if (/[\u0600-\u06FF]/.test(sample)) return 'fa';
  if (/[àâçéèêëîïôûùüÿœæ]|\b(le|la|les|de|des|du|un|une|dans|sur|pour|avec|conférence|psychanalyse|calligraphie|poésie)\b/i.test(sample)) {
    return 'fr';
  }
  return 'en';
}

function classifyPillar(categories, title, content = '', defaultPillar = 'cultural_strategy') {
  const normCats = categories.map((c) => normalizeArabicChars(c).toLowerCase());
  const catStr = normCats.join(' ');
  const normTitle = normalizeArabicChars(title).toLowerCase();
  const textSample = `${normTitle} ${normalizeArabicChars(content.slice(0, 600)).toLowerCase()}`;

  if (normCats.some((c) => /روان.?کاو|روان.?پژوه|psychanalyse|psychoanalysis/.test(c))) {
    if (/خاوران|دادخواهی|کشتار\s*۶۷|کشتار\s*67|اعدام|زندانیان\s*سیاسی|lddhi|fidh|تجاوز\s*در\s*زندان/.test(normTitle)) {
      return 'human_rights_dadkhahi';
    }
    return 'psychoanalysis';
  }
  if (normCats.some((c) => /شعر|هنر|حافظ|خوشنویسی|خط\s*نقاشی|نقاشی|شاهنامه|hafez|art|po[eé]sie|unesco|calligraph/.test(c))) {
    return 'art_calligraphy';
  }
  if (normCats.some((c) => /راهبرد|سیاس|فرهنگ|strat[eé]gie/.test(c))) {
    return 'cultural_strategy';
  }

  if (
    /خاوران|دادخواهی|کشتار\s*۶۷|کشتار\s*67|حقوق\s*بشر|اعدام|شکنجه|زندانیان\s*سیاسی|lddhi|fidh|droits\s*de\s*l['’]?homme|human\s*rights|massacre|khavaran|iran\s*tribunal|مادران/.test(
      catStr + ' ' + textSample
    )
  ) {
    return 'human_rights_dadkhahi';
  }
  if (
    /روان.?کاو|psychanalyse|psychoanalysis|لکان|لاکان|lacan|فروید|freud|دولتو|dolto|پومیه|pommier|ناخودآگاه|inconscient|دگرشنیدن|روان.?پژوه|روان.?پریش|روان.?نژند|نام.?پدر|ژوئیسانس|آسیب.?شناسی|خودکشی|افسردگی|بنیادین|سوژه/.test(
      catStr + ' ' + textSample
    )
  ) {
    return 'psychoanalysis';
  }
  if (
    /خوشنویسی|نستعلیق|خط\s*نقاشی|calligraphie|calligraphy|نقاشی|peinture|painting|تابلو|نمایشگاه|exposition|exhibition|شعر|شعرواره|دکلمه|po[eè]me|po[eé]sie|حافظ|hafez|hâfez|شاهنامه|فردوسی|مولانا|سعدی|عطار|سیمرغ|simorq|گالری|هنر/.test(
      catStr + ' ' + normTitle
    )
  ) {
    return 'art_calligraphy';
  }
  if (/جامعه|پژوهش|société|societe|recherche|راهبرد|استراتژ|سرزمین\s*فرهنگی|گذار|دموکراسی|سکولار|مدرنیته|سنت|خشونت|مهاجرت|آموزش/.test(catStr + ' ' + textSample)) {
    return 'cultural_strategy';
  }
  return defaultPillar;
}

function classifyVideoSeries(themes, title, slug, pillar) {
  const norm = normalizeArabicChars(`${title} ${slug} ${themes.join(' ')}`).toLowerCase();
  if (/در\s*روان|روان[\u200c ]?پژوهی|ravan[\s-]?paj|ravanpaj/.test(norm)) {
    return 'dar-ravanpajoohi-ba-makaremi';
  }
  if (/نگاه[\u200c ]?روان.?کاو|نگاهِ\s*روان.?کاو|negah.*ravankav|negah-e-ravankav/.test(norm)) {
    return 'negah-e-ravankav';
  }
  if (/صدای\s*سخن\s*عشق|حافظ|hafez|hâfez/.test(norm)) {
    return 'sedaye-sokhan-eshgh-hafez';
  }
  if (/نمادپردازی|نماد\s*تا\s*نستعلیق|نستعلیق|symbolisme|nastaaliq|nastaeligh|nastaelugh/.test(norm)) {
    return 'az-namadpardazi-ta-nastaaliq';
  }
  if (/۶۰\s*سال|60\s*سال|شصت\s*سال|60-sal|مروری\s*بر\s*شصت|مینا\s*راد|video-4369/.test(norm)) {
    return 'morouri-bar-60-sal-zendegi';
  }
  if (/unesco|یونسکو/.test(norm)) {
    return 'unesco-2009';
  }
  if (
    themes.some((th) => /شعر|شعرواره|po[eé]sie/i.test(normalizeArabicChars(th))) ||
    /شعر\s*[-–:]\s*وید[یئ]و|شعرواره|دکلمه/.test(norm)
  ) {
    return 'video-poems';
  }
  if (pillar === 'human_rights_dadkhahi') {
    return 'human-rights-speeches';
  }
  return 'general';
}

function isSubstantiveTranscript(raw) {
  if (!raw || typeof raw !== 'string') return false;
  const withoutUrls = raw.replace(/https?:\/\/\S+/gi, '').replace(/\s+/g, ' ').trim();
  return withoutUrls.length >= 120 || withoutUrls.split(/\s+/).filter(Boolean).length >= 20;
}

function formatDuration(sec) {
  if (!sec || !Number.isFinite(sec) || sec <= 0) return '—';
  const s = Math.floor(sec);
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const r = s % 60;
  if (h > 0) return `${h}:${String(m).padStart(2, '0')}:${String(r).padStart(2, '0')}`;
  return `${m}:${String(r).padStart(2, '0')}`;
}

function toIsoDateFromEntry(entry) {
  if (typeof entry.upload_date === 'string' && /^\d{8}$/.test(entry.upload_date)) {
    const y = entry.upload_date.slice(0, 4);
    const m = entry.upload_date.slice(4, 6);
    const d = entry.upload_date.slice(6, 8);
    return `${y}-${m}-${d}`;
  }
  const ts = entry.release_timestamp || entry.timestamp;
  if (typeof ts === 'number' && Number.isFinite(ts) && ts > 0) {
    return new Date(ts * 1000).toISOString().slice(0, 10);
  }
  return null;
}

// ---------------------------------------------------------------------------
// yt-dlp Flat-Playlist Runner (Zero Media Download)
// ---------------------------------------------------------------------------
async function fetchFlatJson(url, label) {
  const args = [
    '-m',
    'yt_dlp',
    '--flat-playlist',
    '--dump-single-json',
    '--extractor-args',
    'youtubetab:approximate_date',
    '--js-runtimes',
    'node',
    '--no-warnings',
  ];
  if (COOKIES_FROM_BROWSER) {
    args.push('--cookies-from-browser', COOKIES_FROM_BROWSER);
  } else if (COOKIES_FILE) {
    args.push('--cookies', COOKIES_FILE);
  }
  args.push(url);

  try {
    const { stdout } = await execFileAsync(PYTHON_BIN, args, {
      maxBuffer: 64 * 1024 * 1024,
      timeout: 120000,
    });
    const trimmed = (stdout || '').trim();
    if (!trimmed || trimmed === 'null') {
      return { entries: [], title: label, id: null, note: 'empty_or_absent_tab' };
    }
    return JSON.parse(trimmed);
  } catch (err) {
    const stderr = String(err?.stderr || err?.message || '');
    // Some channels have no /streams tab at all ("This channel has no live tabs")
    if (/does not have a .* tab|no live|404|not found/i.test(stderr)) {
      console.log(`  [INFO] Tab ${label} not active on channel (${url}).`);
      return { entries: [], title: label, id: null, note: 'tab_not_present' };
    }
    throw new Error(`yt-dlp failed on ${label} (${url}): ${stderr.slice(0, 500)}`);
  }
}

function flattenVideoEntries(entries, out = []) {
  if (!Array.isArray(entries)) return out;
  for (const e of entries) {
    if (!e || typeof e !== 'object') continue;
    if (Array.isArray(e.entries)) {
      flattenVideoEntries(e.entries, out);
      continue;
    }
    const id = typeof e.id === 'string' ? e.id.trim() : '';
    if (id && /^[a-zA-Z0-9_-]{11}$/.test(id)) {
      out.push(e);
    }
  }
  return out;
}

function sleep(ms) {
  return new Promise((r) => setTimeout(r, ms));
}

async function main() {
  const t0 = Date.now();
  console.log(`\n=== PHASE 1: DISCOVERING OFFICIAL YOUTUBE CHANNEL (${CHANNEL_HANDLE}) ===`);
  console.log(`Using Python: ${PYTHON_BIN} (flat-playlist metadata only — 0 audio/video downloads)\n`);

  // 1. Load local site data (strictly read-only)
  const vaultVideos = JSON.parse(fs.readFileSync(VAULT_VIDEOS_PATH, 'utf8'));
  const vaultArticles = fs.existsSync(VAULT_ARTICLES_PATH)
    ? JSON.parse(fs.readFileSync(VAULT_ARTICLES_PATH, 'utf8'))
    : [];
  const transcriptsPack = fs.existsSync(TRANSCRIPTS_PATH)
    ? JSON.parse(fs.readFileSync(TRANSCRIPTS_PATH, 'utf8'))
    : {};
  const skippedUnavailable = fs.existsSync(SKIPPED_UNAVAILABLE_PATH)
    ? JSON.parse(fs.readFileSync(SKIPPED_UNAVAILABLE_PATH, 'utf8'))
    : {};
  const healthManifest = fs.existsSync(HEALTH_MANIFEST_PATH)
    ? JSON.parse(fs.readFileSync(HEALTH_MANIFEST_PATH, 'utf8'))
    : null;
  const customWorks = fs.existsSync(CUSTOM_WORKS_PATH)
    ? JSON.parse(fs.readFileSync(CUSTOM_WORKS_PATH, 'utf8'))
    : [];

  // Index vault videos by youtube_video_id
  const vaultByYtId = new Map();
  let nonYtVaultCount = 0;
  for (const v of vaultVideos) {
    const ytId = v.youtube_video_id?.trim();
    if (ytId) {
      if (!vaultByYtId.has(ytId)) vaultByYtId.set(ytId, []);
      vaultByYtId.get(ytId).push(v);
    } else {
      nonYtVaultCount++;
    }
  }

  // Also check custom studio videos & articles with embedded youtube_video_id (for cross-reference)
  const articleByYtId = new Map();
  for (const a of vaultArticles) {
    if (a.youtube_video_id) {
      if (!articleByYtId.has(a.youtube_video_id)) articleByYtId.set(a.youtube_video_id, []);
      articleByYtId.get(a.youtube_video_id).push(a.slug);
    }
  }

  const customVideoYtIds = new Set();
  for (const cw of customWorks) {
    if (cw?.workType === 'video' && cw?.youtubeOrVideoUrl) {
      const m = String(cw.youtubeOrVideoUrl).match(/([a-zA-Z0-9_-]{11})/);
      if (m) customVideoYtIds.add(m[1]);
    }
  }

  const hasTranscriptForYtId = (ytId) => {
    const t = transcriptsPack[ytId];
    if (t && isSubstantiveTranscript(t.transcriptMarkdown)) return true;
    const group = vaultByYtId.get(ytId) || [];
    for (const rec of group) {
      for (const tr of rec.translations || []) {
        if (isSubstantiveTranscript(tr.transcript_markdown)) return true;
      }
    }
    return false;
  };

  console.log(
    `Local Site Baseline: ${vaultVideos.length} vault video records (${vaultByYtId.size} unique YouTube IDs + ${nonYtVaultCount} non-YouTube), ${Object.keys(transcriptsPack).length} saved transcripts in transcripts/videos.json.`
  );

  // 2. Fetch /playlists, /videos, /streams
  console.log('\n[1/4] Fetching /playlists tab...');
  const playlistsTabJson = await fetchFlatJson(TAB_URLS.playlists, 'playlists');
  const rawPlaylistEntries = Array.isArray(playlistsTabJson?.entries) ? playlistsTabJson.entries : [];

  const playlists = [];
  for (const pl of rawPlaylistEntries) {
    const plId = pl?.id || '';
    const plUrl = pl?.url || (plId ? `https://www.youtube.com/playlist?list=${plId}` : '');
    if (!plId && !plUrl) continue;
    playlists.push({
      id: plId,
      title: normalizeArabicChars(pl?.title || plId).trim(),
      url: plUrl.startsWith('http') ? plUrl : `https://www.youtube.com/playlist?list=${plId}`,
      reportedCount: pl?.playlist_count ?? null,
    });
  }
  console.log(`  Found ${playlists.length} playlists on ${CHANNEL_HANDLE}.`);

  console.log('[2/4] Expanding each playlist (flat-playlist metadata only)...');
  const discoveredVideos = new Map(); // ytId -> aggregated metadata
  const playlistSummaries = [];

  const upsertDiscovered = (entry, sourceTab, playlistInfo = null) => {
    const ytId = String(entry.id || '').trim();
    if (!/^[a-zA-Z0-9_-]{11}$/.test(ytId)) return null;

    const existing = discoveredVideos.get(ytId);
    const entryTitleStr = typeof entry.title === 'string' ? entry.title.trim() : '';
    const entryHasRealTitle =
      Boolean(entryTitleStr) &&
      entryTitleStr !== ytId &&
      !/^\[(private|deleted) video\]$/i.test(entryTitleStr);
    const isUnavailablePlaceholder =
      !entryHasRealTitle &&
      !existing?.has_real_title &&
      (!entry.duration || entry.duration <= 0);
    const titleRaw = entryHasRealTitle
      ? entryTitleStr
      : existing?.has_real_title
        ? existing.raw_title
        : entryTitleStr || '[Private or Deleted Video]';
    const durationSec =
      typeof entry.duration === 'number' && entry.duration > 0
        ? Math.round(entry.duration)
        : existing?.duration_seconds || null;
    const pubDate = toIsoDateFromEntry(entry) || existing?.published_at || null;
    const viewCount =
      typeof entry.view_count === 'number' ? entry.view_count : existing?.view_count ?? null;
    const liveStatus = entry.live_status || existing?.live_status || null;

    if (!existing) {
      discoveredVideos.set(ytId, {
        youtube_video_id: ytId,
        title: entryHasRealTitle ? normalizeArabicChars(titleRaw).trim() : titleRaw,
        raw_title: titleRaw,
        has_real_title: entryHasRealTitle,
        is_unavailable_placeholder: isUnavailablePlaceholder || entry.availability === 'private',
        duration_seconds: durationSec,
        duration_human: formatDuration(durationSec),
        published_at: pubDate,
        view_count: viewCount,
        live_status: liveStatus,
        tabs: [sourceTab],
        playlists: playlistInfo ? [{ id: playlistInfo.id, title: playlistInfo.title, position: playlistInfo.position }] : [],
      });
    } else {
      if (entryHasRealTitle && !existing.has_real_title) {
        existing.title = normalizeArabicChars(titleRaw).trim();
        existing.raw_title = titleRaw;
        existing.has_real_title = true;
        existing.is_unavailable_placeholder = false;
      }
      if (durationSec && !existing.duration_seconds) {
        existing.duration_seconds = durationSec;
        existing.duration_human = formatDuration(durationSec);
      }
      if (pubDate && !existing.published_at) {
        existing.published_at = pubDate;
      }
      if (viewCount !== null && existing.view_count === null) {
        existing.view_count = viewCount;
      }
      if (liveStatus && !existing.live_status) {
        existing.live_status = liveStatus;
      }
      if (!existing.tabs.includes(sourceTab)) {
        existing.tabs.push(sourceTab);
      }
      if (playlistInfo && !existing.playlists.some((p) => p.id === playlistInfo.id)) {
        existing.playlists.push({
          id: playlistInfo.id,
          title: playlistInfo.title,
          position: playlistInfo.position,
        });
      }
    }
    return ytId;
  };

  for (let i = 0; i < playlists.length; i++) {
    const pl = playlists[i];
    await sleep(450);
    const plJson = await fetchFlatJson(pl.url, `playlist:${pl.id}`);
    const entries = flattenVideoEntries(plJson?.entries || []);
    const videoIds = [];
    entries.forEach((e, idx) => {
      const id = upsertDiscovered(e, 'playlists', {
        id: pl.id,
        title: pl.title,
        position: idx + 1,
      });
      if (id && !videoIds.includes(id)) videoIds.push(id);
    });
    playlistSummaries.push({
      id: pl.id,
      title: pl.title,
      url: pl.url,
      totalVideosInPlaylist: videoIds.length,
      videoIds,
    });
    console.log(
      `  [${i + 1}/${playlists.length}] ${pl.title} (${pl.id}) -> ${videoIds.length} videos`
    );
  }

  console.log('[3/4] Fetching /videos tab...');
  const videosTabJson = await fetchFlatJson(TAB_URLS.videos, 'videos');
  const videosTabEntries = flattenVideoEntries(videosTabJson?.entries || []);
  for (const e of videosTabEntries) {
    upsertDiscovered(e, 'videos', null);
  }
  console.log(`  Found ${videosTabEntries.length} videos in /videos tab.`);

  console.log('[4/4] Fetching /streams tab...');
  const streamsTabJson = await fetchFlatJson(TAB_URLS.streams, 'streams');
  const streamsTabEntries = flattenVideoEntries(streamsTabJson?.entries || []);
  for (const e of streamsTabEntries) {
    upsertDiscovered(e, 'streams', null);
  }
  console.log(`  Found ${streamsTabEntries.length} entries in /streams tab.`);

  // 3. Enrich & Classify All Discovered Channel Videos
  const alreadyInSiteWithTranscript = [];
  const inSiteMissingTranscriptFromChannel = [];
  const newFromChannelNotInSite = [];
  const unavailablePlaceholdersNew = [];

  for (const [ytId, item] of discoveredVideos.entries()) {
    const playlistTitles = item.playlists.map((p) => p.title);
    const detectedLang = detectLanguageFromTitle(item.title, playlistTitles);
    const proposedPillar = classifyPillar(playlistTitles, item.title, '');
    const proposedSeries = classifyVideoSeries(playlistTitles, item.title, '', proposedPillar);

    const vaultRecords = vaultByYtId.get(ytId) || null;
    const inVault = Boolean(vaultRecords && vaultRecords.length > 0);
    const inCustomWorks = customVideoYtIds.has(ytId);
    const embeddedInArticleSlugs = articleByYtId.get(ytId) || [];
    const hasTranscript = hasTranscriptForYtId(ytId);
    const transcriptMeta = transcriptsPack[ytId] || null;
    const skippedReason = skippedUnavailable[ytId] || null;
    const healthInfo = healthManifest?.byYoutubeId?.[ytId] || null;

    const vaultTitle =
      vaultRecords?.[0]?.translations?.find((t) => (t.languages_code || '').startsWith('fa'))?.title ||
      vaultRecords?.[0]?.translations?.[0]?.title ||
      null;

    const enriched = {
      ...item,
      title: item.has_real_title ? item.title : vaultTitle || item.title,
      detected_lang: detectedLang,
      proposed_pillar: proposedPillar,
      proposed_series_slug: proposedSeries,
      in_vault_videos: inVault,
      in_custom_studio_works: inCustomWorks,
      embedded_in_article_slugs: embeddedInArticleSlugs,
      vault_slugs: vaultRecords ? vaultRecords.map((r) => r.slug) : [],
      vault_title: vaultTitle,
      vault_pillar: vaultRecords?.[0]?.pillar || null,
      vault_series_slug: vaultRecords?.[0]?.series_slug || null,
      transcript_method: transcriptMeta?.method || (hasTranscript ? 'vault_editorial' : null),
      transcript_word_count: transcriptMeta?.wordCount || null,
      skipped_unavailable: skippedReason,
      health_status: healthInfo?.status || null,
    };

    if (inVault || inCustomWorks) {
      if (hasTranscript) {
        alreadyInSiteWithTranscript.push(enriched);
      } else {
        inSiteMissingTranscriptFromChannel.push(enriched);
      }
    } else {
      if (item.is_unavailable_placeholder) {
        unavailablePlaceholdersNew.push(enriched);
      } else {
        newFromChannelNotInSite.push(enriched);
      }
    }
  }

  // Also audit Vault YouTube IDs that were NOT found on @HassanMakaremiOfficial (hosted on external channels / unlisted)
  const siteOnlyWithTranscript = [];
  const siteOnlyMissingTranscript = [];
  for (const [ytId, group] of vaultByYtId.entries()) {
    if (discoveredVideos.has(ytId)) continue;
    const primary = group[0];
    const titleFa =
      primary.translations?.find((t) => (t.languages_code || '').startsWith('fa'))?.title ||
      primary.translations?.[0]?.title ||
      primary.slug;
    const hasTranscript = hasTranscriptForYtId(ytId);
    const rec = {
      youtube_video_id: ytId,
      title: titleFa,
      vault_slugs: group.map((g) => g.slug),
      pillar: primary.pillar,
      series_slug: primary.series_slug,
      transcript_method: transcriptsPack[ytId]?.method || (hasTranscript ? 'vault_editorial' : null),
      transcript_word_count: transcriptsPack[ytId]?.wordCount || null,
      skipped_unavailable: skippedUnavailable[ytId] || null,
      health_status: healthManifest?.byYoutubeId?.[ytId]?.status || null,
      health_reason: healthManifest?.byYoutubeId?.[ytId]?.reason || null,
    };
    if (hasTranscript) {
      siteOnlyWithTranscript.push(rec);
    } else {
      siteOnlyMissingTranscript.push(rec);
    }
  }

  const allInSiteMissingTranscript = [
    ...inSiteMissingTranscriptFromChannel.map((x) => ({ ...x, on_official_channel: true })),
    ...siteOnlyMissingTranscript.map((x) => ({ ...x, on_official_channel: false })),
  ];

  // 4. Per-Playlist Breakdown Table (Duplicates vs Missing Transcript vs New)
  const playlistBreakdown = playlistSummaries.map((pl) => {
    let inSiteWithTranscriptCount = 0;
    let inSiteMissingTranscriptCount = 0;
    let newCount = 0;
    let unavailablePlaceholderCount = 0;
    let newDurationSec = 0;
    const newVideoSamples = [];
    const proposedPillarCounts = {};
    const proposedSeriesCounts = {};

    for (const ytId of pl.videoIds) {
      const item = discoveredVideos.get(ytId);
      if (!item) continue;
      const inSite = vaultByYtId.has(ytId) || customVideoYtIds.has(ytId);
      if (inSite) {
        if (hasTranscriptForYtId(ytId)) inSiteWithTranscriptCount++;
        else inSiteMissingTranscriptCount++;
      } else if (item.is_unavailable_placeholder) {
        unavailablePlaceholderCount++;
      } else {
        newCount++;
        newDurationSec += item.duration_seconds || 0;
        const pTitles = item.playlists.map((p) => p.title);
        const pillar = classifyPillar(pTitles, item.title, '');
        const series = classifyVideoSeries(pTitles, item.title, '', pillar);
        proposedPillarCounts[pillar] = (proposedPillarCounts[pillar] || 0) + 1;
        proposedSeriesCounts[series] = (proposedSeriesCounts[series] || 0) + 1;
        if (newVideoSamples.length < 5) {
          newVideoSamples.push({
            youtube_video_id: ytId,
            title: item.title,
            duration_human: item.duration_human,
          });
        }
      }
    }

    const dominantPillar =
      Object.entries(proposedPillarCounts).sort((a, b) => b[1] - a[1])[0]?.[0] ||
      classifyPillar([pl.title], pl.title, '');
    const dominantSeries =
      Object.entries(proposedSeriesCounts).sort((a, b) => b[1] - a[1])[0]?.[0] ||
      classifyVideoSeries([pl.title], pl.title, '', dominantPillar);

    return {
      playlist_id: pl.id,
      playlist_title: pl.title,
      playlist_url: pl.url,
      total_videos: pl.videoIds.length,
      already_in_site_with_transcript: inSiteWithTranscriptCount,
      in_site_missing_transcript: inSiteMissingTranscriptCount,
      new_not_in_site: newCount,
      unavailable_placeholders: unavailablePlaceholderCount,
      new_duration_hours: Number((newDurationSec / 3600).toFixed(2)),
      proposed_dominant_pillar: dominantPillar,
      proposed_dominant_series_slug: dominantSeries,
      proposed_pillar_breakdown: proposedPillarCounts,
      proposed_series_breakdown: proposedSeriesCounts,
      sample_new_videos: newVideoSamples,
    };
  });

  // Also group NEW_FROM_CHANNEL_NOT_IN_SITE by primary playlist (plus "UNPLAYLISTED" bucket)
  const newGroupedByPlaylist = {};
  for (const vid of newFromChannelNotInSite) {
    const groupKey =
      vid.playlists.length > 0
        ? `${vid.playlists[0].title} (${vid.playlists[0].id})`
        : 'بدون پلی‌لیست (فقط در تب Videos / Streams)';
    if (!newGroupedByPlaylist[groupKey]) {
      newGroupedByPlaylist[groupKey] = {
        count: 0,
        total_duration_hours: 0,
        proposed_pillar: vid.proposed_pillar,
        proposed_series_slug: vid.proposed_series_slug,
        videos: [],
      };
    }
    newGroupedByPlaylist[groupKey].count++;
    newGroupedByPlaylist[groupKey].total_duration_hours = Number(
      (
        newGroupedByPlaylist[groupKey].total_duration_hours +
        (vid.duration_seconds || 0) / 3600
      ).toFixed(2)
    );
    newGroupedByPlaylist[groupKey].videos.push({
      youtube_video_id: vid.youtube_video_id,
      title: vid.title,
      duration_seconds: vid.duration_seconds,
      duration_human: vid.duration_human,
      published_at: vid.published_at,
      detected_lang: vid.detected_lang,
      tabs: vid.tabs,
      all_playlists: vid.playlists.map((p) => p.title),
      proposed_pillar: vid.proposed_pillar,
      proposed_series_slug: vid.proposed_series_slug,
      embedded_in_article_slugs: vid.embedded_in_article_slugs,
    });
  }

  // Summary metrics
  const totalNewDurationSec = newFromChannelNotInSite.reduce(
    (acc, v) => acc + (v.duration_seconds || 0),
    0
  );
  const unplaylistedNewCount = newFromChannelNotInSite.filter(
    (v) => v.playlists.length === 0
  ).length;
  const newByPillar = {};
  const newBySeries = {};
  const newByLang = {};
  for (const v of newFromChannelNotInSite) {
    newByPillar[v.proposed_pillar] = (newByPillar[v.proposed_pillar] || 0) + 1;
    newBySeries[v.proposed_series_slug] = (newBySeries[v.proposed_series_slug] || 0) + 1;
    newByLang[v.detected_lang] = (newByLang[v.detected_lang] || 0) + 1;
  }

  const manifest = {
    generatedAt: new Date().toISOString(),
    elapsedSec: Number(((Date.now() - t0) / 1000).toFixed(1)),
    channel: {
      handle: CHANNEL_HANDLE,
      urls: TAB_URLS,
      playlistsCount: playlists.length,
      videosTabCount: videosTabEntries.length,
      streamsTabCount: streamsTabEntries.length,
      totalUniqueChannelVideoIds: discoveredVideos.size,
    },
    siteBaseline: {
      vaultVideoRecords: vaultVideos.length,
      uniqueVaultYoutubeIds: vaultByYtId.size,
      nonYoutubeVaultRecords: nonYtVaultCount,
      savedTranscriptsCount: Object.keys(transcriptsPack).length,
      skippedUnavailableCount: Object.keys(skippedUnavailable).length,
    },
    summary: {
      ALREADY_IN_SITE_WITH_TRANSCRIPT: {
        onOfficialChannelCount: alreadyInSiteWithTranscript.length,
        onOtherChannelsOrUnlistedCount: siteOnlyWithTranscript.length,
        totalSiteCoveredUniqueYoutubeIds:
          alreadyInSiteWithTranscript.length + siteOnlyWithTranscript.length,
      },
      IN_SITE_MISSING_TRANSCRIPT: {
        onOfficialChannelCount: inSiteMissingTranscriptFromChannel.length,
        onOtherChannelsOrUnlistedCount: siteOnlyMissingTranscript.length,
        totalMissingInSiteCount: allInSiteMissingTranscript.length,
      },
      NEW_FROM_CHANNEL_NOT_IN_SITE: {
        playableNewCount: newFromChannelNotInSite.length,
        unavailablePlaceholderCount: unavailablePlaceholdersNew.length,
        unplaylistedNewCount,
        alsoEmbeddedInArticlesCount: newFromChannelNotInSite.filter(
          (v) => v.embedded_in_article_slugs.length > 0
        ).length,
        totalNewDurationHours: Number((totalNewDurationSec / 3600).toFixed(2)),
        byProposedPillar: newByPillar,
        byProposedSeries: newBySeries,
        byDetectedLanguage: newByLang,
      },
    },
    playlistBreakdown,
    categories: {
      ALREADY_IN_SITE_WITH_TRANSCRIPT: alreadyInSiteWithTranscript,
      IN_SITE_MISSING_TRANSCRIPT: allInSiteMissingTranscript,
      NEW_FROM_CHANNEL_NOT_IN_SITE_BY_PLAYLIST: newGroupedByPlaylist,
      NEW_FROM_CHANNEL_NOT_IN_SITE_FLAT: newFromChannelNotInSite,
      NEW_UNAVAILABLE_PLACEHOLDERS: unavailablePlaceholdersNew,
    },
  };

  fs.mkdirSync(path.dirname(MANIFEST_OUT_PATH), { recursive: true });
  fs.writeFileSync(MANIFEST_OUT_PATH, JSON.stringify(manifest, null, 2), 'utf8');

  console.log('\n=====================================================================');
  console.log('       OFFICIAL YOUTUBE CHANNEL SCREENING & DIFF SUMMARY             ');
  console.log('=====================================================================');
  console.log(`Channel unique videos discovered : ${discoveredVideos.size}`);
  console.log(`  - /playlists count             : ${playlists.length} playlists`);
  console.log(`  - /videos tab entries          : ${videosTabEntries.length}`);
  console.log(`  - /streams tab entries         : ${streamsTabEntries.length}`);
  console.log('---------------------------------------------------------------------');
  console.log(
    `1. ALREADY_IN_SITE_WITH_TRANSCRIPT : ${alreadyInSiteWithTranscript.length} on channel (+ ${siteOnlyWithTranscript.length} external/unlisted = ${alreadyInSiteWithTranscript.length + siteOnlyWithTranscript.length} total in site)`
  );
  console.log(
    `2. IN_SITE_MISSING_TRANSCRIPT      : ${inSiteMissingTranscriptFromChannel.length} on channel (+ ${siteOnlyMissingTranscript.length} external/unlisted = ${allInSiteMissingTranscript.length} total in site)`
  );
  console.log(
    `3. NEW_FROM_CHANNEL_NOT_IN_SITE    : ${newFromChannelNotInSite.length} playable new videos (${(totalNewDurationSec / 3600).toFixed(2)} hours)` +
      (unavailablePlaceholdersNew.length > 0
        ? ` + ${unavailablePlaceholdersNew.length} private/deleted playlist placeholders`
        : '')
  );
  console.log(`   - Unplaylisted (Videos/Streams) : ${unplaylistedNewCount}`);
  console.log(`   - By Pillar                     : ${JSON.stringify(newByPillar)}`);
  console.log(`   - By Series                     : ${JSON.stringify(newBySeries)}`);
  console.log(`   - By Language                   : ${JSON.stringify(newByLang)}`);
  console.log('---------------------------------------------------------------------');
  console.log(`Manifest written to: ${MANIFEST_OUT_PATH}`);
  console.log(`Completed in ${manifest.elapsedSec}s.\n`);
}

main().catch((err) => {
  console.error('\n[FATAL]', err);
  process.exit(1);
});
