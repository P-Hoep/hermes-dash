#!/usr/bin/env node
/**
 * Reproducible 20-Scenario Live End-to-End Voice Test Suite for Hermes Display.
 *
 * Runs 20 realistic, non-disruptive voice queries directly through the live
 * Hermes voice profile on Oliver, verifies JEV pre-reply routing, thinking
 * splash, Display Director slot population, and captures live screenshots from
 * all connected physical Android TVs via ADB.
 *
 * Usage:
 *   node scripts/live-voice-e2e.mjs
 *   node scripts/live-voice-e2e.mjs --only router-lan,movie-night
 *   node scripts/live-voice-e2e.mjs --cycle-thinking
 *   node scripts/live-voice-e2e.mjs --skip-tv
 *   node scripts/live-voice-e2e.mjs --out private/voice-e2e-20/custom-run
 */

import { execFileSync, spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';

const args = process.argv.slice(2);
function getArg(flag, fallback = null) {
  const idx = args.indexOf(flag);
  if (idx === -1) return fallback;
  return args[idx + 1] ?? fallback;
}
const hasFlag = flag => args.includes(flag);

const OLIVER_SSH = process.env.OLIVER_SSH || 'patrick@192.168.1.254';
const DISPLAY_BASE = process.env.HERMES_DISPLAY_URL || 'http://192.168.1.254:8460';
const VOICE_HOME = process.env.HERMES_VOICE_HOME || '/opt/data/profiles/voice';
const SKIP_TV = hasFlag('--skip-tv');
const CYCLE_THINKING = hasFlag('--cycle-thinking');
const ONLY_KEYS = (getArg('--only', '') || '')
  .split(',')
  .map(s => s.trim())
  .filter(Boolean);

const STAMP = new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19);
const BASE_OUT = path.resolve(getArg('--out', `private/voice-e2e-20/${STAMP}`));
const LATEST_LINK = path.resolve('private/voice-e2e-20/latest');
fs.mkdirSync(BASE_OUT, { recursive: true });

const THINKING_CYCLE = [
  'live-cellular-automata',
  'thinking-moon-jellies',
  'thinking-night-drive',
  'thinking-crane-valley',
  'thinking-event-horizon',
  'thinking-prism-knot',
  'thinking-synapse',
  'thinking-edge-runner',
  'thinking-chromatic-tide',
  'thinking-warp-flight',
  'thinking-flat-trace',
  'thinking-pixel-julia',
  'thinking-switchboard',
  'thinking-regatta',
  'thinking-paper-tunnel',
  'live-psychedelic-pixel',
];

