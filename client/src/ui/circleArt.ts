import type { PartId } from '../audio/song';

/**
 * Magic circles, the mark the song leaves on the world. Each part of the song has its own:
 * an outer ring of runes, a middle figure, and an emblem at the center. They are drawn here
 * as line art so they are sharp at any size; painted circles from the art pack replace them
 * when present. Returned as three SVG documents so the rings can turn against each other.
 */
const NS = 'xmlns="http://www.w3.org/2000/svg" viewBox="-100 -100 200 200"';
const pt = (r: number, deg: number) => `${(r * Math.cos((deg * Math.PI) / 180)).toFixed(2)},${(r * Math.sin((deg * Math.PI) / 180)).toFixed(2)}`;
const poly = (points: number, r: number, turn = 0) => Array.from({ length: points }, (_, i) => pt(r, turn + (i * 360) / points)).join(' ');
/** A star drawn by joining every `skip`-th point. */
const star = (points: number, skip: number, r: number, turn = 0) =>
  Array.from({ length: points }, (_, i) => pt(r, turn + (i * skip * 360) / points)).join(' ');

/** Small marks set around a ring: a note, a diamond, a forked rune, a barred rune. */
const GLYPHS = [
  'M-1.6,2.6a1.7,1.3 0 1,0 3.4,0a1.7,1.3 0 1,0 -3.4,0M1.8,2.6V-4l3,1.4',
  'M0,-4L2.6,0L0,4L-2.6,0Z',
  'M0,4V-4M0,-1L-2.6,-4M0,-1L2.6,-4',
  'M-2,4V-4L2,4V-4M-3,0H3',
  'M0,-4V4M-2.6,-1.5L2.6,1.5',
  'M-2.4,-3.6H2.4L-2.4,3.6H2.4',
];

function outerRing(seed: number): string {
  let ticks = '';
  for (let i = 0; i < 72; i++) ticks += `<path d="M${pt(i % 6 === 0 ? 80.5 : 83, i * 5)}L${pt(86, i * 5)}"/>`;
  let glyphs = '';
  for (let i = 0; i < 16; i++) {
    const a = i * 22.5 + 11.25;
    glyphs += `<path transform="translate(${pt(91.5, a)}) rotate(${a + 90}) scale(0.92)" d="${GLYPHS[(i * 5 + seed) % GLYPHS.length]}"/>`;
  }
  return `<circle r="97.5"/><circle r="86" stroke-width="0.8"/><circle r="79" stroke-width="0.6" stroke-dasharray="1.5 3"/>${ticks}${glyphs}`;
}

const MIDDLE: Record<PartId, string> = {
  // Two squares turned against each other: the four-point star of the station post.
  melody: `<circle r="72"/><polygon points="${poly(4, 72)}"/><polygon points="${poly(4, 72, 45)}"/><circle r="50.9" stroke-width="0.7"/>${[0, 90, 180, 270].map((a) => `<circle cx="${pt(72, a).split(',')[0]}" cy="${pt(72, a).split(',')[1]}" r="3.4"/>`).join('')}`,
  // Six overlapping petals, like wings folded around a light.
  harmony: `<circle r="72"/>${[0, 60, 120, 180, 240, 300].map((a) => `<circle cx="${pt(36, a).split(',')[0]}" cy="${pt(36, a).split(',')[1]}" r="36"/>`).join('')}<circle r="36" stroke-width="0.7"/>`,
  // Rings spreading, and the line of a heartbeat across them.
  rhythm: `<circle r="72"/><circle r="62" stroke-dasharray="7 4"/><circle r="52" stroke-dasharray="2 5"/><polygon points="${poly(3, 72, -90)}"/><polygon points="${poly(3, 72, 90)}"/>`,
  // Two moons facing each other.
  voice: `<circle r="72"/><circle cx="-18" r="54"/><circle cx="18" r="54"/><polygon points="${star(5, 2, 72, -90)}" stroke-width="0.7"/>`,
  // The great seal: an eight-point star in a ring of beads.
  bell: `<circle r="72"/><polygon points="${star(8, 3, 72, -90)}"/><circle r="55" stroke-width="0.7"/>${Array.from({ length: 16 }, (_, i) => `<circle cx="${pt(64, i * 22.5).split(',')[0]}" cy="${pt(64, i * 22.5).split(',')[1]}" r="2.2"/>`).join('')}`,
};

const CENTER: Record<PartId, string> = {
  // A lantern inside a four-point star.
  melody: `<circle r="30"/><path d="M0,-27L5,-5L27,0L5,5L0,27L-5,5L-27,0L-5,-5Z" stroke-width="0.8"/><path d="M-7,-8H7L9,10H-9ZM-5,-8L-3,-14H3L5,-8M-2,-14a2,2 0 1,1 4,0M0,-2V6" stroke-width="1.4"/>`,
  // A moth, wings open.
  harmony: `<circle r="30"/><path d="M0,-9V11M0,-6C-8,-20 -24,-16 -22,-3C-21,5 -9,5 0,0M0,-6C8,-20 24,-16 22,-3C21,5 9,5 0,0M0,2C-7,5 -16,10 -12,17C-8,22 -2,14 0,8M0,2C7,5 16,10 12,17C8,22 2,14 0,8M0,-9L-4,-16M0,-9L4,-16" stroke-width="1.3"/>`,
  // Ripples, and a pulse through the middle.
  rhythm: `<circle r="30"/><circle r="21" stroke-width="0.8"/><circle r="12" stroke-width="0.8"/><path d="M-27,0H-12L-7,-13L-1,13L5,-8L9,0H27" stroke-width="1.5"/>`,
  // Twin crescents around a single point of light.
  voice: `<circle r="30"/><path d="M-4,-20A20,20 0 1,0 -4,20A15,20 0 1,1 -4,-20ZM4,-20A20,20 0 1,1 4,20A15,20 0 1,0 4,-20Z" stroke-width="1.3"/><circle r="2.6"/>`,
  // The bell, with the station's star above it.
  bell: `<circle r="30"/><path d="M-13,12C-9,6 -9,-4 -6,-10C-4,-15 4,-15 6,-10C9,-4 9,6 13,12ZM-15,12H15M0,12V16M-2.2,17.5a2.2,2.2 0 1,0 4.4,0a2.2,2.2 0 1,0 -4.4,0" stroke-width="1.4"/><path d="M0,-27L1.6,-21.6L7,-20L1.6,-18.4L0,-13L-1.6,-18.4L-7,-20L-1.6,-21.6Z" stroke-width="0.9"/>`,
};

const wrap = (body: string, width: number) => `<svg ${NS} fill="none" stroke="currentColor" stroke-width="${width}" stroke-linecap="round" stroke-linejoin="round">${body}</svg>`;

export interface CircleArt { outer: string; middle: string; center: string }

export function circleArt(part: PartId): CircleArt {
  const seed = { melody: 0, harmony: 1, rhythm: 2, voice: 3, bell: 4 }[part];
  return { outer: wrap(outerRing(seed), 1.1), middle: wrap(MIDDLE[part], 1.0), center: wrap(CENTER[part], 1.0) };
}

/** One layer as an image URL, in a given color, for places that need a picture (WebGL textures). */
export function circleDataUrl(svg: string, color = '#ffffff'): string {
  // A fixed pixel size, so the browser rasterizes the drawing large enough for a texture.
  const sized = svg.replace('<svg ', '<svg width="1024" height="1024" ').replace('stroke="currentColor"', `stroke="${color}"`);
  return `data:image/svg+xml;utf8,${encodeURIComponent(sized)}`;
}
