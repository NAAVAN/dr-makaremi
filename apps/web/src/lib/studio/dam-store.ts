import fs from 'node:fs';
import path from 'node:path';
import type {
  Artwork,
  ArtworkVoiceMessage,
  DamCuratedGallery,
  DamGalleryPhotoLink,
  DamOverlayState,
  DamPhotoAsset,
  GalleryImageAsset,
} from '@makaremi/shared';
import {
  loadDamOverlayState,
  loadFlickrPhotosCatalog,
  loadVaultArtworks,
  writeDamOverlayState,
  type RawFlickrCatalogPhoto,
} from '@/lib/vault-loader';
import { loadWorkEnrichmentsMap } from '@/lib/studio/overlays';
import {
  bumpKnowledgeBaseVersion,
  deleteDamCustomGalleryFromNeon,
  deleteDamGalleryLinkFromNeon,
  getDynamicDamOverlaySync,
  persistDamCustomGalleryToNeon,
  persistDamGalleryLinkToNeon,
  persistDamPhotoOverrideToNeon,
  setHydratedDamOverlayMirror,
} from '@/lib/studio/neon-cms-store';

let cachedHasLocalArchive: boolean | null = null;

function hasLocalFlickrArchiveOnDisk(): boolean {
  if (cachedHasLocalArchive !== null) return cachedHasLocalArchive;
  const candidates = [
    path.resolve(process.cwd(), '.data', 'flickr-archive', 'originals'),
    path.resolve(process.cwd(), '..', '..', '.data', 'flickr-archive', 'originals'),
    path.resolve(process.cwd(), '..', '.data', 'flickr-archive', 'originals'),
  ];
  cachedHasLocalArchive = candidates.some((dir) => fs.existsSync(dir));
  return cachedHasLocalArchive;
}

/**
 * Storage-Agnostic URL Resolver (Zero Lock-In for Future Independent Vercel / R2 Account):
 *   1. Explicit R2_PUBLIC_BASE_URL env override (when Cloudflare R2 is active)
 *   2. Explicit cdnOriginalUrl / cdnThumbUrl promoted to Vercel Blob or R2
 *   3. Local `.data/flickr-archive/` high-speed route `/api/flickr-media/[kind]/[id]` when running locally
 *   4. Direct `https://live.staticflickr.com/...` URL seamlessly on preview/production before CDN promotion
 */
export function resolveFlickrPhotoUrls(raw: RawFlickrCatalogPhoto): {
  originalUrl: string;
  thumbUrl: string;
} {
  const r2Base = (process.env.R2_PUBLIC_BASE_URL || '').trim().replace(/\/+$/, '');
  if (r2Base && raw.localOriginalRelPath) {
    return {
      originalUrl: `${r2Base}/flickr/${raw.localOriginalRelPath}`,
      thumbUrl: raw.localThumbRelPath
        ? `${r2Base}/flickr/${raw.localThumbRelPath}`
        : `${r2Base}/flickr/${raw.localOriginalRelPath}`,
    };
  }

  if (raw.cdnOriginalUrl && raw.cdnOriginalUrl.startsWith('https://')) {
    return {
      originalUrl: raw.cdnOriginalUrl,
      thumbUrl:
        raw.cdnThumbUrl && raw.cdnThumbUrl.startsWith('https://')
          ? raw.cdnThumbUrl
          : raw.cdnOriginalUrl,
    };
  }

  if (hasLocalFlickrArchiveOnDisk() && raw.localOriginalRelPath) {
    return {
      originalUrl: `/api/flickr-media/originals/${raw.flickrId}`,
      thumbUrl: raw.localThumbRelPath
        ? `/api/flickr-media/thumbs/${raw.flickrId}`
        : `/api/flickr-media/originals/${raw.flickrId}`,
    };
  }

  return {
    originalUrl: raw.flickrOriginalUrl,
    thumbUrl: raw.flickrThumbUrl || raw.flickrOriginalUrl,
  };
}

/**
 * Returns the merged authoritative DAM overlay state combining local signed JSON
 * and Neon Postgres hydrated state (so both local dev and Vercel Serverless stay 100% in sync).
 */
