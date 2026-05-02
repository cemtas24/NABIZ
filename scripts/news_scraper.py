"""
Arena Dashboard News Scraper
----------------------------
Fetches latest headlines from configured RSS feeds and inserts them into
Supabase `news_drafts` (varsayılan: AI elit özet sonrası `ready`, aksi `awaiting_edit`).

Usage:
  python scripts/news_scraper.py --dry-run
  python scripts/news_scraper.py --limit 20

Required env vars:
  SUPABASE_URL
  SUPABASE_SERVICE_ROLE_KEY
  SCRAPER_CREATED_BY_USER_ID   (public.users.id, admin user)

Optional env vars:
  NEWS_SOURCES_JSON            (JSON list of {"name","url","category"})
  MAX_ITEMS_PER_SOURCE         (default 12)
  SCRAPER_RECENT_HOURS         (default 48) Çalışma anına göre göreceli pencere: kaynak pubDate şu andan en fazla
                               bu kadar saat geride olmalı (örn. 24 = son 1 gün). Tarih sabitlenmez; datetime.now() ile ölçülür.
  MAX_ITEM_AGE_HOURS           (geriye uyum) Ayarlıysa SCRAPER_RECENT_HOURS yerine kullanılır.
  SCRAPER_ALLOW_UNDATED_ITEMS  (default 1) pubDate yoksa yine de çek; published_at=çalışma anı (UTC) atanır.
  SCRAPER_AUTO_AI              (default 1) Her taslak için çekim anında 2 cümlelik elit OpenAI özeti;
                               başarısızsa status=awaiting_edit, ham metin yalnızca raw_content.
  SCRAPER_SKIP_ELITE_OPENAI    (SCRAPER_AUTO_AI=0 iken) Eski Türkçe tam metin pipeline.
  PANEL_API_GENERATE_SOCIAL_URL (opsiyonel) Vercel/panel tabanlı `/api/generate-social-content` tam URL;
                               birlikte CRON_SECRET ile scraper bitince motoru uzaktan tetikler.
  Bulutta zamanlama: Vercel Node sunucusunda Python yok; üretim için .github/workflows/news-scraper-cron.yml (GitHub Actions) kullanın.
  SCRAPER_DRAFT_RETENTION_HOURS  (default 48) Her tur başında: yayınlanmamış ve published_at bu süreden
                               eski taslaklar REST ile silinir (news_drafts).
  SCRAPER_AUTO_PUBLISH         (default 0) 1 ise Night Watchman: gece penceresinde yüksek güven veya
                               flaş başlıkta otomatik publish_news_from_draft_atomic (yalnız yeni URL).
  SCRAPER_NIGHT_WINDOW         (default 22-07) Europe/Istanbul saat bandı (baş-bitiş saati).
  SCRAPER_AUTO_PUBLISH_IGNORE_WINDOW  1 ise gece penceresi kontrolünü atla (test).
  SCRAPER_AUTO_PUBLISH_MIN_CONF       (default 0.72) Tam/hafif AI güven eşiği.
  SCRAPER_AUTO_PUBLISH_FLASH_MIN_CONF (default 0.38) Flaş haber için düşük güven eşiği.
  SCRAPER_DISABLE_DRAFT_TELEMETRY     1 ise scraper_confidence / auto_publish_eligible merge alanlarını gönderme
                               (043 migration öncesi DB uyumu).

Yayın: Varsayılan olarak kayıtlar `news_drafts` tablosuna gider. «Night Watchman» (SCRAPER_AUTO_PUBLISH=1)
ve gece penceresi + güven/flaş kriterleri sağlanırsa aynı turda `publish_news_from_draft_atomic` çağrılır
(yalnızca bu turda ilk kez görülen kaynak URL'leri).

SCRAPER_NIGHT_WINDOW (varsayılan 22-07) Europe/Istanbul saati. SCRAPER_AUTO_PUBLISH_IGNORE_WINDOW=1 ile
pencereyi atla (test / agresif mod).

043 migration: news_drafts.scraper_confidence + auto_publish_eligible merge alanları.
"""

from __future__ import annotations

import argparse
import json
import os
import re
import sys
import time
import unicodedata
import xml.etree.ElementTree as ET
from dataclasses import dataclass
from datetime import datetime, timedelta, timezone
from pathlib import Path
from typing import Iterable, List, Optional
from urllib.parse import quote, urlparse

import requests
from bs4 import BeautifulSoup
from social_elite_card_text import build_insight_caption, sanitize_card_headline, short_source_for_strip
from social_media_renderer import render_social_asset_for_web

RED = "\033[91m"
RESET = "\033[0m"


def trigger_panel_social_engine_if_configured() -> None:
    """Panel/Vercel üzerindeki generate-social motorunu CRON ile ateşler; panel açık olmasa da bankayı doldurur."""
    url = (os.getenv("PANEL_API_GENERATE_SOCIAL_URL") or os.getenv("GENERATE_SOCIAL_POST_URL") or "").strip()
    secret = os.getenv("CRON_SECRET", "").strip()
    if not url or not secret:
        return
    try:
        r = requests.post(
            url,
            headers={"Authorization": f"Bearer {secret}", "Content-Type": "application/json"},
            json={"limit": 200},
            timeout=180,
        )
        if r.status_code >= 400:
            print(f"[warn] panel social sync HTTP {r.status_code}: {r.text[:240]}")
    except Exception as exc:
        print(f"[warn] panel social sync: {exc}")


# Nabiz Elite unified source kitchen (public RSS/API endpoints only).
DEFAULT_SOURCES = [
    {"name": "Sözcü", "url": "https://www.sozcu.com.tr/feeds-rss-category-gundem", "category": "gundem"},
    {"name": "Halk TV", "url": "https://www.halktv.com.tr/service/rss.php", "category": "gundem"},
    {"name": "Now TV", "url": "https://www.nowtv.com.tr/rss", "category": "gundem"},
    {"name": "Anka Haber Ajansı", "url": "https://ankaajansi.com/feed/", "category": "gundem"},
    {"name": "Reuters", "url": "https://feeds.reuters.com/reuters/topNews", "category": "dunya"},
    {"name": "Associated Press", "url": "https://feeds.apnews.com/rss/apf-topnews", "category": "dunya"},
    {"name": "BBC", "url": "http://feeds.bbci.co.uk/news/world/rss.xml", "category": "dunya"},
    {"name": "Anadolu Ajansı", "url": "https://www.aa.com.tr/tr/rss/default?cat=gundem", "category": "gundem"},
    {"name": "İhlas Haber Ajansı", "url": "https://www.iha.com.tr/rss", "category": "gundem"},
    {"name": "A Haber", "url": "https://www.ahaber.com.tr/rss/anasayfa.xml", "category": "gundem"},
    {"name": "TRT Haber", "url": "https://www.trthaber.com/manset_articles.rss", "category": "gundem"},
    {"name": "ATV", "url": "https://www.atv.com.tr/rss/haberler.xml", "category": "gundem"},
    {"name": "AA Spor", "url": "https://www.aa.com.tr/tr/rss/default?cat=spor", "category": "spor"},
    {"name": "AA Ekonomi", "url": "https://www.aa.com.tr/tr/rss/default?cat=ekonomi", "category": "ekonomi"},
]

ALLOWED_CATEGORIES = {"ekonomi", "spor", "gundem", "dunya", "teknoloji", "siyaset"}
USER_AGENT = "ArenaNewsScraper/1.0 (+https://arena-dashboard.local)"


def recent_window_hours() -> int:
    """Şu an (UTC) referanslı tazelik penceresi — sabit takvim günü yok."""
    raw = os.getenv("SCRAPER_RECENT_HOURS", "").strip()
    if raw:
        return max(1, min(168, int(raw)))
    legacy = os.getenv("MAX_ITEM_AGE_HOURS", "").strip()
    if legacy:
        return max(1, min(168, int(legacy)))
    return 48


def _candidate_pub_utc(c: "DraftCandidate") -> datetime:
    if not c.published_at:
        return datetime.min.replace(tzinfo=timezone.utc)
    try:
        return datetime.fromisoformat(c.published_at.replace("Z", "+00:00")).astimezone(timezone.utc)
    except ValueError:
        return datetime.min.replace(tzinfo=timezone.utc)


def sort_candidates_published_desc(items: List["DraftCandidate"]) -> List["DraftCandidate"]:
    """DB/panel ile uyum: en yeni published_at önce (limit kesilmeden önce)."""
    return sorted(items, key=_candidate_pub_utc, reverse=True)


def heuristic_pirlanta_fields(title: str, raw_plain: str) -> tuple[str, str]:
    """OpenAI yok/başarısız olsa bile app_summary + social_headline doldurulur (tek yazım)."""
    t = normalize_text(title) or "Haber"
    body = normalize_text(raw_plain) or t
    app = first_two_sentences(body)
    if len(app) < 36:
        app = first_two_sentences(f"{t}. {body}") or body[:420]
    app = app.strip()
    if len(app) > 520:
        app = app[:519] + "…"
    words = re.split(r"\s+", t.replace("—", " ").replace("–", " ").strip())
    soc = " ".join(words[:14]).strip() or t[:96]
    return app.strip(), soc.strip()


@dataclass
class Source:
    name: str
    url: str
    category: str


@dataclass
class DraftCandidate:
    source: str
    title: str
    link: str
    body: str
    category: str
    published_at: Optional[str]
    image_url: Optional[str] = None
    ai_title: Optional[str] = None
    ai_summary: Optional[str] = None
    ai_body: Optional[str] = None
    ai_image_url: Optional[str] = None


def read_env(name: str, required: bool = True) -> str:
    v = os.getenv(name, "").strip()
    if required and not v:
        raise RuntimeError(f"Missing required environment variable: {name}")
    return v


def log_error_red(message: str) -> None:
    print(f"{RED}{message}{RESET}", file=sys.stderr)


