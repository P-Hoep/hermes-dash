import {colorRamp, palettes} from '../public/app/thinking.js';
import { buildCharts } from './build-charts.mjs';
import { buildGlanceTiles } from './build-glance-tiles.mjs';
import { buildThinkingTiles } from './build-thinking-tiles.mjs';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildSets04To09 } from './build-live-tiles-sets-04-09.mjs';
import { buildOliverMcpTiles } from './build-live-tiles-mcp.mjs';
import { buildZeroKeyFunTiles } from './build-live-tiles-fun.mjs';
import { buildExtendedLibraryTiles } from './build-live-tiles-extended.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const SEED_DIR = path.resolve(__dirname, '../seed-artifacts');

// Shared ultra-clean Windows Live Tile CSS base with automatic Day/Night + Palette support
const BASE_CSS = `
:root {
  --hd-font: "Segoe UI", -apple-system, BlinkMacSystemFont, Roboto, sans-serif;
  --bg-dark: linear-gradient(135deg, #0078d4, #005090);
  --bg-light: linear-gradient(135deg, #0f86e6, #0066b8);
  --fg: #ffffff;
  --muted: rgba(255, 255, 255, 0.8);
  --chip: rgba(255, 255, 255, 0.16);
  --accent: #38bdf8;
}
html, body {
  margin: 0; padding: 0; width: 100vw; height: 100vh; overflow: hidden;
  font-family: var(--hd-font);
  background: var(--bg-dark); color: var(--fg);
  -webkit-font-smoothing: antialiased;
  transition: background 0.45s ease, color 0.35s ease;
}
body.day { background: var(--bg-light); }
body.day.neutral { background: linear-gradient(145deg, #ffffff, #edf2f7); color: #0f172a; --muted: #475569; --chip: rgba(15,23,42,0.08); }
body.night.neutral { background: linear-gradient(145deg, #161f35, #0b1120); color: #f8fafc; --muted: rgba(248,250,252,0.72); --chip: rgba(255,255,255,0.1); }
.tile {
  position: relative; width: 100vw; height: 100vh; box-sizing: border-box;
  perspective: 1100px; overflow: hidden;
}
.flip {
  position: relative; width: 100%; height: 100%;
  transform-style: preserve-3d; transition: transform 0.85s cubic-bezier(.4, 0, .2, 1);
}
.flip.flipped { transform: rotateX(180deg); }
.face {
  position: absolute; inset: 0; width: 100%; height: 100%; box-sizing: border-box;
  padding: clamp(8px, 6.5vmin, 30px);
  display: flex; flex-direction: column; justify-content: space-between; gap: clamp(4px, 2.5vmin, 10px);
  background: var(--bg-dark);
  backface-visibility: hidden; -webkit-backface-visibility: hidden; overflow: hidden;
}
body.day .face { background: var(--bg-light); }
body.day.neutral .face { background: linear-gradient(145deg, #ffffff, #edf2f7); }
body.night.neutral .face { background: linear-gradient(145deg, #161f35, #0b1120); }
.face.back { transform: rotateX(180deg); justify-content: flex-start; }
.face.back .mid { justify-content: flex-start; }
.peek-track { position: relative; width: 100%; height: 100%; overflow: hidden; }
.peek-slides {
  width: 100%; height: 200%; display: flex; flex-direction: column;
  transition: transform 0.85s cubic-bezier(.22, 1, .36, 1);
}
.peek-slides.peeking { transform: translateY(-50%); }
.peek-pane {
  position: relative; width: 100%; height: 50%; box-sizing: border-box;
  display: flex; flex-direction: column; justify-content: space-between; overflow: hidden;
}
.top { display: flex; align-items: center; justify-content: space-between; gap: 6px; min-width: 0; }
.eyebrow {
  font-size: clamp(9px, 6.5vmin, 18px); font-weight: 700; letter-spacing: 0.08em;
  text-transform: uppercase; opacity: 0.85; overflow: hidden; text-overflow: ellipsis; white-space: nowrap;
}
.pill {
  padding: clamp(2px, 1.8vmin, 7px) clamp(6px, 3.5vmin, 14px); border-radius: 4px;
  background: var(--chip); font-size: clamp(9px, 5.2vmin, 15px); font-weight: 700;
  white-space: nowrap; flex-shrink: 0;
}
.mid {
  flex: 1; display: flex; flex-direction: column; justify-content: flex-start;
  gap: clamp(3px, 2.5vmin, 12px); min-height: 0;
  overflow-y: auto; overflow-x: hidden; scrollbar-width: none;
}
.mid::-webkit-scrollbar { display: none; }
.mid[style*="center"] { justify-content: safe center !important; }
.mid > * { flex-shrink: 0; }
.hero {
  font-size: clamp(24px, 24vmin, 108px); font-weight: 800; line-height: 1.02;
  letter-spacing: -0.03em; font-variant-numeric: tabular-nums;
  overflow: hidden; text-overflow: ellipsis; white-space: nowrap; flex-shrink: 0;
}
.big {
  font-size: clamp(14px, 12vmin, 46px); font-weight: 800; line-height: 1.15; letter-spacing: -0.02em;
}
.sub {
  font-size: clamp(11px, 7.2vmin, 23px); color: var(--muted); line-height: 1.35;
}
.icon-lg { font-size: clamp(18px, 15vmin, 72px); line-height: 1; flex-shrink: 0; }
.foot {
  display: flex; align-items: center; justify-content: space-between; gap: 8px; flex-shrink: 0;
  font-size: clamp(10px, 5.5vmin, 17px); font-weight: 600; opacity: 0.85;
  overflow: hidden; white-space: nowrap;
}
.foot > span:first-child { overflow: hidden; text-overflow: ellipsis; min-width: 0; }
.foot > span:last-child { flex-shrink: 0; }
@media (max-width: 215px) and (max-height: 185px) {
  .face { padding: 8px 10px; gap: 4px; }
  .pill, .foot, .top .eyebrow:nth-child(2) { display: none !important; }
  .eyebrow { font-size: 10px !important; }
  .hero { font-size: clamp(18px, 18vmin, 26px) !important; }
  .big { font-size: clamp(12px, 11vmin, 16px) !important; }
  .sub { font-size: clamp(10px, 7.8vmin, 13px) !important; }
  .icon-lg { font-size: 18px !important; }
  .photo-fg { padding: 8px 10px !important; }
}
.rows { display: flex; flex-direction: column; gap: clamp(5px, 2vmin, 12px); }
.row {
  display: flex; align-items: center; justify-content: space-between; gap: 8px;
  padding: clamp(5px, 2.5vmin, 13px) clamp(8px, 3.5vmin, 16px);
  border-radius: 4px; background: var(--chip);
  font-size: clamp(11px, 6.2vmin, 21px); font-weight: 600; min-width: 0;
}
.row span:first-child { overflow-x: auto; overflow-y: hidden; scrollbar-width: none; white-space: nowrap; min-width: 0; flex: 1; }
.row span:first-child::-webkit-scrollbar { display: none; }
.row span:last-child { opacity: 0.9; font-variant-numeric: tabular-nums; flex-shrink: 0; white-space: nowrap; }
.bar-track { height: clamp(8px, 1.8vmin, 14px); border-radius: 999px; background: var(--chip); overflow: hidden; }
.bar-fill { height: 100%; border-radius: 999px; background: #ffffff; transition: width 0.6s ease; }
body.day.neutral .bar-fill { background: #0078d4; }
.photo-bg {
  position: absolute; inset: 0; width: 100%; height: 100%; object-fit: cover;
}
.photo-scrim {
  position: absolute; inset: 0;
  background: linear-gradient(to top, rgba(4,7,16,0.88), rgba(4,7,16,0.28) 55%, rgba(4,7,16,0.12));
}
.photo-fg {
  position: relative; z-index: 2; padding: clamp(16px, 4.5vmin, 34px);
  height: 100%; box-sizing: border-box; display: flex; flex-direction: column; justify-content: space-between; color: #fff;
}
`;

const THEME_HELPER_JS = `
function applyTheme(d) {
  const t = (d && d.__theme) || {};
  const isDark = t.isDark !== false;
  document.body.classList.toggle('day', !isDark);
  document.body.classList.toggle('night', isDark);
  if (typeof t.customCss === 'string') {
    let tag = document.getElementById('hermes-tile-custom-css');
    if (!tag) {
      tag = document.createElement('style');
      tag.id = 'hermes-tile-custom-css';
      document.head.appendChild(tag);
    }
    if (tag.textContent !== t.customCss) tag.textContent = t.customCss;
  }
}
function safeUrl(u) {
  if (typeof u !== 'string') return '';
  const s = u.trim();
  if (s.startsWith('/assets/') || s.startsWith('https://') || s.startsWith('http://') || s.startsWith('data:image/') || s.startsWith('blob:')) return s;
  return '';
}
function setText(id, val) {
  const el = document.getElementById(id);
  if (el) el.textContent = val === undefined || val === null ? '' : String(val);
}
function startAutoScroll() {
  // Measure on changes only. A tile with no overflow needs no scroll timer.
  const selector = '.mid, .scroll-body, .face.back, .row span:first-child';
  const states = new WeakMap();
  let moving = [], timer, pending;
  function tick() {
    for (const { el, prop, max, state } of moving) {
      if (state.pause > 0) { state.pause--; continue; }
      state.pos = Math.min(max, Math.max(0, state.pos + state.dir * 1.1));
      el[prop] = state.pos;
      if (!state.pos || state.pos >= max) {
        state.dir = state.pos ? -1 : 1;
        state.pause = 26;
      }
    }
  }
  function measure() {
    pending = null;
    moving = [];
    if (!document.hidden) {
      for (const el of document.querySelectorAll(selector)) {
        const row = el.matches('.row span:first-child');
        const max = row ? el.scrollWidth - el.clientWidth : el.scrollHeight - el.clientHeight;
        if (max <= 4) continue;
        const state = states.get(el) || { pos: 0, dir: 1, pause: 22 };
        states.set(el, state);
        moving.push({ el, prop: row ? 'scrollLeft' : 'scrollTop', max, state });
      }
    }
    if (moving.length && !timer) timer = setInterval(tick, 45);
    if (!moving.length && timer) { clearInterval(timer); timer = null; }
  }
  function schedule() {
    if (!pending) pending = requestAnimationFrame(measure);
  }
  if (!document.querySelector(selector)) return;
  new MutationObserver(schedule).observe(document.body, { childList:true, subtree:true, characterData:true });
  window.addEventListener('resize', schedule);
  document.addEventListener('visibilitychange', measure);
  document.addEventListener('load', schedule, true);
  measure();
}
setTimeout(startAutoScroll, 500);
`;

function tileArtifact({ slug, name, description, tags, dataKeys, defaultData, bgDark, bgLight, neutral = false, html, extraCss = '', js }) {
  if (tags.includes('thinking')) {
    js = `function startThinkingMotion(start) {
  if (!window.HERMES_DATA?.__standby) return start();
  window.addEventListener('hermes:data', function resume(e) {
    if (e.detail?.__standby) return;
    window.removeEventListener('hermes:data', resume);
    start();
  });
}
let tune, tones;
function configureThinking(d) {
  tune = d?.tuning || {};
  tones = (${colorRamp.toString()})(d, ${JSON.stringify(palettes)});
  applyTheme(d);
}
configureThinking(window.HERMES_DATA);
window.addEventListener('hermes:data', e => configureThinking(e.detail));
` + js;
  }
  const colorCss = neutral
    ? ''
    : `:root { --bg-dark: ${bgDark}; --bg-light: ${bgLight || bgDark}; }`;
  return {
    slug,
    name,
    description,
    kind: 'html',
    tags: [...new Set(['live-tile', ...tags])],
    dataKeys,
    defaultData,
    html,
    css: `${BASE_CSS}\n${colorCss}\n${extraCss}`,
    js: `${THEME_HELPER_JS}\n${neutral ? "document.body.classList.add('neutral');" : ''}\n${js}`,
  };
}

