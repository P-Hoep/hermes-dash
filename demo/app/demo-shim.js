// Static Cloudflare Pages Demo Shim (strictly in-memory — settings reset on reload!)
(function () {
  const bundle = window.__HERMES_DEMO_DATA__ || { artifacts: {}, artifactList: [], scenes: [], apiKeys: [] };

  // Make localStorage strictly ephemeral in demo mode so settings never persist across reloads
  const memStore = new Map();
  try {
    Object.defineProperty(window, 'localStorage', {
      configurable: true,
      value: {
        getItem: (k) => (memStore.has(String(k)) ? memStore.get(String(k)) : null),
        setItem: (k, v) => { memStore.set(String(k), String(v)); },
        removeItem: (k) => { memStore.delete(String(k)); },
        clear: () => { memStore.clear(); },
      },
    });
  } catch { /* fallback */ }

  let activeSceneIdx = 0;
  let revision = 1;
  let autoCycle = true;
  let theme = { palette: 'metro', mode: 'dark', colorFilter: 'none', customCss: '', tileRadius: 0, tileGap: 8, accentColor: null, liveFlip: true };
  let settings = { disabledArtifacts: [], directorPrompt: 'Demo Mode: Try changing Color Profiles, Theme Palettes, Custom CSS, or clicking any tile to expand fullscreen!', voiceProfile: 'demo', tileCountMin: 6, tileCountMax: 10 };
  const apiKeys = bundle.apiKeys.map((k) => ({ ...k }));
  const tiles = bundle.artifactList.map((t) => ({ ...t }));
  const sockets = new Set();

  function buildScene(idx) {
    const def = bundle.scenes[idx % bundle.scenes.length];
    return {
      id: def.id + '_' + revision,
      title: def.title,
      mode: 'scene',
      layout: def.layout,
      columns: def.columns,
      rows: def.rows,
      gap: def.gap,
      padding: def.padding,
      theme: theme.mode === 'light' ? 'light' : 'dark',
      elements: def.slots.map((s) => {
        const art = bundle.artifacts[s.slug];
        return {
          id: 'slot_' + s.slot,
          type: 'html',
          content: art ? art.code : { html: '', css: '', js: '' },
          props: { slot: s.slot, artifactSlug: s.slug, dataKeys: art?.dataKeys || [], instanceData: s.data || {} },
          layout: { colSpan: s.colSpan || 1, rowSpan: s.rowSpan || 1 },
          style: {},
          animation: 'tile-turnstile',
        };
      }),
    };
  }

  let currentScene = buildScene(0);

  function fullState() {
    return {
      revision,
      serverBootId: 'demo-static',
      serverTime: new Date().toISOString(),
      connectedClients: 1,
      theme: { ...theme },
      settings: { ...settings },
      ambient: { mode: 'aurora', showClock: true, showTitle: true, title: 'HERMES', subtitle: 'Interactive Live Tiles Demo' },
      scene: currentScene,
      notifications: [],
      expression: { visible: false },
      data: {},
      historyDepth: 0,
    };
  }

  function broadcast(msg) {
    const payload = JSON.stringify(msg);
    sockets.forEach((ws) => ws._deliver(payload));
  }

  function switchBoard(nextIdx) {
    activeSceneIdx = ((nextIdx % bundle.scenes.length) + bundle.scenes.length) % bundle.scenes.length;
    revision++;
    const def = bundle.scenes[activeSceneIdx];
    if (def.palette) {
      theme = { ...theme, palette: def.palette };
      broadcast({ type: 'theme:update', revision, theme: { ...theme } });
    }
    currentScene = buildScene(activeSceneIdx);
    broadcast({ type: 'scene:set', revision, scene: currentScene });
    const st = document.getElementById('status-text');
    if (st) st.textContent = 'Demo ' + (activeSceneIdx + 1) + '/' + bundle.scenes.length;
  }

  // Auto-cycle quickly through all diverse boards unless user is in a modal or expanded tile!
  setInterval(() => {
    if (!autoCycle) return;
    const anyModal = document.querySelector('.hd-modal:not(.hidden)');
    const expanded = document.querySelector('#scene-stage.has-expanded-tile');
    if (anyModal || expanded) return;
    switchBoard(activeSceneIdx + 1);
  }, 9000);

  class DemoWebSocket extends EventTarget {
    constructor() {
      super();
      this.readyState = 0;
      sockets.add(this);
      setTimeout(() => {
        this.readyState = 1;
        this.dispatchEvent(new Event('open'));
        this._deliver(JSON.stringify({ type: 'state:full', state: fullState() }));
      }, 30);
    }
    _deliver(data) {
      if (this.readyState !== 1) return;
      this.dispatchEvent(new MessageEvent('message', { data }));
    }
    send() {}
    close() {
      this.readyState = 3;
      sockets.delete(this);
    }
  }
  window.WebSocket = DemoWebSocket;

  const origFetch = window.fetch.bind(window);
  function jsonRes(obj, status = 200) {
    return Promise.resolve(new Response(JSON.stringify(obj), { status, headers: { 'Content-Type': 'application/json' } }));
  }

  window.fetch = async function (input, init = {}) {
    const url = typeof input === 'string' ? input : input.url;
    const method = (init.method || 'GET').toUpperCase();
    const u = new URL(url, window.location.origin);
    const p = u.pathname;

    if (p === '/auth/status') return jsonRes({ authenticated: true, user: 'demo' });
    if (p === '/auth/logout') return jsonRes({ ok: true });
    if (p === '/api/state') return jsonRes(fullState());
    if (p === '/api/settings' && method === 'GET') {
      return jsonRes({ settings, theme, apiKeys, tiles });
    }
    if (p === '/api/settings' && method === 'PUT') {
      const body = JSON.parse(init.body || '{}');
      if (body.thinkingTile) settings.thinkingTile = body.thinkingTile;
      if (body.thinkingOptions) settings.thinkingOptions = { ...settings.thinkingOptions, ...body.thinkingOptions };
      if (body.voiceProfile !== undefined) settings.voiceProfile = String(body.voiceProfile);
      if (body.directorPrompt !== undefined) settings.directorPrompt = String(body.directorPrompt);
      if (body.tileCountMin !== undefined || body.tileCountMax !== undefined) {
        let lo = Math.max(1, Math.min(24, Number(body.tileCountMin ?? settings.tileCountMin ?? 6)));
        let hi = Math.max(1, Math.min(24, Number(body.tileCountMax ?? settings.tileCountMax ?? 10)));
        if (lo > hi) {
          if (body.tileCountMin !== undefined && body.tileCountMax === undefined) hi = lo;
          else if (body.tileCountMax !== undefined && body.tileCountMin === undefined) lo = hi;
          else [lo, hi] = [hi, lo];
        }
        settings.tileCountMin = lo;
        settings.tileCountMax = hi;
      }
      if (body.theme && typeof body.theme === 'object') {
        theme = { ...theme, ...body.theme };
        revision++;
        broadcast({ type: 'theme:update', revision, theme: { ...theme } });
      }
      broadcast({ type: 'settings:update', revision, settings: { ...settings } });
      return jsonRes({ ok: true, settings, theme });
    }
    if (p.startsWith('/api/settings/tiles/') && p.endsWith('/toggle') && method === 'POST') {
      const slug = decodeURIComponent(p.slice('/api/settings/tiles/'.length, -'/toggle'.length));
      const body = JSON.parse(init.body || '{}');
      const t = tiles.find((x) => x.slug === slug);
      if (t) t.enabled = Boolean(body.enabled);
      return jsonRes({ ok: true, slug, enabled: t?.enabled });
    }
    if (p === '/api/settings/api-keys' && method === 'PUT') {
      const body = JSON.parse(init.body || '{}');
      const k = apiKeys.find((x) => x.envVar === body.envVar);
      if (k) {
        const v = String(body.value || '').trim();
        k.configured = Boolean(v);
        k.source = v ? 'settings' : 'none';
        k.masked = v ? '••••' + v.slice(-4) : '';
      }
      return jsonRes({ ok: true, apiKeys, tiles });
    }
    if (p.startsWith('/api/artifacts/') && p.endsWith('/code')) {
      const slug = decodeURIComponent(p.slice('/api/artifacts/'.length, -'/code'.length));
      const art = bundle.artifacts[slug];
      if (!art) return jsonRes({ error: 'Not found' }, 404);
      return jsonRes({ ok: true, artifact: art });
    }
    if (p === '/api/ask-hermes' && method === 'POST') {
      switchBoard(activeSceneIdx + 1);
      return jsonRes({
        ok: true,
        answer: 'Demo Mode: switched to "' + currentScene.title + '"! (Deploy your own Hermes Display server to connect live voice & MCP tools.)',
      });
    }
    return origFetch(input, init);
  };

  window.addEventListener('DOMContentLoaded', () => {
    const st = document.getElementById('status-text');
    if (st) st.textContent = 'Demo 1/' + bundle.scenes.length;

    const pill = document.getElementById('status-pill');
    const askBtn = document.getElementById('ask-btn');
    if (pill && !document.getElementById('demo-info-btn')) {
      const nextBtn = document.createElement('button');
      nextBtn.id = 'demo-next-btn';
      nextBtn.className = 'pill-btn';
      nextBtn.title = 'Next Demo Board';
      nextBtn.textContent = '⏭';
      nextBtn.addEventListener('click', () => switchBoard(activeSceneIdx + 1));

      const infoBtn = document.createElement('button');
      infoBtn.id = 'demo-info-btn';
      infoBtn.className = 'pill-btn';
      infoBtn.title = 'About Hermes Display & GitHub Repo';
      infoBtn.textContent = 'ⓘ';

      const galleryBtn = document.createElement('a');
      galleryBtn.id = 'demo-gallery-btn';
      galleryBtn.className = 'pill-btn';
      galleryBtn.href = '/gallery.html';
      galleryBtn.target = '_blank';
      galleryBtn.rel = 'noopener';
      galleryBtn.title = 'Tile Showcase & Screenshots';
      galleryBtn.textContent = '▦';
      galleryBtn.style.textDecoration = 'none';

      if (askBtn) {
        pill.insertBefore(nextBtn, askBtn);
        pill.insertBefore(infoBtn, askBtn);
        pill.insertBefore(galleryBtn, askBtn);
      } else {
        pill.append(nextBtn, infoBtn, galleryBtn);
      }

      const modal = document.createElement('div');
      modal.id = 'demo-info-modal';
      modal.className = 'hd-modal hidden';
      modal.setAttribute('role', 'dialog');
      modal.setAttribute('aria-modal', 'true');
      modal.innerHTML = `
        <div class="hd-modal-card" style="max-width:720px;">
          <div class="hd-modal-hdr">
            <div>
              <h3>Hermes Display — Windows Live Tiles for AI Agents</h3>
              <p class="hd-muted">Interactive static demo · cycles through 11 layouts every 9s (settings reset on reload)</p>
            </div>
            <button id="demo-info-close" class="hd-icon-btn" title="Close">✕</button>
          </div>
          <div style="display:flex;flex-direction:column;gap:12px;font-size:14.5px;line-height:1.5;color:#e2e8f0;overflow-y:auto;padding-right:4px;">
            <p><strong>Hermes Display</strong> turns any TV (Google TV, Android TV, Fire TV) or browser into a live, edge-to-edge <strong>Windows Live Tiles</strong> wall controlled in real time by AI assistants via <strong>Streamable HTTP MCP</strong>.</p>
            <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(220px,1fr));gap:10px;">
              <div style="background:rgba(255,255,255,0.06);padding:12px;border-left:3px solid #0078d4;">
                <strong>Live MCP Updates</strong><br><span class="hd-muted">Agents call <code>get_dashboard_briefing</code> and <code>set_panel</code> to compose hole-free tile walls dynamically as you talk — skipping automatically when 0 viewers are connected.</span>
              </div>
              <div style="background:rgba(255,255,255,0.06);padding:12px;border-left:3px solid #10b981;">
                <strong>Custom Bot-Made Tiles</strong><br><span class="hd-muted">Agents can code, visually inspect, and save new reusable parameterized HTML/SVG/Canvas tiles right in the persistent library.</span>
              </div>
              <div style="background:rgba(255,255,255,0.06);padding:12px;border-left:3px solid #a855f7;">
                <strong>Auto-Fetching &amp; API-Key Gated</strong><br><span class="hd-muted">Zero-effort tiles for digital clocks, cellular automata, pixel pets, seasonal holidays, psychedelic pixels, NASA, weather, maps, Firecrawl, Jeopardy!, &amp; homelab MCPs.</span>
              </div>
              <div style="background:rgba(255,255,255,0.06);padding:12px;border-left:3px solid #f59e0b;">
                <strong>TV Remote, Color Profiles &amp; CSS</strong><br><span class="hd-muted">Press <strong>OK</strong> on any tile to expand fullscreen, press <strong>Down</strong> onto this pill for Settings, 13 Color Profiles, 11 Palettes &amp; live Custom CSS overrides.</span>
              </div>
            </div>
            <div style="display:flex;flex-wrap:wrap;gap:10px;margin-top:4px;">
              <a class="hd-btn hd-btn-primary" style="text-decoration:none;" href="https://github.com/P-Hoep/hermes-dash" target="_blank" rel="noopener">GitHub Repository ↗</a>
              <a class="hd-btn" style="text-decoration:none;" href="/gallery.html" target="_blank" rel="noopener">Tile Gallery &amp; Screenshots ↗</a>
              <a class="hd-btn" style="text-decoration:none;" href="/agents.html" target="_blank" rel="noopener">Agent Setup Guide (/agents.html) ↗</a>
              <a class="hd-btn" style="text-decoration:none;" href="/llms.txt" target="_blank" rel="noopener">Raw llms.txt ↗</a>
              <a class="hd-btn" style="text-decoration:none;" href="https://github.com/P-Hoep/hermes-dash/raw/main/android/dist/hermes-display.apk" target="_blank" rel="noopener">Android TV APK ⬇</a>
            </div>
          </div>
        </div>
      `;
      document.body.appendChild(modal);

      const close = () => modal.classList.add('hidden');
      infoBtn.addEventListener('click', () => modal.classList.toggle('hidden'));
      modal.querySelector('#demo-info-close')?.addEventListener('click', close);
      modal.addEventListener('click', (e) => { if (e.target === modal) close(); });
      document.addEventListener('keydown', (e) => {
        if ((e.key === 'Escape' || e.key === 'GoBack' || e.key === 'BrowserBack') && !modal.classList.contains('hidden')) {
          e.preventDefault();
          close();
        }
      });
    }
  });
})();
