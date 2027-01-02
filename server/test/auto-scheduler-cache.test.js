import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { apiCache, CACHE_TTL } from '../src/api-cache.js';
import { AutoQueryScheduler, createDefaultAutoQueries } from '../src/auto-scheduler.js';

describe('Auto-Tile API TTL Cache', () => {
  it('caches responses with deep-clone isolation, coalesces concurrent calls, and ignores errors', async () => {
    apiCache.clear();
    let calls = 0;
    const fetcher = async () => {
      calls += 1;
      await new Promise((r) => setTimeout(r, 20));
      return { temp: 32, items: ['a', 'b'] };
    };

    // 3 concurrent calls should coalesce into 1 upstream fetch
    const [r1, r2, r3] = await Promise.all([
      apiCache.wrap('test-wx', 'Minneapolis, MN', 60_000, fetcher),
      apiCache.wrap('test-wx', 'minneapolis, mn ', 60_000, fetcher),
      apiCache.wrap('test-wx', 'MINNEAPOLIS, MN', 60_000, fetcher),
    ]);
    assert.equal(calls, 1);
    assert.deepEqual(r1, { temp: 32, items: ['a', 'b'] });
    assert.deepEqual(r2, r1);
    assert.deepEqual(r3, r1);

    // Mutating returned object must NOT corrupt cached copy
    r1.temp = 999;
    r1.items.push('mutated');
    const r4 = await apiCache.wrap('test-wx', 'minneapolis, mn', 60_000, fetcher);
    assert.equal(calls, 1);
    assert.deepEqual(r4, { temp: 32, items: ['a', 'b'] });

    // Errors and null responses must NOT be cached
    let errCalls = 0;
    await assert.rejects(() =>
      apiCache.wrap('test-err', 'x', 60_000, async () => {
        errCalls += 1;
        throw new Error('upstream down');
      })
    );
    const recovered = await apiCache.wrap('test-err', 'x', 60_000, async () => {
      errCalls += 1;
      return { ok: true };
    });
    assert.equal(errCalls, 2);
    assert.deepEqual(recovered, { ok: true });

    const stats = apiCache.getStats();
    assert.ok(stats.hits >= 1);
    assert.ok(stats.coalesced >= 2);
    assert.ok(stats.byNamespace['test-wx'].entries === 1);
    assert.ok(CACHE_TTL.GEOCODE >= 3600_000);

    apiCache.clear('test-wx');
    apiCache.clear('test-err');
  });
});

describe('AutoQueryScheduler (Inactivity, Shuffle, Sequential & Timed Modes)', () => {
  it('enforces inactivity window, active viewer check, non-repeating shuffle, and persistence', async () => {
    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'hermes-auto-'));
    try {
      let now = 1_700_000_000_000;
      let viewers = 0;
      const ran = [];
      const sched = new AutoQueryScheduler({
        dataDir: tmpDir,
        nowFn: () => now,
        getConnectedClients: () => viewers,
        isHermesJobRunning: () => false,
        executeQuery: async (query) => {
          ran.push(query);
          return { id: `job_${ran.length}`, status: 'done', answer: 'Updated board!' };
        },
      });

      assert.ok(sched.config.queries.length >= 6);
      assert.ok(sched.config.queries.some((q) => /minneapolis/i.test(q.query)));

      // Not idle yet -> should not run
      viewers = 2;
      now += 5 * 60_000;
      assert.equal(await sched.tick(), null);
      assert.equal(ran.length, 0);

      // Past idle (10m) but 0 viewers with requireActiveViewer=true -> should skip
      viewers = 0;
      now += 10 * 60_000;
      assert.equal(await sched.tick(), null);
      assert.equal(ran.length, 0);

      // Viewer connects -> should run immediately!
      viewers = 1;
      const rec1 = await sched.tick();
      assert.ok(rec1 && rec1.status === 'done');
      assert.equal(ran.length, 1);

      // Too soon before intervalMinutes (10m) -> should skip
      now += 4 * 60_000;
      assert.equal(await sched.tick(), null);

      // Manual user activity resets inactivity timer
      sched.recordUserActivity('ask-hermes');
      now += 7 * 60_000; // 11m since last auto run, but only 7m since user activity!
      assert.equal(await sched.tick(), null);

      // After full 10m idle -> runs next distinct query
      now += 4 * 60_000;
      const rec2 = await sched.tick();
      assert.ok(rec2 && rec2.status === 'done');
      assert.notEqual(rec2.queryId, rec1.queryId);

      // Persistence check: new instance loads updated run counts & history
      const reloaded = new AutoQueryScheduler({
        dataDir: tmpDir,
        nowFn: () => now,
        getConnectedClients: () => 1,
        executeQuery: async () => ({ status: 'done', answer: 'ok' }),
      });
      assert.equal(reloaded.history.length, 2);
      assert.equal(reloaded.config.queries.find((q) => q.id === rec1.queryId).runCount, 1);
    } finally {
      fs.rmSync(tmpDir, { recursive: true, force: true });
    }
  });

  it('supports sequential and per-query timed modes plus CRUD', async () => {
    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'hermes-auto-timed-'));
    try {
      let now = 1_700_000_000_000;
      const ranIds = [];
      const sched = new AutoQueryScheduler({
        dataDir: tmpDir,
        nowFn: () => now,
        getConnectedClients: () => 1,
        executeQuery: async (_q, meta) => {
          ranIds.push(meta.autoQueryId);
          return { status: 'done', answer: 'ok' };
        },
        minTimedStaggerMs: 60_000,
      });

      // Replace with 2 explicit queries with different cadences
      for (const q of [...sched.config.queries]) sched.deleteQuery(q.id);
      const qFast = sched.addQuery({ label: 'Fast 3m', query: 'Check fast', everyMinutes: 3 });
      const qSlow = sched.addQuery({ label: 'Slow 15m', query: 'Check slow', everyMinutes: 15 });
      sched.updateConfig({ mode: 'timed', idleMinutes: 2, intervalMinutes: 5 });

      now += 3 * 60_000;
      const r1 = await sched.tick();
      assert.ok(r1);
      // Stagger blocks immediate second run
      now += 30_000;
      assert.equal(await sched.tick(), null);
      // After stagger (60s), second overdue query runs
      now += 40_000;
      const r2 = await sched.tick();
      assert.ok(r2);
      assert.notEqual(r1.queryId, r2.queryId);

      // 4 minutes later: only qFast (3m) is due, NOT qSlow (15m)!
      now += 4 * 60_000;
      const r3 = await sched.tick();
      assert.equal(r3.queryId, qFast.id);

      // Sequential mode test
      sched.updateConfig({ mode: 'sequential', intervalMinutes: 2 });
      now += 3 * 60_000;
      const s1 = await sched.tick();
      now += 3 * 60_000;
      const s2 = await sched.tick();
      assert.equal(s1.queryId, qFast.id);
      assert.equal(s2.queryId, qSlow.id);

      // Defaults restore cleanly
      const snap = sched.resetDefaults();
      assert.equal(snap.config.queries.length, createDefaultAutoQueries().length);
    } finally {
      fs.rmSync(tmpDir, { recursive: true, force: true });
    }
  });
});
