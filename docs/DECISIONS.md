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

## 2026-11-10 — Story engine is pure; storage wraps it
`server/story/engine.py` has no I/O. `RunService` applies a choice inside one SQLite
`BEGIN IMMEDIATE` transaction together with the idempotency record, so a duplicate request
ID or a stale version can never apply a choice twice.

## 2026-11-10 — Prepared music is derived from committed state
Presets are built from the story state rather than stored per node, so each choice has an
audible consequence with AI off: grove adds the pad, bridge adds a pulse or echo answers,
tower adds the keeper's reply or crystal glints. All 2,484 state/mood/instrument/motif
combinations are validated in tests.

## 2026-11-10 — Errors carry the latest view
409 (stale version, locked choice, finished run) and 422 (invalid choice) responses include
the current `view`, so the client can always re-render the truth without a second request.

## 2026-11-10 — Quiet mode runs a silent clock, not a muted engine
"Begin in quiet mode" never creates an audio context. A timer walks the same validated plan
at 88 BPM and emits the same note and beat events, so every visual that is driven by the
music still fires. Visual code subscribes to one event source in both modes.

## 2026-11-10 — Allowed origins for the dev client
Found in the browser, not in tests: the Vite proxy rewrites `Host`, so the same-origin guard
refused every write. `ALLOWED_ORIGINS` now lists origins that may write (default: the Vite
dev client). Everything else with an `Origin` header that is not our own host gets 403.

## 2026-11-10 — Concept art becomes the painted backdrop (user direction)
The user reviewed the build and asked for the look of the blueprint's concept art: painted
scenes, storybook lettering, parchment UI. The master prompt's "inline SVG scenery" is
replaced by painted plates rendered on the Pixi canvas (so lightning can relight them and
shockwaves can bend them), with crisp SVG foreground silhouettes and DOM UI above.

## 2026-11-10 — Lights are detected from the paintings
`tools/prepare_art.py` finds warm near-white cores in each plate and writes their positions
to JSON. The backdrop lays an additive, flickering glow sprite on each one, so painted
lanterns and windows are alive without hand-placing hundreds of points.

## 2026-11-10 — The camera respects the UI's clear area
The story panel covers part of the screen. The backdrop is told the center of the area left
clear and holds each scene's focus point there, easing between layouts. Subjects stay in view.

## 2026-11-10 — No SVG filter over animated groups
A drop-shadow filter on the whole foreground group re-rendered a full-screen filter every
frame and stalled the page in the grove. Removed; the grove now holds 60 fps (worst 18 ms).

## 2026-11-10 — Dev-only `?keepalive`
Rendering pauses when the tab is hidden. In development `?keepalive` drives the loop from a
timer so behaviour can be inspected in a background pane. It is compiled out of production.

## 2026-11-10 — Art pack replaces the upscaled concept crops
A full set arrived mid-build: eight 1672x941 backgrounds with nothing baked in, four
transparent character sprites, and a transparent title logo. Plates are now used at native
resolution, characters are separate layers, and the hand-built SVG grove was retired.

## 2026-11-10 — Characters live inside the plate
Actor sprites are children of the plate container, placed in plate coordinates with feet
anchors, a contact shadow, and a breathing idle. They therefore parallax, re-grade, relight,
and bend under the shockwave together with the painting. Effect anchors such as the lantern
are derived from where the traveler stands, not typed twice.

## 2026-11-10 — A choice lands before the scene changes
After the server commits a choice the client holds the old scene for about two seconds:
the score vessel fills, the world reacts (moth freed, boards lit, crystal rising), and the
new arrangement is queued. Only then does the paper fold to the next scene. Without the
beat every consequence would have played over the wrong picture.

## 2026-11-10 — One atlas, one pooled container
Glow, sparks, note glyphs, runes, rings, and streaks share one canvas-drawn atlas, so every
effect lives in a single ParticleContainer with no allocation while running.

## 2026-11-10 — Fold transition from a snapshot
The outgoing scene is rendered once to a texture, cut into eight strips, and each strip
folds flat on alternating hinges with light swept along the fold. The next scene is already
underneath. Reduced motion falls back to a crossfade.

## 2026-11-10 — Engine modules reload the page in development
Hot-swapping a module that owns GPU or audio singletons left two copies running and showed
a stale scene. Those modules now trigger a full reload on edit.

