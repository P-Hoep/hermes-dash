import {createServer} from 'node:http';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '../..');
const SERVER_DIR = path.resolve(__dirname, '..');
const OUT_DIR = path.join(ROOT, 'private/thinking-tests');
fs.mkdirSync(OUT_DIR, { recursive: true });

let chromium;
try {
  chromium = (await import('/Users/patrickhoepner/.npm/_npx/9833c18b2d85bc59/node_modules/playwright/index.mjs')).chromium;
} catch {
  chromium = (await import('playwright-core')).chromium;
}

const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'hermes-thinking-test-'));
const token = 'test-thinking-token';
const port = 18481;
const baseUrl = `http://127.0.0.1:${port}`;

let releaseAnswer;
const hermes = createServer((req,res)=>{
  req.resume();
  releaseAnswer=()=>res.end(JSON.stringify({choices:[{message:{content:'done'}}]}));
});
await new Promise(resolve=>hermes.listen(0,'127.0.0.1',resolve));
const serverProc = spawn(process.execPath, ['src/index.js'], {
  cwd: SERVER_DIR,
  env: { ...process.env, HERMES_API_KEY:'test', HERMES_API_URL:'http://127.0.0.1:'+hermes.address().port, PORT: String(port), DATA_DIR: tmpDir, AUTH_TOKEN: token, VIEWER_USERS: 'tester:testpass1', PUBLIC_BASE_URL: baseUrl },
  stdio: ['ignore', 'pipe', 'pipe'],
});
serverProc.stderr.on('data', d => { const s = d.toString().trim(); if (s) console.error('[server]', s); });

for (let i = 0; i < 60; i++) {
  try { if ((await fetch(`${baseUrl}/health`)).ok) break; } catch {}
  await new Promise(r => setTimeout(r, 100));
}

const loginRes = await fetch(`${baseUrl}/auth/login`, {
  method: 'POST',
  headers: { 'Content-Type': 'application/json' },
  body: JSON.stringify({ username: 'tester', password: 'testpass1' }),
});
assert.equal(loginRes.status, 200);
const [cookieName, cookieVal] = (loginRes.headers.get('set-cookie') || '').split(';')[0].split('=');

async function mcpTool(name, args = {}) {
  const res = await fetch(`${baseUrl}/mcp`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json', Accept: 'application/json, text/event-stream' },
    body: JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'tools/call', params: { name, arguments: args } }),
  });
  const txt = await res.text();
  const dataLine = txt.split(/\r?\n/).filter(l => l.startsWith('data:')).map(l => l.slice(5).trim()).pop();
  const parsed = JSON.parse(dataLine || txt);
  if (parsed.error || parsed.result?.isError) throw new Error(parsed.error?.message || parsed.result?.content?.[0]?.text);
  return JSON.parse(parsed.result.content[0].text);
}

const THINKING_SLUGS = [
  'live-cellular-automata',
  'live-psychedelic-pixel',
  'thinking-night-drive',
  'thinking-crane-valley',
  'thinking-moon-jellies',
  'thinking-event-horizon',
  'thinking-prism-knot',
  'thinking-synapse',
  'thinking-edge-runner',
  'thinking-chromatic-tide',
  'thinking-warp-flight',
  'thinking-flat-trace',
  'thinking-pixel-julia',
  'thinking-switchboard',
  'thinking-regatta',
  'thinking-paper-tunnel',
];

