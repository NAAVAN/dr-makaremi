import type { Article, Book, Exhibition, Artwork, VideoSpeech, Poem, LacanianGlossaryTerm, Locale } from '@makaremi/shared';

// -----------------------------------------------------------------------------
// Defense-in-Depth: Safe JSON-LD Serialization (Breakout XSS Immunity)
// -----------------------------------------------------------------------------
export function serializeSafeJsonLd(data: unknown): string {
  const json = JSON.stringify(data);
  return json
    .replace(/</g, '\\u003c')
    .replace(/>/g, '\\u003e')
    .replace(/&/g, '\\u0026')
    .replace(/\u2028/g, '\\u2028')
    .replace(/\u2029/g, '\\u2029');
}

// -----------------------------------------------------------------------------
// Master Node: Dr. Hassan Makaremi Person Identity
// -----------------------------------------------------------------------------
export function buildPersonNode(locale: Locale = 'fa') {
  const isFa = locale === 'fa';
  const isFr = locale === 'fr';

  return {
    '@type': 'Person',
    '@id': 'https://makaremi.com/#hassan-makaremi',
    name: 'Hassan Makaremi',
    alternateName: [
      'حسن مکارمی',
      'دکتر حسن مکارمی',
      'Dr. Hassan Makaremi',
      'Dr Hassan Makaremi',
    ],
    givenName: isFa ? 'حسن' : 'Hassan',
    familyName: isFa ? 'مکارمی' : 'Makaremi',
    birthDate: '1950',
    birthPlace: {
      '@type': 'Place',
      name: 'Shiraz, Iran',
      addressCountry: 'IR',
    },
    nationality: [
      { '@type': 'Country', name: 'Iran' },
      { '@type': 'Country', name: 'France' },
    ],
    jobTitle: [
      isFa ? 'روانکاو بالینی لکانی' : isFr ? 'Psychanalyste clinicien lacanien' : 'Clinical Lacanian Psychoanalyst',
      isFa ? 'پژوهشگر مطالعات راهبردی و فرهنگ' : isFr ? 'Chercheur en études stratégiques et culturelles' : 'Researcher in Cultural Strategic Studies',
      isFa ? 'هنرمند نقاش و خوشنویس مدرن' : isFr ? 'Peintre et calligraphe contemporain' : 'Modern Persian Calligrapher and Painter',
      isFa ? 'کنشگر حقوق بشر و دادخواهی' : isFr ? "Défenseur des droits de l'homme" : 'Human Rights Defender',
    ],
    description: isFa
      ? 'روانکاو بالینی لکانی، پژوهشگر دانشگاه سوربن، هنرمند خوشنویس مدرن در موزه مسکو، و عضو هیئت مدیره جامعه دفاع از حقوق بشر در ایران (LDDHI).'
      : isFr
      ? "Psychanalyste clinicien lacanien, chercheur à l'Université de la Sorbonne, artiste calligraphe contemporain et trésorier de la Ligue de défense des droits de l'homme en Iran (LDDHI / FIDH)."
      : 'Clinical Lacanian Psychoanalyst, Sorbonne University Researcher, Modern Calligrapher featured at the Moscow Museum of Modern Calligraphy, and Human Rights Defender.',
    url: 'https://makaremi.com',
    image: 'https://makaremi.com/images/hassan-makaremi-portrait.webp',
    knowsLanguage: ['fa', 'fr', 'en'],
    alumniOf: [
      { '@type': 'CollegeOrUniversity', name: 'Amirkabir University of Technology (Tehran Polytechnic)' },
      { '@type': 'CollegeOrUniversity', name: 'Shiraz University' },
      { '@type': 'CollegeOrUniversity', name: 'University of Sistan and Baluchestan' },
      { '@type': 'CollegeOrUniversity', name: 'École Centrale Paris' },
      { '@type': 'CollegeOrUniversity', name: 'Université de Technologie de Compiègne' },
      { '@type': 'CollegeOrUniversity', name: 'Université Paris Diderot (Paris 7 Medical School)' },
      { '@type': 'CollegeOrUniversity', name: "Centre d'Études Diplomatiques et Stratégiques (CEDS Paris)" },
    ],
    memberOf: [
      { '@type': 'Organization', name: 'League for the Defence of Human Rights in Iran (LDDHI / FIDH)' },
      { '@type': 'Organization', name: 'International Federation for Human Rights (FIDH)' },
      { '@type': 'Organization', name: 'Association of Iranian Psychotherapy Researchers in France' },
      { '@type': 'Organization', name: 'Psychoanalytic Association of the Limousin Region' },
    ],
    hasOccupation: [
      { '@type': 'Occupation', name: 'Clinical Lacanian Psychoanalyst' },
      { '@type': 'Occupation', name: 'Researcher in Cultural and Political Strategy' },
      { '@type': 'Occupation', name: 'Modern Persian Calligrapher and Painter' },
      { '@type': 'Occupation', name: 'Human Rights Defender' },
    ],
    affiliation: [
      { '@type': 'CollegeOrUniversity', name: 'Sorbonne University' },
      { '@type': 'Organization', name: 'League for the Defence of Human Rights in Iran (LDDHI / FIDH)' },
      { '@type': 'Organization', name: 'Association of Iranian Psychotherapy Researchers in France' },
      { '@type': 'Organization', name: 'Psychoanalytic Association of the Limousin Region' },
    ],
    spouse: [
      { '@type': 'Person', name: 'Mina Rad' },
      { '@type': 'Person', name: 'Fatemeh Zarei (1955-1988)' },
    ],
    children: [
      {
        '@type': 'Person',
        name: 'Chowra Makaremi',
        jobTitle: 'Tenured Research Scholar at CNRS (IRIS)',
        sameAs: 'https://booksandideas.net/_Makaremi-Chowra_',
      },
    ],
    sameAs: [
      'https://fa.wikipedia.org/wiki/%D8%AD%D8%B3%D9%86_%D9%85%DA%A9%D8%A7%D8%B1%D9%85%DB%8C',
      'https://makaremi.com',
      'https://www.calligraphy-museum.com/en/participants/hassan_makaremi',
      'https://www.flickr.com/photos/makaremi/',
      'https://t.me/hassan_makaremi',
      'https://booksandideas.net/_Makaremi-Chowra_',
    ],
  };
}

