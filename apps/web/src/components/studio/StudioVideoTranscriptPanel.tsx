'use client';

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import {
  ArrowRight,
  CheckCircle2,
  Clock,
  ExternalLink,
  Eye,
  EyeOff,
  FileAudio,
  FileText,
  History,
  Languages,
  Merge,
  Pause,
  Play,
  Plus,
  RefreshCw,
  RotateCcw,
  RotateCw,
  Save,
  Scissors,
  Search,
  Sparkles,
  Trash2,
  Upload,
  Video,
  X,
} from 'lucide-react';
import type {
  VideoSpokenLanguage,
  VideoTranscriptRecord,
  VideoTranscriptSegment,
} from '@makaremi/shared';

interface StudioVideoTranscriptPanelProps {
  onUpdated?: () => void;
}

interface CatalogVideoItem {
  key: string;
  slug: string;
  youtubeVideoId: string | null;
  vimeoUrl: string | null;
  title: string;
  pillar: string;
  seriesSlug: string | null;
  spokenLanguage: VideoSpokenLanguage;
  eventDate: string;
  durationSeconds: number | null;
  thumbnailUrl: string | null;
  hasTranscript: boolean;
  transcriptPublishStatus: 'draft_hidden' | 'published';
  transcriptMethod: string | null;
  wordCount: number;
  segmentCount: number;
  publishedAt: string | null;
  updatedAt: string;
  publicHref: string;
}

interface CatalogSummary {
  totalVideos: number;
  publishedCount: number;
  draftReadyCount: number;
  missingTranscriptCount: number;
  vaultEditorialCount: number;
  byLanguage: Record<string, number>;
  byPillar: Record<string, number>;
  bySeries: Record<string, number>;
}

interface RevisionItem {
  revisionId: string;
  createdAt: string;
  note: string | null;
  wordCount: number;
  method: string;
  record: VideoTranscriptRecord;
}

interface LoadedVideoDetail {
  video: {
    key: string;
    slug: string;
    youtubeVideoId: string | null;
    vimeoUrl: string | null;
    title: string;
    description: string | null;
    pillar: string;
    seriesSlug: string | null;
    spokenLanguage: VideoSpokenLanguage;
    durationSeconds: number | null;
    eventDate: string;
    publicHref: string;
  };
  transcript: {
    sourceLang: 'fa' | 'fr' | 'en';
    method: string | null;
    wordCount: number;
    segments: VideoTranscriptSegment[];
    transcriptMarkdown: string;
    updatedAt: string | null;
  };
  publishState: {
    status: 'draft_hidden' | 'published';
    publishedAt: string | null;
    updatedAt: string | null;
    editorNote: string | null;
  };
  revisions: RevisionItem[];
}

const LANG_LABELS: Record<VideoSpokenLanguage, string> = {
  fa: 'فارسی',
  fr: 'فرانسوی',
  en: 'انگلیسی',
  bilingual: 'دوزبانه',
};

const PILLAR_LABELS: Record<string, string> = {
  psychoanalysis: 'روانکاوی',
  art_calligraphy: 'هنر و خط‌نقاشی',
  cultural_strategy: 'پژوهش و جامعه',
  human_rights_dadkhahi: 'حقوق بشر و دادخواهی',
};

