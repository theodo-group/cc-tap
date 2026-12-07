'use client'

import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { ChevronLeft, ChevronRight, Pause, Play, Volume2, VolumeX, X } from 'lucide-react'
import type { WrappedData } from '@/lib/wrapped'
import { RANKS, compact, hourLabel, money, rankTitle, wrappedCopy, type RankId } from '@/lib/wrapped'
import { createStoryClock } from '@/lib/story-clock'
import { sound, type Sfx } from '@/components/wrapped/sound'
import { ARCHETYPE_ART, Art, RANK_COLORS, Radar, type ArtColors, type ArtName } from '@/components/wrapped/art'

// The year, one screen at a time. Each slide opens on a teaser line, then
// reveals its number, then lands a punchline; the player auto-advances like a
// story, cuts between slides with a different transition each time, and ends
// on the share card.

// ─── Styles ─────────────────────────────────────────────────────────────────

const tint = (p: number) => `color-mix(in srgb, var(--wr-fg) ${p}%, transparent)`

// A solid block of extrusion under the big figures: many small steps, so the
// edge stays smooth even when the figure is a third of the screen tall.
const EXTRUDE = Array.from({ length: 28 }, (_, i) => `${((i + 1) * 0.003).toFixed(3)}em ${((i + 1) * 0.003).toFixed(3)}em 0 var(--wr-shadow)`).join(', ')