// -----------------------------------------------------------------------------
// WebSite Node with SearchAction
// -----------------------------------------------------------------------------
export function buildWebSiteNode(locale: Locale = 'fa') {
  return {
    '@type': 'WebSite',
    '@id': 'https://makaremi.com/#website',
    url: 'https://makaremi.com',
    name: 'Dr. Hassan Makaremi | دکتر حسن مکارمی',
    description: 'Official Digital Archive, Museum and Research Corpus of Dr. Hassan Makaremi',
    publisher: { '@id': 'https://makaremi.com/#hassan-makaremi' },
    inLanguage: ['fa', 'fr', 'en'],
    potentialAction: {
      '@type': 'SearchAction',
      target: {
        '@type': 'EntryPoint',
        urlTemplate: `https://makaremi.com/${locale}/articles?q={search_term_string}`,
      },
      'query-input': 'required name=search_term_string',
    },
  };
}

// -----------------------------------------------------------------------------
// Book Schema Node (Special workTranslation for Jacques Lacan's Seminar III)
// -----------------------------------------------------------------------------
export function buildBookNode(book: Book, locale: Locale = 'fa') {
  const trans =
    book.translations?.find((t) => t.languages_code.startsWith(locale)) ||
    book.translations?.[0];

  const bookUrl = `https://makaremi.com/${locale}/books/${book.slug}`;
  const isLacanSeminar3 = book.slug === 'lacan-seminar-3-psychoses';

  const baseNode: Record<string, unknown> = {
    '@type': 'Book',
    '@id': `${bookUrl}#book`,
    url: bookUrl,
    name: trans?.title || book.slug,
    alternateName: trans?.subtitle || undefined,
    isbn: book.isbn_13 || undefined,
    numberOfPages: book.page_count || undefined,
    datePublished: book.publication_year ? String(book.publication_year) : undefined,
    publisher: {
      '@type': 'Organization',
      name: trans?.publisher_name || 'Publisher',
    },
    inLanguage: locale,
    genre: book.pillar,
    description: trans?.synopsis || undefined,
    isPartOf: { '@id': 'https://makaremi.com/#website' },
  };

  if (book.cover_image_url) {
    baseNode.image = book.cover_image_url.startsWith('http')
      ? book.cover_image_url
      : `https://makaremi.com${book.cover_image_url}`;
  }

  if (isLacanSeminar3 || book.editorial_role === 'translator') {
    baseNode.workTranslation = {
      '@type': 'Book',
      name: isLacanSeminar3 ? 'Le Séminaire, Livre III : Les Psychoses' : (trans?.title || book.slug),
      author: {
        '@type': 'Person',
        name: book.original_author_name || 'Jacques Lacan',
      },
      inLanguage: 'fr',
    };
    baseNode.translator = { '@id': 'https://makaremi.com/#hassan-makaremi' };
  } else if (book.editorial_role === 'series_director') {
    baseNode.author = {
      '@type': 'Person',
      name: book.original_author_name || 'Author',
    };
    baseNode.editor = { '@id': 'https://makaremi.com/#hassan-makaremi' };
    baseNode.illustrator = { '@id': 'https://makaremi.com/#hassan-makaremi' };
  } else if (book.editorial_role === 'related_family_heritage') {
    baseNode.author = {
      '@type': 'Person',
      name: book.original_author_name || 'Chowra Makaremi',
      sameAs: 'https://booksandideas.net/_Makaremi-Chowra_',
    };
  } else {
    baseNode.author = { '@id': 'https://makaremi.com/#hassan-makaremi' };
  }

  return baseNode;
}

