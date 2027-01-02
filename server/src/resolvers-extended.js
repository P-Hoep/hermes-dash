// Extended zero-key auto-* resolvers for Hermes Display:
// auto-joke-tile, auto-aqi-pollen-tile, auto-flight-radar-tile,
// auto-art-museum-tile, auto-hackernews-tile, auto-country-tile, auto-github-repo-tile

import { apiCache, CACHE_TTL } from './api-cache.js';

const UA = 'HermesDisplay/1.0 (+https://github.com/P-Hoep/hermes-dash)';

async function fetchTimeout(url, options = {}, timeoutMs = 8000) {
  const ctrl = new AbortController();
  const t = setTimeout(() => ctrl.abort(), timeoutMs);
  try {
    return await fetch(url, {
      ...options,
      headers: { 'User-Agent': UA, ...(options.headers || {}) },
      signal: ctrl.signal,
    });
  } finally {
    clearTimeout(t);
  }
}

// 1) auto-joke-tile (icanhazdadjoke + JokeAPI, zero key)
const FALLBACK_JOKES = [
  { category: 'DAD JOKE', setup: 'Why did the scarecrow win an award?', punchline: 'Because he was outstanding in his field.' },
  { category: 'SCIENCE', setup: "Why don't scientists trust atoms?", punchline: 'Because they make up everything.' },
  { category: 'PROGRAMMING', setup: 'Why do programmers prefer dark mode?', punchline: 'Because light attracts bugs.' },
];

export async function fetchJokes(opts = {}) {
  const rawCat = String(opts.category || opts.topic || opts.query || '').trim().toLowerCase();
  const count = Math.max(1, Math.min(5, Number(opts.count) || 3));
  const jokes = [];

  if (!rawCat || /dad|pun|clean|general/.test(rawCat)) {
    try {
      const url = rawCat && !/^(dad|dadjoke|dad jokes?|pun|clean|general)$/.test(rawCat)
        ? `https://icanhazdadjoke.com/search?term=${encodeURIComponent(rawCat)}&limit=${count}`
        : `https://icanhazdadjoke.com/search?limit=${count}&page=${1 + Math.floor(Math.random() * 12)}`;
      const res = await fetchTimeout(url, { headers: { Accept: 'application/json' } }, 6000);
      if (res.ok) {
        const j = await res.json();
        for (const it of (j.results || []).slice(0, count)) {
          const txt = String(it.joke || '').trim();
          if (!txt) continue;
          const qIdx = txt.indexOf('?');
          if (qIdx > 6 && qIdx < txt.length - 4) {
            jokes.push({ category: 'DAD JOKE', setup: txt.slice(0, qIdx + 1).trim(), punchline: txt.slice(qIdx + 1).trim() });
          } else {
            jokes.push({ category: 'DAD JOKE', setup: txt, punchline: '' });
          }
        }
      }
    } catch {
      // fall through to JokeAPI
    }
  }

  if (jokes.length < count) {
    try {
      let apiCat = 'Programming,Misc,Pun';
      if (/prog|code|dev|tech|computer/.test(rawCat)) apiCat = 'Programming';
      else if (/pun/.test(rawCat)) apiCat = 'Pun';
      else if (/spooky|halloween/.test(rawCat)) apiCat = 'Spooky';
      else if (/christmas|holiday/.test(rawCat)) apiCat = 'Christmas';
      const qs = new URLSearchParams({
        blacklistFlags: 'nsfw,religious,political,racist,sexist,explicit',
        amount: String(count),
      });
      if (rawCat && !/^(dad|dadjoke|dad jokes?|prog|programming|pun|spooky|christmas|misc|any|general)$/.test(rawCat)) {
        qs.set('contains', rawCat.split(/\s+/)[0]);
      }
      const res = await fetchTimeout(`https://v2.jokeapi.dev/joke/${apiCat}?${qs.toString()}`, {}, 6000);
      if (res.ok) {
        const j = await res.json();
        const arr = Array.isArray(j.jokes) ? j.jokes : (j.error ? [] : [j]);
        for (const it of arr) {
          if (it.type === 'twopart' && it.setup && it.delivery) {
            jokes.push({ category: String(it.category || 'JOKE').toUpperCase(), setup: it.setup, punchline: it.delivery });
          } else if (it.joke) {
            jokes.push({ category: String(it.category || 'JOKE').toUpperCase(), setup: it.joke, punchline: '' });
          }
        }
      }
    } catch {
      // fallback below
    }
  }

  return {
    jokes: jokes.length ? jokes.slice(0, count) : FALLBACK_JOKES,
    updatedAt: new Date().toISOString(),
  };
}

