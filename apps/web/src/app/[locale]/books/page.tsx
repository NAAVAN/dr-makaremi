import React from 'react';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import type { Metadata } from 'next';
import { BookOpen, Sliders, Landmark, Sparkles } from 'lucide-react';
import { getBooks } from '@/lib/cms';
import { isValidLocale, SUPPORTED_LOCALES, type Locale } from '@/lib/i18n';
import { BooksInteractiveCatalog } from '@/components/books/BooksInteractiveCatalog';
import { buildTrilingualMetadata } from '@/lib/seo-helpers';

export async function generateStaticParams() {
  return SUPPORTED_LOCALES.map((locale) => ({ locale }));
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ locale: string }>;
}): Promise<Metadata> {
  const { locale } = await params;
  if (!isValidLocale(locale)) return {};
  const isFa = locale === 'fa';
  const isFr = locale === 'fr';
  const books = await getBooks(locale);
  const count = books.length;
  return buildTrilingualMetadata({
    locale,
    path: '/books',
    title: isFa
      ? `موزه و کتاب‌خانهٔ دیجیتال (${count} عنوان کتاب دکتر حسن مکارمی)`
      : isFr
        ? `Musée & Bibliothèque 3D (${count} Livres du Dr Hassan Makaremi)`
        : `Museum & 3D Digital Library (${count} Books by Dr. Hassan Makaremi)`,
    description: isFa
      ? `تالار موزه‌ای ${count} عنوان کتاب تألیفی، ترجمه و درس‌گفتارهای لکانی در ۸ تالار موضوعی همراه با استند چرخان سه‌بعدی جلدهای بازسازی‌شده و کتاب‌خوان ورق‌خور.`
      : isFr
        ? `Galerie muséale de ${count} ouvrages de psychanalyse lacanienne, études sur Hafez, stratégie culturelle, poésie et mémoires avec vitrine 3D.`
        : `Museum-grade digital library of ${count} monographs, Lacan translations, Hafezology studies, calligraphy books, poetry, and memoirs with 3D rotating showcase.`,
  });
}

