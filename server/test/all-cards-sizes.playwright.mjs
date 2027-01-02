// Comprehensive Playwright test suite:
// 1. Verifies Conway's Game of Life has zero headings on ALL tile sizes (even with simTitle).
// 2. Verifies both Jeopardy tiles (auto-jeopardy-tile & jeopardy-trivia-grid) flip through multiple Q/A pairs
//    AND honor waitForGuess/revealed.
// 3. Verifies flashcard-study-deck handles all payload shapes (array, nested object, cards, single card)
//    and flips through multiple cards without falling back to default text.
// 4. Renders ALL built-in cards across ALL 8 tile sizes (1x1, 2x1, 1x2, 2x2, 3x2, 4x2, 3x4, 6x4)
//    at 1920x1080 and 1280x720 via the real server & renderer, checking for JS errors, fallbacks,
//    blank renders, and overflow/layout issues.

import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '../..');
const SERVER_DIR = path.resolve(__dirname, '..');
const SEED_DIR = path.join(SERVER_DIR, 'seed-artifacts');
const OUT_DIR = path.join(ROOT, 'private/card-sizes');
fs.mkdirSync(OUT_DIR, { recursive: true });

// Load Playwright (prefer full playwright package installed in npx cache, else playwright-core)
let chromium;
try {
  const pw = await import('/Users/patrickhoepner/.npm/_npx/9833c18b2d85bc59/node_modules/playwright/index.mjs');
  chromium = pw.chromium;
} catch {
  const pw = await import('playwright-core');
  chromium = pw.chromium;
}

const ALL_SIZES = [
  { name: '1x1', colSpan: 1, rowSpan: 1 },
  { name: '2x1', colSpan: 2, rowSpan: 1 },
  { name: '1x2', colSpan: 1, rowSpan: 2 },
  { name: '2x2', colSpan: 2, rowSpan: 2 },
  { name: '3x2', colSpan: 3, rowSpan: 2 },
  { name: '4x2', colSpan: 4, rowSpan: 2 },
  { name: '3x4', colSpan: 3, rowSpan: 4 },
  { name: '6x4', colSpan: 6, rowSpan: 4 },
];

// Tiny local valid SVG data URI for image-based tiles so tests never depend on external CDNs
const TEST_IMG =
  'data:image/svg+xml;base64,' +
  Buffer.from(
    '<svg xmlns="http://www.w3.org/2000/svg" width="640" height="480" viewBox="0 0 640 480">' +
      '<defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="#1d4ed8"/><stop offset="100%" stop-color="#7c3aed"/></linearGradient></defs>' +
      '<rect width="640" height="480" fill="url(#g)"/><circle cx="320" cy="240" r="120" fill="#38bdf8" opacity="0.6"/>' +
      '</svg>'
  ).toString('base64');

const TEST_QR =
  'data:image/svg+xml;base64,' +
  Buffer.from(
    '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 21 21"><rect width="21" height="21" fill="#fff"/>' +
      '<rect x="2" y="2" width="5" height="5" fill="#000"/><rect x="14" y="2" width="5" height="5" fill="#000"/>' +
      '<rect x="2" y="14" width="5" height="5" fill="#000"/><rect x="9" y="9" width="3" height="3" fill="#000"/></svg>'
  ).toString('base64');

const BILL_CLINTON_DECK = {
  topic: 'Bill Clinton',
  flashcardDeck: [
    { front: "What is Bill Clinton's full name?", back: 'William Jefferson Clinton, born William Jefferson Blythe III on August 19, 1946' },
    { front: 'Which presidency number and years?', back: '42nd President of the United States, 1993 to 2001' },
    { front: 'Which state is he from?', back: 'Arkansas' },
    { front: 'Who did he defeat for president?', back: 'George H. W. Bush (1992), then Bob Dole (1996)' },
    { front: 'Who is he married to?', back: 'Hillary Clinton' },
  ],
};

const MULTI_JEOPARDY_CLUES = [
  { category: 'SOLAR SYSTEM', value: 200, clue: 'This seventh planet from the Sun rotates on its side at a 98-degree tilt.', response: 'What is Uranus?', year: 2021 },
  { category: 'SOLAR SYSTEM', value: 400, clue: 'Olympus Mons, the tallest volcano in the solar system, rises on this planet.', response: 'What is Mars?', year: 2020 },
  { category: 'SOLAR SYSTEM', value: 600, clue: 'A giant hexagonal jet-stream storm swirls over this ringed planet’s north pole.', response: 'What is Saturn?', year: 2022 },
  { category: 'SOLAR SYSTEM', value: 800, clue: 'Named for a sea god, this ice giant has supersonic winds exceeding 1,200 mph.', response: 'What is Neptune?', year: 2019 },
];

