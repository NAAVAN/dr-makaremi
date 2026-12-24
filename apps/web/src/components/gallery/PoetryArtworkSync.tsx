'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { Play, Pause, Sparkles } from 'lucide-react';
import { IIIFDeepZoomViewer } from './IIIFDeepZoomViewer';
import { PoemStanzasCanvas } from './PoemStanzasCanvas';
import { BilingualWorkReader } from '@/components/i18n/BilingualWorkReader';
import { resolveWorkTranslation } from '@/lib/work-language';
import { resolveProxiedMediaUrl } from '@/lib/media-url';
import type { Poem, Artwork, Locale } from '@makaremi/shared';

interface PoetryArtworkSyncProps {
  poem: Poem;
  artwork?: Artwork;
  locale: Locale;
}

export function PoetryArtworkSync({ poem, artwork, locale }: PoetryArtworkSyncProps) {
  const [isPlaying, setIsPlaying] = useState(false);

  const isFa = locale === 'fa';
  const isFr = locale === 'fr';

  const resolved = resolveWorkTranslation({
    collection: 'poems',
    slug: poem.slug,
    translations: poem.translations,
    siteLocale: locale,
  });
  const poemTrans = resolved.originalRecord || poem.translations?.[0];
  const artworkTrans =
    artwork?.translations?.find((t) => t.languages_code.startsWith(locale)) ||
    artwork?.translations?.[0];

  const hasOwnArtwork = Boolean(poem.artwork_image_url);
  const displayPoemTitle = resolved.translatedRecord?.title || poemTrans?.title || poem.slug;
  const viewerTitle = hasOwnArtwork
    ? displayPoemTitle
    : artworkTrans?.title ||
      displayPoemTitle ||
      (isFa ? 'میان نشان و نماد' : 'Entre Signe et Symbole');
  const hasRealAudio = Boolean(poem.audio_recitation_file_id);

  const originalSignature = poemTrans?.signature || poem.signature || null;
  const publishedDate =
    poemTrans?.published_date_display || poem.published_date_display || null;

  const translatedSlot = resolved.translatedRecord ? (
    <PoemStanzasCanvas
      stanzas={resolved.translatedRecord.stanzas}
      legacyVerses={resolved.translatedRecord.verses}
      epigraph={resolved.translatedRecord.epigraph}
      signature={resolved.translatedRecord.signature || originalSignature}
      publishedDate={resolved.translatedRecord.published_date_display || publishedDate}
      commentaryMarkdown={resolved.translatedRecord.commentary_markdown}
      contentLocale={locale}
      uiLocale={locale}
      focusMode={isPlaying}
    />
  ) : undefined;

  return (
    <div className="space-y-8">
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
        {/* Poetry & Authentic Stanzas Canvas (Lead — 7 cols) */}
        <div className="lg:col-span-7 rounded-2xl bg-[var(--surface-card)] border border-[var(--border-subtle)] p-5 sm:p-8 space-y-6 shadow-[var(--shadow-sm)]">
          <div className="flex flex-wrap items-start justify-between gap-3 border-b border-[var(--border-subtle)] pb-4">
            <div className="space-y-1">
              <span className="text-[11px] font-mono tracking-wider uppercase text-[var(--primary)] font-bold block">
                {isFa
                  ? 'دفتر اشعار دکتر حسن مکارمی'
                  : isFr
                    ? 'Recueil de Poèmes — Dr Hassan Makaremi'
                    : 'Poems Archive — Dr. Hassan Makaremi'}
              </span>
              <h2 className="font-display text-xl sm:text-2xl font-black text-[var(--foreground)]">
                {displayPoemTitle}
              </h2>
            </div>

            <button
              type="button"
              onClick={() => setIsPlaying(!isPlaying)}
              className="flex items-center gap-2 px-4 py-2 rounded-xl bg-[var(--primary)] text-[var(--primary-foreground)] text-xs font-bold shadow-sm hover:bg-[var(--primary-hover)] transition-colors cursor-pointer shrink-0"
            >
              {hasRealAudio ? (
                <>
                  {isPlaying ? <Pause size={15} /> : <Play size={15} />}
                  <span>
                    {isPlaying
                      ? isFa
                        ? 'توقف دکلمه'
                        : isFr
                          ? 'Pause'
                          : 'Pause'
                      : isFa
                        ? 'پخش دکلمه صوتی'
                        : isFr
                          ? 'Écouter'
                          : 'Listen'}
                  </span>
                </>
              ) : (
                <>
                  <Sparkles size={15} />
                  <span>
                    {isPlaying
                      ? isFa
                        ? 'حالت عادی'
                        : isFr
                          ? 'Vue normale'
                          : 'Standard View'
                      : isFa
                        ? 'حالت تمرکز قرائت'
                        : isFr
                          ? 'Mode lecture'
                          : 'Reading Focus'}
                  </span>
                </>
              )}
            </button>
          </div>

          <BilingualWorkReader
            originalLang={resolved.originalLang}
            siteLocale={locale}
            translated={resolved.translatedRecord}
            originalTitle={poemTrans?.title}
            translatedContent={translatedSlot}
            originalContent={
              <PoemStanzasCanvas
                stanzas={poemTrans?.stanzas}
                legacyVerses={poemTrans?.verses}
                epigraph={poemTrans?.epigraph}
                summary={poemTrans?.summary}
                signature={originalSignature}
                publishedDate={publishedDate}
                commentaryMarkdown={poemTrans?.commentary_markdown}
                contentLocale={resolved.originalLang}
                uiLocale={locale}
                focusMode={isPlaying}
              />
            }
          />
        </div>

        {/* Visual Companion Canvas Side (5 cols, sticky on desktop) */}
        <div className="lg:col-span-5 lg:sticky lg:top-24 space-y-4">
          <IIIFDeepZoomViewer
            imageId={
              hasOwnArtwork
                ? `poem-${poem.slug}`
                : artwork?.iiif_image_id || `poem-${poem.slug}`
            }
            imageUrl={resolveProxiedMediaUrl(
              poem.artwork_image_url ||
                artwork?.image_url ||
                artwork?.gallery_images?.[0]?.url,
              'art',
              viewerTitle
            )}
            title={viewerTitle}
            medium={hasOwnArtwork ? undefined : artwork?.medium}
            dimensions={hasOwnArtwork ? undefined : artwork?.dimensions}
            locale={locale}
          />
          {!hasOwnArtwork && artworkTrans?.curator_critique_markdown && (
            <div className="p-4 rounded-xl bg-[var(--surface-sunken)] border border-[var(--border-subtle)] text-xs text-[var(--foreground-muted)] italic leading-relaxed">
              {artworkTrans.curator_critique_markdown}
            </div>
          )}
          <div className="p-3.5 rounded-xl bg-[var(--surface-sunken)] border border-[var(--border-subtle)] flex flex-wrap items-center justify-between gap-2 text-xs">
            <span className="text-[var(--foreground-muted)]">
              {isFa
                ? 'مایل به تملک تابلوی خوشنویسی یا سفارش خطاطی اختصاصی این سروده هستید؟'
                : isFr
                  ? 'Souhaitez-vous acquérir une calligraphie ou commander ce poème calligraphié ?'
                  : 'Interested in acquiring a calligraphy artwork or bespoke commission of this poem?'}
            </span>
            <Link
              href={`/${locale}/shop`}
              className="font-bold text-[var(--primary)] hover:underline whitespace-nowrap"
            >
              {isFa
                ? 'گالری تملک آثار ←'
                : isFr
                  ? 'Boutique & Commandes →'
                  : 'Shop & Commissions →'}
            </Link>
          </div>
        </div>
      </div>
    </div>
  );
}
