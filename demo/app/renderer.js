import { createTileMotion } from './tile-motion.js';
import {options as thinkingOptions, switchboard} from './thinking.js?v=2';
import life from './life.js?v=30';
import { createNativeThinkingAnimation } from './thinking-native.js?v=1';
// Hermes Display Web Renderer — real-time, composable, sandboxed visual surface
import { initDisplayControls, applyLocalVisualFilters } from './controls.js?v=36';
import { buildAsciiTileOverrideCss, getAsciiPalette } from './asciifin-ui.js?v=2';

const appRoot = document.getElementById('app-root');
const bgImageLayer = document.getElementById('bg-image-layer');
const ambientOverlay = document.getElementById('ambient-overlay');
const ambientClockEl = document.getElementById('ambient-clock');
const ambientDateEl = document.getElementById('ambient-date');
const ambientTitleEl = document.getElementById('ambient-title');
const ambientSubtitleEl = document.getElementById('ambient-subtitle');
const ambientOrbEl = document.getElementById('ambient-orb');
const sceneStage = document.getElementById('scene-stage');
const overlayStage = document.getElementById('overlay-stage');
const avatarLayer = document.getElementById('avatar-layer');
const notifLayer = document.getElementById('notification-layer');
const effectsCanvas = document.getElementById('effects-canvas');
const effectsCtx = effectsCanvas.getContext('2d');
const effectBanner = document.getElementById('effect-banner');
const statusPill = document.getElementById('status-pill');
const statusText = document.getElementById('status-text');

const isCaptureMode = new URLSearchParams(window.location.search).get('capture') === '1';
if (isCaptureMode) {
  statusPill.style.display = 'none';
}

let state = null;
const elementNodes = new Map();
const sandboxFrames = new Map();
const nativeThinkingTiles = new Map();
const activeTimers = new Set();
const activeObservers = new Set();

// ---------- Audio Synthesizer (zero external assets) ----------
let audioCtx = null;
function getAudioCtx() {
  if (!audioCtx) {
    const Ctx = window.AudioContext || window.webkitAudioContext;
    if (Ctx) audioCtx = new Ctx();
  }
  if (audioCtx && audioCtx.state === 'suspended') {
    audioCtx.resume().catch(() => {});
  }
  return audioCtx;
}

function playSound(name) {
  if (!name || name === 'none' || isCaptureMode) return;
  const ctx = getAudioCtx();
  if (!ctx) return;
  const now = ctx.currentTime;
  const playTone = (freq, start, dur, type = 'sine', gainVal = 0.14) => {
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, start);
    gain.gain.setValueAtTime(0.001, start);
    gain.gain.exponentialRampToValueAtTime(gainVal, start + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.0001, start + dur);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(start);
    osc.stop(start + dur + 0.02);
  };
  if (name === 'chime') {
    playTone(587.33, now, 0.35);
    playTone(880, now + 0.1, 0.45);
  } else if (name === 'fanfare') {
    [523.25, 659.25, 783.99, 1046.5].forEach((f, i) => playTone(f, now + i * 0.09, 0.42, 'triangle', 0.16));
  } else if (name === 'pop') {
    playTone(440, now, 0.12, 'sine', 0.15);
    playTone(720, now + 0.04, 0.1, 'sine', 0.12);
  } else if (name === 'alert') {
    playTone(880, now, 0.16, 'square', 0.09);
    playTone(660, now + 0.18, 0.22, 'square', 0.09);
  } else if (name === 'bell') {
    playTone(1046.5, now, 0.7, 'sine', 0.16);
    playTone(1568, now, 0.4, 'sine', 0.07);
  } else if (name === 'whoosh') {
    playTone(220, now, 0.25, 'sine', 0.08);
  }
}

function speakText(text) {
  if (!text || isCaptureMode || !('speechSynthesis' in window)) return;
  try {
    window.speechSynthesis.cancel();
    const u = new SpeechSynthesisUtterance(String(text));
    u.rate = 1.02;
    window.speechSynthesis.speak(u);
  } catch {
    // ignore
  }
}

// ---------- Helpers & Template Interpolation ----------
function escHtml(s) {
  return String(s ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function lookupPath(obj, pathStr) {
  if (!obj || !pathStr) return undefined;
  return String(pathStr)
    .split('.')
    .reduce((acc, part) => (acc && acc[part] !== undefined ? acc[part] : undefined), obj);
}

function interpolateText(str) {
  if (typeof str !== 'string') return str;
  const data = state?.data || {};
  return str.replace(/\{\{\s*data\.([a-zA-Z0-9_.-]+)\s*\}\}/g, (_m, p) => {
    const v = lookupPath(data, p);
    return v === undefined || v === null ? '' : String(v);
  });
}

function resolveBoundContent(el) {
  if (el.dataKey && state?.data && state.data[el.dataKey] !== undefined) {
    const bound = state.data[el.dataKey];
    if (el.content && typeof el.content === 'object' && !Array.isArray(el.content) && bound && typeof bound === 'object' && !Array.isArray(bound)) {
      return { ...el.content, ...bound };
    }
    return bound;
  }
  return el.content;
}

function renderMarkdownSafe(md) {
  const src = interpolateText(String(md ?? ''));
  const lines = src.split(/\r?\n/);
  let html = '';
  let inList = false;
  let inCode = false;
  let codeBuf = [];

  const inline = (line) =>
    escHtml(line)
      .replace(/`([^`]+)`/g, '<code>$1</code>')
      .replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>')
      .replace(/\*([^*]+)\*/g, '<em>$1</em>');

  for (const rawLine of lines) {
    if (rawLine.trim().startsWith('```')) {
      if (inCode) {
        html += `<pre><code>${escHtml(codeBuf.join('\n'))}</code></pre>`;
        codeBuf = [];
        inCode = false;
      } else {
        if (inList) { html += '</ul>'; inList = false; }
        inCode = true;
      }
      continue;
    }
    if (inCode) {
      codeBuf.push(rawLine);
      continue;
    }
    const line = rawLine.trim();
    if (!line) {
      if (inList) { html += '</ul>'; inList = false; }
      continue;
    }
    if (line.startsWith('### ')) {
      if (inList) { html += '</ul>'; inList = false; }
      html += `<h3>${inline(line.slice(4))}</h3>`;
    } else if (line.startsWith('## ')) {
      if (inList) { html += '</ul>'; inList = false; }
      html += `<h2>${inline(line.slice(3))}</h2>`;
    } else if (line.startsWith('# ')) {
      if (inList) { html += '</ul>'; inList = false; }
      html += `<h1>${inline(line.slice(2))}</h1>`;
    } else if (line.startsWith('> ')) {
      if (inList) { html += '</ul>'; inList = false; }
      html += `<blockquote>${inline(line.slice(2))}</blockquote>`;
    } else if (/^[-*•]\s+/.test(line)) {
      if (!inList) { html += '<ul>'; inList = true; }
      html += `<li>${inline(line.replace(/^[-*•]\s+/, ''))}</li>`;
    } else {
      if (inList) { html += '</ul>'; inList = false; }
      html += `<p>${inline(line)}</p>`;
    }
  }
  if (inList) html += '</ul>';
  if (inCode) html += `<pre><code>${escHtml(codeBuf.join('\n'))}</code></pre>`;
  return html;
}

