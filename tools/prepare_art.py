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
import shutil
import subprocess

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

# Game sprite name -> file in the art pack's characters/ folder. Variants of one character
# share a canvas, so they swap in place.
CHARACTERS = {
    "char_traveler": "traveler",
    "char_traveler_playing": "traveler-playing",
    "char_traveler_listening": "traveler-listening",
    "char_traveler_tapping": "traveler-tapping",
    "char_conductor": "station-conductor",
    "char_conductor_giving": "conductor-giving",
    "char_keeper": "tower-keeper",
    "char_keeper_walking": "keeper-walking",
    "char_keeper_offering": "keeper-offering",
    "char_moth": "lantern-moth",
    "char_moth_up": "moth-wings-up",
    "char_moth_down": "moth-wings-down",
    "char_moth_trapped": "moth-trapped",
    "char_wick": "wick",
    "char_maren": "maren",
    "char_echo": "echo",
    "char_pim": "pim",
    "char_tock": "tock",
    "char_mother": "mother",
    "char_mother_singing": "mother-singing",
    "char_traveler_child": "traveler-child",
}

PROPS = {
    "prop_crystal": "props/crystal", "prop_cradle": "props/empty-cradle",
    "prop_sigil_restore": "props/sigil-restore", "prop_sigil_remix": "props/sigil-remix", "prop_sigil_quiet": "props/sigil-quiet",
    "prop_cloud1": "props/cloud-1", "prop_cloud2": "props/cloud-2", "prop_cloud3": "props/cloud-3", "prop_cloud4": "props/cloud-4",
    "ui_banner": "ui/banner", "ui_button": "ui/button-amber", "ui_panel": "ui/parchment-panel",
}

CARDS = {"card_little_lantern": "cards/little-lantern", "card_night_window": "cards/night-window", "card_river_letter": "cards/river-letter"}

# The one film the game plays in full: the opening (intro v3 with its sound-design pass).
# (video, poster, captions), all inside the art pack's video/ folder.
INTRO = (
    "intro-v3-sfx/echobound-intro-v3-sfx.mp4",
    "intro-v3-sfx/echobound-intro-v3-sfx-poster.jpg",
    "intro-v3-sfx/echobound-intro-v3-sfx.en.vtt",
)

# A few seconds of footage cut from the earlier films, shown silently between two places.
# Clip name -> (source film, start second, length in seconds).
CLIPS = {
    "clip-descent": ("intro-v2/echobound-intro-v2-web.mp4", 20.3, 4.6),
    "clip-crossing": ("genjutsu-cinematic/echobound-cinematic-web.mp4", 8.8, 5.9),
}


def cut_clip(src: Path, out: Path, start: float, length: float) -> bool:
    """Trim a clip with macOS's built-in avconvert. Returns False where that tool is missing."""
    tool = shutil.which("avconvert")
    if not tool or not src.exists():
        return False
    done = subprocess.run(
        [tool, "--source", str(src), "--output", str(out), "--preset", "Preset960x540",
         "--start", str(start), "--duration", str(length), "--replace"],
        capture_output=True, text=True,
    )
    return done.returncode == 0 and out.exists()


# ---- optional art: every item has a built-in stand-in, and is used when its file exists ----
# Storm and lightning versions of a scene: the same painting in bad weather, faded in with the storm.
STORM = {"station": "station-storm", "grove": "grove-storm", "bridge": "bridge-storm", "tower": "tower-storm", "bell": "bell-storm"}
LIGHTNING = {"bridge": "bridge-lightning", "bell": "bell-lightning"}
MEMORY_PLACES = ["station", "grove", "bridge", "tower", "bell"]
# Extra full scenes: game name -> file in the art pack.
EXTRA_SCENES = {"stair": "scene-stair", "town-lit": "finale-town-lit", "townsfolk": "finale-townsfolk"}
PARTS = ["melody", "harmony", "rhythm", "voice", "bell"]
# Effect clips on black, blended as light. The rain clips are not used: the game's own rain sits inside the scene.
FX = ["magic-burst", "light-rays", "gold-particles", "shockwave", "lightning", "fog", "embers"]
# Optional finale films, a few seconds each, shown at their moment in the song in place of a still picture.
FINALE_FILMS = ["bell-rings", "town-wakes", "townsfolk"]