const SCENARIOS = [
  // A. Local Devices & Homelab (4)
  {
    id: 1,
    key: 'router-lan',
    category: 'Local Devices',
    label: 'ASUS Router & Connected LAN Devices',
    query: 'Give me a status check on my ASUS router and show all the connected LAN devices.',
    expectAny: ['mcp-router-live'],
  },
  {
    id: 2,
    key: 'router-wifi-vpn',
    category: 'Local Devices',
    label: 'Router Wi-Fi, VPN & Firewall Security',
    query: "Check my router's Wi-Fi bands, VPN server status, and firewall security.",
    expectAny: ['mcp-router-live'],
  },
  {
    id: 3,
    key: 'docker-beszel',
    category: 'Local Devices',
    label: 'Homelab Servers & Docker Containers',
    query: 'How are my homelab servers doing on CPU, RAM, and Docker containers right now? Any recent container errors?',
    expectAny: ['mcp-docker-live', 'mcp-beszel-live'],
  },
  {
    id: 4,
    key: 'home-sensors',
    category: 'Local Devices',
    label: 'Home Assistant Plugs, Sensors & To-Do',
    query: 'Check my Home Assistant smart plugs, temperature sensors, and to-do list without turning anything on or off.',
    expectAny: ['mcp-smart-plugs-live'],
  },

  // B. Media Libraries & Downloads (5)
  {
    id: 5,
    key: 'music-assistant',
    category: 'Media Libraries',
    label: 'Music Assistant Playback, Queue & Speakers',
    query: "What's currently playing or queued in Music Assistant, and what speakers are available? Just check, don't start playback.",
    expectAny: ['mcp-music-assistant-live'],
  },
  {
    id: 6,
    key: 'jellyfin-watch',
    category: 'Media Libraries',
    label: 'Jellyfin Continue Watching & Libraries',
    query: "What's in my Jellyfin continue watching list and media libraries right now?",
    expectAny: ['mcp-jellyfin-live'],
  },
  {
    id: 7,
    key: 'audiobookshelf',
    category: 'Media Libraries',
    label: 'Audiobookshelf Progress & Series',
    query: 'Check my Audiobookshelf listening progress and what audiobook series I have.',
    expectAny: ['mcp-audiobookshelf-live'],
  },
  {
    id: 8,
    key: 'navidrome-library',
    category: 'Media Libraries',
    label: 'Navidrome Music Library & Playlists',
    query: 'Show me my Navidrome music library playlists and genres.',
    expectAny: ['mcp-navidrome-live'],
  },
  {
    id: 9,
    key: 'qbittorrent-mover',
    category: 'Media Libraries',
    label: 'qBittorrent & Media Mover Status',
    query: 'Check qBittorrent download status and see if Media Mover has any completed downloads waiting to be filed.',
    expectAny: ['mcp-qbittorrent-live', 'mcp-media-mover-live'],
  },

  // C. Research, Knowledge & Q&A (4)
  {
    id: 10,
    key: 'research-summary',
    category: 'Research & Q&A',
    label: 'WireGuard vs OpenVPN Summary',
    query: 'Explain how WireGuard differs from OpenVPN and when I should pick each. Put a clean summary of your answer on the TV.',
    expectAny: ['hermes-answer-tile'],
  },
  {
    id: 11,
    key: 'movie-night',
    category: 'Research & Q&A',
    label: 'Sci-Fi Movie Night Poster Comparison',
    query: 'Compare Dune: Part Two (2024), Arrival (2016), and Ex Machina (2014) for movie night. Show their official movie posters with release years, no spoilers.',
    expectAny: ['auto-movie-tile'],
  },
  {
    id: 12,
    key: 'space-astronomy',
    category: 'Research & Q&A',
    label: 'NASA, ISS & Minnesota Aurora Forecast',
    query: "What's happening in space today? Show NASA's astronomy picture, ISS tracking, and the northern lights aurora forecast for Minnesota.",
    expectAny: ['auto-nasa-tile', 'auto-space-tile', 'auto-aurora-forecast-tile'],
  },
  {
    id: 13,
    key: 'science-history',
    category: 'Research & Q&A',
    label: 'Giant Squids & On This Day in History',
    query: 'Tell me some fascinating facts about giant squids and what happened on this day in history.',
    expectAny: ['auto-wiki-card', 'auto-history-today-tile', 'hermes-answer-tile'],
  },

  // D. Creative, Learning & Fun (4)
  {
    id: 14,
    key: 'creative-flashcards',
    category: 'Creative & Learning',
    label: 'Roman Empire Study Flashcards',
    query: 'Create a 5-card flashcard study deck on the Roman Empire so I can study on the TV.',
    expectAny: ['flashcard-study-deck'],
  },
  {
    id: 15,
    key: 'creative-jeopardy',
    category: 'Creative & Learning',
    label: 'World Geography Jeopardy Trivia',
    query: 'Put a round of Jeopardy trivia clues about world geography on the TV dashboard.',
    expectAny: ['auto-jeopardy-tile', 'jeopardy-trivia-grid'],
  },
  {
    id: 16,
    key: 'creative-recipe',
    category: 'Creative & Learning',
    label: 'Pasta Dinner & Negroni Cocktail Pairing',
    query: 'Suggest a great pasta dinner recipe and a classic Negroni cocktail recipe for tonight.',
    expectAny: ['auto-meal-tile', 'auto-cocktail-tile', 'recipe-step-chef', 'hermes-answer-tile'],
  },
  {
    id: 17,
    key: 'creative-svg-art',
    category: 'Creative & Learning',
    label: 'Solar Eclipse SVG Diagram + Summary',
    query: 'Draw a clean minimalist SVG diagram explaining how a solar eclipse works on the TV, with a short summary.',
    expectAny: ['live-svg-canvas', 'hermes-answer-tile'],
  },

  // E. Data, Finance & Utilities (3)
  {
    id: 18,
    key: 'data-bar-chart',
    category: 'Data & Utilities',
    label: 'Monthly Electricity kWh Bar Chart',
    query: 'Make a bar chart of my monthly electricity usage in kWh: Jan 640, Feb 590, Mar 510, Apr 460, May 480. Which month was lowest? Use these exact numbers.',
    expectAny: ['chart-bar', 'chart-line', 'chart-area'],
  },
  {
    id: 19,
    key: 'finance-stocks',
    category: 'Data & Utilities',
    label: 'NVDA vs MSFT Live Stock Quotes',
    query: 'Compare the latest stock quotes for NVIDIA NVDA and Microsoft MSFT on the dashboard.',
    expectAny: ['auto-stock-tile'],
  },
  {
    id: 20,
    key: 'utility-qr-weather',
    category: 'Data & Utilities',
    label: 'Scannable QR Link + Weather & Tokyo Time',
    query: 'Show a scannable QR code on the TV for https://dash.furr.ai and check the weather forecast in Minneapolis and current time in Tokyo.',
    expectAny: ['auto-qr-tile'],
  },
];

