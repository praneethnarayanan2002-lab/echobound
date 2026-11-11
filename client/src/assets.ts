import generated from './assets.generated.json';

/**
 * Optional art and sound. The game is complete without any of it: every item here has a
 * built-in stand-in. When a file with the expected name is added to the art pack and
 * `tools/prepare_art.py` is run, it is listed in `assets.generated.json` and used instead.
 */
export type AssetKind = 'storm' | 'lightning' | 'circles' | 'portraits' | 'memory' | 'vocals' | 'cutins' | 'fx' | 'scenes' | 'props';

const LISTS = generated as Record<AssetKind, string[]>;

export const hasAsset = (kind: AssetKind, name: string): boolean => LISTS[kind]?.includes(name) ?? false;

/** The first of the candidate names that exists, or null. */
export const pickAsset = (kind: AssetKind, ...names: string[]): string | null => names.find((n) => hasAsset(kind, n)) ?? null;
