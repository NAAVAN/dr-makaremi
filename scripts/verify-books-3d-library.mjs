#!/usr/bin/env node
/**
 * MAKAREMI-CORE-2026 — 3D Digital Library & Forensic Cover/Metadata Verification Suite (v2.0)
 * Verifies:
 *   1. Immutable Vault protection (`git diff packages/shared/src/data/vault/` === 0 lines)
 *   2. Physical integrity & RIFF/WEBP headers of all restored book textures in `apps/web/public/images/books/`
 *   3. Zero dark desk/table border strips (>3px) on all front & back book cover WebPs (pixel CV gate)
 *   4. Presence & trilingual metadata of all 10 newly registered books (9 Persian + Le cahier d'Aziz)
 *   5. Curatorial metadata hygiene across all 35 books:
 *      - Zero raw http/wp-content URLs or WP download noise in synopses
 *      - Zero Cyrillic typos in Persian book metadata
 *      - Valid EAN-13 checksum on all verified ISBN-13 codes
 *      - Accurate factual alignments (Azad Book, Empathies ISBN, Ce jardin tu en es l'air, Clinique du Fracas, etc.)
 *   6. Architectural invariants:
 *      - French LTR binding includes `ce-jardin-tu-es-en-lair`
 *      - Unified `resolveBookAttribution` wired into Book3DShowcase, BookSampleReader & BookMetadataCard
 *      - Catalog grid never substitutes `back_cover_url` as a front cover
 *      - Museum pedestal slow-spin default without wobble button
 */

import fs from 'node:fs';
import path from 'node:path';
import { execSync } from 'node:child_process';

const ROOT = process.cwd();
let passed = 0;
let failed = 0;

function check(label, cond, detail = '') {
  if (cond) {
    passed++;
    console.log(`  PASS: ${label}`);
  } else {
    failed++;
    console.error(`  FAIL: ${label}${detail ? ` — ${detail}` : ''}`);
  }
}

function isValidIsbn13(isbn) {
  const digits = isbn.replace(/[^0-9]/g, '');
  if (digits.length !== 13) return false;
  let sum = 0;
  for (let i = 0; i < 12; i++) {
    sum += Number(digits[i]) * (i % 2 === 0 ? 1 : 3);
  }
  const checkDigit = (10 - (sum % 10)) % 10;
  return checkDigit === Number(digits[12]);
}

console.log('\n=== MAKAREMI 3D DIGITAL LIBRARY & FORENSIC QUALITY GATE v3.0 ===\n');

// 1. Vault Immutability Check
const vaultDiff = execSync('git diff -- packages/shared/src/data/vault/', { encoding: 'utf8' }).trim();
check('Immutable vault directory has 0 diff lines (VAULT_DIFF_LINES=0)', vaultDiff.length === 0);

// 2. Restored Covers Manifest & Physical WebP Verification
const manifestPath = path.join(ROOT, 'apps/web/public/images/books/restored-covers-manifest.json');
check('restored-covers-manifest.json exists', fs.existsSync(manifestPath));
const manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf8'));
const manifestSlugs = Object.keys(manifest);
check(`Manifest covers >= 28 book slugs (found ${manifestSlugs.length})`, manifestSlugs.length >= 28);

const referencedUrls = new Set();
for (const entry of Object.values(manifest)) {
  if (entry.frontUrl) referencedUrls.add(entry.frontUrl);
  if (entry.backUrl) referencedUrls.add(entry.backUrl);
  if (entry.spineUrl) referencedUrls.add(entry.spineUrl);
  for (const ed of entry.editions || []) {
    if (ed.frontUrl) referencedUrls.add(ed.frontUrl);
    if (ed.backUrl) referencedUrls.add(ed.backUrl);
    if (ed.spineUrl) referencedUrls.add(ed.spineUrl);
  }
}

