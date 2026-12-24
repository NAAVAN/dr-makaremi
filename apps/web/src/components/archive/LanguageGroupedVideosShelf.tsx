'use client';

import React, { useMemo, useState } from 'react';
import Link from 'next/link';
import { Globe, Languages, Layers } from 'lucide-react';
import type { Locale, VideoSpeech, VideoSpokenLanguage } from '@makaremi/shared';
import { resolveVideoCoverUrl } from '@/lib/media-url';
import {
  SPOKEN_LANGUAGE_ORDER,
  getSpokenLanguageBadgeClasses,
  getSpokenLanguageLabel,
  resolveVideoSpokenLanguage,
} from '@/lib/video-language';

interface LanguageGroupedVideosShelfProps {
  videos: VideoSpeech[];
  locale: Locale;
  maxPerLanguage?: number;
  maxFlat?: number;
  mediaArchiveBaseHref?: string;
}

export function LanguageGroupedVideosShelf({
  videos,
  locale,
  maxPerLanguage = 6,
  maxFlat = 9,
  mediaArchiveBaseHref,
}: LanguageGroupedVideosShelfProps) {
  const isFa = locale === 'fa';
  const isFr = locale === 'fr';
  const tx = (fa: string, fr: string, en: string) => (isFa ? fa : isFr ? fr : en);

  const [selectedLang, setSelectedLang] = useState<'all' | VideoSpokenLanguage>('all');

  const countsByLang = useMemo(() => {
    const map: Record<VideoSpokenLanguage, VideoSpeech[]> = {
      fa: [],
      fr: [],
      en: [],
      bilingual: [],
    };
    for (const v of videos) {
      map[resolveVideoSpokenLanguage(v)].push(v);
    }
    return map;
  }, [videos]);

  const activeLanguages = useMemo(
    () => SPOKEN_LANGUAGE_ORDER.filter((l) => countsByLang[l].length > 0),
    [countsByLang]
  );

  const hasMultipleLanguages = activeLanguages.length > 1;
  const [groupByLang, setGroupByLang] = useState<boolean>(hasMultipleLanguages);

  const renderCard = (vid: VideoSpeech) => {
    const vTrans =
      vid.translations?.find((t) => t.languages_code.startsWith(locale)) || vid.translations?.[0];
    const spoken = resolveVideoSpokenLanguage(vid);
    const vHref =
      vid.pillar === 'human_rights_dadkhahi'
        ? `/${locale}/human-rights/speeches/${vid.slug}`
        : `/${locale}/media/videos/${vid.slug}`;

    return (
      <Link
        key={vid.id}
        href={vHref}
        className="group rounded-2xl bg-[var(--surface-card)] border border-[var(--border-subtle)] hover:border-[var(--primary)] hover:shadow-md transition-all overflow-hidden flex flex-col justify-between"
      >
        <div className="aspect-video w-full overflow-hidden bg-neutral-900 relative">
          <img
            src={resolveVideoCoverUrl(vid, vTrans?.title || vid.slug)}
            alt={vTrans?.title || vid.slug}
            loading="lazy"
            decoding="async"
            className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
          />
          <span
            className={`absolute top-2 end-2 inline-flex items-center gap-1 px-2 py-0.5 rounded-md border text-[10px] font-bold backdrop-blur-xs ${getSpokenLanguageBadgeClasses(spoken)}`}
          >
            <Globe size={10} />
            <span>{getSpokenLanguageLabel(spoken, locale)}</span>
          </span>
        </div>
        <div className="p-4 space-y-2 flex-1 flex flex-col justify-between">
          <div>
            <span className="text-[10px] font-mono text-[var(--foreground-muted)]">
              {vid.event_date}
            </span>
            <h3 className="text-sm font-bold text-[var(--foreground)] group-hover:text-[var(--primary)] leading-snug line-clamp-2 mt-1">
              {vTrans?.title || vid.slug}
            </h3>
          </div>
          <span className="text-xs font-bold text-[var(--primary)]">
            {tx('مشاهده ویدیو ←', 'Regarder →', 'Watch video →')}
          </span>
        </div>
      </Link>
    );
  };

  if (videos.length === 0) return null;

  return (
    <div className="space-y-5">
      {/* Spoken-language filter bar inside this category */}
      <div className="flex flex-wrap items-center justify-between gap-2.5 p-3 rounded-2xl bg-[var(--surface-card)] border border-[var(--border-subtle)]">
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="inline-flex items-center gap-1.5 text-[11px] font-bold text-[var(--foreground-muted)] me-1">
            <Languages size={14} className="text-[var(--primary)]" />
            <span>{tx('زبان ویدیو:', 'Langue parlée :', 'Spoken language:')}</span>
          </span>
          <button
            type="button"
            aria-pressed={selectedLang === 'all'}
            onClick={() => setSelectedLang('all')}
            className={`px-2.5 py-1 rounded-lg text-[11px] font-bold transition-colors cursor-pointer tabular-nums ${
              selectedLang === 'all'
                ? 'bg-[var(--primary)] text-[var(--primary-foreground)]'
                : 'bg-[var(--surface-sunken)] text-[var(--foreground-muted)] border border-[var(--border-subtle)] hover:text-[var(--foreground)]'
            }`}
          >
            {tx('همه زبان‌ها', 'Toutes', 'All')} ({videos.length})
          </button>
          {activeLanguages.map((lang) => (
            <button
              key={lang}
              type="button"
              aria-pressed={selectedLang === lang}
              onClick={() => setSelectedLang(lang)}
              className={`px-2.5 py-1 rounded-lg text-[11px] font-bold transition-colors cursor-pointer tabular-nums ${
                selectedLang === lang
                  ? 'bg-[var(--primary)] text-[var(--primary-foreground)]'
                  : 'bg-[var(--surface-sunken)] text-[var(--foreground-muted)] border border-[var(--border-subtle)] hover:text-[var(--foreground)]'
              }`}
            >
              {getSpokenLanguageLabel(lang, locale)} ({countsByLang[lang].length})
            </button>
          ))}
        </div>

        {hasMultipleLanguages && selectedLang === 'all' && (
          <button
            type="button"
            aria-pressed={groupByLang}
            onClick={() => setGroupByLang((g) => !g)}
            className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-[11px] font-bold border transition-colors cursor-pointer ${
              groupByLang
                ? 'bg-amber-500/15 border-amber-500/40 text-amber-800 dark:text-amber-300'
                : 'bg-[var(--surface-sunken)] border-[var(--border-subtle)] text-[var(--foreground-muted)]'
            }`}
          >
            <Layers size={12} />
            <span>{tx('نمایش به تفکیک زبان', 'Grouper par langue', 'Group by language')}</span>
          </button>
        )}
      </div>

      {selectedLang === 'all' && groupByLang && hasMultipleLanguages ? (
        <div className="space-y-6">
          {activeLanguages.map((lang) => {
            const list = countsByLang[lang];
            const slice = list.slice(0, maxPerLanguage);
            return (
              <div key={lang} className="space-y-3">
                <div className="flex items-center justify-between gap-2 border-b border-[var(--border-subtle)] pb-2">
                  <h3 className="text-sm font-extrabold text-[var(--foreground)] flex items-center gap-2">
                    <span
                      className={`inline-flex items-center px-2 py-0.5 rounded-md border text-[11px] font-bold ${getSpokenLanguageBadgeClasses(lang)}`}
                    >
                      {getSpokenLanguageLabel(lang, locale)}
                    </span>
                    <span>
                      {tx(
                        `ویدیوهای ${getSpokenLanguageLabel(lang, locale)} این دسته‌بندی (${list.length})`,
                        `Vidéos en ${getSpokenLanguageLabel(lang, locale).toLowerCase()} (${list.length})`,
                        `${getSpokenLanguageLabel(lang, locale)} videos in this category (${list.length})`
                      )}
                    </span>
                  </h3>
                  {mediaArchiveBaseHref && list.length > slice.length && (
                    <Link
                      href={`${mediaArchiveBaseHref}${mediaArchiveBaseHref.includes('?') ? '&' : '?'}lang=${lang}#videos-archive`}
                      className="text-[11px] font-bold text-[var(--primary)] hover:underline"
                    >
                      {tx(`مشاهده همه ${list.length} ویدیو ←`, `Voir les ${list.length} →`, `View all ${list.length} →`)}
                    </Link>
                  )}
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
                  {slice.map(renderCard)}
                </div>
              </div>
            );
          })}
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
          {(selectedLang === 'all' ? videos : countsByLang[selectedLang])
            .slice(0, maxFlat)
            .map(renderCard)}
        </div>
      )}
    </div>
  );
}
