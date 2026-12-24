import React from 'react';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import type { Metadata } from 'next';
import {
  ArrowLeft,
  ArrowRight,
  BookOpen,
  Download,
  GraduationCap,
  Mail,
  MapPin,
  Palette,
  Scale,
  ShoppingBag,
  Sparkles,
} from 'lucide-react';
import { isValidLocale, SUPPORTED_LOCALES, type Locale } from '@/lib/i18n';
import { buildTrilingualMetadata } from '@/lib/seo-helpers';
import { serializeSafeJsonLd } from '@/lib/schema-org';

export async function generateStaticParams() {
  return SUPPORTED_LOCALES.map((locale) => ({ locale }));
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ locale: string }>;
}): Promise<Metadata> {
  const { locale } = await params;
  if (!isValidLocale(locale)) return {};
  const isFa = locale === 'fa';
  const isFr = locale === 'fr';

  return buildTrilingualMetadata({
    locale,
    path: '/contact',
    includeMarkdownTwin: true,
    title: isFa
      ? 'تماس با استاد دکتر حسن مکارمی (پاریس) | دعوت علمی، نمایشگاه و آثار'
      : isFr
        ? 'Contacter le Dr Hassan Makaremi (Paris) | Conférences, Expositions & Œuvres'
        : 'Contact Dr. Hassan Makaremi (Paris) | Lectures, Exhibitions & Inquiries',
    description: isFa
      ? 'درگاه مستقل و رسمی تماس با دکتر حسن مکارمی در پاریس: هماهنگی سخنرانی‌های دانشگاهی و روانکاوی، نمایشگاه‌های خط‌نقاشی، سفارش کتاب‌ها و اطلاعات حقوقی رسمی.'
      : isFr
        ? 'Page de contact officielle du Dr Hassan Makaremi à Paris : conférences académiques, expositions de calligraphie-peinture, acquisitions d’œuvres et mentions légales.'
        : 'Official contact page for Dr. Hassan Makaremi in Paris: academic lectures, calligraphy-painting exhibitions, book and artwork inquiries, and legal notices.',
  });
}

