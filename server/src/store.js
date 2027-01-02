import { cleanOptions, options } from '../public/app/thinking.js';
import { isDeepStrictEqual } from 'node:util';
import crypto from 'node:crypto';
import EventEmitter from 'node:events';
import fs from 'node:fs';
import path from 'node:path';
import { config } from './config.js';
import { getMissingKeysForTile, getRequiredKeysForTile } from './api-keys.js';
import { signAssetId } from './auth.js';
import { sanitizeFilename } from './security.js';

const MAX_HISTORY = 20;

function nowIso() {
  return new Date().toISOString();
}

function makeId(prefix = 'el') {
  return `${prefix}_${crypto.randomBytes(6).toString('hex')}`;
}

function defaultAmbient() {
  return {
    mode: 'aurora',
    showClock: true,
    showTitle: true,
    title: 'HERMES',
    subtitle: 'Visual Display Ready',
    accentColor: '#7c5cff',
    secondaryColor: '#22d3ee',
    backgroundColor: '#070913',
    timezone: config.defaultTimezone,
  };
}

function defaultTheme() {
  return {
    palette: 'metro', // metro | obsidian | nordic | sunset | forest | cyber | pastel | monochrome | ocean | amber | rose
    mode: 'dark',     // dark | light | auto
    colorFilter: 'none', // none | grayscale | invert | grayscale-invert | sepia | warm-amber | night-red | nordic-cool | cyber-vivid | muted-matte | high-contrast | phosphor-green
    customCss: '',    // Optional global CSS override applied to shell and sandboxed Live Tiles
    tileRadius: 0,    // Authentic razor-sharp Windows Live Tiles (0px!)
    tileGap: 8,       // Tight crisp Metro gutters
    accentColor: null,
    liveFlip: true,
  };
}

function defaultExpression() {
  return {
    visible: false,
    mood: 'neutral',
    gesture: 'none',
    caption: '',
    speechBubble: '',
    position: 'corner',
    scale: 1,
    color: '#7c5cff',
    audioReactive: false,
    updatedAt: nowIso(),
  };
}

function createAmbientScene(ambient = defaultAmbient()) {
  return {
    id: makeId('scene'),
    mode: 'ambient',
    title: ambient.title || 'HERMES',
    layout: 'fullscreen',
    columns: 2,
    rows: 2,
    gap: 20,
    padding: 28,
    theme: 'dark',
    transition: 'fade',
    background: {
      type: ambient.mode || 'aurora',
      color: ambient.backgroundColor || '#070913',
      accentColor: ambient.accentColor || '#7c5cff',
      secondaryColor: ambient.secondaryColor || '#22d3ee',
    },
    elements: [],
    createdAt: nowIso(),
    updatedAt: nowIso(),
    expiresAt: null,
  };
}

const MAX_TILE_COUNT = 24;

function clampTileCount(v, fallback) {
  const n = Math.round(Number(v));
  if (!Number.isFinite(n)) return fallback;
  return Math.max(1, Math.min(MAX_TILE_COUNT, n));
}

function normalizeTileRange(minVal, maxVal, curMin = 6, curMax = 10) {
  let lo = minVal !== undefined ? clampTileCount(minVal, curMin) : clampTileCount(curMin, 6);
  let hi = maxVal !== undefined ? clampTileCount(maxVal, curMax) : clampTileCount(curMax, 10);
  if (lo > hi) {
    if (minVal !== undefined && maxVal === undefined) hi = lo;
    else if (maxVal !== undefined && minVal === undefined) lo = hi;
    else [lo, hi] = [hi, lo];
  }
  return { tileCountMin: lo, tileCountMax: hi };
}

function defaultSettings() {
  return {
    disabledArtifacts: [],
    directorPrompt: '',
    voiceProfile: 'default',
    thinkingTile: 'live-cellular-automata',
    thinkingOptions: {},
    tileCountMin: 6,
    tileCountMax: 10,
  };
}

function clone(obj) {
  return JSON.parse(JSON.stringify(obj));
}

export class DisplayStore extends EventEmitter {
  constructor() {
    super();
    this.timers = new Map();
    this.connectedClients = 0;
    this.assets = new Map();
    this.artifacts = new Map();
    this.state = {
      revision: 1,
      theme: defaultTheme(),
      settings: defaultSettings(),
      ambient: defaultAmbient(),
      scene: createAmbientScene(),
      history: [],
      notifications: [],
      expression: defaultExpression(),
      data: {},
      feeds: [],
    };
    this._saveTimeout = null;
    this._load();
  }

  _load() {
    try {
      if (fs.existsSync(config.stateFile)) {
        const raw = JSON.parse(fs.readFileSync(config.stateFile, 'utf8'));
        if (raw && typeof raw === 'object') {
          this.state = {
            revision: Number(raw.revision) || 1,
            theme: { ...defaultTheme(), ...(raw.theme || {}) },
            settings: {
              ...defaultSettings(),
              ...(raw.settings || {}),
              ...normalizeTileRange(raw.settings?.tileCountMin, raw.settings?.tileCountMax),
              disabledArtifacts: Array.isArray(raw.settings?.disabledArtifacts)
                ? Array.from(new Set(raw.settings.disabledArtifacts.map(String)))
                : [],
            },
            ambient: { ...defaultAmbient(), ...(raw.ambient || {}) },
            scene: raw.scene || createAmbientScene(raw.ambient),
            history: Array.isArray(raw.history) ? raw.history.slice(-MAX_HISTORY) : [],
            notifications: Array.isArray(raw.notifications) ? raw.notifications : [],
            expression: { ...defaultExpression(), ...(raw.expression || {}) },
            data: raw.data && typeof raw.data === 'object' ? raw.data : {},
            feeds: Array.isArray(raw.feeds) ? raw.feeds : [],
          };
        }
      }
    } catch (err) {
      console.error('[store] Failed to load state.json, starting fresh:', err.message);
    }

    try {
      if (fs.existsSync(config.assetsIndexFile)) {
        const list = JSON.parse(fs.readFileSync(config.assetsIndexFile, 'utf8'));
        if (Array.isArray(list)) {
          for (const item of list) {
            if (item && item.id) this.assets.set(item.id, item);
          }
        }
      }
    } catch (err) {
      console.error('[store] Failed to load assets-index.json:', err.message);
    }

    try {
      if (fs.existsSync(config.artifactsIndexFile)) {
        const list = JSON.parse(fs.readFileSync(config.artifactsIndexFile, 'utf8'));
        if (Array.isArray(list)) {
          for (const item of list) {
            if (item && item.slug) this.artifacts.set(item.slug, item);
          }
        }
      }
    } catch (err) {
      console.error('[store] Failed to load artifacts-index.json:', err.message);
    }

    this._loadSeedArtifacts();
    this._scrubLegacyAmbientKeys();
    this._rehydrateTimers();
  }

