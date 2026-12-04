'use client';

import React, { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { BookOpen, X } from 'lucide-react';
import type { LacanianGlossaryTerm, Locale } from '@makaremi/shared';

interface InteractiveGlossaryTermProps {
  matchedText: string;
  term: LacanianGlossaryTerm;
  locale: Locale;
}

export function InteractiveGlossaryTerm({
  matchedText,
  term,
  locale,
}: InteractiveGlossaryTermProps) {
  const [open, setOpen] = useState(false);
  const wrapperRef = useRef<HTMLSpanElement>(null);

  useEffect(() => {
    if (!open) return;
    const handleOutside = (e: MouseEvent | TouchEvent) => {
      if (wrapperRef.current && !wrapperRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    document.addEventListener('mousedown', handleOutside);
    document.addEventListener('touchstart', handleOutside);
    document.addEventListener('keydown', handleKey);
    return () => {
      document.removeEventListener('mousedown', handleOutside);
      document.removeEventListener('touchstart', handleOutside);
      document.removeEventListener('keydown', handleKey);
    };
  }, [open]);

  const isFa = locale === 'fa';
  const isFr = locale === 'fr';
  const definition =
    locale === 'fr'
      ? term.conceptual_definition_fr ||
        `Concept clinique contrôlé (${term.term_fr} / ${term.term_en}) — ${term.conceptual_definition_fa}`
      : locale === 'en'
        ? term.conceptual_definition_en ||
          `Controlled Lacanian concept (${term.term_en} / ${term.term_fr}) — ${term.conceptual_definition_fa}`
        : term.conceptual_definition_fa;

  return (
    <span ref={wrapperRef} className="relative inline-block">
      <button
        type="button"
        aria-expanded={open}
        onClick={() => setOpen((v) => !v)}
        className="inline cursor-pointer border-b-2 border-dotted border-[var(--color-psychoanalysis)] text-[var(--color-psychoanalysis)] font-medium hover:bg-[var(--color-psychoanalysis)]/10 focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--primary)] rounded-xs px-0.5 transition-colors"
        title={`${term.term_fa} | ${term.term_fr} (${term.term_en})`}
      >
        {matchedText}
      </button>

      {open && (
        <span
          role="dialog"
          aria-label={`${term.term_fa} — ${term.term_fr}`}
          className="fixed inset-x-4 bottom-4 sm:absolute sm:inset-auto sm:bottom-full sm:start-1/2 sm:-translate-x-1/2 z-50 sm:mb-2 sm:w-80 rounded-2xl bg-[var(--surface-card)] p-4 text-xs shadow-2xl border border-[var(--border-medium)] text-[var(--foreground)] space-y-2.5 not-italic font-sans"
        >
          <span className="flex items-start justify-between gap-2 border-b border-[var(--border-subtle)] pb-2">
            <span className="block space-y-0.5">
              <span className="block font-extrabold text-sm text-[var(--color-psychoanalysis)]">
                {isFa ? term.term_fa : isFr ? term.term_fr : term.term_en}
              </span>
              <span className="block text-[11px] text-[var(--foreground-muted)] font-mono">
                {term.term_fa} • {term.term_fr} • {term.term_en}
              </span>
            </span>
            <button
              type="button"
              onClick={() => setOpen(false)}
              aria-label={isFa ? 'بستن توضیح واژه' : isFr ? 'Fermer' : 'Close'}
              className="p-1 rounded-lg hover:bg-[var(--surface-sunken)] text-[var(--foreground-muted)] hover:text-[var(--foreground)]"
            >
              <X size={14} />
            </button>
          </span>

          <span className="block text-xs leading-relaxed text-[var(--foreground)]">
            {definition}
          </span>

          <span className="flex items-center justify-between pt-1 border-t border-[var(--border-subtle)]">
            <span className="text-[10px] text-[var(--foreground-muted)]">
              {isFa
                ? 'واژه‌نامه قفل‌شده روان‌کاوی'
                : isFr
                  ? 'Glossaire lacanien contrôlé'
                  : 'Controlled Lacanian Glossary'}
            </span>
            <Link
              href={`/${locale}/glossary`}
              className="inline-flex items-center gap-1 text-[11px] font-bold text-[var(--primary)] hover:underline"
            >
              <BookOpen size={12} />
              <span>{isFa ? 'مشاهده واژه‌نامه' : isFr ? 'Voir le glossaire' : 'Open Glossary'}</span>
            </Link>
          </span>
        </span>
      )}
    </span>
  );
}
