# Plan: the Moon breaks

Status: **complete** — all 4 tasks merged; 35/35 tests pass; end-to-end UI run verified (shatter → R rebuild → car drop).
Spec: `docs/specs/2026-11-30-moon-break-design.md` · Research: `docs/research/2026-11-30-moon-break.md`
Branch: `feat/moon-break`

- [x] Task 1: Test infrastructure and `window.LunarDrop` test hook
- [x] Task 2: Shatter threshold, outcome, readouts and 1,000 km diameter slider
- [x] Task 3: Shatter scene: state, camera pull-back, whole-Moon renderer
- [x] Task 4: Rebuild the Moon: button swap, input lockout, reassembly, reset

All tasks edit `index.html`, so they run **sequentially** (1 → 2 → 3 → 4). No parallel tasks.

Conventions: single self-contained `index.html`, vanilla JS + Canvas, no runtime libraries. Line art uses a constant 1.5 px stroke; accent `#ff5a1f` only for heat effects. Respect `REDUCED` (prefers-reduced-motion). Keep the existing code style (compact, `const` arrow helpers, no semicolon-free style changes).

---

## Task 1: Test infrastructure and test hook

**Files:** `package.json` (new), `tests/harness.js` (new), `tests/unit.test.js` (new), `tests/browser.test.js` (new), `index.html` (expose hook).

**Behaviour**
- `package.json`: `"private": true`, `"scripts": { "test": "node --test tests/" }`, devDependency `playwright` pinned to `1.65.1` (browsers already cached; no download needed).
- At the end of the IIFE in `index.html`, expose a test hook: `window.LunarDrop = { state, predict, computeFall, craterWidth, dropNow, impact, skip, resetSurface, refreshUI, constants: { G, RM, MU, DMAX } }`. Add getters where needed so tests see live values (e.g. `astShape` is reassigned). This is the only production change.
- `tests/harness.js`: `loadGame()` reads `index.html`, extracts the inline `<script>`, runs it in `node:vm` with minimal stubs (document/getElementById returning stub elements that record `textContent`, `hidden`, `disabled`, listeners; a Proxy canvas 2D context; `matchMedia`, `ResizeObserver`, `requestAnimationFrame` captured for manual stepping; `performance.now` controllable). Returns `{ api: window.LunarDrop, els, step(seconds), click(id), setRange(id, value), key(k) }`.
- `tests/browser.test.js`: launches Chromium via Playwright, opens `file://…/index.html`, collects `pageerror`s, asserts none after load and after dropping the default car and waiting for impact (`LunarDrop.state.craters.length === 1`).

**Tests (red → green)**
- Unit: `predict()` for the default car at 100 m gives v ≈ 18.0 m/s (±0.1) and crater width ≈ 4.1 m (±0.1); a 1 m golf-ball fall takes 1.111 s (±0.001).
- Unit: stepping the harness through a full drop yields one crater and a non-empty aria-live message.
- Browser: smoke test above.

**Depends on:** nothing.

> **Done** — merged in `9ffa5d0`. Test script uses `node --test "tests/*.test.js"` (Node 22 rejects a bare directory). Harness `querySelector` stubs don't parse `innerHTML`; extend if later tasks need real child structure.

---

## Task 2: Threshold, outcome, readouts, slider

**Files:** `index.html`, `tests/unit.test.js`.

**Behaviour**
- Constant `U_BIND = 1.24e29` (J), exposed in `LunarDrop.constants`.
- `predict()`: if `E >= U_BIND` → `outcome = 'shatter'`, `hot = true`; takes precedence over `vapor`/`embed`/`punch` (including nuclear pasta). `I` intensity = 1 for shatter.
- `OUTCOME_TEXT.shatter = 'shatters the Moon'`.
- Energy note (`#roEnergyN`): if `E >= 0.01 * U_BIND` show `"N% of Moon-breaking energy"` (2 s.f.) when below 1×, `"N× Moon-breaking energy"` at or above 1×; otherwise the existing TNT text.
- Diameter slider `#diam`: `d = sig(10^(6·t/1000), 2)`, i.e. 1 m – 1,000 km; initial position computed with `/ 6`; tick labels `1 m`, `1 km`, `1,000 km`.
- Until Task 3 lands, `impact()` must not crash on `'shatter'`: treat it like `vapor` (no body). Task 3 replaces this.

**Tests**
- Stony asteroid, d = 1,000 km, v0 = 30 km/s, h = 100 m → `outcome === 'shatter'`, E ≈ 6.4e29 (±5 %).
- Stony, d = 1,000 km, v0 = 0, h = 1,000 km → not shatter.
- Boundary: choose parameters giving E just below and just above U_BIND (e.g. scale v0) → not shatter / shatter.
- Nuclear pasta 100 m at 15 km/s → `'shatter'` (not `'punch'`); pasta 1 m at 15 km/s → `'punch'`.
- Slider: `setRange('diam', 1000)` → `state.ast.d === 1e6`; `setRange('diam', 0)` → `1`; `setRange('diam', 500)` → `1000`.
- Readouts: speed note text `shatters the Moon`; energy note contains `Moon-breaking energy` for the shatter case and `TNT` for the car.