// =========================================================================
// 01: HOME ASSISTANT LIVE TILES (ZERO FAKE HOUSES OR SECURITY SYSTEMS!)
// =========================================================================
const haTiles = [
  tileArtifact({
    slug: 'ha-home-overview',
    name: 'Home Status Live Tile',
    description: 'Simplified Windows Live Tile for real Home Assistant status. Expects dataKey "homeOverview": { title, lightsOn, totalLights, temp, status, highlights: [{ label, value }] }. Shows honest idle state when no real data is supplied.',
    tags: ['home-assistant', 'smart-home'],
    dataKeys: ['homeOverview'],
    defaultData: { homeOverview: { title: 'Home Assistant', status: 'Live Ready', highlights: [] } },
    bgDark: 'linear-gradient(135deg, #0078d4, #004e8c)',
    bgLight: 'linear-gradient(135deg, #0ea5e9, #0284c7)',
    html: `<div class="tile"><div class="flip" id="flip">
      <div class="face">
        <div class="top"><span class="eyebrow" id="title">HOME</span><span class="pill" id="status">Ready</span></div>
        <div class="mid"><div class="hero" id="metric">—</div><div class="sub" id="sub">Ask Hermes about lights or devices</div></div>
        <div class="foot"><span id="f1">Home Assistant</span><span id="f2"></span></div>
      </div>
      <div class="face back">
        <div class="top"><span class="eyebrow">DETAILS</span><span class="pill" id="count">0</span></div>
        <div class="mid"><div class="rows" id="rows"></div></div>
        <div class="foot"><span>Live Home State</span></div>
      </div>
    </div></div>`,
    js: `
let hasBack = false;
function render(raw) {
  applyTheme(raw);
  const d = (raw && raw.homeOverview) || raw || {};
  setText('title', d.title || 'Home Assistant');
  setText('status', d.status || (d.lightsOn !== undefined ? d.lightsOn + ' On' : 'Live'));
  if (d.lightsOn !== undefined) {
    setText('metric', d.lightsOn + (d.totalLights ? '/' + d.totalLights : ''));
    setText('sub', d.lightsOn === 1 ? 'Light currently on' : 'Lights currently on');
  } else if (d.temp !== undefined) {
    setText('metric', d.temp + '°');
    setText('sub', d.summary || 'Indoor temperature');
  } else {
    setText('metric', '🏠');
    setText('sub', d.summary || 'Connected to Home Assistant');
  }
  setText('f2', d.temp !== undefined ? d.temp + '°' : (d.updatedAt || ''));
  const list = Array.isArray(d.highlights) ? d.highlights.slice(0, 3) : [];
  hasBack = list.length > 0;
  setText('count', list.length + ' items');
  const rows = document.getElementById('rows');
  rows.innerHTML = '';
  list.forEach(it => {
    const r = document.createElement('div'); r.className = 'row';
    const a = document.createElement('span'); a.textContent = String(it.label || it.name || '');
    const b = document.createElement('span'); b.textContent = String(it.value || it.state || '');
    r.append(a, b); rows.appendChild(r);
  });
}
render(window.HERMES_DATA || {});
window.addEventListener('hermes:data', e => render(e.detail || {}));
setInterval(() => { if (hasBack) document.getElementById('flip').classList.toggle('flipped'); }, 7500);
`,
  }),
  tileArtifact({
    slug: 'ha-lights-control-board',
    name: 'Lights Live Tile',
    description: 'Clean Windows Live Tile showing real Home Assistant lights/switches. Expects dataKey "lightsBoard": { title, rooms: [{ name, on, brightness }] }.',
    tags: ['home-assistant', 'lights'],
    dataKeys: ['lightsBoard'],
    defaultData: { lightsBoard: { title: 'Lights', rooms: [] } },
    bgDark: 'linear-gradient(135deg, #d97706, #92400e)',
    bgLight: 'linear-gradient(135deg, #f59e0b, #d97706)',
    html: `<div class="tile"><div class="face">
      <div class="top"><span class="eyebrow" id="title">LIGHTS</span><span class="pill" id="badge">0 On</span></div>
      <div class="mid" id="mid"><div class="rows" id="rows"></div><div class="sub" id="empty">No lights reported yet</div></div>
      <div class="foot"><span>Home Assistant</span><span id="total"></span></div>
    </div></div>`,
    js: `
function render(raw) {
  applyTheme(raw);
  const d = (raw && raw.lightsBoard) || raw || {};
  setText('title', d.title || 'Lights');
  const rooms = Array.isArray(d.rooms) ? d.rooms : [];
  const onCount = rooms.filter(r => r.on || r.state === 'on').length;
  setText('badge', rooms.length ? onCount + ' On' : 'Idle');
  setText('total', rooms.length ? rooms.length + ' checked' : '');
  const rows = document.getElementById('rows');
  const empty = document.getElementById('empty');
  rows.innerHTML = '';
  empty.style.display = rooms.length ? 'none' : 'block';
  rooms.slice(0, 4).forEach(r => {
    const row = document.createElement('div'); row.className = 'row';
    const isOn = Boolean(r.on || r.state === 'on');
    const a = document.createElement('span'); a.textContent = (isOn ? '💡 ' : '○ ') + String(r.name || 'Light');
    const b = document.createElement('span'); b.textContent = isOn ? (r.brightness ? r.brightness + '%' : 'ON') : 'OFF';
    row.append(a, b); rows.appendChild(row);
  });
}
render(window.HERMES_DATA || {});
window.addEventListener('hermes:data', e => render(e.detail || {}));
`,
  }),
  tileArtifact({
    slug: 'ha-climate-thermostat',
    name: 'Climate Live Tile',
    description: 'Bold Thermostat Windows Live Tile. Expects dataKey "climateThermostat": { room, currentTemp, targetTemp, mode, humidity }.',
    tags: ['home-assistant', 'climate'],
    dataKeys: ['climateThermostat'],
    defaultData: { climateThermostat: { room: 'Climate', mode: 'Standby' } },
    bgDark: 'linear-gradient(135deg, #008272, #005248)',
    bgLight: 'linear-gradient(135deg, #14b8a6, #0d9488)',
    html: `<div class="tile"><div class="face">
      <div class="top"><span class="eyebrow" id="room">CLIMATE</span><span class="pill" id="mode">Standby</span></div>
      <div class="mid"><div class="hero" id="temp">—°</div><div class="sub" id="target">Waiting for thermostat reading</div></div>
      <div class="foot"><span id="hum"></span><span>Thermostat</span></div>
    </div></div>`,
    js: `
function render(raw) {
  applyTheme(raw);
  const d = (raw && raw.climateThermostat) || raw || {};
  setText('room', d.room || 'Climate');
  setText('mode', d.mode || 'Standby');
  setText('temp', d.currentTemp !== undefined ? Math.round(d.currentTemp) + '°' : '—°');
  setText('target', d.targetTemp !== undefined ? 'Target ' + Math.round(d.targetTemp) + '°' : (d.status || 'No reading yet'));
  setText('hum', d.humidity !== undefined ? 'Humidity ' + d.humidity + '%' : '');
}
render(window.HERMES_DATA || {});
window.addEventListener('hermes:data', e => render(e.detail || {}));
`,
  }),
  tileArtifact({
    slug: 'ha-security-camera-wall',
    name: 'Camera Snapshot Live Tile',
    description: 'Clean Camera Live Tile showing a real camera snapshot URL with peek caption. Expects dataKey "securityCameraWall": { name, imageUrl, status, lastEvent }.',
    tags: ['home-assistant', 'camera'],
    dataKeys: ['securityCameraWall'],
    defaultData: { securityCameraWall: { name: 'Camera', status: 'No feed selected' } },
    bgDark: 'linear-gradient(135deg, #1e293b, #0f172a)',
    bgLight: 'linear-gradient(135deg, #334155, #1e293b)',
    html: `<div class="tile"><img id="img" class="photo-bg" style="display:none"><div class="photo-scrim"></div>
      <div class="photo-fg">
        <div class="top"><span class="eyebrow" id="name">CAMERA</span><span class="pill" id="status">Idle</span></div>
        <div class="mid"><div class="sub" id="event">No camera image loaded</div></div>
        <div class="foot"><span id="ts"></span><span>Live View</span></div>
      </div>
    </div>`,
    js: `
function render(raw) {
  applyTheme(raw);
  const d = (raw && raw.securityCameraWall) || raw || {};
  const cam = Array.isArray(d.cameras) && d.cameras[0] ? d.cameras[0] : d;
  setText('name', cam.name || d.title || 'Camera');
  setText('status', cam.status || 'Idle');
  setText('event', cam.lastEvent || d.lastEvent || '');
  setText('ts', cam.updatedAt || '');
  const img = document.getElementById('img');
  const u = safeUrl(cam.imageUrl || cam.url || '');
  if (u) { img.src = u; img.style.display = 'block'; } else { img.style.display = 'none'; }
}
render(window.HERMES_DATA || {});
window.addEventListener('hermes:data', e => render(e.detail || {}));
`,
  }),
  tileArtifact({
    slug: 'ha-energy-solar-monitor',
    name: 'Power & Energy Live Tile',
    description: 'Clean Power Usage Live Tile. Expects dataKey "energySolarMonitor": { currentKw, dailyKwh, label, status }.',
    tags: ['home-assistant', 'energy'],
    dataKeys: ['energySolarMonitor'],
    defaultData: { energySolarMonitor: { label: 'Power', status: 'Waiting for meter' } },
    bgDark: 'linear-gradient(135deg, #107c10, #094d09)',
    bgLight: 'linear-gradient(135deg, #10b981, #059669)',
    html: `<div class="tile"><div class="face">
      <div class="top"><span class="eyebrow" id="lbl">ENERGY</span><span class="pill" id="st">Live</span></div>
      <div class="mid"><div class="hero" id="kw">—</div><div class="sub" id="sub">No power meter data</div></div>
      <div class="foot"><span id="day"></span><span>Home Energy</span></div>
    </div></div>`,
    js: `
function render(raw) {
  applyTheme(raw);
  const d = (raw && raw.energySolarMonitor) || raw || {};
  setText('lbl', d.label || 'Energy');
  setText('st', d.status || 'Live');
  setText('kw', d.currentKw !== undefined ? d.currentKw + ' kW' : '⚡');
  setText('sub', d.currentKw !== undefined ? 'Current draw' : (d.status || 'Waiting for meter data'));
  setText('day', d.dailyKwh !== undefined ? d.dailyKwh + ' kWh today' : '');
}
render(window.HERMES_DATA || {});
window.addEventListener('hermes:data', e => render(e.detail || {}));
`,
  }),
  tileArtifact({
    slug: 'ha-presence-arrivals',
    name: 'Presence & Locks Live Tile',
    description: 'Clean Presence & Entry Live Tile. Expects dataKey "presenceArrivals": { people: [{ name, state }], locks: [{ name, locked }] }.',
    tags: ['home-assistant', 'presence'],
    dataKeys: ['presenceArrivals'],
    defaultData: { presenceArrivals: { people: [], locks: [] } },
    bgDark: 'linear-gradient(135deg, #4338ca, #2e258c)',
    bgLight: 'linear-gradient(135deg, #6366f1, #4f46e5)',
    html: `<div class="tile"><div class="face">
      <div class="top"><span class="eyebrow">PRESENCE & ENTRY</span><span class="pill" id="pill">Standby</span></div>
      <div class="mid"><div class="rows" id="rows"></div><div class="sub" id="empty">No presence sensors queried</div></div>
      <div class="foot"><span>Home Assistant</span><span id="foot2"></span></div>
    </div></div>`,
    js: `
function render(raw) {
  applyTheme(raw);
  const d = (raw && raw.presenceArrivals) || raw || {};
  const people = Array.isArray(d.people) ? d.people : [];
  const locks = Array.isArray(d.locks) ? d.locks : [];
  const items = [
    ...people.map(p => ({ label: String(p.name || ''), value: String(p.state || '') })),
    ...locks.map(l => ({ label: String(l.name || ''), value: l.locked ? 'Locked' : 'Unlocked' })),
  ];
  setText('pill', items.length ? items.length + ' Active' : 'Standby');
  const rows = document.getElementById('rows');
  const empty = document.getElementById('empty');
  rows.innerHTML = '';
  empty.style.display = items.length ? 'none' : 'block';
  items.slice(0, 4).forEach(it => {
    const r = document.createElement('div'); r.className = 'row';
    const a = document.createElement('span'); a.textContent = it.label;
    const b = document.createElement('span'); b.textContent = it.value;
    r.append(a, b); rows.appendChild(r);
  });
}
render(window.HERMES_DATA || {});
window.addEventListener('hermes:data', e => render(e.detail || {}));
`,
  }),
];

