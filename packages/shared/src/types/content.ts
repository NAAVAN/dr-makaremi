export type ContentPillar =
  | 'psychoanalysis'
  | 'art_calligraphy'
  | 'cultural_strategy'
  | 'human_rights_dadkhahi';

export type ContentStatus = 'draft' | 'review_pending' | 'published' | 'archived';

export interface ArticleTranslation {
  id: string;
  articles_id: string;
  languages_code: string;
  title: string;
  subtitle?: string | null;
  executive_summary: string;
  body_markdown: string;
  meta_title?: string | null;
  meta_description?: string | null;
  canonical_url?: string | null;
}

export interface GalleryImageAsset {
  id: number;
  url: string;
  title: string;
  alt?: string | null;
  width?: number | null;
  height?: number | null;
  /** Canonical DAM asset identifier (e.g. `flickr:29315480273` or `vault:slug:idx`) for many-to-many linking & voice inheritance */
  photo_asset_id?: string | null;
  thumb_url?: string | null;
  source_type?: 'vault' | 'flickr' | 'studio_upload';
}

export interface MediaAsset {
  id: number;
  url: string;
  title: string;
  file?: string | null;
  mime_type: string;
  alt?: string | null;
  parent_id?: number | null;
  width?: number | null;
  height?: number | null;
  lang?: string | null;
}

export interface Article {
  id: string;
  wp_id?: number;
  slug: string;
  pillar: ContentPillar;
  status: ContentStatus;
  cover_image_id?: string | null;
  cover_image_url?: string | null;
  pdf_url?: string | null;
  youtube_video_id?: string | null;
  publication_venue?: string | null;
  external_source_url?: string | null;
  audio_narration_url?: string | null;
  audio_duration_seconds?: number | null;
  reading_time_minutes?: number;
  word_count?: number;
  dossiers?: string[];
  featured?: boolean;
  scheduled_publish_at?: string | null;
  categories?: string[];
  tags?: string[];
  legacy_wp_slug?: string | null;
  audio_summary_file_id?: string | null;
  content_sha256: string;
  signature_ed25519?: string | null;
  canonical_digest?: string | null;
  embedding?: number[] | null;
  published_at?: string | null;
  created_at: string;
  updated_at: string;
  translations?: ArticleTranslation[];
}

export interface BookGeoLinks {
  iran: Array<{ platform: string; url: string; label: string }>;
  international: Array<{ platform: string; url: string; label: string }>;
}

export interface BookEditionVariant {
  id: string;
  label: { fa: string; fr: string; en: string };
  publisher_name?: string;
  publication_city?: string;
  publication_year?: number;
  isbn_13?: string | null;
  front_cover_url?: string | null;
  back_cover_url?: string | null;
  spine_image_url?: string | null;
  has_real_spine?: boolean;
  direction?: 'rtl' | 'ltr';
}

export interface BookTranslation {
  id: string;
  books_id: string;
  languages_code: string;
  title: string;
  subtitle?: string | null;
  publisher_name: string;
  publication_city?: string | null;
  synopsis: string;
  table_of_contents_markdown?: string | null;
  sample_chapter_markdown?: string | null;
  sample_flipbook_pdf_id?: string | null;
  geo_acquisition_links: BookGeoLinks;
}

export interface Book {
  id: string;
  wp_id?: number;
  slug: string;
  isbn_13?: string | null;
  publication_year: number;
  page_count?: number | null;
  pillar: ContentPillar;
  cover_3d_front_id?: string | null;
  cover_3d_spine_id?: string | null;
  cover_3d_back_id?: string | null;
  cover_image_url?: string | null;
  back_cover_url?: string | null;
  spine_image_url?: string | null;
  has_real_spine?: boolean;
  editorial_role?:
    | 'author'
    | 'co_author'
    | 'translator'
    | 'series_director'
    | 'contributor'
    | 'related_family_heritage';
  editorial_role_label?: { fa: string; fr: string; en: string } | null;
  original_author_name?: string | null;
  editions?: BookEditionVariant[];
  pdf_urls?: string[];
  genres?: string[];
  genre_key?: string | null;
  legacy_wp_slug?: string | null;
  author_audio_commentary_id?: string | null;
  order_index: number;
  status: ContentStatus;
  created_at: string;
  translations?: BookTranslation[];
}

export interface ArtworkTranslation {
  id: string;
  artworks_id: string;
  languages_code: string;
  title: string;
  description_markdown?: string | null;
  curator_critique_markdown?: string | null;
}

