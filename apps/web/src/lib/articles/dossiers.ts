import type { Article, ContentPillar, Locale } from '@makaremi/shared';

export interface ThematicDossierDefinition {
  slug: string;
  pillar: ContentPillar;
  badgeFa: string;
  badgeFr: string;
  badgeEn: string;
  titleFa: string;
  titleFr: string;
  titleEn: string;
  descriptionFa: string;
  descriptionFr: string;
  descriptionEn: string;
  anchorSlugs: string[];
  matchTerms: string[];
}

export const CURATED_THEMATIC_DOSSIERS: ThematicDossierDefinition[] = [
  {
    slug: 'lacanian-clinical-foundations',
    pillar: 'psychoanalysis',
    badgeFa: 'پرونده ۱ • روان‌کاوی بالینی',
    badgeFr: 'Dossier 1 • Clinique lacanienne',
    badgeEn: 'Dossier 1 • Clinical Psychoanalysis',
    titleFa: 'درآمدی بر روان‌کاوی بالینی و لکانی (عملیات نام پدر، حالت مرزی، دگرشنیدن)',
    titleFr: 'Introduction à la psychanalyse clinique et lacanienne (Nom-du-Père, État limite, Écoute)',
    titleEn: 'Foundations of Clinical & Lacanian Psychoanalysis (Name-of-the-Father, Borderline States, Listening)',
    descriptionFa:
      'مسیر مطالعاتی گام‌به‌گام از جایگاه علمی روان‌کاوی در پژوهش‌های CNRS تا مفاهیم بنیادین «عملیات نام پدر»، «دگرشنیدن»، «حالت مرزی» و توپولوژی بالینی ژاک لکان.',
    descriptionFr:
      'Parcours progressif allant du statut épistémologique de la psychanalyse (CNRS) aux concepts clés d’opération du Nom-du-Père, d’écoute clinique et d’état limite.',
    descriptionEn:
      'Step-by-step reading path from the scientific epistemology of psychoanalysis (CNRS) to core clinical concepts: Operation of the Name-of-the-Father, Borderline States, and Listening Differently.',
    anchorSlugs: [
      'is-psychoanalysis-a-science',
      'etat-limite-concept-psychanalytique',
      'topologie-des-lieux-saints',
      'relation-cavalier-cheval',
    ],
    matchTerms: [
      'عملیات نام پدر',
      'نام پدر',
      'دگرشنیدن',
      'حالت مرزی',
      'روانکاوی بالینی',
      'روان‌کاوی بالینی',
      'ژاک لکان',
      'لاکان',
      'سایکوز',
      'ناخودآگاه',
      'گره بورومه‌ای',
      'état limite',
      'nom-du-père',
      'psychanalyse',
      'lacan',
    ],
  },
  {
    slug: 'hafez-rendi-tolerance',
    pillar: 'art_calligraphy',
    badgeFa: 'پرونده ۲ • حافظ‌پژوهی',
    badgeFr: 'Dossier 2 • Études sur Hafez',
    badgeEn: 'Dossier 2 • Hafez Studies',
    titleFa: 'حافظ‌پژوهی و رمزگشایی رندی و مدارا',
    titleFr: 'Études sur Hafez : décryptage du Rendî, de l’amour et de la tolérance',
    titleEn: 'Hafez Studies: Decoding Rendi, Poetic Ethics & Tolerance',
    descriptionFa:
      'بازخوانی روان‌کاوانه و ساختارگرایانهٔ دیوان حافظ، مفهوم «رندی»، اخلاق مدارا و پیوند صدای سخن عشق با ناخودآگاه فرهنگی ایرانیان.',
    descriptionFr:
      'Relecture psychanalytique et structurale du Divân de Hafez, de l’éthique du Rendî et de la culture de la tolérance.',
    descriptionEn:
      'Psychoanalytic and structural reading of Hafez, the concept of Rendi, and the ethics of cultural tolerance.',
    anchorSlugs: [],
    matchTerms: [
      'حافظ',
      'رندی',
      'رند',
      'صدای سخن عشق',
      'لسان الغیب',
      'لسان‌الغیب',
      'غزل حافظ',
      'مدارا',
      'تساهل',
      'hafez',
      'hafiz',
    ],
  },
  {
    slug: 'cultural-iran-democratic-transition',
    pillar: 'cultural_strategy',
    badgeFa: 'پرونده ۳ • راهبرد و فرهنگ',
    badgeFr: 'Dossier 3 • Stratégie culturelle',
    badgeEn: 'Dossier 3 • Cultural Strategy',
    titleFa: 'سرزمین فرهنگی ایران و راهبرد گذار دموکراتیک',
    titleFr: 'Terre culturelle d’Iran et stratégie de transition démocratique',
    titleEn: 'The Cultural Realm of Iran & Democratic Transition Strategy',
    descriptionFa:
      'جستارهای راهبردی دربارهٔ همبستگی تمدنی «سرزمین فرهنگی ایران»، کثرت رنگین‌کمانی، سکولاریسم، مطلوبِ ممکن و الزامات گذار خشونت‌پرهیز به دموکراسی.',
    descriptionFr:
      'Essais stratégiques sur la Terre culturelle d’Iran, le pluralisme arc-en-ciel, la laïcité et la transition démocratique.',
    descriptionEn:
      'Strategic essays on the Cultural Realm of Iran, pluralistic identity, secularism, and peaceful democratic transition.',
    anchorSlugs: ['cultural-land-of-iran-strategy'],
    matchTerms: [
      'سرزمین فرهنگی ایران',
      'سرزمین فرهنگی',
      'گذار دموکراتیک',
      'گذار به دموکراسی',
      'سکولاریسم',
      'مطلوب ممکن',
      'رنگین کمان',
      'رنگین‌کمان',
      'راهبرد',
      'استراتژیک',
      'شاهنامه',
      'terre culturelle',
      'transition démocratique',
    ],
  },
  {
    slug: 'calligraphy-torus-modern-art',
    pillar: 'art_calligraphy',
    badgeFa: 'پرونده ۴ • خوشنویسی و هنر مدرن',
    badgeFr: 'Dossier 4 • Calligraphie & Tore',
    badgeEn: 'Dossier 4 • Calligraphy & Torus',
    titleFa: 'زیبایی‌شناسی خوشنویسی، چنبره (Torus) و خط‌نقاشی مدرن',
    titleFr: 'Esthétique de la calligraphie, topologie du Tore et peinture moderne',
    titleEn: 'Aesthetics of Calligraphy, Torus Topology & Modern Calligraffiti',
    descriptionFa:
      'پیوند میان هندسهٔ نستعلیق، فضای تهی، توپولوژی «چنبره» لکان و تجربهٔ زیست‌مند خط‌نقاشی معاصر در نمایشگاه‌های پاریس، پومپادور و مسکو.',
    descriptionFr:
      'Croisement entre le trait calligraphique persan, l’espace du vide, la topologie lacanienne du Tore et la peinture contemporaine.',
    descriptionEn:
      'Intersections of Persian calligraphic geometry, negative space, Lacanian Torus topology, and contemporary painting.',
    anchorSlugs: [],
    matchTerms: [
      'خوشنویسی',
      'خط نقاشی',
      'خط‌نقاشی',
      'چنبره',
      'تورس',
      'نستعلیق',
      'نمایشگاه',
      'پومپادور',
      'موزه خوشنویسی',
      'بوم',
      'مرکب',
      'calligraphie',
      'torus',
      'tore',
      'pompadour',
    ],
  },
  {
    slug: 'dadkhahi-political-mourning-human-rights',
    pillar: 'human_rights_dadkhahi',
    badgeFa: 'پرونده ۵ • دادخواهی و حقوق بشر',
    badgeFr: 'Dossier 5 • Droits humains & Deuil',
    badgeEn: 'Dossier 5 • Human Rights & Dadkhahi',
    titleFa: 'دادخواهی، سوگ سیاسی و حقوق بشر',
    titleFr: 'Justice transitionnelle (Dadkhahi), deuil politique et droits humains',
    titleEn: 'Transitional Justice (Dadkhahi), Political Mourning & Human Rights',
    descriptionFa:
      'تحلیل روان‌اجتماعی و حقوقی دادخواهی، سوگ ناتمام، لغو مجازات اعدام، خاوران، ایران‌تریبونال و گزارش‌های فدراسیون بین‌المللی جامعه‌های حقوق بشر.',
    descriptionFr:
      'Analyses cliniques et juridiques sur le deuil politique, l’abolition de la peine de mort, Khavaran et la justice transitionnelle (LDDHI / FIDH).',
    descriptionEn:
      'Psychosocial and legal essays on Dadkhahi, unfinished political mourning, abolition of the death penalty, and human rights.',
    anchorSlugs: [],
    matchTerms: [
      'دادخواهی',
      'حقوق بشر',
      'خاوران',
      'سوگ سیاسی',
      'مجازات اعدام',
      'لغو اعدام',
      'عدالت انتقالی',
      'ایران تریبونال',
      'ایران‌تریبونال',
      'کشتار ۶۷',
      'زندانی سیاسی',
      'droits de l’homme',
      'droits humains',
      'khavaran',
      'lddhi',
      'fidh',
    ],
  },
];

