'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  findActiveChapterIndex,
  findActiveCueIndex,
  formatClock,
  type StructuredTranscript,
} from '@/lib/media/transcript-engine';
import type { MediaBridgeController, PlayerTelemetrySnapshot } from '@/lib/media/player-bridge';

export type TranscriptViewMode = 'ted' | 'timeline' | 'chapters';
export type StudioLayoutMode = 'split' | 'theater' | 'focus';
export type StudioFontScale = 'normal' | 'lg' | 'xl';
export type StudioSurfaceTone = 'default' | 'sepia' | 'night';

export interface StudioPreferences {
  viewMode: TranscriptViewMode;
  layoutMode: StudioLayoutMode;
  fontScale: StudioFontScale;
  surfaceTone: StudioSurfaceTone;
  autoScroll: boolean;
  liveCaptions: boolean;
  glossaryHighlights: boolean;
}

export interface VideoBookmarkItem {
  cueIndex: number;
  startSec: number;
  stamp: string;
  excerpt: string;
  createdAt: string;
}

const PREFS_STORAGE_KEY = 'makaremi_video_studio_prefs_v1';
const BOOKMARKS_PREFIX = 'makaremi_video_bookmarks_v1:';

const DEFAULT_PREFS: StudioPreferences = {
  viewMode: 'ted',
  layoutMode: 'split',
  fontScale: 'normal',
  surfaceTone: 'default',
  autoScroll: true,
  liveCaptions: true,
  glossaryHighlights: true,
};

