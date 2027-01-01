import crypto from 'node:crypto';
import { config } from './config.js';

export function timingSafeEqualStr(a, b) {
  if (typeof a !== 'string' || typeof b !== 'string') return false;
  const bufA = Buffer.from(a, 'utf8');
  const bufB = Buffer.from(b, 'utf8');
  if (bufA.length !== bufB.length) {
    crypto.timingSafeEqual(bufA, bufA);
    return false;
  }
  return crypto.timingSafeEqual(bufA, bufB);
}

export function hashPassword(password) {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(password, salt, 32).toString('hex');
  return `scrypt:${salt}:${derived}`;
}

export function verifyStoredSecret(stored, password) {
  if (typeof stored !== 'string' || typeof password !== 'string') return false;
  if (stored.startsWith('scrypt:')) {
    const parts = stored.split(':');
    if (parts.length !== 3) return false;
    const [, salt, expectedHex] = parts;
    const derivedHex = crypto.scryptSync(password, salt, 32).toString('hex');
    return timingSafeEqualStr(derivedHex, expectedHex);
  }
  return timingSafeEqualStr(stored, password);
}

export function verifyViewerCredentials(username, password) {
  if (typeof username !== 'string' || typeof password !== 'string') return null;
  const normalized = username.trim().toLowerCase();
  if (!normalized) return null;
  const stored = config.viewerUsers.get(normalized);
  if (!stored) {
    // Burn comparable work to resist username enumeration
    crypto.scryptSync(password, 'hermes-dummy-salt', 32);
    return null;
  }
  return verifyStoredSecret(stored, password) ? normalized : null;
}

export function extractBearerToken(req) {
  const header = req.headers?.authorization || req.headers?.Authorization;
  if (!header || typeof header !== 'string') return null;
  const match = header.match(/^Bearer\s+(.+)$/i);
  return match ? match[1].trim() : null;
}

export function extractBasicCredentials(req) {
  const header = req.headers?.authorization || req.headers?.Authorization;
  if (!header || typeof header !== 'string') return null;
  const match = header.match(/^Basic\s+(.+)$/i);
  if (!match) return null;
  try {
    const decoded = Buffer.from(match[1].trim(), 'base64').toString('utf8');
    const idx = decoded.indexOf(':');
    if (idx <= 0) return null;
    return { username: decoded.slice(0, idx), password: decoded.slice(idx + 1) };
  } catch {
    return null;
  }
}

export function parseCookies(cookieHeader) {
  const out = {};
  if (!cookieHeader || typeof cookieHeader !== 'string') return out;
  for (const part of cookieHeader.split(';')) {
    const idx = part.indexOf('=');
    if (idx <= 0) continue;
    const key = part.slice(0, idx).trim();
    const val = part.slice(idx + 1).trim();
    try {
      out[key] = decodeURIComponent(val);
    } catch {
      out[key] = val;
    }
  }
  return out;
}

export function verifyBearerToken(token) {
  if (!token) return false;
  return timingSafeEqualStr(token, config.authToken);
}

export function signAssetId(id) {
  return crypto
    .createHmac('sha256', config.sessionKey)
    .update(`asset:${String(id || '')}`)
    .digest('base64url')
    .slice(0, 24);
}

export function verifyAssetSig(id, sig) {
  if (!id || !sig || typeof sig !== 'string') return false;
  return timingSafeEqualStr(sig, signAssetId(id));
}

export function createSessionValue(username) {
  const issuedAt = Math.floor(Date.now() / 1000);
  const nonce = crypto.randomBytes(16).toString('hex');
  const userB64 = Buffer.from(String(username || 'viewer'), 'utf8').toString('base64url');
  const payload = `${issuedAt}.${userB64}.${nonce}`;
  const sig = crypto
    .createHmac('sha256', config.sessionKey)
    .update(payload)
    .digest('base64url');
  return `${payload}.${sig}`;
}

export function verifySessionValue(value) {
  if (!value || typeof value !== 'string') return null;
  const parts = value.split('.');
  if (parts.length !== 4) return null;
  const [issuedStr, userB64, nonce, sig] = parts;
  const issuedAt = Number.parseInt(issuedStr, 10);
  if (!Number.isFinite(issuedAt) || !userB64 || !nonce || !sig) return null;
  const now = Math.floor(Date.now() / 1000);
  if (issuedAt > now + 300 || now - issuedAt > config.sessionMaxAgeSeconds) {
    return null;
  }
  const payload = `${issuedStr}.${userB64}.${nonce}`;
  const expected = crypto
    .createHmac('sha256', config.sessionKey)
    .update(payload)
    .digest('base64url');
  if (!timingSafeEqualStr(sig, expected)) return null;
  try {
    const username = Buffer.from(userB64, 'base64url').toString('utf8');
    if (!config.viewerUsers.has(username)) return null;
    return username;
  } catch {
    return null;
  }
}

export function isRequestSecure(req) {
  const proto = (req.headers?.['x-forwarded-proto'] || '').toString().toLowerCase();
  return req.secure === true || proto.includes('https');
}

export function formatSessionCookie(req, value, maxAgeSeconds = config.sessionMaxAgeSeconds) {
  const attrs = [
    `${config.sessionCookieName}=${encodeURIComponent(value)}`,
    'Path=/',
    'HttpOnly',
    'SameSite=Lax',
    `Max-Age=${maxAgeSeconds}`,
  ];
  if (isRequestSecure(req)) {
    attrs.push('Secure');
  }
  return attrs.join('; ');
}

/**
 * Authenticates a viewer request via:
 * 1. HttpOnly session cookie (browser login or native app session)
 * 2. X-Session-Token header (native Android app)
 * 3. HTTP Basic Auth (username:password)
 * 4. MCP Bearer token (allows Hermes/automation tools to inspect assets/state if needed)
 */
export function getAuthenticatedViewer(req) {
  const cookies = parseCookies(req.headers?.cookie);
  const cookieUser = verifySessionValue(cookies[config.sessionCookieName]);
  if (cookieUser) return { user: cookieUser, method: 'cookie' };

  const headerSession = req.headers?.['x-session-token'];
  if (typeof headerSession === 'string') {
    const sessionUser = verifySessionValue(headerSession.trim());
    if (sessionUser) return { user: sessionUser, method: 'session-header' };
  }

  const basic = extractBasicCredentials(req);
  if (basic) {
    const basicUser = verifyViewerCredentials(basic.username, basic.password);
    if (basicUser) return { user: basicUser, method: 'basic' };
  }

  const bearer = extractBearerToken(req);
  if (bearer && verifyBearerToken(bearer)) {
    return { user: 'hermes-mcp', method: 'bearer' };
  }

  return null;
}

export function isViewerAuthenticated(req) {
  return getAuthenticatedViewer(req) !== null;
}

export function requireMcpAuth(req, res, next) {
  const bearer = extractBearerToken(req);
  if (!verifyBearerToken(bearer)) {
    res.setHeader('WWW-Authenticate', 'Bearer realm="Hermes Display MCP"');
    return res.status(401).json({
      jsonrpc: '2.0',
      error: { code: -32001, message: 'Unauthorized: valid Bearer token required.' },
      id: null,
    });
  }
  return next();
}

export function requireViewerAuth(req, res, next) {
  const auth = getAuthenticatedViewer(req);
  if (!auth) {
    res.setHeader('WWW-Authenticate', 'Basic realm="Hermes Display"');
    return res.status(401).json({ error: 'Unauthorized: valid username/password or session required.' });
  }
  req.viewerAuth = auth;
  return next();
}
