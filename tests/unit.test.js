'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { loadGame } = require('./harness');

const near = (actual, expected, tol, what) =>
  assert.ok(Math.abs(actual - expected) <= tol, `${what}: expected ${expected} ±${tol}, got ${actual}`);

test('default car dropped from 100 m hits at about 18.0 m/s and leaves a 4.1 m crater', () => {
  const { api } = loadGame();
  assert.equal(api.state.sel, 'car');
  assert.equal(api.state.height, 100);
  const p = api.predict();
  near(p.v, 18.0, 0.1, 'impact speed');
  near(p.D, 4.1, 0.1, 'crater width');
});

test('a 1 m fall from rest takes 1.111 s', () => {
  const { api } = loadGame();
  near(api.computeFall(1, 0).T, 1.111, 0.001, 'fall time');
});

test('a full default drop leaves one crater and announces it', () => {
  const { api, els, click, step } = loadGame();
  assert.equal(api.state.craters.length, 0);
  click('drop');
  assert.equal(api.state.phase, 'falling');
  step(10);
  assert.equal(api.state.craters.length, 1);
  assert.equal(api.state.phase, 'idle');
  assert.match(els.live.textContent, /^Car hit at .+ wide\./);
});

// ── Task 2: Moon-breaking threshold ──

// Select an asteroid and set its parameters directly (bypassing slider quantisation).
function asteroid({ mat = 'stony', d, v0, h }) {
  const g = loadGame();
  g.pick('picker', 'asteroid');
  if (mat !== g.api.state.ast.mat) g.pick('matGroup', mat);
  Object.assign(g.api.state.ast, { d, v0 });
  g.api.state.height = h;
  g.api.refreshUI();
  return g;
}

test('U_BIND is exposed as 1.24e29 J', () => {
  const { api } = loadGame();
  assert.equal(api.constants.U_BIND, 1.24e29);
});

test('a 1,000 km stony asteroid at 30 km/s shatters the Moon', () => {
  const { api } = asteroid({ d: 1e6, v0: 30000, h: 100 });
  const p = api.predict();
  assert.equal(p.outcome, 'shatter');
  assert.equal(p.hot, true);
  assert.equal(p.I, 1);
  near(p.E, 6.4e29, 0.05 * 6.4e29, 'impact energy');
});

test('a 1,000 km stony asteroid falling from rest from 1,000 km does not shatter the Moon', () => {
  const { api } = asteroid({ d: 1e6, v0: 0, h: 1e6 });
  assert.notEqual(api.predict().outcome, 'shatter');
});

test('shatter starts exactly at U_BIND', () => {
  const { api } = asteroid({ d: 1e6, v0: 13000, h: 100 });
  const U = api.constants.U_BIND;
  // Scale v0 so E lands 1 % either side of U_BIND (v0 dominates the 100 m fall).
  const p0 = api.predict();
  const vAt = f => p0.v * Math.sqrt(f * U / p0.E);
  api.state.ast.v0 = vAt(0.99);
  const below = api.predict();
  assert.ok(below.E < U, `E ${below.E} should be below U_BIND`);
  assert.notEqual(below.outcome, 'shatter');
  api.state.ast.v0 = vAt(1.01);
  const above = api.predict();
  assert.ok(above.E >= U, `E ${above.E} should be at least U_BIND`);
  assert.equal(above.outcome, 'shatter');
});

test('nuclear pasta: 100 m at 15 km/s shatters, 1 m at 15 km/s punches through', () => {
  const big = asteroid({ mat: 'pasta', d: 100, v0: 15000, h: 100 });
  assert.equal(big.api.predict().outcome, 'shatter');
  const small = asteroid({ mat: 'pasta', d: 1, v0: 15000, h: 100 });
  assert.equal(small.api.predict().outcome, 'punch');
});

test('diameter slider spans 1 m to 1,000 km', () => {
  const { api, setRange, pick } = loadGame();
  pick('picker', 'asteroid');
  setRange('diam', 1000); assert.equal(api.state.ast.d, 1e6);
  setRange('diam', 0); assert.equal(api.state.ast.d, 1);
  setRange('diam', 500); assert.equal(api.state.ast.d, 1000);
});

