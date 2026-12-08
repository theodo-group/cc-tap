'use client'

import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { ChevronLeft, ChevronRight, Pause, Play, Volume2, VolumeX, X } from 'lucide-react'
import './wrapped.css'
import type { WrappedData } from '@/lib/wrapped'
import { RANKS, compact, hourLabel, money, rankTitle, wrappedCopy, type RankId } from '@/lib/wrapped'
import { createStoryClock } from '@/lib/story-clock'
import { sound, type Sfx } from '@/components/wrapped/sound'
import { ARCHETYPE_ART, Art, RANK_COLORS, Radar, type ArtColors, type ArtName } from '@/components/wrapped/art'

// The year, one screen at a time. Each slide opens on a teaser line, then
// reveals its number, then lands a punchline; the player auto-advances like a
// story, cuts between slides with a different transition each time, and ends
// on the share card.

// ─── Themes ─────────────────────────────────────────────────────────────────

const INK = '#15110f'
const CREAM = '#fff7e6'

interface Theme {
  bg: string
  fg: string
  accent: string
  shadow: string
  art: ArtColors
}

const THEMES = {
  dark:   { bg: '#1c1917', fg: CREAM, accent: '#fbbf24', shadow: '#f97316', art: { ink: CREAM, a: '#f97316', b: '#fbbf24', c: '#7c3aed' } },
  orange: { bg: '#f97316', fg: INK,   accent: INK,       shadow: '#c4b5fd', art: { ink: INK, a: CREAM, b: '#c4b5fd', c: '#fde68a' } },
  violet: { bg: '#6d28d9', fg: CREAM, accent: '#bef264', shadow: '#f472b6', art: { ink: INK, a: CREAM, b: '#bef264', c: '#f472b6' } },
  lime:   { bg: '#bef264', fg: INK,   accent: INK,       shadow: '#f97316', art: { ink: INK, a: CREAM, b: '#f97316', c: '#38bdf8' } },
  pink:   { bg: '#f472b6', fg: INK,   accent: INK,       shadow: '#fde68a', art: { ink: INK, a: CREAM, b: '#fde68a', c: '#a78bfa' } },
  sky:    { bg: '#38bdf8', fg: INK,   accent: INK,       shadow: CREAM,     art: { ink: INK, a: CREAM, b: '#fbbf24', c: '#f472b6' } },
  plum:   { bg: '#3b0764', fg: CREAM, accent: '#f9a8d4', shadow: '#7c3aed', art: { ink: CREAM, a: '#7c3aed', b: '#f9a8d4', c: '#fbbf24' } },
} satisfies Record<string, Theme>

type ThemeName = keyof typeof THEMES
type Transition = 'wipe' | 'split' | 'circle' | 'iris' | 'diag' | 'rise' | 'drop' | 'zoom'
type Pattern = 'rings' | 'grid' | 'dots' | 'stripes' | 'burst'

// ─── Building blocks ────────────────────────────────────────────────────────

/** When the slide's content starts, after its transition and teaser line. */
const AFTER_TEASER = 2250

const delay = (ms: number) => ({ '--d': `${ms}ms` }) as React.CSSProperties

function prefersReducedMotion(): boolean {
  return typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches
}

// ─── Story time ─────────────────────────────────────────────────────────────

/** The clock every slide runs on: it stands still while the story is paused,
 *  so a reveal paused half-way picks up where it stopped. One story plays at
 *  a time, hence one clock. */
const storyClock = createStoryClock()
const { later, every } = storyClock

function CountUp({ to, format, startAt, duration = 1300 }: {
  to: number; format: (n: number) => string; startAt: number; duration?: number
}) {
  const [value, setValue] = useState(() => (prefersReducedMotion() ? to : 0))
  useEffect(() => {
    if (prefersReducedMotion()) return
    let raf = 0
    const t0 = storyClock.now() + startAt
    const tick = () => {
      const p = Math.min(1, Math.max(0, (storyClock.now() - t0) / duration))
      // easeOutExpo: races up, then settles on the final figure
      setValue(to * (p === 1 ? 1 : 1 - Math.pow(2, -10 * p)))
      if (p < 1) raf = requestAnimationFrame(tick)
    }
    raf = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(raf)
  }, [to, startAt, duration])
  return <>{format(value)}</>
}

function Teaser({ children }: { children: React.ReactNode }) {
  return (
    <div className="wr-teaser" aria-hidden>
      <p className="wr-teaser-text">{children}</p>
    </div>
  )
}

/** Play a sound `at` milliseconds after the component mounts. */
function useCue(name: Sfx, at: number, n = 0) {
  useEffect(() => {
    return later(() => sound.play(name, n), at)
  }, [name, at, n])
}

function Punch({ at, children }: { at: number; children: React.ReactNode }) {
  useCue('punch', at)
  return <div className="wr-punch wr-in" style={delay(at)}><span>{children}</span></div>
}

function StatSlide({
  teaser, kicker, value, format, text, label, detail, punch,
}: {
  teaser: string
  kicker: string
  value?: number
  format?: (n: number) => string
  text?: string
  label: string
  detail?: string
  punch: string
}) {
  const t = AFTER_TEASER
  return (
    <>
      <Teaser>{teaser}</Teaser>
      <div className="wr-body">
        <div className="wr-in" style={delay(t)}><span className="wr-kicker">{kicker}</span></div>
        {value !== undefined ? (
          <div className="wr-big wr-slam" style={delay(t + 200)}>
            <CountUp to={value} format={format ?? (n => Math.round(n).toLocaleString('en-US'))} startAt={t + 250} />
          </div>
        ) : (
          <div className="wr-big-text wr-slam" style={delay(t + 200)}>{text}</div>
        )}
        <div className="wr-label wr-in" style={delay(t + 700)}>{label}</div>
        {detail && <div className="wr-detail wr-in" style={delay(t + 1700)}>{detail}</div>}
        <Punch at={t + 2900}>{punch}</Punch>
      </div>
    </>
  )
}

function shortDate(day: string): string {
  return new Date(`${day}T00:00:00`).toLocaleDateString('en-US', { month: 'short', day: 'numeric' })
}

const pct = (x: number) => `${Math.round(x * 100)}%`

const CONFETTI_COLORS = ['#bef264', '#f472b6', '#fbbf24', '#38bdf8', '#fff7e6', '#f97316']

