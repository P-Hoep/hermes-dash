import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'hermes-tile-range-'));
process.env.DATA_DIR = tmpDir;
process.env.AUTH_TOKEN = 'test-tile-range-token';
process.env.VIEWER_USERS = 'tester:testpass1';

const { DisplayStore } = await import('../src/store.js');

test('tileCountMin and tileCountMax default cleanly, clamp to 1..24, and flow into briefing', () => {
  const store = new DisplayStore();
  try {
    const def = store.getSettings();
    assert.equal(def.tileCountMin, 6);
    assert.equal(def.tileCountMax, 10);

    // Clamping out-of-range values
    let updated = store.updateSettings({ tileCountMin: -3, tileCountMax: 99 });
    assert.equal(updated.tileCountMin, 1);
    assert.equal(updated.tileCountMax, 24);

    // Swapping inverted min > max when both provided
    updated = store.updateSettings({ tileCountMin: 9, tileCountMax: 4 });
    assert.equal(updated.tileCountMin, 4);
    assert.equal(updated.tileCountMax, 9);

    // Raising min alone bumps max up
    updated = store.updateSettings({ tileCountMin: 11 });
    assert.equal(updated.tileCountMin, 11);
    assert.equal(updated.tileCountMax, 11);

    // Lowering max alone pulls min down
    updated = store.updateSettings({ tileCountMax: 3 });
    assert.equal(updated.tileCountMin, 3);
    assert.equal(updated.tileCountMax, 3);

    // Explicit focused range propagates into getDashboardBriefing()
    updated = store.updateSettings({ tileCountMin: 3, tileCountMax: 5 });
    const briefing = store.getDashboardBriefing();
    assert.equal(briefing.tileCountMin, 3);
    assert.equal(briefing.tileCountMax, 5);

    // All 24 grid cells can be individual tiles (max ceiling is 24, not 12)
    updated = store.updateSettings({ tileCountMin: 24, tileCountMax: 24 });
    assert.equal(updated.tileCountMin, 24);
    assert.equal(updated.tileCountMax, 24);
    const fullBriefing = store.getDashboardBriefing();
    assert.equal(fullBriefing.tileCountMin, 24);
    assert.equal(fullBriefing.tileCountMax, 24);
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});
