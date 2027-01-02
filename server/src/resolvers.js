import { qrData } from './qr.js';
import crypto from 'node:crypto';
import { config } from './config.js';
import { validateSafeRemoteUrl } from './security.js';
import { quote } from './quotes.js';
import { resolveExtraAutoTiles } from './resolvers-extra.js';
import { resolveMcpTileView } from './oliver-mcp-views.js';
import { apiCache, CACHE_TTL } from './api-cache.js';

async function fetchWithTimeout(url, options = {}, timeoutMs = 8000) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(url, { ...options, signal: controller.signal });
  } finally {
    clearTimeout(timer);
  }
}

export async function searchAndCacheMedia(store, { query, kind = 'photo', limit = 6, cacheCount = 2 }) {
  const searchQ = kind === 'gif' && !/\bgif\b/i.test(query) ? `${query} animated gif` : query;
  const candidates = [];

  // Optional Pixabay API key (if configured)
  const pixabayKey = process.env.PIXABAY_API_KEY;
  if (pixabayKey && kind !== 'gif') {
    try {
      const res = await fetchWithTimeout(
        `https://pixabay.com/api/?key=${encodeURIComponent(pixabayKey)}&q=${encodeURIComponent(query)}&image_type=photo&safesearch=true&per_page=${Math.max(limit, 6)}`
      );
      if (res.ok) {
        const j = await res.json();
        for (const h of j.hits || []) {
          if (h.largeImageURL) {
            candidates.push({ title: h.tags || query, sourceUrl: h.largeImageURL, isGif: false, source: 'pixabay' });
          }
        }
      }
    } catch { /* fallback */ }
  }

  // Optional Unsplash & Pexels API keys for high-res photos (if configured in Docker media-apis.env)
  const unsplashKey = process.env.UNSPLASH_ACCESS_KEY;
  if (unsplashKey && kind !== 'gif' && candidates.length < limit) {
    try {
      const res = await fetchWithTimeout(
        `https://api.unsplash.com/search/photos?query=${encodeURIComponent(query)}&per_page=${Math.max(limit, 6)}&orientation=landscape`,
        { headers: { Authorization: `Client-ID ${unsplashKey}` } }
      );
      if (res.ok) {
        const j = await res.json();
        for (const p of j.results || []) {
          const u = p.urls?.regular || p.urls?.full;
          if (u) candidates.push({ title: p.alt_description || p.description || query, sourceUrl: u, isGif: false, source: 'unsplash' });
        }
      }
    } catch { /* fallback */ }
  }

  const pexelsKey = process.env.PEXELS_API_KEY;
  if (pexelsKey && kind !== 'gif' && candidates.length < limit) {
    try {
      const res = await fetchWithTimeout(
        `https://api.pexels.com/v1/search?query=${encodeURIComponent(query)}&per_page=${Math.max(limit, 6)}`,
        { headers: { Authorization: pexelsKey } }
      );
      if (res.ok) {
        const j = await res.json();
        for (const p of j.photos || []) {
          const u = p.src?.large2x || p.src?.large;
          if (u) candidates.push({ title: p.alt || query, sourceUrl: u, isGif: false, source: 'pexels' });
        }
      }
    } catch { /* fallback */ }
  }

  // Optional Giphy / Tenor API keys for GIFs (if configured)
  const giphyKey = process.env.GIPHY_API_KEY;
  if (giphyKey && kind === 'gif') {
    try {
      const res = await fetchWithTimeout(
        `https://api.giphy.com/v1/gifs/search?api_key=${encodeURIComponent(giphyKey)}&q=${encodeURIComponent(query)}&limit=${Math.max(limit, 6)}&rating=pg-13`
      );
      if (res.ok) {
        const j = await res.json();
        for (const g of j.data || []) {
          const u = g.images?.downsized_medium?.url || g.images?.original?.url;
          if (u) candidates.push({ title: g.title || query, sourceUrl: u, isGif: true, source: 'giphy' });
        }
      }
    } catch { /* fallback */ }
  }

  const tenorKey = process.env.TENOR_API_KEY;
  if (tenorKey && kind === 'gif') {
    try {
      const res = await fetchWithTimeout(
        `https://tenor.googleapis.com/v2/search?key=${encodeURIComponent(tenorKey)}&q=${encodeURIComponent(query)}&limit=${Math.max(limit, 6)}&media_filter=gif`
      );
      if (res.ok) {
        const j = await res.json();
        for (const r of j.results || []) {
          const u = r.media_formats?.gif?.url || r.media_formats?.mediumgif?.url;
          if (u) candidates.push({ title: r.content_description || query, sourceUrl: u, isGif: true, source: 'tenor' });
        }
      }
    } catch { /* fallback */ }
  }

  // Primary zero-key engine: Oliver's local SearXNG image search
  if (config.searxngUrl && candidates.length < limit) {
    try {
      const res = await fetchWithTimeout(
        `${config.searxngUrl}/search?q=${encodeURIComponent(searchQ)}&categories=images&format=json`,
        { headers: { Accept: 'application/json' } },
        7500
      );
      if (res.ok) {
        const json = await res.json();
        for (const r of json.results || []) {
          const imgUrl = r.img_src || r.thumbnail_src || '';
          if (!imgUrl.startsWith('http://') && !imgUrl.startsWith('https://')) continue;
          const lower = imgUrl.toLowerCase();
          const isGif = lower.includes('.gif') || /giphy|tenor/i.test(lower);
          if (kind === 'gif' && !isGif) continue;
          candidates.push({
            title: String(r.title || query).slice(0, 120),
            sourceUrl: imgUrl,
            isGif,
            source: r.source || r.engine || 'searxng',
          });
        }
      }
    } catch { /* fallback */ }
  }

  // Zero-key Wikipedia page image fallback for photos
  if (candidates.length < limit && kind !== 'gif') {
    try {
      const wpUrl = `https://en.wikipedia.org/w/api.php?action=query&generator=search&gsrsearch=${encodeURIComponent(query)}&gsrlimit=6&prop=pageimages&piprop=original|thumbnail&pithumbsize=1280&format=json`;
      const res = await fetchWithTimeout(wpUrl, { headers: { 'User-Agent': 'HermesDisplay/1.0' } }, 6500);
      if (res.ok) {
        const json = await res.json();
        for (const page of Object.values(json?.query?.pages || {})) {
          const imgUrl = page?.thumbnail?.source || page?.original?.source;
          if (imgUrl && imgUrl.startsWith('https://')) {
            candidates.push({
              title: page.title || query,
              sourceUrl: imgUrl,
              isGif: imgUrl.toLowerCase().endsWith('.gif'),
              source: 'wikipedia',
            });
          }
        }
      }
    } catch { /* ignore */ }
  }

  const seen = new Set();
  const unique = candidates.filter((c) => !seen.has(c.sourceUrl) && seen.add(c.sourceUrl));

  const results = [];
  let cached = 0;
  for (const item of unique) {
    if (results.length >= limit) break;
    let localUrl = null;
    if (cached < cacheCount) {
      try {
        await validateSafeRemoteUrl(item.sourceUrl);
        const res = await fetchWithTimeout(
          item.sourceUrl,
          {
            redirect: 'follow',
            headers: {
              'User-Agent': 'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 Chrome/126.0.0.0 Safari/537.36',
              Accept: 'image/avif,image/webp,image/gif,image/png,image/jpeg,*/*;q=0.8',
            },
          },
          5500
        );
        const ct = (res.headers.get('content-type') || '').split(';')[0].trim().toLowerCase();
        if (res.ok && ct.startsWith('image/')) {
          const buf = Buffer.from(await res.arrayBuffer());
          if (buf.length > 1500 && buf.length <= 15 * 1024 * 1024) {
            const ext = ct.includes('gif') ? '.gif' : ct.includes('png') ? '.png' : ct.includes('webp') ? '.webp' : '.jpg';
            const asset = store.saveAsset({
              filename: `media_${query.slice(0, 24)}${ext}`,
              mimeType: ct,
              buffer: buf,
              description: item.title,
            });
            localUrl = asset.url;
            cached += 1;
          }
        }
      } catch { /* try next */ }
    }
    results.push({
      title: item.title,
      url: localUrl || item.sourceUrl,
      cachedLocally: Boolean(localUrl),
      sourceUrl: item.sourceUrl,
      isGif: item.isGif || Boolean(localUrl && localUrl.endsWith('.gif')),
      source: item.source,
    });
  }

  return { query, kind, count: results.length, cachedCount: cached, items: results };
}