const sleep = ms => new Promise(r => setTimeout(r, ms));

const token =
  process.env.HERMES_DISPLAY_TOKEN ||
  execFileSync('ssh', [OLIVER_SSH, 'cat ~/oliver-services/auth'], { encoding: 'utf8' }).trim();

function discoverAdbTVs() {
  if (SKIP_TV) return [];
  try {
    const out = execFileSync('adb', ['devices', '-l'], { encoding: 'utf8' });
    const tvs = [];
    for (const line of out.split(/\r?\n/)) {
      if (!/\sdevice\s/.test(line)) continue;
      const serial = line.trim().split(/\s+/)[0];
      const modelMatch = line.match(/model:(\S+)/);
      const model = modelMatch ? modelMatch[1] : serial;
      let label = serial.replace(/[:.]/g, '_');
      if (/AFT|fire|kara/i.test(line)) label = 'fire';
      else if (/Smart_TV|BeyondTV|TCL/i.test(line)) label = 'tcl';
      tvs.push({ serial, label, model });
    }
    return tvs;
  } catch {
    return [];
  }
}

async function getState() {
  const r = await fetch(`${DISPLAY_BASE}/api/state`, {
    headers: { Authorization: `Bearer ${token}` },
  });
  if (!r.ok) throw new Error(`GET /api/state failed: ${r.status}`);
  return r.json();
}

async function setThinkingTile(slug) {
  const r = await fetch(`${DISPLAY_BASE}/api/settings`, {
    method: 'PUT',
    headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ thinkingTile: slug }),
  });
  const j = await r.json();
  if (!r.ok || !j.ok) throw new Error(`PUT /api/settings failed: ${JSON.stringify(j)}`);
  return j;
}

