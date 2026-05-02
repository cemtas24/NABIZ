import SmartCrop from 'smartcrop';
import {
  ELITE_BADGE_CY,
  ELITE_BADGE_R,
  ELITE_CATEGORY_DOT_X,
  ELITE_CATEGORY_TEXT_X,
  ELITE_CONTENT_X,
  ELITE_HEADLINE_Y0,
  drawCaptionLineWithDegrees,
  ELITE_STRIP_CENTER_X,
  ELITE_STRIP_RADIUS,
  ELITE_STRIP_WIDTH,
  getEliteStripLayout,
  getEliteStripSourceAnchors,
  parseLetterSpacingEm,
  wrapCaptionLines,
  wrapCardTitleLines,
} from './socialEliteCardText';

export type EliteSocialCardPaintOpts = {
  cardTitle: string;
  summaryText: string;
  source: string;
  category: string;
  bgUrl: string;
  logoDataUri: string;
  locationLabel?: string;
};

export type EliteOverlayTextOpts = {
  cardTitle: string;
  summaryText: string;
  source: string;
  category: string;
  logoDataUri: string;
  locationLabel?: string;
};

const logoImageCache = new Map<string, Promise<HTMLImageElement | null>>();

type FocalPoint = { x: number; y: number };

async function loadLogoImage(dataUri: string): Promise<HTMLImageElement | null> {
  if (!dataUri) return null;
  const cached = logoImageCache.get(dataUri);
  if (cached) return cached;
  const p = new Promise<HTMLImageElement | null>((resolve) => {
    const logo = new Image();
    logo.onload = () => resolve(logo);
    logo.onerror = () => resolve(null);
    logo.src = dataUri;
  });
  logoImageCache.set(dataUri, p);
  return p;
}

function drawStripSeparator(ctx: CanvasRenderingContext2D, y: number): void {
  const cx = ELITE_STRIP_CENTER_X;
  ctx.strokeStyle = 'rgba(255,255,255,0.38)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(cx - 54, y);
  ctx.lineTo(cx + 54, y);
  ctx.stroke();
}

