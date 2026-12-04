import React from 'react';
import Link from 'next/link';
import { Calendar, Clock, ExternalLink, User, FileText, Download, Volume2, Video } from 'lucide-react';
import { ContentIntegrityBadge } from './ContentIntegrityBadge';
import { AeoKeyTakeaways } from './AeoKeyTakeaways';
import {
  ArticleReadingProgressAndComfort,
  ArticleTableOfContents,
  InlineCollapsiblePdfViewer,
  SelectionSharePopover,
} from './ArticleReaderClientTools';
import { AcademicCitationBox } from './AcademicCitationBox';
import { ArticleKnowledgeGraphLinks } from './ArticleKnowledgeGraphLinks';
import { BilingualWorkReader } from '@/components/i18n/BilingualWorkReader';
import { extractMarkdownHeadings, renderSafeMarkdown } from '@/lib/markdown';
import { cleanSummaryWithoutRawUrls, extractUrlsFromText } from '@/lib/link-labeler';
import { DestinationLinkButton } from '@/components/common/DestinationLinkButton';
import { resolveWorkTranslation } from '@/lib/work-language';
import type { ArticleIntertextualGraph } from '@/lib/articles/intertextual-links';
import type { Article, ArticleTranslation, LacanianGlossaryTerm, Locale } from '@makaremi/shared';

interface ArticleReaderProps {
  article: Article;
  translation?: ArticleTranslation;
  glossaryTerms: LacanianGlossaryTerm[];
  intertextualGraph?: ArticleIntertextualGraph;
  locale: Locale;
}