// =========================================================================
// 02: MUSIC, JELLYFIN, AUDIOBOOKSHELF & DOWNLOADS LIVE TILES (NO FAKE SONGS!)
// =========================================================================
const mediaTiles = [
  tileArtifact({
    slug: 'music-now-playing-vinyl',
    name: 'Now Playing Live Tile',
    description: 'Clean Windows Live Tile for Music Assistant / Navidrome. Expects dataKey "nowPlaying": { isPlaying, title, artist, album, albumArt, player, progressPercent }. Shows clean Idle state when nothing is playing.',
    tags: ['music-assistant', 'navidrome', 'music'],
    dataKeys: ['nowPlaying'],
    defaultData: { nowPlaying: { isPlaying: false } },
    bgDark: 'linear-gradient(135deg, #b4009e, #6b005e)',
    bgLight: 'linear-gradient(135deg, #db2777, #be185d)',
    extraCss: `.eq{display:flex;align-items:flex-end;gap:4px;height:22px}.eq i{display:block;width:4px;border-radius:2px;background:#fff;height:6px}.eq.on i{animation:eq .7s ease-in-out infinite alternate}.eq.on i:nth-child(2){animation-delay:.18s}.eq.on i:nth-child(3){animation-delay:.35s}.eq.on i:nth-child(4){animation-delay:.12s}@keyframes eq{from{height:5px}to{height:22px}}`,
    html: `<div class="tile"><img id="art" class="photo-bg" style="display:none"><div class="photo-scrim" id="scrim" style="display:none"></div>
      <div class="face" style="position:relative;z-index:2">
        <div class="top"><span class="eyebrow" id="player">MUSIC</span><div class="eq" id="eq"><i></i><i></i><i></i><i></i></div></div>
        <div class="mid"><div class="big" id="title">Nothing Playing</div><div class="sub" id="artist">Ask Hermes to play music</div><div class="bar-track" id="barWrap" style="display:none"><div class="bar-fill" id="bar" style="width:0%"></div></div></div>
        <div class="foot"><span id="album">Music Assistant</span><span id="state">Idle</span></div>
      </div>
    </div>`,
    js: `
function render(raw) {
  applyTheme(raw);
  const d = (raw && raw.nowPlaying) || raw || {};
  const playing = Boolean(d.isPlaying && d.title);
  setText('player', d.player || d.source || 'Music');
  setText('title', d.title || 'Nothing Playing');
  setText('artist', d.artist || (playing ? '' : 'Speakers are idle'));
  setText('album', d.album || 'Music Assistant');
  setText('state', playing ? 'Playing' : 'Idle');
  document.getElementById('eq').classList.toggle('on', playing);
  const art = document.getElementById('art');
  const scrim = document.getElementById('scrim');
  const u = safeUrl(d.albumArt || d.imageUrl || '');
  if (u && playing) { art.src = u; art.style.display = 'block'; scrim.style.display = 'block'; }
  else { art.style.display = 'none'; scrim.style.display = 'none'; }
  const barWrap = document.getElementById('barWrap');
  const bar = document.getElementById('bar');
  let pct = d.progressPercent;
  if (pct === undefined && d.durationSeconds > 0 && d.positionSeconds !== undefined) {
    pct = Math.round((d.positionSeconds / d.durationSeconds) * 100);
  }
  if (playing && Number.isFinite(pct)) {
    barWrap.style.display = 'block';
    bar.style.width = Math.max(0, Math.min(100, pct)) + '%';
  } else {
    barWrap.style.display = 'none';
  }
}
render(window.HERMES_DATA || {});
window.addEventListener('hermes:data', e => render(e.detail || {}));
`,
  }),
  tileArtifact({
    slug: 'music-queue-speakers',
    name: 'Speakers & Queue Live Tile',
    description: 'Clean Speaker Groups & Volume Live Tile. Expects dataKey "speakers": { groups: [{ name, state, volume }] }.',
    tags: ['music-assistant', 'speakers'],
    dataKeys: ['speakers'],
    defaultData: { speakers: { groups: [] } },
    bgDark: 'linear-gradient(135deg, #6b21a8, #451470)',
    bgLight: 'linear-gradient(135deg, #8b5cf6, #7c3aed)',
    html: `<div class="tile"><div class="face">
      <div class="top"><span class="eyebrow">SPEAKERS</span><span class="pill" id="cnt">Idle</span></div>
      <div class="mid"><div class="rows" id="rows"></div><div class="sub" id="empty">No active speaker groups</div></div>
      <div class="foot"><span>Music Assistant</span></div>
    </div></div>`,
    js: `
function render(raw) {
  applyTheme(raw);
  const d = (raw && raw.speakers) || raw || {};
  const list = Array.isArray(d.groups) ? d.groups : Array.isArray(d.players) ? d.players : [];
  setText('cnt', list.length ? list.length + ' Players' : 'Idle');
  const rows = document.getElementById('rows');
  const empty = document.getElementById('empty');
  rows.innerHTML = '';
  empty.style.display = list.length ? 'none' : 'block';
  list.slice(0, 4).forEach(g => {
    const r = document.createElement('div'); r.className = 'row';
    const a = document.createElement('span'); a.textContent = String(g.name || 'Speaker');
    const b = document.createElement('span'); b.textContent = g.volume !== undefined ? g.volume + '%' : String(g.state || 'Idle');
    r.append(a, b); rows.appendChild(r);
  });
}
render(window.HERMES_DATA || {});
window.addEventListener('hermes:data', e => render(e.detail || {}));
`,
  }),
  tileArtifact({
    slug: 'jellyfin-movie-night',
    name: 'Movie Spotlight Live Tile',
    description: 'Cinema Poster Peek Live Tile for Jellyfin. Expects dataKey "movie": { title, year, rating, runtimeMinutes, synopsis, posterUrl }.',
    tags: ['jellyfin', 'movies'],
    dataKeys: ['movie'],
    defaultData: { movie: {} },
    bgDark: 'linear-gradient(135deg, #1e1b4b, #0f172a)',
    bgLight: 'linear-gradient(135deg, #312e81, #1e1b4b)',
    html: `<div class="tile"><div class="peek-track"><div class="peek-slides" id="slides">
      <div class="peek-pane"><img id="poster" class="photo-bg" style="display:none"><div class="photo-scrim"></div>
        <div class="photo-fg">
          <div class="top"><span class="eyebrow">JELLYFIN</span><span class="pill" id="rating"></span></div>
          <div class="mid"><div class="big" id="title">Movie Night</div><div class="sub" id="meta">Ask Hermes for a movie pick</div></div>
        </div>
      </div>
      <div class="peek-pane" style="padding:clamp(16px,4.5vmin,36px)">
        <div class="top"><span class="eyebrow">SYNOPSIS</span><span class="pill" id="year"></span></div>
        <div class="mid"><div class="sub" id="syn"></div></div>
        <div class="foot"><span>Jellyfin Library</span></div>
      </div>
    </div></div></div>`,
    js: `
let hasSyn = false;
function render(raw) {
  applyTheme(raw);
  const m = (raw && raw.movie) || raw || {};
  setText('title', m.title || 'Movie Night');
  setText('rating', m.rating ? '★ ' + m.rating : 'Ready');
  setText('year', m.year || '');
  setText('meta', [m.year, m.runtimeMinutes ? m.runtimeMinutes + ' min' : ''].filter(Boolean).join(' · ') || 'Ask Hermes for a movie pick');
  setText('syn', m.synopsis || m.overview || '');
  hasSyn = Boolean(m.synopsis || m.overview);
  const img = document.getElementById('poster');
  const u = safeUrl(m.backdropUrl || m.posterUrl || '');
  if (u) { img.src = u; img.style.display = 'block'; } else { img.style.display = 'none'; }
}
render(window.HERMES_DATA || {});
window.addEventListener('hermes:data', e => render(e.detail || {}));
setInterval(() => { if (hasSyn) document.getElementById('slides').classList.toggle('peeking'); }, 8000);
`,
  }),
  tileArtifact({
    slug: 'jellyfin-recently-added',
    name: 'Recently Added Live Tile',
    description: 'Clean Jellyfin Recently Added Live Tile. Expects dataKey "recentlyAdded": { items: [{ title, year, type }] }.',
    tags: ['jellyfin', 'media'],
    dataKeys: ['recentlyAdded'],
    defaultData: { recentlyAdded: { items: [] } },
    bgDark: 'linear-gradient(135deg, #0284c7, #0c4a6e)',
    bgLight: 'linear-gradient(135deg, #38bdf8, #0284c7)',
    html: `<div class="tile"><div class="face">
      <div class="top"><span class="eyebrow">RECENTLY ADDED</span><span class="pill" id="cnt">Jellyfin</span></div>
      <div class="mid"><div class="rows" id="rows"></div><div class="sub" id="empty">No items loaded</div></div>
      <div class="foot"><span>Media Library</span></div>
    </div></div>`,
    js: `
function render(raw) {
  applyTheme(raw);
  const d = (raw && raw.recentlyAdded) || raw || {};
  const items = Array.isArray(d.items) ? d.items : [];
  setText('cnt', items.length ? items.length + ' New' : 'Jellyfin');
  const rows = document.getElementById('rows');
  const empty = document.getElementById('empty');
  rows.innerHTML = '';
  empty.style.display = items.length ? 'none' : 'block';
  items.slice(0, 4).forEach(it => {
    const r = document.createElement('div'); r.className = 'row';
    const a = document.createElement('span'); a.textContent = String(it.title || '');
    const b = document.createElement('span'); b.textContent = String(it.year || it.type || '');
    r.append(a, b); rows.appendChild(r);
  });
}
render(window.HERMES_DATA || {});
window.addEventListener('hermes:data', e => render(e.detail || {}));
`,
  }),
  tileArtifact({
    slug: 'audiobookshelf-chapter-tracker',
    name: 'Audiobook Live Tile',
    description: 'Clean Audiobookshelf Listening Live Tile. Expects dataKey "audiobook": { title, author, chapter, progressPercent, remainingLabel, coverUrl }.',
    tags: ['audiobookshelf', 'books'],
    dataKeys: ['audiobook'],
    defaultData: { audiobook: {} },
    bgDark: 'linear-gradient(135deg, #9a3412, #5c1f0a)',
    bgLight: 'linear-gradient(135deg, #ea580c, #c2410c)',
    html: `<div class="tile"><div class="face">
      <div class="top"><span class="eyebrow">AUDIOBOOK</span><span class="pill" id="pct">Idle</span></div>
      <div class="mid"><div class="big" id="title">No Active Book</div><div class="sub" id="author">Audiobookshelf ready</div><div class="bar-track" id="bw" style="display:none"><div class="bar-fill" id="bf" style="width:0%"></div></div></div>
      <div class="foot"><span id="chap"></span><span id="rem"></span></div>
    </div></div>`,
    js: `
function render(raw) {
  applyTheme(raw);
  const b = (raw && raw.audiobook) || raw || {};
  setText('title', b.title || 'No Active Book');
  setText('author', b.author || 'Audiobookshelf ready');
  setText('chap', b.chapter || '');
  setText('rem', b.remainingLabel || '');
  if (b.progressPercent !== undefined) {
    const p = Math.max(0, Math.min(100, Math.round(b.progressPercent)));
    setText('pct', p + '%');
    document.getElementById('bw').style.display = 'block';
    document.getElementById('bf').style.width = p + '%';
  } else {
    setText('pct', b.title ? 'Listening' : 'Idle');
    document.getElementById('bw').style.display = 'none';
  }
}
render(window.HERMES_DATA || {});
window.addEventListener('hermes:data', e => render(e.detail || {}));
`,
  }),
  tileArtifact({
    slug: 'media-downloads-queue',
    name: 'Downloads Live Tile',
    description: 'Clean qBittorrent / Media Downloads Live Tile. Expects dataKey "downloads": { downloadSpeedMBps, items: [{ name, progress, state }] }.',
    tags: ['qbittorrent', 'downloads'],
    dataKeys: ['downloads'],
    defaultData: { downloads: { items: [] } },
    bgDark: 'linear-gradient(135deg, #0f766e, #115e59)',
    bgLight: 'linear-gradient(135deg, #14b8a6, #0d9488)',
    html: `<div class="tile"><div class="face">
      <div class="top"><span class="eyebrow">DOWNLOADS</span><span class="pill" id="spd">Idle</span></div>
      <div class="mid"><div class="rows" id="rows"></div><div class="sub" id="empty">No active downloads</div></div>
      <div class="foot"><span>qBittorrent</span><span id="cnt"></span></div>
    </div></div>`,
    js: `
function render(raw) {
  applyTheme(raw);
  const d = (raw && raw.downloads) || raw || {};
  const items = Array.isArray(d.items) ? d.items : [];
  setText('spd', d.downloadSpeedMBps ? d.downloadSpeedMBps + ' MB/s' : (items.length ? items.length + ' Active' : 'Idle'));
  setText('cnt', items.length ? items.length + ' queued' : '');
  const rows = document.getElementById('rows');
  const empty = document.getElementById('empty');
  rows.innerHTML = '';
  empty.style.display = items.length ? 'none' : 'block';
  items.slice(0, 3).forEach(it => {
    const r = document.createElement('div'); r.className = 'row';
    const a = document.createElement('span'); a.textContent = String(it.name || '').slice(0, 28);
    const b = document.createElement('span'); b.textContent = it.progress !== undefined ? Math.round(it.progress) + '%' : String(it.state || '');
    r.append(a, b); rows.appendChild(r);
  });
}
render(window.HERMES_DATA || {});
window.addEventListener('hermes:data', e => render(e.detail || {}));
`,
  }),
];