def try_load_dotenv() -> None:
    force_override = {
        "SUPABASE_URL",
        "SUPABASE_SERVICE_ROLE_KEY",
        "SCRAPER_CREATED_BY_USER_ID",
        "OPENAI_API_KEY",
    }
    roots = [
        Path(__file__).resolve().parent.parent / ".env",
        Path(__file__).resolve().parent.parent / "arena-dashboard" / ".env",
    ]
    for p in roots:
        if not p.is_file():
            continue
        try:
            text = p.read_text(encoding="utf-8")
        except OSError:
            continue
        for line in text.splitlines():
            line = line.strip()
            if not line or line.startswith("#") or "=" not in line:
                continue
            key, _, val = line.partition("=")
            key = key.strip()
            val = val.strip().strip('"').strip("'")
            if not key:
                continue
            if key in force_override:
                os.environ[key] = val
                continue
            if key not in os.environ:
                os.environ[key] = val


def parse_sources() -> List[Source]:
    raw = os.getenv("NEWS_SOURCES_JSON", "").strip()
    data = DEFAULT_SOURCES if not raw else json.loads(raw)
    out: List[Source] = []
    for idx, item in enumerate(data):
        try:
            s = Source(
                name=str(item["name"]).strip(),
                url=str(item["url"]).strip(),
                category=str(item.get("category", "gundem")).strip().lower(),
            )
            if s.category not in ALLOWED_CATEGORIES:
                s.category = "gundem"
            if not s.name or not s.url:
                raise ValueError("empty name/url")
            out.append(s)
        except Exception as exc:
            raise RuntimeError(f"Invalid source definition at index {idx}: {item}") from exc
    return out


def strip_html(value: str) -> str:
    no_tags = re.sub(r"<[^>]+>", " ", value or "")
    return re.sub(r"\s+", " ", no_tags).strip()


JUNK_LINE_PATTERNS = [
    r"^\s*\.[a-z0-9_-]+\s*\{.*\}\s*$",  # .header { color: ... }
    r"^\s*[@#][a-z0-9_-]+\s*\{.*\}\s*$",  # @media / #id { ... }
    r"^\s*(var|let|const)\s+[a-z0-9_$]+\s*=.*;?\s*$",
    r"^\s*window\.[a-z0-9_.]+\s*=.*;?\s*$",
    r"^\s*(cookie|çerez|gizlilik|privacy|kvkk)\b.*$",
    r"^\s*(menü|menu|navigation|nav|ana sayfa|home|son dakika|kategoriler)\s*$",
    r"^\s*(reklam|advertisement|sponsored|sponsorlu|promoted)\b.*$",
    r"^\s*(facebook|twitter|x\.com|instagram|youtube|telegram|whatsapp|linkedin)\b.*$",
    r"^\s*(abonelik|subscribe|uygulamayı indir|app store|google play)\b.*$",
    r"^\s*(giriş yap|kayıt ol|kullanım koşulları|hava durumu|çerez politikası|gizlilik politikası)\b.*$",
]

JUNK_INLINE_PATTERNS = [
    r"(?is)<style[^>]*>.*?</style>",
    r"(?is)<script[^>]*>.*?</script>",
    r"(?is)/\*.*?\*/",
    r"(?m)^\s*https?://(?:bit\.ly|t\.co|tinyurl\.com|reklam\.)\S+\s*$",
    r"(?i)\bdocument\.addEventListener\s*\([^)]*\)\s*;?",
    r"(?i)\bsetCookie\s*\([^)]*\)\s*;?",
    r"(?i)\bgoogletag(?:\.[a-z_]+|\[[^\]]+\])*\s*;?",
    r"(?i)\bgtag\s*\([^)]*\)\s*;?",
    r"(?i)\bdataLayer\.push\s*\([^)]*\)\s*;?",
]


def strip_news_junk(text: str) -> str:
    if not text:
        return ""
    cleaned = text
    for pat in JUNK_INLINE_PATTERNS:
        cleaned = re.sub(pat, " ", cleaned)
    lines = [ln.strip() for ln in cleaned.splitlines()]
    out_lines: List[str] = []
    for line in lines:
        if not line:
            out_lines.append("")
            continue
        lower = line.lower()
        if re.search(r"https?://", lower) and re.search(r"(utm_|doubleclick|adservice|tracking|promo|campaign)", lower):
            continue
        if any(re.search(pat, lower, re.I) for pat in JUNK_LINE_PATTERNS):
            continue
        out_lines.append(line)
    cleaned = "\n".join(out_lines)
    cleaned = re.sub(r"(?is)<script[^>]*>.*?</script>", " ", cleaned)
    cleaned = re.sub(r"(?is)<iframe[^>]*>.*?</iframe>", " ", cleaned)
    cleaned = re.sub(r"[ \t\r\f\v]+", " ", cleaned)
    cleaned = re.sub(r"\n\s*\n\s*\n+", "\n\n", cleaned)
    return cleaned.strip()


def remove_noise_tags(html: str) -> str:
    if not html:
        return ""
    soup = BeautifulSoup(html, "html.parser")
    for tag in soup.select("script,style,nav,footer,header,aside,a,noscript,iframe,form,button,svg"):
        tag.decompose()
    for node in soup.find_all(["div", "section"], attrs={"class": True}):
        cl = " ".join(node.get("class", [])).lower()
        if re.search(r"(ad|ads|advert|sponsor|promo|cookie|banner)", cl):
            node.decompose()
    for node in soup.find_all(["div", "section"], attrs={"id": True}):
        node_id = str(node.get("id", "")).lower()
        if re.search(r"(ad|ads|advert|sponsor|promo|cookie|banner)", node_id):
            node.decompose()
    return str(soup)


def remove_noise_tags_light(html: str) -> str:
    """
    Makale gövdesi çıkarımı için: reklam/sponsor sınıflı div'leri silme.
    Metin reklam kutularının arasına serpiştirilmiş sitelerde <p> kaybını önler.
    """
    if not html:
        return ""
    soup = BeautifulSoup(html, "html.parser")
    # <a> silinmez; bağlantılı cümleler korunur.
    for tag in soup.select("script,style,nav,footer,header,aside,noscript,iframe,form,button,svg"):
        tag.decompose()
    return str(soup)


# Haber gövdesi: tüm <p> birleşimi; kısa veya menü/reklam kokan satırlar elenir.
PARAGRAPH_MIN_CHARS = 30
# Kısa satırlarda bu kelimeler geçiyorsa (ör. menü / reklam şeridi) atla.
_PARA_CHROME_SHORT = re.compile(
    r"(?i)\b(?:menü|menu|navigasyon|navigation|reklam|advertisement|sponsored|sponsorlu|advertorial)\b"
)
# Çok kısa paragraflarda yalnızca site klişesi.
_PARA_CHROME_LINE = re.compile(
    r"(?i)^(hava durumu|video galeri|podcast|son dakika|giriş yap|üye ol|bildirim|"
    r"kullanım koşulları|gizlilik politikası|çerez|cookie)\s*$"
)


def _paragraph_is_story_content(line: str) -> bool:
    if len(line) <= PARAGRAPH_MIN_CHARS:
        return False
    low = line.lower().strip()
    if _PARA_CHROME_LINE.match(low):
        return False
    if re.search(r"haberin devam[ıi]", line, re.I):
        return False
    # Uzun paragraflarda "reklam" vb. geçen gerçek haber cümlelerini koru.
    if len(line) < 160 and _PARA_CHROME_SHORT.search(line):
        return False
    if len(line) >= 160 and _PARA_CHROME_SHORT.search(line):
        # Uzun metinde yalnızca dipnot / tek satırlık reklam etiketi gibi durumlar
        if len(line) < 320 and re.match(r"(?is)^\s*(reklam|advertisement|sponsored)\b.*$", line):
            return False
    # Yasal dipnot: bu paragrafı atla ama sonrasını kesme (metni yarıda bırakma).
    if re.search(
        r"(yasal uyarı|telif hakkı|copyright|kullanım koşulları|gizlilik politikası)\b",
        line,
        re.I,
    ) and len(line) < 400:
        return False
    return True


def extract_main_paragraphs(html: str) -> str:
    """
    Sayfadaki tüm <p> etiketlerini doküman sırasıyla tarar (yalnızca .content
    gibi dar sınıflara kilitlenmez). Uzunluk ve gürültü kurallarından geçenleri
    ilk son <p>'ye kadar birleştirir; tam tel `raw_input` (ham gövde) için kullanılır.
    """
    if not html:
        return ""
    soup = BeautifulSoup(remove_noise_tags_light(html), "html.parser")
    paragraphs_nodes = soup.find_all("p")
    paragraphs: List[str] = []
    for p in paragraphs_nodes:
        line = strip_html(p.get_text(" ", strip=True))
        if not line:
            continue
        line = re.sub(r"[ \t\r\f\v]+", " ", line).strip()
        if not _paragraph_is_story_content(line):
            continue
        paragraphs.append(line)
    if not paragraphs:
        fallback = strip_news_junk(strip_html(soup.get_text("\n", strip=True)))
        return fallback
    merged = "\n\n".join(paragraphs).strip()
    merged = strip_news_junk(merged)
    return merged


def extract_continue_links(html: str, base_link: str) -> List[str]:
    """Find likely pagination/read-more links for full article continuation."""
    soup = BeautifulSoup(html or "", "html.parser")
    out: List[str] = []
    for a in soup.select("a[href], [data-next][href], [rel='next'][href]"):
        href = (a.get("href") or "").strip()
        txt = (a.get_text(" ", strip=True) or "").lower()
        if not href:
            continue
        rel = " ".join(a.get("rel", [])).lower() if hasattr(a, "get") else ""
        if not re.search(r"(haberin devam[ıi]|devam[ıi]|read more|continue|next page|sonraki|load more|more)", txt, re.I) and "next" not in rel:
            continue
        if href.startswith("http"):
            out.append(href)
            continue
        # relative continuation urls
        if href.startswith("/"):
            p = urlparse(base_link)
            out.append(f"{p.scheme}://{p.netloc}{href}")
    # de-dup, keep at most 3
    uniq = []
    seen = set()
    for u in out:
        k = u.strip().lower()
        if k in seen:
            continue
        seen.add(k)
        uniq.append(u)
        if len(uniq) >= 3:
            break
    return uniq


