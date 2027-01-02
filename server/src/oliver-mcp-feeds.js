import { config } from './config.js';

const OLIVER_HOST = process.env.OLIVER_MCP_HOST || 'host.docker.internal';

export const OLIVER_MCP_ENDPOINTS = {
  qbittorrent: `http://${OLIVER_HOST}:8113/mcp`,
  jellyfin: `http://${OLIVER_HOST}:8097/mcp`,
  audiobookshelf: `http://${OLIVER_HOST}:13379/mcp`,
  navidrome: `http://${OLIVER_HOST}:4535/mcp`,
  docker: `http://${OLIVER_HOST}:3101/mcp`,
  router: `http://${OLIVER_HOST}:19121/mcp`,
  media_mover: `http://${OLIVER_HOST}:9120/mcp`,
  vectors: `http://${OLIVER_HOST}:8340/mcp`,
  homeassistant: `http://${OLIVER_HOST}:8123/api/mcp`,
  music_assistant: `http://${OLIVER_HOST}:8095/mcp`,
  jackett: `http://${OLIVER_HOST}:9118/mcp`,
};

async function fetchTimeout(url, options = {}, timeoutMs = 8000) {
  const ctrl = new AbortController();
  const t = setTimeout(() => ctrl.abort(), timeoutMs);
  try {
    return await fetch(url, { ...options, signal: ctrl.signal });
  } finally {
    clearTimeout(t);
  }
}

export async function callOliverMcp(url, toolName, args = {}, authToken = config.authToken) {
  const headers = {
    Authorization: `Bearer ${authToken}`,
    'Content-Type': 'application/json',
    Accept: 'application/json, text/event-stream',
  };
  const initRes = await fetchTimeout(
    url,
    {
      method: 'POST',
      headers,
      body: JSON.stringify({
        jsonrpc: '2.0',
        id: 1,
        method: 'initialize',
        params: {
          protocolVersion: '2024-11-05',
          capabilities: {},
          clientInfo: { name: 'hermes-display-poller', version: '1.0.0' },
        },
      }),
    },
    7000
  );
  if (!initRes.ok) throw new Error(`MCP init ${url} failed (HTTP ${initRes.status})`);
  const sid = initRes.headers.get('mcp-session-id');
  if (sid) headers['mcp-session-id'] = sid;

  const callRes = await fetchTimeout(
    url,
    {
      method: 'POST',
      headers,
      body: JSON.stringify({
        jsonrpc: '2.0',
        id: 2,
        method: 'tools/call',
        params: { name: toolName, arguments: args },
      }),
    },
    9000
  );
  if (!callRes.ok) throw new Error(`MCP tool ${toolName} failed (HTTP ${callRes.status})`);
  const raw = await callRes.text();
  const dataLine = raw.split('\n').find((l) => l.startsWith('data:'));
  const envelope = JSON.parse(dataLine ? dataLine.slice(5).trim() : raw);
  if (envelope?.error) throw new Error(envelope.error.message || `MCP error calling ${toolName}`);
  if (envelope?.result?.isError) throw new Error('MCP tool failed: ' + toolName);
  const text = envelope?.result?.content?.[0]?.text ?? '';
  try {
    return JSON.parse(text);
  } catch {
    return text;
  }
}

async function pollQbittorrent() {
  const url = OLIVER_MCP_ENDPOINTS.qbittorrent;
  const [xfer, list] = await Promise.all([
    callOliverMcp(url, 'get_transfer_info', {}),
    callOliverMcp(url, 'list_torrents', {}),
  ]);
  const torrents = Array.isArray(list?.torrents) ? list.torrents : [];
  const items = torrents.slice(0, 8).map((t) => ({
    name: String(t.name || '').replace(/\./g, ' ').slice(0, 52),
    progress: Math.round(Number(t.progress_pct ?? 0)),
    state: String(t.state || ''),
    size: String(t.size || ''),
    dlspeed: String(t.dlspeed || '0 B/s'),
    upspeed: String(t.upspeed || '0 B/s'),
    category: String(t.category || ''),
  }));
  const payload = {
    version: xfer?.qbittorrent_version || '',
    connectionStatus: xfer?.connection_status || 'connected',
    downloadSpeed: xfer?.download_speed || '0 B/s',
    downloadSpeedMBps: Number(((xfer?.download_speed_bps || 0) / (1024 * 1024)).toFixed(2)),
    uploadSpeed: xfer?.upload_speed || '0 B/s',
    freeSpace: xfer?.free_space_on_disk || '',
    dhtNodes: Number(xfer?.dht_nodes || 0),
    totalTorrents: Number(xfer?.total_torrents ?? items.length),
    activeDownloads: items.filter((i) => /downloading|metaDL/i.test(i.state)).length,
    items,
    updatedAt: new Date().toISOString(),
  };
  return { mcp_qbittorrent: payload, downloads: payload };
}

