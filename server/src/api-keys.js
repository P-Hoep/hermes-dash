import fs from 'node:fs';
import path from 'node:path';
import { config } from './config.js';

/**
 * Registry of optional external API keys that unlock specific auto-* Live Tiles.
 * Any tile listed here is automatically DISABLED until its required key is set
 * (either via Docker/host environment variables or saved through the Settings -> API Keys UI).
 */
export const API_KEY_CATALOG = [
  {
    envVar: 'FINNHUB_API_KEY',
    label: 'Finnhub API Key',
    hint: 'US stock quotes from finnhub.io.',
    tiles: ['auto-stock-tile'],
  },
  {
    envVar: 'GIPHY_API_KEY',
    label: 'Giphy API Key',
    hint: 'Free key at developers.giphy.com — unlocks animated GIF Live Tiles.',
    tiles: ['auto-gif-tile'],
  },
  {
    envVar: 'PIXABAY_API_KEY',
    label: 'Pixabay API Key',
    hint: 'Free key at pixabay.com/api/docs — unlocks looping HD Video & ASCII Photo Live Tiles (and boosts Photo tiles).',
    tiles: ['auto-video-tile', 'auto-ascii-photo-tile'],
  },
  {
    envVar: 'UNSPLASH_ACCESS_KEY',
    label: 'Unsplash Access Key',
    hint: 'Optional photo API key at unsplash.com/developers — unlocks ASCII Photo Live Tiles & high-res photo search.',
    tiles: ['auto-ascii-photo-tile'],
  },
  {
    envVar: 'PEXELS_API_KEY',
    label: 'Pexels API Key',
    hint: 'Optional photo API key at pexels.com/api — unlocks ASCII Photo Live Tiles & high-res photo search.',
    tiles: ['auto-ascii-photo-tile'],
  },
  {
    envVar: 'TMDB_API_KEY',
    label: 'TMDB API Key',
    hint: 'Free key at themoviedb.org/settings/api — unlocks Movie, TV Show & Actor Live Tiles.',
    tiles: ['auto-movie-tile'],
  },
  {
    envVar: 'YOUTUBE_API_KEY',
    label: 'YouTube Data API v3 Key',
    hint: 'Google Cloud Console YouTube Data API v3 — unlocks YouTube Discovery Live Tiles.',
    tiles: ['auto-youtube-tile'],
  },
  {
    envVar: 'GEMINI_API_KEY',
    label: 'Google Gemini Image API Key',
    hint: 'Google AI Studio / Vertex Express key — unlocks AI Image Generation Live Tiles.',
    tiles: ['auto-imagine-tile'],
  },
  {
    envVar: 'NASA_API_KEY',
    label: 'NASA Open API Key',
    hint: 'Free key at api.nasa.gov — unlocks NASA APOD, Mars Rover & Asteroid Live Tiles.',
    tiles: ['auto-nasa-tile'],
  },
  {
    envVar: 'OPENCODE_GO_API_KEY',
    label: 'OpenCode Go / DeepSeek API Key',
    hint: 'Powers AI Text Prompt Live Tiles (and enhances Firecrawl Website Summaries).',
    tiles: ['auto-llm-tile'],
  },
  {
    envVar: 'FIRECRAWL_MCP_TOKEN',
    label: 'Firecrawl MCP Token',
    hint: 'Bearer token for your Firecrawl MCP server — unlocks Firecrawl Website Summary Live Tiles.',
    tiles: ['auto-firecrawl-tile'],
  },
];

const KEY_BY_ENV = new Map(API_KEY_CATALOG.map((k) => [k.envVar, k]));
const REQUIRED_KEYS_BY_TILE = new Map();
for (const entry of API_KEY_CATALOG) {
  for (const slug of entry.tiles) {
    if (!REQUIRED_KEYS_BY_TILE.has(slug)) REQUIRED_KEYS_BY_TILE.set(slug, []);
    REQUIRED_KEYS_BY_TILE.get(slug).push(entry);
  }
}

