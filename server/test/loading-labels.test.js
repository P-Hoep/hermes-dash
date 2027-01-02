import assert from 'node:assert/strict';
import fs from 'node:fs';
import test from 'node:test';
import { loadingCopy } from '../src/loading-labels.js';

test('built-in tiles have short, specific loading messages', () => {
  const dir = new URL('../seed-artifacts/', import.meta.url);
  for (const file of fs.readdirSync(dir).filter(name => name.endsWith('.json'))) {
    for (const { slug } of JSON.parse(fs.readFileSync(new URL(file, dir), 'utf8'))) {
      const { loadingCategory, loadingLabel } = loadingCopy({ slug });
      assert.notDeepEqual([loadingCategory, loadingLabel], ['Hermes', 'Getting ready…'], slug);
      assert.ok(loadingCategory.length <= 14 && loadingLabel.length <= 24, slug);
      assert.match(loadingLabel, /…$/);
    }
  }
});

test('only known views affect the message and custom tile inputs stay off the loader', () => {
  const data = { view: 'queue', title: 'Private', query: 'Private', url: 'https://example.org' };
  assert.equal(loadingCopy({ slug: 'mcp-music-assistant-live', data }).loadingLabel, 'Checking the queue…');
  assert.deepEqual(loadingCopy({ slug: 'custom', data }), {
    loadingCategory: 'Hermes', loadingLabel: 'Getting ready…',
  });
});
