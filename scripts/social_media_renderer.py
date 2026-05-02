from __future__ import annotations

import base64
import html
import os
import re
from datetime import datetime, timezone
from pathlib import Path
from typing import Optional
from urllib.parse import quote

from social_elite_card_text import (
    degree_tspans_html,
    strip_layout_for_svg,
    strip_source_anchors,
    wrap_card_title_lines,
    wrap_caption_lines,
)


def _safe_slug(text: str, fallback: str = "nabiz-elite") -> str:
    t = re.sub(r"[^a-z0-9]+", "-", (text or "").strip().lower())
    t = re.sub(r"-{2,}", "-", t).strip("-")
    return t or fallback


def _logo_data_uri(logo_path: Path) -> str:
    raw = logo_path.read_bytes()
    mime = "image/png"
    if logo_path.suffix.lower() in {".jpg", ".jpeg"}:
        mime = "image/jpeg"
    return f"data:{mime};base64,{base64.b64encode(raw).decode('ascii')}"


def render_social_svg(
    *,
    title: str,
    summary: str,
    background_image_url: Optional[str],
    logo_path: Optional[Path],
    category: str = "GUNDEM",
    source_label: str = "NABIZ",
    out_dir: Path,
) -> tuple[str, Path]:
    out_dir.mkdir(parents=True, exist_ok=True)
    ts = datetime.now(tz=timezone.utc).strftime("%Y%m%dT%H%M%S%f")
    file_name = f"social-{ts}-{_safe_slug(title, 'elite')}.svg"
    out_path = out_dir / file_name

    logo_uri = _logo_data_uri(logo_path) if logo_path and logo_path.exists() else None
    bg = html.escape((background_image_url or "").strip())
    title_raw = re.sub(r"\s+", " ", (title or "").strip())
    title_trimmed = (title_raw[:139] + "…") if len(title_raw) > 140 else title_raw
    title_lines = wrap_card_title_lines(title_trimmed, 36, 4)
    cap_lines = wrap_caption_lines(summary or "")
    category_safe = html.escape((category or "GUNDEM").strip().upper())
    src_disp = re.sub(r"\s+", " ", (source_label or "NABIZ").strip()).upper()
    source_safe = html.escape(src_disp)
    (
        st_src_fs,
        st_src_ls,
        st_tur_fs,
        st_tur_ls,
        st_tur_cy,
        st_src_cy,
        st_nbz_cy,
        st_nbz_strip_fs,
        st_sep1,
        st_sep2,
        st_sep3,
    ) = strip_layout_for_svg(src_disp)
    pin_path = "M8,0 C3.6,0 0.5,3.1 0.5,6.8c0,3.9 5.2,11.6 7.5,15.2 2.3-3.6 7.5-11.3 7.5-15.2C15.5,3.1 12.4,0 8,0z"
    src_ico = "M2 2.5h16v12H2V2.5zm2 3.5h12m-12 3h8m-6-5.5h3.5v2.5H6z"
    logo_href = "/branding/image_f27d1e.png"
    ix_f, tx_f = strip_source_anchors(src_disp, st_src_fs, st_src_ls)
    ix = f"{ix_f:.2f}"
    tx = f"{tx_f:.2f}"
    headline_y0 = 828
    strip_center = 86
    title_els = "".join(
        [
            f"<text x='230' y='{headline_y0 + i * 64}' fill='#ffffff' font-size='56' font-family='EB Garamond, Garamond, serif' font-weight='600'>{ln}</text>"
            for i, ln in enumerate(title_lines)
        ]
    )
    cap_base = headline_y0 + len(title_lines) * 64 + 28
    cap_els = "".join(
        [
            f"<text x='230' y='{cap_base + i * 46}' fill='#eceef2' font-size='34' font-family='EB Garamond, Garamond, serif' font-weight='500'>{degree_tspans_html(ln)}</text>"
            for i, ln in enumerate(cap_lines)
        ]
    )
    accent_y = cap_base + len(cap_lines) * 46 + 22

    svg = f"""<svg xmlns="http://www.w3.org/2000/svg" width="1080" height="1350" viewBox="0 0 1080 1350">
  <defs>
    <clipPath id="rMask">
      <rect x="12" y="12" width="1056" height="1326" rx="52"/>
    </clipPath>
    <linearGradient id="fade" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0%" stop-color="#000" stop-opacity="0.06"/>
      <stop offset="45%" stop-color="#000" stop-opacity="0.38"/>
      <stop offset="100%" stop-color="#000" stop-opacity="0.96"/>
    </linearGradient>
    <linearGradient id="leftStrip" x1="0" y1="0" x2="172" y2="0" gradientUnits="userSpaceOnUse">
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
    {"<image href='" + bg + "' x='0' y='0' width='1080' height='1350' preserveAspectRatio='xMidYMid slice'/>" if bg else "<rect width='1080' height='1350' fill='#121822'/>"}
    <rect width="1080" height="1350" fill="url(#fade)"/>
    <path d="M36,0H172V1350H36A36 36 0 0 1 0 1314V36A36 36 0 0 1 36,0Z" fill="url(#leftStrip)"/>
  </g>
  <rect x="12" y="12" width="1056" height="1326" rx="52" fill="none" stroke="url(#frame)" stroke-width="2"/>
  <path d="M36,0H172V1350H36A36 36 0 0 1 0 1314V36A36 36 0 0 1 36,0Z" fill="none" stroke="rgba(255,255,255,0.48)" stroke-width="1"/>
  <line x1="32" y1="{st_sep1}" x2="140" y2="{st_sep1}" stroke="rgba(255,255,255,0.38)" stroke-width="1"/>
  <line x1="32" y1="{st_sep2}" x2="140" y2="{st_sep2}" stroke="rgba(255,255,255,0.38)" stroke-width="1"/>
  <line x1="32" y1="{st_sep3}" x2="140" y2="{st_sep3}" stroke="rgba(255,255,255,0.38)" stroke-width="1"/>
  <circle cx="{strip_center}" cy="126" r="58" fill="#07111f" stroke="rgba(255,255,255,0.82)" stroke-width="2"/>
  <image href="{logo_href}" x="41" y="80" width="90" height="90" preserveAspectRatio="xMidYMid meet"/>
  <g transform="translate({strip_center},{st_tur_cy}) rotate(-90)">
    <path transform="translate(-54,-11) scale(0.95)" d="{pin_path}" fill="#f4f6fb"/>
    <text x="-34" y="6" fill="#ffffff" font-size="{st_tur_fs}" font-family="Inter, Arial, sans-serif" font-weight="600" letter-spacing="{st_tur_ls}">TÜRKİYE</text>
  </g>
  <g transform="translate({strip_center},{st_src_cy}) rotate(-90)">
    <path transform="translate({ix},-8) scale(0.9)" d="{src_ico}" fill="none" stroke="#d8dde8" stroke-width="1.35" stroke-linecap="round"/>
    <text x="{tx}" y="5" fill="#f4f6fb" font-size="{st_src_fs}" letter-spacing="{st_src_ls}" font-family="Inter, Arial, sans-serif" font-weight="500">{source_safe}</text>
  </g>
  <circle cx="238" cy="786" r="5" fill="#e02e2e"/>
  <text x="256" y="793" fill="#e02e2e" font-size="32" font-family="Inter, Arial, sans-serif" font-weight="700" letter-spacing="0.12em">{category_safe}</text>
  {title_els}
  {cap_els}
  <line x1="230" y1="{accent_y}" x2="312" y2="{accent_y}" stroke="#e02e2e" stroke-width="5" stroke-linecap="round"/>
</svg>
"""
    out_path.write_text(svg, encoding="utf-8")
    return file_name, out_path


def render_social_asset_for_web(
    *,
    title: str,
    summary: str,
    background_image_url: Optional[str],
    category: str = "GUNDEM",
    source_label: str = "NABIZ",
    logo_default_relative: str = "assets/branding/image_f27d1e.jpg",
) -> Optional[str]:
    repo_root = Path(__file__).resolve().parent.parent
    logo_path = repo_root / logo_default_relative
    if not logo_path.exists():
        alt = repo_root / "assets" / "branding" / "image_f27d1e.png"
        logo_path = alt if alt.exists() else logo_path
    if not logo_path.exists():
        logo_path = None
    out_dir = repo_root / "arena-dashboard" / "public" / "generated-social"
    file_name, _ = render_social_svg(
        title=title,
        summary=summary,
        background_image_url=background_image_url,
        logo_path=logo_path,
        category=category,
        source_label=source_label,
        out_dir=out_dir,
    )
    prefix = os.getenv("SOCIAL_MEDIA_PUBLIC_PREFIX", "/generated-social").strip() or "/generated-social"
    return f"{prefix.rstrip('/')}/{quote(file_name)}"
