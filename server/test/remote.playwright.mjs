// Run with node test/remote.playwright.mjs after building the demo.
// Set CHROMIUM_PATH when using a system Chromium installation.
import assert from 'node:assert/strict';
import { chromium } from 'playwright-core';
import { fileURLToPath } from 'node:url';

const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH });
try {
  const page = await browser.newPage();
  await page.route('**/*', route => {
    const url = new URL(route.request().url());
    if (url.host !== 'display.test') return route.abort();
    const file = url.pathname === '/' ? 'index.html' : url.pathname.slice(1);
    return route.fulfill({ path: fileURLToPath(new URL('../../demo/' + file, import.meta.url)) });
  });
  await page.goto('http://display.test/');
  await page.waitForSelector('.el-shell');
  const press = key => page.keyboard.press(key);
  const focused = selector => page.locator(selector + ':focus').count();
  // Match the cancellable event dispatched from the Android WebView.
  const back = () => page.evaluate(() => document.dispatchEvent(
    new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true })
  ));
  for (const width of [1280, 1920]) {
    await page.setViewportSize({ width, height: width * 9 / 16 });
    for (const key of ['s', 'ArrowRight', 'ArrowRight', 'ArrowRight', 'ArrowRight', 'Enter',
      'ArrowDown', 'ArrowDown', 'ArrowDown']) await press(key);
    const dim = page.locator('#local-dim-range');
    assert.ok(await focused('#local-dim-range'));
    await press('ArrowRight');
    await press('ArrowUp');
    assert.ok(await focused('#local-palette-select'));
    await press('ArrowDown');
    assert.equal(await dim.inputValue(), '0');
    await press('Enter');
    await press('ArrowRight');
    assert.equal(await dim.inputValue(), '5');
    assert.equal(await back(), false);
    await press('ArrowRight');
    assert.equal(await dim.inputValue(), '5');
    await press('Enter');
    await press('ArrowLeft');
    await press('Enter');
    assert.equal(await dim.inputValue(), '0');
    await press('ArrowDown');
    assert.ok(await focused('#local-filter-group button'));
    await press('ArrowUp');
    assert.ok(await focused('#local-dim-range'));
    assert.equal(await back(), false);
    assert.ok(await page.locator('#settings-modal').isHidden());
    assert.ok(await focused('#settings-btn'));
    await press('Enter');
    assert.ok(await focused('[data-tab="tiles"]'));
    assert.equal(await back(), false);
    assert.equal(await back(), false);
    assert.equal(await back(), true);
  }
} finally {
  await browser.close();
}
