import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { revalidatePath } from 'next/cache';
import { isStudioRequestAuthorized } from '@/lib/studio/auth';
import {
  assignPhotosToGalleries,
  reorderGalleryPhotos,
  setGalleryCoverPhoto,
} from '@/lib/studio/dam-store';
import { invalidateCmsCollectionsCache } from '@/lib/cms';

const ActionSchema = z.discriminatedUnion('action', [
  z.object({
    action: z.literal('assign'),
    mode: z.enum(['add', 'remove', 'set_for_single_photo']),
    photoAssetIds: z.array(z.string().trim().min(2)).min(1).max(500),
    gallerySlugs: z.array(z.string().trim().min(2)).max(100),
  }),
  z.object({
    action: z.literal('reorder'),
    gallerySlug: z.string().trim().min(2).max(120),
    orderedPhotoAssetIds: z.array(z.string().trim().min(2)).min(1).max(1500),
  }),
  z.object({
    action: z.literal('set_cover'),
    gallerySlug: z.string().trim().min(2).max(120),
    photoAssetId: z.string().trim().min(2).max(200),
  }),
]);

export async function POST(request: NextRequest) {
  if (!isStudioRequestAuthorized(request)) {
    return NextResponse.json({ ok: false, error: 'Unauthorized' }, { status: 401 });
  }

  try {
    const raw = await request.json();
    const parsed = ActionSchema.safeParse(raw);
    if (!parsed.success) {
      return NextResponse.json(
        { ok: false, error: 'درخواست انتساب گالری معتبر نیست.', issues: parsed.error.issues },
        { status: 400 }
      );
    }

    const data = parsed.data;
    let updatedLinks = 0;

    if (data.action === 'assign') {
      const res = await assignPhotosToGalleries({
        photoAssetIds: data.photoAssetIds,
        gallerySlugs: data.gallerySlugs,
        mode: data.mode,
      });
      updatedLinks = res.updatedLinks;
    } else if (data.action === 'reorder') {
      await reorderGalleryPhotos(data.gallerySlug, data.orderedPhotoAssetIds);
      updatedLinks = data.orderedPhotoAssetIds.length;
    } else if (data.action === 'set_cover') {
      await setGalleryCoverPhoto(data.gallerySlug, data.photoAssetId);
      updatedLinks = 1;
    }

    invalidateCmsCollectionsCache('artworks');
    for (const loc of ['fa', 'fr', 'en']) {
      revalidatePath(`/${loc}/art`);
      revalidatePath(`/${loc}/gallery`);
    }

    return NextResponse.json({ ok: true, action: data.action, updatedLinks });
  } catch (err) {
    return NextResponse.json(
      { ok: false, error: err instanceof Error ? err.message : 'خطا در به‌روزرسانی پیوند عکس و گالری' },
      { status: 500 }
    );
  }
}
