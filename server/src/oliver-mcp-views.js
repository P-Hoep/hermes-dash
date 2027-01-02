import { isDeepStrictEqual } from 'node:util';
// Read-only view resolver for all 11 homelab MCP Live Tiles (ZERO CRUD / write tools!).
// Supports rich secondary views (e.g. Router Wi-Fi / VPN / Security / Devices / Logs,
// Music Assistant Queue / Recent / Favorites / Playlists, Jellyfin Continue Watching / Libraries / Search,
// Audiobookshelf Series / Authors / Collections / Search, Navidrome Playlists / Artists / Genres / Random / Search,
// Docker Recent Errors / Container Logs, Home Assistant Sensors / Todo / Repairs / Automations,
// qBittorrent Active / Seeding / Categories, Vector Store Search, Media Mover Destinations).

import { callOliverMcp, OLIVER_MCP_ENDPOINTS } from './oliver-mcp-feeds.js';

const viewCache = new Map();
const CACHE_TTL_MS = 10000;

function clip(val, max = 56) {
  const s = String(val ?? '').replace(/\s+/g, ' ').trim();
  return s.length > max ? `${s.slice(0, max - 1)}…` : s;
}

function makeView(view, viewTitle, { badge = '', hero = '', subtitle = '', rows = [], footer = '', maxRows = 7 } = {}) {
  return {
    view,
    viewTitle: String(viewTitle || view).toUpperCase(),
    badge: String(badge || ''),
    hero: String(hero || ''),
    subtitle: String(subtitle || ''),
    rows: (Array.isArray(rows) ? rows : [])
      .filter((r) => r && (r.left || r.right))
      .slice(0, maxRows)
      .map((r) => ({
        left: clip(r.left, 56),
        right: clip(r.right, 26),
        tone: r.tone || '',
      })),
    footer: String(footer || ''),
    updatedAt: new Date().toISOString(),
  };
}

function asStr(v) {
  return typeof v === 'string' ? v : JSON.stringify(v ?? '');
}

