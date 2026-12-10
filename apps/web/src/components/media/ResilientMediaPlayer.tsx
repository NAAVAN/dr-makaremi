'use client';

import React, { useEffect, useId, useRef, useState } from 'react';
import {
  AlertCircle,
  Captions,
  ChevronDown,
  ChevronUp,
  Clock,
  Columns2,
  ExternalLink,
  FileText,
  Headphones,
  Keyboard,
  Lock,
  Maximize2,
  Minimize2,
  Pause,
  Play,
  RectangleHorizontal,
  RotateCcw,
  RotateCw,
  ShieldCheck,
  Video,
} from 'lucide-react';
import { resolveProxiedMediaUrl } from '@/lib/media-url';
import {
  attachAudioElementBridge,
  attachIframePlayerBridge,
  buildPrivacyVimeoEmbedUrl,
  buildPrivacyYoutubeEmbedUrl,
  type MediaBridgeController,
  type PlayerTelemetrySnapshot,
} from '@/lib/media/player-bridge';
import { formatClock } from '@/lib/media/transcript-engine';
import type {
  Locale,
  VideoHealthStatus,
  VideoTranscriptChapter,
} from '@makaremi/shared';
import type { StudioLayoutMode } from './useSyncTranscript';

export interface ResilientMediaPlayerProps {
  title: string;
  youtubeId?: string | null;
  vimeoUrl?: string | null;
  selfHostedAudio?: string | null;
  selfHostedHls?: string | null;
  locale: Locale;
  videoHealthStatus?: VideoHealthStatus;
  videoHealthReason?: string | null;
  durationSeconds?: number | null;
  hasTranscript?: boolean;
  /** Legacy / initial facade activation seek trigger */
  seekRequest?: { seconds: number; nonce: number } | null;
  /** Synchronized Studio extensions */
  telemetry?: PlayerTelemetrySnapshot;
  onTelemetry?: (snapshot: PlayerTelemetrySnapshot) => void;
  onRegisterController?: (controller: MediaBridgeController | null) => void;
  onSeekToSeconds?: (seconds: number) => void;
  onTogglePlay?: () => void;
  onSeekRelative?: (deltaSec: number) => void;
  onChangePlaybackRate?: (rate: number) => void;
  chapters?: VideoTranscriptChapter[];
  activeChapterIndex?: number;
  liveCaptionText?: string | null;
  liveCaptionLangDir?: 'rtl' | 'ltr';
  liveCaptionsEnabled?: boolean;
  onToggleLiveCaptions?: () => void;
  searchMatchTimestamps?: number[];
  searchQueryLabel?: string;
  layoutMode?: StudioLayoutMode;
  onChangeLayoutMode?: (mode: StudioLayoutMode) => void;
  onOpenShortcuts?: () => void;
}

const SPEED_OPTIONS = [0.75, 1, 1.25, 1.5, 1.75, 2] as const;

