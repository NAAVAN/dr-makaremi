import type {
  CommerceCatalogItem,
  DamCuratedGallery,
  DamGalleryPhotoLink,
  DamOverlayState,
  StudioWorkDraft,
  VideoSpokenLanguage,
  VideoTranscriptPublishOverlay,
  VideoTranscriptPublishStatus,
  VideoTranscriptRecord,
  WorkEnrichmentOverlay,
} from '@makaremi/shared';
import {
  ensureCommerceSchema,
  getNeonSql,
  isNeonDatabaseConfigured,
} from '@/lib/commerce/db';
import { ensureRagTrainingSchema } from '@/lib/rag/db';
import {
  readCommerceJson,
  type TranslationCollectionName,
  type TranslationStoreRecord,
} from '@/lib/vault-loader';

export interface KbSyncMetaSnapshot {
  kbVersion: number;
  lastSyncedAt: string;
  lastEventSummary: string;
  lastCollection: string;
  lastSlug: string;
}

// Process-wide shared KB coherence bus so separate Next.js route bundles
// inside the same server process invalidate caches instantaneously (0ms)
const gKb = globalThis as unknown as {
  __makaremiKbListeners?: Set<() => void>;
  __makaremiKbState?: {
    hydratedDynamicWorks: StudioWorkDraft[];
    hydratedEnrichments: Record<string, WorkEnrichmentOverlay>;
    hydratedTranslationOverrides: Record<string, Record<string, Record<string, TranslationStoreRecord>>>;
    hydratedVideoTranscripts: Record<string, VideoTranscriptRecord>;
    hydratedVideoPublishStates: VideoTranscriptPublishOverlay['byKey'];
    hydratedDamOverlay: DamOverlayState | null;
    hydratedCommerceCatalog: CommerceCatalogItem[] | null;
    localKbVersion: number;
    lastVersionProbeMs: number;
    lastFullHydrationMs: number;
    localSyncMeta: KbSyncMetaSnapshot;
  };
};

const sharedState = (gKb.__makaremiKbState ??= {
  hydratedDynamicWorks: [],
  hydratedEnrichments: {},
  hydratedTranslationOverrides: {},
  hydratedVideoTranscripts: {},
  hydratedVideoPublishStates: {},
  hydratedDamOverlay: null,
  hydratedCommerceCatalog: null,
  localKbVersion: 0,
  lastVersionProbeMs: 0,
  lastFullHydrationMs: 0,
  localSyncMeta: {
    kbVersion: 1,
    lastSyncedAt: new Date().toISOString(),
    lastEventSummary: 'local_bootstrap',
    lastCollection: 'system',
    lastSlug: 'init',
  },
});

let hydratedDynamicWorks = sharedState.hydratedDynamicWorks;
let hydratedEnrichments = sharedState.hydratedEnrichments;
let hydratedTranslationOverrides = sharedState.hydratedTranslationOverrides;
let hydratedVideoTranscripts = sharedState.hydratedVideoTranscripts;
let hydratedVideoPublishStates = sharedState.hydratedVideoPublishStates;
let hydratedDamOverlay = sharedState.hydratedDamOverlay;
let hydratedCommerceCatalog = sharedState.hydratedCommerceCatalog;

let localKbVersion = sharedState.localKbVersion;
let lastVersionProbeMs = sharedState.lastVersionProbeMs;
let lastFullHydrationMs = sharedState.lastFullHydrationMs;
let localSyncMeta = sharedState.localSyncMeta;

const VERSION_PROBE_TTL_MS = 5_000; // Cross-instance coherence within <= 5 seconds
const FULL_HYDRATION_FALLBACK_TTL_MS = 60_000;

const kbChangeListeners = (gKb.__makaremiKbListeners ??= new Set<() => void>());

export function registerKbVersionChangeListener(listener: () => void): void {
  kbChangeListeners.add(listener);
}