## 2026-11-10 — One storm value, per-scene placement
`StormDirector.intensity` (0..1) drives rain amount, wind, lightning rate, cloud darkness,
ripples, fog, and the three noise beds. Each scene's config only says where: open rain or
rain on glass, the window rectangle it is clipped to, the patch of sky bolts may use, and
which surfaces are wet. Resonance trims the wind by 10% per point; nothing reads scores back.

## 2026-11-10 — Photosensitivity guard is in the strike itself
A bolt flickers at most three times inside 200 ms and strikes are refused within 1.15 s of
the last one, so no second holds more than three flashes. The relight is capped at 0.75 and
multiplies the painting rather than drawing white, so the screen never blanks. "Reduce
flashes" replaces the bolt with a slow glow.

## 2026-11-10 — Clouds are thin on purpose
The first cloud layer was a dark slab that hid the town. Clouds are now fewer, flatter, and
unevenly spaced so lit windows and waterfalls show through; the storm's darkness comes
mostly from the grade, not from covering the art.

## 2026-11-10 — Rain pool grows by stride
Drops are parked, not created. The falling set grows through the pool with a stride
co-prime to its size so any amount of rain has the same mix of near, mid, and far drops.

## 2026-11-11 — Second art drop: poses, props, UI pieces, films, new characters
Everything on the wishlist arrived, plus five new characters and four films. Poses are
textures on one sprite (variants share a canvas); the lantern anchor follows the pose, so
note orbs rise from wherever the lantern is being held. Feet anchors are measured by the
import tool, not typed.

## 2026-11-11 — Lettering changed to match the logo (user direction)
Cinzel read as too formal. Twenty-four faces were compared on screen beside the title logo;
Almendra Bold was the closest in weight and flare. Alegreya carries long prose so 100-word
scenes stay easy to read.

## 2026-11-11 — Painted UI through nine-slice border images
The banner, story panel, and amber button from the art pack are applied as CSS
`border-image` so corners and flourishes keep their shape at any size. The hover shine on
the amber button was dropped: it could not be clipped to the pill without losing the shadow.

