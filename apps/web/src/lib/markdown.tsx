import React from 'react';
import type { LacanianGlossaryTerm, Locale } from '@makaremi/shared';
import { DestinationLinkButton } from '@/components/common/DestinationLinkButton';
import { InteractiveGlossaryTerm } from '@/components/articles/InteractiveGlossaryTerm';

export interface RenderMarkdownOptions {
  glossaryTerms?: LacanianGlossaryTerm[];
  onTermClick?: (term: LacanianGlossaryTerm) => void;
  locale?: Locale;
  enableSidenotes?: boolean;
}

export interface ExtractedMarkdownHeading {
  id: string;
  level: 2 | 3 | 4;
  text: string;
}

function buildHeadingId(rawText: string, index: number): string {
  const clean = rawText
    .replace(/[*_`~\[\]()]/g, '')
    .trim()
    .toLowerCase()
    .replace(/[^\u0600-\u06FFa-z0-9]+/g, '-')
    .replace(/^-|-$/g, '')
    .slice(0, 48);
  return `sec-${index}-${clean || index}`;
}

/**
 * Extracts deterministic H2/H3/H4 headings from Markdown for Scroll-Spy Table of Contents.
 */
export function extractMarkdownHeadings(markdownText: string): ExtractedMarkdownHeading[] {
  if (!markdownText) return [];
  const lines = markdownText.split(/\r?\n/);
  const headings: ExtractedMarkdownHeading[] = [];
  let inCodeBlock = false;
  let headingCounter = 0;

  for (const rawLine of lines) {
    const line = rawLine.trim();
    if (line.startsWith('```')) {
      inCodeBlock = !inCodeBlock;
      continue;
    }
    if (inCodeBlock || !line) continue;

    if (line.startsWith('#### ')) {
      headingCounter++;
      const text = line.slice(5).replace(/[*_`]/g, '').trim();
      headings.push({ id: buildHeadingId(text, headingCounter), level: 4, text });
    } else if (line.startsWith('### ')) {
      headingCounter++;
      const text = line.slice(4).replace(/[*_`]/g, '').trim();
      headings.push({ id: buildHeadingId(text, headingCounter), level: 3, text });
    } else if (line.startsWith('## ') || line.startsWith('# ')) {
      headingCounter++;
      const raw = line.startsWith('## ') ? line.slice(3) : line.slice(2);
      const text = raw.replace(/[*_`]/g, '').trim();
      headings.push({ id: buildHeadingId(text, headingCounter), level: 2, text });
    }
  }

  return headings;
}

/**
 * Safe typographic renderer for Lacanian mathemes & mathematical notation (zero dangerouslySetInnerHTML).
 * Supports \not A, \$, \Phi, \phi, \diamond, \to, \frac{a}{b}, _{sub}, ^{sup}, Greek symbols.
 */
export function renderLacanianMathemeNodes(rawExpr: string, keyPrefix: string): React.ReactNode {
  const expr = rawExpr
    .trim()
    .replace(/\\not\s*A/g, 'Ⱥ')
    .replace(/\\barredA/g, 'Ⱥ')
    .replace(/\\\$/g, 'S̸')
    .replace(/\\not\s*S/g, 'S̸')
    .replace(/\\diamond|\\lozenge/g, '◊')
    .replace(/\\Phi/g, 'Φ')
    .replace(/\\phi/g, 'φ')
    .replace(/\\Psi/g, 'Ψ')
    .replace(/\\psi/g, 'ψ')
    .replace(/\\Sigma/g, 'Σ')
    .replace(/\\alpha/g, 'α')
    .replace(/\\beta/g, 'β')
    .replace(/\\Delta/g, 'Δ')
    .replace(/\\leftrightarrow/g, '↔')
    .replace(/\\rightarrow|\\to/g, '→')
    .replace(/\\leftarrow/g, '←')
    .replace(/\\cap/g, '∩')
    .replace(/\\cup/g, '∪')
    .replace(/\\in/g, '∈')
    .replace(/\\neq/g, '≠');

  const fracMatch = /^\\frac\{([^{}]+)\}\{([^{}]+)\}$/.exec(expr);
  if (fracMatch) {
    return (
      <span
        key={`${keyPrefix}-frac`}
        dir="ltr"
        className="inline-flex flex-col items-center align-middle px-1.5 font-serif italic text-[0.95em]"
      >
        <span className="border-b border-current px-1 leading-tight">{fracMatch[1]}</span>
        <span className="px-1 leading-tight">{fracMatch[2]}</span>
      </span>
    );
  }

  const parts: React.ReactNode[] = [];
  const subSupRe = /(_\{([^{}]+)\}|_([a-zA-Z0-9])|\^\{([^{}]+)\}|\^([a-zA-Z0-9+-]))/g;
  let lastIdx = 0;
  let m: RegExpExecArray | null;
  while ((m = subSupRe.exec(expr)) !== null) {
    if (m.index > lastIdx) {
      parts.push(expr.slice(lastIdx, m.index));
    }
    const subVal = m[2] || m[3];
    const supVal = m[4] || m[5];
    if (subVal) {
      parts.push(
        <sub key={`${keyPrefix}-sub-${m.index}`} className="text-[0.72em]">
          {subVal}
        </sub>
      );
    } else if (supVal) {
      parts.push(
        <sup key={`${keyPrefix}-sup-${m.index}`} className="text-[0.72em]">
          {supVal}
        </sup>
      );
    }
    lastIdx = subSupRe.lastIndex;
  }
  if (lastIdx < expr.length) {
    parts.push(expr.slice(lastIdx));
  }

  return (
    <span
      key={`${keyPrefix}-math`}
      dir="ltr"
      className="inline-block font-serif italic px-1.5 py-0.5 rounded bg-[var(--surface-sunken)] border border-[var(--border-subtle)] text-[var(--primary)]"
    >
      {parts}
    </span>
  );
}

interface InternalRenderContext {
  options: RenderMarkdownOptions;
  footnoteDefs: Map<string, string>;
  footnoteOrder: string[];
  referencedInBlock: string[];
  seenGlossaryTermsInSection: Set<string>;
}

/**
 * ScholarlyMarkdownRenderer (AST 2.0) — Pure React parser with zero dangerouslySetInnerHTML.
 * Supports:
 * - H2/H3/H4 with deterministic scroll-spy IDs (strict Single-H1 preservation)
 * - Bidirectional footnotes ([^1] + [^1]: definition) & optional desktop sidenotes
 * - GFM scholarly tables (| A | B |) with column alignment
 * - Multi-line blockquotes & poetic epigraphs
 * - Inline captioned figures (![caption](url))
 * - Display ($$...$$) & inline ($...$) Lacanian mathemes
 * - First-occurrence-per-section trilingual accessible glossary triggers
 */
export function renderSafeMarkdown(
  markdownText: string,
  options: RenderMarkdownOptions = {}
): React.ReactNode {
  if (!markdownText) return null;

  const rawLines = markdownText.split(/\r?\n/);
  const footnoteDefs = new Map<string, string>();
  const bodyLines: string[] = [];

  // Pass 1: Extract [^id]: Footnote definitions cleanly
  for (let i = 0; i < rawLines.length; i++) {
    const fnMatch = /^\[\^([^\]]+)\]:\s*(.+)$/.exec(rawLines[i].trim());
    if (fnMatch) {
      const fnKey = fnMatch[1].trim();
      const chunks = [fnMatch[2].trim()];
      while (i + 1 < rawLines.length && /^(?: {2,}|\t)/.test(rawLines[i + 1]) && rawLines[i + 1].trim()) {
        i++;
        chunks.push(rawLines[i].trim());
      }
      footnoteDefs.set(fnKey, chunks.join(' '));
    } else {
      bodyLines.push(rawLines[i]);
    }
  }

  const ctx: InternalRenderContext = {
    options,
    footnoteDefs,
    footnoteOrder: [],
    referencedInBlock: [],
    seenGlossaryTermsInSection: new Set<string>(),
  };

  const elements: React.ReactNode[] = [];
  let inCodeBlock = false;
  let codeBuffer: string[] = [];
  let inMathBlock = false;
  let mathBuffer: string[] = [];
  let listItems: React.ReactNode[] = [];
  let orderedItems: React.ReactNode[] = [];
  let quoteLines: string[] = [];
  let headingCounter = 0;

  const activeLocale = options.locale || 'fa';
  const isFa = activeLocale === 'fa';
  const isFr = activeLocale === 'fr';

  function flushList() {
    if (listItems.length > 0) {
      elements.push(
        <ul key={`ul-${elements.length}`} className="my-4 list-disc space-y-1.5 pr-6 pl-6 leading-relaxed">
          {listItems}
        </ul>
      );
      listItems = [];
    }
    if (orderedItems.length > 0) {
      elements.push(
        <ol key={`ol-${elements.length}`} className="my-4 space-y-2">
          {orderedItems}
        </ol>
      );
      orderedItems = [];
    }
  }

  function flushQuote(lineIdx: number) {
    if (quoteLines.length > 0) {
      ctx.referencedInBlock = [];
      elements.push(
        <blockquote
          key={`quote-${lineIdx}`}
          dir="auto"
          className="my-5 border-s-4 border-[var(--primary)] bg-[var(--surface-sunken)] px-5 py-4 rounded-e-xl text-base italic leading-loose text-[var(--foreground)] space-y-2"
        >
          {quoteLines.map((ql, qi) => (
            <p key={`ql-${lineIdx}-${qi}`}>
              {renderInlineText(ql, ctx, `quote-${lineIdx}-${qi}`)}
            </p>
          ))}
        </blockquote>
      );
      quoteLines = [];
    }
  }

  for (let i = 0; i < bodyLines.length; i++) {
    const rawLine = bodyLines[i];
    const line = rawLine.trim();

    // Fenced code blocks ```
    if (line.startsWith('```')) {
      flushQuote(i);
      flushList();
      if (inCodeBlock) {
        elements.push(
          <pre
            key={`code-${i}`}
            dir="ltr"
            className="my-4 overflow-x-auto rounded-xl bg-[var(--surface-sunken)] p-4 text-sm font-mono text-[var(--foreground)] border border-[var(--border-subtle)]"
          >
            <code>{codeBuffer.join('\n')}</code>
          </pre>
        );
        codeBuffer = [];
        inCodeBlock = false;
      } else {
        inCodeBlock = true;
      }
      continue;
    }

    if (inCodeBlock) {
      codeBuffer.push(rawLine);
      continue;
    }

    // Display math blocks $$ ... $$
    if (line.startsWith('$$')) {
      flushQuote(i);
      flushList();
      if (line.endsWith('$$') && line.length > 4) {
        const singleExpr = line.slice(2, -2).trim();
        elements.push(
          <div
            key={`math-blk-${i}`}
            dir="ltr"
            className="my-6 py-4 px-6 rounded-xl bg-[var(--surface-sunken)] border border-[var(--border-subtle)] text-center text-lg"
          >
            {renderLacanianMathemeNodes(singleExpr, `math-blk-${i}`)}
          </div>
        );
        continue;
      }
      if (inMathBlock) {
        elements.push(
          <div
            key={`math-blk-${i}`}
            dir="ltr"
            className="my-6 py-4 px-6 rounded-xl bg-[var(--surface-sunken)] border border-[var(--border-subtle)] text-center text-lg"
          >
            {renderLacanianMathemeNodes(mathBuffer.join(' '), `math-blk-${i}`)}
          </div>
        );
        mathBuffer = [];
        inMathBlock = false;
      } else {
        inMathBlock = true;
      }
      continue;
    }

    if (inMathBlock) {
      mathBuffer.push(line);
      continue;
    }

    if (!line) {
      flushQuote(i);
      flushList();
      continue;
    }

    // Multi-line Blockquotes
    if (line.startsWith('>')) {
      flushList();
      quoteLines.push(line.replace(/^>\s?/, ''));
      continue;
    } else {
      flushQuote(i);
    }

    // GFM Table block (| Col 1 | Col 2 | followed by | --- | --- |)
    if (
      line.startsWith('|') &&
      i + 1 < bodyLines.length &&
      /^\|\s*:?-{2,}:?\s*(\|\s*:?-{2,}:?\s*)*\|?$/.test(bodyLines[i + 1].trim())
    ) {
      flushList();
      const parseCells = (rowStr: string) =>
        rowStr
          .trim()
          .replace(/^\||\|$/g, '')
          .split(/(?<!\\)\|/)
          .map((c) => c.replace(/\\\|/g, '|').trim());

      const headers = parseCells(line);
      const alignRow = parseCells(bodyLines[i + 1]);
      const aligns = alignRow.map((a) => {
        if (a.startsWith(':') && a.endsWith(':')) return 'text-center';
        if (a.endsWith(':')) return 'text-end';
        return 'text-start';
      });
      i += 2;
      const dataRows: string[][] = [];
      while (i < bodyLines.length && bodyLines[i].trim().startsWith('|')) {
        dataRows.push(parseCells(bodyLines[i]));
        i++;
      }
      i--; // step back one since loop increments

      elements.push(
        <div
          key={`tbl-${i}`}
          className="my-6 overflow-x-auto rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface-card)] shadow-xs"
        >
          <table className="w-full border-collapse text-sm">
            <thead>
              <tr className="bg-[var(--surface-sunken)] border-b border-[var(--border-subtle)]">
                {headers.map((h, hi) => (
                  <th
                    key={`th-${i}-${hi}`}
                    scope="col"
                    className={`px-4 py-3 font-bold text-[var(--foreground)] ${aligns[hi] || 'text-start'}`}
                  >
                    {renderInlineText(h, ctx, `th-${i}-${hi}`)}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--border-subtle)]">
              {dataRows.map((row, ri) => (
                <tr key={`tr-${i}-${ri}`} className="hover:bg-[var(--surface-sunken)]/50 transition-colors">
                  {headers.map((_, ci) => (
                    <td
                      key={`td-${i}-${ri}-${ci}`}
                      className={`px-4 py-2.5 text-[var(--foreground)] leading-relaxed ${aligns[ci] || 'text-start'}`}
                    >
                      {renderInlineText(row[ci] || '', ctx, `td-${i}-${ri}-${ci}`)}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      );
      continue;
    }

    // Standalone Figure Image ![alt / caption](url)
    const figMatch = /^!\[([^\]]*)\]\((https?:\/\/[^\s)]+|\/[^\s)]+)\)$/.exec(line);
    if (figMatch) {
      flushList();
      const caption = figMatch[1].trim();
      const src = figMatch[2].trim();
      elements.push(
        <figure key={`fig-${i}`} className="my-7 space-y-2.5 text-center">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={src}
            alt={caption || 'تصویر مقاله'}
            loading="lazy"
            className="mx-auto max-h-[540px] w-auto rounded-2xl border border-[var(--border-subtle)] shadow-sm object-contain bg-[var(--surface-sunken)]"
          />
          {caption && (
            <figcaption className="text-xs text-[var(--foreground-muted)] italic px-4">
              {caption}
            </figcaption>
          )}
        </figure>
      );
      continue;
    }

    // Horizontal Rule
    if (line === '---' || line === '***' || line === '___') {
      flushList();
      elements.push(<hr key={`hr-${i}`} className="my-7 border-t border-[var(--border-subtle)]" />);
      continue;
    }

    // Headings (H2, H3, H4) — H1 is strictly reserved for the page title
    if (line.startsWith('#### ')) {
      flushList();
      headingCounter++;
      const text = line.slice(5);
      const id = buildHeadingId(text, headingCounter);
      elements.push(
        <h4
          key={`h4-${i}`}
          id={id}
          dir="auto"
          className="scroll-mt-24 mt-6 mb-2 text-base font-bold text-[var(--foreground)]"
        >
          {renderInlineText(text, ctx, `h4-${i}`)}
        </h4>
      );
      continue;
    }
    if (line.startsWith('### ')) {
      flushList();
      headingCounter++;
      ctx.seenGlossaryTermsInSection.clear();
      const text = line.slice(4);
      const id = buildHeadingId(text, headingCounter);
      elements.push(
        <h3
          key={`h3-${i}`}
          id={id}
          dir="auto"
          className="scroll-mt-24 mt-8 mb-3 text-lg font-bold text-[var(--foreground)]"
        >
          {renderInlineText(text, ctx, `h3-${i}`)}
        </h3>
      );
      continue;
    }
    if (line.startsWith('## ') || line.startsWith('# ')) {
      flushList();
      headingCounter++;
      ctx.seenGlossaryTermsInSection.clear();
      const content = line.startsWith('## ') ? line.slice(3) : line.slice(2);
      const id = buildHeadingId(content, headingCounter);
      elements.push(
        <h2
          key={`h2-${i}`}
          id={id}
          dir="auto"
          className="scroll-mt-24 mt-10 mb-4 text-xl font-bold tracking-tight text-[var(--foreground)] border-b border-[var(--border-subtle)] pb-2"
        >
          {renderInlineText(content, ctx, `h2-${i}`)}
        </h2>
      );
      continue;
    }

    // Unordered List (- or *)
    if (line.startsWith('- ') || line.startsWith('* ')) {
      if (orderedItems.length > 0) flushList();
      listItems.push(
        <li key={`li-${i}`} dir="auto" className="text-base text-[var(--foreground)]">
          {renderInlineText(line.slice(2), ctx, `li-${i}`)}
        </li>
      );
      continue;
    }

    // Numbered List (1. )
    const numberedMatch = /^(\d+)\.\s+(.*)$/.exec(line);
    if (numberedMatch) {
      if (listItems.length > 0) flushList();
      orderedItems.push(
        <li key={`num-${i}`} dir="auto" className="flex items-start gap-2 text-base text-[var(--foreground)]">
          <span className="font-semibold text-[var(--primary)] min-w-[1.5rem]">{numberedMatch[1]}.</span>
          <div>{renderInlineText(numberedMatch[2], ctx, `num-txt-${i}`)}</div>
        </li>
      );
      continue;
    }

    // Regular Paragraph (with optional Tufte desktop sidenotes when footnotes appear)
    flushList();
    ctx.referencedInBlock = [];
    const inlineNodes = renderInlineText(line, ctx, `p-${i}`);
    const blockNotes = [...ctx.referencedInBlock];

    elements.push(
      <div key={`pwrap-${i}`} className="relative my-4">
        <p dir="auto" className="text-base sm:text-[1.0625rem] leading-loose text-[var(--foreground)]">
          {inlineNodes}
        </p>
        {options.enableSidenotes && blockNotes.length > 0 && (
          <aside
            aria-label={isFa ? 'یادداشت حاشیه‌ای' : isFr ? 'Note marginale' : 'Sidenote'}
            className="mt-2 xl:mt-0 xl:w-56 rounded-xl bg-[var(--surface-sunken)]/80 border border-[var(--border-subtle)] p-2.5 text-xs text-[var(--foreground-muted)] leading-relaxed font-sans space-y-1.5"
          >
            {blockNotes.map((fnId) => {
              const num = ctx.footnoteOrder.indexOf(fnId) + 1;
              const def = ctx.footnoteDefs.get(fnId);
              if (!def) return null;
              return (
                <div key={`side-${i}-${fnId}`}>
                  <strong className="text-[var(--primary)] font-mono">[{num}]</strong> {def}
                </div>
              );
            })}
          </aside>
        )}
      </div>
    );
  }

  flushQuote(bodyLines.length);
  flushList();

  // Render Bidirectional Footnotes Section at bottom if any footnotes exist
  const finalFootnotes =
    ctx.footnoteOrder.length > 0
      ? ctx.footnoteOrder
      : Array.from(footnoteDefs.keys());

  if (finalFootnotes.length > 0 && footnoteDefs.size > 0) {
    elements.push(
      <section
        key="scholarly-footnotes"
        aria-label={isFa ? 'پانویس‌ها و ارجاعات علمی' : isFr ? 'Notes de bas de page' : 'Scholarly Footnotes'}
        className="mt-12 pt-6 border-t border-[var(--border-subtle)] space-y-3 font-sans"
      >
        <h3 className="text-sm font-extrabold text-[var(--foreground)]">
          {isFa
            ? 'پانویس‌ها و توضیحات تکمیلی'
            : isFr
              ? 'Notes et références de bas de page'
              : 'Footnotes & References'}
        </h3>
        <ol className="space-y-2.5 text-xs sm:text-sm text-[var(--foreground-muted)] leading-relaxed">
          {finalFootnotes.map((fnKey, idx) => {
            const defText = footnoteDefs.get(fnKey);
            if (!defText) return null;
            const num = idx + 1;
            return (
              <li
                key={`fn-item-${fnKey}`}
                id={`fn-${fnKey}`}
                dir="auto"
                className="scroll-mt-24 flex items-start gap-2.5 rounded-xl bg-[var(--surface-sunken)]/60 px-3.5 py-2.5 border border-[var(--border-subtle)]"
              >
                <span className="font-mono font-bold text-[var(--primary)] shrink-0">[{num}]</span>
                <div className="flex-1 space-y-1">
                  <span>{renderInlineText(defText, ctx, `fndef-${fnKey}`)}</span>{' '}
                  <a
                    href={`#fnref-${fnKey}`}
                    aria-label={isFa ? 'بازگشت به متن' : isFr ? 'Retour au texte' : 'Back to text'}
                    className="inline-block font-mono text-[var(--primary)] hover:underline px-1"
                  >
                    ↩
                  </a>
                </div>
              </li>
            );
          })}
        </ol>
      </section>
    );
  }

  return <div className="prose-content">{elements}</div>;
}

/**
 * Parses inline formatting (links, footnotes [^1], inline math $...$, bold, italic, code) & Lacanian glossary triggers.
 */
function renderInlineText(
  text: string,
  ctx: InternalRenderContext,
  keyPrefix: string
): React.ReactNode[] {
  const linkOrSpecialRegex =
    /\[\^([^\]]+)\]|!\[([^\]]*)\]\((https?:\/\/[^\s)]+|\/[^\s)]+)\)|\[([^\]]+)\]\((https?:\/\/[^\s)]+|\/[^\s)]+)\)|(https?:\/\/[^\s<>)\]"']+)/g;
  const parts: React.ReactNode[] = [];
  let lastIndex = 0;
  let match: RegExpExecArray | null;
  const activeLocale = ctx.options.locale || 'fa';

  while ((match = linkOrSpecialRegex.exec(text)) !== null) {
    if (match.index > lastIndex) {
      const beforeText = text.substring(lastIndex, match.index);
      parts.push(...processFormattingAndGlossary(beforeText, ctx, `${keyPrefix}-pre-${lastIndex}`));
    }

    if (match[1]) {
      // Footnote reference [^id]
      const fnKey = match[1].trim();
      if (!ctx.footnoteOrder.includes(fnKey)) {
        ctx.footnoteOrder.push(fnKey);
      }
      if (!ctx.referencedInBlock.includes(fnKey)) {
        ctx.referencedInBlock.push(fnKey);
      }
      const num = ctx.footnoteOrder.indexOf(fnKey) + 1;
      const tooltip = ctx.footnoteDefs.get(fnKey) || '';
      parts.push(
        <sup key={`${keyPrefix}-fnref-${match.index}`} id={`fnref-${fnKey}`} className="mx-0.5 scroll-mt-24">
          <a
            href={`#fn-${fnKey}`}
            title={tooltip}
            className="inline-flex items-center justify-center px-1.5 py-0.5 rounded-md bg-[var(--primary)]/12 text-[11px] font-mono font-bold text-[var(--primary)] hover:bg-[var(--primary)] hover:text-[var(--primary-foreground)] transition-colors"
          >
            [{num}]
          </a>
        </sup>
      );
    } else if (match[3]) {
      // Inline image ![alt](url)
      parts.push(
        // eslint-disable-next-line @next/next/no-img-element
        <img
          key={`${keyPrefix}-img-${match.index}`}
          src={match[3]}
          alt={match[2] || 'تصویر'}
          loading="lazy"
          className="inline-block max-h-64 rounded-xl border border-[var(--border-subtle)] my-2"
        />
      );
    } else {
      const rawMdLabel = match[4];
      const rawMdUrl = match[5];
      const rawBareUrl = match[6];
      const rawHref = (rawMdUrl || rawBareUrl || '').replace(/[.,;:!?]+$/, '');

      parts.push(
        <DestinationLinkButton
          key={`${keyPrefix}-link-${match.index}`}
          href={rawHref}
          label={rawMdLabel}
          locale={activeLocale}
          compact
        />
      );
    }
    lastIndex = linkOrSpecialRegex.lastIndex;
  }

  if (lastIndex < text.length) {
    const remaining = text.substring(lastIndex);
    parts.push(...processFormattingAndGlossary(remaining, ctx, `${keyPrefix}-post-${lastIndex}`));
  }

  return parts;
}