async function fetchWikiSummary(store, topic) {
  const searchRes = await fetchWithTimeout(
    `https://en.wikipedia.org/w/api.php?action=opensearch&search=${encodeURIComponent(topic)}&limit=1&format=json`,
    { headers: { 'User-Agent': 'HermesDisplay/1.0' } }
  );
  let title = topic;
  if (searchRes.ok) {
    const arr = await searchRes.json();
    if (Array.isArray(arr?.[1]) && arr[1][0]) title = arr[1][0];
  }
  const sumRes = await fetchWithTimeout(
    `https://en.wikipedia.org/api/rest_v1/page/summary/${encodeURIComponent(title.replace(/ /g, '_'))}`,
    { headers: { 'User-Agent': 'HermesDisplay/1.0' } }
  );
  if (!sumRes.ok) return { title, summary: `Topic: ${topic}`, imageUrl: '' };
  const j = await sumRes.json();
  let imageUrl = j.thumbnail?.source || j.originalimage?.source || '';
  if (imageUrl) {
    try {
      await validateSafeRemoteUrl(imageUrl);
      const ir = await fetchWithTimeout(imageUrl, { headers: { 'User-Agent': 'HermesDisplay/1.0' } }, 5000);
      const ct = (ir.headers.get('content-type') || '').split(';')[0].trim().toLowerCase();
      if (ir.ok && ct.startsWith('image/')) {
        const buf = Buffer.from(await ir.arrayBuffer());
        if (buf.length > 1000) {
          const ext = ct.includes('png') ? '.png' : ct.includes('webp') ? '.webp' : '.jpg';
          imageUrl = store.saveAsset({ filename: `wiki_${title.slice(0, 20)}${ext}`, mimeType: ct, buffer: buf }).url;
        }
      }
    } catch { /* keep remote url */ }
  }
  return {
    title: j.title || title,
    subtitle: j.description || 'Wikipedia',
    summary: j.extract || '',
    imageUrl,
  };
}

