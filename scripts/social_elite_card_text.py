"""Kart içgörü + başlık temizliği + şerit geometri (TS socialEliteCardText ile uyumlu)."""

from __future__ import annotations

import html
import re
from typing import Optional


def _condense(s: str) -> str:
    return re.sub(r"\s+", " ", (s or "").strip()).lower()


def _strip_bracket_prefix(s: str) -> str:
    return re.sub(r"^\[[^\]]+\]\s*", "", (s or "").strip(), flags=re.I).strip()


def _strip_time_from_source_inner(inner: str) -> str:
    s = (inner or "").strip()
    s = re.sub(r"\s*[-–|]\s*\d{1,2}:\d{2}(:\d{2})?\b.*$", "", s, flags=re.I).strip()
    s = re.sub(r"\s*[-–|]\s*\d{1,2}[./]\d{1,2}([./]\d{2,4})?\b.*$", "", s, flags=re.I).strip()
    s = re.sub(r"\s*\(\s*\d{1,2}[./]\d{1,2}([./]\d{2,4})?\s*\)\s*$", "", s, flags=re.I).strip()
    return s


def _strip_technical_lines_from_body(body: str) -> str:
    lines = []
    for line in (body or "").split("\n"):
        L = line.strip()
        if not L:
            continue
        if re.match(r"^Kaynak:\s*https?://", L, re.I):
            continue
        if re.match(r"^Tarih:\s*", L, re.I):
            continue
        if re.match(r"^Giri[sş]\s*Saati:", L, re.I):
            continue
        lines.append(L)
    joined = "\n".join(lines)
    joined = re.sub(r"Kaynak:\s*https?://\S+", "", joined, flags=re.I)
    return joined.strip()


def _raw_body_from_wire(raw: str) -> str:
    m = re.search(r"Haberin Asli \(Ham Govde\):\s*([\s\S]*)$", raw or "", re.I)
    body = (m.group(1) if m else raw or "").strip()
    return _strip_technical_lines_from_body(body)


def _first_two_sentences(text: str) -> str:
    compact = re.sub(r"\s+", " ", (text or "").strip())
    if not compact:
        return ""
    parts = re.split(r"(?<=[.!?])\s+", compact)
    parts = [p for p in parts if p]
    return " ".join(parts[:2]).strip()


def _enforce_two_sentence_insight(text: str) -> str:
    cleaned = clean_insight_display_text(text)
    two = _first_two_sentences(cleaned)
    return two or cleaned


def _looks_like_title_echo(body: str, title: str) -> bool:
    b = _condense(body)[:2000]
    t = _condense(title)[:2000]
    if not b or not t:
        return False
    if b == t:
        return True
    if len(b) > 40 and len(t) > 20 and t in b:
        return True
    bw = {x.lower() for x in re.findall(r"[a-zğüşıöçâîû0-9]+", b, re.I)}
    tw = set(re.findall(r"[a-zğüşıöçâîû0-9]+", t, re.I))
    if not tw:
        return False
    inter = sum(1 for w in tw if w.lower() in bw)
    return (inter / len(tw)) > 0.72


def _looks_like_wire_noise(s: str) -> bool:
    t = (s or "").strip()
    if not t:
        return True
    if re.match(r"^\[[^\]]+\]", t) and len(t) < 120:
        return True
    return False


def _strip_wire_bracket_blocks(s: str) -> str:
    t = s or ""
    t = re.sub(r"\[[^\]]*[-–—]\s*\d{1,2}:\d{2}(:\d{2})?[^\]]*\]", " ", t, flags=re.I)
    for _ in range(6):
        if not re.match(r"^\[[^\]]+\]", t.strip()):
            break
        t = re.sub(r"^\[[^\]]+\]\s*", "", t.strip(), flags=re.I).strip()
    return re.sub(r"\s+", " ", t).strip()


def clean_insight_display_text(text: str) -> str:
    t = re.sub(r"\s+", " ", (text or "").replace("\r\n", "\n")).strip()
    t = _strip_wire_bracket_blocks(t)
    t = re.sub(r"Kaynak:\s*https?://\S+", "", t, flags=re.I)
    t = re.sub(r"Giri[sş]\s*Saati:\s*[^\s.]+", "", t, flags=re.I)
    t = re.sub(r"Tarih:\s*[^\s.]+", "", t, flags=re.I)
    t = re.sub(r"https?://[^\s)]+", "", t, flags=re.I)
    t = re.sub(r"\b\d{1,2}[.:]\d{2}(:\d{2})?\b", " ", t)
    t = re.sub(r"\b\d{1,2}[./]\d{1,2}[./]\d{2,4}\b", " ", t)
    t = re.sub(r"\s{2,}", " ", t).strip()
    return _strip_wire_bracket_blocks(t)


def sanitize_card_headline(raw: str) -> str:
    t = re.sub(r"\s+", " ", (raw or "").strip()).strip()
    t = _strip_wire_bracket_blocks(t)
    for _ in range(6):
        if not re.match(r"^\[[^\]]+\]", t):
            break
        t = _strip_bracket_prefix(t)
    t = re.sub(r"\s*[-–—]\s*\d{1,2}:\d{2}(:\d{2})?\s*$", "", t, flags=re.I).strip()
    t = _strip_wire_bracket_blocks(t)
    t = re.sub(r"\s+", " ", t).strip()
    return t or "Nabız Elite"


