#!/usr/bin/env python3
"""Save small copies of station logos into icons/stations/: the most popular stations
worldwide, plus every station in India.

The app shows only these saved copies and never loads a logo from another server.
Run by .github/workflows/fetch-station-logos.yml (by hand), not on your own computer,
because it contacts every logo address in the list. Needs Pillow.

A logo that is already saved is kept and not downloaded again. To replace or remove
one, delete its .webp file (and, to remove it for good, add its ID to blocked.txt).
"""
import io
import json
import re
import time
import urllib.request
import warnings
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

from PIL import Image

WANTED = 1000              # popular logos to keep; India's are added on top
SIZE = 96                  # pixels, square
MAX_BYTES = 3_000_000      # skip larger downloads
FORMATS = ["PNG", "JPEG", "GIF", "WEBP", "ICO", "BMP"]  # SVG and anything else is skipped
ROOT = Path(__file__).resolve().parent.parent
OUT = ROOT / "icons" / "stations"
UUID = re.compile(r"[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}")  # IDs become file names
Image.MAX_IMAGE_PIXELS = 16_000_000
warnings.simplefilter("error", Image.DecompressionBombWarning)


def download(url):
    req = urllib.request.Request(url, headers={"User-Agent": "radio-app-logo-fetch/1.0"})
    with urllib.request.urlopen(req, timeout=10) as r:
        data, deadline = b"", time.monotonic() + 20
        while chunk := r.read1(65536):
            data += chunk
            if len(data) > MAX_BYTES or time.monotonic() > deadline:
                raise ValueError("too large or too slow")
    return data


def save(station):
    """Download one logo and redraw it as a new WebP file. True on success."""
    uuid, url = station
    try:
        if not url.startswith(("https://", "http://")):
            return False
        with Image.open(io.BytesIO(download(url)), formats=FORMATS) as src:
            img = src.convert("RGBA")
        img.thumbnail((SIZE, SIZE), Image.LANCZOS)
        clean = Image.new("RGBA", (SIZE, SIZE))  # a fresh image carries no metadata
        clean.paste(img, ((SIZE - img.width) // 2, (SIZE - img.height) // 2))
        clean.save(OUT / f"{uuid}.webp", "WEBP", quality=80, method=6)
        return True
    except Exception:  # any bad logo just means the station shows initials
        return False


def main():
    data = json.loads((ROOT / "stations.json").read_text(encoding="utf-8"))
    stations = [dict(zip(data["fields"], row)) for row in data["stations"]]
    stations.sort(key=lambda s: -(s.get("clickcount") or 0))
    OUT.mkdir(parents=True, exist_ok=True)
    blocked_file = OUT / "blocked.txt"
    blocked = set(blocked_file.read_text().split()) if blocked_file.exists() else set()
    for uuid in blocked:
        if UUID.fullmatch(uuid):
            (OUT / f"{uuid}.webp").unlink(missing_ok=True)

    have = {p.stem for p in OUT.glob("*.webp")}
    usable = [s for s in stations
              if s.get("favicon") and UUID.fullmatch(s.get("stationuuid") or "")
              and s["stationuuid"] not in blocked]

    def fetch(group, limit):
        """Save logos for the stations in group that lack one, until limit are saved in all."""
        todo = [(s["stationuuid"], s["favicon"]) for s in group if s["stationuuid"] not in have]
        with ThreadPoolExecutor(16) as pool:
            while todo and len(have) < limit:
                batch = todo[:int(min(limit - len(have), 100))]
                todo = todo[len(batch):]
                have.update(s[0] for s, ok in zip(batch, pool.map(save, batch)) if ok)
                print(f"{len(have)} logos saved", flush=True)

    fetch(usable, WANTED)
    india = [s for s in usable if s.get("countrycode") == "IN"]
    fetch(india, float("inf"))
    print(f"India: {sum(s['stationuuid'] in have for s in india)} of {len(india)} listed logos saved")

    (OUT / "index.json").write_text(json.dumps(sorted(have), separators=(",", ":")), encoding="utf-8")


if __name__ == "__main__":
    main()
