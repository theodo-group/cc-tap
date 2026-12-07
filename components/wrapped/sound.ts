/** Sound for the Wrapped story, synthesized in the browser: no audio files.
 *
 *  Browsers only let a page make sound after the viewer has clicked or pressed
 *  a key, so nothing here creates an AudioContext until `unlock()` is called
 *  from such a gesture. Every call before that is a silent no-op, and the
 *  music simply starts as soon as the unlock happens. */

const MUTED_KEY = 'cc-tap:wrapped-muted'

export type Sfx =
  | 'whoosh' | 'slam' | 'punch' | 'tick' | 'pop' | 'cut' | 'heartbeat'
  | 'step' | 'fizzle' | 'boom' | 'chord' | 'reveal'

interface ToneOpts {
  type?: OscillatorType
  freq: number
  /** Glide to this frequency over the note */
  to?: number
  dur: number
  gain: number
  delay?: number
  attack?: number
  /** Low-pass cutoff, when the raw wave is too bright */
  cutoff?: number
  /** Hold the level and release at the end, like a bowed or sung note, instead of dying away like a struck one */
  sustain?: boolean
  /** Vibrato depth in semitones, eased in after the note starts */
  vibrato?: number
}

interface NoiseOpts {
  dur: number
  gain: number
  delay?: number
  filter?: BiquadFilterType
  freq: number
  to?: number
  q?: number
  /** Hold the level and cut it at the end */
  sustain?: boolean
}

const semitones = (base: number, n: number) => base * 2 ** (n / 12)

// ─── Music ──────────────────────────────────────────────────────────────────
//
// Synthwave: a minor key, a saw bass pulsing in eighth notes, a gated snare on
// two and four, sixteenth-note arpeggios, wide detuned pads, a saw lead with an
// echo, and electronic tom fills. One score, a different arrangement for every
// slide; the key rises twice on the way to the finale, which resolves to the
// relative major. Patterns are sixteen steps to the bar.

const BPM = 108
const STEP = 60 / BPM / 4 // one sixteenth note
/** C3: every scene's notes are semitones from this, plus the scene's key. */
const ROOT = 130.81
/** The finale's home note (E3): the reveal's notes and chord are tuned to it. */
const FINALE = semitones(ROOT, 4)

/** Four notes, low to high. */
type Chord = [number, number, number, number]
const Am9: Chord = [9, 12, 16, 23], Fmaj7: Chord = [5, 9, 12, 16], Cadd9: Chord = [0, 4, 7, 14]
const Gadd9: Chord = [7, 11, 14, 21], Dm7: Chord = [2, 5, 9, 12]

const PROGRESSIONS = {
  /** i VI III VII */
  home: [Am9, Fmaj7, Cadd9, Gadd9],
  /** i III VII VI */
  drive: [Am9, Cadd9, Gadd9, Fmaj7],
  /** iv VI i VII */
  dark: [Dm7, Fmaj7, Am9, Gadd9],
  /** VI VII i i: climbs and arrives */
  lift: [Fmaj7, Gadd9, Am9, Am9],
  hold: [Am9, Am9, Am9, Am9],
  /** I V vi IV in the relative major */
  anthem: [Cadd9, Gadd9, Am9, Fmaj7],
}

/** A lead note: step in the eight-bar phrase, semitones above C4, length in steps. */
type Note = [number, number, number]
const at = (offset: number, notes: Note[]): Note[] => notes.map(([s, n, d]) => [s + offset, n, d])

