// 10 Zero-Key Fun, Utility & Playwright Webshot Auto-Populating Live Tile Resolvers:
// auto-cocktail-tile, auto-meal-tile, auto-pokemon-tile, auto-history-today-tile,
// auto-sun-moon-tile, auto-aurora-forecast-tile, auto-earthquake-tile,
// auto-reddit-tile, auto-transit-traffic-tile, auto-webshot-tile
import crypto from 'node:crypto';
import fs from 'node:fs';
import { config } from './config.js';
import { renderWebpageSnapshot } from './webpage.js';
import { resolveExtendedAutoTiles } from './resolvers-extended.js';
import { apiCache, CACHE_TTL } from './api-cache.js';

async function fetchTimeout(url, options = {}, timeoutMs = 8000) {
  const ctrl = new AbortController();
  const t = setTimeout(() => ctrl.abort(), timeoutMs);
  try {
    return await fetch(url, { ...options, signal: ctrl.signal });
  } finally {
    clearTimeout(t);
  }
}

function extractIngredients(obj, max = 10) {
  const out = [];
  for (let i = 1; i <= 20 && out.length < max; i++) {
    const ing = String(obj[`strIngredient${i}`] || '').trim();
    const meas = String(obj[`strMeasure${i}`] || '').trim();
    if (ing) out.push({ item: ing, amount: meas });
  }
  return out;
}

async function fetchCocktail(store, cacheRemoteImage, query = '') {
  const q = String(query || '').trim();
  const trySearch = async (term) => {
    const res = await fetchTimeout(
      `https://www.thecocktaildb.com/api/json/v1/1/search.php?s=${encodeURIComponent(term)}`,
      {},
      7000
    );
    const j = res.ok ? await res.json() : null;
    return j?.drinks?.[0] || null;
  };
  let d = null;
  if (q) {
    const candidates = [
      q,
      q.replace(/\b(cocktail|drink|recipe|classic|hot|iced)\b/gi, '').replace(/\s+/g, ' ').trim(),
    ];
    const words = candidates[1].split(/\s+/).filter((w) => w.length >= 3);
    for (const w of words) candidates.push(w);
    const seen = new Set();
    for (const term of candidates) {
      if (!term || seen.has(term.toLowerCase())) continue;
      seen.add(term.toLowerCase());
      d = await trySearch(term);
      if (d) break;
    }
  }
  if (!d) {
    const res = await fetchTimeout('https://www.thecocktaildb.com/api/json/v1/1/random.php', {}, 7000);
    const j = res.ok ? await res.json() : null;
    d = j?.drinks?.[0];
  }
  if (!d) return null;
  const imageUrl = d.strDrinkThumb ? await cacheRemoteImage(store, d.strDrinkThumb, `drink_${d.strDrink}`) : '';
  return {
    title: d.strDrink,
    subtitle: [d.strCategory, d.strGlass].filter(Boolean).join(' · '),
    alcoholic: d.strAlcoholic || '',
    instructions: d.strInstructions || '',
    ingredients: extractIngredients(d, 8),
    imageUrl,
  };
}

async function fetchMeal(store, cacheRemoteImage, query = '') {
  const q = String(query || '').trim();
  const trySearch = async (term) => {
    const res = await fetchTimeout(
      `https://www.themealdb.com/api/json/v1/1/search.php?s=${encodeURIComponent(term)}`,
      {},
      7000
    );
    const j = res.ok ? await res.json() : null;
    return j?.meals?.[0] || null;
  };
  let m = null;
  if (q) {
    const stripped = q
      .replace(/\b(cozy|comfort|classic|homemade|easy|quick|best|dinner|lunch|breakfast|meal|recipe|dish|braised|roasted|grilled|baked|pan-seared)\b/gi, '')
      .replace(/\s+/g, ' ')
      .trim();
    const candidates = [q, stripped];
    const words = stripped.split(/\s+/).filter((w) => w.length >= 3);
    for (const w of words) candidates.push(w);
    if (/rib|steak|brisket|roast/i.test(q)) candidates.push('beef');
    if (/salmon|cod|tuna|shrimp/i.test(q)) candidates.push('fish', 'salmon');
    const seen = new Set();
    for (const term of candidates) {
      if (!term || seen.has(term.toLowerCase())) continue;
      seen.add(term.toLowerCase());
      m = await trySearch(term);
      if (m) break;
    }
  }
  if (!m) {
    const res = await fetchTimeout('https://www.themealdb.com/api/json/v1/1/random.php', {}, 7000);
    const j = res.ok ? await res.json() : null;
    m = j?.meals?.[0];
  }
  if (!m) return null;
  const imageUrl = m.strMealThumb ? await cacheRemoteImage(store, m.strMealThumb, `meal_${m.strMeal}`) : '';
  return {
    title: m.strMeal,
    subtitle: [m.strArea, m.strCategory].filter(Boolean).join(' · '),
    instructions: String(m.strInstructions || '').slice(0, 600),
    ingredients: extractIngredients(m, 8),
    imageUrl,
  };
}

async function fetchPokemon(store, cacheRemoteImage, nameInput = '') {
  const raw = String(nameInput || '').toLowerCase().trim() || String(Math.floor(Math.random() * 151) + 1);
  const res = await fetchTimeout(`https://pokeapi.co/api/v2/pokemon/${encodeURIComponent(raw)}`, {}, 7500);
  if (!res.ok) return null;
  const p = await res.json();
  const art =
    p.sprites?.other?.['official-artwork']?.front_default ||
    p.sprites?.other?.home?.front_default ||
    p.sprites?.front_default ||
    '';
  const imageUrl = art ? await cacheRemoteImage(store, art, `poke_${p.name}`) : '';
  let flavor = '';
  let genus = '';
  try {
    const spRes = await fetchTimeout(`https://pokeapi.co/api/v2/pokemon-species/${p.id}`, {}, 5000);
    if (spRes.ok) {
      const sp = await spRes.json();
      const en = (sp.flavor_text_entries || []).find((e) => e.language?.name === 'en');
      if (en?.flavor_text) flavor = en.flavor_text.replace(/[\n\f\r]+/g, ' ').trim();
      const g = (sp.genera || []).find((x) => x.language?.name === 'en');
      if (g?.genus) genus = g.genus;
    }
  } catch { /* ignore */ }
  const stats = {};
  for (const s of p.stats || []) {
    stats[s.stat?.name] = s.base_stat;
  }
  return {
    id: p.id,
    name: p.name.charAt(0).toUpperCase() + p.name.slice(1),
    types: (p.types || []).map((t) => t.type?.name).filter(Boolean),
    genus,
    flavor,
    heightM: Number(((p.height || 0) / 10).toFixed(1)),
    weightKg: Number(((p.weight || 0) / 10).toFixed(1)),
    stats: {
      hp: stats.hp || 0,
      atk: stats.attack || 0,
      def: stats.defense || 0,
      spd: stats.speed || 0,
    },
    imageUrl,
  };
}

