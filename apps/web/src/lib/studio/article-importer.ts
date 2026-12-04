import zlib from 'node:zlib';
import type { ContentPillar, Locale, StudioSeoFields } from '@makaremi/shared';
import { normalizePersianText } from '@/lib/etl/persian-normalizer';
import { suggestSeoFromContent } from './media-gatekeeper';

export interface ImportedArticleDraftPayload {
  sourceFormat: 'docx' | 'pdf' | 'markdown' | 'audio';
  detectedLocale: Locale;
  suggestedPillar: ContentPillar;
  title: string;
  subtitle: string;
  summary: string;
  bodyMarkdown: string;
  footnoteCount: number;
  tableCount: number;
  wordCount: number;
  readingTimeMinutes: number;
  seo: StudioSeoFields;
  warnings: string[];
}

function decodeXmlEntities(input: string): string {
  return input
    .replace(/&#x([0-9a-fA-F]+);/g, (_, hex) => {
      const cp = Number.parseInt(hex, 16);
      return Number.isFinite(cp) ? String.fromCodePoint(cp) : '';
    })
    .replace(/&#(\d+);/g, (_, dec) => {
      const cp = Number.parseInt(dec, 10);
      return Number.isFinite(cp) ? String.fromCodePoint(cp) : '';
    })
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&amp;/g, '&');
}

/**
 * Zero-dependency PKZIP Central Directory extractor for .docx OOXML containers.
 */
export function extractZipEntries(zipBuffer: Buffer): Map<string, Buffer> {
  const entries = new Map<string, Buffer>();
  if (zipBuffer.length < 22 || zipBuffer.subarray(0, 4).toString('hex') !== '504b0304') {
    throw new Error('Invalid ZIP / DOCX container header');
  }

  let eocdOffset = -1;
  const minSearch = Math.max(0, zipBuffer.length - 65558);
  for (let i = zipBuffer.length - 22; i >= minSearch; i--) {
    if (zipBuffer.readUInt32LE(i) === 0x06054b50) {
      eocdOffset = i;
      break;
    }
  }
  if (eocdOffset === -1) {
    throw new Error('ZIP End-of-Central-Directory record not found');
  }

  const totalEntries = zipBuffer.readUInt16LE(eocdOffset + 10);
  const cdOffset = zipBuffer.readUInt32LE(eocdOffset + 16);

  let pos = cdOffset;
  for (let idx = 0; idx < totalEntries && pos + 46 <= zipBuffer.length; idx++) {
    const sig = zipBuffer.readUInt32LE(pos);
    if (sig !== 0x02014b50) break;

    const compressionMethod = zipBuffer.readUInt16LE(pos + 10);
    const compressedSize = zipBuffer.readUInt32LE(pos + 20);
    const fileNameLen = zipBuffer.readUInt16LE(pos + 28);
    const extraLen = zipBuffer.readUInt16LE(pos + 30);
    const commentLen = zipBuffer.readUInt16LE(pos + 32);
    const localHeaderOffset = zipBuffer.readUInt32LE(pos + 42);

    const entryName = zipBuffer.subarray(pos + 46, pos + 46 + fileNameLen).toString('utf8');
    pos += 46 + fileNameLen + extraLen + commentLen;

    if (entryName.endsWith('/') || localHeaderOffset + 30 > zipBuffer.length) continue;
    if (zipBuffer.readUInt32LE(localHeaderOffset) !== 0x04034b50) continue;

    const localNameLen = zipBuffer.readUInt16LE(localHeaderOffset + 26);
    const localExtraLen = zipBuffer.readUInt16LE(localHeaderOffset + 28);
    const dataStart = localHeaderOffset + 30 + localNameLen + localExtraLen;
    const dataEnd = dataStart + compressedSize;
    if (dataEnd > zipBuffer.length) continue;

    const rawSlice = zipBuffer.subarray(dataStart, dataEnd);
    if (compressionMethod === 0) {
      entries.set(entryName, Buffer.from(rawSlice));
    } else if (compressionMethod === 8) {
      entries.set(entryName, zlib.inflateRawSync(rawSlice));
    }
  }

  return entries;
}

