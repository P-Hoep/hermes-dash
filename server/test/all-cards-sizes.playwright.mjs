import { BILL_CLINTON_DECK, MULTI_JEOPARDY_CLUES, sampleDataFor } from './card-samples.mjs';
// Comprehensive Playwright test suite:
// 1. Verifies Conway's Game of Life has zero headings on ALL tile sizes (even with simTitle).
// 2. Verifies both Jeopardy tiles (auto-jeopardy-tile & jeopardy-trivia-grid) flip through multiple Q/A pairs
//    AND play through legacy waitForGuess flags.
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
  const shells = page.locator('article[data-el-id]');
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
    const native = await sh.locator('.native-thinking-canvas').count();
    const target = native ? sh : sh.frameLocator('iframe').locator('body');
    const inner = await target.evaluate(body => {
      const doc = body.ownerDocument;
      const hud = body.querySelector('.ca-hud');
      const cv = body.querySelector('canvas');
      const text = (body.innerText || '').trim();
      const imgs = Array.from(body.querySelectorAll('img')).filter(im => getComputedStyle(im).display !== 'none');
      const svgs = Array.from(body.querySelectorAll('svg')).filter(s => getComputedStyle(s).display !== 'none');
      const canvases = Array.from(body.querySelectorAll('canvas')).filter(c => c.width > 0 && c.height > 0);
      const anims = typeof doc.getAnimations === 'function' ? doc.getAnimations().length : 0;
      const hasVisual = text.length > 0 || imgs.length > 0 || svgs.length > 0 || canvases.length > 0 || anims > 0;
      const hOverflow = doc.documentElement.scrollWidth - doc.documentElement.clientWidth;
      return {
        visibleText: text,
        textLen: text.length,
        textSample: text.slice(0, 60),
        hudDisplay: hud ? getComputedStyle(hud).display : 'none',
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

const browser = await chromium.launch({executablePath: process.env.CHROMIUM_PATH || undefined});
const context = await browser.newContext({reducedMotion: 'reduce'});
context.setDefaultTimeout(5000);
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
    await page.goto(baseUrl + '/', { waitUntil: 'domcontentloaded' });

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
    await page.goto(baseUrl + '/', { waitUntil: 'domcontentloaded' });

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
    await page.waitForTimeout(600);

    const readJeopardy = () => inspectShells(page);

    const t0 = await readJeopardy();
    await page.screenshot({ path: path.join(OUT_DIR, 'jeopardy-step1-front.png') });
    for (const r of t0) {
      assert.equal(r.flipped, false, `${r.id} should start unflipped`);
      assert.equal(r.ans, '');
      assert.ok(r.clue.length > 10, `${r.id} missing clue 1`);
    }
    assert.equal(t0[0].idx, '1 / 4', 'auto-jeopardy-tile should show 1 / 4');
    assert.equal(t0[1].idx, '1 / 4', 'jeopardy-trivia-grid should show 1 / 4');
    assert.equal(t0[3].idx, '1 / 4', 'jeopardy-trivia-grid defaultData should have 4 clues');

    // Wait for the automatic reveal, including the legacy waitForGuess payload.
    await page.waitForTimeout(7800);
    const t1 = await readJeopardy();
    await page.screenshot({ path: path.join(OUT_DIR, 'jeopardy-step2-answer1.png') });
    assert.equal(t1[0].flipped, true, 'auto-jeopardy-tile should flip to Answer #1');
    assert.match(t1[0].ans, /Uranus/i, 'auto-jeopardy-tile Answer #1 mismatch');
    assert.equal(t1[1].flipped, true, 'jeopardy-trivia-grid should flip to Answer #1');
    assert.match(t1[1].ans, /Uranus/i, 'jeopardy-trivia-grid Answer #1 mismatch');
    assert.equal(t1[2].flipped, true, 'Legacy waitForGuess flag must not freeze the TV');
    assert.match(t1[2].ans, /Uranus/i);
    assert.equal(t1[3].flipped, true, 'default jeopardy-trivia-grid should flip to Answer #1');

    // The cards return to the clue side and advance.
    await page.waitForTimeout(7500);
    const t2 = await readJeopardy();
    await page.screenshot({ path: path.join(OUT_DIR, 'jeopardy-step3-clue2.png') });
    assert.equal(t2[0].flipped, false, 'auto-jeopardy-tile should unflip for Clue #2');
    assert.equal(t2[0].idx, '2 / 4', 'auto-jeopardy-tile should advance to 2 / 4');
    assert.notEqual(t2[0].clue, t0[0].clue, 'auto-jeopardy-tile Clue #2 should differ from Clue #1');
    assert.equal(t2[1].flipped, false, 'jeopardy-trivia-grid should unflip for Clue #2');
    assert.equal(t2[1].idx, '2 / 4', 'jeopardy-trivia-grid should advance to 2 / 4');
    assert.notEqual(t2[1].clue, t0[1].clue, 'jeopardy-trivia-grid Clue #2 should differ from Clue #1');
    assert.equal(t2[2].flipped, false, 'TV should return to clue after 16s');
    assert.equal(t2[3].idx, '2 / 4', 'default jeopardy-trivia-grid should advance to 2 / 4');

    // Answer #2 (Mars)
    await page.waitForTimeout(7800);
    const t3 = await readJeopardy();
    assert.equal(t3[0].flipped, true, 'auto-jeopardy-tile should flip to Answer #2');
    assert.match(t3[0].ans, /Mars/i, 'auto-jeopardy-tile Answer #2 should be Mars');
    assert.equal(t3[1].flipped, true, 'jeopardy-trivia-grid should flip to Answer #2');
    assert.match(t3[1].ans, /Mars/i, 'jeopardy-trivia-grid Answer #2 should be Mars');

    // Clue #3 (Saturn)
    await page.waitForTimeout(7500);
    const t4 = await readJeopardy();
    assert.equal(t4[0].idx, '3 / 4', 'auto-jeopardy-tile should advance to 3 / 4');
    assert.equal(t4[1].idx, '3 / 4', 'jeopardy-trivia-grid should advance to 3 / 4');

    await page.close();
    console.log('  ✓ Both Jeopardy tiles flipped smoothly through Clue 1 -> Ans 1 -> Clue 2 -> Ans 2 -> Clue 3, and legacy wait flags did not block playback');
  }

  // =========================================================================
  // PART 3: Flashcard artifact — all payload shapes + multi-card cycling
  // =========================================================================
  console.log('\n[3/4] Testing Flashcard artifact (all payload shapes + multi-card cycling)...');
  {
    const page = await context.newPage();
    await page.setViewportSize({ width: 1920, height: 1080 });
    await page.goto(baseUrl + '/', { waitUntil: 'domcontentloaded' });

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
    await page.waitForTimeout(600);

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
    await page.waitForTimeout(7200);
    const f1 = await readFlashcards();
    await page.screenshot({ path: path.join(OUT_DIR, 'flashcard-step2-back1.png') });
    for (const r of f1) assert.equal(r.flipped, true, `${r.id} should flip to back`);
    assert.match(f1[0].back, /William Jefferson Clinton/i, 'fc_array back 1 mismatch');
    assert.equal(f1[1].back, 'Cat', 'fc_cards back 1 mismatch');
    assert.equal(f1[2].back, 'The Sun', 'fc_nested back 1 mismatch');
    assert.match(f1[3].back, /Newton/i, 'fc_single back mismatch');

    // Unflip and advance to Card 2
    await page.waitForTimeout(7600);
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
    await page.waitForTimeout(7200);
    const f3 = await readFlashcards();
    assert.match(f3[0].back, /42nd President/i, 'fc_array back 2 mismatch');
    assert.equal(f3[1].back, 'Dog', 'fc_cards back 2 mismatch');
    assert.equal(f3[2].back, 'Titan', 'fc_nested back 2 mismatch');

    await page.close();
    console.log('  ✓ Flashcard deck passed all 4 payload shapes and cycled cleanly through multiple cards');
  }

  // =========================================================================
  // PART 4: All built-in cards across 8 common tile sizes (1920x1080 & 1280x720)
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
    await page.goto(baseUrl + '/', { waitUntil: 'domcontentloaded' });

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