export function getMergedDamOverlayStateSync(): DamOverlayState {
  const disk = loadDamOverlayState();
  const neon = getDynamicDamOverlaySync();
  if (!neon) return disk;

  return {
    version: neon.version || disk.version || '1.0.0',
    updatedAt:
      (neon.updatedAt || '') > (disk.updatedAt || '') ? neon.updatedAt : disk.updatedAt,
    customGalleries: { ...disk.customGalleries, ...neon.customGalleries },
    photoMetadataOverrides: {
      ...disk.photoMetadataOverrides,
      ...neon.photoMetadataOverrides,
    },
    links: { ...disk.links, ...neon.links },
  };
}

function buildVoiceIndexByPhotoAssetId(): Map<string, ArtworkVoiceMessage[]> {
  const enrichments = loadWorkEnrichmentsMap();
  const map = new Map<string, ArtworkVoiceMessage[]>();
  for (const overlay of Object.values(enrichments)) {
    for (const msg of overlay.artworkVoiceMessages || []) {
      const keys = new Set<string>();
      if (msg.photoAssetId) keys.add(msg.photoAssetId);
      if (msg.plateId && String(msg.plateId).startsWith('flickr:')) {
        keys.add(String(msg.plateId));
      }
      if (msg.plateImageUrl) {
        const m = /\/api\/flickr-media\/(?:originals|thumbs)\/(\d+)/.exec(msg.plateImageUrl);
        if (m) keys.add(`flickr:${m[1]}`);
      }
      for (const k of keys) {
        const list = map.get(k) || [];
        if (!list.some((x) => x.id === msg.id)) {
          list.push(msg);
          map.set(k, list);
        }
      }
    }
  }
  return map;
}

/**
 * Builds the complete unified Photo Bank (992 Flickr Photos + 856 Vault Artwork Plates)
 * following the Single Source of Truth (SSOT) & Many-to-Many DAM Architecture.
 */
