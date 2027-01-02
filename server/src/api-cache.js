// Hermes Display — Shared In-Memory TTL + LRU + In-Flight Coalescing API Cache
// Protects upstream free & keyed APIs (Open-Meteo, Nominatim, OpenSky, GitHub, CoinGecko,
// Wikipedia, TMDB, YouTube, Pixabay, NASA, ESPN, Reddit, AIC/Met, etc.) from redundant hits
// when boards refresh, auto-query rotations cycle, or parallel subagents request the same data.

const MAX_ENTRIES = 500;

class ApiCache {
  constructor() {
    this.store = new Map(); // key -> { value, expiresAt, createdAt, namespace, ttlMs, hits }
    this.inFlight = new Map(); // key -> Promise
    this.stats = {
      hits: 0,
      misses: 0,
      coalesced: 0,
      errors: 0,
      evictions: 0,
    };
  }

  _makeKey(namespace, rawKey) {
    const ns = String(namespace || 'default').trim().toLowerCase();
    const k = typeof rawKey === 'string'
      ? rawKey.trim().toLowerCase()
      : JSON.stringify(rawKey ?? '');
    return `${ns}:${k}`;
  }

  _clone(val) {
    if (val === null || val === undefined || typeof val !== 'object') return val;
    try {
      return structuredClone(val);
    } catch {
      return JSON.parse(JSON.stringify(val));
    }
  }

  _isCacheable(val, allowEmpty) {
    if (val === null || val === undefined) return false;
    if (allowEmpty) return true;
    if (Array.isArray(val)) return val.length > 0;
    if (typeof val === 'object') {
      if (val.error) return false;
      return Object.keys(val).length > 0;
    }
    return true;
  }

  _pruneExpired(now = Date.now()) {
    for (const [k, entry] of this.store.entries()) {
      if (entry.expiresAt <= now) {
        this.store.delete(k);
      }
    }
  }

  _evictIfNeeded() {
    if (this.store.size <= MAX_ENTRIES) return;
    this._pruneExpired();
    while (this.store.size > MAX_ENTRIES) {
      const oldestKey = this.store.keys().next().value;
      if (oldestKey === undefined) break;
      this.store.delete(oldestKey);
      this.stats.evictions += 1;
    }
  }

  async wrap(namespace, rawKey, ttlMs, fetcher, { allowEmpty = false } = {}) {
    const ttl = Math.max(0, Number(ttlMs) || 0);
    if (ttl <= 0) return fetcher();

    const fullKey = this._makeKey(namespace, rawKey);
    const now = Date.now();
    const existing = this.store.get(fullKey);
    if (existing && existing.expiresAt > now) {
      // Refresh LRU position
      this.store.delete(fullKey);
      existing.hits += 1;
      this.store.set(fullKey, existing);
      this.stats.hits += 1;
      return this._clone(existing.value);
    }
    if (existing) {
      this.store.delete(fullKey);
    }

    if (this.inFlight.has(fullKey)) {
      this.stats.coalesced += 1;
      const val = await this.inFlight.get(fullKey);
      return this._clone(val);
    }

    this.stats.misses += 1;
    const p = (async () => {
      try {
        const result = await fetcher();
        if (this._isCacheable(result, allowEmpty)) {
          this.store.set(fullKey, {
            value: this._clone(result),
            expiresAt: Date.now() + ttl,
            createdAt: Date.now(),
            namespace: String(namespace || 'default'),
            ttlMs: ttl,
            hits: 0,
          });
          this._evictIfNeeded();
        }
        return result;
      } catch (err) {
        this.stats.errors += 1;
        throw err;
      } finally {
        this.inFlight.delete(fullKey);
      }
    })();

    this.inFlight.set(fullKey, p);
    const val = await p;
    return this._clone(val);
  }

