'use client';

import React, { useMemo, useRef, useState } from 'react';
import {
  Bold,
  Columns2,
  Eye,
  FileSpreadsheet,
  Heading2,
  Heading3,
  ImagePlus,
  Italic,
  Maximize2,
  Minimize2,
  PenLine,
  Quote,
  Sigma,
  Sparkles,
  Superscript,
} from 'lucide-react';
import type { Locale } from '@makaremi/shared';
import { renderSafeMarkdown } from '@/lib/markdown';
import { validateAndStandardiseClientFile } from '@/lib/studio/media-gatekeeper';

interface RichBiDiMarkdownEditorProps {
  value: string;
  onChange: (nextValue: string) => void;
  locale: Locale;
  placeholder?: string;
}

type EditorViewMode = 'write' | 'split' | 'preview';

export function RichBiDiMarkdownEditor({
  value,
  onChange,
  locale,
  placeholder,
}: RichBiDiMarkdownEditorProps) {
  const [viewMode, setViewMode] = useState<EditorViewMode>('split');
  const [zenFullscreen, setZenFullscreen] = useState(false);
  const [mathemeOpen, setMathemeOpen] = useState(false);
  const [uploadingInlineImg, setUploadingInlineImg] = useState(false);
  const [uploadPct, setUploadPct] = useState<number | null>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const stats = useMemo(() => {
    const plain = (value || '')
      .replace(/https?:\/\/\S+/g, ' ')
      .replace(/[#>*_`~\[\]()|]/g, ' ')
      .trim();
    const words = plain ? plain.split(/\s+/).filter(Boolean).length : 0;
    const readingMin = Math.max(1, Math.round(words / 190));
    const footnotes = (value.match(/\[\^[^\]]+\]:/g) || []).length;
    const headings = (value.match(/^#{2,4}\s+/gm) || []).length;
    return { words, readingMin, footnotes, headings };
  }, [value]);

  const insertAroundSelection = (before: string, after = '', defaultInner = '') => {
    const el = textareaRef.current;
    if (!el) {
      onChange(`${value}${before}${defaultInner}${after}`);
      return;
    }
    const start = el.selectionStart ?? value.length;
    const end = el.selectionEnd ?? value.length;
    const selected = value.slice(start, end) || defaultInner;
    const next = `${value.slice(0, start)}${before}${selected}${after}${value.slice(end)}`;
    onChange(next);
    requestAnimationFrame(() => {
      el.focus();
      const cursor = start + before.length + selected.length;
      el.setSelectionRange(cursor, cursor);
    });
  };

  const insertFootnote = () => {
    const existingNums = Array.from(value.matchAll(/\[\^(\d+)\]/g)).map((m) =>
      Number.parseInt(m[1], 10)
    );
    const nextNum = existingNums.length > 0 ? Math.max(...existingNums) + 1 : 1;
    const el = textareaRef.current;
    const pos = el?.selectionEnd ?? value.length;
    const withRef = `${value.slice(0, pos)}[^${nextNum}]${value.slice(pos)}`;
    const trimmed = withRef.trimEnd();
    const next = `${trimmed}\n\n[^${nextNum}]: توضیح یا منبع پانویس شماره ${nextNum} را اینجا بنویسید.`;
    onChange(next);
  };

  const insertScholarlyTable = () => {
    const tpl = `\n\n| محور تحلیل | دیدگاه بالینی / پژوهشی | مصداق یا شاهد |\n| --- | --- | --- |\n| مورد اول | توضیح علمی | ارجاع |\n| مورد دوم | توضیح تکمیلی | ارجاع |\n\n`;
    insertAroundSelection(tpl, '', '');
  };

  const applyPersianPolish = () => {
    const polished = value
      .replace(/ي/g, 'ی')
      .replace(/ك/g, 'ک')
      .replace(/\b(می|نمی)\s+(?=[\u0600-\u06FF])/g, '$1\u200c')
      .replace(/([\u0600-\u06FF])\s+(های|هایی|هاست|تر|ترین)\b/g, '$1\u200c$2')
      .replace(/[ \t]{2,}/g, ' ');
    onChange(polished);
  };

  const handleInlineImageFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    setUploadingInlineImg(true);
    setUploadPct(0);
    try {
      const res = await validateAndStandardiseClientFile(
        file,
        'article_or_exhibition_cover',
        (pct) => setUploadPct(pct)
      );
      if (res.ok) {
        const imgUrl = res.asset.url || res.asset.dataUrl;
        const defaultCaption = file.name.replace(/\.[^.]+$/, '').replace(/[-_]+/g, ' ');
        insertAroundSelection(`\n\n![${defaultCaption}](${imgUrl})\n\n`, '', '');
      }
    } finally {
      setUploadingInlineImg(false);
      setUploadPct(null);
    }
  };

  const containerClass = zenFullscreen
    ? 'fixed inset-3 sm:inset-6 z-50 flex flex-col rounded-3xl bg-[var(--surface-card)] border-2 border-[var(--primary)] shadow-2xl p-4 sm:p-6'
    : 'rounded-2xl bg-[var(--surface-sunken)] border border-[var(--border-medium)] overflow-hidden';

  return (
    <div className={containerClass}>
      {/* Top Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-2 px-3 py-2.5 bg-[var(--surface-card)] border-b border-[var(--border-subtle)]">
        <div className="flex flex-wrap items-center gap-1">
          <button
            type="button"
            onClick={() => insertAroundSelection('\n## ', '\n', 'عنوان بخش اصلی')}
            title="سرفصل اصلی (H2)"
            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-bold hover:bg-[var(--surface-sunken)] text-[var(--foreground)]"
          >
            <Heading2 size={15} />
            <span>سرفصل</span>
          </button>
          <button
            type="button"
            onClick={() => insertAroundSelection('\n### ', '\n', 'زیربخش')}
            title="زیربخش (H3)"
            className="inline-flex items-center gap-1 px-2 py-1.5 rounded-lg text-xs font-bold hover:bg-[var(--surface-sunken)] text-[var(--foreground)]"
          >
            <Heading3 size={15} />
          </button>
          <button
            type="button"
            onClick={() => insertAroundSelection('**', '**', 'عبارت کلیدی')}
            title="درشت (Bold)"
            className="p-1.5 rounded-lg hover:bg-[var(--surface-sunken)] text-[var(--foreground)]"
          >
            <Bold size={15} />
          </button>
          <button
            type="button"
            onClick={() => insertAroundSelection('*', '*', 'اصطلاح')}
            title="مورب (Italic)"
            className="p-1.5 rounded-lg hover:bg-[var(--surface-sunken)] text-[var(--foreground)]"
          >
            <Italic size={15} />
          </button>
          <button
            type="button"
            onClick={() => insertAroundSelection('\n> ', '\n', 'نقل‌قول علمی یا بیت شعر...')}
            title="نقل‌قول یا بیت شعر"
            className="inline-flex items-center gap-1 px-2 py-1.5 rounded-lg text-xs font-semibold hover:bg-[var(--surface-sunken)] text-[var(--foreground)]"
          >
            <Quote size={14} />
            <span className="hidden sm:inline">نقل‌قول/شعر</span>
          </button>

          <button
            type="button"
            onClick={insertFootnote}
            title="افزودن پانویس دوطرفه علمی [^n]"
            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-bold bg-[var(--primary)]/10 text-[var(--primary)] hover:bg-[var(--primary)]/20"
          >
            <Superscript size={14} />
            <span>پانویس علمی</span>
          </button>

          <button
            type="button"
            onClick={insertScholarlyTable}
            title="درج جدول پژوهشی"
            className="inline-flex items-center gap-1 px-2 py-1.5 rounded-lg text-xs font-semibold hover:bg-[var(--surface-sunken)] text-[var(--foreground)]"
          >
            <FileSpreadsheet size={14} />
            <span className="hidden sm:inline">جدول</span>
          </button>

          <button
            type="button"
            disabled={uploadingInlineImg}
            onClick={() => fileInputRef.current?.click()}
            title="آپلود و درج تصویر میانی با زیرنویس"
            className="inline-flex items-center gap-1 px-2 py-1.5 rounded-lg text-xs font-semibold hover:bg-[var(--surface-sunken)] text-[var(--foreground)] disabled:opacity-50"
          >
            <ImagePlus size={14} />
            <span className="hidden sm:inline">
              {uploadingInlineImg
                ? `آپلود ${uploadPct ?? 0}%`
                : 'تصویر میانی'}
            </span>
          </button>
          <input
            ref={fileInputRef}
            type="file"
            accept="image/jpeg,image/png,image/webp"
            onChange={handleInlineImageFile}
            className="hidden"
          />

          <div className="relative">
            <button
              type="button"
              onClick={() => setMathemeOpen((v) => !v)}
              title="درج ماتم‌ها و نمادهای لکانی"
              className="inline-flex items-center gap-1 px-2 py-1.5 rounded-lg text-xs font-semibold hover:bg-[var(--surface-sunken)] text-[var(--foreground)]"
            >
              <Sigma size={14} />
              <span className="hidden md:inline">ماتم لکانی</span>
            </button>
            {mathemeOpen && (
              <div className="absolute top-full start-0 mt-1 z-30 w-56 rounded-xl bg-[var(--surface-card)] border border-[var(--border-medium)] shadow-xl p-2 grid grid-cols-2 gap-1.5 text-xs">
                {[
                  { label: 'S(Ⱥ) دال فقدان', code: '$S(\\not A)$' },
                  { label: 'S̸ ◊ a فانتسم', code: '$\\$ \\diamond a$' },
                  { label: 'S / s دال و مدلول', code: '$\\frac{S}{s}$' },
                  { label: 'Φ فالوس نمادین', code: '$\\Phi$' },
                ].map((item) => (
                  <button
                    key={item.code}
                    type="button"
                    onClick={() => {
                      insertAroundSelection(` ${item.code} `, '', '');
                      setMathemeOpen(false);
                    }}
                    className="text-start px-2 py-1.5 rounded-lg hover:bg-[var(--surface-sunken)] font-mono text-[11px] text-[var(--foreground)]"
                  >
                    {item.label}
                  </button>
                ))}
              </div>
            )}
          </div>

          {locale === 'fa' && (
            <button
              type="button"
              onClick={applyPersianPolish}
              title="استانداردسازی نیم‌فاصله‌ها و ی/ک فارسی"
              className="inline-flex items-center gap-1 px-2 py-1.5 rounded-lg text-xs font-semibold text-emerald-700 dark:text-emerald-400 hover:bg-emerald-500/10"
            >
              <Sparkles size={14} />
              <span className="hidden md:inline">نیم‌فاصله</span>
            </button>
          )}
        </div>

        {/* View Mode Switcher & Zen Mode */}
        <div className="flex items-center gap-1">
          <div className="inline-flex rounded-xl bg-[var(--surface-sunken)] p-0.5 border border-[var(--border-subtle)] text-xs">
            <button
              type="button"
              onClick={() => setViewMode('write')}
              className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg font-bold transition-colors ${
                viewMode === 'write'
                  ? 'bg-[var(--primary)] text-[var(--primary-foreground)]'
                  : 'text-[var(--foreground-muted)] hover:text-[var(--foreground)]'
              }`}
            >
              <PenLine size={12} />
              <span>نگارش</span>
            </button>
            <button
              type="button"
              onClick={() => setViewMode('split')}
              className={`hidden md:inline-flex items-center gap-1 px-2.5 py-1 rounded-lg font-bold transition-colors ${
                viewMode === 'split'
                  ? 'bg-[var(--primary)] text-[var(--primary-foreground)]'
                  : 'text-[var(--foreground-muted)] hover:text-[var(--foreground)]'
              }`}
            >
              <Columns2 size={12} />
              <span>دوکادره زنده</span>
            </button>
            <button
              type="button"
              onClick={() => setViewMode('preview')}
              className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg font-bold transition-colors ${
                viewMode === 'preview'
                  ? 'bg-[var(--primary)] text-[var(--primary-foreground)]'
                  : 'text-[var(--foreground-muted)] hover:text-[var(--foreground)]'
              }`}
            >
              <Eye size={12} />
              <span>پیش‌نمایش</span>
            </button>
          </div>

          <button
            type="button"
            onClick={() => setZenFullscreen((z) => !z)}
            title={zenFullscreen ? 'خروج از حالت تمام‌صفحه' : 'تمرکز تمام‌صفحه (Zen Mode)'}
            className="p-1.5 rounded-lg border border-[var(--border-subtle)] bg-[var(--surface-sunken)] text-[var(--foreground)] hover:border-[var(--primary)]"
          >
            {zenFullscreen ? <Minimize2 size={14} /> : <Maximize2 size={14} />}
          </button>
        </div>
      </div>

      {/* Editor / Split Live Preview Canvas */}
      <div
        className={`grid flex-1 ${
          viewMode === 'split' ? 'grid-cols-1 md:grid-cols-2 divide-y md:divide-y-0 md:divide-x md:divide-x-reverse divide-[var(--border-subtle)]' : 'grid-cols-1'
        }`}
      >
        {viewMode !== 'preview' && (
          <textarea
            ref={textareaRef}
            dir="auto"
            rows={zenFullscreen ? 22 : 12}
            value={value}
            onChange={(e) => onChange(e.target.value)}
            placeholder={
              placeholder ||
              'متن مقاله را اینجا بنویسید یا فایل Word (.docx) خود را در کادر بالای فرم رها کنید تا با سرفصل‌ها و پانویس‌ها استخراج شود...'
            }
            className="w-full h-full min-h-[280px] resize-y bg-[var(--surface-sunken)] p-4 text-sm sm:text-base leading-loose text-[var(--foreground)] focus:outline-none font-serif"
          />
        )}

        {viewMode !== 'write' && (
          <div className="p-4 sm:p-5 bg-[var(--surface-card)] overflow-y-auto max-h-[540px] space-y-3">
            <div className="text-[11px] font-bold text-[var(--primary)] border-b border-[var(--border-subtle)] pb-1.5 flex items-center justify-between">
              <span>پیش‌نمایش زندهٔ صفحه‌آرایی در سایت</span>
              <span className="font-mono text-[var(--foreground-muted)]">AST 2.0</span>
            </div>
            {value.trim() ? (
              <div className="font-serif text-sm sm:text-base leading-loose">
                {renderSafeMarkdown(value, { locale, enableSidenotes: false })}
              </div>
            ) : (
              <p className="text-xs text-[var(--foreground-muted)] italic py-8 text-center">
                با شروع نگارش یا بارگذاری فایل Word، پیش‌نمایش دقیق مقاله با پانویس‌ها، جدول‌ها و سرفصل‌ها در این ستون نمایش داده می‌شود.
              </p>
            )}
          </div>
        )}
      </div>

      {/* Bottom Editorial Telemetry Bar */}
      <div className="flex flex-wrap items-center justify-between gap-2 px-3.5 py-2 bg-[var(--surface-card)] border-t border-[var(--border-subtle)] text-[11px] text-[var(--foreground-muted)]">
        <div className="flex flex-wrap items-center gap-3 tabular-nums">
          <span>
            <strong className="text-[var(--foreground)]">{stats.words.toLocaleString('fa-IR')}</strong> کلمه
          </span>
          <span>•</span>
          <span>
            زمان مطالعه: <strong className="text-[var(--foreground)]">{stats.readingMin.toLocaleString('fa-IR')} دقیقه</strong>
          </span>
          <span>•</span>
          <span>
            سرفصل‌ها: <strong className="text-[var(--foreground)]">{stats.headings.toLocaleString('fa-IR')}</strong>
          </span>
          <span>•</span>
          <span>
            پانویس‌ها: <strong className="text-[var(--foreground)]">{stats.footnotes.toLocaleString('fa-IR')}</strong>
          </span>
        </div>
        <span className="text-[10px] font-mono">BiDi Auto • RTL/LTR Safe</span>
      </div>
    </div>
  );
}