function notifyKbChanged(): void {
  sharedState.hydratedDynamicWorks = hydratedDynamicWorks;
  sharedState.hydratedEnrichments = hydratedEnrichments;
  sharedState.hydratedTranslationOverrides = hydratedTranslationOverrides;
  sharedState.hydratedVideoTranscripts = hydratedVideoTranscripts;
  sharedState.hydratedVideoPublishStates = hydratedVideoPublishStates;
  sharedState.hydratedDamOverlay = hydratedDamOverlay;
  sharedState.hydratedCommerceCatalog = hydratedCommerceCatalog;
  sharedState.localKbVersion = localKbVersion;
  sharedState.lastVersionProbeMs = lastVersionProbeMs;
  sharedState.lastFullHydrationMs = lastFullHydrationMs;
  sharedState.localSyncMeta = localSyncMeta;

  for (const fn of kbChangeListeners) {
    try {
      fn();
    } catch {
      // ignore listener errors
    }
  }
}

// -----------------------------------------------------------------------------
// Synchronous Accessors (Consumed by cms.ts, overlays.ts & hybrid-search.ts)
// -----------------------------------------------------------------------------
export function getDynamicStudioWorksSync(): StudioWorkDraft[] {
  return sharedState.hydratedDynamicWorks;
}

export function getDynamicEnrichmentsSync(): Record<string, WorkEnrichmentOverlay> {
  return sharedState.hydratedEnrichments;
}

export function getDynamicTranslationOverridesSync(
  collection: TranslationCollectionName
): Record<string, Record<string, TranslationStoreRecord>> {
  return sharedState.hydratedTranslationOverrides[collection] || {};
}

export function getDynamicVideoTranscriptsSync(): Record<string, VideoTranscriptRecord> {
  return sharedState.hydratedVideoTranscripts;
}

export function getDynamicVideoPublishStatesSync(): VideoTranscriptPublishOverlay['byKey'] {
  return sharedState.hydratedVideoPublishStates;
}

export function getDynamicDamOverlaySync(): DamOverlayState | null {
  return sharedState.hydratedDamOverlay;
}

export function getLiveCommerceCatalogSync(): CommerceCatalogItem[] {
  if (sharedState.hydratedCommerceCatalog && sharedState.hydratedCommerceCatalog.length > 0) {
    return sharedState.hydratedCommerceCatalog;
  }
  return readCommerceJson<CommerceCatalogItem[]>('catalog.json', []);
}

export function setLiveCommerceCatalogMirror(items: CommerceCatalogItem[]): void {
  hydratedCommerceCatalog = [...items];
  sharedState.hydratedCommerceCatalog = hydratedCommerceCatalog;
}

export function getLocalKbSyncMeta(): KbSyncMetaSnapshot {
  return { ...sharedState.localSyncMeta };
}

// -----------------------------------------------------------------------------
// Cross-Instance Lightweight Version Check & Full Hydration from Neon Postgres
// -----------------------------------------------------------------------------
async function hydrateCommerceMirrorFromNeon(): Promise<void> {
  try {
    await ensureCommerceSchema();
    const sql = getNeonSql();
    const base = readCommerceJson<CommerceCatalogItem[]>('catalog.json', []);
    const map = new Map<string, CommerceCatalogItem>(base.map((c) => [c.sku, c]));

    const [rawOverrideRows, rawDeletedRows] = await Promise.all([
      sql`SELECT sku, item_json FROM commerce_catalog_overrides`,
      sql`SELECT sku FROM commerce_catalog_deleted`,
    ]);
    const overrideRows = rawOverrideRows as unknown as Array<{ sku: string; item_json: CommerceCatalogItem }>;
    const deletedRows = rawDeletedRows as unknown as Array<{ sku: string }>;

    for (const r of overrideRows) {
      if (r.item_json && r.sku) {
        map.set(String(r.sku), r.item_json);
      }
    }
    for (const d of deletedRows) {
      if (d.sku) map.delete(String(d.sku));
    }

    hydratedCommerceCatalog = Array.from(map.values());
  } catch {
    // Fallback gracefully to static catalog if commerce tables aren't initialized yet
  }
}

