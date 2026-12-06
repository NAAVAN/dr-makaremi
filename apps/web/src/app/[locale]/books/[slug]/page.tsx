import React from 'react';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import type { Metadata } from 'next';
import { Download, ArrowRight, ArrowLeft } from 'lucide-react';
import { getBooks, getBookBySlug } from '@/lib/cms';
import { isValidLocale, SUPPORTED_LOCALES, type Locale } from '@/lib/i18n';
import { Book3DShowcase } from '@/components/books/Book3DShowcase';
import { BookMetadataCard } from '@/components/books/BookMetadataCard';
import { AuthorAudioPlayer } from '@/components/books/AuthorAudioPlayer';
import { BookSampleReader } from '@/components/books/BookSampleReader';
import { GeoPurchaseLinks } from '@/components/books/GeoPurchaseLinks';
import { JsonLdGraph } from '@/components/seo/JsonLdGraph';
import {
  buildBookNode,
  buildBreadcrumbNode,
  buildFullGraph,
} from '@/lib/schema-org';
import { buildBookAcademicMeta } from '@/lib/academic-metadata';
import { buildTrilingualMetadata } from '@/lib/seo-helpers';
import { BilingualWorkReader } from '@/components/i18n/BilingualWorkReader';
import { resolveWorkTranslation } from '@/lib/work-language';
import { getCommerceProductsForWork } from '@/lib/commerce/store';

export async function generateStaticParams() {
  const books = await getBooks('fa');
  const params: Array<{ locale: string; slug: string }> = [];

  for (const locale of SUPPORTED_LOCALES) {
    for (const b of books) {
      params.push({ locale, slug: b.slug });
    }
  }

  return params;
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ locale: string; slug: string }>;
}): Promise<Metadata> {
  const { locale, slug } = await params;
  const book = await getBookBySlug(slug, locale as Locale);
  if (!book) return {};

  const trans =
    book.translations?.find((t) => t.languages_code.startsWith(locale)) ||
    book.translations?.[0];

  const academicMeta = buildBookAcademicMeta(book, locale as Locale);

  return buildTrilingualMetadata({
    locale: locale as Locale,
    path: `/books/${slug}`,
    title: trans?.title || book.slug,
    description: trans?.synopsis?.slice(0, 160) || trans?.title || book.slug,
    ogType: 'book',
    other: {
      ...academicMeta,
    },
  });
}