**Depends on:** Task 1.

> **Done** — merged in `f9ac286`. Extras: energy note uses ×10ⁿ above 10⁶×; non-shatter energies never display 100% (capped at 99.9%). Interim `vaporLike` handling in `impact()` is for Task 3 to replace.

---

## Task 3: Shatter scene

**Files:** `index.html`, `tests/unit.test.js`, `tests/browser.test.js`.

**Behaviour**
- In `impact()`, for `outcome === 'shatter'`: run the normal hot event (crater, flash, rings, rays, 110 ejecta, no body), then set `state.moon = { phase: 'shattering', t: 0, seed, impactX, fragments }`. Announce "… The Moon shatters." Log entry marked hot. `state.aftermath` stays null for camera purposes (Moon view takes over).
- Fragments: generated deterministically from a seed (mulberry32). Split the Moon disc (centre (0, −RM) in world coords, radius RM) into 10–14 jagged polygons, e.g. angular wedges from a point offset toward the impact site with noisy radial edges, plus 1–2 inner splits. Each fragment: `{ pts (world, relative to its centroid), cx, cy, vx, vy, rot, vrot }`. Velocity outward from the Moon centre, larger near the impact; speeds give a visible but framed drift. Drift decelerates (e.g. exponential to a small residual) so fragments stay roughly on screen.
- Timeline (`state.moon.t`, real seconds): 0–0.8 s pull-back; 0.6–2.1 s cracks grow from the impact point (accent, glowing, branching polylines along fragment edges); ≥ 2.1 s fragments separate; edge glow cools over ~10 s; debris dots (≈150) spread and fade.
- Camera: when `state.moon` is set, `camTarget()` returns the Moon-view target: x = 0, V = max(5.2·RM, 5.6·RM/aspect), and y such that the Moon centre sits mid-screen (`cam.y = −RM − 0.3·V`). Use the normal smoothing.
- Rendering: in `draw()`, while `state.moon` is set and the view height ≥ 0.8·RM, skip terrain/props/bodies/pools and draw the whole-Moon scene instead (white background, grey disc/fragments, black 1.5 px outlines, accent crack/edge glow, debris). Below that view height keep drawing terrain so the pull-back starts seamlessly. Ruler and scale bar still draw (they work at any scale).
- Reduced motion: cracks and separation shown immediately at a fixed final offset; no drift; no slow motion.
- Expose `state.moon` via the hook (already via `state`).

**Tests**
- Unit: after a shatter impact, `state.moon.phase === 'shattering'`, `fragments.length` between 10 and 14, no new body added, the live message contains "shatters".
- Unit: same seed → identical fragment geometry (determinism).
- Unit: after stepping 5 s, every fragment's centre distance from the Moon centre has increased.
- Browser: drop a 1,000 km stony asteroid at 30 km/s; after impact + 3 s, `state.moon.phase === 'shattering'`, no page errors; take a screenshot to `test-results/shatter.png` (ignored by git) for manual review.

**Depends on:** Task 2.

> **Done** — merged in `c40fc83`. Camera y sign corrected (−0.3·V) and framing tightened to max(5.2·RM, 5.6·RM/aspect) after review. Fragments carry `x0`/`y0` (original centroids) for Task 4's rebuild. Fragment creep is bounded (centroids ≤ ~2.23 RM). `dropNow()` already returns early while `state.moon` is set.

---

## Task 4: Rebuild the Moon

**Files:** `index.html`, `tests/unit.test.js`, `tests/browser.test.js`.

**Behaviour**
- While `state.moon` is set: the `#controls` fieldset is disabled; a **Rebuild the Moon** button (new, outside the fieldset or otherwise kept enabled) replaces the Drop button in the same slot and gets focus after the shatter announcement. Reset surface is disabled. `D` does nothing; `R` triggers rebuild.
- Rebuild: `state.moon.phase = 'rebuilding'` for ~2.5 s (fragments ease back to their original positions/rotations, glow off, debris fades); then call the surface reset (craters, bodies, events, log, count, nextX), set `state.moon = null`, restore Drop and controls, announce "The Moon is whole again." Camera returns to the hover view via normal targeting.
- Reduced motion: rebuild completes immediately.
- Rebuild during the crack phase (before separation) is allowed and works the same.

**Tests**
- Unit: after shatter, `#controls` disabled, rebuild button visible, drop button hidden; key `D` does not start a fall.
- Unit: after clicking rebuild and stepping 3 s: `state.moon === null`, `craters.length === 0`, `bodies.length === 0`, controls enabled, Drop visible, rebuild hidden, live text mentions the Moon is whole.
- Unit: key `R` during shatter triggers rebuild.
- Browser: full flow — shatter, rebuild, then a normal car drop works (one crater) with no page errors.

**Depends on:** Task 3.

> **Done** — merged in `146ab9c`. `.actions` moved outside the fieldset (Rebuild stays enabled; `setDisabled` disables Reset/Drop explicitly). `resetSurface()` while broken routes through rebuild. Added `cam.ret` so the camera keeps the surface in frame while zooming back in after a rebuild (screenshot-verified only).