// ---------- Canvas Chart Renderer ----------
function drawChart(canvas, payload, props = {}) {
  const rect = canvas.getBoundingClientRect();
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  const w = Math.max(240, Math.floor(rect.width || 600));
  const h = Math.max(180, Math.floor(rect.height || 340));
  canvas.width = w * dpr;
  canvas.height = h * dpr;
  const ctx = canvas.getContext('2d');
  ctx.scale(dpr, dpr);
  ctx.clearRect(0, 0, w, h);

  const dataObj = typeof payload === 'object' && payload ? payload : {};
  const chartType = (props.chartType || dataObj.chartType || dataObj.type || 'bar').toLowerCase();
  const isAscii = document.documentElement.classList.contains('ascii-ui');
  const asciiPal = isAscii ? getAsciiPalette(document.documentElement.dataset.asciiTheme) : null;
  const palette = asciiPal ? asciiPal.chart : ['#7c5cff', '#22d3ee', '#34d399', '#fbbf24', '#fb7185', '#a78bfa'];
  const chartFont = isAscii ? '"JetBrains Mono", ui-monospace, Menlo, monospace' : '-apple-system, sans-serif';
  const chartText = asciiPal ? asciiPal.text : '#f8fafc';
  const chartMuted = asciiPal ? asciiPal.dim : '#94a3b8';
  const chartGrid = asciiPal ? asciiPal.border : 'rgba(148,163,184,0.16)';
  const chartBg = asciiPal ? asciiPal.panel : '#0f1424';

  if (chartType === 'gauge') {
    const val = Number(dataObj.value ?? 0);
    const max = Number(dataObj.max ?? 100) || 100;
    const pct = Math.max(0, Math.min(1, val / max));
    const cx = w / 2;
    const cy = h * 0.6;
    const r = Math.min(w, h) * 0.36;
    ctx.lineWidth = Math.max(16, r * 0.16);
    ctx.lineCap = 'round';
    ctx.strokeStyle = 'rgba(255,255,255,0.1)';
    ctx.beginPath();
    ctx.arc(cx, cy, r, Math.PI * 0.8, Math.PI * 2.2);
    ctx.stroke();

    const grad = ctx.createLinearGradient(cx - r, cy, cx + r, cy);
    grad.addColorStop(0, palette[0]);
    grad.addColorStop(1, palette[1]);
    ctx.strokeStyle = grad;
    ctx.beginPath();
    ctx.arc(cx, cy, r, Math.PI * 0.8, Math.PI * 0.8 + Math.PI * 1.4 * pct);
    ctx.stroke();

    ctx.fillStyle = chartText;
    ctx.font = `700 ${Math.round(r * 0.42)}px ${chartFont}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(dataObj.displayValue ?? `${Math.round(pct * 100)}%`, cx, cy - 4);
    if (dataObj.label) {
      ctx.fillStyle = chartMuted;
      ctx.font = `500 ${Math.round(r * 0.18)}px ${chartFont}`;
      ctx.fillText(String(dataObj.label), cx, cy + r * 0.38);
    }
    return;
  }

  let labels = Array.isArray(dataObj.labels) ? dataObj.labels : [];
  let series = Array.isArray(dataObj.series)
    ? dataObj.series
    : Array.isArray(dataObj.values)
      ? [{ name: dataObj.label || 'Value', values: dataObj.values }]
      : Array.isArray(payload)
        ? [{ name: 'Value', values: payload }]
        : [];

  if (series.length === 0) return;

  if (chartType === 'pie' || chartType === 'donut') {
    const vals = series[0].values || [];
    const total = vals.reduce((a, b) => a + Math.max(0, Number(b) || 0), 0) || 1;
    const cx = w * 0.38;
    const cy = h * 0.5;
    const r = Math.min(w * 0.3, h * 0.4);
    let start = -Math.PI / 2;
    vals.forEach((v, i) => {
      const slice = (Math.max(0, Number(v) || 0) / total) * Math.PI * 2;
      ctx.fillStyle = palette[i % palette.length];
      ctx.beginPath();
      ctx.moveTo(cx, cy);
      ctx.arc(cx, cy, r, start, start + slice);
      ctx.closePath();
      ctx.fill();
      start += slice;
    });
    if (chartType === 'donut') {
      ctx.fillStyle = chartBg;
      ctx.beginPath();
      ctx.arc(cx, cy, r * 0.56, 0, Math.PI * 2);
      ctx.fill();
    }
    // Legend
    const lx = w * 0.7;
    vals.forEach((v, i) => {
      const ly = h * 0.2 + i * 28;
      ctx.fillStyle = palette[i % palette.length];
      ctx.fillRect(lx, ly - 9, 12, 12);
      ctx.fillStyle = chartText;
      ctx.font = `500 14px ${chartFont}`;
      ctx.textAlign = 'left';
      ctx.fillText(`${labels[i] ?? `Item ${i + 1}`} (${v})`, lx + 20, ly + 2);
    });
    return;
  }

  const allVals = series.flatMap((s) => (s.values || []).map(Number)).filter(Number.isFinite);
  const maxVal = Math.max(...allVals, 1);
  const minVal = Math.min(...allVals, 0);
  const range = maxVal - minVal || 1;

  const padL = 52;
  const padR = 24;
  const padT = 24;
  const padB = 40;
  const plotW = w - padL - padR;
  const plotH = h - padT - padB;

  // Grid lines
  ctx.strokeStyle = chartGrid;
  ctx.fillStyle = chartMuted;
  ctx.font = `500 12px ${chartFont}`;
  ctx.textAlign = 'right';
  for (let i = 0; i <= 4; i++) {
    const y = padT + (plotH * i) / 4;
    ctx.beginPath();
    ctx.moveTo(padL, y);
    ctx.lineTo(padL + plotW, y);
    ctx.stroke();
    const tickVal = maxVal - (range * i) / 4;
    ctx.fillText(Math.round(tickVal * 10) / 10, padL - 10, y + 4);
  }

  const count = Math.max(labels.length, ...series.map((s) => (s.values || []).length), 1);

  if (chartType === 'bar') {
    const groupW = plotW / count;
    const barW = Math.max(8, (groupW * 0.72) / series.length);
    series.forEach((s, si) => {
      ctx.fillStyle = s.color || palette[si % palette.length];
      (s.values || []).forEach((v, i) => {
        const val = Number(v) || 0;
        const bh = ((val - minVal) / range) * plotH;
        const x = padL + i * groupW + groupW * 0.14 + si * barW;
        const y = padT + plotH - bh;
        ctx.beginPath();
        ctx.roundRect?.(x, y, barW - 3, Math.max(2, bh), [6, 6, 0, 0]);
        ctx.fill();
      });
    });
  } else {
    series.forEach((s, si) => {
      const color = s.color || palette[si % palette.length];
      const vals = s.values || [];
      ctx.strokeStyle = color;
      ctx.lineWidth = 3;
      ctx.beginPath();
      const pts = vals.map((v, i) => {
        const x = padL + (count > 1 ? (plotW * i) / (count - 1) : plotW / 2);
        const y = padT + plotH - (((Number(v) || 0) - minVal) / range) * plotH;
        return [x, y];
      });
      pts.forEach(([x, y], i) => (i === 0 ? ctx.moveTo(x, y) : ctx.lineTo(x, y)));
      ctx.stroke();

      if (chartType === 'area' && pts.length > 1) {
        const grad = ctx.createLinearGradient(0, padT, 0, padT + plotH);
        grad.addColorStop(0, `${color}55`);
        grad.addColorStop(1, `${color}00`);
        ctx.fillStyle = grad;
        ctx.lineTo(pts[pts.length - 1][0], padT + plotH);
        ctx.lineTo(pts[0][0], padT + plotH);
        ctx.closePath();
        ctx.fill();
      }
      ctx.fillStyle = color;
      pts.forEach(([x, y]) => {
        ctx.beginPath();
        ctx.arc(x, y, 4.5, 0, Math.PI * 2);
        ctx.fill();
      });
    });
  }

  // X labels
  ctx.fillStyle = chartMuted;
  ctx.textAlign = 'center';
  labels.forEach((lbl, i) => {
    const x =
      chartType === 'bar'
        ? padL + (i + 0.5) * (plotW / count)
        : padL + (count > 1 ? (plotW * i) / (count - 1) : plotW / 2);
    ctx.fillText(String(lbl).slice(0, 14), x, h - 14);
  });
}

function absolutizeAssetUrls(val) {
  if (typeof val === 'string') {
    if (val.startsWith('/assets/')) return `${window.location.origin}${val}`;
    return val;
  }
  if (Array.isArray(val)) return val.map(absolutizeAssetUrls);
  if (val && typeof val === 'object') {
    const out = {};
    for (const [k, v] of Object.entries(val)) out[k] = absolutizeAssetUrls(v);
    return out;
  }
  return val;
}

// ---------- Sandboxed HTML Builder ----------
function buildSandboxedSrcdoc(content, initialData) {
  const html = typeof content === 'string' ? content : String(content?.html || '');
  const css = typeof content === 'object' && content ? String(content.css || '') : '';
  const js = typeof content === 'object' && content ? String(content.js || '') : '';
  const monitor = `<script>
    let _tileFailed = false;
    const reportTileFailure = () => {
      if (_tileFailed) return;
      _tileFailed = true;
      parent.postMessage({type:'hermes:tile-failed'}, '*');
    };
    const hasVisibleVisual = () => {
      if ((document.body?.innerText || '').trim().length > 0) return true;
      for (const m of document.querySelectorAll('img')) {
        if (m.complete && m.naturalWidth > 0 && getComputedStyle(m).display !== 'none') return true;
      }
      for (const v of document.querySelectorAll('video')) {
        if (v.readyState >= 2 && getComputedStyle(v).display !== 'none') return true;
      }
      for (const c of document.querySelectorAll('canvas')) {
        if (c.width > 0 && c.height > 0 && getComputedStyle(c).display !== 'none') return true;
      }
      for (const s of document.querySelectorAll('svg')) {
        if (s.childElementCount > 0 && getComputedStyle(s).display !== 'none') return true;
      }
      if (typeof document.getAnimations === 'function' && document.getAnimations().length > 0) return true;
      return false;
    };
    let _blankTimer = null;
    const scheduleBlankCheck = (delay = 4500, allowRetry = true) => {
      clearTimeout(_blankTimer);
      _blankTimer = setTimeout(() => {
        if (_tileFailed || hasVisibleVisual()) return;
        const stillLoadingMedia = [...document.querySelectorAll('img,video')].some(m =>
          m.tagName === 'IMG' ? (m.getAttribute('src') && !m.complete) : (m.getAttribute('src') && m.networkState === 2)
        );
        if (stillLoadingMedia && allowRetry) {
          scheduleBlankCheck(4000, false);
          return;
        }
        reportTileFailure();
      }, delay);
    };
    window.addEventListener('load', () => scheduleBlankCheck(4500, true));
    window.addEventListener('hermes:data', () => { _tileFailed = false; scheduleBlankCheck(4500, true); });
    window.addEventListener('error', e => {
      if (e instanceof ErrorEvent) reportTileFailure();
      else if (e.target?.matches?.('img,video,audio')) {
        setTimeout(() => {
          const media = [...document.querySelectorAll('img,video,audio')];
          if (media.includes(e.target) && !media.some(m => m.naturalWidth || m.readyState >= 2) &&
              !document.body.innerText.trim()) reportTileFailure();
        }, 500);
      }
    }, true);
    window.addEventListener('unhandledrejection', reportTileFailure);
  </script>`;
  const safeDataJson = JSON.stringify(absolutizeAssetUrls(initialData || {})).replace(/</g, '\\u003c');
  const initialClientUiCss = String(initialData?.__theme?.tileOverrideCss || '').replace(/<\/style>/gi, '<\\/style>');
  const syncClientUiJs = `function __syncClientUiCss(d){var css=String((d&&d.__theme&&d.__theme.tileOverrideCss)||'');var el=document.getElementById('hermes-client-ui-css');if(!el){el=document.createElement('style');el.id='hermes-client-ui-css';(document.head||document.documentElement).appendChild(el);}if(el.textContent!==css)el.textContent=css;}`;

  // Strict CSP blocks connections back to privileged APIs while allowing self-contained canvas/SVG/JS/inline styles
  const csp =
    "default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; img-src https: http: data: blob:; font-src https: data:; media-src https: http: data: blob:;";

  if (/<!doctype\s+html|<html[\s>]/i.test(html)) {
    return html.replace(
      /<head([^>]*)>/i,
      `<head$1><meta http-equiv="Content-Security-Policy" content="${csp}"><style>${css}</style><style id="hermes-client-ui-css">${initialClientUiCss}</style>${monitor}<script>${syncClientUiJs}window.HERMES_DATA=${safeDataJson};__syncClientUiCss(window.HERMES_DATA);window.addEventListener('message',e=>{if(e.data&&e.data.type==='hermes:data'){window.HERMES_DATA=e.data.data||{};__syncClientUiCss(window.HERMES_DATA);window.dispatchEvent(new CustomEvent('hermes:data',{detail:window.HERMES_DATA}));}});</script>`
    );
  }

  return `<!doctype html>
<html>
<head>
<meta charset="utf-8">
<meta http-equiv="Content-Security-Policy" content="${csp}">
<style>
  * { box-sizing: border-box; }
  html, body { margin: 0; padding: 0; width: 100%; height: 100%; overflow: hidden; background: transparent; color: #f8fafc; font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif; }
  ${css}
</style>
<style id="hermes-client-ui-css">${initialClientUiCss}</style>
</head>
<body>
${monitor}
${html}
<script>
  ${syncClientUiJs}
  window.HERMES_DATA = ${safeDataJson};
  __syncClientUiCss(window.HERMES_DATA);
  window.addEventListener('message', function(e) {
    if (e.data && e.data.type === 'hermes:data') {
      window.HERMES_DATA = e.data.data || {};
      __syncClientUiCss(window.HERMES_DATA);
      window.dispatchEvent(new CustomEvent('hermes:data', { detail: window.HERMES_DATA }));
    }
  });
  try {
    ${js}
  } catch (err) {
    console.error('[hermes-sandbox]', err);
    reportTileFailure();
  }
</script>
</body>
</html>`;
}

// ---------- Element DOM Builder ----------
// ---------- Theme & Day/Night Mode Engine ----------
function resolveEffectiveMode(themeObj) {
  const mode = themeObj?.mode || 'dark';
  if (mode === 'light') return 'light';
  if (mode === 'dark') return 'dark';
  // auto: Day 7:00 AM - 6:59 PM local time, Night 7:00 PM - 6:59 AM
  const hr = new Date().getHours();
  return hr >= 7 && hr < 19 ? 'light' : 'dark';
}

let displayControls = null;
const tileMotion = createTileMotion(sceneStage, () => thinkingScreen?.active || displayControls?.isAnyModalOpen());

let animationColors;
function getThemeContext() {
  const t = state?.theme || { palette: 'metro', mode: 'dark', colorFilter: 'none', tileRadius: 0, tileGap: 8, liveFlip: true };
  const local = displayControls ? displayControls.getLocalPrefs() : null;
  const effectiveSource =
    local && local.modeOverride && local.modeOverride !== 'global'
      ? { ...t, mode: local.modeOverride }
      : t;
  const effectivePalette =
    local && local.paletteOverride && local.paletteOverride !== 'global'
      ? local.paletteOverride
      : (t.palette || 'metro');
  const effectiveColorFilter =
    local && local.colorFilter && local.colorFilter !== 'global'
      ? local.colorFilter
      : (t.colorFilter || 'none');
  const asciiUi = Boolean(local?.asciiUi);
  const asciiTheme = local?.asciiTheme || 'phosphor';
  const asciiScanlines = local?.asciiScanlines !== false;
  const effectiveMode = asciiUi ? 'dark' : resolveEffectiveMode(effectiveSource);
  const effectiveCustomCss = [t.customCss || '', local?.customCss || ''].filter(Boolean).join('\n');
  const tileOverrideCss = buildAsciiTileOverrideCss(asciiUi, asciiTheme);
  return {
    palette: effectivePalette,
    animationColors,
    mode: effectiveMode,
    colorFilter: effectiveColorFilter,
    customCss: effectiveCustomCss,
    asciiUi,
    asciiTheme,
    asciiScanlines,
    tileOverrideCss,
    requestedMode: effectiveSource.mode || 'dark',
    isDark: effectiveMode === 'dark',
    tileRadius: asciiUi ? 0 : (t.tileRadius ?? 0),
    tileGap: t.tileGap ?? 8,
    accentColor: asciiUi ? null : (t.accentColor || null),
    liveFlip: t.liveFlip !== false,
  };
}

function syncCustomCssTags(globalCss, localCss) {
  const ensure = (id, css) => {
    let tag = document.getElementById(id);
    if (!tag) {
      tag = document.createElement('style');
      tag.id = id;
      document.head.appendChild(tag);
    }
    if (tag.textContent !== css) tag.textContent = css;
  };
  ensure('hermes-global-custom-css', String(globalCss || ''));
  ensure('hermes-local-custom-css', String(localCss || ''));
}

function applyTheme(themeObj) {
  const ctx = getThemeContext();
  document.body.className = `palette-${ctx.palette} mode-${ctx.mode}`;
  document.documentElement.style.setProperty('--radius', `${ctx.tileRadius}px`);
  document.documentElement.style.setProperty('--tile-gap', `${ctx.tileGap}px`);
  if (ctx.accentColor) {
    document.documentElement.style.setProperty('--accent', ctx.accentColor);
  } else {
    document.documentElement.style.removeProperty('--accent');
  }
  const local = displayControls ? displayControls.getLocalPrefs() : null;
  applyLocalVisualFilters(local, themeObj || state?.theme);
  syncCustomCssTags((themeObj || state?.theme)?.customCss || '', local?.customCss || '');
  const css = getComputedStyle(document.body);
  animationColors = ['--bg','--accent','--accent2','--text'].map(key=>css.getPropertyValue(key).trim());
  if (ctx.accentColor) animationColors[1] = ctx.accentColor;
  syncThinkingScreen();
  for (const { node, el } of elementNodes.values()) {
    if (el.props?.loading || node.dataset.fallback) showLife(node, {loading:!!el.props?.loading});
    else if (el.type === 'html' || el.type === 'chart' || el.type === 'diagram') queueTile(el.id);
  }
}

setInterval(() => {
  if (state?.theme?.mode === 'auto') applyTheme(state.theme);
}, 60000);

function applyShellStyles(shell, el, sceneLayout) {
  const s = el.style || {};
  const l = el.layout || {};
  const tileColor = s.tileColor || el.props?.tileColor || '';
  const colorPresets = new Set(['blue', 'teal', 'emerald', 'violet', 'magenta', 'amber', 'crimson', 'cyan', 'indigo', 'slate']);

  shell.className = `el-shell anim-${el.animation || 'fade-in'}`;
  if ((Number(l.colSpan) || 1) === 1 && (Number(l.rowSpan) || 1) === 1 && (sceneLayout === 'dashboard' || sceneLayout === 'grid')) {
    shell.classList.add('tile-tiny');
  }
  if (el.type === 'image' || el.type === 'gif' || el.type === 'video' || el.type === 'camera') {
    shell.classList.add('media-tile');
  } else if (el.type === 'html') {
    // HTML Live Tile artifacts are ALWAYS 100% full-bleed edge-to-edge with zero outer padding/header
    shell.classList.add('borderless');
  } else if (el.type === 'webpage' || s.borderless) {
    if (!el.title) {
      shell.classList.add('borderless');
    }
  }

  if (tileColor && el.type !== 'html') {
    if (colorPresets.has(tileColor.toLowerCase())) {
      shell.classList.add(`tile-color-${tileColor.toLowerCase()}`);
      if (tileColor.toLowerCase() !== 'slate') shell.classList.add('tile-colored');
    } else {
      shell.style.background = tileColor;
      shell.classList.add('tile-colored');
    }
  }

  if (el.overlay) shell.classList.add('overlay-item');
  if (sceneLayout === 'freeform') shell.classList.add('freeform-item');

  if (s.background) shell.style.background = s.background;
  if (s.color) shell.style.color = s.color;
  // Windows Live Tiles are strictly 0px sharp corners — never allow rounded outer shell overrides
  if (s.borderColor) shell.style.borderColor = s.borderColor;
  if (s.opacity !== undefined) shell.style.opacity = String(s.opacity);
  if (s.padding !== undefined && el.type !== 'html' && !shell.classList.contains('media-tile')) {
    shell.style.padding = `${s.padding}px`;
  }
  if (s.textAlign) shell.style.textAlign = s.textAlign;
  if (s.fontFamily) shell.style.fontFamily = s.fontFamily;
  if (el.zIndex !== undefined) shell.style.zIndex = String(el.zIndex);

  if (l.colSpan) shell.style.gridColumn = `span ${l.colSpan}`;
  if (l.rowSpan) shell.style.gridRow = `span ${l.rowSpan}`;

  if (sceneLayout === 'freeform' || el.overlay) {
    shell.style.left = `${l.x ?? (el.overlay ? 62 : 5)}%`;
    shell.style.top = `${l.y ?? (el.overlay ? 8 : 5)}%`;
    shell.style.width = `${l.width ?? (el.overlay ? 34 : 45)}%`;
    shell.style.height = `${l.height ?? (el.overlay ? 34 : 45)}%`;
  }
}

function renderElementBody(body, el) {
  body.innerHTML = '';
  const content = resolveBoundContent(el);
  const props = el.props || {};
  const style = el.style || {};

  switch (el.type) {
    case 'headline': {
      const wrap = document.createElement('div');
      wrap.className = 'el-headline-wrap';
      const h = document.createElement('div');
      h.className = 'el-headline-text';
      h.textContent = interpolateText(typeof content === 'string' ? content : el.title || '');
      wrap.appendChild(h);
      const subText = typeof content === 'object' && content?.subtitle ? content.subtitle : el.subtitle;
      if (subText) {
        const sub = document.createElement('div');
        sub.className = 'el-headline-sub';
        sub.textContent = interpolateText(String(subText));
        wrap.appendChild(sub);
      }
      body.appendChild(wrap);
      break;
    }

    case 'markdown':
    case 'text': {
      const div = document.createElement('div');
      div.className = 'el-markdown';
      if (style.fontSize) div.style.fontSize = typeof style.fontSize === 'number' ? `${style.fontSize}px` : style.fontSize;
      div.innerHTML = renderMarkdownSafe(typeof content === 'string' ? content : JSON.stringify(content ?? '', null, 2));
      body.appendChild(div);
      break;
    }

    case 'card': {
      const obj = typeof content === 'object' && content ? content : { body: content };
      const wrap = document.createElement('div');
      wrap.className = 'el-card-wrap';
      const top = document.createElement('div');
      top.className = 'el-card-top';
      if (obj.icon) {
        const ic = document.createElement('span');
        ic.className = 'el-card-icon';
        ic.textContent = String(obj.icon);
        top.appendChild(ic);
      }
      if (obj.value !== undefined && obj.value !== null) {
        const val = document.createElement('div');
        val.className = 'el-card-value';
        val.textContent = interpolateText(String(obj.value));
        if (style.accentColor) val.style.color = style.accentColor;
        top.appendChild(val);
      }
      if (top.childElementCount > 0) wrap.appendChild(top);

      if (obj.delta) {
        const d = document.createElement('div');
        const deltaStr = interpolateText(String(obj.delta));
        d.className = `el-card-delta ${deltaStr.startsWith('+') ? 'positive' : deltaStr.startsWith('-') ? 'negative' : ''}`;
        d.textContent = deltaStr;
        wrap.appendChild(d);
      }
      if (obj.body) {
        const p = document.createElement('div');
        p.className = 'el-card-body';
        p.innerHTML = renderMarkdownSafe(String(obj.body));
        wrap.appendChild(p);
      }
      body.appendChild(wrap);
      break;
    }

    case 'list': {
      const items = Array.isArray(content) ? content : Array.isArray(content?.items) ? content.items : [];
      const ul = document.createElement('ul');
      ul.className = 'el-list';
      for (const item of items) {
        const li = document.createElement('li');
        li.className = 'el-list-item';
        const obj = typeof item === 'object' && item ? item : { label: String(item) };
        const main = document.createElement('div');
        main.className = 'el-list-main';
        const lbl = document.createElement('div');
        lbl.className = 'el-list-label';
        lbl.textContent = interpolateText(String(obj.label || obj.title || obj.text || ''));
        main.appendChild(lbl);
        if (obj.subtitle || obj.detail) {
          const sub = document.createElement('div');
          sub.className = 'el-list-sub';
          sub.textContent = interpolateText(String(obj.subtitle || obj.detail));
          main.appendChild(sub);
        }
        li.appendChild(main);
        if (obj.badge || obj.value) {
          const b = document.createElement('span');
          b.className = 'el-list-badge';
          b.textContent = interpolateText(String(obj.badge || obj.value));
          li.appendChild(b);
        }
        ul.appendChild(li);
      }
      body.appendChild(ul);
      break;
    }

    case 'ticker': {
      const items = Array.isArray(content)
        ? content
        : typeof content === 'string'
          ? [content]
          : Array.isArray(content?.items)
            ? content.items
            : [];
      const wrap = document.createElement('div');
      wrap.className = 'el-ticker-wrap';
      const track = document.createElement('div');
      track.className = 'el-ticker-track';
      track.style.animationDuration = `${Number(props.speedSeconds) || 24}s`;
      const joined = items.map((x) => interpolateText(String(x))).join('   •   ');
      track.innerHTML = `<span>${escHtml(joined)}</span><span>${escHtml(joined)}</span>`;
      wrap.appendChild(track);
      body.appendChild(wrap);
      break;
    }

    case 'image':
    case 'gif':
    case 'camera': {
      const wrap = document.createElement('div');
      wrap.className = 'el-media-wrap';
      const img = document.createElement('img');
      img.src = el.url || (typeof content === 'string' ? content : content?.url || '');
      img.alt = el.title || 'Display media';
      if (style.objectFit) img.style.objectFit = style.objectFit;
      if (el.type === 'camera' && props.refreshSeconds) {
        const base = img.src;
        const handle = setInterval(() => {
          const sep = base.includes('?') ? '&' : '?';
          img.src = `${base}${sep}_t=${Date.now()}`;
        }, Math.max(1, Number(props.refreshSeconds)) * 1000);
        activeTimers.add(handle);
      }
      wrap.appendChild(img);
      body.appendChild(wrap);
      break;
    }

    case 'svg': {
      const wrap = document.createElement('div');
      wrap.className = 'el-media-wrap';
      if (el.url) {
        const img = document.createElement('img');
        img.src = el.url;
        wrap.appendChild(img);
      } else {
        // Render inline SVG safely inside sandboxed img data URL to avoid script execution in main origin
        const svgStr = typeof content === 'string' ? content : content?.svg || '';
        const img = document.createElement('img');
        img.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svgStr)}`;
        wrap.appendChild(img);
      }
      body.appendChild(wrap);
      break;
    }

    case 'video':
    case 'stream': {
      const wrap = document.createElement('div');
      wrap.className = 'el-media-wrap';
      const video = document.createElement('video');
      video.src = el.url || content?.url || '';
      video.autoplay = props.autoplay !== false;
      video.loop = props.loop !== false;
      video.muted = props.muted !== undefined ? Boolean(props.muted) : false;
      video.playsInline = true;
      video.controls = Boolean(props.controls);
      if (style.objectFit) video.style.objectFit = style.objectFit;
      video.play().catch(() => {
        video.muted = true;
        video.play().catch(() => {});
      });
      wrap.appendChild(video);
      body.appendChild(wrap);
      break;
    }

    case 'audio': {
      const wrap = document.createElement('div');
      wrap.className = 'el-timer-wrap';
      const icon = document.createElement('div');
      icon.style.fontSize = '4rem';
      icon.textContent = '♫';
      const audio = document.createElement('audio');
      audio.src = el.url || content?.url || '';
      audio.autoplay = props.autoplay !== false;
      audio.loop = Boolean(props.loop);
      audio.controls = true;
      wrap.append(icon, audio);
      body.appendChild(wrap);
      break;
    }

    case 'clock': {
      const wrap = document.createElement('div');
      wrap.className = 'el-timer-wrap';
      const digits = document.createElement('div');
      digits.className = 'el-timer-digits';
      const sub = document.createElement('div');
      sub.className = 'el-timer-sub';
      const tz = props.timezone || state?.ambient?.timezone || undefined;
      const tick = () => {
        const now = new Date();
        digits.textContent = now.toLocaleTimeString([], {
          hour: '2-digit',
          minute: '2-digit',
          second: props.showSeconds ? '2-digit' : undefined,
          timeZone: tz,
        });
        sub.textContent = now.toLocaleDateString([], {
          weekday: 'long',
          month: 'long',
          day: 'numeric',
          timeZone: tz,
        });
      };
      tick();
      activeTimers.add(setInterval(tick, 1000));
      wrap.append(digits, sub);
      body.appendChild(wrap);
      break;
    }

    case 'countdown': {
      const obj = typeof content === 'object' && content ? content : { seconds: Number(content) || 60 };
      const targetMs = obj.targetIso
        ? Date.parse(obj.targetIso)
        : Date.parse(el.createdAt || new Date().toISOString()) + (Number(obj.seconds) || 60) * 1000;
      const wrap = document.createElement('div');
      wrap.className = 'el-timer-wrap';
      const digits = document.createElement('div');
      digits.className = 'el-timer-digits';
      const sub = document.createElement('div');
      sub.className = 'el-timer-sub';
      sub.textContent = interpolateText(obj.label || el.subtitle || 'Countdown');
      const tick = () => {
        const rem = Math.max(0, Math.ceil((targetMs - Date.now()) / 1000));
        const hrs = Math.floor(rem / 3600);
        const mins = Math.floor((rem % 3600) / 60);
        const secs = rem % 60;
        digits.textContent =
          hrs > 0
            ? `${String(hrs).padStart(2, '0')}:${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`
            : `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
        if (rem === 0) digits.style.color = 'var(--success)';
      };
      tick();
      activeTimers.add(setInterval(tick, 500));
      wrap.append(digits, sub);
      body.appendChild(wrap);
      break;
    }

    case 'progress': {
      const obj = typeof content === 'object' && content ? content : { value: Number(content) || 0, max: 100 };
      const val = Number(obj.value ?? 0);
      const max = Number(obj.max ?? 100) || 100;
      const pct = Math.max(0, Math.min(100, (val / max) * 100));
      if (obj.variant === 'ring' || props.variant === 'ring') {
        const canvas = document.createElement('canvas');
        canvas.className = 'el-chart-canvas';
        body.appendChild(canvas);
        requestAnimationFrame(() => drawChart(canvas, { value: val, max, label: obj.label || el.subtitle }, { chartType: 'gauge' }));
      } else {
        const wrap = document.createElement('div');
        wrap.className = 'el-progress-wrap';
        const valEl = document.createElement('div');
        valEl.className = 'el-card-value';
        valEl.textContent = obj.displayValue || `${Math.round(pct)}%`;
        const track = document.createElement('div');
        track.className = 'el-progress-track';
        const fill = document.createElement('div');
        fill.className = 'el-progress-fill';
        fill.style.width = `${pct}%`;
        track.appendChild(fill);
        const lbl = document.createElement('div');
        lbl.className = 'el-card-body';
        lbl.textContent = interpolateText(obj.label || el.subtitle || '');
        wrap.append(valEl, track, lbl);
        body.appendChild(wrap);
      }
      break;
    }

    case 'chart': {
      const canvas = document.createElement('canvas');
      canvas.className = 'el-chart-canvas';
      body.appendChild(canvas);
      requestAnimationFrame(() => drawChart(canvas, content, props));
      break;
    }

    case 'table': {
      const obj = typeof content === 'object' && content ? content : {};
      const headers = Array.isArray(obj.headers) ? obj.headers : [];
      const rows = Array.isArray(obj.rows) ? obj.rows : [];
      const table = document.createElement('table');
      table.className = 'el-table';
      if (headers.length > 0) {
        const thead = document.createElement('thead');
        const tr = document.createElement('tr');
        for (const h of headers) {
          const th = document.createElement('th');
          th.textContent = interpolateText(String(h));
          tr.appendChild(th);
        }
        thead.appendChild(tr);
        table.appendChild(thead);
      }
      const tbody = document.createElement('tbody');
      for (const row of rows) {
        const tr = document.createElement('tr');
        const cells = Array.isArray(row) ? row : Object.values(row);
        for (const cell of cells) {
          const td = document.createElement('td');
          td.textContent = interpolateText(String(cell ?? ''));
          tr.appendChild(td);
        }
        tbody.appendChild(tr);
      }
      table.appendChild(tbody);
      body.appendChild(table);
      break;
    }

    case 'diagram': {
      if (typeof content === 'string' && content.trim().startsWith('<svg')) {
        const wrap = document.createElement('div');
        wrap.className = 'el-media-wrap';
        const img = document.createElement('img');
        img.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(content)}`;
        wrap.appendChild(img);
        body.appendChild(wrap);
      } else {
        const canvas = document.createElement('canvas');
        canvas.className = 'el-chart-canvas';
        body.appendChild(canvas);
        requestAnimationFrame(() => drawDiagram(canvas, content || {}));
      }
      break;
    }

    case 'map': {
      const obj = typeof content === 'object' && content ? content : {};
      const lat = Number(obj.lat ?? 44.9778);
      const lon = Number(obj.lon ?? -93.265);
      const zoom = Math.min(Math.max(Number(obj.zoom ?? 14), 3), 18);
      const layerMap = {
        street: 'World_Street_Map',
        topo: 'World_Topo_Map',
        satellite: 'World_Imagery',
        dark: 'Canvas/World_Dark_Gray_Base',
      };
      const layer = layerMap[String(obj.style || 'street').toLowerCase()] || layerMap.street;
      const wrap = document.createElement('div');
      wrap.style.cssText = 'position:relative;flex:1;width:100%;height:100%;border-radius:14px;overflow:hidden;background:#0f172a;';
      const grid = document.createElement('div');
      grid.style.cssText = 'position:absolute;inset:0;overflow:hidden;';
      const renderTiles = () => {
        grid.innerHTML = '';
        const n = Math.pow(2, zoom);
        const latRad = (lat * Math.PI) / 180;
        const xf = ((lon + 180) / 360) * n;
        const yf = ((1 - Math.log(Math.tan(latRad) + 1 / Math.cos(latRad)) / Math.PI) / 2) * n;
        const cx = Math.floor(xf), cy = Math.floor(yf);
        const offX = (xf - cx) * 256, offY = (yf - cy) * 256;
        const rect = wrap.getBoundingClientRect();
        const w = rect.width || 640, h = rect.height || 360;
        const rx = Math.min(4, Math.max(1, Math.ceil(w / 512) + 1));
        const ry = Math.min(3, Math.max(1, Math.ceil(h / 512) + 1));
        for (let dx = -rx; dx <= rx; dx++) {
          for (let dy = -ry; dy <= ry; dy++) {
            const tx = ((cx + dx) % n + n) % n;
            const ty = cy + dy;
            if (ty < 0 || ty >= n) continue;
            const im = document.createElement('img');
            im.style.cssText = `position:absolute;width:256px;height:256px;left:${Math.round(w / 2 - offX + dx * 256)}px;top:${Math.round(h / 2 - offY + dy * 256)}px;`;
            im.src = `https://server.arcgisonline.com/ArcGIS/rest/services/${layer}/MapServer/tile/${zoom}/${ty}/${tx}`;
            grid.appendChild(im);
          }
        }
      };
      const pin = document.createElement('div');
      pin.textContent = '📍';
      pin.style.cssText = 'position:absolute;left:50%;top:50%;transform:translate(-50%,-85%);font-size:38px;filter:drop-shadow(0 4px 10px rgba(0,0,0,0.75));pointer-events:none;z-index:2;';
      wrap.append(grid, pin);
      requestAnimationFrame(renderTiles);
      const ro = new ResizeObserver(renderTiles);
      ro.observe(wrap);

      if (obj.address || obj.label || obj.note) {
        const badge = document.createElement('div');
        badge.style.cssText =
          'position:absolute;left:18px;bottom:18px;max-width:min(540px,80%);padding:14px 18px;border-radius:16px;background:rgba(7,9,19,0.88);border:1px solid rgba(124,92,255,0.45);backdrop-filter:blur(16px);color:#f8fafc;box-shadow:0 16px 40px rgba(0,0,0,0.5);z-index:3;';
        badge.innerHTML = `
          <div style="font-size:1.15rem;font-weight:700;margin-bottom:4px;">📍 ${escHtml(interpolateText(obj.label || el.title || 'Location'))}</div>
          ${obj.address ? `<div style="font-size:0.95rem;color:#cbd5e1;line-height:1.35;">${escHtml(interpolateText(obj.address))}</div>` : ''}
          ${obj.note ? `<div style="font-size:0.9rem;color:#22d3ee;margin-top:4px;font-weight:600;">${escHtml(interpolateText(obj.note))}</div>` : ''}
          <div style="font-size:0.78rem;color:#64748b;margin-top:6px;font-variant-numeric:tabular-nums;">${lat.toFixed(5)}, ${lon.toFixed(5)} · Esri ArcGIS</div>
        `;
        wrap.appendChild(badge);
      }
      body.appendChild(wrap);
      break;
    }

    case 'webpage': {
      const iframe = document.createElement('iframe');
      iframe.className = 'el-sandbox-frame';
      iframe.setAttribute('sandbox', 'allow-scripts allow-forms allow-popups');
      iframe.setAttribute('referrerpolicy', 'no-referrer');
      iframe.src = el.url || content?.url || 'about:blank';
      body.appendChild(iframe);
      break;
    }

    case 'html': {
      const slug = el.props?.artifactSlug;
      const mergedData = tileData(el);
      if (slug && Object.prototype.hasOwnProperty.call(thinkingOptions, slug) && content && content.js) {
        const host = document.createElement('div');
        host.style.cssText = 'position:relative;flex:1;width:100%;height:100%;overflow:hidden;';
        const pixelated = String(slug).includes('pixel') || /image-rendering\s*:\s*pixelated/i.test(String(content.css || ''));
        const anim = createNativeThinkingAnimation(content, mergedData, {
          width: host.clientWidth || 320,
          height: host.clientHeight || 240,
          pixelated,
        });
        anim.element.style.position = 'absolute';
        anim.element.style.inset = '0';
        host.appendChild(anim.element);
        body.appendChild(host);
        nativeThinkingTiles.set(el.id, { anim, lastData: JSON.stringify(mergedData) });
        break;
      }
      const iframe = document.createElement('iframe');
      iframe.className = 'el-sandbox-frame';
      // Strictly isolated opaque origin: NO allow-same-origin -> cannot touch cookies, /mcp, or /api!
      iframe.setAttribute('sandbox', 'allow-scripts');
      iframe.setAttribute('referrerpolicy', 'no-referrer');
      iframe.lastData = JSON.stringify(mergedData);
      iframe.srcdoc = buildSandboxedSrcdoc(content, mergedData);
      sandboxFrames.set(el.id, iframe);

      // Smart virtual viewport scaling: artifacts designed for 1280x720+ scale cleanly
      // inside 2x2 / 3x2 / freeform panel tiles with ZERO text overlap or clipping!
      const host = document.createElement('div');
      host.style.cssText = 'position:relative;flex:1;width:100%;height:100%;overflow:hidden;';
      iframe.style.cssText = 'position:absolute;top:0;left:0;width:100%;height:100%;border:0;transform-origin:top left;';
      host.appendChild(iframe);
      body.appendChild(host);

      const fitFrame = () => {
        const cw = host.clientWidth || 0;
        const ch = host.clientHeight || 0;
        if (cw < 10 || ch < 10) return;
        const cssText = typeof content === 'object' && content ? String(content.css || '') : '';
        // Native Windows Live Tiles (vmin-responsive) render crisp at 100% native pixels!
        if (cssText.includes('vmin')) {
          iframe.style.width = '100%';
          iframe.style.height = '100%';
          iframe.style.transform = 'none';
          return;
        }
        const minVirtualW = 1280;
        const minVirtualH = 720;
        const scale = Math.min(1, cw / minVirtualW, ch / minVirtualH);
        if (scale < 0.995) {
          iframe.style.width = `${Math.ceil(cw / scale)}px`;
          iframe.style.height = `${Math.ceil(ch / scale)}px`;
          iframe.style.transform = `scale(${scale})`;
        } else {
          iframe.style.width = '100%';
          iframe.style.height = '100%';
          iframe.style.transform = 'none';
        }
      };
      fitFrame();
      if (typeof ResizeObserver !== 'undefined') {
        const ro = new ResizeObserver(fitFrame);
        ro.observe(host);
        iframe.tileObserver = ro;
        activeObservers.add(ro);
      }
      break;
    }

    default: {
      const pre = document.createElement('pre');
      pre.textContent = JSON.stringify(content ?? el, null, 2);
      body.appendChild(pre);
    }
  }
}

