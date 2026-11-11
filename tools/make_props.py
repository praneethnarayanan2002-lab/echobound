"""Lift painted objects out of the scene plates, so 3D moments use the game's own art.

Run from the echobound/ folder with the venv's Python:
    .venv/bin/python tools/make_props.py

Uses the same depth model as tools/make_depth.py (see that file for the download). An object
is separated from its background by depth: the bell and the lantern both hang in open air.

Writes, for each object:
  client/public/art/<name>.webp         the painting, cut out (the bell comes with its beam, chain, and clapper)
  client/public/art/<name>-depth.webp   its relief, white = near, so it can be shown as a solid thing
"""
from __future__ import annotations

from pathlib import Path

import numpy as np
import onnxruntime as ort
from PIL import Image, ImageDraw, ImageFilter

ROOT = Path(__file__).resolve().parent.parent
ART = ROOT / "client" / "public" / "art"
MODEL = ROOT / "tools" / ".cache" / "depth-anything-v2-small.onnx"
MEAN = np.array([0.485, 0.456, 0.406], dtype=np.float32)
STD = np.array([0.229, 0.224, 0.225], dtype=np.float32)
SCALE = 3  # the cutouts are enlarged so they hold up when shown large

# name -> (plate, box in plate fractions, seed point inside the object in crop fractions, depth threshold)
# The bell's box stops just short of the stone pillar beside it.
PROPS = {
    "prop_bell": ("quiet", (0.80, 0.0, 0.969, 0.47), (0.63, 0.55), 0.55),
    "prop_lantern": ("grove", (0.78, 0.2, 0.95, 0.72), (0.5, 0.6), 0.80),
}


def depth_of(session: ort.InferenceSession, img: Image.Image) -> np.ndarray:
    x = np.asarray(img.convert("RGB").resize((518, 518), Image.BICUBIC), dtype=np.float32) / 255.0
    x = ((x - MEAN) / STD).transpose(2, 0, 1)[None]
    d = session.run(None, {"pixel_values": x})[0][0]
    d = (d - d.min()) / max(1e-6, d.max() - d.min())
    return np.asarray(Image.fromarray((d * 255).astype(np.uint8)).resize(img.size, Image.BICUBIC), dtype=np.float32) / 255.0


def cut_out(session: ort.InferenceSession, name: str) -> tuple[Image.Image, Image.Image]:
    plate, box, seed, threshold = PROPS[name]
    im = Image.open(ART / f"{plate}.webp").convert("RGB")
    W, H = im.size
    crop = im.crop((int(box[0] * W), int(box[1] * H), int(box[2] * W), int(box[3] * H)))
    crop = crop.resize((crop.width * SCALE, crop.height * SCALE), Image.LANCZOS)
    depth = depth_of(session, crop)
    near = (depth > threshold).astype(np.uint8) * 255
    # Keep only the piece that contains the seed point: the object itself, not other near things.
    mask = Image.fromarray(near, "L").copy()
    ImageDraw.floodfill(mask, (int(seed[0] * crop.width), int(seed[1] * crop.height)), 128)
    solid = Image.fromarray(((np.asarray(mask) == 128) * 255).astype(np.uint8), "L")
    # Pull the edge in a touch and soften it, so no background rim comes along.
    alpha = solid.filter(ImageFilter.MinFilter(5)).filter(ImageFilter.GaussianBlur(1.4))
    out = crop.convert("RGBA")
    out.putalpha(alpha)
    bbox = alpha.point(lambda v: 255 if v > 8 else 0).getbbox()
    # Relief: the object's own depth stretched to the full range, and smoothed so it reads as a form.
    inside = np.asarray(solid) > 0
    lo, hi = depth[inside].min(), depth[inside].max()
    relief = np.where(inside, (depth - lo) / max(1e-6, hi - lo), 0.0)
    relief_img = Image.fromarray((relief * 255).astype(np.uint8), "L")
    # Carry the edge's height outward past the outline. Otherwise the rim of the sheet would
    # fall back to zero and the silhouette would tear when seen from the side.
    grown = relief_img
    for _ in range(8):
        grown = grown.filter(ImageFilter.MaxFilter(15))
    relief_img = Image.composite(relief_img, grown, solid).filter(ImageFilter.GaussianBlur(4))
    return out.crop(bbox), relief_img.crop(bbox).resize((256, round(256 * (bbox[3] - bbox[1]) / (bbox[2] - bbox[0]))), Image.BICUBIC)


def main() -> None:
    if not MODEL.exists():
        raise SystemExit(f"Depth model missing: {MODEL}\nSee tools/make_depth.py for the download command.")
    session = ort.InferenceSession(str(MODEL), providers=["CPUExecutionProvider"])
    for name in PROPS:
        img, relief = cut_out(session, name)
        img.save(ART / f"{name}.webp", "WEBP", quality=92)
        relief.save(ART / f"{name}-depth.webp", "WEBP", quality=90)
        print(f"{name:13s} {img.size}  {(ART / (name + '.webp')).stat().st_size // 1024} KB")


if __name__ == "__main__":
    main()
