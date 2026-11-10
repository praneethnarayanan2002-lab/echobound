import { memo, useMemo, type ReactNode } from 'react';
import type { ForegroundKind } from './scenes';

/**
 * Crisp paper-cut silhouettes in front of the painted plate. They move more than the
 * plate under the pointer (stronger parallax), sway on their own, and frame the scene.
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

function Lantern({ x, y, drop = 90, lit = true, scale = 1, delay = 0, id }: { x: number; y: number; drop?: number; lit?: boolean; scale?: number; delay?: number; id?: string }) {
  return (
    <g className="fg-lantern" style={{ transformOrigin: `${x}px ${y}px`, animationDelay: `${delay}s` }} data-lantern={id} data-lit={lit}>
      <line x1={x} y1={y} x2={x} y2={y + drop} stroke={INK} strokeWidth={3 * scale} />
      <g transform={`translate(${x} ${y + drop}) scale(${scale})`}>
        {lit && <circle r="70" fill="url(#lanternGlow)" className="fg-lantern-glow" />}
        <path d="M -9 0 L 9 0 L 7 -7 L -7 -7 Z M -14 4 L 14 4 L 11 38 L -11 38 Z M -8 38 L 8 38 L 5 46 L -5 46 Z" fill={INK} />
        <path d="M -10 7 L 10 7 L 8 35 L -8 35 Z" fill={lit ? '#ffcf7a' : '#1d1b44'} className={lit ? 'fg-lantern-flame' : ''} />
        <path d="M 0 7 L 0 35 M -9 20 L 9 20" stroke={INK} strokeWidth="2" />
      </g>
    </g>
  );
}

function Corners({ seed, lush = 1 }: { seed: number; lush?: number }) {
  return (
    <>
      <g className="fg-sway fg-sway-a" style={{ transformOrigin: '0px 900px' }}>
        <Spray x={-20} y={910} angle={-52} length={330 * lush} seed={seed + 1} size={38} />
        <Spray x={-30} y={860} angle={-25} length={300 * lush} seed={seed + 2} size={34} />
        <Spray x={60} y={930} angle={-75} length={250 * lush} seed={seed + 3} size={30} fill={INK_SOFT} />
        <Spray x={140} y={930} angle={-38} length={230 * lush} seed={seed + 4} size={28} />
      </g>
      <g className="fg-sway fg-sway-b" style={{ transformOrigin: '1600px 900px' }}>
        <Spray x={1620} y={910} angle={-128} length={330 * lush} seed={seed + 5} size={38} />
        <Spray x={1630} y={850} angle={-155} length={290 * lush} seed={seed + 6} size={34} />
        <Spray x={1540} y={935} angle={-105} length={240 * lush} seed={seed + 7} size={30} fill={INK_SOFT} />
        <Spray x={1460} y={935} angle={-142} length={220 * lush} seed={seed + 8} size={28} />
      </g>
    </>
  );
}

function TopBoughs({ seed }: { seed: number }) {
  return (
    <g className="fg-sway fg-sway-c" style={{ transformOrigin: '800px 0px' }}>
      <Spray x={-20} y={-10} angle={28} length={380} seed={seed + 11} size={36} />
      <Spray x={120} y={-20} angle={52} length={250} seed={seed + 12} size={30} fill={INK_SOFT} />
      <Spray x={1620} y={-10} angle={152} length={360} seed={seed + 13} size={36} />
      <Spray x={1480} y={-20} angle={128} length={240} seed={seed + 14} size={30} fill={INK_SOFT} />
    </g>
  );
}

/** The Lantern Grove is built here: there is no painted plate for it. The story panel
 *  covers the left third on wide screens, so the grove's subjects sit center and right. */