function drawPinPath(ctx: CanvasRenderingContext2D, ox: number, oy: number, scale: number): void {
  ctx.save();
  ctx.translate(ox, oy);
  ctx.scale(scale, scale);
  ctx.beginPath();
  ctx.moveTo(8, 22);
  ctx.bezierCurveTo(2, 12, 0, 8, 0, 6.5);
  ctx.bezierCurveTo(0, 3, 3.5, 0, 8, 0);
  ctx.bezierCurveTo(12.5, 0, 16, 3, 16, 6.5);
  ctx.bezierCurveTo(16, 8, 14, 12, 8, 22);
  ctx.closePath();
  ctx.fillStyle = '#f4f6fb';
  ctx.fill();
  ctx.fillStyle = '#1a1f2e';
  ctx.beginPath();
  ctx.arc(8, 6.2, 2.1, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

function drawLeftStripPath(ctx: CanvasRenderingContext2D): void {
  const L = 0;
  const R = ELITE_STRIP_RADIUS;
  const c = ctx as CanvasRenderingContext2D & {
    roundRect?: (x: number, y: number, w: number, h: number, r: number | number[]) => void;
  };
  if (typeof c.roundRect === 'function') {
    c.roundRect(L, 0, ELITE_STRIP_WIDTH, 1350, [R, 0, 0, R]);
    return;
  }
  ctx.beginPath();
  ctx.moveTo(R, 0);
  ctx.lineTo(ELITE_STRIP_WIDTH, 0);
  ctx.lineTo(ELITE_STRIP_WIDTH, 1350);
  ctx.lineTo(R, 1350);
  ctx.arc(R, 1350 - R, R, Math.PI / 2, Math.PI, false);
  ctx.lineTo(0, R);
  ctx.arc(R, R, R, Math.PI, -Math.PI / 2, false);
  ctx.closePath();
}

function measureSourceRowWidth(
  ctx: CanvasRenderingContext2D,
  source: string,
  fontSize: number,
  lsEm: number,
): number {
  const pad = 36;
  const c = ctx as CanvasRenderingContext2D & { letterSpacing?: string };
  if (typeof c.letterSpacing === 'string') c.letterSpacing = `${lsEm * fontSize}px`;
  ctx.font = `500 ${fontSize}px Inter, Arial, sans-serif`;
  const tw = ctx.measureText(source).width;
  c.letterSpacing = '0px';
  return tw + pad;
}

function drawSourceIcon(ctx: CanvasRenderingContext2D, ox: number, oy: number, scale: number): void {
  ctx.save();
  ctx.translate(ox, oy);
  ctx.scale(scale, scale);
  ctx.strokeStyle = '#c5cad8';
  ctx.lineWidth = 1.35;
  ctx.lineCap = 'round';
  ctx.strokeRect(2, 2.5, 16, 12);
  ctx.beginPath();
  ctx.moveTo(4, 6.5);
  ctx.lineTo(16, 6.5);
  ctx.moveTo(4, 9.5);
  ctx.lineTo(14, 9.5);
  ctx.stroke();
  ctx.fillStyle = '#c5cad8';
  ctx.fillRect(5, 4.5, 3.5, 2.5);
  ctx.restore();
}

async function detectFaceFocalPoint(img: HTMLImageElement): Promise<FocalPoint | null> {
  try {
    const FaceDetectorCtor = (globalThis as { FaceDetector?: new (o?: unknown) => { detect: (i: CanvasImageSource) => Promise<Array<{ boundingBox?: DOMRectReadOnly }>> } }).FaceDetector;
    if (!FaceDetectorCtor) return null;
    const detector = new FaceDetectorCtor({ fastMode: true, maxDetectedFaces: 8 });
    const faces = await detector.detect(img);
    if (!faces.length) return null;
    let sumX = 0;
    let sumY = 0;
    let weight = 0;
    for (const f of faces) {
      const box = f.boundingBox;
      if (!box) continue;
      const cx = box.x + box.width / 2;
      const cy = box.y + box.height / 2;
      const w = Math.max(1, box.width * box.height);
      sumX += cx * w;
      sumY += cy * w;
      weight += w;
    }
    if (weight <= 0) return null;
    return { x: sumX / weight, y: sumY / weight };
  } catch {
    return null;
  }
}

async function detectSmartCropFocalPoint(img: HTMLImageElement): Promise<FocalPoint | null> {
  try {
    const result = await SmartCrop.crop(img, { width: 1080, height: 1350, ruleOfThirds: true, minScale: 0.85 });
    const top = result.topCrop;
    if (!top) return null;
    return { x: top.x + top.width / 2, y: top.y + top.height / 2 };
  } catch {
    return null;
  }
}

function drawCoverSmart(
  ctx: CanvasRenderingContext2D,
  img: HTMLImageElement,
  targetW: number,
  targetH: number,
  focus: FocalPoint | null,
): void {
  const iw = Math.max(1, img.width);
  const ih = Math.max(1, img.height);
  const targetRatio = targetW / targetH;
  const imageRatio = iw / ih;

  let sx = 0;
  let sy = 0;
  let sw = iw;
  let sh = ih;

  if (imageRatio > targetRatio) {
    sh = ih;
    sw = sh * targetRatio;
    const cx = focus ? focus.x : iw / 2;
    sx = Math.max(0, Math.min(iw - sw, cx - sw / 2));
  } else {
    sw = iw;
    sh = sw / targetRatio;
    const cy = focus ? focus.y : ih / 2;
    sy = Math.max(0, Math.min(ih - sh, cy - sh / 2));
  }
  ctx.drawImage(img, sx, sy, sw, sh, 0, 0, targetW, targetH);
}

async function drawEliteOverlay(ctx: CanvasRenderingContext2D, opts: EliteOverlayTextOpts): Promise<void> {
  const { cardTitle, summaryText, source, category, logoDataUri, locationLabel } = opts;
  const st = getEliteStripLayout(source);
  const titleLines = wrapCardTitleLines(cardTitle, 36, 4);
  const capLines = wrapCaptionLines(summaryText);
  const cat = category.toUpperCase();

  const fade = ctx.createLinearGradient(0, 0, 0, 1350);
  fade.addColorStop(0, 'rgba(0,0,0,0.06)');
  fade.addColorStop(0.45, 'rgba(0,0,0,0.38)');
  fade.addColorStop(1, 'rgba(0,0,0,0.96)');
  ctx.fillStyle = fade;
  ctx.fillRect(0, 0, 1080, 1350);

  const strip = ctx.createLinearGradient(0, 0, ELITE_STRIP_WIDTH, 0);
  strip.addColorStop(0, 'rgba(8,11,18,0.92)');
  strip.addColorStop(0.55, 'rgba(14,18,26,0.78)');
  strip.addColorStop(1, 'rgba(22,28,38,0.62)');
  ctx.fillStyle = strip;
  drawLeftStripPath(ctx);
  ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,0.48)';
  ctx.lineWidth = 1;
  drawLeftStripPath(ctx);
  ctx.stroke();

  ctx.strokeStyle = 'rgba(169,172,181,0.9)';
  ctx.lineWidth = 2;
  const r = 52;
  ctx.beginPath();
  ctx.moveTo(12 + r, 12);
  ctx.arcTo(1068, 12, 1068, 1338, r);
  ctx.arcTo(1068, 1338, 12, 1338, r);
  ctx.arcTo(12, 1338, 12, 12, r);
  ctx.arcTo(12, 12, 1068, 12, r);
  ctx.closePath();
  ctx.stroke();

  drawStripSeparator(ctx, st.sep1);
  drawStripSeparator(ctx, st.sep2);
  drawStripSeparator(ctx, st.sep3);
  ctx.fillStyle = '#e02e2e';
  ctx.beginPath();
  ctx.arc(ELITE_STRIP_CENTER_X, 270, 6, 0, Math.PI * 2);
  ctx.fill();

  const cx = ELITE_STRIP_CENTER_X;
  ctx.beginPath();
  ctx.arc(cx, ELITE_BADGE_CY, ELITE_BADGE_R, 0, Math.PI * 2);
  ctx.fillStyle = '#07111f';
  ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,0.82)';
  ctx.stroke();

  const logo = await loadLogoImage(logoDataUri);
  if (logo && logo.naturalWidth > 0) {
    ctx.drawImage(logo, cx - 45, 80, 90, 90);
  }

  ctx.save();
  ctx.translate(cx, st.turCy);
  ctx.rotate(-Math.PI / 2);
  drawPinPath(ctx, -54, -11, 0.95);
  ctx.font = `600 ${st.turFs}px Inter, Arial, sans-serif`;
  ctx.fillStyle = '#ffffff';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillText((locationLabel || 'TÜRKİYE').toUpperCase(), -34, 6);
  ctx.restore();

  const lsEm = parseLetterSpacingEm(st.srcLs);
  let srcFs = st.srcFs;
  while (srcFs > 6 && measureSourceRowWidth(ctx, source, srcFs, lsEm) > st.maxSourceSpanPx) {
    srcFs -= 1;
  }
  const cLs = ctx as CanvasRenderingContext2D & { letterSpacing?: string };
  if (typeof cLs.letterSpacing === 'string') cLs.letterSpacing = `${lsEm * srcFs}px`;
  ctx.font = `500 ${srcFs}px Inter, Arial, sans-serif`;
  const measuredTw = ctx.measureText(source).width;
  cLs.letterSpacing = '0px';
  const anc = getEliteStripSourceAnchors(source, srcFs, st.srcLs, measuredTw);

  ctx.save();
  ctx.translate(cx, st.srcCy);
  ctx.rotate(-Math.PI / 2);
  drawSourceIcon(ctx, anc.iconLeft, -8, 0.9);
  ctx.font = `500 ${srcFs}px Inter, Arial, sans-serif`;
  ctx.fillStyle = '#f4f6fb';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  if (typeof cLs.letterSpacing === 'string') cLs.letterSpacing = `${lsEm * srcFs}px`;
  ctx.fillText(source, anc.textX, 5);
  cLs.letterSpacing = '0px';
  ctx.restore();

  ctx.fillStyle = '#e02e2e';
  ctx.beginPath();
  ctx.arc(ELITE_CATEGORY_DOT_X, 786, 5, 0, Math.PI * 2);
  ctx.fill();
  ctx.font = '700 32px Inter, Arial, sans-serif';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillText(cat, ELITE_CATEGORY_TEXT_X, 793);

  const headlineY0 = ELITE_HEADLINE_Y0;
  ctx.textAlign = 'left';
  ctx.fillStyle = '#ffffff';
  titleLines.forEach((ln, i) => {
    ctx.font = '700 56px "EB Garamond", Garamond, Georgia, serif';
    ctx.fillText(ln, ELITE_CONTENT_X, headlineY0 + i * 64);
  });

  const capBase = headlineY0 + titleLines.length * 64 + 28;
  ctx.textAlign = 'left';
  capLines.forEach((ln, i) => {
    drawCaptionLineWithDegrees(ctx, ELITE_CONTENT_X, capBase + i * 46, ln, 34);
  });

  const accentY = capBase + capLines.length * 46 + 22;
  ctx.strokeStyle = '#e02e2e';
  ctx.lineWidth = 5;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(ELITE_CONTENT_X, accentY);
  ctx.lineTo(ELITE_CONTENT_X + 82, accentY);
  ctx.stroke();
}