export function buildUnifiedDamPhotoBankSync(): {
  photos: DamPhotoAsset[];
  galleries: DamCuratedGallery[];
  links: DamGalleryPhotoLink[];
  stats: {
    totalPhotos: number;
    flickrPhotosCount: number;
    vaultPlatesCount: number;
    unassignedFlickrCount: number;
    multiGalleryPhotosCount: number;
    totalGalleriesCount: number;
    customGalleriesCount: number;
  };
} {
  const flickrCatalog = loadFlickrPhotosCatalog();
  const vaultArtworks = loadVaultArtworks();
  const damState = getMergedDamOverlayStateSync();
  const voiceMap = buildVoiceIndexByPhotoAssetId();

  // Index many-to-many links by photoAssetId and by gallerySlug
  const linksList = Object.values(damState.links || {});
  const linksByPhoto = new Map<string, DamGalleryPhotoLink[]>();
  const linksByGallery = new Map<string, DamGalleryPhotoLink[]>();

  for (const lk of linksList) {
    const pArr = linksByPhoto.get(lk.photoAssetId) || [];
    pArr.push(lk);
    linksByPhoto.set(lk.photoAssetId, pArr);

    const gArr = linksByGallery.get(lk.gallerySlug) || [];
    gArr.push(lk);
    linksByGallery.set(lk.gallerySlug, gArr);
  }

  for (const gArr of linksByGallery.values()) {
    gArr.sort((a, b) => a.sortOrder - b.sortOrder || a.addedAt.localeCompare(b.addedAt));
  }

  const photos: DamPhotoAsset[] = [];
  const photoById = new Map<string, DamPhotoAsset>();

  // 1. All Migrated Flickr Photos (992)
  for (const raw of flickrCatalog.photos || []) {
    const urls = resolveFlickrPhotoUrls(raw);
    const metaOv = damState.photoMetadataOverrides?.[raw.photoAssetId];
    const gallerySlugs = (linksByPhoto.get(raw.photoAssetId) || []).map((l) => l.gallerySlug);
    const asset: DamPhotoAsset = {
      photoAssetId: raw.photoAssetId,
      sourceType: 'flickr',
      flickrId: raw.flickrId,
      streamOrder: raw.streamOrder,
      originalTitle: raw.originalTitle,
      originalFilename: raw.originalFilename,
      displayTitleFa: metaOv?.displayTitleFa ?? null,
      displayTitleFr: metaOv?.displayTitleFr ?? null,
      displayTitleEn: metaOv?.displayTitleEn ?? null,
      descriptionRaw: metaOv?.descriptionRaw ?? raw.descriptionRaw ?? null,
      flickrPageUrl: raw.flickrPageUrl ?? null,
      bestSizeKey: raw.bestSizeKey ?? null,
      flickrOriginalUrl: raw.flickrOriginalUrl,
      flickrThumbUrl: raw.flickrThumbUrl,
      localOriginalRelPath: raw.localOriginalRelPath ?? null,
      localThumbRelPath: raw.localThumbRelPath ?? null,
      cdnOriginalUrl: raw.cdnOriginalUrl ?? null,
      cdnThumbUrl: raw.cdnThumbUrl ?? null,
      resolvedOriginalUrl: urls.originalUrl,
      resolvedThumbUrl: urls.thumbUrl,
      width: raw.width ?? null,
      height: raw.height ?? null,
      fileBytes: raw.fileBytes ?? null,
      mimeType: raw.mimeType ?? 'image/jpeg',
      sha256Hex: raw.sha256Hex ?? null,
      dhashHex: raw.dhashHex ?? null,
      matchedVaultArtworkSlug: raw.matchedVaultArtworkSlug ?? null,
      duplicateOfFlickrId: raw.duplicateOfFlickrId ?? null,
      gallerySlugs,
      hasVoiceMessage: (voiceMap.get(raw.photoAssetId)?.length || 0) > 0,
      updatedAt: metaOv?.updatedAt,
    };
    photos.push(asset);
    photoById.set(asset.photoAssetId, asset);
  }

  // 2. Existing Immutable Vault Artwork Plates (856 across 29 series) — can ALSO be cross-linked into multiple galleries!
  for (const art of vaultArtworks) {
    const imgs = art.gallery_images || [];
    imgs.forEach((img, idx) => {
      const assetId = `vault:${art.slug}:${img.id || idx}`;
      const metaOv = damState.photoMetadataOverrides?.[assetId];
      const extraGalleries = (linksByPhoto.get(assetId) || []).map((l) => l.gallerySlug);
      const gallerySlugs = Array.from(new Set([art.slug, ...extraGalleries]));
      const asset: DamPhotoAsset = {
        photoAssetId: assetId,
        sourceType: 'vault',
        originalTitle: img.title || `${art.slug} #${idx + 1}`,
        originalFilename: path.basename((img.url || '').split('?')[0] || `${art.slug}-${idx + 1}.jpg`),
        displayTitleFa: metaOv?.displayTitleFa ?? null,
        displayTitleFr: metaOv?.displayTitleFr ?? null,
        displayTitleEn: metaOv?.displayTitleEn ?? null,
        descriptionRaw: metaOv?.descriptionRaw ?? null,
        resolvedOriginalUrl: img.url,
        resolvedThumbUrl: img.url,
        width: img.width ?? null,
        height: img.height ?? null,
        gallerySlugs,
        hasVoiceMessage: (voiceMap.get(assetId)?.length || 0) > 0,
        updatedAt: metaOv?.updatedAt,
      };
      photos.push(asset);
      photoById.set(asset.photoAssetId, asset);
    });
  }

  // 3. Build Unified Galleries List (Custom Galleries + 29 Vault Series)
  const galleries: DamCuratedGallery[] = [];
  const seenGallerySlugs = new Set<string>();

  for (const cg of Object.values(damState.customGalleries || {})) {
    seenGallerySlugs.add(cg.gallerySlug);
    const gLinks = linksByGallery.get(cg.gallerySlug) || [];
    const coverLink = gLinks.find((l) => l.isCover) || gLinks[0];
    const coverAsset = coverLink ? photoById.get(coverLink.photoAssetId) : null;
    galleries.push({
      ...cg,
      originType: 'custom_gallery',
      coverPhotoAssetId: coverLink?.photoAssetId || cg.coverPhotoAssetId || null,
      coverImageUrl: coverAsset?.resolvedThumbUrl || cg.coverImageUrl || null,
      photoCount: gLinks.length,
    });
  }

  for (let i = 0; i < vaultArtworks.length; i++) {
    const art = vaultArtworks[i];
    if (seenGallerySlugs.has(art.slug)) continue;
    seenGallerySlugs.add(art.slug);
    const trFa = art.translations?.find((t) => t.languages_code.startsWith('fa')) || art.translations?.[0];
    const trFr = art.translations?.find((t) => t.languages_code.startsWith('fr'));
    const trEn = art.translations?.find((t) => t.languages_code.startsWith('en'));
    const extraLinks = linksByGallery.get(art.slug) || [];
    const coverLink = extraLinks.find((l) => l.isCover);
    const coverAsset = coverLink ? photoById.get(coverLink.photoAssetId) : null;
    const baseCount = art.gallery_images?.length || 0;
    galleries.push({
      gallerySlug: art.slug,
      originType: 'vault_series',
      titleFa: trFa?.title || art.slug,
      titleFr: trFr?.title || null,
      titleEn: trEn?.title || null,
      descriptionFa: trFa?.description_markdown || null,
      descriptionFr: trFr?.description_markdown || null,
      descriptionEn: trEn?.description_markdown || null,
      year: art.year,
      medium: art.medium,
      artform: art.artform,
      isPublished: art.status === 'published',
      sortOrder: 100 + i,
      coverPhotoAssetId: coverLink?.photoAssetId || null,
      coverImageUrl: coverAsset?.resolvedThumbUrl || art.image_url || art.gallery_images?.[0]?.url || null,
      photoCount: baseCount + extraLinks.length,
      createdAt: art.created_at,
    });
  }

  galleries.sort((a, b) => a.sortOrder - b.sortOrder);

  const flickrPhotosCount = flickrCatalog.photos?.length || 0;
  const vaultPlatesCount = photos.length - flickrPhotosCount;
  const unassignedFlickrCount = photos.filter(
    (p) => p.sourceType === 'flickr' && p.gallerySlugs.length === 0
  ).length;
  const multiGalleryPhotosCount = photos.filter((p) => p.gallerySlugs.length >= 2).length;

  return {
    photos,
    galleries,
    links: linksList,
    stats: {
      totalPhotos: photos.length,
      flickrPhotosCount,
      vaultPlatesCount,
      unassignedFlickrCount,
      multiGalleryPhotosCount,
      totalGalleriesCount: galleries.length,
      customGalleriesCount: Object.keys(damState.customGalleries || {}).length,
    },
  };
}