// =========================================================================
// 03: WEATHER, FORECAST & HEADLINES LIVE TILES (100% LIVE FEED WIRED!)
// =========================================================================
const weatherTiles = [
  tileArtifact({
    slug: 'weather-current-hero',
    name: 'Weather Live Tile',
    description: 'Iconic Windows Live Tile for live current weather (auto-flips between giant temp/condition and feels-like/wind/humidity). Wired directly to autoRefresh weather feed ("weather" / "weatherCurrent").',
    tags: ['weather', 'live-feed'],
    dataKeys: ['weather', 'weatherCurrent'],
    defaultData: { weather: { location: 'Weather', conditionText: 'Waiting for live feed' } },
    bgDark: 'linear-gradient(135deg, #0369a1, #0c4a6e)',
    bgLight: 'linear-gradient(135deg, #38bdf8, #0284c7)',
    html: `<div class="tile"><div class="flip" id="flip">
      <div class="face">
        <div class="top"><span class="eyebrow" id="loc">WEATHER</span><span class="icon-lg" id="ico" style="font-size:clamp(28px,7vmin,56px)">☁️</span></div>
        <div class="mid"><div class="hero" id="temp">—°</div><div class="sub" id="cond">Loading live weather…</div></div>
        <div class="foot"><span id="hl"></span><span id="upd"></span></div>
      </div>
      <div class="face back">
        <div class="top"><span class="eyebrow" id="loc2">DETAILS</span><span class="pill">LIVE</span></div>
        <div class="mid"><div class="rows" id="rows"></div></div>
        <div class="foot"><span id="cond2"></span><span>Open-Meteo</span></div>
      </div>
    </div></div>`,
    js: `
const ICONS = { sunny: '☀️', cloudy: '☁️', rain: '🌧️', snow: '❄️', storm: '⛈️', night: '🌙' };
let ready = false;
function render(raw) {
  applyTheme(raw);
  const w = (raw && (raw.weatherCurrent || raw.weather || raw['weather.current'])) || raw || {};
  setText('loc', (w.location || 'Weather').split(',')[0]);
  setText('loc2', w.location || 'Details');
  setText('ico', ICONS[w.condition] || '☁️');
  const t = w.temperature !== undefined ? w.temperature : w.temp;
  setText('temp', t !== undefined ? Math.round(t) + (w.unit || '°') : '—°');
  setText('cond', w.conditionText || w.description || 'Live Weather');
  setText('cond2', w.conditionText || '');
  setText('hl', (w.high !== undefined && w.low !== undefined) ? 'H ' + w.high + '° · L ' + w.low + '°' : '');
  setText('upd', w.updatedAt ? new Date(w.updatedAt).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' }) : '');
  ready = t !== undefined;
  const rows = document.getElementById('rows');
  rows.innerHTML = '';
  [
    ['Feels Like', w.feelsLike !== undefined ? w.feelsLike + '°' : null],
    ['Wind', w.windSpeed !== undefined ? w.windSpeed + ' ' + (w.windUnit || 'mph') : null],
    ['Humidity', w.humidity !== undefined ? w.humidity + '%' : null],
  ].filter(x => x[1]).forEach(([k, v]) => {
    const r = document.createElement('div'); r.className = 'row';
    const a = document.createElement('span'); a.textContent = k;
    const b = document.createElement('span'); b.textContent = v;
    r.append(a, b); rows.appendChild(r);
  });
}
render(window.HERMES_DATA || {});
window.addEventListener('hermes:data', e => render(e.detail || {}));
setInterval(() => { if (ready) document.getElementById('flip').classList.toggle('flipped'); }, 8000);
`,
  }),
  tileArtifact({
    slug: 'weather-7day-forecast',
    name: 'Forecast Live Tile',
    description: 'Clean 5-Day Forecast Windows Live Tile wired directly to live weather feed ("weatherForecast" / "forecast").',
    tags: ['weather', 'forecast', 'live-feed'],
    dataKeys: ['weatherForecast', 'forecast'],
    defaultData: { weatherForecast: { days: [] } },
    bgDark: 'linear-gradient(135deg, #1d4ed8, #1e3a8a)',
    bgLight: 'linear-gradient(135deg, #3b82f6, #2563eb)',
    html: `<div class="tile"><div class="face">
      <div class="top"><span class="eyebrow" id="loc">FORECAST</span><span class="pill">5-DAY</span></div>
      <div class="mid"><div class="rows" id="rows"></div></div>
      <div class="foot"><span>Live Forecast</span><span id="unit"></span></div>
    </div></div>`,
    js: `
const ICONS = { sunny: '☀️', cloudy: '☁️', rain: '🌧️', snow: '❄️', storm: '⛈️', night: '🌙' };
function render(raw) {
  applyTheme(raw);
  const f = (raw && (raw.weatherForecast || raw.forecast || raw['weather.forecast'])) || raw || {};
  setText('loc', (f.location || 'Forecast').split(',')[0]);
  setText('unit', f.unit || '°F');
  const days = Array.isArray(f.days) ? f.days.slice(0, 5) : [];
  const rows = document.getElementById('rows');
  rows.innerHTML = '';
  days.forEach(d => {
    const r = document.createElement('div'); r.className = 'row';
    const a = document.createElement('span'); a.textContent = (ICONS[d.condition] || '☁️') + ' ' + String(d.day || '');
    const b = document.createElement('span'); b.textContent = d.high + '° / ' + d.low + '°' + (d.precipProb >= 20 ? ' · ' + d.precipProb + '%' : '');
    r.append(a, b); rows.appendChild(r);
  });
}
render(window.HERMES_DATA || {});
window.addEventListener('hermes:data', e => render(e.detail || {}));
`,
  }),
  tileArtifact({
    slug: 'weather-severe-alert',
    name: 'Weather Alert Live Tile',
    description: 'High-contrast Severe Weather Alert Live Tile. Expects dataKey "weatherAlert": { severity, headline, area, expires }.',
    tags: ['weather', 'alert'],
    dataKeys: ['weatherAlert'],
    defaultData: { weatherAlert: { severity: 'Advisory', headline: 'No Active Alerts' } },
    bgDark: 'linear-gradient(135deg, #c50f1f, #7f0914)',
    bgLight: 'linear-gradient(135deg, #ef4444, #dc2626)',
    html: `<div class="tile"><div class="face">
      <div class="top"><span class="eyebrow">WEATHER ALERT</span><span class="pill" id="sev">Advisory</span></div>
      <div class="mid"><div class="big" id="hl">No Active Alerts</div><div class="sub" id="area"></div></div>
      <div class="foot"><span id="exp"></span><span>⚠️</span></div>
    </div></div>`,
    js: `
function render(raw) {
  applyTheme(raw);
  const a = (raw && (raw.weatherAlert || raw['weather.alert'])) || raw || {};
  setText('sev', a.severity || 'Advisory');
  setText('hl', a.headline || a.title || 'No Active Alerts');
  setText('area', a.area || a.summary || '');
  setText('exp', a.expires || '');
}
render(window.HERMES_DATA || {});
window.addEventListener('hermes:data', e => render(e.detail || {}));
`,
  }),
  tileArtifact({
    slug: 'morning-daily-briefing',
    name: 'Daily Briefing Live Tile',
    description: 'Clean Morning Briefing Live Tile combining live local clock, live weather summary, and top headline.',
    tags: ['briefing', 'clock', 'weather'],
    dataKeys: ['weather', 'news', 'briefing'],
    defaultData: { briefing: { greeting: 'Good Day' } },
    bgDark: 'linear-gradient(135deg, #4338ca, #1e1b4b)',
    bgLight: 'linear-gradient(135deg, #6366f1, #4f46e5)',
    html: `<div class="tile"><div class="face">
      <div class="top"><span class="eyebrow" id="greet">BRIEFING</span><span class="pill" id="wx"></span></div>
      <div class="mid"><div class="hero" id="clk">12:00</div><div class="sub" id="hl"></div></div>
      <div class="foot"><span id="dt"></span><span>Live</span></div>
    </div></div>`,
    js: `
function tick() {
  const now = new Date();
  const h = now.getHours();
  setText('greet', h < 12 ? 'Good Morning' : h < 18 ? 'Good Afternoon' : 'Good Evening');
  setText('clk', now.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' }));
  setText('dt', now.toLocaleDateString([], { weekday: 'short', month: 'short', day: 'numeric' }));
}
tick(); setInterval(tick, 1000);
function render(raw) {
  applyTheme(raw);
  const w = raw && (raw.weatherCurrent || raw.weather);
  const n = raw && raw.news;
  if (w && w.temperature !== undefined) setText('wx', Math.round(w.temperature) + (w.unit || '°') + ' ' + (w.conditionText || ''));
  const top = n && Array.isArray(n.headlines) && n.headlines[0] ? n.headlines[0].title : (raw?.briefing?.note || '');
  setText('hl', top);
}
render(window.HERMES_DATA || {});
window.addEventListener('hermes:data', e => render(e.detail || {}));
`,
  }),
  tileArtifact({
    slug: 'news-ticker-headlines',
    name: 'Headlines Live Tile',
    description: 'Iconic Windows Live Tile headline cycler! Smoothly flips one giant readable real RSS headline at a time. Wired directly to live RSS feed ("news" / "headlines").',
    tags: ['news', 'rss', 'live-feed'],
    dataKeys: ['news', 'headlines'],
    defaultData: { news: { deskTitle: 'Headlines', headlines: [] } },
    bgDark: 'linear-gradient(135deg, #b91c1c, #7f1d1d)',
    bgLight: 'linear-gradient(135deg, #dc2626, #b91c1c)',
    extraCss: `.fade{transition:opacity .45s ease,transform .45s ease}.fade.out{opacity:0;transform:translateY(10px)}.news-hl{font-size:clamp(12px,8.4vmin,30px);font-weight:800;line-height:1.22;letter-spacing:-0.015em}`,
    html: `<div class="tile"><div class="face">
      <div class="top"><span class="eyebrow" id="desk">HEADLINES</span></div>
      <div class="mid fade" id="story" style="justify-content:flex-start"><div class="news-hl" id="hl"></div><div class="sub" id="src"></div></div>
      <div class="foot"><span id="time"></span></div>
    </div></div>`,
    js: `
let list = [], pos = 0, painted = false;
function paintNow() {
  if (!list.length) return;
  const it = list[pos % list.length];
  setText('hl', it.title || '');
  setText('src', it.source || '');
  pos++;
  painted = true;
}
function showOne() {
  if (!list.length) return;
  if (!painted) { paintNow(); return; }
  const box = document.getElementById('story');
  box.classList.add('out');
  setTimeout(() => {
    paintNow();
    box.classList.remove('out');
  }, 260);
}
function render(raw) {
  applyTheme(raw);
  const n = (raw && (raw.news || raw['news.headlines'])) || raw || {};
  setText('desk', n.deskTitle || 'Headlines');
  const arr = Array.isArray(n.headlines) ? n.headlines : (Array.isArray(raw?.headlines) ? raw.headlines : []);
  if (arr.length) {
    list = arr.slice(0, 10);
    pos = 0;
    paintNow();
  }
  setText('time', n.updatedAt ? new Date(n.updatedAt).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' }) : '');
}
render(window.HERMES_DATA || {});
window.addEventListener('hermes:data', e => render(e.detail || {}));
setInterval(showOne, 7000);
`,
  }),
  tileArtifact({
    slug: 'sports-live-scoreboard',
    name: 'Sports Score Live Tile',
    description: 'Clean Broadcast Scorebug Live Tile. Expects dataKey "sports": { league, home, away, homeScore, awayScore, clock, status }.',
    tags: ['sports', 'scoreboard'],
    dataKeys: ['sports'],
    defaultData: { sports: { league: 'Sports', status: 'No game loaded' } },
    bgDark: 'linear-gradient(135deg, #065f46, #064e3b)',
    bgLight: 'linear-gradient(135deg, #059669, #047857)',
    html: `<div class="tile"><div class="face">
      <div class="top"><span class="eyebrow" id="lg">SPORTS</span><span class="pill" id="clk">Live</span></div>
      <div class="mid"><div class="rows" id="rows"></div><div class="sub" id="empty">Ask Hermes for a live score</div></div>
      <div class="foot"><span id="st"></span><span>Scoreboard</span></div>
    </div></div>`,
    js: `
function render(raw) {
  applyTheme(raw);
  const s = (raw && (raw.sports || raw['sports.scoreboard'])) || raw || {};
  setText('lg', s.league || 'Sports');
  setText('clk', s.clock || s.status || 'Live');
  setText('st', s.status || '');
  const rows = document.getElementById('rows');
  const empty = document.getElementById('empty');
  rows.innerHTML = '';
  if (s.home && s.away) {
    empty.style.display = 'none';
    [[s.away, s.awayScore ?? 0], [s.home, s.homeScore ?? 0]].forEach(([team, sc]) => {
      const r = document.createElement('div'); r.className = 'row';
      const a = document.createElement('span'); a.textContent = String(team);
      const b = document.createElement('span'); b.textContent = String(sc); b.style.fontSize = '1.35em';
      r.append(a, b); rows.appendChild(r);
    });
  } else {
    empty.style.display = 'block';
  }
}
render(window.HERMES_DATA || {});
window.addEventListener('hermes:data', e => render(e.detail || {}));
`,
  }),
];