async function resolveRouterView(view) {
  const url = OLIVER_MCP_ENDPOINTS.router;
  if (view === 'wifi') {
    const raw = asStr(await callOliverMcp(url, 'get_wifi_status', {}));
    const blocks = raw.split(/(?=\b(?:2\.4\s*GHz|5\s*GHz|6\s*GHz)\s+Radio)/i);
    const rows = [];
    for (const blk of blocks) {
      const bandM = blk.match(/(2\.4\s*GHz|5\s*GHz|6\s*GHz)\s+Radio(?:\s*\(([^)]+)\))?/i);
      if (!bandM) continue;
      const band = bandM[1].replace(/\s+/g, ' ');
      const ssidM = blk.match(/SSID:\s*"?([^"\r\n]+)"?/i);
      const chanM = blk.match(/Channel:\s*([^\s\r\n]+)/i);
      const noiseM = blk.match(/noise:\s*(-?\d+\s*dBm)/i);
      const ifaceM = blk.match(/Interface:\s*(\S+)/i);
      const ssid = ssidM ? ssidM[1].trim() : 'Active';
      const ch = chanM ? `Ch ${chanM[1]}` : '';
      const noise = noiseM ? noiseM[1] : '';
      rows.push({ left: `${band} · ${ssid}`, right: ch || 'LIVE', tone: 'ok' });
      if (noise || ifaceM) {
        rows.push({ left: `${band} Noise / Iface`, right: [noise, ifaceM?.[1]].filter(Boolean).join(' · ') });
      }
    }
    if (!rows.length) {
      const seen = new Set();
      for (const l of raw.split('\n').map((x) => x.trim()).filter(Boolean)) {
        if (/^[=-]{4,}$|^wifi status report/i.test(l)) continue;
        const m = l.match(/^([^:]{2,28}):\s*(.+)$/);
        if (m && /ssid|channel|status|enabled|radio|clients|mode|band/i.test(m[1])) {
          const val = m[2].replace(/^"|"$/g, '').trim();
          const key = `${m[1].toLowerCase()}:${val.toLowerCase()}`;
          if (!seen.has(key)) {
            seen.add(key);
            rows.push({ left: m[1].trim(), right: val });
          }
        }
      }
    }
    return makeView('wifi', 'ROUTER WI-FI', { badge: `${Math.max(1, Math.floor(rows.length / 2))} RADIOS`, rows, footer: 'ASUS Wi-Fi Radios' });
  }

  if (view === 'security') {
    const [fw, aip, blk] = await Promise.all([
      callOliverMcp(url, 'get_firewall_status', {}),
      callOliverMcp(url, 'get_aiprotection_status', {}),
      callOliverMcp(url, 'list_blocked_devices', {}),
    ]);
    const fwStr = asStr(fw);
    const aipStr = asStr(aip);
    const blkStr = asStr(blk);
    const fwOn = /enabled|on|1|active/i.test(fwStr) && !/disabled/i.test(fwStr.slice(0, 60));
    const aipOn = /enabled|on|1|active/i.test(aipStr) && !/disabled/i.test(aipStr.slice(0, 60));
    const blockedCount = (blkStr.match(/[0-9a-f]{2}(?::[0-9a-f]{2}){5}/gi) || []).length;
    const rows = [
      { left: 'SPI Firewall', right: fwOn ? 'ENABLED' : 'CHECK', tone: fwOn ? 'ok' : 'warn' },
      { left: 'AiProtection', right: aipOn ? 'ACTIVE' : 'OFF', tone: aipOn ? 'ok' : '' },
      { left: 'Blocked Devices', right: String(blockedCount), tone: blockedCount ? 'warn' : 'ok' },
    ];
    for (const l of fwStr.split('\n').map((x) => x.trim()).filter(Boolean)) {
      const m = l.match(/^([^:]{2,26}):\s*(.+)$/);
      if (m && /dos|ping|ipv6|log|filter|drop/i.test(m[1])) {
        rows.push({ left: m[1].trim(), right: m[2].trim() });
      }
    }
    return makeView('security', 'ROUTER SECURITY', {
      badge: fwOn ? 'PROTECTED' : 'REVIEW',
      rows,
      footer: 'Firewall · AiProtection',
    });
  }

  if (view === 'vpn') {
    const [vpn, srv, pol] = await Promise.all([
      callOliverMcp(url, 'get_vpn_status', {}),
      callOliverMcp(url, 'get_vpn_server_status', {}),
      callOliverMcp(url, 'list_vpn_policies', {}),
    ]);
    const vpnStr = asStr(vpn);
    const srvStr = asStr(srv);
    const polStr = asStr(pol);
    const running = /openvpn|wireguard|running|up|connected/i.test(vpnStr + ' ' + srvStr);
    const rows = [
      { left: 'VPN Server', right: running ? 'UP' : 'IDLE', tone: running ? 'ok' : '' },
    ];
    for (const line of `${srvStr}\n${polStr}`.split('\n').map((x) => x.trim()).filter(Boolean)) {
      if (line.length < 4 || /^[=-]{4,}$/.test(line) || /^vpn server status report/i.test(line)) continue;
      const srvHdr = line.match(/^(VPN Server \d+)\s*-\s*(.+)$/i);
      if (srvHdr) {
        const isUp = /running|up|active/i.test(srvHdr[2]);
        rows.push({ left: srvHdr[1], right: isUp ? 'RUNNING' : 'STOPPED', tone: isUp ? 'ok' : '' });
        continue;
      }
      const m = line.match(/^([^:]{2,26}):\s*(.+)$/);
      if (m) rows.push({ left: m[1].trim(), right: m[2].trim() });
      else if (rows.length < 6) rows.push({ left: line, right: '' });
    }
    return makeView('vpn', 'ROUTER VPN', {
      badge: running ? 'ACTIVE' : 'IDLE',
      rows,
      footer: 'Tunnels & Routing Policies',
    });
  }

  if (view === 'devices') {
    const [allDevs, dhcp] = await Promise.all([
      callOliverMcp(url, 'get_all_network_devices', {}),
      callOliverMcp(url, 'list_dhcp_reservations', {}),
    ]);
    const devStr = asStr(allDevs);
    const dhcpStr = asStr(dhcp);
    const rows = [];
    for (const l of devStr.split('\n').map((x) => x.trim()).filter(Boolean)) {
      const m = l.match(/(\d+\.\d+\.\d+\.\d+)\s+([0-9a-f:]{17})\s*(.*)/i) || l.match(/^\d+\s+[0-9a-f:]{17}\s+(\d+\.\d+\.\d+\.\d+)\s+(\S+)/i);
      if (m) {
        const ip = m[1];
        const name = (m[3] || m[2] || ip).replace(/^\*$/, ip).trim();
        rows.push({ left: name || ip, right: ip });
      }
    }
    if (!rows.length) {
      for (const l of dhcpStr.split('\n').map((x) => x.trim()).filter(Boolean).slice(0, 6)) {
        rows.push({ left: l, right: 'DHCP' });
      }
    }
    const resCount = (dhcpStr.match(/\d+\.\d+\.\d+\.\d+/g) || []).length;
    return makeView('devices', 'NETWORK DEVICES', {
      badge: `${rows.length} SEEN`,
      rows,
      footer: `${resCount} DHCP reservations`,
      maxRows: 64,
    });
  }

  if (view === 'logs') {
    const raw = asStr(await callOliverMcp(url, 'get_system_log', { lines: 8 }).catch(() => callOliverMcp(url, 'get_system_log', {})));
    const lines = raw.split('\n').map((l) => l.trim()).filter(Boolean).slice(-6).reverse();
    return makeView('logs', 'ROUTER SYSLOG', {
      badge: `${lines.length} LINES`,
      rows: lines.map((l) => ({ left: l, right: '' })),
      footer: 'Recent system log',
    });
  }

  return null;
}

