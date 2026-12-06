'use client';

import React, { Suspense, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { BookOpen, Sparkles, Sliders, Eye, Search, Layers, Landmark } from 'lucide-react';
import { getBookStudioProfile, BOOK_GENRE_LABELS, type BookGenreKey } from '@/lib/legacy-heritage';
import { getBookPhysicalSpec } from '@/lib/books/book-spine-specs';
import { Book3DShowcase } from './Book3DShowcase';
import { BookSampleReader } from './BookSampleReader';
import type { Book, Locale } from '@makaremi/shared';
import { getLanguageDir, resolveWorkTranslation } from '@/lib/work-language';
import { WorkLanguageBar } from '@/components/i18n/WorkLanguageBar';

interface BooksInteractiveCatalogProps {
  books: Book[];
  locale: Locale;
}

const GENRE_FILTER_KEYS: Array<'all' | BookGenreKey> = [
  'all',
  'psychoanalysis',
  'hafez',
  'strategy',
  'culture',
  'art',
  'poetry',
  'novel',
  'memoir',
];

const CURATED_PEDESTAL_SLUGS = [
  'lacan-seminar-3-psychoses',
  'empathies-of-a-psychoanalyst',
  'ketab-daftar-khaterat',
  'le-cahier-d-aziz-chowra-makaremi',
  'piano-with-four-hands',
  'iran-way-out-of-deadlock',
  'hafez-par-hafez',
  'regards-croises-calligraphie',
  'lacan-foundational-lectures-1',
  'listening-differently-to-hafez',
];

function resolveGenreFromParams(genreParam: string | null, pillarParam: string | null): 'all' | BookGenreKey {
  const valid = new Set<string>(GENRE_FILTER_KEYS);
  if (genreParam && valid.has(genreParam.toLowerCase())) {
    return genreParam.toLowerCase() as 'all' | BookGenreKey;
  }
  if (pillarParam) {
    const p = pillarParam.toLowerCase();
    if (p === 'psychoanalysis' || p === 'psychanalyse') return 'psychoanalysis';
    if (p === 'art' || p === 'art_calligraphy') return 'art';
    if (p === 'strategy' || p === 'cultural_strategy') return 'strategy';
    if (p === 'human-rights' || p === 'human_rights_dadkhahi') return 'memoir';
  }
  return 'all';
}

function BooksUrlSync({
  books,
  onSync,
}: {
  books: Book[];
  onSync: (genre: 'all' | BookGenreKey, spotlight?: string) => void;
}) {
  const searchParams = useSearchParams();
  useEffect(() => {
    const resolved = resolveGenreFromParams(searchParams.get('genre'), searchParams.get('pillar'));
    let firstSlug: string | undefined;
    if (resolved !== 'all') {
      const firstMatch = books.find((b) => {
        const prof = getBookStudioProfile(b.slug, b.page_count || 240, b.pillar, b.genre_key);
        return prof.genreKey === resolved;
      });
      if (firstMatch) firstSlug = firstMatch.slug;
    }
    onSync(resolved, firstSlug);
  }, [searchParams, books, onSync]);
  return null;
}

export function BooksInteractiveCatalog({ books, locale }: BooksInteractiveCatalogProps) {
  const isFa = locale === 'fa';
  const isFr = locale === 'fr';
  const tx = (fa: string, fr: string, en: string) => (isFa ? fa : isFr ? fr : en);

  const [selectedGenre, setSelectedGenre] = useState<'all' | BookGenreKey>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [spotlightSlug, setSpotlightSlug] = useState<string>(
    books.find((b) => b.slug === 'lacan-seminar-3-psychoses')?.slug ||
      books.find((b) => Boolean(b.cover_image_url))?.slug ||
      books[0]?.slug ||
      'lacan-seminar-3-psychoses'
  );
  const [showInlineReader, setShowInlineReader] = useState<boolean>(false);
  const [showOriginalIds, setShowOriginalIds] = useState<Record<string, boolean>>({});

  const toggleBookTranslation = (id: string) => {
    setShowOriginalIds((prev) => ({ ...prev, [id]: !prev[id] }));
  };

  const handleUrlSync = React.useCallback((genre: 'all' | BookGenreKey, spotlight?: string) => {
    setSelectedGenre(genre);
    if (spotlight) setSpotlightSlug(spotlight);
  }, []);

  const genreCounts = useMemo(() => {
    const counts: Record<string, number> = { all: books.length };
    for (const b of books) {
      const prof = getBookStudioProfile(b.slug, b.page_count || 240, b.pillar, b.genre_key);
      counts[prof.genreKey] = (counts[prof.genreKey] || 0) + 1;
    }
    return counts;
  }, [books]);

  const filteredBooks = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return books.filter((b) => {
      if (selectedGenre !== 'all') {
        const prof = getBookStudioProfile(b.slug, b.page_count || 240, b.pillar, b.genre_key);
        if (prof.genreKey !== selectedGenre) return false;
      }
      if (!q) return true;
      const haystack = [
        b.slug,
        b.isbn_13 || '',
        b.original_author_name || '',
        b.editorial_role_label?.[locale] || '',
        ...(b.translations || []).flatMap((t) => [t.title, t.subtitle || '', t.publisher_name || '', t.synopsis || '']),
      ]
        .join(' ')
        .toLowerCase();
      return haystack.includes(q);
    });
  }, [books, selectedGenre, searchQuery, locale]);

  const spotlightBook =
    books.find((b) => b.slug === spotlightSlug) || filteredBooks[0] || books[0];
  const spotlightTrans =
    spotlightBook?.translations?.find((t) => t.languages_code.startsWith(locale)) ||
    spotlightBook?.translations?.[0];
  const spotlightProfile = spotlightBook
    ? getBookStudioProfile(
        spotlightBook.slug,
        spotlightBook.page_count || 240,
        spotlightBook.pillar,
        spotlightBook.genre_key
      )
    : null;
  const spotlightIndex = Math.max(1, books.findIndex((b) => b.slug === spotlightBook?.slug) + 1);

  const curatedStripBooks = useMemo(() => {
    const picked = CURATED_PEDESTAL_SLUGS.map((slug) => books.find((b) => b.slug === slug)).filter(
      (b): b is Book => Boolean(b && b.cover_image_url)
    );
    return picked.length >= 6 ? picked : books.filter((b) => Boolean(b.cover_image_url)).slice(0, 10);
  }, [books]);

  return (
    <div className="space-y-12">
      <Suspense fallback={null}>
        <BooksUrlSync books={books} onSync={handleUrlSync} />
      </Suspense>

      {/* 1. ILLUMINATED MUSEUM VITRINE SPOTLIGHT HALL */}
      {spotlightBook && spotlightProfile && (
        <section
          id="museum-pedestal-stage"
          aria-label={tx('تالار ویترین سه‌بعدی کتاب برگزیده', 'Vitrine 3D du Musée', 'Museum 3D Spotlight Vitrine')}
          className="relative overflow-hidden rounded-3xl bg-[var(--surface-card)] border border-amber-600/25 shadow-xl"
        >
          <div className="grid grid-cols-1 lg:grid-cols-12">
            {/* Left Dark Obsidian Museum Vitrine Alcove */}
            <div className="lg:col-span-5 relative flex flex-col items-center justify-center bg-gradient-to-b from-[#121917] via-[#101413] to-[#0A0C0C] p-5 sm:p-7 border-b lg:border-b-0 lg:border-e border-amber-500/20">
              {/* Subtle Brass Museum Plaque Header */}
              <div className="w-full flex items-center justify-between text-[10px] font-mono text-amber-200/80 mb-1 px-1">
                <span className="inline-flex items-center gap-1">
                  <Landmark size={11} className="text-amber-400" />
                  <span>{tx('ویترین مرکزی موزه', 'VITRINE CENTRALE', 'CENTRAL VITRINE')}</span>
                </span>
                <span className="tabular-nums">
                  {tx(
                    `اثر ${spotlightIndex.toLocaleString('fa-IR')} از ${books.length.toLocaleString('fa-IR')}`,
                    `N° ${spotlightIndex} / ${books.length}`,
                    `ITEM #${spotlightIndex} / ${books.length}`
                  )}
                </span>
              </div>

              <Book3DShowcase
                book={spotlightBook}
                translation={spotlightTrans}
                locale={locale}
              />
            </div>

            {/* Right Curatorial Museum Placard */}
            <div className="lg:col-span-7 p-6 sm:p-8 lg:p-10 flex flex-col justify-between gap-6 bg-gradient-to-br from-[var(--surface-card)] to-[var(--surface-sunken)]/60">
              <div className="space-y-5">
                <div className="flex flex-wrap items-center gap-2 text-xs">
                  <span className="px-3 py-1 rounded-full bg-amber-500/15 text-amber-900 dark:text-amber-300 border border-amber-500/35 font-bold">
                    {spotlightProfile.genreLabel[locale]}
                  </span>
                  {spotlightBook.editions && spotlightBook.editions.length > 1 && (
                    <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-teal-500/15 text-teal-900 dark:text-teal-300 border border-teal-500/30 font-bold">
                      <Layers size={12} />
                      <span>
                        {tx(
                          `${spotlightBook.editions.length} چاپ / ناشر روی استند`,
                          `${spotlightBook.editions.length} éditions disponibles`,
                          `${spotlightBook.editions.length} Publisher Editions`
                        )}
                      </span>
                    </span>
                  )}
                  <span className="px-2.5 py-1 rounded-full bg-[var(--surface-sunken)] border border-[var(--border-subtle)] font-mono text-[var(--foreground-muted)]">
                    {spotlightBook.publication_year} • {spotlightTrans?.publisher_name}
                  </span>
                  {spotlightBook.isbn_13 && (
                    <span className="px-2.5 py-1 rounded-full bg-[var(--surface-sunken)] border border-[var(--border-subtle)] font-mono text-[11px] text-[var(--foreground-muted)]" dir="ltr">
                      ISBN {spotlightBook.isbn_13}
                    </span>
                  )}
                </div>

                {spotlightBook.editorial_role_label?.[locale] && (
                  <div
                    className={`inline-flex items-center gap-2 px-3.5 py-1.5 rounded-xl text-xs font-bold border ${
                      spotlightBook.editorial_role === 'related_family_heritage'
                        ? 'bg-rose-500/10 text-rose-900 dark:text-rose-300 border-rose-500/30'
                        : 'bg-emerald-500/10 text-emerald-900 dark:text-emerald-300 border-emerald-500/30'
                    }`}
                  >
                    <span>✦</span>
                    <span>{spotlightBook.editorial_role_label[locale]}</span>
                  </div>
                )}

                <div className="space-y-2">
                  <h2 className="text-2xl sm:text-3xl font-black text-[var(--foreground)] leading-snug tracking-tight">
                    {spotlightTrans?.title || spotlightBook.slug}
                  </h2>
                  {spotlightTrans?.subtitle && (
                    <p className="text-sm sm:text-base font-bold text-[var(--foreground-muted)] leading-relaxed">
                      {spotlightTrans.subtitle}
                    </p>
                  )}
                </div>

                <p className="text-sm text-[var(--foreground)] leading-loose font-serif border-s-2 border-amber-600/40 ps-4">
                  {spotlightTrans?.synopsis}
                </p>

                {/* Architectural Physical Book Plaque Grid */}
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-1">
                  <div className="p-3 rounded-xl bg-[var(--surface-card)] border border-[var(--border-subtle)]">
                    <span className="text-[10px] text-[var(--foreground-muted)] block">
                      {tx('قطع و ابعاد', 'Format', 'Format & Dimensions')}
                    </span>
                    <span className="text-xs font-bold text-[var(--foreground)]">
                      {spotlightProfile.trimSizeLabel[locale]}
                    </span>
                  </div>
                  <div className="p-3 rounded-xl bg-[var(--surface-card)] border border-[var(--border-subtle)]">
                    <span className="text-[10px] text-[var(--foreground-muted)] block">
                      {tx('صفحات و عطف', 'Pages & Dos', 'Pages & Spine')}
                    </span>
                    <span className="text-xs font-bold font-mono text-[var(--foreground)] tabular-nums">
                      {spotlightBook.page_count || 240} {tx('ص', 'p.', 'pp.')} · {spotlightProfile.spineWidthMm}mm
                    </span>
                  </div>
                  <div className="p-3 rounded-xl bg-[var(--surface-card)] border border-[var(--border-subtle)]">
                    <span className="text-[10px] text-[var(--foreground-muted)] block">
                      {tx('جهت صحافی', 'Reliure', 'Binding')}
                    </span>
                    <span className="text-xs font-bold text-amber-800 dark:text-amber-300">
                      {spotlightProfile.direction === 'rtl'
                        ? tx('راست‌به‌چپ (فارسی)', 'RTL (Persan)', 'RTL (Persian)')
                        : tx('چپ‌به‌راست (فرانسوی)', 'LTR (Français)', 'LTR (French)')}
                    </span>
                  </div>
                  <div className="p-3 rounded-xl bg-[var(--surface-card)] border border-[var(--border-subtle)]">
                    <span className="text-[10px] text-[var(--foreground-muted)] block">
                      {tx('بازه مطالعه مجاز', 'Extrait autorisé', 'Preview Range')}
                    </span>
                    <span className="text-xs font-bold font-mono text-[var(--foreground)] tabular-nums">
                      {tx(
                        `ص ۱ + ص ${spotlightProfile.previewStartPage}–${spotlightProfile.previewEndPage}`,
                        `p. 1 + p. ${spotlightProfile.previewStartPage}–${spotlightProfile.previewEndPage}`,
                        `p. 1 + pp. ${spotlightProfile.previewStartPage}–${spotlightProfile.previewEndPage}`
                      )}
                    </span>
                  </div>
                </div>
              </div>

              {/* Action Buttons */}
              <div className="space-y-4">
                <div className="flex flex-wrap items-center gap-3">
                  <button
                    type="button"
                    onClick={() => setShowInlineReader((prev) => !prev)}
                    className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl text-xs font-bold bg-amber-700 hover:bg-amber-800 text-white shadow-sm transition-[background-color,transform] duration-150 ease-out active:scale-[0.98] cursor-pointer"
                  >
                    <BookOpen size={15} />
                    <span>
                      {showInlineReader
                        ? tx('بستن کتاب‌خوان ورق‌خور', 'Fermer le lecteur', 'Close 3D Reader')
                        : tx('گشودن و تورق سه‌بعدی کتاب (شروع از صفحه ۱)', 'Ouvrir et feuilleter en 3D (Page 1)', 'Open & Browse 3D Reader (Page 1)')}
                    </span>
                  </button>

                  <Link
                    href={`/${locale}/books/${spotlightBook.slug}`}
                    className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl text-xs font-bold bg-[var(--surface-card)] border border-[var(--border-medium)] text-[var(--foreground)] hover:border-amber-600/60 transition-colors"
                  >
                    <Eye size={15} />
                    <span>{tx('ورود به تالار اختصاصی و شناسنامه', 'Fiche complète du livre', 'Full Book Details & Citations')}</span>
                  </Link>

                  <Link
                    href={`/${locale}/book-studio?book=${spotlightBook.slug}`}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2.5 rounded-xl text-xs font-semibold text-teal-800 dark:text-teal-300 bg-teal-500/10 border border-teal-500/25 hover:bg-teal-500/20 transition-colors"
                  >
                    <Sliders size={14} />
                    <span>{tx('استودیو کتاب', 'Studio 3D', '3D Studio')}</span>
                  </Link>
                </div>

                {/* Curated Quick-Switch Museum Shelf Strip */}
                <div className="pt-4 border-t border-[var(--border-subtle)] space-y-2">
                  <div className="flex items-center justify-between text-[11px] font-bold text-[var(--foreground-muted)]">
                    <span>
                      {tx(
                        'انتخاب سریع روی استند چرخان موزه:',
                        'Sélection rapide sur le piédestal 3D :',
                        'Quick-Select on the 3D Museum Pedestal:'
                      )}
                    </span>
                  </div>
                  <div className="flex items-center gap-2.5 overflow-x-auto pb-1">
                    {curatedStripBooks.map((cb) => {
                      const active = cb.slug === spotlightBook.slug;
                      const cbTitle =
                        cb.translations?.find((t) => t.languages_code.startsWith(locale))?.title ||
                        cb.translations?.[0]?.title ||
                        cb.slug;
                      const isWide = cb.slug === 'regards-croises-calligraphie';
                      return (
                        <button
                          key={cb.id}
                          type="button"
                          title={cbTitle}
                          onClick={() => {
                            setSpotlightSlug(cb.slug);
                            setShowInlineReader(false);
                          }}
                          className={`shrink-0 ${
                            isWide ? 'w-16 h-12' : 'w-11 h-16'
                          } rounded-lg overflow-hidden border-2 transition-[transform,border-color,opacity] duration-200 ease-out cursor-pointer bg-stone-900 ${
                            active
                              ? 'border-amber-500 scale-105 shadow-md opacity-100'
                              : 'border-transparent opacity-70 hover:opacity-100 hover:border-amber-500/50'
                          }`}
                        >
                          <img
                            src={(cb.cover_image_url || cb.back_cover_url) ?? ''}
                            alt={cbTitle}
                            loading="lazy"
                            className="w-full h-full object-fill"
                          />
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>
            </div>
          </div>

          {showInlineReader && (
            <div className="p-6 sm:p-8 border-t border-[var(--border-subtle)] bg-[var(--surface-sunken)] animate-fade-in">
              <BookSampleReader
                title={spotlightTrans?.title || spotlightBook.slug}
                subtitle={spotlightTrans?.subtitle}
                publisherName={spotlightTrans?.publisher_name}
                tableOfContents={spotlightTrans?.table_of_contents_markdown}
                sampleChapter={spotlightTrans?.sample_chapter_markdown}
                book={spotlightBook}
                locale={locale}
              />
            </div>
          )}
        </section>
      )}

      {/* 2. MUSEUM WINGS (8-GENRE FILTER BAR) + LIVE SEARCH */}
      <div
        id="books-genre-bar"
        className="rounded-2xl bg-[var(--surface-card)] border border-[var(--border-subtle)] p-4 sm:p-5 space-y-4 shadow-xs"
      >
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
          <div className="space-y-0.5">
            <h2 className="text-base font-black text-[var(--foreground)]">
              {tx('تالارهای موضوعی موزه کتاب', 'Salles Thématiques de la Bibliothèque', 'Curated Museum Wings')}
            </h2>
            <p className="text-xs text-[var(--foreground-muted)]">
              {tx(
                `نمایش ${filteredBooks.length.toLocaleString('fa-IR')} اثر از مجموع ${books.length.toLocaleString('fa-IR')} کتاب`,
                `${filteredBooks.length} ouvrages affichés sur ${books.length}`,
                `Showing ${filteredBooks.length} of ${books.length} works`
              )}
            </p>
          </div>

          <div className="relative w-full md:w-80">
            <Search
              size={15}
              className="absolute top-1/2 -translate-y-1/2 start-3.5 text-[var(--foreground-muted)] pointer-events-none"
            />
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder={tx(
                'جستجو در نام کتاب، ناشر، شابک یا موضوع...',
                'Rechercher un titre, éditeur, ISBN...',
                'Search title, publisher, ISBN, or topic...'
              )}
              className="w-full ps-9 pe-3 py-2 rounded-xl bg-[var(--surface-sunken)] border border-[var(--border-subtle)] focus:border-amber-600/60 focus:outline-none text-xs text-[var(--foreground)]"
            />
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          {GENRE_FILTER_KEYS.map((gKey) => {
            const count = genreCounts[gKey] || 0;
            const label =
              gKey === 'all'
                ? isFa
                  ? `همه تالارها (${count.toLocaleString('fa-IR')})`
                  : isFr
                    ? `Toutes les salles (${count})`
                    : `All Wings (${count})`
                : `${BOOK_GENRE_LABELS[gKey][locale]} (${isFa ? count.toLocaleString('fa-IR') : count})`;
            const isSelected = selectedGenre === gKey;

            return (
              <button
                key={gKey}
                type="button"
                onClick={() => {
                  setSelectedGenre(gKey);
                  if (gKey !== 'all') {
                    const first = books.find(
                      (b) => getBookStudioProfile(b.slug, b.page_count || 240, b.pillar, b.genre_key).genreKey === gKey
                    );
                    if (first) setSpotlightSlug(first.slug);
                  }
                }}
                aria-pressed={isSelected}
                className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-[background-color,color,border-color,transform] duration-150 ease-out active:scale-[0.97] cursor-pointer tabular-nums ${
                  isSelected
                    ? 'bg-amber-700 text-white shadow-xs border border-amber-600'
                    : 'bg-[var(--surface-sunken)] text-[var(--foreground-muted)] hover:text-[var(--foreground)] border border-[var(--border-subtle)] hover:border-amber-600/40'
                }`}
              >
                {label}
              </button>
            );
          })}
        </div>
      </div>

      {/* 3. MUSEUM EXHIBITION GALLERY GRID */}
      {filteredBooks.length === 0 ? (
        <div
          role="status"
          className="p-10 rounded-2xl bg-[var(--surface-sunken)] border border-[var(--border-subtle)] text-center space-y-3"
        >
          <p className="text-sm font-bold text-[var(--foreground)]">
            {tx('کتابی با این جستجو یا تالار یافت نشد.', 'Aucun livre trouvé.', 'No books matched your filter.')}
          </p>
          <button
            type="button"
            onClick={() => {
              setSelectedGenre('all');
              setSearchQuery('');
            }}
            className="px-4 py-2 rounded-xl text-xs font-bold bg-amber-700 text-white cursor-pointer"
          >
            {tx('نمایش همه کتاب‌های موزه', 'Afficher tous les livres', 'Show All Museum Books')}
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-7">
          {filteredBooks.map((b) => {
            const resolved = resolveWorkTranslation({
              collection: 'books',
              slug: b.slug,
              translations: b.translations,
              siteLocale: locale,
            });
            const isShowingTranslated = resolved.hasTranslation && !showOriginalIds[b.id];
            const origTrans = resolved.originalRecord;
            const displayTitle =
              isShowingTranslated && resolved.translatedRecord?.title
                ? resolved.translatedRecord.title
                : origTrans?.title || b.slug;
            const displaySubtitle =
              isShowingTranslated && resolved.translatedRecord?.subtitle
                ? resolved.translatedRecord.subtitle
                : origTrans?.subtitle;
            const displaySynopsis =
              isShowingTranslated && resolved.translatedRecord?.summary
                ? resolved.translatedRecord.summary
                : origTrans?.synopsis;
            const activeDir = isShowingTranslated && resolved.hasTranslation
              ? getLanguageDir(locale)
              : getLanguageDir(resolved.originalLang);

            const prof = getBookStudioProfile(b.slug, b.page_count || 240, b.pillar, b.genre_key);
            const physSpec = getBookPhysicalSpec(b);
            const isSpotlight = b.slug === spotlightBook?.slug;
            // Never render a back cover in place of a missing front cover on catalog cards
            const coverSrc = b.cover_image_url || null;
            const hasBackOnly = !b.cover_image_url && Boolean(b.back_cover_url);
            const isWideArtBook = b.slug === 'regards-croises-calligraphie';
            const cardFrontTitle = physSpec.syntheticCover?.title || displayTitle;

            return (
              <article
                key={b.id}
                className={`group min-w-0 rounded-3xl overflow-hidden bg-[var(--surface-card)] border transition-[border-color,box-shadow,transform] duration-300 ease-out flex flex-col justify-between ${
                  isSpotlight
                    ? 'border-amber-500 ring-2 ring-amber-500/25 shadow-xl'
                    : 'border-[var(--border-subtle)] hover:border-amber-600/50 hover:shadow-2xl'
                }`}
              >
                {/* Top Illuminated Museum Vitrine Alcove */}
                <div className="relative h-64 sm:h-72 bg-gradient-to-b from-[#151C1A] via-[#111514] to-[#0B0D0D] flex items-center justify-center p-5 overflow-hidden border-b border-amber-500/15">
                  {/* Soft Overhead Gallery Spotlight */}
                  <div
                    className="absolute -top-12 left-1/2 -translate-x-1/2 w-52 h-44 rounded-full pointer-events-none blur-2xl opacity-55 group-hover:opacity-80 transition-opacity duration-300"
                    style={{
                      background:
                        'radial-gradient(circle, rgba(238,198,112,0.34) 0%, rgba(212,175,55,0.08) 55%, transparent 75%)',
                    }}
                  />

                  {/* Floating Corner Museum Badges */}
                  <div className="absolute top-3 inset-x-3 z-10 flex items-center justify-between gap-2 text-[10px] font-mono">
                    <span className="px-2 py-0.5 rounded-full bg-black/55 text-amber-200 border border-amber-400/25 backdrop-blur-xs font-sans font-bold">
                      {prof.genreLabel[locale]}
                    </span>
                    <div className="flex items-center gap-1">
                      {b.editions && b.editions.length > 1 && (
                        <span className="px-2 py-0.5 rounded-full bg-teal-600/80 text-white font-sans font-bold">
                          {tx(`${b.editions.length} چاپ`, `${b.editions.length} éd.`, `${b.editions.length} ed.`)}
                        </span>
                      )}
                      <span className="px-2 py-0.5 rounded-full bg-black/55 text-stone-200 border border-white/15 tabular-nums">
                        {b.publication_year}
                      </span>
                    </div>
                  </div>

                  {/* Book Cover Resting on Museum Shelf */}
                  <Link
                    href={`/${locale}/books/${b.slug}`}
                    className="relative z-10 mt-4 flex flex-col items-center group/cover"
                  >
                    {coverSrc ? (
                      <div
                        className={`relative ${
                          isWideArtBook
                            ? 'w-52 sm:w-56 aspect-[1600/1150]'
                            : 'w-32 sm:w-36 aspect-[2/3]'
                        } rounded-[4px] overflow-hidden shadow-[0_18px_36px_rgba(0,0,0,0.75)] ring-1 ring-white/20 transition-transform duration-300 ease-out group-hover:-translate-y-1.5 group-hover:scale-[1.03]`}
                      >
                        <img
                          src={coverSrc}
                          alt={displayTitle}
                          loading="lazy"
                          className="w-full h-full object-fill"
                        />
                        {/* Delicate Paperback Binding Hinge Crease */}
                        <div
                          className="absolute inset-0 pointer-events-none"
                          style={{
                            background:
                              physSpec.direction === 'rtl'
                                ? 'linear-gradient(to left, rgba(0,0,0,0.24) 0%, rgba(255,255,255,0.16) 2.5%, rgba(0,0,0,0.10) 3.8%, transparent 8%, rgba(0,0,0,0.08) 100%)'
                                : 'linear-gradient(to right, rgba(0,0,0,0.24) 0%, rgba(255,255,255,0.16) 2.5%, rgba(0,0,0,0.10) 3.8%, transparent 8%, rgba(0,0,0,0.08) 100%)',
                          }}
                        />
                      </div>
                    ) : (
                      <div
                        className="relative w-32 sm:w-36 aspect-[2/3] rounded-[2px] p-3.5 flex flex-col justify-between text-center shadow-[0_18px_36px_rgba(0,0,0,0.75)] transition-transform duration-300 ease-out group-hover:-translate-y-1.5 group-hover:scale-[1.03] overflow-hidden"
                        dir={physSpec.direction}
                        style={{
                          background: `linear-gradient(145deg, ${prof.coverPalette.frontBg}, ${prof.coverPalette.frontSecondary})`,
                          border: `0.5px solid ${prof.coverPalette.borderFrame}`,
                        }}
                      >
                        <div
                          className="absolute inset-0 pointer-events-none"
                          style={{
                            background:
                              physSpec.direction === 'rtl'
                                ? 'linear-gradient(to left, rgba(0,0,0,0.22) 0%, rgba(255,255,255,0.14) 3%, transparent 8%)'
                                : 'linear-gradient(to right, rgba(0,0,0,0.22) 0%, rgba(255,255,255,0.14) 3%, transparent 8%)',
                          }}
                        />
                        <span className="relative z-10 text-[9px] font-mono text-amber-300/90">
                          {b.publication_year}
                        </span>
                        <span className="relative z-10 text-xs font-black text-white leading-snug line-clamp-4">
                          {cardFrontTitle}
                        </span>
                        <span className="relative z-10 text-[9px] text-amber-200/85">
                          {hasBackOnly
                            ? tx('پشت جلد واقعی در نمای 3D', '4e de couv. en 3D', 'Real Back in 3D')
                            : physSpec.physicalLang === 'fr'
                              ? 'Édition française'
                              : '✦'}
                        </span>
                      </div>
                    )}
                    {/* Grounded Plinth Reflection Shadow */}
                    <div className="w-36 h-3 mt-1.5 rounded-full bg-black/75 blur-md" />
                  </Link>

                  {/* Subtle Brass Shelf Edge Line */}
                  <div className="absolute bottom-0 inset-x-0 h-px bg-gradient-to-r from-transparent via-amber-400/40 to-transparent" />
                </div>

                {/* Bottom Curatorial Museum Placard */}
                <div className="p-5 flex-1 flex flex-col justify-between gap-4">
                  <div className="space-y-3 min-w-0">
                    <WorkLanguageBar
                      originalLang={resolved.originalLang}
                      siteLocale={locale}
                      isTranslated={isShowingTranslated}
                      hasTranslation={resolved.hasTranslation}
                      onToggle={() => toggleBookTranslation(b.id)}
                      compact
                    />

                    {b.editorial_role_label?.[locale] && (
                      <p
                        className={`text-[11px] font-bold px-2.5 py-1 rounded-lg border leading-relaxed ${
                          b.editorial_role === 'related_family_heritage'
                            ? 'bg-rose-500/10 text-rose-800 dark:text-rose-300 border-rose-500/25'
                            : 'bg-emerald-500/10 text-emerald-800 dark:text-emerald-300 border-emerald-500/25'
                        }`}
                      >
                        {b.editorial_role_label[locale]}
                      </p>
                    )}

                    <div dir={activeDir} className="space-y-1.5">
                      <h2 className="text-base sm:text-lg font-black text-[var(--foreground)] group-hover:text-amber-700 dark:group-hover:text-amber-400 transition-colors break-words leading-snug">
                        <Link href={`/${locale}/books/${b.slug}`}>
                          {displayTitle}
                        </Link>
                      </h2>
                      {displaySubtitle && (
                        <p className="text-xs text-[var(--foreground-muted)] font-semibold line-clamp-2 break-words">
                          {displaySubtitle}
                        </p>
                      )}
                      <p className="text-xs text-[var(--foreground-muted)] line-clamp-2 leading-relaxed break-words">
                        {displaySynopsis}
                      </p>
                    </div>
                  </div>

                  <div className="pt-3.5 border-t border-[var(--border-subtle)] space-y-3">
                    <div className="flex items-center justify-between text-[11px] text-[var(--foreground-muted)] font-mono tabular-nums">
                      <span className="truncate max-w-[165px]">{origTrans?.publisher_name}</span>
                      <span>
                        {isFa
                          ? `${b.page_count || 240} ص · ${prof.direction.toUpperCase()}`
                          : isFr
                            ? `${b.page_count || 240} p. · ${prof.direction.toUpperCase()}`
                            : `${b.page_count || 240} pp. · ${prof.direction.toUpperCase()}`}
                      </span>
                    </div>

                    <div className="flex items-center justify-between gap-2">
                      <button
                        type="button"
                        onClick={() => {
                          setSpotlightSlug(b.slug);
                          setShowInlineReader(false);
                          document.getElementById('museum-pedestal-stage')?.scrollIntoView({
                            behavior: 'smooth',
                            block: 'start',
                          });
                        }}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-amber-500/10 hover:bg-amber-500/20 border border-amber-600/25 text-xs font-bold text-amber-800 dark:text-amber-300 transition-colors active:scale-[0.97] cursor-pointer"
                      >
                        <Sparkles size={13} />
                        <span>{isFa ? 'نمایش روی استند 3D' : isFr ? 'Sur piédestal 3D' : 'Place on 3D Stand'}</span>
                      </button>

                      <Link
                        href={`/${locale}/books/${b.slug}`}
                        className="text-xs font-bold text-[var(--primary)] hover:underline whitespace-nowrap"
                      >
                        {isFa ? 'ورود به تالار اثر ←' : isFr ? 'Découvrir →' : 'View Work →'}
                      </Link>
                    </div>
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
}
