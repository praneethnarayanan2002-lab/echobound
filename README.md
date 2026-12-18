# ECHOBOUND

*Your choices. Your melody. Your ending.*

A soundtrack-driven story adventure. Lumen is a painted town at twilight that has lost
its last bell note. You carry a four-note motif through five places while a storm of
silence builds, choose how it ends, and hear the song your choices wrote sung back to you.

- **Play it:** https://echobound.onrender.com/ (the free server sleeps when idle; the first visit can take up to a minute)
- **Course:** Generative AI Tools (ECE:5230), Fall 2026, final project. Team 13; members and contributions are in the final report.

## AI services and API keys

**None are needed to run the game.** Generative AI was used to make the game, not while it runs:

| Tool | What it made |
|---|---|
| Claude Code (Anthropic) | the game code, tests, asset tools and hosting setup |
| ChatGPT / Codex image generation (OpenAI) | the blueprint, and every painting, character, portrait and prop in `client/public/art/` |
| Higgsfield: Wan 3.0, FLUX video edit, Genjutsu motion control | the intro film (`client/public/video/intro.mp4`) |
| Higgsfield: Grok Imagine Video 1.5 Lite | the town-waking film in the finale |
| Higgsfield: ElevenLabs Music, Seed Audio | the sung lyric clips (`client/public/audio/vocals/`), the intro score and narration |
| Depth Anything V2 Small (open model, run locally) | depth maps for the parallax and the finale stage (`tools/make_depth.py`) |

Instruments, the orchestra and sound effects are synthesized in the browser with Tone.js; the
background score is two Creative Commons tracks (see Credits). An optional run-time text layer
is designed behind `USE_AI` (and `LLM_API_KEY` in `.env`); it is off, and the game is fully
playable without it.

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

cp .env.example .env   # optional; no keys are needed, the game is fully playable with USE_AI=false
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

## Run from one origin

Build the client and the API serves it too, so the whole game runs from a single address:

```bash
cd client && npm run build && cd ..
```

```bash
uvicorn server.main:app --port 8000
```

Then open http://localhost:8000.

## Test

```bash
source .venv/bin/activate
pytest                      # story rules, music validator, content, API
```

```bash
cd client
npm test                    # client validator against the server's prepared plans
npm run build               # type-check + production build
```

Browser playthroughs run as part of `pytest` once the client is built and Playwright is
installed. They drive the Chrome already on the machine, in the background:

```bash
pip install -r tests/requirements-browser.txt
```

## Accessibility and comfort

- **Quiet mode** is a full way to play. No audio is ever created; a silent clock drives the
  same visuals, and the sound panel shows the arrangement as a beat diagram.
- **Reduce motion** (title screen, pause menu, or the system setting): a still camera, no
  shake or time-slow, a crossfade instead of the paper fold, no film montages, and far
  fewer particles.
- **Reduce flashes**: lightning becomes a slow glow. Even with it off, strikes are spaced so
  no second holds more than three flashes, and the screen never goes fully white.
- **Keyboard**: `1`-`3` choose, `S` sound, `J` journal, `V` view the scene, `P` or `Esc` pause.
- **Effects quality**: Auto starts high and steps down if frames run long. High, Medium, and
  Low can be set by hand in the pause menu.
- **Phones**: the scene sits above the story and sound controls open as a drawer.
- Leaving the tab suspends sound; coming back fades it in, or asks first if the browser
  will not resume on its own.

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

Every scene is a painted background from the Echobound art pack (`../Echobound_Art`): one
plate per story node, transparent character sprites, and the title logo. Light, weather,
characters, and effects are drawn live over the plates. The imported files are committed in
`client/public/art/`. To re-import after the art pack changes:

```bash
source .venv/bin/activate
pip install -r tools/requirements-art.txt
python tools/prepare_art.py            # reads ../Echobound_Art by default
```

The tool copies the plates, character poses, props, UI pieces, motif cards, and films;
makes 960px versions for cards; detects the painted lanterns and lit windows (so the game
can flicker real light exactly on top of them); measures where each character's feet are;
and writes `lights.generated.json` and `actors.generated.json` in `client/src/scene/`.
Where characters stand, which pose they hold, where the camera looks, and every effect
anchor are in `client/src/scene/scenes.ts`.

### Films

The game plays one film in full: `client/public/video/intro.mp4`, the 28-second opening
(intro v3 with its sound-design pass). It runs when a new journey begins, narrated with
sound on and captioned in quiet mode, with **Skip intro**, a sound toggle, and a captions
toggle. When it ends or is skipped, the game starts. **Watch the intro** on the title
screen replays it.

The earlier films are not shipped. Two short silent pieces of their footage remain as
montages: `clip-descent.mp4` between the station and the grove, and `clip-crossing.mp4`
between the bridge and the tower. `tools/prepare_art.py` cuts them from the art pack with
macOS `avconvert`. Reduced motion skips the montages.

### The beats of a place

A place is entered in beats, authored in `server/content/beats.py` and sent with each scene:
an arrival line over the open painting, a short conversation with a portrait and three
replies (replies change tone, never state), a memory of the traveler's childhood, and then
the story panel and its choice. A choice that adds to the song is marked by a ceremony: a
magic circle, the new lyric line, and that line sung once. Between the Glass Tower and the
bell there is the Stair, where the storm takes the four notes and whoever was helped on the
way brings one back each. "Skip to the choice" passes the beats.

### Optional art and sound

