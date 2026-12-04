import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { checkRateLimit } from '@/lib/rate-limit';
import { hasPrototypePollution } from '@/lib/etl/types';
import { isStudioRequestAuthorized } from '@/lib/studio/auth';
import { getStoredBinaryAsset } from '@/lib/studio/blob-storage';
import {
  parseDocxBufferToStructuredArticle,
  parseMarkdownTextToStructuredArticle,
  parsePdfBufferToStructuredArticle,
} from '@/lib/studio/article-importer';

const HEADERS = {
  'Content-Type': 'application/json; charset=utf-8',
  'Cache-Control': 'no-store, no-cache, must-revalidate, max-age=0',
  'X-Content-Type-Options': 'nosniff',
};

const ImportRequestSchema = z.object({
  assetId: z.string().max(120).optional(),
  fileBase64: z.string().max(4_000_000).optional(),
  rawMarkdown: z.string().max(500_000).optional(),
  fileName: z.string().max(260).optional(),
  mimeType: z.string().max(160).optional(),
});

async function transcribeAudioBufferToEssay(
  audioBuf: Buffer,
  fileName: string,
  mimeType: string
): Promise<string> {
  const groqKey = (process.env.GROQ_API_KEY || '').trim();
  const openAiKey = (process.env.OPENAI_API_KEY || '').trim();
  if (!groqKey && !openAiKey) {
    throw new Error(
      'کلید سرویس تبدیل گفتار به متن (GROQ_API_KEY / OPENAI_API_KEY) در سرور تنظیم نشده است؛ می‌توانید از میکروفون زنده مرورگر استفاده کنید.'
    );
  }

  const endpoint = groqKey
    ? 'https://api.groq.com/openai/v1/audio/transcriptions'
    : 'https://api.openai.com/v1/audio/transcriptions';
  const apiKey = groqKey || openAiKey;
  const model = groqKey ? 'whisper-large-v3' : 'whisper-1';

  const form = new FormData();
  const blob = new Blob([new Uint8Array(audioBuf)], { type: mimeType || 'audio/webm' });
  form.append('file', blob, fileName || 'essay-dictation.webm');
  form.append('model', model);
  form.append(
    'prompt',
    'دکتر حسن مکارمی، روان‌کاوی بالینی، ژاک لکان، عملیات نام پدر، دگرشنیدن، سرزمین فرهنگی ایران، حافظ‌پژوهی، چنبره، دادخواهی.'
  );

  const res = await fetch(endpoint, {
    method: 'POST',
    headers: { Authorization: `Bearer ${apiKey}` },
    body: form,
  });
  if (!res.ok) {
    throw new Error(`سرویس رونویسی صوت پاسخ ناموفق داد (${res.status})`);
  }
  const data = (await res.json()) as { text?: string };
  const raw = (data.text || '').trim();
  if (!raw) {
    throw new Error('متنی در فایل صوتی تشخیص داده نشد.');
  }

  // Group long continuous speech into readable paragraphs every ~4 sentences
  const sentences = raw.split(/(?<=[.؟!؛])\s+/);
  const paragraphs: string[] = [];
  for (let i = 0; i < sentences.length; i += 4) {
    paragraphs.push(sentences.slice(i, i + 4).join(' ').trim());
  }
  return paragraphs.filter(Boolean).join('\n\n');
}

