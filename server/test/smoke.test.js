import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import WebSocket from 'ws';

const PORT = 18469;
const BASE = `http://127.0.0.1:${PORT}`;
const MCP_TOKEN = 'test-mcp-bearer-token-12345';
const tmpData = fs.mkdtempSync(path.join(os.tmpdir(), 'hermes-dash-test-'));

let proc;

async function waitForHealth() {
  for (let i = 0; i < 40; i++) {
    try {
      const r = await fetch(`${BASE}/health`);
      if (r.ok) return;
    } catch {
      // retry
    }
    await new Promise((r) => setTimeout(r, 150));
  }
  throw new Error('Server did not become healthy in time');
}

async function mcpCall(method, params = {}, id = 1) {
  const res = await fetch(`${BASE}/mcp`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${MCP_TOKEN}`,
      'Content-Type': 'application/json',
      Accept: 'application/json, text/event-stream',
    },
    body: JSON.stringify({ jsonrpc: '2.0', id, method, params }),
  });
  assert.equal(res.status, 200, `MCP HTTP status ${res.status}`);
  const text = await res.text();
  if (text.trim().startsWith('event:') || text.includes('\ndata:')) {
    const dataLine = text
      .split(/\r?\n/)
      .filter((l) => l.startsWith('data:'))
      .map((l) => l.slice(5).trim())
      .pop();
    return JSON.parse(dataLine);
  }
  return JSON.parse(text);
}

test.before(async () => {
  proc = spawn(process.execPath, ['src/index.js'], {
    cwd: path.resolve(''),
    env: {
      ...process.env,
      PORT: String(PORT),
      DATA_DIR: tmpData,
      AUTH_TOKEN: MCP_TOKEN,
      VIEWER_USERS: 'alice:testpass1,bob:testpass2',
    },
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  await waitForHealth();
});

test.after(() => {
  if (proc) proc.kill('SIGTERM');
  fs.rmSync(tmpData, { recursive: true, force: true });
});

test('viewer auth rejects anonymous and accepts username/password login + session cookie + websocket', async () => {
  const unauthApi = await fetch(`${BASE}/api/state`);
  assert.equal(unauthApi.status, 401);

  const loginPage = await fetch(`${BASE}/`);
  assert.equal(loginPage.status, 200);
  const html = await loginPage.text();
  assert.match(html, /Sign in/i);

  const badLogin = await fetch(`${BASE}/auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ username: 'alice', password: 'wrong' }),
  });
  assert.equal(badLogin.status, 401);

  const goodLogin = await fetch(`${BASE}/auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ username: 'alice', password: 'testpass1' }),
  });
  assert.equal(goodLogin.status, 200);
  const cookie = goodLogin.headers.get('set-cookie');
  assert.ok(cookie && cookie.includes('hermes_dash_session='));
  const loginJson = await goodLogin.json();
  assert.equal(loginJson.ok, true);
  assert.equal(loginJson.user, 'alice');

  const stateRes = await fetch(`${BASE}/api/state`, {
    headers: { Cookie: cookie.split(';')[0] },
  });
  assert.equal(stateRes.status, 200);
  const stateJson = await stateRes.json();
  assert.equal(stateJson.scene.mode, 'ambient');

  // WebSocket hydrates immediately with session cookie
  const firstMsg = await new Promise((resolve, reject) => {
    const ws = new WebSocket(`ws://127.0.0.1:${PORT}/ws`, {
      headers: { Cookie: cookie.split(';')[0] },
    });
    ws.once('message', (data) => {
      ws.close();
      resolve(JSON.parse(data.toString('utf8')));
    });
    ws.once('error', reject);
  });
  assert.equal(firstMsg.type, 'state:full');
  assert.equal(firstMsg.state.scene.mode, 'ambient');
});