def html_to_plain_blocks(html: str) -> str:
    """RSS/HTML gövdesini paragraflı düz metne çevir (tam tel)."""
    if not html:
        return ""
    t = remove_noise_tags_light(html)
    t = re.sub(r"(?i)<\s*br\s*/?>", "\n", t)
    t = re.sub(r"(?i)</\s*p\s*>", "\n\n", t)
    t = re.sub(r"(?i)<\s*p[^>]*>", "", t)
    t = re.sub(r"(?i)</\s*div\s*>", "\n", t)
    plain = re.sub(r"<[^>]+>", " ", t)
    plain = strip_news_junk(plain)
    plain = re.sub(r"[ \t\r\f\v]+", " ", plain)
    plain = re.sub(r"\n\s*\n+", "\n\n", plain)
    return normalize_text(plain).strip()


def extract_first_image_url(*chunks: str) -> Optional[str]:
    blob = "\n".join(c for c in chunks if c)
    if not blob:
        return None
    m = re.search(
        r"https?://[^\s<>\"')]+\.(?:jpg|jpeg|png|webp|gif)(?:\?[^\s<>\"')]+)?",
        blob,
        re.I,
    )
    return m.group(0).strip() if m else None


def extract_rss_item_image(item: ET.Element) -> Optional[str]:
    enc = item.find("enclosure")
    if enc is not None:
        u = (enc.get("url") or "").strip()
        typ = (enc.get("type") or "").lower()
        if u and ("image" in typ or typ == "" or "jpeg" in typ or "jpg" in typ or "png" in typ):
            return u
    for child in item:
        tag = child.tag
        if tag.endswith("content") and ("media" in tag or "{" in tag):
            u = (child.get("url") or "").strip()
            if u:
                return u
        if tag.endswith("thumbnail") and "media" in tag:
            u = (child.get("url") or "").strip()
            if u:
                return u
    return None


def fetch_article_extras(link: str, timeout_s: int = 16) -> tuple[str, Optional[str]]:
    """Makale sayfasından ek gövde + og:image (feed kısa kaldıysa)."""
    try:
        resp = requests.get(
            link,
            headers={"User-Agent": USER_AGENT, "Accept": "text/html,application/xhtml+xml;q=0.9,*/*;q=0.8"},
            timeout=timeout_s,
        )
        resp.raise_for_status()
        raw_bytes: bytes = resp.content or b""
        try:
            html = raw_bytes.decode("utf-8")
        except UnicodeDecodeError:
            html = raw_bytes.decode("utf-8", errors="replace")
        html = html[:950_000]
        img: Optional[str] = None
        for pat in (
            r'property=["\']og:image["\']\s+content=["\']([^"\']+)["\']',
            r'content=["\']([^"\']+)["\']\s+property=["\']og:image["\']',
            r'name=["\']twitter:image["\']\s+content=["\']([^"\']+)["\']',
        ):
            m = re.search(pat, html, re.I)
            if m and m.group(1).strip().startswith("http"):
                img = m.group(1).strip()
                break
        body_plain = extract_main_paragraphs(html)
        # Always try to crawl continuation pages (pagination / read more / next).
        continue_links = extract_continue_links(html, link)
        extras: List[str] = []
        for nxt in continue_links:
            try:
                nx = requests.get(
                    nxt,
                    headers={"User-Agent": USER_AGENT, "Accept": "text/html,application/xhtml+xml;q=0.9,*/*;q=0.8"},
                    timeout=timeout_s,
                )
                nx.raise_for_status()
                nx_html = (nx.content or b"").decode("utf-8", errors="replace")
                nx_body = extract_main_paragraphs(nx_html)
                if nx_body:
                    extras.append(nx_body)
            except Exception:
                continue
        if extras:
            body_plain = "\n\n".join([body_plain, *extras]).strip()
        if not body_plain:
            art = re.search(r"(?is)<article[^>]*>(.*?)</article>", html)
            body_html = art.group(1) if art else ""
            if not body_html:
                bod = re.search(r"(?is)<body[^>]*>(.*?)</body>", html)
                body_html = bod.group(1) if bod else html[:120_000]
            body_plain = html_to_plain_blocks(body_html)
        return body_plain, img
    except Exception:
        return "", None


def merge_longest_body(feed_body: str, article_body: str) -> str:
    feed = normalize_text(feed_body).strip()
    article = normalize_text(article_body).strip()
    if not feed and not article:
        return ""
    chunks: List[str] = []
    for part in (article, feed):
        if not part:
            continue
        for para in [p.strip() for p in part.split("\n\n") if p.strip()]:
            if para not in chunks:
                chunks.append(para)
    return "\n\n".join(chunks).strip()


FOREIGN_WIRE_SOURCE_NAMES = frozenset(
    {
        "bloomberg global",
        "techcrunch",
        "the verge",
    }
)


def _host_prefers_turkish_tel(link: str) -> bool:
    try:
        h = (urlparse(link).netloc or "").lower()
    except Exception:
        return False
    if h.endswith(".tr"):
        return True
    needles = (
        "aa.com.tr",
        "trthaber",
        "hurriyet",
        "milliyet",
        "sozcu",
        "bloomberght",
        "rss.dw.com",
        "dw.com",
    )
    return any(n in h for n in needles)


def needs_elite_turkish_pipeline(item: DraftCandidate) -> bool:
    """Yabancı İngilizce tel: paneldeki AI editorial ile aynı amaçta OpenAI Türkçe taslağı."""
    if item.source.strip().lower() in FOREIGN_WIRE_SOURCE_NAMES:
        return True
    return not _host_prefers_turkish_tel(item.link)


def ensure_turkish_elite_draft(item: DraftCandidate, openai_key: str) -> DraftCandidate:
    if not needs_elite_turkish_pipeline(item) or not (openai_key or "").strip():
        return item
    key = openai_key.strip()
    system = (
        "Sen Nabız haber editörüsün. Tel İngilizce veya yabancı kaynaklı olabilir; tamamını seçkin, "
        "güven veren akıcı Türkçeye çevir ve premium gazete diliyle yeniden yaz. "
        "Yalnızca JSON döndür: title, summary, body, imageSearchQuery (2-6 İngilizce kelime, stok foto araması)."
    )
    user = (
        f"Kaynak yayın adı: {item.source}\n"
        f"Orijinal başlık: {normalize_text(item.title)}\n"
        f"URL: {item.link}\n\n"
        f"Ham metin:\n{normalize_text(item.body)}\n\n"
        "Kurallar: HTML/markdown yok; paragraflar \\n\\n ile ayrılsın; özet en fazla 150 karakter spot; "
        "tüm olguları ve rakamları koru."
    )
    try:
        r = requests.post(
            "https://api.openai.com/v1/chat/completions",
            headers={
                "Authorization": f"Bearer {key}",
                "Content-Type": "application/json; charset=utf-8",
            },
            data=json.dumps(
                {
                    "model": "gpt-4o",
                    "temperature": 0.55,
                    "response_format": {"type": "json_object"},
                    "messages": [{"role": "system", "content": system}, {"role": "user", "content": user}],
                },
                ensure_ascii=False,
            ).encode("utf-8"),
            timeout=55,
        )
        if r.status_code >= 400:
            return item
        obj = r.json()
        content = (((obj.get("choices") or [{}])[0]).get("message") or {}).get("content") or ""
        parsed = json.loads(content) if content else {}
        t = normalize_text(str(parsed.get("title", "")).strip()) or item.title
        s = normalize_text(str(parsed.get("summary", "")).strip())
        b = normalize_text(str(parsed.get("body", "")).strip())
        image_q = normalize_text(str(parsed.get("imageSearchQuery", "")).strip())
        ai_img = item.image_url
        if image_q:
            ai_img = pick_stock_image_url(image_q) or f"https://source.unsplash.com/1600x900/?{quote(image_q)}"
        return DraftCandidate(
            source=item.source,
            title=item.title,
            link=item.link,
            body=item.body,
            category=item.category,
            published_at=item.published_at,
            image_url=item.image_url,
            ai_title=t,
            ai_summary=s or f"Kaynak: {item.source}",
            ai_body=b,
            ai_image_url=ai_img,
        )
    except Exception:
        return item


def _unsplash_pick(query: str, access_key: str) -> Optional[str]:
    q = (query or "").strip()
    if not q or not (access_key or "").strip():
        return None
    try:
        r = requests.get(
            "https://api.unsplash.com/search/photos",
            params={"query": q, "per_page": 12, "orientation": "landscape", "order_by": "relevant"},
            headers={"Authorization": f"Client-ID {access_key.strip()}"},
            timeout=18,
        )
        if r.status_code >= 400:
            return None
        data = r.json() if r.text.strip() else {}
        results = list(data.get("results") or [])
        if not results:
            return None
        results.sort(key=lambda x: int((x.get("width") or 0)) * int((x.get("height") or 0)), reverse=True)
        u = ((results[0].get("urls") or {}).get("full") or (results[0].get("urls") or {}).get("raw") or "").strip()
        return u if u.startswith("http") else None
    except Exception:
        return None


def _pexels_pick(query: str, api_key: str) -> Optional[str]:
    q = (query or "").strip()
    if not q or not (api_key or "").strip():
        return None
    try:
        r = requests.get(
            "https://api.pexels.com/v1/search",
            params={"query": q, "per_page": 15, "orientation": "landscape", "size": "large"},
            headers={"Authorization": api_key.strip()},
            timeout=18,
        )
        if r.status_code >= 400:
            return None
        data = r.json() if r.text.strip() else {}
        photos = list(data.get("photos") or [])
        if not photos:
            return None
        photos.sort(key=lambda x: int((x.get("width") or 0)) * int((x.get("height") or 0)), reverse=True)
        src = photos[0].get("src") or {}
        u = (src.get("original") or src.get("large2x") or src.get("large") or "").strip()
        return u if u.startswith("http") else None
    except Exception:
        return None


