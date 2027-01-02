// Hermes Display — Server-Side Auto-Query Idle Rotation Scheduler
// Automatically executes curated queries through Hermes Agent after a period of
// user inactivity, supporting:
//   - "shuffle": non-repeating random rotation every intervalMinutes
//   - "sequential": ordered cycle every intervalMinutes
//   - "timed": per-query everyMinutes cadence with a minimum stagger gap
// Persists configuration & query deck to <dataDir>/auto-queries.json.

import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';

export const VALID_MODES = ['shuffle', 'sequential', 'timed'];

export function createDefaultAutoQueries(location = process.env.HERMES_DISPLAY_LOCATION || 'Minneapolis, MN') {
  const city = String(location || 'Minneapolis, MN').split(',')[0].trim() || 'Minneapolis';
  return [
    {
      id: 'aq_local_wx_flights',
      label: `${city} Weather, AQI & Flights`,
      category: 'Local',
      query: `Give me a ${city} weather and air quality briefing with current overhead flights near MSP.`,
      everyMinutes: 15,
      enabled: true,
      lastRunAt: null,
      runCount: 0,
    },
    {
      id: 'aq_homelab_health',
      label: 'Homelab, Router & Docker Logs',
      category: 'Homelab',
      query: 'Check my Oliver homelab servers, Beszel stats, ASUS router status, and any recent Docker container errors.',
      everyMinutes: 10,
      enabled: true,
      lastRunAt: null,
      runCount: 0,
    },
    {
      id: 'aq_news_hn_markets',
      label: 'Headlines, Hacker News & Crypto',
      category: 'News & Tech',
      query: 'Show me the latest top world news headlines, what is trending on Hacker News right now, and a live Bitcoin and Ethereum crypto snapshot.',
      everyMinutes: 20,
      enabled: true,
      lastRunAt: null,
      runCount: 0,
    },
    {
      id: 'aq_media_library',
      label: 'Jellyfin, Music & Audiobooks',
      category: 'Media',
      query: 'Show what is recently added or continue watching in Jellyfin, my Navidrome music library, and my Audiobookshelf listening progress.',
      everyMinutes: 25,
      enabled: true,
      lastRunAt: null,
      runCount: 0,
    },
    {
      id: 'aq_space_science',
      label: 'NASA, Aurora & Earthquakes',
      category: 'Science',
      query: `Show today's NASA astronomy picture, the aurora forecast for ${city}, the ISS position, and any notable recent earthquakes.`,
      everyMinutes: 30,
      enabled: true,
      lastRunAt: null,
      runCount: 0,
    },
    {
      id: 'aq_art_history',
      label: 'Fine Art, On This Day & Word',
      category: 'Culture',
      query: 'Curate a fine art museum painting showcase with an interesting On This Day historical event and a word of the day.',
      everyMinutes: 30,
      enabled: true,
      lastRunAt: null,
      runCount: 0,
    },
    {
      id: 'aq_sports_trivia_fun',
      label: 'Sports Scores, Trivia & Joke',
      category: 'Fun',
      query: 'Show live sports scores, a fresh trivia challenge, and a clean dad joke.',
      everyMinutes: 20,
      enabled: true,
      lastRunAt: null,
      runCount: 0,
    },
    {
      id: 'aq_oss_github',
      label: 'Open-Source GitHub & Tech Clock',
      category: 'Dev',
      query: 'Highlight an interesting trending open-source AI GitHub repository alongside Hacker News stories and a live ASCII terminal clock.',
      everyMinutes: 35,
      enabled: true,
      lastRunAt: null,
      runCount: 0,
    },
  ];
}

function clampInt(val, min, max, fallback) {
  const n = Math.round(Number(val));
  if (!Number.isFinite(n)) return fallback;
  return Math.max(min, Math.min(max, n));
}