export function getDossierLocalizedFields(
  dossier: ThematicDossierDefinition,
  locale: Locale
): { badge: string; title: string; description: string } {
  if (locale === 'fr') {
    return {
      badge: dossier.badgeFr,
      title: dossier.titleFr,
      description: dossier.descriptionFr,
    };
  }
  if (locale === 'en') {
    return {
      badge: dossier.badgeEn,
      title: dossier.titleEn,
      description: dossier.descriptionEn,
    };
  }
  return {
    badge: dossier.badgeFa,
    title: dossier.titleFa,
    description: dossier.descriptionFa,
  };
}

/**
 * Resolves which curated thematic dossiers an article belongs to:
 * combines explicit `article.dossiers` selected in Studio with deterministic semantic matching.
 */
export function resolveArticleDossierSlugs(article: Article): string[] {
  const matched = new Set<string>(article.dossiers || []);

  const textBag = [
    article.slug,
    ...(article.categories || []),
    ...(article.tags || []),
    ...(article.translations || []).map(
      (t) => `${t.title || ''} ${t.subtitle || ''} ${t.executive_summary || ''}`
    ),
  ]
    .join(' ')
    .toLowerCase();

  for (const dossier of CURATED_THEMATIC_DOSSIERS) {
    if (dossier.anchorSlugs.includes(article.slug)) {
      matched.add(dossier.slug);
      continue;
    }
    for (const term of dossier.matchTerms) {
      if (textBag.includes(term.toLowerCase())) {
        matched.add(dossier.slug);
        break;
      }
    }
  }

  return Array.from(matched);
}

/**
 * Orders articles inside a selected Thematic Dossier from foundational anchor works to newest essays.
 */
export function sortArticlesForDossier(articles: Article[], dossierSlug: string): Article[] {
  const def = CURATED_THEMATIC_DOSSIERS.find((d) => d.slug === dossierSlug);
  if (!def) return articles;

  return [...articles].sort((a, b) => {
    const idxA = def.anchorSlugs.indexOf(a.slug);
    const idxB = def.anchorSlugs.indexOf(b.slug);
    if (idxA !== -1 || idxB !== -1) {
      if (idxA === -1) return 1;
      if (idxB === -1) return -1;
      return idxA - idxB;
    }
    const explicitA = (a.dossiers || []).includes(dossierSlug) ? 0 : 1;
    const explicitB = (b.dossiers || []).includes(dossierSlug) ? 0 : 1;
    if (explicitA !== explicitB) return explicitA - explicitB;

    const dateA = a.published_at || a.created_at || '';
    const dateB = b.published_at || b.created_at || '';
    return dateB.localeCompare(dateA);
  });
}
