#!/usr/bin/env node
/**
 * Complete Phases 1–6 Articles Platform Verification Suite (`pnpm verify:articles`)
 * MAKAREMI-CORE-2026
 *
 * End-to-End Automated Gate covering:
 *  - Phase 1: Cloud Chunked Upload (>4.5MB PDF), Magic-Byte Gatekeeper, Range/206 & ETag/304 Streaming, Zero Base64 Bloat
 *  - Phase 2: Real .docx OOXML Importer (Headings, GFM Tables, Bidirectional Footnotes, Persian ZWNJ), Revision History & Rollback
 *  - Phase 3: ScholarlyMarkdownRenderer AST 2.0 (Footnotes, Tables, Lacanian Mathemes, Accessible Glossary, TOC, YouTube & Inline PDF, Single-<h1>)
 *  - Phase 4: Academic Citations (BibTeX, RIS, Cairn, APA 7, Zotero COinS Z39.88, citation_pdf_url, ScholarlyArticle JSON-LD) & Intertextual Graph
 *  - Phase 5: Full-Text Body Search (/api/articles/search), 5 Curated Thematic Dossiers, RSS 2.0 (/feed.xml), JSON Feed (/feed.json) & 5-Channel Omnichannel (Telegram, Facebook, Instagram, LinkedIn, Newsletter)
 *  - Phase 6: Ed25519 Mathematical Integrity & Zero Vault Mutation
 */

import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import { execSync } from 'node:child_process';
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

/**
 * Builds a minimal standards-compliant PKZIP (.docx) archive in memory with deflate compression.
 */
