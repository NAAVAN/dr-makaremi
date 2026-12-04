import React from 'react';
import Link from 'next/link';
import { BookOpen, Feather, FileText, Network, PlayCircle } from 'lucide-react';
import type { Locale } from '@makaremi/shared';
import type { ArticleIntertextualGraph } from '@/lib/articles/intertextual-links';

export function ArticleKnowledgeGraphLinks({
  graph,
  locale,
}: {
  graph: ArticleIntertextualGraph;
  locale: Locale;
}) {
  const hasAny =
    graph.videoMoments.length > 0 ||
    graph.relatedBooks.length > 0 ||
    graph.relatedPoems.length > 0 ||
    graph.relatedArticles.length > 0;

  if (!hasAny) return null;

  const isFa = locale === 'fa';
  const isFr = locale === 'fr';

  return (
    <section
      aria-label={
        isFa
          ? 'ردپای این مفهوم در دیگر آثار دکتر حسن مکارمی'
          : isFr
            ? 'Réseau conceptuel dans l’œuvre du Dr Hassan Makaremi'
            : 'Intertextual Connections Across Dr. Makaremi’s Works'
      }
      className="no-print mt-10 rounded-3xl bg-[var(--surface-card)] border border-[var(--border-subtle)] p-5 sm:p-6 space-y-5 shadow-xs"
    >
      <div className="flex items-center gap-2.5 border-b border-[var(--border-subtle)] pb-3">
        <Network size={18} className="text-[var(--primary)] shrink-0" />
        <div>
          <h2 className="text-base sm:text-lg font-extrabold text-[var(--foreground)]">
            {isFa
              ? 'شبکهٔ دانش بینامتنی: پیوند این جستار با دیگر آثار دکتر مکارمی'
              : isFr
                ? 'Réseau intertextuel : conférences, livres et essais liés'
                : 'Intertextual Knowledge Graph: Related Lectures, Books & Essays'}
          </h2>
          <p className="text-xs text-[var(--foreground-muted)]">
            {isFa
              ? 'سخنرانی‌های ویدیویی هم‌مفهوم (با لحظهٔ دقیق)، کتاب‌ها، اشعار و مقالات مرتبط برای پژوهش عمیق‌تر'
              : isFr
                ? 'Passages vidéo horodatés, ouvrages et articles connexes dans le corpus'
                : 'Timestamped video lectures, books, poems, and companion essays'}
          </p>
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {/* Related Video Lectures with Exact Timestamps */}
        {graph.videoMoments.length > 0 && (
          <div className="rounded-2xl bg-[var(--surface-sunken)] border border-[var(--border-subtle)] p-4 space-y-2.5">
            <div className="flex items-center gap-1.5 text-xs font-extrabold text-[var(--primary)]">
              <PlayCircle size={15} />
              <span>
                {isFa
                  ? 'سخنرانی‌های ویدیویی هم‌موضوع'
                  : isFr
                    ? 'Conférences vidéo associées'
                    : 'Related Video Lectures'}
              </span>
            </div>
            <div className="space-y-2">
              {graph.videoMoments.map((vm) => (
                <Link
                  key={vm.slug}
                  href={vm.href}
                  className="block rounded-xl bg-[var(--surface-card)] border border-[var(--border-subtle)] hover:border-[var(--primary)] p-2.5 transition-colors space-y-1"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-bold text-[var(--foreground)] line-clamp-1">
                      {vm.title}
                    </span>
                    {vm.timestampLabel && (
                      <span className="shrink-0 px-2 py-0.5 rounded-full bg-[var(--primary)]/12 text-[var(--primary)] font-mono text-[10px] font-bold">
                        ⏱ {vm.timestampLabel}
                      </span>
                    )}
                  </div>
                  {vm.excerpt && (
                    <p className="text-[11px] text-[var(--foreground-muted)] line-clamp-2">
                      «{vm.excerpt}...»
                    </p>
                  )}
                </Link>
              ))}
            </div>
          </div>
        )}

        {/* Related Books & Poems */}
        {(graph.relatedBooks.length > 0 || graph.relatedPoems.length > 0) && (
          <div className="rounded-2xl bg-[var(--surface-sunken)] border border-[var(--border-subtle)] p-4 space-y-2.5">
            <div className="flex items-center gap-1.5 text-xs font-extrabold text-[var(--primary)]">
              <BookOpen size={15} />
              <span>
                {isFa
                  ? 'کتاب‌ها و اشعار هم‌افق'
                  : isFr
                    ? 'Livres et poèmes liés'
                    : 'Related Books & Poetry'}
              </span>
            </div>
            <div className="space-y-2">
              {graph.relatedBooks.map((bk) => (
                <Link
                  key={`bk-${bk.slug}`}
                  href={bk.href}
                  className="flex items-center justify-between gap-2 rounded-xl bg-[var(--surface-card)] border border-[var(--border-subtle)] hover:border-[var(--primary)] p-2.5 transition-colors"
                >
                  <span className="text-xs font-bold text-[var(--foreground)] line-clamp-1">
                    {bk.title}
                  </span>
                  <span className="shrink-0 text-[10px] font-mono px-2 py-0.5 rounded bg-[var(--surface-sunken)] text-[var(--foreground-muted)]">
                    {bk.badge}
                  </span>
                </Link>
              ))}
              {graph.relatedPoems.map((pm) => (
                <Link
                  key={`pm-${pm.slug}`}
                  href={pm.href}
                  className="flex items-center justify-between gap-2 rounded-xl bg-[var(--surface-card)] border border-[var(--border-subtle)] hover:border-[var(--primary)] p-2.5 transition-colors"
                >
                  <span className="inline-flex items-center gap-1.5 text-xs font-bold text-[var(--foreground)] line-clamp-1">
                    <Feather size={12} className="text-[var(--primary)] shrink-0" />
                    <span>{pm.title}</span>
                  </span>
                  <span className="shrink-0 text-[10px] px-2 py-0.5 rounded bg-[var(--surface-sunken)] text-[var(--foreground-muted)]">
                    {pm.badge}
                  </span>
                </Link>
              ))}
            </div>
          </div>
        )}
      </div>

      {/* Companion Articles */}
      {graph.relatedArticles.length > 0 && (
        <div className="pt-2 border-t border-[var(--border-subtle)] space-y-2">
          <div className="flex items-center gap-1.5 text-xs font-extrabold text-[var(--foreground)]">
            <FileText size={14} className="text-[var(--primary)]" />
            <span>
              {isFa
                ? 'جستارهای پیشنهادی برای ادامهٔ مطالعه:'
                : isFr
                  ? 'Articles recommandés pour approfondir :'
                  : 'Recommended Companion Essays:'}
            </span>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
            {graph.relatedArticles.map((ra) => (
              <Link
                key={ra.slug}
                href={ra.href}
                className="rounded-xl bg-[var(--surface-sunken)] border border-[var(--border-subtle)] hover:border-[var(--primary)] p-3 text-xs font-bold text-[var(--foreground)] transition-colors flex flex-col justify-between gap-1.5"
              >
                <span className="line-clamp-2 leading-relaxed">{ra.title}</span>
                <span className="text-[10px] font-mono text-[var(--foreground-muted)]">
                  {ra.badge}
                </span>
              </Link>
            ))}
          </div>
        </div>
      )}
    </section>
  );
}
