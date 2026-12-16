import type { ArchetypeId, MasteryAxis } from '@/lib/wrapped'

export const INK = 'var(--wrapped-ink)'
export const CREAM = 'var(--wrapped-cream)'

export interface ArtColors {
  ink: string
  a: string
  b: string
  c: string
}

export type ArtName =
  | 'chat' | 'stopwatch' | 'coins' | 'cash' | 'terminal' | 'clock' | 'flame'
  | 'folders' | 'chip' | 'robot' | 'flag'
  | 'moon' | 'sunrise' | 'nodes' | 'hammer' | 'medal' | 'compass' | 'bricks'
  | 'juggle' | 'heart' | 'cursors' | 'wand'
  | 'plug' | 'anchor' | 'toolbox' | 'glass' | 'gem' | 'bolt' | 'mug'

export const ARCHETYPE_ART: Record<ArchetypeId, ArtName> = {
  'night-owl': 'moon',
  'early-bird': 'sunrise',
  orchestrator: 'nodes',
  'weekend-warrior': 'hammer',
  marathoner: 'medal',
  explorer: 'compass',
  builder: 'bricks',
  'shell-whisperer': 'terminal',
  juggler: 'juggle',
  loyalist: 'heart',
  spellcaster: 'wand',
  plugger: 'plug',
  'deep-diver': 'anchor',
  collector: 'toolbox',
  sommelier: 'glass',
  purist: 'gem',
  binger: 'bolt',
  'nine-to-fiver': 'mug',
  'pair-programmer': 'cursors',
}

function star(x: number, y: number, r: number): string {
  const q = r / 3
  return `M${x} ${y - r}L${x + q} ${y - q}L${x + r} ${y}L${x + q} ${y + q}L${x} ${y + r}L${x - q} ${y + q}L${x - r} ${y}L${x - q} ${y - q}Z`
}

