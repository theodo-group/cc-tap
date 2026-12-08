'use client'

import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { ChevronLeft, ChevronRight, Pause, Play, Volume2, VolumeX, X } from 'lucide-react'
import './wrapped.css'
import type { WrappedData } from '@/lib/wrapped'
import { ARCHETYPE_NAMES, compact, hourLabel, money, pct, wrappedCopy } from '@/lib/wrapped'
import { rankSlideMs } from '@/lib/rank-reveal'
import { sound } from '@/components/wrapped/sound'
import { RankSlide } from '@/components/wrapped/rank-slide'
import { AFTER_TEASER, Confetti, CountUp, HoldContext, Punch, Teaser, delay, every, later, prefersReducedMotion, storyClock } from '@/components/wrapped/story-kit'
import { ARCHETYPE_ART, Art, CREAM, INK, RANK_COLORS, type ArtColors, type ArtName } from '@/components/wrapped/art'

// The year, one screen at a time. Each slide opens on a teaser line, then
// reveals its number, then lands a punchline; the player auto-advances like a
// story, cuts between slides with a different transition each time, and ends
// on the share card.

// ─── Themes ─────────────────────────────────────────────────────────────────

interface Theme {
  bg: string
  fg: string
  accent: string
  shadow: string
  art: ArtColors
}

export const THEMES = {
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

const DAY_NAMES = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday']

const ROULETTE = Object.values(ARCHETYPE_NAMES)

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
      duration: rankSlideMs(data.mastery.rank, AFTER_TEASER),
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