  _scrubLegacyAmbientKeys() {
    const d = this.state?.data;
    if (!d || typeof d !== 'object') return;
    let changed = false;
    if (String(d.title || '').toUpperCase().includes('MIDNIGHT DRIVE')) {
      delete d.title;
      changed = true;
    }
    if (String(d.caption || '').toLowerCase().includes('neon horizons')) {
      delete d.caption;
      changed = true;
    }
    for (const k of ['label', 'subtitle', 'headline', 'eyebrow', 'quote', 'attribution', 'badges', 'flashcardDeck', 'quizShow', 'wordSpotlight', 'livePoll', 'jeopardyBoard']) {
      if (d[k] !== undefined) {
        delete d[k];
        changed = true;
      }
    }
    if (changed) this._scheduleSave();
  }

  _loadSeedArtifacts() {
    try {
      if (!fs.existsSync(config.seedArtifactsDir)) return;
      const files = fs
        .readdirSync(config.seedArtifactsDir)
        .filter((f) => f.endsWith('.json'))
        .sort();
      let seeded = 0;
      const seenSeedSlugs = new Set();
      for (const file of files) {
        try {
          const raw = JSON.parse(
            fs.readFileSync(path.join(config.seedArtifactsDir, file), 'utf8')
          );
          const entries = Array.isArray(raw) ? raw : [raw];
          for (const item of entries) {
            if (!item || !item.slug || !item.name) continue;
            const slug = this._normalizeSlug(item.slug, item.name);
            seenSeedSlugs.add(slug);
            const seedHash = crypto
              .createHash('sha256')
              .update(JSON.stringify(item))
              .digest('hex')
              .slice(0, 12);
            const existing = this.artifacts.get(slug);
            if (existing && existing.seedHash === seedHash) {
              existing.source = 'builtin';
              continue;
            }
            // Only overwrite if not present or previously seeded (never clobber agent-authored slugs)
            if (existing && !existing.seedHash && !existing.isSeeded) continue;
            const prior = existing && this.getArtifact(slug);
            const saved = this.saveArtifact({
              slug,
              name: item.name,
              description: item.description || '',
              kind: item.kind || 'html',
              tags: item.tags || [],
              html: item.html ?? item.code?.html ?? '',
              css: item.css ?? item.code?.css ?? '',
              js: item.js ?? item.code?.js ?? '',
              svg: item.svg ?? item.code?.svg ?? '',
              scene: item.scene ?? item.code?.scene ?? null,
              element: item.element ?? item.code?.element ?? null,
              dataKeys: item.dataKeys || [],
              defaultData: item.defaultData || null,
              source: 'builtin',
            });
            const meta = this.artifacts.get(saved.slug);
            if (meta) {
              meta.isSeeded = true;
              meta.source = 'builtin';
              meta.seedHash = seedHash;
            }
            // Saved scenes embed code. Update only exact copies of the old
            // built-in, preserving each slot's input data and any custom edits.
            if (prior?.kind === 'html' && saved.kind === 'html') {
              for (const scene of [this.state.scene, ...this.state.history]) {
                for (const el of scene.elements || []) {
                  if (el.props?.artifactSlug !== slug || el.type !== 'html') continue;
                  if (['html', 'css', 'js'].every(k => el.content?.[k] === prior.code[k])) {
                    el.content = { html: item.html, css: item.css, js: item.js };
                    el.props.dataKeys = item.dataKeys || [];
                  }
                }
              }
            }
            seeded += 1;
          }
        } catch (err) {
          console.error(`[store] Failed to load seed artifact ${file}:`, err.message);
        }
      }
      // Retire built-in seeded tiles that were intentionally removed from seed-artifacts/
      let retired = 0;
      for (const [slug, meta] of Array.from(this.artifacts.entries())) {
        if ((meta.isSeeded || meta.seedHash) && !seenSeedSlugs.has(slug)) {
          this.deleteArtifact(slug);
          retired += 1;
        } else if (!meta.source) {
          meta.source = meta.isSeeded || meta.seedHash ? 'builtin' : 'agent';
        }
      }
      if (seeded > 0 || retired > 0) {
        this._writeArtifactsIndexSync();
        console.log(`[store] Seeded/updated ${seeded} built-in artifacts, retired ${retired}.`);
      }
    } catch (err) {
      console.error('[store] Seed artifact scan failed:', err.message);
    }
  }

  _scheduleSave() {
    if (this._saveTimeout) clearTimeout(this._saveTimeout);
    this._saveTimeout = setTimeout(() => {
      this._saveTimeout = null;
      this._writeStateSync();
    }, 80);
  }

  _writeStateSync() {
    try {
      const tmp = `${config.stateFile}.tmp`;
      fs.writeFileSync(tmp, JSON.stringify(this.state, null, 2), 'utf8');
      fs.renameSync(tmp, config.stateFile);
    } catch (err) {
      console.error('[store] Failed to persist state:', err.message);
    }
  }

  _writeAssetsIndexSync() {
    try {
      const tmp = `${config.assetsIndexFile}.tmp`;
      fs.writeFileSync(tmp, JSON.stringify(Array.from(this.assets.values()), null, 2), 'utf8');
      fs.renameSync(tmp, config.assetsIndexFile);
    } catch (err) {
      console.error('[store] Failed to persist assets index:', err.message);
    }
  }

  _writeArtifactsIndexSync() {
    try {
      const tmp = `${config.artifactsIndexFile}.tmp`;
      fs.writeFileSync(tmp, JSON.stringify(Array.from(this.artifacts.values()), null, 2), 'utf8');
      fs.renameSync(tmp, config.artifactsIndexFile);
    } catch (err) {
      console.error('[store] Failed to persist artifacts index:', err.message);
    }
  }

  _clearTimer(key) {
    const existing = this.timers.get(key);
    if (existing) {
      clearTimeout(existing);
      this.timers.delete(key);
    }
  }

  _setTimer(key, expiresAtMs, fn) {
    this._clearTimer(key);
    const delay = expiresAtMs - Date.now();
    if (delay <= 0) {
      setImmediate(fn);
      return;
    }
    // Cap individual setTimeout to 24 days (32-bit int limit)
    const bounded = Math.min(delay, 2147483000);
    const handle = setTimeout(() => {
      this.timers.delete(key);
      if (Date.now() < expiresAtMs - 100) {
        this._setTimer(key, expiresAtMs, fn);
      } else {
        fn();
      }
    }, bounded);
    handle.unref?.();
    this.timers.set(key, handle);
  }

