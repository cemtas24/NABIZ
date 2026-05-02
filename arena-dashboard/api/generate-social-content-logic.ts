import { createClient } from '@supabase/supabase-js';
import { promises as fs } from 'node:fs';
import path from 'node:path';
import { assertPanelAdminJwt } from './delete-question-logic';
import {
  ELITE_BADGE_CY,
  ELITE_BADGE_R,
  ELITE_CATEGORY_DOT_X,
  ELITE_CATEGORY_TEXT_X,
  ELITE_CONTENT_X,
  ELITE_HEADLINE_Y0,
  ELITE_STRIP_CENTER_X,
  ELITE_STRIP_RADIUS,
  ELITE_STRIP_WIDTH,
  buildInsightCaption,
  fullSourceLabelForStrip,
  getEliteStripLayout,
  getEliteStripSourceAnchors,
  sanitizeCardHeadline,
  wrapCaptionLines,
  wrapCardTitleLines,
} from '../src/lib/socialEliteCardText';

export type GenerateSocialEnv = {
  supabaseUrl: string;
  serviceKey: string;
  cronSecret?: string;
};

export type GenerateSocialResult =
  | { ok: true; generated: number }
  | { ok: false; status: number; error: string };

function isCronAuthorized(authHeader: string, cronSecret?: string): boolean {
  const bearer = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';
  return Boolean(cronSecret?.trim() && bearer && bearer === cronSecret.trim());
}

function esc(v: string): string {
  return v
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;');
}

function wrap(text: string, width = 58, maxLines = 4): string[] {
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
  return lines.map((x) => esc(x));
}

/** Özet satırında derece aralıklarını referanstaki gibi kırmızı vurgula. */
function degreeTspans(raw: string): string {
  const re = /(\d{1,3}\s+ila\s+\d{1,3}\s+derece|\d{1,3}\s*[-–]\s*\d{1,3}\s+derece)/gi;
  let out = '';
  let last = 0;
  const s = raw;
  let m: RegExpExecArray | null;
  while ((m = re.exec(s)) !== null) {
    out += esc(s.slice(last, m.index));
    out += `<tspan fill="#e02e2e" font-weight="600">${esc(m[1])}</tspan>`;
    last = m.index + m[1].length;
  }
  out += esc(s.slice(last));
  return out || esc(s);
}

function extractFallbackTitle(raw?: string | null): string {
  const txt = String(raw ?? '');
  const title = (txt.match(/^\[[^\]]+\]\s*(.+)$/m)?.[1] ?? '').trim();
  return title || 'Nabız Elite';
}

function normalizeCategory(raw?: string | null, category?: string | null): string {
  const known = (category ?? '').trim();
  if (known) return known.toUpperCase();
  const txt = String(raw ?? '').toLowerCase();
  if (txt.includes('ekonomi')) return 'EKONOMI';
  if (txt.includes('spor')) return 'SPOR';
  if (txt.includes('dunya')) return 'DUNYA';
  if (txt.includes('teknoloji')) return 'TEKNOLOJI';
  if (txt.includes('siyaset')) return 'SIYASET';
  return 'GUNDEM';
}