function normalizeQueryItem(item, idx = 0) {
  const id = String(item?.id || `aq_${crypto.randomBytes(5).toString('hex')}`).trim();
  const query = String(item?.query || '').trim().slice(0, 1000);
  const label = String(item?.label || query.slice(0, 48) || `Query ${idx + 1}`).trim().slice(0, 80);
  const category = String(item?.category || 'General').trim().slice(0, 32);
  const everyMinutes = clampInt(item?.everyMinutes, 1, 1440, 15);
  const enabled = item?.enabled !== false;
  const lastRunAt = item?.lastRunAt && Number.isFinite(Date.parse(item.lastRunAt)) ? item.lastRunAt : null;
  const runCount = Math.max(0, Math.round(Number(item?.runCount) || 0));
  return { id, label, category, query, everyMinutes, enabled, lastRunAt, runCount };
}

export class AutoQueryScheduler {
  constructor({
    dataDir,
    getConnectedClients = () => 0,
    isHermesJobRunning = () => false,
    executeQuery,
    nowFn = () => Date.now(),
    tickMs = 15_000,
    minTimedStaggerMs = 2 * 60 * 1000,
  }) {
    this.dataDir = dataDir;
    this.filePath = dataDir ? path.join(dataDir, 'auto-queries.json') : null;
    this.getConnectedClients = getConnectedClients;
    this.isHermesJobRunning = isHermesJobRunning;
    this.executeQuery = executeQuery;
    this.nowFn = nowFn;
    this.tickMs = tickMs;
    this.minTimedStaggerMs = minTimedStaggerMs;

    this.config = {
      enabled: true,
      mode: 'shuffle',
      idleMinutes: 10,
      intervalMinutes: 10,
      requireActiveViewer: true,
      queries: createDefaultAutoQueries(),
    };

    this.lastUserActivityAt = this.nowFn();
    this.lastUserActivitySource = 'boot';
    this.lastAutoRunAt = 0;
    this.lastAutoRunFinishedAt = 0;
    this.seqCursor = 0;
    this.shuffleBag = [];
    this.lastPickedId = null;
    this.activeRun = null; // { runId, queryId, label, query, startedAt, trigger }
    this.history = []; // newest first, max 25
    this._timer = null;

    this._load();
  }

  _load() {
    if (!this.filePath) return;
    try {
      if (!fs.existsSync(this.filePath)) {
        this._save();
        return;
      }
      const raw = JSON.parse(fs.readFileSync(this.filePath, 'utf8'));
      if (raw && typeof raw === 'object') {
        this.config.enabled = raw.enabled !== false;
        this.config.mode = VALID_MODES.includes(raw.mode) ? raw.mode : 'shuffle';
        this.config.idleMinutes = clampInt(raw.idleMinutes, 1, 240, 10);
        this.config.intervalMinutes = clampInt(raw.intervalMinutes, 1, 240, 10);
        this.config.requireActiveViewer = raw.requireActiveViewer !== false;
        if (Array.isArray(raw.queries) && raw.queries.length > 0) {
          this.config.queries = raw.queries
            .map((q, i) => normalizeQueryItem(q, i))
            .filter((q) => q.query.length > 0);
        }
        if (Array.isArray(raw.history)) {
          this.history = raw.history.slice(0, 25);
        }
      }
    } catch (err) {
      console.warn('[auto-scheduler] Failed to load auto-queries.json:', err.message);
    }
  }

  _save() {
    if (!this.filePath) return;
    try {
      fs.mkdirSync(path.dirname(this.filePath), { recursive: true });
      const tmp = `${this.filePath}.tmp`;
      fs.writeFileSync(
        tmp,
        JSON.stringify({ ...this.config, history: this.history.slice(0, 25) }, null, 2),
        'utf8'
      );
      fs.renameSync(tmp, this.filePath);
    } catch (err) {
      console.warn('[auto-scheduler] Failed to persist auto-queries.json:', err.message);
    }
  }

  start() {
    if (this._timer) return;
    this._timer = setInterval(() => {
      this.tick().catch((err) => console.warn('[auto-scheduler] tick error:', err.message));
    }, this.tickMs);
    if (typeof this._timer.unref === 'function') this._timer.unref();
  }

  stop() {
    if (this._timer) {
      clearInterval(this._timer);
      this._timer = null;
    }
  }

