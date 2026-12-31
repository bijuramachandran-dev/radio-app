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
BLOCKLIST = Path(__file__).resolve().parent.parent / "station-blocklist.json"


def load_blocklist():
    try:
        data = json.loads(BLOCKLIST.read_text(encoding="utf-8"))
    except FileNotFoundError:
        data = {}
    uuids = set(data.get("stationuuids", []))
    domains = {str(x).lower().removeprefix("www.") for x in data.get("domains", [])}
    return uuids, domains


def blocked(s, uuids, domains):
    if s.get("stationuuid") in uuids:
        return True
    for value in (s.get("url", ""), s.get("url_resolved", ""), s.get("favicon", "")):
        try:
            host = urllib.parse.urlparse(value).hostname or ""
        except ValueError:
            host = ""
        host = host.lower().removeprefix("www.")
        if any(host == domain or host.endswith("." + domain) for domain in domains):
            return True
    return False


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


def security_reason(s, blocked_uuids, blocked_domains):
    """Return a rejection reason, or None when the station passes basic safety checks."""
    if blocked(s, blocked_uuids, blocked_domains):
        return "blocklist"

    # Use Radio Browser's resolved URL: this is the address the player is expected to use.
    value = s.get("url_resolved") or s.get("url") or ""
    try:
        parsed = urllib.parse.urlsplit(value)
        host = (parsed.hostname or "").lower().rstrip(".")
        _ = parsed.port  # force validation of malformed ports
    except ValueError:
        return "malformed URL"

    if parsed.scheme != "https" or not host:
        return "not HTTPS or missing hostname"
    if parsed.username or parsed.password:
        return "embedded URL credentials"
    if host in {"localhost", "127.0.0.1", "::1"} or host.endswith((".local", ".internal", ".localhost")):
        return "local or private hostname"
    if host.startswith("xn--") or ".xn--" in host:
        return "punycode hostname requires manual review"

    # URL shorteners obscure the real destination and are not suitable as stream URLs.
    shorteners = {
        "bit.ly", "tinyurl.com", "t.co", "goo.gl", "ow.ly",
        "is.gd", "buff.ly", "cutt.ly", "rb.gy", "rebrand.ly",
    }
    if any(host == domain or host.endswith("." + domain) for domain in shorteners):
        return "URL shortener"

    if s.get("lastcheckok") != 1 or s.get("ssl_error"):
        return "stream health or TLS check failed"
    return None


def playable(s):
    """Compatibility helper: station must expose an HTTPS stream that passed Radio Browser checks."""
    return bool((s.get("url_resolved") or s.get("url") or "").startswith("https://")
                and s.get("lastcheckok") == 1 and not s.get("ssl_error"))


def main():
    params = urllib.parse.urlencode({
        "is_https": "true", "hidebroken": "true",
        "order": "clickcount", "reverse": "true",
        "limit": int(LIMIT * 1.3),  # extra, to make up for duplicates and unplayable streams
    })
    blocked_uuids, blocked_domains = load_blocklist()
    print(f"Loaded station blocklist: {len(blocked_uuids)} UUIDs, {len(blocked_domains)} domains")
    print("Downloading station list…")
    data = fetch("/json/stations/search?" + params)
    print(f"  got {len(data)} stations")

    rows, seen = [], set()
    rejected = {}
    for s in data:
        reason = security_reason(s, blocked_uuids, blocked_domains)
        if reason:
            rejected[reason] = rejected.get(reason, 0) + 1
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
        reason = security_reason(s, blocked_uuids, blocked_domains)
        if reason:
            rejected[reason] = rejected.get(reason, 0) + 1
            continue
        if key in seen:
            continue
        seen.add(key)
        row = [s.get(k) for k in FIELDS]
        row[FIELDS.index("name")] = (s.get("name") or "").strip()
        row[FIELDS.index("tags")] = (s.get("tags") or "")[:120]
        rows.append(row)
    print(f"  {top} top stations + {len(rows) - top} more Indian-language stations")
    print(f"Security filter rejected {sum(rejected.values())} records: {rejected}")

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
