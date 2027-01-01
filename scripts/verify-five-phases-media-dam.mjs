#!/usr/bin/env node
/**
 * Comprehensive Automated Verification Suite for All 5 Approved Phases:
 *   Phase 1: 7 restored Persian transcripts + 12 gibberish quarantined + zero-login uploader API
 *   Phase 2: Corrected zero-token video language overlay (fa:499, fr:56, en:4, bilingual:11)
 *   Phase 3: Complete 992/992 Flickr photo archive + local originals + WebP thumbs + zero errors
 *   Phase 4: DAM Many-to-Many APIs & local Flickr media server
 *   Phase 5: Temporary global frontend transcript hide gate (ZERO leaks) + Pishkhan Studio APIs
 */

import fs from 'node:fs';
import path from 'node:path';
import { execSync } from 'node:child_process';

const ROOT = process.cwd();
const LIVE_MODE = process.argv.includes('--live');
const BASE_URL = process.env.VERIFY_BASE_URL || 'http://127.0.0.1:3055';

let passed = 0;
let failed = 0;

function assert(cond, label, detail = '') {
  if (cond) {
    passed++;
    console.log(`  [PASS] ${label}`);
  } else {
    failed++;
    console.error(`  [FAIL] ${label}${detail ? ` — ${detail}` : ''}`);
  }
}

async function runStaticChecks() {
  console.log('\n=== STATIC DATA & IMMUTABLE VAULT ASSERTIONS ===');

  // 1. Vault Immutability
  const vaultDiff = execSync('git diff -- packages/shared/src/data/vault/', { encoding: 'utf8' }).trim();
  assert(vaultDiff.length === 0, 'VAULT_DIFF_LINES === 0 (Immutable Vault untouched)');

  // 2. Phase 2 Video Languages Overlay
  const langOv = JSON.parse(
    fs.readFileSync(
      path.join(ROOT, 'packages/shared/src/data/curator-overlays/video-languages-overlay.json'),
      'utf8'
    )
  );
  assert(langOv.version === '2.0.0', 'video-languages-overlay.json upgraded to v2.0.0');
  assert(
    langOv.bySlug['hafez-namayeshgah-mokry-2-ir'] === 'fa' && langOv.byYoutubeId['BeHE2gijnCg'] === 'fa',
    'hafez-namayeshgah-mokry-2-ir (BeHE2gijnCg) fixed from en -> fa'
  );
  assert(
    langOv.byYoutubeId['nDrpJy_S13o'] === 'fa' &&
      langOv.byYoutubeId['8Jm1emZ-Ons'] === 'fa' &&
      langOv.byYoutubeId['O5nv1C2pCEI'] === 'fa',
    'Previously misclassified Persian speeches (Sudwind & Association Culture Libre) fixed to fa'
  );
  assert(
    langOv.byYoutubeId['XdcMToxCkDY'] === 'fr' && langOv.byYoutubeId['5l9rU-wVl80'] === 'fr',
    "Mairie d'Orsay French exhibition videos fixed from en -> fr"
  );
  assert(
    langOv.counts.en === 4 && langOv.counts.fa === 499 && langOv.counts.fr === 56 && langOv.counts.bilingual === 11,
    `Exact language distribution verified (fa=499, fr=56, en=4, bilingual=11)`,
    JSON.stringify(langOv.counts)
  );

  // 3. Phase 1 Restored Persian & Quarantined Gibberish Transcripts
  const trPack = JSON.parse(
    fs.readFileSync(path.join(ROOT, 'packages/shared/src/data/transcripts/videos.json'), 'utf8')
  );
  const restoredIds = ['BeHE2gijnCg', 'nDrpJy_S13o', '8Jm1emZ-Ons', 'AGJNehd6RVI', 'nBjPGDFiudQ', 'c02Rjnl-TZI', 'TRV4DQGWrAg'];
  assert(
    restoredIds.every((id) => trPack[id] && trPack[id].sourceLang === 'fa' && trPack[id].proofreadModel),
    'All 7 restored Persian transcripts present & Gemini-proofread in transcripts/videos.json'
  );
  const quarantinedIds = ['XdcMToxCkDY', '5l9rU-wVl80', 'lJXrv1ZPE5A', 'HVgdA6o4TeQ', 'rrwkRQS1LRk'];
  assert(
    quarantinedIds.every((id) => !trPack[id]),
    'Newly discovered corrupted non-Persian/hallucination transcripts cleanly removed from active pack'
  );

  // 4. Phase 3 Complete 992/992 Flickr Archive
  const flickrCat = JSON.parse(
    fs.readFileSync(
      path.join(ROOT, 'packages/shared/src/data/curator-overlays/flickr-photos-catalog.json'),
      'utf8'
    )
  );
  assert(flickrCat.totalPhotos === 992, `Flickr catalog has exact 992 photos (got ${flickrCat.totalPhotos})`);
  assert(flickrCat.errorsCount === 0, `Flickr download completed with 0 errors (got ${flickrCat.errorsCount})`);
  const origFiles = fs.readdirSync(path.join(ROOT, '.data/flickr-archive/originals'));
  const thumbFiles = fs.readdirSync(path.join(ROOT, '.data/flickr-archive/thumbs'));
  assert(origFiles.length === 992, `Local originals archive holds 992 files (got ${origFiles.length})`);
  assert(thumbFiles.length === 992, `Local WebP thumbnails archive holds 992 files (got ${thumbFiles.length})`);

  // 5. Phase 5A Publish Gate Default State
  const pubState = JSON.parse(
    fs.readFileSync(
      path.join(ROOT, 'packages/shared/src/data/curator-overlays/video-transcript-publish-state.json'),
      'utf8'
    )
  );
  assert(
    pubState.defaultPublicPolicy === 'draft_hidden',
    'Global video transcript publish policy defaults to draft_hidden'
  );
}

