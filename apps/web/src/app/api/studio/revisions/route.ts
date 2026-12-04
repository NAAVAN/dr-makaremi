import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { checkRateLimit } from '@/lib/rate-limit';
import { isStudioRequestAuthorized } from '@/lib/studio/auth';
import {
  getStudioWorkRevisionById,
  listStudioWorkRevisions,
} from '@/lib/studio/revisions-store';
import { publishOrQueueStudioDraft } from '@/lib/studio/overlays';
import { revalidatePublicWorkPaths } from '@/lib/studio/works-index';
import { syncEntityToRagKnowledgeBase } from '@/lib/rag/auto-indexer';

const HEADERS = {
  'Content-Type': 'application/json; charset=utf-8',
  'Cache-Control': 'no-store, no-cache, must-revalidate, max-age=0',
  'X-Content-Type-Options': 'nosniff',
};

const VALID_COLLECTIONS = new Set([
  'articles',
  'books',
  'poems',
  'videos',
  'artworks',
  'exhibitions',
  'pages',
]);

export async function GET(request: NextRequest) {
  const rl = checkRateLimit(request, { windowMs: 60_000, maxRequests: 90 }, 'studio_revisions_get');
  if (!rl.allowed) return rl.response!;

  if (!isStudioRequestAuthorized(request)) {
    return NextResponse.json({ ok: false, error: 'Unauthorized studio access' }, { status: 401, headers: HEADERS });
  }

  const { searchParams } = new URL(request.url);
  const collection = (searchParams.get('collection') || 'articles').trim();
  const slug = (searchParams.get('slug') || '').trim();

  if (!VALID_COLLECTIONS.has(collection) || !slug) {
    return NextResponse.json({ ok: false, error: 'Missing or invalid collection/slug' }, { status: 400, headers: HEADERS });
  }

  const revisions = await listStudioWorkRevisions(
    collection as 'articles',
    slug
  );
  return NextResponse.json({ ok: true, revisions }, { status: 200, headers: HEADERS });
}

const RestoreSchema = z.object({
  revisionId: z.string().min(4).max(120),
});

export async function POST(request: NextRequest) {
  const rl = checkRateLimit(request, { windowMs: 60_000, maxRequests: 20 }, 'studio_revisions_restore');
  if (!rl.allowed) return rl.response!;

  if (!isStudioRequestAuthorized(request)) {
    return NextResponse.json({ ok: false, error: 'Unauthorized studio access' }, { status: 401, headers: HEADERS });
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ ok: false, error: 'Invalid JSON payload' }, { status: 400, headers: HEADERS });
  }

  const parsed = RestoreSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ ok: false, error: 'Invalid revisionId' }, { status: 400, headers: HEADERS });
  }

  const target = await getStudioWorkRevisionById(parsed.data.revisionId);
  if (!target) {
    return NextResponse.json({ ok: false, error: 'Revision not found' }, { status: 404, headers: HEADERS });
  }

  const restoredDraft = {
    ...target.draftSnapshot,
    id: `slug:${target.slug}`,
    editingExistingSlug: target.slug,
    updatedAt: new Date().toISOString(),
  };

  const outcome = await publishOrQueueStudioDraft(
    restoredDraft,
    `بازگردانی از نسخهٔ پشتیبان (${target.revisionId})`
  );
  revalidatePublicWorkPaths(outcome.collection, outcome.slug, restoredDraft.pillar);
  await syncEntityToRagKnowledgeBase({
    collection: outcome.collection,
    slug: outcome.slug,
    action: 'publish',
    summary: `restore_revision:${outcome.slug}:${target.revisionId}`,
  }).catch(() => undefined);

  return NextResponse.json(
    {
      ok: true,
      slug: outcome.slug,
      restoredFromRevisionId: target.revisionId,
      draft: outcome.publishedDraft,
    },
    { status: 200, headers: HEADERS }
  );
}