export async function hydrateDynamicCmsFromNeonIfNeeded(force = false): Promise<boolean> {
  if (!isNeonDatabaseConfigured()) return false;

  const now = Date.now();
  if (!force && now - lastVersionProbeMs < VERSION_PROBE_TTL_MS && lastFullHydrationMs > 0) {
    return false;
  }
  lastVersionProbeMs = now;

  try {
    await ensureRagTrainingSchema();
    const sql = getNeonSql();

    const stateRows = (await sql`
      SELECT kb_version, last_event_summary, last_collection, last_slug, updated_at
      FROM ai_kb_sync_state
      WHERE id = 1
      LIMIT 1
    `) as Array<{
      kb_version: string | number;
      last_event_summary: string;
      last_collection: string;
      last_slug: string;
      updated_at: string;
    }>;

    const remoteVersion = Number(stateRows?.[0]?.kb_version || 1);
    if (stateRows?.[0]) {
      localSyncMeta = {
        kbVersion: remoteVersion,
        lastSyncedAt: new Date(String(stateRows[0].updated_at)).toISOString(),
        lastEventSummary: String(stateRows[0].last_event_summary || ''),
        lastCollection: String(stateRows[0].last_collection || ''),
        lastSlug: String(stateRows[0].last_slug || ''),
      };
    }

    const needsReload =
      force ||
      lastFullHydrationMs === 0 ||
      remoteVersion > localKbVersion ||
      now - lastFullHydrationMs > FULL_HYDRATION_FALLBACK_TTL_MS;

    if (!needsReload) {
      return false;
    }

    const [
      rawWorkRows,
      rawEnrichRows,
      rawTrRows,
      rawTranscriptRows,
      rawPublishRows,
      rawDamGalleries,
      rawDamPhotoOverrides,
      rawDamLinks,
    ] = await Promise.all([
      sql`SELECT draft_json FROM cms_dynamic_works ORDER BY updated_at DESC`,
      sql`SELECT work_key, overlay_json FROM cms_work_enrichments`,
      sql`SELECT collection, slug, locale_code, record_json FROM cms_translation_overrides`,
      sql`SELECT video_key, record_json FROM cms_video_transcripts`,
      sql`SELECT video_key, status, meta_json, published_at, updated_at FROM cms_video_transcript_publish_state`,
      sql`SELECT gallery_slug, gallery_json FROM cms_curated_galleries`,
      sql`SELECT photo_asset_id, override_json FROM cms_media_photo_overrides`,
      sql`SELECT gallery_slug, photo_asset_id, sort_order, is_cover, caption_override_fa, added_at FROM cms_gallery_photo_links ORDER BY gallery_slug, sort_order ASC`,
    ]);
    const workRows = rawWorkRows as unknown as Array<{ draft_json: StudioWorkDraft }>;
    const enrichRows = rawEnrichRows as unknown as Array<{ work_key: string; overlay_json: WorkEnrichmentOverlay }>;
    const trRows = rawTrRows as unknown as Array<{
      collection: string;
      slug: string;
      locale_code: string;
      record_json: TranslationStoreRecord;
    }>;
    const transcriptRows = rawTranscriptRows as unknown as Array<{
      video_key: string;
      record_json: VideoTranscriptRecord;
    }>;

    hydratedDynamicWorks = workRows
      .map((r) => r.draft_json)
      .filter((d): d is StudioWorkDraft => Boolean(d && d.id));

    const nextEnrich: Record<string, WorkEnrichmentOverlay> = {};
    for (const row of enrichRows) {
      if (row.work_key && row.overlay_json) {
        nextEnrich[String(row.work_key)] = row.overlay_json;
      }
    }
    hydratedEnrichments = nextEnrich;

    const nextTr: Record<string, Record<string, Record<string, TranslationStoreRecord>>> = {};
    for (const row of trRows) {
      const col = String(row.collection);
      const slug = String(row.slug);
      const shortLoc = String(row.locale_code || '').slice(0, 2).toLowerCase();
      if (!col || !slug || !shortLoc) continue;
      if (!nextTr[col]) nextTr[col] = {};
      if (!nextTr[col][slug]) nextTr[col][slug] = {};
      nextTr[col][slug][shortLoc] = row.record_json;
    }
    hydratedTranslationOverrides = nextTr;

    const nextTranscripts: Record<string, VideoTranscriptRecord> = {};
    for (const row of transcriptRows) {
      if (row.video_key && row.record_json) {
        nextTranscripts[String(row.video_key)] = row.record_json;
      }
    }
    hydratedVideoTranscripts = nextTranscripts;

    const nextPublish: VideoTranscriptPublishOverlay['byKey'] = {};
    for (const row of rawPublishRows as unknown as Array<{
      video_key: string;
      status: string;
      meta_json?: Record<string, unknown>;
      published_at?: string | null;
      updated_at?: string;
    }>) {
      if (!row.video_key) continue;
      const meta = (row.meta_json || {}) as Record<string, unknown>;
      nextPublish[String(row.video_key)] = {
        status: row.status === 'published' ? 'published' : 'draft_hidden',
        publishedAt: row.published_at ? new Date(String(row.published_at)).toISOString() : null,
        updatedAt: row.updated_at ? new Date(String(row.updated_at)).toISOString() : new Date().toISOString(),
        spokenLanguageOverride: (meta.spokenLanguageOverride as VideoSpokenLanguage | null | undefined) ?? null,
        seriesSlugOverride: typeof meta.seriesSlugOverride === 'string' ? meta.seriesSlugOverride : null,
        editorNote: typeof meta.editorNote === 'string' ? meta.editorNote : null,
      };
    }
    hydratedVideoPublishStates = nextPublish;

    const damCustomGalleries: DamOverlayState['customGalleries'] = {};
    for (const row of rawDamGalleries as unknown as Array<{
      gallery_slug: string;
      gallery_json: Omit<DamCuratedGallery, 'photoCount'>;
    }>) {
      if (row.gallery_slug && row.gallery_json) {
        damCustomGalleries[String(row.gallery_slug)] = row.gallery_json;
      }
    }
    const damPhotoOverrides: DamOverlayState['photoMetadataOverrides'] = {};
    for (const row of rawDamPhotoOverrides as unknown as Array<{
      photo_asset_id: string;
      override_json: DamOverlayState['photoMetadataOverrides'][string];
    }>) {
      if (row.photo_asset_id && row.override_json) {
        damPhotoOverrides[String(row.photo_asset_id)] = row.override_json;
      }
    }
    const damLinks: Record<string, DamGalleryPhotoLink> = {};
    for (const row of rawDamLinks as unknown as Array<{
      gallery_slug: string;
      photo_asset_id: string;
      sort_order: number;
      is_cover: boolean;
      caption_override_fa?: string | null;
      added_at?: string;
    }>) {
      if (!row.gallery_slug || !row.photo_asset_id) continue;
      const key = `${row.gallery_slug}::${row.photo_asset_id}`;
      damLinks[key] = {
        gallerySlug: String(row.gallery_slug),
        photoAssetId: String(row.photo_asset_id),
        sortOrder: Number(row.sort_order) || 0,
        isCover: Boolean(row.is_cover),
        captionOverrideFa: row.caption_override_fa ?? null,
        addedAt: row.added_at ? new Date(String(row.added_at)).toISOString() : new Date().toISOString(),
      };
    }
    if (
      Object.keys(damCustomGalleries).length > 0 ||
      Object.keys(damPhotoOverrides).length > 0 ||
      Object.keys(damLinks).length > 0
    ) {
      hydratedDamOverlay = {
        version: '1.0.0',
        updatedAt: new Date().toISOString(),
        customGalleries: damCustomGalleries,
        photoMetadataOverrides: damPhotoOverrides,
        links: damLinks,
      };
    }

    await hydrateCommerceMirrorFromNeon();

    const changed = remoteVersion !== localKbVersion || lastFullHydrationMs === 0;
    localKbVersion = remoteVersion;
    lastFullHydrationMs = now;

    if (changed) {
      notifyKbChanged();
    }
    return changed;
  } catch (err) {
    console.warn('[neon-cms-store] Hydration warning:', err);
    return false;
  }
}

