// Hermes Display Quick Ask — background service worker.
// Submits silent queries as resumable server-side jobs so long Hermes tasks keep
// running even when the popup closes or the MV3 service worker is suspended.

const DEFAULT_TIMEOUT_MS = 100000;

function normalizeBaseUrl(raw) {
  let s = String(raw || '').trim();
  if (!s) return '';
  if (!/^https?:\/\//i.test(s)) s = 'https://' + s;
  return s.replace(/\/+$/, '');
}

function toBase64(text) {
  const bytes = new TextEncoder().encode(text);
  let binary = '';
  for (const b of bytes) binary += String.fromCharCode(b);
  return btoa(binary);
}

function buildHeaders(config) {
  const headers = { Accept: 'application/json' };
  const token = String(config.token || '').trim();
  const username = String(config.username || '').trim() || 'admin';
  const password = String(config.password || '');
  if (token) {
    // Session tokens issued by /auth/login have four dot-separated parts and are
    // accepted via X-Session-Token. Anything else is treated as the MCP bearer token.
    if (token.split('.').length === 4) headers['X-Session-Token'] = token;
    else headers.Authorization = `Bearer ${token}`;
  } else if (username || password) {
    headers.Authorization = `Basic ${toBase64(`${username}:${password}`)}`;
  }
  return headers;
}

async function hermesFetch(config, path, init = {}) {
  const baseUrl = normalizeBaseUrl(config?.url);
  if (!baseUrl) {
    return { ok: false, error: 'No server URL configured. Click Settings to add it.' };
  }
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), Number(config.timeoutMs) || DEFAULT_TIMEOUT_MS);
  try {
    const response = await fetch(baseUrl + path, {
      ...init,
      signal: controller.signal,
      headers: {
        ...buildHeaders(config),
        ...(init.headers || {}),
      },
    });
    const text = await response.text();
    let data = null;
    try { data = JSON.parse(text); } catch { data = null; }
    return { ok: response.ok, status: response.status, data, text };
  } catch (err) {
    if (err?.name === 'AbortError') {
      return { ok: false, error: 'Hermes took too long to respond (timed out).' };
    }
    return { ok: false, error: err?.message || 'Network error while contacting Hermes Display.' };
  } finally {
    clearTimeout(timeout);
  }
}

async function testConnection(config) {
  const result = await hermesFetch(config, '/auth/status');
  if (!result.ok) {
    if (result.status === 401) return { ok: false, error: 'Authentication failed. Check username/password or token.' };
    return { ok: false, error: result.data?.error || result.error || `HTTP ${result.status || 'error'}` };
  }
  const auth = result.data || {};
  if (!auth.authenticated) {
    return { ok: false, error: 'Authentication failed. Check username/password or token.' };
  }
  return { ok: true, user: auth.user || 'viewer', method: auth.method || '' };
}

async function startAsk(config, query) {
  const q = String(query || '').trim();
  if (!q) return { ok: false, error: 'Type a question first.' };
  const result = await hermesFetch(config, '/api/ask-hermes', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ query: q, async: true }),
  });
  if (!result.ok) {
    if (result.status === 401) {
      return { ok: false, error: 'Authentication failed. Open Settings and check your password or token.' };
    }
    return { ok: false, error: result.data?.error || result.error || `HTTP ${result.status || 'error'}` };
  }
  const data = result.data || {};
  if (data.ok === false) {
    return { ok: false, error: data.error || 'Hermes returned an error.' };
  }
  const jobId = String(data.jobId || data.id || '');
  if (data.status === 'done') {
    return {
      ok: true,
      done: true,
      status: 'done',
      answer: String(data.answer || '').trim() || '(Hermes replied without text)',
      revision: data.revision ?? null,
      query: q,
      jobId: jobId || null,
    };
  }
  if (!jobId) {
    return { ok: false, error: 'Server accepted the query but did not return a job id.' };
  }
  return {
    ok: true,
    pending: true,
    status: data.status || 'running',
    jobId,
    query: q,
    revision: data.revision ?? null,
    startedAt: Date.now(),
  };
}

async function pollAsk(config, jobId) {
  const id = String(jobId || '').trim();
  if (!id) return { ok: false, done: true, status: 'error', error: 'Missing job id.' };
  const result = await hermesFetch(config, `/api/ask-hermes/jobs/${encodeURIComponent(id)}`, { method: 'GET' });
  if (!result.ok) {
    const status = result.status || 0;
    return {
      ok: false,
      done: status === 404 || status === 401 || status === 403,
      status: status || 'network',
      error: result.data?.error || result.error || `HTTP ${status || 'error'}`,
    };
  }
  const data = result.data || {};
  if (data.status === 'done') {
    return {
      ok: true,
      done: true,
      status: 'done',
      answer: String(data.answer || '').trim() || '(Hermes replied without text)',
      revision: data.revision ?? null,
      query: data.query || '',
      jobId: id,
    };
  }
  if (data.status === 'error') {
    return {
      ok: false,
      done: true,
      status: 'error',
      error: data.error || 'Hermes returned an error.',
      jobId: id,
    };
  }
  return {
    ok: true,
    pending: true,
    status: data.status || 'running',
    query: data.query || '',
    revision: data.revision ?? null,
    jobId: id,
  };
}

chrome.runtime.onMessage.addListener((message, _sender, sendResponse) => {
  if (!message || typeof message !== 'object') return false;
  if (message.type === 'HERMES_TEST') {
    chrome.storage.local.get(['hermesDisplayConfig']).then((stored) => {
      const config = message.config || stored.hermesDisplayConfig || {};
      testConnection(config).then(sendResponse);
    });
    return true;
  }
  if (message.type === 'HERMES_ASK') {
    chrome.storage.local.get(['hermesDisplayConfig']).then((stored) => {
      const config = message.config || stored.hermesDisplayConfig || {};
      startAsk(config, message.query).then(sendResponse);
    });
    return true;
  }
  if (message.type === 'HERMES_POLL') {
    chrome.storage.local.get(['hermesDisplayConfig']).then((stored) => {
      const config = message.config || stored.hermesDisplayConfig || {};
      pollAsk(config, message.jobId).then(sendResponse);
    });
    return true;
  }
  return false;
});