  _rehydrateTimers() {
    const now = Date.now();
    // Prune expired notifications and schedule remaining
    this.state.notifications = this.state.notifications.filter((n) => {
      if (!n.expiresAt) return true;
      const exp = Date.parse(n.expiresAt);
      if (!Number.isFinite(exp) || exp <= now) return false;
      this._setTimer(`notif:${n.id}`, exp, () => this.dismissNotification(n.id));
      return true;
    });

    // Scene expiration
    if (this.state.scene?.expiresAt) {
      const exp = Date.parse(this.state.scene.expiresAt);
      if (Number.isFinite(exp)) {
        if (exp <= now) {
          this.restoreScene();
        } else {
          const targetId = this.state.scene.id;
          this._setTimer('scene', exp, () => {
            if (this.state.scene?.id === targetId) this.restoreScene();
          });
        }
      }
    }

    // Element expirations
    for (const el of this.state.scene?.elements || []) {
      if (el.expiresAt) {
        const exp = Date.parse(el.expiresAt);
        if (Number.isFinite(exp)) {
          if (exp <= now) {
            this.removeElement(el.id);
          } else {
            this._setTimer(`el:${el.id}`, exp, () => this.removeElement(el.id));
          }
        }
      }
    }
  }

  _bump() {
    this.state.revision += 1;
    this._scheduleSave();
    return this.state.revision;
  }

  getThinkingTilePayload() {
    const slug = String(this.state.settings?.thinkingTile || 'live-cellular-automata').trim() || 'live-cellular-automata';
    const art = this.getArtifact(slug) || this.getArtifact('live-cellular-automata');
    if (!art) return null;
    const resolvedSlug = art.slug;
    const presetData =
      resolvedSlug === 'live-cellular-automata'
        ? { rule: 'life', palette: 'cyan' }
        : resolvedSlug === 'live-psychedelic-pixel'
          ? { mode: 'plasma' }
          : clone(art.defaultData || {});
    let code = clone(art.code || {});
    if (resolvedSlug === 'live-cellular-automata' && typeof code.html === 'string') {
      code.html = '<div class="tile"><canvas class="ca-cv" id="cv"></canvas></div>';
    }
    return {
      slug: resolvedSlug,
      name: art.name || resolvedSlug,
      code,
      data: { ...presetData, tuning: cleanOptions(resolvedSlug, this.state.settings?.thinkingOptions?.[resolvedSlug]) },
      version: art.version || 1,
    };
  }

  showThinkingScene(expectedSceneId) {
    if (expectedSceneId && this.state.scene.id !== expectedSceneId) throw new Error('Board replaced during planning');
    const thinking = this.getThinkingTilePayload();
    if (!thinking?.code) return null;
    return this.setScene({
      layout: 'dashboard', columns: 1, rows: 1, gap: 0, padding: 0,
      transient: true, durationSeconds: 100,
      elements: [{
        id: 'slot_thinking_boot', type: 'html', animation: 'none',
        content: thinking.code, layout: { colSpan: 1, rowSpan: 1 },
        props: { slot: 'thinking_boot', artifactSlug: thinking.slug,
          artifactVersion: thinking.version, instanceData: thinking.data, dataKeys: [] },
      }],
    });
  }

  getPublicState() {
    return {
      revision: this.state.revision,
      serverTime: nowIso(),
      connectedClients: this.connectedClients,
      theme: clone(this.state.theme),
      settings: clone(this.state.settings || defaultSettings()),
      thinkingTile: this.getThinkingTilePayload(),
      ambient: clone(this.state.ambient),
      scene: clone(this.state.scene),
      notifications: clone(this.state.notifications),
      expression: clone(this.state.expression),
      data: clone(this.state.data),
      historyDepth: this.state.history.length,
    };
  }

  getSettings() {
    return clone(this.state.settings || defaultSettings());
  }

  updateSettings(patch = {}) {
    const cur = this.state.settings || defaultSettings();
    const range = (patch.tileCountMin !== undefined || patch.tileCountMax !== undefined)
      ? normalizeTileRange(patch.tileCountMin, patch.tileCountMax, cur.tileCountMin ?? 6, cur.tileCountMax ?? 10)
      : normalizeTileRange(undefined, undefined, cur.tileCountMin ?? 6, cur.tileCountMax ?? 10);
    const next = {
      ...cur,
      ...range,
      ...(Array.isArray(patch.disabledArtifacts)
        ? { disabledArtifacts: Array.from(new Set(patch.disabledArtifacts.map((s) => String(s).trim()).filter(Boolean))) }
        : {}),
      ...(patch.directorPrompt !== undefined ? { directorPrompt: String(patch.directorPrompt || '').slice(0, 4000) } : {}),
      ...(patch.voiceProfile !== undefined ? { voiceProfile: String(patch.voiceProfile || 'default').trim().slice(0, 120) || 'default' } : {}),
      ...(patch.thinkingTile !== undefined
        ? { thinkingTile: String(patch.thinkingTile || 'live-cellular-automata').trim().slice(0, 120) || 'live-cellular-automata' }
        : {}),
    };
    if (patch.thinkingOptions && typeof patch.thinkingOptions === 'object') {
      next.thinkingOptions = { ...cur.thinkingOptions };
      for (const [slug, value] of Object.entries(patch.thinkingOptions)) {
        if (!Object.hasOwn(options, slug)) continue;
        if (value === null) delete next.thinkingOptions[slug];
        else next.thinkingOptions[slug] = cleanOptions(slug, value);
      }
    }
    this.state.settings = next;
    this._bump();
    this.emit('broadcast', {
      type: 'settings:update',
      revision: this.state.revision,
      settings: clone(next),
      thinkingTile: this.getThinkingTilePayload(),
    });
    return clone(next);
  }

  isArtifactEnabled(slug) {
    const key = String(slug || '');
    const disabled = this.state.settings?.disabledArtifacts || [];
    if (disabled.includes(key)) return false;
    if (getMissingKeysForTile(key).length > 0) return false;
    return true;
  }

  toggleArtifactEnabled(slug, enabled) {
    const cur = new Set(this.state.settings?.disabledArtifacts || []);
    const key = String(slug || '').trim();
    const shouldEnable = enabled !== undefined ? Boolean(enabled) : cur.has(key);
    if (shouldEnable) cur.delete(key);
    else cur.add(key);
    return this.updateSettings({ disabledArtifacts: Array.from(cur) });
  }