test('MCP rejects anonymous and executes tools including reusable artifacts', async () => {
  const unauthMcp = await fetch(`${BASE}/mcp`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'tools/list', params: {} }),
  });
  assert.equal(unauthMcp.status, 401);

  const toolsResp = await mcpCall('tools/list', {});
  const names = toolsResp.result.tools.map((t) => t.name);
  for (const required of [
    'get_display_state',
    'show_content',
    'show_webpage',
    'show_html',
    'set_scene',
    'add_element',
    'update_element',
    'remove_element',
    'notify',
    'set_expression',
    'trigger_effect',
    'publish_data',
    'upload_asset',
    'restore_scene',
    'clear_display',
    'save_artifact',
    'search_artifacts',
    'get_artifact',
    'show_artifact',
    'delete_artifact',
    'capture_display_screenshot',
  ]) {
    assert.ok(names.includes(required), `Missing tool: ${required}`);
  }

  // Save, search, get, and show an artifact
  const saveRes = await mcpCall('tools/call', {
    name: 'save_artifact',
    arguments: {
      slug: 'test-weather-card',
      name: 'Test Weather Card',
      description: 'Shows current weather',
      kind: 'html',
      tags: ['weather', 'home'],
      html: '<div id="w">Sunny</div>',
      css: '#w { font-size: 48px; }',
      js: 'window.addEventListener("hermes:data", e => { document.getElementById("w").textContent = e.detail.temp || "Sunny"; });',
      dataKeys: ['temp'],
      defaultData: { temp: '72°F' },
    },
  });
  assert.equal(saveRes.result.isError, undefined);

  const searchRes = await mcpCall('tools/call', {
    name: 'search_artifacts',
    arguments: { query: 'weather' },
  });
  const searchPayload = JSON.parse(searchRes.result.content[0].text);
  assert.ok(searchPayload.count >= 1);
  assert.ok(searchPayload.artifacts.some((a) => a.slug === 'test-weather-card'));

  const showRes = await mcpCall('tools/call', {
    name: 'show_artifact',
    arguments: { slug: 'test-weather-card', data: { temp: '68°F' } },
  });
  const showPayload = JSON.parse(showRes.result.content[0].text);
  assert.equal(showPayload.ok, true);
  assert.equal(showPayload.slug, 'test-weather-card');

  const stateRes = await mcpCall('tools/call', {
    name: 'get_display_state',
    arguments: { includeDataValues: true },
  });
  const statePayload = JSON.parse(stateRes.result.content[0].text);
  assert.equal(statePayload.data.temp, '68°F');
  assert.equal(statePayload.scene.elements[0].type, 'html');
});

test('reserved tiles fill in place and reject obsolete replies', async () => {
  const call = async (name, args) => (await mcpCall('tools/call', { name, arguments: args })).result;
  const tile = { slot: 'hero', slug: 'live-svg-canvas', colSpan: 2, rowSpan: 1 };
  const create = async () => JSON.parse((await call('set_panel', {
    columns: 2, rows: 1, panels: [{ ...tile, deferred: true, data: { prompt: "Private drawing request" } }],
  })).content[0].text);
  const old = await create();
  const pending = JSON.parse((await call('get_display_state', {})).content[0].text).scene.elements[0].props;
  assert.equal(pending.loadingCategory, 'Illustration');
  assert.equal(pending.loadingLabel, 'Drawing the image…');
  assert.deepEqual(old.loadingSlots, ['hero']);
  const board = await create();
  const fill = expectedSceneId => call('update_panel_slot', {
    expectedSceneId, slot: 'hero', slug: tile.slug, data: { svg: '<svg viewBox="0 0 2 1"></svg>' },
  });
  assert.equal((await fill(old.sceneId)).isError, true);
  assert.equal((await fill(board.sceneId)).isError, undefined);
  const state = JSON.parse((await call('get_display_state', {})).content[0].text);
  assert.equal(state.scene.elements.length, 1);
  assert.equal(state.scene.elements[0].layout.colSpan, 2);
  assert.ok(!state.scene.elements[0].props.loading);
});

test('stale update_panel_slot cannot append an extra tile to a full board', async () => {
  const call = async (name, args) => (await mcpCall('tools/call', { name, arguments: args })).result;
  await call('set_panel', {
    columns: 6, rows: 4,
    panels: [{ slot: 't1', slug: 'hermes-answer-tile', colSpan: 6, rowSpan: 4, data: { title: 'Full', summary: 'Complete' } }],
  });
  const stale = await call('update_panel_slot', {
    slot: 't8', slug: 'entry-lock-timeline', data: { entries: [] },
  });
  assert.equal(stale.isError, true);
  assert.match(stale.content[0].text, /board is full|Board replaced/i);
  const state = JSON.parse((await call('get_display_state', {})).content[0].text);
  assert.equal(state.scene.elements.length, 1);
});

test('MCP views deduplicate refreshes, retry failures and ignore replaced slots', async () => {
  process.env.AUTH_TOKEN = MCP_TOKEN;
  process.env.VIEWER_USERS = 'test:test';
  process.env.DATA_DIR = tmpData;
  const { refreshVisibleViews } = await import('../src/oliver-mcp-views.js');
  const slot = id => ({ id, props: {
    artifactSlug: 'mcp-music-assistant-live',
    instanceData: { view: 'queue', mcpView: { updatedAt: 'first' } },
  } });
  const scene = { id: 'board', elements: [slot('a'), slot('b')] };
  const store = {
    state: { scene },
    patchElementIfScene(sceneId, id, patch) {
      assert.equal(sceneId, scene.id);
      Object.assign(scene.elements.find(e => e.id === id).props, patch.props);
    },
  };
  let calls = 0;
  await refreshVisibleViews(store, 'music_assistant', async () => {
    calls++;
    throw new Error('offline');
  });
  assert.equal(calls, 1);
  assert.ok(scene.elements.every(e => e.props.refreshFailed && e.props.instanceData.mcpView.updatedAt === 'first'));
  await refreshVisibleViews(store, 'music_assistant', async () => {
    await Promise.resolve(); // Both slots have started waiting on the same request.
    scene.elements[1] = slot('b');
    return { updatedAt: 'second' };
  });
  assert.equal(scene.elements[0].props.instanceData.mcpView.updatedAt, 'second');
  assert.equal(scene.elements[0].props.refreshFailed, false);
  assert.equal(scene.elements[1].props.instanceData.mcpView.updatedAt, 'first');
});