test('readouts name the shatter outcome and compare energy with Moon-breaking energy', () => {
  const { els } = asteroid({ d: 1e6, v0: 30000, h: 100 });
  assert.equal(els.roSpeedN.textContent, 'shatters the Moon');
  assert.equal(els.roEnergyN.textContent, '5.1× Moon-breaking energy');
});

test('energy note shows a percentage of Moon-breaking energy below 1×', () => {
  const { api, els } = asteroid({ d: 1e6, v0: 3000, h: 100 });
  const pct = api.predict().E / 1.24e29 * 100;
  assert.ok(pct >= 1 && pct < 100, `pct ${pct}`);
  assert.equal(els.roEnergyN.textContent, `${Number(pct.toPrecision(2))}% of Moon-breaking energy`);
});

test('energy note just below the threshold never reads 100%', () => {
  const { api, els } = asteroid({ d: 1e6, v0: 13000, h: 100 });
  const p0 = api.predict();
  api.state.ast.v0 = p0.v * Math.sqrt(0.999 * api.constants.U_BIND / p0.E);
  api.refreshUI();
  const p = api.predict();
  assert.ok(p.E < api.constants.U_BIND, `E ${p.E} should be below U_BIND`);
  assert.notEqual(p.outcome, 'shatter');
  assert.match(els.roEnergyN.textContent, /% of Moon-breaking energy$/);
  assert.doesNotMatch(els.roEnergyN.textContent, /100%/);
});

test('energy note for the default car is still in TNT', () => {
  const { els } = loadGame();
  assert.match(els.roEnergyN.textContent, /TNT/);
  assert.doesNotMatch(els.roEnergyN.textContent, /Moon-breaking/);
});

test('dropping a Moon-shattering asteroid completes without error and embeds no body', () => {
  const { api, click, step } = asteroid({ d: 1e6, v0: 30000, h: 100 });
  click('drop');
  assert.equal(api.state.phase, 'falling');
  for (let i = 0; i < 60 && api.state.phase !== 'idle'; i++) step(1);
  assert.equal(api.state.phase, 'idle');
  assert.equal(api.state.craters.length, 1);
  assert.equal(api.state.bodies.length, 0);
  step(5); // let the aftermath play
});

// ── Task 3: shatter scene ──

// Drop a Moon-shattering asteroid and step until it hits.
function shatter(opts = {}) {
  const g = loadGame(opts);
  g.pick('picker', 'asteroid');
  Object.assign(g.api.state.ast, { d: 1e6, v0: 30000 });
  g.api.state.height = 100;
  g.api.refreshUI();
  g.click('drop');
  for (let i = 0; i < 600 && g.api.state.phase === 'falling'; i++) g.step(0.1);
  assert.equal(g.api.state.phase, 'idle');
  return g;
}
const polyArea = pts => {
  let a = 0;
  for (let i = 0; i < pts.length; i++) { const [x0, y0] = pts[i], [x1, y1] = pts[(i + 1) % pts.length]; a += x0 * y1 - x1 * y0; }
  return Math.abs(a) / 2;
};
const centreDist = (f, RM) => Math.hypot(f.cx, f.cy + RM);

test('a shatter impact breaks the Moon into 10-14 fragments, embeds no body and announces it', () => {
  const { api, els } = shatter();
  const m = api.state.moon;
  assert.ok(m, 'state.moon should be set');
  assert.equal(m.phase, 'shattering');
  assert.ok(m.fragments.length >= 10 && m.fragments.length <= 14, `fragments: ${m.fragments.length}`);
  assert.ok(Array.isArray(m.debris) && m.debris.length > 0, 'debris');
  assert.equal(typeof m.seed, 'number');
  assert.equal(api.state.bodies.length, 0);
  assert.equal(api.state.aftermath, null);
  assert.match(els.live.textContent, /shatters/);
  assert.doesNotMatch(els.live.textContent, /shatters the Moon\. The Moon shatters/);
});