  getDashboardBriefing() {
    const settings = this.getSettings();
    const all = this.searchArtifacts({ limit: 300, includeDisabled: true });
    const enabled = all.filter((a) => a.enabled);

    const CATEGORY_META = {
      'visual-media': {
        label: 'Visual Media, Space & Subreddits',
        bestFor: 'Illustrating any subject visually with photos, animated GIFs, looping HD videos, AI art, NASA space imagery/asteroids, or live Reddit feeds from any subreddit.',
        suggestedKeywords: ['photos', 'images', 'gifs', 'reactions', 'video', 'nasa', 'space', 'astronomy', 'reddit', 'art', 'animals', 'travel', 'nature'],
      },
      'web-reading': {
        label: 'Websites, Summaries, News & Reference',
        bestFor: 'Capturing live website screenshots (Playwright), scraping & summarizing web pages (Firecrawl), Wikipedia summaries, dictionary definitions, book covers, and live RSS topic news.',
        suggestedKeywords: ['website', 'url', 'article', 'summary', 'firecrawl', 'screenshot', 'wikipedia', 'news', 'rss', 'book', 'dictionary', 'definition', 'history'],
      },
      'ai-trivia-games': {
        label: 'AI Text Queries, Jeopardy! & Interactive Games',
        bestFor: 'Answering arbitrary short creative/funny/factual text prompts via DeepSeek Flash, pulling real 69k-clue Jeopardy! questions by topic from the vector store, quizzes, flashcards, polls, and trivia boards.',
        suggestedKeywords: ['prompt', 'ai text', 'haiku', 'joke', 'roast', 'jeopardy', 'trivia', 'quiz', 'flashcards', 'poll', 'game', 'study'],
      },
      'world-utility': {
        label: 'Live Weather, Maps, Sports, Crypto & Telemetry',
        bestFor: 'Real-world live feeds: local/travel weather, rain forecast, OpenStreetMap pins, drive times, ESPN sports scores, crypto prices, ISS/rocket launches, sunrise/sunset/moon, NOAA aurora, and USGS earthquakes.',
        suggestedKeywords: ['weather', 'forecast', 'rain', 'map', 'address', 'traffic', 'drive time', 'sports', 'scores', 'crypto', 'bitcoin', 'iss', 'aurora', 'earthquakes'],
      },
      'food-entertainment': {
        label: 'Movies, YouTube, Pokémon, Meals & Cocktails',
        bestFor: 'Movie night walls (TMDB), YouTube video picks, Pokémon Pokédex cards, dinner recipes, and cocktail cards with flipping ingredients.',
        suggestedKeywords: ['movies', 'films', 'actors', 'youtube', 'pokemon', 'pokedex', 'dinner', 'recipes', 'food', 'cocktails', 'drinks'],
      },
      'homelab-mcp-live': {
        label: 'Real-Time Oliver Homelab, Beszel & Smart Home Monitors',
        bestFor: 'Live auto-polling dashboards for Beszel machine CPU/RAM/Disk/Temp, Home Assistant smart plugs & lights, Music Assistant speakers, qBittorrent downloads, Jellyfin, Audiobookshelf, Navidrome, Docker logs, ASUS router, Media Mover, and Vector Store.',
        suggestedKeywords: ['beszel', 'servers', 'cpu', 'ram', 'docker', 'torrents', 'qbittorrent', 'jellyfin', 'audiobooks', 'navidrome', 'smart plugs', 'lights', 'home assistant', 'router', 'speakers'],
      },
      'vector-drawing': {
        label: 'On-the-Fly SVG & Pixel Art Drawing',
        bestFor: 'Drawing custom inline vector diagrams/charts (`live-svg-canvas`) or custom retro pixel art & multi-frame pixel animations (`live-pixel-canvas`) immediately without saving a new artifact.',
        suggestedKeywords: ['svg', 'pixel', 'pixel-art', 'sprite', 'diagram', 'draw', 'vector', 'chart', 'icon', 'schematic', 'illustration'],
      },
      'productivity-voice': {
        label: 'Timers, Clocks, Schedules & Voice Workflows',
        bestFor: 'Kitchen timers, Pomodoro focus sessions, step-by-step recipes, world clocks, scheduled alarms, voice choice disambiguation, and memory receipts.',
        suggestedKeywords: ['timer', 'pomodoro', 'clock', 'calendar', 'alarm', 'recipe', 'choices', 'memory', 'tasks', 'ambient'],
      },
      'bot-made-custom': {
        label: 'Custom Reusable Tiles Created by Hermes',
        bestFor: 'Parameterized custom Live Tiles authored and saved by the bot for reuse across sessions (reuse these before coding new ones!).',
        suggestedKeywords: ['custom', 'bot-made', 'chords', 'scoreboard', 'converter', 'habits', 'moon', 'coffee', 'playlist'],
      },
    };

    const classify = (a) => {
      if (a.source === 'agent') return 'bot-made-custom';
      const s = a.slug;
      if (s === 'live-svg-canvas' || s === 'live-pixel-canvas') return 'vector-drawing';
      if (s.startsWith('mcp-') || /^(ha-|homelab-|docker-|asus-|blender-|vector-|system-architecture|music-|jellyfin-|audiobookshelf-|media-downloads|download-filing|library-bridge|speaker-health|automation-repairs|entry-lock)/.test(s)) {
        return 'homelab-mcp-live';
      }
      if (/^(auto-photo|auto-ascii-photo|auto-gif|auto-video|auto-imagine|auto-nasa|auto-reddit|live-photo|live-gif)/.test(s)) return 'visual-media';
      if (/^(auto-webshot|auto-firecrawl|auto-wiki|auto-news|auto-book|auto-word|auto-history|auto-quote|news-ticker|morning-daily|live-quote|live-fact)/.test(s)) return 'web-reading';
      if (/^(auto-llm|auto-jeopardy|auto-trivia|quiz-|flashcard-|word-of-the-day|live-poll|jeopardy-)/.test(s)) return 'ai-trivia-games';
      if (/^(auto-movie|auto-youtube|auto-pokemon|auto-meal|auto-cocktail)/.test(s)) return 'food-entertainment';
      if (/^(auto-weather|auto-map|auto-transit|auto-sports|auto-stock|chart-|auto-crypto|auto-space|auto-sun-moon|auto-aurora|auto-earthquake|weather-|rain-next|sports-live|market-crypto)/.test(s)) return 'world-utility';
      return 'productivity-voice';
    };

    const categories = {};
    const enabledTiles = enabled.map((a) => {
      const cat = classify(a);
      if (!categories[cat]) {
        categories[cat] = {
          id: cat,
          ...(CATEGORY_META[cat] || { label: cat, bestFor: '', suggestedKeywords: [] }),
          tiles: [],
        };
      }
      const entry = {
        slug: a.slug,
        name: a.name,
        category: cat,
        source: a.source,
        autoServerResolved: a.slug.startsWith('auto-'),
        autoServerPolled: a.slug.startsWith('mcp-'),
        keywords: (a.tags || []).slice(0, 8),
        dataKeys: a.dataKeys,
        summary: (a.description || '').slice(0, 240),
      };
      categories[cat].tiles.push(a.slug);
      return entry;
    });

    return {
      voiceProfile: settings.voiceProfile,
      directorPrompt: settings.directorPrompt,
      tileCountMin: settings.tileCountMin ?? 6,
      tileCountMax: settings.tileCountMax ?? 10,
      enabledCount: enabledTiles.length,
      disabledCount: all.length - enabledTiles.length,
      categoryNotes: Object.values(categories),
      enabledTiles,
    };
  }

