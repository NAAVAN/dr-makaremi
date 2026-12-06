import type { Book, BookTranslation } from '@makaremi/shared';

export interface CuratorialBookTranslationPatch {
  title?: string;
  subtitle?: string | null;
  publisher_name?: string;
  publication_city?: string | null;
  synopsis?: string;
  table_of_contents_markdown?: string | null;
  sample_chapter_markdown?: string | null;
}

export interface CuratorialBookOverlay {
  isbn_13?: string | null;
  publication_year?: number;
  page_count?: number;
  pillar?: Book['pillar'];
  genre_key?: string;
  editorial_role?: Book['editorial_role'];
  original_author_name?: string | null;
  editorial_role_label?: { fa: string; fr: string; en: string } | null;
  translations?: {
    fa?: CuratorialBookTranslationPatch;
    fr?: CuratorialBookTranslationPatch;
    en?: CuratorialBookTranslationPatch;
  };
}

/**
 * Strips dead legacy makaremi.com/wp-content/uploads URLs, malformed WP download
 * prefixes, and glued external links from migrated book sample markdown without
 * ever mutating immutable vault JSON files.
 */
export function sanitizeBookSampleMarkdown(raw?: string | null): string | null | undefined {
  if (!raw) return raw;
  let cleaned = raw
    // Remove markdown links whose target is a dead legacy makaremi.com/wp-content/uploads file
    .replace(/\[[^\]]*\]\(https?:\/\/(?:www\.)?makaremi\.com\/wp-content\/uploads\/[^)]+\)/gi, '')
    // Remove bare legacy wp-content image/pdf URLs
    .replace(/https?:\/\/(?:www\.)?makaremi\.com\/wp-content\/uploads\/\S+/gi, '')
    // Remove leftover WP download lead-ins
    .replace(/^\s*(?:##\s*)?(?:down\s*load|download|télécharger|تله‌شارژ|دریافت)\s+(?:le\s+|the\s+|فایل\s+)?(?:pdf|پی‌دی‌اف|پی\s*دی\s*اف|unesco\s*fr|the\s+book)\s*:?\s*$/gim, '')
    .replace(/^\s*(?:##\s*)?برای خرید کتاب\s*$/gim, '')
    // Fix broken glued URLs & legacy WP Facebook hashtag anchors
    .replace(/\[#([^\]]+)\]\(https?:\/\/www\.facebook\.com\/hashtag\/[^)]+\)/gi, '$1')
    .replace(/http:\/\/www\.hands\.media\/books\/\?book=iranian-cultural-landhttps:\/\/books\.google\.fr\/\S+/gi, '')
    // Clean empty markdown headings left behind
    .replace(/^##\s*$/gm, '')
    // Collapse excess blank lines
    .replace(/\n{3,}/g, '\n\n')
    .trim();

  // Fix known broken Persian markdown link in listening-differently-to-past
  cleaned = cleaned.replace(
    /\[حسن مکارمی در باره کتاب خود دگر شنیدن گذشته ها می گوی\]\(([^)]+)\)د/g,
    '[حسن مکارمی درباره کتاب خود «دگرشنیدن گذشته‌ها» می‌گوید]($1)'
  );
  // Fix merged title typo in television-lacan
  cleaned = cleaned.replace(/تلویزیونژاک لاکان/g, 'تلویزیون — ژاک لاکان');

  return cleaned;
}

/**
 * Verified curatorial metadata, clean trilingual synopses, authentic page counts,
 * normalized ISBN-13 values, and extracted real Tables of Contents for all 23 Vault books.
 * Applied cleanly at read-time in `buildBooksCollection()` so `packages/shared/src/data/vault/books.json`
 * remains 100% immutable (`VAULT_DIFF_LINES=0`).
 */
export const CURATORIAL_BOOK_OVERLAYS: Record<string, CuratorialBookOverlay> = {
  'pathology-of-fragmentation-death-drive': {
    isbn_13: '978-600-300-137-4',
    page_count: 260,
    editorial_role: 'translator',
    original_author_name: 'Houchang Guilyardi',
    editorial_role_label: {
      fa: 'نویسنده: دکتر هوشنگ گیلیاردی • ترجمهٔ نخستین: دکتر حسن مکارمی (انجمن روان‌پژوهان فرانسه)',
      fr: 'Auteur : Dr Houchang Guilyardi • Traduction persane : Dr Hassan Makaremi (Ravanpajouhan)',
      en: 'Author: Dr. Houchang Guilyardi • Persian Translation: Dr. Hassan Makaremi (Ravanpajouhan)',
    },
    translations: {
      fa: {
        publisher_name: 'انتشارات پردیس دانش',
        publication_city: 'تهران',
        synopsis:
          'نسخهٔ دوزبانهٔ فارسی-فرانسوی اثر بالینی دکتر هوشنگ گیلیاردی (روان‌پزشک و روان‌کاو بیمارستان پیتیه-سالپتریر پاریس) دربارهٔ سه پروندهٔ بالینی آسیب‌شناسی ازهم‌گسستگی و کارکرد رانهٔ مرگ در پیوند میان روان و تن؛ با ترجمهٔ نخستین دکتر حسن مکارمی و ویرایش گروهی انجمن روان‌پژوهان فرانسه و واژه‌نامهٔ تخصصی فارسی-فرانسوی.',
      },
      fr: {
        title: 'Clinique du Fracas et Pulsion de Mort',
        subtitle: 'Lésions, Sutures et Jouissances (Édition bilingue français/persan)',
        publisher_name: 'Éditions Pardis Danesh',
        publication_city: 'Téhéran',
        synopsis:
          'Édition bilingue persan-français de l’étude clinique de trois cas rédigée par le Dr Houchang Guilyardi (hôpital de la Pitié-Salpêtrière, Paris) autour du fracas psychique et de la pulsion de mort ; traduite en persan par le Dr Hassan Makaremi avec le groupe de travail de l’Association Ravanpajouhan de France, accompagnée d’un lexique psychanalytique bilingue.',
      },
      en: {
        title: 'Pathology of Fragmentation and Death Drive (Clinique du Fracas)',
        subtitle: 'Wounds, Sutures, and Jouissance — Bilingual Persian/French Edition',
        publisher_name: 'Pardis Danesh Publishing',
        publication_city: 'Tehran',
        synopsis:
          'Bilingual Persian–French clinical case study by Dr. Houchang Guilyardi (Pitié-Salpêtrière Hospital, Paris) examining three hospital cases marked by psychic fragmentation and the death drive; translated into Persian by Dr. Hassan Makaremi with the Association of Psycho-Researchers in France, including a Persian–French psychoanalytic glossary.',
      },
    },
  },

  'listening-differently-in-psychoanalysis': {
    isbn_13: '978-600-300-125-1',
    page_count: 140,
    translations: {
      fa: {
        title: 'دگرشنیدن در روان‌کاوی',
        subtitle: 'چند نمونه از به‌کارگیری شناخت روان‌کاوی بالینی (مجموعه مقالات)',
        publisher_name: 'انتشارات پردیس دانش',
        publication_city: 'تهران',
        synopsis:
          'مجموعه مقالات پژوهشی و بالینی دکتر حسن مکارمی در سه بخش و ده فصل (۱۴۰ صفحه، با پیش‌درآمد مرکز خدمات روان‌شناسی سیاووشان) پیرامون پیوند روان‌کاوی با فرهنگ، خشونت گفتار، نفس مهاجرت، جایگاه دیگری، منطق در بالین، همراهی بیماران نزدیک به مرگ، نماد در قالی ایران و واکاوی روحیات جمعی ایرانیان.',
        table_of_contents_markdown: `**بخش یکم: در روان‌پژوهی**
1. روان‌کاوی و فرهنگ
2. خشونت و ساختار روان ما: بررسی خشونت گفتار
3. نفس مهاجرت و ساختار روان
4. دیگری و روان ما

**بخش دوم: در روان‌کاوی کاربردی**
5. عشق و روان‌کاوی بالینی
6. منطق و روان‌کاوی بالینی
7. همراهی بیماران نزدیک به مرگ
8. نماد در قالی ایران
9. روان‌کاوی بالینی و دگرگونه شنیدن
10. نام پدری، نام خانوادگی / ارزش چیست و ارزش‌ها کدام‌اند؟

**بخش سوم: روان‌کاوی کاربردی در عرصهٔ اجتماع**
11. ما ایرانیان از نگاهی دیگر`,
      },
      fr: {
        subtitle: 'Exemples d’application de la psychanalyse clinique (Recueil d’articles)',
        publisher_name: 'Éditions Pardis Danesh',
        publication_city: 'Téhéran',
        synopsis:
          'Recueil d’articles cliniques et interdisciplinaires du Dr Hassan Makaremi (140 pages, trois parties et dix chapitres, préface du Centre Siavoshan) explorant la psychanalyse et la culture, la violence verbale, l’exil migratoire, l’altérité, l’accompagnement en fin de vie, les symboles du tapis persan et la psychologie collective iranienne.',
      },
      en: {
        subtitle: 'Applications of Clinical Psychoanalysis (Collected Essays)',
        publisher_name: 'Pardis Danesh Publishing',
        publication_city: 'Tehran',
        synopsis:
          'Collected clinical and interdisciplinary essays by Dr. Hassan Makaremi (140 pages, three parts and ten chapters, preface by Siavoshan Centre) exploring psychoanalysis and culture, verbal violence, migration, otherness, end-of-life accompaniment, symbolism in Persian carpets, and Iranian collective psychology.',
      },
    },
  },

  'ce-jardin-tu-es-en-lair': {
    isbn_13: '978-2-343-06370-6',
    page_count: 112,
    editorial_role: 'co_author',
    original_author_name: 'Hassan Makaremi & Reza Afchar Nadéri',
    editorial_role_label: {
      fa: 'اثر مشترک دکتر حسن مکارمی و رضا افشار نادری (پاره‌واره‌ها و خط‌نقاشی‌ها — دوزبانهٔ فرانسه/فارسی)',
      fr: 'Ouvrage cosigné par Hassan Makaremi & Reza Afchar Nadéri (Bilingue français/persan)',
      en: 'Co-authored by Hassan Makaremi & Reza Afchar Nadéri (Bilingual French/Persian)',
    },
    translations: {
      fr: {
        title: 'Ce jardin, tu en es l’air',
        subtitle: 'Brins éparpillés — Bilingue français/persan (Collection Poètes des cinq continents)',
        publisher_name: 'Éditions L’Harmattan',
        publication_city: 'Paris',
        synopsis:
          'Ces « brins éparpillés » sont des fragments de pensées élevées et combinées dont ils forment les émissaires : des mots qui, ensemble et côte à côte, recherchent un lieu nouveau afin d’apporter un lustre inédit à notre présence sur la scène de l’être. Recueil poétique et calligraphique bilingue français/persan de Hassan Makaremi et Reza Afchar Nadéri.',
      },
      fa: {
        title: 'این باغ را هوا تویی',
        subtitle: 'پاره‌واره‌ها: حسن مکارمی و رضا افشار نادری • خط‌نوشته‌ها: حسن مکارمی (دوزبانهٔ فرانسه/فارسی)',
        publisher_name: 'انتشارات لارماتان (Éditions L’Harmattan)',
        publication_city: 'پاریس',
        synopsis:
          'دفتر شعر و خط‌نقاشی دوزبانهٔ فارسی-فرانسوی اثر مشترک دکتر حسن مکارمی و رضا افشار نادری در مجموعهٔ «شاعران پنج قاره» انتشارات لارماتان پاریس؛ «پاره‌واره‌ها»یی در پیوند واژه، خوشنویسی نستعلیق، رنگ و نماد برای گشودن افقی تازه در حضور انسان بر صحنهٔ هستی.',
      },
      en: {
        title: 'This Garden, You Are Its Air (Ce jardin, tu en es l’air)',
        subtitle: 'Scattered Strands — Bilingual French/Persian Poetry & Calligraphy',
        publisher_name: 'Éditions L’Harmattan',
        publication_city: 'Paris',
        synopsis:
          'A bilingual French–Persian poetry and calligraphy collection by Hassan Makaremi and Reza Afchar Nadéri (L’Harmattan, Poètes des cinq continents): “scattered strands” of elevated poetic fragments joined with Nasta’liq brushwork and pigment to open new symbolic horizons of human presence.',
      },
    },
  },

  'listening-differently-to-hafez': {
    isbn_13: '978-600-300-138-1',
    page_count: 216,
    translations: {
      fa: {
        title: 'چند گفتار در دیگر شنیدن حافظ',
        subtitle: 'نگرشی دیگر بر راز حافظ (چاپ ایران — با همکاری مرکز خدمات روان‌شناسی سیاووشان)',
        publisher_name: 'انتشارات پردیس دانش',
        publication_city: 'تهران',
        synopsis:
          'نخستین چاپ ایران از مجموعه مقالات حافظ‌پژوهی روان‌کاوانهٔ دکتر حسن مکارمی به همت انتشارات پردیس دانش و مرکز خدمات روان‌شناسی سیاووشان؛ واکاوی پیوند زبان‌شناسی، روان‌کاوی لکانی و یافته‌های هانری کربن در کشف راز حضور جاودانهٔ حافظ در حافظهٔ جمعی ایرانیان، در چهار بخش: روش‌شناسی، بینش حافظ، عشق و دو جهان، و مفهوم دل.',
      },
      fr: {
        title: 'Quelques propos sur écouter autrement Hâfez',
        subtitle: 'Un autre regard sur le secret de Hâfez — Édition iranienne (Téhéran)',
        publisher_name: 'Éditions Pardis Danesh',
        publication_city: 'Téhéran',
        synopsis:
          'Édition iranienne des essais psychanalytiques et littéraires du Dr Hassan Makaremi consacrés à Hâfez de Chiraz (publiée à Téhéran par Pardis Danesh avec le Centre Siavoshan) : méthodologie interdisciplinaire, vision hafézienne, dialectique de l’amour et des deux mondes, et fonction du « Del » (Cœur) dans la mémoire collective iranienne.',
      },
      en: {
        title: 'Several Discourses on Listening Differently to Hafez',
        subtitle: 'The Secret of Hafez — Iranian Edition (Tehran)',
        publisher_name: 'Pardis Danesh Publishing',
        publication_city: 'Tehran',
        synopsis:
          'Iranian edition of Dr. Hassan Makaremi’s psychoanalytic and literary studies on Hafez of Shiraz (published in Tehran by Pardis Danesh in collaboration with the Siavoshan Centre), exploring linguistics, Lacanian psychoanalysis, Henry Corbin’s insights, Hafezian vision, love and the two worlds, and the concept of the Heart.',
      },
    },
  },

  'cultural-land-of-iran': {
    isbn_13: '978-1-78083-468-9',
    page_count: 224,
    translations: {
      fa: {
        title: 'نگاهی دیگر به سرزمین فرهنگی ایران',
        subtitle: 'همبستگی ملی، تنوع فرهنگی و آیندهٔ صلح‌آمیز منطقه',
        publisher_name: 'انتشارات اچ‌انداس مدیا (H&S Media)',
        publication_city: 'لندن',
        synopsis:
          'تبیین راهبردی مفهوم «سرزمین فرهنگی ایران» به‌مثابه گسترهٔ زندهٔ زبان‌ها، گویش‌ها، باورها، اسطوره‌ها، هنرها، آیین‌ها و اقلیم مشترک ایرانیان؛ پیشنهادی برای قرار دادن سرمایهٔ فرهنگی چند‌هزارساله در کنار عدالت اجتماعی و اعلامیهٔ جهانی حقوق بشر به‌عنوان محور پایدار همبستگی ملی و همزیستی مسالمت‌آمیز.',
      },
      fr: {
        title: 'Un autre regard sur la Terre culturelle de l’Iran',
        subtitle: 'Cohésion culturelle, pluralisme et horizon stratégique',
        publisher_name: 'H&S Media Ltd',
        publication_city: 'Londres',
        synopsis:
          'Essai stratégique du Dr Hassan Makaremi définissant la « Terre culturelle de l’Iran » dans toute sa richesse géographique, linguistique, spirituelle et artistique, et proposant la culture, la justice sociale et les Droits de l’Homme comme socle durable de cohésion nationale et de paix régionale.',
      },
      en: {
        title: 'Iranian Cultural Land (Another Perspective on the Cultural Land of Iran)',
        subtitle: 'Cultural Cohesion, Pluralism, and Strategic Horizon',
        publisher_name: 'H&S Media Ltd',
        publication_city: 'London',
        synopsis:
          'Strategic essay by Dr. Hassan Makaremi articulating the “Iranian Cultural Land” across its living languages, beliefs, heritage, and natural geography, proposing cultural continuity alongside social justice and the Universal Declaration of Human Rights as the enduring foundation of national cohesion.',
      },
    },
  },

  'document-de-reference-numero-3': {
    isbn_13: null,
    page_count: 148,
    translations: {
      fr: {
        title: 'Document de référence n°3',
        subtitle: 'Élaboration du projet d’établissement : méthode et résultat (Avril 2014 – Mars 2015)',
        publisher_name: 'IFCE — Institut français du cheval et de l’équitation',
        publication_city: 'Saumur / Paris',
        synopsis:
          'Troisième document de référence consacré à l’élaboration méthodologique du projet d’établissement de l’IFCE (Avril 2014 – Mars 2015) : déclinaison du Contrat d’Objectifs et de Performance (COP 2014–2017), méthode OVAR, benchmarking et plan d’action du groupe « Prospective », dont l’animation méthodologique a été conduite par Hassan Makaremi.',
        table_of_contents_markdown: `1. Éditorial & Contrats d’objectifs et de performance 2014–2017 (COP)
2. Après le COP : démarche de travail, méthode OVAR et Benchmarking
3. Le projet d’établissement IFCE : mission, vision, valeurs et mutations majeures
4. Fonctionnement, organisation, moyens et tableau de bord prospectif RH
5. Plan d’action du groupe « Prospective » et conclusion`,
      },
      fa: {
        title: 'سند مرجع شماره ۳ (IFCE)',
        subtitle: 'تدوین طرح مؤسسه: روش و دستاورد (آوریل ۲۰۱۴ – مارس ۲۰۱۵)',
        publisher_name: 'مؤسسهٔ فرانسوی اسب و سوارکاری (IFCE)',
        publication_city: 'سومور / پاریس',
        synopsis:
          'سومین سند مرجع در تدوین طرح راهبردی مؤسسهٔ ملی اسب و سوارکاری فرانسه (IFCE) در بازهٔ آوریل ۲۰۱۴ تا مارس ۲۰۱۵؛ ترجمان قراردادهای اهداف و عملکرد (COP 2014–2017) به اهداف عملیاتی با روش OVAR، محک‌زنی و هدایت روش‌شناختی گروه آینده‌نگری توسط دکتر حسن مکارمی.',
        table_of_contents_markdown: `1. سرمقاله و قراردادهای اهداف و عملکرد ۲۰۱۴–۲۰۱۷ (COP)
2. شیوهٔ کار پس از COP، روش OVAR و محک‌زنی (Benchmarking)
3. طرح مؤسسهٔ IFCE: مأموریت، چشم‌انداز، ارزش‌ها و چرخش‌های عمده
4. سازمان‌دهی، منابع و تابلوی هدایت آینده‌نگر منابع انسانی
5. برنامهٔ اقدام گروه «آینده‌نگری» و نتیجه‌گیری`,
      },
      en: {
        title: 'Reference Document No. 3 (IFCE)',
        subtitle: 'Drafting the Institutional Project: Method and Outcome (April 2014 – March 2015)',
        publisher_name: 'IFCE — French Institute of Horse and Riding',
        publication_city: 'Saumur / Paris',
        synopsis:
          'Third institutional reference volume documenting the strategic project of IFCE (April 2014 – March 2015), translating the 2014–2017 Performance Contract (COP) through the OVAR method, benchmarking, and the Foresight Group facilitated methodologically by Dr. Hassan Makaremi.',
      },
    },
  },

  'another-look-at-secret-of-hafez': {
    isbn_13: '978-1-78083-114-5',
    page_count: 230,
    translations: {
      fa: {
        title: 'نگرشی دیگر بر راز حافظ',
        subtitle: 'مجموعه مقالات حافظ‌پژوهی روان‌کاوانه (چاپ لندن — H&S Media)',
        publisher_name: 'انتشارات اچ‌انداس مدیا (H&S Media)',
        publication_city: 'لندن',
        synopsis:
          'مجموعه مقالات پژوهشی دکتر حسن مکارمی منتشرشده توسط انتشارات H&S Media در لندن در چهار بخش: ۱) روش‌شناسی پیوند زبان‌شناسی، روان‌کاوی و هانری کربن در فهم راز حافظ؛ ۲) نقد تفصیلی رویکرد داریوش آشوری در «عرفان و رندی در شعر حافظ»؛ ۳) عشق و دو جهان؛ و ۴) واکاوی مفهوم «دل» در غزلیات حافظ.',
      },
      fr: {
        title: 'Un autre regard sur le secret de Hâfez',
        subtitle: 'The Secret of Hafez — Édition de Londres (H&S Media)',
        publisher_name: 'H&S Media Ltd',
        publication_city: 'Londres',
        synopsis:
          'Recueil de recherches du Dr Hassan Makaremi publié à Londres par H&S Media en quatre parties : méthodologie linguistique et psychanalytique du secret de Hâfez, critique approfondie de l’interprétation de Daryoush Ashouri, l’amour et les deux mondes, et l’analyse du concept du Cœur (« Del »).',
      },
      en: {
        title: 'Another Look at the Secret of Hafez (The Secret of Hafez)',
        subtitle: 'Collected Psychoanalytic & Literary Studies on Hafez — London Edition',
        publisher_name: 'H&S Media Ltd',
        publication_city: 'London',
        synopsis:
          'Collected research essays by Dr. Hassan Makaremi published in London by H&S Media in four parts: interdisciplinary methodology linking linguistics, psychoanalysis, and Henry Corbin; an in-depth critique of Dariush Ashouri’s study on Hafez; love and the two worlds; and the concept of the Heart.',
      },
    },
  },

  'piano-with-four-hands': {
    isbn_13: '978-2-343-01433-3',
    page_count: 136,
    editorial_role: 'co_author',
    original_author_name: 'Mina Rad & Hassan Makaremi',
    editorial_role_label: {
      fa: 'اثر مشترک مینا راد و دکتر حسن مکارمی • چاپ برلین (گردون ۲۰۰۸) و چاپ دوزبانهٔ پاریس (لارماتان ۲۰۱۳)',
      fr: 'Ouvrage cosigné par Mina Rad & Hassan Makaremi • Éditions Berlin (Gardoon, 2008) & Paris (L’Harmattan, 2013)',
      en: 'Co-authored by Mina Rad & Hassan Makaremi • Berlin Edition (Gardoon, 2008) & Paris Bilingual Edition (L’Harmattan, 2013)',
    },
    translations: {
      fr: {
        title: 'Piano à quatre mains',
        subtitle: 'Cent poèmes courts — Édition bilingue français/persan (Mina Rad & Hassan Makaremi)',
        publisher_name: 'Éditions L’Harmattan',
        publication_city: 'Paris',
        synopsis:
          'Écrit à quatre mains par Mina Rad et Hassan Makaremi : cent poèmes courts (« Parevareh ») tels les reflets d’un miroir qui renvoient les visages d’une vie commune — l’amour, la beauté, ses hauts et ses bas — et résonnent comme la mélodie de chants à deux voix. Également publié en persan aux Éditions Gardoon (Berlin, 2008).',
      },
      fa: {
        title: 'پیانو با چهار دست',
        subtitle: 'نود و نه کوتاه‌واره (چاپ گردون ۲۰۰۸) / صد پاره‌واره دوزبانه (چاپ لارماتان ۲۰۱۳) — مینا راد و حسن مکارمی',
        publisher_name: 'نشر گردون (برلین) / انتشارات لارماتان (پاریس)',
        publication_city: 'برلین / پاریس',
        synopsis:
          'مجموعهٔ مشترک کوتاه‌واره‌ها و پاره‌واره‌های شاعرانهٔ مینا راد و دکتر حسن مکارمی؛ آیینه‌ای دوصدایی از لحظه‌های زودگذر زندگی مشترک، عشق، زیبایی و فرازونشیب‌های هستی که نخستین بار در سال ۲۰۰۸ توسط نشر گردون در برلین («نود و نه کوتاه‌واره») و سپس در سال ۲۰۱۳ به‌صورت دوزبانهٔ فرانسه-فارسی («صد پاره‌واره») توسط انتشارات لارماتان در پاریس منتشر شد.',
      },
      en: {
        title: 'Piano for Four Hands',
        subtitle: 'One Hundred Short Poems — Mina Rad & Hassan Makaremi (Berlin & Paris Editions)',
        publisher_name: 'Éditions L’Harmattan / Gardoon Verlag',
        publication_city: 'Paris / Berlin',
        synopsis:
          'Co-authored by Mina Rad and Hassan Makaremi: concise lyrical pieces (“Parevareh”) mirroring a shared life of love, beauty, and shifting harmonies like songs for two voices—first issued in Persian by Gardoon Verlag (Berlin, 2008) and in a bilingual French–Persian edition by L’Harmattan (Paris, 2013).',
      },
    },
  },

  'strategic-perspectives-future-iran': {
    isbn_13: '978-1-78083-348-4',
    page_count: 210,
    translations: {
      fa: {
        title: 'چند نگاه راهبردی به آینده ایران',
        subtitle: 'مجموعه نه مقالهٔ راهبردی دربارهٔ گذار مسالمت‌آمیز و بازسازی ایران',
        publisher_name: 'انتشارات اچ‌انداس مدیا (H&S Media)',
        publication_city: 'لندن',
        synopsis:
          'مجموعهٔ نه جستار راهبردی دکتر حسن مکارمی (منتشرشده در لندن توسط H&S Media) در کاربرد دانش-هنر استراتژی مدرن، خدمات راهبردی، تجربهٔ تحولات منطقه‌ای، جایگاه زنان از مشروطه تا امروز، دین مدنی و ترسیم اهداف قابل‌سنجش و واقع‌گرایانه برای عبور مسالمت‌آمیز به سوی ایران آزاد و شکوفا.',
      },
      fr: {
        title: 'Quelques regards stratégiques sur l’avenir de l’Iran',
        subtitle: 'A Strategic View to Iran’s Future — Recueil de neuf études stratégiques',
        publisher_name: 'H&S Media Ltd',
        publication_city: 'Londres',
        synopsis:
          'Recueil de neuf essais stratégiques du Dr Hassan Makaremi (H&S Media, Londres) consacrés à la science-art de la stratégie moderne, au rôle des services stratégiques, à la place des femmes depuis la révolution constitutionnelle, à la religion civile et aux fondements pacifiques de la reconstruction de l’Iran.',
      },
      en: {
        title: 'A Strategic View to Iran’s Future (Several Strategic Perspectives on Future Iran)',
        subtitle: 'Nine Strategic Essays on Peaceful Transition and Reconstruction',
        publisher_name: 'H&S Media Ltd',
        publication_city: 'London',
        synopsis:
          'Nine strategic essays by Dr. Hassan Makaremi (H&S Media, London) applying modern strategic science to Iran’s peaceful transition—analyzing strategic services, regional parallels, women’s historical role since the Constitutional Revolution, civic religion, and measurable goals for Iran’s reconstruction.',
      },
    },
  },

  'hafez-par-hafez': {
    isbn_13: '978-2-296-96801-1',
    page_count: 196,
    translations: {
      fr: {
        title: 'Hâfez, par Hâfez',
        subtitle: 'Un autre regard sur un poète majeur de la poésie persane • Préface de Houchang Guilyardi',
        publisher_name: 'Éditions L’Harmattan',
        publication_city: 'Paris',
        synopsis:
          'À partir de douze conférences données en France (préface de Houchang Guilyardi, 196 pages), Hassan Makaremi propose une lecture psychanalytique et anthropologique inédite du Divân de Hâfez de Chiraz — lisant « Hâfez par Hâfez » à travers les motifs de l’Atelier de l’univers, du Cœur, de la Vision, du Sage, de l’Amour et des Deux Mondes.',
      },
      fa: {
        title: 'حافظ، به روایت حافظ (Hâfez, par Hâfez)',
        subtitle: 'نگاهی دیگر به یکی از شاعران بزرگ شعر فارسی • پیش‌گفتار: دکتر هوشنگ گیلیاردی (به زبان فرانسه)',
        publisher_name: 'انتشارات لارماتان (Éditions L’Harmattan)',
        publication_city: 'پاریس',
        synopsis:
          'حاصل دوازده سخنرانی دکتر حسن مکارمی به زبان فرانسه در معرفی ژرفنای اندیشهٔ حافظ شیرازی به مخاطبان فرانسوی‌زبان (۱۹۶ صفحه، با پیش‌گفتار دکتر هوشنگ گیلیاردی)؛ خوانشی روان‌کاوانه و انسان‌شناختی از «کارگاه هستی»، «دل»، «بینش»، «فرزانه»، «رند» و «عشق و دو جهان» با روش خواندن حافظ از زبان خود حافظ.',
      },
      en: {
        title: 'Hafez, by Hafez (Hâfez, par Hâfez)',
        subtitle: 'Another Perspective on a Major Poet of Persian Poetry • Preface by Houchang Guilyardi',
        publisher_name: 'Éditions L’Harmattan',
        publication_city: 'Paris',
        synopsis:
          'Drawing on twelve lectures delivered in France (196 pages, preface by Houchang Guilyardi), Hassan Makaremi introduces Francophone readers to an original psychoanalytic and anthropological reading of Hafez of Shiraz—exploring the Workshop of Being, the Heart, Vision, the Sage, Love, and the Two Worlds.',
      },
    },
  },

  'strategic-look-at-transition': {
    isbn_13: '978-1-78083-102-2',
    page_count: 236,
    translations: {
      fa: {
        title: 'نگاهی راهبردی به دوران سبز',
        subtitle: 'مجموعه مقالات و سخنرانی‌ها دربارهٔ جنبش سبز و چشم‌انداز بازسازی ایران',
        publisher_name: 'انتشارات اچ‌انداس مدیا (H&S Media)',
        publication_city: 'لندن',
        synopsis:
          'مجموعهٔ ۱۵ مقاله و سخنرانی دکتر حسن مکارمی (تقدیم‌شده به باقر مؤمنی) در دو بخش: بخش یکم به تحلیل راهبردی، روان‌کاوانه و حقوق بشری رویدادهای پیش و پس از ۲۲ خرداد ۱۳۸۸ (جنبش سبز) می‌پردازد و بخش دوم چشم‌اندازها، موانع و نقشه‌های راه بازسازی دموکراتیک ایران آینده را ترسیم می‌کند.',
        table_of_contents_markdown: `**بخش یکم: پیش و پس از خرداد ۱۳۸۸**
1. پژوهشی پیرامون ۲۲ خرداد ۱۳۸۸، روز رأی‌گیری
2. ایران: پرده کنار می‌رود، چهرهٔ یک کودتا
3. یونسکو و رویدادهای ایران: استانداردهای حقوق بشر را رعایت کنید
4. واپسین انتخابات ریاست‌جمهوری، اعتراضات جامعهٔ مدنی و وظایف ایرانیان خارج از کشور
5. چند نکته دربارهٔ بیانیهٔ هجدهم میرحسین موسوی
6. تحلیل روان‌شناختی گفتار حاکمیت در پساکودتا
7. اجرای کامل قانون اساسی، انتخابات آزاد یا بازنگری در قانون اساسی؟
8. اوضاع منطقه، ایران و برگزیدهٔ مصاحبه‌ها

**بخش دوم: چند نگاه راهبردی در راه بازسازی ایران**
9. نگاهی به اهداف راهبردی تجددخواهی ایران در دو سدهٔ اخیر
10. پیشنهاد چهارمین نقشهٔ راه برای بازسازی ایران
11. نگاهی به مدیریت و مدیریت‌پذیری در دو سدهٔ اخیر
12. کتاب سفید جمهوری آیندهٔ ایران
13. نگاهی به پیش‌داوری‌های ما
14. ... و این همه کردهٔ خودشان است
15. و در شرایط کنونی چه باید کرد؟`,
      },
      fr: {
        title: 'Un regard stratégique sur l’ère verte',
        subtitle: 'A Strategic View on Iran’s Green Movement — Recueil d’articles et conférences',
        publisher_name: 'H&S Media Ltd',
        publication_city: 'Londres',
        synopsis:
          'Recueil de quinze articles et conférences du Dr Hassan Makaremi (dédié à Bagher Momeni, H&S Media, Londres) articulé en deux parties : analyse stratégique, clinique et juridique des événements de juin 2009 (Mouvement vert), suivie d’une feuille de route stratégique pour la reconstruction démocratique de l’Iran.',
      },
      en: {
        title: 'A Strategic View on Iran’s Green Movement (A Strategic Look at the Green Era)',
        subtitle: 'Collected Essays and Lectures on June 2009 and Iran’s Reconstruction',
        publisher_name: 'H&S Media Ltd',
        publication_city: 'London',
        synopsis:
          'Fifteen essays and lectures by Dr. Hassan Makaremi (dedicated to Bagher Momeni, H&S Media, London) in two parts: a strategic, psychoanalytic, and human-rights analysis of Iran’s 2009 Green Movement, followed by strategic roadmaps and a white paper for Iran’s democratic reconstruction.',
      },
    },
  },

  'television-lacan': {
    isbn_13: '978-600-6457-05-5',
    page_count: 168,
    editorial_role: 'translator',
    original_author_name: 'Jacques Lacan',
    editorial_role_label: {
      fa: 'نویسنده: ژاک لاکان • ترجمه‌ی انجمن روان‌پژوهان فارسی‌زبان فرانسه (از جمله دکتر حسن مکارمی)',
      fr: 'Jacques Lacan • Traduction collective (Assoc. des psycho-chercheurs iraniens en France, avec Dr H. Makaremi)',
      en: 'Jacques Lacan • Collective Persian Translation (Assoc. of Psycho-Researchers in France, incl. Dr. H. Makaremi)',
    },
    translations: {
      fa: {
        title: 'تلویزیون (ژاک لاکان)',
        subtitle: 'نسخهٔ دوزبانهٔ فرانسه-فارسی • ترجمهٔ گروهی انجمن روان‌پژوهان فارسی‌زبان فرانسه',
        publisher_name: 'انتشارات رخ‌داد نو',
        publication_city: 'تهران',
        synopsis:
          'برگردان دوزبانهٔ متن فشرده و بنیادین مصاحبهٔ تلویزیونی ژاک لاکان (۱۹۷۳) به همت انجمن روان‌پژوهان فارسی‌زبان فرانسه (هوشنگ گیلیاردی، بیژن حکمت، حسن مکارمی، نادر آقاخانی، فؤاد صابران، مینو عشقی، اکبر پویان‌فر، ولانتین شائولی و فروزان شیوا)؛ چکیده‌ای زنده از اندیشه، سبک گفتار و موضع اخلاقی لاکان در برابر حقیقت و امر واقعی.',
      },
      fr: {
        title: 'Télévision (Jacques Lacan — Édition bilingue)',
        subtitle: 'Traduction collective de l’Association des psycho-chercheurs iraniens en France',
        publisher_name: 'Éditions Rokhdad-e No',
        publication_city: 'Téhéran',
        synopsis:
          'Édition bilingue français-persan du célèbre entretien « Télévision » (1973) de Jacques Lacan, fruit d’une traduction collective de neuf membres de l’Association des psycho-chercheurs persanophones en France (dont le Dr Hassan Makaremi), condensant la pensée, le style et l’éthique de Lacan.',
      },
      en: {
        title: 'Television (Jacques Lacan — Bilingual Persian/French Edition)',
        subtitle: 'Collective Translation by the Association of Persian-Speaking Psycho-Researchers in France',
        publisher_name: 'Rokhdad-e No Publishing',
        publication_city: 'Tehran',
        synopsis:
          'Bilingual French–Persian edition of Jacques Lacan’s landmark 1973 text Television, translated collectively by nine members of the Association of Persian-Speaking Psycho-Researchers in France (including Dr. Hassan Makaremi), distilling Lacan’s theory, voice, and clinical ethics.',
      },
    },
  },

  'le-langage-des-oiseaux-projet-d-installation': {
    isbn_13: null,
    page_count: 64,
    translations: {
      fr: {
        title: 'Le Langage des oiseaux',
        subtitle: 'Projet d’installation scénographique autour du mythe du Simorgh (2m × 10m)',
        publisher_name: 'WCD Paris (Dossier artistique & scénographique)',
        publication_city: 'Paris',
        synopsis:
          'Dossier d’exposition et de scénographie conçu autour d’un tableau monumental de 20 m² (2m × 10m) inspiré du mythe du « Langage des oiseaux » (Simorgh) et de quatre projections vidéo revisitant la tradition persane du « Pardeh Dari » dans un décor évoquant un village du désert iranien.',
      },
      fa: {
        title: 'زبان پرندگان (منطق‌الطیر)',
        subtitle: 'طرح چیدمان نمایشگاهی و سنوگرافی پیرامون تابلوی ۲۰ مترمربعی سیمرغ',
        publisher_name: 'WCD پاریس (پروندهٔ هنری و چیدمان)',
        publication_city: 'پاریس',
        synopsis:
          'طرح نمایشگاه و چیدمان چندرسانه‌ای پیرامون تابلوی عظیم ۲۰ مترمربعی (۲ در ۱۰ متر) «زبان پرندگان» بر پایهٔ اسطورهٔ سیمرغ به همراه چهار تصویرسازی نوری (پروژکشن) و بازآفرینی مدرن هنر کهن «پرده‌داری» در فضاسازی‌ای الهام‌گرفته از روستاهای کویر ایران.',
      },
      en: {
        title: 'The Language of the Birds',
        subtitle: 'Scenographic Installation Project Around a 20m² Simurgh Canvas',
        publisher_name: 'WCD Paris (Artistic & Scenographic Dossier)',
        publication_city: 'Paris',
        synopsis:
          'Exhibition and scenography dossier centered on a monumental 20-square-metre painting (2m × 10m) inspired by the Simurgh myth of The Language of the Birds, paired with four video projections revisiting the Persian storytelling tradition of Pardeh Dari.',
      },
    },
  },

  'regards-croises-calligraphie': {
    isbn_13: null,
    page_count: 96,
    translations: {
      fr: {
        title: 'Regards croisés sur la calligraphie — UNESCO 2009',
        subtitle: 'Discours et exposition à l’UNESCO (Mai 2009) • Dialogue Chine–Iran',
        publisher_name: 'WCD Paris / UNESCO',
        publication_city: 'Paris',
        synopsis:
          'Texte intégral de la conférence et album artistique de l’exposition internationale « Regards croisés sur la calligraphie » organisée au siège de l’UNESCO à Paris en mai 2009 (rencontre entre les civilisations de l’Iran et de la Chine aux côtés du maître Fan Zeng), accompagné d’un texte critique de Mina Rad.',
      },
      fa: {
        title: 'نگاهی چندسویه به خوشنویسی (یونسکو ۲۰۰۹)',
        subtitle: 'آلبوم هنری و متن سخنرانی در مقر یونسکو پاریس — گفتگوی خط ایران و چین',
        publisher_name: 'WCD پاریس / مقر یونسکو',
        publication_city: 'پاریس',
        synopsis:
          'آلبوم افقی و متن کامل سخنرانی دکتر حسن مکارمی در جشنوارهٔ بین‌المللی تنوع فرهنگی مقر یونسکو پاریس (مه ۲۰۰۹) در دیدار دو تمدن کهن ایران و چین در کنار استاد فن زنگ؛ سیر پنج‌مرحله‌ای از هنر صخره‌ای تا نستعلیق و نقاشی‌خط معاصر، همراه با یادداشت هنری مینا راد بر پشت جلد.',
        sample_chapter_markdown: `### دیدار کهن‌ترین تمدن‌ها: ایران و چین — مقر یونسکو پاریس (مه ۲۰۰۹)

در این سخنرانی در بخش فرهنگی یونسکو (خانهٔ فرهنگ ملت‌های زمین)، دکتر حسن مکارمی به دعوت جشنوارهٔ بین‌المللی تنوع فرهنگی، مخاطبان را به سفری پنج‌مرحله‌ای فرامی‌خواند: از پارس تا ایران، از سنگ‌نگاره‌ها تا پیدایش خط، از خوشنویسی نستعلیق تا نقاشی‌خط معاصر ایران، مروری بر مسیر هنری خویش و گفتگویی تحلیلی با یکی از آثار استاد فن زنگ.

در آغاز این گفتار، تابلوی کاشی‌کاری‌شدهٔ شعر بنی‌آدم سعدی در مقر سازمان ملل نیویورک به‌عنوان نمادی از پیوند ناگسستنی خط نستعلیق، معماری، رنگ و انسان‌دوستی معرفی می‌شود.

---

### یادداشت مینا راد (پشت جلد کتاب)

«حسن مکارمی هنرمندی است که هنر به رنگ درآوردن آرمان‌هایش را می‌داند... خوشنویسی‌های او همچون رقص امواج، هارمونی کاملی میان نرمی دستی که بر سده‌های تاریخ می‌لغزد و هزارتوی رازآمیز شعر پارسی پدید می‌آورند. آفرینش حسن مکارمی دعوتی است به سفر در جهانی درونی، پربار و رنگین از پژوهش‌های هنری و علمی او.»`,
      },
      en: {
        title: 'Intersecting Perspectives on Calligraphy — UNESCO 2009',
        subtitle: 'Address and Exhibition Monograph at UNESCO Paris (May 2009)',
        publisher_name: 'WCD Paris / UNESCO',
        publication_city: 'Paris',
        synopsis:
          'Full text of Dr. Hassan Makaremi’s address and horizontal exhibition monograph at UNESCO Headquarters in Paris (May 2009), celebrating the calligraphic dialogue between Iran and China alongside Master Fan Zeng, with a critical back-cover essay by Mina Rad.',
      },
    },
  },

  'inevitable-escape-thirty-narratives': {
    isbn_13: null,
    page_count: 1126,
    editorial_role: 'contributor',
    original_author_name: 'میهن روستا، مهناز متین، سیروس جاویدی و ناصر مهاجر',
    editorial_role_label: {
      fa: 'مجموعهٔ جمعی به کوشش روستا، متین، جاویدی و مهاجر • یکی از ۳۰ راوی: دکتر حسن مکارمی',
      fr: 'Ouvrage collectif (2 vol., 1126 p.) • Témoignage du Dr Hassan Makaremi parmi trente récits',
      en: 'Collective 2-Volume Anthology (1,126 pp.) • Featuring Dr. Hassan Makaremi’s Memoir',
    },
    translations: {
      fa: {
        title: 'گریز ناگزیر: سی روایت گریز از جمهوری اسلامی ایران',
        subtitle: 'دوجلدی فارسی و انگلیسی (The Inescapable Escape) • یکی از سی راوی: حسن مکارمی (خروج با باقر مؤمنی)',
        publisher_name: 'انتشارات نقطه (۲ جلد فارسی + ۲ جلد انگلیسی)',
        publication_city: 'پاریس / کلن',
        synopsis:
          'مجموعهٔ مستند دوجلدی (۱۱۲۶ صفحه، به کوشش میهن روستا، مهناز متین، سیروس جاویدی و ناصر مهاجر در انتشارات نقطه، منتشرشده به دو زبان فارسی و انگلیسی با عنوان The Inescapable Escape) شامل سی روایت دست‌اول از خروج ناگزیر از ایران پس از انقلاب؛ روایت دکتر حسن مکارمی در این کتاب شرح مستند سفر خروج او و زنده‌یاد باقر مؤمنی از ایران است.',
      },
      fr: {
        title: 'La Fuite inévitable : Trente récits d’exil hors d’Iran',
        subtitle: 'Éditions persane et anglaise (The Inescapable Escape, 2 vol.) • Témoignage de Hassan Makaremi',
        publisher_name: 'Éditions Noghteh (2 volumes persan & anglais)',
        publication_city: 'Paris / Cologne',
        synopsis:
          'Anthologie documentaire en deux volumes (1126 pages, dirigée par Mihan Rousta, Mahnaz Matin, Sirous Javidi et Nasser Mohajer aux Éditions Noghteh, publiée en persan et en anglais sous le titre The Inescapable Escape) rassemblant trente témoignages d’exil hors d’Iran, dont le récit du départ de Bagher Momeni et du Dr Hassan Makaremi.',
      },
      en: {
        title: 'The Inescapable Escape: Thirty Narratives of Escape from Iran',
        subtitle: 'Persian & English 2-Volume Editions (Books 1 & 2) • Featuring Dr. Hassan Makaremi’s Memoir',
        publisher_name: 'Nashr-e Noghteh (Books 1 & 2 — Persian & English)',
        publication_city: 'Paris / Cologne',
        synopsis:
          'A landmark two-volume oral-history anthology (1,126 pages, edited by Cyrus Javidi, Mahnaz Matine, Nasser Mohajer, and Mihan Rusta, published in both Persian and English as Books 1 & 2 by Nashr-e Noghteh) collecting thirty firsthand narratives of forced departure from Iran, including Dr. Hassan Makaremi’s chronicle of leaving alongside Bagher Momeni.',
      },
    },
  },

  'listening-differently-to-past': {
    isbn_13: '978-3-938406-18-2',
    page_count: 192,
    translations: {
      fa: {
        title: 'دگرشنیدن گذشته‌ها',
        subtitle: 'مجموعه مقالات در روان‌کاوی کاربردی',
        publisher_name: 'انتشارات گردون (Gardoon Verlag)',
        publication_city: 'برلین',
        synopsis:
          'مجموعه‌ای از هجده جستار در روان‌کاوی کاربردی با تکیه بر کشف ناخودآگاه فروید و آموزه‌های ژاک لکان در پیوند با تاریخ، اسطوره‌شناسی، ادبیات و جامعهٔ ایران: از ضرورت بازنویسی تاریخ ایران و نگاهی دیگر به راز حافظ و شاهنامه تا توپولوژی اماکن متبرکه، نماد در قالی ایرانی و مفهوم دل و ناخودآگاه.',
        table_of_contents_markdown: `1. پیش‌گفتار (ص ۷)
2. پیچیدگی‌های روانی و حوزه‌های کارکرد آن‌ها (ص ۹)
3. ضرورت بازنویسی تاریخ ایران برای ایرانیان (ص ۱۵)
4. نگاهی دیگر به راز حافظ (ص ۳۳)
5. بررسی کتاب «هستی‌شناسی حافظ» (ص ۶۱)
6. حافظ، عشق و دو جهان (ص ۸۳)
7. نگاهی دیگر به دیباچهٔ شاهنامهٔ فردوسی (ص ۸۹)
8. دشنام در زبان کوچه و بازار (ص ۹۹)
9. واکاوی گفتار «من بر منِ بی‌من عاشقم» (ص ۱۰۵)
10. دل و ناخودآگاه (ص ۱۲۳)
11. توپولوژی اماکن مقدس شیعیان ایران (ص ۱۳۵)
12. انتقال ارزش‌های انسانی از نسلی به نسل دیگر (ص ۱۴۵)
13. عشق و روان‌کاوی بالینی (ص ۱۵۱)
14. منطق و روان‌کاوی بالینی (ص ۱۵۷)
15. همراهی بیماران در آستانهٔ مرگ (ص ۱۶۳)
16. نماد در قالی ایرانی (ص ۱۶۹)
17. روان‌کاوی بالینی و دگرشنیدن (ص ۱۷۳)
18. ارتقای فرهنگی (ص ۱۷۷)
19. نام پدری، نام خانوادگی (ص ۱۸۱)`,
      },
      fr: {
        title: 'Écouter autrement le passé',
        subtitle: 'Recueil d’articles en psychanalyse appliquée',
        publisher_name: 'Éditions Gardoon',
        publication_city: 'Berlin',
        synopsis:
          'Recueil de dix-huit essais en psychanalyse appliquée (Éditions Gardoon, Berlin) mobilisant l’écoute clinique freudienne et lacanienne face à l’histoire, la mythologie, la littérature et la société iraniennes : Hâfez, le Shâhnâmeh, le Cœur et l’inconscient, la topologie des lieux saints et la symbolique du tapis persan.',
      },
      en: {
        title: 'Listening Differently to the Past',
        subtitle: 'Collected Essays in Applied Psychoanalysis',
        publisher_name: 'Gardoon Verlag',
        publication_city: 'Berlin',
        synopsis:
          'Eighteen essays in applied psychoanalysis (Gardoon Verlag, Berlin) bringing Freudian and Lacanian clinical listening to Iranian history, mythology, literature, and culture—from Hafez and Ferdowsi’s Shahnameh to the Heart and the unconscious, topology of sacred sites, and Persian carpet symbolism.',
      },
    },
  },

  'geography-of-vakil-bazaar-mamdali': {
    publication_year: 2005,
    page_count: 176,
    translations: {
      fa: {
        title: 'جغرافیای بازار وکیل',
        subtitle: 'مم‌دلی (محمدعلی) — رمان',
        publisher_name: 'انتشارات گردون (Gardoon Verlag)',
        publication_city: 'برلین',
        synopsis:
          'رمانی شاعرانه و خاطره‌انگیز به قلم دکتر حسن مکارمی در فضای شیراز، کوچه‌های گودعربان، عطر نارنج، باباکوهی و بازار وکیل؛ روایتی از زیست روزمره، حافظهٔ شهر و سرنوشت دختر کوچک مم‌دلی در گذار پرآشوب پس از انقلاب، منتشرشده توسط انتشارات گردون در برلین.',
        sample_chapter_markdown: `### برگرفته از پشت جلد کتاب

پس از انقلاب دختر کوچک مم‌دلی روسری به سر کرد. رنگ بلوری صورتش تیره‌تر شد. موهای بورش در زیر روسری به خارش افتادند و به خواستگاری‌های چپ و راست بسیجیان محله جواب رد داد. گوئی می‌دانست. دختر کوچک مم‌دلی همه چیز را می‌دانست.

دانشی مداوم و پنهان که در زمان جاری بود. دانشی که با او زائیده شده بود و با رنگ هوای شیراز، با لطافت باباکوهی و عطر نارنج‌های کوچه‌های گودعربان آواز می‌خواند. دختر کوچک مم‌دلی، همان پری افسانه‌ای قصه‌های خیالی جوانان شیراز بود. شب‌ها به خواب آن‌ها می‌رفت تا آن‌ها را به لطافت صبح و نسیم امیدوار سازد. دختر کوچک مم‌دلی همان شمعدانی‌های کنار بارگاه حافظ بود؛ ماهی‌های آب سعدی بود.`,
      },
      fr: {
        title: 'Géographie du bazar Vakil',
        subtitle: 'Mamdali (Mohammad Ali) — Roman',
        publisher_name: 'Éditions Gardoon',
        publication_city: 'Berlin',
        synopsis:
          'Roman poétique du Dr Hassan Makaremi (Éditions Gardoon, Berlin, 2005) ancré dans la mémoire sensible de Chiraz, du bazar Vakil, des ruelles parfumées d’orangers amers et des sanctuaires de Hâfez et Saadi, suivant le destin de la jeune fille de Mamdali au lendemain de la révolution.',
        sample_chapter_markdown: `### Extrait de la quatrième de couverture

Après la révolution, la petite fille de Mamdali dut porter le foulard. L’éclat cristallin de son visage s’assombrit… Elle savait tout : un savoir continu et secret qui coulait dans le temps, né avec elle et qui chantait aux couleurs du ciel de Chiraz, avec la douceur de Baba-Kouhi et le parfum des bigaradiers des ruelles de God-e Araban. Elle était pareille aux géraniums auprès du mausolée de Hâfez, aux poissons des sources de Saadi.`,
      },
      en: {
        title: 'Geography of Vakil Bazaar',
        subtitle: 'Mamdali (Mohammad Ali) — A Novel',
        publisher_name: 'Gardoon Verlag',
        publication_city: 'Berlin',
        synopsis:
          'A lyrical novel by Dr. Hassan Makaremi (Gardoon Verlag, Berlin, 2005) steeped in the sensory geography of Shiraz—Vakil Bazaar, orange-blossom alleyways, Baba-Kouhi, and the gardens of Hafez and Saadi—chronicling the quiet resilience of Mamdali’s young daughter in post-revolutionary Iran.',
        sample_chapter_markdown: `### Back Cover Excerpt

After the revolution, Mamdali’s young daughter put on a headscarf. The crystalline light of her face grew darker… Yet she seemed to know everything—a quiet, enduring knowledge flowing through time, born with her and singing with the hues of Shiraz’s sky, the gentleness of Baba-Kouhi, and the scent of bitter oranges in the alleys of God-e Araban. She was like the geraniums beside Hafez’s tomb, like the fish in Saadi’s spring.`,
      },
    },
  },

  'mutation-culturelle-livre-de-reference-les-haras-nationa': {
    publication_year: 2004,
    page_count: 164,
    translations: {
      fr: {
        title: 'Mutation Culturelle — Volume 1',
        subtitle: 'Document de référence pour la mise en œuvre de la démarche de mutation culturelle et organisationnelle (Juillet 2003 – Juillet 2004)',
        publisher_name: 'Les Haras nationaux — Direction de la Stratégie',
        publication_city: 'Paris',
        synopsis:
          'Premier volume du Document de référence des Haras nationaux (septembre 2004, préface d’Hervé Gaymard, ministre de l’Agriculture) retraçant étape par étape la démarche de refondation stratégique, culturelle et organisationnelle conduite au sein de l’établissement public avec la participation de Hassan Makaremi à la Direction de la Stratégie.',
      },
      fa: {
        title: 'تحول فرهنگی ۱ (سند مرجع هاراس ناسیونو)',
        subtitle: 'سند مرجع پیاده‌سازی فرایند تحول فرهنگی و سازمانی — جلد ۱ (ژوئیه ۲۰۰۳ – ژوئیه ۲۰۰۴)',
        publisher_name: 'هاراس ناسیونو (مراکز ملی پرورش اسب فرانسه) — مدیریت راهبرد',
        publication_city: 'پاریس',
        synopsis:
          'جلد نخست سند مرجع بازآفرینی بنیادین و تحول فرهنگی-سازمانی در مؤسسهٔ ملی پرورش اسب فرانسه (هاراس ناسیونو، سپتامبر ۲۰۰۴، با پیش‌گفتار اروه گیمار وزیر کشاورزی فرانسه)؛ گزارشی نمونه‌وار از نوسازی خدمات عمومی با راهبری دکتر حسن مکارمی در مدیریت راهبرد این نهاد.',
      },
      en: {
        title: 'Cultural Transformation — Volume 1 (Les Haras nationaux)',
        subtitle: 'Reference Document for Cultural and Organisational Transformation (July 2003 – July 2004)',
        publisher_name: 'Les Haras nationaux — Directorate of Strategy',
        publication_city: 'Paris',
        synopsis:
          'First reference volume of Les Haras nationaux (September 2004, foreword by French Agriculture Minister Hervé Gaymard), chronicling the comprehensive cultural and organisational modernisation of the French National Studs led with Dr. Hassan Makaremi in the Directorate of Strategy.',
      },
    },
  },

  'mutation-culturelle-livre-de-reference2-les-haras-nation': {
    publication_year: 2005,
    page_count: 172,
    translations: {
      fr: {
        title: 'Mutation Culturelle — Volume 2',
        subtitle: 'Document de référence pour la mise en œuvre de la démarche de mutation culturelle et organisationnelle (Juillet 2004 – Juillet 2005)',
        publisher_name: 'Les Haras nationaux — Direction de la Stratégie',
        publication_city: 'Paris',
        synopsis:
          'Second volume du Document de référence des Haras nationaux (2005, éditorial d’Emmanuelle Bour, Directrice générale) dédié au déploiement opérationnel des nouveaux métiers, du management par objectifs et des outils de pilotage stratégique conduits par la Direction de la Stratégie sous l’impulsion de Hassan Makaremi.',
      },
      fa: {
        title: 'تحول فرهنگی ۲ (سند مرجع هاراس ناسیونو)',
        subtitle: 'سند مرجع پیاده‌سازی فرایند تحول فرهنگی و سازمانی — جلد ۲ (ژوئیه ۲۰۰۴ – ژوئیه ۲۰۰۵)',
        publisher_name: 'هاراس ناسیونو (مراکز ملی پرورش اسب فرانسه) — مدیریت راهبرد',
        publication_city: 'پاریس',
        synopsis:
          'جلد دوم سند مرجع تحول فرهنگی و سازمانی مؤسسهٔ ملی پرورش اسب فرانسه (۲۰۰۵، با سرمقالهٔ امانوئل بور مدیرکل هاراس ناسیونو) پیرامون مرحلهٔ اجرایی استقرار حرفه‌های تازه، مدیریت مبتنی بر اهداف و ابزارهای هدایت راهبردی با مدیریت راهبرد دکتر حسن مکارمی.',
      },
      en: {
        title: 'Cultural Transformation — Volume 2 (Les Haras nationaux)',
        subtitle: 'Reference Document for Cultural and Organisational Transformation (July 2004 – July 2005)',
        publisher_name: 'Les Haras nationaux — Directorate of Strategy',
        publication_city: 'Paris',
        synopsis:
          'Second reference volume of Les Haras nationaux (2005, editorial by Director General Emmanuelle Bour), documenting the operational rollout of new professions, management by objectives, and strategic steering tools under the Directorate of Strategy led by Dr. Hassan Makaremi.',
      },
    },
  },

  'sexologie-et-ecoute-psychanalytique': {
    isbn_13: null,
    page_count: 118,
    translations: {
      fr: {
        title: 'Sexologie et écoute psychanalytique',
        subtitle: 'Mémoire pour l’obtention du Diplôme d’Université « Sexologie et Santé publique » (2003)',
        publisher_name: 'Université Paris VII — Denis Diderot (Faculté de Médecine)',
        publication_city: 'Paris',
        synopsis:
          'Mémoire universitaire soutenu en 2003 à la Faculté de Médecine de l’Université Paris VII (Denis Diderot) explorant l’apport spécifique de l’écoute psychanalytique — transfert, signifiants, fantasme et triade Réel-Symbolique-Imaginaire — à la pratique clinique de la sexologie.',
      },
      fa: {
        title: 'سکسولوژی و گوش‌سپاری روان‌کاوانه',
        subtitle: 'برپایهٔ رسالهٔ دیپلم دانشگاهی «سکسولوژی و سلامت عمومی» — دانشکده پزشکی پاریس ۷ (۲۰۰۳)',
        publisher_name: 'نشر تا / دانشکده پزشکی دانشگاه پاریس ۷ (دنی دیدرو)',
        publication_city: 'پاریس / تهران',
        synopsis:
          'اثر دکتر حسن مکارمی (منتشرشده به فارسی با عنوان «سکسولوژی وَ گوش‌سپاریِ روان‌کاوانه» برپایهٔ پایان‌نامهٔ ۲۰۰۳ در دانشکده پزشکی دانشگاه پاریس ۷) در پاسخ به این پرسش بنیادین که ویژگی خاص «گوش‌سپاری روان‌کاوانه» (انتقال، تداعی آزاد، دال‌ها، فانتسم و سه ساحت واقعی-خیالی-نمادین) چگونه می‌تواند کارورزی بالینی سکسولوژی را غنا بخشد.',
      },
      en: {
        title: 'Sexology and Psychoanalytic Listening',
        subtitle: 'University Diploma Dissertation in Sexology and Public Health (Paris VII, 2003)',
        publisher_name: 'Université Paris VII — Denis Diderot (Faculty of Medicine)',
        publication_city: 'Paris',
        synopsis:
          'University dissertation defended in 2003 at the Faculty of Medicine, University of Paris VII (Denis Diderot), investigating how the specificity of psychoanalytic listening—transference, signifiers, fantasy, and the RSI registers—enriches clinical sexology.',
      },
    },
  },

  'nouvel-entendement-recueil-darticles': {
    isbn_13: null,
    page_count: 160,
    translations: {
      fr: {
        title: 'Nouvel Entendement',
        subtitle: 'Recueil d’articles et conférences en psychanalyse et culture (Limoges / Paris)',
        publisher_name: 'WCD Paris / Bibliothèque Freudienne de Limoges',
        publication_city: 'Paris / Limoges',
        synopsis:
          'Recueil de treize articles et conférences prononcées entre 1998 et 2001 (notamment à la Bibliothèque Freudienne de Limoges) : hors de la parenthèse du divan, l’oreille du psychanalyste écoute la transmission des valeurs, l’amour, le Cœur et l’inconscient, la sublimation mystique, la relation cavalier-cheval et la topologie des lieux saints.',
        table_of_contents_markdown: `1. Préface
2. Transmission de valeurs (Table ronde, Limoges, 1999)
3. L’amour (Bibliothèque Freudienne de Limoges, 1999)
4. L’inconscient et le cœur (Limoges, 1999)
5. Nouvel entendement (Limoges, 1998)
6. Rationnel et irrationnel (Corrèze, 1998)
7. Sublime mystique (Limoges, 2000)
8. Je suis amoureux de moi sans moi (Limoges, 2001)
9. Le père au-delà (Limoges, 2001)
10. Phase terminale (CHU de Limoges, 1998)
11. La place de l’inconscient dans la relation cavalier–cheval (Revue Equ’idée, 1998)
12. Topologie des lieux saints (Cahier Limousin d’Étude Freudienne n°7, 1998)
13. Nom-du-Père & Sublimation (Limoges, 2000)`,
      },
      fa: {
        title: 'فهم نو (Nouvel Entendement)',
        subtitle: 'مجموعه سیزده مقاله و سخنرانی به زبان فرانسه (کتابخانهٔ فرویدی لیموژ و پاریس)',
        publisher_name: 'WCD پاریس / کتابخانهٔ فرویدی لیموژ',
        publication_city: 'پاریس / لیموژ',
        synopsis:
          'مجموعه سیزده مقاله و سخنرانی دکتر حسن مکارمی به زبان فرانسه (۱۹۹۸–۲۰۰۱) در کتابخانهٔ فرویدی لیموژ و نشریات تخصصی فرانسه: بیرون از پرانتز کاناپه، گوش روان‌کاو چگونه به انتقال ارزش‌ها، عشق، ناخودآگاه و دل، والایش عرفانی، رابطهٔ سوارکار و اسب، و توپولوژی اماکن مقدس گوش می‌سپارد.',
        table_of_contents_markdown: `1. پیش‌گفتار
2. انتقال ارزش‌ها (لیموژ، ۱۹۹۹)
3. عشق (کتابخانهٔ فرویدی لیموژ، ۱۹۹۹)
4. ناخودآگاه و دل (لیموژ، ۱۹۹۹)
5. فهم نو (لیموژ، ۱۹۹۸)
6. عقلانی و غیرعقلانی (کورز، ۱۹۹۸)
7. والایش عرفانی (لیموژ، ۲۰۰۰)
8. من بر منِ بی‌من عاشقم (لیموژ، ۲۰۰۱)
9. پدر در فراسو (لیموژ، ۲۰۰۱)
10. مرحلهٔ پایانی و سوگ (بیمارستان دانشگاهی لیموژ، ۱۹۹۸)
11. جایگاه ناخودآگاه در رابطهٔ سوارکار و اسب (نشریهٔ Equ’idée، ۱۹۹۸)
12. توپولوژی اماکن متبرکه (دفتر لیموزن پژوهش‌های فرویدی، ۱۹۹۸)
13. نام پدر و والایش (لیموژ، ۲۰۰۰)`,
      },
      en: {
        title: 'New Understanding (Nouvel Entendement)',
        subtitle: 'Collection of Thirteen Psychoanalytic & Cultural Essays (Limoges / Paris)',
        publisher_name: 'WCD Paris / Freudian Library of Limoges',
        publication_city: 'Paris / Limoges',
        synopsis:
          'Thirteen French essays and lectures (1998–2001, largely at the Freudian Library of Limoges) listening beyond the analytic couch to value transmission, love, the Heart and the unconscious, mystical sublimation, the rider–horse bond, and the topology of sacred sites.',
      },
    },
  },

  'experience-de-mise-en-place-du-pilotage-strategique-hn': {
    publication_year: 2004,
    page_count: 140,
    translations: {
      fr: {
        title: 'Expérience de mise en place du pilotage stratégique',
        subtitle: 'Au sein d’un Établissement Public Administratif (EPA) : Les Haras nationaux (ca. 2004)',
        publisher_name: 'Les Haras nationaux (EPA) / WCD Paris',
        publication_city: 'Paris',
        synopsis:
          'Étude de cas et réflexion méthodologique (ca. 2004) sur la mise en place d’un dispositif de pilotage stratégique dans un établissement public de l’administration française (Les Haras nationaux) : des racines de la stratégie (Sun Tzu, Clausewitz) aux outils modernes de gouvernance publique.',
      },
      fa: {
        title: 'تجربه‌ی استقرار هدایت راهبردی',
        subtitle: 'در یک مؤسسه‌ی عمومی اداری (EPA): مؤسسهٔ ملی پرورش اسب فرانسه (حدود ۲۰۰۴)',
        publisher_name: 'هاراس ناسیونو (EPA) / WCD پاریس',
        publication_city: 'پاریس',
        synopsis:
          'مطالعهٔ موردی و تدوین روش‌شناختی تجربهٔ استقرار سامانهٔ هدایت راهبردی (Pilotage stratégique) در یک مؤسسهٔ عمومی دولتی فرانسه (هاراس ناسیونو، حدود سال ۲۰۰۴)؛ از ریشه‌های تاریخی استراتژی (سون‌تزو و کلاوزویتس) تا کاربست ابزارهای نوین حکمرانی و تحول سازمانی.',
      },
      en: {
        title: 'Experience in Implementing Strategic Steering',
        subtitle: 'Within a French Public Administrative Establishment (EPA): Les Haras nationaux (ca. 2004)',
        publisher_name: 'Les Haras nationaux (EPA) / WCD Paris',
        publication_city: 'Paris',
        synopsis:
          'Case study and methodological treatise (ca. 2004) examining the implementation of strategic steering within a French public establishment (Les Haras nationaux), tracing strategy from classical roots (Sun Tzu, Clausewitz) to modern public-sector governance.',
      },
    },
  },

  'ketab-daftar-khaterat': {
    publication_year: 1990,
    page_count: 184,
    pillar: 'human_rights_dadkhahi',
    translations: {
      fa: {
        title: 'دفتر خاطرات ۱۳۶۰–۱۳۶۱',
        subtitle: 'با نام مستعار حسن محبی • چاپ نخست لیموژ (۱۹۸۸–۱۹۹۰)',
        publisher_name: 'انتشارات شیراز (لیموژ، فرانسه)',
        publication_city: 'لیموژ (فرانسه)',
        synopsis:
          'نخستین کتاب مستند و خاطره‌نگاری دکتر حسن مکارمی (منتشرشده با نام مستعار «حسن محبی» در انتشارات شیراز، لیموژ فرانسه، ۱۹۸۸–۱۹۹۰) دربارهٔ سال‌های پرالتهاب ۱۳۶۰–۱۳۶۱ در ایران؛ حلقهٔ آغازین حافظهٔ تاریخی و دادخواهی خانواده که کتاب فرانسوی «دفتر عزیز» (اثر دختر ایشان، دکتر شورا مکارمی در نشر گالیمار) تداوم مستقیم آن است.',
      },
      fr: {
        title: 'Le Cahier de mémoires (1981–1982)',
        subtitle: 'Daftaré Khâterât • Publié sous le pseudonyme de Hassan Mohebbi (Limoges, 1988–1990)',
        publisher_name: 'Éditions Shiraz',
        publication_city: 'Limoges, France',
        synopsis:
          'Premier ouvrage testimonial de Hassan Makaremi, publié sous le nom d’emprunt de Hassan Mohebbi aux Éditions Shiraz à Limoges (1988–1990), consignant les années décisives 1981–1982 en Iran — matrice documentaire directement prolongée par « Le cahier d’Aziz » de Chowra Makaremi (Gallimard).',
      },
      en: {
        title: 'Notebook of Memories (1981–1982)',
        subtitle: 'Daftaré Khâterât • Published under the pseudonym Hassan Mohebbi (Limoges, 1988–1990)',
        publisher_name: 'Shiraz Publishing',
        publication_city: 'Limoges, France',
        synopsis:
          'Dr. Hassan Makaremi’s first documentary memoir, published under the pen name Hassan Mohebbi in Limoges, France (1988–1990), chronicling the turbulent years 1981–1982 in Iran—the foundational witness archive directly continued by Chowra Makaremi’s Le cahier d’Aziz (Gallimard).',
      },
    },
  },
};

/**
 * Merges curatorial overlay patches onto a Book (including its translations[])
 * while preserving original language at translations[0] and sanitizing sample markdown.
 */
export function applyCuratorialBookOverlay(book: Book): Book {
  const overlay = CURATORIAL_BOOK_OVERLAYS[book.slug];

  const patchedTranslations: BookTranslation[] = (book.translations || []).map((tr) => {
    const prefix = (tr.languages_code || 'fa').slice(0, 2).toLowerCase() as 'fa' | 'fr' | 'en';
    const patch = overlay?.translations?.[prefix];
    const cleanSample = sanitizeBookSampleMarkdown(
      patch?.sample_chapter_markdown !== undefined
        ? patch.sample_chapter_markdown
        : tr.sample_chapter_markdown
    );
    return {
      ...tr,
      title: patch?.title ?? tr.title,
      subtitle: patch?.subtitle !== undefined ? patch.subtitle : tr.subtitle,
      publisher_name: patch?.publisher_name ?? tr.publisher_name,
      publication_city:
        patch?.publication_city !== undefined ? patch.publication_city : tr.publication_city,
      synopsis: patch?.synopsis ?? tr.synopsis,
      table_of_contents_markdown:
        patch?.table_of_contents_markdown !== undefined
          ? patch.table_of_contents_markdown
          : tr.table_of_contents_markdown,
      sample_chapter_markdown: cleanSample ?? tr.sample_chapter_markdown,
    };
  });

  if (!overlay) {
    return {
      ...book,
      translations: patchedTranslations,
    };
  }

  return {
    ...book,
    isbn_13: overlay.isbn_13 !== undefined ? overlay.isbn_13 : book.isbn_13,
    publication_year: overlay.publication_year ?? book.publication_year,
    page_count: overlay.page_count ?? book.page_count,
    pillar: overlay.pillar ?? book.pillar,
    genre_key: overlay.genre_key ?? book.genre_key,
    editorial_role: overlay.editorial_role ?? book.editorial_role,
    original_author_name:
      overlay.original_author_name !== undefined
        ? overlay.original_author_name
        : book.original_author_name,
    editorial_role_label:
      overlay.editorial_role_label !== undefined
        ? overlay.editorial_role_label
        : book.editorial_role_label,
    translations: patchedTranslations,
  };
}
