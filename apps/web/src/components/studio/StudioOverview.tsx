'use client';

import React from 'react';
import Link from 'next/link';
import {
  Activity,
  ArrowUpLeft,
  BookOpen,
  Bot,
  CheckCircle2,
  Clock,
  FilePlus2,
  FolderPlus,
  Images,
  KeyRound,
  Languages,
  Mic,
  RefreshCw,
  Save,
  ShieldCheck,
  Video,
} from 'lucide-react';
import type { AiProviderRuntimeStatus, Locale } from '@makaremi/shared';
import type { VideoTranscriptionProgressSnapshot } from '@/lib/video-transcription-stats';

export type StudioTabId =
  | 'overview'
  | 'video_transcripts'
  | 'photo_dam'
  | 'create'
  | 'artwork_voice'
  | 'enrich'
  | 'translations'
  | 'commerce'
  | 'ai_system'
  | 'security';

interface StudioOverviewProps {
  locale: Locale;
  stats: {
    totalWorks: number;
    trilingualComplete: number;
    missingAnyLocale: number;
    enrichedWorks: number;
    byCollection: Record<string, number>;
  } | null;
  videoProgress: VideoTranscriptionProgressSnapshot | null;
  refreshingStats?: boolean;
  onRefreshStats?: () => void;
  localDraftsCount: number;
  manualQueueCount: number;
  aiStatus: AiProviderRuntimeStatus | null;
  onNavigateTab: (tab: StudioTabId) => void;
}

function formatFaDateTime(iso: string | null | undefined): string {
  if (!iso) return '—';
  try {
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return '—';
    return new Intl.DateTimeFormat('fa-IR', {
      dateStyle: 'medium',
      timeStyle: 'short',
    }).format(d);
  } catch {
    return iso.slice(0, 16);
  }
}

