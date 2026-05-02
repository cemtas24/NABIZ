/** Ham tel + editoryal metinden kart altı için 2 cümlelik içgörü; başlık / köşeli tel tekrarını engeller. */

function condense(s: string): string {
  return s.replace(/\s+/g, ' ').trim().toLowerCase();
}

function stripBracketPrefix(s: string): string {
  return s.replace(/^\[[^\]]+\]\s*/i, '').trim();
}

function stripTimeFromSourceInner(inner: string): string {
  let s = inner.trim();
  s = s.replace(/\s*[-–|]\s*\d{1,2}:\d{2}(:\d{2})?\b.*$/i, '').trim();
  s = s.replace(/\s*[-–|]\s*\d{1,2}[./]\d{1,2}([./]\d{2,4})?\b.*$/i, '').trim();
  s = s.replace(/\s*\(\s*\d{1,2}[./]\d{1,2}([./]\d{2,4})?\s*\)\s*$/i, '').trim();
  return s;
}

function stripTechnicalLinesFromBody(body: string): string {
  return body
    .split(/\n/)
    .map((l) => l.trim())
    .filter((l) => l.length > 0)
    .filter((l) => !/^Kaynak:\s*https?:\/\//i.test(l))
    .filter((l) => !/^Tarih:\s*/i.test(l))
    .filter((l) => !/^Giri[sş]\s*Saati:/i.test(l))
    .join('\n')
    .replace(/Kaynak:\s*https?:\/\/\S+/gi, '')
    .trim();
}

function rawBodyFromWire(raw: string): string {
  const m = raw.match(/Haberin Asli \(Ham Govde\):\s*([\s\S]*)$/i);
  const body = (m?.[1] ?? raw).trim();
  return stripTechnicalLinesFromBody(body);
}

function firstTwoSentences(text: string): string {
  const compact = text.replace(/\s+/g, ' ').trim();
  if (!compact) return '';
  const parts = compact.split(/(?<=[.!?])\s+/).filter(Boolean);
  return parts.slice(0, 2).join(' ').trim();
}

function enforceTwoSentenceInsight(text: string): string {
  const cleaned = cleanInsightDisplayText(text);
  const two = firstTwoSentences(cleaned);
  return two || cleaned;
}

function looksLikeTitleEcho(body: string, title: string): boolean {
  const b = condense(body).slice(0, 2000);
  const t = condense(title).slice(0, 2000);
  if (!b || !t) return false;
  if (b === t) return true;
  if (b.length > 40 && t.length > 20 && b.includes(t)) return true;
  const bw = new Set((b.match(/[a-zğüşıöçâîû0-9]+/gi) ?? []).map((x) => x.toLowerCase()));
  const tw = new Set(t.match(/[a-zğüşıöçâîû0-9]+/gi) ?? []);
  if (tw.size === 0) return false;
  let inter = 0;
  for (const w of tw) if (bw.has(w.toLowerCase())) inter += 1;
  return inter / tw.size > 0.72;
}

function looksLikeWireNoise(s: string): boolean {
  const t = s.trim();
  if (!t) return true;
  if (/^\[[^\]]+\]/.test(t) && t.length < 120) return true;
  return false;
}

/** Tel köşeli parantez + saat kalıbını (ör. [Anadolu Ajansı Gündem - 23:45]) metinden siler. */
function stripWireBracketBlocks(s: string): string {
  let t = s;
  t = t.replace(/\[[^\]]*[-–—]\s*\d{1,2}:\d{2}(:\d{2})?[^\]]*\]/gi, ' ');
  for (let i = 0; i < 6 && /^\[[^\]]+\]/.test(t); i += 1) {
    t = t.replace(/^\[[^\]]+\]\s*/, '').trim();
  }
  return t.replace(/\s+/g, ' ').trim();
}

/** Özet alanı: teknik log, saat, URL kalmaz; yalnızca editoryal içgörü. */
export function cleanInsightDisplayText(text: string): string {
  let t = text.replace(/\r\n/g, '\n').replace(/\s+/g, ' ').trim();
  t = stripWireBracketBlocks(t);
  t = t.replace(/Kaynak:\s*https?:\/\/\S+/gi, '');
  t = t.replace(/Giri[sş]\s*Saati:\s*[^\s.]+/gi, '');
  t = t.replace(/Tarih:\s*[^\s.]+/gi, '');
  t = t.replace(/https?:\/\/[^\s)]+/g, '');
  t = t.replace(/\b\d{1,2}[.:]\d{2}(:\d{2})?\b/g, ' ');
  t = t.replace(/\b\d{1,2}[./]\d{1,2}[./]\d{2,4}\b/g, ' ');
  t = t.replace(/\s{2,}/g, ' ').trim();
  return stripWireBracketBlocks(t);
}

