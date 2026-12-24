'use client';

import React, { Suspense, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import {
  BookMarked,
  ChevronLeft,
  ChevronRight,
  Clock,
  FileDown,
  FileText,
  Rss,
  Search,
  Video,
  Volume2,
  X,
} from 'lucide-react';
import type { Article, ContentPillar, Locale } from '@makaremi/shared';
import { getLanguageDir, localizeTaxonomyTag, resolveWorkTranslation } from '@/lib/work-language';
import { cleanSummaryWithoutRawUrls } from '@/lib/link-labeler';
import { WorkLanguageBar } from '@/components/i18n/WorkLanguageBar';
import {
  CURATED_THEMATIC_DOSSIERS,
  getDossierLocalizedFields,
  resolveArticleDossierSlugs,
  sortArticlesForDossier,
} from '@/lib/articles/dossiers';

interface PaginatedArticlesGridProps {
  articles: Article[];
  locale: Locale;
  pillarSlug: string;
}

const PAGE_SIZE = 24;

type DecadeFilter = 'all' | '2020s' | '2010s' | '2000s' | 'pre2000';
type MediaFilter = 'all' | 'pdf' | 'av' | 'trilingual';
type SortMode = 'curated' | 'newest' | 'oldest' | 'reading_time';

function getPillarRouteSegment(pillar: ContentPillar, locale: Locale): string {
  switch (pillar) {
    case 'psychoanalysis':
      return locale === 'fr' ? 'psychanalyse' : 'psychoanalysis';
    case 'art_calligraphy':
      return 'art';
    case 'cultural_strategy':
      return 'strategy';
    case 'human_rights_dadkhahi':
      return 'human-rights';
  }
}

function getPillarDisplayLabel(pillar: ContentPillar | 'all', locale: Locale): string {
  const isFa = locale === 'fa';
  const isFr = locale === 'fr';
  switch (pillar) {
    case 'all':
      return isFa ? 'همه ستون‌ها' : isFr ? 'Tous les domaines' : 'All Pillars';
    case 'psychoanalysis':
      return isFa ? 'روانکاوی لکانی' : isFr ? 'Psychanalyse' : 'Psychoanalysis';
    case 'cultural_strategy':
      return isFa ? 'پژوهش، جامعه و راهبرد' : isFr ? 'Recherche & Société' : 'Research & Strategy';
    case 'art_calligraphy':
      return isFa ? 'هنر و خط‌نقاشی' : isFr ? 'Art & Calligraphie' : 'Art & Calligraphy';
    case 'human_rights_dadkhahi':
      return isFa ? 'حقوق بشر و دادخواهی' : isFr ? 'Droits Humains' : 'Human Rights';
  }
}

function normalizePillarParam(raw: string | null): ContentPillar | 'all' {
  if (!raw) return 'all';
  const v = raw.toLowerCase();
  if (v === 'psychoanalysis' || v === 'psychanalyse') return 'psychoanalysis';
  if (v === 'art' || v === 'art_calligraphy') return 'art_calligraphy';
  if (v === 'strategy' || v === 'cultural_strategy') return 'cultural_strategy';
  if (v === 'human-rights' || v === 'human_rights_dadkhahi' || v === 'dadkhahi') return 'human_rights_dadkhahi';
  return 'all';
}

function ArticlesUrlSync({
  onSync,
}: {
  onSync: (params: {
    pillar: ContentPillar | 'all';
    category: string;
    dossier: string | null;
    query: string | null;
    lang: 'all' | 'fa' | 'fr' | 'en' | null;
    view: 'all' | 'news' | 'blog' | null;
  }) => void;
}) {
  const searchParams = useSearchParams();
  useEffect(() => {
    const pParam = searchParams.get('pillar');
    const cParam = searchParams.get('category');
    const dParam = searchParams.get('dossier');
    const qParam = searchParams.get('q');
    const lParam = searchParams.get('lang');
    const vParam = searchParams.get('view');
    onSync({
      pillar: pParam ? normalizePillarParam(pParam) : 'all',
      category: cParam || 'all',
      dossier: dParam,
      query: qParam,
      lang:
        lParam === 'fa' || lParam === 'fr' || lParam === 'en' || lParam === 'all'
          ? lParam
          : null,
      view: vParam === 'news' || vParam === 'blog' || vParam === 'all' ? vParam : null,
    });
  }, [searchParams, onSync]);
  return null;
}

function isNewsArticle(art: Article): boolean {
  return (art.categories || []).some((c) => {
    const norm = c.trim().toLowerCase();
    return norm === 'اخبار' || norm === 'خبر' || norm === 'news' || norm === 'actualités' || norm === 'actualites';
  });
}

export function PaginatedArticlesGrid({
  articles,
  locale,
  pillarSlug,
}: PaginatedArticlesGridProps) {
  const isFa = locale === 'fa';
  const isFr = locale === 'fr';
  const tx = (fa: string, fr: string, en: string) => (isFa ? fa : isFr ? fr : en);
  const isUnifiedMode = pillarSlug === 'all';

  const [query, setQuery] = useState('');
  const [viewMode, setViewMode] = useState<'all' | 'news' | 'blog'>('all');
  const [langFilter, setLangFilter] = useState<'all' | 'fa' | 'fr' | 'en'>('all');
  const [pillarFilter, setPillarFilter] = useState<'all' | ContentPillar>('all');
  const [categoryFilter, setCategoryFilter] = useState<string>('all');
  const [dossierFilter, setDossierFilter] = useState<string>('all');
  const [decadeFilter, setDecadeFilter] = useState<DecadeFilter>('all');
  const [mediaFilter, setMediaFilter] = useState<MediaFilter>('all');
  const [sortMode, setSortMode] = useState<SortMode>('curated');
  const [page, setPage] = useState(1);
  const [showOriginalIds, setShowOriginalIds] = useState<Record<string, boolean>>({});

  // Full-text server search hits (searches inside full body_markdown & footnotes in <15ms)
  const [fullTextHits, setFullTextHits] = useState<Record<string, { score: number; snippet: string }> | null>(
    null
  );
  const [searchTookMs, setSearchTookMs] = useState<number | null>(null);

  useEffect(() => {
    const trimmed = query.trim();
    if (trimmed.length < 2) {
      setFullTextHits(null);
      setSearchTookMs(null);
      return;
    }

    const ctrl = new AbortController();
    const timer = setTimeout(async () => {
      try {
        const res = await fetch(
          `/api/articles/search?q=${encodeURIComponent(trimmed)}&locale=${locale}`,
          { signal: ctrl.signal }
        );
        if (!res.ok) return;
        const data = await res.json();
        if (data.ok && Array.isArray(data.hits)) {
          const map: Record<string, { score: number; snippet: string }> = {};
          for (const h of data.hits) {
            map[h.slug] = { score: h.score, snippet: h.snippet };
          }
          setFullTextHits(map);
          setSearchTookMs(typeof data.tookMs === 'number' ? data.tookMs : null);
        }
      } catch {
        // Ignore aborted search
      }
    }, 180);

    return () => {
      clearTimeout(timer);
      ctrl.abort();
    };
  }, [query, locale]);

  const toggleCardTranslation = (id: string) => {
    setShowOriginalIds((prev) => ({ ...prev, [id]: !prev[id] }));
  };

  const handleUrlSync = React.useCallback(
    (p: {
      pillar: ContentPillar | 'all';
      category: string;
      dossier: string | null;
      query: string | null;
      lang: 'all' | 'fa' | 'fr' | 'en' | null;
      view: 'all' | 'news' | 'blog' | null;
    }) => {
      setPillarFilter(p.pillar);
      setCategoryFilter(p.category);
      if (p.dossier) setDossierFilter(p.dossier);
      if (p.query) setQuery(p.query);
      if (p.lang) setLangFilter(p.lang);
      if (p.view) setViewMode(p.view);
      setPage(1);
    },
    []
  );

  const viewCounts = useMemo(() => {
    let news = 0;
    let blog = 0;
    for (const a of articles) {
      if (isNewsArticle(a)) news++;
      else blog++;
    }
    return { all: articles.length, news, blog };
  }, [articles]);

  // Precompute dossier membership per article
  const articleDossiersMap = useMemo(() => {
    const map = new Map<string, string[]>();
    for (const art of articles) {
      map.set(art.slug, resolveArticleDossierSlugs(art));
    }
    return map;
  }, [articles]);

  const dossierCounts = useMemo(() => {
    const counts: Record<string, number> = {};
    for (const d of CURATED_THEMATIC_DOSSIERS) counts[d.slug] = 0;
    for (const art of articles) {
      for (const ds of articleDossiersMap.get(art.slug) || []) {
        counts[ds] = (counts[ds] || 0) + 1;
      }
    }
    return counts;
  }, [articles, articleDossiersMap]);

  const pillarCounts = useMemo(() => {
    const counts: Record<string, number> = {
      all: articles.length,
      psychoanalysis: 0,
      cultural_strategy: 0,
      art_calligraphy: 0,
      human_rights_dadkhahi: 0,
    };
    for (const a of articles) {
      counts[a.pillar] = (counts[a.pillar] || 0) + 1;
    }
    return counts;
  }, [articles]);

  const topCategories = useMemo(() => {
    const counts = new Map<string, number>();
    for (const art of articles) {
      if (isUnifiedMode && pillarFilter !== 'all' && art.pillar !== pillarFilter) continue;
      for (const c of art.categories || []) {
        if (!c || c === 'طبقه بندی نشده' || c === 'Non classé' || c === 'Unclassified') continue;
        counts.set(c, (counts.get(c) || 0) + 1);
      }
    }
    return [...counts.entries()]
      .sort((a, b) => b[1] - a[1])
      .slice(0, 10);
  }, [articles, isUnifiedMode, pillarFilter]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    let list = articles.filter((art) => {
      const trans =
        art.translations?.find((t) => t.languages_code.startsWith(locale)) ||
        art.translations?.[0];

      if (isUnifiedMode && viewMode === 'news' && !isNewsArticle(art)) {
        return false;
      }
      if (isUnifiedMode && viewMode === 'blog' && isNewsArticle(art)) {
        return false;
      }
      if (isUnifiedMode && pillarFilter !== 'all' && art.pillar !== pillarFilter) {
        return false;
      }
      if (dossierFilter !== 'all') {
        const dList = articleDossiersMap.get(art.slug) || [];
        if (!dList.includes(dossierFilter)) return false;
      }
      if (categoryFilter !== 'all') {
        const cats = (art.categories || []).map((c) => c.toLowerCase());
        if (!cats.includes(categoryFilter.toLowerCase())) return false;
      }
      if (langFilter !== 'all') {
        const hasLang = art.translations?.some((t) => t.languages_code.startsWith(langFilter));
        if (!hasLang) return false;
      }
      if (decadeFilter !== 'all') {
        const yr = Number.parseInt((art.published_at || art.created_at || '').slice(0, 4), 10);
        if (Number.isFinite(yr)) {
          if (decadeFilter === '2020s' && yr < 2020) return false;
          if (decadeFilter === '2010s' && (yr < 2010 || yr > 2019)) return false;
          if (decadeFilter === '2000s' && (yr < 2000 || yr > 2009)) return false;
          if (decadeFilter === 'pre2000' && yr >= 2000) return false;
        }
      }
      if (mediaFilter !== 'all') {
        if (mediaFilter === 'pdf' && !art.pdf_url) return false;
        if (mediaFilter === 'av' && !art.youtube_video_id && !art.audio_narration_url) return false;
        if (mediaFilter === 'trilingual') {
          const langs = new Set(
            (art.translations || []).map((t) => t.languages_code.slice(0, 2).toLowerCase())
          );
          if (langs.size < 3) return false;
        }
      }

      if (!q) return true;
      if (fullTextHits) {
        if (fullTextHits[art.slug]) return true;
      }
      const hay = `${trans?.title || ''} ${trans?.subtitle || ''} ${trans?.executive_summary || ''} ${(art.categories || []).join(' ')}`.toLowerCase();
      return hay.includes(q);
    });

    if (dossierFilter !== 'all') {
      list = sortArticlesForDossier(list, dossierFilter);
    } else if (q && fullTextHits) {
      list = [...list].sort(
        (a, b) => (fullTextHits[b.slug]?.score || 0) - (fullTextHits[a.slug]?.score || 0)
      );
    } else if (sortMode === 'newest') {
      list = [...list].sort((a, b) =>
        (b.published_at || b.created_at || '').localeCompare(a.published_at || a.created_at || '')
      );
    } else if (sortMode === 'oldest') {
      list = [...list].sort((a, b) =>
        (a.published_at || a.created_at || '').localeCompare(b.published_at || b.created_at || '')
      );
    } else if (sortMode === 'reading_time') {
      list = [...list].sort(
        (a, b) => (b.reading_time_minutes || 1) - (a.reading_time_minutes || 1)
      );
    }

    return list;
  }, [
    articles,
    locale,
    isUnifiedMode,
    viewMode,
    pillarFilter,
    dossierFilter,
    articleDossiersMap,
    categoryFilter,
    langFilter,
    decadeFilter,
    mediaFilter,
    sortMode,
    query,
    fullTextHits,
  ]);

  const activeDossierDef = useMemo(
    () => CURATED_THEMATIC_DOSSIERS.find((d) => d.slug === dossierFilter) || null,
    [dossierFilter]
  );

  const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const safePage = Math.min(page, totalPages);
  const pageItems = filtered.slice((safePage - 1) * PAGE_SIZE, safePage * PAGE_SIZE);

  return (
    <div className="space-y-6">
      <Suspense fallback={null}>
        <ArticlesUrlSync onSync={handleUrlSync} />
      </Suspense>

      {/* News vs. Blog Dedicated Switcher (Separates News stream from Scholarly Blog essays cleanly) */}
      {isUnifiedMode && (
        <div
          role="tablist"
          aria-label={tx('تفکیک خبر و بلاگ', 'Actualités et Blog', 'News & Blog Views')}
          className="flex flex-wrap items-center gap-2 p-2 rounded-2xl bg-[var(--surface-card)] border border-[var(--border-subtle)]"
        >
          {(
            [
              {
                id: 'all',
                label: tx(
                  `همه مطالب خبر و بلاگ (${viewCounts.all})`,
                  `Tout : Actualités & Blog (${viewCounts.all})`,
                  `All News & Blog (${viewCounts.all})`
                ),
              },
              {
                id: 'news',
                label: tx(
                  `اخبار و رویدادها (${viewCounts.news})`,
                  `Actualités & Événements (${viewCounts.news})`,
                  `News & Events (${viewCounts.news})`
                ),
              },
              {
                id: 'blog',
                label: tx(
                  `بلاگ، یادداشت‌ها و مقالات پژوهشی (${viewCounts.blog})`,
                  `Blog & Essais (${viewCounts.blog})`,
                  `Blog & Research Essays (${viewCounts.blog})`
                ),
              },
            ] as const
          ).map((tab) => {
            const active = viewMode === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => {
                  setViewMode(tab.id);
                  setPage(1);
                }}
                className={`px-4 py-2 rounded-xl text-xs font-extrabold transition-all cursor-pointer tabular-nums ${
                  active
                    ? 'bg-[var(--primary)] text-[var(--primary-foreground)] shadow-xs'
                    : 'bg-[var(--surface-sunken)] text-[var(--foreground-muted)] hover:text-[var(--foreground)]'
                }`}
              >
                {tab.label}
              </button>
            );
          })}
        </div>
      )}

      {/* Curated Thematic Dossiers / Reading Paths Strip (Phase 5) */}
      {isUnifiedMode && (
        <section
          aria-label={tx(
            'پرونده‌های پژوهشی و مسیرهای مطالعاتی',
            'Dossiers thématiques et parcours de lecture',
            'Curated Thematic Dossiers & Reading Paths'
          )}
          className="rounded-3xl bg-[var(--surface-card)] border border-[var(--border-subtle)] p-5 space-y-4 shadow-xs"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <BookMarked size={18} className="text-[var(--primary)] shrink-0" />
              <div>
                <h2 className="text-sm sm:text-base font-extrabold text-[var(--foreground)]">
                  {tx(
                    'پرونده‌های پژوهشی و بسته‌های مطالعاتی موضوعی',
                    'Dossiers Thématiques & Parcours de Lecture',
                    'Curated Thematic Dossiers & Reading Guides'
                  )}
                </h2>
                <p className="text-xs text-[var(--foreground-muted)]">
                  {tx(
                    'برای ورود منظم به منظومهٔ فکری دکتر مکارمی، یکی از ویژه‌نامه‌های موضوعی زیر را انتخاب کنید:',
                    'Sélectionnez un dossier thématique pour explorer les articles dans un ordre progressif :',
                    'Select a curated thematic dossier for a guided foundational-to-advanced reading sequence:'
                  )}
                </p>
              </div>
            </div>

            {dossierFilter !== 'all' && (
              <button
                type="button"
                onClick={() => {
                  setDossierFilter('all');
                  setPage(1);
                }}
                className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl text-xs font-bold bg-[var(--surface-sunken)] border border-[var(--border-subtle)] text-[var(--primary)] cursor-pointer"
              >
                <X size={13} />
                <span>{tx('نمایش کل آرشیو', 'Tous les articles', 'Show All Articles')}</span>
              </button>
            )}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
            {CURATED_THEMATIC_DOSSIERS.map((dossier) => {
              const locFields = getDossierLocalizedFields(dossier, locale);
              const isSelected = dossierFilter === dossier.slug;
              const count = dossierCounts[dossier.slug] || 0;
              return (
                <button
                  key={dossier.slug}
                  type="button"
                  onClick={() => {
                    setDossierFilter(isSelected ? 'all' : dossier.slug);
                    setPillarFilter('all');
                    setPage(1);
                  }}
                  className={`text-start rounded-2xl border p-3.5 transition-all cursor-pointer flex flex-col justify-between gap-2 ${
                    isSelected
                      ? 'border-[var(--primary)] bg-[var(--primary)]/10 shadow-sm'
                      : 'border-[var(--border-subtle)] bg-[var(--surface-sunken)] hover:border-[var(--primary)]/60'
                  }`}
                >
                  <div className="space-y-1.5">
                    <span className="inline-block text-[10px] font-mono font-bold text-[var(--primary)]">
                      {locFields.badge}
                    </span>
                    <div className="text-xs font-extrabold text-[var(--foreground)] leading-snug line-clamp-2">
                      {locFields.title}
                    </div>
                  </div>
                  <span className="text-[11px] font-mono text-[var(--foreground-muted)] tabular-nums">
                    {isFa
                      ? `${count.toLocaleString('fa-IR')} جستار`
                      : isFr
                        ? `${count} articles`
                        : `${count} essays`}
                  </span>
                </button>
              );
            })}
          </div>

          {activeDossierDef && (
            <div className="rounded-2xl bg-[var(--primary)]/8 border border-[var(--primary)]/30 p-4 text-xs leading-relaxed text-[var(--foreground)]">
              <strong className="text-[var(--primary)] block mb-1">
                {getDossierLocalizedFields(activeDossierDef, locale).title}
              </strong>
              <span>{getDossierLocalizedFields(activeDossierDef, locale).description}</span>
            </div>
          )}
        </section>
      )}

      {/* Unified Pillar Tabs (shown in /articles mode) */}
      {isUnifiedMode && (
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2">
            {(['all', 'psychoanalysis', 'cultural_strategy', 'art_calligraphy', 'human_rights_dadkhahi'] as const).map(
              (pKey) => {
                const active = pillarFilter === pKey;
                return (
                  <button
                    key={pKey}
                    type="button"
                    onClick={() => {
                      setPillarFilter(pKey);
                      setCategoryFilter('all');
                      setPage(1);
                    }}
                    className={`px-3.5 py-2 rounded-xl text-xs font-bold transition-all cursor-pointer tabular-nums ${
                      active
                        ? 'bg-[var(--primary)] text-[var(--primary-foreground)] shadow-xs'
                        : 'bg-[var(--surface-sunken)] text-[var(--foreground-muted)] border border-[var(--border-subtle)] hover:text-[var(--foreground)]'
                    }`}
                  >
                    {getPillarDisplayLabel(pKey, locale)} ({pillarCounts[pKey] || 0})
                  </button>
                );
              }
            )}
          </div>

          <div className="flex items-center gap-2 text-xs">
            <a
              href={`/${locale}/articles/feed.xml`}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-[var(--surface-sunken)] border border-[var(--border-subtle)] hover:border-[var(--primary)] text-[var(--foreground)] font-mono"
              title="Full-Text Anti-Censorship RSS 2.0 Feed"
            >
              <Rss size={13} className="text-amber-600" />
              <span>RSS</span>
            </a>
            <a
              href={`/${locale}/articles/feed.json`}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-[var(--surface-sunken)] border border-[var(--border-subtle)] hover:border-[var(--primary)] text-[var(--foreground)] font-mono"
              title="JSON Feed 1.1"
            >
              <span>JSON Feed</span>
            </a>
          </div>
        </div>
      )}

      {/* Search, Advanced Era/Media/Sort & WP Categories Filter Toolbar */}
      <div className="space-y-3 p-4 rounded-2xl bg-[var(--surface-sunken)] border border-[var(--border-subtle)]">
        <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-4">
          <div className="relative flex-1">
            <Search
              size={15}
              className="absolute top-1/2 -translate-y-1/2 start-3.5 text-[var(--foreground-muted)] pointer-events-none"
            />
            <input
              type="search"
              value={query}
              onChange={(e) => {
                setQuery(e.target.value);
                setPage(1);
              }}
              placeholder={
                isFa
                  ? `جستجوی تمام‌متن در درون ${articles.length} مقاله، پانویس‌ها و واژگان لکانی...`
                  : isFr
                    ? `Recherche plein texte dans ${articles.length} articles et notes...`
                    : `Full-text search across ${articles.length} articles & footnotes...`
              }
              aria-label={tx('جستجو در مقالات', 'Rechercher des articles', 'Search articles')}
              className="w-full ps-10 pe-4 py-2 rounded-xl bg-[var(--surface-card)] border border-[var(--border-subtle)] text-xs text-[var(--foreground)] placeholder:text-[var(--foreground-muted)] focus:outline-none focus:border-[var(--primary)]"
            />
          </div>

          <div className="flex items-center gap-1.5 text-xs shrink-0">
            {(['all', 'fa', 'fr', 'en'] as const).map((code) => (
              <button
                key={code}
                type="button"
                onClick={() => {
                  setLangFilter(code);
                  setPage(1);
                }}
                className={`px-3 py-1.5 rounded-lg font-bold transition-colors cursor-pointer ${
                  langFilter === code
                    ? 'bg-[var(--primary)] text-[var(--primary-foreground)]'
                    : 'bg-[var(--surface-card)] text-[var(--foreground-muted)] border border-[var(--border-subtle)] hover:text-[var(--foreground)]'
                }`}
              >
                {code === 'all' ? tx('همه زبان‌ها', 'Tous', 'All') : code.toUpperCase()}
              </button>
            ))}
          </div>
        </div>

        {/* Era / Media / Sort Filter Row */}
        <div className="flex flex-wrap items-center justify-between gap-2 pt-1 text-xs">
          <div className="flex flex-wrap items-center gap-1.5">
            {(
              [
                { id: 'all', label: tx('همه قالب‌ها', 'Tous formats', 'All Formats') },
                { id: 'pdf', label: tx('دارای PDF', 'Avec PDF', 'Has PDF') },
                { id: 'av', label: tx('دارای ویدیو/صوت', 'Vidéo / Audio', 'Video / Audio') },
                { id: 'trilingual', label: tx('سه‌زبانه کامل', 'Trilingue', 'Trilingual') },
              ] as const
            ).map((mf) => (
              <button
                key={mf.id}
                type="button"
                onClick={() => {
                  setMediaFilter(mf.id);
                  setPage(1);
                }}
                className={`px-2.5 py-1 rounded-lg text-[11px] font-bold border cursor-pointer ${
                  mediaFilter === mf.id
                    ? 'bg-[var(--primary)] text-[var(--primary-foreground)] border-[var(--primary)]'
                    : 'bg-[var(--surface-card)] text-[var(--foreground-muted)] border-[var(--border-subtle)]'
                }`}
              >
                {mf.label}
              </button>
            ))}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <select
              aria-label={tx('فیلتر دهه انتشار', 'Décennie', 'Decade')}
              value={decadeFilter}
              onChange={(e) => {
                setDecadeFilter(e.target.value as DecadeFilter);
                setPage(1);
              }}
              className="px-2.5 py-1 rounded-lg bg-[var(--surface-card)] border border-[var(--border-subtle)] text-[11px] text-[var(--foreground)]"
            >
              <option value="all">{tx('همه دوره‌های زمانی', 'Toutes décennies', 'All Decades')}</option>
              <option value="2020s">2020–2026</option>
              <option value="2010s">2010–2019</option>
              <option value="2000s">2000–2009</option>
              <option value="pre2000">{tx('پیش از ۲۰۰۰', 'Avant 2000', 'Before 2000')}</option>
            </select>

            <select
              aria-label={tx('مرتب‌سازی مقالات', 'Trier par', 'Sort by')}
              value={sortMode}
              onChange={(e) => {
                setSortMode(e.target.value as SortMode);
                setPage(1);
              }}
              className="px-2.5 py-1 rounded-lg bg-[var(--surface-card)] border border-[var(--border-subtle)] text-[11px] text-[var(--foreground)]"
            >
              <option value="curated">{tx('پیشنهاد علمی', 'Sélection éditoriale', 'Editorial')}</option>
              <option value="newest">{tx('جدیدترین انتشار', 'Plus récents', 'Newest')}</option>
              <option value="oldest">{tx('قدیمی‌ترین (تاریخی)', 'Plus anciens', 'Oldest')}</option>
              <option value="reading_time">{tx('زمان مطالعه (بلندترین)', 'Temps de lecture', 'Longest Read')}</option>
            </select>
          </div>
        </div>

        {/* Original WordPress Categories Pills */}
        {topCategories.length > 0 && (
          <div className="flex flex-wrap items-center gap-1.5 pt-1">
            <button
              type="button"
              onClick={() => {
                setCategoryFilter('all');
                setPage(1);
              }}
              className={`px-2.5 py-1 rounded-full text-[11px] font-bold transition-colors cursor-pointer ${
                categoryFilter === 'all'
                  ? 'bg-[var(--primary)] text-[var(--primary-foreground)]'
                  : 'bg-[var(--surface-card)] text-[var(--foreground-muted)] border border-[var(--border-subtle)] hover:text-[var(--foreground)]'
              }`}
            >
              {tx('همه دسته‌بندی‌ها', 'Toutes catégories', 'All Categories')}
            </button>
            {topCategories.map(([cat, count]) => (
              <button
                key={cat}
                type="button"
                onClick={() => {
                  setCategoryFilter(cat);
                  setPage(1);
                }}
                className={`px-2.5 py-1 rounded-full text-[11px] font-medium transition-colors cursor-pointer tabular-nums ${
                  categoryFilter.toLowerCase() === cat.toLowerCase()
                    ? 'bg-[var(--primary)] text-[var(--primary-foreground)]'
                    : 'bg-[var(--surface-card)] text-[var(--foreground-muted)] border border-[var(--border-subtle)] hover:text-[var(--foreground)]'
                }`}
              >
                {localizeTaxonomyTag(cat, locale)} ({count})
              </button>
            ))}
          </div>
        )}
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-[var(--foreground-muted)] font-mono tabular-nums">
        <span>
          {tx(
            `نمایش ${pageItems.length} از ${filtered.length} مقاله`,
            `Affichage de ${pageItems.length} sur ${filtered.length} articles`,
            `Showing ${pageItems.length} of ${filtered.length} articles`
          )}
          {searchTookMs !== null && query.trim().length >= 2 && (
            <span className="ms-2 text-[var(--primary)]">
              ({searchTookMs}ms Full-Text)
            </span>
          )}
        </span>
        <span>
          {tx(
            `صفحه ${safePage} از ${totalPages}`,
            `Page ${safePage} / ${totalPages}`,
            `Page ${safePage} of ${totalPages}`
          )}
        </span>
      </div>

      {/* Empty State */}
      {pageItems.length === 0 ? (
        <div
          role="status"
          className="p-10 rounded-2xl bg-[var(--surface-sunken)] border border-[var(--border-subtle)] text-center space-y-3"
        >
          <p className="text-sm font-bold text-[var(--foreground)]">
            {isFa
              ? 'هیچ مقاله‌ای مطابق فیلتر یا جستجوی شما یافت نشد.'
              : isFr
                ? 'Aucun article ne correspond à votre recherche.'
                : 'No articles matched your search or filter.'}
          </p>
          <button
            type="button"
            onClick={() => {
              setQuery('');
              setLangFilter('all');
              setPillarFilter('all');
              setCategoryFilter('all');
              setDossierFilter('all');
              setDecadeFilter('all');
              setMediaFilter('all');
              setPage(1);
            }}
            className="px-4 py-2 rounded-xl text-xs font-bold bg-[var(--primary)] text-[var(--primary-foreground)] cursor-pointer"
          >
            {isFa ? 'پاک کردن فیلترها' : isFr ? 'Réinitialiser les filtres' : 'Reset filters'}
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          {pageItems.map((art, idxOnPage) => {
            const resolved = resolveWorkTranslation({
              collection: 'articles',
              slug: art.slug,
              translations: art.translations,
              siteLocale: locale,
            });
            const isShowingTranslated = resolved.hasTranslation && !showOriginalIds[art.id];
            const displayTitle =
              isShowingTranslated && resolved.translatedRecord?.title
                ? resolved.translatedRecord.title
                : resolved.originalRecord?.title || art.slug;
            const searchSnippet =
              query.trim().length >= 2 ? fullTextHits?.[art.slug]?.snippet : undefined;
            const displaySummary =
              searchSnippet ||
              cleanSummaryWithoutRawUrls(
                isShowingTranslated && resolved.translatedRecord?.summary
                  ? resolved.translatedRecord.summary
                  : resolved.originalRecord?.executive_summary
              );
            const activeDir =
              isShowingTranslated && resolved.hasTranslation
                ? getLanguageDir(locale)
                : getLanguageDir(resolved.originalLang);

            const effectivePillarSlug = isUnifiedMode
              ? getPillarRouteSegment(art.pillar, locale)
              : pillarSlug;
            const href = `/${locale}/${effectivePillarSlug}/articles/${art.slug}`;
            const readingOrderStep =
              dossierFilter !== 'all' ? (safePage - 1) * PAGE_SIZE + idxOnPage + 1 : null;

            return (
              <article
                key={art.id}
                className="archival-lift min-w-0 p-6 rounded-2xl bg-[var(--surface-card)] border border-[var(--border-subtle)] hover:shadow-lg transition-all space-y-3 flex flex-col justify-between"
              >
                <div className="space-y-2.5 min-w-0">
                  <div className="flex items-center justify-between gap-2">
                    <WorkLanguageBar
                      originalLang={resolved.originalLang}
                      siteLocale={locale}
                      isTranslated={isShowingTranslated}
                      hasTranslation={resolved.hasTranslation}
                      onToggle={() => toggleCardTranslation(art.id)}
                    />
                    {readingOrderStep !== null && (
                      <span className="shrink-0 px-2.5 py-0.5 rounded-full bg-[var(--primary)] text-[var(--primary-foreground)] text-[10px] font-extrabold">
                        {isFa
                          ? `گام ${readingOrderStep.toLocaleString('fa-IR')}`
                          : `Step ${readingOrderStep}`}
                      </span>
                    )}
                  </div>

                  {isShowingTranslated && !resolved.hasTranslation && (
                    <p className="text-[11px] px-3 py-2 rounded-lg bg-[var(--surface-sunken)] border border-[var(--border-subtle)] text-[var(--foreground-muted)] leading-relaxed">
                      {isFa
                        ? 'ترجمه فارسی این اثر در موج بعدی آرشیو فعال می‌شود؛ اکنون متن اصلی قابل مطالعه است.'
                        : isFr
                          ? 'Traduction française planifiée ; le texte original est accessible ci-dessous.'
                          : 'English translation (international academic style) is scheduled in the next editorial wave; the original text is available below.'}
                    </p>
                  )}

                  <div className="flex flex-wrap items-center gap-2 text-[10px] font-mono text-[var(--foreground-muted)] tabular-nums">
                    <span>{art.published_at?.slice(0, 10)}</span>
                    {art.reading_time_minutes && (
                      <span className="inline-flex items-center gap-1">
                        <Clock size={10} />
                        {art.reading_time_minutes}m
                      </span>
                    )}
                    {isUnifiedMode && (
                      <span className="px-2 py-0.5 rounded-full bg-amber-500/10 text-amber-800 dark:text-amber-300 font-bold whitespace-nowrap">
                        {getPillarDisplayLabel(art.pillar, locale)}
                      </span>
                    )}
                    {art.categories?.slice(0, 2).map((cat) => (
                      <span
                        key={cat}
                        className="px-2 py-0.5 rounded-full bg-[var(--surface-sunken)] border border-[var(--border-subtle)] text-[var(--primary)] whitespace-nowrap"
                      >
                        {localizeTaxonomyTag(cat, locale)}
                      </span>
                    ))}
                    {art.pdf_url && (
                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-amber-500/10 text-amber-700 dark:text-amber-300 shrink-0">
                        <FileDown size={11} className="shrink-0" />
                        PDF
                      </span>
                    )}
                    {art.youtube_video_id && (
                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-rose-500/10 text-rose-700 dark:text-rose-300 shrink-0">
                        <Video size={11} className="shrink-0" />
                        {tx('ویدیو', 'Vidéo', 'Video')}
                      </span>
                    )}
                    {art.audio_narration_url && (
                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 shrink-0">
                        <Volume2 size={11} className="shrink-0" />
                        {tx('صوت', 'Audio', 'Audio')}
                      </span>
                    )}
                  </div>

                  <div dir={activeDir} className="space-y-2">
                    <h2 className="text-lg font-bold text-[var(--foreground)] break-words">
                      <Link href={href} className="hover:text-[var(--primary)] transition-colors">
                        {displayTitle}
                      </Link>
                    </h2>

                    <p className="text-xs text-[var(--foreground-muted)] leading-relaxed line-clamp-3 break-words">
                      {displaySummary}
                    </p>
                  </div>
                </div>

                <div className="border-t border-[var(--border-subtle)] pt-3 flex items-center justify-between gap-2 text-xs">
                  <span className="inline-flex items-center gap-1 text-[var(--foreground-muted)] font-mono text-[11px] shrink-0">
                    <FileText size={12} className="shrink-0" />
                    {resolved.originalLang.toUpperCase()}
                  </span>
                  <Link
                    href={href}
                    className="font-bold text-[var(--primary)] hover:underline whitespace-nowrap"
                  >
                    {isFa ? 'مطالعه متن کامل ←' : isFr ? 'Lire l’article →' : 'Read full essay →'}
                  </Link>
                </div>
              </article>
            );
          })}
        </div>
      )}

      {/* Pagination Controls */}
      {totalPages > 1 && (
        <nav
          aria-label={tx('صفحه‌بندی مقالات', 'Pagination des articles', 'Articles Pagination')}
          className="flex items-center justify-center gap-2 pt-4"
        >
          <button
            type="button"
            disabled={safePage <= 1}
            onClick={() => setPage((p) => Math.max(1, p - 1))}
            className="inline-flex items-center gap-1 px-3.5 py-2 rounded-xl text-xs font-bold bg-[var(--surface-card)] border border-[var(--border-subtle)] disabled:opacity-40 cursor-pointer disabled:cursor-not-allowed"
          >
            {isFa ? <ChevronRight size={14} /> : <ChevronLeft size={14} />}
            <span>{tx('صفحه قبل', 'Préc.', 'Prev')}</span>
          </button>

          <span className="px-4 py-2 text-xs font-mono text-[var(--foreground-muted)] tabular-nums">
            {safePage} / {totalPages}
          </span>

          <button
            type="button"
            disabled={safePage >= totalPages}
            onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
            className="inline-flex items-center gap-1 px-3.5 py-2 rounded-xl text-xs font-bold bg-[var(--surface-card)] border border-[var(--border-subtle)] disabled:opacity-40 cursor-pointer disabled:cursor-not-allowed"
          >
            <span>{tx('صفحه بعد', 'Suiv.', 'Next')}</span>
            {isFa ? <ChevronLeft size={14} /> : <ChevronRight size={14} />}
          </button>
        </nav>
      )}
    </div>
  );
}