async function pollJellyfin() {
  const url = OLIVER_MCP_ENDPOINTS.jellyfin;
  const [sess, recent] = await Promise.all([
    callOliverMcp(url, 'get_active_sessions', {}),
    callOliverMcp(url, 'get_recently_added', { limit: 6 }),
  ]);
  const sessions = Array.isArray(sess?.sessions) ? sess.sessions : [];
  const playing = sessions.find((s) => s.is_playing || s.now_playing || s.now_playing_item);
  const recentItems = (Array.isArray(recent?.items) ? recent.items : []).map((it) => ({
    title: String(it.name || it.title || ''),
    type: String(it.type || ''),
    year: it.year || '',
    rating: it.community_rating ? Number(it.community_rating).toFixed(1) : '',
  }));

  const np = playing?.now_playing || playing?.now_playing_item || null;
  const payload = {
    isPlaying: Boolean(playing && np),
    activePlaybacks: Number(sess?.active_playbacks || (playing ? 1 : 0)),
    totalSessions: Number(sess?.total_sessions ?? sessions.length),
    nowPlayingTitle: np?.name || np?.title || playing?.now_playing_name || '',
    nowPlayingSeries: np?.series_name || '',
    userName: playing?.user_name || '',
    deviceName: playing?.device_name || playing?.client || '',
    isPaused: Boolean(playing?.is_paused),
    progressPercent: playing?.progress_percent ?? null,
    sessions: sessions.slice(0, 5).map((s) => ({
      user: s.user_name || '',
      device: s.device_name || s.client || '',
      isPlaying: Boolean(s.is_playing),
    })),
    recent: recentItems,
    updatedAt: new Date().toISOString(),
  };
  return {
    mcp_jellyfin: payload,
    recentlyAdded: { items: recentItems, updatedAt: payload.updatedAt },
    ...(payload.isPlaying
      ? {
          movie: {
            title: payload.nowPlayingSeries ? `${payload.nowPlayingSeries}: ${payload.nowPlayingTitle}` : payload.nowPlayingTitle,
            synopsis: `Playing on ${payload.deviceName} (${payload.userName})`,
          },
        }
      : {}),
  };
}

async function pollAudiobookshelf() {
  const url = OLIVER_MCP_ENDPOINTS.audiobookshelf;
  const prog = await callOliverMcp(url, 'get_listening_progress', {});
  const list = Array.isArray(prog?.in_progress) ? prog.in_progress : [];
  const top = list[0] || null;
  const pct = top
    ? Math.round(
        Number(
          top.progress_percent ??
            (top.progress !== undefined ? (top.progress <= 1 ? top.progress * 100 : top.progress) : 0)
        )
      )
    : 0;
  const payload = {
    totalListeningTime: prog?.total_listening_time || '',
    inProgressCount: Number(prog?.in_progress_count ?? list.length),
    title: top?.title || 'No Active Book',
    author: Array.isArray(top?.authors) ? top.authors.join(', ') : String(top?.author || ''),
    narrator: Array.isArray(top?.narrators) ? top.narrators[0] || '' : '',
    duration: top?.duration || '',
    progressPercent: top ? pct : undefined,
    remainingLabel: top?.remaining || top?.duration || '',
    chapter: top?.num_chapters ? `${top.num_chapters} chapters` : '',
    books: list.slice(0, 5).map((b) => ({
      title: String(b.title || ''),
      author: Array.isArray(b.authors) ? b.authors[0] || '' : '',
      duration: String(b.duration || ''),
      progress: Math.round(
        Number(b.progress_percent ?? (b.progress !== undefined ? (b.progress <= 1 ? b.progress * 100 : b.progress) : 0))
      ),
    })),
    updatedAt: new Date().toISOString(),
  };
  return { mcp_audiobookshelf: payload, audiobook: payload };
}