// =========================================================================
// 10: EXPRESSIVE WINDOWS LIVE TILE ESSENTIALS (PHOTOS, GIFS, FACTS, MOODS!)
// =========================================================================
const essentialTiles = [
  tileArtifact({
    slug: 'live-photo-peek',
    name: 'Live Photo Peek Tile',
    description: 'Iconic Windows Phone Photo Live Tile! Full-bleed high-res photo that smoothly slides up to peek a bold title & fun fact, then slides back down. Expects: { imageUrl, title, caption, badge }.',
    tags: ['photo', 'media', 'conversation'],
    dataKeys: ['imageUrl', 'title', 'caption', 'badge'],
    defaultData: { title: 'Spotlight', caption: 'Live visual photo tile', badge: 'PHOTO' },
    bgDark: 'linear-gradient(135deg, #0078d4, #004e8c)',
    html: `<div class="tile"><div class="peek-track"><div class="peek-slides" id="slides">
      <div class="peek-pane"><img id="img" class="photo-bg" style="display:none"><div class="photo-scrim"></div>
        <div class="photo-fg" style="justify-content:flex-end">
          <div class="big" id="title">Spotlight</div>
        </div>
      </div>
      <div class="peek-pane" style="padding:clamp(10px,6vmin,32px)">
        <div class="top"><span class="eyebrow" id="title2">SPOTLIGHT</span></div>
        <div class="mid"><div class="sub" id="cap" style="color:#fff;font-weight:600"></div></div>
      </div>
    </div></div></div>`,
    js: `
let hasCap = false;
function render(raw) {
  applyTheme(raw);
  const d = (raw && raw.photo) || raw || {};
  setText('title', d.title || 'Spotlight');
  setText('title2', d.title || 'Spotlight');
  setText('badge', d.badge || 'LIVE');
  setText('cap', d.caption || '');
  hasCap = Boolean(d.caption);
  const img = document.getElementById('img');
  const u = safeUrl(d.imageUrl || d.url || '');
  if (u) { img.src = u; img.style.display = 'block'; } else { img.style.display = 'none'; }
}
render(window.HERMES_DATA || {});
window.addEventListener('hermes:data', e => render(e.detail || {}));
setInterval(() => { if (hasCap) document.getElementById('slides').classList.toggle('peeking'); }, 7000);
`,
  }),
  tileArtifact({
    slug: 'live-gif-reaction',
    name: 'Animated GIF Live Tile',
    description: 'Full-bleed animated GIF Live Tile with crisp Metro corner mood tag and caption. Expects: { gifUrl, title, mood, caption }.',
    tags: ['gif', 'media', 'fun', 'conversation'],
    dataKeys: ['gifUrl', 'title', 'mood', 'caption'],
    defaultData: { title: 'Reaction', mood: 'GIF' },
    bgDark: 'linear-gradient(135deg, #b4009e, #6b005e)',
    html: `<div class="tile"><img id="gif" class="photo-bg" style="display:none"><div class="photo-scrim"></div>
      <div class="photo-fg" style="justify-content:flex-end">
        <div><div class="big" id="title"></div><div class="sub" id="cap"></div></div>
      </div>
    </div>`,
    js: `
function render(raw) {
  applyTheme(raw);
  const d = (raw && raw.gif) || raw || {};
  setText('mood', d.mood || 'GIF');
  setText('title', d.title || '');
  setText('cap', d.caption || '');
  const img = document.getElementById('gif');
  const u = safeUrl(d.gifUrl || d.url || '');
  if (u) { img.src = u; img.style.display = 'block'; } else { img.style.display = 'none'; }
}
render(window.HERMES_DATA || {});
window.addEventListener('hermes:data', e => render(e.detail || {}));
`,
  }),
  tileArtifact({
    slug: 'live-fact-flip',
    name: 'Flipping Fun-Fact Live Tile',
    description: 'Classic Windows Phone 3D-flipping Live Tile! Front shows giant emoji/icon + bold stat or headline; back flips in 3D to reveal the punchy explanation. Expects: { icon, stat, title, fact, tag }.',
    tags: ['facts', 'fun', 'conversation'],
    dataKeys: ['icon', 'stat', 'title', 'fact', 'tag'],
    defaultData: { icon: '✦', stat: 'LIVE', title: 'Fun Fact', fact: 'Updates automatically as you talk to Hermes.', tag: 'FACT' },
    bgDark: 'linear-gradient(135deg, #008272, #005248)',
    bgLight: 'linear-gradient(135deg, #0d9488, #0f766e)',
    html: `<div class="tile"><div class="flip" id="flip">
      <div class="face">
        <div class="top"><span class="eyebrow" id="tag">FACT</span><span class="icon-lg" id="icon">✦</span></div>
        <div class="mid"><div class="hero" id="stat"></div><div class="big" id="title"></div></div>
      </div>
      <div class="face back">
        <div class="top"><span class="eyebrow" id="tag2">DETAILS</span></div>
        <div class="mid"><div class="sub" id="fact" style="color:#fff;font-weight:600"></div></div>
      </div>
    </div></div>`,
    js: `
let hasBack = false;
function render(raw) {
  applyTheme(raw);
  const d = (raw && raw.factTile) || raw || {};
  setText('tag', d.tag || 'FACT');
  setText('tag2', d.title || d.tag || 'DETAILS');
  setText('icon', d.icon || '✦');
  setText('stat', d.stat || '');
  setText('title', d.title || '');
  setText('fact', d.fact || d.body || '');
  hasBack = Boolean(d.fact || d.body);
}
render(window.HERMES_DATA || {});
window.addEventListener('hermes:data', e => render(e.detail || {}));
setInterval(() => { if (hasBack) document.getElementById('flip').classList.toggle('flipped'); }, 6800);
`,
  }),
  tileArtifact({
    slug: 'live-quote-tile',
    name: 'Quote & Story Live Tile',
    description: 'Editorial cycling Quote / Highlight Live Tile. Expects: { topic, quote, author, quotes: [{ quote, author }] }.',
    tags: ['quote', 'text', 'conversation'],
    dataKeys: ['topic', 'quote', 'author', 'quotes'],
    defaultData: { topic: 'Highlight', quote: 'Ready for your next question.' },
    neutral: true,
    html: `<div class="tile"><div class="face">
      <div class="top"><span class="eyebrow" id="topic">HIGHLIGHT</span></div>
      <div class="mid"><div class="big" id="q"></div></div>
      <div class="foot"><span id="auth"></span></div>
    </div></div>`,
    js: `
let items = [], idx = 0;
function show() {
  if (!items.length) return;
  const it = items[idx % items.length];
  setText('q', '“' + String(it.quote || it) + '”');
  setText('auth', it.author ? '— ' + it.author : '');
  idx++;
}
function render(raw) {
  applyTheme(raw);
  const d = (raw && raw.quoteTile) || raw || {};
  setText('topic', d.topic || 'Highlight');
  if (Array.isArray(d.quotes) && d.quotes.length) { items = d.quotes; idx = 0; show(); }
  else if (d.quote) { items = [{ quote: d.quote, author: d.author }]; idx = 0; show(); }
}
render(window.HERMES_DATA || {});
window.addEventListener('hermes:data', e => render(e.detail || {}));
setInterval(() => { if (items.length > 1) show(); }, 7500);
`,
  }),
  tileArtifact({
    slug: 'live-countdown-flip',
    name: 'Clock & Countdown Live Tile',
    description: 'Clean real-time Clock or Countdown Windows Live Tile. Expects: { mode: "clock"|"countdown", label, targetIso, seconds, timezone }.',
    tags: ['clock', 'timer', 'countdown'],
    dataKeys: ['mode', 'label', 'targetIso', 'seconds', 'timezone'],
    defaultData: { mode: 'clock', label: 'Local Time', timezone: 'America/Chicago' },
    bgDark: 'linear-gradient(135deg, #0284c7, #0369a1)',
    bgLight: 'linear-gradient(135deg, #0ea5e9, #0284c7)',
    html: `<div class="tile"><div class="face">
      <div class="top"><span class="eyebrow" id="lbl">TIME</span></div>
      <div class="mid"><div class="hero" id="dig">--:--</div><div class="sub" id="sub"></div></div>
      <div class="foot"><span id="tz"></span></div>
    </div></div>`,
    js: `
let cfg = { mode: 'clock', timezone: 'America/Chicago' }, targetMs = 0;
function tick() {
  if (cfg.mode === 'countdown' && targetMs > 0) {
    const rem = Math.max(0, Math.ceil((targetMs - Date.now()) / 1000));
    const m = Math.floor(rem / 60), s = rem % 60;
    setText('dig', String(m).padStart(2, '0') + ':' + String(s).padStart(2, '0'));
    setText('sub', rem === 0 ? 'Time is up!' : 'Remaining');
  } else {
    const now = new Date();
    setText('dig', now.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit', timeZone: cfg.timezone || undefined }));
    setText('sub', now.toLocaleDateString([], { weekday: 'long', month: 'short', day: 'numeric', timeZone: cfg.timezone || undefined }));
  }
}
function render(raw) {
  applyTheme(raw);
  const d = (raw && raw.timer) || raw || {};
  cfg = { mode: d.mode || (d.targetIso || d.seconds ? 'countdown' : 'clock'), timezone: d.timezone || 'America/Chicago' };
  setText('lbl', d.label || (cfg.mode === 'countdown' ? 'Countdown' : 'Local Time'));
  setText('mode', cfg.mode === 'countdown' ? 'TIMER' : 'LIVE');
  setText('tz', cfg.mode === 'clock' ? cfg.timezone.replace('_', ' ') : '');
  if (d.targetIso) targetMs = Date.parse(d.targetIso);
  else if (d.seconds) targetMs = Date.now() + Number(d.seconds) * 1000;
  tick();
}
render(window.HERMES_DATA || {});
window.addEventListener('hermes:data', e => render(e.detail || {}));
setInterval(tick, 1000);
`,
  }),
  tileArtifact({
    slug: 'auto-photo-tile',
    name: 'Auto-Search Photo Live Tile',
    description: 'Zero-effort self-populating Photo Live Tile! Just pass `{ query: "giant pacific octopus" }` — the server automatically searches Pixabay/Wikimedia/SearXNG, caches up to 3 real photos, and crossfades them edge-to-edge with zero cluttered keyword overlays!',
    tags: ['auto', 'photo', 'search', 'media'],
    dataKeys: ['query', 'photos', 'imageUrl'],
    defaultData: {},
    bgDark: '#0b1020',
    extraCss: `.slide{position:absolute;inset:0;width:100%;height:100%;object-fit:cover;opacity:0;transition:opacity 0.9s ease}.slide.on{opacity:1}`,
    html: `<div class="tile" id="stage"></div>`,
    js: `
let photos = [], idx = 0;
function swap() {
  if (photos.length < 2) return;
  idx = (idx + 1) % photos.length;
  const imgs = document.querySelectorAll('#stage img.slide');
  imgs.forEach((im, i) => im.classList.toggle('on', i === idx));
}
function render(raw) {
  applyTheme(raw);
  const d = raw || {};
  const stage = document.getElementById('stage');
  stage.querySelectorAll('img.slide').forEach(n => n.remove());
  const list = Array.isArray(d.photos) && d.photos.length ? d.photos : (d.imageUrl ? [{ url: d.imageUrl }] : []);
  photos = list.filter(p => safeUrl(p.url));
  idx = 0;
  photos.forEach((p, i) => {
    const im = document.createElement('img');
    im.className = 'slide' + (i === 0 ? ' on' : '');
    im.src = safeUrl(p.url);
    stage.appendChild(im);
  });
}
render(window.HERMES_DATA || {});
window.addEventListener('hermes:data', e => render(e.detail || {}));
setInterval(swap, 6500);
`,
  }),
  tileArtifact({
    slug: 'auto-gif-tile',
    name: 'Auto-Search Animated GIF Live Tile',
    description: 'Zero-effort self-populating Animated GIF Live Tile! Just pass `{ query: "octopus swimming" }` or `{ query: "mind blown" }` — the server automatically searches Giphy, caches real animated GIFs, and plays them clean & edge-to-edge with zero text clutter!',
    tags: ['auto', 'gif', 'search', 'fun'],
    dataKeys: ['query', 'gifUrl'],
    defaultData: {},
    bgDark: '#0b1020',
    html: `<div class="tile"><img id="gif" class="photo-bg" style="display:none"></div>`,
    js: `
function render(raw) {
  applyTheme(raw);
  const d = raw || {};
  const im = document.getElementById('gif');
  const u = safeUrl(d.gifUrl || (Array.isArray(d.gifs) && d.gifs[0]) || '');
  if (u) { im.src = u; im.style.display = 'block'; } else { im.style.display = 'none'; }
}
render(window.HERMES_DATA || {});
window.addEventListener('hermes:data', e => render(e.detail || {}));
`,
  }),
  tileArtifact({
    slug: 'auto-wiki-card',
    name: 'Auto-Search Wikipedia Live Tile',
    description: 'Zero-effort self-populating Wikipedia Live Tile! Just pass `{ topic: "Rings of Saturn" }` — the server automatically fetches the Wikipedia photo + summary and flips smoothly between the photo cover and clean scrollable summary!',
    tags: ['auto', 'wikipedia', 'facts', 'search'],
    dataKeys: ['topic', 'title', 'subtitle', 'summary', 'imageUrl'],
    defaultData: { topic: '', title: 'Encyclopedia' },
    bgDark: 'linear-gradient(135deg, #4338ca, #1e1b4b)',
    extraCss: `.scroll-body{overflow-y:auto;scrollbar-width:none;flex:1;font-size:clamp(11px,6.5vmin,22px);line-height:1.4;color:#f8fafc}.scroll-body::-webkit-scrollbar{display:none}`,
    html: `<div class="tile"><div class="peek-track"><div class="peek-slides" id="slides">
      <div class="peek-pane"><img id="img" class="photo-bg" style="display:none"><div class="photo-scrim"></div>
        <div class="photo-fg" style="justify-content:flex-end">
          <div><div class="big" id="title"></div><div class="sub" id="sub"></div></div>
        </div>
      </div>
      <div class="peek-pane" style="padding:clamp(10px,6vmin,28px);gap:6px">
        <div class="top"><span class="eyebrow" id="t2">SUMMARY</span></div>
        <div class="scroll-body" id="sum"></div>
      </div>
    </div></div></div>`,
    js: `
let hasSum = false;
function render(raw) {
  applyTheme(raw);
  const d = raw || {};
  setText('title', d.title || d.topic || '');
  setText('t2', d.title || d.topic || 'SUMMARY');
  setText('sub', d.subtitle || '');
  setText('sum', d.summary || '');
  hasSum = Boolean(d.summary);
  const im = document.getElementById('img');
  const u = safeUrl(d.imageUrl || '');
  if (u) { im.src = u; im.style.display = 'block'; } else { im.style.display = 'none'; }
}
render(window.HERMES_DATA || {});
window.addEventListener('hermes:data', e => render(e.detail || {}));
setInterval(() => { if (hasSum) document.getElementById('slides').classList.toggle('peeking'); }, 7500);
`,
  }),
  tileArtifact({
    slug: 'auto-trivia-tile',
    name: 'Auto-Populated Trivia Live Tile',
    description: 'Zero-effort Trivia Live Tile! Just pass `{ count: 5 }` (or custom `questions`) — server fetches real multiple-choice trivia questions and flips automatically between question and revealed answer!',
    tags: ['auto', 'trivia', 'quiz', 'fun'],
    dataKeys: ['questions', 'count'],
    defaultData: { count: 5 },
    bgDark: 'linear-gradient(135deg, #0f766e, #115e59)',
    bgLight: 'linear-gradient(135deg, #14b8a6, #0d9488)',
    html: `<div class="tile"><div class="flip" id="flip">
      <div class="face">
        <div class="top"><span class="eyebrow" id="cat">TRIVIA</span><span class="pill" id="num">Q1</span></div>
        <div class="mid"><div class="big" id="q">Loading trivia…</div></div>
        <div class="foot"><span>Answer flips soon…</span></div>
      </div>
      <div class="face back">
        <div class="top"><span class="eyebrow">ANSWER</span><span class="pill">✓</span></div>
        <div class="mid"><div class="big" id="ans" style="color:#6ee7b7"></div></div>
        <div class="foot"><span id="cat2"></span></div>
      </div>
    </div></div>`,
    js: `
let qs = [], i = 0, flipped = false;
function show() {
  if (!qs.length) return;
  const item = qs[i % qs.length];
  setText('cat', item.category || 'TRIVIA');
  setText('cat2', item.category || '');
  setText('num', 'Q' + ((i % qs.length) + 1));
  setText('q', item.question || '');
  setText('ans', item.answer || '');
}
function render(raw) {
  applyTheme(raw);
  if (raw && Array.isArray(raw.questions) && raw.questions.length) {
    qs = raw.questions; i = 0; show();
  }
}
render(window.HERMES_DATA || {});
window.addEventListener('hermes:data', e => render(e.detail || {}));
setInterval(() => {
  if (!qs.length) return;
  flipped = !flipped;
  document.getElementById('flip').classList.toggle('flipped', flipped);
  if (!flipped) { i++; setTimeout(show, 300); }
}, 6500);
`,
  }),
  tileArtifact({
    slug: 'auto-video-tile',
    name: 'Auto-Search Looping HD Video Live Tile',
    description: 'Zero-effort self-populating HD Video Live Tile! Just pass `{ query: "ocean waves" }` or `{ query: "octopus" }` — server fetches a real looping HD MP4 from Pixabay Video (with photo fallback) and plays it muted, clean & full-bleed with zero text overlays!',
    tags: ['auto', 'video', 'pixabay', 'media'],
    dataKeys: ['query', 'videoUrl', 'posterUrl'],
    defaultData: {},
    bgDark: '#0b1020',
    html: `<div class="tile"><img id="poster" class="photo-bg" style="display:none"><video id="vid" class="photo-bg" autoplay loop muted playsinline style="display:none"></video></div>`,
    js: `
function render(raw) {
  applyTheme(raw);
  const d = raw || {};
  const p = document.getElementById('poster');
  const pu = safeUrl(d.posterUrl || '');
  if (pu) { p.src = pu; p.style.display = 'block'; } else { p.style.display = 'none'; }
  const v = document.getElementById('vid');
  const vu = safeUrl(d.videoUrl || '');
  if (vu) {
    v.src = vu;
    if (pu) v.poster = pu;
    v.style.display = 'block';
    v.play().catch(() => {});
  } else {
    v.style.display = 'none';
  }
}
render(window.HERMES_DATA || {});
window.addEventListener('hermes:data', e => render(e.detail || {}));
`,
  }),
  tileArtifact({
    slug: 'auto-map-tile',
    name: 'Auto-Geocoded Map Live Tile',
    description: 'Zero-effort Map Live Tile! Just pass `{ address: "Mall of America, MN" }` or `{ lat, lon, title, style?: "street"|"topo"|"satellite"|"dark" }` — server auto-geocodes via Nominatim and renders crisp ArcGIS basemap tiles with a glowing pin marker!',
    tags: ['auto', 'map', 'location', 'osm', 'satellite'],
    dataKeys: ['address', 'lat', 'lon', 'zoom', 'title', 'style'],
    defaultData: { address: '', title: 'Map', zoom: 14, style: 'street' },
    bgDark: 'linear-gradient(135deg, #0f172a, #1e293b)',
    extraCss: `.map-grid{position:absolute;inset:0;overflow:hidden;background:#0f172a}.map-tile{position:absolute;width:256px;height:256px;image-rendering:auto}.pin{position:absolute;left:50%;top:44%;transform:translate(-50%,-85%);font-size:clamp(20px,12vmin,44px);filter:drop-shadow(0 4px 10px rgba(0,0,0,.7));z-index:3}@media (max-width:260px),(max-height:220px){#addr{display:none}}`,
    html: `<div class="tile"><div class="map-grid" id="grid"></div><div class="pin">📍</div><div class="photo-scrim"></div>
      <div class="photo-fg" style="justify-content:flex-end">
        <div><div class="big" id="title"></div><div class="sub" id="addr"></div></div>
      </div>
    </div>`,
    js: `
const MAP_LAYERS = {
  street: 'World_Street_Map',
  topo: 'World_Topo_Map',
  satellite: 'World_Imagery',
  dark: 'Canvas/World_Dark_Gray_Base',
};
function renderMap(lat, lon, z, style) {
  const grid = document.getElementById('grid');
  grid.innerHTML = '';
  const zoom = Math.min(18, Math.max(3, Number(z) || 14));
  const layer = MAP_LAYERS[String(style || 'street').toLowerCase()] || MAP_LAYERS.street;
  const n = Math.pow(2, zoom);
  const latRad = (lat * Math.PI) / 180;
  const xf = ((lon + 180) / 360) * n;
  const yf = ((1 - Math.log(Math.tan(latRad) + 1 / Math.cos(latRad)) / Math.PI) / 2) * n;
  const cx = Math.floor(xf), cy = Math.floor(yf);
  const offX = (xf - cx) * 256, offY = (yf - cy) * 256;
  const w = window.innerWidth || 320, h = window.innerHeight || 240;
  const rx = Math.min(4, Math.max(1, Math.ceil(w / 512) + 1));
  const ry = Math.min(3, Math.max(1, Math.ceil(h / 512) + 1));
  for (let dx = -rx; dx <= rx; dx++) {
    for (let dy = -ry; dy <= ry; dy++) {
      const tx = ((cx + dx) % n + n) % n;
      const ty = cy + dy;
      if (ty < 0 || ty >= n) continue;
      const im = document.createElement('img');
      im.className = 'map-tile';
      im.src = 'https://server.arcgisonline.com/ArcGIS/rest/services/' + layer + '/MapServer/tile/' + zoom + '/' + ty + '/' + tx;
      im.style.left = Math.round(w / 2 - offX + dx * 256) + 'px';
      im.style.top = Math.round(h / 2 - offY + dy * 256) + 'px';
      grid.appendChild(im);
    }
  }
}
let lastCoords = null;
function render(raw) {
  applyTheme(raw);
  const d = raw || {};
  setText('title', d.title || (d.address ? String(d.address).split(',')[0] : 'Location'));
  setText('addr', d.address || '');
  const lat = Number(d.lat), lon = Number(d.lon);
  if (Number.isFinite(lat) && Number.isFinite(lon)) {
    lastCoords = { lat, lon, zoom: d.zoom || 14, style: d.style || 'street' };
    renderMap(lat, lon, lastCoords.zoom, lastCoords.style);
  }
}
render(window.HERMES_DATA || {});
window.addEventListener('hermes:data', e => render(e.detail || {}));
window.addEventListener('resize', () => { if (lastCoords) renderMap(lastCoords.lat, lastCoords.lon, lastCoords.zoom, lastCoords.style); });
`,
  }),
  tileArtifact({
    slug: 'auto-weather-tile',
    name: 'Auto-Updating Weather Live Tile',
    description: 'Zero-effort self-updating Weather Live Tile! Just pass `{ location: "Tokyo" }` or `{ location: "Minneapolis, MN" }` — server persists an Open-Meteo live feed so this tile stays continuously up to date automatically!',
    tags: ['auto', 'weather', 'live-feed'],
    dataKeys: ['location', 'units', 'weather', 'weatherCurrent'],
    defaultData: { location: '', units: 'imperial' },
    bgDark: 'linear-gradient(135deg, #0369a1, #0c4a6e)',
    bgLight: 'linear-gradient(135deg, #38bdf8, #0284c7)',
    html: `<div class="tile"><div class="flip" id="flip">
      <div class="face">
        <div class="top"><span class="eyebrow" id="loc">WEATHER</span><span class="icon-lg" id="ico">☁️</span></div>
        <div class="mid"><div class="hero" id="temp">—°</div><div class="sub" id="cond">Fetching weather…</div></div>
        <div class="foot"><span id="hl"></span><span id="upd"></span></div>
      </div>
      <div class="face back">
        <div class="top"><span class="eyebrow" id="loc2">LIVE WEATHER</span><span class="pill">AUTO</span></div>
        <div class="mid"><div class="rows" id="rows"></div></div>
        <div class="foot"><span id="cond2"></span><span>Open-Meteo</span></div>
      </div>
    </div></div>`,
    js: `
const ICONS = { sunny: '☀️', cloudy: '☁️', rain: '🌧️', snow: '❄️', storm: '⛈️', night: '🌙' };
let ready = false;
function render(raw) {
  applyTheme(raw);
  const w = raw?.weatherKey ? (raw[raw.weatherKey]?.current || {}) : (raw?.weatherCurrent || raw?.weather || raw || {});
  setText('loc', (w.location || raw?.location || 'Weather').split(',')[0]);
  setText('loc2', w.location || raw?.location || 'Weather');
  setText('ico', ICONS[w.condition] || '☁️');
  const t = w.temperature !== undefined ? w.temperature : w.temp;
  setText('temp', t !== undefined ? Math.round(t) + (w.unit || '°') : '—°');
  setText('cond', w.conditionText || 'Live Weather');
  setText('cond2', w.conditionText || '');
  setText('hl', (w.high !== undefined && w.low !== undefined) ? 'H ' + w.high + '° · L ' + w.low + '°' : '');
  setText('upd', w.updatedAt ? new Date(w.updatedAt).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' }) : '');
  ready = t !== undefined;
  const rows = document.getElementById('rows');
  rows.innerHTML = '';
  [
    ['Feels', w.feelsLike !== undefined ? w.feelsLike + '°' : null],
    ['Wind', w.windSpeed !== undefined ? w.windSpeed + ' ' + (w.windUnit || 'mph') : null],
    ['Humidity', w.humidity !== undefined ? w.humidity + '%' : null],
  ].filter(x => x[1]).forEach(([k, v]) => {
    const r = document.createElement('div'); r.className = 'row';
    const a = document.createElement('span'); a.textContent = k;
    const b = document.createElement('span'); b.textContent = v;
    r.append(a, b); rows.appendChild(r);
  });
}
render(window.HERMES_DATA || {});
window.addEventListener('hermes:data', e => render(e.detail || {}));
setInterval(() => { if (ready) document.getElementById('flip').classList.toggle('flipped'); }, 7500);
`,
  }),
  tileArtifact({
    slug: 'auto-news-tile',
    name: 'Auto-Updating Topic News Live Tile',
    description: 'Zero-effort self-updating Topic News Live Tile! Just pass `{ topic: "space exploration" }` or `{ rssUrl: "https://..." }` — server configures a live RSS feed and cycles real breaking headlines continuously!',
    tags: ['auto', 'news', 'rss', 'live-feed'],
    dataKeys: ['topic', 'rssUrl', 'news', 'headlines'],
    defaultData: { topic: '', news: { headlines: [] } },
    bgDark: 'linear-gradient(135deg, #b91c1c, #7f1d1d)',
    bgLight: 'linear-gradient(135deg, #dc2626, #b91c1c)',
    extraCss: `.fade{transition:opacity .45s ease,transform .45s ease}.fade.out{opacity:0;transform:translateY(8px)}.news-hl{font-size:clamp(12px,8.4vmin,30px);font-weight:800;line-height:1.22;letter-spacing:-0.015em}`,
    html: `<div class="tile"><div class="face">
      <div class="top"><span class="eyebrow" id="desk">LIVE NEWS</span></div>
      <div class="mid fade" id="story" style="justify-content:flex-start"><div class="news-hl" id="hl"></div><div class="sub" id="src"></div></div>
      <div class="foot"><span id="time"></span></div>
    </div></div>`,
    js: `
let list = [], pos = 0, painted = false;
function paintNow() {
  if (!list.length) return;
  const it = list[pos % list.length];
  setText('hl', it.title || '');
  setText('src', it.source || '');
  pos++;
  painted = true;
}
function showOne() {
  if (!list.length) return;
  if (!painted) { paintNow(); return; }
  const box = document.getElementById('story');
  box.classList.add('out');
  setTimeout(() => {
    paintNow();
    box.classList.remove('out');
  }, 260);
}
function render(raw) {
  applyTheme(raw);
  const n = (raw && raw.news) || raw || {};
  setText('desk', n.deskTitle || (raw?.topic ? raw.topic + ' News' : 'Live News'));
  const arr = Array.isArray(n.headlines) ? n.headlines : (Array.isArray(raw?.headlines) ? raw.headlines : []);
  if (arr.length) { list = arr.slice(0, 10); pos = 0; paintNow(); }
  setText('time', n.updatedAt ? new Date(n.updatedAt).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' }) : '');
}
render(window.HERMES_DATA || {});
window.addEventListener('hermes:data', e => render(e.detail || {}));
setInterval(showOne, 6800);
`,
  }),
  tileArtifact({
    slug: 'auto-movie-tile',
    name: 'Auto-Search Movie, TV & Actor Live Tile',
    description: 'Zero-effort TMDB Live Tile! Pass `{ query: "Interstellar" }` or `{ person: "Keanu Reeves" }` — server fetches official backdrop/portrait art, year, rating, and peeks cleanly to the auto-scrolling synopsis/bio!',
    tags: ['auto', 'movie', 'tv', 'actor', 'tmdb'],
    dataKeys: ['query', 'poster', 'person', 'title', 'subtitle', 'overview', 'imageUrl'],
    defaultData: {},
    bgDark: 'linear-gradient(135deg, #1e1b4b, #0f172a)',
    extraCss: `.poster .photo-bg{object-fit:contain;object-position:left center;width:50%}
.poster .photo-scrim{display:none}
.poster .photo-fg{margin-left:50%;padding:4vmin!important;justify-content:center!important}
.poster .big{font-size:clamp(14px,9vmin,54px);overflow-wrap:anywhere}
.poster .sub{margin-top:3vmin}`,
    html: `<div class="tile"><div class="peek-track"><div class="peek-slides" id="slides">
      <div class="peek-pane"><img id="img" class="photo-bg" style="display:none"><div class="photo-scrim"></div>
        <div class="photo-fg" style="justify-content:flex-end">
          <div><div class="big" id="title"></div><div class="sub" id="sub"></div></div>
        </div>
      </div>
      <div class="peek-pane" style="padding:clamp(10px,6vmin,28px);gap:6px">
        <div class="top"><span class="eyebrow" id="t2">OVERVIEW</span><span class="eyebrow" id="rt"></span></div>
        <div class="mid"><div class="sub" id="ov" style="color:#fff"></div></div>
      </div>
    </div></div></div>`,
    js: `
let hasOv = false;
function render(raw) {
  applyTheme(raw);
  const d = raw || {};
  const label = d.title && d.title !== 'Cinema' ? d.title : (d.query || d.movie || d.film || d.person || d.name || '');
  setText('title', label);
  setText('t2', label || 'OVERVIEW');
  setText('sub', d.subtitle || '');
  setText('rt', d.rating || '');
  setText('ov', d.overview || '');
  const slides = document.getElementById('slides');
  slides.classList.toggle('poster', !!d.poster);
  hasOv = Boolean(d.overview) && !d.poster;
  if (!hasOv) slides.classList.remove('peeking');
  const im = document.getElementById('img');
  const u = safeUrl(d.imageUrl || '');
  if (u) { im.src = u; im.style.display = 'block'; } else { im.style.display = 'none'; }
}
render(window.HERMES_DATA || {});
window.addEventListener('hermes:data', e => render(e.detail || {}));
setInterval(() => { if (hasOv) document.getElementById('slides').classList.toggle('peeking'); }, 8000);
`,
  }),
  tileArtifact({
    slug: 'auto-imagine-tile',
    name: 'Auto-Generated AI Artwork Live Tile',
    description: 'Zero-effort Gemini Imagen Live Tile! Pass `{ prompt: "an octopus blacksmith forging a glowing sword" }` — server generates bespoke 1-of-1 artwork and caches it clean & full-bleed onto the tile with zero text overlays!',
    tags: ['auto', 'ai', 'art', 'imagine', 'gemini'],
    dataKeys: ['prompt', 'imageUrl'],
    defaultData: {},
    bgDark: '#0b1020',
    html: `<div class="tile"><img id="img" class="photo-bg" style="display:none"></div>`,
    js: `
function render(raw) {
  applyTheme(raw);
  const d = raw || {};
  const im = document.getElementById('img');
  const u = safeUrl(d.imageUrl || '');
  if (u) { im.src = u; im.style.display = 'block'; } else { im.style.display = 'none'; }
}
render(window.HERMES_DATA || {});
window.addEventListener('hermes:data', e => render(e.detail || {}));
`,
  }),
  tileArtifact({
    slug: 'auto-youtube-tile',
    name: 'Auto-Search YouTube Video Live Tile',
    description: 'Zero-effort YouTube Live Tile! Pass `{ query: "giant pacific octopus documentary" }` — server pulls the top YouTube result thumbnail, title, channel, and peeks cleanly to the video description!',
    tags: ['auto', 'youtube', 'video'],
    dataKeys: ['query', 'videoId', 'title', 'channel', 'description', 'imageUrl'],
    defaultData: { query: '', title: '' },
    bgDark: 'linear-gradient(135deg, #7f1d1d, #18181b)',
    extraCss: `.play-dot{position:absolute;right:clamp(8px,5vmin,18px);top:clamp(8px,5vmin,18px);width:clamp(22px,11vmin,42px);height:clamp(16px,8vmin,30px);border-radius:6px;background:rgba(220,38,38,.92);display:grid;place-items:center;color:#fff;font-size:clamp(9px,5vmin,18px);z-index:3}.yt-t{font-size:clamp(12px,8vmin,28px)!important;display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden}`,
    html: `<div class="tile"><div class="peek-track"><div class="peek-slides" id="slides">
      <div class="peek-pane"><img id="img" class="photo-bg" style="display:none"><div class="photo-scrim"></div><div class="play-dot">▶</div>
        <div class="photo-fg" style="justify-content:flex-end">
          <div><div class="big yt-t" id="title"></div><div class="sub" id="ch"></div></div>
        </div>
      </div>
      <div class="peek-pane" style="padding:clamp(10px,6vmin,28px);gap:6px">
        <div class="top"><span class="eyebrow" id="ch2">CHANNEL</span></div>
        <div class="mid"><div class="sub" id="desc" style="color:#fff"></div></div>
      </div>
    </div></div></div>`,
    js: `
let hasDesc = false;
function render(raw) {
  applyTheme(raw);
  const d = raw || {};
  setText('title', d.title || d.query || '');
  setText('ch', d.channel || '');
  setText('ch2', d.channel || 'YOUTUBE');
  setText('desc', d.description || '');
  hasDesc = Boolean(d.description);
  const im = document.getElementById('img');
  const u = safeUrl(d.imageUrl || '');
  if (u) { im.src = u; im.style.display = 'block'; } else { im.style.display = 'none'; }
}
render(window.HERMES_DATA || {});
window.addEventListener('hermes:data', e => render(e.detail || {}));
setInterval(() => { if (hasDesc) document.getElementById('slides').classList.toggle('peeking'); }, 8500);
`,
  }),
  tileArtifact({
    slug: 'auto-sports-tile',
    name: 'Auto Live Sports Scoreboard Tile',
    description: 'Zero-effort ESPN Live Sports Tile! Pass `{ team: "Vikings" }` or `{ league: "nfl"|"nba"|"nhl"|"mlb"|"mls" }` — server pulls live scores, game clock/status, and cycles through active matchups!',
    tags: ['auto', 'sports', 'espn', 'scores'],
    dataKeys: ['team', 'league', 'games'],
    defaultData: { league: 'nfl', games: [] },
    bgDark: 'linear-gradient(135deg, #065f46, #022c22)',
    bgLight: 'linear-gradient(135deg, #059669, #047857)',
    extraCss: `.sc-row{display:flex;align-items:center;justify-content:space-between;gap:8px;padding:clamp(4px,2.5vmin,12px) clamp(8px,4vmin,16px);background:rgba(255,255,255,.12);border-radius:4px;font-weight:700;font-size:clamp(11px,8.5vmin,28px)}.sc-num{font-size:1.25em;font-variant-numeric:tabular-nums}`,
    html: `<div class="tile"><div class="face">
      <div class="top"><span class="eyebrow" id="lg">SPORTS</span><span class="eyebrow" id="st"></span></div>
      <div class="mid" id="box" style="justify-content:center;gap:clamp(4px,3vmin,12px)"></div>
      <div class="foot"><span id="name"></span></div>
    </div></div>`,
    js: `
let games = [], idx = 0;
function showGame() {
  const box = document.getElementById('box');
  box.innerHTML = '';
  if (!games.length) {
    const d = document.createElement('div'); d.className = 'sub'; d.textContent = 'No live games right now';
    box.appendChild(d); return;
  }
  const g = games[idx % games.length];
  setText('lg', g.league || 'SPORTS');
  setText('st', g.status || '');
  setText('name', g.name || '');
  [[g.away || g.awayAbbr, g.awayScore], [g.home || g.homeAbbr, g.homeScore]].forEach(([t, s]) => {
    const r = document.createElement('div'); r.className = 'sc-row';
    const a = document.createElement('span'); a.textContent = String(t || '');
    const b = document.createElement('span'); b.className = 'sc-num'; b.textContent = String(s ?? '0');
    r.append(a, b); box.appendChild(r);
  });
  idx++;
}
function render(raw) {
  applyTheme(raw);
  const d = raw || {};
  if (Array.isArray(d.games)) { games = d.games; idx = 0; showGame(); }
}
render(window.HERMES_DATA || {});
window.addEventListener('hermes:data', e => render(e.detail || {}));
setInterval(() => { if (games.length > 1) showGame(); }, 6500);
`,
  }),
  tileArtifact({
    slug: 'auto-crypto-tile',
    name: 'Auto Live Crypto Price Tile',
    description: 'Zero-effort CoinGecko Live Crypto Tile! Pass `{ coin: "bitcoin" }` or `{ symbol: "eth"|"sol"|"doge" }` — shows live USD price, 24h % green/red delta, and 7-day sparkline!',
    tags: ['auto', 'crypto', 'finance', 'markets'],
    dataKeys: ['coin', 'symbol', 'name', 'price', 'change24h', 'sparkline'],
    defaultData: { coin: 'bitcoin' },
    bgDark: 'linear-gradient(135deg, #0f766e, #064e3b)',
    bgLight: 'linear-gradient(135deg, #0d9488, #047857)',
    html: `<div class="tile"><div class="face" id="face">
      <div class="top"><span class="eyebrow" id="nm">CRYPTO</span><span class="eyebrow" id="chg"></span></div>
      <div class="mid" style="justify-content:center">
        <div class="hero" id="px">$—</div>
        <svg id="spark" viewBox="0 0 200 44" preserveAspectRatio="none" style="width:100%;height:clamp(20px,18vmin,56px);display:none"></svg>
      </div>
      <div class="foot"><span id="sym"></span><span id="cap"></span></div>
    </div></div>`,
    js: `
function fmtPrice(n) {
  if (!Number.isFinite(n)) return '$—';
  if (n >= 1000) return '$' + Math.round(n).toLocaleString();
  if (n >= 1) return '$' + n.toFixed(2);
  return '$' + n.toFixed(4);
}
function render(raw) {
  applyTheme(raw);
  const d = raw || {};
  setText('nm', d.name || d.coin || 'Crypto');
  setText('sym', d.symbol || '');
  const px = Number(d.price);
  setText('px', fmtPrice(px));
  const chg = Number(d.change24h);
  if (Number.isFinite(chg)) {
    setText('chg', (chg >= 0 ? '▲ +' : '▼ ') + chg.toFixed(1) + '%');
    document.getElementById('face').style.background = chg >= 0
      ? 'linear-gradient(135deg, #047857, #064e3b)'
      : 'linear-gradient(135deg, #b91c1c, #7f1d1d)';
  }
  if (d.marketCap > 1e9) setText('cap', '$' + (d.marketCap / 1e9).toFixed(1) + 'B');
  const sp = Array.isArray(d.sparkline) ? d.sparkline.filter(Number.isFinite) : [];
  const svg = document.getElementById('spark');
  if (sp.length > 2) {
    const min = Math.min(...sp), max = Math.max(...sp), rng = max - min || 1;
    const pts = sp.map((v, i) => ((i / (sp.length - 1)) * 200).toFixed(1) + ',' + (40 - ((v - min) / rng) * 34).toFixed(1)).join(' ');
    svg.innerHTML = '<polyline fill="none" stroke="rgba(255,255,255,.92)" stroke-width="2.5" stroke-linejoin="round" points="' + pts + '"/>';
    svg.style.display = 'block';
  } else { svg.style.display = 'none'; }
}
render(window.HERMES_DATA || {});
window.addEventListener('hermes:data', e => render(e.detail || {}));
`,
  }),
  tileArtifact({
    slug: 'auto-word-tile',
    name: 'Auto Dictionary Word Live Tile',
    description: 'Zero-effort Dictionary Live Tile! Pass `{ word: "ephemeral" }` — displays bold word + phonetic pronunciation on front, and flips to full definitions & example usage!',
    tags: ['auto', 'dictionary', 'word', 'vocab'],
    dataKeys: ['word', 'phonetic', 'partOfSpeech', 'definition', 'example'],
    defaultData: { word: '' },
    bgDark: 'linear-gradient(135deg, #6d28d9, #3b0764)',
    bgLight: 'linear-gradient(135deg, #7c3aed, #5b21b6)',
    html: `<div class="tile"><div class="flip" id="flip">
      <div class="face">
        <div class="top"><span class="eyebrow" id="pos">WORD</span><span class="eyebrow" id="ph" style="text-transform:none;letter-spacing:0"></span></div>
        <div class="mid" style="justify-content:center"><div class="big" id="wd" style="font-size:clamp(16px,15vmin,56px)"></div><div class="sub" id="def1"></div></div>
      </div>
      <div class="face back">
        <div class="top"><span class="eyebrow" id="wd2">DEFINITION</span></div>
        <div class="mid"><div class="sub" id="def2" style="color:#fff"></div><div class="sub" id="ex" style="font-style:italic;opacity:.85"></div></div>
      </div>
    </div></div>`,
    js: `
let hasBack = false;
function render(raw) {
  applyTheme(raw);
  const d = raw || {};
  setText('wd', d.word || '');
  setText('wd2', d.word || 'DEFINITION');
  setText('ph', d.phonetic || '');
  setText('pos', d.partOfSpeech || 'WORD');
  setText('def1', d.definition || '');
  setText('def2', d.definition || '');
  setText('ex', d.example ? '“' + d.example + '”' : '');
  hasBack = Boolean(d.example || (d.definition && d.definition.length > 50));
}
render(window.HERMES_DATA || {});
window.addEventListener('hermes:data', e => render(e.detail || {}));
setInterval(() => { if (hasBack) document.getElementById('flip').classList.toggle('flipped'); }, 7500);
`,
  }),
  tileArtifact({
    slug: 'auto-book-tile',
    name: 'Auto-Search Book Cover Live Tile',
    description: 'Zero-effort Open Library Book Tile! Pass `{ query: "Project Hail Mary" }` — server fetches real book cover art, author, rating, and peeks cleanly to the blurb & themes!',
    tags: ['auto', 'book', 'reading', 'openlibrary'],
    dataKeys: ['query', 'title', 'author', 'year', 'rating', 'blurb', 'coverUrl'],
    defaultData: { query: '', title: 'Book' },
    bgDark: 'linear-gradient(135deg, #9a3412, #431407)',
    html: `<div class="tile"><div class="peek-track"><div class="peek-slides" id="slides">
      <div class="peek-pane"><img id="img" class="photo-bg" style="display:none"><div class="photo-scrim"></div>
        <div class="photo-fg" style="justify-content:flex-end">
          <div><div class="big" id="title"></div><div class="sub" id="auth"></div></div>
        </div>
      </div>
      <div class="peek-pane" style="padding:clamp(10px,6vmin,28px);gap:6px">
        <div class="top"><span class="eyebrow" id="t2">BOOK</span><span class="eyebrow" id="rt"></span></div>
        <div class="mid"><div class="sub" id="blurb" style="color:#fff"></div></div>
      </div>
    </div></div></div>`,
    js: `
let hasBlurb = false;
function render(raw) {
  applyTheme(raw);
  const d = raw || {};
  setText('title', d.title || d.query || '');
  setText('t2', d.title || 'BOOK');
  setText('auth', [d.author, d.year].filter(Boolean).join(' · '));
  setText('rt', d.rating || '');
  setText('blurb', d.blurb || '');
  hasBlurb = Boolean(d.blurb);
  const im = document.getElementById('img');
  const u = safeUrl(d.coverUrl || '');
  if (u) { im.src = u; im.style.display = 'block'; } else { im.style.display = 'none'; }
}
render(window.HERMES_DATA || {});
window.addEventListener('hermes:data', e => render(e.detail || {}));
setInterval(() => { if (hasBlurb) document.getElementById('slides').classList.toggle('peeking'); }, 8000);
`,
  }),
  tileArtifact({
    slug: 'auto-space-tile',
    name: 'Auto Live ISS & Rocket Launch Tile',
    description: 'Zero-effort Space Live Tile! Pass `{ mode: "iss" }` for live International Space Station position over OpenStreetMap + orbital speed, or `{ mode: "launch" }` for the next upcoming rocket launch countdown!',
    tags: ['auto', 'space', 'iss', 'launch', 'rocket'],
    dataKeys: ['mode', 'lat', 'lon', 'altitudeKm', 'velocityKmh', 'mission', 'provider', 'net', 'pad'],
    defaultData: { mode: 'iss' },
    bgDark: 'linear-gradient(135deg, #0c4a6e, #020617)',
    extraCss: `.map-grid{position:absolute;inset:0;overflow:hidden;background:#020617}.map-tile{position:absolute;width:256px;height:256px;filter:brightness(.72) contrast(1.15)}.iss-pin{position:absolute;left:50%;top:44%;transform:translate(-50%,-50%);font-size:clamp(20px,13vmin,48px);filter:drop-shadow(0 0 12px #38bdf8);z-index:3}`,
    html: `<div class="tile" id="root">
      <div id="issView" style="position:absolute;inset:0;display:none">
        <div class="map-grid" id="grid"></div><div class="iss-pin">🛰️</div><div class="photo-scrim"></div>
        <div class="photo-fg" style="justify-content:flex-end">
          <div><div class="big">ISS Live</div><div class="sub" id="issMeta"></div></div>
        </div>
      </div>
      <div class="face" id="launchView" style="display:none">
        <div class="top"><span class="eyebrow" id="prov">NEXT LAUNCH</span><span class="eyebrow" id="st"></span></div>
        <div class="mid" style="justify-content:center"><div class="hero" id="cd">T-—</div><div class="big" id="miss"></div><div class="sub" id="pad"></div></div>
      </div>
    </div>`,
    js: `
let netMs = 0, lastIss = null;
function drawIssMap(lat, lon) {
  const grid = document.getElementById('grid');
  grid.innerHTML = '';
  const zoom = 3, n = Math.pow(2, zoom);
  const latRad = (lat * Math.PI) / 180;
  const xf = ((lon + 180) / 360) * n;
  const yf = ((1 - Math.log(Math.tan(latRad) + 1 / Math.cos(latRad)) / Math.PI) / 2) * n;
  const cx = Math.floor(xf), cy = Math.floor(yf);
  const offX = (xf - cx) * 256, offY = (yf - cy) * 256;
  const w = window.innerWidth || 320, h = window.innerHeight || 240;
  const rx = Math.min(4, Math.max(1, Math.ceil(w / 512) + 1));
  const ry = Math.min(3, Math.max(1, Math.ceil(h / 512) + 1));
  for (let dx = -rx; dx <= rx; dx++) {
    for (let dy = -ry; dy <= ry; dy++) {
      const tx = ((cx + dx) % n + n) % n, ty = cy + dy;
      if (ty < 0 || ty >= n) continue;
      const im = document.createElement('img');
      im.className = 'map-tile';
      im.src = 'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/' + zoom + '/' + ty + '/' + tx;
      im.style.left = Math.round(w / 2 - offX + dx * 256) + 'px';
      im.style.top = Math.round(h / 2 - offY + dy * 256) + 'px';
      grid.appendChild(im);
    }
  }
}
function tickLaunch() {
  if (!netMs) return;
  const rem = Math.max(0, Math.floor((netMs - Date.now()) / 1000));
  const d = Math.floor(rem / 86400), h = Math.floor((rem % 86400) / 3600), m = Math.floor((rem % 3600) / 60), s = rem % 60;
  setText('cd', d > 0 ? 'T-' + d + 'd ' + h + 'h' : 'T-' + String(h).padStart(2,'0') + ':' + String(m).padStart(2,'0') + ':' + String(s).padStart(2,'0'));
}
function render(raw) {
  applyTheme(raw);
  const d = raw || {};
  if (d.mode === 'launch' && d.mission) {
    document.getElementById('issView').style.display = 'none';
    document.getElementById('launchView').style.display = 'flex';
    setText('prov', d.provider || 'NEXT LAUNCH');
    setText('st', d.status || '');
    setText('miss', d.mission || '');
    setText('pad', d.pad || '');
    netMs = d.net ? Date.parse(d.net) : 0;
    tickLaunch();
  } else {
    document.getElementById('launchView').style.display = 'none';
    document.getElementById('issView').style.display = 'block';
    const lat = Number(d.lat), lon = Number(d.lon);
    if (Number.isFinite(lat) && Number.isFinite(lon)) {
      lastIss = { lat, lon };
      drawIssMap(lat, lon);
      setText('issMeta', lat.toFixed(1) + '°, ' + lon.toFixed(1) + '° · ' + (d.velocityKmh || 27600).toLocaleString() + ' km/h');
    }
  }
}
render(window.HERMES_DATA || {});
window.addEventListener('hermes:data', e => render(e.detail || {}));
window.addEventListener('resize', () => { if (lastIss) drawIssMap(lastIss.lat, lastIss.lon); });
setInterval(tickLaunch, 1000);
`,
  }),
  tileArtifact({
    slug: 'auto-quote-tile',
    name: 'Auto Editorial Quote Live Tile',
    description: 'Zero-effort Quote Live Tile! Pass `{}` — server fetches a crisp inspirational/witty quote and author in clean Metro editorial typography.',
    tags: ['auto', 'quote', 'editorial'],
    dataKeys: ['quote', 'author'],
    defaultData: {},
    bgDark: 'linear-gradient(135deg, #334155, #0f172a)',
    bgLight: 'linear-gradient(135deg, #475569, #1e293b)',
    html: `<div class="tile"><div class="face">
      <div class="top"><span class="eyebrow">QUOTE</span></div>
      <div class="mid"><div class="big" id="q"></div></div>
      <div class="foot"><span id="auth"></span></div>
    </div></div>`,
    js: `
function render(raw) {
  applyTheme(raw);
  const d = raw || {};
  setText('q', d.quote ? '“' + d.quote + '”' : '');
  setText('auth', d.author ? '— ' + d.author : '');
}
render(window.HERMES_DATA || {});
window.addEventListener('hermes:data', e => render(e.detail || {}));
`,
  }),
];

