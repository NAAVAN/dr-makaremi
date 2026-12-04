'use client';

import React, { useMemo, useState } from 'react';
import { BookMarked, Check, Copy, Download } from 'lucide-react';
import type { Locale } from '@makaremi/shared';
import { DestinationLinkButton } from '@/components/common/DestinationLinkButton';

type CitationStyleKey = 'fa_academic' | 'cairn_fr' | 'apa7' | 'chicago' | 'bibtex';

interface AcademicCitationBoxProps {
  slug: string;
  title: string;
  subtitle?: string | null;
  year: string;
  publishedIso: string;
  publicationVenue?: string | null;
  canonicalPath: string;
  pdfUrl?: string | null;
  locale: Locale;
}

export function AcademicCitationBox({
  slug,
  title,
  subtitle,
  year,
  publishedIso,
  publicationVenue,
  canonicalPath,
  pdfUrl,
  locale,
}: AcademicCitationBoxProps) {
  const isFa = locale === 'fa';
  const isFr = locale === 'fr';
  const defaultTab: CitationStyleKey = isFa ? 'fa_academic' : isFr ? 'cairn_fr' : 'apa7';
  const [style, setStyle] = useState<CitationStyleKey>(defaultTab);
  const [copied, setCopied] = useState(false);

  const fullTitle = subtitle ? `${title}: ${subtitle}` : title;
  const canonicalUrl = `https://makaremi.com${canonicalPath}`;
  const venueFa = publicationVenue || 'آرشیو دیجیتال رسمی دکتر حسن مکارمی';
  const venueFr = publicationVenue || 'Archives numériques officielles du Dr Hassan Makaremi';
  const venueEn = publicationVenue || 'Dr. Hassan Makaremi Official Digital Archive';
  const safeKey = slug.replace(/[^a-zA-Z0-9]+/g, '_').slice(0, 32) || 'essay';

  const formats = useMemo(() => {
    const bibtex = `@article{makaremi_${year}_${safeKey},
  author = {Makaremi, Hassan},
  title = {{${fullTitle.replace(/[{}]/g, '')}}},
  journal = {${venueEn.replace(/[{}]/g, '')}},
  year = {${year}},
  url = {${canonicalUrl}}${pdfUrl ? `,\n  note = {PDF: https://makaremi.com${pdfUrl.startsWith('/') ? pdfUrl : `/${pdfUrl}`}}` : ''}
}`;

    const ris = [
      'TY  - JOUR',
      'AU  - Makaremi, Hassan',
      `TI  - ${fullTitle}`,
      `T2  - ${venueEn}`,
      `PY  - ${year}`,
      `DA  - ${publishedIso.slice(0, 10).replace(/-/g, '/')}`,
      `UR  - ${canonicalUrl}`,
      ...(pdfUrl
        ? [`L1  - ${pdfUrl.startsWith('http') ? pdfUrl : `https://makaremi.com${pdfUrl}`}`]
        : []),
      `LA  - ${locale}`,
      'ER  - ',
    ].join('\r\n');

    return {
      fa_academic: `مکارمی، حسن (${year}). «${fullTitle}». ${venueFa}. بازیابی‌شده از: ${canonicalUrl}`,
      cairn_fr: `MAKAREMI, Hassan, ${year}. « ${fullTitle} », ${venueFr} [en ligne]. Disponible sur : <${canonicalUrl}>`,
      apa7: `Makaremi, H. (${year}). ${fullTitle}. ${venueEn}. ${canonicalUrl}`,
      chicago: `Makaremi, Hassan. "${fullTitle}." ${venueEn}, ${year}. ${canonicalUrl}.`,
      bibtex,
      ris,
    };
  }, [canonicalUrl, fullTitle, locale, pdfUrl, publishedIso, safeKey, venueEn, venueFa, venueFr, year]);

  // OpenURL COinS (Z39.88) metadata span for 1-click Zotero / Mendeley browser capture
  const coinsTitle = useMemo(() => {
    const params = new URLSearchParams({
      ctx_ver: 'Z39.88-2004',
      rft_val_fmt: 'info:ofi/fmt:kev:mtx:journal',
      'rft.genre': 'article',
      'rft.atitle': fullTitle,
      'rft.jtitle': venueEn,
      'rft.aulast': 'Makaremi',
      'rft.aufirst': 'Hassan',
      'rft.date': publishedIso.slice(0, 10),
      'rft.language': locale,
      rft_id: canonicalUrl,
    });
    return params.toString();
  }, [canonicalUrl, fullTitle, locale, publishedIso, venueEn]);

  const activeText = formats[style];

  const handleCopy = () => {
    navigator.clipboard?.writeText(activeText);
    setCopied(true);
    setTimeout(() => setCopied(false), 1800);
  };

  const downloadFile = (content: string, ext: 'bib' | 'ris', mime: string) => {
    const blob = new Blob([content], { type: mime });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `makaremi-${year}-${slug.slice(0, 36)}.${ext}`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <footer className="mt-12 pt-6 border-t border-[var(--border-subtle)] rounded-2xl bg-[var(--surface-sunken)] p-5 sm:p-6 text-xs text-[var(--foreground-muted)] space-y-4">
      {/* Zotero / OpenURL COinS */}
      <span className="Z3988 hidden" title={coinsTitle} />

      <div className="flex flex-wrap items-center justify-between gap-3">
        <span className="font-extrabold text-sm text-[var(--foreground)] flex items-center gap-2">
          <BookMarked size={16} className="text-[var(--primary)]" />
          <span>
            {isFa
              ? 'استناد علمی یک‌کلیکی (Citation & Zotero)'
              : isFr
                ? 'Citation académique (Cairn, APA, BibTeX, Zotero)'
                : 'Academic Citation (APA 7, Cairn, BibTeX, Zotero)'}
          </span>
        </span>

        <div className="no-print flex flex-wrap items-center gap-1">
          {(
            [
              { id: 'fa_academic', label: 'فارسی علمی' },
              { id: 'cairn_fr', label: 'Cairn / FR' },
              { id: 'apa7', label: 'APA 7' },
              { id: 'chicago', label: 'Chicago' },
              { id: 'bibtex', label: 'BibTeX' },
            ] as const
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setStyle(tab.id)}
              className={`px-2.5 py-1 rounded-lg text-[11px] font-bold border transition-colors cursor-pointer ${
                style === tab.id
                  ? 'bg-[var(--primary)] text-[var(--primary-foreground)] border-[var(--primary)]'
                  : 'bg-[var(--surface-card)] text-[var(--foreground)] border-[var(--border-subtle)] hover:border-[var(--primary)]'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </div>

      <pre
        dir={style === 'fa_academic' ? 'rtl' : 'ltr'}
        className="whitespace-pre-wrap break-words font-mono text-[11px] leading-relaxed select-all bg-[var(--surface-card)] p-3.5 rounded-xl border border-[var(--border-subtle)] text-[var(--foreground)]"
      >
        {activeText}
      </pre>

      <div className="no-print flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={handleCopy}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl font-bold bg-[var(--primary)] text-[var(--primary-foreground)] cursor-pointer"
          >
            {copied ? <Check size={13} /> : <Copy size={13} />}
            <span>
              {copied
                ? isFa
                  ? 'کپی شد'
                  : isFr
                    ? 'Copié'
                    : 'Copied'
                : isFa
                  ? 'کپی متن استناد'
                  : isFr
                    ? 'Copier la référence'
                    : 'Copy Citation'}
            </span>
          </button>

          <button
            type="button"
            onClick={() => downloadFile(formats.bibtex, 'bib', 'application/x-bibtex;charset=utf-8')}
            className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl font-mono font-bold bg-[var(--surface-card)] border border-[var(--border-subtle)] text-[var(--foreground)] hover:border-[var(--primary)] cursor-pointer"
          >
            <Download size={12} />
            <span>BibTeX (.bib)</span>
          </button>

          <button
            type="button"
            onClick={() => downloadFile(formats.ris, 'ris', 'application/x-research-info-systems;charset=utf-8')}
            className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl font-mono font-bold bg-[var(--surface-card)] border border-[var(--border-subtle)] text-[var(--foreground)] hover:border-[var(--primary)] cursor-pointer"
          >
            <Download size={12} />
            <span>Zotero / RIS (.ris)</span>
          </button>
        </div>

        <DestinationLinkButton
          href={canonicalPath}
          label={isFa ? 'پیوند پایدار مقاله' : isFr ? 'Permalien' : 'Permalink'}
          locale={locale}
          compact
        />
      </div>
    </footer>
  );
}