const KEYS_FILE = path.join(config.dataDir, 'api-keys.json');
// Capture initial env-provided values before overlaying Settings-saved keys
const INITIAL_ENV_KEYS = new Map();
for (const entry of API_KEY_CATALOG) {
  const val = String(process.env[entry.envVar] || '').trim();
  if (val) INITIAL_ENV_KEYS.set(entry.envVar, val);
}

let savedKeys = {};

function maskKey(val) {
  const s = String(val || '').trim();
  if (!s) return '';
  if (s.length <= 6) return '••••';
  return `••••${s.slice(-4)}`;
}

export function loadSavedApiKeys() {
  savedKeys = {};
  try {
    if (fs.existsSync(KEYS_FILE)) {
      const parsed = JSON.parse(fs.readFileSync(KEYS_FILE, 'utf8'));
      if (parsed && typeof parsed === 'object') {
        for (const [k, v] of Object.entries(parsed)) {
          if (KEY_BY_ENV.has(k) && typeof v === 'string' && v.trim()) {
            savedKeys[k] = v.trim();
            process.env[k] = v.trim();
          }
        }
      }
    }
  } catch {
    // ignore corrupt/missing file
  }
}

function persistSavedApiKeys() {
  fs.mkdirSync(path.dirname(KEYS_FILE), { recursive: true });
  const tmp = `${KEYS_FILE}.tmp`;
  fs.writeFileSync(tmp, JSON.stringify(savedKeys, null, 2), { mode: 0o600 });
  fs.renameSync(tmp, KEYS_FILE);
  try {
    fs.chmodSync(KEYS_FILE, 0o600);
  } catch {
    // ignore on platforms without chmod
  }
}

export function setSavedApiKey(envVar, value) {
  const key = String(envVar || '').trim();
  if (!KEY_BY_ENV.has(key)) {
    throw new Error(`Unsupported API key "${key}".`);
  }
  const clean = String(value ?? '').trim();
  if (clean) {
    savedKeys[key] = clean;
    process.env[key] = clean;
  } else {
    delete savedKeys[key];
    if (INITIAL_ENV_KEYS.has(key)) {
      process.env[key] = INITIAL_ENV_KEYS.get(key);
    } else {
      delete process.env[key];
    }
  }
  persistSavedApiKeys();
  return getApiKeysStatus();
}

export function isKeyConfigured(envVar) {
  return Boolean(String(process.env[envVar] || '').trim());
}

// Tiles unlocked when ANY ONE of their listed keys is configured (rather than requiring all of them)
const ANY_KEY_TILES = new Set(['auto-ascii-photo-tile']);

export function getMissingKeysForTile(slug) {
  const key = String(slug || '');
  const reqs = REQUIRED_KEYS_BY_TILE.get(key) || [];
  if (ANY_KEY_TILES.has(key) && reqs.some((entry) => isKeyConfigured(entry.envVar))) {
    return [];
  }
  return reqs
    .filter((entry) => !isKeyConfigured(entry.envVar))
    .map((entry) => ({ envVar: entry.envVar, label: entry.label }));
}

export function getRequiredKeysForTile(slug) {
  const reqs = REQUIRED_KEYS_BY_TILE.get(String(slug || '')) || [];
  return reqs.map((entry) => ({
    envVar: entry.envVar,
    label: entry.label,
    configured: isKeyConfigured(entry.envVar),
  }));
}

export function getApiKeysStatus() {
  return API_KEY_CATALOG.map((entry) => {
    const activeVal = String(process.env[entry.envVar] || '').trim();
    const fromSettings = Boolean(savedKeys[entry.envVar]);
    const fromEnv = INITIAL_ENV_KEYS.has(entry.envVar);
    return {
      envVar: entry.envVar,
      label: entry.label,
      hint: entry.hint,
      tiles: entry.tiles,
      configured: Boolean(activeVal),
      source: fromSettings ? 'settings' : fromEnv ? 'env' : 'none',
      masked: activeVal ? maskKey(activeVal) : '',
    };
  });
}

// Hydrate process.env on module load
loadSavedApiKeys();
