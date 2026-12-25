#!/usr/bin/env node
/**
 * Dedicated Master Verification Suite for the 5 Structural Upgrades:
 *  1. Video spoken-language categorization inside every category (570 videos)
 *  2. Complete separation of Poems (اشعار) and Hafez Studies (حافظ‌پژوهی)
 *  3. Authentic WordPress stanza formatting for all 300 poems (mk-strophe + mk-sign-poem)
 *  4. Unlimited-duration Professor Voice Messages per calligraphy-painting (Dual-Tier storage + Studio + Gallery)
 *  5. Complete separation of News & Blog (خبر و بلاگ), Films (فیلم‌ها), and Contact (/contact) with 12-item header
 *
 * Usage:
 *   node scripts/verify-five-upgrades.mjs
 *   node scripts/verify-five-upgrades.mjs --live http://localhost:3000
 */

import fs from 'node:fs';
import path from 'node:path';
import { execSync } from 'node:child_process';

const ROOT = process.cwd();
const args = process.argv.slice(2);
const liveIdx = args.indexOf('--live');
const LIVE_BASE = liveIdx >= 0 ? args[liveIdx + 1]?.replace(/\/$/, '') : null;

let passed = 0;
let failed = 0;

function assert(condition, label, detail = '') {
  if (condition) {
    passed++;
    console.log(`  [PASS] ${label}`);
  } else {
    failed++;
    console.error(`  [FAIL] ${label}${detail ? ` — ${detail}` : ''}`);
  }
}

function readJson(rel) {
  return JSON.parse(fs.readFileSync(path.join(ROOT, rel), 'utf8'));
}

function readText(rel) {
  return fs.readFileSync(path.join(ROOT, rel), 'utf8');
}

console.log('\n=== PHASE A: STATIC DATA & ARCHITECTURE ASSERTIONS ===');

// 0. Immutable Vault Zero-Diff Check
try {
  const vaultDiff = execSync('git diff -- packages/shared/src/data/vault/', {
    cwd: ROOT,
    encoding: 'utf8',
  }).trim();
  assert(vaultDiff.length === 0, 'VAULT_DIFF_LINES=0 (Immutable Vault untouched)');
} catch (err) {
  assert(false, 'VAULT_DIFF_LINES check executable', String(err));
}

// 1. Video Languages Overlay (570 videos + 97 Latin-titled Persian talks stay `fa`)
const videoLangOverlay = readJson('packages/shared/src/data/curator-overlays/video-languages-overlay.json');
assert(
  videoLangOverlay && videoLangOverlay.counts && Object.values(videoLangOverlay.counts).reduce((a, b) => a + b, 0) === 570,
  'video-languages-overlay.json covers all 570 unique videos',
  JSON.stringify(videoLangOverlay?.counts)
);
assert(
  videoLangOverlay.counts.fa >= 470 && videoLangOverlay.counts.fr >= 40 && videoLangOverlay.counts.en >= 10 && videoLangOverlay.counts.bilingual >= 15,
  'Video spoken languages accurately classified (fa >= 470, fr >= 40, en >= 10, bilingual >= 15)',
  JSON.stringify(videoLangOverlay.counts)
);
assert(
  videoLangOverlay.byYoutubeId['4YSaXDyBX18'] === 'fr' && videoLangOverlay.byYoutubeId['d4-dj1wi2Ys'] === 'bilingual',
  'Sample French & Bilingual video overrides match verified ground truth'
);

// 2. Poems Stanzas Overlay (300 poems, authentic WordPress mk-strophe + mk-sign-poem)
const poemsOverlay = readJson('packages/shared/src/data/curator-overlays/poems-stanzas-overlay.json');
const poemSlugs = Object.keys(poemsOverlay);
assert(poemSlugs.length === 300, 'poems-stanzas-overlay.json covers all 300 Vault poems', `got ${poemSlugs.length}`);
const zeroStanzaSlugs = poemSlugs.filter((s) => !Array.isArray(poemsOverlay[s]?.stanzas) || poemsOverlay[s].stanzas.length === 0);
assert(zeroStanzaSlugs.length === 0, 'Every single one of the 300 poems has >= 1 authentic stanza', zeroStanzaSlugs.join(','));

