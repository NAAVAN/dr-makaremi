import { NextRequest, NextResponse } from 'next/server';
import type { VideoTranscriptSegment } from '@makaremi/shared';
import { isStudioRequestAuthorized } from '@/lib/studio/auth';
import { normalizePersianText } from '@/lib/etl/persian-normalizer';

const MAX_INLINE_AUDIO_BYTES = 18 * 1024 * 1024; // 18 MB safe for Gemini inline_data audio transcription
const GEMINI_AUDIO_MODELS = ['gemini-3-flash-preview', 'gemini-3.1-flash-lite', 'gemini-2.5-flash'];

function parseTimestampToSec(raw: string): number {
  const clean = raw.trim().replace(',', '.');
  const parts = clean.split(':').map((p) => Number(p));
  if (parts.length === 3) return parts[0] * 3600 + parts[1] * 60 + parts[2];
  if (parts.length === 2) return parts[0] * 60 + parts[1];
  return 0;
}

function parseSrtOrVtt(raw: string, lang: string): VideoTranscriptSegment[] {
  const blocks = raw
    .replace(/^WEBVTT[^\n]*\n+/i, '')
    .split(/\r?\n\s*\r?\n/)
    .map((b) => b.trim())
    .filter(Boolean);

  const segments: VideoTranscriptSegment[] = [];
  for (const block of blocks) {
    const lines = block.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
    const timeIdx = lines.findIndex((l) => l.includes('-->'));
    if (timeIdx < 0) continue;
    const [startRaw, endRaw] = lines[timeIdx].split('-->').map((x) => x.trim().split(' ')[0]);
    const text = lines
      .slice(timeIdx + 1)
      .join(' ')
      .replace(/<[^>]+>/g, ' ')
      .replace(/\s+/g, ' ')
      .trim();
    if (!text) continue;
    segments.push({
      startSec: Number(parseTimestampToSec(startRaw).toFixed(2)),
      endSec: Number(parseTimestampToSec(endRaw).toFixed(2)),
      text: lang === 'fa' ? normalizePersianText(text) : text,
    });
  }
  return segments;
}

function parseGeminiTimestampedLines(raw: string, lang: string): VideoTranscriptSegment[] {
  const lines = raw.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
  const segs: VideoTranscriptSegment[] = [];
  const lineRe = /^\[?(\d{1,2}:\d{2}(?::\d{2})?)\]?\s*[-–:]?\s*(.+)$/;
  for (const line of lines) {
    const m = lineRe.exec(line);
    if (!m) continue;
    const startSec = parseTimestampToSec(m[1]);
    const text = lang === 'fa' ? normalizePersianText(m[2].trim()) : m[2].trim();
    if (!text) continue;
    segs.push({ startSec, endSec: startSec + 10, text });
  }
  for (let i = 0; i < segs.length; i++) {
    if (i < segs.length - 1) {
      segs[i].endSec = Math.max(segs[i].startSec + 1, segs[i + 1].startSec);
    } else {
      segs[i].endSec = segs[i].startSec + 12;
    }
  }
  return segs;
}

/**
 * Phase 1 Zero-YouTube-Login Multimodal Transcription Endpoint:
 * Accepts local `.srt` / `.vtt` subtitle files (0 tokens!) OR local `.mp3`/`.m4a`/`.wav`/`.ogg`/`.webm`/`.mp4`
 * audio/video uploads and transcribes them in their TRUE spoken language (fa/fr/en/bilingual) via Gemini API,
 * returning structured timed segments straight into the Pishkhan Draft Editor.
 */