  clear(namespace = null) {
    if (!namespace) {
      const removed = this.store.size;
      this.store.clear();
      return removed;
    }
    const prefix = `${String(namespace).trim().toLowerCase()}:`;
    let removed = 0;
    for (const k of this.store.keys()) {
      if (k.startsWith(prefix)) {
        this.store.delete(k);
        removed += 1;
      }
    }
    return removed;
  }

  getStats() {
    this._pruneExpired();
    const byNamespace = {};
    for (const entry of this.store.values()) {
      const ns = entry.namespace;
      if (!byNamespace[ns]) byNamespace[ns] = { entries: 0, hits: 0, ttlSec: Math.round(entry.ttlMs / 1000) };
      byNamespace[ns].entries += 1;
      byNamespace[ns].hits += entry.hits;
    }
    const totalLookups = this.stats.hits + this.stats.misses + this.stats.coalesced;
    return {
      ...this.stats,
      entries: this.store.size,
      inFlight: this.inFlight.size,
      hitRatePct: totalLookups > 0 ? Math.round(((this.stats.hits + this.stats.coalesced) / totalLookups) * 100) : 0,
      byNamespace,
    };
  }
}

export const apiCache = new ApiCache();

// Sensible per-endpoint TTLs (in milliseconds)
export const CACHE_TTL = {
  GEOCODE: 24 * 60 * 60 * 1000,       // 24h — Nominatim city/address coordinates
  COUNTRY: 24 * 60 * 60 * 1000,       // 24h — country metadata & flags
  WORD: 24 * 60 * 60 * 1000,          // 24h — dictionary definitions
  POKEMON: 24 * 60 * 60 * 1000,       // 24h — PokéAPI
  BOOK: 12 * 60 * 60 * 1000,          // 12h — OpenLibrary
  WIKI: 6 * 60 * 60 * 1000,           // 6h  — Wikipedia summaries
  MOVIE: 6 * 60 * 60 * 1000,          // 6h  — TMDB movies & people
  NASA_DAILY: 6 * 60 * 60 * 1000,     // 6h  — APOD / NEO
  NASA_MARS: 60 * 60 * 1000,          // 1h  — Mars rover photos
  SUN_MOON: 6 * 60 * 60 * 1000,       // 6h  — sunrise/sunset/lunar phase
  HISTORY_TODAY: 6 * 60 * 60 * 1000,  // 6h  — On This Day
  RECIPE_DRINK: 6 * 60 * 60 * 1000,   // 6h  — TheMealDB / TheCocktailDB
  MEDIA_SEARCH: 30 * 60 * 1000,       // 30m — Pixabay / Unsplash / Pexels / Giphy / YouTube
  ART_MUSEUM: 30 * 60 * 1000,         // 30m — Art Institute of Chicago / Met Open Access
  GITHUB: 30 * 60 * 1000,             // 30m — GitHub REST API (60 req/hr unauth limit)
  SPACE_LAUNCH: 30 * 60 * 1000,       // 30m — upcoming launches
  AQI: 15 * 60 * 1000,                // 15m — Open-Meteo Air Quality & UV
  AURORA: 15 * 60 * 1000,             // 15m — NOAA SWPC Kp index
  REDDIT: 10 * 60 * 1000,             // 10m — subreddit photo posts
  WEATHER_FEED: 10 * 60 * 1000,       // 10m — Open-Meteo weather
  NEWS_FEED: 5 * 60 * 1000,           // 5m  — Google News RSS
  HACKERNEWS: 5 * 60 * 1000,          // 5m  — HN top/new/best/ask/show
  EARTHQUAKES: 5 * 60 * 1000,         // 5m  — USGS live feed
  TRAFFIC: 5 * 60 * 1000,             // 5m  — OSRM drive time
  SPORTS: 2 * 60 * 1000,              // 2m  — ESPN live scores
  CRYPTO: 2 * 60 * 1000,              // 2m  — CoinGecko spot + sparkline
  SPACE_ISS: 2 * 60 * 1000,           // 2m  — ISS position
  FLIGHTS: 60 * 1000,                 // 60s — OpenSky overhead radar
};
