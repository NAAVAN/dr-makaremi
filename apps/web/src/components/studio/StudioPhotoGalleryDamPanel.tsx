'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import {
  ArrowDown,
  ArrowUp,
  Check,
  CheckSquare,
  ExternalLink,
  FolderPlus,
  Folders,
  Image as ImageIcon,
  Layers,
  Mic,
  Pencil,
  Plus,
  RefreshCw,
  Search,
  Square,
  Star,
  Trash2,
  X,
  ZoomIn,
} from 'lucide-react';
import type { DamCuratedGallery, DamPhotoAsset } from '@makaremi/shared';

interface StudioPhotoGalleryDamPanelProps {
  onUpdated?: () => void;
  onOpenVoiceStudioForGallery?: (gallerySlug: string) => void;
}

interface DamStats {
  totalPhotos: number;
  flickrPhotosCount: number;
  vaultPlatesCount: number;
  unassignedFlickrCount: number;
  multiGalleryPhotosCount: number;
  totalGalleriesCount: number;
  customGalleriesCount: number;
}

interface AssignedGalleryPhoto extends DamPhotoAsset {
  linkSortOrder: number;
  isCover: boolean;
  captionOverrideFa?: string | null;
}

function slugifyGalleryName(raw: string): string {
  const ascii = raw
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9\s-]/g, '')
    .replace(/\s+/g, '-')
    .replace(/-+/g, '-')
    .replace(/^-|-$/g, '');
  return ascii || `gallery-${Date.now().toString(36)}`;
}