  isAutoJobActive() {
    return Boolean(this.activeRun);
  }

  recordUserActivity(source = 'manual') {
    if (this.activeRun) return; // Don't let our own auto-query MCP updates reset the user idle clock
    if (source === 'scene' && this.lastAutoRunFinishedAt && this.nowFn() - this.lastAutoRunFinishedAt < 45_000) {
      return; // Ignore delayed post-response board updates emitted by our own auto-query turn
    }
    this.lastUserActivityAt = this.nowFn();
    this.lastUserActivitySource = String(source || 'manual');
  }

  updateConfig(patch = {}) {
    if (patch.enabled !== undefined) this.config.enabled = Boolean(patch.enabled);
    if (patch.mode !== undefined && VALID_MODES.includes(patch.mode)) this.config.mode = patch.mode;
    if (patch.idleMinutes !== undefined) this.config.idleMinutes = clampInt(patch.idleMinutes, 1, 240, this.config.idleMinutes);
    if (patch.intervalMinutes !== undefined) this.config.intervalMinutes = clampInt(patch.intervalMinutes, 1, 240, this.config.intervalMinutes);
    if (patch.requireActiveViewer !== undefined) this.config.requireActiveViewer = Boolean(patch.requireActiveViewer);
    this._save();
    return this.getSnapshot();
  }

  addQuery(item) {
    const query = String(item?.query || '').trim();
    if (!query) throw new Error('Query text is required.');
    const normalized = normalizeQueryItem({ ...item, id: undefined }, this.config.queries.length);
    this.config.queries.push(normalized);
    this.shuffleBag = [];
    this._save();
    return normalized;
  }

  updateQuery(id, patch = {}) {
    const idx = this.config.queries.findIndex((q) => q.id === id);
    if (idx < 0) return null;
    const cur = this.config.queries[idx];
    const next = normalizeQueryItem(
      {
        ...cur,
        ...(patch.label !== undefined ? { label: patch.label } : {}),
        ...(patch.category !== undefined ? { category: patch.category } : {}),
        ...(patch.query !== undefined ? { query: patch.query } : {}),
        ...(patch.everyMinutes !== undefined ? { everyMinutes: patch.everyMinutes } : {}),
        ...(patch.enabled !== undefined ? { enabled: patch.enabled } : {}),
      },
      idx
    );
    if (!next.query) throw new Error('Query text cannot be empty.');
    this.config.queries[idx] = next;
    this.shuffleBag = [];
    this._save();
    return next;
  }

  deleteQuery(id) {
    const idx = this.config.queries.findIndex((q) => q.id === id);
    if (idx < 0) return false;
    this.config.queries.splice(idx, 1);
    this.shuffleBag = this.shuffleBag.filter((x) => x !== id);
    this._save();
    return true;
  }

  resetDefaults() {
    this.config.queries = createDefaultAutoQueries();
    this.shuffleBag = [];
    this.seqCursor = 0;
    this._save();
    return this.getSnapshot();
  }

  _enabledQueries() {
    return this.config.queries.filter((q) => q.enabled && q.query.trim());
  }

  _pickNextQuery(now = this.nowFn(), { force = false } = {}) {
    const list = this._enabledQueries();
    if (!list.length) return null;

    if (this.config.mode === 'timed' && !force) {
      // Pick the most overdue query whose per-query everyMinutes has elapsed
      let best = null;
      let bestOverdue = -Infinity;
      for (const q of list) {
        const lastMs = q.lastRunAt ? Date.parse(q.lastRunAt) : 0;
        const dueAt = lastMs ? lastMs + q.everyMinutes * 60_000 : 0;
        const overdue = now - dueAt;
        if (overdue >= 0 && overdue > bestOverdue) {
          best = q;
          bestOverdue = overdue;
        }
      }
      return best;
    }

    if (this.config.mode === 'sequential') {
      const idx = this.seqCursor % list.length;
      this.seqCursor = (idx + 1) % list.length;
      return list[idx];
    }

    // Default: non-repeating shuffle bag
    const validIds = new Set(list.map((q) => q.id));
    this.shuffleBag = this.shuffleBag.filter((id) => validIds.has(id));
    if (!this.shuffleBag.length) {
      this.shuffleBag = list.map((q) => q.id);
      for (let i = this.shuffleBag.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [this.shuffleBag[i], this.shuffleBag[j]] = [this.shuffleBag[j], this.shuffleBag[i]];
      }
      // Avoid repeating the immediately previous query when refilling bag
      if (this.shuffleBag.length > 1 && this.shuffleBag[0] === this.lastPickedId) {
        const swapIdx = 1 + Math.floor(Math.random() * (this.shuffleBag.length - 1));
        [this.shuffleBag[0], this.shuffleBag[swapIdx]] = [this.shuffleBag[swapIdx], this.shuffleBag[0]];
      }
    }
    const nextId = this.shuffleBag.shift();
    return list.find((q) => q.id === nextId) || list[0];
  }