def pick_stock_image_url(query: str) -> Optional[str]:
    q = normalize_text(query).strip()
    if not q:
        return None
    unsplash_key = os.getenv("UNSPLASH_ACCESS_KEY", "").strip()
    pexels_key = os.getenv("PEXELS_API_KEY", "").strip()
    return _unsplash_pick(q, unsplash_key) or _pexels_pick(q, pexels_key)


def pick_stock_image_urls(query: str, count: int = 3) -> List[str]:
    q = normalize_text(query).strip()
    if not q:
        return []
    urls: List[str] = []
    unsplash_key = os.getenv("UNSPLASH_ACCESS_KEY", "").strip()
    pexels_key = os.getenv("PEXELS_API_KEY", "").strip()
    if unsplash_key:
        u = _unsplash_pick(q, unsplash_key)
        if u:
            urls.append(u)
    if pexels_key and len(urls) < count:
        p = _pexels_pick(q, pexels_key)
        if p and p not in urls:
            urls.append(p)
    if len(urls) < count:
        urls.append(f"https://source.unsplash.com/1600x900/?{quote(q)}")
    return urls[:count]


def normalizeUtf8(value: str) -> str:
    text = (value or "").replace("\x00", "").strip()
    if not text:
        return ""
    replacements = {
        "AÂŞÂ": "AŞA",
        "Ä°": "İ",
        "IÌ‡": "İ",
        "Ã¼": "ü",
        "Ã¶": "ö",
        "Ã§": "ç",
        "ÄŸ": "ğ",
        "ÅŸ": "ş",
        "Ä±": "ı",
    }
    for bad, good in replacements.items():
        text = text.replace(bad, good)
    # Fix common mojibake where UTF-8 bytes were decoded as latin-1/cp1252.
    for _ in range(2):
        if not any(ch in text for ch in ("Ã", "Å", "Ä", "Â", "Ì")):
            break
        try:
            repaired = text.encode("latin-1", errors="strict").decode("utf-8", errors="strict")
            if repaired.count("�") <= text.count("�"):
                text = repaired
        except (UnicodeEncodeError, UnicodeDecodeError):
            break
    return unicodedata.normalize("NFC", text)


def normalize_text(value: str) -> str:
    return normalizeUtf8(value)


def first_two_sentences(text: str) -> str:
    plain = normalize_text(text).strip()
    if not plain:
        return ""
    parts = re.split(r"(?<=[.!?])\s+", plain)
    picked = [p.strip() for p in parts if p.strip()][:2]
    if picked:
        return " ".join(picked).strip()
    return plain[:240].strip()


def extract_direct_quotes(text: str) -> List[str]:
    out: List[str] = []
    for m in re.finditer(r"[\"'“”‘’]([^\"'“”‘’]{6,280})[\"'“”‘’]", normalize_text(text)):
        q = normalize_text(m.group(1)).strip()
        if q:
            out.append(q)
        if len(out) >= 12:
            break
    return out


def pick_critical_quotes(quotes: List[str]) -> List[str]:
    hot = re.compile(r"\b(asla|hay[ıi]r|kararl[ıi]y[ıi]z|anlaşma yok|şartlar değişiyor|yeni düzenleme|zorunlu hale geliyor|kesin)\b", re.I)
    filtered = [q for q in quotes if hot.search(q)]
    return (filtered or quotes)[:6]


def reverse_punchline(text: str) -> str:
    clean = normalize_text(text).strip()
    if not clean:
        return ""
    parts = [p.strip() for p in re.split(r"(?<=[.!?])\s+", clean) if p.strip()]
    rev = list(reversed(parts))
    picked = [p for p in rev if not re.search(r"\b(açıklama yaptı|konuştu|ifade etti|değerlendirdi)\b", p, re.I)]
    selected = list(reversed(picked[:2] or rev[:2]))
    return " ".join(selected).strip()


def extract_entities(text: str) -> List[str]:
    toks = re.findall(r"\b[A-ZÇĞİÖŞÜ][a-zçğıöşü]+(?:\s+[A-ZÇĞİÖŞÜ][a-zçğıöşü]+){0,2}\b", normalize_text(text))
    ban = {"Türkiye", "Ankara", "İstanbul", "Kaynak", "Haberin", "Ham", "Govde"}
    out: List[str] = []
    for t in toks:
        if t in ban:
            continue
        if t not in out:
            out.append(t)
        if len(out) >= 6:
            break
    return out


def _condense_ws(s: str) -> str:
    return re.sub(r"\s+", " ", (s or "").strip()).lower()


def editorial_looks_like_verbatim(raw_plain: str, body: str) -> bool:
    """Orijinal gövde ile editoryal metin birebir veya neredeyse aynıysa yayına izin verme."""
    r = _condense_ws(raw_plain)[:8000]
    b = _condense_ws(body)
    if len(b) < 28:
        return True
    if b in r and len(b) > 100:
        return True
    rw = set(re.findall(r"[a-zğüşıöçâîû0-9]+", r, flags=re.I))
    bw = set(re.findall(r"[a-zğüşıöçâîû0-9]+", b, flags=re.I))
    if not bw:
        return True
    inter = len(bw & rw)
    if inter / max(len(bw), 1) > 0.78:
        return True
    return False


ELITE_TWO_SENTENCE_SYSTEM = """Sen Nabız Elite platformunun baş editörüsün. ÇİFT ÇIKTI: (1) appSummary = App başlık altı 1-2 cümle pırlanta özet; (2) socialHeadline = sosyal şerit için en fazla 14 kelime vurucu manşet; (3) title = App liste başlığı (max 12 kelime).

Zorunlu teknik format:
- Yanıtı sadece JSON ver.
- Şema: {"title":"...","appSummary":"...","socialHeadline":"...","summary":"...","body":"...","imageSearchQuery":"...","imageAlternatives":["...","...","..."]}
- appSummary, summary ve body aynı 1-2 cümle olmalı.
- HTML/markdown/entity kullanma."""


def elite_two_sentence_openai(api_key: str, raw_plain: str, headline: str, source: str) -> Optional[dict]:
    raw_plain = normalize_text(raw_plain)
    if len(raw_plain) < 24:
        return None
    quotes = extract_direct_quotes(raw_plain)
    critical_quotes = pick_critical_quotes(quotes)
    reverse_focus = reverse_punchline(raw_plain)
    entities = extract_entities(raw_plain)
    user = (
        f"Kaynak: {normalize_text(source)}\nBaşlık: {normalize_text(headline)}\n"
        f"Direct Quotes: {' | '.join(quotes) if quotes else 'yok'}\n"
        f"Critical Quotes: {' | '.join(critical_quotes) if critical_quotes else 'yok'}\n"
        f"Reverse Focus: {reverse_focus or 'yok'}\n"
        f"Entities: {', '.join(entities) if entities else 'yok'}\n\n"
        f"Ham haber metni:\n{raw_plain[:24000]}"
    )
    try:
        r = requests.post(
            "https://api.openai.com/v1/chat/completions",
            headers={
                "Authorization": f"Bearer {api_key.strip()}",
                "Content-Type": "application/json; charset=utf-8",
            },
            data=json.dumps(
                {
                    "model": "gpt-4o",
                    "temperature": 0.42,
                    "max_tokens": 900,
                    "response_format": {"type": "json_object"},
                    "messages": [
                        {"role": "system", "content": ELITE_TWO_SENTENCE_SYSTEM},
                        {"role": "user", "content": user},
                    ],
                },
                ensure_ascii=False,
            ).encode("utf-8"),
            timeout=55,
        )
        if r.status_code >= 400:
            return None
        obj = r.json()
        content = (((obj.get("choices") or [{}])[0]).get("message") or {}).get("content") or ""
        parsed = json.loads(content) if content else {}
        title = normalize_text(str(parsed.get("title", "")).strip())
        body = normalize_text(str(parsed.get("body", "")).strip())
        summary = normalize_text(str(parsed.get("summary", "")).strip()) or body
        app_summary = normalize_text(str(parsed.get("appSummary", parsed.get("app_summary", ""))).strip()) or summary
        social_headline = normalize_text(str(parsed.get("socialHeadline", parsed.get("social_headline", ""))).strip()) or title
        image_q = normalize_text(str(parsed.get("imageSearchQuery", "")).strip())
        alternatives_raw = parsed.get("imageAlternatives")
        alternatives = (
            [normalize_text(str(u)).strip() for u in alternatives_raw]
            if isinstance(alternatives_raw, list)
            else []
        )
        if not title or not body:
            return None
        if editorial_looks_like_verbatim(raw_plain, body):
            return None
        if not alternatives:
            base_q = image_q or " ".join(entities[:2]) or normalize_text(headline)
            alternatives = pick_stock_image_urls(base_q, 3)
        return {
            "title": title,
            "summary": summary,
            "appSummary": app_summary,
            "socialHeadline": social_headline,
            "body": body,
            "imageSearchQuery": image_q,
            "imageAlternatives": alternatives[:3],
        }
    except Exception:
        return None


PIRLANTA_LIGHT_SYSTEM = """Sen Türkçe haber editörüsün. Yalnızca şu JSON döndür, başka metin yok:
{"title":"...","appSummary":"...","socialHeadline":"..."}
- title: uygulama listesi başlığı, en fazla 12 kelime; tarafsız.
- appSummary: tam iki cümlelik anlam özeti; kaynak cümlelerini birebir kopyalama, yeniden yaz.
- socialHeadline: en fazla 14 kelime, dikkat çekici manşet.
Kaynak metinden uzun alıntı yapma."""