const albumArtCache = new Map();
async function lookupAlbumCover(artist = '', album = '', title = '') {
  const key = `${artist}|${album || title}`.toLowerCase().trim();
  if (!key || key === '|') return '';
  if (albumArtCache.has(key)) return albumArtCache.get(key);
  try {
    const term = [artist, album || title].filter(Boolean).join(' ');
    const r = await fetchTimeout(
      `https://itunes.apple.com/search?term=${encodeURIComponent(term)}&media=music&limit=1`,
      { headers: { Accept: 'application/json' } },
      4000
    );
    if (r.ok) {
      const j = await r.json();
      const raw = j?.results?.[0]?.artworkUrl100 || '';
      const hiRes = raw ? raw.replace(/100x100bb/i, '600x600bb') : '';
      if (albumArtCache.size > 120) albumArtCache.clear();
      albumArtCache.set(key, hiRes);
      return hiRes;
    }
  } catch { /* ignore */ }
  albumArtCache.set(key, '');
  return '';
}

let lastMusicAssistantNowPlaying = null;

async function pollNavidrome() {
  const url = OLIVER_MCP_ENDPOINTS.navidrome;
  const [st, alb] = await Promise.all([
    callOliverMcp(url, 'get_server_status', {}),
    callOliverMcp(url, 'list_albums', { sort_type: 'recent', size: 5 }),
  ]);
  const npArr = Array.isArray(st?.now_playing) ? st.now_playing : [];
  const np = npArr[0] || null;
  const albums = (Array.isArray(alb?.albums) ? alb.albums : []).map((a) => ({
    name: String(a.name || ''),
    artist: String(a.artist || ''),
    year: a.year || '',
    songs: a.song_count || '',
  }));

  // Bridge active Music Assistant OpenSubsonic playback if Navidrome's direct now_playing is empty
  if (!np && process.env.MA_MCP_TOKEN && !(Date.now() - Date.parse(lastMusicAssistantNowPlaying?.updatedAt) < 12000)) {
    await pollMusicAssistant().catch(() => {});
  }
  const maBridge = !np && lastMusicAssistantNowPlaying?.isPlaying &&
    Date.now() - Date.parse(lastMusicAssistantNowPlaying.updatedAt) < 30000 ? lastMusicAssistantNowPlaying : null;
  const title = np?.title || np?.name || maBridge?.title || '';
  const artist = np?.artist || maBridge?.artist || '';
  const album = np?.album || maBridge?.album || '';
  const isPlaying = Boolean(np || maBridge);
  const coverUrl = isPlaying
    ? (maBridge?.coverUrl || await lookupAlbumCover(artist, album, title))
    : (albums[0] ? await lookupAlbumCover(albums[0].artist, albums[0].name) : '');

  const payload = {
    version: st?.server_version || '',
    songCount: Number(st?.scan_status?.count || 0),
    folderCount: Number(st?.scan_status?.folderCount || 0),
    scanning: Boolean(st?.scan_status?.scanning),
    isPlaying,
    title,
    artist,
    album,
    player: np?.playerName || maBridge?.activePlayer || 'Navidrome',
    coverUrl,
    albums,
    updatedAt: new Date().toISOString(),
  };
  return { mcp_navidrome: payload, nowPlaying: payload };
}

