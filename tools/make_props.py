"""Lift painted objects out of the scene plates, so 3D moments use the game's own art.

Run from the echobound/ folder with the venv's Python:
    .venv/bin/python tools/make_props.py

Uses the same depth model as tools/make_depth.py (see that file for the download). An object
is separated from its background by depth: the bell and the lantern both hang in open air.

The great bell is taken from the art pack's own `props/bell.webp` when it is there (with
`props/bell-ringing.webp` as its lit state); otherwise it is lifted from a plate like the lantern.

Writes, for each object:
  client/public/art/<name>.webp         the painting, cut out (the bell comes with its beam, chain, and clapper)
  client/public/art/<name>-depth.webp   its relief, white = near, so it can be shown as a solid thing
"""
from __future__ import annotations

import json
import sys
from pathlib import Path

import numpy as np
import onnxruntime as ort
from PIL import Image, ImageDraw, ImageFilter

ROOT = Path(__file__).resolve().parent.parent
ART = ROOT / "client" / "public" / "art"
PACK = Path(sys.argv[1]) if len(sys.argv) > 1 else ROOT.parent / "Echobound_Art"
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


def painted_bell(session: ort.InferenceSession) -> bool:
    """Use the pack's own bell painting: trim it, estimate its relief, and find where it hangs from."""
    src = PACK / "props" / "bell.webp"
    if not src.exists():
        return False
    bell = Image.open(src).convert("RGBA")
    box = bell.getchannel("A").point(lambda v: 255 if v > 8 else 0).getbbox()
    bell = bell.crop(box)
    scale = 1150 / bell.height
    size = (round(bell.width * scale), 1150)
    bell = bell.resize(size, Image.LANCZOS)
    bell.save(ART / "prop_bell.webp", "WEBP", quality=92)
    lit = PACK / "props" / "bell-ringing.webp"
    if lit.exists():
        Image.open(lit).convert("RGBA").crop(box).resize(size, Image.LANCZOS).save(ART / "prop_bell_ringing.webp", "WEBP", quality=92)

    # Depth is estimated with the bell on a plain middle grey, then kept only inside its outline.
    flat = Image.new("RGB", size, (96, 92, 110))
    flat.paste(bell, (0, 0), bell)
    depth = depth_of(session, flat)
    solid = bell.getchannel("A").point(lambda v: 255 if v > 96 else 0)
    inside = np.asarray(solid) > 0
    lo, hi = np.percentile(depth[inside], 2), np.percentile(depth[inside], 98)
    relief = np.clip(np.where(inside, (depth - lo) / max(1e-6, hi - lo), 0.0), 0, 1)
    relief_img = Image.fromarray((relief * 255).astype(np.uint8), "L")
    grown = relief_img
    for _ in range(8):
        grown = grown.filter(ImageFilter.MaxFilter(15))
    relief_img = Image.composite(relief_img, grown, solid).filter(ImageFilter.GaussianBlur(4))
    relief_img.resize((256, round(256 * size[1] / size[0])), Image.BICUBIC).save(ART / "prop_bell-depth.webp", "WEBP", quality=90)

    # The bell swings from the narrowest point between the beam and its crown.
    widths = inside.sum(axis=1).astype(np.float32)
    top = int(np.argmax(widths[: size[1] // 3]))                       # the beam is the widest thing up top
    neck = top + int(np.argmin(widths[top: size[1] // 2]))
    info = {"aspect": round(size[0] / size[1], 4), "split": round(neck / size[1], 3), "ringing": lit.exists()}
    (ROOT / "client" / "src" / "three" / "bell.generated.json").write_text(json.dumps(info) + "\n")
    print(f"prop_bell     {size} from the art pack, hangs at {info['split']}")
    return True


def main() -> None:
    if not MODEL.exists():
        raise SystemExit(f"Depth model missing: {MODEL}\nSee tools/make_depth.py for the download command.")
    session = ort.InferenceSession(str(MODEL), providers=["CPUExecutionProvider"])
    own_bell = painted_bell(session)
    for name in PROPS:
        if name == "prop_bell" and own_bell:
            continue
        img, relief = cut_out(session, name)
        img.save(ART / f"{name}.webp", "WEBP", quality=92)
        relief.save(ART / f"{name}-depth.webp", "WEBP", quality=90)
        print(f"{name:13s} {img.size}  {(ART / (name + '.webp')).stat().st_size // 1024} KB")
        if name == "prop_bell":
            (ROOT / "client" / "src" / "three" / "bell.generated.json").write_text(json.dumps({"aspect": round(img.width / img.height, 4), "split": 0.3, "ringing": False}) + "\n")


if __name__ == "__main__":
    main()
