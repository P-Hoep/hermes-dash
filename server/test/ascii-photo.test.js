import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'hermes-ascii-key-'));
process.env.DATA_DIR = tmpDir;
process.env.AUTH_TOKEN = 'test-ascii-token';
process.env.VIEWER_USERS = 'tester:testpass1';
delete process.env.PIXABAY_API_KEY;
delete process.env.UNSPLASH_ACCESS_KEY;
delete process.env.PEXELS_API_KEY;

const { getMissingKeysForTile, setSavedApiKey } = await import('../src/api-keys.js');

test('auto-ascii-photo-tile unlocks when ANY photo API key (Pixabay, Unsplash, or Pexels) is set', () => {
  try {
    // Initially missing when no photo key is set
    assert.ok(getMissingKeysForTile('auto-ascii-photo-tile').length >= 1);

    // Setting only UNSPLASH_ACCESS_KEY unlocks it
    setSavedApiKey('UNSPLASH_ACCESS_KEY', 'unsplash-demo-key');
    assert.deepEqual(getMissingKeysForTile('auto-ascii-photo-tile'), []);

    // Clearing Unsplash and setting PEXELS_API_KEY also unlocks it
    setSavedApiKey('UNSPLASH_ACCESS_KEY', '');
    assert.ok(getMissingKeysForTile('auto-ascii-photo-tile').length >= 1);
    setSavedApiKey('PEXELS_API_KEY', 'pexels-demo-key');
    assert.deepEqual(getMissingKeysForTile('auto-ascii-photo-tile'), []);

    // Clearing Pexels and setting PIXABAY_API_KEY also unlocks it
    setSavedApiKey('PEXELS_API_KEY', '');
    setSavedApiKey('PIXABAY_API_KEY', 'pixabay-demo-key');
    assert.deepEqual(getMissingKeysForTile('auto-ascii-photo-tile'), []);
  } finally {
    setSavedApiKey('PIXABAY_API_KEY', '');
    setSavedApiKey('UNSPLASH_ACCESS_KEY', '');
    setSavedApiKey('PEXELS_API_KEY', '');
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});