function Grove() {
  const far = useMemo(() => {
    const r = rng(77);
    return Array.from({ length: 12 }, (_, i) => {
      const x = 30 + i * 136 + r() * 70, w = 10 + r() * 20, lean = (r() - 0.5) * 50;
      return <path key={i} d={`M ${x + lean} -10 L ${x + lean + w} -10 L ${x + w * 1.9} 910 L ${x - w * 0.9} 910 Z`} fill="url(#farTrunk)" opacity={0.45 + r() * 0.4} />;
    });
  }, []);
  const mushrooms = useMemo(() => {
    const r = rng(404);
    const spots = [[650, 806], [694, 822], [742, 808], [905, 826], [948, 812], [1185, 822], [1232, 806], [1276, 826], [1420, 812], [1466, 828], [1530, 814], [420, 824], [120, 818]];
    return spots.map(([x, y], i) => {
      const s = 0.8 + r() * 1.0, hue = i % 3 === 0 ? '#ff7ac8' : i % 3 === 1 ? '#5ef3ff' : '#8dffb0';
      return (
        <g key={i} transform={`translate(${x} ${y}) scale(${s})`} className="fg-mushroom" style={{ animationDelay: `${(i * 0.37) % 3}s` }} data-mushroom>
          <circle r="30" cy="-18" fill={`url(#shroom${i % 3})`} />
          <path d="M -3 0 L -2 -16 L 2 -16 L 3 0 Z" fill="#d9f6ff" opacity="0.85" />
          <path d="M -15 -15 Q 0 -36 15 -15 Q 0 -10 -15 -15 Z" fill={hue} />
          <circle cx="-5" cy="-21" r="2" fill="#fff" opacity="0.85" /><circle cx="5" cy="-19" r="1.5" fill="#fff" opacity="0.7" />
        </g>
      );
    });
  }, []);
  const trunk = (x: number, w: number, lean: number, key: string, fill = '#0d0c2b') => (
    <path key={key} fill={fill}
      d={`M ${x - w * 0.5 + lean} -10 C ${x - w * 0.7} 300, ${x - w * 0.9} 600, ${x - w * 1.5} 910 L ${x + w * 1.6} 910 C ${x + w * 0.8} 600, ${x + w * 0.6} 300, ${x + w * 0.5 + lean} -10 Z`} />
  );
  return (
    <>
      <g className="fg-depth-far">
        <rect x="-80" y="-40" width="1760" height="980" fill="url(#groveFog)" />
        {far}
        <polygon points="760,0 900,0 720,900 500,900" fill="#ffe6a8" opacity="0.06" />
        <polygon points="1180,0 1290,0 1440,900 1240,900" fill="#bff3ff" opacity="0.05" />
        <ellipse cx="1300" cy="470" rx="330" ry="250" fill="url(#lanternGlow)" opacity="0.5" />
      </g>
      <g className="fg-depth-mid">
        {trunk(140, 50, 20, 't0')}
        {trunk(600, 38, -16, 't1')}
        {trunk(1005, 30, 12, 't2')}
        {trunk(1395, 46, -10, 't3')}
        <path d="M 600 210 C 700 170, 820 200, 1000 160 M 1000 280 C 1100 240, 1200 250, 1290 200 M 1395 240 C 1330 210, 1250 220, 1200 190 M 150 260 C 260 220, 380 260, 470 210 M 1400 330 C 1470 300, 1540 320, 1600 290"
          stroke="#0d0c2b" strokeWidth="13" fill="none" strokeLinecap="round" />
        {/* The web of dead light, strung between two trunks, with the moth caught in it. */}
        <g className="fg-web" data-web>
          <g stroke="#cbbcff" strokeWidth="1.5" opacity="0.6" fill="none">
            <path d="M 610 270 L 1000 510 M 610 510 L 1000 270 M 805 240 L 805 540 M 600 390 L 1010 390" />
            <path d="M 805 390 m -40 0 a 40 27 0 1 0 80 0 a 40 27 0 1 0 -80 0 M 805 390 m -92 0 a 92 62 0 1 0 184 0 a 92 62 0 1 0 -184 0 M 805 390 m -150 0 a 150 100 0 1 0 300 0 a 150 100 0 1 0 -300 0" />
          </g>
          <g className="fg-moth" transform="translate(805 390)" data-moth>
            <circle r="46" fill="url(#mothGlow)" />
            <path d="M 0 0 C -22 -26, -40 -12, -30 6 C -24 16, -8 10, 0 0 Z M 0 0 C 22 -26, 40 -12, 30 6 C 24 16, 8 10, 0 0 Z" fill="#ffe9b0" className="fg-moth-wings" />
            <ellipse rx="3.5" ry="9" fill="#fff6dc" />
          </g>
        </g>
        <Lantern x={330} y={236} drop={70} lit={false} id="g0" delay={0.2} />
        <Lantern x={690} y={186} drop={64} lit={false} id="g1" delay={1.1} scale={0.9} />
        <Lantern x={930} y={176} drop={56} lit={false} id="g2" delay={0.6} scale={0.85} />
        <Lantern x={1110} y={246} drop={84} lit={false} id="g3" delay={1.7} />
        <Lantern x={1290} y={200} drop={150} lit scale={1.5} id="bright" delay={0.4} />
        <Lantern x={1500} y={306} drop={70} lit={false} id="g4" delay={0.9} scale={0.9} />
        <path d="M -80 800 Q 400 762 800 796 T 1680 786 L 1680 940 L -80 940 Z" fill="url(#groveGround)" />
        <path d="M 1010 800 Q 1120 720 1260 610 Q 1210 720 1150 804 Z" fill="#ffd98a" opacity="0.07" />
        {mushrooms}
        {/* The Keeper of Echoes, small in the dark, lantern raised. */}
        <g transform="translate(1085 770) scale(1.15)" className="fg-keeper" data-keeper>
          <ellipse cx="20" cy="46" rx="150" ry="20" fill="#ffd98a" opacity="0.14" />
          <circle cx="44" cy="-34" r="150" fill="url(#lanternGlow)" className="fg-lantern-glow" />
          <path d="M -6 -92 L 14 -128 L 30 -90 Q 44 -84 40 -70 L 32 -66 Q 46 -30 50 44 L -34 44 Q -30 -30 -16 -66 L -26 -72 Q -22 -88 -6 -92 Z" fill="#2a2266" stroke="#8a78e0" strokeWidth="2" />
          <path d="M -14 -62 Q -50 -48 -74 -62 Q -56 -38 -20 -46 Z" fill="#7a5fd0" className="fg-scarf" />
          <path d="M 30 -90 Q 44 -84 40 -70 L 32 -66 Q 46 -30 50 44 L 38 44 Q 36 -30 24 -64 Z" fill="#ffcf7a" opacity="0.55" />
          <path d="M 26 -52 L 46 -44" stroke="#1a1642" strokeWidth="7" strokeLinecap="round" />
          <path d="M 38 -40 L 50 -40 L 48 -18 L 40 -18 Z" fill="#ffd27a" className="fg-lantern-flame" data-keeper-lantern /><path d="M 36 -42 L 52 -42 M 39 -16 L 49 -16 M 44 -42 L 44 -48" stroke="#0b0a22" strokeWidth="3" />
        </g>
      </g>
      <g className="fg-depth-near">
        <path d="M -80 -60 L 1680 -60 L 1680 60 Q 1540 140 1420 70 Q 1290 150 1160 60 Q 1040 120 920 50 Q 800 140 660 60 Q 520 130 400 60 Q 260 140 140 70 Q 30 110 -80 60 Z" fill={INK} />
        <TopBoughs seed={300} />
        <Corners seed={310} lush={1.1} />
        <path d="M -80 876 Q 300 846 620 880 T 1680 868 L 1680 940 L -80 940 Z" fill={INK} />
      </g>
    </>
  );
}