// -----------------------------------------------------------------------------
// Authoritative Persistence Writers (Called on ALL 7 Content Write Paths)
// -----------------------------------------------------------------------------
export async function bumpKnowledgeBaseVersion(
  eventSummary: string,
  collection: string,
  slug: string
): Promise<number> {
  const nowIso = new Date().toISOString();
  localKbVersion = Math.max(localKbVersion + 1, localSyncMeta.kbVersion + 1);
  localSyncMeta = {
    kbVersion: localKbVersion,
    lastSyncedAt: nowIso,
    lastEventSummary: eventSummary.slice(0, 240),
    lastCollection: collection,
    lastSlug: slug,
  };

  if (isNeonDatabaseConfigured()) {
    try {
      await ensureRagTrainingSchema();
      const sql = getNeonSql();
      const rows = (await sql`
        INSERT INTO ai_kb_sync_state (id, kb_version, last_event_summary, last_collection, last_slug, updated_at)
        VALUES (1, 2, ${localSyncMeta.lastEventSummary}, ${collection}, ${slug}, NOW())
        ON CONFLICT (id) DO UPDATE SET
          kb_version = ai_kb_sync_state.kb_version + 1,
          last_event_summary = EXCLUDED.last_event_summary,
          last_collection = EXCLUDED.last_collection,
          last_slug = EXCLUDED.last_slug,
          updated_at = NOW()
        RETURNING kb_version, updated_at
      `) as Array<{ kb_version: string | number; updated_at: string }>;
      if (rows?.[0]) {
        localKbVersion = Number(rows[0].kb_version);
        localSyncMeta.kbVersion = localKbVersion;
        localSyncMeta.lastSyncedAt = new Date(String(rows[0].updated_at)).toISOString();
      }
    } catch (err) {
      console.warn('[neon-cms-store] Failed to bump kb_version in Neon:', err);
    }
  }

  notifyKbChanged();
  return localKbVersion;
}