function shapes(name: ArtName, { ink, a, b, c }: ArtColors): React.ReactNode {
  switch (name) {
    case 'chat':
      return (
        <>
          <path d="M34 30h96a16 16 0 0 1 16 16v48a16 16 0 0 1-16 16H82l-30 26v-26H34a16 16 0 0 1-16-16V46a16 16 0 0 1 16-16z" fill={a} />
          <path d="M96 92h72a14 14 0 0 1 14 14v36a14 14 0 0 1-14 14h-6v22l-26-22H96a14 14 0 0 1-14-14v-36a14 14 0 0 1 14-14z" fill={b} />
          <path d="M52 70h.1M82 70h.1M112 70h.1" strokeWidth="13" />
        </>
      )
    case 'stopwatch':
      return (
        <>
          <rect x="86" y="18" width="28" height="24" rx="6" fill={b} />
          <path d="M150 58l14-14" />
          <circle cx="100" cy="112" r="68" fill={a} />
          <circle cx="100" cy="112" r="46" fill={c} />
          <path d="M100 112l26-30" />
          <circle cx="100" cy="112" r="6" fill={ink} />
        </>
      )
    case 'coins':
      return (
        <>
          {[158, 132, 106, 80].map((y, i) => (
            <g key={y}>
              <path d={`M40 ${y}v16a60 18 0 0 0 120 0v-16`} fill={i % 2 ? c : b} />
              <ellipse cx="100" cy={y} rx="60" ry="18" fill={a} />
            </g>
          ))}
          <path d={star(160, 40, 20)} fill={b} />
          <path d={star(38, 56, 12)} fill={c} />
        </>
      )
    case 'cash':
      return (
        <>
          <rect x="34" y="34" width="140" height="84" rx="12" fill={c} transform="rotate(8 104 76)" />
          <rect x="24" y="72" width="152" height="92" rx="12" fill={a} />
          <circle cx="100" cy="118" r="27" fill={b} />
          <path d="M108 106c-4-6-18-6-18 3s20 6 20 16-16 9-21 3M100 98v40" strokeWidth="5.5" />
          <path d="M42 92h.1M158 144h.1" strokeWidth="12" />
        </>
      )
    case 'terminal':
      return (
        <>
          <rect x="18" y="34" width="164" height="134" rx="16" fill={a} />
          <path d="M18 68h164" />
          <path d="M40 51h.1M58 51h.1M76 51h.1" strokeWidth="10" />
          <path d="M46 94l28 20-28 20" stroke={ink} />
          <path d="M92 136h46" stroke={b} strokeWidth="11" />
        </>
      )
    case 'clock':
      return (
        <>
          <circle cx="100" cy="100" r="76" fill={a} />
          <circle cx="100" cy="100" r="56" fill={c} />
          <path d="M100 100V62M100 100l30 18" />
          <circle cx="100" cy="100" r="7" fill={b} />
          <path d="M100 30v8M100 162v8M30 100h8M162 100h8" strokeWidth="5" />
        </>
      )
    case 'flame':
      return (
        <>
          <path d="M104 16c8 36 52 54 52 100a56 56 0 0 1-112 0c0-26 14-38 22-58 12 14 30 2 38-42z" fill={b} />
          <path d="M100 98c8 16 24 24 24 42a24 24 0 0 1-48 0c0-16 14-22 24-42z" fill={a} />
        </>
      )
    case 'folders':
      return (
        <>
          <path d="M44 48h44l14 16h66a8 8 0 0 1 8 8v70H36V56a8 8 0 0 1 8-8z" fill={c} />
          <path d="M24 76h52l14 16h78a8 8 0 0 1 8 8v64a8 8 0 0 1-8 8H32a8 8 0 0 1-8-8z" fill={a} />
          <path d="M48 142h60" stroke={b} strokeWidth="10" />
        </>
      )
    case 'chip':
      return (
        <>
          <path d="M72 30v24M100 30v24M128 30v24M72 146v24M100 146v24M128 146v24M30 72h24M30 100h24M30 128h24M146 72h24M146 100h24M146 128h24" />
          <rect x="50" y="50" width="100" height="100" rx="16" fill={a} />
          <rect x="76" y="76" width="48" height="48" rx="8" fill={b} />
        </>
      )
    case 'robot':
      return (
        <>
          <path d="M100 56V32" />
          <circle cx="100" cy="24" r="11" fill={b} />
          <rect x="22" y="92" width="18" height="40" rx="8" fill={c} />
          <rect x="160" y="92" width="18" height="40" rx="8" fill={c} />
          <rect x="40" y="56" width="120" height="112" rx="22" fill={a} />
          <circle cx="76" cy="102" r="13" fill={b} />
          <circle cx="124" cy="102" r="13" fill={b} />
          <path d="M78 138h44" />
        </>
      )
    case 'flag':
      return (
        <>
          <path d="M52 28h104l-22 34 22 34H52z" fill={a} />
          <path d="M52 28h34v34H52zM86 62h34v34H86z" fill={ink} stroke="none" />
          <path d="M52 20v156" strokeWidth="9" />
          <ellipse cx="52" cy="178" rx="30" ry="9" fill={b} />
        </>
      )
    case 'moon':
      return (
        <>
          <path d="M128 24a78 78 0 1 0 50 122 62 62 0 0 1-50-122z" fill={a} />
          <path d={star(150, 62, 20)} fill={b} />
          <path d={star(112, 98, 10)} fill={c} />
        </>
      )
    case 'sunrise':
      return (
        <>
          <path d="M100 30v20M44 54l14 14M156 54l-14 14M22 104h20M158 104h20" stroke={b} />
          <path d="M48 128a52 52 0 0 1 104 0z" fill={a} />
          <path d="M16 128h168M44 152h112M70 176h60" />
        </>
      )
    case 'nodes':
      return (
        <>
          <path d="M100 100L42 44M100 100l58-56M100 100l-58 58M100 100l58 58" />
          <circle cx="42" cy="44" r="18" fill={a} />
          <circle cx="158" cy="44" r="18" fill={c} />
          <circle cx="42" cy="158" r="18" fill={c} />
          <circle cx="158" cy="158" r="18" fill={a} />
          <circle cx="100" cy="100" r="30" fill={b} />
        </>
      )
    case 'hammer':
      return (
        <g transform="rotate(-38 100 100)">
          <rect x="88" y="62" width="24" height="122" rx="10" fill={c} />
          <path d="M46 24h92a14 14 0 0 1 14 14v22a14 14 0 0 1-14 14H46z" fill={a} />
          <path d="M46 24v50L24 60V38z" fill={b} />
        </g>
      )
    case 'wand':
      return (
        <>
          <path d="M34 178l-14-14 92-92 14 14z" fill={b} />
          <path d="M98 86l14-14 14 14-14 14z" fill={ink} stroke="none" />
          <path d={star(138, 58, 40)} fill={a} />
          <path d={star(60, 62, 16)} fill={c} />
          <path d={star(160, 132, 18)} fill={c} />
        </>
      )
    case 'medal':
      return (
        <>
          <path d="M62 14h34l14 60H82z" fill={b} />
          <path d="M138 14h-34L90 74h28z" fill={c} />
          <circle cx="100" cy="124" r="56" fill={a} />
          <path d={star(100, 124, 30)} fill={b} />
        </>
      )
    case 'compass':
      return (
        <>
          <circle cx="100" cy="100" r="78" fill={a} />
          <circle cx="100" cy="100" r="58" fill={c} />
          <path d="M126 74l-12 40-40 12 12-40z" fill={b} />
          <circle cx="100" cy="100" r="5" fill={ink} />
        </>
      )
    case 'bricks':
      return (
        <>
          <rect x="24" y="118" width="74" height="42" rx="6" fill={a} />
          <rect x="102" y="118" width="74" height="42" rx="6" fill={c} />
          <rect x="62" y="74" width="76" height="42" rx="6" fill={b} />
          <rect x="100" y="30" width="60" height="42" rx="6" fill={a} transform="rotate(12 130 51)" />
        </>
      )
    case 'juggle':
      return (
        <>
          <path d="M46 118C44 62 80 34 100 34s56 28 54 84" strokeWidth="5" strokeDasharray="1 13" />
          <circle cx="46" cy="96" r="21" fill={a} />
          <circle cx="100" cy="38" r="23" fill={b} />
          <circle cx="154" cy="96" r="21" fill={c} />
          <path d="M14 142h64l-10 34H24zM122 142h64l-10 34h-44z" fill={a} />
        </>
      )
    case 'heart':
      return (
        <>
          <path d="M100 172C36 124 16 92 28 62a38 38 0 0 1 72 4 38 38 0 0 1 72-4c12 30-8 62-72 110z" fill={b} />
          <path d="M52 66a16 16 0 0 1 18-8" stroke={a} strokeWidth="8" />
        </>
      )
    case 'cursors':
      return (
        <>
          <path d="M28 22v104l28-24 20 46 22-10-20-44h36z" fill={a} />
          <path d="M96 62v104l28-24 20 46 22-10-20-44h36z" fill={b} />
        </>
      )
    case 'plug':
      return (
        <>
          <path d="M78 22v40M122 22v40" strokeWidth="11" />
          <path d="M100 150c0 30-46 10-46 36" />
          <rect x="52" y="60" width="96" height="52" rx="12" fill={a} />
          <path d="M70 112h60v12a30 30 0 0 1-60 0z" fill={b} />
        </>
      )
    case 'anchor':
      return (
        <>
          <path d="M34 112c0 38 28 60 66 60s66-22 66-60" strokeWidth="11" />
          <path d="M20 130l14-20 16 18M150 128l16-18 14 20" />
          <rect x="90" y="48" width="20" height="124" rx="8" fill={a} />
          <rect x="62" y="72" width="76" height="18" rx="9" fill={c} />
          <circle cx="100" cy="34" r="16" fill={b} />
        </>
      )
    case 'toolbox':
      return (
        <>
          <path d="M74 72V52a12 12 0 0 1 12-12h28a12 12 0 0 1 12 12v20" />
          <rect x="22" y="72" width="156" height="98" rx="14" fill={a} />
          <path d="M22 110h156" />
          <rect x="86" y="97" width="28" height="26" rx="6" fill={b} />
        </>
      )
    case 'glass':
      return (
        <>
          <path d="M100 100v62" />
          <ellipse cx="100" cy="170" rx="38" ry="9" fill={a} />
          <path d="M60 24h80c2 46-10 76-40 76S58 70 60 24z" fill={c} />
          <path d="M62 60h76c-4 26-16 40-38 40S66 86 62 60z" fill={b} />
        </>
      )
    case 'gem':
      return (
        <>
          <path d="M60 36h80l40 44-80 96L20 80z" fill={a} />
          <path d="M60 36l40 44 40-44z" fill={b} />
          <path d="M20 80h160M100 80v96" />
        </>
      )
    case 'bolt':
      return (
        <>
          <path d="M116 14L40 112h50l-12 74 82-104h-52z" fill={a} />
          <path d={star(160, 40, 18)} fill={b} />
          <path d={star(36, 160, 14)} fill={c} />
        </>
      )
    case 'mug':
      return (
        <>
          <path d="M72 22c-10 12 10 16 0 30M106 22c-10 12 10 16 0 30" stroke={b} />
          <path d="M138 86h12a22 22 0 0 1 0 44h-12" />
          <path d="M38 68h100v78a26 26 0 0 1-26 26H64a26 26 0 0 1-26-26z" fill={a} />
          <path d="M58 92v42" stroke={c} strokeWidth="9" />
        </>
      )
  }
}

