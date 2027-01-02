import { TEST_IMG, SAMPLE_PAYLOADS } from './extended-samples.mjs';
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

function loadAllArtifacts() {
  const map = new Map();
  for (const f of fs.readdirSync(SEED_DIR).filter((x) => x.endsWith('.json')).sort()) {
    for (const a of JSON.parse(fs.readFileSync(path.join(SEED_DIR, f), 'utf8'))) {
      map.set(a.slug, a);
    }
  }
  return map;
}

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