## 2026-11-11 — Films: intro on a new journey, silent excerpts as montages
The intro needs a user gesture for sound, so it plays right after "Begin". Montages are
muted (the game's music continues underneath), cover the scene change, start only if the
video is ready within 2.6 s, and are skipped by any key or click. Reduced motion skips them.

## 2026-11-11 — One film only: the intro
The author asked for the intro (v3) to be the only video: it plays, it can be skipped, and
then the game begins. The cinematics gallery and the three other full films were removed.
Their footage survives only as the two silent montage clips, cut down to the seconds used
(about 6 MB together instead of 38 MB). The intro now uses the newer `intro-v3-sfx` file
from the art pack: the same picture as v3 with an added sound-effects pass. The title
screen keeps one small "Watch the intro" button so a returning player can see it again.

## 2026-11-11 — Staying on one renderer
Three.js and Blender were offered. The game is 2D painted art with particles, shaders, and
filters, all of which the existing Pixi WebGL pipeline already does. A second renderer would
cost a second context and compositing for no visible gain, so it was not added.

## 2026-11-11 — Sigils and the carried crystal draw in the effects layer
Inside the graded scene layer they were dimmed with the storm and nearly invisible. They now
live in an overlay that tracks the plate but is not darkened, and sit clear of the characters.

## 2026-11-11 — A stale choice can never act on the new scene
Found by the browser test: while the outgoing story panel animates away its buttons are
still in the page, and a fast key or click could fire a choice from the previous scene.
The store now ignores any choice that is not in the current view, and keyboard choices
call the store directly instead of clicking a button.

## 2026-11-11 — Quality tiers by frame time, with a throttle guard
Auto quality watches frame time: about 2.5 s over budget steps down a tier, 20 s of clean
frames steps back up. Frames longer than 250 ms are ignored, because that is the browser
throttling a hidden tab, not slow rendering.

## 2026-11-11 — Phones get a scene frame, not a covered scene
On tall screens the painting is fitted to the top half and the story takes the bottom half,
so the characters stay in view instead of being cropped to a quarter of the plate.

## 2026-11-11 — Browser tests use the installed Chrome
Playwright drives `channel="chrome"` headless against the built client served by the API.
No browser download, and the tests exercise the real WebGL scene with no page errors allowed.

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

## Phase 2 — Story engine
**Built:** eight-node catalog, pure transition engine, authored prose for every node and
fact variation, state-driven music presets, Python plan validator, SQLite storage, FastAPI
endpoints (session, runs, choices, scene by version, preferences, journey).
**Verified:** 148 pytest cases. All 38 legal routes reach an ending in six scenes; the 10
illegal Restore attempts are refused; invalid choices, duplicate request IDs, stale versions,
wrong-session access, and cross-origin writes are covered. Three mutation checks (gate
loosened, idempotency removed, moth mentioned when not rescued) each failed the suite.
**Cut:** nothing.
**Debt:** `starlette.testclient` warns that `httpx` is deprecated in favour of `httpx2`;
the master prompt pins `httpx`, so it stays for now.

## Phase 3 — Playable skeleton
**Built:** API client with idempotent retries, zustand store for the whole run flow, title,
motif setup (preview, naming, mood, instrument), story screen (word-by-word prose, choices
with visible score effects, locked Restore with its reason, sound panel, meters, journal,
pause), journey card, replay, quiet-mode silent clock, motif preview, keyboard play
(1-3, J, P, Escape).
**Verified in a browser:** sound-mode run with a mid-run refresh and resume; a keyboard-only
quiet-mode run through a locked Restore to the Quiet ending, journey card, and replay.
No console errors. 148 server tests still pass.
**Cut:** nothing. Visuals are deliberately plain; the art pass is Phase 4.
**Debt:** no automated browser test yet; the playthroughs above were driven by hand.

## Phase 4 — World
**Built:** art pipeline (plates, UI crops, automatic light detection), painted backdrop on
the Pixi canvas with cover-fit camera, pointer parallax, slow drift, crossfades, live
flickering lights, and a 1.5 s mood re-grade; SVG foreground silhouettes with their own
parallax depth and sway; the Lantern Grove built from layers; the storybook UI (Cinzel
Decorative / Cinzel / EB Garamond, parchment panels, plaque banners, amber, mint and lilac
buttons, liquid-light meters, magic lettering, word-by-word glowing prose); journey card
with dawn artwork, milestone cards, and a layer chart.
**Verified in a browser at 1440x900 and 375x812:** every screen and scene looked at
directly; grove at 60 fps; calm and brave grades visibly different; keyboard play intact.
148 server tests pass; production build passes.
**Cut:** the plates are 2x upscales of small concept panels, so they are soft at full
screen. Higher-resolution source art would drop straight in through the art tool.
**Debt:** phone layout is usable but not yet tuned (Phase 8). The painted title lettering
on the cover is hidden on endings by a drawn cloud bank, which Phase 6's real clouds replace.

## Phase 5 — VFX (with the art pack switch)
**Built:** new art import (plates, sprites, logo, lights); character layer with shadows and
idle motion; trapped and companion moth; animated title logo (revealed in light, masked
shimmer); shared particle atlas; ambient emitters (fireflies, rising note glyphs, embers,
motes, twinkling stars, shooting stars, light shafts); magic effects (note orbs with ribbon
trails that burst at their peak, resonance shockwave with a screen-space distortion of the
scenery, self-drawing rune circles, trust threads that stay faintly visible, aurora shader
tied to resonance, choice impact with time-slow, flash, sparks, and camera push, hover
sparks, meter sparks); a specific world reaction for every choice; three floor sigils at
the bell; paper-fold scene transitions; the consequence beat; story text aligned to
blueprint 2.1.
**Verified in a browser:** title, setup, all five locations, all three endings, and the
journey card looked at directly at 1440x900; phone size checked; fold captured mid-fold;
CPU cost per frame 0.8 ms average and 5 ms worst through a choice, shockwave, and fold.
148 server tests pass; production build passes.
**Cut:** nothing from the list. Traveler and keeper each have one pose, so "playing" and
"walking" are shown with effects and position, not new art.
**Debt:** frame-rate figures in this phase are CPU timings taken with the dev keep-alive
loop because the preview pane was throttling animation frames; a real 60 fps reading was
taken in Phases 1 and 4 but not re-taken with all effects on. The aurora is deliberately
subtle and may want more presence once the storm clouds exist.

## Phase 6 — Storm
**Built:** StormDirector with one intensity value and per-scene targets (0.15, 0.35, 0.75,
0.55, 1.0, then resolved in the endings); 3,200 pooled rain streaks in three depth layers,
leaning with the wind, clipped to windows indoors, streaming slowly on glass; landing
splashes; procedurally generated branching lightning (midpoint displacement with forks,
white core in a cyan sheath, one or two flickers) that relights the painting, lights the
clouds from within, and leaves a brief shadow; thin layered clouds that darken and lower;
gusting wind that bends the foreground leaves and pushes particles; ripples and glints on
wet surfaces; fog banks at low intensity; prism colors across the tower floor on a strike;
synthesized rain patter, distant wash, wind and howl beds following the same values;
thunder delayed by distance and panned to the bolt; music ducking under close strikes;
reduce-flashes mode.
**Verified in a browser:** the Echo Bridge at intensity 0.75 with a close strike held on
screen, the Glass Tower with lightning through the windows, the Heart of the Bell at 1.0.
With sound on: transport running, signal on the master bus through a close strike at full
storm, no new console errors. Production build passes.
**Acceptance:** the Echo Bridge storm looks dramatic. Whether it *sounds* dramatic is not
verified: the synths were tuned from parameters and a level reading, not by ear.
**Cut:** puddle *reflections* of the scene are not rendered; wet surfaces have ripples and
highlights only. Painted cloud sprites would look better than the procedural ones.
**Debt:** thunder, rain, and wind need a listening pass on real speakers.

## Phase 7 — Sync (with the second art drop)
**Built:** synthesized interface and world sounds (hover tick, confirm chime voiced from
the player's motif, meter sparkle, page-fold whoosh, moth flutter, rune whoosh, sub-boom
under the shockwave, pulse taps, echo notes, the great bell); music-driven visuals (bell
notes ripple light from the town, pad notes swell the sky and aurora, pulse notes beat the
lanterns and light the bridge boards, a waveform ribbon on the horizon, particle energy
from loudness); weather as orchestration (rain accents on the beat scaled by resonance,
thunder placed on the bar at key choices); the bridge showpiece (six beats of pulse, one
board per beat, each beat pushing the rain back; or notes crossing the gorge and returning
with lightning answering); three finales (lightning rings the bell and windows ignite;
the storm shatters into colored notes and the town re-tints on each beat; the wind dies
and light settles like snow); character poses; the crystal prop; painted sigils and
clouds; five background characters; the intro film, two montages, and a cinematics
gallery; new lettering and painted UI; per-ending journey card art.
**Verified in a browser:** intro film (captions in quiet mode), both montages, every scene
with its cast, the Restore finale mid-shockwave, the Remix finale from storm to resolution,
the bell chamber with a locked Restore, the carried crystal, the journey card. Full
quiet-mode runs to two endings with no console errors. 148 server tests pass; build passes.
**Not verified:** anything audible. The preview pane froze its audio clock during the final
sound-on run, so the new sound effects and finale audio ran without errors but were not
measured or heard. The Quiet finale was not watched end to end.
**Cut:** the empty-cradle prop is imported but unused (it cannot cleanly cover the painted
crystal). The first intro cut appears only in the gallery.
**Debt:** a full listening pass. The repository now carries 54 MB of video.

## Phase 8 — Resilience
**Built:** automatic quality tiers (high, medium, low) with manual override; pause that
freezes the simulation; sound suspended when the tab is hidden and faded back in on return,
with a "Resume sound" prompt if the browser refuses; a phone layout with the scene above
the story; reduce-motion and reduce-flashes toggles on the title screen; a beat diagram of
the arrangement for quiet mode; one-origin serving of the built client; a guard against
stale choices; client tests (28) and browser playthrough tests (5).
**Verified:** 153 pytest cases pass, five of them real-browser runs in headless Chrome
covering a Restore route to the journey card and replay, a keyboard-only run through a
locked Restore to Quiet, refresh-and-resume, a mood change that leaves scores alone, and
the intro film muted with captions in quiet mode, pause, and journal. No page errors in any
of them. Phone layout looked at directly at 375x812.
**Not verified:** the automatic tier change on a genuinely slow machine (the logic is
unit-simple but was not exercised under real load); background suspend and resume with
sound actually playing.
**Cut:** nothing.
**Debt:** the phone sound drawer was only seen mid-animation in the throttled preview pane.

### Phase 8 addendum — films
**Built:** intro-only video flow; gallery removed; montage clips trimmed; sound toggle on
the intro. **Verified:** 154 pytest cases pass (six real-browser runs, one new: no gallery, "Watch the intro" returns to the title, and the end of the film opens the theme screen); 28 client tests pass; the intro was watched playing with sound on in a browser.
**Not verified:** the intro's new sound mix was not listened to.

## 2026-11-11 — The finale is a song the player wrote
The author's direction: the game is about finding a last note, so the ending must be a
song, built by the player and sung. Each scene now contributes a part (melody, harmony,
rhythm, voice, last note) and an eight-syllable lyric line. Words live on the server with
the rest of the authored content; notes are built on the client from the motif. The song is
outside the blueprint's MusicPlan limits on purpose: it is a one-off performance, not a
scene loop, and it has its own tests. The voice is synthesized in the browser because it
is free, exact in pitch, and needs no service. Real sung vocals can be layered in later.

## 2026-11-11 — 3D only as depth for the painted art
A first song stage used clean modelled objects with physically based materials. The author
rejected it on sight: it looked like a 3D model placed in front of a painting. The rule
since: no modelled or relit objects. The bell, lantern, and crystal are cutouts of the
game's own paintings, given relief from estimated depth and an ink line. The planned 3D
crystal and lantern inside story scenes were dropped for the same reason; the story scenes
get depth from displacement of the paintings instead.

## 2026-11-11 — Anime staging for the finale
Asked for the energy of an anime or a stylized action game. The finale uses character
cut-in panels, speed lines, screen tone, slam-in lettering with an ink line, snap camera
cuts per line, and a two-frame impact on the last note. Reduce flashes removes the impact
frames; Reduce motion removes speed lines, slams, and camera cuts.

## 2026-11-11 — Weather sits inside the picture
The author found the rain and effects pasted on, overdone, and across characters' faces.
Rain is now mostly fine far streaks, tinted to the scenes' shadow color, hidden by nearer
scenery and by figures using the depth maps, and never drawn over a face. Ripples, note
bursts, and the lantern glow were cut back, and the ring on every bell note was removed.

### Phase 8 addendum — song, depth, and blending
**Built:** the song (server lyrics, client builder, singing voice, player); the song stage
from painted art with anime staging; lyrics in the journal and on the journey card; depth
maps and depth parallax for all plates; depth-aware rain; calmer effects; two art tools.
**Verified:** 158 pytest cases pass (six real-browser runs; the Restore run now reads the
five lyric lines in the song dialog, skips it, and replays it from the journey card).
36 client tests pass, eight of them building all 57 distinct songs. Looked at in a browser:
the song stage at four points including the last note, cut-ins for the Traveler, moth, and
Keeper, depth shift in the grove, and rain on the Echo Bridge at storm 0.75. In a sound-on
run the master level stayed between 0.09 and 0.15 across the song with no console errors.
**Not verified:** nobody has listened to the song. The level reading shows sound is being
made, not that the voice is pleasant or in balance. The Restore and Quiet stages, the
crystal and echo variants, and the phone layout of the song were not looked at.
**Cut:** modelled 3D objects in story scenes (see above).
**Debt:** a listening pass and a mix pass on the song; the bell cutout is enlarged three
times from a corner of one plate and is slightly soft (a clean bell is on the art wishlist).

## 2026-11-11 — The singing voice was inaudible
The author could not hear a voice in the song. Meters on the singers and on the instruments
showed the voice 20 to 25 dB under where it needed to be: narrow formant bands pass little
of the source. The singers were raised about 20 dB and the accompaniment pulled back 3 to
4 dB, so the voice now leads. `SongPlayer.levels()` keeps the meters for checking balance.
**Verified:** before the change the voice read -33 to -43 dB; after it, -6 to -15 dB during
sung lines with a master peak of 0.78 and no console errors. A further 5 dB trim was then
applied to the voices and not re-measured. **Not verified:** how it sounds.
The voice sings vowels on pitch and cannot pronounce words; real sung vocals need
generated or recorded audio (options and costs are in `Echobound_Asset_List.md`).

## 2026-11-12 — Weight and pace: beats, memories, a low point
The author found the game too simple and too fast, and wanted the intro's story carried
through with emotion and a savior's arc. Each place now has five beats (arrive, meet,
remember, choose, earn the line). The thread they carry: Lumen is the traveler's forgotten
home; the bell's last note was never in the bronze but sung each dusk by the bell-keeper,
who taught it to her child; the song the player assembles is her lullaby, and the last note
is theirs to sing. Why the child left and where she is now stay unanswered, as the intro
leaves them (a test guards this). The Stair is a new low point before the bell. It is an
interlude on the client, not a ninth story node, so the blueprint's state machine is
unchanged. The game's text keeps addressing the player as "you".