/** A one-shot burst. Positions come from the index, so renders stay pure. */
function Confetti({ count = 40, at = 0 }: { count?: number; at?: number }) {
  return (
    <div className="pointer-events-none absolute inset-0 overflow-hidden" aria-hidden>
      {Array.from({ length: count }, (_, i) => (
        <span
          key={i}
          className="wr-confetti"
          style={{
            left: `${(i * 37) % 100}%`,
            background: CONFETTI_COLORS[i % CONFETTI_COLORS.length],
            '--d': `${at + ((i * 53) % 700)}ms`,
            '--x': `${((i * 29) % 30) - 15}vmin`,
            '--r': `${360 + ((i * 97) % 540)}deg`,
          } as React.CSSProperties}
        />
      ))}
    </div>
  )
}

function Bars({ rows, startAt }: { rows: Array<{ name: string; share: number; value: string }>; startAt: number }) {
  const max = Math.max(...rows.map(r => r.share), 0.0001)
  return (
    <div className="flex w-full max-w-3xl flex-col gap-[1.1vmin]">
      {rows.map((row, i) => (
        <div key={row.name} className="wr-in flex items-center gap-3" style={delay(startAt + i * 220)}>
          <span className="w-[30%] shrink-0 truncate font-bold text-[clamp(.85rem,2.1vmin,1.3rem)]">{row.name}</span>
          <span className="relative h-[clamp(14px,2.6vmin,26px)] flex-1">
            <span
              className="wr-grow absolute inset-y-0 left-0 rounded-md"
              style={{
                ...delay(startAt + 100 + i * 220),
                width: `${Math.max(4, (row.share / max) * 100)}%`,
                background: i === 0 ? 'var(--wr-accent)' : 'var(--wr-fg)',
                opacity: i === 0 ? 1 : 0.5,
              }}
            />
          </span>
          <span className="w-[4em] shrink-0 text-right font-mono font-bold tabular-nums text-[clamp(.8rem,1.9vmin,1.15rem)]">{row.value}</span>
        </div>
      ))}
    </div>
  )
}

// ─── Bespoke slides ─────────────────────────────────────────────────────────

function IntroSlide({ year }: { year: number }) {
  return (
    <div className="wr-body">
      <div className="wr-in" style={delay(500)}><span className="wr-kicker">claude code wrapped</span></div>
      <div className="wr-big wr-slam" style={{ ...delay(800), fontSize: 'clamp(6rem, 30vmin, 22rem)' }}>{year}</div>
      <div className="wr-label wr-in" style={delay(1600)}>Your year in the terminal,<br />one screen at a time.</div>
      <div className="wr-detail wr-in" style={delay(2600)}>Everything is computed on this machine. Nothing leaves it.</div>
    </div>
  )
}

function ToolsSlide({ data, punch }: { data: WrappedData; punch: string }) {
  const t = AFTER_TEASER
  return (
    <>
      <Teaser>Your weapon of choice?</Teaser>
      <div className="wr-body">
        <div className="wr-in" style={delay(t)}><span className="wr-kicker">toolbox · {compact(data.tool_calls)} calls</span></div>
        <div className="wr-big-text wr-slam" style={delay(t + 200)}>{data.top_tools[0]?.name}</div>
        <Bars startAt={t + 900} rows={data.top_tools.map(tool => ({ name: tool.name, share: tool.share, value: compact(tool.calls) }))} />
        <Punch at={t + 2900}>{punch}</Punch>
      </div>
    </>
  )
}

function SkillsSlide({ data, punch }: { data: WrappedData; punch: string }) {
  const t = AFTER_TEASER
  return (
    <>
      <Teaser>And your signature move?</Teaser>
      <div className="wr-body">
        <div className="wr-in" style={delay(t)}>
          <span className="wr-kicker">favorite skill · {compact(data.skill_calls)} invocations</span>
        </div>
        <div className="wr-big-text wr-slam" style={delay(t + 200)}>/{data.top_skills[0]?.name}</div>
        <Bars startAt={t + 900} rows={data.top_skills.map(skill => ({ name: `/${skill.name}`, share: skill.share, value: compact(skill.calls) }))} />
        <Punch at={t + 2900}>{punch}</Punch>
      </div>
    </>
  )
}

function ClockSlide({ data, punch }: { data: WrappedData; punch: string }) {
  const t = AFTER_TEASER
  const max = Math.max(1, ...data.hours)
  const dayMax = Math.max(1, ...data.weekdays)
  const dayTotal = Math.max(1, data.weekdays.reduce((a, b) => a + b, 0))
  const busiestDay = data.weekdays.indexOf(Math.max(...data.weekdays))
  return (
    <>
      <Teaser>When do you actually work?</Teaser>
      <div className="wr-body">
        <div className="wr-in" style={delay(t)}><span className="wr-kicker">peak hour</span></div>
        <div className="wr-big wr-slam" style={delay(t + 200)}>{hourLabel(data.busiest_hour)}</div>
        <div className="flex w-full max-w-3xl items-end gap-[4%]">
          <div className="min-w-0 flex-[2.2]">
            <div className="flex h-[16vmin] items-end gap-[3px]">
              {data.hours.map((n, h) => (
                <span
                  key={h}
                  className="wr-growy flex-1 rounded-t-md"
                  style={{
                    ...delay(t + 800 + h * 35),
                    height: `${Math.max(3, (n / max) * 100)}%`,
                    background: h === data.busiest_hour ? 'var(--wr-accent)' : 'var(--wr-fg)',
                    opacity: h === data.busiest_hour ? 1 : 0.45,
                  }}
                />
              ))}
            </div>
            <div className="wr-in mt-1 flex justify-between font-mono text-[clamp(.6rem,1.4vmin,.85rem)] opacity-70" style={delay(t + 900)}>
              <span>12 AM</span><span>6 AM</span><span>12 PM</span><span>6 PM</span><span>11 PM</span>
            </div>
          </div>
          <div className="min-w-0 flex-1">
            <div className="flex h-[16vmin] items-end gap-[5px]">
              {data.weekdays.map((n, i) => (
                <span key={i} className="flex h-full flex-1 flex-col items-center justify-end gap-1">
                  <span className="wr-in font-mono font-bold tabular-nums text-[clamp(.5rem,1.2vmin,.75rem)]" style={{ ...delay(t + 2100 + i * 70), opacity: 0.8 }}>
                    {Math.round((n / dayTotal) * 100)}
                  </span>
                  <span
                    className="wr-growy w-full rounded-t-md"
                    style={{
                      ...delay(t + 1700 + i * 70),
                      height: `${Math.max(3, (n / dayMax) * 78)}%`,
                      background: i === busiestDay ? 'var(--wr-accent)' : 'var(--wr-fg)',
                      opacity: i === busiestDay ? 1 : 0.45,
                    }}
                  />
                </span>
              ))}
            </div>
            <div className="wr-in mt-1 flex font-mono text-[clamp(.6rem,1.4vmin,.85rem)] opacity-70" style={delay(t + 1700)}>
              {['M', 'T', 'W', 'T', 'F', 'S', 'S'].map((d, i) => <span key={i} className="flex-1 text-center">{d}</span>)}
            </div>
          </div>
        </div>
        <div className="wr-detail wr-in" style={delay(t + 2400)}>
          Busiest on {DAY_NAMES[busiestDay]}s · {pct(data.night_share)} after 10 PM · {pct(data.weekend_share)} on weekends
        </div>
        <Punch at={t + 3400}>{punch}</Punch>
      </div>
    </>
  )
}

