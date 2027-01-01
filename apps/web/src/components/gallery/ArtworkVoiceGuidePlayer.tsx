'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';
import { ChevronDown, ChevronUp, Mic, Pause, Play, RotateCcw, RotateCw, Volume2 } from 'lucide-react';
import type { ArtworkVoiceMessage, Locale } from '@makaremi/shared';

interface ArtworkVoiceGuidePlayerProps {
  messages: ArtworkVoiceMessage[];
  activePlateId?: string | null;
  activePlateUrl?: string | null;
  activePhotoAssetId?: string | null;
  artworkTitle: string;
  locale: Locale;
}

const PLAYBACK_RATES = [0.75, 1, 1.25, 1.5, 2];

function formatClock(sec: number): string {
  if (!Number.isFinite(sec) || sec < 0) return '00:00';
  const s = Math.floor(sec);
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const rem = s % 60;
  return h > 0
    ? `${h}:${String(m).padStart(2, '0')}:${String(rem).padStart(2, '0')}`
    : `${String(m).padStart(2, '0')}:${String(rem).padStart(2, '0')}`;
}

export function ArtworkVoiceGuidePlayer({
  messages,
  activePlateId,
  activePlateUrl,
  activePhotoAssetId,
  artworkTitle,
  locale,
}: ArtworkVoiceGuidePlayerProps) {
  const isFa = locale === 'fa';
  const isFr = locale === 'fr';
  const tx = (fa: string, fr: string, en: string) => (isFa ? fa : isFr ? fr : en);

  // Resolve plate-specific messages (including Cross-Gallery DAM photoAssetId inheritance) first, followed by series-level messages
  const resolvedMessages = useMemo(() => {
    const plateMatches = messages.filter(
      (m) =>
        (activePhotoAssetId && m.photoAssetId === activePhotoAssetId) ||
        (activePlateId && String(m.plateId) === String(activePlateId)) ||
        (activePlateUrl && m.plateImageUrl === activePlateUrl)
    );
    const seriesMatches = messages.filter((m) => !m.plateId && !m.plateImageUrl && !m.photoAssetId);
    const combined = [...plateMatches, ...seriesMatches];
    // Prioritize current site locale first inside each tier
    return combined.sort((a, b) => {
      const aPlate = Boolean(a.plateId || a.plateImageUrl || a.photoAssetId) ? 0 : 1;
      const bPlate = Boolean(b.plateId || b.plateImageUrl || b.photoAssetId) ? 0 : 1;
      if (aPlate !== bPlate) return aPlate - bPlate;
      const aLoc = a.locale === locale ? 0 : 1;
      const bLoc = b.locale === locale ? 0 : 1;
      return aLoc - bLoc;
    });
  }, [messages, activePlateId, activePlateUrl, activePhotoAssetId, locale]);

  const [selectedId, setSelectedId] = useState<string>(resolvedMessages[0]?.id || '');
  const [isPlaying, setIsPlaying] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [rateIdx, setRateIdx] = useState(1);
  const [showTranscript, setShowTranscript] = useState(false);
  const audioRef = useRef<HTMLAudioElement | null>(null);

  useEffect(() => {
    if (!resolvedMessages.some((m) => m.id === selectedId)) {
      setSelectedId(resolvedMessages[0]?.id || '');
      setIsPlaying(false);
      setCurrentTime(0);
    }
  }, [resolvedMessages, selectedId]);

  const activeMessage = resolvedMessages.find((m) => m.id === selectedId) || resolvedMessages[0];

  useEffect(() => {
    setIsPlaying(false);
    setCurrentTime(0);
    setDuration(activeMessage?.durationSeconds || 0);
    if (audioRef.current) {
      audioRef.current.pause();
      audioRef.current.currentTime = 0;
      audioRef.current.playbackRate = PLAYBACK_RATES[rateIdx];
    }
  }, [activeMessage?.id, activeMessage?.durationSeconds, rateIdx]);

  if (!activeMessage) return null;

  const peaks =
    activeMessage.waveformPeaks && activeMessage.waveformPeaks.length >= 16
      ? activeMessage.waveformPeaks
      : Array.from({ length: 48 }, (_, i) =>
          Number((0.22 + 0.68 * Math.abs(Math.sin(i * 0.43 + 0.8))).toFixed(2))
        );

  const effectiveDuration = duration > 0 ? duration : activeMessage.durationSeconds || 1;
  const progressRatio = Math.max(0, Math.min(1, currentTime / effectiveDuration));
  const isPlateSpecific = Boolean(activeMessage.plateId || activeMessage.plateImageUrl);

  const togglePlay = () => {
    const audio = audioRef.current;
    if (!audio) return;
    if (isPlaying) {
      audio.pause();
      setIsPlaying(false);
    } else {
      audio.playbackRate = PLAYBACK_RATES[rateIdx];
      audio.play().then(() => setIsPlaying(true)).catch(() => setIsPlaying(false));
    }
  };

  const seekBy = (delta: number) => {
    const audio = audioRef.current;
    if (!audio) return;
    const next = Math.max(0, Math.min(effectiveDuration, audio.currentTime + delta));
    audio.currentTime = next;
    setCurrentTime(next);
  };

  const seekToRatio = (ratio: number) => {
    const audio = audioRef.current;
    if (!audio) return;
    const next = Math.max(0, Math.min(effectiveDuration, ratio * effectiveDuration));
    audio.currentTime = next;
    setCurrentTime(next);
  };

  const cycleRate = () => {
    const next = (rateIdx + 1) % PLAYBACK_RATES.length;
    setRateIdx(next);
    if (audioRef.current) {
      audioRef.current.playbackRate = PLAYBACK_RATES[next];
    }
  };

  return (
    <section
      aria-label={tx('پیام صوتی استاد درباره این خط‌نقاشی', 'Message vocal de l’artiste', 'Artist voice message')}
      className="rounded-2xl bg-gradient-to-br from-amber-50/90 via-[var(--surface-card)] to-[var(--surface-sunken)] dark:from-amber-950/30 dark:via-[var(--surface-card)] dark:to-[var(--surface-sunken)] border border-amber-500/35 p-5 space-y-4 shadow-sm"
    >
      <audio
        ref={audioRef}
        src={activeMessage.audioUrl}
        preload="metadata"
        onTimeUpdate={(e) => setCurrentTime(e.currentTarget.currentTime)}
        onLoadedMetadata={(e) => {
          if (Number.isFinite(e.currentTarget.duration) && e.currentTarget.duration > 0) {
            setDuration(e.currentTarget.duration);
          }
        }}
        onEnded={() => setIsPlaying(false)}
      />

      {/* Top Row */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3 min-w-0">
          <div className="w-10 h-10 rounded-full bg-amber-600/15 border border-amber-500/40 text-amber-700 dark:text-amber-300 flex items-center justify-center shrink-0">
            <Mic size={18} />
          </div>
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-xs font-extrabold text-amber-800 dark:text-amber-300">
                {tx(
                  'بشنوید با صدای استاد دکتر حسن مکارمی',
                  'Écouter la voix du Dr Hassan Makaremi',
                  'Listen in Dr. Hassan Makaremi’s Voice'
                )}
              </span>
              <span className="px-2 py-0.5 rounded-full bg-[var(--surface-card)] border border-[var(--border-subtle)] text-[10px] font-bold text-[var(--foreground-muted)]">
                {isPlateSpecific
                  ? tx('اختصاصی این تابلو', 'Spécifique à cette toile', 'For this plate')
                  : tx('معرفی این مجموعه', 'Introduction de la série', 'Series guide')}
              </span>
            </div>
            <h4 className="text-sm font-bold text-[var(--foreground)] truncate mt-0.5">
              {activeMessage.title || artworkTitle}
            </h4>
          </div>
        </div>

        {/* Switcher when multiple voice notes exist (e.g. FA + FR or Plate + Series) */}
        {resolvedMessages.length > 1 && (
          <div className="flex flex-wrap items-center gap-1.5">
            {resolvedMessages.map((m, idx) => (
              <button
                key={m.id}
                type="button"
                onClick={() => setSelectedId(m.id)}
                className={`px-2.5 py-1 rounded-lg text-[11px] font-bold border transition-colors cursor-pointer ${
                  m.id === activeMessage.id
                    ? 'bg-[var(--primary)] text-[var(--primary-foreground)] border-[var(--primary)]'
                    : 'bg-[var(--surface-card)] text-[var(--foreground-muted)] border-[var(--border-subtle)] hover:text-[var(--foreground)]'
                }`}
              >
                {m.locale.toUpperCase()} {m.plateId ? tx('· تابلو', '· Toile', '· Plate') : tx('· مجموعه', '· Série', '· Series')}{' '}
                {resolvedMessages.length > 2 ? `#${idx + 1}` : ''}
              </button>
            ))}
          </div>
        )}
      </div>

      {/* Controls + Interactive Waveform */}
      <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-4">
        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={togglePlay}
            aria-label={isPlaying ? tx('توقف', 'Pause', 'Pause') : tx('پخش', 'Lire', 'Play')}
            className="w-12 h-12 rounded-full bg-[var(--primary)] hover:bg-[var(--primary-hover)] text-[var(--primary-foreground)] flex items-center justify-center shadow-md transition-transform active:scale-95 cursor-pointer"
          >
            {isPlaying ? <Pause size={19} /> : <Play size={19} className="ms-0.5" />}
          </button>

          <button
            type="button"
            onClick={() => seekBy(-15)}
            aria-label={tx('۱۵ ثانیه به عقب', 'Reculer 15s', 'Back 15s')}
            className="px-2.5 py-1.5 rounded-xl bg-[var(--surface-card)] border border-[var(--border-subtle)] text-[11px] font-mono font-bold text-[var(--foreground)] hover:border-[var(--primary)] inline-flex items-center gap-1 cursor-pointer"
          >
            <RotateCcw size={12} />
            <span>15</span>
          </button>

          <button
            type="button"
            onClick={() => seekBy(15)}
            aria-label={tx('۱۵ ثانیه به جلو', 'Avancer 15s', 'Forward 15s')}
            className="px-2.5 py-1.5 rounded-xl bg-[var(--surface-card)] border border-[var(--border-subtle)] text-[11px] font-mono font-bold text-[var(--foreground)] hover:border-[var(--primary)] inline-flex items-center gap-1 cursor-pointer"
          >
            <span>15</span>
            <RotateCw size={12} />
          </button>

          <button
            type="button"
            onClick={cycleRate}
            title={tx('تغییر سرعت پخش', 'Vitesse de lecture', 'Playback speed')}
            className="px-2.5 py-1.5 rounded-xl bg-[var(--surface-card)] border border-[var(--border-subtle)] text-[11px] font-mono font-extrabold text-[var(--primary)] hover:border-[var(--primary)] cursor-pointer tabular-nums"
          >
            {PLAYBACK_RATES[rateIdx]}×
          </button>
        </div>

        {/* Waveform Scrubber (Always LTR timeline) */}
        <div className="flex-1 space-y-1.5 min-w-0" dir="ltr">
          <div
            role="slider"
            aria-label={tx('نوار پیشرفت صوت', 'Progression audio', 'Audio progress')}
            aria-valuemin={0}
            aria-valuemax={Math.round(effectiveDuration)}
            aria-valuenow={Math.round(currentTime)}
            tabIndex={0}
            onClick={(e) => {
              const rect = e.currentTarget.getBoundingClientRect();
              const ratio = (e.clientX - rect.left) / Math.max(1, rect.width);
              seekToRatio(ratio);
            }}
            className="h-11 px-2 rounded-xl bg-[var(--surface-card)] border border-[var(--border-subtle)] flex items-center gap-[3px] cursor-pointer"
          >
            {peaks.map((pk, idx) => {
              const barRatio = idx / peaks.length;
              const active = barRatio <= progressRatio;
              return (
                <span
                  key={idx}
                  className={`flex-1 rounded-full transition-colors ${
                    active ? 'bg-amber-600 dark:bg-amber-400' : 'bg-[var(--border-medium)]/75'
                  }`}
                  style={{ height: `${Math.max(16, Math.round(pk * 92))}%` }}
                />
              );
            })}
          </div>
          <div className="flex items-center justify-between text-[11px] font-mono text-[var(--foreground-muted)] tabular-nums px-1">
            <span>{formatClock(currentTime)}</span>
            <span className="inline-flex items-center gap-1">
              <Volume2 size={11} />
              {formatClock(effectiveDuration)}
            </span>
          </div>
        </div>
      </div>

      {/* Optional Collapsible Transcript */}
      {activeMessage.transcriptMarkdown && (
        <div className="border-t border-amber-500/20 pt-3">
          <button
            type="button"
            onClick={() => setShowTranscript((v) => !v)}
            className="inline-flex items-center gap-1.5 text-xs font-bold text-[var(--primary)] hover:underline cursor-pointer"
          >
            {showTranscript ? <ChevronUp size={14} /> : <ChevronDown size={14} />}
            <span>
              {showTranscript
                ? tx('بستن متن همراه گفتار', 'Masquer la transcription', 'Hide transcript')
                : tx('مشاهده متن همراه گفتار استاد', 'Lire la transcription', 'Read artist transcript')}
            </span>
          </button>
          {showTranscript && (
            <p
              dir={activeMessage.locale === 'fa' ? 'rtl' : 'ltr'}
              className="mt-2.5 text-xs sm:text-sm text-[var(--foreground)] leading-relaxed whitespace-pre-line bg-[var(--surface-card)] rounded-xl border border-[var(--border-subtle)] p-4"
            >
              {activeMessage.transcriptMarkdown}
            </p>
          )}
        </div>
      )}
    </section>
  );
}