function parseRelsHyperlinks(relsXml: string): Map<string, string> {
  const map = new Map<string, string>();
  const relRegex = /<Relationship\b[^>]*>/g;
  let m: RegExpExecArray | null;
  while ((m = relRegex.exec(relsXml)) !== null) {
    const tag = m[0];
    const idMatch = /\bId="([^"]+)"/.exec(tag);
    const targetMatch = /\bTarget="([^"]+)"/.exec(tag);
    if (idMatch && targetMatch) {
      const url = decodeXmlEntities(targetMatch[1]);
      if (/^https?:\/\//i.test(url)) {
        map.set(idMatch[1], url);
      }
    }
  }
  return map;
}

function extractPlainRunsFromXml(xmlFragment: string): string {
  const out: string[] = [];
  const tokenRe = /<w:t(?:\s[^>]*)?>([\s\S]*?)<\/w:t>|<w:tab\s*\/>|<w:br(?:\s[^>]*)?\/>/g;
  let m: RegExpExecArray | null;
  while ((m = tokenRe.exec(xmlFragment)) !== null) {
    if (m[0].startsWith('<w:tab')) {
      out.push(' ');
    } else if (m[0].startsWith('<w:br')) {
      out.push('\n');
    } else {
      out.push(decodeXmlEntities(m[1] || ''));
    }
  }
  return out.join('').replace(/[ \t]+\n/g, '\n').trim();
}

function parseNotesXml(notesXml: string, tagName: 'footnote' | 'endnote'): Map<string, string> {
  const notes = new Map<string, string>();
  const noteRe = new RegExp(`<w:${tagName}\\b([^>]*)>([\\s\\S]*?)<\\/w:${tagName}>`, 'g');
  let m: RegExpExecArray | null;
  while ((m = noteRe.exec(notesXml)) !== null) {
    const attrs = m[1] || '';
    const inner = m[2] || '';
    if (/w:type="(?:separator|continuationSeparator)"/i.test(attrs)) continue;
    const idMatch = /\bw:id="(-?\d+)"/.exec(attrs);
    if (!idMatch) continue;
    const numId = Number.parseInt(idMatch[1], 10);
    if (numId <= 0) continue;

    const paragraphs: string[] = [];
    const pRe = /<w:p\b[\s\S]*?<\/w:p>/g;
    let pm: RegExpExecArray | null;
    while ((pm = pRe.exec(inner)) !== null) {
      const txt = extractPlainRunsFromXml(pm[0]);
      if (txt) paragraphs.push(txt);
    }
    const joined = paragraphs.join(' ').trim();
    if (joined) {
      notes.set(idMatch[1], joined);
    }
  }
  return notes;
}

function hasEnabledToggleProp(rPrXml: string, propTag: 'b' | 'i'): boolean {
  const re = new RegExp(`<w:${propTag}(?:\\s+([^/>]*))?\\/?>`);
  const match = re.exec(rPrXml);
  if (!match) return false;
  const attrs = match[1] || '';
  if (/w:val="(?:0|false|none)"/i.test(attrs)) return false;
  return true;
}

function renderRunXml(runXml: string): string {
  const rPrMatch = /<w:rPr>([\s\S]*?)<\/w:rPr>/.exec(runXml);
  const rPr = rPrMatch ? rPrMatch[1] : '';
  const raw = extractPlainRunsFromXml(runXml);
  if (!raw) return '';

  const trimmed = raw.trim();
  if (!trimmed) return raw;

  const lead = raw.slice(0, raw.indexOf(trimmed));
  const trail = raw.slice(raw.indexOf(trimmed) + trimmed.length);
  const isBold = hasEnabledToggleProp(rPr, 'b');
  const isItalic = hasEnabledToggleProp(rPr, 'i');

  let formatted = trimmed;
  if (isBold && isItalic) {
    formatted = `***${formatted}***`;
  } else if (isBold) {
    formatted = `**${formatted}**`;
  } else if (isItalic) {
    formatted = `*${formatted}*`;
  }
  return `${lead}${formatted}${trail}`;
}