def wav_span(path: Path) -> dict | None:
    """Where the singing starts and stops in a vocal clip, and a gain that evens out its loudness."""
    import struct

    import numpy as np
    b = path.read_bytes()
    pos, fmt, data = 12, None, None
    while pos < len(b) - 8:
        cid, size = b[pos:pos + 4], struct.unpack("<I", b[pos + 4:pos + 8])[0]
        if cid == b"fmt ":
            fmt = struct.unpack("<HHIIHH", b[pos + 8:pos + 24])
        if cid == b"data":
            data = b[pos + 8:pos + 8 + size]
        pos += 8 + size + (size & 1)
    if not fmt or data is None:
        return None
    _, ch, sr, _, _, bits = fmt
    if bits == 24:
        a = np.frombuffer(data[:len(data) // 3 * 3], dtype=np.uint8).reshape(-1, 3)
        x = (a[:, 0].astype(np.int32) | (a[:, 1].astype(np.int32) << 8) | (a[:, 2].astype(np.int8).astype(np.int32) << 16)) / 8388608.0
    else:
        x = np.frombuffer(data, dtype=np.int16) / 32768.0
    if ch > 1:
        x = x.reshape(-1, ch).mean(axis=1)
    hop = sr // 50
    env = np.array([np.sqrt((x[i:i + hop] ** 2).mean()) for i in range(0, len(x) - hop, hop)])
    loud = np.where(env > max(0.02, env.max() * 0.12))[0]
    if not len(loud):
        return None
    sung = np.sqrt((x[loud[0] * hop:loud[-1] * hop] ** 2).mean())
    return {"onset": round(loud[0] * hop / sr, 2), "end": round(loud[-1] * hop / sr, 2), "gain": round(float(min(2.2, 0.16 / max(1e-4, sung))), 2)}


def import_optional() -> None:
    """Copy whatever optional art and sound the pack holds, and list it for the game."""
    found: dict[str, list[str]] = {k: [] for k in ("storm", "lightning", "circles", "portraits", "memory", "vocals", "cutins", "fx", "scenes", "props")}

    def plate(src_name: str, out_name: str, kind: str, key: str, width: int = 1672) -> None:
        src = ART / f"{src_name}.webp"
        if not src.exists():
            return
        img = Image.open(src).convert("RGB")
        if img.size[0] != width:
            img = img.resize((width, round(width * img.size[1] / img.size[0])), Image.LANCZOS)
        save(img, out_name, quality=86)
        found[kind].append(key)

    for key, name in STORM.items():
        plate(name, f"{key}-storm", "storm", key)
    for key, name in LIGHTNING.items():
        plate(name, f"{key}-lightning", "lightning", key)
    for place in MEMORY_PLACES:
        plate(f"memory-{place}", f"memory-{place}", "memory", place, width=1280)
    for key, name in EXTRA_SCENES.items():
        plate(name, f"scene-{key}", "scenes", key, width=1280)

    def cutouts(folder: str, kind: str, size: tuple[int, int] | None, quality: int = 90) -> None:
        for src in sorted((ART / folder).glob("*.webp")):
            img = Image.open(src).convert("RGBA")
            if size:
                img = img.resize(size, Image.LANCZOS)
            (OUT / folder).mkdir(parents=True, exist_ok=True)
            img.save(OUT / folder / src.name, "WEBP", quality=quality, method=6)
            found[kind].append(src.stem)
        if found[kind]:
            print(f"{folder:10s} {len(found[kind])} files")

    cutouts("portraits", "portraits", (630, 770))
    cutouts("cutins", "cutins", (1400, 700))
    cutouts("circles", "circles", None)
    # Circles are drawn large on screen but are thin line art: 1024 px keeps them sharp and small.
    for f in (OUT / "circles").glob("*.webp") if (OUT / "circles").exists() else []:
        img = Image.open(f)
        if img.size == (2048, 2048):
            img.resize((1024, 1024), Image.LANCZOS).save(f, "WEBP", quality=90, method=6)

    # Vocal clips, with where the singing sits inside each one.
    vocals: dict[str, dict] = {}
    aout = ROOT / "client" / "public" / "audio" / "vocals"
    for mp3 in sorted((ART / "vocals").glob("*.mp3")):
        aout.mkdir(parents=True, exist_ok=True)
        shutil.copyfile(mp3, aout / mp3.name)
        wav = mp3.with_suffix(".wav")
        vocals[mp3.stem] = (wav_span(wav) if wav.exists() else None) or {"onset": 0.2, "end": 5.0, "gain": 1.0}
        found["vocals"].append(mp3.stem)
    (ROOT / "client" / "src" / "audio" / "vocals.generated.json").write_text(json.dumps(vocals, indent=1) + "\n")
    print(f"vocals     {len(vocals)} clips")

    fout = ROOT / "client" / "public" / "video" / "fx"
    for name in FX:
        src = ART / "fx" / f"{name}.mp4"
        if src.exists():
            fout.mkdir(parents=True, exist_ok=True)
            shutil.copyfile(src, fout / src.name)
            found["fx"].append(name)
    memory_film = ART / "video" / "memory-mother.mp4"
    if memory_film.exists():
        shutil.copyfile(memory_film, ROOT / "client" / "public" / "video" / "memory-mother.mp4")
        found["fx"].append("memory-mother")
    # Short finale films, if they have been made: the bell ringing, the town waking, people coming outside.
    for name in FINALE_FILMS:
        src = ART / "video" / f"{name}.mp4"
        if src.exists():
            shutil.copyfile(src, ROOT / "client" / "public" / "video" / f"{name}.mp4")
            found["fx"].append(name)
    for name in ("bell", "bell-ringing"):
        if (ART / "props" / f"{name}.webp").exists():
            found["props"].append(name)

    (ROOT / "client" / "src" / "assets.generated.json").write_text(json.dumps(found) + "\n")
    print("optional:", {k: len(v) for k, v in found.items()})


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


def feet_anchor(img: Image.Image) -> list[float]:
    """Where a standing figure touches the ground: the middle of its lowest opaque band,
    as fractions of the canvas. Lets the game plant every sprite by its feet."""
    alpha = img.getchannel("A")
    x0, y0, x1, y1 = alpha.getbbox()
    band = alpha.crop((0, max(y0, y1 - max(4, (y1 - y0) // 14)), img.size[0], y1))
    bx = band.point(lambda v: 255 if v > 80 else 0).getbbox() or (x0, 0, x1, 1)
    return [round((bx[0] + bx[2]) / 2 / img.size[0], 4), round(y1 / img.size[1], 4)]


def main() -> None:
    lights: dict[str, list[list[float]]] = {}

    # Scene plates are used at native resolution; a 960px copy serves cards and thumbnails.
    for plate, name in PLATES.items():
        img = Image.open(ART / f"{name}.webp").convert("RGB")
        save(img, plate, quality=88)
        save(img.resize((960, round(960 * img.size[1] / img.size[0])), Image.LANCZOS), f"{plate}-960", quality=82)
        lights[plate] = detect_lights(img)

    # The title screen plate: the cover painting without lettering, so the logo can be its own layer.
    clean = ART / "title-background.webp"
    if clean.exists():
        cover = Image.open(clean).convert("RGB")
        lights["cover"] = detect_lights(cover, limit=150)
    else:
        cover_src = ART / "echobound-cover.png"
        cover = Image.open(cover_src if cover_src.exists() else LEGACY / "cover.png").convert("RGB")
        lights["cover"] = detect_lights(cover, exclude=(0.03, 0.06, 0.66, 0.38), limit=150)
    save(cover, "cover", quality=90)

    # Character sprites keep their transparency. Record each one's shape and feet for the game.
    actors: dict[str, dict] = {}
    for out_name, name in CHARACTERS.items():
        src = ART / "characters" / f"{name}.webp"
        if not src.exists():
            print(f"missing character: {name}")
            continue
        img = Image.open(src).convert("RGBA")
        save(img, out_name, quality=92)
        actors[out_name] = {"aspect": round(img.size[0] / img.size[1], 4), "anchor": feet_anchor(img)}
    for out_name, name in {**PROPS}.items():
        src = ART / f"{name}.webp"
        if src.exists():
            save(Image.open(src).convert("RGBA"), out_name, quality=92)
    for out_name, name in CARDS.items():
        src = ART / f"{name}.webp"
        if src.exists():
            save(Image.open(src).convert("RGB").resize((400, 480), Image.LANCZOS), out_name, quality=88)

    title = Image.open(ART / "echobound-title.png").convert("RGBA")
    title = title.crop(title.getbbox())
    save(title.resize((1600, round(1600 * title.size[1] / title.size[0])), Image.LANCZOS), "title", quality=92)

    # The title's own gold, as a tile: the lettering in the game is filled with it, so sung words,
    # banners, and the title all share one surface. Cut from the widest solid stroke of the logo
    # and mirrored so it repeats without a seam.
    import numpy as np
    solid = np.asarray(title.getchannel("A")) > 250
    best, where = 0, (0, 0)
    for y in range(0, solid.shape[0] - 96, 8):
        for x in range(0, solid.shape[1] - 64, 8):
            if solid[y:y + 96, x:x + 64].all():
                # Prefer the patch with the most room around it, so the edge shading of the stroke is avoided.
                room = int(solid[max(0, y - 12):y + 108, max(0, x - 12):x + 76].sum())
                if room > best:
                    best, where = room, (x, y)
    if best:
        x, y = where
        patch = title.crop((x, y, x + 64, y + 96)).convert("RGB")
        tile = Image.new("RGB", (128, 192))
        tile.paste(patch, (0, 0))
        tile.paste(patch.transpose(Image.FLIP_LEFT_RIGHT), (64, 0))
        tile.paste(tile.crop((0, 0, 128, 96)).transpose(Image.FLIP_TOP_BOTTOM), (0, 96))
        save(tile, "ui_gold", quality=92)

    # The opening film is copied as it is. Montage footage is cut down to the seconds used.
    vout = ROOT / "client" / "public" / "video"
    vout.mkdir(parents=True, exist_ok=True)
    for src, ext in zip(INTRO, (".mp4", ".jpg", ".en.vtt")):
        if (ART / "video" / src).exists():
            shutil.copyfile(ART / "video" / src, vout / f"intro{ext}")
    print(f"video intro          {(vout / 'intro.mp4').stat().st_size // 1024} KB")
    for name, (film, start, length) in CLIPS.items():
        out = vout / f"{name}.mp4"
        if cut_clip(ART / "video" / film, out, start, length):
            print(f"video {name:14s} {out.stat().st_size // 1024} KB")
        else:
            print(f"video {name:14s} not cut (needs macOS avconvert and the source film); keeping the committed clip")

    import_optional()

    scene_dir = ROOT / "client" / "src" / "scene"
    (scene_dir / "lights.generated.json").write_text(json.dumps(lights, separators=(",", ":")) + "\n")
    (scene_dir / "actors.generated.json").write_text(json.dumps(actors, indent=1) + "\n")
    print("lights:", {k: len(v) for k, v in lights.items()})
    print("actors:", {k: v["anchor"] for k, v in actors.items()})


if __name__ == "__main__":
    main()