function drawDiagram(canvas, obj) {
  const rect = canvas.getBoundingClientRect();
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  const w = Math.max(300, Math.floor(rect.width || 600));
  const h = Math.max(200, Math.floor(rect.height || 340));
  canvas.width = w * dpr;
  canvas.height = h * dpr;
  const ctx = canvas.getContext('2d');
  ctx.scale(dpr, dpr);
  const nodes = Array.isArray(obj.nodes) ? obj.nodes : [];
  const edges = Array.isArray(obj.edges) ? obj.edges : [];
  if (nodes.length === 0) return;

  const isAscii = document.documentElement.classList.contains('ascii-ui');
  const asciiPal = isAscii ? getAsciiPalette(document.documentElement.dataset.asciiTheme) : null;
  const pos = new Map();
  const cols = Math.ceil(Math.sqrt(nodes.length));
  const rows = Math.ceil(nodes.length / cols);
  nodes.forEach((n, i) => {
    const col = i % cols;
    const row = Math.floor(i / cols);
    const x = n.x !== undefined ? (n.x / 100) * w : ((col + 0.5) / cols) * w;
    const y = n.y !== undefined ? (n.y / 100) * h : ((row + 0.5) / rows) * h;
    pos.set(n.id || String(i), {
      x,
      y,
      label: n.label || n.id || `Node ${i + 1}`,
      color: asciiPal ? asciiPal.primary : (n.color || '#7c5cff'),
    });
  });

  ctx.strokeStyle = asciiPal ? asciiPal.border : 'rgba(148,163,184,0.55)';
  ctx.lineWidth = 2.5;
  for (const e of edges) {
    const a = pos.get(e.from);
    const b = pos.get(e.to);
    if (!a || !b) continue;
    ctx.beginPath();
    ctx.moveTo(a.x, a.y);
    ctx.lineTo(b.x, b.y);
    ctx.stroke();
  }

  for (const node of pos.values()) {
    const bw = Math.min(180, Math.max(110, node.label.length * 10 + 28));
    const bh = 48;
    ctx.fillStyle = asciiPal ? asciiPal.panel : 'rgba(18,24,44,0.95)';
    ctx.strokeStyle = node.color;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.roundRect?.(node.x - bw / 2, node.y - bh / 2, bw, bh, asciiPal ? 2 : 12);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = asciiPal ? asciiPal.text : '#f8fafc';
    ctx.font = asciiPal ? '600 14px "JetBrains Mono", ui-monospace, Menlo, monospace' : '600 14px -apple-system, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(node.label, node.x, node.y);
  }
}

