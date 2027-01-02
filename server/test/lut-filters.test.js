import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import { createRequire } from 'node:module';
import {
  LUT_PRESETS,
  VALID_LUT_FILTERS,
  clampLutIntensity,
  interpolateMatrix,
  interpolateCurve,
  buildLutFilterMarkup,
  buildLutFilterUrl,
} from '../public/app/lut-filters.js';

const require = createRequire(import.meta.url);
const { chromium } = require('playwright-core');
const CHROMIUM_PATH = process.env.CHROMIUM_PATH || '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';

describe('Per-Client Cinematic & Retro LUT Filters', () => {
  it('defines 12 distinct LUT presets plus none with valid matrices and curves', () => {
    assert.equal(VALID_LUT_FILTERS.length, 13);
    assert.ok(VALID_LUT_FILTERS.includes('none'));
    for (const id of VALID_LUT_FILTERS) {
      const p = LUT_PRESETS[id];
      assert.ok(p && p.label && p.swatch, `preset ${id} missing metadata`);
      assert.equal(p.matrix.length, 20, `preset ${id} matrix must be 4x5 (20 values)`);
      assert.ok(p.matrix.every((n) => Number.isFinite(n)), `preset ${id} matrix has non-finite values`);
      if (id !== 'none') {
        assert.ok(p.curves && p.curves.r.length === 17 && p.curves.g.length === 17 && p.curves.b.length === 17);
        for (const ch of ['r', 'g', 'b']) {
          assert.ok(p.curves[ch].every((v) => v >= 0 && v <= 1), `preset ${id}.${ch} curve out of [0,1]`);
        }
      }
    }
  });

  it('interpolates matrices, curves, and SVG filter markup smoothly from 0% to 100%', () => {
    assert.equal(clampLutIntensity(150), 100);
    assert.equal(clampLutIntensity(-10), 0);
    assert.equal(clampLutIntensity('65'), 65);
    assert.equal(buildLutFilterMarkup('none', 100), null);
    assert.equal(buildLutFilterMarkup('teal-orange', 0), null);

    const m0 = interpolateMatrix(LUT_PRESETS['noir-silver'].matrix, 0);
    assert.deepEqual(m0, [1, 0, 0, 0, 0, 0, 1, 0, 0, 0, 0, 0, 1, 0, 0, 0, 0, 0, 1, 0]);
    const m1 = interpolateMatrix(LUT_PRESETS['noir-silver'].matrix, 1);
    assert.deepEqual(m1, LUT_PRESETS['noir-silver'].matrix);

    const cHalf = interpolateCurve(LUT_PRESETS['gameboy-dmg'].curves.g, 0.5);
    assert.equal(cHalf.length, 17);
    assert.ok(cHalf[0] > 0 && cHalf[0] < LUT_PRESETS['gameboy-dmg'].curves.g[0]);

    const xml = buildLutFilterMarkup('cinestill-800t', 80);
    assert.ok(xml.includes('id="hd-lut-active"'));
    assert.ok(xml.includes('<feColorMatrix type="matrix"'));
    assert.ok(xml.includes('<feComponentTransfer'));
  });

  it('applies all 12 LUT SVG filters in Chromium without errors and visibly grades the stage', async () => {
    const browser = await chromium.launch({ executablePath: CHROMIUM_PATH, headless: true });
    try {
      const page = await browser.newPage({ viewport: { width: 320, height: 180 } });
      const errors = [];
      page.on('pageerror', (e) => errors.push(e.message));

      // Render a colorful 4-tile synthetic stage with a backdrop-filter LUT overlay layer
      const baseHtml = `<!doctype html><html><head><style>
        html,body{margin:0;width:100%;height:100%;background:#0b1020}
        #scene-stage{display:grid;grid-template-columns:1fr 1fr;grid-template-rows:1fr 1fr;width:100%;height:100%}
        #local-lut-layer{position:fixed;inset:0;z-index:67;pointer-events:none}
      </style></head><body>
        <main id="scene-stage">
          <div style="background:#0078d4"></div>
          <div style="background:#10b981"></div>
          <div style="background:#f59e0b"></div>
          <div style="background:#e11d48"></div>
        </main>
        <div id="local-lut-layer"></div>
      </body></html>`;

      await page.setContent(baseHtml);
      const baseShot = await page.screenshot({ type: 'png' });

      for (const id of VALID_LUT_FILTERS.filter((k) => k !== 'none')) {
        const cssUrl = buildLutFilterUrl(id, 100);
        assert.ok(cssUrl.startsWith('url("data:image/svg+xml,'), `LUT "${id}" must build data URI`);
        await page.evaluate((flt) => {
          document.getElementById('local-lut-layer').style.backdropFilter = flt;
        }, cssUrl);
        await page.waitForTimeout(40);
        const gradedShot = await page.screenshot({ type: 'png' });
        assert.notEqual(
          Buffer.compare(baseShot, gradedShot),
          0,
          `LUT "${id}" did not visually alter the rendered pixels`
        );
      }

      // Verify turning back off restores baseline pixels cleanly
      await page.evaluate(() => {
        document.getElementById('local-lut-layer').style.backdropFilter = '';
      });
      await page.waitForTimeout(40);
      const restoredShot = await page.screenshot({ type: 'png' });
      assert.equal(Buffer.compare(baseShot, restoredShot), 0, 'Disabling LUT should restore exact baseline pixels');
      assert.equal(errors.length, 0, `Page errors: ${errors.join('; ')}`);
    } finally {
      await browser.close();
    }
  });
});