// 2) auto-aqi-pollen-tile (Open-Meteo Air Quality API, zero key)
function aqiCategory(aqi) {
  if (aqi <= 50) return { label: 'GOOD', tone: 'good' };
  if (aqi <= 100) return { label: 'MODERATE', tone: 'moderate' };
  if (aqi <= 150) return { label: 'SENSITIVE', tone: 'sensitive' };
  if (aqi <= 200) return { label: 'UNHEALTHY', tone: 'unhealthy' };
  if (aqi <= 300) return { label: 'VERY UNHEALTHY', tone: 'very-unhealthy' };
  return { label: 'HAZARDOUS', tone: 'hazardous' };
}

export async function fetchAirQuality(geocodeAddress, opts = {}) {
  let lat = Number(opts.lat);
  let lon = Number(opts.lon);
  let location = String(opts.location || opts.city || process.env.HERMES_DISPLAY_LOCATION || 'Minneapolis, MN').trim();
  if (!Number.isFinite(lat) || !Number.isFinite(lon)) {
    const geo = await geocodeAddress(location);
    if (!geo) return null;
    lat = geo.lat;
    lon = geo.lon;
    if (geo.name) location = geo.name;
  }
  const url =
    `https://air-quality-api.open-meteo.com/v1/air-quality?latitude=${lat}&longitude=${lon}` +
    `&current=us_aqi,pm2_5,pm10,ozone,uv_index&hourly=us_aqi,uv_index&forecast_days=1&timezone=auto`;
  const res = await fetchTimeout(url, {}, 8000);
  if (!res.ok) return null;
  const j = await res.json();
  const c = j.current || {};
  const aqi = Math.round(Number(c.us_aqi ?? 0));
  const cat = aqiCategory(aqi);
  const times = Array.isArray(j.hourly?.time) ? j.hourly.time : [];
  const hAqi = Array.isArray(j.hourly?.us_aqi) ? j.hourly.us_aqi : [];
  const hUv = Array.isArray(j.hourly?.uv_index) ? j.hourly.uv_index : [];
  const nowMs = Date.now();
  const hourly = [];
  for (let i = 0; i < times.length && hourly.length < 6; i++) {
    const tMs = Date.parse(times[i]);
    if (Number.isFinite(tMs) && tMs < nowMs - 3600e3) continue;
    const hr = String(times[i]).slice(11, 16);
    hourly.push({
      hour: hr,
      aqi: Math.round(Number(hAqi[i] ?? aqi)),
      uv: Number(Number(hUv[i] ?? 0).toFixed(1)),
    });
  }
  return {
    location: location.split(',')[0],
    aqi,
    category: cat.label,
    tone: cat.tone,
    pm25: Number(Number(c.pm2_5 ?? 0).toFixed(1)),
    pm10: Number(Number(c.pm10 ?? 0).toFixed(1)),
    ozone: Math.round(Number(c.ozone ?? 0)),
    uv: Number(Number(c.uv_index ?? 0).toFixed(1)),
    hourly,
    updatedAt: new Date().toISOString(),
  };
}