export function StudioPhotoGalleryDamPanel({
  onUpdated,
  onOpenVoiceStudioForGallery,
}: StudioPhotoGalleryDamPanelProps) {
  const [subView, setSubView] = useState<'photo_bank' | 'galleries'>('photo_bank');

  // Photo Bank state
  const [photos, setPhotos] = useState<DamPhotoAsset[]>([]);
  const [galleries, setGalleries] = useState<DamCuratedGallery[]>([]);
  const [stats, setStats] = useState<DamStats | null>(null);
  const [sourceFilter, setSourceFilter] = useState<'all' | 'flickr' | 'vault'>('flickr');
  const [statusFilter, setStatusFilter] = useState<'all' | 'unassigned' | 'assigned' | 'multi' | 'voice'>('all');
  const [galleryFilter, setGalleryFilter] = useState<string>('');
  const [searchQuery, setSearchQuery] = useState('');
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [totalFiltered, setTotalFiltered] = useState(0);
  const [loading, setLoading] = useState(false);

  // Selection & Modals
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const [assignModalTarget, setAssignModalTarget] = useState<{
    mode: 'bulk_add' | 'single_set';
    photoAssetIds: string[];
    initialSlugs: string[];
    label: string;
  } | null>(null);
  const [modalCheckedGalleries, setModalCheckedGalleries] = useState<Set<string>>(new Set());
  const [savingAction, setSavingAction] = useState(false);
  const [toast, setToast] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  // Lightbox & Metadata edit
  const [lightboxPhoto, setLightboxPhoto] = useState<DamPhotoAsset | null>(null);
  const [editingMetaPhoto, setEditingMetaPhoto] = useState<DamPhotoAsset | null>(null);
  const [metaDraft, setMetaDraft] = useState({
    displayTitleFa: '',
    displayTitleFr: '',
    displayTitleEn: '',
    descriptionRaw: '',
  });

  // Gallery Organizer state
  const [selectedGallerySlug, setSelectedGallerySlug] = useState<string>('');
  const [galleryAssignedPhotos, setGalleryAssignedPhotos] = useState<AssignedGalleryPhoto[]>([]);
  const [loadingGalleryDetail, setLoadingGalleryDetail] = useState(false);
  const [showNewGalleryForm, setShowNewGalleryForm] = useState(false);
  const [newGallery, setNewGallery] = useState({
    titleFa: '',
    titleFr: '',
    titleEn: '',
    gallerySlug: '',
    year: String(new Date().getFullYear()),
    medium: 'خط‌نقاشی روی بوم / کاغذ',
    artform: 'calligraphy' as 'calligraphy' | 'painting' | 'drawing',
    descriptionFa: '',
    isPublished: true,
  });

  const notify = (type: 'ok' | 'err', text: string) => {
    setToast({ type, text });
    setTimeout(() => setToast((cur) => (cur?.text === text ? null : cur)), 5000);
  };

  const fetchPhotoBank = useCallback(async () => {
    setLoading(true);
    try {
      const qs = new URLSearchParams({
        source: sourceFilter,
        filter: statusFilter,
        page: String(page),
        pageSize: '48',
      });
      if (galleryFilter) qs.set('gallery', galleryFilter);
      if (searchQuery.trim()) qs.set('q', searchQuery.trim());

      const res = await fetch(`/api/studio/photos?${qs.toString()}`, { cache: 'no-store' });
      const data = await res.json();
      if (res.ok && data?.ok) {
        setPhotos(data.items || []);
        setGalleries(data.galleries || []);
        setStats(data.stats || null);
        setTotalPages(data.totalPages || 1);
        setTotalFiltered(data.totalFiltered || 0);
      }
    } catch {
      notify('err', 'خطا در دریافت فهرست عکس‌های بانک رسانه');
    } finally {
      setLoading(false);
    }
  }, [sourceFilter, statusFilter, galleryFilter, searchQuery, page]);

  useEffect(() => {
    fetchPhotoBank();
  }, [fetchPhotoBank]);

  const fetchGalleryDetail = useCallback(async (slug: string) => {
    if (!slug) {
      setGalleryAssignedPhotos([]);
      return;
    }
    setLoadingGalleryDetail(true);
    try {
      const res = await fetch(
        `/api/studio/galleries?gallerySlug=${encodeURIComponent(slug)}`,
        { cache: 'no-store' }
      );
      const data = await res.json();
      if (res.ok && data?.ok) {
        setGalleryAssignedPhotos(data.assignedPhotos || []);
      }
    } finally {
      setLoadingGalleryDetail(false);
    }
  }, []);

  useEffect(() => {
    if (subView === 'galleries' && selectedGallerySlug) {
      fetchGalleryDetail(selectedGallerySlug);
    }
  }, [subView, selectedGallerySlug, fetchGalleryDetail]);

  const galleryNameBySlug = useMemo(() => {
    const map = new Map<string, string>();
    for (const g of galleries) map.set(g.gallerySlug, g.titleFa);
    return map;
  }, [galleries]);

  const toggleSelect = (assetId: string) => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(assetId)) next.delete(assetId);
      else next.add(assetId);
      return next;
    });
  };

  const toggleSelectAllOnPage = () => {
    const pageIds = photos.map((p) => p.photoAssetId);
    const allSelected = pageIds.length > 0 && pageIds.every((id) => selectedIds.has(id));
    setSelectedIds((prev) => {
      const next = new Set(prev);
      for (const id of pageIds) {
        if (allSelected) next.delete(id);
        else next.add(id);
      }
      return next;
    });
  };

  const openSinglePhotoAssignModal = (photo: DamPhotoAsset) => {
    setModalCheckedGalleries(new Set(photo.gallerySlugs));
    setAssignModalTarget({
      mode: 'single_set',
      photoAssetIds: [photo.photoAssetId],
      initialSlugs: photo.gallerySlugs,
      label: photo.displayTitleFa || photo.originalTitle,
    });
  };

  const openBulkAssignModal = () => {
    if (selectedIds.size === 0) return;
    setModalCheckedGalleries(new Set());
    setAssignModalTarget({
      mode: 'bulk_add',
      photoAssetIds: Array.from(selectedIds),
      initialSlugs: [],
      label: `${selectedIds.size.toLocaleString('fa-IR')} عکس انتخاب‌شده`,
    });
  };

  const submitGalleryAssignment = async () => {
    if (!assignModalTarget) return;
    setSavingAction(true);
    try {
      const targetSlugs = Array.from(modalCheckedGalleries);
      const res = await fetch('/api/studio/galleries/assign', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'assign',
          mode: assignModalTarget.mode === 'single_set' ? 'set_for_single_photo' : 'add',
          photoAssetIds: assignModalTarget.photoAssetIds,
          gallerySlugs: targetSlugs,
        }),
      });
      const data = await res.json();
      if (!res.ok || !data?.ok) {
        notify('err', data?.error || 'خطا در ثبت پیوند گالری');
      } else {
        notify(
          'ok',
          assignModalTarget.mode === 'single_set'
            ? `عضویت عکس در ${targetSlugs.length.toLocaleString('fa-IR')} گالری با موفقیت ذخیره شد (بدون تکرار فایل).`
            : `${assignModalTarget.photoAssetIds.length.toLocaleString('fa-IR')} عکس به ${targetSlugs.length.toLocaleString('fa-IR')} گالری اضافه شدند.`
        );
        setAssignModalTarget(null);
        if (assignModalTarget.mode === 'bulk_add') setSelectedIds(new Set());
        await fetchPhotoBank();
        if (selectedGallerySlug) await fetchGalleryDetail(selectedGallerySlug);
        onUpdated?.();
      }
    } catch {
      notify('err', 'خطا در ارتباط با سرور هنگام ثبت گالری');
    } finally {
      setSavingAction(false);
    }
  };

  const handleCreateGallery = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newGallery.titleFa.trim()) {
      notify('err', 'عنوان فارسی گالری الزامی است.');
      return;
    }
    const slug = (newGallery.gallerySlug.trim() || slugifyGalleryName(newGallery.titleEn || newGallery.titleFr || newGallery.titleFa))
      .toLowerCase()
      .replace(/[^a-z0-9-]/g, '-');

    setSavingAction(true);
    try {
      const res = await fetch('/api/studio/galleries', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          gallerySlug: slug,
          titleFa: newGallery.titleFa.trim(),
          titleFr: newGallery.titleFr.trim() || null,
          titleEn: newGallery.titleEn.trim() || null,
          descriptionFa: newGallery.descriptionFa.trim() || null,
          year: Number(newGallery.year) || new Date().getFullYear(),
          medium: newGallery.medium.trim() || 'خط‌نقاشی روی بوم / کاغذ',
          artform: newGallery.artform,
          isPublished: newGallery.isPublished,
          sortOrder: 5,
        }),
      });
      const data = await res.json();
      if (!res.ok || !data?.ok) {
        notify('err', data?.error || 'ایجاد گالری ناموفق بود.');
      } else {
        notify('ok', `گالری «${newGallery.titleFa.trim()}» ساخته شد و اکنون می‌توانید عکس‌ها را به آن اضافه کنید.`);
        setShowNewGalleryForm(false);
        setNewGallery({
          titleFa: '',
          titleFr: '',
          titleEn: '',
          gallerySlug: '',
          year: String(new Date().getFullYear()),
          medium: 'خط‌نقاشی روی بوم / کاغذ',
          artform: 'calligraphy',
          descriptionFa: '',
          isPublished: true,
        });
        await fetchPhotoBank();
        setSelectedGallerySlug(slug);
        onUpdated?.();
      }
    } finally {
      setSavingAction(false);
    }
  };

  const handleRemoveFromGallery = async (gallerySlug: string, photoAssetId: string) => {
    setSavingAction(true);
    try {
      const res = await fetch('/api/studio/galleries/assign', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'assign',
          mode: 'remove',
          photoAssetIds: [photoAssetId],
          gallerySlugs: [gallerySlug],
        }),
      });
      if (res.ok) {
        notify('ok', 'عکس از این گالری جدا شد (فایل اصلی در بانک عکس‌ها حفظ شده است).');
        await fetchGalleryDetail(gallerySlug);
        await fetchPhotoBank();
        onUpdated?.();
      }
    } finally {
      setSavingAction(false);
    }
  };

  const handleSetGalleryCover = async (gallerySlug: string, photoAssetId: string) => {
    setSavingAction(true);
    try {
      const res = await fetch('/api/studio/galleries/assign', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'set_cover', gallerySlug, photoAssetId }),
      });
      if (res.ok) {
        notify('ok', 'تصویر شاخص (کاور) این گالری به‌روزرسانی شد.');
        await fetchGalleryDetail(gallerySlug);
        await fetchPhotoBank();
        onUpdated?.();
      }
    } finally {
      setSavingAction(false);
    }
  };

  const handleMoveInGallery = async (index: number, delta: -1 | 1) => {
    const targetIdx = index + delta;
    if (targetIdx < 0 || targetIdx >= galleryAssignedPhotos.length || !selectedGallerySlug) return;
    const next = [...galleryAssignedPhotos];
    const [moved] = next.splice(index, 1);
    next.splice(targetIdx, 0, moved);
    setGalleryAssignedPhotos(next);

    await fetch('/api/studio/galleries/assign', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        action: 'reorder',
        gallerySlug: selectedGallerySlug,
        orderedPhotoAssetIds: next.map((p) => p.photoAssetId),
      }),
    });
    notify('ok', 'ترتیب نمایش عکس‌ها در این گالری ذخیره شد.');
  };

  const handleSavePhotoMeta = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingMetaPhoto) return;
    setSavingAction(true);
    try {
      const res = await fetch('/api/studio/photos', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          photoAssetId: editingMetaPhoto.photoAssetId,
          displayTitleFa: metaDraft.displayTitleFa.trim() || null,
          displayTitleFr: metaDraft.displayTitleFr.trim() || null,
          displayTitleEn: metaDraft.displayTitleEn.trim() || null,
          descriptionRaw: metaDraft.descriptionRaw.trim() || null,
        }),
      });
      if (res.ok) {
        notify('ok', 'عنوان و یادداشت اثر ذخیره شد (نام اصلی Flickr بدون تغییر محفوظ است).');
        setEditingMetaPhoto(null);
        await fetchPhotoBank();
        onUpdated?.();
      }
    } finally {
      setSavingAction(false);
    }
  };

  return (
    <div className="space-y-6 pb-20">
      {/* Feedback Toast */}
      {toast && (
        <div
          role="status"
          className={`fixed bottom-5 left-5 z-50 max-w-md px-4 py-3 rounded-xl border shadow-lg text-xs font-bold flex items-center gap-2 ${
            toast.type === 'ok'
              ? 'bg-emerald-950/95 border-emerald-500 text-emerald-100'
              : 'bg-red-950/95 border-red-500 text-red-100'
          }`}
        >
          <span>{toast.text}</span>
          <button type="button" onClick={() => setToast(null)} className="ms-auto opacity-80 hover:opacity-100">
            <X size={14} />
          </button>
        </div>
      )}

      {/* Header + Museum DAM Standard Explanation */}
      <section className="rounded-2xl bg-[var(--surface-card)] border border-[var(--border-medium)] p-5 sm:p-6 space-y-4 shadow-[var(--shadow-sm)]">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="space-y-1.5 max-w-3xl">
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-amber-500/10 border border-amber-500/30 text-xs font-bold text-amber-800 dark:text-amber-300">
              <Layers size={14} />
              <span>سیستم استاندارد مدیریت دارایی‌های تصویری (DAM چندبه‌چند موزه‌ای)</span>
            </div>
            <h2 className="text-lg sm:text-xl font-black text-[var(--foreground)]">
              بانک جامع عکس‌های منتقل‌شده از Flickr و سازمان‌دهندهٔ گالری‌های سایت
            </h2>
            <p className="text-xs text-[var(--foreground-muted)] leading-relaxed">
              هر عکس تنها یک‌بار با نام و کیفیت اصلی در بانک مرکزی ذخیره می‌شود و می‌توانید آن را هم‌زمان در{' '}
              <strong className="text-[var(--foreground)]">یک، دو یا چند گالری مختلف</strong> قرار دهید؛ بدون کپی شدن فایل و با ارث‌بری خودکار پیام صوتی استاد در همهٔ گالری‌ها.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setSubView('photo_bank')}
              className={`min-h-[40px] inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-extrabold border transition-colors cursor-pointer ${
                subView === 'photo_bank'
                  ? 'bg-[var(--primary)] border-[var(--primary)] text-[var(--primary-foreground)]'
                  : 'bg-[var(--surface-sunken)] border-[var(--border-subtle)] text-[var(--foreground)]'
              }`}
            >
              <ImageIcon size={15} />
              <span>بانک جامع عکس‌ها</span>
            </button>
            <button
              type="button"
              onClick={() => {
                setSubView('galleries');
                if (!selectedGallerySlug && galleries[0]) {
                  setSelectedGallerySlug(galleries[0].gallerySlug);
                }
              }}
              className={`min-h-[40px] inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-extrabold border transition-colors cursor-pointer ${
                subView === 'galleries'
                  ? 'bg-[var(--primary)] border-[var(--primary)] text-[var(--primary-foreground)]'
                  : 'bg-[var(--surface-sunken)] border-[var(--border-subtle)] text-[var(--foreground)]'
              }`}
            >
              <Folders size={15} />
              <span>گالری‌ها و چیدمان ({stats?.totalGalleriesCount ?? galleries.length})</span>
            </button>
            <button
              type="button"
              onClick={() => setShowNewGalleryForm((v) => !v)}
              className="min-h-[40px] inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-extrabold bg-emerald-600 hover:bg-emerald-700 text-white cursor-pointer"
            >
              <FolderPlus size={15} />
              <span>ساخت گالری جدید</span>
            </button>
          </div>
        </div>

        {/* Live DAM KPI Strip */}
        {stats && (
          <div className="grid grid-cols-2 sm:grid-cols-5 gap-3 pt-2">
            {[
              { label: 'عکس‌های منتقل‌شده از Flickr', val: stats.flickrPhotosCount, tone: 'text-amber-700 dark:text-amber-300' },
              { label: 'بدون گالری (آماده دسته‌بندی)', val: stats.unassignedFlickrCount, tone: 'text-rose-700 dark:text-rose-300' },
              { label: 'مشترک در چند گالری', val: stats.multiGalleryPhotosCount, tone: 'text-emerald-700 dark:text-emerald-400' },
              { label: 'آثار گالری‌های آرشیو قدیمی', val: stats.vaultPlatesCount, tone: 'text-[var(--primary)]' },
              { label: 'کل گالری‌های سایت', val: stats.totalGalleriesCount, tone: 'text-[var(--foreground)]' },
            ].map((k) => (
              <div
                key={k.label}
                className="p-3 rounded-xl bg-[var(--surface-sunken)] border border-[var(--border-subtle)]"
              >
                <div className={`text-lg font-black tabular-nums ${k.tone}`}>
                  {k.val.toLocaleString('fa-IR')}
                </div>
                <div className="text-[11px] text-[var(--foreground-muted)] font-semibold mt-0.5">
                  {k.label}
                </div>
              </div>
            ))}
          </div>
        )}

        {/* Inline New Gallery Creator */}
        {showNewGalleryForm && (
          <form
            onSubmit={handleCreateGallery}
            className="mt-4 p-4 rounded-2xl bg-[var(--surface-sunken)] border border-emerald-500/40 space-y-3"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-extrabold text-[var(--foreground)] flex items-center gap-1.5">
                <FolderPlus size={16} className="text-emerald-600" />
                <span>ایجاد گالری جدید در سایت</span>
              </h3>
              <button
                type="button"
                onClick={() => setShowNewGalleryForm(false)}
                className="text-xs text-[var(--foreground-muted)] hover:text-[var(--foreground)]"
              >
                بستن ✕
              </button>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <input
                type="text"
                required
                placeholder="عنوان فارسی گالری (مثلاً: سیمرغ و منطق‌الطیر)"
                value={newGallery.titleFa}
                onChange={(e) => setNewGallery({ ...newGallery, titleFa: e.target.value })}
                className="px-3 py-2 rounded-xl bg-[var(--surface-card)] border border-[var(--border-subtle)] text-xs"
              />
              <input
                type="text"
                dir="ltr"
                placeholder="Titre en français (اختیاری)"
                value={newGallery.titleFr}
                onChange={(e) => setNewGallery({ ...newGallery, titleFr: e.target.value })}
                className="px-3 py-2 rounded-xl bg-[var(--surface-card)] border border-[var(--border-subtle)] text-xs"
              />
              <input
                type="text"
                dir="ltr"
                placeholder="English Title (اختیاری)"
                value={newGallery.titleEn}
                onChange={(e) => setNewGallery({ ...newGallery, titleEn: e.target.value })}
                className="px-3 py-2 rounded-xl bg-[var(--surface-card)] border border-[var(--border-subtle)] text-xs"
              />
              <input
                type="text"
                dir="ltr"
                placeholder="نشانی انگلیسی (اسلاگ، مثلاً simorgh-calligraphy)"
                value={newGallery.gallerySlug}
                onChange={(e) => setNewGallery({ ...newGallery, gallerySlug: e.target.value })}
                className="px-3 py-2 rounded-xl bg-[var(--surface-card)] border border-[var(--border-subtle)] text-xs font-mono"
              />
              <input
                type="number"
                placeholder="سال"
                value={newGallery.year}
                onChange={(e) => setNewGallery({ ...newGallery, year: e.target.value })}
                className="px-3 py-2 rounded-xl bg-[var(--surface-card)] border border-[var(--border-subtle)] text-xs"
              />
              <select
                value={newGallery.artform}
                onChange={(e) =>
                  setNewGallery({
                    ...newGallery,
                    artform: e.target.value as 'calligraphy' | 'painting' | 'drawing',
                  })
                }
                className="px-3 py-2 rounded-xl bg-[var(--surface-card)] border border-[var(--border-subtle)] text-xs"
              >
                <option value="calligraphy">خط‌نقاشی و خوشنویسی</option>
                <option value="painting">نقاشی مدرن</option>
                <option value="drawing">طراحی و مرکب</option>
              </select>
            </div>
            <textarea
              rows={2}
              placeholder="توضیح کوتاه یا یادداشت نمایشگاهی این گالری (اختیاری)..."
              value={newGallery.descriptionFa}
              onChange={(e) => setNewGallery({ ...newGallery, descriptionFa: e.target.value })}
              className="w-full px-3 py-2 rounded-xl bg-[var(--surface-card)] border border-[var(--border-subtle)] text-xs"
            />
            <div className="flex items-center justify-between">
              <label className="inline-flex items-center gap-2 text-xs font-bold">
                <input
                  type="checkbox"
                  checked={newGallery.isPublished}
                  onChange={(e) => setNewGallery({ ...newGallery, isPublished: e.target.checked })}
                />
                <span>پس از افزودن عکس‌ها، در گالری عمومی سایت نمایش داده شود</span>
              </label>
              <button
                type="submit"
                disabled={savingAction}
                className="px-5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-extrabold cursor-pointer disabled:opacity-60"
              >
                ذخیره و ایجاد گالری
              </button>
            </div>
          </form>
        )}
      </section>

      {/* ==================== SUB-VIEW 1: PHOTO BANK ==================== */}
      {subView === 'photo_bank' && (
        <section className="space-y-4">
          {/* Filter & Search Toolbar */}
          <div className="rounded-2xl bg-[var(--surface-card)] border border-[var(--border-subtle)] p-4 space-y-3">
            <div className="flex flex-wrap items-center gap-2">
              {(
                [
                  { id: 'flickr', label: `عکس‌های Flickr (${stats?.flickrPhotosCount ?? 0})` },
                  { id: 'all', label: `همه عکس‌ها (${stats?.totalPhotos ?? 0})` },
                  { id: 'vault', label: `آرشیو قدیمی (${stats?.vaultPlatesCount ?? 0})` },
                ] as const
              ).map((s) => (
                <button
                  key={s.id}
                  type="button"
                  onClick={() => {
                    setSourceFilter(s.id);
                    setPage(1);
                  }}
                  className={`px-3 py-1.5 rounded-xl text-xs font-bold border cursor-pointer ${
                    sourceFilter === s.id
                      ? 'bg-[var(--primary)] text-[var(--primary-foreground)] border-[var(--primary)]'
                      : 'bg-[var(--surface-sunken)] text-[var(--foreground)] border-[var(--border-subtle)]'
                  }`}
                >
                  {s.label}
                </button>
              ))}

              <span className="text-[var(--border-medium)]">|</span>

              {(
                [
                  { id: 'all', label: 'همه وضعیت‌ها' },
                  { id: 'unassigned', label: 'بدون گالری (صندوق ورودی)' },
                  { id: 'assigned', label: 'دارای گالری' },
                  { id: 'multi', label: 'مشترک در چند گالری' },
                  { id: 'voice', label: 'دارای پیام صوتی' },
                ] as const
              ).map((f) => (
                <button
                  key={f.id}
                  type="button"
                  onClick={() => {
                    setStatusFilter(f.id);
                    setPage(1);
                  }}
                  className={`px-3 py-1.5 rounded-xl text-xs font-bold border cursor-pointer ${
                    statusFilter === f.id
                      ? 'bg-amber-600 text-white border-amber-600'
                      : 'bg-[var(--surface-sunken)] text-[var(--foreground-muted)] border-[var(--border-subtle)]'
                  }`}
                >
                  {f.label}
                </button>
              ))}
            </div>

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
                  placeholder="جستجو با نام اصلی عکس، عنوان فارسی یا شناسهٔ Flickr..."
                  className="w-full ps-9 pe-3 py-2 rounded-xl bg-[var(--surface-sunken)] border border-[var(--border-subtle)] text-xs"
                />
              </div>

              <select
                value={galleryFilter}
                onChange={(e) => {
                  setGalleryFilter(e.target.value);
                  setPage(1);
                }}
                className="px-3 py-2 rounded-xl bg-[var(--surface-sunken)] border border-[var(--border-subtle)] text-xs max-w-[240px]"
              >
                <option value="">فیلتر بر اساس گالری خاص (همه)...</option>
                {galleries.map((g) => (
                  <option key={g.gallerySlug} value={g.gallerySlug}>
                    {g.titleFa} ({g.photoCount})
                  </option>
                ))}
              </select>

              <button
                type="button"
                onClick={toggleSelectAllOnPage}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-[var(--surface-sunken)] border border-[var(--border-subtle)] hover:border-[var(--primary)] text-xs font-bold cursor-pointer"
              >
                <CheckSquare size={14} />
                <span>انتخاب همهٔ این صفحه</span>
              </button>

              <button
                type="button"
                onClick={fetchPhotoBank}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-[var(--surface-sunken)] border border-[var(--border-subtle)] text-xs font-bold cursor-pointer"
              >
                <RefreshCw size={13} className={loading ? 'animate-spin' : ''} />
                <span>بازخوانی</span>
              </button>
            </div>

            <div className="flex items-center justify-between text-[11px] text-[var(--foreground-muted)] font-semibold">
              <span>
                نمایش {photos.length.toLocaleString('fa-IR')} از {totalFiltered.toLocaleString('fa-IR')} عکس (صفحه{' '}
                {page.toLocaleString('fa-IR')} از {totalPages.toLocaleString('fa-IR')})
              </span>
              {selectedIds.size > 0 && (
                <span className="text-[var(--primary)] font-extrabold">
                  {selectedIds.size.toLocaleString('fa-IR')} عکس انتخاب شده است
                </span>
              )}
            </div>
          </div>

          {/* Photo Cards Grid */}
          {loading && photos.length === 0 ? (
            <div className="p-12 text-center text-sm text-[var(--foreground-muted)]">
              در حال بارگذاری بانک تصاویر...
            </div>
          ) : photos.length === 0 ? (
            <div className="p-12 rounded-2xl bg-[var(--surface-card)] border border-[var(--border-subtle)] text-center space-y-2">
              <p className="text-sm font-bold text-[var(--foreground)]">هیچ عکسی با این فیلتر یافت نشد.</p>
              <p className="text-xs text-[var(--foreground-muted)]">
                فیلترها را پاک کنید یا منتظر تکمیل همگام‌سازی اولیهٔ آرشیو Flickr بمانید.
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6 gap-3.5">
              {photos.map((photo) => {
                const isSelected = selectedIds.has(photo.photoAssetId);
                const gCount = photo.gallerySlugs.length;
                return (
                  <article
                    key={photo.photoAssetId}
                    className={`group rounded-2xl bg-[var(--surface-card)] border overflow-hidden flex flex-col transition-all ${
                      isSelected
                        ? 'border-[var(--primary)] ring-2 ring-[var(--primary)]/30 shadow-md'
                        : 'border-[var(--border-subtle)] hover:border-[var(--border-medium)]'
                    }`}
                  >
                    <div className="relative aspect-square bg-[var(--surface-sunken)] overflow-hidden">
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img
                        src={photo.resolvedThumbUrl}
                        alt={photo.displayTitleFa || photo.originalTitle}
                        loading="lazy"
                        className="w-full h-full object-cover transition-transform duration-300 group-hover:scale-105"
                      />

                      {/* Multi-select checkbox */}
                      <button
                        type="button"
                        onClick={() => toggleSelect(photo.photoAssetId)}
                        aria-label="انتخاب عکس"
                        className={`absolute top-2 start-2 w-7 h-7 rounded-lg flex items-center justify-center border shadow-sm cursor-pointer transition-colors ${
                          isSelected
                            ? 'bg-[var(--primary)] border-[var(--primary)] text-white'
                            : 'bg-black/55 border-white/40 text-white hover:bg-black/80'
                        }`}
                      >
                        {isSelected ? <Check size={14} /> : <Square size={14} />}
                      </button>

                      {/* Zoom button */}
                      <button
                        type="button"
                        onClick={() => setLightboxPhoto(photo)}
                        aria-label="نمایش کیفیت اصلی"
                        className="absolute top-2 end-2 w-7 h-7 rounded-lg bg-black/55 hover:bg-black/80 text-white flex items-center justify-center cursor-pointer opacity-80 group-hover:opacity-100"
                      >
                        <ZoomIn size={14} />
                      </button>

                      {/* Multi-gallery badge */}
                      <div className="absolute bottom-1.5 start-1.5 end-1.5 flex items-center justify-between gap-1 pointer-events-none">
                        <span
                          className={`px-2 py-0.5 rounded-md text-[10px] font-extrabold backdrop-blur-xs ${
                            gCount === 0
                              ? 'bg-rose-950/80 text-rose-200'
                              : gCount >= 2
                                ? 'bg-emerald-950/85 text-emerald-200'
                                : 'bg-black/75 text-white'
                          }`}
                        >
                          {gCount === 0
                            ? 'بدون گالری'
                            : gCount === 1
                              ? 'در ۱ گالری'
                              : `در ${gCount.toLocaleString('fa-IR')} گالری`}
                        </span>
                        {photo.hasVoiceMessage && (
                          <span className="p-1 rounded-md bg-amber-500 text-black" title="دارای پیام صوتی استاد">
                            <Mic size={11} />
                          </span>
                        )}
                      </div>
                    </div>

                    <div className="p-2.5 flex-1 flex flex-col justify-between gap-2">
                      <div>
                        <p
                          className="text-xs font-bold text-[var(--foreground)] truncate"
                          title={photo.displayTitleFa || photo.originalTitle}
                        >
                          {photo.displayTitleFa || photo.originalTitle}
                        </p>
                        <p className="text-[10px] text-[var(--foreground-muted)] font-mono truncate" dir="ltr">
                          {photo.width && photo.height ? `${photo.width}×${photo.height}` : photo.sourceType}
                          {photo.flickrId ? ` • #${photo.flickrId}` : ''}
                        </p>
                      </div>

                      {photo.gallerySlugs.length > 0 && (
                        <div className="flex flex-wrap gap-1">
                          {photo.gallerySlugs.slice(0, 2).map((gs) => (
                            <span
                              key={gs}
                              className="px-1.5 py-0.5 rounded bg-[var(--surface-sunken)] text-[10px] text-[var(--foreground-muted)] truncate max-w-full"
                            >
                              {galleryNameBySlug.get(gs) || gs}
                            </span>
                          ))}
                          {photo.gallerySlugs.length > 2 && (
                            <span className="text-[10px] font-bold text-emerald-600">
                              +{(photo.gallerySlugs.length - 2).toLocaleString('fa-IR')}
                            </span>
                          )}
                        </div>
                      )}

                      <div className="flex items-center gap-1 pt-1 border-t border-[var(--border-subtle)]">
                        <button
                          type="button"
                          onClick={() => openSinglePhotoAssignModal(photo)}
                          className="flex-1 inline-flex items-center justify-center gap-1 px-2 py-1.5 rounded-lg bg-[var(--surface-sunken)] hover:bg-[var(--primary)] hover:text-white text-[11px] font-bold transition-colors cursor-pointer"
                        >
                          <Plus size={12} />
                          <span>گالری‌ها</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setEditingMetaPhoto(photo);
                            setMetaDraft({
                              displayTitleFa: photo.displayTitleFa || '',
                              displayTitleFr: photo.displayTitleFr || '',
                              displayTitleEn: photo.displayTitleEn || '',
                              descriptionRaw: photo.descriptionRaw || '',
                            });
                          }}
                          title="ویرایش عنوان نمایشی"
                          className="p-1.5 rounded-lg bg-[var(--surface-sunken)] hover:border-[var(--primary)] border border-transparent text-[var(--foreground-muted)] hover:text-[var(--foreground)] cursor-pointer"
                        >
                          <Pencil size={12} />
                        </button>
                      </div>
                    </div>
                  </article>
                );
              })}
            </div>
          )}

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
        </section>
      )}

      {/* ==================== SUB-VIEW 2: GALLERY ORGANIZER ==================== */}
      {subView === 'galleries' && (
        <section className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
          {/* Galleries List Sidebar */}
          <div className="lg:col-span-4 rounded-2xl bg-[var(--surface-card)] border border-[var(--border-subtle)] p-4 space-y-2 max-h-[70vh] overflow-y-auto">
            <h3 className="text-xs font-extrabold text-[var(--foreground-muted)] pb-2 border-b border-[var(--border-subtle)]">
              فهرست گالری‌های سایت ({galleries.length.toLocaleString('fa-IR')})
            </h3>
            {galleries.map((g) => {
              const active = g.gallerySlug === selectedGallerySlug;
              return (
                <button
                  key={g.gallerySlug}
                  type="button"
                  onClick={() => setSelectedGallerySlug(g.gallerySlug)}
                  className={`w-full text-start p-3 rounded-xl border flex items-center justify-between gap-2 transition-colors cursor-pointer ${
                    active
                      ? 'bg-[var(--primary)]/10 border-[var(--primary)] text-[var(--foreground)]'
                      : 'bg-[var(--surface-sunken)] border-[var(--border-subtle)] hover:border-[var(--border-medium)]'
                  }`}
                >
                  <div className="min-w-0">
                    <p className="text-xs font-extrabold truncate">{g.titleFa}</p>
                    <p className="text-[10px] text-[var(--foreground-muted)]">
                      {g.originType === 'custom_gallery' ? 'گالری اختصاصی پیشخوان' : 'گالری آرشیو پایه'} • {g.year}
                    </p>
                  </div>
                  <span className="shrink-0 px-2 py-0.5 rounded-full bg-[var(--surface-card)] border border-[var(--border-subtle)] text-[11px] font-mono font-bold tabular-nums">
                    {g.photoCount.toLocaleString('fa-IR')}
                  </span>
                </button>
              );
            })}
          </div>

          {/* Selected Gallery Contents */}
          <div className="lg:col-span-8 rounded-2xl bg-[var(--surface-card)] border border-[var(--border-subtle)] p-5 space-y-4">
            {selectedGallerySlug ? (
              <>
                <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--border-subtle)] pb-3">
                  <div>
                    <h3 className="text-base font-black text-[var(--foreground)]">
                      {galleryNameBySlug.get(selectedGallerySlug) || selectedGallerySlug}
                    </h3>
                    <p className="text-xs text-[var(--foreground-muted)]">
                      عکس‌های افزوده‌شده از بانک مرکزی به این گالری (قابل مرتب‌سازی، انتخاب کاور یا جداسازی بدون حذف فایل اصلی)
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    {onOpenVoiceStudioForGallery && (
                      <button
                        type="button"
                        onClick={() => onOpenVoiceStudioForGallery(selectedGallerySlug)}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-amber-500/15 border border-amber-500/40 text-amber-900 dark:text-amber-200 text-xs font-bold cursor-pointer"
                      >
                        <Mic size={13} />
                        <span>ضبط پیام صوتی</span>
                      </button>
                    )}
                    <Link
                      href={`/fa/art?series=${encodeURIComponent(selectedGallerySlug)}#iiif-stage`}
                      target="_blank"
                      className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-[var(--surface-sunken)] border border-[var(--border-subtle)] text-xs font-bold hover:border-[var(--primary)]"
                    >
                      <ExternalLink size={13} />
                      <span>مشاهده در سایت</span>
                    </Link>
                  </div>
                </div>

                {loadingGalleryDetail ? (
                  <p className="text-xs text-[var(--foreground-muted)] py-8 text-center">در حال بارگذاری عکس‌های گالری...</p>
                ) : galleryAssignedPhotos.length === 0 ? (
                  <div className="py-10 text-center space-y-2">
                    <p className="text-xs font-bold text-[var(--foreground)]">
                      هنوز عکسی از بانک Flickr به این گالری اضافه نشده است.
                    </p>
                    <button
                      type="button"
                      onClick={() => setSubView('photo_bank')}
                      className="px-4 py-2 rounded-xl bg-[var(--primary)] text-white text-xs font-bold cursor-pointer"
                    >
                      انتخاب عکس‌ها از بانک جامع
                    </button>
                  </div>
                ) : (
                  <div className="space-y-2.5">
                    {galleryAssignedPhotos.map((p, idx) => (
                      <div
                        key={p.photoAssetId}
                        className="p-2.5 rounded-xl bg-[var(--surface-sunken)] border border-[var(--border-subtle)] flex items-center gap-3"
                      >
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img
                          src={p.resolvedThumbUrl}
                          alt={p.displayTitleFa || p.originalTitle}
                          className="w-16 h-16 rounded-lg object-cover shrink-0 bg-black/10"
                        />
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center gap-2">
                            <p className="text-xs font-extrabold text-[var(--foreground)] truncate">
                              {p.displayTitleFa || p.originalTitle}
                            </p>
                            {p.isCover && (
                              <span className="px-2 py-0.5 rounded-full bg-amber-500/20 text-amber-800 dark:text-amber-300 text-[10px] font-extrabold">
                                کاور گالری
                              </span>
                            )}
                          </div>
                          <p className="text-[11px] text-[var(--foreground-muted)]">
                            نام اصلی: <span className="font-mono" dir="ltr">{p.originalTitle}</span> • عضو{' '}
                            {p.gallerySlugs.length.toLocaleString('fa-IR')} گالری
                          </p>
                        </div>
                        <div className="flex items-center gap-1 shrink-0">
                          <button
                            type="button"
                            disabled={idx === 0}
                            onClick={() => handleMoveInGallery(idx, -1)}
                            title="انتقال به بالا"
                            className="p-1.5 rounded-lg bg-[var(--surface-card)] border border-[var(--border-subtle)] disabled:opacity-30 cursor-pointer"
                          >
                            <ArrowUp size={13} />
                          </button>
                          <button
                            type="button"
                            disabled={idx === galleryAssignedPhotos.length - 1}
                            onClick={() => handleMoveInGallery(idx, 1)}
                            title="انتقال به پایین"
                            className="p-1.5 rounded-lg bg-[var(--surface-card)] border border-[var(--border-subtle)] disabled:opacity-30 cursor-pointer"
                          >
                            <ArrowDown size={13} />
                          </button>
                          <button
                            type="button"
                            onClick={() => handleSetGalleryCover(selectedGallerySlug, p.photoAssetId)}
                            title="تنظیم به عنوان کاور گالری"
                            className={`p-1.5 rounded-lg border cursor-pointer ${
                              p.isCover
                                ? 'bg-amber-500 text-white border-amber-500'
                                : 'bg-[var(--surface-card)] border-[var(--border-subtle)] hover:border-amber-500'
                            }`}
                          >
                            <Star size={13} />
                          </button>
                          <button
                            type="button"
                            onClick={() => handleRemoveFromGallery(selectedGallerySlug, p.photoAssetId)}
                            title="جدا کردن از این گالری (فایل اصلی حذف نمی‌شود)"
                            className="p-1.5 rounded-lg bg-[var(--surface-card)] border border-[var(--border-subtle)] hover:border-red-500 hover:text-red-600 cursor-pointer"
                          >
                            <Trash2 size={13} />
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </>
            ) : (
              <p className="text-xs text-[var(--foreground-muted)] py-12 text-center">
                یکی از گالری‌ها را از ستون سمت راست انتخاب کنید.
              </p>
            )}
          </div>
        </section>
      )}

      {/* ==================== STICKY BULK SELECTION BAR ==================== */}
      {selectedIds.size > 0 && subView === 'photo_bank' && (
        <div className="fixed bottom-4 inset-x-4 max-w-2xl mx-auto z-40 rounded-2xl bg-[var(--foreground)] text-[var(--surface-canvas)] px-4 py-3 shadow-2xl flex flex-wrap items-center justify-between gap-3">
          <div className="text-xs font-extrabold">
            {selectedIds.size.toLocaleString('fa-IR')} عکس انتخاب شده است
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={openBulkAssignModal}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-emerald-500 hover:bg-emerald-600 text-white text-xs font-extrabold cursor-pointer"
            >
              <FolderPlus size={14} />
              <span>افزودن به یک یا چند گالری</span>
            </button>
            <button
              type="button"
              onClick={() => setSelectedIds(new Set())}
              className="px-3 py-2 rounded-xl bg-white/15 hover:bg-white/25 text-xs font-bold cursor-pointer"
            >
              لغو انتخاب
            </button>
          </div>
        </div>
      )}

      {/* ==================== MULTI-GALLERY ASSIGNMENT MODAL ==================== */}
      {assignModalTarget && (
        <div
          role="dialog"
          aria-modal="true"
          onClick={() => setAssignModalTarget(null)}
          className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-xl rounded-2xl bg-[var(--surface-card)] border border-[var(--border-medium)] p-5 space-y-4 shadow-2xl max-h-[85vh] flex flex-col"
          >
            <div className="flex items-center justify-between border-b border-[var(--border-subtle)] pb-3">
              <div>
                <h3 className="text-sm font-black text-[var(--foreground)]">
                  انتخاب گالری(های) مقصد برای: {assignModalTarget.label}
                </h3>
                <p className="text-[11px] text-[var(--foreground-muted)] mt-0.5">
                  می‌توانید تیک یک، دو یا چند گالری را هم‌زمان بزنید؛ فایل اصلی هرگز کپی یا حذف نمی‌شود.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setAssignModalTarget(null)}
                className="p-1.5 rounded-lg bg-[var(--surface-sunken)] cursor-pointer"
              >
                <X size={15} />
              </button>
            </div>

            <div className="overflow-y-auto space-y-1.5 flex-1 pe-1">
              {galleries.map((g) => {
                const checked = modalCheckedGalleries.has(g.gallerySlug);
                return (
                  <label
                    key={g.gallerySlug}
                    className={`flex items-center justify-between gap-3 p-3 rounded-xl border cursor-pointer transition-colors ${
                      checked
                        ? 'bg-emerald-500/10 border-emerald-500/50'
                        : 'bg-[var(--surface-sunken)] border-[var(--border-subtle)] hover:border-[var(--border-medium)]'
                    }`}
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={() =>
                          setModalCheckedGalleries((prev) => {
                            const next = new Set(prev);
                            if (next.has(g.gallerySlug)) next.delete(g.gallerySlug);
                            else next.add(g.gallerySlug);
                            return next;
                          })
                        }
                        className="w-4 h-4 accent-emerald-600"
                      />
                      <div className="min-w-0">
                        <p className="text-xs font-extrabold text-[var(--foreground)] truncate">
                          {g.titleFa}
                        </p>
                        <p className="text-[10px] text-[var(--foreground-muted)]">
                          {g.originType === 'custom_gallery' ? 'گالری اختصاصی' : 'مجموعه آرشیو'} • {g.year}
                        </p>
                      </div>
                    </div>
                    <span className="text-[11px] font-mono text-[var(--foreground-muted)] shrink-0">
                      {g.photoCount.toLocaleString('fa-IR')} عکس
                    </span>
                  </label>
                );
              })}
            </div>

            <div className="flex items-center justify-between pt-3 border-t border-[var(--border-subtle)]">
              <span className="text-xs font-bold text-emerald-700 dark:text-emerald-400">
                {modalCheckedGalleries.size.toLocaleString('fa-IR')} گالری انتخاب شده
              </span>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setAssignModalTarget(null)}
                  className="px-4 py-2 rounded-xl bg-[var(--surface-sunken)] text-xs font-bold cursor-pointer"
                >
                  انصراف
                </button>
                <button
                  type="button"
                  disabled={savingAction}
                  onClick={submitGalleryAssignment}
                  className="px-5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-extrabold cursor-pointer disabled:opacity-60"
                >
                  {savingAction ? 'در حال ذخیره...' : 'ثبت نهایی در گالری‌ها ✓'}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ==================== PHOTO METADATA EDIT MODAL ==================== */}
      {editingMetaPhoto && (
        <div
          role="dialog"
          aria-modal="true"
          onClick={() => setEditingMetaPhoto(null)}
          className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4"
        >
          <form
            onSubmit={handleSavePhotoMeta}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-lg rounded-2xl bg-[var(--surface-card)] border border-[var(--border-medium)] p-5 space-y-3 shadow-2xl"
          >
            <div className="flex items-center justify-between border-b border-[var(--border-subtle)] pb-2.5">
              <h3 className="text-sm font-black">ویرایش عنوان نمایشی اثر</h3>
              <button type="button" onClick={() => setEditingMetaPhoto(null)}>
                <X size={15} />
              </button>
            </div>
            <p className="text-[11px] text-[var(--foreground-muted)]">
              نام اصلی محفوظ در آرشیو Flickr: <strong dir="ltr">{editingMetaPhoto.originalTitle}</strong>
            </p>
            <input
              type="text"
              placeholder="عنوان نمایشی فارسی (اختیاری)"
              value={metaDraft.displayTitleFa}
              onChange={(e) => setMetaDraft({ ...metaDraft, displayTitleFa: e.target.value })}
              className="w-full px-3 py-2 rounded-xl bg-[var(--surface-sunken)] border border-[var(--border-subtle)] text-xs"
            />
            <input
              type="text"
              dir="ltr"
              placeholder="Titre en français (optional)"
              value={metaDraft.displayTitleFr}
              onChange={(e) => setMetaDraft({ ...metaDraft, displayTitleFr: e.target.value })}
              className="w-full px-3 py-2 rounded-xl bg-[var(--surface-sunken)] border border-[var(--border-subtle)] text-xs"
            />
            <input
              type="text"
              dir="ltr"
              placeholder="English Title (optional)"
              value={metaDraft.displayTitleEn}
              onChange={(e) => setMetaDraft({ ...metaDraft, displayTitleEn: e.target.value })}
              className="w-full px-3 py-2 rounded-xl bg-[var(--surface-sunken)] border border-[var(--border-subtle)] text-xs"
            />
            <textarea
              rows={3}
              placeholder="یادداشت یا توضیح اثر..."
              value={metaDraft.descriptionRaw}
              onChange={(e) => setMetaDraft({ ...metaDraft, descriptionRaw: e.target.value })}
              className="w-full px-3 py-2 rounded-xl bg-[var(--surface-sunken)] border border-[var(--border-subtle)] text-xs"
            />
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setEditingMetaPhoto(null)}
                className="px-4 py-2 rounded-xl bg-[var(--surface-sunken)] text-xs font-bold"
              >
                انصراف
              </button>
              <button
                type="submit"
                disabled={savingAction}
                className="px-5 py-2 rounded-xl bg-[var(--primary)] text-white text-xs font-extrabold cursor-pointer"
              >
                ذخیره اطلاعات
              </button>
            </div>
          </form>
        </div>
      )}

      {/* ==================== FULL QUALITY LIGHTBOX ==================== */}
      {lightboxPhoto && (
        <div
          role="dialog"
          aria-modal="true"
          onClick={() => setLightboxPhoto(null)}
          className="fixed inset-0 z-50 bg-black/85 flex items-center justify-center p-4"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="max-w-4xl w-full rounded-2xl bg-[var(--surface-card)] overflow-hidden shadow-2xl"
          >
            <div className="flex items-center justify-between px-4 py-3 border-b border-[var(--border-subtle)]">
              <div className="min-w-0">
                <p className="text-sm font-black truncate">
                  {lightboxPhoto.displayTitleFa || lightboxPhoto.originalTitle}
                </p>
                <p className="text-[11px] text-[var(--foreground-muted)] font-mono" dir="ltr">
                  {lightboxPhoto.originalFilename}
                  {lightboxPhoto.width && lightboxPhoto.height
                    ? ` • ${lightboxPhoto.width}×${lightboxPhoto.height}px`
                    : ''}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setLightboxPhoto(null)}
                className="p-2 rounded-lg bg-[var(--surface-sunken)] cursor-pointer"
              >
                <X size={16} />
              </button>
            </div>
            <div className="bg-black flex items-center justify-center max-h-[75vh] overflow-auto">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={lightboxPhoto.resolvedOriginalUrl}
                alt={lightboxPhoto.originalTitle}
                className="max-h-[75vh] w-auto object-contain"
              />
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
