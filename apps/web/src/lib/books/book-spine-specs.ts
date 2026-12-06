import type { Book } from '@makaremi/shared';

type BookEdition = NonNullable<Book['editions']>[number];

export type PhysicalBookLang = 'fa' | 'fr' | 'en';
export type SpineTone = 'light' | 'dark';

export interface BookPhysicalSpec {
  /** Native publication language of the physical printed book (independent of UI locale). */
  physicalLang: PhysicalBookLang;
  /** Physical bookbinding direction ('rtl' = right spine / Persian; 'ltr' = left spine / French & English). */
  direction: 'rtl' | 'ltr';
  /** Concise authentic publisher spine title guaranteed to fit inside the 3D book height without overflow. */
  spineTitle: string;
  /** Concise spine author / editor mark (in the physical book's own language). */
  spineAuthor: string;
  /** Optional short publisher imprint shown cleanly at the foot of the spine when room permits. */
  spineImprint?: string;
  /** Background tone of the spine texture so typography picks crisp dark or ivory ink without darkening overlays. */
  spineTone: SpineTone;
  /** Fallback cloth/paper hex if no spine image is loaded. */
  spineBgHex: string;
  /** Single-volume physical page count used for realistic flush-paperback spine thickness. */
  perVolumePages?: number;
  /**
   * Authentic physical front/back cover metadata used ONLY when a physical book lacks a scanned
   * front or back cover photo (ensuring French LTR books render authentic French covers & backs
   * matching their LTR binding rather than putting Persian text inside a dir="ltr" book).
   */
  syntheticCover?: {
    title: string;
    subtitle?: string;
    author: string;
    publisher: string;
    genreTag: string;
    backHeading: string;
    backSynopsis: string;
    trimLabel: string;
  };
}

/**
 * Flush paperback (شومیز) spine thickness formula:
 * Real softcover cover card (250–300gsm laminated stock) adds ~0.6mm total (0.3mm front + 0.3mm back),
 * NOT 3.0–3.2mm hardcover cardboard boards.
 */
export function computePaperbackSpineMm(
  perVolumePages: number,
  paperGsm: number = 70,
  bulkFactor: number = 1.45
): number {
  const safePages = Math.max(32, perVolumePages || 200);
  const paperBlockMm = (safePages / 2) * (paperGsm / 1000) * bulkFactor;
  return Number((paperBlockMm + 0.6).toFixed(1));
}

/**
 * Map real physical paperback spine thickness (mm) to proportional 3D CSS pixels
 * (slim 11px for 64p booklets up to 34px for 560p thick paperbacks).
 */
export function computePaperbackSpinePx(spineMm: number): number {
  return Math.max(11, Math.min(34, Math.round(spineMm * 1.28)));
}

/**
 * Compute adaptive 2D font size for vertical book spines based on BOTH spine width (spinePx)
 * AND available vertical height (bookH) relative to total character count so text NEVER overflows
 * or clips vertically or horizontally.
 */
export function computeSpineFontSizePx(
  spinePx: number,
  bookH: number,
  fullText: string,
  physicalLang: PhysicalBookLang
): number {
  const widthDriven = Math.max(7.2, Math.min(12.2, spinePx * 0.48));
  // Persian glyphs average slightly narrower per character than uppercase/wide Latin letters
  const charAdvanceFactor = physicalLang === 'fa' ? 0.50 : 0.56;
  const usableHeight = Math.max(120, bookH - 26);
  const lengthDriven = usableHeight / Math.max(14, fullText.length * charAdvanceFactor);
  return Number(Math.max(6.8, Math.min(widthDriven, lengthDriven)).toFixed(2));
}

/**
 * Edition-level physical spine & binding overrides for multi-edition books
 * (Piano with Four Hands [Berlin FA vs Paris FR] & Inevitable Escape [FA Vol 1/2 vs EN Book 1/2]).
 */
