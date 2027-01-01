import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

function loadAuthToken() {
  const tokenFile = process.env.AUTH_TOKEN_FILE;
  if (tokenFile && fs.existsSync(tokenFile)) {
    const raw = fs.readFileSync(tokenFile, 'utf8').trim();
    if (raw) return raw;
  }
  const envToken = (process.env.AUTH_TOKEN || '').trim();
  if (envToken) return envToken;
  throw new Error(
    'Missing MCP authentication token: set AUTH_TOKEN_FILE or AUTH_TOKEN environment variable.'
  );
}

/**
 * Loads viewer users from VIEWER_USERS_FILE (JSON map of username -> "scrypt:<saltHex>:<hashHex>" or plaintext)
 * or VIEWER_USERS env ("user1:pass1,user2:pass2").
 */
function loadViewerUsers() {
  const users = new Map();
  const usersFile = process.env.VIEWER_USERS_FILE;
  if (usersFile && fs.existsSync(usersFile)) {
    const raw = fs.readFileSync(usersFile, 'utf8').trim();
    if (raw.startsWith('{')) {
      const parsed = JSON.parse(raw);
      for (const [username, secret] of Object.entries(parsed)) {
        if (username && typeof secret === 'string' && secret.length > 0) {
          users.set(username.trim().toLowerCase(), secret);
        }
      }
    } else {
      for (const line of raw.split(/\r?\n/)) {
        const trimmed = line.trim();
        if (!trimmed || trimmed.startsWith('#')) continue;
        const idx = trimmed.indexOf(':');
        if (idx > 0) {
          users.set(trimmed.slice(0, idx).trim().toLowerCase(), trimmed.slice(idx + 1));
        }
      }
    }
  }
  const envUsers = (process.env.VIEWER_USERS || '').trim();
  if (envUsers) {
    for (const pair of envUsers.split(',')) {
      const idx = pair.indexOf(':');
      if (idx > 0) {
        users.set(pair.slice(0, idx).trim().toLowerCase(), pair.slice(idx + 1));
      }
    }
  }
  return users;
}

const authToken = loadAuthToken();
const viewerUsers = loadViewerUsers();

if (viewerUsers.size === 0) {
  throw new Error(
    'Missing viewer credentials: set VIEWER_USERS_FILE or VIEWER_USERS environment variable.'
  );
}

const sessionKey = crypto
  .createHash('sha256')
  .update(`hermes-display-session-v2:${process.env.SESSION_SECRET || ''}:${authToken}`)
  .digest();

const dataDir = path.resolve(process.env.DATA_DIR || path.join(__dirname, '..', 'data'));
const assetsDir = path.join(dataDir, 'assets');
const artifactsDir = path.join(dataDir, 'artifacts');
fs.mkdirSync(assetsDir, { recursive: true });
fs.mkdirSync(artifactsDir, { recursive: true });

export const config = {
  port: Number.parseInt(process.env.PORT || '8460', 10),
  host: process.env.HOST || '0.0.0.0',
  publicUrl: (process.env.PUBLIC_URL || 'http://localhost:8460').replace(/\/+$/, ''),
  dataDir,
  assetsDir,
  stateFile: path.join(dataDir, 'state.json'),
  assetsIndexFile: path.join(dataDir, 'assets-index.json'),
  artifactsDir: path.join(dataDir, 'artifacts'),
  artifactsIndexFile: path.join(dataDir, 'artifacts-index.json'),
  seedArtifactsDir: path.join(__dirname, '..', 'seed-artifacts'),
  publicDir: path.join(__dirname, '..', 'public'),
  authToken,
  viewerUsers,
  sessionKey,
  sessionCookieName: 'hermes_dash_session',
  sessionMaxAgeSeconds: Number.parseInt(
    process.env.SESSION_MAX_AGE_SECONDS || String(60 * 60 * 24 * 90),
    10
  ),
  maxUploadBytes: Number.parseInt(process.env.MAX_UPLOAD_BYTES || String(50 * 1024 * 1024), 10),
  chromiumPath: process.env.CHROMIUM_PATH || '',
  searxngUrl: (process.env.SEARXNG_URL || '').replace(/\/+$/, ''),
  defaultTimezone: process.env.DEFAULT_TIMEZONE || 'America/Chicago',
  allowPrivateUrls: process.env.ALLOW_PRIVATE_URLS === 'true',
};