export function ArticleReader({
  article,
  translation,
  glossaryTerms,
  intertextualGraph,
  locale,
}: ArticleReaderProps) {
  const isFa = locale === 'fa';
  const isFr = locale === 'fr';

  const resolved = resolveWorkTranslation({
    collection: 'articles',
    slug: article.slug,
    translations: article.translations,
    siteLocale: locale,
  });

  const orig = resolved.originalRecord || translation;
  const origRawSummary = orig?.executive_summary || '';
  const origSummary = cleanSummaryWithoutRawUrls(origRawSummary);
  const origSummaryLinks = extractUrlsFromText(origRawSummary);
  const body = orig?.body_markdown || '';

  const title = resolved.translatedRecord?.title || orig?.title || article.slug;
  const subtitle = orig?.subtitle || null;
  const displayRawSummary = resolved.translatedRecord?.summary || origRawSummary;
  const summary = cleanSummaryWithoutRawUrls(displayRawSummary);
  const dateStr = article.published_at || article.created_at;
  const pillarRoute =
    article.pillar === 'psychoanalysis'
      ? isFr
        ? 'psychanalyse'
        : 'psychoanalysis'
      : article.pillar === 'art_calligraphy'
        ? 'art'
        : article.pillar === 'cultural_strategy'
          ? 'strategy'
          : 'human-rights';

  const canonicalPath = `/${locale}/${pillarRoute}/articles/${article.slug}`;
  const activeBodyForToc =
    resolved.originalLang !== locale && resolved.translatedRecord?.body_markdown
      ? resolved.translatedRecord.body_markdown
      : body;
  const headings = extractMarkdownHeadings(activeBodyForToc);

  return (
    <article id="makaremi-article-root" className="max-w-4xl mx-auto space-y-8 transition-colors">
      {/* Markdown Twin Link for AI/SEO Crawlers */}
      <link
        rel="alternate"
        type="text/markdown"
        href={`${canonicalPath}.md`}
        title="Markdown Twin"
      />

      {/* Reading Progress Bar + Comfort Controls */}
      <ArticleReadingProgressAndComfort locale={locale} />

      {/* Highlight-to-Share, Calligraphic SVG Quote Card & Ask Assistant Popover */}
      <SelectionSharePopover
        articleTitle={title}
        articleUrl={`https://makaremi.com${canonicalPath}`}
        pillar={article.pillar}
        locale={locale}
      />

      {/* Header Info */}
      <header className="space-y-4 border-b border-[var(--border-subtle)] pb-6">
        <div className="flex flex-wrap items-center gap-3 text-xs text-[var(--foreground-muted)]">
          <span className="font-mono uppercase px-2.5 py-0.5 rounded-full bg-[var(--surface-sunken)] border border-[var(--border-subtle)] font-bold text-[var(--primary)]">
            {article.pillar.replace('_', ' ')}
          </span>
          <span className="flex items-center gap-1">
            <Calendar size={14} />
            <time dateTime={dateStr}>{dateStr.slice(0, 10)}</time>
          </span>
          <address className="not-italic flex items-center gap-1">
            <User size={14} />
            <span>{isFa ? 'دکتر حسن مکارمی' : 'Dr Hassan Makaremi'}</span>
          </address>
          {article.reading_time_minutes && (
            <span className="flex items-center gap-1">
              <Clock size={14} />
              <span>
                {isFa
                  ? `${article.reading_time_minutes.toLocaleString('fa-IR')} دقیقه مطالعه`
                  : isFr
                    ? `${article.reading_time_minutes} min de lecture`
                    : `${article.reading_time_minutes} min read`}
              </span>
            </span>
          )}
          {article.publication_venue && (
            <span className="px-2.5 py-0.5 rounded-full bg-[var(--surface-card)] border border-[var(--border-subtle)] text-[var(--foreground)] font-medium">
              {article.publication_venue}
            </span>
          )}
        </div>

        {/* Strict Single H1 Tag */}
        <h1 className="text-2xl sm:text-4xl font-black text-[var(--foreground)] tracking-tight leading-snug">
          {title}
        </h1>
        {subtitle && (
          <p className="text-base sm:text-lg font-medium text-[var(--foreground-muted)] leading-relaxed">
            {subtitle}
          </p>
        )}

        <div className="flex flex-wrap items-center justify-between gap-4 pt-2">
          <ContentIntegrityBadge hash={article.content_sha256} locale={locale} slug={article.slug} />

          <div className="no-print flex flex-wrap items-center gap-2">
            {article.pdf_url && (
              <a
                href={article.pdf_url}
                target="_blank"
                rel="noopener noreferrer"
                className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium bg-[var(--primary)]/10 hover:bg-[var(--primary)]/20 border border-[var(--primary)]/30 text-[var(--primary)] transition-colors"
              >
                <Download size={13} />
                <span>{isFa ? 'نسخه اصلی PDF مقاله' : isFr ? 'PDF Original' : 'Original PDF'}</span>
              </a>
            )}
            <a
              href={`/api/censorship-bypass/bundle?slug=${encodeURIComponent(article.slug)}&locale=${locale}`}
              download
              className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium bg-amber-500/10 hover:bg-amber-500/20 border border-amber-500/30 text-amber-800 dark:text-amber-300 transition-colors"
              title={
                isFa
                  ? 'دانلود نسخه مستقل آفلاین ضدسانسور'
                  : isFr
                    ? 'Télécharger le bundle hors-ligne anti-censure'
                    : 'Download standalone offline bundle'
              }
            >
              <Download size={13} />
              <span>{isFa ? 'بسته آفلاین ضدسانسور' : isFr ? 'Bundle Hors-Ligne' : 'Offline Bundle'}</span>
            </a>

            {article.external_source_url && (
              <a
                href={article.external_source_url}
                target="_blank"
                rel="noopener noreferrer"
                className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium bg-[var(--surface-sunken)] hover:bg-[var(--surface-card)] border border-[var(--border-subtle)] text-[var(--foreground)] transition-colors"
              >
                <ExternalLink size={13} />
                <span>{isFa ? 'منبع / نشریه اصلی' : isFr ? 'Source originale' : 'Original Source'}</span>
              </a>
            )}
            <Link
              href={`${canonicalPath}.md`}
              target="_blank"
              rel="noopener noreferrer"
              className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-mono bg-[var(--surface-sunken)] hover:bg-[var(--surface-card)] border border-[var(--border-subtle)] text-[var(--foreground)] transition-colors"
              title="Clean Markdown Twin for AI Agents (AEO/GEO)"
            >
              <FileText size={13} />
              <span>.md (AI Twin)</span>
            </Link>
          </div>
        </div>
      </header>

      {/* Professor Recorded Audio Narration / Intro (if attached) */}
      {article.audio_narration_url && (
        <section
          aria-label={
            isFa
              ? 'معرفی صوتی مقاله با صدای دکتر مکارمی'
              : isFr
                ? 'Introduction audio de l’auteur'
                : 'Author Audio Introduction'
          }
          className="no-print rounded-2xl bg-[var(--surface-sunken)] border border-[var(--border-subtle)] p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
        >
          <div className="flex items-center gap-2.5 text-xs sm:text-sm font-bold text-[var(--foreground)]">
            <Volume2 size={18} className="text-[var(--primary)] shrink-0" />
            <span>
              {isFa
                ? 'شنیدن معرفی و خوانش صوتی با صدای دکتر حسن مکارمی'
                : isFr
                  ? 'Écouter l’introduction vocale du Dr Hassan Makaremi'
                  : 'Listen to Dr. Hassan Makaremi’s audio introduction'}
            </span>
          </div>
          <audio
            controls
            preload="metadata"
            src={article.audio_narration_url}
            className="w-full sm:w-80 h-10"
          />
        </section>
      )}

      {/* Companion YouTube Video Lecture (ART-05) */}
      {article.youtube_video_id && (
        <section
          aria-label={
            isFa
              ? 'ویدیوی سخنرانی مرتبط با مقاله'
              : isFr
                ? 'Conférence vidéo associée'
                : 'Companion Video Lecture'
          }
          className="no-print rounded-2xl bg-[var(--surface-sunken)] border border-[var(--border-subtle)] p-4 space-y-3"
        >
          <div className="flex items-center gap-2 text-xs sm:text-sm font-bold text-[var(--foreground)]">
            <Video size={17} className="text-[var(--primary)] shrink-0" />
            <span>
              {isFa
                ? 'سخنرانی یا گفتگوی تصویری همراهِ این جستار'
                : isFr
                  ? 'Conférence vidéo accompagnant cet article'
                  : 'Companion Video Lecture for this Essay'}
            </span>
          </div>
          <div className="aspect-video w-full overflow-hidden rounded-xl border border-[var(--border-medium)] bg-black">
            <iframe
              src={`https://www.youtube-nocookie.com/embed/${encodeURIComponent(article.youtube_video_id)}`}
              title={title}
              loading="lazy"
              allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
              allowFullScreen
              className="w-full h-full"
            />
          </div>
        </section>
      )}

      {/* Inline Collapsible Archival PDF Reader (ART-05) */}
      {article.pdf_url && (
        <InlineCollapsiblePdfViewer pdfUrl={article.pdf_url} title={title} locale={locale} />
      )}

      {/* AEO Key Takeaways Box */}
      <AeoKeyTakeaways
        slug={article.slug}
        locale={locale}
        title={title}
        executiveSummary={summary}
      />

      {/* Scroll-Spy Table of Contents (automatically shown when >= 2 headings exist) */}
      <ArticleTableOfContents headings={headings} locale={locale} />

      {/* 3-Mode Scholarly Bilingual Reader */}
      <BilingualWorkReader
        originalLang={resolved.originalLang}
        siteLocale={locale}
        translated={resolved.translatedRecord}
        originalTitle={orig?.title}
        originalContent={
          <div className="space-y-8">
            {(origSummary || origSummaryLinks.length > 0) && (
              <section
                aria-label={isFa ? 'چکیده مدیریتی' : isFr ? 'Résumé analytique' : 'Executive Summary'}
                className="aeo-summary-box"
              >
                <blockquote className="executive-summary p-6 rounded-2xl bg-[var(--surface-sunken)] border border-[var(--border-subtle)] shadow-sm text-base sm:text-lg italic leading-relaxed text-[var(--foreground)] space-y-3">
                  <span className="block text-xs font-bold uppercase tracking-wider text-[var(--primary)] not-italic">
                    {isFa
                      ? 'چکیده مدیریتی و یافته‌های کلیدی:'
                      : isFr
                        ? 'Résumé analytique :'
                        : 'Executive Summary:'}
                  </span>
                  {origSummary && <p>{origSummary}</p>}
                  {origSummaryLinks.length > 0 && (
                    <div className="not-italic flex flex-wrap gap-2">
                      {origSummaryLinks.map((u) => (
                        <DestinationLinkButton key={u} href={u} locale={locale} compact />
                      ))}
                    </div>
                  )}
                </blockquote>
              </section>
            )}

            <section
              aria-label={isFa ? 'متن اصلی مقاله' : isFr ? 'Texte intégral de l’article' : 'Article Body'}
              className="article-body text-base sm:text-lg leading-loose text-[var(--foreground)] font-serif space-y-6 break-words"
            >
              {renderSafeMarkdown(body, { glossaryTerms, locale, enableSidenotes: true })}
            </section>
          </div>
        }
      />

      {/* Intertextual Knowledge Graph Backlinks (Video Timestamps, Books, Poems, Companion Essays) */}
      {intertextualGraph && (
        <ArticleKnowledgeGraphLinks graph={intertextualGraph} locale={locale} />
      )}

      {/* 5-Format Academic Citation & Zotero COinS Box */}
      <AcademicCitationBox
        slug={article.slug}
        title={title}
        subtitle={subtitle}
        year={dateStr.slice(0, 4)}
        publishedIso={dateStr}
        publicationVenue={article.publication_venue}
        canonicalPath={canonicalPath}
        pdfUrl={article.pdf_url}
        locale={locale}
      />
    </article>
  );
}
