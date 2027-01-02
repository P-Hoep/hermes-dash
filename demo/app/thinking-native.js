// Native parent-document renderer for thinking animations.
// Runs each animation's existing self-contained JS against a real canvas without
// creating a sandboxed iframe, so loading tiles paint immediately on slow WebViews.

const activeAnimations = new Set();
let schedulerQueued = false;

function ensureScheduler() {
  if (schedulerQueued || !activeAnimations.size) return;
  schedulerQueued = true;
  window.requestAnimationFrame(schedulerTick);
}

function schedulerTick(ts) {
  schedulerQueued = false;
  for (const anim of Array.from(activeAnimations)) {
    if (!anim.tick(ts)) continue;
  }
  if (activeAnimations.size) ensureScheduler();
}

function canvasIdFromHtml(html) {
  const m = String(html || '').match(/<canvas[^>]*\bid\s*=\s*["']([^"']+)["']/i);
  return m ? m[1] : 'scene';
}

export function createNativeThinkingAnimation(code, data, { width = 320, height = 240, pixelated = false } = {}) {
  const js = typeof code === 'object' && code ? String(code.js || '') : '';
  const canvas = document.createElement('canvas');
  canvas.className = 'native-thinking-canvas';
  canvas.style.cssText =
    'position:absolute;inset:0;width:100%;height:100%;display:block;' +
    (pixelated ? 'image-rendering:pixelated;' : '');
  if (!js) return { element: canvas, destroy() {} };

  const canvasId = canvasIdFromHtml(code?.html);
  const env = {};
  const win = {};
  const doc = {};
  const listeners = new Map();
  const docListeners = new Map();
  const rafCallbacks = new Map();
  const timeoutIds = new Set();
  const intervalIds = new Set();
  let rafSeq = 0;
  let destroyed = false;
  let everConnected = false;
  let starting = false;

  const addListener = (map) => (type, fn) => {
    if (typeof fn !== 'function') return;
    const key = String(type || '');
    if (!map.has(key)) map.set(key, new Set());
    map.get(key).add(fn);
  };
  const removeListener = (map) => (type, fn) => {
    map.get(String(type || ''))?.delete(fn);
  };

  const envSetTimeout = (fn, delay, ...args) => {
    const id = window.setTimeout(() => {
      timeoutIds.delete(id);
      if (!destroyed && typeof fn === 'function') {
        try { fn(...args); } catch (err) { console.error('[thinking-native]', err); }
      }
    }, Number(delay) || 0);
    timeoutIds.add(id);
    return id;
  };
  const envClearTimeout = (id) => {
    timeoutIds.delete(id);
    window.clearTimeout(id);
  };
  const envSetInterval = (fn, delay, ...args) => {
    const id = window.setInterval(() => {
      if (!destroyed && typeof fn === 'function') {
        try { fn(...args); } catch (err) { console.error('[thinking-native]', err); }
      }
    }, Number(delay) || 0);
    intervalIds.add(id);
    return id;
  };
  const envClearInterval = (id) => {
    intervalIds.delete(id);
    window.clearInterval(id);
  };

  Object.assign(win, {
    innerWidth: Math.max(1, Math.round(width)),
    innerHeight: Math.max(1, Math.round(height)),
    devicePixelRatio: window.devicePixelRatio || 1,
    HERMES_DATA: data || {},
    addEventListener: addListener(listeners),
    removeEventListener: removeListener(listeners),
    dispatchEvent() {},
    setTimeout: envSetTimeout,
    clearTimeout: envClearTimeout,
    setInterval: envSetInterval,
    clearInterval: envClearInterval,
    getComputedStyle: () => ({ getPropertyValue: () => '' }),
  });

  const classListStub = { toggle() {}, add() {}, remove() {}, contains() { return false; } };
  const genericEl = () => ({
    style: {},
    classList: classListStub,
    appendChild(child) { return child; },
    setAttribute() {},
    addEventListener() {},
    removeEventListener() {},
    textContent: '',
    innerHTML: '',
  });
  Object.assign(doc, {
    hidden: false,
    visibilityState: 'visible',
    body: { classList: classListStub, style: {}, innerText: '', appendChild(c) { return c; } },
    head: { appendChild(c) { return c; } },
    documentElement: { classList: classListStub, style: {} },
    getElementById(id) { return id === canvasId ? canvas : null; },
    querySelector() { return null; },
    querySelectorAll() { return []; },
    addEventListener: addListener(docListeners),
    removeEventListener: removeListener(docListeners),
    createElement(tag) {
      const name = String(tag || '').toLowerCase();
      if (name === 'canvas') return document.createElement('canvas');
      return genericEl();
    },
    createTextNode(t) { return { textContent: String(t) }; },
  });

  const requestAnimationFrameBound = (cb) => {
    if (destroyed || typeof cb !== 'function') return 0;
    const id = ++rafSeq;
    rafCallbacks.set(id, cb);
    ensureScheduler();
    return id;
  };
  const cancelAnimationFrameBound = (id) => {
    rafCallbacks.delete(id);
  };
  win.requestAnimationFrame = requestAnimationFrameBound;
  win.cancelAnimationFrame = cancelAnimationFrameBound;

  Object.assign(env, {
    window: win,
    document: doc,
    innerWidth: win.innerWidth,
    innerHeight: win.innerHeight,
    devicePixelRatio: win.devicePixelRatio,
    addEventListener: win.addEventListener,
    removeEventListener: win.removeEventListener,
    setTimeout: envSetTimeout,
    clearTimeout: envClearTimeout,
    setInterval: envSetInterval,
    clearInterval: envClearInterval,
    requestAnimationFrame: requestAnimationFrameBound,
    cancelAnimationFrame: cancelAnimationFrameBound,
  });

  const applySize = (w, h) => {
    if (destroyed) return;
    const nw = Math.max(1, Math.round(w || 0));
    const nh = Math.max(1, Math.round(h || 0));
    if (nw === env.innerWidth && nh === env.innerHeight) return;
    env.innerWidth = win.innerWidth = nw;
    env.innerHeight = win.innerHeight = nh;
    for (const fn of Array.from(listeners.get('resize') || [])) {
      try { fn({ type: 'resize' }); } catch (err) { console.error('[thinking-native]', err); }
    }
  };

  let ro = null;
  if (typeof ResizeObserver !== 'undefined') {
    ro = new ResizeObserver(() => {
      if (destroyed) return;
      const rect = canvas.getBoundingClientRect();
      applySize(rect.width, rect.height);
    });
    ro.observe(canvas);
  }

  const anim = {
    element: canvas,
    get destroyed() { return destroyed; },
    tick(ts) {
      if (destroyed) return false;
      if (canvas.isConnected) everConnected = true;
      else if (everConnected || starting) {
        anim.destroy();
        return false;
      }
      if (!rafCallbacks.size) return true;
      const pending = Array.from(rafCallbacks.entries());
      rafCallbacks.clear();
      for (const [, cb] of pending) {
        if (destroyed) break;
        try {
          cb(ts);
        } catch (err) {
          console.error('[thinking-native]', err);
          anim.destroy();
          return false;
        }
      }
      return !destroyed;
    },
    update(nextData) {
      if (destroyed) return;
      const d = nextData || {};
      win.HERMES_DATA = d;
      env.HERMES_DATA = d;
      for (const fn of Array.from(listeners.get('hermes:data') || [])) {
        try {
          fn({ type: 'hermes:data', detail: d });
        } catch (err) {
          console.error('[thinking-native]', err);
        }
      }
    },
    destroy() {
      if (destroyed) return;
      destroyed = true;
      activeAnimations.delete(anim);
      ro?.disconnect();
      ro = null;
      for (const id of timeoutIds) window.clearTimeout(id);
      timeoutIds.clear();
      for (const id of intervalIds) window.clearInterval(id);
      intervalIds.clear();
      rafCallbacks.clear();
      listeners.clear();
      docListeners.clear();
    },
  };

  activeAnimations.add(anim);
  starting = true;
  try {
    const runner = new Function('__env', `with(__env){\n${js}\n}`);
    runner(env);
  } catch (err) {
    console.error('[thinking-native]', err);
    anim.destroy();
  } finally {
    starting = false;
  }
  return anim;
}
