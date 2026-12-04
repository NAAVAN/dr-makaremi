'use client';

import React, { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import {
  BookOpen,
  Check,
  Copy,
  Download,
  Eye,
  ListTree,
  MessageSquareQuote,
  Moon,
  Printer,
  Sparkles,
  Sun,
} from 'lucide-react';
import type { ContentPillar, Locale } from '@makaremi/shared';
import type { ExtractedMarkdownHeading } from '@/lib/markdown';

export function ArticleReadingProgressAndComfort({
  locale,
}: {
  locale: Locale;
}) {
  const isFa = locale === 'fa';
  const isFr = locale === 'fr';
  const [progress, setProgress] = useState(0);
  const [fontScale, setFontScale] = useState<'normal' | 'lg' | 'xl'>('normal');
  const [surfaceTone, setSurfaceTone] = useState<'default' | 'sepia' | 'night'>('default');

  useEffect(() => {
    const updateScroll = () => {
      const el = document.getElementById('makaremi-article-root');
      if (!el) return;
      const rect = el.getBoundingClientRect();
      const total = Math.max(1, el.offsetHeight - window.innerHeight * 0.6);
      const scrolled = Math.min(Math.max(0, -rect.top), total);
      setProgress(Math.round((scrolled / total) * 100));
    };
    window.addEventListener('scroll', updateScroll, { passive: true });
    updateScroll();
    return () => window.removeEventListener('scroll', updateScroll);
  }, []);

  useEffect(() => {
    const el = document.getElementById('makaremi-article-root');
    if (!el) return;
    el.setAttribute('data-font-scale', fontScale);
    el.setAttribute('data-surface-tone', surfaceTone);
  }, [fontScale, surfaceTone]);

  return (
    <>
      {/* Subtle Top Reading Progress Bar */}
      <div
        aria-hidden="true"
        className="no-print fixed top-0 inset-x-0 h-1 z-40 bg-transparent pointer-events-none"
      >
        <div
          className="h-full bg-[var(--primary)] transition-[width] duration-150 ease-out"
          style={{ width: `${progress}%` }}
        />
      </div>

      {/* Reader Comfort Controls Bar */}
      <div
        data-reader-toolbar="true"
        role="toolbar"
        aria-label={
          isFa
            ? 'تنظیمات راحتی مطالعه و چاپ'
            : isFr
              ? 'Confort de lecture et impression'
              : 'Reading comfort & print controls'
        }
        className="no-print flex flex-wrap items-center justify-between gap-2 rounded-2xl bg-[var(--surface-sunken)] border border-[var(--border-subtle)] px-3.5 py-2 text-xs"
      >
        <div className="flex items-center gap-1.5">
          <span className="text-[var(--foreground-muted)] font-semibold">
            {isFa ? 'اندازه قلم:' : isFr ? 'Taille :' : 'Text size:'}
          </span>
          {(
            [
              { id: 'normal', label: 'A' },
              { id: 'lg', label: 'A+' },
              { id: 'xl', label: 'A++' },
            ] as const
          ).map((opt) => (
            <button
              key={opt.id}
              type="button"
              onClick={() => setFontScale(opt.id)}
              className={`px-2.5 py-1 rounded-lg font-mono font-bold border transition-colors cursor-pointer ${
                fontScale === opt.id
                  ? 'bg-[var(--primary)] text-[var(--primary-foreground)] border-[var(--primary)]'
                  : 'bg-[var(--surface-card)] text-[var(--foreground)] border-[var(--border-subtle)]'
              }`}
            >
              {opt.label}
            </button>
          ))}
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={() => setSurfaceTone('default')}
            className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg font-semibold border cursor-pointer ${
              surfaceTone === 'default'
                ? 'bg-[var(--primary)] text-[var(--primary-foreground)] border-[var(--primary)]'
                : 'bg-[var(--surface-card)] text-[var(--foreground)] border-[var(--border-subtle)]'
            }`}
          >
            <Sun size={12} />
            <span>{isFa ? 'پیش‌فرض' : isFr ? 'Standard' : 'Default'}</span>
          </button>
          <button
            type="button"
            onClick={() => setSurfaceTone('sepia')}
            className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg font-semibold border cursor-pointer ${
              surfaceTone === 'sepia'
                ? 'bg-amber-700 text-white border-amber-700'
                : 'bg-[#f8f2e4] text-[#3a2e21] border-[#dfd0b2]'
            }`}
          >
            <BookOpen size={12} />
            <span>{isFa ? 'کاغذی گرم' : isFr ? 'Papier sépia' : 'Warm Paper'}</span>
          </button>
          <button
            type="button"
            onClick={() => setSurfaceTone('night')}
            className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg font-semibold border cursor-pointer ${
              surfaceTone === 'night'
                ? 'bg-slate-800 text-white border-slate-700'
                : 'bg-[var(--surface-card)] text-[var(--foreground)] border-[var(--border-subtle)]'
            }`}
          >
            <Moon size={12} />
            <span>{isFa ? 'شب' : isFr ? 'Nuit' : 'Night'}</span>
          </button>

          <button
            type="button"
            onClick={() => window.print()}
            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg font-semibold bg-[var(--surface-card)] text-[var(--foreground)] border border-[var(--border-subtle)] hover:border-[var(--primary)] cursor-pointer"
          >
            <Printer size={12} />
            <span>{isFa ? 'چاپ علمی' : isFr ? 'Imprimer' : 'Print'}</span>
          </button>
        </div>
      </div>
    </>
  );
}

export function ArticleTableOfContents({
  headings,
  locale,
}: {
  headings: ExtractedMarkdownHeading[];
  locale: Locale;
}) {
  const [activeId, setActiveId] = useState<string>(headings[0]?.id || '');
  const [openMobile, setOpenMobile] = useState(false);

  useEffect(() => {
    if (headings.length < 2) return;
    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (entry.isIntersecting) {
            setActiveId(entry.target.id);
            break;
          }
        }
      },
      { rootMargin: '-15% 0px -70% 0px' }
    );
    for (const h of headings) {
      const node = document.getElementById(h.id);
      if (node) observer.observe(node);
    }
    return () => observer.disconnect();
  }, [headings]);

  if (headings.length < 2) return null;

  const isFa = locale === 'fa';
  const isFr = locale === 'fr';
  const label = isFa
    ? 'فهرست سرفصل‌های مقاله'
    : isFr
      ? 'Sommaire de l’article'
      : 'Table of Contents';

  return (
    <nav
      aria-label={label}
      className="no-print rounded-2xl bg-[var(--surface-sunken)] border border-[var(--border-subtle)] p-4 space-y-2.5"
    >
      <button
        type="button"
        onClick={() => setOpenMobile((v) => !v)}
        className="w-full flex items-center justify-between text-xs sm:text-sm font-extrabold text-[var(--foreground)] cursor-pointer"
      >
        <span className="inline-flex items-center gap-2">
          <ListTree size={16} className="text-[var(--primary)]" />
          <span>
            {label} ({headings.length})
          </span>
        </span>
        <span className="text-[11px] text-[var(--primary)] sm:hidden">
          {openMobile ? (isFa ? 'بستن' : 'Hide') : isFa ? 'نمایش' : 'Show'}
        </span>
      </button>

      <ol
        className={`${
          openMobile ? 'block' : 'hidden sm:grid'
        } sm:grid-cols-2 gap-x-6 gap-y-1.5 pt-2 border-t border-[var(--border-subtle)] text-xs`}
      >
        {headings.map((h) => {
          const isActive = activeId === h.id;
          return (
            <li
              key={h.id}
              className={h.level === 3 ? 'ps-3' : h.level === 4 ? 'ps-6' : ''}
            >
              <a
                href={`#${h.id}`}
                className={`block py-1 rounded-lg px-2 transition-colors truncate ${
                  isActive
                    ? 'bg-[var(--primary)]/12 text-[var(--primary)] font-bold'
                    : 'text-[var(--foreground-muted)] hover:text-[var(--foreground)]'
                }`}
              >
                {h.text}
              </a>
            </li>
          );
        })}
      </ol>
    </nav>
  );
}