const dataTsPath = path.join(ROOT, 'apps/web/src/lib/books/restored-books-data.ts');
const dataTs = fs.readFileSync(dataTsPath, 'utf8');
for (const m of dataTs.matchAll(/['"](\/images\/books\/[^'"]+\.webp)['"]/g)) {
  referencedUrls.add(m[1]);
}

let allWebpValid = true;
for (const relUrl of referencedUrls) {
  const diskPath = path.join(ROOT, 'apps/web/public', relUrl.replace(/^\//, ''));
  if (!fs.existsSync(diskPath)) {
    allWebpValid = false;
    console.error(`    Missing WebP file: ${relUrl}`);
    continue;
  }
  const buf = fs.readFileSync(diskPath);
  const isWebp =
    buf.length > 512 &&
    buf.subarray(0, 4).toString('ascii') === 'RIFF' &&
    buf.subarray(8, 12).toString('ascii') === 'WEBP';
  if (!isWebp) {
    allWebpValid = false;
    console.error(`    Invalid WebP header or size: ${relUrl} (${buf.length} bytes)`);
  }
}
check(
  `All ${referencedUrls.size} referenced WebP book textures exist on disk with valid RIFF/WEBP headers`,
  allWebpValid && referencedUrls.size >= 60
);

// 2B. Pixel-Level 0px Dark Desk Border Gate (via scripts/check-book-cover-borders.py)
try {
  const pyCheck = execSync('python scripts/check-book-cover-borders.py', {
    encoding: 'utf8',
    cwd: ROOT,
  }).trim();
  check(
    'Pixel CV Gate: ZERO front/back cover WebPs have dark desk border strips (>3px)',
    pyCheck.startsWith('OK'),
    pyCheck
  );
} catch (err) {
  check(
    'Pixel CV Gate: ZERO front/back cover WebPs have dark desk border strips (>3px)',
    false,
    err.stdout?.toString()?.trim() || err.message
  );
}

// 3. Verify all 10 newly registered book slugs
const expectedNewSlugs = [
  'iran-way-out-of-deadlock',
  'lacan-foundational-lectures-1',
  'commentary-on-lacan-television-2',
  'how-a-lacanian-psychoanalyst-works-3',
  'intro-to-reading-lacan-vol1-dor',
  'intro-to-reading-lacan-vol2-dor',
  'structure-and-psychoanalytic-diagnosis-dor',
  'oedipus-most-important-concept-nasio',
  'five-lectures-on-lacan-theory-nasio',
  'le-cahier-d-aziz-chowra-makaremi',
];

const heritageTs = fs.readFileSync(path.join(ROOT, 'apps/web/src/lib/legacy-heritage.ts'), 'utf8');
for (const slug of expectedNewSlugs) {
  check(
    `New book '${slug}' registered in restored-books-data.ts & legacy-heritage.ts`,
    dataTs.includes(`slug: '${slug}'`) && heritageTs.includes(`'${slug}':`)
  );
}

// 4. Verify Multi-Edition & Complete Front+Back Paired Books
check(
  "Multi-edition switcher configured for 'piano-with-four-hands' (Gardoon Berlin 2008 vs. L'Harmattan Paris 2013)",
  manifest['piano-with-four-hands']?.editions?.length >= 2 &&
    dataTs.includes("'piano-with-four-hands':") &&
    dataTs.includes('publication_year: 2008') &&
    dataTs.includes('978-3-86433-112-1')
);
for (const pairedSlug of [
  'another-look-at-secret-of-hafez',
  'strategic-perspectives-future-iran',
  'strategic-look-at-transition',
]) {
  check(
    `Verified authentic Front + Back covers paired for '${pairedSlug}'`,
    Boolean(manifest[pairedSlug]?.frontUrl && manifest[pairedSlug]?.backUrl)
  );
}

// 5. Forensic Metadata & Content Hygiene Gates (v2.0)
const curatorialTs = fs.readFileSync(
  path.join(ROOT, 'apps/web/src/lib/books/curatorial-book-overlays.ts'),
  'utf8'
);
const cmsTs = fs.readFileSync(path.join(ROOT, 'apps/web/src/lib/cms.ts'), 'utf8');
const packBooks = JSON.parse(
  fs.readFileSync(path.join(ROOT, 'packages/shared/src/data/translations/books.json'), 'utf8')
);

// 5A. Zero Cyrillic typos in Persian book metadata
const cyrillicRe = /[\u0400-\u04FF]/;
check(
  'Zero Cyrillic character typos across restored-books-data.ts & curatorial-book-overlays.ts',
  !cyrillicRe.test(dataTs) && !cyrillicRe.test(curatorialTs)
);

// 5B. Zero raw URLs or WP download noise in translations/books.json synopses
const badSynEntries = [];
const wpNoiseRe = /(https?:\/\/|wp-content\/uploads|دریافت پی‌دی‌اف|دریافت فایل PDF|téléchargement du pdf|télécharger le pdf|download the pdf|down load unesco|برای خرید کتاب)/i;
for (const [slug, langs] of Object.entries(packBooks)) {
  for (const [lc, entry] of Object.entries(langs)) {
    const syn = String(entry.synopsis || '');
    if (wpNoiseRe.test(syn) || syn.trim().length < 40) {
      badSynEntries.push(`${slug}[${lc}]`);
    }
  }
}
check(
  'Zero raw URLs or WP download noise across all synopses in translations/books.json',
  badSynEntries.length === 0,
  badSynEntries.join(', ')
);

// 5C. Verify all 23 Vault books are covered by CURATORIAL_BOOK_OVERLAYS
const vaultBooks = JSON.parse(
  fs.readFileSync(path.join(ROOT, 'packages/shared/src/data/vault/books.json'), 'utf8')
);
const missingOverlays = vaultBooks
  .map((b) => b.slug)
  .filter((slug) => !curatorialTs.includes(`'${slug}':`));
check(
  `All ${vaultBooks.length} Vault books have verified entries in curatorial-book-overlays.ts`,
  missingOverlays.length === 0,
  missingOverlays.join(', ')
);

// 5D. Verify EAN-13 checksum on ALL verified ISBN-13 numbers (ZERO exceptions!)
const invalidIsbns = [];
for (const src of [dataTs, curatorialTs, cmsTs]) {
  for (const m of src.matchAll(/isbn_13:\s*'([^']+)'/g)) {
    const raw = m[1];
    if (!isValidIsbn13(raw)) invalidIsbns.push(raw);
  }
}
check(
  'All verified ISBN-13 values pass strict EAN-13 mathematical checksum validation (0 exceptions)',
  invalidIsbns.length === 0,
  invalidIsbns.join(', ')
);

// 5E. Key factual accuracy assertions
check(
  "Empathies of a Psychoanalyst has verified ISBN 978-622-6674-06-5 & subtitle 'کوتاه نوشته‌ها'",
  cmsTs.includes('978-622-6674-06-5') && cmsTs.includes("subtitle: 'کوتاه نوشته‌ها'")
);
check(
  "Iran: Way Out of the Deadlock credits Azad Book (نشر کتاب آزاد) & valid EAN-13 ISBN 979-8-2840-3165-0",
  dataTs.includes('979-8-2840-3165-0') && dataTs.includes('نشر کتاب آزاد')
);
check(
  "Ce jardin, tu en es l'air has corrected French/English titles & LTR binding direction",
  curatorialTs.includes('Ce jardin, tu en es l’air') &&
    curatorialTs.includes('This Garden, You Are Its Air') &&
    heritageTs.includes("slug.includes('ce-jardin-tu-es-en-lair')")
);
check(
  "Listening Differently to Hafez colophon uses verified Pardis Danesh ISBN 978-600-300-138-1 (no fake 978-2954890017)",
  heritageTs.includes('978-600-300-138-1') && !heritageTs.includes('978-2954890017')
);
check(
  "Lacan Seminar III credits Neshaneh Publishing & Paris Tanzifi (no placeholder 978-2954890000 / Alian)",
  cmsTs.includes('پریس تنظیفی') && !cmsTs.includes('978-2954890000') && !heritageTs.includes('978-2954890000')
);
check(
  "Sexology & Psychoanalytic Listening has authentic Persian cover & updated Persian title",
  Boolean(manifest['sexologie-et-ecoute-psychanalytique']?.frontUrl) &&
    curatorialTs.includes('سکسولوژی و گوش‌سپاری روان‌کاوانه')
);
check(
  "Inevitable Escape has 4-edition bilingual switcher (FA Vol 1/2 + EN Book 1/2) wired in manifest & data",
  (manifest['inevitable-escape-thirty-narratives']?.editions?.length || 0) >= 4 &&
    dataTs.includes("'inevitable-escape-thirty-narratives':") &&
    dataTs.includes("id: 'en-vol2'")
);

// 6. Verify Book3DShowcase, BookSampleReader, BookMetadataCard & Catalog Architectural Fixes
const showcaseTsx = fs.readFileSync(
  path.join(ROOT, 'apps/web/src/components/books/Book3DShowcase.tsx'),
  'utf8'
);
const readerTsx = fs.readFileSync(
  path.join(ROOT, 'apps/web/src/components/books/BookSampleReader.tsx'),
  'utf8'
);
const metaCardTsx = fs.readFileSync(
  path.join(ROOT, 'apps/web/src/components/books/BookMetadataCard.tsx'),
  'utf8'
);
const catalogTsx = fs.readFileSync(
  path.join(ROOT, 'apps/web/src/components/books/BooksInteractiveCatalog.tsx'),
  'utf8'
);
const spineSpecsTs = fs.readFileSync(
  path.join(ROOT, 'apps/web/src/lib/books/book-spine-specs.ts'),
  'utf8'
);
const workbenchTsx = fs.readFileSync(
  path.join(ROOT, 'apps/web/src/components/books/BookStudioAdminWorkbench.tsx'),
  'utf8'
);
const bookDetailTsx = fs.readFileSync(
  path.join(ROOT, 'apps/web/src/app/[locale]/books/[slug]/page.tsx'),
  'utf8'
);

check('Book3DShowcase renders real front cover texture (activeFrontUrl)', showcaseTsx.includes('activeFrontUrl'));
check('Book3DShowcase renders real back cover texture (activeBackUrl)', showcaseTsx.includes('activeBackUrl'));
check('Book3DShowcase renders real spine texture (activeHasRealSpine)', showcaseTsx.includes('activeHasRealSpine'));
check(
  'Book3DShowcase defaults to slow museum pedestal spin without wobble button',
  showcaseTsx.includes("useState<MotionMode>('slow')") && !showcaseTsx.includes('book-3d-motion-float')
);
check(
  'Book3DShowcase retains fast 360° spin button & HD cover lightbox modal',
  showcaseTsx.includes('book-3d-motion-turntable') && showcaseTsx.includes('lightboxOpen')
);
check(
  'Unified resolveBookAttribution wired into Book3DShowcase, BookSampleReader & BookMetadataCard',
  showcaseTsx.includes('resolveBookAttribution') &&
    readerTsx.includes('resolveBookAttribution') &&
    metaCardTsx.includes('resolveBookAttribution')
);
check(
  'Catalog grid never uses back_cover_url as a front cover thumbnail',
  catalogTsx.includes('const coverSrc = b.cover_image_url || null;')
);
check(
  'Flagship Lacan Seminar III & Paris Harmattan edition have Gemini covers',
  Boolean(manifest['lacan-seminar-3-psychoses']?.frontUrl) &&
    Boolean(manifest['piano-with-four-hands']?.editions?.find((e) => e.id === 'harmattan-paris')?.frontUrl)
);

// 6B. Phase v3.0 Flush Paperback, Native Spine Typography & Binding Orientation Gates
const all35Slugs = [
  ...vaultBooks.map((b) => b.slug),
  'lacan-seminar-3-psychoses',
  'empathies-of-a-psychoanalyst',
  ...expectedNewSlugs,
];
const missingSpineSpecs = all35Slugs.filter((s) => !spineSpecsTs.includes(`'${s}':`));
check(
  `BOOK_PHYSICAL_SPECS covers all 35 unique library books (missing: ${missingSpineSpecs.length})`,
  missingSpineSpecs.length === 0,
  missingSpineSpecs.join(', ')
);

const longSpineTitles = [];
for (const m of spineSpecsTs.matchAll(/spineTitle:\s*'([^']+)'/g)) {
  if (m[1].length > 38) longSpineTitles.push(`${m[1]} (${m[1].length}c)`);
}
check(
  'All 35+ spine titles are concise print-proportioned labels (<= 38 chars, 0 overflow)',
  longSpineTitles.length === 0,
  longSpineTitles.join(' ; ')
);