def _body_after_skipping_wire_openers(body: str) -> str:
    compact = re.sub(r"\s+", " ", (body or "").strip()).strip()
    if not compact:
        return ""
    parts = re.split(r"(?<=[.!?])\s+", compact)
    parts = [p for p in parts if p]
    i = 0
    while i < len(parts) and (
        _looks_like_wire_noise(parts[i])
        or re.search(r"\[[^\]]*[-–—]\s*\d{1,2}:", parts[i], re.I)
        or re.match(r"^\[[^\]]+\]\s*$", parts[i].strip())
    ):
        i += 1
    return " ".join(parts[i:]).strip() or _strip_wire_bracket_blocks(compact)


_WIDE_STRIP = set("MWÜÖŞĞÇ")
_NARROW_STRIP = set("IİL1| ")


def _char_width_em_strip(ch: str) -> float:
    if ch == " ":
        return 0.32
    u = ch.upper()
    if ch in ("İ", "I", "ı") or u == "I":
        return 0.3
    if ch in _NARROW_STRIP or u in _NARROW_STRIP:
        return 0.3
    if u in _WIDE_STRIP:
        return 0.72
    return 0.58


def parse_letter_spacing_em(ls: str) -> float:
    m = re.match(r"^([\d.]+)\s*em$", (ls or "").strip(), re.I)
    return float(m.group(1)) if m else 0.04


def estimate_strip_text_width(text: str, font_size_px: float, letter_spacing_em: float) -> float:
    t = re.sub(r"\s+", " ", text or "").strip()
    if not t:
        return 0.0
    w = sum(_char_width_em_strip(c) * font_size_px for c in t)
    w += max(0, len(t) - 1) * letter_spacing_em * font_size_px
    return w


def _src_letter_spacing_em(n: int) -> float:
    if n > 52:
        return 0.012
    if n > 40:
        return 0.02
    if n > 28:
        return 0.032
    if n > 18:
        return 0.045
    return 0.058


def fit_strip_source_typography(source_full: str, max_span_px: float) -> tuple[int, str]:
    s = re.sub(r"\s+", " ", (source_full or "").strip()) or "NABIZ"
    n = len(s)
    icon_pad = 36.0
    budget = max(72.0, max_span_px - icon_pad)
    for fs in range(22, 5, -1):
        ls = _src_letter_spacing_em(n)
        if estimate_strip_text_width(s, float(fs), ls) <= budget:
            return fs, f"{ls}em"
    ls = _src_letter_spacing_em(n)
    return 6, f"{ls}em"


def strip_source_anchors(
    source: str, src_fs: int, src_ls: str, text_width_px: Optional[float] = None
) -> tuple[float, float]:
    ls_em = parse_letter_spacing_em(src_ls)
    t = re.sub(r"\s+", " ", source or "").strip()
    tw = text_width_px if text_width_px is not None else estimate_strip_text_width(t, float(src_fs), ls_em)
    icon_w = 18 * 0.9
    gap = 7.0
    total = icon_w + gap + tw
    start = -total / 2.0
    return start, start + icon_w + gap


def strip_source_font_px(label_length: int) -> int:
    s = "X" * max(1, int(label_length or 0))
    return fit_strip_source_typography(s, 520.0)[0]


def build_insight_caption(
    *,
    raw_input: Optional[str] = None,
    editorial_content: Optional[str] = None,
    editorial_body: Optional[str] = None,
    editorial_title: Optional[str] = None,
) -> str:
    raw = str(raw_input or "")
    raw_body = _body_after_skipping_wire_openers(_raw_body_from_wire(raw))
    title = sanitize_card_headline(str(editorial_title or "").strip())
    elite = str(editorial_content or editorial_body or "").strip()
    elite = _strip_bracket_prefix(elite)
    elite = re.sub(r"\s+", " ", _strip_technical_lines_from_body(elite.replace("\r\n", "\n"))).strip()
    elite = _body_after_skipping_wire_openers(elite)

    if len(elite) >= 36 and not _looks_like_wire_noise(elite) and not _looks_like_title_echo(elite, title):
        two = _first_two_sentences(elite)
        if len(two) >= 28 and not _looks_like_title_echo(two, title):
            return _enforce_two_sentence_insight(two)

    insight = _first_two_sentences(raw_body)
    if _looks_like_title_echo(insight, title) or _looks_like_wire_noise(insight):
        parts = re.split(r"(?<=[.!?])\s+", re.sub(r"\s+", " ", raw_body).strip())
        parts = [p for p in parts if p]
        insight = " ".join(parts[2:4]).strip()
    if not insight or len(insight) < 24:
        insight = re.sub(r"\s+", " ", raw_body).strip()[:220].strip()
    if not insight:
        return "Nabız Elite haber özeti hazırlanıyor."
    return _enforce_two_sentence_insight(insight)