export function Art({ name, colors, className, style, x, y, size }: {
  name: ArtName
  colors: ArtColors
  className?: string
  style?: React.CSSProperties
  x?: number
  y?: number
  size?: number
}) {
  return (
    <svg
      viewBox="0 0 200 200"
      x={x}
      y={y}
      width={size}
      height={size}
      className={className}
      style={style}
      fill="none"
      stroke={colors.ink}
      strokeWidth="7"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden
    >
      {shapes(name, colors)}
    </svg>
  )
}

function polar(i: number, n: number, r: number, cx: number, cy: number): [number, number] {
  const angle = -Math.PI / 2 + (i / n) * Math.PI * 2
  return [cx + Math.cos(angle) * r, cy + Math.sin(angle) * r]
}

const ring = (n: number, r: number, cx: number, cy: number) =>
  Array.from({ length: n }, (_, i) => polar(i, n, r, cx, cy).map(v => v.toFixed(1)).join(',')).join(' ')

export const RANK_COLORS = {
  F: 'var(--wrapped-pebble)', E: 'var(--wrapped-mint)', D: 'var(--wrapped-ice)', C: 'var(--wrapped-lavender)', B: 'var(--wrapped-blush)', A: 'var(--wrapped-apricot)', S: 'var(--wrapped-amber)', SS: 'var(--wrapped-rose)', SSS: 'var(--wrapped-orchid)', G: 'var(--wrapped-lime)',
} as const

