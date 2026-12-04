'use client';

import React, { useRef, useState } from 'react';
import {
  BookMarked,
  CalendarClock,
  Check,
  Copy,
  FileUp,
  History,
  Loader2,
  RotateCcw,
  Search,
  Share2,
} from 'lucide-react';
import type {
  StudioWorkDraft,
  StudioWorkRevisionRecord,
  TranslationWorkDetail,
  TranslationWorkSummary,
} from '@makaremi/shared';
import { CURATED_THEMATIC_DOSSIERS } from '@/lib/articles/dossiers';
import { uploadBlobChunkedToStudio } from '@/lib/studio/media-gatekeeper';
import type { StudioOmnichannelBundleResult } from '@/lib/agents/omnichannel-publisher';

interface StudioArticlePowerPanelProps {
  draft: StudioWorkDraft;
  onPatchDraft: (updater: (prev: StudioWorkDraft) => StudioWorkDraft) => void;
  lastOmnichannelBundle?: StudioOmnichannelBundleResult | null;
}

export function StudioArticlePowerPanel({
  draft,
  onPatchDraft,
  lastOmnichannelBundle,
}: StudioArticlePowerPanelProps) {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [importing, setImporting] = useState(false);
  const [importMsg, setImportMsg] = useState<{ ok: boolean; text: string } | null>(null);

  // Archive editor & revision history state
  const [archiveOpen, setArchiveOpen] = useState(false);
  const [archiveQuery, setArchiveQuery] = useState('');
  const [archiveResults, setArchiveResults] = useState<TranslationWorkSummary[]>([]);
  const [searchingArchive, setSearchingArchive] = useState(false);
  const [revisions, setRevisions] = useState<StudioWorkRevisionRecord[]>([]);
  const [loadingRevisions, setLoadingRevisions] = useState(false);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  const handleImportFile = async (file: File) => {
    setImporting(true);
    setImportMsg(null);
    try {
      let bodyPayload: Record<string, unknown>;

      if (file.size > 2.4 * 1024 * 1024) {
        // Large .docx / .pdf / audio (>2.4 MB) -> use Phase 1 chunked uploader first
        const slot = file.type.startsWith('audio/') ? 'audio_intro' : 'document_pdf';
        const uploaded = await uploadBlobChunkedToStudio({
          blob: file,
          slot,
          fileName: file.name,
          mimeType: file.type || 'application/octet-stream',
          originalSizeBytes: file.size,
        });
        if (!uploaded.ok || !uploaded.asset.assetId) {
          setImportMsg({
            ok: false,
            text: !uploaded.ok ? uploaded.error : 'آپلود فایل سنگین با خطا روبه‌رو شد.',
          });
          return;
        }
        bodyPayload = {
          assetId: uploaded.asset.assetId,
          fileName: file.name,
          mimeType: file.type,
        };
      } else {
        const buf = await file.arrayBuffer();
        const bytes = new Uint8Array(buf);
        let bin = '';
        const step = 0x8000;
        for (let i = 0; i < bytes.length; i += step) {
          bin += String.fromCharCode(...bytes.subarray(i, i + step));
        }
        bodyPayload = {
          fileBase64: btoa(bin),
          fileName: file.name,
          mimeType: file.type,
        };
      }

      const res = await fetch('/api/studio/articles/import', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(bodyPayload),
      });
      const json = await res.json();
      if (!res.ok || !json.ok || !json.imported) {
        setImportMsg({
          ok: false,
          text: json.error || 'استخراج خودکار فایل با خطا مواجه شد.',
        });
        return;
      }

      const imp = json.imported;
      onPatchDraft((prev) => ({
        ...prev,
        originalLocale: imp.detectedLocale,
        pillar: imp.suggestedPillar,
        primary: {
          ...prev.primary,
          languages_code:
            imp.detectedLocale === 'fa'
              ? 'fa-IR'
              : imp.detectedLocale === 'fr'
                ? 'fr-FR'
                : 'en',
          title: imp.title || prev.primary.title,
          subtitle: imp.subtitle || prev.primary.subtitle,
          summary: imp.summary || prev.primary.summary,
          body_markdown: imp.bodyMarkdown || prev.primary.body_markdown,
        },
        seo: {
          ...prev.seo,
          ...imp.seo,
        },
      }));

      const notesText =
        imp.footnoteCount > 0 ? ` (${imp.footnoteCount} پانویس علمی و ${imp.tableCount} جدول استخراج شد)` : '';
      setImportMsg({
        ok: true,
        text: `فایل «${file.name}» با موفقیت به مقالهٔ استاندارد تبدیل شد: ${imp.wordCount.toLocaleString('fa-IR')} کلمه${notesText}.`,
      });
    } catch {
      setImportMsg({ ok: false, text: 'خطا در ارتباط با سرور هنگام تبدیل فایل.' });
    } finally {
      setImporting(false);
    }
  };

  const searchArchiveArticles = async () => {
    setSearchingArchive(true);
    try {
      const res = await fetch(
        `/api/studio/works?collection=articles&pageSize=12&q=${encodeURIComponent(archiveQuery.trim())}`
      );
      const data = await res.json();
      if (data.ok && Array.isArray(data.items)) {
        setArchiveResults(data.items);
      }
    } finally {
      setSearchingArchive(false);
    }
  };

  const loadExistingArticleIntoEditor = async (slug: string) => {
    const res = await fetch(`/api/studio/works/articles/${encodeURIComponent(slug)}`);
    const data = await res.json();
    if (!data.ok || !data.detail) return;
    const detail = data.detail as TranslationWorkDetail;
    const meta = (detail.metadata || {}) as Record<string, unknown>;
    const pubDate = String(meta.published_at || meta.created_at || '');
    const yearStr = pubDate ? pubDate.slice(0, 4) : String(new Date().getFullYear());

    const optTrs: StudioWorkDraft['optionalTranslations'] = {};
    for (const loc of ['fa', 'fr', 'en'] as const) {
      if (loc === detail.originalLocale) continue;
      if (detail.translations[loc]?.title) {
        optTrs[loc] = detail.translations[loc];
      }
    }

    onPatchDraft((prev) => ({
      ...prev,
      id: `slug:${detail.slug}`,
      editingExistingSlug: detail.slug,
      workType: 'article',
      pillar: detail.pillar || prev.pillar,
      originalLocale: detail.originalLocale,
      publicationYear: yearStr,
      publisherOrVenue: typeof meta.publication_venue === 'string' ? meta.publication_venue : '',
      externalUrl: typeof meta.external_source_url === 'string' ? meta.external_source_url : '',
      youtubeOrVideoUrl:
        typeof meta.youtube_video_id === 'string' && meta.youtube_video_id
          ? `https://www.youtube.com/watch?v=${meta.youtube_video_id}`
          : '',
      dossiers: Array.isArray(meta.dossiers) ? (meta.dossiers as string[]) : [],
      featured: Boolean(meta.featured),
      primary: {
        ...detail.originalContent,
      },
      includeTranslations: Object.keys(optTrs).length > 0,
      optionalTranslations: optTrs,
    }));

    setArchiveOpen(false);
    loadRevisionsForSlug(detail.slug);
  };

  const loadRevisionsForSlug = async (slug: string) => {
    if (!slug) return;
    setLoadingRevisions(true);
    try {
      const res = await fetch(`/api/studio/revisions?collection=articles&slug=${encodeURIComponent(slug)}`);
      const data = await res.json();
      if (data.ok && Array.isArray(data.revisions)) {
        setRevisions(data.revisions);
      }
    } finally {
      setLoadingRevisions(false);
    }
  };

  const restoreRevision = async (revisionId: string) => {
    const res = await fetch('/api/studio/revisions', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ revisionId }),
    });
    const data = await res.json();
    if (data.ok && data.draft) {
      onPatchDraft(() => data.draft as StudioWorkDraft);
      if (data.slug) loadRevisionsForSlug(data.slug);
    }
  };

  const toggleDossier = (dossierSlug: string) => {
    onPatchDraft((prev) => {
      const cur = new Set(prev.dossiers || []);
      if (cur.has(dossierSlug)) cur.delete(dossierSlug);
      else cur.add(dossierSlug);
      return { ...prev, dossiers: Array.from(cur) };
    });
  };

  const copyText = (key: string, txt: string) => {
    navigator.clipboard?.writeText(txt);
    setCopiedKey(key);
    setTimeout(() => setCopiedKey(null), 2000);
  };

  const currentSlug =
    draft.editingExistingSlug || (draft.id.startsWith('slug:') ? draft.id.slice(5) : '');

  return (
    <div className="space-y-4">
      {/* 1. Zero-Friction Word / PDF / Audio Smart Importer + Archive Loader */}
      <section className="rounded-2xl bg-gradient-to-br from-[var(--primary)]/8 via-[var(--surface-card)] to-[var(--surface-card)] border border-[var(--primary)]/30 p-4 sm:p-5 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="text-sm font-extrabold text-[var(--foreground)] flex items-center gap-2">
              <FileUp size={17} className="text-[var(--primary)]" />
              <span>دریافت یک‌ضربه‌ای مقاله از فایل Word (.docx)، PDF یا صوت گفتاری</span>
            </h3>
            <p className="text-xs text-[var(--foreground-muted)] mt-0.5">
              فایل Word مقالهٔ خود را رها کنید تا عنوان، سرفصل‌ها، جدول‌ها، پانویس‌های علمی و نیم‌فاصله‌ها در چند ثانیه آماده شوند.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              disabled={importing}
              onClick={() => fileInputRef.current?.click()}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-extrabold bg-[var(--primary)] text-[var(--primary-foreground)] hover:opacity-95 cursor-pointer disabled:opacity-50"
            >
              {importing ? <Loader2 size={14} className="animate-spin" /> : <FileUp size={14} />}
              <span>{importing ? 'در حال استخراج ساختار...' : 'انتخاب فایل Word / PDF / صوت'}</span>
            </button>

            <button
              type="button"
              onClick={() => {
                setArchiveOpen((o) => !o);
                if (!archiveOpen && archiveResults.length === 0) {
                  searchArchiveArticles();
                }
              }}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-bold bg-[var(--surface-card)] border border-[var(--border-medium)] text-[var(--foreground)] hover:border-[var(--primary)] cursor-pointer"
            >
              <History size={14} className="text-[var(--primary)]" />
              <span>ویرایش مقالات قبلی آرشیو</span>
            </button>
          </div>
          <input
            ref={fileInputRef}
            type="file"
            accept=".docx,.pdf,.md,.txt,audio/mpeg,audio/mp4,audio/wav,audio/webm"
            onChange={(e) => {
              const f = e.target.files?.[0];
              e.target.value = '';
              if (f) handleImportFile(f);
            }}
            className="hidden"
          />
        </div>

        {importMsg && (
          <div
            className={`rounded-xl px-3.5 py-2.5 text-xs font-bold border ${
              importMsg.ok
                ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-800 dark:text-emerald-300'
                : 'bg-red-500/10 border-red-500/30 text-red-800 dark:text-red-300'
            }`}
          >
            {importMsg.text}
          </div>
        )}

        {currentSlug && (
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-[var(--surface-sunken)] border border-[var(--border-subtle)] px-3.5 py-2 text-xs">
            <span>
              در حال ویرایش مقالهٔ موجود: <strong className="font-mono text-[var(--primary)]">{currentSlug}</strong>{' '}
              (فایل اصلی آرشیو کاملاً محفوظ است و نسخهٔ پشتیبان ذخیره می‌شود)
            </span>
            <button
              type="button"
              onClick={() => loadRevisionsForSlug(currentSlug)}
              className="inline-flex items-center gap-1 font-bold text-[var(--primary)] hover:underline"
            >
              <History size={13} />
              <span>مشاهده تاریخچه نسخه‌ها</span>
            </button>
          </div>
        )}

        {archiveOpen && (
          <div className="rounded-xl bg-[var(--surface-card)] border border-[var(--border-medium)] p-3.5 space-y-3">
            <div className="flex items-center gap-2">
              <div className="relative flex-1">
                <Search
                  size={14}
                  className="absolute top-1/2 -translate-y-1/2 start-3 text-[var(--foreground-muted)]"
                />
                <input
                  type="search"
                  value={archiveQuery}
                  onChange={(e) => setArchiveQuery(e.target.value)}
                  onKeyDown={(e) => e.key === 'Enter' && searchArchiveArticles()}
                  placeholder="جستجوی عنوان یا شناسه از میان ۴۰۳+ مقاله برای ویرایش..."
                  className="w-full ps-9 pe-3 py-2 rounded-lg bg-[var(--surface-sunken)] border border-[var(--border-subtle)] text-xs text-[var(--foreground)]"
                />
              </div>
              <button
                type="button"
                onClick={searchArchiveArticles}
                className="px-3 py-2 rounded-lg text-xs font-bold bg-[var(--primary)] text-[var(--primary-foreground)]"
              >
                {searchingArchive ? '...' : 'جستجو'}
              </button>
            </div>
            <div className="max-h-52 overflow-y-auto divide-y divide-[var(--border-subtle)]">
              {archiveResults.map((item) => (
                <div key={item.slug} className="py-2 flex items-center justify-between gap-2 text-xs">
                  <div className="min-w-0">
                    <div className="font-bold text-[var(--foreground)] truncate">{item.title}</div>
                    <div className="font-mono text-[10px] text-[var(--foreground-muted)]">{item.slug}</div>
                  </div>
                  <button
                    type="button"
                    onClick={() => loadExistingArticleIntoEditor(item.slug)}
                    className="shrink-0 px-2.5 py-1 rounded-lg bg-[var(--surface-sunken)] border border-[var(--border-subtle)] hover:border-[var(--primary)] font-bold text-[var(--primary)]"
                  >
                    فراخوانی برای ویرایش
                  </button>
                </div>
              ))}
            </div>
          </div>
        )}

        {revisions.length > 0 && (
          <div className="rounded-xl bg-[var(--surface-card)] border border-[var(--border-subtle)] p-3 space-y-2">
            <div className="text-xs font-bold text-[var(--foreground)] flex items-center justify-between">
              <span>تاریخچهٔ نسخه‌های ذخیره‌شده ({revisions.length.toLocaleString('fa-IR')})</span>
              {loadingRevisions && <Loader2 size={13} className="animate-spin" />}
            </div>
            <div className="max-h-36 overflow-y-auto space-y-1.5">
              {revisions.map((rev) => (
                <div
                  key={rev.revisionId}
                  className="flex items-center justify-between gap-2 rounded-lg bg-[var(--surface-sunken)] px-2.5 py-1.5 text-[11px]"
                >
                  <div>
                    <span className="font-bold text-[var(--foreground)]">{rev.note || rev.title}</span>{' '}
                    <span className="font-mono text-[var(--foreground-muted)]">
                      ({rev.createdAt.slice(0, 16).replace('T', ' ')})
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => restoreRevision(rev.revisionId)}
                    className="inline-flex items-center gap-1 px-2 py-1 rounded bg-[var(--primary)]/10 text-[var(--primary)] font-bold hover:bg-[var(--primary)]/20"
                  >
                    <RotateCcw size={11} />
                    <span>بازگشت به این نسخه</span>
                  </button>
                </div>
              ))}
            </div>
          </div>
        )}
      </section>

      {/* 2. Curated Thematic Dossiers + Scheduled Publishing + 5-Channel Omnichannel Switch */}
      <section className="rounded-2xl bg-[var(--surface-card)] border border-[var(--border-subtle)] p-4 sm:p-5 space-y-4">
        <div className="space-y-2">
          <div className="flex items-center gap-2 text-xs font-extrabold text-[var(--foreground)]">
            <BookMarked size={15} className="text-[var(--primary)]" />
            <span>افزودن به بسته‌ها / پرونده‌های پژوهشی موضوعی (اختیاری)</span>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            {CURATED_THEMATIC_DOSSIERS.map((d) => {
              const checked = (draft.dossiers || []).includes(d.slug);
              return (
                <label
                  key={d.slug}
                  className={`flex items-start gap-2 rounded-xl border p-2.5 text-xs cursor-pointer transition-colors ${
                    checked
                      ? 'border-[var(--primary)] bg-[var(--primary)]/8 text-[var(--foreground)]'
                      : 'border-[var(--border-subtle)] bg-[var(--surface-sunken)] text-[var(--foreground-muted)]'
                  }`}
                >
                  <input
                    type="checkbox"
                    checked={checked}
                    onChange={() => toggleDossier(d.slug)}
                    className="mt-0.5 accent-[var(--primary)]"
                  />
                  <span className="leading-snug font-medium">{d.titleFa}</span>
                </label>
              );
            })}
          </div>
        </div>

        {/* Scheduled Publish & Omnichannel Row */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-3 border-t border-[var(--border-subtle)]">
          <div>
            <label className="flex items-center gap-1.5 text-xs font-bold text-[var(--foreground)] mb-1">
              <CalendarClock size={14} className="text-[var(--primary)]" />
              <span>زمان‌بندی انتشار در آینده یا تاریخ دقیق آرشیوی (اختیاری)</span>
            </label>
            <input
              type="datetime-local"
              dir="ltr"
              value={draft.scheduledPublishAt ? draft.scheduledPublishAt.slice(0, 16) : ''}
              onChange={(e) =>
                onPatchDraft((prev) => ({
                  ...prev,
                  scheduledPublishAt: e.target.value ? new Date(e.target.value).toISOString() : null,
                }))
              }
              className="w-full min-h-[40px] rounded-xl bg-[var(--surface-sunken)] border border-[var(--border-medium)] px-3 text-xs text-[var(--foreground)]"
            />
            <p className="text-[11px] text-[var(--foreground-muted)] mt-1">
              در صورت خالی ماندن، مقاله بلافاصله منتشر می‌شود.
            </p>
          </div>

          <div className="space-y-2">
            <label className="flex items-center gap-2 text-xs font-extrabold text-[var(--foreground)] cursor-pointer">
              <input
                type="checkbox"
                checked={Boolean(draft.omnichannelDispatch?.enabled)}
                onChange={(e) =>
                  onPatchDraft((prev) => ({
                    ...prev,
                    omnichannelDispatch: {
                      enabled: e.target.checked,
                      telegram: prev.omnichannelDispatch?.telegram ?? true,
                      facebook: prev.omnichannelDispatch?.facebook ?? true,
                      instagram: prev.omnichannelDispatch?.instagram ?? true,
                      linkedin: prev.omnichannelDispatch?.linkedin ?? true,
                      newsletter: prev.omnichannelDispatch?.newsletter ?? true,
                    },
                  }))
                }
                className="accent-[var(--primary)]"
              />
              <Share2 size={14} className="text-[var(--primary)]" />
              <span>انتشار هم‌زمان در تلگرام، فیس‌بوک، اینستاگرام، لینکدین و خبرنامه</span>
            </label>

            {draft.omnichannelDispatch?.enabled && (
              <div className="flex flex-wrap items-center gap-2 pt-1 text-[11px]">
                {(
                  [
                    { key: 'telegram', label: 'تلگرام' },
                    { key: 'facebook', label: 'فیس‌بوک' },
                    { key: 'instagram', label: 'اینستاگرام' },
                    { key: 'linkedin', label: 'لینکدین' },
                    { key: 'newsletter', label: 'خبرنامه' },
                  ] as const
                ).map((ch) => {
                  const active = draft.omnichannelDispatch?.[ch.key] ?? true;
                  return (
                    <button
                      key={ch.key}
                      type="button"
                      onClick={() =>
                        onPatchDraft((prev) => ({
                          ...prev,
                          omnichannelDispatch: {
                            enabled: true,
                            ...prev.omnichannelDispatch,
                            [ch.key]: !active,
                          },
                        }))
                      }
                      className={`px-2.5 py-1 rounded-lg border font-bold ${
                        active
                          ? 'bg-[var(--primary)] text-[var(--primary-foreground)] border-[var(--primary)]'
                          : 'bg-[var(--surface-sunken)] text-[var(--foreground-muted)] border-[var(--border-subtle)]'
                      }`}
                    >
                      {ch.label}
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        </div>

        {/* Post-Publish Omnichannel Ready-to-Share Package */}
        {lastOmnichannelBundle && (
          <div className="rounded-xl bg-[var(--surface-sunken)] border border-[var(--primary)]/40 p-3.5 space-y-2.5 text-xs">
            <div className="font-extrabold text-[var(--primary)]">
              بستهٔ انتشار چندکاناله آماده شد (کانال‌های متصل به‌صورت خودکار ارسال شدند؛ متن آمادهٔ کپی برای تمام شبکه‌ها):
            </div>
            <div className="flex flex-wrap gap-2">
              {[
                { k: 'tg', label: 'کپی متن تلگرام', txt: lastOmnichannelBundle.telegramPostFormatted },
                { k: 'fb', label: 'کپی پست فیس‌بوک', txt: lastOmnichannelBundle.facebookPostFormatted },
                { k: 'ig', label: 'کپی کپشن اینستاگرام', txt: lastOmnichannelBundle.instagramCaptionFormatted },
                { k: 'li', label: 'کپی متن لینکدین', txt: lastOmnichannelBundle.linkedinPostFormatted },
                { k: 'nl', label: 'کپی متن خبرنامه', txt: lastOmnichannelBundle.newsletterBodyText },
              ].map((b) => (
                <button
                  key={b.k}
                  type="button"
                  onClick={() => copyText(b.k, b.txt)}
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-[var(--surface-card)] border border-[var(--border-subtle)] hover:border-[var(--primary)] font-bold text-[var(--foreground)]"
                >
                  {copiedKey === b.k ? <Check size={12} className="text-emerald-600" /> : <Copy size={12} />}
                  <span>{b.label}</span>
                </button>
              ))}
            </div>
          </div>
        )}
      </section>
    </div>
  );
}