function StreakSlide({ data, punch }: { data: WrappedData; punch: string }) {
  const t = AFTER_TEASER
  const days = data.longest_streak_days
  const cells = Math.min(days, 60)
  // Every cell lit within about 1.6 s, however long the streak is.
  const step = cells > 0 ? Math.min(90, 1600 / cells) : 0
  // A rising run of pops while the days light up: at most a dozen, so a long
  // streak does not turn into a buzz.
  useEffect(() => {
    const pops = Math.min(cells, 12)
    const timers = Array.from({ length: pops }, (_, i) =>
      later(() => sound.play('pop', i), AFTER_TEASER + 350 + (i * cells * step) / pops))
    return () => timers.forEach(cancel => cancel())
  }, [cells, step])
  return (
    <>
      <Teaser>Could you stay away?</Teaser>
      <div className="wr-embers" style={delay(t + 1300)} aria-hidden>
        {Array.from({ length: 12 }, (_, i) => (
          <span key={i} style={{ '--x': `${((i * 37) % 26) - 13}vmin`, '--d': `${t + 1300 + i * 260}ms`, '--s': `${0.6 + ((i * 7) % 5) / 5}` } as React.CSSProperties} />
        ))}
      </div>
      <div className="wr-body">
        <div className="wr-in" style={delay(t)}><span className="wr-kicker">longest streak</span></div>
        <div className="wr-big wr-slam" style={delay(t + 200)}>
          <CountUp to={days} format={n => String(Math.round(n))} startAt={t + 350} duration={Math.max(600, cells * step)} />
        </div>
        <div className="grid w-fit gap-[.7vmin]" style={{ gridTemplateColumns: `repeat(${Math.ceil(cells / Math.ceil(cells / 15))}, auto)` }}>
          {Array.from({ length: cells }, (_, i) => (
            <span key={i} className="wr-day" style={delay(t + 350 + i * step)} />
          ))}
        </div>
        <div className="wr-label wr-in" style={delay(t + 900)}>{days === 1 ? 'day in a row' : 'days in a row'}</div>
        {data.busiest_day && (
          <div className="wr-detail wr-in" style={delay(t + 2300)}>
            Busiest day: {shortDate(data.busiest_day.date)}, with {data.busiest_day.messages.toLocaleString('en-US')} messages.
          </div>
        )}
        <Punch at={t + 3300}>{punch}</Punch>
      </div>
    </>
  )
}

function ProjectsSlide({ data, punch }: { data: WrappedData; punch: string }) {
  const t = AFTER_TEASER
  // Third place first: the favorite is the last thing to land.
  const order = data.top_projects.map((p, i) => ({ ...p, rank: i + 1 })).reverse()
  const step = 1000
  return (
    <>
      <Teaser>Where did it all go?</Teaser>
      <div className="wr-body">
        <div className="wr-in" style={delay(t)}><span className="wr-kicker">top projects · {data.project_count} in total</span></div>
        <div className="flex flex-col-reverse gap-[1.6vmin]">
          {order.map((p, i) => (
            <div key={p.name} className={p.rank === 1 ? 'wr-slam' : 'wr-in'} style={delay(t + 400 + i * step)}>
              <div className="flex items-baseline gap-[.5em]">
                <span className="font-mono font-bold opacity-70 text-[clamp(1rem,3vmin,2rem)]">#{p.rank}</span>
                <span className={p.rank === 1 ? 'wr-big-text' : 'wr-label'} style={p.rank === 1 ? undefined : { opacity: 0.85 }}>{p.name}</span>
              </div>
              <div className="wr-detail">{p.sessions.toLocaleString('en-US')} sessions · {pct(p.share)}</div>
            </div>
          ))}
        </div>
        <Punch at={t + 400 + order.length * step + 600}>{punch}</Punch>
      </div>
    </>
  )
}

function ModelsSlide({ data, punch }: { data: WrappedData; punch: string }) {
  const t = AFTER_TEASER
  return (
    <>
      <Teaser>Who did the thinking?</Teaser>
      <div className="wr-body">
        <div className="wr-in" style={delay(t)}><span className="wr-kicker">favorite model</span></div>
        <div className="wr-big-text wr-slam" style={delay(t + 200)}>{data.models[0]?.label}</div>
        <Bars startAt={t + 900} rows={data.models.map(m => ({ name: m.label, share: m.share, value: pct(m.share) }))} />
        <div className="wr-detail wr-in" style={delay(t + 1900)}>Share of your API value, by model.</div>
        <Punch at={t + 2900}>{punch}</Punch>
      </div>
    </>
  )
}

const RANK_MONTAGE_AT = AFTER_TEASER
const RANK_CUT = 620
const RANK_DARK_AT = RANK_MONTAGE_AT + 4 * RANK_CUT
const RANK_GATE_AT = RANK_DARK_AT + 1900
const RANK_HOLD_MS = 1500
const RANK_STALL_MS = 1900

