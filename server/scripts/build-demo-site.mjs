#!/usr/bin/env node
// Builds the 100% static Cloudflare Pages interactive demo site in /demo
// directly from server/public/ + server/seed-artifacts/ so every commit keeps the demo in sync!
// Cycles automatically every 9 seconds through 6 diverse Windows Live Tiles layouts
// (pauses automatically when Settings/Info/Ask modals or fullscreen expand are open).
// All settings, themes, color profiles, and Ask Hermes queries are strictly in-memory
// and NEVER persist across page reloads.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '../..');
const PUBLIC_DIR = path.join(ROOT, 'server/public');
const SEED_DIR = path.join(ROOT, 'server/seed-artifacts');
const DEMO_DIR = path.join(ROOT, 'demo');
const SCREENSHOT_DIR = path.join(ROOT, 'docs/screenshots');
const DEMO_SHOT_DIR = path.join(DEMO_DIR, 'screenshots');

// 1) Clean & copy real renderer assets into demo/
fs.rmSync(DEMO_DIR, { recursive: true, force: true });
fs.mkdirSync(path.join(DEMO_DIR, 'app'), { recursive: true });
fs.mkdirSync(DEMO_SHOT_DIR, { recursive: true });

for (const rel of ['favicon.svg', 'app/styles.css', 'app/renderer.js', 'app/controls.js', 'app/tile-motion.js', 'app/asciifin-ui.js', 'app/lut-filters.js', 'app/life.js', 'app/thinking.js', 'app/thinking-native.js']) {
  const src = path.join(PUBLIC_DIR, rel);
  if (fs.existsSync(src)) {
    fs.copyFileSync(src, path.join(DEMO_DIR, rel));
  }
}

const screenshotFiles = fs.existsSync(SCREENSHOT_DIR)
  ? fs.readdirSync(SCREENSHOT_DIR).filter((f) => /\.(png|jpe?g|webp)$/i.test(f)).sort()
  : [];
for (const file of screenshotFiles) {
  fs.copyFileSync(path.join(SCREENSHOT_DIR, file), path.join(DEMO_SHOT_DIR, file));
}

// 2) Load all curated built-in Live Tiles from server/seed-artifacts/
const artifactsMap = {};
const artifactList = [];
for (const file of fs.readdirSync(SEED_DIR).filter((f) => f.endsWith('.json')).sort()) {
  const raw = JSON.parse(fs.readFileSync(path.join(SEED_DIR, file), 'utf8'));
  for (const a of Array.isArray(raw) ? raw : [raw]) {
    if (!a?.slug) continue;
    artifactsMap[a.slug] = {
      slug: a.slug,
      name: a.name,
      description: a.description || '',
      kind: a.kind || 'html',
      tags: a.tags || [],
      dataKeys: a.dataKeys || [],
      defaultData: a.defaultData || {},
      source: 'builtin',
      code: { html: a.html || '', css: a.css || '', js: a.js || '' },
    };
    artifactList.push({
      slug: a.slug,
      name: a.name,
      description: a.description || '',
      kind: a.kind || 'html',
      tags: a.tags || [],
      dataKeys: a.dataKeys || [],
      source: 'builtin',
      enabled: true,
      manuallyDisabled: false,
      missingKeys: [],
    });
  }
}

function svgDataUri(svg) {
  return 'data:image/svg+xml;utf8,' + encodeURIComponent(svg);
}

const COSMIC_ART = svgDataUri(
  '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 800 500"><defs><radialGradient id="g1" cx="35%" cy="35%" r="70%"><stop offset="0%" stop-color="#f59e0b"/><stop offset="42%" stop-color="#7c2d12"/><stop offset="100%" stop-color="#090d1e"/></radialGradient><radialGradient id="g2" cx="72%" cy="62%" r="55%"><stop offset="0%" stop-color="#38bdf8" stop-opacity="0.72"/><stop offset="100%" stop-color="transparent"/></radialGradient></defs><rect width="800" height="500" fill="url(#g1)"/><rect width="800" height="500" fill="url(#g2)"/><g fill="#fff" opacity="0.85"><circle cx="110" cy="80" r="2"/><circle cx="240" cy="140" r="1.5"/><circle cx="460" cy="70" r="2.2"/><circle cx="620" cy="120" r="1.6"/><circle cx="710" cy="210" r="2"/><circle cx="180" cy="310" r="1.5"/><circle cx="520" cy="290" r="2.4"/><circle cx="660" cy="380" r="1.8"/></g><path d="M0 390 Q180 280 390 340 T800 260 L800 500 L0 500 Z" fill="#1e1b4b" opacity="0.72"/></svg>'
);

const HISTORY_ART = svgDataUri(
  '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 640 400"><defs><linearGradient id="bg" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="#1e293b"/><stop offset="100%" stop-color="#0f172a"/></linearGradient></defs><rect width="640" height="400" fill="url(#bg)"/><circle cx="490" cy="120" r="78" fill="#f59e0b" opacity="0.22"/><path d="M0 290 L120 220 L240 260 L380 180 L510 245 L640 190 L640 400 L0 400 Z" fill="#334155" opacity="0.6"/></svg>'
);

const MUSEUM_ART = svgDataUri(
  '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 800 520"><defs><linearGradient id="sky" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stop-color="#0c1d4a"/><stop offset="55%" stop-color="#1e3a8a"/><stop offset="100%" stop-color="#3b82f6"/></linearGradient></defs><rect width="800" height="520" fill="url(#sky)"/><circle cx="650" cy="115" r="56" fill="#fde047" opacity="0.92"/><circle cx="650" cy="115" r="88" fill="#facc15" opacity="0.22"/><path d="M40 190 Q210 90 380 190 T740 165" fill="none" stroke="#93c5fd" stroke-width="26" stroke-linecap="round" opacity="0.55"/><path d="M80 240 Q260 155 430 245 T760 215" fill="none" stroke="#fde68a" stroke-width="14" stroke-linecap="round" opacity="0.6"/><path d="M0 375 Q220 300 440 355 T800 325 L800 520 L0 520 Z" fill="#0f172a"/><path d="M120 520 L150 250 Q168 205 182 260 L205 520 Z" fill="#090d16"/></svg>'
);

const JP_FLAG = svgDataUri(
  '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 320 213"><rect width="320" height="213" fill="#ffffff"/><circle cx="160" cy="106.5" r="62" fill="#bc002d"/></svg>'
);

const NOW_ISO = new Date().toISOString();

