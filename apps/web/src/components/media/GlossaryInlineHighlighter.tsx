'use client';

import React, { useMemo } from 'react';
import type { ContentPillar, Locale } from '@makaremi/shared';

export interface GlossaryLiteItem {
  id: string;
  termFa: string;
  termFr: string;
  termEn: string;
  defFa: string;
  defFr?: string;
  defEn?: string;
  pillar: ContentPillar;
  aliases?: string[];
}

interface CompiledGlossaryMatcher {
  regex: RegExp;
  lookup: Map<string, GlossaryLiteItem>;
}

function escapeRegExp(str: string): string {
  return str.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

const EXCLUDED_GENERIC_FORMS = new Set([
  'دکتر حسن مکارمی',
  'حسن مکارمی',
  'hassan makaremi',
  'dr hassan makaremi',
  'ایران',
  'iran',
  'فرهنگ',
  'هنر',
]);

export function useCompiledGlossaryMatcher(
  terms: GlossaryLiteItem[] | undefined,
  enabled: boolean
): CompiledGlossaryMatcher | null {
  return useMemo(() => {
    if (!enabled || !terms || terms.length === 0) return null;
    const lookup = new Map<string, GlossaryLiteItem>();
    const patterns: string[] = [];

    for (const item of terms) {
      const candidates = [item.termFa, item.termFr, item.termEn, ...(item.aliases || [])];
      for (const raw of candidates) {
        const cleaned = (raw || '').trim();
        if (cleaned.length < 4) continue;
        const lower = cleaned.toLowerCase();
        if (EXCLUDED_GENERIC_FORMS.has(lower)) continue;
        if (!lookup.has(lower)) {
          lookup.set(lower, item);
          patterns.push(cleaned);
        }
      }
    }

    if (patterns.length === 0) return null;
    // Longest phrases first so multi-word concepts match atomically
    patterns.sort((a, b) => b.length - a.length);
    const alternation = patterns.map(escapeRegExp).join('|');
    try {
      const regex = new RegExp(`(${alternation})`, 'gi');
      return { regex, lookup };
    } catch {
      return null;
    }
  }, [enabled, terms]);
}

export function GlossaryAnnotatedText({
  text,
  matcher,
  onSelectTerm,
}: {
  text: string;
  matcher: CompiledGlossaryMatcher | null;
  onSelectTerm?: (term: GlossaryLiteItem, anchorRect: DOMRect) => void;
}) {
  if (!matcher || !onSelectTerm || !text) {
    return <>{text}</>;
  }

  const parts = text.split(matcher.regex);
  if (parts.length <= 1) {
    return <>{text}</>;
  }

  // Show at most 1 annotation per distinct term inside a single sentence so reading stays serene
  const seenInSentence = new Set<string>();

  return (
    <>
      {parts.map((part, idx) => {
        if (!part) return null;
        const hit = matcher.lookup.get(part.toLowerCase());
        if (!hit || seenInSentence.has(hit.id)) {
          return <React.Fragment key={idx}>{part}</React.Fragment>;
        }
        seenInSentence.add(hit.id);
        return (
          <span
            key={idx}
            role="button"
            tabIndex={0}
            data-glossary-term={hit.id}
            onClick={(e) => {
              e.stopPropagation();
              onSelectTerm(hit, e.currentTarget.getBoundingClientRect());
            }}
            onKeyDown={(e) => {
              if (e.key === 'Enter' || e.key === ' ') {
                e.preventDefault();
                e.stopPropagation();
                onSelectTerm(hit, e.currentTarget.getBoundingClientRect());
              }
            }}
            className="underline decoration-dotted decoration-[var(--accent-gold)] decoration-[1.5px] underline-offset-4 hover:text-[var(--primary)] cursor-help"
          >
            {part}
          </span>
        );
      })}
    </>
  );
}

export function GlossaryPopoverCard({
  term,
  locale,
  anchorRect,
  onClose,
}: {
  term: GlossaryLiteItem;
  locale: Locale;
  anchorRect: DOMRect;
  onClose: () => void;
}) {
  const isFa = locale === 'fa';
  const isFr = locale === 'fr';
  const primaryTitle = isFa ? term.termFa : isFr ? term.termFr : term.termEn;
  const definition = isFa
    ? term.defFa
    : isFr
      ? term.defFr || term.defFa
      : term.defEn || term.defFa;

  const top = Math.min(window.innerHeight - 220, Math.max(16, anchorRect.bottom + 8));
  const left = Math.min(
    window.innerWidth - 176,
    Math.max(176, anchorRect.left + anchorRect.width / 2)
  );

  return (
    <div
      role="dialog"
      aria-label={primaryTitle}
      style={{ top: `${top}px`, left: `${left}px` }}
      className="no-print fixed -translate-x-1/2 z-50 w-[320px] max-w-[92vw] rounded-2xl bg-[var(--surface-card)] border border-[var(--border-medium)] shadow-[var(--shadow-artifact)] p-4 space-y-2.5 text-xs animate-in fade-in zoom-in-95 duration-150"
    >
      <div className="flex items-start justify-between gap-2 border-b border-[var(--border-subtle)] pb-2">
        <div>
          <span className="text-[10px] font-mono uppercase font-bold text-[var(--accent-gold)]">
            {isFa ? 'واژه‌نامهٔ مفهومی قفل‌شده' : isFr ? 'Glossaire conceptuel' : 'Locked Conceptual Glossary'}
          </span>
          <h3 className="text-sm font-black text-[var(--foreground)] mt-0.5">{primaryTitle}</h3>
        </div>
        <button
          type="button"
          onClick={onClose}
          className="px-2 py-0.5 rounded-md bg-[var(--surface-sunken)] text-[var(--foreground-muted)] hover:text-[var(--foreground)] font-bold cursor-pointer"
        >
          ✕
        </button>
      </div>

      <p className="text-xs text-[var(--foreground)] leading-relaxed line-clamp-4">
        {definition}
      </p>

      <div className="flex flex-wrap items-center gap-1.5 pt-1 text-[10px] font-mono text-[var(--foreground-muted)]">
        <span className="px-2 py-0.5 rounded bg-[var(--surface-sunken)]">{term.termFa}</span>
        <span dir="ltr" className="px-2 py-0.5 rounded bg-[var(--surface-sunken)]">{term.termFr}</span>
        <span dir="ltr" className="px-2 py-0.5 rounded bg-[var(--surface-sunken)]">{term.termEn}</span>
      </div>

      <div className="pt-1 flex justify-end">
        <a
          href={`/${locale}/glossary#${encodeURIComponent(term.id)}`}
          className="text-[11px] font-bold text-[var(--primary)] hover:underline"
        >
          {isFa ? 'مشاهده در واژه‌نامهٔ کامل ←' : isFr ? 'Voir dans le glossaire →' : 'Open in Full Glossary →'}
        </a>
      </div>
    </div>
  );
}
