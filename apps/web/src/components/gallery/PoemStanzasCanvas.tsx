'use client';

import React from 'react';
import { Calendar, Feather } from 'lucide-react';
import type { Locale } from '@makaremi/shared';
import { unpackLegacyVersesToLines } from '@/lib/poetry/stanzas';

interface PoemStanzasCanvasProps {
  stanzas?: string[][] | null;
  legacyVerses?: Array<{
    line_index: number;
    hemistich_a: string;
    hemistich_b?: string | null;
    translation_text?: string | null;
  }> | null;
  epigraph?: string | null;
  summary?: string | null;
  signature?: string | null;
  publishedDate?: string | null;
  commentaryMarkdown?: string | null;
  /** Direction/language of the poem text itself */
  contentLocale: Locale;
  /** UI language for chrome labels */
  uiLocale: Locale;
  focusMode?: boolean;
}

/**
 * Authentic WordPress-Faithful Museum Stanza Canvas (`makaremi.com/poems-persan/`).
 * Renders every poem in its original free-verse / Nimaic stanza cards (`mk-strophe`)
 * with single-column alignment (`text-start`: right-aligned for FA, left-aligned for FR/EN)
 * and a dedicated bottom-end author signature plaque (`mk-sign-poem`), NEVER forcing
 * classical 2-hemistich split columns.
 */
export function PoemStanzasCanvas({
  stanzas,
  legacyVerses,
  epigraph,
  summary,
  signature,
  publishedDate,
  commentaryMarkdown,
  contentLocale,
  uiLocale,
  focusMode = false,
}: PoemStanzasCanvasProps) {
  const dir = contentLocale === 'fa' ? 'rtl' : 'ltr';
  const isUiFa = uiLocale === 'fa';
  const isUiFr = uiLocale === 'fr';

  // Prefer authentic XML stanzas; fallback to clean single-column unpacking of legacy verses
  const resolvedStanzas: string[][] =
    stanzas && stanzas.length > 0
      ? stanzas
      : (() => {
          const lines = unpackLegacyVersesToLines(legacyVerses);
          return lines.length > 0 ? [lines] : [];
        })();

  // Hide redundant auto-generated signature commentary when signature plaque is already rendered
  const cleanCommentary = (() => {
    const raw = (commentaryMarkdown || '').trim();
    if (!raw) return null;
    if (signature && /^امضا و تاریخ[:：]/.test(raw)) return null;
    return raw;
  })();

  return (
    <div dir={dir} lang={contentLocale} className="space-y-4">
      {publishedDate && (
        <div className="inline-flex items-center gap-1.5 text-[11px] font-mono text-[var(--foreground-muted)]">
          <Calendar size={12} className="text-[var(--primary)] shrink-0" />
          <span>
            {isUiFa ? 'تاریخ چاپ:' : isUiFr ? 'Date de publication :' : 'Published:'}
          </span>
          <span dir="ltr">{publishedDate}</span>
        </div>
      )}

      {epigraph && (
        <blockquote className="rounded-2xl bg-[var(--surface-sunken)] border border-[var(--border-subtle)] border-s-[3px] border-s-[var(--accent-gold)] px-5 py-4 font-serif text-sm sm:text-[0.95rem] italic text-[var(--foreground-muted)] leading-loose whitespace-pre-line">
          {epigraph}
        </blockquote>
      )}

      {summary && (
        <p className="rounded-xl bg-[var(--surface-sunken)]/70 border border-[var(--border-subtle)] px-4 py-3 text-xs sm:text-sm text-[var(--foreground-muted)] leading-relaxed whitespace-pre-line">
          {summary}
        </p>
      )}

      {/* Stanza Cards (Authentic mk-strophe visual rhythm matching makaremi.com/poems-persan/) */}
      <div className="space-y-4">
        {resolvedStanzas.map((stanzaLines, sIdx) => (
          <div
            key={`stanza-${sIdx}`}
            data-poem-stanza={sIdx + 1}
            className={`archival-paper-weave rounded-2xl border px-5 sm:px-7 py-5 transition-colors ${
              focusMode
                ? 'bg-[var(--surface-passepartout)] border-[var(--border-artifact)] shadow-[var(--shadow-sm)]'
                : 'bg-[var(--surface-artifact)] border-[var(--border-subtle)] hover:border-[var(--border-medium)]'
            }`}
          >
            <div className="space-y-2 text-start font-serif text-[1.02rem] sm:text-[1.12rem] text-[var(--foreground)] leading-[2.15]">
              {stanzaLines.map((line, lIdx) => (
                <p key={`s${sIdx}-l${lIdx}`} className="m-0 break-words">
                  {line}
                </p>
              ))}
            </div>
          </div>
        ))}
      </div>

      {/* Dedicated Author Signature Plaque (`mk-sign-poem`, bottom-end aligned like WordPress) */}
      {signature && (
        <div className="flex justify-end pt-1">
          <div
            data-poem-signature="true"
            className="inline-flex items-center gap-2 rounded-xl bg-[var(--surface-sunken)] border border-[var(--border-medium)] border-s-[3px] border-s-[var(--primary)] px-4 py-2.5 text-xs sm:text-sm font-serif font-semibold text-[var(--foreground)] shadow-[var(--shadow-sm)]"
          >
            <Feather size={13} className="text-[var(--primary)] shrink-0" />
            <span>{signature}</span>
          </div>
        </div>
      )}

      {cleanCommentary && (
        <div className="border-t border-[var(--border-subtle)] pt-4 text-xs text-[var(--foreground-muted)] leading-relaxed whitespace-pre-line">
          <span className="font-bold text-[var(--foreground)] block mb-1">
            {isUiFa
              ? 'یادداشت مؤلف بر این سروده:'
              : isUiFr
                ? 'Note de l’auteur :'
                : 'Author’s Note:'}
          </span>
          {cleanCommentary}
        </div>
      )}
    </div>
  );
}