function sampleDataFor(slug) {
  const nowIso = new Date().toISOString();
  const baseWeather = {
    location: 'Minneapolis, MN',
    temperature: 42,
    feelsLike: 37,
    high: 48,
    low: 29,
    condition: 'cloudy',
    conditionText: 'Partly Cloudy',
    windSpeed: 8,
    windUnit: 'mph',
    windDir: 'NW',
    windGust: 14,
    humidity: 64,
    unit: '°F',
    sunriseIso: new Date(Date.now() - 2 * 3600e3).toISOString(),
    sunsetIso: new Date(Date.now() + 5 * 3600e3).toISOString(),
    hourly: Array.from({ length: 12 }, (_, i) => ({
      time: new Date(Date.now() + i * 3600e3).toISOString(),
      hour_label: `${(9 + i) % 12 || 12} ${9 + i >= 12 ? 'PM' : 'AM'}`,
      temp: 40 + (i % 5),
      precipProb: i * 5,
    })),
    days: [
      { day: 'Mon', high: 48, low: 30, condition: 'sunny', precipProb: 10 },
      { day: 'Tue', high: 51, low: 33, condition: 'cloudy', precipProb: 20 },
      { day: 'Wed', high: 45, low: 28, condition: 'rain', precipProb: 70 },
    ],
    updatedAt: nowIso,
  };

  const map = {
    'hermes-answer-tile': {
      title: 'POUR-OVER RATIO',
      badge: 'SUMMARY',
      summary: 'Use a 1:16 coffee-to-water ratio (20g medium-fine coffee to 320g water at 200°F) for a balanced cup.',
      bullets: ['Bloom with 45g water for 45 seconds', 'Finish total pour around 2:45–3:15', 'Grind finer if sour, coarser if bitter'],
      footer: 'Hermes Summary',
      color: 'teal',
    },
    'auto-qr-tile': { url: 'https://github.com/P-Hoep/hermes-dash', qrImage: TEST_QR },
    'auto-photo-tile': { query: 'aurora', imageUrl: TEST_IMG, photos: [{ url: TEST_IMG, title: 'Aurora' }] },
    'auto-ascii-photo-tile': { query: 'aurora', style: 'color', imageUrl: TEST_IMG, photos: [{ url: TEST_IMG, title: 'Aurora', source: 'pixabay' }] },
    'auto-gif-tile': { query: 'cat', gifUrl: TEST_IMG },
    'auto-video-tile': { query: 'ocean', posterUrl: TEST_IMG },
    'auto-movie-tile': { query: 'Arrival', title: 'Arrival', year: '2016', rating: '★ 7.9', overview: 'A linguist works to communicate with aliens.', imageUrl: TEST_IMG },
    'auto-imagine-tile': { prompt: 'cyberpunk city', imageUrl: TEST_IMG },
    'auto-youtube-tile': { query: 'space', videoId: 'abc', title: 'Exploring Deep Space', channel: 'Cosmos Lab', description: 'Journey beyond the solar system.', imageUrl: TEST_IMG },
    'auto-wiki-card': { topic: 'Octopus', title: 'Octopus', subtitle: 'Marine mollusk', summary: 'Octopuses are soft-bodied eight-limbed mollusks with three hearts and blue copper-based blood.', imageUrl: TEST_IMG },
    'auto-weather-tile': { location: 'Minneapolis, MN', ...baseWeather },
    'auto-news-tile': { label: 'Tech News', headlines: [{ title: 'New telescope captures distant exoplanet', source: 'Science Daily' }, { title: 'Open-source display project ships live tiles', source: 'Dev Wire' }], updatedAt: nowIso },
    'auto-trivia-tile': { questions: [{ category: 'Science', question: 'What is the chemical symbol for gold?', answer: 'Au' }, { category: 'Space', question: 'Which planet is closest to the Sun?', answer: 'Mercury' }] },
    'auto-map-tile': { title: 'Minneapolis', address: 'Minneapolis, MN', lat: 44.9778, lon: -93.265 },
    'auto-sports-tile': { league: 'NFL', games: [{ league: 'NFL', status: 'Final', away: 'GB', awayScore: 17, home: 'MIN', homeScore: 24, name: 'GB @ MIN' }] },
    'auto-crypto-tile': { coin: 'bitcoin', symbol: 'BTC', name: 'Bitcoin', price: 94250, change24h: 3.4, marketCap: 1.85e12, sparkline: [90, 91, 93, 92, 94, 95] },
    'auto-stock-tile': { symbol: 'AAPL', price: 237.45, percent: 0.91, high: 239.1, low: 234.8, asOf: nowIso },
    'auto-word-tile': { word: 'Petrichor', phonetic: '/ˈpɛt.rɪ.kɔːr/', partOfSpeech: 'noun', definition: 'A pleasant smell that frequently accompanies the first rain after dry weather.', example: 'The warm petrichor rose from the garden path.' },
    'auto-book-tile': { query: 'Dune', title: 'Dune', author: 'Frank Herbert', year: '1965', rating: '★ 4.7', blurb: 'On the desert planet Arrakis, Paul Atreides leads a desert revolution.', coverUrl: TEST_IMG },
    'auto-space-tile': { mode: 'launch', provider: 'SpaceX', status: 'Go', mission: 'Starlink Group 12', pad: 'LC-39A', net: new Date(Date.now() + 7200e3).toISOString() },
    'auto-joke-tile': { setup: 'Why do octopuses never lose a fight?', punchline: 'Because they are always well-armed.' },
    'auto-quote-tile': { quote: 'Somewhere, something incredible is waiting to be known.', author: 'Carl Sagan' },
    'auto-cocktail-tile': { title: 'Old Fashioned', subtitle: 'Classic Whiskey', imageUrl: TEST_IMG, ingredients: [{ item: 'Bourbon', amount: '2 oz' }, { item: 'Bitters', amount: '2 dashes' }], instructions: 'Stir over a large ice cube and garnish with orange peel.' },
    'auto-meal-tile': { title: 'Pad Thai', subtitle: 'Thai · Noodles', imageUrl: TEST_IMG, ingredients: [{ item: 'Rice Noodles', amount: '8 oz' }, { item: 'Tamarind', amount: '2 tbsp' }], instructions: 'Stir-fry noodles with tamarind sauce, egg, and peanuts.' },
    'auto-pokemon-tile': { id: 94, name: 'Gengar', types: ['ghost', 'poison'], genus: 'Shadow Pokémon', heightM: 1.5, weightKg: 40.5, flavor: 'Lurks in shadows to steal warmth.', stats: { hp: 60, atk: 65, def: 60, spd: 110 }, imageUrl: TEST_IMG },
    'auto-history-today-tile': { dateLabel: 'JAN 1', events: [{ year: 1863, text: 'The Emancipation Proclamation takes effect.', imageUrl: TEST_IMG }, { year: 1983, text: 'ARPANET officially adopts TCP/IP.', imageUrl: TEST_IMG }] },
    'auto-sun-moon-tile': { location: 'Minneapolis, MN', sunriseIso: baseWeather.sunriseIso, sunsetIso: baseWeather.sunsetIso, moon: { name: 'Waxing Gibbous', phase: 0.35, illumination: 78 } },
    'auto-aurora-forecast-tile': { kp: 5.2, storm: 'G1 MINOR', verdict: 'Visible on northern horizon', history: [2, 3, 4, 5.2, 4.8, 3.9] },
    'auto-earthquake-tile': { total24h: 42, top: { mag: 5.8, place: '62 km W of Anchorage, AK', depthKm: 34, lat: 61.2, lon: -149.9 }, quakes: [{ place: 'Anchorage, AK', mag: 5.8 }, { place: 'Honshu, Japan', mag: 5.1 }] },
    'auto-reddit-tile': { subreddit: 'r/EarthPorn', posts: [{ title: 'Sunrise over Banff Lake', score: 14200, imageUrl: TEST_IMG }] },
    'auto-transit-traffic-tile': { from: 'Minneapolis', to: 'MSP Airport', minutes: 18, miles: 12.4, lat: 44.88, lon: -93.22, updatedAt: nowIso },
    'auto-webshot-tile': { url: 'https://example.com', domain: 'example.com', title: 'Example Domain', imageUrl: TEST_IMG, capturedAt: nowIso },
    'auto-llm-tile': { title: 'SPACE FACT', text: 'A day on Venus is longer than a year on Venus.', backTitle: 'WHY?', backText: 'Venus spins backward once every 243 Earth days, slower than its 225-day orbit.' },
    'auto-jeopardy-tile': { topic: 'Solar System', clues: MULTI_JEOPARDY_CLUES },
    'jeopardy-trivia-grid': {
      jeopardyBoard: {
        categories: ['SOLAR SYSTEM', 'SCIENCE', 'HISTORY'],
        clues: MULTI_JEOPARDY_CLUES.map(c => ({ category: c.category, value: `$${c.value}`, clue: c.clue, answer: c.response })),
      },
    },
    'flashcard-study-deck': BILL_CLINTON_DECK,
    'auto-nasa-tile': { mode: 'apod', title: 'Pillars of Creation', date: '2027-01-01', copyright: 'NASA / JWST', explanation: 'Towering columns of interstellar gas and dust in the Eagle Nebula.', imageUrl: TEST_IMG },
    'auto-firecrawl-tile': { url: 'https://example.com', domain: 'example.com', title: 'Weekly Digest', summary: 'Top engineering releases and benchmarks from this week.', points: ['Faster rendering pipeline', 'Lower memory usage'], scrapedAt: nowIso },
    'live-svg-canvas': { title: 'VECTOR', svg: '<svg viewBox="0 0 100 100" xmlns="http://www.w3.org/2000/svg"><circle cx="50" cy="50" r="40" fill="#38bdf8"/></svg>', flipNotes: 'Rendered cleanly in sandbox.' },
    'live-cellular-automata': { rule: 'life', palette: 'cyan', simTitle: 'Conway Heading Should Stay Hidden' },
    'live-pixel-canvas': { artTitle: 'OCTOPUS', pixels: ['..PPPP..', '.PPPPPP.', '.PWPPWP.', '.PPPPPP.', '..P..P..'] },
    'chart-bar': { title: 'Bike Rides', unit: 'mi', labels: ['Mon', 'Tue', 'Wed', 'Thu', 'Fri'], values: [12, 7, 18, 10, 15] },
    'chart-line': { title: 'Temp Trend', unit: '°F', labels: ['9a', '12p', '3p', '6p'], values: [38, 45, 49, 41] },
    'chart-area': { title: 'CPU Load', unit: '%', labels: ['1m', '2m', '3m', '4m'], values: [22, 35, 29, 41] },
    'chart-donut': { title: 'Storage', unit: 'GB', labels: ['Movies', 'Music', 'Books', 'Free'], values: [420, 120, 45, 315] },
    'chart-spark': { title: 'Latency', unit: 'ms', values: [14, 16, 12, 18, 13, 15] },
    'glance-sun': baseWeather,
    'glance-trend': baseWeather,
    'glance-rain': baseWeather,
    'glance-wind': baseWeather,
    'glance-world': { timezone: 'Europe/London', label: 'London' },
    'rain-next-hours': { rainHours: { verdict: 'Dry next 4 hours', hours: baseWeather.hourly.slice(0, 4) } },
    'weather-severe-alert': { weatherAlert: { severity: 'Advisory', headline: 'Winter Weather Advisory', area: 'Twin Cities Metro', expires: '6:00 PM' } },
    'morning-daily-briefing': { weather: baseWeather, news: { headlines: [{ title: 'Clear skies expected this afternoon' }] } },
    'kitchen-timer-multi': { kitchenTimers: { timers: [{ label: 'Pasta', seconds: 420 }, { label: 'Sauce', seconds: 900 }] } },
    'hermes-task-pipeline': { pipeline: { name: 'Build Pipeline', status: 'Running', percent: 65, steps: [{ label: 'Compile', done: true }, { label: 'Test', active: true }] } },
    'recipe-step-chef': { recipe: { name: 'Carbonara', stepNumber: 2, totalSteps: 5, instruction: 'Whisk egg yolks with Pecorino Romano and black pepper.', ingredients: [{ name: 'Eggs', amount: '4' }, { name: 'Pecorino', amount: '1 cup' }] } },
    'delayed-jobs-board': { delayedJobs: { jobs: [{ label: 'Morning alarm', nextRun: '7:00 AM', state: 'Armed' }] } },
    'download-filing-guard': { filingGuard: { items: [{ name: 'Dune.2021.mkv', stage: 'Ready' }] } },
    'voice-memory-profile': { voiceMemory: { items: [{ key: 'City', value: 'Minneapolis' }, { key: 'Units', value: 'Imperial' }] } },
    'voice-choice-board': { voiceChoice: { prompt: 'Say a number', candidates: [{ title: 'Arrival', subtitle: '2016' }, { title: 'Interstellar', subtitle: '2014' }] } },
    'misheard-name-resolver': { resolver: { spoken: 'Doon', candidates: [{ title: 'Dune', provider: 'Jellyfin' }] } },
    'speaker-health-map': { satellites: [{ name: 'Living Room Echo', state: 'Idle', volume: 40 }] },
    'library-bridge-health': { bridges: [{ name: 'Jellyfin', status: 'OK' }, { name: 'Navidrome', status: 'OK' }] },
    'automation-repairs-health': { automations: [{ name: 'Night Dim', state: 'On' }] },
    'entry-lock-timeline': { entries: [{ name: 'Front Door', state: 'Locked' }] },
    'blender-render-studio': { blender: { scene: 'Spaceship.blend', status: 'Rendering', percent: 72, frame: 72, totalFrames: 100, eta: '2m 15s' } },
  };

  if (map[slug]) return map[slug];
  if (slug.startsWith('mcp-')) {
    return {
      mcpView: {
        title: slug.replace('mcp-', '').replace('-live', '').toUpperCase(),
        subtitle: 'Live Test View',
        status: 'ONLINE',
        hero: '42',
        rows: [
          { label: 'Primary Service', value: 'Healthy' },
          { label: 'Active Items', value: '12' },
          { label: 'Latency', value: '14 ms' },
        ],
        footer: 'Verified Live',
        updatedAt: nowIso,
      },
    };
  }
  return null;
}