export function useSyncTranscript(options: {
  slug: string;
  title: string;
  structured: StructuredTranscript;
  durationSeconds?: number | null;
  onFocusSearch?: () => void;
}) {
  const { slug, title, structured, durationSeconds, onFocusSearch } = options;

  const controllerRef = useRef<MediaBridgeController | null>(null);
  const [telemetry, setTelemetry] = useState<PlayerTelemetrySnapshot>({
    currentTime: 0,
    duration: durationSeconds || structured.estimatedDurationSec || 0,
    isPlaying: false,
    isBuffering: false,
    playbackRate: 1,
    isReady: false,
  });

  // External seek request used when player facade is not yet hydrated
  const [facadeStartRequest, setFacadeStartRequest] = useState<{
    seconds: number;
    nonce: number;
  } | null>(null);

  const [prefs, setPrefs] = useState<StudioPreferences>(DEFAULT_PREFS);
  const [isUserBrowsing, setIsUserBrowsing] = useState(false);
  const [bookmarks, setBookmarks] = useState<VideoBookmarkItem[]>([]);
  const [showShortcutsModal, setShowShortcutsModal] = useState(false);

  // Hydrate initial ?t= deep-link & saved preferences/bookmarks once on mount
  useEffect(() => {
    try {
      const sp = new URLSearchParams(window.location.search);
      const rawT = sp.get('t') || sp.get('start');
      if (rawT) {
        const parsed = Number.parseInt(rawT.replace(/s$/i, ''), 10);
        if (Number.isFinite(parsed) && parsed > 0) {
          setTelemetry((prev) => ({ ...prev, currentTime: parsed }));
        }
      }
    } catch {
      // ignore URL parsing errors
    }

    try {
      const savedPrefs = window.localStorage.getItem(PREFS_STORAGE_KEY);
      if (savedPrefs) {
        const parsed = JSON.parse(savedPrefs) as Partial<StudioPreferences>;
        setPrefs((prev) => ({
          ...prev,
          ...parsed,
          // Always ensure valid viewMode if chapters don't exist
          viewMode:
            parsed.viewMode === 'chapters' && structured.chapters.length <= 1
              ? 'ted'
              : parsed.viewMode || 'ted',
        }));
      }
    } catch {
      // ignore storage errors
    }

    try {
      const savedBookmarks = window.localStorage.getItem(`${BOOKMARKS_PREFIX}${slug}`);
      if (savedBookmarks) {
        const parsed = JSON.parse(savedBookmarks) as VideoBookmarkItem[];
        if (Array.isArray(parsed)) {
          setBookmarks(parsed);
        }
      }
    } catch {
      // ignore storage errors
    }
  }, [slug, structured.chapters.length]);

  const updatePref = useCallback(
    <K extends keyof StudioPreferences>(key: K, value: StudioPreferences[K]) => {
      setPrefs((prev) => {
        const next = { ...prev, [key]: value };
        try {
          window.localStorage.setItem(PREFS_STORAGE_KEY, JSON.stringify(next));
        } catch {
          // ignore storage quota errors
        }
        return next;
      });
    },
    []
  );

  const registerController = useCallback((ctrl: MediaBridgeController | null) => {
    controllerRef.current = ctrl;
  }, []);

  const handleTelemetry = useCallback((snap: PlayerTelemetrySnapshot) => {
    setTelemetry((prev) => ({
      currentTime: snap.currentTime,
      duration: snap.duration > 0 ? snap.duration : prev.duration,
      isPlaying: snap.isPlaying,
      isBuffering: snap.isBuffering,
      playbackRate: snap.playbackRate,
      isReady: snap.isReady,
    }));
  }, []);

  const seekToSeconds = useCallback((seconds: number, autoPlay = true) => {
    const clean = Math.max(0, Math.round(seconds * 100) / 100);
    const wholeSec = Math.floor(clean);

    // Update URL ?t= cleanly without polluting browser back-button history
    try {
      const url = new URL(window.location.href);
      if (wholeSec > 0) {
        url.searchParams.set('t', String(wholeSec));
      } else {
        url.searchParams.delete('t');
      }
      window.history.replaceState({}, '', url.toString());
    } catch {
      // ignore URL update issues
    }

    setTelemetry((prev) => ({ ...prev, currentTime: clean }));
    setIsUserBrowsing(false);

    if (controllerRef.current) {
      controllerRef.current.seekTo(clean, autoPlay);
    } else {
      // Activate the privacy facade once at this exact timestamp
      setFacadeStartRequest((prev) => ({
        seconds: wholeSec,
        nonce: (prev?.nonce || 0) + 1,
      }));
    }
  }, []);

  const togglePlay = useCallback(() => {
    if (controllerRef.current) {
      controllerRef.current.togglePlay();
    } else {
      setFacadeStartRequest((prev) => ({
        seconds: Math.floor(telemetry.currentTime),
        nonce: (prev?.nonce || 0) + 1,
      }));
    }
  }, [telemetry.currentTime]);

  const seekRelative = useCallback(
    (deltaSec: number) => {
      const target = Math.max(0, telemetry.currentTime + deltaSec);
      seekToSeconds(target, telemetry.isPlaying || Boolean(controllerRef.current));
    },
    [seekToSeconds, telemetry.currentTime, telemetry.isPlaying]
  );

  const setPlaybackRate = useCallback((rate: number) => {
    setTelemetry((prev) => ({ ...prev, playbackRate: rate }));
    controllerRef.current?.setPlaybackRate(rate);
  }, []);

  const activeCueIndex = useMemo(() => {
    if (structured.mode !== 'timed') return -1;
    return findActiveCueIndex(structured.cues, telemetry.currentTime);
  }, [structured.cues, structured.mode, telemetry.currentTime]);

  const activeCue = activeCueIndex >= 0 ? structured.cues[activeCueIndex] : null;
  const activeParagraphIndex = activeCue ? activeCue.paragraphIndex : -1;

  const activeChapterIndex = useMemo(
    () => findActiveChapterIndex(structured.chapters, telemetry.currentTime),
    [structured.chapters, telemetry.currentTime]
  );

  const resumeSync = useCallback(() => {
    setIsUserBrowsing(false);
    if (!prefs.autoScroll) {
      updatePref('autoScroll', true);
    }
  }, [prefs.autoScroll, updatePref]);

  const toggleBookmark = useCallback(
    (cueIndex: number) => {
      const cue = structured.cues[cueIndex];
      if (!cue) return;
      setBookmarks((prev) => {
        const exists = prev.some((b) => b.cueIndex === cueIndex);
        const next = exists
          ? prev.filter((b) => b.cueIndex !== cueIndex)
          : [
              ...prev,
              {
                cueIndex,
                startSec: cue.startSec,
                stamp: formatClock(cue.startSec),
                excerpt: cue.text.slice(0, 180),
                createdAt: new Date().toISOString(),
              },
            ].sort((a, b) => a.startSec - b.startSec);

        try {
          window.localStorage.setItem(`${BOOKMARKS_PREFIX}${slug}`, JSON.stringify(next));
        } catch {
          // ignore storage errors
        }
        return next;
      });
    },
    [slug, structured.cues]
  );

  const exportBookmarksMarkdown = useCallback(() => {
    if (bookmarks.length === 0) return '';
    const baseUrl = typeof window !== 'undefined' ? window.location.origin + window.location.pathname : '';
    const lines = [
      `# نشانک‌های پژوهشی — ${title}`,
      '',
      ...bookmarks.map(
        (b) => `- **[${b.stamp}](${baseUrl}?t=${Math.floor(b.startSec)})** — «${b.excerpt}»`
      ),
      '',
    ];
    return lines.join('\n');
  }, [bookmarks, title]);

  // Instant zero-animation keyboard shortcuts (Raycast / Emil Kowalski principle)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.defaultPrevented || e.metaKey || e.ctrlKey || e.altKey) return;
      const target = e.target as HTMLElement | null;
      const tag = target?.tagName?.toLowerCase();
      if (
        tag === 'input' ||
        tag === 'textarea' ||
        tag === 'select' ||
        target?.isContentEditable
      ) {
        if (e.key === 'Escape') {
          target?.blur();
        }
        return;
      }

      if (e.key === '/' && onFocusSearch) {
        e.preventDefault();
        onFocusSearch();
      } else if (e.key === 'k' || e.key === 'K') {
        e.preventDefault();
        togglePlay();
      } else if (e.key === 'j' || e.key === 'J') {
        e.preventDefault();
        seekRelative(-10);
      } else if (e.key === 'l' || e.key === 'L') {
        e.preventDefault();
        seekRelative(10);
      } else if (e.key === 's' || e.key === 'S') {
        e.preventDefault();
        resumeSync();
      } else if (e.key === 't' || e.key === 'T') {
        if (structured.mode === 'timed') {
          e.preventDefault();
          updatePref('viewMode', prefs.viewMode === 'ted' ? 'timeline' : 'ted');
        }
      } else if (e.key === 'f' || e.key === 'F') {
        e.preventDefault();
        updatePref('layoutMode', prefs.layoutMode === 'focus' ? 'split' : 'focus');
      } else if (e.key === '?') {
        e.preventDefault();
        setShowShortcutsModal((v) => !v);
      } else if (e.key === 'Escape' && showShortcutsModal) {
        setShowShortcutsModal(false);
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [
    onFocusSearch,
    prefs.layoutMode,
    prefs.viewMode,
    resumeSync,
    seekRelative,
    showShortcutsModal,
    structured.mode,
    togglePlay,
    updatePref,
  ]);

  return {
    telemetry,
    facadeStartRequest,
    prefs,
    updatePref,
    registerController,
    handleTelemetry,
    seekToSeconds,
    togglePlay,
    seekRelative,
    setPlaybackRate,
    activeCueIndex,
    activeCue,
    activeParagraphIndex,
    activeChapterIndex,
    isUserBrowsing,
    setIsUserBrowsing,
    resumeSync,
    bookmarks,
    toggleBookmark,
    exportBookmarksMarkdown,
    showShortcutsModal,
    setShowShortcutsModal,
  };
}
