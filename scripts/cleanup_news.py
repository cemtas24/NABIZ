"""
Daily cleanup for Nabiz Elite.

- public.news: delete rows older than 24 hours
- news_drafts: delete rows older than 24 hours
- social_media_contents: delete rows older than 24 hours
- local generated-social files: delete older than 24 hours

Usage:
  py scripts/cleanup_news.py
  py scripts/cleanup_news.py --watch --interval-hours 24
"""

from __future__ import annotations

import argparse
import os
import time
from datetime import datetime, timedelta, timezone
from pathlib import Path

import requests


def load_dotenv() -> None:
    roots = [
        Path(__file__).resolve().parent.parent / ".env",
        Path(__file__).resolve().parent.parent / "arena-dashboard" / ".env",
    ]
    for p in roots:
        if not p.is_file():
            continue
        for line in p.read_text(encoding="utf-8").splitlines():
            line = line.strip()
            if not line or line.startswith("#") or "=" not in line:
                continue
            key, _, val = line.partition("=")
            k = key.strip()
            if k and k not in os.environ:
                os.environ[k] = val.strip().strip('"').strip("'")


def delete_older_than_24h(base: str, key: str) -> int:
    threshold = (datetime.now(timezone.utc) - timedelta(hours=24)).isoformat()
    url = f"{base}/rest/v1/news?published_at=lt.{threshold}"
    r = requests.delete(
        url,
        headers={
            "apikey": key,
            "Authorization": f"Bearer {key}",
            "Prefer": "return=representation",
        },
        timeout=60,
    )
    r.raise_for_status()
    try:
        rows = r.json()
        return len(rows) if isinstance(rows, list) else 0
    except Exception:
        return 0


def delete_old_drafts(base: str, key: str) -> int:
    """Taslaklar: son 24 saatten eski kayıtlar (UTC rolling)."""
    threshold = (datetime.now(timezone.utc) - timedelta(hours=24)).isoformat()
    url = f"{base}/rest/v1/news_drafts?created_at=lt.{threshold}"
    r = requests.delete(
        url,
        headers={
            "apikey": key,
            "Authorization": f"Bearer {key}",
            "Prefer": "return=representation",
        },
        timeout=60,
    )
    r.raise_for_status()
    try:
        rows = r.json()
        return len(rows) if isinstance(rows, list) else 0
    except Exception:
        return 0


def delete_old_social_media(base: str, key: str) -> int:
    threshold = (datetime.now(timezone.utc) - timedelta(hours=24)).isoformat()
    url = f"{base}/rest/v1/social_media_contents?created_at=lt.{threshold}"
    r = requests.delete(
        url,
        headers={
            "apikey": key,
            "Authorization": f"Bearer {key}",
            "Prefer": "return=representation",
        },
        timeout=60,
    )
    if r.status_code == 404:
        return 0
    r.raise_for_status()
    try:
        rows = r.json()
        return len(rows) if isinstance(rows, list) else 0
    except Exception:
        return 0


def purge_local_social_files() -> int:
    root = Path(__file__).resolve().parent.parent / "arena-dashboard" / "public" / "generated-social"
    if not root.exists():
        return 0
    threshold = datetime.now(timezone.utc) - timedelta(hours=24)
    deleted = 0
    for f in root.glob("*"):
        if not f.is_file():
            continue
        mtime = datetime.fromtimestamp(f.stat().st_mtime, tz=timezone.utc)
        if mtime < threshold:
            try:
                f.unlink()
                deleted += 1
            except OSError:
                pass
    return deleted


def run_once() -> None:
    load_dotenv()
    base = os.getenv("SUPABASE_URL", "").strip().rstrip("/")
    key = os.getenv("SUPABASE_SERVICE_ROLE_KEY", "").strip()
    if not base or not key:
        raise RuntimeError("SUPABASE_URL / SUPABASE_SERVICE_ROLE_KEY missing")

    news_deleted = delete_older_than_24h(base, key)
    drafts_deleted = delete_old_drafts(base, key)
    social_deleted = delete_old_social_media(base, key)
    local_deleted = purge_local_social_files()
    print(
        f"[cleanup] news<24h={news_deleted}, drafts<24h={drafts_deleted}, "
        f"social<24h={social_deleted}, local_social_files<24h={local_deleted}"
    )


def main() -> int:
    parser = argparse.ArgumentParser()
    parser.add_argument("--watch", action="store_true")
    parser.add_argument("--midnight", action="store_true")
    parser.add_argument("--interval-hours", type=float, default=24.0)
    args = parser.parse_args()

    if not args.watch:
        run_once()
        return 0

    interval = max(int(args.interval_hours * 3600), 300)
    while True:
        try:
            run_once()
        except Exception as exc:
            print(f"[cleanup-warn] {exc}")
        if args.midnight:
            now_local = datetime.now()
            next_midnight = (now_local + timedelta(days=1)).replace(hour=0, minute=0, second=0, microsecond=0)
            wait_s = max(int((next_midnight - now_local).total_seconds()), 60)
            time.sleep(wait_s)
        else:
            time.sleep(interval)


if __name__ == "__main__":
    raise SystemExit(main())