// -----------------------------------------------------------------------------
// ScholarlyArticle Node (With Cryptographic SHA-256 Digest & CNRS Citation)
// -----------------------------------------------------------------------------
export function buildArticleNode(article: Article, locale: Locale = 'fa') {
  const trans =
    article.translations?.find((t) => t.languages_code.startsWith(locale)) ||
    article.translations?.[0];

  const pillarSlug = article.pillar === 'psychoanalysis'
    ? (locale === 'fr' ? 'psychanalyse' : 'psychoanalysis')
    : article.pillar === 'art_calligraphy'
    ? 'art'
    : article.pillar === 'cultural_strategy'
    ? 'strategy'
    : 'human-rights';

  const articleUrl = `https://makaremi.com/${locale}/${pillarSlug}/articles/${article.slug}`;

  const pdfAbsoluteUrl = article.pdf_url
    ? article.pdf_url.startsWith('http')
      ? article.pdf_url
      : `https://makaremi.com${article.pdf_url.startsWith('/') ? article.pdf_url : `/${article.pdf_url}`}`
    : undefined;

  return {
    '@type': 'ScholarlyArticle',
    '@id': `${articleUrl}#article`,
    url: articleUrl,
    headline: trans?.title || article.slug,
    alternativeHeadline: trans?.subtitle || trans?.executive_summary || undefined,
    abstract: trans?.executive_summary || undefined,
    author: { '@id': 'https://makaremi.com/#hassan-makaremi' },
    publisher: { '@id': 'https://makaremi.com/#hassan-makaremi' },
    datePublished: article.published_at || article.created_at,
    dateModified: article.updated_at || article.published_at || article.created_at,
    inLanguage: locale,
    articleSection: article.pillar,
    wordCount: article.word_count || undefined,
    timeRequired: article.reading_time_minutes ? `PT${article.reading_time_minutes}M` : undefined,
    keywords:
      article.tags && article.tags.length > 0
        ? article.tags.join(', ')
        : article.categories && article.categories.length > 0
          ? article.categories.join(', ')
          : undefined,
    ...(pdfAbsoluteUrl
      ? {
          encoding: {
            '@type': 'MediaObject',
            contentUrl: pdfAbsoluteUrl,
            encodingFormat: 'application/pdf',
          },
        }
      : {}),
    identifier: {
      '@type': 'PropertyValue',
      propertyID: 'SHA-256',
      value: article.content_sha256,
    },
    about: [
      { '@type': 'Thing', name: 'Lacanian Psychoanalysis' },
      { '@type': 'Thing', name: 'The Unconscious' },
      { '@type': 'Organization', name: 'CNRS' },
    ],
    isPartOf: { '@id': 'https://makaremi.com/#website' },
  };
}

