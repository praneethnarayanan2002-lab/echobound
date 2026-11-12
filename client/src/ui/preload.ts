import { hasAsset } from '../assets';
import type { SceneBeats } from '../state/types';
import { portraitFor } from './portraits';

/**
 * Pictures fetched and decoded before the moment they are shown. A picture that is fetched and
 * decoded as it first appears holds its frame up, which is seen as a catch in the motion just as
 * a portrait, a memory or a cut-in arrives. Kept here so the decoded pictures stay in memory.
 */
const kept = new Map<string, HTMLImageElement>();

export function warmImages(urls: Iterable<string | null | undefined>): void {
  for (const url of urls) {
    if (!url || kept.has(url)) continue;
    const img = new Image();
    img.decoding = 'async';
    img.src = url;
    kept.set(url, img);
    void img.decode().catch(() => { /* a missing picture is simply not shown */ });
  }
}

const MEMORY_FACES: Record<string, string> = { grove: 'mother-gentle-smile', tower: 'mother-singing', bell: 'mother-singing' };

/** Everything a place's beats will show: who speaks (and you, answering), the stair's helpers, the memory. */
export function warmBeats(beats: SceneBeats | null): void {
  if (!beats) return;
  const urls: (string | null | undefined)[] = [];
  const talk = beats.talk;
  const speakers = [...(talk?.lines ?? []), ...(talk?.replies.map((r) => r.response) ?? []), ...(talk?.closing ?? []), ...(beats.stair?.helpers ?? [])];
  for (const line of speakers) urls.push(portraitFor(line.speaker, line.mood)?.url);
  for (const mood of ['neutral', 'determined', 'sad', 'smiling', 'surprised']) urls.push(portraitFor('traveler', mood)?.url);
  const place = beats.memory?.place;
  if (place) {
    urls.push(hasAsset('memory', place) ? `/art/memory-${place}.webp` : `/art/${place}-960.webp`);
    const face = MEMORY_FACES[place];
    if (face && hasAsset('portraits', face)) urls.push(`/art/portraits/${face}.webp`);
  }
  warmImages(urls);
}