export function InlineCollapsiblePdfViewer({
  pdfUrl,
  title,
  locale,
}: {
  pdfUrl: string;
  title: string;
  locale: Locale;
}) {
  const [expanded, setExpanded] = useState(false);
  const isFa = locale === 'fa';
  const isFr = locale === 'fr';

  return (
    <section
      aria-label={isFa ? 'نمایشگر داخلی نسخه PDF' : isFr ? 'Lecteur PDF intégré' : 'Inline PDF Reader'}
      className="no-print rounded-2xl bg-[var(--surface-sunken)] border border-[var(--border-subtle)] p-4 space-y-3"
    >
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="text-xs sm:text-sm font-bold text-[var(--foreground)] flex items-center gap-2">
          <Eye size={16} className="text-[var(--primary)]" />
          <span>
            {isFa
              ? 'سند کامل PDF این مقاله برای مطالعهٔ مستقیم یا دانلود در دسترس است'
              : isFr
                ? 'Version PDF intégrale disponible en lecture directe'
                : 'Full archival PDF document available for inline reading'}
          </span>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setExpanded((v) => !v)}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold bg-[var(--primary)] text-[var(--primary-foreground)] cursor-pointer"
          >
            <Eye size={13} />
            <span>
              {expanded
                ? isFa
                  ? 'بستن کادر PDF'
                  : isFr
                    ? 'Fermer le lecteur'
                    : 'Close PDF Viewer'
                : isFa
                  ? 'باز کردن و مطالعه PDF در همین صفحه'
                  : isFr
                    ? 'Lire le PDF sur cette page'
                    : 'Read PDF Inline'}
            </span>
          </button>

          <a
            href={pdfUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl text-xs font-bold bg-[var(--surface-card)] border border-[var(--border-subtle)] text-[var(--foreground)] hover:border-[var(--primary)]"
          >
            <Download size={13} />
            <span>{isFa ? 'تب جدید / دانلود' : isFr ? 'Télécharger' : 'Download'}</span>
          </a>
        </div>
      </div>

      {expanded && (
        <div className="rounded-xl overflow-hidden border border-[var(--border-medium)] bg-white">
          <iframe
            src={pdfUrl}
            title={title}
            className="w-full h-[640px]"
          />
        </div>
      )}
    </section>
  );
}

