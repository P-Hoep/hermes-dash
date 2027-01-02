import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright-core';
import { loadingCopy } from '../src/loading-labels.js';
import { resolveExtendedAutoTiles, fetchMultiPhotos } from '../src/resolvers-extended.js';
import { buildAsciiTileOverrideCss } from '../public/app/asciifin-ui.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const SEED_DIR = path.resolve(__dirname, '../seed-artifacts');
const CHROME = process.env.CHROMIUM_PATH || '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';

const NEW_SLUGS = [
  'comparison-versus-tile',
  'timeline-milestones-tile',
  'checklist-itinerary-tile',
  'pros-cons-matrix-tile',
  'ascii-table-tile',
  'auto-joke-tile',
  'auto-aqi-pollen-tile',
  'auto-flight-radar-tile',
  'auto-art-museum-tile',
  'auto-hackernews-tile',
  'auto-country-tile',
  'auto-github-repo-tile',
  'mcp-jackett-search-tile',
  'mcp-docker-logs-tile',
  'live-ascii-clock-tile',
  'auto-multi-photo-tile',
];

const TEST_IMG =
  'data:image/svg+xml;base64,' +
  Buffer.from(
    '<svg xmlns="http://www.w3.org/2000/svg" width="640" height="420" viewBox="0 0 640 420">' +
      '<defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="#1d4ed8"/><stop offset="100%" stop-color="#0f766e"/></linearGradient></defs>' +
      '<rect width="640" height="420" fill="url(#g)"/><circle cx="320" cy="210" r="95" fill="#fbbf24" opacity="0.8"/>' +
      '</svg>'
  ).toString('base64');

function loadAllArtifacts() {
  const map = new Map();
  for (const f of fs.readdirSync(SEED_DIR).filter((x) => x.endsWith('.json')).sort()) {
    for (const a of JSON.parse(fs.readFileSync(path.join(SEED_DIR, f), 'utf8'))) {
      map.set(a.slug, a);
    }
  }
  return map;
}