## 2026-11-12 — The finale tells the reveal
The song now runs: silence; the first line sung alone; one line per place with its part and
its magic circle; two bars where the storm pushes back; the mother's voice joining on the
last line; the last note sung into silence and answered by the bell; then the motif played
home while the town's windows light and people come outside. Circles stack into a tower
around the bell and turn gold when she joins.

## 2026-11-12 — The author's asset pack
A large pack arrived: storm and lightning paintings, memory scenes, portraits, cut-ins,
painted circles, a new bell with a ringing state, effect clips, and fourteen vocal clips.
All are optional by design and listed in a generated manifest. Storm paintings replace most
of the old darkening and cloud overlay (fade with storm intensity; lightning painting on
each strike). Vocal clips sing their lines; the synthesized tune and its bell doubling are
dropped on those lines so two melodies never compete, and the clip's own timing drives the
lyric highlighting and the bell's answer. The author offered third-party assets from public
repositories; none were used, to keep one coherent look and avoid licence questions.

### Phase 8 addendum — story weight, finale reveal, asset pack
**Built:** beats for all five places and three endings; conversation, memory, ceremony,
and stair screens; the restructured song and stage; import of every optional asset kind;
storm-painting crossfade; recorded vocals with a setting; ambient effect clips per scene.
**Verified:** 164 pytest cases pass (seven real-browser runs; a new one walks the station's
beats, answers the conductor, sees the memory, hears a line ceremony announced, and reads
the stair with the right helpers for its choices). 39 client tests pass, including the
finale's order and recorded-clip timing. Looked at in a browser: arrival card, conversation
with painted portraits, the reply screen, the station memory film, the harmony ceremony,
the stair, and the finale at silence, fourth line, storm, mother, last note, home, and town,
then the ending with its closing line. In a sound-on run all six vocal clips loaded, the
first line sounded with no accompaniment, and the voice path read -11 to -20 dB.
**Not verified:** nothing was listened to. Analysis of the vocal clips shows solo pitched
singing of four to five and a half seconds each, but several sit nearer E minor than
A minor, `rhythm-pulse` is only about half in key, `hum` is in another key, and the
mother's note is a D (it is shifted to A, or E for the new-song ending). Whether words are
correct and whether the clips sit well on the accompaniment needs ears. Storm paintings
were not watched fading in story scenes after the change. Portraits for Wick and Maren do
not exist, so their sprites stand in.
**Cut:** the small "play the notes yourself" action from the storyboard's beat four.
**Debt:** a listening and mix pass; a bell-chamber memory painting; the rain effect clips
are unused because the game's own rain sits inside the scene.