async function resolveMusicAssistantView(view) {
  const token = process.env.MA_MCP_TOKEN;
  if (!token) throw new Error('MCP credentials unavailable');
  const url = OLIVER_MCP_ENDPOINTS.music_assistant;

  if (view === 'queue') {
    const playersRes = await callOliverMcp(url, 'get_players', {}, token);
    const list = Array.isArray(playersRes) ? playersRes : Array.isArray(playersRes?.players) ? playersRes.players : [];
    const active = list.find((p) => /playing/i.test(String(p.state || ''))) || list.find((p) => p.now_playing) || list[0];
    if (!active) return makeView('queue', 'UP NEXT QUEUE', { subtitle: 'No active player found' });
    const q = await callOliverMcp(url, 'get_queue', { player: active.player_id, limit: 6 }, token);
    if (typeof q === 'string') throw new Error('Music Assistant did not return queue data');
    const items = Array.isArray(q?.next_items) ? q.next_items : Array.isArray(q?.items) ? q.items : Array.isArray(q?.queue_items) ? q.queue_items : Array.isArray(q) ? q : [];
    const rows = items.slice(0, 6).map((it) => ({
      left: it.name || it.title || it.media_item?.name || 'Track',
      right: Array.isArray(it.artists) ? it.artists[0] : (it.artist || it.media_item?.artists?.[0]?.name || ''),
    }));
    return makeView('queue', 'MUSIC QUEUE', {
      badge: active.name || 'PLAYER',
      rows: rows.length ? rows : [{ left: 'Queue empty', right: '' }],
      footer: 'Music Assistant Up Next',
    });
  }

  if (view === 'recent') {
    const r = await callOliverMcp(url, 'get_recently_played', { limit: 20 }, token);
    const items = Array.isArray(r?.items) ? r.items : Array.isArray(r?.tracks) ? r.tracks : Array.isArray(r) ? r : [];
    const rows = items.filter(it => !it.media_type || it.media_type === 'track').slice(0, 6).map((it) => ({
      left: it.name || it.title || 'Track',
      right: (Array.isArray(it.artists) && it.artists[0]) ? it.artists[0] : (it.artist || (it.media_type ? String(it.media_type).toUpperCase() : '')),
    }));
    return makeView('recent', 'RECENTLY PLAYED', {
      badge: `${rows.length} TRACKS`,
      rows: rows.length ? rows : [{ left: 'No recent tracks', right: '' }],
      footer: 'Music Assistant History',
    });
  }

  if (view === 'favorites') {
    const r = await callOliverMcp(url, 'get_favorites', { limit: 6 }, token);
    const items = Array.isArray(r?.items) ? r.items : Array.isArray(r?.favorites) ? r.favorites : Array.isArray(r) ? r : [];
    const rows = items.slice(0, 6).map((it) => ({
      left: it.name || it.title || 'Favorite',
      right: Array.isArray(it.artists) ? it.artists[0] : (it.artist || it.media_type || ''),
    }));
    return makeView('favorites', 'MUSIC FAVORITES', {
      badge: `${rows.length} SAVED`,
      rows: rows.length ? rows : [{ left: 'No favorites yet', right: '' }],
      footer: 'Music Assistant Favorites',
    });
  }

  if (view === 'playlists') {
    const r = await callOliverMcp(url, 'get_playlists', {}, token);
    const items = Array.isArray(r?.playlists) ? r.playlists : Array.isArray(r?.items) ? r.items : Array.isArray(r) ? r : [];
    const rows = items.slice(0, 6).map((p) => ({
      left: p.name || p.title || 'Playlist',
      right: p.track_count != null ? `${p.track_count} tracks` : p.owner || '',
    }));
    return makeView('playlists', 'MUSIC PLAYLISTS', {
      badge: `${rows.length} LISTS`,
      rows: rows.length ? rows : [{ left: 'No playlists found', right: '' }],
      footer: 'Music Assistant Playlists',
    });
  }

  return null;
}

