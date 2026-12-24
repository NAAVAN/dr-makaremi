import type {
  Locale,
  MediaSlotKey,
  MediaUploadPolicy,
  StudioSeoFields,
  StudioStandardisedAsset,
} from '@makaremi/shared';
import { normalizePersianText } from '../etl/persian-normalizer';

export const MEDIA_UPLOAD_POLICIES: Record<MediaSlotKey, MediaUploadPolicy> = {
  artwork_iiif: {
    slot: 'artwork_iiif',
    titleFa: 'تصویر باکیفیت تابلوی هنری / خوشنویسی (IIIF)',
    allowedExtensions: ['webp', 'jpg', 'jpeg', 'png', 'tif', 'tiff'],
    allowedMimeTypes: ['image/webp', 'image/jpeg', 'image/png', 'image/tiff'],
    acceptAttr: '.webp,.jpg,.jpeg,.png,.tif,.tiff,image/webp,image/jpeg,image/png',
    maxBytes: 15 * 1024 * 1024,
    maxSizeLabelFa: 'حداکثر ۱۵ مگابایت (تبدیل خودکار به WebP بهینه زیر ۲ مگابایت)',
    preferredStandardFa:
      'طول بلندتر ۲۰۰۰ تا ۳۵۰۰ پیکسل، نور یکنواخت بدون قاب یا انعکاس شیشه، فضای رنگ sRGB برای زوم عمیق',
    autoConvertToWebP: true,
    targetMaxWidthPx: 3200,
    targetQuality: 0.9,
  },
  book_front_cover: {
    slot: 'book_front_cover',
    titleFa: 'تصویر روی جلد کتاب (نمای سه‌بعدی)',
    allowedExtensions: ['webp', 'jpg', 'jpeg', 'png'],
    allowedMimeTypes: ['image/webp', 'image/jpeg', 'image/png'],
    acceptAttr: '.webp,.jpg,.jpeg,.png,image/webp,image/jpeg,image/png',
    maxBytes: 8 * 1024 * 1024,
    maxSizeLabelFa: 'حداکثر ۸ مگابایت (تبدیل خودکار به WebP)',
    preferredStandardFa: 'نسبت عمودی ۲:۳ یا ۳:۴، عرض حداقل ۱۲۰۰ پیکسل، بدون حاشیه سفید اضافه و بازتاب سلفون',
    autoConvertToWebP: true,
    targetMaxWidthPx: 1800,
    targetQuality: 0.9,
  },
  book_back_cover: {
    slot: 'book_back_cover',
    titleFa: 'تصویر پشت جلد کتاب (چرخش ۳۶۰ درجه)',
    allowedExtensions: ['webp', 'jpg', 'jpeg', 'png'],
    allowedMimeTypes: ['image/webp', 'image/jpeg', 'image/png'],
    acceptAttr: '.webp,.jpg,.jpeg,.png,image/webp,image/jpeg,image/png',
    maxBytes: 8 * 1024 * 1024,
    maxSizeLabelFa: 'حداکثر ۸ مگابایت (تبدیل خودکار به WebP)',
    preferredStandardFa: 'هم‌ابعاد و هم‌نسبت با روی جلد (عرض حداقل ۱۲۰۰ پیکسل، کادر صاف)',
    autoConvertToWebP: true,
    targetMaxWidthPx: 1800,
    targetQuality: 0.88,
  },
  book_spine: {
    slot: 'book_spine',
    titleFa: 'تصویر عطف کتاب (Spine)',
    allowedExtensions: ['webp', 'jpg', 'jpeg', 'png'],
    allowedMimeTypes: ['image/webp', 'image/jpeg', 'image/png'],
    acceptAttr: '.webp,.jpg,.jpeg,.png,image/webp,image/jpeg,image/png',
    maxBytes: 4 * 1024 * 1024,
    maxSizeLabelFa: 'حداکثر ۴ مگابایت (تبدیل خودکار به WebP)',
    preferredStandardFa: 'تصویر باریک عمودی با عرض حداقل ۲۴۰ پیکسل؛ در صورت نبود، سایت به‌صورت خودکار عطف می‌سازد',
    autoConvertToWebP: true,
    targetMaxWidthPx: 900,
    targetQuality: 0.88,
  },
  article_or_exhibition_cover: {
    slot: 'article_or_exhibition_cover',
    titleFa: 'تصویر شاخص مقاله / پوستر نمایشگاه',
    allowedExtensions: ['webp', 'jpg', 'jpeg', 'png'],
    allowedMimeTypes: ['image/webp', 'image/jpeg', 'image/png'],
    acceptAttr: '.webp,.jpg,.jpeg,.png,image/webp,image/jpeg,image/png',
    maxBytes: 6 * 1024 * 1024,
    maxSizeLabelFa: 'حداکثر ۶ مگابایت (تبدیل خودکار به WebP)',
    preferredStandardFa: 'کادر افقی ۱۶:۹ یا ۴:۳ با عرض حداقل ۱۶۰۰ پیکسل برای نمایش شفاف در کارت و شبکه‌های اجتماعی',
    autoConvertToWebP: true,
    targetMaxWidthPx: 1920,
    targetQuality: 0.88,
  },
  document_pdf: {
    slot: 'document_pdf',
    titleFa: 'سند PDF مقاله، کتاب یا برگزیده ورق‌زن',
    allowedExtensions: ['pdf', 'doc', 'docx'],
    allowedMimeTypes: [
      'application/pdf',
      'application/msword',
      'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    ],
    acceptAttr: '.pdf,.doc,.docx,application/pdf',
    maxBytes: 50 * 1024 * 1024,
    maxSizeLabelFa: 'حداکثر ۵۰ مگابایت (آپلود تکه‌تکهٔ ابری بدون محدودیت ۴٫۵ مگابایت)',
    preferredStandardFa: 'فایل PDF متنی (قابل جستجو و انتخاب متن) با فونت‌های تعبیه‌شده؛ استریم مستقیم ابری فعال است',
    autoConvertToWebP: false,
  },
  audio_intro: {
    slot: 'audio_intro',
    titleFa: 'فایل صوتی معرفی با صدای استاد',
    allowedExtensions: ['mp3', 'm4a', 'wav', 'webm', 'ogg'],
    allowedMimeTypes: ['audio/mpeg', 'audio/mp4', 'audio/x-m4a', 'audio/wav', 'audio/webm', 'audio/ogg'],
    acceptAttr: '.mp3,.m4a,.wav,.webm,.ogg,audio/*',
    maxBytes: 250 * 1024 * 1024,
    maxSizeLabelFa: 'بدون محدودیت زمانی (تا ۲۵۰ مگابایت / بیش از ۱۷ ساعت صوت فشرده)',
    preferredStandardFa: 'ضبط مستقیم با میکروفون در همین پیشخوان یا بارگذاری MP3 / M4A / WebM / WAV',
    autoConvertToWebP: false,
  },
  artwork_voice_message: {
    slot: 'artwork_voice_message',
    titleFa: 'پیام صوتی استاد برای خط‌نقاشی (بدون محدودیت زمانی)',
    allowedExtensions: ['webm', 'mp4', 'm4a', 'mp3', 'ogg', 'wav'],
    allowedMimeTypes: [
      'audio/webm',
      'audio/mp4',
      'audio/x-m4a',
      'audio/mpeg',
      'audio/ogg',
      'audio/wav',
      'video/mp4',
    ],
    acceptAttr: '.webm,.mp4,.m4a,.mp3,.ogg,.wav,audio/*',
    maxBytes: 500 * 1024 * 1024,
    maxSizeLabelFa: 'بدون محدودیت زمانی (تا ۵۰۰ مگابایت روی سرور داخلی / تا ۵ ترابایت روی Vercel Blob)',
    preferredStandardFa: 'ضبط مستقیم در استودیو صدای پیشخوان (با توقف/ادامه و ذخیره خودکار اضطراری) یا آپلود فایل صوتی',
    autoConvertToWebP: false,
  },
  video_asset: {
    slot: 'video_asset',
    titleFa: 'فایل ویدئو، تصویر بندانگشتی یا زیرنویس',
    allowedExtensions: ['mp4', 'webm', 'webp', 'jpg', 'jpeg', 'png', 'vtt', 'srt'],
    allowedMimeTypes: [
      'video/mp4',
      'video/webm',
      'image/webp',
      'image/jpeg',
      'image/png',
      'text/vtt',
      'application/x-subrip',
      'text/plain',
    ],
    acceptAttr: '.mp4,.webm,.webp,.jpg,.jpeg,.png,.vtt,.srt,video/mp4,video/webm,image/*',
    maxBytes: 50 * 1024 * 1024,
    maxSizeLabelFa: 'حداکثر ۵۰ مگابایت برای ویدئو (یا لینک نامحدود YouTube / Vimeo)',
    preferredStandardFa: 'پیشنهاد ترجیحی: قرار دادن لینک YouTube با کیفیت 1080p به‌همراه تامبنیل ۱۶:۹ و فایل متن/زیرنویس',
    autoConvertToWebP: true,
    targetMaxWidthPx: 1920,
    targetQuality: 0.88,
  },
};

export function formatBytesFa(bytes: number): string {
  if (bytes < 1024) return `${bytes} بایت`;
  const kb = bytes / 1024;
  if (kb < 1024) return `${Math.round(kb)} کیلوبایت`;
  return `${(kb / 1024).toFixed(2)} مگابایت`;
}

function getFileExtension(name: string): string {
  const idx = name.lastIndexOf('.');
  return idx >= 0 ? name.slice(idx + 1).toLowerCase() : '';
}

function readFileAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(typeof reader.result === 'string' ? reader.result : '');
    reader.onerror = () => reject(new Error('خطا در خواندن فایل از دستگاه'));
    reader.readAsDataURL(file);
  });
}

