import { liveUpdates } from './live-updates.js';
import crypto from 'node:crypto';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import express from 'express';
import { WebSocketServer } from 'ws';
import { StreamableHTTPServerTransport } from '@modelcontextprotocol/sdk/server/streamableHttp.js';
import { isInitializeRequest } from '@modelcontextprotocol/sdk/types.js';
import { config } from './config.js';
import {
  createSessionValue,
  formatSessionCookie,
  getAuthenticatedViewer,
  requireMcpAuth,
  requireViewerAuth,
  verifyAssetSig,
  verifyViewerCredentials,
} from './auth.js';
import { DisplayStore } from './store.js';
import { getApiKeysStatus, setSavedApiKey } from './api-keys.js';
import { createDisplayMcpServer } from './mcp.js';
import { renderWebpageSnapshot } from './webpage.js';
import { refreshQuotes } from './quotes.js';
import { FeedManager } from './feeds.js';
import { AutoQueryScheduler } from './auto-scheduler.js';
import { apiCache } from './api-cache.js';

const app = express();
app.disable('x-powered-by');
app.set('trust proxy', true);

const store = new DisplayStore();
const feedManager = new FeedManager(store);
feedManager.startAll();
setInterval(() => refreshQuotes(store).catch(() => console.warn('Failed to refresh stock quotes')), 15000).unref();

// Global security headers
app.use((req, res, next) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Referrer-Policy', 'no-referrer');
  res.setHeader('X-Frame-Options', 'SAMEORIGIN');
  next();
});

app.use(express.json({ limit: '64mb' }));

// Health check (unauthenticated, no sensitive info)
app.get('/health', (_req, res) => {
  res.json({
    status: 'ok',
    service: 'hermes-display',
    connectedClients: countViewers(),
    openSockets: wss.clients.size,
  });
});

// One-time loopback-only screenshot nonces for capture_display_screenshot
const screenshotNonces = new Map();

function isLoopbackRequest(req) {
  const ip = req.socket?.remoteAddress || '';
  return ip === '127.0.0.1' || ip === '::1' || ip === '::ffff:127.0.0.1';
}

app.get('/_internal/capture/:nonce', (req, res) => {
  if (!isLoopbackRequest(req)) {
    return res.status(403).end();
  }
  const nonce = String(req.params.nonce || '');
  const entry = screenshotNonces.get(nonce);
  if (!entry || entry.expiresAt < Date.now()) {
    screenshotNonces.delete(nonce);
    return res.status(401).end();
  }
  screenshotNonces.delete(nonce);
  const firstUser = config.viewerUsers.keys().next().value || 'admin';
  const sessionToken = createSessionValue(firstUser);
  res.setHeader('Set-Cookie', formatSessionCookie(req, sessionToken, 60));
  res.setHeader('Cache-Control', 'no-store');
  return res.redirect(302, '/?capture=1');
});

async function captureLiveScreenshot({ width = 1280, height = 720, waitMs = 2500 } = {}) {
  const nonce = crypto.randomBytes(24).toString('hex');
  screenshotNonces.set(nonce, { expiresAt: Date.now() + 30000 });
  const targetUrl = `http://127.0.0.1:${config.port}/_internal/capture/${nonce}`;
  try {
    return await renderWebpageSnapshot(targetUrl, {
      width,
      height,
      waitMs,
      allowLoopbackInternal: true,
    });
  } finally {
    screenshotNonces.delete(nonce);
  }
}

const mcpHooks = { captureLiveScreenshot, feedManager, autoScheduler: null, apiCache };

// Viewer auth endpoints (username + password)
app.post('/auth/login', (req, res) => {
  const { username, password } = req.body || {};
  const verifiedUser = verifyViewerCredentials(username, password);
  if (!verifiedUser) {
    return res.status(401).json({ ok: false, error: 'Invalid username or password.' });
  }
  const sessionToken = createSessionValue(verifiedUser);
  res.setHeader('Set-Cookie', formatSessionCookie(req, sessionToken));
  res.setHeader('Cache-Control', 'no-store');
  return res.json({
    ok: true,
    user: verifiedUser,
    sessionToken,
  });
});

