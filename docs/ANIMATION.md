# Animation

How motion works in Claude Code Lens, and the rules a change to it must follow. The app is a dashboard people read for minutes at a time and navigate many times a day, so the default is crisp and quiet: motion explains a change or confirms an action, and otherwise stays out of the way.

The rules come from Emil Kowalski's animation guidance ([emilkowal.ski](https://emilkowal.ski/), [skills](https://github.com/emilkowalski/skills)), narrowed to what this codebase uses: CSS transitions and keyframes, Tailwind 4 utilities, `tw-animate-css` for Radix overlays, and a few `requestAnimationFrame` loops. There is no JavaScript animation library, and adding one needs a reason CSS cannot meet.

## Decide whether it animates

An animation needs a purpose: showing where something came from, indicating a state change, confirming an action, or softening a change that would otherwise jar. "It looks nice" is not a purpose on something seen all day.

| How often the user sees it | Decision |
| --- | --- |
| Hundreds of times a day: keyboard shortcuts, the ⌘K palette, `g` navigation | No animation |
| Tens of times a day: hover, row highlight, route changes, tooltips in a group | Colour or opacity only, or nothing |
| Occasionally: sheets, dialogs, toasts, popovers | Standard animation |
| Rarely: Wrapped, the logo easter egg, first-run moments | Delight is allowed |

Consequences that are already in the code and must stay:

- The ⌘K palette opens and closes instantly.
- A route change plays one entrance, the section stagger, and nothing at page level.
- Only the first tooltip in a group animates; the next ones appear instantly.
- Hover moves nothing. A card reacts to hover only when the whole card is a link, and then with border and shadow, not position. Which elements get a hover effect at all is in [Clickable elements](#clickable-elements).
- An entrance plays when an element mounts, never again when polled data changes its value. Do not key an animated element on its value.

## Clickable elements

Everything that reacts to a click shows a pointer cursor and a hover effect, and nothing else does. The two together are how the user tells what can be acted on, so a missing one hides a feature and a stray one promises an action that is not there.

- **Cursor.** The base layer of `app/globals.css` gives the pointer to enabled buttons, links, `summary`, `select`, `label[for]`, checkboxes, radios and the ARIA roles Radix and cmdk render (`button`, `tab`, `menuitem`, `option`, `switch`, `checkbox`, `radio`). Make a clickable one of those. When it cannot be one (a table row, an SVG mark, a chart with a click handler, a `label` wrapping its input), it carries `cursor-pointer` itself.
- **Hover.** Colour only, with `transition-colors`: a background (`hover:bg-accent` on a control, `hover:bg-muted/50` on a row), a text colour (`hover:text-foreground` on muted text), an underline on a link inside a sentence, or border and shadow on a card that is a link. The change must be visible on the surface the element sits on: `hover:bg-muted` on a `bg-muted` panel is no effect. A chart mark that cannot take a class shows the vertical cursor or the highlighted mark instead.
- **Not clickable.** No pointer, no hover effect. A table row that opens nothing does not highlight; a disabled control has neither (`disabled:pointer-events-none`, or no `hover:` class while disabled).
- **Focus.** Whatever hover shows, `focus-visible` shows too, so the keyboard gets the same signal.

### A clickable row with controls inside

When a row, card or list item is clickable and also contains controls, each pointer position must say which action a click there runs.

| Part | Runs | Hover |
| --- | --- | --- |
| The row itself | The row action | The whole row changes background, with the pointer everywhere on it |
| Text, icons, badges and chevrons inside it | The row action | None of their own. They may follow the row with `group-hover:`, never with a separate `hover:` |
| A control inside it with another action (button, link, checkbox, copy icon) | Its own action only | Its own effect, different from the row's: a stronger background (`hover:bg-accent` over the row's `hover:bg-muted/50`), a text colour or an underline |

- The inner control stops propagation, or sits outside the element that owns the row action, so its click never runs both.
- While the pointer is on the inner control the row keeps its hover: the control's effect is read on top of it, which is why it cannot be the same background.
- The row action is reachable from the keyboard: the row holds a real `Link` or `button` for it, not only an `onClick`. A `tr` keeps the `Link` in its main cell and adds an `onClick` that navigates when `opensRow` in `lib/row-click.ts` says so (not on an inner control, with a modifier key, or at the end of a text selection), as in `components/sessions/session-table.tsx`; the row shows the hover background while that `Link` has keyboard focus (`has-[a:focus-visible]:`); a cell or list item can stretch its `Link` over itself with `after:absolute after:inset-0`, as `StatStrip` in `components/tap/primitives.tsx` does.
- If only one cell is clickable, only that cell has the hover and the pointer, not the row.

## Easing

Tokens live in the `@theme` block of `app/globals.css`. Use the utility or the variable; do not type a `cubic-bezier` in a component.

| Token | Utility | Use for |
| --- | --- | --- |
| `--ease-out` | `ease-out` | Anything entering, leaving, or responding to the user. The default. |
| `--ease-in-out` | `ease-in-out` | Something already on screen that moves or morphs to a new place |
| `--ease-drawer` | `ease-drawer` | Sheets and drawers |
| `ease` (built in) | `ease` | Hover and colour changes |
| `linear` | `ease-linear` | Constant motion: spinners, skeleton sweeps, progress |

Never use `ease-in` on interface motion: it delays the first frames, which are the ones the user is watching.

## Duration

| Element | Duration |
| --- | --- |
| Press feedback | 100–160ms |
| Tooltips, small popovers | 125–200ms |
| Dropdowns, selects, tabs indicator, sidebar | 150–250ms |
| Sheets, dialogs | 200–350ms to open, shorter to close |
| Toasts | 200–400ms |
| Section stagger | 300ms per item, 40ms between items, last item starts by 200ms |

