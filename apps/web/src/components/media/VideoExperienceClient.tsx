'use client';

import React, { useCallback, useMemo, useRef, useState } from 'react';
import {
  BookOpen,
  FileText,
  Info,
  Keyboard,
  Languages,
  ShieldCheck,
} from 'lucide-react';
import type {
  ContentPillar,
  Locale,
  VideoHealthStatus,
  VideoTranscriptChapter,
  VideoTranscriptRecord,
} from '@makaremi/shared';
import type { StoredWorkTranslation } from '@/lib/translations-store';
import {
  buildStructuredTranscript,
  compactSegmentsForClient,
  type CompactCueTuple,
} from '@/lib/media/transcript-engine';
import { cleanSummaryWithoutRawUrls, extractUrlsFromText } from '@/lib/link-labeler';
import { DestinationLinkButton } from '@/components/common/DestinationLinkButton';
import { getLanguageDir, getLanguageLabel } from '@/lib/work-language';
import { ResilientMediaPlayer } from './ResilientMediaPlayer';
import { InteractiveTranscriptStudio } from './InteractiveTranscriptStudio';
import { useSyncTranscript } from './useSyncTranscript';
import type { GlossaryLiteItem } from './GlossaryInlineHighlighter';

interface VideoExperienceClientProps {
  title: string;
  slug: string;
  pillar?: ContentPillar;
  locale: Locale;
  youtubeId?: string | null;
  vimeoUrl?: string | null;
  selfHostedAudio?: string | null;
  selfHostedHls?: string | null;
  durationSeconds?: number | null;
  videoHealthStatus?: VideoHealthStatus;
  videoHealthReason?: string | null;
  chapters?: VideoTranscriptChapter[];
  compactCues?: CompactCueTuple[];
  transcriptMethod?: VideoTranscriptRecord['method'] | null;
  originalLang: Locale;
  originalTitle?: string | null;
  originalDescription?: string | null;
  originalTranscriptMarkdown?: string | null;
  translated: StoredWorkTranslation | null;
  glossaryTerms?: GlossaryLiteItem[];
  seriesNavSlot?: React.ReactNode;
}