app.post('/auth/logout', (req, res) => {
  res.setHeader('Set-Cookie', formatSessionCookie(req, '', 0));
  return res.json({ ok: true });
});

app.get('/auth/status', (req, res) => {
  const auth = getAuthenticatedViewer(req);
  res.setHeader('Cache-Control', 'no-store');
  if (!auth) {
    return res.json({ authenticated: false });
  }
  return res.json({ authenticated: true, user: auth.user, method: auth.method });
});

// Root route: serves login gate if unauthenticated, full display app if authenticated
app.get('/', (req, res) => {
  res.setHeader('Cache-Control', 'no-store');
  if (!getAuthenticatedViewer(req)) {
    return res.sendFile(path.join(config.publicDir, 'login.html'));
  }
  return res.sendFile(path.join(config.publicDir, 'index.html'));
});

// Latest JEV routing response page (only the most recent run is kept in memory)
let latestJevRun = null;

app.get('/jev', (req, res) => {
  res.setHeader('Cache-Control', 'no-store');
  if (!getAuthenticatedViewer(req)) {
    return res.sendFile(path.join(config.publicDir, 'login.html'));
  }
  return res.sendFile(path.join(config.publicDir, 'jev.html'));
});

app.post('/api/jev/latest', requireViewerAuth, (req, res) => {
  const body = req.body && typeof req.body === 'object' ? req.body : {};
  latestJevRun = {
    receivedAt: new Date().toISOString(),
    query: String(body.query || '').slice(0, 4000),
    assistantReply: String(body.assistantReply || '').slice(0, 4000),
    source: String(body.source || 'preview'),
    plan: body.plan && typeof body.plan === 'object' ? body.plan : null,
  };
  res.setHeader('Cache-Control', 'no-store');
  res.json({ ok: true, receivedAt: latestJevRun.receivedAt });
});

app.get('/api/jev/latest', requireViewerAuth, (_req, res) => {
  res.setHeader('Cache-Control', 'no-store');
  res.json({ ok: true, latest: latestJevRun });
});

// Auto-Query Rotation Dashboard page (/auto)
app.get('/auto', (req, res) => {
  res.setHeader('Cache-Control', 'no-store');
  if (!getAuthenticatedViewer(req)) {
    return res.sendFile(path.join(config.publicDir, 'login.html'));
  }
  return res.sendFile(path.join(config.publicDir, 'auto.html'));
});

// API Cache stats & clear endpoints
app.get('/api/cache/stats', requireViewerAuth, (_req, res) => {
  res.setHeader('Cache-Control', 'no-store');
  res.json({ ok: true, cache: apiCache.getStats() });
});

app.post('/api/cache/clear', requireViewerAuth, (req, res) => {
  const ns = typeof req.body?.namespace === 'string' && req.body.namespace.trim() ? req.body.namespace.trim() : null;
  const removed = apiCache.clear(ns);
  res.setHeader('Cache-Control', 'no-store');
  res.json({ ok: true, removed, cache: apiCache.getStats() });
});

// Protected static assets for the authenticated display renderer
app.use(
  '/app',
  requireViewerAuth,
  express.static(path.join(config.publicDir, 'app'), {
    etag: true,
    maxAge: 0,
    setHeaders: (res) => {
      res.setHeader('Cache-Control', 'no-store, must-revalidate');
    },
  })
);

// Public icon for login screen
app.get('/favicon.svg', (_req, res) => {
  res.sendFile(path.join(config.publicDir, 'favicon.svg'));
});

const SERVER_BOOT_ID = crypto.randomBytes(6).toString('hex');

// Protected viewer REST API
app.get('/api/state', requireViewerAuth, (_req, res) => {
  res.setHeader('Cache-Control', 'no-store');
  res.json({ ...store.getPublicState(), serverBootId: SERVER_BOOT_ID });
});