  _peekNextSchedule(now = this.nowFn()) {
    const list = this._enabledQueries();
    if (!list.length) return { nextRunAt: null, nextQuery: null, reason: 'No enabled queries' };
    if (!this.config.enabled) return { nextRunAt: null, nextQuery: null, reason: 'Scheduler paused' };
    if (this.activeRun || this.isHermesJobRunning()) {
      return { nextRunAt: null, nextQuery: null, reason: 'Hermes query currently running' };
    }
    const clients = Number(this.getConnectedClients() || 0);
    if (this.config.requireActiveViewer && clients <= 0) {
      return { nextRunAt: null, nextQuery: null, reason: 'Waiting for a connected TV or browser' };
    }

    const idleReadyAt = this.lastUserActivityAt + this.config.idleMinutes * 60_000;
    if (this.config.mode === 'timed') {
      let soonestDue = Infinity;
      let soonestQ = null;
      for (const q of list) {
        const lastMs = q.lastRunAt ? Date.parse(q.lastRunAt) : 0;
        const qDue = lastMs ? lastMs + q.everyMinutes * 60_000 : now;
        if (qDue < soonestDue) {
          soonestDue = qDue;
          soonestQ = q;
        }
      }
      const staggerReadyAt = this.lastAutoRunAt ? this.lastAutoRunAt + this.minTimedStaggerMs : now;
      const nextRunAt = Math.max(idleReadyAt, staggerReadyAt, soonestDue);
      const reason = now < idleReadyAt
        ? 'Waiting for inactivity window'
        : nextRunAt > now
          ? `Next timed query: ${soonestQ?.label || ''}`
          : 'Due now';
      return { nextRunAt, nextQuery: soonestQ, reason };
    }

    const intervalReadyAt = this.lastAutoRunAt ? this.lastAutoRunAt + this.config.intervalMinutes * 60_000 : now;
    const nextRunAt = Math.max(idleReadyAt, intervalReadyAt);
    const nextQuery = this.config.mode === 'sequential'
      ? list[this.seqCursor % list.length]
      : (this.shuffleBag.length ? list.find((q) => q.id === this.shuffleBag[0]) : null);
    const reason = now < idleReadyAt
      ? 'Waiting for inactivity window'
      : now < intervalReadyAt
        ? 'Waiting for rotation interval'
        : 'Due now';
    return { nextRunAt, nextQuery, reason };
  }

  async runQueryNow(queryId = null, trigger = 'manual-now') {
    if (this.activeRun || this.isHermesJobRunning()) {
      throw new Error('Another Hermes query is currently running. Wait for it to finish.');
    }
    const target = queryId
      ? this.config.queries.find((q) => q.id === queryId)
      : this._pickNextQuery(this.nowFn(), { force: true });
    if (!target) throw new Error('No query available to run.');
    return this._execute(target, trigger);
  }

