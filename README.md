# ECHOBOUND

*Your choices. Your melody. Your ending.*

A soundtrack-driven story adventure. Lumen is a paper-cut town at twilight that has lost
its last bell note. You carry a four-note motif through five scenes while a storm of
silence builds, then choose how it ends.

All sound is synthesized in the browser with Tone.js. There are no audio files.

## Requirements

- Python 3.10+
- Node.js 20+ (built with Node 24)

## Setup

```bash
# from the echobound/ folder
python3 -m venv .venv
source .venv/bin/activate
pip install -r server/requirements.txt

cd client
npm install
cd ..

cp .env.example .env   # optional; the game is fully playable with USE_AI=false
```

## Run

Two terminals, both from `echobound/`:

```bash
# 1. API (inside the venv)
source .venv/bin/activate
uvicorn server.main:app --reload --port 8000
```

```bash
# 2. Client
cd client
npm run dev
```

Open http://localhost:5173. The client proxies `/api` to the API on port 8000.

## Test

```bash
source .venv/bin/activate
pytest
```

```bash
cd client
npm run build     # type-check + production build
```

## Layout

```
client/src/
  screens/   title, setup, story, ending, journey card
  scene/     SVG scene layers, parallax, per-scene animation
  vfx/       Pixi stage, particle emitters, lightning, shaders, magic effects
  weather/   storm director: intensity, rain, wind, lightning scheduling
  audio/     engine, instruments, plan compiler, transitions, sfx, ambience
  ui/        panels, choice buttons, meters, journal
  state/     store, API client
  shared/    music contracts and validator
server/      app.py, story/, music/, ai/, storage/, content/
tests/       pytest suites
docs/        DECISIONS.md, listening notes
```

## Debug overlay

Press the backquote key (`` ` ``) in the game to toggle fps, frame time, particle
count, active loops, scheduled events, and voice count.

## Blueprint ambiguities resolved

Where the blueprint was ambiguous the simpler option was chosen. Each is listed here.

- **Stack.** The blueprint suggests Fastify and Zod; the master prompt specifies FastAPI,
  Pydantic, and SQLite. The master prompt wins.
- **Motif continuity check.** "Preserve the motif's pitch order in the lead phrase" is
  implemented as: the bell track's notes, in time order, must contain the four motif
  pitches as a subsequence.
- **Simultaneous voices.** Counted as overlapping note intervals across all tracks,
  one voice per pitch in a chord.

## Phase status

See the bottom of `docs/DECISIONS.md` for the per-phase reports.
