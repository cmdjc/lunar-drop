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