function attachHorizontalAutoScroll(el) {
  if (!el || el.dataset.hscrollBound === '1') return;
  el.dataset.hscrollBound = '1';
  let dir = 1;
  let pauseTicks = 24;
  const handle = setInterval(() => {
    const max = el.scrollWidth - el.clientWidth;
    if (max <= 4) return;
    if (pauseTicks > 0) {
      pauseTicks -= 1;
      return;
    }
    const next = el.scrollLeft + dir * 1.1;
    if (next >= max) {
      el.scrollLeft = max;
      dir = -1;
      pauseTicks = 26;
    } else if (next <= 0) {
      el.scrollLeft = 0;
      dir = 1;
      pauseTicks = 30;
    } else {
      el.scrollLeft = next;
    }
  }, 45);
  activeTimers.add(handle);
}

function attachAutoScroll(container) {
  if (!container) return;
  let dir = 1;
  let pauseTicks = 18;
  const handle = setInterval(() => {
    const max = container.scrollHeight - container.clientHeight;
    if (max <= 4) return;
    if (pauseTicks > 0) {
      pauseTicks -= 1;
      return;
    }
    const next = container.scrollTop + dir * 1.1;
    if (next >= max) {
      container.scrollTop = max;
      dir = -1;
      pauseTicks = 22;
    } else if (next <= 0) {
      container.scrollTop = 0;
      dir = 1;
      pauseTicks = 26;
    } else {
      container.scrollTop = next;
    }
  }, 45);
  activeTimers.add(handle);
  // Also horizontally auto-scroll any single-line list rows or wide labels inside this container
  setTimeout(() => {
    container.querySelectorAll('li, .el-row-label, .el-card-title, td').forEach((child) => {
      if (child.scrollWidth > child.clientWidth + 4) {
        child.style.overflowX = 'auto';
        child.style.scrollbarWidth = 'none';
        attachHorizontalAutoScroll(child);
      }
    });
  }, 350);
}

