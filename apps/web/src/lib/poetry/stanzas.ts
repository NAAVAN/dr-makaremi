import type { PoemVerse } from '@makaremi/shared';

export interface PoemStanzaOverlayEntry {
  wpId: number;
  publishedDate?: string | null;
  stanzas: string[][];
  signature?: string | null;
  epigraph?: string | null;
  summary?: string | null;
}

const TRAILING_SIGNATURE_RE =
  /^(?:(?:پاریس|تهران|شیراز|لیموژ|لندن|کلن|برلین|پاییز|بهار|تابستان|زمستان|paris|limoges|tehran|automne|printemps|été|hiver|autumn|spring|summer|winter)\b.{0,55}|.*حسن\s*مکارمی.*|.*hassan\s*makaremi.*|[۰-۹0-9]{4}(?:\s*[-/]\s*[۰-۹0-9]{1,2}){0,2})$/i;

/**
 * Unpacks legacy `{ hemistich_a, hemistich_b }[]` pairs back into sequential single lines.
 */
export function unpackLegacyVersesToLines(
  verses?: Array<{ hemistich_a?: string | null; hemistich_b?: string | null }> | null
): string[] {
  if (!verses || verses.length === 0) return [];
  const lines: string[] = [];
  for (const v of verses) {
    const a = (v.hemistich_a || '').trim();
    const b = (v.hemistich_b || '').trim();
    if (a) lines.push(a);
    if (b) lines.push(b);
  }
  return lines;
}

/**
 * Aligns translated poem lines (stored in legacy paired `verses`) to the exact
 * stanza line-count blueprint of the authentic WordPress original poem.
 * Also cleanly separates any trailing translated signature (e.g. "Paris 1983 Hassan Makaremi")
 * that had been absorbed into the last `hemistich_b`.
 */
export function alignTranslatedVersesToStanzas(
  verses: Array<{ hemistich_a?: string | null; hemistich_b?: string | null }> | undefined | null,
  originalStanzas?: string[][] | null,
  originalSignature?: string | null
): { stanzas: string[][]; extractedSignature: string | null } {
  const flatLines = unpackLegacyVersesToLines(verses);
  if (flatLines.length === 0) {
    return { stanzas: [], extractedSignature: null };
  }

  let extractedSignature: string | null = null;
  const origTotalLines = originalStanzas
    ? originalStanzas.reduce((sum, s) => sum + s.length, 0)
    : 0;

  // If the legacy translation absorbed the WordPress signature as the final line, separate it cleanly
  if (
    flatLines.length > 1 &&
    ((origTotalLines > 0 && flatLines.length === origTotalLines + 1 && Boolean(originalSignature)) ||
      (TRAILING_SIGNATURE_RE.test(flatLines[flatLines.length - 1]) &&
        flatLines[flatLines.length - 1].length <= 64))
  ) {
    extractedSignature = flatLines.pop() || null;
  }

  if (!originalStanzas || originalStanzas.length === 0) {
    return { stanzas: [flatLines], extractedSignature };
  }

  if (originalStanzas.length === 1) {
    return { stanzas: [flatLines], extractedSignature };
  }

  const stanzas: string[][] = [];
  let cursor = 0;

  if (flatLines.length === origTotalLines) {
    // 1-to-1 exact line count alignment
    for (const origStanza of originalStanzas) {
      stanzas.push(flatLines.slice(cursor, cursor + origStanza.length));
      cursor += origStanza.length;
    }
  } else {
    // Proportional stanza distribution preserving exact stanza count without losing any line
    for (let i = 0; i < originalStanzas.length; i++) {
      if (cursor >= flatLines.length) break;
      if (i === originalStanzas.length - 1) {
        stanzas.push(flatLines.slice(cursor));
        cursor = flatLines.length;
      } else {
        const proportion = originalStanzas[i].length / Math.max(1, origTotalLines);
        const take = Math.max(1, Math.round(proportion * flatLines.length));
        const remainingStanzas = originalStanzas.length - i - 1;
        const maxTake = Math.max(1, flatLines.length - cursor - remainingStanzas);
        const count = Math.min(take, maxTake);
        stanzas.push(flatLines.slice(cursor, cursor + count));
        cursor += count;
      }
    }
  }

  return { stanzas: stanzas.filter((s) => s.length > 0), extractedSignature };
}

/**
 * Parses a plain/Markdown poem written in Pishkhan Studio (blank lines separate stanzas)
 * into clean `stanzas: string[][]` and backward-compatible `verses: PoemVerse[]`.
 */
export function parsePoemMarkdownToStanzas(markdown: string): {
  stanzas: string[][];
  verses: PoemVerse[];
} {
  const blocks = (markdown || '')
    .replace(/\r\n/g, '\n')
    .split(/\n\s*\n/)
    .map((b) =>
      b
        .split('\n')
        .map((l) => l.trim())
        .filter(Boolean)
    )
    .filter((b) => b.length > 0);

  const verses: PoemVerse[] = [];
  let lineIdx = 1;
  for (const stanza of blocks) {
    for (const line of stanza) {
      verses.push({ line_index: lineIdx++, hemistich_a: line });
    }
  }

  return { stanzas: blocks, verses };
}
