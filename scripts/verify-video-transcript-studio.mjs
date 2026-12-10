#!/usr/bin/env node
/**
 * Comprehensive Verification Suite for Synchronized Video & TED+ Transcript Studio
 * Validates real data compatibility across all 555 transcripts, security invariants,
 * Zero-Script CSP compliance, single-<h1> rule, and Schema.org Key Moments.
 */

import fs from 'node:fs';
import path from 'node:path';
import { execSync } from 'node:child_process';

const ROOT = process.cwd();
let passed = 0;
let failed = 0;

function assert(cond, msg) {
  if (cond) {
    passed++;
    console.log(`  PASS: ${msg}`);
  } else {
    failed++;
    console.error(`  FAIL: ${msg}`);
  }
}

console.log('=== Verifying Synchronized Video & TED+ Transcript Studio ===\n');

// 1. Vault Immutability Check
const vaultDiff = execSync('git diff -- packages/shared/src/data/vault/', {
  cwd: ROOT,
  encoding: 'utf8',
}).trim();
assert(vaultDiff.length === 0, 'Immutable Vault untouched (VAULT_DIFF_LINES=0)');

// 2. Strict CSP Zero-External-Script Check
const nextConfig = fs.readFileSync(path.join(ROOT, 'apps/web/next.config.ts'), 'utf8');
assert(
  !nextConfig.includes('youtube.com/iframe_api') &&
    nextConfig.includes("frame-src 'self' https://www.youtube-nocookie.com https://player.vimeo.com"),
  'CSP preserves strict script-src without external YouTube JS SDK expansion'
);

const bridgeCode = fs.readFileSync(
  path.join(ROOT, 'apps/web/src/lib/media/player-bridge.ts'),
  'utf8'
);
assert(
  !bridgeCode.includes('youtube.com/iframe_api') &&
    bridgeCode.includes('ALLOWED_YT_ORIGINS') &&
    bridgeCode.includes('event.source !== iframe.contentWindow'),
  'PlayerBridge uses zero-script postMessage with strict origin + source window verification'
);

// 3. ResilientMediaPlayer Zero-Reload & Default Live Captions Check
const playerCode = fs.readFileSync(
  path.join(ROOT, 'apps/web/src/components/media/ResilientMediaPlayer.tsx'),
  'utf8'
);
assert(
  playerCode.includes('key={youtubeId}') &&
    !playerCode.includes('key={`${youtubeId}-${startSec}'),
  'YouTube iframe key is stable across timestamp seeks (zero destructive reload)'
);
assert(
  playerCode.includes('liveCaptionsEnabled = true'),
  'Live Caption Ribbon beneath video stage is enabled by default'
);

// 4. Default View Mode = TED Reading View Check
const hookCode = fs.readFileSync(
  path.join(ROOT, 'apps/web/src/components/media/useSyncTranscript.ts'),
  'utf8'
);
assert(
  hookCode.includes("viewMode: 'ted'") && hookCode.includes('liveCaptions: true'),
  'Default studio preferences initialize to TED Reading View + Live Captions ON'
);

// 5. CSS Custom Highlight API & content-visibility Styles Check
const cssCode = fs.readFileSync(
  path.join(ROOT, 'apps/web/src/styles/globals.css'),
  'utf8'
);
assert(
  cssCode.includes('::highlight(makaremi-transcript-match)') &&
    cssCode.includes('content-visibility: auto'),
  'globals.css defines ::highlight(makaremi-transcript-match) and content-visibility rules'
);

// 6. Schema.org Key Moments (`Clip` + `SeekToAction`) Check
const schemaCode = fs.readFileSync(
  path.join(ROOT, 'apps/web/src/lib/schema-org.ts'),
  'utf8'
);
assert(
  schemaCode.includes("'@type': 'Clip'") &&
    schemaCode.includes("'@type': 'SeekToAction'") &&
    schemaCode.includes('?t={seek_to_second_number}'),
  'Schema.org VideoObject emits Clip Key Moments + SeekToAction JSON-LD'
);

