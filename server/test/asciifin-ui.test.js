import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  VALID_ASCII_THEMES,
  ASCII_PALETTES,
  getAsciiPalette,
  buildAsciiTileOverrideCss,
  applyAsciiDocumentState,
} from '../public/app/asciifin-ui.js';

function makeMockClassList() {
  const set = new Set();
  return {
    toggle(name, force) {
      if (force === undefined) {
        if (set.has(name)) { set.delete(name); return false; }
        set.add(name); return true;
      }
      if (force) { set.add(name); return true; }
      set.delete(name); return false;
    },
    contains(name) { return set.has(name); },
  };
}

describe('Client-side AsciiFin CRT Terminal UI override', () => {
  it('defines all 5 AsciiFin phosphor themes with complete palettes', () => {
    assert.deepEqual(VALID_ASCII_THEMES, ['phosphor', 'matrix', 'amber', 'cyan', 'mono']);
    for (const key of VALID_ASCII_THEMES) {
      const p = getAsciiPalette(key);
      assert.equal(p, ASCII_PALETTES[key]);
      assert.match(p.canvas, /^#[0-9a-f]{6}$/i);
      assert.match(p.primary, /^#[0-9a-f]{6}$/i);
      assert.match(p.secondary, /^#[0-9a-f]{6}$/i);
      assert.equal(p.chart.length, 6);
    }
    assert.equal(getAsciiPalette('unknown'), ASCII_PALETTES.phosphor);
  });

  it('returns empty tile CSS when disabled and phosphor terminal CSS when enabled', () => {
    assert.equal(buildAsciiTileOverrideCss(false, 'phosphor'), '');

    const greenCss = buildAsciiTileOverrideCss(true, 'phosphor');
    assert.ok(greenCss.includes('#00ff66'));
    assert.ok(greenCss.includes('#00e5ff'));
    assert.ok(greenCss.includes('#08110b'));
    assert.ok(greenCss.includes('JetBrains Mono'));
    assert.ok(greenCss.includes('.mcpv-overlay'));
    assert.ok(greenCss.includes('.glance'));
    assert.ok(!greenCss.includes('img { display: none'));

    const amberCss = buildAsciiTileOverrideCss(true, 'amber');
    assert.ok(amberCss.includes('#ffb000'));
    assert.ok(amberCss.includes('#120c02'));
  });

  it('toggles document classes and data-ascii-theme cleanly ON and OFF', () => {
    const prevDoc = globalThis.document;
    globalThis.document = {
      documentElement: { classList: makeMockClassList(), dataset: {} },
      body: { classList: makeMockClassList(), dataset: {} },
    };
    try {
      const onState = applyAsciiDocumentState({ asciiUi: true, asciiTheme: 'cyan', asciiScanlines: true });
      assert.equal(onState.enabled, true);
      assert.equal(onState.themeKey, 'cyan');
      assert.equal(document.documentElement.classList.contains('ascii-ui'), true);
      assert.equal(document.documentElement.classList.contains('ascii-scanlines'), true);
      assert.equal(document.documentElement.dataset.asciiTheme, 'cyan');
      assert.equal(document.body.classList.contains('ascii-ui'), true);

      const noScan = applyAsciiDocumentState({ asciiUi: true, asciiTheme: 'amber', asciiScanlines: false });
      assert.equal(noScan.scanlines, false);
      assert.equal(document.documentElement.classList.contains('ascii-ui'), true);
      assert.equal(document.documentElement.classList.contains('ascii-scanlines'), false);
      assert.equal(document.documentElement.dataset.asciiTheme, 'amber');

      const offState = applyAsciiDocumentState({ asciiUi: false, asciiTheme: 'amber', asciiScanlines: true });
      assert.equal(offState.enabled, false);
      assert.equal(document.documentElement.classList.contains('ascii-ui'), false);
      assert.equal(document.documentElement.classList.contains('ascii-scanlines'), false);
      assert.equal(document.documentElement.dataset.asciiTheme, undefined);
      assert.equal(document.body.classList.contains('ascii-ui'), false);
    } finally {
      globalThis.document = prevDoc;
    }
  });
});
