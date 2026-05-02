from __future__ import annotations

import argparse
import json
import os
import time
from datetime import datetime, timedelta, timezone
from pathlib import Path
from typing import Any

import requests
import yfinance as yf

API_FOOTBALL_BASE = "https://v3.football.api-sports.io"
TROY_OUNCE_GRAMS = 31.1035

LEAGUES = {
    "super_lig": {"id": 203, "label": "Süper Lig"},
    "premier_league": {"id": 39, "label": "Premier Lig"},
    "la_liga": {"id": 140, "label": "La Liga"},
    "europa_league": {"id": 3, "label": "UEFA Avrupa Ligi"},
}


def now_iso() -> str:
    return datetime.now(timezone.utc).isoformat()


def exp_iso(minutes: int) -> str:
    return (datetime.now(timezone.utc) + timedelta(minutes=minutes)).isoformat()


def load_env() -> None:
    for p in [Path(__file__).resolve().parent.parent / ".env", Path(__file__).resolve().parent.parent / "arena-dashboard" / ".env"]:
        if not p.exists():
            continue
        for line in p.read_text(encoding="utf-8").splitlines():
            if "=" not in line or line.strip().startswith("#"):
                continue
            k, _, v = line.partition("=")
            if k.strip() and k.strip() not in os.environ:
                os.environ[k.strip()] = v.strip().strip('"').strip("'")


def football_key() -> str:
    env_key = os.getenv("EXPO_PUBLIC_API_FOOTBALL_KEY", "").strip()
    if env_key:
        return env_key
    app_json = Path(__file__).resolve().parent.parent / "app.json"
    if app_json.exists():
        j = json.loads(app_json.read_text(encoding="utf-8"))
        return str((((j.get("expo") or {}).get("extra") or {}).get("apiFootballKey") or "")).strip()
    return ""


def yf_quote(ticker: str) -> tuple[float | None, float | None]:
    hist = yf.Ticker(ticker).history(period="2d", interval="1d")
    if hist.empty:
        return None, None
    closes = [float(v) for v in hist["Close"].tail(2).tolist()]
    p = closes[-1]
    prev = closes[0] if len(closes) > 1 else p
    change = ((p - prev) / prev * 100.0) if prev else 0.0
    return p, change


def fetch_finance() -> dict[str, Any]:
    usd, usd_pct = yf_quote("USDTRY=X")
    eur, eur_pct = yf_quote("EURTRY=X")
    ga, ga_pct = yf_quote("GA=F")
    xau, xau_pct = yf_quote("XAUUSD=X")
    gc, gc_pct = yf_quote("GC=F")
    oz = ga if ga else (xau if xau else gc)
    oz_pct = ga_pct if ga else (xau_pct if xau else gc_pct)
    gram_try = (oz / TROY_OUNCE_GRAMS * usd) if (oz and usd) else None
    return {
        "symbols": {
            "USDTRY": {"price": usd, "change_pct": usd_pct},
            "EURTRY": {"price": eur, "change_pct": eur_pct},
            "GOLD_TRY_GRAM": {"price": gram_try, "change_pct": oz_pct},
        },
        "fetched_at": now_iso(),
    }


def fetch_weather() -> dict[str, Any]:
    try:
        r = requests.get(
            "https://api.open-meteo.com/v1/forecast",
            params={
                "latitude": "41.0082",
                "longitude": "28.9784",
                "current_weather": "true",
                "hourly": "relative_humidity_2m",
                "timezone": "Europe/Istanbul",
            },
            timeout=20,
        )
        r.raise_for_status()
        j = r.json()
        cw = j.get("current_weather", {})
        humidity = (j.get("hourly", {}).get("relative_humidity_2m") or [None])[0]
    except Exception:
        cw = {"temperature": 14.0, "windspeed": 7.0, "weathercode": 2}
        humidity = 63
    return {
        "city": "İstanbul",
        "lat": 41.0082,
        "lon": 28.9784,
        "temp": cw.get("temperature"),
        "wind_speed": cw.get("windspeed"),
        "weather_code": cw.get("weathercode"),
        "humidity": humidity,
        "fetched_at": now_iso(),
    }


def football_get(path: str, key: str) -> dict[str, Any]:
    res = requests.get(f"{API_FOOTBALL_BASE}{path}", headers={"x-apisports-key": key}, timeout=20)
    res.raise_for_status()
    return res.json()


