'use client'

import type { WrappedData } from '@/lib/wrapped'
import { compact, hourLabel, money } from '@/lib/wrapped'
import { ARCHETYPE_ART, Art, RANK_COLORS, Radar } from '@/components/wrapped/art'

// The share card. Pure SVG with system fonts only, so the PNG export (SVG drawn
// onto a canvas) looks exactly like what is on screen. One accent color, taken
// from the mastery rank, on a dark ground.

export const CARD_W = 1080
export const CARD_H = 1350

const INK = '#15110f'
const CREAM = '#fff7e6'
const EXTRUDE = '#f97316'
const SANS = 'ui-sans-serif, system-ui, -apple-system, "Segoe UI", sans-serif'
const MONO = 'ui-monospace, SFMono-Regular, Menlo, monospace'
const LEFT = 48
const RIGHT = CARD_W - LEFT

function clip(text: string, max: number): string {
  return text.length > max ? `${text.slice(0, max - 1)}…` : text
}

export function RecapCard({
  data, name, logoDataUrl, svgRef, className,
}: {
  data: WrappedData
  name: string
  logoDataUrl: string | null
  svgRef?: React.RefObject<SVGSVGElement | null>
  className?: string
}) {
  const a = data.archetype
  const m = data.mastery
  const accent = RANK_COLORS[m.rank]
  const tool = data.top_tools[0]

  const ledger: Array<[string, string]> = [
    ['sessions', data.sessions.toLocaleString('en-US')],
    ['longest streak', `${data.longest_streak_days} days`],
    ['hours with Claude', data.active_hours.toLocaleString('en-US')],
    data.top_skill ? ['favorite skill', `/${clip(data.top_skill.name, 17)}`] : ['favorite tool', tool ? clip(tool.name, 18) : '—'],
  ]

  // One letter leaves room for its title beside it; SS and SSS take the
  // width, so the title and score move underneath.
  const glyph = m.rank.length === 1
    ? { size: 350, y: 508, spacing: 0, titleX: 312, titleY: 400, titleSize: 54, scoreX: 314, scoreY: 446 }
    : m.rank.length === 2
      ? { size: 260, y: 448, spacing: -10, titleX: LEFT, titleY: 520, titleSize: 50, scoreX: LEFT + 260, scoreY: 518 }
      : { size: 215, y: 430, spacing: -8, titleX: LEFT, titleY: 510, titleSize: 50, scoreX: LEFT + 230, scoreY: 508 }

  const maxHour = Math.max(1, ...data.hours)
  const BAR_W = 14
  const BAR_GAP = (430 - BAR_W * 24) / 23

  return (
    <svg
      ref={svgRef}
      viewBox={`0 0 ${CARD_W} ${CARD_H}`}
      xmlns="http://www.w3.org/2000/svg"
      className={className}
      role="img"
      aria-label={`Claude Code Wrapped ${data.year} recap card`}
    >
      <defs>
        <clipPath id="wr-card-clip"><rect width={CARD_W} height={CARD_H} rx="48" /></clipPath>
        <clipPath id="wr-logo-clip"><rect x={LEFT} y="52" width="52" height="52" rx="13" /></clipPath>
        <pattern id="wr-grid" width="54" height="54" patternUnits="userSpaceOnUse">
          <path d="M54 0H0V54" fill="none" stroke={CREAM} strokeOpacity="0.055" strokeWidth="1.5" />
        </pattern>
        <radialGradient id="wr-halo">
          <stop offset="0" stopColor={accent} stopOpacity="0.22" />
          <stop offset="1" stopColor={accent} stopOpacity="0" />
        </radialGradient>
        <linearGradient id="wr-goat" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#bef264" />
          <stop offset="0.5" stopColor="#7dd3fc" />
          <stop offset="1" stopColor="#f9a8d4" />
        </linearGradient>
      </defs>

      <g clipPath="url(#wr-card-clip)">
        <rect width={CARD_W} height={CARD_H} fill={INK} />
        <rect width={CARD_W} height={CARD_H} fill="url(#wr-grid)" />
        <circle cx="805" cy="384" r="250" fill="url(#wr-halo)" />

        {/* Header */}
        {logoDataUrl && (
          <image href={logoDataUrl} x={LEFT} y="52" width="52" height="52" clipPath="url(#wr-logo-clip)" preserveAspectRatio="xMidYMid slice" />
        )}
        <text x={logoDataUrl ? LEFT + 70 : LEFT} y="88" fill={CREAM} fontSize="25" fontWeight="700" letterSpacing="5" fontFamily={MONO}>
          CLAUDE CODE WRAPPED
        </text>
        <text x={RIGHT} y="88" textAnchor="end" fill={accent} fontSize="25" fontWeight="700" letterSpacing="5" fontFamily={MONO}>
          {data.year}
        </text>
        <text x={LEFT} y="170" fill={CREAM} fontSize="42" fontWeight="800" letterSpacing="-1" fontFamily={SANS}>
          {name ? `${clip(name, 22)}’s year in the terminal` : 'My year in the terminal'}
        </text>

        {/* Mastery rank: the big letter and the radar that explains it. No scale is
            shown: nobody should learn from a card how high the ranks go. */}
        <text x={LEFT} y="236" fill={CREAM} fillOpacity="0.6" fontSize="22" fontWeight="700" letterSpacing="4" fontFamily={MONO}>
          MASTERY RANK
        </text>
        {/* The same extruded letter as the reveal: a stack of darker copies. */}
        {Array.from({ length: 12 }, (_, i) => (
          <text key={i} x={LEFT - 10 + (12 - i) * 1.5} y={glyph.y + (12 - i) * 1.5} fill={EXTRUDE} fontSize={glyph.size} fontWeight="900" letterSpacing={glyph.spacing} fontFamily={SANS}>
            {m.rank}
          </text>
        ))}
        <text x={LEFT - 10} y={glyph.y} fill={m.rank === 'G' ? 'url(#wr-goat)' : accent} fontSize={glyph.size} fontWeight="900" letterSpacing={glyph.spacing} fontFamily={SANS}>
          {m.rank}
        </text>
        <text x={glyph.titleX} y={glyph.titleY} fill={CREAM} fontSize={glyph.titleSize} fontWeight="900" letterSpacing="-1.5" fontFamily={SANS}>
          {m.title}
        </text>
        <text x={glyph.scoreX} y={glyph.scoreY} fill={accent} fontSize="30" fontWeight="700" fontFamily={MONO}>
          score {m.score}
        </text>
        <Radar axes={m.axes} ink={CREAM} fill={accent} line={accent} x={556} y={214} size={340} labelSize={17} fontFamily={SANS} />

        {/* Archetype: the one solid block of color */}
        <rect x={LEFT} y="594" width={RIGHT - LEFT} height="164" rx="34" fill={accent} />
        <Art name={ARCHETYPE_ART[a.id]} colors={{ ink: INK, a: CREAM, b: INK, c: '#ffffff' }} x={LEFT + 22} y={610} size={132} />
        <text x={LEFT + 176} y="640" fill={INK} fillOpacity="0.7" fontSize="20" fontWeight="700" letterSpacing="3" fontFamily={MONO}>
          ARCHETYPE
        </text>
        <text x={LEFT + 174} y="700" fill={INK} fontSize="62" fontWeight="900" letterSpacing="-2" fontFamily={SANS}>
          {a.name}
        </text>
        <text x={LEFT + 176} y="736" fill={INK} fontSize="25" fontWeight="600" fontFamily={SANS}>
          {a.tagline}
        </text>

        {/* The two headline figures */}
        {[
          { x: LEFT, label: 'TOKENS', value: compact(data.total_tokens), sub: 'in and out, cache included' },
          { x: 540, label: 'API VALUE', value: money(data.total_cost), sub: 'at list prices' },
        ].map(hero => (
          <g key={hero.label}>
            <text x={hero.x} y="842" fill={CREAM} fillOpacity="0.6" fontSize="22" fontWeight="700" letterSpacing="4" fontFamily={MONO}>
              {hero.label}
            </text>
            <text x={hero.x - 5} y="956" fill={hero.x === LEFT ? CREAM : accent} fontSize="122" fontWeight="900" letterSpacing="-5" fontFamily={SANS}>
              {hero.value}
            </text>
            <text x={hero.x} y="996" fill={CREAM} fillOpacity="0.7" fontSize="24" fontWeight="500" fontFamily={SANS}>
              {hero.sub}
            </text>
          </g>
        ))}

        {/* The shape of a day */}
        {data.hours.map((n, h) => {
          const height = Math.max(4, (n / maxHour) * 112)
          return (
            <rect
              key={h}
              x={LEFT + h * (BAR_W + BAR_GAP)}
              y={1196 - height}
              width={BAR_W}
              height={height}
              rx="4"
              fill={h === data.busiest_hour ? accent : CREAM}
              fillOpacity={h === data.busiest_hour ? 1 : 0.3}
            />
          )
        })}
        <text x={LEFT} y="1226" fill={CREAM} fillOpacity="0.6" fontSize="19" fontWeight="700" letterSpacing="2" fontFamily={MONO}>
          MY DAY · PEAK {hourLabel(data.busiest_hour)}
        </text>

        {/* Ledger */}
        {ledger.map(([label, value], i) => {
          const y = 1068 + i * 54
          return (
            <g key={label}>
              <text x="540" y={y} fill={CREAM} fillOpacity="0.6" fontSize="23" fontWeight="600" fontFamily={MONO}>
                {label}
              </text>
              <text x={RIGHT} y={y} textAnchor="end" fill={CREAM} fontSize="30" fontWeight="800" fontFamily={SANS}>
                {value}
              </text>
              {i < ledger.length - 1 && <path d={`M540 ${y + 18}H${RIGHT}`} stroke={CREAM} strokeOpacity="0.22" strokeWidth="2" strokeDasharray="2 9" strokeLinecap="round" />}
            </g>
          )
        })}

        {/* Footer: the line that brings the next person in */}
        <rect x={LEFT} y="1262" width={RIGHT - LEFT} height="58" rx="29" fill="none" stroke={CREAM} strokeOpacity="0.3" strokeWidth="2" />
        <text x={LEFT + 30} y="1299" fill={CREAM} fontSize="23" fontWeight="600" fontFamily={SANS}>
          Get yours:
        </text>
        <text x={LEFT + 156} y="1300" fill={accent} fontSize="24" fontWeight="700" fontFamily={MONO}>
          npx cc-tap wrapped
        </text>
        <text x={RIGHT - 30} y="1299" textAnchor="end" fill={CREAM} fillOpacity="0.6" fontSize="20" fontFamily={MONO}>
          github.com/theodo-group/cc-tap
        </text>
      </g>
    </svg>
  )
}

/** Rasterize the card: serialize the live SVG, draw it on a 2x canvas, encode. */
export async function cardToPng(svg: SVGSVGElement, scale = 2): Promise<Blob> {
  const xml = new XMLSerializer().serializeToString(svg)
  const url = URL.createObjectURL(new Blob([xml], { type: 'image/svg+xml;charset=utf-8' }))
  const canvas = document.createElement('canvas')
  canvas.width = CARD_W * scale
  canvas.height = CARD_H * scale
  try {
    const img = new Image()
    await new Promise<void>((resolve, reject) => {
      img.onload = () => resolve()
      img.onerror = () => reject(new Error('failed to render card'))
      img.src = url
    })
    canvas.getContext('2d')!.drawImage(img, 0, 0, canvas.width, canvas.height)
  } finally {
    URL.revokeObjectURL(url)
  }
  const png = await new Promise<Blob | null>(resolve => canvas.toBlob(resolve, 'image/png'))
  if (!png) throw new Error('failed to encode PNG')
  return png
}