async function fetchOpenTrivia(amount = 5) {
  const res = await fetchWithTimeout(
    `https://opentdb.com/api.php?amount=${Math.min(Math.max(Number(amount) || 5, 1), 10)}&type=multiple`
  );
  if (!res.ok) return [];
  const j = await res.json();
  const dec = (s) =>
    String(s || '')
      .replace(/&quot;/g, '"')
      .replace(/&#039;/g, "'")
      .replace(/&amp;/g, '&')
      .replace(/&lt;/g, '<')
      .replace(/&gt;/g, '>');
  return (j.results || []).map((q) => {
    const all = [...(q.incorrect_answers || []).map(dec), dec(q.correct_answer)].sort(() => Math.random() - 0.5);
    return {
      category: dec(q.category),
      question: dec(q.question),
      answer: dec(q.correct_answer),
      choices: all,
      correctIndex: all.indexOf(dec(q.correct_answer)),
    };
  });
}

export async function searchPixabayVideos(query, limit = 4) {
  const key = process.env.PIXABAY_API_KEY;
  if (!key) return [];
  try {
    const res = await fetchWithTimeout(
      `https://pixabay.com/api/videos/?key=${encodeURIComponent(key)}&q=${encodeURIComponent(String(query))}&safesearch=true&per_page=${Math.max(limit, 6)}`,
      {},
      7500
    );
    if (!res.ok) return [];
    const j = await res.json();
    const out = [];
    for (const h of j.hits || []) {
      const mp4 = h.videos?.medium?.url || h.videos?.small?.url || h.videos?.tiny?.url || '';
      if (!mp4) continue;
      out.push({
        title: h.tags || String(query),
        videoUrl: mp4,
        posterUrl: h.videos?.medium?.thumbnail || h.videos?.small?.thumbnail || '',
        duration: h.duration || 0,
        source: 'pixabay-video',
      });
      if (out.length >= limit) break;
    }
    return out;
  } catch {
    return [];
  }
}

async function cacheRemoteImage(store, imgUrl, prefix = 'img', timeoutMs = 6500) {
  if (!imgUrl || typeof imgUrl !== 'string') return '';
  try {
    await validateSafeRemoteUrl(imgUrl);
    const res = await fetchWithTimeout(
      imgUrl,
      {
        redirect: 'follow',
        headers: {
          'User-Agent': 'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 Chrome/126.0.0.0 Safari/537.36',
          Accept: 'image/avif,image/webp,image/gif,image/png,image/jpeg,*/*;q=0.8',
        },
      },
      timeoutMs
    );
    const ct = (res.headers.get('content-type') || '').split(';')[0].trim().toLowerCase();
    if (!res.ok || !ct.startsWith('image/')) return imgUrl;
    const buf = Buffer.from(await res.arrayBuffer());
    if (buf.length < 800 || buf.length > 15 * 1024 * 1024) return imgUrl;
    const ext = ct.includes('gif') ? '.gif' : ct.includes('png') ? '.png' : ct.includes('webp') ? '.webp' : '.jpg';
    return store.saveAsset({ filename: `${prefix.slice(0, 24)}${ext}`, mimeType: ct, buffer: buf }).url;
  } catch {
    return imgUrl;
  }
}

async function fetchTmdb(store, { query, person, poster }) {
  const key = process.env.TMDB_API_KEY;
  if (!key) return null;
  const rawQ = String(person || query || '').trim();
  if (!rawQ) return null;

  // Strip trailing year like "Arrival (2016)" or "Arrival 2016" and media words ("movie", "film") so TMDB matches reliably
  let year = '';
  let q = rawQ;
  if (!person) {
    const paren = q.match(/\s*\(((?:19|20)\d{2})\)\s*$/);
    if (paren) {
      year = paren[1];
      q = q.slice(0, paren.index).trim();
    } else {
      const bare = q.match(/\s+((?:19|20)\d{2})\s*$/);
      // Avoid stripping years that are part of the title itself like "Blade Runner 2049" or "2001"
      if (bare && Number(bare[1]) <= new Date().getFullYear() + 2 && q.slice(0, bare.index).trim().length >= 3 && !/blade runner|space odyssey|1984/i.test(q)) {
        year = bare[1];
        q = q.slice(0, bare.index).trim();
      }
    }
    q = q.replace(/\s+\b(movie|film|tv show|tv series|series)\b$/i, '').trim() || q;
  }

  let hit = null;
  const queryEndpoint = async (endpoint, term, extra = '') => {
    try {
      const res = await fetchWithTimeout(
        `https://api.themoviedb.org/3/${endpoint}?api_key=${encodeURIComponent(key)}&query=${encodeURIComponent(term)}&include_adult=false${extra}`,
        {},
        7500
      );
      if (!res.ok) return null;
      const j = await res.json();
      const results = Array.isArray(j.results) ? j.results : [];
      // Prefer results with backdrop/poster/profile art
      return results.find((r) => r.backdrop_path || r.poster_path || r.profile_path) || results[0] || null;
    } catch {
      return null;
    }
  };

  if (person) {
    hit = await queryEndpoint('search/person', q);
    if (!hit) hit = await queryEndpoint('search/multi', q);
  } else {
    if (year) {
      hit = await queryEndpoint('search/movie', q, `&year=${encodeURIComponent(year)}`);
      if (!hit) hit = await queryEndpoint('search/tv', q, `&first_air_date_year=${encodeURIComponent(year)}`);
    }
    if (!hit) hit = await queryEndpoint('search/movie', q);
    if (!hit) hit = await queryEndpoint('search/multi', q);
    if (!hit && q !== rawQ) hit = await queryEndpoint('search/multi', rawQ);
    if (!hit) {
      // Fallback: if a long descriptive query missed (e.g. "Arrival by Denis Villeneuve"), try before "by"/"-"
      const shortQ = q.split(/\s+(?:by|directed by|-|—|:)\s+/i)[0].trim();
      if (shortQ && shortQ !== q) hit = await queryEndpoint('search/movie', shortQ);
    }
  }
  if (poster && !hit?.poster_path) throw new Error("No official poster found for " + rawQ);
  if (!hit) {
    // Graceful photo fallback so a movie tile NEVER renders as a blank dark "Cinema" box
    const found = await searchAndCacheMedia(store, { query: `${q} film`, kind: 'photo', limit: 2, cacheCount: 1 });
    const img = found.items[0]?.url || '';
    return {
      title: q,
      subtitle: year || '',
      year,
      rating: '',
      overview: '',
      imageUrl: img,
      mediaType: 'movie',
    };
  }

  const isPerson = Boolean(person) || hit.media_type === 'person' || (Boolean(hit.profile_path) && !hit.title && !hit.backdrop_path);
  const imgPath = isPerson ? hit.profile_path : poster ? hit.poster_path : hit.backdrop_path || hit.poster_path;
  const rawImg = imgPath ? `https://image.tmdb.org/t/p/w1280${imgPath}` : '';
  let imageUrl = rawImg ? await cacheRemoteImage(store, rawImg, `tmdb_${q}`) : '';
  if (poster && !imageUrl) throw new Error("Could not load official poster for " + rawQ);
  if (!imageUrl) {
    const found = await searchAndCacheMedia(store, { query: `${hit.title || hit.name || q} movie`, kind: 'photo', limit: 2, cacheCount: 1 });
    imageUrl = found.items[0]?.url || '';
  }

  if (isPerson) {
    const knownFor = (hit.known_for || []).map((k) => k.title || k.name).filter(Boolean).slice(0, 4);
    let bio = '';
    try {
      const det = await fetchWithTimeout(`https://api.themoviedb.org/3/person/${hit.id}?api_key=${encodeURIComponent(key)}`, {}, 5000);
      if (det.ok) bio = (await det.json()).biography || '';
    } catch { /* ignore */ }
    return {
      title: hit.name || q,
      subtitle: hit.known_for_department || 'Actor',
      year: '',
      rating: hit.popularity ? `${Math.round(hit.popularity)} Pop` : '',
      overview: bio || (knownFor.length ? `Known for: ${knownFor.join(', ')}` : ''),
      knownFor,
      imageUrl,
      mediaType: 'person',
    };
  }

  const dateStr = hit.release_date || hit.first_air_date || '';
  return {
    title: hit.title || hit.name || q,
    subtitle: [dateStr ? dateStr.slice(0, 4) : '', hit.vote_average ? `★ ${hit.vote_average.toFixed(1)}` : ''].filter(Boolean).join(' · '),
    year: dateStr ? dateStr.slice(0, 4) : '',
    rating: hit.vote_average ? `★ ${hit.vote_average.toFixed(1)}` : '',
    overview: hit.overview || '',
    imageUrl,
    mediaType: hit.media_type || 'movie',
  };
}

async function generateGeminiImage(store, prompt) {
  const key = process.env.GEMINI_API_KEY;
  if (!key || !prompt) return null;
  const cleanPrompt = String(prompt).trim();

  const endpoints = [
    // Vertex AI Express Mode (supports AQ.* keys)
    {
      url: `https://aiplatform.googleapis.com/v1/publishers/google/models/gemini-2.5-flash-image:generateContent?key=${encodeURIComponent(key)}`,
      body: {
        contents: [{ role: 'user', parts: [{ text: `Generate a vivid, high-contrast cinematic widescreen artwork (no text overlays): ${cleanPrompt}` }] }],
        generationConfig: { responseModalities: ['IMAGE', 'TEXT'] },
      },
    },
    {
      url: `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash-image:generateContent?key=${encodeURIComponent(key)}`,
      body: {
        contents: [{ parts: [{ text: `Generate a vivid, high-contrast cinematic widescreen artwork (no text overlays): ${cleanPrompt}` }] }],
        generationConfig: { responseModalities: ['IMAGE', 'TEXT'] },
      },
    },
    {
      url: `https://generativelanguage.googleapis.com/v1beta/models/imagen-3.0-generate-002:predict?key=${encodeURIComponent(key)}`,
      body: {
        instances: [{ prompt: cleanPrompt }],
        parameters: { sampleCount: 1, aspectRatio: '16:9' },
      },
    },
  ];

  for (const ep of endpoints) {
    try {
      const res = await fetchWithTimeout(
        ep.url,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(ep.body),
        },
        22000
      );
      if (!res.ok) continue;
      const j = await res.json();
      // Check generateContent inlineData
      const parts = j?.candidates?.[0]?.content?.parts || [];
      for (const p of parts) {
        const b64 = p.inlineData?.data || p.inline_data?.data;
        const mime = p.inlineData?.mimeType || p.inline_data?.mime_type || 'image/png';
        if (b64) {
          const buf = Buffer.from(b64, 'base64');
          const ext = mime.includes('jpeg') || mime.includes('jpg') ? '.jpg' : mime.includes('webp') ? '.webp' : '.png';
          const asset = store.saveAsset({ filename: `imagine_${cleanPrompt.slice(0, 20)}${ext}`, mimeType: mime, buffer: buf, description: cleanPrompt });
          return { imageUrl: asset.url, prompt: cleanPrompt, model: 'gemini-image' };
        }
      }
      // Check Imagen predict bytesBase64Encoded
      const pred = j?.predictions?.[0]?.bytesBase64Encoded;
      if (pred) {
        const buf = Buffer.from(pred, 'base64');
        const asset = store.saveAsset({ filename: `imagine_${cleanPrompt.slice(0, 20)}.png`, mimeType: 'image/png', buffer: buf, description: cleanPrompt });
        return { imageUrl: asset.url, prompt: cleanPrompt, model: 'imagen' };
      }
    } catch { /* try next endpoint */ }
  }
  return null;
}

async function fetchYouTubeVideo(store, query) {
  const key = process.env.YOUTUBE_API_KEY;
  if (!key || !query) return null;
  const res = await fetchWithTimeout(
    `https://www.googleapis.com/youtube/v3/search?part=snippet&type=video&maxResults=4&safeSearch=moderate&q=${encodeURIComponent(String(query))}&key=${encodeURIComponent(key)}`,
    {},
    7500
  );
  if (!res.ok) return null;
  const j = await res.json();
  const item = (j.items || [])[0];
  if (!item?.id?.videoId) return null;
  const sn = item.snippet || {};
  const rawThumb = sn.thumbnails?.maxres?.url || sn.thumbnails?.high?.url || sn.thumbnails?.medium?.url || `https://i.ytimg.com/vi/${item.id.videoId}/hqdefault.jpg`;
  const imageUrl = await cacheRemoteImage(store, rawThumb, `yt_${item.id.videoId}`);
  const dec = (s) => String(s || '').replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&amp;/g, '&');
  return {
    videoId: item.id.videoId,
    title: dec(sn.title || query),
    channel: dec(sn.channelTitle || 'YouTube'),
    description: dec(sn.description || ''),
    publishedAt: sn.publishedAt || '',
    imageUrl,
    watchUrl: `https://www.youtube.com/watch?v=${item.id.videoId}`,
  };
}

