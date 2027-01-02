import test from 'node:test';
import assert from 'node:assert/strict';
import { qrData, qrLink } from '../src/qr.js';

test('QR generator preserves query, fragment and escaping without contacting the destination', async () => {
  const url = 'https://example.invalid/watch?q=a%2Bb&lang=en#here';
  const result = await qrData({ link: url });
  assert.equal(result.url, url);
  assert.match(result.qrImage, /^data:image\/svg\+xml;base64,/);
  const svg = Buffer.from(result.qrImage.split(',')[1], 'base64').toString();
  assert.match(svg, /<svg/);
  assert.doesNotMatch(svg, /example\.invalid/);
});

test('QR inputs require web links without credentials', () => {
  for (const url of ['', 'file:///tmp/test', 'javascript:void(0)', 'https://user:password@example.org', 'https://example.org/' + 'a'.repeat(2000)]) {
    assert.throws(() => qrLink({ url }), /QR/);
  }
});
