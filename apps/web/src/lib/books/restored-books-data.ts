import type { Book } from '@makaremi/shared';

/**
 * Restored high-resolution WebP cover, back-cover, real spine, and multi-edition
 * overlays for existing Digital Library books (without mutating immutable vault JSONs).
 */
export const RESTORED_BOOK_COVER_OVERLAYS: Record<string, Partial<Book>> = {
  'lacan-seminar-3-psychoses': {
    cover_image_url: '/images/books/lacan-seminar-3-psychoses/front.webp',
    back_cover_url: null,
    spine_image_url: '/images/books/lacan-seminar-3-psychoses/spine-bg.webp',
    has_real_spine: false,
  },
  'regards-croises-calligraphie': {
    cover_image_url: '/images/books/regards-croises-calligraphie/front.webp',
    back_cover_url: '/images/books/regards-croises-calligraphie/back.webp',
    spine_image_url: '/images/books/regards-croises-calligraphie/spine-bg.webp',
    has_real_spine: false,
  },
  'ketab-daftar-khaterat': {
    cover_image_url: '/images/books/ketab-daftar-khaterat/front.webp',
    back_cover_url: '/images/books/ketab-daftar-khaterat/back.webp',
    spine_image_url: '/images/books/ketab-daftar-khaterat/spine-bg.webp',
    has_real_spine: false,
  },
  'mutation-culturelle-livre-de-reference2-les-haras-nation': {
    cover_image_url: null,
    back_cover_url: '/images/books/mutation-culturelle-livre-de-reference2-les-haras-nation/back.webp',
    spine_image_url: '/images/books/mutation-culturelle-livre-de-reference2-les-haras-nation/spine-bg.webp',
    has_real_spine: false,
  },
  'piano-with-four-hands': {
    cover_image_url: '/images/books/piano-with-four-hands/front.webp',
    back_cover_url: '/images/books/piano-with-four-hands/back.webp',
    spine_image_url: '/images/books/piano-with-four-hands/spine-bg.webp',
    has_real_spine: false,
    editions: [
      {
        id: 'gardoon-berlin',
        label: {
          fa: 'چاپ آلمان (نشر گردون — برلین)',
          fr: 'Édition Berlin (Gardoon)',
          en: 'Berlin Edition (Gardoon)',
        },
        publisher_name: 'انتشارات گردون (Gardoon Verlag)',
        publication_city: 'برلین',
        publication_year: 2008,
        isbn_13: '978-3-86433-112-1',
        front_cover_url: '/images/books/piano-with-four-hands/front-gardoon-berlin.webp',
        back_cover_url: '/images/books/piano-with-four-hands/back-gardoon-berlin.webp',
        spine_image_url: '/images/books/piano-with-four-hands/spine-bg.webp',
        has_real_spine: false,
        direction: 'rtl',
      },
      {
        id: 'harmattan-paris',
        label: {
          fa: 'چاپ پاریس (L’Harmattan — دوزبانه)',
          fr: 'Édition Paris (L’Harmattan)',
          en: 'Paris Edition (L’Harmattan)',
        },
        publisher_name: 'Éditions L’Harmattan',
        publication_city: 'پاریس',
        publication_year: 2013,
        isbn_13: '978-2-343-01433-3',
        front_cover_url: '/images/books/piano-with-four-hands/front-harmattan-paris.webp',
        back_cover_url: '/images/books/piano-with-four-hands/back-harmattan-paris.webp',
        spine_image_url: '/images/books/piano-with-four-hands/spine-harmattan-paris.webp',
        has_real_spine: false,
        direction: 'ltr',
      },
    ],
  },
  'listening-differently-to-hafez': {
    cover_image_url: '/images/books/listening-differently-to-hafez/front.webp',
    back_cover_url: '/images/books/listening-differently-to-hafez/back.webp',
    spine_image_url: '/images/books/listening-differently-to-hafez/spine-bg.webp',
    has_real_spine: false,
  },
  'another-look-at-secret-of-hafez': {
    isbn_13: '978-1-78083-114-5',
    cover_image_url: '/images/books/another-look-at-secret-of-hafez/front.webp',
    back_cover_url: '/images/books/another-look-at-secret-of-hafez/back.webp',
    spine_image_url: '/images/books/another-look-at-secret-of-hafez/spine-bg.webp',
    has_real_spine: false,
  },
  'geography-of-vakil-bazaar-mamdali': {
    cover_image_url: '/images/books/geography-of-vakil-bazaar-mamdali/front.webp',
    back_cover_url: '/images/books/geography-of-vakil-bazaar-mamdali/back.webp',
    spine_image_url: '/images/books/geography-of-vakil-bazaar-mamdali/spine-bg.webp',
    has_real_spine: false,
  },
  'cultural-land-of-iran': {
    cover_image_url: '/images/books/cultural-land-of-iran/front.webp',
    back_cover_url: '/images/books/cultural-land-of-iran/back.webp',
    spine_image_url: '/images/books/cultural-land-of-iran/spine-bg.webp',
    has_real_spine: false,
  },
  'listening-differently-to-past': {
    cover_image_url: '/images/books/listening-differently-to-past/front.webp',
    back_cover_url: '/images/books/listening-differently-to-past/back.webp',
    spine_image_url: '/images/books/listening-differently-to-past/spine-bg.webp',
    has_real_spine: false,
  },
  'ce-jardin-tu-es-en-lair': {
    cover_image_url: '/images/books/ce-jardin-tu-es-en-lair/front.webp',
    back_cover_url: '/images/books/ce-jardin-tu-es-en-lair/back.webp',
    spine_image_url: '/images/books/ce-jardin-tu-es-en-lair/spine-bg.webp',
    has_real_spine: false,
  },
  'pathology-of-fragmentation-death-drive': {
    isbn_13: '978-600-300-137-4',
    cover_image_url: '/images/books/pathology-of-fragmentation-death-drive/front.webp',
    back_cover_url: '/images/books/pathology-of-fragmentation-death-drive/back.webp',
    spine_image_url: '/images/books/pathology-of-fragmentation-death-drive/spine-bg.webp',
    has_real_spine: false,
  },
  'television-lacan': {
    isbn_13: '978-600-6457-05-5',
    cover_image_url: '/images/books/television-lacan/front.webp',
    back_cover_url: '/images/books/television-lacan/back.webp',
    spine_image_url: '/images/books/television-lacan/spine-bg.webp',
    has_real_spine: false,
    editorial_role: 'translator',
    original_author_name: 'Jacques Lacan',
    editorial_role_label: {
      fa: 'نویسنده: ژاک لاکان • ترجمه‌ی انجمن روان‌پژوهان فارسی‌زبان فرانسه (با حضور دکتر حسن مکارمی)',
      fr: 'Jacques Lacan • Traduction collective (Assoc. des psycho-chercheurs iraniens en France, avec Dr H. Makaremi)',
      en: 'Jacques Lacan • Collective Persian Translation (Assoc. of Psycho-Researchers in France, incl. Dr. H. Makaremi)',
    },
  },
  'hafez-par-hafez': {
    isbn_13: '978-2-296-96801-1',
    cover_image_url: '/images/books/hafez-par-hafez/front.webp',
    back_cover_url: '/images/books/hafez-par-hafez/back.webp',
    spine_image_url: '/images/books/hafez-par-hafez/spine-bg.webp',
    has_real_spine: false,
  },
  'mutation-culturelle-livre-de-reference-les-haras-nationa': {
    cover_image_url: '/images/books/mutation-culturelle-livre-de-reference-les-haras-nationa/front.webp',
    back_cover_url: '/images/books/mutation-culturelle-livre-de-reference-les-haras-nationa/back.webp',
    spine_image_url: '/images/books/mutation-culturelle-livre-de-reference-les-haras-nationa/spine-bg.webp',
    has_real_spine: false,
  },
  'document-de-reference-numero-3': {
    cover_image_url: '/images/books/document-de-reference-numero-3/front.webp',
    back_cover_url: '/images/books/document-de-reference-numero-3/back.webp',
    spine_image_url: '/images/books/document-de-reference-numero-3/spine-bg.webp',
    has_real_spine: false,
  },
  'empathies-of-a-psychoanalyst': {
    cover_image_url: '/images/books/empathies-of-a-psychoanalyst/front.webp',
    back_cover_url: '/images/books/empathies-of-a-psychoanalyst/back.webp',
    spine_image_url: '/images/books/empathies-of-a-psychoanalyst/spine-bg.webp',
    has_real_spine: false,
  },
  'listening-differently-in-psychoanalysis': {
    cover_image_url: '/images/books/listening-differently-in-psychoanalysis/front.webp',
    back_cover_url: '/images/books/listening-differently-in-psychoanalysis/back.webp',
    spine_image_url: '/images/books/listening-differently-in-psychoanalysis/spine-bg.webp',
    has_real_spine: false,
  },
  'strategic-perspectives-future-iran': {
    isbn_13: '978-1-78083-348-4',
    cover_image_url: '/images/books/strategic-perspectives-future-iran/front.webp',
    back_cover_url: '/images/books/strategic-perspectives-future-iran/back.webp',
    spine_image_url: '/images/books/strategic-perspectives-future-iran/spine.webp',
    has_real_spine: true,
  },
  'strategic-look-at-transition': {
    isbn_13: '978-1-78083-102-2',
    cover_image_url: '/images/books/strategic-look-at-transition/front.webp',
    back_cover_url: '/images/books/strategic-look-at-transition/back.webp',
    spine_image_url: '/images/books/strategic-look-at-transition/spine.webp',
    has_real_spine: true,
  },
  'sexologie-et-ecoute-psychanalytique': {
    cover_image_url: '/images/books/sexologie-et-ecoute-psychanalytique/front.webp',
    back_cover_url: null,
    spine_image_url: '/images/books/sexologie-et-ecoute-psychanalytique/spine-bg.webp',
    has_real_spine: false,
  },
  'inevitable-escape-thirty-narratives': {
    cover_image_url: '/images/books/inevitable-escape-thirty-narratives/front.webp',
    back_cover_url: null,
    spine_image_url: '/images/books/inevitable-escape-thirty-narratives/spine-bg.webp',
    has_real_spine: false,
    editions: [
      {
        id: 'fa-vol1',
        label: {
          fa: 'جلد اول (فارسی — نشر نقطه)',
          fr: 'Tome I (Persan — Noghteh)',
          en: 'Vol. 1 (Persian — Noghteh)',
        },
        publisher_name: 'انتشارات نقطه (Nashr-e Noghteh)',
        publication_city: 'پاریس / کلن',
        publication_year: 2008,
        front_cover_url: '/images/books/inevitable-escape-thirty-narratives/front-fa-vol1.webp',
        back_cover_url: null,
        spine_image_url: '/images/books/inevitable-escape-thirty-narratives/spine-bg.webp',
        has_real_spine: false,
        direction: 'rtl',
      },
      {
        id: 'fa-vol2',
        label: {
          fa: 'جلد دوم (فارسی — نشر نقطه)',
          fr: 'Tome II (Persan — Noghteh)',
          en: 'Vol. 2 (Persian — Noghteh)',
        },
        publisher_name: 'انتشارات نقطه (Nashr-e Noghteh)',
        publication_city: 'پاریس / کلن',
        publication_year: 2008,
        front_cover_url: '/images/books/inevitable-escape-thirty-narratives/front-fa-vol2.webp',
        back_cover_url: null,
        spine_image_url: '/images/books/inevitable-escape-thirty-narratives/spine-bg.webp',
        has_real_spine: false,
        direction: 'rtl',
      },
      {
        id: 'en-vol1',
        label: {
          fa: 'جلد اول انگلیسی (Book 1 — نشر نقطه)',
          fr: 'Book 1 (Anglais — Noghteh)',
          en: 'Book 1 (English — Noghteh)',
        },
        publisher_name: 'Nashr-e Noghteh',
        publication_city: 'Paris / Cologne',
        publication_year: 2012,
        front_cover_url: '/images/books/inevitable-escape-thirty-narratives/front-en-vol1.webp',
        back_cover_url: null,
        spine_image_url: '/images/books/inevitable-escape-thirty-narratives/spine-bg.webp',
        has_real_spine: false,
        direction: 'ltr',
      },
      {
        id: 'en-vol2',
        label: {
          fa: 'جلد دوم انگلیسی (Book 2 — نشر نقطه)',
          fr: 'Book 2 (Anglais — Noghteh)',
          en: 'Book 2 (English — Noghteh)',
        },
        publisher_name: 'Nashr-e Noghteh',
        publication_city: 'Paris / Cologne',
        publication_year: 2012,
        front_cover_url: '/images/books/inevitable-escape-thirty-narratives/front-en-vol2.webp',
        back_cover_url: null,
        spine_image_url: '/images/books/inevitable-escape-thirty-narratives/spine-bg.webp',
        has_real_spine: false,
        direction: 'ltr',
      },
    ],
  },
};