function convertImageFileToWebP(
  file: File,
  maxWidthOrHeight: number,
  quality: number
): Promise<{ dataUrl: string; width: number; height: number; mimeType: string; sizeBytes: number; wasConverted: boolean }> {
  return new Promise((resolve, reject) => {
    const objectUrl = URL.createObjectURL(file);
    const img = new Image();

    img.onload = () => {
      try {
        let targetW = img.naturalWidth || img.width;
        let targetH = img.naturalHeight || img.height;

        if (targetW > maxWidthOrHeight || targetH > maxWidthOrHeight) {
          if (targetW >= targetH) {
            targetH = Math.round((targetH * maxWidthOrHeight) / targetW);
            targetW = maxWidthOrHeight;
          } else {
            targetW = Math.round((targetW * maxWidthOrHeight) / targetH);
            targetH = maxWidthOrHeight;
          }
        }

        const canvas = document.createElement('canvas');
        canvas.width = targetW;
        canvas.height = targetH;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          URL.revokeObjectURL(objectUrl);
          reject(new Error('مرورگر امکان پردازش تصویر را نداد.'));
          return;
        }
        ctx.drawImage(img, 0, 0, targetW, targetH);

        const webpDataUrl = canvas.toDataURL('image/webp', quality);
        URL.revokeObjectURL(objectUrl);

        // Fallback if browser returns non-webp data URI
        const mimeType = webpDataUrl.startsWith('data:image/webp') ? 'image/webp' : 'image/jpeg';
        const finalDataUrl =
          mimeType === 'image/webp' ? webpDataUrl : canvas.toDataURL('image/jpeg', quality);
        const base64Part = finalDataUrl.split(',')[1] || '';
        const estimatedBytes = Math.round((base64Part.length * 3) / 4);

        resolve({
          dataUrl: finalDataUrl,
          width: targetW,
          height: targetH,
          mimeType,
          sizeBytes: estimatedBytes,
          wasConverted: mimeType === 'image/webp',
        });
      } catch (err) {
        URL.revokeObjectURL(objectUrl);
        reject(err);
      }
    };

    img.onerror = () => {
      URL.revokeObjectURL(objectUrl);
      reject(
        new Error(
          'تصویر قابل خواندن یا تبدیل در مرورگر نیست (برای فایل TIFF لطفاً نسخه JPG یا WebP یا PNG بارگذاری کنید).'
        )
      );
    };

    img.src = objectUrl;
  });
}