// 3) auto-flight-radar-tile (OpenSky Network live overhead aircraft, zero key)
export async function fetchFlightRadar(geocodeAddress, opts = {}) {
  let lat = Number(opts.lat);
  let lon = Number(opts.lon);
  let location = String(opts.location || opts.city || process.env.HERMES_DISPLAY_LOCATION || 'Minneapolis, MN').trim();
  if (!Number.isFinite(lat) || !Number.isFinite(lon)) {
    const geo = await geocodeAddress(location);
    if (!geo) return null;
    lat = geo.lat;
    lon = geo.lon;
    if (geo.name) location = geo.name;
  }
  const radiusKm = Math.max(30, Math.min(250, Number(opts.radiusKm) || 110));
  const dLat = radiusKm / 111;
  const dLon = radiusKm / (111 * Math.max(0.25, Math.cos((lat * Math.PI) / 180)));
  const url =
    `https://opensky-network.org/api/states/all?lamin=${(lat - dLat).toFixed(3)}&lomin=${(lon - dLon).toFixed(3)}` +
    `&lamax=${(lat + dLat).toFixed(3)}&lomax=${(lon + dLon).toFixed(3)}`;

  let flights = [];
  let status = 'LIVE';
  try {
    const res = await fetchTimeout(url, {}, 9000);
    if (res.ok) {
      const j = await res.json();
      const states = Array.isArray(j.states) ? j.states : [];
      flights = states
        .filter((s) => Array.isArray(s) && Number.isFinite(s[5]) && Number.isFinite(s[6]))
        .map((s) => {
          const flon = Number(s[5]);
          const flat = Number(s[6]);
          const dx = Math.max(-1, Math.min(1, (flon - lon) / dLon));
          const dy = Math.max(-1, Math.min(1, -(flat - lat) / dLat));
          const dist = Math.hypot(dx, dy);
          return {
            callsign: String(s[1] || s[0] || 'N/A').trim() || 'N/A',
            country: String(s[2] || '').trim(),
            altFt: Number.isFinite(s[7]) ? Math.round(Number(s[7]) * 3.28084) : (Number.isFinite(s[13]) ? Math.round(Number(s[13]) * 3.28084) : 0),
            speedKt: Number.isFinite(s[9]) ? Math.round(Number(s[9]) * 1.94384) : 0,
            heading: Number.isFinite(s[10]) ? Math.round(Number(s[10])) : 0,
            onGround: Boolean(s[8]),
            dx: Number(dx.toFixed(3)),
            dy: Number(dy.toFixed(3)),
            dist,
          };
        })
        .filter((f) => !f.onGround)
        .sort((a, b) => a.dist - b.dist)
        .slice(0, 14);
    } else if (res.status === 429) {
      status = 'RATE-LIMITED';
    }
  } catch {
    status = 'OFFLINE';
  }

  return {
    location: location.split(',')[0],
    lat: Number(lat.toFixed(3)),
    lon: Number(lon.toFixed(3)),
    radiusKm,
    count: flights.length,
    status,
    flights,
    updatedAt: new Date().toISOString(),
  };
}

// 4) auto-art-museum-tile (Art Institute of Chicago + Met Museum public APIs, zero key)
export async function fetchArtMuseum(store, cacheRemoteImage, opts = {}) {
  const query = String(opts.query || opts.artist || opts.topic || '').trim();
  const terms = query || ['impressionism', 'landscape', 'ukiyo-e', 'starry', 'ocean', 'monet', 'hokusai', 'rembrandt'][Math.floor(Math.random() * 8)];

  // Try Art Institute of Chicago first (reliable IIIF images) — cache search candidate list for 30m
  try {
    const candidates = await apiCache.wrap('art-aic-search', terms, CACHE_TTL.ART_MUSEUM, async () => {
      const url = `https://api.artic.edu/api/v1/artworks/search?q=${encodeURIComponent(terms)}&fields=id,title,artist_display,date_display,medium_display,place_of_origin,image_id&limit=10`;
      const res = await fetchTimeout(url, {}, 8000);
      if (!res.ok) return [];
      const j = await res.json();
      return (j.data || []).filter((a) => a.image_id);
    });
    if (Array.isArray(candidates) && candidates.length) {
      const pick = candidates[Math.floor(Math.random() * Math.min(candidates.length, 5))];
      if (pick) {
        const imgSrc = `https://www.artic.edu/iiif/2/${pick.image_id}/full/843,/0/default.jpg`;
        const cached = await apiCache.wrap('art-img', imgSrc, CACHE_TTL.ART_MUSEUM, () => cacheRemoteImage(store, imgSrc, 'art-aic'));
        if (cached) {
          return {
            title: String(pick.title || 'Untitled').slice(0, 72),
            artist: String(pick.artist_display || 'Unknown Artist').split('\n')[0].slice(0, 64),
            year: String(pick.date_display || ''),
            medium: String(pick.medium_display || '').slice(0, 90),
            origin: String(pick.place_of_origin || ''),
            museum: 'Art Institute of Chicago',
            imageUrl: cached,
            updatedAt: new Date().toISOString(),
          };
        }
      }
    }
  } catch {
    // fall through to Met Museum
  }

  // Fallback: Metropolitan Museum of Art public API
  try {
    const sRes = await fetchTimeout(`https://collectionapi.metmuseum.org/public/collection/v1/search?hasImages=true&q=${encodeURIComponent(terms)}`, {}, 8000);
    if (sRes.ok) {
      const s = await sRes.json();
      const ids = Array.isArray(s.objectIDs) ? s.objectIDs.slice(0, 8) : [];
      for (const id of ids) {
        const oRes = await fetchTimeout(`https://collectionapi.metmuseum.org/public/collection/v1/objects/${id}`, {}, 7000);
        if (!oRes.ok) continue;
        const o = await oRes.json();
        const imgSrc = o.primaryImageSmall || o.primaryImage;
        if (!imgSrc) continue;
        const cached = await cacheRemoteImage(store, imgSrc, 'art-met');
        if (cached) {
          return {
            title: String(o.title || 'Untitled').slice(0, 72),
            artist: String(o.artistDisplayName || o.culture || 'Unknown Artist').slice(0, 64),
            year: String(o.objectDate || ''),
            medium: String(o.medium || '').slice(0, 90),
            origin: String(o.country || o.department || ''),
            museum: 'The Met Museum',
            imageUrl: cached,
            updatedAt: new Date().toISOString(),
          };
        }
      }
    }
  } catch {
    // ignore
  }
  return null;
}

