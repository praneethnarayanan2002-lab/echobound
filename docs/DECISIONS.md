# ECHOBOUND — Decisions log

One short entry per significant technical choice, newest at the bottom.

## 2026-11-10 — Stack as specified by the master prompt
FastAPI + SQLite on the server (not the blueprint's Fastify), Tone.js 15 for all audio,
PixiJS 8 for the VFX canvas, React 19 + Vite 8 for structure. The master prompt wins
over the blueprint on stack.

## 2026-11-10 — Three stacked render layers
Inline SVG (scenery) → one full-screen Pixi WebGL canvas (particles, bolts, bloom) → DOM
(text/controls). Keeps the paper-cut art editable as SVG while particles stay on the GPU.

## 2026-11-10 — One audio engine outside React
A module-level singleton owns the Tone.js graph. React components only call into it.
This prevents StrictMode double-mounts from creating duplicate synths or transports.

## 2026-11-10 — Fixed-timestep simulation, interpolated render
VFX and weather sim step at 60 Hz fixed; render uses the Pixi ticker and interpolates.
Keeps particle motion deterministic across frame-rate dips.

## 2026-11-10 — Shared effect racks, cheap per-scene voices
First spike gave each arrangement its own reverbs. Measured in the browser: every scene
change hitched the frame (a `Tone.Reverb` renders its impulse response offline). Now the
effect chains are built once inside the start gesture and shared; an arrangement only
creates synths and gain nodes. Worst frame during a change went from ~90 ms to 18 ms.

## 2026-11-10 — A queued arrangement is replaced, not stacked
Several plan changes inside one bar used to stack arrangements at the same bar boundary.
An arrangement that has not started sounding is now disposed and replaced.

## 2026-11-10 — Draw clock measured against the raw audio clock
`Tone.now()` includes the 100 ms look-ahead. Visual sync is measured with
`Tone.immediate()`. Measured offset between a note and its visual: about 4 ms average.

---

# Phase reports

## Phase 1 — Foundation and spikes
**Built:** repo, venv, Vite client, audio engine (master/limiter, music/weather/sfx buses,
bar-quantized crossfades), three tuned instruments, plan validator, pooled particle system
with bloom on a fixed-timestep Pixi stage, synthesized thunder, debug overlay, spike page.
**Verified in a browser:** 60 fps with 2,000 bloomed particles (worst frame 18 ms); note
visual lands ~4 ms from its audio time; loops/voices return to baseline after 10 changes
and to zero after Stop; no console errors.
**Cut:** nothing.
**Debt:** audible quality of thunder and instruments was tuned from parameters and the
debug counters, not by a human ear. Needs a listening pass on real speakers.