// -----------------------------------------------------------------------------
// VisualArtwork Node (Calligraphy & Painting)
// -----------------------------------------------------------------------------
export function buildVisualArtworkNode(artwork: Artwork, locale: Locale = 'fa') {
  const trans =
    artwork.translations?.find((t) => t.languages_code.startsWith(locale)) ||
    artwork.translations?.[0];

  const artUrl = `https://makaremi.com/${locale}/gallery?series=${artwork.slug}`;

  return {
    '@type': 'VisualArtwork',
    '@id': `${artUrl}#artwork`,
    url: artUrl,
    name: trans?.title || artwork.slug,
    creator: { '@id': 'https://makaremi.com/#hassan-makaremi' },
    artMedium: artwork.medium || 'Ink and Acrylic on Canvas',
    artform: artwork.artform || 'Modern Persian Calligraphy',
    dateCreated: String(artwork.year || 2002),
    image: artwork.image_url || undefined,
    description: trans?.description_markdown?.slice(0, 200) || undefined,
    isPartOf: { '@id': 'https://makaremi.com/#website' },
  };
}

// -----------------------------------------------------------------------------
// VideoObject Node (Lectures, TV Series & Human Rights Speeches + Key Moments)
// -----------------------------------------------------------------------------
function formatIsoDurationSeconds(sec?: number | null): string | undefined {
  if (!sec || sec <= 0) return undefined;
  const total = Math.floor(sec);
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const s = total % 60;
  let iso = 'PT';
  if (h > 0) iso += `${h}H`;
  if (m > 0) iso += `${m}M`;
  if (s > 0 || (h === 0 && m === 0)) iso += `${s}S`;
  return iso;
}

export function buildVideoObjectNode(video: VideoSpeech, locale: Locale = 'fa') {
  const trans =
    video.translations?.find((t) => t.languages_code.startsWith(locale)) ||
    video.translations?.[0];

  const subPath =
    video.pillar === 'human_rights_dadkhahi'
      ? `human-rights/speeches/${video.slug}`
      : `media/videos/${video.slug}`;
  const videoUrl = `https://makaremi.com/${locale}/${subPath}`;
  const isoDuration = formatIsoDurationSeconds(video.duration_seconds);

  const isTranscriptPublished = video.transcript_publish_status === 'published';
  const chapters = isTranscriptPublished
    ? (video.transcript_chapters || []).filter((c) => Boolean(c?.title))
    : [];
  const hasPart =
    chapters.length > 1
      ? chapters.map((ch, idx) => {
          const next = chapters[idx + 1];
          const endOffset = next
            ? next.startSec
            : video.duration_seconds && video.duration_seconds > ch.startSec
              ? Math.floor(video.duration_seconds)
              : undefined;
          return {
            '@type': 'Clip',
            name: ch.title,
            startOffset: Math.max(0, Math.floor(ch.startSec)),
            ...(endOffset ? { endOffset } : {}),
            url: `${videoUrl}?t=${Math.max(0, Math.floor(ch.startSec))}`,
          };
        })
      : undefined;

  return {
    '@type': 'VideoObject',
    '@id': `${videoUrl}#video`,
    url: videoUrl,
    name: trans?.title || video.slug,
    description: (trans?.description || trans?.title || video.slug).slice(0, 300),
    thumbnailUrl: video.thumbnail_url || 'https://makaremi.com/opengraph-image',
    uploadDate: video.event_date || video.created_at,
    ...(isoDuration ? { duration: isoDuration } : {}),
    embedUrl: video.youtube_video_id
      ? `https://www.youtube-nocookie.com/embed/${video.youtube_video_id}`
      : video.vimeo_url || undefined,
    ...(hasPart ? { hasPart } : {}),
    potentialAction: {
      '@type': 'SeekToAction',
      target: `${videoUrl}?t={seek_to_second_number}`,
      'startOffset-input': 'required name=seek_to_second_number',
    },
    author: { '@id': 'https://makaremi.com/#hassan-makaremi' },
    inLanguage: locale,
    isPartOf: { '@id': 'https://makaremi.com/#website' },
  };
}