function Kind({ kind }: { kind: ForegroundKind }) {
  switch (kind) {
    case 'leaves':
      return <g className="fg-depth-near"><Corners seed={10} lush={0.85} /></g>;
    case 'town':
      return <g className="fg-depth-near"><Corners seed={20} lush={0.8} /></g>;
    case 'station':
      return (
        <g className="fg-depth-near">
          <Corners seed={30} lush={0.7} />
          <Lantern x={1500} y={-10} drop={150} scale={1.5} delay={0.3} id="st0" />
          <Spray x={1640} y={-20} angle={150} length={300} seed={33} size={34} />
        </g>
      );
    case 'grove':
      return <Grove />;
    case 'bridge':
      return (
        <g className="fg-depth-near">
          <path d="M -40 910 L -40 560 Q 40 600 70 700 Q 150 720 190 820 Q 260 850 300 910 Z" fill={INK} />
          <path d="M 1640 910 L 1640 520 Q 1560 580 1540 690 Q 1460 730 1430 830 Q 1380 860 1340 910 Z" fill={INK} />
          <Spray x={20} y={640} angle={-40} length={200} seed={41} size={26} />
          <Spray x={1590} y={600} angle={-140} length={210} seed={42} size={26} />
          <Lantern x={96} y={520} drop={60} scale={1.25} delay={0.5} id="br0" />
          <Lantern x={1512} y={470} drop={70} scale={1.25} delay={1.3} id="br1" />
        </g>
      );
    case 'tower':
      return (
        <g className="fg-depth-near">
          <path d="M -40 -40 L 70 -40 L 44 910 L -40 910 Z" fill={INK} />
          <path d="M -40 -40 L 1640 -40 L 1640 26 Q 800 80 -40 26 Z" fill={INK} />
          <Spray x={30} y={930} angle={-60} length={260} seed={51} size={30} />
          <Spray x={1620} y={920} angle={-125} length={280} seed={52} size={32} />
          <Lantern x={1440} y={0} drop={130} scale={1.3} delay={0.8} id="tw0" />
        </g>
      );
    case 'bell':
      return (
        <g className="fg-depth-near">
          <path d="M -40 -40 L 90 -40 Q 60 300 74 910 L -40 910 Z" fill={INK} />
          <path d="M 1640 -40 L 1510 -40 Q 1540 300 1526 910 L 1640 910 Z" fill={INK} />
          <path d="M -40 -40 L 1640 -40 L 1640 40 Q 1200 -10 800 50 Q 400 -10 -40 40 Z" fill={INK} />
        </g>
      );
    default:
      return null;
  }
}