  setTheme(patch = {}) {
    const next = {
      ...this.state.theme,
      ...(patch.palette !== undefined ? { palette: patch.palette } : {}),
      ...(patch.mode !== undefined ? { mode: patch.mode } : {}),
      ...(patch.colorFilter !== undefined ? { colorFilter: patch.colorFilter } : {}),
      ...(patch.customCss !== undefined ? { customCss: String(patch.customCss || '').slice(0, 16384) } : {}),
      ...(patch.tileRadius !== undefined ? { tileRadius: Math.max(0, Math.min(32, Number(patch.tileRadius))) } : {}),
      ...(patch.tileGap !== undefined ? { tileGap: Math.max(4, Math.min(40, Number(patch.tileGap))) } : {}),
      ...(patch.accentColor !== undefined ? { accentColor: patch.accentColor } : {}),
      ...(patch.liveFlip !== undefined ? { liveFlip: Boolean(patch.liveFlip) } : {}),
    };
    this.state.theme = next;
    if (this.state.scene) {
      this.state.scene.theme = next.mode === 'light' ? 'light' : next.palette;
    }
    this._bump();
    this.emit('broadcast', {
      type: 'theme:update',
      revision: this.state.revision,
      theme: clone(next),
    });
    return clone(next);
  }

  getSummaryState() {
    const pub = this.getPublicState();
    return {
      ...pub,
      assetsCount: this.assets.size,
      artifactsCount: this.artifacts.size,
      activeFeeds: (this.state.feeds || []).map((f) => ({
        id: f.id,
        provider: f.provider,
        params: f.params,
        targetDataKey: f.targetDataKey,
        intervalSeconds: f.intervalSeconds,
        enabled: f.enabled,
        lastUpdatedAt: f.lastUpdatedAt,
        lastError: f.lastError,
      })),
      dataKeys: Object.keys(this.state.data),
    };
  }

  normalizeElement(raw) {
    const id = raw.id ? String(raw.id) : makeId('el');
    const durationSeconds =
      typeof raw.durationSeconds === 'number' && raw.durationSeconds > 0
        ? raw.durationSeconds
        : null;
    const expiresAt = durationSeconds
      ? new Date(Date.now() + durationSeconds * 1000).toISOString()
      : raw.expiresAt || null;

    return {
      id,
      type: raw.type || 'card',
      title: raw.title ?? null,
      subtitle: raw.subtitle ?? null,
      content: raw.content ?? null,
      dataKey: raw.dataKey ?? null,
      url: raw.url ?? null,
      props: raw.props && typeof raw.props === 'object' ? clone(raw.props) : {},
      layout: raw.layout && typeof raw.layout === 'object' ? clone(raw.layout) : {},
      style: raw.style && typeof raw.style === 'object' ? clone(raw.style) : {},
      animation: raw.animation ?? 'fade-in',
      zIndex: Number.isFinite(raw.zIndex) ? raw.zIndex : 1,
      overlay: Boolean(raw.overlay),
      createdAt: raw.createdAt || nowIso(),
      updatedAt: nowIso(),
      expiresAt,
    };
  }

  _pushHistory(scene) {
    if (!scene) return;
    const copy = clone(scene);
    copy.expiresAt = null;
    this.state.history.push(copy);
    if (this.state.history.length > MAX_HISTORY) {
      this.state.history = this.state.history.slice(-MAX_HISTORY);
    }
  }

  setScene(input, { pushHistory = true } = {}) {
    if (pushHistory && this.state.scene && !this.state.scene.transient) {
      this._pushHistory(this.state.scene);
    }

    // Clear old element/scene timers
    this._clearTimer('scene');
    for (const key of Array.from(this.timers.keys())) {
      if (key.startsWith('el:')) this._clearTimer(key);
    }

    const durationSeconds =
      typeof input.durationSeconds === 'number' && input.durationSeconds > 0
        ? input.durationSeconds
        : null;
    const expiresAt = durationSeconds
      ? new Date(Date.now() + durationSeconds * 1000).toISOString()
      : null;

    const elements = Array.isArray(input.elements)
      ? input.elements.map((e) => this.normalizeElement(e))
      : [];

    const scene = {
      id: input.id || makeId('scene'),
      mode: input.mode || (elements.length > 0 ? 'scene' : 'ambient'),
      title: input.title ?? null,
      layout: input.layout || 'fullscreen',
      columns: Number.isFinite(input.columns) ? input.columns : 2,
      rows: Number.isFinite(input.rows) ? input.rows : 2,
      gap: Number.isFinite(input.gap) ? input.gap : 20,
      padding: Number.isFinite(input.padding) ? input.padding : 28,
      theme: input.theme || 'dark',
      transition: input.transition || 'fade',
      background:
        input.background && typeof input.background === 'object'
          ? clone(input.background)
          : typeof input.background === 'string'
            ? { type: 'solid', color: input.background }
            : {
                type: this.state.ambient.mode || 'aurora',
                color: this.state.ambient.backgroundColor || '#070913',
                accentColor: this.state.ambient.accentColor || '#7c5cff',
                secondaryColor: this.state.ambient.secondaryColor || '#22d3ee',
              },
      elements,
      transient: Boolean(input.transient),
      createdAt: nowIso(),
      updatedAt: nowIso(),
      expiresAt,
    };

    this.state.scene = scene;
    // When composing a Live Tiles dashboard grid, automatically hide any stale floating avatar circle
    // so everything stays cleanly inside the crisp Metro tiles!
    if (scene.layout === 'dashboard' && this.state.expression?.visible) {
      this._clearTimer('expression');
      this.state.expression = { ...defaultExpression(), updatedAt: nowIso() };
      this.emit('broadcast', {
        type: 'expression:update',
        revision: this.state.revision,
        expression: clone(this.state.expression),
      });
    }
    this._bump();

    if (expiresAt) {
      const targetId = scene.id;
      this._setTimer('scene', Date.parse(expiresAt), () => {
        if (this.state.scene?.id === targetId) {
          this.restoreScene();
        }
      });
    }

    for (const el of elements) {
      if (el.expiresAt) {
        this._setTimer(`el:${el.id}`, Date.parse(el.expiresAt), () => this.removeElement(el.id));
      }
    }

    this.emit('broadcast', {
      type: 'scene:set',
      revision: this.state.revision,
      scene: clone(scene),
    });

    return clone(scene);
  }

  addElement(rawElement) {
    const el = this.normalizeElement(rawElement);
    if (this.state.scene.mode === 'ambient' && this.state.scene.elements.length === 0) {
      this._pushHistory(this.state.scene);
      this.state.scene.mode = 'scene';
    }
    // Replace if same id already exists
    const idx = this.state.scene.elements.findIndex((e) => e.id === el.id);
    if (idx >= 0) {
      this.state.scene.elements[idx] = el;
    } else {
      this.state.scene.elements.push(el);
    }
    this.state.scene.updatedAt = nowIso();
    this._bump();

    if (el.expiresAt) {
      this._setTimer(`el:${el.id}`, Date.parse(el.expiresAt), () => this.removeElement(el.id));
    }

    this.emit('broadcast', {
      type: 'element:add',
      revision: this.state.revision,
      sceneMode: this.state.scene.mode,
      element: clone(el),
    });

    return clone(el);
  }