function arrayBufferToBase64(buffer: ArrayBuffer): string {
  const bytes = new Uint8Array(buffer);
  let binary = '';
  const step = 0x8000;
  for (let i = 0; i < bytes.length; i += step) {
    const slice = bytes.subarray(i, Math.min(i + step, bytes.length));
    binary += String.fromCharCode(...slice);
  }
  return btoa(binary);
}

function dataUrlToBlob(dataUrl: string): Blob {
  const [header, b64] = dataUrl.split(',');
  const mimeMatch = /^data:([^;]+);base64$/i.exec(header || '');
  const mime = mimeMatch ? mimeMatch[1] : 'application/octet-stream';
  const binStr = atob(b64 || '');
  const bytes = new Uint8Array(binStr.length);
  for (let i = 0; i < binStr.length; i++) {
    bytes[i] = binStr.charCodeAt(i);
  }
  return new Blob([bytes], { type: mime });
}

export async function uploadBlobChunkedToStudio(input: {
  blob: Blob;
  slot: MediaSlotKey;
  fileName: string;
  mimeType: string;
  originalSizeBytes?: number;
  width?: number;
  height?: number;
  wasConvertedToWebP?: boolean;
  onProgress?: (percent: number) => void;
}): Promise<{ ok: true; asset: StudioStandardisedAsset } | { ok: false; error: string }> {
  const CHUNK_SIZE = 2 * 1024 * 1024; // 2 MiB binary slices (< 2.8 MB JSON request body)
  const totalBytes = input.blob.size;
  if (totalBytes === 0) {
    return { ok: false, error: 'فایل انتخاب‌شده خالی است (۰ بایت).' };
  }

  try {
    input.onProgress?.(5);
    const initRes = await fetch('/api/studio/upload', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        action: 'init',
        slot: input.slot,
        fileName: input.fileName,
        mimeType: input.mimeType,
        totalBytes,
        originalSizeBytes: input.originalSizeBytes ?? totalBytes,
        width: input.width,
        height: input.height,
        wasConvertedToWebP: input.wasConvertedToWebP,
      }),
    });
    const initData = await initRes.json().catch(() => null);
    if (!initRes.ok || !initData?.ok || !initData?.assetId) {
      return {
        ok: false,
        error: initData?.error || 'آغاز بارگذاری ابری در پیشخوان با خطا روبه‌رو شد.',
      };
    }

    const assetId: string = initData.assetId;
    const chunkSize: number = Number(initData.chunkSizeBytes) || CHUNK_SIZE;
    const totalChunks = Math.ceil(totalBytes / chunkSize);

    for (let idx = 0; idx < totalChunks; idx++) {
      const start = idx * chunkSize;
      const end = Math.min(totalBytes, start + chunkSize);
      const sliceBuf = await input.blob.slice(start, end).arrayBuffer();
      const chunkBase64 = arrayBufferToBase64(sliceBuf);

      let chunkSucceeded = false;
      let lastChunkError = '';
      for (let attempt = 0; attempt < 3; attempt++) {
        try {
          const chunkRes = await fetch('/api/studio/upload', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              action: 'chunk',
              assetId,
              chunkIndex: idx,
              chunkBase64,
            }),
          });
          const chunkData = await chunkRes.json().catch(() => null);
          if (chunkRes.ok && chunkData?.ok) {
            chunkSucceeded = true;
            break;
          }
          lastChunkError = chunkData?.error || `خطای HTTP ${chunkRes.status}`;
        } catch (err) {
          lastChunkError = err instanceof Error ? err.message : 'اختلال موقت شبکه';
        }
        if (attempt < 2) {
          await new Promise((r) => setTimeout(r, 700 * (attempt + 1)));
        }
      }
      if (!chunkSucceeded) {
        return {
          ok: false,
          error: lastChunkError || `ارسال قطعهٔ ${idx + 1} از ${totalChunks} با خطا مواجه شد.`,
        };
      }
      const pct = Math.min(94, Math.round(10 + ((idx + 1) / totalChunks) * 82));
      input.onProgress?.(pct);
    }

    const completeRes = await fetch('/api/studio/upload', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        action: 'complete',
        assetId,
        slot: input.slot,
        expectedChunks: totalChunks,
      }),
    });
    const completeData = await completeRes.json().catch(() => null);
    if (!completeRes.ok || !completeData?.ok || !completeData?.asset) {
      return {
        ok: false,
        error: completeData?.error || 'تأیید نهایی و مونتاژ فایل در سرور با خطا مواجه شد.',
      };
    }

    input.onProgress?.(100);
    return { ok: true, asset: completeData.asset as StudioStandardisedAsset };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : 'خطای شبکه هنگام بارگذاری تکه‌تکهٔ فایل.',
    };
  }
}