async function fetchHistoryToday(store, cacheRemoteImage) {
  const now = new Date();
  const mm = String(now.getMonth() + 1).padStart(2, '0');
  const dd = String(now.getDate()).padStart(2, '0');
  const res = await fetchTimeout(
    `https://en.wikipedia.org/api/rest_v1/feed/onthisday/selected/${mm}/${dd}`,
    { headers: { 'User-Agent': 'HermesDisplay/1.0' } },
    8000
  );
  if (!res.ok) return null;
  const j = await res.json();
  const list = Array.isArray(j.selected) ? j.selected : [];
  const withImg = list.filter((e) => e.pages?.some((p) => p.thumbnail?.source));
  const picks = (withImg.length ? withImg : list).slice(0, 5);
  const events = [];
  for (let i = 0; i < picks.length; i++) {
    const ev = picks[i];
    const thumb = ev.pages?.find((p) => p.thumbnail?.source)?.thumbnail?.source || '';
    const imageUrl = i < 2 && thumb ? await cacheRemoteImage(store, thumb, `hist_${ev.year}`) : '';
    events.push({
      year: ev.year,
      text: ev.text,
      imageUrl,
    });
  }
  return {
    dateLabel: now.toLocaleDateString('en-US', { month: 'short', day: 'numeric' }),
    events,
  };
}

function computeMoonPhase(date = new Date()) {
  // Known New Moon epoch: Jan 6 2000 18:14 UTC
  const synodic = 29.53058867;
  const knownNew = Date.UTC(2000, 0, 6, 18, 14, 0);
  const days = (date.getTime() - knownNew) / 86400000;
  const phase = ((days % synodic) + synodic) % synodic / synodic; // 0..1
  const illumination = Math.round(((1 - Math.cos(phase * Math.PI * 2)) / 2) * 100);
  let name = 'New Moon';
  if (phase < 0.03 || phase >= 0.97) name = 'New Moon';
  else if (phase < 0.22) name = 'Waxing Crescent';
  else if (phase < 0.28) name = 'First Quarter';
  else if (phase < 0.47) name = 'Waxing Gibbous';
  else if (phase < 0.53) name = 'Full Moon';
  else if (phase < 0.72) name = 'Waning Gibbous';
  else if (phase < 0.78) name = 'Last Quarter';
  else name = 'Waning Crescent';
  return { phase, illumination, name };
}

async function fetchSunMoon(geocodeAddress, { location = 'Minneapolis, MN', lat, lon } = {}) {
  let rLat = Number(lat);
  let rLon = Number(lon);
  let locLabel = location;
  if (!Number.isFinite(rLat) || !Number.isFinite(rLon)) {
    if (/minneapolis/i.test(location)) {
      rLat = 44.9778;
      rLon = -93.265;
      locLabel = 'Minneapolis';
    } else {
      const geo = await geocodeAddress(location);
      if (geo) {
        rLat = geo.lat;
        rLon = geo.lon;
        locLabel = String(location).split(',')[0];
      } else {
        rLat = 44.9778;
        rLon = -93.265;
        locLabel = 'Minneapolis';
      }
    }
  }
  const moon = computeMoonPhase();
  try {
    const res = await fetchTimeout(
      `https://api.sunrise-sunset.org/json?lat=${rLat}&lng=${rLon}&formatted=0`,
      {},
      7000
    );
    if (res.ok) {
      const j = await res.json();
      const r = j.results || {};
      return {
        location: locLabel,
        sunriseIso: r.sunrise || '',
        sunsetIso: r.sunset || '',
        goldenHourIso: r.civil_twilight_end || '',
        dayLengthSeconds: Number(r.day_length || 0),
        moon,
      };
    }
  } catch { /* fallback */ }
  return { location: locLabel, moon };
}

async function fetchAuroraForecast() {
  const res = await fetchTimeout('https://services.swpc.noaa.gov/products/noaa-planetary-k-index.json', {}, 7500);
  if (!res.ok) return null;
  const rows = await res.json();
  if (!Array.isArray(rows) || rows.length < 2) return null;
  const recent = rows.slice(-8).map((r) => ({
    time: String(r[0] || ''),
    kp: Number(r[1] || 0),
  }));
  const latest = recent[recent.length - 1] || { kp: 0, time: '' };
  const kp = latest.kp;
  let storm = 'Quiet';
  let verdict = 'Low chance in Minnesota tonight';
  if (kp >= 7) { storm = 'G3+ Strong'; verdict = 'GO OUTSIDE! Bright aurora overhead in MN!'; }
  else if (kp >= 6) { storm = 'G2 Moderate'; verdict = 'Great chance of visible aurora across MN!'; }
  else if (kp >= 5) { storm = 'G1 Minor'; verdict = 'Good chance on northern horizon in MN!'; }
  else if (kp >= 4) { storm = 'Active'; verdict = 'Possible faint glow in northern MN'; }
  return {
    kp: Number(kp.toFixed(1)),
    storm,
    verdict,
    history: recent.map((x) => x.kp),
    observedAt: latest.time,
  };
}