test('makeFragments is deterministic per seed', () => {
  const { api } = loadGame();
  const a = api.makeFragments(0.25, 1000), b = api.makeFragments(0.25, 1000);
  assert.deepEqual(JSON.parse(JSON.stringify(a)), JSON.parse(JSON.stringify(b)));
  const c = api.makeFragments(0.75, 1000);
  assert.notDeepEqual(JSON.parse(JSON.stringify(a)).map(f => f.pts), JSON.parse(JSON.stringify(c)).map(f => f.pts));
});

test('fragments tile the Moon disc', () => {
  const { api } = loadGame();
  const RM = api.constants.RM;
  for (const seed of [0.1, 0.42, 0.9]) {
    const fr = api.makeFragments(seed, 0);
    assert.ok(fr.length >= 10 && fr.length <= 14, `fragments: ${fr.length}`);
    const area = fr.reduce((s, f) => s + polyArea(f.pts), 0);
    const disc = Math.PI * RM * RM;
    assert.ok(Math.abs(area - disc) / disc < 0.03, `area ratio ${area / disc}`);
    for (const f of fr) assert.ok(centreDist(f, RM) < RM, `centroid at ${centreDist(f, RM)}`);
  }
});

test('fragments drift outward from the Moon centre', () => {
  const { api, step } = shatter();
  const RM = api.constants.RM;
  const d0 = api.state.moon.fragments.map(f => centreDist(f, RM));
  step(5);
  api.state.moon.fragments.forEach((f, i) => assert.ok(centreDist(f, RM) > d0[i], `fragment ${i}: ${d0[i]} -> ${centreDist(f, RM)}`));
  for (const f of api.state.moon.fragments) assert.ok([f.cx, f.cy, f.rot].every(Number.isFinite));
});

test('reduced motion shows the final separated layout at once, without drift', () => {
  const { api, step } = shatter({ reducedMotion: true });
  const RM = api.constants.RM;
  const fresh = api.makeFragments(api.state.moon.seed, api.state.moon.impactX);
  const fr = api.state.moon.fragments;
  fr.forEach((f, i) => assert.ok(centreDist(f, RM) > centreDist(fresh[i], RM) + 0.1 * RM, `fragment ${i} not separated`));
  const before = fr.map(f => [f.cx, f.cy, f.rot]);
  step(2);
  fr.forEach((f, i) => assert.deepEqual([f.cx, f.cy, f.rot], before[i]));
});

// ── Task 4: rebuild the Moon ──

const fragDist = fr => fr.map(f => Math.hypot(f.cx - f.x0, f.cy - f.y0));

test('while the Moon is broken the controls are locked, Rebuild replaces Drop and D does nothing', () => {
  const { api, els, key } = shatter();
  assert.equal(els.controls.disabled, true);
  assert.equal(els.reset.disabled, true);
  assert.equal(els.drop.disabled, true);
  assert.equal(els.drop.hidden, true);
  assert.equal(els.rebuild.hidden, false);
  assert.equal(els.rebuild.disabled, false);
  key('d'); key('D');
  assert.equal(api.state.phase, 'idle');
  assert.equal(api.state.fall, null);
});

test('rebuilding restores the Moon, clears the surface and restores the controls', () => {
  const { api, els, click, step } = shatter();
  step(4);
  click('rebuild');
  step(3);
  assert.equal(api.state.moon, null);
  assert.equal(api.state.craters.length, 0);
  assert.equal(api.state.bodies.length, 0);
  assert.equal(api.state.events.length, 0);
  assert.equal(api.state.drops, 0);
  assert.equal(api.state.nextX, 0);
  assert.equal(els.controls.disabled, false);
  assert.equal(els.reset.disabled, false);
  assert.equal(els.drop.disabled, false);
  assert.equal(els.drop.hidden, false);
  assert.equal(els.rebuild.hidden, true);
  assert.equal(els.log.innerHTML, '');
  assert.equal(els.count.textContent, '');
  assert.match(els.live.textContent, /The Moon is whole again\./);
});

