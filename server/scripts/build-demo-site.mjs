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

// 1) Clean & copy real renderer assets into demo/
fs.rmSync(DEMO_DIR, { recursive: true, force: true });
fs.mkdirSync(path.join(DEMO_DIR, 'app'), { recursive: true });

for (const rel of ['favicon.svg', 'app/styles.css', 'app/renderer.js', 'app/controls.js']) {
  const src = path.join(PUBLIC_DIR, rel);
  if (fs.existsSync(src)) {
    fs.copyFileSync(src, path.join(DEMO_DIR, rel));
  }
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
  let settings = { disabledArtifacts: [], directorPrompt: 'Demo Mode: Try changing Color Profiles, Theme Palettes, Custom CSS, or clicking any tile to expand fullscreen!', voiceProfile: 'demo' };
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

  // Auto-cycle quickly (every 9s) through all 6 diverse boards unless user is in a modal or expanded tile!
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
      if (body.voiceProfile !== undefined) settings.voiceProfile = String(body.voiceProfile);
      if (body.directorPrompt !== undefined) settings.directorPrompt = String(body.directorPrompt);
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

      if (askBtn) {
        pill.insertBefore(nextBtn, askBtn);
        pill.insertBefore(infoBtn, askBtn);
      } else {
        pill.append(nextBtn, infoBtn);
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
              <p class="hd-muted">Interactive static demo · cycles through 6 layouts every 9s (settings reset on reload)</p>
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

// 5) Patch demo/index.html to load demo-data.js + demo-shim.js BEFORE renderer.js
let idxHtml = fs.readFileSync(path.join(PUBLIC_DIR, 'index.html'), 'utf8');
idxHtml = idxHtml
  .replace('<title>Hermes Display</title>', '<title>Hermes Display — Interactive Live Tiles Demo</title>')
  .replace(
    /<script type="module" src="\/app\/renderer\.js[^"]*"><\/script>/,
    '<script src="/app/demo-data.js"></script>\n  <script src="/app/demo-shim.js"></script>\n  <script type="module" src="/app/renderer.js?v=18"></script>'
  );
fs.writeFileSync(path.join(DEMO_DIR, 'index.html'), idxHtml, 'utf8');

console.log(`Built static Cloudflare Pages demo in demo/ (${artifactList.length} live tiles, ${DEMO_SCENES.length} varied auto-cycling scenes).`);