async function pollDocker() {
  const url = OLIVER_MCP_ENDPOINTS.docker;
  const [ls, errs] = await Promise.all([
    callOliverMcp(url, 'list_containers', {}),
    callOliverMcp(url, 'get_error_summary', { since: '1h' }),
  ]);
  const byHost = ls?.containers_by_host || {};
  const hosts = Object.entries(byHost).map(([host, arr]) => ({
    host,
    count: Array.isArray(arr) ? arr.length : 0,
  }));
  const errList = (Array.isArray(errs?.containers) ? errs.containers : []).slice(0, 6).map((e) => ({
    name: `${e.container} (${e.host})`,
    state: `${e.count} err`,
    count: Number(e.count || 0),
  }));
  const payload = {
    totalContainers: Number(ls?.total_containers || 0),
    healthy: Number(ls?.total_containers || 0),
    hosts,
    errorLines1h: Number(errs?.total_matching_lines || 0),
    containers: errList.length
      ? errList
      : hosts.map((h) => ({ name: h.host, state: `${h.count} running` })),
    updatedAt: new Date().toISOString(),
  };
  return { mcp_docker: payload, docker: payload };
}

async function pollRouter() {
  const url = OLIVER_MCP_ENDPOINTS.router;
  const [infoRaw, devsRaw, vpnRaw] = await Promise.all([
    callOliverMcp(url, 'get_router_info', {}),
    callOliverMcp(url, 'get_connected_devices', {}),
    callOliverMcp(url, 'get_vpn_status', {}),
  ]);
  const infoStr = typeof infoRaw === 'string' ? infoRaw : JSON.stringify(infoRaw);
  const devsStr = typeof devsRaw === 'string' ? devsRaw : JSON.stringify(devsRaw);
  const vpnStr = typeof vpnRaw === 'string' ? vpnRaw : JSON.stringify(vpnRaw);

  const upMatch = infoStr.match(/up\s+([^,\n]+(?:,\s*[^,\n]+)?),\s+load average:\s*([\d.]+)/i);
  const memMatch = infoStr.match(/Mem:\s+(\d+)\s+(\d+)\s+(\d+)/i);
  const fwMatch = infoStr.match(/Firmware ===\s*\n([^\n]+)\n([^\n]+)/i);
  const ramPct = memMatch ? Math.round((Number(memMatch[2]) / Number(memMatch[1])) * 100) : null;

  const deviceLines = devsStr
    .split('\n')
    .map((l) => l.trim())
    .filter((l) => /^\d+\s+[0-9a-f:]{17}\s+\d+\.\d+\.\d+\.\d+/i.test(l));
  const devices = deviceLines.map((l) => {
    const parts = l.split(/\s+/);
    const ip = parts[2] || '';
    const rawName = parts[3] && parts[3] !== '*' ? parts[3] : '';
    return { ip, name: rawName || ip || 'Device', named: Boolean(rawName) };
  });
  devices.sort((a, b) => {
    if (a.named !== b.named) return a.named ? -1 : 1;
    const pa = a.ip.split('.').map(Number);
    const pb = b.ip.split('.').map(Number);
    for (let i = 0; i < 4; i++) {
      if ((pa[i] || 0) !== (pb[i] || 0)) return (pa[i] || 0) - (pb[i] || 0);
    }
    return a.name.localeCompare(b.name);
  });

  const vpnRunning = /openvpn\/vpnserver/i.test(vpnStr);
  const payload = {
    wanStatus: 'ONLINE',
    uptime: upMatch ? upMatch[1].trim() : '',
    loadAvg: upMatch ? upMatch[2].trim() : '',
    ramPercent: ramPct,
    firmware: fwMatch ? `${fwMatch[1].trim()} (${fwMatch[2].trim()})` : '',
    clients: devices.length,
    vpnStatus: vpnRunning ? 'Server Up' : 'Idle',
    devices: devices.slice(0, 64).map(({ ip, name }) => ({ ip, name })),
    updatedAt: new Date().toISOString(),
  };
  return { mcp_router: payload, router: payload };
}

async function pollMediaMover() {
  const url = OLIVER_MCP_ENDPOINTS.media_mover;
  const res = await callOliverMcp(url, 'list_downloads', {});
  const items = (Array.isArray(res?.items) ? res.items : []).slice(0, 6).map((i) => ({
    name: String(i.name || i.path || ''),
    size: String(i.size || ''),
    detectedType: String(i.detected_type || ''),
    stage: i.is_downloading ? 'Downloading' : i.qbittorrent?.state || 'Ready to file',
    warning: Boolean(i.qbittorrent && /UP|seeding/i.test(i.qbittorrent.state || '')),
  }));
  const payload = {
    count: Number(res?.count ?? items.length),
    items,
    updatedAt: new Date().toISOString(),
  };
  return { mcp_media_mover: payload, filingGuard: payload };
}

