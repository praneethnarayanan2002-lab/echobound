import { hasAsset } from '../assets';
import type { VocalSpan } from './song';
import generated from './vocals.generated.json';

const SPANS = generated as Record<string, VocalSpan>;

/**
 * The recorded vocal clips the song may use, by name. Empty when the player has chosen the
 * synthesized voice, or when the art pack holds no clips: the built-in singer then takes every line.
 */
export function vocalsFor(choice: 'recorded' | 'synth'): Record<string, VocalSpan> {
  if (choice === 'synth') return {};
  const out: Record<string, VocalSpan> = {};
  for (const [name, span] of Object.entries(SPANS)) if (hasAsset('vocals', name)) out[name] = span;
  return out;
}

export const hasRecordedVocals = (): boolean => Object.keys(SPANS).some((n) => hasAsset('vocals', n));
/** Fitted clips are WAV (exact timing, no encoder padding); a clip used as supplied is the MP3 it came as. */
export const vocalUrl = (name: string): string => `/audio/vocals/${name}.${SPANS[name]?.ext ?? 'mp3'}`;
