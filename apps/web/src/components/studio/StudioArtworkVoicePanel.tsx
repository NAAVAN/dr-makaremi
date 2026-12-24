'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  CheckCircle2,
  Cloud,
  Database,
  Images,
  Loader2,
  Mic,
  Search,
  Trash2,
  Volume2,
} from 'lucide-react';
import type { ArtworkVoiceMessage, Locale } from '@makaremi/shared';
import { resolveProxiedMediaUrl } from '@/lib/media-url';
import { formatBytesFa } from '@/lib/studio/media-gatekeeper';
import { UnlimitedVoiceStudioRecorder, type UnlimitedVoiceResult } from './UnlimitedVoiceStudioRecorder';

interface StudioArtworkPlate {
  index: number;
  id: string;
  url: string;
  title: string;
  alt: string;
}

interface StudioArtworkVoiceItem {
  id: string;
  slug: string;
  year: number;
  medium: string;
  dimensions: string;
  imageUrl: string | null;
  titleFa: string;
  titleFr: string;
  titleEn: string;
  plates: StudioArtworkPlate[];
  voiceMessages: ArtworkVoiceMessage[];
}

interface StudioArtworkVoicePanelProps {
  initialArtworkSlug?: string | null;
  onVoiceUpdated?: () => void;
}

function formatHms(sec: number): string {
  const s = Math.max(0, Math.floor(sec));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const rem = s % 60;
  return h > 0
    ? `${h}:${String(m).padStart(2, '0')}:${String(rem).padStart(2, '0')}`
    : `${String(m).padStart(2, '0')}:${String(rem).padStart(2, '0')}`;
}