/** How many letters the climb shows before the real one lands: every rank below it. */
const rankClimbSteps = (rank: RankId) => Math.max(1, RANKS.indexOf(rank))
/** Each step up takes a little longer than the one before. */
const rankClimbGap = (i: number) => Math.min(1100, 360 * 1.25 ** i)
/** SS and SSS share the room one letter gets. */
const rankGlyphStyle = (rank: RankId) => ({ '--k': [1, 1, 0.64, 0.47][rank.length] ?? 1 } as React.CSSProperties)
function rankClimbMs(rank: RankId): number {
  let total = RANK_STALL_MS
  for (let i = 0; i < rankClimbSteps(rank); i++) total += rankClimbGap(i)
  return total
}

/** Lets a slide hold auto-advance while it waits for the viewer. The story clock keeps running. */
const HoldContext = createContext<(held: boolean) => void>(() => {})

const DAY_NAMES = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday']

const ROULETTE = [
  'The Night Owl', 'The Builder', 'The Orchestrator', 'The Explorer', 'The Marathoner',
  'The Juggler', 'The Early Bird', 'The Shell Whisperer', 'The Loyalist', 'The Weekend Warrior',
]

function ArchetypeSlide({ data, colors }: { data: WrappedData; colors: ArtColors }) {
  const a = data.archetype
  const [phase, setPhase] = useState<'wait' | 'spin' | 'done'>(() => (prefersReducedMotion() ? 'done' : 'wait'))
  const [spin, setSpin] = useState(0)

  useEffect(() => {
    if (prefersReducedMotion()) return
    const start = later(() => setPhase('spin'), AFTER_TEASER)
    const stop = later(() => setPhase('done'), AFTER_TEASER + 2600)
    return () => { start(); stop() }
  }, [])

  useEffect(() => {
    if (phase !== 'spin') return
    return every(() => { setSpin(n => n + 1); sound.play('tick') }, 120)
  }, [phase])

  useEffect(() => {
    if (phase === 'done') sound.play('reveal')
  }, [phase])

  return (
    <>
      <Teaser>So. What does that make you?</Teaser>
      {phase === 'done' && (
        <>
          <Confetti />
          <div className="wr-art" style={delay(100)}><Art name={ARCHETYPE_ART[a.id]} colors={colors} /></div>
        </>
      )}
      <div className="wr-body">
        {phase === 'spin' && (
          <>
            <div><span className="wr-kicker">reading your year</span></div>
            <div className="wr-big-text" style={{ opacity: 0.55 }}>{ROULETTE[spin % ROULETTE.length]}</div>
          </>
        )}
        {phase === 'done' && (
          <>
            <div className="wr-in"><span className="wr-kicker">your {data.year} archetype</span></div>
            <div className="wr-big-text wr-slam" style={delay(350)}>{a.name}</div>
            <div className="wr-label wr-in" style={delay(1100)}>{a.tagline}</div>
            <div className="wr-detail wr-in" style={delay(2000)}>{a.proof}.</div>
          </>
        )}
      </div>
    </>
  )
}

/** The finale. Letterbox bars close in and the year's numbers flash by in
 *  hard cuts; the screen goes dark and the story stops: the viewer has to
 *  hold a button down to open it. Then the letter climbs from the bottom rank,
 *  slower at every step, stalls one short of the answer and lands.
 *  Only the ranks below the viewer's own are ever shown: nobody learns here
 *  how high the scale goes. */