app.get('/api/assets', requireViewerAuth, (_req, res) => {
  res.setHeader('Cache-Control', 'no-store');
  res.json({ assets: store.listAssets() });
});

// Global Settings + Tiles Manager API (viewer auth)
app.get('/api/settings', requireViewerAuth, (_req, res) => {
  res.setHeader('Cache-Control', 'no-store');
  const tiles = store.searchArtifacts({ limit: 300, includeDisabled: true });
  res.json({
    settings: store.getSettings(),
    theme: store.state.theme,
    apiKeys: getApiKeysStatus(),
    tiles,
  });
});

app.get('/api/settings/api-keys', requireViewerAuth, (_req, res) => {
  res.setHeader('Cache-Control', 'no-store');
  res.json({ ok: true, apiKeys: getApiKeysStatus() });
});

app.put('/api/settings/api-keys', requireViewerAuth, (req, res) => {
  const envVar = String(req.body?.envVar || '').trim();
  const value = req.body?.value ?? '';
  try {
    const apiKeys = setSavedApiKey(envVar, value);
    store.emit('broadcast', {
      type: 'settings:update',
      revision: store.state.revision,
      settings: store.getSettings(),
    });
    const tiles = store.searchArtifacts({ limit: 300, includeDisabled: true });
    res.json({ ok: true, apiKeys, tiles });
  } catch (err) {
    res.status(400).json({ ok: false, error: err?.message || 'Invalid API key' });
  }
});

app.put('/api/settings', requireViewerAuth, (req, res) => {
  const body = req.body || {};
  const settings = store.updateSettings({
    ...(body.disabledArtifacts !== undefined ? { disabledArtifacts: body.disabledArtifacts } : {}),
    ...(body.directorPrompt !== undefined ? { directorPrompt: body.directorPrompt } : {}),
    ...(body.voiceProfile !== undefined ? { voiceProfile: body.voiceProfile } : {}),
    thinkingOptions: body.thinkingOptions,
    ...(body.thinkingTile !== undefined ? { thinkingTile: body.thinkingTile } : {}),
    ...(body.tileCountMin !== undefined ? { tileCountMin: body.tileCountMin } : {}),
    ...(body.tileCountMax !== undefined ? { tileCountMax: body.tileCountMax } : {}),
  });
  let theme = store.state.theme;
  if (body.theme && typeof body.theme === 'object') {
    theme = store.setTheme(body.theme);
  }
  res.json({ ok: true, settings, thinkingTile: store.getThinkingTilePayload(), theme });
});

app.post('/api/settings/tiles/:slug/toggle', requireViewerAuth, (req, res) => {
  const slug = String(req.params.slug || '').trim();
  const enabled = req.body?.enabled;
  const settings = store.toggleArtifactEnabled(slug, enabled);
  res.json({ ok: true, slug, enabled: store.isArtifactEnabled(slug), settings });
});

app.get('/api/artifacts/:slug/code', requireViewerAuth, (req, res) => {
  res.setHeader('Cache-Control', 'no-store');
  const artifact = store.getArtifact(req.params.slug);
  if (!artifact) return res.status(404).json({ error: 'Artifact not found' });
  res.json({ ok: true, artifact });
});

app.delete('/api/artifacts/:slug', requireViewerAuth, (req, res) => {
  const slug = String(req.params.slug || '').trim();
  const meta = store.artifacts.get(slug);
  if (!meta) return res.status(404).json({ error: 'Artifact not found' });
  const source = meta.source || (meta.isSeeded || meta.seedHash ? 'builtin' : 'agent');
  if (source === 'builtin' && req.query.force !== '1') {
    return res.status(400).json({ error: 'Built-in tiles cannot be deleted — disable them instead.' });
  }
  const deleted = store.deleteArtifact(slug);
  // Also strip from disabledArtifacts if present
  const disabled = (store.getSettings().disabledArtifacts || []).filter((s) => s !== slug);
  store.updateSettings({ disabledArtifacts: disabled });
  res.json({ ok: true, deleted, slug });
});