/**
 * Merges DAM many-to-many Flickr/Cross-Gallery photo assignments & custom galleries
 * non-destructively onto the live `Artwork[]` collection served to `/[locale]/art` & `/[locale]/gallery`,
 * INCLUDING automatic Cross-Gallery Voice Message Inheritance!
 */
export function applyDamOverlayToArtworksSync(baseArtworks: Artwork[]): Artwork[] {
  const damState = getMergedDamOverlayStateSync();
  const hasCustomGalleries = Object.keys(damState.customGalleries || {}).length > 0;
  const hasLinks = Object.keys(damState.links || {}).length > 0;
  if (!hasCustomGalleries && !hasLinks) {
    return baseArtworks;
  }

  const { photos } = buildUnifiedDamPhotoBankSync();
  const photoById = new Map(photos.map((p) => [p.photoAssetId, p]));
  const voiceMap = buildVoiceIndexByPhotoAssetId();

  const linksByGallery = new Map<string, DamGalleryPhotoLink[]>();
  for (const lk of Object.values(damState.links || {})) {
    const arr = linksByGallery.get(lk.gallerySlug) || [];
    arr.push(lk);
    linksByGallery.set(lk.gallerySlug, arr);
  }
  for (const arr of linksByGallery.values()) {
    arr.sort((a, b) => a.sortOrder - b.sortOrder || a.addedAt.localeCompare(b.addedAt));
  }

  const buildPlateFromLink = (lk: DamGalleryPhotoLink, fallbackIndex: number): GalleryImageAsset | null => {
    const asset = photoById.get(lk.photoAssetId);
    if (!asset) return null;
    const numericId =
      asset.flickrId && /^\d+$/.test(asset.flickrId)
        ? Number(asset.flickrId.slice(-9))
        : 900000000 + fallbackIndex;
    return {
      id: numericId,
      url: asset.resolvedOriginalUrl,
      thumb_url: asset.resolvedThumbUrl,
      title: lk.captionOverrideFa || asset.displayTitleFa || asset.originalTitle,
      alt: asset.displayTitleFa || asset.originalTitle,
      width: asset.width ?? null,
      height: asset.height ?? null,
      photo_asset_id: asset.photoAssetId,
      source_type: asset.sourceType,
    };
  };

  const inheritVoicesForPlates = (
    existingVoices: ArtworkVoiceMessage[] | undefined,
    plates: GalleryImageAsset[]
  ): ArtworkVoiceMessage[] | undefined => {
    const combined = [...(existingVoices || [])];
    const seenIds = new Set(combined.map((v) => v.id));
    for (const pl of plates) {
      if (!pl.photo_asset_id) continue;
      for (const v of voiceMap.get(pl.photo_asset_id) || []) {
        if (!seenIds.has(v.id)) {
          combined.push(v);
          seenIds.add(v.id);
        }
      }
    }
    return combined.length > 0 ? combined : undefined;
  };

  // 1. Enrich existing 29 Vault Series with any additional DAM-assigned photos + canonical photo_asset_id
  const enrichedExisting = baseArtworks.map((art) => {
    const taggedBasePlates: GalleryImageAsset[] = (art.gallery_images || []).map((img, idx) => ({
      ...img,
      photo_asset_id: img.photo_asset_id || `vault:${art.slug}:${img.id || idx}`,
      source_type: img.source_type || 'vault',
    }));

    const extraLinks = linksByGallery.get(art.slug) || [];
    if (extraLinks.length === 0) {
      return {
        ...art,
        gallery_images: taggedBasePlates,
      };
    }

    const existingAssetIds = new Set(taggedBasePlates.map((p) => p.photo_asset_id));
    const addedPlates: GalleryImageAsset[] = [];
    let coverUrlOverride: string | null = null;

    extraLinks.forEach((lk, idx) => {
      const plate = buildPlateFromLink(lk, idx);
      if (!plate) return;
      if (lk.isCover) coverUrlOverride = plate.url;
      if (!existingAssetIds.has(plate.photo_asset_id)) {
        addedPlates.push(plate);
        existingAssetIds.add(plate.photo_asset_id);
      }
    });

    const mergedPlates = [...addedPlates, ...taggedBasePlates];
    return {
      ...art,
      image_url: coverUrlOverride || art.image_url || mergedPlates[0]?.url || null,
      gallery_images: mergedPlates,
      voice_messages: inheritVoicesForPlates(art.voice_messages, mergedPlates),
    };
  });

  // 2. Build Published Custom Curated Galleries created in Pishkhan
  const existingSlugs = new Set(enrichedExisting.map((a) => a.slug));
  const customArtworks: Artwork[] = [];
  const sortedCustom = Object.values(damState.customGalleries || {})
    .filter((g) => g.isPublished && !existingSlugs.has(g.gallerySlug))
    .sort((a, b) => a.sortOrder - b.sortOrder);

  for (const cg of sortedCustom) {
    const gLinks = linksByGallery.get(cg.gallerySlug) || [];
    const plates: GalleryImageAsset[] = [];
    let coverUrl: string | null = null;
    gLinks.forEach((lk, idx) => {
      const plate = buildPlateFromLink(lk, idx);
      if (!plate) return;
      if (lk.isCover) coverUrl = plate.url;
      plates.push(plate);
    });
    if (plates.length === 0) continue; // Only show published custom galleries that have at least 1 assigned photo

    const artId = `dam-gallery-${cg.gallerySlug}`;
    const translations = [
      {
        id: `${artId}-fa`,
        artworks_id: artId,
        languages_code: 'fa-IR',
        title: cg.titleFa,
        description_markdown: cg.descriptionFa || null,
      },
    ];
    if (cg.titleFr) {
      translations.push({
        id: `${artId}-fr`,
        artworks_id: artId,
        languages_code: 'fr-FR',
        title: cg.titleFr,
        description_markdown: cg.descriptionFr || cg.descriptionFa || null,
      });
    }
    if (cg.titleEn) {
      translations.push({
        id: `${artId}-en`,
        artworks_id: artId,
        languages_code: 'en',
        title: cg.titleEn,
        description_markdown: cg.descriptionEn || cg.descriptionFa || null,
      });
    }

    customArtworks.push({
      id: artId,
      slug: cg.gallerySlug,
      iiif_image_id: cg.gallerySlug,
      image_url: coverUrl || plates[0]?.url || null,
      gallery_images: plates,
      year: cg.year || new Date().getFullYear(),
      medium: cg.medium || 'خط‌نقاشی روی بوم / کاغذ',
      artform: cg.artform || 'calligraphy',
      voice_messages: inheritVoicesForPlates(undefined, plates),
      status: 'published',
      created_at: cg.createdAt || new Date().toISOString(),
      translations,
    });
  }

  return [...customArtworks, ...enrichedExisting];
}