// Local substitute only. Keep the slot and its remote state intact so that
// a late Hermes fill or a successful feed retry can replace it in place.
function getThinkingSpec() {
  const t = state?.thinkingTile;
  if (t && t.code && typeof t.code === 'object') {
    return {
      slug: t.slug || 'live-cellular-automata',
      code: t.code,
      data: { ...(t.data || {}), __theme: getThemeContext() },
    };
  }
  return {
    slug: 'live-cellular-automata',
    code: life,
    data: { rule: 'life', palette: 'cyan', __theme: getThemeContext() },
  };
}

// Prepaint one full-size frame, then sleep until the server announces a query.
// Keep it in place: moving an iframe reloads the document on Fire TV.
let thinkingScreen;
function syncThinkingScreen() {
  const spec = state?.thinkingTile;
  if (!spec?.code || !Object.prototype.hasOwnProperty.call(thinkingOptions,spec.slug)) {
    thinkingScreen?.remove();
    thinkingScreen = null;
    return false;
  }
  const scene = state.scene;
  const active = !!scene?.transient && scene.elements?.length === 1 &&
    scene.elements[0].props?.slot === 'thinking_boot';
  const data = getThinkingSpec().data;
  const signature = JSON.stringify([spec.slug,spec.version,data]);
  if (spec.slug === 'thinking-switchboard') {
    if (thinkingScreen?.signature !== signature) {
      thinkingScreen?.remove();
      thinkingScreen = switchboard(data);
      thinkingScreen.id = 'thinking-screen';
      thinkingScreen.signature = signature;
      Object.assign(thinkingScreen.style, {position:'fixed',inset:'0',width:'100%',height:'100%',zIndex:'29',pointerEvents:'none'});
      appRoot.appendChild(thinkingScreen);
    }
    thinkingScreen.active = active;
    thinkingScreen.style.visibility = active ? 'visible' : 'hidden';
    if (active) thinkingScreen.unpauseAnimations();
    else thinkingScreen.pauseAnimations();
    return active;
  }
  if (!thinkingScreen || thinkingScreen.signature !== signature || (thinkingScreen.active && !active)) {
    thinkingScreen?.remove();
    const frame = document.createElement('iframe');
    frame.id = 'thinking-screen';
    frame.title = 'Thinking';
    frame.tabIndex = -1;
    frame.setAttribute('sandbox','allow-scripts');
    frame.style.cssText='position:fixed;inset:0;width:100%;height:100%;border:0;z-index:29;pointer-events:none;visibility:hidden';
    frame.signature = signature;
    frame.srcdoc = buildSandboxedSrcdoc(spec.code,{...data,__standby:true});
    frame.onload = () => {
      if (frame.active) frame.contentWindow.postMessage({type:'hermes:data',data},'*');
    };
    thinkingScreen = frame;
    appRoot.appendChild(frame);
  }
  if (active && !thinkingScreen.active) {
    thinkingScreen.style.visibility='visible';
    thinkingScreen.contentWindow.postMessage({type:'hermes:data',data},'*');
  }
  thinkingScreen.active = active;
  return active;
}

function showLife(shell, { loading = false } = {}) {
  const spec = getThinkingSpec();
  const signature = JSON.stringify([spec.slug, spec.data]);
  if ((loading ? shell.dataset.loadingLife : shell.dataset.fallback) === spec.slug && shell.thinkingSignature === signature) return;
  shell._thinkingAnim?.destroy?.();
  shell._thinkingAnim = null;
  shell.thinkingSignature = signature;
  if (loading) {
    shell.dataset.loadingLife = spec.slug;
    shell.classList.add('is-tile-loading');
  } else {
    shell.dataset.fallback = spec.slug;
    delete shell.dataset.loadingLife;
    shell.classList.remove('is-tile-loading');
  }
  let frame;
  if (spec.slug === 'thinking-switchboard') {
    frame = switchboard(spec.data);
    Object.assign(frame.style, { position: 'absolute', inset: '0', width: '100%', height: '100%', border: '0', pointerEvents: 'none' });
  } else {
    const rect = shell.getBoundingClientRect();
    const width = rect.width > 8 ? rect.width : Math.max(220, Math.round((window.innerWidth || 1920) / 6));
    const height = rect.height > 8 ? rect.height : Math.max(160, Math.round((window.innerHeight || 1080) / 4));
    const pixelated = String(spec.slug).includes('pixel') || /image-rendering\s*:\s*pixelated/i.test(String(spec.code?.css || ''));
    const anim = createNativeThinkingAnimation(spec.code, spec.data, { width, height, pixelated });
    shell._thinkingAnim = anim;
    frame = anim.element;
    Object.assign(frame.style, { position: 'absolute', inset: '0', width: '100%', height: '100%', border: '0', pointerEvents: 'none' });
  }
  // Never stagger a placeholder. The incoming result can animate once ready.
  shell.style.animation = 'none';
  const shield = shell.querySelector('.tile-click-shield');
  shell.replaceChildren(frame);
  if (shield) shell.appendChild(shield);
}
window.addEventListener('message', event => {
  if (!event.source || event.data?.type !== 'hermes:tile-failed') return;
  for (const [id, frame] of sandboxFrames) {
    if (event.source !== frame.contentWindow) continue;
    const entry = elementNodes.get(id);
    if (!entry?.el.props?.artifactSlug) return;
    frame.tileObserver?.disconnect();
    activeObservers.delete(frame.tileObserver);
    sandboxFrames.delete(id);
    showLife(entry.node);
    return;
  }
});

function buildElementShell(el, sceneLayout) {
  const shell = document.createElement('article');
  shell.dataset.elId = el.id;
  applyShellStyles(shell, el, sceneLayout);

  // Async non-blocking Live Tile loading state — show pure Conway's Game of Life until populated
  if (el.props?.loadError && !el.props.loading) {
    showLife(shell);
    return shell;
  }
  if (el.props?.loading) {
    showLife(shell, { loading: true });
    return shell;
  }

  const isMediaTile = el.type === 'image' || el.type === 'gif' || el.type === 'video' || el.type === 'camera';
  const flipBack = el.props?.flipBack;

  const frontWrap = document.createElement('div');
  frontWrap.style.cssText = 'display:flex;flex-direction:column;flex:1;min-height:0;width:100%;height:100%;position:relative;';

  if (el.title && el.type !== 'headline' && el.type !== 'html' && !isMediaTile) {
    const header = document.createElement('header');
    header.className = 'el-header';
    const title = document.createElement('h2');
    title.className = 'el-title';
    title.textContent = interpolateText(el.title);
    header.appendChild(title);
    attachHorizontalAutoScroll(title);
    if (el.subtitle) {
      const sub = document.createElement('span');
      sub.className = 'el-subtitle';
      sub.textContent = interpolateText(el.subtitle);
      header.appendChild(sub);
    }
    frontWrap.appendChild(header);
  }

  const body = document.createElement('div');
  body.className = 'el-body';
  frontWrap.appendChild(body);
  renderElementBody(body, el);
  if (el.type !== 'html' && el.type !== 'webpage' && el.type !== 'map' && !isMediaTile) {
    attachAutoScroll(body);
  }

  // Metro bottom-left photo/GIF caption overlay
  if (isMediaTile && (el.title || el.subtitle)) {
    const cap = document.createElement('div');
    cap.className = 'tile-photo-caption';
    if (el.title) {
      const t = document.createElement('div');
      t.className = 'tile-photo-title';
      t.textContent = interpolateText(el.title);
      cap.appendChild(t);
      attachHorizontalAutoScroll(t);
    }
    if (el.subtitle) {
      const s = document.createElement('div');
      s.className = 'tile-photo-sub';
      s.textContent = interpolateText(el.subtitle);
      cap.appendChild(s);
    }
    frontWrap.appendChild(cap);
  }

  if (flipBack && typeof flipBack === 'object' && el.type !== 'html' && state?.theme?.liveFlip !== false) {
    const mode = flipBack.style || (isMediaTile ? 'peek' : 'flip');
    shell.classList.add('has-flip');
    if (mode === 'peek') shell.classList.add('has-peek');

    // Transfer any colored/custom background from shell onto the full-bleed front face
    const s = el.style || {};
    const tileColor = s.tileColor || el.props?.tileColor || '';
    const colorPresets = new Set(['blue', 'teal', 'emerald', 'violet', 'magenta', 'amber', 'crimson', 'cyan', 'indigo', 'slate']);
    if (s.background) {
      shell.style.setProperty('--tile-face-bg', s.background);
    } else if (tileColor) {
      shell.style.setProperty(
        '--tile-face-bg',
        colorPresets.has(tileColor.toLowerCase()) ? `var(--tile-${tileColor.toLowerCase()})` : tileColor
      );
    }

    const backFace = document.createElement('div');
    backFace.className = mode === 'peek' ? 'tile-peek-pane tile-peek-back' : 'tile-face tile-face-back';

    if (flipBack.icon) {
      const ic = document.createElement('div');
      ic.style.cssText = 'font-size:clamp(14px, 12cqmin, 34px);line-height:1;flex-shrink:0;';
      ic.textContent = String(flipBack.icon);
      backFace.appendChild(ic);
    }
    if (flipBack.title) {
      const bt = document.createElement('div');
      bt.style.cssText = 'font-size:clamp(11px, 9.5cqmin, 24px);font-weight:800;line-height:1.15;flex-shrink:0;';
      bt.textContent = interpolateText(flipBack.title);
      backFace.appendChild(bt);
    }
    if (flipBack.value) {
      const bv = document.createElement('div');
      bv.style.cssText = 'font-size:clamp(14px, 15cqmin, 40px);font-weight:800;color:#22d3ee;line-height:1.05;flex-shrink:0;';
      bv.textContent = interpolateText(flipBack.value);
      backFace.appendChild(bv);
    }
    if (flipBack.body) {
      const bb = document.createElement('div');
      bb.style.cssText = 'font-size:clamp(10px, 7.2cqmin, 19px);color:rgba(255,255,255,0.92);line-height:1.36;flex-shrink:0;';
      bb.textContent = interpolateText(flipBack.body);
      backFace.appendChild(bb);
    }
    attachAutoScroll(backFace);

    const interval = 8500 + Math.floor(Math.random() * 4500);
    if (mode === 'peek') {
      const track = document.createElement('div');
      track.className = 'tile-peek-track';
      const slides = document.createElement('div');
      slides.className = 'tile-peek-slides';
      const frontPane = document.createElement('div');
      frontPane.className = 'tile-peek-pane tile-face-front';
      frontPane.appendChild(frontWrap);
      slides.append(frontPane, backFace);
      track.appendChild(slides);
      shell.appendChild(track);
      activeTimers.add(setInterval(() => {
        const peeking = slides.classList.toggle('is-peeking');
        if (peeking) backFace.scrollTop = 0;
      }, interval));
    } else {
      const inner = document.createElement('div');
      inner.className = 'tile-flip-inner';
      const frontFace = document.createElement('div');
      frontFace.className = 'tile-face tile-face-front';
      frontFace.appendChild(frontWrap);
      inner.append(frontFace, backFace);
      shell.appendChild(inner);
      activeTimers.add(setInterval(() => {
        const flipped = inner.classList.toggle('is-flipped');
        if (flipped) backFace.scrollTop = 0;
      }, interval));
    }
  } else {
    shell.appendChild(frontWrap);
  }

  return shell;
}

// ---------- Scene Rendering ----------
function clearTimers() {
  for (const t of activeTimers) clearInterval(t);
  activeTimers.clear();
  for (const ro of activeObservers) ro.disconnect();
  activeObservers.clear();
}

function applyBackground(scene) {
  const bg = scene?.background || {};
  applyTheme(state?.theme);
  if (bg.accentColor) document.documentElement.style.setProperty('--accent', bg.accentColor);
  if (bg.secondaryColor) document.documentElement.style.setProperty('--accent2', bg.secondaryColor);
  if (bg.color) document.documentElement.style.setProperty('--bg', bg.color);

  if (bg.type === 'image' && bg.imageUrl) {
    bgImageLayer.style.backgroundImage = `url("${bg.imageUrl}")`;
    bgImageLayer.style.opacity = String(bg.opacity ?? 0.55);
  } else if (bg.type === 'gradient' && bg.gradient) {
    bgImageLayer.style.backgroundImage = bg.gradient;
    bgImageLayer.style.opacity = '1';
  } else {
    bgImageLayer.style.opacity = '0';
  }
  ambientMode = bg.type || state?.ambient?.mode || 'aurora';
}

// Keep the pattern over a replacement HTML tile until its first painted
// frame. Never move the incoming iframe or expose its empty document.
function bridgeSwitchboard(node, el) {
  node.style.animation = 'none';
  const frame = sandboxFrames.get(el.id);
  if (!frame || el.props?.loading || el.props?.loadError) return;
  const cover = switchboard(getThinkingSpec().data);
  Object.assign(cover.style, {position:'absolute',inset:'0',width:'100%',height:'100%',pointerEvents:'none',zIndex:'10'});
  node.appendChild(cover);
  const timeout = setTimeout(() => cover.remove(), 2500);
  frame.addEventListener('load', () => {
    requestAnimationFrame(() => requestAnimationFrame(() => {
      clearTimeout(timeout);
      cover.remove();
    }));
  }, {once:true});
}