// -----------------------------------------------------------------------------
// Poem CreativeWork Node
// -----------------------------------------------------------------------------
export function buildPoemNode(poem: Poem, locale: Locale = 'fa') {
  const trans =
    poem.translations?.find((t) => t.languages_code.startsWith(locale)) ||
    poem.translations?.[0];
  const poemUrl = `https://makaremi.com/${locale}/poetry/poems/${poem.slug}`;
  const firstVerse = trans?.verses?.[0]
    ? `${trans.verses[0].hemistich_a} ${trans.verses[0].hemistich_b || ''}`.trim()
    : undefined;

  return {
    '@type': 'CreativeWork',
    '@id': `${poemUrl}#poem`,
    url: poemUrl,
    genre: 'Poetry',
    name: trans?.title || poem.slug,
    author: { '@id': 'https://makaremi.com/#hassan-makaremi' },
    dateCreated: poem.creation_year ? String(poem.creation_year) : undefined,
    image: poem.artwork_image_url || undefined,
    text: firstVerse,
    inLanguage: locale,
    isPartOf: { '@id': 'https://makaremi.com/#website' },
  };
}

// -----------------------------------------------------------------------------
// ExhibitionEvent Node (Galleries & Museums)
// -----------------------------------------------------------------------------
export function buildExhibitionNode(exhibition: Exhibition, locale: Locale = 'fa') {
  const trans =
    exhibition.translations?.find((t) => t.languages_code.startsWith(locale)) ||
    exhibition.translations?.[0];

  const expoUrl = `https://makaremi.com/${locale}/art/exhibitions/${exhibition.slug}`;

  return {
    '@type': 'ExhibitionEvent',
    '@id': `${expoUrl}#event`,
    name: trans?.title || exhibition.slug,
    organizer: { '@id': 'https://makaremi.com/#hassan-makaremi' },
    startDate: exhibition.start_date,
    endDate: exhibition.end_date || undefined,
    location: {
      '@type': 'Place',
      name: `${exhibition.venue_name}, ${exhibition.venue_city}`,
    },
    description: trans?.curatorial_statement_markdown?.slice(0, 200) || undefined,
    isPartOf: { '@id': 'https://makaremi.com/#website' },
  };
}

// -----------------------------------------------------------------------------
// DefinedTermSet Node (Trilingual Lacanian & Strategic Controlled Vocabulary)
// -----------------------------------------------------------------------------
export function buildDefinedTermSetNode(terms: LacanianGlossaryTerm[], locale: Locale = 'fa') {
  const termsUrl = `https://makaremi.com/${locale}/glossary`;

  return {
    '@type': 'DefinedTermSet',
    '@id': `${termsUrl}#terms`,
    name: 'Lacanian & Strategic Controlled Vocabulary (اصطلاح‌نامه تخصصی لکانی و راهبردی)',
    description:
      'Official controlled philosophical, clinical psychoanalytic, and cultural strategic vocabulary developed and translated by Dr. Hassan Makaremi.',
    url: termsUrl,
    hasDefinedTerm: terms.map((t) => {
      const isFa = locale === 'fa';
      const isFr = locale === 'fr';
      const name = isFa ? t.term_fa : isFr ? t.term_fr : t.term_en;
      const def = isFa
        ? t.conceptual_definition_fa
        : isFr
        ? (t.conceptual_definition_fr || t.conceptual_definition_fa)
        : (t.conceptual_definition_en || t.conceptual_definition_fa);

      const slugifiedCode = t.term_fr
        .toLowerCase()
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/^-|-$/g, '');

      return {
        '@type': 'DefinedTerm',
        '@id': `${termsUrl}#${slugifiedCode}`,
        termCode: slugifiedCode,
        identifier: t.id,
        name,
        alternateName: [t.term_fa, t.term_fr, t.term_en].filter((x) => x !== name),
        description: def,
        inDefinedTermSet: `${termsUrl}#terms`,
      };
    }),
  };
}

// -----------------------------------------------------------------------------
// BreadcrumbList Node
// -----------------------------------------------------------------------------
export function buildBreadcrumbNode(
  items: Array<{ name: string; url?: string; item?: string }>
) {
  return {
    '@type': 'BreadcrumbList',
    itemListElement: items.map((crumb, index) => ({
      '@type': 'ListItem',
      position: index + 1,
      name: crumb.name,
      item: crumb.url || crumb.item,
    })),
  };
}

// -----------------------------------------------------------------------------
// Complete Integrated @graph Generator
// -----------------------------------------------------------------------------
export function buildFullGraph(params: {
  locale: Locale;
  items?: unknown[];
}) {
  const { locale, items = [] } = params;

  return {
    '@context': 'https://schema.org',
    '@graph': [
      buildWebSiteNode(locale),
      buildPersonNode(locale),
      ...items,
    ],
  };
}
