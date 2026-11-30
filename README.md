# Lunar Drop

Drop things on the Moon at true scale and watch the craters stack up, or hit it hard enough to shatter it.

**▶ Play it: https://cmdjc.github.io/lunar-drop/**

A sandbox with no goal. Pick an object, choose a drop height from 1 m to 1,000 km, and press Drop. Each impact digs a crater into the surface, and the next drop lands a short distance from the last one, so craters overlap and pile up.

## What you can drop

Golf ball, bowling ball, anvil, refrigerator, car, shipping container, school bus, house, or a custom asteroid. For the asteroid you choose:

- **Material:** ice, carbon-rich, stony, iron, or nuclear pasta (10¹⁷ kg/m³)
- **Diameter:** 1 m to 1,000 km
- **Shape:** round, lumpy or elongated, with a Reshape button
- **Entry speed:** 0 to 30 km/s

Before you drop, the panel shows the fall time, impact speed, impact energy and crater width.

## What happens

- **Ordinary impacts** dig a crater, throw ejecta, and leave the object resting in the bowl.
- **Hot impacts** (1 km/s or faster, or 10¹⁵ J or more) go into slow motion with a flash, shock rings and a glowing crater that cools to glass. Depending on speed and material, the object vaporizes, embeds glowing in the floor, or (for nuclear pasta) punches straight through. Large impactors don't vanish on contact: they burn away from the edge touching the ground as they plough in.
- **Breaking the Moon:** an impact with at least the Moon's gravitational binding energy (about 1.24 × 10²⁹ J) shatters it. The camera pulls back, cracks spread from the impact, and the pieces drift apart. Press **Rebuild the Moon** (or **R**) to put it back together. A 1,000 km stony asteroid at 30 km/s does it with energy to spare.

Scale references (a dime, an astronaut, a Saturn V, Mount Everest and others) stand beside the impact site, and the Moon's layers (regolith, broken rock, bedrock) show where craters cut through them.

## Controls

| Key or control | Action |
|---|---|
| **Drop** / **D** | Drop the selected object |
| **Esc** | Skip ahead in a long fall |
| **R** | Rebuild the Moon after it shatters |
| **Real time / Watchable** | Play falls at true speed, or scaled to a few seconds |
| **Reset surface** | Clear all craters |

The game respects your system's reduced-motion setting: no slow motion, and craters appear without growing.

## Physics, briefly

Gravity is 1.62 m/s² at the surface and falls off with the square of distance for high drops. There is no air. Crater width follows from the impact energy and is capped at 600 km. Everything is drawn at true relative scale, so a golf ball and a 600 km crater can't share a view; the camera zooms to fit.

## Running it locally

The whole game is one file, `index.html`, with no build step and no dependencies at runtime. Open it in a browser.

## Development

Tests need Node.js 22 or newer and use Playwright for the browser tests:

```sh
npm install
npm test
```

`tests/unit.test.js` runs the game's script headless against stand-ins for the browser page, and `tests/browser.test.js` plays it in headless Chromium. Design notes and implementation plans are in `docs/`.
