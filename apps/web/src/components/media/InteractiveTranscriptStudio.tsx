'use client';

import React, {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { useRouter } from 'next/navigation';
import {
  AlignJustify,
  ArrowDown,
  Bookmark,
  BookmarkCheck,
  BookOpen,
  Check,
  ChevronDown,
  ChevronUp,
  Clock,
  Copy,
  Download,
  FileText,
  Link2,
  ListOrdered,
  MessageSquareQuote,
  Moon,
  Play,
  Printer,
  Search,
  SlidersHorizontal,
  Sparkles,
  Sun,
  X,
} from 'lucide-react';
import { renderSafeMarkdown } from '@/lib/markdown';
import {
  exportTranscriptMarkdown,
  exportTranscriptPlainText,
  exportTranscriptSrt,
  exportTranscriptVtt,
  formatClock,
  normalizeTranscriptSearch,
  type StructuredTranscript,
  type TedParagraph,
  type TranscriptCue,
} from '@/lib/media/transcript-engine';
import type {
  ContentPillar,
  Locale,
  VideoTranscriptRecord,
} from '@makaremi/shared';
import {
  GlossaryAnnotatedText,
  GlossaryPopoverCard,
  useCompiledGlossaryMatcher,
  type GlossaryLiteItem,
} from './GlossaryInlineHighlighter';
import type {
  StudioFontScale,
  StudioPreferences,
  StudioSurfaceTone,
  TranscriptViewMode,
  VideoBookmarkItem,
} from './useSyncTranscript';

interface InteractiveTranscriptStudioProps {
  title: string;
  slug: string;
  pillar?: ContentPillar;
  siteLocale: Locale;
  contentLocale: Locale;
  structured: StructuredTranscript;
  transcriptMethod?: VideoTranscriptRecord['method'] | null;
  activeCueIndex: number;
  activeParagraphIndex: number;
  activeChapterIndex: number;
  currentTime: number;
  prefs: StudioPreferences;
  onUpdatePref: <K extends keyof StudioPreferences>(
    key: K,
    value: StudioPreferences[K]
  ) => void;
  isUserBrowsing: boolean;
  onUserManualScroll: () => void;
  onResumeSync: () => void;
  onSeekSeconds?: (seconds: number) => void;
  bookmarks: VideoBookmarkItem[];
  onToggleBookmark: (cueIndex: number) => void;
  onExportBookmarksMarkdown: () => string;
  glossaryTerms?: GlossaryLiteItem[];
  searchInputRef?: React.RefObject<HTMLInputElement | null>;
  onSearchMatchesChange?: (timestamps: number[], queryLabel: string) => void;
  /** Viewport-bounded scrollable side panel on desktop Split mode */
  boundedHeight?: boolean;
  languageSwitchSlot?: React.ReactNode;
}

interface SelectionPopoverState {
  quote: string;
  cueIndex: number | null;
  startSec: number | null;
  top: number;
  left: number;
}

function triggerBlobDownload(content: string, filename: string, mime: string) {
  const blob = new Blob([content], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}

// Memoized TED Paragraph Item — re-renders ONLY when its own active state, bookmark, or search match changes!
const TedParagraphBlock = React.memo(function TedParagraphBlock({
  paragraph,
  cues,
  activeCueIndex,
  isActiveParagraph,
  activeMatchCueIndex,
  matchedCueSet,
  bookmarkedCueSet,
  hasSearch,
  onSeekSeconds,
  onToggleBookmark,
  onCopyTimestampLink,
  onAskAiForMoment,
  copiedLinkSec,
  matcher,
  onSelectGlossaryTerm,
  tx,
}: {
  paragraph: TedParagraph;
  cues: TranscriptCue[];
  activeCueIndex: number;
  isActiveParagraph: boolean;
  activeMatchCueIndex: number;
  matchedCueSet: Set<number>;
  bookmarkedCueSet: Set<number>;
  hasSearch: boolean;
  onSeekSeconds?: (sec: number) => void;
  onToggleBookmark: (cueIndex: number) => void;
  onCopyTimestampLink: (sec: number) => void;
  onAskAiForMoment: (text: string, sec: number) => void;
  copiedLinkSec: number | null;
  matcher: ReturnType<typeof useCompiledGlossaryMatcher>;
  onSelectGlossaryTerm: (term: GlossaryLiteItem, rect: DOMRect) => void;
  tx: (fa: string, fr: string, en: string) => string;
}) {
  const firstCueIdx = paragraph.cueIndices[0] ?? 0;
  const isBookmarked = paragraph.cueIndices.some((ci) => bookmarkedCueSet.has(ci));
  const hasMatchInPara =
    hasSearch && paragraph.cueIndices.some((ci) => matchedCueSet.has(ci));
  const firstCueSec = Math.floor(paragraph.startSec);

  return (
    <div className="transcript-cv-block space-y-2.5">
      {paragraph.chapterTitle && (
        <div className="pt-3 pb-1 flex items-center gap-2 text-xs font-extrabold text-[var(--primary)] border-t border-[var(--border-subtle)] first:border-t-0 first:pt-0">
          <BookOpen size={13} className="shrink-0" />
          <span>{paragraph.chapterTitle}</span>
          <span dir="ltr" className="font-mono text-[10px] text-[var(--foreground-muted)]">
            ({paragraph.stamp})
          </span>
        </div>
      )}

      <article
        data-para-idx={paragraph.index}
        className={`group relative rounded-2xl p-3.5 sm:p-4 transition-[background-color,border-color,box-shadow] duration-200 border ${
          isActiveParagraph
            ? 'bg-[var(--surface-artifact)] border-[var(--border-artifact)] shadow-[var(--shadow-sm)] border-s-[3px] border-s-[var(--primary)]'
            : hasMatchInPara
              ? 'bg-[var(--accent-gold)]/5 border-[var(--accent-gold)]/35'
              : 'bg-transparent border-transparent hover:bg-[var(--surface-sunken)]/55 hover:border-[var(--border-subtle)]'
        }`}
      >
        {/* Marginal Timestamp + Quick Scholarly Actions */}
        <div className="flex items-center justify-between gap-2 mb-2">
          <button
            type="button"
            onClick={() => onSeekSeconds?.(paragraph.startSec)}
            disabled={!onSeekSeconds}
            title={tx(
              'پرش بدون ریلود ویدیو به این بند',
              'Aller à ce paragraphe',
              'Seek video to this paragraph'
            )}
            className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md font-mono text-[11px] font-bold transition-colors cursor-pointer disabled:cursor-default ${
              isActiveParagraph
                ? 'bg-[var(--primary)] text-[var(--primary-foreground)]'
                : 'bg-[var(--surface-sunken)] text-[var(--foreground-muted)] hover:text-[var(--primary)] hover:bg-[var(--primary-light)]'
            }`}
          >
            <Play size={9} className="fill-current" />
            <span dir="ltr">{paragraph.stamp}</span>
          </button>

          <div className="flex items-center gap-1 opacity-80 sm:opacity-0 sm:group-hover:opacity-100 focus-within:opacity-100 transition-opacity duration-150">
            <button
              type="button"
              onClick={() => onCopyTimestampLink(firstCueSec)}
              title={tx('کپی پیوند مستقیم این لحظه', 'Copier le lien horodaté', 'Copy timestamped URL')}
              className="p-1.5 rounded-lg hover:bg-[var(--surface-card)] text-[var(--foreground-muted)] hover:text-[var(--primary)] cursor-pointer"
            >
              {copiedLinkSec === firstCueSec ? (
                <Check size={12} className="text-emerald-600" />
              ) : (
                <Link2 size={12} />
              )}
            </button>

            <button
              type="button"
              onClick={() => onToggleBookmark(firstCueIdx)}
              title={tx('افزودن/حذف نشانک مطالعه', 'Marquer ce passage', 'Bookmark moment')}
              className={`p-1.5 rounded-lg hover:bg-[var(--surface-card)] cursor-pointer ${
                isBookmarked
                  ? 'text-[var(--accent-gold)] opacity-100'
                  : 'text-[var(--foreground-muted)] hover:text-[var(--accent-gold)]'
              }`}
            >
              {isBookmarked ? <BookmarkCheck size={12} /> : <Bookmark size={12} />}
            </button>

            <button
              type="button"
              onClick={() => {
                const fullParaText = paragraph.cueIndices
                  .map((ci) => cues[ci]?.text || '')
                  .join(' ')
                  .slice(0, 320);
                onAskAiForMoment(fullParaText, firstCueSec);
              }}
              title={tx(
                'پرسش از دستیار هوشمند دربارهٔ این بند',
                'Interroger l’assistant IA sur ce passage',
                'Ask AI Assistant about this passage'
              )}
              className="p-1.5 rounded-lg hover:bg-[var(--surface-card)] text-[var(--foreground-muted)] hover:text-[var(--primary)] cursor-pointer"
            >
              <Sparkles size={12} />
            </button>
          </div>
        </div>

        {/* Continuous Literary Paragraph Flow with Sentence-Level Interactive Cues */}
        <p className="transcript-reading-text text-[0.96rem] sm:text-base leading-[2.05] text-[var(--foreground)]">
          {paragraph.cueIndices.map((cueIdx, pos) => {
            const cue = cues[cueIdx];
            if (!cue) return null;
            const isCueActive = cueIdx === activeCueIndex;
            const isCuePast = activeCueIndex >= 0 && cueIdx < activeCueIndex;
            const isFocusedSearchHit = cueIdx === activeMatchCueIndex;
            const isSearchHit = hasSearch && matchedCueSet.has(cueIdx);

            return (
              <React.Fragment key={cueIdx}>
                <span
                  role={onSeekSeconds ? 'button' : undefined}
                  tabIndex={onSeekSeconds ? 0 : undefined}
                  aria-current={isCueActive ? 'location' : undefined}
                  data-cue-idx={cueIdx}
                  onClick={() => onSeekSeconds?.(cue.startSec)}
                  onKeyDown={(e) => {
                    if ((e.key === 'Enter' || e.key === ' ') && onSeekSeconds) {
                      e.preventDefault();
                      onSeekSeconds(cue.startSec);
                    }
                  }}
                  className={`rounded-md px-0.5 py-0.5 box-decoration-clone transition-[background-color,color] duration-150 ${
                    onSeekSeconds ? 'cursor-pointer' : ''
                  } ${
                    isCueActive
                      ? 'bg-[var(--primary-light)] text-[var(--foreground)] font-semibold shadow-[inset_0_-2px_0_var(--primary)]'
                      : isFocusedSearchHit
                        ? 'bg-[var(--accent-gold)]/30 text-[var(--foreground)] font-semibold ring-1 ring-[var(--accent-gold)]'
                        : isSearchHit
                          ? 'bg-[var(--accent-gold)]/15 text-[var(--foreground)]'
                          : isCuePast
                            ? 'text-[var(--foreground)]/78 hover:bg-[var(--surface-sunken)] hover:text-[var(--foreground)]'
                            : 'text-[var(--foreground)] hover:bg-[var(--surface-sunken)]'
                  }`}
                >
                  <GlossaryAnnotatedText
                    text={cue.text}
                    matcher={matcher}
                    onSelectTerm={onSelectGlossaryTerm}
                  />
                </span>
                {pos < paragraph.cueIndices.length - 1 ? ' ' : ''}
              </React.Fragment>
            );
          })}
        </p>
      </article>
    </div>
  );
});

export function InteractiveTranscriptStudio({
  title,
  slug,
  pillar = 'cultural_strategy',
  siteLocale,
  contentLocale,
  structured,
  transcriptMethod,
  activeCueIndex,
  activeParagraphIndex,
  activeChapterIndex,
  currentTime,
  prefs,
  onUpdatePref,
  isUserBrowsing,
  onUserManualScroll,
  onResumeSync,
  onSeekSeconds,
  bookmarks,
  onToggleBookmark,
  onExportBookmarksMarkdown,
  glossaryTerms,
  searchInputRef,
  onSearchMatchesChange,
  boundedHeight = false,
  languageSwitchSlot,
}: InteractiveTranscriptStudioProps) {
  const router = useRouter();
  const isFa = siteLocale === 'fa';
  const isFr = siteLocale === 'fr';
  const tx = useCallback(
    (fa: string, fr: string, en: string) => (isFa ? fa : isFr ? fr : en),
    [isFa, isFr]
  );

  const scrollContainerRef = useRef<HTMLDivElement | null>(null);
  const transcriptBodyRef = useRef<HTMLDivElement | null>(null);
  const isProgrammaticScrollRef = useRef<boolean>(false);
  const programmaticTimerRef = useRef<number | null>(null);

  const [searchQuery, setSearchQuery] = useState('');
  const [activeMatchPos, setActiveMatchPos] = useState(0);
  const [filterBookmarksOnly, setFilterBookmarksOnly] = useState(false);
  const [showComfortMenu, setShowComfortMenu] = useState(false);
  const [copiedFull, setCopiedFull] = useState(false);
  const [copiedLinkSec, setCopiedLinkSec] = useState<number | null>(null);
  const [copiedQuoteToast, setCopiedQuoteToast] = useState(false);
  const [activeGlossaryPopover, setActiveGlossaryPopover] = useState<{
    term: GlossaryLiteItem;
    rect: DOMRect;
  } | null>(null);
  const [selectionPopover, setSelectionPopover] =
    useState<SelectionPopoverState | null>(null);

  const glossaryMatcher = useCompiledGlossaryMatcher(
    glossaryTerms,
    prefs.glossaryHighlights
  );

  const handleSelectGlossaryTerm = useCallback(
    (term: GlossaryLiteItem, rect: DOMRect) => {
      setActiveGlossaryPopover({ term, rect });
    },
    []
  );

  // Compute search matches with Persian normalization + compound ZWNJ tolerance
  const normalizedQuery = useMemo(
    () => normalizeTranscriptSearch(searchQuery),
    [searchQuery]
  );
  const compactQuery = useMemo(
    () => normalizedQuery.replace(/\s+/g, ''),
    [normalizedQuery]
  );

  const matchedCueIndices = useMemo(() => {
    if (!normalizedQuery || structured.mode !== 'timed') return [];
    const hits: number[] = [];
    for (let i = 0; i < structured.cues.length; i++) {
      const c = structured.cues[i];
      if (
        c.normText.includes(normalizedQuery) ||
        (compactQuery.length >= 3 && c.compactNormText.includes(compactQuery)) ||
        c.stamp.includes(normalizedQuery)
      ) {
        hits.push(i);
      }
    }
    return hits;
  }, [compactQuery, normalizedQuery, structured.cues, structured.mode]);

  const matchedEditorialIndices = useMemo(() => {
    if (!normalizedQuery || structured.mode !== 'editorial') return [];
    const hits: number[] = [];
    for (let i = 0; i < structured.editorialParagraphs.length; i++) {
      const norm = normalizeTranscriptSearch(structured.editorialParagraphs[i]);
      if (
        norm.includes(normalizedQuery) ||
        (compactQuery.length >= 3 && norm.replace(/\s+/g, '').includes(compactQuery))
      ) {
        hits.push(i);
      }
    }
    return hits;
  }, [compactQuery, normalizedQuery, structured.editorialParagraphs, structured.mode]);

  const matchedCueSet = useMemo(
    () => new Set(matchedCueIndices),
    [matchedCueIndices]
  );
  const bookmarkedCueSet = useMemo(
    () => new Set(bookmarks.map((b) => b.cueIndex)),
    [bookmarks]
  );

  // Reset active match cursor when search query changes & emit timeline heatmap ticks
  useEffect(() => {
    setActiveMatchPos(0);
    if (!onSearchMatchesChange) return;
    if (!normalizedQuery || matchedCueIndices.length === 0) {
      onSearchMatchesChange([], '');
      return;
    }
    const timestamps = matchedCueIndices.map((idx) => structured.cues[idx].startSec);
    onSearchMatchesChange(timestamps, searchQuery.trim());
  }, [matchedCueIndices, normalizedQuery, onSearchMatchesChange, searchQuery, structured.cues]);

  // Zero-DOM-mutation CSS Custom Highlight API (`CSS.highlights`) registration
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const cssAny = (window as unknown as { CSS?: { highlights?: Map<string, unknown> } }).CSS;
    const HighlightCtor = (window as unknown as { Highlight?: new (...ranges: Range[]) => unknown }).Highlight;
    if (!cssAny?.highlights || !HighlightCtor) return;

    cssAny.highlights.delete('makaremi-transcript-match');
    const q = searchQuery.trim().toLowerCase();
    if (!q || q.length < 2 || !transcriptBodyRef.current) return;

    try {
      const ranges: Range[] = [];
      const walker = document.createTreeWalker(
        transcriptBodyRef.current,
        NodeFilter.SHOW_TEXT
      );
      let node: Node | null;
      while ((node = walker.nextNode())) {
        const raw = (node.textContent || '').toLowerCase();
        if (!raw) continue;
        let fromIdx = 0;
        let hitIdx: number;
        while ((hitIdx = raw.indexOf(q, fromIdx)) !== -1) {
          const r = document.createRange();
          r.setStart(node, hitIdx);
          r.setEnd(node, hitIdx + q.length);
          ranges.push(r);
          fromIdx = hitIdx + q.length;
          if (ranges.length >= 250) break;
        }
        if (ranges.length >= 250) break;
      }
      if (ranges.length > 0) {
        cssAny.highlights.set('makaremi-transcript-match', new HighlightCtor(...ranges));
      }
    } catch {
      // ignore range errors during rapid DOM transitions
    }

    return () => {
      cssAny.highlights?.delete('makaremi-transcript-match');
    };
  }, [ prefs.viewMode, searchQuery, structured]);

  // Isolated internal panel scroll helper (NEVER moves window.scroll!)
  const scrollCueIntoPanelCenter = useCallback((cueIdx: number, instant = false) => {
    const container = scrollContainerRef.current;
    if (!container) return;
    const targetEl = container.querySelector<HTMLElement>(`[data-cue-idx="${cueIdx}"]`);
    if (!targetEl) return;

    const containerRect = container.getBoundingClientRect();
    const targetRect = targetEl.getBoundingClientRect();
    const relativeTop = targetRect.top - containerRect.top + container.scrollTop;
    const desiredScrollTop = Math.max(0, relativeTop - container.clientHeight * 0.34);

    const prefersReduced =
      typeof window !== 'undefined' &&
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

    isProgrammaticScrollRef.current = true;
    if (programmaticTimerRef.current) {
      window.clearTimeout(programmaticTimerRef.current);
    }

    container.scrollTo({
      top: desiredScrollTop,
      behavior: instant || prefersReduced ? 'auto' : 'smooth',
    });

    programmaticTimerRef.current = window.setTimeout(() => {
      isProgrammaticScrollRef.current = false;
    }, 520);
  }, []);

  // Auto-scroll active sentence smoothly when sync is locked & no active search overriding view
  useEffect(() => {
    if (structured.mode !== 'timed') return;
    if (activeCueIndex < 0) return;
    if (!prefs.autoScroll || isUserBrowsing) return;
    if (normalizedQuery.length > 0 || filterBookmarksOnly) return;
    if (prefs.viewMode === 'chapters') return;

    scrollCueIntoPanelCenter(activeCueIndex, false);
  }, [
    activeCueIndex,
    filterBookmarksOnly,
    isUserBrowsing,
    normalizedQuery.length,
    prefs.autoScroll,
    prefs.viewMode,
    scrollCueIntoPanelCenter,
    structured.mode,
  ]);

  const jumpToSearchMatch = useCallback(
    (nextPos: number) => {
      if (matchedCueIndices.length === 0) return;
      const wrapped =
        ((nextPos % matchedCueIndices.length) + matchedCueIndices.length) %
        matchedCueIndices.length;
      setActiveMatchPos(wrapped);
      const targetCueIdx = matchedCueIndices[wrapped];
      if (prefs.viewMode === 'chapters') {
        onUpdatePref('viewMode', 'ted');
      }
      setTimeout(() => {
        scrollCueIntoPanelCenter(targetCueIdx, false);
      }, 20);
    },
    [matchedCueIndices, onUpdatePref, prefs.viewMode, scrollCueIntoPanelCenter]
  );

  // Selection-to-Quote & Timestamped Citation Popover inside Transcript
  useEffect(() => {
    const onSelectionCheck = () => {
      const sel = window.getSelection();
      if (!sel || sel.isCollapsed) {
        setSelectionPopover(null);
        return;
      }
      const txt = sel.toString().trim();
      if (txt.length < 16 || txt.length > 460) {
        setSelectionPopover(null);
        return;
      }
      const bodyEl = transcriptBodyRef.current;
      if (!bodyEl || !sel.anchorNode || !bodyEl.contains(sel.anchorNode)) {
        setSelectionPopover(null);
        return;
      }

      const anchorEl =
        sel.anchorNode instanceof HTMLElement
          ? sel.anchorNode
          : sel.anchorNode.parentElement;
      const cueNode = anchorEl?.closest<HTMLElement>('[data-cue-idx]');
      const cueIdx = cueNode ? Number(cueNode.getAttribute('data-cue-idx')) : null;
      const startSec =
        cueIdx !== null && Number.isFinite(cueIdx) && structured.cues[cueIdx]
          ? Math.floor(structured.cues[cueIdx].startSec)
          : null;

      const range = sel.getRangeAt(0);
      const rect = range.getBoundingClientRect();
      setSelectionPopover({
        quote: txt,
        cueIndex: cueIdx,
        startSec,
        top: Math.max(12, rect.top - 48),
        left: Math.min(
          window.innerWidth - 180,
          Math.max(180, rect.left + rect.width / 2)
        ),
      });
    };

    document.addEventListener('mouseup', onSelectionCheck);
    document.addEventListener('keyup', onSelectionCheck);
    return () => {
      document.removeEventListener('mouseup', onSelectionCheck);
      document.removeEventListener('keyup', onSelectionCheck);
    };
  }, [structured.cues]);

  const buildTimestampUrl = useCallback((sec?: number | null) => {
    if (typeof window === 'undefined') return '';
    const base = `${window.location.origin}${window.location.pathname}`;
    return sec && sec > 0 ? `${base}?t=${Math.floor(sec)}` : base;
  }, []);

  const handleCopyTimestampLink = useCallback(
    (sec: number) => {
      const url = buildTimestampUrl(sec);
      void navigator.clipboard?.writeText(url);
      setCopiedLinkSec(sec);
      setTimeout(() => setCopiedLinkSec(null), 1800);
    },
    [buildTimestampUrl]
  );

  const handleAskAiForMoment = useCallback(
    (excerpt: string, sec?: number | null) => {
      const stampInfo =
        sec !== null && sec !== undefined ? ` (دقیقه ${formatClock(sec)})` : '';
      const prompt = isFa
        ? `تبیین و تحلیل این فراز از سخنرانی «${title}»${stampInfo}: «${excerpt}»`
        : isFr
          ? `Expliquez ce passage de la conférence « ${title} »${sec ? ` (${formatClock(sec)})` : ''} : « ${excerpt} »`
          : `Explain this excerpt from the lecture "${title}"${sec ? ` (${formatClock(sec)})` : ''}: "${excerpt}"`;
      router.push(`/${siteLocale}/assistant?q=${encodeURIComponent(prompt)}`);
    },
    [isFa, isFr, router, siteLocale, title]
  );

  const handleCopySelectionQuote = () => {
    if (!selectionPopover) return;
    const stampLabel =
      selectionPopover.startSec !== null
        ? isFa
          ? `، دقیقه ${formatClock(selectionPopover.startSec)}`
          : ` (${formatClock(selectionPopover.startSec)})`
        : '';
    const link = buildTimestampUrl(selectionPopover.startSec);
    const author = isFa ? 'دکتر حسن مکارمی' : 'Dr Hassan Makaremi';
    const formatted = `«${selectionPopover.quote}»\n— ${author}، «${title}»${stampLabel}\n${link}`;
    void navigator.clipboard?.writeText(formatted);
    setCopiedQuoteToast(true);
    setTimeout(() => setCopiedQuoteToast(false), 1800);
  };

  const handleDownloadSelectionSvgCard = () => {
    if (!selectionPopover) return;
    const accent =
      pillar === 'psychoanalysis'
        ? '#0D615B'
        : pillar === 'art_calligraphy'
          ? '#1B2F6E'
          : pillar === 'human_rights_dadkhahi'
            ? '#881337'
            : '#92400E';

    const safeQuote = selectionPopover.quote
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;');
    const safeTitle = title
      .slice(0, 82)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;');
    const stampText =
      selectionPopover.startSec !== null
        ? `⏱ ${formatClock(selectionPopover.startSec)} • makaremi.com`
        : 'makaremi.com';

    const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="1080" height="1080" viewBox="0 0 1080 1080">
  <rect width="1080" height="1080" fill="#FBF9F5"/>
  <rect x="44" y="44" width="992" height="992" rx="28" fill="none" stroke="${accent}" stroke-width="3" opacity="0.35"/>
  <text x="540" y="142" text-anchor="middle" fill="${accent}" font-family="Vazirmatn, Georgia, serif" font-size="28" font-weight="bold">دکتر حسن مکارمی • Dr Hassan Makaremi</text>
  <foreignObject x="108" y="220" width="864" height="590">
    <div xmlns="http://www.w3.org/1999/xhtml" dir="auto" style="font-family: Vazirmatn, Georgia, serif; font-size: 35px; line-height: 1.88; color: #1A1A18; text-align: center;">
      «${safeQuote}»
    </div>
  </foreignObject>
  <text x="540" y="895" text-anchor="middle" fill="#44403C" font-family="Vazirmatn, Georgia, serif" font-size="23">${safeTitle}</text>
  <text x="540" y="958" text-anchor="middle" fill="${accent}" font-family="monospace" font-size="21" font-weight="bold">${stampText}</text>
</svg>`;

    triggerBlobDownload(svg, `${slug}-quote.svg`, 'image/svg+xml;charset=utf-8');
  };

  const handleCopyFullTranscript = async () => {
    const plain = exportTranscriptPlainText(title, structured);
    try {
      await navigator.clipboard.writeText(plain);
      setCopiedFull(true);
      setTimeout(() => setCopiedFull(false), 2000);
    } catch {
      // ignore clipboard error
    }
  };

  const provenanceLabel =
    transcriptMethod === 'professor_edited'
      ? tx('تأییدشده در پیشخوان', 'Vérifié dans l’atelier', 'Editorial Verified')
      : transcriptMethod === 'vault_editorial'
        ? tx('متن آرشیو رسمی', 'Texte d’archive', 'Official Archive Text')
        : transcriptMethod === 'youtube_captions' || transcriptMethod === 'asr_verified'
          ? tx('متن همگام زمان‌دار', 'Transcription synchronisée', 'Synced Transcript')
          : null;

  const activeMatchCueIndex =
    matchedCueIndices.length > 0 ? matchedCueIndices[activeMatchPos] ?? -1 : -1;

  const activeCue = activeCueIndex >= 0 ? structured.cues[activeCueIndex] : null;
  const showReturnToLivePill =
    structured.mode === 'timed' &&
    activeCue !== null &&
    (isUserBrowsing || !prefs.autoScroll) &&
    prefs.viewMode !== 'chapters';

  const contentDir = contentLocale === 'fa' ? 'rtl' : 'ltr';

  // Filter paragraphs/cues when "Bookmarks only" is active
  const displayedParagraphs = useMemo(() => {
    if (!filterBookmarksOnly) return structured.paragraphs;
    return structured.paragraphs.filter((p) =>
      p.cueIndices.some((ci) => bookmarkedCueSet.has(ci))
    );
  }, [bookmarkedCueSet, filterBookmarksOnly, structured.paragraphs]);

  const displayedTimelineCues = useMemo(() => {
    if (filterBookmarksOnly) {
      return structured.cues.filter((c) => bookmarkedCueSet.has(c.index));
    }
    return structured.cues;
  }, [bookmarkedCueSet, filterBookmarksOnly, structured.cues]);

  const hasContent =
    structured.cues.length > 0 || structured.editorialParagraphs.length > 0;

  return (
    <section
      id="video-transcript"
      aria-label={tx(
        'دفتر قرائت هماهنگ سخنرانی',
        'Studio de transcription synchronisée',
        'Synchronized Interactive Transcript'
      )}
      data-font-scale={prefs.fontScale}
      data-surface-tone={prefs.surfaceTone}
      className={`video-transcript-studio relative flex flex-col rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface-card)] shadow-[var(--shadow-md)] overflow-hidden ${
        boundedHeight ? 'lg:h-[calc(100vh-6.5rem)] lg:max-h-[920px] min-h-[520px]' : ''
      }`}
    >
      {/* Floating Selection Timestamped Quote Toolbar */}
      {selectionPopover && (
        <div
          data-selection-popover="true"
          style={{
            top: `${selectionPopover.top}px`,
            left: `${selectionPopover.left}px`,
          }}
          className="no-print fixed -translate-x-1/2 z-50 flex items-center gap-1 rounded-xl bg-[var(--surface-card)] border border-[var(--primary)] shadow-2xl px-2 py-1.5 text-xs"
        >
          <button
            type="button"
            onClick={handleCopySelectionQuote}
            className="inline-flex items-center gap-1 px-2 py-1 rounded-lg hover:bg-[var(--surface-sunken)] font-bold text-[var(--foreground)] cursor-pointer"
          >
            {copiedQuoteToast ? (
              <Check size={12} className="text-emerald-600" />
            ) : (
              <Copy size={12} />
            )}
            <span>
              {selectionPopover.startSec !== null
                ? tx(
                    `نقل‌قول (${formatClock(selectionPopover.startSec)})`,
                    `Citation (${formatClock(selectionPopover.startSec)})`,
                    `Cite (${formatClock(selectionPopover.startSec)})`
                  )
                : tx('کپی نقل‌قول', 'Copier', 'Copy Quote')}
            </span>
          </button>

          <button
            type="button"
            onClick={handleDownloadSelectionSvgCard}
            className="inline-flex items-center gap-1 px-2 py-1 rounded-lg hover:bg-[var(--surface-sunken)] font-bold text-[var(--primary)] cursor-pointer"
          >
            <MessageSquareQuote size={12} />
            <span>{tx('کارت گرافیکی', 'Carte SVG', 'Quote Card')}</span>
          </button>

          <button
            type="button"
            onClick={() =>
              handleAskAiForMoment(selectionPopover.quote, selectionPopover.startSec)
            }
            className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-[var(--primary)]/12 text-[var(--primary)] font-bold hover:bg-[var(--primary)]/20 cursor-pointer"
          >
            <Sparkles size={12} />
            <span>{tx('پرسش از دستیار', 'Assistant IA', 'Ask AI')}</span>
          </button>
        </div>
      )}

      {/* Floating Inline Glossary Definition Card */}
      {activeGlossaryPopover && (
        <GlossaryPopoverCard
          term={activeGlossaryPopover.term}
          locale={siteLocale}
          anchorRect={activeGlossaryPopover.rect}
          onClose={() => setActiveGlossaryPopover(null)}
        />
      )}

      {/* Studio Companion Sticky Header */}
      <div className="no-print shrink-0 bg-[var(--surface-sunken)]/85 backdrop-blur-sm border-b border-[var(--border-subtle)] p-3.5 space-y-2.5">
        {/* Top Row: Title + Word Stats + Comfort `Aa` Menu */}
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            <FileText size={16} className="text-[var(--primary)] shrink-0" />
            <h2 className="text-sm font-extrabold text-[var(--foreground)] truncate">
              {tx('متن هماهنگ گفتار', 'Transcription interactive', 'Interactive Transcript')}
            </h2>
            {provenanceLabel && (
              <span className="hidden sm:inline-flex px-2 py-0.5 rounded-full bg-[var(--primary-light)] text-[var(--primary)] text-[10px] font-bold shrink-0">
                {provenanceLabel}
              </span>
            )}
          </div>

          <div className="flex items-center gap-1.5 text-xs">
            {structured.totalWords > 20 && (
              <span className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-[var(--surface-card)] border border-[var(--border-subtle)] text-[10px] font-mono text-[var(--foreground-muted)]">
                <Clock size={11} />
                <span>
                  {tx(
                    `${structured.readMinutes.toLocaleString('fa-IR')} دقیقه (${structured.totalWords.toLocaleString('fa-IR')} واژه)`,
                    `${structured.readMinutes} min (${structured.totalWords} mots)`,
                    `${structured.readMinutes}m (${structured.totalWords.toLocaleString()}w)`
                  )}
                </span>
              </span>
            )}

            {/* Bookmarks Filter Pill */}
            {bookmarks.length > 0 && structured.mode === 'timed' && (
              <button
                type="button"
                onClick={() => setFilterBookmarksOnly((v) => !v)}
                title={tx('نمایش نشانک‌های ذخیره‌شدهٔ من', 'Voir mes favoris', 'Filter my saved bookmarks')}
                className={`inline-flex items-center gap-1 px-2 py-1 rounded-lg border text-[11px] font-bold transition-colors cursor-pointer ${
                  filterBookmarksOnly
                    ? 'bg-[var(--accent-gold)] text-white border-[var(--accent-gold)]'
                    : 'bg-[var(--surface-card)] text-[var(--accent-gold)] border-[var(--border-subtle)] hover:border-[var(--accent-gold)]'
                }`}
              >
                <BookmarkCheck size={12} />
                <span>{bookmarks.length}</span>
              </button>
            )}

            {/* Reading Comfort & Export Popover Trigger (`Aa`) */}
            <div className="relative">
              <button
                type="button"
                onClick={() => setShowComfortMenu((v) => !v)}
                aria-expanded={showComfortMenu}
                title={tx('تنظیمات قلم، رنگ کاغذ، واژه‌نامه و دانلود', 'Réglages de lecture et export', 'Reading settings & export')}
                className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border text-[11px] font-bold transition-colors cursor-pointer ${
                  showComfortMenu
                    ? 'bg-[var(--primary)] text-[var(--primary-foreground)] border-[var(--primary)]'
                    : 'bg-[var(--surface-card)] text-[var(--foreground)] border-[var(--border-subtle)] hover:border-[var(--primary)]'
                }`}
              >
                <SlidersHorizontal size={12} />
                <span>Aa</span>
              </button>

              {showComfortMenu && (
                <div className="absolute end-0 mt-2 w-72 rounded-2xl bg-[var(--surface-card)] border border-[var(--border-medium)] shadow-[var(--shadow-artifact)] p-3.5 space-y-3 z-40 text-xs">
                  {/* Font Scale */}
                  <div className="space-y-1.5">
                    <span className="text-[11px] font-bold text-[var(--foreground-muted)] block">
                      {tx('اندازهٔ قلم مطالعه', 'Taille du texte', 'Reading font size')}
                    </span>
                    <div className="grid grid-cols-3 gap-1.5">
                      {(
                        [
                          { id: 'normal', label: 'A' },
                          { id: 'lg', label: 'A+' },
                          { id: 'xl', label: 'A++' },
                        ] as Array<{ id: StudioFontScale; label: string }>
                      ).map((opt) => (
                        <button
                          key={opt.id}
                          type="button"
                          onClick={() => onUpdatePref('fontScale', opt.id)}
                          className={`py-1.5 rounded-lg font-mono font-bold border cursor-pointer ${
                            prefs.fontScale === opt.id
                              ? 'bg-[var(--primary)] text-[var(--primary-foreground)] border-[var(--primary)]'
                              : 'bg-[var(--surface-sunken)] text-[var(--foreground)] border-[var(--border-subtle)]'
                          }`}
                        >
                          {opt.label}
                        </button>
                      ))}
                    </div>
                  </div>

                  {/* Surface Tone */}
                  <div className="space-y-1.5">
                    <span className="text-[11px] font-bold text-[var(--foreground-muted)] block">
                      {tx('رنگ صفحهٔ قرائت', 'Teinte du papier', 'Paper surface')}
                    </span>
                    <div className="grid grid-cols-3 gap-1.5">
                      {(
                        [
                          { id: 'default', label: tx('استاندارد', 'Standard', 'Default'), icon: Sun },
                          { id: 'sepia', label: tx('کاغذی گرم', 'Sépia', 'Sepia'), icon: BookOpen },
                          { id: 'night', label: tx('شب', 'Nuit', 'Night'), icon: Moon },
                        ] as Array<{ id: StudioSurfaceTone; label: string; icon: typeof Sun }>
                      ).map((tone) => {
                        const Icon = tone.icon;
                        return (
                          <button
                            key={tone.id}
                            type="button"
                            onClick={() => onUpdatePref('surfaceTone', tone.id)}
                            className={`inline-flex items-center justify-center gap-1 py-1.5 rounded-lg font-bold border text-[11px] cursor-pointer ${
                              prefs.surfaceTone === tone.id
                                ? 'bg-[var(--primary)] text-[var(--primary-foreground)] border-[var(--primary)]'
                                : 'bg-[var(--surface-sunken)] text-[var(--foreground)] border-[var(--border-subtle)]'
                            }`}
                          >
                            <Icon size={11} />
                            <span>{tone.label}</span>
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  {/* Toggles: Auto-Scroll & Inline Glossary */}
                  <div className="space-y-1.5 pt-1 border-t border-[var(--border-subtle)]">
                    {structured.mode === 'timed' && (
                      <label className="flex items-center justify-between gap-2 py-1 cursor-pointer">
                        <span className="font-semibold text-[var(--foreground)]">
                          {tx('اسکرول خودکار همگام با صدا', 'Défilement auto', 'Auto-scroll with audio')}
                        </span>
                        <input
                          type="checkbox"
                          checked={prefs.autoScroll}
                          onChange={(e) => onUpdatePref('autoScroll', e.target.checked)}
                          className="accent-[var(--primary)] w-4 h-4 cursor-pointer"
                        />
                      </label>
                    )}

                    <label className="flex items-center justify-between gap-2 py-1 cursor-pointer">
                      <span className="font-semibold text-[var(--foreground)]">
                        {tx('تشخیص زندهٔ اصطلاحات واژه‌نامه', 'Glossaire interactif', 'Inline glossary terms')}
                      </span>
                      <input
                        type="checkbox"
                        checked={prefs.glossaryHighlights}
                        onChange={(e) => onUpdatePref('glossaryHighlights', e.target.checked)}
                        className="accent-[var(--primary)] w-4 h-4 cursor-pointer"
                      />
                    </label>
                  </div>

                  {/* Export & Copy Actions */}
                  {hasContent && (
                    <div className="space-y-1.5 pt-2 border-t border-[var(--border-subtle)]">
                      <span className="text-[11px] font-bold text-[var(--foreground-muted)] block">
                        {tx('استخراج و دانلود متن پژوهشی', 'Exporter la transcription', 'Export & Citation')}
                      </span>
                      <div className="grid grid-cols-2 gap-1.5">
                        <button
                          type="button"
                          onClick={handleCopyFullTranscript}
                          className="inline-flex items-center justify-center gap-1 py-1.5 rounded-lg bg-[var(--surface-sunken)] border border-[var(--border-subtle)] hover:border-[var(--primary)] font-bold cursor-pointer"
                        >
                          {copiedFull ? <Check size={12} className="text-emerald-600" /> : <Copy size={12} />}
                          <span>{copiedFull ? tx('کپی شد', 'Copié', 'Copied') : tx('کپی کامل', 'Copier', 'Copy All')}</span>
                        </button>

                        <button
                          type="button"
                          onClick={() => window.print()}
                          className="inline-flex items-center justify-center gap-1 py-1.5 rounded-lg bg-[var(--surface-sunken)] border border-[var(--border-subtle)] hover:border-[var(--primary)] font-bold cursor-pointer"
                        >
                          <Printer size={12} />
                          <span>{tx('چاپ علمی', 'Imprimer', 'Print')}</span>
                        </button>

                        <button
                          type="button"
                          onClick={() =>
                            triggerBlobDownload(
                              exportTranscriptMarkdown(title, buildTimestampUrl(), structured),
                              `${slug}.md`,
                              'text/markdown;charset=utf-8'
                            )
                          }
                          className="inline-flex items-center justify-center gap-1 py-1.5 rounded-lg bg-[var(--surface-sunken)] border border-[var(--border-subtle)] hover:border-[var(--primary)] font-mono font-bold cursor-pointer"
                        >
                          <Download size={12} />
                          <span dir="ltr">.md</span>
                        </button>

                        {structured.mode === 'timed' ? (
                          <button
                            type="button"
                            onClick={() =>
                              triggerBlobDownload(
                                exportTranscriptSrt(structured),
                                `${slug}.srt`,
                                'application/x-subrip;charset=utf-8'
                              )
                            }
                            className="inline-flex items-center justify-center gap-1 py-1.5 rounded-lg bg-[var(--surface-sunken)] border border-[var(--border-subtle)] hover:border-[var(--primary)] font-mono font-bold cursor-pointer"
                          >
                            <Download size={12} />
                            <span dir="ltr">.srt</span>
                          </button>
                        ) : (
                          <button
                            type="button"
                            onClick={() =>
                              triggerBlobDownload(
                                exportTranscriptPlainText(title, structured),
                                `${slug}.txt`,
                                'text/plain;charset=utf-8'
                              )
                            }
                            className="inline-flex items-center justify-center gap-1 py-1.5 rounded-lg bg-[var(--surface-sunken)] border border-[var(--border-subtle)] hover:border-[var(--primary)] font-mono font-bold cursor-pointer"
                          >
                            <Download size={12} />
                            <span dir="ltr">.txt</span>
                          </button>
                        )}

                        {structured.mode === 'timed' && (
                          <button
                            type="button"
                            onClick={() =>
                              triggerBlobDownload(
                                exportTranscriptVtt(structured),
                                `${slug}.vtt`,
                                'text/vtt;charset=utf-8'
                              )
                            }
                            className="inline-flex items-center justify-center gap-1 py-1.5 rounded-lg bg-[var(--surface-sunken)] border border-[var(--border-subtle)] hover:border-[var(--primary)] font-mono font-bold cursor-pointer"
                          >
                            <Download size={12} />
                            <span dir="ltr">.vtt</span>
                          </button>
                        )}

                        {bookmarks.length > 0 && (
                          <button
                            type="button"
                            onClick={() =>
                              triggerBlobDownload(
                                onExportBookmarksMarkdown(),
                                `${slug}-bookmarks.md`,
                                'text/markdown;charset=utf-8'
                              )
                            }
                            className="inline-flex items-center justify-center gap-1 py-1.5 rounded-lg bg-[var(--accent-gold)]/15 text-[var(--accent-gold)] border border-[var(--accent-gold)]/30 font-bold cursor-pointer"
                          >
                            <BookmarkCheck size={12} />
                            <span>{tx('نشانک‌ها', 'Favoris', 'Bookmarks')}</span>
                          </button>
                        )}
                      </div>
                    </div>
                  )}
                </div>
              )}
            </div>
          </div>
        </div>

        {/* Optional Cross-Lingual Language Switcher Pill */}
        {languageSwitchSlot}

        {/* Row 2: View Switcher (TED Reading / YouTube Timeline / Chapters) + Instant Search */}
        {hasContent && (
          <div className="flex flex-wrap items-center gap-2">
            {structured.mode === 'timed' && (
              <div
                role="tablist"
                aria-label={tx('شیوهٔ نمایش متن', 'Mode de lecture', 'Transcript view mode')}
                className="inline-flex items-center p-0.5 rounded-xl bg-[var(--surface-card)] border border-[var(--border-subtle)]"
              >
                {(
                  [
                    {
                      id: 'ted',
                      label: tx('قرائت TED', 'Lecture TED', 'TED Read'),
                      icon: AlignJustify,
                      show: true,
                    },
                    {
                      id: 'timeline',
                      label: tx('خط زمانی', 'Chronologie', 'Timeline'),
                      icon: ListOrdered,
                      show: true,
                    },
                    {
                      id: 'chapters',
                      label: tx(
                        `فصل‌ها (${structured.chapters.length.toLocaleString(isFa ? 'fa-IR' : 'en-US')})`,
                        `Chapitres (${structured.chapters.length})`,
                        `Chapters (${structured.chapters.length})`
                      ),
                      icon: BookOpen,
                      show: structured.chapters.length > 1,
                    },
                  ] as Array<{
                    id: TranscriptViewMode;
                    label: string;
                    icon: typeof AlignJustify;
                    show: boolean;
                  }>
                )
                  .filter((t) => t.show)
                  .map((tab) => {
                    const Icon = tab.icon;
                    const active = prefs.viewMode === tab.id;
                    return (
                      <button
                        key={tab.id}
                        type="button"
                        role="tab"
                        aria-selected={active}
                        onClick={() => onUpdatePref('viewMode', tab.id)}
                        className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-bold transition-[background-color,color] duration-150 cursor-pointer ${
                          active
                            ? 'bg-[var(--primary)] text-[var(--primary-foreground)] shadow-xs'
                            : 'text-[var(--foreground-muted)] hover:text-[var(--foreground)]'
                        }`}
                      >
                        <Icon size={12} />
                        <span>{tab.label}</span>
                      </button>
                    );
                  })}
              </div>
            )}

            {/* Instant Search Bar with Prev/Next Hit Stepper */}
            <div className="relative flex-1 min-w-[180px] flex items-center gap-1">
              <div className="relative flex-1">
                <Search
                  size={13}
                  className="absolute top-1/2 -translate-y-1/2 start-2.5 text-[var(--foreground-muted)] pointer-events-none"
                />
                <input
                  ref={searchInputRef}
                  type="search"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      jumpToSearchMatch(e.shiftKey ? activeMatchPos - 1 : activeMatchPos + 1);
                    }
                  }}
                  placeholder={tx(
                    'جست‌وجو در متن سخنرانی (کلید /)...',
                    'Rechercher dans la conférence (/)...',
                    'Search transcript (/)...'
                  )}
                  className="w-full ps-8 pe-7 py-1.5 rounded-xl bg-[var(--surface-card)] border border-[var(--border-subtle)] text-xs text-[var(--foreground)] focus:outline-none focus:border-[var(--primary)]"
                />
                {searchQuery && (
                  <button
                    type="button"
                    aria-label={tx('پاک کردن جست‌وجو', 'Effacer', 'Clear search')}
                    onClick={() => setSearchQuery('')}
                    className="absolute top-1/2 -translate-y-1/2 end-2 text-[var(--foreground-muted)] hover:text-[var(--foreground)] cursor-pointer"
                  >
                    <X size={12} />
                  </button>
                )}
              </div>

              {normalizedQuery && structured.mode === 'timed' && (
                <div className="inline-flex items-center gap-0.5 px-1.5 py-1 rounded-xl bg-[var(--surface-card)] border border-[var(--border-subtle)] text-[10px] font-mono shrink-0">
                  <span className="px-1 font-bold text-[var(--primary)]" dir="ltr">
                    {matchedCueIndices.length > 0
                      ? `${activeMatchPos + 1}/${matchedCueIndices.length}`
                      : '0'}
                  </span>
                  {matchedCueIndices.length > 1 && (
                    <>
                      <button
                        type="button"
                        onClick={() => jumpToSearchMatch(activeMatchPos - 1)}
                        aria-label={tx('نتیجهٔ قبلی', 'Précédent', 'Previous match')}
                        className="p-0.5 rounded hover:bg-[var(--surface-sunken)] cursor-pointer"
                      >
                        <ChevronUp size={12} />
                      </button>
                      <button
                        type="button"
                        onClick={() => jumpToSearchMatch(activeMatchPos + 1)}
                        aria-label={tx('نتیجهٔ بعدی', 'Suivant', 'Next match')}
                        className="p-0.5 rounded hover:bg-[var(--surface-sunken)] cursor-pointer"
                      >
                        <ChevronDown size={12} />
                      </button>
                    </>
                  )}
                </div>
              )}
            </div>
          </div>
        )}
      </div>

      {/* Scrollable Transcript Reading Canvas */}
      <div
        ref={scrollContainerRef}
        onWheel={() => {
          if (!isProgrammaticScrollRef.current) onUserManualScroll();
        }}
        onTouchMove={() => {
          if (!isProgrammaticScrollRef.current) onUserManualScroll();
        }}
        onScroll={() => {
          if (showComfortMenu) setShowComfortMenu(false);
          if (activeGlossaryPopover) setActiveGlossaryPopover(null);
        }}
        className="flex-1 overflow-y-auto overscroll-contain p-4 sm:p-5 scroll-smooth"
      >
        <div
          ref={transcriptBodyRef}
          dir={contentDir}
          lang={contentLocale}
          className="space-y-3"
        >
          {!hasContent ? (
            <div className="p-6 rounded-xl bg-[var(--surface-sunken)] text-center text-xs text-[var(--foreground-muted)]">
              {tx(
                'متن کامل پیاده‌سازی‌شدهٔ این سخنرانی در حال حاضر ثبت نشده است.',
                'La transcription intégrale de cette intervention n’est pas disponible.',
                'The transcript for this session is currently unavailable.'
              )}
            </div>
          ) : structured.mode === 'editorial' ? (
            /* 72 Editorial Untimed Speeches — Serene Literary Reading Companion */
            <div className="space-y-4">
              {normalizedQuery && matchedEditorialIndices.length === 0 ? (
                <div className="p-6 rounded-xl bg-[var(--surface-sunken)] text-center text-xs text-[var(--foreground-muted)]">
                  {tx(
                    'هیچ بندی با عبارت جست‌وجوشده منطبق نیست.',
                    'Aucun passage trouvé.',
                    'No matching passages found.'
                  )}
                </div>
              ) : (
                structured.editorialParagraphs.map((para, idx) => {
                  const isHit =
                    normalizedQuery.length > 0 &&
                    matchedEditorialIndices.includes(idx);
                  return (
                    <div
                      key={idx}
                      className={`transcript-cv-block rounded-xl p-3 transition-colors ${
                        isHit
                          ? 'bg-[var(--accent-gold)]/12 ring-1 ring-[var(--accent-gold)]/40'
                          : ''
                      }`}
                    >
                      <div className="transcript-reading-text prose-content text-base leading-[2.05] text-[var(--foreground)]">
                        {renderSafeMarkdown(para, { locale: contentLocale })}
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          ) : prefs.viewMode === 'chapters' ? (
            /* Interactive Chapters Index View */
            <div className="space-y-2.5">
              {structured.chapters.map((ch, idx) => {
                const nextCh = structured.chapters[idx + 1];
                const endSec = nextCh ? nextCh.startSec : structured.estimatedDurationSec;
                const chDur = Math.max(0, endSec - ch.startSec);
                const isCurrent = idx === activeChapterIndex;
                const chProgress =
                  isCurrent && chDur > 0
                    ? Math.min(100, Math.max(0, ((currentTime - ch.startSec) / chDur) * 100))
                    : 0;

                return (
                  <button
                    key={`ch-${idx}-${ch.startSec}`}
                    type="button"
                    onClick={() => {
                      onSeekSeconds?.(ch.startSec);
                    }}
                    className={`w-full text-start rounded-2xl p-3.5 border transition-colors cursor-pointer space-y-2 ${
                      isCurrent
                        ? 'bg-[var(--surface-artifact)] border-[var(--primary)] shadow-[var(--shadow-sm)]'
                        : 'bg-[var(--surface-sunken)]/50 border-[var(--border-subtle)] hover:border-[var(--primary)]'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="inline-flex items-center gap-1.5 text-xs font-extrabold text-[var(--primary)]">
                        <span className="px-2 py-0.5 rounded-md bg-[var(--primary-light)] font-mono" dir="ltr">
                          {formatClock(ch.startSec)}
                        </span>
                        {isCurrent && (
                          <span className="text-[10px] px-2 py-0.5 rounded-full bg-[var(--primary)] text-[var(--primary-foreground)]">
                            {tx('در حال پخش', 'En cours', 'Playing')}
                          </span>
                        )}
                      </span>
                      {chDur > 0 && (
                        <span dir="ltr" className="text-[10px] font-mono text-[var(--foreground-muted)]">
                          {Math.max(1, Math.round(chDur / 60))} min
                        </span>
                      )}
                    </div>
                    <p className="text-sm font-bold text-[var(--foreground)] leading-relaxed">
                      {ch.title}
                    </p>
                    {isCurrent && (
                      <div dir="ltr" className="h-1 rounded-full bg-[var(--border-subtle)] overflow-hidden">
                        <div
                          className="h-full bg-[var(--primary)] transition-[width] duration-150 linear"
                          style={{ width: `${chProgress}%` }}
                        />
                      </div>
                    )}
                  </button>
                );
              })}
            </div>
          ) : prefs.viewMode === 'timeline' ? (
            /* YouTube-Style Precision Cue Timeline View */
            <div className="space-y-1.5">
              {displayedTimelineCues.length === 0 ? (
                <div className="p-6 rounded-xl bg-[var(--surface-sunken)] text-center text-xs text-[var(--foreground-muted)]">
                  {tx('هیچ نشانکی ثبت نشده است.', 'Aucun favori enregistré.', 'No bookmarks yet.')}
                </div>
              ) : (
                displayedTimelineCues.map((cue) => {
                  const isCurrent = cue.index === activeCueIndex;
                  const isHit = normalizedQuery.length > 0 && matchedCueSet.has(cue.index);
                  const isFocusedHit = cue.index === activeMatchCueIndex;
                  const isBookmarked = bookmarkedCueSet.has(cue.index);
                  const secFloor = Math.floor(cue.startSec);

                  return (
                    <div
                      key={cue.index}
                      data-cue-idx={cue.index}
                      onClick={() => onSeekSeconds?.(cue.startSec)}
                      className={`transcript-cv-cue group flex items-start gap-3 rounded-xl p-2.5 border transition-colors ${
                        onSeekSeconds ? 'cursor-pointer' : ''
                      } ${
                        isCurrent
                          ? 'bg-[var(--primary-light)]/75 border-[var(--primary)]/50 border-s-[3px] border-s-[var(--primary)]'
                          : isFocusedHit
                            ? 'bg-[var(--accent-gold)]/20 border-[var(--accent-gold)]'
                            : isHit
                              ? 'bg-[var(--accent-gold)]/10 border-[var(--accent-gold)]/30'
                              : 'bg-transparent border-transparent hover:bg-[var(--surface-sunken)]/70 hover:border-[var(--border-subtle)]'
                      }`}
                    >
                      <span
                        dir="ltr"
                        className={`mt-0.5 shrink-0 px-2 py-0.5 rounded-md font-mono text-[11px] font-bold ${
                          isCurrent
                            ? 'bg-[var(--primary)] text-[var(--primary-foreground)]'
                            : 'bg-[var(--surface-sunken)] text-[var(--foreground-muted)] group-hover:text-[var(--primary)]'
                        }`}
                      >
                        {cue.stamp}
                      </span>

                      <p
                        className={`transcript-reading-text flex-1 text-sm sm:text-[0.94rem] leading-relaxed ${
                          isCurrent ? 'font-semibold text-[var(--foreground)]' : 'text-[var(--foreground)]'
                        }`}
                      >
                        <GlossaryAnnotatedText
                          text={cue.text}
                          matcher={glossaryMatcher}
                          onSelectTerm={handleSelectGlossaryTerm}
                        />
                      </p>

                      <div
                        onClick={(e) => e.stopPropagation()}
                        className="shrink-0 flex items-center gap-0.5 opacity-80 sm:opacity-0 sm:group-hover:opacity-100 transition-opacity"
                      >
                        <button
                          type="button"
                          onClick={() => handleCopyTimestampLink(secFloor)}
                          title={tx('کپی لینک این ثانیه', 'Copier le lien', 'Copy timestamp URL')}
                          className="p-1 rounded-md hover:bg-[var(--surface-card)] text-[var(--foreground-muted)] hover:text-[var(--primary)] cursor-pointer"
                        >
                          {copiedLinkSec === secFloor ? (
                            <Check size={12} className="text-emerald-600" />
                          ) : (
                            <Link2 size={12} />
                          )}
                        </button>
                        <button
                          type="button"
                          onClick={() => onToggleBookmark(cue.index)}
                          title={tx('نشانک', 'Favori', 'Bookmark')}
                          className={`p-1 rounded-md hover:bg-[var(--surface-card)] cursor-pointer ${
                            isBookmarked
                              ? 'text-[var(--accent-gold)]'
                              : 'text-[var(--foreground-muted)] hover:text-[var(--accent-gold)]'
                          }`}
                        >
                          {isBookmarked ? <BookmarkCheck size={12} /> : <Bookmark size={12} />}
                        </button>
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          ) : (
            /* Default TED Continuous Literary Reading View */
            <div className="space-y-2">
              {displayedParagraphs.length === 0 ? (
                <div className="p-6 rounded-xl bg-[var(--surface-sunken)] text-center text-xs text-[var(--foreground-muted)]">
                  {tx('هیچ نشانکی در این سخنرانی ثبت نشده است.', 'Aucun favori.', 'No saved bookmarks yet.')}
                </div>
              ) : (
                displayedParagraphs.map((para) => (
                  <TedParagraphBlock
                    key={para.index}
                    paragraph={para}
                    cues={structured.cues}
                    activeCueIndex={activeCueIndex}
                    isActiveParagraph={para.index === activeParagraphIndex}
                    activeMatchCueIndex={activeMatchCueIndex}
                    matchedCueSet={matchedCueSet}
                    bookmarkedCueSet={bookmarkedCueSet}
                    hasSearch={normalizedQuery.length > 0}
                    onSeekSeconds={onSeekSeconds}
                    onToggleBookmark={onToggleBookmark}
                    onCopyTimestampLink={handleCopyTimestampLink}
                    onAskAiForMoment={handleAskAiForMoment}
                    copiedLinkSec={copiedLinkSec}
                    matcher={glossaryMatcher}
                    onSelectGlossaryTerm={handleSelectGlossaryTerm}
                    tx={tx}
                  />
                ))
              )}
            </div>
          )}
        </div>
      </div>

      {/* Intent-Aware "Return to Current Playback" Floating Pill (TED Signature UX) */}
      {showReturnToLivePill && activeCue && (
        <div className="no-print pointer-events-none absolute inset-x-0 bottom-3 flex justify-center px-4 z-20">
          <button
            type="button"
            onClick={() => {
              onResumeSync();
              scrollCueIntoPanelCenter(activeCueIndex, false);
            }}
            className="pointer-events-auto inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full bg-[var(--primary)] text-[var(--primary-foreground)] text-xs font-bold shadow-[var(--shadow-lg)] hover:bg-[var(--primary-hover)] transition-[transform,background-color] duration-150 ease-[var(--ease-emil-out)] cursor-pointer"
          >
            <ArrowDown size={13} />
            <span>
              {tx(
                `بازگشت به لحظهٔ پخش (${activeCue.stamp})`,
                `Revenir au direct (${activeCue.stamp})`,
                `Sync to live playback (${activeCue.stamp})`
              )}
            </span>
          </button>
        </div>
      )}
    </section>
  );
}
