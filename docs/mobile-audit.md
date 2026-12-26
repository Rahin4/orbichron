# Mobile friendliness audit — Orbichron frontend (2026-12-26)

Scope: `frontend/` (React + Vite, custom canvas map, hand-rolled SVG charts).
Method: static audit of `index.html`, `src/styles.css` (4,031 lines), all chart/map
components and page-level height choices. No device-lab run — verify items marked
"verify on device" in Phase 3.

## Verdict

**Good bones, fragile edges.** The site is genuinely responsive (viewport set,
68 media queries, 16px inputs, touch-aware map, fluid SVG charts), but mobile
behaviour currently depends on the *last* of many competing CSS overrides.
Several tap targets are still under 44px, chart details are hover/double-tap-first,
and there is no landscape, safe-area, or data-saver handling.

## What already works — keep it

| Area | Evidence |
|---|---|
| Viewport | `index.html` has `width=device-width, initial-scale=1`, no `maximum-scale` (zoom allowed) |
| Breakpoints | 1020 / 900 / 760 / 640 / 560 / 420 / 400 / 380 / 360px ladder in `styles.css` |
| iOS zoom-on-focus | Inputs forced to 16px at <=760px |
| Map touch | PointerEvents pinch/pan + `touch-action: pan-y` so vertical swipe scrolls page, horizontal drag pans; tap pins profile card, double-tap opens — `MapChart.tsx:397-493` |
| Dropdowns | No auto-focus on coarse pointers (keyboard won't cover list), max-height capped — `Dropdown.tsx` |
| Charts | `ResizeObserver` measured widths (`useChartWidth.ts`), labels shortened to fit slot, bar labels capped at 40% width |
| Tables | `.table-scroll` wrapper, `.table-wide` min-width tiers 760 -> 560 -> 500px |
| Mobile density | Hero lede/brand hidden on phones, map country card becomes bottom sheet, 44px forced on nav/search/zoom in late blocks (`styles.css:3755-3771`) |
| Offline/perf | Service worker SWR-caches API + geo; geometry warmed in idle time (`main.tsx`, `public/sw.js`); `prefers-reduced-motion` respected in several places |

## Findings (priority order)

### P1 — CSS cascade debt is now the biggest mobile risk

`styles.css` is 4,031 lines with 68 `@media` blocks and ~70 `!important` lines.
The same properties are set repeatedly with different values and the *last*
block wins. Example: `.map-zoom-btn` is 26px (`styles.css:2705`), 30px on coarse
pointers (`:2707`), 34/38/40/42/44px in five later blocks, finally rescued by
`44px !important` (`:3749, 3767, 3879`). `.map-wrap` gets
`touch-action: none !important` (`styles.css:~3610`) and later
`pan-y !important` (`:~3862`). Dead Plotly-era selectors
(`.js-plotly-plot`, `.plotly`, `svg.main-svg`) still litter the file.
Risk: any new mobile edit can be silently overridden; regressions (30px zoom
buttons, scroll-trapped map) already happened once this way.

### P1 — Remaining sub-44px tap targets

Late blocks force 44px on nav/search/zoom/quick-chips, but these were missed:

- Chip remove "x" buttons: **28px** at <=760px (`styles.css:2541`; base 22x22px
  at `:967`) — used in Explore trend + Compare pickers.
- `.export-chip`: 40px (`:3284`); `.map-color-row .seg-btn`: 40px (`:4026`);
  `.map-play .scale-control .seg-btn`: 40px (`:3278`); `.mp-item`: 42px (`:2451`).
- `.link-btn`: padding 2px, no min-height (`:1805`).
- Footer text links (non-nav): padding 4-6px, ~28px rows (`:2619, 2962`);
  only `.footer-nav-link` got 42px (`:2972`).

### P1 — Charts are hover- and double-tap-first

- Value readouts update on `onMouseEnter` (`LineChart.tsx:52`, `BarChart.tsx:45`);
  touch users must tap (which works — click selects) but discoverability is poor.
- Opening a profile requires **double-click/double-tap within 400ms** in map,
  line, bar and scatter charts. Slow/uncertain on touch; the selected-point
  hint text is the only cue.
- Scatter bubbles have **no invisible hit area** (unlike LineChart's r=9
  transparent circle) and radius floor is 3px (`ScatterChart.tsx:30`) — small
  economies are effectively untappable.
- Chart points are `<g onClick>` with no `tabIndex`/role/keyboard path.
- `OverviewChart` points are display-only (`<title>` tooltips never fire on touch).

### P2 — No safe-area, landscape, or dynamic-viewport handling

- No `viewport-fit=cover`, no `env(safe-area-inset-*)` anywhere — sticky/floating
  header, bottom-sheet map card and footer ignore notch/home-indicator insets.
- Dropdown heights use `100vh` (`styles.css:2598-99`): on iOS Safari the panel
  can extend under the URL bar. Use `dvh` with `vh` fallback.
- Zero landscape rules. A landscape phone (700-930px wide, ~360-430px tall) gets
  the portrait layout with a 620px-tall map canvas (`ExplorePage.tsx:725`
  narrow height) squeezed into a short viewport.
- Header hides on scroll-down on mobile (`Layout.tsx:42`) and sets
  `aria-hidden` on a header that still contains focusable controls — verify
  focus behaviour. Hardcoded `scroll-margin-top: 148-150px` vs variable header
  height is brittle.

### P2 — Fixed chart heights vs. small viewports

Map 620px on narrow, line/scatter 320-340px on narrow
(`ExplorePage.tsx:725`, `ComparePage.tsx:497, 640`). On short phones the map
alone exceeds the visible area; height should be `min(620px, 75dvh)`-style
fluid. `useChartWidth` floors width at 280px (`useChartWidth.ts:10`) — fine at
320px viewports, overflow risk below ~300px (Galaxy Fold front screen 280px).

### P2 — Tables scroll, but silently

`.table-wide` forces 500-760px min-width inside `.table-scroll` (max-height
380px on phones, `styles.css:2880`). Needed for data density, but there is no
scroll affordance (fade/shadow), no sticky first column, and nested vertical
scroll inside page scroll is a known touch trap.

### P3 — Mobile data/perf tiers missing

- Explore preloads the **1.4MB** `countries-50m.json` for every visitor
  (`index.html` preload + idle warm in `main.tsx`), even on phones/Save-Data.
  There is no lower-detail geometry tier (a `world_50m.json`, 1.1MB, sits in
  `public/geo/` — check if it is the same simplification).
- Canvas backing store uses full `devicePixelRatio` uncapped
  (`MapChart.tsx:305-310`) — cap at 2 on phones.
- Two sticky glass surfaces (header + explore toolbar) with `backdrop-filter`
  blur can jank low-end Android scroll.

### P3 — Small text

Many captions are 0.68-0.8rem (11-13px); map-card footnotes drop to ~11px on
phones; SVG axis text is a fixed 11px. Readable but below comfortable for
sunlight/outdoor use; `.map-hover-meta` is hidden entirely at <=400px.

## Improvement plan

### Phase 0 — Quick wins (half to 1 day, low risk)

1. Add `viewport-fit=cover` to the viewport meta; add
   `env(safe-area-inset-*)` padding to topbar/footer/map bottom sheet.
2. One late, consolidated `@media (max-width:760px), (pointer:coarse)` block:
   `min-height:44px` for chip close buttons (grow hit area, keep glyph small),
   export chips, colour/scale seg buttons, link-buttons, footer links.
3. Replace dropdown `100vh` with `100dvh` (keep `vh` fallback line first).
4. Scatter: add transparent hit circles r>=14 like LineChart; raise radius floor.
5. Charts/map: add an explicit "Open profile" button/link in the
   selected-point hint (keep double-tap as accelerator, not the only path).
6. Cap canvas DPR at 2.

### Phase 1 — Consolidate the CSS (2-3 days)

7. Merge the 68 media blocks into one breakpoint system (1020/760/480), delete
   dead Plotly selectors and superseded overrides, remove `!important` wars;
   keep exactly one `touch-action` declaration for the map.
8. Add landscape rules: `@media (max-height:500px) and (orientation:landscape)`
   — single-row header, map height `min(620px, 80dvh)`, two-col side cards.
9. Make chart heights fluid: `min(fixedpx, 72dvh)` for map, `min(340px, 50dvh)` lines.
10. Tables: sticky first column + right-edge scroll shadow/fade on <=760px.
11. Keyboard path for chart points: `tabIndex={0}`, role=button, Enter/Space
    = select, visible focus ring.

### Phase 2 — Mobile data tiers (2-4 days)

12. Geometry tiers: serve simplified geometry (110m, or the existing
    `world_50m` if it is a true simplification) on coarse-pointer / Save-Data /
    <=480px, 50m on desktop/fine pointer; defer preload until idle *and*
    `!navigator.connection.saveData`.
13. Probe `matchMedia('(pointer: coarse)')` once into a shared hook instead of
    per-page width-only `narrow` checks (tablets >760px with touch currently
    mix desktop heights with touch rules).

### Phase 3 — Verify (half day + device time)

14. Matrix: 320 / 360 / 390 / 430 portrait + landscape, 768 and 1024 tablet
    (coarse pointer — confirm map still scrolls page), iOS Safari + Android
    Chrome, 200% text zoom, keyboard-only chart navigation.
15. Lighthouse mobile run (target: no layout-shift from chart skeletons,
    LCP not blocked by geo preload on throttled 4G).

Acceptance: no horizontal page scroll at 320px; every interactive target
>=44px on coarse pointers; map/chart tasks (select country, read value, open
profile) completable one-handed without double-tap; zero `!important` needed
for touch-action or zoom-button size.