export async function persistDynamicWorkToNeon(
  draft: StudioWorkDraft,
  collection: TranslationCollectionName
): Promise<void> {
  const slug = draft.id.startsWith('slug:') ? draft.id.slice(5) : draft.id;

  // Update in-process mirror immediately so same lambda sees it with 0ms delay
  const idx = hydratedDynamicWorks.findIndex((item) => item.id === draft.id);
  if (idx >= 0) hydratedDynamicWorks[idx] = draft;
  else hydratedDynamicWorks.unshift(draft);

  if (!isNeonDatabaseConfigured()) return;
  try {
    await ensureRagTrainingSchema();
    const sql = getNeonSql();
    await sql`
      INSERT INTO cms_dynamic_works (id, slug, collection, work_type, status, draft_json, updated_at)
      VALUES (${draft.id}, ${slug}, ${collection}, ${draft.workType}, ${draft.status}, ${JSON.stringify(draft)}::jsonb, NOW())
      ON CONFLICT (id) DO UPDATE SET
        slug = EXCLUDED.slug,
        collection = EXCLUDED.collection,
        work_type = EXCLUDED.work_type,
        status = EXCLUDED.status,
        draft_json = EXCLUDED.draft_json,
        updated_at = NOW()
    `;
  } catch (err) {
    console.warn('[neon-cms-store] Failed to persist dynamic work:', err);
  }
}