function RankSlide({ data }: { data: WrappedData }) {
  const m = data.mastery
  const hold = useContext(HoldContext)
  const cuts = useMemo(() => [
    { value: data.sessions.toLocaleString('en-US'), label: 'sessions' },
    { value: data.active_hours.toLocaleString('en-US'), label: 'hours' },
    { value: compact(data.total_tokens), label: 'tokens' },
    data.agents.count > 0
      ? { value: data.agents.count.toLocaleString('en-US'), label: 'sub-agents' }
      : { value: String(data.longest_streak_days), label: 'days in a row' },
  ], [data])
  const [phase, setPhase] = useState<'wait' | 'montage' | 'dark' | 'gate' | 'climb' | 'impact'>(() => (prefersReducedMotion() ? 'impact' : 'wait'))
  const [cut, setCut] = useState(0)
  const [charge, setCharge] = useState(0)
  const [holding, setHolding] = useState(false)
  const [step, setStep] = useState(0)
  const [stalled, setStalled] = useState(false)
  const holdingRef = useRef(false)
  const shown = rankClimbSteps(m.rank)

  useEffect(() => {
    if (prefersReducedMotion()) return
    const timers = [
      later(() => setPhase('montage'), RANK_MONTAGE_AT),
      ...[1, 2, 3].map(i => later(() => setCut(i), RANK_MONTAGE_AT + i * RANK_CUT)),
      later(() => setPhase('dark'), RANK_DARK_AT),
      later(() => setPhase('gate'), RANK_GATE_AT),
    ]
    return () => timers.forEach(cancel => cancel())
  }, [])

  // Auto-advance waits for as long as the gate is closed.
  useEffect(() => {
    hold(phase === 'gate')
    return () => hold(false)
  }, [phase, hold])

  // Holding charges the ring; letting go drains it three times faster.
  useEffect(() => {
    if (phase !== 'gate') return
    let raf = 0
    let prev = storyClock.now()
    let value = 0
    const tick = () => {
      const now = storyClock.now()
      const dt = now - prev
      prev = now
      value = Math.max(0, Math.min(1, value + (holdingRef.current ? dt / RANK_HOLD_MS : -dt / (RANK_HOLD_MS / 3))))
      setCharge(value)
      sound.riser(value)
      if (value >= 1) { setPhase('climb'); return }
      raf = requestAnimationFrame(tick)
    }
    raf = requestAnimationFrame(tick)
    return () => { cancelAnimationFrame(raf); sound.riser(0) }
  }, [phase])

  // The score: the music makes room for the cuts, drops out for the dark and
  // the hold, and comes back once the letter has landed.
  useEffect(() => {
    if (phase === 'montage') { sound.duck(0.3); sound.play('cut', cut) }
  }, [phase, cut])
  useEffect(() => {
    if (phase === 'dark') {
      sound.duck(0, 0.6)
      sound.play('heartbeat')
      return later(() => sound.play('heartbeat', 1), 850)
    }
    if (phase === 'impact') {
      sound.engine(null)
      sound.play('boom')
      sound.play('chord')
      // The theme comes back resolved, in the major.
      sound.scene('anthem')
      return later(() => sound.duck(1, 2.5), 1800)
    }
  }, [phase])
  useEffect(() => {
    if (phase !== 'climb') return
    if (stalled) {
      // The engine cuts out: the quiet is the suspense.
      sound.engine(null)
      sound.play('fizzle')
    } else {
      sound.engine((step + 1) / RANKS.length)
      sound.play('step', step)
    }
  }, [phase, step, stalled])
  useEffect(() => () => { sound.engine(null); sound.riser(0) }, [])

  useEffect(() => {
    if (phase !== 'climb') return
    const timers: Array<() => void> = []
    let at = 0
    for (let i = 1; i < shown; i++) {
      at += rankClimbGap(i - 1)
      timers.push(later(() => setStep(i), at))
    }
    at += rankClimbGap(shown - 1)
    timers.push(later(() => setStalled(true), at))
    timers.push(later(() => setPhase('impact'), at + RANK_STALL_MS))
    return () => timers.forEach(cancel => cancel())
  }, [phase, shown])

  function press(down: boolean) {
    holdingRef.current = down
    setHolding(down)
  }

  const cinematic = phase !== 'wait'
  const hit = phase === 'impact'
  const climbing = RANKS[step]
  // Until the letter lands, nothing on screen wears the final rank's colour.
  const neutral = { '--wr-accent': 'var(--wr-fg)' } as React.CSSProperties
  return (
    <>
      <Teaser>One last thing.</Teaser>
      {cinematic && <div className={`wr-rank-dim ${hit ? 'wr-rank-dim-out' : ''}`} />}

      {phase === 'montage' && (
        <div className="wr-rank-center" style={neutral}>
          <div key={cut} className="wr-rank-cut">
            <div className="wr-rank-cut-value">{cuts[cut].value}</div>
            <div className="wr-rank-cut-label">{cuts[cut].label}</div>
          </div>
        </div>
      )}

      {phase === 'dark' && (
        <div className="wr-rank-center" style={neutral}>
          <div className="wr-rank-beat" />
          <div className="wr-rank-whisper">It all adds up to</div>
        </div>
      )}

      {phase === 'gate' && (
        <div className="wr-rank-center" style={{ ...neutral, '--c': charge, gap: '6vmin' } as React.CSSProperties}>
          <div className="wr-rank-gate-glow" />
          <div className="wr-in"><span className="wr-kicker">your claude code mastery rank</span></div>
          <button
            type="button"
            autoFocus
            className={`wr-rank-hold wr-in ${holding ? 'wr-rank-holding' : ''}`}
            style={delay(250)}
            aria-label="Hold to reveal your rank"
            onClick={e => e.stopPropagation()}
            onContextMenu={e => e.preventDefault()}
            onPointerDown={e => {
              // Capture keeps the hold alive if the finger drifts off the button.
              try { e.currentTarget.setPointerCapture(e.pointerId) } catch { /* not capturable: the hold still works */ }
              press(true)
            }}
            onPointerUp={() => press(false)}
            onPointerCancel={() => press(false)}
            onKeyDown={e => {
              if (e.key !== ' ' && e.key !== 'Enter') return
              e.preventDefault()
              e.stopPropagation()
              if (!e.repeat) press(true)
            }}
            onKeyUp={e => { if (e.key === ' ' || e.key === 'Enter') press(false) }}
            onBlur={() => press(false)}
          >
            <svg viewBox="0 0 100 100" aria-hidden>
              <circle cx="50" cy="50" r="46" className="wr-rank-hold-track" />
              <circle cx="50" cy="50" r="46" pathLength={100} className="wr-rank-hold-fill" style={{ strokeDashoffset: 100 * (1 - charge), opacity: charge > 0 ? 1 : 0 }} />
            </svg>
            <span className="wr-rank-hold-mark">?</span>
          </button>
          <div className="wr-rank-hold-hint wr-in" style={delay(600)}>
            {holding ? 'keep holding' : charge > 0 ? 'do not let go' : 'press and hold to reveal'}
          </div>
        </div>
      )}

      {(phase === 'climb' || hit) && (
        <div
          className={`wr-rank-cam ${hit ? 'wr-rank-cam-hit' : ''}`}
          style={hit ? undefined : ({ '--wr-accent': RANK_COLORS[climbing] } as React.CSSProperties)}
        >
          {hit && (
            <>
              <div className="wr-rank-rays" />
              <div className="wr-rank-flare" />
              {[0, 160, 340].map(d => <div key={d} className="wr-rank-ring" style={delay(d)} />)}
              <div className="wr-rank-sparks" aria-hidden>
                {Array.from({ length: 30 }, (_, i) => (
                  <span key={i} style={{ '--a': `${i * 12 + ((i * 7) % 9)}deg`, '--far': `${34 + ((i * 13) % 30)}vmin`, '--d': `${(i * 17) % 120}ms` } as React.CSSProperties} />
                ))}
              </div>
            </>
          )}
          {!hit && (
            <>
              {/* Going up: the sky slides down past the letter, from dawn at
                  the horizon to open space, and the air streaks by faster at
                  every rank. At the stall the engine cuts and everything hangs. */}
              <div className="wr-rank-sky" style={{ '--alt': Math.min(1, (step + 0.5) / 7) } as React.CSSProperties}>
                <div className="wr-rank-sky-grad" />
              </div>
              <div
                className={`wr-rank-streaks ${stalled ? 'wr-rank-streaks-off' : ''}`}
                style={{ '--v': Math.min(1, 0.4 + step * 0.1), '--s': 1 + step * 0.22 } as React.CSSProperties}
                aria-hidden
              >
                {Array.from({ length: 28 }, (_, i) => (
                  <span
                    key={i}
                    style={{
                      '--x': `${(i * 37 + 11) % 100}%`, '--h': `${10 + ((i * 13) % 22)}vmin`, '--o': 0.25 + ((i * 7) % 6) / 10,
                      '--t': `${700 + ((i * 53) % 600)}ms`, '--dl': `${-((i * 211) % 1300)}ms`,
                    } as React.CSSProperties}
                  />
                ))}
              </div>
            </>
          )}
          {!hit && <div key={`tick-${step}`} className="wr-rank-tick" />}
          {!hit && stalled && <div className="wr-rank-beat" />}
          <div className="wr-rank-center">
            {/* The words around the letter hold their space during the climb,
                so nothing jumps on impact; re-keyed so they animate in then. */}
            <div key={`head-${hit}`} className="wr-in" style={{ ...delay(1100), visibility: hit ? 'visible' : 'hidden' }}>
              <span className="wr-kicker">claude code mastery rank</span>
            </div>
            <div className="wr-rank-glyph">
              {hit
                ? <div className="wr-rank-letter" style={rankGlyphStyle(m.rank)}>{m.rank}</div>
                : (
                  <>
                    <div className={`wr-rank-plume ${stalled ? 'wr-rank-plume-out' : ''}`} />
                    <div className={`wr-rank-rocket ${stalled ? 'wr-rank-stall' : ''}`}>
                      <div key={step} className="wr-rank-step" style={rankGlyphStyle(climbing)}>{climbing}</div>
                    </div>
                    <div key={`title-${step}`} className="wr-rank-step-title">{stalled ? 'or is it' : rankTitle(climbing)}</div>
                  </>
                )}
            </div>
            <div key={`foot-${hit}`} className="flex flex-col items-center gap-[2vmin]" style={{ visibility: hit ? 'visible' : 'hidden' }}>
              <div className="wr-rank-title" aria-label={m.title}>
                {Array.from(m.title).map((ch, i) => (
                  <span key={i} className="wr-in" style={{ ...delay(900 + i * 70), display: 'inline-block', whiteSpace: 'pre' }} aria-hidden>{ch}</span>
                ))}
              </div>
              <div className="wr-detail wr-in font-mono" style={delay(1900)}>
                score <CountUp to={m.score} format={n => String(Math.round(n))} startAt={1900} duration={900} />
              </div>
              <Punch at={3900}>{m.line}</Punch>
            </div>
          </div>
        </div>
      )}

      {hit && (
        <>
          <div className="wr-rank-flash" />
          <Confetti count={80} at={200} />
          <div className="wr-art wr-art-wide" style={delay(3700)}>
            <Radar axes={m.axes} ink="var(--wr-fg)" fill="var(--wr-accent)" line="var(--wr-accent)" labelSize={16} />
          </div>
        </>
      )}

      {cinematic && (
        <>
          <div className={`wr-rank-bar wr-rank-bar-top ${hit ? 'wr-rank-bar-out' : ''}`} />
          <div className={`wr-rank-bar wr-rank-bar-bottom ${hit ? 'wr-rank-bar-out' : ''}`} />
        </>
      )}
    </>
  )
}

