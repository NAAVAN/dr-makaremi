'use client';

import React, { useEffect, useState } from 'react';
import {
  RotateCw,
  BookOpen,
  Pause,
  Play,
  Sparkles,
  ArrowLeft,
  ArrowRight,
  ArrowUp,
  ArrowDown,
  RefreshCw,
  Layers,
  ZoomIn,
  X,
} from 'lucide-react';
import { getBookStudioProfile } from '@/lib/legacy-heritage';
import { resolveBookAttribution } from '@/lib/books/book-attribution';
import {
  getBookPhysicalSpec,
  computePaperbackSpineMm,
  computePaperbackSpinePx,
  computeSpineFontSizePx,
} from '@/lib/books/book-spine-specs';
import type { Book, BookTranslation, Locale } from '@makaremi/shared';

interface Book3DShowcaseProps {
  book: Book;
  translation?: BookTranslation;
  locale: Locale;
}

type CameraPose = 'isometric' | 'front' | 'spine' | 'back';
type MotionMode = 'slow' | 'turntable' | 'paused';

export function Book3DShowcase({ book, translation, locale }: Book3DShowcaseProps) {
  const profile = getBookStudioProfile(book.slug, book.page_count || 240, book.pillar, book.genre_key);
  const isFa = locale === 'fa';
  const isFr = locale === 'fr';
  const tx = (fa: string, fr: string, en: string) => (isFa ? fa : isFr ? fr : en);

  const editions = book.editions && book.editions.length > 0 ? book.editions : null;
  const [activeEditionId, setActiveEditionId] = useState<string | null>(editions?.[0]?.id || null);
  const [pose, setPose] = useState<CameraPose>('isometric');
  const [coverOpen, setCoverOpen] = useState(false);
  // Default museum stand animation: ultra-slow graceful 360° pedestal rotation (44s/rev)
  const [motionMode, setMotionMode] = useState<MotionMode>('slow');
  const [manualOffset, setManualOffset] = useState<{ rx: number; ry: number }>({ rx: 0, ry: 0 });
  const [hoverOffset, setHoverOffset] = useState<{ rx: number; ry: number } | null>(null);
  const [lightboxOpen, setLightboxOpen] = useState(false);
  const [lightboxSide, setLightboxSide] = useState<'front' | 'back'>('front');

  useEffect(() => {
    setActiveEditionId(book.editions?.[0]?.id || null);
    setCoverOpen(false);
    setPose('isometric');
    setManualOffset({ rx: 0, ry: 0 });
  }, [book.slug, book.editions]);

  useEffect(() => {
    if (!lightboxOpen) return;
    const onKeyDown = (ev: KeyboardEvent) => {
      if (ev.key === 'Escape') setLightboxOpen(false);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [lightboxOpen]);

  const activeEdition = editions?.find((e) => e.id === activeEditionId) || editions?.[0] || null;
  const physicalSpec = getBookPhysicalSpec(book, activeEdition);
  const isRtlBook = physicalSpec.direction === 'rtl';

  const activeFrontUrl = activeEdition
    ? activeEdition.front_cover_url ?? null
    : book.cover_image_url ?? null;
  const activeBackUrl = activeEdition
    ? activeEdition.back_cover_url ?? null
    : book.back_cover_url ?? null;
  const activeSpineUrl = activeEdition
    ? activeEdition.spine_image_url ?? book.spine_image_url ?? null
    : book.spine_image_url ?? null;
  const activeHasRealSpine = activeEdition
    ? Boolean(activeEdition.has_real_spine)
    : Boolean(book.has_real_spine);

  const title = translation?.title || book.slug;
  const subtitle = translation?.subtitle || '';
  const publisher =
    activeEdition?.publisher_name ||
    translation?.publisher_name ||
    tx('انتشارات رسمی', 'Édition originale', 'Original Edition');
  const pubYear = activeEdition?.publication_year || book.publication_year;
  const isbn13 =
    activeEdition?.isbn_13 !== undefined ? activeEdition.isbn_13 : book.isbn_13;
  const pageCount = book.page_count || 240;
  const perVolumePages = physicalSpec.perVolumePages || pageCount;

  const displayCreatorName = resolveBookAttribution(book, locale).displayName;

  // Flush thin paperback (شومیز) physics: 0.6mm laminated cover stock, 0px overhang (flush with trimmed pages)
  const effectiveSpineMm = computePaperbackSpineMm(
    perVolumePages,
    profile.paperGsm,
    profile.bulkFactor
  );
  const spinePx = computePaperbackSpinePx(effectiveSpineMm);
  const halfSpine = spinePx / 2;
  // Razor-thin paperback cover skin (~0.6px per side -> pages sit flush right behind the thin card cover)
  const paperBlockDepth = Math.max(9.5, spinePx - 1.2);
  const halfPaperDepth = paperBlockDepth / 2;

  const aspectRatio = profile.widthMm / Math.max(1, profile.heightMm);
  const isLandscape = aspectRatio > 1.05;
  const bookW = isLandscape ? 296 : Math.round(Math.max(222, Math.min(256, 368 * aspectRatio)));
  const bookH = isLandscape ? Math.round(bookW / aspectRatio) : 368;

  // Authoritative physical spine typography (native publication language, zero overflow, adaptive font size)
  const spineDisplayText = physicalSpec.spineAuthor
    ? `${physicalSpec.spineTitle} • ${physicalSpec.spineAuthor}`
    : physicalSpec.spineTitle;
  const spineFontPx = computeSpineFontSizePx(
    spinePx,
    bookH,
    spineDisplayText,
    physicalSpec.physicalLang
  );
  const isLightSpine = physicalSpec.spineTone === 'light';
  const spineTextColor = isLightSpine ? '#191816' : '#FAF5E8';
  const spineTextShadow = isLightSpine
    ? '0 0.5px 0 rgba(255,255,255,0.45)'
    : '0 1px 2px rgba(0,0,0,0.55)';
  // Reading direction: Persian (Iran) & English read top-to-bottom; French reads bottom-to-top (rotate 180deg)
  const spineRotate180 = physicalSpec.physicalLang === 'fr';
  const spineLetterSpacing = physicalSpec.physicalLang === 'fa' ? '0px' : '0.025em';

  // Authentic physical synthetic cover content (prevents Persian text inside French LTR books)
  const synthetic = physicalSpec.syntheticCover;
  const coverTitleText = synthetic?.title || title;
  const coverSubtitleText = synthetic?.subtitle ?? subtitle;
  const coverAuthorText = synthetic?.author || displayCreatorName;
  const coverPublisherText = synthetic?.publisher || publisher;
  const coverGenreText = synthetic?.genreTag || profile.genreLabel[locale];
  const coverBackHeading =
    synthetic?.backHeading ||
    (physicalSpec.physicalLang === 'fa'
      ? 'دربارهٔ کتاب و چکیدهٔ اثر'
      : physicalSpec.physicalLang === 'fr'
        ? 'Quatrième de couverture'
        : 'Back Cover Synopsis');
  const coverBackSynopsis =
    synthetic?.backSynopsis ||
    translation?.synopsis ||
    (physicalSpec.physicalLang === 'fa'
      ? 'توضیحات اثر در دست تکمیل است.'
      : physicalSpec.physicalLang === 'fr'
        ? 'Présentation de l’ouvrage en cours de préparation.'
        : 'Synopsis currently in preparation.');
  const coverTrimLabel = synthetic?.trimLabel || profile.trimSizeLabel[locale];
  const coverPageUnit =
    physicalSpec.physicalLang === 'fa' ? 'ص' : physicalSpec.physicalLang === 'fr' ? 'p.' : 'pp.';

  const getBasePoseRotation = (): { rx: number; ry: number } => {
    switch (pose) {
      case 'front':
        return { rx: 3, ry: isRtlBook ? -4 : 4 };
      case 'spine':
        return { rx: 6, ry: isRtlBook ? -78 : 78 };
      case 'back':
        return { rx: 3, ry: 180 };
      case 'isometric':
      default:
        return { rx: 10, ry: isRtlBook ? -27 : 27 };
    }
  };

  const baseRot = getBasePoseRotation();
  const finalRx = baseRot.rx + manualOffset.rx + (hoverOffset ? hoverOffset.rx : 0);
  const finalRy = baseRot.ry + manualOffset.ry + (hoverOffset ? hoverOffset.ry : 0);

  const handleMouseMove = (e: React.MouseEvent<HTMLDivElement>) => {
    if (pose === 'back' || motionMode === 'turntable' || motionMode === 'slow') return;
    const rect = e.currentTarget.getBoundingClientRect();
    const x = e.clientX - rect.left - rect.width / 2;
    const y = e.clientY - rect.top - rect.height / 2;
    setHoverOffset({
      rx: Math.max(-14, Math.min(14, -(y / rect.height) * 22)),
      ry: Math.max(-24, Math.min(24, (x / rect.width) * 34)),
    });
  };

  const handleMouseLeave = () => {
    setHoverOffset(null);
  };

  const selectPose = (nextPose: CameraPose) => {
    setManualOffset({ rx: 0, ry: 0 });
    setHoverOffset(null);
    if (nextPose === 'back') {
      setCoverOpen(false);
    }
    setPose(nextPose);
  };

  const nudgeRotation = (dRx: number, dRy: number) => {
    setMotionMode('paused');
    setManualOffset((prev) => ({
      rx: Math.max(-35, Math.min(35, prev.rx + dRx)),
      ry: prev.ry + dRy,
    }));
  };

  // Automatically suspend rotation while reading Page 1 or viewing flat back/spine preset
  const effectivePaused =
    motionMode === 'paused' || coverOpen || pose === 'back' || pose === 'front' || pose === 'spine';

  const motionClass = effectivePaused
    ? 'book-3d-motion-paused'
    : motionMode === 'turntable'
      ? 'book-3d-motion-turntable'
      : 'book-3d-motion-slow-spin';

  const sliceCount = 22;
  const solidPaperSlices = Array.from({ length: sliceCount }, (_, i) => {
    const t = i / (sliceCount - 1);
    const zPos = -halfPaperDepth + t * paperBlockDepth;
    return { zPos, isEven: i % 2 === 0 };
  });

  const hasAnyRealCover = Boolean(activeFrontUrl || activeBackUrl);

  return (
    <div className="flex flex-col items-center select-none p-4 sm:p-6 space-y-4 w-full rounded-2xl bg-gradient-to-b from-[#131B19] via-[#101413] to-[#0A0C0C] border border-amber-500/20 text-stone-100 shadow-inner">
      {/* Subtle Top Museum Tag */}
      <div className="flex flex-wrap items-center justify-center gap-1.5 text-[11px]">
        <span className="px-2.5 py-1 rounded-full bg-amber-500/15 text-amber-200 border border-amber-500/30 font-bold">
          {profile.genreLabel[locale]}
        </span>
        <span className="px-2.5 py-1 rounded-full bg-white/10 text-stone-200 border border-white/15 font-bold">
          {isRtlBook
            ? tx('صحافی فارسی (RTL)', 'Reliure Persane (RTL)', 'Persian Binding (RTL)')
            : physicalSpec.physicalLang === 'en'
              ? tx('چاپ انگلیسی (LTR)', 'Édition Anglaise (LTR)', 'English Edition (LTR)')
              : tx('نسخهٔ اصلی فرانسوی (LTR)', 'Édition Française (LTR)', 'French Original (LTR)')}
        </span>
        <span className="px-2.5 py-1 rounded-full bg-white/10 text-stone-300 border border-white/10 font-mono font-bold tabular-nums">
          {tx(`شومیز ${effectiveSpineMm}mm`, `Broché ${effectiveSpineMm}mm`, `Paperback ${effectiveSpineMm}mm`)}
        </span>
      </div>

      {/* Multi-Edition / Publisher Switcher */}
      {editions && editions.length > 1 && (
        <div
          role="group"
          aria-label={tx('تغییر چاپ و ناشر کتاب', 'Choisir l’édition', 'Select Book Edition')}
          className="w-full max-w-sm rounded-2xl bg-amber-500/15 border border-amber-400/35 p-2 space-y-1.5 backdrop-blur-sm"
        >
          <div className="flex items-center justify-center gap-1.5 text-[10px] font-extrabold text-amber-200">
            <Layers size={12} />
            <span>
              {tx(
                'تغییر چاپ / ناشر روی استند سه‌بعدی:',
                'Changer d’édition / éditeur :',
                'Switch Edition / Publisher:'
              )}
            </span>
          </div>
          <div className="grid grid-cols-2 gap-1.5">
            {editions.map((ed) => {
              const isSelected = ed.id === activeEdition?.id;
              return (
                <button
                  key={ed.id}
                  type="button"
                  onClick={() => {
                    setActiveEditionId(ed.id);
                    setCoverOpen(false);
                    if (!ed.front_cover_url && ed.back_cover_url) {
                      setPose('back');
                    } else if (pose === 'back' && ed.front_cover_url && !ed.back_cover_url) {
                      setPose('isometric');
                    }
                  }}
                  aria-pressed={isSelected}
                  className={`px-2.5 py-1.5 rounded-xl text-[11px] font-bold transition-[background-color,border-color,transform] duration-150 ease-out active:scale-[0.97] cursor-pointer text-center leading-tight ${
                    isSelected
                      ? 'bg-amber-600 text-white shadow-sm border border-amber-400/60'
                      : 'bg-stone-900/70 text-stone-200 border border-white/15 hover:border-amber-400/50'
                  }`}
                >
                  {ed.label[locale]}
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* 3D Illuminated Museum Pedestal Stage */}
      <div
        className="relative w-full max-w-[320px] h-[420px] cursor-grab active:cursor-grabbing flex items-center justify-center"
        style={{ perspective: '1650px' }}
        onMouseMove={handleMouseMove}
        onMouseLeave={handleMouseLeave}
      >
        {/* Warm Overhead Museum Gallery Spotlight Halo */}
        <div
          className="absolute -top-6 left-1/2 -translate-x-1/2 w-64 h-64 rounded-full pointer-events-none blur-3xl opacity-55"
          style={{
            background:
              'radial-gradient(circle, rgba(245, 208, 130, 0.34) 0%, rgba(212, 175, 55, 0.10) 48%, transparent 72%)',
          }}
        />

        {/* Sculpted Museum Rotating Plinth Stand & Ambient Shadow */}
        <div className="absolute bottom-1 left-1/2 -translate-x-1/2 flex flex-col items-center pointer-events-none">
          <div
            className="w-56 h-8 rounded-full bg-black/60 blur-lg transition-transform duration-700"
            style={{
              transform: coverOpen ? 'scaleX(1.35)' : 'scaleX(1)',
              animation: !effectivePaused ? 'bookPedestalShadow 6.5s ease-in-out infinite' : 'none',
            }}
          />
          <div
            className="-mt-4 w-64 h-9 rounded-[100%] border border-amber-400/35 shadow-[0_12px_30px_rgba(0,0,0,0.65)]"
            style={{
              background:
                'radial-gradient(ellipse at 50% 35%, rgba(212,175,55,0.22) 0%, rgba(36,34,31,0.92) 55%, rgba(15,14,13,0.98) 100%)',
            }}
          >
            <div className="w-[84%] h-[58%] mx-auto mt-1 rounded-[100%] border border-amber-300/20" />
          </div>
        </div>

        {/* OUTER 3D MOTION RIG */}
        <div
          className={`relative -mt-4 ${motionClass}`}
          style={{ width: `${bookW}px`, height: `${bookH}px` }}
        >
          {/* INNER 3D POSE RIG */}
          <div
            className="relative w-full h-full transition-transform duration-700 ease-out"
            style={{
              transformStyle: 'preserve-3d',
              transform: `rotateX(${finalRx}deg) rotateY(${finalRy}deg)`,
            }}
          >
            {/* 0. FLUSH 22-LAYER SOLID PAPER BLOCK CORE (0px hardcover overhang — guillotine-trimmed paperback) */}
            {solidPaperSlices.map((slice, idx) => (
              <div
                key={idx}
                className="absolute inset-0 pointer-events-none"
                style={{
                  backgroundColor: slice.isEven ? '#FAF7F0' : '#EFE9D8',
                  border: '0.5px solid #E5DEC9',
                  transform: `translateZ(${slice.zPos.toFixed(2)}px)`,
                }}
              />
            ))}

            {/* 1. INTERIOR PAGE 1: FORMAL TITLE PAGE (flush with cover) */}
            <div
              className="absolute inset-0 p-5 flex flex-col justify-between text-center border border-stone-300/70 shadow-inner"
              dir={isRtlBook ? 'rtl' : 'ltr'}
              style={{
                backgroundColor: '#FCFBF7',
                color: '#1C1917',
                transform: `translateZ(${(halfPaperDepth + 0.15).toFixed(2)}px)`,
              }}
            >
              <div className="border-b border-stone-300/80 pb-2 flex items-center justify-between text-[9px] text-stone-500 font-bold">
                <span>{tx('صفحه ۱ (صفحه عنوان داخلی)', 'Page 1 (Page de titre)', 'Page 1 (Title Page)')}</span>
                <span>{pubYear}</span>
              </div>

              <div className="my-auto space-y-2.5 px-2">
                <div className="w-8 h-8 mx-auto rounded-full border border-amber-700/40 flex items-center justify-center text-amber-800 text-xs">
                  ✦
                </div>
                <p className="text-[10px] font-bold text-amber-900 tracking-wide line-clamp-1">
                  {displayCreatorName}
                </p>
                <h3 className="text-sm sm:text-base font-black text-stone-900 leading-snug line-clamp-3">
                  {title}
                </h3>
                {subtitle && (
                  <p className="text-[10px] text-stone-600 leading-relaxed line-clamp-2">
                    {subtitle}
                  </p>
                )}
                <div className="w-12 h-px bg-amber-700/40 mx-auto my-2" />
                <p className="text-[9px] text-stone-500 italic leading-relaxed line-clamp-2">
                  {profile.dedicationText[locale]}
                </p>
              </div>

              <div className="border-t border-stone-300/80 pt-2 text-[9px] text-stone-600 space-y-0.5">
                <p className="font-bold truncate">{publisher}</p>
                <p className="text-[8px] opacity-75">
                  {tx(`صفحه ۱ از ${pageCount}`, `Page 1 / ${pageCount}`, `Page 1 of ${pageCount}`)}
                </p>
              </div>
            </div>

            {/* 2. HINGED THIN PAPERBACK FRONT COVER (flush 0px overhang, softcover score crease) */}
            <div
              className="absolute inset-0 shadow-2xl transition-transform duration-1000 ease-in-out"
              style={{
                transformStyle: 'preserve-3d',
                transformOrigin: isRtlBook ? 'right center' : 'left center',
                transform: `translateZ(${halfSpine.toFixed(2)}px) rotateY(${
                  coverOpen ? (isRtlBook ? 142 : -142) : 0
                }deg)`,
              }}
            >
              {/* Front Cover Outer Face */}
              {activeFrontUrl ? (
                <div
                  className={`absolute inset-0 ${isRtlBook ? 'rounded-s-[1px]' : 'rounded-e-[1px]'} overflow-hidden bg-stone-900`}
                  style={{
                    backfaceVisibility: 'hidden',
                    WebkitBackfaceVisibility: 'hidden',
                    transform: 'translateZ(0.25px)',
                    boxShadow: 'inset 0 0 0 0.5px rgba(255,255,255,0.16)',
                  }}
                >
                  <img
                    src={activeFrontUrl}
                    alt={title}
                    className="w-full h-full object-fill select-none pointer-events-none"
                    draggable={false}
                  />
                  {/* Delicate Softcover Hinge Score Groove & Satin Paper Sheen */}
                  <div
                    className="absolute inset-0 pointer-events-none"
                    style={{
                      background: isRtlBook
                        ? 'linear-gradient(to left, rgba(0,0,0,0.22) 0%, rgba(0,0,0,0.06) 1.6%, rgba(255,255,255,0.18) 2.2%, rgba(0,0,0,0.14) 2.9%, transparent 5.5%, rgba(255,255,255,0.03) 55%, rgba(0,0,0,0.08) 100%)'
                        : 'linear-gradient(to right, rgba(0,0,0,0.22) 0%, rgba(0,0,0,0.06) 1.6%, rgba(255,255,255,0.18) 2.2%, rgba(0,0,0,0.14) 2.9%, transparent 5.5%, rgba(255,255,255,0.03) 55%, rgba(0,0,0,0.08) 100%)',
                    }}
                  />
                </div>
              ) : (
                <div
                  className={`absolute inset-0 ${isRtlBook ? 'rounded-s-[1px]' : 'rounded-e-[1px]'} p-6 flex flex-col justify-between text-white`}
                  style={{
                    backfaceVisibility: 'hidden',
                    WebkitBackfaceVisibility: 'hidden',
                    transform: 'translateZ(0.25px)',
                    background: `linear-gradient(145deg, ${profile.coverPalette.frontBg} 0%, ${profile.coverPalette.frontSecondary} 100%)`,
                    border: `0.5px solid ${profile.coverPalette.borderFrame}`,
                  }}
                >
                  <div
                    className="absolute inset-3 pointer-events-none rounded-[1px]"
                    style={{ border: `1px solid ${profile.coverPalette.borderFrame}` }}
                  />
                  {/* Subtle softcover hinge groove */}
                  <div
                    className="absolute inset-0 pointer-events-none"
                    style={{
                      background: isRtlBook
                        ? 'linear-gradient(to left, rgba(0,0,0,0.20) 0%, rgba(255,255,255,0.14) 2.2%, rgba(0,0,0,0.12) 3%, transparent 6%)'
                        : 'linear-gradient(to right, rgba(0,0,0,0.20) 0%, rgba(255,255,255,0.14) 2.2%, rgba(0,0,0,0.12) 3%, transparent 6%)',
                    }}
                  />

                  <div className="relative z-10 space-y-2.5" dir={physicalSpec.direction}>
                    <div className="flex items-center justify-between text-[9px] font-bold uppercase tracking-wider opacity-85">
                      <span style={{ color: profile.coverPalette.accentGold }}>
                        {coverGenreText}
                      </span>
                      <span>{pubYear}</span>
                    </div>

                    <h2 className="text-lg sm:text-xl font-black leading-snug line-clamp-3 pt-1">
                      {coverTitleText}
                    </h2>

                    {coverSubtitleText && (
                      <p className="text-[11px] opacity-85 leading-relaxed line-clamp-2">
                        {coverSubtitleText}
                      </p>
                    )}
                  </div>

                  <div className="relative z-10 my-auto flex justify-center">
                    <div
                      className="w-16 h-16 rounded-full flex items-center justify-center border shadow-inner"
                      style={{
                        borderColor: profile.coverPalette.borderFrame,
                        background:
                          'radial-gradient(circle, rgba(212,175,55,0.22) 0%, transparent 70%)',
                      }}
                    >
                      <Sparkles size={22} style={{ color: profile.coverPalette.accentGold }} />
                    </div>
                  </div>

                  <div
                    className="relative z-10 border-t pt-3 space-y-1"
                    style={{ borderColor: profile.coverPalette.borderFrame }}
                    dir={physicalSpec.direction}
                  >
                    <p
                      className="text-xs font-bold truncate"
                      style={{ color: profile.coverPalette.accentGold }}
                    >
                      {coverAuthorText}
                    </p>
                    <p className="text-[10px] opacity-85 truncate">{coverPublisherText}</p>
                    {isbn13 && <p className="text-[9px] opacity-65">{isbn13}</p>}
                  </div>
                </div>
              )}

              {/* Thin Laminated Paperback Inner Front Surface */}
              <div
                className="absolute inset-0"
                style={{
                  backfaceVisibility: 'hidden',
                  WebkitBackfaceVisibility: 'hidden',
                  transform: 'rotateY(180deg) translateZ(0.25px)',
                  backgroundColor: '#FCFBF8',
                  border: '0.5px solid rgba(0,0,0,0.10)',
                  boxShadow: isRtlBook
                    ? 'inset 10px 0 14px -8px rgba(0,0,0,0.10)'
                    : 'inset -10px 0 14px -8px rgba(0,0,0,0.10)',
                }}
              />
            </div>

            {/* 3. FLUSH PAPERBACK SPINE (native book language, adaptive font size, 0px overflow) */}
            <div
              className="absolute top-0 bottom-0 flex items-center justify-center overflow-hidden"
              style={{
                width: `${spinePx}px`,
                transformOrigin: 'center center',
                ...(isRtlBook
                  ? {
                      right: `-${halfSpine.toFixed(2)}px`,
                      transform: 'rotateY(90deg)',
                    }
                  : {
                      left: `-${halfSpine.toFixed(2)}px`,
                      transform: 'rotateY(-90deg)',
                    }),
                backgroundColor: physicalSpec.spineBgHex || profile.coverPalette.spineBg,
              }}
            >
              {activeHasRealSpine && activeSpineUrl ? (
                <>
                  <img
                    src={activeSpineUrl}
                    alt=""
                    className="w-full h-full object-fill select-none pointer-events-none"
                    draggable={false}
                  />
                  <div
                    className="absolute inset-0 pointer-events-none"
                    style={{
                      background:
                        'linear-gradient(to right, rgba(0,0,0,0.16) 0%, rgba(255,255,255,0.06) 45%, rgba(0,0,0,0.16) 100%)',
                    }}
                  />
                </>
              ) : (
                <>
                  {activeSpineUrl && (
                    <img
                      src={activeSpineUrl}
                      alt=""
                      className="absolute inset-0 w-full h-full object-fill select-none pointer-events-none"
                      draggable={false}
                    />
                  )}
                  {/* Subtle cylindrical paperback paper sheen (NO dark muddying overlay!) */}
                  <div
                    className="absolute inset-0 pointer-events-none"
                    style={{
                      background:
                        'linear-gradient(to right, rgba(0,0,0,0.14) 0%, rgba(255,255,255,0.09) 38%, rgba(255,255,255,0.04) 62%, rgba(0,0,0,0.16) 100%)',
                    }}
                  />
                  <div
                    className="relative z-10 w-full h-full flex items-center justify-center py-2.5 overflow-hidden"
                    dir={physicalSpec.direction}
                  >
                    <span
                      className="font-bold whitespace-nowrap overflow-hidden text-ellipsis select-none"
                      style={{
                        writingMode: 'vertical-rl',
                        transform: spineRotate180 ? 'rotate(180deg)' : 'none',
                        fontSize: `${spineFontPx}px`,
                        lineHeight: 1.05,
                        letterSpacing: spineLetterSpacing,
                        maxHeight: `${bookH - 18}px`,
                        color: spineTextColor,
                        textShadow: spineTextShadow,
                      }}
                    >
                      {spineDisplayText}
                    </span>
                  </div>
                </>
              )}
            </div>

            {/* 4. FLUSH FORE-EDGE PAPER STACK (0px overhang — exact match to paperback cover height) */}
            <div
              className="absolute top-0 bottom-0"
              style={{
                width: `${paperBlockDepth.toFixed(2)}px`,
                transformOrigin: 'center center',
                ...(isRtlBook
                  ? {
                      left: `-${halfPaperDepth.toFixed(2)}px`,
                      transform: 'rotateY(-90deg)',
                    }
                  : {
                      right: `-${halfPaperDepth.toFixed(2)}px`,
                      transform: 'rotateY(90deg)',
                    }),
                background:
                  'repeating-linear-gradient(90deg, #FBF9F4 0px, #FBF9F4 1.2px, #E3DAC6 1.2px, #E3DAC6 2.4px)',
                boxShadow: 'inset 0 0 6px rgba(0,0,0,0.12)',
                border: '0.5px solid #DED5BF',
              }}
            />

            {/* 5A. FLUSH TOP PAPER BLOCK EDGE (0px overhang) */}
            <div
              className="absolute left-0 right-0"
              style={{
                height: `${paperBlockDepth.toFixed(2)}px`,
                top: `-${halfPaperDepth.toFixed(2)}px`,
                transformOrigin: 'center center',
                transform: 'rotateX(90deg)',
                background:
                  'repeating-linear-gradient(0deg, #FBF9F4 0px, #FBF9F4 1.2px, #E3DAC6 1.2px, #E3DAC6 2.4px)',
                boxShadow: 'inset 0 0 6px rgba(0,0,0,0.11)',
                border: '0.5px solid #DED5BF',
              }}
            />

            {/* 5B. FLUSH BOTTOM PAPER BLOCK EDGE (0px overhang) */}
            <div
              className="absolute left-0 right-0"
              style={{
                height: `${paperBlockDepth.toFixed(2)}px`,
                bottom: `-${halfPaperDepth.toFixed(2)}px`,
                transformOrigin: 'center center',
                transform: 'rotateX(90deg)',
                background:
                  'repeating-linear-gradient(0deg, #F6F2E7 0px, #F6F2E7 1.2px, #DDD3BC 1.2px, #DDD3BC 2.4px)',
                boxShadow: 'inset 0 0 8px rgba(0,0,0,0.14)',
                border: '0.5px solid #D7CDB5',
              }}
            />

            {/* 6. THIN FLUSH PAPERBACK BACK COVER */}
            <div
              className="absolute inset-0"
              style={{
                transformStyle: 'preserve-3d',
                transform: `translateZ(-${halfSpine.toFixed(2)}px)`,
              }}
            >
              {/* Inner white surface of back cover (backface-hidden to eliminate any Z-fighting) */}
              <div
                className="absolute inset-0"
                style={{
                  backfaceVisibility: 'hidden',
                  WebkitBackfaceVisibility: 'hidden',
                  transform: 'translateZ(0.1px)',
                  backgroundColor: '#FCFBF8',
                  border: '0.5px solid rgba(0,0,0,0.10)',
                }}
              />

              {activeBackUrl ? (
                <div
                  className={`absolute inset-0 ${isRtlBook ? 'rounded-e-[1px]' : 'rounded-s-[1px]'} overflow-hidden shadow-2xl bg-stone-900`}
                  style={{
                    backfaceVisibility: 'hidden',
                    WebkitBackfaceVisibility: 'hidden',
                    transform: 'rotateY(180deg) translateZ(0.25px)',
                    boxShadow: 'inset 0 0 0 0.5px rgba(255,255,255,0.16)',
                  }}
                >
                  <img
                    src={activeBackUrl}
                    alt={`${title} — ${tx('پشت جلد', 'Quatrième de couverture', 'Back Cover')}`}
                    className="w-full h-full object-fill select-none pointer-events-none"
                    draggable={false}
                  />
                  <div
                    className="absolute inset-0 pointer-events-none"
                    style={{
                      background: isRtlBook
                        ? 'linear-gradient(to right, rgba(0,0,0,0.20) 0%, rgba(255,255,255,0.14) 2.2%, rgba(0,0,0,0.10) 3%, transparent 6%, rgba(0,0,0,0.08) 100%)'
                        : 'linear-gradient(to left, rgba(0,0,0,0.20) 0%, rgba(255,255,255,0.14) 2.2%, rgba(0,0,0,0.10) 3%, transparent 6%, rgba(0,0,0,0.08) 100%)',
                    }}
                  />
                </div>
              ) : (
                <div
                  className={`absolute inset-0 ${isRtlBook ? 'rounded-e-[1px]' : 'rounded-s-[1px]'} p-6 shadow-2xl flex flex-col justify-between text-white`}
                  style={{
                    backfaceVisibility: 'hidden',
                    WebkitBackfaceVisibility: 'hidden',
                    transform: 'rotateY(180deg) translateZ(0.25px)',
                    backgroundColor: profile.coverPalette.backBg,
                    border: `0.5px solid ${profile.coverPalette.borderFrame}`,
                  }}
                  dir={physicalSpec.direction}
                >
                  <div className="space-y-3">
                    <span
                      className="text-[10px] tracking-wider uppercase font-bold block"
                      style={{ color: profile.coverPalette.accentGold }}
                    >
                      {coverBackHeading}
                    </span>
                    <p className="text-xs leading-relaxed opacity-90 line-clamp-8">
                      {coverBackSynopsis}
                    </p>
                  </div>

                  <div
                    className="border-t pt-3 space-y-1.5 text-[10px] opacity-80"
                    style={{ borderColor: profile.coverPalette.borderFrame }}
                  >
                    <div className="flex items-center justify-between">
                      <span>{coverTrimLabel}</span>
                      <span>
                        {pageCount} {coverPageUnit}
                      </span>
                    </div>
                    <div className="flex items-center justify-between text-[9px]">
                      <span>{pubYear}</span>
                      <span>ISBN: {isbn13 || '—'}</span>
                    </div>
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      </div>

      {/* Interactive Museum Stand Controls */}
      <div className="w-full max-w-sm space-y-2 pt-1">
        {/* Row 1: Open Front Cover onto Page 1 + Flip to Back Cover */}
        <div className="grid grid-cols-2 gap-2">
          <button
            type="button"
            onClick={() => {
              if (pose === 'back') setPose('isometric');
              setCoverOpen((prev) => !prev);
            }}
            className={`flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl text-xs font-bold transition-[background-color,border-color,transform] duration-150 ease-out active:scale-[0.97] cursor-pointer border ${
              coverOpen
                ? 'bg-amber-600 text-white border-amber-500 shadow-sm'
                : 'bg-white/10 text-stone-100 border-white/15 hover:border-amber-400/60 hover:bg-white/15'
            }`}
          >
            <BookOpen size={14} />
            <span>
              {coverOpen
                ? tx('بستن جلد کتاب', 'Fermer la couverture', 'Close Front Cover')
                : tx('باز کردن جلد (صفحه ۱)', 'Ouvrir (Page 1)', 'Open Cover (Page 1)')}
            </span>
          </button>

          <button
            type="button"
            onClick={() => selectPose(pose === 'back' ? 'isometric' : 'back')}
            className={`flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl text-xs font-bold transition-[background-color,border-color,transform] duration-150 ease-out active:scale-[0.97] cursor-pointer border ${
              pose === 'back'
                ? 'bg-teal-700 text-white border-teal-500 shadow-sm'
                : 'bg-white/10 text-stone-100 border-white/15 hover:border-teal-400/60 hover:bg-white/15'
            }`}
          >
            <RotateCw
              size={14}
              className={pose === 'back' ? 'rotate-180 transition-transform' : 'transition-transform'}
            />
            <span>
              {pose === 'back'
                ? tx('نمای روی جلد', 'Voir la couverture', 'View Front Cover')
                : tx('مشاهده پشت جلد', 'Quatrième de couv.', 'View Back Cover')}
            </span>
          </button>
        </div>

        {/* Full-Res Cover Lightbox Button */}
        {hasAnyRealCover && (
          <button
            type="button"
            onClick={() => {
              setLightboxSide(pose === 'back' && activeBackUrl ? 'back' : activeFrontUrl ? 'front' : 'back');
              setLightboxOpen(true);
            }}
            className="w-full flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl text-xs font-bold bg-amber-500/15 hover:bg-amber-500/25 text-amber-100 border border-amber-400/35 transition-[background-color,border-color,transform] duration-150 ease-out active:scale-[0.98] cursor-pointer"
          >
            <ZoomIn size={14} className="text-amber-300" />
            <span>
              {tx(
                'بزرگ‌نمایی موزه‌ای جلد رو و پشت جلد (کیفیت اصلی)',
                'Zoom HD Couverture & Quatrième de couverture',
                'Inspect High-Resolution Front & Back Covers'
              )}
            </span>
          </button>
        )}

        {/* Row 2: Pedestal Rotation Speed Control — Default is Slow Museum Spin; Only Fast 360° + Pause */}
        <div className="grid grid-cols-2 gap-1.5 p-1 rounded-xl bg-black/35 border border-white/10 text-[11px]">
          <button
            type="button"
            onClick={() => {
              setCoverOpen(false);
              if (pose !== 'isometric') setPose('isometric');
              setMotionMode((prev) => (prev === 'turntable' ? 'slow' : 'turntable'));
            }}
            aria-pressed={motionMode === 'turntable'}
            className={`flex items-center justify-center gap-1.5 py-1.5 px-2.5 rounded-lg font-bold transition-[background-color,color,transform] duration-150 ease-out active:scale-[0.97] cursor-pointer ${
              motionMode === 'turntable'
                ? 'bg-amber-600 text-white shadow-sm'
                : 'bg-white/5 text-stone-200 hover:bg-white/10'
            }`}
          >
            <RefreshCw size={12} className={motionMode === 'turntable' ? 'animate-spin' : ''} />
            <span>
              {motionMode === 'turntable'
                ? tx('بازگشت به چرخش آرام', 'Rotation lente', 'Back to Slow Spin')
                : tx('چرخش ۳۶۰° (سریع‌تر)', 'Rotation 360°', '360° Fast Spin')}
            </span>
          </button>

          <button
            type="button"
            onClick={() => {
              if (motionMode === 'paused') {
                setCoverOpen(false);
                setPose('isometric');
                setManualOffset({ rx: 0, ry: 0 });
                setMotionMode('slow');
              } else {
                setMotionMode('paused');
              }
            }}
            aria-pressed={motionMode === 'paused'}
            className={`flex items-center justify-center gap-1.5 py-1.5 px-2.5 rounded-lg font-bold transition-[background-color,color,transform] duration-150 ease-out active:scale-[0.97] cursor-pointer ${
              motionMode === 'paused'
                ? 'bg-emerald-700 text-white shadow-sm'
                : 'bg-white/5 text-stone-200 hover:bg-white/10'
            }`}
          >
            {motionMode === 'paused' ? <Play size={12} /> : <Pause size={12} />}
            <span>
              {motionMode === 'paused'
                ? tx('ادامه چرخش آرام', 'Reprendre rotation', 'Resume Slow Spin')
                : tx('توقف چرخش', 'Pause', 'Pause Spin')}
            </span>
          </button>
        </div>

        {/* Row 3: Camera Angle Presets & Directional 3D Rotation Buttons */}
        <div className="flex items-center justify-between gap-1 p-1 rounded-xl bg-black/35 border border-white/10 text-[11px]">
          <button
            type="button"
            onClick={() => selectPose('isometric')}
            className={`px-2.5 py-1.5 rounded-lg font-bold transition-colors cursor-pointer ${
              pose === 'isometric' && manualOffset.rx === 0 && manualOffset.ry === 0
                ? 'bg-white/15 text-white shadow-sm'
                : 'text-stone-300 hover:text-white'
            }`}
          >
            {tx('سه‌رخ', '3D Iso', '3D Iso')}
          </button>
          <button
            type="button"
            onClick={() => selectPose('front')}
            className={`px-2.5 py-1.5 rounded-lg font-bold transition-colors cursor-pointer ${
              pose === 'front' && manualOffset.rx === 0 && manualOffset.ry === 0
                ? 'bg-white/15 text-white shadow-sm'
                : 'text-stone-300 hover:text-white'
            }`}
          >
            {tx('روبه‌رو', 'Face', 'Front')}
          </button>
          <button
            type="button"
            onClick={() => selectPose('spine')}
            className={`px-2.5 py-1.5 rounded-lg font-bold transition-colors cursor-pointer ${
              pose === 'spine' && manualOffset.rx === 0 && manualOffset.ry === 0
                ? 'bg-white/15 text-white shadow-sm'
                : 'text-stone-300 hover:text-white'
            }`}
          >
            {tx('عطف', 'Dos', 'Spine')}
          </button>

          <div className="h-4 w-px bg-white/15 mx-0.5" />

          <button
            type="button"
            onClick={() => nudgeRotation(0, -20)}
            title={tx('چرخش به چپ', 'Tourner à gauche', 'Rotate left')}
            className="p-1.5 rounded-lg bg-white/10 text-stone-100 hover:bg-amber-500/30 transition-colors cursor-pointer active:scale-95"
          >
            <ArrowLeft size={13} />
          </button>
          <button
            type="button"
            onClick={() => nudgeRotation(0, 20)}
            title={tx('چرخش به راست', 'Tourner à droite', 'Rotate right')}
            className="p-1.5 rounded-lg bg-white/10 text-stone-100 hover:bg-amber-500/30 transition-colors cursor-pointer active:scale-95"
          >
            <ArrowRight size={13} />
          </button>
          <button
            type="button"
            onClick={() => nudgeRotation(10, 0)}
            title={tx('زاویه بالا', 'Haut', 'Tilt up')}
            className="p-1.5 rounded-lg bg-white/10 text-stone-100 hover:bg-amber-500/30 transition-colors cursor-pointer active:scale-95"
          >
            <ArrowUp size={13} />
          </button>
          <button
            type="button"
            onClick={() => nudgeRotation(-10, 0)}
            title={tx('زاویه پایین', 'Bas', 'Tilt down')}
            className="p-1.5 rounded-lg bg-white/10 text-stone-100 hover:bg-amber-500/30 transition-colors cursor-pointer active:scale-95"
          >
            <ArrowDown size={13} />
          </button>
        </div>
      </div>

      {/* High-Resolution Museum Cover & Back-Cover Lightbox Modal */}
      {lightboxOpen && hasAnyRealCover && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={title}
          className="fixed inset-0 z-50 bg-black/90 backdrop-blur-md flex items-center justify-center p-4"
          onClick={() => setLightboxOpen(false)}
        >
          <div
            className="relative max-w-4xl w-full bg-stone-950 border border-amber-500/30 rounded-3xl p-4 sm:p-6 space-y-4 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-stone-800 pb-3">
              <div className="space-y-0.5">
                <h3 className="text-sm sm:text-base font-bold text-stone-100">{title}</h3>
                <p className="text-xs text-stone-400">
                  {publisher} {pubYear ? `• ${pubYear}` : ''} {isbn13 ? `• ISBN ${isbn13}` : ''}
                </p>
              </div>
              <div className="flex items-center gap-2">
                {activeFrontUrl && activeBackUrl && (
                  <div className="flex items-center gap-1 bg-stone-900 p-1 rounded-xl border border-stone-800 text-xs">
                    <button
                      type="button"
                      onClick={() => setLightboxSide('front')}
                      className={`px-3 py-1 rounded-lg font-bold cursor-pointer ${
                        lightboxSide === 'front' ? 'bg-amber-600 text-white' : 'text-stone-300'
                      }`}
                    >
                      {tx('روی جلد', 'Couverture', 'Front Cover')}
                    </button>
                    <button
                      type="button"
                      onClick={() => setLightboxSide('back')}
                      className={`px-3 py-1 rounded-lg font-bold cursor-pointer ${
                        lightboxSide === 'back' ? 'bg-teal-700 text-white' : 'text-stone-300'
                      }`}
                    >
                      {tx('پشت جلد', '4e de couv.', 'Back Cover')}
                    </button>
                  </div>
                )}
                <button
                  type="button"
                  onClick={() => setLightboxOpen(false)}
                  aria-label={tx('بستن', 'Fermer', 'Close')}
                  className="p-2 rounded-xl bg-stone-900 hover:bg-stone-800 text-stone-200 border border-stone-700 cursor-pointer"
                >
                  <X size={16} />
                </button>
              </div>
            </div>

            {activeFrontUrl && activeBackUrl ? (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4 items-center justify-items-center max-h-[75vh] overflow-y-auto py-1">
                <figure className="space-y-2 text-center">
                  <img
                    src={activeFrontUrl}
                    alt={`${title} — Front`}
                    className={`max-h-[66vh] w-auto rounded-xl border ${
                      lightboxSide === 'front' ? 'border-amber-500/70 shadow-xl' : 'border-stone-800 opacity-90'
                    }`}
                  />
                  <figcaption className="text-[11px] font-bold text-amber-300">
                    {tx('تصویر بازسازی‌شده روی جلد', 'Première de couverture restaurée', 'Restored Front Cover')}
                  </figcaption>
                </figure>
                <figure className="space-y-2 text-center">
                  <img
                    src={activeBackUrl}
                    alt={`${title} — Back`}
                    className={`max-h-[66vh] w-auto rounded-xl border ${
                      lightboxSide === 'back' ? 'border-teal-400/70 shadow-xl' : 'border-stone-800 opacity-90'
                    }`}
                  />
                  <figcaption className="text-[11px] font-bold text-teal-300">
                    {tx('تصویر بازسازی‌شده پشت جلد', 'Quatrième de couverture restaurée', 'Restored Back Cover')}
                  </figcaption>
                </figure>
              </div>
            ) : (
              <div className="flex flex-col items-center justify-center max-h-[75vh] overflow-y-auto py-2">
                <img
                  src={(activeFrontUrl || activeBackUrl) ?? ''}
                  alt={title}
                  className="max-h-[68vh] w-auto rounded-xl border border-amber-500/50 shadow-2xl"
                />
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