def pirlanta_light_openai(api_key: str, raw_plain: str, headline: str, source: str) -> Optional[dict]:
    """Tam gövde AI başarısız olsa bile pırlanta alanları (app + sosyal) için hafif model."""
    raw_plain = normalize_text(raw_plain)
    if len(raw_plain) < 24:
        return None
    user = (
        f"Kaynak: {normalize_text(source)}\nBaşlık: {normalize_text(headline)}\n\n"
        f"Haber metni:\n{raw_plain[:12000]}"
    )
    try:
        r = requests.post(
            "https://api.openai.com/v1/chat/completions",
            headers={
                "Authorization": f"Bearer {api_key.strip()}",
                "Content-Type": "application/json; charset=utf-8",
            },
            data=json.dumps(
                {
                    "model": "gpt-4o-mini",
                    "temperature": 0.35,
                    "max_tokens": 420,
                    "response_format": {"type": "json_object"},
                    "messages": [
                        {"role": "system", "content": PIRLANTA_LIGHT_SYSTEM},
                        {"role": "user", "content": user},
                    ],
                },
                ensure_ascii=False,
            ).encode("utf-8"),
            timeout=45,
        )
        if r.status_code >= 400:
            return None
        obj = r.json()
        content = (((obj.get("choices") or [{}])[0]).get("message") or {}).get("content") or ""
        parsed = json.loads(content) if content else {}
        title = normalize_text(str(parsed.get("title", "")).strip())
        app_s = normalize_text(str(parsed.get("appSummary", parsed.get("app_summary", ""))).strip())
        soc = normalize_text(str(parsed.get("socialHeadline", parsed.get("social_headline", ""))).strip())
        if len(app_s) < 28 or len(soc) < 8:
            return None
        if not title:
            title = normalize_text(headline)
        return {"title": title, "appSummary": app_s, "socialHeadline": soc, "light_only": True}
    except Exception:
        return None


FLASH_TITLE_RE = re.compile(
    r"son\s*dakika|flaş|flas\b|\bflash\b|acil\b|breaking|kritik|önemli\s*gelişme",
    re.I,
)


def is_flash_title(title: str) -> bool:
    return bool(FLASH_TITLE_RE.search(normalize_text(title)))


def night_watch_window_active() -> bool:
    """Europe/Istanbul gece bandı (varsayılan 22:00–07:00)."""
    if os.getenv("SCRAPER_AUTO_PUBLISH_IGNORE_WINDOW", "").strip() == "1":
        return True
    try:
        from zoneinfo import ZoneInfo

        tz = ZoneInfo("Europe/Istanbul")
    except Exception:
        tz = timezone(timedelta(hours=3))
    now = datetime.now(tz)
    h = now.hour
    win = (os.getenv("SCRAPER_NIGHT_WINDOW", "22-07").strip() or "22-07").replace(" ", "")
    if "-" not in win:
        return False
    a, _, b = win.partition("-")
    try:
        start_h, end_h = int(a) % 24, int(b) % 24
    except ValueError:
        return False
    if start_h > end_h:
        return h >= start_h or h < end_h
    return start_h <= h < end_h


def parse_merge_returned_uuid(text: str) -> str:
    t = (text or "").strip()
    if not t:
        return ""
    if t.startswith('"') and t.endswith('"'):
        try:
            return str(json.loads(t))
        except json.JSONDecodeError:
            return t.strip('"')
    return t


def is_good_title(title: str) -> bool:
    t = normalize_text(title)
    if len(t) < 18:
        return False
    lowered = t.lower()
    junk_tokens = ("video", "galeri", "reklam", "sponsored", "podcast")
    if any(tok in lowered for tok in junk_tokens):
        return False
    letters = sum(1 for c in t if c.isalpha())
    return letters >= 10


def decode_http_body_utf8(resp: requests.Response) -> str:
    """
    RSS/XML gövdesini UTF-8 metin olarak döndür.
    Content-Type charset, UTF-8 ve Türkçe yaygın legacy kodlamaları dener;
    Supabase'e yazılacak metin her zaman düzgün Unicode olur.
    """
    raw: bytes = resp.content or b""
    ct = (resp.headers.get("Content-Type") or "").lower()
    m = re.search(r"charset=([^;\s]+)", ct, re.I)
    if m:
        enc = m.group(1).strip().strip('"').strip("'")
        try:
            return raw.decode(enc)
        except (LookupError, UnicodeDecodeError):
            pass
    for enc in ("utf-8-sig", "utf-8", "iso-8859-9", "windows-1254", "cp1252", "latin-1"):
        try:
            return raw.decode(enc)
        except UnicodeDecodeError:
            continue
    return raw.decode("utf-8", errors="replace")


def parse_dt(value: Optional[str]) -> Optional[str]:
    if not value:
        return None
    text = value.strip()
    # RSS pubDate çoğunlukla RFC 2822 / 5322 (ör. "Mon, 3 May 2025 12:00:00 GMT" — gün dinamiktir)
    try:
        from email.utils import parsedate_to_datetime

        dt = parsedate_to_datetime(text)
        if dt.tzinfo is None:
            dt = dt.replace(tzinfo=timezone.utc)
        return dt.astimezone(timezone.utc).isoformat()
    except (TypeError, ValueError, OSError):
        pass
    for fmt in (
        "%a, %d %b %Y %H:%M:%S %z",
        "%Y-%m-%dT%H:%M:%S%z",
        "%Y-%m-%dT%H:%M:%SZ",
        "%Y-%m-%d %H:%M:%S",
        "%Y-%m-%d %H:%M",
        "%d.%m.%Y %H:%M",
        "%d.%m.%Y %H:%M:%S",
    ):
        try:
            dt = datetime.strptime(text, fmt)
            if dt.tzinfo is None:
                dt = dt.replace(tzinfo=timezone.utc)
            return dt.astimezone(timezone.utc).isoformat()
        except ValueError:
            continue
    m = re.search(r"(\d{1,2})[./-](\d{1,2})[./-](\d{4}).*?(\d{1,2}):(\d{2})(?::(\d{2}))?", text)
    if m:
        day, month, year = int(m.group(1)), int(m.group(2)), int(m.group(3))
        hh, mm = int(m.group(4)), int(m.group(5))
        ss = int(m.group(6) or "0")
        try:
            dt = datetime(year, month, day, hh, mm, ss, tzinfo=timezone.utc)
            return dt.isoformat()
        except ValueError:
            return None
    return None


def parse_rss_items(xml_text: str, source: Source, max_items: int) -> List[DraftCandidate]:
    root = ET.fromstring(xml_text)
    candidates: List[DraftCandidate] = []

    items = root.findall(".//item")
    if not items:
        # Atom fallback
        ns = {"a": "http://www.w3.org/2005/Atom"}
        items = root.findall(".//a:entry", ns)
        for entry in items[:max_items]:
            title = normalize_text(strip_html((entry.findtext("a:title", default="", namespaces=ns) or "").strip()))
            link_el = entry.find("a:link", ns)
            link = (link_el.get("href") if link_el is not None else "") or ""
            published = entry.findtext("a:updated", default="", namespaces=ns)
            summary_raw = entry.findtext("a:summary", default="", namespaces=ns) or ""
            content_raw = entry.findtext("a:content", default="", namespaces=ns) or ""
            summary = html_to_plain_blocks(summary_raw)
            content = html_to_plain_blocks(content_raw)
            body = content if len(content) >= len(summary) else summary
            img = extract_first_image_url(summary_raw, content_raw)
            if title and link and is_good_title(title):
                candidates.append(
                    DraftCandidate(
                        source=source.name,
                        title=title,
                        link=link.strip(),
                        body=body,
                        category=source.category,
                        published_at=parse_dt(published),
                        image_url=img,
                    )
                )
        return candidates

    enc_tag = "{http://purl.org/rss/1.0/modules/content/}encoded"
    for item in items[:max_items]:
        title = normalize_text(strip_html(item.findtext("title", default="").strip()))
        link = (item.findtext("link", default="") or "").strip()
        published = item.findtext("pubDate", default="") or item.findtext("published", default="")
        desc_raw = item.findtext("description", default="") or ""
        encoded_raw = ""
        for child in item:
            if child.tag == enc_tag:
                encoded_raw = child.text or ""
                break
        description = html_to_plain_blocks(desc_raw)
        content_encoded = html_to_plain_blocks(encoded_raw)
        body = content_encoded if len(content_encoded) >= len(description) else description
        img = extract_rss_item_image(item) or extract_first_image_url(desc_raw, encoded_raw)
        if title and link and is_good_title(title):
            candidates.append(
                DraftCandidate(
                    source=source.name,
                    title=title,
                    link=link,
                    body=body,
                    category=source.category,
                    published_at=parse_dt(published),
                    image_url=img,
                )
            )
    return candidates


def fetch_source(source: Source, max_items: int, timeout_s: int = 18) -> List[DraftCandidate]:
    headers = {"User-Agent": USER_AGENT, "Accept": "application/rss+xml, application/xml, text/xml, */*"}
    resp = requests.get(source.url, headers=headers, timeout=timeout_s)
    resp.raise_for_status()
    # Önce UTF-8 (cam gibi Unicode); kaynak gerçekten başka kodlamadaysa Türkçe için yedek decode
    resp.encoding = "utf-8"
    raw_bytes: bytes = resp.content or b""
    try:
        xml_text = raw_bytes.decode("utf-8")
    except UnicodeDecodeError:
        xml_text = decode_http_body_utf8(resp)
    return parse_rss_items(xml_text, source, max_items=max_items)


