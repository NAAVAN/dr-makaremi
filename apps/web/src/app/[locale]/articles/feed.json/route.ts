import { NextRequest, NextResponse } from 'next/server';
import type { ContentPillar, Locale } from '@makaremi/shared';
import { getArticles } from '@/lib/cms';
import { isValidLocale } from '@/lib/i18n';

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

export async function GET(
  _request: NextRequest,
  context: { params: Promise<{ locale: string }> }
) {
  const { locale: rawLoc } = await context.params;
  const locale: Locale = isValidLocale(rawLoc) ? rawLoc : 'fa';
  const isFa = locale === 'fa';
  const isFr = locale === 'fr';

  const articles = (await getArticles(locale)).slice(0, 60);

  const feed = {
    version: 'https://jsonfeed.org/version/1.1',
    title: isFa
      ? 'مقالات و جستارهای دکتر حسن مکارمی'
      : isFr
        ? 'Articles & Essais du Dr Hassan Makaremi'
        : 'Essays & Scholarly Articles — Dr. Hassan Makaremi',
    home_page_url: `https://makaremi.com/${locale}/articles`,
    feed_url: `https://makaremi.com/${locale}/articles/feed.json`,
    language: locale,
    authors: [
      {
        name: 'Dr. Hassan Makaremi',
        url: `https://makaremi.com/${locale}/about`,
      },
    ],
    items: articles.map((art) => {
      const tr =
        art.translations?.find((t) => t.languages_code.startsWith(locale)) ||
        art.translations?.[0];
      const url = `https://makaremi.com/${locale}/${pillarSegment(art.pillar, locale)}/articles/${art.slug}`;
      const attachments: Array<{ url: string; mime_type: string; title: string }> = [];
      if (art.pdf_url) {
        attachments.push({
          url: art.pdf_url.startsWith('http') ? art.pdf_url : `https://makaremi.com${art.pdf_url}`,
          mime_type: 'application/pdf',
          title: 'Archival PDF',
        });
      }
      if (art.audio_narration_url) {
        attachments.push({
          url: art.audio_narration_url.startsWith('http')
            ? art.audio_narration_url
            : `https://makaremi.com${art.audio_narration_url}`,
          mime_type: 'audio/mpeg',
          title: 'Author Audio Narration',
        });
      }

      return {
        id: url,
        url,
        title: tr?.title || art.slug,
        summary: tr?.executive_summary || '',
        content_text: tr?.body_markdown || tr?.executive_summary || '',
        date_published: art.published_at || art.created_at,
        date_modified: art.updated_at || art.published_at || art.created_at,
        tags: [...(art.categories || []), ...(art.tags || [])],
        ...(attachments.length > 0 ? { attachments } : {}),
      };
    }),
  };

  return NextResponse.json(feed, {
    status: 200,
    headers: {
      'Content-Type': 'application/feed+json; charset=utf-8',
      'Cache-Control': 'public, max-age=900, stale-while-revalidate=3600',
      'X-Content-Type-Options': 'nosniff',
    },
  });
}