## 2026-11-12 — Epic music, title-style lettering, clearer pictures, less jitter
A round of direct feedback from the author after playing.
- **Music.** The finale felt thin once recorded vocals replaced the doubled tune. An orchestra
  was added (strings, harp, timpani, cymbal swell; `client/src/audio/orchestra.ts`) and the
  song now grows line by line, rolls into the last note, answers it with everything at once,
  and plays the motif home as a four-bar theme.
- **Voice.** The author heard noise. With recorded singing, no synthesized singer is laid over
  it; the pitch-shifted mother clip was dropped; recordings are filtered and never boosted
  far; the built-in voice is rounded off lower.
- **Lettering.** The heavy outlined lyric style, then a script face, were both rejected. Sung
  lines, the song's name, and "The Last Note" now use the title's own look: bold small
  capitals faced with gold cut from the logo (`ui_gold.webp`, made by `prepare_art.py`).
  Letters fly in from depth and lift forward as they are sung, with transforms only.
- **The line over the journey.** A line's ceremony now plays over the running footage where
  a journey has some, and leaving the station marks the melody line too.
- **Memories** open outward from the lantern through a circle and a ring of light.
- **Finale pace.** Camera glides instead of snapping; cut-in panels last longer; speed lines
  only on the last note.
- **Clear pictures.** The loose cloud layer is not drawn where a storm is painted; glows sit
  behind figures; lightning relight, bloom, and light glows were cut back; fog and light-ray
  clips were removed from scenes because, blended as light, they washed the picture out.
