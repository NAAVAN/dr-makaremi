'use client';

import React, { Suspense, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { Search, Images, Layers, Sparkles, Mic } from 'lucide-react';
import { IIIFDeepZoomViewer } from './IIIFDeepZoomViewer';
import { ArtworkVoiceGuidePlayer } from './ArtworkVoiceGuidePlayer';
import { InlineWorkAcquisitionBar } from '@/components/commerce/InlineWorkAcquisitionBar';
import { resolveProxiedMediaUrl } from '@/lib/media-url';
import type { Artwork, CommerceCatalogItem, Locale } from '@makaremi/shared';

interface ArtworksVaultShowcaseProps {
  artworks: Artwork[];
  commerceProducts?: CommerceCatalogItem[];
  locale: Locale;
}

function ArtworksVaultShowcaseInner({ artworks, commerceProducts = [], locale }: ArtworksVaultShowcaseProps) {
  const isFa = locale === 'fa';
  const isFr = locale === 'fr';
  const tx = (fa: string, fr: string, en: string) => (isFa ? fa : isFr ? fr : en);
  const searchParams = useSearchParams();
  const [query, setQuery] = useState('');
  const [onlyWithVoice, setOnlyWithVoice] = useState(false);
  const [selectedArtworkId, setSelectedArtworkId] = useState<string>(artworks[0]?.id || '');
  const [selectedImageUrl, setSelectedImageUrl] = useState<string | null>(
    artworks[0]?.image_url || artworks[0]?.gallery_images?.[0]?.url || null
  );

  // Read ?series=<slug> to open the exact artwork collection directly inside the IIIF stage
  useEffect(() => {
    const seriesSlug = searchParams.get('series');
    if (!seriesSlug) return;
    const match = artworks.find(
      (a) => a.slug === seriesSlug || a.legacy_wp_slug === seriesSlug
    );
    if (match) {
      setSelectedArtworkId(match.id);
      setSelectedImageUrl(match.image_url || match.gallery_images?.[0]?.url || null);
      const stage = document.getElementById('iiif-stage');
      if (stage) {
        setTimeout(() => stage.scrollIntoView({ behavior: 'smooth', block: 'start' }), 100);
      }
    }
  }, [searchParams, artworks]);

  const totalVoiceEnabledSeries = useMemo(
    () => artworks.filter((a) => (a.voice_messages?.length || 0) > 0).length,
    [artworks]
  );

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return artworks.filter((a) => {
      if (onlyWithVoice && !(a.voice_messages && a.voice_messages.length > 0)) return false;
      if (!q) return true;
      const allText = (a.translations || [])
        .map((t) => `${t.title || ''} ${t.description_markdown || ''}`)
        .join(' ')
        .toLowerCase();
      return allText.includes(q);
    });
  }, [artworks, query, onlyWithVoice]);

  const activeArtwork =
    artworks.find((a) => a.id === selectedArtworkId) || filtered[0] || artworks[0];
  const activeTrans =
    activeArtwork?.translations?.find((t) => t.languages_code.startsWith(locale)) ||
    activeArtwork?.translations?.[0];

  const activeImages = activeArtwork?.gallery_images || [];
  const viewerImage = selectedImageUrl || activeArtwork?.image_url || activeImages[0]?.url || null;
  const activePlate = activeImages.find((img) => img.url === viewerImage) || activeImages[0] || null;

  const selectArtwork = (art: Artwork) => {
    setSelectedArtworkId(art.id);
    setSelectedImageUrl(art.image_url || art.gallery_images?.[0]?.url || null);
    const stage = document.getElementById('iiif-stage');
    if (stage) {
      stage.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  };

  return (
    <div id="iiif-stage" className="space-y-8 scroll-mt-28">
      {/* Interactive Museum Deep-Zoom Stage */}
      {activeArtwork && (
        <div className="space-y-4">
          <IIIFDeepZoomViewer
            imageId={activeArtwork.iiif_image_id}
            imageUrl={viewerImage}
            title={activeTrans?.title || activeArtwork.slug}
            medium={activeArtwork.medium}
            dimensions={activeArtwork.dimensions}
            locale={locale}
          />

          {/* Professor's Voice Guide Player (Series-level or Plate-specific with Cross-Gallery DAM inheritance) */}
          {activeArtwork.voice_messages && activeArtwork.voice_messages.length > 0 && (
            <ArtworkVoiceGuidePlayer
              messages={activeArtwork.voice_messages}
              activePlateId={activePlate ? String(activePlate.id) : null}
              activePlateUrl={viewerImage}
              activePhotoAssetId={activePlate?.photo_asset_id || null}
              artworkTitle={activeTrans?.title || activeArtwork.slug}
              locale={locale}
            />
          )}

          {/* Selected Series Description & Multi-Canvas Strip */}
          <div className="p-5 rounded-2xl bg-[var(--surface-sunken)] border border-[var(--border-subtle)] space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-lg font-bold text-[var(--foreground)]">
                {activeTrans?.title || activeArtwork.slug}
              </h3>
              <span className="text-xs font-mono tabular-nums text-[var(--foreground-muted)]">
                {activeArtwork.year} • {activeImages.length}{' '}
                {tx('تصویر در این مجموعه', 'images dans cette série', 'plates in this series')}
              </span>
            </div>

            {activeTrans?.description_markdown && (
              <p className="text-xs text-[var(--foreground-muted)] leading-relaxed whitespace-pre-line">
                {activeTrans.description_markdown.slice(0, 600)}
              </p>
            )}

            {activeImages.length > 1 && (
              <div className="flex items-center gap-2.5 overflow-x-auto pb-2">
                {activeImages.map((img, i) => {
                  const plateHasVoice = Boolean(
                    activeArtwork.voice_messages?.some(
                      (m) =>
                        (img.photo_asset_id && m.photoAssetId === img.photo_asset_id) ||
                        String(m.plateId) === String(img.id) ||
                        m.plateImageUrl === img.url
                    )
                  );
                  return (
                    <button
                      key={`${img.id}-${i}`}
                      type="button"
                      onClick={() => setSelectedImageUrl(img.url)}
                      className={`relative shrink-0 w-20 h-20 rounded-xl overflow-hidden border-2 transition-all cursor-pointer ${
                        viewerImage === img.url
                          ? 'border-[var(--primary)] scale-105'
                          : 'border-transparent opacity-75 hover:opacity-100'
                      }`}
                    >
                      <img
                        src={resolveProxiedMediaUrl(img.url, 'art', img.alt || img.title) || img.url}
                        alt={img.alt || img.title}
                        loading="lazy"
                        decoding="async"
                        className="w-full h-full object-cover"
                      />
                      {plateHasVoice && (
                        <span
                          title={tx('دارای پیام صوتی استاد', 'Message vocal de l’artiste', 'Artist voice message')}
                          className="absolute top-1 end-1 w-5 h-5 rounded-full bg-amber-500 text-white flex items-center justify-center shadow"
                        >
                          <Mic size={11} />
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>
            )}
          </div>

          {/* Contextual Museum Acquisition Panel for Active Series */}
          {(() => {
            const matched = commerceProducts.filter((p) => p.slug === activeArtwork.slug);
            if (matched.length > 0) {
              return (
                <InlineWorkAcquisitionBar
                  products={matched}
                  locale={locale}
                  heading={tx(
                    `تملک اثر اصل یا چاپ موزه‌ای از مجموعه «${activeTrans?.title || activeArtwork.slug}»`,
                    `Acquisition (Œuvre originale / Tirage Fine Art) — ${activeTrans?.title || activeArtwork.slug}`,
                    `Acquire Original or Fine Art Print — ${activeTrans?.title || activeArtwork.slug}`
                  )}
                  compact
                />
              );
            }
            return (
              <div className="p-4 rounded-2xl bg-[var(--surface-card)] border border-[var(--border-subtle)] flex flex-wrap items-center justify-between gap-3 text-xs">
                <div className="flex items-center gap-2 text-[var(--foreground-muted)]">
                  <Sparkles size={14} className="text-amber-600 shrink-0" />
                  <span>
                    {tx(
                      'علاقه‌مند به تملک اثر اصل یا سفارش چاپ موزه‌ای شماره‌دار از این مجموعه هستید؟',
                      'Intéressé par l’acquisition d’une œuvre originale ou d’un tirage Fine Art de cette série ?',
                      'Interested in acquiring an original piece or numbered Fine Art print from this series?'
                    )}
                  </span>
                </div>
                <Link
                  href={`/${locale}/shop`}
                  className="px-3.5 py-1.5 rounded-xl bg-[var(--primary)] text-[var(--primary-foreground)] font-bold whitespace-nowrap"
                >
                  {tx('مشاهده آثار قابل تملک در فروشگاه ←', 'Voir la Boutique & Éditions →', 'Browse Shop & Editions →')}
                </Link>
              </div>
            );
          })()}
        </div>
      )}

      {/* Searchable Complete Catalogue of All Canonical Bilingual Artwork Galleries */}
      <div className="space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="inline-flex items-center gap-2 text-xs font-mono text-[var(--primary)] font-bold">
            <Layers size={15} />
            <span>
              {tx(
                `گنجینه کامل ${artworks.length} مجموعه تابلو و نقاشی‌خط`,
                `Catalogue complet (${artworks.length} séries de tableaux)`,
                `Complete Catalogue (${artworks.length} Calligraphic Series)`
              )}
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-2 w-full sm:w-auto">
            {totalVoiceEnabledSeries > 0 && (
              <button
                type="button"
                aria-pressed={onlyWithVoice}
                onClick={() => setOnlyWithVoice((v) => !v)}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold border transition-colors cursor-pointer ${
                  onlyWithVoice
                    ? 'bg-amber-600 text-white border-amber-600'
                    : 'bg-[var(--surface-card)] text-amber-800 dark:text-amber-300 border-amber-500/40 hover:border-amber-500'
                }`}
              >
                <Mic size={13} />
                <span>
                  {tx(
                    `دارای پیام صوتی استاد (${totalVoiceEnabledSeries})`,
                    `Avec voix de l’artiste (${totalVoiceEnabledSeries})`,
                    `With Artist Voice (${totalVoiceEnabledSeries})`
                  )}
                </span>
              </button>
            )}
            <div className="relative flex-1 sm:w-72">
              <Search
                size={14}
                className="absolute top-1/2 -translate-y-1/2 start-3 text-[var(--foreground-muted)] pointer-events-none"
              />
              <input
                type="search"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder={tx('فیلتر عنوان تابلو یا مجموعه...', 'Filtrer les tableaux...', 'Filter artworks or series...')}
                aria-label={tx('فیلتر گالری آثار', 'Filtrer les œuvres', 'Filter artworks')}
                className="w-full ps-9 pe-3 py-1.5 rounded-xl bg-[var(--surface-card)] border border-[var(--border-subtle)] text-xs text-[var(--foreground)] focus:outline-none focus:border-[var(--primary)]"
              />
            </div>
          </div>
        </div>

        {filtered.length === 0 ? (
          <div
            role="status"
            className="p-8 rounded-2xl bg-[var(--surface-sunken)] border border-[var(--border-subtle)] text-center space-y-3"
          >
            <p className="text-sm font-bold text-[var(--foreground)]">
              {tx('تابلویی مطابق جستجوی شما یافت نشد.', 'Aucune œuvre trouvée.', 'No artworks matched your filter.')}
            </p>
            <button
              type="button"
              onClick={() => setQuery('')}
              className="px-4 py-2 rounded-xl text-xs font-bold bg-[var(--primary)] text-[var(--primary-foreground)] cursor-pointer"
            >
              {tx('نمایش همه تابلوها', 'Tout afficher', 'Show all artworks')}
            </button>
          </div>
        ) : (
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-4">
            {filtered.map((art) => {
              const tr =
                art.translations?.find((t) => t.languages_code.startsWith(locale)) ||
                art.translations?.[0];
              const isSelected = activeArtwork?.id === art.id;
              const thumb = resolveProxiedMediaUrl(
                art.image_url || art.gallery_images?.[0]?.url,
                'art',
                tr?.title || art.slug
              );

              return (
                <button
                  key={art.id}
                  type="button"
                  onClick={() => selectArtwork(art)}
                  className={`text-start min-w-0 rounded-2xl overflow-hidden border transition-all cursor-pointer flex flex-col justify-between bg-[var(--surface-card)] ${isSelected
                    ? 'border-[var(--primary)] ring-2 ring-[var(--primary)]/20 shadow-lg'
                    : 'border-[var(--border-subtle)] hover:shadow-md'
                    }`}
                >
                  <div className="aspect-[4/3] w-full bg-[var(--surface-sunken)] overflow-hidden relative">
                    {thumb ? (
                      <img
                        src={thumb}
                        alt={tr?.title || art.slug}
                        loading="lazy"
                        decoding="async"
                        className="w-full h-full object-cover"
                      />
                    ) : (
                      <div className="w-full h-full flex items-center justify-center text-[var(--foreground-muted)]">
                        <Images size={24} />
                      </div>
                    )}
                    {(art.gallery_images?.length || 0) > 0 && (
                      <span className="absolute bottom-2 end-2 px-2 py-0.5 rounded-md bg-black/70 text-white text-[10px] font-mono tabular-nums">
                        {art.gallery_images?.length}
                      </span>
                    )}
                    {art.voice_messages && art.voice_messages.length > 0 && (
                      <span className="absolute top-2 start-2 inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-amber-600/95 text-white text-[10px] font-bold shadow">
                        <Mic size={10} />
                        <span>{tx('صدای استاد', 'Voix', 'Voice')}</span>
                      </span>
                    )}
                  </div>

                  <div className="p-3 space-y-1 min-w-0 w-full">
                    <h4 className="text-xs font-bold text-[var(--foreground)] line-clamp-2 leading-snug break-words">
                      {tr?.title || art.slug}
                    </h4>
                    <span className="text-[10px] font-mono tabular-nums text-[var(--foreground-muted)] block">
                      {art.year} • {art.gallery_images?.length || 0} {tx('اثر', 'œuvres', 'works')}
                    </span>
                  </div>
                </button>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}

export function ArtworksVaultShowcase(props: ArtworksVaultShowcaseProps) {
  return (
    <Suspense
      fallback={
        <div className="p-8 rounded-2xl bg-[var(--surface-sunken)] border border-[var(--border-subtle)] text-center text-xs text-[var(--foreground-muted)]">
          Loading IIIF Museum Showcase...
        </div>
      }
    >
      <ArtworksVaultShowcaseInner {...props} />
    </Suspense>
  );
}