  updateElement(id, patch, live = false) {
    const idx = this.state.scene.elements.findIndex((e) => e.id === id);
    if (idx < 0) {
      throw new Error(`Element "${id}" not found in current scene.`);
    }
    const existing = this.state.scene.elements[idx];
    const updated = {
      ...existing,
      ...(patch.type !== undefined ? { type: patch.type } : {}),
      ...(patch.title !== undefined ? { title: patch.title } : {}),
      ...(patch.subtitle !== undefined ? { subtitle: patch.subtitle } : {}),
      ...(patch.content !== undefined ? { content: patch.content } : {}),
      ...(patch.dataKey !== undefined ? { dataKey: patch.dataKey } : {}),
      ...(patch.url !== undefined ? { url: patch.url } : {}),
      ...(patch.animation !== undefined ? { animation: patch.animation } : {}),
      ...(patch.zIndex !== undefined ? { zIndex: patch.zIndex } : {}),
      ...(patch.overlay !== undefined ? { overlay: Boolean(patch.overlay) } : {}),
      props: patch.props ? { ...existing.props, ...clone(patch.props) } : existing.props,
      layout: patch.layout ? { ...existing.layout, ...clone(patch.layout) } : existing.layout,
      style: patch.style ? { ...existing.style, ...clone(patch.style) } : existing.style,
      updatedAt: nowIso(),
    };

    if (typeof patch.durationSeconds === 'number') {
      if (patch.durationSeconds > 0) {
        updated.expiresAt = new Date(Date.now() + patch.durationSeconds * 1000).toISOString();
        this._setTimer(`el:${id}`, Date.parse(updated.expiresAt), () => this.removeElement(id));
      } else {
        updated.expiresAt = null;
        this._clearTimer(`el:${id}`);
      }
    }

    this.state.scene.elements[idx] = updated;
    this.state.scene.updatedAt = nowIso();
    this._bump();

    this.emit('broadcast', {
      type: 'element:update',
      revision: this.state.revision,
      element: clone(updated),
      ...(live ? { liveProps: patch.props } : {}),
    });

    return clone(updated);
  }

  patchElementIfScene(sceneId, id, patch, live = false) {
    if (!sceneId || this.state.scene?.id !== sceneId) return null;
    const idx = this.state.scene.elements.findIndex((e) => e.id === id);
    if (idx < 0) return null;
    return this.updateElement(id, patch, live);
  }

  removeElement(id) {
    const before = this.state.scene.elements.length;
    this.state.scene.elements = this.state.scene.elements.filter((e) => e.id !== id);
    if (this.state.scene.elements.length === before) {
      return false;
    }
    this._clearTimer(`el:${id}`);
    if (this.state.scene.elements.length === 0) {
      this.state.scene.mode = 'ambient';
    }
    this.state.scene.updatedAt = nowIso();
    this._bump();

    this.emit('broadcast', {
      type: 'element:remove',
      revision: this.state.revision,
      sceneMode: this.state.scene.mode,
      id,
    });
    return true;
  }

  notify(input) {
    const id = input.id || makeId('notif');
    const persistent = Boolean(input.persistent);
    const durationSeconds = persistent
      ? null
      : typeof input.durationSeconds === 'number' && input.durationSeconds > 0
        ? input.durationSeconds
        : 8;
    const expiresAt = durationSeconds
      ? new Date(Date.now() + durationSeconds * 1000).toISOString()
      : null;

    const notif = {
      id,
      title: input.title || null,
      message: String(input.message || ''),
      level: input.level || 'info', // info | success | warning | error | announcement
      icon: input.icon || null,
      position: input.position || 'top-right', // top-right | top-center | bottom-center | bottom-right | center
      sound: input.sound || null,
      speak: Boolean(input.speak),
      persistent,
      durationSeconds,
      createdAt: nowIso(),
      expiresAt,
    };

    this.state.notifications = this.state.notifications.filter((n) => n.id !== id);
    this.state.notifications.push(notif);
    if (this.state.notifications.length > 8) {
      this.state.notifications = this.state.notifications.slice(-8);
    }
    this._bump();

    if (expiresAt) {
      this._setTimer(`notif:${id}`, Date.parse(expiresAt), () => this.dismissNotification(id));
    }

    this.emit('broadcast', {
      type: 'notify:add',
      revision: this.state.revision,
      notification: clone(notif),
    });

    return clone(notif);
  }

  dismissNotification(id) {
    const before = this.state.notifications.length;
    this.state.notifications = this.state.notifications.filter((n) => n.id !== id);
    this._clearTimer(`notif:${id}`);
    if (this.state.notifications.length === before) return false;
    this._bump();
    this.emit('broadcast', {
      type: 'notify:remove',
      revision: this.state.revision,
      id,
    });
    return true;
  }

  setExpression(input) {
    const next = {
      ...this.state.expression,
      ...(input.visible !== undefined ? { visible: Boolean(input.visible) } : { visible: true }),
      ...(input.mood !== undefined ? { mood: input.mood } : {}),
      ...(input.gesture !== undefined ? { gesture: input.gesture } : {}),
      ...(input.caption !== undefined ? { caption: input.caption } : {}),
      ...(input.speechBubble !== undefined ? { speechBubble: input.speechBubble } : {}),
      ...(input.position !== undefined ? { position: input.position } : {}),
      ...(input.scale !== undefined ? { scale: Number(input.scale) || 1 } : {}),
      ...(input.color !== undefined ? { color: input.color } : {}),
      ...(input.audioReactive !== undefined ? { audioReactive: Boolean(input.audioReactive) } : {}),
      updatedAt: nowIso(),
    };
    this.state.expression = next;
    this._bump();

    this._clearTimer('expression');
    if (typeof input.durationSeconds === 'number' && input.durationSeconds > 0 && next.visible) {
      this._setTimer('expression', Date.now() + input.durationSeconds * 1000, () => {
        this.setExpression({ visible: false, gesture: 'none', speechBubble: '' });
      });
    }

    this.emit('broadcast', {
      type: 'expression:update',
      revision: this.state.revision,
      expression: clone(next),
    });

    return clone(next);
  }

  triggerEffect(input) {
    const event = {
      id: makeId('fx'),
      effect: input.effect || 'confetti',
      intensity: Math.min(Math.max(Number(input.intensity) || 1, 0.2), 3),
      durationMs: Math.min(Math.max(Number(input.durationMs) || 3500, 300), 15000),
      color: input.color || null,
      sound: input.sound || null,
      text: input.text || null,
      createdAt: nowIso(),
    };

    this.emit('broadcast', {
      type: 'effect:trigger',
      revision: this.state.revision,
      effect: event,
    });

    return event;
  }