/** Kart başlığı: tel satırı, köşeli köşe saat etiketi ve yansıma yok. */
export function sanitizeCardHeadline(raw: string): string {
  let t = (raw || '').replace(/\s+/g, ' ').trim();
  t = stripWireBracketBlocks(t);
  while (/^\[[^\]]+\]/.test(t)) {
    t = stripBracketPrefix(t);
  }
  t = t.replace(/\s*[-–—]\s*\d{1,2}:\d{2}(:\d{2})?\s*$/i, '').trim();
  t = stripWireBracketBlocks(t);
  return t.replace(/\s+/g, ' ').trim() || 'Haber';
}

function bodyAfterSkippingWireOpeners(body: string): string {
  const compact = body.replace(/\s+/g, ' ').trim();
  if (!compact) return '';
  const parts = compact.split(/(?<=[.!?])\s+/).filter(Boolean);
  let i = 0;
  while (
    i < parts.length &&
    (looksLikeWireNoise(parts[i]) || /\[[^\]]*[-–—]\s*\d{1,2}:/i.test(parts[i]) || /^\[[^\]]+\]\s*$/.test(parts[i]))
  ) {
    i += 1;
  }
  return parts.slice(i).join(' ').trim() || stripWireBracketBlocks(compact);
}

/**
 * Kart EB Garamond alanı: ham gövdeden 2 cümle içgörü; editoryal metin başlığı tekrarlamıyorsa onu kullanır.
 */
export function buildInsightCaption(params: {
  raw_input?: string | null;
  editorial_content?: string | null;
  editorial_body?: string | null;
  editorial_title?: string | null;
}): string {
  const raw = String(params.raw_input ?? '');
  const rawBody = bodyAfterSkippingWireOpeners(rawBodyFromWire(raw));
  const title = sanitizeCardHeadline(String(params.editorial_title ?? '').trim());
  let elite = String(params.editorial_content ?? params.editorial_body ?? '').trim();
  elite = stripBracketPrefix(elite);
  elite = stripTechnicalLinesFromBody(elite.replace(/\r\n/g, '\n')).replace(/\s+/g, ' ').trim();
  elite = bodyAfterSkippingWireOpeners(elite);

  if (elite.length >= 36 && !looksLikeWireNoise(elite) && !looksLikeTitleEcho(elite, title)) {
    const two = firstTwoSentences(elite);
    if (two.length >= 28 && !looksLikeTitleEcho(two, title)) return enforceTwoSentenceInsight(two);
  }

  let insight = firstTwoSentences(rawBody);
  if (looksLikeTitleEcho(insight, title) || looksLikeWireNoise(insight)) {
    const parts = rawBody.replace(/\s+/g, ' ').trim().split(/(?<=[.!?])\s+/).filter(Boolean);
    insight = parts.slice(2, 4).join(' ').trim();
  }
  if (!insight || insight.length < 24) {
    insight = rawBody.replace(/\s+/g, ' ').trim().slice(0, 220).trim();
  }
  if (!insight) return 'Haber özeti hazırlanıyor.';
  return enforceTwoSentenceInsight(insight);
}

/**
 * Şerit kaynağı: tam isim (kesme / üç nokta yok), saat veya URL parçası yok; yalnızca haber kaynağı etiketi.
 */
export function fullSourceLabelForStrip(raw?: string | null, sourceLabel?: string | null, sourceUrl?: string | null): string {
  const m = String(raw ?? '').match(/^\[([^\]]+)\]/m);
  const fromBracket = m ? stripTimeFromSourceInner(m[1]) : '';
  const fromCol = stripTimeFromSourceInner(String(sourceLabel ?? '').trim());
  const host = (sourceUrl ?? '')
    .replace(/^https?:\/\//i, '')
    .split('/')[0]
    ?.replace(/^www\./i, '')
    .trim();
  const pick = (fromCol || fromBracket || host || 'NABIZ').replace(/\s+/g, ' ').trim();
  return pick.toLocaleUpperCase('tr-TR');
}

/** Geriye dönük isim; tam kaynak etiketi döner. */
export function shortSourceForStrip(
  raw?: string | null,
  sourceLabel?: string | null,
  sourceUrl?: string | null,
): string {
  return fullSourceLabelForStrip(raw, sourceLabel, sourceUrl);
}

