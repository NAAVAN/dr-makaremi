'use client';

import React, { useCallback, useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import {
  Search,
  Menu,
  X,
  BookOpen,
  BookMarked,
  Palette,
  Compass,
  Sparkles,
  Radio,
  ChevronDown,
  UserCheck,
  Feather,
  Video,
  Home,
  ShoppingBag,
  Newspaper,
  Mail,
} from 'lucide-react';
import { LanguageSwitcher } from './LanguageSwitcher';
import { ThemeToggle } from './ThemeToggle';
import { SearchModal } from './SearchModal';
import { MirrorSwitcher } from './MirrorSwitcher';
import { useAcquisitionCart } from '@/components/commerce/CartProvider';
import type { Locale } from '@makaremi/shared';

interface HeaderProps {
  locale: Locale;
}

interface SubMenuItem {
  href: string;
  label: string;
  badge?: string;
}

interface NavGroupItem {
  href: string;
  label: string;
  accent: string;
  icon?: React.ComponentType<{ size?: number; className?: string }>;
  subItems?: SubMenuItem[];
}

export function Header({ locale }: HeaderProps) {
  const pathname = usePathname();
  const { itemCount, openDrawer } = useAcquisitionCart();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [openMobileGroup, setOpenMobileGroup] = useState<string | null>(null);
  const [openDesktopGroup, setOpenDesktopGroup] = useState<string | null>(null);
  const [searchOpen, setSearchOpen] = useState(false);
  const [mirrorOpen, setMirrorOpen] = useState(false);

  const navBarRef = useRef<HTMLElement>(null);
  const suppressHoverGroupRef = useRef<string | null>(null);

  const closeAllMenus = useCallback((suppressGroupHref?: string) => {
    if (suppressGroupHref) {
      suppressHoverGroupRef.current = suppressGroupHref;
    }
    setOpenDesktopGroup(null);
    setMobileMenuOpen(false);
    setOpenMobileGroup(null);
    if (typeof document !== 'undefined' && document.activeElement instanceof HTMLElement) {
      document.activeElement.blur();
    }
  }, []);

  // Automatically close menus on route pathname changes
  useEffect(() => {
    setOpenDesktopGroup(null);
    setMobileMenuOpen(false);
    setOpenMobileGroup(null);
  }, [pathname]);

  // Global Cmd+K / Ctrl+K shortcut, Escape key, and outside click dismissal
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setSearchOpen((prev) => !prev);
      } else if (e.key === 'Escape') {
        closeAllMenus();
      }
    };
    const onPointerDown = (e: PointerEvent) => {
      if (navBarRef.current && !navBarRef.current.contains(e.target as Node)) {
        setOpenDesktopGroup(null);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('pointerdown', onPointerDown);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('pointerdown', onPointerDown);
    };
  }, [closeAllMenus]);

  if (pathname?.includes('/curation-studio') || pathname?.includes('/dashboard')) {
    return null;
  }

  const isFa = locale === 'fa';
  const isFr = locale === 'fr';

  const psychoSlug = isFr ? 'psychanalyse' : 'psychoanalysis';

  const navGroups: NavGroupItem[] = [
    {
      href: `/${locale}`,
      label: isFa ? 'صفحه اول' : isFr ? 'Accueil' : 'Home',
      accent: 'var(--primary)',
      icon: Home,
    },
    {
      href: `/${locale}/articles`,
      label: isFa ? 'خبر و بلاگ' : isFr ? 'Actualités & Blog' : 'News & Blog',
      accent: '#0f766e',
      icon: Newspaper,
      subItems: [
        {
          href: `/${locale}/articles?view=news`,
          label: isFa
            ? 'اخبار، رویدادها و گزارش‌های تازه'
            : isFr
              ? 'Actualités & Événements'
              : 'Latest News & Events',
        },
        {
          href: `/${locale}/articles?view=blog`,
          label: isFa
            ? 'بلاگ، یادداشت‌ها و مقالات پژوهشی'
            : isFr
              ? 'Blog, Essais & Articles'
              : 'Blog, Essays & Research Articles',
        },
        {
          href: `/${locale}/articles`,
          label: isFa
            ? 'آرشیو جامع همه مقالات و خبرها'
            : isFr
              ? 'Archive complète des articles'
              : 'Complete Archive of Articles & News',
          badge: '404',
        },
        {
          href: `/${locale}/articles/feed.xml`,
          label: isFa
            ? 'خوراک تمام‌متن ضدسانسور (RSS 2.0)'
            : isFr
              ? 'Flux RSS intégral anti-censure'
              : 'Full-Text RSS 2.0 Feed',
          badge: 'RSS',
        },
      ],
    },
    {
      href: `/${locale}/${psychoSlug}`,
      label: isFa ? 'روانکاوی' : isFr ? 'Psychanalyse' : 'Psychoanalysis',
      accent: 'var(--color-psychoanalysis)',
      icon: Sparkles,
      subItems: [
        {
          href: `/${locale}/${psychoSlug}/articles`,
          label: isFa
            ? 'مقالات بالینی و نظری لکانی'
            : isFr
              ? 'Articles Cliniques & Théoriques'
              : 'Clinical & Theoretical Lacanian Articles',
          badge: '140',
        },
        {
          href: `/${locale}/media?series=dar-ravanpajoohi-ba-makaremi#videos-archive`,
          label: isFa
            ? 'مجموعه فیلم‌ها: «در روان‌‌پژوهی»'
            : isFr
              ? 'Série Vidéo : « Recherche Psychanalytique »'
              : 'Video Series: “In Psycho-Research”',
        },
        {
          href: `/${locale}/media?series=negah-e-ravankav#videos-archive`,
          label: isFa
            ? 'مجموعه فیلم‌ها: «نگاه روانکاو»'
            : isFr
              ? 'Série Vidéo : « Le Regard du Psychanalyste »'
              : 'Video Series: “The Psychoanalyst’s Gaze”',
        },
        {
          href: `/${locale}/books?genre=psychoanalysis`,
          label: isFa
            ? 'کتاب‌های روانکاوی (تألیف و ترجمه لکان)'
            : isFr
              ? 'Livres de Psychanalyse & Traductions de Lacan'
              : 'Psychoanalysis Books & Lacan Translations',
        },
        {
          href: `/${locale}/about/konferans-ravankavi-ir`,
          label: isFa
            ? 'کنفرانس‌های روانکاوی و همایش روان‌پژوهان'
            : isFr
              ? 'Conférences en Psychanalyse'
              : 'Psychoanalysis Conferences',
        },
        {
          href: `/${locale}/glossary`,
          label: isFa
            ? 'واژه‌نامه تحلیلی روانکاوی لکانی'
            : isFr
              ? 'Glossaire Analytique Lacanien'
              : 'Controlled Lacanian Glossary',
        },
      ],
    },
    {
      href: `/${locale}/strategy`,
      label: isFa ? 'پژوهش و جامعه' : isFr ? 'Recherche' : 'Research',
      accent: 'var(--color-strategy)',
      icon: Compass,
      subItems: [
        {
          href: `/${locale}/strategy/articles`,
          label: isFa
            ? 'مقالات پژوهش، جامعه و سرزمین فرهنگی ایران'
            : isFr
              ? 'Articles Recherche & Terre Culturelle d’Iran'
              : 'Cultural Research & Society Articles',
        },
        {
          href: `/${locale}/human-rights`,
          label: isFa
            ? 'حقوق بشر، دادخواهی و عدالت انتقالی'
            : isFr
              ? 'Droits Humains & Justice Transitionnelle'
              : 'Human Rights & Transitional Justice',
        },
        {
          href: `/${locale}/books?genre=strategy`,
          label: isFa
            ? 'کتاب‌های راهبردی (دوران گذار و ایران آینده)'
            : isFr
              ? 'Livres de Stratégie & Iran du Futur'
              : 'Strategic Books (Transition & Future Iran)',
        },
        {
          href: `/${locale}/books?genre=culture`,
          label: isFa
            ? 'کتاب‌های پژوهش و فرهنگ ایران'
            : isFr
              ? 'Livres de Recherche Culturelle'
              : 'Cultural Research Monographs',
        },
        {
          href: `/${locale}/about?tab=conferences`,
          label: isFa
            ? 'کنفرانس‌های پژوهش و جامعه (متن کامل)'
            : isFr
              ? 'Conférences Recherche & Société'
              : 'Research & Society Conferences',
        },
      ],
    },
    {
      href: `/${locale}/gallery`,
      label: isFa ? 'هنر' : isFr ? 'Art' : 'Art',
      accent: 'var(--color-art)',
      icon: Palette,
      subItems: [
        {
          href: `/${locale}/gallery`,
          label: isFa
            ? 'گالری خط‌نقاشی و زوم عمیق (IIIF) + صدای استاد'
            : isFr
              ? 'Galeries Calligraphie IIIF & Guide Vocal'
              : 'Calligraphy-Painting IIIF Gallery & Voice Guide',
          badge: '29',
        },
        {
          href: `/${locale}/gallery#exhibitions-hall`,
          label: isFa
            ? 'نمایشگاه‌های بین‌المللی (آرشیو عکس‌دار)'
            : isFr
              ? 'Historique des Expositions Internationales'
              : 'International Exhibitions Archive',
          badge: '27',
        },
        {
          href: `/${locale}/art/exhibitions/moscow-museum-modern-calligraphy`,
          label: isFa
            ? 'گنجینه موزه مدرن خوشنویسی مسکو (۷ اثر دائمی)'
            : isFr
              ? 'Collection du Musée de la Calligraphie de Moscou'
              : 'Moscow Museum of Calligraphy (7 Permanent Works)',
        },
        {
          href: `/${locale}/art/exhibitions/unesco-paris-2009-dialogue-of-scripts`,
          label: isFa
            ? 'نمایشگاه و نشست یونسکو پاریس ۲۰۰۹'
            : isFr
              ? 'Exposition & Colloque UNESCO Paris 2009'
              : 'UNESCO Paris 2009 Exhibition & Lecture',
        },
        {
          href: `/${locale}/art/articles`,
          label: isFa
            ? 'مقالات هنر، خوشنویسی و زیبایی‌شناسی'
            : isFr
              ? 'Articles Art & Calligraphie'
              : 'Art & Calligraphy Essays',
          badge: '28',
        },
        {
          href: `/${locale}/media?series=az-namadpardazi-ta-nastaaliq#videos-archive`,
          label: isFa
            ? 'فیلم‌های خط‌نقاشی، نستعلیق و یونسکو ۲۰۰۹'
            : isFr
              ? 'Vidéos Calligraphie & UNESCO 2009'
              : 'Calligraphy Films & UNESCO 2009',
        },
        {
          href: `/${locale}/books?genre=art`,
          label: isFa
            ? 'کتاب‌های هنر و خوشنویسی (L’Harmattan)'
            : isFr
              ? 'Bibliographie Art & Calligraphie'
              : 'Art & Calligraphy Bibliography',
        },
      ],
    },
    {
      href: `/${locale}/poetry`,
      label: isFa ? 'اشعار' : isFr ? 'Poèmes' : 'Poems',
      accent: '#9f1239',
      icon: Feather,
      subItems: [
        {
          href: `/${locale}/poetry`,
          label: isFa
            ? 'دفتر کامل اشعار فارسی و فرانسوی (با ساختار بندها)'
            : isFr
              ? 'Recueil complet des poèmes (persan & français)'
              : 'Complete Archive of Poems (Persian & French)',
          badge: '300',
        },
        {
          href: `/${locale}/poetry#poems-archive`,
          label: isFa
            ? 'جستجو و مرور سروده‌های دکتر حسن مکارمی'
            : isFr
              ? 'Explorer tous les poèmes'
              : 'Browse All Poems',
        },
        {
          href: `/${locale}/media?series=video-poems#videos-archive`,
          label: isFa
            ? 'مجموعه ویدیوشعرها (شعر و تصویر)'
            : isFr
              ? 'Vidéos-Poèmes (Poésie & Image)'
              : 'Video-Poems (Poetry & Visuals)',
        },
        {
          href: `/${locale}/books?genre=poetry`,
          label: isFa
            ? 'کتاب‌های شعر دوزبانه (پیانو با چهار دست / این باغ را...)'
            : isFr
              ? 'Livres de Poésie Bilingue (Piano à quatre mains)'
              : 'Bilingual Poetry Books',
        },
      ],
    },
    {
      href: `/${locale}/hafez`,
      label: isFa ? 'حافظ‌پژوهی' : isFr ? 'Hafez' : 'Hafez',
      accent: '#d97706',
      icon: BookMarked,
      subItems: [
        {
          href: `/${locale}/hafez`,
          label: isFa
            ? 'قطب مستقل حافظ‌پژوهی (دیگرشنیدن حافظ)'
            : isFr
              ? 'Pôle Hafez : Écouter Hafez Autrement'
              : 'Hafezology Hub: Listening Differently to Hafez',
          badge: isFa ? 'قطب' : 'Hub',
        },
        {
          href: `/${locale}/hafez#hafez-videos`,
          label: isFa
            ? 'مجموعه ویدیویی «صدای سخن عشق (حافظ)»'
            : isFr
              ? 'Série Vidéo « La Voix de l’Amour (Hafez) »'
              : 'Video Series: “The Voice of Love (Hafez)”',
        },
        {
          href: `/${locale}/books?genre=hafez`,
          label: isFa
            ? 'سه‌گانه کتاب‌های حافظ‌پژوهی (فارسی و L’Harmattan)'
            : isFr
              ? 'Trilogie des Livres sur Hafez (L’Harmattan)'
              : 'Trilogy of Hafezology Books',
        },
        {
          href: `/${locale}/about/rfi-hafez-ir`,
          label: isFa
            ? 'گفتگوی رادیو RFI و کنفرانس‌های حافظ پاریس'
            : isFr
              ? 'Entretien RFI & Conférences sur Hafez'
              : 'RFI Interview & Paris Hafez Conferences',
        },
        {
          href: `/${locale}/gallery?series=sabt-eghdamat-hafez-2015#iiif-stage`,
          label: isFa
            ? 'گالری خط‌نقاشی «ثبت اقدامات حافظ»'
            : isFr
              ? 'Galerie Calligraphique Hafez'
              : 'Hafez Calligraphic Series',
        },
      ],
    },
    {
      href: `/${locale}/books`,
      label: isFa ? 'کتاب‌ها' : isFr ? 'Livres' : 'Books',
      accent: 'var(--primary)',
      icon: BookOpen,
      subItems: [
        {
          href: `/${locale}/books`,
          label: isFa
            ? 'تالار جامع ۳۵ کتاب و ویترین سه‌بعدی موزه‌ای'
            : isFr
              ? 'Bibliothèque 3D (35 Livres) & Lecteur Interactif'
              : '3D Book Showcase (35 Books) & Page-Flip Reader',
          badge: '35 3D',
        },
        {
          href: `/${locale}/books?genre=psychoanalysis`,
          label: isFa ? 'کتاب‌های روانکاوی لکانی' : isFr ? 'Livres de Psychanalyse' : 'Psychoanalysis Books',
        },
        {
          href: `/${locale}/books?genre=hafez`,
          label: isFa ? 'کتاب‌های حافظ‌پژوهی (فارسی و فرانسه)' : isFr ? 'Livres sur Hafez' : 'Hafez Studies Books',
        },
        {
          href: `/${locale}/books?genre=strategy`,
          label: isFa ? 'کتاب‌های مطالعات راهبردی و ایران آینده' : isFr ? 'Livres de Stratégie' : 'Strategy Books',
        },
        {
          href: `/${locale}/books?genre=novel`,
          label: isFa
            ? 'رمان (جغرافیای بازار وکیل)'
            : isFr
              ? 'Roman (Géographie du Bazar Vakil)'
              : 'Novel (Geography of Vakil Bazaar)',
        },
        {
          href: `/${locale}/books?genre=memoir`,
          label: isFa
            ? 'خاطرات و تاریخ شفاهی (گریز ناگزیر / دفتر خاطرات)'
            : isFr
              ? 'Mémoires & Récits (Fuite inévitable)'
              : 'Memoirs & Oral History',
        },
        {
          href: `/${locale}/book-studio`,
          label: isFa
            ? 'استودیوی مدیریت و مهندسی کتاب 3D'
            : isFr
              ? 'Studio d’Édition 3D'
              : '3D Book Publishing Studio',
          badge: 'Studio',
        },
      ],
    },
    {
      href: `/${locale}/media`,
      label: isFa ? 'فیلم‌ها' : isFr ? 'Vidéos' : 'Films',
      accent: 'var(--color-strategy)',
      icon: Video,
      subItems: [
        {
          href: `/${locale}/media`,
          label: isFa
            ? 'آرشیو جامع ۵۷۰ فیلم و سخنرانی (با متن همگام)'
            : isFr
              ? 'Archives Complètes des 570 Vidéos & Conférences'
              : 'Complete 570 Video Lectures & Synced Transcripts',
          badge: '570',
        },
        {
          href: `/${locale}/media?lang=fa#videos-archive`,
          label: isFa ? 'ویدیوهای فارسی (۴۸۶ اثر)' : isFr ? 'Vidéos en persan (486)' : 'Persian Videos (486)',
        },
        {
          href: `/${locale}/media?lang=fr#videos-archive`,
          label: isFa ? 'ویدیوهای فرانسوی (۴۷ اثر)' : isFr ? 'Vidéos en français (47)' : 'French Videos (47)',
        },
        {
          href: `/${locale}/media?lang=en#videos-archive`,
          label: isFa ? 'ویدیوهای انگلیسی و دوزبانه (۳۷ اثر)' : isFr ? 'Vidéos en anglais & bilingues (37)' : 'English & Bilingual Videos (37)',
        },
        {
          href: `/${locale}/media?series=morouri-bar-60-sal-zendegi#videos-archive`,
          label: isFa ? 'مستند ۶۰ سال زندگی و سفرها' : isFr ? 'Documentaire 60 ans de vie' : '60 Years Documentary',
        },
      ],
    },
    {
      href: `/${locale}/shop`,
      label: isFa ? 'فروشگاه' : isFr ? 'Boutique' : 'Shop',
      accent: '#b45309',
      icon: ShoppingBag,
      subItems: [
        {
          href: `/${locale}/shop`,
          label: isFa
            ? 'تالار جامع تملک تابلوها، چاپ موزه‌ای و کتاب‌ها'
            : isFr
              ? 'Boutique — Œuvres, Tirages Fine Art & Livres'
              : 'Shop — Originals, Fine Art Prints & Books',
          badge: 'EUR',
        },
        {
          href: `/${locale}/legal/cgv`,
          label: isFa
            ? 'شرایط عمومی فروش فرانسه (CGV)'
            : isFr
              ? 'Conditions Générales de Vente (CGV)'
              : 'French Terms of Sale (CGV)',
        },
        {
          href: `/${locale}/legal/mentions-legales`,
          label: isFa
            ? 'اطلاعات حقوقی رسمی (Mentions légales)'
            : isFr
              ? 'Mentions légales (LCEN)'
              : 'Legal Notices (LCEN)',
        },
        {
          href: `/${locale}/legal/retractation`,
          label: isFa
            ? 'انصراف از خرید (قانون ۱۴ روزه فرانسه)'
            : isFr
              ? 'Renoncer au contrat ici (14 jours)'
              : 'Withdraw from Contract (14 Days)',
        },
      ],
    },
    {
      href: `/${locale}/about`,
      label: isFa ? 'در مورد' : isFr ? 'À Propos' : 'About',
      accent: '#0d9488',
      icon: UserCheck,
      subItems: [
        {
          href: `/${locale}/about?tab=cv`,
          label: isFa
            ? 'شرح حال و کارنامه ۶ دانشگاه (ایران و فرانسه)'
            : isFr
              ? 'Biographie & 6 Universités (Iran & France)'
              : 'Biography & 6 Universities (Iran & France)',
          badge: '6 Univ',
        },
        {
          href: `/${locale}/about?tab=global`,
          label: isFa
            ? 'حضور در هستی (موزه مسکو، یونسکو، بنیاد توس)'
            : isFr
              ? 'Présence Mondiale (Musée de Moscou, UNESCO)'
              : 'Global Presence (Moscow Museum, UNESCO, Toos)',
        },
        {
          href: `/${locale}/about?tab=interviews`,
          label: isFa
            ? 'مصاحبه با استاد (آرشیو ۳۴+ گفتگوی رسانه‌ای)'
            : isFr
              ? 'Entretiens Médias (34+ Interviews)'
              : 'Media Interviews (34+ Conversations)',
          badge: '34+',
        },
        {
          href: `/${locale}/about?tab=references`,
          label: isFa
            ? 'منابع و اسناد حقوق بشری (LDDHI / سازمان ملل)'
            : isFr
              ? 'Références & Déclarations Droits Humains (LDDHI)'
              : 'Human Rights References & UN Letters (LDDHI)',
          badge: '27+',
        },
        {
          href: `/${locale}/about?tab=documentary`,
          label: isFa
            ? 'فیلم مستند زندگی‌نامه (۴ قسمت)'
            : isFr
              ? 'Documentaire Biographique (4 parties)'
              : 'Biographical Documentary (4 Parts)',
          badge: '4 Ep',
        },
        {
          href: `/${locale}/about?tab=conferences`,
          label: isFa
            ? 'کارنامه کنفرانس‌ها و همایش‌های علمی'
            : isFr
              ? 'Conférences & Colloques (Archives)'
              : 'Academic Conferences & Symposia',
        },
      ],
    },
    {
      href: `/${locale}/contact`,
      label: isFa ? 'تماس با استاد' : isFr ? 'Contact' : 'Contact',
      accent: '#059669',
      icon: Mail,
    },
  ];

  return (
    <header className="sticky top-0 z-40 backdrop-blur-md bg-[#FBFBF9]/95 dark:bg-[#121316]/95 border-b border-stone-200 dark:border-stone-800 transition-colors shadow-sm">
      {/* TIER 1: Brand Identity + Utility Controls */}
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="flex flex-wrap items-center justify-between py-3.5 sm:py-4 gap-4">
          <Link
            href={`/${locale}`}
            className="flex items-center gap-3.5 group select-none shrink-0"
            aria-label={
              isFa
                ? 'صفحه اصلی دکتر حسن مکارمی'
                : isFr
                  ? 'Accueil — Dr Hassan Makaremi'
                  : 'Dr Hassan Makaremi — Home'
            }
          >
            <div className="w-11 h-11 rounded-2xl bg-gradient-to-br from-teal-800 to-stone-900 text-amber-300 flex items-center justify-center text-lg font-bold shadow-sm border border-amber-500/30 shrink-0">
              ✦
            </div>
            <div className="flex flex-col space-y-1">
              <span className="text-xl sm:text-2xl font-black tracking-tight text-stone-900 dark:text-stone-100 group-hover:text-teal-700 dark:group-hover:text-teal-400 transition-colors leading-none">
                {isFa ? 'دکتر حسن مکارمی' : isFr ? 'Dr Hassan Makaremi' : 'Dr Hassan Makaremi'}
              </span>
              <span className="text-[11px] sm:text-xs text-stone-500 dark:text-stone-400 font-medium">
                {isFa
                  ? 'هنرمند خوشنویس • روانکاو بالینی لکانی • پژوهشگر سوربن پاریس'
                  : isFr
                    ? 'Artiste Calligraphe • Psychanalyste Lacanien • Chercheur à la Sorbonne'
                    : 'Calligrapher • Clinical Lacanian Psychoanalyst • Sorbonne Researcher'}
              </span>
            </div>
          </Link>

          <div className="flex items-center flex-wrap gap-2 sm:gap-2.5 shrink-0">
            <button
              type="button"
              onClick={() => setSearchOpen(true)}
              aria-label={isFa ? 'جستجو در سایت' : isFr ? 'Rechercher sur le site' : 'Search the archive'}
              className="px-3 py-1.5 rounded-xl text-stone-700 dark:text-stone-200 hover:bg-stone-200/70 dark:hover:bg-stone-800 transition-colors border border-stone-300/80 dark:border-stone-700 flex items-center gap-1.5 text-xs font-bold cursor-pointer"
              title={isFa ? 'جستجو (Cmd+K)' : isFr ? 'Recherche (Cmd+K)' : 'Search (Cmd+K)'}
            >
              <Search size={15} />
              <span className="hidden sm:inline">{isFa ? 'جستجو' : isFr ? 'Recherche' : 'Search'}</span>
            </button>

            {process.env.NEXT_PUBLIC_HIDE_STUDIO_NAV !== 'true' && (
              <Link
                href={`/${locale}/dashboard`}
                aria-label={
                  isFa
                    ? 'پیشخوان و میز کار استاد'
                    : isFr
                      ? 'Tableau de bord auteur'
                      : 'Author Dashboard'
                }
                className="px-3 py-1.5 rounded-xl text-white bg-amber-600 hover:bg-amber-700 transition-colors border border-amber-700 flex items-center gap-1.5 text-xs font-extrabold shadow-sm"
                title={
                  isFa
                    ? 'پیشخوان و میز کار یک‌پارچه استاد مکارمی'
                    : isFr
                      ? 'Tableau de bord du Dr Makaremi'
                      : 'Dr Makaremi’s Unified Author Dashboard'
                }
              >
                <Sparkles size={14} />
                <span>{isFa ? 'پیشخوان استاد' : isFr ? 'Tableau de bord' : 'Author Dashboard'}</span>
              </Link>
            )}

            <Link
              href={`/${locale}/assistant`}
              aria-label={isFa ? 'دستیار پژوهشگر' : isFr ? 'Assistant de recherche' : 'Research Assistant'}
              className="px-3 py-1.5 rounded-xl text-amber-800 dark:text-amber-300 bg-amber-500/10 hover:bg-amber-500/20 transition-colors border border-amber-500/30 flex items-center gap-1.5 text-xs font-bold"
              title={isFa ? 'دستیار هوشمند پژوهشگر' : isFr ? 'Assistant de recherche IA' : 'AI Research Assistant'}
            >
              <Sparkles size={14} />
              <span className="hidden md:inline">{isFa ? 'دستیار هوشمند' : isFr ? 'Assistant IA' : 'AI Assistant'}</span>
            </Link>

            <button
              type="button"
              onClick={openDrawer}
              aria-label={isFa ? 'سبد تملک آثار' : isFr ? 'Panier d’acquisition' : 'Acquisition cart'}
              className="relative px-2.5 py-1.5 rounded-xl text-stone-700 dark:text-stone-200 hover:bg-stone-200/70 dark:hover:bg-stone-800 transition-colors border border-stone-300/80 dark:border-stone-700 flex items-center gap-1.5 text-xs font-bold cursor-pointer"
              title={isFa ? 'سبد تملک آثار و کتاب‌ها' : isFr ? 'Panier d’acquisition' : 'Acquisition cart'}
            >
              <ShoppingBag size={15} className="text-amber-700 dark:text-amber-400" />
              {itemCount > 0 && (
                <span className="px-1.5 py-0.5 rounded-full bg-amber-600 text-white text-[10px] font-black font-mono leading-none tabular-nums">
                  {itemCount}
                </span>
              )}
            </button>

            <button
              type="button"
              onClick={() => setMirrorOpen(true)}
              aria-label={
                isFa
                  ? 'مسیرهای ضدسانسور و آینه‌ها'
                  : isFr
                    ? 'Miroirs et accès anti-censure'
                    : 'Anti-censorship mirrors and access'
              }
              className="p-2 rounded-xl text-sky-700 dark:text-sky-400 hover:bg-sky-500/10 transition-colors border border-sky-500/30 cursor-pointer"
              title={
                isFa
                  ? 'مسیرهای ضدسانسور و آینه‌های ابری'
                  : isFr
                    ? 'Miroirs et accès anti-censure'
                    : 'Anti-censorship mirrors'
              }
            >
              <Radio size={16} />
            </button>

            <LanguageSwitcher currentLocale={locale} />
            <ThemeToggle locale={locale} />

            <button
              type="button"
              onClick={() => setMobileMenuOpen(!mobileMenuOpen)}
              className="lg:hidden p-2 rounded-xl text-stone-700 dark:text-stone-200 hover:bg-stone-200/70 dark:hover:bg-stone-800 transition-colors border border-stone-300 dark:border-stone-700 cursor-pointer"
              aria-label={isFa ? 'منوی موبایل' : isFr ? 'Menu mobile' : 'Mobile menu'}
            >
              {mobileMenuOpen ? <X size={20} /> : <Menu size={20} />}
            </button>
          </div>
        </div>
      </div>

      {/* TIER 2: Cultural Mega-Navigation Bar (12 Clean Separated Items) */}
      <div className="hidden lg:block border-t border-stone-200/80 dark:border-stone-800/80 bg-[#F4F2EC]/90 dark:bg-[#16181E]/95">
        <div className="max-w-7xl mx-auto px-3 sm:px-4 lg:px-6">
          <nav
            ref={navBarRef}
            className="flex items-center justify-between gap-0.5 xl:gap-1 py-2"
            aria-label={isFa ? 'ناوبری اصلی' : isFr ? 'Navigation principale' : 'Primary navigation'}
          >
            {navGroups.map((group, groupIdx) => {
              const isHome = group.href === `/${locale}`;
              const isActive = isHome
                ? pathname === group.href
                : pathname.startsWith(group.href.split('?')[0]);
              const IconComp = group.icon;
              const hasSubItems = Boolean(group.subItems && group.subItems.length > 0);
              const isDropdownOpen = hasSubItems && openDesktopGroup === group.href;
              const isNearEndEdge = groupIdx >= navGroups.length - 4;
              const dropdownAlignClass = isNearEndEdge
                ? isFa
                  ? 'left-0'
                  : 'right-0'
                : isFa
                  ? 'right-0'
                  : 'left-0';

              return (
                <div
                  key={group.href}
                  className="relative"
                  onMouseEnter={() => {
                    if (hasSubItems && suppressHoverGroupRef.current !== group.href) {
                      setOpenDesktopGroup(group.href);
                    }
                  }}
                  onMouseLeave={() => {
                    if (suppressHoverGroupRef.current === group.href) {
                      suppressHoverGroupRef.current = null;
                    }
                    setOpenDesktopGroup((prev) => (prev === group.href ? null : prev));
                  }}
                >
                  <Link
                    href={group.href}
                    aria-haspopup={hasSubItems ? 'true' : undefined}
                    aria-expanded={hasSubItems ? isDropdownOpen : undefined}
                    onClick={() => closeAllMenus(group.href)}
                    className={`inline-flex items-center gap-1 px-2 xl:px-2.5 py-1.5 rounded-xl text-[11px] xl:text-xs font-bold whitespace-nowrap transition-all duration-200 ${isActive
                      ? 'bg-white dark:bg-stone-800 text-teal-900 dark:text-teal-300 shadow-sm border border-stone-200/80 dark:border-stone-700'
                      : 'text-stone-700 dark:text-stone-300 hover:text-stone-950 dark:hover:text-white hover:bg-white/70 dark:hover:bg-stone-800/60'
                      }`}
                    style={{
                      borderBottom: isActive ? `2px solid ${group.accent}` : undefined,
                    }}
                  >
                    {IconComp && <IconComp size={13} className="opacity-75 shrink-0 hidden xl:inline-block" />}
                    <span>{group.label}</span>
                    {hasSubItems && (
                      <ChevronDown
                        size={11}
                        className={`opacity-60 transition-transform duration-200 ${isDropdownOpen ? 'rotate-180' : ''}`}
                      />
                    )}
                  </Link>

                  {/* Controlled Dropdown Submenu (auto-flips near viewport edge so it never clips) */}
                  {hasSubItems && group.subItems && (
                    <div
                      className={`${isDropdownOpen
                        ? 'visible opacity-100 translate-y-0 pointer-events-auto'
                        : 'invisible opacity-0 translate-y-1 pointer-events-none'
                        } transition-all duration-150 absolute top-full ${dropdownAlignClass} pt-2 w-80 z-50`}
                    >
                      <div className="rounded-2xl bg-[#FBFBF9] dark:bg-[#18191D] border border-stone-200/90 dark:border-stone-700 shadow-2xl p-2.5 space-y-1">
                        <div
                          className="px-3 py-2 text-xs font-black border-b border-stone-200/70 dark:border-stone-800 flex items-center justify-between"
                          style={{ color: group.accent }}
                        >
                          <span>{group.label}</span>
                          <span className="text-[10px] opacity-75 font-normal">
                            {isFa ? 'بخش‌های زیرمجموعه' : isFr ? 'Sous-rubriques' : 'Sub-sections'}
                          </span>
                        </div>
                        {group.subItems.map((sub) => (
                          <Link
                            key={`${group.href}-${sub.href}`}
                            href={sub.href}
                            onClick={() => closeAllMenus(group.href)}
                            className="flex items-center justify-between gap-2 px-3 py-2.5 rounded-xl text-xs font-bold text-stone-700 dark:text-stone-300 hover:bg-stone-200/65 dark:hover:bg-stone-800 hover:text-stone-950 dark:hover:text-white transition-colors"
                          >
                            <span className="leading-relaxed">{sub.label}</span>
                            {sub.badge && (
                              <span className="shrink-0 px-2 py-0.5 rounded-md text-[10px] font-bold bg-amber-500/15 text-amber-800 dark:text-amber-300 border border-amber-500/30 tabular-nums">
                                {sub.badge}
                              </span>
                            )}
                          </Link>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              );
            })}
          </nav>
        </div>
      </div>

      {/* Mobile Drawer Menu with Expandable Submenus */}
      {mobileMenuOpen && (
        <div className="lg:hidden bg-[var(--surface-overlay)] border-b border-[var(--border-subtle)] px-4 pt-3 pb-6 space-y-2 max-h-[82vh] overflow-y-auto">
          {navGroups.map((group) => {
            const isExpanded = openMobileGroup === group.href;
            return (
              <div
                key={group.href}
                className="rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-card)] overflow-hidden"
              >
                <div className="flex items-center justify-between px-3.5 py-3">
                  <Link
                    href={group.href}
                    onClick={() => closeAllMenus()}
                    className="flex items-center gap-2.5 text-sm font-bold text-[var(--foreground)]"
                  >
                    <span
                      className="w-2.5 h-2.5 rounded-full shrink-0"
                      style={{ backgroundColor: group.accent }}
                    />
                    <span>{group.label}</span>
                  </Link>
                  {group.subItems && group.subItems.length > 0 && (
                    <button
                      type="button"
                      onClick={() => setOpenMobileGroup(isExpanded ? null : group.href)}
                      className="p-1.5 rounded-lg text-[var(--foreground-muted)] hover:bg-[var(--surface-sunken)] cursor-pointer"
                      aria-label={group.label}
                    >
                      <ChevronDown
                        size={16}
                        className={`transition-transform ${isExpanded ? 'rotate-180' : ''}`}
                      />
                    </button>
                  )}
                </div>

                {group.subItems && isExpanded && (
                  <div className="border-t border-[var(--border-subtle)] bg-[var(--surface-sunken)] px-3 py-2 space-y-1">
                    {group.subItems.map((sub) => (
                      <Link
                        key={`mobile-${group.href}-${sub.href}`}
                        href={sub.href}
                        onClick={() => closeAllMenus()}
                        className="flex items-center justify-between py-2 px-2.5 rounded-lg text-xs font-medium text-[var(--foreground-muted)] hover:text-[var(--foreground)] hover:bg-[var(--surface-card)] transition-colors"
                      >
                        <span>{sub.label}</span>
                        {sub.badge && (
                          <span className="px-1.5 py-0.5 rounded text-[10px] font-bold bg-amber-500/15 text-amber-700 dark:text-amber-300 tabular-nums">
                            {sub.badge}
                          </span>
                        )}
                      </Link>
                    ))}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}

      {/* Instant Live Search Modal */}
      <SearchModal
        isOpen={searchOpen}
        onClose={() => setSearchOpen(false)}
        locale={locale}
      />

      {/* Anti-Censorship Mirror Switcher Modal */}
      <MirrorSwitcher
        isOpen={mirrorOpen}
        onClose={() => setMirrorOpen(false)}
        locale={locale}
      />
    </header>
  );
}
