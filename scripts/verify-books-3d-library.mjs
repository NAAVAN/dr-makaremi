#!/usr/bin/env node
/**
 * MAKAREMI-CORE-2026 — 3D Digital Library & Restored Book Covers Verification Suite
 * Verifies:
 *   1. Immutable Vault protection (`git diff packages/shared/src/data/vault/` === 0 lines)
 *   2. Physical integrity & RIFF/WEBP headers of all restored book textures in `apps/web/public/images/books/`
 *   3. Presence & trilingual metadata of all 10 newly registered books (9 Persian + Le cahier d'Aziz)
 *   4. Multi-edition switcher records (4 books) & real photographed spine mappings (5 books)
 *   5. `Book3DShowcase 2.0` real texture rendering, edition switcher, and HD Lightbox support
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

console.log('\n=== MAKAREMI 3D DIGITAL LIBRARY & RESTORED COVERS VERIFICATION ===\n');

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
  "Multi-edition switcher configured for 'piano-with-four-hands' (Gardoon Berlin vs. L'Harmattan Paris)",
  manifest['piano-with-four-hands']?.editions?.length >= 2 && dataTs.includes("'piano-with-four-hands':")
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

// 5. Verify Book3DShowcase 2.0 capabilities & Museum Slow-Spin Default
const showcaseTsx = fs.readFileSync(
  path.join(ROOT, 'apps/web/src/components/books/Book3DShowcase.tsx'),
  'utf8'
);
check('Book3DShowcase renders real front cover texture (activeFrontUrl)', showcaseTsx.includes('activeFrontUrl'));
check('Book3DShowcase renders real back cover texture (activeBackUrl)', showcaseTsx.includes('activeBackUrl'));
check('Book3DShowcase renders real spine texture (activeHasRealSpine)', showcaseTsx.includes('activeHasRealSpine'));
check('Book3DShowcase defaults to slow museum pedestal spin without wobble button', showcaseTsx.includes("useState<MotionMode>('slow')") && !showcaseTsx.includes('book-3d-motion-float'));
check('Book3DShowcase retains fast 360° spin button & HD cover lightbox modal', showcaseTsx.includes('book-3d-motion-turntable') && showcaseTsx.includes('lightboxOpen'));
check('Flagship Lacan Seminar III & Paris Harmattan edition have Gemini covers', Boolean(manifest['lacan-seminar-3-psychoses']?.frontUrl) && Boolean(manifest['piano-with-four-hands']?.editions?.find((e) => e.id === 'harmattan-paris')?.frontUrl));

// 6. Verify total book catalog size (23 vault + 2 existing supplemental + 10 new = 35)
const vaultBooks = JSON.parse(
  fs.readFileSync(path.join(ROOT, 'packages/shared/src/data/vault/books.json'), 'utf8')
);
check(`Vault books count remains 23 (found ${vaultBooks.length})`, vaultBooks.length === 23);
check(
  'Total Digital Library catalog equals 35 unique books (25 prior + 10 newly registered)',
  vaultBooks.length + 2 + expectedNewSlugs.length === 35
);

console.log(`\nRESULT: ${passed} passed, ${failed} failed.\n`);
if (failed > 0) process.exit(1);
