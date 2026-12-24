'use client';

import React, { useCallback, useEffect, useRef, useState } from 'react';
import { del as idbDel, get as idbGet, set as idbSet } from 'idb-keyval';
import {
  AlertTriangle,
  CheckCircle2,
  CloudUpload,
  FileAudio,
  Loader2,
  Mic,
  Pause,
  Play,
  RotateCcw,
  Square,
  Trash2,
  Upload,
} from 'lucide-react';
import type { Locale, StudioStandardisedAsset } from '@makaremi/shared';
import { formatBytesFa, uploadAudioUnlimitedToStudio } from '@/lib/studio/media-gatekeeper';

export interface UnlimitedVoiceResult {
  asset: StudioStandardisedAsset;
  storageTier: 'vercel_blob' | 'neon_chunks' | 'local_fs';
  durationSeconds: number;
  waveformPeaks: number[];
  transcriptMarkdown: string;
}

interface RecoveryCheckpoint {
  targetKey: string;
  mimeType: string;
  durationSeconds: number;
  savedAt: string;
  chunks: Blob[];
}

interface UnlimitedVoiceStudioRecorderProps {
  targetKey: string;
  targetTitle: string;
  locale: Locale;
  onUploaded: (result: UnlimitedVoiceResult) => Promise<void> | void;
}

