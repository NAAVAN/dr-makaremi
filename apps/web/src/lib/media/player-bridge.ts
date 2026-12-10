/**
 * Zero-External-Script Media Player Bridge (YouTube Privacy-Enhanced, Vimeo, HTML5 Audio)
 *
 * Security & Performance Guarantees:
 * - Loads ZERO third-party JavaScript files (preserves strict CSP `script-src` & Core Web Vitals)
 * - Strictly validates `event.origin` and `event.source === iframe.contentWindow`
 * - Performs zero-reload seeking (`seekTo` / `setCurrentTime`) while preserving playback speed & volume
 * - Streams ~4Hz `currentTime`, `duration`, `isPlaying`, and `playbackRate` updates
 */

export type ActivePlayerProvider = 'youtube' | 'vimeo' | 'audio';

export interface PlayerTelemetrySnapshot {
  currentTime: number;
  duration: number;
  isPlaying: boolean;
  isBuffering: boolean;
  playbackRate: number;
  isReady: boolean;
}

export interface MediaBridgeController {
  play: () => void;
  pause: () => void;
  togglePlay: () => void;
  seekTo: (seconds: number, autoPlay?: boolean) => void;
  seekRelative: (deltaSeconds: number) => void;
  setPlaybackRate: (rate: number) => void;
  destroy: () => void;
}

const ALLOWED_YT_ORIGINS = new Set([
  'https://www.youtube-nocookie.com',
  'https://www.youtube.com',
]);

const ALLOWED_VIMEO_ORIGINS = new Set(['https://player.vimeo.com']);

export function buildPrivacyYoutubeEmbedUrl(
  youtubeId: string,
  initialStartSec = 0,
  autoPlay = true
): string {
  const params = new URLSearchParams({
    enablejsapi: '1',
    rel: '0',
    modestbranding: '1',
    playsinline: '1',
    autoplay: autoPlay ? '1' : '0',
  });
  if (initialStartSec > 0) {
    params.set('start', String(Math.floor(initialStartSec)));
  }
  if (typeof window !== 'undefined' && window.location?.origin) {
    params.set('origin', window.location.origin);
    params.set('widget_referrer', window.location.origin);
  }
  return `https://www.youtube-nocookie.com/embed/${encodeURIComponent(youtubeId)}?${params.toString()}`;
}

export function buildPrivacyVimeoEmbedUrl(
  vimeoId: string,
  initialStartSec = 0,
  autoPlay = true
): string {
  const params = new URLSearchParams({
    dnt: '1',
    api: '1',
    autoplay: autoPlay ? '1' : '0',
  });
  const hash = initialStartSec > 0 ? `#t=${Math.floor(initialStartSec)}s` : '';
  return `https://player.vimeo.com/video/${encodeURIComponent(vimeoId)}?${params.toString()}${hash}`;
}