// 5) auto-hackernews-tile (HN Firebase + Algolia search, zero key)
export async function fetchHackerNews(opts = {}) {
  const query = String(opts.query || opts.topic || '').trim();
  const feed = ['top', 'new', 'best', 'ask', 'show'].includes(String(opts.feed || '').toLowerCase())
    ? String(opts.feed).toLowerCase()
    : 'top';
  const count = Math.max(3, Math.min(8, Number(opts.count) || 6));

  if (query) {
    const res = await fetchTimeout(
      `https://hn.algolia.com/api/v1/search?query=${encodeURIComponent(query)}&tags=story&hitsPerPage=${count}`,
      {},
      8000
    );
    if (res.ok) {
      const j = await res.json();
      const stories = (j.hits || []).map((h) => {
        let domain = '';
        try { if (h.url) domain = new URL(h.url).hostname.replace(/^www\./, ''); } catch {}
        return {
          title: String(h.title || '').trim(),
          points: Number(h.points || 0),
          comments: Number(h.num_comments || 0),
          author: String(h.author || ''),
          domain: domain || 'news.ycombinator.com',
          url: h.url || `https://news.ycombinator.com/item?id=${h.objectID}`,
        };
      }).filter((s) => s.title);
      if (stories.length) {
        return { label: `HN · ${query.toUpperCase()}`, feed: 'search', stories, updatedAt: new Date().toISOString() };
      }
    }
  }

  const idsRes = await fetchTimeout(`https://hacker-news.firebaseio.com/v0/${feed}stories.json`, {}, 7000);
  if (!idsRes.ok) return null;
  const ids = (await idsRes.json()).slice(0, count);
  const rawItems = await Promise.all(
    ids.map(async (id) => {
      try {
        const r = await fetchTimeout(`https://hacker-news.firebaseio.com/v0/item/${id}.json`, {}, 6000);
        return r.ok ? r.json() : null;
      } catch {
        return null;
      }
    })
  );
  const stories = rawItems
    .filter((x) => x && x.title)
    .map((h) => {
      let domain = '';
      try { if (h.url) domain = new URL(h.url).hostname.replace(/^www\./, ''); } catch {}
      return {
        title: String(h.title).trim(),
        points: Number(h.score || 0),
        comments: Number(h.descendants || 0),
        author: String(h.by || ''),
        domain: domain || 'news.ycombinator.com',
        url: h.url || `https://news.ycombinator.com/item?id=${h.id}`,
      };
    });
  return {
    label: `HACKER NEWS · ${feed.toUpperCase()}`,
    feed,
    stories,
    updatedAt: new Date().toISOString(),
  };
}