- **Jitter.** No filters on things that move or turn; films play at their own speed and hold
  their last frame; fewer blended video layers; the scene stops drawing under a memory.
**Verified:** 164 pytest and 39 vitest cases pass. Seen in a browser: the memory opening, the
line ceremony over both pieces of footage in the new lettering, and the finale at the last
note. With sound on, the song read: voice alone first, orchestra rising from about -39 dB to
-19 dB by the fourth line, near silence in the storm, and the fullest level at the end.
**Not verified:** how any of it sounds; whether the jitter the author saw is gone on their
machine (no frame timing was measured after the change).
**Open:** real background music (the author must supply or license a track; a film
soundtrack they proposed cannot be used); optional finale films have drop-in slots
(`video/bell-rings.mp4`, `town-wakes.mp4`, `townsfolk.mp4`).

## 2026-11-12 — One generated film in the finale
The author approved spending 4 Higgsfield credits (of 4.46) on a single take: a 4-second
image-to-video clip of the town waking, made from `finale-town-lit.webp` with Grok Imagine
Video 1.5 Lite at 720p. It held the painting exactly and added a ribbon of gold light from
the bell tower. It plays for the song's homecoming and holds its last frame under the
townsfolk picture. Reduced motion uses the stage instead. The other four shots of the
author's sequence are planned in `Echobound_Finale_Shots.md` and need more credits.
**Verified:** watched at start, middle, and end, and in place in the finale.