async function runLiveChecks() {
  console.log(`\n=== LIVE HTTP & FRONTEND GATE VERIFICATION (${BASE_URL}) ===`);

  const fetchText = async (p) => {
    const res = await fetch(`${BASE_URL}${p}`);
    return { status: res.status, headers: res.headers, text: await res.text() };
  };

  // 1. Video detail page — single H1, video present, transcript HIDDEN
  const v1 = await fetchText('/fa/media/videos/hafez-namayeshgah-mokry-2-ir');
  assert(v1.status === 200, 'GET /fa/media/videos/hafez-namayeshgah-mokry-2-ir returns 200');
  const h1Count1 = (v1.text.match(/<h1\b/gi) || []).length;
  assert(h1Count1 === 1, `Video detail page obeys strict single-<h1> (count=${h1Count1})`);
  assert(
    !v1.text.includes('متن هماهنگ گفتار') && !v1.text.includes('جستجو در متن گفتار'),
    'Unpublished video transcript is 100% hidden on /fa/media/videos/hafez-namayeshgah-mokry-2-ir'
  );

  // 2. Human rights speech page (vault_editorial old WP transcript) — ALSO HIDDEN per Option A!
  const v2 = await fetchText('/fa/human-rights/speeches/khavaran-justice-session');
  assert(v2.status === 200, 'GET /fa/human-rights/speeches/khavaran-justice-session returns 200');
  assert(
    !v2.text.includes('متن هماهنگ گفتار') && !v2.text.includes('جستجو در متن گفتار'),
    'Old vault_editorial transcript is ALSO hidden until professor publishes (Option A verified)'
  );

  // 3. Markdown twin — NO Full Transcript leaked while draft_hidden
  const md1 = await fetchText('/fa/media/videos/hafez-namayeshgah-mokry-2-ir.md');
  assert(md1.status === 200, `GET /fa/media/videos/hafez-namayeshgah-mokry-2-ir.md returns 200 (got ${md1.status})`);
  assert(
    md1.text.includes('Dr. Hassan Makaremi') && !md1.text.includes('## Full Transcript'),
    'Markdown twin renders metadata cleanly and omits ## Full Transcript while draft_hidden'
  );

  // 4. Media catalog — NO leaked unapproved transcript banner
  const media = await fetchText('/fa/media');
  assert(media.status === 200, 'GET /fa/media returns 200');
  assert(
    !media.text.includes('سخنرانی دارای متن کامل زمان‌دار'),
    'Media catalog hides unapproved transcript coverage banner when publishedCount === 0'
  );

  // 5. Local Flickr media server serves WebP thumbnail with 200 OK
  const thumbRes = await fetch(`${BASE_URL}/api/flickr-media/thumbs/29315480273`);
  assert(
    thumbRes.status === 200 && (thumbRes.headers.get('content-type') || '').includes('image/webp'),
    `GET /api/flickr-media/thumbs/29315480273 returns 200 image/webp (${thumbRes.status})`
  );

  // 6. Protected Pishkhan APIs enforce auth (401 without session)
  for (const ep of ['/api/studio/photos', '/api/studio/galleries', '/api/studio/videos/catalog']) {
    const r = await fetch(`${BASE_URL}${ep}`);
    assert(r.status === 401, `Protected studio API ${ep} rejects unauthenticated request (401)`);
  }

  // 7. Art gallery page loads cleanly with DAM hook
  const art = await fetchText('/fa/art');
  assert(art.status === 200, 'GET /fa/art returns 200 cleanly');
}

(async () => {
  await runStaticChecks();
  if (LIVE_MODE) {
    await runLiveChecks();
  }
  console.log(`\n=== SUMMARY: ${passed} PASSED | ${failed} FAILED ===`);
  if (failed > 0) process.exit(1);
})();