function elementGridCells(el, cols, rows) {
  const cs = Math.max(1, Math.min(cols, Number(el?.layout?.colSpan) || 1));
  const rs = Math.max(1, Math.min(rows, Number(el?.layout?.rowSpan) || 1));
  return cs * rs;
}

function elementFitsCurrentGrid(el) {
  const scene = state?.scene;
  if (!scene || el.overlay) return true;
  if (scene.layout !== 'grid' && scene.layout !== 'dashboard') return true;
  const cols = Math.max(1, Number(scene.columns) || (scene.elements.length <= 2 ? Math.max(1, scene.elements.length) : 2));
  const baseRows = Math.max(1, Number(scene.rows) || 1);
  const rows = Number(scene.rows) > 0
    ? baseRows
    : Math.max(1, Math.ceil(scene.elements.reduce((sum, e) => sum + elementGridCells(e, cols, baseRows), 0) / cols));
  const capacity = cols * rows;
  let used = 0;
  for (const e of scene.elements) {
    if (e.id === el.id || e.overlay) continue;
    used += elementGridCells(e, cols, rows);
  }
  return used + elementGridCells(el, cols, rows) <= capacity;
}

function renderScene(scene) {
  tileMotion.reset();
  // Moving an iframe in the DOM reloads it on older WebViews. Reflow via CSS order.
  const leavingSwitchboard = state?.thinkingTile?.slug === 'thinking-switchboard' &&
    (thinkingScreen?.active || sceneStage.querySelector('[data-loading-life="thinking-switchboard"]'));
  const previous = new Map();
  const moving = [];
  const morph = scene?.layout === 'dashboard' && scene.mode !== 'ambient' &&
    sceneStage.classList.contains('layout-dashboard') && scene.elements?.length;
  if (morph) {
    for (const { node, el } of elementNodes.values()) {
      const frame = sandboxFrames.get(el.id);
      if (!el.props?.tileKey || !frame || el.overlay || el.props.loading) continue;
      const list = previous.get(el.props.tileKey) || [];
      list.push({ node, frame, el, rect: node.getBoundingClientRect() });
      previous.set(el.props.tileKey, list);
      activeObservers.delete(frame.tileObserver);
    }
  }
  clearTimers();
  displayControls?.onSceneReset?.();
  elementNodes.clear();
  sandboxFrames.clear();
  if (!morph) sceneStage.innerHTML = '';
  overlayStage.replaceChildren();

  applyBackground(scene);
  renderAmbientMetadata(state?.ambient);
  if (thinkingScreen?.active) {
    for (const items of previous.values()) for (const item of items) item.frame.tileObserver?.disconnect();
    sceneStage.replaceChildren();
    ambientOverlay.classList.add('hidden');
    return;
  }

  const isAmbient = !scene || scene.mode === 'ambient' || !scene.elements || scene.elements.length === 0;
  ambientOverlay.classList.toggle('hidden', !isAmbient);
  sceneStage.classList.toggle('hidden', isAmbient);
  if (isAmbient) return;

  const layout = scene.layout || 'fullscreen';
  const isFullBleedHtml =
    layout === 'fullscreen' &&
    scene.elements.length === 1 &&
    (scene.elements[0].type === 'html' || scene.elements[0].type === 'webpage') &&
    !scene.elements[0].title;
  sceneStage.className = `scene-stage layout-${layout}`;
  sceneStage.style.gap = `${scene.gap ?? state?.theme?.tileGap ?? 8}px`;
  // Windows Live Tiles are strictly edge-to-edge with 0px outer screen margins
  sceneStage.style.padding = '0';

  let visibleElements = scene.elements;
  if (layout === 'grid' || layout === 'dashboard') {
    const cols = Math.max(1, Number(scene.columns) || (scene.elements.length <= 2 ? Math.max(1, scene.elements.length) : 2));
    const preRows = Number(scene.rows) > 0 ? Math.max(1, Number(scene.rows)) : 6;
    const allCells = scene.elements.reduce((sum, el) => sum + elementGridCells(el, cols, preRows), 0);
    const declaredRows = Number(scene.rows) > 0 ? Math.max(1, Number(scene.rows)) : Math.max(1, Math.ceil(allCells / cols));
    const capacity = cols * declaredRows;
    let usedCells = 0;
    visibleElements = [];
    for (const el of scene.elements) {
      if (el.overlay) {
        visibleElements.push(el);
        continue;
      }
      const cells = elementGridCells(el, cols, declaredRows);
      if (usedCells + cells > capacity) {
        // Defensive guard: never render a stray overflow tile (e.g. stale
        // update_panel_slot add) that would create an implicit extra grid row.
        console.warn('[hermes-display] ignoring overflow tile outside grid capacity:', el.id);
        continue;
      }
      usedCells += cells;
      visibleElements.push(el);
    }
    const rows = Math.max(declaredRows, Math.ceil(usedCells / cols));
    sceneStage.style.gridTemplateColumns = `repeat(${cols}, minmax(0, 1fr))`;
    sceneStage.style.gridTemplateRows = `repeat(${rows}, minmax(0, 1fr))`;
    sceneStage.style.gridAutoRows = 'minmax(0, 1fr)';
  } else {
    sceneStage.style.gridTemplateColumns = '';
    sceneStage.style.gridTemplateRows = '';
    sceneStage.style.gridAutoRows = '';
  }

  visibleElements.forEach((el, idx) => {
    const match = !el.overlay && !el.props?.loadError && !el.props?.loading && previous.get(el.props?.tileKey)?.shift();
    if (match && JSON.stringify(match.el.content) === JSON.stringify(el.content)) {
      const { node, frame, rect } = match;
      node.dataset.elId = el.id;
      applyShellStyles(node, el, layout);
      node.style.order = idx;
      node.style.animation = 'none';
      elementNodes.set(el.id, { el, node });
      sandboxFrames.set(el.id, frame);
      if (frame.tileObserver) activeObservers.add(frame.tileObserver);
      moving.push({ node, rect });
      return;
    }
    match?.frame?.tileObserver?.disconnect();
    const node = buildElementShell(el, layout);
    node.style.order = idx;
    if (leavingSwitchboard && !isCaptureMode && !el.overlay) {
      bridgeSwitchboard(node, el);
    } else if (isCaptureMode || el.props?.loading || node.dataset.fallback) {
      node.style.animation = 'none';
      node.style.animationDelay = '0ms';
    } else {
      // Staggered Windows Phone Live Tile entrance delay!
      node.style.animationDelay = `${Math.min(idx * 65, 500)}ms`;
    }
    elementNodes.set(el.id, { el, node });
    if (!el.overlay && !isCaptureMode) displayControls?.decorateTileShell?.(node);
    if (el.overlay) overlayStage.appendChild(node);
    else sceneStage.appendChild(node);
  });
  for (const [id, entry] of Array.from(nativeThinkingTiles.entries())) {
    if (!elementNodes.has(id)) {
      entry.anim.destroy();
      nativeThinkingTiles.delete(id);
    }
  }
  if (!isCaptureMode && (layout === 'grid' || layout === 'dashboard')) {
    tileMotion.mount(visibleElements, elementNodes, Number(scene.columns), Number(scene.rows));
  }
  if (morph) {
    for (const list of previous.values()) for (const item of list) item.frame.tileObserver?.disconnect();
    const keep = new Set(Array.from(elementNodes.values(), e => e.node));
    for (const old of Array.from(sceneStage.children)) if (!keep.has(old)) old.remove();
    applyTheme(state?.theme);
    if (!isCaptureMode && !matchMedia('(prefers-reduced-motion: reduce)').matches) {
      for (const { node, rect } of moving) {
        const to = node.getBoundingClientRect();
        if (!to.width || !to.height || !node.animate) continue;
        const x = rect.left - to.left + (rect.width - to.width) / 2;
        const y = rect.top - to.top + (rect.height - to.height) / 2;
        node.animate([
          { transformOrigin: 'center', transform: `translate(${x}px,${y}px) scale(${rect.width/to.width},${rect.height/to.height})` },
          { transformOrigin: 'center', transform: 'none' },
        ], { duration: 480, easing: 'cubic-bezier(.2,.75,.2,1)' });
      }
    }
  }
}

function addOrUpdateElementInPlace(el) {
  if (!state?.scene) return;
  const existing = elementNodes.get(el.id);
  const idx = state.scene.elements.findIndex((x) => x.id === el.id);
  if (idx < 0 && !elementFitsCurrentGrid(el)) {
    console.warn('[hermes-display] ignoring stray element that exceeds current grid capacity:', el.id);
    return;
  }
  if (!el.overlay && (idx < 0 || existing?.el.layout?.colSpan !== el.layout?.colSpan ||
      existing?.el.layout?.rowSpan !== el.layout?.rowSpan)) {
    tileMotion.restore();
  }
  if (idx >= 0) state.scene.elements[idx] = el;
  else state.scene.elements.push(el);
  state.scene.mode = 'scene';

  ambientOverlay.classList.add('hidden');
  sceneStage.classList.remove('hidden');

  const frame = sandboxFrames.get(el.id);
  if (existing?.el.props?.loading && el.props?.loading) {
    existing.el = el;
    return;
  }
  if (frame && !el.props?.loadError && el.props?.tileKey && existing?.el.props?.tileKey === el.props.tileKey && !el.props.loading &&
      JSON.stringify(existing.el.content) === JSON.stringify(el.content) &&
      (el.props.artifactSlug === 'auto-stock-tile' || el.props.artifactSlug?.startsWith('mcp-') || JSON.stringify(existing.el.props.instanceData) === JSON.stringify(el.props.instanceData))) {
    existing.el = el;
    queueTile(el.id);
    return;
  }
  frame?.tileObserver?.disconnect();
  activeObservers.delete(frame?.tileObserver);
  sandboxFrames.delete(el.id);
  const oldNative = nativeThinkingTiles.get(el.id);
  if (oldNative) {
    oldNative.anim.destroy();
    nativeThinkingTiles.delete(el.id);
  }
  const nextNode = buildElementShell(el, state.scene.layout || 'fullscreen');
  nextNode.style.order = existing?.node.style.order || String(state.scene.elements.length);
  if (!el.overlay && !isCaptureMode) displayControls?.decorateTileShell?.(nextNode);
  if (existing) {
    if (existing.node.classList.contains('is-expanded')) {
      nextNode.classList.add('is-expanded');
    }
    if (existing.node.dataset.loadingLife === 'thinking-switchboard' && !isCaptureMode) {
      bridgeSwitchboard(nextNode, el);
    }
    tileMotion.replace(el.id, nextNode);
    existing.node.replaceWith(nextNode);
  } else if (el.overlay) {
    overlayStage.appendChild(nextNode);
  } else {
    sceneStage.appendChild(nextNode);
  }
  elementNodes.set(el.id, { el, node: nextNode });
}

function removeElementInPlace(id) {
  const existing = elementNodes.get(id);
  if (existing) {
    if (!existing.el.overlay) tileMotion.restore();
    existing.node.remove();
    elementNodes.delete(id);
    sandboxFrames.delete(id);
    const native = nativeThinkingTiles.get(id);
    if (native) {
      native.anim.destroy();
      nativeThinkingTiles.delete(id);
    }
  }
  if (state?.scene) {
    state.scene.elements = state.scene.elements.filter((x) => x.id !== id);
    if (state.scene.elements.length === 0) {
      state.scene.mode = 'ambient';
      ambientOverlay.classList.remove('hidden');
      sceneStage.classList.add('hidden');
    }
  }
}

function showMcpFreshness() {
  for (const { node, el } of elementNodes.values()) {
    const props = el.props;
    if (!props?.artifactSlug?.startsWith('mcp-') || props.loading) continue;
    const instance = props.instanceData || {};
    const data = instance.mcpView || state?.data?.[props.dataKeys?.find(k => k.startsWith('mcp_'))];
    const last = Date.parse(props.confirmedAt || data?.updatedAt);
    const failed = props.refreshFailed || instance.error || data?.refreshFailed;
    const limit = props.artifactSlug === 'mcp-vectors-live' ? 130000 :
      /music-assistant|navidrome|jellyfin|qbittorrent|smart-plugs|beszel/.test(props.artifactSlug) ? 40000 : 75000;
    let badge = node.querySelector('.feed-stale');
    if (!failed && !(Date.now() - last > limit)) {
      badge?.remove();
      continue;
    }
    if (!badge) {
      badge = document.createElement('span');
      badge.className = 'feed-stale';
      node.appendChild(badge);
    }
    badge.textContent = last && !(instance.error && !instance.mcpView)
      ? 'Last confirmed ' + new Date(last).toLocaleTimeString() + ' · Retrying'
      : 'Unavailable · Retrying';
  }
}
setInterval(showMcpFreshness, 5000);

