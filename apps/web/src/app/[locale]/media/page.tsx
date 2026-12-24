import React from 'react';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import type { Metadata } from 'next';
import { Video, Film, ArrowLeft, ArrowRight, FileText } from 'lucide-react';
import { getVideoSpeeches, VIDEO_SERIES_CATALOG } from '@/lib/cms';
import { getVideoTranscriptionProgress } from '@/lib/video-transcription-stats';
import { isValidLocale, SUPPORTED_LOCALES, type Locale } from '@/lib/i18n';
import { PaginatedVideosGrid } from '@/components/archive/PaginatedVideosGrid';
import {
  SPOKEN_LANGUAGE_ORDER,
  getSpokenLanguageLabel,
  resolveVideoSpokenLanguage,
} from '@/lib/video-language';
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
  const progress = await getVideoTranscriptionProgress();
  const totalCount = progress.totalVideosInArchive;
  const transcribedCount = progress.transcriptPackCount;
  return buildTrilingualMetadata({
    locale,
    path: '/media',
    title: isFa
      ? `آرشیو ${totalCount} فیلم، سخنرانی و مجموعه تلویزیونی (${transcribedCount} متن پیاده‌سازی‌شده) | دکتر حسن مکارمی`
      : isFr
        ? `Archives Vidéos & Conférences (${totalCount} Émissions · ${transcribedCount} Transcrites) | Dr Hassan Makaremi`
        : `${totalCount} Video Lectures, Broadcast Series & Speeches (${transcribedCount} Transcribed)`,
    description: isFa
      ? `آرشیو جامع ${totalCount} برنامه تلویزیونی، سخنرانی و گفت‌وگو (شامل ${transcribedCount} سخنرانی با متن کامل زمان‌دار و قابل جستجو) در روان‌کاوی لکانی، حافظ‌پژوهی و دادخواهی.`
      : isFr
        ? `${totalCount} émissions éducatives, conférences universitaires et séminaires sur Hafez, dont ${transcribedCount} avec transcriptions complètes horodatées.`
        : `Complete archive of ${totalCount} psychoanalytic broadcasts, Hafez seminars, UNESCO lectures, and speeches, including ${transcribedCount} full timestamped transcripts.`,
    includeMarkdownTwin: false,
  });
}

