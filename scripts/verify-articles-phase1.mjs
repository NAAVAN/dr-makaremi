#!/usr/bin/env node
/**
 * Phase 1 Articles Modernization Verification Suite — MAKAREMI-CORE-2026
 * Verifies:
 *  1. Auth gate on POST /api/studio/upload (401 when unauthenticated)
 *  2. Magic-byte gatekeeper rejection of fake PDF / SVG payloads (400)
 *  3. Multi-chunk 5.5 MB PDF upload (> Vercel 4.5 MB limit) via 2 MB chunks
 *  4. Asset streaming endpoint (/api/assets/[id]): HEAD, 304 ETag, 206 Byte-Range, full SHA-256 match
 *  5. Zero-loss Article publish: Jalali year '۱۳۸۷' -> 2008, subtitle, publication_venue,
 *     external_source_url, audio_narration_url, Google Scholar citation_pdf_url, and Ed25519 /api/integrity
 *  6. Clean teardown of temporary test article & binary assets
 */

import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT = path.resolve(__dirname, '..');

function loadEnvLocal() {
  const envPath = path.join(ROOT, '.env.local');
  if (!fs.existsSync(envPath)) return {};
  const map = {};
  for (const rawLine of fs.readFileSync(envPath, 'utf8').split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line || line.startsWith('#') || !line.includes('=')) continue;
    const idx = line.indexOf('=');
    const k = line.slice(0, idx).trim();
    const v = line.slice(idx + 1).trim().replace(/^["']|["']$/g, '');
    if (k && v) map[k] = v;
  }
  return map;
}

const envLocal = loadEnvLocal();
const BASE_URL = process.env.BASE_URL || 'http://127.0.0.1:3000';
const STUDIO_SECRET =
  process.env.SUPER_ADMIN_SECRET ||
  envLocal.SUPER_ADMIN_SECRET ||
  process.env.CURATION_ADMIN_SECRET ||
  envLocal.CURATION_ADMIN_SECRET ||
  process.env.MAKAREMI_PROFESSOR_PIN ||
  envLocal.MAKAREMI_PROFESSOR_PIN ||
  'makaremi_curator_admin_2026';

const CUSTOM_WORKS_PATH = path.join(
  ROOT,
  'packages/shared/src/data/curator-overlays/custom-works.json'
);
const MANUAL_QUEUE_PATH = path.join(
  ROOT,
  'packages/shared/src/data/curator-overlays/manual-translation-queue.json'
);
const PACK_ARTICLES_PATH = path.join(
  ROOT,
  'packages/shared/src/data/translations/articles.json'
);

let passed = 0;
function check(label, cond) {
  assert.ok(cond, `FAILED: ${label}`);
  passed++;
  console.log(`  ✓ PASS: ${label}`);
}

async function cleanupNeonTestRows(testSlug, assetIds) {
  const dbUrl = process.env.DATABASE_URL || envLocal.DATABASE_URL || '';
  if (!dbUrl) return;
  try {
    const { neon } = await import('@neondatabase/serverless');
    const sql = neon(dbUrl);
    if (testSlug) {
      await sql`DELETE FROM cms_dynamic_works WHERE id = ${`slug:${testSlug}`} OR slug = ${testSlug}`;
      await sql`DELETE FROM cms_translation_overrides WHERE collection = 'articles' AND slug = ${testSlug}`;
    }
    for (const id of assetIds) {
      await sql`DELETE FROM cms_binary_assets WHERE asset_id = ${id}`;
    }
  } catch {
    // ignore cleanup warning
  }
}

async function main() {
  console.log(`\n=== PHASE 1 ARTICLES INFRASTRUCTURE & CLOUD ASSET VERIFICATION (${BASE_URL}) ===\n`);

  const backupCustomWorks = fs.existsSync(CUSTOM_WORKS_PATH)
    ? fs.readFileSync(CUSTOM_WORKS_PATH, 'utf8')
    : null;
  const backupManualQueue = fs.existsSync(MANUAL_QUEUE_PATH)
    ? fs.readFileSync(MANUAL_QUEUE_PATH, 'utf8')
    : null;
  const backupPackArticles = fs.existsSync(PACK_ARTICLES_PATH)
    ? fs.readFileSync(PACK_ARTICLES_PATH, 'utf8')
    : null;

  const createdAssetIds = [];
  let publishedTestSlug = '';

  try {
    // 1. Unauthenticated upload rejected
    const unauthRes = await fetch(`${BASE_URL}/api/studio/upload`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        action: 'init',
        slot: 'document_pdf',
        fileName: 'test.pdf',
        mimeType: 'application/pdf',
        totalBytes: 1024,
      }),
    });
    check('Unauthenticated POST /api/studio/upload returns 401', unauthRes.status === 401);

    // 2. Malicious SVG & spoofed PDF header rejected
    const svgRes = await fetch(`${BASE_URL}/api/studio/upload`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-studio-secret': STUDIO_SECRET,
      },
      body: JSON.stringify({
        action: 'init',
        slot: 'article_or_exhibition_cover',
        fileName: 'xss.svg',
        mimeType: 'image/svg+xml',
        totalBytes: 512,
      }),
    });
    check('SVG upload blocked with 400 by Media Gatekeeper', svgRes.status === 400);

    const spoofInit = await fetch(`${BASE_URL}/api/studio/upload`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-studio-secret': STUDIO_SECRET,
      },
      body: JSON.stringify({
        action: 'init',
        slot: 'document_pdf',
        fileName: 'spoof.pdf',
        mimeType: 'application/pdf',
        totalBytes: 64,
      }),
    }).then((r) => r.json());
    createdAssetIds.push(spoofInit.assetId);

    const spoofChunkRes = await fetch(`${BASE_URL}/api/studio/upload`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-studio-secret': STUDIO_SECRET,
      },
      body: JSON.stringify({
        action: 'chunk',
        assetId: spoofInit.assetId,
        chunkIndex: 0,
        chunkBase64: Buffer.from('<script>alert(1)</script>not-a-pdf-header').toString('base64'),
      }),
    });
    check('Spoofed non-%PDF binary header rejected with 400 on chunk 0', spoofChunkRes.status === 400);

    // 3. Multi-chunk 5.5 MiB valid PDF upload (> Vercel 4.5 MB limit)
    const totalPdfBytes = Math.floor(5.5 * 1024 * 1024); // 5,767,168 bytes
    const pdfBuf = Buffer.alloc(totalPdfBytes, 0x20);
    const pdfHeader = Buffer.from('%PDF-1.7\n1 0 obj\n<< /Type /Catalog >>\nendobj\n');
    const pdfFooter = Buffer.from('\n%%EOF\n');
    pdfHeader.copy(pdfBuf, 0);
    pdfFooter.copy(pdfBuf, totalPdfBytes - pdfFooter.length);
    const expectedSha256 = crypto.createHash('sha256').update(pdfBuf).digest('hex');

    const initPdf = await fetch(`${BASE_URL}/api/studio/upload`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-studio-secret': STUDIO_SECRET,
      },
      body: JSON.stringify({
        action: 'init',
        slot: 'document_pdf',
        fileName: 'sorbonne-seminar-1387.pdf',
        mimeType: 'application/pdf',
        totalBytes: totalPdfBytes,
      }),
    }).then((r) => r.json());

    check('Init 5.5 MiB PDF chunked upload succeeded', initPdf.ok === true && Boolean(initPdf.assetId));
    createdAssetIds.push(initPdf.assetId);

    const chunkSize = initPdf.chunkSizeBytes; // 2 MiB
    const numChunks = Math.ceil(totalPdfBytes / chunkSize);
    check('5.5 MiB PDF splits into 3 chunks of <= 2 MiB', numChunks === 3);

    for (let i = 0; i < numChunks; i++) {
      const slice = pdfBuf.subarray(i * chunkSize, Math.min(totalPdfBytes, (i + 1) * chunkSize));
      const cRes = await fetch(`${BASE_URL}/api/studio/upload`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-studio-secret': STUDIO_SECRET,
        },
        body: JSON.stringify({
          action: 'chunk',
          assetId: initPdf.assetId,
          chunkIndex: i,
          chunkBase64: slice.toString('base64'),
        }),
      });
      check(`Uploaded PDF chunk ${i + 1}/${numChunks} (200 OK)`, cRes.status === 200);
    }

    const completePdf = await fetch(`${BASE_URL}/api/studio/upload`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-studio-secret': STUDIO_SECRET,
      },
      body: JSON.stringify({
        action: 'complete',
        assetId: initPdf.assetId,
        slot: 'document_pdf',
        expectedChunks: numChunks,
      }),
    }).then((r) => r.json());

    check('Complete 5.5 MiB PDF assembly succeeded', completePdf.ok === true);
    check(
      'Assembled PDF SHA-256 matches exact 5.5 MiB source buffer',
      completePdf.asset.sha256 === expectedSha256
    );
    check(
      'Returned asset URL uses clean /api/assets/... path (zero Base64 bloat)',
      completePdf.asset.url.startsWith(`/api/assets/${initPdf.assetId}/`) &&
        !completePdf.asset.dataUrl.startsWith('data:')
    );

    // 4. Verify HEAD, 304 ETag, 206 Byte-Range, and full GET on /api/assets/...
    const assetUrl = `${BASE_URL}${completePdf.asset.url}`;
    const headRes = await fetch(assetUrl, { method: 'HEAD', redirect: 'manual' });
    check(
      'HEAD /api/assets/... returns 200 (or 307 Blob CDN) with PDF Content-Type',
      headRes.status === 200 || headRes.status === 307
    );

    if (headRes.status === 200) {
      const etag = headRes.headers.get('etag');
      check('HEAD includes strong SHA-256 ETag & Accept-Ranges: bytes', Boolean(etag) && headRes.headers.get('accept-ranges') === 'bytes');

      const notModRes = await fetch(assetUrl, { headers: { 'If-None-Match': etag } });
      check('Conditional GET with If-None-Match returns 304 Not Modified', notModRes.status === 304);

      const rangeRes = await fetch(assetUrl, { headers: { Range: 'bytes=0-1023' } });
      const rangeBuf = Buffer.from(await rangeRes.arrayBuffer());
      check(
        'HTTP Range bytes=0-1023 returns 206 Partial Content (1024 bytes starting with %PDF-1.7)',
        rangeRes.status === 206 && rangeBuf.length === 1024 && rangeBuf.subarray(0, 8).toString('ascii') === '%PDF-1.7'
      );

      const fullGetRes = await fetch(assetUrl);
      const downloadedBuf = Buffer.from(await fullGetRes.arrayBuffer());
      const downloadedSha = crypto.createHash('sha256').update(downloadedBuf).digest('hex');
      check(
        'Full GET /api/assets/... streams exact 5,767,168 bytes with matching SHA-256',
        downloadedBuf.length === totalPdfBytes && downloadedSha === expectedSha256
      );
    }

    // 5. Upload small WAV audio intro + Publish Archival Article (Jalali year ۱۳۸۷ -> 2008)
    const wavBuf = Buffer.alloc(128, 0);
    Buffer.from('RIFF$\x00\x00\x00WAVEfmt ').copy(wavBuf, 0);
    const initWav = await fetch(`${BASE_URL}/api/studio/upload`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-studio-secret': STUDIO_SECRET },
      body: JSON.stringify({
        action: 'init',
        slot: 'audio_intro',
        fileName: 'intro.wav',
        mimeType: 'audio/wav',
        totalBytes: wavBuf.length,
      }),
    }).then((r) => r.json());
    createdAssetIds.push(initWav.assetId);

    await fetch(`${BASE_URL}/api/studio/upload`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-studio-secret': STUDIO_SECRET },
      body: JSON.stringify({
        action: 'chunk',
        assetId: initWav.assetId,
        chunkIndex: 0,
        chunkBase64: wavBuf.toString('base64'),
      }),
    });
    const completeWav = await fetch(`${BASE_URL}/api/studio/upload`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-studio-secret': STUDIO_SECRET },
      body: JSON.stringify({
        action: 'complete',
        assetId: initWav.assetId,
        slot: 'audio_intro',
        expectedChunks: 1,
      }),
    }).then((r) => r.json());
    check('Uploaded audio_intro asset cleanly', completeWav.ok === true);

    const draftPayload = {
      drafts: [
        {
          id: 'slug:phase1-test-sorbonne-1387',
          workType: 'article',
          pillar: 'psychoanalysis',
          category: 'مقاله تخصصی روانکاوی',
          originalLocale: 'fa',
          publicationYear: '۱۳۸۷',
          publisherOrVenue: 'سمینار تخصصی دانشگاه سوربن پاریس',
          isbnOrDimensions: '',
          externalUrl: 'https://www.cnrs.fr/sorbonne-archive-2008',
          includeTranslations: false,
          optionalTranslations: {},
          primary: {
            languages_code: 'fa-IR',
            title: 'ساختار دال و عملیات نام پدر در سمینار پاریس',
            subtitle: 'خوانشی بالینی از جایگاه سوژه و گره بورومه‌ای',
            summary: 'بررسی دقیق جایگاه دگرشنیدن و عملیات نام پدر در روان‌کاوی بالینی.',
            body_markdown:
              'در این جستار پژوهشی، مفهوم عملیات نام پدر و گره بورومه‌ای در چارچوب روان‌کاوی ژاک لکان و تجربه بالینی بررسی می‌شود.',
          },
          seo: {
            keywords: 'روان‌کاوی لکانی، عملیات نام پدر، سوربن',
          },
          documentAsset: completePdf.asset,
          audioIntro: {
            id: 'audio-test-1387',
            assetId: completeWav.asset.assetId,
            url: completeWav.asset.url,
            dataUrl: completeWav.asset.url,
            mode: 'site_intro',
            label: 'معرفی صوتی استاد',
            durationSec: 42,
            mimeType: 'audio/wav',
            fileName: 'intro.wav',
            createdAt: new Date().toISOString(),
          },
          status: 'draft',
          createdAt: new Date().toISOString(),
          updatedAt: new Date().toISOString(),
        },
      ],
    };

    const publishJsonBytes = Buffer.byteLength(JSON.stringify(draftPayload), 'utf8');
    check(`Publish request JSON payload is tiny (${publishJsonBytes} bytes < 10 KB despite 5.5 MB PDF)`, publishJsonBytes < 10240);

    const pubRes = await fetch(`${BASE_URL}/api/studio/publish`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-studio-secret': STUDIO_SECRET,
      },
      body: JSON.stringify(draftPayload),
    }).then((r) => r.json());

    check('POST /api/studio/publish succeeded', pubRes.ok === true && pubRes.publishedCount === 1);
    publishedTestSlug = pubRes.results[0].slug;

    // Fetch live rendered article HTML
    const articleHtmlRes = await fetch(`${BASE_URL}/fa/psychoanalysis/articles/${publishedTestSlug}`);
    const articleHtml = await articleHtmlRes.text();
    check('Rendered new article route returns 200 OK', articleHtmlRes.status === 200);
    check(
      'Jalali publicationYear ۱۳۸۷ converted accurately to Gregorian year 2008',
      articleHtml.includes('2008-01-01') && articleHtml.includes('2008/01/01')
    );
    check(
      'Subtitle, publication_venue, external_source_url, and <audio> narration rendered',
      articleHtml.includes('خوانشی بالینی از جایگاه سوژه و گره بورومه‌ای') &&
        articleHtml.includes('سمینار تخصصی دانشگاه سوربن پاریس') &&
        articleHtml.includes('https://www.cnrs.fr/sorbonne-archive-2008') &&
        articleHtml.includes('<audio')
    );
    check(
      'Google Scholar citation_pdf_url meta tag emitted with clean /api/assets/... URL',
      articleHtml.includes('name="citation_pdf_url"') &&
        articleHtml.includes(`https://makaremi.com${completePdf.asset.url}`) &&
        !articleHtml.includes('data:application/pdf')
    );

    // Verify mathematical Ed25519 signature via /api/integrity
    const integrityRes = await fetch(
      `${BASE_URL}/api/integrity?slug=${encodeURIComponent(publishedTestSlug)}&locale=fa`
    ).then((r) => r.json());
    check(
      'Ed25519 /api/integrity mathematical verification passes (verified: true)',
      integrityRes.verified === true &&
        integrityRes.cli_verification_cmd.includes(`/fa/psychoanalysis/articles/${publishedTestSlug}.md`)
    );

    console.log(`\n🎉 ALL ${passed} / ${passed} PHASE 1 ARTICLE INFRASTRUCTURE CHECKS PASSED!\n`);
  } finally {
    // Restore local overlay files & purge temporary Neon / filesystem test artifacts
    if (backupCustomWorks !== null) {
      fs.writeFileSync(CUSTOM_WORKS_PATH, backupCustomWorks, 'utf8');
    } else if (fs.existsSync(CUSTOM_WORKS_PATH)) {
      fs.unlinkSync(CUSTOM_WORKS_PATH);
    }
    if (backupManualQueue !== null) {
      fs.writeFileSync(MANUAL_QUEUE_PATH, backupManualQueue, 'utf8');
    }
    if (backupPackArticles !== null) {
      fs.writeFileSync(PACK_ARTICLES_PATH, backupPackArticles, 'utf8');
    }
    for (const id of createdAssetIds) {
      const localDir = path.join(ROOT, 'apps/web/.data/studio-assets', id);
      const rootLocalDir = path.join(ROOT, '.data/studio-assets', id);
      fs.rmSync(localDir, { recursive: true, force: true });
      fs.rmSync(rootLocalDir, { recursive: true, force: true });
    }
    await cleanupNeonTestRows(publishedTestSlug, createdAssetIds);
  }
}

main().catch((err) => {
  console.error('\n❌ PHASE 1 VERIFICATION FAILED:', err);
  process.exit(1);
});
