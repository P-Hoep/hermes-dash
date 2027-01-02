import test from 'node:test';
import assert from 'node:assert/strict';
import { nextLayout, pack, swapLargest } from '../public/app/tile-motion.js';

test('one card grows and one shrinks without losing cells or exceeding the board', () => {
  for (const lead of [
    [[4,3]], [[3,3]], [[3,2]], [[2,2]], [[3,4],[3,4]],
    [[3,2],[2,2],[2,2],[2,1],[2,1]], Array(6).fill([2,2]), Array(12).fill([2,1])
  ]) {
    const area = ([w,h]) => w*h;
    const base = lead.concat(Array(24-lead.reduce((n,s)=>n+area(s),0)).fill([1,1]));
    const last = [];
    let current = base;
    for (let turn=0; turn<60; turn++) {
      const { spans, changed } = nextLayout(base,current,6,4,last,turn);
      const delta = spans.map((s,i) => area(s)-area(current[i]));
      assert.equal(delta.filter(n=>n>0).length,1);
      assert.equal(delta.filter(n=>n<0).length,1);
      assert.equal(delta.reduce((a,b)=>a+b,0),0);
      assert.ok(pack(spans,6,4));
      changed.forEach(i=>last[i]=turn);
      current=spans;
    }
  }
});

test('full-screen and all-single boards stay put', () => {
  for (const spans of [[[6,4]],Array(24).fill([1,1])]) {
    assert.equal(nextLayout(spans,spans,6,4,[],0),null);
  }
});

test('direct swaps rotate every smaller card through the largest slot without moving neighbors', () => {
  const spans = [[1,1],[4,3],[2,1],[1,1]];
  const featured = new Map();
  let ids = ['a','b','c','d'];
  for (let turn = 0; turn < 4; turn++) {
    const swap = swapLargest(ids, spans, featured);
    assert.equal(swap.lead, 1);
    assert.equal(swap.ids.filter((id,i) => id !== ids[i]).length, 2);
    assert.equal(swap.ids[ids.indexOf(swap.ids[1])], ids[1]);
    featured.set(ids[1], turn);
    ids = swap.ids;
  }
  assert.equal(featured.size, 4);
  assert.equal(swapLargest(['a','b'], [[2,2],[2,2]], featured), null);
  assert.equal(swapLargest(['a'], [[6,4]], featured), null);
});