/**
 * Dual-Tier Unlimited Audio Uploader:
 * - Tier 1 (Primary when BLOB_READ_WRITE_TOKEN is active): Direct multipart upload to Vercel Blob CDN (up to 5 TB).
 * - Tier 2 (Immediate fallback with zero extra config): Chunked 2 MiB streaming upload to Neon Postgres / local FS (up to 500 MB / ~35h speech).
 */
export async function uploadAudioUnlimitedToStudio(input: {
  blob: Blob;
  slot?: MediaSlotKey;
  fileName: string;
  mimeType: string;
  onProgress?: (percent: number, stageLabel?: string) => void;
}): Promise<
  | { ok: true; asset: StudioStandardisedAsset; storageTier: 'vercel_blob' | 'neon_chunks' | 'local_fs' }
  | { ok: false; error: string }
> {
  const slot: MediaSlotKey = input.slot || 'artwork_voice_message';
  const totalBytes = input.blob.size;
  if (totalBytes === 0) {
    return { ok: false, error: 'فایل صوتی خالی است (۰ بایت).' };
  }

  try {
    input.onProgress?.(3, 'بررسی زیرساخت ذخیره‌سازی ابری...');
    const probeRes = await fetch('/api/studio/audio-upload-token', {
      method: 'GET',
      cache: 'no-store',
    }).catch(() => null);
    const probeJson = probeRes && probeRes.ok ? await probeRes.json().catch(() => null) : null;

    if (probeJson?.ok && probeJson?.enabled) {
      try {
        input.onProgress?.(8, 'ارسال مستقیم چندبخشی به Vercel Blob CDN...');
        const { upload } = await import('@vercel/blob/client');
        const safeStem = input.fileName
          .replace(/[^\w.-]+/g, '-')
          .replace(/-+/g, '-')
          .slice(0, 60) || 'voice-message.webm';
        const pathname = `studio/voice/${Date.now().toString(36)}-${safeStem}`;
        const blobResult = await upload(pathname, input.blob, {
          access: 'public',
          handleUploadUrl: '/api/studio/audio-upload-token',
          multipart: totalBytes > 5 * 1024 * 1024,
          contentType: input.mimeType || 'audio/webm',
          onUploadProgress: (ev) => {
            if (typeof ev?.percentage === 'number') {
              input.onProgress?.(Math.min(99, Math.max(10, Math.round(ev.percentage))), 'در حال ارسال به CDN جهانی...');
            }
          },
        });
        input.onProgress?.(100, 'ذخیره در Vercel Blob CDN تکمیل شد.');
        const asset: StudioStandardisedAsset = {
          url: blobResult.url,
          dataUrl: blobResult.url,
          storageBackend: 'vercel_blob',
          slot,
          fileName: input.fileName,
          mimeType: input.mimeType || blobResult.contentType || 'audio/webm',
          sizeBytes: totalBytes,
          originalSizeBytes: totalBytes,
          wasConvertedToWebP: false,
        };
        return { ok: true, asset, storageTier: 'vercel_blob' };
      } catch {
        // Fall through cleanly to Tier 2 chunked storage if direct blob upload fails
        input.onProgress?.(8, 'انتقال خودکار به مسیر ذخیره‌سازی تکه‌تکهٔ سرور...');
      }
    }
  } catch {
    // Fall through to Tier 2
  }

  const tier2 = await uploadBlobChunkedToStudio({
    blob: input.blob,
    slot,
    fileName: input.fileName,
    mimeType: input.mimeType,
    originalSizeBytes: totalBytes,
    wasConvertedToWebP: false,
    onProgress: (pct) => input.onProgress?.(pct, 'ارسال تکه‌تکهٔ امن به مخزن سرور...'),
  });
  if (!tier2.ok) return tier2;

  const backend = tier2.asset.storageBackend === 'vercel_blob'
    ? 'vercel_blob'
    : tier2.asset.storageBackend === 'local_fs'
      ? 'local_fs'
      : 'neon_chunks';
  return { ok: true, asset: tier2.asset, storageTier: backend };
}