// The leads stay on A minor pentatonic (A C D E G), which sits well over every
// chord above, so any lead can play over any progression.
const CALL: Note[] = [[0, 16, 3], [3, 19, 3], [6, 21, 4], [10, 19, 2], [12, 16, 4], [16, 14, 3], [19, 16, 3], [22, 19, 6], [28, 16, 2], [30, 14, 2]]
const HOOKS = {
  /** Syncopated: the main lead */
  bounce: [
    ...CALL,
    ...at(32, [[0, 16, 3], [3, 19, 3], [6, 21, 4], [10, 24, 2], [12, 21, 4], [16, 19, 3], [19, 16, 3], [22, 14, 6], [28, 12, 4]]),
    ...at(64, CALL),
    ...at(96, [[0, 16, 3], [3, 19, 3], [6, 21, 4], [10, 24, 2], [12, 26, 4], [16, 24, 3], [19, 21, 3], [22, 19, 10]]),
  ] as Note[],
  /** Long held notes: the slow, wide lead */
  float: [
    [0, 21, 6], [6, 19, 2], [8, 16, 8], [16, 14, 6], [22, 16, 2], [24, 19, 8],
    [32, 21, 6], [38, 24, 2], [40, 21, 8], [48, 19, 6], [54, 16, 2], [56, 14, 8],
    [64, 21, 6], [70, 19, 2], [72, 16, 8], [80, 14, 6], [86, 16, 2], [88, 19, 8],
    [96, 24, 6], [102, 21, 2], [104, 19, 8], [112, 16, 6], [118, 19, 2], [120, 21, 8],
  ] as Note[],
  /** Repeated notes, pushing forward */
  push: [0, 32, 64, 96].flatMap((bar, i) => [
    ...at(bar, [[0, 19, 2], [2, 19, 2], [4, 21, 2], [6, 19, 4], [10, 16, 2], [12, 14, 4]] as Note[]),
    ...at(bar + 16, (i % 2 === 0
      ? [[0, 16, 2], [2, 16, 2], [4, 19, 2], [6, 16, 4], [10, 14, 2], [12, 12, 4]]
      : i === 1
        ? [[0, 21, 2], [2, 21, 2], [4, 24, 2], [6, 21, 4], [10, 19, 2], [12, 16, 4]]
        : [[0, 24, 2], [2, 24, 2], [4, 26, 2], [6, 24, 4], [10, 21, 2], [12, 19, 4]]) as Note[]),
  ]),
}

interface Scene {
  /** Semitones above A minor */
  key: number
  prog: keyof typeof PROGRESSIONS
  /** `r` a bass note, `R` the same an octave up, `s` a note held until the next one */
  bass: string
  /** Chord tones 0..3, low to high. `saw` is the bright sequencer, `bell` a soft FM-like chime. */
  arp?: { steps: string; wave: 'saw' | 'bell'; octave: number; gain: number }
  /** A wide detuned pad, held for the bar */
  pad: number
  kick?: string
  /** The big gated snare */
  snare?: string
  /** `x` closed, `X` accented, `o` open */
  hat?: string
  /** Electronic toms tumbling down at the end of every fourth bar */
  fill?: boolean
  hook?: { notes: keyof typeof HOOKS; gain: number; octave?: number }
  level: number
}

const PULSE = 'r.r.r.r.r.r.r.r.'
const OCTAVES = 'r.R.r.R.r.R.r.R.'
const GALLOP = 'r.rrr.rrr.rrr.rr'
const BEAT = { kick: 'x...x...x...x...', snare: '....x.......x...', hat: 'x.x.x.x.x.x.x.x.' }
const HALF = { kick: 'x.........x.....', snare: '........x.......', hat: 'x.x.x.x.x.x.x.xx' }
const RUN = '0123012301230123'
const WAVE = '0123212301232123'