const CSS = `
.wr-root { position: fixed; inset: 0; z-index: 100; display: flex; flex-direction: column; background: #0f0b09; color: #fff7e6; }
.wr-stage { position: relative; flex: 1; min-height: 0; overflow: hidden; border-radius: 28px; background: #0f0b09; }
.wr-layer { position: absolute; inset: 0; overflow: hidden; background: var(--wr-bg); color: var(--wr-fg); }

/* Slide transitions: the incoming slide is drawn over the outgoing one. */
.wr-t-wipe  { animation: wr-t-wipe  .8s cubic-bezier(.7,0,.2,1) both; }
.wr-t-split { animation: wr-t-split .8s cubic-bezier(.7,0,.2,1) both; }
.wr-t-circle{ animation: wr-t-circle .9s cubic-bezier(.6,0,.2,1) both; }
.wr-t-iris  { animation: wr-t-iris  .9s cubic-bezier(.6,0,.2,1) both; }
.wr-t-diag  { animation: wr-t-diag  .85s cubic-bezier(.7,0,.2,1) both; }
.wr-t-rise  { animation: wr-t-rise  .75s cubic-bezier(.2,.9,.2,1) both; }
.wr-t-drop  { animation: wr-t-drop  .85s cubic-bezier(.3,1.35,.5,1) both; }
.wr-t-zoom  { animation: wr-t-zoom  .8s cubic-bezier(.2,.9,.2,1) both; }
@keyframes wr-t-wipe   { from { clip-path: inset(0 100% 0 0); } to { clip-path: inset(0 0 0 0); } }
@keyframes wr-t-split  { from { clip-path: inset(0 50% 0 50%); } to { clip-path: inset(0 0 0 0); } }
@keyframes wr-t-circle { from { clip-path: circle(0% at 78% 50%); } to { clip-path: circle(150% at 78% 50%); } }
@keyframes wr-t-iris   { from { clip-path: circle(0% at 0% 100%); } to { clip-path: circle(150% at 0% 100%); } }
@keyframes wr-t-diag   { from { clip-path: polygon(0 0, 0 0, -45% 100%, -45% 100%); } to { clip-path: polygon(0 0, 145% 0, 100% 100%, -45% 100%); } }
@keyframes wr-t-rise   { from { transform: translateY(100%); } to { transform: translateY(0); } }
@keyframes wr-t-drop   { from { transform: translateY(-100%); } to { transform: translateY(0); } }
@keyframes wr-t-zoom   { from { transform: scale(.35) rotate(-7deg); opacity: 0; border-radius: 80px; } to { transform: scale(1) rotate(0); opacity: 1; border-radius: 0; } }

/* Backdrops: one quiet pattern per slide, drawn in the slide's own text color. */
.wr-pattern { position: absolute; inset: 0; pointer-events: none; }
.wr-p-rings { background: repeating-radial-gradient(circle at var(--wr-cx) 50%, transparent 0 6vmin, ${tint(9)} 6vmin 6.5vmin); }
.wr-p-grid { background-image: linear-gradient(${tint(9)} 2px, transparent 2px), linear-gradient(90deg, ${tint(9)} 2px, transparent 2px); background-size: 8vmin 8vmin; animation: wr-scroll 9s linear infinite; }
.wr-p-dots { background-image: radial-gradient(${tint(22)} 17%, transparent 19%); background-size: 4.5vmin 4.5vmin; mask-image: linear-gradient(var(--wr-fade), transparent 25%, #000); }
.wr-p-stripes { background: repeating-linear-gradient(-35deg, transparent 0 7vmin, ${tint(7)} 7vmin 14vmin); background-size: 200% 200%; animation: wr-slide 30s linear infinite; }
.wr-p-burst { inset: auto; left: var(--wr-cx); top: 50%; width: 260vmax; height: 260vmax; margin: -130vmax 0 0 -130vmax; background: repeating-conic-gradient(${tint(8)} 0 9deg, transparent 9deg 18deg); animation: wr-spin 90s linear infinite; }
@keyframes wr-scroll { to { background-position: 8vmin 8vmin; } }
@keyframes wr-slide { to { background-position: 100% 0; } }
@keyframes wr-spin { to { transform: rotate(360deg); } }
.wr-disc { position: absolute; top: 50%; left: var(--wr-cx); width: 52vmin; height: 52vmin; margin: -26vmin 0 0 -26vmin; border-radius: 9999px; background: var(--wr-shadow); opacity: .32; pointer-events: none; }

.wr-in { opacity: 0; animation: wr-rise .7s cubic-bezier(.2,.9,.25,1.15) both; animation-delay: var(--d, 0ms); }
@keyframes wr-rise { from { opacity: 0; transform: translateY(28px); } to { opacity: 1; transform: translateY(0); } }
.wr-slam { opacity: 0; animation: wr-slam .75s cubic-bezier(.2,1.3,.3,1) both; animation-delay: var(--d, 0ms); transform-origin: left center; }
@keyframes wr-slam { 0% { opacity: 0; transform: scale(.5) rotate(-9deg); filter: blur(10px); } 60% { opacity: 1; filter: blur(0); } 100% { opacity: 1; transform: scale(1) rotate(-2deg); } }
.wr-pop { opacity: 0; animation: wr-pop .7s cubic-bezier(.2,1.6,.3,1) both; animation-delay: var(--d, 0ms); }
@keyframes wr-pop { from { opacity: 0; transform: scale(.2) rotate(-18deg); } to { opacity: 1; transform: scale(1) rotate(0); } }
.wr-teaser { position: absolute; inset: 0; display: flex; align-items: center; justify-content: center; padding: 8%; text-align: center; opacity: 0; animation: wr-teaser 1.9s ease both; animation-delay: .35s; pointer-events: none; }
@keyframes wr-teaser { 0% { opacity: 0; transform: translateY(24px) scale(.96); } 18% { opacity: 1; transform: translateY(0) scale(1); } 78% { opacity: 1; transform: translateY(0) scale(1); } 100% { opacity: 0; transform: translateY(-30px) scale(1.04); } }
.wr-grow { transform: scaleX(0); transform-origin: left center; animation: wr-grow .9s cubic-bezier(.2,.9,.25,1) both; animation-delay: var(--d, 0ms); }
@keyframes wr-grow { to { transform: scaleX(1); } }
.wr-growy { transform: scaleY(0); transform-origin: center bottom; animation: wr-growy .8s cubic-bezier(.2,.9,.25,1.1) both; animation-delay: var(--d, 0ms); }
@keyframes wr-growy { to { transform: scaleY(1); } }

.wr-body { position: relative; display: flex; height: 100%; flex-direction: column; justify-content: center; gap: 2.4vmin; padding: 11% 7% 4%; }
.wr-big { font-weight: 900; line-height: .9; letter-spacing: -.045em; font-size: clamp(4.5rem, 22vmin, 16rem); text-shadow: ${EXTRUDE}; font-variant-numeric: tabular-nums; }
.wr-big-text { font-weight: 900; line-height: .98; letter-spacing: -.04em; font-size: clamp(3rem, 11vmin, 8rem); text-shadow: ${EXTRUDE}; overflow-wrap: anywhere; }
.wr-label { font-weight: 800; line-height: 1.05; letter-spacing: -.02em; font-size: clamp(1.5rem, 4.6vmin, 3.2rem); }
.wr-detail { font-weight: 500; opacity: .85; font-size: clamp(1rem, 2.4vmin, 1.5rem); }
.wr-punch { font-weight: 800; line-height: 1.78; letter-spacing: -.02em; font-size: clamp(1.15rem, 3.1vmin, 2.1rem); max-width: 26em; transform: rotate(-1deg); transform-origin: left center; margin-top: .4em; }
.wr-punch > span { background: var(--wr-accent); color: var(--wr-bg); padding: .1em .42em; border-radius: .22em; -webkit-box-decoration-break: clone; box-decoration-break: clone; }
.wr-kicker { font-family: var(--font-geist-mono), ui-monospace, monospace; font-weight: 700; text-transform: uppercase; letter-spacing: .14em; font-size: clamp(.8rem, 1.9vmin, 1.1rem); }
.wr-kicker::before { content: '❯ '; color: var(--wr-accent); }
.wr-kicker::after { content: ''; display: inline-block; width: .6em; height: 1.05em; margin-left: .35em; vertical-align: -.18em; background: var(--wr-accent); animation: wr-blink 1s steps(2) infinite; }
@keyframes wr-blink { 50% { opacity: 0; } }
.wr-brand { position: absolute; left: 7%; top: 5.5%; font-family: var(--font-press-start), ui-monospace, monospace; font-size: clamp(.55rem, 1.5vmin, .8rem); letter-spacing: .1em; opacity: .85; }
.wr-count { position: absolute; right: 6%; top: 5.2%; font-family: var(--font-geist-mono), ui-monospace, monospace; font-weight: 700; font-size: clamp(.7rem, 1.7vmin, .95rem); letter-spacing: .14em; opacity: .85; }
.wr-count b { color: var(--wr-accent); }
.wr-teaser-text { font-weight: 900; line-height: 1; letter-spacing: -.035em; font-size: clamp(2.2rem, 8vmin, 5.5rem); }

.wr-art { --ty: -50%; position: absolute; top: 50%; left: var(--wr-cx); width: 42vmin; height: 42vmin; margin-left: -21vmin; opacity: 0; pointer-events: none; animation: wr-art-in .8s cubic-bezier(.2,1.5,.3,1) both, wr-art-bob 5s ease-in-out infinite alternate; animation-delay: var(--d, 0ms), calc(var(--d, 0ms) + .8s); }
.wr-art > svg { width: 100%; height: 100%; overflow: visible; filter: drop-shadow(.9vmin .9vmin 0 var(--wr-shadow)); }
@keyframes wr-art-in { from { opacity: 0; transform: translateY(var(--ty)) scale(.2) rotate(-25deg); } to { opacity: 1; transform: translateY(var(--ty)) scale(1) rotate(5deg); } }
@keyframes wr-art-bob { from { transform: translateY(var(--ty)) rotate(5deg); } to { transform: translateY(calc(var(--ty) - 6%)) rotate(-4deg); } }
.wr-radar-shape { transform-box: view-box; transform-origin: center; animation: wr-radar 1.1s cubic-bezier(.2,1.2,.3,1) both; animation-delay: var(--d, 0ms); }
@keyframes wr-radar { from { opacity: 0; transform: scale(0); } to { opacity: 1; transform: scale(1); } }

.wr-rank-center { position: absolute; inset: 0; display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 2vmin; padding: 12% 6%; text-align: center; }
.wr-rank-center .wr-punch { transform-origin: center; }
.wr-rank-dim { position: absolute; inset: 0; background: #000; pointer-events: none; animation: wr-rank-dim .5s ease both; }
@keyframes wr-rank-dim { from { opacity: 0; } to { opacity: .72; } }
.wr-rank-dim-out { animation: wr-rank-dim-out 1.2s ease both; }
@keyframes wr-rank-dim-out { from { opacity: .72; } to { opacity: .3; } }
.wr-rank-bar { position: absolute; left: 0; right: 0; height: 12%; background: #000; pointer-events: none; }
.wr-rank-bar-top { top: 0; animation: wr-rank-bar-top .6s cubic-bezier(.7,0,.2,1) both; }
.wr-rank-bar-bottom { bottom: 0; animation: wr-rank-bar-bottom .6s cubic-bezier(.7,0,.2,1) both; }
@keyframes wr-rank-bar-top { from { transform: translateY(-100%); } to { transform: translateY(0); } }
@keyframes wr-rank-bar-bottom { from { transform: translateY(100%); } to { transform: translateY(0); } }
.wr-rank-bar-top.wr-rank-bar-out { animation: wr-rank-bar-top-out .9s cubic-bezier(.7,0,.2,1) 2.6s both; }
.wr-rank-bar-bottom.wr-rank-bar-out { animation: wr-rank-bar-bottom-out .9s cubic-bezier(.7,0,.2,1) 2.6s both; }
@keyframes wr-rank-bar-top-out { from { transform: translateY(0); } to { transform: translateY(-100%); } }
@keyframes wr-rank-bar-bottom-out { from { transform: translateY(0); } to { transform: translateY(100%); } }

.wr-rank-cut { animation: wr-rank-cut .62s linear both; }
@keyframes wr-rank-cut { 0% { transform: scale(1.7); opacity: 0; filter: blur(12px); } 14% { transform: scale(1); opacity: 1; filter: blur(0); } 88% { transform: scale(1.06); opacity: 1; } 100% { transform: scale(1.1); opacity: 0; } }
.wr-rank-cut-value { font-weight: 900; line-height: .9; letter-spacing: -.045em; font-size: clamp(5rem, 30vmin, 21rem); font-variant-numeric: tabular-nums; }
.wr-rank-cut-label { font-family: var(--font-geist-mono), ui-monospace, monospace; font-weight: 700; text-transform: uppercase; letter-spacing: .4em; font-size: clamp(.9rem, 2.6vmin, 1.6rem); color: var(--wr-accent); margin-top: 1.5vmin; }

.wr-rank-whisper { font-family: var(--font-geist-mono), ui-monospace, monospace; font-weight: 600; text-transform: uppercase; letter-spacing: .5em; font-size: clamp(.9rem, 2.4vmin, 1.5rem); animation: wr-rank-whisper 1.9s ease both; }
@keyframes wr-rank-whisper { 0% { opacity: 0; letter-spacing: .2em; } 30% { opacity: 1; } 80% { opacity: 1; } 100% { opacity: 0; letter-spacing: .7em; } }
.wr-rank-beat { position: absolute; left: 50%; top: 50%; width: 120vmin; height: 120vmin; margin: -60vmin 0 0 -60vmin; border-radius: 9999px; background: radial-gradient(circle, color-mix(in srgb, var(--wr-accent) 45%, transparent) 0, transparent 62%); opacity: 0; animation: wr-rank-beat .85s ease-out 2 .2s; }
@keyframes wr-rank-beat { 0% { transform: scale(.25); opacity: 0; } 18% { transform: scale(.5); opacity: .9; } 34% { transform: scale(.42); opacity: .5; } 50% { transform: scale(.62); opacity: .8; } 100% { transform: scale(1); opacity: 0; } }

.wr-rank-cam { position: absolute; inset: 0; }
.wr-rank-cam-hit { animation: wr-rank-shake .6s linear, wr-rank-push 7s ease-out .6s forwards; }
@keyframes wr-rank-shake { 0%, 100% { transform: translate(0, 0) scale(1); } 12% { transform: translate(-1.8vmin, 1.2vmin) scale(1.04); } 28% { transform: translate(1.5vmin, -1.3vmin) scale(1.03); } 44% { transform: translate(-1.1vmin, -.7vmin) scale(1.02); } 62% { transform: translate(.8vmin, .7vmin) scale(1.01); } 82% { transform: translate(-.4vmin, .3vmin); } }
@keyframes wr-rank-push { from { transform: translateX(0) scale(1); } 45% { transform: translateX(0) scale(1.03); } 62%, 100% { transform: translateX(var(--wr-rank-shift, 0)) scale(1); } }
.wr-rank-glyph { position: relative; width: clamp(8rem, 38vmin, 27rem); height: clamp(8rem, 38vmin, 27rem); display: flex; align-items: center; justify-content: center; }
.wr-rank-letter { position: relative; font-weight: 900; line-height: 1; white-space: nowrap; letter-spacing: -.05em; font-size: calc(clamp(8rem, 38vmin, 27rem) * var(--k, 1)); color: var(--wr-accent); text-shadow: ${EXTRUDE}, 0 0 .45em color-mix(in srgb, var(--wr-accent) 75%, transparent); animation: wr-rank-land .7s cubic-bezier(.15,1.5,.3,1) both; }
@keyframes wr-rank-land { 0% { transform: scale(2.6); opacity: 0; filter: blur(24px) brightness(3); } 40% { opacity: 1; filter: blur(0) brightness(2); } 100% { transform: scale(1) rotate(-3deg); opacity: 1; filter: brightness(1); } }
.wr-rank-step { font-weight: 900; line-height: 1; white-space: nowrap; letter-spacing: -.05em; font-size: calc(clamp(8rem, 38vmin, 27rem) * var(--k, 1)); color: var(--wr-accent); text-shadow: ${EXTRUDE}; animation: wr-rank-step .36s cubic-bezier(.2,1.7,.3,1) both; }
@keyframes wr-rank-step { from { transform: translateY(45%) scale(.55); opacity: 0; filter: blur(6px); } to { transform: none; opacity: 1; filter: none; } }
.wr-rank-step-title { position: absolute; bottom: 100%; left: 50%; transform: translateX(-50%); margin-bottom: 1vmin; white-space: nowrap; font-family: var(--font-geist-mono), ui-monospace, monospace; font-weight: 700; text-transform: uppercase; letter-spacing: .4em; font-size: clamp(.8rem, 2.2vmin, 1.4rem); opacity: .7; animation: wr-rank-step-title .3s ease both; }
@keyframes wr-rank-step-title { from { opacity: 0; } to { opacity: .7; } }
.wr-rank-stall { animation: wr-rank-stall 1.9s cubic-bezier(.5,0,.9,.4) both; }
@keyframes wr-rank-stall { 0% { transform: translate(0, 0) scale(1); filter: brightness(1); } 15% { transform: translate(-.2vmin, .1vmin) scale(1.01); } 30% { transform: translate(.3vmin, -.2vmin) scale(1.03); } 45% { transform: translate(-.5vmin, .3vmin) scale(1.05); } 58% { transform: translate(.6vmin, .4vmin) scale(1.08); } 70% { transform: translate(-.8vmin, -.5vmin) scale(1.11); } 80% { transform: translate(1vmin, .5vmin) scale(1.14); } 88% { transform: translate(-1.2vmin, .6vmin) scale(1.17); filter: brightness(1.5); } 94% { transform: translate(1.3vmin, -.7vmin) scale(1.2); } 100% { transform: translate(0, 0) scale(1.26); filter: brightness(2.4); } }
.wr-rank-sky { position: absolute; inset: 0; overflow: hidden; pointer-events: none; animation: wr-rank-rays-in .7s ease both; }
.wr-rank-sky-grad { position: absolute; left: 0; right: 0; top: 0; height: 600%; background: linear-gradient(to bottom, #04030a 0%, #070616 40%, #0c1238 58%, #17286e 72%, #2f55b0 84%, #6f8fd8 92%, #f6a97f 97.5%, #fde3a0 100%); transform: translateY(calc((var(--alt, 0) - 1) * 83.333%)); transition: transform 1s cubic-bezier(.3,.7,.2,1); }
.wr-rank-sky-grad::before { content: ''; position: absolute; inset: 0 0 42% 0; opacity: .85; background-image: radial-gradient(circle at 24px 30px, #fff 0 1.3px, transparent 1.8px), radial-gradient(circle at 150px 84px, #fff 0 1px, transparent 1.5px), radial-gradient(circle at 88px 150px, #fff 0 1.8px, transparent 2.3px), radial-gradient(circle at 210px 190px, #fff 0 1px, transparent 1.5px), radial-gradient(circle at 40px 214px, #fff 0 .9px, transparent 1.4px); background-size: 263px 251px, 311px 277px, 197px 331px, 373px 211px, 229px 293px; mask-image: linear-gradient(to bottom, #000 80%, transparent); }
.wr-rank-streaks { position: absolute; inset: 0; overflow: hidden; pointer-events: none; opacity: var(--v, .4); transition: opacity .6s ease; }
.wr-rank-streaks span { position: absolute; top: 0; left: var(--x); width: .3vmin; height: var(--h); border-radius: 9999px; background: linear-gradient(to bottom, transparent, #fff); opacity: var(--o); animation: wr-rank-streak calc(var(--t) / var(--s, 1)) linear infinite; animation-delay: var(--dl); }
@keyframes wr-rank-streak { from { transform: translateY(-45vh); } to { transform: translateY(110vh); } }
.wr-rank-streaks-off { opacity: .22; }
.wr-rank-streaks-off span { animation-play-state: paused; }
.wr-rank-rocket { position: relative; animation: wr-rank-bob .5s ease-in-out infinite alternate; }
@keyframes wr-rank-bob { from { translate: 0 .5vmin; } to { translate: 0 -.5vmin; } }
.wr-rank-plume { position: absolute; left: 33%; top: 76%; width: 34%; height: 44vmin; border-radius: 50% 50% 50% 50% / 10% 10% 90% 90%; background: linear-gradient(to bottom, #fff 0, #fde68a 10%, var(--wr-accent) 38%, transparent 100%); filter: blur(1.1vmin); transform-origin: top center; opacity: .92; animation: wr-rank-plume .11s ease-in-out infinite alternate; }
@keyframes wr-rank-plume { from { transform: scale(.88, .84); } to { transform: scale(1.06, 1.1); } }
.wr-rank-plume-out { animation: wr-rank-plume-out 1.3s ease-out both; }
@keyframes wr-rank-plume-out { 0% { transform: scale(1, 1); opacity: .92; } 25% { transform: scale(.7, .45); opacity: .4; } 40% { transform: scale(.9, .7); opacity: .8; } 65% { transform: scale(.5, .25); opacity: .3; } 100% { transform: scale(.2, .05); opacity: 0; } }
.wr-rank-tick { position: absolute; left: 50%; top: 50%; width: 40vmin; height: 40vmin; margin: -20vmin 0 0 -20vmin; border-radius: 9999px; border: .6vmin solid var(--wr-accent); opacity: 0; pointer-events: none; animation: wr-rank-tick .55s ease-out both; }
@keyframes wr-rank-tick { from { transform: scale(.5); opacity: .8; } to { transform: scale(1.7); opacity: 0; } }
.wr-rank-gate-glow { position: absolute; left: 50%; top: 50%; width: 110vmin; height: 110vmin; margin: -55vmin 0 0 -55vmin; border-radius: 9999px; pointer-events: none; background: radial-gradient(circle, color-mix(in srgb, var(--wr-fg) 40%, transparent) 0, transparent 60%); opacity: calc(.12 + var(--c, 0) * .75); transform: scale(calc(.45 + var(--c, 0) * .6)); }
.wr-rank-hold { position: relative; flex: none; width: clamp(9rem, 30vmin, 17rem); aspect-ratio: 1; border: 0; border-radius: 9999px; display: grid; place-items: center; cursor: pointer; color: var(--wr-fg); background: color-mix(in srgb, var(--wr-fg) calc(8% + var(--c, 0) * 16%), transparent); touch-action: none; user-select: none; -webkit-user-select: none; -webkit-touch-callout: none; outline: none; }
.wr-rank-hold::before { content: ''; position: absolute; inset: 0; border-radius: 9999px; border: 2px solid var(--wr-fg); animation: wr-rank-invite 1.8s ease-out infinite; }
.wr-rank-holding::before { animation: none; opacity: 0; }
@keyframes wr-rank-invite { from { transform: scale(1); opacity: .6; } to { transform: scale(1.45); opacity: 0; } }
.wr-rank-hold svg { position: absolute; inset: 0; width: 100%; height: 100%; transform: rotate(-90deg) scale(calc(1 + var(--c, 0) * .1)); }
.wr-rank-hold-track { fill: none; stroke: color-mix(in srgb, var(--wr-fg) 22%, transparent); stroke-width: 4; }
.wr-rank-hold-fill { fill: none; stroke: var(--wr-fg); stroke-width: 5; stroke-linecap: round; stroke-dasharray: 100; filter: drop-shadow(0 0 4px var(--wr-fg)); }
.wr-rank-hold-mark { font-weight: 900; line-height: 1; font-size: clamp(4rem, 15vmin, 9rem); transform: scale(calc(1 + var(--c, 0) * .35)); }
.wr-rank-holding .wr-rank-hold-mark { animation: wr-rank-rumble .09s linear infinite; }
@keyframes wr-rank-rumble { 0% { translate: -.4vmin .25vmin; } 50% { translate: .4vmin -.3vmin; } 100% { translate: -.2vmin -.35vmin; } }
.wr-rank-hold-hint { font-family: var(--font-geist-mono), ui-monospace, monospace; font-weight: 700; text-transform: uppercase; letter-spacing: .35em; font-size: clamp(.8rem, 2.2vmin, 1.3rem); }
.wr-rank-title { font-weight: 900; text-transform: uppercase; letter-spacing: .24em; font-size: clamp(1.4rem, 5vmin, 3.4rem); }
.wr-rank-flash { position: absolute; inset: 0; background: #fff; pointer-events: none; animation: wr-rank-flash 1s ease-out both; }
@keyframes wr-rank-flash { 0% { opacity: .95; } 100% { opacity: 0; } }
.wr-rank-flare { position: absolute; left: -20%; right: -20%; top: 50%; height: 1.2vmin; margin-top: -.6vmin; border-radius: 9999px; pointer-events: none; background: linear-gradient(90deg, transparent, var(--wr-accent) 30%, #fff 50%, var(--wr-accent) 70%, transparent); box-shadow: 0 0 6vmin 1.5vmin color-mix(in srgb, var(--wr-accent) 60%, transparent); animation: wr-rank-flare 1.6s cubic-bezier(.1,.8,.2,1) both; }
@keyframes wr-rank-flare { 0% { transform: scaleX(0) scaleY(3); opacity: 1; } 30% { transform: scaleX(1) scaleY(1.4); opacity: 1; } 100% { transform: scaleX(1.1) scaleY(.2); opacity: 0; } }
.wr-rank-ring { position: absolute; left: 50%; top: 50%; width: 40vmin; height: 40vmin; margin: -20vmin 0 0 -20vmin; border-radius: 9999px; border: 1vmin solid var(--wr-accent); opacity: 0; pointer-events: none; animation: wr-rank-ring 1.4s cubic-bezier(.1,.7,.3,1) both; animation-delay: var(--d, 0ms); }
@keyframes wr-rank-ring { from { transform: scale(.2); opacity: 1; } to { transform: scale(7); opacity: 0; } }
.wr-rank-rays { position: absolute; left: 50%; top: 50%; width: 260vmax; height: 260vmax; margin: -130vmax 0 0 -130vmax; pointer-events: none; background: repeating-conic-gradient(color-mix(in srgb, var(--wr-accent) 30%, transparent) 0 6deg, transparent 6deg 19deg); mask-image: radial-gradient(circle, #000 0, transparent 32%); animation: wr-spin 40s linear infinite, wr-rank-rays-in 1.4s ease-out both; }
@keyframes wr-rank-rays-in { from { opacity: 0; } to { opacity: 1; } }
.wr-rank-sparks { position: absolute; left: 50%; top: 50%; pointer-events: none; }
.wr-rank-sparks span { position: absolute; left: 0; top: 0; width: 5vmin; height: .7vmin; margin-top: -.35vmin; border-radius: 9999px; background: linear-gradient(90deg, transparent, var(--wr-accent), #fff); transform-origin: left center; opacity: 0; animation: wr-rank-spark 1.1s cubic-bezier(.1,.8,.2,1) both; animation-delay: var(--d, 0ms); }
@keyframes wr-rank-spark { 0% { transform: rotate(var(--a)) translateX(8vmin) scaleX(.4); opacity: 1; } 70% { opacity: 1; } 100% { transform: rotate(var(--a)) translateX(var(--far)) scaleX(1.6); opacity: 0; } }

.wr-day { width: clamp(.6rem, 1.9vmin, 1.2rem); height: clamp(.6rem, 1.9vmin, 1.2rem); border-radius: 28%; background: var(--wr-accent); opacity: 0; animation: wr-day .4s cubic-bezier(.2,1.8,.3,1) both; animation-delay: var(--d, 0ms); }
@keyframes wr-day { from { opacity: 0; transform: scale(0) rotate(-40deg); } to { opacity: 1; transform: scale(1) rotate(0); } }
.wr-flicker > svg { transform-origin: 50% 88%; animation: wr-flicker .42s ease-in-out infinite alternate; }
@keyframes wr-flicker { 0% { transform: scale(1, 1) skewX(0); } 50% { transform: scale(.97, 1.05) skewX(-2deg); } 100% { transform: scale(1.03, .96) skewX(2deg); } }
.wr-embers { position: absolute; left: var(--wr-cx); top: 46%; pointer-events: none; }
.wr-embers span { position: absolute; left: var(--x); top: 0; width: 1.3vmin; height: 1.3vmin; border-radius: 9999px; background: var(--wr-shadow); opacity: 0; animation: wr-ember 2.6s ease-out infinite; animation-delay: var(--d, 0ms); }
@keyframes wr-ember { 0% { transform: translateY(0) scale(var(--s)); opacity: 0; } 12% { opacity: 1; } 100% { transform: translate(calc(var(--x) * .6), -34vmin) scale(.2); opacity: 0; } }

.wr-confetti { position: absolute; top: -4%; width: 1.4vmin; height: 2.6vmin; border-radius: 3px; opacity: 0; pointer-events: none; animation: wr-fall 2.8s cubic-bezier(.2,.6,.4,1) both; animation-delay: var(--d, 0ms); }
@keyframes wr-fall { 0% { opacity: 1; transform: translate3d(0,0,0) rotate(0); } 100% { opacity: 0; transform: translate3d(var(--x, 0), 105vh, 0) rotate(var(--r, 540deg)); } }

@media (min-width: 900px) {
  .wr-layer[data-side="right"] .wr-body { padding-right: 45%; }
  .wr-art-wide { width: 58vmin; margin-left: -29vmin; }
  .wr-layer[data-id="rank"] { --wr-rank-shift: -21%; }
  .wr-layer[data-side="left"] .wr-body { padding-left: 47%; padding-right: 5%; }
}
@media (max-width: 899px) {
  .wr-art { --ty: 0%; top: 11%; left: auto; right: 6%; width: 27vmin; height: 27vmin; margin-left: 0; }
  .wr-disc, .wr-embers { display: none; }
  .wr-art-wide { top: 8%; right: 2%; width: 50vmin; height: 34vmin; }
}
.wr-art-wide > svg { filter: none; }

.wr-btn { display: inline-flex; align-items: center; justify-content: center; gap: .5em; padding: .7em 1.1em; border-radius: 14px; font-weight: 700; font-size: .9rem; background: #fff7e6; color: #1c1917; border: 2px solid #1c1917; box-shadow: 4px 4px 0 var(--wr-btn-shadow, #f97316); transition: transform .12s ease, box-shadow .12s ease; cursor: pointer; }
.wr-btn:hover { transform: translate(-1px, -1px); box-shadow: 6px 6px 0 var(--wr-btn-shadow, #f97316); }
.wr-btn:active { transform: translate(3px, 3px); box-shadow: 1px 1px 0 var(--wr-btn-shadow, #f97316); }
.wr-btn:disabled { opacity: .5; cursor: default; }
.wr-btn-primary { background: var(--wr-btn-primary, #fbbf24); }
.wr-btn-ghost { background: transparent; color: #fff7e6; border-color: rgba(255,247,230,.35); box-shadow: none; }
.wr-btn-ghost:hover { box-shadow: none; background: rgba(255,247,230,.08); }
.wr-btn-ghost:active { box-shadow: none; }
.wr-ctl { display: inline-flex; align-items: center; justify-content: center; width: 44px; height: 44px; border-radius: 9999px; background: rgba(255,247,230,.1); color: #fff7e6; transition: background-color .15s ease; }
.wr-ctl:hover { background: rgba(255,247,230,.22); }
.wr-ctl:disabled { opacity: .3; }

.wr-paused .wr-stage *, .wr-paused .wr-stage { animation-play-state: paused !important; }

@media (prefers-reduced-motion: reduce) {
  .wr-layer, .wr-pattern { animation: none; }
  .wr-in, .wr-slam, .wr-pop { animation: none; opacity: 1; }
  .wr-grow, .wr-growy, .wr-radar-shape { animation: none; transform: none; }
  .wr-teaser, .wr-confetti { display: none; }
  .wr-art { animation: none; opacity: 1; transform: translateY(var(--ty)) rotate(5deg); }
  .wr-rank-flash, .wr-rank-ring, .wr-rank-flare, .wr-rank-sparks, .wr-rank-bar, .wr-rank-dim, .wr-embers { display: none; }
  .wr-rank-letter, .wr-rank-cam-hit, .wr-rank-rays, .wr-flicker > svg { animation: none; }
  .wr-day { animation: none; opacity: 1; }
  .wr-kicker::after { animation: none; }
}
`