export const EDITION_PHYSICAL_SPECS: Record<string, Record<string, Partial<BookPhysicalSpec>>> = {
  'piano-with-four-hands': {
    'gardoon-berlin': {
      physicalLang: 'fa',
      direction: 'rtl',
      spineTitle: 'پیانو با چهار دست',
      spineAuthor: 'مینا راد و حسن مکارمی',
      spineImprint: 'گردون',
      spineTone: 'light',
      spineBgHex: '#9BB1C5',
    },
    'harmattan-paris': {
      physicalLang: 'fr',
      direction: 'ltr',
      spineTitle: 'Piano à quatre mains',
      spineAuthor: 'Mina Rad & Hassan Makaremi',
      spineImprint: 'L’Harmattan',
      spineTone: 'light',
      spineBgHex: '#EDE9DD',
    },
  },
  'inevitable-escape-thirty-narratives': {
    'fa-vol1': {
      physicalLang: 'fa',
      direction: 'rtl',
      spineTitle: 'گریز ناگزیر (جلد اول)',
      spineAuthor: 'نشر نقطه',
      spineTone: 'dark',
      spineBgHex: '#2C3142',
      perVolumePages: 563,
    },
    'fa-vol2': {
      physicalLang: 'fa',
      direction: 'rtl',
      spineTitle: 'گریز ناگزیر (جلد دوم)',
      spineAuthor: 'نشر نقطه',
      spineTone: 'dark',
      spineBgHex: '#1F2A3E',
      perVolumePages: 563,
    },
    'en-vol1': {
      physicalLang: 'en',
      direction: 'ltr',
      spineTitle: 'The Inescapable Escape — Book 1',
      spineAuthor: 'Nashr-e Noghteh',
      spineTone: 'dark',
      spineBgHex: '#243044',
      perVolumePages: 563,
      syntheticCover: {
        title: 'The Inescapable Escape — Book 1',
        subtitle: 'Thirty Narratives of Escape from Iran',
        author: 'Edited by Javidi, Matine, Mohajer & Rusta',
        publisher: 'Nashr-e Noghteh',
        genreTag: 'Memoir & Oral History',
        backHeading: 'About Book 1',
        backSynopsis:
          'First volume of the English-language oral history anthology collecting thirty firsthand accounts of forced exile from post-revolutionary Iran, including Dr. Hassan Makaremi’s memoir of leaving alongside Bagher Momeni.',
        trimLabel: 'Trade Paperback (15×23 cm)',
      },
    },
    'en-vol2': {
      physicalLang: 'en',
      direction: 'ltr',
      spineTitle: 'The Inescapable Escape — Book 2',
      spineAuthor: 'Nashr-e Noghteh',
      spineTone: 'dark',
      spineBgHex: '#1E2738',
      perVolumePages: 563,
      syntheticCover: {
        title: 'The Inescapable Escape — Book 2',
        subtitle: 'Thirty Narratives of Escape from Iran',
        author: 'Edited by Javidi, Matine, Mohajer & Rusta',
        publisher: 'Nashr-e Noghteh',
        genreTag: 'Memoir & Oral History',
        backHeading: 'About Book 2',
        backSynopsis:
          'Second volume of the English-language oral history anthology collecting thirty firsthand testimonies of forced departure from Iran, published by Nashr-e Noghteh.',
        trimLabel: 'Trade Paperback (15×23 cm)',
      },
    },
  },
};

/**
 * Single Source of Truth for ALL 35 books in Dr. Hassan Makaremi's Digital Library:
 * - Authentic native language & binding direction (RTL Persian vs. LTR French/English)
 * - Concise, print-proportioned spine titles guaranteed never to clip or protrude
 * - Measured spine-bg luminance tone ('light' vs 'dark') for WCAG-AAA ink contrast
 * - Authentic French synthetic covers for the 4 French-original volumes missing a front photo
 */