export async function deleteDynamicWorkFromNeon(slugOrId: string): Promise<void> {
  const normalizedId = slugOrId.startsWith('slug:') ? slugOrId : `slug:${slugOrId}`;
  const slug = slugOrId.startsWith('slug:') ? slugOrId.slice(5) : slugOrId;
  hydratedDynamicWorks = hydratedDynamicWorks.filter((d) => d.id !== normalizedId && d.id !== slugOrId);
  sharedState.hydratedDynamicWorks = hydratedDynamicWorks;

  if (!isNeonDatabaseConfigured()) return;
  try {
    await ensureRagTrainingSchema();
    const sql = getNeonSql();
    await sql`DELETE FROM cms_dynamic_works WHERE id = ${normalizedId} OR slug = ${slug}`;
    await sql`DELETE FROM ai_knowledge_chunks WHERE document_id LIKE ${`%${slug}%`}`;
  } catch {
    // ignore cleanup errors
  }
}

export async function persistWorkEnrichmentToNeon(overlay: WorkEnrichmentOverlay): Promise<void> {
  const workKey = `${overlay.collection}:${overlay.slug}`;
  hydratedEnrichments[workKey] = overlay;

  if (!isNeonDatabaseConfigured()) return;
  try {
    await ensureRagTrainingSchema();
    const sql = getNeonSql();
    await sql`
      INSERT INTO cms_work_enrichments (work_key, collection, slug, overlay_json, updated_at)
      VALUES (${workKey}, ${overlay.collection}, ${overlay.slug}, ${JSON.stringify(overlay)}::jsonb, NOW())
      ON CONFLICT (work_key) DO UPDATE SET
        overlay_json = EXCLUDED.overlay_json,
        updated_at = NOW()
    `;
  } catch (err) {
    console.warn('[neon-cms-store] Failed to persist work enrichment:', err);
  }
}

export async function persistTranslationOverrideToNeon(
  collection: TranslationCollectionName,
  slug: string,
  localeCode: string,
  record: TranslationStoreRecord
): Promise<void> {
  const shortLoc = localeCode.slice(0, 2).toLowerCase();
  if (!hydratedTranslationOverrides[collection]) hydratedTranslationOverrides[collection] = {};
  if (!hydratedTranslationOverrides[collection][slug]) hydratedTranslationOverrides[collection][slug] = {};
  hydratedTranslationOverrides[collection][slug][shortLoc] = record;

  if (!isNeonDatabaseConfigured()) return;
  try {
    await ensureRagTrainingSchema();
    const sql = getNeonSql();
    const overrideKey = `${collection}:${slug}:${shortLoc}`;
    await sql`
      INSERT INTO cms_translation_overrides (override_key, collection, slug, locale_code, record_json, updated_at)
      VALUES (${overrideKey}, ${collection}, ${slug}, ${shortLoc}, ${JSON.stringify(record)}::jsonb, NOW())
      ON CONFLICT (override_key) DO UPDATE SET
        record_json = EXCLUDED.record_json,
        updated_at = NOW()
    `;
  } catch (err) {
    console.warn('[neon-cms-store] Failed to persist translation override:', err);
  }
}

export async function persistVideoTranscriptToNeon(
  videoKey: string,
  record: VideoTranscriptRecord,
  slug?: string
): Promise<void> {
  hydratedVideoTranscripts[videoKey] = record;
  if (slug) hydratedVideoTranscripts[slug] = record;

  if (!isNeonDatabaseConfigured()) return;
  try {
    await ensureRagTrainingSchema();
    const sql = getNeonSql();
    await sql`
      INSERT INTO cms_video_transcripts (video_key, slug, youtube_video_id, record_json, updated_at)
      VALUES (${videoKey}, ${slug || null}, ${record.key || null}, ${JSON.stringify(record)}::jsonb, NOW())
      ON CONFLICT (video_key) DO UPDATE SET
        slug = COALESCE(EXCLUDED.slug, cms_video_transcripts.slug),
        youtube_video_id = COALESCE(EXCLUDED.youtube_video_id, cms_video_transcripts.youtube_video_id),
        record_json = EXCLUDED.record_json,
        updated_at = NOW()
    `;
  } catch (err) {
    console.warn('[neon-cms-store] Failed to persist video transcript:', err);
  }
}

