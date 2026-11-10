import { Rectangle, Texture } from 'pixi.js';

/**
 * One texture atlas for every particle shape, drawn once on a 2D canvas. Sharing a
 * single base texture lets every effect live in one pooled ParticleContainer.
 */
export const CELL = 64;

export const TEX = {
  glow: 0, spark: 1, note1: 2, note2: 3, note3: 4, streak: 5, ring: 6, dot: 7,
  diamond: 8, runeA: 9, runeB: 10, runeC: 11, splash: 12, shard: 13, puff: 14, flake: 15,
} as const;
export type TexId = (typeof TEX)[keyof typeof TEX];

export function buildAtlas(): Texture[] {
  const cols = 8, rows = 2;
  const c = document.createElement('canvas');
  c.width = cols * CELL; c.height = rows * CELL;
  const g = c.getContext('2d')!;
  const at = (i: number) => ({ x: (i % cols) * CELL, y: Math.floor(i / cols) * CELL });
  const cell = (i: number, draw: (cx: number, cy: number) => void) => {
    const { x, y } = at(i);
    g.save();
    g.beginPath(); g.rect(x, y, CELL, CELL); g.clip();
    draw(x + CELL / 2, y + CELL / 2);
    g.restore();
  };
  const R = CELL / 2;

  cell(TEX.glow, (cx, cy) => {
    const gr = g.createRadialGradient(cx, cy, 0, cx, cy, R);
    gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(0.18, 'rgba(255,255,255,0.85)');
    gr.addColorStop(0.45, 'rgba(255,255,255,0.28)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = gr; g.fillRect(cx - R, cy - R, CELL, CELL);
  });
  cell(TEX.spark, (cx, cy) => {
    // Four-point sparkle with a soft core.
    const gr = g.createRadialGradient(cx, cy, 0, cx, cy, R * 0.5);
    gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = gr; g.fillRect(cx - R, cy - R, CELL, CELL);
    g.fillStyle = '#fff';
    g.beginPath();
    g.moveTo(cx, cy - R + 2); g.quadraticCurveTo(cx + 3, cy - 3, cx + R - 2, cy);
    g.quadraticCurveTo(cx + 3, cy + 3, cx, cy + R - 2); g.quadraticCurveTo(cx - 3, cy + 3, cx - R + 2, cy);
    g.quadraticCurveTo(cx - 3, cy - 3, cx, cy - R + 2); g.fill();
  });
  const glyph = (i: number, ch: string) => cell(i, (cx, cy) => {
    g.font = `${CELL * 0.72}px "Apple Symbols","Segoe UI Symbol","Noto Sans Symbols2",serif`;
    g.textAlign = 'center'; g.textBaseline = 'middle';
    g.shadowColor = '#fff'; g.shadowBlur = 8; g.fillStyle = '#fff';
    g.fillText(ch, cx, cy + 2);
  });
  glyph(TEX.note1, '♪'); glyph(TEX.note2, '♫'); glyph(TEX.note3, '♩');
  cell(TEX.streak, (cx, cy) => {
    const gr = g.createLinearGradient(0, cy - R, 0, cy + R);
    gr.addColorStop(0, 'rgba(255,255,255,0)'); gr.addColorStop(0.7, 'rgba(255,255,255,0.55)'); gr.addColorStop(1, 'rgba(255,255,255,1)');
    g.fillStyle = gr; g.fillRect(cx - 1.25, cy - R, 2.5, CELL);
  });
  cell(TEX.ring, (cx, cy) => {
    g.strokeStyle = '#fff'; g.lineWidth = 2.5; g.shadowColor = '#fff'; g.shadowBlur = 6;
    g.beginPath(); g.arc(cx, cy, R - 6, 0, Math.PI * 2); g.stroke();
  });
  cell(TEX.dot, (cx, cy) => { g.fillStyle = '#fff'; g.beginPath(); g.arc(cx, cy, R * 0.42, 0, Math.PI * 2); g.fill(); });
  cell(TEX.diamond, (cx, cy) => {
    g.fillStyle = '#fff'; g.shadowColor = '#fff'; g.shadowBlur = 6;
    g.beginPath(); g.moveTo(cx, cy - R + 6); g.lineTo(cx + R * 0.5, cy); g.lineTo(cx, cy + R - 6); g.lineTo(cx - R * 0.5, cy); g.closePath(); g.fill();
  });
  const rune = (i: number, draw: (cx: number, cy: number) => void) => cell(i, (cx, cy) => {
    g.strokeStyle = '#fff'; g.lineWidth = 3; g.lineCap = 'round'; g.lineJoin = 'round'; g.shadowColor = '#fff'; g.shadowBlur = 6;
    g.beginPath(); draw(cx, cy); g.stroke();
  });
  rune(TEX.runeA, (cx, cy) => { g.moveTo(cx, cy - 20); g.lineTo(cx, cy + 20); g.moveTo(cx, cy - 20); g.lineTo(cx + 14, cy - 6); g.lineTo(cx, cy + 4); g.moveTo(cx - 12, cy + 12); g.lineTo(cx + 12, cy + 12); });
  rune(TEX.runeB, (cx, cy) => { g.moveTo(cx - 14, cy + 18); g.lineTo(cx, cy - 20); g.lineTo(cx + 14, cy + 18); g.moveTo(cx - 8, cy + 2); g.lineTo(cx + 8, cy + 2); g.moveTo(cx, cy - 20); g.lineTo(cx, cy - 8); });
  rune(TEX.runeC, (cx, cy) => { g.arc(cx, cy, 16, Math.PI * 0.2, Math.PI * 1.8); g.moveTo(cx - 16, cy); g.lineTo(cx + 18, cy); g.moveTo(cx + 6, cy - 14); g.lineTo(cx + 6, cy + 14); });
  cell(TEX.splash, (cx, cy) => {
    g.strokeStyle = '#fff'; g.lineWidth = 2; g.lineCap = 'round';
    g.beginPath(); g.ellipse(cx, cy + 8, R - 8, 7, 0, Math.PI, Math.PI * 2); g.stroke();
    g.beginPath(); g.moveTo(cx - 8, cy + 4); g.lineTo(cx - 13, cy - 10); g.moveTo(cx + 8, cy + 4); g.lineTo(cx + 13, cy - 10); g.moveTo(cx, cy + 2); g.lineTo(cx, cy - 14); g.stroke();
  });
  cell(TEX.shard, (cx, cy) => {
    g.fillStyle = '#fff';
    g.beginPath(); g.moveTo(cx - 12, cy + 16); g.lineTo(cx + 2, cy - 20); g.lineTo(cx + 16, cy + 8); g.closePath(); g.fill();
  });
  cell(TEX.puff, (cx, cy) => {
    for (const [dx, dy, r] of [[-8, 4, 18], [8, 2, 20], [0, -6, 17]] as const) {
      const gr = g.createRadialGradient(cx + dx, cy + dy, 0, cx + dx, cy + dy, r);
      gr.addColorStop(0, 'rgba(255,255,255,0.55)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
      g.fillStyle = gr; g.fillRect(cx - R, cy - R, CELL, CELL);
    }
  });
  cell(TEX.flake, (cx, cy) => {
    const gr = g.createRadialGradient(cx, cy, 0, cx, cy, R * 0.6);
    gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(0.5, 'rgba(255,255,255,0.5)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = gr; g.fillRect(cx - R, cy - R, CELL, CELL);
  });

  const base = Texture.from(c);
  return Array.from({ length: cols * rows }, (_, i) => {
    const { x, y } = at(i);
    return new Texture({ source: base.source, frame: new Rectangle(x, y, CELL, CELL) });
  });
}
