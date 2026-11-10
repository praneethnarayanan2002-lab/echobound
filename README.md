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
  scene/     painted plates, live lights, mood grade, parallax, SVG foreground
  vfx/       Pixi stage, particle emitters, lightning, shaders, magic effects
  weather/   storm director: intensity, rain, wind, lightning scheduling
  audio/     engine, instruments, plan compiler, transitions, sfx, ambience
  ui/        panels, choice buttons, meters, journal
  state/     store, API client
  shared/    music contracts and validator
server/      app.py, story/, music/, ai/, storage/, content/
tests/       pytest suites
tools/       prepare_art.py (dev only)
docs/        DECISIONS.md, listening notes
```

## Art

The scenes are painted plates made from the blueprint's concept art, with live light,
weather, and effects rendered over them. The prepared plates are committed in
`client/public/art/`. To rebuild them from the source images:

```bash
source .venv/bin/activate
pip install -r tools/requirements-art.txt
python tools/prepare_art.py            # reads ../assets/echobound by default
```

The tool crops each scene out of the concept boards, upscales it, detects the painted
lanterns and lit windows (so the game can flicker real light exactly on top of them),
and writes `client/src/scene/lights.generated.json`.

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
- **The keeper is "he".** The blueprint's sample prose says "she", but its Glass Tower
  artwork shows an older bearded man. The words now match the picture.
- **Scenery is painted, not vector.** The master prompt asked for inline SVG scenery. On
  review the concept art was chosen as the visual target, so plates are painted images on
  the WebGL canvas; SVG is used for the crisp foreground silhouettes and the Lantern Grove,
  which has no concept panel of its own.
- **Story panel placement.** The panel sits in a left column on wide screens so the full
  height of each painting stays visible; the bell chamber uses a bottom panel so its three
  choices sit under the three painted vistas. Phones always use a bottom sheet.
- **Simultaneous voices.** Counted as overlapping note intervals across all tracks,
  one voice per pitch in a chord.

## Phase status

See the bottom of `docs/DECISIONS.md` for the per-phase reports.