export async function persistVideoPublishStateToNeon(
  videoKey: string,
  entry: {
    status: VideoTranscriptPublishStatus;
    publishedAt?: string | null;
    updatedAt: string;
    spokenLanguageOverride?: VideoSpokenLanguage | null;
    seriesSlugOverride?: string | null;
    editorNote?: string | null;
  }
): Promise<void> {
  hydratedVideoPublishStates[videoKey] = entry;
  sharedState.hydratedVideoPublishStates = hydratedVideoPublishStates;

  if (!isNeonDatabaseConfigured()) return;
  try {
    await ensureRagTrainingSchema();
    const sql = getNeonSql();
    const metaJson = {
      spokenLanguageOverride: entry.spokenLanguageOverride ?? null,
      seriesSlugOverride: entry.seriesSlugOverride ?? null,
      editorNote: entry.editorNote ?? null,
    };
    await sql`
      INSERT INTO cms_video_transcript_publish_state (video_key, status, meta_json, published_at, updated_at)
      VALUES (
        ${videoKey},
        ${entry.status},
        ${JSON.stringify(metaJson)}::jsonb,
        ${entry.publishedAt ? entry.publishedAt : null},
        NOW()
      )
      ON CONFLICT (video_key) DO UPDATE SET
        status = EXCLUDED.status,
        meta_json = EXCLUDED.meta_json,
        published_at = COALESCE(EXCLUDED.published_at, cms_video_transcript_publish_state.published_at),
        updated_at = NOW()
    `;
  } catch (err) {
    console.warn('[neon-cms-store] Failed to persist video publish state:', err);
  }
}

export async function saveVideoTranscriptRevisionToNeon(
  videoKey: string,
  record: VideoTranscriptRecord,
  note?: string
): Promise<void> {
  if (!isNeonDatabaseConfigured()) return;
  try {
    await ensureRagTrainingSchema();
    const sql = getNeonSql();
    const revId = `vtr_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`;
    await sql`
      INSERT INTO cms_video_transcript_revisions (revision_id, video_key, record_json, note, created_at)
      VALUES (${revId}, ${videoKey}, ${JSON.stringify(record)}::jsonb, ${note || null}, NOW())
    `;
  } catch (err) {
    console.warn('[neon-cms-store] Failed to save video transcript revision:', err);
  }
}

export async function getVideoTranscriptRevisionsFromNeon(
  videoKey: string,
  limit = 12
): Promise<Array<{ revisionId: string; createdAt: string; note: string | null; wordCount: number; method: string; record: VideoTranscriptRecord }>> {
  if (!isNeonDatabaseConfigured()) return [];
  try {
    await ensureRagTrainingSchema();
    const sql = getNeonSql();
    const rows = (await sql`
      SELECT revision_id, record_json, note, created_at
      FROM cms_video_transcript_revisions
      WHERE video_key = ${videoKey}
      ORDER BY created_at DESC
      LIMIT ${limit}
    `) as unknown as Array<{
      revision_id: string;
      record_json: VideoTranscriptRecord;
      note: string | null;
      created_at: string;
    }>;
    return rows.map((r) => ({
      revisionId: String(r.revision_id),
      createdAt: new Date(String(r.created_at)).toISOString(),
      note: r.note,
      wordCount: r.record_json?.wordCount || 0,
      method: r.record_json?.method || 'professor_edited',
      record: r.record_json,
    }));
  } catch {
    return [];
  }
}

