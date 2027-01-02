// Hermes Display Quick Ask — background service worker.
// Sends silent queries to the same /api/ask-hermes endpoint used by the website's Ask button.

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
  if (!auth.authenticated) return { ok: false, error: 'Authentication failed. Check username/password or token.' };
  return { ok: true, user: auth.user || 'viewer', method: auth.method || '' };
}

async function askHermes(config, query) {
  const q = String(query || '').trim();
  if (!q) return { ok: false, error: 'Type a question first.' };
  const result = await hermesFetch(config, '/api/ask-hermes', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ query: q }),
  });
  if (!result.ok) {
    if (result.status === 401) {
      return { ok: false, error: 'Authentication failed. Open Settings and check your password or token.' };
    }
    return { ok: false, error: result.data?.error || result.error || `HTTP ${result.status || 'error'}` };
  }
  if (result.data?.ok === false) {
    return { ok: false, error: result.data.error || 'Hermes returned an error.' };
  }
  return {
    ok: true,
    answer: String(result.data?.answer || '').trim() || '(Hermes replied without text)',
    revision: result.data?.revision ?? null,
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
      const config = stored.hermesDisplayConfig || {};
      askHermes(config, message.query).then(sendResponse);
    });
    return true;
  }
  return false;
});