Everything in this list has a built-in stand-in and is picked up by name when present in
the art pack (`tools/prepare_art.py` lists what it found in `client/src/assets.generated.json`):
storm and lightning versions of each scene, memory scenes, the stair and finale scenes,
dialogue portraits, cut-in close-ups, painted magic circles, the bell and its ringing state
(`tools/make_props.py`), effect clips on black (shown with screen blending), and recorded
vocal clips. With vocal clips present each lyric line is sung by its clip; the Sound panel
can switch back to the built-in singer and has a level for the singing on its own.
`tools/vocals.py` fits each clip to the song's meter: it trims the lead-in, changes the
speed without changing the pitch so the singing lasts six and a half beats, and evens out
the loudness. Run it alone (`python tools/vocals.py`) after adding or replacing a clip.

### The song

Every place adds one part and one lyric line to a song, and the finale performs it.
`server/content/song.py` holds the words (twelve lines, eight syllables each) and decides
which lines a run has earned. `client/src/audio/song.ts` turns them into a 13-bar piece at
88 BPM: the first sung line is the motif itself, each later line is a variation, and each
part enters on the line where it was earned. `client/src/audio/voice.ts` is a synthesized
singing voice (a formant synth) that sings each syllable on its vowel; no audio files and no
outside service. In quiet mode the song is shown without sound.

The performance (`client/src/ui/SongPerformance.tsx`, `client/src/three/`) is staged with
Three.js, but nothing in it is a computer model: the bell, lantern, and crystal are cut from
the game's paintings and pushed into relief with depth maps. Anime staging is layered on
top in CSS: character cut-in panels, speed lines, slam-in gold lettering, and an impact
frame on the last note (skipped when Reduce flashes is on). Skip the song with the button or
Escape. The journey card shows the lyrics and plays the song again.

### Depth

`tools/make_depth.py` estimates a depth map for each plate with the Depth Anything V2 Small
model (Apache-2.0, fetched once into `tools/.cache/`, not committed).
`tools/make_props.py` uses the same model to lift the bell and a lantern out of the plates.
In story scenes a displacement filter parts the near and far planes of each painting as the
view sways; characters and lights ride the ground they stand on. Rain is drawn inside that
depth: far rain is hidden by nearer scenery and by people, and no drop crosses a face.
The lowest effects tier and Reduce motion turn the depth shift off.

### Lettering

Headings, buttons, and labels use **Almendra** (chosen by eye against the title logo);
story prose uses **Alegreya**. Both are bundled, not fetched.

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
- **The keeper and the conductor are "he".** The blueprint's sample prose says "she" for the
  keeper, but the character art shows both as older bearded men. The words match the pictures.
- **Scene prose follows the level atlas.** Blueprint 2.1 adds short scene copy per location.
  The authored 80-120 word scenes keep those details (the still clapper, the leaf pinning
  the moth, the tap that comes back twice, the crystal on the workbench) and add the storm.
- **The moth is a companion only after it is rescued**, as the art notes require. Before
  that the cursor carries only a faint wisp of light. The master prompt's "glows brighter
  if rescued" is read as: it appears, bright, once rescued.
- **The films call the traveler "he" and give him a past in Lumen.** The game's prose stays
  in the second person ("you"), so the two agree without the game restating the backstory.
- **Background characters are scenery.** Wick, Maren, the Echo, Pim, and Tock stand in the
  grove, bridge, and tower. They offer no choices and the prose does not depend on them.
- **The "strongest lantern" is the one at the bridge head**, not the arch lantern the atlas
  hints at, because the story panel covers the arch on wide screens. Following it lights
  the lamps away across the bridge.
- **Scenery is painted, not vector.** The master prompt asked for inline SVG scenery. The
  painted art pack is the visual target, so plates are images on the WebGL canvas; SVG is
  used only for the crisp foreground leaf silhouettes that give parallax depth.
- **Story panel placement.** The panel sits in a left column on wide screens (the art keeps
  its landmarks center and right) so the full height of each painting stays visible. Phones
  put the scene above and the text below.
- **Simultaneous voices.** Counted as overlapping note intervals across all tracks,
  one voice per pitch in a chord.

## Phase status

See the bottom of `docs/DECISIONS.md` for the per-phase reports.

## Hosting

The game and its server run as one service from one address (the server serves the built game).
`Dockerfile` builds both into one image; `render.yaml` deploys it to Render's free plan:

1. In Render, choose **New > Blueprint** and pick this GitHub repository.
2. Render reads `render.yaml`, builds the image, and gives the game an `onrender.com` address.
3. Every push to `main` redeploys it.

On the free plan the service sleeps after about 15 idle minutes (the next visit waits while it
wakes), and saved games are wiped when it restarts. Set `COOKIE_SECURE=true` on any HTTPS host
(the blueprint does). Secrets, such as an LLM key if the AI layer is ever switched on, go in the
host's environment settings, never in the repository. The image runs anywhere containers run:

```bash
docker build -t echobound . && docker run -p 8000:8000 -e COOKIE_SECURE=false echobound
```

## Credits

Background music, retuned into A minor and looped for this game (`tools/music.py`):

- **Epic Orchestral Fantasy Theme** by Markus Lindner,
  [OpenGameArt](https://opengameart.org/content/epic-orchestral-fantasy-theme),
  licensed [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). Changes: pitch moved down two
  semitones, fade-out removed, looped.
- **Adventure Intro Title [Cinematic, Epic]** by nene,
  [OpenGameArt](https://opengameart.org/content/adventure-intro-title-cinematic-epic), CC0.

The game shows the same credit on the journey card at the end of a run.

