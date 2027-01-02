import { refreshVisibleViews } from './oliver-mcp-views.js';
import crypto from 'node:crypto';
import { validateSafeRemoteUrl } from './security.js';
import { fetchOliverMcpFeed } from './oliver-mcp-feeds.js';

const WMO_DESCRIPTIONS = {
  0: { words: 'Clear sky', condition: 'sunny' },
  1: { words: 'Mainly clear', condition: 'sunny' },
  2: { words: 'Partly cloudy', condition: 'cloudy' },
  3: { words: 'Overcast', condition: 'cloudy' },
  45: { words: 'Foggy', condition: 'cloudy' },
  48: { words: 'Freezing fog', condition: 'cloudy' },
  51: { words: 'Light drizzle', condition: 'rain' },
  53: { words: 'Moderate drizzle', condition: 'rain' },
  55: { words: 'Dense drizzle', condition: 'rain' },
  56: { words: 'Light freezing drizzle', condition: 'rain' },
  57: { words: 'Heavy freezing drizzle', condition: 'rain' },
  61: { words: 'Light rain', condition: 'rain' },
  63: { words: 'Moderate rain', condition: 'rain' },
  65: { words: 'Heavy rain', condition: 'rain' },
  66: { words: 'Light freezing rain', condition: 'rain' },
  67: { words: 'Heavy freezing rain', condition: 'rain' },
  71: { words: 'Light snow', condition: 'snow' },
  73: { words: 'Moderate snow', condition: 'snow' },
  75: { words: 'Heavy snow', condition: 'snow' },
  77: { words: 'Snow grains', condition: 'snow' },
  80: { words: 'Light rain showers', condition: 'rain' },
  81: { words: 'Moderate rain showers', condition: 'rain' },
  82: { words: 'Heavy rain showers', condition: 'rain' },
  85: { words: 'Light snow showers', condition: 'snow' },
  86: { words: 'Heavy snow showers', condition: 'snow' },
  95: { words: 'Thunderstorm', condition: 'storm' },
  96: { words: 'Thunderstorm with hail', condition: 'storm' },
  99: { words: 'Severe thunderstorm with hail', condition: 'storm' },
};

function decodeWmo(code, isDay = 1) {
  const info = WMO_DESCRIPTIONS[Number(code)] || { words: 'Cloudy', condition: 'cloudy' };
  const condition = info.condition === 'sunny' && Number(isDay) === 0 ? 'night' : info.condition;
  return { words: info.words, condition };
}

async function fetchJsonSafe(url, timeoutMs = 12000) {
  await validateSafeRemoteUrl(url);
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(url, {
      signal: controller.signal,
      redirect: 'follow',
      headers: {
        'User-Agent': 'HermesDisplay/1.0',
        Accept: 'application/json, application/rss+xml, application/xml, text/xml, */*',
      },
    });
    if (res.url && res.url !== url) await validateSafeRemoteUrl(res.url);
    if (!res.ok) throw new Error(`HTTP ${res.status} from ${new URL(url).hostname}`);
    return await res.json();
  } finally {
    clearTimeout(timer);
  }
}

async function fetchTextSafe(url, timeoutMs = 12000) {
  await validateSafeRemoteUrl(url);
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(url, {
      signal: controller.signal,
      redirect: 'follow',
      headers: {
        'User-Agent': 'HermesDisplay/1.0',
        Accept: 'application/rss+xml, application/atom+xml, application/xml, text/xml, */*',
      },
    });
    if (res.url && res.url !== url) await validateSafeRemoteUrl(res.url);
    if (!res.ok) throw new Error(`HTTP ${res.status} from ${new URL(url).hostname}`);
    return await res.text();
  } finally {
    clearTimeout(timer);
  }
}