const ESPN_LEAGUES = {
  nfl: { path: 'football/nfl', label: 'NFL' },
  nba: { path: 'basketball/nba', label: 'NBA' },
  mlb: { path: 'baseball/mlb', label: 'MLB' },
  nhl: { path: 'hockey/nhl', label: 'NHL' },
  mls: { path: 'soccer/usa.1', label: 'MLS' },
  ncaaf: { path: 'football/college-football', label: 'NCAAF' },
  ncaam: { path: 'basketball/mens-college-basketball', label: 'NCAAM' },
};

async function fetchEspnSports({ team = '', league = '' }) {
  const normLeague = String(league || '').toLowerCase().trim();
  const teamQ = String(team || '').toLowerCase().trim();
  const toCheck = normLeague && ESPN_LEAGUES[normLeague]
    ? [ESPN_LEAGUES[normLeague]]
    : [ESPN_LEAGUES.nfl, ESPN_LEAGUES.nba, ESPN_LEAGUES.nhl, ESPN_LEAGUES.mlb];

  const allGames = [];
  for (const lg of toCheck) {
    try {
      const res = await fetchWithTimeout(`https://site.api.espn.com/apis/site/v2/sports/${lg.path}/scoreboard`, {}, 6500);
      if (!res.ok) continue;
      const j = await res.json();
      for (const ev of j.events || []) {
        const comp = ev.competitions?.[0];
        const cs = comp?.competitors || [];
        if (cs.length < 2) continue;
        const home = cs.find((c) => c.homeAway === 'home') || cs[0];
        const away = cs.find((c) => c.homeAway === 'away') || cs[1];
        const g = {
          league: lg.label,
          name: ev.shortName || ev.name || '',
          status: comp?.status?.type?.shortDetail || ev.status?.type?.description || '',
          state: comp?.status?.type?.state || 'pre',
          home: home.team?.shortDisplayName || home.team?.displayName || 'Home',
          homeAbbr: home.team?.abbreviation || '',
          homeScore: home.score ?? '0',
          homeColor: home.team?.color ? `#${home.team.color}` : '',
          away: away.team?.shortDisplayName || away.team?.displayName || 'Away',
          awayAbbr: away.team?.abbreviation || '',
          awayScore: away.score ?? '0',
          awayColor: away.team?.color ? `#${away.team.color}` : '',
          matchStr: `${home.team?.displayName || ''} ${away.team?.displayName || ''} ${home.team?.abbreviation || ''} ${away.team?.abbreviation || ''}`.toLowerCase(),
        };
        allGames.push(g);
      }
      if (teamQ && allGames.some((g) => g.matchStr.includes(teamQ))) break;
      if (!teamQ && allGames.length > 0) break;
    } catch { /* next league */ }
  }

  let games = allGames;
  if (teamQ) {
    const matched = allGames.filter((g) => g.matchStr.includes(teamQ));
    if (matched.length) games = matched;
  }
  return {
    league: games[0]?.league || (normLeague ? normLeague.toUpperCase() : 'SPORTS'),
    teamQuery: team,
    games: games.slice(0, 6).map(({ matchStr, ...rest }) => rest),
  };
}

const CRYPTO_ALIASES = {
  btc: 'bitcoin', eth: 'ethereum', sol: 'solana', doge: 'dogecoin',
  ada: 'cardano', xrp: 'ripple', ltc: 'litecoin', avax: 'avalanche-2',
  dot: 'polkadot', matic: 'matic-network', link: 'chainlink', sui: 'sui',
};

async function fetchCryptoCoin(coinInput = 'bitcoin') {
  const raw = String(coinInput || 'bitcoin').toLowerCase().trim();
  const id = CRYPTO_ALIASES[raw] || raw;
  try {
    const res = await fetchWithTimeout(
      `https://api.coingecko.com/api/v3/coins/markets?vs_currency=usd&ids=${encodeURIComponent(id)}&sparkline=true&price_change_percentage=24h`,
      { headers: { Accept: 'application/json' } },
      7000
    );
    if (res.ok) {
      const arr = await res.json();
      const c = arr?.[0];
      if (c) {
        const prices = Array.isArray(c.sparkline_in_7d?.price) ? c.sparkline_in_7d.price : [];
        const step = Math.max(1, Math.floor(prices.length / 28));
        const spark = prices.filter((_, i) => i % step === 0);
        return {
          name: c.name,
          symbol: String(c.symbol || '').toUpperCase(),
          price: Number(c.current_price),
          change24h: Number(c.price_change_percentage_24h || 0),
          high24h: Number(c.high_24h || 0),
          low24h: Number(c.low_24h || 0),
          marketCap: Number(c.market_cap || 0),
          sparkline: spark,
        };
      }
    }
  } catch { /* fallback to coincap */ }

  try {
    const res = await fetchWithTimeout(`https://api.coincap.io/v2/assets/${encodeURIComponent(id)}`, {}, 6500);
    if (res.ok) {
      const d = (await res.json())?.data;
      if (d) {
        return {
          name: d.name,
          symbol: String(d.symbol || '').toUpperCase(),
          price: Number(d.priceUsd),
          change24h: Number(d.changePercent24Hr || 0),
          marketCap: Number(d.marketCapUsd || 0),
          sparkline: [],
        };
      }
    }
  } catch { /* ignore */ }
  return null;
}

async function fetchDictionaryWord(word) {
  const w = String(word || '').trim();
  if (!w) return null;
  const res = await fetchWithTimeout(`https://api.dictionaryapi.dev/api/v2/entries/en/${encodeURIComponent(w)}`, {}, 6500);
  if (!res.ok) return { word: w, phonetic: '', partOfSpeech: '', definition: 'Definition unavailable.', example: '' };
  const arr = await res.json();
  const entry = arr?.[0];
  const meaning = entry?.meanings?.[0];
  const def = meaning?.definitions?.[0];
  const phonetic = entry?.phonetic || (entry?.phonetics || []).find((p) => p.text)?.text || '';
  const extraDefs = (entry?.meanings || []).flatMap((m) =>
    (m.definitions || []).slice(0, 2).map((d) => ({ pos: m.partOfSpeech, def: d.definition, example: d.example || '' }))
  ).slice(0, 4);
  return {
    word: entry?.word || w,
    phonetic,
    partOfSpeech: meaning?.partOfSpeech || '',
    definition: def?.definition || '',
    example: def?.example || '',
    allDefs: extraDefs,
  };
}