// 6) auto-country-tile (REST Countries API, zero key)
function fmtPop(n) {
  const v = Number(n || 0);
  if (v >= 1e9) return `${(v / 1e9).toFixed(2)}B`;
  if (v >= 1e6) return `${(v / 1e6).toFixed(1)}M`;
  if (v >= 1e3) return `${(v / 1e3).toFixed(0)}K`;
  return String(v);
}

let countriesCache = null;

async function loadCountriesCatalog() {
  if (countriesCache) return countriesCache;
  const res = await fetchTimeout('https://raw.githubusercontent.com/mledoze/countries/master/countries.json', {}, 9000);
  if (!res.ok) return null;
  const arr = await res.json();
  if (Array.isArray(arr) && arr.length > 50) {
    countriesCache = arr;
    return arr;
  }
  return null;
}

export async function fetchCountryInfo(store, cacheRemoteImage, opts = {}) {
  const q = String(opts.country || opts.name || opts.code || opts.query || 'Japan').trim();
  const catalog = await loadCountriesCatalog();
  if (!catalog) return null;
  const low = q.toLowerCase();
  let item =
    catalog.find((c) => String(c.cca2 || '').toLowerCase() === low || String(c.cca3 || '').toLowerCase() === low) ||
    catalog.find((c) => String(c.name?.common || '').toLowerCase() === low || String(c.name?.official || '').toLowerCase() === low) ||
    catalog.find((c) => Array.isArray(c.altSpellings) && c.altSpellings.some((a) => String(a).toLowerCase() === low)) ||
    catalog.find((c) => String(c.name?.common || '').toLowerCase().includes(low));
  if (!item) return null;

  const code = String(item.cca2 || '').toUpperCase();
  const flagSrc = code ? `https://flagcdn.com/w320/${code.toLowerCase()}.png` : '';
  const [flagUrl, popNum] = await Promise.all([
    flagSrc ? cacheRemoteImage(store, flagSrc, `flag-${code.toLowerCase()}`).catch(() => '') : '',
    code
      ? fetchTimeout(`https://api.worldbank.org/v2/country/${encodeURIComponent(code)}/indicator/SP.POP.TOTL?format=json&per_page=1&mrv=1`, {}, 5000)
          .then((r) => (r.ok ? r.json() : null))
          .then((j) => Number(j?.[1]?.[0]?.value || 0))
          .catch(() => 0)
      : 0,
  ]);
  const currencies = Object.values(item.currencies || {})
    .map((c) => `${c.name}${c.symbol ? ` (${c.symbol})` : ''}`)
    .slice(0, 2)
    .join(', ');
  const languages = Object.values(item.languages || {}).slice(0, 3).join(', ');
  const borders = Array.isArray(item.borders) && item.borders.length ? `${item.borders.length} neighbors` : 'Island / Maritime';
  return {
    name: item.name?.common || q,
    officialName: item.name?.official || '',
    code,
    capital: Array.isArray(item.capital) ? item.capital[0] || '—' : '—',
    population: popNum > 0 ? fmtPop(popNum) : borders,
    areaKm2: Number(item.area || 0).toLocaleString(),
    region: [item.subregion, item.region].filter(Boolean).join(' · '),
    currencies: currencies || '—',
    languages: languages || '—',
    timezone: Array.isArray(item.latlng) && item.latlng.length === 2 ? `${item.latlng[0]}°, ${item.latlng[1]}°` : '',
    flagUrl: flagUrl || '',
    updatedAt: new Date().toISOString(),
  };
}

// 7) auto-github-repo-tile (GitHub Public REST API, zero key)
function fmtCount(n) {
  const v = Number(n || 0);
  if (v >= 1e6) return `${(v / 1e6).toFixed(1)}M`;
  if (v >= 1e3) return `${(v / 1e3).toFixed(1)}k`;
  return String(v);
}