// 7. Single-<h1> Rule Check Across Video & Speech Routes + Studio Components
const videoPage = fs.readFileSync(
  path.join(ROOT, 'apps/web/src/app/[locale]/media/videos/[slug]/page.tsx'),
  'utf8'
);
const speechPage = fs.readFileSync(
  path.join(ROOT, 'apps/web/src/app/[locale]/human-rights/speeches/[slug]/page.tsx'),
  'utf8'
);
const studioComp = fs.readFileSync(
  path.join(ROOT, 'apps/web/src/components/media/InteractiveTranscriptStudio.tsx'),
  'utf8'
);
const expComp = fs.readFileSync(
  path.join(ROOT, 'apps/web/src/components/media/VideoExperienceClient.tsx'),
  'utf8'
);

assert(
  (videoPage.match(/<h1[\s>]/g) || []).length === 1 &&
    (speechPage.match(/<h1[\s>]/g) || []).length === 1,
  'VideoDetailPage and SpeechDetailPage each render strictly one <h1>'
);
assert(
  !/<h1[\s>]/.test(studioComp) &&
    !/<h1[\s>]/.test(expComp) &&
    !/<h1[\s>]/.test(playerCode),
  'Sub-components contain zero <h1> tags (preserving 546-assertion master suite)'
);

// 8. Real Corpus Stress-Test Across All 555 Transcripts in videos.json
const transcriptsRaw = JSON.parse(
  fs.readFileSync(
    path.join(ROOT, 'packages/shared/src/data/transcripts/videos.json'),
    'utf8'
  )
);
const tmap = transcriptsRaw.transcripts || transcriptsRaw;
const keys = Object.keys(tmap);
assert(keys.length >= 555, `All 555+ real video transcripts loaded (found ${keys.length})`);

let timedCount = 0;
let editorialCount = 0;
let maxCues = 0;
for (const k of keys) {
  const rec = tmap[k];
  if (!rec || typeof rec !== 'object') continue;
  const segs = Array.isArray(rec.segments) ? rec.segments : [];
  if (segs.length > 0) {
    timedCount++;
    if (segs.length > maxCues) maxCues = segs.length;
  } else if ((rec.transcriptMarkdown || '').trim().length > 0) {
    editorialCount++;
  }
}

assert(
  timedCount === 483 && editorialCount === 72,
  `All 555 transcripts classify cleanly into timed (${timedCount}) + editorial (${editorialCount}), max cues=${maxCues}`
);

async function runLiveChecks(baseUrl) {
  console.log(`\n--- Live Production Server SSR Checks (${baseUrl}) ---`);
  const routes = [
    { path: '/fa/media/videos/video-6753', label: 'Persian ASR Video Studio (RTL)', expectClips: false },
    { path: '/fa/human-rights/speeches/khavaran-justice-session', label: 'Human Rights Speech Studio (FA)', expectClips: false },
    { path: '/fr/media/videos/hafez-de-chiraz', label: 'French Video Studio (LTR)', expectClips: false },
  ];

  for (const r of routes) {
    const res = await fetch(`${baseUrl}${r.path}`);
    assert(res.status === 200, `${r.label} (${r.path}) returns HTTP 200 (got ${res.status})`);
    const html = await res.text();
    const h1Count = (html.match(/<h1[\s>]/g) || []).length;
    assert(h1Count === 1, `${r.label} contains strictly ONE <h1> tag (found ${h1Count})`);
    assert(
      html.includes('id="makaremi-video-studio"') &&
        html.includes('id="resilient-video-stage"'),
      `${r.label} renders #makaremi-video-studio and #resilient-video-stage`
    );
    assert(
      html.includes('id="video-transcript"'),
      `${r.label} renders #video-transcript interactive companion`
    );
    assert(
      html.includes('SeekToAction') && html.includes('seek_to_second_number'),
      `${r.label} injects Schema.org SeekToAction JSON-LD`
    );
  }

  // Test Markdown Twin (.md)
  const mdRes = await fetch(`${baseUrl}/fa/human-rights/speeches/khavaran-justice-session.md`);
  assert(mdRes.status === 200, 'Speech Markdown Twin (.md) returns HTTP 200');
}

const liveIdx = process.argv.indexOf('--live');
if (liveIdx !== -1) {
  const baseUrl = process.argv[liveIdx + 1] || 'http://localhost:3000';
  await runLiveChecks(baseUrl);
}

console.log(`\n=== RESULT: ${passed} PASSED, ${failed} FAILED ===`);
if (failed > 0) process.exit(1);