// Director / Bot Briefing REST API (accessible via MCP Bearer token OR viewer session)
app.get('/api/director/briefing', (req, res) => {
  const authHeader = String(req.headers.authorization || '');
  const bearer = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';
  const hasMcp = bearer && bearer === config.authToken;
  if (!hasMcp && !getAuthenticatedViewer(req)) {
    return res.status(401).json({ error: 'Unauthorized' });
  }
  res.setHeader('Cache-Control', 'no-store');
  res.json({ ok: true, ...store.getDashboardBriefing() });
});

// Silent Text Query directly to Hermes Voice (updates TV tiles with NO Echo audio playback!)
// Long agent turns (media downloads, research) continue in the background even if the HTTP
// client disconnects or the Cloudflare Tunnel request times out. Clients can poll job status.
const ASK_JOBS_MAX = 30;
const ASK_HERMES_TIMEOUT_MS = Math.max(
  30000,
  Number.parseInt(process.env.HERMES_ASK_TIMEOUT_MS || String(20 * 60 * 1000), 10) || 20 * 60 * 1000
);
const ASK_SYNC_WAIT_MS = Math.max(
  1000,
  Math.min(80000, Number.parseInt(process.env.HERMES_ASK_SYNC_WAIT_MS || '45000', 10) || 45000)
);
const askJobs = new Map();

function trimAskJobs() {
  while (askJobs.size > ASK_JOBS_MAX) {
    const oldest = askJobs.keys().next().value;
    askJobs.delete(oldest);
  }
}

function publicAskJob(job) {
  return {
    ok: job.status !== 'error',
    id: job.id,
    jobId: job.id,
    query: job.query,
    status: job.status,
    pending: job.status === 'running',
    answer: job.answer,
    error: job.error,
    createdAt: job.createdAt,
    finishedAt: job.finishedAt,
    revision: job.revision,
    elapsedMs: Math.max(0, (job.finishedAt ? Date.parse(job.finishedAt) : Date.now()) - Date.parse(job.createdAt)),
  };
}