export function WrappedStyles() {
  return <style>{CSS}</style>
}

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

/** The common slide: teaser, kicker, one big figure, label, detail, punchline. */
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

/** Ranked horizontal bars, used for tools and models. */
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

/** The streak, one day at a time: a cell lights up for each day while the
 *  count climbs, and embers rise off the flame beside it. */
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

/** Lets a slide stop the story clock while it waits for the viewer. */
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

  // The story clock waits for as long as the gate is closed.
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
  /** The vector illustration that lands beside the figure */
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
      // The clock stands still while the gate is closed, so its wait is not counted.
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
  // Read by the slide clock every frame, so pausing never restarts the slide.
  const pausedRef = useRef(false)
  useEffect(() => { pausedRef.current = paused }, [paused])
  // Pausing stops everything the slides have scheduled, and the sound with it.
  useEffect(() => {
    storyClock.setPaused(paused)
    sound.setPaused(paused)
  }, [paused])
  useEffect(() => () => { storyClock.setPaused(false); sound.setPaused(false) }, [])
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

  // Every slide arrives on a whoosh, and its big figure lands on a thud.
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

  // One clock per slide: fills the active progress segment, then advances.
  useEffect(() => {
    const duration = slide.duration
    if (duration === null) return
    let raf = 0
    let elapsed = 0
    let prev = performance.now()
    const tick = (now: number) => {
      if (!pausedRef.current && !heldRef.current) elapsed += now - prev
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
      <WrappedStyles />

      {/* Progress segments */}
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

      {/* Stage */}
      <div className="flex min-h-0 flex-1 p-3 sm:p-5">
        <div className="wr-stage" onClick={onStageClick}>
          <HoldContext.Provider value={hold}>
            {layers.map(i => (
              <Layer key={slides[i].id} slide={slides[i]} position={i + 1} total={slides.length} year={data.year} />
            ))}
          </HoldContext.Provider>
        </div>
      </div>

      {/* Controls */}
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
