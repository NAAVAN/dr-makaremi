import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import type { StudioWorkDraft, StudioWorkRevisionRecord } from '@makaremi/shared';
import { getNeonSql, isNeonDatabaseConfigured } from '@/lib/commerce/db';

let revisionsSchemaReady = false;

function getLocalRevisionsPath(): string {
  const candidates = [
    path.join(process.cwd(), '.data'),
    path.join(os.tmpdir(), 'makaremi-studio-revisions'),
  ];
  for (const dir of candidates) {
    try {
      fs.mkdirSync(dir, { recursive: true });
      return path.join(dir, 'studio-work-revisions.json');
    } catch {
      // Fall through
    }
  }
  return path.join(os.tmpdir(), 'studio-work-revisions.json');
}

function readLocalRevisions(): StudioWorkRevisionRecord[] {
  const filePath = getLocalRevisionsPath();
  if (!fs.existsSync(filePath)) return [];
  try {
    const parsed = JSON.parse(fs.readFileSync(filePath, 'utf8'));
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function writeLocalRevisions(records: StudioWorkRevisionRecord[]): void {
  try {
    fs.writeFileSync(getLocalRevisionsPath(), JSON.stringify(records, null, 2), 'utf8');
  } catch {
    // Ignore read-only serverless fs warning
  }
}

export async function ensureStudioRevisionsSchema(): Promise<void> {
  if (revisionsSchemaReady || !isNeonDatabaseConfigured()) return;
  const sql = getNeonSql();
  await sql`
    CREATE TABLE IF NOT EXISTS studio_work_revisions (
      revision_id TEXT PRIMARY KEY,
      collection TEXT NOT NULL,
      slug TEXT NOT NULL,
      title TEXT NOT NULL,
      note TEXT,
      draft_json JSONB NOT NULL,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    )
  `;
  await sql`
    CREATE INDEX IF NOT EXISTS idx_studio_work_revisions_lookup
    ON studio_work_revisions (collection, slug, created_at DESC)
  `;
  revisionsSchemaReady = true;
}

export async function recordStudioWorkRevision(input: {
  collection: StudioWorkRevisionRecord['collection'];
  slug: string;
  draftSnapshot: StudioWorkDraft;
  note?: string;
}): Promise<StudioWorkRevisionRecord> {
  const revisionId = `rev_${Date.now().toString(36)}_${crypto.randomBytes(4).toString('hex')}`;
  const createdAt = new Date().toISOString();
  const title = input.draftSnapshot.primary?.title || input.slug;

  const record: StudioWorkRevisionRecord = {
    revisionId,
    slug: input.slug,
    collection: input.collection,
    title,
    note: input.note,
    draftSnapshot: input.draftSnapshot,
    createdAt,
  };

  // Always update local cache for fast dev/test turnaround
  const existingLocal = readLocalRevisions();
  const filteredSame = existingLocal.filter(
    (r) => r.collection === input.collection && r.slug === input.slug
  );
  const others = existingLocal.filter(
    (r) => !(r.collection === input.collection && r.slug === input.slug)
  );
  writeLocalRevisions([record, ...filteredSame.slice(0, 29), ...others]);

  if (isNeonDatabaseConfigured()) {
    try {
      await ensureStudioRevisionsSchema();
      const sql = getNeonSql();
      await sql`
        INSERT INTO studio_work_revisions (
          revision_id, collection, slug, title, note, draft_json, created_at
        ) VALUES (
          ${revisionId},
          ${input.collection},
          ${input.slug},
          ${title},
          ${input.note ?? null},
          ${JSON.stringify(input.draftSnapshot)}::jsonb,
          ${createdAt}
        )
      `;
    } catch {
      // Fallback already persisted locally
    }
  }

  return record;
}

export async function listStudioWorkRevisions(
  collection: StudioWorkRevisionRecord['collection'],
  slug: string
): Promise<StudioWorkRevisionRecord[]> {
  if (isNeonDatabaseConfigured()) {
    try {
      await ensureStudioRevisionsSchema();
      const sql = getNeonSql();
      const rows = (await sql`
        SELECT revision_id, collection, slug, title, note, draft_json, created_at
        FROM studio_work_revisions
        WHERE collection = ${collection} AND slug = ${slug}
        ORDER BY created_at DESC
        LIMIT 30
      `) as Array<{
        revision_id: string;
        collection: StudioWorkRevisionRecord['collection'];
        slug: string;
        title: string;
        note: string | null;
        draft_json: StudioWorkDraft;
        created_at: string;
      }>;
      if (rows.length > 0) {
        return rows.map((r) => ({
          revisionId: String(r.revision_id),
          collection: r.collection,
          slug: String(r.slug),
          title: String(r.title),
          note: r.note || undefined,
          draftSnapshot: r.draft_json,
          createdAt: new Date(String(r.created_at)).toISOString(),
        }));
      }
    } catch {
      // Fall through to local cache
    }
  }

  return readLocalRevisions()
    .filter((r) => r.collection === collection && r.slug === slug)
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
}

export async function getStudioWorkRevisionById(
  revisionId: string
): Promise<StudioWorkRevisionRecord | null> {
  if (!/^rev_[a-z0-9_]+$/i.test(revisionId)) return null;

  if (isNeonDatabaseConfigured()) {
    try {
      await ensureStudioRevisionsSchema();
      const sql = getNeonSql();
      const rows = (await sql`
        SELECT revision_id, collection, slug, title, note, draft_json, created_at
        FROM studio_work_revisions
        WHERE revision_id = ${revisionId}
        LIMIT 1
      `) as Array<{
        revision_id: string;
        collection: StudioWorkRevisionRecord['collection'];
        slug: string;
        title: string;
        note: string | null;
        draft_json: StudioWorkDraft;
        created_at: string;
      }>;
      if (rows.length > 0) {
        const r = rows[0];
        return {
          revisionId: String(r.revision_id),
          collection: r.collection,
          slug: String(r.slug),
          title: String(r.title),
          note: r.note || undefined,
          draftSnapshot: r.draft_json,
          createdAt: new Date(String(r.created_at)).toISOString(),
        };
      }
    } catch {
      // Fall through
    }
  }

  return readLocalRevisions().find((r) => r.revisionId === revisionId) || null;
}
