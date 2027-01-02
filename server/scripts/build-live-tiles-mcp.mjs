// Dedicated real-time Oliver MCP Live Tiles (8 tiles -> 11-oliver-mcp-live.json).
// Dropping ANY of these into set_panel/show_artifact automatically starts a live server-side
// MCP poller against Oliver's running MCP servers and streams updates in real time!

const MCP_VIEW_OVERLAY_CSS = `
.mcpv-overlay{position:absolute;inset:0;z-index:20;display:none;flex-direction:column;justify-content:space-between;padding:clamp(8px,5.5vmin,26px);gap:clamp(4px,2vmin,10px);box-sizing:border-box;background:inherit}
.mcpv-overlay.active{display:flex}
.mcpv-ok{color:#86efac;font-weight:800}.mcpv-warn{color:#fde047;font-weight:800}
`;

const MCP_VIEW_OVERLAY_JS = `
(function(){
  let ov = null;
  function paintMcpView(raw) {
    const v = raw && raw.mcpView;
    const tile = document.querySelector('.tile');
    if (!tile) return;
    if (!v || !v.viewTitle) {
      if (ov) ov.classList.remove('active');
      return;
    }
    if (!ov) {
      ov = document.createElement('div');
      ov.className = 'mcpv-overlay';
      ov.innerHTML = '<div class="top"><span class="eyebrow" id="mcpv_t"></span><span class="eyebrow" id="mcpv_b"></span></div>' +
        '<div class="mid"><div class="hero" id="mcpv_h" style="display:none"></div><div class="sub" id="mcpv_s" style="display:none"></div><div class="rows" id="mcpv_r"></div></div>' +
        '<div class="foot"><span id="mcpv_f"></span><span id="mcpv_u"></span></div>';
      const face = document.querySelector('.face');
      if (face) ov.style.background = getComputedStyle(face).background;
      tile.appendChild(ov);
    }
    ov.classList.add('active');
    const st = (id, val) => { const el = document.getElementById(id); if (el) el.textContent = val || ''; };
    st('mcpv_t', v.viewTitle);
    st('mcpv_b', v.badge);
    const hEl = document.getElementById('mcpv_h');
    if (hEl) { hEl.textContent = v.hero || ''; hEl.style.display = v.hero ? 'block' : 'none'; }
    const sEl = document.getElementById('mcpv_s');
    if (sEl) { sEl.textContent = v.subtitle || ''; sEl.style.display = v.subtitle ? 'block' : 'none'; }
    const rEl = document.getElementById('mcpv_r');
    if (rEl) {
      rEl.innerHTML = '';
      (Array.isArray(v.rows) ? v.rows : []).forEach(it => {
        const row = document.createElement('div'); row.className = 'row';
        const a = document.createElement('span'); a.textContent = String(it.left || '');
        const b = document.createElement('span'); b.textContent = String(it.right || '');
        if (it.tone === 'ok') b.className = 'mcpv-ok';
        else if (it.tone === 'warn') b.className = 'mcpv-warn';
        row.append(a, b); rEl.appendChild(row);
      });
    }
    st('mcpv_f', v.footer);
    st('mcpv_u', v.updatedAt ? new Date(v.updatedAt).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' }) : '');
  }
  paintMcpView(window.HERMES_DATA || {});
  window.addEventListener('hermes:data', e => paintMcpView(e.detail || {}));
})();
`;