test('midway through the rebuild the fragments are closing in on their original places', () => {
  const { api, click, step } = shatter();
  step(4);
  const before = fragDist(api.state.moon.fragments);
  click('rebuild');
  step(1.2);
  assert.equal(api.state.moon.phase, 'rebuilding');
  const mid = fragDist(api.state.moon.fragments);
  mid.forEach((d, i) => assert.ok(d < before[i] && d > 0, `fragment ${i}: ${before[i]} -> ${d}`));
});

test('the rebuild ends with every fragment back in place and unrotated', () => {
  const { api, click, step } = shatter();
  step(4);
  const fr = api.state.moon.fragments;
  click('rebuild');
  step(2.45);
  assert.equal(api.state.moon.phase, 'rebuilding');
  fr.forEach((f, i) => {
    assert.ok(Math.hypot(f.cx - f.x0, f.cy - f.y0) < 1e-3 * api.constants.RM, `fragment ${i} not home`);
    assert.ok(Math.abs(f.rot) < 1e-3, `fragment ${i} still rotated`);
  });
});

test('R (either case) triggers the rebuild', () => {
  for (const k of ['r', 'R']) {
    const { api, key, step } = shatter();
    step(3);
    key(k);
    assert.equal(api.state.moon.phase, 'rebuilding');
    step(3);
    assert.equal(api.state.moon, null);
  }
});

test('R does nothing while the Moon is whole', () => {
  const { api, key, els } = loadGame();
  key('r');
  assert.equal(api.state.moon, null);
  assert.equal(els.drop.hidden, false);
});

test('a rebuild during the crack phase completes cleanly', () => {
  const { api, els, click, step } = shatter();
  step(1);
  assert.ok(api.state.moon.t < 2.1);
  click('rebuild');
  step(1.2);
  assert.equal(api.state.moon.phase, 'rebuilding');
  assert.ok(api.state.moon.t < 2.1, 'the break-up should not carry on during the rebuild');
  for (const f of api.state.moon.fragments) assert.ok([f.cx, f.cy, f.rot].every(Number.isFinite));
  step(1.8);
  assert.equal(api.state.moon, null);
  assert.equal(els.drop.hidden, false);
  assert.equal(els.controls.disabled, false);
});

test('pressing Rebuild again while rebuilding does not restart it', () => {
  const { api, click, key, step } = shatter();
  step(4);
  click('rebuild');
  step(1.5);
  click('rebuild'); key('r');
  step(1.1);
  assert.equal(api.state.moon, null);
});

test('resetSurface while the Moon is broken routes through the rebuild', () => {
  const { api, els, step } = shatter();
  step(3);
  api.resetSurface();
  assert.equal(api.state.moon.phase, 'rebuilding');
  step(3);
  assert.equal(api.state.moon, null);
  assert.equal(api.state.craters.length, 0);
  assert.equal(els.controls.disabled, false);
});

test('a normal drop works after a rebuild', () => {
  const { api, click, step, pick } = shatter();
  click('rebuild');
  step(3);
  pick('picker', 'car');
  api.state.height = 100; api.refreshUI();
  click('drop');
  assert.equal(api.state.phase, 'falling');
  step(10);
  assert.equal(api.state.craters.length, 1);
});

test('reduced motion: the rebuild is instant', () => {
  const { api, els, click } = shatter({ reducedMotion: true });
  click('rebuild');
  assert.equal(api.state.moon, null);
  assert.equal(els.drop.hidden, false);
  assert.equal(els.rebuild.hidden, true);
  assert.match(els.live.textContent, /The Moon is whole again\./);
});

test('rebuildMoon is exposed on the test hook and is a no-op when the Moon is whole', () => {
  const { api } = loadGame();
  assert.equal(typeof api.rebuildMoon, 'function');
  api.rebuildMoon();
  assert.equal(api.state.moon, null);
});

// ── Big impactors burn away from the contact edge instead of vanishing at once ──

function dropToImpact(g) {
  g.click('drop');
  for (let i = 0; i < 60 * 60 && g.api.state.phase === 'falling'; i++) g.step(1 / 60);
  assert.equal(g.api.state.phase, 'idle', 'impact happened');
  return g.api.state.events[g.api.state.events.length - 1];
}

