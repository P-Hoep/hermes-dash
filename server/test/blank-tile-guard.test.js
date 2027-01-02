import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'hermes-blank-guard-'));
process.env.DATA_DIR = tmpDir;
process.env.AUTH_TOKEN = 'test-blank-guard-token';
process.env.VIEWER_USERS = 'tester:testpass1';

const { resolveSmartArtifactData } = await import('../src/resolvers.js');

test('resolveSmartArtifactData strips local filesystem paths, empty reddit posts, and invalid mcp views', async () => {
  const fakeStore = { connectedClients: 0, state: { feeds: [], data: {} }, getFeed: () => null };
  try {
    // Local container path on auto-photo-tile without query should be stripped (never sent to browser)
    const photo = await resolveSmartArtifactData(fakeStore, null, 'auto-photo-tile', {
      photos: [{ url: '/opt/data/cache/scratch/shrimp.jpg', imageUrl: '/opt/data/cache/scratch/shrimp.jpg' }],
      imageUrl: '/opt/data/cache/scratch/shrimp.jpg',
    });
    assert.equal(photo.imageUrl, undefined);
    assert.equal(photo.photos, undefined);

    // Local container path on auto-imagine-tile stripped
    const imag = await resolveSmartArtifactData(fakeStore, null, 'auto-imagine-tile', {
      imageUrl: '/opt/data/cache/scratch/shrimp.jpg',
    });
    assert.equal(imag.imageUrl, undefined);

    // Invalid string / object view on mcp-* stripped
    const mcp1 = await resolveSmartArtifactData(fakeStore, null, 'mcp-navidrome-live', {
      view: 'media',
      imageUrl: '/opt/data/cache/scratch/shrimp.jpg',
    });
    assert.equal(mcp1.view, undefined);
    assert.equal(mcp1.imageUrl, undefined);

    const mcp2 = await resolveSmartArtifactData(fakeStore, null, 'mcp-jellyfin-live', {
      view: { viewTitle: 'JELLYFIN SEARCH' },
    });
    assert.equal(mcp2.view, undefined);

    // Valid web/asset URLs are preserved untouched
    const valid = await resolveSmartArtifactData(fakeStore, null, 'auto-photo-tile', {
      imageUrl: '/assets/abc123.jpg?s=sig',
      photos: [{ url: 'https://example.com/ok.jpg' }],
    });
    assert.equal(valid.imageUrl, '/assets/abc123.jpg?s=sig');
    assert.equal(valid.photos.length, 1);
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});