/**
 * Client-side Gatekeeper: enforces file type, size limits, converts raster images
 * to stripped, dimension-bounded WebP, and streams binary chunks to /api/studio/upload
 * so large PDFs/audio/images never bloat JSON or hit Vercel's 4.5 MB body limit.
 */
export async function validateAndStandardiseClientFile(
  file: File,
  slot: MediaSlotKey,
  onProgress?: (percent: number) => void
): Promise<{ ok: true; asset: StudioStandardisedAsset } | { ok: false; error: string }> {
  const policy = MEDIA_UPLOAD_POLICIES[slot];
  if (!policy) {
    return { ok: false, error: 'نوع باکس آپلود معتبر نیست.' };
  }

  const ext = getFileExtension(file.name);
  const mimeLower = (file.type || '').toLowerCase();

  if (ext === 'svg' || mimeLower.includes('svg')) {
    return {
      ok: false,
      error: 'فرمت SVG به دلایل امنیتی مسدود است؛ لطفاً تصویر را به صورت PNG، JPG یا WebP بارگذاری فرمایید.',
    };
  }

  const extAllowed = policy.allowedExtensions.includes(ext);
  const mimeAllowed = !mimeLower || policy.allowedMimeTypes.some((m) => mimeLower === m || mimeLower.startsWith(m.split('/')[0] + '/'));

  if (!extAllowed || !mimeAllowed) {
    return {
      ok: false,
      error: `فرمت «.${ext || 'نامشخص'}» مجاز نیست. فرمت‌های مجاز: ${policy.allowedExtensions.map((x) => x.toUpperCase()).join('، ')}`,
    };
  }

  if (file.size > policy.maxBytes) {
    return {
      ok: false,
      error: `حجم فایل (${formatBytesFa(file.size)}) از سقف مجاز (${policy.maxSizeLabelFa}) بیشتر است.`,
    };
  }

  const isRasterImage =
    mimeLower.startsWith('image/') || ['webp', 'jpg', 'jpeg', 'png', 'tif', 'tiff'].includes(ext);

  if (policy.autoConvertToWebP && isRasterImage && typeof document !== 'undefined') {
    try {
      const converted = await convertImageFileToWebP(
        file,
        policy.targetMaxWidthPx || 2400,
        policy.targetQuality || 0.88
      );
      const baseName = file.name.replace(/\.[^.]+$/, '');
      const finalName = converted.wasConverted ? `${baseName}.webp` : file.name;
      const webpBlob = dataUrlToBlob(converted.dataUrl);

      const uploaded = await uploadBlobChunkedToStudio({
        blob: webpBlob,
        slot,
        fileName: finalName,
        mimeType: converted.mimeType,
        originalSizeBytes: file.size,
        width: converted.width,
        height: converted.height,
        wasConvertedToWebP: converted.wasConverted,
        onProgress,
      });

      if (uploaded.ok) {
        return uploaded;
      }

      // Offline fallback for small WebP images (< 2 MB) if upload endpoint unreachable
      if (converted.sizeBytes <= 2 * 1024 * 1024) {
        return {
          ok: true,
          asset: {
            storageBackend: 'inline_data_url',
            slot,
            fileName: finalName,
            mimeType: converted.mimeType,
            sizeBytes: converted.sizeBytes,
            originalSizeBytes: file.size,
            width: converted.width,
            height: converted.height,
            wasConvertedToWebP: converted.wasConverted,
            dataUrl: converted.dataUrl,
          },
        };
      }
      return uploaded;
    } catch (err) {
      return {
        ok: false,
        error: err instanceof Error ? err.message : 'تبدیل خودکار تصویر با خطا مواجه شد.',
      };
    }
  }

  const resolvedMime =
    file.type ||
    (ext === 'pdf'
      ? 'application/pdf'
      : ext === 'docx'
        ? 'application/vnd.openxmlformats-officedocument.wordprocessingml.document'
        : ext === 'doc'
          ? 'application/msword'
          : 'application/octet-stream');

  const uploaded = await uploadBlobChunkedToStudio({
    blob: file,
    slot,
    fileName: file.name,
    mimeType: resolvedMime,
    originalSizeBytes: file.size,
    wasConvertedToWebP: false,
    onProgress,
  });

  if (uploaded.ok) {
    return uploaded;
  }

  // Fallback only for small files (< 2 MB) when completely offline
  if (file.size <= 2 * 1024 * 1024) {
    const dataUrl = await readFileAsDataUrl(file);
    return {
      ok: true,
      asset: {
        storageBackend: 'inline_data_url',
        slot,
        fileName: file.name,
        mimeType: resolvedMime,
        sizeBytes: file.size,
        originalSizeBytes: file.size,
        wasConvertedToWebP: false,
        dataUrl,
      },
    };
  }

  return uploaded;
}

