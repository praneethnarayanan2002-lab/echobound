import { memo, useMemo, type ReactNode } from 'react';
import type { ForegroundKind } from './scenes';

/**
 * Crisp paper-cut silhouettes in front of the painted plate. They move more than the
 * plate under the pointer (stronger parallax), sway with the wind, and frame the scene.
 * Pure SVG, generated from a seeded random so every load looks the same.
 */

function rng(seed: number) {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const INK = '#090820';
const INK_SOFT = '#14123a';

/** A leafy spray growing from (x, y) at an angle. */
function Spray({ x, y, angle, length, seed, leaves = 16, size = 30, fill = INK }: {
  x: number; y: number; angle: number; length: number; seed: number; leaves?: number; size?: number; fill?: string;
}) {
  const parts = useMemo(() => {
    const r = rng(seed);
    const out: ReactNode[] = [];
    const rad = (angle * Math.PI) / 180;
    const bend = (r() - 0.5) * 0.9;
    let d = `M ${x} ${y}`;
    for (let i = 1; i <= leaves; i++) {
      const t = i / leaves;
      const a = rad + bend * t * t;
      const cx = x + Math.cos(a) * length * t, cy = y + Math.sin(a) * length * t;
      d += ` L ${cx.toFixed(1)} ${cy.toFixed(1)}`;
      const side = i % 2 ? 1 : -1;
      const la = ((a * 180) / Math.PI) + side * (48 + r() * 30);
      const s = size * (1.05 - t * 0.55) * (0.75 + r() * 0.5);
      out.push(<ellipse key={i} cx={cx} cy={cy} rx={s} ry={s * 0.4} fill={fill}
        transform={`rotate(${la.toFixed(1)} ${cx.toFixed(1)} ${cy.toFixed(1)}) translate(${(s * 0.8).toFixed(1)} 0)`} />);
    }
    out.unshift(<path key="stem" d={d} stroke={fill} strokeWidth={size * 0.16} fill="none" strokeLinecap="round" />);
    return out;
  }, [x, y, angle, length, seed, leaves, size, fill]);
  return <g>{parts}</g>;
}

function Corners({ seed, lush = 1 }: { seed: number; lush?: number }) {
  return (
    <>
      <g className="fg-sway fg-sway-a" style={{ transformOrigin: '0px 900px' }}>
        <Spray x={-20} y={910} angle={-52} length={300 * lush} seed={seed + 1} size={36} />
        <Spray x={-30} y={860} angle={-25} length={270 * lush} seed={seed + 2} size={32} />
        <Spray x={60} y={930} angle={-75} length={220 * lush} seed={seed + 3} size={28} fill={INK_SOFT} />
      </g>
      <g className="fg-sway fg-sway-b" style={{ transformOrigin: '1600px 900px' }}>
        <Spray x={1620} y={910} angle={-128} length={300 * lush} seed={seed + 5} size={36} />
        <Spray x={1630} y={850} angle={-155} length={260 * lush} seed={seed + 6} size={32} />
        <Spray x={1540} y={935} angle={-105} length={210 * lush} seed={seed + 7} size={28} fill={INK_SOFT} />
      </g>
    </>
  );
}

function TopBoughs({ seed }: { seed: number }) {
  return (
    <g className="fg-sway fg-sway-c" style={{ transformOrigin: '800px 0px' }}>
      <Spray x={-20} y={-10} angle={28} length={340} seed={seed + 11} size={34} />
      <Spray x={1620} y={-10} angle={152} length={330} seed={seed + 13} size={34} />
      <Spray x={1480} y={-20} angle={128} length={220} seed={seed + 14} size={28} fill={INK_SOFT} />
    </g>
  );
}

export const Foreground = memo(function Foreground({ kind, sceneKey }: { kind: ForegroundKind; sceneKey: string }) {
  if (kind === 'none') return null;
  const seed = Array.from(sceneKey).reduce((n, ch) => n + ch.charCodeAt(0), 0);
  return (
    <svg key={sceneKey} className={`foreground fg-${kind}`} viewBox="0 0 1600 900" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
      <g className="fg-depth-near">
        <Corners seed={seed} lush={0.8} />
        {kind === 'boughs' && <TopBoughs seed={seed} />}
      </g>
    </svg>
  );
});