const SCENES: Record<string, Scene> = {
  // The classic opening: arpeggio and pad alone, no drums yet.
  intro: {
    key: 0, prog: 'home', level: 0.85, pad: 0.8, bass: 's...............',
    arp: { steps: WAVE, wave: 'saw', octave: 2, gain: 0.07 },
  },
  volume: {
    key: 0, prog: 'home', level: 0.95, pad: 0.6, bass: PULSE, ...BEAT, fill: true,
    arp: { steps: WAVE, wave: 'saw', octave: 2, gain: 0.05 },
    hook: { notes: 'float', gain: 0.11 },
  },
  time: {
    key: 0, prog: 'dark', level: 0.9, pad: 0.8, bass: 's.......s.......', ...HALF,
    arp: { steps: '0...2...3...2...', wave: 'bell', octave: 3, gain: 0.1 },
    hook: { notes: 'float', gain: 0.11 },
  },
  tokens: {
    key: 0, prog: 'drive', level: 1, pad: 0.5, bass: OCTAVES, ...BEAT, hat: 'x.xxX.xxx.xxX.xx', fill: true,
    arp: { steps: RUN, wave: 'saw', octave: 3, gain: 0.045 },
    hook: { notes: 'push', gain: 0.11 },
  },
  cost: {
    key: 0, prog: 'dark', level: 1, pad: 0.7, bass: PULSE, ...HALF, fill: true,
    hook: { notes: 'bounce', gain: 0.12 },
  },
  // Sequencer and drums only: no pad, no lead.
  tools: {
    key: 0, prog: 'drive', level: 0.9, pad: 0, bass: GALLOP, ...BEAT, hat: 'xxXxxxXxxxXxxxXx',
    arp: { steps: '0.0.2.0.1.0.2.3.', wave: 'saw', octave: 2, gain: 0.07 },
  },
  // Night drive: no kick, just the pad, bells and a slow lead.
  clock: {
    key: 0, prog: 'home', level: 0.85, pad: 0.9, bass: 's...............', hat: 'X...x...x...x...',
    arp: { steps: '0...2...3...1...', wave: 'bell', octave: 3, gain: 0.11 },
    hook: { notes: 'float', gain: 0.11, octave: 1 },
  },
  streak: {
    key: 0, prog: 'lift', level: 1, pad: 0.6, bass: GALLOP, ...BEAT, fill: true,
    arp: { steps: RUN, wave: 'saw', octave: 2, gain: 0.05 },
    hook: { notes: 'push', gain: 0.12 },
  },
  projects: {
    key: 2, prog: 'home', level: 1, pad: 0.6, bass: OCTAVES, ...BEAT, hat: 'x.x.x.x.x.x.o.x.', fill: true,
    arp: { steps: WAVE, wave: 'saw', octave: 2, gain: 0.05 },
    hook: { notes: 'bounce', gain: 0.12 },
  },
  models: {
    key: 2, prog: 'dark', level: 0.9, pad: 0.8, bass: 's.......s.....r.', ...HALF,
    arp: { steps: '0.2.3.2.1.2.3.2.', wave: 'bell', octave: 2, gain: 0.1 },
    hook: { notes: 'float', gain: 0.11 },
  },
  skills: {
    key: 2, prog: 'drive', level: 0.95, pad: 0.5, bass: 'r..R..r.r..R..r.', ...BEAT, hat: 'x.x.x.xxx.x.o.x.',
    arp: { steps: WAVE, wave: 'saw', octave: 3, gain: 0.045 },
    hook: { notes: 'push', gain: 0.11, octave: 1 },
  },
  agents: {
    key: 2, prog: 'lift', level: 1.05, pad: 0.7, bass: GALLOP, ...BEAT, hat: 'x.xxX.xxx.xxX.xx', fill: true,
    hook: { notes: 'bounce', gain: 0.13 },
  },
  marathon: {
    key: 4, prog: 'drive', level: 1.1, pad: 0.6, bass: GALLOP, ...BEAT, hat: 'x.xxX.xxx.xxX.xx', fill: true,
    arp: { steps: RUN, wave: 'saw', octave: 3, gain: 0.045 },
    hook: { notes: 'push', gain: 0.13 },
  },
  archetype: {
    key: 4, prog: 'hold', level: 0.9, pad: 0.5, bass: PULSE, kick: 'x...x...x...x...', hat: 'xxxxxxxxxxxxxxxx',
    arp: { steps: RUN, wave: 'saw', octave: 2, gain: 0.05 },
  },
  rank: {
    key: 4, prog: 'hold', level: 0.8, pad: 0.8, bass: 's...............',
  },
  anthem: {
    key: 4, prog: 'anthem', level: 1.15, pad: 0.7, bass: OCTAVES, ...BEAT, hat: 'x.xxX.xxx.xxX.xx', fill: true,
    arp: { steps: WAVE, wave: 'saw', octave: 3, gain: 0.045 },
    hook: { notes: 'bounce', gain: 0.14 },
  },
  recap: {
    key: 4, prog: 'anthem', level: 0.85, pad: 0.8, bass: PULSE, ...HALF,
    arp: { steps: '0.2.3.2.1.2.3.2.', wave: 'bell', octave: 2, gain: 0.1 },
    hook: { notes: 'float', gain: 0.11 },
  },
}

class WrappedSound {
  private ctx: AudioContext | null = null
  private master: GainNode | null = null
  private sfxBus: GainNode | null = null
  private musicBus: GainNode | null = null
  private echoBus: GainNode | null = null
  private noiseBuffer: AudioBuffer | null = null
  private mutedValue: boolean | null = null
  private lastPlayed = new Map<string, number>()

  private wantMusic = false
  private musicTimer: ReturnType<typeof setInterval> | null = null
  private nextStepAt = 0
  private stepIndex = 0
  private duckLevel = 1
  private paused = false
  private sceneId = 'intro'
  private pendingScene: string | null = null
  private answer = true