async function pollVectors() {
  const url = OLIVER_MCP_ENDPOINTS.vectors;
  const res = await callOliverMcp(url, 'list_libraries', {});
  const libs = (Array.isArray(res?.libraries) ? res.libraries : []).map((l) => ({
    name: String(l.name || l.slug || ''),
    slug: String(l.slug || ''),
    count: Number(l.record_count || 0),
  }));
  const totalRecords = libs.reduce((s, l) => s + l.count, 0);
  const payload = {
    totalLibraries: libs.length,
    totalRecords,
    libraries: libs.slice(0, 6),
    results: libs.slice(0, 4).map((l) => ({ title: l.name, score: l.count })),
    updatedAt: new Date().toISOString(),
  };
  return { mcp_vectors: payload, vector: payload };
}

async function pollHomeAssistant() {
  const token = process.env.HA_MCP_TOKEN;
  if (!token) throw new Error('HA_MCP_TOKEN not configured');
  const res = await fetchTimeout(
    `http://${OLIVER_HOST}:8123/api/states`,
    { headers: { Authorization: `Bearer ${token}`, Accept: 'application/json' } },
    8000
  );
  if (!res.ok) throw new Error(`Home Assistant API HTTP ${res.status}`);
  const arr = await res.json();
  const entities = Array.isArray(arr) ? arr : [];

  const isNoise = (id, name) =>
    /echo_dot|echo dot|_led$|\bled\b/i.test(`${id} ${name}`);

  const plugs = entities
    .filter((e) => e.entity_id?.startsWith('switch.') && e.state !== 'unavailable' && !isNoise(e.entity_id, e.attributes?.friendly_name || ''))
    .map((e) => ({
      id: e.entity_id,
      name: String(e.attributes?.friendly_name || e.entity_id).trim(),
      on: e.state === 'on',
      state: String(e.state || 'off'),
    }))
    .sort((a, b) => Number(b.on) - Number(a.on) || a.name.localeCompare(b.name));

  const lights = entities
    .filter((e) => e.entity_id?.startsWith('light.') && e.state !== 'unavailable' && !isNoise(e.entity_id, e.attributes?.friendly_name || ''))
    .map((e) => ({
      id: e.entity_id,
      name: String(e.attributes?.friendly_name || e.entity_id).trim(),
      on: e.state === 'on',
      state: String(e.state || 'off'),
      brightness: e.attributes?.brightness ? Math.round((Number(e.attributes.brightness) / 255) * 100) : undefined,
    }))
    .sort((a, b) => Number(b.on) - Number(a.on) || a.name.localeCompare(b.name));

  const onPlugs = plugs.filter((p) => p.on).length;
  const onLights = lights.filter((l) => l.on).length;

  const payload = {
    plugsOn: onPlugs,
    totalPlugs: plugs.length,
    lightsOn: onLights,
    totalLights: lights.length,
    plugs,
    lights,
    updatedAt: new Date().toISOString(),
  };

  return {
    mcp_smart_plugs: payload,
    homeOverview: {
      title: 'Home Assistant',
      lightsOn: onPlugs + onLights,
      totalLights: plugs.length + lights.length,
      status: `${onPlugs}/${plugs.length} Plugs On`,
      highlights: [...plugs, ...lights].slice(0, 4).map((x) => ({ label: x.name, value: x.state.toUpperCase() })),
    },
    lightsBoard: {
      title: 'Plugs & Lights',
      rooms: [...plugs, ...lights].map((x) => ({ name: x.name, on: x.on, state: x.state, brightness: x.brightness })),
    },
  };
}

let musicPoll;
function pollMusicAssistant() {
  return musicPoll ||= readMusicAssistant().finally(() => { musicPoll = null; });
}