// Instance inputs override feeds. Custom HTML with no subscriptions keeps
// receiving the global data bag for backward compatibility.
function subscriptions(el) {
  const p = el.props || {};
  const keys = new Set(p.dataKeys || []);
  if (!keys.size && !p.artifactSlug?.startsWith('glance-')) return null;
  if (p.instanceData?.mcpView) return new Set();
  if (p.instanceData?.newsKey) keys.add(p.instanceData.newsKey);
  if (p.instanceData?.weatherKey) keys.add(p.instanceData.weatherKey);
  else if (p.artifactSlug?.startsWith('glance-')) keys.add('weatherForecast');
  if (p.artifactSlug === 'auto-stock-tile') {
    for (const key of ['price', 'percent', 'high', 'low', 'asOf']) keys.add(key);
  }
  return keys;
}

function tileData(el) {
  const keys = subscriptions(el);
  const shared = state?.data || {};
  const data = keys ? Object.fromEntries([...keys].filter(k => Object.prototype.hasOwnProperty.call(shared,k)).map(k => [k, shared[k]])) : shared;
  if (el.props?.slot === 'thinking_boot' && el.props.artifactSlug === state?.thinkingTile?.slug) return getThinkingSpec().data;
  const instance = el.props?.instanceData;
  if (Object.prototype.hasOwnProperty.call(thinkingOptions,el.props?.artifactSlug)) {
    return {...instance,tuning:instance?.tuning || state?.settings?.thinkingOptions?.[el.props.artifactSlug] || {},__theme:getThemeContext()};
  }
  if (instance?.newsKey) return { ...instance, news: shared[instance.newsKey], __theme: getThemeContext() };
  return { ...data, ...instance, __theme: getThemeContext() };
}

const dirtyTiles = new Set();
let scheduled = false;
function queueTile(id) {
  dirtyTiles.add(id);
  if (!scheduled) {
    scheduled = true;
    requestAnimationFrame(flushTiles);
  }
}
function flushTiles() {
  scheduled = false;
  const start = performance.now();
  for (const id of dirtyTiles) {
    dirtyTiles.delete(id);
    const entry = elementNodes.get(id);
    if (!entry) continue;
    const { el, node } = entry;
    if (el.type === 'html') {
      const native = nativeThinkingTiles.get(id);
      if (native) {
        const data = tileData(el);
        const signature = JSON.stringify(data);
        if (native.lastData === signature) continue;
        native.lastData = signature;
        native.anim.update(data);
        continue;
      }
      const frame = sandboxFrames.get(id);
      if (!frame) continue;
      const data = tileData(el);
      const signature = JSON.stringify(data);
      if (frame.lastData === signature) continue;
      frame.lastData = signature;
      frame.contentWindow?.postMessage({ type: 'hermes:data', data: absolutizeAssetUrls(data), elementId: id }, '*');
    } else {
      const body = node.querySelector('.el-body');
      if (body) renderElementBody(body, el);
    }
    if (performance.now() - start > 4) break;
  }
  if (dirtyTiles.size) {
    scheduled = true;
    requestAnimationFrame(flushTiles);
  }
}
function refreshDataBoundElements(changed) {
  if (changed && !changed.length) return;
  for (const [id, { el }] of elementNodes) {
    if (el.type === 'html') {
      const keys = subscriptions(el);
      if (keys && changed && !changed.some(k => keys.has(k) && !Object.prototype.hasOwnProperty.call(el.props?.instanceData || {}, k))) continue;
      queueTile(id);
    } else if (el.dataKey || JSON.stringify(el).includes('{{data.')) queueTile(id);
  }
}

// ---------- Avatar / Expression Renderer ----------
function renderExpression(expr) {
  if (!expr || !expr.visible) {
    avatarLayer.className = 'avatar-layer hidden';
    avatarLayer.innerHTML = '';
    return;
  }

  const mood = expr.mood || 'neutral';
  const color = expr.color || '#7c5cff';
  avatarLayer.style.setProperty('--avatar-color', color);
  avatarLayer.className = `avatar-layer pos-${expr.position || 'corner'}`;

  const eyesMap = {
    happy: '<path d="M52 78 Q66 60 80 78" stroke="#f8fafc" stroke-width="6.5" fill="none" stroke-linecap="round"/><path d="M120 78 Q134 60 148 78" stroke="#f8fafc" stroke-width="6.5" fill="none" stroke-linecap="round"/><ellipse cx="48" cy="100" rx="11" ry="6" fill="#fb7185" opacity="0.38"/><ellipse cx="152" cy="100" rx="11" ry="6" fill="#fb7185" opacity="0.38"/>',
    excited: '<path d="M52 80 Q66 56 80 80" stroke="#22d3ee" stroke-width="7.5" fill="none" stroke-linecap="round"/><path d="M120 80 Q134 56 148 80" stroke="#22d3ee" stroke-width="7.5" fill="none" stroke-linecap="round"/><text x="38" y="56" font-size="22" fill="#fbbf24">✦</text><text x="150" y="52" font-size="18" fill="#22d3ee">✦</text>',
    smug: '<path d="M50 62 L82 68" stroke="#94a3b8" stroke-width="4.5" stroke-linecap="round"/><path d="M118 58 Q134 48 150 60" stroke="#94a3b8" stroke-width="4.5" fill="none" stroke-linecap="round"/><ellipse cx="66" cy="78" rx="11" ry="7" fill="#f8fafc"/><ellipse cx="134" cy="76" rx="11" ry="9" fill="#f8fafc"/><circle cx="70" cy="78" r="4.5" fill="#090d1a"/><circle cx="138" cy="76" r="4.5" fill="#090d1a"/>',
    sarcastic: '<path d="M50 64 L82 66" stroke="#94a3b8" stroke-width="4.5" stroke-linecap="round"/><path d="M118 56 Q134 44 150 58" stroke="#94a3b8" stroke-width="4.5" fill="none" stroke-linecap="round"/><ellipse cx="66" cy="78" rx="11" ry="6" fill="#f8fafc"/><ellipse cx="134" cy="76" rx="11" ry="10" fill="#f8fafc"/><circle cx="71" cy="78" r="4.5" fill="#090d1a"/><circle cx="139" cy="75" r="4.5" fill="#090d1a"/>',
    curious: '<path d="M52 60 Q66 50 80 62" stroke="#22d3ee" stroke-width="4" fill="none" stroke-linecap="round"/><circle cx="66" cy="78" r="12" fill="#f8fafc"/><circle cx="134" cy="76" r="10" fill="#f8fafc"/><circle cx="70" cy="76" r="5" fill="#090d1a"/><circle cx="137" cy="74" r="4.5" fill="#090d1a"/>',
    sleepy: '<path d="M54 78 Q66 86 78 78" stroke="#94a3b8" stroke-width="5" fill="none" stroke-linecap="round"/><path d="M122 78 Q134 86 146 78" stroke="#94a3b8" stroke-width="5" fill="none" stroke-linecap="round"/><text x="150" y="54" font-size="22" fill="#94a3b8">z</text>',
    love: '<text x="66" y="88" font-size="30" text-anchor="middle" fill="#fb7185">♥</text><text x="134" y="88" font-size="30" text-anchor="middle" fill="#fb7185">♥</text>',
    surprised: '<circle cx="66" cy="76" r="14" fill="#f8fafc"/><circle cx="134" cy="76" r="14" fill="#f8fafc"/><circle cx="66" cy="76" r="6" fill="#090d1a"/><circle cx="134" cy="76" r="6" fill="#090d1a"/>',
    alert: '<circle cx="66" cy="76" r="11" fill="#fbbf24"/><circle cx="134" cy="76" r="11" fill="#fbbf24"/>',
    thinking: '<circle cx="66" cy="76" r="10" fill="#f8fafc"/><circle cx="134" cy="72" r="10" fill="#f8fafc"/><circle cx="70" cy="72" r="4.5" fill="#090d1a"/><circle cx="138" cy="68" r="4.5" fill="#090d1a"/><circle cx="164" cy="48" r="5" fill="#94a3b8" opacity="0.65"/><circle cx="174" cy="34" r="7" fill="#94a3b8" opacity="0.5"/>',
  };
  const eyes =
    eyesMap[mood] ||
    `<ellipse cx="66" cy="76" rx="10" ry="10" fill="#f8fafc"><animate attributeName="ry" values="10;10;1;10;10" keyTimes="0;0.92;0.95;0.98;1" dur="4.2s" repeatCount="indefinite"/></ellipse><ellipse cx="134" cy="76" rx="10" ry="10" fill="#f8fafc"><animate attributeName="ry" values="10;10;1;10;10" keyTimes="0;0.92;0.95;0.98;1" dur="4.2s" repeatCount="indefinite"/></ellipse><circle cx="68" cy="76" r="4.5" fill="#090d1a"/><circle cx="136" cy="76" r="4.5" fill="#090d1a"/>`;

  const mouthMap = {
    happy: '<path d="M68 122 Q100 152 132 122" stroke="#22d3ee" stroke-width="6" fill="none" stroke-linecap="round"/>',
    excited: '<path d="M64 118 Q100 162 136 118 Z" fill="#22d3ee"/>',
    smug: '<path d="M76 130 Q108 136 134 118" stroke="#fbbf24" stroke-width="5.5" fill="none" stroke-linecap="round"/>',
    sarcastic: '<path d="M74 132 Q106 132 132 120" stroke="#a78bfa" stroke-width="5.5" fill="none" stroke-linecap="round"/>',
    curious: '<ellipse cx="104" cy="130" rx="10" ry="7" fill="none" stroke="#22d3ee" stroke-width="5"/>',
    speaking: '<ellipse cx="100" cy="130" rx="22" ry="12" fill="#22d3ee"><animate attributeName="ry" values="4;15;6;13;4" dur="0.55s" repeatCount="indefinite"/></ellipse>',
    listening: '<path d="M74 128 Q100 138 126 128" stroke="#34d399" stroke-width="5" fill="none" stroke-linecap="round"/>',
    thinking: '<path d="M82 132 Q100 124 122 132" stroke="#94a3b8" stroke-width="5" fill="none" stroke-linecap="round"/>',
    surprised: '<circle cx="100" cy="132" r="13" fill="none" stroke="#22d3ee" stroke-width="5"/>',
    sleepy: '<path d="M84 130 Q100 126 116 130" stroke="#94a3b8" stroke-width="4" fill="none" stroke-linecap="round"/>',
    proud: '<path d="M70 122 Q100 148 130 122" stroke="#fbbf24" stroke-width="6" fill="none" stroke-linecap="round"/>',
    alert: '<path d="M78 136 Q100 122 122 136" stroke="#fb7185" stroke-width="5" fill="none" stroke-linecap="round"/>',
  };
  const mouth =
    mouthMap[mood] ||
    '<path d="M74 126 Q100 140 126 126" stroke="#f8fafc" stroke-width="5" fill="none" stroke-linecap="round"/>';

  const waveRing = expr.audioReactive || mood === 'speaking' || mood === 'listening'
    ? `<circle cx="100" cy="100" r="90" fill="none" stroke="${escHtml(color)}" stroke-width="3" opacity="0.55"><animate attributeName="r" values="84;96;84" dur="1.4s" repeatCount="indefinite"/><animate attributeName="opacity" values="0.7;0.15;0.7" dur="1.4s" repeatCount="indefinite"/></circle>`
    : '';

  const bubbleHtml = expr.speechBubble
    ? `<div class="avatar-bubble">${escHtml(interpolateText(expr.speechBubble))}</div>`
    : '';
  const captionHtml = expr.caption
    ? `<div class="avatar-caption">${escHtml(interpolateText(expr.caption))}</div>`
    : '';

  avatarLayer.innerHTML = `
    ${bubbleHtml}
    <div class="avatar-face-box gesture-${escHtml(expr.gesture || 'none')}" style="transform:scale(${Number(expr.scale) || 1})">
      <svg viewBox="0 0 200 200" width="88%" height="88%">
        ${waveRing}
        ${eyes}
        ${mouth}
      </svg>
    </div>
    ${captionHtml}
  `;
}

// ---------- Notifications ----------
function renderNotifications(list) {
  notifLayer.innerHTML = '';
  const groups = new Map();
  for (const n of list || []) {
    const pos = n.position || 'top-right';
    if (!groups.has(pos)) groups.set(pos, []);
    groups.get(pos).push(n);
  }
  const defaultIcons = { info: '✦', success: '✓', warning: '⚠', error: '✕', announcement: '📣' };
  for (const [pos, items] of groups.entries()) {
    const stack = document.createElement('div');
    stack.className = `notif-stack pos-${pos}`;
    for (const n of items) {
      const card = document.createElement('div');
      card.className = `notif-card level-${n.level || 'info'}`;
      card.innerHTML = `
        <div class="notif-icon">${escHtml(n.icon || defaultIcons[n.level] || '✦')}</div>
        <div>
          ${n.title ? `<div class="notif-title">${escHtml(interpolateText(n.title))}</div>` : ''}
          <div class="notif-msg">${escHtml(interpolateText(n.message || ''))}</div>
        </div>
      `;
      stack.appendChild(card);
    }
    notifLayer.appendChild(stack);
  }
}

// ---------- Ambient Clock & Canvas Engine ----------
let ambientMode = 'aurora';
const stars = Array.from({ length: 90 }, () => ({
  x: Math.random(),
  y: Math.random(),
  r: Math.random() * 1.8 + 0.4,
  s: Math.random() * 0.4 + 0.1,
  p: Math.random() * Math.PI * 2,
}));