  publishData({ key, value, entries, merge = false, polling = false }) {
    const changed = Object.create(null);
    const confirmed = Object.create(null);
    const input = { ...entries };
    if (typeof key === 'string' && key) input[key] = value;
    for (const [k, v] of Object.entries(input)) {
      if (k === '__proto__') continue;
      const prev = this.state.data[k];
      const next = merge && isPlainObject(prev) && isPlainObject(v) ? { ...prev, ...clone(v) } : clone(v);
      if (isDeepStrictEqual(prev, next)) continue;
      this.state.data[k] = next;
      if (polling && k.startsWith('mcp_') && next?.updatedAt && prev &&
          isDeepStrictEqual({ ...prev, updatedAt: next.updatedAt }, next)) {
        confirmed[k] = next.updatedAt;
      } else changed[k] = next;
    }
    const changedKeys = Object.keys(changed);
    if (changedKeys.length || Object.keys(confirmed).length) {
      this._bump();
      this.emit('broadcast', { type: 'data:update', revision: this.state.revision, changed, confirmed });
    }
    return { changedKeys, totalKeys: Object.keys(this.state.data).length };
  }

  _refreshSceneArtifacts(scene) {
    if (!scene || !Array.isArray(scene.elements)) return;
    for (const el of scene.elements) {
      const slug = el?.props?.artifactSlug;
      if (!slug || el.type !== 'html') continue;
      const art = this.getArtifact(slug);
      if (art?.code) {
        el.content = clone(art.code);
        el.props.artifactVersion = art.version;
      }
    }
  }

  restoreScene(steps = 1) {
    const count = Math.max(1, Math.min(Number(steps) || 1, MAX_HISTORY));
    let target = null;
    for (let i = 0; i < count; i += 1) {
      if (this.state.history.length === 0) break;
      target = this.state.history.pop();
    }
    if (!target) {
      return this.clearDisplay({ keepExpression: false });
    }
    this._refreshSceneArtifacts(target);
    return this.setScene(target, { pushHistory: false });
  }

  clearDisplay({ ambientPatch = null, keepNotifications = false, keepExpression = false } = {}) {
    if (ambientPatch && typeof ambientPatch === 'object') {
      this.state.ambient = { ...this.state.ambient, ...clone(ambientPatch) };
    }
    if (!keepNotifications) {
      for (const n of this.state.notifications) this._clearTimer(`notif:${n.id}`);
      this.state.notifications = [];
    }
    if (!keepExpression) {
      this._clearTimer('expression');
      this.state.expression = { ...defaultExpression(), updatedAt: nowIso() };
    }
    const scene = this.setScene(createAmbientScene(this.state.ambient), { pushHistory: true });
    this.emit('broadcast', {
      type: 'state:full',
      state: this.getPublicState(),
    });
    return scene;
  }

  saveAsset({ filename, mimeType, buffer, description = '' }) {
    if (!Buffer.isBuffer(buffer)) {
      throw new Error('Asset buffer is required.');
    }
    if (buffer.length > config.maxUploadBytes) {
      throw new Error(`Asset exceeds max size of ${config.maxUploadBytes} bytes.`);
    }
    const safeName = sanitizeFilename(filename, 'asset');
    const ext = path.extname(safeName) || guessExtension(mimeType);
    const id = `${crypto.randomBytes(8).toString('hex')}${ext}`;
    const diskPath = path.join(config.assetsDir, id);
    fs.writeFileSync(diskPath, buffer);

    const record = {
      id,
      filename: safeName,
      mimeType: mimeType || 'application/octet-stream',
      size: buffer.length,
      description: String(description || ''),
      url: `/assets/${id}?s=${signAssetId(id)}`,
      publicUrl: `${config.publicUrl}/assets/${id}`,
      createdAt: nowIso(),
    };
    this.assets.set(id, record);
    this._writeAssetsIndexSync();
    return clone(record);
  }

  getAsset(id) {
    const clean = path.basename(String(id || ''));
    const record = this.assets.get(clean);
    if (!record) return null;
    const diskPath = path.join(config.assetsDir, clean);
    if (!fs.existsSync(diskPath)) return null;
    return { record: clone(record), diskPath };
  }

  listAssets() {
    return Array.from(this.assets.values())
      .map((a) => clone(a))
      .sort((a, b) => (b.createdAt || '').localeCompare(a.createdAt || ''));
  }

  deleteAsset(id) {
    const clean = path.basename(String(id || ''));
    if (!this.assets.has(clean)) return false;
    this.assets.delete(clean);
    const diskPath = path.join(config.assetsDir, clean);
    try {
      if (fs.existsSync(diskPath)) fs.unlinkSync(diskPath);
    } catch {
      // ignore
    }
    this._writeAssetsIndexSync();
    return true;
  }

  _normalizeSlug(input, fallbackName = 'artifact') {
    const base = String(input || fallbackName)
      .toLowerCase()
      .replace(/[^a-z0-9_-]+/g, '-')
      .replace(/^-+|-+$/g, '')
      .slice(0, 80);
    return base || `artifact-${crypto.randomBytes(3).toString('hex')}`;
  }

  saveArtifact({
    slug,
    name,
    description = '',
    kind = 'html',
    tags = [],
    html = '',
    css = '',
    js = '',
    scene = null,
    element = null,
    svg = '',
    dataKeys = [],
    defaultData = null,
    source = null,
  }) {
    const normalizedSlug = this._normalizeSlug(slug, name);
    const existing = this.artifacts.get(normalizedSlug);
    const version = existing ? (existing.version || 1) + 1 : 1;
    const now = nowIso();
    const resolvedSource = source || existing?.source || (existing?.isSeeded ? 'builtin' : 'agent');

    const cleanTags = Array.from(
      new Set(
        (Array.isArray(tags) ? tags : [])
          .map((t) => String(t).trim().toLowerCase())
          .filter(Boolean)
      )
    );

    const payload = {
      slug: normalizedSlug,
      name: String(name || normalizedSlug),
      description: String(description || ''),
      kind,
      tags: cleanTags,
      dataKeys: Array.isArray(dataKeys) ? dataKeys.map(String) : [],
      defaultData: defaultData && typeof defaultData === 'object' ? clone(defaultData) : null,
      code:
        kind === 'html'
          ? { html: String(html || ''), css: String(css || ''), js: String(js || '') }
          : kind === 'svg'
            ? { svg: String(svg || '') }
            : kind === 'scene'
              ? { scene: clone(scene || {}) }
              : { element: clone(element || {}) },
      version,
      useCount: existing?.useCount || 0,
      createdAt: existing?.createdAt || now,
      updatedAt: now,
    };

    const diskPath = path.join(config.artifactsDir, `${normalizedSlug}.json`);
    const tmp = `${diskPath}.tmp`;
    fs.writeFileSync(tmp, JSON.stringify(payload, null, 2), 'utf8');
    fs.renameSync(tmp, diskPath);

    const meta = {
      slug: payload.slug,
      name: payload.name,
      description: payload.description,
      kind: payload.kind,
      tags: payload.tags,
      dataKeys: payload.dataKeys,
      source: resolvedSource,
      isSeeded: resolvedSource === 'builtin',
      seedHash: existing?.seedHash,
      version: payload.version,
      useCount: payload.useCount,
      createdAt: payload.createdAt,
      updatedAt: payload.updatedAt,
    };
    this.artifacts.set(normalizedSlug, meta);
    this._writeArtifactsIndexSync();
    return clone(meta);
  }