async function fetchOpenLibraryBook(store, query) {
  const q = String(query || '').trim();
  if (!q) return null;
  const res = await fetchWithTimeout(
    `https://openlibrary.org/search.json?q=${encodeURIComponent(q)}&limit=3&fields=title,author_name,first_publish_year,cover_i,ratings_average,subject,first_sentence,number_of_pages_median`,
    { headers: { 'User-Agent': 'HermesDisplay/1.0' } },
    7500
  );
  if (!res.ok) return null;
  const j = await res.json();
  const doc = (j.docs || []).find((d) => d.cover_i) || j.docs?.[0];
  if (!doc) return null;
  const rawCover = doc.cover_i ? `https://covers.openlibrary.org/b/id/${doc.cover_i}-L.jpg` : '';
  const coverUrl = rawCover ? await cacheRemoteImage(store, rawCover, `book_${q}`) : '';
  const blurb = Array.isArray(doc.first_sentence) ? doc.first_sentence[0] : doc.first_sentence || '';
  return {
    title: doc.title || q,
    author: Array.isArray(doc.author_name) ? doc.author_name[0] : doc.author_name || '',
    year: doc.first_publish_year || '',
    rating: doc.ratings_average ? `★ ${Number(doc.ratings_average).toFixed(1)}` : '',
    pages: doc.number_of_pages_median || '',
    subjects: Array.isArray(doc.subject) ? doc.subject.slice(0, 4) : [],
    blurb: blurb || (Array.isArray(doc.subject) ? `Themes: ${doc.subject.slice(0, 5).join(', ')}` : ''),
    coverUrl,
  };
}

async function fetchSpaceLive(mode = 'iss') {
  const out = { mode: String(mode || 'iss').toLowerCase() };
  if (out.mode === 'launch' || out.mode === 'launches' || out.mode === 'rocket') {
    try {
      const res = await fetchWithTimeout('https://ll.thespacedevs.com/2.2.0/launch/upcoming/?limit=3', { headers: { 'User-Agent': 'HermesDisplay/1.0' } }, 7500);
      if (res.ok) {
        const j = await res.json();
        const l = j.results?.[0];
        if (l) {
          out.mode = 'launch';
          out.mission = l.name || 'Upcoming Launch';
          out.provider = l.launch_service_provider?.name || '';
          out.pad = l.pad?.name || l.pad?.location?.name || '';
          out.net = l.net || '';
          out.status = l.status?.abbrev || l.status?.name || 'GO';
          out.description = l.mission?.description || '';
          return out;
        }
      }
    } catch { /* fallback to ISS */ }
  }
  try {
    const res = await fetchWithTimeout('https://api.wheretheiss.at/v1/satellites/25544', {}, 6500);
    if (res.ok) {
      const j = await res.json();
      out.mode = 'iss';
      out.lat = Number(j.latitude);
      out.lon = Number(j.longitude);
      out.altitudeKm = Math.round(Number(j.altitude || 420));
      out.velocityKmh = Math.round(Number(j.velocity || 27600));
      out.visibility = j.visibility || 'daylight';
    }
  } catch { /* ignore */ }
  return out;
}

async function fetchJoke(query = '') {
  try {
    if (query) {
      const res = await fetchWithTimeout(`https://icanhazdadjoke.com/search?term=${encodeURIComponent(String(query))}&limit=5`, { headers: { Accept: 'application/json', 'User-Agent': 'HermesDisplay/1.0' } }, 5500);
      if (res.ok) {
        const j = await res.json();
        const pick = (j.results || [])[Math.floor(Math.random() * (j.results?.length || 1))];
        if (pick?.joke) {
          const parts = pick.joke.split(/\?\s+/);
          return parts.length > 1
            ? { setup: `${parts[0]}?`, punchline: parts.slice(1).join(' ') }
            : { setup: pick.joke, punchline: '🥁' };
        }
      }
    }
    const res = await fetchWithTimeout('https://official-joke-api.appspot.com/random_joke', {}, 5500);
    if (res.ok) {
      const j = await res.json();
      if (j.setup && j.punchline) return { setup: j.setup, punchline: j.punchline, type: j.type || 'Joke' };
    }
  } catch { /* fallback */ }
  return { setup: 'Why do programmers prefer dark mode?', punchline: 'Because light attracts bugs.' };
}

async function fetchQuote() {
  try {
    const res = await fetchWithTimeout('https://dummyjson.com/quotes/random', {}, 5500);
    if (res.ok) {
      const j = await res.json();
      if (j.quote) return { quote: j.quote, author: j.author || '' };
    }
  } catch { /* fallback */ }
  try {
    const res = await fetchWithTimeout('https://zenquotes.io/api/random', {}, 5500);
    if (res.ok) {
      const arr = await res.json();
      if (arr?.[0]?.q) return { quote: arr[0].q, author: arr[0].a || '' };
    }
  } catch { /* fallback */ }
  return { quote: 'Simplicity is the ultimate sophistication.', author: 'Leonardo da Vinci' };
}

export function getConfiguredMediaProviders() {
  return {
    searxng: Boolean(config.searxngUrl),
    wikipedia: true,
    openMeteo: true,
    openStreetMap: true,
    rss: true,
    openTrivia: true,
    espnSports: true,
    coinGecko: true,
    freeDictionary: true,
    openLibrary: true,
    issAndLaunches: true,
    jokesAndQuotes: true,
    pixabay: Boolean(process.env.PIXABAY_API_KEY),
    pixabayVideo: Boolean(process.env.PIXABAY_API_KEY),
    giphy: Boolean(process.env.GIPHY_API_KEY),
    tmdb: Boolean(process.env.TMDB_API_KEY),
    geminiImagine: Boolean(process.env.GEMINI_API_KEY),
    youtube: Boolean(process.env.YOUTUBE_API_KEY),
    unsplash: Boolean(process.env.UNSPLASH_ACCESS_KEY),
    pexels: Boolean(process.env.PEXELS_API_KEY),
    tenor: Boolean(process.env.TENOR_API_KEY),
  };
}

export async function geocodeAddress(address) {
  const clean = String(address || '').trim();
  if (!clean) return null;
  return apiCache.wrap('geocode', clean, CACHE_TTL.GEOCODE, async () => {
    const res = await fetchWithTimeout(
      `https://nominatim.openstreetmap.org/search?format=json&limit=1&q=${encodeURIComponent(clean)}`,
      {
        headers: {
          'User-Agent': 'HermesDisplay/1.0',
          Accept: 'application/json',
        },
      },
      8500
    );
    if (!res.ok) return null;
    const hits = await res.json();
    if (!Array.isArray(hits) || hits.length === 0) return null;
    return {
      lat: Number(hits[0].lat),
      lon: Number(hits[0].lon),
      address: hits[0].display_name || clean,
    };
  });
}

/**
 * Automatically populates smart self-fetching Live Tile artifacts from simple search words!
 * E.g. pass `{ slug: "auto-photo-tile", data: { query: "saturn rings" } }` and the server
 * fetches & caches real photos/GIFs/Wikipedia/weather/RSS/trivia right into the tile!
 */
const VALID_MEDIA_URL_RE = /^(?:\/assets\/|https?:\/\/|data:image\/|blob:)/i;
const VALID_MCP_VIEWS = new Set([
  'overview', 'wifi', 'security', 'vpn', 'devices', 'logs',
  'now_playing', 'queue', 'recent', 'favorites', 'playlists',
  'artists', 'genres', 'random', 'search', 'continue_watching',
  'libraries', 'progress', 'series', 'authors', 'collections',
  'fleet', 'errors', 'container', 'plugs', 'sensors', 'todo',
  'repairs', 'automations', 'active', 'seeding', 'categories',
  'downloads', 'destinations',
]);

function isValidMediaUrl(v) {
  return typeof v === 'string' && VALID_MEDIA_URL_RE.test(v.trim());
}