export function setHydratedDamOverlayMirror(next: DamOverlayState): void {
  hydratedDamOverlay = next;
  sharedState.hydratedDamOverlay = next;
}

export async function persistDamCustomGalleryToNeon(
  gallery: Omit<DamCuratedGallery, 'photoCount'>
): Promise<void> {
  if (!isNeonDatabaseConfigured()) return;
  try {
    await ensureRagTrainingSchema();
    const sql = getNeonSql();
    await sql`
      INSERT INTO cms_curated_galleries (gallery_slug, origin_type, gallery_json, updated_at)
      VALUES (${gallery.gallerySlug}, ${gallery.originType}, ${JSON.stringify(gallery)}::jsonb, NOW())
      ON CONFLICT (gallery_slug) DO UPDATE SET
        origin_type = EXCLUDED.origin_type,
        gallery_json = EXCLUDED.gallery_json,
        updated_at = NOW()
    `;
  } catch (err) {
    console.warn('[neon-cms-store] Failed to persist DAM gallery:', err);
  }
}

export async function deleteDamCustomGalleryFromNeon(gallerySlug: string): Promise<void> {
  if (!isNeonDatabaseConfigured()) return;
  try {
    await ensureRagTrainingSchema();
    const sql = getNeonSql();
    await sql`DELETE FROM cms_curated_galleries WHERE gallery_slug = ${gallerySlug}`;
    await sql`DELETE FROM cms_gallery_photo_links WHERE gallery_slug = ${gallerySlug}`;
  } catch (err) {
    console.warn('[neon-cms-store] Failed to delete DAM gallery:', err);
  }
}

export async function persistDamPhotoOverrideToNeon(
  photoAssetId: string,
  override: DamOverlayState['photoMetadataOverrides'][string]
): Promise<void> {
  if (!isNeonDatabaseConfigured()) return;
  try {
    await ensureRagTrainingSchema();
    const sql = getNeonSql();
    await sql`
      INSERT INTO cms_media_photo_overrides (photo_asset_id, override_json, updated_at)
      VALUES (${photoAssetId}, ${JSON.stringify(override)}::jsonb, NOW())
      ON CONFLICT (photo_asset_id) DO UPDATE SET
        override_json = EXCLUDED.override_json,
        updated_at = NOW()
    `;
  } catch (err) {
    console.warn('[neon-cms-store] Failed to persist DAM photo override:', err);
  }
}

export async function persistDamGalleryLinkToNeon(link: DamGalleryPhotoLink): Promise<void> {
  if (!isNeonDatabaseConfigured()) return;
  try {
    await ensureRagTrainingSchema();
    const sql = getNeonSql();
    await sql`
      INSERT INTO cms_gallery_photo_links (gallery_slug, photo_asset_id, sort_order, is_cover, caption_override_fa, added_at)
      VALUES (${link.gallerySlug}, ${link.photoAssetId}, ${link.sortOrder}, ${link.isCover}, ${link.captionOverrideFa ?? null}, NOW())
      ON CONFLICT (gallery_slug, photo_asset_id) DO UPDATE SET
        sort_order = EXCLUDED.sort_order,
        is_cover = EXCLUDED.is_cover,
        caption_override_fa = EXCLUDED.caption_override_fa
    `;
  } catch (err) {
    console.warn('[neon-cms-store] Failed to persist DAM gallery link:', err);
  }
}

export async function deleteDamGalleryLinkFromNeon(
  gallerySlug: string,
  photoAssetId: string
): Promise<void> {
  if (!isNeonDatabaseConfigured()) return;
  try {
    await ensureRagTrainingSchema();
    const sql = getNeonSql();
    await sql`
      DELETE FROM cms_gallery_photo_links
      WHERE gallery_slug = ${gallerySlug} AND photo_asset_id = ${photoAssetId}
    `;
  } catch (err) {
    console.warn('[neon-cms-store] Failed to delete DAM gallery link:', err);
  }
}