async function fetchEarthquakes() {
  const res = await fetchTimeout('https://earthquake.usgs.gov/earthquakes/feed/v1.0/summary/2.5_day.geojson', {}, 7500);
  if (!res.ok) return null;
  const j = await res.json();
  const feats = Array.isArray(j.features) ? j.features : [];
  if (!feats.length) return null;
  const sorted = [...feats].sort((a, b) => Number(b.properties?.mag || 0) - Number(a.properties?.mag || 0));
  const top = sorted[0];
  const coords = top.geometry?.coordinates || [];
  return {
    total24h: feats.length,
    top: {
      mag: Number((top.properties?.mag || 0).toFixed(1)),
      place: String(top.properties?.place || 'Unknown'),
      timeMs: Number(top.properties?.time || Date.now()),
      lon: Number(coords[0] || 0),
      lat: Number(coords[1] || 0),
      depthKm: Math.round(Number(coords[2] || 0)),
    },
    quakes: sorted.slice(0, 5).map((f) => ({
      mag: Number((f.properties?.mag || 0).toFixed(1)),
      place: String(f.properties?.place || ''),
      timeMs: Number(f.properties?.time || Date.now()),
    })),
  };
}

async function cacheRedditImage(store, imgUrl, prefix) {
  if (!imgUrl || typeof imgUrl !== 'string') return '';
  try {
    const res = await fetchTimeout(imgUrl, {
      redirect: 'follow',
      headers: {
        'User-Agent': 'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 Chrome/126.0.0.0 Safari/537.36',
        Accept: 'image/webp,image/png,image/jpeg,image/gif,*/*;q=0.8',
      },
    }, 6500);
    const ct = (res.headers.get('content-type') || '').split(';')[0].trim().toLowerCase();
    if (!res.ok || !ct.startsWith('image/')) return '';
    const buf = Buffer.from(await res.arrayBuffer());
    // Skip Reddit's tiny "If you are looking for an image, it was probably deleted" placeholder (~5KB PNG)
    if (buf.length < 12000 || buf.length > 15 * 1024 * 1024) return '';
    const ext = ct.includes('gif') ? '.gif' : ct.includes('png') ? '.png' : ct.includes('webp') ? '.webp' : '.jpg';
    return store.saveAsset({ filename: `${prefix.slice(0, 24)}${ext}`, mimeType: ct, buffer: buf }).url;
  } catch {
    return '';
  }
}

async function fetchRedditSub(store, cacheRemoteImage, subreddit = 'EarthPorn') {
  const sub = String(subreddit || 'EarthPorn').replace(/^r\//i, '').replace(/[^a-zA-Z0-9_]/g, '') || 'EarthPorn';
  const ua = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36';
  const posts = [];

  // 1) Try meme-api.com public Reddit image proxy (works for ANY image subreddit & bypasses datacenter blocks)
  try {
    const res = await fetchTimeout(`https://meme-api.com/gimme/${encodeURIComponent(sub)}/10`, {}, 3800);
    if (res.ok) {
      const j = await res.json();
      const memes = Array.isArray(j?.memes) ? j.memes : (j?.url ? [j] : []);
      for (const m of memes) {
        if (!m || m.nsfw || !m.url) continue;
        const previewList = Array.isArray(m.preview) ? m.preview : [];
        const chosenUrl = previewList.length ? previewList[Math.min(previewList.length - 1, 3)] : m.url;
        let imageUrl = '';
        if (posts.length < 3) {
          imageUrl = await cacheRedditImage(store, chosenUrl, `reddit_${sub}_${posts.length}`);
          if (!imageUrl && chosenUrl !== m.url) {
            imageUrl = await cacheRedditImage(store, m.url, `reddit_${sub}_${posts.length}`);
          }
          if (!imageUrl) continue; // skip deleted/broken Reddit placeholders!
        }
        posts.push({
          title: String(m.title || '').slice(0, 140),
          score: Number(m.ups || 0),
          imageUrl,
        });
        if (posts.length >= 6) break;
      }
    }
  } catch { /* fallback */ }

  // 2) Fallback to PullPush Reddit API (handles text & gallery subreddits like r/todayilearned, r/cozyplaces)
  if (!posts.length) {
    try {
      const res = await fetchTimeout(`https://api.pullpush.io/reddit/search/submission/?subreddit=${encodeURIComponent(sub)}&size=6&sort=desc&sort_type=created_utc`, {}, 3500);
      if (res.ok) {
        const j = await res.json();
        const rows = Array.isArray(j?.data) ? j.data : [];
        for (const p of rows) {
          if (!p || p.over_18) continue;
          const rawImg =
            (/\.(jpg|jpeg|png|webp|gif)(\?|$)/i.test(p.url || '') ? p.url : '') ||
            (typeof p.thumbnail === 'string' && /^https?:\/\//i.test(p.thumbnail) ? p.thumbnail : '');
          let imageUrl = '';
          if (rawImg && posts.length < 3) {
            imageUrl = await cacheRemoteImage(store, rawImg, `reddit_${sub}_${posts.length}`);
          }
          if (p.title) {
            posts.push({
              title: String(p.title).slice(0, 140),
              score: Number(p.score || 0),
              imageUrl,
            });
          }
          if (posts.length >= 6) break;
        }
      }
    } catch { /* fallback */ }
  }

  // 3) Fallback to Reddit RSS/Atom feed
  if (!posts.length) {
    try {
      const res = await fetchTimeout(`https://www.reddit.com/r/${encodeURIComponent(sub)}/hot/.rss`, { headers: { 'User-Agent': ua, Accept: 'application/atom+xml,application/xml,text/xml' } }, 3500);
      if (res.ok) {
        const xml = await res.text();
        const entries = xml.match(/<entry[\s\S]*?<\/entry>/gi) || [];
        for (const entry of entries) {
          const title = (entry.match(/<title[^>]*>([\s\S]*?)<\/title>/i)?.[1] || '').replace(/&amp;/g, '&').replace(/&quot;/g, '"').replace(/&#39;/g, "'").trim();
          const content = entry.match(/<content[^>]*>([\s\S]*?)<\/content>/i)?.[1] || '';
          const decoded = content.replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&').replace(/&quot;/g, '"');
          const imgMatch =
            decoded.match(/href="(https:\/\/i\.redd\.it\/[^"]+)"/i) ||
            decoded.match(/src="(https:\/\/(?:preview|external-preview|i)\.redd\.it\/[^"]+)"/i) ||
            decoded.match(/href="(https:\/\/i\.imgur\.com\/[^"]+\.(?:jpg|jpeg|png|webp|gif))"/i);
          const rawImg = imgMatch?.[1] || '';
          let imageUrl = '';
          if (rawImg && posts.length < 3) {
            imageUrl = await cacheRemoteImage(store, rawImg, `reddit_${sub}_${posts.length}`);
          }
          if (title) posts.push({ title: title.slice(0, 140), score: 0, imageUrl });
          if (posts.length >= 6) break;
        }
      }
    } catch { /* fallback */ }
  }

  // 4) Fallback to old.reddit.com JSON
  if (!posts.length) {
    try {
      const res = await fetchTimeout(`https://old.reddit.com/r/${encodeURIComponent(sub)}/hot.json?limit=12&raw_json=1`, { headers: { 'User-Agent': ua } }, 3500);
      if (res.ok) {
        const j = await res.json();
        const children = (j?.data?.children || []).map((c) => c.data).filter((p) => p && !p.over_18 && !p.stickied);
        for (const p of children) {
          const rawImg = p.preview?.images?.[0]?.source?.url || (/\.(jpg|jpeg|png|webp|gif)(\?|$)/i.test(p.url || '') ? p.url : '');
          const imageUrl = rawImg && posts.length < 3 ? await cacheRemoteImage(store, rawImg, `reddit_${sub}_${posts.length}`) : '';
          posts.push({ title: String(p.title || '').slice(0, 140), score: Number(p.score || 0), imageUrl });
          if (posts.length >= 6) break;
        }
      }
    } catch { /* ignore */ }
  }

  const withImg = posts.filter((p) => p.imageUrl);
  // 4) Last-resort SearXNG image fallback if subreddit had only deleted images (e.g. tiny niche subs)
  if (!withImg.length && !posts.length) {
    try {
      const searxBase = String(process.env.SEARXNG_URL || 'http://host.docker.internal:8080').replace(/\/$/, '');
      const res = await fetchTimeout(`${searxBase}/search?q=${encodeURIComponent(`reddit ${sub}`)}&categories=images&format=json`, {}, 5000);
      if (res.ok) {
        const j = await res.json();
        for (const it of (j.results || []).slice(0, 6)) {
          const rawImg = it.img_src || it.thumbnail_src || '';
          if (!rawImg) continue;
          const imageUrl = await cacheRedditImage(store, rawImg, `reddit_${sub}_fb_${posts.length}`);
          if (imageUrl) {
            posts.push({ title: String(it.title || `r/${sub}`).slice(0, 140), score: 0, imageUrl });
            if (posts.length >= 3) break;
          }
        }
      }
    } catch { /* ignore */ }
  }
  const finalWithImg = posts.filter((p) => p.imageUrl);
  return { subreddit: `r/${sub}`, posts: finalWithImg.length ? finalWithImg : posts };
}