export interface ArtworkVoiceMessage {
  id: string;
  artworkSlug: string;
  /** null/undefined = Series-level curatorial audio guide; string/number id = specific painting plate */
  plateId?: string | number | null;
  /** Canonical DAM photo asset ID so voice messages automatically follow a photo across multiple galleries */
  photoAssetId?: string | null;
  plateIndex?: number | null;
  plateImageUrl?: string | null;
  plateUrl?: string | null;
  plateTitle?: string | null;
  locale: 'fa' | 'fr' | 'en';
  title?: string;
  assetId?: string;
  audioUrl: string;
  mimeType: string;
  durationSeconds: number;
  durationSec?: number;
  sizeBytes: number;
  /** Compact 48-64 normalized peaks (0..1) for museum waveform visualization */
  waveformPeaks?: number[];
  transcriptMarkdown?: string | null;
  storageBackend?: 'vercel_blob' | 'neon_chunks' | 'local_fs' | 'inline_data_url';
  recordedAt: string;
  signatureEd25519?: string;
}

export interface Artwork {
  id: string;
  wp_id?: number;
  slug: string;
  iiif_image_id: string;
  image_url?: string | null;
  gallery_images?: GalleryImageAsset[];
  year: number;
  dimensions?: string | null;
  medium: string;
  artform: 'calligraphy' | 'painting' | 'drawing';
  linked_poem_id?: string | null;
  audio_recitation_file_id?: string | null;
  voice_messages?: ArtworkVoiceMessage[];
  legacy_wp_slug?: string | null;
  status: ContentStatus;
  created_at: string;
  translations?: ArtworkTranslation[];
}

export interface ExhibitionTranslation {
  id: string;
  exhibitions_id: string;
  languages_code: string;
  title: string;
  curatorial_statement_markdown?: string | null;
}

export interface Exhibition {
  id: string;
  wp_id?: number;
  slug: string;
  start_date: string;
  end_date?: string | null;
  venue_city: string;
  venue_name: string;
  cover_image_url?: string | null;
  gallery_images?: GalleryImageAsset[];
  legacy_wp_slug?: string | null;
  status: ContentStatus;
  created_at: string;
  translations?: ExhibitionTranslation[];
  artworks?: Artwork[];
}

export interface PoemVerse {
  line_index: number;
  hemistich_a: string;
  hemistich_b?: string;
  translation_text?: string;
}

export interface PoemTranslation {
  id: string;
  poems_id: string;
  languages_code: string;
  title: string;
  verses: PoemVerse[];
  /** Authentic WordPress stanza blocks (`mk-strophe`): each stanza is an ordered array of lines */
  stanzas?: string[][];
  /** Optional epigraph (`mk-quote-poem`) rendered above stanzas */
  epigraph?: string | null;
  /** Optional author summary (`mk-summary`) */
  summary?: string | null;
  /** Author signature & place/date plaque (`mk-sign-poem`), strictly separate from verses */
  signature?: string | null;
  /** Display publication date (e.g. '2015/02/23') matching original WordPress archive */
  published_date_display?: string | null;
  commentary_markdown?: string | null;
}

export interface Poem {
  id: string;
  wp_id?: number;
  slug: string;
  creation_year?: number | null;
  published_date_display?: string | null;
  audio_recitation_file_id?: string | null;
  linked_artwork_id?: string | null;
  artwork_image_url?: string | null;
  signature?: string | null;
  legacy_wp_slug?: string | null;
  status: ContentStatus;
  created_at: string;
  translations?: PoemTranslation[];
}

export interface VideoSpeechTranslation {
  id: string;
  videos_speeches_id: string;
  languages_code: string;
  title: string;
  description?: string | null;
  transcript_markdown?: string | null;
}

export interface VideoTranscriptSegment {
  startSec: number;
  endSec: number;
  text: string;
}

export interface VideoTranscriptChapter {
  startSec: number;
  title: string;
}

export interface VideoTranscriptRecord {
  key: string;
  sourceLang: 'fa' | 'fr' | 'en';
  method: 'vault_editorial' | 'youtube_captions' | 'asr_verified' | 'professor_edited';
  durationSec?: number;
  wordCount: number;
  chapters?: VideoTranscriptChapter[];
  segments: VideoTranscriptSegment[];
  transcriptMarkdown: string;
  updatedAt: string;
}

export type VideoHealthStatus = 'ok' | 'private' | 'unavailable' | 'no_stream';

export interface VideoHealthEntry {
  slug: string;
  youtubeVideoId?: string | null;
  status: VideoHealthStatus;
  reason?: string;
  titleFa?: string;
  durationSec?: number | null;
  hasCaptions?: boolean;
  captionLangs?: string[];
  checkedAt: string;
}

export interface VideoHealthManifest {
  generatedAt: string;
  totalRecords: number;
  uniqueYoutubeIds: number;
  healthyCount: number;
  privateOrUnavailableCount: number;
  noStreamCount: number;
  byYoutubeId: Record<string, VideoHealthEntry>;
  bySlug: Record<string, VideoHealthEntry>;
  flaggedForStudio: VideoHealthEntry[];
}

export type VideoSpokenLanguage = 'fa' | 'fr' | 'en' | 'bilingual';

export type VideoTranscriptPublishStatus = 'draft_hidden' | 'published';