export default async function BooksCatalogPage({
  params,
}: {
  params: Promise<{ locale: string }>;
}) {
  const { locale } = (await params) as { locale: Locale };
  if (!isValidLocale(locale)) notFound();

  const isFa = locale === 'fa';
  const isFr = locale === 'fr';
  const tx = (fa: string, fr: string, en: string) => (isFa ? fa : isFr ? fr : en);

  const books = await getBooks(locale);
  const restoredCoversCount = books.filter((b) => Boolean(b.cover_image_url || b.back_cover_url)).length;

  return (
    <div className="space-y-10">
      {/* Architectural Museum Exhibition Header (STRICT SINGLE H1) */}
      <header className="relative overflow-hidden rounded-3xl bg-gradient-to-br from-[#0F1B18] via-[#132420] to-[#1A1A18] text-stone-100 border border-amber-500/30 p-6 sm:p-10 shadow-xl">
        {/* Warm Champagne Gallery Lighting Halo */}
        <div
          className="absolute -top-24 -left-16 w-80 h-80 rounded-full pointer-events-none blur-3xl opacity-35"
          style={{
            background:
              'radial-gradient(circle, rgba(212,175,55,0.45) 0%, rgba(212,175,55,0.08) 55%, transparent 75%)',
          }}
        />
        <div
          className="absolute -bottom-24 -right-12 w-72 h-72 rounded-full pointer-events-none blur-3xl opacity-25"
          style={{
            background:
              'radial-gradient(circle, rgba(20,184,166,0.35) 0%, transparent 70%)',
          }}
        />
        <div className="absolute inset-3 rounded-2xl border border-amber-400/15 pointer-events-none" />

        <div className="relative z-10 flex flex-col lg:flex-row lg:items-end justify-between gap-6">
          <div className="space-y-4 max-w-3xl">
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-amber-500/15 border border-amber-400/35 text-[11px] font-bold text-amber-200 tracking-wide">
              <Landmark size={14} className="text-amber-300" />
              <span>
                {tx(
                  'تالار موزه و گنجینهٔ چاپی • پاریس — شیراز',
                  'Galerie Muséale & Bibliothèque 3D • Paris — Chiraz',
                  'Museum Hall & 3D Digital Library • Paris — Shiraz'
                )}
              </span>
            </div>

            <h1 className="text-3xl sm:text-4xl lg:text-5xl font-black text-white tracking-tight leading-tight">
              {tx(
                'موزه و کتاب‌خانهٔ دیجیتال آثار دکتر حسن مکارمی',
                'Musée & Bibliothèque Numérique du Dr Hassan Makaremi',
                'Digital Library & Museum of Dr. Hassan Makaremi'
              )}
            </h1>

            <p className="text-sm text-stone-300/95 leading-relaxed max-w-2xl">
              {tx(
                `نمایشگاه دائمی ${books.length.toLocaleString('fa-IR')} اثر تألیفی، ترجمهٔ ژاک لکان، درس‌گفتارهای بالینی، حافظ‌پژوهی و آثار پیوستهٔ دادخواهی با جلدهای بازسازی‌شده روی استند چرخان سه‌بعدی و کتاب‌خوان ورق‌خور.`,
                `Exposition permanente de ${books.length} monographies, traductions de Jacques Lacan, études sur Hafez, poésie et mémoires présentés sur piédestal 3D rotatif.`,
                `Permanent exhibition of ${books.length} monographs, Jacques Lacan translations, Hafezology works, bilingual poetry, and memoirs displayed on an illuminated rotating 3D museum pedestal.`
              )}
            </p>

            {/* Museum Plaque Metrics Strip */}
            <div className="flex flex-wrap items-center gap-2.5 pt-1 text-xs">
              <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-white/10 border border-white/15 font-bold text-amber-100 tabular-nums">
                <BookOpen size={13} className="text-amber-300" />
                <span>
                  {tx(
                    `${books.length.toLocaleString('fa-IR')} عنوان کتاب چاپی`,
                    `${books.length} ouvrages publiés`,
                    `${books.length} Published Titles`
                  )}
                </span>
              </span>
              <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-white/10 border border-white/15 font-bold text-emerald-200 tabular-nums">
                <Sparkles size={13} className="text-emerald-300" />
                <span>
                  {tx(
                    `${restoredCoversCount.toLocaleString('fa-IR')} جلد بازسازی‌شدهٔ موزه‌ای`,
                    `${restoredCoversCount} couvertures restaurées`,
                    `${restoredCoversCount} Restored Museum Covers`
                  )}
                </span>
              </span>
              <span className="px-3 py-1.5 rounded-xl bg-white/5 border border-white/10 text-stone-300 font-medium">
                {tx(
                  '۸ تالار تخصصی · چاپ پاریس، لندن، برلین، کلن و تهران',
                  '8 salles thématiques · Paris, Londres, Berlin, Cologne & Téhéran',
                  '8 Curated Wings · Paris, London, Berlin, Cologne & Tehran'
                )}
              </span>
            </div>
          </div>

          <Link
            href={`/${locale}/book-studio`}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl text-xs font-bold bg-amber-500/15 hover:bg-amber-500/25 border border-amber-400/40 text-amber-100 transition-colors shrink-0 self-start lg:self-end"
          >
            <Sliders size={14} className="text-amber-300" />
            <span>
              {isFa
                ? 'استودیوی مدیریت کتاب 3D (پیشخوان)'
                : isFr
                  ? 'Studio d’Édition 3D (Admin)'
                  : '3D Book Publishing Studio'}
            </span>
          </Link>
        </div>
      </header>

      {/* Interactive Museum Vitrine Pedestal, 8-Wing Filter & Gallery Grid */}
      <BooksInteractiveCatalog books={books} locale={locale} />
    </div>
  );
}
