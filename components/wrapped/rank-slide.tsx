'use client'

import { useContext, useEffect, useMemo, useRef, useState } from 'react'
import type { WrappedData } from '@/lib/wrapped'
import { RANKS, compact, rankTitle, type RankId } from '@/lib/wrapped'
import { RANK_HOLD_MS, rankClimb, rankOpening } from '@/lib/rank-reveal'
import { sound } from '@/components/wrapped/sound'
import { RANK_COLORS, Radar } from '@/components/wrapped/art'
import { AFTER_TEASER, Confetti, CountUp, HoldContext, Punch, Teaser, delay, later, prefersReducedMotion, storyClock } from '@/components/wrapped/story-kit'

const OPENING = rankOpening(AFTER_TEASER)

/** SS and SSS share the room one letter gets. */
const rankGlyphStyle = (rank: RankId) => ({ '--k': [1, 1, 0.64, 0.47][rank.length] ?? 1 } as React.CSSProperties)

/** The finale. Letterbox bars close in and the year's numbers flash by in
 *  hard cuts; the screen goes dark and the story stops: the viewer has to
 *  hold a button down to open it. Then the letter climbs from the bottom rank,
 *  slower at every step, stalls one short of the answer and lands.
 *  Only the ranks below the viewer's own are ever shown: nobody learns here
 *  how high the scale goes. */
export function RankSlide({ data }: { data: WrappedData }) {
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
  const climb = useMemo(() => rankClimb(m.rank), [m.rank])

  useEffect(() => {
    if (prefersReducedMotion()) return
    const timers = [
      later(() => setPhase('montage'), OPENING.montageAt),
      ...OPENING.cutsAt.slice(1).map((at, i) => later(() => setCut(i + 1), at)),
      later(() => setPhase('dark'), OPENING.darkAt),
      later(() => setPhase('gate'), OPENING.gateAt),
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
    const timers = [
      ...climb.stepsAt.slice(1).map((at, i) => later(() => setStep(i + 1), at)),
      later(() => setStalled(true), climb.stallAt),
      later(() => setPhase('impact'), climb.impactAt),
    ]
    return () => timers.forEach(cancel => cancel())
  }, [phase, climb])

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
