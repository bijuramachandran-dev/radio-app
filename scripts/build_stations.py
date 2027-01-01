#!/usr/bin/env python3
"""Build stations.json: the most popular radio stations that an https web page can play.

Source: https://de1.api.radio-browser.info/json/stations (with fallback servers).
Run by .github/workflows/refresh-stations.yml every week; can also be run by hand:
    python3 scripts/build_stations.py
Standard library only, so it runs anywhere Python 3.8+ is installed.
"""
import gzip
import hashlib
import json
import os
import re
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
EXTRA = OUT.parent / "extra_stations.json"  # hand-added and blocked stations


def load_extra():
    """Return (rows for hand-added stations, blocked IDs and domains). Stops on a bad entry."""
    if not EXTRA.exists():
        return [], set()
    data = json.loads(EXTRA.read_text(encoding="utf-8"))
    rows = []
    for s in data.get("stations", []):
        name, url = str(s.get("name", "")).strip(), str(s.get("url", "")).strip()
        parsed = urllib.parse.urlsplit(url)
        if not name or parsed.scheme != "https" or not parsed.hostname or parsed.username or parsed.password:
            raise SystemExit(f"extra_stations.json: each station needs a name and an https url: {s}")
        code = s.get("countrycode", "IN")
        station = {
            "stationuuid": "extra-" + hashlib.sha256(url.encode()).hexdigest()[:16],
            "name": name, "url": url, "url_resolved": url, "favicon": "",
            "country": s.get("country", "India" if code == "IN" else code), "countrycode": code,
            "state": s.get("state", ""), "tags": s.get("tags", "")[:120], "codec": "", "bitrate": 0,
            "hls": int(parsed.path.endswith(".m3u8")), "votes": 0,
            "clickcount": int(s.get("popularity", 100)), "clicktrend": 0,
            "language": s.get("language", "").lower(),
        }
        rows.append([station.get(k) for k in FIELDS])
    return rows, {str(b).strip().lower() for b in data.get("blocked", [])}


def is_blocked(s, blocked):
    hosts = [urllib.parse.urlsplit(s.get(k) or "").hostname or "" for k in ("url", "url_resolved")]
    return s.get("stationuuid") in blocked or any(h == b or h.endswith("." + b) for h in hosts for b in blocked)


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


def search_backup(stations, params):
    """Answer one of main()'s searches from the backup copy, the way the directory would."""
    found = [s for s in stations
             if s.get("lastcheckok") == 1
             and str(s.get("url_resolved", "")).startswith("https://")
             and ("language" not in params or params["language"] in str(s.get("language", "")).lower())
             and ("countrycode" not in params or s.get("countrycode") == params["countrycode"])]
    found.sort(key=lambda s: -(s.get("clickcount") or 0))
    return found[:params["limit"]]


def download(searches):
    """Run the searches on the directory, or on the backup if no server answers.

    Returns (one result list per search, date of the backup or None). The backup is the file
    named by the STATIONS_BACKUP environment variable.
    """
    try:
        if os.environ.get("STATIONS_TEST_BACKUP") == "true":
            raise SystemExit("Testing the backup: not contacting the directory.")
        return [fetch("/json/stations/search?" + urllib.parse.urlencode(
            {**p, "is_https": "true", "hidebroken": "true", "order": "clickcount", "reverse": "true"}))
            for p in searches], None
    except SystemExit as e:
        backup = Path(os.environ.get("STATIONS_BACKUP") or "")
        if not backup.is_file():
            raise
        print(f"{e}\nUsing the backup {backup.name}", file=sys.stderr)
        with gzip.open(backup, "rt", encoding="utf-8") as f:
            stations = json.load(f)
        date = re.search(r"\d{4}-\d{2}-\d{2}", backup.name)
        return [search_backup(stations, p) for p in searches], date.group() if date else "unknown"


def playable(s):
    """True if a browser on an https page can play this stream."""
    https = s.get("url_resolved", "").startswith("https://") or s.get("url", "").startswith("https://")
    return https and s.get("lastcheckok") == 1 and not s.get("ssl_error")


def main():
    extra_rows, blocked = load_extra()  # read first, so a typo fails fast
    searches = [{"limit": int(LIMIT * 1.3)}]  # extra, to make up for duplicates and unplayable streams
    searches += [{"language": lang, "limit": 5000} for lang in INDIAN_LANGUAGES]
    searches.append({"countrycode": "IN", "limit": 5000})
    print("Downloading station list…")
    (data, *more), backup_date = download(searches)
    print(f"  got {len(data)} stations")

    rows, seen = [], set()
    for s in data:
        if not playable(s) or is_blocked(s, blocked):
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
    extra = [s for result in more for s in result]
    for s in sorted(extra, key=lambda s: -(s.get("clickcount") or 0)):
        key = s.get("url_resolved") or s.get("url")
        if not playable(s) or is_blocked(s, blocked) or key in seen:
            continue
        seen.add(key)
        row = [s.get(k) for k in FIELDS]
        row[FIELDS.index("name")] = (s.get("name") or "").strip()
        row[FIELDS.index("tags")] = (s.get("tags") or "")[:120]
        rows.append(row)
    print(f"  {top} top stations + {len(rows) - top} more Indian-language stations")

    if top < 1000:  # guard: never replace a good list with a broken download
        raise SystemExit(f"Only {top} playable stations found; keeping the old file.")

    # hand-added stations go in last and replace any directory entry with the same stream
    i = FIELDS.index("url_resolved")
    mine = {r[i] for r in extra_rows}
    rows = extra_rows + [r for r in rows if r[i] not in mine]
    print(f"  {len(extra_rows)} hand-added stations, {len(blocked)} blocked entries")

    out = {
        "updated": f"{backup_date}T00:00:00Z" if backup_date else datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ"),
        "source": SERVERS[0] + "/json/stations",
        "fields": FIELDS,
        "stations": rows,
    }
    OUT.write_text(json.dumps(out, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")
    print(f"Wrote {len(rows)} stations to {OUT.name} ({OUT.stat().st_size / 1e6:.1f} MB)")
    if backup_date and os.environ.get("GITHUB_OUTPUT"):  # tells the workflow to raise an alert
        with open(os.environ["GITHUB_OUTPUT"], "a") as f:
            f.write("used_backup=true\n")


if __name__ == "__main__":
    main()
