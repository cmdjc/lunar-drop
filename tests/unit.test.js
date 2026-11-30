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