export function attachIframePlayerBridge(options: {
  provider: 'youtube' | 'vimeo';
  iframe: HTMLIFrameElement;
  playerId: string;
  initialDuration?: number | null;
  onTelemetry: (snapshot: PlayerTelemetrySnapshot) => void;
}): MediaBridgeController {
  const { provider, iframe, playerId, initialDuration, onTelemetry } = options;

  const state: PlayerTelemetrySnapshot = {
    currentTime: 0,
    duration: initialDuration && initialDuration > 0 ? initialDuration : 0,
    isPlaying: false,
    isBuffering: false,
    playbackRate: 1,
    isReady: false,
  };

  let pendingSeek: { seconds: number; autoPlay: boolean } | null = null;
  let pendingRate: number | null = null;
  let handshakeRetries = 0;
  let destroyed = false;

  const emit = () => {
    if (!destroyed) {
      onTelemetry({ ...state });
    }
  };

  const postToYoutube = (payload: Record<string, unknown>) => {
    if (destroyed || !iframe.contentWindow) return;
    try {
      iframe.contentWindow.postMessage(JSON.stringify(payload), 'https://www.youtube-nocookie.com');
    } catch {
      try {
        iframe.contentWindow.postMessage(JSON.stringify(payload), '*');
      } catch {
        // ignore cross-origin transient state before iframe document settles
      }
    }
  };

  const sendYoutubeCommand = (func: string, args: unknown[] = []) => {
    postToYoutube({
      event: 'command',
      func,
      args,
      id: playerId,
      channel: 'widget',
    });
  };

  const postToVimeo = (method: string, value?: unknown) => {
    if (destroyed || !iframe.contentWindow) return;
    try {
      const msg = value !== undefined ? { method, value } : { method };
      iframe.contentWindow.postMessage(JSON.stringify(msg), 'https://player.vimeo.com');
    } catch {
      // ignore pre-ready frame state
    }
  };

  const sendHandshake = () => {
    if (destroyed || state.isReady) return;
    if (provider === 'youtube') {
      postToYoutube({
        event: 'listening',
        id: playerId,
        channel: 'widget',
      });
      sendYoutubeCommand('addEventListener', ['onStateChange']);
      sendYoutubeCommand('addEventListener', ['onPlaybackRateChange']);
    } else {
      postToVimeo('addEventListener', 'playProgress');
      postToVimeo('addEventListener', 'timeupdate');
      postToVimeo('addEventListener', 'play');
      postToVimeo('addEventListener', 'pause');
      postToVimeo('addEventListener', 'ended');
      postToVimeo('getDuration');
    }
  };

  const flushPendingCommands = () => {
    if (pendingRate !== null) {
      const r = pendingRate;
      pendingRate = null;
      if (provider === 'youtube') {
        sendYoutubeCommand('setPlaybackRate', [r]);
      } else {
        postToVimeo('setPlaybackRate', r);
      }
    }
    if (pendingSeek !== null) {
      const { seconds, autoPlay } = pendingSeek;
      pendingSeek = null;
      if (provider === 'youtube') {
        sendYoutubeCommand('seekTo', [seconds, true]);
        if (autoPlay) sendYoutubeCommand('playVideo');
      } else {
        postToVimeo('setCurrentTime', seconds);
        if (autoPlay) postToVimeo('play');
      }
    }
  };

  const onMessage = (event: MessageEvent) => {
    if (destroyed) return;
    if (event.source !== iframe.contentWindow) return;

    if (provider === 'youtube') {
      if (!ALLOWED_YT_ORIGINS.has(event.origin)) return;
      if (typeof event.data !== 'string') return;
      let parsed: Record<string, unknown>;
      try {
        parsed = JSON.parse(event.data) as Record<string, unknown>;
      } catch {
        return;
      }

      const evtName = parsed.event;
      const info = parsed.info as Record<string, unknown> | number | undefined;

      if (evtName === 'initialDelivery' || evtName === 'infoDelivery' || evtName === 'onReady') {
        const wasReady = state.isReady;
        state.isReady = true;

        if (info && typeof info === 'object') {
          if (typeof info.currentTime === 'number' && Number.isFinite(info.currentTime)) {
            state.currentTime = info.currentTime;
          }
          if (typeof info.duration === 'number' && info.duration > 0) {
            state.duration = info.duration;
          }
          if (typeof info.playbackRate === 'number' && info.playbackRate > 0) {
            state.playbackRate = info.playbackRate;
          }
          if (typeof info.playerState === 'number') {
            state.isPlaying = info.playerState === 1;
            state.isBuffering = info.playerState === 3;
          }
        }

        if (!wasReady) {
          flushPendingCommands();
        }
        emit();
      } else if (evtName === 'onStateChange' && typeof info === 'number') {
        state.isReady = true;
        state.isPlaying = info === 1;
        state.isBuffering = info === 3;
        emit();
      } else if (evtName === 'onPlaybackRateChange' && typeof info === 'number') {
        state.playbackRate = info;
        emit();
      }
      return;
    }

    // Vimeo protocol
    if (!ALLOWED_VIMEO_ORIGINS.has(event.origin)) return;
    let vData: Record<string, unknown>;
    try {
      vData =
        typeof event.data === 'string'
          ? (JSON.parse(event.data) as Record<string, unknown>)
          : (event.data as Record<string, unknown>);
    } catch {
      return;
    }
    if (!vData || typeof vData !== 'object') return;

    const vEvent = vData.event || vData.method;
    const payload = vData.data as Record<string, unknown> | undefined;

    if (vEvent === 'ready') {
      state.isReady = true;
      sendHandshake();
      flushPendingCommands();
      emit();
    } else if (vEvent === 'playProgress' || vEvent === 'timeupdate') {
      state.isReady = true;
      if (payload && typeof payload.seconds === 'number') {
        state.currentTime = payload.seconds;
      }
      if (payload && typeof payload.duration === 'number' && payload.duration > 0) {
        state.duration = payload.duration;
      }
      emit();
    } else if (vEvent === 'play') {
      state.isPlaying = true;
      state.isBuffering = false;
      emit();
    } else if (vEvent === 'pause' || vEvent === 'ended') {
      state.isPlaying = false;
      state.isBuffering = false;
      emit();
    } else if (vData.method === 'getDuration' && typeof vData.value === 'number' && vData.value > 0) {
      state.duration = vData.value;
      emit();
    }
  };

  window.addEventListener('message', onMessage);
  const onLoad = () => {
    sendHandshake();
  };
  iframe.addEventListener('load', onLoad);

  // Resilient retry interval in case iframe finishes loading between mount and listener attach
  const handshakeTimer = window.setInterval(() => {
    if (state.isReady || handshakeRetries >= 12) {
      window.clearInterval(handshakeTimer);
      return;
    }
    handshakeRetries++;
    sendHandshake();
  }, 420);

  return {
    play() {
      if (provider === 'youtube') {
        sendYoutubeCommand('playVideo');
      } else {
        postToVimeo('play');
      }
      state.isPlaying = true;
      emit();
    },
    pause() {
      if (provider === 'youtube') {
        sendYoutubeCommand('pauseVideo');
      } else {
        postToVimeo('pause');
      }
      state.isPlaying = false;
      emit();
    },
    togglePlay() {
      if (state.isPlaying) {
        this.pause();
      } else {
        this.play();
      }
    },
    seekTo(seconds: number, autoPlay = true) {
      const clamped = Math.max(0, seconds);
      state.currentTime = clamped;
      if (!state.isReady) {
        pendingSeek = { seconds: clamped, autoPlay };
        sendHandshake();
        emit();
        return;
      }
      if (provider === 'youtube') {
        sendYoutubeCommand('seekTo', [clamped, true]);
        if (autoPlay) {
          sendYoutubeCommand('playVideo');
          state.isPlaying = true;
        }
      } else {
        postToVimeo('setCurrentTime', clamped);
        if (autoPlay) {
          postToVimeo('play');
          state.isPlaying = true;
        }
      }
      emit();
    },
    seekRelative(deltaSeconds: number) {
      const target = Math.max(0, state.currentTime + deltaSeconds);
      this.seekTo(target, state.isPlaying);
    },
    setPlaybackRate(rate: number) {
      state.playbackRate = rate;
      if (!state.isReady) {
        pendingRate = rate;
        emit();
        return;
      }
      if (provider === 'youtube') {
        sendYoutubeCommand('setPlaybackRate', [rate]);
      } else {
        postToVimeo('setPlaybackRate', rate);
      }
      emit();
    },
    destroy() {
      destroyed = true;
      window.clearInterval(handshakeTimer);
      window.removeEventListener('message', onMessage);
      iframe.removeEventListener('load', onLoad);
    },
  };
}