  async tick() {
    if (!this.config.enabled) return null;
    if (this.activeRun || this.isHermesJobRunning()) return null;
    const clients = Number(this.getConnectedClients() || 0);
    if (this.config.requireActiveViewer && clients <= 0) return null;

    const now = this.nowFn();
    const idleElapsed = now - this.lastUserActivityAt;
    if (idleElapsed < this.config.idleMinutes * 60_000) return null;

    if (this.config.mode === 'timed') {
      if (this.lastAutoRunAt && now - this.lastAutoRunAt < this.minTimedStaggerMs) return null;
      const due = this._pickNextQuery(now, { force: false });
      if (!due) return null;
      return this._execute(due, 'schedule');
    }

    if (this.lastAutoRunAt && now - this.lastAutoRunAt < this.config.intervalMinutes * 60_000) {
      return null;
    }
    const next = this._pickNextQuery(now, { force: false });
    if (!next) return null;
    return this._execute(next, 'schedule');
  }

  async _execute(item, trigger) {
    const startMs = this.nowFn();
    const runId = `ar_${crypto.randomBytes(6).toString('hex')}`;
    this.lastPickedId = item.id;
    this.lastAutoRunAt = startMs;
    this.activeRun = {
      runId,
      queryId: item.id,
      label: item.label,
      query: item.query,
      trigger,
      startedAt: new Date(startMs).toISOString(),
    };

    const record = {
      runId,
      queryId: item.id,
      label: item.label,
      query: item.query,
      trigger,
      startedAt: this.activeRun.startedAt,
      finishedAt: null,
      status: 'running',
      elapsedMs: 0,
      jobId: null,
      answerPreview: '',
      error: '',
    };
    this.history.unshift(record);
    if (this.history.length > 25) this.history.length = 25;

    try {
      const result = await this.executeQuery(item.query, { trigger, autoQueryId: item.id, label: item.label });
      const endMs = this.nowFn();
      item.lastRunAt = new Date(endMs).toISOString();
      item.runCount = (item.runCount || 0) + 1;
      record.finishedAt = item.lastRunAt;
      record.elapsedMs = Math.max(0, endMs - startMs);
      record.jobId = result?.jobId || result?.id || null;
      record.status = result?.status === 'error' ? 'error' : 'done';
      record.answerPreview = String(result?.answer || '').slice(0, 220);
      record.error = String(result?.error || '');
      this._save();
      return record;
    } catch (err) {
      const endMs = this.nowFn();
      record.finishedAt = new Date(endMs).toISOString();
      record.elapsedMs = Math.max(0, endMs - startMs);
      record.status = 'error';
      record.error = err?.message || 'Auto query execution failed';
      this._save();
      return record;
    } finally {
      this.lastAutoRunFinishedAt = this.nowFn();
      this.activeRun = null;
    }
  }

  getSnapshot() {
    const now = this.nowFn();
    const peek = this._peekNextSchedule(now);
    const idleSeconds = Math.max(0, Math.floor((now - this.lastUserActivityAt) / 1000));
    const nextRunInSeconds = peek.nextRunAt !== null ? Math.max(0, Math.ceil((peek.nextRunAt - now) / 1000)) : null;
    return {
      config: {
        ...this.config,
        queries: this.config.queries.map((q) => ({ ...q })),
      },
      status: {
        enabled: this.config.enabled,
        running: Boolean(this.activeRun),
        hermesBusy: Boolean(this.isHermesJobRunning()),
        activeRun: this.activeRun ? { ...this.activeRun } : null,
        connectedClients: Number(this.getConnectedClients() || 0),
        idleSeconds,
        lastUserActivityAt: new Date(this.lastUserActivityAt).toISOString(),
        lastUserActivitySource: this.lastUserActivitySource,
        lastAutoRunAt: this.lastAutoRunAt ? new Date(this.lastAutoRunAt).toISOString() : null,
        nextRunAt: peek.nextRunAt ? new Date(peek.nextRunAt).toISOString() : null,
        nextRunInSeconds,
        nextQueryId: peek.nextQuery?.id || null,
        nextQueryLabel: peek.nextQuery?.label || (this.config.mode === 'shuffle' ? 'Random (shuffled)' : null),
        reason: peek.reason,
      },
      history: this.history.map((h) => ({ ...h })),
    };
  }
}
