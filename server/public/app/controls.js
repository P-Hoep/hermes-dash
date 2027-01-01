// Hermes Display — Interactive Controls:
// 1) Local Per-Device Display Overrides (Day/Night, Dimmer, Grayscale/Inverted CSS filters)
// 2) Global Settings Modal (Tiles Enable/Disable + Live Preview + Bot-Made Delete, Bot Prompt & Voice Profile)
// 3) Silent Ask Hermes Text Query Modal (updates TV tiles with ZERO audio playback)
// 4) Remote D-Pad Navigation + Smooth Fullscreen Tile Expand Animation

const LOCAL_PREFS_KEY = 'hermes_display_local_prefs_v1';

export const VALID_PALETTES = [
  'metro', 'obsidian', 'nordic', 'sunset', 'forest', 'cyber', 'pastel',
  'monochrome', 'ocean', 'amber', 'rose',
];

export const VALID_COLOR_FILTERS = [
  'none', 'grayscale', 'invert', 'grayscale-invert', 'sepia', 'warm-amber',
  'night-red', 'nordic-cool', 'cyber-vivid', 'muted-matte', 'high-contrast', 'phosphor-green',
];

export function loadLocalPrefs() {
  try {
    const raw = JSON.parse(localStorage.getItem(LOCAL_PREFS_KEY) || '{}');
    return {
      modeOverride: ['global', 'dark', 'light', 'auto'].includes(raw.modeOverride) ? raw.modeOverride : 'global',
      paletteOverride: raw.paletteOverride === 'global' || VALID_PALETTES.includes(raw.paletteOverride)
        ? raw.paletteOverride
        : 'global',
      dim: Math.max(0, Math.min(75, Number(raw.dim) || 0)),
      colorFilter: raw.colorFilter === 'global' || VALID_COLOR_FILTERS.includes(raw.colorFilter)
        ? raw.colorFilter
        : 'global',
      customCss: typeof raw.customCss === 'string' ? raw.customCss.slice(0, 16384) : '',
    };
  } catch {
    return { modeOverride: 'global', paletteOverride: 'global', dim: 0, colorFilter: 'global', customCss: '' };
  }
}

export function saveLocalPrefs(prefs) {
  try {
    localStorage.setItem(LOCAL_PREFS_KEY, JSON.stringify(prefs));
  } catch {
    // ignore
  }
}

export function applyLocalVisualFilters(prefs, globalTheme = null) {
  const root = document.getElementById('app-root');
  const dimLayer = document.getElementById('local-dim-layer');
  const effectiveFilter =
    prefs && prefs.colorFilter && prefs.colorFilter !== 'global'
      ? prefs.colorFilter
      : (globalTheme && VALID_COLOR_FILTERS.includes(globalTheme.colorFilter) ? globalTheme.colorFilter : 'none');

  if (root) {
    for (const f of VALID_COLOR_FILTERS) {
      if (f !== 'none') root.classList.remove(`filter-${f}`);
    }
    if (effectiveFilter && effectiveFilter !== 'none') {
      root.classList.add(`filter-${effectiveFilter}`);
    }
  }
  if (dimLayer) {
    dimLayer.style.opacity = String((Number(prefs?.dim) || 0) / 100);
  }
  return effectiveFilter;
}