export function parseDocxBufferToStructuredArticle(buffer: Buffer, fileName = ''): ImportedArticleDraftPayload {
  const entries = extractZipEntries(buffer);
  const docBuf = entries.get('word/document.xml');
  if (!docBuf) {
    throw new Error('word/document.xml missing inside .docx archive');
  }

  const docXml = docBuf.toString('utf8');
  const relsXml = entries.get('word/_rels/document.xml.rels')?.toString('utf8') || '';
  const footnotesXml = entries.get('word/footnotes.xml')?.toString('utf8') || '';
  const endnotesXml = entries.get('word/endnotes.xml')?.toString('utf8') || '';
  const coreXml = entries.get('docProps/core.xml')?.toString('utf8') || '';

  const relsMap = parseRelsHyperlinks(relsXml);
  const footnotesMap = parseNotesXml(footnotesXml, 'footnote');
  const endnotesMap = parseNotesXml(endnotesXml, 'endnote');

  let extractedTitle = '';
  let extractedSubtitle = '';
  const dcTitleMatch = /<dc:title>([\s\S]*?)<\/dc:title>/.exec(coreXml);
  if (dcTitleMatch) {
    extractedTitle = decodeXmlEntities(dcTitleMatch[1].trim());
  }

  const usedFootnotes: Array<{ index: number; text: string }> = [];
  let tableCount = 0;

  const renderParagraphInline = (pXml: string): string => {
    const inlineParts: string[] = [];
    const tokenRe =
      /<w:hyperlink\b([^>]*)>([\s\S]*?)<\/w:hyperlink>|<w:footnoteReference\b([^>]*)\/>|<w:endnoteReference\b([^>]*)\/>|<w:r\b[\s\S]*?<\/w:r>/g;
    let m: RegExpExecArray | null;
    while ((m = tokenRe.exec(pXml)) !== null) {
      if (m[0].startsWith('<w:hyperlink')) {
        const attrs = m[1] || '';
        const inner = m[2] || '';
        const rIdMatch = /\br:id="([^"]+)"/.exec(attrs);
        const label = extractPlainRunsFromXml(inner);
        const href = rIdMatch ? relsMap.get(rIdMatch[1]) : undefined;
        if (label && href) {
          inlineParts.push(`[${label}](${href})`);
        } else if (label) {
          inlineParts.push(label);
        }
      } else if (m[0].startsWith('<w:footnoteReference')) {
        const idMatch = /\bw:id="(-?\d+)"/.exec(m[3] || '');
        const noteText = idMatch ? footnotesMap.get(idMatch[1]) : undefined;
        if (noteText) {
          const nextIdx = usedFootnotes.length + 1;
          usedFootnotes.push({ index: nextIdx, text: noteText });
          inlineParts.push(`[^${nextIdx}]`);
        }
      } else if (m[0].startsWith('<w:endnoteReference')) {
        const idMatch = /\bw:id="(-?\d+)"/.exec(m[4] || '');
        const noteText = idMatch ? endnotesMap.get(idMatch[1]) : undefined;
        if (noteText) {
          const nextIdx = usedFootnotes.length + 1;
          usedFootnotes.push({ index: nextIdx, text: noteText });
          inlineParts.push(`[^${nextIdx}]`);
        }
      } else {
        inlineParts.push(renderRunXml(m[0]));
      }
    }
    return inlineParts
      .join('')
      .replace(/\*\*\s+\*\*/g, ' ')
      .replace(/\*\*\*\*/g, '')
      .trim();
  };

  const bodyMatch = /<w:body>([\s\S]*?)<\/w:body>/.exec(docXml);
  const bodyXml = bodyMatch ? bodyMatch[1] : docXml;

  const blocks: string[] = [];
  const blockRe = /<w:tbl\b[\s\S]*?<\/w:tbl>|<w:p\b[\s\S]*?<\/w:p>/g;
  let bm: RegExpExecArray | null;

  while ((bm = blockRe.exec(bodyXml)) !== null) {
    const block = bm[0];
    if (block.startsWith('<w:tbl')) {
      const rows: string[][] = [];
      const rowRe = /<w:tr\b[\s\S]*?<\/w:tr>/g;
      let rm: RegExpExecArray | null;
      while ((rm = rowRe.exec(block)) !== null) {
        const cells: string[] = [];
        const cellRe = /<w:tc\b[\s\S]*?<\/w:tc>/g;
        let cm: RegExpExecArray | null;
        while ((cm = cellRe.exec(rm[0])) !== null) {
          const cellText = extractPlainRunsFromXml(cm[0]).replace(/\|/g, '\\|').replace(/\n+/g, ' ').trim();
          cells.push(cellText || '—');
        }
        if (cells.length > 0) rows.push(cells);
      }

      if (rows.length > 0) {
        tableCount++;
        const colCount = Math.max(...rows.map((r) => r.length));
        const normalizedRows = rows.map((r) => {
          const padded = [...r];
          while (padded.length < colCount) padded.push('');
          return padded;
        });
        const headerLine = `| ${normalizedRows[0].join(' | ')} |`;
        const dividerLine = `| ${normalizedRows[0].map(() => '---').join(' | ')} |`;
        const dataLines = normalizedRows.slice(1).map((r) => `| ${r.join(' | ')} |`);
        blocks.push([headerLine, dividerLine, ...dataLines].join('\n'));
      }
      continue;
    }

    // Paragraph block
    const pStyleMatch = /<w:pStyle\s+w:val="([^"]+)"/i.exec(block);
    const styleVal = (pStyleMatch ? pStyleMatch[1] : '').toLowerCase();
    const isList = /<w:numPr\b/.test(block);
    const text = renderParagraphInline(block);
    if (!text) continue;

    if ((styleVal === 'title' || styleVal === 'عنوان') && !extractedTitle) {
      extractedTitle = text.replace(/^\*\*|\*\*$/g, '').trim();
      continue;
    }
    if ((styleVal === 'subtitle' || styleVal === 'زیرعنوان') && !extractedSubtitle) {
      extractedSubtitle = text.replace(/^\*|\*$/g, '').replace(/^\*\*|\*\*$/g, '').trim();
      continue;
    }

    if (/^(?:heading\s*1|heading1|titre1|titre\s*1|1)$/.test(styleVal)) {
      if (!extractedTitle && blocks.length === 0 && text.length < 180) {
        extractedTitle = text.replace(/^\*\*|\*\*$/g, '').trim();
      } else {
        blocks.push(`## ${text.replace(/^\*\*|\*\*$/g, '').trim()}`);
      }
    } else if (/^(?:heading\s*2|heading2|titre2|titre\s*2|2)$/.test(styleVal)) {
      blocks.push(`### ${text.replace(/^\*\*|\*\*$/g, '').trim()}`);
    } else if (/^(?:heading\s*3|heading3|titre3|titre\s*3|3|heading\s*4|heading4)$/.test(styleVal)) {
      blocks.push(`#### ${text.replace(/^\*\*|\*\*$/g, '').trim()}`);
    } else if (styleVal.includes('quote') || styleVal.includes('citation')) {
      blocks.push(
        text
          .split('\n')
          .map((l) => `> ${l.trim()}`)
          .join('\n')
      );
    } else if (isList) {
      blocks.push(`- ${text}`);
    } else {
      blocks.push(text);
    }
  }

  // Fallback title from first short bold/heading-like block or filename
  if (!extractedTitle && blocks.length > 0) {
    const first = blocks[0].replace(/^#+\s*/, '').replace(/^\*\*|\*\*$/g, '').trim();
    if (first.length > 3 && first.length <= 150 && !first.endsWith('.') && !first.endsWith('۔')) {
      extractedTitle = first;
      blocks.shift();
    }
  }
  if (!extractedTitle) {
    extractedTitle = fileName.replace(/\.[^.]+$/, '').replace(/[-_]+/g, ' ').trim() || 'مقاله پژوهشی جدید';
  }

  if (usedFootnotes.length > 0) {
    blocks.push(
      usedFootnotes.map((fn) => `[^${fn.index}]: ${fn.text}`).join('\n')
    );
  }

  return finalizeImportedPayload({
    sourceFormat: 'docx',
    rawTitle: extractedTitle,
    rawSubtitle: extractedSubtitle,
    rawBodyMarkdown: blocks.join('\n\n'),
    footnoteCount: usedFootnotes.length,
    tableCount,
    warnings: [],
  });
}