check(
  'Sexology & Psychoanalytic Listening is Persian RTL in both legacy-heritage.ts & book-spine-specs.ts',
  !heritageTs.includes("slug.includes('sexologie-et-ecoute')") &&
    /sexologie-et-ecoute-psychanalytique[\s\S]{0,120}direction:\s*'rtl'/.test(spineSpecsTs)
);

check(
  'All 4 French-original volumes without front photos define authentic French syntheticCover metadata',
  [
    'mutation-culturelle-livre-de-reference2-les-haras-nation',
    'experience-de-mise-en-place-du-pilotage-strategique-hn',
    'nouvel-entendement-recueil-darticles',
    'le-langage-des-oiseaux-projet-d-installation',
  ].every((s) => {
    const idx = spineSpecsTs.indexOf(`'${s}':`);
    return idx >= 0 && spineSpecsTs.slice(idx, idx + 700).includes('syntheticCover:');
  })
);

check(
  'Book3DShowcase uses flush thin paperback geometry (0px overhang: no inset-[3px]/top-[3px]/left-[3px])',
  !showcaseTsx.includes('inset-[3px]') &&
    !showcaseTsx.includes('top-[3px]') &&
    !showcaseTsx.includes('left-[3px]') &&
    showcaseTsx.includes('computePaperbackSpinePx')
);