function svgTemplate(params: {
  title: string;
  caption: string;
  bgUrl?: string;
  category: string;
  source: string;
}): string {
  const titleRaw = (params.title || 'Nabız Elite').replace(/\s+/g, ' ').trim();
  const titleTrimmed = titleRaw.length > 140 ? `${titleRaw.slice(0, 139)}…` : titleRaw;
  const titleLines = wrapCardTitleLines(titleTrimmed, 36, 4).map((ln) => esc(ln));
  const capLines = wrapCaptionLines(params.caption || '');
  const bg = params.bgUrl ? esc(params.bgUrl) : '';
  const category = esc((params.category || 'GUNDEM').toUpperCase());
  const sourceRaw = (params.source || 'NABIZ').replace(/\s+/g, ' ').trim();
  const source = esc(sourceRaw);
  const st = getEliteStripLayout(sourceRaw);
  const stripAnch = getEliteStripSourceAnchors(sourceRaw, st.srcFs, st.srcLs);
  const ix = stripAnch.iconLeft.toFixed(2);
  const tx = stripAnch.textX.toFixed(2);
  const headlineY0 = ELITE_HEADLINE_Y0;
  const stripCenter = ELITE_STRIP_CENTER_X;
  const titleEls = titleLines
    .map(
      (ln, i) =>
        `<text x="${ELITE_CONTENT_X}" y="${headlineY0 + i * 64}" fill="#ffffff" font-size="56" font-family="Inter, Arial, sans-serif" font-weight="700">${ln}</text>`,
    )
    .join('');
  const capBase = headlineY0 + titleLines.length * 64 + 28;
  const capEls = capLines
    .map(
      (ln, i) =>
        `<text x="${ELITE_CONTENT_X}" y="${capBase + i * 46}" fill="#eceef2" font-size="34" font-family="EB Garamond, Garamond, serif" font-weight="500">${degreeTspans(ln)}</text>`,
    )
    .join('');
  const accentY = capBase + capLines.length * 46 + 22;
  const pinPath =
    'M8,0 C3.6,0 0.5,3.1 0.5,6.8c0,3.9 5.2,11.6 7.5,15.2 2.3-3.6 7.5-11.3 7.5-15.2C15.5,3.1 12.4,0 8,0z';
  const srcIco = 'M2 2.5h16v12H2V2.5zm2 3.5h12m-12 3h8m-6-5.5h3.5v2.5H6z';
  const logoHref = '/branding/image_f27d1e.png';
  return `<svg xmlns="http://www.w3.org/2000/svg" width="1080" height="1350" viewBox="0 0 1080 1350">
  <defs>
    <clipPath id="rMask">
      <rect x="12" y="12" width="1056" height="1326" rx="52"/>
    </clipPath>
    <linearGradient id="fade" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0%" stop-color="#000" stop-opacity="0.06"/>
      <stop offset="45%" stop-color="#000" stop-opacity="0.38"/>
      <stop offset="100%" stop-color="#000" stop-opacity="0.96"/>
    </linearGradient>
    <linearGradient id="leftStrip" x1="0" y1="0" x2="${ELITE_STRIP_WIDTH}" y2="0" gradientUnits="userSpaceOnUse">
      <stop offset="0%" stop-color="#080b12" stop-opacity="0.92"/>
      <stop offset="55%" stop-color="#0e121a" stop-opacity="0.78"/>
      <stop offset="100%" stop-color="#161c26" stop-opacity="0.62"/>
    </linearGradient>
    <linearGradient id="frame" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0%" stop-color="#a8a8aa" stop-opacity="0.9"/>
      <stop offset="100%" stop-color="#3f4757" stop-opacity="0.65"/>
    </linearGradient>
  </defs>
  <rect width="1080" height="1350" fill="#05070c"/>
  <g clip-path="url(#rMask)">
    ${bg ? `<image href="${bg}" x="0" y="0" width="1080" height="1350" preserveAspectRatio="xMidYMid slice"/>` : '<rect width="1080" height="1350" fill="#121822"/>'}
    <rect width="1080" height="1350" fill="url(#fade)"/>
    <path d="M${ELITE_STRIP_RADIUS},0H${ELITE_STRIP_WIDTH}V1350H${ELITE_STRIP_RADIUS}A${ELITE_STRIP_RADIUS} ${ELITE_STRIP_RADIUS} 0 0 1 0 1314V36A${ELITE_STRIP_RADIUS} ${ELITE_STRIP_RADIUS} 0 0 1 ${ELITE_STRIP_RADIUS},0Z" fill="url(#leftStrip)"/>
  </g>
  <rect x="12" y="12" width="1056" height="1326" rx="52" fill="none" stroke="url(#frame)" stroke-width="2"/>
  <path d="M${ELITE_STRIP_RADIUS},0H${ELITE_STRIP_WIDTH}V1350H${ELITE_STRIP_RADIUS}A${ELITE_STRIP_RADIUS} ${ELITE_STRIP_RADIUS} 0 0 1 0 1314V36A${ELITE_STRIP_RADIUS} ${ELITE_STRIP_RADIUS} 0 0 1 ${ELITE_STRIP_RADIUS},0Z" fill="none" stroke="rgba(255,255,255,0.48)" stroke-width="1"/>
  <line x1="32" y1="${st.sep1}" x2="140" y2="${st.sep1}" stroke="rgba(255,255,255,0.38)" stroke-width="1"/>
  <line x1="32" y1="${st.sep2}" x2="140" y2="${st.sep2}" stroke="rgba(255,255,255,0.38)" stroke-width="1"/>
  <line x1="32" y1="${st.sep3}" x2="140" y2="${st.sep3}" stroke="rgba(255,255,255,0.38)" stroke-width="1"/>
  <circle cx="${stripCenter}" cy="270" r="6" fill="#e02e2e"/>
  <circle cx="${stripCenter}" cy="${ELITE_BADGE_CY}" r="${ELITE_BADGE_R}" fill="#07111f" stroke="rgba(255,255,255,0.82)" stroke-width="2"/>
  <image href="${logoHref}" x="${stripCenter - 45}" y="${ELITE_BADGE_CY - 46}" width="90" height="90" preserveAspectRatio="xMidYMid meet"/>
  <g transform="translate(${stripCenter},${st.turCy}) rotate(-90)">
    <path transform="translate(-54,-11) scale(0.95)" d="${pinPath}" fill="#f4f6fb"/>
    <text x="-34" y="6" fill="#ffffff" font-size="${st.turFs}" font-family="Inter, Arial, sans-serif" font-weight="600" letter-spacing="${st.turLs}">TÜRKİYE</text>
  </g>
  <g transform="translate(${stripCenter},${st.srcCy}) rotate(-90)">
    <path transform="translate(${ix},-8) scale(0.9)" d="${srcIco}" fill="none" stroke="#d8dde8" stroke-width="1.35" stroke-linecap="round"/>
    <text x="${tx}" y="5" fill="#f4f6fb" font-size="${st.srcFs}" letter-spacing="${st.srcLs}" font-family="Inter, Arial, sans-serif" font-weight="500">${source}</text>
  </g>
  <circle cx="${ELITE_CATEGORY_DOT_X}" cy="786" r="5" fill="#e02e2e"/>
  <text x="${ELITE_CATEGORY_TEXT_X}" y="793" fill="#e02e2e" font-size="32" font-family="Inter, Arial, sans-serif" font-weight="700" letter-spacing="0.12em">${category}</text>
  ${titleEls}
  ${capEls}
  <line x1="${ELITE_CONTENT_X}" y1="${accentY}" x2="${ELITE_CONTENT_X + 82}" y2="${accentY}" stroke="#e02e2e" stroke-width="5" stroke-linecap="round"/>
  <g>
    <rect x="0" y="0" width="1080" height="1350" fill="none"/>
  </g>
</svg>`;
}