export function SelectionSharePopover({
  articleTitle,
  articleUrl,
  pillar,
  locale,
}: {
  articleTitle: string;
  articleUrl: string;
  pillar: ContentPillar;
  locale: Locale;
}) {
  const router = useRouter();
  const isFa = locale === 'fa';
  const isFr = locale === 'fr';
  const [selectedQuote, setSelectedQuote] = useState('');
  const [coords, setCoords] = useState<{ top: number; left: number } | null>(null);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    const checkSelection = () => {
      const sel = window.getSelection();
      if (!sel || sel.isCollapsed) {
        setCoords(null);
        return;
      }
      const txt = sel.toString().trim();
      if (txt.length < 18 || txt.length > 420) {
        setCoords(null);
        return;
      }
      const root = document.getElementById('makaremi-article-root');
      if (!root || !sel.anchorNode || !root.contains(sel.anchorNode)) {
        setCoords(null);
        return;
      }
      const range = sel.getRangeAt(0);
      const rect = range.getBoundingClientRect();
      setSelectedQuote(txt);
      setCoords({
        top: Math.max(12, rect.top + window.scrollY - 52),
        left: Math.min(
          window.innerWidth - 160,
          Math.max(160, rect.left + rect.width / 2)
        ),
      });
    };

    document.addEventListener('mouseup', checkSelection);
    document.addEventListener('keyup', checkSelection);
    return () => {
      document.removeEventListener('mouseup', checkSelection);
      document.removeEventListener('keyup', checkSelection);
    };
  }, []);

  if (!coords || !selectedQuote) return null;

  const copyFormattedQuote = () => {
    const formatted = `«${selectedQuote}»\n— دکتر حسن مکارمی، «${articleTitle}»\n${articleUrl}`;
    navigator.clipboard?.writeText(formatted);
    setCopied(true);
    setTimeout(() => setCopied(false), 1800);
  };

  const downloadSvgQuoteCard = () => {
    const accent =
      pillar === 'psychoanalysis'
        ? '#1e3a5f'
        : pillar === 'art_calligraphy'
          ? '#7c4d25'
          : pillar === 'cultural_strategy'
            ? '#1c5d4c'
            : '#6d233c';

    const safeQuote = selectedQuote
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;');
    const safeTitle = articleTitle
      .slice(0, 85)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;');

    const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="1080" height="1080" viewBox="0 0 1080 1080">
  <rect width="1080" height="1080" fill="#f7f3ea"/>
  <rect x="48" y="48" width="984" height="984" rx="28" fill="none" stroke="${accent}" stroke-width="3" opacity="0.35"/>
  <text x="540" y="150" text-anchor="middle" fill="${accent}" font-family="Vazirmatn, Georgia, serif" font-size="28" font-weight="bold">دکتر حسن مکارمی • Dr Hassan Makaremi</text>
  <foreignObject x="110" y="240" width="860" height="580">
    <div xmlns="http://www.w3.org/1999/xhtml" dir="auto" style="font-family: Vazirmatn, Georgia, serif; font-size: 36px; line-height: 1.85; color: #1b1b1b; text-align: center;">
      «${safeQuote}»
    </div>
  </foreignObject>
  <text x="540" y="900" text-anchor="middle" fill="#4a4a4a" font-family="Vazirmatn, Georgia, serif" font-size="24">${safeTitle}</text>
  <text x="540" y="965" text-anchor="middle" fill="${accent}" font-family="monospace" font-size="20">makaremi.com</text>
</svg>`;

    const blob = new Blob([svg], { type: 'image/svg+xml;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'makaremi-quote-card.svg';
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div
      data-selection-popover="true"
      style={{ top: `${coords.top}px`, left: `${coords.left}px` }}
      className="no-print fixed -translate-x-1/2 z-50 flex items-center gap-1 rounded-xl bg-[var(--surface-card)] border border-[var(--primary)] shadow-2xl px-2 py-1.5 text-xs"
    >
      <button
        type="button"
        onClick={copyFormattedQuote}
        className="inline-flex items-center gap-1 px-2 py-1 rounded-lg hover:bg-[var(--surface-sunken)] font-bold text-[var(--foreground)] cursor-pointer"
      >
        {copied ? <Check size={13} className="text-emerald-600" /> : <Copy size={13} />}
        <span>{isFa ? 'کپی نقل‌قول' : isFr ? 'Copier' : 'Copy Quote'}</span>
      </button>

      <button
        type="button"
        onClick={downloadSvgQuoteCard}
        className="inline-flex items-center gap-1 px-2 py-1 rounded-lg hover:bg-[var(--surface-sunken)] font-bold text-[var(--primary)] cursor-pointer"
      >
        <MessageSquareQuote size={13} />
        <span>{isFa ? 'کارت گرافیکی' : isFr ? 'Carte citation' : 'Quote Card'}</span>
      </button>

      <button
        type="button"
        onClick={() =>
          router.push(
            `/${locale}/assistant?q=${encodeURIComponent(`تبیین این فراز از مقاله «${articleTitle}»: «${selectedQuote}»`)}`
          )
        }
        className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-[var(--primary)]/10 text-[var(--primary)] font-bold hover:bg-[var(--primary)]/20 cursor-pointer"
      >
        <Sparkles size={13} />
        <span>{isFa ? 'پرسش از دستیار' : isFr ? 'Assistant IA' : 'Ask AI'}</span>
      </button>
    </div>
  );
}