const files = [
  ['01-smart-home-ha.json', haTiles],
  ['02-music-media.json', mediaTiles],
  ['03-weather-briefing.json', weatherTiles],
  ...buildSets04To09(tileArtifact),
  ['10-live-tile-essentials.json', essentialTiles],
  ['11-oliver-mcp-live.json', buildOliverMcpTiles(tileArtifact)],
  ['12-zero-key-fun-live.json', buildZeroKeyFunTiles(tileArtifact)],
  ['16-extended-library.json', buildExtendedLibraryTiles(tileArtifact)],
  ['13-glance.json', buildGlanceTiles(tileArtifact)],
  ['14-charts.json', buildCharts(tileArtifact)],
  ['15-thinking.json', buildThinkingTiles(tileArtifact)],
];

// Retire static/vaporwave/fake/redundant tiles so only genuinely dynamic, live, or interactive tiles remain!
const RETIRED_STATIC_SLUGS = new Set([
  'ambient-synthwave-horizon',
  'ambient-cozy-fireplace',
  'ambient-lofi-rain-window',
  'ambient-aurora-constellation',
  'celebration-milestone-stage',
  'market-crypto-ticker',
  'live-fact-flip',
  'live-quote-tile',
  'live-photo-peek',
  'live-gif-reaction',
  'hermes-voice-companion',
  'ha-home-overview',
  'ha-lights-control-board',
  'ha-climate-thermostat',
  'ha-security-camera-wall',
  'ha-energy-solar-monitor',
  'ha-presence-arrivals',
  'music-now-playing-vinyl',
  'music-queue-speakers',
  'jellyfin-movie-night',
  'jellyfin-recently-added',
  'audiobookshelf-chapter-tracker',
  'media-downloads-queue',
  'homelab-server-telemetry',
  'docker-containers-health',
  'asus-router-network',
  'vector-store-memory',
  'system-architecture-flow',
  'weather-current-hero',
  'weather-7day-forecast',
  'news-ticker-headlines',
  'sports-live-scoreboard',
  'delayed-jobs-board',
  'download-filing-guard',
  'voice-memory-profile',
  'voice-choice-board',
  'misheard-name-resolver',
  'speaker-health-map',
  'library-bridge-health',
  'automation-repairs-health',
  'entry-lock-timeline',
]);