export async function fetchGitHubRepo(opts = {}) {
  const raw = String(opts.repo || opts.repository || opts.query || 'torvalds/linux').trim()
    .replace(/^https?:\/\/github\.com\//i, '')
    .replace(/\.git$/i, '')
    .replace(/\/$/, '');

  let repoObj = null;
  if (/^[a-z0-9_.-]+\/[a-z0-9_.-]+$/i.test(raw)) {
    const res = await fetchTimeout(`https://api.github.com/repos/${raw}`, { headers: { Accept: 'application/vnd.github+json' } }, 8000);
    if (res.ok) repoObj = await res.json();
  }
  if (!repoObj) {
    const res = await fetchTimeout(
      `https://api.github.com/search/repositories?q=${encodeURIComponent(raw)}&per_page=1`,
      { headers: { Accept: 'application/vnd.github+json' } },
      8000
    );
    if (res.ok) {
      const j = await res.json();
      repoObj = j.items?.[0] || null;
    }
  }
  if (!repoObj) return null;

  let latestRelease = '';
  try {
    const relRes = await fetchTimeout(
      `https://api.github.com/repos/${repoObj.full_name}/releases/latest`,
      { headers: { Accept: 'application/vnd.github+json' } },
      4500
    );
    if (relRes.ok) {
      const rel = await relRes.json();
      latestRelease = String(rel.tag_name || rel.name || '');
    }
  } catch {}

  return {
    fullName: repoObj.full_name,
    owner: repoObj.owner?.login || '',
    name: repoObj.name || raw,
    description: String(repoObj.description || 'No description provided.').slice(0, 140),
    stars: fmtCount(repoObj.stargazers_count),
    starsRaw: Number(repoObj.stargazers_count || 0),
    forks: fmtCount(repoObj.forks_count),
    issues: fmtCount(repoObj.open_issues_count),
    language: repoObj.language || 'Code',
    license: repoObj.license?.spdx_id || '',
    latestRelease,
    topics: Array.isArray(repoObj.topics) ? repoObj.topics.slice(0, 5) : [],
    pushedAt: repoObj.pushed_at || '',
    updatedAt: new Date().toISOString(),
  };
}

export async function fetchMultiPhotos(store, searchAndCacheMedia, opts = {}) {
  const rawList = Array.isArray(opts.items)
    ? opts.items
    : Array.isArray(opts.slides)
      ? opts.slides
      : Array.isArray(opts.queries)
        ? opts.queries
        : [];
  if (!rawList.length || typeof searchAndCacheMedia !== 'function') return null;

  const validUrlRe = /^(?:\/assets\/|https?:\/\/|data:image\/|blob:)/i;
  const normalized = rawList.slice(0, 6).map((entry, idx) => {
    if (typeof entry === 'string') {
      const q = entry.trim();
      return { query: q, title: q, text: '', imageUrl: '' };
    }
    const obj = entry && typeof entry === 'object' ? entry : {};
    const q = String(obj.query || obj.search || obj.topic || obj.subject || obj.title || '').trim();
    const rawImg = String(obj.imageUrl || obj.url || obj.photoUrl || '').trim();
    return {
      query: q,
      title: String(obj.title || obj.label || obj.heading || q || `Photo ${idx + 1}`).trim(),
      text: String(obj.text || obj.caption || obj.description || obj.subtitle || obj.note || '').trim(),
      imageUrl: validUrlRe.test(rawImg) ? rawImg : '',
    };
  }).filter((it) => it.query || it.imageUrl);

  if (!normalized.length) return null;

  // Fetch all photo queries concurrently through the shared TTL photo cache
  const searchResults = await Promise.all(
    normalized.map(async (it) => {
      if (it.imageUrl) return [{ url: it.imageUrl, title: it.title }];
      let found = await apiCache.wrap('photo', it.query, CACHE_TTL.MEDIA_SEARCH, () =>
        searchAndCacheMedia(store, { query: it.query, kind: 'photo', limit: 4, cacheCount: 2 })
      );
      if (!found?.items?.length) {
        const shortQ = it.query.replace(/[^\w\s-]/g, ' ').trim().split(/\s+/).slice(0, 3).join(' ');
        if (shortQ && shortQ.toLowerCase() !== it.query.toLowerCase()) {
          found = await apiCache.wrap('photo', shortQ, CACHE_TTL.MEDIA_SEARCH, () =>
            searchAndCacheMedia(store, { query: shortQ, kind: 'photo', limit: 4, cacheCount: 2 })
          );
        }
      }
      const hits = found?.items || [];
      const local = hits.filter((h) => h.cachedLocally && validUrlRe.test(h.url || ''));
      return local.length ? local : hits.filter((h) => validUrlRe.test(h.url || ''));
    })
  );

  // Deduplicate image URLs across items so related queries don't repeat the same photo
  const usedUrls = new Set();
  const resolvedItems = normalized.map((it, i) => {
    const candidates = searchResults[i] || [];
    const pick = candidates.find((c) => !usedUrls.has(c.url)) || candidates[0];
    if (pick?.url) usedUrls.add(pick.url);
    return {
      query: it.query,
      title: it.title,
      text: it.text,
      imageUrl: pick?.url || it.imageUrl || '',
    };
  }).filter((it) => it.imageUrl || it.text);

  if (!resolvedItems.length) return null;
  return {
    items: resolvedItems,
    updatedAt: new Date().toISOString(),
  };
}

export async function resolveExtendedAutoTiles(store, helpers, slug, out) {
  const { cacheRemoteImage, geocodeAddress, searchAndCacheMedia } = helpers;

  if (slug === 'auto-multi-photo-tile') {
    const list = Array.isArray(out.items) ? out.items : (Array.isArray(out.slides) ? out.slides : (Array.isArray(out.queries) ? out.queries : []));
    const validUrlRe = /^(?:\/assets\/|https?:\/\/|data:image\/|blob:)/i;
    const allHaveImages = list.length > 0 && list.every((it) => it && typeof it === 'object' && validUrlRe.test(String(it.imageUrl || it.url || '')));
    if (list.length > 0 && !allHaveImages) {
      const mp = await fetchMultiPhotos(store, searchAndCacheMedia, out);
      if (mp) Object.assign(out, mp);
    }
    return true;
  }

  if (slug === 'auto-joke-tile') {
    const isCliche = typeof out.setup === 'string' && /prefer dark mode/i.test(out.setup);
    if (!Array.isArray(out.jokes) || !out.jokes.length) {
      if (!out.setup || isCliche || out.category || out.topic || out.query) {
        delete out.setup;
        delete out.punchline;
        delete out.delivery;
        const j = await fetchJokes(out);
        if (j) Object.assign(out, j);
      }
    }
    return true;
  }
  if (slug === 'auto-aqi-pollen-tile') {
    if (out.aqi === undefined) {
      const loc = String(out.location || out.city || process.env.HERMES_DISPLAY_LOCATION || 'Minneapolis, MN').trim();
      const a = await apiCache.wrap('aqi', loc, CACHE_TTL.AQI, () => fetchAirQuality(geocodeAddress, out));
      if (a) Object.assign(out, a);
    }
    return true;
  }
  if (slug === 'auto-flight-radar-tile') {
    if (!Array.isArray(out.flights)) {
      const loc = String(out.location || out.city || process.env.HERMES_DISPLAY_LOCATION || 'Minneapolis, MN').trim();
      const key = `${loc}|${Number(out.radiusKm) || 110}`;
      const f = await apiCache.wrap('flights', key, CACHE_TTL.FLIGHTS, () => fetchFlightRadar(geocodeAddress, out));
      if (f) Object.assign(out, f);
    }
    return true;
  }
  if (slug === 'auto-art-museum-tile') {
    if (!out.imageUrl) {
      const a = await fetchArtMuseum(store, cacheRemoteImage, out);
      if (a) Object.assign(out, a);
    }
    return true;
  }
  if (slug === 'auto-hackernews-tile') {
    if (!Array.isArray(out.stories)) {
      const key = `${out.feed || 'top'}|${out.query || out.topic || ''}|${out.count || out.limit || 6}`;
      const hn = await apiCache.wrap('hackernews', key, CACHE_TTL.HACKERNEWS, () => fetchHackerNews(out));
      if (hn) Object.assign(out, hn);
    }
    return true;
  }
  if (slug === 'auto-country-tile') {
    if (!out.capital && !out.population) {
      const key = String(out.country || out.name || out.query || 'Japan');
      const c = await apiCache.wrap('country', key, CACHE_TTL.COUNTRY, () => fetchCountryInfo(store, cacheRemoteImage, out));
      if (c) Object.assign(out, c);
    }
    return true;
  }
  if (slug === 'auto-github-repo-tile') {
    if (!out.stars && !out.fullName) {
      const key = String(out.repo || out.repository || out.query || 'torvalds/linux');
      const g = await apiCache.wrap('github', key, CACHE_TTL.GITHUB, () => fetchGitHubRepo(out));
      if (g) Object.assign(out, g);
    }
    return true;
  }
  return false;
}