  private riserNodes: { osc: OscillatorNode; gain: GainNode } | null = null
  private engineNodes: { src: AudioBufferSourceNode; hum: OscillatorNode; filter: BiquadFilterNode; gain: GainNode } | null = null

  get muted(): boolean {
    if (this.mutedValue === null) {
      try { this.mutedValue = localStorage.getItem(MUTED_KEY) === '1' } catch { this.mutedValue = false }
    }
    return this.mutedValue
  }

  get unlocked(): boolean {
    return this.ctx !== null
  }

  setMuted(muted: boolean): void {
    this.mutedValue = muted
    try { localStorage.setItem(MUTED_KEY, muted ? '1' : '0') } catch { /* private mode: the choice lasts this visit */ }
    if (this.ctx && this.master) this.master.gain.setTargetAtTime(muted ? 0 : 0.72, this.ctx.currentTime, 0.03)
  }

  /** Call from a click or key press. Safe to call any number of times. */
  unlock(): void {
    if (typeof window === 'undefined') return
    if (!this.ctx) {
      const Ctor = window.AudioContext
        ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext
      if (!Ctor) return
      const ctx = new Ctor()
      const limiter = ctx.createDynamicsCompressor()
      limiter.threshold.value = -16
      limiter.ratio.value = 16
      limiter.attack.value = 0.002
      limiter.release.value = 0.12
      limiter.connect(ctx.destination)
      this.master = ctx.createGain()
      this.master.gain.value = this.muted ? 0 : 0.72
      this.master.connect(limiter)
      this.sfxBus = ctx.createGain()
      this.sfxBus.connect(this.master)
      this.musicBus = ctx.createGain()
      this.musicBus.gain.value = 0.7 * this.duckLevel
      this.musicBus.connect(this.master)
      // A little room around everything: decaying noise as the impulse response.
      const hall = ctx.createConvolver()
      const length = Math.floor(ctx.sampleRate * 1.9)
      const impulse = ctx.createBuffer(2, length, ctx.sampleRate)
      for (let ch = 0; ch < 2; ch++) {
        const data = impulse.getChannelData(ch)
        for (let i = 0; i < length; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / length) ** 3
      }
      hall.buffer = impulse
      const wet = ctx.createGain()
      wet.gain.value = 0.16
      this.musicBus.connect(hall)
      this.sfxBus.connect(hall)
      hall.connect(wet).connect(this.master)
      // The hook and the bells repeat a dotted eighth later, fading.
      this.echoBus = ctx.createGain()
      this.echoBus.connect(this.musicBus)
      const echo = ctx.createDelay(1)
      echo.delayTime.value = STEP * 3
      const feedback = ctx.createGain()
      feedback.gain.value = 0.36
      const echoWet = ctx.createGain()
      echoWet.gain.value = 0.32
      this.echoBus.connect(echo)
      echo.connect(feedback).connect(echo)
      echo.connect(echoWet).connect(this.musicBus)
      this.ctx = ctx
      document.addEventListener('visibilitychange', this.onVisibility)
      if (this.wantMusic) this.startMusic()
    }
    if (this.ctx.state === 'suspended' && !document.hidden && !this.paused) void this.ctx.resume()
  }

  // A tab left in the background should not keep playing.
  private onVisibility = () => {
    if (!this.ctx) return
    if (document.hidden || this.paused) void this.ctx.suspend()
    else void this.ctx.resume()
  }

  /** Freeze all sound, music included, while the story is paused. */
  setPaused(paused: boolean): void {
    this.paused = paused
    this.onVisibility()
  }

  // ─── Building blocks ──────────────────────────────────────────────────────