async function fetchTransitTraffic(geocodeAddress, { from = 'Minneapolis, MN', to = 'MSP Airport, MN' } = {}) {
  const [gFrom, gTo] = await Promise.all([geocodeAddress(from), geocodeAddress(to)]);
  if (!gFrom || !gTo) {
    return { from, to, summary: 'Route lookup unavailable', minutes: null, miles: null };
  }
  const res = await fetchTimeout(
    `https://router.project-osrm.org/route/v1/driving/${gFrom.lon},${gFrom.lat};${gTo.lon},${gTo.lat}?overview=false`,
    {},
    8000
  );
  if (!res.ok) return { from, to, lat: gTo.lat, lon: gTo.lon };
  const j = await res.json();
  const route = j.routes?.[0];
  if (!route) return { from, to, lat: gTo.lat, lon: gTo.lon };
  const miles = Number((route.distance / 1609.344).toFixed(1));
  const baseMin = Math.round(route.duration / 60);
  return {
    from: String(from).split(',')[0],
    to: String(to).split(',')[0],
    minutes: baseMin,
    miles,
    lat: (gFrom.lat + gTo.lat) / 2,
    lon: (gFrom.lon + gTo.lon) / 2,
    summary: `${miles} mi · ~${baseMin} min driving`,
    updatedAt: new Date().toISOString(),
  };
}