export function ResilientMediaPlayer({
  title,
  youtubeId,
  vimeoUrl,
  selfHostedAudio,
  selfHostedHls,
  locale,
  videoHealthStatus = 'ok',
  videoHealthReason,
  durationSeconds,
  hasTranscript = false,
  seekRequest,
  telemetry,
  onTelemetry,
  onRegisterController,
  onSeekToSeconds,
  onTogglePlay,
  onSeekRelative,
  onChangePlaybackRate,
  chapters = [],
  activeChapterIndex = -1,
  liveCaptionText,
  liveCaptionLangDir,
  liveCaptionsEnabled = true,
  onToggleLiveCaptions,
  searchMatchTimestamps = [],
  searchQueryLabel,
  layoutMode = 'split',
  onChangeLayoutMode,
  onOpenShortcuts,
}: ResilientMediaPlayerProps) {
  const reactId = useId().replace(/:/g, '');
  const playerDomId = `makaremi-player-${reactId}`;

  const vimeoId = vimeoUrl?.match(/vimeo\.com\/(\d+)/)?.[1] || null;
  const hasAudio = Boolean(selfHostedAudio || selfHostedHls);
  const sourcesCount = [Boolean(youtubeId), Boolean(vimeoId), hasAudio].filter(Boolean).length;

  const defaultMode: 'audio' | 'youtube' | 'vimeo' =
    youtubeId ? 'youtube' : vimeoId ? 'vimeo' : 'audio';

  const [activeMode, setActiveMode] = useState<'audio' | 'youtube' | 'vimeo'>(defaultMode);
  const [consentExternal, setConsentExternal] = useState<boolean>(false);
  const [initialStartSec, setInitialStartSec] = useState<number>(0);
  const [overrideUnavailable, setOverrideUnavailable] = useState<boolean>(false);
  const [mobileCollapsed, setMobileCollapsed] = useState<boolean>(false);
  const [miniDismissed, setMiniDismissed] = useState<boolean>(false);

  const iframeRef = useRef<HTMLIFrameElement | null>(null);
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const localControllerRef = useRef<MediaBridgeController | null>(null);

  // Support deep links like ?t=185 on page load without forcing immediate iframe load
  useEffect(() => {
    try {
      const sp = new URLSearchParams(window.location.search);
      const rawT = sp.get('t') || sp.get('start');
      if (rawT) {
        const parsed = Number.parseInt(rawT.replace(/s$/i, ''), 10);
        if (Number.isFinite(parsed) && parsed > 0) {
          setInitialStartSec(parsed);
        }
      }
    } catch {
      // ignore SSR/search parse
    }
  }, []);

  // Activate facade once when user clicks a transcript line before pressing Play
  useEffect(() => {
    if (!seekRequest) return;
    const sec = Math.max(0, Math.floor(seekRequest.seconds));
    if (localControllerRef.current) {
      localControllerRef.current.seekTo(sec, true);
      return;
    }
    setInitialStartSec(sec);
    setConsentExternal(true);
    setOverrideUnavailable(true);
  }, [seekRequest]);

  // Reset mini-player dismissed state whenever entering focus mode
  useEffect(() => {
    if (layoutMode === 'focus') {
      setMiniDismissed(false);
    }
  }, [layoutMode]);

  // Attach Zero-Script postMessage bridge whenever iframe mounts
  useEffect(() => {
    if (!consentExternal) return;
    if (activeMode !== 'youtube' && activeMode !== 'vimeo') return;
    const iframe = iframeRef.current;
    if (!iframe) return;

    const ctrl = attachIframePlayerBridge({
      provider: activeMode,
      iframe,
      playerId: playerDomId,
      initialDuration: durationSeconds,
      onTelemetry: (snap) => {
        onTelemetry?.(snap);
      },
    });

    localControllerRef.current = ctrl;
    onRegisterController?.(ctrl);

    return () => {
      ctrl.destroy();
      localControllerRef.current = null;
      onRegisterController?.(null);
    };
  }, [activeMode, consentExternal, durationSeconds, onRegisterController, onTelemetry, playerDomId]);

  // Attach native HTML5 audio bridge when in audio mode
  useEffect(() => {
    if (activeMode !== 'audio' || !hasAudio) return;
    const audio = audioRef.current;
    if (!audio) return;

    const ctrl = attachAudioElementBridge({
      audio,
      initialDuration: durationSeconds,
      onTelemetry: (snap) => {
        onTelemetry?.(snap);
      },
    });

    localControllerRef.current = ctrl;
    onRegisterController?.(ctrl);

    return () => {
      ctrl.destroy();
      localControllerRef.current = null;
      onRegisterController?.(null);
    };
  }, [activeMode, durationSeconds, hasAudio, onRegisterController, onTelemetry]);

  const isFa = locale === 'fa';
  const isFr = locale === 'fr';
  const tx = (fa: string, fr: string, en: string) => (isFa ? fa : isFr ? fr : en);

  const effectiveDuration = Math.max(
    telemetry?.duration || 0,
    durationSeconds || 0
  );
  const currentTime = telemetry?.currentTime || initialStartSec || 0;
  const isPlaying = Boolean(telemetry?.isPlaying);
  const playbackRate = telemetry?.playbackRate || 1;
  const durationLabel = effectiveDuration > 0 ? formatClock(effectiveDuration) : null;

  const isFlaggedUnavailable =
    (videoHealthStatus === 'private' || videoHealthStatus === 'unavailable') && !overrideUnavailable;

  const currentSecFloor = Math.floor(currentTime);
  const youtubeWatchUrl = youtubeId
    ? `https://www.youtube.com/watch?v=${youtubeId}${currentSecFloor > 0 ? `&t=${currentSecFloor}s` : ''}`
    : null;

  const youtubeEmbedUrl = youtubeId
    ? buildPrivacyYoutubeEmbedUrl(youtubeId, initialStartSec, true)
    : null;

  const vimeoEmbedUrl = vimeoId
    ? buildPrivacyVimeoEmbedUrl(vimeoId, initialStartSec, true)
    : null;

  const scrollToTranscript = () => {
    const el = document.getElementById('video-transcript');
    if (el) {
      el.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  };

  const handleScrubberClick = (e: React.MouseEvent<HTMLDivElement>) => {
    if (effectiveDuration <= 0) return;
    const rect = e.currentTarget.getBoundingClientRect();
    if (rect.width <= 0) return;
    // Scrubber bar is explicitly dir="ltr" so left->right always maps 0% -> 100%
    const ratio = Math.min(1, Math.max(0, (e.clientX - rect.left) / rect.width));
    const targetSec = ratio * effectiveDuration;
    if (onSeekToSeconds) {
      onSeekToSeconds(targetSec);
    } else if (localControllerRef.current) {
      localControllerRef.current.seekTo(targetSec, true);
    } else {
      setInitialStartSec(Math.floor(targetSec));
      setConsentExternal(true);
    }
  };

  const progressPct =
    effectiveDuration > 0
      ? Math.min(100, Math.max(0, (currentTime / effectiveDuration) * 100))
      : 0;

  const activeChapter =
    activeChapterIndex >= 0 && chapters[activeChapterIndex]
      ? chapters[activeChapterIndex]
      : null;

  const isFocusFloating = layoutMode === 'focus' && !miniDismissed;

  return (
    <div
      id="resilient-video-stage"
      className={
        isFocusFloating
          ? 'no-print fixed bottom-4 end-4 z-40 w-[300px] sm:w-[360px] rounded-2xl border border-[var(--border-medium)] bg-[var(--surface-card)]/95 backdrop-blur-md overflow-hidden shadow-[var(--shadow-artifact)] transition-[transform,opacity] duration-200 ease-[var(--ease-emil-out)]'
          : 'rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface-card)] overflow-hidden shadow-[var(--shadow-md)]'
      }
    >
      {/* Top Studio Bar */}
      <div className="flex flex-wrap items-center justify-between gap-2 px-3.5 py-2.5 bg-[var(--surface-sunken)] border-b border-[var(--border-subtle)]">
        <div className="flex items-center gap-2 min-w-0 flex-1">
          <Video size={15} className="text-[var(--primary)] shrink-0" />
          <span className="font-bold text-xs text-[var(--foreground)] truncate">
            {title}
          </span>
          {durationLabel && !isFocusFloating && (
            <span
              dir="ltr"
              className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-[var(--surface-card)] border border-[var(--border-subtle)] text-[10px] font-mono text-[var(--foreground-muted)] shrink-0"
            >
              <Clock size={10} />
              {durationLabel}
            </span>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-1.5 text-xs shrink-0">
          {/* Desktop 3-Mode Layout Switcher */}
          {onChangeLayoutMode && hasTranscript && (
            <div
              role="group"
              aria-label={tx('حالت چیدمان آتلیه', 'Disposition du studio', 'Studio layout')}
              className="hidden lg:inline-flex items-center gap-0.5 p-0.5 rounded-xl bg-[var(--surface-card)] border border-[var(--border-subtle)]"
            >
              <button
                type="button"
                onClick={() => onChangeLayoutMode('split')}
                title={tx('نمای دوتایی (ویدیو و متن کنار هم)', 'Vue côte à côte', 'Split Studio View')}
                className={`inline-flex items-center gap-1 px-2 py-1 rounded-lg text-[11px] font-bold transition-[background-color,color,transform] duration-150 ease-[var(--ease-emil-out)] cursor-pointer ${
                  layoutMode === 'split'
                    ? 'bg-[var(--primary)] text-[var(--primary-foreground)]'
                    : 'text-[var(--foreground-muted)] hover:text-[var(--foreground)]'
                }`}
              >
                <Columns2 size={12} />
                {!isFocusFloating && <span>{tx('دوتایی', 'Split', 'Split')}</span>}
              </button>
              <button
                type="button"
                onClick={() => onChangeLayoutMode('theater')}
                title={tx('نمای سینمایی تمام‌عرض', 'Mode cinéma', 'Theater View')}
                className={`inline-flex items-center gap-1 px-2 py-1 rounded-lg text-[11px] font-bold transition-[background-color,color,transform] duration-150 ease-[var(--ease-emil-out)] cursor-pointer ${
                  layoutMode === 'theater'
                    ? 'bg-[var(--primary)] text-[var(--primary-foreground)]'
                    : 'text-[var(--foreground-muted)] hover:text-[var(--foreground)]'
                }`}
              >
                <RectangleHorizontal size={12} />
                {!isFocusFloating && <span>{tx('سینمایی', 'Cinéma', 'Theater')}</span>}
              </button>
              <button
                type="button"
                onClick={() => onChangeLayoutMode('focus')}
                title={tx('تمرکز مطالعه + مینی‌پلیر شناور', 'Mode lecture concentrée', 'Focus Reading + Mini Player')}
                className={`inline-flex items-center gap-1 px-2 py-1 rounded-lg text-[11px] font-bold transition-[background-color,color,transform] duration-150 ease-[var(--ease-emil-out)] cursor-pointer ${
                  layoutMode === 'focus'
                    ? 'bg-[var(--primary)] text-[var(--primary-foreground)]'
                    : 'text-[var(--foreground-muted)] hover:text-[var(--foreground)]'
                }`}
              >
                {layoutMode === 'focus' ? <Maximize2 size={12} /> : <Minimize2 size={12} />}
                {!isFocusFloating && <span>{tx('تمرکز', 'Focus', 'Focus')}</span>}
              </button>
            </div>
          )}

          {/* Mobile Collapse Toggle when sticky */}
          {hasTranscript && !isFocusFloating && (
            <button
              type="button"
              onClick={() => setMobileCollapsed((v) => !v)}
              className="lg:hidden inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-[var(--surface-card)] border border-[var(--border-subtle)] text-[11px] font-bold text-[var(--foreground)] cursor-pointer"
              aria-label={tx('جمع یا باز کردن کادر ویدیو', 'Réduire/Agrandir la vidéo', 'Toggle compact video')}
            >
              {mobileCollapsed ? <ChevronDown size={13} /> : <ChevronUp size={13} />}
              <span>{mobileCollapsed ? tx('نمایش تصویر', 'Vidéo', 'Show Video') : tx('جمع‌کردن', 'Réduire', 'Compact')}</span>
            </button>
          )}

          {sourcesCount >= 2 && !isFocusFloating ? (
            <div className="flex items-center gap-1 bg-[var(--surface-card)] p-0.5 rounded-xl border border-[var(--border-subtle)]">
              {youtubeId && (
                <button
                  type="button"
                  onClick={() => setActiveMode('youtube')}
                  className={`flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-bold transition-colors cursor-pointer ${
                    activeMode === 'youtube'
                      ? 'bg-red-600 text-white'
                      : 'text-[var(--foreground-muted)] hover:text-[var(--foreground)]'
                  }`}
                >
                  <Video size={12} />
                  <span>YouTube</span>
                </button>
              )}
              {vimeoId && (
                <button
                  type="button"
                  onClick={() => setActiveMode('vimeo')}
                  className={`flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-bold transition-colors cursor-pointer ${
                    activeMode === 'vimeo'
                      ? 'bg-sky-600 text-white'
                      : 'text-[var(--foreground-muted)] hover:text-[var(--foreground)]'
                  }`}
                >
                  <Video size={12} />
                  <span>Vimeo</span>
                </button>
              )}
              {hasAudio && (
                <button
                  type="button"
                  onClick={() => setActiveMode('audio')}
                  className={`flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-bold transition-colors cursor-pointer ${
                    activeMode === 'audio'
                      ? 'bg-[var(--primary)] text-[var(--primary-foreground)]'
                      : 'text-[var(--foreground-muted)] hover:text-[var(--foreground)]'
                  }`}
                >
                  <Headphones size={12} />
                  <span>{tx('صوتی', 'Audio', 'Audio')}</span>
                </button>
              )}
            </div>
          ) : !isFocusFloating ? (
            <>
              {youtubeWatchUrl && (
                <a
                  href={youtubeWatchUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-xl bg-[var(--surface-card)] border border-[var(--border-subtle)] text-[11px] font-bold text-[var(--foreground)] hover:border-red-500/60 hover:text-red-600 dark:hover:text-red-400 transition-colors"
                >
                  <ExternalLink size={11} />
                  <span>{tx('یوتیوب', 'YouTube', 'YouTube')}</span>
                </a>
              )}
              {vimeoUrl && !youtubeWatchUrl && (
                <a
                  href={vimeoUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-xl bg-[var(--surface-card)] border border-[var(--border-subtle)] text-[11px] font-bold text-[var(--foreground)] hover:border-sky-500/60 hover:text-sky-600 transition-colors"
                >
                  <ExternalLink size={11} />
                  <span>Vimeo</span>
                </a>
              )}
            </>
          ) : null}

          {isFocusFloating && onChangeLayoutMode && (
            <button
              type="button"
              onClick={() => onChangeLayoutMode('split')}
              className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-[var(--primary)] text-[var(--primary-foreground)] text-[11px] font-bold cursor-pointer"
            >
              <Maximize2 size={11} />
              <span>{tx('بازگشت به دوتایی', 'Vue double', 'Split View')}</span>
            </button>
          )}
        </div>
      </div>

      {/* Main Cinema Frame + Live Caption Ribbon + Synchronized Transport */}
      <div className={`${isFocusFloating ? 'p-2.5 space-y-2' : 'p-3.5 sm:p-5 space-y-3'}`}>
        {/* Visual Frame (hidden on mobile only when user explicitly collapsed it to read) */}
        <div className={mobileCollapsed && !isFocusFloating ? 'hidden lg:block' : 'block'}>
          {activeMode === 'youtube' && youtubeId && isFlaggedUnavailable ? (
            <div className="rounded-xl border border-amber-500/35 bg-amber-500/5 p-5 sm:p-7 text-center space-y-3.5">
              <div className="w-11 h-11 rounded-2xl bg-amber-500/15 text-amber-700 dark:text-amber-300 flex items-center justify-center mx-auto">
                <Lock size={20} />
              </div>
              <div className="space-y-1.5 max-w-xl mx-auto">
                <h2 className="text-sm sm:text-base font-extrabold text-[var(--foreground)]">
                  {videoHealthStatus === 'private'
                    ? tx(
                        'این ویدیو در حال حاضر در یوتیوب در حالت خصوصی (Private) است',
                        'Cette vidéo est actuellement définie en mode privé sur YouTube',
                        'This video is currently marked Private on YouTube'
                      )
                    : tx(
                        'استریم این ویدیو در حال حاضر از سرور یوتیوب در دسترس نیست',
                        'Le flux YouTube de cette archive est actuellement indisponible',
                        'This YouTube stream is currently unavailable'
                      )}
                </h2>
                <p className="text-xs text-[var(--foreground-muted)] leading-relaxed">
                  {tx(
                    'مشخصات و متن این اثر در آرشیو رسمی دکتر حسن مکارمی حفظ شده و در پیشخوان برای بازبینی لینک ثبت شده است.',
                    'La notice bibliographique et les textes associés demeurent préservés dans les archives officielles du Dr Hassan Makaremi.',
                    'This record and its archival documentation remain preserved in Dr. Hassan Makaremi’s official archive.'
                  )}
                </p>
                {videoHealthReason && (
                  <p dir="ltr" className="text-[11px] font-mono text-[var(--foreground-muted)]">
                    Status: {videoHealthReason}
                  </p>
                )}
              </div>
              <div className="flex flex-wrap items-center justify-center gap-2.5 pt-1">
                {youtubeWatchUrl && (
                  <a
                    href={youtubeWatchUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[var(--surface-sunken)] border border-[var(--border-subtle)] text-xs font-bold text-[var(--foreground)] hover:border-[var(--primary)]"
                  >
                    <ExternalLink size={13} />
                    <span>{tx('بررسی مستقیم در یوتیوب', 'Vérifier sur YouTube', 'Check on YouTube')}</span>
                  </a>
                )}
                <button
                  type="button"
                  onClick={() => {
                    setOverrideUnavailable(true);
                    setConsentExternal(true);
                  }}
                  className="px-3 py-2 rounded-xl text-xs font-semibold text-[var(--foreground-muted)] hover:text-[var(--foreground)] underline cursor-pointer"
                >
                  {tx('تلاش مجدد برای بارگذاری پخش‌کننده', 'Réessayer le lecteur', 'Try Loading Player Anyway')}
                </button>
              </div>
            </div>
          ) : activeMode === 'youtube' && youtubeId ? (
            !consentExternal ? (
              <div className="space-y-2.5">
                <button
                  type="button"
                  onClick={() => setConsentExternal(true)}
                  aria-label={tx(`پخش ویدیو: ${title}`, `Lire la vidéo : ${title}`, `Play video: ${title}`)}
                  className="group relative block w-full aspect-video rounded-xl overflow-hidden border border-[var(--border-subtle)] bg-neutral-950 shadow-md cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)]"
                >
                  <img
                    src={
                      resolveProxiedMediaUrl(
                        `https://i.ytimg.com/vi/${youtubeId}/hqdefault.jpg`,
                        'video',
                        title
                      ) || `https://i.ytimg.com/vi/${youtubeId}/hqdefault.jpg`
                    }
                    alt={title}
                    className="w-full h-full object-cover opacity-90 group-hover:scale-[1.02] transition-transform duration-300 ease-[var(--ease-emil-out)]"
                    loading="eager"
                    decoding="async"
                  />
                  <div className="absolute inset-0 bg-gradient-to-t from-black/75 via-black/25 to-transparent flex flex-col items-center justify-center gap-2.5 p-4">
                    <span className="w-14 h-14 sm:w-16 sm:h-16 rounded-full bg-red-600/95 group-hover:bg-red-600 group-hover:scale-105 text-white flex items-center justify-center shadow-2xl transition-transform duration-200 ease-[var(--ease-emil-out)]">
                      <Play size={26} className="fill-white ms-0.5" />
                    </span>
                    {!isFocusFloating && (
                      <span className="px-3.5 py-1.5 rounded-full bg-black/75 backdrop-blur-sm text-white text-xs font-bold">
                        {initialStartSec > 0
                          ? tx(
                              `پخش هماهنگ با متن از ${formatClock(initialStartSec)}`,
                              `Lire en synchronisation dès ${formatClock(initialStartSec)}`,
                              `Play synced from ${formatClock(initialStartSec)}`
                            )
                          : tx(
                              'پخش مستقیم هماهنگ با متن (حریم خصوصی امن)',
                              'Lancer la lecture synchronisée (sans traceurs)',
                              'Play Synchronized Video (Privacy-First)'
                            )}
                      </span>
                    )}
                  </div>
                </button>

                {!isFocusFloating && (
                  <p className="text-[11px] text-[var(--foreground-muted)] text-center leading-relaxed">
                    {tx(
                      'پخش بدون کوکی ردیابی از youtube-nocookie.com — کلیک روی هر جمله در متن کناری نیز ویدیو را از همان ثانیه آغاز می‌کند.',
                      'Lecture sans traceurs via youtube-nocookie.com — cliquez sur n’importe quelle phrase pour démarrer à cet instant.',
                      'Privacy-enhanced playback via youtube-nocookie.com — clicking any transcript sentence seeks directly to that moment.'
                    )}
                  </p>
                )}
              </div>
            ) : (
              <div className="relative w-full aspect-video rounded-xl overflow-hidden bg-black border border-[var(--border-subtle)] shadow-lg">
                <iframe
                  id={playerDomId}
                  ref={iframeRef}
                  key={youtubeId}
                  src={youtubeEmbedUrl || undefined}
                  title={title}
                  allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                  allowFullScreen
                  className="w-full h-full border-none"
                />
              </div>
            )
          ) : null}

          {activeMode === 'vimeo' && vimeoId && (
            !consentExternal ? (
              <div className="rounded-xl border border-sky-500/30 bg-sky-500/5 p-6 text-center space-y-3">
                <AlertCircle size={26} className="text-sky-500 mx-auto" />
                <h2 className="text-sm font-bold text-[var(--foreground)]">
                  {tx('پخش ویدیو از سرور Vimeo', 'Chargement Vimeo', 'Privacy-First Vimeo Embed')}
                </h2>
                <button
                  type="button"
                  onClick={() => setConsentExternal(true)}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-sky-600 hover:bg-sky-700 text-white text-xs font-bold shadow-md transition-colors cursor-pointer"
                >
                  <Play size={13} className="fill-white" />
                  <span>{tx('تأیید و پخش ویدیو در Vimeo', 'Lancer le lecteur Vimeo', 'Play Vimeo Video')}</span>
                </button>
              </div>
            ) : (
              <div className="relative w-full aspect-video rounded-xl overflow-hidden bg-black border border-[var(--border-subtle)] shadow-lg">
                <iframe
                  id={playerDomId}
                  ref={iframeRef}
                  key={vimeoId}
                  src={vimeoEmbedUrl || undefined}
                  title={title}
                  allow="autoplay; fullscreen; picture-in-picture"
                  allowFullScreen
                  className="w-full h-full border-none"
                />
              </div>
            )
          )}

          {activeMode === 'audio' && hasAudio && (
            <div className="rounded-xl bg-[var(--surface-sunken)] border border-[var(--border-subtle)] p-5 space-y-3.5">
              <div className="flex items-center gap-3">
                <div className="w-11 h-11 rounded-full bg-[var(--primary)]/10 text-[var(--primary)] flex items-center justify-center shrink-0">
                  <Headphones size={22} />
                </div>
                <div className="min-w-0">
                  <h2 className="font-bold text-sm text-[var(--foreground)] truncate">{title}</h2>
                  <p className="text-xs text-emerald-600 dark:text-emerald-400 flex items-center gap-1 mt-0.5">
                    <ShieldCheck size={13} />
                    <span>{tx('پخش مستقیم صوتی هماهنگ با متن', 'Flux audio synchronisé', 'Synchronized Direct Audio')}</span>
                  </p>
                </div>
              </div>
              <audio
                ref={audioRef}
                controls
                className="w-full h-10 rounded-lg outline-none"
                src={selfHostedAudio || selfHostedHls || undefined}
                preload="metadata"
              />
            </div>
          )}

          {!youtubeId && !vimeoId && !hasAudio && (
            <div className="rounded-xl bg-[var(--surface-sunken)] border border-[var(--border-subtle)] p-6 text-center text-xs text-[var(--foreground-muted)]">
              {tx(
                'فایل تصویری مستقل برای این رکورد ثبت نشده است؛ متن کامل و ابزارهای پژوهشی در پنل قرائت فعال هستند.',
                'La transcription et les outils de lecture figurent dans le panneau adjacent.',
                'The full archival text and reading tools are available in the companion panel.'
              )}
            </div>
          )}
        </div>

        {/* Live Synchronized Caption Ribbon (Enabled by Default per User Approval!) */}
        {hasTranscript && liveCaptionsEnabled && liveCaptionText && !isFocusFloating && (
          <div
            dir={liveCaptionLangDir || (isFa ? 'rtl' : 'ltr')}
            aria-live="off"
            className="relative rounded-xl bg-[var(--surface-artifact)] border border-[var(--border-artifact)] px-4 py-2.5 shadow-[var(--shadow-sm)] flex items-start justify-between gap-3"
          >
            <div className="flex items-start gap-2.5 min-w-0 flex-1">
              <span
                aria-hidden="true"
                className={`mt-2 w-2 h-2 rounded-full shrink-0 ${
                  isPlaying ? 'bg-[var(--primary)] animate-pulse' : 'bg-[var(--accent-gold)]'
                }`}
              />
              <p className="text-xs sm:text-sm font-medium text-[var(--foreground)] leading-relaxed line-clamp-2">
                {liveCaptionText}
              </p>
            </div>
            {onToggleLiveCaptions && (
              <button
                type="button"
                onClick={onToggleLiveCaptions}
                title={tx('بستن نوار زیرنویس زنده', 'Masquer le sous-titre en direct', 'Hide live caption ribbon')}
                className="shrink-0 px-2 py-0.5 rounded-md text-[10px] font-bold bg-[var(--surface-sunken)] text-[var(--foreground-muted)] hover:text-[var(--foreground)] border border-[var(--border-subtle)] cursor-pointer"
              >
                CC
              </button>
            )}
          </div>
        )}

        {/* Synchronized Studio Transport + Interactive Chapter & Search-Heatmap Scrubber */}
        {(youtubeId || vimeoId || hasAudio) && hasTranscript && (
          <div className="rounded-xl bg-[var(--surface-sunken)] border border-[var(--border-subtle)] p-2.5 sm:p-3 space-y-2.5">
            {/* Scrubber Rail with Chapter Notches & Golden Search Heatmap Ticks */}
            {effectiveDuration > 0 && (
              <div className="space-y-1">
                <div
                  dir="ltr"
                  role="slider"
                  tabIndex={0}
                  aria-label={tx('نوار زمان سخنرانی', 'Barre de progression', 'Playback timeline')}
                  aria-valuemin={0}
                  aria-valuemax={Math.floor(effectiveDuration)}
                  aria-valuenow={Math.floor(currentTime)}
                  onClick={handleScrubberClick}
                  onKeyDown={(e) => {
                    if (e.key === 'ArrowRight') {
                      e.preventDefault();
                      onSeekRelative?.(5);
                    } else if (e.key === 'ArrowLeft') {
                      e.preventDefault();
                      onSeekRelative?.(-5);
                    }
                  }}
                  className="group relative h-2.5 rounded-full bg-[var(--border-subtle)] cursor-pointer overflow-visible flex items-center"
                >
                  {/* Played Fill */}
                  <div
                    className="h-full rounded-full bg-[var(--primary)] transition-[width] duration-150 linear pointer-events-none"
                    style={{ width: `${progressPct}%` }}
                  />

                  {/* Chapter Boundary Notches */}
                  {chapters.length > 1 &&
                    chapters.map((ch) => {
                      if (ch.startSec <= 2 || ch.startSec >= effectiveDuration) return null;
                      const leftPct = (ch.startSec / effectiveDuration) * 100;
                      return (
                        <span
                          key={`notch-${ch.startSec}`}
                          style={{ left: `${leftPct}%` }}
                          title={`${formatClock(ch.startSec)} — ${ch.title}`}
                          className="absolute top-0 bottom-0 w-0.5 bg-[var(--surface-card)] opacity-85 pointer-events-none"
                        />
                      );
                    })}

                  {/* Golden Ochre Search Match Heatmap Ticks! */}
                  {searchMatchTimestamps.length > 0 &&
                    searchMatchTimestamps.slice(0, 80).map((sec, idx) => {
                      const leftPct = Math.min(99.5, Math.max(0.5, (sec / effectiveDuration) * 100));
                      return (
                        <button
                          key={`hit-${idx}-${sec}`}
                          type="button"
                          style={{ left: `${leftPct}%` }}
                          onClick={(ev) => {
                            ev.stopPropagation();
                            onSeekToSeconds?.(sec);
                          }}
                          title={tx(
                            `یافتهٔ جست‌وجو در ${formatClock(sec)}`,
                            `Occurrence à ${formatClock(sec)}`,
                            `Search match at ${formatClock(sec)}`
                          )}
                          className="absolute -top-1 w-1.5 h-4.5 -translate-x-1/2 rounded-full bg-[var(--accent-gold)] ring-2 ring-[var(--surface-card)] shadow-sm hover:scale-125 transition-transform duration-150 ease-[var(--ease-emil-out)] cursor-pointer z-10"
                        />
                      );
                    })}
                </div>

                {/* Time Readout + Active Chapter / Search Heatmap Legend */}
                <div className="flex items-center justify-between gap-2 text-[11px]">
                  <span dir="ltr" className="font-mono font-bold text-[var(--foreground)] shrink-0">
                    {formatClock(currentTime)}
                    <span className="text-[var(--foreground-muted)] font-normal">
                      {' / '}
                      {formatClock(effectiveDuration)}
                    </span>
                  </span>

                  {searchMatchTimestamps.length > 0 && searchQueryLabel ? (
                    <span className="inline-flex items-center gap-1 text-[10px] font-bold text-[var(--accent-gold)] truncate">
                      <span className="w-2 h-2 rounded-full bg-[var(--accent-gold)] shrink-0" />
                      <span className="truncate">
                        {tx(
                          `${searchMatchTimestamps.length.toLocaleString('fa-IR')} نقطه روی نوار زمان برای «${searchQueryLabel}»`,
                          `${searchMatchTimestamps.length} repères pour « ${searchQueryLabel} »`,
                          `${searchMatchTimestamps.length} timeline hits for “${searchQueryLabel}”`
                        )}
                      </span>
                    </span>
                  ) : activeChapter && !isFocusFloating ? (
                    <span className="text-[11px] text-[var(--foreground-muted)] truncate">
                      <strong className="text-[var(--primary)]">{tx('فصل جاری:', 'Chapitre :', 'Chapter:')}</strong>{' '}
                      {activeChapter.title}
                    </span>
                  ) : null}
                </div>
              </div>
            )}

            {/* Micro-Transport Controls Row */}
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => {
                    if (onTogglePlay) {
                      onTogglePlay();
                    } else if (!consentExternal) {
                      setConsentExternal(true);
                    } else {
                      localControllerRef.current?.togglePlay();
                    }
                  }}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[var(--primary)] text-[var(--primary-foreground)] text-xs font-bold shadow-xs cursor-pointer"
                >
                  {isPlaying ? <Pause size={13} /> : <Play size={13} className="fill-current" />}
                  <span>{isPlaying ? tx('توقف', 'Pause', 'Pause') : tx('پخش', 'Lire', 'Play')}</span>
                </button>

                <button
                  type="button"
                  onClick={() => onSeekRelative?.(-10)}
                  title={tx('۱۰ ثانیه به عقب (J)', 'Reculer de 10s (J)', 'Rewind 10s (J)')}
                  className="inline-flex items-center gap-0.5 px-2 py-1.5 rounded-lg bg-[var(--surface-card)] border border-[var(--border-subtle)] hover:border-[var(--primary)] text-[11px] font-mono font-bold text-[var(--foreground)] cursor-pointer"
                >
                  <RotateCcw size={12} />
                  <span dir="ltr">10s</span>
                </button>

                <button
                  type="button"
                  onClick={() => onSeekRelative?.(10)}
                  title={tx('۱۰ ثانیه به جلو (L)', 'Avancer de 10s (L)', 'Forward 10s (L)')}
                  className="inline-flex items-center gap-0.5 px-2 py-1.5 rounded-lg bg-[var(--surface-card)] border border-[var(--border-subtle)] hover:border-[var(--primary)] text-[11px] font-mono font-bold text-[var(--foreground)] cursor-pointer"
                >
                  <span dir="ltr">10s</span>
                  <RotateCw size={12} />
                </button>
              </div>

              <div className="flex items-center gap-1.5">
                {/* Speed Selector */}
                {onChangePlaybackRate && (
                  <label className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-[var(--surface-card)] border border-[var(--border-subtle)] text-[11px] font-mono font-bold text-[var(--foreground)]">
                    <span className="sr-only">{tx('سرعت پخش', 'Vitesse', 'Playback speed')}</span>
                    <select
                      dir="ltr"
                      value={playbackRate}
                      onChange={(e) => onChangePlaybackRate(Number(e.target.value))}
                      className="bg-transparent focus:outline-none cursor-pointer"
                    >
                      {SPEED_OPTIONS.map((spd) => (
                        <option key={spd} value={spd} className="bg-[var(--surface-card)] text-[var(--foreground)]">
                          {spd}×
                        </option>
                      ))}
                    </select>
                  </label>
                )}

                {/* Live Caption Ribbon Toggle */}
                {onToggleLiveCaptions && !isFocusFloating && (
                  <button
                    type="button"
                    onClick={onToggleLiveCaptions}
                    aria-pressed={liveCaptionsEnabled}
                    title={tx('نمایش/پنهان کردن زیرنویس زنده زیر ویدیو', 'Sous-titres en direct', 'Toggle live caption ribbon')}
                    className={`inline-flex items-center gap-1 px-2 py-1.5 rounded-lg border text-[11px] font-bold transition-colors cursor-pointer ${
                      liveCaptionsEnabled
                        ? 'bg-[var(--primary-light)] text-[var(--primary)] border-[var(--primary)]/40'
                        : 'bg-[var(--surface-card)] text-[var(--foreground-muted)] border-[var(--border-subtle)]'
                    }`}
                  >
                    <Captions size={13} />
                    <span className="hidden sm:inline">{tx('زیرنویس زنده', 'Sous-titres', 'Live CC')}</span>
                  </button>
                )}

                {/* Keyboard Shortcuts Button */}
                {onOpenShortcuts && !isFocusFloating && (
                  <button
                    type="button"
                    onClick={onOpenShortcuts}
                    title={tx('میانبرهای صفحه‌کلید (?)', 'Raccourcis clavier (?)', 'Keyboard shortcuts (?)')}
                    className="hidden sm:inline-flex items-center justify-center w-7 h-7 rounded-lg bg-[var(--surface-card)] border border-[var(--border-subtle)] hover:border-[var(--primary)] text-[var(--foreground-muted)] hover:text-[var(--foreground)] cursor-pointer"
                  >
                    <Keyboard size={13} />
                  </button>
                )}
              </div>
            </div>
          </div>
        )}

        {/* Standalone fallback jump button when used outside Synchronized Studio */}
        {!onSeekToSeconds && hasTranscript && !isFocusFloating && (
          <div className="flex justify-end">
            <button
              type="button"
              onClick={scrollToTranscript}
              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-[var(--surface-sunken)] border border-[var(--border-subtle)] text-[11px] font-bold text-[var(--primary)] cursor-pointer"
            >
              <FileText size={12} />
              <span>{tx('متن پیاده‌سازی‌شده ↓', 'Transcription ↓', 'Transcript ↓')}</span>
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