// -----------------------------------------------------------------------------
// Authoritative Write Mutations (Persist to BOTH Neon Postgres + Local Overlay)
// -----------------------------------------------------------------------------

function saveMergedStateLocally(next: DamOverlayState): void {
  next.updatedAt = new Date().toISOString();
  setHydratedDamOverlayMirror(next);
  writeDamOverlayState(next);
}

export async function assignPhotosToGalleries(input: {
  photoAssetIds: string[];
  gallerySlugs: string[];
  mode: 'add' | 'remove' | 'set_for_single_photo';
}): Promise<{ updatedLinks: number }> {
  const state = structuredClone(getMergedDamOverlayStateSync());
  const now = new Date().toISOString();
  let changed = 0;

  if (input.mode === 'set_for_single_photo' && input.photoAssetIds.length === 1) {
    const pid = input.photoAssetIds[0];
    const targetSet = new Set(input.gallerySlugs);
    // Remove links not in targetSet
    for (const [key, lk] of Object.entries(state.links)) {
      if (lk.photoAssetId === pid && !targetSet.has(lk.gallerySlug)) {
        delete state.links[key];
        await deleteDamGalleryLinkFromNeon(lk.gallerySlug, pid);
        changed++;
      }
    }
    // Add links in targetSet
    for (const gSlug of targetSet) {
      const key = `${gSlug}::${pid}`;
      if (!state.links[key]) {
        const currentMax = Object.values(state.links)
          .filter((l) => l.gallerySlug === gSlug)
          .reduce((m, l) => Math.max(m, l.sortOrder), -1);
        const link: DamGalleryPhotoLink = {
          gallerySlug: gSlug,
          photoAssetId: pid,
          sortOrder: currentMax + 1,
          isCover: false,
          captionOverrideFa: null,
          addedAt: now,
        };
        state.links[key] = link;
        await persistDamGalleryLinkToNeon(link);
        changed++;
      }
    }
  } else if (input.mode === 'add') {
    for (const gSlug of input.gallerySlugs) {
      let nextOrder =
        Object.values(state.links)
          .filter((l) => l.gallerySlug === gSlug)
          .reduce((m, l) => Math.max(m, l.sortOrder), -1) + 1;

      for (const pid of input.photoAssetIds) {
        const key = `${gSlug}::${pid}`;
        if (!state.links[key]) {
          const link: DamGalleryPhotoLink = {
            gallerySlug: gSlug,
            photoAssetId: pid,
            sortOrder: nextOrder++,
            isCover: false,
            captionOverrideFa: null,
            addedAt: now,
          };
          state.links[key] = link;
          await persistDamGalleryLinkToNeon(link);
          changed++;
        }
      }
    }
  } else if (input.mode === 'remove') {
    for (const gSlug of input.gallerySlugs) {
      for (const pid of input.photoAssetIds) {
        const key = `${gSlug}::${pid}`;
        if (state.links[key]) {
          delete state.links[key];
          await deleteDamGalleryLinkFromNeon(gSlug, pid);
          changed++;
        }
      }
    }
  }

  saveMergedStateLocally(state);
  await bumpKnowledgeBaseVersion(`dam_assign:${input.mode}:${changed}`, 'artworks', input.gallerySlugs[0] || 'dam');
  return { updatedLinks: changed };
}