export function attachAudioElementBridge(options: {
  audio: HTMLAudioElement;
  initialDuration?: number | null;
  onTelemetry: (snapshot: PlayerTelemetrySnapshot) => void;
}): MediaBridgeController {
  const { audio, initialDuration, onTelemetry } = options;

  const getSnap = (): PlayerTelemetrySnapshot => ({
    currentTime: audio.currentTime || 0,
    duration:
      Number.isFinite(audio.duration) && audio.duration > 0
        ? audio.duration
        : initialDuration || 0,
    isPlaying: !audio.paused && !audio.ended,
    isBuffering: audio.readyState < 2 && !audio.paused,
    playbackRate: audio.playbackRate || 1,
    isReady: true,
  });

  const emit = () => onTelemetry(getSnap());

  audio.addEventListener('timeupdate', emit);
  audio.addEventListener('play', emit);
  audio.addEventListener('pause', emit);
  audio.addEventListener('ended', emit);
  audio.addEventListener('loadedmetadata', emit);
  audio.addEventListener('ratechange', emit);
  audio.addEventListener('waiting', emit);
  audio.addEventListener('playing', emit);

  return {
    play() {
      void audio.play().catch(() => undefined);
    },
    pause() {
      audio.pause();
    },
    togglePlay() {
      if (audio.paused) {
        void audio.play().catch(() => undefined);
      } else {
        audio.pause();
      }
    },
    seekTo(seconds: number, autoPlay = true) {
      audio.currentTime = Math.max(0, seconds);
      if (autoPlay && audio.paused) {
        void audio.play().catch(() => undefined);
      }
      emit();
    },
    seekRelative(deltaSeconds: number) {
      audio.currentTime = Math.max(0, (audio.currentTime || 0) + deltaSeconds);
      emit();
    },
    setPlaybackRate(rate: number) {
      audio.playbackRate = rate;
      emit();
    },
    destroy() {
      audio.removeEventListener('timeupdate', emit);
      audio.removeEventListener('play', emit);
      audio.removeEventListener('pause', emit);
      audio.removeEventListener('ended', emit);
      audio.removeEventListener('loadedmetadata', emit);
      audio.removeEventListener('ratechange', emit);
      audio.removeEventListener('waiting', emit);
      audio.removeEventListener('playing', emit);
    },
  };
}