  private tone(bus: GainNode, o: ToneOpts): void {
    const ctx = this.ctx
    if (!ctx) return
    const at = ctx.currentTime + (o.delay ?? 0)
    const osc = ctx.createOscillator()
    osc.type = o.type ?? 'sine'
    osc.frequency.setValueAtTime(o.freq, at)
    if (o.to) osc.frequency.exponentialRampToValueAtTime(Math.max(1, o.to), at + o.dur)
    const gain = ctx.createGain()
    gain.gain.setValueAtTime(0.0001, at)
    const attack = Math.min(o.attack ?? 0.005, o.dur / 2)
    gain.gain.linearRampToValueAtTime(o.gain, at + attack)
    if (o.sustain) {
      gain.gain.setValueAtTime(o.gain, at + Math.max(attack, o.dur * 0.72))
      gain.gain.linearRampToValueAtTime(0.0001, at + o.dur)
    } else {
      gain.gain.exponentialRampToValueAtTime(0.0001, at + o.dur)
    }
    if (o.vibrato) {
      const lfo = ctx.createOscillator()
      lfo.frequency.value = 5.6
      const depth = ctx.createGain()
      depth.gain.setValueAtTime(0, at)
      depth.gain.linearRampToValueAtTime(o.freq * (2 ** (o.vibrato / 12) - 1), at + Math.min(0.4, o.dur * 0.6))
      lfo.connect(depth).connect(osc.frequency)
      lfo.start(at)
      lfo.stop(at + o.dur + 0.05)
    }
    if (o.cutoff) {
      const filter = ctx.createBiquadFilter()
      filter.type = 'lowpass'
      filter.frequency.value = o.cutoff
      osc.connect(filter).connect(gain)
    } else {
      osc.connect(gain)
    }
    gain.connect(bus)
    osc.start(at)
    osc.stop(at + o.dur + 0.05)
  }