export async function reorderGalleryPhotos(
  gallerySlug: string,
  orderedPhotoAssetIds: string[]
): Promise<void> {
  const state = structuredClone(getMergedDamOverlayStateSync());
  for (let i = 0; i < orderedPhotoAssetIds.length; i++) {
    const pid = orderedPhotoAssetIds[i];
    const key = `${gallerySlug}::${pid}`;
    if (state.links[key]) {
      state.links[key].sortOrder = i;
      await persistDamGalleryLinkToNeon(state.links[key]);
    }
  }
  saveMergedStateLocally(state);
  await bumpKnowledgeBaseVersion(`dam_reorder:${gallerySlug}`, 'artworks', gallerySlug);
}

export async function setGalleryCoverPhoto(
  gallerySlug: string,
  photoAssetId: string
): Promise<void> {
  const state = structuredClone(getMergedDamOverlayStateSync());
  const now = new Date().toISOString();

  for (const lk of Object.values(state.links)) {
    if (lk.gallerySlug === gallerySlug && lk.isCover && lk.photoAssetId !== photoAssetId) {
      lk.isCover = false;
      await persistDamGalleryLinkToNeon(lk);
    }
  }

  const key = `${gallerySlug}::${photoAssetId}`;
  if (!state.links[key]) {
    state.links[key] = {
      gallerySlug,
      photoAssetId,
      sortOrder: 0,
      isCover: true,
      captionOverrideFa: null,
      addedAt: now,
    };
  } else {
    state.links[key].isCover = true;
  }
  await persistDamGalleryLinkToNeon(state.links[key]);
  saveMergedStateLocally(state);
  await bumpKnowledgeBaseVersion(`dam_cover:${gallerySlug}`, 'artworks', gallerySlug);
}

