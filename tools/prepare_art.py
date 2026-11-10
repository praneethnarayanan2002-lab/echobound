"""Import the Echobound art pack into the game: scene plates, character sprites, the
title logo, and the detected light positions.

Run from the echobound/ folder with the venv's Python:
    .venv/bin/python tools/prepare_art.py [path/to/Echobound_Art]

Dev-only tool. Needs Pillow (`pip install -r tools/requirements-art.txt`).
Outputs WebP files into client/public/art/. Safe to re-run.
"""
from __future__ import annotations

import sys
from pathlib import Path

import json

from PIL import Image

ROOT = Path(__file__).resolve().parent.parent
# The website art pack: one painted background per story node, character sprites, the title logo.
ART = Path(sys.argv[1]) if len(sys.argv) > 1 else ROOT.parent / "Echobound_Art"
# The original concept boards: the cover painting and the small UI illustrations.
LEGACY = ROOT.parent / "assets" / "echobound"
OUT = ROOT / "client" / "public" / "art"

# Game plate id -> file name in the art pack.
PLATES = {
    "station": "silent-station",
    "grove": "lantern-grove",
    "bridge": "echo-bridge",
    "tower": "glass-tower",
    "bell": "heart-of-the-bell",
    "restore": "the-remembered-song",
    "remix": "a-song-no-one-has-heard",
    "quiet": "the-gentle-morning",
}

CHARACTERS = {
    "char_traveler": "traveler",
    "char_conductor": "station-conductor",
    "char_keeper": "tower-keeper",
    "char_moth": "lantern-moth",
}

# Small UI illustrations inside the original gameplay concept board (x0, y0, x1, y1).
UI_ART = {
    "card_little_lantern": (40, 500, 190, 680),
    "card_night_window": (212, 500, 362, 680),
    "card_river_letter": (384, 500, 534, 680),
}


def save(img: Image.Image, name: str, quality: int = 86) -> None:
    OUT.mkdir(parents=True, exist_ok=True)
    path = OUT / f"{name}.webp"
    img.save(path, "WEBP", quality=quality, method=6)
    print(f"{name:24s} {img.size[0]}x{img.size[1]}  {path.stat().st_size // 1024} KB")


def detect_lights(img: Image.Image, exclude: tuple[float, float, float, float] | None = None, limit: int = 110) -> list[list[float]]:
    """Find warm, near-white cores (lanterns, lit windows) so the game can lay live,
    flickering glow exactly on top of the painted ones. Returns [x, y, radius] in 0..1
    (radius relative to image height), brightest and largest first."""
    w, h = img.size
    scale = 2 if w > 1200 else 1
    small = img.resize((w // scale, h // scale), Image.BILINEAR) if scale > 1 else img
    sw, sh = small.size
    px = small.load()
    seen = bytearray(sw * sh)
    out: list[tuple[int, float, float, float]] = []

    def hot(x: int, y: int) -> bool:
        r, g, b = px[x, y]
        return r > 242 and g > 205 and b < 228 and r - b > 34

    for y0 in range(sh):
        for x0 in range(sw):
            if seen[y0 * sw + x0] or not hot(x0, y0):
                continue
            stack, pts = [(x0, y0)], []
            seen[y0 * sw + x0] = 1
            while stack:
                x, y = stack.pop()
                pts.append((x, y))
                for nx, ny in ((x + 1, y), (x - 1, y), (x, y + 1), (x, y - 1)):
                    if 0 <= nx < sw and 0 <= ny < sh and not seen[ny * sw + nx] and hot(nx, ny):
                        seen[ny * sw + nx] = 1
                        stack.append((nx, ny))
            if len(pts) < 5 or len(pts) > 2600:
                continue
            cx = sum(p[0] for p in pts) / len(pts) / sw
            cy = sum(p[1] for p in pts) / len(pts) / sh
            if exclude and exclude[0] <= cx <= exclude[2] and exclude[1] <= cy <= exclude[3]:
                continue
            radius = (len(pts) / 3.14159) ** 0.5 / sh
            out.append((len(pts), cx, cy, radius))
    out.sort(reverse=True)
    return [[round(x, 4), round(y, 4), round(r, 4)] for _, x, y, r in out[:limit]]


def main() -> None:
    lights: dict[str, list[list[float]]] = {}

    # Scene plates are used at native resolution; a 960px copy serves cards and thumbnails.
    for plate, name in PLATES.items():
        img = Image.open(ART / f"{name}.webp").convert("RGB")
        save(img, plate, quality=88)
        save(img.resize((960, round(960 * img.size[1] / img.size[0])), Image.LANCZOS), f"{plate}-960", quality=82)
        lights[plate] = detect_lights(img)

    cover_src = ART / "echobound-cover.png"
    cover = Image.open(cover_src if cover_src.exists() else LEGACY / "cover.png").convert("RGB")
    save(cover, "cover", quality=90)
    # The painted title lettering is cream too; it is not a light source.
    lights["cover"] = detect_lights(cover, exclude=(0.03, 0.06, 0.66, 0.38), limit=150)

    # Character sprites and the title logo keep their transparency.
    for out_name, name in CHARACTERS.items():
        save(Image.open(ART / "characters" / f"{name}.webp").convert("RGBA"), out_name, quality=92)
    title = Image.open(ART / "echobound-title.png").convert("RGBA")
    title = title.crop(title.getbbox())
    save(title.resize((1600, round(1600 * title.size[1] / title.size[0])), Image.LANCZOS), "title", quality=92)

    ui = Image.open(LEGACY / "gameplay-v2.png").convert("RGB")
    for name, box in UI_ART.items():
        save(ui.crop(box), name, quality=92)

    target = ROOT / "client" / "src" / "scene" / "lights.generated.json"
    target.write_text(json.dumps(lights, separators=(",", ":")) + "\n")
    print("lights:", {k: len(v) for k, v in lights.items()}, "->", target.relative_to(ROOT))


if __name__ == "__main__":
    main()
