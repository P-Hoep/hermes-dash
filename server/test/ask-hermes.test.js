import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';

const PORT = 18473;
const BASE = `http://127.0.0.1:${PORT}`;
const MCP_TOKEN = 'test-ask-hermes-token-12345';
const tmpData = fs.mkdtempSync(path.join(os.tmpdir(), 'hermes-dash-ask-'));

let proc;
let upstream;
let upstreamUrl;

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

async function waitForHealth() {
  for (let i = 0; i < 40; i++) {
    try {
      const r = await fetch(`${BASE}/health`);
      if (r.ok) return;
    } catch {
      // retry
    }
    await sleep(150);
  }
  throw new Error('Server did not become healthy in time');
}

async function viewerFetch(pathname, init = {}) {
  return fetch(`${BASE}${pathname}`, {
    ...init,
    headers: {
      Authorization: `Bearer ${MCP_TOKEN}`,
      'Content-Type': 'application/json',
      ...(init.headers || {}),
    },
  });
}

test.before(async () => {
  upstream = http.createServer((req, res) => {
    let raw = '';
    req.on('data', (chunk) => { raw += chunk; });
    req.on('end', async () => {
      let prompt = '';
      try {
        prompt = JSON.parse(raw)?.messages?.[0]?.content || '';
      } catch {
        // ignore malformed test upstream request
      }
      const slow = prompt.includes('SLOW_UPSTREAM');
      if (slow) await sleep(1800);
      const answer = slow ? 'Background task finished cleanly.' : 'Fast answer.';
      res.setHeader('Content-Type', 'application/json');
      res.end(JSON.stringify({ choices: [{ message: { content: answer } }] }));
    });
  });
  await new Promise((resolve) => upstream.listen(0, '127.0.0.1', resolve));
  const upPort = upstream.address().port;
  upstreamUrl = `http://127.0.0.1:${upPort}/v1/chat/completions`;

  proc = spawn(process.execPath, ['src/index.js'], {
    cwd: path.resolve(''),
    env: {
      ...process.env,
      PORT: String(PORT),
      DATA_DIR: tmpData,
      AUTH_TOKEN: MCP_TOKEN,
      VIEWER_USERS: 'alice:testpass1',
      HERMES_API_URL: upstreamUrl,
      HERMES_API_KEY: 'test-key',
      HERMES_ASK_SYNC_WAIT_MS: '150',
      HERMES_ASK_TIMEOUT_MS: '30000',
    },
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  await waitForHealth();
});

test.after(() => {
  if (proc) proc.kill('SIGTERM');
  if (upstream) upstream.close();
  fs.rmSync(tmpData, { recursive: true, force: true });
});

test('async ask job returns immediately, keeps running in background and exposes status + answer', async () => {
  const before = await (await viewerFetch('/api/state')).json();
  const t0 = Date.now();
  const res = await viewerFetch('/api/ask-hermes', {
    method: 'POST',
    body: JSON.stringify({ query: 'SLOW_UPSTREAM long media task', async: true }),
  });
  const elapsed = Date.now() - t0;
  assert.equal(res.status, 202);
  assert.ok(elapsed < 500, `async POST should return immediately (took ${elapsed}ms)`);
  const job = await res.json();
  assert.equal(job.ok, true);
  assert.equal(job.pending, true);
  assert.equal(job.status, 'running');
  assert.ok(job.jobId);
  assert.equal(job.answer, '');

  const midState = await (await viewerFetch('/api/state')).json();
  assert.equal(midState.scene.transient, true);
  assert.equal(midState.scene.elements[0].props.slot, 'thinking_boot');

  const running = await (await viewerFetch(`/api/ask-hermes/jobs/${job.jobId}`)).json();
  assert.equal(running.status, 'running');
  assert.equal(running.pending, true);

  let done = null;
  for (let i = 0; i < 30; i++) {
    await sleep(100);
    done = await (await viewerFetch(`/api/ask-hermes/jobs/${job.jobId}`)).json();
    if (done.status === 'done') break;
  }
  assert.equal(done.status, 'done');
  assert.equal(done.pending, false);
  assert.equal(done.answer, 'Background task finished cleanly.');

  const after = await (await viewerFetch('/api/state')).json();
  assert.equal(after.scene.transient, false, 'thinking splash should be cleared after job finishes');
  assert.equal(after.scene.id, before.scene.id);
});

test('sync ask returns fast answers directly and returns a pending placeholder before proxy timeouts', async () => {
  const fast = await viewerFetch('/api/ask-hermes', {
    method: 'POST',
    body: JSON.stringify({ query: 'fast question' }),
  });
  assert.equal(fast.status, 200);
  const fastBody = await fast.json();
  assert.equal(fastBody.status, 'done');
  assert.equal(fastBody.answer, 'Fast answer.');

  const slow = await viewerFetch('/api/ask-hermes', {
    method: 'POST',
    body: JSON.stringify({ query: 'SLOW_UPSTREAM download movie' }),
  });
  assert.equal(slow.status, 202);
  const slowBody = await slow.json();
  assert.equal(slowBody.pending, true);
  assert.ok(slowBody.jobId);
  assert.match(slowBody.answer, /still working/i);

  let done = null;
  for (let i = 0; i < 30; i++) {
    await sleep(100);
    done = await (await viewerFetch('/api/ask-hermes/jobs/' + slowBody.jobId)).json();
    if (done.status === 'done') break;
  }
  assert.equal(done.status, 'done');
  assert.equal(done.answer, 'Background task finished cleanly.');

  const latest = await (await viewerFetch('/api/ask-hermes/latest')).json();
  assert.equal(latest.latest.jobId, slowBody.jobId);
});

test('unknown job id returns 404 and anonymous status requests are rejected', async () => {
  const missing = await viewerFetch('/api/ask-hermes/jobs/does-not-exist');
  assert.equal(missing.status, 404);

  const anon = await fetch(`${BASE}/api/ask-hermes/jobs/does-not-exist`);
  assert.equal(anon.status, 401);
});