export function buildOliverMcpTiles(baseTileArtifact) {
  const tileArtifact = (spec) =>
    baseTileArtifact({
      ...spec,
      dataKeys: Array.from(new Set([...(spec.dataKeys || []), 'view', 'query'])),
      extraCss: (spec.extraCss || '') + MCP_VIEW_OVERLAY_CSS,
      js: (spec.js || '') + '\n' + MCP_VIEW_OVERLAY_JS,
    });
  return [
    tileArtifact({
      slug: 'mcp-qbittorrent-live',
      name: 'qBittorrent Downloads Live MCP Monitor',
      description: 'Live qBittorrent torrent downloads & transfer speeds tile! Use whenever the user asks about torrents, downloads, seeding, download speeds, or free storage space.',
      tags: ['mcp-live', 'qbittorrent', 'torrents', 'downloads', 'seeding', 'transfers'],
      dataKeys: ['mcp_qbittorrent', 'downloads'],
      defaultData: {},
      bgDark: 'linear-gradient(135deg, #0f766e, #064e3b)',
      bgLight: 'linear-gradient(135deg, #14b8a6, #0f766e)',
      html: `<div class="tile"><div class="flip" id="flip">
        <div class="face">
          <div class="top"><span class="eyebrow">QBITTORRENT</span><span class="eyebrow" id="free"></span></div>
          <div class="mid" style="justify-content:center">
            <div class="hero" id="spd">—</div>
            <div class="sub" id="sub">Connecting to Oliver MCP…</div>
          </div>
          <div class="foot"><span id="cnt"></span><span id="upd"></span></div>
        </div>
        <div class="face back">
          <div class="top"><span class="eyebrow">TORRENTS</span><span class="eyebrow" id="dht"></span></div>
          <div class="mid"><div class="rows" id="rows"></div></div>
        </div>
      </div></div>`,
      js: `
let hasList = false;
function render(raw) {
  applyTheme(raw);
  const d = (raw && (raw.mcp_qbittorrent || raw.downloads)) || {};
  if (!d.updatedAt && d.totalTorrents === undefined) return;
  setText('free', d.freeSpace ? d.freeSpace + ' free' : '');
  setText('spd', d.activeDownloads > 0 ? (d.downloadSpeed || '0 B/s') : (d.totalTorrents + ' Active'));
  setText('sub', d.activeDownloads > 0 ? d.activeDownloads + ' downloading · ↑ ' + (d.uploadSpeed || '0 B/s') : ('↓ ' + (d.downloadSpeed || '0 B/s') + ' · ↑ ' + (d.uploadSpeed || '0 B/s')));
  setText('cnt', d.items && d.items[0] ? d.items[0].name.slice(0, 26) : 'Queue empty');
  setText('dht', d.dhtNodes ? d.dhtNodes + ' DHT' : '');
  setText('upd', d.updatedAt ? new Date(d.updatedAt).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' }) : '');
  const list = Array.isArray(d.items) ? d.items : [];
  hasList = list.length > 0;
  const rows = document.getElementById('rows'); rows.innerHTML = '';
  list.slice(0, 5).forEach(t => {
    const r = document.createElement('div'); r.className = 'row';
    const a = document.createElement('span'); a.textContent = String(t.name || '').slice(0, 26);
    const b = document.createElement('span'); b.textContent = t.progress + '% · ' + (t.size || t.state || '');
    r.append(a, b); rows.appendChild(r);
  });
}
render(window.HERMES_DATA || {});
window.addEventListener('hermes:data', e => render(e.detail || {}));
setInterval(() => { if (hasList) document.getElementById('flip').classList.toggle('flipped'); }, 7500);
`,
    }),
    tileArtifact({
      slug: 'mcp-jellyfin-live',
      name: 'Jellyfin Now Playing Movies & TV Live Tile',
      description: 'NOW PLAYING Jellyfin home media server (local movies & TV shows) tile! Use whenever the user plays, watches, or searches their local Jellyfin movie/TV library, active streams, or recently added shows.',
      tags: ['mcp-live', 'jellyfin', 'now-playing', 'movies', 'tv', 'watch', 'media-server'],
      dataKeys: ['mcp_jellyfin'],
      defaultData: {},
      bgDark: 'linear-gradient(135deg, #4338ca, #1e1b4b)',
      bgLight: 'linear-gradient(135deg, #6366f1, #4338ca)',
      html: `<div class="tile"><div class="flip" id="flip">
        <div class="face">
          <div class="top"><span class="eyebrow">JELLYFIN</span><span class="eyebrow" id="st">LIVE</span></div>
          <div class="mid" style="justify-content:center">
            <div class="big" id="title">Connecting…</div>
            <div class="sub" id="sub"></div>
          </div>
          <div class="foot"><span id="sess"></span><span id="upd"></span></div>
        </div>
        <div class="face back">
          <div class="top"><span class="eyebrow">RECENTLY ADDED</span></div>
          <div class="mid"><div class="rows" id="rows"></div></div>
        </div>
      </div></div>`,
      js: `
let hasBack = false;
function render(raw) {
  applyTheme(raw);
  const d = (raw && raw.mcp_jellyfin) || {};
  if (!d.updatedAt) return;
  if (d.isPlaying) {
    setText('st', d.isPaused ? 'PAUSED' : 'PLAYING');
    setText('title', d.nowPlayingSeries ? d.nowPlayingSeries + ' · ' + d.nowPlayingTitle : d.nowPlayingTitle);
    setText('sub', [d.deviceName, d.userName].filter(Boolean).join(' · '));
  } else {
    setText('st', 'IDLE');
    setText('title', 'Nothing Playing');
    setText('sub', (d.totalSessions || 0) + ' connected clients');
  }
  setText('sess', d.sessions && d.sessions[0] ? d.sessions[0].device : '');
  setText('upd', new Date(d.updatedAt).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' }));
  const rec = Array.isArray(d.recent) ? d.recent : [];
  hasBack = rec.length > 0;
  const rows = document.getElementById('rows'); rows.innerHTML = '';
  rec.slice(0, 5).forEach(it => {
    const r = document.createElement('div'); r.className = 'row';
    const a = document.createElement('span'); a.textContent = String(it.title || '').slice(0, 30);
    const b = document.createElement('span'); b.textContent = String(it.year || it.type || '');
    r.append(a, b); rows.appendChild(r);
  });
}
render(window.HERMES_DATA || {});
window.addEventListener('hermes:data', e => render(e.detail || {}));
setInterval(() => { if (hasBack) document.getElementById('flip').classList.toggle('flipped'); }, 8000);
`,
    }),
    tileArtifact({
      slug: 'mcp-audiobookshelf-live',
      name: 'Audiobookshelf Now Playing Audiobook Live Tile',
      description: 'NOW PLAYING Audiobookshelf audiobook & podcast player tile! Use whenever the user asks about audiobooks, resumes listening, searches authors/narrators/series, or checks audiobook listening progress.',
      tags: ['mcp-live', 'audiobookshelf', 'audiobooks', 'now-playing', 'podcasts', 'listening', 'books'],
      dataKeys: ['mcp_audiobookshelf', 'audiobook'],
      defaultData: {},
      bgDark: 'linear-gradient(135deg, #9a3412, #431407)',
      bgLight: 'linear-gradient(135deg, #ea580c, #9a3412)',
      html: `<div class="tile"><div class="flip" id="flip">
        <div class="face">
          <div class="top"><span class="eyebrow">AUDIOBOOKSHELF</span><span class="eyebrow" id="hrs"></span></div>
          <div class="mid" style="justify-content:center">
            <div class="big" id="title">Connecting…</div>
            <div class="sub" id="auth"></div>
            <div class="bar-track" id="bw" style="display:none"><div class="bar-fill" id="bf" style="width:0%"></div></div>
          </div>
          <div class="foot"><span id="dur"></span><span id="cnt"></span></div>
        </div>
        <div class="face back">
          <div class="top"><span class="eyebrow">IN PROGRESS</span></div>
          <div class="mid"><div class="rows" id="rows"></div></div>
        </div>
      </div></div>`,
      js: `
let hasBooks = false;
function render(raw) {
  applyTheme(raw);
  const d = (raw && (raw.mcp_audiobookshelf || raw.audiobook)) || {};
  if (!d.updatedAt && !d.title) return;
  setText('hrs', d.totalListeningTime || '');
  setText('title', d.title || 'Audiobookshelf');
  setText('auth', [d.author, d.chapter].filter(Boolean).join(' · '));
  setText('dur', d.duration || '');
  setText('cnt', d.inProgressCount ? d.inProgressCount + ' in progress' : '');
  if (d.progressPercent !== undefined) {
    document.getElementById('bw').style.display = 'block';
    document.getElementById('bf').style.width = Math.max(0, Math.min(100, d.progressPercent)) + '%';
  }
  const books = Array.isArray(d.books) ? d.books : [];
  hasBooks = books.length > 0;
  const rows = document.getElementById('rows'); rows.innerHTML = '';
  books.slice(0, 5).forEach(b => {
    const r = document.createElement('div'); r.className = 'row';
    const a = document.createElement('span'); a.textContent = String(b.title || '').slice(0, 28);
    const c = document.createElement('span'); c.textContent = b.progress ? b.progress + '%' : b.duration;
    r.append(a, c); rows.appendChild(r);
  });
}
render(window.HERMES_DATA || {});
window.addEventListener('hermes:data', e => render(e.detail || {}));
setInterval(() => { if (hasBooks) document.getElementById('flip').classList.toggle('flipped'); }, 8000);
`,
    }),
    tileArtifact({
      slug: 'mcp-navidrome-live',
      name: 'Navidrome Now Playing Music Live Tile',
      description: 'NOW PLAYING Navidrome personal music library & album player tile! Shows live playing song, artist, album cover art, track count, and newest albums on flip — use for music playback, song/artist/album searches, or listening sessions.',
      tags: ['mcp-live', 'navidrome', 'music', 'now-playing', 'song', 'album', 'artist', 'playback'],
      dataKeys: ['mcp_navidrome'],
      defaultData: {},
      bgDark: 'linear-gradient(135deg, #b4009e, #4a044e)',
      bgLight: 'linear-gradient(135deg, #db2777, #9d174d)',
      extraCss: `.eq{display:inline-flex;align-items:flex-end;gap:2px;height:12px;margin-right:6px}.eq i{display:block;width:3px;background:#f9a8d4;animation:eqb .8s ease-in-out infinite alternate}.eq i:nth-child(2){animation-delay:.2s}.eq i:nth-child(3){animation-delay:.4s}@keyframes eqb{from{height:3px}to{height:12px}}`,
      html: `<div class="tile"><div class="flip" id="flip">
        <div class="face" style="padding:0">
          <img class="photo-bg" id="art" alt="" style="display:none;filter:brightness(.55) saturate(1.15)"/>
          <div class="photo-scrim" id="scrim" style="display:none"></div>
          <div class="photo-fg">
            <div class="top"><span class="eyebrow" id="hdr">NAVIDROME</span><span class="eyebrow" id="cnt"></span></div>
            <div class="mid" style="justify-content:flex-end">
              <div class="big" id="title">Connecting…</div>
              <div class="sub" id="sub"></div>
            </div>
            <div class="foot"><span id="pl"></span><span id="upd"></span></div>
          </div>
        </div>
        <div class="face back">
          <div class="top"><span class="eyebrow">NEWEST ALBUMS</span><span class="eyebrow" id="ver"></span></div>
          <div class="mid"><div class="rows" id="rows"></div></div>
        </div>
      </div></div>`,
      js: `
let hasAlb = false;
function render(raw) {
  applyTheme(raw);
  const d = (raw && raw.mcp_navidrome) || {};
  if (!d.updatedAt) return;
  setText('cnt', d.songCount ? d.songCount.toLocaleString() + ' TRACKS' : '');
  const hdr = document.getElementById('hdr');
  if (d.isPlaying && d.title) {
    hdr.innerHTML = '<span class="eq"><i></i><i></i><i></i></span>NOW PLAYING';
    setText('title', d.title);
    setText('sub', [d.artist, d.album].filter(Boolean).join(' · '));
    setText('pl', d.player || 'Navidrome');
  } else {
    hdr.textContent = 'NAVIDROME';
    setText('title', 'Music Library Ready');
    setText('sub', d.albums && d.albums[0] ? 'Latest: ' + d.albums[0].name + ' — ' + d.albums[0].artist : 'Idle');
    setText('pl', d.version ? 'v' + d.version.split(' ')[0] : 'Navidrome');
  }
  setText('ver', d.version ? 'v' + d.version.split(' ')[0] : '');
  setText('upd', new Date(d.updatedAt).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' }));
  const art = document.getElementById('art'), scrim = document.getElementById('scrim');
  const cu = safeUrl(d.coverUrl || '');
  if (cu) { art.src = cu; art.style.display = 'block'; scrim.style.display = 'block'; }
  else { art.style.display = 'none'; scrim.style.display = 'none'; }
  const albs = Array.isArray(d.albums) ? d.albums : [];
  hasAlb = albs.length > 0;
  const rows = document.getElementById('rows'); rows.innerHTML = '';
  albs.slice(0, 5).forEach(a => {
    const r = document.createElement('div'); r.className = 'row';
    const x = document.createElement('span'); x.textContent = String(a.name || '').slice(0, 26);
    const y = document.createElement('span'); y.textContent = String(a.artist || '').slice(0, 18);
    r.append(x, y); rows.appendChild(r);
  });
}
render(window.HERMES_DATA || {});
window.addEventListener('hermes:data', e => render(e.detail || {}));
setInterval(() => { if (hasAlb) document.getElementById('flip').classList.toggle('flipped'); }, 9000);
`,
    }),
    tileArtifact({
      slug: 'mcp-docker-live',
      name: 'Docker Fleet Live MCP Monitor',
      description: 'Real-time Docker Logs MCP Live Tile! Automatically polls Docker Logs MCP (:3101/mcp) every 30s for container counts across your Docker hosts and live 1-hour error counts on flip.',
      tags: ['mcp-live', 'docker', 'homelab'],
      dataKeys: ['mcp_docker'],
      defaultData: {},
      bgDark: 'linear-gradient(135deg, #0078d4, #004e8c)',
      bgLight: 'linear-gradient(135deg, #0ea5e9, #0284c7)',
      html: `<div class="tile"><div class="flip" id="flip">
        <div class="face">
          <div class="top"><span class="eyebrow">DOCKER FLEET</span><span class="eyebrow" id="err"></span></div>
          <div class="mid" style="justify-content:center">
            <div class="hero" id="tot">—</div>
            <div class="sub" id="hosts">Connecting to Docker MCP…</div>
          </div>
          <div class="foot"><span>Live Containers</span><span id="upd"></span></div>
        </div>
        <div class="face back">
          <div class="top"><span class="eyebrow">1H LOG ERRORS</span></div>
          <div class="mid"><div class="rows" id="rows"></div></div>
        </div>
      </div></div>`,
      js: `
let hasBack = false;
function render(raw) {
  applyTheme(raw);
  const d = (raw && raw.mcp_docker) || {};
  if (!d.updatedAt) return;
  setText('tot', String(d.totalContainers ?? '—'));
  setText('err', d.errorLines1h ? d.errorLines1h + ' err/1h' : 'CLEAN');
  const h = Array.isArray(d.hosts) ? d.hosts.map(x => x.host + ' ' + x.count).join(' · ') : '';
  setText('hosts', h || 'Docker Hosts');
  setText('upd', new Date(d.updatedAt).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' }));
  const list = Array.isArray(d.containers) ? d.containers : [];
  hasBack = list.length > 0;
  const rows = document.getElementById('rows'); rows.innerHTML = '';
  list.slice(0, 5).forEach(c => {
    const r = document.createElement('div'); r.className = 'row';
    const a = document.createElement('span'); a.textContent = String(c.name || '').slice(0, 28);
    const b = document.createElement('span'); b.textContent = String(c.state || '');
    r.append(a, b); rows.appendChild(r);
  });
}
render(window.HERMES_DATA || {});
window.addEventListener('hermes:data', e => render(e.detail || {}));
setInterval(() => { if (hasBack) document.getElementById('flip').classList.toggle('flipped'); }, 8000);
`,
    }),
    tileArtifact({
      slug: 'mcp-router-live',
      name: 'ASUS Router Live MCP Monitor',
      description: 'Real-time ASUS Router MCP Live Tile! Automatically polls Oliver ASUS Router MCP (:19121/mcp) every 30s for connected devices, RAM, load average, uptime, VPN status, and LAN client list on flip.',
      tags: ['mcp-live', 'router', 'network', 'oliver'],
      dataKeys: ['mcp_router'],
      defaultData: {},
      bgDark: 'linear-gradient(135deg, #008272, #004d43)',
      bgLight: 'linear-gradient(135deg, #0d9488, #0f766e)',
      html: `<div class="tile"><div class="flip" id="flip">
        <div class="face">
          <div class="top"><span class="eyebrow">ASUS ROUTER</span><span class="eyebrow" id="vpn"></span></div>
          <div class="mid" style="justify-content:center">
            <div class="hero" id="cl">—</div>
            <div class="sub" id="sub">Connecting…</div>
          </div>
          <div class="foot"><span id="up"></span><span id="ram"></span></div>
        </div>
        <div class="face back">
          <div class="top"><span class="eyebrow">LAN DEVICES</span><span class="eyebrow" id="devcnt"></span></div>
          <div class="mid"><div class="rows" id="rows"></div></div>
        </div>
      </div></div>`,
      js: `
let hasDevs = false;
function render(raw) {
  applyTheme(raw);
  const d = (raw && raw.mcp_router) || {};
  if (!d.updatedAt) return;
  setText('cl', String(d.clients ?? '—'));
  setText('sub', 'Connected devices' + (d.loadAvg ? ' · Load ' + d.loadAvg : ''));
  setText('vpn', d.vpnStatus || 'ONLINE');
  setText('up', d.uptime ? 'Up ' + d.uptime : '');
  setText('ram', d.ramPercent !== null && d.ramPercent !== undefined ? 'RAM ' + d.ramPercent + '%' : '');
  const list = Array.isArray(d.devices) ? d.devices : [];
  hasDevs = list.length > 0;
  setText('devcnt', list.length ? list.length + ' ONLINE' : '');
  const rows = document.getElementById('rows'); rows.innerHTML = '';
  list.forEach(dev => {
    const r = document.createElement('div'); r.className = 'row';
    const a = document.createElement('span'); a.textContent = String(dev.name || dev.ip || '');
    const b = document.createElement('span'); b.textContent = String(dev.ip || '');
    r.append(a, b); rows.appendChild(r);
  });
}
render(window.HERMES_DATA || {});
window.addEventListener('hermes:data', e => render(e.detail || {}));
setInterval(() => { if (hasDevs) document.getElementById('flip').classList.toggle('flipped'); }, 10000);
`,
    }),
    tileArtifact({
      slug: 'mcp-media-mover-live',
      name: 'Media Mover Live MCP Monitor',
      description: 'Real-time Media Mover MCP Live Tile! Automatically polls Oliver Media Mover MCP (:9120/mcp) every 30s for finished downloads waiting to be filed into Jellyfin/Audiobookshelf.',
      tags: ['mcp-live', 'media-mover', 'downloads', 'oliver'],
      dataKeys: ['mcp_media_mover'],
      defaultData: {},
      bgDark: 'linear-gradient(135deg, #d97706, #92400e)',
      bgLight: 'linear-gradient(135deg, #f59e0b, #d97706)',
      html: `<div class="tile"><div class="face">
        <div class="top"><span class="eyebrow">MEDIA MOVER</span><span class="eyebrow" id="cnt"></span></div>
        <div class="mid"><div class="rows" id="rows"></div><div class="sub" id="empty">Downloads folder is clean</div></div>
      </div></div>`,
      js: `
function render(raw) {
  applyTheme(raw);
  const d = (raw && raw.mcp_media_mover) || {};
  if (!d.updatedAt) return;
  const list = Array.isArray(d.items) ? d.items : [];
  setText('cnt', list.length ? list.length + ' WAITING' : 'CLEAR');
  const rows = document.getElementById('rows'), empty = document.getElementById('empty');
  rows.innerHTML = ''; empty.style.display = list.length ? 'none' : 'block';
  list.slice(0, 4).forEach(it => {
    const r = document.createElement('div'); r.className = 'row';
    const a = document.createElement('span'); a.textContent = String(it.name || '').slice(0, 26);
    const b = document.createElement('span'); b.textContent = [it.size, it.detectedType].filter(Boolean).join(' · ');
    r.append(a, b); rows.appendChild(r);
  });
}
render(window.HERMES_DATA || {});
window.addEventListener('hermes:data', e => render(e.detail || {}));
`,
    }),
    tileArtifact({
      slug: 'mcp-vectors-live',
      name: 'Vector Store Live MCP Monitor',
      description: 'Real-time Vector Store MCP Live Tile! Automatically polls Oliver Vector Store MCP (:8340/mcp) every 60s for indexed libraries and total embedded records.',
      tags: ['mcp-live', 'vectors', 'memory', 'oliver'],
      dataKeys: ['mcp_vectors'],
      defaultData: {},
      bgDark: 'linear-gradient(135deg, #6d28d9, #3b0764)',
      bgLight: 'linear-gradient(135deg, #7c3aed, #5b21b6)',
      html: `<div class="tile"><div class="flip" id="flip">
        <div class="face">
          <div class="top"><span class="eyebrow">VECTOR STORE</span><span class="eyebrow" id="libs"></span></div>
          <div class="mid" style="justify-content:center">
            <div class="hero" id="tot">—</div>
            <div class="sub">Indexed semantic vectors</div>
          </div>
          <div class="foot"><span>Oliver Memory</span><span id="upd"></span></div>
        </div>
        <div class="face back">
          <div class="top"><span class="eyebrow">LIBRARIES</span></div>
          <div class="mid"><div class="rows" id="rows"></div></div>
        </div>
      </div></div>`,
      js: `
let hasLibs = false;
function render(raw) {
  applyTheme(raw);
  const d = (raw && raw.mcp_vectors) || {};
  if (!d.updatedAt) return;
  setText('tot', Number(d.totalRecords || 0).toLocaleString());
  setText('libs', (d.totalLibraries || 0) + ' LIBS');
  setText('upd', new Date(d.updatedAt).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' }));
  const list = Array.isArray(d.libraries) ? d.libraries : [];
  hasLibs = list.length > 0;
  const rows = document.getElementById('rows'); rows.innerHTML = '';
  list.slice(0, 5).forEach(l => {
    const r = document.createElement('div'); r.className = 'row';
    const a = document.createElement('span'); a.textContent = String(l.name || '').slice(0, 26);
    const b = document.createElement('span'); b.textContent = Number(l.count || 0).toLocaleString();
    r.append(a, b); rows.appendChild(r);
  });
}
render(window.HERMES_DATA || {});
window.addEventListener('hermes:data', e => render(e.detail || {}));
setInterval(() => { if (hasLibs) document.getElementById('flip').classList.toggle('flipped'); }, 8000);
`,
    }),
    tileArtifact({
      slug: 'mcp-smart-plugs-live',
      name: 'Smart Plugs Live MCP Monitor',
      description: 'Real-time Home Assistant Smart Plugs & Switches Live Tile! Automatically polls Home Assistant MCP (:8123/api/mcp) every 15s for live smart plug and switch states and flips to lights.',
      tags: ['mcp-live', 'home-assistant', 'smart-plugs', 'switches'],
      dataKeys: ['mcp_smart_plugs'],
      defaultData: {},
      bgDark: 'linear-gradient(135deg, #107c10, #074707)',
      bgLight: 'linear-gradient(135deg, #16a34a, #15803d)',
      extraCss: `.on-dot{color:#86efac;font-weight:800}.off-dot{opacity:.55}`,
      html: `<div class="tile"><div class="flip" id="flip">
        <div class="face">
          <div class="top"><span class="eyebrow">SMART PLUGS</span><span class="eyebrow" id="cnt"></span></div>
          <div class="mid"><div class="rows" id="rows"></div><div class="sub" id="empty">Connecting to Home Assistant…</div></div>
          <div class="foot"><span>Home Assistant</span><span id="upd"></span></div>
        </div>
        <div class="face back">
          <div class="top"><span class="eyebrow">LIGHTS</span><span class="eyebrow" id="lcnt"></span></div>
          <div class="mid"><div class="rows" id="lrows"></div></div>
        </div>
      </div></div>`,
      js: `
let hasLights = false;
function render(raw) {
  applyTheme(raw);
  const d = (raw && raw.mcp_smart_plugs) || {};
  if (!d.updatedAt) return;
  const plugs = Array.isArray(d.plugs) ? d.plugs : [];
  const lights = Array.isArray(d.lights) ? d.lights : [];
  setText('cnt', (d.plugsOn ?? 0) + '/' + plugs.length + ' ON');
  setText('lcnt', (d.lightsOn ?? 0) + '/' + lights.length + ' ON');
  setText('upd', new Date(d.updatedAt).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' }));
  const rows = document.getElementById('rows'), empty = document.getElementById('empty');
  rows.innerHTML = ''; empty.style.display = plugs.length ? 'none' : 'block';
  plugs.slice(0, 6).forEach(p => {
    const r = document.createElement('div'); r.className = 'row';
    const a = document.createElement('span'); a.textContent = String(p.name || '');
    const b = document.createElement('span'); b.className = p.on ? 'on-dot' : 'off-dot'; b.textContent = p.on ? 'ON' : 'OFF';
    r.append(a, b); rows.appendChild(r);
  });
  hasLights = lights.length > 0;
  const lrows = document.getElementById('lrows'); lrows.innerHTML = '';
  lights.slice(0, 6).forEach(l => {
    const r = document.createElement('div'); r.className = 'row';
    const a = document.createElement('span'); a.textContent = String(l.name || '');
    const b = document.createElement('span'); b.className = l.on ? 'on-dot' : 'off-dot'; b.textContent = l.on ? 'ON' : 'OFF';
    r.append(a, b); lrows.appendChild(r);
  });
}
render(window.HERMES_DATA || {});
window.addEventListener('hermes:data', e => render(e.detail || {}));
setInterval(() => { if (hasLights) document.getElementById('flip').classList.toggle('flipped'); }, 8500);
`,
    }),
    tileArtifact({
      slug: 'mcp-music-assistant-live',
      name: 'Music Assistant Now Playing & Speakers Live Tile',
      description: 'NOW PLAYING music player & smart speakers Live Tile! Shows the live song, artist, album cover art, active Echo/speaker name & volume via Music Assistant — use whenever the user plays music, pauses/skips tracks, asks what is playing, or adjusts speaker volume.',
      tags: ['mcp-live', 'music-assistant', 'now-playing', 'music', 'playback', 'song', 'speakers', 'echo'],
      dataKeys: ['mcp_music_assistant'],
      defaultData: {},
      bgDark: 'linear-gradient(135deg, #7c3aed, #2e1065)',
      bgLight: 'linear-gradient(135deg, #8b5cf6, #6d28d9)',
      extraCss: `.eq{display:inline-flex;align-items:flex-end;gap:2px;height:12px;margin-right:6px}.eq i{display:block;width:3px;background:#c4b5fd;animation:eqb .8s ease-in-out infinite alternate}.eq i:nth-child(2){animation-delay:.2s}.eq i:nth-child(3){animation-delay:.4s}@keyframes eqb{from{height:3px}to{height:12px}}`,
      html: `<div class="tile"><div class="flip" id="flip">
        <div class="face" style="padding:0">
          <img class="photo-bg" id="art" alt="" style="display:none;filter:brightness(.55) saturate(1.15)"/>
          <div class="photo-scrim" id="scrim" style="display:none"></div>
          <div class="photo-fg">
            <div class="top"><span class="eyebrow" id="hdr">MUSIC ASSISTANT</span><span class="eyebrow" id="cnt"></span></div>
            <div class="mid" style="justify-content:flex-end"><div class="big" id="title">Connecting…</div><div class="sub" id="sub"></div></div>
            <div class="foot"><span id="pl"></span><span id="upd"></span></div>
          </div>
        </div>
        <div class="face back">
          <div class="top"><span class="eyebrow">SPEAKERS &amp; VOLUME</span></div>
          <div class="mid"><div class="rows" id="rows"></div></div>
        </div>
      </div></div>`,
      js: `
let hasSpk = false;
function render(raw) {
  applyTheme(raw);
  const d = (raw && raw.mcp_music_assistant) || {};
  if (!d.updatedAt) return;
  const hdr = document.getElementById('hdr');
  const volTag = d.activeVolume !== undefined ? ' · ' + d.activeVolume + '%' : '';
  setText('cnt', d.isPlaying ? 'LIVE' + volTag : (d.playerCount || 0) + ' SPEAKERS');
  if (d.title) {
    hdr.innerHTML = d.isPlaying ? '<span class="eq"><i></i><i></i><i></i></span>NOW PLAYING' : 'LAST PLAYED';
    setText('title', d.title);
    setText('sub', [d.artist, d.album].filter(Boolean).join(' · '));
    setText('pl', d.activePlayer || 'Music Assistant');
  } else {
    hdr.textContent = 'MUSIC ASSISTANT';
    setText('title', 'Speakers Idle');
    setText('sub', (d.playerCount || 0) + ' players ready');
    setText('pl', 'Music Assistant');
  }
  const art = document.getElementById('art'), scrim = document.getElementById('scrim');
  const cu = safeUrl(d.coverUrl || '');
  if (cu) { art.src = cu; art.style.display = 'block'; scrim.style.display = 'block'; }
  else { art.style.display = 'none'; scrim.style.display = 'none'; }
  setText('upd', new Date(d.updatedAt).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' }));
  const groups = Array.isArray(d.groups) ? d.groups : [];
  hasSpk = groups.length > 0;
  const rows = document.getElementById('rows'); rows.innerHTML = '';
  groups.slice(0, 5).forEach(g => {
    const r = document.createElement('div'); r.className = 'row';
    const a = document.createElement('span'); a.textContent = String(g.name || '');
    const b = document.createElement('span'); b.textContent = (g.state === 'playing' ? '▶ ' : '') + (g.volume !== undefined ? g.volume + '%' : String(g.state || 'idle'));
    r.append(a, b); rows.appendChild(r);
  });
}
render(window.HERMES_DATA || {});
window.addEventListener('hermes:data', e => render(e.detail || {}));
setInterval(() => { if (hasSpk) document.getElementById('flip').classList.toggle('flipped'); }, 9000);
`,
    }),
    tileArtifact({
      slug: 'mcp-beszel-live',
      name: 'Beszel Machine Telemetry Live Monitor',
      description: 'Real-time Beszel server & machine stats Live Tile! Automatically polls Beszel Hub (:8090) every 15s for live CPU, RAM, Disk, Temp, GPU & Uptime across all monitored machines. Pass `{}` for fleet overview or `{ host: "<hostname>" }` for a single machine focus!',
      tags: ['mcp-live', 'beszel', 'telemetry', 'cpu', 'ram', 'servers', 'homelab'],
      dataKeys: ['mcp_beszel', 'host'],
      defaultData: {},
      bgDark: 'linear-gradient(135deg, #0f766e, #134e4a)',
      bgLight: 'linear-gradient(135deg, #0d9488, #0f766e)',
      extraCss: `.m-bar{height:clamp(5px,1.5vmin,8px);border-radius:99px;background:rgba(255,255,255,.18);overflow:hidden;margin-top:4px}.m-fill{height:100%;background:#5eead4;border-radius:99px;transition:width .5s ease}.m-fill.warn{background:#fbbf24}.m-fill.hot{background:#fb7185}.stat-grid{display:grid;grid-template-columns:1fr 1fr;gap:clamp(6px,2vmin,12px)}.stat-box{background:var(--chip);padding:clamp(6px,2vmin,12px);border-radius:4px}.stat-lbl{font-size:clamp(9px,4.5vmin,13px);opacity:.78;text-transform:uppercase;letter-spacing:.06em;font-weight:700}.stat-val{font-size:clamp(14px,11vmin,32px);font-weight:800;line-height:1.1;margin-top:2px}`,
      html: `<div class="tile"><div class="flip" id="flip">
        <div class="face">
          <div class="top"><span class="eyebrow" id="hdr">BESZEL FLEET</span><span class="eyebrow" id="cnt"></span></div>
          <div class="mid" id="frontMid"><div class="rows" id="rows"></div><div class="stat-grid" id="singleGrid" style="display:none"></div></div>
          <div class="foot"><span id="ftLeft">Beszel Live</span><span id="upd"></span></div>
        </div>
        <div class="face back">
          <div class="top"><span class="eyebrow" id="hdr2">DISK &amp; TEMPS</span><span class="eyebrow" id="up2"></span></div>
          <div class="mid"><div class="rows" id="brows"></div></div>
        </div>
      </div></div>`,
      js: `
let hasBack = false;
function barCls(pct) { return pct >= 85 ? 'hot' : pct >= 65 ? 'warn' : ''; }
function render(raw) {
  applyTheme(raw);
  const d = (raw && raw.mcp_beszel) || {};
  const machines = Array.isArray(d.machines) ? d.machines : [];
  if (!machines.length) return;
  const hostFilter = String((raw && raw.host) || '').toLowerCase().trim();
  const target = hostFilter ? machines.find(m => m.name.toLowerCase().includes(hostFilter)) : null;
  setText('upd', d.updatedAt ? new Date(d.updatedAt).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' }) : '');
  const rows = document.getElementById('rows');
  const grid = document.getElementById('singleGrid');
  const brows = document.getElementById('brows');
  rows.innerHTML = ''; grid.innerHTML = ''; brows.innerHTML = '';
  if (target) {
    setText('hdr', target.name.toUpperCase());
    setText('cnt', target.up ? 'ONLINE' : 'OFFLINE');
    setText('ftLeft', 'Up ' + (target.uptime || '—'));
    setText('hdr2', target.name.toUpperCase() + ' DETAILS');
    setText('up2', target.threads ? target.threads + 'T' : '');
    rows.style.display = 'none'; grid.style.display = 'grid';
    [
      ['CPU', target.cpu + '%', target.cpu],
      ['RAM', target.mem + '%', target.mem],
      ['DISK', target.disk + '%', target.disk],
      ['TEMP', target.temp !== null ? target.temp + '°C' : (target.gpu !== null ? target.gpu + '% GPU' : '—'), target.temp || 0],
    ].forEach(([lbl, val, pct]) => {
      const box = document.createElement('div'); box.className = 'stat-box';
      const l = document.createElement('div'); l.className = 'stat-lbl'; l.textContent = lbl;
      const v = document.createElement('div'); v.className = 'stat-val'; v.textContent = val;
      const bar = document.createElement('div'); bar.className = 'm-bar';
      const fill = document.createElement('div'); fill.className = 'm-fill ' + barCls(pct);
      fill.style.width = Math.min(100, Math.max(4, pct)) + '%';
      bar.appendChild(fill); box.append(l, v, bar); grid.appendChild(box);
    });
    const details = [
      ['Load Avg', Array.isArray(target.load) && target.load.length ? target.load.join(' / ') : '—'],
      ['Uptime', target.uptime || '—'],
      ['GPU', target.gpu !== null ? target.gpu + '%' : 'N/A'],
      ['Status', target.status.toUpperCase()],
    ];
    details.forEach(([k, v]) => {
      const r = document.createElement('div'); r.className = 'row';
      const a = document.createElement('span'); a.textContent = k;
      const b = document.createElement('span'); b.textContent = v;
      r.append(a, b); brows.appendChild(r);
    });
    hasBack = true;
  } else {
    setText('hdr', 'BESZEL MACHINES');
    setText('cnt', (d.onlineCount || 0) + '/' + (d.totalCount || machines.length) + ' UP');
    setText('ftLeft', 'Live Telemetry');
    setText('hdr2', 'DISK & TEMPS');
    setText('up2', '');
    rows.style.display = 'flex'; grid.style.display = 'none';
    machines.slice(0, 5).forEach(m => {
      const r = document.createElement('div'); r.className = 'row';
      const a = document.createElement('span'); a.textContent = String(m.name || '');
      const b = document.createElement('span'); b.textContent = m.up ? ('CPU ' + Math.round(m.cpu) + '% · RAM ' + Math.round(m.mem) + '%') : 'OFFLINE';
      r.append(a, b); rows.appendChild(r);

      const br = document.createElement('div'); br.className = 'row';
      const ba = document.createElement('span'); ba.textContent = m.name;
      const bb = document.createElement('span'); bb.textContent = 'Disk ' + Math.round(m.disk) + '%' + (m.temp !== null ? (' · ' + Math.round(m.temp) + '°C') : '');
      br.append(ba, bb); brows.appendChild(br);
    });
    hasBack = machines.length > 0;
  }
}
render(window.HERMES_DATA || {});
window.addEventListener('hermes:data', e => render(e.detail || {}));
setInterval(() => { if (hasBack) document.getElementById('flip').classList.toggle('flipped'); }, 8000);
`,
    }),
    tileArtifact({
      slug: 'mcp-jackett-search-tile',
      name: 'Jackett Torrent Indexer & Search Live MCP Tile',
      description: 'Live Jackett indexer status & torrent search results tile! Pass `{}` to show configured Jackett indexers, or `{ query: "matrix 1080p" }` to search torrents across all indexers and display top seeded releases with size and tracker.',
      tags: ['mcp-live', 'jackett', 'torrents', 'search', 'indexers', 'media', 'downloads'],
      dataKeys: ['mcp_jackett', 'query', 'view'],
      defaultData: {},
      bgDark: 'linear-gradient(135deg, #1e293b, #0f172a)',
      bgLight: 'linear-gradient(135deg, #334155, #1e293b)',
      html: `<div class="tile"><div class="flip" id="flip">
        <div class="face">
          <div class="top"><span class="eyebrow">JACKETT INDEXERS</span><span class="pill" id="cnt">—</span></div>
          <div class="mid" style="justify-content:center">
            <div class="hero" id="hero">—</div>
            <div class="sub" id="sub">Connecting to Oliver Jackett MCP…</div>
          </div>
          <div class="foot"><span id="topIdx"></span><span id="upd"></span></div>
        </div>
        <div class="face back">
          <div class="top"><span class="eyebrow">CONFIGURED INDEXERS</span><span class="eyebrow">STATUS</span></div>
          <div class="mid"><div class="rows" id="rows"></div></div>
        </div>
      </div></div>`,
      js: `
let hasList = false;
function render(raw) {
  applyTheme(raw);
  const d = (raw && raw.mcp_jackett) || {};
  if (!d.updatedAt && d.count === undefined) return;
  const list = Array.isArray(d.indexers) ? d.indexers : [];
  const healthy = list.filter(i => !i.lastError).length;
  setText('cnt', healthy + '/' + (d.count ?? list.length) + ' OK');
  setText('hero', (d.count ?? list.length) + ' Indexers');
  setText('sub', healthy === list.length ? 'All public/private trackers ready' : ((list.length - healthy) + ' indexer warning(s)'));
  setText('topIdx', list.slice(0, 3).map(i => i.name).join(' · '));
  setText('upd', d.updatedAt ? new Date(d.updatedAt).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' }) : '');
  hasList = list.length > 0;
  const rows = document.getElementById('rows'); rows.innerHTML = '';
  list.slice(0, 6).forEach(ix => {
    const r = document.createElement('div'); r.className = 'row';
    const a = document.createElement('span'); a.textContent = ix.name || ix.id;
    const b = document.createElement('span'); b.textContent = ix.lastError ? 'WARN' : 'OK';
    b.className = ix.lastError ? 'mcpv-warn' : 'mcpv-ok';
    r.append(a, b); rows.appendChild(r);
  });
}
render(window.HERMES_DATA || {});
window.addEventListener('hermes:data', e => render(e.detail || {}));
setInterval(() => { if (hasList) document.getElementById('flip').classList.toggle('flipped'); }, 8000);
`,
    }),
    tileArtifact({
      slug: 'mcp-docker-logs-tile',
      name: 'Docker Logs & Error Tail Live MCP Monitor',
      description: 'Live Docker container error summary & Loki log tail tile! Shows 1-hour error counts grouped by container on front and flips to the latest error log lines on back. Pass `{}` or `{ container: "hermes-agent" }` for a specific container log tail.',
      tags: ['mcp-live', 'docker', 'logs', 'loki', 'errors', 'devops', 'homelab', 'terminal'],
      dataKeys: ['mcp_docker_logs', 'container', 'view'],
      defaultData: {},
      bgDark: 'linear-gradient(135deg, #1f1216, #0b070a)',
      bgLight: 'linear-gradient(135deg, #3b1822, #1a0c10)',
      html: `<div class="tile"><div class="flip" id="flip">
        <div class="face">
          <div class="top"><span class="eyebrow">DOCKER LOGS · 1H</span><span class="pill" id="tot">—</span></div>
          <div class="mid"><div class="rows" id="sumRows"></div></div>
          <div class="foot"><span id="st">Connecting to Loki MCP…</span><span id="upd"></span></div>
        </div>
        <div class="face back">
          <div class="top"><span class="eyebrow">RECENT ERROR TAIL</span><span class="eyebrow">LOKI</span></div>
          <div class="mid"><div class="rows" id="errRows"></div></div>
        </div>
      </div></div>`,
      js: `
let hasTail = false;
function render(raw) {
  applyTheme(raw);
  const d = (raw && raw.mcp_docker_logs) || {};
  if (!d.updatedAt && d.totalErrors === undefined) return;
  const total = Number(d.totalErrors || 0);
  setText('tot', total + ' ERR');
  setText('st', total === 0 ? 'All containers clean' : ((d.containers?.length || 0) + ' container(s) logging errors'));
  setText('upd', d.updatedAt ? new Date(d.updatedAt).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' }) : '');
  const sum = document.getElementById('sumRows'); sum.innerHTML = '';
  const conts = Array.isArray(d.containers) ? d.containers : [];
  if (!conts.length) {
    const r = document.createElement('div'); r.className = 'row';
    const a = document.createElement('span'); a.textContent = 'Zero errors in last hour';
    const b = document.createElement('span'); b.textContent = 'CLEAN'; b.className = 'mcpv-ok';
    r.append(a, b); sum.appendChild(r);
  } else {
    conts.slice(0, 5).forEach(c => {
      const r = document.createElement('div'); r.className = 'row';
      const a = document.createElement('span'); a.textContent = String(c.container || 'container') + (c.host ? ' · ' + c.host : '');
      const b = document.createElement('span'); b.textContent = c.count + ' err'; b.className = 'mcpv-warn';
      r.append(a, b); sum.appendChild(r);
    });
  }
  const tail = Array.isArray(d.recentErrors) ? d.recentErrors : [];
  hasTail = tail.length > 0;
  const er = document.getElementById('errRows'); er.innerHTML = '';
  tail.slice(0, 5).forEach(e => {
    const r = document.createElement('div'); r.className = 'row';
    const a = document.createElement('span'); a.textContent = String(e.container || 'log');
    const b = document.createElement('span'); b.textContent = String(e.line || '').slice(0, 30);
    b.className = 'mcpv-warn';
    r.append(a, b); er.appendChild(r);
  });
}
render(window.HERMES_DATA || {});
window.addEventListener('hermes:data', e => render(e.detail || {}));
setInterval(() => { if (hasTail) document.getElementById('flip').classList.toggle('flipped'); }, 7500);
`,
    }),
  ];
}
