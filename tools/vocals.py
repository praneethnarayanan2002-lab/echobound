"""Fit recorded vocal clips to the song's meter.

Each clip in the art pack was sung at its own speed, with its own lead-in and loudness. The
song is in 4/4 at 88 beats a minute. This module trims a clip so the singing starts at once,
changes its speed (not its pitch) so the singing lasts the same number of beats in every clip (at the song's 1.25x tempo),
and evens out its loudness. The game can then start every line on the downbeat and leave the
same rest after it.

The speed change is WSOLA: the clip is cut into short overlapping windows, and each window is
taken from the spot near where it should come from that best continues the one before. It
keeps a single voice clean for changes of up to about a fifth.
"""
from __future__ import annotations

import struct
from pathlib import Path

import numpy as np

BPM = 88
SPEED = 1.25              # the sung part of the song plays this much faster (client/src/audio/song.ts SONG_SPEED)
SUNG_BEATS = 6.5          # how long the singing lasts in a fitted clip
LEAD = 0.06               # seconds of clip before the singing starts
TAIL = 0.55               # seconds kept after the singing, for the voice to die away
MAX_CHANGE = 0.55         # never speed up or slow down by more than this
LEVEL = 0.16              # the loudness (RMS) every clip's singing is brought to
OUT_RATE = 44100