test('a large vaporising asteroid is consumed gradually from the contact edge', () => {
  const g = asteroid({ d: 10000, v0: 15000, h: 100 });
  assert.equal(g.api.predict().outcome, 'vapor');
  const ev = dropToImpact(g);
  assert.ok(ev.proj, 'the impact keeps the impactor as a projectile');
  const h = ev.proj.obj.h;
  assert.ok(ev.proj.pen < 0.2 * h, `barely consumed at contact (pen ${ev.proj.pen} of ${h})`);
  assert.equal(ev.proj.done, false);
  g.step(1.5);
  const mid = ev.proj.pen;
  assert.ok(mid > 0 && mid < h, `partly consumed after 1.5 s (pen ${mid} of ${h})`);
  g.step(10);
  assert.equal(ev.proj.done, true, 'fully consumed in the end');
  assert.ok(ev.proj.pen <= h + 1e-9, 'never sinks past its own height');
});

test('a small vaporising asteroid is consumed almost at once', () => {
  const g = asteroid({ d: 1, v0: 15000, h: 100 });
  assert.equal(g.api.predict().outcome, 'vapor');
  const ev = dropToImpact(g);
  g.step(0.5);
  assert.equal(ev.proj.done, true);
});

test('reduced motion: a vaporising asteroid is consumed immediately', () => {
  const g = loadGame({ reducedMotion: true });
  g.pick('picker', 'asteroid');
  Object.assign(g.api.state.ast, { d: 10000, v0: 15000 });
  g.api.state.height = 100;
  g.api.refreshUI();
  const ev = dropToImpact(g);
  assert.equal(ev.proj.done, true);
});

test('a shattering asteroid also burns away, and its event outlives a long real-time burn', () => {
  const g = asteroid({ d: 1e6, v0: 30000, h: 100 });
  g.pick('modeGroup', 'real');
  assert.equal(g.api.predict().outcome, 'shatter');
  const ev = dropToImpact(g);
  assert.ok(ev.proj && !ev.proj.done);
  g.step(20); // real time: ~33 s to burn through 1,000 km at 30 km/s
  assert.ok(g.api.state.events.includes(ev), 'event still alive while the impactor is burning');
  assert.equal(ev.proj.done, false);
  assert.ok(ev.proj.pen > 0.2 * ev.proj.obj.h);
});

test('embedding impacts keep their existing body and have no projectile', () => {
  const g = asteroid({ mat: 'iron', d: 100, v0: 3000, h: 100 });
  assert.equal(g.api.predict().outcome, 'embed');
  const ev = dropToImpact(g);
  assert.equal(ev.proj, undefined);
  assert.equal(g.api.state.bodies.length, 1);
});

// ── Drop sites stay on the near side; no flat floor beyond the Moon's limb ──

test('repeated huge drops keep the drop site well inside the Moon\'s limb', () => {
  const g = asteroid({ d: 300000, v0: 30000, h: 100 }); // 600 km craters, the biggest non-shattering kind
  const { RM } = g.api.constants;
  for (let i = 0; i < 40; i++) {
    g.click('drop');
    for (let k = 0; k < 3600 && g.api.state.phase === 'falling'; k++) g.step(1 / 60);
    assert.ok(Math.abs(g.api.state.nextX) <= 0.25 * RM + 1e-6, `next site ${g.api.state.nextX} m is within 0.25 RM`);
  }
  for (const c of g.api.state.craters) assert.ok(Math.abs(c.x) <= 0.25 * RM + 1e-6, `crater at ${c.x} m`);
});

test('beyond the limb the ground falls away instead of forming a flat floor', () => {
  const { api } = loadGame();
  const { RM } = api.constants;
  assert.ok(api.groundY(0.99 * RM) > -RM, 'just inside the limb the surface is near the equator level');
  assert.ok(api.groundY(1.05 * RM) < -10 * RM, 'past the limb there is no ground');
  assert.ok(api.groundY(3 * RM) < -10 * RM);
});
