"""Estimate a depth map for every painted plate, so the game can move them in 3D.

Run from the echobound/ folder with the venv's Python:
    .venv/bin/python tools/make_depth.py

Dev-only tool. Needs the packages in tools/requirements-art.txt and the Depth Anything V2
Small model (Apache-2.0), fetched once into tools/.cache/ (about 99 MB, not committed):
    curl -L -o tools/.cache/depth-anything-v2-small.onnx \
      https://huggingface.co/onnx-community/depth-anything-v2-small/resolve/main/onnx/model.onnx

Writes client/public/art/<plate>-depth.webp: 480 px wide, grayscale, white = near.
"""
from __future__ import annotations

from pathlib import Path

import numpy as np
import onnxruntime as ort
from PIL import Image, ImageFilter

ROOT = Path(__file__).resolve().parent.parent
ART = ROOT / "client" / "public" / "art"
MODEL = ROOT / "tools" / ".cache" / "depth-anything-v2-small.onnx"
PLATES = ["cover", "station", "grove", "bridge", "tower", "bell", "restore", "remix", "quiet", "scene-town-lit"]
# Model input: both sides a multiple of 14, close to 16:9.
IN_W, IN_H = 742, 420
MEAN = np.array([0.485, 0.456, 0.406], dtype=np.float32)
STD = np.array([0.229, 0.224, 0.225], dtype=np.float32)


def estimate(session: ort.InferenceSession, img: Image.Image) -> np.ndarray:
    x = np.asarray(img.convert("RGB").resize((IN_W, IN_H), Image.BICUBIC), dtype=np.float32) / 255.0
    x = ((x - MEAN) / STD).transpose(2, 0, 1)[None]
    d = session.run(None, {"pixel_values": x})[0][0]
    # The model returns inverse depth: larger is nearer. Stretch the useful range to 0..1.
    lo, hi = np.percentile(d, 1), np.percentile(d, 99)
    return np.clip((d - lo) / max(1e-6, hi - lo), 0, 1)


def main() -> None:
    if not MODEL.exists():
        raise SystemExit(f"Depth model missing: {MODEL}\nSee the top of this file for the download command.")
    session = ort.InferenceSession(str(MODEL), providers=["CPUExecutionProvider"])
    for name in PLATES:
        src = ART / f"{name}.webp"
        if not src.exists():
            print(f"depth {name:8s} skipped (no plate)")
            continue
        d = estimate(session, Image.open(src))
        out = Image.fromarray((d * 255).astype(np.uint8), "L").resize((480, 270), Image.BICUBIC)
        # A little blur keeps edges from tearing when the picture is shifted by its depth.
        out = out.filter(ImageFilter.GaussianBlur(1.6))
        out.save(ART / f"{name}-depth.webp", "WEBP", quality=88)
        print(f"depth {name:8s} mean {d.mean():.2f}  {(ART / (name + '-depth.webp')).stat().st_size // 1024} KB")


if __name__ == "__main__":
    main()