async function mcpCall(name, argsObj = {}) {
  const r = await fetch(`${DISPLAY_BASE}/mcp`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${token}`,
      'Content-Type': 'application/json',
      Accept: 'application/json, text/event-stream',
    },
    body: JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'tools/call', params: { name, arguments: argsObj } }),
  });
  const raw = await r.text();
  const line = raw.split('\n').find(l => l.startsWith('data:'))?.slice(5) || raw;
  return JSON.parse(line);
}

function captureTV(tv, fileStem) {
  const outPng = path.join(BASE_OUT, `${fileStem}-${tv.label}.png`);
  const outThumb = path.join(BASE_OUT, `${fileStem}-${tv.label}-sm.png`);
  const buf = execFileSync('adb', ['-s', tv.serial, 'exec-out', 'screencap', '-p'], {
    maxBuffer: 25 * 1024 * 1024,
    timeout: 15000,
  });
  fs.writeFileSync(outPng, buf);
  try {
    execFileSync('sips', ['-Z', '900', outPng, '--out', outThumb], { stdio: 'ignore' });
  } catch {
    fs.copyFileSync(outPng, outThumb);
  }
  return { png: path.basename(outPng), thumb: path.basename(outThumb), bytes: buf.length };
}

function runVoiceQuery(queryText) {
  return new Promise((resolve, reject) => {
    const child = spawn(
      'ssh',
      [
        OLIVER_SSH,
        `docker exec -i -e HERMES_HOME=${VOICE_HOME} hermes-agent hermes chat --oneshot -Q --run-budget 95 --query-file -`,
      ],
      { stdio: ['pipe', 'pipe', 'pipe'] }
    );
    let stdout = '';
    let stderr = '';
    const killTimer = setTimeout(() => {
      try { child.kill('SIGTERM'); } catch {}
    }, 115000);
    child.stdout.on('data', d => (stdout += d.toString()));
    child.stderr.on('data', d => (stderr += d.toString()));
    child.on('close', code => {
      clearTimeout(killTimer);
      resolve({ code, stdout: stdout.trim(), stderr: stderr.trim() });
    });
    child.on('error', err => {
      clearTimeout(killTimer);
      reject(err);
    });
    child.stdin.write(queryText);
    child.stdin.end();
  });
}

function esc(s) {
  return String(s ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function writeGallery(results, meta) {
  const categories = [...new Set(results.map(r => r.category))];
  const passed = results.filter(r => r.passed).length;
  const cards = results.map(r => {
    const statusCls = r.passed ? 'ok' : 'warn';
    const statusTxt = r.passed ? 'PASS' : 'CHECK';
    const shots = Object.entries(r.captures || {})
      .map(([lbl, cap]) => `<figure><figcaption>${esc(lbl)}</figcaption><a href="${esc(cap.png)}" target="_blank"><img loading="lazy" src="${esc(cap.thumb)}" alt="${esc(r.key)} ${esc(lbl)}"></a></figure>`)
      .join('');
    const issuesHtml = r.issues.length
      ? `<p class="issues">Issues: ${r.issues.map(esc).join(' · ')}</p>`
      : '';
    return `
    <article class="card ${statusCls}" data-cat="${esc(r.category)}" data-pass="${r.passed}">
      <header>
        <div>
          <span class="num">#${String(r.id).padStart(2, '0')}</span>
          <span class="cat">${esc(r.category)}</span>
          <h2>${esc(r.label)}</h2>
        </div>
        <span class="status ${statusCls}">${statusTxt}</span>
      </header>
      <p class="query"><strong>Voice Query:</strong> “${esc(r.query)}”</p>
      <p class="reply"><strong>Hermes Reply (${(r.replyMs / 1000).toFixed(1)}s):</strong> ${esc((r.reply || '(empty)').slice(0, 320))}${r.reply && r.reply.length > 320 ? '…' : ''}</p>
      <div class="metrics">
        <span>Thinking: <code>${esc(r.thinkingTile)}</code></span>
        <span>Splash: ${r.sawSplash ? `✅ ${(r.splashMs / 1000).toFixed(1)}s (${esc(r.splashSlug)})` : '❌'}</span>
        <span>JEV: ${r.jevMs != null ? `${(r.jevMs / 1000).toFixed(1)}s` : '—'}</span>
        <span>Kept JEV: ${r.keptJevLayout ? '✅' : '❌'}</span>
        <span>Fill Wait: ${(r.fillMs / 1000).toFixed(1)}s</span>
        <span>Stuck: ${r.stuckLoaders}</span>
      </div>
      <div class="tiles">${r.slugs.map(s => `<code>${esc(s)}</code>`).join(' ')}</div>
      ${issuesHtml}
      <div class="shots">${shots}</div>
    </article>`;
  }).join('\n');

  const html = `<!doctype html>
<html lang="en"><head><meta charset="utf-8">
<title>Hermes Voice Live E2E — ${results.length} Scenarios</title>
<style>
  :root{color-scheme:dark}
  body{margin:0;padding:24px;background:#0a0f18;color:#edf3fc;font-family:system-ui,-apple-system,sans-serif}
  h1{margin:0 0 6px;font-size:24px}
  .sub{color:#94a9c4;margin:0 0 18px;font-size:14px}
  .bar{display:flex;flex-wrap:wrap;gap:8px;margin-bottom:20px}
  .bar button{background:#152033;color:#dbe7f7;border:1px solid #263854;border-radius:999px;padding:6px 14px;font-size:13px;cursor:pointer}
  .bar button.active{background:#0078d7;border-color:#38bdf8;color:#fff;font-weight:600}
  .card{background:#121a28;border:1px solid rgba(255,255,255,.09);border-left:4px solid #10b981;border-radius:12px;padding:16px 18px;margin-bottom:18px}
  .card.warn{border-left-color:#f59e0b}
  header{display:flex;justify-content:space-between;align-items:flex-start;gap:12px}
  header h2{display:inline;font-size:18px;margin:0 0 0 8px}
  .num{font-weight:800;color:#38bdf8;font-size:14px}
  .cat{background:#1e2b42;color:#b8cbe3;font-size:11px;padding:2px 8px;border-radius:999px;margin-left:6px;text-transform:uppercase;letter-spacing:.05em}
  .status{font-size:12px;font-weight:800;padding:4px 10px;border-radius:999px}
  .status.ok{background:rgba(16,185,129,.18);color:#34d399}
  .status.warn{background:rgba(245,158,11,.2);color:#fbbf24}
  .query,.reply{font-size:13.5px;line-height:1.45;margin:8px 0;color:#dce6f5}
  .reply{color:#9eb3ce}
  .metrics{display:flex;flex-wrap:wrap;gap:12px;font-size:12px;color:#b7cae2;margin:8px 0}
  .tiles{display:flex;flex-wrap:wrap;gap:6px;margin:8px 0 12px}
  .tiles code{background:#0b111c;border:1px solid #223047;border-radius:6px;padding:2px 7px;font-size:11.5px;color:#7dd3fc}
  .issues{color:#fbbf24;font-size:12.5px;font-weight:600;margin:6px 0}
  .shots{display:grid;grid-template-columns:repeat(auto-fit,minmax(340px,1fr));gap:12px}
  figure{margin:0;background:#070b12;border-radius:8px;padding:8px;border:1px solid rgba(255,255,255,.07)}
  figcaption{font-size:11.5px;color:#9eb3ce;margin-bottom:6px;font-weight:600}
  img{width:100%;display:block;border-radius:4px}
  .hidden{display:none}
</style></head><body>
<h1>Hermes Voice Live E2E Test Suite (${passed}/${results.length} Passed)</h1>
<p class="sub">Run: ${esc(meta.startedAt)} · Target: ${esc(meta.displayBase)} · TVs: ${esc(meta.tvs.map(t => `${t.label} (${t.model})`).join(', ') || 'none')} · Total: ${esc(meta.totalSec)}s</p>
<div class="bar">
  <button class="active" data-f="all">All (${results.length})</button>
  ${categories.map(c => `<button data-f="${esc(c)}">${esc(c)} (${results.filter(r => r.category === c).length})</button>`).join('')}
  <button data-f="fail">Needs Review (${results.length - passed})</button>
</div>
${cards}
<script>
document.querySelectorAll('.bar button').forEach(btn => {
  btn.addEventListener('click', () => {
    document.querySelectorAll('.bar button').forEach(b => b.classList.remove('active'));
    btn.classList.add('active');
    const f = btn.dataset.f;
    document.querySelectorAll('article.card').forEach(el => {
      const show = f === 'all' || (f === 'fail' ? el.dataset.pass === 'false' : el.dataset.cat === f);
      el.classList.toggle('hidden', !show);
    });
  });
});
</script>
</body></html>`;

  fs.writeFileSync(path.join(BASE_OUT, 'gallery.html'), html);
}

const selected = ONLY_KEYS.length
  ? SCENARIOS.filter(s => ONLY_KEYS.includes(s.key))
  : SCENARIOS;

if (!selected.length) {
  console.error('No matching scenarios for --only:', ONLY_KEYS.join(','));
  process.exit(1);
}

const tvs = discoverAdbTVs();
const initState = await getState();
const initSceneId = initState.scene.id;
const initThinking = initState.thinkingTile?.slug || 'live-cellular-automata';
const startedAt = new Date().toISOString();
const suiteT0 = Date.now();

console.log(`Live Voice E2E Suite (${selected.length} scenarios)`);
console.log(`Output: ${BASE_OUT}`);
console.log(`Initial scene: ${initSceneId} | thinkingTile: ${initThinking} | connectedClients: ${initState.connectedClients}`);
console.log(`ADB TVs: ${tvs.map(t => `${t.label}=${t.serial} (${t.model})`).join(', ') || 'none'}`);

if (initState.connectedClients < 1) {
  console.error('ERROR: 0 connected display clients on Oliver. Open a display before running live tests.');
  process.exit(1);
}

const results = [];

try {
  for (let idx = 0; idx < selected.length; idx++) {
    const sc = selected[idx];
    const activeThinking = CYCLE_THINKING
      ? THINKING_CYCLE[idx % THINKING_CYCLE.length]
      : initThinking;

    console.log(`\n[${String(sc.id).padStart(2, '0')}/${selected.length}] ${sc.key} — ${sc.label}${CYCLE_THINKING ? ` (thinking=${activeThinking})` : ''}`);

    if (CYCLE_THINKING) {
      await setThinkingTile(activeThinking);
      await sleep(400);
    }

    const beforeId = (await getState()).scene.id;
    const t0 = Date.now();
    const voicePromise = runVoiceQuery(sc.query);

    let lastId = beforeId;
    let sawSplash = false;
    let splashSlug = null;
    let splashMs = null;
    let jevSceneId = null;
    let jevMs = null;
    let initialLoadingCount = 0;
    const captures = {};

    for (let tick = 0; tick < 600; tick++) {
      const st = (await getState()).scene;
      if (st.id !== lastId) {
        lastId = st.id;
        const dt = Date.now() - t0;
        const loadingEls = st.elements.filter(e => e.props?.loading);
        const slugs = st.elements.map(e => (e.props?.loading ? '…' : e.props?.loadError ? '!' : '') + (e.props?.artifactSlug || e.type));
        console.log(`  [+${dt}ms] ${st.id} (n=${st.elements.length}, transient=${Boolean(st.transient)}, loading=${loadingEls.length}): ${slugs.join(' ')}`);

        if (!sawSplash && st.elements.length === 1 && st.transient) {
          sawSplash = true;
          splashSlug = st.elements[0].props?.artifactSlug || null;
          splashMs = dt;
        } else if (!jevSceneId && st.elements.length >= 6) {
          jevSceneId = st.id;
          jevMs = dt;
          initialLoadingCount = loadingEls.length;
        }
      }
      const finished = await Promise.race([
        voicePromise.then(() => true),
        sleep(150).then(() => false),
      ]);
      if (finished) break;
    }

    const voiceRes = await voicePromise;
    const replyMs = Date.now() - t0;
    console.log(`  Reply (${replyMs}ms, exit=${voiceRes.code}): ${voiceRes.stdout.slice(0, 140).replace(/\n/g, ' ')}`);

    // Wait for Display Director subagent to finish populating deferred slots (up to 35s)
    const tFill = Date.now();
    for (let w = 0; w < 35; w++) {
      const st = (await getState()).scene;
      if (!st.elements.some(e => e.props?.loading)) break;
      await sleep(1000);
    }
    const fillMs = Date.now() - tFill;
    await sleep(1600);

    const finState = await getState();
    const fin = finState.scene;
    const slugs = fin.elements.map(e => e.props?.artifactSlug || e.type);
    const stuckLoaders = fin.elements.filter(e => e.props?.loading).length;
    const loadErrors = fin.elements.filter(e => e.props?.loadError).length;
    const keptJevLayout = Boolean(jevSceneId && fin.id === jevSceneId);
    const matchedExpected = !sc.expectAny?.length || sc.expectAny.some(exp => slugs.includes(exp));

    for (const tv of tvs) {
      try {
        captures[`Final (${tv.label.toUpperCase()} — ${tv.model})`] = captureTV(tv, `${String(sc.id).padStart(2, '0')}-${sc.key}`);
      } catch (e) {
        console.log(`  ADB capture failed on ${tv.label}: ${e.message}`);
      }
    }

    const issues = [];
    if (!sawSplash) issues.push('no full-screen thinking splash observed');
    if (sawSplash && splashSlug !== activeThinking) issues.push(`splash slug ${splashSlug} !== ${activeThinking}`);
    if (!jevSceneId) issues.push('no JEV mosaic layout observed');
    if (jevSceneId && !keptJevLayout) issues.push(`board replaced (${jevSceneId} -> ${fin.id})`);
    if (stuckLoaders > 0) issues.push(`${stuckLoaders} stuck loader(s)`);
    if (loadErrors > 0) issues.push(`${loadErrors} load error(s)`);
    if (!matchedExpected) issues.push(`expected one of [${sc.expectAny.join(', ')}]`);
    if (!voiceRes.stdout) issues.push('empty voice reply');
    if (tvs.length > 0 && Object.keys(captures).length < tvs.length) issues.push('missing TV capture');

    const passed = issues.length === 0;
    console.log(`  Result: ${passed ? 'PASS' : 'CHECK'} | keptJev=${keptJevLayout} matched=${matchedExpected} stuck=${stuckLoaders} fillWait=${fillMs}ms${issues.length ? ' | ' + issues.join('; ') : ''}`);

    results.push({
      id: sc.id,
      key: sc.key,
      category: sc.category,
      label: sc.label,
      query: sc.query,
      thinkingTile: activeThinking,
      reply: voiceRes.stdout,
      exitCode: voiceRes.code,
      sawSplash,
      splashSlug,
      splashMs,
      jevSceneId,
      jevMs,
      initialLoadingCount,
      replyMs,
      fillMs,
      finalSceneId: fin.id,
      keptJevLayout,
      matchedExpected,
      stuckLoaders,
      loadErrors,
      slugs,
      captures,
      issues,
      passed,
    });

    // Incrementally write results + gallery after each scenario so progress is always visible
    const meta = {
      startedAt,
      displayBase: DISPLAY_BASE,
      tvs,
      totalSec: ((Date.now() - suiteT0) / 1000).toFixed(1),
    };
    fs.writeFileSync(path.join(BASE_OUT, 'results.json'), JSON.stringify({ meta, results }, null, 2));
    writeGallery(results, meta);
  }
} finally {
  if (CYCLE_THINKING) {
    console.log(`\nRestoring thinkingTile=${initThinking}...`);
    try { await setThinkingTile(initThinking); } catch {}
  }
  console.log(`Restoring initial scene ${initSceneId}...`);
  try {
    const hist = JSON.parse(
      execFileSync(
        'ssh',
        [OLIVER_SSH, `docker exec hermes-dash node -e 'console.log(JSON.stringify(require("/data/state.json").history.map(h=>h.id)))'`],
        { encoding: 'utf8' }
      )
    );
    const revIdx = [...hist].reverse().indexOf(initSceneId);
    if (revIdx >= 0) await mcpCall('restore_scene', { steps: revIdx + 1 });
    await sleep(1200);
    const endSt = await getState();
    console.log(`Restored scene=${endSt.scene.id} thinkingTile=${endSt.thinkingTile?.slug} clients=${endSt.connectedClients}`);
  } catch (e) {
    console.error('Failed to restore initial scene:', e.message);
  }
  try {
    if (fs.existsSync(LATEST_LINK) || fs.lstatSync(LATEST_LINK)) fs.rmSync(LATEST_LINK, { force: true, recursive: true });
  } catch {}
  try {
    fs.symlinkSync(BASE_OUT, LATEST_LINK);
  } catch {}
}

const passedCount = results.filter(r => r.passed).length;
console.log(`\n================ SUMMARY: ${passedCount}/${results.length} PASSED ================`);
for (const r of results) {
  console.log(
    `${r.passed ? '✓' : '⚠'} #${String(r.id).padStart(2, '0')} ${r.key.padEnd(20)} | splash=${r.sawSplash ? 'Y' : 'N'} jev=${r.keptJevLayout ? 'Y' : 'N'} exp=${r.matchedExpected ? 'Y' : 'N'} stuck=${r.stuckLoaders} | ${r.slugs.slice(0, 4).join(', ')}${r.issues.length ? ' [' + r.issues.join('; ') + ']' : ''}`
  );
}
console.log(`Gallery: ${path.join(BASE_OUT, 'gallery.html')}`);
process.exit(passedCount === results.length ? 0 : 2);
