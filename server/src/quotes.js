// Keep credentials and quote polling on the server. Share work across slots and TVs.
const cache = new Map();
const requests = [];
const ttl = 60_000;

export function stockSymbol(data) {
  const symbol = String(data.symbol || data.ticker || '').trim().toUpperCase().replace(/^\$/, '');
  if (!/^[A-Z][A-Z0-9.-]{0,14}$/.test(symbol)) throw new Error('Provide one US stock symbol, e.g. AAPL.');
  return symbol;
}

export async function quote(data) {
  const symbol = stockSymbol(data);
  const now = Date.now();
  const key = process.env.FINNHUB_API_KEY;
  if (!key) throw new Error('Set FINNHUB_API_KEY in Display Settings.');
  for (const [s, entry] of cache) if (entry.expires <= now) cache.delete(s);
  if (cache.has(symbol)) return cache.get(symbol).promise;
  while (requests.length && requests[0] <= now - ttl) requests.shift();
  if (requests.length >= 55) throw new Error('Quote limit reached. Retry in a minute.');
  requests.push(now);
  const promise = (async () => {
    const res = await fetch('https://finnhub.io/api/v1/quote?symbol=' + encodeURIComponent(symbol), {
      headers: { 'X-Finnhub-Token': key }, redirect: 'error', signal: AbortSignal.timeout(7000),
    });
    if (!res.ok) throw new Error('Finnhub quote unavailable (HTTP ' + res.status + ').');
    const { c, dp, h, l, t } = await res.json();
    if (![c, dp, h, l, t].every(Number.isFinite) || c <= 0 || t <= 0) {
      throw new Error('No quote for ' + symbol + '. Check the US ticker.');
    }
    return { symbol, price: c, percent: dp, high: h, low: l, asOf: new Date(t * 1000).toISOString() };
  })();
  cache.set(symbol, { promise, expires: now + ttl });
  return promise;
}

export async function refreshQuotes(store) {
  if (!store.connectedClients) return;
  const scene = store.state.scene;
  for (const el of scene.elements) {
    if (!store.connectedClients || scene !== store.state.scene) break;
    const p = el.props;
    if (p?.artifactSlug !== 'auto-stock-tile' || p.loading) continue;
    const data = p.instanceData || store.state.data;
    if (!data?.symbol && !data?.ticker) continue;
    let patch;
    try {
      const next = await quote(data);
      if (!p.loadError && !p.refreshFailed && next.asOf === data.asOf && next.price === data.price) continue;
      patch = { instanceData: next, loadError: null, refreshFailed: false };
    } catch {
      if (p.refreshFailed) continue;
      patch = { refreshFailed: true, loadError: 'Quote unavailable' };
    }
    if (store.connectedClients && scene.elements.includes(el)) store.patchElementIfScene(scene.id, el.id, { props: patch }, true);
  }
}