const browser = await chromium.launch();
try {
  const ctx = await browser.newContext();
  await ctx.addCookies([{ name: cookieName, value: cookieVal, url: baseUrl }]);
  const page = await ctx.newPage();
  await page.setViewportSize({ width: 1920, height: 1080 });
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));

  await page.goto(baseUrl + '/', { waitUntil: 'domcontentloaded' });
  await page.waitForSelector('#settings-btn');

  // Include both wide and compact tiles in the same mosaic.
  await mcpTool('set_panel', {
    columns: 4, rows: 4, gap: 8, padding: 0,
    panels: THINKING_SLUGS.map((slug,i) => ({
      slug, slot: 't'+i, colSpan: 1, rowSpan: 1,
      data: i === 0 ? {rule:'life',palette:'cyan'} : i === 1 ? {mode:'plasma'} : {},
    })),
  });
  await page.waitForTimeout(800);
  const shells = page.locator('.el-shell');
  assert.equal(await shells.count(), THINKING_SLUGS.length);
  for (let i = 0; i < THINKING_SLUGS.length; i++) {
    assert.equal(await shells.nth(i).locator('iframe').count(), 0, `Thinking tile ${THINKING_SLUGS[i]} should render natively without an iframe`);
    assert.equal(await shells.nth(i).locator('canvas').count(), 1, `Thinking tile ${THINKING_SLUGS[i]} missing native canvas`);
    const txt = await shells.nth(i).evaluate(t => (t.innerText || '').trim());
    assert.equal(txt, '', `Thinking tile ${THINKING_SLUGS[i]} rendered unexpected text: "${txt}"`);
  }
  // Confirm each scene is painted and actually advances natively.
  const frames = () => Promise.all(Array.from({length:THINKING_SLUGS.length-2}, (_,i) =>
    shells.nth(i+2).locator('canvas').evaluate(canvas => canvas.toDataURL())));
  const first = await frames();
  await page.waitForTimeout(650);
  const second = await frames();
  first.forEach((img,i) => assert.ok(img.length > 1000 && img !== second[i], THINKING_SLUGS[i]));
  await page.screenshot({ path: path.join(OUT_DIR, 'all-16-thinking-tiles.png') });
  console.log('✓ All 16 thinking tiles rendered cleanly with zero headings/text');

  // 2. Test loading tile shows active thinkingTile (default Conway), then hot-swaps when changed in Settings -> Thinking tab, then replaces when populated!
  const resScene = await mcpTool('set_panel', {
    columns: 6,
    rows: 4,
    gap: 8,
    padding: 0,
    panels: [
      { slot: 'wait1', slug: 'chart-bar', colSpan: 3, rowSpan: 4, deferred: true, data: {} },
      { slot: 'ok1', slug: 'live-digital-clock', colSpan: 3, rowSpan: 4, data: { clockLabel: 'LOCAL TIME' } },
    ],
  });
  await page.waitForTimeout(500);
  const waitShell = page.locator('.el-shell[data-el-id="slot_wait1"]');
  assert.equal(await waitShell.getAttribute('data-loading-life'), 'live-cellular-automata', 'Loading slot should default to live-cellular-automata');
  assert.equal(await waitShell.locator('iframe').count(), 0, 'Loading slot should render native canvas without an iframe');
  assert.equal(await waitShell.locator('canvas').count(), 1, 'Loading slot should show native thinking canvas');
  await page.screenshot({ path: path.join(OUT_DIR, 'loading-conway.png') });

  // Open Settings -> Thinking tab, verify all 16 options appear, switch to thinking-moon-jellies!
  await page.click('#settings-btn');
  await page.click('.hd-tab[data-tab="thinking"]');
  await page.waitForSelector('#thinking-list .hd-tile-row');
  await page.waitForTimeout(700);
  const optSlugs = await page.locator('#thinking-list .hd-tile-row').evaluateAll(rows => rows.map(r => r.dataset.thinkingSlug));
  for (const s of THINKING_SLUGS) assert.ok(optSlugs.includes(s), `Missing thinking option in UI: ${s}`);
  await page.screenshot({ path: path.join(OUT_DIR, 'settings-thinking-tab.png') });

  const previews = page.locator('#thinking-list').getByRole('button',{name:'Preview'});
  assert.equal(await previews.count(),THINKING_SLUGS.length);
  const writes=[];
  const track = r => { if (r.method()==='PUT' && r.url().endsWith('/api/settings')) writes.push(r.url()); };
  page.on('request',track);
  for (const slug of THINKING_SLUGS) {
    const row=page.locator('[data-thinking-slug="'+slug+'"]');
    await row.getByRole('button',{name:'Preview'}).click();
    await page.frameLocator('#thinking-preview-stage iframe').locator('canvas').waitFor();
    assert.equal(await page.textContent('#thinking-preview-title'),await row.locator('.hd-tile-name').textContent());
    assert.equal(await page.locator('#thinking-list .is-selected').getAttribute('data-thinking-slug'),'live-cellular-automata');
    assert.equal(await waitShell.getAttribute('data-loading-life'),'live-cellular-automata');
  }
  page.off('request',track);
  assert.deepEqual(writes,[]);
  await page.screenshot({path:path.join(OUT_DIR,'preview-only.png')});
  console.log('✓ All 16 previews rendered without changing settings or the live loader');

  await page.click('#thinking-list .hd-tile-row[data-thinking-slug="thinking-moon-jellies"] .hd-toggle');
  await page.waitForTimeout(500);
  await page.click('#settings-close');
  await page.waitForTimeout(400);
  assert.equal(await waitShell.getAttribute('data-loading-life'), 'thinking-moon-jellies', 'Loading slot should hot-swap live to thinking-moon-jellies!');
  await page.screenshot({ path: path.join(OUT_DIR, 'loading-moon-jellies.png') });

  // Exercise user settings, a same-slug update, and local palette overrides.
  await page.click('#settings-btn');
  await page.click('.hd-tab[data-tab="thinking"]');
  await page.locator('[data-thinking-slug="thinking-warp-flight"]').getByRole('button',{name:'Tune'}).click();
  await page.waitForSelector('#thinking-count');
  await page.selectOption('#thinking-count','750');
  await page.selectOption('#thinking-speed','150');
  await page.selectOption('#thinking-scheme','ember');
  await page.screenshot({path:path.join(OUT_DIR,'warp-options.png')});
  await page.click('#thinking-save');
  await page.waitForSelector('[data-thinking-slug="thinking-warp-flight"] .is-on');
  const starCanvas=waitShell.locator('canvas');
  const background=()=>starCanvas.evaluate(cv=>Array.from(cv.getContext('2d').getImageData(0,0,1,1).data).slice(0,3));
  await page.waitForTimeout(350);
  assert.deepEqual(await background(),[36,12,33]);
  assert.equal(await page.inputValue('#thinking-count'),'750');
  await page.selectOption('#thinking-scheme','theme');
  await page.click('#thinking-save');
  await page.waitForTimeout(400);
  await page.click('.hd-tab[data-tab="local"]');
  await page.selectOption('#local-palette-select','forest');
  await page.waitForTimeout(400);
  assert.deepEqual(await background(),[7,18,13]);
  await page.click('#settings-close');
  await page.screenshot({path:path.join(OUT_DIR,'warp-forest.png')});
  console.log('✓ Saved starfield controls and live local theme override');

  // Now populate the reserved slot -> verify it replaces the thinking tile cleanly!
  await mcpTool('update_panel_slot', {
    expectedSceneId: resScene.sceneId,
    slot: 'wait1',
    slug: 'chart-bar',
    data: { title: 'READY', labels: ['Mon', 'Tue'], values: [12, 18] },
  });
  await page.waitForTimeout(600);
  assert.equal(await waitShell.getAttribute('data-loading-life'), null, 'Populated slot should no longer be in loading state');
  const loadedTxt = await waitShell.frameLocator('iframe').locator('body').evaluate(b => (b.innerText || '').trim());
  assert.match(loadedTxt, /READY/i);
  console.log('✓ Settings -> Thinking tab hot-swapped live loading tile (Conway -> Moon Jellies) and replaced cleanly on load');

  // Reset thinkingTile back to default Conway's Game of Life
  await page.evaluate(() => fetch('/api/settings', { method: 'PUT', credentials: 'same-origin', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ thinkingTile: 'live-cellular-automata' }) }));

  // 3. Test Router LAN flip card shows ALL 18 devices (not sliced to 6!)
  const fakeDevices = Array.from({ length: 18 }, (_, i) => ({
    name: `device-${String(i + 1).padStart(2, '0')}.lan`,
    ip: `192.168.1.${10 + i}`,
  }));
  await mcpTool('publish_data', {
    key: 'mcp_router',
    value: {
      wanStatus: 'ONLINE',
      uptime: '12 days',
      loadAvg: '0.21',
      ramPercent: 48,
      clients: fakeDevices.length,
      vpnStatus: 'Server Up',
      devices: fakeDevices,
      updatedAt: new Date().toISOString(),
    },
  });
  await mcpTool('set_panel', {
    columns: 2,
    rows: 1,
    gap: 8,
    padding: 0,
    panels: [
      { slot: 'r1', slug: 'mcp-router-live', colSpan: 2, rowSpan: 1, data: {} },
    ],
  });
  await page.waitForTimeout(600);
  const routerFrame = page.locator('.el-shell[data-el-id="slot_r1"]').frameLocator('iframe');
  const devCount = await routerFrame.locator('#rows .row').count();
  assert.equal(devCount, 18, `Router flip card should render all 18 devices, got ${devCount}`);
  const devBadge = await routerFrame.locator('#devcnt').textContent();
  assert.equal(devBadge, '18 ONLINE');
  // Flip back face manually in DOM to capture visual verification of the full LAN device list
  await routerFrame.locator('#flip').evaluate(el => el.classList.add('flipped'));
  await page.waitForTimeout(950);
  await page.screenshot({ path: path.join(OUT_DIR, 'router-lan-18-devices.png') });
  console.log('✓ Router LAN flip card rendered all 18 devices with auto-scroll ready');

  // 4. Test hermes-answer-tile across summary, summary+bullets flip, and bullets-only modes
  await mcpTool('set_panel', {
    columns: 6,
    rows: 4,
    gap: 8,
    padding: 0,
    panels: [
      {
        slot: 'a1',
        slug: 'hermes-answer-tile',
        colSpan: 3,
        rowSpan: 2,
        data: {
          title: 'POUR-OVER RATIO',
          badge: 'SUMMARY',
          summary: 'Use a 1:16 coffee-to-water ratio (20g medium-fine coffee to 320g water at 200°F) for a clean, balanced cup.',
          bullets: ['Bloom with 45g water for 45 seconds', 'Finish pouring around 2:45–3:15', 'Grind finer if sour, coarser if bitter'],
          footer: 'Hermes Answer',
          color: 'blue',
        },
      },
      {
        slot: 'a2',
        slug: 'hermes-answer-tile',
        colSpan: 3,
        rowSpan: 2,
        data: {
          title: 'TCP VS UDP',
          badge: 'KEY POINTS',
          bullets: ['TCP guarantees ordered delivery with handshakes', 'UDP skips handshakes for lower latency streaming', 'Use TCP for HTTP/SSH, UDP for DNS/games/VoIP'],
          footer: 'Networking',
          color: 'teal',
        },
      },
      {
        slot: 'a3',
        slug: 'hermes-answer-tile',
        colSpan: 4,
        rowSpan: 2,
        data: {
          title: 'DIRECT TEXT RESPONSE',
          text: 'Hermes can set a short summary right on the dashboard without triggering any secondary server LLM call.',
          color: 'indigo',
        },
      },
      {
        slot: 'a4',
        slug: 'hermes-answer-tile',
        colSpan: 2,
        rowSpan: 2,
        data: {
          title: 'QUICK TIP',
          summary: 'Press Enter on any tile to expand it full screen.',
          color: 'emerald',
        },
      },
    ],
  });
  await page.waitForTimeout(600);
  const a1Frame = page.locator('.el-shell[data-el-id="slot_a1"]').frameLocator('iframe');
  assert.match(await a1Frame.locator('#txt').textContent(), /1:16 coffee-to-water/i);
  assert.equal(await a1Frame.locator('#pg1').textContent(), '1 / 2');
  assert.equal(await a1Frame.locator('#back-list .ans-b').count(), 3);
  const a2Frame = page.locator('.el-shell[data-el-id="slot_a2"]').frameLocator('iframe');
  assert.equal(await a2Frame.locator('#front-list .ans-b').count(), 3);
  const a3Frame = page.locator('.el-shell[data-el-id="slot_a3"]').frameLocator('iframe');
  assert.match(await a3Frame.locator('#txt').textContent(), /secondary server LLM/i);
  await page.screenshot({ path: path.join(OUT_DIR, 'hermes-answer-tile.png') });
  console.log('✓ hermes-answer-tile rendered summary, bullets-only, alias text, and flip back cleanly');

  // A typed query and an older voice director must both use the saved animation.
  const screen = page.locator('#thinking-screen');
  const readCanvas = async () => {
    if (await screen.evaluate(el=>el.tagName==='svg')) {
      return screen.evaluate(svg=>({
        different:svg.querySelectorAll('path').length,
        hash:Array.from(svg.querySelectorAll('path'),p=>p.getCTM().a).join(',')
      }));
    }
    return screen.contentFrame().locator('canvas').evaluate(cv=>{
    const data=cv.getContext('2d').getImageData(0,0,cv.width,cv.height).data;
    let different=0, hash=0;
    for(let i=0;i<data.length;i+=116){
      if(data[i]!==data[0]) different++;
      hash=(hash*31+data[i])|0;
    }
    return {different,hash};
    });
  };
  for(const slug of THINKING_SLUGS){
    const response=await ctx.request.put(baseUrl+'/api/settings',{data:{thinkingTile:slug}});
    assert.ok(response.ok());
    await page.waitForTimeout(350);
    const idle=await readCanvas();
    assert.ok(idle.different>10,slug+' blank in standby');
    await page.waitForTimeout(250);
    assert.deepEqual(await readCanvas(),idle);
    if(slug==='thinking-switchboard'){
      await page.click('#ask-btn');
      await page.fill('#ask-input','Show the current time');
      await page.press('#ask-input','Enter');
    }else{
      await mcpTool('set_panel',{columns:1,rows:1,transient:true,panels:[{slot:'thinking_boot',slug:'live-cellular-automata',data:{}}]});
    }
    await screen.waitFor({state:'visible',timeout:4000});
    const snapshot=await (await ctx.request.get(baseUrl+'/api/state')).json();
    assert.equal(snapshot.scene.elements[0].props.artifactSlug,slug);
    await page.waitForTimeout(550);
    assert.notEqual((await readCanvas()).hash,idle.hash,slug+' motion');
    if(slug==='thinking-switchboard') releaseAnswer();
    else await mcpTool('restore_scene',{steps:1});
    await screen.waitFor({state:'hidden',timeout:4000});
    console.log('✓ Full-screen standby and motion',slug);
  }

  await ctx.request.put(baseUrl+'/api/settings',{data:{thinkingTile:'thinking-switchboard'}});
  for(let pass=0;pass<3;pass++){
    await mcpTool('set_panel',{columns:1,rows:1,transient:true,panels:[{slot:'thinking_boot',slug:'thinking-switchboard'}]});
    await screen.waitFor({state:'visible'});
    const a=await page.screenshot();
    await page.waitForTimeout(180);
    assert.notDeepEqual(await page.screenshot(),a);
    await mcpTool('set_panel',{columns:3,rows:2,panels:Array.from({length:6},(_,i)=>({
      slot:'pending'+i,slug:'chart-bar',data:{},deferred:true
    }))});
    const boxes=page.locator('.is-tile-loading > svg');
    await boxes.first().waitFor();
    assert.equal(await boxes.count(),6);
    assert.ok(await boxes.evaluateAll(nodes=>nodes.every(n=>getComputedStyle(n.parentElement).animationName==='none')));
    const first=await boxes.evaluateAll(nodes=>nodes.map(svg=>Array.from(svg.querySelectorAll('path'),p=>p.getCTM().a).join(',')));
    await page.waitForTimeout(220);
    assert.ok(await boxes.evaluateAll((nodes,prev)=>nodes.every((svg,i)=>Array.from(svg.querySelectorAll('path'),p=>p.getCTM().a).join(',')!==prev[i]), first));
  }
  await mcpTool('update_panel_slot',{slot:'pending1',slug:'chart-bar',data:{title:'Final',labels:['A','B'],values:[3,8]}});
  const result = page.locator('[data-el-id="slot_pending1"]');
  await result.frameLocator('iframe').locator('#heading').waitFor();
  await result.locator(':scope > svg').waitFor({state:'detached',timeout:1500});
  assert.equal(await result.frameLocator('iframe').locator('#heading').textContent(),'Final');
  console.log('✓ Three consecutive full-screen to six-slot Switchboard transitions');

  assert.equal(errors.length, 0, `Page errors: ${errors.join('; ')}`);
} finally {
  await browser.close();
  releaseAnswer?.(); hermes.close();
  serverProc.kill('SIGTERM');
  fs.rmSync(tmpDir, { recursive: true, force: true });
}
console.log('ALL THINKING + ROUTER LAN PLAYWRIGHT TESTS PASSED!');