export default async function ContactPage({
  params,
}: {
  params: Promise<{ locale: string }>;
}) {
  const { locale } = (await params) as { locale: Locale };
  if (!isValidLocale(locale)) notFound();

  const isFa = locale === 'fa';
  const isFr = locale === 'fr';
  const tx = (fa: string, fr: string, en: string) => (isFa ? fa : isFr ? fr : en);
  const DirArrow = isFa ? ArrowLeft : ArrowRight;

  const jsonLd = {
    '@context': 'https://schema.org',
    '@graph': [
      {
        '@type': 'ContactPage',
        '@id': `https://makaremi.com/${locale}/contact#webpage`,
        url: `https://makaremi.com/${locale}/contact`,
        name: tx(
          'تماس با دکتر حسن مکارمی',
          'Contacter le Dr Hassan Makaremi',
          'Contact Dr. Hassan Makaremi'
        ),
        inLanguage: isFa ? 'fa-IR' : isFr ? 'fr-FR' : 'en',
        mainEntity: {
          '@type': 'Person',
          name: 'Dr. Hassan Makaremi',
          email: 'mailto:contact@makaremi.com',
          workLocation: {
            '@type': 'Place',
            address: {
              '@type': 'PostalAddress',
              addressLocality: 'Paris',
              addressCountry: 'FR',
            },
          },
        },
      },
      {
        '@type': 'BreadcrumbList',
        itemListElement: [
          {
            '@type': 'ListItem',
            position: 1,
            name: tx('صفحه اول', 'Accueil', 'Home'),
            item: `https://makaremi.com/${locale}`,
          },
          {
            '@type': 'ListItem',
            position: 2,
            name: tx('تماس با استاد', 'Contact', 'Contact'),
            item: `https://makaremi.com/${locale}/contact`,
          },
        ],
      },
    ],
  };

  const channels = [
    {
      id: 'academic',
      icon: GraduationCap,
      accent: 'text-teal-700 dark:text-teal-400',
      title: tx(
        'سخنرانی‌های دانشگاهی، روانکاوی و حافظ‌پژوهی',
        'Conférences Universitaires, Psychanalyse & Hafez',
        'Academic Lectures, Psychoanalysis & Hafez Seminars'
      ),
      desc: tx(
        'هماهنگی سمینارهای علمی، همایش‌های روانکاوی لکانی، نشست‌های حافظ‌پژوهی و گفت‌وگوهای رسانه‌ای.',
        'Invitations universitaires, colloques de psychanalyse lacanienne, séminaires sur Hafez et entretiens médias.',
        'Invitations for university lectures, Lacanian psychoanalysis symposia, Hafez seminars, and media interviews.'
      ),
      mailtoSubject: encodeURIComponent(
        tx('دعوت به سخنرانی یا همایش علمی', 'Invitation conférence académique', 'Academic Lecture Invitation')
      ),
      ctaLabel: tx('ارسال ایمیل هماهنگی همایش', 'Écrire pour une conférence', 'Email for Lecture Inquiry'),
    },
    {
      id: 'exhibitions',
      icon: Palette,
      accent: 'text-[var(--color-art)]',
      title: tx(
        'نمایشگاه‌های خط‌نقاشی، موزه‌ها و کیوریتوری',
        'Expositions de Calligraphie-Peinture & Musées',
        'Calligraphy-Painting Exhibitions & Curatorial Inquiries'
      ),
      desc: tx(
        'پیشنهاد نمایشگاه انفرادی یا گروهی در گالری‌ها و موزه‌های بین‌المللی، امانت آثار و کاتالوگ‌های نمایشگاهی.',
        'Propositions d’expositions muséales ou en galerie, prêts d’œuvres et catalogues internationaux.',
        'Solo or group exhibition invitations, museum loans, curatorial collaborations, and exhibition catalogues.'
      ),
      mailtoSubject: encodeURIComponent(
        tx('پیشنهاد نمایشگاه خط‌نقاشی', 'Proposition exposition calligraphie', 'Exhibition Inquiry')
      ),
      ctaLabel: tx('ارسال ایمیل امور نمایشگاهی', 'Écrire pour une exposition', 'Email for Exhibition Inquiry'),
    },
    {
      id: 'acquisitions',
      icon: ShoppingBag,
      accent: 'text-amber-700 dark:text-amber-400',
      title: tx(
        'تملک اثر اصل، چاپ موزه‌ای و سفارش کتاب‌ها',
        'Acquisition d’Œuvres, Tirages Fine Art & Livres',
        'Original Artworks, Fine Art Prints & Book Orders'
      ),
      desc: tx(
        'خرید آثار اصل و چاپ‌های شماره‌دار امضاشده با شناسنامه اصالت، یا تهیهٔ کتاب‌های فارسی و فرانسوی.',
        'Acquisition de toiles originales, tirages Fine Art signés et numérotés avec certificat d’authenticité, ou commande d’ouvrages.',
        'Acquire original canvases, signed numbered Fine Art editions with certificate of authenticity, or order published books.'
      ),
      href: `/${locale}/shop`,
      ctaLabel: tx('ورود به فروشگاه رسمی آثار', 'Accéder à la Boutique', 'Visit Official Shop'),
    },
    {
      id: 'assistant',
      icon: Sparkles,
      accent: 'text-indigo-700 dark:text-indigo-400',
      title: tx(
        'پرسش پژوهشی از کل آثار با دستیار هوشمند',
        'Interroger les Archives avec l’Assistant IA',
        'Research Questions via the AI Archive Assistant'
      ),
      desc: tx(
        'جستجوی فوری در بیش از ۴۰۰ مقاله، ۳۵ کتاب، ۳۰۰ شعر و ۵۵۵ متن سخنرانی دکتر حسن مکارمی با ارجاع دقیق به منبع.',
        'Recherche instantanée dans plus de 400 articles, 35 livres, 300 poèmes et 555 conférences transcrites avec citations exactes.',
        'Search across 400+ essays, 35 books, 300 poems, and 555 transcribed lectures with exact scholarly citations.'
      ),
      href: `/${locale}/assistant`,
      ctaLabel: tx('گفتگو با دستیار هوشمند پژوهشگر', 'Ouvrir l’Assistant IA', 'Open AI Research Assistant'),
    },
  ];

  return (
    <div className="space-y-12">
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: serializeSafeJsonLd(jsonLd) }}
      />
      <link
        rel="alternate"
        type="text/markdown"
        href={`/${locale}/contact.md`}
        title="Markdown Twin"
      />

      {/* Breadcrumb & AEO Markdown Twin */}
      <nav
        aria-label={tx('راهنمای مسیر', 'Fil d’Ariane', 'Breadcrumb')}
        className="flex items-center justify-between text-xs text-[var(--foreground-muted)]"
      >
        <Link
          href={`/${locale}`}
          className="inline-flex items-center gap-1 hover:text-[var(--primary)] transition-colors font-medium"
        >
          {isFa ? <ArrowRight size={14} /> : <ArrowLeft size={14} />}
          <span>{tx('بازگشت به صفحه اول', 'Retour à l’accueil', 'Back to Home')}</span>
        </Link>

        <Link
          href={`/${locale}/contact.md`}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex items-center gap-1 font-mono px-2.5 py-1 rounded-md bg-[var(--surface-sunken)] border border-[var(--border-subtle)] text-[var(--foreground)] hover:text-[var(--primary)] transition-colors"
        >
          <Download size={12} />
          <span>.md (AEO Twin)</span>
        </Link>
      </nav>

      {/* Hero Header — STRICT SINGLE H1 */}
      <header className="rounded-3xl bg-[var(--surface-artifact)] border border-[var(--border-subtle)] p-6 sm:p-10 space-y-6">
        <div className="space-y-3 max-w-3xl">
          <div className="inline-flex items-center gap-2 text-xs font-mono uppercase text-emerald-700 dark:text-emerald-400 font-bold">
            <Mail size={16} />
            <span>
              {tx(
                'ارتباط مستقیم و رسمی • آتلیه و دفتر پاریس',
                'Contact Direct & Officiel • Atelier de Paris',
                'Direct Official Contact • Paris Atelier & Office'
              )}
            </span>
          </div>

          <h1 className="text-3xl sm:text-4xl lg:text-5xl font-black text-[var(--foreground)] tracking-tight leading-tight">
            {tx(
              'تماس با استاد دکتر حسن مکارمی',
              'Contacter le Dr Hassan Makaremi',
              'Contact Dr. Hassan Makaremi'
            )}
          </h1>

          <p className="text-sm sm:text-base text-[var(--foreground-muted)] leading-relaxed">
            {tx(
              'برای دعوت به سخنرانی‌های دانشگاهی و همایش‌های روانکاوی، هماهنگی نمایشگاه‌های بین‌المللی خط‌نقاشی، مکاتبات پژوهشی، امور نشر و کتاب‌ها یا مشاوره در پاریس می‌توانید مستقیماً از طریق نشانی رسمی زیر مکاتبه فرمایید.',
              'Pour toute invitation académique, exposition internationale de calligraphie-peinture, correspondance scientifique, édition d’ouvrages ou prise de contact à Paris.',
              'For academic invitations, international calligraphy-painting exhibitions, scholarly correspondence, publishing inquiries, or Paris consultations, please reach out directly below.'
            )}
          </p>
        </div>

        {/* Direct Official Contact Strip */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4 pt-2">
          <a
            href="mailto:contact@makaremi.com"
            className="group p-5 rounded-2xl bg-[var(--surface-card)] border border-[var(--border-medium)] hover:border-[var(--primary)] transition-all flex items-center justify-between gap-3"
          >
            <div className="space-y-1 min-w-0">
              <span className="text-[11px] font-bold text-[var(--foreground-muted)] block">
                {tx('پست الکترونیک رسمی دفتر استاد', 'Courriel officiel', 'Official Email Address')}
              </span>
              <span dir="ltr" className="text-base font-mono font-black text-[var(--primary)] block truncate">
                contact@makaremi.com
              </span>
            </div>
            <Mail size={20} className="text-[var(--primary)] shrink-0" />
          </a>

          <div className="p-5 rounded-2xl bg-[var(--surface-card)] border border-[var(--border-subtle)] flex items-center justify-between gap-3">
            <div className="space-y-1">
              <span className="text-[11px] font-bold text-[var(--foreground-muted)] block">
                {tx('محل فعالیت و آتلیه', 'Localisation de l’atelier', 'Atelier & Practice Location')}
              </span>
              <span className="text-base font-bold text-[var(--foreground)] block">
                {tx('پاریس، فرانسه (Paris, France)', 'Paris, France', 'Paris, France')}
              </span>
            </div>
            <MapPin size={20} className="text-amber-600 shrink-0" />
          </div>

          <Link
            href={`/${locale}/books`}
            className="group p-5 rounded-2xl bg-[var(--surface-card)] border border-[var(--border-subtle)] hover:border-[var(--primary)] transition-all flex items-center justify-between gap-3"
          >
            <div className="space-y-1">
              <span className="text-[11px] font-bold text-[var(--foreground-muted)] block">
                {tx('کتاب‌ها و ناشران همکار', 'Éditeurs & Bibliographie', 'Books & Publishers')}
              </span>
              <span className="text-sm font-bold text-[var(--foreground)] group-hover:text-[var(--primary)] block">
                {tx('L’Harmattan · فروغ · اچ اند اس · گردون', 'L’Harmattan · Forough · H&S', 'L’Harmattan · Forough · H&S')}
              </span>
            </div>
            <BookOpen size={20} className="text-[var(--foreground-muted)] group-hover:text-[var(--primary)] shrink-0" />
          </Link>
        </div>
      </header>

      {/* 4 Structured Inquiry Channels */}
      <section aria-label={tx('موضوعات تماس و مکاتبه', 'Motifs de contact', 'Inquiry Channels')} className="space-y-5">
        <h2 className="text-xl sm:text-2xl font-black text-[var(--foreground)] border-b border-[var(--border-subtle)] pb-3">
          {tx('درگاه‌های تخصصی ارتباط و همکاری', 'Canaux de Correspondance', 'Dedicated Inquiry Channels')}
        </h2>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          {channels.map((ch) => {
            const Icon = ch.icon;
            return (
              <article
                key={ch.id}
                className="p-6 rounded-2xl bg-[var(--surface-card)] border border-[var(--border-subtle)] flex flex-col justify-between gap-5 shadow-[var(--shadow-sm)]"
              >
                <div className="space-y-3">
                  <div className={`w-10 h-10 rounded-xl bg-[var(--surface-sunken)] border border-[var(--border-subtle)] flex items-center justify-center ${ch.accent}`}>
                    <Icon size={20} />
                  </div>
                  <h3 className="text-lg font-extrabold text-[var(--foreground)] leading-snug">
                    {ch.title}
                  </h3>
                  <p className="text-xs sm:text-sm text-[var(--foreground-muted)] leading-relaxed">
                    {ch.desc}
                  </p>
                </div>

                <div className="pt-3 border-t border-[var(--border-subtle)]">
                  {ch.href ? (
                    <Link
                      href={ch.href}
                      className="inline-flex items-center gap-1.5 text-xs font-extrabold text-[var(--primary)] hover:underline"
                    >
                      <span>{ch.ctaLabel}</span>
                      <DirArrow size={14} />
                    </Link>
                  ) : (
                    <a
                      href={`mailto:contact@makaremi.com?subject=${ch.mailtoSubject}`}
                      className="inline-flex items-center gap-1.5 text-xs font-extrabold text-[var(--primary)] hover:underline"
                    >
                      <Mail size={14} />
                      <span>{ch.ctaLabel}</span>
                    </a>
                  )}
                </div>
              </article>
            );
          })}
        </div>
      </section>

      {/* Legal Notices & Transparency Bar */}
      <section
        aria-label={tx('اطلاعات حقوقی و شفافیت', 'Mentions légales et transparence', 'Legal Notices & Transparency')}
        className="rounded-2xl bg-[var(--surface-sunken)] border border-[var(--border-subtle)] p-6 flex flex-col md:flex-row md:items-center justify-between gap-4"
      >
        <div className="space-y-1">
          <div className="inline-flex items-center gap-2 text-xs font-bold text-[var(--foreground)]">
            <Scale size={15} className="text-[var(--primary)]" />
            <span>
              {tx(
                'اطلاعات حقوقی رسمی، حریم خصوصی (RGPD) و شرایط فروش فرانسه',
                'Mentions légales (LCEN), Confidentialité (RGPD) & CGV',
                'Official Legal Notices (LCEN), GDPR Privacy & French Terms of Sale'
              )}
            </span>
          </div>
          <p className="text-xs text-[var(--foreground-muted)]">
            {tx(
              'تمامی مکاتبات، سفارش‌ها و حقوق مالکیت معنوی آثار مطابق قوانین رسمی جمهوری فرانسه و اتحادیه اروپا محافظت می‌شوند.',
              'L’ensemble des correspondances, acquisitions et droits d’auteur sont protégés conformément au droit français et européen.',
              'All correspondence, acquisitions, and intellectual property rights are governed by French and European Union law.'
            )}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 text-xs shrink-0">
          <Link
            href={`/${locale}/about/contact-mention-fa`}
            className="px-3 py-2 rounded-xl bg-[var(--surface-card)] border border-[var(--border-subtle)] font-bold text-[var(--foreground)] hover:border-[var(--primary)]"
          >
            {tx('صفحه حقوقی آرشیو', 'Mention légale', 'Archival Legal Notice')}
          </Link>
          <Link
            href={`/${locale}/legal/mentions-legales`}
            className="px-3 py-2 rounded-xl bg-[var(--surface-card)] border border-[var(--border-subtle)] font-bold text-[var(--foreground)] hover:border-[var(--primary)]"
          >
            Mentions légales
          </Link>
          <Link
            href={`/${locale}/legal/cgv`}
            className="px-3 py-2 rounded-xl bg-[var(--surface-card)] border border-[var(--border-subtle)] font-bold text-[var(--foreground)] hover:border-[var(--primary)]"
          >
            CGV
          </Link>
          <Link
            href={`/${locale}/legal/confidentialite`}
            className="px-3 py-2 rounded-xl bg-[var(--surface-card)] border border-[var(--border-subtle)] font-bold text-[var(--foreground)] hover:border-[var(--primary)]"
          >
            RGPD
          </Link>
        </div>
      </section>
    </div>
  );
}