const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'hermes-cards-test-'));
const token = 'test-token-all-cards';
const port = 18477;
const baseUrl = `http://127.0.0.1:${port}`;

const serverProc = spawn(process.execPath, ['src/index.js'], {
  cwd: SERVER_DIR,
  env: {
    ...process.env,
    PORT: String(port),
    DATA_DIR: tmpDir,
    AUTH_TOKEN: token,
    VIEWER_USERS: 'tester:testpass1',
    PUBLIC_BASE_URL: baseUrl,
  },
  stdio: ['ignore', 'pipe', 'pipe'],
});
serverProc.stderr.on('data', d => {
  const s = d.toString().trim();
  if (s) console.error('[server]', s);
});

let healthy = false;
for (let i = 0; i < 60; i++) {
  try {
    const r = await fetch(`${baseUrl}/health`);
    if (r.ok) { healthy = true; break; }
  } catch {}
  await new Promise(r => setTimeout(r, 120));
}
if (!healthy) throw new Error('Ephemeral server failed to become healthy');

// Authenticate a viewer session cookie for Playwright
const loginRes = await fetch(`${baseUrl}/auth/login`, {
  method: 'POST',
  headers: { 'Content-Type': 'application/json' },
  body: JSON.stringify({ username: 'tester', password: 'testpass1' }),
});
assert.equal(loginRes.status, 200, 'Viewer login failed');
const setCookie = loginRes.headers.get('set-cookie') || '';
const cookiePair = setCookie.split(';')[0];
const [cookieName, cookieVal] = cookiePair.split('=');
assert.ok(cookieName && cookieVal, 'Missing viewer auth cookie');