/**
 * 10 Newly Discovered & Restored Books Approved for Registration in the Digital Library:
 *   - 4 authored / seminar books by Dr. Hassan Makaremi
 *   - 5 Lacanian clinical books published under Dr. Hassan Makaremi's scientific supervision
 *     as Head of the Working Group for Disseminating Lacanian Teachings (کارگروه گسترش آموزه‌های لکانی)
 *     with original cover paintings by Dr. Hassan Makaremi (نشر نشانه)
 *   - 1 independent family transitional-justice work: Le cahier d'Aziz by Dr. Chowra Makaremi (Gallimard Folio Actuel)
 */
export const NEW_RESTORED_BOOKS: Book[] = [
  // 1. ایران: خروج از بن‌بست (نشر کتاب آزاد — AzadBook.com)
  {
    id: 'b4000000-0000-0000-0000-000000000001',
    slug: 'iran-way-out-of-deadlock',
    isbn_13: '979-8-2840-3165-0',
    publication_year: 2021,
    page_count: 264,
    pillar: 'cultural_strategy',
    genre_key: 'strategy',
    cover_image_url: '/images/books/iran-way-out-of-deadlock/front.webp',
    back_cover_url: '/images/books/iran-way-out-of-deadlock/back.webp',
    spine_image_url: '/images/books/iran-way-out-of-deadlock/spine-bg.webp',
    has_real_spine: false,
    editorial_role: 'author',
    order_index: 3,
    status: 'published',
    created_at: '2021-06-01T00:00:00Z',
    translations: [
      {
        id: 'bt400000-0000-0000-0000-000000000001',
        books_id: 'b4000000-0000-0000-0000-000000000001',
        languages_code: 'fa-IR',
        title: 'ایران: خروج از بن‌بست',
        subtitle: 'نظریه استراتژی سیاسی توسعه پایدار فرهنگ‌محور و اقلیم‌نگر',
        publisher_name: 'نشر کتاب آزاد (Azad Book)',
        publication_city: 'پاریس / بین‌المللی',
        synopsis:
          'تدوین نظریهٔ استراتژی سیاسی برای برون‌رفت مسالمت‌آمیز و ساختارمند ایران از بن‌بست‌های انباشته بر پایهٔ توسعهٔ پایدار فرهنگ‌محور و اقلیم‌نگر؛ پاسخ به این پرسش بنیادین پشت جلد که آیا دانش-هنر مدرن استراتژی می‌تواند در راهیابی آیندهٔ ایران و تعریف جامعهٔ مطلوب-ممکن یاری رساند و چگونه؟',
        table_of_contents_markdown: `1. کالبدشکافی بن‌بست ساختاری و بحران‌های هم‌افزا در ایران معاصر
2. مبانی نظریه توسعه پایدار فرهنگ‌محور و اقلیم‌نگر
3. آمایش سرزمین، بحران آب و تمرکززدایی اداری در چارچوب یکپارچگی ملی
4. گذار خشونت‌پرهیز، حاکمیت قانون و بازسازی اعتماد اجتماعی`,
        sample_chapter_markdown: `### درآمدی بر نظریه توسعه پایدار فرهنگ‌محور و اقلیم‌نگر

آیا دانش-هنر استراتژی را تنها باید پس از به‌دست‌گرفتن قدرت و تنها برای اداره و هدایت جامعه به کار برد؟ یا در راه مبارزهٔ به‌دست‌آوردن قدرت هم می‌توان آن را به کار گرفت؟ آیا دانش-هنر مدرن استراتژی می‌تواند در راهیابی آیندهٔ ایران کمک کند؟ و چگونه می‌توان جامعهٔ مطلوب-ممکن آیندهٔ ایران را تعریف کرد؟`,
        geo_acquisition_links: {
          iran: [],
          international: [
            { platform: 'Azad Book', url: 'https://www.azadbook.com', label: 'نشر کتاب آزاد (AzadBook.com)' },
          ],
        },
      },
      {
        id: 'bt400000-0000-0000-0000-000000000002',
        books_id: 'b4000000-0000-0000-0000-000000000001',
        languages_code: 'fr-FR',
        title: 'L’Iran : Sortir de l’impasse',
        subtitle: 'Théorie de stratégie politique du développement durable axé sur la culture et le climat',
        publisher_name: 'Éditions Azad Book',
        publication_city: 'International',
        synopsis:
          'Formulation d’une stratégie politique globale pour sortir l’Iran de ses impasses institutionnelles et écologiques (Éditions Azad Book), fondée sur un développement durable respectueux de la géographie climatique et de la matrice culturelle iranienne.',
        geo_acquisition_links: {
          iran: [],
          international: [
            { platform: 'Azad Book', url: 'https://www.azadbook.com', label: 'Éditions Azad Book (AzadBook.com)' },
          ],
        },
      },
      {
        id: 'bt400000-0000-0000-0000-000000000003',
        books_id: 'b4000000-0000-0000-0000-000000000001',
        languages_code: 'en-GB',
        title: 'Iran: Way Out of the Deadlock',
        subtitle: 'A Political Strategy Theory of Culture-Centered and Climate-Conscious Sustainable Development',
        publisher_name: 'Azad Book Publishing',
        publication_city: 'International',
        synopsis:
          'A comprehensive political strategy framework (Azad Book Publishing) addressing how the modern science-art of strategy can define a desirable, achievable future for Iran through culture-centered and climate-conscious sustainable development.',
        geo_acquisition_links: {
          iran: [],
          international: [
            { platform: 'Azad Book', url: 'https://www.azadbook.com', label: 'Azad Book Publishing (AzadBook.com)' },
          ],
        },
      },
    ],
  },

  // 2. درس‌گفتارهایی پیرامون مبانی پایه‌ای آموزه‌های ژاک لاکان (درس‌گفتارهای اول — نشر نشانه)
  {
    id: 'b4000000-0000-0000-0000-000000000002',
    slug: 'lacan-foundational-lectures-1',
    isbn_13: '978-622-6674-23-2',
    publication_year: 2020,
    page_count: 232,
    pillar: 'psychoanalysis',
    genre_key: 'psychoanalysis',
    cover_image_url: '/images/books/lacan-foundational-lectures-1/front.webp',
    back_cover_url: '/images/books/lacan-foundational-lectures-1/back.webp',
    spine_image_url: '/images/books/lacan-foundational-lectures-1/spine-bg.webp',
    has_real_spine: false,
    editorial_role: 'author',
    editorial_role_label: {
      fa: 'درس‌گفتارها و نقاشی روی جلد: دکتر حسن مکارمی • گردآوری: دکتر نرگس شریف‌زاده',
      fr: 'Séminaires & peinture de couverture : Dr Hassan Makaremi • Éd. Dr Narges Sharifzadeh',
      en: 'Lectures & Cover Painting: Dr. Hassan Makaremi • Compiled by Dr. Narges Sharifzadeh',
    },
    order_index: 4,
    status: 'published',
    created_at: '2020-05-01T00:00:00Z',
    translations: [
      {
        id: 'bt400000-0000-0000-0000-000000000011',
        books_id: 'b4000000-0000-0000-0000-000000000002',
        languages_code: 'fa-IR',
        title: 'درس‌گفتارهایی پیرامون مبانی پایه‌ای آموزه‌های ژاک لاکان',
        subtitle: 'درس‌گفتارهای نخست • گردآوری و تنظیم: دکتر نرگس شریف‌زاده (کارگروه گسترش آموزه‌های لکانی)',
        publisher_name: 'انتشارات نشانه',
        publication_city: 'تهران',
        synopsis:
          'مجموعه درس‌گفتارهای بنیادین دکتر حسن مکارمی (حاصل ۲۵ سال آموزش و بالین روان‌کاوی در زبان‌های گوناگون و برگردان آموزه‌های ژاک لاکان به زبان فرهنگی شنوندگان فارسی‌زبان)؛ تبیین نظام مفهومی لکان با بهره‌گیری از غنای زبان و فرهنگ فارسی همراه با حفظ لحن شفاهی تدریس و نقاشی روی جلد اثر دکتر مکارمی.',
        table_of_contents_markdown: `1. بازگشت لکان به فروید: ناخودآگاه به مثابه دستگاه زبان
2. مرحله آینه و تکوین من (Moi) در ساحت خیالی
3. زنجیره دلالت، استعاره پدری و دال نام پدر
4. سه ساحت خیالی، نمادین و واقعی و گره برومه‌ای`,
        sample_chapter_markdown: `### گفتار نخست: چرا ناخودآگاه همچون زبان ساختار یافته است؟

ژاک لکان با پیوند زدن کشف فروید به زبان‌شناسی ساختاری سوسور و یاکوبسن نشان داد که لغزش کلام، رؤیا و نشانه بالینی نه اموری تصادفی، بلکه صورت‌بندی‌های دقیق زبانی بر محور استعاره و مجاز هستند.`,
        geo_acquisition_links: {
          iran: [{ platform: 'نشر نشانه', url: 'https://taaghche.com', label: 'انتشارات نشانه (تهران)' }],
          international: [],
        },
      },
      {
        id: 'bt400000-0000-0000-0000-000000000012',
        books_id: 'b4000000-0000-0000-0000-000000000002',
        languages_code: 'fr-FR',
        title: 'Conférences sur les fondements de l’enseignement de Jacques Lacan',
        subtitle: 'Séminaires I • Recueillis par le Dr Narges Sharifzadeh (Groupe d’études lacaniennes)',
        publisher_name: 'Éditions Neshaneh',
        publication_city: 'Téhéran',
        synopsis:
          'Premier volume des séminaires d’introduction clinique du Dr Hassan Makaremi consacrés aux concepts fondamentaux de Jacques Lacan : le stade du miroir, le signifiant, la métaphore paternelle, l’objet a et la triade Réel-Symbolique-Imaginaire.',
        geo_acquisition_links: { iran: [], international: [] },
      },
      {
        id: 'bt400000-0000-0000-0000-000000000013',
        books_id: 'b4000000-0000-0000-0000-000000000002',
        languages_code: 'en-GB',
        title: 'Lectures on the Foundational Teachings of Jacques Lacan',
        subtitle: 'First Seminar Series • Compiled by Dr. Narges Sharifzadeh',
        publisher_name: 'Neshaneh Publishing',
        publication_city: 'Tehran',
        synopsis:
          'Foundational seminar series by Dr. Hassan Makaremi elucidating Jacques Lacan’s core clinical architecture in Persian: the Mirror Stage, Signifier & Signified, Name-of-the-Father, objet petit a, and the RSI registers.',
        geo_acquisition_links: { iran: [], international: [] },
      },
    ],
  },

  // 3. شرحی بر تلویزیون لکان: درس‌گفتارهای دوم (نشر نشانه)
  {
    id: 'b4000000-0000-0000-0000-000000000003',
    slug: 'commentary-on-lacan-television-2',
    isbn_13: '978-622-6674-52-2',
    publication_year: 2021,
    page_count: 248,
    pillar: 'psychoanalysis',
    genre_key: 'psychoanalysis',
    cover_image_url: '/images/books/commentary-on-lacan-television-2/front.webp',
    back_cover_url: '/images/books/commentary-on-lacan-television-2/back.webp',
    spine_image_url: '/images/books/commentary-on-lacan-television-2/spine-bg.webp',
    has_real_spine: false,
    editorial_role: 'author',
    editorial_role_label: {
      fa: 'درس‌گفتارهای دکتر حسن مکارمی • با همکاری دکتر نرگس شریف‌زاده و دکتر مهدی خوریانیان',
      fr: 'Séminaires du Dr Hassan Makaremi • Avec Dr N. Sharifzadeh & Dr M. Khourianian',
      en: 'Seminars by Dr. Hassan Makaremi • With Dr. N. Sharifzadeh & Dr. M. Khourianian',
    },
    order_index: 5,
    status: 'published',
    created_at: '2021-04-15T00:00:00Z',
    translations: [
      {
        id: 'bt400000-0000-0000-0000-000000000021',
        books_id: 'b4000000-0000-0000-0000-000000000003',
        languages_code: 'fa-IR',
        title: 'شرحی بر تلویزیون لکان: درس‌گفتارهای دوم',
        subtitle: 'کاری از گروه گسترش آموزه‌های لکانی (دکتر نرگس شریف‌زاده، دکتر مهدی خوریانیان)',
        publisher_name: 'انتشارات نشانه',
        publication_city: 'تهران',
        synopsis:
          'واکاوی بندبه‌بند و شرح بالینی-فلسفی متن فشرده و نامدار «تلویزیون» (۱۹۷۳) ژاک لکان بر پایهٔ درس‌گفتارهای دوم دکتر حسن مکارمی (محصول کارگروه گسترش آموزه‌های لکانی، با گردآوری دکتر نرگس شریف‌زاده و ویراستاری علمی و ادبی دکتر مهدی خوریانیان)؛ شکل‌گرفته در پی نایاب شدن نسخهٔ دوزبانهٔ «تلویزیون» برای خوانش عمیق حقیقت، نیمه‌گفتن، عواطف و اخلاق روان‌کاوی.',
        table_of_contents_markdown: `1. همیشه حقیقت را نمی‌توان تمام‌وکمال گفت: منطق نیمه‌گفتن (Mi-dire)
2. ناخودآگاه، تن و عواطف از دیدگاه لکان در تلویزیون
3. چهار گفتمان (سرور، دانشگاه، هیستریک، تحلیل‌گر) و گفتمان سرمایه‌داری
4. اخلاق روان‌کاوی در مواجهه با امر واقعی`,
        sample_chapter_markdown: `### همیشه حقیقت را نیمه‌بیان می‌گویم

لکان کتاب «تلویزیون» را با جمله‌ای تکان‌دهنده آغاز می‌کند: «من همیشه حقیقت را می‌گویم: نه تمام آن را، چرا که گفتن تمام حقیقت ناممکن است؛ واژگان برای آن کم می‌آیند. از رهگذر همین ناممکنی است که حقیقت به امر واقعی پیوند می‌خورد.»`,
        geo_acquisition_links: {
          iran: [{ platform: 'نشر نشانه', url: 'https://taaghche.com', label: 'انتشارات نشانه (چاپ دوم)' }],
          international: [],
        },
      },
      {
        id: 'bt400000-0000-0000-0000-000000000022',
        books_id: 'b4000000-0000-0000-0000-000000000003',
        languages_code: 'fr-FR',
        title: 'Commentaire sur Télévision de Jacques Lacan : Séminaires II',
        subtitle: 'Groupe pour le rayonnement de l’enseignement lacanien (Dr N. Sharifzadeh, Dr M. Khourianian)',
        publisher_name: 'Éditions Neshaneh',
        publication_city: 'Téhéran',
        synopsis:
          'Exégèse clinique et théorique détaillée de « Télévision » (1973) de Jacques Lacan par le Dr Hassan Makaremi : le mi-dire de la vérité, les affects, les quatre discours et l’éthique psychanalytique.',
        geo_acquisition_links: { iran: [], international: [] },
      },
      {
        id: 'bt400000-0000-0000-0000-000000000023',
        books_id: 'b4000000-0000-0000-0000-000000000003',
        languages_code: 'en-GB',
        title: 'Commentary on Lacan’s Television: Second Seminar Series',
        subtitle: 'Working Group for Lacanian Teachings (Dr. N. Sharifzadeh & Dr. M. Khourianian)',
        publisher_name: 'Neshaneh Publishing',
        publication_city: 'Tehran',
        synopsis:
          'Close clinical and philosophical reading of Jacques Lacan’s 1973 text Television, based on Dr. Hassan Makaremi’s second seminar series on truth as half-saying (mi-dire), affect, and the four discourses.',
        geo_acquisition_links: { iran: [], international: [] },
      },
    ],
  },

  // 4. یک روان‌کاو مکتب لکان چگونه کار می‌کند: درس‌گفتارهای سوم (نشر نشانه)
  {
    id: 'b4000000-0000-0000-0000-000000000004',
    slug: 'how-a-lacanian-psychoanalyst-works-3',
    isbn_13: '978-622-6674-71-3',
    publication_year: 2023,
    page_count: 224,
    pillar: 'psychoanalysis',
    genre_key: 'psychoanalysis',
    cover_image_url: '/images/books/how-a-lacanian-psychoanalyst-works-3/front.webp',
    back_cover_url: '/images/books/how-a-lacanian-psychoanalyst-works-3/back.webp',
    spine_image_url: '/images/books/how-a-lacanian-psychoanalyst-works-3/spine-bg.webp',
    has_real_spine: false,
    editorial_role: 'author',
    editorial_role_label: {
      fa: 'درس‌گفتارها و خوشنویسی جلد: دکتر حسن مکارمی • به اهتمام پریس تنظیفی',
      fr: 'Séminaires & calligraphie : Dr Hassan Makaremi • Édité par Paris Tanzifi',
      en: 'Lectures & Cover Calligraphy: Dr. Hassan Makaremi • Edited by Paris Tanzifi',
    },
    order_index: 6,
    status: 'published',
    created_at: '2023-02-10T00:00:00Z',
    translations: [
      {
        id: 'bt400000-0000-0000-0000-000000000031',
        books_id: 'b4000000-0000-0000-0000-000000000004',
        languages_code: 'fa-IR',
        title: 'یک روان‌کاو مکتب لکان چگونه کار می‌کند: درس‌گفتارهای سوم',
        subtitle: 'به اهتمام پریس تنظیفی • خوشنویسی روی جلد اثر دکتر حسن مکارمی',
        publisher_name: 'انتشارات نشانه',
        publication_city: 'تهران',
        synopsis:
          'سومین دفتر از درس‌گفتارهای بالینی دکتر حسن مکارمی (به اهتمام پریس تنظیفی، با خوشنویسی روی جلد اثر دکتر مکارمی): شکل‌گرفته از یک سخنرانی و مقالهٔ عمومی دربارهٔ شیوهٔ کار روان‌کاو لکانی و سپس خوانش درس‌های نخست «سمینار یک لکان» (مروری بر نوشته‌های بالینی فروید) با محوریت مفاهیم بنیادین «انتقال»، «انتقال متقابل»، «مقاومت» و «دفاع»، به همراه شش سال تجربهٔ نظارت بالینی (سوپرویژن) فردی و گروهی و متن کامل کارگاه آموزشی بیست‌ساعته.',
        table_of_contents_markdown: `1. درآمد: یک روان‌کاو مکتب لکان چگونه کار می‌کند؟
2. خوانش درس‌های نخست سمینار یک لکان (مرور نوشته‌های بالینی فروید)
3. مفاهیم پایهٔ بالین: انتقال، انتقال متقابل، مقاومت و دفاع
4. شش سال تجربه و نتایج نظارت‌های بالینی فردی و گروهی
5. متن مکتوب کارگاه آموزشی بیست‌ساعتهٔ دوره‌ای`,
        sample_chapter_markdown: `### برگرفته از پشت جلد کتاب

نخست یک سخنرانی بود، سپس به مقاله‌ای عمومی در مورد نحوهٔ کار یک روان‌کاو لکانی تبدیل شد. در پیِ آن با همکارانم در ایران تصمیم گرفتیم چند درس نخست «سمینار یک لکان» را بخوانیم که مروری بر نوشته‌های بالینی فروید است. در این درس‌ها سخن از مفاهیم بسیار اساسیِ کار روان‌کاوی مانند «انتقال»، «انتقال متقابل»، «مقاومت» و «دفاع» است؛ سپس ظرف شش سال تجربیات و نتایج نظارت‌های بالینی فردی و گروهی و در انتها متن کارگاه آموزشی بیست‌ساعته را نیز مکتوب کردیم.`,
        geo_acquisition_links: {
          iran: [{ platform: 'نشر نشانه', url: 'https://taaghche.com', label: 'انتشارات نشانه (تهران)' }],
          international: [],
        },
      },
      {
        id: 'bt400000-0000-0000-0000-000000000032',
        books_id: 'b4000000-0000-0000-0000-000000000004',
        languages_code: 'fr-FR',
        title: 'Comment travaille un psychanalyste lacanien : Séminaires III',
        subtitle: 'Édité par Paris Tanzifi • Calligraphie de couverture par le Dr Hassan Makaremi',
        publisher_name: 'Éditions Neshaneh',
        publication_city: 'Téhéran',
        synopsis:
          'Troisième cycle des séminaires cliniques du Dr Hassan Makaremi (Éditions Neshaneh) : né d’une conférence puis d’une lecture des premières leçons du Séminaire I de Lacan sur les écrits techniques de Freud (transfert, contre-transfert, résistance et défense), enrichi de six années de supervisions cliniques et d’un atelier intensif de vingt heures.',
        geo_acquisition_links: { iran: [], international: [] },
      },
      {
        id: 'bt400000-0000-0000-0000-000000000033',
        books_id: 'b4000000-0000-0000-0000-000000000004',
        languages_code: 'en-GB',
        title: 'How a Lacanian Psychoanalyst Works: Third Seminar Series',
        subtitle: 'Edited by Paris Tanzifi • Cover Calligraphy by Dr. Hassan Makaremi',
        publisher_name: 'Neshaneh Publishing',
        publication_city: 'Tehran',
        synopsis:
          'Third clinical seminar volume by Dr. Hassan Makaremi (Neshaneh Publishing), evolving from an introductory lecture into a close reading of the opening lessons of Lacan’s Seminar I on Freud’s technical papers—transference, counter-transference, resistance, and defense—together with six years of clinical supervisions and a 20-hour training workshop.',
        geo_acquisition_links: { iran: [], international: [] },
      },
    ],
  },

  // 5. درآمدی بر خوانش لاکان — جلد ۱ (ژوئل دُر — سرپرستی علمی و نقاشی جلد دکتر مکارمی)
  {
    id: 'b4000000-0000-0000-0000-000000000005',
    slug: 'intro-to-reading-lacan-vol1-dor',
    isbn_13: '978-622-6674-15-7',
    publication_year: 2020,
    page_count: 312,
    pillar: 'psychoanalysis',
    genre_key: 'psychoanalysis',
    cover_image_url: '/images/books/intro-to-reading-lacan-vol1-dor/front.webp',
    back_cover_url: '/images/books/intro-to-reading-lacan-vol1-dor/back.webp',
    spine_image_url: '/images/books/intro-to-reading-lacan-vol1-dor/spine-bg.webp',
    has_real_spine: false,
    editorial_role: 'series_director',
    original_author_name: 'Joël Dor',
    editorial_role_label: {
      fa: 'اثر ژوئل دُر • ترجمه دکتر مهدی خوریانیان • سرپرست علمی کارگروه لکانی و نقاش جلد: دکتر حسن مکارمی',
      fr: 'Joël Dor • Trad. Dr M. Khourianian • Direction scientifique & peinture : Dr Hassan Makaremi',
      en: 'By Joël Dor • Trans. Dr. M. Khourianian • Scientific Director & Cover Art: Dr. Hassan Makaremi',
    },
    order_index: 7,
    status: 'published',
    created_at: '2020-02-01T00:00:00Z',
    translations: [
      {
        id: 'bt400000-0000-0000-0000-000000000041',
        books_id: 'b4000000-0000-0000-0000-000000000005',
        languages_code: 'fa-IR',
        title: 'درآمدی بر خوانش لاکان: ناخودآگاه همانند دستگاه زبان ساختار می‌یابد (بخش نخست)',
        subtitle: 'نویسنده: ژوئل دُر • مترجم: دکتر مهدی خوریانیان • سرپرست کارگروه گسترش آموزه‌های لکانی و نقاش جلد: دکتر حسن مکارمی',
        publisher_name: 'انتشارات نشانه',
        publication_city: 'تهران',
        synopsis:
          'برگردان فارسی جلد نخست کتاب مرجع و کلاسیک ژوئل دُر (Introduction à la lecture de Lacan) در کارگروه گسترش آموزه‌های لکانی به سرپرستی علمی دکتر حسن مکارمی و با نقاشی روی جلد اثر ایشان؛ شرح نظام‌مند تقدم دال، استعاره و مجاز، نقطه دوخت معنا، استعاره نام پدر و شکاف سوژه.',
        geo_acquisition_links: {
          iran: [{ platform: 'نشر نشانه', url: 'https://taaghche.com', label: 'انتشارات نشانه (تهران)' }],
          international: [],
        },
      },
      {
        id: 'bt400000-0000-0000-0000-000000000042',
        books_id: 'b4000000-0000-0000-0000-000000000005',
        languages_code: 'fr-FR',
        title: 'Introduction à la lecture de Lacan, Tome 1 : L’inconscient structuré comme un langage',
        subtitle: 'Joël Dor • Traduction persane sous la direction scientifique du Dr Hassan Makaremi (Peinture de couverture du Dr Makaremi)',
        publisher_name: 'Éditions Neshaneh',
        publication_city: 'Téhéran',
        synopsis:
          'Édition persane du premier tome de l’ouvrage classique de Joël Dor, traduite par le Dr Mehdi Khourianian au sein du Groupe d’études lacaniennes dirigé par le Dr Hassan Makaremi, illustrée en couverture d’une œuvre originale du Dr Makaremi.',
        geo_acquisition_links: { iran: [], international: [] },
      },
      {
        id: 'bt400000-0000-0000-0000-000000000043',
        books_id: 'b4000000-0000-0000-0000-000000000005',
        languages_code: 'en-GB',
        title: 'Introduction to the Reading of Lacan, Vol. 1: The Unconscious Structured Like a Language',
        subtitle: 'Joël Dor • Persian Edition Directed by Dr. Hassan Makaremi (Cover Painting by Dr. Makaremi)',
        publisher_name: 'Neshaneh Publishing',
        publication_city: 'Tehran',
        synopsis:
          'Persian translation of Joël Dor’s classic reference work by Dr. Mehdi Khourianian, produced under the scientific supervision of Dr. Hassan Makaremi with original cover art by Dr. Makaremi.',
        geo_acquisition_links: { iran: [], international: [] },
      },
    ],
  },

  // 6. درآمدی بر خوانش لاکان — بخش دوم و سوم (ژوئل دُر — سرپرستی علمی و نقاشی جلد دکتر مکارمی + عطف واقعی)
  {
    id: 'b4000000-0000-0000-0000-000000000006',
    slug: 'intro-to-reading-lacan-vol2-dor',
    isbn_13: '978-622-6674-24-9',
    publication_year: 2021,
    page_count: 340,
    pillar: 'psychoanalysis',
    genre_key: 'psychoanalysis',
    cover_image_url: '/images/books/intro-to-reading-lacan-vol2-dor/front.webp',
    back_cover_url: '/images/books/intro-to-reading-lacan-vol2-dor/back.webp',
    spine_image_url: '/images/books/intro-to-reading-lacan-vol2-dor/spine-bg.webp',
    has_real_spine: false,
    editorial_role: 'series_director',
    original_author_name: 'Joël Dor',
    editorial_role_label: {
      fa: 'اثر ژوئل دُر • ترجمه دکتر مهدی خوریانیان • سرپرست علمی کارگروه لکانی و نقاش جلد: دکتر حسن مکارمی',
      fr: 'Joël Dor • Trad. Dr M. Khourianian • Direction scientifique & peinture : Dr Hassan Makaremi',
      en: 'By Joël Dor • Trans. Dr. M. Khourianian • Scientific Director & Cover Art: Dr. Hassan Makaremi',
    },
    order_index: 8,
    status: 'published',
    created_at: '2021-01-15T00:00:00Z',
    translations: [
      {
        id: 'bt400000-0000-0000-0000-000000000051',
        books_id: 'b4000000-0000-0000-0000-000000000006',
        languages_code: 'fa-IR',
        title: 'درآمدی بر خوانش لاکان: ناخودآگاه همانند دستگاه زبان ساختار می‌یابد (بخش دوم و سوم)',
        subtitle: 'نویسنده: ژوئل دُر • مترجم: دکتر مهدی خوریانیان • سرپرست کارگروه گسترش آموزه‌های لکانی و نقاش جلد: دکتر حسن مکارمی',
        publisher_name: 'انتشارات نشانه',
        publication_city: 'تهران',
        synopsis:
          'بخش دوم و سوم کتاب مرجع ژوئل دُر به سرپرستی علمی دکتر حسن مکارمی در کارگروه گسترش آموزه‌های لکانی (چاپ سوم نشر نشانه با نقاشی روی جلد از دکتر مکارمی)؛ کاوش عمیق در گراف میل، دیالکتیک نیاز، تقاضا و میل، بیگانگی و جدایی (Aliénation et Séparation)، و منطق فانتسم در ساختار سوژه.',
        geo_acquisition_links: {
          iran: [{ platform: 'نشر نشانه', url: 'https://taaghche.com', label: 'انتشارات نشانه (چاپ سوم)' }],
          international: [],
        },
      },
      {
        id: 'bt400000-0000-0000-0000-000000000052',
        books_id: 'b4000000-0000-0000-0000-000000000006',
        languages_code: 'fr-FR',
        title: 'Introduction à la lecture de Lacan, Parties II & III : La structure du sujet',
        subtitle: 'Joël Dor • Direction scientifique & peinture de couverture : Dr Hassan Makaremi',
        publisher_name: 'Éditions Neshaneh',
        publication_city: 'Téhéran',
        synopsis:
          'Deuxième et troisième parties de l’Introduction à la lecture de Lacan de Joël Dor en persan (graphe du désir, aliénation et séparation, dialectique du besoin, de la demande et du désir), publiées sous la direction scientifique du Dr Hassan Makaremi.',
        geo_acquisition_links: { iran: [], international: [] },
      },
      {
        id: 'bt400000-0000-0000-0000-000000000053',
        books_id: 'b4000000-0000-0000-0000-000000000006',
        languages_code: 'en-GB',
        title: 'Introduction to the Reading of Lacan, Parts II & III: The Structure of the Subject',
        subtitle: 'Joël Dor • Persian Edition Directed by Dr. Hassan Makaremi (Cover Art by Dr. Makaremi)',
        publisher_name: 'Neshaneh Publishing',
        publication_city: 'Tehran',
        synopsis:
          'Parts II and III of Joël Dor’s classic study on the Graph of Desire, alienation and separation, and the dialectic of need, demand, and desire, supervised by Dr. Hassan Makaremi.',
        geo_acquisition_links: { iran: [], international: [] },
      },
    ],
  },

  // 7. ساختار و تشخیص روان‌کاوی — لکان در بالین (ژوئل دُر — سرپرستی علمی و نقاشی جلد دکتر مکارمی)
  {
    id: 'b4000000-0000-0000-0000-000000000007',
    slug: 'structure-and-psychoanalytic-diagnosis-dor',
    isbn_13: null,
    publication_year: 2021,
    page_count: 260,
    pillar: 'psychoanalysis',
    genre_key: 'psychoanalysis',
    cover_image_url: '/images/books/structure-and-psychoanalytic-diagnosis-dor/front.webp',
    back_cover_url: null,
    spine_image_url: '/images/books/structure-and-psychoanalytic-diagnosis-dor/spine-bg.webp',
    has_real_spine: false,
    editorial_role: 'series_director',
    original_author_name: 'Joël Dor',
    editorial_role_label: {
      fa: 'اثر ژوئل دُر • ترجمه دکتر مهدی خوریانیان • سرپرست علمی کارگروه لکانی و نقاش جلد: دکتر حسن مکارمی',
      fr: 'Joël Dor • Trad. Dr M. Khourianian • Direction scientifique & peinture : Dr Hassan Makaremi',
      en: 'By Joël Dor • Trans. Dr. M. Khourianian • Scientific Director & Cover Art: Dr. Hassan Makaremi',
    },
    order_index: 9,
    status: 'published',
    created_at: '2021-09-01T00:00:00Z',
    translations: [
      {
        id: 'bt400000-0000-0000-0000-000000000061',
        books_id: 'b4000000-0000-0000-0000-000000000007',
        languages_code: 'fa-IR',
        title: 'ساختار و تشخیص روان‌کاوی (لکان در بالین)',
        subtitle: 'نویسنده: ژوئل دُر • مترجم: دکتر مهدی خوریانیان • سرپرست کارگروه گسترش آموزه‌های لکانی و نقاش جلد: دکتر حسن مکارمی',
        publisher_name: 'انتشارات نشانه',
        publication_city: 'تهران',
        synopsis:
          'ترجمه کتاب کلیدی «ساختار و انحراف‌ها / تشخیص بالینی روان‌کاوانه» اثر ژوئل دُر در کارگروه گسترش آموزه‌های لکانی به سرپرستی دکتر حسن مکارمی و با نقاشی روی جلد از آثار ایشان؛ تبیین تمایز بنیادین میان نشانه‌شناسی روان‌پزشکی و تشخیص ساختاری در بالین لکانی (هیستری، وسواس، فوبیا، انحراف و روان‌پریشی).',
        geo_acquisition_links: {
          iran: [{ platform: 'نشر نشانه', url: 'https://taaghche.com', label: 'انتشارات نشانه (تهران)' }],
          international: [],
        },
      },
      {
        id: 'bt400000-0000-0000-0000-000000000062',
        books_id: 'b4000000-0000-0000-0000-000000000007',
        languages_code: 'fr-FR',
        title: 'Structure et perversions / Diagnostic psychanalytique (Lacan dans la clinique)',
        subtitle: 'Joël Dor • Direction scientifique & peinture de couverture : Dr Hassan Makaremi',
        publisher_name: 'Éditions Neshaneh',
        publication_city: 'Téhéran',
        synopsis:
          'Ouvrage clinique de référence de Joël Dor sur le diagnostic structural en psychanalyse lacanienne (névrose hystérique, névrose obsessionnelle, perversion et psychose), traduit sous la direction scientifique du Dr Hassan Makaremi.',
        geo_acquisition_links: { iran: [], international: [] },
      },
      {
        id: 'bt400000-0000-0000-0000-000000000063',
        books_id: 'b4000000-0000-0000-0000-000000000007',
        languages_code: 'en-GB',
        title: 'Structure and Psychoanalytic Diagnosis (Lacan in the Clinic)',
        subtitle: 'Joël Dor • Persian Edition Directed by Dr. Hassan Makaremi (Cover Art by Dr. Makaremi)',
        publisher_name: 'Neshaneh Publishing',
        publication_city: 'Tehran',
        synopsis:
          'Joël Dor’s clinical treatise on Lacanian structural diagnosis across hysteria, obsessional neurosis, perversion, and psychosis, published in Persian under Dr. Hassan Makaremi’s scientific supervision.',
        geo_acquisition_links: { iran: [], international: [] },
      },
    ],
  },

  // 8. ادیپ: مهم‌ترین مفهوم روان‌کاوی (خوان داوید نازیو — سرپرستی علمی و نقاشی جلد دکتر مکارمی)
  {
    id: 'b4000000-0000-0000-0000-000000000008',
    slug: 'oedipus-most-important-concept-nasio',
    isbn_13: '978-964-5965-21-9',
    publication_year: 2020,
    page_count: 210,
    pillar: 'psychoanalysis',
    genre_key: 'psychoanalysis',
    cover_image_url: '/images/books/oedipus-most-important-concept-nasio/front.webp',
    back_cover_url: '/images/books/oedipus-most-important-concept-nasio/back.webp',
    spine_image_url: '/images/books/oedipus-most-important-concept-nasio/spine-bg.webp',
    has_real_spine: false,
    editorial_role: 'series_director',
    original_author_name: 'Juan-David Nasio',
    editorial_role_label: {
      fa: 'اثر خوان داوید نازیو • ترجمه دکتر مهدی خوریانیان • سرپرست کارگروه لکانی و نقاش جلد: دکتر حسن مکارمی',
      fr: 'Juan-David Nasio • Trad. Dr M. Khourianian • Direction scientifique & peinture : Dr Hassan Makaremi',
      en: 'By Juan-David Nasio • Trans. Dr. M. Khourianian • Scientific Director & Cover Art: Dr. Hassan Makaremi',
    },
    order_index: 10,
    status: 'published',
    created_at: '2020-11-01T00:00:00Z',
    translations: [
      {
        id: 'bt400000-0000-0000-0000-000000000071',
        books_id: 'b4000000-0000-0000-0000-000000000008',
        languages_code: 'fa-IR',
        title: 'ادیپ: مهم‌ترین مفهوم روان‌کاوی',
        subtitle: 'نویسنده: خوان داوید نازیو • مترجم: دکتر مهدی خوریانیان • سرپرست کارگروه گسترش آموزه‌های لکانی و نقاش جلد: دکتر حسن مکارمی',
        publisher_name: 'انتشارات نشانه',
        publication_city: 'تهران',
        synopsis:
          'برگردان فارسی اثر روشنگر خوان داوید نازیو (Édipe : Le concept le plus crucial de la psychanalyse) در کارگروه گسترش آموزه‌های لکانی به سرپرستی علمی دکتر حسن مکارمی و با نقاشی روی جلد اثر ایشان؛ بازخوانی فرویدی-لکانی عقده ادیپ و عقده اختگی به مثابه گذرگاه بنیادین شکل‌گیری هویت، میل و قانون نمادین.',
        geo_acquisition_links: {
          iran: [{ platform: 'نشر نشانه', url: 'https://taaghche.com', label: 'انتشارات نشانه (تهران)' }],
          international: [],
        },
      },
      {
        id: 'bt400000-0000-0000-0000-000000000072',
        books_id: 'b4000000-0000-0000-0000-000000000008',
        languages_code: 'fr-FR',
        title: 'Œdipe : Le concept le plus crucial de la psychanalyse',
        subtitle: 'Juan-David Nasio • Direction scientifique & peinture de couverture : Dr Hassan Makaremi',
        publisher_name: 'Éditions Neshaneh',
        publication_city: 'Téhéran',
        synopsis:
          'Édition persane de l’ouvrage majeur de Juan-David Nasio sur le complexe d’Œdipe chez Freud et Lacan, réalisée sous la direction scientifique du Dr Hassan Makaremi avec une peinture originale en couverture.',
        geo_acquisition_links: { iran: [], international: [] },
      },
      {
        id: 'bt400000-0000-0000-0000-000000000073',
        books_id: 'b4000000-0000-0000-0000-000000000008',
        languages_code: 'en-GB',
        title: 'Oedipus: The Most Crucial Concept in Psychoanalysis',
        subtitle: 'Juan-David Nasio • Persian Edition Directed by Dr. Hassan Makaremi (Cover Art by Dr. Makaremi)',
        publisher_name: 'Neshaneh Publishing',
        publication_city: 'Tehran',
        synopsis:
          'Persian edition of Juan-David Nasio’s acclaimed clinical exposition of the Oedipus and castration complexes in Freud and Lacan, supervised by Dr. Hassan Makaremi.',
        geo_acquisition_links: { iran: [], international: [] },
      },
    ],
  },

  // 9. پنج جستار درباره‌ی نظریه‌ی روان‌کاوی لکان (خوان داوید نازیو — سرپرستی علمی و نقاشی جلد دکتر مکارمی)
  {
    id: 'b4000000-0000-0000-0000-000000000009',
    slug: 'five-lectures-on-lacan-theory-nasio',
    isbn_13: '978-622-6674-56-0',
    publication_year: 2022,
    page_count: 240,
    pillar: 'psychoanalysis',
    genre_key: 'psychoanalysis',
    cover_image_url: '/images/books/five-lectures-on-lacan-theory-nasio/front.webp',
    back_cover_url: '/images/books/five-lectures-on-lacan-theory-nasio/back.webp',
    spine_image_url: '/images/books/five-lectures-on-lacan-theory-nasio/spine-bg.webp',
    has_real_spine: false,
    editorial_role: 'series_director',
    original_author_name: 'Juan-David Nasio',
    editorial_role_label: {
      fa: 'اثر خوان داوید نازیو • ترجمه دکتر خوریانیان و دکتر شریف‌زاده • سرپرست علمی و نقاش جلد: دکتر حسن مکارمی',
      fr: 'Juan-David Nasio • Trad. Dr Khourianian & Dr Sharifzadeh • Direction & peinture : Dr Hassan Makaremi',
      en: 'By Juan-David Nasio • Trans. Dr. Khourianian & Dr. Sharifzadeh • Directed by Dr. Hassan Makaremi',
    },
    order_index: 11,
    status: 'published',
    created_at: '2022-05-01T00:00:00Z',
    translations: [
      {
        id: 'bt400000-0000-0000-0000-000000000081',
        books_id: 'b4000000-0000-0000-0000-000000000009',
        languages_code: 'fa-IR',
        title: 'پنج جستار درباره‌ی نظریه‌ی روان‌کاوی لکان',
        subtitle: 'نویسنده: خوان داوید نازیو • مترجمان: دکتر مهدی خوریانیان و دکتر نرگس شریف‌زاده • سرپرست علمی و نقاش جلد: دکتر حسن مکارمی',
        publisher_name: 'انتشارات نشانه',
        publication_city: 'تهران',
        synopsis:
          'ترجمه فارسی کتاب کلاسیک «پنج درس درباره نظریه ژاک لکان» (Cinq leçons sur la théorie de Jacques Lacan) اثر خوان داوید نازیو به سرپرستی علمی دکتر حسن مکارمی و با نقاشی روی جلد از آثار ایشان؛ واکاوی دو ستون اصلی اندیشه لکان یعنی «ناخودآگاه و دال» و «ژوئیسانس و ابژه کوچک a» با بیانی شفاف و بالینی.',
        geo_acquisition_links: {
          iran: [{ platform: 'نشر نشانه', url: 'https://taaghche.com', label: 'انتشارات نشانه (تهران)' }],
          international: [],
        },
      },
      {
        id: 'bt400000-0000-0000-0000-000000000082',
        books_id: 'b4000000-0000-0000-0000-000000000009',
        languages_code: 'fr-FR',
        title: 'Cinq leçons sur la théorie de Jacques Lacan',
        subtitle: 'Juan-David Nasio • Direction scientifique & peinture de couverture : Dr Hassan Makaremi',
        publisher_name: 'Éditions Neshaneh',
        publication_city: 'Téhéran',
        synopsis:
          'Traduction persane de l’ouvrage célèbre de Juan-David Nasio explorant l’inconscient, la répétition, la jouissance, l’objet a et le corps dans la théorie lacanienne, sous la direction scientifique du Dr Hassan Makaremi.',
        geo_acquisition_links: { iran: [], international: [] },
      },
      {
        id: 'bt400000-0000-0000-0000-000000000083',
        books_id: 'b4000000-0000-0000-0000-000000000009',
        languages_code: 'en-GB',
        title: 'Five Lessons on the Psychoanalytic Theory of Jacques Lacan',
        subtitle: 'Juan-David Nasio • Persian Edition Directed by Dr. Hassan Makaremi (Cover Art by Dr. Makaremi)',
        publisher_name: 'Neshaneh Publishing',
        publication_city: 'Tehran',
        synopsis:
          'Persian translation of Juan-David Nasio’s Five Lessons on the Psychoanalytic Theory of Jacques Lacan—covering the unconscious, signifier, jouissance, and objet petit a—supervised by Dr. Hassan Makaremi.',
        geo_acquisition_links: { iran: [], international: [] },
      },
    ],
  },

  // 10. Le cahier d'Aziz (دکتر شورا مکارمی — Gallimard Folio Actuel — آثار پیوسته / میراث دادخواهی خانواده)
  {
    id: 'b4000000-0000-0000-0000-000000000010',
    slug: 'le-cahier-d-aziz-chowra-makaremi',
    isbn_13: '978-2-07-304558-4',
    publication_year: 2024,
    page_count: 288,
    pillar: 'human_rights_dadkhahi',
    genre_key: 'memoir',
    cover_image_url: '/images/books/le-cahier-d-aziz-chowra-makaremi/front.webp',
    back_cover_url: '/images/books/le-cahier-d-aziz-chowra-makaremi/back.webp',
    spine_image_url: '/images/books/le-cahier-d-aziz-chowra-makaremi/spine-bg.webp',
    has_real_spine: false,
    editorial_role: 'related_family_heritage',
    original_author_name: 'Chowra Makaremi',
    editorial_role_label: {
      fa: 'آثار پیوسته / میراث دادخواهی خانواده • نویسنده و مترجم: دکتر شورا مکارمی (Gallimard — Folio Actuel)',
      fr: 'Œuvre associée / Mémoire familiale & Justice transitionnelle • Par Chowra Makaremi (Gallimard Folio Actuel)',
      en: 'Related Work / Family Transitional-Justice Heritage • By Chowra Makaremi (Gallimard Folio Actuel)',
    },
    order_index: 12,
    status: 'published',
    created_at: '2024-11-15T00:00:00Z',
    translations: [
      {
        id: 'bt400000-0000-0000-0000-000000000091',
        books_id: 'b4000000-0000-0000-0000-000000000010',
        languages_code: 'fr-FR',
        title: 'Le cahier d’Aziz : Au cœur de la révolution iranienne 1979–1988',
        subtitle: 'Chowra Makaremi • Traduit du persan, préface inédite • Postface de Christiane Vollaire',
        publisher_name: 'Éditions Gallimard (Collection Folio Actuel)',
        publication_city: 'Paris',
        synopsis:
          'Au cours de l’hiver 2004, Chowra Makaremi découvre un cahier contenant un témoignage écrit par son grand-père, Aziz Zarei, disparu dix ans auparavant. Il y raconte le destin de ses deux filles dans les premières années de la République islamique d’Iran : Fataneh, exécutée en 1982, et Fatemeh Zarei (épouse de Hassan Makaremi et mère de Chowra), tuée lors du massacre des prisonniers politiques de l’été 1988. Cette édition Folio Actuel (Gallimard, 2024) prolonge directement la mémoire documentaire du « Cahier de mémoires 1981–1982 » conservé dans cette bibliothèque.',
        geo_acquisition_links: {
          iran: [],
          international: [
            {
              platform: 'Gallimard / Folio',
              url: 'https://www.folio-lesite.fr/catalogue/le-cahier-daziz/9782073045584',
              label: 'Éditions Gallimard — Folio Actuel',
            },
          ],
        },
      },
      {
        id: 'bt400000-0000-0000-0000-000000000092',
        books_id: 'b4000000-0000-0000-0000-000000000010',
        languages_code: 'fa-IR',
        title: 'دفتر عزیز: در قلب انقلاب ایران (۱۹۷۹–۱۹۸۸) — Le cahier d’Aziz',
        subtitle: 'نویسنده و مترجم از فارسی: دکتر شورا مکارمی • موخره: کریستیان والِر (انتشارات گالیمار — مجموعه Folio Actuel)',
        publisher_name: 'انتشارات گالیمار (Gallimard — Folio Actuel)',
        publication_city: 'پاریس',
        synopsis:
          'اثر مستند و تحسین‌شده دکتر شورا مکارمی (انسان‌شناس و پژوهشگر CNRS و دختر دکتر حسن مکارمی و زنده‌یاد فاطمه زارعی) بر پایه دست‌نوشته پدربزرگش، عزیز زارعی: گواهی تکان‌دهنده سرنوشت دو دختر خانواده — فتانه زارعی (اعدام‌شده در ۱۳۶۱) و فاطمه زارعی (کشته‌شده در کشتار زندانیان سیاسی تابستان ۱۳۶۷) — به انضمام نامه‌های به‌جامانده و پیش‌گفتار جدید در چاپ ۲۰۲۴ انتشارات گالیمار پاریس. این کتاب حلقه پیوسته فرانسوی‌زبان در کنار کتاب «دفتر خاطرات ۱۳۶۱–۱۳۶۰» در میراث دادخواهی خانواده است.',
        geo_acquisition_links: {
          iran: [],
          international: [
            {
              platform: 'Gallimard / Folio',
              url: 'https://www.folio-lesite.fr/catalogue/le-cahier-daziz/9782073045584',
              label: 'نشر گالیمار پاریس (Folio Actuel)',
            },
          ],
        },
      },
      {
        id: 'bt400000-0000-0000-0000-000000000093',
        books_id: 'b4000000-0000-0000-0000-000000000010',
        languages_code: 'en-GB',
        title: 'Aziz’s Notebook: At the Heart of the Iranian Revolution 1979–1988 (Le cahier d’Aziz)',
        subtitle: 'By Chowra Makaremi • Afterword by Christiane Vollaire (Gallimard Folio Actuel)',
        publisher_name: 'Éditions Gallimard (Folio Actuel)',
        publication_city: 'Paris',
        synopsis:
          'Anthropologist Chowra Makaremi translates and contextualizes the clandestine notebook written by her grandfather, Aziz Zarei, chronicling the imprisonment and execution of his daughters Fataneh (1982) and Fatemeh Zarei (1988 massacre of political prisoners in Iran)—an essential companion volume to the family’s transitional-justice archive.',
        geo_acquisition_links: {
          iran: [],
          international: [
            {
              platform: 'Gallimard / Folio',
              url: 'https://www.folio-lesite.fr/catalogue/le-cahier-daziz/9782073045584',
              label: 'Gallimard Folio Actuel (Paris)',
            },
          ],
        },
      },
    ],
  },
];