export function Radar({ axes, ink, fill, line, x, y, size, className, labelSize = 15, fontFamily }: {
  axes: MasteryAxis[]
  ink: string
  fill: string
  line: string
  x?: number
  y?: number
  size?: number
  className?: string
  labelSize?: number
  fontFamily?: string
}) {
  const n = axes.length
  const cx = 150
  const cy = 150
  const R = 92
  const shape = axes
    .map((axis, i) => polar(i, n, R * Math.max(0.08, axis.value), cx, cy).map(v => v.toFixed(1)).join(','))
    .join(' ')
  return (
    <svg viewBox="-70 0 440 300" x={x} y={y} width={size ? (size * 440) / 300 : undefined} height={size} className={className} aria-hidden>
      {[1, 0.66, 0.33].map(f => (
        <polygon key={f} points={ring(n, R * f, cx, cy)} fill="none" stroke={ink} strokeOpacity="0.28" strokeWidth="1.5" />
      ))}
      {axes.map((axis, i) => {
        const [ex, ey] = polar(i, n, R, cx, cy)
        const [lx, ly] = polar(i, n, R + 22, cx, cy)
        return (
          <g key={axis.key}>
            <line x1={cx} y1={cy} x2={ex} y2={ey} stroke={ink} strokeOpacity="0.28" strokeWidth="1.5" />
            <text
              x={lx}
              y={ly + 5}
              textAnchor={Math.abs(lx - cx) < 8 ? 'middle' : lx > cx ? 'start' : 'end'}
              fill={ink}
              fontSize={labelSize}
              fontWeight="700"
              fontFamily={fontFamily}
            >
              {axis.label}
            </text>
          </g>
        )
      })}
      <polygon className="wr-radar-shape" points={shape} fill={fill} fillOpacity="0.5" stroke={line} strokeWidth="4" strokeLinejoin="round" />
      {axes.map((axis, i) => {
        const [px, py] = polar(i, n, R * Math.max(0.08, axis.value), cx, cy)
        return <circle key={axis.key} className="wr-radar-shape" cx={px} cy={py} r="5.5" fill={line} />
      })}
    </svg>
  )
}