## 2026-11-12 — Tighter finale, and the title written over the film
The author found the waits between sung lines too long and asked for "The Last Note" to
arrive at the end of the town-waking film, with a starry, musical, dreamlike animation.
- **Timing.** The opening silence is 5 beats, a line is 6 beats with the built-in voice and
  6 to 8 with a recording (as long as its clip sings), and the storm's break is one bar. The
  next line starts as the last word of the line before ends. A finished song runs 40 to 52 s.
- **Title.** With the film, the title waits until the film is coming to rest (4.6 beats into
  the way home). A ribbon of gold light flies in from the bell tower, each letter is struck
  as it passes, the ribbon stays as a flourish, stars twinkle, notes of music rise and
  stardust falls. It holds about six seconds, then the townsfolk follow. Transform and
  opacity only. Without the film (reduced motion) the plain title shows on the last note.
- **Also in this commit, made outside this session:** the bell's clapper is cut from the
  painted bell and swings on its own (`three/bellArtwork.ts`, `three/bellMotion.ts`), the
  impact frame and speed lines on the last note are gone, and choices, meters, portraits and
  prose have small arrival animations.
**Verified:** 46 unit tests, the full pytest suite with browser playthroughs, and the title
seen in place over the film's last frame. Not verified by ear.

## 2026-11-12 — A steady meter for the finale, a voice level of its own, and a jitter pass
The author reported that the finale felt slow and out of rhythm (asking for about a second
between lines), that the singing was sometimes not heard, and jitter and lag in play.
- **Meter.** Every line is now two bars of four at 88 BPM: sung from the downbeat for six
  and a half beats, then a rest of a beat and a half (1.02 s). `tools/vocals.py` fits each
  recorded clip to that: it trims the lead-in, changes the clip's speed without changing
  its pitch (WSOLA, at most a fifth either way) so the singing lasts 6.5 beats, and brings
  every clip to the same loudness. The fitted clips are WAV, so timing is exact. The game
  starts each clip early by its lead-in, so the first word lands on the beat. The opening
  silence is one bar and the storm's break is half a bar. Source clips in the art pack are
  not changed. Checked by measurement: pitch of every clip within 1% of the original.