export function initDisplayControls({
  getState,
  onLocalPrefsChanged,
  buildPreviewDoc,
}) {
  let localPrefs = loadLocalPrefs();
  applyLocalVisualFilters(localPrefs);

  const settingsModal = document.getElementById('settings-modal');
  const askModal = document.getElementById('ask-modal');
  const expandBar = document.getElementById('expand-bar');
  const sceneStage = document.getElementById('scene-stage');

  let cachedTiles = [];
  let cachedApiKeys = [];
  let cachedSettings = { disabledArtifacts: [], directorPrompt: '', voiceProfile: 'default' };
  let activeFilter = 'all';
  let expandedElId = null;
  let focusedIndex = -1;
  let pillFocusedIndex = -1;

  const statusPill = document.getElementById('status-pill');
  function getPillButtons() {
    return Array.from(statusPill?.querySelectorAll('.pill-btn') || []);
  }

  function clearPillFocus() {
    pillFocusedIndex = -1;
    statusPill?.classList.remove('pill-focused');
    getPillButtons().forEach((b) => b.classList.remove('pill-btn-focused'));
  }

  function focusPillButton(idx = 1) {
    const btns = getPillButtons();
    if (!btns.length) return false;
    clearFocusHighlight();
    const clamped = ((idx % btns.length) + btns.length) % btns.length;
    pillFocusedIndex = clamped;
    statusPill?.classList.add('pill-focused');
    btns.forEach((b, i) => b.classList.toggle('pill-btn-focused', i === clamped));
    btns[clamped].focus?.({ preventScroll: true });
    return true;
  }

  function focusBottomRowTile() {
    const shells = getTileShells();
    if (!shells.length) return;
    let bestIdx = shells.length - 1;
    let maxBottom = -1;
    shells.forEach((s, i) => {
      const r = s.getBoundingClientRect();
      if (r.bottom >= maxBottom - 10) {
        maxBottom = Math.max(maxBottom, r.bottom);
        bestIdx = i;
      }
    });
    clearPillFocus();
    setFocusedTile(bestIdx);
  }

  // ---------- Tile Click-to-Expand Fullscreen + D-Pad Navigation ----------
  function getTileShells() {
    return Array.from(sceneStage.querySelectorAll('.el-shell'));
  }

  function clearFocusHighlight() {
    getTileShells().forEach((n) => n.classList.remove('tile-focused'));
  }

  function setFocusedTile(idx) {
    const shells = getTileShells();
    if (!shells.length) {
      focusedIndex = -1;
      return;
    }
    const clamped = ((idx % shells.length) + shells.length) % shells.length;
    focusedIndex = clamped;
    clearFocusHighlight();
    shells[clamped].classList.add('tile-focused');
    shells[clamped].focus?.({ preventScroll: true });
  }

  function expandTile(shell) {
    if (!shell) return;
    const id = shell.dataset.elId;
    if (expandedElId === id) return;
    collapseExpandedTile(false);
    expandedElId = id;
    shell.classList.add('is-expanded');
    sceneStage.classList.add('has-expanded-tile');
    expandBar.classList.remove('hidden');
  }

  function collapseExpandedTile(restoreFocus = true) {
    if (!expandedElId) return;
    const prev = sceneStage.querySelector(`.el-shell[data-el-id="${CSS.escape(expandedElId)}"]`);
    if (prev) prev.classList.remove('is-expanded');
    sceneStage.classList.remove('has-expanded-tile');
    expandBar.classList.add('hidden');
    expandedElId = null;
    if (restoreFocus && prev) {
      prev.classList.add('tile-focused');
    }
  }

  function stepExpandedTile(delta) {
    const shells = getTileShells();
    if (!shells.length) return;
    const curIdx = shells.findIndex((s) => s.dataset.elId === expandedElId);
    const nextIdx = ((curIdx + delta) % shells.length + shells.length) % shells.length;
    expandTile(shells[nextIdx]);
  }

  function moveFocusDirection(dir) {
    const shells = getTileShells();
    if (!shells.length) return;
    if (focusedIndex < 0 || focusedIndex >= shells.length) {
      setFocusedTile(0);
      return;
    }
    const cur = shells[focusedIndex].getBoundingClientRect();
    const cx = cur.left + cur.width / 2;
    const cy = cur.top + cur.height / 2;
    let bestIdx = -1;
    let bestScore = Infinity;

    for (let i = 0; i < shells.length; i++) {
      if (i === focusedIndex) continue;
      const r = shells[i].getBoundingClientRect();
      const tx = r.left + r.width / 2;
      const ty = r.top + r.height / 2;
      const dx = tx - cx;
      const dy = ty - cy;
      if (dir === 'right' && dx <= 12) continue;
      if (dir === 'left' && dx >= -12) continue;
      if (dir === 'down' && dy <= 12) continue;
      if (dir === 'up' && dy >= -12) continue;
      const primary = dir === 'left' || dir === 'right' ? Math.abs(dx) : Math.abs(dy);
      const secondary = dir === 'left' || dir === 'right' ? Math.abs(dy) : Math.abs(dx);
      const score = primary + secondary * 2.4;
      if (score < bestScore) {
        bestScore = score;
        bestIdx = i;
      }
    }
    if (bestIdx >= 0) {
      clearPillFocus();
      setFocusedTile(bestIdx);
      return true;
    }
    return false;
  }

  function decorateTileShell(shell) {
    shell.tabIndex = 0;
    if (!shell.querySelector('.tile-click-shield')) {
      const shield = document.createElement('div');
      shield.className = 'tile-click-shield';
      shield.addEventListener('click', (e) => {
        e.stopPropagation();
        const shells = getTileShells();
        focusedIndex = shells.indexOf(shell);
        if (expandedElId === shell.dataset.elId) collapseExpandedTile();
        else expandTile(shell);
      });
      shell.appendChild(shield);
    }
  }

  document.getElementById('expand-close')?.addEventListener('click', () => collapseExpandedTile());
  document.getElementById('expand-prev')?.addEventListener('click', () => stepExpandedTile(-1));
  document.getElementById('expand-next')?.addEventListener('click', () => stepExpandedTile(1));

  // ---------- Modals: Open / Close Helpers ----------
  function isAnyModalOpen() {
    return !settingsModal.classList.contains('hidden') || !askModal.classList.contains('hidden');
  }

  function openAskModal() {
    settingsModal.classList.add('hidden');
    askModal.classList.remove('hidden');
    const inp = document.getElementById('ask-input');
    const st = document.getElementById('ask-status');
    st.classList.add('hidden');
    st.textContent = '';
    setTimeout(() => inp?.focus(), 40);
  }

  function closeAskModal() {
    askModal.classList.add('hidden');
  }

  async function openSettingsModal(initialTab = 'tiles') {
    askModal.classList.add('hidden');
    settingsModal.classList.remove('hidden');
    switchSettingsTab(initialTab);
    syncLocalSettingsUi();
    await refreshGlobalSettings();
    setTimeout(() => {
      settingsModal.querySelector('.hd-tab.active')?.focus();
    }, 40);
  }

  function closeSettingsModal() {
    settingsModal.classList.add('hidden');
  }

  function switchSettingsTab(tabName) {
    settingsModal.querySelectorAll('.hd-tab').forEach((btn) => {
      btn.classList.toggle('active', btn.dataset.tab === tabName);
    });
    settingsModal.querySelectorAll('.hd-tab-pane').forEach((pane) => {
      pane.classList.toggle('hidden', pane.id !== `tab-${tabName}`);
    });
  }

  settingsModal.querySelectorAll('.hd-tab').forEach((btn) => {
    btn.addEventListener('click', () => switchSettingsTab(btn.dataset.tab));
  });

  document.getElementById('settings-btn')?.addEventListener('click', () => openSettingsModal('tiles'));
  document.getElementById('settings-close')?.addEventListener('click', () => closeSettingsModal());
  document.getElementById('ask-btn')?.addEventListener('click', () => openAskModal());
  document.getElementById('ask-close')?.addEventListener('click', () => closeAskModal());

  settingsModal.addEventListener('click', (e) => {
    if (e.target === settingsModal) closeSettingsModal();
  });
  askModal.addEventListener('click', (e) => {
    if (e.target === askModal) closeAskModal();
  });

  // ---------- Silent Ask Hermes Form ----------
  document.getElementById('ask-form')?.addEventListener('submit', async (e) => {
    e.preventDefault();
    const inp = document.getElementById('ask-input');
    const btn = document.getElementById('ask-submit');
    const st = document.getElementById('ask-status');
    const query = String(inp?.value || '').trim();
    if (!query) return;
    btn.disabled = true;
    inp.disabled = true;
    st.className = 'hd-ask-status is-loading';
    st.textContent = 'Asking Hermes silently and updating your TV tiles…';
    try {
      const r = await fetch('/api/ask-hermes', {
        method: 'POST',
        credentials: 'same-origin',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ query }),
      });
      const j = await r.json();
      if (!r.ok || !j.ok) {
        st.className = 'hd-ask-status is-error';
        st.textContent = j.error || 'Request failed.';
      } else {
        st.className = 'hd-ask-status is-ok';
        st.textContent = j.answer || 'Display updated silently!';
        inp.value = '';
        setTimeout(() => {
          if (!askModal.classList.contains('hidden')) closeAskModal();
        }, 2800);
      }
    } catch (err) {
      st.className = 'hd-ask-status is-error';
      st.textContent = err.message || 'Network error.';
    } finally {
      btn.disabled = false;
      inp.disabled = false;
    }
  });

  // ---------- Global Settings: Tiles List, Live Preview, Enable/Disable, Bot-Made Delete ----------
  async function refreshGlobalSettings() {
    try {
      const r = await fetch('/api/settings', { credentials: 'same-origin' });
      if (!r.ok) return;
      const data = await r.json();
      cachedSettings = data.settings || cachedSettings;
      cachedTiles = Array.isArray(data.tiles) ? data.tiles : [];
      cachedApiKeys = Array.isArray(data.apiKeys) ? data.apiKeys : [];
      const profInput = document.getElementById('voice-profile-input');
      const promptInput = document.getElementById('director-prompt-input');
      const palSel = document.getElementById('global-palette-select');
      const modeSel = document.getElementById('global-mode-select');
      const filtSel = document.getElementById('global-filter-select');
      const globalCssInput = document.getElementById('global-custom-css-input');
      if (profInput) profInput.value = cachedSettings.voiceProfile || 'default';
      if (promptInput) promptInput.value = cachedSettings.directorPrompt || '';
      if (palSel && data.theme?.palette) palSel.value = data.theme.palette;
      if (modeSel && data.theme?.mode) modeSel.value = data.theme.mode;
      if (filtSel) filtSel.value = data.theme?.colorFilter || 'none';
      if (globalCssInput) globalCssInput.value = data.theme?.customCss || '';
      highlightProfileChips(cachedSettings.voiceProfile || 'default');
      renderTileList();
      renderApiKeysList();
    } catch {
      // ignore
    }
  }

  function highlightProfileChips(val) {
    const low = String(val || '').toLowerCase().trim();
    document.querySelectorAll('#profile-chips .hd-chip').forEach((c) => {
      c.classList.toggle('active', c.dataset.profile === low);
    });
  }

  document.querySelectorAll('#profile-chips .hd-chip').forEach((c) => {
    c.addEventListener('click', () => {
      const inp = document.getElementById('voice-profile-input');
      if (inp) inp.value = c.dataset.profile;
      highlightProfileChips(c.dataset.profile);
    });
  });

  document.getElementById('voice-profile-input')?.addEventListener('input', (e) => {
    highlightProfileChips(e.target.value);
  });

  document.getElementById('save-bot-settings')?.addEventListener('click', async () => {
    const st = document.getElementById('bot-save-status');
    st.textContent = 'Saving…';
    const voiceProfile = document.getElementById('voice-profile-input')?.value || 'default';
    const directorPrompt = document.getElementById('director-prompt-input')?.value || '';
    const palette = document.getElementById('global-palette-select')?.value;
    const mode = document.getElementById('global-mode-select')?.value;
    const colorFilter = document.getElementById('global-filter-select')?.value || 'none';
    const customCss = document.getElementById('global-custom-css-input')?.value || '';
    try {
      const r = await fetch('/api/settings', {
        method: 'PUT',
        credentials: 'same-origin',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          voiceProfile,
          directorPrompt,
          theme: { palette, mode, colorFilter, customCss },
        }),
      });
      const j = await r.json();
      st.textContent = j.ok ? 'Saved globally!' : (j.error || 'Failed');
      setTimeout(() => { st.textContent = ''; }, 2500);
    } catch {
      st.textContent = 'Save error';
    }
  });

  function renderTileList() {
    const listEl = document.getElementById('tile-list');
    const countsEl = document.getElementById('tile-counts');
    const q = String(document.getElementById('tile-search')?.value || '').trim().toLowerCase();
    if (!listEl) return;

    const enabledCount = cachedTiles.filter((t) => t.enabled).length;
    const botCount = cachedTiles.filter((t) => t.source === 'agent').length;
    if (countsEl) {
      countsEl.textContent = `${enabledCount}/${cachedTiles.length} enabled · ${botCount} bot-made`;
    }

    const filtered = cachedTiles.filter((t) => {
      if (activeFilter === 'enabled' && !t.enabled) return false;
      if (activeFilter === 'disabled' && t.enabled) return false;
      if (activeFilter === 'agent' && t.source !== 'agent') return false;
      if (q) {
        const hay = `${t.slug} ${t.name} ${t.description || ''} ${(t.tags || []).join(' ')}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });

    // Sort bot-made first when viewing all, then alphabetical
    filtered.sort((a, b) => {
      if (a.source === 'agent' && b.source !== 'agent') return -1;
      if (b.source === 'agent' && a.source !== 'agent') return 1;
      return a.slug.localeCompare(b.slug);
    });

    listEl.innerHTML = '';
    for (const tile of filtered) {
      const row = document.createElement('div');
      row.className = `hd-tile-row${tile.enabled ? '' : ' is-disabled'}`;

      const info = document.createElement('div');
      info.className = 'hd-tile-info';
      const titleLine = document.createElement('div');
      titleLine.className = 'hd-tile-name';
      const nameSpan = document.createElement('span');
      nameSpan.textContent = tile.name;
      titleLine.appendChild(nameSpan);
      if (tile.source === 'agent') {
        const badge = document.createElement('span');
        badge.className = 'hd-badge-bot';
        badge.textContent = 'BOT-MADE';
        titleLine.appendChild(badge);
      }
      const missingKeys = Array.isArray(tile.missingKeys) ? tile.missingKeys : [];
      if (missingKeys.length > 0) {
        const kBadge = document.createElement('span');
        kBadge.className = 'hd-badge-key';
        kBadge.textContent = `NEEDS ${missingKeys[0].envVar}`;
        titleLine.appendChild(kBadge);
      }
      const slugLine = document.createElement('div');
      slugLine.className = 'hd-tile-slug';
      const tagHint = Array.isArray(tile.tags) && tile.tags.length ? ` · ${tile.tags.slice(0, 4).join(', ')}` : '';
      slugLine.textContent = `${tile.slug}${tagHint}`;
      info.append(titleLine, slugLine);

      const acts = document.createElement('div');
      acts.className = 'hd-tile-acts';

      const prevBtn = document.createElement('button');
      prevBtn.type = 'button';
      prevBtn.className = 'hd-btn-sm';
      prevBtn.textContent = 'Preview';
      prevBtn.addEventListener('click', () => loadTilePreview(tile));
      acts.appendChild(prevBtn);

      if (tile.source === 'agent') {
        const delBtn = document.createElement('button');
        delBtn.type = 'button';
        delBtn.className = 'hd-btn-sm hd-btn-danger';
        delBtn.textContent = 'Delete';
        delBtn.addEventListener('click', async () => {
          const r = await fetch(`/api/artifacts/${encodeURIComponent(tile.slug)}`, {
            method: 'DELETE',
            credentials: 'same-origin',
          });
          if (r.ok) {
            cachedTiles = cachedTiles.filter((x) => x.slug !== tile.slug);
            renderTileList();
          }
        });
        acts.appendChild(delBtn);
      }

      if (missingKeys.length > 0) {
        const keyBtn = document.createElement('button');
        keyBtn.type = 'button';
        keyBtn.className = 'hd-btn-sm hd-btn-key';
        keyBtn.textContent = 'Set Key →';
        keyBtn.addEventListener('click', () => {
          switchSettingsTab('apikeys');
          setTimeout(() => {
            document.querySelector(`[data-apikey-input="${missingKeys[0].envVar}"]`)?.focus();
          }, 40);
        });
        acts.appendChild(keyBtn);
      } else {
        const toggleBtn = document.createElement('button');
        toggleBtn.type = 'button';
        toggleBtn.className = `hd-toggle ${tile.enabled ? 'is-on' : ''}`;
        toggleBtn.textContent = tile.enabled ? 'ON' : 'OFF';
        toggleBtn.setAttribute('aria-pressed', String(tile.enabled));
        toggleBtn.addEventListener('click', async () => {
          const nextVal = !tile.enabled;
          const r = await fetch(`/api/settings/tiles/${encodeURIComponent(tile.slug)}/toggle`, {
            method: 'POST',
            credentials: 'same-origin',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ enabled: nextVal }),
          });
          if (r.ok) {
            tile.enabled = nextVal;
            renderTileList();
          }
        });
        acts.appendChild(toggleBtn);
      }

      row.append(info, acts);
      listEl.appendChild(row);
    }
    if (!filtered.length) {
      const empty = document.createElement('div');
      empty.className = 'hd-muted';
      empty.style.padding = '18px';
      empty.textContent = 'No tiles match this filter.';
      listEl.appendChild(empty);
    }
  }

  function renderApiKeysList() {
    const listEl = document.getElementById('apikey-list');
    if (!listEl) return;
    listEl.innerHTML = '';
    for (const k of cachedApiKeys) {
      const row = document.createElement('div');
      row.className = `hd-apikey-row ${k.configured ? 'is-set' : 'is-missing'}`;

      const head = document.createElement('div');
      head.className = 'hd-apikey-head';
      const title = document.createElement('div');
      title.className = 'hd-tile-name';
      const lbl = document.createElement('span');
      lbl.textContent = k.label;
      const badge = document.createElement('span');
      badge.className = k.configured ? 'hd-badge-set' : 'hd-badge-key';
      badge.textContent = k.configured
        ? (k.source === 'env' ? `ENV (${k.masked})` : `SAVED (${k.masked})`)
        : 'NOT SET';
      title.append(lbl, badge);

      const meta = document.createElement('div');
      meta.className = 'hd-tile-slug';
      meta.textContent = `${k.envVar} · Unlocks: ${(k.tiles || []).join(', ')} — ${k.hint || ''}`;
      head.append(title, meta);

      const ctrl = document.createElement('div');
      ctrl.className = 'hd-apikey-ctrl';
      const inp = document.createElement('input');
      inp.type = 'password';
      inp.autocomplete = 'off';
      inp.placeholder = k.configured ? `Replace ${k.envVar}…` : `Paste ${k.envVar}…`;
      inp.dataset.apikeyInput = k.envVar;

      const saveBtn = document.createElement('button');
      saveBtn.type = 'button';
      saveBtn.className = 'hd-btn-sm hd-btn-primary';
      saveBtn.textContent = 'Save';
      saveBtn.addEventListener('click', async () => {
        const val = inp.value.trim();
        if (!val) return;
        saveBtn.disabled = true;
        try {
          const r = await fetch('/api/settings/api-keys', {
            method: 'PUT',
            credentials: 'same-origin',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ envVar: k.envVar, value: val }),
          });
          const j = await r.json();
          if (r.ok && j.ok) {
            cachedApiKeys = j.apiKeys || cachedApiKeys;
            cachedTiles = j.tiles || cachedTiles;
            renderApiKeysList();
            renderTileList();
          }
        } finally {
          saveBtn.disabled = false;
        }
      });

      ctrl.append(inp, saveBtn);
      if (k.source === 'settings') {
        const clrBtn = document.createElement('button');
        clrBtn.type = 'button';
        clrBtn.className = 'hd-btn-sm hd-btn-danger';
        clrBtn.textContent = 'Clear';
        clrBtn.addEventListener('click', async () => {
          const r = await fetch('/api/settings/api-keys', {
            method: 'PUT',
            credentials: 'same-origin',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ envVar: k.envVar, value: '' }),
          });
          const j = await r.json();
          if (r.ok && j.ok) {
            cachedApiKeys = j.apiKeys || cachedApiKeys;
            cachedTiles = j.tiles || cachedTiles;
            renderApiKeysList();
            renderTileList();
          }
        });
        ctrl.appendChild(clrBtn);
      }

      row.append(head, ctrl);
      listEl.appendChild(row);
    }
  }

  async function loadTilePreview(tile) {
    const titleEl = document.getElementById('preview-title');
    const slugEl = document.getElementById('preview-slug');
    const stageEl = document.getElementById('preview-stage');
    const descEl = document.getElementById('preview-desc');
    if (!stageEl) return;
    titleEl.textContent = tile.name;
    slugEl.textContent = tile.slug;
    descEl.textContent = tile.description || '';
    stageEl.innerHTML = '<div class="hd-muted" style="padding:20px;">Loading preview…</div>';
    try {
      const r = await fetch(`/api/artifacts/${encodeURIComponent(tile.slug)}/code`, { credentials: 'same-origin' });
      if (!r.ok) throw new Error('Failed to load');
      const { artifact } = await r.json();
      stageEl.innerHTML = '';
      const frame = document.createElement('iframe');
      frame.className = 'hd-preview-frame';
      frame.setAttribute('sandbox', 'allow-scripts');
      const st = getState();
      const merged = { ...(st?.data || {}), ...(artifact.defaultData || {}) };
      frame.srcdoc = buildPreviewDoc(artifact.code || {}, merged);
      stageEl.appendChild(frame);
    } catch {
      stageEl.innerHTML = '<div class="hd-muted" style="padding:20px;">Preview unavailable.</div>';
    }
  }

  document.getElementById('tile-search')?.addEventListener('input', () => renderTileList());
  document.querySelectorAll('.hd-filter-pills .hd-chip').forEach((btn) => {
    btn.addEventListener('click', () => {
      activeFilter = btn.dataset.filter || 'all';
      document.querySelectorAll('.hd-filter-pills .hd-chip').forEach((b) => b.classList.toggle('active', b === btn));
      renderTileList();
    });
  });

  // ---------- Local Device Settings UI ----------
  function syncLocalSettingsUi() {
    document.querySelectorAll('#local-mode-group .hd-seg').forEach((b) => {
      b.classList.toggle('active', b.dataset.localMode === localPrefs.modeOverride);
    });
    const localPalSel = document.getElementById('local-palette-select');
    if (localPalSel) localPalSel.value = localPrefs.paletteOverride || 'global';
    document.querySelectorAll('#local-filter-group .hd-seg').forEach((b) => {
      b.classList.toggle('active', b.dataset.localFilter === localPrefs.colorFilter);
    });
    const dimRange = document.getElementById('local-dim-range');
    const dimVal = document.getElementById('local-dim-val');
    if (dimRange) dimRange.value = String(localPrefs.dim);
    if (dimVal) dimVal.textContent = `${localPrefs.dim}%`;
    const localCssInp = document.getElementById('local-custom-css-input');
    if (localCssInp && document.activeElement !== localCssInp) {
      localCssInp.value = localPrefs.customCss || '';
    }
  }

  function updateLocalPrefs(patch) {
    localPrefs = { ...localPrefs, ...patch };
    saveLocalPrefs(localPrefs);
    applyLocalVisualFilters(localPrefs, getState()?.theme);
    syncLocalSettingsUi();
    onLocalPrefsChanged?.(localPrefs);
  }

  document.querySelectorAll('#local-mode-group .hd-seg').forEach((b) => {
    b.addEventListener('click', () => updateLocalPrefs({ modeOverride: b.dataset.localMode }));
  });
  document.getElementById('local-palette-select')?.addEventListener('change', (e) => {
    updateLocalPrefs({ paletteOverride: e.target.value || 'global' });
  });
  document.querySelectorAll('#local-filter-group .hd-seg').forEach((b) => {
    b.addEventListener('click', () => updateLocalPrefs({ colorFilter: b.dataset.localFilter }));
  });
  document.getElementById('local-dim-range')?.addEventListener('input', (e) => {
    updateLocalPrefs({ dim: Number(e.target.value) || 0 });
  });
  document.getElementById('apply-local-css')?.addEventListener('click', () => {
    const val = document.getElementById('local-custom-css-input')?.value || '';
    updateLocalPrefs({ customCss: val.slice(0, 16384) });
  });
  document.getElementById('reset-local-settings')?.addEventListener('click', () => {
    updateLocalPrefs({ modeOverride: 'global', paletteOverride: 'global', dim: 0, colorFilter: 'global', customCss: '' });
  });

  // ---------- Global Keyboard & TV Remote D-Pad Controls ----------
  document.addEventListener('keydown', (e) => {
    const tag = (document.activeElement?.tagName || '').toLowerCase();
    const typing = tag === 'input' || tag === 'textarea' || tag === 'select';

    if (e.key === 'Escape' || e.key === 'GoBack' || e.key === 'BrowserBack') {
      if (!askModal.classList.contains('hidden')) {
        e.preventDefault();
        closeAskModal();
        return;
      }
      if (!settingsModal.classList.contains('hidden')) {
        e.preventDefault();
        closeSettingsModal();
        return;
      }
      if (expandedElId) {
        e.preventDefault();
        collapseExpandedTile();
        return;
      }
    }

    if (typing) return;

    if (e.key === 'ContextMenu' || e.key === 'Menu' || (e.key.toLowerCase() === 's' && !isAnyModalOpen())) {
      e.preventDefault();
      if (settingsModal.classList.contains('hidden')) openSettingsModal('tiles');
      else closeSettingsModal();
      return;
    }

    if (e.key === '/' && !isAnyModalOpen()) {
      e.preventDefault();
      openAskModal();
      return;
    }

    if (isAnyModalOpen()) {
      // Full TV Remote D-Pad spatial navigation inside open Settings modal!
      if (!settingsModal.classList.contains('hidden') && ['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.key)) {
        const focusables = Array.from(
          settingsModal.querySelectorAll('button:not(:disabled), input:not(:disabled), select:not(:disabled), textarea:not(:disabled)')
        ).filter((el) => el.offsetParent !== null && el.getBoundingClientRect().width > 0);
        if (!focusables.length) return;
        const active = document.activeElement;
        const curIdx = focusables.indexOf(active);
        if (curIdx < 0) {
          e.preventDefault();
          focusables[0].focus();
          return;
        }
        const cur = active.getBoundingClientRect();
        const cx = cur.left + cur.width / 2;
        const cy = cur.top + cur.height / 2;
        const dir = e.key.replace('Arrow', '').toLowerCase();
        let best = null;
        let bestScore = Infinity;
        for (const cand of focusables) {
          if (cand === active) continue;
          const r = cand.getBoundingClientRect();
          const tx = r.left + r.width / 2;
          const ty = r.top + r.height / 2;
          const dx = tx - cx;
          const dy = ty - cy;
          if (dir === 'right' && dx <= 6) continue;
          if (dir === 'left' && dx >= -6) continue;
          if (dir === 'down' && dy <= 6) continue;
          if (dir === 'up' && dy >= -6) continue;
          const primary = dir === 'left' || dir === 'right' ? Math.abs(dx) : Math.abs(dy);
          const secondary = dir === 'left' || dir === 'right' ? Math.abs(dy) : Math.abs(dx);
          const score = primary + secondary * 2.2;
          if (score < bestScore) {
            bestScore = score;
            best = cand;
          }
        }
        if (best) {
          e.preventDefault();
          best.focus();
          best.scrollIntoView?.({ block: 'nearest', inline: 'nearest' });
        }
      }
      return;
    }

    if (expandedElId) {
      if (e.key === 'ArrowRight') {
        e.preventDefault();
        stepExpandedTile(1);
      } else if (e.key === 'ArrowLeft') {
        e.preventDefault();
        stepExpandedTile(-1);
      } else if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        collapseExpandedTile();
      }
      return;
    }

    // TV Remote D-Pad navigation on bottom-right action pill (Live / Ask / Settings / Fullscreen / Sign out)
    if (pillFocusedIndex >= 0) {
      const btns = getPillButtons();
      if (e.key === 'ArrowRight') {
        e.preventDefault();
        focusPillButton(pillFocusedIndex + 1);
      } else if (e.key === 'ArrowLeft') {
        e.preventDefault();
        focusPillButton(pillFocusedIndex - 1);
      } else if (e.key === 'ArrowUp' || e.key === 'Escape') {
        e.preventDefault();
        focusBottomRowTile();
      } else if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        const target = btns[pillFocusedIndex];
        clearPillFocus();
        target?.click();
      }
      return;
    }

    if (e.key === 'ArrowRight') { e.preventDefault(); moveFocusDirection('right'); }
    else if (e.key === 'ArrowLeft') { e.preventDefault(); moveFocusDirection('left'); }
    else if (e.key === 'ArrowDown') {
      e.preventDefault();
      const moved = moveFocusDirection('down');
      if (!moved) {
        // Pressed Down on the bottom row (or empty stage) -> jump cleanly onto the bottom control pill!
        focusPillButton(1); // default to Settings button; Left goes to Ask, Right to Fullscreen/Logout
      }
    }
    else if (e.key === 'ArrowUp') { e.preventDefault(); moveFocusDirection('up'); }
    else if (e.key === 'Enter' || e.key === ' ') {
      const shells = getTileShells();
      if (focusedIndex >= 0 && shells[focusedIndex]) {
        e.preventDefault();
        expandTile(shells[focusedIndex]);
      }
    }
  });

  return {
    getLocalPrefs: () => localPrefs,
    decorateTileShell,
    onSceneReset: () => {
      expandedElId = null;
      focusedIndex = -1;
      sceneStage.classList.remove('has-expanded-tile');
      expandBar.classList.add('hidden');
    },
    onSettingsBroadcast: (settings) => {
      cachedSettings = settings || cachedSettings;
      if (!settingsModal.classList.contains('hidden')) {
        refreshGlobalSettings();
      }
    },
  };
}
