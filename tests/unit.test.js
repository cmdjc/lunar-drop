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
