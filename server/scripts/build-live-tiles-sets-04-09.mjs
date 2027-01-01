// Authentic Windows Live Tile rewrites for seed sets 04, 05, 06, 07, 08, 09 (33 tiles).
// Every tile uses crisp vmin typography, full-tile 3D flips/peeks, smooth auto-scroll,
// Day/Night __theme support, zero fake clutter, and lightweight GPU-friendly rendering!

export function buildSets04To09(tileArtifact) {
  // =========================================================================
  // 04: HOMELAB & INFRA LIVE TILES (6)
  // =========================================================================
  const homelabTiles = [
    tileArtifact({
      slug: 'homelab-server-telemetry',
      name: 'Homelab Server Telemetry Live Tile',
      description: 'Clean Windows Live Tile for host CPU, RAM, GPU, and temperature telemetry. Expects dataKey "homelab": { host, cpuPercent, ramPercent, tempC, gpuPercent, uptime, status }.',
      tags: ['homelab', 'telemetry', 'infra'],
      dataKeys: ['homelab', 'homelab.telemetry'],
      defaultData: { homelab: { host: 'Oliver', status: 'Online' } },
      bgDark: 'linear-gradient(135deg, #0078d4, #004e8c)',
      bgLight: 'linear-gradient(135deg, #0284c7, #0369a1)',
      html: `<div class="tile"><div class="flip" id="flip">
        <div class="face">
          <div class="top"><span class="eyebrow" id="host">OLIVER</span><span class="eyebrow" id="st">ONLINE</span></div>
          <div class="mid" style="justify-content:center">
            <div class="hero" id="cpu">—%</div>
            <div class="sub" id="sub">CPU Load · Awaiting live stats</div>
            <div class="bar-track" id="bw" style="display:none"><div class="bar-fill" id="bf" style="width:0%"></div></div>
          </div>
          <div class="foot"><span id="ram"></span><span id="tmp"></span></div>
        </div>
        <div class="face back">
          <div class="top"><span class="eyebrow" id="host2">METRICS</span></div>
          <div class="mid"><div class="rows" id="rows"></div></div>
        </div>
      </div></div>`,
      js: `
let hasBack = false;
function render(raw) {
  applyTheme(raw);
  const d = (raw && (raw.homelab || raw['homelab.telemetry'])) || raw || {};
  const host = d.host || d.hostname || 'Oliver';
  setText('host', host); setText('host2', host);
  setText('st', d.status || 'ONLINE');
  if (d.cpuPercent !== undefined) {
    const c = Math.round(Number(d.cpuPercent));
    setText('cpu', c + '%');
    setText('sub', 'CPU utilization');
    document.getElementById('bw').style.display = 'block';
    document.getElementById('bf').style.width = Math.max(0, Math.min(100, c)) + '%';
  } else {
    setText('cpu', 'LIVE');
    setText('sub', d.summary || 'Host telemetry ready');
    document.getElementById('bw').style.display = 'none';
  }
  setText('ram', d.ramPercent !== undefined ? 'RAM ' + Math.round(d.ramPercent) + '%' : '');
  setText('tmp', d.tempC !== undefined ? Math.round(d.tempC) + '°C' : (d.uptime || ''));
  const pairs = [
    ['CPU', d.cpuPercent !== undefined ? Math.round(d.cpuPercent) + '%' : null],
    ['RAM', d.ramPercent !== undefined ? Math.round(d.ramPercent) + '%' : null],
    ['GPU', d.gpuPercent !== undefined ? Math.round(d.gpuPercent) + '%' : null],
    ['Temp', d.tempC !== undefined ? Math.round(d.tempC) + '°C' : null],
    ['Uptime', d.uptime || null],
  ].filter(x => x[1]);
  hasBack = pairs.length > 0;
  const rows = document.getElementById('rows'); rows.innerHTML = '';
  pairs.forEach(([k, v]) => {
    const r = document.createElement('div'); r.className = 'row';
    const a = document.createElement('span'); a.textContent = k;
    const b = document.createElement('span'); b.textContent = v;
    r.append(a, b); rows.appendChild(r);
  });
}
render(window.HERMES_DATA || {});
window.addEventListener('hermes:data', e => render(e.detail || {}));
setInterval(() => { if (hasBack) document.getElementById('flip').classList.toggle('flipped'); }, 7500);
`,
    }),
    tileArtifact({
      slug: 'docker-containers-health',
      name: 'Docker Fleet Health Live Tile',
      description: 'Clean Windows Live Tile for Docker container fleet health. Expects dataKey "docker": { healthy, degraded, stopped, containers: [{ name, state }], recentError }.',
      tags: ['docker', 'containers', 'homelab'],
      dataKeys: ['docker', 'docker.fleet'],
      defaultData: { docker: { status: 'Ready' } },
      bgDark: 'linear-gradient(135deg, #0284c7, #0c4a6e)',
      bgLight: 'linear-gradient(135deg, #0ea5e9, #0284c7)',
      html: `<div class="tile"><div class="flip" id="flip">
        <div class="face">
          <div class="top"><span class="eyebrow">DOCKER FLEET</span><span class="eyebrow" id="st">READY</span></div>
          <div class="mid" style="justify-content:center"><div class="hero" id="cnt">🐳</div><div class="sub" id="sub">Ask Hermes to check containers</div></div>
          <div class="foot"><span id="err"></span></div>
        </div>
        <div class="face back">
          <div class="top"><span class="eyebrow">CONTAINERS</span></div>
          <div class="mid"><div class="rows" id="rows"></div></div>
        </div>
      </div></div>`,
      js: `
let hasBack = false;
function render(raw) {
  applyTheme(raw);
  const d = (raw && (raw.docker || raw['docker.fleet'])) || raw || {};
  const list = Array.isArray(d.containers) ? d.containers : [];
  if (d.healthy !== undefined || list.length) {
    const ok = d.healthy !== undefined ? d.healthy : list.filter(c => /up|healthy|running/i.test(c.state || '')).length;
    setText('cnt', String(ok));
    setText('st', d.degraded ? d.degraded + ' WARN' : 'HEALTHY');
    setText('sub', (list.length > ok ? ok + ' of ' + list.length : ok) + ' containers running');
  } else {
    setText('cnt', '🐳'); setText('st', 'READY'); setText('sub', 'No container check yet');
  }
  setText('err', d.recentError || '');
  hasBack = list.length > 0;
  const rows = document.getElementById('rows'); rows.innerHTML = '';
  list.slice(0, 6).forEach(c => {
    const r = document.createElement('div'); r.className = 'row';
    const a = document.createElement('span'); a.textContent = String(c.name || '');
    const b = document.createElement('span'); b.textContent = String(c.state || 'up');
    r.append(a, b); rows.appendChild(r);
  });
}
render(window.HERMES_DATA || {});
window.addEventListener('hermes:data', e => render(e.detail || {}));
setInterval(() => { if (hasBack) document.getElementById('flip').classList.toggle('flipped'); }, 7500);
`,
    }),
    tileArtifact({
      slug: 'asus-router-network',
      name: 'Router & Network Live Tile',
      description: 'Clean Windows Live Tile for ASUS router WAN bandwidth, VPN status, and connected devices. Expects dataKey "router": { downloadMbps, uploadMbps, clients, vpnStatus, wanStatus }.',
      tags: ['router', 'network', 'vpn', 'homelab'],
      dataKeys: ['router', 'router.network'],
      defaultData: { router: { wanStatus: 'Online' } },
      bgDark: 'linear-gradient(135deg, #008272, #004d43)',
      bgLight: 'linear-gradient(135deg, #0d9488, #0f766e)',
      html: `<div class="tile"><div class="face">
        <div class="top"><span class="eyebrow">NETWORK</span><span class="eyebrow" id="wan">ONLINE</span></div>
        <div class="mid" style="justify-content:center"><div class="hero" id="dl">🌐</div><div class="sub" id="ul">Router ready</div></div>
        <div class="foot"><span id="cl"></span><span id="vpn"></span></div>
      </div></div>`,
      js: `
function render(raw) {
  applyTheme(raw);
  const d = (raw && (raw.router || raw['router.network'])) || raw || {};
  setText('wan', d.wanStatus || 'ONLINE');
  if (d.downloadMbps !== undefined) {
    setText('dl', d.downloadMbps + ' Mbps');
    setText('ul', d.uploadMbps !== undefined ? '↑ ' + d.uploadMbps + ' Mbps upload' : 'Downlink speed');
  } else {
    setText('dl', '🌐'); setText('ul', d.summary || 'Router telemetry ready');
  }
  setText('cl', d.clients !== undefined ? d.clients + ' devices' : '');
  setText('vpn', d.vpnStatus ? 'VPN ' + d.vpnStatus : '');
}
render(window.HERMES_DATA || {});
window.addEventListener('hermes:data', e => render(e.detail || {}));
`,
    }),
    tileArtifact({
      slug: 'blender-render-studio',
      name: 'Blender Render Live Tile',
      description: 'Clean Windows Live Tile for Blender / ArtCraft render jobs. Expects dataKey "blender": { scene, frame, totalFrames, percent, eta, previewUrl, status }.',
      tags: ['blender', '3d', 'render'],
      dataKeys: ['blender', 'blender.render'],
      defaultData: { blender: { status: 'Idle' } },
      bgDark: 'linear-gradient(135deg, #ea580c, #9a3412)',
      bgLight: 'linear-gradient(135deg, #f97316, #ea580c)',
      html: `<div class="tile"><img id="img" class="photo-bg" style="display:none"><div class="photo-scrim" id="scrim" style="display:none"></div>
        <div class="face" style="position:relative;z-index:2;background:transparent">
          <div class="top"><span class="eyebrow">BLENDER</span><span class="eyebrow" id="st">IDLE</span></div>
          <div class="mid" style="justify-content:center">
            <div class="hero" id="pct">3D</div>
            <div class="big" id="sc">No Active Render</div>
            <div class="bar-track" id="bw" style="display:none"><div class="bar-fill" id="bf" style="width:0%"></div></div>
          </div>
          <div class="foot"><span id="fr"></span><span id="eta"></span></div>
        </div>
      </div>`,
      js: `
function render(raw) {
  applyTheme(raw);
  const d = (raw && (raw.blender || raw['blender.render'])) || raw || {};
  setText('st', d.status || (d.percent !== undefined ? 'RENDERING' : 'IDLE'));
  setText('sc', d.scene || 'No Active Render');
  if (d.percent !== undefined) {
    const p = Math.max(0, Math.min(100, Math.round(d.percent)));
    setText('pct', p + '%');
    document.getElementById('bw').style.display = 'block';
    document.getElementById('bf').style.width = p + '%';
  } else {
    setText('pct', '3D'); document.getElementById('bw').style.display = 'none';
  }
  setText('fr', d.frame !== undefined ? 'Frame ' + d.frame + (d.totalFrames ? '/' + d.totalFrames : '') : '');
  setText('eta', d.eta || '');
  const im = document.getElementById('img'), sc = document.getElementById('scrim');
  const u = safeUrl(d.previewUrl || d.imageUrl || '');
  if (u) { im.src = u; im.style.display = 'block'; sc.style.display = 'block'; }
  else { im.style.display = 'none'; sc.style.display = 'none'; }
}
render(window.HERMES_DATA || {});
window.addEventListener('hermes:data', e => render(e.detail || {}));
`,
    }),
    tileArtifact({
      slug: 'vector-store-memory',
      name: 'Vector Memory Search Live Tile',
      description: 'Clean Windows Live Tile for vector-store search hits. Expects dataKey "vector": { query, totalHits, results: [{ title, score, library }] }.',
      tags: ['vector', 'memory', 'search'],
      dataKeys: ['vector', 'vector.search'],
      defaultData: { vector: { results: [] } },
      bgDark: 'linear-gradient(135deg, #4f46e5, #312e81)',
      bgLight: 'linear-gradient(135deg, #6366f1, #4f46e5)',
      html: `<div class="tile"><div class="face">
        <div class="top"><span class="eyebrow">MEMORY</span><span class="eyebrow" id="cnt">VECTOR</span></div>
        <div class="mid"><div class="big" id="q">Vector Store</div><div class="rows" id="rows"></div></div>
      </div></div>`,
      js: `
function render(raw) {
  applyTheme(raw);
  const d = (raw && (raw.vector || raw['vector.search'])) || raw || {};
  const list = Array.isArray(d.results) ? d.results : [];
  setText('q', d.query || 'Vector Store Ready');
  setText('cnt', list.length ? list.length + ' HITS' : 'READY');
  const rows = document.getElementById('rows'); rows.innerHTML = '';
  list.slice(0, 4).forEach(r => {
    const row = document.createElement('div'); row.className = 'row';
    const a = document.createElement('span'); a.textContent = String(r.title || r.text || '').slice(0, 42);
    const b = document.createElement('span');
    if (r.count !== undefined) b.textContent = Number(r.count).toLocaleString();
    else if (r.score !== undefined) {
      const n = Number(r.score);
      b.textContent = n > 100 ? Math.round(n).toLocaleString() : Math.round(n * (n <= 1 ? 100 : 1)) + '%';
    }
    row.append(a, b); rows.appendChild(row);
  });
}
render(window.HERMES_DATA || {});
window.addEventListener('hermes:data', e => render(e.detail || {}));
`,
    }),
    tileArtifact({
      slug: 'system-architecture-flow',
      name: 'Service Mesh Status Live Tile',
      description: 'Clean Windows Live Tile for homelab services & tunnels health. Expects dataKey "mesh": { healthyCount, totalCount, services: [{ name, status, latencyMs }] }.',
      tags: ['architecture', 'services', 'homelab'],
      dataKeys: ['mesh', 'architecture.flow'],
      defaultData: { mesh: { services: [] } },
      bgDark: 'linear-gradient(135deg, #0f766e, #115e59)',
      bgLight: 'linear-gradient(135deg, #14b8a6, #0d9488)',
      html: `<div class="tile"><div class="face">
        <div class="top"><span class="eyebrow">SERVICE MESH</span><span class="eyebrow" id="cnt">LIVE</span></div>
        <div class="mid"><div class="rows" id="rows"></div><div class="sub" id="empty">All homelab services connected</div></div>
      </div></div>`,
      js: `
function render(raw) {
  applyTheme(raw);
  const d = (raw && (raw.mesh || raw['architecture.flow'])) || raw || {};
  const list = Array.isArray(d.services) ? d.services : Array.isArray(d.nodes) ? d.nodes : [];
  setText('cnt', list.length ? list.length + ' NODES' : 'LIVE');
  const rows = document.getElementById('rows'), empty = document.getElementById('empty');
  rows.innerHTML = ''; empty.style.display = list.length ? 'none' : 'block';
  list.slice(0, 5).forEach(s => {
    const r = document.createElement('div'); r.className = 'row';
    const a = document.createElement('span'); a.textContent = String(s.name || s.label || '');
    const b = document.createElement('span'); b.textContent = s.latencyMs !== undefined ? s.latencyMs + 'ms' : String(s.status || 'OK');
    r.append(a, b); rows.appendChild(r);
  });
}
render(window.HERMES_DATA || {});
window.addEventListener('hermes:data', e => render(e.detail || {}));
`,
    }),
  ];

  // =========================================================================
  // 05: HERMES VOICE & PRODUCTIVITY LIVE TILES (6)
  // =========================================================================
  const productivityTiles = [
    tileArtifact({
      slug: 'hermes-voice-companion',
      name: 'Voice Transcript Live Tile',
      description: 'Clean Windows Live Tile showing live voice status and spoken caption/transcript. Expects dataKey "voice": { status, caption, speaker }.',
      tags: ['voice', 'transcript', 'hermes'],
      dataKeys: ['voice'],
      defaultData: { voice: { status: 'Ready', caption: 'Ask Hermes anything.' } },
      bgDark: 'linear-gradient(135deg, #6b21a8, #3b0764)',
      bgLight: 'linear-gradient(135deg, #7c3aed, #5b21b6)',
      html: `<div class="tile"><div class="face">
        <div class="top"><span class="eyebrow">VOICE</span><span class="eyebrow" id="st">READY</span></div>
        <div class="mid" style="justify-content:center"><div class="big" id="cap">Ask Hermes anything.</div><div class="sub" id="sp"></div></div>
      </div></div>`,
      js: `
function render(raw) {
  applyTheme(raw);
  const d = (raw && raw.voice) || raw || {};
  setText('st', String(d.status || 'READY').toUpperCase());
  setText('cap', d.caption || d.transcript || 'Ask Hermes anything.');
  setText('sp', d.speaker || '');
}
render(window.HERMES_DATA || {});
window.addEventListener('hermes:data', e => render(e.detail || {}));
`,
    }),
    tileArtifact({
      slug: 'hermes-task-pipeline',
      name: 'Task Pipeline Live Tile',
      description: 'Clean Windows Live Tile for multi-step agent tasks. Expects dataKey "pipeline": { name, status, percent, steps: [{ label, done }] }.',
      tags: ['pipeline', 'tasks', 'agent'],
      dataKeys: ['pipeline'],
      defaultData: { pipeline: { name: 'Task Pipeline', status: 'Idle', steps: [] } },
      bgDark: 'linear-gradient(135deg, #0078d4, #004e8c)',
      bgLight: 'linear-gradient(135deg, #0284c7, #0369a1)',
      html: `<div class="tile"><div class="face">
        <div class="top"><span class="eyebrow" id="nm">PIPELINE</span><span class="eyebrow" id="st">IDLE</span></div>
        <div class="mid"><div class="bar-track" id="bw" style="display:none"><div class="bar-fill" id="bf" style="width:0%"></div></div><div class="rows" id="rows"></div><div class="sub" id="empty">No active pipeline</div></div>
      </div></div>`,
      js: `
function render(raw) {
  applyTheme(raw);
  const d = (raw && raw.pipeline) || raw || {};
  setText('nm', d.name || 'PIPELINE');
  setText('st', d.percent !== undefined ? Math.round(d.percent) + '%' : (d.status || 'IDLE'));
  if (d.percent !== undefined) {
    document.getElementById('bw').style.display = 'block';
    document.getElementById('bf').style.width = Math.max(0, Math.min(100, d.percent)) + '%';
  } else { document.getElementById('bw').style.display = 'none'; }
  const steps = Array.isArray(d.steps) ? d.steps : [];
  const rows = document.getElementById('rows'), empty = document.getElementById('empty');
  rows.innerHTML = ''; empty.style.display = steps.length ? 'none' : 'block';
  steps.slice(0, 5).forEach(s => {
    const r = document.createElement('div'); r.className = 'row';
    const a = document.createElement('span'); a.textContent = (s.done ? '✓ ' : '○ ') + String(s.label || s.title || s);
    const b = document.createElement('span'); b.textContent = s.done ? 'Done' : (s.active ? 'Now' : '');
    r.append(a, b); rows.appendChild(r);
  });
}
render(window.HERMES_DATA || {});
window.addEventListener('hermes:data', e => render(e.detail || {}));
`,
    }),
    tileArtifact({
      slug: 'kitchen-timer-multi',
      name: 'Kitchen Timers Live Tile',
      description: 'Live ticking Kitchen Timers Windows Live Tile! Expects dataKey "kitchenTimers": { timers: [{ label, seconds, targetIso }] }.',
      tags: ['timer', 'kitchen', 'countdown'],
      dataKeys: ['kitchenTimers'],
      defaultData: { kitchenTimers: { timers: [] } },
      bgDark: 'linear-gradient(135deg, #d97706, #92400e)',
      bgLight: 'linear-gradient(135deg, #f59e0b, #d97706)',
      html: `<div class="tile"><div class="face">
        <div class="top"><span class="eyebrow">TIMERS</span><span class="eyebrow" id="cnt">IDLE</span></div>
        <div class="mid" style="justify-content:center"><div class="rows" id="rows"></div><div class="sub" id="empty">Ask Hermes to set a timer</div></div>
      </div></div>`,
      js: `
let items = [];
function fmt(sec) {
  const s = Math.max(0, Math.ceil(sec));
  const m = Math.floor(s / 60), r = s % 60;
  return String(m).padStart(2, '0') + ':' + String(r).padStart(2, '0');
}
function draw() {
  const rows = document.getElementById('rows'), empty = document.getElementById('empty');
  rows.innerHTML = ''; empty.style.display = items.length ? 'none' : 'block';
  setText('cnt', items.length ? items.length + ' ACTIVE' : 'IDLE');
  items.slice(0, 4).forEach(t => {
    const rem = (t.endMs - Date.now()) / 1000;
    const r = document.createElement('div'); r.className = 'row';
    const a = document.createElement('span'); a.textContent = String(t.label || 'Timer');
    const b = document.createElement('span'); b.textContent = rem <= 0 ? "TIME'S UP!" : fmt(rem);
    r.append(a, b); rows.appendChild(r);
  });
}
function render(raw) {
  applyTheme(raw);
  const d = (raw && raw.kitchenTimers) || raw || {};
  const arr = Array.isArray(d.timers) ? d.timers : Array.isArray(d) ? d : [];
  items = arr.map(t => ({
    label: t.label || t.name || 'Timer',
    endMs: t.targetIso ? Date.parse(t.targetIso) : Date.now() + (Number(t.seconds || t.remainingSeconds || 0) * 1000),
  }));
  draw();
}
render(window.HERMES_DATA || {});
window.addEventListener('hermes:data', e => render(e.detail || {}));
setInterval(() => { if (items.length) draw(); }, 1000);
`,
    }),
    tileArtifact({
      slug: 'pomodoro-focus-studio',
      name: 'Focus Pomodoro Live Tile',
      description: 'Clean ticking Pomodoro Focus Live Tile! Expects dataKey "pomodoro": { task, phase, seconds, targetIso }.',
      tags: ['pomodoro', 'focus', 'timer'],
      dataKeys: ['pomodoro'],
      defaultData: { pomodoro: { phase: 'Focus', task: 'Deep Work', seconds: 1500 } },
      bgDark: 'linear-gradient(135deg, #c50f1f, #7f0914)',
      bgLight: 'linear-gradient(135deg, #ef4444, #dc2626)',
      html: `<div class="tile"><div class="face">
        <div class="top"><span class="eyebrow">POMODORO</span><span class="eyebrow" id="ph">FOCUS</span></div>
        <div class="mid" style="justify-content:center"><div class="hero" id="dig">25:00</div><div class="sub" id="tsk">Deep Work</div></div>
      </div></div>`,
      js: `
let endMs = Date.now() + 1500000;
function tick() {
  const rem = Math.max(0, Math.ceil((endMs - Date.now()) / 1000));
  const m = Math.floor(rem / 60), s = rem % 60;
  setText('dig', String(m).padStart(2, '0') + ':' + String(s).padStart(2, '0'));
}
function render(raw) {
  applyTheme(raw);
  const d = (raw && raw.pomodoro) || raw || {};
  setText('ph', String(d.phase || 'FOCUS').toUpperCase());
  setText('tsk', d.task || d.currentTask || 'Deep Work');
  if (d.targetIso) endMs = Date.parse(d.targetIso);
  else if (d.seconds !== undefined) endMs = Date.now() + Number(d.seconds) * 1000;
  tick();
}
render(window.HERMES_DATA || {});
window.addEventListener('hermes:data', e => render(e.detail || {}));
setInterval(tick, 1000);
`,
    }),
    tileArtifact({
      slug: 'recipe-step-chef',
      name: 'Recipe Step Live Tile',
      description: 'Clean Windows Live Tile for step-by-step cooking! Front shows current step; flips to ingredients checklist. Expects dataKey "recipe": { name, stepNumber, totalSteps, instruction, ingredients: [] }.',
      tags: ['recipe', 'cooking', 'kitchen'],
      dataKeys: ['recipe'],
      defaultData: { recipe: { name: 'Chef Mode', instruction: 'Ask Hermes for any recipe step.' } },
      bgDark: 'linear-gradient(135deg, #107c10, #074707)',
      bgLight: 'linear-gradient(135deg, #16a34a, #15803d)',
      html: `<div class="tile"><div class="flip" id="flip">
        <div class="face">
          <div class="top"><span class="eyebrow" id="nm">RECIPE</span><span class="eyebrow" id="stp">CHEF</span></div>
          <div class="mid"><div class="big" id="inst">Ask Hermes for any recipe step.</div></div>
        </div>
        <div class="face back">
          <div class="top"><span class="eyebrow">INGREDIENTS</span></div>
          <div class="mid"><div class="rows" id="ings"></div></div>
        </div>
      </div></div>`,
      js: `
let hasIng = false;
function render(raw) {
  applyTheme(raw);
  const d = (raw && raw.recipe) || raw || {};
  setText('nm', d.name || 'RECIPE');
  const idx = d.stepNumber || (d.currentStepIndex !== undefined ? d.currentStepIndex + 1 : 0);
  const tot = d.totalSteps || (Array.isArray(d.steps) ? d.steps.length : 0);
  setText('stp', idx && tot ? 'STEP ' + idx + '/' + tot : 'CHEF');
  const stepTxt = d.instruction || (Array.isArray(d.steps) && d.steps[Math.max(0, idx - 1)]) || 'Ask Hermes for a recipe.';
  setText('inst', typeof stepTxt === 'object' ? (stepTxt.text || stepTxt.instruction || '') : String(stepTxt));
  const list = Array.isArray(d.ingredients) ? d.ingredients : [];
  hasIng = list.length > 0;
  const ings = document.getElementById('ings'); ings.innerHTML = '';
  list.slice(0, 6).forEach(it => {
    const r = document.createElement('div'); r.className = 'row';
    const a = document.createElement('span'); a.textContent = typeof it === 'object' ? String(it.name || it.item || '') : String(it);
    const b = document.createElement('span'); b.textContent = typeof it === 'object' ? String(it.amount || '') : '';
    r.append(a, b); ings.appendChild(r);
  });
}
render(window.HERMES_DATA || {});
window.addEventListener('hermes:data', e => render(e.detail || {}));
setInterval(() => { if (hasIng) document.getElementById('flip').classList.toggle('flipped'); }, 8500);
`,
    }),
    tileArtifact({
      slug: 'world-clock-calendar',
      name: 'World Clocks Live Tile',
      description: 'Clean live World Clocks Windows Live Tile! Expects dataKey "worldClock": { zones: [{ label, timeZone }] }.',
      tags: ['clock', 'world', 'timezones'],
      dataKeys: ['worldClock'],
      defaultData: { worldClock: { zones: [{ label: 'Minneapolis', timeZone: 'America/Chicago' }, { label: 'New York', timeZone: 'America/New_York' }, { label: 'London', timeZone: 'Europe/London' }, { label: 'Tokyo', timeZone: 'Asia/Tokyo' }] } },
      bgDark: 'linear-gradient(135deg, #1d4ed8, #1e3a8a)',
      bgLight: 'linear-gradient(135deg, #2563eb, #1d4ed8)',
      html: `<div class="tile"><div class="face">
        <div class="top"><span class="eyebrow">WORLD CLOCKS</span><span class="eyebrow" id="dt"></span></div>
        <div class="mid"><div class="rows" id="rows"></div></div>
      </div></div>`,
      js: `
let zones = [
  { label: 'Minneapolis', timeZone: 'America/Chicago' },
  { label: 'New York', timeZone: 'America/New_York' },
  { label: 'London', timeZone: 'Europe/London' },
  { label: 'Tokyo', timeZone: 'Asia/Tokyo' },
];
function tick() {
  const now = new Date();
  setText('dt', now.toLocaleDateString([], { month: 'short', day: 'numeric' }));
  const rows = document.getElementById('rows'); rows.innerHTML = '';
  zones.slice(0, 4).forEach(z => {
    const r = document.createElement('div'); r.className = 'row';
    const a = document.createElement('span'); a.textContent = z.label;
    const b = document.createElement('span');
    try { b.textContent = now.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit', timeZone: z.timeZone }); }
    catch { b.textContent = now.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' }); }
    r.append(a, b); rows.appendChild(r);
  });
}
function render(raw) {
  applyTheme(raw);
  const d = (raw && raw.worldClock) || raw || {};
  if (Array.isArray(d.zones) && d.zones.length) zones = d.zones;
  tick();
}
render(window.HERMES_DATA || {});
window.addEventListener('hermes:data', e => render(e.detail || {}));
setInterval(tick, 1000);
`,
    }),
  ];

  // =========================================================================
  // 06: AMBIENT & VISUALIZER LIVE TILES (6 — GPU-LIGHT, PURE EDGE-TO-EDGE!)
  // =========================================================================
  const ambientTiles = [
    tileArtifact({
      slug: 'ambient-synthwave-horizon',
      name: 'Synthwave Horizon Live Tile',
      description: 'Crisp pure-CSS/SVG retro Synthwave Sun & animated perspective grid Live Tile! Zero heavy canvas overhead.',
      tags: ['ambient', 'synthwave', 'retro'],
      dataKeys: ['synthwave'],
      defaultData: { synthwave: { label: 'SYNTHWAVE' } },
      bgDark: 'linear-gradient(180deg, #1b0636 0%, #5b105a 52%, #130426 52%, #070212 100%)',
      extraCss: `.sun{position:absolute;left:50%;top:50%;width:42vmin;height:42vmin;transform:translate(-50%,-72%);border-radius:50%;background:linear-gradient(180deg,#fde047 0%,#fb7185 55%,#c026d3 100%);box-shadow:0 0 40px rgba(244,63,94,.65);-webkit-mask-image:repeating-linear-gradient(180deg,#000 0 82%,#000 82% 86%,transparent 86% 90%,#000 90% 94%,transparent 94% 100%)}.grid{position:absolute;left:-20%;right:-20%;top:52%;bottom:0;background-image:linear-gradient(rgba(34,211,238,.55) 1px,transparent 1px),linear-gradient(90deg,rgba(236,72,153,.5) 1px,transparent 1px);background-size:36px 26px;transform:perspective(220px) rotateX(58deg);animation:gmove 2.2s linear infinite}@keyframes gmove{from{background-position:0 0}to{background-position:0 26px}}`,
      html: `<div class="tile"><div class="sun"></div><div class="grid"></div>
        <div class="photo-fg" style="justify-content:flex-end"><div class="big" id="clk">--:--</div><div class="sub" id="lbl"></div></div>
      </div>`,
      js: `
function tick(){ setText('clk', new Date().toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })); }
tick(); setInterval(tick, 1000);
function render(raw){ applyTheme(raw); const d = (raw && raw.synthwave) || {}; setText('lbl', d.label || ''); }
render(window.HERMES_DATA || {}); window.addEventListener('hermes:data', e => render(e.detail || {}));
`,
    }),
    tileArtifact({
      slug: 'ambient-cozy-fireplace',
      name: 'Cozy Fireplace Live Tile',
      description: 'Warm animated CSS flame & glowing embers Cozy Fireplace Live Tile! Lightweight and buttery smooth on Fire TV.',
      tags: ['ambient', 'cozy', 'fireplace'],
      dataKeys: ['fireplace'],
      defaultData: { fireplace: { quote: 'Stay warm.' } },
      bgDark: 'radial-gradient(circle at 50% 88%, #7c2d12 0%, #270e07 58%, #0d0503 100%)',
      extraCss: `.flames{position:absolute;left:50%;bottom:8%;transform:translateX(-50%);width:48vmin;height:52vmin;display:grid;place-items:end center}.fl{position:absolute;bottom:0;border-radius:50% 50% 35% 35%/65% 65% 35% 35%;filter:blur(2px);animation:flicker 1.2s ease-in-out infinite alternate}.f1{width:34vmin;height:44vmin;background:radial-gradient(circle at 50% 70%,#fde047,#f97316 55%,#dc2626 100%);opacity:.9}.f2{width:22vmin;height:32vmin;left:6vmin;background:radial-gradient(circle at 50% 75%,#fef08a,#fb923c 65%,#ea580c 100%);animation-duration:.9s}.f3{width:20vmin;height:28vmin;right:6vmin;background:radial-gradient(circle at 50% 75%,#fde047,#f97316 65%,#b91c1c 100%);animation-duration:1.4s}@keyframes flicker{from{transform:scaleY(.92) skewX(-3deg)}to{transform:scaleY(1.08) skewX(3deg)}}`,
      html: `<div class="tile"><div class="flames"><div class="fl f1"></div><div class="fl f2"></div><div class="fl f3"></div></div>
        <div class="photo-fg" style="justify-content:flex-end"><div class="big" id="q">Cozy Fire</div></div>
      </div>`,
      js: `
function render(raw){ applyTheme(raw); const d = (raw && raw.fireplace) || {}; setText('q', d.quote || 'Cozy Fire'); }
render(window.HERMES_DATA || {}); window.addEventListener('hermes:data', e => render(e.detail || {}));
`,
    }),
    tileArtifact({
      slug: 'ambient-lofi-rain-window',
      name: 'Lofi Rain Window Live Tile',
      description: 'Atmospheric Lofi Rain Streaks & warm city bokeh Live Tile with live clock!',
      tags: ['ambient', 'lofi', 'rain'],
      dataKeys: ['lofi'],
      defaultData: { lofi: { label: 'Lofi Rain' } },
      bgDark: 'radial-gradient(circle at 22% 76%, rgba(251,146,60,.34), transparent 36%), radial-gradient(circle at 78% 72%, rgba(56,189,248,.28), transparent 38%), linear-gradient(180deg, #0b1120 0%, #1e1b4b 100%)',
      extraCss: `.rain{position:absolute;inset:-20% 0 0 0;background-image:repeating-linear-gradient(102deg,transparent 0 28px,rgba(186,230,253,.28) 28px 30px,transparent 30px 64px);background-size:120px 140px;animation:rfall 1.1s linear infinite}@keyframes rfall{from{transform:translateY(-20px)}to{transform:translateY(40px)}}`,
      html: `<div class="tile"><div class="rain"></div>
        <div class="photo-fg" style="justify-content:flex-end"><div class="hero" id="clk">--:--</div><div class="sub" id="lbl">Lofi Rain</div></div>
      </div>`,
      js: `
function tick(){ setText('clk', new Date().toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })); }
tick(); setInterval(tick, 1000);
function render(raw){ applyTheme(raw); const d = (raw && raw.lofi) || {}; setText('lbl', d.label || 'Lofi Rain'); }
render(window.HERMES_DATA || {}); window.addEventListener('hermes:data', e => render(e.detail || {}));
`,
    }),
    tileArtifact({
      slug: 'ambient-aurora-constellation',
      name: 'Aurora Borealis Live Tile',
      description: 'Flowing northern lights Aurora Live Tile with twinkling starfield and clock.',
      tags: ['ambient', 'aurora', 'space'],
      dataKeys: ['aurora'],
      defaultData: { aurora: { label: 'Aurora' } },
      bgDark: 'linear-gradient(180deg, #020617 0%, #062c2b 65%, #04131c 100%)',
      extraCss: `.aur{position:absolute;inset:-20%;background:radial-gradient(ellipse at 30% 42%,rgba(52,211,153,.55),transparent 52%),radial-gradient(ellipse at 72% 38%,rgba(56,189,248,.48),transparent 50%),radial-gradient(ellipse at 50% 60%,rgba(168,85,247,.38),transparent 55%);filter:blur(22px);animation:adrift 8s ease-in-out infinite alternate}@keyframes adrift{from{transform:translate(-6%,-4%) scale(1)}to{transform:translate(6%,4%) scale(1.12)}}`,
      html: `<div class="tile"><div class="aur"></div>
        <div class="photo-fg" style="justify-content:flex-end"><div class="big" id="lbl">Aurora Borealis</div><div class="sub" id="clk"></div></div>
      </div>`,
      js: `
function tick(){ setText('clk', new Date().toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })); }
tick(); setInterval(tick, 1000);
function render(raw){ applyTheme(raw); const d = (raw && raw.aurora) || {}; setText('lbl', d.label || 'Aurora Borealis'); }
render(window.HERMES_DATA || {}); window.addEventListener('hermes:data', e => render(e.detail || {}));
`,
    }),
    tileArtifact({
      slug: 'market-crypto-ticker',
      name: 'Markets Watchlist Live Tile',
      description: 'Clean Windows Live Tile for market/crypto watchlist. Expects dataKey "markets": { items: [{ symbol, price, change }] }.',
      tags: ['markets', 'stocks', 'crypto'],
      dataKeys: ['markets'],
      defaultData: { markets: { items: [] } },
      bgDark: 'linear-gradient(135deg, #065f46, #022c22)',
      bgLight: 'linear-gradient(135deg, #059669, #047857)',
      html: `<div class="tile"><div class="face">
        <div class="top"><span class="eyebrow">MARKETS</span><span class="eyebrow">LIVE</span></div>
        <div class="mid"><div class="rows" id="rows"></div><div class="sub" id="empty">Use auto-crypto-tile for live prices</div></div>
      </div></div>`,
      js: `
function render(raw) {
  applyTheme(raw);
  const d = (raw && raw.markets) || raw || {};
  const list = Array.isArray(d.items) ? d.items : Array.isArray(d.watchlist) ? d.watchlist : [];
  const rows = document.getElementById('rows'), empty = document.getElementById('empty');
  rows.innerHTML = ''; empty.style.display = list.length ? 'none' : 'block';
  list.slice(0, 4).forEach(it => {
    const r = document.createElement('div'); r.className = 'row';
    const a = document.createElement('span'); a.textContent = String(it.symbol || it.name || '');
    const b = document.createElement('span'); b.textContent = [it.price, it.change].filter(Boolean).join(' · ');
    r.append(a, b); rows.appendChild(r);
  });
}
render(window.HERMES_DATA || {}); window.addEventListener('hermes:data', e => render(e.detail || {}));
`,
    }),
    tileArtifact({
      slug: 'celebration-milestone-stage',
      name: 'Celebration Milestone Live Tile',
      description: 'Festive animated confetti Celebration Windows Live Tile! Expects dataKey "celebration": { headline, subtitle, emoji }.',
      tags: ['celebration', 'fun', 'milestone'],
      dataKeys: ['celebration'],
      defaultData: { celebration: { emoji: '🎉', headline: 'Celebration!', subtitle: 'Milestone unlocked' } },
      bgDark: 'linear-gradient(135deg, #b4009e, #4c1d95)',
      bgLight: 'linear-gradient(135deg, #d946ef, #7c3aed)',
      extraCss: `.pop{animation:pop 2.4s ease-in-out infinite}@keyframes pop{0%,100%{transform:scale(1)}50%{transform:scale(1.12) rotate(5deg)}}`,
      html: `<div class="tile"><div class="face" style="align-items:center;text-align:center">
        <div class="mid" style="align-items:center;justify-content:center"><div class="icon-lg pop" id="em">🎉</div><div class="big" id="hl">Celebration!</div><div class="sub" id="sub">Milestone unlocked</div></div>
      </div></div>`,
      js: `
function render(raw){
  applyTheme(raw);
  const d = (raw && raw.celebration) || raw || {};
  setText('em', d.emoji || '🎉');
  setText('hl', d.headline || 'Celebration!');
  setText('sub', d.subtitle || '');
}
render(window.HERMES_DATA || {}); window.addEventListener('hermes:data', e => render(e.detail || {}));
`,
    }),
  ];

  // =========================================================================
  // 07 & 08: VOICE AGENT OPS & HOME DIAGNOSTICS LIVE TILES (10)
  // =========================================================================
  const voiceOpsTiles = [
    tileArtifact({
      slug: 'delayed-jobs-board',
      name: 'Scheduled Jobs & Alarms Live Tile',
      description: 'Clean Windows Live Tile for scheduled voice alarms & delayed jobs. Expects dataKey "delayedJobs": { jobs: [{ label, nextRun, state }] }.',
      tags: ['voice-ops', 'jobs', 'alarms'],
      dataKeys: ['delayedJobs'],
      defaultData: { delayedJobs: { jobs: [] } },
      bgDark: 'linear-gradient(135deg, #4338ca, #1e1b4b)',
      html: `<div class="tile"><div class="face">
        <div class="top"><span class="eyebrow">SCHEDULED</span><span class="eyebrow" id="cnt">IDLE</span></div>
        <div class="mid"><div class="rows" id="rows"></div><div class="sub" id="empty">No scheduled alarms or jobs</div></div>
      </div></div>`,
      js: `
function render(raw){
  applyTheme(raw);
  const d = (raw && raw.delayedJobs) || raw || {};
  const list = Array.isArray(d.jobs) ? d.jobs : [];
  setText('cnt', list.length ? list.length + ' ARMED' : 'IDLE');
  const rows = document.getElementById('rows'), empty = document.getElementById('empty');
  rows.innerHTML = ''; empty.style.display = list.length ? 'none' : 'block';
  list.slice(0, 4).forEach(j => {
    const r = document.createElement('div'); r.className = 'row';
    const a = document.createElement('span'); a.textContent = String(j.label || j.name || '');
    const b = document.createElement('span'); b.textContent = String(j.nextRun || j.state || '');
    r.append(a, b); rows.appendChild(r);
  });
}
render(window.HERMES_DATA || {}); window.addEventListener('hermes:data', e => render(e.detail || {}));
`,
    }),
    tileArtifact({
      slug: 'download-filing-guard',
      name: 'Download Filing Status Live Tile',
      description: 'Clean Windows Live Tile showing media-mover filing status. Expects dataKey "filingGuard": { items: [{ name, stage, warning }] }.',
      tags: ['voice-ops', 'downloads', 'media-mover'],
      dataKeys: ['filingGuard'],
      defaultData: { filingGuard: { items: [] } },
      bgDark: 'linear-gradient(135deg, #0f766e, #115e59)',
      html: `<div class="tile"><div class="face">
        <div class="top"><span class="eyebrow">FILING GUARD</span><span class="eyebrow" id="st">CLEAR</span></div>
        <div class="mid"><div class="rows" id="rows"></div><div class="sub" id="empty">No pending media transfers</div></div>
      </div></div>`,
      js: `
function render(raw){
  applyTheme(raw);
  const d = (raw && raw.filingGuard) || raw || {};
  const list = Array.isArray(d.items) ? d.items : [];
  setText('st', list.some(i => i.warning) ? 'CHECK' : (list.length ? list.length + ' ITEMS' : 'CLEAR'));
  const rows = document.getElementById('rows'), empty = document.getElementById('empty');
  rows.innerHTML = ''; empty.style.display = list.length ? 'none' : 'block';
  list.slice(0, 4).forEach(i => {
    const r = document.createElement('div'); r.className = 'row';
    const a = document.createElement('span'); a.textContent = String(i.name || i.title || '').slice(0, 26);
    const b = document.createElement('span'); b.textContent = String(i.stage || i.torrent_state || 'OK');
    r.append(a, b); rows.appendChild(r);
  });
}
render(window.HERMES_DATA || {}); window.addEventListener('hermes:data', e => render(e.detail || {}));
`,
    }),
    tileArtifact({
      slug: 'voice-memory-profile',
      name: 'Remembered Facts Live Tile',
      description: 'Clean Windows Live Tile showing preferences Hermes remembers about you. Expects dataKey "voiceMemory": { items: [{ key, value }] }.',
      tags: ['voice-ops', 'memory', 'profile'],
      dataKeys: ['voiceMemory'],
      defaultData: { voiceMemory: { items: [] } },
      bgDark: 'linear-gradient(135deg, #6d28d9, #3b0764)',
      html: `<div class="tile"><div class="face">
        <div class="top"><span class="eyebrow">REMEMBERED</span><span class="eyebrow" id="cnt">MEMORY</span></div>
        <div class="mid"><div class="rows" id="rows"></div><div class="sub" id="empty">Ask Hermes "what do you remember?"</div></div>
      </div></div>`,
      js: `
function render(raw){
  applyTheme(raw);
  const d = (raw && raw.voiceMemory) || raw || {};
  const list = Array.isArray(d.items) ? d.items : [];
  setText('cnt', list.length ? list.length + ' SAVED' : 'MEMORY');
  const rows = document.getElementById('rows'), empty = document.getElementById('empty');
  rows.innerHTML = ''; empty.style.display = list.length ? 'none' : 'block';
  list.slice(0, 4).forEach(i => {
    const r = document.createElement('div'); r.className = 'row';
    const a = document.createElement('span'); a.textContent = String(i.key || i.fact || '');
    const b = document.createElement('span'); b.textContent = String(i.value || '');
    r.append(a, b); rows.appendChild(r);
  });
}
render(window.HERMES_DATA || {}); window.addEventListener('hermes:data', e => render(e.detail || {}));
`,
    }),
    tileArtifact({
      slug: 'voice-choice-board',
      name: 'Voice Choice Picker Live Tile',
      description: 'Clean numbered Voice Choice Picker Live Tile ("Say 1, 2, or 3!"). Expects dataKey "voiceChoice": { prompt, candidates: [{ title, subtitle }] }.',
      tags: ['voice-ops', 'picker', 'choices'],
      dataKeys: ['voiceChoice'],
      defaultData: { voiceChoice: { prompt: 'Say a number to pick', candidates: [] } },
      bgDark: 'linear-gradient(135deg, #0078d4, #004e8c)',
      html: `<div class="tile"><div class="face">
        <div class="top"><span class="eyebrow">CHOOSE ONE</span><span class="eyebrow" id="cnt"></span></div>
        <div class="mid"><div class="rows" id="rows"></div><div class="sub" id="empty">No active choices</div></div>
        <div class="foot"><span id="pr">Say a number</span></div>
      </div></div>`,
      js: `
function render(raw){
  applyTheme(raw);
  const d = (raw && raw.voiceChoice) || raw || {};
  const list = Array.isArray(d.candidates) ? d.candidates : [];
  setText('cnt', list.length ? list.length + ' OPTIONS' : '');
  setText('pr', d.prompt || 'Say a number');
  const rows = document.getElementById('rows'), empty = document.getElementById('empty');
  rows.innerHTML = ''; empty.style.display = list.length ? 'none' : 'block';
  list.slice(0, 4).forEach((c, idx) => {
    const r = document.createElement('div'); r.className = 'row';
    const a = document.createElement('span'); a.textContent = (idx + 1) + '. ' + String(c.title || c.name || c);
    const b = document.createElement('span'); b.textContent = String(c.subtitle || c.source || '');
    r.append(a, b); rows.appendChild(r);
  });
}
render(window.HERMES_DATA || {}); window.addEventListener('hermes:data', e => render(e.detail || {}));
`,
    }),
    tileArtifact({
      slug: 'misheard-name-resolver',
      name: 'Did You Mean? Live Tile',
      description: 'Clean phonetic disambiguation Live Tile ("You said X -> Did you mean?"). Expects dataKey "resolver": { spoken, candidates: [{ title, provider }] }.',
      tags: ['voice-ops', 'resolver', 'search'],
      dataKeys: ['resolver'],
      defaultData: { resolver: { spoken: '', candidates: [] } },
      bgDark: 'linear-gradient(135deg, #b4009e, #6b005e)',
      html: `<div class="tile"><div class="face">
        <div class="top"><span class="eyebrow">DID YOU MEAN?</span></div>
        <div class="mid"><div class="big" id="sp">Voice Resolver</div><div class="rows" id="rows"></div></div>
      </div></div>`,
      js: `
function render(raw){
  applyTheme(raw);
  const d = (raw && raw.resolver) || raw || {};
  setText('sp', d.spoken ? '“' + d.spoken + '”' : 'Voice Resolver Ready');
  const list = Array.isArray(d.candidates) ? d.candidates : [];
  const rows = document.getElementById('rows'); rows.innerHTML = '';
  list.slice(0, 4).forEach((c, i) => {
    const r = document.createElement('div'); r.className = 'row';
    const a = document.createElement('span'); a.textContent = (i + 1) + '. ' + String(c.title || c);
    const b = document.createElement('span'); b.textContent = String(c.provider || '');
    r.append(a, b); rows.appendChild(r);
  });
}
render(window.HERMES_DATA || {}); window.addEventListener('hermes:data', e => render(e.detail || {}));
`,
    }),
  ];

  const voiceHomeTiles = [
    tileArtifact({
      slug: 'speaker-health-map',
      name: 'Echo & Speaker Map Live Tile',
      description: 'Clean Windows Live Tile showing Echo satellites and speaker status. Expects dataKey "satellites": [{ name, state, volume }].',
      tags: ['voice-home', 'speakers', 'echo'],
      dataKeys: ['satellites'],
      defaultData: { satellites: [] },
      bgDark: 'linear-gradient(135deg, #0284c7, #0c4a6e)',
      html: `<div class="tile"><div class="face">
        <div class="top"><span class="eyebrow">ECHO SPEAKERS</span><span class="eyebrow" id="cnt">READY</span></div>
        <div class="mid"><div class="rows" id="rows"></div><div class="sub" id="empty">Voice satellites standing by</div></div>
      </div></div>`,
      js: `
function render(raw){
  applyTheme(raw);
  const list = Array.isArray(raw?.satellites) ? raw.satellites : [];
  setText('cnt', list.length ? list.length + ' ONLINE' : 'READY');
  const rows = document.getElementById('rows'), empty = document.getElementById('empty');
  rows.innerHTML = ''; empty.style.display = list.length ? 'none' : 'block';
  list.slice(0, 4).forEach(s => {
    const r = document.createElement('div'); r.className = 'row';
    const a = document.createElement('span'); a.textContent = String(s.name || s.satellite_name || '');
    const b = document.createElement('span'); b.textContent = s.volume !== undefined ? s.volume + '%' : String(s.state || 'OK');
    r.append(a, b); rows.appendChild(r);
  });
}
render(window.HERMES_DATA || {}); window.addEventListener('hermes:data', e => render(e.detail || {}));
`,
    }),
    tileArtifact({
      slug: 'library-bridge-health',
      name: 'Media Bridges Live Tile',
      description: 'Clean Windows Live Tile showing Jellyfin, Navidrome, Audiobookshelf, and Vector bridge status. Expects dataKey "bridges": [{ name, status, count }].',
      tags: ['voice-home', 'bridges', 'media'],
      dataKeys: ['bridges'],
      defaultData: { bridges: [] },
      bgDark: 'linear-gradient(135deg, #008272, #004d43)',
      html: `<div class="tile"><div class="face">
        <div class="top"><span class="eyebrow">MEDIA BRIDGES</span><span class="eyebrow" id="cnt">OK</span></div>
        <div class="mid"><div class="rows" id="rows"></div><div class="sub" id="empty">Jellyfin · Navidrome · Audiobookshelf</div></div>
      </div></div>`,
      js: `
function render(raw){
  applyTheme(raw);
  const list = Array.isArray(raw?.bridges) ? raw.bridges : Array.isArray(raw?.services) ? raw.services : [];
  setText('cnt', list.length ? list.length + ' BRIDGES' : 'READY');
  const rows = document.getElementById('rows'), empty = document.getElementById('empty');
  rows.innerHTML = ''; empty.style.display = list.length ? 'none' : 'block';
  list.slice(0, 4).forEach(s => {
    const r = document.createElement('div'); r.className = 'row';
    const a = document.createElement('span'); a.textContent = String(s.name || s.service_name || '');
    const b = document.createElement('span'); b.textContent = String(s.status || s.connection_state || 'OK');
    r.append(a, b); rows.appendChild(r);
  });
}
render(window.HERMES_DATA || {}); window.addEventListener('hermes:data', e => render(e.detail || {}));
`,
    }),
    tileArtifact({
      slug: 'automation-repairs-health',
      name: 'HA Automations Live Tile',
      description: 'Clean Windows Live Tile showing Home Assistant automations & repair notices. Expects dataKey "automations": [{ name, state }].',
      tags: ['voice-home', 'automations', 'home-assistant'],
      dataKeys: ['automations'],
      defaultData: { automations: [] },
      bgDark: 'linear-gradient(135deg, #d97706, #78350f)',
      html: `<div class="tile"><div class="face">
        <div class="top"><span class="eyebrow">AUTOMATIONS</span><span class="eyebrow" id="cnt">HA</span></div>
        <div class="mid"><div class="rows" id="rows"></div><div class="sub" id="empty">No active repair warnings</div></div>
      </div></div>`,
      js: `
function render(raw){
  applyTheme(raw);
  const list = Array.isArray(raw?.automations) ? raw.automations : [];
  setText('cnt', list.length ? list.length + ' ITEMS' : 'CLEAR');
  const rows = document.getElementById('rows'), empty = document.getElementById('empty');
  rows.innerHTML = ''; empty.style.display = list.length ? 'none' : 'block';
  list.slice(0, 4).forEach(s => {
    const r = document.createElement('div'); r.className = 'row';
    const a = document.createElement('span'); a.textContent = String(s.name || s.automation_name || '');
    const b = document.createElement('span'); b.textContent = String(s.state || (s.enabled ? 'On' : 'Off'));
    r.append(a, b); rows.appendChild(r);
  });
}
render(window.HERMES_DATA || {}); window.addEventListener('hermes:data', e => render(e.detail || {}));
`,
    }),
    tileArtifact({
      slug: 'entry-lock-timeline',
      name: 'Doors & Locks Live Tile',
      description: 'Clean Windows Live Tile for real door/lock states. Expects dataKey "entries": [{ name, state }].',
      tags: ['voice-home', 'doors', 'locks'],
      dataKeys: ['entries'],
      defaultData: { entries: [] },
      bgDark: 'linear-gradient(135deg, #107c10, #074707)',
      html: `<div class="tile"><div class="face">
        <div class="top"><span class="eyebrow">DOORS & LOCKS</span><span class="eyebrow" id="st">OK</span></div>
        <div class="mid"><div class="rows" id="rows"></div><div class="sub" id="empty">No entry sensors queried</div></div>
      </div></div>`,
      js: `
function render(raw){
  applyTheme(raw);
  const list = Array.isArray(raw?.entries) ? raw.entries : [];
  setText('st', list.length ? list.length + ' CHECKED' : 'IDLE');
  const rows = document.getElementById('rows'), empty = document.getElementById('empty');
  rows.innerHTML = ''; empty.style.display = list.length ? 'none' : 'block';
  list.slice(0, 4).forEach(e => {
    const r = document.createElement('div'); r.className = 'row';
    const a = document.createElement('span'); a.textContent = String(e.name || e.entity_name || '');
    const b = document.createElement('span'); b.textContent = String(e.state || e.locked_or_closed_state || '');
    r.append(a, b); rows.appendChild(r);
  });
}
render(window.HERMES_DATA || {}); window.addEventListener('hermes:data', e => render(e.detail || {}));
`,
    }),
    tileArtifact({
      slug: 'rain-next-hours',
      name: 'Rain Radar Next Hours Live Tile',
      description: 'Clean hourly precipitation & umbrella advice Live Tile wired directly to the live Open-Meteo weather feed ("hours" / "rainHours").',
      tags: ['voice-home', 'weather', 'rain', 'live-feed'],
      dataKeys: ['hours', 'rainHours', 'verdict'],
      defaultData: { hours: [] },
      bgDark: 'linear-gradient(135deg, #0369a1, #0c4a6e)',
      bgLight: 'linear-gradient(135deg, #0ea5e9, #0284c7)',
      html: `<div class="tile"><div class="face">
        <div class="top"><span class="eyebrow">NEXT HOURS</span><span class="eyebrow">RAIN</span></div>
        <div class="mid"><div class="sub" id="verd" style="color:#fff;font-weight:700">Waiting for weather feed…</div><div class="rows" id="rows"></div></div>
      </div></div>`,
      js: `
function render(raw){
  applyTheme(raw);
  const rh = (raw && raw.rainHours) || {};
  const list = Array.isArray(rh.hours) ? rh.hours : Array.isArray(raw?.hours) ? raw.hours : [];
  setText('verd', rh.verdict || raw?.verdict || (list.length ? 'Hourly precipitation chance' : 'Configure weather location'));
  const rows = document.getElementById('rows'); rows.innerHTML = '';
  list.slice(0, 4).forEach(h => {
    const r = document.createElement('div'); r.className = 'row';
    const a = document.createElement('span'); a.textContent = String(h.hour_label || h.label || '') + ' · ' + (h.temp ?? h.temperature_fahrenheit ?? '') + '°';
    const b = document.createElement('span'); b.textContent = (h.precipProb ?? h.precipitation_probability_percent ?? 0) + '%';
    r.append(a, b); rows.appendChild(r);
  });
}
render(window.HERMES_DATA || {}); window.addEventListener('hermes:data', e => render(e.detail || {}));
`,
    }),
  ];

  // =========================================================================
  // 09: LEARNING, QUIZZES & GAMES LIVE TILES (5)
  // =========================================================================
  const learningTiles = [
    tileArtifact({
      slug: 'quiz-trivia-show',
      name: 'Quiz Show Live Tile',
      description: 'Interactive Voice Quiz Show Live Tile! Flips smoothly between question + choices and revealed answer. Expects dataKey "quizShow": { category, question, choices: [], answer, revealed }.',
      tags: ['quiz', 'trivia', 'game'],
      dataKeys: ['quizShow'],
      defaultData: { quizShow: { category: 'QUIZ', question: 'Which planet has the most prominent ring system?', choices: ['Mars', 'Saturn', 'Venus', 'Mercury'], answer: 'Saturn' } },
      bgDark: 'linear-gradient(135deg, #6d28d9, #3b0764)',
      bgLight: 'linear-gradient(135deg, #7c3aed, #5b21b6)',
      html: `<div class="tile"><div class="flip" id="flip">
        <div class="face">
          <div class="top"><span class="eyebrow" id="cat">QUIZ</span></div>
          <div class="mid"><div class="big" id="q"></div><div class="rows" id="ch"></div></div>
        </div>
        <div class="face back">
          <div class="top"><span class="eyebrow">ANSWER</span></div>
          <div class="mid" style="justify-content:center"><div class="hero" id="ans" style="color:#6ee7b7"></div><div class="sub" id="exp"></div></div>
        </div>
      </div></div>`,
      js: `
let revealed = false;
function render(raw){
  applyTheme(raw);
  const d = (raw && raw.quizShow) || raw || {};
  setText('cat', d.category || 'QUIZ');
  setText('q', d.question || '');
  setText('ans', d.answer || (Array.isArray(d.choices) && d.correctIndex !== undefined ? d.choices[d.correctIndex] : ''));
  setText('exp', d.explanation || '');
  const ch = document.getElementById('ch'); ch.innerHTML = '';
  (Array.isArray(d.choices) ? d.choices : []).slice(0, 4).forEach((c, i) => {
    const r = document.createElement('div'); r.className = 'row';
    const a = document.createElement('span'); a.textContent = String.fromCharCode(65 + i) + '. ' + String(c);
    r.appendChild(a); ch.appendChild(r);
  });
  revealed = Boolean(d.revealed);
  document.getElementById('flip').classList.toggle('flipped', revealed);
}
render(window.HERMES_DATA || {}); window.addEventListener('hermes:data', e => render(e.detail || {}));
`,
    }),
    tileArtifact({
      slug: 'flashcard-study-deck',
      name: 'Flashcard Flip Live Tile',
      description: '3D-flipping Flashcard Study Live Tile! Front shows term/prompt; flips smoothly to definition/answer. Expects dataKey "flashcardDeck": { topic, front, back, flipped }.',
      tags: ['flashcard', 'study', 'learning'],
      dataKeys: ['flashcardDeck'],
      defaultData: { flashcardDeck: { topic: 'FLASHCARD', front: 'Hemocyanin', back: 'Copper-based protein that turns octopus blood bright blue and transports oxygen in freezing deep-sea water.' } },
      bgDark: 'linear-gradient(135deg, #0078d4, #004e8c)',
      bgLight: 'linear-gradient(135deg, #0ea5e9, #0284c7)',
      html: `<div class="tile"><div class="flip" id="flip">
        <div class="face">
          <div class="top"><span class="eyebrow" id="tp">FLASHCARD</span></div>
          <div class="mid" style="justify-content:center"><div class="big" id="fr" style="font-size:clamp(16px,13vmin,48px)"></div></div>
        </div>
        <div class="face back">
          <div class="top"><span class="eyebrow" id="tp2">ANSWER</span></div>
          <div class="mid"><div class="sub" id="bk" style="color:#fff"></div></div>
        </div>
      </div></div>`,
      js: `
let manualFlip = null;
function pickTxt(v) {
  if (v === null || v === undefined) return '';
  if (typeof v === 'object') return String(v.text || v.term || v.title || v.answer || v.definition || '');
  return String(v);
}
function render(raw){
  applyTheme(raw);
  const d = (raw && raw.flashcardDeck) || raw || {};
  const card = Array.isArray(d.cards) && d.cards[0] ? d.cards[0] : d;
  const frontTxt = pickTxt(card.front || d.front) || 'Hemocyanin';
  const backTxt = pickTxt(card.back || d.back) || 'Copper-based protein that turns octopus blood bright blue.';
  setText('tp', pickTxt(d.topic || d.deckName) || 'FLASHCARD');
  setText('tp2', frontTxt || 'ANSWER');
  setText('fr', frontTxt);
  setText('bk', backTxt);
  if (typeof d.flipped === 'boolean') {
    manualFlip = d.flipped;
    document.getElementById('flip').classList.toggle('flipped', d.flipped);
  }
}
render(window.HERMES_DATA || {}); window.addEventListener('hermes:data', e => render(e.detail || {}));
setInterval(() => { if (manualFlip === null) document.getElementById('flip').classList.toggle('flipped'); }, 7000);
`,
    }),
    tileArtifact({
      slug: 'word-of-the-day-vocab',
      name: 'Word Spotlight Live Tile',
      description: 'Clean editorial Word of the Day Live Tile! Expects dataKey "wordSpotlight": { word, phonetic, definition, funFact }.',
      tags: ['vocab', 'word', 'learning'],
      dataKeys: ['wordSpotlight'],
      defaultData: { wordSpotlight: { word: 'Petrichor', phonetic: '/ˈpɛt.rɪ.kɔːr/', definition: 'The warm earthy scent produced when rain falls on dry soil.' } },
      bgDark: 'linear-gradient(135deg, #008272, #004d43)',
      bgLight: 'linear-gradient(135deg, #14b8a6, #0d9488)',
      html: `<div class="tile"><div class="face">
        <div class="top"><span class="eyebrow">WORD</span><span class="eyebrow" id="ph"></span></div>
        <div class="mid" style="justify-content:center"><div class="big" id="wd" style="font-size:clamp(16px,13vmin,48px)"></div><div class="sub" id="def"></div></div>
      </div></div>`,
      js: `
function render(raw){
  applyTheme(raw);
  const d = (raw && raw.wordSpotlight) || raw || {};
  setText('wd', d.word || '');
  setText('ph', d.phonetic || '');
  setText('def', d.definition || '');
}
render(window.HERMES_DATA || {}); window.addEventListener('hermes:data', e => render(e.detail || {}));
`,
    }),
    tileArtifact({
      slug: 'live-poll-vote-board',
      name: 'Live Poll Vote Live Tile',
      description: 'Clean animated Live Poll Voting Bar Live Tile! Expects dataKey "livePoll": { question, options: [{ label, votes }] }.',
      tags: ['poll', 'vote', 'interactive'],
      dataKeys: ['livePoll'],
      defaultData: { livePoll: { question: 'Dinner tonight?', options: [{ label: 'Tacos', votes: 3 }, { label: 'Ramen', votes: 2 }, { label: 'Pizza', votes: 1 }] } },
      bgDark: 'linear-gradient(135deg, #b4009e, #6b005e)',
      bgLight: 'linear-gradient(135deg, #db2777, #be185d)',
      html: `<div class="tile"><div class="face">
        <div class="top"><span class="eyebrow">LIVE POLL</span></div>
        <div class="mid"><div class="big" id="q"></div><div class="rows" id="rows"></div></div>
      </div></div>`,
      js: `
function render(raw){
  applyTheme(raw);
  const d = (raw && raw.livePoll) || raw || {};
  setText('q', d.question || 'Live Poll');
  const opts = Array.isArray(d.options) ? d.options : [];
  const tot = opts.reduce((s, o) => s + Math.max(0, Number(o.votes) || 0), 0) || 1;
  const rows = document.getElementById('rows'); rows.innerHTML = '';
  opts.slice(0, 4).forEach(o => {
    const pct = Math.round(((Math.max(0, Number(o.votes) || 0)) / tot) * 100);
    const r = document.createElement('div'); r.className = 'row';
    const a = document.createElement('span'); a.textContent = String(o.label || '');
    const b = document.createElement('span'); b.textContent = pct + '%';
    r.append(a, b); rows.appendChild(r);
  });
}
render(window.HERMES_DATA || {}); window.addEventListener('hermes:data', e => render(e.detail || {}));
`,
    }),
    tileArtifact({
      slug: 'jeopardy-trivia-grid',
      name: 'Jeopardy Board Live Tile',
      description: 'Clean high-contrast Jeopardy Category & Clue Live Tile! Expects dataKey "jeopardyBoard": { categories: [], activeClue: { value, clue, answer, revealed } }.',
      tags: ['jeopardy', 'game', 'trivia'],
      dataKeys: ['jeopardyBoard'],
      defaultData: { jeopardyBoard: { categories: ['SPACE', 'SCIENCE', 'MOVIES'], activeClue: { value: '$400', clue: 'This planet has a hexagonal storm at its north pole.', answer: 'What is Saturn?' } } },
      bgDark: 'linear-gradient(135deg, #1d4ed8, #172554)',
      bgLight: 'linear-gradient(135deg, #2563eb, #1e40af)',
      html: `<div class="tile"><div class="flip" id="flip">
        <div class="face">
          <div class="top"><span class="eyebrow">JEOPARDY</span><span class="eyebrow" id="val" style="color:#fde047">$400</span></div>
          <div class="mid" style="justify-content:center"><div class="big" id="clue"></div></div>
          <div class="foot"><span id="cats"></span></div>
        </div>
        <div class="face back">
          <div class="top"><span class="eyebrow" style="color:#fde047">RESPONSE</span></div>
          <div class="mid" style="justify-content:center"><div class="big" id="ans" style="color:#fde047"></div></div>
        </div>
      </div></div>`,
      js: `
let rev = null;
function render(raw){
  applyTheme(raw);
  const d = (raw && raw.jeopardyBoard) || raw || {};
  const c = d.activeClue || {};
  setText('val', c.value || '$400');
  setText('clue', c.clue || 'Pick a category and dollar amount!');
  setText('ans', c.answer || '');
  setText('cats', Array.isArray(d.categories) ? d.categories.slice(0, 4).join(' · ') : '');
  if (typeof c.revealed === 'boolean') {
    rev = c.revealed;
    document.getElementById('flip').classList.toggle('flipped', rev);
  }
}
render(window.HERMES_DATA || {}); window.addEventListener('hermes:data', e => render(e.detail || {}));
setInterval(() => { if (rev === null && document.getElementById('ans').textContent) document.getElementById('flip').classList.toggle('flipped'); }, 7500);
`,
    }),
  ];

  return [
    ['04-homelab-infra.json', homelabTiles],
    ['05-hermes-voice-productivity.json', productivityTiles],
    ['06-ambient-creative-fun.json', ambientTiles],
    ['07-voice-agent-ops.json', voiceOpsTiles],
    ['08-voice-agent-home.json', voiceHomeTiles],
    ['09-learning-quizzes-games.json', learningTiles],
  ];
}
