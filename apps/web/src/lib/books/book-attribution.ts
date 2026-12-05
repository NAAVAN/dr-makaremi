import type { Book, Locale } from '@makaremi/shared';

export interface BookAttributionInfo {
  /** Compact creator line for 3D cover, spine, and Page 1 title page */
  displayName: string;
  /** APA citation author field */
  apaAuthor: string;
  /** MLA / Chicago / BibTeX author field */
  fullAuthor: string;
}

/**
 * Single Source of Truth for accurate book authorship / co-authorship / translation /
 * scientific supervision attribution across Book3DShowcase, BookSampleReader, and BookMetadataCard.
 */
export function resolveBookAttribution(book: Book | undefined, locale: Locale): BookAttributionInfo {
  const isFa = locale === 'fa';
  const isFr = locale === 'fr';
  const tx = (fa: string, fr: string, en: string) => (isFa ? fa : isFr ? fr : en);

  if (!book) {
    return {
      displayName: tx('دکتر حسن مکارمی', 'Dr Hassan Makaremi', 'Dr. Hassan Makaremi'),
      apaAuthor: 'Makaremi, H.',
      fullAuthor: 'Hassan Makaremi',
    };
  }

  const orig = book.original_author_name?.trim() || '';

  if (book.editorial_role === 'related_family_heritage') {
    const name = orig || 'Chowra Makaremi';
    return {
      displayName: tx('دکتر شورا مکارمی', name, name),
      apaAuthor: 'Makaremi, C.',
      fullAuthor: name,
    };
  }

  if (book.editorial_role === 'series_director' && orig) {
    return {
      displayName: tx(
        `${orig} • سرپرست علمی: دکتر حسن مکارمی`,
        `${orig} • Dir. scientifique : Dr Hassan Makaremi`,
        `${orig} • Scientific Dir.: Dr. Hassan Makaremi`
      ),
      apaAuthor: `${orig} (Dir. H. Makaremi)`,
      fullAuthor: `${orig} (Scientific Dir. Hassan Makaremi)`,
    };
  }

  if (book.editorial_role === 'translator' || book.slug === 'lacan-seminar-3-psychoses') {
    const author = orig || 'Jacques Lacan';
    if (book.slug === 'television-lacan') {
      return {
        displayName: tx(
          'ژاک لاکان • ترجمه: انجمن روان‌پژوهان فارسی‌زبان فرانسه',
          'Jacques Lacan • Trad. Assoc. des psycho-chercheurs iraniens en France',
          'Jacques Lacan • Trans. Association of Persian-Speaking Psycho-Researchers in France'
        ),
        apaAuthor: 'Lacan, J. (Trans. H. Makaremi et al.)',
        fullAuthor: 'Jacques Lacan (Trans. Hassan Makaremi & Assoc. of Psycho-Researchers in France)',
      };
    }
    if (book.slug === 'pathology-of-fragmentation-death-drive') {
      return {
        displayName: tx(
          'هوشنگ گیلیاردی • ترجمه: دکتر حسن مکارمی (انجمن روان‌پژوهان فرانسه)',
          'Houchang Guilyardi • Trad. Dr Hassan Makaremi',
          'Houchang Guilyardi • Trans. Dr. Hassan Makaremi'
        ),
        apaAuthor: 'Guilyardi, H. (Trans. H. Makaremi)',
        fullAuthor: 'Houchang Guilyardi (Trans. Hassan Makaremi)',
      };
    }
    return {
      displayName: tx(
        `${author === 'Jacques Lacan' ? 'ژاک لکان' : author} • ترجمه: دکتر حسن مکارمی`,
        `${author} • Trad. Dr Hassan Makaremi`,
        `${author} • Trans. Dr. Hassan Makaremi`
      ),
      apaAuthor:
        author === 'Jacques Lacan'
          ? 'Lacan, J. (Trans. H. Makaremi)'
          : `${author} (Trans. H. Makaremi)`,
      fullAuthor: `${author} (Trans. Hassan Makaremi)`,
    };
  }

  if (book.editorial_role === 'co_author') {
    if (book.slug === 'piano-with-four-hands') {
      return {
        displayName: tx(
          'مینا راد و دکتر حسن مکارمی',
          'Mina Rad & Hassan Makaremi',
          'Mina Rad & Hassan Makaremi'
        ),
        apaAuthor: 'Rad, M., & Makaremi, H.',
        fullAuthor: 'Mina Rad and Hassan Makaremi',
      };
    }
    if (book.slug === 'ce-jardin-tu-es-en-lair') {
      return {
        displayName: tx(
          'دکتر حسن مکارمی و رضا افشار نادری',
          'Hassan Makaremi & Reza Afchar Nadéri',
          'Hassan Makaremi & Reza Afchar Nadéri'
        ),
        apaAuthor: 'Makaremi, H., & Afchar Nadéri, R.',
        fullAuthor: 'Hassan Makaremi and Reza Afchar Nadéri',
      };
    }
  }

  if (book.editorial_role === 'contributor') {
    return {
      displayName: tx(
        'مجموعهٔ جمعی (یکی از سی راوی: دکتر حسن مکارمی)',
        'Ouvrage collectif (Contribution : Dr Hassan Makaremi)',
        'Collective Anthology (Contributor: Dr. Hassan Makaremi)'
      ),
      apaAuthor: 'Rousta, M., Matin, M., Javidi, S., & Mohajer, N. (Eds.) [Incl. H. Makaremi]',
      fullAuthor: 'Collective Anthology (with Hassan Makaremi)',
    };
  }

  return {
    displayName: tx('دکتر حسن مکارمی', 'Dr Hassan Makaremi', 'Dr. Hassan Makaremi'),
    apaAuthor: 'Makaremi, H.',
    fullAuthor: 'Hassan Makaremi',
  };
}