function stripInvalidMediaUrls(obj) {
  if (!obj || typeof obj !== 'object') return;
  for (const key of ['imageUrl', 'gifUrl', 'videoUrl', 'posterUrl', 'coverUrl', 'image']) {
    if (obj[key] !== undefined && !isValidMediaUrl(obj[key])) {
      delete obj[key];
    }
  }
  if (Array.isArray(obj.photos)) {
    const clean = obj.photos.filter((p) =>
      typeof p === 'string' ? isValidMediaUrl(p) : (p && (isValidMediaUrl(p.url) || isValidMediaUrl(p.imageUrl)))
    );
    if (clean.length) obj.photos = clean;
    else delete obj.photos;
  }
  if (Array.isArray(obj.gifs)) {
    const clean = obj.gifs.filter((g) => isValidMediaUrl(typeof g === 'string' ? g : g?.url));
    if (clean.length) obj.gifs = clean;
    else delete obj.gifs;
  }
  if (Array.isArray(obj.posts)) {
    const hasImg = obj.posts.some((p) => p && (isValidMediaUrl(p.imageUrl) || isValidMediaUrl(p.url)));
    if (!hasImg) delete obj.posts;
  }
}

export async function resolveSmartArtifactData(store, feedManager, slug, data = {}) {
  if (!slug || !data || typeof data !== 'object') return data;
  const out = { ...data };
  stripInvalidMediaUrls(out);
  if (slug.startsWith('mcp-') && out.view !== undefined) {
    if (typeof out.view !== 'string' || !VALID_MCP_VIEWS.has(out.view.trim())) {
      delete out.view;
    }
  }
  if (slug === 'auto-qr-tile') return qrData(out);
  if (slug === 'auto-stock-tile') {
    try { return await quote(out); }
    catch (error) { return { symbol: out.symbol || out.ticker, error: error.message }; }
  }
  if (slug === 'jeopardy-trivia-grid') {
    const existingList = Array.isArray(out.jeopardyBoard?.clues)
      ? out.jeopardyBoard.clues
      : Array.isArray(out.clues)
        ? out.clues
        : null;
    if (existingList && existingList.length >= 2) {
      const cats = [...new Set(existingList.map((c) => c.category).filter(Boolean))];
      return {
        jeopardyBoard: {
          categories: out.jeopardyBoard?.categories || out.categories || cats,
          clues: existingList,
          activeClue: existingList[0],
        },
      };
    }
    const manualSingle = out.jeopardyBoard?.activeClue || out.activeClue;
    const topic = String(out.topic || out.query || out.jeopardyBoard?.categories?.[0] || out.categories?.[0] || '').trim();
    if (!manualSingle || (!out.waitForGuess && topic)) {
      const desired = Math.min(Math.max(Number(out.count) || 5, 3), 12);
      const result = await resolveSmartArtifactData(store, feedManager, 'auto-jeopardy-tile', { ...out, topic: topic || 'science and space', count: desired });
      const fetched = Array.isArray(result.clues)
        ? result.clues.map((c) => ({
            category: c.category || topic || 'TRIVIA',
            value: '$' + (Number(c.value) || 400),
            clue: c.clue,
            answer: c.response,
            year: c.year || null,
            dailyDouble: Boolean(c.dailyDouble),
          }))
        : [];
      const merged = manualSingle
        ? [manualSingle, ...fetched.filter((f) => f.clue !== manualSingle.clue)].slice(0, desired)
        : fetched;
      if (!merged.length) return { error: 'No Jeopardy clues found. Try another topic.' };
      const cats = [...new Set(merged.map((c) => c.category).filter(Boolean))];
      return {
        jeopardyBoard: {
          categories: cats.length ? cats : [topic || 'Trivia'],
          clues: merged,
          activeClue: merged[0],
        },
      };
    }
    if (out.activeClue) return { jeopardyBoard: { categories: out.categories || [], clues: [out.activeClue], activeClue: out.activeClue } };
  }
  if (slug === 'glance-world' && !out.timezone) out.timezone = process.env.HERMES_DISPLAY_SECOND_ZONE || 'Europe/London';

  try {
    if (slug === 'auto-ascii-photo-tile') {
      const q = out.query || out.search || out.subject || out.topic;
      if (q && !out.imageUrl && !out.photos) {
        const pref = String(out.provider || '').toLowerCase().trim();
        const tryQuery = async (term) => {
          const candidates = [];
          const order = pref === 'unsplash'
            ? ['unsplash', 'pexels', 'pixabay']
            : pref === 'pexels'
              ? ['pexels', 'unsplash', 'pixabay']
              : ['pixabay', 'unsplash', 'pexels'];
          for (const prov of order) {
            if (candidates.length >= 4) break;
            if (prov === 'pixabay' && process.env.PIXABAY_API_KEY) {
              try {
                const res = await fetchWithTimeout(
                  `https://pixabay.com/api/?key=${encodeURIComponent(process.env.PIXABAY_API_KEY)}&q=${encodeURIComponent(term)}&image_type=photo&safesearch=true&per_page=6`
                );
                if (res.ok) {
                  const j = await res.json();
                  for (const h of j.hits || []) {
                    const u = h.webformatURL || h.largeImageURL;
                    if (u) candidates.push({ title: h.tags || term, sourceUrl: u, source: 'pixabay' });
                  }
                }
              } catch { /* fallback */ }
            } else if (prov === 'unsplash' && process.env.UNSPLASH_ACCESS_KEY) {
              try {
                const res = await fetchWithTimeout(
                  `https://api.unsplash.com/search/photos?query=${encodeURIComponent(term)}&per_page=6&orientation=landscape`,
                  { headers: { Authorization: `Client-ID ${process.env.UNSPLASH_ACCESS_KEY}` } }
                );
                if (res.ok) {
                  const j = await res.json();
                  for (const p of j.results || []) {
                    const u = p.urls?.regular || p.urls?.small;
                    if (u) candidates.push({ title: p.alt_description || p.description || term, sourceUrl: u, source: 'unsplash' });
                  }
                }
              } catch { /* fallback */ }
            } else if (prov === 'pexels' && process.env.PEXELS_API_KEY) {
              try {
                const res = await fetchWithTimeout(
                  `https://api.pexels.com/v1/search?query=${encodeURIComponent(term)}&per_page=6`,
                  { headers: { Authorization: process.env.PEXELS_API_KEY } }
                );
                if (res.ok) {
                  const j = await res.json();
                  for (const p of j.photos || []) {
                    const u = p.src?.large || p.src?.medium;
                    if (u) candidates.push({ title: p.alt || term, sourceUrl: u, source: 'pexels' });
                  }
                }
              } catch { /* fallback */ }
            }
          }
          const cached = [];
          for (const c of candidates.slice(0, 6)) {
            if (cached.length >= 3) break;
            const localUrl = await cacheRemoteImage(store, c.sourceUrl, `ascii_${term.replace(/[^a-z0-9]/gi, '_').slice(0, 16)}`);
            if (localUrl && localUrl.startsWith('/assets/')) {
              cached.push({ url: localUrl, title: c.title, source: c.source });
            }
          }
          if (cached.length) return cached;
          const fallback = await searchAndCacheMedia(store, { query: term, kind: 'photo', limit: 4, cacheCount: 3 });
          return fallback.items
            .filter((i) => i.cachedLocally && i.url?.startsWith('/assets/'))
            .map((i) => ({ url: i.url, title: i.title, source: i.source || 'web' }));
        };

        let pick = await apiCache.wrap('ascii-photo', `${pref}:${String(q)}`, CACHE_TTL.MEDIA_SEARCH, () => tryQuery(String(q)));
        if (!pick || !pick.length) {
          const shortQ = String(q).replace(/[^\w\s-]/g, ' ').trim().split(/\s+/).slice(0, 3).join(' ');
          if (shortQ && shortQ.toLowerCase() !== String(q).toLowerCase()) {
            pick = await apiCache.wrap('ascii-photo', `${pref}:${shortQ}`, CACHE_TTL.MEDIA_SEARCH, () => tryQuery(shortQ));
          }
        }
        if (Array.isArray(pick) && pick.length) {
          out.photos = pick;
          out.imageUrl = pick[0].url;
          out.source = pick[0].source || 'photo-api';
          if (!out.caption) out.caption = String(q).trim().slice(0, 48);
        }
      }
    } else if (slug === 'auto-photo-tile' || slug === 'live-photo-peek') {
      const q = out.query || out.search;
      if (q && !out.imageUrl && !out.photos) {
        let found = await apiCache.wrap('photo', String(q), CACHE_TTL.MEDIA_SEARCH, () =>
          searchAndCacheMedia(store, { query: String(q), kind: 'photo', limit: 4, cacheCount: 3 })
        );
        if (!found?.items?.length) {
          const shortQ = String(q).replace(/[^\w\s-]/g, ' ').trim().split(/\s+/).slice(0, 3).join(' ');
          if (shortQ && shortQ.toLowerCase() !== String(q).toLowerCase()) {
            found = await apiCache.wrap('photo', shortQ, CACHE_TTL.MEDIA_SEARCH, () =>
              searchAndCacheMedia(store, { query: shortQ, kind: 'photo', limit: 4, cacheCount: 3 })
            );
          }
        }
        const items = found?.items || [];
        const urls = items.filter((i) => i.cachedLocally).map((i) => ({ url: i.url, title: i.title }));
        const fallback = items.map((i) => ({ url: i.url, title: i.title }));
        const pick = urls.length ? urls : fallback;
        out.photos = pick;
        if (pick[0]) {
          out.imageUrl = pick[0].url;
          const rawCap = String(pick[0].title || '').trim();
          const looksLikeTagList = (rawCap.match(/,/g) || []).length >= 3;
          if (!out.caption && rawCap && !looksLikeTagList) out.caption = rawCap;
        }
      }
    } else if (slug === 'auto-gif-tile' || slug === 'live-gif-reaction') {
      const q = out.query || out.search;
      if (q && !out.gifUrl) {
        const found = await apiCache.wrap('gif', String(q), CACHE_TTL.MEDIA_SEARCH, () =>
          searchAndCacheMedia(store, { query: String(q), kind: 'gif', limit: 4, cacheCount: 2 })
        );
        const items = found?.items || [];
        const hit = items.find((i) => i.cachedLocally) || items[0];
        if (hit) {
          out.gifUrl = hit.url;
          out.gifs = items.map((i) => i.url);
        }
      }
    } else if (slug === 'auto-wiki-card') {
      const topic = out.topic || out.query || out.search;
      if (topic && !out.summary) {
        const wiki = await apiCache.wrap('wiki', String(topic), CACHE_TTL.WIKI, () =>
          fetchWikiSummary(store, String(topic))
        );
        if (wiki) Object.assign(out, wiki);
      }
    } else if (['glance-rain', 'glance-trend', 'glance-wind', 'glance-sun'].includes(slug) || slug === 'auto-weather-tile' || slug === 'weather-current-hero' || slug === 'weather-7day-forecast') {
      const loc = out.location || out.city || out.query || (slug.startsWith('glance-') && (process.env.HERMES_DISPLAY_LOCATION || 'Minneapolis, MN'));
      if (loc && feedManager && !out.temperature && !out.temp) {
        const id = 'auto_weather_' + String(loc).toLowerCase().replace(/[^a-z0-9]+/g, '_') + (out.units === 'metric' ? '_metric' : '');
        if (slug.startsWith('glance-') || slug === 'auto-weather-tile') out.weatherKey = id;
        const existing = store.getFeed(id);
        if (existing?.enabled && (feedManager.inFlight.has(id) ||
            (store.state.data[id] && Date.now() - Date.parse(existing.lastUpdatedAt) < CACHE_TTL.WEATHER_FEED))) return out;
        await feedManager.configureFeed({
          id,
          provider: 'weather',
          params: { location: String(loc), units: out.units || 'imperial' },
          intervalSeconds: 600,
          enabled: true,
        });
      }
    } else if (slug === 'auto-news-tile' || slug === 'news-ticker-headlines') {
      const topic = out.topic || out.query;
      const rssUrl = out.rssUrl || (topic ? `https://news.google.com/rss/search?q=${encodeURIComponent(String(topic))}&hl=en-US&gl=US&ceid=US:en` : null);
      if (rssUrl && feedManager && !out.headlines) {
        const id = 'auto_news_' + crypto.createHash('sha256').update(rssUrl).digest('hex').slice(0,16);
        out.newsKey = id;
        const existing = store.getFeed(id);
        if (existing?.enabled && (feedManager.inFlight.has(id) ||
            (store.state.data[id] && Date.now() - Date.parse(existing.lastUpdatedAt) < CACHE_TTL.NEWS_FEED))) return out;
        await feedManager.configureFeed({
          id,
          provider: 'rss',
          params: { urls: [rssUrl], label: out.label || (topic ? `${topic} News` : 'Live News'), maxItems: 10 },
          intervalSeconds: 300,
          enabled: true,
        });
      }
    } else if (slug === 'auto-trivia-tile') {
      if (!out.questions) {
        out.questions = await fetchOpenTrivia(out.count || 5);
      }
    } else if (slug === 'auto-video-tile') {
      const q = out.query || out.search;
      if (q && !out.videoUrl) {
        const vids = await apiCache.wrap('video', String(q), CACHE_TTL.MEDIA_SEARCH, () => searchPixabayVideos(String(q), 4));
        if (vids && vids[0]) {
          out.videoUrl = vids[0].videoUrl;
          out.posterUrl = vids[0].posterUrl;
          out.videos = vids;
        } else {
          // Graceful fallback to real photo if no Pixabay video matches query
          const found = await apiCache.wrap('photo', String(q), CACHE_TTL.MEDIA_SEARCH, () =>
            searchAndCacheMedia(store, { query: String(q), kind: 'photo', limit: 2, cacheCount: 1 })
          );
          if (found?.items?.[0]) out.posterUrl = found.items[0].url;
        }
      }
    } else if (slug === 'auto-map-tile') {
      const addr = out.address || out.location || out.query;
      if (addr && (!Number.isFinite(Number(out.lat)) || !Number.isFinite(Number(out.lon)))) {
        const geo = await geocodeAddress(addr);
        if (geo) {
          out.lat = geo.lat;
          out.lon = geo.lon;
          out.address = geo.address;
          if (!out.title) out.title = String(addr);
        }
      }
    } else if (slug === 'auto-movie-tile') {
      const q = out.query || out.movie || out.film || (out.title && out.title !== 'Cinema' ? out.title : '') || out.name;
      const person = out.query || out.movie || out.film ? undefined : out.person || out.actor || out.director;
      if ((q || person) && !out.imageUrl) {
        const info = await apiCache.wrap('tmdb', `${q || ''}|${person || ''}|${Boolean(out.poster)}`, CACHE_TTL.MOVIE, () =>
          fetchTmdb(store, { query: q, person, poster: out.poster })
        );
        if (info) {
          Object.assign(out, info);
        } else if (q) {
          const shortQ = String(q).split(/\s+/).slice(0, 4).join(' ');
          const found = await apiCache.wrap('photo', shortQ, CACHE_TTL.MEDIA_SEARCH, () =>
            searchAndCacheMedia(store, { query: shortQ, kind: 'photo', limit: 2, cacheCount: 1 })
          );
          if (found?.items?.[0]) out.imageUrl = found.items[0].url;
        }
      }
    } else if (slug === 'auto-imagine-tile') {
      const prompt = out.prompt || out.query;
      if (prompt && !out.imageUrl) {
        const gen = await generateGeminiImage(store, prompt);
        if (gen) {
          Object.assign(out, gen);
        } else {
          // Free zero-key generative artwork fallback (Pollinations) before stock photo fallback
          const polyUrl = `https://image.pollinations.ai/prompt/${encodeURIComponent(String(prompt))}?width=1024&height=640&nologo=true`;
          const cached = await cacheRemoteImage(store, polyUrl, `imagine_${String(prompt).slice(0, 18)}`, 18000);
          if (cached && cached.startsWith('/assets/')) {
            out.imageUrl = cached;
            out.model = 'pollinations';
          } else {
            const found = await searchAndCacheMedia(store, { query: String(prompt), kind: 'photo', limit: 2, cacheCount: 1 });
            if (found.items[0]) out.imageUrl = found.items[0].url;
          }
        }
      }
    } else if (slug === 'auto-youtube-tile') {
      const q = out.query || out.search;
      if (q && !out.videoId) {
        const yt = await apiCache.wrap('youtube', String(q), CACHE_TTL.MEDIA_SEARCH, () => fetchYouTubeVideo(store, q));
        if (yt) Object.assign(out, yt);
      }
    } else if (slug === 'auto-sports-tile') {
      if (!out.games) {
        const spKey = `${out.team || out.query || ''}|${out.league || ''}`;
        const sp = await apiCache.wrap('sports', spKey, CACHE_TTL.SPORTS, () =>
          fetchEspnSports({ team: out.team || out.query || '', league: out.league || '' })
        );
        if (sp) Object.assign(out, sp);
      }
    } else if (slug === 'auto-crypto-tile') {
      if (out.price === undefined) {
        const coin = out.coin || out.symbol || out.query || 'bitcoin';
        const c = await apiCache.wrap('crypto', String(coin), CACHE_TTL.CRYPTO, () => fetchCryptoCoin(coin));
        if (c) Object.assign(out, c);
      }
    } else if (slug === 'auto-word-tile') {
      const w = out.word || out.query;
      if (w && !out.definition) {
        const dict = await apiCache.wrap('word', String(w), CACHE_TTL.WORD, () => fetchDictionaryWord(w));
        if (dict) Object.assign(out, dict);
      }
    } else if (slug === 'auto-book-tile') {
      const q = out.query || out.book || out.title;
      if (q && !out.coverUrl && !out.author) {
        const b = await apiCache.wrap('book', String(q), CACHE_TTL.BOOK, () => fetchOpenLibraryBook(store, q));
        if (b) Object.assign(out, b);
      }
    } else if (slug === 'auto-space-tile') {
      if (out.lat === undefined && !out.mission) {
        const mode = String(out.mode || 'iss').toLowerCase();
        const ttl = mode === 'launch' ? CACHE_TTL.SPACE_LAUNCH : CACHE_TTL.SPACE_ISS;
        const sp = await apiCache.wrap('space', mode, ttl, () => fetchSpaceLive(mode));
        if (sp) Object.assign(out, sp);
      }
    } else if (slug === 'auto-quote-tile') {
      if (!out.quote) {
        const qt = await fetchQuote();
        Object.assign(out, qt);
      }
    } else if (await resolveExtraAutoTiles(store, { cacheRemoteImage, geocodeAddress, searchAndCacheMedia }, slug, out)) {
      // handled by resolvers-extra.js
    } else if (slug.startsWith('mcp-') && (out.view || out.query || out.container)) {
      try {
        const viewData = await resolveMcpTileView(slug, out);
        if (viewData) out.mcpView = viewData;
      } catch (err) {
        out.error = err?.message || 'MCP view query failed';
      }
      if (feedManager) {
        const mcpAutoMap = {
          'mcp-qbittorrent-live': { service: 'qbittorrent', interval: 15 },
          'mcp-jellyfin-live': { service: 'jellyfin', interval: 15 },
          'mcp-audiobookshelf-live': { service: 'audiobookshelf', interval: 30 },
          'mcp-navidrome-live': { service: 'navidrome', interval: 15 },
          'mcp-docker-live': { service: 'docker', interval: 30 },
          'mcp-router-live': { service: 'router', interval: 30 },
          'mcp-media-mover-live': { service: 'media_mover', interval: 30 },
          'mcp-vectors-live': { service: 'vectors', interval: 60 },
          'mcp-smart-plugs-live': { service: 'smart_plugs', interval: 15 },
          'mcp-music-assistant-live': { service: 'music_assistant', interval: 15 },
          'mcp-beszel-live': { service: 'beszel', interval: 15 },
          'mcp-jackett-search-tile': { service: 'jackett', interval: 60 },
          'mcp-docker-logs-tile': { service: 'docker_logs', interval: 30 },
        };
        const spec = mcpAutoMap[slug];
        if (spec) {
          const feedId = `oliver_mcp_${spec.service}`;
          if (!store.state.feeds.find((f) => f.id === feedId)) {
            feedManager.configureFeed({
              id: feedId,
              provider: 'mcp_oliver',
              params: { service: spec.service },
              targetDataKey: `mcp_${spec.service}`,
              intervalSeconds: spec.interval,
              enabled: true,
            }).catch(() => {});
          }
        }
      }
    } else if (feedManager) {
      // Auto-wire real-time Oliver MCP pollers for live homelab/media tiles!
      const mcpAutoMap = {
        'mcp-qbittorrent-live': { service: 'qbittorrent', interval: 15 },
        'media-downloads-queue': { service: 'qbittorrent', interval: 15 },
        'mcp-jellyfin-live': { service: 'jellyfin', interval: 15 },
        'jellyfin-recently-added': { service: 'jellyfin', interval: 30 },
        'mcp-audiobookshelf-live': { service: 'audiobookshelf', interval: 30 },
        'audiobookshelf-chapter-tracker': { service: 'audiobookshelf', interval: 30 },
        'mcp-navidrome-live': { service: 'navidrome', interval: 15 },
        'mcp-docker-live': { service: 'docker', interval: 30 },
        'mcp-router-live': { service: 'router', interval: 30 },
        'mcp-media-mover-live': { service: 'media_mover', interval: 30 },
        'mcp-vectors-live': { service: 'vectors', interval: 60 },
        'mcp-smart-plugs-live': { service: 'smart_plugs', interval: 15 },
        'ha-home-overview': { service: 'smart_plugs', interval: 15 },
        'ha-lights-control-board': { service: 'smart_plugs', interval: 15 },
        'mcp-music-assistant-live': { service: 'music_assistant', interval: 15 },
        'music-queue-speakers': { service: 'music_assistant', interval: 15 },
        'mcp-beszel-live': { service: 'beszel', interval: 15 },
        'homelab-server-telemetry': { service: 'beszel', interval: 15 },
        'mcp-jackett-search-tile': { service: 'jackett', interval: 60 },
        'mcp-docker-logs-tile': { service: 'docker_logs', interval: 30 },
      };
      const binding = mcpAutoMap[slug];
      const hasManualData = Object.keys(out).filter((k) => k !== 'intervalSeconds').length > 0;
      if (binding && (slug.startsWith('mcp-') || !hasManualData)) {
        await feedManager.configureFeed({
          id: `oliver_mcp_${binding.service}`,
          provider: 'mcp_oliver',
          params: { service: binding.service },
          intervalSeconds: Number(out.intervalSeconds) || binding.interval,
          enabled: true,
        });
      }
    }
  } catch (err) {
    console.warn(`[resolvers] Auto-populate failed for ${slug}:`, err.message);
  }
  return out;
}