function renderAmbientMetadata(amb) {
  if (!amb) return;
  ambientTitleEl.textContent = amb.title || 'HERMES';
  ambientSubtitleEl.textContent = amb.subtitle || 'Visual Display Ready';
  ambientTitleEl.parentElement.style.display = amb.showTitle === false ? 'none' : 'flex';
  ambientClockEl.style.display = amb.showClock === false ? 'none' : 'block';
  ambientDateEl.style.display = amb.showClock === false ? 'none' : 'block';
  ambientOrbEl.style.display = amb.mode === 'blank' ? 'none' : 'grid';
}

function updateAmbientClock() {
  const tz = state?.ambient?.timezone || undefined;
  const now = new Date();
  ambientClockEl.textContent = now.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', timeZone: tz });
  ambientDateEl.textContent = now.toLocaleDateString([], {
    weekday: 'long',
    month: 'long',
    day: 'numeric',
    timeZone: tz,
  });
}
updateAmbientClock();
setInterval(updateAmbientClock, 1000);

// ---------- Visual Effects Engine ----------
let fxParticles = [];
let fxFlashAlpha = 0;
let fxFlashColor = '#ffffff';

function triggerEffect(fx) {
  if (!fx) return;
  if (fx.sound) playSound(fx.sound);
  if (fx.text) {
    effectBanner.textContent = interpolateText(fx.text);
    effectBanner.classList.remove('hidden');
    setTimeout(() => effectBanner.classList.add('hidden'), Math.min(fx.durationMs || 3500, 6000));
  }
  const type = fx.effect || 'confetti';
  const count = Math.round(90 * (fx.intensity || 1));
  const w = window.innerWidth;
  const h = window.innerHeight;
  const colors = fx.color ? [fx.color, '#ffffff', '#22d3ee'] : ['#7c5cff', '#22d3ee', '#34d399', '#fbbf24', '#fb7185', '#f8fafc'];

  if (type === 'shake') {
    appRoot.classList.remove('shake');
    void appRoot.offsetWidth;
    appRoot.classList.add('shake');
    return;
  }
  if (type === 'flash' || type === 'pulse') {
    fxFlashAlpha = 0.65;
    fxFlashColor = fx.color || '#7c5cff';
    startEffectsLoop();
    return;
  }

  for (let i = 0; i < count; i++) {
    const color = colors[i % colors.length];
    if (type === 'confetti') {
      fxParticles.push({
        kind: 'rect',
        x: Math.random() * w,
        y: -20 - Math.random() * 200,
        vx: (Math.random() - 0.5) * 4,
        vy: 3 + Math.random() * 5,
        size: 7 + Math.random() * 7,
        rot: Math.random() * 6,
        vrot: (Math.random() - 0.5) * 0.2,
        color,
        life: 1,
        decay: 0.005 + Math.random() * 0.005,
      });
    } else if (type === 'fireworks') {
      const cx = w * (0.2 + Math.random() * 0.6);
      const cy = h * (0.2 + Math.random() * 0.45);
      const ang = Math.random() * Math.PI * 2;
      const spd = 2 + Math.random() * 7;
      fxParticles.push({
        kind: 'dot',
        x: cx,
        y: cy,
        vx: Math.cos(ang) * spd,
        vy: Math.sin(ang) * spd,
        size: 3 + Math.random() * 3,
        color,
        life: 1,
        decay: 0.012 + Math.random() * 0.01,
      });
    } else if (type === 'hearts') {
      fxParticles.push({
        kind: 'char',
        char: '♥',
        x: Math.random() * w,
        y: h + 20 + Math.random() * 120,
        vx: (Math.random() - 0.5) * 1.5,
        vy: -(2 + Math.random() * 3.5),
        size: 18 + Math.random() * 18,
        color: '#fb7185',
        life: 1,
        decay: 0.006,
      });
    } else {
      fxParticles.push({
        kind: 'dot',
        x: Math.random() * w,
        y: type === 'snow' || type === 'rain' ? -10 : Math.random() * h,
        vx: type === 'rain' ? -1 : (Math.random() - 0.5) * 1.5,
        vy: type === 'rain' ? 12 : type === 'snow' ? 1.5 + Math.random() * 1.5 : (Math.random() - 0.5) * 2,
        size: type === 'rain' ? 2 : 3 + Math.random() * 4,
        color: type === 'snow' ? '#ffffff' : color,
        life: 1,
        decay: 0.006 + Math.random() * 0.008,
      });
    }
  }
  startEffectsLoop();
}

function resizeCanvases() {
  effectsCanvas.width = window.innerWidth;
  effectsCanvas.height = window.innerHeight;
}
resizeCanvases();
window.addEventListener('resize', () => {
  resizeCanvases();
  if (state?.scene) renderScene(state.scene);
});

let fxRafId = null;
function startEffectsLoop() {
  if (fxRafId === null) fxRafId = requestAnimationFrame(effectsLoop);
}

function effectsLoop() {
  fxRafId = null;
  const w = effectsCanvas.width;
  const h = effectsCanvas.height;

  // Strictly on-demand: zero idle animation frames when no transient effect is active
  if (fxFlashAlpha > 0.005 || fxParticles.length > 0) {
    effectsCtx.clearRect(0, 0, w, h);
    if (fxFlashAlpha > 0.005) {
      effectsCtx.fillStyle = fxFlashColor;
      effectsCtx.globalAlpha = fxFlashAlpha;
      effectsCtx.fillRect(0, 0, w, h);
      effectsCtx.globalAlpha = 1;
      fxFlashAlpha *= 0.9;
    }
    if (fxParticles.length > 0) {
      const next = [];
      for (const p of fxParticles) {
        p.x += p.vx;
        p.y += p.vy;
        if (p.kind === 'dot' && p.vy < 8) p.vy += 0.06;
        p.life -= p.decay;
        if (p.life <= 0) continue;
        effectsCtx.globalAlpha = Math.max(0, p.life);
        effectsCtx.fillStyle = p.color;
        if (p.kind === 'rect') {
          p.rot += p.vrot;
          effectsCtx.save();
          effectsCtx.translate(p.x, p.y);
          effectsCtx.rotate(p.rot);
          effectsCtx.fillRect(-p.size / 2, -p.size / 4, p.size, p.size / 2);
          effectsCtx.restore();
        } else if (p.kind === 'char') {
          effectsCtx.font = `${p.size}px sans-serif`;
          effectsCtx.fillText(p.char, p.x, p.y);
        } else {
          effectsCtx.beginPath();
          effectsCtx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
          effectsCtx.fill();
        }
        next.push(p);
      }
      effectsCtx.globalAlpha = 1;
      fxParticles = next;
    }
    if (fxFlashAlpha > 0.005 || fxParticles.length > 0) {
      fxRafId = requestAnimationFrame(effectsLoop);
    } else {
      effectsCtx.clearRect(0, 0, w, h);
    }
  } else {
    effectsCtx.clearRect(0, 0, w, h);
  }
}

// ---------- Full State Application & WebSocket Client ----------
let knownBootId = null;

function applyFullState(nextState) {
  if (nextState?.serverBootId) {
    if (knownBootId && knownBootId !== nextState.serverBootId) {
      window.location.reload();
      return;
    }
    knownBootId = nextState.serverBootId;
  }
  state = nextState;
  applyTheme(state.theme);
  renderAmbientMetadata(state.ambient);
  renderScene(state.scene);
  renderExpression(state.expression);
  renderNotifications(state.notifications);
}

let ws = null;
let reconnectDelay = 1000;

function setConnectionStatus(cls, text) {
  statusPill.className = `status-pill ${cls}`;
  statusText.textContent = text;
}

function reportViewer() {
  if (!isCaptureMode && ws?.readyState === 1) {
    ws.send(JSON.stringify({ type: 'viewer', deltas: true, visible: document.visibilityState === 'visible' }));
  }
}
document.addEventListener('visibilitychange', reportViewer);
setInterval(reportViewer, 10000);

function connectWs() {
  const proto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
  const url = `${proto}//${window.location.host}/ws`;
  setConnectionStatus('connecting', 'Connecting…');

  ws = new WebSocket(url);
  ws.addEventListener('open', () => {
    reconnectDelay = 1000;
    reportViewer();
    setConnectionStatus('connected', 'Live');
  });

  ws.addEventListener('message', (ev) => {
    let msg;
    try {
      msg = JSON.parse(ev.data);
    } catch {
      return;
    }
    switch (msg.type) {
      case 'state:full':
        applyFullState(msg.state);
        break;
      case 'scene:set':
        if (!state) state = { data: {}, notifications: [], expression: { visible: false }, ambient: {} };
        state.revision = msg.revision;
        state.scene = msg.scene;
        renderScene(msg.scene);
        break;
      case 'element:add':
      case 'element:update':
        addOrUpdateElementInPlace(msg.element);
        break;
      case 'element:remove':
        removeElementInPlace(msg.id);
        break;
      case 'live:update': {
        if (!state) break;
        state.revision = msg.revision;
        state.data = { ...state.data, ...msg.changed };
        for (const [k, updatedAt] of Object.entries(msg.confirmed)) {
          if (state.data[k]) state.data[k].updatedAt = updatedAt;
        }
        if (msg.sceneId === state.scene?.id) {
          for (const [id, patch] of Object.entries(msg.slots)) {
            const el = elementNodes.get(id)?.el;
            if (!el) continue;
            if (Object.keys(patch).every(k => k === 'confirmedAt')) {
              Object.assign(el.props, patch);
            } else {
              addOrUpdateElementInPlace({ ...el, props: { ...el.props, ...patch } });
            }
          }
        }
        refreshDataBoundElements(Object.keys(msg.changed));
        showMcpFreshness();
        break;
      }
      case 'data:update':
        if (state) {
          state.data = msg.data || { ...state.data, ...msg.changed };
          refreshDataBoundElements(msg.changed && Object.keys(msg.changed));
        }
        break;
      case 'notify:add':
        if (state) {
          state.notifications = (state.notifications || []).filter((n) => n.id !== msg.notification.id);
          state.notifications.push(msg.notification);
          renderNotifications(state.notifications);
          if (msg.notification.sound) playSound(msg.notification.sound);
          if (msg.notification.speak) speakText(msg.notification.message);
        }
        break;
      case 'notify:remove':
        if (state) {
          state.notifications = (state.notifications || []).filter((n) => n.id !== msg.id);
          renderNotifications(state.notifications);
        }
        break;
      case 'expression:update':
        if (state) {
          state.expression = msg.expression;
          renderExpression(msg.expression);
        }
        break;
      case 'effect:trigger':
        triggerEffect(msg.effect);
        break;
      case 'theme:update':
        if (state) {
          state.theme = msg.theme;
          applyTheme(msg.theme);
        }
        break;
      case 'settings:update':
        if (state) {
          state.settings = msg.settings;
          if (msg.thinkingTile) {
            state.thinkingTile = msg.thinkingTile;
            syncThinkingScreen();
            for (const { node, el } of elementNodes.values()) {
              if (!el.props?.loading && !node.dataset.fallback && Object.prototype.hasOwnProperty.call(thinkingOptions,el.props?.artifactSlug)) queueTile(el.id);
              else if (el.props?.loading) showLife(node, { loading: true });
              else if (node.dataset.fallback) showLife(node, { loading: false });
            }
          }
          displayControls?.onSettingsBroadcast?.(msg.settings);
        }
        break;
      default:
        break;
    }
  });

  ws.addEventListener('close', async (ev) => {
    setConnectionStatus('disconnected', 'Reconnecting…');
    // Verify if session expired (401) -> redirect to login
    try {
      const check = await fetch('/auth/status', { credentials: 'same-origin' });
      const data = await check.json();
      if (!data.authenticated) {
        window.location.replace('/');
        return;
      }
    } catch {
      // network offline; keep retrying
    }
    setTimeout(connectWs, reconnectDelay);
    reconnectDelay = Math.min(reconnectDelay * 1.6, 15000);
  });

  ws.addEventListener('error', () => {
    try { ws.close(); } catch {}
  });
}

// Initial REST hydration (helps headless capture + fast first paint)
fetch('/api/state', { credentials: 'same-origin' })
  .then((r) => {
    if (r.status === 401) {
      window.location.replace('/');
      return null;
    }
    return r.json();
  })
  .then((initial) => {
    if (initial && !state) applyFullState(initial);
  })
  .catch(() => {})
  .finally(() => connectWs());

document.getElementById('fullscreen-btn').addEventListener('click', () => {
  if (!document.fullscreenElement) document.documentElement.requestFullscreen?.().catch(() => {});
  else document.exitFullscreen?.().catch(() => {});
});

document.getElementById('logout-btn').addEventListener('click', async () => {
  await fetch('/auth/logout', { method: 'POST', credentials: 'same-origin' }).catch(() => {});
  window.location.replace('/');
});

if (!isCaptureMode) {
  displayControls = initDisplayControls({
    getThemeContext,
    getState: () => state,
    onLocalPrefsChanged: prefs => {
      tileMotion.setIntervalSeconds(prefs.shiftSeconds);
      applyTheme(state?.theme);
    },
    buildPreviewDoc: (code, data) => buildSandboxedSrcdoc(code, { ...data, __theme: getThemeContext() }),
  });
  tileMotion.setIntervalSeconds(displayControls.getLocalPrefs().shiftSeconds);
}