async function resolveNavidromeView(view, params) {
  const url = OLIVER_MCP_ENDPOINTS.navidrome;
  if (view === 'playlists') {
    const r = await callOliverMcp(url, 'list_playlists', {});
    const list = Array.isArray(r?.playlists) ? r.playlists : Array.isArray(r) ? r : [];
    return makeView('playlists', 'NAVIDROME PLAYLISTS', {
      badge: `${list.length} LISTS`,
      rows: list.slice(0, 6).map((p) => ({ left: p.name || 'Playlist', right: p.song_count ? `${p.song_count} tracks` : '' })),
      footer: 'Navidrome Library',
    });
  }
  if (view === 'artists') {
    const r = await callOliverMcp(url, 'list_artists', {});
    const list = Array.isArray(r?.artists) ? r.artists : Array.isArray(r) ? r : [];
    return makeView('artists', 'LIBRARY ARTISTS', {
      badge: `${list.length} TOTAL`,
      rows: list.slice(0, 6).map((a) => ({ left: a.name || 'Artist', right: a.album_count ? `${a.album_count} albums` : '' })),
      footer: 'Navidrome Artists',
    });
  }
  if (view === 'genres') {
    const r = await callOliverMcp(url, 'list_genres', {});
    const list = Array.isArray(r?.genres) ? r.genres : Array.isArray(r) ? r : [];
    return makeView('genres', 'MUSIC GENRES', {
      badge: `${list.length} GENRES`,
      rows: list.slice(0, 6).map((g) => ({ left: g.name || g.value || 'Genre', right: g.song_count ? `${g.song_count} songs` : '' })),
      footer: 'Navidrome Genres',
    });
  }
  if (view === 'random') {
    const r = await callOliverMcp(url, 'get_random_songs', { size: 6 });
    const list = Array.isArray(r?.songs) ? r.songs : Array.isArray(r) ? r : [];
    return makeView('random', 'SHUFFLE PICKS', {
      badge: 'RANDOM',
      rows: list.slice(0, 6).map((s) => ({ left: s.title || s.name || 'Song', right: s.artist || '' })),
      footer: 'Navidrome Discovery',
    });
  }
  if (view === 'search' && params.query) {
    const r = await callOliverMcp(url, 'search_music', { query: String(params.query) });
    const songs = Array.isArray(r?.songs) ? r.songs : [];
    const albums = Array.isArray(r?.albums) ? r.albums : [];
    const artists = Array.isArray(r?.artists) ? r.artists : [];
    const rows = [
      ...artists.slice(0, 2).map((a) => ({ left: a.name, right: 'Artist' })),
      ...albums.slice(0, 2).map((a) => ({ left: a.name, right: a.artist || 'Album' })),
      ...songs.slice(0, 4).map((s) => ({ left: s.title || s.name, right: s.artist || '' })),
    ];
    return makeView('search', `MUSIC: ${params.query}`, {
      badge: `${rows.length} HITS`,
      rows: rows.length ? rows : [{ left: `No matches for "${params.query}"`, right: '' }],
      footer: 'Navidrome Search',
    });
  }
  return null;
}