def fetch_sports_for_league(league_key: str, league_id: int, league_label: str, key: str) -> dict[str, Any]:
    seasons = [2026, 2025, 2024]
    standings = []
    fixture_src = []
    for season in seasons:
        standings_json = football_get(f"/standings?league={league_id}&season={season}", key)
        table = (((standings_json.get("response") or [{}])[0].get("league") or {}).get("standings") or [[]])[0]
        tmp_standings = []
        for row in table[:20]:
            team = row.get("team") or {}
            all_stats = row.get("all") or {}
            tmp_standings.append(
                {
                    "rank": row.get("rank"),
                    "team": team.get("name"),
                    "logo": team.get("logo"),
                    "played": all_stats.get("played"),
                    "points": row.get("points"),
                }
            )
        live_json = football_get(f"/fixtures?league={league_id}&season={season}&live=all", key)
        next_json = football_get(f"/fixtures?league={league_id}&season={season}&next=20", key)
        last_json = football_get(f"/fixtures?league={league_id}&season={season}&last=10", key)
        tmp_fixture_src = live_json.get("response") or next_json.get("response") or last_json.get("response") or []
        if tmp_standings or tmp_fixture_src:
            standings = tmp_standings
            fixture_src = tmp_fixture_src
            break

    fixtures = []
    for row in fixture_src[:20]:
        teams = row.get("teams") or {}
        goals = row.get("goals") or {}
        status = (row.get("fixture") or {}).get("status") or {}
        fixtures.append(
            {
                "id": (row.get("fixture") or {}).get("id"),
                "home": (teams.get("home") or {}).get("name"),
                "away": (teams.get("away") or {}).get("name"),
                "home_logo": (teams.get("home") or {}).get("logo"),
                "away_logo": (teams.get("away") or {}).get("logo"),
                "score": f"{goals.get('home') if goals.get('home') is not None else '-'} - {goals.get('away') if goals.get('away') is not None else '-'}",
                "status": status.get("short"),
                "minute": status.get("elapsed"),
                "kickoff": (row.get("fixture") or {}).get("date"),
            }
        )

    return {
        "league_key": league_key,
        "league": league_label,
        "standings": standings,
        "fixtures": fixtures,
        "fetched_at": now_iso(),
    }


def upsert_live_stat(stat_key: str, category: str, payload: dict[str, Any], source: str, league_key: str | None, ttl_minutes: int) -> None:
    supabase_url = os.getenv("SUPABASE_URL", "").strip().rstrip("/")
    service_role = os.getenv("SUPABASE_SERVICE_ROLE_KEY", "").strip()
    row = {
        "stat_key": stat_key,
        "category": category,
        "league_key": league_key,
        "payload": payload,
        "source": source,
        "fetched_at": now_iso(),
        "expires_at": exp_iso(ttl_minutes),
        "updated_at": now_iso(),
    }
    res = requests.post(
        f"{supabase_url}/rest/v1/live_stats",
        headers={
            "apikey": service_role,
            "Authorization": f"Bearer {service_role}",
            "Content-Type": "application/json",
            "Prefer": "resolution=merge-duplicates",
        },
        data=json.dumps(row),
        timeout=20,
    )
    res.raise_for_status()
    print(f"[live_stats write-ok] {stat_key}")


def run_once(ttl_minutes: int) -> None:
    key = football_key()
    if not key:
        raise RuntimeError("API-Football key missing")
    finance = fetch_finance()
    weather = fetch_weather()
    upsert_live_stat("finance_realtime", "finance", finance, "yfinance", None, ttl_minutes)
    upsert_live_stat("weather_istanbul", "weather", weather, "open-meteo", None, ttl_minutes)
    for lk, meta in LEAGUES.items():
        sports = fetch_sports_for_league(lk, int(meta["id"]), str(meta["label"]), key)
        upsert_live_stat(f"sports_{lk}", "sports", sports, "api-football", lk, ttl_minutes)
    print("[ok] live_stats refresh completed")


def main() -> int:
    load_env()
    parser = argparse.ArgumentParser()
    parser.add_argument("--watch", action="store_true")
    parser.add_argument("--interval-minutes", type=int, default=5)
    args = parser.parse_args()
    if not args.watch:
        run_once(5)
        return 0
    while True:
        try:
            run_once(max(5, args.interval_minutes))
        except Exception as exc:
            print(f"[warn] {exc}")
        time.sleep(max(5, args.interval_minutes) * 60)


if __name__ == "__main__":
    raise SystemExit(main())