/**
 * Pure Node.js PDF text extractor (decompresses /FlateDecode content streams & UTF-16BE / literal text strings).
 */
export function parsePdfBufferToStructuredArticle(buffer: Buffer, fileName = ''): ImportedArticleDraftPayload {
  if (buffer.length < 8 || !buffer.subarray(0, 5).toString('ascii').startsWith('%PDF')) {
    throw new Error('Invalid PDF header (%PDF signature missing)');
  }

  const extractedFragments: string[] = [];
  const latin1 = buffer.toString('latin1');
  const streamRe = /stream\r?\n([\s\S]*?)\r?\nendstream/g;
  let sm: RegExpExecArray | null;

  const decodePdfHexToken = (hexRaw: string): string => {
    const clean = hexRaw.replace(/\s+/g, '');
    if (clean.toUpperCase().startsWith('FEFF') && clean.length >= 8) {
      const buf = Buffer.from(clean.slice(4), 'hex');
      let out = '';
      for (let i = 0; i + 1 < buf.length; i += 2) {
        out += String.fromCharCode(buf.readUInt16BE(i));
      }
      return out;
    }
    return Buffer.from(clean, 'hex').toString('utf8');
  };

  const decodePdfLiteral = (lit: string): string => {
    return lit
      .replace(/\\n/g, '\n')
      .replace(/\\r/g, '\r')
      .replace(/\\t/g, ' ')
      .replace(/\\\(/g, '(')
      .replace(/\\\)/g, ')')
      .replace(/\\\\/g, '\\');
  };

  const extractTextOps = (content: string) => {
    const btRe = /BT([\s\S]*?)ET/g;
    let bm: RegExpExecArray | null;
    while ((bm = btRe.exec(content)) !== null) {
      const block = bm[1];
      const lineParts: string[] = [];
      const opRe = /\((?:\\.|[^\\)])*\)\s*Tj|<([0-9A-Fa-f\s]+)>\s*Tj|\[([\s\S]*?)\]\s*TJ/g;
      let om: RegExpExecArray | null;
      while ((om = opRe.exec(block)) !== null) {
        if (om[1]) {
          lineParts.push(decodePdfHexToken(om[1]));
        } else if (om[2] !== undefined) {
          const subRe = /\(((?:\\.|[^\\)])*)\)|<([0-9A-Fa-f\s]+)>/g;
          let subm: RegExpExecArray | null;
          while ((subm = subRe.exec(om[2])) !== null) {
            if (subm[1] !== undefined) lineParts.push(decodePdfLiteral(subm[1]));
            else if (subm[2]) lineParts.push(decodePdfHexToken(subm[2]));
          }
        } else {
          const inner = /^\(((?:\\.|[^\\)])*)\)/.exec(om[0]);
          if (inner) lineParts.push(decodePdfLiteral(inner[1]));
        }
      }
      const joined = lineParts.join('').replace(/\x00/g, '').trim();
      if (joined) extractedFragments.push(joined);
    }
  };

  while ((sm = streamRe.exec(latin1)) !== null) {
    const startByte = sm.index + sm[0].indexOf('\n') + 1;
    const rawLen = sm[1].length;
    const rawSlice = buffer.subarray(startByte, startByte + rawLen);
    try {
      const inflated = zlib.inflateSync(rawSlice).toString('latin1');
      extractTextOps(inflated);
    } catch {
      extractTextOps(sm[1]);
    }
  }

  const warnings: string[] = [];
  const rawJoined = extractedFragments
    .join('\n')
    .replace(/[ \t]+/g, ' ')
    .replace(/\n{3,}/g, '\n\n')
    .trim();

  if (rawJoined.length < 40) {
    warnings.push(
      'این فایل PDF عمدتاً اسکن تصویری است یا فونت سفارشی بدون جدول یونیکد دارد؛ فایل PDF به‌عنوان سند اصلی حفظ شد و می‌توانید چکیده یا متن را در ویرایشگر تکمیل کنید.'
    );
  }

  const lines = rawJoined.split(/\n+/).map((l) => l.trim()).filter(Boolean);
  const titleCandidate =
    lines[0] && lines[0].length <= 150
      ? lines[0]
      : fileName.replace(/\.[^.]+$/, '').replace(/[-_]+/g, ' ').trim() || 'مقاله استخراج‌شده از PDF';
  const bodyLines = lines[0] === titleCandidate ? lines.slice(1) : lines;

  return finalizeImportedPayload({
    sourceFormat: 'pdf',
    rawTitle: titleCandidate,
    rawSubtitle: '',
    rawBodyMarkdown: bodyLines.join('\n\n'),
    footnoteCount: 0,
    tableCount: 0,
    warnings,
  });
}

