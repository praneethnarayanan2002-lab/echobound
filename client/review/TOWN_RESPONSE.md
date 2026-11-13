# EchoBound: the town answers

The finale now uses the existing purple-and-gold paintings as registered layers. The bell's answer sends warm light along the town's terraces. After the existing film and title, the light continues into one street: lanterns and windows brighten, two doors turn open, then four groups of neighbours emerge in sequence. A slow camera push and light on the wet paving tie the street together. The movement settles into the exact original populated painting.

## Preserved presentation

The existing town-wakes video, LastNoteTitle component, and all title styling were preserved exactly. The film still starts at coda beat 5, the title at 9.6, and the street at 17. The title's font, position, ribbon, stars, notes, and timing remain as they were when this work resumed. The earlier bell/clapper animation was not edited.

## New sequence

| Event | Beats after the coda starts |
| --- | ---: |
| Town light begins | 0.25 |
| Existing town film begins | 5 |
| Existing “The Last Note” reveal | 9.6 |
| Street comes into view | 17 |
| Light travels along the street | 17.75 |
| Doors begin opening | 20.25, 21 |
| Neighbours emerge in four groups | 22.5, 23, 23.75, 24.25 |
| Final hold ends | 30 |

All new motion and musical cues read the same song clock, including in quiet mode. Pause holds the new camera, light, doors, character movement, and caption. Reduced-motion mode retains the game's existing still-image presentation; the renderer also supports gentle, stationary transitions for previewing. Reduced flashes softens the new glow. If graphics or artwork loading fails, a still-image fallback keeps the finale visible.

This is layered painted animation with projected door hinges and small character movements. It preserves the existing art; it is not a fully rigged 3D crowd or a newly generated video. No paid generation or new package was needed.

## Review

- `town-response-preview.mp4` is a silent recording of the new street animation. The game keeps its score and accompanying cues.
- `town-response.html` is a development-only review page. With the client development server running, open `/review/town-response.html`. It includes a coda scrubber, scene checkpoints, pause, reduced motion, and a full game finale preview using a fixture. It does not save a player run or change stored settings.
- Review materials are outside `public`, so the normal production build does not include them.

## Validation

- Production build passed; all 50 tests passed, covering 57 song routes, cue ordering, positive note durations, and preserved title timing.
- Browser inspection covered the actual full finale, door and character transitions, a stable paused frame, and the renderer's reduced-motion final frame. No browser errors were reported.
- Title component, title CSS, film file, film markup, and title markup matched their saved pre-change versions exactly.
- Lint has no new warnings; three existing warnings remain in Meter, BeatStrip, and DebugOverlay. The existing large-bundle advisory remains.

## Implementation

- `src/shared/townWake.ts`: shared score cues.
- `src/three/townWakeArtwork.ts`: masks traced around the existing doors and neighbours.
- `src/three/townWakeRenderer.ts`: light propagation, door projection, character compositing, and camera.
- `src/ui/TownWake.tsx`: loading/fallback, visibility, caption, and score-clock integration.
- `src/ui/SongPerformance.tsx`: connects the new town and street scenes around the preserved film/title.
- `src/audio/song.ts`: quiet musical responses accompany the street events.

The renderer uses one bounded-resolution graphics pass, stops redrawing unchanged paused/settled frames, and releases resources when the performance closes.
