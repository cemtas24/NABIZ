"""
Tüm news_drafts satırlarını siler (Arena panelindeki bozuk taslak temizliği).

Gerekli env (news_scraper ile aynı):
  SUPABASE_URL
  SUPABASE_SERVICE_ROLE_KEY

Opsiyonel: kök .env veya arena-dashboard/.env dosyasından otomatik yükleme (python-dotenv gerekmez).
"""

from __future__ import annotations

import os
import sys
from pathlib import Path
from urllib.parse import quote

import requests


def try_load_dotenv() -> None:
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
            if key and key not in os.environ:
                os.environ[key] = val


def main() -> int:
    try_load_dotenv()
    base = os.getenv("SUPABASE_URL", "").strip().rstrip("/")
    key = os.getenv("SUPABASE_SERVICE_ROLE_KEY", "").strip()
    if not base or not key:
        print("[fatal] SUPABASE_URL ve SUPABASE_SERVICE_ROLE_KEY gerekli.", file=sys.stderr)
        return 1

    headers = {
        "apikey": key,
        "Authorization": f"Bearer {key}",
        "Prefer": "return=minimal",
    }
    # Tüm satırlar: güvenli filtre (updated_at genelde dolu)
    q = "news_drafts?updated_at=gte.1970-01-01T00:00:00Z"
    url = f"{base}/rest/v1/{q}"
    r = requests.delete(url, headers=headers, timeout=60)
    if r.status_code >= 400:
        print(f"[fatal] DELETE {r.status_code}: {r.text[:500]}", file=sys.stderr)
        return 1
    print("[done] news_drafts tablosu temizlendi.")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