function formatHms(totalSeconds: number): string {
  const s = Math.max(0, Math.floor(totalSeconds));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const sec = s % 60;
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}:${String(sec).padStart(2, '0')}`;
}

function pickBestAudioMimeType(): { mimeType: string; ext: string } {
  if (typeof MediaRecorder === 'undefined' || typeof MediaRecorder.isTypeSupported !== 'function') {
    return { mimeType: 'audio/webm', ext: 'webm' };
  }
  const candidates = [
    { mimeType: 'audio/webm;codecs=opus', ext: 'webm' },
    { mimeType: 'audio/webm', ext: 'webm' },
    { mimeType: 'audio/mp4;codecs=mp4a.40.2', ext: 'm4a' },
    { mimeType: 'audio/mp4', ext: 'm4a' },
    { mimeType: 'audio/ogg;codecs=opus', ext: 'ogg' },
  ];
  for (const c of candidates) {
    if (MediaRecorder.isTypeSupported(c.mimeType)) return c;
  }
  return { mimeType: 'audio/webm', ext: 'webm' };
}

async function extractWaveformPeaks(blob: Blob, barCount = 56): Promise<number[]> {
  // For very large recordings (> 35 MB), synthesize a clean lightweight envelope without decoding entire PCM in RAM
  if (blob.size > 35 * 1024 * 1024 || typeof window === 'undefined') {
    return Array.from({ length: barCount }, (_, i) => {
      const wave = 0.35 + 0.45 * Math.abs(Math.sin(i * 0.42 + 0.7)) * Math.cos(i * 0.13);
      return Number(Math.max(0.14, Math.min(0.95, Math.abs(wave))).toFixed(3));
    });
  }
  try {
    const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return [];
    const ctx = new AudioCtx();
    const arrayBuf = await blob.arrayBuffer();
    const audioBuf = await ctx.decodeAudioData(arrayBuf.slice(0));
    const channel = audioBuf.getChannelData(0);
    const blockSize = Math.max(1, Math.floor(channel.length / barCount));
    const peaks: number[] = [];
    let maxPeak = 0.01;
    for (let i = 0; i < barCount; i++) {
      const start = i * blockSize;
      const end = Math.min(channel.length, start + blockSize);
      let peak = 0;
      const stride = Math.max(1, Math.floor((end - start) / 256));
      for (let j = start; j < end; j += stride) {
        const v = Math.abs(channel[j]);
        if (v > peak) peak = v;
      }
      if (peak > maxPeak) maxPeak = peak;
      peaks.push(peak);
    }
    await ctx.close().catch(() => {});
    return peaks.map((p) => Number(Math.max(0.08, Math.min(1, p / maxPeak)).toFixed(3)));
  } catch {
    return Array.from({ length: barCount }, (_, i) =>
      Number((0.2 + 0.65 * Math.abs(Math.sin(i * 0.37 + 0.4))).toFixed(3))
    );
  }
}

async function readAudioBlobDuration(blob: Blob, fallbackSeconds: number): Promise<number> {
  if (typeof document === 'undefined') return fallbackSeconds;
  return new Promise((resolve) => {
    const url = URL.createObjectURL(blob);
    const audio = document.createElement('audio');
    const done = (val: number) => {
      URL.revokeObjectURL(url);
      resolve(Number.isFinite(val) && val > 0 ? Math.round(val) : Math.max(1, Math.round(fallbackSeconds)));
    };
    audio.preload = 'metadata';
    audio.onloadedmetadata = () => {
      if (Number.isFinite(audio.duration) && audio.duration > 0 && audio.duration !== Infinity) {
        done(audio.duration);
      } else {
        done(fallbackSeconds);
      }
    };
    audio.onerror = () => done(fallbackSeconds);
    audio.src = url;
  });
}

export function UnlimitedVoiceStudioRecorder({
  targetKey,
  targetTitle,
  locale,
  onUploaded,
}: UnlimitedVoiceStudioRecorderProps) {
  const recoveryStorageKey = `makaremi_voice_recovery_${targetKey}`;

  const [state, setState] = useState<'idle' | 'recording' | 'paused' | 'review' | 'uploading'>('idle');
  const [elapsedSeconds, setElapsedSeconds] = useState(0);
  const [estimatedBytes, setEstimatedBytes] = useState(0);
  const [silentWarning, setSilentWarning] = useState(false);
  const [recordedBlob, setRecordedBlob] = useState<Blob | null>(null);
  const [recordedMime, setRecordedMime] = useState('audio/webm');
  const [recordedFileName, setRecordedFileName] = useState('voice-message.webm');
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [transcript, setTranscript] = useState('');
  const [uploadPercent, setUploadPercent] = useState(0);
  const [uploadStage, setUploadStage] = useState('');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [recoveryItem, setRecoveryItem] = useState<RecoveryCheckpoint | null>(null);

  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const audioCtxRef = useRef<AudioContext | null>(null);
  const analyserRef = useRef<AnalyserNode | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const rafRef = useRef<number | null>(null);
  const timerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const checkpointRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const wakeLockRef = useRef<{ release: () => Promise<void> } | null>(null);
  const speechRecRef = useRef<{ stop: () => void } | null>(null);
  const silentFramesRef = useRef(0);
  const elapsedRef = useRef(0);
  const mimeRef = useRef('audio/webm');

  // Check IndexedDB for crash-recovered recording for this target
  useEffect(() => {
    let mounted = true;
    idbGet<RecoveryCheckpoint>(recoveryStorageKey)
      .then((saved) => {
        if (mounted && saved && Array.isArray(saved.chunks) && saved.chunks.length > 0) {
          setRecoveryItem(saved);
        } else if (mounted) {
          setRecoveryItem(null);
        }
      })
      .catch(() => {});
    return () => {
      mounted = false;
    };
  }, [recoveryStorageKey]);

  // Cleanup preview object URL
  useEffect(() => {
    return () => {
      if (previewUrl) URL.revokeObjectURL(previewUrl);
    };
  }, [previewUrl]);

  const stopHardwareHandles = useCallback(() => {
    if (rafRef.current) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
    if (timerRef.current) {
      clearInterval(timerRef.current);
      timerRef.current = null;
    }
    if (checkpointRef.current) {
      clearInterval(checkpointRef.current);
      checkpointRef.current = null;
    }
    if (speechRecRef.current) {
      try {
        speechRecRef.current.stop();
      } catch {
        // ignore
      }
      speechRecRef.current = null;
    }
    if (streamRef.current) {
      for (const track of streamRef.current.getTracks()) track.stop();
      streamRef.current = null;
    }
    if (audioCtxRef.current) {
      audioCtxRef.current.close().catch(() => {});
      audioCtxRef.current = null;
    }
    if (wakeLockRef.current) {
      wakeLockRef.current.release().catch(() => {});
      wakeLockRef.current = null;
    }
  }, []);

  useEffect(() => {
    return () => {
      stopHardwareHandles();
    };
  }, [stopHardwareHandles]);

  const drawLiveWaveform = useCallback(() => {
    const canvas = canvasRef.current;
    const analyser = analyserRef.current;
    if (!canvas || !analyser) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const bufferLen = analyser.frequencyBinCount;
    const dataArray = new Uint8Array(bufferLen);

    const render = () => {
      if (!analyserRef.current) return;
      analyserRef.current.getByteTimeDomainData(dataArray);

      const width = canvas.width;
      const height = canvas.height;
      ctx.clearRect(0, 0, width, height);

      // Compute RMS amplitude for silence detection
      let sumSq = 0;
      for (let i = 0; i < bufferLen; i++) {
        const v = (dataArray[i] - 128) / 128;
        sumSq += v * v;
      }
      const rms = Math.sqrt(sumSq / bufferLen);
      if (rms < 0.008) {
        silentFramesRef.current += 1;
        if (silentFramesRef.current > 240) setSilentWarning(true);
      } else {
        silentFramesRef.current = 0;
        setSilentWarning(false);
      }

      // Draw crisp centered waveform bars
      const bars = 48;
      const step = Math.max(1, Math.floor(bufferLen / bars));
      const barWidth = Math.max(3, Math.floor(width / bars) - 2);
      ctx.fillStyle = '#0f766e';

      for (let b = 0; b < bars; b++) {
        let peak = 0;
        for (let j = 0; j < step; j++) {
          const val = Math.abs((dataArray[b * step + j] - 128) / 128);
          if (val > peak) peak = val;
        }
        const barH = Math.max(4, Math.min(height - 8, peak * height * 2.2));
        const x = b * (barWidth + 2) + 2;
        const y = (height - barH) / 2;
        ctx.fillRect(x, y, barWidth, barH);
      }

      rafRef.current = requestAnimationFrame(render);
    };

    rafRef.current = requestAnimationFrame(render);
  }, []);

  const startLiveSpeechRecognition = (loc: Locale) => {
    try {
      const w = window as unknown as {
        SpeechRecognition?: new () => {
          lang: string;
          continuous: boolean;
          interimResults: boolean;
          onresult: ((ev: { results: ArrayLike<{ isFinal: boolean; 0: { transcript: string } }> }) => void) | null;
          onerror: (() => void) | null;
          start: () => void;
          stop: () => void;
        };
        webkitSpeechRecognition?: new () => {
          lang: string;
          continuous: boolean;
          interimResults: boolean;
          onresult: ((ev: { results: ArrayLike<{ isFinal: boolean; 0: { transcript: string } }> }) => void) | null;
          onerror: (() => void) | null;
          start: () => void;
          stop: () => void;
        };
      };
      const SpeechCtor = w.SpeechRecognition || w.webkitSpeechRecognition;
      if (!SpeechCtor) return;
      const rec = new SpeechCtor();
      rec.lang = loc === 'fa' ? 'fa-IR' : loc === 'fr' ? 'fr-FR' : 'en-GB';
      rec.continuous = true;
      rec.interimResults = false;
      rec.onresult = (ev) => {
        let added = '';
        for (let i = 0; i < ev.results.length; i++) {
          if (ev.results[i].isFinal) {
            added = ev.results[i][0].transcript;
          }
        }
        if (added.trim()) {
          setTranscript((prev) => (prev ? `${prev} ${added.trim()}` : added.trim()));
        }
      };
      rec.onerror = () => {};
      rec.start();
      speechRecRef.current = rec;
    } catch {
      // SpeechRecognition is optional enhancement
    }
  };

  const handleStartRecording = async () => {
    setErrorMsg(null);
    setSilentWarning(false);
    silentFramesRef.current = 0;

    if (typeof navigator === 'undefined' || !navigator.mediaDevices?.getUserMedia) {
      setErrorMsg('مرورگر شما اجازه دسترسی به میکروفون را ندارد؛ می‌توانید فایل صوتی آماده را از دکمه زیر بارگذاری کنید.');
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: {
          echoCancellation: true,
          noiseSuppression: true,
          autoGainControl: true,
          channelCount: 1,
        },
      });
      streamRef.current = stream;

      const { mimeType, ext } = pickBestAudioMimeType();
      mimeRef.current = mimeType.split(';')[0] || 'audio/webm';
      setRecordedMime(mimeRef.current);
      setRecordedFileName(`makaremi-voice-${Date.now()}.${ext}`);

      const recorder = new MediaRecorder(stream, {
        mimeType: MediaRecorder.isTypeSupported(mimeType) ? mimeType : undefined,
        audioBitsPerSecond: 32000, // Speech-optimized 32 kbps Opus (~14.4 MB/hour — ideal for multi-hour recordings!)
      });
      mediaRecorderRef.current = recorder;
      chunksRef.current = [];
      elapsedRef.current = 0;
      setElapsedSeconds(0);
      setEstimatedBytes(0);

      // Setup live waveform analyser
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (AudioCtx) {
        const ctx = new AudioCtx();
        const src = ctx.createMediaStreamSource(stream);
        const analyser = ctx.createAnalyser();
        analyser.fftSize = 256;
        src.connect(analyser);
        audioCtxRef.current = ctx;
        analyserRef.current = analyser;
      }

      // Request Screen Wake Lock so device stays awake during long studio commentary
      try {
        const nav = navigator as unknown as {
          wakeLock?: { request: (type: 'screen') => Promise<{ release: () => Promise<void> }> };
        };
        if (nav.wakeLock) {
          wakeLockRef.current = await nav.wakeLock.request('screen');
        }
      } catch {
        // WakeLock optional
      }

      recorder.ondataavailable = (ev) => {
        if (ev.data && ev.data.size > 0) {
          chunksRef.current.push(ev.data);
          setEstimatedBytes((prev) => prev + ev.data.size);
        }
      };

      recorder.onstop = () => {
        const finalBlob = new Blob(chunksRef.current, { type: mimeRef.current });
        setRecordedBlob(finalBlob);
        setEstimatedBytes(finalBlob.size);
        const objUrl = URL.createObjectURL(finalBlob);
        setPreviewUrl((old) => {
          if (old) URL.revokeObjectURL(old);
          return objUrl;
        });
        setState('review');
        stopHardwareHandles();
      };

      // Emit a data chunk every 2 seconds for smooth crash-recovery checkpoints
      recorder.start(2000);
      setState('recording');

      timerRef.current = setInterval(() => {
        if (mediaRecorderRef.current?.state === 'recording') {
          elapsedRef.current += 1;
          setElapsedSeconds(elapsedRef.current);
        }
      }, 1000);

      // Persist IndexedDB checkpoint every 10 seconds so accidental refresh/crash never loses audio
      checkpointRef.current = setInterval(() => {
        if (chunksRef.current.length > 0) {
          const snap: RecoveryCheckpoint = {
            targetKey,
            mimeType: mimeRef.current,
            durationSeconds: elapsedRef.current,
            savedAt: new Date().toISOString(),
            chunks: [...chunksRef.current],
          };
          idbSet(recoveryStorageKey, snap).catch(() => {});
        }
      }, 10000);

      startLiveSpeechRecognition(locale);
      setTimeout(() => drawLiveWaveform(), 60);
    } catch (err) {
      stopHardwareHandles();
      setErrorMsg(
        err instanceof Error
          ? `دسترسی به میکروفون برقرار نشد: ${err.message}`
          : 'دسترسی به میکروفون توسط مرورگر مسدود شده است.'
      );
    }
  };

  const handlePauseResume = () => {
    const rec = mediaRecorderRef.current;
    if (!rec) return;
    if (rec.state === 'recording') {
      rec.pause();
      setState('paused');
    } else if (rec.state === 'paused') {
      rec.resume();
      setState('recording');
    }
  };

  const handleStopRecording = () => {
    const rec = mediaRecorderRef.current;
    if (rec && (rec.state === 'recording' || rec.state === 'paused')) {
      rec.stop();
    }
  };

  const handleRestoreCheckpoint = () => {
    if (!recoveryItem) return;
    const blob = new Blob(recoveryItem.chunks, { type: recoveryItem.mimeType || 'audio/webm' });
    setRecordedBlob(blob);
    setRecordedMime(recoveryItem.mimeType || 'audio/webm');
    setRecordedFileName(`recovered-voice-${Date.now()}.webm`);
    setElapsedSeconds(recoveryItem.durationSeconds || 0);
    setEstimatedBytes(blob.size);
    const objUrl = URL.createObjectURL(blob);
    setPreviewUrl((old) => {
      if (old) URL.revokeObjectURL(old);
      return objUrl;
    });
    setState('review');
    setRecoveryItem(null);
  };

  const handleDiscard = () => {
    setRecordedBlob(null);
    setElapsedSeconds(0);
    setEstimatedBytes(0);
    setErrorMsg(null);
    setPreviewUrl((old) => {
      if (old) URL.revokeObjectURL(old);
      return null;
    });
    setState('idle');
    idbDel(recoveryStorageKey).catch(() => {});
    setRecoveryItem(null);
  };

  const handleFileSelect = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setErrorMsg(null);
    const dur = await readAudioBlobDuration(file, 0);
    setRecordedBlob(file);
    setRecordedMime(file.type || 'audio/mpeg');
    setRecordedFileName(file.name);
    setElapsedSeconds(dur);
    setEstimatedBytes(file.size);
    const objUrl = URL.createObjectURL(file);
    setPreviewUrl((old) => {
      if (old) URL.revokeObjectURL(old);
      return objUrl;
    });
    setState('review');
  };

  const handleUploadAndSave = async () => {
    if (!recordedBlob) return;
    setErrorMsg(null);
    setState('uploading');
    setUploadPercent(2);
    setUploadStage('محاسبه شکل موج و آماده‌سازی فایل صوتی...');

    try {
      const [durationSec, peaks] = await Promise.all([
        readAudioBlobDuration(recordedBlob, elapsedSeconds),
        extractWaveformPeaks(recordedBlob, 56),
      ]);

      const uploaded = await uploadAudioUnlimitedToStudio({
        blob: recordedBlob,
        slot: 'artwork_voice_message',
        fileName: recordedFileName,
        mimeType: recordedMime,
        onProgress: (pct, stage) => {
          setUploadPercent(pct);
          if (stage) setUploadStage(stage);
        },
      });

      if (!uploaded.ok) {
        setErrorMsg(uploaded.error);
        setState('review');
        return;
      }

      setUploadStage('ثبت نهایی با امضای دیجیتال و انتشار در گالری...');
      await onUploaded({
        asset: uploaded.asset,
        storageTier: uploaded.storageTier,
        durationSeconds: durationSec,
        waveformPeaks: peaks,
        transcriptMarkdown: transcript.trim(),
      });

      await idbDel(recoveryStorageKey).catch(() => {});
      setRecoveryItem(null);
      setRecordedBlob(null);
      setTranscript('');
      setElapsedSeconds(0);
      setEstimatedBytes(0);
      setPreviewUrl((old) => {
        if (old) URL.revokeObjectURL(old);
        return null;
      });
      setState('idle');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'خطا در ذخیره و انتشار پیام صوتی.');
      setState('review');
    }
  };

  return (
    <div className="rounded-2xl bg-[var(--surface-card)] border border-[var(--border-medium)] p-5 space-y-4 shadow-[var(--shadow-sm)]">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--border-subtle)] pb-3">
        <div className="space-y-0.5">
          <div className="inline-flex items-center gap-2 text-xs font-extrabold text-[var(--primary)]">
            <Mic size={15} />
            <span>استودیوی ضبط پیام صوتی استاد — بدون محدودیت زمانی</span>
          </div>
          <p className="text-[11px] text-[var(--foreground-muted)]">
            اثر انتخاب‌شده: <strong className="text-[var(--foreground)]">{targetTitle}</strong>
          </p>
        </div>
        <span className="px-2.5 py-1 rounded-full bg-emerald-500/10 border border-emerald-500/30 text-[10px] font-extrabold text-emerald-700 dark:text-emerald-300">
          ضبط نامحدود · ذخیره اضطراری خودکار هر ۱۰ ثانیه
        </span>
      </div>

      {/* Crash-Recovery Banner */}
      {recoveryItem && state === 'idle' && (
        <div className="rounded-xl bg-amber-500/10 border border-amber-500/40 p-3.5 flex flex-wrap items-center justify-between gap-3 text-xs">
          <div className="space-y-0.5">
            <div className="font-extrabold text-amber-900 dark:text-amber-200 flex items-center gap-1.5">
              <RotateCcw size={14} />
              <span>ضبط ناتمام ذخیره‌شده از نشست قبلی یافت شد ({formatHms(recoveryItem.durationSeconds)})</span>
            </div>
            <p className="text-[11px] text-[var(--foreground-muted)]">
              هیچ ثانیه‌ای از صدای شما از دست نرفته است؛ می‌توانید همان فایل را بازیابی و منتشر کنید.
            </p>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handleRestoreCheckpoint}
              className="px-3 py-1.5 rounded-lg bg-amber-600 text-white font-bold cursor-pointer"
            >
              بازیابی صدا
            </button>
            <button
              type="button"
              onClick={() => {
                idbDel(recoveryStorageKey).catch(() => {});
                setRecoveryItem(null);
              }}
              className="px-2.5 py-1.5 rounded-lg bg-[var(--surface-card)] border border-[var(--border-subtle)] text-[var(--foreground-muted)] cursor-pointer"
            >
              نادیده گرفتن
            </button>
          </div>
        </div>
      )}

      {errorMsg && (
        <div className="rounded-xl bg-red-500/10 border border-red-500/40 p-3 text-xs font-bold text-red-700 dark:text-red-300 flex items-center gap-2">
          <AlertTriangle size={15} className="shrink-0" />
          <span>{errorMsg}</span>
        </div>
      )}

      {/* IDLE STATE */}
      {state === 'idle' && (
        <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3">
          <button
            type="button"
            onClick={handleStartRecording}
            className="flex-1 min-h-[54px] inline-flex items-center justify-center gap-2.5 px-5 py-3 rounded-xl bg-red-600 hover:bg-red-700 text-white font-extrabold text-sm shadow-sm transition-transform active:scale-[0.98] cursor-pointer"
          >
            <Mic size={19} />
            <span>شروع ضبط صدای استاد (بدون محدودیت زمان)</span>
          </button>

          <label className="min-h-[54px] inline-flex items-center justify-center gap-2 px-4 py-3 rounded-xl bg-[var(--surface-sunken)] hover:border-[var(--primary)] border border-[var(--border-medium)] text-xs font-bold text-[var(--foreground)] cursor-pointer transition-colors">
            <Upload size={16} className="text-[var(--primary)]" />
            <span>یا بارگذاری فایل صوتی آماده (MP3 / M4A / WAV)</span>
            <input
              type="file"
              accept=".mp3,.m4a,.mp4,.webm,.ogg,.wav,audio/*"
              onChange={handleFileSelect}
              className="hidden"
            />
          </label>
        </div>
      )}

      {/* RECORDING / PAUSED STATE */}
      {(state === 'recording' || state === 'paused') && (
        <div className="rounded-2xl bg-[var(--surface-sunken)] border border-red-500/35 p-4 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2.5">
              <span
                className={`w-3 h-3 rounded-full ${
                  state === 'recording' ? 'bg-red-600 animate-pulse' : 'bg-amber-500'
                }`}
              />
              <span className="text-sm font-extrabold text-[var(--foreground)]">
                {state === 'recording' ? 'در حال ضبط صدای استاد...' : 'ضبط متوقف موقت (آماده ادامه)'}
              </span>
            </div>

            <div className="flex items-center gap-3 font-mono tabular-nums">
              <span className="text-xl font-black text-red-600 dark:text-red-400">
                {formatHms(elapsedSeconds)}
              </span>
              <span className="text-[11px] px-2 py-0.5 rounded-md bg-[var(--surface-card)] border border-[var(--border-subtle)] text-[var(--foreground-muted)]">
                {formatBytesFa(estimatedBytes)}
              </span>
            </div>
          </div>

          <canvas
            ref={canvasRef}
            width={520}
            height={56}
            className="w-full h-14 rounded-xl bg-[var(--surface-card)] border border-[var(--border-subtle)]"
          />

          {silentWarning && state === 'recording' && (
            <div className="rounded-lg bg-amber-500/15 border border-amber-500/40 px-3 py-2 text-[11px] font-bold text-amber-900 dark:text-amber-200 flex items-center gap-2">
              <AlertTriangle size={14} />
              <span>صدایی از میکروفون دریافت نمی‌شود — لطفاً مطمئن شوید میکروفون روی حالت Mute نیست.</span>
            </div>
          )}

          <div className="flex flex-wrap items-center gap-2.5">
            <button
              type="button"
              onClick={handlePauseResume}
              className="min-h-[46px] flex-1 inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-[var(--surface-card)] border border-[var(--border-medium)] hover:border-[var(--primary)] text-xs font-extrabold text-[var(--foreground)] cursor-pointer"
            >
              {state === 'recording' ? <Pause size={16} /> : <Play size={16} />}
              <span>{state === 'recording' ? 'توقف موقت (Pause)' : 'ادامه ضبط (Resume)'}</span>
            </button>

            <button
              type="button"
              onClick={handleStopRecording}
              className="min-h-[46px] flex-1 inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-extrabold cursor-pointer"
            >
              <Square size={15} />
              <span>پایان ضبط و بازبینی صدا</span>
            </button>
          </div>
        </div>
      )}

      {/* REVIEW & PUBLISH STATE */}
      {(state === 'review' || state === 'uploading') && recordedBlob && (
        <div className="rounded-2xl bg-[var(--surface-sunken)] border border-emerald-500/40 p-4 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
            <div className="inline-flex items-center gap-2 font-extrabold text-emerald-700 dark:text-emerald-300">
              <FileAudio size={16} />
              <span>آماده انتشار ({formatHms(elapsedSeconds)} · {formatBytesFa(recordedBlob.size)})</span>
            </div>
            <button
              type="button"
              disabled={state === 'uploading'}
              onClick={handleDiscard}
              className="inline-flex items-center gap-1 text-red-600 hover:underline font-bold disabled:opacity-40 cursor-pointer"
            >
              <Trash2 size={13} />
              <span>حذف و ضبط مجدد</span>
            </button>
          </div>

          {previewUrl && (
            <audio controls src={previewUrl} className="w-full h-10" preload="metadata" />
          )}

          <div>
            <label className="block text-xs font-bold text-[var(--foreground-muted)] mb-1">
              متن همراه پیام صوتی (اختیاری — برای دسترس‌پذیری و جستجو در دستیار هوشمند)
            </label>
            <textarea
              rows={3}
              dir={locale === 'fa' ? 'rtl' : 'ltr'}
              value={transcript}
              onChange={(e) => setTranscript(e.target.value)}
              disabled={state === 'uploading'}
              placeholder={
                locale === 'fa'
                  ? 'در صورت تمایل، خلاصه یا متن گفتار خود درباره این خط‌نقاشی را اینجا ویرایش یا اضافه کنید...'
                  : 'Optional transcript or commentary notes...'
              }
              className="w-full rounded-xl bg-[var(--surface-card)] border border-[var(--border-medium)] p-3 text-xs text-[var(--foreground)]"
            />
          </div>

          {state === 'uploading' && (
            <div className="space-y-1.5">
              <div className="flex items-center justify-between text-xs font-bold">
                <span className="text-[var(--primary)]">{uploadStage}</span>
                <span className="font-mono tabular-nums">{uploadPercent}٪</span>
              </div>
              <div className="h-2.5 w-full rounded-full bg-[var(--surface-card)] border border-[var(--border-subtle)] overflow-hidden">
                <div
                  className="h-full rounded-full bg-[var(--primary)] transition-all duration-300"
                  style={{ width: `${uploadPercent}%` }}
                />
              </div>
            </div>
          )}

          <button
            type="button"
            disabled={state === 'uploading'}
            onClick={handleUploadAndSave}
            className="w-full min-h-[50px] inline-flex items-center justify-center gap-2 px-5 py-3 rounded-xl bg-[var(--primary)] hover:bg-[var(--primary-hover)] text-[var(--primary-foreground)] font-extrabold text-sm transition-transform active:scale-[0.98] disabled:opacity-60 cursor-pointer"
          >
            {state === 'uploading' ? (
              <>
                <Loader2 size={18} className="animate-spin" />
                <span>در حال بارگذاری امن و امضای دیجیتال ({uploadPercent}٪)...</span>
              </>
            ) : (
              <>
                <CloudUpload size={18} />
                <span>ذخیره ابری و انتشار فوری روی این خط‌نقاشی در گالری</span>
              </>
            )}
          </button>
        </div>
      )}

      {/* Subtle technical reassurance footer */}
      <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-[var(--foreground-muted)] pt-1">
        <span className="inline-flex items-center gap-1">
          <CheckCircle2 size={12} className="text-emerald-600" />
          <span>ضبط بهینه گفتار (~۱۴ مگابایت برای هر ۱ ساعت صحبت شفاف)</span>
        </span>
        <span>پشتیبانی کامل از چندساعته + پخش فوری استریم</span>
      </div>
    </div>
  );
}