export function VideoExperienceClient({
  title,
  slug,
  pillar = 'cultural_strategy',
  locale,
  youtubeId,
  vimeoUrl,
  selfHostedAudio,
  selfHostedHls,
  durationSeconds,
  videoHealthStatus,
  videoHealthReason,
  chapters,
  compactCues,
  transcriptMethod,
  originalLang,
  originalTitle,
  originalDescription,
  originalTranscriptMarkdown,
  translated,
  glossaryTerms,
  seriesNavSlot,
}: VideoExperienceClientProps) {
  const isFa = locale === 'fa';
  const isFr = locale === 'fr';
  const tx = (fa: string, fr: string, en: string) => (isFa ? fa : isFr ? fr : en);

  const searchInputRef = useRef<HTMLInputElement | null>(null);
  const [searchHeatmap, setSearchHeatmap] = useState<{
    timestamps: number[];
    label: string;
  }>({ timestamps: [], label: '' });

  // Mobile segmented tab ('transcript' active by default!)
  const [mobileTab, setMobileTab] = useState<'transcript' | 'about'>('transcript');

  // Cross-lingual companion language mode (when visiting e.g. /fr or /en on a Persian lecture)
  const hasTranslatedTranscript = Boolean(translated?.body_markdown?.trim());
  const hasTranslatedSummary = Boolean(translated?.summary?.trim());
  const isCrossLingual = originalLang !== locale && Boolean(translated);

  // Always default transcript panel to the synced original transcript when translation lacks timed cues,
  // while displaying the translated summary card right above/inside so the visitor gets BOTH!
  const [companionLangMode, setCompanionLangMode] = useState<'original_synced' | 'translated_text'>(
    hasTranslatedTranscript ? 'translated_text' : 'original_synced'
  );

  // Build structured transcript model once via useMemo
  const effectivePayload = useMemo(() => {
    if (companionLangMode === 'translated_text' && hasTranslatedTranscript) {
      return compactSegmentsForClient(null, translated?.body_markdown, durationSeconds);
    }
    if (compactCues && compactCues.length > 0) {
      return { compactCues, untimedMarkdown: null };
    }
    return compactSegmentsForClient(null, originalTranscriptMarkdown, durationSeconds);
  }, [
    compactCues,
    companionLangMode,
    durationSeconds,
    hasTranslatedTranscript,
    originalTranscriptMarkdown,
    translated?.body_markdown,
  ]);

  const structured = useMemo(
    () =>
      buildStructuredTranscript({
        compactCues: effectivePayload.compactCues,
        untimedMarkdown: effectivePayload.untimedMarkdown,
        chapters,
        durationSeconds,
      }),
    [chapters, durationSeconds, effectivePayload]
  );

  const focusSearchInput = useCallback(() => {
    setMobileTab('transcript');
    searchInputRef.current?.focus();
    searchInputRef.current?.select();
  }, []);

  const sync = useSyncTranscript({
    slug,
    title,
    structured,
    durationSeconds,
    onFocusSearch: focusSearchInput,
  });

  const handleSearchMatchesChange = useCallback(
    (timestamps: number[], label: string) => {
      setSearchHeatmap((prev) => {
        if (prev.label === label && prev.timestamps.length === timestamps.length) {
          return prev;
        }
        return { timestamps, label };
      });
    },
    []
  );

  const hasAnyTranscript =
    structured.cues.length > 0 || structured.editorialParagraphs.length > 0;
  const canSeekMedia = Boolean(youtubeId || vimeoUrl || selfHostedAudio || selfHostedHls);

  // Clean archival description & external destination buttons
  const rawDescription =
    (isCrossLingual && hasTranslatedSummary ? translated?.summary : originalDescription) ||
    originalDescription ||
    translated?.summary ||
    '';
  const cleanDesc = useMemo(() => cleanSummaryWithoutRawUrls(rawDescription), [rawDescription]);
  const descUrls = useMemo(() => extractUrlsFromText(rawDescription), [rawDescription]);

  const activeContentLocale: Locale =
    companionLangMode === 'translated_text' && hasTranslatedTranscript
      ? locale
      : originalLang;

  const origLangLabel = getLanguageLabel(originalLang, locale);
  const siteLangLabel = getLanguageLabel(locale, locale);

  const languageSwitchSlot = isCrossLingual ? (
    <div className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 rounded-xl bg-[var(--surface-card)] border border-[var(--border-subtle)] text-[11px]">
      <span className="inline-flex items-center gap-1.5 text-[var(--foreground-muted)] font-medium">
        <ShieldCheck size={13} className="text-[var(--primary)] shrink-0" />
        <span>
          {tx(
            `زبان اصلی گفتار: ${origLangLabel}`,
            `Langue originale de l’intervention : ${origLangLabel}`,
            `Original lecture language: ${origLangLabel}`
          )}
        </span>
      </span>

      {hasTranslatedTranscript && (
        <div className="inline-flex items-center gap-1">
          <button
            type="button"
            onClick={() => setCompanionLangMode('translated_text')}
            className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-lg font-bold cursor-pointer ${
              companionLangMode === 'translated_text'
                ? 'bg-[var(--primary)] text-[var(--primary-foreground)]'
                : 'bg-[var(--surface-sunken)] text-[var(--foreground-muted)]'
            }`}
          >
            <Languages size={11} />
            <span>{siteLangLabel}</span>
          </button>
          <button
            type="button"
            onClick={() => setCompanionLangMode('original_synced')}
            className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-lg font-bold cursor-pointer ${
              companionLangMode === 'original_synced'
                ? 'bg-[var(--primary)] text-[var(--primary-foreground)]'
                : 'bg-[var(--surface-sunken)] text-[var(--foreground-muted)]'
            }`}
          >
            <BookOpen size={11} />
            <span>{origLangLabel}</span>
          </button>
        </div>
      )}
    </div>
  ) : null;

  const aboutNotesCard =
    cleanDesc || descUrls.length > 0 || (isCrossLingual && originalTitle && originalTitle !== title) ? (
      <div className="rounded-2xl bg-[var(--surface-card)] border border-[var(--border-subtle)] p-4 sm:p-5 space-y-3 shadow-[var(--shadow-sm)]">
        <div className="flex items-center gap-2 text-xs font-extrabold text-[var(--foreground)]">
          <Info size={14} className="text-[var(--primary)] shrink-0" />
          <span>{tx('معرفی و یادداشت آرشیوی', 'Présentation & notice d’archive', 'Archival Overview & Notes')}</span>
        </div>

        {isCrossLingual && originalTitle && originalTitle !== title && (
          <p
            dir={getLanguageDir(originalLang)}
            className="text-xs font-semibold text-[var(--foreground-muted)] border-b border-[var(--border-subtle)] pb-2"
          >
            {originalTitle}
          </p>
        )}

        {cleanDesc && (
          <p className="text-xs sm:text-sm text-[var(--foreground-muted)] leading-relaxed">
            {cleanDesc}
          </p>
        )}

        {descUrls.length > 0 && (
          <div className="flex flex-wrap gap-2 pt-1">
            {descUrls.map((u) => (
              <DestinationLinkButton key={u} href={u} locale={locale} compact />
            ))}
          </div>
        )}
      </div>
    ) : null;

  const isSplitDesktop = sync.prefs.layoutMode === 'split' && hasAnyTranscript;
  const isFocusMode = sync.prefs.layoutMode === 'focus' && hasAnyTranscript;

  return (
    <div id="makaremi-video-studio" className="space-y-6">
      {/* Keyboard Shortcuts Reference Dialog (`?`) */}
      {sync.showShortcutsModal && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={tx('میانبرهای صفحه‌کلید آتلیه', 'Raccourcis clavier', 'Studio Keyboard Shortcuts')}
          onClick={() => sync.setShowShortcutsModal(false)}
          className="no-print fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex items-center justify-center p-4"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md rounded-2xl bg-[var(--surface-card)] border border-[var(--border-medium)] shadow-[var(--shadow-artifact)] p-5 space-y-4"
          >
            <div className="flex items-center justify-between border-b border-[var(--border-subtle)] pb-3">
              <div className="flex items-center gap-2 font-extrabold text-sm text-[var(--foreground)]">
                <Keyboard size={16} className="text-[var(--primary)]" />
                <span>{tx('میانبرهای سریع مطالعه و تماشا', 'Raccourcis clavier', 'Keyboard Shortcuts')}</span>
              </div>
              <button
                type="button"
                onClick={() => sync.setShowShortcutsModal(false)}
                className="px-2 py-0.5 rounded-md bg-[var(--surface-sunken)] text-xs font-bold cursor-pointer"
              >
                ✕
              </button>
            </div>

            <div className="grid grid-cols-1 gap-2 text-xs">
              {[
                { key: 'K', desc: tx('پخش یا توقف ویدیو', 'Lecture / Pause', 'Play / Pause') },
                { key: 'J / L', desc: tx('۱۰ ثانیه به عقب / جلو', 'Reculer / Avancer de 10s', 'Rewind / Forward 10s') },
                { key: '/', desc: tx('پرش به کادر جست‌وجوی متن', 'Rechercher dans le texte', 'Focus transcript search') },
                { key: 'S', desc: tx('بازگشت به جملهٔ در حال پخش', 'Synchroniser au direct', 'Snap to current sentence') },
                { key: 'T', desc: tx('تغییر بین نمای TED و خط زمانی', 'Basculer vue TED / Chronologie', 'Toggle TED / Timeline view') },
                { key: 'F', desc: tx('ورود/خروج از نمای تمرکز مطالعه', 'Mode lecture concentrée', 'Toggle Focus Reading mode') },
              ].map((item) => (
                <div
                  key={item.key}
                  className="flex items-center justify-between py-1.5 px-2.5 rounded-xl bg-[var(--surface-sunken)]"
                >
                  <span className="text-[var(--foreground)] font-medium">{item.desc}</span>
                  <kbd
                    dir="ltr"
                    className="px-2 py-0.5 rounded-md bg-[var(--surface-card)] border border-[var(--border-medium)] font-mono font-bold text-[11px] text-[var(--primary)]"
                  >
                    {item.key}
                  </kbd>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* Main Responsive Studio Grid */}
      <div
        className={
          isSplitDesktop
            ? 'grid grid-cols-1 lg:grid-cols-12 gap-6 items-start'
            : isFocusMode
              ? 'max-w-3xl mx-auto space-y-6'
              : 'space-y-6'
        }
      >
        {/* Column 1: Sticky Cinema Stage + Archival Notes */}
        <div
          className={
            isSplitDesktop
              ? 'lg:col-span-7 space-y-5 lg:sticky lg:top-20'
              : 'space-y-5'
          }
        >
          {/* Sticky on Mobile so user watches & reads concurrently */}
          <div className="sticky top-14 z-30 lg:static">
            <ResilientMediaPlayer
              title={title}
              youtubeId={youtubeId}
              vimeoUrl={vimeoUrl}
              selfHostedAudio={selfHostedAudio}
              selfHostedHls={selfHostedHls}
              locale={locale}
              durationSeconds={durationSeconds || structured.estimatedDurationSec}
              videoHealthStatus={videoHealthStatus}
              videoHealthReason={videoHealthReason}
              hasTranscript={hasAnyTranscript}
              seekRequest={sync.facadeStartRequest}
              telemetry={sync.telemetry}
              onTelemetry={sync.handleTelemetry}
              onRegisterController={sync.registerController}
              onSeekToSeconds={(sec) => sync.seekToSeconds(sec, true)}
              onTogglePlay={sync.togglePlay}
              onSeekRelative={sync.seekRelative}
              onChangePlaybackRate={sync.setPlaybackRate}
              chapters={structured.chapters}
              activeChapterIndex={sync.activeChapterIndex}
              liveCaptionText={sync.activeCue?.text || null}
              liveCaptionLangDir={getLanguageDir(activeContentLocale)}
              liveCaptionsEnabled={sync.prefs.liveCaptions}
              onToggleLiveCaptions={() =>
                sync.updatePref('liveCaptions', !sync.prefs.liveCaptions)
              }
              searchMatchTimestamps={searchHeatmap.timestamps}
              searchQueryLabel={searchHeatmap.label}
              layoutMode={sync.prefs.layoutMode}
              onChangeLayoutMode={(mode) => sync.updatePref('layoutMode', mode)}
              onOpenShortcuts={() => sync.setShowShortcutsModal(true)}
            />
          </div>

          {/* Mobile Touch Tabs (Transcript vs. Overview) when Overview exists */}
          {aboutNotesCard && hasAnyTranscript && (
            <div className="lg:hidden flex items-center gap-1.5 p-1 rounded-xl bg-[var(--surface-sunken)] border border-[var(--border-subtle)]">
              <button
                type="button"
                onClick={() => setMobileTab('transcript')}
                className={`flex-1 inline-flex items-center justify-center gap-1.5 py-2 rounded-lg text-xs font-bold cursor-pointer ${
                  mobileTab === 'transcript'
                    ? 'bg-[var(--primary)] text-[var(--primary-foreground)] shadow-xs'
                    : 'text-[var(--foreground-muted)]'
                }`}
              >
                <FileText size={13} />
                <span>{tx('متن هماهنگ گفتار', 'Transcription', 'Interactive Transcript')}</span>
              </button>
              <button
                type="button"
                onClick={() => setMobileTab('about')}
                className={`flex-1 inline-flex items-center justify-center gap-1.5 py-2 rounded-lg text-xs font-bold cursor-pointer ${
                  mobileTab === 'about'
                    ? 'bg-[var(--primary)] text-[var(--primary-foreground)] shadow-xs'
                    : 'text-[var(--foreground-muted)]'
                }`}
              >
                <Info size={13} />
                <span>{tx('توضیحات و منابع', 'Présentation', 'Overview & Links')}</span>
              </button>
            </div>
          )}

          {/* Desktop Overview + Series Navigation (or Mobile 'about' tab) */}
          <div className={mobileTab === 'about' ? 'block space-y-5' : 'hidden lg:block space-y-5'}>
            {aboutNotesCard}
            {seriesNavSlot}
          </div>
        </div>

        {/* Column 2: TED+ Interactive Synchronized Transcript Companion */}
        {hasAnyTranscript && (
          <div
            className={`${
              isSplitDesktop ? 'lg:col-span-5' : 'w-full'
            } ${mobileTab === 'transcript' || !aboutNotesCard ? 'block' : 'hidden lg:block'}`}
          >
            <InteractiveTranscriptStudio
              title={title}
              slug={slug}
              pillar={pillar}
              siteLocale={locale}
              contentLocale={activeContentLocale}
              structured={structured}
              transcriptMethod={transcriptMethod}
              activeCueIndex={sync.activeCueIndex}
              activeParagraphIndex={sync.activeParagraphIndex}
              activeChapterIndex={sync.activeChapterIndex}
              currentTime={sync.telemetry.currentTime}
              prefs={sync.prefs}
              onUpdatePref={sync.updatePref}
              isUserBrowsing={sync.isUserBrowsing}
              onUserManualScroll={() => sync.setIsUserBrowsing(true)}
              onResumeSync={sync.resumeSync}
              onSeekSeconds={
                canSeekMedia ? (sec) => sync.seekToSeconds(sec, true) : undefined
              }
              bookmarks={sync.bookmarks}
              onToggleBookmark={sync.toggleBookmark}
              onExportBookmarksMarkdown={sync.exportBookmarksMarkdown}
              glossaryTerms={glossaryTerms}
              searchInputRef={searchInputRef}
              onSearchMatchesChange={handleSearchMatchesChange}
              boundedHeight={isSplitDesktop}
              languageSwitchSlot={languageSwitchSlot}
            />
          </div>
        )}
      </div>

      {/* Mobile Series Prev/Next Episode Navigation below Transcript */}
      {seriesNavSlot && (
        <div className="lg:hidden">
          {seriesNavSlot}
        </div>
      )}
    </div>
  );
}