// ─── Slide list ─────────────────────────────────────────────────────────────

interface Slide {
  id: string
  theme: ThemeName
  transition: Transition
  pattern?: Pattern
  /** Which side the illustration sits on (content takes the other) */
  side?: 'left' | 'right'
  art?: ArtName
  /** Extra motion for the illustration */
  artClass?: string
  /** Overrides the theme's accent, e.g. with the rank color */
  accent?: string
  /** ms before auto-advance; null holds until the viewer moves on */
  duration: number | null
  node: React.ReactNode
}

function buildSlides(data: WrappedData, recap: React.ReactNode): Slide[] {
  const copy = wrappedCopy(data)
  const slides: Array<Slide | null> = [
    { id: 'intro', theme: 'dark', transition: 'zoom', pattern: 'burst', side: 'right', duration: 5600, node: <IntroSlide year={data.year} /> },
    {
      id: 'volume', art: 'chat', theme: 'orange', transition: 'wipe', pattern: 'dots', side: 'right', duration: 9400,
      node: (
        <StatSlide
          teaser="You and Claude talked. A lot."
          kicker="sessions"
          value={data.sessions}
          label={`sessions in ${data.year}`}
          detail={`${data.messages.toLocaleString('en-US')} messages across ${data.active_days} active days.`}
          punch={copy.volume}
        />
      ),
    },
    data.active_hours > 0 ? {
      id: 'time', art: 'stopwatch', theme: 'violet', transition: 'circle', pattern: 'rings', side: 'left', duration: 9400,
      node: (
        <StatSlide
          teaser="How much of your year was that?"
          kicker="time at the keyboard"
          value={data.active_hours}
          label="hours with Claude at work"
          detail={`Spread over ${data.active_days} days${data.first_day ? `, starting ${shortDate(data.first_day)}` : ''}.`}
          punch={copy.time}
        />
      ),
    } : null,
    {
      id: 'tokens', art: 'coins', theme: 'lime', transition: 'rise', pattern: 'grid', side: 'right', duration: 9400,
      node: (
        <StatSlide
          teaser="Now the big number."
          kicker="tokens"
          value={data.total_tokens}
          format={compact}
          label="tokens in and out, cache included"
          detail={`${pct(data.total_tokens > 0 ? data.cache_read_tokens / data.total_tokens : 0)} cache reads · ${compact(data.cache_write_tokens)} cache writes · ${compact(data.input_tokens)} fresh input · ${compact(data.output_tokens)} written by Claude.`}
          punch={copy.tokens}
        />
      ),
    },
    {
      id: 'cost', art: 'cash', theme: 'plum', transition: 'diag', pattern: 'stripes', side: 'left', duration: 9400,
      node: (
        <StatSlide
          teaser="What would that cost at API prices?"
          kicker="api value"
          value={data.total_cost}
          format={money}
          label="of API value"
          detail={`${pct(data.cache_hit_rate)} cache hit rate. An estimate at list prices, not your bill.`}
          punch={copy.cost}
        />
      ),
    },
    data.top_tools.length > 0
      ? { id: 'tools', art: 'terminal', theme: 'sky', transition: 'split', pattern: 'dots', side: 'right', duration: 9900, node: <ToolsSlide data={data} punch={copy.tools} /> }
      : null,
    data.busiest_hour !== null
      ? { id: 'clock', art: 'clock', theme: 'dark', transition: 'drop', pattern: 'rings', side: 'left', duration: 9900, node: <ClockSlide data={data} punch={copy.clock} /> }
      : null,
    { id: 'streak', art: 'flame', artClass: 'wr-flicker', theme: 'pink', transition: 'iris', pattern: 'burst', side: 'right', duration: 10000, node: <StreakSlide data={data} punch={copy.streak} /> },
    data.top_projects.length > 0
      ? { id: 'projects', art: 'folders', theme: 'orange', transition: 'wipe', pattern: 'grid', side: 'left', duration: 10900, node: <ProjectsSlide data={data} punch={copy.projects} /> }
      : null,
    data.models.length > 0
      ? { id: 'models', art: 'chip', theme: 'violet', transition: 'circle', pattern: 'stripes', side: 'right', duration: 9900, node: <ModelsSlide data={data} punch={copy.models} /> }
      : null,
    data.top_skills.length > 0
      ? { id: 'skills', art: 'wand', theme: 'pink', transition: 'drop', pattern: 'stripes', side: 'left', duration: 9900, node: <SkillsSlide data={data} punch={copy.skills} /> }
      : null,
    data.agents.count > 0 ? {
      id: 'agents', art: 'robot', theme: 'lime', transition: 'diag', pattern: 'dots', side: 'left', duration: 9400,
      node: (
        <StatSlide
          teaser="You did not do this alone."
          kicker="delegation"
          value={data.agents.count}
          label="sub-agents dispatched"
          detail={[
            `Across ${data.agents.sessions.toLocaleString('en-US')} sessions`,
            data.mcp_sessions > 0 ? `MCP tools in ${data.mcp_sessions.toLocaleString('en-US')}` : null,
          ].filter(Boolean).join(' · ') + '.'}
          punch={copy.agents}
        />
      ),
    } : null,
    data.biggest_session ? {
      id: 'marathon', art: 'flag', theme: 'sky', transition: 'rise', pattern: 'rings', side: 'right', duration: 9400,
      node: (
        <StatSlide
          teaser="And then there was that one session."
          kicker="the marathon"
          value={data.biggest_session.messages}
          label="messages in a single session"
          detail={`${data.biggest_session.project}, ${shortDate(data.biggest_session.date)}.${data.compacted_sessions > 0 ? ` ${data.compacted_sessions.toLocaleString('en-US')} sessions ran long enough to compact.` : ''}`}
          punch={copy.marathon}
        />
      ),
    } : null,
    {
      id: 'archetype', theme: 'plum', transition: 'split', pattern: 'burst', side: 'right', duration: 11400,
      node: <ArchetypeSlide data={data} colors={THEMES.plum.art} />,
    },
    {
      id: 'rank', theme: 'dark', transition: 'zoom', pattern: 'grid', side: 'right', accent: RANK_COLORS[data.mastery.rank],
      // Auto-advance is held while the gate is closed, so its wait is not counted.
      duration: RANK_GATE_AT + rankClimbMs(data.mastery.rank) + 8000,
      node: <RankSlide data={data} />,
    },
    { id: 'recap', theme: 'dark', transition: 'rise', duration: null, node: recap },
  ]
  return slides.filter((s): s is Slide => s !== null)
}