/** Sol şerit genişliği ve merkez X (1080×1350 Elite kart). */
export const ELITE_STRIP_WIDTH = 172;
export const ELITE_STRIP_CENTER_X = ELITE_STRIP_WIDTH / 2;
export const ELITE_STRIP_RADIUS = 36;
export const ELITE_BADGE_CY = 126;
export const ELITE_BADGE_R = 58;
export const ELITE_CONTENT_X = 230;
export const ELITE_CATEGORY_DOT_X = 238;
export const ELITE_CATEGORY_TEXT_X = 256;
export const ELITE_HEADLINE_Y0 = 828;

const WIDE_STRIP_CHARS = new Set('MWÜÖŞĞÇ');
const NARROW_STRIP_CHARS = new Set('IİL1| ');

function stripCharWidthEm(ch: string): number {
  if (ch === ' ') return 0.32;
  const u = ch.toUpperCase();
  if (ch === 'İ' || ch === 'I' || ch === 'ı' || u === 'I') return 0.3;
  if (NARROW_STRIP_CHARS.has(ch) || NARROW_STRIP_CHARS.has(u)) return 0.3;
  if (WIDE_STRIP_CHARS.has(u)) return 0.72;
  return 0.58;
}

/** letter-spacing="0.04em" → 0.04 */
export function parseLetterSpacingEm(ls: string): number {
  const m = /^([\d.]+)\s*em$/i.exec(ls.trim());
  return m ? parseFloat(m[1]) : 0.04;
}

/** Döndürülmüş şeritte metnin kapladığı “uzunluk” (px) — SVG ile aynı kestirim. */
export function estimateStripTextWidth(text: string, fontSizePx: number, letterSpacingEm: number): number {
  const t = text.replace(/\s+/g, ' ');
  if (!t) return 0;
  let w = 0;
  for (const ch of t) w += stripCharWidthEm(ch) * fontSizePx;
  w += Math.max(0, t.length - 1) * letterSpacingEm * fontSizePx;
  return w;
}

function srcLetterSpacingEm(charCount: number): number {
  if (charCount > 52) return 0.012;
  if (charCount > 40) return 0.02;
  if (charCount > 28) return 0.032;
  if (charCount > 18) return 0.045;
  return 0.058;
}

/** Kaynak satırı ikon + boşluk dahil şeride sığacak font; metin tam yazılır (kısaltma yok). */
export function fitStripSourceTypography(
  sourceFull: string,
  maxSpanPx: number,
): { srcFs: number; srcLs: string } {
  const s = sourceFull.replace(/\s+/g, ' ').trim() || 'NABIZ';
  const n = s.length;
  const iconPad = 36;
  const budget = Math.max(72, maxSpanPx - iconPad);
  const minFs = 6;
  const maxFs = 22;
  for (let fs = maxFs; fs >= minFs; fs -= 1) {
    const ls = srcLetterSpacingEm(n);
    if (estimateStripTextWidth(s, fs, ls) <= budget) {
      return { srcFs: fs, srcLs: `${ls}em` };
    }
  }
  const ls = srcLetterSpacingEm(n);
  return { srcFs: minFs, srcLs: `${ls}em` };
}

/** Kaynak + ikon bloğunu şerit merkezinde hizalar (rotate(-90) öncesi yerel x). */
export function getEliteStripSourceAnchors(
  source: string,
  srcFs: number,
  srcLs: string,
  textWidthPx?: number,
): { iconLeft: number; textX: number } {
  const lsEm = parseLetterSpacingEm(srcLs);
  const tw = textWidthPx ?? estimateStripTextWidth(source.replace(/\s+/g, ' '), srcFs, lsEm);
  const iconW = 18 * 0.9;
  const gap = 7;
  const total = iconW + gap + tw;
  const start = -total / 2;
  return { iconLeft: start, textX: start + iconW + gap };
}

/** Geriye dönük: uzunluğa göre kabaca px (önizleme dışı kullanım). */
export function stripSourceFontPx(labelLength: number): number {
  const s = 'X'.repeat(Math.max(1, labelLength));
  return fitStripSourceTypography(s, 520).srcFs;
}

/** Referans Elite kart sol şerit geometrisi (SVG / canvas ortak). */
export type EliteStripLayout = {
  srcFs: number;
  srcLs: string;
  turFs: number;
  turLs: string;
  turCy: number;
  srcCy: number;
  nbzCy: number;
  nbzStripFs: number;
  sep1: number;
  sep2: number;
  sep3: number;
  /** Döndürülmüş kaynak satırı için üst sınır (ikon + metin toplamı, px). */
  maxSourceSpanPx: number;
};

