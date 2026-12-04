import type { Article, ContentPillar, Locale } from '@makaremi/shared';
import { getArticles, getBooks, getPoems, getVideoSpeeches } from '@/lib/cms';
import { loadVideoTranscriptsPack } from '@/lib/vault-loader';
import { tokenizeText } from '@/lib/rag/hybrid-search';

export interface IntertextualVideoMoment {
  slug: string;
  title: string;
  href: string;
  timestampLabel?: string;
  excerpt?: string;
}

export interface IntertextualWorkItem {
  slug: string;
  title: string;
  subtitle?: string;
  href: string;
  badge: string;
}

export interface ArticleIntertextualGraph {
  videoMoments: IntertextualVideoMoment[];
  relatedBooks: IntertextualWorkItem[];
  relatedPoems: IntertextualWorkItem[];
  relatedArticles: IntertextualWorkItem[];
}

function formatSecToMmSs(sec: number): string {
  const s = Math.max(0, Math.floor(sec));
  const m = Math.floor(s / 60);
  const rem = s % 60;
  return `${String(m).padStart(2, '0')}:${String(rem).padStart(2, '0')}`;
}

function pillarSegment(pillar: ContentPillar, locale: Locale): string {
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

export async function computeArticleIntertextualGraph(
  article: Article,
  locale: Locale
): Promise<ArticleIntertextualGraph> {
  const primaryTr =
    article.translations?.find((t) => t.languages_code.startsWith(locale)) ||
    article.translations?.[0];

  const seedText = [
    primaryTr?.title || '',
    primaryTr?.subtitle || '',
    primaryTr?.executive_summary || '',
    ...(article.categories || []),
    ...(article.tags || []),
    (primaryTr?.body_markdown || '').slice(0, 900),
  ].join(' ');

  const queryTokens = Array.from(new Set(tokenizeText(seedText).filter((t) => t.length >= 3))).slice(
    0,
    24
  );
  const tokenSet = new Set(queryTokens);

  const scoreOverlap = (text: string, itemPillar?: ContentPillar): number => {
    let score = itemPillar === article.pillar ? 1.5 : 0;
    const lower = text.toLowerCase();
    for (const tok of tokenSet) {
      if (lower.includes(tok)) {
        score += tok.length >= 5 ? 2.2 : 1.2;
      }
    }
    return score;
  };

  const [allVideos, allBooks, allPoems, allArticles] = await Promise.all([
    getVideoSpeeches(locale),
    getBooks(locale),
    getPoems(locale),
    getArticles(locale),
  ]);
  const transcriptsMap = loadVideoTranscriptsPack();

  // 1. Video Lectures + Exact Timed Moments
  const scoredVideos = allVideos
    .map((vid) => {
      const tr =
        vid.translations?.find((t) => t.languages_code.startsWith(locale)) ||
        vid.translations?.[0];
      const ytId = vid.youtube_video_id || '';
      const tRec =
        (ytId && transcriptsMap[`yt:${ytId}`]) ||
        transcriptsMap[vid.slug] ||
        (ytId && transcriptsMap[ytId]) ||
        undefined;

      const metaText = `${tr?.title || ''} ${tr?.description || ''} ${vid.series_slug || ''} ${(vid.themes || []).join(' ')}`;
      let score = scoreOverlap(metaText, vid.pillar);

      let bestSeg: { startSec: number; text: string; segScore: number } | null = null;
      if (tRec?.segments && tRec.segments.length > 0 && tokenSet.size > 0) {
        const step = Math.max(1, Math.floor(tRec.segments.length / 40));
        for (let i = 0; i < tRec.segments.length; i += step) {
          const seg = tRec.segments[i];
          const segLower = (seg.text || '').toLowerCase();
          let sScore = 0;
          for (const tok of tokenSet) {
            if (segLower.includes(tok)) sScore += 2;
          }
          if (sScore > (bestSeg?.segScore || 0)) {
            bestSeg = { startSec: seg.startSec, text: seg.text, segScore: sScore };
          }
        }
        if (bestSeg) {
          score += bestSeg.segScore * 0.8;
        }
      }

      return { vid, tr, score, bestSeg };
    })
    .filter((x) => x.score >= 2.5)
    .sort((a, b) => b.score - a.score)
    .slice(0, 3);

  const videoMoments: IntertextualVideoMoment[] = scoredVideos.map(({ vid, tr, bestSeg }) => {
    const baseSub =
      vid.pillar === 'human_rights_dadkhahi'
        ? `human-rights/speeches/${vid.slug}`
        : `media/videos/${vid.slug}`;
    const startSec = bestSeg ? Math.floor(bestSeg.startSec) : 0;
    return {
      slug: vid.slug,
      title: tr?.title || vid.slug,
      href: startSec > 0 ? `/${locale}/${baseSub}?t=${startSec}` : `/${locale}/${baseSub}`,
      timestampLabel: bestSeg ? formatSecToMmSs(bestSeg.startSec) : undefined,
      excerpt: bestSeg?.text ? bestSeg.text.slice(0, 120) : undefined,
    };
  });

  // 2. Related Books
  const relatedBooks: IntertextualWorkItem[] = allBooks
    .map((b) => {
      const tr =
        b.translations?.find((t) => t.languages_code.startsWith(locale)) ||
        b.translations?.[0];
      const s = scoreOverlap(`${tr?.title || ''} ${tr?.subtitle || ''} ${tr?.synopsis || ''}`, b.pillar);
      return { b, tr, s };
    })
    .filter((x) => x.s >= 1.5)
    .sort((a, b) => b.s - a.s)
    .slice(0, 2)
    .map(({ b, tr }) => ({
      slug: b.slug,
      title: tr?.title || b.slug,
      subtitle: tr?.subtitle || undefined,
      href: `/${locale}/books/${b.slug}`,
      badge: b.publication_year ? String(b.publication_year) : 'کتاب',
    }));

  // 3. Related Poems
  const relatedPoems: IntertextualWorkItem[] = allPoems
    .slice(0, 120)
    .map((p) => {
      const tr =
        p.translations?.find((t) => t.languages_code.startsWith(locale)) ||
        p.translations?.[0];
      const verseSample = (tr?.verses || [])
        .slice(0, 4)
        .map((v) => `${v.hemistich_a} ${v.hemistich_b || ''}`)
        .join(' ');
      const s = scoreOverlap(`${tr?.title || ''} ${verseSample}`, 'art_calligraphy');
      return { p, tr, s };
    })
    .filter((x) => x.s >= 2.0)
    .sort((a, b) => b.s - a.s)
    .slice(0, 2)
    .map(({ p, tr }) => ({
      slug: p.slug,
      title: tr?.title || p.slug,
      href: `/${locale}/poetry/poems/${p.slug}`,
      badge: locale === 'fa' ? 'شعر' : locale === 'fr' ? 'Poème' : 'Poem',
    }));

  // 4. Related Articles
  const relatedArticles: IntertextualWorkItem[] = allArticles
    .filter((a) => a.slug !== article.slug)
    .slice(0, 180)
    .map((a) => {
      const tr =
        a.translations?.find((t) => t.languages_code.startsWith(locale)) ||
        a.translations?.[0];
      const s = scoreOverlap(
        `${tr?.title || ''} ${tr?.executive_summary || ''} ${(a.categories || []).join(' ')}`,
        a.pillar
      );
      return { a, tr, s };
    })
    .filter((x) => x.s >= 2.2)
    .sort((a, b) => b.s - a.s)
    .slice(0, 3)
    .map(({ a, tr }) => ({
      slug: a.slug,
      title: tr?.title || a.slug,
      href: `/${locale}/${pillarSegment(a.pillar, locale)}/articles/${a.slug}`,
      badge: (a.published_at || a.created_at || '').slice(0, 4) || 'مقاله',
    }));

  return {
    videoMoments,
    relatedBooks,
    relatedPoems,
    relatedArticles,
  };
}