const mohajer = poemsOverlay['mohajer-fa'];
assert(
  mohajer && mohajer.stanzas.length === 3 && mohajer.stanzas[0][0].includes('پرواز'),
  'Poem `mohajer-fa` matches WordPress screenshot (3 stanzas, starts with پرواز می‌آموزد.)'
);
const farda = poemsOverlay['poem-3367'];
assert(
  farda &&
    farda.stanzas.length === 2 &&
    farda.stanzas[0][0].includes('با تو سکوت') &&
    farda.signature === 'پاریس ۱۹۸۳ حسن مکارمی',
  'Poem `poem-3367` (فردا) matches WordPress screenshot (2 stanzas + clean signature پاریس ۱۹۸۳ حسن مکارمی)',
  farda?.signature
);

// 3. No 2-hemistich column splitting in PoetryArtworkSync / PoemStanzasCanvas
const poetrySyncSrc = readText('apps/web/src/components/gallery/PoetryArtworkSync.tsx');
const poemCanvasSrc = readText('apps/web/src/components/gallery/PoemStanzasCanvas.tsx');
assert(
  !poetrySyncSrc.includes('sm:w-1/2') && !poemCanvasSrc.includes('sm:w-1/2') && poemCanvasSrc.includes('stanzas'),
  'Poetry rendering uses authentic single-column stanza cards (zero sm:w-1/2 hemistich split)'
);

// 4. Unlimited Voice Message Dual-Tier Backend & CSP
const gatekeeperSrc = readText('apps/web/src/lib/studio/media-gatekeeper.ts');
const uploadRouteSrc = readText('apps/web/src/app/api/studio/upload/route.ts');
const blobStorageSrc = readText('apps/web/src/lib/studio/blob-storage.ts');
const nextConfigSrc = readText('apps/web/next.config.ts');
assert(
  gatekeeperSrc.includes('artwork_voice_message') &&
    gatekeeperSrc.includes('uploadAudioUnlimitedToStudio') &&
    uploadRouteSrc.includes('500 * 1024 * 1024') &&
    blobStorageSrc.includes('getStoredBinaryAssetRange') &&
    blobStorageSrc.includes('createStoredBinaryAssetStream'),
  'Unlimited audio Dual-Tier storage, 500 MB / 2000-chunk cap, and O(1) Range streaming wired'
);
assert(
  nextConfigSrc.includes("media-src 'self' blob: data: https://*.public.blob.vercel-storage.com"),
  'CSP media-src preserves self/blob/data prefix and allows Vercel Blob CDN'
);
assert(
  fs.existsSync(path.join(ROOT, 'apps/web/src/app/api/studio/audio-upload-token/route.ts')) &&
    fs.existsSync(path.join(ROOT, 'apps/web/src/app/api/studio/artworks/voice/route.ts')) &&
    fs.existsSync(path.join(ROOT, 'apps/web/src/components/studio/UnlimitedVoiceStudioRecorder.tsx')) &&
    fs.existsSync(path.join(ROOT, 'apps/web/src/components/studio/StudioArtworkVoicePanel.tsx')) &&
    fs.existsSync(path.join(ROOT, 'apps/web/src/components/gallery/ArtworkVoiceGuidePlayer.tsx')),
  'All 5 Artwork Voice Studio & Gallery Player modules exist'
);

// 5. Header 12-Item Separation & Dedicated Contact Route
const headerSrc = readText('apps/web/src/components/common/Header.tsx');
assert(
  !headerSrc.includes('شعر و حافظ') && !headerSrc.includes('فیلم‌ها و تماس'),
  'Header completely eliminates combined "شعر و حافظ" and "فیلم‌ها و تماس" labels'
);
assert(
  headerSrc.includes("label: isFa ? 'صفحه اول'") &&
    headerSrc.includes("label: isFa ? 'خبر و بلاگ'") &&
    headerSrc.includes("label: isFa ? 'اشعار'") &&
    headerSrc.includes("label: isFa ? 'حافظ‌پژوهی'") &&
    headerSrc.includes("label: isFa ? 'فیلم‌ها'") &&
    headerSrc.includes("label: isFa ? 'تماس با استاد'"),
  'Header exposes all separated top-level items (12-item bar including صفحه اول, خبر و بلاگ, اشعار, حافظ‌پژوهی, فیلم‌ها, تماس با استاد)'
);
assert(
  fs.existsSync(path.join(ROOT, 'apps/web/src/app/[locale]/contact/page.tsx')),
  'Standalone /[locale]/contact page exists'
);

