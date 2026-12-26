#!/usr/bin/env python3
"""Build stations.json: the most popular radio stations that an https web page can play.

Source: https://de1.api.radio-browser.info/json/stations (with fallback servers).
Run by .github/workflows/refresh-stations.yml every week; can also be run by hand:
    python3 scripts/build_stations.py
Standard library only, so it runs anywhere Python 3.8+ is installed.
"""
import json
import sys
import urllib.parse
import urllib.request
from datetime import datetime, timezone
from pathlib import Path

LIMIT = 10_000  # stations to keep; raise it (e.g. 60_000) to keep every playable https station
SERVERS = [
    "https://de1.api.radio-browser.info",
    "https://de2.api.radio-browser.info",
    "https://fi1.api.radio-browser.info",
]
# Columns kept per station, in this order. The page reads this list from the file.
FIELDS = ["stationuuid", "name", "url", "url_resolved", "favicon", "country", "countrycode",
          "tags", "codec", "bitrate", "hls", "votes", "clickcount", "clicktrend", "language"]
# Every playable station in these languages (or from India) is added on top of LIMIT,
# for the page's "Indian languages" tab. Names as radio-browser spells them.
INDIAN_LANGUAGES = ["hindi", "tamil", "malayalam", "telugu", "kannada", "bengali", "bangla", "marathi",
                    "punjabi", "urdu", "gujarati", "odia", "oriya", "sanskrit", "konkani", "bhojpuri",
                    "nepali", "assamese", "kashmiri", "sindhi"]
OUT = Path(__file__).resolve().parent.parent / "stations.json"


def fetch(path):
    last = None
    for base in SERVERS:
        try:
            req = urllib.request.Request(base + path, headers={"User-Agent": "radio-app-station-list/1.0"})
            with urllib.request.urlopen(req, timeout=120) as r:
                return json.load(r)
        except Exception as e:  # try the next server
            last = e
            print(f"  {base} failed: {e}", file=sys.stderr)
    raise SystemExit(f"All radio-browser servers failed: {last}")


def playable(s):
    """True if a browser on an https page can play this stream."""
    https = s.get("url_resolved", "").startswith("https://") or s.get("url", "").startswith("https://")
    return https and s.get("lastcheckok") == 1 and not s.get("ssl_error")


def main():
    params = urllib.parse.urlencode({
        "is_https": "true", "hidebroken": "true",
        "order": "clickcount", "reverse": "true",
        "limit": int(LIMIT * 1.3),  # extra, to make up for duplicates and unplayable streams
    })
    print("Downloading station list…")
    data = fetch("/json/stations/search?" + params)
    print(f"  got {len(data)} stations")

    rows, seen = [], set()
    for s in data:
        if not playable(s):
            continue
        key = s.get("url_resolved") or s.get("url")
        if key in seen:
            continue
        seen.add(key)
        row = [s.get(k) for k in FIELDS]
        row[FIELDS.index("name")] = (s.get("name") or "").strip()
        row[FIELDS.index("tags")] = (s.get("tags") or "")[:120]  # a few stations have huge tag lists
        rows.append(row)
        if len(rows) >= LIMIT:
            break

    top = len(rows)
    # add every playable Indian-language / Indian station not already in the list
    extra = []
    for lang in INDIAN_LANGUAGES:
        extra += fetch("/json/stations/search?" + urllib.parse.urlencode(
            {"language": lang, "is_https": "true", "hidebroken": "true", "order": "clickcount", "reverse": "true", "limit": 5000}))
    extra += fetch("/json/stations/search?" + urllib.parse.urlencode(
        {"countrycode": "IN", "is_https": "true", "hidebroken": "true", "order": "clickcount", "reverse": "true", "limit": 5000}))
    for s in sorted(extra, key=lambda s: -(s.get("clickcount") or 0)):
        key = s.get("url_resolved") or s.get("url")
        if not playable(s) or key in seen:
            continue
        seen.add(key)
        row = [s.get(k) for k in FIELDS]
        row[FIELDS.index("name")] = (s.get("name") or "").strip()
        row[FIELDS.index("tags")] = (s.get("tags") or "")[:120]
        rows.append(row)
    print(f"  {top} top stations + {len(rows) - top} more Indian-language stations")

    if top < 1000:  # guard: never replace a good list with a broken download
        raise SystemExit(f"Only {top} playable stations found; keeping the old file.")

    out = {
        "updated": datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ"),
        "source": SERVERS[0] + "/json/stations",
        "fields": FIELDS,
        "stations": rows,
    }
    OUT.write_text(json.dumps(out, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")
    print(f"Wrote {len(rows)} stations to {OUT.name} ({OUT.stat().st_size / 1e6:.1f} MB)")


if __name__ == "__main__":
    main()