function startAskJob(query, settings, apiUrl, apiKey) {
  const id = crypto.randomBytes(9).toString('hex');
  const job = {
    id,
    query,
    status: 'running',
    answer: '',
    error: '',
    createdAt: new Date().toISOString(),
    finishedAt: null,
    revision: store.state.revision,
    promise: null,
  };
  askJobs.set(id, job);
  trimAskJobs();

  const splash = store.showThinkingScene();
  const profileNote = settings.voiceProfile ? `Active user profile: ${settings.voiceProfile}. ` : '';
  const promptAdjunct = settings.directorPrompt ? `Custom dashboard instruction: ${settings.directorPrompt}. ` : '';
  const silentPrompt =
    `[APP DASHBOARD QUERY — SILENT, ZERO AUDIO]\n` +
    `${profileNote}${promptAdjunct}` +
    `The user submitted this query from the TV dashboard app input. DO NOT broadcast on Echo Dots, DO NOT call assist_satellite, DO NOT send notifications, and DO NOT play any audio.\n` +
    `The shared TV board layout is designed automatically by JEV (hermes-display-director) and its tiles are populated from your answer by the display subagent. DO NOT call get_dashboard_briefing, set_panel, set_scene, or show_html to design a board yourself — unless the user is explicitly asking to clear the screen, change a theme/setting, or view/modify the auto-query schedule (use get_auto_query_schedule / manage_auto_query_schedule / run_auto_query_now), just answer the user's request directly and accurately using your research, media, and home tools.\n\n` +
    `User query: ${query}`;

  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), ASK_HERMES_TIMEOUT_MS);
  job.promise = (async () => {
    try {
      const r = await fetch(apiUrl, {
        method: 'POST',
        signal: ctrl.signal,
        headers: {
          Authorization: `Bearer ${apiKey}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          model: 'hermes-agent',
          messages: [{ role: 'user', content: silentPrompt }],
          user: `dash-silent-${settings.voiceProfile || 'default'}`,
        }),
      });
      const raw = await r.text();
      if (!r.ok) {
        throw new Error(`Hermes API HTTP ${r.status}: ${raw.slice(0, 240)}`);
      }
      try {
        const j = JSON.parse(raw);
        job.answer = String(j?.choices?.[0]?.message?.content || '').trim();
      } catch {
        job.answer = raw.slice(0, 500);
      }
      job.status = 'done';
    } catch (err) {
      job.status = 'error';
      job.error = err?.name === 'AbortError'
        ? `Hermes took too long to respond (timed out after ${Math.round(ASK_HERMES_TIMEOUT_MS / 1000)}s).`
        : (err?.message || 'Hermes request failed');
    } finally {
      clearTimeout(timer);
      job.finishedAt = new Date().toISOString();
      job.revision = store.state.revision;
      if (splash && store.state.scene.id === splash.id) store.restoreScene();
    }
  })();
  return job;
}

app.post('/api/ask-hermes', requireViewerAuth, async (req, res) => {
  const query = String(req.body?.query || '').trim();
  if (!query) return res.status(400).json({ error: 'Query is required.' });
  const apiUrl = String(process.env.HERMES_API_URL || 'http://host.docker.internal:8642/v1/chat/completions').trim();
  const apiKey = String(process.env.HERMES_API_KEY || '').trim();
  if (!apiKey) {
    return res.status(503).json({ error: 'HERMES_API_KEY is not configured in server environment.' });
  }
  const settings = store.getSettings();
  autoScheduler.recordUserActivity('ask-hermes');
  const job = startAskJob(query, settings, apiUrl, apiKey);
  const waitForCompletion = req.body?.async !== true && req.body?.wait !== false && req.query?.async !== '1';
  const pendingAnswer = 'Hermes is still working on this in the background. The TV board will update automatically when it finishes.';
  res.setHeader('Cache-Control', 'no-store');
  if (!waitForCompletion) {
    return res.status(202).json({ ...publicAskJob(job), pending: true, answer: '', jobId: job.id });
  }
  let waitTimer = null;
  const timedOut = await Promise.race([
    job.promise.then(() => false),
    new Promise((resolve) => {
      waitTimer = setTimeout(() => resolve(true), ASK_SYNC_WAIT_MS);
    }),
  ]);
  if (waitTimer) clearTimeout(waitTimer);
  if (job.status === 'done') {
    return res.json(publicAskJob(job));
  }
  if (job.status === 'error') {
    return res.status(502).json({ ...publicAskJob(job), ok: false, error: job.error });
  }
  // Still running: reply before proxy/Cloudflare idle limits and let the client poll by jobId.
  if (timedOut || job.status === 'running') {
    return res.status(202).json({ ...publicAskJob(job), pending: true, answer: pendingAnswer, jobId: job.id });
  }
  return res.json(publicAskJob(job));
});

app.get('/api/ask-hermes/jobs/:id', requireViewerAuth, (req, res) => {
  const job = askJobs.get(String(req.params.id || ''));
  res.setHeader('Cache-Control', 'no-store');
  if (!job) return res.status(404).json({ ok: false, error: 'Query job not found (it may have expired after a server restart).' });
  return res.json(publicAskJob(job));
});

app.get('/api/ask-hermes/latest', requireViewerAuth, (_req, res) => {
  const jobs = Array.from(askJobs.values());
  const latest = jobs.length ? jobs[jobs.length - 1] : null;
  res.setHeader('Cache-Control', 'no-store');
  return res.json({ ok: true, latest: latest ? publicAskJob(latest) : null });
});

// Server-side Auto-Query Idle Rotation Scheduler
const autoScheduler = new AutoQueryScheduler({
  dataDir: config.dataDir,
  getConnectedClients: () => countViewers(),
  isHermesJobRunning: () => Array.from(askJobs.values()).some((j) => j.status === 'running'),
  executeQuery: async (query) => {
    const apiUrl = String(process.env.HERMES_API_URL || 'http://host.docker.internal:8642/v1/chat/completions').trim();
    const apiKey = String(process.env.HERMES_API_KEY || '').trim();
    if (!apiKey) throw new Error('HERMES_API_KEY is not configured in server environment.');
    const job = startAskJob(query, store.getSettings(), apiUrl, apiKey);
    await job.promise;
    return publicAskJob(job);
  },
});
mcpHooks.autoScheduler = autoScheduler;

store.on('broadcast', (ev) => {
  if (ev?.type === 'scene:set' && !ev.scene?.transient) {
    const isThinking = ev.scene?.elements?.length === 1 && ev.scene.elements[0]?.props?.slot === 'thinking_boot';
    if (!isThinking && !autoScheduler.isAutoJobActive()) {
      autoScheduler.recordUserActivity('scene');
    }
  }
});

app.get('/api/auto-queries', requireViewerAuth, (_req, res) => {
  res.setHeader('Cache-Control', 'no-store');
  res.json({ ok: true, ...autoScheduler.getSnapshot(), cache: apiCache.getStats() });
});

app.put('/api/auto-queries/config', requireViewerAuth, (req, res) => {
  const snap = autoScheduler.updateConfig(req.body || {});
  res.setHeader('Cache-Control', 'no-store');
  res.json({ ok: true, ...snap, cache: apiCache.getStats() });
});

app.post('/api/auto-queries/items', requireViewerAuth, (req, res) => {
  try {
    const item = autoScheduler.addQuery(req.body || {});
    res.setHeader('Cache-Control', 'no-store');
    res.status(201).json({ ok: true, item, ...autoScheduler.getSnapshot() });
  } catch (err) {
    res.status(400).json({ ok: false, error: err.message });
  }
});

app.put('/api/auto-queries/items/:id', requireViewerAuth, (req, res) => {
  try {
    const item = autoScheduler.updateQuery(String(req.params.id || ''), req.body || {});
    if (!item) return res.status(404).json({ ok: false, error: 'Query not found.' });
    res.setHeader('Cache-Control', 'no-store');
    res.json({ ok: true, item, ...autoScheduler.getSnapshot() });
  } catch (err) {
    res.status(400).json({ ok: false, error: err.message });
  }
});

app.delete('/api/auto-queries/items/:id', requireViewerAuth, (req, res) => {
  const removed = autoScheduler.deleteQuery(String(req.params.id || ''));
  if (!removed) return res.status(404).json({ ok: false, error: 'Query not found.' });
  res.setHeader('Cache-Control', 'no-store');
  res.json({ ok: true, ...autoScheduler.getSnapshot() });
});

app.post('/api/auto-queries/run', requireViewerAuth, (req, res) => {
  const queryId = typeof req.body?.id === 'string' && req.body.id.trim() ? req.body.id.trim() : null;
  if (autoScheduler.isAutoJobActive() || Array.from(askJobs.values()).some((j) => j.status === 'running')) {
    return res.status(409).json({ ok: false, error: 'A Hermes query is already running.' });
  }
  const target = queryId
    ? autoScheduler.config.queries.find((q) => q.id === queryId)
    : autoScheduler.config.queries.find((q) => q.enabled);
  if (!target) return res.status(404).json({ ok: false, error: 'No enabled query found to run.' });
  // Run asynchronously so the UI immediately shows live running state
  autoScheduler.runQueryNow(queryId, 'manual-now').catch((err) => {
    console.warn('[auto-scheduler] manual run failed:', err.message);
  });
  res.setHeader('Cache-Control', 'no-store');
  return res.status(202).json({ ok: true, started: true, ...autoScheduler.getSnapshot() });
});

app.post('/api/auto-queries/reset-defaults', requireViewerAuth, (_req, res) => {
  const snap = autoScheduler.resetDefaults();
  res.setHeader('Cache-Control', 'no-store');
  res.json({ ok: true, ...snap });
});

// Protected media & uploaded assets (accessible via viewer session OR per-asset HMAC signature for sandboxed iframes)
app.get('/assets/:id', (req, res) => {
  const sig = typeof req.query?.s === 'string' ? req.query.s : '';
  if (!getAuthenticatedViewer(req) && !verifyAssetSig(req.params.id, sig)) {
    return res.status(401).json({ error: 'Unauthorized' });
  }
  const asset = store.getAsset(req.params.id);
  if (!asset) {
    return res.status(404).json({ error: 'Asset not found.' });
  }
  res.setHeader('Content-Type', asset.record.mimeType);
  res.setHeader('Cache-Control', 'private, max-age=3600');
  if (asset.record.mimeType.startsWith('image/')) {
    res.setHeader('Access-Control-Allow-Origin', '*');
    res.setHeader('Cross-Origin-Resource-Policy', 'cross-origin');
  }
  // Prevent uploaded HTML/SVG from executing scripts in the main origin if navigated directly
  if (
    asset.record.mimeType.includes('html') ||
    asset.record.mimeType.includes('svg')
  ) {
    res.setHeader('Content-Security-Policy', "sandbox; default-src 'none'; img-src 'self' data:; style-src 'unsafe-inline'");
  }
  return res.sendFile(asset.diskPath);
});

// Streamable HTTP MCP Endpoint (/mcp) — supports stateful sessions AND stateless single-shot requests
const mcpSessions = new Map();

app.all('/mcp', requireMcpAuth, async (req, res) => {
  try {
    const sessionId = req.headers['mcp-session-id'];

    if (req.method === 'POST') {
      if (sessionId && mcpSessions.has(sessionId)) {
        const entry = mcpSessions.get(sessionId);
        entry.lastSeen = Date.now();
        await entry.transport.handleRequest(req, res, req.body);
        return;
      }

      if (!sessionId && isInitializeRequest(req.body)) {
        const transport = new StreamableHTTPServerTransport({
          sessionIdGenerator: () => crypto.randomUUID(),
          onsessioninitialized: (sid) => {
            mcpSessions.set(sid, { transport, server, lastSeen: Date.now() });
          },
        });
        const server = createDisplayMcpServer(store, mcpHooks);
        transport.onclose = () => {
          if (transport.sessionId) mcpSessions.delete(transport.sessionId);
        };
        await server.connect(transport);
        await transport.handleRequest(req, res, req.body);
        return;
      }

      // Stateless fallback for clients that POST tool calls without an initialize session ID
      if (!sessionId) {
        const transport = new StreamableHTTPServerTransport({
          sessionIdGenerator: undefined,
        });
        const server = createDisplayMcpServer(store, mcpHooks);
        res.on('close', () => {
          transport.close().catch(() => {});
          server.close().catch(() => {});
        });
        await server.connect(transport);
        await transport.handleRequest(req, res, req.body);
        return;
      }

      return res.status(404).json({
        jsonrpc: '2.0',
        error: { code: -32000, message: 'MCP session not found or expired. Re-initialize.' },
        id: null,
      });
    }

    if (req.method === 'GET' || req.method === 'DELETE') {
      if (!sessionId || !mcpSessions.has(sessionId)) {
        return res.status(400).json({
          jsonrpc: '2.0',
          error: { code: -32000, message: 'Invalid or missing mcp-session-id header.' },
          id: null,
        });
      }
      const entry = mcpSessions.get(sessionId);
      entry.lastSeen = Date.now();
      await entry.transport.handleRequest(req, res);
      return;
    }

    return res.status(405).json({ error: 'Method not allowed' });
  } catch (err) {
    console.error('[mcp] Error handling request:', err);
    if (!res.headersSent) {
      res.status(500).json({
        jsonrpc: '2.0',
        error: { code: -32603, message: err.message || 'Internal MCP server error' },
        id: null,
      });
    }
  }
});

// Clean up idle MCP sessions every 10 minutes
setInterval(() => {
  const cutoff = Date.now() - 60 * 60 * 1000;
  for (const [sid, entry] of mcpSessions.entries()) {
    if (entry.lastSeen < cutoff) {
      entry.transport.close().catch(() => {});
      entry.server.close().catch(() => {});
      mcpSessions.delete(sid);
    }
  }
}, 10 * 60 * 1000).unref();

// HTTP + WebSocket Server
const httpServer = http.createServer(app);
const wss = new WebSocketServer({ noServer: true, maxPayload: 1024 * 1024 });

httpServer.on('upgrade', (req, socket, head) => {
  const pathname = new URL(req.url || '/', 'http://localhost').pathname;
  if (pathname !== '/ws') {
    socket.write('HTTP/1.1 404 Not Found\r\n\r\n');
    socket.destroy();
    return;
  }

  const auth = getAuthenticatedViewer(req);
  if (!auth) {
    socket.write('HTTP/1.1 401 Unauthorized\r\nWWW-Authenticate: Basic realm="Hermes Display"\r\n\r\n');
    socket.destroy();
    return;
  }

  wss.handleUpgrade(req, socket, head, (ws) => {
    ws.viewerAuth = auth;
    wss.emit('connection', ws, req);
  });
});

const broadcastJson = liveUpdates(store, wss.clients);
store.on('broadcast', event => {
  broadcastJson(event);
  if (event.type === 'scene:set' && store.connectedClients) {
    setImmediate(() => feedManager.resumeVisible());
  }
});

// Transport pongs alone also arrive from background tabs and headless captures.
function countViewers() {
  let count = 0;
  for (const client of wss.clients) {
    if (client.readyState === 1 && client.visibleUntil > Date.now()) count++;
  }
  if (count && !store.connectedClients) {
    setImmediate(() => {
      feedManager.resumeVisible();
      refreshQuotes(store).catch(() => {});
    });
  }
  store.connectedClients = count;
  return count;
}
setInterval(countViewers, 5000).unref();

wss.on('connection', (ws) => {
  ws.isAlive = true;
  countViewers();

  ws.on('pong', () => {
    ws.isAlive = true;
  });

  // Immediately hydrate connected display with authoritative state
  ws.send(
    JSON.stringify({
      type: 'state:full',
      state: { ...store.getPublicState(), serverBootId: SERVER_BOOT_ID },
    })
  );

  ws.on('message', (raw) => {
    try {
      const msg = JSON.parse(raw.toString('utf8'));
      if (msg?.type === 'viewer') {
        const resume = ws.deltas && ws.visibleUntil <= Date.now() && msg.visible === true;
        ws.deltas = msg.deltas === true;
        ws.visibleUntil = msg.visible === true ? Date.now() + 30000 : 0;
        countViewers();
        if (resume) ws.send(JSON.stringify({ type: 'state:full', state: { ...store.getPublicState(), serverBootId: SERVER_BOOT_ID } }));
      } else if (msg && msg.type === 'ping') {
        ws.send(JSON.stringify({ type: 'pong', serverTime: new Date().toISOString() }));
      } else if (msg && msg.type === 'state:request') {
        ws.send(JSON.stringify({ type: 'state:full', state: store.getPublicState() }));
      }
    } catch {
      // ignore malformed client messages
    }
  });

  ws.on('close', () => {
    countViewers();
  });
});

// Keepalive heartbeat for WebSockets (critical for Cloudflare Tunnel idle timeout!)
setInterval(() => {
  for (const ws of wss.clients) {
    if (!ws.isAlive) {
      ws.terminate();
      continue;
    }
    ws.isAlive = false;
    try {
      ws.ping();
    } catch {
      ws.terminate();
    }
  }
  countViewers();
}, 25000).unref();

httpServer.listen(config.port, config.host, () => {
  autoScheduler.start();
  console.log(
    `[hermes-display] Listening on http://${config.host}:${config.port} (public: ${config.publicUrl}, users: ${config.viewerUsers.size})`
  );
});