export default async function MediaCatalogPage({
  params,
}: {
  params: Promise<{ locale: string }>;
}) {
  const { locale } = (await params) as { locale: Locale };
  if (!isValidLocale(locale)) notFound();

  const isFa = locale === 'fa';
  const isFr = locale === 'fr';
  const tx = (fa: string, fr: string, en: string) => (isFa ? fa : isFr ? fr : en);

  const rawVideos = await getVideoSpeeches(locale);
  const progress = await getVideoTranscriptionProgress(rawVideos);
  const isRealTranscript = (raw?: string | null) =>
    Boolean(raw && raw.replace(/https?:\/\/\S+/gi, '').replace(/\s+/g, ' ').trim().length >= 300);

  // Hide empty ghost record 5668 from public grid while keeping direct slug compatibility
  const videos = rawVideos
    .filter((v) => v.slug !== '5668')
    .map((v) => ({
      ...v,
      transcript_segments: undefined,
      translations: v.translations?.map((t) => ({
        ...t,
        transcript_markdown: isRealTranscript(t.transcript_markdown) ? 'available' : null,
      })),
    }));

  const getSeriesVideos = (slug: string) => {
    if (slug === 'az-namadpardazi-ta-nastaaliq') {
      return videos.filter(
        (v) => v.series_slug === 'az-namadpardazi-ta-nastaaliq' || v.series_slug === 'unesco-2009'
      );
    }
    return videos.filter((v) => v.series_slug === slug);
  };

  return (
    <div className="space-y-14">
      {/* Page Header with Single H1 */}
      <header className="space-y-4 border-b border-[var(--border-subtle)] pb-6">
        <div className="inline-flex items-center gap-2 text-xs font-mono uppercase text-[var(--color-strategy)] font-bold">
          <Video size={16} />
          <span>{tx('آرشیو فیلم‌ها، مجموعه‌های تلویزیونی و کنفرانس‌ها', 'Médias & Conférences', 'Video Lectures, Broadcasts & Conferences')}</span>
        </div>
        <h1 className="text-3xl sm:text-4xl font-black text-[var(--foreground)] tracking-tight">
          {tx(
            'مرکز چندرسانه‌ای، سخنرانی‌ها و پادکست‌های دکتر حسن مکارمی',
            'Archives Multimédias & Conférences',
            'Multimedia Hub, Speeches & Podcasts'
          )}
        </h1>
        <p className="text-sm text-[var(--foreground-muted)] max-w-3xl leading-relaxed">
          {tx(
            `آرشیو کامل ${videos.length.toLocaleString('fa-IR')} برنامه تلویزیونی، سخنرانی و مستند شامل مجموعه‌های «در روان‌‌پژوهی»، «نگاه روانکاو»، «صدای سخن عشق (حافظ)»، جشنواره یونسکو ۲۰۰۹ و کانال رسمی یوتیوب با پخش‌کننده مقاوم در برابر فیلترینگ.`,
            `Archive complète de ${videos.length} émissions éducatives, conférences académiques et documentaires résilients.`,
            `Complete resilient archive of ${videos.length} educational broadcasts, university conferences, Hafez seminars, UNESCO lectures, and biographical documentaries.`
          )}
        </p>

        {/* Live Transcription Coverage Progress Banner (Auto-Synced) */}
        <div className="rounded-2xl bg-[var(--surface-sunken)] border border-emerald-500/30 p-4 space-y-2.5 max-w-3xl">
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
            <span className="inline-flex items-center gap-1.5 font-extrabold text-emerald-700 dark:text-emerald-400">
              <FileText size={14} />
              <span>
                {tx(
                  `${progress.transcriptPackCount.toLocaleString('fa-IR')} سخنرانی دارای متن کامل زمان‌دار (${progress.totalTranscriptWords.toLocaleString('fa-IR')} کلمه قابل جستجو)`,
                  `${progress.transcriptPackCount} conférences avec transcription complète horodatée (${progress.totalTranscriptWords.toLocaleString('fr-FR')} mots)`,
                  `${progress.transcriptPackCount} lectures with full timestamped transcripts (${progress.totalTranscriptWords.toLocaleString('en-US')} searchable words)`
                )}
              </span>
            </span>
            <span className="font-mono font-bold text-emerald-700 dark:text-emerald-400 tabular-nums">
              {isFa ? `${progress.completionPercent.toLocaleString('fa-IR')}٪ تکمیل‌شده` : `${progress.completionPercent}%`}
            </span>
          </div>
          <div className="h-2 w-full rounded-full bg-[var(--surface-card)] border border-[var(--border-subtle)] overflow-hidden">
            <div
              className="h-full rounded-full bg-gradient-to-l from-emerald-500 to-teal-600"
              style={{ width: `${Math.min(100, progress.completionPercent)}%` }}
            />
          </div>
          {progress.asrPendingRemainingCount > 0 && (
            <p className="text-[11px] text-[var(--foreground-muted)]">
              {tx(
                `استخراج هوشمند متن ${progress.asrPendingRemainingCount.toLocaleString('fa-IR')} ویدیوی باقی‌مانده به‌صورت مستمر ادامه دارد و تمام متون جدید بلافاصله در صفحهٔ هر سخنرانی و دستیار هوشمند پژوهشی اضافه می‌شوند.`,
                `La transcription automatisée des ${progress.asrPendingRemainingCount} vidéos restantes se poursuit en continu et enrichit instantanément l’assistant de recherche.`,
                `Automated transcription of the remaining ${progress.asrPendingRemainingCount} videos is continuously in progress and automatically indexed into the AI Research Assistant.`
              )}
            </p>
          )}
        </div>
      </header>

      {/* SECTION 1: MAJOR VIDEO & TV SERIES (Live Clickable Series Filters!) */}
      <section aria-label={tx('مجموعه‌های بزرگ ویدیویی', 'Grandes séries audiovisuelles', 'Major Video Series')} className="space-y-6">
        <div className="border-b border-[var(--border-subtle)] pb-3 space-y-1">
          <div className="inline-flex items-center gap-1.5 text-xs font-mono text-amber-600 font-bold">
            <Film size={15} />
            <span>{tx('مجموعه‌های چندقسمتی ویدیویی (کلیک جهت فیلتر قسمت‌ها)', 'Séries Audiovisuelles', 'Multi-Part Broadcast Series (Click to Filter)')}</span>
          </div>
          <h2 className="text-2xl font-black text-[var(--foreground)]">
            {tx(
              'مجموعه‌های تلویزیونی، سمینارها و مستندهای موضوعی',
              'Grandes Séries Télévisées et Documentaires Thématiques',
              'Major Broadcast Series & Thematic Documentaries'
            )}
          </h2>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          {VIDEO_SERIES_CATALOG.map((series) => {
            const seriesVideos = getSeriesVideos(series.slug);
            const realCount = seriesVideos.length || series.episodeCount;
            const langBreakdown = SPOKEN_LANGUAGE_ORDER.map((lang) => ({
              lang,
              count: seriesVideos.filter((v) => resolveVideoSpokenLanguage(v) === lang).length,
            })).filter((item) => item.count > 0);

            return (
              <article
                key={series.id}
                className="group p-6 rounded-2xl bg-[var(--surface-sunken)] border border-[var(--border-subtle)] hover:border-[var(--primary)] hover:shadow-lg transition-all space-y-4 flex flex-col justify-between"
              >
                <div className="space-y-3">
                  <div className="flex items-center justify-between gap-2 text-xs">
                    <span className="px-2.5 py-0.5 rounded-full bg-amber-500/15 text-amber-800 dark:text-amber-300 font-bold font-mono tabular-nums shrink-0">
                      {realCount} {tx('ویدیو', 'vidéos', 'videos')}
                    </span>
                    <span className="text-[var(--foreground-muted)] font-medium truncate">
                      {series.broadcaster[locale]}
                    </span>
                  </div>

                  <h3 className="text-lg font-bold text-[var(--foreground)] group-hover:text-[var(--primary)] transition-colors leading-snug">
                    <Link href={`/${locale}/media?series=${series.slug}#videos-archive`}>
                      {series.title[locale]}
                    </Link>
                  </h3>

                  <p className="text-xs text-[var(--foreground-muted)] leading-relaxed">
                    {series.description[locale]}
                  </p>

                  {/* Per-Series Spoken-Language Breakdown Chips */}
                  {langBreakdown.length > 0 && (
                    <div className="flex flex-wrap items-center gap-1.5 pt-1">
                      {langBreakdown.map(({ lang, count }) => (
                        <Link
                          key={lang}
                          href={`/${locale}/media?series=${series.slug}&lang=${lang}#videos-archive`}
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-[var(--surface-card)] border border-[var(--border-subtle)] hover:border-[var(--primary)] text-[11px] font-bold text-[var(--foreground)] transition-colors tabular-nums"
                        >
                          <span>{getSpokenLanguageLabel(lang, locale)}</span>
                          <span className="font-mono text-[var(--primary)]">({count})</span>
                        </Link>
                      ))}
                    </div>
                  )}

                  <ul className="space-y-1.5 pt-2 border-t border-[var(--border-subtle)] text-xs text-[var(--foreground)]">
                    {series.sampleTopics[locale].map((t, i) => (
                      <li key={i} className="flex items-center gap-2">
                        <span className="w-1.5 h-1.5 rounded-full bg-amber-600 shrink-0" />
                        <span>{t}</span>
                      </li>
                    ))}
                  </ul>
                </div>

                <Link
                  href={`/${locale}/media?series=${series.slug}#videos-archive`}
                  className="pt-3 border-t border-[var(--border-subtle)] flex items-center justify-between text-xs font-bold text-[var(--primary)] hover:underline"
                >
                  <span>
                    {tx(
                      `مشاهده ${realCount} ویدیوی این مجموعه به تفکیک زبان`,
                      `Voir les ${realCount} vidéos par langue`,
                      `View all ${realCount} videos by language`
                    )}
                  </span>
                  {isFa ? <ArrowLeft size={14} /> : <ArrowRight size={14} />}
                </Link>
              </article>
            );
          })}
        </div>
      </section>

      {/* SECTION 2: COMPLETE ARCHIVE OF ALL 261 MIGRATED VIDEOS & SPEECHES */}
      <section id="videos-archive" aria-label={tx('آرشیو کامل فیلم‌ها و سخنرانی‌ها', 'Archive complète des vidéos', 'Complete Video Archive')} className="space-y-6 scroll-mt-28">
        <h2 className="text-2xl font-black text-[var(--foreground)] border-b border-[var(--border-subtle)] pb-3">
          {tx(
            `آرشیو کامل فیلم‌ها، برنامه‌ها و سخنرانی‌ها (${videos.length} ویدیو)`,
            `Archive Complète des Vidéos & Conférences (${videos.length})`,
            `Complete Archive of Broadcasts, Films & Speeches (${videos.length})`
          )}
        </h2>

        <PaginatedVideosGrid videos={videos} locale={locale} />
      </section>
    </div>
  );
}