def full_source_label_for_strip(
    raw: Optional[str] = None,
    source_label: Optional[str] = None,
    source_url: Optional[str] = None,
) -> str:
    m = re.match(r"^\[([^\]]+)\]", str(raw or ""), re.M)
    from_bracket = _strip_time_from_source_inner(m.group(1) if m else "")
    from_col = _strip_time_from_source_inner(str(source_label or "").strip())
    host = ""
    u = (source_url or "").strip()
    if u:
        u = re.sub(r"^https?://", "", u, flags=re.I).split("/")[0]
        host = re.sub(r"^www\.", "", u).strip()
    pick = (from_col or from_bracket or host or "NABIZ").strip()
    pick = re.sub(r"\s+", " ", pick).strip()
    return pick.upper()


def short_source_for_strip(
    raw: Optional[str] = None,
    source_label: Optional[str] = None,
    source_url: Optional[str] = None,
) -> str:
    return full_source_label_for_strip(raw, source_label, source_url)


def strip_layout_for_svg(source_full: str) -> tuple[int, str, int, str, int, int, int, int, int, int, int]:
    s = re.sub(r"\s+", " ", (source_full or "").strip()) or "NABIZ"
    tur_fs = 26
    tur_ls = "0.22em"
    tur_ls_em = parse_letter_spacing_em(tur_ls)
    nbz_strip_fs = 21
    sep1 = 198
    sep2 = 322
    sep3 = 708
    nbz_cy = 268
    tur_cy = 520
    zone_bot = 1306
    zone_top = sep3 + 22
    src_cy = (zone_top + zone_bot) // 2
    icon_gutter = 38.0
    max_source_span = 2 * min(src_cy - zone_top - 8, zone_bot - src_cy - 12) - icon_gutter
    max_source_span = max(96, min(560, max_source_span))
    src_fs, src_ls = fit_strip_source_typography(s, float(max_source_span))
    tur_row_span = estimate_strip_text_width("TÜRKİYE", float(tur_fs), tur_ls_em) * 0.98 + 56.0

    def _ls_em() -> float:
        return parse_letter_spacing_em(src_ls)

    half_src = estimate_strip_text_width(s, float(src_fs), _ls_em()) / 2.0
    while tur_cy + tur_row_span / 2 + 18 > src_cy - half_src and src_fs > 6:
        src_fs -= 1
        src_ls = f"{_src_letter_spacing_em(len(s))}em"
        half_src = estimate_strip_text_width(s, float(src_fs), _ls_em()) / 2.0
    while src_cy - half_src < sep3 + 24 and src_fs > 6:
        src_fs -= 1
        src_ls = f"{_src_letter_spacing_em(len(s))}em"
        half_src = estimate_strip_text_width(s, float(src_fs), _ls_em()) / 2.0
    return src_fs, src_ls, tur_fs, tur_ls, tur_cy, src_cy, nbz_cy, nbz_strip_fs, sep1, sep2, sep3


def wrap_card_title_lines(text: str, width: int = 36, max_lines: int = 4) -> list[str]:
    words = re.sub(r"\s+", " ", (text or "").strip()).split()
    lines: list[str] = []
    line = ""
    for w in words:
        cand = (line + " " + w).strip()
        if len(cand) > width and line:
            lines.append(line)
            line = w
        else:
            line = cand
        if len(lines) >= max_lines:
            break
    if line and len(lines) < max_lines:
        lines.append(line)
    if len(lines) == max_lines and words:
        if len(" ".join(words)) > sum(len(x) for x in lines):
            lines[-1] = lines[-1][: max(6, width - 1)] + "…"
    if not lines:
        lines = ["Nabız Elite"]
    return [html.escape(x) for x in lines]


def wrap_caption_lines(text: str, width: int = 58, max_lines: int = 4) -> list[str]:
    words = re.sub(r"\s+", " ", (text or "").strip()).split()
    lines: list[str] = []
    line = ""
    for w in words:
        cand = (line + " " + w).strip()
        if len(cand) > width and line:
            lines.append(line)
            line = w
        else:
            line = cand
        if len(lines) >= max_lines:
            break
    if line and len(lines) < max_lines:
        lines.append(line)
    if not lines:
        lines = ["Nabız Elite özeti hazırlanıyor."]
    if len(lines) == max_lines and words:
        if len(" ".join(words)) > sum(len(x) for x in lines):
            lines[-1] = lines[-1][: max(8, width - 1)] + "…"
    return lines


def degree_tspans_html(line: str) -> str:
    pat = re.compile(
        r"(\d{1,3}\s+ila\s+\d{1,3}\s+derece|\d{1,3}\s*[-–]\s*\d{1,3}\s+derece)",
        re.I,
    )
    out: list[str] = []
    last = 0
    for m in pat.finditer(line):
        out.append(html.escape(line[last : m.start()]))
        out.append(
            f'<tspan fill="#e02e2e" font-weight="600">{html.escape(m.group(1))}</tspan>'
        )
        last = m.end()
    out.append(html.escape(line[last:]))
    return "".join(out) if out else html.escape(line)