for (const [name, rawList] of files) {
  const list = rawList.filter((item) => !RETIRED_STATIC_SLUGS.has(item.slug));
  // Syntax check every generated JS block before writing
  for (const item of list) {
    new Function(item.js);
  }
  const life = list.find(a => a.slug === 'live-cellular-automata');
  if (life) {
    // Client-side Conway's Game of Life fallback: pure aesthetic canvas, zero HUD/headings ever
    const cleanHtml = '<div class="tile"><canvas class="ca-cv" id="cv"></canvas></div>';
    const { css, js } = life;
    fs.writeFileSync(path.join(SEED_DIR, '../public/app/life.js'),
      '// Generated by build-live-tiles.mjs from live-cellular-automata (pure canvas, no HUD).\nexport default ' + JSON.stringify({ html: cleanHtml, css, js }, null, 2) + ';\n');
  }
  const dest = path.join(SEED_DIR, name);
  if (list.length === 0) {
    if (fs.existsSync(dest)) fs.unlinkSync(dest);
    console.log(`Removed ${name} (all tiles retired as static/redundant)`);
    continue;
  }
  fs.writeFileSync(dest, JSON.stringify(list, null, 2) + '\n', 'utf8');
  console.log(`Wrote ${name} (${list.length} Windows Live Tile artifacts)`);
}