export async function resolveExtraAutoTiles(store, { cacheRemoteImage, geocodeAddress, searchAndCacheMedia }, slug, out) {
  if (slug === 'auto-cocktail-tile') {
    if (!out.ingredients || !out.imageUrl) {
      const q = String(out.query || out.drink || '').trim();
      const c = q
        ? await apiCache.wrap('cocktail', q, CACHE_TTL.RECIPE_DRINK, () => fetchCocktail(store, cacheRemoteImage, q))
        : await fetchCocktail(store, cacheRemoteImage, '');
      if (c) Object.assign(out, c);
    }
    return true;
  }
  if (slug === 'auto-meal-tile') {
    if (!out.ingredients || !out.imageUrl) {
      const q = String(out.query || out.meal || '').trim();
      const m = q
        ? await apiCache.wrap('meal', q, CACHE_TTL.RECIPE_DRINK, () => fetchMeal(store, cacheRemoteImage, q))
        : await fetchMeal(store, cacheRemoteImage, '');
      if (m) Object.assign(out, m);
    }
    return true;
  }
  if (slug === 'auto-pokemon-tile') {
    if (!out.stats || !out.imageUrl) {
      const rawName = String(out.name || out.query || '').trim();
      let p = rawName
        ? await apiCache.wrap('pokemon', rawName, CACHE_TTL.POKEMON, () => fetchPokemon(store, cacheRemoteImage, rawName))
        : await fetchPokemon(store, cacheRemoteImage, '');
      if (!p && rawName) {
        // Fallback: if caller passed a non-Pokemon animal/name, keep any custom info and attach a real photo, or fetch a random Pokemon
        if (out.flavor || out.genus) {
          if (searchAndCacheMedia) {
            const found = await searchAndCacheMedia(store, { query: rawName.split(/\s+/).slice(0, 3).join(' '), kind: 'photo', limit: 2, cacheCount: 1 });
            if (found.items[0]) out.imageUrl = found.items[0].url;
          }
        } else {
          p = await fetchPokemon(store, cacheRemoteImage, '');
        }
      }
      if (p) Object.assign(out, p);
    }
    return true;
  }
  if (slug === 'auto-history-today-tile') {
    if (!out.events) {
      const dayKey = new Date().toISOString().slice(0, 10);
      const h = await apiCache.wrap('history-today', dayKey, CACHE_TTL.HISTORY_TODAY, () => fetchHistoryToday(store, cacheRemoteImage));
      if (h) Object.assign(out, h);
    }
    return true;
  }
  if (slug === 'auto-sun-moon-tile') {
    if (!out.moon) {
      const loc = out.location || 'Minneapolis, MN';
      const dayKey = `${loc}|${new Date().toISOString().slice(0, 10)}`;
      const sm = await apiCache.wrap('sun-moon', dayKey, CACHE_TTL.SUN_MOON, () =>
        fetchSunMoon(geocodeAddress, { location: loc, lat: out.lat, lon: out.lon })
      );
      if (sm) Object.assign(out, sm);
    }
    return true;
  }
  if (slug === 'auto-aurora-forecast-tile') {
    if (out.kp === undefined) {
      const a = await apiCache.wrap('aurora', 'noaa-kp', CACHE_TTL.AURORA, () => fetchAuroraForecast());
      if (a) Object.assign(out, a);
    }
    return true;
  }
  if (slug === 'auto-earthquake-tile') {
    if (!out.top) {
      const q = await apiCache.wrap('earthquakes', 'usgs-day', CACHE_TTL.EARTHQUAKES, () => fetchEarthquakes());
      if (q) Object.assign(out, q);
    }
    return true;
  }
  if (slug === 'auto-reddit-tile') {
    if (!out.posts) {
      const sub = out.subreddit || out.sub || out.query || 'EarthPorn';
      const r = await apiCache.wrap('reddit', String(sub), CACHE_TTL.REDDIT, () => fetchRedditSub(store, cacheRemoteImage, sub));
      if (r) Object.assign(out, r);
    }
    return true;
  }
  if (slug === 'auto-transit-traffic-tile') {
    if (out.minutes === undefined) {
      const from = out.from || 'Minneapolis, MN';
      const to = out.to || out.destination || out.query || 'MSP Airport, MN';
      const t = await apiCache.wrap('traffic', `${from}->${to}`, CACHE_TTL.TRAFFIC, () =>
        fetchTransitTraffic(geocodeAddress, { from, to })
      );
      if (t) Object.assign(out, t);
    }
    return true;
  }
  if (slug === 'auto-webshot-tile') {
    if (!out.imageUrl) {
      let rawUrl = String(out.url || out.site || out.website || out.query || '').trim();
      if (rawUrl && !/^https?:\/\//i.test(rawUrl)) rawUrl = `https://${rawUrl}`;
      if (rawUrl) {
        try {
          const parsed = new URL(rawUrl);
          const domain = parsed.hostname.replace(/^www\./i, '');
          const png = await renderWebpageSnapshot(rawUrl, {
            width: Number(out.width) || 1280,
            height: Number(out.height) || 800,
            waitMs: Number(out.waitMs) || 2200,
            fullPage: Boolean(out.fullPage),
          });
          const asset = store.saveAsset({
            filename: `webshot_${domain.replace(/[^a-z0-9]/gi, '_').slice(0, 20)}.png`,
            mimeType: 'image/png',
            buffer: png,
          });
          Object.assign(out, {
            url: rawUrl,
            domain,
            title: out.title || domain,
            imageUrl: asset.url,
            capturedAt: new Date().toISOString(),
            error: '',
          });
        } catch (err) {
          Object.assign(out, {
            url: rawUrl,
            domain: rawUrl.replace(/^https?:\/\//i, '').split('/')[0],
            title: out.title || rawUrl.replace(/^https?:\/\//i, '').split('/')[0],
            error: err.message || 'Capture failed',
          });
        }
      }
    }
    return true;
  }
  if (slug === 'auto-llm-tile') {
    const prompt = String(out.prompt || out.query || out.question || '').trim();
    if (prompt && !out.text) {
      if (!store.connectedClients) {
        out.error = 'No active display viewers. Skipped text generation.';
        return true;
      }
      const apiKey = String(process.env.OPENCODE_GO_API_KEY || '').trim();
      const baseUrl = String(process.env.OPENCODE_GO_BASE_URL || 'https://opencode.ai/zen/go/v1').replace(/\/$/, '');
      const model = String(process.env.OPENCODE_GO_MODEL || 'deepseek-v4.1-flash').trim();
      if (!apiKey) {
        Object.assign(out, { text: 'OpenCode Go API key not configured on server.', title: out.title || 'AI TILE' });
        return true;
      }
      try {
        const flipPrompt = String(out.flipPrompt || '').trim();
        const sysPrompt = flipPrompt
          ? 'You write ultra-punchy, crisp text for a TV Live Tile. Return strict JSON only (no markdown fences): {"title":"SHORT 2-4 WORD HEADER","text":"concise front text (1-3 sentences, no markdown)","backTitle":"SHORT BACK HEADER","backText":"concise back text answering the flip prompt (1-3 sentences, no markdown)"}.'
          : 'You write ultra-punchy, crisp text for a TV Live Tile. Return strict JSON only (no markdown fences): {"title":"SHORT 2-4 WORD HEADER","text":"concise front text (1-3 sentences, no markdown)","backTitle":"optional short back header if there is a punchline or twist","backText":"optional punchline or short follow-up, else empty string"}.';
        const userContent = flipPrompt
          ? `Front prompt: ${prompt}\nBack flip prompt: ${flipPrompt}`
          : prompt;
        const res = await fetchTimeout(
          `${baseUrl}/chat/completions`,
          {
            method: 'POST',
            headers: {
              Authorization: `Bearer ${apiKey}`,
              'Content-Type': 'application/json',
              'x-opencode-session': `ses_hermes_display_${crypto.randomBytes(6).toString('hex')}`,
              'x-opencode-request': `req_${crypto.randomBytes(6).toString('hex')}`,
              'User-Agent': 'opencode/1.0',
            },
            body: JSON.stringify({
              model,
              temperature: 0.9,
              max_tokens: 1400,
              reasoning_effort: 'low',
              messages: [
                { role: 'system', content: sysPrompt },
                { role: 'user', content: userContent },
              ],
            }),
          },
          18000
        );
        if (res.ok) {
          const j = await res.json();
          const msg = j?.choices?.[0]?.message || {};
          const rawContent = String(msg.content || '').trim();
          const cleaned = rawContent.replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/i, '').trim();
          let parsed = null;
          try {
            parsed = JSON.parse(cleaned);
          } catch {
            const brace = cleaned.match(/\{[\s\S]*\}/);
            if (brace) {
              try { parsed = JSON.parse(brace[0]); } catch { /* ignore */ }
            }
          }
          if (parsed && typeof parsed === 'object' && parsed.text) {
            Object.assign(out, {
              title: out.title || String(parsed.title || 'HERMES AI').slice(0, 40),
              text: String(parsed.text || '').trim(),
              backTitle: out.backTitle || String(parsed.backTitle || '').slice(0, 40),
              backText: out.backText || String(parsed.backText || '').trim(),
              prompt,
            });
          } else {
            // Gracefully recover partial/truncated JSON so raw {"title":... never prints on TV
            let cleanText = cleaned;
            let recoveredTitle = '';
            if (cleaned.startsWith('{')) {
              const tMatch = cleaned.match(/"title"\s*:\s*"([^"\\]*(?:\\.[^"\\]*)*)"/);
              const txtMatch = cleaned.match(/"text"\s*:\s*"([^"\\]*(?:\\.[^"\\]*)*)/);
              if (tMatch) recoveredTitle = tMatch[1].replace(/\\n/g, ' ').replace(/\\"/g, '"');
              if (txtMatch) cleanText = txtMatch[1].replace(/\\n/g, '\n').replace(/\\"/g, '"').trim();
            }
            Object.assign(out, {
              title: out.title || recoveredTitle || prompt.slice(0, 32),
              text: cleanText || 'No response returned.',
              prompt,
            });
          }
        } else {
          Object.assign(out, {
            title: out.title || 'AI QUERY',
            text: `Model request failed (HTTP ${res.status}).`,
            prompt,
          });
        }
      } catch (err) {
        Object.assign(out, {
          title: out.title || 'AI QUERY',
          text: `Request error: ${err.message || 'timeout'}`,
          prompt,
        });
      }
    }
    return true;
  }
  if (slug === 'auto-jeopardy-tile') {
    if (Array.isArray(out.clues)) {
      out.clues = out.clues.map(c => ({
        ...c, clue: String(c?.clue || c?.question || '').trim(),
        response: String(c?.response || c?.answer || '').trim(),
      })).filter(c => c.clue && c.response);
    }
    const existingClues = Array.isArray(out.clues) ? out.clues : [];
    const needMore = !out.waitForGuess && (existingClues.length === 0 || (existingClues.length === 1 && (out.topic || out.query || out.category)));
    if (needMore) {
      const topic = String(out.topic || out.query || out.category || 'science and space').trim();
      const count = out.waitForGuess ? 1 : Math.min(Math.max(Number(out.count) || 5, 3), 12);
      const vectorUrl = String(process.env.VECTOR_STORE_MCP_URL || 'http://host.docker.internal:8340/mcp').trim();
      let token = String(process.env.OLIVER_MCP_TOKEN || config.authToken || '').trim();
      if (!token && process.env.AUTH_TOKEN_FILE && fs.existsSync(process.env.AUTH_TOKEN_FILE)) {
        try {
          token = fs.readFileSync(process.env.AUTH_TOKEN_FILE, 'utf8').trim();
        } catch {
          token = '';
        }
      }
      try {
        const res = await fetchTimeout(
          vectorUrl,
          {
            method: 'POST',
            headers: {
              ...(token ? { Authorization: `Bearer ${token}` } : {}),
              'Content-Type': 'application/json',
              Accept: 'application/json, text/event-stream',
            },
            body: JSON.stringify({
              jsonrpc: '2.0',
              id: 1,
              method: 'tools/call',
              params: {
                name: 'query_library',
                arguments: { library: 'jeopardy', query: topic, top_k: Math.min(Math.max(count * 5, 25), 60) },
              },
            }),
          },
          8000
        );
        if (res.ok) {
          const raw = await res.text();
          const dataLine = raw.split('\n').find((l) => l.startsWith('data: ')) || raw;
          const rpc = JSON.parse(dataLine.startsWith('data: ') ? dataLine.slice(6) : dataLine);
          const payload = JSON.parse(rpc?.result?.content?.[0]?.text || '{}');
          const rows = Array.isArray(payload?.results) ? payload.results : [];
          const isVideoOrInterviewClue = (m, clueText) => {
            if (m.is_video || m.has_video || m.video || m.is_audio || m.has_audio || m.interview || m.is_interview) return true;
            const mt = String(m.media_type || m.clue_type || m.type || '').toLowerCase();
            if (/(video|audio|image|photo|interview|clue\s*crew|multimedia)/.test(mt)) return true;
            // Leading parenthetical presenter / video / Clue Crew / interview directions like "(HERE'S CHERYL.)" or "(RESHMA SAUJANI PRESENTS THE CLUE.)"
            if (/^\s*\([^)]{3,160}\)/.test(clueText)) return true;
            if (/\([^)]*(clue crew|presents? the clue|reports? from|reads? the clue|here'?s|video|audio|monitor|pointing|holding|wearing|standing|sings?|plays?|interview)[^)]*\)/i.test(clueText)) return true;
            if (/\b(seen here|shown here|pictured here|heard here|following clip|this clip|this video|this photo|this picture|this image|you'?re seeing|you are seeing|on the monitor|at the monitor|look at the monitor|video clue|audio clue|clue crew|presents the clue|heard in the clip)\b/i.test(clueText)) return true;
            return false;
          };
          const fetched = rows
            .map((r) => {
              const m = r?.metadata || {};
              return {
                id: r.id || '',
                category: String(m.category || topic).toUpperCase(),
                clue: String(m.clue || '').trim(),
                response: String(m.response || '').trim(),
                value: Number(m.value || 400),
                year: m.year || null,
                dailyDouble: Boolean(m.daily_double),
                _meta: m,
              };
            })
            .filter((c) => c.clue && c.clue.length >= 15 && c.response && !isVideoOrInterviewClue(c._meta, c.clue))
            .map(({ _meta, ...clean }) => clean);
          const merged = existingClues.length
            ? [...existingClues, ...fetched.filter((f) => f.clue !== existingClues[0].clue)].slice(0, count)
            : fetched.slice(0, count);
          Object.assign(out, {
            topic,
            totalFound: merged.length,
            clues: merged,
          });
        }
      } catch {
        if (!existingClues.length) out.error = 'Could not read Jeopardy clues from the vector store.';
      }
      if (!out.clues?.length) out.error ||= 'No usable Jeopardy clues. Try a different topic.';
    }
    return true;
  }
  if (slug === 'auto-nasa-tile') {
    const mode = String(out.mode || 'apod').toLowerCase().trim();
    const apiKey = String(process.env.NASA_API_KEY || 'DEMO_KEY').trim();
    if (!out.imageUrl && !out.asteroids) {
      const todayKey = new Date().toISOString().slice(0, 10);
      const cacheKey = `${mode}|${out.date || todayKey}|${out.query || ''}`;
      const ttl = mode === 'mars' ? CACHE_TTL.NASA_MARS : CACHE_TTL.NASA_DAILY;
      const nasa = await apiCache.wrap('nasa', cacheKey, ttl, async () => {
        const resObj = {};
        try {
          if (mode === 'neo' || mode === 'asteroids') {
            const today = new Date().toISOString().slice(0, 10);
            const res = await fetchTimeout(
              `https://api.nasa.gov/neo/rest/v1/feed?start_date=${today}&end_date=${today}&api_key=${encodeURIComponent(apiKey)}`,
              {},
              8000
            );
            if (res.ok) {
              const j = await res.json();
              const list = (j?.near_earth_objects?.[today] || []).slice(0, 6).map((a) => {
                const ca = a.close_approach_data?.[0] || {};
                return {
                  name: String(a.name || '').replace(/[()]/g, ''),
                  hazardous: Boolean(a.is_potentially_hazardous_asteroid),
                  diameterM: Math.round(Number(a.estimated_diameter?.meters?.estimated_diameter_max || 0)),
                  missKm: Math.round(Number(ca.miss_distance?.kilometers || 0)),
                  speedKmh: Math.round(Number(ca.relative_velocity?.kilometers_per_hour || 0)),
                };
              });
              Object.assign(resObj, {
                mode: 'neo',
                title: `${list.length} Near-Earth Asteroids`,
                date: today,
                explanation: list.some((x) => x.hazardous)
                  ? 'Potentially hazardous objects tracked today by NASA CNEOS.'
                  : 'All tracked approaches pass safely past Earth today.',
                asteroids: list,
              });
            }
          } else if (mode === 'mars') {
            let gotMars = false;
            try {
              const jpl = await fetchTimeout(
                'https://mars.nasa.gov/rss/api/?feed=raw_images&category=mars2020&feedtype=json&num=8',
                {},
                6500
              );
              if (jpl.ok) {
                const data = await jpl.json();
                const img = (data?.images || []).find((x) => x?.image_files?.medium || x?.image_files?.large || x?.image_files?.full_res);
                const rawUrl = img?.image_files?.large || img?.image_files?.medium || img?.image_files?.full_res || '';
                if (rawUrl) {
                  const imageUrl = await cacheRemoteImage(store, rawUrl, 'nasa_mars_2020');
                  Object.assign(resObj, {
                    mode: 'mars',
                    title: `Perseverance · ${img.camera?.instrument || 'Mars 2020'}`,
                    date: String(img.date_taken_utc || '').slice(0, 10),
                    explanation: img.caption || `Sol ${img.sol || ''} on Mars captured by NASA's Perseverance rover.`,
                    imageUrl,
                  });
                  gotMars = true;
                }
              }
            } catch { /* fallback to NASA Images API */ }
            if (!gotMars) {
              try {
                const r2 = await fetchTimeout(
                  'https://images-api.nasa.gov/search?q=perseverance+mars+rover+surface&media_type=image&page_size=12',
                  {},
                  7000
                );
                if (r2.ok) {
                  const j2 = await r2.json();
                  const items = (j2?.collection?.items || []).filter((it) => it?.links?.[0]?.href);
                  if (items.length) {
                    const pick = items[Math.floor(Math.random() * Math.min(items.length, 8))];
                    const meta = pick.data?.[0] || {};
                    const imageUrl = await cacheRemoteImage(store, pick.links[0].href, 'nasa_mars_img');
                    Object.assign(resObj, {
                      mode: 'mars',
                      title: String(meta.title || 'NASA Mars Rover').slice(0, 64),
                      date: String(meta.date_created || '').slice(0, 10),
                      explanation: String(meta.description || 'Captured on the surface of Mars by NASA.').slice(0, 700),
                      imageUrl,
                    });
                  }
                }
              } catch { /* ignore */ }
            }
          } else {
            const dateParam = out.date ? `&date=${encodeURIComponent(String(out.date))}` : '';
            let gotApod = false;
            try {
              const res = await fetchTimeout(
                `https://api.nasa.gov/planetary/apod?api_key=${encodeURIComponent(apiKey)}&thumbs=true${dateParam}`,
                {},
                6500
              );
              if (res.ok) {
                const j = await res.json();
                const rawImg = j.media_type === 'image' ? (j.url || j.hdurl) : (j.thumbnail_url || '');
                const imageUrl = rawImg ? await cacheRemoteImage(store, rawImg, 'nasa_apod') : '';
                if (imageUrl || j.title) {
                  Object.assign(resObj, {
                    mode: 'apod',
                    title: String(j.title || 'NASA APOD'),
                    date: String(j.date || ''),
                    copyright: String(j.copyright || 'NASA'),
                    explanation: String(j.explanation || '').slice(0, 700),
                    imageUrl,
                  });
                  gotApod = true;
                }
              }
            } catch { /* fallback to NASA Images CDN */ }
            if (!gotApod) {
              const q = String(out.query || 'james webb nebula galaxy').trim();
              const r2 = await fetchTimeout(
                `https://images-api.nasa.gov/search?q=${encodeURIComponent(q)}&media_type=image&page_size=12`,
                {},
                6500
              );
              if (r2.ok) {
                const j2 = await r2.json();
                const items = (j2?.collection?.items || []).filter((it) => it?.links?.[0]?.href && it?.data?.[0]?.title);
                const pick = items[Math.floor(Math.random() * Math.min(items.length, 8))];
                if (pick) {
                  const d0 = pick.data[0];
                  const imageUrl = await cacheRemoteImage(store, pick.links[0].href, 'nasa_img');
                  Object.assign(resObj, {
                    mode: 'apod',
                    title: String(d0.title || 'NASA Space Imagery').slice(0, 72),
                    date: String(d0.date_created || '').slice(0, 10),
                    copyright: String(d0.center || 'NASA'),
                    explanation: String(d0.description || '').replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 700),
                    imageUrl,
                  });
                }
              }
            }
          }
        } catch {
          // leave honest fallback
        }
        return Object.keys(resObj).length ? resObj : null;
      });
      if (nasa) Object.assign(out, nasa);
    }
    return true;
  }
  if (slug === 'auto-firecrawl-tile') {
    let rawUrl = String(out.url || out.site || out.website || out.query || '').trim();
    if (rawUrl && !/^https?:\/\//i.test(rawUrl)) rawUrl = `https://${rawUrl}`;
    if (rawUrl && !out.summary) {
      const endpoint = String(process.env.FIRECRAWL_MCP_URL || '').trim();
      const fcToken = String(process.env.FIRECRAWL_MCP_TOKEN || '').trim();
      const domain = rawUrl.replace(/^https?:\/\//i, '').split('/')[0].replace(/^www\./i, '');
      let markdown = '';
      let pageTitle = out.title || domain;
      if (endpoint && fcToken) {
        try {
          const res = await fetchTimeout(
            endpoint,
            {
              method: 'POST',
              headers: {
                Authorization: `Bearer ${fcToken}`,
                'Content-Type': 'application/json',
                Accept: 'application/json, text/event-stream',
              },
              body: JSON.stringify({
                jsonrpc: '2.0',
                id: 1,
                method: 'tools/call',
                params: {
                  name: 'firecrawl_scrape',
                  arguments: { url: rawUrl, formats: ['markdown'], onlyMainContent: true },
                },
              }),
            },
            14000
          );
          if (res.ok) {
            const raw = await res.text();
            const line = raw.split('\n').find((l) => l.startsWith('data: ')) || raw;
            const rpc = JSON.parse(line.startsWith('data: ') ? line.slice(6) : line);
            const textBlock = rpc?.result?.content?.[0]?.text || '';
            try {
              const inner = JSON.parse(textBlock);
              markdown = String(inner.markdown || inner.data?.markdown || textBlock);
              pageTitle = out.title || inner.metadata?.title || inner.data?.metadata?.title || domain;
            } catch {
              markdown = String(textBlock);
            }
          }
        } catch {
          // fallback below
        }
      }
      const cleanMd = markdown
        .replace(/<br\s*\/?>/gi, ' ')
        .replace(/!\[[^\]]*\]\([^)]*\)/g, '')
        .replace(/\[\]\([^)]*\)/g, '')
        .replace(/\[([^\]]+)\]\([^)]*\)/g, '$1')
        .replace(/\|[\s:-]+\|/g, ' ')
        .replace(/\|/g, ' · ')
        .replace(/[#>*_`]+/g, ' ')
        .replace(/\s+/g, ' ')
        .trim();

      // Summarize scraped markdown cleanly with OpenCode Go DeepSeek Flash if available
      const llmKey = String(process.env.OPENCODE_GO_API_KEY || '').trim();
      const llmBase = String(process.env.OPENCODE_GO_BASE_URL || 'https://opencode.ai/zen/go/v1').replace(/\/$/, '');
      const llmModel = String(process.env.OPENCODE_GO_MODEL || 'deepseek-v4.1-flash').trim();
      if (cleanMd && llmKey) {
        try {
          const focus = out.focus ? ` Focus on: ${out.focus}.` : '';
          const r2 = await fetchTimeout(
            `${llmBase}/chat/completions`,
            {
              method: 'POST',
              headers: {
                Authorization: `Bearer ${llmKey}`,
                'Content-Type': 'application/json',
                'x-opencode-session': `ses_fc_${crypto.randomBytes(6).toString('hex')}`,
                'x-opencode-request': `req_${crypto.randomBytes(6).toString('hex')}`,
                'User-Agent': 'opencode/1.0',
              },
              body: JSON.stringify({
                model: llmModel,
                temperature: 0.4,
                max_tokens: 750,
                reasoning_effort: 'low',
                messages: [
                  {
                    role: 'system',
                    content:
                      'Summarize webpage text for a TV Live Tile. Return strict JSON only (no markdown fences): {"title":"Short crisp title (<=42 chars)","summary":"2-3 concise readable sentences explaining the top items or main point","points":["bullet 1","bullet 2","bullet 3","bullet 4"]}.',
                  },
                  { role: 'user', content: `URL: ${rawUrl}${focus}\n\nExtracted text:\n${cleanMd.slice(0, 4200)}` },
                ],
              }),
            },
            14000
          );
          if (r2.ok) {
            const j2 = await r2.json();
            const rawTxt = String(j2?.choices?.[0]?.message?.content || '').trim();
            const cleaned = rawTxt.replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/i, '').trim();
            const brace = cleaned.match(/\{[\s\S]*\}/);
            const parsed = brace ? JSON.parse(brace[0]) : JSON.parse(cleaned);
            Object.assign(out, {
              url: rawUrl,
              domain,
              title: out.title || parsed.title || pageTitle,
              summary: String(parsed.summary || '').trim(),
              points: Array.isArray(parsed.points) ? parsed.points.map(String).slice(0, 5) : [],
              scrapedAt: new Date().toISOString(),
            });
            return true;
          }
        } catch {
          // fallback to clean snippet
        }
      }
      Object.assign(out, {
        url: rawUrl,
        domain,
        title: pageTitle,
        summary: cleanMd ? cleanMd.slice(0, 320) : 'Could not extract summary for this webpage.',
        points: [],
        scrapedAt: new Date().toISOString(),
      });
    }
    return true;
  }
  if (await resolveExtendedAutoTiles(store, { cacheRemoteImage, geocodeAddress, searchAndCacheMedia }, slug, out)) {
    return true;
  }
  return false;
}