  private noiseSource(): AudioBufferSourceNode | null {
    const ctx = this.ctx
    if (!ctx) return null
    if (!this.noiseBuffer) {
      const buffer = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate)
      const data = buffer.getChannelData(0)
      for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1
      this.noiseBuffer = buffer
    }
    const src = ctx.createBufferSource()
    src.buffer = this.noiseBuffer
    src.loop = true
    return src
  }

  private noise(bus: GainNode, o: NoiseOpts): void {
    const ctx = this.ctx
    const src = this.noiseSource()
    if (!ctx || !src) return
    const at = ctx.currentTime + (o.delay ?? 0)
    const filter = ctx.createBiquadFilter()
    filter.type = o.filter ?? 'lowpass'
    filter.Q.value = o.q ?? 0.8
    filter.frequency.setValueAtTime(o.freq, at)
    if (o.to) filter.frequency.exponentialRampToValueAtTime(o.to, at + o.dur)
    const gain = ctx.createGain()
    gain.gain.setValueAtTime(0.0001, at)
    gain.gain.linearRampToValueAtTime(o.gain, at + Math.min(0.02, o.dur / 4))
    if (o.sustain) {
      gain.gain.linearRampToValueAtTime(o.gain * 0.55, at + o.dur * 0.85)
      gain.gain.linearRampToValueAtTime(0.0001, at + o.dur)
    } else {
      gain.gain.exponentialRampToValueAtTime(0.0001, at + o.dur)
    }
    src.connect(filter).connect(gain).connect(bus)
    src.start(at, Math.random())
    src.stop(at + o.dur + 0.05)
  }

  // ─── One-shots ────────────────────────────────────────────────────────────

  /** `n` picks the pitch for `pop` (any small integer) and `step` (the rank's index). */
  play(name: Sfx, n = 0): void {
    const ctx = this.ctx
    const bus = this.sfxBus
    if (!ctx || !bus || ctx.state !== 'running') return
    // The same cue twice in a few milliseconds is a double-fired effect, not a choice.
    const key = `${name}:${n}`
    const last = this.lastPlayed.get(key) ?? -1
    if (ctx.currentTime - last < 0.03) return
    this.lastPlayed.set(key, ctx.currentTime)

    switch (name) {
      case 'whoosh':
        this.noise(bus, { dur: 0.38, gain: 0.16, filter: 'bandpass', freq: 380, to: 2600, q: 1.4 })
        break
      case 'slam':
        this.tone(bus, { freq: 160, to: 46, dur: 0.28, gain: 0.5 })
        this.noise(bus, { dur: 0.09, gain: 0.14, freq: 900 })
        break
      case 'punch':
        this.tone(bus, { type: 'square', freq: 660, dur: 0.07, gain: 0.06, cutoff: 2400 })
        this.tone(bus, { type: 'square', freq: 990, dur: 0.1, gain: 0.06, cutoff: 2400, delay: 0.07 })
        break
      case 'tick':
        this.tone(bus, { type: 'square', freq: 1250, dur: 0.025, gain: 0.035, cutoff: 3000 })
        break
      case 'pop':
        this.tone(bus, { type: 'triangle', freq: semitones(392, n), dur: 0.09, gain: 0.13 })
        break
      case 'cut':
        this.tone(bus, { freq: 120, to: 38, dur: 0.34, gain: 0.6 })
        this.noise(bus, { dur: 0.06, gain: 0.16, filter: 'highpass', freq: 2500 })
        break
      case 'heartbeat':
        this.tone(bus, { freq: 62, to: 40, dur: 0.22, gain: 0.7 })
        this.tone(bus, { freq: 56, to: 38, dur: 0.26, gain: 0.5, delay: 0.2 })
        break
      case 'step': {
        // One note per rank, up a pentatonic scale, so the climb is a rising line.
        const scale = [0, 2, 4, 7, 9, 12, 14, 16, 19, 21]
        const freq = semitones(FINALE * 2, scale[Math.min(n, scale.length - 1)])
        this.tone(bus, { type: 'sawtooth', freq, dur: 0.42, gain: 0.16, cutoff: 2200 })
        this.tone(bus, { type: 'triangle', freq: freq * 2, dur: 0.3, gain: 0.08 })
        this.noise(bus, { dur: 0.18, gain: 0.08, filter: 'bandpass', freq: 700, to: 3000, q: 1.2 })
        break
      }
      case 'fizzle':
        this.noise(bus, { dur: 1.2, gain: 0.16, freq: 1400, to: 90 })
        this.tone(bus, { freq: 280, to: 70, dur: 1.1, gain: 0.12 })
        break
      case 'boom':
        this.tone(bus, { freq: 95, to: 27, dur: 1.7, gain: 0.95 })
        this.noise(bus, { dur: 1.3, gain: 0.45, freq: 900, to: 60 })
        this.noise(bus, { dur: 0.5, gain: 0.12, filter: 'highpass', freq: 4000 })
        break
      case 'chord':
        // The finale's major chord, wide, with a run of bright notes over the top.
        for (const [i, s] of [0, 7, 12, 16, 19, 24].entries()) {
          this.tone(bus, { type: 'sawtooth', freq: semitones(FINALE, s) * (1 + (i % 2 ? 0.004 : -0.004)), dur: 2.8, gain: 0.07, attack: 0.02, cutoff: 2600 })
        }
        for (const [i, s] of [24, 28, 31, 36, 40, 43].entries()) {
          this.tone(bus, { type: 'triangle', freq: semitones(FINALE, s), dur: 0.5, gain: 0.09, delay: 0.12 + i * 0.07 })
        }
        break
      case 'reveal':
        for (const s of [0, 7, 12, 19]) this.tone(bus, { type: 'sawtooth', freq: semitones(ROOT * 2, 4 + s), dur: 1.2, gain: 0.06, attack: 0.01, cutoff: 2400 })
        this.tone(bus, { freq: 130, to: 50, dur: 0.4, gain: 0.4 })
        break
    }
  }

  // ─── Sustained sounds ─────────────────────────────────────────────────────

  /** The hold-to-reveal charge, 0..1: a tone that climbs as the ring fills. 0 stops it. */
  riser(charge: number): void {
    const ctx = this.ctx
    const bus = this.sfxBus
    if (!ctx || !bus) return
    if (charge <= 0) {
      const nodes = this.riserNodes
      if (!nodes) return
      this.riserNodes = null
      nodes.gain.gain.setTargetAtTime(0, ctx.currentTime, 0.04)
      nodes.osc.stop(ctx.currentTime + 0.3)
      return
    }
    if (!this.riserNodes) {
      const osc = ctx.createOscillator()
      osc.type = 'sawtooth'
      const filter = ctx.createBiquadFilter()
      filter.type = 'lowpass'
      filter.frequency.value = 1800
      const gain = ctx.createGain()
      gain.gain.value = 0
      osc.connect(filter).connect(gain).connect(bus)
      osc.start()
      this.riserNodes = { osc, gain }
    }
    this.riserNodes.osc.frequency.setTargetAtTime(110 * 2 ** (charge * 2.5), ctx.currentTime, 0.03)
    this.riserNodes.gain.gain.setTargetAtTime(0.04 + charge * 0.14, ctx.currentTime, 0.03)
  }

  /** The rocket: a rumble that opens up with `level` 0..1. `null` cuts it. */
  engine(level: number | null): void {
    const ctx = this.ctx
    const bus = this.sfxBus
    if (!ctx || !bus) return
    if (level === null) {
      const nodes = this.engineNodes
      if (!nodes) return
      this.engineNodes = null
      nodes.gain.gain.setTargetAtTime(0, ctx.currentTime, 0.12)
      nodes.src.stop(ctx.currentTime + 0.8)
      nodes.hum.stop(ctx.currentTime + 0.8)
      return
    }
    if (!this.engineNodes) {
      const src = this.noiseSource()
      if (!src) return
      const filter = ctx.createBiquadFilter()
      filter.type = 'lowpass'
      const gain = ctx.createGain()
      gain.gain.value = 0
      const hum = ctx.createOscillator()
      hum.type = 'sawtooth'
      const humGain = ctx.createGain()
      humGain.gain.value = 0.35
      src.connect(filter).connect(gain).connect(bus)
      hum.connect(humGain).connect(filter)
      src.start()
      hum.start()
      this.engineNodes = { src, hum, filter, gain }
    }
    const l = Math.max(0, Math.min(1, level))
    this.engineNodes.filter.frequency.setTargetAtTime(140 + l * 620, ctx.currentTime, 0.15)
    this.engineNodes.hum.frequency.setTargetAtTime(42 + l * 40, ctx.currentTime, 0.15)
    this.engineNodes.gain.gain.setTargetAtTime(0.16 + l * 0.26, ctx.currentTime, 0.1)
  }

  // ─── Music ────────────────────────────────────────────────────────────────

  music(on: boolean): void {
    this.wantMusic = on
    if (on) this.startMusic()
    else this.stopMusic()
  }

  /** Music level, 0..1, for the moments that need the room: 0 is silence. */
  duck(level: number, seconds = 0.4): void {
    this.duckLevel = level
    if (this.ctx && this.musicBus) this.musicBus.gain.setTargetAtTime(0.7 * level, this.ctx.currentTime, seconds / 3)
  }

  /** Everything off: the story was closed. */
  stop(): void {
    this.music(false)
    this.riser(0)
    this.engine(null)
    this.duck(1)
  }

  /** Switch the arrangement: a slide id, or `anthem` for the finale. The
   *  change lands on the next beat, under a cymbal, so it never cuts a note. */
  scene(id: string): void {
    const next = SCENES[id] ? id : 'volume'
    if (next === this.sceneId && !this.pendingScene) return
    this.pendingScene = next === this.sceneId ? null : next
  }

  private startMusic(): void {
    const ctx = this.ctx
    if (!ctx || this.musicTimer) return
    this.nextStepAt = ctx.currentTime + 0.08
    this.stepIndex = 0
    if (this.pendingScene) { this.sceneId = this.pendingScene; this.pendingScene = null }
    // Notes are queued a little ahead of the clock, so a busy main thread
    // (the slides animate a lot) cannot make the beat stumble.
    this.musicTimer = setInterval(() => {
      while (this.nextStepAt < ctx.currentTime + 0.25) {
        const delay = this.nextStepAt - ctx.currentTime
        if (this.pendingScene && this.stepIndex % 4 === 0) {
          this.sceneId = this.pendingScene
          this.pendingScene = null
          // A slide lasts about half the melody: one slide gets the phrase,
          // the next its answer. The finale always starts from the top.
          this.answer = SCENES[this.sceneId].prog === 'anthem' ? false : !this.answer
          this.stepIndex = this.answer ? 64 : 0
          this.crash(delay)
        }
        this.scheduleStep(this.stepIndex, delay)
        this.nextStepAt += STEP
        this.stepIndex = (this.stepIndex + 1) % 128
      }
    }, 60)
  }

  private stopMusic(): void {
    if (this.musicTimer) clearInterval(this.musicTimer)
    this.musicTimer = null
  }

  /** The hit that opens a scene: a cymbal over a low drum. */
  private crash(delay: number): void {
    const bus = this.musicBus
    if (!bus || delay < 0) return
    this.noise(bus, { dur: 1.1, gain: 0.11, filter: 'highpass', freq: 6000, delay })
    this.tone(bus, { freq: 82, to: 30, dur: 0.9, gain: 0.5, delay })
  }

  private scheduleStep(index: number, delay: number): void {
    const bus = this.musicBus
    const echo = this.echoBus
    if (!bus || !echo || delay < 0) return
    const scene = SCENES[this.sceneId]
    const bar = Math.floor(index / 16)
    const chord = PROGRESSIONS[scene.prog][bar % 4]
    const s = index % 16
    const base = semitones(ROOT, scene.key)
    const v = scene.level

    // Pad: three detuned saws per note, held for the whole bar.
    if (s === 0 && scene.pad > 0) {
      for (const tone of chord) {
        for (const detune of [0.993, 1, 1.007]) {
          this.tone(bus, { type: 'sawtooth', freq: semitones(base, tone) * detune, dur: STEP * 16.4, gain: 0.02 * scene.pad * v, attack: 0.3, cutoff: 1500, sustain: true, delay })
        }
      }
    }
    // Bass: a filtered saw over a sine, the engine of the track.
    const b = scene.bass[s]
    if (b === 'r' || b === 'R' || b === 's') {
      let length = 1
      while (s + length < 16 && scene.bass[s + length] === '.') length++
      const freq = semitones(base / 2, chord[0] > 6 ? chord[0] - 12 : chord[0]) * (b === 'R' ? 2 : 1)
      const held = b === 's'
      const dur = STEP * (held ? length : Math.min(length, 2) * 0.95)
      this.tone(bus, { type: 'sawtooth', freq, dur, gain: (held ? 0.14 : 0.24) * v, attack: 0.004, cutoff: held ? 500 : 950, sustain: held, delay })
      this.tone(bus, { freq, dur, gain: (held ? 0.2 : 0.3) * v, attack: 0.004, sustain: held, delay })
    }
    // Arpeggio
    const a = scene.arp?.steps[s]
    if (scene.arp && a && a !== '.') {
      const freq = semitones(base * 2 ** (scene.arp.octave - 1), chord[Number(a)])
      if (scene.arp.wave === 'bell') {
        this.tone(echo, { freq, dur: STEP * 5, gain: scene.arp.gain * v, attack: 0.003, delay })
        this.tone(echo, { freq: freq * 3, dur: STEP * 1.5, gain: scene.arp.gain * 0.12 * v, attack: 0.003, delay })
      } else {
        this.tone(echo, { type: 'sawtooth', freq, dur: STEP * 1.3, gain: scene.arp.gain * v, attack: 0.003, cutoff: 3200, delay })
      }
    }
    // Lead: two detuned saws with a light vibrato, through the echo.
    if (scene.hook) {
      for (const [step, tone, length] of HOOKS[scene.hook.notes]) {
        if (step !== index) continue
        const freq = semitones(base * 2 * 2 ** (scene.hook.octave ?? 0), tone)
        const g = scene.hook.gain * 1.5 * v
        const dur = STEP * length * 1.05
        for (const detune of [0.994, 1.006]) {
          this.tone(echo, { type: 'sawtooth', freq: freq * detune, dur, gain: g * 0.5, attack: 0.012, cutoff: 3400, sustain: true, vibrato: length >= 6 ? 0.15 : 0, delay })
        }
        this.tone(echo, { type: 'square', freq: freq / 2, dur, gain: g * 0.2, attack: 0.012, cutoff: 1500, sustain: true, delay })
      }
    }
    // Drums
    if (scene.kick?.[s] === 'x') {
      this.tone(bus, { freq: 150, to: 44, dur: 0.2, gain: 0.6 * v, delay })
      this.noise(bus, { dur: 0.012, gain: 0.08 * v, filter: 'highpass', freq: 3000, delay })
    }
    if (scene.snare?.[s] === 'x') {
      // Gated: a loud, wide burst that is cut off instead of fading out.
      this.noise(bus, { dur: 0.24, gain: 0.19 * v, filter: 'bandpass', freq: 1300, q: 0.5, sustain: true, delay })
      this.noise(bus, { dur: 0.1, gain: 0.14 * v, filter: 'highpass', freq: 4000, delay })
      this.tone(bus, { type: 'triangle', freq: 210, to: 150, dur: 0.12, gain: 0.3 * v, delay })
    }
    const h = scene.hat?.[s]
    if (h === 'x' || h === 'X') this.noise(bus, { dur: h === 'X' ? 0.05 : 0.028, gain: (h === 'X' ? 0.08 : 0.045) * v, filter: 'highpass', freq: 7500, delay })
    if (h === 'o') this.noise(bus, { dur: 0.2, gain: 0.06 * v, filter: 'highpass', freq: 6500, delay })
    // Tom fill: four drums falling in pitch, at the end of every fourth bar.
    if (scene.fill && bar % 4 === 3 && s >= 12) {
      const pitch = [230, 185, 145, 110][s - 12]
      this.tone(bus, { freq: pitch, to: pitch * 0.45, dur: 0.24, gain: 0.5 * v, delay })
      this.noise(bus, { dur: 0.05, gain: 0.06 * v, filter: 'bandpass', freq: pitch * 6, delay })
    }
  }
}

export const sound = new WrappedSound()