async function mcpTool(name, args = {}) {
  const res = await fetch(`${baseUrl}/mcp`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${token}`,
      'Content-Type': 'application/json',
      Accept: 'application/json, text/event-stream',
    },
    body: JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'tools/call', params: { name, arguments: args } }),
  });
  const txt = await res.text();
  const dataLine = txt.split(/\r?\n/).filter(l => l.startsWith('data:')).map(l => l.slice(5).trim()).pop();
  const parsed = JSON.parse(dataLine || txt);
  if (parsed.error || parsed.result?.isError) {
    throw new Error(`MCP ${name} failed: ${parsed.error?.message || parsed.result?.content?.[0]?.text}`);
  }
  return JSON.parse(parsed.result.content[0].text);
}

const seedFiles = fs.readdirSync(SEED_DIR).filter(f => f.endsWith('.json')).sort();
const artifacts = seedFiles.flatMap(f => JSON.parse(fs.readFileSync(path.join(SEED_DIR, f), 'utf8')));
const artBySlug = new Map(artifacts.map(a => [a.slug, a]));
console.log(`Loaded ${artifacts.length} built-in artifacts on ephemeral test server ${baseUrl}`);

async function setDirectScene(elements, cols = 6, rows = 4) {
  await mcpTool('set_scene', {
    layout: 'dashboard',
    columns: cols,
    rows,
    gap: 8,
    padding: 0,
    elements,
  });
}

function makeHtmlEl(slot, slug, colSpan, rowSpan, overrideData) {
  const art = artBySlug.get(slug);
  assert.ok(art, `Artifact ${slug} not found`);
  const data = overrideData !== undefined ? overrideData : (sampleDataFor(slug) ?? art.defaultData ?? {});
  return {
    id: `el_${slot}_${slug}`,
    type: 'html',
    content: { html: art.html, css: art.css, js: art.js },
    layout: { colSpan, rowSpan },
    props: {
      slot,
      artifactSlug: slug,
      artifactVersion: 1,
      instanceData: data,
      dataKeys: art.dataKeys || [],
    },
  };
}

async function inspectShells(page) {
  const shells = page.locator('.el-shell');
  const count = await shells.count();
  const out = [];
  for (let i = 0; i < count; i++) {
    const sh = shells.nth(i);
    const meta = await sh.evaluate(el => {
      const r = el.getBoundingClientRect();
      return {
        id: el.dataset.elId || '',
        fallback: el.dataset.fallback || '',
        shellHeader: Boolean(el.querySelector('.el-header')),
        w: Math.round(r.width),
        h: Math.round(r.height),
      };
    });
    const fl = sh.frameLocator('iframe');
    const inner = await fl.locator('body').evaluate(body => {
      const doc = body.ownerDocument;
      const hud = doc.querySelector('.ca-hud');
      const cv = doc.querySelector('canvas');
      const text = (body.innerText || '').trim();
      const imgs = Array.from(doc.querySelectorAll('img')).filter(im => getComputedStyle(im).display !== 'none');
      const svgs = Array.from(doc.querySelectorAll('svg')).filter(s => getComputedStyle(s).display !== 'none');
      const canvases = Array.from(doc.querySelectorAll('canvas')).filter(c => c.width > 0 && c.height > 0);
      const anims = typeof doc.getAnimations === 'function' ? doc.getAnimations().length : 0;
      const hasVisual = text.length > 0 || imgs.length > 0 || svgs.length > 0 || canvases.length > 0 || anims > 0;
      const hOverflow = doc.documentElement.scrollWidth - doc.documentElement.clientWidth;
      return {
        visibleText: text,
        textLen: text.length,
        textSample: text.slice(0, 60),
        hudDisplay: hud ? getComputedStyle(hud).display : 'missing',
        canvasWidth: cv?.width || 0,
        canvasHeight: cv?.height || 0,
        hasVisual,
        hOverflow,
        flipped: Boolean(doc.getElementById('flip')?.classList.contains('flipped')),
        clue: (doc.getElementById('clue')?.textContent || '').trim(),
        ans: (doc.getElementById('ans')?.textContent || '').trim(),
        idx: (doc.getElementById('idx')?.textContent || '').trim(),
        topic: (doc.getElementById('tp')?.textContent || '').trim(),
        front: (doc.getElementById('fr')?.textContent || '').trim(),
        back: (doc.getElementById('bk')?.textContent || '').trim(),
      };
    });
    out.push({ ...meta, ...inner });
  }
  return out;
}

const browser = await chromium.launch();
const context = await browser.newContext();
await context.addCookies([{ name: cookieName, value: cookieVal, url: baseUrl }]);
const failures = [];

try {
  // =========================================================================
  // PART 1: Conway's Game of Life — ZERO headings at ALL 8 tile sizes
  // =========================================================================
  console.log('\n[1/4] Testing Conway\'s Game of Life (no headings at ANY size)...');
  {
    const page = await context.newPage();
    await page.setViewportSize({ width: 1920, height: 1080 });
    const pageErrors = [];
    page.on('pageerror', e => pageErrors.push(e.message));
    await page.goto(baseUrl + '/?capture=1', { waitUntil: 'domcontentloaded' });

    for (const sz of ALL_SIZES) {
      const elements = [
        makeHtmlEl('life_plain', 'live-cellular-automata', sz.colSpan, sz.rowSpan, { rule: 'life', palette: 'cyan' }),
      ];
      if (sz.colSpan <= 3 && sz.rowSpan <= 2) {
        elements.push(
          makeHtmlEl('life_titled', 'live-cellular-automata', sz.colSpan, sz.rowSpan, {
            rule: 'life',
            palette: 'emerald',
            simTitle: "Conway's Game of Life",
          })
        );
      } else {
        // Test titled separately for large sizes
        await setDirectScene([
          makeHtmlEl('life_titled', 'live-cellular-automata', sz.colSpan, sz.rowSpan, {
            rule: 'life',
            palette: 'emerald',
            simTitle: "Conway's Game of Life",
          }),
        ]);
        await page.waitForTimeout(350);
        const [titledCheck] = await inspectShells(page);
        assert.equal(titledCheck.shellHeader, false, `Conway ${sz.name} (simTitle) had outer .el-header`);
        assert.equal(titledCheck.visibleText, '', `Conway ${sz.name} (simTitle) had visible text: "${titledCheck.visibleText}"`);
        assert.equal(titledCheck.hudDisplay, 'none', `Conway ${sz.name} (simTitle) had .ca-hud display=${titledCheck.hudDisplay}`);
        assert.ok(titledCheck.canvasWidth > 0, `Conway ${sz.name} canvas did not initialize`);
      }

      await setDirectScene(elements);
      await page.waitForTimeout(400);
      const checks = await inspectShells(page);

      for (const c of checks) {
        assert.equal(c.shellHeader, false, `Conway ${sz.name} (${c.id}) rendered outer header`);
        assert.equal(c.visibleText, '', `Conway ${sz.name} (${c.id}) showed heading/text: "${c.visibleText}"`);
        assert.equal(c.hudDisplay, 'none', `Conway ${sz.name} (${c.id}) hud display was ${c.hudDisplay}`);
        assert.ok(c.canvasWidth > 0 && c.canvasHeight > 0, `Conway ${sz.name} (${c.id}) canvas invalid`);
      }
      if (['1x1', '2x2', '6x4'].includes(sz.name)) {
        await page.screenshot({ path: path.join(OUT_DIR, `conway-${sz.name}.png`) });
      }
    }
    assert.equal(pageErrors.length, 0, `Conway page errors: ${pageErrors.join('; ')}`);
    await page.close();
    console.log('  ✓ Conway\'s Game of Life passed all 8 sizes (plain & with simTitle) with zero headings');
  }

  // =========================================================================
  // PART 2: Jeopardy cards — multi-clue flipping + waitForGuess/reveal
  // =========================================================================
  console.log('\n[2/4] Testing Jeopardy cards (multiple Q/A flips + waitForGuess)...');
  {
    const page = await context.newPage();
    await page.setViewportSize({ width: 1920, height: 1080 });
    await page.clock.install();
    await page.goto(baseUrl + '/?capture=1', { waitUntil: 'domcontentloaded' });

    await setDirectScene([
      makeHtmlEl('auto_j', 'auto-jeopardy-tile', 3, 2, { topic: 'Solar System', clues: MULTI_JEOPARDY_CLUES }),
      makeHtmlEl('grid_j', 'jeopardy-trivia-grid', 3, 2, {
        jeopardyBoard: {
          categories: ['SOLAR SYSTEM'],
          clues: MULTI_JEOPARDY_CLUES.map(c => ({ category: c.category, value: `$${c.value}`, clue: c.clue, answer: c.response })),
        },
      }),
      makeHtmlEl('hold_j', 'auto-jeopardy-tile', 3, 2, {
        topic: 'Solar System',
        waitForGuess: true,
        clues: [MULTI_JEOPARDY_CLUES[0]],
      }),
      makeHtmlEl('def_j', 'jeopardy-trivia-grid', 3, 2, artBySlug.get('jeopardy-trivia-grid').defaultData),
    ]);
    await page.clock.runFor(600);

    const readJeopardy = () => inspectShells(page);

    const t0 = await readJeopardy();
    await page.screenshot({ path: path.join(OUT_DIR, 'jeopardy-step1-front.png') });
    for (const r of t0) {
      assert.equal(r.flipped, false, `${r.id} should start unflipped`);
      assert.ok(r.clue.length > 10, `${r.id} missing clue 1`);
    }
    assert.equal(t0[0].idx, '1 / 4', 'auto-jeopardy-tile should show 1 / 4');
    assert.equal(t0[1].idx, '1 / 4', 'jeopardy-trivia-grid should show 1 / 4');
    assert.equal(t0[3].idx, '1 / 4', 'jeopardy-trivia-grid defaultData should have 4 clues');

    // Advance 8.2s -> all non-hold cards should flip to Answer #1; hold_j MUST remain unflipped!
    await page.clock.runFor(8200);
    await new Promise(r => setTimeout(r, 950));
    const t1 = await readJeopardy();
    await page.screenshot({ path: path.join(OUT_DIR, 'jeopardy-step2-answer1.png') });
    assert.equal(t1[0].flipped, true, 'auto-jeopardy-tile should flip to Answer #1');
    assert.match(t1[0].ans, /Uranus/i, 'auto-jeopardy-tile Answer #1 mismatch');
    assert.equal(t1[1].flipped, true, 'jeopardy-trivia-grid should flip to Answer #1');
    assert.match(t1[1].ans, /Uranus/i, 'jeopardy-trivia-grid Answer #1 mismatch');
    assert.equal(t1[2].flipped, false, 'waitForGuess Jeopardy tile MUST NOT auto-flip');
    assert.equal(t1[2].ans, '', 'waitForGuess Jeopardy tile MUST NOT expose answer before reveal');
    assert.equal(t1[3].flipped, true, 'default jeopardy-trivia-grid should flip to Answer #1');

    // Advance another 8.6s -> should unflip and advance to Clue #2 (Mars / Gold)!
    await page.clock.runFor(8600);
    await new Promise(r => setTimeout(r, 950));
    const t2 = await readJeopardy();
    await page.screenshot({ path: path.join(OUT_DIR, 'jeopardy-step3-clue2.png') });
    assert.equal(t2[0].flipped, false, 'auto-jeopardy-tile should unflip for Clue #2');
    assert.equal(t2[0].idx, '2 / 4', 'auto-jeopardy-tile should advance to 2 / 4');
    assert.notEqual(t2[0].clue, t0[0].clue, 'auto-jeopardy-tile Clue #2 should differ from Clue #1');
    assert.equal(t2[1].flipped, false, 'jeopardy-trivia-grid should unflip for Clue #2');
    assert.equal(t2[1].idx, '2 / 4', 'jeopardy-trivia-grid should advance to 2 / 4');
    assert.notEqual(t2[1].clue, t0[1].clue, 'jeopardy-trivia-grid Clue #2 should differ from Clue #1');
    assert.equal(t2[2].flipped, false, 'waitForGuess Jeopardy tile MUST STILL stay unflipped after 16s');
    assert.equal(t2[3].idx, '2 / 4', 'default jeopardy-trivia-grid should advance to 2 / 4');

    // Advance another 8.2s -> Answer #2 (Mars)
    await page.clock.runFor(8200);
    const t3 = await readJeopardy();
    assert.equal(t3[0].flipped, true, 'auto-jeopardy-tile should flip to Answer #2');
    assert.match(t3[0].ans, /Mars/i, 'auto-jeopardy-tile Answer #2 should be Mars');
    assert.equal(t3[1].flipped, true, 'jeopardy-trivia-grid should flip to Answer #2');
    assert.match(t3[1].ans, /Mars/i, 'jeopardy-trivia-grid Answer #2 should be Mars');

    // Advance another 8.6s -> Clue #3 (Saturn)
    await page.clock.runFor(8600);
    const t4 = await readJeopardy();
    assert.equal(t4[0].idx, '3 / 4', 'auto-jeopardy-tile should advance to 3 / 4');
    assert.equal(t4[1].idx, '3 / 4', 'jeopardy-trivia-grid should advance to 3 / 4');

    await page.close();
    console.log('  ✓ Both Jeopardy tiles flipped smoothly through Clue 1 -> Ans 1 -> Clue 2 -> Ans 2 -> Clue 3, and waitForGuess held cleanly');
  }

  // =========================================================================
  // PART 3: Flashcard artifact — all payload shapes + multi-card cycling
  // =========================================================================
  console.log('\n[3/4] Testing Flashcard artifact (all payload shapes + multi-card cycling)...');
  {
    const page = await context.newPage();
    await page.setViewportSize({ width: 1920, height: 1080 });
    await page.clock.install();
    await page.goto(baseUrl + '/?capture=1', { waitUntil: 'domcontentloaded' });

    await setDirectScene([
      // Shape 1: Exact live payload Hermes sent (flashcardDeck as array + top-level topic)
      makeHtmlEl('fc_array', 'flashcard-study-deck', 3, 2, BILL_CLINTON_DECK),
      // Shape 2: Top-level cards array + topic
      makeHtmlEl('fc_cards', 'flashcard-study-deck', 3, 2, {
        topic: 'SPANISH',
        cards: [
          { term: 'Gato', definition: 'Cat' },
          { term: 'Perro', definition: 'Dog' },
          { term: 'Estrella', definition: 'Star' },
        ],
      }),
      // Shape 3: Nested flashcardDeck object with question/answer aliases
      makeHtmlEl('fc_nested', 'flashcard-study-deck', 3, 2, {
        flashcardDeck: {
          deckName: 'ASTRONOMY',
          cards: [
            { question: 'Nearest star to Earth?', answer: 'The Sun' },
            { question: 'Largest moon of Saturn?', answer: 'Titan' },
          ],
        },
      }),
      // Shape 4: Single-card legacy shape
      makeHtmlEl('fc_single', 'flashcard-study-deck', 3, 2, {
        flashcardDeck: { topic: 'PHYSICS', front: 'F = ma', back: "Newton's Second Law of Motion" },
      }),
    ]);
    await page.clock.runFor(600);

    const readFlashcards = () => inspectShells(page);

    const f0 = await readFlashcards();
    await page.screenshot({ path: path.join(OUT_DIR, 'flashcard-step1-front.png') });
    assert.equal(f0[0].topic, 'Bill Clinton', 'fc_array topic mismatch');
    assert.match(f0[0].front, /full name/i, 'fc_array fell back instead of showing Bill Clinton card 1!');
    assert.equal(f0[0].idx, '1 / 5', 'fc_array index should be 1 / 5');
    assert.equal(f0[1].front, 'Gato', 'fc_cards should show Gato');
    assert.equal(f0[1].idx, '1 / 3', 'fc_cards index should be 1 / 3');
    assert.equal(f0[2].topic, 'ASTRONOMY', 'fc_nested topic mismatch');
    assert.match(f0[2].front, /Nearest star/i, 'fc_nested card 1 mismatch');
    assert.equal(f0[3].front, 'F = ma', 'fc_single front mismatch');

    // Flip to Back of Card 1
    await page.clock.runFor(7200);
    await new Promise(r => setTimeout(r, 950));
    const f1 = await readFlashcards();
    await page.screenshot({ path: path.join(OUT_DIR, 'flashcard-step2-back1.png') });
    for (const r of f1) assert.equal(r.flipped, true, `${r.id} should flip to back`);
    assert.match(f1[0].back, /William Jefferson Clinton/i, 'fc_array back 1 mismatch');
    assert.equal(f1[1].back, 'Cat', 'fc_cards back 1 mismatch');
    assert.equal(f1[2].back, 'The Sun', 'fc_nested back 1 mismatch');
    assert.match(f1[3].back, /Newton/i, 'fc_single back mismatch');

    // Unflip and advance to Card 2
    await page.clock.runFor(7600);
    await new Promise(r => setTimeout(r, 950));
    const f2 = await readFlashcards();
    await page.screenshot({ path: path.join(OUT_DIR, 'flashcard-step3-front2.png') });
    for (const r of f2) assert.equal(r.flipped, false, `${r.id} should unflip for card 2`);
    assert.equal(f2[0].idx, '2 / 5', 'fc_array should advance to 2 / 5');
    assert.match(f2[0].front, /presidency number/i, 'fc_array should show Card 2 question');
    assert.equal(f2[1].idx, '2 / 3', 'fc_cards should advance to 2 / 3');
    assert.equal(f2[1].front, 'Perro', 'fc_cards should show Card 2 (Perro)');
    assert.equal(f2[2].idx, '2 / 2', 'fc_nested should advance to 2 / 2');
    assert.match(f2[2].front, /Titan|Saturn/i, 'fc_nested should show Card 2');

    // Flip to Back of Card 2
    await page.clock.runFor(7200);
    const f3 = await readFlashcards();
    assert.match(f3[0].back, /42nd President/i, 'fc_array back 2 mismatch');
    assert.equal(f3[1].back, 'Dog', 'fc_cards back 2 mismatch');
    assert.equal(f3[2].back, 'Titan', 'fc_nested back 2 mismatch');

    await page.close();
    console.log('  ✓ Flashcard deck passed all 4 payload shapes and cycled cleanly through multiple cards');
  }

  // =========================================================================
  // PART 4: ALL 88 cards across ALL 8 tile sizes (1920x1080 & 1280x720)
  // =========================================================================
  console.log(`\n[4/4] Testing ALL ${artifacts.length} cards across ALL ${ALL_SIZES.length} tile sizes...`);

  // First: pack ALL 8 sizes for Conway, Jeopardy, Flashcards into visual showcase grids at 1080p & 720p
  for (const vp of [
    { name: '1080p', width: 1920, height: 1080 },
    { name: '720p', width: 1280, height: 720 },
  ]) {
    const page = await context.newPage();
    await page.setViewportSize({ width: vp.width, height: vp.height });
    const pageErrors = [];
    page.on('pageerror', e => pageErrors.push(e.message));
    await page.goto(baseUrl + '/?capture=1', { waitUntil: 'domcontentloaded' });

    // Visual showcase of key cards across varied sizes
    if (vp.name === '1080p') {
      await setDirectScene([
        makeHtmlEl('s1', 'flashcard-study-deck', 3, 2, BILL_CLINTON_DECK),
        makeHtmlEl('s2', 'jeopardy-trivia-grid', 2, 2, sampleDataFor('jeopardy-trivia-grid')),
        makeHtmlEl('s3', 'live-cellular-automata', 1, 1, { rule: 'life', palette: 'cyan', simTitle: 'HIDDEN' }),
        makeHtmlEl('s4', 'flashcard-study-deck', 1, 1, BILL_CLINTON_DECK),
        makeHtmlEl('s5', 'live-cellular-automata', 2, 2, { rule: 'life', palette: 'emerald', simTitle: 'HIDDEN' }),
        makeHtmlEl('s6', 'auto-jeopardy-tile', 2, 1, { topic: 'Solar System', clues: MULTI_JEOPARDY_CLUES }),
        makeHtmlEl('s7', 'flashcard-study-deck', 2, 1, BILL_CLINTON_DECK),
        makeHtmlEl('s8', 'jeopardy-trivia-grid', 1, 1, sampleDataFor('jeopardy-trivia-grid')),
        makeHtmlEl('s9', 'auto-jeopardy-tile', 1, 1, { topic: 'Solar System', clues: MULTI_JEOPARDY_CLUES }),
        makeHtmlEl('s10', 'live-cellular-automata', 2, 1, { rule: 'life', palette: 'violet', simTitle: 'HIDDEN' }),
      ]);
      await page.waitForTimeout(600);
      await page.screenshot({ path: path.join(OUT_DIR, 'showcase-key-cards-all-sizes.png') });
    }

    // Batch-test EVERY artifact at EVERY size!
    // Always use the REAL 6x4 dashboard grid (gap 8) so each colSpan x rowSpan gets exact TV pixel dimensions!
    let totalChecks = 0;
    for (const sz of ALL_SIZES) {
      const perRow = Math.floor(6 / sz.colSpan);
      const perCol = Math.floor(4 / sz.rowSpan);
      const batchCap = Math.max(1, perRow * perCol);
      const expW = (vp.width - 8 * 5) / 6 * sz.colSpan + 8 * (sz.colSpan - 1);
      const expH = (vp.height - 8 * 3) / 4 * sz.rowSpan + 8 * (sz.rowSpan - 1);

      for (let offset = 0; offset < artifacts.length; offset += batchCap) {
        const slice = artifacts.slice(offset, offset + batchCap);
        const elements = slice.map((a, idx) =>
          makeHtmlEl(`b${idx}`, a.slug, sz.colSpan, sz.rowSpan)
        );
        await setDirectScene(elements, 6, 4);
        await page.waitForTimeout(260);
        const report = await inspectShells(page);

        for (let i = 0; i < slice.length; i++) {
          const slug = slice[i].slug;
          const r = report[i];
          totalChecks++;
          if (!r) {
            failures.push(`${vp.name} ${sz.name} ${slug}: missing DOM shell`);
            continue;
          }
          if (Math.abs(r.w - expW) > 30 || Math.abs(r.h - expH) > 30) {
            failures.push(`${vp.name} ${sz.name} ${slug}: wrong box ${r.w}x${r.h} (expected ~${Math.round(expW)}x${Math.round(expH)})`);
          }
          if (r.fallback) {
            failures.push(`${vp.name} ${sz.name} ${slug}: fell back to ${r.fallback}`);
          }
          if (!r.hasVisual) {
            failures.push(`${vp.name} ${sz.name} ${slug}: blank render (${r.w}x${r.h})`);
          }
          if (r.hOverflow > 4) {
            failures.push(`${vp.name} ${sz.name} ${slug}: horizontal overflow ${r.hOverflow}px (${r.w}x${r.h})`);
          }
          if (slug === 'live-cellular-automata' && r.textLen > 0) {
            failures.push(`${vp.name} ${sz.name} ${slug}: unexpected heading/text "${r.textSample}"`);
          }
        }
      }
    }

    if (pageErrors.length) {
      failures.push(`${vp.name} page errors: ${pageErrors.join(' | ')}`);
    }
    console.log(`  ✓ ${vp.name} (${vp.width}x${vp.height}): checked ${totalChecks} card×size combinations`);
    await page.close();
  }
} finally {
  await browser.close();
  serverProc.kill('SIGTERM');
  fs.rmSync(tmpDir, { recursive: true, force: true });
}

if (failures.length) {
  console.error(`\nFAILED (${failures.length} issues):`);
  for (const f of failures.slice(0, 40)) console.error(' -', f);
  process.exit(1);
}
console.log(`\nALL PLAYWRIGHT CARD-SIZE TESTS PASSED (${artifacts.length} cards × ${ALL_SIZES.length} sizes × 2 TV resolutions = ${artifacts.length * ALL_SIZES.length * 2} renders)!`);