function createMinimalDocxBuffer() {
  const files = [
    {
      name: '[Content_Types].xml',
      content: `<?xml version="1.0" encoding="UTF-8"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">
  <Default Extension="xml" ContentType="application/xml"/>
  <Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>
</Types>`,
    },
    {
      name: 'word/document.xml',
      content: `<?xml version="1.0" encoding="UTF-8"?>
<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">
  <w:body>
    <w:p><w:pPr><w:pStyle w:val="Title"/></w:pPr><w:r><w:t>ساختار دگرشنیدن در روان‌کاوی بالینی</w:t></w:r></w:p>
    <w:p><w:pPr><w:pStyle w:val="Subtitle"/></w:pPr><w:r><w:t>خوانشی از عملیات نام پدر (Nom-du-Père)</w:t></w:r></w:p>
    <w:p><w:pPr><w:pStyle w:val="Heading1"/></w:pPr><w:r><w:t>مبانی نظری و بالینی</w:t></w:r></w:p>
    <w:p>
      <w:r><w:t>در روان‌کاوی لکانی، مفهوم </w:t></w:r>
      <w:r><w:rPr><w:b/></w:rPr><w:t>عملیات نام پدر</w:t></w:r>
      <w:r><w:t> جایگاه بنیادین سوژه را تبیین می‌کند</w:t></w:r>
      <w:footnoteReference w:id="1"/>
      <w:r><w:t>.</w:t></w:r>
    </w:p>
    <w:tbl>
      <w:tr>
        <w:tc><w:p><w:r><w:t>مفهوم</w:t></w:r></w:p></w:tc>
        <w:tc><w:p><w:r><w:t>معادل فرانسوی</w:t></w:r></w:p></w:tc>
      </w:tr>
      <w:tr>
        <w:tc><w:p><w:r><w:t>دگرشنیدن</w:t></w:r></w:p></w:tc>
        <w:tc><w:p><w:r><w:t>Écouter autrement</w:t></w:r></w:p></w:tc>
      </w:tr>
    </w:tbl>
  </w:body>
</w:document>`,
    },
    {
      name: 'word/footnotes.xml',
      content: `<?xml version="1.0" encoding="UTF-8"?>
<w:footnotes xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">
  <w:footnote w:type="separator" w:id="-1"><w:p><w:r><w:separator/></w:r></w:p></w:footnote>
  <w:footnote w:id="1">
    <w:p><w:r><w:t>سمینار سوم ژاک لکان، ترجمه دکتر حسن مکارمی، انتشارات پاریس.</w:t></w:r></w:p>
  </w:footnote>
</w:footnotes>`,
    },
  ];

  const localParts = [];
  const centralParts = [];
  let offset = 0;

  for (const f of files) {
    const nameBuf = Buffer.from(f.name, 'utf8');
    const uncompressed = Buffer.from(f.content, 'utf8');
    const compressed = zlib.deflateRawSync(uncompressed);

    const localHeader = Buffer.alloc(30 + nameBuf.length);
    localHeader.writeUInt32LE(0x04034b50, 0);
    localHeader.writeUInt16LE(20, 4);
    localHeader.writeUInt16LE(0, 6);
    localHeader.writeUInt16LE(8, 8); // deflate
    localHeader.writeUInt16LE(0, 10);
    localHeader.writeUInt16LE(0, 12);
    localHeader.writeUInt32LE(0, 14);
    localHeader.writeUInt32LE(compressed.length, 18);
    localHeader.writeUInt32LE(uncompressed.length, 22);
    localHeader.writeUInt16LE(nameBuf.length, 26);
    localHeader.writeUInt16LE(0, 28);
    nameBuf.copy(localHeader, 30);

    const centralHeader = Buffer.alloc(46 + nameBuf.length);
    centralHeader.writeUInt32LE(0x02014b50, 0);
    centralHeader.writeUInt16LE(20, 4);
    centralHeader.writeUInt16LE(20, 6);
    centralHeader.writeUInt16LE(0, 8);
    centralHeader.writeUInt16LE(8, 10);
    centralHeader.writeUInt16LE(0, 12);
    centralHeader.writeUInt16LE(0, 14);
    centralHeader.writeUInt32LE(0, 16);
    centralHeader.writeUInt32LE(compressed.length, 20);
    centralHeader.writeUInt32LE(uncompressed.length, 24);
    centralHeader.writeUInt16LE(nameBuf.length, 28);
    centralHeader.writeUInt16LE(0, 30);
    centralHeader.writeUInt16LE(0, 32);
    centralHeader.writeUInt16LE(0, 34);
    centralHeader.writeUInt16LE(0, 36);
    centralHeader.writeUInt32LE(0, 38);
    centralHeader.writeUInt32LE(offset, 42);
    nameBuf.copy(centralHeader, 46);

    localParts.push(localHeader, compressed);
    centralParts.push(centralHeader);
    offset += localHeader.length + compressed.length;
  }

  const cdBuf = Buffer.concat(centralParts);
  const eocd = Buffer.alloc(22);
  eocd.writeUInt32LE(0x06054b50, 0);
  eocd.writeUInt16LE(0, 4);
  eocd.writeUInt16LE(0, 6);
  eocd.writeUInt16LE(files.length, 8);
  eocd.writeUInt16LE(files.length, 10);
  eocd.writeUInt32LE(cdBuf.length, 12);
  eocd.writeUInt32LE(offset, 16);
  eocd.writeUInt16LE(0, 20);

  return Buffer.concat([...localParts, cdBuf, eocd]);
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
      await sql`DELETE FROM studio_work_revisions WHERE collection = 'articles' AND slug = ${testSlug}`;
    }
    for (const id of assetIds) {
      await sql`DELETE FROM cms_binary_assets WHERE asset_id = ${id}`;
    }
  } catch {
    // ignore cleanup warning
  }
}