class SupabaseClient:
    def __init__(self, base_url: str, service_key: str):
        self.base_url = base_url.rstrip("/")
        self.service_key = service_key
        self.headers = {
            "apikey": service_key,
            "Authorization": f"Bearer {service_key}",
            "Content-Type": "application/json; charset=utf-8",
            "Prefer": "return=minimal",
        }

    def _rest(self, path: str) -> str:
        return f"{self.base_url}/rest/v1/{path.lstrip('/')}"

    def _auth(self, path: str) -> str:
        return f"{self.base_url}/auth/v1/{path.lstrip('/')}"

    def validate_created_by(self, user_id: str) -> None:
        # Ensure id exists in public.users and is_admin = true
        q = f"users?id=eq.{quote(user_id)}&select=id,is_admin&limit=1"
        r = requests.get(self._rest(q), headers=self.headers, timeout=15)
        r.raise_for_status()
        r.encoding = r.apparent_encoding or "utf-8"
        rows = r.json()
        if not rows:
            raise RuntimeError(
                "SCRAPER_CREATED_BY_USER_ID public.users içinde yok. "
                "Önce arena_panel_fix_login.sql veya 011 migration uygula."
            )
        if not rows[0].get("is_admin", False):
            raise RuntimeError("SCRAPER_CREATED_BY_USER_ID admin değil (is_admin=false).")

    def auth_user_exists(self, user_id: str) -> bool:
        # Best-effort check for nicer diagnostics
        r = requests.get(self._auth(f"admin/users/{user_id}"), headers=self.headers, timeout=15)
        return r.status_code == 200

    def delete_stale_unpublished_drafts(self, hours: int = 48) -> None:
        """
        Yayınlanmamış (published_news_id IS NULL) ve published_at eşiği geçmiş taslakları siler.
        Tablo: public.news_drafts (paneldeki draft_news ile aynı).
        """
        h = max(6, min(168, int(hours)))
        cutoff = (datetime.now(tz=timezone.utc) - timedelta(hours=h)).strftime("%Y-%m-%dT%H:%M:%SZ")
        q = f"news_drafts?published_news_id=is.null&published_at=lt.{quote(cutoff)}"
        r = requests.delete(self._rest(q), headers=self.headers, timeout=60)
        if r.status_code >= 400:
            try:
                err = r.json()
            except Exception:
                err = {"message": r.text}
            print(f"[warn] eski taslak temizliği atlandı ({r.status_code}): {err}")
            return
        print(f"[ok] Eski yayınlanmamış taslak temizliği (published_at < son {h} saat dışı) tamamlandı.")

    def publish_news_from_draft_atomic(self, draft_id: str, pack: dict) -> tuple[bool, str]:
        """Servis rolü ile atomik yayın (taslak silinir, news + sosyal satırı)."""
        rpc = self._rest("rpc/publish_news_from_draft_atomic")
        pl = {
            "p_draft_id": draft_id,
            "p_title": pack["title"],
            "p_summary": pack.get("summary") or "",
            "p_content": pack["content"],
            "p_category": pack.get("category") or "gundem",
            "p_image_url": pack.get("image_url"),
            "p_is_breaking": bool(pack.get("is_breaking")),
            "p_show_polling": True if pack.get("show_polling") is None else bool(pack.get("show_polling")),
            "p_published_at": pack.get("published_at") or datetime.now(tz=timezone.utc).isoformat(),
            "p_source_url": pack.get("source_url"),
        }
        hdrs = {**self.headers, "Content-Type": "application/json; charset=utf-8"}
        r = requests.post(rpc, headers=hdrs, data=json.dumps(pl, ensure_ascii=False).encode("utf-8"), timeout=90)
        if r.status_code >= 400:
            try:
                err = r.json()
            except Exception:
                err = {"message": (r.text or "")[:800]}
            return False, str(err)
        return True, ""

    def insert_drafts(self, payload: List[dict]) -> List[str]:
        """Önce merge_news_draft_row (URL bazlı upsert); RPC yoksa toplu upsert + şema fallback. Dönüş: taslak id'leri (sıra korunur)."""
        if not payload:
            return []
        hdrs = {**self.headers, "Content-Type": "application/json; charset=utf-8"}
        rpc_url = self._rest("rpc/merge_news_draft_row")

        def _merge_one(row: dict) -> requests.Response:
            body = json.dumps({"p": row}, ensure_ascii=False).encode("utf-8")
            return requests.post(rpc_url, headers=hdrs, data=body, timeout=90)

        probe = _merge_one(payload[0])
        if probe.status_code < 400:
            out_ids: List[str] = [parse_merge_returned_uuid(probe.text)]
            for row in payload[1:]:
                r = _merge_one(row)
                if r.status_code >= 400:
                    try:
                        err = r.json()
                    except Exception:
                        err = {"message": r.text}
                    raise RuntimeError(f"merge_news_draft_row failed ({r.status_code}): {err}")
                out_ids.append(parse_merge_returned_uuid(r.text))
            return out_ids
        if probe.status_code != 404:
            try:
                err = probe.json()
            except Exception:
                err = {"message": probe.text}
            raise RuntimeError(f"merge_news_draft_row failed ({probe.status_code}): {err}")

        def _post(rows: List[dict]) -> requests.Response:
            body = json.dumps(rows, ensure_ascii=False).encode("utf-8")
            upsert_hdrs = {
                **hdrs,
                "Prefer": "resolution=merge-duplicates,return=minimal",
            }
            url = self._rest("news_drafts") + "?on_conflict=source_url_norm"
            return requests.post(url, headers=upsert_hdrs, data=body, timeout=90)

        critical_cols = frozenset(
            {
                "raw_content",
                "raw_input",
                "source_url",
                "created_by",
                "published_at",
            }
        )
        working = payload
        for _ in range(8):
            r = _post(working)
            if r.status_code < 400:
                return []
            try:
                err = r.json()
            except Exception:
                err = {"message": r.text}
            msg = str(err)
            m = re.search(r"Could not find the '([^']+)' column", msg)
            if r.status_code == 400 and "PGRST204" in msg and m:
                missing_col = m.group(1).strip()
                if missing_col in critical_cols:
                    raise RuntimeError(
                        f"Supabase şeması eksik: '{missing_col}' kolonu yok (PGRST204). "
                        "Supabase SQL Editor'da supabase/migrations/044_news_drafts_schema_seal_scraper_columns.sql "
                        "içeriğini çalıştırın veya CLI ile `supabase db push` / `supabase migration up` uygulayın."
                    ) from None
                log_error_red(f"[schema-fallback] eksik kolon algılandı, çıkarılıyor: {missing_col}")
                working = [{k: v for k, v in row.items() if k != missing_col} for row in working]
                continue
            raise RuntimeError(f"Supabase insert/upsert failed ({r.status_code}): {err}")
        raise RuntimeError("Supabase insert failed: şema fallback sınırı aşıldı.")

    def fetch_existing_draft_norms(self, limit: int = 4000) -> tuple[set[str], set[str]]:
        cap = max(200, min(limit, 10000))
        queries = [
            "news_drafts?"
            "select=source_url_norm,title_norm,source_url,editorial_title,raw_input"
            "&order=created_at.desc"
            f"&limit={cap}",
            "news_drafts?"
            "select=editorial_title,raw_input"
            "&order=created_at.desc"
            f"&limit={cap}",
        ]
        rows = []
        for q in queries:
            r = requests.get(self._rest(q), headers=self.headers, timeout=30)
            if r.status_code < 400:
                rows = r.json() if r.text.strip() else []
                break
        if not rows:
            return set(), set()
        seen_urls: set[str] = set()
        seen_titles: set[str] = set()
        for row in rows:
            su = normalize_text(str(row.get("source_url_norm") or row.get("source_url") or "")).strip().lower()
            if su:
                seen_urls.add(su)
            et = normalize_text(str(row.get("title_norm") or row.get("editorial_title") or "")).strip().lower()
            if not et:
                raw = normalize_text(str(row.get("raw_input") or ""))
                m = re.search(r"^\[[^\]]+\]\s*(.+)$", raw, flags=re.M)
                et = normalize_text((m.group(1) if m else "")).strip().lower()
            if et:
                seen_titles.add(et)
        return seen_urls, seen_titles

    def insert_social_media_contents(self, payload: List[dict]) -> None:
        if not payload:
            return
        hdrs = {**self.headers, "Content-Type": "application/json; charset=utf-8"}

        def _post(rows: List[dict]) -> requests.Response:
            body = json.dumps(rows, ensure_ascii=False).encode("utf-8")
            return requests.post(self._rest("social_media_contents"), headers=hdrs, data=body, timeout=45)

        working = payload
        for _ in range(8):
            r = _post(working)
            if r.status_code < 400:
                return
            try:
                err = r.json()
            except Exception:
                err = {"message": r.text}
            msg = str(err)
            m = re.search(r"Could not find the '([^']+)' column", msg)
            if r.status_code == 400 and "PGRST204" in msg and m:
                missing_col = m.group(1).strip()
                log_error_red(f"[schema-fallback:social] eksik kolon algılandı, çıkarılıyor: {missing_col}")
                working = [{k: v for k, v in row.items() if k != missing_col} for row in working]
                continue
            # social tablo yoksa scraper akışını bozma
            if r.status_code == 404:
                print("[warn] social_media_contents tablosu bulunamadı; sosyal kayıt atlandı.")
                return
            raise RuntimeError(f"Supabase social insert failed ({r.status_code}): {err}")
        raise RuntimeError("Supabase social insert failed: şema fallback sınırı aşıldı.")

def resolve_supabase_base_url(configured_url: str, service_key: str) -> str:
    """
    Resolve Supabase base URL with quick timeout + local HTTP fallback.
    Fallback is useful when DNS is broken on this machine.
    """
    candidates: List[str] = []
    primary = (configured_url or "").strip().rstrip("/")
    if primary:
        candidates.append(primary)
    explicit_fallback = (os.getenv("SUPABASE_FALLBACK_URL", "").strip() or "http://127.0.0.1:5175/api/proxy").rstrip("/")
    if explicit_fallback and explicit_fallback not in candidates:
        candidates.append(explicit_fallback)

    timeout_s = float(os.getenv("SUPABASE_CONNECT_TIMEOUT_SEC", "6"))
    last_error = ""
    for base in candidates:
        try:
            probe = requests.get(
                f"{base}/rest/v1/",
                headers={"apikey": service_key, "Authorization": f"Bearer {service_key}"},
                timeout=timeout_s,
            )
            if probe.status_code < 500:
                print(f"[ok] Supabase bağlantısı aktif: {base}")
                return base
            last_error = f"{base} HTTP {probe.status_code}"
            log_error_red(f"[supabase-probe] {last_error}")
        except requests.RequestException as exc:
            last_error = f"{base} {exc}"
            log_error_red(f"[supabase-probe] {last_error}")
    raise RuntimeError(
        "Supabase bağlantısı başarısız. DNS/erişim hatası olabilir. "
        f"Son hata: {last_error}. Gerekirse SUPABASE_FALLBACK_URL ayarla."
    )


