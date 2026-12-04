'use client';

import React, { useState } from 'react';
import { Copy, Check, BookMarked } from 'lucide-react';
import type { Book, BookTranslation, Locale } from '@makaremi/shared';

interface BookMetadataCardProps {
  book: Book;
  translation?: BookTranslation;
  locale: Locale;
}

export function BookMetadataCard({ book, translation, locale }: BookMetadataCardProps) {
  const [copiedFormat, setCopiedFormat] = useState<string | null>(null);

  const title = translation?.title || book.slug;
  const publisher = translation?.publisher_name || 'Alian';
  const city = translation?.publication_city || (locale === 'fa' ? 'تهران / پاریس' : 'Paris');
  const year = book.publication_year;
  const isbn = book.isbn_13 || 'N/A';

  const authorApa =
    book.editorial_role === 'related_family_heritage'
      ? 'Makaremi, C.'
      : book.editorial_role === 'series_director' && book.original_author_name
        ? `${book.original_author_name} (Dir. H. Makaremi)`
        : book.slug === 'lacan-seminar-3-psychoses' || book.editorial_role === 'translator'
          ? 'Lacan, J. (Trans. H. Makaremi)'
          : 'Makaremi, H.';

  const authorFull =
    book.editorial_role === 'related_family_heritage'
      ? book.original_author_name || 'Chowra Makaremi'
      : book.editorial_role === 'series_director' && book.original_author_name
        ? `${book.original_author_name} (Scientific Dir. Hassan Makaremi)`
        : book.slug === 'lacan-seminar-3-psychoses' || book.editorial_role === 'translator'
          ? 'Jacques Lacan (Trans. Hassan Makaremi)'
          : 'Hassan Makaremi';

  const citations: Record<string, string> = {
    APA: `${authorApa} (${year}). ${title}. ${city}: ${publisher}.`,
    MLA: `${authorFull}. ${title}. ${publisher}, ${year}.`,
    Chicago: `${authorFull}. ${title}. ${city}: ${publisher}, ${year}.`,
    BibTeX: `@book{makaremi${year}${book.slug.replace(/[^a-zA-Z0-9]/g, '')},
  author    = {${authorFull}},
  title     = {${title}},
  year      = {${year}},
  publisher = {${publisher}},
  address   = {${city}},
  isbn      = {${isbn}}
}`,
  };

  const copyCitation = (format: string) => {
    navigator.clipboard.writeText(citations[format]);
    setCopiedFormat(format);
    setTimeout(() => setCopiedFormat(null), 2500);
  };

  const isFa = locale === 'fa';
  const isFr = locale === 'fr';
  const tx = (fa: string, fr: string, en: string) => (isFa ? fa : isFr ? fr : en);

  return (
    <div className="rounded-2xl bg-[var(--surface-card)] border border-[var(--border-subtle)] p-6 space-y-6">
      <div className="flex items-center gap-2 border-b border-[var(--border-subtle)] pb-4">
        <BookMarked className="text-[var(--primary)]" size={20} />
        <h3 className="text-base font-bold text-[var(--foreground)]">
          {tx('شناسنامه کتابشناختی و ارجاع علمی', 'Fiche bibliographique & Citations', 'Bibliographic Passport & Citations')}
        </h3>
      </div>

      {/* Bibliographic table */}
      <dl className="grid grid-cols-2 gap-4 text-xs">
        <div>
          <dt className="text-[var(--foreground-muted)]">{tx('شابک (ISBN-13)', 'ISBN-13', 'ISBN-13')}</dt>
          <dd className="font-mono font-bold text-[var(--foreground)] mt-0.5">{isbn}</dd>
        </div>
        <div>
          <dt className="text-[var(--foreground-muted)]">{tx('ناشر', 'Éditeur', 'Publisher')}</dt>
          <dd className="font-bold text-[var(--foreground)] mt-0.5">{publisher}</dd>
        </div>
        <div>
          <dt className="text-[var(--foreground-muted)]">{tx('سال انتشار', 'Année de publication', 'Publication Year')}</dt>
          <dd className="font-bold text-[var(--foreground)] mt-0.5">{year}</dd>
        </div>
        <div>
          <dt className="text-[var(--foreground-muted)]">{tx('تعداد صفحات', 'Nombre de pages', 'Pages')}</dt>
          <dd className="font-bold text-[var(--foreground)] mt-0.5">{book.page_count || '—'}</dd>
        </div>
      </dl>

      {book.editions && book.editions.length > 1 && (
        <div className="border-t border-[var(--border-subtle)] pt-4 space-y-2">
          <span className="text-[11px] font-bold text-[var(--foreground-muted)] block">
            {tx('چاپ‌ها و ناشران ثبت‌شده این اثر:', 'Éditions répertoriées :', 'Registered Editions & Publishers:')}
          </span>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-xs">
            {book.editions.map((ed) => (
              <div
                key={ed.id}
                className="p-2.5 rounded-xl bg-[var(--surface-sunken)] border border-[var(--border-subtle)] space-y-0.5"
              >
                <p className="font-bold text-[var(--foreground)]">{ed.label[locale]}</p>
                <p className="text-[11px] text-[var(--foreground-muted)]">
                  {ed.publisher_name} {ed.publication_year ? `• ${ed.publication_year}` : ''}{' '}
                  {ed.isbn_13 ? `• ISBN: ${ed.isbn_13}` : ''}
                </p>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Academic Citation Formats */}
      <div className="border-t border-[var(--border-subtle)] pt-4 space-y-2">
        <span className="text-[11px] font-bold text-[var(--foreground-muted)] block">
          {tx('کپی ارجاع استاندارد در مقالات علمی:', 'Copier la référence bibliographique :', 'Copy Academic Citation Format:')}
        </span>
        <div className="flex flex-wrap gap-2">
          {Object.keys(citations).map((format) => (
            <button
              key={format}
              type="button"
              onClick={() => copyCitation(format)}
              className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-mono bg-[var(--surface-sunken)] hover:bg-[var(--surface-overlay)] border border-[var(--border-subtle)] text-[var(--foreground)] transition-colors cursor-pointer"
            >
              {copiedFormat === format ? (
                <>
                  <Check size={12} className="text-emerald-500" />
                  <span className="text-emerald-500 font-bold">
                    {tx(`${format} کپی شد`, `${format} copié`, `${format} copied`)}
                  </span>
                </>
              ) : (
                <>
                  <Copy size={12} className="text-[var(--foreground-muted)]" />
                  <span>{format}</span>
                </>
              )}
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}