// ─── Player ─────────────────────────────────────────────────────────────────

function Layer({ slide, position, total, year }: { slide: Slide; position: number; total: number; year: number }) {
  const theme: Theme = THEMES[slide.theme]
  const side = slide.side ?? 'right'
  const vars = {
    '--wr-bg': theme.bg,
    '--wr-fg': theme.fg,
    '--wr-accent': slide.accent ?? theme.accent,
    '--wr-shadow': theme.shadow,
    // Where the illustration, its disc and the radial patterns are centered.
    '--wr-cx': side === 'right' ? '76%' : '24%',
    '--wr-fade': side === 'right' ? '100deg' : '260deg',
  } as React.CSSProperties
  const framed = slide.id !== 'recap'
  return (
    <div className={`wr-layer wr-t-${slide.transition}`} data-side={side} data-id={slide.id} style={vars}>
      {framed && (
        <>
          {slide.pattern && <div className={`wr-pattern wr-p-${slide.pattern}`} />}
          {slide.art && <div className="wr-disc" />}
          <div className="wr-brand">CC TAP</div>
          <div className="wr-count">WRAPPED {year} · <b>{String(position).padStart(2, '0')}</b>/{String(total).padStart(2, '0')}</div>
          {slide.art && (
            <div className={`wr-art ${slide.artClass ?? ''}`} style={delay(AFTER_TEASER + 500)}><Art name={slide.art} colors={theme.art} /></div>
          )}
        </>
      )}
      {slide.node}
    </div>
  )
}

interface Nav {
  index: number
  /** The slide being covered while the next one transitions in */
  prev: number | null
}