function formatClock(sec: number): string {
  const s = Math.max(0, Math.floor(sec || 0));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const r = s % 60;
  if (h > 0) return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}:${String(r).padStart(2, '0')}`;
  return `${String(m).padStart(2, '0')}:${String(r).padStart(2, '0')}`;
}

function segmentsToMarkdownPreview(segments: VideoTranscriptSegment[]): string {
  return segments
    .filter((s) => s.text.trim())
    .map((s) => `**[${formatClock(s.startSec)}]** ${s.text.trim()}`)
    .join('\n\n');
}

export function StudioVideoTranscriptPanel({ onUpdated }: StudioVideoTranscriptPanelProps) {
  // Catalog list state
  const [items, setItems] = useState<CatalogVideoItem[]>([]);
  const [summary, setSummary] = useState<CatalogSummary | null>(null);
  const [seriesCatalog, setSeriesCatalog] = useState<Array<{ slug: string; titleFa: string; count: number }>>([]);
  const [langFilter, setLangFilter] = useState<string>('all');
  const [statusFilter, setStatusFilter] = useState<string>('all');
  const [seriesFilter, setSeriesFilter] = useState<string>('all');
  const [pillarFilter, setPillarFilter] = useState<string>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [totalFiltered, setTotalFiltered] = useState(0);
  const [loadingList, setLoadingList] = useState(false);

  // Active editor state
  const [activeDetail, setActiveDetail] = useState<LoadedVideoDetail | null>(null);
  const [loadingDetail, setLoadingDetail] = useState(false);
  const [editorMode, setEditorMode] = useState<'segments' | 'continuous'>('segments');
  const [segments, setSegments] = useState<VideoTranscriptSegment[]>([]);
  const [markdownText, setMarkdownText] = useState('');
  const [spokenLanguage, setSpokenLanguage] = useState<VideoSpokenLanguage>('fa');
  const [seriesSlug, setSeriesSlug] = useState<string>('');
  const [applyNormFa, setApplyNormFa] = useState(true);
  const [dirty, setDirty] = useState(false);
  const [saving, setSaving] = useState(false);
  const [undoStack, setUndoStack] = useState<Array<{ segments: VideoTranscriptSegment[]; markdown: string }>>([]);

  // Player sync & ergonomics
  const iframeRef = useRef<HTMLIFrameElement | null>(null);
  const [isPlaying, setIsPlaying] = useState(false);
  const [playbackRate, setPlaybackRate] = useState(1);
  const [autoPauseOnType, setAutoPauseOnType] = useState(true);
  const [activeSegIdx, setActiveSegIdx] = useState<number>(0);
  const lastEstimatedSecRef = useRef<number>(0);

  // Find & Replace
  const [showFindReplace, setShowFindReplace] = useState(false);
  const [findTerm, setFindTerm] = useState('');
  const [replaceTerm, setReplaceTerm] = useState('');

  // History & Audio/SRT Uploader drawers
  const [showRevisions, setShowRevisions] = useState(false);
  const [showUploader, setShowUploader] = useState(false);
  const [uploadLang, setUploadLang] = useState<VideoSpokenLanguage>('fa');
  const [uploadingAsr, setUploadingAsr] = useState(false);
  const [localAutosaveAt, setLocalAutosaveAt] = useState<string | null>(null);

  const [toast, setToast] = useState<{ type: 'ok' | 'err'; text: string; href?: string } | null>(null);

  const notify = (type: 'ok' | 'err', text: string, href?: string) => {
    setToast({ type, text, href });
    setTimeout(() => setToast((cur) => (cur?.text === text ? null : cur)), 6500);
  };

  const fetchCatalog = useCallback(async () => {
    setLoadingList(true);
    try {
      const qs = new URLSearchParams({
        lang: langFilter,
        status: statusFilter,
        series: seriesFilter,
        pillar: pillarFilter,
        page: String(page),
        pageSize: '25',
      });
      if (searchQuery.trim()) qs.set('q', searchQuery.trim());
      const res = await fetch(`/api/studio/videos/catalog?${qs.toString()}`, { cache: 'no-store' });
      const data = await res.json();
      if (res.ok && data?.ok) {
        setItems(data.items || []);
        setSummary(data.summary || null);
        setSeriesCatalog(data.seriesCatalog || []);
        setTotalPages(data.totalPages || 1);
        setTotalFiltered(data.totalFiltered || 0);
      }
    } catch {
      notify('err', 'خطا در دریافت فهرست ویدیوها');
    } finally {
      setLoadingList(false);
    }
  }, [langFilter, statusFilter, seriesFilter, pillarFilter, searchQuery, page]);

  useEffect(() => {
    fetchCatalog();
  }, [fetchCatalog]);

  // YouTube IFrame postMessage commands
  const sendYtCommand = useCallback((func: string, args: unknown[] = []) => {
    const win = iframeRef.current?.contentWindow;
    if (!win) return;
    win.postMessage(JSON.stringify({ event: 'command', func, args }), '*');
  }, []);

  const seekPlayerTo = useCallback(
    (sec: number, autoPlay = true) => {
      const cleanSec = Math.max(0, Math.floor(sec));
      lastEstimatedSecRef.current = cleanSec;
      sendYtCommand('seekTo', [cleanSec, true]);
      if (autoPlay) {
        sendYtCommand('playVideo');
        setIsPlaying(true);
      }
    },
    [sendYtCommand]
  );

  const togglePlay = useCallback(() => {
    if (isPlaying) {
      sendYtCommand('pauseVideo');
      setIsPlaying(false);
    } else {
      sendYtCommand('playVideo');
      setIsPlaying(true);
    }
  }, [isPlaying, sendYtCommand]);

  const changeRate = useCallback(
    (rate: number) => {
      setPlaybackRate(rate);
      sendYtCommand('setPlaybackRate', [rate]);
    },
    [sendYtCommand]
  );

  const openVideoEditor = async (slug: string) => {
    setLoadingDetail(true);
    try {
      const res = await fetch(`/api/studio/videos/transcript?slug=${encodeURIComponent(slug)}`, {
        cache: 'no-store',
      });
      const data: LoadedVideoDetail & { ok?: boolean; error?: string } = await res.json();
      if (!res.ok || !data?.ok) {
        notify('err', data?.error || 'خطا در بارگذاری جزئیات ویدیو');
        return;
      }

      // Check local crash-recovery draft in localStorage
      const storageKey = `makaremi_vtr_draft_${data.video.key}`;
      let loadedSegments = data.transcript.segments || [];
      let loadedMarkdown = data.transcript.transcriptMarkdown || '';
      try {
        const savedRaw = localStorage.getItem(storageKey);
        if (savedRaw) {
          const saved = JSON.parse(savedRaw) as {
            savedAt: string;
            segments: VideoTranscriptSegment[];
            markdown: string;
          };
          if (saved.savedAt && (!data.transcript.updatedAt || saved.savedAt > data.transcript.updatedAt)) {
            loadedSegments = saved.segments || loadedSegments;
            loadedMarkdown = saved.markdown || loadedMarkdown;
            setLocalAutosaveAt(saved.savedAt);
          }
        }
      } catch {
        // ignore storage errors
      }

      setActiveDetail(data);
      setSegments(loadedSegments);
      setMarkdownText(loadedMarkdown || segmentsToMarkdownPreview(loadedSegments));
      setEditorMode(loadedSegments.length > 0 ? 'segments' : 'continuous');
      setSpokenLanguage(data.video.spokenLanguage);
      setSeriesSlug(data.video.seriesSlug || '');
      setUploadLang(data.video.spokenLanguage);
      setUndoStack([]);
      setDirty(false);
      setIsPlaying(false);
      setActiveSegIdx(0);
      setShowRevisions(false);
      setShowUploader(loadedSegments.length === 0 && !loadedMarkdown.trim());
    } finally {
      setLoadingDetail(false);
    }
  };

  // Auto-save edits every 2.5 seconds into localStorage so zero work is ever lost
  useEffect(() => {
    if (!activeDetail || !dirty) return;
    const timer = setTimeout(() => {
      try {
        const now = new Date().toISOString();
        localStorage.setItem(
          `makaremi_vtr_draft_${activeDetail.video.key}`,
          JSON.stringify({ savedAt: now, segments, markdown: markdownText })
        );
        setLocalAutosaveAt(now);
      } catch {
        // ignore quota errors
      }
    }, 2500);
    return () => clearTimeout(timer);
  }, [activeDetail, dirty, segments, markdownText]);

  const pushUndo = useCallback(() => {
    setUndoStack((prev) => [
      ...prev.slice(-14),
      { segments: segments.map((s) => ({ ...s })), markdown: markdownText },
    ]);
  }, [segments, markdownText]);

  const handleUndo = () => {
    if (undoStack.length === 0) return;
    const last = undoStack[undoStack.length - 1];
    setUndoStack((prev) => prev.slice(0, -1));
    setSegments(last.segments);
    setMarkdownText(last.markdown);
    setDirty(true);
  };

  const handleSegmentChange = (idx: number, nextText: string) => {
    if (autoPauseOnType && isPlaying) {
      sendYtCommand('pauseVideo');
      setIsPlaying(false);
    }
    setActiveSegIdx(idx);
    setSegments((prev) => prev.map((s, i) => (i === idx ? { ...s, text: nextText } : s)));
    setDirty(true);
  };

  const handleMergeWithNext = (idx: number) => {
    if (idx < 0 || idx >= segments.length - 1) return;
    pushUndo();
    const cur = segments[idx];
    const nxt = segments[idx + 1];
    const merged: VideoTranscriptSegment = {
      startSec: cur.startSec,
      endSec: Math.max(cur.endSec, nxt.endSec),
      text: `${cur.text.trim()} ${nxt.text.trim()}`.trim(),
    };
    const next = [...segments];
    next.splice(idx, 2, merged);
    setSegments(next);
    setDirty(true);
  };

  const handleSplitSegment = (idx: number) => {
    const seg = segments[idx];
    if (!seg) return;
    const words = seg.text.trim().split(/\s+/);
    if (words.length < 4) return;
    pushUndo();
    const midWord = Math.floor(words.length / 2);
    const midSec = Number(((seg.startSec + seg.endSec) / 2).toFixed(2));
    const left: VideoTranscriptSegment = {
      startSec: seg.startSec,
      endSec: midSec,
      text: words.slice(0, midWord).join(' '),
    };
    const right: VideoTranscriptSegment = {
      startSec: midSec,
      endSec: Math.max(midSec + 1, seg.endSec),
      text: words.slice(midWord).join(' '),
    };
    const next = [...segments];
    next.splice(idx, 1, left, right);
    setSegments(next);
    setDirty(true);
  };

  const handleDeleteSegment = (idx: number) => {
    pushUndo();
    setSegments((prev) => prev.filter((_, i) => i !== idx));
    setDirty(true);
  };

  const handleAddSegmentAfter = (idx: number) => {
    pushUndo();
    const ref = segments[idx];
    const startSec = ref ? ref.endSec : 0;
    const next = [...segments];
    next.splice(idx + 1, 0, { startSec, endSec: startSec + 10, text: '' });
    setSegments(next);
    setActiveSegIdx(idx + 1);
    setDirty(true);
  };

  const findMatchCount = useMemo(() => {
    const needle = findTerm.trim();
    if (!needle) return 0;
    const source =
      editorMode === 'segments'
        ? segments.map((s) => s.text).join('\n')
        : markdownText;
    return source.split(needle).length - 1;
  }, [findTerm, editorMode, segments, markdownText]);

  const handleReplaceAll = () => {
    const needle = findTerm;
    if (!needle) return;
    pushUndo();
    if (editorMode === 'segments') {
      setSegments((prev) => prev.map((s) => ({ ...s, text: s.text.split(needle).join(replaceTerm) })));
    } else {
      setMarkdownText((prev) => prev.split(needle).join(replaceTerm));
    }
    setDirty(true);
    notify('ok', `تمام ${findMatchCount.toLocaleString('fa-IR')} مورد «${needle}» جایگزین شد.`);
  };

  const handleSaveOrPublish = useCallback(
    async (action: 'save_draft' | 'publish' | 'unpublish') => {
      if (!activeDetail) return;
      setSaving(true);
      try {
        const bodyPayload: Record<string, unknown> = {
          slug: activeDetail.video.slug,
          youtubeVideoId: activeDetail.video.youtubeVideoId,
          action,
          spokenLanguage,
          seriesSlug: seriesSlug || null,
          applyPersianNormalization: applyNormFa && spokenLanguage === 'fa',
        };

        if (action !== 'unpublish') {
          if (editorMode === 'segments' && segments.length > 0) {
            bodyPayload.segments = segments;
          } else {
            bodyPayload.transcriptMarkdown = markdownText;
          }
        }

        const res = await fetch('/api/studio/videos/transcript', {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(bodyPayload),
        });
        const data = await res.json();
        if (!res.ok || !data?.ok) {
          notify('err', data?.error || 'ذخیره یا انتشار با خطا مواجه شد.');
          return;
        }

        try {
          localStorage.removeItem(`makaremi_vtr_draft_${activeDetail.video.key}`);
        } catch {
          // ignore
        }
        setDirty(false);
        setLocalAutosaveAt(null);

        if (action === 'publish') {
          notify(
            'ok',
            'متن زیرنویس با موفقیت ذخیره و در فرانتند سایت منتشر شد! از این لحظه بازدیدکنندگان متن هماهنگ را در کنار ویدیو می‌بینند.',
            activeDetail.video.publicHref
          );
        } else if (action === 'unpublish') {
          notify('ok', 'متن این ویدیو مجدداً از فرانتند سایت مخفی شد و به حالت پیش‌نویس بازگشت.');
        } else {
          notify('ok', 'پیش‌نویس ویرایش‌شده ذخیره شد (همچنان در فرانتند سایت مخفی است تا زمانی که دکمهٔ انتشار را بزنید).');
        }

        await openVideoEditor(activeDetail.video.slug);
        await fetchCatalog();
        onUpdated?.();
      } finally {
        setSaving(false);
      }
    },
    [activeDetail, spokenLanguage, seriesSlug, applyNormFa, editorMode, segments, markdownText, fetchCatalog, onUpdated]
  );

  // Global keyboard shortcuts inside active editor (`Ctrl+Space`, `Ctrl+ArrowLeft/Right`, `Ctrl+S`)
  useEffect(() => {
    if (!activeDetail) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.ctrlKey && e.code === 'Space') {
        e.preventDefault();
        togglePlay();
      } else if (e.ctrlKey && e.key.toLowerCase() === 's') {
        e.preventDefault();
        handleSaveOrPublish('save_draft');
      } else if (e.ctrlKey && e.key === 'ArrowRight') {
        e.preventDefault();
        seekPlayerTo(Math.max(0, lastEstimatedSecRef.current - 5), true);
      } else if (e.ctrlKey && e.key === 'ArrowLeft') {
        e.preventDefault();
        seekPlayerTo(lastEstimatedSecRef.current + 5, true);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [activeDetail, togglePlay, handleSaveOrPublish, seekPlayerTo]);

  const handleUploadAudioOrSubtitle = async (file: File) => {
    setUploadingAsr(true);
    try {
      const fd = new FormData();
      fd.append('file', file);
      fd.append('language', uploadLang);
      const res = await fetch('/api/studio/videos/transcribe-upload', {
        method: 'POST',
        body: fd,
      });
      const data = await res.json();
      if (!res.ok || !data?.ok) {
        notify('err', data?.error || 'آوانویسی فایل با خطا مواجه شد.');
        return;
      }
      const nextSegs: VideoTranscriptSegment[] = data.segments || [];
      if (nextSegs.length > 0) {
        pushUndo();
        setSegments(nextSegs);
        setMarkdownText(segmentsToMarkdownPreview(nextSegs));
        setEditorMode('segments');
        setDirty(true);
        setShowUploader(false);
        notify(
          'ok',
          `${nextSegs.length.toLocaleString('fa-IR')} بند زمان‌دار با موفقیت استخراج و وارد ویرایشگر شد! اکنون می‌توانید بازنگری و منتشر کنید.`
        );
      }
    } catch {
      notify('err', 'خطا در ارسال فایل به موتور آوانویسی');
    } finally {
      setUploadingAsr(false);
    }
  };

  const editorDir: 'rtl' | 'ltr' = spokenLanguage === 'fr' || spokenLanguage === 'en' ? 'ltr' : 'rtl';
  const isPublished = activeDetail?.publishState.status === 'published';

  return (
    <div className="space-y-6 pb-20">
      {/* Feedback Toast */}
      {toast && (
        <div
          role="status"
          className={`fixed bottom-5 left-5 z-50 max-w-lg px-4 py-3 rounded-xl border shadow-xl text-xs font-bold flex items-center gap-3 ${
            toast.type === 'ok'
              ? 'bg-emerald-950/95 border-emerald-500 text-emerald-100'
              : 'bg-red-950/95 border-red-500 text-red-100'
          }`}
        >
          <span className="flex-1 leading-relaxed">{toast.text}</span>
          {toast.href && (
            <Link
              href={toast.href}
              target="_blank"
              className="shrink-0 inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-emerald-500 text-white hover:bg-emerald-400"
            >
              <ExternalLink size={12} />
              <span>مشاهده در سایت</span>
            </Link>
          )}
          <button type="button" onClick={() => setToast(null)} className="opacity-75 hover:opacity-100">
            <X size={14} />
          </button>
        </div>
      )}

      {/* ==================== VIEW B: SYNCHRONIZED EDITORIAL WORKBENCH ==================== */}
      {activeDetail ? (
        <div className="space-y-5">
          {/* Workbench Top Bar */}
          <div className="rounded-2xl bg-[var(--surface-card)] border border-[var(--border-medium)] p-4 flex flex-wrap items-center justify-between gap-3 shadow-[var(--shadow-sm)]">
            <div className="flex items-center gap-3 min-w-0">
              <button
                type="button"
                onClick={() => {
                  if (dirty && !window.confirm('تغییرات ذخیره‌نشده دارید. آیا از خروج مطمئن هستید؟')) return;
                  setActiveDetail(null);
                }}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-[var(--surface-sunken)] border border-[var(--border-subtle)] hover:border-[var(--primary)] text-xs font-extrabold cursor-pointer shrink-0"
              >
                <ArrowRight size={14} />
                <span>بازگشت به فهرست ویدیوها</span>
              </button>
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <span
                    className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-extrabold ${
                      isPublished
                        ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-400 border border-emerald-500/40'
                        : 'bg-amber-500/15 text-amber-800 dark:text-amber-300 border border-amber-500/40'
                    }`}
                  >
                    {isPublished ? <Eye size={12} /> : <EyeOff size={12} />}
                    <span>{isPublished ? 'منتشرشده در فرانتند سایت' : 'مخفی در فرانتند (پیش‌نویس)'}</span>
                  </span>
                  {localAutosaveAt && (
                    <span className="text-[11px] text-[var(--foreground-muted)]">
                      ذخیره خودکار محلی فعال است ✓
                    </span>
                  )}
                </div>
                <h2 className="text-sm sm:text-base font-black text-[var(--foreground)] truncate mt-0.5">
                  {activeDetail.video.title}
                </h2>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <Link
                href={activeDetail.video.publicHref}
                target="_blank"
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-[var(--surface-sunken)] border border-[var(--border-subtle)] text-xs font-bold hover:border-[var(--primary)]"
              >
                <ExternalLink size={13} />
                <span>مشاهده صفحه ویدیو</span>
              </Link>
              <button
                type="button"
                onClick={() => setShowRevisions((v) => !v)}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-[var(--surface-sunken)] border border-[var(--border-subtle)] text-xs font-bold cursor-pointer"
              >
                <History size={13} />
                <span>تاریخچه نسخه‌ها ({activeDetail.revisions.length})</span>
              </button>
              <button
                type="button"
                onClick={() => setShowUploader((v) => !v)}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-amber-500/15 border border-amber-500/40 text-amber-900 dark:text-amber-200 text-xs font-bold cursor-pointer"
              >
                <Upload size={13} />
                <span>آپلود صوت / زیرنویس</span>
              </button>
            </div>
          </div>

          {/* Optional Phase 1 Drawer: Local Audio / SRT-VTT Uploader (Zero YouTube Login!) */}
          {showUploader && (
            <div className="rounded-2xl bg-amber-500/10 border border-amber-500/35 p-4 space-y-3">
              <div className="flex items-center justify-between">
                <h3 className="text-xs font-black text-amber-900 dark:text-amber-200 flex items-center gap-1.5">
                  <FileAudio size={15} />
                  <span>آوانویسی هوشمند فایل صوتی محلی یا وارد کردن زیرنویس (بدون نیاز به ورود به یوتیوب)</span>
                </h3>
                <button type="button" onClick={() => setShowUploader(false)} className="text-xs opacity-70 hover:opacity-100">
                  <X size={14} />
                </button>
              </div>
              <p className="text-[11px] text-[var(--foreground-muted)]">
                می‌توانید فایل زیرنویس (<code>.srt</code> / <code>.vtt</code> / <code>.txt</code> با صفر مصرف توکن) یا فایل صوتی (<code>.mp3</code> / <code>.m4a</code> / <code>.wav</code> تا ۱۸ مگابایت) را به زبان اصلی سخنرانی بارگذاری کنید تا با برچسب زمانی دقیق در ویرایشگر قرار گیرد.
              </p>
              <div className="flex flex-wrap items-center gap-3">
                <select
                  value={uploadLang}
                  onChange={(e) => setUploadLang(e.target.value as VideoSpokenLanguage)}
                  className="px-3 py-2 rounded-xl bg-[var(--surface-card)] border border-[var(--border-subtle)] text-xs font-bold"
                >
                  <option value="fa">زبان گفتار: فارسی</option>
                  <option value="fr">زبان گفتار: فرانسوی (Français)</option>
                  <option value="en">زبان گفتار: انگلیسی (English)</option>
                  <option value="bilingual">زبان گفتار: دوزبانه (حفظ هر جمله به زبان خودش)</option>
                </select>
                <label className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-amber-600 hover:bg-amber-700 text-white text-xs font-extrabold cursor-pointer">
                  <Upload size={14} />
                  <span>{uploadingAsr ? 'در حال پردازش و استخراج متن...' : 'انتخاب فایل صوتی یا زیرنویس'}</span>
                  <input
                    type="file"
                    accept=".srt,.vtt,.txt,.mp3,.m4a,.wav,.ogg,.webm,.mp4"
                    disabled={uploadingAsr}
                    className="hidden"
                    onChange={(e) => {
                      const f = e.target.files?.[0];
                      if (f) handleUploadAudioOrSubtitle(f);
                      e.target.value = '';
                    }}
                  />
                </label>
              </div>
            </div>
          )}

          {/* Optional Revisions Drawer */}
          {showRevisions && (
            <div className="rounded-2xl bg-[var(--surface-card)] border border-[var(--border-subtle)] p-4 space-y-2.5">
              <div className="flex items-center justify-between">
                <h3 className="text-xs font-extrabold">نسخه‌های پیشین ذخیره‌شده در پایگاه داده</h3>
                <button type="button" onClick={() => setShowRevisions(false)}>
                  <X size={14} />
                </button>
              </div>
              {activeDetail.revisions.length === 0 ? (
                <p className="text-xs text-[var(--foreground-muted)]">هنوز نسخهٔ قبلی برای این ویدیو ثبت نشده است.</p>
              ) : (
                <div className="space-y-2 max-h-48 overflow-y-auto">
                  {activeDetail.revisions.map((rev) => (
                    <div
                      key={rev.revisionId}
                      className="p-2.5 rounded-xl bg-[var(--surface-sunken)] border border-[var(--border-subtle)] flex items-center justify-between gap-3 text-xs"
                    >
                      <div>
                        <span className="font-bold">{rev.note || 'نسخه ذخیره‌شده'}</span>
                        <span className="text-[var(--foreground-muted)] ms-2">
                          ({rev.wordCount.toLocaleString('fa-IR')} کلمه • {new Date(rev.createdAt).toLocaleString('fa-IR')})
                        </span>
                      </div>
                      <button
                        type="button"
                        onClick={() => {
                          pushUndo();
                          setSegments(rev.record.segments || []);
                          setMarkdownText(rev.record.transcriptMarkdown || '');
                          setDirty(true);
                          setShowRevisions(false);
                          notify('ok', 'نسخهٔ انتخاب‌شده در ویرایشگر بارگذاری شد (برای ثبت نهایی دکمهٔ ذخیره را بزنید).');
                        }}
                        className="px-3 py-1 rounded-lg bg-[var(--primary)] text-white font-bold cursor-pointer"
                      >
                        بازگردانی
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* Split-Screen Studio: Sticky Video Column + Synchronized Editor Column */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
            {/* RIGHT STICKY COLUMN: Embedded Video Player + Controls + Language/Category Fixer */}
            <div className="lg:col-span-5 lg:sticky lg:top-24 space-y-4">
              <div className="rounded-2xl bg-[var(--surface-card)] border border-[var(--border-subtle)] overflow-hidden shadow-[var(--shadow-sm)]">
                <div className="aspect-video bg-black">
                  {activeDetail.video.youtubeVideoId ? (
                    <iframe
                      ref={iframeRef}
                      src={`https://www.youtube-nocookie.com/embed/${activeDetail.video.youtubeVideoId}?enablejsapi=1&rel=0&modestbranding=1`}
                      title={activeDetail.video.title}
                      allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                      allowFullScreen
                      className="w-full h-full border-0"
                    />
                  ) : activeDetail.video.vimeoUrl ? (
                    <iframe
                      src={activeDetail.video.vimeoUrl}
                      title={activeDetail.video.title}
                      allowFullScreen
                      className="w-full h-full border-0"
                    />
                  ) : (
                    <div className="w-full h-full flex items-center justify-center text-xs text-white/70">
                      پخش‌کنندهٔ مستقیم برای این رکورد ثبت نشده است
                    </div>
                  )}
                </div>

                {/* Ergonomic Transport & Speed Bar */}
                <div className="p-3.5 space-y-3 bg-[var(--surface-sunken)] border-t border-[var(--border-subtle)]">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={togglePlay}
                        title="Ctrl+Space"
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[var(--primary)] text-white text-xs font-extrabold cursor-pointer"
                      >
                        {isPlaying ? <Pause size={14} /> : <Play size={14} />}
                        <span>{isPlaying ? 'توقف' : 'پخش'}</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => seekPlayerTo(Math.max(0, lastEstimatedSecRef.current - 5), true)}
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-[var(--surface-card)] border border-[var(--border-subtle)] text-xs font-bold cursor-pointer"
                      >
                        <RotateCcw size={13} />
                        <span>۵- ث</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => seekPlayerTo(lastEstimatedSecRef.current + 5, true)}
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-[var(--surface-card)] border border-[var(--border-subtle)] text-xs font-bold cursor-pointer"
                      >
                        <RotateCw size={13} />
                        <span>۵+ ث</span>
                      </button>
                    </div>

                    <div className="flex items-center gap-1">
                      {[0.75, 1, 1.25, 1.5].map((r) => (
                        <button
                          key={r}
                          type="button"
                          onClick={() => changeRate(r)}
                          className={`px-2 py-1 rounded-lg text-[11px] font-mono font-bold cursor-pointer ${
                            playbackRate === r
                              ? 'bg-amber-600 text-white'
                              : 'bg-[var(--surface-card)] border border-[var(--border-subtle)]'
                          }`}
                        >
                          {r}×
                        </button>
                      ))}
                    </div>
                  </div>

                  <label className="flex items-center gap-2 text-xs font-bold text-[var(--foreground)] cursor-pointer">
                    <input
                      type="checkbox"
                      checked={autoPauseOnType}
                      onChange={(e) => setAutoPauseOnType(e.target.checked)}
                      className="accent-[var(--primary)]"
                    />
                    <span>توقف خودکار ویدیو هنگام تایپ (برای ویرایش آرام و دقیق)</span>
                  </label>

                  <p className="text-[10px] text-[var(--foreground-muted)] leading-relaxed">
                    میانبرها: <kbd className="px-1.5 py-0.5 rounded bg-[var(--surface-card)] border font-mono" dir="ltr">Ctrl+Space</kbd> پخش/توقف ·{' '}
                    <kbd className="px-1.5 py-0.5 rounded bg-[var(--surface-card)] border font-mono" dir="ltr">Ctrl+S</kbd> ذخیره پیش‌نویس · روی هر زمان{' '}
                    <code>[04:12]</code> کلیک کنید تا ویدیو به همان لحظه برود.
                  </p>
                </div>
              </div>

              {/* Language & Category Quick Correction Box */}
              <div className="rounded-2xl bg-[var(--surface-card)] border border-[var(--border-subtle)] p-4 space-y-3">
                <h3 className="text-xs font-extrabold text-[var(--foreground)] flex items-center gap-1.5">
                  <Languages size={14} className="text-[var(--primary)]" />
                  <span>زبان گفتار و دسته‌بندی این ویدیو</span>
                </h3>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  <label className="space-y-1 text-[11px] font-bold">
                    <span className="text-[var(--foreground-muted)]">زبان اصلی گفتار</span>
                    <select
                      value={spokenLanguage}
                      onChange={(e) => {
                        setSpokenLanguage(e.target.value as VideoSpokenLanguage);
                        setDirty(true);
                      }}
                      className="w-full px-3 py-2 rounded-xl bg-[var(--surface-sunken)] border border-[var(--border-subtle)] text-xs font-bold"
                    >
                      <option value="fa">فارسی</option>
                      <option value="fr">فرانسوی (Français)</option>
                      <option value="en">انگلیسی (English)</option>
                      <option value="bilingual">دوزبانه / چندزبانه</option>
                    </select>
                  </label>
                  <label className="space-y-1 text-[11px] font-bold">
                    <span className="text-[var(--foreground-muted)]">مجموعه / دسته‌بندی</span>
                    <select
                      value={seriesSlug}
                      onChange={(e) => {
                        setSeriesSlug(e.target.value);
                        setDirty(true);
                      }}
                      className="w-full px-3 py-2 rounded-xl bg-[var(--surface-sunken)] border border-[var(--border-subtle)] text-xs font-bold"
                    >
                      <option value="">عمومی / تک‌برنامه</option>
                      {seriesCatalog.map((s) => (
                        <option key={s.slug} value={s.slug}>
                          {s.titleFa}
                        </option>
                      ))}
                    </select>
                  </label>
                </div>
              </div>
            </div>

            {/* LEFT PRIMARY COLUMN: Dual-Mode Professional Transcript Editor */}
            <div className="lg:col-span-7 space-y-4">
              {/* Editor Toolbar */}
              <div className="rounded-2xl bg-[var(--surface-card)] border border-[var(--border-subtle)] p-3.5 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="inline-flex items-center p-1 rounded-xl bg-[var(--surface-sunken)] border border-[var(--border-subtle)] text-xs font-extrabold">
                    <button
                      type="button"
                      onClick={() => setEditorMode('segments')}
                      className={`px-3 py-1.5 rounded-lg cursor-pointer ${
                        editorMode === 'segments'
                          ? 'bg-[var(--primary)] text-white'
                          : 'text-[var(--foreground-muted)]'
                      }`}
                    >
                      جمله‌به‌جمله زمان‌دار ({segments.length.toLocaleString('fa-IR')})
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        if (segments.length > 0 && editorMode === 'segments') {
                          setMarkdownText(segmentsToMarkdownPreview(segments));
                        }
                        setEditorMode('continuous');
                      }}
                      className={`px-3 py-1.5 rounded-lg cursor-pointer ${
                        editorMode === 'continuous'
                          ? 'bg-[var(--primary)] text-white'
                          : 'text-[var(--foreground-muted)]'
                      }`}
                    >
                      متن پیوسته (مانند Word)
                    </button>
                  </div>

                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => setShowFindReplace((v) => !v)}
                      className={`inline-flex items-center gap-1 px-3 py-1.5 rounded-xl border text-xs font-bold cursor-pointer ${
                        showFindReplace
                          ? 'bg-amber-500/15 border-amber-500 text-amber-800 dark:text-amber-200'
                          : 'bg-[var(--surface-sunken)] border-[var(--border-subtle)]'
                      }`}
                    >
                      <Search size={13} />
                      <span>جستجو و جایگزینی</span>
                    </button>
                    <button
                      type="button"
                      disabled={undoStack.length === 0}
                      onClick={handleUndo}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-[var(--surface-sunken)] border border-[var(--border-subtle)] text-xs font-bold disabled:opacity-40 cursor-pointer"
                    >
                      <RotateCcw size={13} />
                      <span>واگردانی</span>
                    </button>
                  </div>
                </div>

                {/* Find & Replace Drawer */}
                {showFindReplace && (
                  <div className="p-3 rounded-xl bg-[var(--surface-sunken)] border border-amber-500/40 flex flex-wrap items-center gap-2">
                    <input
                      type="text"
                      value={findTerm}
                      onChange={(e) => setFindTerm(e.target.value)}
                      placeholder="واژهٔ غلط (مثلاً: لاکان)..."
                      className="flex-1 min-w-[140px] px-3 py-1.5 rounded-lg bg-[var(--surface-card)] border border-[var(--border-subtle)] text-xs"
                    />
                    <input
                      type="text"
                      value={replaceTerm}
                      onChange={(e) => setReplaceTerm(e.target.value)}
                      placeholder="جایگزین صحیح (مثلاً: لکان)..."
                      className="flex-1 min-w-[140px] px-3 py-1.5 rounded-lg bg-[var(--surface-card)] border border-[var(--border-subtle)] text-xs"
                    />
                    <button
                      type="button"
                      disabled={!findTerm || findMatchCount === 0}
                      onClick={handleReplaceAll}
                      className="px-3.5 py-1.5 rounded-lg bg-amber-600 hover:bg-amber-700 text-white text-xs font-extrabold disabled:opacity-40 cursor-pointer"
                    >
                      جایگزینی همه ({findMatchCount.toLocaleString('fa-IR')})
                    </button>
                  </div>
                )}

                {spokenLanguage === 'fa' && (
                  <label className="inline-flex items-center gap-2 text-[11px] font-bold text-[var(--foreground-muted)]">
                    <input
                      type="checkbox"
                      checked={applyNormFa}
                      onChange={(e) => setApplyNormFa(e.target.checked)}
                      className="accent-[var(--primary)]"
                    />
                    <Sparkles size={12} className="text-amber-600" />
                    <span>یکدست‌سازی خودکار حروف فارسی (ی/ک) و نیم‌فاصله هنگام ذخیره</span>
                  </label>
                )}
              </div>

              {/* Editor Canvas */}
              {editorMode === 'segments' ? (
                <div className="space-y-2.5 max-h-[65vh] overflow-y-auto pe-1">
                  {segments.length === 0 ? (
                    <div className="p-8 rounded-2xl bg-[var(--surface-card)] border border-[var(--border-subtle)] text-center space-y-3">
                      <p className="text-sm font-bold text-[var(--foreground)]">
                        هنوز بند زمان‌داری برای این ویدیو ثبت نشده است.
                      </p>
                      <div className="flex flex-wrap items-center justify-center gap-2">
                        <button
                          type="button"
                          onClick={() => handleAddSegmentAfter(-1)}
                          className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[var(--primary)] text-white text-xs font-extrabold cursor-pointer"
                        >
                          <Plus size={14} />
                          <span>ایجاد اولین بند متن</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => setShowUploader(true)}
                          className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-amber-600 text-white text-xs font-extrabold cursor-pointer"
                        >
                          <Upload size={14} />
                          <span>آپلود فایل صوتی یا زیرنویس</span>
                        </button>
                      </div>
                    </div>
                  ) : (
                    segments.map((seg, idx) => {
                      const isActive = idx === activeSegIdx;
                      return (
                        <div
                          key={`${idx}-${seg.startSec}`}
                          className={`p-3 rounded-2xl border transition-colors space-y-2 ${
                            isActive
                              ? 'bg-[var(--surface-card)] border-[var(--primary)] shadow-sm'
                              : 'bg-[var(--surface-card)] border-[var(--border-subtle)]'
                          }`}
                        >
                          <div className="flex items-center justify-between gap-2">
                            <button
                              type="button"
                              onClick={() => {
                                setActiveSegIdx(idx);
                                seekPlayerTo(seg.startSec, true);
                              }}
                              className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-[var(--primary)]/10 hover:bg-[var(--primary)] hover:text-white text-[var(--primary)] text-xs font-mono font-bold transition-colors cursor-pointer"
                            >
                              <Play size={11} />
                              <span dir="ltr">
                                {formatClock(seg.startSec)} – {formatClock(seg.endSec)}
                              </span>
                            </button>

                            <div className="flex items-center gap-1 text-[11px]">
                              <button
                                type="button"
                                onClick={() => handleSplitSegment(idx)}
                                title="شکستن این بند به دو بند"
                                className="p-1.5 rounded-lg bg-[var(--surface-sunken)] hover:border-[var(--primary)] border border-transparent cursor-pointer"
                              >
                                <Scissors size={12} />
                              </button>
                              <button
                                type="button"
                                disabled={idx >= segments.length - 1}
                                onClick={() => handleMergeWithNext(idx)}
                                title="ادغام با بند بعدی"
                                className="p-1.5 rounded-lg bg-[var(--surface-sunken)] hover:border-[var(--primary)] border border-transparent disabled:opacity-30 cursor-pointer"
                              >
                                <Merge size={12} />
                              </button>
                              <button
                                type="button"
                                onClick={() => handleAddSegmentAfter(idx)}
                                title="افزودن بند جدید پس از این بند"
                                className="p-1.5 rounded-lg bg-[var(--surface-sunken)] hover:border-emerald-500 border border-transparent cursor-pointer"
                              >
                                <Plus size={12} />
                              </button>
                              <button
                                type="button"
                                onClick={() => handleDeleteSegment(idx)}
                                title="حذف این بند"
                                className="p-1.5 rounded-lg bg-[var(--surface-sunken)] hover:text-red-600 border border-transparent cursor-pointer"
                              >
                                <Trash2 size={12} />
                              </button>
                            </div>
                          </div>

                          <textarea
                            dir={editorDir}
                            rows={Math.max(2, Math.min(6, Math.ceil((seg.text || '').length / 78)))}
                            value={seg.text}
                            onFocus={() => setActiveSegIdx(idx)}
                            onChange={(e) => handleSegmentChange(idx, e.target.value)}
                            className="w-full px-3 py-2 rounded-xl bg-[var(--surface-sunken)] border border-[var(--border-subtle)] focus:border-[var(--primary)] focus:outline-none text-sm leading-relaxed resize-y"
                          />
                        </div>
                      );
                    })
                  )}
                </div>
              ) : (
                <div className="rounded-2xl bg-[var(--surface-card)] border border-[var(--border-subtle)] p-4 space-y-2">
                  <p className="text-[11px] text-[var(--foreground-muted)]">
                    برچسب‌های زمانی به شکل <code>**[04:12]**</code> در ابتدای بندها حفظ می‌شوند تا همگام‌سازی خودکار ویدیو پس از انتشار کاملاً دقیق بماند.
                  </p>
                  <textarea
                    dir={editorDir}
                    rows={22}
                    value={markdownText}
                    onChange={(e) => {
                      setMarkdownText(e.target.value);
                      setDirty(true);
                    }}
                    placeholder="متن کامل سخنرانی را اینجا ویرایش یا جای‌گذاری کنید..."
                    className="w-full p-4 rounded-xl bg-[var(--surface-sunken)] border border-[var(--border-subtle)] focus:border-[var(--primary)] focus:outline-none text-sm leading-8"
                  />
                </div>
              )}

              {/* Sticky Primary Publish / Save Footer */}
              <div className="sticky bottom-3 z-30 rounded-2xl bg-[var(--surface-card)] border-2 border-[var(--border-medium)] p-4 shadow-xl flex flex-wrap items-center justify-between gap-3">
                <div className="text-xs text-[var(--foreground-muted)]">
                  {dirty ? (
                    <span className="text-amber-700 dark:text-amber-300 font-extrabold">
                      تغییرات ذخیره‌نشده دارید
                    </span>
                  ) : (
                    <span>همهٔ تغییرات ذخیره شده است</span>
                  )}
                </div>

                <div className="flex flex-wrap items-center gap-2.5">
                  <button
                    type="button"
                    disabled={saving}
                    onClick={() => handleSaveOrPublish('save_draft')}
                    className="min-h-[42px] inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[var(--surface-sunken)] hover:border-[var(--primary)] border border-[var(--border-medium)] text-xs font-extrabold cursor-pointer disabled:opacity-50"
                  >
                    <Save size={15} />
                    <span>ذخیرهٔ پیش‌نویس (مخفی)</span>
                  </button>

                  {isPublished && (
                    <button
                      type="button"
                      disabled={saving}
                      onClick={() => handleSaveOrPublish('unpublish')}
                      className="min-h-[42px] inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-amber-500/15 hover:bg-amber-500/25 border border-amber-500/40 text-amber-900 dark:text-amber-200 text-xs font-extrabold cursor-pointer disabled:opacity-50"
                    >
                      <EyeOff size={15} />
                      <span>مخفی‌سازی از سایت</span>
                    </button>
                  )}

                  <button
                    type="button"
                    disabled={saving}
                    onClick={() => handleSaveOrPublish('publish')}
                    className="min-h-[44px] inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-black shadow-md cursor-pointer disabled:opacity-50"
                  >
                    <CheckCircle2 size={16} />
                    <span>
                      {saving
                        ? 'در حال انتشار...'
                        : isPublished
                          ? 'ذخیره و به‌روزرسانی در سایت ✓'
                          : 'ذخیره و انتشار زیرنویس در سایت ✓'}
                    </span>
                  </button>
                </div>
              </div>
            </div>
          </div>
        </div>
      ) : (
        /* ==================== VIEW A: ALL 570 VIDEOS CATALOG NAVIGATOR ==================== */
        <div className="space-y-5">
          {/* Top Publish-Gate Status Banner */}
          <section className="rounded-2xl bg-[var(--surface-card)] border border-[var(--border-medium)] p-5 sm:p-6 space-y-4 shadow-[var(--shadow-sm)]">
            <div className="flex flex-wrap items-start justify-between gap-4">
              <div className="space-y-1.5 max-w-3xl">
                <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-emerald-500/10 border border-emerald-500/35 text-xs font-extrabold text-emerald-700 dark:text-emerald-400">
                  <Video size={14} />
                  <span>استودیوی بازنگری، ویرایش همگام و انتشار متون ویدیوها</span>
                </div>
                <h2 className="text-lg sm:text-xl font-black text-[var(--foreground)]">
                  تمامی {summary?.totalVideos.toLocaleString('fa-IR') ?? '۵۷۰'} ویدیو در دسته‌بندی و زبان‌های اصلاح‌شده
                </h2>
                <p className="text-xs text-[var(--foreground-muted)] leading-relaxed">
                  به‌منظور حفظ دقت علمی، <strong className="text-[var(--foreground)]">متن تمامی ویدیوها به‌طور موقت در فرانتند عمومی سایت مخفی است</strong> و صرفاً خود ویدیوها نمایش داده می‌شوند. هر ویدیویی را که اینجا بازنگری، ویرایش و با زدن دکمهٔ سبز <strong className="text-emerald-700 dark:text-emerald-400">«انتشار زیرنویس در سایت»</strong> تأیید بفرمایید، بلافاصله در کنار ویدیو روی سایت ظاهر می‌شود.
                </p>
              </div>
              <button
                type="button"
                onClick={fetchCatalog}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[var(--surface-sunken)] border border-[var(--border-subtle)] text-xs font-bold cursor-pointer"
              >
                <RefreshCw size={13} className={loadingList ? 'animate-spin' : ''} />
                <span>به‌روزرسانی</span>
              </button>
            </div>

            {summary && (
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                <div className="p-3.5 rounded-xl bg-emerald-500/10 border border-emerald-500/30">
                  <div className="text-xl font-black text-emerald-700 dark:text-emerald-400 tabular-nums">
                    {summary.publishedCount.toLocaleString('fa-IR')}
                  </div>
                  <div className="text-[11px] font-bold text-[var(--foreground-muted)]">
                    منتشرشده در فرانتند سایت ✓
                  </div>
                </div>
                <div className="p-3.5 rounded-xl bg-amber-500/10 border border-amber-500/30">
                  <div className="text-xl font-black text-amber-800 dark:text-amber-300 tabular-nums">
                    {summary.draftReadyCount.toLocaleString('fa-IR')}
                  </div>
                  <div className="text-[11px] font-bold text-[var(--foreground-muted)]">
                    آمادهٔ بازنگری (فعلاً مخفی در سایت)
                  </div>
                </div>
                <div className="p-3.5 rounded-xl bg-[var(--surface-sunken)] border border-[var(--border-subtle)]">
                  <div className="text-xl font-black text-[var(--foreground)] tabular-nums">
                    {summary.missingTranscriptCount.toLocaleString('fa-IR')}
                  </div>
                  <div className="text-[11px] font-bold text-[var(--foreground-muted)]">
                    بدون متن (قابل آپلود صوت/زیرنویس)
                  </div>
                </div>
                <div className="p-3.5 rounded-xl bg-[var(--surface-sunken)] border border-[var(--border-subtle)]">
                  <div className="text-xl font-black text-[var(--primary)] tabular-nums">
                    {summary.totalVideos.toLocaleString('fa-IR')}
                  </div>
                  <div className="text-[11px] font-bold text-[var(--foreground-muted)]">
                    کل آرشیو ویدیوهای سایت
                  </div>
                </div>
              </div>
            )}
          </section>

          {/* Filters */}
          <section className="rounded-2xl bg-[var(--surface-card)] border border-[var(--border-subtle)] p-4 space-y-3">
            {/* Status Filter Chips */}
            <div className="flex flex-wrap items-center gap-2">
              {(
                [
                  { id: 'all', label: `همه ویدیوها (${summary?.totalVideos ?? 0})` },
                  { id: 'draft_ready', label: `مخفی و آماده بازنگری (${summary?.draftReadyCount ?? 0})` },
                  { id: 'published', label: `منتشرشده در سایت (${summary?.publishedCount ?? 0})` },
                  { id: 'missing', label: `بدون متن (${summary?.missingTranscriptCount ?? 0})` },
                  { id: 'vault_editorial', label: `متن آرشیوی انسانی (${summary?.vaultEditorialCount ?? 0})` },
                ] as const
              ).map((st) => (
                <button
                  key={st.id}
                  type="button"
                  onClick={() => {
                    setStatusFilter(st.id);
                    setPage(1);
                  }}
                  className={`px-3 py-1.5 rounded-xl text-xs font-bold border cursor-pointer ${
                    statusFilter === st.id
                      ? 'bg-[var(--primary)] text-white border-[var(--primary)]'
                      : 'bg-[var(--surface-sunken)] text-[var(--foreground)] border-[var(--border-subtle)]'
                  }`}
                >
                  {st.label}
                </button>
              ))}
            </div>

            {/* Corrected Spoken Language Chips */}
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-[11px] font-extrabold text-[var(--foreground-muted)]">زبان گفتار:</span>
              {(
                [
                  { id: 'all', label: 'همه زبان‌ها' },
                  { id: 'fa', label: `فارسی (${summary?.byLanguage?.fa ?? 0})` },
                  { id: 'fr', label: `فرانسوی (${summary?.byLanguage?.fr ?? 0})` },
                  { id: 'en', label: `انگلیسی (${summary?.byLanguage?.en ?? 0})` },
                  { id: 'bilingual', label: `دوزبانه (${summary?.byLanguage?.bilingual ?? 0})` },
                ] as const
              ).map((lg) => (
                <button
                  key={lg.id}
                  type="button"
                  onClick={() => {
                    setLangFilter(lg.id);
                    setPage(1);
                  }}
                  className={`px-3 py-1 rounded-lg text-xs font-bold border cursor-pointer ${
                    langFilter === lg.id
                      ? 'bg-amber-600 text-white border-amber-600'
                      : 'bg-[var(--surface-sunken)] text-[var(--foreground-muted)] border-[var(--border-subtle)]'
                  }`}
                >
                  {lg.label}
                </button>
              ))}
            </div>

            {/* Search + Category / Series / Pillar Selects */}
            <div className="flex flex-wrap items-center gap-2.5">
              <div className="relative flex-1 min-w-[220px]">
                <Search size={14} className="absolute start-3 top-1/2 -translate-y-1/2 text-[var(--foreground-muted)]" />
                <input
                  type="search"
                  value={searchQuery}
                  onChange={(e) => {
                    setSearchQuery(e.target.value);
                    setPage(1);
                  }}
                  placeholder="جستجو در عنوان، اسلاگ یا شناسهٔ یوتیوب ویدیو..."
                  className="w-full ps-9 pe-3 py-2 rounded-xl bg-[var(--surface-sunken)] border border-[var(--border-subtle)] text-xs"
                />
              </div>

              <select
                value={seriesFilter}
                onChange={(e) => {
                  setSeriesFilter(e.target.value);
                  setPage(1);
                }}
                className="px-3 py-2 rounded-xl bg-[var(--surface-sunken)] border border-[var(--border-subtle)] text-xs max-w-[240px]"
              >
                <option value="all">همه مجموعه‌ها و دسته‌بندی‌ها</option>
                {seriesCatalog.map((s) => (
                  <option key={s.slug} value={s.slug}>
                    {s.titleFa} ({s.count})
                  </option>
                ))}
                <option value="general">سایر سخنرانی‌ها و تک‌برنامه‌ها</option>
              </select>

              <select
                value={pillarFilter}
                onChange={(e) => {
                  setPillarFilter(e.target.value);
                  setPage(1);
                }}
                className="px-3 py-2 rounded-xl bg-[var(--surface-sunken)] border border-[var(--border-subtle)] text-xs"
              >
                <option value="all">همه حوزه‌ها</option>
                {Object.entries(PILLAR_LABELS).map(([k, lbl]) => (
                  <option key={k} value={k}>
                    {lbl}
                  </option>
                ))}
              </select>
            </div>

            <div className="text-[11px] text-[var(--foreground-muted)] font-semibold">
              نمایش {items.length.toLocaleString('fa-IR')} از {totalFiltered.toLocaleString('fa-IR')} ویدیو (صفحه{' '}
              {page.toLocaleString('fa-IR')} از {totalPages.toLocaleString('fa-IR')})
            </div>
          </section>

          {/* Videos List */}
          {loadingDetail && (
            <div className="p-6 rounded-2xl bg-[var(--surface-card)] border border-[var(--primary)] text-center text-xs font-extrabold text-[var(--primary)]">
              در حال باز کردن استودیوی ویرایش همگام ویدیو...
            </div>
          )}

          <div className="space-y-2.5">
            {items.map((item) => {
              const pub = item.transcriptPublishStatus === 'published' && item.hasTranscript;
              return (
                <article
                  key={item.slug}
                  className="p-3.5 rounded-2xl bg-[var(--surface-card)] border border-[var(--border-subtle)] hover:border-[var(--primary)] transition-colors flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    {item.thumbnailUrl ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img
                        src={item.thumbnailUrl}
                        alt={item.title}
                        loading="lazy"
                        className="w-24 h-14 rounded-xl object-cover shrink-0 bg-black/20"
                      />
                    ) : (
                      <div className="w-24 h-14 rounded-xl bg-[var(--surface-sunken)] flex items-center justify-center shrink-0">
                        <Video size={20} className="text-[var(--foreground-muted)]" />
                      </div>
                    )}

                    <div className="min-w-0 space-y-1">
                      <div className="flex flex-wrap items-center gap-1.5 text-[10px] font-extrabold">
                        <span className="px-2 py-0.5 rounded-full bg-[var(--surface-sunken)] border border-[var(--border-subtle)] text-[var(--foreground)]">
                          {LANG_LABELS[item.spokenLanguage]}
                        </span>
                        <span className="px-2 py-0.5 rounded-full bg-[var(--surface-sunken)] text-[var(--foreground-muted)]">
                          {PILLAR_LABELS[item.pillar] || item.pillar}
                        </span>
                        {pub ? (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-emerald-500/15 text-emerald-700 dark:text-emerald-400">
                            <Eye size={10} />
                            منتشرشده در سایت ✓
                          </span>
                        ) : item.hasTranscript ? (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-amber-500/15 text-amber-800 dark:text-amber-300">
                            <EyeOff size={10} />
                            مخفی در سایت ({item.wordCount.toLocaleString('fa-IR')} کلمه آماده بازنگری)
                          </span>
                        ) : (
                          <span className="px-2 py-0.5 rounded-full bg-slate-500/15 text-[var(--foreground-muted)]">
                            بدون متن
                          </span>
                        )}
                      </div>

                      <h3 className="text-xs sm:text-sm font-extrabold text-[var(--foreground)] truncate">
                        {item.title}
                      </h3>

                      <div className="flex flex-wrap items-center gap-3 text-[10px] text-[var(--foreground-muted)]">
                        {item.durationSeconds ? (
                          <span className="inline-flex items-center gap-1 font-mono" dir="ltr">
                            <Clock size={10} />
                            {formatClock(item.durationSeconds)}
                          </span>
                        ) : null}
                        {item.segmentCount > 0 && (
                          <span className="inline-flex items-center gap-1">
                            <FileText size={10} />
                            {item.segmentCount.toLocaleString('fa-IR')} بند زمان‌دار
                          </span>
                        )}
                        <span className="font-mono" dir="ltr">
                          {item.youtubeVideoId || item.slug}
                        </span>
                      </div>
                    </div>
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() => openVideoEditor(item.slug)}
                      className="min-h-[38px] inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[var(--primary)] hover:bg-[var(--primary-hover)] text-white text-xs font-extrabold cursor-pointer"
                    >
                      <FileText size={14} />
                      <span>{item.hasTranscript ? 'ویرایش و انتشار متن' : 'افزودن / آوانویسی متن'}</span>
                    </button>
                  </div>
                </article>
              );
            })}
          </div>

          {/* Pagination */}
          {totalPages > 1 && (
            <div className="flex items-center justify-center gap-2 pt-3">
              <button
                type="button"
                disabled={page <= 1}
                onClick={() => setPage((p) => Math.max(1, p - 1))}
                className="px-4 py-2 rounded-xl bg-[var(--surface-card)] border border-[var(--border-subtle)] text-xs font-bold disabled:opacity-40 cursor-pointer"
              >
                صفحهٔ قبل
              </button>
              <span className="text-xs font-mono font-bold px-3">
                {page.toLocaleString('fa-IR')} / {totalPages.toLocaleString('fa-IR')}
              </span>
              <button
                type="button"
                disabled={page >= totalPages}
                onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                className="px-4 py-2 rounded-xl bg-[var(--surface-card)] border border-[var(--border-subtle)] text-xs font-bold disabled:opacity-40 cursor-pointer"
              >
                صفحهٔ بعد
              </button>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