const SAMPLE_PAYLOADS = {
  'comparison-versus-tile': {
    title: 'ARRIVAL vs DUNE',
    left: { name: 'Arrival (2016)', badge: '★ 7.9', points: ['Intimate sci-fi', 'Linguistics focus', '116 min'] },
    right: { name: 'Dune: Part Two', badge: '★ 8.5', points: ['Epic desert scale', 'IMAX spectacle', '166 min'] },
    rows: [{ label: 'Director', left: 'D. Villeneuve', right: 'D. Villeneuve' }],
    verdict: 'Both sci-fi masterpieces',
  },
  'timeline-milestones-tile': {
    title: 'SPACEFLIGHT TIMELINE',
    events: [
      { year: '1957', title: 'Sputnik 1', detail: 'First orbital satellite' },
      { year: '1969', title: 'Apollo 11', detail: 'First Moon landing' },
      { year: '2021', title: 'JWST Launch', detail: 'Infrared deep-space telescope' },
    ],
  },
  'checklist-itinerary-tile': {
    title: 'TOKYO DAY 1',
    subtitle: 'Shibuya & Meiji Shrine',
    items: [
      { time: '09:00', label: 'Meiji Jingu Shrine', done: true },
      { time: '14:00', label: 'Shibuya Sky Deck', done: false },
      { time: '19:00', label: 'Omoide Yokocho', done: false },
    ],
  },
  'pros-cons-matrix-tile': {
    title: 'OLED TV UPGRADE',
    pros: ['Infinite contrast', 'Instant response', 'Wide viewing angle'],
    cons: ['Higher price', 'Dimmer in bright rooms'],
    verdict: 'Top pick for movie nights',
  },
  'ascii-table-tile': {
    title: 'LOCAL LLM SPEED',
    badge: 'GPU',
    headers: ['Model', 'Tok/s', 'VRAM'],
    rows: [
      ['Llama-3 8B', 142, '5.2G'],
      ['Qwen-2.5 14B', 84, '9.1G'],
      ['DeepSeek-R1', 61, '12.4G'],
    ],
    barColumn: 1,
    footer: 'Measured locally',
  },
  'auto-joke-tile': {
    jokes: [{ category: 'DAD JOKE', setup: 'Why did the scarecrow win an award?', punchline: 'He was outstanding in his field.' }],
  },
  'auto-aqi-pollen-tile': {
    location: 'Minneapolis',
    aqi: 28,
    category: 'GOOD',
    pm25: 6.4,
    uv: 2.1,
    ozone: 42,
    hourly: [{ hour: '13:00', aqi: 30, uv: 2.4 }],
    updatedAt: new Date().toISOString(),
  },
  'auto-flight-radar-tile': {
    location: 'Minneapolis',
    radiusKm: 110,
    status: 'LIVE',
    flights: [
      { callsign: 'DAL412', country: 'United States', altFt: 34000, speedKt: 462, heading: 95, dx: 0.25, dy: -0.3 },
      { callsign: 'SCX108', country: 'United States', altFt: 11200, speedKt: 285, heading: 215, dx: -0.4, dy: 0.22 },
    ],
  },
  'auto-art-museum-tile': {
    title: 'The Great Wave off Kanagawa',
    artist: 'Katsushika Hokusai',
    year: 'c. 1831',
    medium: 'Polychrome woodblock print',
    origin: 'Japan',
    museum: 'Art Institute of Chicago',
    imageUrl: TEST_IMG,
  },
  'auto-hackernews-tile': {
    label: 'HACKER NEWS · TOP',
    stories: [
      { title: 'Show HN: Self-hosted Windows Live Tiles Wall for AI Agents', points: 412, comments: 89, author: 'phoep', domain: 'github.com' },
      { title: 'Writing a CRT Terminal Skin in Pure CSS', points: 274, comments: 51, author: 'dev', domain: 'furr.ai' },
    ],
  },
  'auto-country-tile': {
    name: 'Japan',
    officialName: 'Japan',
    code: 'JP',
    capital: 'Tokyo',
    population: '124.5M',
    areaKm2: '377,975',
    region: 'Eastern Asia · Asia',
    currencies: 'Japanese yen (¥)',
    languages: 'Japanese',
    timezone: 'UTC+09:00',
    flagUrl: TEST_IMG,
  },
  'auto-github-repo-tile': {
    fullName: 'P-Hoep/hermes-dash',
    owner: 'P-Hoep',
    name: 'hermes-dash',
    description: 'Self-hosted Windows Live Tiles visual wall controlled by AI over MCP.',
    stars: '1.2k',
    forks: '84',
    issues: '3',
    language: 'JavaScript',
    license: 'MIT',
    latestRelease: 'v2.4.0',
    topics: ['mcp', 'dashboard', 'live-tiles'],
  },
  'mcp-jackett-search-tile': {
    mcp_jackett: {
      count: 12,
      indexers: [
        { id: 'thepiratebay', name: 'The Pirate Bay', lastError: null },
        { id: 'yts', name: 'YTS', lastError: null },
        { id: 'nyaasi', name: 'Nyaa.si', lastError: null },
      ],
      updatedAt: new Date().toISOString(),
    },
  },
  'mcp-docker-logs-tile': {
    mcp_docker_logs: {
      since: '1h',
      totalErrors: 14,
      containers: [
        { host: 'oliver', container: 'hermes-agent', count: 8 },
        { host: 'oliver', container: 'searxng', count: 6 },
      ],
      recentErrors: [{ container: 'hermes-agent', line: 'Upstream fetch timeout — retrying' }],
      updatedAt: new Date().toISOString(),
    },
  },
  'live-ascii-clock-tile': {
    timezone: 'America/Chicago',
    label: 'SYS // CLOCK',
  },
  'auto-multi-photo-tile': {
    title: 'MINNEAPOLIS HIGHLIGHTS',
    layout: 'carousel',
    intervalSec: 6,
    items: [
      { query: 'Stone Arch Bridge', title: 'Stone Arch Bridge', text: '1883 granite viaduct over the Mississippi River.', imageUrl: TEST_IMG },
      { query: 'Minnehaha Falls', title: 'Minnehaha Falls', text: '53-foot urban waterfall in Minnehaha Park.', imageUrl: TEST_IMG },
      { query: 'Lake of the Isles', title: 'Chain of Lakes', text: '22 miles of connected shoreline trails.', imageUrl: TEST_IMG },
    ],
  },
};

