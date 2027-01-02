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
      slug: 'hermes-answer-tile',
      name: 'Hermes Answer Summary Tile',
      description: 'Direct text response Live Tile where Hermes displays a clean, TV-readable summary of its answer (headline, concise summary text, and optional key bullet points on 3D flip). Use for general questions, explanations, advice, how-tos, comparisons, calculations, pros/cons, or whenever a simple direct text summary of Hermes\'s spoken answer should appear on screen. Pass `{ title, summary, bullets?: [...], badge?, footer?, color? }`.',
      tags: ['answer', 'summary', 'text', 'response', 'hermes', 'explanation', 'qa', 'notes'],
      dataKeys: ['title', 'summary', 'bullets', 'badge', 'footer', 'color'],
      defaultData: {
        title: 'HERMES SUMMARY',
        badge: 'ANSWER',
        color: 'blue',
      },
      bgDark: 'linear-gradient(135deg, #0078d4, #004578)',
      bgLight: 'linear-gradient(135deg, #0284c7, #0369a1)',
      extraCss: `
.ans-txt{font-weight:700;line-height:1.28;color:#fff;text-shadow:0 2px 6px rgba(0,0,0,.28);font-size:clamp(15px,8.2vmin,40px);white-space:pre-line;word-break:break-word}
.ans-txt.med{font-size:clamp(13px,6.4vmin,30px);line-height:1.32;font-weight:600}
.ans-txt.sm{font-size:clamp(11px,4.9vmin,22px);line-height:1.35;font-weight:600}
.ans-b{display:flex;align-items:flex-start;gap:8px;padding:clamp(5px,2vmin,10px) clamp(8px,2.6vmin,14px);border-radius:6px;background:rgba(255,255,255,.13);font-size:clamp(11px,4.8vmin,21px);font-weight:600;line-height:1.28}
.ans-dot{color:#7dd3fc;font-weight:900;flex-shrink:0}
.ans-list{display:flex;flex-direction:column;gap:clamp(5px,2vmin,10px);width:100%}
.ans-mid{justify-content:center;overflow-y:auto;scrollbar-width:none}
.ans-mid::-webkit-scrollbar{display:none}
`,
      html: `<div class="tile"><div class="flip" id="flip">
        <div class="face" id="f1">
          <div class="top"><span class="eyebrow" id="ttl">HERMES</span><span class="pill" id="bdg">ANSWER</span></div>
          <div class="mid ans-mid" id="front-mid"><div class="ans-txt" id="txt"></div><div class="ans-list" id="front-list" style="display:none"></div></div>
          <div class="foot"><span id="ft1"></span><span id="pg1"></span></div>
        </div>
        <div class="face back" id="f2">
          <div class="top"><span class="eyebrow" id="ttl2">KEY POINTS</span><span class="pill">TAKEAWAYS</span></div>
          <div class="mid ans-mid"><div class="ans-list" id="back-list"></div></div>
          <div class="foot"><span id="ft2"></span><span id="pg2">2 / 2</span></div>
        </div>
      </div></div>`,
      js: `
const GRADS = {
  blue: ['linear-gradient(135deg,#0078d4,#004578)', 'linear-gradient(135deg,#0284c7,#0369a1)'],
  teal: ['linear-gradient(135deg,#0f766e,#115e59)', 'linear-gradient(135deg,#14b8a6,#0f766e)'],
  indigo: ['linear-gradient(135deg,#4338ca,#312e81)', 'linear-gradient(135deg,#6366f1,#4338ca)'],
  violet: ['linear-gradient(135deg,#7c3aed,#4c1d95)', 'linear-gradient(135deg,#8b5cf6,#6d28d9)'],
  emerald: ['linear-gradient(135deg,#059669,#064e3b)', 'linear-gradient(135deg,#10b981,#047857)'],
  amber: ['linear-gradient(135deg,#d97706,#92400e)', 'linear-gradient(135deg,#f59e0b,#b45309)'],
  crimson: ['linear-gradient(135deg,#be123c,#881337)', 'linear-gradient(135deg,#e11d48,#9f1239)'],
  slate: ['linear-gradient(135deg,#334155,#0f172a)', 'linear-gradient(135deg,#475569,#1e293b)'],
};
let hasBack = false;
function fillBullets(container, items) {
  container.innerHTML = '';
  items.slice(0, 6).forEach(item => {
    const line = typeof item === 'string' ? item : String(item?.text || item?.label || item?.point || item?.title || '');
    const clean = line.replace(/^[*•\\-\\s]+/, '').trim();
    if (!clean) return;
    const row = document.createElement('div');
    row.className = 'ans-b';
    const dot = document.createElement('span');
    dot.className = 'ans-dot';
    dot.textContent = '•';
    const span = document.createElement('span');
    span.textContent = clean;
    row.append(dot, span);
    container.appendChild(row);
  });
}
function render(raw) {
  applyTheme(raw);
  const d = (raw && raw.answerSummary) || raw || {};
  const col = String(d.color || d.accent || 'blue').toLowerCase();
  const pair = GRADS[col] || GRADS.blue;
  document.documentElement.style.setProperty('--bg-dark', pair[0]);
  document.documentElement.style.setProperty('--bg-light', pair[1]);

  const title = String(d.title || d.heading || d.topic || d.question || 'HERMES SUMMARY').trim();
  const badge = String(d.badge || d.eyebrow || d.tag || 'ANSWER').trim();
  const summary = String(d.summary || d.answer || d.text || d.body || d.content || d.response || '').trim();
  const rawBullets = d.bullets || d.points || d.highlights || d.items || [];
  const bullets = Array.isArray(rawBullets)
    ? rawBullets.map(x => (typeof x === 'string' ? x : String(x?.text || x?.label || x?.point || x?.title || ''))).map(s => s.trim()).filter(Boolean)
    : [];
  const footer = String(d.footer || d.source || d.note || '').trim();

  setText('ttl', title.slice(0, 48));
  setText('ttl2', title.slice(0, 48));
  setText('bdg', badge.slice(0, 20));
  setText('ft1', footer.slice(0, 44));
  setText('ft2', footer.slice(0, 44));

  const txtEl = document.getElementById('txt');
  const frontList = document.getElementById('front-list');
  const backList = document.getElementById('back-list');
  const flipEl = document.getElementById('flip');

  if (summary) {
    txtEl.style.display = 'block';
    frontList.style.display = 'none';
    txtEl.textContent = summary;
    txtEl.className = 'ans-txt' + (summary.length > 210 ? ' sm' : summary.length > 90 ? ' med' : '');
    if (bullets.length > 0) {
      fillBullets(backList, bullets);
      hasBack = backList.children.length > 0;
    } else {
      backList.innerHTML = '';
      hasBack = false;
    }
  } else if (bullets.length > 0) {
    txtEl.style.display = 'none';
    frontList.style.display = 'flex';
    fillBullets(frontList, bullets);
    backList.innerHTML = '';
    hasBack = false;
  } else {
    txtEl.style.display = 'block';
    frontList.style.display = 'none';
    txtEl.className = 'ans-txt med';
    txtEl.textContent = 'Ask Hermes any question to display a clear, TV-readable summary of the answer right here.';
    backList.innerHTML = '';
    hasBack = false;
  }

  setText('pg1', hasBack ? '1 / 2' : '');
  if (!hasBack && flipEl) flipEl.classList.remove('flipped');
}
render(window.HERMES_DATA || {});
window.addEventListener('hermes:data', e => render(e.detail || {}));
setInterval(() => { if (hasBack) document.getElementById('flip').classList.toggle('flipped'); }, 9500);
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
      description: 'Interactive Voice Quiz Show Live Tile! Flips smoothly between question (+ optional choices) and revealed answer, cycling through multiple questions automatically. Accepts `{ quizShow: { title?, subtitle?, category?, questions: [{ question, answer, choices?, explanation? }, ...] } }` or single-question `{ quizShow: { category, question, choices: [], answer, revealed? } }`.',
      tags: ['quiz', 'trivia', 'game'],
      dataKeys: ['quizShow', 'questions', 'title', 'category', 'question', 'choices', 'answer', 'revealed'],
      defaultData: { quizShow: { category: 'QUIZ', question: 'Which planet has the most prominent ring system?', choices: ['Mars', 'Saturn', 'Venus', 'Mercury'], answer: 'Saturn' } },
      bgDark: 'linear-gradient(135deg, #6d28d9, #3b0764)',
      bgLight: 'linear-gradient(135deg, #7c3aed, #5b21b6)',
      extraCss: `.qz-q{font-weight:800;line-height:1.18;letter-spacing:-0.02em;font-size:clamp(14px,11vmin,42px)}.qz-q.med{font-size:clamp(12px,8.2vmin,30px)}.qz-q.sm{font-size:clamp(11px,6.5vmin,22px)}.qz-ans{font-weight:800;line-height:1.18;color:#6ee7b7;font-size:clamp(16px,13vmin,52px)}.qz-ans.med{font-size:clamp(13px,9.2vmin,34px)}.qz-ans.sm{font-size:clamp(11px,6.8vmin,24px)}`,
      html: `<div class="tile"><div class="flip" id="flip">
        <div class="face">
          <div class="top"><span class="eyebrow" id="cat">QUIZ</span><span class="pill" id="idx" style="display:none"></span></div>
          <div class="mid" id="frontMid"><div class="qz-q" id="q"></div><div class="rows" id="ch"></div></div>
          <div class="foot"><span id="sub"></span><span id="hint"></span></div>
        </div>
        <div class="face back">
          <div class="top"><span class="eyebrow" id="cat2">ANSWER</span><span class="pill" id="idx2" style="display:none"></span></div>
          <div class="mid" style="justify-content:center"><div class="qz-ans" id="ans"></div><div class="sub" id="exp"></div></div>
          <div class="foot"><span id="sub2">ANSWER</span><span id="hint2"></span></div>
        </div>
      </div></div>`,
      js: `
let items = [], pos = 0, flipped = false, manualFlip = null, lastSig = '';
let showTitle = 'QUIZ', showSubtitle = '';
function pickStr(v) {
  if (v === null || v === undefined) return '';
  if (typeof v === 'object') return String(v.text || v.label || v.value || '').trim();
  return String(v).trim();
}
function normChoices(rawChoices) {
  if (!Array.isArray(rawChoices)) return [];
  return rawChoices.map(pickStr).filter(Boolean).slice(0, 4);
}
function normItem(it, fallbackCat) {
  if (!it || typeof it !== 'object') return null;
  const choices = normChoices(it.choices || it.options || it.answers);
  const question = pickStr(it.question ?? it.q ?? it.prompt ?? it.clue ?? it.front ?? it.setup ?? it.text);
  let answer = pickStr(it.answer ?? it.a ?? it.response ?? it.back ?? it.punchline ?? it.correctAnswer);
  if (!answer && choices.length && Number.isInteger(it.correctIndex) && choices[it.correctIndex]) {
    answer = choices[it.correctIndex];
  }
  if (!question && !answer) return null;
  const explanation = pickStr(it.explanation ?? it.detail ?? it.note ?? it.fact);
  const category = pickStr(it.category || it.topic) || fallbackCat || 'QUIZ';
  return { category, question: question || 'Quiz', choices, answer: answer || '—', explanation };
}
function extractQuiz(raw) {
  const r = raw && typeof raw === 'object' ? raw : {};
  const qsObj = r.quizShow;
  const d = qsObj && typeof qsObj === 'object' && !Array.isArray(qsObj) ? qsObj : r;
  const title = pickStr(d.category || d.title || d.topic || r.category || r.title || r.topic) || 'QUIZ';
  const subtitle = pickStr(d.subtitle || r.subtitle || '');
  let list = [];
  if (Array.isArray(qsObj)) list = qsObj;
  else if (Array.isArray(d.questions)) list = d.questions;
  else if (Array.isArray(d.items)) list = d.items;
  else if (Array.isArray(d.quiz)) list = d.quiz;
  else if (Array.isArray(d.clues)) list = d.clues;
  else if (Array.isArray(r.questions)) list = r.questions;
  else if (Array.isArray(r.items)) list = r.items;
  let norm = list.map(it => normItem(it, title)).filter(Boolean);
  if (!norm.length) {
    const single = normItem(d, title) || normItem(r, title);
    if (single) norm = [single];
  }
  const hasRevealed = typeof d.revealed === 'boolean' || typeof r.revealed === 'boolean';
  const revVal = typeof d.revealed === 'boolean' ? d.revealed : Boolean(r.revealed);
  const wait = Boolean(d.waitForGuess ?? r.waitForGuess);
  const manual = hasRevealed ? revVal : (wait ? false : null);
  return { title, subtitle, items: norm, manual };
}
function fit(id, base, text, hasChoices) {
  const el = document.getElementById(id);
  if (!el) return;
  const s = String(text || '');
  el.textContent = s;
  const medAt = hasChoices ? 36 : 52;
  const smAt = hasChoices ? 78 : 110;
  el.className = base + (s.length > smAt ? ' sm' : s.length > medAt ? ' med' : '');
}
function paint() {
  if (!items.length) {
    setText('cat', showTitle || 'QUIZ');
    setText('q', 'Waiting for quiz question…');
    setText('ans', '');
    return;
  }
  const cur = items[pos % items.length];
  const progress = items.length > 1 ? 'Q' + ((pos % items.length) + 1) + '/' + items.length : '';
  const idx1 = document.getElementById('idx');
  const idx2 = document.getElementById('idx2');
  if (idx1) { idx1.textContent = progress; idx1.style.display = progress ? '' : 'none'; }
  if (idx2) { idx2.textContent = progress; idx2.style.display = progress ? '' : 'none'; }
  setText('cat', cur.category || showTitle || 'QUIZ');
  setText('cat2', 'ANSWER');
  fit('q', 'qz-q', cur.question, cur.choices.length > 0);
  fit('ans', 'qz-ans', cur.answer, false);
  setText('exp', cur.explanation || '');
  const fm = document.getElementById('frontMid');
  if (fm) fm.style.justifyContent = cur.choices.length ? 'flex-start' : 'center';
  const ch = document.getElementById('ch'); ch.innerHTML = '';
  cur.choices.forEach((c, i) => {
    const r = document.createElement('div'); r.className = 'row';
    const a = document.createElement('span'); a.textContent = String.fromCharCode(65 + i) + '. ' + c;
    r.appendChild(a); ch.appendChild(r);
  });
  setText('sub', showSubtitle || (cur.choices.length ? '' : 'Guess the answer'));
  setText('hint', manualFlip === null ? 'Flips soon…' : '');
  setText('sub2', cur.category || showTitle || 'ANSWER');
  setText('hint2', items.length > 1 ? (((pos % items.length) + 1) + ' / ' + items.length) : '');
}
function render(raw) {
  applyTheme(raw);
  const qz = extractQuiz(raw);
  showTitle = qz.title;
  showSubtitle = qz.subtitle;
  manualFlip = qz.manual;
  const sig = JSON.stringify(qz.items);
  if (sig !== lastSig) {
    lastSig = sig;
    items = qz.items;
    pos = 0;
    flipped = manualFlip === true;
    document.getElementById('flip').classList.toggle('flipped', flipped);
  } else if (manualFlip !== null) {
    flipped = manualFlip;
    document.getElementById('flip').classList.toggle('flipped', flipped);
  }
  paint();
}
render(window.HERMES_DATA || {});
window.addEventListener('hermes:data', e => render(e.detail || {}));
setInterval(() => {
  if (!items.length || manualFlip !== null) return;
  flipped = !flipped;
  document.getElementById('flip').classList.toggle('flipped', flipped);
  if (!flipped && items.length > 1) {
    pos = (pos + 1) % items.length;
    setTimeout(paint, 320);
  }
}, 6500);
`,
    }),
    tileArtifact({
      slug: 'flashcard-study-deck',
      name: 'Flashcard Flip Live Tile',
      description: '3D-flipping multi-card Flashcard Study Deck Live Tile! Cycles smoothly through a deck of front/back cards. Accepts `{ topic, cards: [{ front, back }, ...] }`, `{ topic, flashcardDeck: [{ front, back }, ...] }`, or `{ flashcardDeck: { topic, cards: [...] } }`.',
      tags: ['flashcard', 'study', 'learning'],
      dataKeys: ['topic', 'cards', 'flashcardDeck'],
      defaultData: {
        topic: 'OCEANS',
        cards: [
          { front: 'Hemocyanin', back: 'Copper-based protein that turns octopus blood bright blue and carries oxygen in cold deep-sea water.' },
          { front: 'Mariana Trench', back: 'Deepest oceanic trench on Earth, reaching nearly 36,000 feet (10,984 m) at Challenger Deep.' },
          { front: 'Bioluminescence', back: 'Light produced by marine organisms through a luciferin-luciferase chemical reaction.' },
        ],
      },
      bgDark: 'linear-gradient(135deg, #0078d4, #004e8c)',
      bgLight: 'linear-gradient(135deg, #0ea5e9, #0284c7)',
      extraCss: `.fc-txt{font-weight:800;line-height:1.22;letter-spacing:-0.015em;font-size:clamp(14px,11.5vmin,44px)}.fc-txt.med{font-size:clamp(12px,8vmin,30px);font-weight:700;line-height:1.26}.fc-txt.sm{font-size:clamp(10px,6vmin,22px);font-weight:600;line-height:1.32}.fc-back{font-weight:700;line-height:1.3;color:#fff;font-size:clamp(12px,8.5vmin,32px)}.fc-back.med{font-size:clamp(11px,6.8vmin,24px)}.fc-back.sm{font-size:clamp(10px,5.6vmin,20px)}`,
      html: `<div class="tile"><div class="flip" id="flip">
        <div class="face">
          <div class="top"><span class="eyebrow" id="tp">FLASHCARD</span><span class="eyebrow" id="idx"></span></div>
          <div class="mid" style="justify-content:center"><div class="fc-txt" id="fr"></div></div>
          <div class="foot"><span id="tag">QUESTION</span><span id="cnt"></span></div>
        </div>
        <div class="face back" style="background:linear-gradient(135deg,#005a9e,#00345c)">
          <div class="top"><span class="eyebrow" id="tp2">ANSWER</span><span class="eyebrow" id="idx2"></span></div>
          <div class="mid" style="justify-content:center"><div class="fc-back" id="bk"></div></div>
          <div class="foot"><span>ANSWER</span><span id="cnt2"></span></div>
        </div>
      </div></div>`,
      js: `
let cards = [], pos = 0, flipped = false, manualFlip = null, lastSig = '', topicLabel = 'FLASHCARD';
function pickTxt(v) {
  if (v === null || v === undefined) return '';
  if (typeof v === 'object') return String(v.text || v.term || v.title || v.front || v.question || v.answer || v.definition || v.back || '').trim();
  return String(v).trim();
}
function normalizeCard(c) {
  if (!c || typeof c !== 'object') return null;
  const front = pickTxt(c.front ?? c.question ?? c.q ?? c.term ?? c.prompt ?? c.word ?? c.title);
  const back = pickTxt(c.back ?? c.answer ?? c.a ?? c.definition ?? c.def ?? c.response ?? c.explanation ?? c.detail);
  if (!front && !back) return null;
  return { front: front || 'Flashcard', back: back || front || '' };
}
function extractDeck(raw) {
  const r = raw && typeof raw === 'object' ? raw : {};
  const fd = r.flashcardDeck;
  const obj = fd && typeof fd === 'object' && !Array.isArray(fd) ? fd : r;
  const topic = pickTxt(r.topic || r.deckName || r.title || obj.topic || obj.deckName || obj.title) || 'FLASHCARD';
  let list = [];
  if (Array.isArray(fd)) list = fd;
  else if (Array.isArray(obj.cards)) list = obj.cards;
  else if (Array.isArray(obj.items)) list = obj.items;
  else if (Array.isArray(obj.deck)) list = obj.deck;
  else if (Array.isArray(r.cards)) list = r.cards;
  else if (Array.isArray(r.items)) list = r.items;
  else if (Array.isArray(r.deck)) list = r.deck;
  let norm = list.map(normalizeCard).filter(Boolean);
  if (!norm.length) {
    const single = normalizeCard(obj) || normalizeCard(r);
    if (single) norm = [single];
  }
  const manual = typeof obj.flipped === 'boolean' ? obj.flipped : (typeof r.flipped === 'boolean' ? r.flipped : null);
  return { topic, cards: norm, manual };
}
function fitText(id, base, text) {
  const el = document.getElementById(id);
  if (!el) return;
  const s = String(text || '');
  el.textContent = s;
  el.className = base + (s.length > 110 ? ' sm' : s.length > 42 ? ' med' : '');
}
function paint() {
  setText('tp', topicLabel);
  if (!cards.length) {
    setText('idx', ''); setText('idx2', ''); setText('cnt', ''); setText('cnt2', '');
    setText('tp2', 'ANSWER');
    fitText('fr', 'fc-txt', 'No flashcards loaded');
    fitText('bk', 'fc-back', 'Pass a topic and cards array to study.');
    return;
  }
  const c = cards[pos % cards.length];
  const progress = cards.length > 1 ? ((pos % cards.length) + 1) + ' / ' + cards.length : '';
  setText('idx', progress);
  setText('idx2', progress);
  setText('cnt', cards.length > 1 ? 'DECK' : '');
  setText('cnt2', cards.length > 1 ? 'DECK' : '');
  setText('tp2', topicLabel);
  fitText('fr', 'fc-txt', c.front);
  fitText('bk', 'fc-back', c.back);
}
function render(raw) {
  applyTheme(raw);
  const deck = extractDeck(raw);
  topicLabel = deck.topic;
  const sig = JSON.stringify({ topic: deck.topic, cards: deck.cards });
  if (sig !== lastSig) {
    lastSig = sig;
    cards = deck.cards;
    pos = 0;
    flipped = deck.manual === true;
    document.getElementById('flip').classList.toggle('flipped', flipped);
  }
  if (deck.manual !== null) {
    manualFlip = deck.manual;
    flipped = deck.manual;
    document.getElementById('flip').classList.toggle('flipped', flipped);
  } else {
    manualFlip = null;
  }
  paint();
}
render(window.HERMES_DATA || {});
window.addEventListener('hermes:data', e => render(e.detail || {}));
setInterval(() => {
  if (manualFlip !== null || !cards.length) return;
  const fl = document.getElementById('flip');
  if (!flipped) {
    flipped = true;
    fl.classList.add('flipped');
  } else {
    flipped = false;
    fl.classList.remove('flipped');
    if (cards.length > 1) {
      setTimeout(() => { if (manualFlip === null && !flipped) { pos = (pos + 1) % cards.length; paint(); } }, 450);
    }
  }
}, 7000);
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
      description: 'Multi-clue Jeopardy! Live Tile cycling through multiple question/answer pairs with automatic 3D answer reveal. Pass `{ topic, count? }` for real vector-store clues, or `{ jeopardyBoard: { categories, clues: [{ category, value, clue, answer }] } }`.',
      tags: ['jeopardy', 'game', 'trivia'],
      dataKeys: ['topic', 'count', 'clues', 'jeopardyBoard'],
      defaultData: {
        jeopardyBoard: {
          categories: ['SPACE', 'SCIENCE', 'HISTORY', 'MOVIES'],
          clues: [
            { category: 'SPACE', value: '$400', clue: 'This planet has a giant hexagonal jet-stream storm at its north pole.', answer: 'What is Saturn?' },
            { category: 'SCIENCE', value: '$600', clue: 'At atomic number 79, this malleable metal has the chemical symbol Au.', answer: 'What is gold?' },
            { category: 'HISTORY', value: '$800', clue: 'Completed in 1869, this Egyptian waterway connected the Mediterranean and Red Seas.', answer: 'What is the Suez Canal?' },
            { category: 'MOVIES', value: '$1000', clue: 'Denis Villeneuve directed this 2016 sci-fi film in which a linguist deciphers heptapod writing.', answer: 'What is Arrival?' },
          ],
        },
      },
      bgDark: 'linear-gradient(135deg, #0b18c8, #050a6e)',
      bgLight: 'linear-gradient(135deg, #1d4ed8, #1e40af)',
      extraCss: `.jval{color:#fde047;font-weight:900;letter-spacing:.04em}.jclue{font-family:Georgia,"Times New Roman",serif;font-weight:700;text-transform:uppercase;letter-spacing:.02em;text-shadow:0 2px 6px rgba(0,0,0,.55);line-height:1.26;font-size:clamp(11px,8.2vmin,28px)}.jclue.med{font-size:clamp(10px,6.6vmin,22px)}.jclue.sm{font-size:clamp(9px,5.4vmin,18px)}.jans{color:#fde047;font-weight:900;font-size:clamp(14px,12vmin,42px);line-height:1.15;text-shadow:0 2px 8px rgba(0,0,0,.45)}.jans.med{font-size:clamp(12px,8.5vmin,30px)}.jans.sm{font-size:clamp(11px,6.6vmin,22px)}`,
      html: `<div class="tile"><div class="flip" id="flip">
        <div class="face">
          <div class="top"><span class="eyebrow" id="cat">JEOPARDY!</span><span class="eyebrow jval" id="val">$400</span></div>
          <div class="mid" style="justify-content:center"><div class="jclue" id="clue"></div></div>
          <div class="foot"><span id="cats"></span><span id="idx"></span></div>
        </div>
        <div class="face back" style="background:linear-gradient(135deg,#04088a,#030552)">
          <div class="top"><span class="eyebrow jval" id="cat2">RESPONSE</span><span class="eyebrow jval" id="val2"></span></div>
          <div class="mid" style="justify-content:center"><div class="jans" id="ans"></div></div>
          <div class="foot"><span id="dd"></span><span id="idx2"></span></div>
        </div>
      </div></div>`,
      js: `
let clues = [], categories = [], pos = 0, flipped = false, manual = null, lastSig = '';
function fitClass(el, base, text) {
  if (!el) return;
  const s = String(text || '');
  el.textContent = s;
  el.className = base + (s.length > 130 ? ' sm' : s.length > 65 ? ' med' : '');
}
function normClue(c, fallbackCat) {
  if (!c || typeof c !== 'object') return null;
  const clue = String(c.clue || c.question || '').trim();
  const answer = String(c.answer || c.response || '').trim();
  if (!clue) return null;
  const rawVal = c.value;
  const val = typeof rawVal === 'string' && rawVal.startsWith('$') ? rawVal : ('$' + (Number(rawVal) || 400));
  return {
    category: String(c.category || fallbackCat || 'JEOPARDY!').toUpperCase(),
    value: val,
    clue,
    answer,
    dailyDouble: Boolean(c.dailyDouble),
    revealed: typeof c.revealed === 'boolean' ? c.revealed : null,
  };
}
function paint() {
  if (!clues.length) {
    setText('cat', 'JEOPARDY!'); setText('val', '$400');
    fitClass(document.getElementById('clue'), 'jclue', 'Pick a category and dollar amount!');
    setText('ans', ''); setText('idx', ''); setText('idx2', '');
    return;
  }
  const c = clues[pos % clues.length];
  const idxText = clues.length > 1 ? ((pos % clues.length) + 1) + ' / ' + clues.length : '';
  setText('cat', c.category || 'JEOPARDY!');
  setText('cat2', c.category || 'RESPONSE');
  setText('val', c.value || '$400');
  setText('val2', c.value || '$400');
  fitClass(document.getElementById('clue'), 'jclue', c.clue);
  fitClass(document.getElementById('ans'), 'jans', manual === false ? '' : c.answer);
  setText('cats', categories.slice(0, 3).join(' · '));
  setText('idx', idxText);
  setText('idx2', idxText);
  setText('dd', c.dailyDouble ? 'DAILY DOUBLE' : '');
}
function render(raw) {
  applyTheme(raw);
  const d = (raw && raw.jeopardyBoard) || raw || {};
  categories = Array.isArray(d.categories) ? d.categories.map(String) : [];
  const rawList = Array.isArray(d.clues) && d.clues.length
    ? d.clues
    : (Array.isArray(raw && raw.clues) && raw.clues.length ? raw.clues : (d.activeClue ? [d.activeClue] : []));
  const list = rawList.map(c => normClue(c, categories[0])).filter(Boolean);
  const hold = (raw && raw.waitForGuess === true) || d.waitForGuess === true;
  const revFlag = hold
    ? Boolean((raw && raw.revealed === true) || d.revealed === true || list[0]?.revealed === true)
    : (typeof d.activeClue?.revealed === 'boolean' && list.length === 1 ? d.activeClue.revealed : null);
  const sig = JSON.stringify({ list, categories });
  if (sig !== lastSig) {
    lastSig = sig;
    clues = list;
    pos = 0;
    flipped = revFlag === true;
    document.getElementById('flip').classList.toggle('flipped', flipped);
  }
  manual = revFlag;
  if (revFlag !== null) {
    flipped = revFlag;
    document.getElementById('flip').classList.toggle('flipped', flipped);
  }
  paint();
}
render(window.HERMES_DATA || {});
window.addEventListener('hermes:data', e => render(e.detail || {}));
setInterval(() => {
  if (manual !== null || !clues.length) return;
  const fl = document.getElementById('flip');
  if (!flipped) {
    if (!clues[pos % clues.length]?.answer) return;
    flipped = true;
    fl.classList.add('flipped');
  } else {
    flipped = false;
    fl.classList.remove('flipped');
    if (clues.length > 1) {
      setTimeout(() => { if (manual === null && !flipped) { pos = (pos + 1) % clues.length; paint(); } }, 450);
    }
  }
}, 7500);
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