export async function POST(request: NextRequest) {
  if (!isStudioRequestAuthorized(request)) {
    return NextResponse.json({ ok: false, error: 'Unauthorized' }, { status: 401 });
  }

  try {
    const formData = await request.formData();
    const file = formData.get('file');
    const lang = String(formData.get('language') || 'fa').toLowerCase();

    if (!(file instanceof File)) {
      return NextResponse.json({ ok: false, error: 'فایلی انتخاب نشده است.' }, { status: 400 });
    }

    const lowerName = (file.name || '').toLowerCase();
    // 1. Subtitle / plain text upload (Zero AI Tokens!)
    if (lowerName.endsWith('.srt') || lowerName.endsWith('.vtt') || lowerName.endsWith('.txt')) {
      const text = await file.text();
      const segments =
        text.includes('-->')
          ? parseSrtOrVtt(text, lang)
          : parseGeminiTimestampedLines(text, lang);

      if (segments.length === 0 && text.trim().length > 0) {
        const cleaned = lang === 'fa' ? normalizePersianText(text.trim()) : text.trim();
        return NextResponse.json({
          ok: true,
          mode: 'subtitle_text',
          segments: [{ startSec: 0, endSec: 60, text: cleaned }],
        });
      }

      return NextResponse.json({
        ok: true,
        mode: 'subtitle_parsed',
        segments,
      });
    }

    // 2. Native Multimodal Gemini Audio Transcription (No YouTube login needed!)
    if (file.size > MAX_INLINE_AUDIO_BYTES) {
      return NextResponse.json(
        {
          ok: false,
          error: 'حجم فایل صوتی بیش از ۱۸ مگابایت است. لطفاً فایل صوتی MP3/M4A فشرده یا زیرنویس SRT/VTT بارگذاری کنید.',
        },
        { status: 413 }
      );
    }

    const apiKey = (process.env.GEMINI_API_KEY || '').trim();
    if (!apiKey) {
      return NextResponse.json(
        { ok: false, error: 'کلید GEMINI_API_KEY روی سرور تنظیم نشده است.' },
        { status: 503 }
      );
    }

    const buf = Buffer.from(await file.arrayBuffer());
    const b64 = buf.toString('base64');
    const mimeType =
      file.type && file.type !== 'application/octet-stream'
        ? file.type
        : lowerName.endsWith('.mp3')
          ? 'audio/mpeg'
          : lowerName.endsWith('.wav')
            ? 'audio/wav'
            : lowerName.endsWith('.ogg')
              ? 'audio/ogg'
              : lowerName.endsWith('.webm')
                ? 'audio/webm'
                : 'audio/mp4';

    const langPrompt =
      lang === 'fr'
        ? 'Transcribe this entire French lecture verbatim in authentic French (français). NEVER transliterate into Persian.'
        : lang === 'en'
          ? 'Transcribe this entire English lecture verbatim in authentic English. NEVER transliterate into Persian.'
          : lang === 'bilingual'
            ? 'Transcribe this bilingual lecture verbatim keeping each spoken sentence in its exact original spoken language (Persian in Persian script, French in French, English in English).'
            : 'این سخنرانی فارسی دکتر حسن مکارمی را دقیق، کلمه‌به‌کلمه، با املای صحیح فارسی و نیم‌فاصلهٔ استاندارد پیاده‌سازی کن و لحن گرم گفتاری استاد را حفظ کن.';

    const prompt =
      `${langPrompt}\n` +
      `Output ONLY timestamped lines in the exact format:\n` +
      `[MM:SS] Spoken sentence...\n` +
      `Keep each line roughly 10-20 seconds of speech. Do not add introductions, summaries, or markdown fences.`;

    let lastErr = 'Gemini API error';
    for (const model of GEMINI_AUDIO_MODELS) {
      try {
        const res = await fetch(
          `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${encodeURIComponent(apiKey)}`,
          {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              contents: [
                {
                  parts: [
                    { text: prompt },
                    { inline_data: { mime_type: mimeType, data: b64 } },
                  ],
                },
              ],
              generationConfig: { temperature: 0.0 },
            }),
          }
        );

        if (!res.ok) {
          lastErr = `HTTP ${res.status} (${model})`;
          continue;
        }
        const json = (await res.json()) as {
          candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
        };
        const outText = json.candidates?.[0]?.content?.parts?.map((p) => p.text || '').join('\n') || '';
        const segments = parseGeminiTimestampedLines(outText, lang);
        if (segments.length > 0) {
          return NextResponse.json({
            ok: true,
            mode: 'gemini_audio_asr',
            model,
            segments,
          });
        }
        if (outText.trim()) {
          return NextResponse.json({
            ok: true,
            mode: 'gemini_audio_asr',
            model,
            segments: [{ startSec: 0, endSec: 60, text: outText.trim() }],
          });
        }
      } catch (e) {
        lastErr = e instanceof Error ? e.message : String(e);
      }
    }

    return NextResponse.json(
      { ok: false, error: `آوانویسی صوتی ناموفق بود: ${lastErr}` },
      { status: 502 }
    );
  } catch (err) {
    return NextResponse.json(
      { ok: false, error: err instanceof Error ? err.message : 'خطا در پردازش فایل صوتی/زیرنویس' },
      { status: 500 }
    );
  }
}