export function parseMarkdownTextToStructuredArticle(
  rawText: string,
  fileName = '',
  sourceFormat: 'markdown' | 'audio' = 'markdown'
): ImportedArticleDraftPayload {
  const lines = rawText.replace(/\r\n/g, '\n').split('\n');
  let title = '';
  let subtitle = '';
  const bodyLines: string[] = [];

  for (let i = 0; i < lines.length; i++) {
    const trimmed = lines[i].trim();
    if (!title && /^#\s+(.+)$/.test(trimmed)) {
      title = trimmed.replace(/^#\s+/, '').trim();
      continue;
    }
    if (title && !subtitle && bodyLines.filter(Boolean).length === 0 && /^_(.+)_$/.test(trimmed)) {
      subtitle = trimmed.slice(1, -1).trim();
      continue;
    }
    bodyLines.push(lines[i]);
  }

  if (!title) {
    const firstNonEmpty = bodyLines.find((l) => l.trim().length > 0)?.trim() || '';
    if (firstNonEmpty && firstNonEmpty.length <= 130 && !firstNonEmpty.startsWith('##')) {
      title = firstNonEmpty.replace(/^\*\*|\*\*$/g, '');
      const idx = bodyLines.findIndex((l) => l.trim() === firstNonEmpty);
      if (idx !== -1) bodyLines.splice(idx, 1);
    } else {
      title = fileName.replace(/\.[^.]+$/, '').replace(/[-_]+/g, ' ').trim() || 'جستار جدید';
    }
  }

  const footnoteMatches = rawText.match(/\[\^[^\]]+\]:/g);

  return finalizeImportedPayload({
    sourceFormat,
    rawTitle: title,
    rawSubtitle: subtitle,
    rawBodyMarkdown: bodyLines.join('\n').trim(),
    footnoteCount: footnoteMatches ? footnoteMatches.length : 0,
    tableCount: (rawText.match(/\n\|\s*---/g) || []).length,
    warnings: [],
  });
}