export interface VideoSpeech {
  id: string;
  wp_id?: number;
  slug: string;
  event_date: string;
  event_location?: string | null;
  pillar: ContentPillar;
  spoken_language?: VideoSpokenLanguage;
  youtube_video_id?: string | null;
  vimeo_url?: string | null;
  thumbnail_url?: string | null;
  themes?: string[];
  series_slug?: string | null;
  legacy_wp_slug?: string | null;
  self_hosted_hls_url?: string | null;
  self_hosted_audio_url?: string | null;
  duration_seconds?: number | null;
  transcript_segments?: VideoTranscriptSegment[];
  transcript_chapters?: VideoTranscriptChapter[];
  transcript_method?: VideoTranscriptRecord['method'] | null;
  /** Controls whether the transcript is publicly visible on the frontend ('published') or held in Pishkhan ('draft_hidden') */
  transcript_publish_status?: VideoTranscriptPublishStatus;
  /** True when a draft transcript exists in Pishkhan even if hidden on public frontend */
  has_unpublished_transcript?: boolean;
  video_health_status?: VideoHealthStatus;
  video_health_reason?: string | null;
  canonical_video_slug?: string | null;
  status: ContentStatus;
  created_at: string;
  translations?: VideoSpeechTranslation[];
}

export interface DamPhotoAsset {
  photoAssetId: string;
  sourceType: 'flickr' | 'vault' | 'studio_upload';
  flickrId?: string | null;
  streamOrder?: number;
  originalTitle: string;
  originalFilename: string;
  displayTitleFa?: string | null;
  displayTitleFr?: string | null;
  displayTitleEn?: string | null;
  descriptionRaw?: string | null;
  flickrPageUrl?: string | null;
  bestSizeKey?: string | null;
  flickrOriginalUrl?: string | null;
  flickrThumbUrl?: string | null;
  localOriginalRelPath?: string | null;
  localThumbRelPath?: string | null;
  cdnOriginalUrl?: string | null;
  cdnThumbUrl?: string | null;
  resolvedOriginalUrl: string;
  resolvedThumbUrl: string;
  width?: number | null;
  height?: number | null;
  fileBytes?: number | null;
  mimeType?: string | null;
  sha256Hex?: string | null;
  dhashHex?: string | null;
  matchedVaultArtworkSlug?: string | null;
  duplicateOfFlickrId?: string | null;
  gallerySlugs: string[];
  hasVoiceMessage?: boolean;
  updatedAt?: string;
}

export interface DamCuratedGallery {
  gallerySlug: string;
  originType: 'vault_series' | 'custom_gallery';
  titleFa: string;
  titleFr?: string | null;
  titleEn?: string | null;
  descriptionFa?: string | null;
  descriptionFr?: string | null;
  descriptionEn?: string | null;
  year: number;
  medium: string;
  artform: 'calligraphy' | 'painting' | 'drawing';
  isPublished: boolean;
  sortOrder: number;
  coverPhotoAssetId?: string | null;
  coverImageUrl?: string | null;
  photoCount: number;
  createdAt?: string;
  updatedAt?: string;
}

export interface DamGalleryPhotoLink {
  gallerySlug: string;
  photoAssetId: string;
  sortOrder: number;
  isCover: boolean;
  captionOverrideFa?: string | null;
  addedAt: string;
}

export interface DamOverlayState {
  version: string;
  updatedAt: string;
  customGalleries: Record<string, Omit<DamCuratedGallery, 'photoCount'>>;
  photoMetadataOverrides: Record<
    string,
    {
      displayTitleFa?: string | null;
      displayTitleFr?: string | null;
      displayTitleEn?: string | null;
      descriptionRaw?: string | null;
      updatedAt: string;
    }
  >;
  /** Many-to-many links keyed by `${gallerySlug}::${photoAssetId}` */
  links: Record<string, DamGalleryPhotoLink>;
}

export interface VideoTranscriptPublishOverlay {
  version: string;
  /** Global default when a video key is not explicitly listed ('draft_hidden' hides all until Dr. Makaremi publishes) */
  defaultPublicPolicy: VideoTranscriptPublishStatus;
  updatedAt: string;
  byKey: Record<
    string,
    {
      status: VideoTranscriptPublishStatus;
      publishedAt?: string | null;
      updatedAt: string;
      spokenLanguageOverride?: VideoSpokenLanguage | null;
      seriesSlugOverride?: string | null;
      editorNote?: string | null;
    }
  >;
}

export type ArchivePageGroup =
  | 'biography'
  | 'interviews'
  | 'references'
  | 'conferences'
  | 'publications'
  | 'contact'
  | 'general';

export interface ArchivePageTranslation {
  id: string;
  pages_id: string;
  languages_code: string;
  title: string;
  excerpt: string;
  body_markdown: string;
}

export interface ArchivePage {
  id: string;
  wp_id?: number;
  parent_wp_id?: number;
  slug: string;
  group: ArchivePageGroup;
  cover_image_url?: string | null;
  gallery_images?: GalleryImageAsset[];
  pdf_urls?: string[];
  legacy_wp_slug?: string | null;
  status: ContentStatus;
  created_at: string;
  translations?: ArchivePageTranslation[];
}