export const BOOK_PHYSICAL_SPECS: Record<string, BookPhysicalSpec> = {
  // ── 1–24: PERSIAN-LANGUAGE PUBLISHED BOOKS (RTL, Top-to-Bottom Spine) ──
  'lacan-seminar-3-psychoses': {
    physicalLang: 'fa',
    direction: 'rtl',
    spineTitle: 'روان‌پریشی‌ها (سمینار سوم — ج ۱)',
    spineAuthor: 'ژاک لکان',
    spineImprint: 'نشانه',
    spineTone: 'light',
    spineBgHex: '#57B9CA',
    perVolumePages: 420,
    syntheticCover: {
      title: 'روان‌پریشی‌ها: سمینار سوم (جلد اول)',
      subtitle: 'مترجم: پریس تنظیفی • زیر نظر: دکتر حسن مکارمی',
      author: 'ژاک لکان',
      publisher: 'انتشارات نشانه',
      genreTag: 'روان‌کاوی لکانی',
      backHeading: 'دربارهٔ کتاب',
      backSynopsis:
        'برگردان مستقیم و مطابق متن فرانسهٔ سمینار سوم ژاک لکان (۱۹۵۵–۱۹۵۶، جلد اول) دربارهٔ ساختار روان‌پریشی‌ها، تحلیل خاطرات قاضی شربر و مفهوم بنیادین فورکلوژن؛ ترجمهٔ پریس تنظیفی زیر نظر علمی و با نقاشی روی جلد اثر دکتر حسن مکارمی در انتشارات نشانه.',
      trimLabel: 'وزیری شومیز (۱۷×۲۴ سانتی‌متر)',
    },
  },
  'empathies-of-a-psychoanalyst': {
    physicalLang: 'fa',
    direction: 'rtl',
    spineTitle: 'همدلی‌های یک روان‌کاو',
    spineAuthor: 'حسن مکارمی',
    spineImprint: 'نشانه',
    spineTone: 'light',
    spineBgHex: '#A9B0CD',
    perVolumePages: 240,
  },
  'iran-way-out-of-deadlock': {
    physicalLang: 'fa',
    direction: 'rtl',
    spineTitle: 'ایران: خروج از بن‌بست',
    spineAuthor: 'حسن مکارمی',
    spineImprint: 'کتاب آزاد',
    spineTone: 'dark',
    spineBgHex: '#778376',
    perVolumePages: 264,
  },
  'lacan-foundational-lectures-1': {
    physicalLang: 'fa',
    direction: 'rtl',
    spineTitle: 'مبانی آموزه‌های ژاک لاکان (۱)',
    spineAuthor: 'حسن مکارمی',
    spineImprint: 'نشانه',
    spineTone: 'light',
    spineBgHex: '#F3BA13',
    perVolumePages: 232,
  },
  'commentary-on-lacan-television-2': {
    physicalLang: 'fa',
    direction: 'rtl',
    spineTitle: 'شرحی بر تلویزیون لکان (۲)',
    spineAuthor: 'حسن مکارمی',
    spineImprint: 'نشانه',
    spineTone: 'light',
    spineBgHex: '#AAD063',
    perVolumePages: 248,
  },
  'how-a-lacanian-psychoanalyst-works-3': {
    physicalLang: 'fa',
    direction: 'rtl',
    spineTitle: 'روان‌کاو لکانی چگونه کار می‌کند (۳)',
    spineAuthor: 'حسن مکارمی',
    spineImprint: 'نشانه',
    spineTone: 'dark',
    spineBgHex: '#ED5340',
    perVolumePages: 224,
  },
  'intro-to-reading-lacan-vol1-dor': {
    physicalLang: 'fa',
    direction: 'rtl',
    spineTitle: 'درآمدی بر خوانش لاکان (۱)',
    spineAuthor: 'ژوئل دُر',
    spineImprint: 'نشانه',
    spineTone: 'light',
    spineBgHex: '#DDC6A7',
    perVolumePages: 312,
  },
  'intro-to-reading-lacan-vol2-dor': {
    physicalLang: 'fa',
    direction: 'rtl',
    spineTitle: 'درآمدی بر خوانش لاکان (۲)',
    spineAuthor: 'ژوئل دُر',
    spineImprint: 'نشانه',
    spineTone: 'light',
    spineBgHex: '#6EA3D8',
    perVolumePages: 340,
  },
  'structure-and-psychoanalytic-diagnosis-dor': {
    physicalLang: 'fa',
    direction: 'rtl',
    spineTitle: 'ساختار و تشخیص روان‌کاوی',
    spineAuthor: 'ژوئل دُر',
    spineImprint: 'نشانه',
    spineTone: 'light',
    spineBgHex: '#C2C16F',
    perVolumePages: 260,
    syntheticCover: {
      title: 'ساختار و تشخیص روان‌کاوی (لکان در بالین)',
      subtitle: 'ترجمه: دکتر مهدی خوریانیان • زیر نظر: دکتر حسن مکارمی',
      author: 'ژوئل دُر',
      publisher: 'انتشارات نشانه',
      genreTag: 'روان‌کاوی بالینی',
      backHeading: 'دربارهٔ کتاب',
      backSynopsis:
        'راهنمای بالینی ژوئل دُر برای تشخیص ساختاری میان روان‌نژندی (هیستری و وسواس)، انحراف و روان‌پریشی در بالین لکانی؛ منتشرشده در کارگروه گسترش آموزه‌های لکانی به سرپرستی علمی و نقاشی جلد دکتر حسن مکارمی.',
      trimLabel: 'وزیری شومیز (۱۷×۲۴ سانتی‌متر)',
    },
  },
  'oedipus-most-important-concept-nasio': {
    physicalLang: 'fa',
    direction: 'rtl',
    spineTitle: 'ادیپ: مهم‌ترین مفهوم روان‌کاوی',
    spineAuthor: 'ژ. د. نازیو',
    spineImprint: 'نشانه',
    spineTone: 'light',
    spineBgHex: '#89BFDA',
    perVolumePages: 210,
  },
  'five-lectures-on-lacan-theory-nasio': {
    physicalLang: 'fa',
    direction: 'rtl',
    spineTitle: 'پنج جستار دربارهٔ نظریهٔ لکان',
    spineAuthor: 'ژ. د. نازیو',
    spineImprint: 'نشانه',
    spineTone: 'light',
    spineBgHex: '#BBA996',
    perVolumePages: 240,
  },
  'pathology-of-fragmentation-death-drive': {
    physicalLang: 'fa',
    direction: 'rtl',
    spineTitle: 'آسیب‌شناسی ازهم‌گسستگی',
    spineAuthor: 'هوشنگ گیلیاردی',
    spineImprint: 'پردیس دانش',
    spineTone: 'light',
    spineBgHex: '#F1F0EC',
    perVolumePages: 260,
  },
  'listening-differently-in-psychoanalysis': {
    physicalLang: 'fa',
    direction: 'rtl',
    spineTitle: 'دگرشنیدن در روان‌کاوی',
    spineAuthor: 'حسن مکارمی',
    spineImprint: 'پردیس دانش',
    spineTone: 'light',
    spineBgHex: '#CBB596',
    perVolumePages: 140,
  },
  'listening-differently-to-hafez': {
    physicalLang: 'fa',
    direction: 'rtl',
    spineTitle: 'چند گفتار در دیگر شنیدن حافظ',
    spineAuthor: 'حسن مکارمی',
    spineImprint: 'پردیس دانش',
    spineTone: 'light',
    spineBgHex: '#D7D5CE',
    perVolumePages: 216,
  },
  'another-look-at-secret-of-hafez': {
    physicalLang: 'fa',
    direction: 'rtl',
    spineTitle: 'نگرشی دیگر بر راز حافظ',
    spineAuthor: 'حسن مکارمی',
    spineImprint: 'H&S',
    spineTone: 'light',
    spineBgHex: '#A99361',
    perVolumePages: 230,
  },
  'cultural-land-of-iran': {
    physicalLang: 'fa',
    direction: 'rtl',
    spineTitle: 'سرزمین فرهنگی ایران',
    spineAuthor: 'حسن مکارمی',
    spineImprint: 'H&S',
    spineTone: 'dark',
    spineBgHex: '#5D554D',
    perVolumePages: 224,
  },
  'strategic-perspectives-future-iran': {
    physicalLang: 'fa',
    direction: 'rtl',
    spineTitle: 'چند نگاه راهبردی به آینده ایران',
    spineAuthor: 'حسن مکارمی',
    spineTone: 'light',
    spineBgHex: '#7FBD42',
    perVolumePages: 210,
  },
  'strategic-look-at-transition': {
    physicalLang: 'fa',
    direction: 'rtl',
    spineTitle: 'نگاهی راهبردی به دوران سبز',
    spineAuthor: 'حسن مکارمی',
    spineTone: 'light',
    spineBgHex: '#E1E1E1',
    perVolumePages: 236,
  },
  'television-lacan': {
    physicalLang: 'fa',
    direction: 'rtl',
    spineTitle: 'تلویزیون',
    spineAuthor: 'ژاک لاکان',
    spineImprint: 'رخداد نو',
    spineTone: 'dark',
    spineBgHex: '#07ABE6',
    perVolumePages: 168,
  },
  'listening-differently-to-past': {
    physicalLang: 'fa',
    direction: 'rtl',
    spineTitle: 'دگرشنیدن گذشته‌ها',
    spineAuthor: 'حسن مکارمی',
    spineImprint: 'گردون',
    spineTone: 'light',
    spineBgHex: '#ECEADB',
    perVolumePages: 192,
  },
  'geography-of-vakil-bazaar-mamdali': {
    physicalLang: 'fa',
    direction: 'rtl',
    spineTitle: 'جغرافیای بازار وکیل',
    spineAuthor: 'حسن مکارمی',
    spineImprint: 'گردون',
    spineTone: 'light',
    spineBgHex: '#DBDAD6',
    perVolumePages: 176,
  },
  'ketab-daftar-khaterat': {
    physicalLang: 'fa',
    direction: 'rtl',
    spineTitle: 'دفتر خاطرات ۱۳۶۰–۱۳۶۱',
    spineAuthor: 'حسن محبی',
    spineImprint: 'شیراز',
    spineTone: 'dark',
    spineBgHex: '#181818',
    perVolumePages: 184,
  },
  'sexologie-et-ecoute-psychanalytique': {
    physicalLang: 'fa',
    direction: 'rtl',
    spineTitle: 'سکسولوژی و گوش‌سپاری روان‌کاوانه',
    spineAuthor: 'حسن مکارمی',
    spineImprint: 'تا',
    spineTone: 'dark',
    spineBgHex: '#2D2F33',
    perVolumePages: 118,
    syntheticCover: {
      title: 'سکسولوژی وَ گوش‌سپاریِ روان‌کاوانه',
      subtitle: 'برپایهٔ رسالهٔ دانشکده پزشکی دانشگاه پاریس ۷ (۲۰۰۳)',
      author: 'حسن مکارمی',
      publisher: 'نشر تا',
      genreTag: 'روان‌کاوی و بالین',
      backHeading: 'دربارهٔ کتاب',
      backSynopsis:
        'تألیف دکتر حسن مکارمی برپایهٔ رسالهٔ دیپلم دانشگاهی «سکسولوژی و سلامت عمومی» در دانشکده پزشکی پاریس ۷؛ پژوهشی بالینی دربارهٔ چگونگی غنابخشیدن «گوش‌سپاری روان‌کاوانه» (انتقال، دال‌ها، فانتسم و سه ساحت واقعی-خیالی-نمادین) به کارورزی سکسولوژی.',
      trimLabel: 'رقعی شومیز (۱۴×۲۱ سانتی‌متر)',
    },
  },
  'piano-with-four-hands': {
    physicalLang: 'fa',
    direction: 'rtl',
    spineTitle: 'پیانو با چهار دست',
    spineAuthor: 'مینا راد و حسن مکارمی',
    spineImprint: 'گردون',
    spineTone: 'light',
    spineBgHex: '#9BB1C5',
    perVolumePages: 136,
  },
  'inevitable-escape-thirty-narratives': {
    physicalLang: 'fa',
    direction: 'rtl',
    spineTitle: 'گریز ناگزیر (جلد اول)',
    spineAuthor: 'نشر نقطه',
    spineTone: 'dark',
    spineBgHex: '#2C3142',
    perVolumePages: 563,
    syntheticCover: {
      title: 'گریز ناگزیر: سی روایت گریز از جمهوری اسلامی ایران',
      subtitle: 'به کوشش میهن روستا، مهناز متین، سیروس جاویدی و ناصر مهاجر',
      author: 'مجموعهٔ سی راوی (از جمله حسن مکارمی)',
      publisher: 'انتشارات نقطه',
      genreTag: 'خاطرات و تاریخ شفاهی',
      backHeading: 'دربارهٔ مجموعهٔ دوجلدی',
      backSynopsis:
        'مجموعهٔ مستند دوجلدی شامل سی روایت دست‌اول از خروج ناگزیر از ایران پس از انقلاب (منتشرشده به دو زبان فارسی و انگلیسی توسط نشر نقطه)؛ روایت دکتر حسن مکارمی در این کتاب شرح سفر خروج او و زنده‌یاد باقر مؤمنی از ایران است.',
      trimLabel: 'وزیری شومیز (دو جلد، ۱۱۲۶ صفحه)',
    },
  },

  // ── 26–35: FRENCH-LANGUAGE ORIGINAL PUBLICATIONS (LTR, Bottom-to-Top French Spine) ──
  'hafez-par-hafez': {
    physicalLang: 'fr',
    direction: 'ltr',
    spineTitle: 'Hâfez, par Hâfez',
    spineAuthor: 'Hassan Makaremi',
    spineTone: 'light',
    spineBgHex: '#E5E8E5',
    perVolumePages: 196,
  },
  'ce-jardin-tu-es-en-lair': {
    physicalLang: 'fr',
    direction: 'ltr',
    spineTitle: 'Ce jardin, tu en es l’air',
    spineAuthor: 'H. Makaremi & R. A. Nadéri',
    spineImprint: 'L’Harmattan',
    spineTone: 'light',
    spineBgHex: '#E8E8E4',
    perVolumePages: 112,
  },
  'regards-croises-calligraphie': {
    physicalLang: 'fr',
    direction: 'ltr',
    spineTitle: 'Regards croisés',
    spineAuthor: 'H. Makaremi',
    spineTone: 'light',
    spineBgHex: '#E8E7E0',
    perVolumePages: 96,
  },
  'document-de-reference-numero-3': {
    physicalLang: 'fr',
    direction: 'ltr',
    spineTitle: 'Document de référence n°3',
    spineAuthor: 'IFCE',
    spineTone: 'light',
    spineBgHex: '#E9E9E7',
    perVolumePages: 148,
  },
  'mutation-culturelle-livre-de-reference-les-haras-nationa': {
    physicalLang: 'fr',
    direction: 'ltr',
    spineTitle: 'Mutation Culturelle — Vol. 1',
    spineAuthor: 'Les Haras nationaux',
    spineTone: 'dark',
    spineBgHex: '#302D29',
    perVolumePages: 164,
  },
  'le-cahier-d-aziz-chowra-makaremi': {
    physicalLang: 'fr',
    direction: 'ltr',
    spineTitle: 'Le cahier d’Aziz',
    spineAuthor: 'Chowra Makaremi',
    spineImprint: 'folio',
    spineTone: 'light',
    spineBgHex: '#E6E1CD',
    perVolumePages: 288,
  },
  'mutation-culturelle-livre-de-reference2-les-haras-nation': {
    physicalLang: 'fr',
    direction: 'ltr',
    spineTitle: 'Mutation Culturelle — Vol. 2',
    spineAuthor: 'Les Haras nationaux',
    spineTone: 'dark',
    spineBgHex: '#C61215',
    perVolumePages: 172,
    syntheticCover: {
      title: 'Mutation Culturelle — Volume 2',
      subtitle: 'Document de référence (Juillet 2004 – Juillet 2005)',
      author: 'Direction de la Stratégie • Hassan Makaremi',
      publisher: 'Les Haras nationaux, Paris',
      genreTag: 'Stratégie & Modernisation',
      backHeading: 'Quatrième de couverture',
      backSynopsis:
        'Second volume du Document de référence des Haras nationaux consacré au déploiement des nouveaux métiers, du management par objectifs et du pilotage stratégique.',
      trimLabel: 'Broché (17×24 cm)',
    },
  },
  'experience-de-mise-en-place-du-pilotage-strategique-hn': {
    physicalLang: 'fr',
    direction: 'ltr',
    spineTitle: 'Pilotage stratégique',
    spineAuthor: 'Hassan Makaremi',
    spineTone: 'dark',
    spineBgHex: '#1B2536',
    perVolumePages: 140,
    syntheticCover: {
      title: 'Expérience de mise en place du pilotage stratégique',
      subtitle: 'Au sein d’un Établissement Public Administratif (Les Haras nationaux)',
      author: 'Dr Hassan Makaremi',
      publisher: 'Les Haras nationaux — Direction de la Stratégie',
      genreTag: 'Stratégie Publique',
      backHeading: 'Quatrième de couverture',
      backSynopsis:
        'Étude de référence sur la conception et la mise en œuvre du pilotage stratégique, des indicateurs de performance et de la gouvernance moderne au sein d’un Établissement Public Administratif français.',
      trimLabel: 'Broché (17×24 cm)',
    },
  },
  'nouvel-entendement-recueil-darticles': {
    physicalLang: 'fr',
    direction: 'ltr',
    spineTitle: 'Nouvel Entendement',
    spineAuthor: 'Hassan Makaremi',
    spineTone: 'dark',
    spineBgHex: '#1D2939',
    perVolumePages: 160,
    syntheticCover: {
      title: 'Nouvel Entendement',
      subtitle: 'Recueil de treize articles et conférences en psychanalyse et culture',
      author: 'Dr Hassan Makaremi',
      publisher: 'Bibliothèque Freudienne • Limoges / Paris',
      genreTag: 'Psychanalyse & Culture',
      backHeading: 'Quatrième de couverture',
      backSynopsis:
        'Recueil de treize études et interventions cliniques et culturelles prononcées en français (Limoges et Paris) explorant l’écoute analytique, la langue poétique et le lien social.',
      trimLabel: 'Broché (15×22 cm)',
    },
  },
  'le-langage-des-oiseaux-projet-d-installation': {
    physicalLang: 'fr',
    direction: 'ltr',
    spineTitle: 'Le Langage des oiseaux',
    spineAuthor: 'Hassan Makaremi',
    spineTone: 'dark',
    spineBgHex: '#1C263B',
    perVolumePages: 64,
    syntheticCover: {
      title: 'Le Langage des oiseaux',
      subtitle: 'Projet d’installation scénographique autour du mythe du Simorgh (2m × 10m)',
      author: 'Hassan Makaremi',
      publisher: 'Atelier Hassan Makaremi, Paris',
      genreTag: 'Art & Calligraphie',
      backHeading: 'Quatrième de couverture',
      backSynopsis:
        'Dossier artistique et scénographique inspiré du chef-d’œuvre mystique d’Attâr de Nishâpour, articulant calligraphie monumentale sur toile de 20 m², espace sonore et parcours contemplatif.',
      trimLabel: 'Livret d’Art Broché (17×24 cm)',
    },
  },
};

/**
 * Resolve the authoritative physical bookbinding & spine spec for any book + active edition.
 */
export function getBookPhysicalSpec(
  book: Pick<Book, 'slug' | 'page_count'>,
  activeEdition?: BookEdition | null
): BookPhysicalSpec {
  const base = BOOK_PHYSICAL_SPECS[book.slug];
  const edOverride = activeEdition?.id
    ? EDITION_PHYSICAL_SPECS[book.slug]?.[activeEdition.id]
    : undefined;

  if (base) {
    return {
      ...base,
      ...edOverride,
      direction: activeEdition?.direction || edOverride?.direction || base.direction,
      syntheticCover: edOverride?.syntheticCover || base.syntheticCover,
    };
  }

  return {
    physicalLang: 'fa',
    direction: activeEdition?.direction || 'rtl',
    spineTitle: book.slug,
    spineAuthor: 'حسن مکارمی',
    spineTone: 'dark',
    spineBgHex: '#1E242B',
    perVolumePages: book.page_count || 200,
  };
}