/**
 * Processes inline code, inline Lacanian mathemes ($...$), bold, italic, and glossary terms.
 */
function processFormattingAndGlossary(
  segment: string,
  ctx: InternalRenderContext,
  prefix: string
): React.ReactNode[] {
  const tokenRegex = /(`[^`]+`|\$\$?[^$\n]+\$\$?|\*\*\*[^*]+\*\*\*|\*\*[^*]+\*\*|\*[^*]+\*)/g;
  const tokens: React.ReactNode[] = [];
  let lastIdx = 0;
  let m: RegExpExecArray | null;

  while ((m = tokenRegex.exec(segment)) !== null) {
    if (m.index > lastIdx) {
      const plainText = segment.substring(lastIdx, m.index);
      tokens.push(...injectGlossaryTerms(plainText, ctx, `${prefix}-txt-${lastIdx}`));
    }
    const token = m[1];
    if (token.startsWith('`') && token.endsWith('`')) {
      tokens.push(
        <code
          key={`${prefix}-code-${m.index}`}
          className="rounded bg-[var(--surface-sunken)] px-1.5 py-0.5 font-mono text-sm border border-[var(--border-subtle)] text-[var(--primary)]"
        >
          {token.slice(1, -1)}
        </code>
      );
    } else if (token.startsWith('$') && token.endsWith('$')) {
      const innerMath = token.replace(/^\$+|\$+$/g, '');
      if (innerMath.trim() && !/^\d/.test(innerMath.trim())) {
        tokens.push(renderLacanianMathemeNodes(innerMath, `${prefix}-m-${m.index}`));
      } else {
        tokens.push(token);
      }
    } else if (token.startsWith('***') && token.endsWith('***')) {
      tokens.push(
        <strong key={`${prefix}-bi-${m.index}`} className="font-bold italic text-[var(--foreground)]">
          {token.slice(3, -3)}
        </strong>
      );
    } else if (token.startsWith('**') && token.endsWith('**')) {
      tokens.push(
        <strong key={`${prefix}-b-${m.index}`} className="font-bold text-[var(--foreground)]">
          {token.slice(2, -2)}
        </strong>
      );
    } else if (token.startsWith('*') && token.endsWith('*')) {
      tokens.push(
        <em key={`${prefix}-i-${m.index}`} className="italic">
          {token.slice(1, -1)}
        </em>
      );
    }
    lastIdx = tokenRegex.lastIndex;
  }

  if (lastIdx < segment.length) {
    const remainingText = segment.substring(lastIdx);
    tokens.push(...injectGlossaryTerms(remainingText, ctx, `${prefix}-rem-${lastIdx}`));
  }

  return tokens;
}

/**
 * Searches for registered Lacanian glossary terms and renders an accessible trilingual popover
 * at most once per heading section so scholarly prose stays clean and uncluttered.
 */
function injectGlossaryTerms(
  text: string,
  ctx: InternalRenderContext,
  prefix: string
): React.ReactNode[] {
  const terms = ctx.options.glossaryTerms || [];
  if (!terms.length) {
    return [<React.Fragment key={`${prefix}-raw`}>{text}</React.Fragment>];
  }

  const escapedTerms = terms
    .flatMap((t) => [t.term_fa, t.term_fr, t.term_en, ...(t.aliases || [])].filter(Boolean))
    .filter((w) => w.length > 2)
    .sort((a, b) => b.length - a.length)
    .map((w) => w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'));

  if (!escapedTerms.length) {
    return [<React.Fragment key={`${prefix}-raw`}>{text}</React.Fragment>];
  }

  const glossaryRegex = new RegExp(`(${escapedTerms.join('|')})`, 'gi');
  const result: React.ReactNode[] = [];
  let lastIndex = 0;
  let match: RegExpExecArray | null;
  const activeLocale = ctx.options.locale || 'fa';

  while ((match = glossaryRegex.exec(text)) !== null) {
    if (match.index > lastIndex) {
      result.push(text.substring(lastIndex, match.index));
    }
    const matchedWord = match[1];
    const lowerWord = matchedWord.toLowerCase();
    const termObj = terms.find(
      (t) =>
        t.term_fa.toLowerCase() === lowerWord ||
        t.term_fr.toLowerCase() === lowerWord ||
        t.term_en.toLowerCase() === lowerWord ||
        (t.aliases || []).some((a) => a.toLowerCase() === lowerWord)
    );

    if (termObj && !ctx.seenGlossaryTermsInSection.has(termObj.id)) {
      ctx.seenGlossaryTermsInSection.add(termObj.id);
      result.push(
        <InteractiveGlossaryTerm
          key={`${prefix}-glossary-${match.index}`}
          matchedText={matchedWord}
          term={termObj}
          locale={activeLocale}
        />
      );
    } else {
      result.push(matchedWord);
    }
    lastIndex = glossaryRegex.lastIndex;
  }

  if (lastIndex < text.length) {
    result.push(text.substring(lastIndex));
  }

  return result;
}