/**
 * Server-side Gatekeeper: verifies either a canonical Studio Asset URL (/api/assets/ast_...
 * or Vercel Blob URL) OR a legacy Base64 Data URL magic-byte signature & size ceiling.
 */
export function validateDataUrlServerSide(
  dataUrl: string,
  slot: MediaSlotKey
): { ok: true; mimeType: string; sizeBytes: number; assetId?: string } | { ok: false; error: string } {
  const policy = MEDIA_UPLOAD_POLICIES[slot];
  if (!policy) return { ok: false, error: 'Unknown media slot policy' };

  const trimmed = (dataUrl || '').trim();
  const assetRouteMatch = /^\/api\/assets\/(ast_[a-zA-Z0-9_]+)(?:\/[^?#]*)?$/.exec(trimmed);
  if (assetRouteMatch) {
    return {
      ok: true,
      mimeType: policy.allowedMimeTypes[0] || 'application/octet-stream',
      sizeBytes: 0,
      assetId: assetRouteMatch[1],
    };
  }

  if (
    /^https:\/\/[a-z0-9.-]*\.public\.blob\.vercel-storage\.com\/studio\/(?:ast_[a-zA-Z0-9_]+|voice)\//i.test(
      trimmed
    )
  ) {
    return {
      ok: true,
      mimeType: policy.allowedMimeTypes[0] || 'application/octet-stream',
      sizeBytes: 0,
    };
  }

  const match = /^data:([a-zA-Z0-9.+\-\/]+);base64,(.+)$/s.exec(dataUrl.trim());
  if (!match) {
    return { ok: false, error: 'Invalid base64 data URI format' };
  }

  const [, rawMime, b64] = match;
  const mimeLower = rawMime.toLowerCase();
  if (mimeLower.includes('svg') || mimeLower.includes('html') || mimeLower.includes('javascript')) {
    return { ok: false, error: 'Executable/SVG content disallowed by media gatekeeper' };
  }

  const buf = Buffer.from(b64, 'base64');
  if (buf.length > policy.maxBytes) {
    return { ok: false, error: `Decoded asset exceeds ${policy.maxBytes} byte policy ceiling` };
  }

  const hex = buf.subarray(0, 12).toString('hex').toLowerCase();
  const ascii4 = buf.subarray(0, 4).toString('ascii');

  if (mimeLower.startsWith('image/')) {
    const isWebP = ascii4 === 'RIFF' && buf.subarray(8, 12).toString('ascii') === 'WEBP';
    const isJpeg = hex.startsWith('ffd8ff');
    const isPng = hex.startsWith('89504e47');
    const isTiff = hex.startsWith('49492a00') || hex.startsWith('4d4d002a');
    if (!isWebP && !isJpeg && !isPng && !isTiff) {
      return { ok: false, error: 'Image magic bytes verification failed' };
    }
  } else if (mimeLower === 'application/pdf') {
    if (!ascii4.startsWith('%PDF')) {
      return { ok: false, error: 'PDF header signature (%PDF) missing' };
    }
  }

  return { ok: true, mimeType: mimeLower, sizeBytes: buf.length };
}

export function normaliseExternalVideoUrl(rawUrl: string): {
  cleanUrl: string;
  youtubeId?: string;
  provider?: 'youtube' | 'vimeo' | 'direct' | 'other';
} {
  const trimmed = rawUrl.trim();
  if (!trimmed) return { cleanUrl: '' };

  try {
    const u = new URL(trimmed);
    const host = u.hostname.toLowerCase();
    if (host.includes('youtube.com')) {
      const vid = u.searchParams.get('v') || u.pathname.split('/').filter(Boolean).pop();
      if (vid && /^[a-zA-Z0-9_-]{6,20}$/.test(vid)) {
        return {
          cleanUrl: `https://www.youtube.com/watch?v=${vid}`,
          youtubeId: vid,
          provider: 'youtube',
        };
      }
    }
    if (host === 'youtu.be') {
      const vid = u.pathname.replace(/^\//, '').split('/')[0];
      if (vid && /^[a-zA-Z0-9_-]{6,20}$/.test(vid)) {
        return {
          cleanUrl: `https://www.youtube.com/watch?v=${vid}`,
          youtubeId: vid,
          provider: 'youtube',
        };
      }
    }
    if (host.includes('vimeo.com')) {
      return { cleanUrl: u.toString(), provider: 'vimeo' };
    }
    return { cleanUrl: u.toString(), provider: 'other' };
  } catch {
    return { cleanUrl: trimmed };
  }
}

export function normaliseStudioText(text: string, locale: Locale): string {
  const cleaned = (text || '').replace(/\r\n/g, '\n').trim();
  if (!cleaned) return '';
  if (locale === 'fa') {
    return normalizePersianText(cleaned, { enforceZwnj: true, normalizeQuotes: true });
  }
  return cleaned;
}

export function suggestSeoFromContent(input: {
  title: string;
  summary?: string;
  body?: string;
  locale: Locale;
  category?: string;
}): StudioSeoFields {
  const cleanTitle = input.title.trim();
  const baseBody = (input.summary || input.body || '').replace(/[#*_`>\[\]]/g, ' ').replace(/\s+/g, ' ').trim();
  const excerpt = baseBody.slice(0, 155) + (baseBody.length > 155 ? '…' : '');
  const prefix =
    input.locale === 'fa'
      ? `اثر دکتر حسن مکارمی: ${cleanTitle}`
      : input.locale === 'fr'
        ? `Œuvre du Dr Hassan Makaremi : ${cleanTitle}`
        : `Work by Dr Hassan Makaremi: ${cleanTitle}`;

  return {
    metaTitle: cleanTitle.slice(0, 68),
    metaDescription: excerpt || prefix,
    imageAltText: prefix,
    keywords: [input.category, 'دکتر حسن مکارمی', 'Hassan Makaremi'].filter(Boolean).join('، '),
    aeoKeyTakeaway: excerpt || prefix,
  };
}