export default async function BookDetailPage({
  params,
}: {
  params: Promise<{ locale: string; slug: string }>;
}) {
  const { locale, slug } = (await params) as { locale: Locale; slug: string };
  if (!isValidLocale(locale)) notFound();

  const book = await getBookBySlug(slug, locale);
  if (!book) notFound();
  const directBookProducts = await getCommerceProductsForWork('books', book.slug);

  const isFa = locale === 'fa';
  const isFr = locale === 'fr';
  const resolved = resolveWorkTranslation({
    collection: 'books',
    slug: book.slug,
    translations: book.translations,
    siteLocale: locale,
  });
  const trans = resolved.originalRecord || book.translations?.[0];
  const title = resolved.translatedRecord?.title || trans?.title || book.slug;
  const displaySubtitle = resolved.translatedRecord?.subtitle || trans?.subtitle;
  const displayBookTrans = resolved.translatedRecord && trans
    ? {
        ...trans,
        title,
        subtitle: displaySubtitle,
        synopsis: resolved.translatedRecord.summary || trans.synopsis,
      }
    : trans;

  const bookNode = buildBookNode(book, locale);
  const breadcrumbNode = buildBreadcrumbNode([
    { name: isFa ? 'خانه' : 'Home', item: `https://makaremi.com/${locale}` },
    { name: isFa ? 'کتاب‌ها' : 'Books', item: `https://makaremi.com/${locale}/books` },
    { name: title, item: `https://makaremi.com/${locale}/books/${slug}` },
  ]);
  const jsonLdGraph = buildFullGraph({
    locale,
    items: [bookNode, breadcrumbNode],
  });

  const pillarLabel =
    book.pillar === 'psychoanalysis'
      ? isFa
        ? 'روان‌کاوی'
        : isFr
          ? 'Psychanalyse'
          : 'Psychoanalysis'
      : book.pillar === 'art_calligraphy'
        ? isFa
          ? 'هنر و خوشنویسی'
          : isFr
            ? 'Art & Calligraphie'
            : 'Art & Calligraphy'
        : book.pillar === 'human_rights_dadkhahi'
          ? isFa
            ? 'حقوق بشر و دادخواهی'
            : isFr
              ? 'Droits humains & Mémoire'
              : 'Human Rights & Memory'
          : isFa
            ? 'استراتژی فرهنگی'
            : isFr
              ? 'Stratégie culturelle'
              : 'Cultural Strategy';

  return (
    <div className="space-y-12">
      <JsonLdGraph data={jsonLdGraph} />
      <link
        rel="alternate"
        type="text/markdown"
        href={`/${locale}/books/${slug}.md`}
        title="Markdown Twin"
      />
      {/* Breadcrumb & Navigation */}
      <nav aria-label="راهنمای مسیر" className="flex items-center justify-between text-xs text-[var(--foreground-muted)]">
        <Link
          href={`/${locale}/books`}
          className="flex items-center gap-1 hover:text-[var(--primary)] transition-colors font-medium"
        >
          {isFa ? <ArrowRight size={14} /> : <ArrowLeft size={14} />}
          <span>{isFa ? 'بازگشت به کتاب‌خانه' : isFr ? 'Retour aux livres' : 'Back to Library'}</span>
        </Link>

        <Link
          href={`/${locale}/books/${slug}.md`}
          target="_blank" rel="noopener noreferrer"
          className="flex items-center gap-1 font-mono px-2.5 py-1 rounded-md bg-[var(--surface-sunken)] border border-[var(--border-subtle)] text-[var(--foreground)] hover:text-[var(--primary)] transition-colors"
        >
          <Download size={12} />
          <span>.md (AEO / AI Twin)</span>
        </Link>
      </nav>

      {/* Main Book Showcase Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 items-start">
        {/* Left Column: Illuminated Museum 3D Pedestal */}
        <div className="lg:col-span-5 flex flex-col items-center justify-center p-2 sm:p-3 rounded-3xl bg-[#0D1211] border border-amber-500/30 shadow-xl">
          <Book3DShowcase book={book} translation={displayBookTrans} locale={locale} />
        </div>

        {/* Right Column: Book Identity & Actions */}
        <div className="lg:col-span-7 space-y-6">
          <div className="space-y-2.5">
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-xs px-2.5 py-0.5 rounded-full bg-[var(--surface-sunken)] border border-[var(--border-subtle)] font-bold text-[var(--primary)]">
                {pillarLabel}
              </span>
              {book.editorial_role_label?.[locale] && (
                <span
                  className={`text-xs px-3 py-0.5 rounded-full font-bold border ${
                    book.editorial_role === 'related_family_heritage'
                      ? 'bg-rose-500/10 text-rose-900 dark:text-rose-300 border-rose-500/30'
                      : 'bg-emerald-500/10 text-emerald-900 dark:text-emerald-300 border-emerald-500/30'
                  }`}
                >
                  {book.editorial_role_label[locale]}
                </span>
              )}
            </div>

            {/* STRICT SINGLE H1 PER PAGE */}
            <h1 className="text-2xl sm:text-4xl font-black text-[var(--foreground)] tracking-tight leading-tight">
              {title}
            </h1>

            {displaySubtitle && (
              <p className="text-sm sm:text-base font-bold text-[var(--foreground-muted)]">
                {displaySubtitle}
              </p>
            )}
          </div>

          <BilingualWorkReader
            originalLang={resolved.originalLang}
            siteLocale={locale}
            translated={resolved.translatedRecord}
            originalTitle={trans?.title}
            originalContent={
              <p className="text-sm text-[var(--foreground)] leading-relaxed font-serif">
                {trans?.synopsis}
              </p>
            }
          />

          {/* Author Commentary Audio Player */}
          <AuthorAudioPlayer bookTitle={title} locale={locale} />

          {/* Acquisition Options (Direct Paris Editions + Regional Publishers) */}
          <GeoPurchaseLinks
            geoLinks={trans?.geo_acquisition_links}
            directProducts={directBookProducts}
            locale={locale}
          />
        </div>
      </div>

      {/* Bibliographic Card & Academic Citations */}
      <BookMetadataCard book={book} translation={displayBookTrans} locale={locale} />

      {/* In-Browser Flipbook / Sample Chapter Reader */}
      <section aria-label="پیش‌نمایش متن و فصل نمونه">
        <BookSampleReader
          title={title}
          subtitle={displaySubtitle}
          publisherName={displayBookTrans?.publisher_name || trans?.publisher_name}
          tableOfContents={displayBookTrans?.table_of_contents_markdown || trans?.table_of_contents_markdown}
          sampleChapter={displayBookTrans?.sample_chapter_markdown || trans?.sample_chapter_markdown}
          book={book}
          locale={locale}
        />
      </section>
    </div>
  );
}
