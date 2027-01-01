import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { revalidatePath } from 'next/cache';
import { isStudioRequestAuthorized } from '@/lib/studio/auth';
import { hydrateDynamicCmsFromNeonIfNeeded } from '@/lib/studio/neon-cms-store';
import {
  buildUnifiedDamPhotoBankSync,
  deleteCustomCuratedGallery,
  upsertCustomCuratedGallery,
} from '@/lib/studio/dam-store';
import { invalidateCmsCollectionsCache } from '@/lib/cms';

const UpsertGallerySchema = z.object({
  gallerySlug: z
    .string()
    .trim()
    .min(2)
    .max(120)
    .regex(/^[a-z0-9-]+$/, 'اسلاگ گالری باید شامل حروف لاتین کوچک، عدد و خط تیره باشد'),
  titleFa: z.string().trim().min(2).max(200),
  titleFr: z.string().trim().max(200).nullable().optional(),
  titleEn: z.string().trim().max(200).nullable().optional(),
  descriptionFa: z.string().trim().max(3000).nullable().optional(),
  descriptionFr: z.string().trim().max(3000).nullable().optional(),
  descriptionEn: z.string().trim().max(3000).nullable().optional(),
  year: z.number().int().min(1950).max(2100).default(new Date().getFullYear()),
  medium: z.string().trim().max(160).default('خط‌نقاشی روی بوم / کاغذ'),
  artform: z.enum(['calligraphy', 'painting', 'drawing']).default('calligraphy'),
  isPublished: z.boolean().default(true),
  sortOrder: z.number().int().min(0).max(9999).default(10),
});

export async function GET(request: NextRequest) {
  if (!isStudioRequestAuthorized(request)) {
    return NextResponse.json({ ok: false, error: 'Unauthorized' }, { status: 401 });
  }

  await hydrateDynamicCmsFromNeonIfNeeded();
  const { galleries, links, photos, stats } = buildUnifiedDamPhotoBankSync();
  const photoById = new Map(photos.map((p) => [p.photoAssetId, p]));

  const gallerySlug = (request.nextUrl.searchParams.get('gallerySlug') || '').trim();
  if (gallerySlug) {
    const gallery = galleries.find((g) => g.gallerySlug === gallerySlug) || null;
    const assignedLinks = links
      .filter((l) => l.gallerySlug === gallerySlug)
      .sort((a, b) => a.sortOrder - b.sortOrder);
    const assignedPhotos = assignedLinks
      .map((l) => {
        const asset = photoById.get(l.photoAssetId);
        return asset ? { ...asset, linkSortOrder: l.sortOrder, isCover: l.isCover, captionOverrideFa: l.captionOverrideFa } : null;
      })
      .filter(Boolean);

    return NextResponse.json(
      { ok: true, gallery, assignedPhotos, stats },
      { headers: { 'Cache-Control': 'no-store' } }
    );
  }

  return NextResponse.json(
    { ok: true, galleries, stats },
    { headers: { 'Cache-Control': 'no-store' } }
  );
}

export async function POST(request: NextRequest) {
  if (!isStudioRequestAuthorized(request)) {
    return NextResponse.json({ ok: false, error: 'Unauthorized' }, { status: 401 });
  }

  try {
    const raw = await request.json();
    const parsed = UpsertGallerySchema.safeParse(raw);
    if (!parsed.success) {
      return NextResponse.json(
        { ok: false, error: 'اطلاعات گالری معتبر نیست.', issues: parsed.error.issues },
        { status: 400 }
      );
    }

    const saved = await upsertCustomCuratedGallery(parsed.data);
    invalidateCmsCollectionsCache('artworks');
    for (const loc of ['fa', 'fr', 'en']) {
      revalidatePath(`/${loc}/art`);
      revalidatePath(`/${loc}/gallery`);
    }

    return NextResponse.json({ ok: true, gallery: saved });
  } catch (err) {
    return NextResponse.json(
      { ok: false, error: err instanceof Error ? err.message : 'خطا در ایجاد یا ویرایش گالری' },
      { status: 500 }
    );
  }
}

export async function DELETE(request: NextRequest) {
  if (!isStudioRequestAuthorized(request)) {
    return NextResponse.json({ ok: false, error: 'Unauthorized' }, { status: 401 });
  }

  const slug = (request.nextUrl.searchParams.get('gallerySlug') || '').trim();
  if (!slug) {
    return NextResponse.json({ ok: false, error: 'gallerySlug الزامی است.' }, { status: 400 });
  }

  await deleteCustomCuratedGallery(slug);
  invalidateCmsCollectionsCache('artworks');
  for (const loc of ['fa', 'fr', 'en']) {
    revalidatePath(`/${loc}/art`);
    revalidatePath(`/${loc}/gallery`);
  }

  return NextResponse.json({ ok: true, deletedSlug: slug });
}
