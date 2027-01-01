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