export function WrappedStory({
  data, recap, onClose, startAt = 'intro',
}: {
  data: WrappedData
  /** The last slide: the share card and its controls */
  recap: React.ReactNode
  onClose: () => void
  startAt?: 'intro' | 'recap'
}) {
  const slides = useMemo(() => buildSlides(data, recap), [data, recap])
  const last = slides.length - 1
  const [nav, setNav] = useState<Nav>({ index: startAt === 'recap' ? last : 0, prev: null })
  const [paused, setPaused] = useState(false)
  const barRef = useRef<HTMLSpanElement | null>(null)
  // Pausing stops the story clock, which everything on screen runs on, and the sound with it.
  const pausedRef = useRef(false)
  useEffect(() => {
    pausedRef.current = paused
    storyClock.setPaused(paused)
    sound.setPaused(paused)
  }, [paused])
  useEffect(() => () => { storyClock.setPaused(false); sound.setPaused(false) }, [])
  // A hidden tab gets no frames while real time runs on: without a pause,
  // everything due in the meantime would fire at once on the way back. The
  // clock is stopped here, not only through state, so no hidden time leaks in.
  // A story that was playing picks up again when the tab comes back.
  useEffect(() => {
    let resumeOnReturn = false
    const onVisibility = () => {
      if (!document.hidden) {
        if (resumeOnReturn) setPaused(false)
        resumeOnReturn = false
        return
      }
      if (pausedRef.current) return
      resumeOnReturn = true
      storyClock.setPaused(true)
      sound.setPaused(true)
      setPaused(true)
    }
    document.addEventListener('visibilitychange', onVisibility)
    return () => document.removeEventListener('visibilitychange', onVisibility)
  }, [])
  const [audio, setAudio] = useState(() => ({ muted: sound.muted, unlocked: sound.unlocked }))
  // Browsers keep a page silent until the viewer clicks or presses a key.
  // The sound button is left out: it decides for itself, from the state it was
  // showing when it was pressed, whether the press means "on" or "mute".
  const unlockSound = useCallback((e?: { target: EventTarget | null }) => {
    if (e?.target instanceof Element && e.target.closest('[data-sound-toggle]')) return
    sound.unlock()
    setAudio(a => (a.unlocked === sound.unlocked ? a : { ...a, unlocked: sound.unlocked }))
  }, [])
  const toggleSound = useCallback(() => {
    // Still locked: this press is the gesture that turns sound on, never a mute.
    const wasPlaying = sound.unlocked && !sound.muted
    sound.unlock()
    sound.setMuted(wasPlaying)
    setAudio({ muted: sound.muted, unlocked: sound.unlocked })
  }, [])
  useEffect(() => {
    sound.music(true)
    return () => sound.stop()
  }, [])
  const heldRef = useRef(false)
  const hold = useCallback((held: boolean) => { heldRef.current = held }, [])

  const index = Math.min(nav.index, last)
  const slide = slides[index]

  const go = useCallback((to: number) => {
    setNav(n => {
      const target = Math.max(0, Math.min(last, to))
      return target === n.index ? n : { index: target, prev: n.index }
    })
    setPaused(false)
  }, [last])

  useEffect(() => {
    sound.play('whoosh')
    sound.scene(slide.id)
    sound.duck(1)
    if (slide.id === 'intro' || slide.id === 'archetype' || slide.id === 'rank' || slide.id === 'recap') return
    return later(() => sound.play('slam'), AFTER_TEASER + 200)
  }, [slide.id])

  // The covered slide stays mounted until the transition over it has finished.
  useEffect(() => {
    return later(() => setNav(n => (n.prev === null ? n : { ...n, prev: null })), 950)
  }, [nav.index])

  // Counted on story time, so a pause holds the progress segment along with
  // the slide; a slide waiting for the viewer holds it on its own.
  useEffect(() => {
    const duration = slide.duration
    if (duration === null) return
    let raf = 0
    let elapsed = 0
    let prev = storyClock.now()
    const tick = () => {
      const now = storyClock.now()
      if (!heldRef.current) elapsed += now - prev
      prev = now
      const p = Math.min(1, elapsed / duration)
      if (barRef.current) barRef.current.style.transform = `scaleX(${p})`
      if (p >= 1) { go(index + 1); return }
      raf = requestAnimationFrame(tick)
    }
    raf = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(raf)
  }, [index, slide.duration, go])

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      unlockSound(e)
      const el = e.target as HTMLElement | null
      if (el && (el.tagName === 'INPUT' || el.tagName === 'TEXTAREA')) return
      if (e.key === 'ArrowRight') go(index + 1)
      else if (e.key === 'ArrowLeft') go(index - 1)
      else if (e.key === ' ') { e.preventDefault(); setPaused(p => !p) }
      else if (e.key === 'Escape') onClose()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [go, index, onClose, unlockSound])

  useEffect(() => {
    const prev = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => { document.body.style.overflow = prev }
  }, [])

  const isRecap = slide.id === 'recap'

  function onStageClick(e: React.MouseEvent<HTMLDivElement>) {
    if (isRecap) return
    const rect = e.currentTarget.getBoundingClientRect()
    go((e.clientX - rect.left) / rect.width < 0.3 ? index - 1 : index + 1)
  }

  // Covered slide first, incoming slide on top. Keyed by slide, so the one
  // being covered keeps its finished state instead of replaying.
  const layers = nav.prev !== null && nav.prev !== index && slides[nav.prev] ? [nav.prev, index] : [index]

  return createPortal(
    <div className={`wr-root ${paused ? 'wr-paused' : ''}`} onPointerDownCapture={unlockSound} role="dialog" aria-modal="true" aria-label={`Claude Code Wrapped ${data.year}`}>
      <div className="flex gap-1.5 px-4 pt-3 sm:px-6">
        {slides.map((s, i) => (
          <button
            key={s.id}
            type="button"
            aria-label={`Go to screen ${i + 1}`}
            onClick={() => go(i)}
            className="relative h-1.5 flex-1 overflow-hidden rounded-full bg-white/15"
          >
            {/* Keyed by state: the clock writes to this node's style directly, so a
                segment that stops being active must remount to drop that width. */}
            <span
              key={i === index ? 'active' : i < index ? 'done' : 'todo'}
              ref={i === index ? barRef : undefined}
              className="absolute inset-0 origin-left rounded-full bg-[#fbbf24]"
              style={{ transform: `scaleX(${i < index || (i === index && s.duration === null) ? 1 : 0})` }}
            />
          </button>
        ))}
      </div>

      <div className="flex min-h-0 flex-1 p-3 sm:p-5">
        <div className="wr-stage" onClick={onStageClick}>
          <HoldContext.Provider value={hold}>
            {layers.map(i => (
              <Layer key={slides[i].id} slide={slides[i]} position={i + 1} total={slides.length} year={data.year} />
            ))}
          </HoldContext.Provider>
        </div>
      </div>

      <div className="flex items-center justify-between gap-3 px-4 pb-3 sm:px-6 sm:pb-4">
        <button type="button" className="wr-ctl" aria-label="Previous screen" disabled={index === 0} onClick={() => go(index - 1)}>
          <ChevronLeft className="size-5" />
        </button>
        <div className="flex items-center gap-3 text-sm text-white/60">
          {!isRecap && (
            <button type="button" className="wr-ctl" aria-label={paused ? 'Play' : 'Pause'} onClick={() => setPaused(p => !p)}>
              {paused ? <Play className="size-4" /> : <Pause className="size-4" />}
            </button>
          )}
          <span className="hidden sm:inline">arrow keys to move · space to pause</span>
          <button
            type="button"
            className="wr-ctl"
            data-sound-toggle
            style={audio.unlocked ? undefined : { width: 'auto', padding: '0 .9rem', gap: '.4rem' }}
            aria-label={audio.muted || !audio.unlocked ? 'Turn sound on' : 'Mute'}
            onClick={toggleSound}
          >
            {audio.muted || !audio.unlocked ? <VolumeX className="size-4" /> : <Volume2 className="size-4" />}
            {!audio.unlocked && <span className="text-xs font-semibold">Sound</span>}
          </button>
          <button type="button" className="wr-ctl" aria-label="Close Wrapped" onClick={onClose}>
            <X className="size-4" />
          </button>
        </div>
        <button type="button" className="wr-ctl" aria-label="Next screen" disabled={index === last} onClick={() => go(index + 1)}>
          <ChevronRight className="size-5" />
        </button>
      </div>
    </div>,
    document.body,
  )
}