export async function upsertCustomCuratedGallery(
  input: Omit<DamCuratedGallery, 'photoCount' | 'originType'>
): Promise<Omit<DamCuratedGallery, 'photoCount'>> {
  const state = structuredClone(getMergedDamOverlayStateSync());
  const now = new Date().toISOString();
  const existing = state.customGalleries[input.gallerySlug];
  const record: Omit<DamCuratedGallery, 'photoCount'> = {
    ...input,
    originType: 'custom_gallery',
    createdAt: existing?.createdAt || now,
    updatedAt: now,
  };
  state.customGalleries[input.gallerySlug] = record;
  await persistDamCustomGalleryToNeon(record);
  saveMergedStateLocally(state);
  await bumpKnowledgeBaseVersion(`dam_gallery_upsert:${input.gallerySlug}`, 'artworks', input.gallerySlug);
  return record;
}

export async function deleteCustomCuratedGallery(gallerySlug: string): Promise<void> {
  const state = structuredClone(getMergedDamOverlayStateSync());
  delete state.customGalleries[gallerySlug];
  for (const [k, lk] of Object.entries(state.links)) {
    if (lk.gallerySlug === gallerySlug) delete state.links[k];
  }
  await deleteDamCustomGalleryFromNeon(gallerySlug);
  saveMergedStateLocally(state);
  await bumpKnowledgeBaseVersion(`dam_gallery_delete:${gallerySlug}`, 'artworks', gallerySlug);
}

export async function updateDamPhotoMetadata(
  photoAssetId: string,
  meta: {
    displayTitleFa?: string | null;
    displayTitleFr?: string | null;
    displayTitleEn?: string | null;
    descriptionRaw?: string | null;
  }
): Promise<void> {
  const state = structuredClone(getMergedDamOverlayStateSync());
  const record = {
    displayTitleFa: meta.displayTitleFa ?? null,
    displayTitleFr: meta.displayTitleFr ?? null,
    displayTitleEn: meta.displayTitleEn ?? null,
    descriptionRaw: meta.descriptionRaw ?? null,
    updatedAt: new Date().toISOString(),
  };
  state.photoMetadataOverrides[photoAssetId] = record;
  await persistDamPhotoOverrideToNeon(photoAssetId, record);
  saveMergedStateLocally(state);
  await bumpKnowledgeBaseVersion(`dam_photo_meta:${photoAssetId}`, 'artworks', photoAssetId);
}