async function resolveJellyfinView(view, params) {
  const url = OLIVER_MCP_ENDPOINTS.jellyfin;
  if (view === 'continue_watching') {
    const r = await callOliverMcp(url, 'get_continue_watching', {});
    const list = Array.isArray(r?.continue_watching) ? r.continue_watching : Array.isArray(r?.items) ? r.items : Array.isArray(r) ? r : [];
    return makeView('continue_watching', 'CONTINUE WATCHING', {
      badge: `${list.length} ITEMS`,
      rows: list.length
        ? list.slice(0, 6).map((it) => ({
            left: it.series_name ? `${it.series_name} · ${it.name}` : (it.name || it.title || 'Media'),
            right: it.progress_percent ? `${Math.round(it.progress_percent)}%` : String(it.year || it.type || ''),
          }))
        : [{ left: 'Nothing in progress', right: '' }],
      footer: 'Jellyfin Resume Queue',
    });
  }
  if (view === 'libraries') {
    const r = await callOliverMcp(url, 'list_libraries', {});
    const list = Array.isArray(r?.libraries) ? r.libraries : Array.isArray(r) ? r : [];
    return makeView('libraries', 'JELLYFIN LIBRARIES', {
      badge: `${list.length} LIBS`,
      rows: list.slice(0, 6).map((l) => ({ left: l.name || 'Library', right: l.collection_type || l.item_count || '' })),
      footer: 'Media Collections',
    });
  }
  if (view === 'search' && params.query) {
    const rawQuery = String(params.query);
    const extractItems = (r) => (Array.isArray(r?.items) ? r.items : Array.isArray(r?.results) ? r.results : []);
    let list = extractItems(await callOliverMcp(url, 'search_media', { query: rawQuery }));

    // Jellyfin's search_media is strict about punctuation/year suffixes ("Avengers Doomsday 2026"
    // misses "Avengers: Doomsday"). Retry with a cleaned title, then with a distinctive word
    // token filtered by every title token before giving up.
    if (!list.length) {
      const cleaned = rawQuery
        .replace(/[\(\[（]?(?:19|20)\d{2}[\)\]）]?/g, ' ')
        .replace(/[:\-–—]/g, ' ')
        .replace(/\s+/g, ' ')
        .trim();
      if (cleaned && cleaned.toLowerCase() !== rawQuery.toLowerCase()) {
        list = extractItems(await callOliverMcp(url, 'search_media', { query: cleaned }));
      }
      if (!list.length) {
        const tokens = [...new Set(
          cleaned.toLowerCase().split(/\s+/).filter((w) => w.length >= 3 && !/^(the|and|of|for|with|movie|film)$/.test(w))
        )];
        const norm = (s) => String(s || '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
        for (const token of tokens.sort((a, b) => b.length - a.length).slice(0, 2)) {
          try {
            const candidates = extractItems(await callOliverMcp(url, 'search_media', { query: token }));
            const matched = candidates.filter((it) => {
              const title = norm(it.name || it.title);
              return title && tokens.every((t) => title.includes(t));
            });
            if (matched.length) {
              list = matched;
              break;
            }
          } catch {
            // best-effort fallback; keep looking
          }
        }
      }
    }

    return makeView('search', `JELLYFIN: ${rawQuery}`, {
      badge: `${list.length} ${list.length === 1 ? "HIT" : "HITS"}`,
      rows: list.length
        ? list.slice(0, 6).map((it) => ({ left: it.name || it.title || 'Item', right: [it.year, it.type].filter(Boolean).join(' · ') }))
        : [{ left: `Not found for "${rawQuery}"`, right: '' }],
      footer: 'Jellyfin Library Search',
    });
  }
  return null;
}

async function resolveAudiobookshelfView(view, params) {
  const url = OLIVER_MCP_ENDPOINTS.audiobookshelf;
  if (view === 'series') {
    const r = await callOliverMcp(url, 'list_series', {});
    const list = Array.isArray(r?.series) ? r.series : Array.isArray(r?.results) ? r.results : [];
    return makeView('series', 'AUDIOBOOK SERIES', {
      badge: `${list.length} SERIES`,
      rows: list.slice(0, 6).map((s) => ({ left: s.name || 'Series', right: s.book_count ? `${s.book_count} books` : '' })),
      footer: 'Audiobookshelf',
    });
  }
  if (view === 'authors') {
    const r = await callOliverMcp(url, 'list_authors', {});
    const list = Array.isArray(r?.authors) ? r.authors : Array.isArray(r?.results) ? r.results : [];
    return makeView('authors', 'AUDIOBOOK AUTHORS', {
      badge: `${list.length} AUTHORS`,
      rows: list.slice(0, 6).map((a) => ({ left: a.name || 'Author', right: a.num_books || a.book_count ? `${a.num_books || a.book_count} books` : '' })),
      footer: 'Audiobookshelf',
    });
  }
  if (view === 'collections') {
    const r = await callOliverMcp(url, 'list_collections_and_playlists', {});
    const cols = [...(r?.collections || []), ...(r?.playlists || [])];
    return makeView('collections', 'AUDIO COLLECTIONS', {
      badge: `${cols.length} LISTS`,
      rows: cols.length
        ? cols.slice(0, 6).map((c) => ({ left: c.name || 'Collection', right: c.item_count ? `${c.item_count} items` : '' }))
        : [{ left: 'No collections yet', right: '' }],
      footer: 'Audiobookshelf',
    });
  }
  if (view === 'search' && params.query) {
    const r = await callOliverMcp(url, 'search_library', { query: String(params.query) });
    const list = [
      ...(r?.authors || []).map(a => ({ name: a.name, author: a.num_books == null ? 'Author' : a.num_books + ' books' })),
      ...(r?.books || r?.items || r?.results || []),
      ...(r?.series || []).map(s => ({ name: s.name, author: 'Series' })),
    ];
    return makeView('search', `AUDIOBOOKS: ${params.query}`, {
      badge: `${list.length} ${list.length === 1 ? "HIT" : "HITS"}`,
      rows: list.length
        ? list.slice(0, 6).map((b) => ({ left: b.title || b.name || 'Book', right: Array.isArray(b.authors) ? b.authors[0] : (b.author || '') }))
        : [{ left: `No matches for "${params.query}"`, right: '' }],
      footer: 'Audiobookshelf Search',
    });
  }
  return null;
}

async function resolveDockerView(view, params) {
  const url = OLIVER_MCP_ENDPOINTS.docker;
  if (view === 'errors') {
    const r = await callOliverMcp(url, 'get_recent_errors', { since: '1h', limit: 6 });
    const list = Array.isArray(r?.errors) ? r.errors : Array.isArray(r?.entries) ? r.entries : Array.isArray(r?.logs) ? r.logs : [];
    const rows = list.slice(0, 6).map((e) => {
      if (typeof e === 'string') {
        const cleaned = e.replace(/^\d{4}-\d{2}-\d{2}T[\d:.+-]+Z?\s*[|:\-]?\s*/, '');
        return { left: cleaned, right: 'ERR', tone: 'warn' };
      }
      const rawMsg = String(e.message || e.line || '').split('\n').map((s) => s.trim()).filter(Boolean);
      const bestLine = rawMsg.find((s) => !/^traceback\b|^file\s+"/i.test(s)) || rawMsg[0] || 'Error';
      const cleaned = bestLine.replace(/^\d{4}-\d{2}-\d{2}T[\d:.+-]+Z?\s*[|:\-]?\s*/, '');
      return {
        left: e.container || e.host || 'container',
        right: clip(cleaned, 28),
        tone: 'warn',
      };
    });
    return makeView('errors', 'RECENT DOCKER ERRORS', {
      badge: `${rows.length} RECENT`,
      rows: rows.length ? rows : [{ left: 'Zero recent container errors', right: 'CLEAN', tone: 'ok' }],
      footer: 'Loki 1h Error Tail',
    });
  }
  if (view === 'container' && params.container) {
    const rawC = params.container;
    const containerName = (typeof rawC === 'string'
      ? rawC
      : (rawC && typeof rawC === 'object' ? (rawC.container || rawC.name || rawC.id || '') : '')
    ).toString().trim();
    const hostName = typeof params.host === 'string' ? params.host.trim() : '';
    if (containerName && !/^(oliver|lowrance|all|host|docker)$/i.test(containerName)) {
      const r = await callOliverMcp(url, 'get_container_logs', {
        container: containerName,
        ...(hostName ? { host: hostName } : {}),
        limit: 6,
      });
      const list = Array.isArray(r?.entries) ? r.entries : Array.isArray(r?.logs) ? r.logs : Array.isArray(r?.lines) ? r.lines : asStr(r).split('\n').filter(Boolean);
      const rows = list.slice(-6).reverse().map((l) => ({ left: typeof l === 'string' ? l : (l.line || l.message || asStr(l)), right: '' })).filter((x) => x.left && x.left !== '{}' && x.left !== '[]');
      if (rows.length > 0) {
        return makeView('container', `LOGS: ${containerName}`, {
          badge: hostName || 'LIVE',
          rows,
          footer: 'Container Log Tail',
        });
      }
    }
    // Fallback to live recent errors if container was an object/host or had no matching tail
    return resolveDockerView('errors', params);
  }
  return null;
}

async function resolveHomeAssistantView(view) {
  const token = process.env.HA_MCP_TOKEN;
  if (!token) throw new Error('MCP credentials unavailable');
  const url = OLIVER_MCP_ENDPOINTS.homeassistant;

  if (view === 'sensors') {
    const raw = await callOliverMcp(url, 'homeassistant__GetLiveContext', {}, token);
    const rows = [];
    for (const block of asStr(raw.result || raw).split(/^- names?:\s*/m).slice(1)) {
      if (!/temperature|humidity|thermostat|lock|door|motion|battery|climate|weather/i.test(block)) continue;
      const state = block.match(/^\s*state:\s*(.+)$/m)?.[1];
      if (state) rows.push({ left: block.split('\n')[0], right: state.replace(/['"]/g, '') });
      if (rows.length >= 6) break;
    }
    return makeView('sensors', 'HOME SENSORS', {
      badge: `${rows.length} LIVE`,
      rows: rows.length ? rows : [{ left: 'No matching sensor readings', right: '—' }],
      footer: 'Home Assistant Live Context',
    });
  }

  if (view === 'repairs') {
    const raw = await callOliverMcp(url, 'repairs__get_issues', {}, token);
    const list = Array.isArray(raw?.issues) ? raw.issues : Array.isArray(raw) ? raw : [];
    return makeView('repairs', 'HA REPAIRS', {
      badge: list.length ? `${list.length} ISSUES` : 'HEALTHY',
      rows: list.length
        ? list.slice(0, 6).map((i) => ({ left: i.title || i.issue_id || asStr(i), right: i.severity || 'WARN', tone: 'warn' }))
        : [{ left: 'No Home Assistant repair issues', right: 'CLEAN', tone: 'ok' }],
      footer: 'Home Assistant Health',
    });
  }

  if (view === 'automations') {
    const raw = await callOliverMcp(url, 'automation__list_automations', {}, token);
    const list = Array.isArray(raw?.automations) ? raw.automations : Array.isArray(raw) ? raw : [];
    return makeView('automations', 'HA AUTOMATIONS', {
      badge: `${list.length} TOTAL`,
      rows: list.length
        ? list.slice(0, 6).map((a) => ({
            left: a.alias || a.name || a.entity_id || 'Automation',
            right: a.state === 'on' || a.enabled ? 'ON' : 'OFF',
            tone: a.state === 'on' || a.enabled ? 'ok' : '',
          }))
        : [{ left: 'No automations configured', right: 'IDLE' }],
      footer: 'Home Assistant Automations',
    });
  }

  if (view === 'todo') {
    const raw = await callOliverMcp(url, 'todo__get_items', { todo_list: process.env.HA_TODO_LIST || 'Shopping list' }, token);
    const list = Array.isArray(raw?.items) ? raw.items : Array.isArray(raw) ? raw : [];
    return makeView('todo', 'HOME TO-DO LIST', {
      badge: `${list.length} ITEMS`,
      rows: list.length
        ? list.slice(0, 6).map((it) => ({ left: it.summary || it.name || asStr(it), right: it.status || '' }))
        : [{ left: 'To-do list is empty', right: 'CLEAR', tone: 'ok' }],
      footer: 'Home Assistant Tasks',
    });
  }

  return null;
}

async function resolveQbittorrentView(view) {
  const url = OLIVER_MCP_ENDPOINTS.qbittorrent;
  if (view === 'categories') {
    const r = await callOliverMcp(url, 'list_categories', {});
    const cats = r?.categories && typeof r.categories === 'object' ? Object.keys(r.categories) : Array.isArray(r) ? r : [];
    return makeView('categories', 'TORRENT CATEGORIES', {
      badge: `${cats.length} CATS`,
      rows: cats.slice(0, 6).map((c) => ({ left: typeof c === 'string' ? c : (c.name || asStr(c)), right: 'CATEGORY' })),
      footer: 'qBittorrent',
    });
  }
  if (view === 'active' || view === 'seeding') {
    const r = await callOliverMcp(url, 'list_torrents', { filter: view === 'active' ? 'downloading' : 'seeding' }).catch(() => callOliverMcp(url, 'list_torrents', {}));
    const list = Array.isArray(r?.torrents) ? r.torrents : [];
    const filtered = list.filter((t) =>
      view === 'active' ? /download|meta/i.test(String(t.state || '')) : /up|seed/i.test(String(t.state || ''))
    );
    return makeView(view, view === 'active' ? 'ACTIVE DOWNLOADS' : 'SEEDING TORRENTS', {
      badge: `${filtered.length} ITEMS`,
      rows: filtered.length
        ? filtered.slice(0, 6).map((t) => ({ left: String(t.name || '').replace(/\./g, ' '), right: `${Math.round(Number(t.progress_pct ?? 0))}%` }))
        : [{ left: view === 'active' ? 'No active downloads' : 'Nothing currently seeding', right: 'IDLE' }],
      footer: 'qBittorrent Live',
    });
  }
  return null;
}

async function resolveVectorView(view, params) {
  if (view !== 'search' || !params.query) return null;
  const url = OLIVER_MCP_ENDPOINTS.vectors;
  const lib = String(params.library || 'jeopardy').trim();
  const r = await callOliverMcp(url, 'query_library', { library: lib, query: String(params.query), top_k: 5 });
  const list = Array.isArray(r?.results) ? r.results : [];
  return makeView('search', `VECTORS · ${lib}`, {
    badge: `${list.length} ${list.length === 1 ? "HIT" : "HITS"}`,
    rows: list.length
      ? list.slice(0, 5).map((hit) => ({
          left: hit.text || hit.metadata?.title || hit.metadata?.clue || hit.id || 'Match',
          right: hit.score ? `${Math.round(Number(hit.score) * 100)}%` : '',
        }))
      : [{ left: `No matches in ${lib}`, right: '' }],
    footer: `Query: ${clip(params.query, 30)}`,
  });
}

async function resolveMediaMoverView(view) {
  if (view !== 'destinations') return null;
  const url = OLIVER_MCP_ENDPOINTS.media_mover;
  const r = await callOliverMcp(url, 'list_destinations', {});
  const list = Array.isArray(r?.destinations) ? r.destinations : Array.isArray(r) ? r : Object.entries(r?.destinations || r || {}).map(([name, v]) => ({ name, type: v?.free_space || '' }));
  return makeView('destinations', 'FILING DESTINATIONS', {
    badge: `${list.length} TARGETS`,
    rows: list.slice(0, 6).map((d) => ({ left: d.name || d.category || d.label || asStr(d), right: d.type || '' })),
    footer: 'Available space',
  });
}

async function resolveJackettView(view, params) {
  const url = OLIVER_MCP_ENDPOINTS.jackett;
  const q = String(params.query || '').trim();
  if (q) {
    const r = await callOliverMcp(url, 'search_torrents', {
      query: q,
      limit: 8,
      sort_by: 'seeders',
      timeout_seconds: 8,
    });
    const list = Array.isArray(r?.results) ? r.results : [];
    const rows = list.slice(0, 6).map((it) => ({
      left: String(it.title || '').replace(/\./g, ' '),
      right: `${it.seeders ?? 0} S · ${it.size || it.tracker || ''}`,
      tone: Number(it.seeders || 0) >= 10 ? 'ok' : '',
    }));
    return makeView('search', `JACKETT: ${q}`, {
      badge: `${Number(r?.total_matched ?? list.length)} HITS`,
      rows: rows.length ? rows : [{ left: 'No torrents matched', right: '0 HITS', tone: 'warn' }],
      footer: list[0]?.tracker ? `Top tracker: ${list[0].tracker}` : 'Jackett Meta-Search',
    });
  }
  return null;
}

export async function resolveMcpTileView(slug, params = {}) {
  const view = String(params.view || '').toLowerCase().trim();
  if (!view || view === 'default' || view === 'overview' || view === 'now_playing' || view === 'progress' || view === 'fleet' || view === 'plugs' || view === 'libraries' || view === 'downloads') {
    // Allow explicit `libraries` on Jellyfin (not default!) and `search` when query passed
    if (!(slug === 'mcp-jellyfin-live' && view === 'libraries')) {
      if (!params.query && !params.container) return null;
    }
  }

  const effectiveView = view || (params.container ? 'container' : params.query ? 'search' : '');
  if (!effectiveView) return null;

  const cacheKey = `${slug}:${effectiveView}:${params.query || ''}:${params.container || ''}:${params.library || ''}`;
  const hit = viewCache.get(cacheKey);
  if (hit && Date.now() - hit.ts < CACHE_TTL_MS) return hit.data;

  let result = null;
  if (slug === 'mcp-router-live') result = await resolveRouterView(effectiveView);
  else if (slug === 'mcp-music-assistant-live') result = await resolveMusicAssistantView(effectiveView);
  else if (slug === 'mcp-navidrome-live') result = await resolveNavidromeView(effectiveView, params);
  else if (slug === 'mcp-jellyfin-live') result = await resolveJellyfinView(effectiveView, params);
  else if (slug === 'mcp-audiobookshelf-live') result = await resolveAudiobookshelfView(effectiveView, params);
  else if (slug === 'mcp-docker-live' || slug === 'mcp-docker-logs-tile') result = await resolveDockerView(effectiveView, params);
  else if (slug === 'mcp-jackett-search-tile') result = await resolveJackettView(effectiveView, params);
  else if (slug === 'mcp-smart-plugs-live') result = await resolveHomeAssistantView(effectiveView);
  else if (slug === 'mcp-qbittorrent-live') result = await resolveQbittorrentView(effectiveView);
  else if (slug === 'mcp-vectors-live') result = await resolveVectorView(effectiveView, params);
  else if (slug === 'mcp-media-mover-live') result = await resolveMediaMoverView(effectiveView);

  if (result) {
    if (viewCache.size > 100) viewCache.clear();
    viewCache.set(cacheKey, { ts: Date.now(), data: result });
  }
  return result;
}

// A view belongs to a particular panel instance. Never publish query results
// under a shared feed key or let an old query overwrite a replacement slot.
export async function refreshVisibleViews(store, service, resolve = resolveMcpTileView) {
  const scene = store.state.scene;
  const slugMap = {
    jackett: 'mcp-jackett-search-tile',
    docker_logs: 'mcp-docker-logs-tile',
  };
  const slug = slugMap[service] || ('mcp-' + service.replaceAll('_', '-') + '-live');
  const jobs = new Map();
  await Promise.all(scene.elements.map(async el => {
    const props = el.props;
    const data = props?.instanceData;
    if (props?.artifactSlug !== slug || props.loading || !data ||
        !(data.view || data.query || data.container)) return;
    const key = JSON.stringify([data.view, data.query, data.container, data.library]);
    if (!jobs.has(key)) jobs.set(key, resolve(slug, data));
    let patch;
    try {
      const view = await jobs.get(key);
      if (!view || view.updatedAt === data.mcpView?.updatedAt) return;
      if (!props.refreshFailed && !props.loadError && data.mcpView &&
          isDeepStrictEqual({ ...data.mcpView, updatedAt: view.updatedAt }, view)) {
        if (store.state.scene === scene && scene.elements.includes(el)) {
          store.patchElementIfScene(scene.id, el.id, { props: { confirmedAt: view.updatedAt } }, true);
        }
        return;
      }
      patch = { confirmedAt: null, instanceData: { ...data, mcpView: view, error: null }, loadError: null, refreshFailed: false };
    } catch {
      if (props.refreshFailed) return;
      patch = { refreshFailed: true };
    }
    if (store.state.scene.id !== scene.id || !store.state.scene.elements.includes(el)) return;
    store.patchElementIfScene(scene.id, el.id, { props: patch }, true);
  }));
}