const DEMO_SCENES = [
  // 1) Rich 10-Tile Asymmetric 6x4 Start-Screen Mosaic (3x2, 2x2, 2x1 & 1x1 mixed sizes = exact 24 cells!)
  {
    id: 'demo_mosaic_pixel',
    title: 'Windows Live Tiles 6×4 Start-Screen Mosaic (10 Mixed Tiles)',
    palette: 'metro',
    layout: 'dashboard',
    columns: 6,
    rows: 4,
    gap: 8,
    padding: 0,
    slots: [
      { slot: 'aqua', colSpan: 3, rowSpan: 2, slug: 'live-pixel-pet-world', data: { scene: 'aquarium' } },
      { slot: 'digiclock', colSpan: 2, rowSpan: 2, slug: 'live-digital-clock', data: { clockLabel: 'LOCAL TIME', timezone: 'America/Chicago' } },
      { slot: 'life', colSpan: 1, rowSpan: 1, slug: 'live-cellular-automata', data: { rule: 'life', palette: 'cyan' } },
      { slot: 'plasma', colSpan: 1, rowSpan: 1, slug: 'live-psychedelic-pixel', data: { mode: 'plasma' } },
      { slot: 'holiday', colSpan: 2, rowSpan: 2, slug: 'live-holiday-pixel', data: { holiday: 'auto' } },
      {
        slot: 'pxrocket',
        colSpan: 2,
        rowSpan: 1,
        slug: 'live-pixel-canvas',
        data: {
          bg: 'linear-gradient(135deg,#0f172a,#1e1b4b)',
          fps: 4,
          artTitle: 'PIXEL CANVAS',
          frames: [
            ['......RR......', '.....RRRR.....', '....RRCCRR....', '...RRRRRRRR...', '..RRRWWWWRRR..', '....OOYYOO....', '.....OYYO.....'],
            ['......RR......', '.....RRRR.....', '....RRCCRR....', '...RRRRRRRR...', '..RRRWWWWRRR..', '.....OYYO.....', '....OO..OO....'],
          ],
        },
      },
      { slot: 'wx', colSpan: 2, rowSpan: 1, slug: 'auto-weather-tile', data: { location: 'Minneapolis, MN', temperature: 31, unit: '°F', condition: 'snow', conditionText: 'Light Flurries', high: 34, low: 22, feelsLike: 24, windSpeed: 8, windUnit: 'mph', humidity: 65, updatedAt: NOW_ISO } },
      { slot: 'trivia', colSpan: 2, rowSpan: 1, slug: 'auto-trivia-tile', data: { questions: [{ category: 'SCIENCE', question: 'How many hearts does an octopus have?', answer: 'Three (two branchial, one systemic)' }] } },
      { slot: 'octo', colSpan: 1, rowSpan: 1, slug: 'live-pixel-pet-world', data: { scene: 'octopus' } },
      { slot: 'aurora', colSpan: 1, rowSpan: 1, slug: 'auto-aurora-forecast-tile', data: { kp: 5.2, storm: 'G1', verdict: 'Visible tonight!', history: [2, 3, 3.8, 4.4, 5.2] } },
    ],
  },
  // 2) Space, Science & Jeopardy (4x2)
  {
    id: 'demo_space_science',
    title: 'Space, Astronomy, Vector Diagrams & Jeopardy! (4×2)',
    palette: 'ocean',
    layout: 'dashboard',
    columns: 4,
    rows: 2,
    gap: 8,
    padding: 0,
    slots: [
      {
        slot: 'nasa',
        colSpan: 2,
        rowSpan: 1,
        slug: 'auto-nasa-tile',
        data: {
          mode: 'apod',
          date: 'DEMO',
          title: 'Cosmic Cliffs in the Carina Nebula',
          copyright: 'NASA / ESA / CSA / STScI',
          explanation: 'Captured in near-infrared light by James Webb, revealing hundreds of newborn stars along NGC 3324.',
          imageUrl: COSMIC_ART,
        },
      },
      {
        slot: 'jeop',
        colSpan: 1,
        rowSpan: 1,
        slug: 'auto-jeopardy-tile',
        data: {
          clues: [
            { category: 'ASTRONOMY', value: 800, year: 2023, clue: 'THIS LARGEST MOON OF SATURN HAS A THICK NITROGEN ATMOSPHERE & LIQUID METHANE LAKES', response: 'What is Titan?' },
            { category: 'MARINE BIOLOGY', value: 600, year: 2021, clue: 'OCTOPUS BLOOD IS BLUE BECAUSE IT TRANSPORTS OXYGEN WITH THIS COPPER-BASED PROTEIN', response: 'What is hemocyanin?' },
          ],
        },
      },
      {
        slot: 'svg',
        colSpan: 1,
        rowSpan: 1,
        slug: 'live-svg-canvas',
        data: {
          title: 'ORBITAL MECHANICS',
          subtitle: 'LIVE SVG',
          bg: 'linear-gradient(135deg,#0c4a6e,#1e1b4b)',
          svg: '<svg viewBox="0 0 260 150" xmlns="http://www.w3.org/2000/svg"><circle cx="130" cy="75" r="22" fill="#f59e0b"/><ellipse cx="130" cy="75" rx="74" ry="28" fill="none" stroke="#38bdf8" stroke-width="2.8" opacity="0.85"/><ellipse cx="130" cy="75" rx="108" ry="48" fill="none" stroke="#a855f7" stroke-width="2" stroke-dasharray="6 5" opacity="0.72"/><circle cx="202" cy="68" r="8" fill="#22d3ee"/><circle cx="38" cy="102" r="6" fill="#f472b6"/></svg>',
        },
      },
      { slot: 'aurora', colSpan: 1, rowSpan: 1, slug: 'auto-aurora-forecast-tile', data: { kp: 5.3, storm: 'G1 MINOR', verdict: 'High Northern Lights chance tonight!', history: [2, 3, 3.5, 4, 4.7, 5.3] } },
      { slot: 'sunmoon', colSpan: 1, rowSpan: 1, slug: 'auto-sun-moon-tile', data: { location: 'Minneapolis, MN', sunriseIso: '2026-12-31T13:51:00Z', sunsetIso: '2026-12-31T22:41:00Z', moon: { name: 'Waxing Gibbous', illumination: 78, phase: 0.36 } } },
      { slot: 'word', colSpan: 1, rowSpan: 1, slug: 'auto-word-tile', data: { word: 'hemocyanin', phonetic: '/ˌhiːməʊˈsaɪənɪn/', partOfSpeech: 'noun', definition: 'A copper-containing respiratory protein that turns cephalopod blood vivid blue.' } },
      { slot: 'mandala', colSpan: 1, rowSpan: 1, slug: 'live-psychedelic-pixel', data: { mode: 'kaleidoscope' } },
    ],
  },
  // 3) Homelab & Smart Home Live MCP Wall (3x2)
  {
    id: 'demo_homelab_mcp',
    title: 'Real-Time Homelab, Beszel, Smart Plugs & Firecrawl (3×2)',
    palette: 'obsidian',
    layout: 'dashboard',
    columns: 3,
    rows: 2,
    gap: 8,
    padding: 0,
    slots: [
      {
        slot: 'besz1',
        colSpan: 1,
        rowSpan: 1,
        slug: 'mcp-beszel-live',
        data: {
          oliverMcp: {
            beszel: {
              total: 3,
              up: 3,
              updatedAt: NOW_ISO,
              machines: [
                { name: 'node-alpha', up: true, cpu: 14.2, mem: 64.5, disk: 71.2, temp: 36, load1: 1.18, load5: 1.04, load15: 0.92, uptime: 1468800, threads: 16, gpu: 18 },
                { name: 'node-beta', up: true, cpu: 6.4, mem: 31.0, disk: 42.8, temp: 41, load1: 0.42, load5: 0.39, load15: 0.35, uptime: 288000, threads: 12, gpu: 0 },
                { name: 'media-node', up: true, cpu: 22.8, mem: 48.1, disk: 58.0, temp: 39, load1: 0.88, load5: 0.74, load15: 0.65, uptime: 604800, threads: 8, gpu: 0 },
              ],
            },
          },
        },
      },
      {
        slot: 'besz2',
        colSpan: 1,
        rowSpan: 1,
        slug: 'mcp-beszel-live',
        data: {
          host: 'node-alpha',
          oliverMcp: {
            beszel: {
              total: 3,
              up: 3,
              updatedAt: NOW_ISO,
              machines: [
                { name: 'node-alpha', up: true, cpu: 14.2, mem: 64.5, disk: 71.2, temp: 36, load1: 1.18, load5: 1.04, load15: 0.92, uptime: 1468800, threads: 16, gpu: 18 },
              ],
            },
          },
        },
      },
      {
        slot: 'plugs',
        colSpan: 1,
        rowSpan: 1,
        slug: 'mcp-smart-plugs-live',
        data: {
          oliverMcp: {
            smartPlugs: {
              onCount: 2,
              totalCount: 4,
              updatedAt: NOW_ISO,
              plugs: [
                { name: 'Office Desk Lamp', on: true },
                { name: 'Living Room Accent', on: true },
                { name: 'Studio Air Purifier', on: false },
                { name: 'Porch String Lights', on: false },
              ],
              lights: [
                { name: 'Living Room Ceiling', on: true },
                { name: 'Kitchen Counter', on: false },
              ],
            },
          },
        },
      },
      {
        slot: 'docker',
        colSpan: 1,
        rowSpan: 1,
        slug: 'mcp-docker-live',
        data: {
          oliverMcp: {
            docker: {
              running: 64,
              total: 64,
              hosts: 3,
              totalErrors: 6,
              updatedAt: NOW_ISO,
              hostCounts: [{ host: 'node-alpha', count: 42 }, { host: 'node-beta', count: 22 }],
              errors: [
                { container: 'reverse-proxy (node-alpha)', count: 4 },
                { container: 'vector-store (node-alpha)', count: 2 },
              ],
            },
          },
        },
      },
      {
        slot: 'firecrawl',
        colSpan: 1,
        rowSpan: 1,
        slug: 'auto-firecrawl-tile',
        data: {
          domain: 'news.ycombinator.com',
          title: 'Hacker News Digest',
          summary: 'Open-weight reasoning models, local homelab MCP servers, and lightweight WebView TV dashboards lead today’s front-page discussions.',
          points: ['Self-hosted MCP tools running on home servers', 'Zero-dependency HTML5 Canvas simulations for TVs', 'Local-first privacy controls for smart homes'],
          scrapedAt: NOW_ISO,
        },
      },
      {
        slot: 'router',
        colSpan: 1,
        rowSpan: 1,
        slug: 'mcp-router-live',
        data: {
          oliverMcp: {
            router: {
              connectedCount: 24,
              load: '0.84',
              ramPct: 48,
              uptime: '14 days, 6h',
              vpnStatus: 'VPN UP',
              updatedAt: NOW_ISO,
              devices: [
                { name: 'LivingRoomTV', ip: '10.0.0.42' },
                { name: 'SteamDeck', ip: '10.0.0.51' },
                { name: 'Workstation', ip: '10.0.0.18' },
              ],
            },
          },
        },
      },
    ],
  },
  // 4) Animated Pixel Pets & Games Board (3x2)
  {
    id: 'demo_pixel_pets',
    title: 'Animated Pixel Companions, Polls & Trivia (3×2)',
    palette: 'sunset',
    layout: 'dashboard',
    columns: 3,
    rows: 2,
    gap: 8,
    padding: 0,
    slots: [
      { slot: 'cat', colSpan: 1, rowSpan: 1, slug: 'live-pixel-pet-world', data: { scene: 'cat' } },
      { slot: 'dog', colSpan: 1, rowSpan: 1, slug: 'live-pixel-pet-world', data: { scene: 'dog' } },
      {
        slot: 'pxart',
        colSpan: 1,
        rowSpan: 1,
        slug: 'live-pixel-canvas',
        data: {
          bg: 'linear-gradient(135deg,#0f172a,#1e1b4b)',
          fps: 4,
          frames: [
            [
              '......RR......',
              '.....RRRR.....',
              '....RRWWRR....',
              '....RRCCRR....',
              '...RRRRRRRR...',
              '...RRWWWWWR...',
              '..RRRWWWWRRR..',
              '..RR.WWWW.RR..',
              '....OOYYOO....',
              '.....OYYO.....',
              '......YY......',
            ],
            [
              '......RR......',
              '.....RRRR.....',
              '....RRWWRR....',
              '....RRCCRR....',
              '...RRRRRRRR...',
              '...RRWWWWWR...',
              '..RRRWWWWRRR..',
              '..RR.WWWW.RR..',
              '.....OYYO.....',
              '....OO..OO....',
              '.....Y..Y.....',
            ],
          ],
        },
      },
      { slot: 'octo', colSpan: 1, rowSpan: 1, slug: 'live-pixel-pet-world', data: { scene: 'octopus' } },
      {
        slot: 'poll',
        colSpan: 1,
        rowSpan: 1,
        slug: 'live-poll-vote-board',
        data: {
          livePoll: {
            question: 'Movie night pick?',
            options: [
              { label: 'Arrival (2016)', votes: 46 },
              { label: 'Alien (1979)', votes: 34 },
              { label: 'Blade Runner 2049', votes: 20 },
            ],
          },
        },
      },
      {
        slot: 'trivia',
        colSpan: 1,
        rowSpan: 1,
        slug: 'auto-trivia-tile',
        data: {
          questions: [
            { category: 'SCIENCE', question: 'How many hearts does an octopus have?', answer: 'Three (two branchial, one systemic)' },
          ],
        },
      },
    ],
  },
  // 5) World, Weather, Markets, Sports & Automata (4x2)
  {
    id: 'demo_world_markets',
    title: 'Weather, Crypto, Sports, History & Automata (4×2)',
    palette: 'nordic',
    layout: 'dashboard',
    columns: 4,
    rows: 2,
    gap: 8,
    padding: 0,
    slots: [
      { slot: 'wx', colSpan: 1, rowSpan: 1, slug: 'auto-weather-tile', data: { location: 'Minneapolis, MN', temperature: 32, unit: '°F', condition: 'snow', conditionText: 'Light Flurries', high: 35, low: 21, feelsLike: 25, windSpeed: 8, windUnit: 'mph', humidity: 66, updatedAt: NOW_ISO } },
      { slot: 'btc', colSpan: 1, rowSpan: 1, slug: 'auto-crypto-tile', data: { name: 'Bitcoin', symbol: 'BTC', price: 94280, change24h: 2.84, marketCap: 1.86e12, sparkline: [91200, 91850, 91400, 92100, 92750, 92400, 93100, 93600, 93250, 94100, 94280] } },
      { slot: 'nfl', colSpan: 1, rowSpan: 1, slug: 'auto-sports-tile', data: { league: 'NFL', status: 'Q4 · 2:14', name: 'MIN @ GB', home: 'Packers', homeScore: '21', away: 'Vikings', awayScore: '24' } },
      { slot: 'drive', colSpan: 1, rowSpan: 1, slug: 'auto-transit-traffic-tile', data: { from: 'Downtown', to: 'Airport', minutes: 19, miles: 12.4, updatedAt: NOW_ISO } },
      { slot: 'hist', colSpan: 1, rowSpan: 1, slug: 'auto-history-today-tile', data: { dateLabel: 'TODAY', events: [{ year: 1970, text: "John Conway's Game of Life first appeared in Martin Gardner's Scientific American column.", imageUrl: HISTORY_ART }] } },
      { slot: 'ai', colSpan: 1, rowSpan: 1, slug: 'auto-llm-tile', data: { title: 'SPACE WIT', color: 'indigo', text: "Space exploration is humanity's boldest attempt to see if we're alone — so naturally we send robots first to check the neighborhood.", backTitle: 'HUMANITY', backText: 'Arrive later, claim credit, ask where the snacks are.' } },
      { slot: 'brain', colSpan: 1, rowSpan: 1, slug: 'live-cellular-automata', data: { rule: 'brians-brain', palette: 'magenta' } },
      { slot: 'r110', colSpan: 1, rowSpan: 1, slug: 'live-cellular-automata', data: { rule: 'rule110', palette: 'amber' } },
    ],
  },
  // 6) Seasonal Pixel Art & Generative Shaders (3x2)
  {
    id: 'demo_festive_shaders',
    title: 'Seasonal Pixel Holidays & Generative Shaders (3×2)',
    palette: 'cyber',
    layout: 'dashboard',
    columns: 3,
    rows: 2,
    gap: 8,
    padding: 0,
    slots: [
      { slot: 'ny', colSpan: 1, rowSpan: 1, slug: 'live-holiday-pixel', data: { holiday: 'new-years' } },
      { slot: 'hw', colSpan: 1, rowSpan: 1, slug: 'live-holiday-pixel', data: { holiday: 'halloween' } },
      { slot: 'xm', colSpan: 1, rowSpan: 1, slug: 'live-holiday-pixel', data: { holiday: 'christmas' } },
      { slot: 'tun', colSpan: 1, rowSpan: 1, slug: 'live-psychedelic-pixel', data: { mode: 'tunnel' } },
      { slot: 'lav', colSpan: 1, rowSpan: 1, slug: 'live-psychedelic-pixel', data: { mode: 'lava' } },
      { slot: 'hl', colSpan: 1, rowSpan: 1, slug: 'live-cellular-automata', data: { rule: 'highlife', palette: 'emerald' } },
    ],
  },
  // 7) All 16 Thinking Animations (4x4)
  {
    id: 'demo_thinking_animations',
    title: '16 Thinking Animations Gallery (4×4)',
    palette: 'cyber',
    layout: 'dashboard',
    columns: 4,
    rows: 4,
    gap: 8,
    padding: 0,
    slots: [
      { slot: 'life', colSpan: 1, rowSpan: 1, slug: 'live-cellular-automata', data: { rule: 'life', palette: 'cyan' } },
      { slot: 'plasma', colSpan: 1, rowSpan: 1, slug: 'live-psychedelic-pixel', data: { mode: 'plasma' } },
      { slot: 'night', colSpan: 1, rowSpan: 1, slug: 'thinking-night-drive', data: {} },
      { slot: 'crane', colSpan: 1, rowSpan: 1, slug: 'thinking-crane-valley', data: {} },
      { slot: 'moon', colSpan: 1, rowSpan: 1, slug: 'thinking-moon-jellies', data: {} },
      { slot: 'horizon', colSpan: 1, rowSpan: 1, slug: 'thinking-event-horizon', data: {} },
      { slot: 'prism', colSpan: 1, rowSpan: 1, slug: 'thinking-prism-knot', data: {} },
      { slot: 'synapse', colSpan: 1, rowSpan: 1, slug: 'thinking-synapse', data: {} },
      { slot: 'edge', colSpan: 1, rowSpan: 1, slug: 'thinking-edge-runner', data: {} },
      { slot: 'tide', colSpan: 1, rowSpan: 1, slug: 'thinking-chromatic-tide', data: {} },
      { slot: 'warp', colSpan: 1, rowSpan: 1, slug: 'thinking-warp-flight', data: {} },
      { slot: 'trace', colSpan: 1, rowSpan: 1, slug: 'thinking-flat-trace', data: {} },
      { slot: 'julia', colSpan: 1, rowSpan: 1, slug: 'thinking-pixel-julia', data: {} },
      { slot: 'switch', colSpan: 1, rowSpan: 1, slug: 'thinking-switchboard', data: {} },
      { slot: 'regatta', colSpan: 1, rowSpan: 1, slug: 'thinking-regatta', data: {} },
      { slot: 'paper', colSpan: 1, rowSpan: 1, slug: 'thinking-paper-tunnel', data: {} },
    ],
  },
  // 8) Glance Utilities & Charts (4x2)
  {
    id: 'demo_glance_charts',
    title: 'Glance Utilities & Live Charts (4×2)',
    palette: 'nordic',
    layout: 'dashboard',
    columns: 4,
    rows: 2,
    gap: 8,
    padding: 0,
    slots: [
      { slot: 'analog', colSpan: 1, rowSpan: 1, slug: 'glance-analog', data: {} },
      { slot: 'world', colSpan: 1, rowSpan: 1, slug: 'glance-world', data: { timezone: 'Europe/London', label: 'London' } },
      { slot: 'calendar', colSpan: 1, rowSpan: 1, slug: 'glance-calendar', data: {} },
      { slot: 'week', colSpan: 1, rowSpan: 1, slug: 'glance-week', data: {} },
      { slot: 'line', colSpan: 1, rowSpan: 1, slug: 'chart-line', data: { title: 'Homelab CPU · 6h', labels: ['00', '04', '08', '12', '16', '20'], values: [18, 22, 19, 34, 41, 28], unit: '%' } },
      { slot: 'bar', colSpan: 1, rowSpan: 1, slug: 'chart-bar', data: { title: 'Tiles by category', labels: ['Media', 'MCP', 'Data', 'Fun'], values: [18, 24, 12, 15] } },
      { slot: 'donut', colSpan: 1, rowSpan: 1, slug: 'chart-donut', data: { title: 'Board mix', labels: ['Live MCP', 'Media', 'Reference', 'Utility'], values: [38, 27, 20, 15] } },
      { slot: 'area', colSpan: 1, rowSpan: 1, slug: 'chart-area', data: { title: 'Requests / hour', labels: ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'], values: [12, 18, 14, 26, 31, 22, 17] } },
    ],
  },
  // 9) Travel, Reference & Study (4x2)
  {
    id: 'demo_travel_reference',
    title: 'Travel Itinerary, Recipe, Flashcards & Reference (4×2)',
    palette: 'sunset',
    layout: 'dashboard',
    columns: 4,
    rows: 2,
    gap: 8,
    padding: 0,
    slots: [
      { slot: 'answer', colSpan: 2, rowSpan: 2, slug: 'hermes-answer-tile', data: { title: 'Three Days in Tokyo', summary: 'A compact Tokyo plan balancing neighborhoods, food, transit and a day trip — with weather and a live map.', bullets: ['Day 1: Asakusa & Ueno', 'Day 2: Shibuya, Harajuku & Shinjuku', 'Day 3: Tsukiji, Ginza & Tokyo Bay', 'Use Suica/Pasmo for trains'], badge: 'ITINERARY', footer: 'Hermes', color: 'indigo' } },
      { slot: 'recipe', colSpan: 1, rowSpan: 1, slug: 'recipe-step-chef', data: { recipe: { name: 'Miso Ramen', stepNumber: 2, totalSteps: 5, instruction: 'Simmer the broth with ginger, garlic, and miso, then add noodles and toppings.', ingredients: ['Miso paste', 'Ramen noodles', 'Soft-boiled egg', 'Scallions', 'Corn'] } } },
      { slot: 'cards', colSpan: 1, rowSpan: 1, slug: 'flashcard-study-deck', data: { topic: 'Tokyo Phrases', cards: [{ front: 'こんにちは', back: 'Hello' }, { front: 'ありがとう', back: 'Thank you' }, { front: '駅はどこですか？', back: 'Where is the station?' }] } },
      { slot: 'wiki', colSpan: 1, rowSpan: 1, slug: 'auto-wiki-card', data: { topic: 'Tokyo', title: 'Tokyo', subtitle: 'Capital of Japan', summary: 'Tokyo is Japan’s capital and largest city, blending historic districts, dense rail transit, and world-class food.' } },
      { slot: 'word', colSpan: 1, rowSpan: 1, slug: 'auto-word-tile', data: { word: 'itinerary', phonetic: '/aɪˈtɪnəreri/', partOfSpeech: 'noun', definition: 'A planned route or journey; a detailed plan for a trip.' } },
    ],
  },
  // 10) Extended Zero-Key Live Data & Homelab Telemetry (6x4)
  {
    id: 'demo_extended_live_data',
    title: 'Zero-Key Live APIs: Art Museum, Flight Radar, AQI, GitHub, HN & MCP (6×4)',
    palette: 'obsidian',
    layout: 'dashboard',
    columns: 6,
    rows: 4,
    gap: 8,
    padding: 0,
    slots: [
      {
        slot: 'art',
        colSpan: 2,
        rowSpan: 2,
        slug: 'auto-art-museum-tile',
        data: {
          title: 'The Starry Night (Study)',
          artist: 'Vincent van Gogh (1853–1890)',
          year: '1889',
          medium: 'Oil on canvas',
          origin: 'Saint-Rémy-de-Provence',
          museum: 'Art Institute / Met Open Access',
          imageUrl: MUSEUM_ART,
        },
      },
      {
        slot: 'radar',
        colSpan: 2,
        rowSpan: 2,
        slug: 'auto-flight-radar-tile',
        data: {
          location: 'Chicago',
          radiusKm: 160,
          count: 8,
          status: 'LIVE',
          flights: [
            { callsign: 'UAL2857', country: 'United States', altFt: 9650, speedKt: 273, heading: 292, dx: -0.18, dy: -0.12 },
            { callsign: 'JBU1524', country: 'United States', altFt: 35000, speedKt: 530, heading: 85, dx: 0.34, dy: -0.24 },
            { callsign: 'THY6019', country: 'Turkey', altFt: 10700, speedKt: 355, heading: 140, dx: 0.22, dy: 0.38 },
            { callsign: 'DAL507', country: 'United States', altFt: 24400, speedKt: 448, heading: 220, dx: -0.52, dy: 0.28 },
            { callsign: 'FFT4789', country: 'United States', altFt: 12900, speedKt: 312, heading: 45, dx: 0.56, dy: 0.14 },
          ],
          updatedAt: NOW_ISO,
        },
      },
      {
        slot: 'aqi',
        colSpan: 2,
        rowSpan: 1,
        slug: 'auto-aqi-pollen-tile',
        data: {
          location: 'Chicago',
          aqi: 42,
          category: 'GOOD',
          tone: 'good',
          pm25: 4.1,
          pm10: 7.4,
          ozone: 48,
          uv: 2.4,
          hourly: [
            { hour: '10:00', aqi: 42, uv: 2.4 },
            { hour: '11:00', aqi: 40, uv: 3.1 },
            { hour: '12:00', aqi: 38, uv: 3.6 },
            { hour: '13:00', aqi: 36, uv: 3.2 },
          ],
          updatedAt: NOW_ISO,
        },
      },
      {
        slot: 'country',
        colSpan: 2,
        rowSpan: 1,
        slug: 'auto-country-tile',
        data: {
          name: 'Japan',
          officialName: 'Japan',
          code: 'JP',
          capital: 'Tokyo',
          population: '123.4M',
          areaKm2: '377,930',
          region: 'Eastern Asia · Asia',
          currencies: 'Japanese yen (¥)',
          languages: 'Japanese',
          timezone: 'UTC+09:00',
          flagUrl: JP_FLAG,
        },
      },
      {
        slot: 'github',
        colSpan: 2,
        rowSpan: 2,
        slug: 'auto-github-repo-tile',
        data: {
          repo: 'ollama/ollama',
          fullName: 'ollama/ollama',
          owner: 'ollama',
          name: 'ollama',
          description: 'Get up and running with Llama, Qwen, DeepSeek, Gemma and local open-weight models.',
          language: 'Go',
          stars: '192.2k',
          forks: '20.1k',
          issues: '5.4k',
          license: 'MIT',
          latestRelease: 'v0.40.26',
        },
      },
      {
        slot: 'hn',
        colSpan: 2,
        rowSpan: 2,
        slug: 'auto-hackernews-tile',
        data: {
          feed: 'top',
          label: 'HACKER NEWS · TOP',
          stories: [
            { title: 'Show HN: Self-Hosted Windows Live Tiles Wall Controlled Over MCP', points: 427, comments: 118, author: 'homelab_dev', domain: 'github.com' },
            { title: 'Ask HN: What tools are you using to run local AI agents at home?', points: 312, comments: 204, author: 'local_llm', domain: 'news.ycombinator.com' },
            { title: 'Zero-Dependency HTML5 Canvas Shaders for Low-Power TV WebViews', points: 268, comments: 64, author: 'graphics_eng', domain: 'blog.example.org' },
          ],
          updatedAt: NOW_ISO,
        },
      },
      {
        slot: 'dlogs',
        colSpan: 2,
        rowSpan: 1,
        slug: 'mcp-docker-logs-tile',
        data: {
          view: 'errors',
          mcpView: {
            view: 'errors',
            viewTitle: 'RECENT DOCKER ERRORS',
            badge: '3 RECENT',
            rows: [
              { left: 'reverse-proxy', right: 'upstream reset retry ok', tone: 'warn' },
              { left: 'vector-store', right: 'compaction finished 140ms', tone: 'ok' },
              { left: 'hermes-agent', right: 'tool reconnect recovered', tone: 'warn' },
            ],
            footer: 'Loki 1h Error Tail',
            updatedAt: NOW_ISO,
          },
        },
      },
      {
        slot: 'jackett',
        colSpan: 2,
        rowSpan: 1,
        slug: 'mcp-jackett-search-tile',
        data: {
          query: 'ubuntu',
          mcpView: {
            view: 'search',
            viewTitle: 'JACKETT: UBUNTU',
            badge: '497 HITS',
            rows: [
              { left: 'ubuntu-26.10-desktop-amd64.iso', right: '19792 S · 6.20 GiB', tone: 'ok' },
              { left: 'ubuntu-26.10-live-server-amd64.iso', right: '17566 S · 2.70 GiB', tone: 'ok' },
              { left: 'xubuntu-26.10-desktop-amd64.iso', right: '1180 S · 4.90 GiB', tone: 'ok' },
            ],
            footer: 'Top tracker: LinuxTracker',
            updatedAt: NOW_ISO,
          },
        },
      },
    ],
  },
  // 11) Decision Boards, Timelines, Checklists, ASCII Table & ASCII Clock (6x4)
  {
    id: 'demo_extended_structured',
    title: 'Comparisons, Timelines, Pros & Cons, Checklists & Terminal Tools (6×4)',
    palette: 'metro',
    layout: 'dashboard',
    columns: 6,
    rows: 4,
    gap: 8,
    padding: 0,
    slots: [
      {
        slot: 'vs',
        colSpan: 2,
        rowSpan: 2,
        slug: 'comparison-versus-tile',
        data: {
          title: 'LOCAL AI WORKSTATION',
          left: { name: 'Mac Studio M4', badge: 'UNIFIED' },
          right: { name: 'RTX 5090 Rig', badge: 'DISCRETE' },
          rows: [
            { label: 'Memory Pool', left: '128 GB Unified', right: '32 GB VRAM', winner: 'left' },
            { label: 'Prompt Speed', left: '420 tok/s', right: '1,450 tok/s', winner: 'right' },
            { label: 'Idle Power', left: '14 W', right: '85 W', winner: 'left' },
            { label: '70B Models', left: 'Native Q6_K', right: 'CPU Offload', winner: 'left' },
          ],
          verdict: 'Mac Studio for huge LLMs & quiet wattage; RTX 5090 for max tok/s.',
        },
      },
      {
        slot: 'timeline',
        colSpan: 2,
        rowSpan: 2,
        slug: 'timeline-milestones-tile',
        data: {
          title: 'APOLLO MOON PROGRAM',
          subtitle: '1961 – 1972',
          events: [
            { date: '1961', title: 'Kennedy Lunar Mandate', detail: 'Goal set to land before decade ends', status: 'done' },
            { date: '1968', title: 'Apollo 8 Lunar Orbit', detail: 'First crewed spacecraft around Moon', status: 'done' },
            { date: '1969', title: 'Apollo 11 Eagle Landing', detail: 'Sea of Tranquility first footsteps', status: 'active' },
            { date: '1972', title: 'Apollo 17 Final Mission', detail: 'Longest lunar stay & geology survey', status: 'done' },
          ],
        },
      },
      {
        slot: 'proscons',
        colSpan: 2,
        rowSpan: 2,
        slug: 'pros-cons-matrix-tile',
        data: {
          title: 'SELF-HOSTING HOMELAB',
          pros: [
            'Zero recurring cloud SaaS fees',
            'Full privacy & local LAN speed',
            'Custom MCP & AI automation hooks',
          ],
          cons: [
            'Upfront hardware & UPS cost',
            'You manage updates & backups',
            'Remote access needs tunnels/VPN',
          ],
          verdict: 'Huge payoff for local AI, media, and home automation control.',
        },
      },
      {
        slot: 'checklist',
        colSpan: 2,
        rowSpan: 2,
        slug: 'checklist-itinerary-tile',
        data: {
          title: 'TOKYO 4-DAY PLAN',
          subtitle: 'SHIBUYA → KYOTO',
          items: [
            { time: 'Day 1', label: 'Shibuya Crossing & Meiji Shrine', done: true },
            { time: 'Day 2', label: 'Tsukiji Market & teamLab Planets', done: true },
            { time: 'Day 3', label: 'Akihabara arcades & ramen alley', done: false },
            { time: 'Day 4', label: 'Shinkansen Nozomi to Kyoto', done: false },
          ],
        },
      },
      {
        slot: 'table',
        colSpan: 2,
        rowSpan: 1,
        slug: 'ascii-table-tile',
        data: {
          title: 'HOMELAB CLUSTER',
          headers: ['NODE', 'CPU', 'RAM', 'ROLE'],
          rows: [
            ['oliver', '14%', '48G', 'MCP + Media'],
            ['fire-tv-1', '9%', '2G', 'Living Display'],
            ['google-tv', '11%', '3G', 'Office Display'],
          ],
        },
      },
      {
        slot: 'aclock',
        colSpan: 2,
        rowSpan: 1,
        slug: 'live-ascii-clock-tile',
        data: { label: 'HERMES TERMINAL TIME', timezone: 'America/Chicago', showSeconds: true, hour24: false },
      },
      {
        slot: 'joke',
        colSpan: 2,
        rowSpan: 1,
        slug: 'auto-joke-tile',
        data: {
          category: 'Programming',
          type: 'twopart',
          setup: 'Why do programmers prefer dark mode?',
          delivery: 'Because light attracts bugs.',
        },
      },
      {
        slot: 'jidx',
        colSpan: 2,
        rowSpan: 1,
        slug: 'mcp-jackett-search-tile',
        data: {
          oliverMcp: {
            jackett: {
              configuredCount: 12,
              healthyCount: 12,
              updatedAt: NOW_ISO,
              indexers: [
                { name: 'LinuxTracker', ok: true },
                { name: 'Internet Archive', ok: true },
                { name: 'AudioBook Bay', ok: true },
              ],
            },
          },
        },
      },
    ],
  },
];

// 3) Build demo-data.js + demo-shim.js (pure in-memory, non-persisting!)
const demoBundle = {
  artifacts: artifactsMap,
  artifactList,
  scenes: DEMO_SCENES,
  apiKeys: [
    { envVar: 'GIPHY_API_KEY', label: 'Giphy API Key', hint: 'Demo mode — keys are not saved on the public demo.', tiles: ['auto-gif-tile'], configured: false, source: 'none', masked: '' },
    { envVar: 'PIXABAY_API_KEY', label: 'Pixabay API Key', hint: 'Demo mode — keys are not saved on the public demo.', tiles: ['auto-video-tile'], configured: false, source: 'none', masked: '' },
    { envVar: 'TMDB_API_KEY', label: 'TMDB API Key', hint: 'Demo mode — keys are not saved on the public demo.', tiles: ['auto-movie-tile'], configured: false, source: 'none', masked: '' },
    { envVar: 'YOUTUBE_API_KEY', label: 'YouTube Data API v3 Key', hint: 'Demo mode — keys are not saved on the public demo.', tiles: ['auto-youtube-tile'], configured: false, source: 'none', masked: '' },
    { envVar: 'GEMINI_API_KEY', label: 'Google Gemini Image API Key', hint: 'Demo mode — keys are not saved on the public demo.', tiles: ['auto-imagine-tile'], configured: false, source: 'none', masked: '' },
    { envVar: 'NASA_API_KEY', label: 'NASA Open API Key', hint: 'Demo mode — keys are not saved on the public demo.', tiles: ['auto-nasa-tile'], configured: false, source: 'none', masked: '' },
    { envVar: 'OPENCODE_GO_API_KEY', label: 'OpenCode Go / DeepSeek API Key', hint: 'Demo mode — keys are not saved on the public demo.', tiles: ['auto-llm-tile'], configured: false, source: 'none', masked: '' },
    { envVar: 'FIRECRAWL_MCP_TOKEN', label: 'Firecrawl MCP Token', hint: 'Demo mode — keys are not saved on the public demo.', tiles: ['auto-firecrawl-tile'], configured: false, source: 'none', masked: '' },
  ],
};

fs.writeFileSync(
  path.join(DEMO_DIR, 'app/demo-data.js'),
  `window.__HERMES_DEMO_DATA__ = ${JSON.stringify(demoBundle)};\n`,
  'utf8'
);

const demoShim = `// Static Cloudflare Pages Demo Shim (strictly in-memory — settings reset on reload!)
(function () {
  const bundle = window.__HERMES_DEMO_DATA__ || { artifacts: {}, artifactList: [], scenes: [], apiKeys: [] };

  // Make localStorage strictly ephemeral in demo mode so settings never persist across reloads
  const memStore = new Map();
  try {
    Object.defineProperty(window, 'localStorage', {
      configurable: true,
      value: {
        getItem: (k) => (memStore.has(String(k)) ? memStore.get(String(k)) : null),
        setItem: (k, v) => { memStore.set(String(k), String(v)); },
        removeItem: (k) => { memStore.delete(String(k)); },
        clear: () => { memStore.clear(); },
      },
    });
  } catch { /* fallback */ }

  let activeSceneIdx = 0;
  let revision = 1;
  let autoCycle = true;
  let theme = { palette: 'metro', mode: 'dark', colorFilter: 'none', customCss: '', tileRadius: 0, tileGap: 8, accentColor: null, liveFlip: true };
  let settings = { disabledArtifacts: [], directorPrompt: 'Demo Mode: Try changing Color Profiles, Theme Palettes, Custom CSS, or clicking any tile to expand fullscreen!', voiceProfile: 'demo', tileCountMin: 6, tileCountMax: 10 };
  const apiKeys = bundle.apiKeys.map((k) => ({ ...k }));
  const tiles = bundle.artifactList.map((t) => ({ ...t }));
  const sockets = new Set();

  function buildScene(idx) {
    const def = bundle.scenes[idx % bundle.scenes.length];
    return {
      id: def.id + '_' + revision,
      title: def.title,
      mode: 'scene',
      layout: def.layout,
      columns: def.columns,
      rows: def.rows,
      gap: def.gap,
      padding: def.padding,
      theme: theme.mode === 'light' ? 'light' : 'dark',
      elements: def.slots.map((s) => {
        const art = bundle.artifacts[s.slug];
        return {
          id: 'slot_' + s.slot,
          type: 'html',
          content: art ? art.code : { html: '', css: '', js: '' },
          props: { slot: s.slot, artifactSlug: s.slug, dataKeys: art?.dataKeys || [], instanceData: s.data || {} },
          layout: { colSpan: s.colSpan || 1, rowSpan: s.rowSpan || 1 },
          style: {},
          animation: 'tile-turnstile',
        };
      }),
    };
  }

  let currentScene = buildScene(0);

  function fullState() {
    return {
      revision,
      serverBootId: 'demo-static',
      serverTime: new Date().toISOString(),
      connectedClients: 1,
      theme: { ...theme },
      settings: { ...settings },
      ambient: { mode: 'aurora', showClock: true, showTitle: true, title: 'HERMES', subtitle: 'Interactive Live Tiles Demo' },
      scene: currentScene,
      notifications: [],
      expression: { visible: false },
      data: {},
      historyDepth: 0,
    };
  }

  function broadcast(msg) {
    const payload = JSON.stringify(msg);
    sockets.forEach((ws) => ws._deliver(payload));
  }

  function switchBoard(nextIdx) {
    activeSceneIdx = ((nextIdx % bundle.scenes.length) + bundle.scenes.length) % bundle.scenes.length;
    revision++;
    const def = bundle.scenes[activeSceneIdx];
    if (def.palette) {
      theme = { ...theme, palette: def.palette };
      broadcast({ type: 'theme:update', revision, theme: { ...theme } });
    }
    currentScene = buildScene(activeSceneIdx);
    broadcast({ type: 'scene:set', revision, scene: currentScene });
    const st = document.getElementById('status-text');
    if (st) st.textContent = 'Demo ' + (activeSceneIdx + 1) + '/' + bundle.scenes.length;
  }

  // Auto-cycle quickly through all diverse boards unless user is in a modal or expanded tile!
  setInterval(() => {
    if (!autoCycle) return;
    const anyModal = document.querySelector('.hd-modal:not(.hidden)');
    const expanded = document.querySelector('#scene-stage.has-expanded-tile');
    if (anyModal || expanded) return;
    switchBoard(activeSceneIdx + 1);
  }, 9000);

  class DemoWebSocket extends EventTarget {
    constructor() {
      super();
      this.readyState = 0;
      sockets.add(this);
      setTimeout(() => {
        this.readyState = 1;
        this.dispatchEvent(new Event('open'));
        this._deliver(JSON.stringify({ type: 'state:full', state: fullState() }));
      }, 30);
    }
    _deliver(data) {
      if (this.readyState !== 1) return;
      this.dispatchEvent(new MessageEvent('message', { data }));
    }
    send() {}
    close() {
      this.readyState = 3;
      sockets.delete(this);
    }
  }
  window.WebSocket = DemoWebSocket;

  const origFetch = window.fetch.bind(window);
  function jsonRes(obj, status = 200) {
    return Promise.resolve(new Response(JSON.stringify(obj), { status, headers: { 'Content-Type': 'application/json' } }));
  }

  window.fetch = async function (input, init = {}) {
    const url = typeof input === 'string' ? input : input.url;
    const method = (init.method || 'GET').toUpperCase();
    const u = new URL(url, window.location.origin);
    const p = u.pathname;

    if (p === '/auth/status') return jsonRes({ authenticated: true, user: 'demo' });
    if (p === '/auth/logout') return jsonRes({ ok: true });
    if (p === '/api/state') return jsonRes(fullState());
    if (p === '/api/settings' && method === 'GET') {
      return jsonRes({ settings, theme, apiKeys, tiles });
    }
    if (p === '/api/settings' && method === 'PUT') {
      const body = JSON.parse(init.body || '{}');
      if (body.thinkingTile) settings.thinkingTile = body.thinkingTile;
      if (body.thinkingOptions) settings.thinkingOptions = { ...settings.thinkingOptions, ...body.thinkingOptions };
      if (body.voiceProfile !== undefined) settings.voiceProfile = String(body.voiceProfile);
      if (body.directorPrompt !== undefined) settings.directorPrompt = String(body.directorPrompt);
      if (body.tileCountMin !== undefined || body.tileCountMax !== undefined) {
        let lo = Math.max(1, Math.min(24, Number(body.tileCountMin ?? settings.tileCountMin ?? 6)));
        let hi = Math.max(1, Math.min(24, Number(body.tileCountMax ?? settings.tileCountMax ?? 10)));
        if (lo > hi) {
          if (body.tileCountMin !== undefined && body.tileCountMax === undefined) hi = lo;
          else if (body.tileCountMax !== undefined && body.tileCountMin === undefined) lo = hi;
          else [lo, hi] = [hi, lo];
        }
        settings.tileCountMin = lo;
        settings.tileCountMax = hi;
      }
      if (body.theme && typeof body.theme === 'object') {
        theme = { ...theme, ...body.theme };
        revision++;
        broadcast({ type: 'theme:update', revision, theme: { ...theme } });
      }
      broadcast({ type: 'settings:update', revision, settings: { ...settings } });
      return jsonRes({ ok: true, settings, theme });
    }
    if (p.startsWith('/api/settings/tiles/') && p.endsWith('/toggle') && method === 'POST') {
      const slug = decodeURIComponent(p.slice('/api/settings/tiles/'.length, -'/toggle'.length));
      const body = JSON.parse(init.body || '{}');
      const t = tiles.find((x) => x.slug === slug);
      if (t) t.enabled = Boolean(body.enabled);
      return jsonRes({ ok: true, slug, enabled: t?.enabled });
    }
    if (p === '/api/settings/api-keys' && method === 'PUT') {
      const body = JSON.parse(init.body || '{}');
      const k = apiKeys.find((x) => x.envVar === body.envVar);
      if (k) {
        const v = String(body.value || '').trim();
        k.configured = Boolean(v);
        k.source = v ? 'settings' : 'none';
        k.masked = v ? '••••' + v.slice(-4) : '';
      }
      return jsonRes({ ok: true, apiKeys, tiles });
    }
    if (p.startsWith('/api/artifacts/') && p.endsWith('/code')) {
      const slug = decodeURIComponent(p.slice('/api/artifacts/'.length, -'/code'.length));
      const art = bundle.artifacts[slug];
      if (!art) return jsonRes({ error: 'Not found' }, 404);
      return jsonRes({ ok: true, artifact: art });
    }
    if (p === '/api/ask-hermes' && method === 'POST') {
      switchBoard(activeSceneIdx + 1);
      return jsonRes({
        ok: true,
        answer: 'Demo Mode: switched to "' + currentScene.title + '"! (Deploy your own Hermes Display server to connect live voice & MCP tools.)',
      });
    }
    return origFetch(input, init);
  };

  window.addEventListener('DOMContentLoaded', () => {
    const st = document.getElementById('status-text');
    if (st) st.textContent = 'Demo 1/' + bundle.scenes.length;

    const pill = document.getElementById('status-pill');
    const askBtn = document.getElementById('ask-btn');
    if (pill && !document.getElementById('demo-info-btn')) {
      const nextBtn = document.createElement('button');
      nextBtn.id = 'demo-next-btn';
      nextBtn.className = 'pill-btn';
      nextBtn.title = 'Next Demo Board';
      nextBtn.textContent = '⏭';
      nextBtn.addEventListener('click', () => switchBoard(activeSceneIdx + 1));

      const infoBtn = document.createElement('button');
      infoBtn.id = 'demo-info-btn';
      infoBtn.className = 'pill-btn';
      infoBtn.title = 'About Hermes Display & GitHub Repo';
      infoBtn.textContent = 'ⓘ';

      const galleryBtn = document.createElement('a');
      galleryBtn.id = 'demo-gallery-btn';
      galleryBtn.className = 'pill-btn';
      galleryBtn.href = '/gallery.html';
      galleryBtn.target = '_blank';
      galleryBtn.rel = 'noopener';
      galleryBtn.title = 'Tile Showcase & Screenshots';
      galleryBtn.textContent = '▦';
      galleryBtn.style.textDecoration = 'none';

      if (askBtn) {
        pill.insertBefore(nextBtn, askBtn);
        pill.insertBefore(infoBtn, askBtn);
        pill.insertBefore(galleryBtn, askBtn);
      } else {
        pill.append(nextBtn, infoBtn, galleryBtn);
      }

      const modal = document.createElement('div');
      modal.id = 'demo-info-modal';
      modal.className = 'hd-modal hidden';
      modal.setAttribute('role', 'dialog');
      modal.setAttribute('aria-modal', 'true');
      modal.innerHTML = \`
        <div class="hd-modal-card" style="max-width:720px;">
          <div class="hd-modal-hdr">
            <div>
              <h3>Hermes Display — Windows Live Tiles for AI Agents</h3>
              <p class="hd-muted">Interactive static demo · cycles through ${DEMO_SCENES.length} layouts every 9s (settings reset on reload)</p>
            </div>
            <button id="demo-info-close" class="hd-icon-btn" title="Close">✕</button>
          </div>
          <div style="display:flex;flex-direction:column;gap:12px;font-size:14.5px;line-height:1.5;color:#e2e8f0;overflow-y:auto;padding-right:4px;">
            <p><strong>Hermes Display</strong> turns any TV (Google TV, Android TV, Fire TV) or browser into a live, edge-to-edge <strong>Windows Live Tiles</strong> wall controlled in real time by AI assistants via <strong>Streamable HTTP MCP</strong>.</p>
            <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(220px,1fr));gap:10px;">
              <div style="background:rgba(255,255,255,0.06);padding:12px;border-left:3px solid #0078d4;">
                <strong>Live MCP Updates</strong><br><span class="hd-muted">Agents call <code>get_dashboard_briefing</code> and <code>set_panel</code> to compose hole-free tile walls dynamically as you talk — skipping automatically when 0 viewers are connected.</span>
              </div>
              <div style="background:rgba(255,255,255,0.06);padding:12px;border-left:3px solid #10b981;">
                <strong>Custom Bot-Made Tiles</strong><br><span class="hd-muted">Agents can code, visually inspect, and save new reusable parameterized HTML/SVG/Canvas tiles right in the persistent library.</span>
              </div>
              <div style="background:rgba(255,255,255,0.06);padding:12px;border-left:3px solid #a855f7;">
                <strong>Auto-Fetching &amp; API-Key Gated</strong><br><span class="hd-muted">Zero-effort tiles for digital clocks, cellular automata, pixel pets, seasonal holidays, psychedelic pixels, NASA, weather, maps, Firecrawl, Jeopardy!, &amp; homelab MCPs.</span>
              </div>
              <div style="background:rgba(255,255,255,0.06);padding:12px;border-left:3px solid #f59e0b;">
                <strong>TV Remote, Color Profiles &amp; CSS</strong><br><span class="hd-muted">Press <strong>OK</strong> on any tile to expand fullscreen, press <strong>Down</strong> onto this pill for Settings, 13 Color Profiles, 11 Palettes &amp; live Custom CSS overrides.</span>
              </div>
            </div>
            <div style="display:flex;flex-wrap:wrap;gap:10px;margin-top:4px;">
              <a class="hd-btn hd-btn-primary" style="text-decoration:none;" href="https://github.com/P-Hoep/hermes-dash" target="_blank" rel="noopener">GitHub Repository ↗</a>
              <a class="hd-btn" style="text-decoration:none;" href="/gallery.html" target="_blank" rel="noopener">Tile Gallery &amp; Screenshots ↗</a>
              <a class="hd-btn" style="text-decoration:none;" href="/agents.html" target="_blank" rel="noopener">Agent Setup Guide (/agents.html) ↗</a>
              <a class="hd-btn" style="text-decoration:none;" href="/llms.txt" target="_blank" rel="noopener">Raw llms.txt ↗</a>
              <a class="hd-btn" style="text-decoration:none;" href="https://github.com/P-Hoep/hermes-dash/raw/main/android/dist/hermes-display.apk" target="_blank" rel="noopener">Android TV APK ⬇</a>
            </div>
          </div>
        </div>
      \`;
      document.body.appendChild(modal);

      const close = () => modal.classList.add('hidden');
      infoBtn.addEventListener('click', () => modal.classList.toggle('hidden'));
      modal.querySelector('#demo-info-close')?.addEventListener('click', close);
      modal.addEventListener('click', (e) => { if (e.target === modal) close(); });
      document.addEventListener('keydown', (e) => {
        if ((e.key === 'Escape' || e.key === 'GoBack' || e.key === 'BrowserBack') && !modal.classList.contains('hidden')) {
          e.preventDefault();
          close();
        }
      });
    }
  });
})();
`;
fs.writeFileSync(path.join(DEMO_DIR, 'app/demo-shim.js'), demoShim, 'utf8');

// 4) Copy clean agent-readable setup spec to demo/llms.txt and render demo/agents.html
const guidePath = path.join(ROOT, 'BOT_INSTALL_GUIDE.md');
const guideMd = fs.existsSync(guidePath) ? fs.readFileSync(guidePath, 'utf8') : '# Hermes Display\nSee https://github.com/P-Hoep/hermes-dash\n';
fs.writeFileSync(path.join(DEMO_DIR, 'llms.txt'), guideMd, 'utf8');

function escHtml(s) {
  return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}

const agentsHtml = `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>Hermes Display — Agent Installation &amp; Integration Spec</title>
  <link rel="icon" type="image/svg+xml" href="/favicon.svg">
  <style>
    :root { color-scheme: dark; }
    body { margin: 0; font-family: "Segoe UI", -apple-system, BlinkMacSystemFont, Roboto, sans-serif; background: #080b14; color: #f8fafc; line-height: 1.55; }
    .wrap { max-width: 920px; margin: 0 auto; padding: 32px 20px 64px; }
    .bar { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 12px; padding-bottom: 18px; border-bottom: 1px solid rgba(255,255,255,0.14); margin-bottom: 24px; }
    .links { display: flex; flex-wrap: wrap; gap: 10px; }
    a.btn { background: #0078d4; color: #fff; text-decoration: none; padding: 8px 14px; font-weight: 700; font-size: 13.5px; }
    a.btn.alt { background: rgba(255,255,255,0.12); }
    pre { background: #0f172a; border: 1px solid rgba(255,255,255,0.12); padding: 18px; overflow-x: auto; font-size: 13.5px; line-height: 1.5; white-space: pre-wrap; word-break: break-word; color: #e2e8f0; }
    h1 { margin: 0; font-size: 24px; }
    p.note { color: rgba(248,250,252,0.72); font-size: 14px; margin: 6px 0 0; }
  </style>
</head>
<body>
  <main class="wrap">
    <header class="bar">
      <div>
        <h1>Hermes Display — Agent-Readable Setup Guide</h1>
        <p class="note">Point any AI assistant at <code>/llms.txt</code> or this page to install, integrate MCP + Display Director, and deploy the TV APK.</p>
      </div>
      <nav class="links">
        <a class="btn" href="/">← Interactive Demo</a>
        <a class="btn alt" href="/gallery.html">Tile Gallery &amp; Screenshots</a>
        <a class="btn alt" href="/llms.txt">Raw /llms.txt</a>
        <a class="btn alt" href="https://github.com/P-Hoep/hermes-dash" target="_blank" rel="noopener">GitHub Repo ↗</a>
        <a class="btn alt" href="https://github.com/P-Hoep/hermes-dash/raw/main/android/dist/hermes-display.apk" target="_blank" rel="noopener">Android TV APK ⬇</a>
      </nav>
    </header>
    <article aria-label="Machine-readable installation instructions">
      <pre>${escHtml(guideMd)}</pre>
    </article>
  </main>
</body>
</html>
`;
fs.writeFileSync(path.join(DEMO_DIR, 'agents.html'), agentsHtml, 'utf8');

// 4b) Build searchable tile showcase & screenshot gallery page
const SHOT_CAPTIONS = {
  'multi-photo-showcase.jpg': ['Auto Multi-Photo Storyboard & 2×2 Captioned Collage', 'Queries the photo API with multiple distinct search terms and pairs each photo with its own title & caption in carousel or grid mode.'],
  'extended-live-data.jpg': ['Zero-Key Live APIs & Homelab MCP (6×4)', 'Live captures of Art Museum, OpenSky Flight Radar, Open-Meteo AQI, Country Snapshot, GitHub Repo, Hacker News, Docker Logs MCP, and Jackett Search MCP.'],
  'extended-structured-tools.jpg': ['Comparisons, Timelines, Pros/Cons, Checklists & Terminal Tools', 'Side-by-side comparison, milestone timeline, pros & cons matrix, checklist itinerary, monospace ASCII table, live ASCII clock, JokeAPI, and Jackett indexers.'],
  'extended-crt-amber.jpg': ['New Library Tiles in AsciiFin Amber CRT Mode', 'Client-side AsciiFin Amber CRT theme automatically styling all new decision, timeline, checklist, table, ASCII clock, joke, and Jackett tiles.'],
  'thinking-animations-16.jpg': ['16 Thinking Animations', 'Conway, psychedelic pixels, paper tunnel, warp flight, pixel Julia, switchboard, and every other animated thinking scene.'],
  'glance-charts.jpg': ['Glance Utilities & Charts', 'Analog/world clocks, calendar, week progress, plus line, bar, donut, and area charts.'],
  'travel-reference.jpg': ['Itinerary, Recipe, Flashcards & Reference', 'Hermes answer, recipe steps, study deck, Wikipedia card, and dictionary word tiles.'],
  'homelab-mcp.jpg': ['Live Homelab MCP Board', 'Beszel CPU/RAM, Home Assistant smart plugs, Docker fleet, router status, and Firecrawl summary.'],
  'pixel-pets.jpg': ['Animated Pixel Pets & Games', 'Pixel aquarium, cat, dog, octopus, custom pixel canvas, poll, and trivia tiles.'],
  'world-markets.jpg': ['World, Weather, Markets & Sports', 'Weather, crypto, NFL scoreboard, drive time, history, LLM response, and cellular automata.'],
  'space-science.jpg': ['Space, Science & Jeopardy!', 'NASA APOD, Jeopardy clue tile, live SVG orbit diagram, aurora, sun/moon, word of the day, and pixel shaders.'],
  'festive-shaders.jpg': ['Seasonal Pixel Holidays & Shaders', 'New Year, Halloween, Christmas pixel art, tunnel/lava shaders, and HighLife.'],
  'pokemon-6x4-mosaic.png': ['Pokémon 6×4 Live Tiles Mosaic', 'Live TV capture composed by Hermes Agent.'],
  'octopus-joke-6x4.png': ['Octopus, YouTube, Jeopardy! & Jokes', 'Live TV capture composed by Hermes Agent.'],
  'new-years-6x4.png': ['New Year\'s Eve Cocktail, Recipe & Timers', 'Live TV capture composed by Hermes Agent.'],
  'scifi-movies-3x2.png': ['Sci-Fi Movie Night', 'auto-movie-tile poster showcase.'],
  'conway-life-svg.png': ['Conway\'s Game of Life + SVG Diagram', 'Cellular automata and on-the-fly SVG.'],
  'pixel-canvas-showcase.png': ['Custom Pixel Art Canvas', 'live-pixel-canvas showcase.'],
};
const EFFECT_LABELS = {
  'effect-confetti.jpg': 'Confetti',
  'effect-fireworks.jpg': 'Fireworks',
  'effect-sparkles.jpg': 'Sparkles',
  'effect-snow.jpg': 'Snow',
  'effect-rain.jpg': 'Rain',
  'effect-hearts.jpg': 'Hearts',
  'effect-pulse.jpg': 'Pulse',
  'effect-flash.jpg': 'Flash',
  'effect-spotlight.jpg': 'Spotlight',
  'effect-matrix_burst.jpg': 'Matrix Burst',
};
const THEME_LABELS = {
  'theme-grayscale.jpg': 'Black & White',
  'theme-invert.jpg': 'Inverted',
  'theme-grayscale-invert.jpg': 'B&W + Inverted',
  'theme-sepia.jpg': 'Warm Sepia',
  'theme-warm-amber.jpg': 'Cozy Amber',
  'theme-night-red.jpg': 'Night Vision Red',
  'theme-nordic-cool.jpg': 'Nordic Cool',
  'theme-cyber-vivid.jpg': 'Cyber Vivid',
  'theme-muted-matte.jpg': 'Soft Matte',
  'theme-high-contrast.jpg': 'High Contrast',
  'theme-phosphor-green.jpg': 'Phosphor Green',
};
const ASCII_LABELS = {
  'asciifin-phosphor.jpg': ['Phosphor Green', 'Default AsciiFin CRT console (#00FF66 green, #00E5FF cyan, #FFB000 amber)'],
  'asciifin-matrix.jpg': ['Matrix Green', 'Classic deep-green phosphor terminal (#00FF41 / #7DFF9B)'],
  'asciifin-amber.jpg': ['Amber CRT', 'Vintage warm amber terminal (#FFB000 / #FFD670)'],
  'asciifin-cyan.jpg': ['Cyber Cyan', 'Electric cyan & magenta terminal (#00F0FF / #FF4FD8)'],
  'asciifin-mono.jpg': ['Monochrome CRT', 'Crisp white-on-black terminal (#F2F2F2 / #C0C0C0)'],
  'asciifin-settings.jpg': ['This Device Settings', 'Client-side toggle, 5 color profiles & CRT scanline switch'],
};
const LUT_LABELS = {
  'lut-teal-orange.jpg': ['Teal & Orange', 'Blockbuster cinema split-tone'],
  'lut-kodak-portra.jpg': ['Kodak Portra', 'Warm editorial 35mm film'],
  'lut-fuji-velvia.jpg': ['Fuji Velvia', 'Vivid slide film punch'],
  'lut-cinestill-800t.jpg': ['CineStill 800T', 'Tungsten night cinema stock'],
  'lut-blade-runner.jpg': ['Neon Noir', 'Cyberpunk cyan & rose cinema'],
  'lut-noir-silver.jpg': ['Silver Noir', '1940s silver-gelatin B&W'],
  'lut-bleach-bypass.jpg': ['Bleach Bypass', 'Gritty metallic silver retention'],
  'lut-kodachrome-64.jpg': ['Kodachrome 64', '1970s warm archival slide'],
  'lut-gameboy-dmg.jpg': ['Game Boy DMG', '4-shade olive Dot Matrix LCD'],
  'lut-vaporwave.jpg': ['Synthwave 84', 'Retro violet / pink / cyan duotone'],
  'lut-infrared-aero.jpg': ['Aerochrome IR', 'False-color infrared channel swap'],
  'lut-e-ink-paper.jpg': ['Warm E-Ink', 'Low-glare warm newsprint curve'],
};
const escAttr = (s) => String(s ?? '').replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const boardFiles = screenshotFiles.filter((f) => !f.startsWith('effect-') && !f.startsWith('theme-') && !f.startsWith('asciifin-') && !f.startsWith('lut-'));
const asciiFiles = screenshotFiles.filter((f) => f.startsWith('asciifin-'));
const lutFiles = screenshotFiles.filter((f) => f.startsWith('lut-'));
const effectFiles = screenshotFiles.filter((f) => f.startsWith('effect-'));
const themeFiles = screenshotFiles.filter((f) => f.startsWith('theme-'));
const shotCard = (file, title, description = '', small = false) =>
  `<figure class="shot"><a href="/screenshots/${encodeURIComponent(file)}" target="_blank" rel="noopener"><img loading="lazy" src="/screenshots/${encodeURIComponent(file)}" alt="${escAttr(title)}"></a><figcaption><strong>${escHtml(title)}</strong>${description ? `<span>${escHtml(description)}</span>` : ''}</figcaption></figure>`;
const shotCards = boardFiles.map((file) => {
  const meta = SHOT_CAPTIONS[file] || [file.replace(/\.[^.]+$/, '').replace(/[-_]+/g, ' '), ''];
  return shotCard(file, meta[0], meta[1]);
}).join('\n');
const asciiCards = asciiFiles.map((file) => {
  const meta = ASCII_LABELS[file] || [file.replace(/^asciifin-|\.jpg$/g, '').replace(/[-_]+/g, ' '), 'Client-side AsciiFin CRT terminal profile'];
  return shotCard(file, meta[0], meta[1]);
}).join('\n');
const effectCards = effectFiles.map((file) =>
  shotCard(file, EFFECT_LABELS[file] || file.replace(/^effect-|\.jpg$/g, '').replace(/[-_]+/g, ' '), 'Transient trigger_effect overlay')
).join('\n');
const themeCards = themeFiles.map((file) =>
  shotCard(file, THEME_LABELS[file] || file.replace(/^theme-|\.jpg$/g, '').replace(/[-_]+/g, ' '), 'Global / per-device color profile')
).join('\n');
const lutCards = lutFiles.map((file) => {
  const meta = LUT_LABELS[file] || [file.replace(/^lut-|\.jpg$/g, '').replace(/[-_]+/g, ' '), 'Per-device SVG LUT color grade'];
  return shotCard(file, meta[0], meta[1]);
}).join('\n');

const catalogTiles = [...artifactList].sort((a, b) => String(a.name || '').localeCompare(String(b.name || '')));
const catalogCards = catalogTiles.map((t) => {
  const search = `${t.slug} ${t.name} ${t.description || ''} ${(t.tags || []).join(' ')}`.toLowerCase();
  return `<article class="tile-card" data-search="${escAttr(search)}">
    <div class="tile-top"><span class="tile-slug">${escHtml(t.slug)}</span><span class="tile-kind">${escHtml(t.kind || 'html')}</span></div>
    <h3>${escHtml(t.name || t.slug)}</h3>
    <p>${escHtml(t.description || '')}</p>
    <div class="tile-tags">${(t.tags || []).slice(0, 8).map((tag) => `<span>${escHtml(tag)}</span>`).join('')}</div>
  </article>`;
}).join('\n');

const galleryHtml = `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>Hermes Display — Tile Showcase &amp; Screenshots</title>
  <link rel="icon" type="image/svg+xml" href="/favicon.svg">
  <style>
    :root { color-scheme: dark; }
    * { box-sizing: border-box; }
    body { margin: 0; font-family: "Segoe UI", -apple-system, BlinkMacSystemFont, Roboto, sans-serif; background: #080b14; color: #f8fafc; line-height: 1.5; }
    a { color: #7dd3fc; }
    .wrap { max-width: 1280px; margin: 0 auto; padding: 28px 20px 72px; }
    .bar { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 12px; padding-bottom: 18px; border-bottom: 1px solid rgba(255,255,255,0.14); }
    .links { display: flex; flex-wrap: wrap; gap: 10px; }
    a.btn { background: #0078d4; color: #fff; text-decoration: none; padding: 8px 14px; font-weight: 700; font-size: 13.5px; }
    a.btn.alt { background: rgba(255,255,255,0.12); }
    h1 { margin: 24px 0 6px; font-size: clamp(26px, 4vw, 40px); letter-spacing: -0.03em; }
    h2 { margin: 40px 0 8px; font-size: 24px; }
    .lead { color: #94a3b8; max-width: 860px; margin: 0 0 24px; font-size: 15.5px; }
    .shots { display: grid; grid-template-columns: repeat(auto-fit, minmax(320px, 1fr)); gap: 16px; }
    .shots.small { grid-template-columns: repeat(auto-fill, minmax(170px, 1fr)); gap: 10px; }
    .shots.small .shot figcaption { padding: 8px 10px; }
    .shots.small .shot figcaption strong { font-size: 13px; }
    .shots.small .shot figcaption span { font-size: 11px; }
    .shot { margin: 0; background: #0f172a; border: 1px solid rgba(255,255,255,0.1); overflow: hidden; }
    .shot img { display: block; width: 100%; aspect-ratio: 16/9; object-fit: cover; background: #020617; }
    .shot figcaption { padding: 12px 14px 14px; display: flex; flex-direction: column; gap: 4px; }
    .shot figcaption strong { font-size: 15px; }
    .shot figcaption span { color: #94a3b8; font-size: 13px; }
    .toolbar { display: flex; flex-wrap: wrap; align-items: center; gap: 12px; margin: 14px 0 18px; }
    #tile-search { flex: 1; min-width: 240px; background: #0f172a; color: #f8fafc; border: 1px solid rgba(255,255,255,0.16); padding: 10px 12px; font-size: 14px; outline: none; }
    #tile-search:focus { border-color: #38bdf8; }
    #tile-count { color: #94a3b8; font-size: 13.5px; }
    .catalog { display: grid; grid-template-columns: repeat(auto-fill, minmax(250px, 1fr)); gap: 12px; }
    .tile-card { background: #0f172a; border: 1px solid rgba(255,255,255,0.1); padding: 14px; display: flex; flex-direction: column; gap: 6px; min-height: 170px; }
    .tile-card.hidden { display: none; }
    .tile-top { display: flex; justify-content: space-between; gap: 8px; color: #64748b; font-size: 11px; text-transform: uppercase; letter-spacing: 0.06em; }
    .tile-slug { color: #38bdf8; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
    .tile-card h3 { margin: 0; font-size: 15px; line-height: 1.3; }
    .tile-card p { margin: 0; color: #94a3b8; font-size: 12.5px; display: -webkit-box; -webkit-line-clamp: 4; -webkit-box-orient: vertical; overflow: hidden; }
    .tile-tags { display: flex; flex-wrap: wrap; gap: 5px; margin-top: auto; padding-top: 6px; }
    .tile-tags span { background: rgba(56,189,248,0.12); color: #7dd3fc; padding: 2px 7px; font-size: 10.5px; border: 1px solid rgba(56,189,248,0.2); }
    footer { margin-top: 40px; color: #64748b; font-size: 13px; border-top: 1px solid rgba(255,255,255,0.1); padding-top: 18px; }
  </style>
</head>
<body>
  <main class="wrap">
    <header class="bar">
      <div>
        <div style="font-weight:800;font-size:17px;">HERMES DISPLAY</div>
        <div style="color:#94a3b8;font-size:13px;">Windows Live Tiles for AI Agents · ${artifactList.length} tiles · ${DEMO_SCENES.length} auto-cycling demo boards</div>
      </div>
      <nav class="links">
        <a class="btn" href="/">← Interactive Demo</a>
        <a class="btn alt" href="/agents.html">Agent Setup</a>
        <a class="btn alt" href="https://github.com/P-Hoep/hermes-dash" target="_blank" rel="noopener">GitHub ↗</a>
        <a class="btn alt" href="https://github.com/P-Hoep/hermes-dash/raw/main/android/dist/hermes-display.apk" target="_blank" rel="noopener">Android TV APK ⬇</a>
      </nav>
    </header>
    <h1>Tile Showcase &amp; Screenshots</h1>
    <p class="lead">A visual tour of the edge-to-edge Windows Live Tiles wall: live homelab MCP monitors, 16 thinking animations, weather &amp; markets, pixel companions, charts, study tiles, reference cards, agent-authored tiles, ${effectFiles.length} triggerable effect overlay layers, and ${themeFiles.length} theme color-filter layers.</p>
    <h2>Live Boards</h2>
    <section class="shots">
${shotCards}
    </section>
    <h2>AsciiFin CRT Terminal UI (Client-Side Profiles)</h2>
    <p class="lead">Per-device CRT terminal mode toggled via <strong>Settings → This Device</strong>, the <code>&gt;_</code> status-pill button, or hotkey <code>T</code> (press <code>C</code> to cycle profiles). Applies pitch-black phosphor panels, sharp terminal borders, monospace typography, toggleable scanlines, and live iframe tile overrides without affecting other devices.</p>
    <section class="shots">
${asciiCards}
    </section>
    <h2>Visual Effect Overlay Layers</h2>
    <p class="lead">Transient full-screen effect overlays triggered by <code>trigger_effect</code> over any themed board — particle layers (confetti, fireworks, sparkles, snow, rain, hearts, matrix burst, spotlight) and screen overlays (pulse, flash).</p>
    <section class="shots small">
${effectCards}
    </section>
    <h2>Theme Color Overlay Layers</h2>
    <p class="lead">Whole-wall color profile layers applied globally by Hermes or per device, always overriding the global palette: monochrome, inversion, sepia/amber, night vision, cool nordic, vivid cyber, matte and phosphor green.</p>
    <section class="shots small">
${themeCards}
    </section>
    <h2>Cinematic &amp; Retro LUT Filters (Per-Device Only)</h2>
    <p class="lead">Hardware-accelerated SVG color-matrix &amp; tone-curve LUT filters stored per device in <code>localStorage</code> via <strong>Settings (S) → This Device</strong> or hotkey <code>L</code>, with an adjustable <code>0–100%</code> intensity slider that stacks cleanly with Color Profiles and AsciiFin CRT.</p>
    <section class="shots small">
${lutCards}
    </section>
    <h2>Tile Catalog</h2>
    <div class="toolbar">
      <input id="tile-search" type="search" placeholder="Search ${artifactList.length} tiles by name, slug, tag, or description…" />
      <span id="tile-count">${artifactList.length} tiles</span>
    </div>
    <section class="catalog" id="tile-catalog">
${catalogCards}
    </section>
    <footer>Hermes Display · self-hosted MCP visual wall for TVs and browsers · <a href="https://github.com/P-Hoep/hermes-dash" target="_blank" rel="noopener">github.com/P-Hoep/hermes-dash</a></footer>
  </main>
  <script>
    const input = document.getElementById('tile-search');
    const count = document.getElementById('tile-count');
    const cards = Array.from(document.querySelectorAll('.tile-card'));
    input.addEventListener('input', () => {
      const q = input.value.trim().toLowerCase();
      let shown = 0;
      for (const card of cards) {
        const hit = !q || (card.dataset.search || '').includes(q);
        card.classList.toggle('hidden', !hit);
        if (hit) shown++;
      }
      count.textContent = shown + ' of ' + cards.length + ' tiles';
    });
  </script>
</body>
</html>
`;
fs.writeFileSync(path.join(DEMO_DIR, 'gallery.html'), galleryHtml, 'utf8');

// 5) Patch demo/index.html to load demo-data.js + demo-shim.js BEFORE renderer.js
let idxHtml = fs.readFileSync(path.join(PUBLIC_DIR, 'index.html'), 'utf8');
idxHtml = idxHtml
  .replace('<title>Hermes Display</title>', '<title>Hermes Display — Interactive Live Tiles Demo</title>')
  .replace(
    /<script type="module" src="\/app\/renderer\.js[^"]*"><\/script>/,
    '<script src="/app/demo-data.js"></script>\n  <script src="/app/demo-shim.js"></script>\n  $&'
  );
fs.writeFileSync(path.join(DEMO_DIR, 'index.html'), idxHtml, 'utf8');

console.log(`Built static Cloudflare Pages demo in demo/ (${artifactList.length} live tiles, ${DEMO_SCENES.length} varied auto-cycling scenes).`);