function decodeXmlEntities(s) {
  return String(s || '')
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/<[^>]+>/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function extractTag(block, tagName) {
  const re = new RegExp(`<${tagName}[^>]*>([\\s\\S]*?)<\\/${tagName}>`, 'i');
  const m = block.match(re);
  return m ? decodeXmlEntities(m[1]) : '';
}

function parseRssOrAtom(xmlText, fallbackSource = 'Feed') {
  const items = [];
  const feedTitle = extractTag(xmlText.slice(0, 2000), 'title') || fallbackSource;

  // RSS <item>
  const itemMatches = xmlText.match(/<item\b[\s\S]*?<\/item>/gi) || [];
  for (const block of itemMatches) {
    const title = extractTag(block, 'title');
    if (!title) continue;
    items.push({
      title,
      summary: extractTag(block, 'description') || extractTag(block, 'content:encoded'),
      source: extractTag(block, 'source') || feedTitle,
      publishedAt: extractTag(block, 'pubDate') || extractTag(block, 'dc:date') || '',
      link: extractTag(block, 'link') || '',
    });
  }

  // Atom <entry> fallback
  if (items.length === 0) {
    const entryMatches = xmlText.match(/<entry\b[\s\S]*?<\/entry>/gi) || [];
    for (const block of entryMatches) {
      const title = extractTag(block, 'title');
      if (!title) continue;
      const linkMatch = block.match(/<link[^>]*href=["']([^"']+)["']/i);
      items.push({
        title,
        summary: extractTag(block, 'summary') || extractTag(block, 'content'),
        source: feedTitle,
        publishedAt: extractTag(block, 'updated') || extractTag(block, 'published') || '',
        link: linkMatch ? linkMatch[1] : '',
      });
    }
  }
  return { feedTitle, items };
}

async function fetchWeatherFeed(params = {}) {
  const location = String(params.location || 'Minneapolis, MN').trim();
  const units = params.units === 'metric' ? 'metric' : 'imperial';
  const tempUnit = units === 'metric' ? 'celsius' : 'fahrenheit';
  const windUnit = units === 'metric' ? 'kmh' : 'mph';
  const precipUnit = units === 'metric' ? 'mm' : 'inch';
  const tempSym = units === 'metric' ? '°C' : '°F';
  const windLabel = units === 'metric' ? 'km/h' : 'mph';

  let lat = Number(params.lat);
  let lon = Number(params.lon);
  let resolvedName = location;

  if (!Number.isFinite(lat) || !Number.isFinite(lon)) {
    const geoName = location.split(',')[0].trim();
    const geo = await fetchJsonSafe(
      `https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(geoName)}&count=3&language=en&format=json`
    );
    const hit = geo?.results?.[0];
    if (!hit) throw new Error(`Could not geocode location "${location}"`);
    lat = hit.latitude;
    lon = hit.longitude;
    resolvedName = [hit.name, hit.admin1, hit.country_code].filter(Boolean).join(', ');
  }

  const wxUrl =
    `https://api.open-meteo.com/v1/forecast?latitude=${lat}&longitude=${lon}` +
    `&current=temperature_2m,relative_humidity_2m,apparent_temperature,is_day,precipitation,weather_code,wind_speed_10m,wind_gusts_10m,wind_direction_10m,surface_pressure` +
    `&hourly=temperature_2m,precipitation_probability,precipitation,weather_code,wind_speed_10m,wind_gusts_10m,uv_index` +
    `&daily=weather_code,temperature_2m_max,temperature_2m_min,precipitation_probability_max,uv_index_max,sunrise,sunset` +
    `&temperature_unit=${tempUnit}&wind_speed_unit=${windUnit}&precipitation_unit=${precipUnit}&timezone=auto&forecast_days=7`;

  const wx = await fetchJsonSafe(wxUrl);
  const cur = wx.current || {};
  const hourly = wx.hourly || {};
  const daily = wx.daily || {};

  const curWmo = decodeWmo(cur.weather_code, cur.is_day);
  const nowIso = cur.time || new Date().toISOString().slice(0, 13);
  const startIdx = Math.max(
    0,
    (hourly.time || []).findIndex((t) => t >= nowIso.slice(0, 13))
  );

  const nextHours = [];
  for (let i = startIdx; i < Math.min(startIdx + 12, (hourly.time || []).length); i++) {
    const tStr = hourly.time[i];
    const hourNum = Number(tStr.slice(11, 13));
    const hourLabel =
      i === startIdx
        ? 'Now'
        : hourNum === 0
          ? '12 AM'
          : hourNum < 12
            ? `${hourNum} AM`
            : hourNum === 12
              ? '12 PM'
              : `${hourNum - 12} PM`;
    const prob = Math.round(Number(hourly.precipitation_probability?.[i] ?? 0));
    const amt = Number(hourly.precipitation?.[i] ?? 0);
    const wmo = decodeWmo(hourly.weather_code?.[i], hourNum >= 6 && hourNum <= 19 ? 1 : 0);
    const tempF = Math.round(Number(hourly.temperature_2m?.[i] ?? cur.temperature_2m ?? 0));
    const windMph = Math.round(Number(hourly.wind_speed_10m?.[i] ?? 0));
    const gustMph = Math.round(Number(hourly.wind_gusts_10m?.[i] ?? windMph));
    nextHours.push({
      hour_label: hourLabel,
      label: hourLabel,
      time: tStr,
      condition_words: wmo.words,
      condition: wmo.condition,
      precipitation_probability_percent: prob,
      precipProb: prob,
      precipitation_amount: amt > 0 ? `${amt.toFixed(2)} ${precipUnit === 'mm' ? 'mm' : 'in'}` : '0 in',
      temperature_fahrenheit: tempF,
      temp: tempF,
      wind_mph: windMph,
      gust_mph: gustMph,
      umbrella_advice:
        prob >= 60 ? 'Bring an umbrella' : prob >= 30 ? 'Keep an umbrella handy' : 'No umbrella needed',
    });
  }

  const maxProbNext6 = Math.max(0, ...nextHours.slice(0, 6).map((h) => h.precipitation_probability_percent));
  const umbrellaVerdict =
    maxProbNext6 >= 60
      ? `Bring an umbrella — up to ${maxProbNext6}% chance of precipitation in the next 6 hours.`
      : maxProbNext6 >= 30
        ? `Pack a light jacket or umbrella — ${maxProbNext6}% chance of showers later.`
        : `Dry skies ahead for the next 6 hours (peak ${maxProbNext6}% precip chance).`;

  const dayNames = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
  const days = (daily.time || []).map((dStr, i) => {
    const dt = new Date(`${dStr}T12:00:00`);
    const wmo = decodeWmo(daily.weather_code?.[i], 1);
    return {
      day: i === 0 ? 'Today' : dayNames[dt.getDay()],
      date: dStr,
      condition: wmo.condition,
      conditionText: wmo.words,
      high: Math.round(Number(daily.temperature_2m_max?.[i] ?? 0)),
      low: Math.round(Number(daily.temperature_2m_min?.[i] ?? 0)),
      precipProb: Math.round(Number(daily.precipitation_probability_max?.[i] ?? 0)),
    };
  });

  const currentPayload = {
    location: resolvedName,
    temperature: Math.round(Number(cur.temperature_2m ?? 0)),
    temp: Math.round(Number(cur.temperature_2m ?? 0)),
    unit: tempSym,
    feelsLike: Math.round(Number(cur.apparent_temperature ?? cur.temperature_2m ?? 0)),
    high: days[0]?.high ?? Math.round(Number(cur.temperature_2m ?? 0)),
    low: days[0]?.low ?? Math.round(Number(cur.temperature_2m ?? 0)),
    condition: curWmo.condition,
    conditionText: curWmo.words,
    description: curWmo.words,
    humidity: Math.round(Number(cur.relative_humidity_2m ?? 0)),
    windSpeed: Math.round(Number(cur.wind_speed_10m ?? 0)),
    windDirection: cur.wind_direction_10m,
    solarEvents: ['sunrise', 'sunset'].flatMap(key => (daily[key] || []).filter(Boolean).map(time => ({
      label: key === 'sunrise' ? 'Sunrise' : 'Sunset',
      time: time.slice(11, 16),
      at: Date.parse(time + 'Z') - Number(wx.utc_offset_seconds || 0) * 1000,
    }))).sort((a, b) => a.at - b.at),
    windUnit: windLabel,
    windGust: Math.round(Number(cur.wind_gusts_10m ?? 0)),
    pressure: Math.round(Number(cur.surface_pressure ?? 1013)),
    uvIndex: Math.round(Number(hourly.uv_index?.[startIdx] ?? daily.uv_index_max?.[0] ?? 0)),
    updatedAt: new Date().toISOString(),
  };

  const forecastPayload = {
    location: resolvedName,
    unit: tempSym,
    current: currentPayload,
    hourly: nextHours,
    days,
    updatedAt: new Date().toISOString(),
  };

  const rainPayload = {
    location: resolvedName,
    verdict: umbrellaVerdict,
    umbrella_advice: umbrellaVerdict,
    hours: nextHours,
    updatedAt: new Date().toISOString(),
  };

  return {
    weather: currentPayload,
    weatherCurrent: currentPayload,
    weatherForecast: forecastPayload,
    forecast: forecastPayload,
    rainHours: rainPayload,
    hours: nextHours,
    verdict: umbrellaVerdict,
    umbrella_advice: umbrellaVerdict,
  };
}

async function fetchRssFeed(params = {}) {
  const urls = Array.isArray(params.urls)
    ? params.urls
    : params.url
      ? [params.url]
      : ['https://feeds.bbci.co.uk/news/world/rss.xml'];
  const maxItems = Math.min(Math.max(Number(params.maxItems) || 12, 1), 30);

  const allItems = [];
  for (const url of urls.slice(0, 5)) {
    const xml = await fetchTextSafe(url);
    const parsed = parseRssOrAtom(xml, new URL(url).hostname);
    allItems.push(...parsed.items.slice(0, maxItems));
  }

  const trimmed = allItems.slice(0, maxItems);
  const featured = trimmed[0] || {
    title: 'No headlines loaded',
    summary: '',
    source: params.label || 'News',
    publishedAt: new Date().toISOString(),
  };

  const newsObj = {
    deskTitle: params.label || 'Live Headlines',
    featured,
    headlines: trimmed,
    ticker: trimmed.map((i) => `${i.source}: ${i.title}`),
    updatedAt: new Date().toISOString(),
  };

  return {
    news: newsObj,
    headlines: trimmed,
    ticker: newsObj.ticker,
  };
}

async function fetchJsonUrlFeed(params = {}, targetDataKey = 'liveData') {
  const url = String(params.url || '').trim();
  if (!url) throw new Error('json_url feed requires params.url');
  const json = await fetchJsonSafe(url);
  let value = json;
  if (params.extractPath) {
    for (const seg of String(params.extractPath).split('.')) {
      if (value && typeof value === 'object') value = value[seg];
    }
  }
  return { [targetDataKey]: value };
}

export class FeedManager {
  constructor(store) {
    this.store = store;
    this.timers = new Map();
    this.inFlight = new Set();
  }

  startAll() {
    const feeds = this.store.listFeeds();
    for (const feed of feeds) {
      if (feed.enabled !== false) {
        this._schedule(feed, true);
      }
    }
  }

  // Only automatic dashboard feeds follow the viewed scene. Keep manually
  // configured feeds available to other consumers while someone is watching.
  visible(feed) {
    if (!this.store.connectedClients) return false;
    const elements = this.store.state.scene.elements;
    if (feed.id.startsWith('oliver_mcp_')) {
      return elements.some(el => el.props?.dataKeys?.includes(feed.targetDataKey) ||
        el.dataKey === feed.targetDataKey || el.props?.artifactSlug === 'mcp-' + feed.params.service.replaceAll('_','-') + '-live');
    }
    if (feed.id.startsWith('auto_weather_')) return elements.some(el => el.props?.instanceData?.weatherKey === feed.id);
    if (feed.id.startsWith('auto_news_')) return elements.some(el => el.props?.instanceData?.newsKey === feed.id ||
      (el.props?.artifactSlug === 'auto-news-tile' && !el.props.instanceData?.newsKey));
    return true;
  }

  resumeVisible() {
    for (const feed of this.store.listFeeds()) {
      if (!feed.enabled || !this.visible(feed)) continue;
      if (Date.now() - Date.parse(feed.lastUpdatedAt) < feed.intervalSeconds * 1000) continue;
      this.refreshFeed(feed.id).catch(() => {});
    }
  }

  stopFeed(id) {
    const handle = this.timers.get(id);
    if (handle) {
      clearInterval(handle);
      this.timers.delete(id);
    }
  }

  _schedule(feed, runImmediately = true) {
    this.stopFeed(feed.id);
    if (feed.enabled === false) return;
    const minSec = feed.provider === 'mcp_oliver' ? 10 : 30;
    const intervalMs = Math.max(minSec, Number(feed.intervalSeconds) || 300) * 1000;
    const handle = setInterval(() => {
      if (this.visible(feed)) this.refreshFeed(feed.id).catch(() => {});
    }, intervalMs);
    handle.unref?.();
    this.timers.set(feed.id, handle);
    if (runImmediately && this.visible(feed)) {
      this.refreshFeed(feed.id).catch(() => {});
    }
  }

  async configureFeed({ id, provider, params = {}, targetDataKey, intervalSeconds = 300, enabled = true }) {
    const feedId = id || `${provider}_${crypto.randomBytes(4).toString('hex')}`;
    const minSec = provider === 'mcp_oliver' ? 10 : 30;
    const current = this.store.getFeed(feedId);
    if (enabled && current?.enabled && this.timers.has(feedId) && current.provider === provider &&
        current.intervalSeconds === Number(intervalSeconds) && (!targetDataKey || current.targetDataKey === targetDataKey) &&
        JSON.stringify(current.params) === JSON.stringify(params) && !current.lastError &&
        Date.now() - Date.parse(current.lastUpdatedAt) < current.intervalSeconds * 1000) {
      return { feed: current, refreshed: { skipped: true } };
    }
    const record = this.store.upsertFeed({
      id: feedId,
      provider,
      params,
      targetDataKey: targetDataKey || (provider === 'weather' ? 'weather' : provider === 'rss' ? 'news' : provider === 'mcp_oliver' ? `mcp_${params.service || 'custom'}` : 'liveData'),
      intervalSeconds: Math.max(minSec, Math.min(Number(intervalSeconds) || 300, 86400)),
      enabled: Boolean(enabled),
    });

    if (record.enabled) {
      const result = await this.refreshFeed(record.id);
      this._schedule(record, false);
      return { feed: this.store.getFeed(record.id), refreshed: result };
    }
    this.stopFeed(record.id);
    return { feed: record, refreshed: null };
  }

  removeFeed(id) {
    this.stopFeed(id);
    return this.store.removeFeed(id);
  }

  async refreshFeed(id) {
    const feed = this.store.getFeed(id);
    if (!feed) throw new Error(`Live feed "${id}" not found.`);
    if (this.inFlight.has(id)) return { skipped: true };
    this.inFlight.add(id);
    const service = feed.provider === 'mcp_oliver' && feed.params?.service;
    const views = service && this.store.connectedClients
      ? refreshVisibleViews(this.store, service).catch(err => console.warn('[views]', err.message))
      : null;

    try {
      let entries = {};
      if (feed.provider === 'weather') {
        entries = await fetchWeatherFeed(feed.params);
        if (feed.id.startsWith('auto_weather_')) entries[feed.id] = entries.weatherForecast;
        if (feed.targetDataKey && !entries[feed.targetDataKey]) {
          entries[feed.targetDataKey] = entries.weather;
        }
      } else if (feed.provider === 'rss') {
        entries = await fetchRssFeed(feed.params);
        if (feed.targetDataKey && !entries[feed.targetDataKey]) {
          entries[feed.targetDataKey] = entries.news;
        }
      } else if (feed.provider === 'json_url') {
        entries = await fetchJsonUrlFeed(feed.params, feed.targetDataKey || 'liveData');
      } else if (feed.provider === 'mcp_oliver') {
        entries = await fetchOliverMcpFeed(feed.params, feed.targetDataKey || 'mcpData');
      } else {
        throw new Error(`Unsupported live feed provider "${feed.provider}"`);
      }

      if (service && entries['mcp_' + service]) entries['mcp_' + service].refreshFailed = false;
      if (feed.id.startsWith('auto_news_')) entries = { [feed.id]: entries.news };
      this.store.publishData({ entries, merge: true, polling: true });
      this.store.updateFeedStatus(id, { lastUpdatedAt: new Date().toISOString(), lastError: null });
      return { ok: true, updatedKeys: Object.keys(entries) };
    } catch (err) {
      console.error(`[feeds] Refresh failed for ${id}:`, err.message);
      if (service) this.store.publishData({ key: 'mcp_' + service, value: { refreshFailed: true }, merge: true });
      this.store.updateFeedStatus(id, { lastError: err.message });
      return { ok: false, error: err.message };
    } finally {
      await views;
      this.inFlight.delete(id);
    }
  }
}