  getArtifact(slugOrName) {
    const normalized = this._normalizeSlug(slugOrName, '');
    const meta = this.artifacts.get(normalized);
    if (!meta) return null;
    const diskPath = path.join(config.artifactsDir, `${normalized}.json`);
    if (!fs.existsSync(diskPath)) return null;
    try {
      return JSON.parse(fs.readFileSync(diskPath, 'utf8'));
    } catch {
      return null;
    }
  }

  bumpArtifactUse(slug) {
    const meta = this.artifacts.get(slug);
    if (!meta) return;
    meta.useCount = (meta.useCount || 0) + 1;
    meta.lastUsedAt = nowIso();
    this._writeArtifactsIndexSync();
  }

  searchArtifacts({ query = '', tags = [], kind = null, limit = 25, includeDisabled = false } = {}) {
    const norm = (s) =>
      String(s || '')
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .toLowerCase();
    const stop = new Set(['a', 'an', 'the', 'for', 'of', 'to', 'on', 'in', 'with', 'tile', 'card', 'widget', 'live']);
    const q = norm(query).trim();
    const rawTerms = q ? q.split(/[^a-z0-9_-]+/).filter(Boolean) : [];
    const terms = rawTerms.filter((t) => t.length >= 2 && !stop.has(t));
    const effectiveTerms = terms.length ? terms : rawTerms;
    const filterTags = (Array.isArray(tags) ? tags : [])
      .map((t) => norm(t).trim())
      .filter(Boolean);

    const scored = [];
    for (const meta of this.artifacts.values()) {
      const enabled = this.isArtifactEnabled(meta.slug);
      if (!includeDisabled && !enabled) continue;
      if (kind && meta.kind !== kind) continue;
      if (filterTags.length > 0 && !filterTags.every((t) => meta.tags.map(norm).includes(t))) continue;

      let score = 1;
      if (effectiveTerms.length > 0) {
        const haySlug = norm(meta.slug);
        const hayName = norm(meta.name);
        const hayDesc = norm(meta.description || '');
        const hayTags = norm((meta.tags || []).join(' '));
        const hayKeys = norm((meta.dataKeys || []).join(' '));
        let matchedCount = 0;
        for (const term of effectiveTerms) {
          let termScore = 0;
          if (haySlug === term) termScore += 14;
          else if (haySlug.includes(term)) termScore += 8;
          if (hayName.includes(term)) termScore += 6;
          if (hayTags.includes(term)) termScore += 5;
          if (hayKeys.includes(term)) termScore += 4;
          if (hayDesc.includes(term)) termScore += 2;
          if (termScore > 0) {
            matchedCount += 1;
            score += termScore;
          }
        }
        if (matchedCount === 0) continue;
        if (matchedCount === effectiveTerms.length) score += 12;
        if (haySlug.startsWith('auto-') || haySlug.startsWith('mcp-')) score += 3;
      }
      const missingKeys = getMissingKeysForTile(meta.slug);
      const requiredKeys = getRequiredKeysForTile(meta.slug);
      const manuallyDisabled = (this.state.settings?.disabledArtifacts || []).includes(meta.slug);
      const enrichedMeta = {
        ...clone(meta),
        source: meta.source || (meta.isSeeded || meta.seedHash ? 'builtin' : 'agent'),
        enabled,
        manuallyDisabled,
        missingKeys,
        requiredKeys,
      };
      scored.push({ meta: enrichedMeta, score });
    }

    scored.sort((a, b) => {
      if (b.score !== a.score) return b.score - a.score;
      return (b.meta.updatedAt || '').localeCompare(a.meta.updatedAt || '');
    });

    return scored.slice(0, Math.min(Math.max(Number(limit) || 25, 1), 300)).map((s) => s.meta);
  }

  deleteArtifact(slugOrName) {
    const normalized = this._normalizeSlug(slugOrName, '');
    if (!this.artifacts.has(normalized)) return false;
    this.artifacts.delete(normalized);
    const diskPath = path.join(config.artifactsDir, `${normalized}.json`);
    try {
      if (fs.existsSync(diskPath)) fs.unlinkSync(diskPath);
    } catch {
      // ignore
    }
    this._writeArtifactsIndexSync();
    return true;
  }

  listFeeds() {
    return clone(this.state.feeds || []);
  }

  getFeed(id) {
    const found = (this.state.feeds || []).find((f) => f.id === id);
    return found ? clone(found) : null;
  }

  upsertFeed(feed) {
    if (!Array.isArray(this.state.feeds)) this.state.feeds = [];
    const idx = this.state.feeds.findIndex((f) => f.id === feed.id);
    const record = {
      id: String(feed.id),
      provider: String(feed.provider),
      params: clone(feed.params || {}),
      targetDataKey: feed.targetDataKey || null,
      intervalSeconds: Number(feed.intervalSeconds) || 300,
      enabled: feed.enabled !== false,
      lastUpdatedAt: idx >= 0 ? this.state.feeds[idx].lastUpdatedAt : null,
      lastError: null,
      updatedAt: nowIso(),
    };
    if (idx >= 0) this.state.feeds[idx] = record;
    else this.state.feeds.push(record);
    this._scheduleSave();
    return clone(record);
  }

  updateFeedStatus(id, { lastUpdatedAt, lastError }) {
    const found = (this.state.feeds || []).find((f) => f.id === id);
    if (!found) return;
    if (lastUpdatedAt !== undefined) found.lastUpdatedAt = lastUpdatedAt;
    if (lastError !== undefined) found.lastError = lastError;
    this._scheduleSave();
  }

  removeFeed(id) {
    const before = (this.state.feeds || []).length;
    this.state.feeds = (this.state.feeds || []).filter((f) => f.id !== id);
    if (this.state.feeds.length === before) return false;
    this._scheduleSave();
    return true;
  }
}

function isPlainObject(v) {
  return Boolean(v) && typeof v === 'object' && !Array.isArray(v);
}

function guessExtension(mimeType = '') {
  const map = {
    'image/png': '.png',
    'image/jpeg': '.jpg',
    'image/webp': '.webp',
    'image/gif': '.gif',
    'image/svg+xml': '.svg',
    'video/mp4': '.mp4',
    'video/webm': '.webm',
    'audio/mpeg': '.mp3',
    'audio/wav': '.wav',
    'audio/ogg': '.ogg',
    'text/html': '.html',
    'application/json': '.json',
    'text/plain': '.txt',
  };
  return map[String(mimeType).toLowerCase().split(';')[0].trim()] || '.bin';
}