describe('15 Extended Library Live Tiles', () => {
  it('all 15 slugs exist in seed-artifacts with valid loading labels and passthrough resolvers', async () => {
    const map = loadAllArtifacts();
    for (const slug of NEW_SLUGS) {
      assert.ok(map.has(slug), `Missing seed artifact: ${slug}`);
      const lc = loadingCopy({ slug, data: {} });
      assert.ok(lc && lc.loadingCategory && lc.loadingLabel, `Missing loadingCopy for ${slug}`);
      assert.notEqual(lc.loadingCategory, 'Hermes', `Generic fallback loading label used for ${slug}`);
    }
    // Passthrough when data already present must not hit network
    for (const slug of NEW_SLUGS.filter((s) => s.startsWith('auto-'))) {
      const out = structuredClone(SAMPLE_PAYLOADS[slug]);
      const handled = await resolveExtendedAutoTiles(null, {}, slug, out);
      assert.equal(handled, true, `Expected resolveExtendedAutoTiles to handle ${slug}`);
    }
  });

  it('all 15 new tiles render non-blank with zero JS errors in both Standard and AsciiFin CRT modes', async () => {
    const map = loadAllArtifacts();
    const asciiCss = buildAsciiTileOverrideCss(true, 'phosphor');
    const browser = await chromium.launch({ executablePath: CHROME });
    try {
      const page = await browser.newPage({ viewport: { width: 480, height: 320 } });
      const errors = [];
      page.on('pageerror', (e) => errors.push(String(e)));

      for (const slug of NEW_SLUGS) {
        const art = map.get(slug);
        const payload = SAMPLE_PAYLOADS[slug];
        for (const mode of ['standard', 'ascii']) {
          const safeJson = JSON.stringify(payload).replace(/</g, '\\u003c');
          const html = `<!doctype html><html><head><meta charset="utf-8"><style>${art.css}</style><style id="hermes-client-ui-css">${mode === 'ascii' ? asciiCss : ''}</style></head><body>${art.html}<script>window.HERMES_DATA=${safeJson};${art.js}</script></body></html>`;
          await page.goto('about:blank');
          await page.setContent(html);
          await page.waitForTimeout(80);
          const check = await page.evaluate(() => ({
            textLen: (document.body?.innerText || '').trim().length,
            svgs: document.querySelectorAll('svg').length,
            imgs: [...document.querySelectorAll('img')].filter((m) => m.complete && m.naturalWidth > 0).length,
          }));
          assert.ok(
            check.textLen > 0 || check.svgs > 0 || check.imgs > 0,
            `Blank render for ${slug} in ${mode} mode`
          );
        }
      }
      assert.equal(errors.length, 0, `Tile JS errors: ${errors.join('; ')}`);
    } finally {
      await browser.close();
    }
  });

  it('scrolls both long comparison and pro/con lists independently with fixed headings', async () => {
    const map = loadAllArtifacts();
    const browser = await chromium.launch({ executablePath: CHROME });
    try {
      const points = Array(5).fill('A long description of battery life and portability on international flights.');
      for (const slug of ['comparison-versus-tile', 'pros-cons-matrix-tile']) {
        const art = map.get(slug);
        const data = { left: { name: 'Deck', points }, right: { name: 'Switch', points },
          rows: [{ label: 'Weight', left: '640g', right: '420g' }], pros: points, cons: points };
        for (const [width, height, ascii] of [[152, 127, true], [310, 260, false], [420, 350, false]]) {
          const page = await browser.newPage({ viewport: { width, height } });
          await page.clock.install();
          await page.setContent(`<style>${art.css}${ascii ? buildAsciiTileOverrideCss(true, 'amber') : ''}</style>${art.html}<script>window.HERMES_DATA=${JSON.stringify(data)};${art.js}</script>`);
          const lists = page.locator('.scroll-body');
          const read = () => lists.evaluateAll(nodes => nodes.map(el => ({
            y: el.scrollTop, h: el.clientHeight, max: el.scrollHeight - el.clientHeight,
            header: el.previousElementSibling.getBoundingClientRect().top,
          })));
          const initial = await read();
          assert.equal(initial.length, 2);
          await page.clock.runFor(2600);
          const after = await read();
          after.forEach((item, i) => {
            assert.ok(item.h > 0 && item.y > 0, slug + ' ' + width + ' ' + JSON.stringify(item));
            assert.equal(item.header, initial[i].header);
          });
          await page.evaluate(d => window.dispatchEvent(new CustomEvent('hermes:data', { detail: d })),
            { ...data, right: { name: 'Switch', points: ['Short'] }, cons: ['Short'] });
          await page.clock.runFor(1200);
          const [left, right] = await read();
          assert.ok(left.y > 0);
          assert.equal(right.y, 0);
          await page.close();
        }
      }
    } finally { await browser.close(); }
  });

  it('auto-multi-photo-tile resolves multiple queries with deduplication, strips local paths, and renders grid layout', async () => {
    const queried = [];
    const mockSearch = async (_store, { query }) => {
      queried.push(query);
      if (/bridge/i.test(query)) {
        return { items: [{ url: '/assets/shared.jpg', cachedLocally: true }, { url: '/assets/bridge2.jpg', cachedLocally: true }] };
      }
      return { items: [{ url: '/assets/shared.jpg', cachedLocally: true }, { url: '/assets/falls.jpg', cachedLocally: true }] };
    };
    const res = await fetchMultiPhotos(null, mockSearch, {
      items: [
        { query: 'Stone Arch Bridge unique1', title: 'Bridge', text: 'Granite arch', imageUrl: '/opt/data/bad.jpg' },
        { query: 'Minnehaha Falls unique2', title: 'Falls', caption: 'Urban waterfall' },
      ],
    });
    assert.equal(res.items.length, 2);
    assert.equal(res.items[0].imageUrl, '/assets/shared.jpg');
    assert.equal(res.items[1].imageUrl, '/assets/falls.jpg', 'Should deduplicate overlapping photo URLs across items');
    assert.equal(res.items[0].text, 'Granite arch');
    assert.equal(res.items[1].text, 'Urban waterfall');
    assert.equal(queried.length, 2);

    // Verify grid layout renders all cells & captions cleanly in Chromium
    const map = loadAllArtifacts();
    const art = map.get('auto-multi-photo-tile');
    const browser = await chromium.launch({ executablePath: CHROME });
    try {
      const page = await browser.newPage({ viewport: { width: 640, height: 400 } });
      const payload = { ...SAMPLE_PAYLOADS['auto-multi-photo-tile'], layout: 'grid' };
      const html = `<!doctype html><html><head><meta charset="utf-8"><style>${art.css}</style></head><body>${art.html}<script>window.HERMES_DATA=${JSON.stringify(payload)};${art.js}</script></body></html>`;
      await page.setContent(html);
      await page.waitForTimeout(80);
      const gridCheck = await page.evaluate(() => ({
        cells: document.querySelectorAll('.mp-cell').length,
        imgs: [...document.querySelectorAll('.mp-cell img')].filter((m) => m.complete && m.naturalWidth > 0).length,
        txt: document.body.innerText,
      }));
      assert.equal(gridCheck.cells, 3);
      assert.equal(gridCheck.imgs, 3);
      assert.ok(gridCheck.txt.includes('Stone Arch Bridge') && gridCheck.txt.includes('Minnehaha Falls'));
      for (const [width, height, selector] of [
        [150, 260, '.mp-cell'], [310, 126, '.mp-cell'], [150, 126, '.mp-slide'],
        [630, 350, '.mp-cell'], [960, 540, '.mp-cell'], [1280, 720, '.mp-cell'],
      ]) {
        await page.setViewportSize({ width, height });
        await page.evaluate((data) => window.dispatchEvent(new CustomEvent('hermes:data', {
          detail: { ...data, items: [...data.items, ...data.items] },
        })), payload);
        await page.waitForFunction((sel) => document.querySelectorAll(sel).length === 6, selector, { timeout: 2000 });
        assert.ok(await page.locator(selector).evaluateAll((nodes) => nodes.every((node) => {
          const rect = node.getBoundingClientRect();
          return rect.width > 0 && rect.height > 0 && rect.right <= innerWidth + 1 && rect.bottom <= innerHeight + 1;
        })), 'All six photos fit at ' + width + 'x' + height);
      }
    } finally {
      await browser.close();
    }
  });
});
