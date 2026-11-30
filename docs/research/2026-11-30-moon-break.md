# Research: breaking the Moon

## Threshold
Gravitational binding energy of a uniform sphere: U = 3GM²/(5R).
With G = 6.674e-11, M = 7.342e22 kg, R = 1,737.4 km: **U ≈ 1.24 × 10²⁹ J**.
The real (centrally condensed) Moon is within a few percent of this; we use the uniform-sphere value as `U_BIND = 1.24e29`.

## What can reach it (E = ½mv²)
| Impactor | Speed | Energy | Breaks? |
|---|---|---|---|
| Iron, 10 km (current max size) | 30 km/s | 1.8e24 J | no (10⁻⁵ U) |
| Stony, 1,000 km | 15 km/s | 1.6e29 J | yes, barely |
| Stony, 1,000 km | 30 km/s | 6.4e29 J | yes |
| Stony, 1,000 km, dropped from 1,000 km at rest | 1.43 km/s | 1.4e27 J | no |
| Nuclear pasta, 100 m | 15 km/s | 5.9e30 J | yes |
| Nuclear pasta, 1 m | 15 km/s | 5.9e24 J | no |

Extending the asteroid diameter slider to 1,000 km (log, 6 decades) puts the threshold within reach of ordinary rocks at high entry speed, while keeping it rare.

## Code touch points (index.html)
- `MATERIALS`, `predict()` – outcome selection (`rest`/`embed`/`vapor`/`punch`).
- `impact()` – creates crater, event, body; sets `state.aftermath`.
- `camTarget()` / `updateCamera()` – camera targets; ground sits at 80 % height (`sy`).
- `draw()` – terrain drawn from column samples; curvature clamps at |x| = R, so terrain cannot render the whole Moon. A separate whole-Moon renderer is needed.
- Diameter slider: `#diam`, `dS` handlers (currently `10^(4·t)`).

## Testing approach
No tests exist. Playwright 1.65.1 is current and its Chromium is already cached locally (`~/.cache/ms-playwright/chromium-1255`), so `npm i -D playwright@1.65.1` needs no browser download.
- Unit: `node --test`, loading the page script into a `vm` context with minimal DOM/canvas stubs (proven workable during the first build). The page exposes `window.LunarDrop` (state + pure functions) as the test hook.
- Browser: Playwright library driven from `node --test`, loading `index.html` via `file://` (no server needed).

## Recommendation
Use U_BIND = 1.24e29 J, a new `shatter` outcome that takes precedence over all others, a dedicated whole-Moon renderer for the broken state, and the test setup above.
