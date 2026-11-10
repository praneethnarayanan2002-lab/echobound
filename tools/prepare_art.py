"""Turn the blueprint's concept art into game-ready plates and UI art.

Run from the echobound/ folder with the venv's Python:
    .venv/bin/python tools/prepare_art.py [path/to/assets/echobound]

Dev-only tool. Needs Pillow (`pip install -r tools/requirements-art.txt`).
Outputs WebP files into client/public/art/. Safe to re-run.
"""
from __future__ import annotations

import sys
from pathlib import Path

import json

from PIL import Image, ImageEnhance, ImageFilter

ROOT = Path(__file__).resolve().parent.parent
SRC = Path(sys.argv[1]) if len(sys.argv) > 1 else ROOT.parent / "assets" / "echobound"
OUT = ROOT / "client" / "public" / "art"

# Scene panels inside world.png, cropped above the baked-in label plaques.
PANELS = {
    "station": (0, 0, 830, 412),
    "bridge": (836, 0, 1672, 412),
    "tower": (0, 472, 830, 884),
    "bell": (836, 472, 1672, 884),
}

# Small UI illustrations inside gameplay-v2.png (x0, y0, x1, y1).
UI_ART = {
    "card_little_lantern": (40, 500, 190, 680),
    "card_night_window": (212, 500, 362, 680),
    "card_river_letter": (384, 500, 534, 680),
    "journey_dawn": (1122, 150, 1654, 470),
    "mile_grove": (1144, 540, 1290, 706),
    "mile_bridge": (1312, 540, 1462, 706),
    "mile_tower": (1484, 540, 1632, 706),
}


def upscale(img: Image.Image, factor: float) -> Image.Image:
    """Lanczos upscale with a light unsharp pass. Painted art tolerates this well."""
    w, h = img.size
    big = img.resize((round(w * factor), round(h * factor)), Image.LANCZOS)
    return big.filter(ImageFilter.UnsharpMask(radius=1.6, percent=55, threshold=2))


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
    world = Image.open(SRC / "world.png").convert("RGB")
    for name, box in PANELS.items():
        plate = upscale(world.crop(box), 2.0)
        save(plate, name)
        lights[name] = detect_lights(plate)

    cover = Image.open(SRC / "cover.png").convert("RGB")
    save(cover, "cover", quality=90)
    # The painted title lettering is cream too; it is not a light source.
    lights["cover"] = detect_lights(cover, exclude=(0.03, 0.06, 0.66, 0.38), limit=150)

    # Lantern Grove has no panel of its own. Its far backdrop is a soft enlargement of the
    # cover's dusk sky and treeline; the grove itself is crisp silhouette layers in front.
    grove = cover.crop((0, 300, 300, 500)).resize((1620, 1080), Image.LANCZOS).filter(ImageFilter.GaussianBlur(10))
    grove = ImageEnhance.Color(grove).enhance(1.15)
    save(grove, "grove_back", quality=80)

    ui = Image.open(SRC / "gameplay-v2.png").convert("RGB")
    for name, box in UI_ART.items():
        save(ui.crop(box), name, quality=92)

    lights["grove_back"] = []
    target = ROOT / "client" / "src" / "scene" / "lights.generated.json"
    target.write_text(json.dumps(lights, separators=(",", ":")) + "\n")
    print("lights:", {k: len(v) for k, v in lights.items()}, "->", target.relative_to(ROOT))


if __name__ == "__main__":
    main()