export function StudioOverview({
  locale,
  stats,
  videoProgress,
  refreshingStats,
  onRefreshStats,
  localDraftsCount,
  manualQueueCount,
  aiStatus,
  onNavigateTab,
}: StudioOverviewProps) {
  const totalWorks = stats?.totalWorks ?? 0;
  const complete = stats?.trilingualComplete ?? 0;
  const enriched = stats?.enrichedWorks ?? 0;

  return (
    <div className="space-y-6">
      {/* Primary Hero Action — One Thing Leads */}
      <section className="rounded-2xl bg-[var(--surface-card)] border border-[var(--border-medium)] p-6 sm:p-8 shadow-[var(--shadow-sm)]">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-6">
          <div className="space-y-3 max-w-2xl">
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-[var(--surface-sunken)] border border-[var(--border-subtle)] text-xs font-bold text-[var(--primary)]">
              <ShieldCheck size={14} />
              <span>پیشخوان دائمی و آتلیه نشر دکتر حسن مکارمی</span>
            </div>
            <h2 className="text-xl sm:text-2xl font-extrabold text-[var(--foreground)] leading-snug">
              انتشار آثار جدید، تکمیل آرشیو موجود و کنترل مستقیم ترجمه‌ها در یک فضای آرام
            </h2>
            <p className="text-sm text-[var(--foreground-muted)] leading-relaxed">
              تمامی فایل‌های ارسالی پیش از ذخیره به‌صورت خودکار به فرمت استاندارد وب‌سایت تبدیل می‌شوند، مسوده‌های شما با ترک موقت صفحه از بین نمی‌روند، و متن‌های اصیل آرشیو همیشه مصون از تغییر باقی می‌مانند.
            </p>
          </div>

          <div className="flex flex-col sm:flex-row lg:flex-col gap-3 shrink-0">
            <button
              type="button"
              onClick={() => onNavigateTab('video_transcripts')}
              className="min-h-[48px] inline-flex items-center justify-center gap-2 px-6 py-3 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-sm transition-transform duration-150 active:scale-[0.98] cursor-pointer"
            >
              <Video size={18} />
              <span>ویرایش و انتشار متون ۵۷۰ ویدیو</span>
            </button>

            <button
              type="button"
              onClick={() => onNavigateTab('photo_dam')}
              className="min-h-[44px] inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-xl bg-[var(--primary)] hover:bg-[var(--primary-hover)] text-[var(--primary-foreground)] font-bold text-sm transition-colors cursor-pointer"
            >
              <Images size={17} />
              <span>بانک ۹۹۲ عکس Flickr و گالری‌ها</span>
            </button>

            <button
              type="button"
              onClick={() => onNavigateTab('artwork_voice')}
              className="min-h-[44px] inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-xl bg-amber-500/15 hover:bg-amber-500/25 border border-amber-500/40 text-amber-900 dark:text-amber-200 font-bold text-sm transition-colors cursor-pointer"
            >
              <Mic size={17} className="text-amber-600 dark:text-amber-400" />
              <span>ضبط پیام صوتی خط‌نقاشی‌ها (نامحدود)</span>
            </button>

            <button
              type="button"
              onClick={() => onNavigateTab('create')}
              className="min-h-[44px] inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-xl bg-[var(--surface-sunken)] hover:bg-[var(--primary-light)] border border-[var(--border-medium)] text-[var(--foreground)] font-bold text-sm transition-colors cursor-pointer"
            >
              <FilePlus2 size={17} className="text-[var(--primary)]" />
              <span>ثبت و انتشار اثر جدید</span>
            </button>
          </div>
        </div>
      </section>

      {/* Live YouTube Video Archive & ASR Transcription Progress Monitor (Auto-Synced from videos.json & queue) */}
      <section className="rounded-2xl bg-[var(--surface-card)] border border-emerald-500/35 p-5 sm:p-6 space-y-5 shadow-[var(--shadow-sm)]">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="space-y-1">
            <div className="inline-flex items-center gap-2 text-xs font-extrabold text-emerald-700 dark:text-emerald-400">
              <Video size={16} />
              <span>پایش زندهٔ پایپ‌لاین استخراج متن ویدیوها و تغذیهٔ دستیار هوشمند</span>
            </div>
            <p className="text-xs text-[var(--foreground-muted)]">
              این آمار به‌صورت خودکار و لحظه‌ای از مخزن رونوشت‌ها (`videos.json`) و صف استخراج صوت خوانده می‌شود و با هر نوبت رونویسی به‌روز می‌گردد.
            </p>
          </div>

          <div className="flex items-center gap-2">
            {videoProgress?.lastTranscriptUpdatedAt && (
              <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-[var(--surface-sunken)] border border-[var(--border-subtle)] text-[11px] font-bold text-[var(--foreground-muted)]">
                <Clock size={12} />
                <span>آخرین ثبت: {formatFaDateTime(videoProgress.lastTranscriptUpdatedAt)}</span>
              </span>
            )}
            {onRefreshStats && (
              <button
                type="button"
                onClick={onRefreshStats}
                disabled={refreshingStats}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[var(--surface-sunken)] hover:border-[var(--primary)] border border-[var(--border-subtle)] text-xs font-bold text-[var(--foreground)] transition-colors cursor-pointer disabled:opacity-60"
              >
                <RefreshCw size={13} className={refreshingStats ? 'animate-spin' : ''} />
                <span>به‌روزرسانی زنده</span>
              </button>
            )}
          </div>
        </div>

        {/* Live Progress Bar */}
        <div className="space-y-2">
          <div className="flex items-center justify-between text-xs font-extrabold">
            <span className="text-[var(--foreground)]">
              پیشرفت پیاده‌سازی متن کل کانال و سخنرانی‌ها
            </span>
            <span className="font-mono text-emerald-700 dark:text-emerald-400 tabular-nums">
              {videoProgress ? `${videoProgress.completionPercent.toLocaleString('fa-IR')}٪` : 'در حال بارگذاری...'}
            </span>
          </div>
          <div className="h-3 w-full rounded-full bg-[var(--surface-sunken)] border border-[var(--border-subtle)] overflow-hidden">
            <div
              className="h-full rounded-full bg-gradient-to-l from-emerald-500 to-teal-600 transition-all duration-700"
              style={{ width: `${Math.min(100, videoProgress?.completionPercent ?? 0)}%` }}
            />
          </div>
        </div>

        {/* 4 Live Video & Transcript KPIs */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 text-xs">
          <div className="rounded-xl bg-[var(--surface-sunken)] border border-[var(--border-subtle)] p-3.5">
            <div className="text-[var(--foreground-muted)] font-bold">ویدیوهای دارای متن زمان‌دار</div>
            <div className="text-xl font-black text-emerald-700 dark:text-emerald-400 mt-1 tabular-nums">
              {videoProgress
                ? `${videoProgress.transcriptPackCount.toLocaleString('fa-IR')} از ${(videoProgress.transcriptPackCount + videoProgress.asrPendingRemainingCount).toLocaleString('fa-IR')}`
                : '—'}
            </div>
            <div className="text-[11px] text-[var(--foreground-muted)] mt-1">
              کل آرشیو ویدیوهای سایت: {videoProgress ? videoProgress.totalVideosInArchive.toLocaleString('fa-IR') : '—'}
            </div>
          </div>

          <div className="rounded-xl bg-[var(--surface-sunken)] border border-[var(--border-subtle)] p-3.5">
            <div className="text-[var(--foreground-muted)] font-bold">مجموع کلمات آماده در پایگاه دانش</div>
            <div className="text-xl font-black text-[var(--foreground)] mt-1 tabular-nums">
              {videoProgress ? videoProgress.totalTranscriptWords.toLocaleString('fa-IR') : '—'}
            </div>
            <div className="text-[11px] text-[var(--foreground-muted)] mt-1">
              {videoProgress
                ? `${videoProgress.totalTranscriptSegments.toLocaleString('fa-IR')} قطعهٔ زمان‌دار (MM:SS)`
                : '—'}
            </div>
          </div>

          <div className="rounded-xl bg-[var(--surface-sunken)] border border-[var(--border-subtle)] p-3.5">
            <div className="text-[var(--foreground-muted)] font-bold">باقی‌مانده در صف خودکار ۶ساعته</div>
            <div className="text-xl font-black text-amber-700 dark:text-amber-400 mt-1 tabular-nums">
              {videoProgress ? videoProgress.asrPendingRemainingCount.toLocaleString('fa-IR') : '—'}
            </div>
            <div className="text-[11px] text-[var(--foreground-muted)] mt-1">
              {videoProgress
                ? `حدود ${videoProgress.asrPendingRemainingHours.toLocaleString('fa-IR')} ساعت صوت در صف`
                : '—'}
            </div>
          </div>

          <div className="rounded-xl bg-[var(--surface-sunken)] border border-[var(--border-subtle)] p-3.5">
            <div className="text-[var(--foreground-muted)] font-bold">تفکیک روش و وضعیت</div>
            <div className="text-sm font-extrabold text-[var(--foreground)] mt-1 space-y-0.5 tabular-nums">
              <div>
                ASR تاییدشده: {videoProgress ? videoProgress.methodsBreakdown.asrVerified.toLocaleString('fa-IR') : '—'} · آرشیو: {videoProgress ? videoProgress.methodsBreakdown.vaultEditorial.toLocaleString('fa-IR') : '—'}
              </div>
              <div className="text-[11px] text-[var(--foreground-muted)] font-normal">
                بی‌کلام/خصوصی: {videoProgress ? videoProgress.asrSkippedUnavailableCount.toLocaleString('fa-IR') : '—'} · ویرایش استاد: {videoProgress ? videoProgress.methodsBreakdown.professorEdited.toLocaleString('fa-IR') : '—'}
              </div>
            </div>
          </div>
        </div>

        {/* Latest Transcribed + Next In Queue */}
        {videoProgress && (videoProgress.latestTranscribed.length > 0 || videoProgress.nextPendingSample.length > 0) && (
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 pt-1">
            {videoProgress.latestTranscribed.length > 0 && (
              <div className="rounded-xl bg-[var(--surface-sunken)] border border-[var(--border-subtle)] p-3.5 space-y-2">
                <div className="flex items-center justify-between text-xs font-extrabold text-emerald-700 dark:text-emerald-400">
                  <span className="inline-flex items-center gap-1.5">
                    <CheckCircle2 size={14} />
                    <span>آخرین ویدیوهای پیاده‌سازی‌شده</span>
                  </span>
                  <Link href={`/${locale}/media`} className="text-[11px] hover:underline">
                    مشاهده آرشیو ←
                  </Link>
                </div>
                <ul className="space-y-1.5 text-xs">
                  {videoProgress.latestTranscribed.slice(0, 4).map((item) => (
                    <li
                      key={item.key}
                      className="flex items-center justify-between gap-2 bg-[var(--surface-card)] px-2.5 py-1.5 rounded-lg border border-[var(--border-subtle)]"
                    >
                      {item.href ? (
                        <Link
                          href={item.href}
                          className="font-bold text-[var(--foreground)] hover:text-[var(--primary)] truncate"
                        >
                          {item.title}
                        </Link>
                      ) : (
                        <span className="font-bold text-[var(--foreground)] truncate">{item.title}</span>
                      )}
                      <span className="shrink-0 font-mono text-[10px] text-emerald-700 dark:text-emerald-400 tabular-nums">
                        {item.wordCount.toLocaleString('fa-IR')} کلمه
                      </span>
                    </li>
                  ))}
                </ul>
              </div>
            )}

            {videoProgress.nextPendingSample.length > 0 && (
              <div className="rounded-xl bg-[var(--surface-sunken)] border border-[var(--border-subtle)] p-3.5 space-y-2">
                <div className="flex items-center justify-between text-xs font-extrabold text-amber-800 dark:text-amber-300">
                  <span className="inline-flex items-center gap-1.5">
                    <Clock size={14} />
                    <span>ویدیوهای نوبت بعدی در صف خودکار</span>
                  </span>
                  <button
                    type="button"
                    onClick={() => onNavigateTab('video_transcripts')}
                    className="text-[11px] hover:underline cursor-pointer"
                  >
                    باز کردن استودیوی ویرایش و انتشار متون ←
                  </button>
                </div>
                <ul className="space-y-1.5 text-xs">
                  {videoProgress.nextPendingSample.map((item) => (
                    <li
                      key={item.youtubeVideoId}
                      className="flex items-center justify-between gap-2 bg-[var(--surface-card)] px-2.5 py-1.5 rounded-lg border border-[var(--border-subtle)]"
                    >
                      <span className="font-medium text-[var(--foreground)] truncate">{item.title}</span>
                      <span className="shrink-0 font-mono text-[10px] text-[var(--foreground-muted)] tabular-nums">
                        {Math.max(1, Math.round(item.durationSec / 60)).toLocaleString('fa-IR')} دقیقه
                      </span>
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </div>
        )}
      </section>

      {/* Focused Operational Metrics Row */}
      <section className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <button
          type="button"
          onClick={() => onNavigateTab('translations')}
          className="text-right rounded-2xl bg-[var(--surface-card)] border border-[var(--border-subtle)] hover:border-[var(--primary)] p-5 transition-colors"
        >
          <div className="flex items-center justify-between text-xs font-bold text-[var(--foreground-muted)] mb-2">
            <span>آرشیو کل و پوشش ۳زبانه</span>
            <Languages size={16} className="text-[var(--primary)]" />
          </div>
          <div className="text-2xl font-black text-[var(--foreground)] tabular-nums">
            {totalWorks > 0
              ? `${complete.toLocaleString('fa-IR')} / ${totalWorks.toLocaleString('fa-IR')}`
              : '—'}
          </div>
          <p className="text-xs text-[var(--foreground-muted)] mt-1">
            {stats?.missingAnyLocale
              ? `${stats.missingAnyLocale.toLocaleString('fa-IR')} اثر در صف تکمیل ترجمه`
              : 'تمامی آثار دارای متن ۳زبانه آماده کنترل'}
          </p>
        </button>

        <button
          type="button"
          onClick={() => onNavigateTab('create')}
          className="text-right rounded-2xl bg-[var(--surface-card)] border border-[var(--border-subtle)] hover:border-[var(--primary)] p-5 transition-colors"
        >
          <div className="flex items-center justify-between text-xs font-bold text-[var(--foreground-muted)] mb-2">
            <span>مسوده‌های ذخیره‌شده شما</span>
            <Save size={16} className="text-[var(--accent-gold)]" />
          </div>
          <div className="text-2xl font-black text-[var(--foreground)] tabular-nums">
            {localDraftsCount.toLocaleString('fa-IR')}
          </div>
          <p className="text-xs text-[var(--foreground-muted)] mt-1">
            ذخیره‌شده روی دستگاه بدون خطر پاک شدن با بستن صفحه
          </p>
        </button>

        <button
          type="button"
          onClick={() => onNavigateTab('enrich')}
          className="text-right rounded-2xl bg-[var(--surface-card)] border border-[var(--border-subtle)] hover:border-[var(--primary)] p-5 transition-colors"
        >
          <div className="flex items-center justify-between text-xs font-bold text-[var(--foreground-muted)] mb-2">
            <span>آثار غنی‌شده با پیوست تازه</span>
            <FolderPlus size={16} className="text-[var(--primary)]" />
          </div>
          <div className="text-2xl font-black text-[var(--foreground)] tabular-nums">
            {enriched.toLocaleString('fa-IR')}
          </div>
          <p className="text-xs text-[var(--foreground-muted)] mt-1">
            افزودن یادداشت، لینک و مدرک به {totalWorks.toLocaleString('fa-IR')} اثر آرشیو
          </p>
        </button>

        <button
          type="button"
          onClick={() => onNavigateTab('ai_system')}
          className="text-right rounded-2xl bg-[var(--surface-card)] border border-[var(--border-subtle)] hover:border-[var(--primary)] p-5 transition-colors"
        >
          <div className="flex items-center justify-between text-xs font-bold text-[var(--foreground-muted)] mb-2">
            <span>موتور ترجمه و دستیار هوشمند</span>
            <Bot size={16} className="text-[var(--accent-gold)]" />
          </div>
          <div className="text-base font-extrabold text-[var(--foreground)] mt-1">
            {aiStatus?.hasApiKeyConfigured ? 'اتصال هوشمند فعال' : 'حالت دستی (صف ترجمه)'}
          </div>
          <p className="text-xs text-[var(--foreground-muted)] mt-1.5">
            {manualQueueCount > 0
              ? `${manualQueueCount.toLocaleString('fa-IR')} اثر در صف ترجمه دستی`
              : 'آماده ترجمه دستی یا خودکار با کلید API در آینده'}
          </p>
        </button>
      </section>

      {/* Archive Collection Breakdown & Connected Studio Shortcuts */}
      <section className="grid grid-cols-1 lg:grid-cols-3 gap-5">
        <div className="lg:col-span-2 rounded-2xl bg-[var(--surface-card)] border border-[var(--border-subtle)] p-5">
          <h3 className="text-sm font-extrabold text-[var(--foreground)] mb-3">
            فهرست زنده دسته‌بندی آثار موجود در وب‌سایت
          </h3>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
            {[
              { key: 'articles', label: 'مقالات و جستارها' },
              { key: 'poems', label: 'اشعار و مصراع‌ها' },
              { key: 'videos', label: 'سخنرانی و ویدئو' },
              { key: 'books', label: 'کتاب‌ها و رساله‌ها' },
              { key: 'artworks', label: 'تابلوهای گالری' },
              { key: 'exhibitions', label: 'نمایشگاه‌ها' },
              { key: 'pages', label: 'مصاحبه‌ها و کنفرانس‌ها' },
            ].map((row) => (
              <div
                key={row.key}
                className="rounded-xl bg-[var(--surface-sunken)] border border-[var(--border-subtle)] p-3"
              >
                <div className="text-[var(--foreground-muted)]">{row.label}</div>
                <div className="text-lg font-extrabold text-[var(--foreground)] mt-1 tabular-nums">
                  {(stats?.byCollection?.[row.key] ?? 0).toLocaleString('fa-IR')}
                </div>
              </div>
            ))}
          </div>
        </div>

        <div className="rounded-2xl bg-[var(--surface-card)] border border-[var(--border-subtle)] p-5 flex flex-col justify-between gap-4">
          <div className="space-y-2">
            <h3 className="text-sm font-extrabold text-[var(--foreground)]">
              ابزارهای تخصصی متصل به پیشخوان
            </h3>
            <p className="text-xs text-[var(--foreground-muted)] leading-relaxed">
              دسترسی سریع به تنظیمات پین و کلید ورود، استودیوی کتاب ۳بعدی و مرکز پایش فنی:
            </p>
          </div>
          <div className="space-y-2.5">
            <button
              type="button"
              onClick={() => onNavigateTab('security')}
              className="w-full min-h-[44px] flex items-center justify-between px-4 py-2.5 rounded-xl bg-[var(--surface-sunken)] border border-[var(--border-subtle)] hover:border-[var(--primary)] text-xs font-bold text-[var(--foreground)] transition-colors"
            >
              <span className="flex items-center gap-2">
                <KeyRound size={16} className="text-[var(--primary)]" />
                <span>تغییر پین و کلید ورود پیشخوان</span>
              </span>
              <ArrowUpLeft size={15} />
            </button>
            <Link
              href={`/${locale}/book-studio`}
              className="w-full min-h-[44px] flex items-center justify-between px-4 py-2.5 rounded-xl bg-[var(--surface-sunken)] border border-[var(--border-subtle)] hover:border-[var(--primary)] text-xs font-bold text-[var(--foreground)] transition-colors"
            >
              <span className="flex items-center gap-2">
                <BookOpen size={16} className="text-[var(--primary)]" />
                <span>استودیوی مهندسی کتاب‌های سه‌بعدی</span>
              </span>
              <ArrowUpLeft size={15} />
            </Link>
            <Link
              href={`/${locale}/system-status`}
              className="w-full min-h-[44px] flex items-center justify-between px-4 py-2.5 rounded-xl bg-[var(--surface-sunken)] border border-[var(--border-subtle)] hover:border-[var(--primary)] text-xs font-bold text-[var(--foreground)] transition-colors"
            >
              <span className="flex items-center gap-2">
                <Activity size={16} className="text-[var(--primary)]" />
                <span>مرکز وضعیت سیستم و گواهی سلامت</span>
              </span>
              <ArrowUpLeft size={15} />
            </Link>
          </div>
        </div>
      </section>
    </div>
  );
}