def uniq_by_link(items: Iterable[DraftCandidate]) -> List[DraftCandidate]:
    seen = set()
    out = []
    for it in items:
        key = it.link.strip().lower()
        if key in seen:
            continue
        seen.add(key)
        out.append(it)
    return out


def _attach_scraper_telemetry(row: dict, scraper_confidence: float, auto_publish_eligible: bool) -> dict:
    row["scraper_confidence"] = max(0.0, min(1.0, float(scraper_confidence)))
    row["auto_publish_eligible"] = bool(auto_publish_eligible)
    return row


def build_auto_publish_pack(row: dict, is_breaking: bool) -> Optional[dict]:
    """Night Watchman: atomik yayın için zorunlu alanlar (min gövde uzunluğu)."""
    raw_plain = (row.get("raw_content") or "").strip()
    ed_body = (row.get("editorial_body") or "").strip()
    ed_co = (row.get("editorial_content") or "").strip()
    content = ed_body or ed_co or raw_plain
    if len(content.strip()) < 100:
        return None
    title = (row.get("editorial_title") or "").strip()
    if len(title) < 8:
        raw_in = row.get("raw_input") or ""
        m = re.search(r"^\[[^\]]+\]\s*(.+)$", raw_in, flags=re.M)
        title = normalize_text((m.group(1).split("\n")[0] if m else "") or "")[:240]
    if len(title) < 8:
        title = (normalize_text(str(row.get("source_label") or "Nabız")) or "Nabız")[:120]
    summ = (row.get("app_summary") or row.get("editorial_summary") or "").strip() or content[:400]
    return {
        "title": title[:500],
        "summary": summ[:900],
        "content": content,
        "category": row.get("category") or "gundem",
        "image_url": (row.get("image_url") or "").strip() or None,
        "is_breaking": is_breaking,
        "show_polling": True,
        "published_at": datetime.now(tz=timezone.utc).isoformat(),
        "source_url": (row.get("source_url") or "").strip() or None,
    }


def to_draft_row(
    item: DraftCandidate,
    created_by: str,
    elite: Optional[dict] = None,
    social_media_url: Optional[str] = None,
    *,
    scraper_confidence: float = 0.0,
    auto_publish_eligible: bool = False,
) -> dict:
    published = item.published_at or datetime.now(tz=timezone.utc).isoformat()
    try:
        hhmm = datetime.fromisoformat(published.replace("Z", "+00:00")).strftime("%H:%M")
    except ValueError:
        hhmm = "--:--"
    raw_plain = normalize_text(item.body) or "Kaynak govdesi feed içinde bulunamadi."
    raw = (
        f"[{normalize_text(item.source)} - {hhmm}] {normalize_text(item.title)}\n"
        f"Kaynak: {item.link}\n"
        f"Tarih: {published}\n"
        f"\nHaberin Asli (Ham Govde):\n{raw_plain}\n"
    )
    base = {
        "raw_input": normalize_text(raw),
        "raw_content": raw_plain,
        "published_at": published,
        "source_label": normalize_text(item.source),
        "source_url": item.link.strip(),
        "raw_image_url": (item.image_url or "").strip() or None,
        "category": item.category,
        "created_by": created_by,
    }
    if elite and elite.get("body"):
        iq = normalize_text(str(elite.get("imageSearchQuery", "")).strip())
        img: Optional[str] = None
        if iq:
            img = pick_stock_image_url(iq) or f"https://source.unsplash.com/1600x900/?{quote(iq)}"
        ai_u = (item.ai_image_url or "").strip()
        if not img and ai_u:
            img = normalize_text(ai_u)
        raw_u = (item.image_url or "").strip()
        if not img and raw_u:
            img = normalize_text(raw_u)
        base["image_url"] = img if img else None
        base["editorial_title"] = normalize_text(str(elite.get("title", "")).strip())
        base["editorial_summary"] = normalize_text(str(elite.get("summary", "")).strip()) or None
        base["app_summary"] = normalize_text(str(elite.get("appSummary", elite.get("summary", ""))).strip()) or None
        base["social_headline"] = normalize_text(str(elite.get("socialHeadline", elite.get("title", ""))).strip()) or None
        eb = normalize_text(str(elite.get("body", "")).strip())
        base["editorial_body"] = eb
        base["editorial_content"] = eb
        base["social_media_url"] = social_media_url
        base["image_alternatives_json"] = elite.get("imageAlternatives") or None
        base["status"] = "ready"
        ah, sh = heuristic_pirlanta_fields(base.get("editorial_title") or normalize_text(item.title), raw_plain)
        if not (base.get("app_summary") or "").strip():
            base["app_summary"] = ah
        if not (base.get("social_headline") or "").strip():
            base["social_headline"] = sh
        return _attach_scraper_telemetry(base, scraper_confidence, auto_publish_eligible)
    if elite and elite.get("light_only"):
        tit = normalize_text(str(elite.get("title", "")).strip()) or normalize_text(item.title)
        app_s = normalize_text(str(elite.get("appSummary", "")).strip())
        soc = normalize_text(str(elite.get("socialHeadline", "")).strip())
        base["image_url"] = normalize_text(item.image_url) if (item.image_url or "").strip() else None
        base["editorial_title"] = tit
        base["editorial_summary"] = app_s
        base["app_summary"] = app_s
        base["social_headline"] = soc
        base["editorial_body"] = None
        base["editorial_content"] = app_s
        base["social_media_url"] = social_media_url
        base["image_alternatives_json"] = None
        base["status"] = "ready"
        return _attach_scraper_telemetry(base, scraper_confidence, auto_publish_eligible)
    app_h, soc_h = heuristic_pirlanta_fields(normalize_text(item.title), raw_plain)
    base["editorial_title"] = None
    base["editorial_summary"] = app_h
    base["app_summary"] = app_h
    base["social_headline"] = soc_h
    base["editorial_body"] = None
    base["editorial_content"] = None
    base["social_media_url"] = None
    base["image_url"] = normalize_text(item.image_url) if (item.image_url or "").strip() else None
    base["image_alternatives_json"] = None
    base["status"] = "awaiting_edit"
    return _attach_scraper_telemetry(base, scraper_confidence, auto_publish_eligible)


