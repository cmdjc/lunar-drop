'use strict';
const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const { pathToFileURL } = require('node:url');
const { chromium } = require('playwright');

const PAGE_URL = pathToFileURL(path.join(__dirname, '..', 'index.html')).href;
let browser, page;
const errors = [];

before(async () => {
  browser = await chromium.launch();
  page = await browser.newPage();
  page.on('pageerror', e => errors.push(e));
  await page.goto(PAGE_URL, { waitUntil: 'load' });
});

after(async () => { if (browser) await browser.close(); });

test('page loads without errors and exposes the test hook', async () => {
  assert.deepEqual(errors.map(String), []);
  assert.equal(await page.evaluate(() => typeof window.LunarDrop), 'object');
});

test('dropping the default car produces one crater without errors', async () => {
  await page.click('#drop');
  await page.waitForFunction(() => window.LunarDrop.state.craters.length === 1, null, { timeout: 15000 });
  assert.deepEqual(errors.map(String), []);
});

test('a 1,000 km stony asteroid at 30 km/s shatters the Moon without errors', async () => {
  await page.click('#picker [data-v=asteroid]');
  await page.evaluate(() => {
    const L = window.LunarDrop, s = L.state;
    Object.assign(s.ast, { mat: 'stony', d: 1e6, v0: 30000 });
    s.height = 100;
    L.refreshUI();
  });
  assert.equal(await page.evaluate(() => window.LunarDrop.predict().outcome), 'shatter');
  await page.click('#drop');
  await page.waitForFunction(() => !!window.LunarDrop.state.moon, null, { timeout: 20000 });
  await page.waitForTimeout(3000);
  assert.equal(await page.evaluate(() => window.LunarDrop.state.moon.phase), 'shattering');
  await page.screenshot({ path: path.join(__dirname, '..', 'test-results', 'shatter.png') });
  assert.deepEqual(errors.map(String), []);
});

test('the broken Moon locks the controls and offers Rebuild, which restores it so a car can drop again', async () => {
  // continues from the shattered Moon above
  assert.equal(await page.isVisible('#drop'), false);
  assert.equal(await page.isVisible('#rebuild'), true);
  assert.equal(await page.isEnabled('#rebuild'), true);
  assert.equal(await page.isEnabled('#reset'), false);
  assert.equal(await page.evaluate(() => document.activeElement && document.activeElement.id), 'rebuild');
  await page.click('#rebuild');
  await page.waitForFunction(() => window.LunarDrop.state.moon === null, null, { timeout: 10000 });
  assert.equal(await page.isVisible('#drop'), true);
  assert.equal(await page.isVisible('#rebuild'), false);
  assert.equal(await page.evaluate(() => document.activeElement && document.activeElement.id), 'drop');
  assert.match(await page.textContent('#live'), /The Moon is whole again\./);
  await page.click('#picker [data-v=car]');
  await page.evaluate(() => { window.LunarDrop.state.height = 100; window.LunarDrop.refreshUI(); });
  await page.click('#drop');
  await page.waitForFunction(() => window.LunarDrop.state.craters.length === 1, null, { timeout: 15000 });
  assert.deepEqual(errors.map(String), []);
});