def read_wav(path: Path) -> tuple[np.ndarray, int] | None:
    """A WAV file as mono floats. Reads plain and 'extensible' files, 16 or 24 bit."""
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
    elif bits == 32:
        x = np.frombuffer(data[:len(data) // 4 * 4], dtype=np.float32).astype(np.float64)
    else:
        x = np.frombuffer(data[:len(data) // 2 * 2], dtype=np.int16) / 32768.0
    if ch > 1:
        x = x[:len(x) // ch * ch].reshape(-1, ch).mean(axis=1)
    return np.asarray(x, dtype=np.float64), sr


def sung_span(x: np.ndarray, sr: int) -> tuple[int, int] | None:
    """The first and last sample of the singing, by loudness."""
    hop = sr // 50
    env = np.array([np.sqrt((x[i:i + hop] ** 2).mean()) for i in range(0, len(x) - hop, hop)])
    if not len(env):
        return None
    loud = np.where(env > max(0.02, env.max() * 0.12))[0]
    if not len(loud):
        return None
    return int(loud[0] * hop), int(loud[-1] * hop)


def resample(x: np.ndarray, sr: int, to: int) -> np.ndarray:
    if sr == to:
        return x
    n = int(round(len(x) * to / sr))
    return np.interp(np.linspace(0, len(x) - 1, n), np.arange(len(x)), x)


def wsola(x: np.ndarray, rate: float, sr: int) -> np.ndarray:
    """Play `x` `rate` times as fast without changing its pitch."""
    if abs(rate - 1) < 0.004:
        return x.copy()
    win = int(sr * 0.04) // 2 * 2
    hop = win // 2
    reach = int(sr * 0.012)
    window = np.hanning(win + 1)[:win]
    frames = int((len(x) / rate - win) // hop)
    if frames < 2:
        return x.copy()
    pad = np.concatenate([x, np.zeros(win * 2 + reach * 2)])
    out = np.zeros(frames * hop + win)
    at = 0                                    # where the last window was taken from
    out[:win] += pad[:win] * window
    for i in range(1, frames):
        want = int(round(i * hop * rate))     # where this window should come from
        follow = pad[at + hop:at + hop + win]  # what would follow the last window naturally
        lo = max(0, want - reach)
        hi = min(len(pad) - win - 1, want + reach)
        if hi <= lo:
            break
        scores = np.correlate(pad[lo:hi + win], follow, mode="valid")
        at = lo + int(np.argmax(scores))
        out[i * hop:i * hop + win] += pad[at:at + win] * window
    return out


def pitch(x: np.ndarray, sr: int) -> float:
    """The clip's typical sung pitch in hertz (median over voiced windows), for checking."""
    win, found = int(sr * 0.05), []
    lo, hi = int(sr / 700), int(sr / 90)
    for i in range(0, len(x) - win * 2, win):
        f = x[i:i + win * 2]
        if np.sqrt((f ** 2).mean()) < 0.03:
            continue
        f = f - f.mean()
        ac = np.correlate(f, f, mode="full")[len(f) - 1:]
        if ac[0] <= 0:
            continue
        k = lo + int(np.argmax(ac[lo:hi]))
        if ac[k] / ac[0] > 0.5:
            found.append(sr / k)
    return float(np.median(found)) if found else 0.0


def write_wav(path: Path, x: np.ndarray, sr: int) -> None:
    pcm = (np.clip(x, -1, 1) * 32767).astype("<i2").tobytes()
    head = b"RIFF" + struct.pack("<I", 36 + len(pcm)) + b"WAVEfmt " + struct.pack("<IHHIIHH", 16, 1, 1, sr, sr * 2, 2, 16) + b"data" + struct.pack("<I", len(pcm))
    path.write_bytes(head + pcm)


def fit(src: Path, dst: Path) -> dict | None:
    """Write the fitted clip to `dst` and return where its singing sits, plus what was done to it."""
    got = read_wav(src)
    if not got:
        return None
    x, sr = got
    x = resample(x, sr, OUT_RATE)
    sr = OUT_RATE
    span = sung_span(x, sr)
    if not span:
        return None
    a, b = span
    target = SUNG_BEATS * 60 / (BPM * SPEED)
    rate = min(1 + MAX_CHANGE, max(1 - MAX_CHANGE, ((b - a) / sr) / target))
    before = pitch(x[a:b], sr)
    cut = x[max(0, a - int(LEAD * rate * sr)):min(len(x), b + int(TAIL * rate * sr))]
    lead = (a - max(0, a - int(LEAD * rate * sr))) / rate / sr
    y = wsola(cut, rate, sr)
    sung = (b - a) / rate / sr
    s0, s1 = int(lead * sr), min(len(y), int((lead + sung) * sr))
    level = np.sqrt((y[s0:s1] ** 2).mean())
    y = y * (LEVEL / max(1e-4, level))
    # A soft ceiling instead of clipping: untouched below 0.6, eased towards 0.95 above it.
    over = np.abs(y) > 0.6
    y[over] = np.sign(y[over]) * (0.6 + 0.35 * np.tanh((np.abs(y[over]) - 0.6) / 0.35))
    fade_in, fade_out = int(0.01 * sr), int(min(0.3, TAIL) * sr)
    y[:fade_in] *= np.linspace(0, 1, fade_in)
    y[-fade_out:] *= np.linspace(1, 0, fade_out)
    write_wav(dst, y, sr)
    return {"onset": round(lead, 3), "end": round(lead + sung, 3), "gain": 1.0, "rate": round(rate, 3),
            "pitch": [round(before, 1), round(pitch(y[s0:s1], sr), 1)], "peak": round(float(np.abs(y).max()), 2)}


def prepare(art: Path, root: Path) -> dict[str, dict]:
    """Fit every clip in the art pack and write the list the game reads. Returns that list."""
    import json
    import shutil

    out = root / "client" / "public" / "audio" / "vocals"
    spans: dict[str, dict] = {}
    names = sorted({p.stem for p in (art / "vocals").glob("*.wav")} | {p.stem for p in (art / "vocals").glob("*.mp3")})
    for name in names:
        out.mkdir(parents=True, exist_ok=True)
        wav, mp3 = art / "vocals" / f"{name}.wav", art / "vocals" / f"{name}.mp3"
        got = fit(wav, out / f"{name}.wav") if wav.exists() else None
        if got:
            (out / f"{name}.mp3").unlink(missing_ok=True)
            spans[name] = {"onset": got["onset"], "end": got["end"], "gain": got["gain"], "ext": "wav"}
            print(f"  {name:24s} speed x{got['rate']:<5}  pitch {got['pitch'][0]:6.1f} -> {got['pitch'][1]:6.1f} Hz  peak {got['peak']}")
        elif mp3.exists():
            # No WAV to work from: the clip is used as it is, at its own speed.
            shutil.copyfile(mp3, out / mp3.name)
            spans[name] = {"onset": 0.2, "end": 5.0, "gain": 1.0, "ext": "mp3"}
    (root / "client" / "src" / "audio" / "vocals.generated.json").write_text(json.dumps(spans, indent=1) + "\n")
    return spans


if __name__ == "__main__":
    import sys

    here = Path(__file__).resolve().parent.parent
    prepare(Path(sys.argv[1]) if len(sys.argv) > 1 else here.parent / "Echobound_Art", here)