export function getEliteStripLayout(sourceFull: string): EliteStripLayout {
  const s = sourceFull.replace(/\s+/g, ' ').trim() || 'NABIZ';
  const turFs = 24;
  const turLs = '0.2em';
  const nbzStripFs = 21;
  const sep1 = 358;
  const sep2 = 902;
  const sep3 = 1218;
  const nbzCy = 268;
  const srcCy = 1068;
  const turCy = 852;
  const zoneTop = sep2 + 26;
  const zoneBot = sep3 - 26;
  const iconGutter = 38;
  let maxSourceSpanPx = 2 * Math.min(srcCy - zoneTop - 10, zoneBot - srcCy - 10) - iconGutter;
  maxSourceSpanPx = Math.max(96, Math.min(560, maxSourceSpanPx));
  let { srcFs, srcLs } = fitStripSourceTypography(s, maxSourceSpanPx);

  const lsEm = () => parseLetterSpacingEm(srcLs);
  let halfSrc = estimateStripTextWidth(s, srcFs, lsEm()) / 2;

  while ((srcCy - halfSrc < zoneTop || srcCy + halfSrc > zoneBot) && srcFs > minStripFs()) {
    srcFs -= 1;
    srcLs = `${srcLetterSpacingEm(s.length)}em`;
    halfSrc = estimateStripTextWidth(s, srcFs, lsEm()) / 2;
  }

  return {
    srcFs,
    srcLs,
    turFs,
    turLs,
    turCy,
    srcCy,
    nbzCy,
    nbzStripFs,
    sep1,
    sep2,
    sep3,
    maxSourceSpanPx,
  };
}

function minStripFs(): number {
  return 6;
}

const DEGREE_PATTERN = /(\d{1,3}\s+ila\s+\d{1,3}\s+derece|\d{1,3}\s*[-–]\s*\d{1,3}\s+derece)/gi;

export function wrapCardTitleLines(title: string, width = 36, maxLines = 4): string[] {
  const words = title.replace(/\s+/g, ' ').trim().split(' ');
  const lines: string[] = [];
  let cur = '';
  for (const w of words) {
    const cand = `${cur} ${w}`.trim();
    if (cand.length > width && cur) {
      lines.push(cur);
      cur = w;
    } else {
      cur = cand;
    }
    if (lines.length >= maxLines) break;
  }
  if (cur && lines.length < maxLines) lines.push(cur);
  if (lines.length === maxLines && words.join(' ').length > lines.join(' ').length) {
    lines[maxLines - 1] = `${lines[maxLines - 1].slice(0, Math.max(6, width - 1))}…`;
  }
  if (lines.length === 0) lines.push('Haber');
  return lines;
}

export function wrapCaptionLines(text: string, width = 58, maxLines = 4): string[] {
  const words = text.replace(/\s+/g, ' ').trim().split(' ');
  const lines: string[] = [];
  let cur = '';
  for (const w of words) {
    const cand = `${cur} ${w}`.trim();
    if (cand.length > width && cur) {
      lines.push(cur);
      cur = w;
    } else {
      cur = cand;
    }
    if (lines.length >= maxLines) break;
  }
  if (cur && lines.length < maxLines) lines.push(cur);
  if (lines.length === 0) lines.push('Haber özeti hazırlanıyor.');
  if (lines.length === maxLines && words.join(' ').length > lines.join(' ').length) {
    lines[maxLines - 1] = `${lines[maxLines - 1].slice(0, Math.max(8, width - 1))}…`;
  }
  return lines;
}

/** Canvas: özet satırında derece aralığını kırmızı çizer. */
export function drawCaptionLineWithDegrees(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  line: string,
  fontSize = 34,
): void {
  const baseFont = `500 ${fontSize}px "EB Garamond", Garamond, serif`;
  const redFont = `700 ${fontSize}px "EB Garamond", Garamond, serif`;
  ctx.font = baseFont;
  let last = 0;
  let cx = x;
  ctx.textBaseline = 'top';
  const re = new RegExp(DEGREE_PATTERN.source, DEGREE_PATTERN.flags);
  re.lastIndex = 0;
  let m: RegExpExecArray | null;
  while ((m = re.exec(line)) !== null) {
    const pre = line.slice(last, m.index);
    if (pre) {
      ctx.font = baseFont;
      ctx.fillStyle = '#eceef2';
      ctx.fillText(pre, cx, y);
      cx += ctx.measureText(pre).width;
    }
    ctx.font = redFont;
    ctx.fillStyle = '#e02e2e';
    ctx.fillText(m[1], cx, y);
    cx += ctx.measureText(m[1]).width;
    last = m.index + m[1].length;
  }
  const tail = line.slice(last);
  if (tail) {
    ctx.font = baseFont;
    ctx.fillStyle = '#eceef2';
    ctx.fillText(tail, cx, y);
  }
}
