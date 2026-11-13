"""Prepare the background soundtrack from the art pack's music folder.

The game's own music is in A minor, built from the player's theme. The two licensed tracks are in
G minor and B minor, so each is retuned into A minor (pitch moved, speed kept) and made to play
under the journey without a seam:

  adventure-intro (G minor, +2 semitones) -> journey-intro: plays once as the story begins.
  epic-orchestral-fantasy (B minor, -2)   -> journey-loop:  loops under every place after that.

Retuning: the track is stretched in time without changing pitch (WSOLA, the same method as
tools/vocals.py, with the same window positions in both channels so the stereo image holds), then
resampled back to its length, which moves the pitch. Credits: Echobound_Art/music/CREDITS.md.
"""
from __future__ import annotations

import json
import struct
import subprocess
import tempfile
from pathlib import Path

import numpy as np

RATE = 44100
LEVEL_DB = -22.0          # RMS every track is brought to
LOOP_FADE = 4.0           # seconds of crossfade that join the loop's end to its start
TRACKS = {
    "journey-intro": ("adventure-intro", +2, "once"),
    "journey-loop": ("epic-orchestral-fantasy", -2, "loop"),
}


def decode(src: Path) -> np.ndarray:
    """Any file macOS can read, as float stereo at 44.1 kHz (frames x 2)."""
    with tempfile.TemporaryDirectory() as tmp:
        out = Path(tmp) / "x.wav"
        subprocess.run(["afconvert", "-f", "WAVE", "-d", f"LEI16@{RATE}", "-c", "2", str(src), str(out)], check=True)
        b = out.read_bytes()
    pos, data = 12, None
    while pos < len(b) - 8:
        cid, size = b[pos:pos + 4], struct.unpack("<I", b[pos + 4:pos + 8])[0]
        if cid == b"data":
            data = b[pos + 8:pos + 8 + size]
        pos += 8 + size + (size & 1)
    x = np.frombuffer(data[:len(data) // 4 * 4], dtype="<i2").astype(np.float64) / 32768
    return x.reshape(-1, 2)


def stretch(x: np.ndarray, factor: float) -> np.ndarray:
    """Make `x` `factor` times longer without changing its pitch (stereo WSOLA)."""
    win = int(RATE * 0.1) // 2 * 2
    hop = win // 2
    reach = int(RATE * 0.02)
    rate = 1 / factor
    mono = x.mean(axis=1)
    window = np.hanning(win + 1)[:win]
    frames = int((len(x) / rate - win) // hop)
    pad = np.concatenate([x, np.zeros((win * 2 + reach * 2, 2))])
    padm = np.concatenate([mono, np.zeros(win * 2 + reach * 2)])
    out = np.zeros((frames * hop + win, 2))
    norm = np.zeros(frames * hop + win)
    at = 0
    out[:win] += pad[:win] * window[:, None]
    norm[:win] += window
    for i in range(1, frames):
        want = int(round(i * hop * rate))
        follow = padm[at + hop:at + hop + win]
        lo, hi = max(0, want - reach), min(len(padm) - win - 1, want + reach)
        if hi <= lo:
            break
        scores = np.correlate(padm[lo:hi + win], follow, mode="valid")
        at = lo + int(np.argmax(scores))
        out[i * hop:i * hop + win] += pad[at:at + win] * window[:, None]
        norm[i * hop:i * hop + win] += window
    return out / np.maximum(norm, 1e-3)[:, None]


def resample(x: np.ndarray, length: int) -> np.ndarray:
    src = np.linspace(0, len(x) - 1, length)
    return np.stack([np.interp(src, np.arange(len(x)), x[:, c]) for c in range(2)], axis=1)


def retune(x: np.ndarray, semitones: int) -> np.ndarray:
    """Move the pitch by `semitones`, keeping the length."""
    r = 2 ** (semitones / 12)
    return resample(stretch(x, r), len(x))


def envelope_db(x: np.ndarray, step: float = 0.25) -> np.ndarray:
    n = int(RATE * step)
    m = x.mean(axis=1)
    return np.array([20 * np.log10(np.sqrt((m[i:i + n] ** 2).mean()) + 1e-9) for i in range(0, len(m) - n, n)])


def level(x: np.ndarray) -> np.ndarray:
    m = x.mean(axis=1)
    loud = m[np.abs(m) > 10 ** (-50 / 20)]
    rms = np.sqrt((loud ** 2).mean()) if len(loud) else 1e-4
    y = x * (10 ** (LEVEL_DB / 20) / rms)
    # A soft ceiling at about -3 dBFS, leaving the AAC encoder room so it never clips.
    over = np.abs(y) > 0.5
    y[over] = np.sign(y[over]) * (0.5 + 0.2 * np.tanh((np.abs(y[over]) - 0.5) / 0.2))
    return y


def once(x: np.ndarray) -> tuple[np.ndarray, float]:
    """Trim the silence after the ending; return the track and when the loop should take over."""
    env = envelope_db(x)
    last = int(np.where(env > env.max() - 40)[0][-1])
    end = min(len(x), int((last + 2) * 0.25 * RATE))
    y = x[:end].copy()
    fade = int(0.4 * RATE)
    y[-fade:] *= np.linspace(1, 0, fade)[:, None]
    # Hand over just before the last swell dies away.
    loud = np.where(env > env.max() - 6)[0]
    handoff = float(loud[-1] * 0.25) if len(loud) else end / RATE - 3
    return y, round(handoff, 2)


def loop(x: np.ndarray) -> np.ndarray:
    """Cut the fade-out from the end, and join the end to the start with an equal-power crossfade."""
    env = envelope_db(x)
    body = np.median(env[env > -80])
    tail = len(env) - 1
    while tail > 0 and env[tail] < body - 8:
        tail -= 1
    end = int(tail * 0.25 * RATE)
    cf = int(LOOP_FADE * RATE)
    y = x[cf:end].copy()
    t = np.linspace(0, np.pi / 2, cf)[:, None]
    y[-cf:] = x[end - cf:end] * np.cos(t) + x[:cf] * np.sin(t)
    return y


def write(path: Path, x: np.ndarray) -> None:
    with tempfile.TemporaryDirectory() as tmp:
        wav = Path(tmp) / "x.wav"
        pcm = (np.clip(x, -1, 1) * 32767).astype("<i2").tobytes()
        head = b"RIFF" + struct.pack("<I", 36 + len(pcm)) + b"WAVEfmt " + struct.pack("<IHHIIHH", 16, 1, 2, RATE, RATE * 4, 4, 16) + b"data" + struct.pack("<I", len(pcm))
        wav.write_bytes(head + pcm)
        subprocess.run(["afconvert", "-f", "m4af", "-d", "aac", "-b", "160000", str(wav), str(path)], check=True)


def prepare(art: Path, root: Path) -> dict:
    out = root / "client" / "public" / "audio" / "music"
    found: dict = {}
    for name, (source, semitones, kind) in TRACKS.items():
        src = next((p for p in sorted((art / "music").glob(f"{source}.*")) if p.suffix.lower() in (".wav", ".mp3", ".m4a", ".flac", ".ogg")), None)
        if not src:
            continue
        out.mkdir(parents=True, exist_ok=True)
        x = retune(decode(src), semitones)
        if kind == "once":
            y, handoff = once(x)
            found[name] = {"url": f"/audio/music/{name}.m4a", "seconds": round(len(y) / RATE, 2), "handoff": handoff}
        else:
            y = loop(x)
            found[name] = {"url": f"/audio/music/{name}.m4a", "seconds": round(len(y) / RATE, 2)}
        write(out / f"{name}.m4a", level(y))
        print(f"  {name:14s} from {src.name}: {semitones:+d} semitones, {found[name]['seconds']} s")
    (root / "client" / "src" / "audio" / "music.generated.json").write_text(json.dumps(found, indent=1) + "\n")
    return found


if __name__ == "__main__":
    import sys

    here = Path(__file__).resolve().parent.parent
    prepare(Path(sys.argv[1]) if len(sys.argv) > 1 else here.parent / "Echobound_Art", here)