export async function POST(request: NextRequest) {
  const rl = checkRateLimit(request, { windowMs: 60_000, maxRequests: 30 }, 'studio_article_import');
  if (!rl.allowed) return rl.response!;

  if (!isStudioRequestAuthorized(request)) {
    return NextResponse.json({ ok: false, error: 'Unauthorized studio access' }, { status: 401, headers: HEADERS });
  }

  const rawText = await request.text().catch(() => '');
  if (!rawText || Buffer.byteLength(rawText, 'utf8') > 4.2 * 1024 * 1024) {
    return NextResponse.json(
      { ok: false, error: 'Payload missing or exceeds single-request limit (use chunked assetId for >3MB files)' },
      { status: 413, headers: HEADERS }
    );
  }
  if (hasPrototypePollution(rawText)) {
    return NextResponse.json({ ok: false, error: 'Disallowed payload' }, { status: 400, headers: HEADERS });
  }

  let bodyJson: unknown;
  try {
    bodyJson = JSON.parse(rawText);
  } catch {
    return NextResponse.json({ ok: false, error: 'Invalid JSON payload' }, { status: 400, headers: HEADERS });
  }

  const parsed = ImportRequestSchema.safeParse(bodyJson);
  if (!parsed.success) {
    return NextResponse.json(
      { ok: false, error: 'Invalid import parameters', details: parsed.error.issues },
      { status: 400, headers: HEADERS }
    );
  }

  const { assetId, fileBase64, rawMarkdown, fileName = 'imported-article', mimeType = '' } = parsed.data;

  try {
    if (typeof rawMarkdown === 'string' && rawMarkdown.trim()) {
      const imported = parseMarkdownTextToStructuredArticle(rawMarkdown, fileName, 'markdown');
      return NextResponse.json({ ok: true, imported }, { status: 200, headers: HEADERS });
    }

    let buffer: Buffer | null = null;
    let resolvedFileName = fileName;
    let resolvedMime = mimeType.toLowerCase();

    if (assetId) {
      const stored = await getStoredBinaryAsset(assetId, true);
      if (!stored) {
        return NextResponse.json({ ok: false, error: 'Uploaded asset not found' }, { status: 404, headers: HEADERS });
      }
      if (stored.buffer) {
        buffer = stored.buffer;
      } else if (stored.meta.externalBlobUrl) {
        const blobRes = await fetch(stored.meta.externalBlobUrl);
        if (!blobRes.ok) {
          return NextResponse.json({ ok: false, error: 'Could not read external blob asset' }, { status: 502, headers: HEADERS });
        }
        buffer = Buffer.from(await blobRes.arrayBuffer());
      }
      resolvedFileName = stored.meta.fileName || resolvedFileName;
      resolvedMime = (stored.meta.mimeType || resolvedMime).toLowerCase();
    } else if (fileBase64) {
      const cleanB64 = fileBase64.replace(/^data:[^;]+;base64,/, '').trim();
      buffer = Buffer.from(cleanB64, 'base64');
    }

    if (!buffer || buffer.length === 0) {
      return NextResponse.json({ ok: false, error: 'No document buffer provided' }, { status: 400, headers: HEADERS });
    }

    const lowerName = resolvedFileName.toLowerCase();
    const isDocx =
      lowerName.endsWith('.docx') ||
      resolvedMime.includes('wordprocessingml.document') ||
      buffer.subarray(0, 4).toString('hex') === '504b0304';
    const isPdf =
      lowerName.endsWith('.pdf') ||
      resolvedMime === 'application/pdf' ||
      buffer.subarray(0, 4).toString('ascii') === '%PDF';
    const isAudio =
      resolvedMime.startsWith('audio/') ||
      /\.(mp3|wav|m4a|webm|ogg)$/i.test(lowerName);

    if (isDocx) {
      const imported = parseDocxBufferToStructuredArticle(buffer, resolvedFileName);
      return NextResponse.json({ ok: true, imported }, { status: 200, headers: HEADERS });
    }

    if (isPdf) {
      const imported = parsePdfBufferToStructuredArticle(buffer, resolvedFileName);
      return NextResponse.json({ ok: true, imported }, { status: 200, headers: HEADERS });
    }

    if (isAudio) {
      const essayText = await transcribeAudioBufferToEssay(buffer, resolvedFileName, resolvedMime);
      const imported = parseMarkdownTextToStructuredArticle(essayText, resolvedFileName, 'audio');
      return NextResponse.json({ ok: true, imported }, { status: 200, headers: HEADERS });
    }

    // Fallback UTF-8 Markdown / TXT
    const utf8 = buffer.toString('utf8');
    const imported = parseMarkdownTextToStructuredArticle(utf8, resolvedFileName, 'markdown');
    return NextResponse.json({ ok: true, imported }, { status: 200, headers: HEADERS });
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'خطا در استخراج ساختار مقاله';
    return NextResponse.json({ ok: false, error: msg }, { status: 400, headers: HEADERS });
  }
}
