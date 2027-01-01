import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { revalidatePath } from 'next/cache';
import { isStudioRequestAuthorized } from '@/lib/studio/auth';
import { hydrateDynamicCmsFromNeonIfNeeded } from '@/lib/studio/neon-cms-store';
import {
  buildUnifiedDamPhotoBankSync,
  updateDamPhotoMetadata,
} from '@/lib/studio/dam-store';
import { invalidateCmsCollectionsCache } from '@/lib/cms';
import { loadFlickrPhotosCatalog } from '@/lib/vault-loader';

const UpdatePhotoMetaSchema = z.object({
  photoAssetId: z.string().trim().min(2).max(200),
  displayTitleFa: z.string().trim().max(240).nullable().optional(),
  displayTitleFr: z.string().trim().max(240).nullable().optional(),
  displayTitleEn: z.string().trim().max(240).nullable().optional(),
  descriptionRaw: z.string().trim().max(4000).nullable().optional(),
});

export async function GET(request: NextRequest) {
  if (!isStudioRequestAuthorized(request)) {
    return NextResponse.json({ ok: false, error: 'Unauthorized' }, { status: 401 });
  }

  await hydrateDynamicCmsFromNeonIfNeeded();
  const { photos, galleries, stats } = buildUnifiedDamPhotoBankSync();
  const flickrCatalog = loadFlickrPhotosCatalog();

  const url = request.nextUrl;
  const source = (url.searchParams.get('source') || 'all').toLowerCase(); // all | flickr | vault
  const filter = (url.searchParams.get('filter') || 'all').toLowerCase(); // all | unassigned | assigned | multi | voice | duplicates
  const gallerySlug = (url.searchParams.get('gallery') || '').trim();
  const q = (url.searchParams.get('q') || '').trim().toLowerCase();
  const page = Math.max(1, Number(url.searchParams.get('page') || 1));
  const pageSize = Math.min(120, Math.max(12, Number(url.searchParams.get('pageSize') || 48)));

  const filtered = photos.filter((p) => {
    if (source === 'flickr' && p.sourceType !== 'flickr') return false;
    if (source === 'vault' && p.sourceType !== 'vault') return false;
    if (filter === 'unassigned' && p.gallerySlugs.length > 0) return false;
    if (filter === 'assigned' && p.gallerySlugs.length === 0) return false;
    if (filter === 'multi' && p.gallerySlugs.length < 2) return false;
    if (filter === 'voice' && !p.hasVoiceMessage) return false;
    if (filter === 'duplicates' && !p.duplicateOfFlickrId && !p.matchedVaultArtworkSlug) return false;
    if (gallerySlug && !p.gallerySlugs.includes(gallerySlug)) return false;
    if (q) {
      const hay = `${p.originalTitle} ${p.displayTitleFa || ''} ${p.displayTitleFr || ''} ${p.displayTitleEn || ''} ${p.originalFilename} ${p.flickrId || ''} ${p.descriptionRaw || ''}`.toLowerCase();
      if (!hay.includes(q)) return false;
    }
    return true;
  });

  const totalFiltered = filtered.length;
  const totalPages = Math.max(1, Math.ceil(totalFiltered / pageSize));
  const safePage = Math.min(page, totalPages);
  const items = filtered.slice((safePage - 1) * pageSize, safePage * pageSize);

  return NextResponse.json(
    {
      ok: true,
      page: safePage,
      pageSize,
      totalFiltered,
      totalPages,
      items,
      galleries,
      stats,
      flickrArchiveMeta: {
        sourceAccount: flickrCatalog.sourceAccount || null,
        totalMegabytes: flickrCatalog.totalMegabytes ?? 0,
        sizeKeyBreakdown: flickrCatalog.sizeKeyBreakdown || {},
        generatedAt: flickrCatalog.generatedAt || null,
      },
    },
    { headers: { 'Cache-Control': 'no-store' } }
  );
}

export async function PATCH(request: NextRequest) {
  if (!isStudioRequestAuthorized(request)) {
    return NextResponse.json({ ok: false, error: 'Unauthorized' }, { status: 401 });
  }

  try {
    const raw = await request.json();
    const parsed = UpdatePhotoMetaSchema.safeParse(raw);
    if (!parsed.success) {
      return NextResponse.json(
        { ok: false, error: 'اطلاعات عنوان/توضیح تصویر معتبر نیست.', issues: parsed.error.issues },
        { status: 400 }
      );
    }

    await updateDamPhotoMetadata(parsed.data.photoAssetId, {
      displayTitleFa: parsed.data.displayTitleFa,
      displayTitleFr: parsed.data.displayTitleFr,
      displayTitleEn: parsed.data.displayTitleEn,
      descriptionRaw: parsed.data.descriptionRaw,
    });
    invalidateCmsCollectionsCache('artworks');
    for (const loc of ['fa', 'fr', 'en']) {
      revalidatePath(`/${loc}/art`);
      revalidatePath(`/${loc}/gallery`);
    }

    return NextResponse.json({ ok: true, photoAssetId: parsed.data.photoAssetId });
  } catch (err) {
    return NextResponse.json(
      { ok: false, error: err instanceof Error ? err.message : 'خطا در ذخیرهٔ اطلاعات عکس' },
      { status: 500 }
    );
  }
}
