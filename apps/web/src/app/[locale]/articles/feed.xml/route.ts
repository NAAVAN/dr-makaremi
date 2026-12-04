import { NextRequest, NextResponse } from 'next/server';
import type { ContentPillar, Locale } from '@makaremi/shared';
import { getArticles } from '@/lib/cms';
import { isValidLocale } from '@/lib/i18n';

function escapeXml(str: string): string {
  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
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

export async function GET(
  _request: NextRequest,
  context: { params: Promise<{ locale: string }> }
) {
  const { locale: rawLoc } = await context.params;
  const locale: Locale = isValidLocale(rawLoc) ? rawLoc : 'fa';
  const isFa = locale === 'fa';
  const isFr = locale === 'fr';

  const articles = (await getArticles(locale)).slice(0, 60);

  const feedTitle = isFa
    ? 'مقالات و جستارهای دکتر حسن مکارمی'
    : isFr
      ? 'Articles & Essais du Dr Hassan Makaremi'
      : 'Essays & Scholarly Articles — Dr. Hassan Makaremi';

  const feedDesc = isFa
    ? 'خوراک کامل ضدسانسور مقالات روان‌کاوی لکانی، فرهنگ و راهبرد، خوشنویسی و حقوق بشر دکتر حسن مکارمی'
    : isFr
      ? 'Flux RSS intégral des articles de psychanalyse lacanienne, stratégie culturelle, calligraphie et droits humains'
      : 'Full-text RSS feed of clinical psychoanalysis, cultural strategy, calligraphy, and human rights essays';

  const itemsXml = articles
    .map((art) => {
      const tr =
        art.translations?.find((t) => t.languages_code.startsWith(locale)) ||
        art.translations?.[0];
      const title = tr?.title || art.slug;
      const summary = tr?.executive_summary || '';
      const body = tr?.body_markdown || summary;
      const url = `https://makaremi.com/${locale}/${pillarSegment(art.pillar, locale)}/articles/${art.slug}`;
      const pubDate = new Date(art.published_at || art.created_at || Date.now()).toUTCString();
      const safeCdata = body.replace(/]]>/g, ']]]]><![CDATA[>');
      const catsXml = (art.categories || [])
        .map((c) => `      <category>${escapeXml(c)}</category>`)
        .join('\n');

      return `    <item>
      <title>${escapeXml(title)}</title>
      <link>${escapeXml(url)}</link>
      <guid isPermaLink="true">${escapeXml(url)}</guid>
      <pubDate>${escapeXml(pubDate)}</pubDate>
      <author>contact@makaremi.com (Dr. Hassan Makaremi)</author>
${catsXml ? `${catsXml}\n` : ''}      <description>${escapeXml(summary.slice(0, 500))}</description>
      <content:encoded><![CDATA[${safeCdata}]]></content:encoded>
    </item>`;
    })
    .join('\n');

  const xml = `<?xml version="1.0" encoding="UTF-8"?>
<rss version="2.0" xmlns:content="http://purl.org/rss/1.0/modules/content/" xmlns:atom="http://www.w3.org/2005/Atom">
  <channel>
    <title>${escapeXml(feedTitle)}</title>
    <link>https://makaremi.com/${locale}/articles</link>
    <atom:link href="https://makaremi.com/${locale}/articles/feed.xml" rel="self" type="application/rss+xml" />
    <description>${escapeXml(feedDesc)}</description>
    <language>${locale}</language>
    <lastBuildDate>${new Date().toUTCString()}</lastBuildDate>
${itemsXml}
  </channel>
</rss>`;

  return new NextResponse(xml, {
    status: 200,
    headers: {
      'Content-Type': 'application/rss+xml; charset=utf-8',
      'Cache-Control': 'public, max-age=900, stale-while-revalidate=3600',
      'X-Content-Type-Options': 'nosniff',
    },
  });
}