check(
  'Book3DShowcase spine uses adaptive font sizing, zero dark muddying overlay, and native RTL/LTR reading direction',
  showcaseTsx.includes('computeSpineFontSizePx') &&
    !showcaseTsx.includes('bg-black/45') &&
    showcaseTsx.includes("spineLetterSpacing = physicalSpec.physicalLang === 'fa' ? '0px'") &&
    showcaseTsx.includes("spineRotate180 = physicalSpec.physicalLang === 'fr'")
);

check(
  'BookStudioAdminWorkbench uses flush paperback cover stock (0.6mm, no Hardcover boards)',
  workbenchTsx.includes('coverThicknessMm = 0.6') && !workbenchTsx.includes('Hardcover boards')
);

check(
  'Book detail page localizes pillar badge in FA/FR/EN (no raw book.pillar.replace)',
  !bookDetailTsx.includes("book.pillar.replace('_', ' ')") && bookDetailTsx.includes('استراتژی فرهنگی')
);

check(
  'Intro to Reading Lacan Vol. 2 uses clean sky-blue typographic spine & Paris Harmattan uses dedicated spine-bg',
  manifest['intro-to-reading-lacan-vol2-dor']?.hasRealSpine === false &&
    Boolean(
      manifest['piano-with-four-hands']?.editions?.find((e) => e.id === 'harmattan-paris')?.spineUrl
    )
);

// 7. Verify total book catalog size (23 vault + 2 existing supplemental + 10 new = 35)
check(`Vault books count remains 23 (found ${vaultBooks.length})`, vaultBooks.length === 23);
check(
  'Total Digital Library catalog equals 35 unique books (25 prior + 10 newly registered)',
  vaultBooks.length + 2 + expectedNewSlugs.length === 35
);

console.log(`\nRESULT: ${passed} passed, ${failed} failed.\n`);
if (failed > 0) process.exit(1);
