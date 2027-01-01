#!/usr/bin/env python3
"""Save a compressed copy of the whole radio-browser directory, as a backup.

Used by .github/workflows/refresh-stations.yml, which stores it under the repository's
Releases page. Writes the file named on the command line.
"""
import gzip
import json
import sys

from build_stations import fetch


def main():
    # the server returns at most 100,000 per request, so ask in pages
    found, offset, page = {}, 0, 50_000
    while True:
        batch = fetch(f"/json/stations?hidebroken=false&limit={page}&offset={offset}")
        found.update((s["stationuuid"], s) for s in batch)
        if len(batch) < page:
            break
        offset += page
    stations = list(found.values())
    if len(stations) < 50_000:  # guard: never save a broken download as a backup
        raise SystemExit(f"Only {len(stations)} stations received; no backup made.")
    with gzip.open(sys.argv[1], "wt", encoding="utf-8") as f:
        json.dump(stations, f, ensure_ascii=False, separators=(",", ":"))
    print(f"Backed up {len(stations)} stations")


if __name__ == "__main__":
    main()