async function readMusicAssistant() {
  const token = process.env.MA_MCP_TOKEN;
  if (!token) throw new Error('MA_MCP_TOKEN not configured');
  const res = await callOliverMcp(OLIVER_MCP_ENDPOINTS.music_assistant, 'get_players', {}, token);
  const list = Array.isArray(res) ? res : Array.isArray(res?.players) ? res.players : [];
  const active = list.find((p) => /playing/i.test(String(p.state || p.playback_state || '')));
  const paused = !active ? list.find((p) => /paused/i.test(String(p.state || p.playback_state || '')) && (p.now_playing || p.current_media)) : null;
  const recent = !active && !paused ? list.find((p) => p.now_playing || p.current_media) : null;
  const chosen = active || paused || recent || null;

  const groups = list.slice(0, 6).map((p) => {
    const rawVol = p.volume !== undefined ? p.volume : p.volume_level;
    const vol = rawVol !== undefined && rawVol !== null ? Math.round(Number(rawVol)) : undefined;
    return {
      name: String(p.display_name || p.name || p.player_id || 'Speaker'),
      state: String(p.state || p.playback_state || 'idle'),
      volume: vol,
      available: p.available !== false,
    };
  });

  const np = chosen?.now_playing || chosen?.current_media || chosen?.current_item || null;
  const title = String(np?.title || np?.name || '').trim();
  const artist = Array.isArray(np?.artists)
    ? np.artists.filter(Boolean).join(', ')
    : String(np?.artist || '').trim();
  const album = String(np?.album || '').trim();
  const durationSec = Number(np?.duration || 0) || 0;
  const coverUrl = title ? await lookupAlbumCover(artist, album, title) : '';
  const activePlayer = chosen ? String(chosen.display_name || chosen.name || '') : '';
  const activeVol = chosen && (chosen.volume !== undefined || chosen.volume_level !== undefined)
    ? Math.round(Number(chosen.volume ?? chosen.volume_level))
    : undefined;

  const payload = {
    isPlaying: Boolean(active),
    playbackState: active ? 'playing' : paused ? 'paused' : 'idle',
    playerCount: list.length,
    activePlayer,
    activeVolume: activeVol,
    title,
    artist,
    album,
    durationSec,
    coverUrl,
    groups,
    updatedAt: new Date().toISOString(),
  };
  lastMusicAssistantNowPlaying = payload;
  return { mcp_music_assistant: payload, speakers: { groups } };
}

async function pollBeszel() {
  const baseUrl = String(process.env.BESZEL_URL || `http://${OLIVER_HOST}:8090`).replace(/\/$/, '');
  const res = await fetchTimeout(`${baseUrl}/api/collections/systems/records?perPage=30`, { headers: { Accept: 'application/json' } }, 6000);
  if (!res.ok) throw new Error(`Beszel API HTTP ${res.status}`);
  const j = await res.json();
  const items = Array.isArray(j?.items) ? j.items : [];
  const machines = items.map((x) => {
    const info = x.info || {};
    const upSec = Number(info.u || 0);
    const upDays = upSec >= 86400 ? `${(upSec / 86400).toFixed(1)}d` : upSec >= 3600 ? `${Math.round(upSec / 3600)}h` : `${Math.round(upSec / 60)}m`;
    return {
      id: String(x.id || ''),
      name: String(x.name || x.host || 'Host'),
      host: String(x.host || ''),
      status: String(x.status || 'unknown'),
      up: String(x.status || '').toLowerCase() === 'up',
      cpu: Number(Number(info.cpu || 0).toFixed(1)),
      mem: Number(Number(info.mp || 0).toFixed(1)),
      disk: Number(Number(info.dp || 0).toFixed(1)),
      temp: info.dt !== undefined ? Number(Number(info.dt).toFixed(1)) : null,
      gpu: info.g !== undefined ? Number(Number(info.g).toFixed(1)) : null,
      load: Array.isArray(info.la) ? info.la.map((n) => Number(Number(n).toFixed(2))) : [],
      threads: Number(info.t || 0),
      uptime: upDays,
      updatedAt: x.updated || new Date().toISOString(),
    };
  });
  const onlineCount = machines.filter((m) => m.up).length;
  const payload = {
    onlineCount,
    totalCount: machines.length,
    machines,
    updatedAt: new Date().toISOString(),
  };
  return { mcp_beszel: payload };
}

