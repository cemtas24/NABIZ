"""
Auto Pilot (Nabiz)
------------------
Her 24 saatte bir:
1) clean_news_drafts.py -> eski taslak çöplerini temizler
2) news_scraper.py      -> taze haberleri içeri çeker

Usage:
  py scripts/auto_pilot.py
  py scripts/auto_pilot.py --interval-hours 24 --limit 60
"""

from __future__ import annotations

import argparse
import subprocess
import sys
import time
from pathlib import Path


def run_cmd(args: list[str]) -> int:
    proc = subprocess.run(args, capture_output=True, text=True)
    out = (proc.stdout or "").strip()
    err = (proc.stderr or "").strip()
    if out:
        print(out)
    if err:
        print(err, file=sys.stderr)
    return int(proc.returncode or 0)


def main() -> int:
    parser = argparse.ArgumentParser(description="Auto clean + scrape loop")
    parser.add_argument("--interval-hours", type=float, default=24.0, help="Loop interval in hours")
    parser.add_argument("--limit", type=int, default=40, help="news_scraper.py --limit")
    args = parser.parse_args()

    root = Path(__file__).resolve().parent
    clean_py = root / "clean_news_drafts.py"
    scraper_py = root / "news_scraper.py"
    if not clean_py.is_file() or not scraper_py.is_file():
        print("[fatal] clean_news_drafts.py veya news_scraper.py bulunamadı.", file=sys.stderr)
        return 1

    interval_s = max(int(args.interval_hours * 3600), 60)
    limit = max(int(args.limit), 1)

    while True:
        print("[auto-pilot] clean_news_drafts.py başlıyor...")
        c1 = run_cmd(["py", str(clean_py)])
        if c1 != 0:
            print(f"[warn] clean_news_drafts.py exit={c1}", file=sys.stderr)

        print("[auto-pilot] news_scraper.py başlıyor...")
        c2 = run_cmd(["py", str(scraper_py), "--limit", str(limit)])
        if c2 != 0:
            print(f"[warn] news_scraper.py exit={c2}", file=sys.stderr)

        print(f"[auto-pilot] uyku: {interval_s}s")
        time.sleep(interval_s)


if __name__ == "__main__":
    raise SystemExit(main())