export const Foreground = memo(function Foreground({ kind, sceneKey }: { kind: ForegroundKind; sceneKey: string }) {
  if (kind === 'none') return null;
  return (
    <svg key={sceneKey} className={`foreground fg-${kind}`} viewBox="0 0 1600 900" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
      <defs>
        <radialGradient id="lanternGlow">
          <stop offset="0" stopColor="#ffd98a" stopOpacity="0.75" /><stop offset="0.35" stopColor="#ffb84a" stopOpacity="0.28" /><stop offset="1" stopColor="#ffb84a" stopOpacity="0" />
        </radialGradient>
        <radialGradient id="mothGlow">
          <stop offset="0" stopColor="#fff3c4" stopOpacity="0.8" /><stop offset="1" stopColor="#ffd98a" stopOpacity="0" />
        </radialGradient>
        <linearGradient id="groveFog" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#0b0a26" stopOpacity="0.72" /><stop offset="0.42" stopColor="#10204a" stopOpacity="0.2" /><stop offset="0.8" stopColor="#123456" stopOpacity="0.5" /><stop offset="1" stopColor="#0b0a26" stopOpacity="0.85" />
        </linearGradient>
        <radialGradient id="shroom0"><stop offset="0" stopColor="#ff7ac8" stopOpacity="0.5" /><stop offset="1" stopColor="#ff7ac8" stopOpacity="0" /></radialGradient>
        <radialGradient id="shroom1"><stop offset="0" stopColor="#5ef3ff" stopOpacity="0.5" /><stop offset="1" stopColor="#5ef3ff" stopOpacity="0" /></radialGradient>
        <radialGradient id="shroom2"><stop offset="0" stopColor="#8dffb0" stopOpacity="0.5" /><stop offset="1" stopColor="#8dffb0" stopOpacity="0" /></radialGradient>
        <linearGradient id="groveGround" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#1b1850" /><stop offset="0.35" stopColor="#0f0d30" /><stop offset="1" stopColor="#090820" />
        </linearGradient>
        <linearGradient id="farTrunk" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#0e1436" /><stop offset="0.6" stopColor="#1c2a5c" /><stop offset="1" stopColor="#274a72" stopOpacity="0.35" />
        </linearGradient>
      </defs>
      <Kind kind={kind} />
    </svg>
  );
});