Interface motion stays under 300ms unless it is a sheet, dialog or toast. Exits are faster than entrances. A stagger is decoration: it must never delay interaction, and its total must stay well under half a second.

## What to animate

Animate `transform` (including `translate`, `scale`, `rotate`) and `opacity`. They are composited and do not re-lay out the page.

- Do not animate `width`, `height`, `margin`, `padding`, `top`, `left`, or grid tracks. The page beside the element is re-laid out on every frame, and every chart with a `ResponsiveContainer` re-renders with it. The sidebar is the reference: the `aside` keeps its width and slides with `translate`, and the main content changes margin once without a transition.
- A bar that fills is a full-width element moved with `translateX(-(100 - n)%)` inside an `overflow-hidden` track, as in `components/ui/progress.tsx`. Do not transition `width`.
- An indicator that changes size uses FLIP: set the final size at once, invert with a transform, then transition the transform only. See the tabs indicator in `components/ui/tabs.tsx`.
- Measured height is the accepted exception, for content that must collapse so its neighbours glide (a leaving toast, an accordion).
- Never write `transition-all` or `transition: all`. List the properties.
- `clip-path` is allowed for reveals. `box-shadow` repaints every frame; keep it to small elements and short durations.
- Keep animated `filter: blur()` at a few pixels and off large containers.

### Leave nothing behind

An element with a `transform` or `filter`, even `translateY(0)` or `blur(0)`, becomes the containing block for every `position: fixed` descendant. A keyframe animation with `animation-fill-mode: both` or `forwards` and a `to` frame leaves that transform in place forever, and fixed children such as the replay search button and chart hover cards are then positioned against the wrapper instead of the viewport.

Entrance keyframes therefore declare only a `from` frame and use `animation-fill-mode: backwards`, so the element ends in its natural style.

## Interruptibility

A CSS transition retargets from wherever it is; a keyframe animation restarts from the beginning. Anything the user can reverse or trigger repeatedly (the sidebar, toggles, tabs, toasts) uses transitions. Use `@starting-style` for an entrance that needs no JavaScript.

Keyframes are for one-shot entrances that nothing interrupts (the section stagger, Radix overlays through `tw-animate-css`) and for loops.

A stored preference that changes layout, such as the collapsed sidebar, is applied before first paint: the inline script in `app/layout.tsx` sets `data-sidebar` on `<html>`, and the `rail:` variant styles everything that differs when collapsed. Do not read such a preference after hydration and animate into place, and do not switch collapsed layout with a React conditional, which the server cannot render correctly.

## JavaScript-driven motion

- Predetermined motion belongs in CSS, which keeps running while the main thread is busy loading a route.
- A `requestAnimationFrame` loop writes to the DOM through a ref (`textContent`, `style.transform`). It does not call `setState` every frame. `components/ui/animated-number.tsx` is the reference.
- Do not drive a child's transform through a CSS variable set on a parent; every descendant recalculates style on each frame. Set the transform on the element that moves.
- Recharts animations are off (`isAnimationActive={false}`) on charts that redraw on hover, drag or polling.

## Physicality

- Nothing appears from `scale(0)`. Enter from `scale(0.95–0.98)` with `opacity: 0`.
- Popovers, selects and tooltips scale from their trigger: keep the `origin-(--radix-…-content-transform-origin)` class the primitives ship with. Dialogs are centred and keep a centre origin.
- Buttons give press feedback with `active:scale-[0.97]`. Text links do not.

## Accessibility

`prefers-reduced-motion: reduce` means fewer and gentler animations, not none: keep opacity and colour fades, remove movement and scale, stop decorative loops. Spinners keep spinning because they signal loading.

- CSS is handled centrally in the reduced-motion block at the end of the motion section of `app/globals.css`. A new animation class is added to that block in the same change.
- Tailwind transitions on movement carry `motion-reduce:transition-none`.
- JavaScript checks `window.matchMedia('(prefers-reduced-motion: reduce)')` at the moment it animates, not once at mount.
- Hover effects that move or scale sit behind `@media (hover: hover)` so a tap on a touch screen does not trigger them.

## Shared building blocks

Reuse these before writing new motion.

| Need | Use |
| --- | --- |
| Sections entering on a page | `t-stagger-group` on the container |
| A headline number entering | `AnimatedNumber` for numeric values, `t-num` for preformatted text |
| Loading placeholder | `Skeleton` (`t-skeleton`). Not `animate-pulse` on a `bg-muted` box. |
| Loading text | `ShimmerText` |
| Swapping two icons in place | `t-icon-swap` with `data-state` |
| Transient confirmation | `useToast` |
| Side panel | `Sheet` |
| Progress | `Progress`, or the `translateX` fill pattern above |
| Busy indicator | `Loader2` with `animate-spin` |
| Live indicator | `animate-ping` dot |

## Before opening a pull request

- [ ] Every clickable has a pointer cursor and a visible hover effect, nothing else has either, and a control inside a clickable row has its own.
- [ ] The animation has a purpose from the first section, and its frequency allows it.
- [ ] Easing comes from a token, and the duration fits the table.
- [ ] Only `transform` and `opacity` animate, or the exception is one this document names.
- [ ] No `transition-all`, no `ease-in`, no `scale(0)`.
- [ ] No transform or filter remains once an entrance ends.
- [ ] Reversible or repeated motion uses a transition, not keyframes.
- [ ] Reduced motion is handled, and movement is gone under it.
- [ ] Checked at 10% speed in the DevTools Animations panel, and on a chart-heavy page (Overview, a long session) with CPU throttling.
