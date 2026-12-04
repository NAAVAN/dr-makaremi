import { NextRequest, NextResponse } from 'next/server';
import type { ContentPillar, Locale } from '@makaremi/shared';
import { getArticles, getLacanianGlossary, registerCmsInvalidationListener } from '@/lib/cms';
import { normalizeForPhraseMatch, tokenizeText } from '@/lib/rag/hybrid-search';
import { checkRateLimit } from '@/lib/rate-limit';

interface IndexedArticleDoc {
  slug: string;
  pillar: ContentPillar;
  publishedAt: string;
  normTitle: string;
  normBody: string;
  rawBodyByLocale: Record<string, string>;
  tokenFreq: Map<string, number>;
  docLen: number;
}

let cachedIndex: IndexedArticleDoc[] | null = null;
let avgDocLen = 250;

registerCmsInvalidationListener(() => {
  cachedIndex = null;
});

async function getOrBuildArticleIndex(): Promise<IndexedArticleDoc[]> {
  if (cachedIndex) return cachedIndex;

  const articles = await getArticles('fa');
  const docs: IndexedArticleDoc[] = [];
  let totalTokens = 0;

  for (const art of articles) {
    const trs = art.translations || [];
    const titleBag = trs.map((t) => `${t.title || ''} ${t.subtitle || ''}`).join(' ');
    const fullBag = [
      titleBag,
      ...(art.categories || []),
      ...(art.tags || []),
      art.publication_venue || '',
      ...trs.map((t) => `${t.executive_summary || ''} ${t.body_markdown || ''}`),
    ].join('\n');

    const normTitle = normalizeForPhraseMatch(titleBag);
    const normBody = normalizeForPhraseMatch(fullBag);
    const tokens = tokenizeText(fullBag);
    const freq = new Map<string, number>();
    for (const tk of tokens) {
      freq.set(tk, (freq.get(tk) || 0) + 1);
    }

    const rawBodyByLocale: Record<string, string> = {};
    for (const t of trs) {
      const lc = (t.languages_code || 'fa').slice(0, 2).toLowerCase();
      if (!rawBodyByLocale[lc]) {
        rawBodyByLocale[lc] = `${t.executive_summary || ''}\n${t.body_markdown || ''}`.trim();
      }
    }

    totalTokens += tokens.length;
    docs.push({
      slug: art.slug,
      pillar: art.pillar,
      publishedAt: art.published_at || art.created_at || '',
      normTitle,
      normBody,
      rawBodyByLocale,
      tokenFreq: freq,
      docLen: Math.max(1, tokens.length),
    });
  }

  avgDocLen = docs.length > 0 ? Math.max(20, totalTokens / docs.length) : 250;
  cachedIndex = docs;
  return docs;
}

function extractContextualSnippet(rawText: string, queryTerms: string[]): string {
  if (!rawText) return '';
  const clean = rawText
    .replace(/[#>*_`~\[\]()]/g, ' ')
    .replace(/https?:\/\/\S+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();

  const lower = clean.toLowerCase();
  let hitPos = -1;
  for (const term of queryTerms) {
    const idx = lower.indexOf(term.toLowerCase());
    if (idx !== -1) {
      hitPos = idx;
      break;
    }
  }

  if (hitPos === -1) {
    return clean.slice(0, 175) + (clean.length > 175 ? '…' : '');
  }

  const start = Math.max(0, hitPos - 65);
  const end = Math.min(clean.length, hitPos + 125);
  return `${start > 0 ? '…' : ''}${clean.slice(start, end).trim()}${end < clean.length ? '…' : ''}`;
}

export async function GET(request: NextRequest) {
  const rl = checkRateLimit(request, { windowMs: 60_000, maxRequests: 180 }, 'articles_fulltext_search');
  if (!rl.allowed) return rl.response!;

  const t0 = performance.now();
  const { searchParams } = new URL(request.url);
  const rawQ = (searchParams.get('q') || '').trim();
  const localeParam = (searchParams.get('locale') || 'fa').slice(0, 2).toLowerCase() as Locale;
  const pillarParam = (searchParams.get('pillar') || 'all').trim();

  if (rawQ.length < 2) {
    return NextResponse.json(
      { ok: true, query: rawQ, tookMs: 0, total: 0, hits: [] },
      { status: 200 }
    );
  }

  const [docs, glossary] = await Promise.all([
    getOrBuildArticleIndex(),
    getLacanianGlossary(),
  ]);

  const normPhrase = normalizeForPhraseMatch(rawQ);
  const baseTokens = tokenizeText(rawQ);

  // Expand trilingual Lacanian glossary synonyms automatically
  const expandedTokens = new Set<string>(baseTokens);
  for (const g of glossary) {
    const forms = [g.term_fa, g.term_fr, g.term_en, ...(g.aliases || [])].filter(Boolean);
    const normForms = forms.map((f) => normalizeForPhraseMatch(f));
    if (normForms.some((nf) => nf && (normPhrase.includes(nf) || nf.includes(normPhrase)))) {
      for (const f of forms) {
        for (const tk of tokenizeText(f)) expandedTokens.add(tk);
      }
    }
  }

  const queryTokens = Array.from(expandedTokens);
  const N = Math.max(1, docs.length);
  const docFreq = new Map<string, number>();
  for (const tk of queryTokens) {
    let df = 0;
    for (const d of docs) {
      if (d.tokenFreq.has(tk)) df++;
    }
    docFreq.set(tk, df);
  }

  const k1 = 1.4;
  const b = 0.75;
  const scored: Array<{ slug: string; score: number; snippet: string }> = [];

  for (const d of docs) {
    if (pillarParam !== 'all' && d.pillar !== pillarParam) continue;

    let score = 0;
    if (normPhrase && d.normTitle.includes(normPhrase)) {
      score += 18;
    } else if (normPhrase && d.normBody.includes(normPhrase)) {
      score += 9;
    }

    for (const tk of queryTokens) {
      const tf = d.tokenFreq.get(tk) || 0;
      if (tf === 0) continue;
      const df = docFreq.get(tk) || 1;
      const idf = Math.log(1 + (N - df + 0.5) / (df + 0.5));
      const bm25 = (tf * (k1 + 1)) / (tf + k1 * (1 - b + b * (d.docLen / avgDocLen)));
      score += idf * bm25;
      if (d.normTitle.includes(tk)) score += 2.5;
    }

    if (score > 0.35) {
      const rawBody =
        d.rawBodyByLocale[localeParam] ||
        d.rawBodyByLocale.fa ||
        d.rawBodyByLocale.fr ||
        d.rawBodyByLocale.en ||
        '';
      scored.push({
        slug: d.slug,
        score: Number(score.toFixed(3)),
        snippet: extractContextualSnippet(rawBody, [rawQ, ...queryTokens]),
      });
    }
  }

  scored.sort((a, b) => b.score - a.score);
  const tookMs = Number((performance.now() - t0).toFixed(2));

  return NextResponse.json(
    {
      ok: true,
      query: rawQ,
      tookMs,
      total: scored.length,
      hits: scored.slice(0, 120),
    },
    {
      status: 200,
      headers: {
        'Cache-Control': 'public, max-age=15, stale-while-revalidate=60',
      },
    }
  );
}
