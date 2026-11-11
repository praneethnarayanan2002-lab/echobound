import { pickAsset } from '../assets';

/** Characters' full-body sprites stand in for portraits until painted portraits arrive. */
const SPRITE: Record<string, string> = {
  conductor: 'char_conductor', wick: 'char_wick', maren: 'char_maren', keeper: 'char_keeper', echo: 'char_echo', moth: 'char_moth_up', traveler: 'char_traveler',
};

/** When a character has no portrait for a mood, the closest expression they do have. */
const NEAREST: Record<string, string[]> = {
  kind: ['kind', 'proud', 'gentle-smile', 'smiling'], grave: ['grave', 'sorrowful', 'sad'], startled: ['startled', 'surprised'],
  sorrowful: ['sorrowful', 'sad', 'grave'], proud: ['proud', 'kind', 'smiling'], tired: ['tired', 'sad'], light: ['light'],
};

/** The picture for a speaker in a mood: a painted portrait if there is one, else the sprite. Null for narration. */
export function portraitFor(speaker: string, mood: string): { url: string; painted: boolean } | null {
  const painted = pickAsset('portraits', ...(NEAREST[mood] ?? [mood]).map((m) => `${speaker}-${m}`), `${speaker}-neutral`, speaker);
  if (painted) return { url: `/art/portraits/${painted}.webp`, painted: true };
  return SPRITE[speaker] ? { url: `/art/${SPRITE[speaker]}.webp`, painted: false } : null;
}