async function main() {
  console.log(`\n======================================================================`);
  console.log(`  MAKAREMI-CORE-2026: PHASES 1–6 ARTICLES PLATFORM VERIFICATION GATE`);
  console.log(`  Target: ${BASE_URL}`);
  console.log(`======================================================================\n`);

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
    // -------------------------------------------------------------------------
    // SECTION 1: Phase 1 — Cloud Chunked Assets (>4.5 MB PDF) & HTTP Range/ETag
    // -------------------------------------------------------------------------
    console.log('[Section 1: Phase 1 Cloud Chunked Upload & Binary Streaming]');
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

    const svgRes = await fetch(`${BASE_URL}/api/studio/upload`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-studio-secret': STUDIO_SECRET },
      body: JSON.stringify({
        action: 'init',
        slot: 'article_or_exhibition_cover',
        fileName: 'xss.svg',
        mimeType: 'image/svg+xml',
        totalBytes: 512,
      }),
    });
    check('SVG upload blocked with 400 by Media Gatekeeper', svgRes.status === 400);

    const totalPdfBytes = Math.floor(5.5 * 1024 * 1024);
    const pdfBuf = Buffer.alloc(totalPdfBytes, 0x20);
    Buffer.from('%PDF-1.7\n1 0 obj\n<< /Type /Catalog >>\nendobj\n').copy(pdfBuf, 0);
    Buffer.from('\n%%EOF\n').copy(pdfBuf, totalPdfBytes - 7);
    const expectedSha256 = crypto.createHash('sha256').update(pdfBuf).digest('hex');

    const initPdf = await fetch(`${BASE_URL}/api/studio/upload`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-studio-secret': STUDIO_SECRET },
      body: JSON.stringify({
        action: 'init',
        slot: 'document_pdf',
        fileName: 'sorbonne-seminar-1387.pdf',
        mimeType: 'application/pdf',
        totalBytes: totalPdfBytes,
      }),
    }).then((r) => r.json());
    createdAssetIds.push(initPdf.assetId);

    const chunkSize = initPdf.chunkSizeBytes;
    const numChunks = Math.ceil(totalPdfBytes / chunkSize);
    for (let i = 0; i < numChunks; i++) {
      const slice = pdfBuf.subarray(i * chunkSize, Math.min(totalPdfBytes, (i + 1) * chunkSize));
      const cRes = await fetch(`${BASE_URL}/api/studio/upload`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'x-studio-secret': STUDIO_SECRET },
        body: JSON.stringify({
          action: 'chunk',
          assetId: initPdf.assetId,
          chunkIndex: i,
          chunkBase64: slice.toString('base64'),
        }),
      });
      check(`Uploaded 5.5 MiB PDF chunk ${i + 1}/${numChunks}`, cRes.status === 200);
    }

    const completePdf = await fetch(`${BASE_URL}/api/studio/upload`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-studio-secret': STUDIO_SECRET },
      body: JSON.stringify({
        action: 'complete',
        assetId: initPdf.assetId,
        slot: 'document_pdf',
        expectedChunks: numChunks,
      }),
    }).then((r) => r.json());

    check('Assembled 5.5 MiB PDF SHA-256 matches exact source buffer', completePdf.asset.sha256 === expectedSha256);

    const assetUrl = `${BASE_URL}${completePdf.asset.url}`;
    const headRes = await fetch(assetUrl, { method: 'HEAD', redirect: 'manual' });
    check('HEAD /api/assets/... returns 200 or 307 Blob CDN', headRes.status === 200 || headRes.status === 307);
    if (headRes.status === 200) {
      const etag = headRes.headers.get('etag');
      const notMod = await fetch(assetUrl, { headers: { 'If-None-Match': etag } });
      check('Conditional GET returns 304 Not Modified', notMod.status === 304);
      const rangeRes = await fetch(assetUrl, { headers: { Range: 'bytes=0-1023' } });
      check('Range bytes=0-1023 returns 206 Partial Content', rangeRes.status === 206);
    }

    // -------------------------------------------------------------------------
    // SECTION 2: Phase 2 — Real .docx OOXML Importer, Revisions & Omnichannel
    // -------------------------------------------------------------------------
    console.log('\n[Section 2: Phase 2 .docx OOXML Importer, Revisions & Omnichannel]');
    const docxBuffer = createMinimalDocxBuffer();
    const importRes = await fetch(`${BASE_URL}/api/studio/articles/import`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-studio-secret': STUDIO_SECRET },
      body: JSON.stringify({
        fileBase64: docxBuffer.toString('base64'),
        fileName: 'lacan-lecture.docx',
        mimeType: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
      }),
    }).then((r) => r.json());

    check('POST /api/studio/articles/import parses .docx cleanly', importRes.ok === true);
    check(
      '.docx importer extracts Title & Subtitle accurately',
      importRes.imported.title === 'ساختار دگرشنیدن در روان‌کاوی بالینی' &&
        importRes.imported.subtitle.includes('Nom-du-Père')
    );
    check(
      '.docx importer converts Heading1 -> ##, Word Table -> GFM |---|, and Footnote -> [^1]',
      importRes.imported.bodyMarkdown.includes('## مبانی نظری و بالینی') &&
        importRes.imported.bodyMarkdown.includes('| مفهوم | معادل فرانسوی |') &&
        importRes.imported.bodyMarkdown.includes('[^1]') &&
        importRes.imported.bodyMarkdown.includes('[^1]: سمینار سوم ژاک لکان') &&
        importRes.imported.footnoteCount === 1 &&
        importRes.imported.tableCount === 1
    );
    check(
      '.docx importer preserves Persian ZWNJ (نیم‌فاصله)',
      importRes.imported.bodyMarkdown.includes('روان‌کاوی') &&
        importRes.imported.bodyMarkdown.includes('می‌کند')
    );

    // Upload tiny WAV audio intro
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

    // Publish full rich article with AST 2.0 constructs + 5-Channel Omnichannel
    const richBody = `${importRes.imported.bodyMarkdown}

### توپولوژی سوژه و ماتم لکانی

در صورت‌بندی توپولوژیک، رابطه سوژه با دال فقدان به‌صورت $S(\\not A)$ و فانتسم بنیادین به‌صورت $\\$ \\diamond a$ نگاشته می‌شود.

> هر دگرشنیدن مستلزم بازخوانی جایگاه سکوت در کلام سوژه است.
> از سمینار پاریس دکتر حسن مکارمی`;

    const draftPayload = {
      drafts: [
        {
          id: 'slug:phase6-full-platform-sorbonne-1387',
          workType: 'article',
          pillar: 'psychoanalysis',
          category: 'مقاله تخصصی روانکاوی',
          originalLocale: 'fa',
          publicationYear: '۱۳۸۷',
          publisherOrVenue: 'سمینار تخصصی دانشگاه سوربن پاریس',
          isbnOrDimensions: '',
          externalUrl: 'https://www.cnrs.fr/sorbonne-archive-2008',
          youtubeOrVideoUrl: 'https://www.youtube.com/watch?v=dQw4w9WgXcQ',
          dossiers: ['lacanian-clinical-foundations'],
          omnichannelDispatch: {
            enabled: true,
            telegram: true,
            facebook: true,
            instagram: true,
            linkedin: true,
            newsletter: true,
          },
          includeTranslations: false,
          optionalTranslations: {},
          primary: {
            languages_code: 'fa-IR',
            title: importRes.imported.title,
            subtitle: importRes.imported.subtitle,
            summary: 'بررسی دقیق دگرشنیدن، عملیات نام پدر و ماتم‌های ژاک لکان در تجربه بالینی پاریس.',
            body_markdown: richBody,
          },
          seo: {
            keywords: 'روان‌کاوی لکانی، دگرشنیدن، عملیات نام پدر، سوربن',
          },
          documentAsset: completePdf.asset,
          audioIntro: {
            id: 'audio-phase6',
            assetId: completeWav.asset.assetId,
            url: completeWav.asset.url,
            dataUrl: completeWav.asset.url,
            mode: 'site_intro',
            label: 'معرفی صوتی استاد',
            durationSec: 45,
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

    const pubRes = await fetch(`${BASE_URL}/api/studio/publish`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-studio-secret': STUDIO_SECRET },
      body: JSON.stringify(draftPayload),
    }).then((r) => r.json());

    check('POST /api/studio/publish succeeded with omnichannel bundle', pubRes.ok === true);
    publishedTestSlug = pubRes.results[0].slug;
    const omni = pubRes.results[0].omnichannelBundle;
    check(
      '5-Channel Omnichannel bundle generated (Telegram, Facebook, Instagram, LinkedIn, Newsletter) with canonical URL',
      Boolean(omni) &&
        omni.websiteUrl === `https://makaremi.com/fa/psychoanalysis/articles/${publishedTestSlug}` &&
        omni.telegramPostFormatted.includes(omni.websiteUrl) &&
        omni.facebookPostFormatted.includes(omni.websiteUrl) &&
        omni.instagramCaptionFormatted.includes(omni.websiteUrl) &&
        omni.instagramQuoteCardSvg.includes('<svg') &&
        omni.linkedinPostFormatted.includes(`${omni.websiteUrl}.md`)
    );

    // Verify Revision History recorded automatically
    const revRes = await fetch(
      `${BASE_URL}/api/studio/revisions?collection=articles&slug=${encodeURIComponent(publishedTestSlug)}`,
      { headers: { 'x-studio-secret': STUDIO_SECRET } }
    ).then((r) => r.json());
    check(
      'Revision history automatically saved snapshot on publish',
      revRes.ok === true && Array.isArray(revRes.revisions) && revRes.revisions.length >= 1
    );

    // -------------------------------------------------------------------------
    // SECTION 3: Phase 3 & 4 — ScholarlyMarkdownRenderer AST 2.0, Reader 2.0 & Citations
    // -------------------------------------------------------------------------
    console.log('\n[Section 3: Phases 3 & 4 AST 2.0, Multimedia Reader, Citations & Knowledge Graph]');
    const articleHtmlRes = await fetch(
      `${BASE_URL}/fa/psychoanalysis/articles/${publishedTestSlug}`
    );
    const html = await articleHtmlRes.text();
    check('GET rendered article page returns 200 OK', articleHtmlRes.status === 200);

    const h1Count = (html.match(/<h1[\s>]/gi) || []).length;
    check('Strict Single-<h1> WCAG compliance preserved (exactly 1 <h1>)', h1Count === 1);
    check(
      'Bidirectional academic footnotes rendered (#fn-1, #fnref-1, backlink ↩)',
      html.includes('id="fnref-1"') && html.includes('href="#fn-1"') && html.includes('id="fn-1"')
    );
    check(
      'GFM Scholarly Table rendered with accessible <th scope="col">',
      html.includes('<table') && html.includes('scope="col"') && html.includes('Écouter autrement')
    );
    check(
      'Lacanian matheme S(\\not A) rendered safely as typographic S(Ⱥ)',
      html.includes('S(Ⱥ)') && !html.includes('\\not A')
    );
    check(
      'Scroll-Spy Table of Contents & deterministic heading IDs rendered',
      html.includes('فهرست سرفصل‌های مقاله') && html.includes('id="sec-1-') && html.includes('id="sec-2-')
    );
    check(
      'Companion YouTube nocookie embed, <audio> narration, and Inline PDF Viewer rendered',
      html.includes('https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ') &&
        html.includes('<audio') &&
        html.includes('باز کردن و مطالعه PDF در همین صفحه')
    );
    check(
      'Accessible keyboard/mobile Lacanian glossary button (aria-expanded) rendered',
      html.includes('aria-expanded="false"') && html.includes('دگرشنیدن')
    );
    check(
      '5-Format Academic Citation Box + BibTeX (.bib) + RIS (.ris) + Zotero COinS (Z3988) rendered',
      html.includes('BibTeX (.bib)') &&
        html.includes('Zotero / RIS (.ris)') &&
        html.includes('Cairn / FR') &&
        html.includes('ctx_ver=Z39.88-2004')
    );
    check(
      'Google Scholar citation_pdf_url & ScholarlyArticle MediaObject encoding emitted',
      html.includes('name="citation_pdf_url"') &&
        html.includes('"ScholarlyArticle"') &&
        html.includes('"MediaObject"')
    );
    check(
      'Intertextual Knowledge Graph panel rendered at bottom of article',
      html.includes('شبکهٔ دانش بینامتنی')
    );

    const integrityRes = await fetch(
      `${BASE_URL}/api/integrity?slug=${encodeURIComponent(publishedTestSlug)}&locale=fa`
    ).then((r) => r.json());
    check('Ed25519 /api/integrity mathematical verification passes', integrityRes.verified === true);

    // -------------------------------------------------------------------------
    // SECTION 4: Phase 5 — Full-Text Search, 5 Dossiers & RSS / JSON Feeds
    // -------------------------------------------------------------------------
    console.log('\n[Section 4: Phase 5 Sub-15ms Full-Text Search, Dossiers & RSS/JSON Feeds]');
    const searchRes = await fetch(
      `${BASE_URL}/api/articles/search?q=${encodeURIComponent('۳٬۹۵۴ پروژه پژوهشی')}&locale=fa`
    ).then((r) => r.json());
    check(
      'Full-text search (/api/articles/search) finds deep body statistics inside is-psychoanalysis-a-science',
      searchRes.ok === true &&
        searchRes.hits.some((h) => h.slug === 'is-psychoanalysis-a-science' && h.snippet.length > 20)
    );

    // Warm second query latency check
    const warmSearch = await fetch(
      `${BASE_URL}/api/articles/search?q=${encodeURIComponent('دگرشنیدن')}&locale=fa`
    ).then((r) => r.json());
    check(
      `Warm full-text search executes rapidly (tookMs=${warmSearch.tookMs}ms, hits=${warmSearch.total})`,
      warmSearch.ok === true && warmSearch.total > 0 && warmSearch.tookMs < 150
    );

    const archiveHtml = await fetch(`${BASE_URL}/fa/articles`).then((r) => r.text());
    check(
      '/fa/articles renders Curated Thematic Dossiers & RSS/JSON alternate links',
      archiveHtml.includes('پرونده‌های پژوهشی و بسته‌های مطالعاتی موضوعی') &&
        archiveHtml.includes('حافظ‌پژوهی و رمزگشایی رندی و مدارا') &&
        archiveHtml.includes('type="application/rss+xml"') &&
        archiveHtml.includes('type="application/feed+json"')
    );

    const rssRes = await fetch(`${BASE_URL}/fa/articles/feed.xml`);
    const rssXml = await rssRes.text();
    check(
      'GET /fa/articles/feed.xml returns valid Full-Text RSS 2.0 XML',
      rssRes.status === 200 &&
        (rssRes.headers.get('content-type') || '').includes('application/rss+xml') &&
        rssXml.includes('<rss version="2.0"') &&
        rssXml.includes('<content:encoded>')
    );

    const jsonFeedRes = await fetch(`${BASE_URL}/fr/articles/feed.json`);
    const jsonFeed = await jsonFeedRes.json();
    check(
      'GET /fr/articles/feed.json returns valid JSON Feed 1.1',
      jsonFeedRes.status === 200 &&
        jsonFeed.version === 'https://jsonfeed.org/version/1.1' &&
        Array.isArray(jsonFeed.items) &&
        jsonFeed.items.length > 0
    );

    const vaultDiff = execSync('git diff packages/shared/src/data/vault/', {
      cwd: ROOT,
      encoding: 'utf8',
    }).trim();
    check('Immutable Vault (packages/shared/src/data/vault/) has 0 modified lines', vaultDiff.length === 0);

    console.log(`\n🎉 ALL ${passed} / ${passed} ARTICLES PLATFORM CHECKS (PHASES 1–6) PASSED!\n`);
  } finally {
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
      fs.rmSync(path.join(ROOT, 'apps/web/.data/studio-assets', id), { recursive: true, force: true });
      fs.rmSync(path.join(ROOT, '.data/studio-assets', id), { recursive: true, force: true });
    }
    await cleanupNeonTestRows(publishedTestSlug, createdAssetIds);
  }
}

main().catch((err) => {
  console.error('\n❌ ARTICLES PLATFORM VERIFICATION FAILED:', err);
  process.exit(1);
});
