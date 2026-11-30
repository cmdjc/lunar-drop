'use strict';
// Headless harness: runs the inline <script> of index.html in node:vm with
// minimal DOM/canvas stubs, and exposes window.LunarDrop plus input helpers.
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const HTML_PATH = path.join(__dirname, '..', 'index.html');

function extractScript(html) {
  const m = html.match(/<script>([\s\S]*?)<\/script>/);
  if (!m) throw new Error('inline <script> not found in index.html');
  return m[1];
}

// 2D context that accepts any property and any method call.
function makeContext2D() {
  const props = {};
  const fns = {
    measureText: () => ({ width: 50 }),
    createLinearGradient: () => ({ addColorStop() {} }),
    createRadialGradient: () => ({ addColorStop() {} }),
    createConicGradient: () => ({ addColorStop() {} }),
    createPattern: () => ({}),
    getImageData: () => ({ data: new Uint8ClampedArray(4) }),
    isPointInPath: () => false,
    getTransform: () => ({ a: 1, b: 0, c: 0, d: 1, e: 0, f: 0 }),
  };
  const noop = () => {};
  return new Proxy(props, {
    get(t, k) {
      if (k in fns) return fns[k];
      if (k in t) return t[k];
      if (typeof k === 'symbol') return undefined;
      return noop;
    },
    set(t, k, v) { t[k] = v; return true; },
  });
}

function makeElement(tag = 'div', id) {
  const listeners = {};
  const attrs = {};
  const classes = new Set();
  const qsCache = {};
  const qsaCache = {};
  let ctx = null;
  let className = '';
  const el = {
    id, tagName: String(tag).toUpperCase(), type: '',
    textContent: '', innerHTML: '', hidden: false, disabled: false,
    value: '', checked: false, tabIndex: 0, width: 0, height: 0,
    dataset: {}, style: {}, children: [], parentNode: null,
    get className() { return className; },
    set className(v) { className = String(v); classes.clear(); className.split(/\s+/).filter(Boolean).forEach(c => classes.add(c)); },
    classList: {
      add: (...c) => c.forEach(x => classes.add(x)),
      remove: (...c) => c.forEach(x => classes.delete(x)),
      toggle: (c, force) => {
        const on = force === undefined ? !classes.has(c) : !!force;
        on ? classes.add(c) : classes.delete(c);
        return on;
      },
      contains: c => classes.has(c),
    },
    setAttribute(k, v) { attrs[k] = String(v); },
    getAttribute(k) { return k in attrs ? attrs[k] : null; },
    removeAttribute(k) { delete attrs[k]; },
    hasAttribute(k) { return k in attrs; },
    appendChild(c) { el.children.push(c); c.parentNode = el; return c; },
    prepend(c) { el.children.unshift(c); c.parentNode = el; },
    remove() {
      const p = el.parentNode; if (!p) return;
      const i = p.children.indexOf(el); if (i >= 0) p.children.splice(i, 1);
      el.parentNode = null;
    },
    get firstChild() { return el.children[0] || null; },
    get lastChild() { return el.children[el.children.length - 1] || null; },
    addEventListener(type, fn) { (listeners[type] ||= []).push(fn); },
    removeEventListener(type, fn) { const a = listeners[type]; if (a) { const i = a.indexOf(fn); if (i >= 0) a.splice(i, 1); } },
    dispatch(type, ev = {}) { for (const fn of (listeners[type] || []).slice()) fn(Object.assign({ type, target: el, currentTarget: el, preventDefault() {}, stopPropagation() {} }, ev)); },
    listeners,
    querySelector(sel) {
      if (sel === '[role=radio]') return el.querySelectorAll(sel)[0] || null;
      return (qsCache[sel] ||= makeElement(sel.replace(/^[.#]/, '') || 'div'));
    },
    querySelectorAll(sel) {
      if (sel === '[role=radio]') return el.children.filter(c => c.getAttribute('role') === 'radio');
      return (qsaCache[sel] ||= Array.from({ length: 4 }, () => makeElement(sel)));
    },
    getBoundingClientRect: () => ({ x: 0, y: 0, left: 0, top: 0, right: 900, bottom: 600, width: 900, height: 600 }),
    getContext: () => (ctx ||= makeContext2D()),
    focus() {}, blur() {},
    closest() { return null; },
    contains(o) { return o === el || el.children.includes(o); },
  };
  return el;
}

function loadGame(opts = {}) {
  const { reducedMotion = false } = opts;
  const html = fs.readFileSync(HTML_PATH, 'utf8');
  const code = extractScript(html);

  const els = {};
  const getElementById = id => (els[id] ||= makeElement('div', id));
  const docListeners = {};
  let rafCb = null;
  let now = 0;

  class HTMLInputElement {}
  const windowObj = {
    devicePixelRatio: 1,
    addEventListener() {},
    removeEventListener() {},
  };
  const document = {
    getElementById,
    createElement: tag => makeElement(tag),
    addEventListener(type, fn) { (docListeners[type] ||= []).push(fn); },
    removeEventListener() {},
    body: makeElement('body'),
    fonts: null,
    activeElement: null,
  };
  const sandbox = {
    document,
    matchMedia: q => ({ matches: /reduced-motion/.test(q) ? !!reducedMotion : false, media: q, addEventListener() {}, removeEventListener() {}, addListener() {}, removeListener() {} }),
    getComputedStyle: () => ({ fontFamily: 'sans-serif', getPropertyValue: () => '' }),
    ResizeObserver: class { constructor(cb) { this.cb = cb; } observe() {} unobserve() {} disconnect() {} },
    HTMLInputElement,
    requestAnimationFrame: cb => { rafCb = cb; return 1; },
    cancelAnimationFrame() {},
    performance: { now: () => now },
    console,
  };
  const context = vm.createContext(sandbox);
  // `window` is the global object, as in a browser, so window.LunarDrop lands on the context.
  Object.assign(context, windowObj, { window: context });
  vm.runInContext(code, context, { filename: 'index.html' });

  const api = context.LunarDrop;
  if (!api) throw new Error('index.html did not expose window.LunarDrop');

  const FRAME = 1000 / 60;
  function step(seconds) {
    const n = Math.round(seconds * 60);
    for (let i = 0; i < n; i++) {
      now += FRAME;
      const cb = rafCb; rafCb = null;
      if (!cb) throw new Error('no requestAnimationFrame callback pending');
      cb(now);
    }
  }
  const click = id => getElementById(id).dispatch('click');
  const setRange = (id, value) => { const e = getElementById(id); e.value = String(value); e.dispatch('input'); };
  const key = k => { for (const fn of (docListeners.keydown || []).slice()) fn({ key: k, target: {}, preventDefault() {}, ctrlKey: false, metaKey: false, altKey: false }); };
  function pick(groupId, value) {
    const g = getElementById(groupId);
    const child = g.children.find(c => c.dataset.v === value);
    if (!child) throw new Error(`no option ${value} in ${groupId}`);
    g.dispatch('click', { target: { closest: () => child } });
  }

  return { api, els, step, click, setRange, key, pick };
}

module.exports = { loadGame };
