# Design: the Moon breaks

## Decisions (from the user)
- Threshold: real binding energy, **U_BIND = 1.24 × 10²⁹ J**. Asteroid diameter slider extended to **1 m – 1,000 km**.
- Visuals: camera pulls back to the whole Moon; glowing cracks race out from the impact; the Moon splits into line-art chunks that drift apart with debris and a cooling glow.
- Aftermath: fragments keep drifting; **Drop is replaced by "Rebuild the Moon"**, which plays a short reassembly and then resets the surface.
- Testing: Node unit tests (vm harness) + Playwright browser test.

## Behaviour
1. **Outcome.** `predict()` returns `outcome: 'shatter'` when E ≥ U_BIND. It overrides vaporise/embed/punch (nuclear pasta included). Shatter impacts are always hot.
2. **Readouts.** Speed note: "shatters the Moon" (accent). Energy note: when E ≥ 1 % of U_BIND show "N % of Moon-breaking energy" (or "N × Moon-breaking energy" at ≥ 1×) instead of TNT.
3. **Impact.** The normal hot-impact effects start (flash, rings, rays, ejecta, crater) and the announcement says the Moon shatters. No embedded body. `state.moon` becomes `{ phase: 'shattering', t, fragments, impactAngle }`.
4. **Camera.** Pulls back (smooth log-zoom) to frame the whole Moon centred on screen, with room for drifting fragments. Terrain rendering hands over to a whole-Moon renderer once the view is wide enough (~0.8 R tall) so there is no visual seam.
5. **Shatter scene** (all true scale, line art, 1.5 px strokes):
   - Intact disc (grey fill, black outline) → accent crack lines branch from the impact point across the disc over ~1.5 s.
   - The disc splits into ~10–14 jagged fragments (seeded, deterministic per impact). Fragments move outward from the Moon centre with slight rotation, decelerating; a hot accent glow on fracture edges cools over ~10 s. Debris dots spread and fade.
   - Fragments never stop entirely (slow drift) until rebuilt.
6. **Inputs while broken.** All controls disabled except **Rebuild the Moon** (which replaces Drop). Reset surface is disabled. Keyboard `D` does nothing; `R` triggers rebuild.
7. **Rebuild.** ~2.5 s reassembly (fragments ease back, glow off), then surface reset (craters, bodies, events, log cleared), `state.moon = null`, Drop restored, camera returns to the hover view. aria-live announces it.
8. **Reduced motion.** Cracks/split shown immediately at final layout offset, no drift; rebuild is instant.
9. **Diameter slider.** 1 m – 1,000 km, log, 2 s.f.; tick labels "1 m · 1 km · 1,000 km". Asteroid mass/bbox readouts unchanged in format.

## Out of scope
- A "nearly broke it" tier (global fractures without breaking).
- Debris re-impacting or orbital mechanics of fragments.
- Persisting state across reloads.

## Success criteria
- Unit: threshold boundary (just below → not shatter, just above → shatter), pasta precedence, slider mapping endpoints, readout notes.
- Browser: a 1,000 km stony asteroid at 30 km/s breaks the Moon (no page errors, `state.moon.phase === 'shattering'`, Drop replaced by Rebuild, other controls disabled); Rebuild restores a pristine surface and re-enables controls.