export function StudioArtworkVoicePanel({
  initialArtworkSlug,
  onVoiceUpdated,
}: StudioArtworkVoicePanelProps) {
  const [artworks, setArtworks] = useState<StudioArtworkVoiceItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [storageInfo, setStorageInfo] = useState<{ vercelBlobEnabled: boolean; neonEnabled: boolean } | null>(null);
  const [stats, setStats] = useState<{
    totalSeries: number;
    totalPlates: number;
    totalVoiceMessages: number;
    seriesWithVoice: number;
  } | null>(null);

  const [filterMode, setFilterMode] = useState<'all' | 'with_voice' | 'without_voice'>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedSlug, setSelectedSlug] = useState<string>(initialArtworkSlug || '');
  const [selectedPlateId, setSelectedPlateId] = useState<string | null>(null); // null => whole series
  const [voiceLocale, setVoiceLocale] = useState<Locale>('fa');
  const [voiceTitle, setVoiceTitle] = useState('');
  const [feedback, setFeedback] = useState<{ ok: boolean; msg: string } | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);

  const loadArtworks = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch('/api/studio/artworks/voice', { cache: 'no-store' });
      const data = await res.json();
      if (res.ok && data?.ok) {
        const list = (data.artworks || []) as StudioArtworkVoiceItem[];
        setArtworks(list);
        setStats(data.stats || null);
        setStorageInfo(data.storage || null);
        setSelectedSlug((prev) => {
          if (prev && list.some((a) => a.slug === prev)) return prev;
          if (initialArtworkSlug && list.some((a) => a.slug === initialArtworkSlug)) return initialArtworkSlug;
          return list[0]?.slug || '';
        });
      }
    } finally {
      setLoading(false);
    }
  }, [initialArtworkSlug]);

  useEffect(() => {
    loadArtworks();
  }, [loadArtworks]);

  const filteredArtworks = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return artworks.filter((a) => {
      if (filterMode === 'with_voice' && a.voiceMessages.length === 0) return false;
      if (filterMode === 'without_voice' && a.voiceMessages.length > 0) return false;
      if (!q) return true;
      return `${a.titleFa} ${a.titleFr} ${a.titleEn} ${a.slug}`.toLowerCase().includes(q);
    });
  }, [artworks, filterMode, searchQuery]);

  const activeArtwork = useMemo(
    () => artworks.find((a) => a.slug === selectedSlug) || filteredArtworks[0] || artworks[0] || null,
    [artworks, filteredArtworks, selectedSlug]
  );

  const activePlate = useMemo(() => {
    if (!activeArtwork || !selectedPlateId) return null;
    return activeArtwork.plates.find((p) => p.id === selectedPlateId) || null;
  }, [activeArtwork, selectedPlateId]);

  const relevantVoiceMessages = useMemo(() => {
    if (!activeArtwork) return [];
    if (!selectedPlateId) {
      return activeArtwork.voiceMessages.filter((m) => !m.plateId);
    }
    return activeArtwork.voiceMessages.filter(
      (m) => m.plateId === selectedPlateId || (activePlate && m.plateImageUrl === activePlate.url)
    );
  }, [activeArtwork, selectedPlateId, activePlate]);

  const handleVoiceUploaded = async (result: UnlimitedVoiceResult) => {
    if (!activeArtwork) return;
    setFeedback(null);
    const res = await fetch('/api/studio/artworks/voice', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        artworkSlug: activeArtwork.slug,
        plateId: activePlate ? activePlate.id : null,
        plateIndex: activePlate ? activePlate.index : null,
        plateImageUrl: activePlate ? activePlate.url : null,
        locale: voiceLocale,
        title:
          voiceTitle.trim() ||
          (activePlate
            ? `گفتار استاد درباره تابلو شماره ${(activePlate.index + 1).toLocaleString('fa-IR')} از «${activeArtwork.titleFa}»`
            : `معرفی صوتی مجموعه «${activeArtwork.titleFa}»`),
        audioUrl: result.asset.url || result.asset.dataUrl,
        assetId: result.asset.assetId,
        mimeType: result.asset.mimeType,
        sizeBytes: result.asset.sizeBytes,
        durationSeconds: result.durationSeconds,
        waveformPeaks: result.waveformPeaks,
        transcriptMarkdown: result.transcriptMarkdown || undefined,
        storageBackend: result.storageTier,
      }),
    });
    const json = await res.json().catch(() => null);
    if (!res.ok || !json?.ok) {
      throw new Error(json?.error || 'ذخیره اطلاعات پیام صوتی در سرور با خطا مواجه شد.');
    }

    setVoiceTitle('');
    setFeedback({ ok: true, msg: json.message });
    await loadArtworks();
    onVoiceUpdated?.();
  };

  const handleDeleteVoice = async (artworkSlug: string, messageId: string) => {
    setDeletingId(messageId);
    setFeedback(null);
    try {
      const res = await fetch('/api/studio/artworks/voice', {
        method: 'DELETE',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ artworkSlug, messageId }),
      });
      const json = await res.json().catch(() => null);
      if (res.ok && json?.ok) {
        setFeedback({ ok: true, msg: json.message });
        await loadArtworks();
        onVoiceUpdated?.();
      } else {
        setFeedback({ ok: false, msg: json?.error || 'حذف پیام صوتی ناموفق بود.' });
      }
    } finally {
      setDeletingId(null);
    }
  };

  const previewImageUrl = activePlate
    ? resolveProxiedMediaUrl(activePlate.url, 'art', activePlate.title) || activePlate.url
    : resolveProxiedMediaUrl(activeArtwork?.imageUrl, 'art', activeArtwork?.titleFa) || activeArtwork?.imageUrl;

  if (loading && artworks.length === 0) {
    return (
      <div className="py-20 flex items-center justify-center gap-2 text-sm text-[var(--foreground-muted)]">
        <Loader2 size={18} className="animate-spin text-[var(--primary)]" />
        <span>در حال بارگذاری گنجینه خط‌نقاشی‌ها و پیام‌های صوتی...</span>
      </div>
    );
  }

  return (
    <div className="space-y-5">
      {/* Top Status & Storage Tier Banner */}
      <div className="rounded-2xl bg-[var(--surface-card)] border border-[var(--border-subtle)] p-4 flex flex-wrap items-center justify-between gap-3">
        <div className="space-y-1">
          <div className="inline-flex items-center gap-2 text-sm font-black text-[var(--foreground)]">
            <Mic size={17} className="text-[var(--primary)]" />
            <span>استودیوی پیام صوتی استاد برای خط‌نقاشی‌ها (بدون محدودیت زمانی)</span>
          </div>
          <p className="text-xs text-[var(--foreground-muted)]">
            برای هر یک از{' '}
            <strong className="text-[var(--foreground)]">
              {(stats?.totalSeries || artworks.length).toLocaleString('fa-IR')} مجموعه
            </strong>{' '}
            یا هر یک از{' '}
            <strong className="text-[var(--foreground)]">
              {(stats?.totalPlates || 0).toLocaleString('fa-IR')} تابلوی منفرد
            </strong>{' '}
            می‌توانید یک یا چند پیام صوتی به فارسی، فرانسوی یا انگلیسی ضبط و فوراً روی گالری منتشر کنید.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 text-xs">
          <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-amber-500/10 border border-amber-500/30 font-bold text-amber-800 dark:text-amber-300 tabular-nums">
            <Volume2 size={14} />
            <span>{(stats?.totalVoiceMessages || 0).toLocaleString('fa-IR')} پیام صوتی ثبت‌شده</span>
          </span>
          <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[var(--surface-sunken)] border border-[var(--border-subtle)] font-bold text-[var(--foreground)]">
            {storageInfo?.vercelBlobEnabled ? (
              <>
                <Cloud size={14} className="text-emerald-600" />
                <span>ذخیره‌سازی دوحالته: Vercel Blob CDN فعال (تا ۵ ترابایت)</span>
              </>
            ) : (
              <>
                <Database size={14} className="text-[var(--primary)]" />
                <span>ذخیره‌سازی ابری تکه‌تکه فعال (تا ۵۰۰ مگابایت / ~۳۵ ساعت صوت)</span>
              </>
            )}
          </span>
        </div>
      </div>

      {feedback && (
        <div
          className={`rounded-xl border p-3.5 text-xs font-bold flex items-center gap-2 ${
            feedback.ok
              ? 'border-emerald-500/60 bg-emerald-50/70 dark:bg-emerald-950/30 text-emerald-900 dark:text-emerald-200'
              : 'border-red-500/60 bg-red-50/70 dark:bg-red-950/30 text-red-900 dark:text-red-200'
          }`}
        >
          <CheckCircle2 size={16} className="shrink-0" />
          <span>{feedback.msg}</span>
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Right Sidebar: Series List */}
        <aside className="lg:col-span-4 rounded-2xl bg-[var(--surface-card)] border border-[var(--border-subtle)] p-4 space-y-3">
          <div className="flex items-center gap-1.5">
            {(
              [
                { id: 'all', label: `همه (${artworks.length})` },
                { id: 'with_voice', label: `صدادار (${stats?.seriesWithVoice || 0})` },
                { id: 'without_voice', label: `بدون صدا (${artworks.length - (stats?.seriesWithVoice || 0)})` },
              ] as const
            ).map((f) => (
              <button
                key={f.id}
                type="button"
                onClick={() => setFilterMode(f.id)}
                className={`flex-1 py-1.5 px-2 rounded-xl text-[11px] font-bold border transition-colors cursor-pointer ${
                  filterMode === f.id
                    ? 'bg-[var(--primary)] text-[var(--primary-foreground)] border-[var(--primary)]'
                    : 'bg-[var(--surface-sunken)] text-[var(--foreground-muted)] border-[var(--border-subtle)]'
                }`}
              >
                {f.label}
              </button>
            ))}
          </div>

          <div className="relative">
            <Search size={15} className="absolute right-3 top-1/2 -translate-y-1/2 text-[var(--foreground-muted)]" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="جستجوی نام مجموعه خط‌نقاشی..."
              className="w-full min-h-[40px] rounded-xl bg-[var(--surface-sunken)] border border-[var(--border-medium)] pr-9 pl-3 text-xs text-[var(--foreground)] focus:border-[var(--primary)] focus:outline-none"
            />
          </div>

          <div className="space-y-2 max-h-[620px] overflow-y-auto pl-1">
            {filteredArtworks.map((art) => {
              const isSelected = activeArtwork?.slug === art.slug;
              const thumb = resolveProxiedMediaUrl(art.imageUrl, 'art', art.titleFa) || art.imageUrl;
              return (
                <button
                  key={art.slug}
                  type="button"
                  onClick={() => {
                    setSelectedSlug(art.slug);
                    setSelectedPlateId(null);
                    setFeedback(null);
                  }}
                  className={`w-full text-right rounded-xl border p-2.5 flex items-center gap-3 transition-colors cursor-pointer ${
                    isSelected
                      ? 'border-[var(--primary)] bg-[var(--primary-light)]'
                      : 'border-[var(--border-subtle)] bg-[var(--surface-sunken)] hover:border-[var(--primary)]'
                  }`}
                >
                  <div className="w-14 h-14 rounded-lg overflow-hidden bg-neutral-900 shrink-0">
                    {thumb ? (
                      <img src={thumb} alt={art.titleFa} className="w-full h-full object-cover" loading="lazy" />
                    ) : (
                      <div className="w-full h-full flex items-center justify-center text-[var(--foreground-muted)]">
                        <Images size={18} />
                      </div>
                    )}
                  </div>
                  <div className="min-w-0 flex-1 space-y-1">
                    <div className="text-xs font-extrabold text-[var(--foreground)] line-clamp-2 leading-snug">
                      {art.titleFa}
                    </div>
                    <div className="flex items-center justify-between text-[10px] text-[var(--foreground-muted)] font-mono">
                      <span>{art.year} · {art.plates.length} تابلو</span>
                      {art.voiceMessages.length > 0 && (
                        <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-amber-500/15 text-amber-800 dark:text-amber-300 font-sans font-bold">
                          <Mic size={10} />
                          {art.voiceMessages.length}
                        </span>
                      )}
                    </div>
                  </div>
                </button>
              );
            })}
          </div>
        </aside>

        {/* Main Workspace: Visual Painting Preview + Plate Selector + Unlimited Recorder */}
        <div className="lg:col-span-8 space-y-5">
          {activeArtwork && (
            <>
              {/* Painting Visual & Plate Scope Selector */}
              <div className="rounded-2xl bg-[var(--surface-card)] border border-[var(--border-subtle)] p-5 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--border-subtle)] pb-3">
                  <div>
                    <h2 className="text-base font-black text-[var(--foreground)]">{activeArtwork.titleFa}</h2>
                    <p className="text-xs text-[var(--foreground-muted)]">
                      {activePlate
                        ? `دامنه ضبط فعلی: تابلوی شماره ${(activePlate.index + 1).toLocaleString('fa-IR')} از ${activeArtwork.plates.length.toLocaleString('fa-IR')}`
                        : `دامنه ضبط فعلی: معرفی کلی مجموعه (${activeArtwork.plates.length.toLocaleString('fa-IR')} تابلو)`}
                    </p>
                  </div>

                  <button
                    type="button"
                    onClick={() => setSelectedPlateId(null)}
                    className={`px-3 py-1.5 rounded-xl text-xs font-bold border transition-colors cursor-pointer ${
                      !selectedPlateId
                        ? 'bg-[var(--primary)] text-[var(--primary-foreground)] border-[var(--primary)]'
                        : 'bg-[var(--surface-sunken)] text-[var(--foreground)] border-[var(--border-subtle)] hover:border-[var(--primary)]'
                    }`}
                  >
                    معرفی کلی مجموعه
                  </button>
                </div>

                {/* Large Preview so Dr. Makaremi can gaze directly at his artwork while speaking */}
                <div className="grid grid-cols-1 md:grid-cols-12 gap-4 items-center">
                  <div className="md:col-span-6 aspect-[4/3] rounded-2xl overflow-hidden bg-neutral-950 border border-[var(--border-subtle)] flex items-center justify-center">
                    {previewImageUrl ? (
                      <img
                        src={previewImageUrl}
                        alt={activePlate?.title || activeArtwork.titleFa}
                        className="w-full h-full object-contain"
                      />
                    ) : (
                      <Images size={36} className="text-neutral-500" />
                    )}
                  </div>

                  <div className="md:col-span-6 space-y-3">
                    <div>
                      <span className="block text-xs font-bold text-[var(--foreground)] mb-1.5">
                        زبان گفتار پیام صوتی
                      </span>
                      <div className="grid grid-cols-3 gap-2">
                        {(
                          [
                            { code: 'fa', label: 'فارسی' },
                            { code: 'fr', label: 'فرانسوی' },
                            { code: 'en', label: 'انگلیسی' },
                          ] as const
                        ).map((l) => (
                          <button
                            key={l.code}
                            type="button"
                            onClick={() => setVoiceLocale(l.code)}
                            className={`py-2 rounded-xl text-xs font-bold border transition-colors cursor-pointer ${
                              voiceLocale === l.code
                                ? 'bg-[var(--primary)] text-[var(--primary-foreground)] border-[var(--primary)]'
                                : 'bg-[var(--surface-sunken)] text-[var(--foreground)] border-[var(--border-subtle)]'
                            }`}
                          >
                            {l.label}
                          </button>
                        ))}
                      </div>
                    </div>

                    <div>
                      <label className="block text-xs font-bold text-[var(--foreground)] mb-1">
                        عنوان کوتاه پیام صوتی (اختیاری)
                      </label>
                      <input
                        type="text"
                        dir={voiceLocale === 'fa' ? 'rtl' : 'ltr'}
                        value={voiceTitle}
                        onChange={(e) => setVoiceTitle(e.target.value)}
                        placeholder={
                          voiceLocale === 'fa'
                            ? 'مثلاً: داستان شکل‌گیری این خط‌نقاشی در پاریس...'
                            : 'Ex: Genèse de cette calligraphie-peinture...'
                        }
                        className="w-full min-h-[42px] rounded-xl bg-[var(--surface-sunken)] border border-[var(--border-medium)] px-3 text-xs text-[var(--foreground)]"
                      />
                    </div>
                  </div>
                </div>

                {/* Individual Plates Filmstrip */}
                {activeArtwork.plates.length > 0 && (
                  <div className="space-y-2 pt-2 border-t border-[var(--border-subtle)]">
                    <div className="text-[11px] font-bold text-[var(--foreground-muted)]">
                      انتخاب یک تابلوی مشخص برای ضبط پیام صوتی اختصاصی همان تابلو ({activeArtwork.plates.length.toLocaleString('fa-IR')} تابلو):
                    </div>
                    <div className="flex items-center gap-2 overflow-x-auto pb-2">
                      {activeArtwork.plates.map((plate) => {
                        const isPlateSelected = selectedPlateId === plate.id;
                        const hasPlateVoice = activeArtwork.voiceMessages.some(
                          (m) => m.plateId === plate.id || m.plateImageUrl === plate.url
                        );
                        const thumbUrl = resolveProxiedMediaUrl(plate.url, 'art', plate.title) || plate.url;
                        return (
                          <button
                            key={`${plate.id}-${plate.index}`}
                            type="button"
                            onClick={() => setSelectedPlateId(plate.id)}
                            title={plate.title}
                            className={`relative shrink-0 w-16 h-16 rounded-xl overflow-hidden border-2 transition-all cursor-pointer ${
                              isPlateSelected
                                ? 'border-[var(--primary)] ring-2 ring-[var(--primary)]/30 scale-105'
                                : 'border-transparent opacity-80 hover:opacity-100'
                            }`}
                          >
                            <img src={thumbUrl} alt={plate.title} loading="lazy" className="w-full h-full object-cover" />
                            <span className="absolute bottom-0.5 start-0.5 px-1 rounded bg-black/75 text-white text-[9px] font-mono">
                              {plate.index + 1}
                            </span>
                            {hasPlateVoice && (
                              <span
                                title="دارای صدای استاد"
                                className="absolute top-0.5 end-0.5 w-4 h-4 rounded-full bg-amber-500 text-white flex items-center justify-center shadow"
                              >
                                <Mic size={9} />
                              </span>
                            )}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                )}
              </div>

              {/* Unlimited Duration Studio Recorder */}
              <UnlimitedVoiceStudioRecorder
                key={`${activeArtwork.slug}:${selectedPlateId || 'series'}`}
                targetKey={`${activeArtwork.slug}_${selectedPlateId || 'series'}`}
                targetTitle={
                  activePlate
                    ? `${activeArtwork.titleFa} — تابلو شماره ${(activePlate.index + 1).toLocaleString('fa-IR')}`
                    : `${activeArtwork.titleFa} (کل مجموعه)`
                }
                locale={voiceLocale}
                onUploaded={handleVoiceUploaded}
              />

              {/* Existing Voice Messages for Selected Scope */}
              <div className="rounded-2xl bg-[var(--surface-card)] border border-[var(--border-subtle)] p-5 space-y-3">
                <div className="flex items-center justify-between border-b border-[var(--border-subtle)] pb-2.5">
                  <h3 className="text-sm font-extrabold text-[var(--foreground)] flex items-center gap-2">
                    <Volume2 size={16} className="text-amber-600" />
                    <span>
                      پیام‌های صوتی منتشرشده برای این {activePlate ? 'تابلو' : 'مجموعه'} ({relevantVoiceMessages.length.toLocaleString('fa-IR')})
                    </span>
                  </h3>
                  <span className="text-[11px] text-[var(--foreground-muted)]">
                    کل پیام‌های این مجموعه: {activeArtwork.voiceMessages.length.toLocaleString('fa-IR')}
                  </span>
                </div>

                {relevantVoiceMessages.length === 0 ? (
                  <p className="text-xs text-[var(--foreground-muted)] py-4 text-center">
                    هنوز پیام صوتی برای این {activePlate ? 'تابلو' : 'مجموعه'} ثبت نشده است؛ از استودیوی بالا ضبط را آغاز کنید.
                  </p>
                ) : (
                  <div className="space-y-3">
                    {relevantVoiceMessages.map((msg) => (
                      <div
                        key={msg.id}
                        className="rounded-xl bg-[var(--surface-sunken)] border border-[var(--border-subtle)] p-3.5 space-y-2.5"
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                          <div className="flex items-center gap-2 min-w-0">
                            <span className="px-2 py-0.5 rounded-md bg-[var(--primary)] text-[var(--primary-foreground)] font-mono text-[10px] font-bold uppercase">
                              {msg.locale}
                            </span>
                            <span className="font-bold text-[var(--foreground)] truncate">
                              {msg.title || 'پیام صوتی استاد'}
                            </span>
                          </div>
                          <div className="flex items-center gap-2 text-[11px] font-mono text-[var(--foreground-muted)]">
                            <span>{formatHms(msg.durationSeconds)}</span>
                            <span>·</span>
                            <span>{formatBytesFa(msg.sizeBytes)}</span>
                            <button
                              type="button"
                              disabled={deletingId === msg.id}
                              onClick={() => handleDeleteVoice(activeArtwork.slug, msg.id)}
                              className="p-1.5 rounded-lg text-red-600 hover:bg-red-500/10 cursor-pointer disabled:opacity-40"
                              title="حذف این پیام صوتی"
                            >
                              {deletingId === msg.id ? <Loader2 size={13} className="animate-spin" /> : <Trash2 size={13} />}
                            </button>
                          </div>
                        </div>
                        <audio controls src={msg.audioUrl} preload="metadata" className="w-full h-9" />
                        {msg.transcriptMarkdown && (
                          <p className="text-xs text-[var(--foreground-muted)] leading-relaxed whitespace-pre-line border-t border-[var(--border-subtle)] pt-2">
                            {msg.transcriptMarkdown}
                          </p>
                        )}
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