async function pollJackett() {
  const url = OLIVER_MCP_ENDPOINTS.jackett;
  const res = await callOliverMcp(url, 'list_indexers', { configured_only: true });
  const list = Array.isArray(res?.indexers) ? res.indexers : [];
  const indexers = list.slice(0, 14).map((ix) => ({
    id: String(ix.id || ''),
    name: String(ix.name || ix.id || ''),
    type: String(ix.type || 'public'),
    lastError: ix.last_error || null,
  }));
  return {
    mcp_jackett: {
      count: Number(res?.count ?? indexers.length),
      indexers,
      updatedAt: new Date().toISOString(),
    },
  };
}

async function pollDockerLogs() {
  const url = OLIVER_MCP_ENDPOINTS.docker;
  const [summary, recent] = await Promise.all([
    callOliverMcp(url, 'get_error_summary', { since: '1h' }),
    callOliverMcp(url, 'get_recent_errors', { since: '1h', limit: 8 }).catch(() => ({})),
  ]);
  const containers = (Array.isArray(summary?.containers) ? summary.containers : [])
    .slice(0, 8)
    .map((c) => ({
      host: String(c.host || ''),
      container: String(c.container || ''),
      count: Number(c.count || 0),
    }));
  const rawErrs = Array.isArray(recent?.errors)
    ? recent.errors
    : Array.isArray(recent?.entries)
      ? recent.entries
      : Array.isArray(recent?.logs)
        ? recent.logs
        : [];
  const recentErrors = rawErrs.slice(0, 6).map((e) => {
    if (typeof e === 'string') {
      return { container: 'docker', line: e.replace(/^\d{4}-\d{2}-\d{2}T[\d:.+-]+Z?\s*/, '').slice(0, 64) };
    }
    const rawLine = String(e.message || e.line || '').split('\n').map((s) => s.trim()).find(Boolean) || 'Error';
    return {
      container: String(e.container || e.host || 'docker'),
      line: rawLine.replace(/^\d{4}-\d{2}-\d{2}T[\d:.+-]+Z?\s*/, '').slice(0, 64),
    };
  });
  return {
    mcp_docker_logs: {
      since: summary?.since || '1h',
      totalErrors: Number(summary?.total_matching_lines ?? containers.reduce((a, b) => a + b.count, 0)),
      containers,
      recentErrors,
      updatedAt: new Date().toISOString(),
    },
  };
}

export async function fetchOliverMcpFeed(params = {}, targetDataKey = 'mcpData') {
  const service = String(params.service || '').toLowerCase().trim();
  if (service === 'qbittorrent') return pollQbittorrent();
  if (service === 'jellyfin') return pollJellyfin();
  if (service === 'audiobookshelf') return pollAudiobookshelf();
  if (service === 'navidrome') return pollNavidrome();
  if (service === 'docker') return pollDocker();
  if (service === 'docker_logs' || service === 'docker-logs') return pollDockerLogs();
  if (service === 'jackett') return pollJackett();
  if (service === 'router' || service === 'asus') return pollRouter();
  if (service === 'media_mover' || service === 'media-mover') return pollMediaMover();
  if (service === 'vectors' || service === 'vector-store') return pollVectors();
  if (service === 'smart_plugs' || service === 'homeassistant' || service === 'ha') return pollHomeAssistant();
  if (service === 'music_assistant' || service === 'music-assistant') return pollMusicAssistant();
  if (service === 'beszel' || service === 'bezel') return pollBeszel();

  // Generic custom Oliver MCP poller: { url, tool, args }
  const url = String(params.url || '').trim();
  const tool = String(params.tool || '').trim();
  if (!url || !tool) throw new Error('mcp_oliver feed requires either params.service or { url, tool }');
  const data = await callOliverMcp(url, tool, params.args || {});
  return { [targetDataKey]: { data, updatedAt: new Date().toISOString() } };
}