function inferArticlePillar(text: string): ContentPillar {
  const bag = text.toLowerCase();
  if (/(دادخواهی|حقوق بشر|خاوران|اعدام|زندان|droits humains|justice transitionnelle|fidh|lddhi)/.test(bag)) {
    return 'human_rights_dadkhahi';
  }
  if (/(خوشنویسی|خط‌نقاشی|خط نقاشی|نستعلیق|نمایشگاه|بوم|چنبره|حافظ|رندی|calligraphie|peinture|hafez)/.test(bag)) {
    return 'art_calligraphy';
  }
  if (/(سرزمین فرهنگی|گذار دموکراتیک|سکولاریسم|شاهنامه|راهبرد|استراتژی|توسعه|terre culturelle|transition)/.test(bag)) {
    return 'cultural_strategy';
  }
  return 'psychoanalysis';
}

function detectTextLocale(text: string): Locale {
  if (/[\u0600-\u06FF]/.test(text)) return 'fa';
  if (/[éèêëàâîïôùûçœæ]|(\b(?:psychanalyse|inconscient|sujet|dans|pour|avec|cette)\b)/i.test(text)) {
    return 'fr';
  }
  return 'en';
}

function finalizeImportedPayload(input: {
  sourceFormat: 'docx' | 'pdf' | 'markdown' | 'audio';
  rawTitle: string;
  rawSubtitle: string;
  rawBodyMarkdown: string;
  footnoteCount: number;
  tableCount: number;
  warnings: string[];
}): ImportedArticleDraftPayload {
  const sample = `${input.rawTitle} ${input.rawSubtitle} ${input.rawBodyMarkdown}`;
  const detectedLocale = detectTextLocale(sample);

  const norm = (s: string) =>
    detectedLocale === 'fa'
      ? normalizePersianText(s, { enforceZwnj: true })
      : s.replace(/\r\n/g, '\n').trim();

  const title = norm(input.rawTitle);
  const subtitle = norm(input.rawSubtitle);
  const bodyMarkdown = norm(input.rawBodyMarkdown);

  // Extract a clean 2-3 sentence executive summary from the first substantive paragraph
  const plainParagraphs = bodyMarkdown
    .split(/\n{2,}/)
    .map((p) => p.trim())
    .filter(
      (p) =>
        p.length >= 45 &&
        !p.startsWith('#') &&
        !p.startsWith('|') &&
        !p.startsWith('[^') &&
        !p.startsWith('![')
    );

  const firstPara = (plainParagraphs[0] || '')
    .replace(/\[\^\d+\]/g, '')
    .replace(/[*_>`]/g, '')
    .replace(/\[([^\]]+)\]\([^)]+\)/g, '$1')
    .trim();

  const summary =
    firstPara.length > 320 ? `${firstPara.slice(0, 317).trim()}...` : firstPara;

  const plainWords = bodyMarkdown
    .replace(/https?:\/\/\S+/g, ' ')
    .replace(/[#>*_`~\[\]()|]/g, ' ')
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  const wordCount = plainWords.length;
  const readingTimeMinutes = Math.max(1, Math.round(wordCount / 190));
  const suggestedPillar = inferArticlePillar(`${title} ${subtitle} ${bodyMarkdown}`);

  const seo = suggestSeoFromContent({
    title,
    summary,
    body: bodyMarkdown,
    locale: detectedLocale,
  });

  return {
    sourceFormat: input.sourceFormat,
    detectedLocale,
    suggestedPillar,
    title,
    subtitle,
    summary,
    bodyMarkdown,
    footnoteCount: input.footnoteCount,
    tableCount: input.tableCount,
    wordCount,
    readingTimeMinutes,
    seo,
    warnings: input.warnings,
  };
}