def main() -> int:
    try_load_dotenv()
    if sys.platform == "win32":
        try:
            sys.stdout.reconfigure(encoding="utf-8", errors="replace")
            sys.stderr.reconfigure(encoding="utf-8", errors="replace")
        except Exception:
            pass
    parser = argparse.ArgumentParser(description="Fetch news and push to Supabase news_drafts")
    parser.add_argument("--dry-run", action="store_true", help="Do not insert, only print")
    parser.add_argument("--limit", type=int, default=32, help="Max total inserted candidates")
    args = parser.parse_args()

    supabase_url = read_env("SUPABASE_URL")
    service_key = read_env("SUPABASE_SERVICE_ROLE_KEY")
    created_by = read_env("SCRAPER_CREATED_BY_USER_ID")
    max_per_source = int(os.getenv("MAX_ITEMS_PER_SOURCE", "24"))

    resolved_supabase_url = resolve_supabase_base_url(supabase_url, service_key)
    client = SupabaseClient(resolved_supabase_url, service_key)
    client.validate_created_by(created_by)
    if not client.auth_user_exists(created_by):
        print(
            "[warn] SCRAPER_CREATED_BY_USER_ID auth.users içinde bulunamadı. "
            "Yine de public.users FK üzerinden insert denenecek."
        )

    try:
        retention_h = int(os.getenv("SCRAPER_DRAFT_RETENTION_HOURS", "48").strip() or "48")
    except ValueError:
        retention_h = 48
    retention_h = max(6, min(168, retention_h))
    client.delete_stale_unpublished_drafts(retention_h)

    sources = parse_sources()
    cat_filter = os.getenv("SCRAPER_CATEGORY_FILTER", "").strip().lower()
    if cat_filter:
        filtered = [s for s in sources if s.category == cat_filter]
        if not filtered:
            print(
                f"[warn] SCRAPER_CATEGORY_FILTER={cat_filter!r}: eşleşen kaynak yok. "
                "NEWS_SOURCES_JSON veya DEFAULT_SOURCES içinde bu kategoride RSS tanımlayın."
            )
        else:
            sources = filtered
            print(f"[ok] Dikey filtre: {cat_filter} ({len(sources)} kaynak)")
    all_items: List[DraftCandidate] = []
    for src in sources:
        try:
            items = fetch_source(src, max_items=max_per_source)
            print(f"[ok] {src.name}: {len(items)} haber")
            all_items.extend(items)
            time.sleep(0.35)
        except Exception as exc:
            print(f"[warn] {src.name}: {exc}")

    now = datetime.now(tz=timezone.utc)
    window_h = recent_window_hours()
    print(f"[ok] Tazelik penceresi: son {window_h} saat (UTC şimdi = {now.isoformat(timespec='seconds')})")
    fresh_items: List[DraftCandidate] = []
    allow_undated = os.getenv("SCRAPER_ALLOW_UNDATED_ITEMS", "1").strip() == "1"
    for it in all_items:
        eff_pub = it.published_at
        if not eff_pub:
            if not allow_undated:
                continue
            eff_pub = now.isoformat()
        try:
            dt = datetime.fromisoformat(eff_pub.replace("Z", "+00:00"))
            age_h = (now - dt.astimezone(timezone.utc)).total_seconds() / 3600
            if age_h <= window_h:
                if it.published_at:
                    fresh_items.append(it)
                else:
                    fresh_items.append(
                        DraftCandidate(
                            source=it.source,
                            title=it.title,
                            link=it.link,
                            body=it.body,
                            category=it.category,
                            published_at=eff_pub,
                            image_url=it.image_url,
                            ai_title=it.ai_title,
                            ai_summary=it.ai_summary,
                            ai_body=it.ai_body,
                            ai_image_url=it.ai_image_url,
                        )
                    )
        except ValueError:
            fresh_items.append(it)

    fresh_items = sort_candidates_published_desc(fresh_items)
    uniq_items = uniq_by_link(fresh_items)[: max(args.limit, 1)]

    fetch_article = os.getenv("SCRAPER_FETCH_ARTICLE", "1").strip() == "1"
    max_article_fetch = int(os.getenv("SCRAPER_MAX_ARTICLE_FETCH", "80"))
    fetch_left = max_article_fetch
    enriched: List[DraftCandidate] = []
    for it in uniq_items:
        cand = it
        if fetch_article and fetch_left > 0 and it.link:
            fetch_left -= 1
            ext_body, ext_img = fetch_article_extras(it.link)
            nb = merge_longest_body(cand.body, ext_body)
            if len(nb) > len(normalize_text(cand.body).strip()):
                cand = DraftCandidate(
                    source=cand.source,
                    title=cand.title,
                    link=cand.link,
                    body=nb,
                    category=cand.category,
                    published_at=cand.published_at,
                    image_url=cand.image_url or ext_img,
                )
            elif ext_img and not cand.image_url:
                cand = DraftCandidate(
                    source=cand.source,
                    title=cand.title,
                    link=cand.link,
                    body=cand.body,
                    category=cand.category,
                    published_at=cand.published_at,
                    image_url=ext_img,
                )
        enriched.append(cand)

    openai_key = os.getenv("OPENAI_API_KEY", "").strip()
    auto_ai = os.getenv("SCRAPER_AUTO_AI", "1").strip() != "0"
    skip_elite = os.getenv("SCRAPER_SKIP_ELITE_OPENAI", "1").strip() == "1"

    seen_urls, seen_titles = client.fetch_existing_draft_norms()
    rows: List[dict] = []
    social_rows: List[dict] = []
    watch_meta: List[dict] = []
    auto_pub_env = os.getenv("SCRAPER_AUTO_PUBLISH", "0").strip() == "1"
    night_ok = night_watch_window_active() if auto_pub_env else False
    try:
        conf_hi = float(os.getenv("SCRAPER_AUTO_PUBLISH_MIN_CONF", "0.72") or "0.72")
    except ValueError:
        conf_hi = 0.72
    try:
        conf_lo = float(os.getenv("SCRAPER_AUTO_PUBLISH_FLASH_MIN_CONF", "0.38") or "0.38")
    except ValueError:
        conf_lo = 0.38

    for cand in enriched:
        url_norm = normalize_text((cand.link or "").strip()).lower()
        title_norm = normalize_text((cand.title or "").strip()).lower()
        # URL tekrarı: merge_news_draft_row upsert — asla atlama. Yalnızca URL yokken başlık mükerrerini atla.
        if (not url_norm) and title_norm and title_norm in seen_titles:
            continue
        is_fresh_merge = bool(
            (url_norm and url_norm not in seen_urls)
            or ((not url_norm) and title_norm and title_norm not in seen_titles)
        )
        raw_plain = normalize_text(cand.body) or ""
        elite: Optional[dict] = None
        work = cand
        if auto_ai and openai_key:
            elite = elite_two_sentence_openai(openai_key, raw_plain, cand.title, cand.source)
            if elite:
                print(f"[ai] elite ozet: {cand.link[:64]}…")
            else:
                lite = pirlanta_light_openai(openai_key, raw_plain, cand.title, cand.source)
                if lite:
                    elite = lite
                    print(f"[ai] pirlanta-light: {cand.link[:64]}…")
                else:
                    print(f"[ai] awaiting_edit (ozet uretilemedi): {cand.link[:64]}…")
        elif openai_key and not skip_elite:
            work = ensure_turkish_elite_draft(cand, openai_key)
            b = normalize_text((work.ai_body or "").strip())
            if b and not editorial_looks_like_verbatim(raw_plain, b):
                elite = {
                    "title": normalize_text((work.ai_title or work.title).strip()),
                    "summary": normalize_text((work.ai_summary or "").strip()),
                    "body": b,
                    "imageSearchQuery": "",
                }
        if elite and elite.get("body") and not elite.get("light_only"):
            conf = 1.0
        elif elite and elite.get("light_only"):
            conf = 0.78
        else:
            conf = 0.44

        flash = is_flash_title(work.title)
        eligible = bool(
            auto_pub_env
            and night_ok
            and is_fresh_merge
            and ((conf >= conf_hi) or (flash and conf >= conf_lo))
        )

        ed_for_insight = ""
        if elite and elite.get("body"):
            ed_for_insight = normalize_text(str(elite.get("body", "")).strip())
        elif elite and elite.get("light_only"):
            ed_for_insight = normalize_text(str(elite.get("appSummary", "")).strip())

        insight = build_insight_caption(
            raw_input=raw_plain,
            editorial_content=ed_for_insight,
            editorial_title=(
                normalize_text(str(elite.get("title", "")).strip())
                if elite and elite.get("title")
                else normalize_text(work.title)
            ),
        )
        strip_src = short_source_for_strip(None, normalize_text(work.source), (work.link or "").strip())
        social_url: Optional[str] = None
        if elite and elite.get("body"):
            social_url = render_social_asset_for_web(
                title=sanitize_card_headline(
                    normalize_text(str(elite.get("title", "")).strip()) or normalize_text(work.title)
                ),
                summary=insight,
                background_image_url=(work.image_url or "").strip() or None,
                category=normalize_text(work.category),
                source_label=strip_src,
            )
        elif elite and elite.get("light_only"):
            social_url = render_social_asset_for_web(
                title=sanitize_card_headline(
                    normalize_text(str(elite.get("socialHeadline", "")).strip())
                    or normalize_text(str(elite.get("title", "")).strip())
                    or normalize_text(work.title)
                ),
                summary=insight,
                background_image_url=(work.image_url or "").strip() or None,
                category=normalize_text(work.category),
                source_label=strip_src,
            )
        if not social_url and (first_two_sentences(raw_plain) or insight):
            social_url = render_social_asset_for_web(
                title=sanitize_card_headline(normalize_text(work.title)),
                summary=insight,
                background_image_url=(work.image_url or "").strip() or None,
                category=normalize_text(work.category),
                source_label=strip_src,
            )
        if social_url:
            card_title = sanitize_card_headline(
                normalize_text(str(elite.get("title", "")).strip())
                if elite and elite.get("title")
                else normalize_text(work.title)
            )
            social_caption = insight
            social_rows.append(
                {
                    "news_id": None,
                    "image_url": social_url,
                    "caption": f"{card_title}\n\n{social_caption}".strip(),
                }
            )
        rows.append(
            to_draft_row(
                work,
                created_by,
                elite,
                social_media_url=social_url,
                scraper_confidence=conf,
                auto_publish_eligible=eligible,
            )
        )
        watch_meta.append({"eligible": eligible, "flash": flash})
        if url_norm:
            seen_urls.add(url_norm)
        if title_norm:
            seen_titles.add(title_norm)
        if auto_ai and openai_key:
            time.sleep(0.22)

    if not rows:
        print("[done] Haber bulunamadı.")
        return 0

    if args.dry_run:
        print(json.dumps(rows[:5], ensure_ascii=False, indent=2))
        print(f"[done] Dry-run. {len(rows)} taslak kaydı hazır (Night Watchman: SCRAPER_AUTO_PUBLISH=1 + 043 migration).")
        return 0

    if os.getenv("SCRAPER_DISABLE_DRAFT_TELEMETRY", "").strip() == "1":
        for row in rows:
            row.pop("scraper_confidence", None)
            row.pop("auto_publish_eligible", None)

    draft_ids: List[str] = []
    try:
        draft_ids = client.insert_drafts(rows)
        print(f"[social] üretim kuyruğu: {len(social_rows)}")
        client.insert_social_media_contents(social_rows)
    except RuntimeError as exc:
        # Backward compatibility: if status 'pending' is not allowed, retry with 'draft'
        msg = str(exc).lower()
        if "news_drafts_status_check" in msg or "violates check constraint" in msg:
            print("[warn] status='pending' reddedildi. 'draft' ile tekrar deneniyor.")
            for row in rows:
                row["status"] = "draft"
            draft_ids = client.insert_drafts(rows)
            print(f"[social] üretim kuyruğu: {len(social_rows)}")
            client.insert_social_media_contents(social_rows)
        else:
            raise

    if len(draft_ids) == len(rows) == len(watch_meta):
        for i, did in enumerate(draft_ids):
            did_s = (did or "").strip()
            if not did_s or not watch_meta[i].get("eligible"):
                continue
            pack = build_auto_publish_pack(rows[i], is_breaking=bool(watch_meta[i].get("flash")))
            if not pack:
                print(f"[night-watchman] atlandı (kısa gövde): {(rows[i].get('source_url') or '')[:56]}")
                continue
            ok, err = client.publish_news_from_draft_atomic(did_s, pack)
            if ok:
                print(f"[night-watchman] yayınlandı {did_s}")
            else:
                print(f"[warn] night-watchman {did_s}: {err}")
    elif auto_pub_env and night_ok:
        print("[warn] Night Watchman: merge RPC id listesi alınamadı; otomatik yayın atlandı.")

    trigger_panel_social_engine_if_configured()
    print(f"[done] {len(rows)} haber news_drafts tablosuna işlendi (merge).")
    return 0


if __name__ == "__main__":
    try:
        raise SystemExit(main())
    except KeyboardInterrupt:
        raise SystemExit(130)
    except Exception as err:
        log_error_red(f"[fatal] {err}")
        raise SystemExit(1)