test('visible viewers receive batched deltas, hidden sockets resume with current state', async () => {
  const login = await fetch(BASE + '/auth/login', {
    method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ username: 'alice', password: 'testpass1' }),
  });
  const ws = new WebSocket('ws://127.0.0.1:' + PORT + '/ws', {
    headers: { Cookie: login.headers.get('set-cookie').split(';')[0] },
  });
  const messages = [];
  ws.on('message', raw => messages.push(JSON.parse(raw)));
  const count = async () => (await (await fetch(BASE + '/health')).json()).connectedClients;
  const announce = visible => {
    ws.send(JSON.stringify({ type: 'viewer', visible, deltas: true }));
    // Ordering barrier on the same socket.
    ws.send(JSON.stringify({ type: 'ping' }));
    return new Promise(resolve => {
      function onMessage(raw) {
        if (JSON.parse(raw).type !== 'pong') return;
        ws.off('message', onMessage);
        resolve();
      }
      ws.on('message', onMessage);
    });
  };
  const publish = value => mcpCall('tools/call', { name: 'publish_data', arguments: { key: 'visits', value } });
  try {
    await new Promise(resolve => ws.once('message', resolve));
    assert.equal(await count(), 0);
    await announce(true);
    assert.equal(await count(), 1);
    await publish(10);
    await publish(11);
    await new Promise(resolve => setTimeout(resolve, 150));
    const batches = () => messages.filter(m => m.type === 'live:update');
    assert.equal(batches().length, 1);
    assert.deepEqual(batches()[0].changed, { visits: 11 });
    assert.ok(!batches()[0].data);
    await publish(11);
    await new Promise(resolve => setTimeout(resolve, 120));
    assert.equal(batches().length, 1);
    await announce(false);
    assert.equal(await count(), 0);
    await publish(12);
    await announce(true);
    assert.equal(messages.filter(m => m.type === 'state:full').at(-1).state.data.visits, 12);
  } finally { ws.close(); }
});

test('latest JEV endpoint keeps only the most recent run and serves the formatted page', async () => {
  const auth = { Authorization: `Bearer ${MCP_TOKEN}`, 'Content-Type': 'application/json' };
  assert.equal((await fetch(BASE + '/api/jev/latest')).status, 401);

  const first = await fetch(BASE + '/api/jev/latest', {
    method: 'POST', headers: auth,
    body: JSON.stringify({ query: 'first query', source: 'preview', plan: { palette: 'metro', mosaicSlots: [] } }),
  });
  assert.equal(first.status, 200);
  const second = await fetch(BASE + '/api/jev/latest', {
    method: 'POST', headers: auth,
    body: JSON.stringify({ query: 'second query', source: 'preview', plan: { palette: 'obsidian', primaryIntent: 'status_monitor', mosaicSlots: [] } }),
  });
  assert.equal(second.status, 200);
  const latestRes = await fetch(BASE + '/api/jev/latest', { headers: auth });
  assert.equal(latestRes.status, 200);
  const latest = await latestRes.json();
  assert.equal(latest.ok, true);
  assert.equal(latest.latest.query, 'second query');
  assert.equal(latest.latest.plan.palette, 'obsidian');
  assert.ok(latest.latest.receivedAt);
  assert.ok(!JSON.stringify(latest).includes('first query'));

  const page = await fetch(BASE + '/jev', { headers: { Authorization: `Bearer ${MCP_TOKEN}` } });
  assert.equal(page.status, 200);
  assert.match(await page.text(), /Latest JEV Response/);
});

test('chart validation rejects invalid shares and mismatched labels before updating the scene', async () => {
  for (const values of [[1], [-1, 3], [0, 0]]) {
    const res = await mcpCall('tools/call', { name: 'set_panel', arguments: {
      columns: 1, rows: 1, panels: [{ slot: 'a', slug: 'chart-donut', data: { labels: ['A', 'B'], values } }],
    } });
    assert.equal(res.result.isError, true);
    assert.match(res.result.content[0].text, /nonnegative|matching labels/);
  }
});