- **Voice.** The singers have their own bus, reverb and a "Singing" slider, and no longer
  pass through the music bus (so thunder's dip and the music level do not touch them).
  Measured through a whole song: singing at about -14 dB on all five lines, 9 to 20 dB
  above the band. Before, four clips were capped 2 to 3 dB under the rest.
- **Jitter.** Found by playing the whole game in Chrome with a frame probe and a trace:
  - Pictures were decoded and sent to the graphics card the first time they were drawn. Now
    every scene plate is sent ahead of time one by one, and each place's portraits, memory
    picture and the finale's cut-ins are decoded before they are needed.
  - The finale's stage builds its shaders in the background before its first frame, and
    stops drawing while the town film covers it.
  - No filter sits over anything that moves: the memory picture, the mother's portrait in
    the finale, and every text arrival lost their blur or drop-shadow. The memory's ring of
    light is drawn at screen size and enlarged, not drawn three screens wide.
  - Removed deliberate stutters: the stepped flicker of the finale's storm, the shake and
    frozen frames when a meter fills, the stepped squash of the moth, and a glow that
    followed the raw loudness of the music frame by frame (it now follows a slow average).
**Measured** over a full playthrough at full motion (headless Chrome on this Mac, 1440 x 900):
frames longer than 50 ms fell from 25 to 4 (two of those are the page loading), the 450 ms
catch on a scene change and the hitches as portraits appear are gone, and the freeze as the
finale's stage is built fell from about 1.7 s to about 0.2 s, under the fade from black. The
average frame rate in these runs follows the display's refresh rate, which changed between
runs, so only the hitches are compared. Not measured on the author's own browser.
**Not verified by ear.** Timing, levels and pitch are measured; how the fitted clips sound is
for the author to judge. The built-in singer remains one click away in the sound panel.

## 2026-11-13 — Remix and Quiet keep the gold bell and the light from the tower
A change made Remix and Quiet follow their scene text (the old bell silent or resting): no gold
light climbing the bell, the town lit in scattered groups instead of from the tower, no town film,
and no bell after the last note. The author played Remix, found the bell no longer turned gold and
the town's light no longer travelled from the tower, and did not want that. It is reverted in
full: every ending again strikes the bell, fills it with gold, and sends the light out from the
tower through the town, with the film. The scene text still says the old bell is silent in Remix;
if that wording matters, change the words, not the finale.

## 2026-11-13 — The song itself 1.25x faster
The author found the finale's song too slow and asked for "1.25x, in YouTube terms". The sung part
(first line through the bell's answer) now runs at 110 BPM instead of 88 (`SONG_SPEED` in
`client/src/audio/song.ts`); the homecoming after it keeps 88 BPM, so the author's town animation
and its cues keep their timing exactly. `tools/vocals.py` refits every recorded clip to six and a
half beats at the new tempo, changing speed without changing pitch (now up to about 1.5x on the
slowest takes; measured pitch within 3% of the originals). Lines keep two bars each, with a beat
and a half (0.82 s) of rest. The sung part takes about 27 s instead of 33 s.
**Verified** by measurement with sound in a test browser (all clips load and play, singing above
the band); not heard by me.

## 2026-11-13 — Ready to host
- One image (`Dockerfile`) builds the game and runs the server; `render.yaml` deploys it to Render's
  free plan from the private repository. One service, one address, so the session cookie stays
  same-site.
- `COOKIE_SECURE=true` on the host; documented in `.env.example`.
- The music test page (`?spike`) and the debug panel exist only in development builds.
- Code and text are gzip-compressed (the main script 1.7 MB to 0.48 MB); pictures, audio and video
  are sent as they are. Hashed code is cached for a year, art, audio and video for a day, the page
  itself always re-checked.
**Verified:** the image built and run locally with the hosted settings: compression, cache headers,
video seeking, a secure cookie, cross-site writes refused, the game played into the first choice
with no errors, and a reload offered to resume. 167 server and browser tests, 50 unit tests.

## 2026-11-13 — An orchestral soundtrack under every place
The author added two OpenGameArt tracks and chose to have them play under every place, retuned.
- **Licences (checked on each page):** "Adventure Intro Title [Cinematic, Epic]" by nene, CC0;
  "Epic Orchestral Fantasy Theme" by Markus Lindner, CC-BY 4.0, which needs a credit and a note
  of changes. Both are shown on the journey card and in the README.
- **Retuned:** they were in G minor and B minor; the game's music is A minor. `tools/music.py`
  moves the pitch (+2 and -2 semitones) keeping the speed, trims the intro's silence, cuts the
  loop's fade-out and joins its end to its start with a 4 s crossfade. Measured: both now read as
  A minor, the loop seam has no level jump, peaks sit about 3 dB below full scale.
- **Played:** the intro once as the journey begins, handing over to the loop, which runs under
  every place on the Music slider, about 15 dB down so the game's own music (built from the
  player's theme) stays on top. It dips for a sung line, is silent during the finale's song, and
  does not play in quiet mode. **Measured** in a test browser with sound; not heard by me.

## 2026-11-13 — A smooth opening
The author found the opening was not smooth when the site loads. Measured on the production build
over 20 Mbps and 5 Mbps connections:
- The scene renderer waited for every painting, depth map, storm picture and character (about
  10 MB) before showing the title's painting: 4–6 s of title over a dark screen at 20 Mbps, about
  17 s at 5 Mbps. It now loads only the title painting first, shows it, and fetches the rest in the
  background in the order the player meets it; a scene asked for early is shown when its art lands.
- The logo's reveal and glow animated filters (brightness, drop shadow) every frame, and its
  reveal started before the logo had downloaded; the logo was also downloaded twice. The opening now
  waits for the logo and painting (at most 3.5 s), then plays as one piece: the scene fades up and a
  sweep of light uncovers the logo, built only from moving and fading pre-drawn layers.
- The finale's code and 3D engine (0.57 MB) are a separate download fetched during the story; the
  opening's code went from 1.71 MB to 1.15 MB (0.34 MB compressed). The logo is preloaded.
**Result:** painting, logo and buttons appear together at 1.1 s (20 Mbps) and 2.7 s (5 Mbps); no
frame over 34 ms once the title is showing. 167 server and browser tests, 50 unit tests.