export async function generateSocialContents(
  authHeader: string,
  jwt: string,
  env: GenerateSocialEnv,
  limit = 48,
): Promise<GenerateSocialResult> {
  if (!env.supabaseUrl?.trim() || !env.serviceKey?.trim()) {
    return { ok: false, status: 500, error: 'Supabase service env eksik.' };
  }
  const admin = createClient(env.supabaseUrl.trim(), env.serviceKey.trim(), {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
  });

  if (!isCronAuthorized(authHeader, env.cronSecret)) {
    const gate = await assertPanelAdminJwt(admin, jwt);
    if (!gate.ok) return { ok: false, status: gate.status, error: gate.error };
  }

  let drafts: Record<string, unknown>[] | null = null;
  const rich = await admin
    .from('news_drafts')
    .select('id, editorial_title, editorial_content, editorial_body, raw_input, raw_image_url, image_url, raw_video_url, video_url, source_url, source_label, category, published_news_id, social_media_url, published_at, created_at')
    .order('published_at', { ascending: false, nullsFirst: false })
    .order('created_at', { ascending: false })
    .order('id', { ascending: false })
    .limit(Math.max(1, Math.min(limit, 200)));
  if (!rich.error) {
    drafts = (rich.data ?? []) as Record<string, unknown>[];
  } else {
    const text = String(rich.error.message ?? '').toLowerCase();
    const missingPublishedAt =
      text.includes('published_at') || text.includes('schema cache') || text.includes('column');
    if (!missingPublishedAt) return { ok: false, status: 500, error: rich.error.message };
    // Legacy DB fallback: still generate social cards ordered by created_at.
    const fallback = await admin
      .from('news_drafts')
      .select('id, editorial_title, editorial_content, editorial_body, raw_input, image_url, raw_video_url, video_url, source_url, source_label, category, published_news_id, created_at')
      .order('created_at', { ascending: false })
      .order('id', { ascending: false })
      .limit(Math.max(1, Math.min(limit, 200)));
    if (fallback.error) return { ok: false, status: 500, error: fallback.error.message };
    drafts = (fallback.data ?? []) as Record<string, unknown>[];
  }

  const outDir = path.resolve(process.cwd(), 'public', 'generated-social');
  await fs.mkdir(outDir, { recursive: true });
  let generated = 0;

  for (const d of drafts ?? []) {
    const draft = d as {
      id: string;
      editorial_title?: string | null;
      editorial_content?: string | null;
      editorial_body?: string | null;
      raw_input?: string | null;
      raw_image_url?: string | null;
      image_url?: string | null;
      raw_video_url?: string | null;
      video_url?: string | null;
      source_url?: string | null;
      source_label?: string | null;
      category?: string | null;
      published_news_id?: string | null;
      social_media_url?: string | null;
    };
    const title = sanitizeCardHeadline((draft.editorial_title ?? '').trim() || extractFallbackTitle(draft.raw_input));
    const insight = buildInsightCaption({
      raw_input: draft.raw_input,
      editorial_content: draft.editorial_content,
      editorial_body: draft.editorial_body,
      editorial_title: draft.editorial_title,
    });
    const summary = insight.length >= 12 ? insight : 'Nabız Elite haber özeti hazırlanıyor.';
    const caption = `${title}\n\n${summary}`.trim();

    const safeId = String(draft.id).replace(/[^a-zA-Z0-9-_]/g, '') || 'draft';
    const fileName = `elite-draft-${safeId}.svg`;
    const webUrl = `/generated-social/${encodeURIComponent(fileName)}`;
    const svg = svgTemplate({
      title,
      caption: summary,
      category: normalizeCategory(draft.raw_input, draft.category),
      source: fullSourceLabelForStrip(draft.raw_input, draft.source_label, draft.source_url),
      bgUrl: (draft.raw_image_url ?? draft.image_url ?? '').trim() || undefined,
    });
    await fs.writeFile(path.resolve(outDir, fileName), svg, 'utf-8');

    const newsId = (draft.published_news_id ?? '').trim() || null;
    const videoUrl = (draft.video_url ?? draft.raw_video_url ?? '').trim() || null;
    const { data: dupe } = await admin
      .from('social_media_contents')
      .select('id')
      .eq('image_url', webUrl)
      .order('created_at', { ascending: false })
      .limit(1)
      .maybeSingle();
    if (dupe?.id) {
      await admin
        .from('social_media_contents')
        .update({ news_id: newsId, caption, image_url: webUrl, video_url: videoUrl })
        .eq('id', dupe.id);
      await admin.from('news_drafts').update({ social_media_url: webUrl }).eq('id', draft.id);
      continue;
    }

    const { error: insErr } = await admin.from('social_media_contents').insert({
      news_id: newsId,
      image_url: webUrl,
      video_url: videoUrl,
      caption,
      created_at: new Date().toISOString(),
    });
    if (!insErr) {
      generated += 1;
      await admin
        .from('news_drafts')
        .update({ social_media_url: webUrl })
        .eq('id', draft.id);
    }
  }

  return { ok: true, generated };
}