/** 1080×1350 Elite kart — referans şablon (şerit + tipografi). */
export async function paintEliteSocialCard(
  ctx: CanvasRenderingContext2D,
  opts: EliteSocialCardPaintOpts,
): Promise<void> {
  const { cardTitle, summaryText, source, category, bgUrl, logoDataUri, locationLabel } = opts;

  ctx.fillStyle = '#05070c';
  ctx.fillRect(0, 0, 1080, 1350);

  if (bgUrl) {
    const img = new Image();
    img.decoding = 'async';
    img.referrerPolicy = 'no-referrer';
    await new Promise<void>((resolve, reject) => {
      img.onload = () => resolve();
      img.onerror = () => reject(new Error('Gorsel yuklenemedi.'));
      img.src = bgUrl;
    });
    const focus = (await detectFaceFocalPoint(img)) ?? (await detectSmartCropFocalPoint(img));
    drawCoverSmart(ctx, img, 1080, 1350, focus);
  }

  await drawEliteOverlay(ctx, { cardTitle, summaryText, source, category, logoDataUri, locationLabel });
}

/** Video frame uzerine elit katmani cizer (arka plani cagiran cizer). */
export async function paintEliteOverlay(ctx: CanvasRenderingContext2D, opts: EliteOverlayTextOpts): Promise<void> {
  await drawEliteOverlay(ctx, opts);
}