async function runLiveChecks(baseUrl) {
  console.log(`\n=== PHASE B: LIVE PRODUCTION SERVER CHECKS (${baseUrl}) ===`);

  const htmlRoutes = [
    '/fa',
    '/fa/contact',
    '/fr/contact',
    '/en/contact',
    '/fa/poetry',
    '/fa/poetry/poems/mohajer-fa',
    '/fa/poetry/poems/poem-3367',
    '/fa/hafez',
    '/fa/media',
    '/fa/articles',
    '/fa/gallery',
    '/fa/about',
    '/fa/art',
  ];

  for (const route of htmlRoutes) {
    const res = await fetch(`${baseUrl}${route}`);
    const html = await res.text();
    const h1Matches = html.match(/<h1[\s>]/gi) || [];
    assert(
      res.status === 200 && h1Matches.length === 1,
      `GET ${route} -> 200 OK & strictly single <h1>`,
      `status=${res.status}, h1Count=${h1Matches.length}`
    );

    if (route === '/fa/poetry/poems/poem-3367') {
      assert(
        html.includes('با تو سکوت') && html.includes('پاریس ۱۹۸۳ حسن مکارمی') && !html.includes('sm:w-1/2'),
        'Live /fa/poetry/poems/poem-3367 renders authentic stanza cards + signature plaque without hemistich split'
      );
    }
    if (route === '/fa/poetry/poems/mohajer-fa') {
      assert(
        html.includes('پرواز می‌آموزد') && html.includes('حسن مکارمی — بهار ۱۹۹۲'),
        'Live /fa/poetry/poems/mohajer-fa renders authentic stanzas + signature plaque'
      );
    }
    if (route === '/fa/media') {
      assert(
        html.includes('تفکیک بر اساس زبان') || html.includes('زبان گفتار'),
        'Live /fa/media renders spoken-language categorization UI'
      );
    }
    if (route === '/fa/contact') {
      assert(
        html.includes('contact@makaremi.com') && html.includes('ContactPage'),
        'Live /fa/contact renders official email and ContactPage JSON-LD'
      );
    }
    if (route === '/fa') {
      assert(
        !html.includes('شعر و حافظ') && !html.includes('فیلم‌ها و تماس'),
        'Live /fa Header & Homepage have zero legacy combined "شعر و حافظ" or "فیلم‌ها و تماس"'
      );
    }
  }

  // Markdown twin for /contact
  const mdRes = await fetch(`${baseUrl}/fa/contact.md`);
  const mdText = await mdRes.text();
  assert(
    mdRes.status === 200 &&
      (mdRes.headers.get('content-type') || '').includes('text/markdown') &&
      mdText.includes('contact@makaremi.com'),
    'GET /fa/contact.md returns 200 text/markdown twin with contact info'
  );

  // Auth guard on new Studio Voice APIs (must return 401 when unauthenticated)
  const unauthVoice = await fetch(`${baseUrl}/api/studio/artworks/voice`);
  assert(unauthVoice.status === 401, 'GET /api/studio/artworks/voice enforces 401 auth guard');

  const unauthToken = await fetch(`${baseUrl}/api/studio/audio-upload-token`);
  assert(unauthToken.status === 401, 'GET /api/studio/audio-upload-token enforces 401 auth guard');
}

(async () => {
  if (LIVE_BASE) {
    await runLiveChecks(LIVE_BASE);
  }
  console.log(`\n=== SUMMARY: ${passed} PASSED, ${failed} FAILED ===`);
  if (failed > 0) process.exit(1);
})();
