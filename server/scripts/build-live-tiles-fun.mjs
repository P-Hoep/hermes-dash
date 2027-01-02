// 9 Zero-Key Fun & Utility Auto-Populating Live Tiles (-> 12-zero-key-fun-live.json)

export function buildZeroKeyFunTiles(tileArtifact) {
  return [
    tileArtifact({
      slug: 'auto-qr-tile', name: 'QR code for a link',
      description: 'Scan with a phone to open a web link, article, ticket, map, recipe or download. Pass url as the complete HTTP or HTTPS link. Generated locally without fetching the destination.',
      tags: ['qr', 'qr code', 'scan', 'phone', 'link', 'share', 'url'],
      dataKeys: ['url'], defaultData: {}, bgDark: '#fff',
      html: '<div class="tile"><img id="qr" alt="Scan to open the link"></div>',
      extraCss: '#qr{display:block;width:100%;height:100%;object-fit:contain;background:white}',
      js: `
function drawQR(d) {
  const image = document.getElementById('qr');
  if (!d.qrImage) throw new Error('QR code missing');
  if (image.getAttribute('src') !== d.qrImage) image.src = d.qrImage;
}
drawQR(window.HERMES_DATA);
window.addEventListener('hermes:data',e=>drawQR(e.detail));`,
    }),
    tileArtifact({
      slug: 'auto-cocktail-tile',
      name: 'Auto Cocktail Recipe Live Tile',
      description: 'Zero-effort TheCocktailDB Live Tile! Pass `{ query: "Old Fashioned" }` or `{}` for a random cocktail — full-bleed photo on front, flips to ingredients & instructions!',
      tags: ['auto', 'cocktail', 'drinks', 'recipe'],
      dataKeys: ['query', 'title', 'subtitle', 'ingredients', 'instructions', 'imageUrl'],
      defaultData: {},
      bgDark: 'linear-gradient(135deg, #9a3412, #431407)',
      html: `<div class="tile"><div class="peek-track"><div class="peek-slides" id="slides">
        <div class="peek-pane"><img id="img" class="photo-bg" style="display:none"><div class="photo-scrim"></div>
          <div class="photo-fg" style="justify-content:flex-end"><div><div class="big" id="title"></div><div class="sub" id="sub"></div></div></div>
        </div>
        <div class="peek-pane" style="padding:clamp(8px,6vmin,26px);gap:6px">
          <div class="top"><span class="eyebrow" id="t2">RECIPE</span></div>
          <div class="mid"><div class="rows" id="ings"></div><div class="sub" id="inst" style="color:#fff"></div></div>
        </div>
      </div></div></div>`,
      js: `
let hasBack = false;
function render(raw){
  applyTheme(raw);
  const d = raw || {};
  setText('title', d.title || d.query || 'Cocktail');
  setText('t2', d.title || 'RECIPE');
  setText('sub', d.subtitle || '');
  setText('inst', d.instructions || '');
  const ings = document.getElementById('ings'); ings.innerHTML = '';
  const list = Array.isArray(d.ingredients) ? d.ingredients : [];
  hasBack = list.length > 0 || Boolean(d.instructions);
  list.slice(0, 6).forEach(it => {
    const r = document.createElement('div'); r.className = 'row';
    const a = document.createElement('span'); a.textContent = String(it.item || '');
    const b = document.createElement('span'); b.textContent = String(it.amount || '');
    r.append(a, b); ings.appendChild(r);
  });
  const im = document.getElementById('img'), u = safeUrl(d.imageUrl || '');
  if (u) { im.src = u; im.style.display = 'block'; } else im.style.display = 'none';
}
render(window.HERMES_DATA || {}); window.addEventListener('hermes:data', e => render(e.detail || {}));
setInterval(() => { if (hasBack) document.getElementById('slides').classList.toggle('peeking'); }, 8000);
`,
    }),
    tileArtifact({
      slug: 'auto-meal-tile',
      name: 'Auto Meal & Dinner Recipe Live Tile',
      description: 'Zero-effort TheMealDB Live Tile! Pass `{ query: "Pad Thai" }` or `{}` for dinner inspiration — full-bleed dish photo on front, flips to ingredients & steps!',
      tags: ['auto', 'meal', 'food', 'dinner', 'recipe'],
      dataKeys: ['query', 'title', 'subtitle', 'ingredients', 'instructions', 'imageUrl'],
      defaultData: {},
      bgDark: 'linear-gradient(135deg, #107c10, #074707)',
      html: `<div class="tile"><div class="peek-track"><div class="peek-slides" id="slides">
        <div class="peek-pane"><img id="img" class="photo-bg" style="display:none"><div class="photo-scrim"></div>
          <div class="photo-fg" style="justify-content:flex-end"><div><div class="big" id="title"></div><div class="sub" id="sub"></div></div></div>
        </div>
        <div class="peek-pane" style="padding:clamp(8px,6vmin,26px);gap:6px">
          <div class="top"><span class="eyebrow" id="t2">INGREDIENTS</span></div>
          <div class="mid"><div class="rows" id="ings"></div><div class="sub" id="inst" style="color:#fff"></div></div>
        </div>
      </div></div></div>`,
      js: `
let hasBack = false;
function render(raw){
  applyTheme(raw);
  const d = raw || {};
  setText('title', d.title || d.query || 'Dinner Idea');
  setText('t2', d.title || 'INGREDIENTS');
  setText('sub', d.subtitle || '');
  setText('inst', d.instructions || '');
  const ings = document.getElementById('ings'); ings.innerHTML = '';
  const list = Array.isArray(d.ingredients) ? d.ingredients : [];
  hasBack = list.length > 0;
  list.slice(0, 6).forEach(it => {
    const r = document.createElement('div'); r.className = 'row';
    const a = document.createElement('span'); a.textContent = String(it.item || '');
    const b = document.createElement('span'); b.textContent = String(it.amount || '');
    r.append(a, b); ings.appendChild(r);
  });
  const im = document.getElementById('img'), u = safeUrl(d.imageUrl || '');
  if (u) { im.src = u; im.style.display = 'block'; } else im.style.display = 'none';
}
render(window.HERMES_DATA || {}); window.addEventListener('hermes:data', e => render(e.detail || {}));
setInterval(() => { if (hasBack) document.getElementById('slides').classList.toggle('peeking'); }, 8000);
`,
    }),
    tileArtifact({
      slug: 'auto-pokemon-tile',
      name: 'Auto Pokémon Pokédex Live Tile',
      description: 'Zero-effort PokéAPI Live Tile! Pass `{ name: "gengar" }` or `{}` for a random Gen 1 Pokémon — official artwork, type-colored backdrop, and flips to stats & Pokédex entry!',
      tags: ['auto', 'pokemon', 'pokedex', 'fun'],
      dataKeys: ['name', 'id', 'types', 'genus', 'flavor', 'stats', 'imageUrl'],
      defaultData: {},
      bgDark: 'linear-gradient(135deg, #6d28d9, #3b0764)',
      extraCss: `.pk-art{position:absolute;right:4%;bottom:8%;width:58vmin;height:58vmin;object-fit:contain;filter:drop-shadow(0 8px 18px rgba(0,0,0,.55));pointer-events:none}`,
      html: `<div class="tile"><div class="flip" id="flip">
        <div class="face" id="front">
          <div class="top"><span class="eyebrow" id="num">#—</span><span class="eyebrow" id="tp"></span></div>
          <img id="art" class="pk-art" style="display:none">
          <div class="mid" style="justify-content:flex-end;position:relative;z-index:2"><div class="big" id="nm"></div><div class="sub" id="gen"></div></div>
        </div>
        <div class="face back" id="back">
          <div class="top"><span class="eyebrow" id="nm2">STATS</span><span class="eyebrow" id="hw"></span></div>
          <div class="mid"><div class="rows" id="st"></div><div class="sub" id="flv" style="color:#fff"></div></div>
        </div>
      </div></div>`,
      js: `
const TYPE_BG = {
  fire: 'linear-gradient(135deg,#ea580c,#9a3412)', water: 'linear-gradient(135deg,#0284c7,#0c4a6e)',
  grass: 'linear-gradient(135deg,#16a34a,#14532d)', electric: 'linear-gradient(135deg,#ca8a04,#713f12)',
  ghost: 'linear-gradient(135deg,#6d28d9,#2e1065)', psychic: 'linear-gradient(135deg,#db2777,#831843)',
  dragon: 'linear-gradient(135deg,#4338ca,#1e1b4b)', ice: 'linear-gradient(135deg,#0891b2,#164e63)',
  dark: 'linear-gradient(135deg,#334155,#0f172a)', fairy: 'linear-gradient(135deg,#ec4899,#9d174d)',
  steel: 'linear-gradient(135deg,#475569,#1e293b)', poison: 'linear-gradient(135deg,#7e22ce,#3b0764)',
};
let ready = false;
function render(raw){
  applyTheme(raw);
  const d = raw || {};
  if (!d.name) return;
  ready = true;
  const primary = Array.isArray(d.types) && d.types[0] ? d.types[0] : '';
  if (TYPE_BG[primary]) {
    document.getElementById('front').style.background = TYPE_BG[primary];
    document.getElementById('back').style.background = TYPE_BG[primary];
  }
  setText('num', d.id ? '#' + String(d.id).padStart(3, '0') : 'POKÉDEX');
  setText('tp', (d.types || []).join(' / ').toUpperCase());
  setText('nm', d.name); setText('nm2', d.name);
  setText('gen', d.genus || '');
  setText('hw', d.heightM ? d.heightM + 'm · ' + d.weightKg + 'kg' : '');
  setText('flv', d.flavor || '');
  const st = document.getElementById('st'); st.innerHTML = '';
  const s = d.stats || {};
  [['HP', s.hp], ['ATK', s.atk], ['DEF', s.def], ['SPD', s.spd]].filter(x => x[1]).forEach(([k, v]) => {
    const r = document.createElement('div'); r.className = 'row';
    const a = document.createElement('span'); a.textContent = k;
    const b = document.createElement('span'); b.textContent = String(v);
    r.append(a, b); st.appendChild(r);
  });
  const im = document.getElementById('art'), u = safeUrl(d.imageUrl || '');
  if (u) { im.src = u; im.style.display = 'block'; } else im.style.display = 'none';
}
render(window.HERMES_DATA || {}); window.addEventListener('hermes:data', e => render(e.detail || {}));
setInterval(() => { if (ready) document.getElementById('flip').classList.toggle('flipped'); }, 7500);
`,
    }),
    tileArtifact({
      slug: 'auto-history-today-tile',
      name: 'Auto On This Day in History Live Tile',
      description: 'Zero-effort Wikipedia On This Day Live Tile! Cycles notable historical events from today’s date with archival photography.',
      tags: ['auto', 'history', 'wikipedia', 'daily'],
      dataKeys: ['dateLabel', 'events'],
      defaultData: {},
      bgDark: 'linear-gradient(135deg, #334155, #0f172a)',
      html: `<div class="tile"><img id="img" class="photo-bg" style="display:none"><div class="photo-scrim"></div>
        <div class="photo-fg">
          <div class="top"><span class="eyebrow" id="dt">ON THIS DAY</span><span class="eyebrow" id="yr"></span></div>
          <div class="mid" style="justify-content:flex-end"><div class="sub" id="txt" style="color:#fff;font-weight:700"></div></div>
        </div>
      </div>`,
      js: `
let evs = [], idx = 0;
function show(){
  if (!evs.length) return;
  const e = evs[idx % evs.length];
  setText('yr', String(e.year || ''));
  setText('txt', String(e.text || ''));
  const im = document.getElementById('img'), u = safeUrl(e.imageUrl || '');
  if (u) { im.src = u; im.style.display = 'block'; } else im.style.display = 'none';
  idx++;
}
function render(raw){
  applyTheme(raw);
  const d = raw || {};
  setText('dt', d.dateLabel ? 'ON THIS DAY · ' + d.dateLabel : 'ON THIS DAY');
  if (Array.isArray(d.events) && d.events.length) { evs = d.events; idx = 0; show(); }
}
render(window.HERMES_DATA || {}); window.addEventListener('hermes:data', e => render(e.detail || {}));
setInterval(() => { if (evs.length > 1) show(); }, 8500);
`,
    }),
    tileArtifact({
      slug: 'auto-sun-moon-tile',
      name: 'Auto Sun, Golden Hour & Moon Phase Live Tile',
      description: 'Zero-effort Astronomy Live Tile! Pass `{ location: "Minneapolis, MN" }` — live sunrise/sunset times, golden hour, and exact SVG moon phase.',
      tags: ['auto', 'sun', 'moon', 'astronomy'],
      dataKeys: ['location', 'sunriseIso', 'sunsetIso', 'dayLengthSeconds', 'moon'],
      defaultData: { location: 'Minneapolis, MN' },
      bgDark: 'linear-gradient(135deg, #1e1b4b, #090d1e)',
      bgLight: 'linear-gradient(135deg, #312e81, #1e1b4b)',
      html: `<div class="tile"><div class="face">
        <div class="top"><span class="eyebrow" id="loc">SUN & MOON</span><span class="eyebrow" id="ill"></span></div>
        <div class="mid" style="justify-content:center;align-items:center;text-align:center">
          <svg id="moonSvg" viewBox="0 0 100 100" style="width:clamp(42px,30vmin,110px);height:clamp(42px,30vmin,110px)"></svg>
          <div class="big" id="mname"></div>
          <div class="sub" id="sun"></div>
        </div>
      </div></div>`,
      js: `
function drawMoon(phase) {
  const p = Number(phase) || 0;
  const rx = Math.abs(Math.cos(p * Math.PI * 2)) * 42;
  const waxing = p < 0.5;
  const lit = '#fef08a', dark = '#1e293b';
  const leftFill = waxing ? dark : lit, rightFill = waxing ? lit : dark;
  const midFill = (p > 0.25 && p < 0.75) ? lit : dark;
  return '<circle cx="50" cy="50" r="42" fill="' + dark + '" stroke="rgba(254,240,138,.4)" stroke-width="2"/>' +
    '<path d="M50 8 A42 42 0 0 0 50 92 Z" fill="' + leftFill + '"/>' +
    '<path d="M50 8 A42 42 0 0 1 50 92 Z" fill="' + rightFill + '"/>' +
    '<ellipse cx="50" cy="50" rx="' + rx.toFixed(1) + '" ry="42" fill="' + midFill + '"/>';
}
function fmtT(iso){ return iso ? new Date(iso).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' }) : ''; }
function render(raw){
  applyTheme(raw);
  const d = raw || {};
  setText('loc', d.location || 'SUN & MOON');
  const m = d.moon || {};
  setText('mname', m.name || 'Moon Phase');
  setText('ill', m.illumination !== undefined ? m.illumination + '% LIT' : '');
  document.getElementById('moonSvg').innerHTML = drawMoon(m.phase ?? 0.5);
  const sr = fmtT(d.sunriseIso), ss = fmtT(d.sunsetIso);
  setText('sun', sr && ss ? '☀ ' + sr + ' · ☾ ' + ss : '');
}
render(window.HERMES_DATA || {}); window.addEventListener('hermes:data', e => render(e.detail || {}));
`,
    }),
    tileArtifact({
      slug: 'auto-aurora-forecast-tile',
      name: 'Auto NOAA Aurora Kp-Index Live Tile',
      description: 'Zero-effort NOAA SWPC Aurora Forecast Live Tile! Live planetary Kp-index, geomagnetic storm rating, and Minnesota Northern Lights visibility outlook.',
      tags: ['auto', 'aurora', 'space-weather', 'noaa'],
      dataKeys: ['kp', 'storm', 'verdict', 'history'],
      defaultData: {},
      bgDark: 'linear-gradient(135deg, #065f46, #042f2e)',
      extraCss: `.bars{display:flex;align-items:flex-end;gap:4px;height:clamp(18px,16vmin,44px)}.bars i{flex:1;border-radius:2px;background:#34d399;min-height:4px}`,
      html: `<div class="tile"><div class="face">
        <div class="top"><span class="eyebrow">NOAA AURORA</span><span class="eyebrow" id="st"></span></div>
        <div class="mid" style="justify-content:center">
          <div class="hero" id="kp">Kp —</div>
          <div class="sub" id="vd" style="color:#d1fae5"></div>
          <div class="bars" id="bars"></div>
        </div>
      </div></div>`,
      js: `
function render(raw){
  applyTheme(raw);
  const d = raw || {};
  if (d.kp === undefined) return;
  setText('kp', 'Kp ' + d.kp);
  setText('st', d.storm || 'QUIET');
  setText('vd', d.verdict || '');
  const bars = document.getElementById('bars'); bars.innerHTML = '';
  (Array.isArray(d.history) ? d.history : []).forEach(v => {
    const b = document.createElement('i');
    b.style.height = Math.max(12, Math.min(100, (Number(v) / 9) * 100)) + '%';
    b.style.background = v >= 5 ? '#facc15' : v >= 4 ? '#34d399' : '#38bdf8';
    bars.appendChild(b);
  });
}
render(window.HERMES_DATA || {}); window.addEventListener('hermes:data', e => render(e.detail || {}));
`,
    }),
    tileArtifact({
      slug: 'auto-earthquake-tile',
      name: 'Auto USGS Live Earthquakes Map Tile',
      description: 'Zero-effort USGS Live Earthquakes Tile! Pins the largest earthquake of the last 24 hours on OpenStreetMap tiles and flips to the top 5 global quakes.',
      tags: ['auto', 'earthquake', 'usgs', 'map'],
      dataKeys: ['total24h', 'top', 'quakes'],
      defaultData: {},
      bgDark: 'linear-gradient(135deg, #7f1d1d, #1c1917)',
      extraCss: `.map-grid{position:absolute;inset:0;overflow:hidden;background:#0f172a}.map-tile{position:absolute;width:256px;height:256px;filter:brightness(.7) contrast(1.15)}.qpin{position:absolute;left:50%;top:44%;transform:translate(-50%,-50%);width:clamp(22px,14vmin,48px);height:clamp(22px,14vmin,48px);border-radius:50%;background:rgba(239,68,68,.85);border:3px solid #fff;display:grid;place-items:center;font-weight:900;font-size:clamp(10px,6vmin,18px);color:#fff;z-index:3}`,
      html: `<div class="tile"><div class="flip" id="flip">
        <div class="face" style="padding:0">
          <div class="map-grid" id="grid"></div><div class="qpin" id="mag">—</div><div class="photo-scrim"></div>
          <div class="photo-fg" style="justify-content:flex-end">
            <div><div class="big" id="pl">USGS Quakes</div><div class="sub" id="meta"></div></div>
          </div>
        </div>
        <div class="face back">
          <div class="top"><span class="eyebrow">24H QUAKES</span><span class="eyebrow" id="cnt"></span></div>
          <div class="mid"><div class="rows" id="rows"></div></div>
        </div>
      </div></div>`,
      js: `
let lastTop = null, hasList = false;
function drawMap(lat, lon) {
  const grid = document.getElementById('grid'); grid.innerHTML = '';
  const z = 4, n = Math.pow(2, z), latRad = (lat * Math.PI) / 180;
  const xf = ((lon + 180) / 360) * n, yf = ((1 - Math.log(Math.tan(latRad) + 1 / Math.cos(latRad)) / Math.PI) / 2) * n;
  const cx = Math.floor(xf), cy = Math.floor(yf), offX = (xf - cx) * 256, offY = (yf - cy) * 256;
  const w = window.innerWidth || 320, h = window.innerHeight || 240;
  const rx = Math.min(4, Math.max(1, Math.ceil(w / 512) + 1));
  const ry = Math.min(3, Math.max(1, Math.ceil(h / 512) + 1));
  for (let dx = -rx; dx <= rx; dx++) for (let dy = -ry; dy <= ry; dy++) {
    const tx = ((cx + dx) % n + n) % n, ty = cy + dy; if (ty < 0 || ty >= n) continue;
    const im = document.createElement('img'); im.className = 'map-tile';
    im.src = 'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/' + z + '/' + ty + '/' + tx;
    im.style.left = Math.round(w / 2 - offX + dx * 256) + 'px'; im.style.top = Math.round(h / 2 - offY + dy * 256) + 'px';
    grid.appendChild(im);
  }
}
function render(raw){
  applyTheme(raw);
  const d = raw || {};
  if (d.top) {
    lastTop = d.top;
    setText('mag', 'M' + d.top.mag);
    setText('pl', d.top.place || '');
    setText('meta', 'Depth ' + d.top.depthKm + ' km · ' + (d.total24h || 0) + ' in 24h');
    drawMap(d.top.lat, d.top.lon);
  }
  setText('cnt', d.total24h ? d.total24h + ' TOTAL' : '');
  const list = Array.isArray(d.quakes) ? d.quakes : [];
  hasList = list.length > 0;
  const rows = document.getElementById('rows'); rows.innerHTML = '';
  list.slice(0, 5).forEach(q => {
    const r = document.createElement('div'); r.className = 'row';
    const a = document.createElement('span'); a.textContent = String(q.place || '');
    const b = document.createElement('span'); b.textContent = 'M' + q.mag;
    r.append(a, b); rows.appendChild(r);
  });
}
render(window.HERMES_DATA || {}); window.addEventListener('hermes:data', e => render(e.detail || {}));
window.addEventListener('resize', () => { if (lastTop) drawMap(lastTop.lat, lastTop.lon); });
setInterval(() => { if (hasList) document.getElementById('flip').classList.toggle('flipped'); }, 8500);
`,
    }),
    tileArtifact({
      slug: 'auto-reddit-tile',
      name: 'Auto Subreddit Visual Feed Live Tile',
      description: 'Zero-effort Reddit Visual Live Tile! Pass `{ subreddit: "EarthPorn" }` or `{ subreddit: "spaceporn" }` — cycles top SFW photos & titles from any subreddit.',
      tags: ['auto', 'reddit', 'photos', 'memes'],
      dataKeys: ['subreddit', 'posts'],
      defaultData: { subreddit: 'EarthPorn' },
      bgDark: 'linear-gradient(135deg, #c2410c, #431407)',
      html: `<div class="tile"><img id="img" class="photo-bg" style="display:none"><div class="photo-scrim"></div>
        <div class="photo-fg">
          <div class="top"><span class="eyebrow" id="sub">R/EARTHPORN</span><span class="eyebrow" id="sc"></span></div>
          <div class="big" id="title" style="display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden"></div>
        </div>
      </div>`,
      js: `
let posts = [], idx = 0;
function show(){
  if (!posts.length) return;
  const p = posts[idx % posts.length];
  setText('title', p.title || '');
  setText('sc', p.score ? '▲ ' + (p.score >= 1000 ? (p.score / 1000).toFixed(1) + 'k' : p.score) : '');
  const im = document.getElementById('img'), u = safeUrl(p.imageUrl || '');
  if (u) { im.src = u; im.style.display = 'block'; } else im.style.display = 'none';
  idx++;
}
function render(raw){
  applyTheme(raw);
  const d = raw || {};
  setText('sub', String(d.subreddit || 'REDDIT').toUpperCase());
  if (Array.isArray(d.posts) && d.posts.length) { posts = d.posts; idx = 0; show(); }
}
render(window.HERMES_DATA || {}); window.addEventListener('hermes:data', e => render(e.detail || {}));
setInterval(() => { if (posts.length > 1) show(); }, 7500);
`,
    }),
    tileArtifact({
      slug: 'auto-transit-traffic-tile',
      name: 'Auto Drive Time & Route Live Tile',
      description: 'Zero-effort Drive Time & Route Live Tile! Pass `{ from: "Minneapolis, MN", to: "MSP Airport" }` — live OSRM route distance, drive time, and flips to route map preview!',
      tags: ['auto', 'traffic', 'transit', 'drive', 'map'],
      dataKeys: ['from', 'to', 'minutes', 'miles', 'lat', 'lon', 'summary'],
      defaultData: { from: 'Minneapolis, MN', to: 'MSP Airport, MN' },
      bgDark: 'linear-gradient(135deg, #0078d4, #004e8c)',
      bgLight: 'linear-gradient(135deg, #0ea5e9, #0284c7)',
      extraCss: `.map-grid{position:absolute;inset:0;overflow:hidden;background:#0f172a}.map-tile{position:absolute;width:256px;height:256px;filter:brightness(.78)}`,
      html: `<div class="tile"><div class="flip" id="flip">
        <div class="face">
          <div class="top"><span class="eyebrow">DRIVE TIME</span><span class="eyebrow" id="mi"></span></div>
          <div class="mid" style="justify-content:center"><div class="hero" id="min">— min</div><div class="sub" id="rt"></div></div>
          <div class="foot"><span id="upd"></span></div>
        </div>
        <div class="face back" style="padding:0">
          <div class="map-grid" id="grid"></div><div class="photo-scrim"></div>
          <div class="photo-fg" style="justify-content:flex-end"><div class="big" id="rt2"></div></div>
        </div>
      </div></div>`,
      js: `
let coords = null;
function drawMap(lat, lon) {
  const grid = document.getElementById('grid'); grid.innerHTML = '';
  const z = 11, n = Math.pow(2, z), latRad = (lat * Math.PI) / 180;
  const xf = ((lon + 180) / 360) * n, yf = ((1 - Math.log(Math.tan(latRad) + 1 / Math.cos(latRad)) / Math.PI) / 2) * n;
  const cx = Math.floor(xf), cy = Math.floor(yf), offX = (xf - cx) * 256, offY = (yf - cy) * 256;
  const w = window.innerWidth || 320, h = window.innerHeight || 240;
  const rx = Math.min(4, Math.max(1, Math.ceil(w / 512) + 1));
  const ry = Math.min(3, Math.max(1, Math.ceil(h / 512) + 1));
  for (let dx = -rx; dx <= rx; dx++) for (let dy = -ry; dy <= ry; dy++) {
    const tx = ((cx + dx) % n + n) % n, ty = cy + dy; if (ty < 0 || ty >= n) continue;
    const im = document.createElement('img'); im.className = 'map-tile';
    im.src = 'https://server.arcgisonline.com/ArcGIS/rest/services/World_Street_Map/MapServer/tile/' + z + '/' + ty + '/' + tx;
    im.style.left = Math.round(w / 2 - offX + dx * 256) + 'px'; im.style.top = Math.round(h / 2 - offY + dy * 256) + 'px';
    grid.appendChild(im);
  }
}
function render(raw){
  applyTheme(raw);
  const d = raw || {};
  setText('min', d.minutes !== undefined && d.minutes !== null ? d.minutes + ' min' : '—');
  setText('mi', d.miles !== undefined && d.miles !== null ? d.miles + ' mi' : '');
  const label = (d.from || '') + (d.to ? ' → ' + d.to : '');
  setText('rt', label); setText('rt2', label);
  setText('upd', d.updatedAt ? new Date(d.updatedAt).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' }) : '');
  if (Number.isFinite(Number(d.lat)) && Number.isFinite(Number(d.lon))) {
    coords = { lat: Number(d.lat), lon: Number(d.lon) };
    drawMap(coords.lat, coords.lon);
  }
}
render(window.HERMES_DATA || {}); window.addEventListener('hermes:data', e => render(e.detail || {}));
setInterval(() => { if (coords) document.getElementById('flip').classList.toggle('flipped'); }, 8500);
`,
    }),
    tileArtifact({
      slug: 'auto-webshot-tile',
      name: 'Auto Playwright Website Screenshot Live Tile',
      description: 'Async Playwright (with Firecrawl fallback) Website Screenshot Live Tile! Pass `{ url: "https://news.ycombinator.com", title?: "Hacker News" }` — renders a live snapshot of ANY website asynchronously with a smooth loading indicator and displays it edge-to-edge as a crisp image!',
      tags: ['auto', 'web', 'website', 'screenshot', 'playwright', 'firecrawl', 'live'],
      dataKeys: ['url', 'site', 'title', 'domain', 'imageUrl', 'capturedAt', 'error'],
      defaultData: { url: '', title: 'Website Snapshot' },
      bgDark: 'linear-gradient(135deg, #1d4ed8, #1e1b4b)',
      bgLight: 'linear-gradient(135deg, #2563eb, #1d4ed8)',
      extraCss: `.shot-img{position:absolute;inset:0;width:100%;height:100%;object-fit:cover;object-position:top center}`,
      html: `<div class="tile"><div class="flip" id="flip">
        <div class="face" style="padding:0">
          <img class="shot-img" id="img" alt="" style="display:none"/>
          <div class="photo-scrim"></div>
          <div class="photo-fg" style="justify-content:flex-end">
            <div class="big" id="title"></div>
            <div class="sub" id="dom"></div>
          </div>
        </div>
        <div class="face back">
          <div class="top"><span class="eyebrow">WEB SNAPSHOT</span><span class="eyebrow" id="tm"></span></div>
          <div class="mid" style="justify-content:center">
            <div class="big" id="title2"></div>
            <div class="sub" id="url" style="word-break:break-all;color:#fff;opacity:.88"></div>
          </div>
        </div>
      </div></div>`,
      js: `
let hasShot = false;
function render(raw){
  applyTheme(raw);
  const d = raw || {};
  const title = d.title || d.domain || 'Website Snapshot';
  setText('title', title); setText('title2', title);
  setText('dom', d.error ? ('Capture issue: ' + d.error) : (d.domain || ''));
  setText('url', d.url || '');
  setText('tm', d.capturedAt ? new Date(d.capturedAt).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' }) : '');
  const im = document.getElementById('img'), u = safeUrl(d.imageUrl || '');
  if (u) { im.src = u; im.style.display = 'block'; hasShot = true; } else { im.style.display = 'none'; hasShot = false; }
}
render(window.HERMES_DATA || {}); window.addEventListener('hermes:data', e => render(e.detail || {}));
setInterval(() => { if (hasShot) document.getElementById('flip').classList.toggle('flipped'); }, 12000);
`,
    }),
    tileArtifact({
      slug: 'live-svg-canvas',
      name: 'Live SVG Drawing Canvas Tile',
      description: 'Reusable vector drawing Live Tile! Pass ANY inline SVG markup via `{ svg: "<svg viewBox=\'0 0 200 200\'>...</svg>", title?: "...", subtitle?: "...", caption?: "...", bg?: "#0f172a", flipNotes?: "..." }` — safely sanitizes and renders crisp full-bleed vector graphics, diagrams, charts, icons, or illustrations on the TV, with optional 3D flip back for notes!',
      tags: ['svg', 'vector', 'draw', 'diagram', 'art', 'custom', 'canvas'],
      dataKeys: ['svg', 'title', 'subtitle', 'caption', 'bg', 'flipNotes'],
      defaultData: {},
      bgDark: 'linear-gradient(135deg, #0f172a, #1e1b4b)',
      bgLight: 'linear-gradient(135deg, #f8fafc, #e2e8f0)',
      extraCss: `.svg-stage{flex:1;min-height:0;width:100%;display:flex;align-items:center;justify-content:center;overflow:hidden}.svg-stage svg{width:100%;height:100%;max-width:100%;max-height:100%;display:block}body.day .face{color:#0f172a}body.day .sub{color:rgba(15,23,42,.74)}`,
      html: `<div class="tile"><div class="flip" id="flip">
        <div class="face" id="front">
          <div class="top" id="hdr"><span class="eyebrow" id="title"></span><span class="eyebrow" id="sub"></span></div>
          <div class="svg-stage" id="stage"></div>
          <div class="foot" id="ftr" style="display:none"><span id="cap"></span></div>
        </div>
        <div class="face back" id="back">
          <div class="top"><span class="eyebrow" id="title2">NOTES</span></div>
          <div class="mid"><div class="sub" id="notes" style="color:inherit;font-weight:600"></div></div>
        </div>
      </div></div>`,
      js: `
let hasBack = false;
function sanitizeSvg(markup) {
  if (!markup || typeof markup !== 'string') return null;
  const cleaned = markup
    .replace(/<script[\\s\\S]*?<\\/script>/gi, '')
    .replace(/<foreignObject[\\s\\S]*?<\\/foreignObject>/gi, '')
    .replace(/\\son[a-z]+\\s*=\\s*("[^"]*"|'[^']*'|[^\\s>]+)/gi, '')
    .replace(/javascript:/gi, '');
  const parser = new DOMParser();
  const doc = parser.parseFromString(cleaned, 'image/svg+xml');
  if (doc.querySelector('parsererror')) return null;
  const svg = doc.documentElement;
  if (!svg || svg.tagName.toLowerCase() !== 'svg') return null;
  svg.querySelectorAll('script, foreignObject, iframe, object, embed').forEach(n => n.remove());
  svg.querySelectorAll('*').forEach(el => {
    Array.from(el.attributes).forEach(attr => {
      const n = attr.name.toLowerCase();
      if (n.startsWith('on') || /^\\s*javascript:/i.test(attr.value)) el.removeAttribute(attr.name);
    });
  });
  if (!svg.getAttribute('preserveAspectRatio')) svg.setAttribute('preserveAspectRatio', 'xMidYMid meet');
  return document.importNode(svg, true);
}
function safeBg(v) {
  return typeof v === 'string' && /^(#[0-9a-fA-F]{3,8}|rgba?\\([^)]+\\)|linear-gradient\\([^;{}]+\\)|radial-gradient\\([^;{}]+\\))$/.test(v.trim()) ? v.trim() : '';
}
function render(raw) {
  applyTheme(raw);
  const d = (raw && raw.svgTile) || raw || {};
  const title = d.title || '';
  const sub = d.subtitle || '';
  const cap = d.caption || '';
  setText('title', title);
  setText('sub', sub);
  setText('title2', title || 'NOTES');
  document.getElementById('hdr').style.display = (title || sub) ? 'flex' : 'none';
  setText('cap', cap);
  document.getElementById('ftr').style.display = cap ? 'flex' : 'none';
  const bg = safeBg(d.bg || d.background || '');
  document.getElementById('front').style.background = bg || '';
  document.getElementById('back').style.background = bg || '';
  const stage = document.getElementById('stage');
  stage.innerHTML = '';
  const node = sanitizeSvg(d.svg || d.markup || '');
  if (node) {
    stage.appendChild(node);
  } else {
    const empty = document.createElement('div');
    empty.className = 'sub';
    empty.textContent = d.svg ? 'Invalid SVG markup' : 'Ready for SVG markup';
    stage.appendChild(empty);
  }
  const notes = d.flipNotes || d.notes || d.description || '';
  setText('notes', notes);
  hasBack = Boolean(notes);
}
render(window.HERMES_DATA || {});
window.addEventListener('hermes:data', e => render(e.detail || {}));
setInterval(() => { if (hasBack) document.getElementById('flip').classList.toggle('flipped'); }, 9000);
`,
    }),
    tileArtifact({
      slug: 'auto-llm-tile',
      name: 'Auto AI Text Prompt Live Tile (DeepSeek Flash)',
      description: 'Zero-effort async AI Text Prompt Live Tile powered by OpenCode Go DeepSeek V4.1 Flash! Pass ANY text prompt via `{ prompt: "a short dirty joke about octopuses", title?: "...", color?: "magenta"|"blue"|"teal"|"violet"|"amber"|"crimson"|"emerald"|"cyan"|"indigo", flipPrompt?: "..." }` — server queries DeepSeek Flash asynchronously (with Metro loading spinner) and displays the punchy response with auto-scroll & optional 3D flip back!',
      tags: ['auto', 'ai', 'llm', 'prompt', 'text', 'joke', 'deepseek', 'dynamic'],
      dataKeys: ['prompt', 'query', 'title', 'text', 'backTitle', 'backText', 'color', 'flipPrompt'],
      defaultData: {},
      bgDark: 'linear-gradient(135deg, #6d28d9, #3b0764)',
      bgLight: 'linear-gradient(135deg, #7c3aed, #5b21b6)',
      extraCss: `.llm-txt{font-weight:800;line-height:1.26;letter-spacing:-0.015em;font-size:clamp(13px,9.5vmin,36px)}.llm-txt.med{font-size:clamp(11px,6.8vmin,24px);font-weight:700;line-height:1.28}.llm-txt.sm{font-size:clamp(10px,5.5vmin,19px);font-weight:600;line-height:1.32}`,
      html: `<div class="tile"><div class="flip" id="flip">
        <div class="face" id="f1">
          <div class="top"><span class="eyebrow" id="hdr">HERMES AI</span></div>
          <div class="mid" style="justify-content:flex-start"><div class="llm-txt" id="txt"></div></div>
          <div class="foot" id="ft" style="display:none"><span id="hint"></span></div>
        </div>
        <div class="face back" id="f2">
          <div class="top"><span class="eyebrow" id="hdr2">PUNCHLINE</span></div>
          <div class="mid" style="justify-content:flex-start"><div class="llm-txt" id="btxt"></div></div>
        </div>
      </div></div>`,
      js: `
const COLORS = {
  blue: ['linear-gradient(135deg,#0078d4,#004e8c)', 'linear-gradient(135deg,#0ea5e9,#0284c7)'],
  teal: ['linear-gradient(135deg,#008272,#004b40)', 'linear-gradient(135deg,#14b8a6,#0f766e)'],
  emerald: ['linear-gradient(135deg,#107c10,#064e3b)', 'linear-gradient(135deg,#10b981,#047857)'],
  violet: ['linear-gradient(135deg,#6d28d9,#3b0764)', 'linear-gradient(135deg,#8b5cf6,#6d28d9)'],
  magenta: ['linear-gradient(135deg,#b4009e,#701a75)', 'linear-gradient(135deg,#db2777,#9d174d)'],
  amber: ['linear-gradient(135deg,#d97706,#92400e)', 'linear-gradient(135deg,#f59e0b,#b45309)'],
  crimson: ['linear-gradient(135deg,#c50f1f,#7f1d1d)', 'linear-gradient(135deg,#ef4444,#b91c1c)'],
  cyan: ['linear-gradient(135deg,#0284c7,#0c4a6e)', 'linear-gradient(135deg,#06b6d4,#0e7490)'],
  indigo: ['linear-gradient(135deg,#4338ca,#1e1b4b)', 'linear-gradient(135deg,#6366f1,#4338ca)'],
};
let hasBack = false;
function fitTxt(id, text) {
  const el = document.getElementById(id);
  if (!el) return;
  const s = String(text || '');
  el.textContent = s;
  el.className = 'llm-txt' + (s.length > 150 ? ' sm' : s.length > 55 ? ' med' : '');
}
function render(raw) {
  applyTheme(raw);
  const d = raw || {};
  const isDay = document.body.classList.contains('day');
  const pal = COLORS[String(d.color || '').toLowerCase()];
  if (pal) {
    document.getElementById('f1').style.background = isDay ? pal[1] : pal[0];
    document.getElementById('f2').style.background = isDay ? pal[1] : pal[0];
  }
  setText('hdr', d.title || 'HERMES AI');
  fitTxt('txt', d.text || (d.prompt ? 'Thinking…' : 'Send any prompt to populate'));
  const backText = String(d.backText || '').trim();
  hasBack = Boolean(backText);
  setText('hdr2', d.backTitle || d.title || 'MORE');
  fitTxt('btxt', backText);
  document.getElementById('ft').style.display = hasBack ? 'flex' : 'none';
  setText('hint', hasBack ? (d.backTitle || 'Flips for more') : '');
}
render(window.HERMES_DATA || {});
window.addEventListener('hermes:data', e => render(e.detail || {}));
setInterval(() => { if (hasBack) document.getElementById('flip').classList.toggle('flipped'); }, 7500);
`,
    }),
    tileArtifact({
      slug: 'auto-jeopardy-tile',
      name: 'Auto Jeopardy! Vector Clue Live Tile',
      description: 'Zero-effort Jeopardy! Live Tile powered by your `jeopardy` vector-store library! Pass `{ topic: "octopuses" }` (or any topic/query, optional `count: 5`) — server queries the vector store, displays iconic Jeopardy! blue clues with golden $value & category on front, and flips in 3D to reveal the answer on the back!',
      tags: ['auto', 'jeopardy', 'trivia', 'quiz', 'game', 'vector-store'],
      dataKeys: ['topic', 'query', 'count', 'clues', 'waitForGuess', 'revealed'],
      defaultData: {},
      bgDark: 'linear-gradient(135deg, #0b18c8, #050a6e)',
      bgLight: 'linear-gradient(135deg, #1d4ed8, #1e3a8a)',
      extraCss: `.val{color:#fbbf24;font-weight:900;letter-spacing:.04em}.clue-txt{font-family:Georgia,"Times New Roman",serif;font-weight:700;text-transform:uppercase;letter-spacing:.02em;text-shadow:0 2px 6px rgba(0,0,0,.55);line-height:1.26;font-size:clamp(11px,8.2vmin,28px)}.clue-txt.med{font-size:clamp(10px,6.6vmin,22px)}.clue-txt.sm{font-size:clamp(9px,5.4vmin,18px)}.ans-txt{color:#fde047;font-weight:900;font-size:clamp(14px,12vmin,42px);line-height:1.15;text-shadow:0 2px 8px rgba(0,0,0,.45)}.ans-txt.med{font-size:clamp(12px,8.5vmin,30px)}.ans-txt.sm{font-size:clamp(11px,6.6vmin,22px)}`,
      html: `<div class="tile"><div class="flip" id="flip">
        <div class="face">
          <div class="top"><span class="eyebrow" id="cat">JEOPARDY!</span><span class="eyebrow val" id="val">$400</span></div>
          <div class="mid" style="justify-content:center"><div class="clue-txt" id="clue"></div></div>
          <div class="foot"><span id="yr"></span><span id="idx"></span></div>
        </div>
        <div class="face back" style="background:linear-gradient(135deg,#04088a,#030552)">
          <div class="top"><span class="eyebrow" id="cat2">RESPONSE</span><span class="eyebrow val" id="val2"></span></div>
          <div class="mid" style="justify-content:center"><div class="ans-txt" id="ans"></div></div>
          <div class="foot"><span id="dd"></span><span id="idx2"></span></div>
        </div>
      </div></div>`,
      js: `
let clues = [], pos = 0, flipped = false, manual = false, lastSig = '';
function fitClass(el, base, text) {
  if (!el) return;
  const s = String(text || '');
  el.textContent = s;
  el.className = base + (s.length > 130 ? ' sm' : s.length > 65 ? ' med' : '');
}
function paint() {
  if (!clues.length) {
    setText('cat', 'JEOPARDY!');
    setText('val', '');
    fitClass(document.getElementById('clue'), 'clue-txt', 'Pass any topic to draw real Jeopardy! clues.');
    return;
  }
  const c = clues[pos % clues.length];
  const dollar = typeof c.value === 'string' && c.value.startsWith('$') ? c.value : '$' + (c.value || 400);
  const idxText = clues.length > 1 ? ((pos % clues.length) + 1) + ' / ' + clues.length : '';
  setText('cat', c.category || 'JEOPARDY!');
  setText('cat2', c.category || 'RESPONSE');
  setText('val', dollar);
  setText('val2', dollar);
  fitClass(document.getElementById('clue'), 'clue-txt', c.clue || '');
  fitClass(document.getElementById('ans'), 'ans-txt', manual && !flipped ? '' : (c.response || c.answer || ''));
  setText('yr', c.year ? String(c.year) : '');
  setText('idx', idxText);
  setText('idx2', idxText);
  setText('dd', c.dailyDouble ? 'DAILY DOUBLE' : '');
}
function render(raw) {
  applyTheme(raw);
  const d = raw || {};
  if (Array.isArray(d.clues) && d.clues.length) {
    const hold = d.waitForGuess === true;
    const show = hold && d.revealed === true;
    const sig = JSON.stringify(d.clues);
    if (manual === hold && (!hold || show === flipped) && sig === lastSig) return;
    lastSig = sig;
    manual = hold;
    clues = d.clues;
    pos = 0;
    flipped = show;
    document.getElementById('flip').classList.toggle('flipped', show);
    paint();
  } else {
    paint();
  }
}
render(window.HERMES_DATA || {});
window.addEventListener('hermes:data', e => render(e.detail || {}));
setInterval(() => {
  if (manual || !clues.length) return;
  const fl = document.getElementById('flip');
  if (!flipped) {
    flipped = true;
    fl.classList.add('flipped');
  } else {
    flipped = false;
    fl.classList.remove('flipped');
    setTimeout(() => { if (!manual) { pos = (pos + 1) % clues.length; paint(); } }, 450);
  }
}, 8000);
`,
    }),
    tileArtifact({
      slug: 'auto-nasa-tile',
      name: 'Auto NASA Space & Astronomy Live Tile',
      description: 'Zero-effort NASA API Live Tile! Pass `{ mode: "apod" }` (Astronomy Picture of the Day — default, optional `date: "YYYY-MM-DD"`), `{ mode: "mars" }` (latest Curiosity Mars Rover photo), or `{ mode: "neo" }` (Near-Earth Asteroids passing today) — full-bleed space photo on front, auto-scrolling NASA explanation on 3D flip back!',
      tags: ['auto', 'nasa', 'space', 'astronomy', 'apod', 'mars', 'science'],
      dataKeys: ['mode', 'date', 'title', 'explanation', 'imageUrl', 'copyright', 'asteroids'],
      defaultData: {},
      bgDark: 'linear-gradient(135deg, #0b1120, #1e1b4b)',
      bgLight: 'linear-gradient(135deg, #1e293b, #312e81)',
      html: `<div class="tile"><div class="flip" id="flip">
        <div class="face" style="padding:0" id="frontPhoto">
          <img class="photo-bg" id="img" alt="" style="display:none"/>
          <div class="photo-scrim"></div>
          <div class="photo-fg">
            <div class="top"><span class="eyebrow" id="hdr">NASA APOD</span><span class="eyebrow" id="dt"></span></div>
            <div id="neoBox" style="display:none;flex:1;min-height:0;overflow-y:auto"><div class="rows" id="neoRows"></div></div>
            <div style="margin-top:auto">
              <div class="big" id="title"></div>
              <div class="sub" id="copy"></div>
            </div>
          </div>
        </div>
        <div class="face back">
          <div class="top"><span class="eyebrow" id="hdr2">NASA BRIEF</span><span class="eyebrow" id="dt2"></span></div>
          <div class="mid"><div class="sub" id="exp" style="color:#fff"></div></div>
        </div>
      </div></div>`,
      js: `
let hasBack = false;
function render(raw) {
  applyTheme(raw);
  const d = raw || {};
  const mode = String(d.mode || 'apod').toLowerCase();
  setText('hdr', mode === 'mars' ? 'NASA MARS ROVER' : mode === 'neo' ? 'NASA ASTEROIDS' : 'NASA APOD');
  setText('hdr2', d.title || 'NASA BRIEF');
  setText('dt', d.date || '');
  setText('dt2', d.date || '');
  setText('title', d.title || 'NASA Space');
  setText('copy', d.copyright ? '© ' + d.copyright : '');
  setText('exp', d.explanation || '');
  hasBack = Boolean(d.explanation);
  const im = document.getElementById('img');
  const u = safeUrl(d.imageUrl || '');
  if (u) { im.src = u; im.style.display = 'block'; } else { im.style.display = 'none'; }
  const neoBox = document.getElementById('neoBox'), neoRows = document.getElementById('neoRows');
  const ast = Array.isArray(d.asteroids) ? d.asteroids : [];
  neoRows.innerHTML = '';
  if (ast.length) {
    neoBox.style.display = 'block';
    ast.slice(0, 5).forEach(a => {
      const r = document.createElement('div'); r.className = 'row';
      const x = document.createElement('span'); x.textContent = (a.hazardous ? '⚠ ' : '') + a.name;
      const y = document.createElement('span'); y.textContent = a.diameterM + 'm · ' + Math.round(a.missKm / 1000) + 'k km';
      r.append(x, y); neoRows.appendChild(r);
    });
  } else {
    neoBox.style.display = 'none';
  }
}
render(window.HERMES_DATA || {});
window.addEventListener('hermes:data', e => render(e.detail || {}));
setInterval(() => { if (hasBack) document.getElementById('flip').classList.toggle('flipped'); }, 9000);
`,
    }),
    tileArtifact({
      slug: 'auto-firecrawl-tile',
      name: 'Auto Firecrawl Website Summary Live Tile',
      description: 'Zero-effort Firecrawl MCP Website Summary Live Tile! Pass `{ url: "https://...", title?, focus? }` — scrapes clean readable text from ANY website via Firecrawl MCP and summarizes it with DeepSeek Flash into a crisp front digest + 3D flipping key takeaways on the back!',
      tags: ['auto', 'firecrawl', 'web', 'website', 'summary', 'article', 'reader'],
      dataKeys: ['url', 'title', 'domain', 'summary', 'points', 'focus', 'scrapedAt'],
      defaultData: {},
      bgDark: 'linear-gradient(135deg, #c2410c, #7c2d12)',
      bgLight: 'linear-gradient(135deg, #ea580c, #c2410c)',
      html: `<div class="tile"><div class="flip" id="flip">
        <div class="face">
          <div class="top"><span class="eyebrow" id="dom">WEB SUMMARY</span><span class="eyebrow" id="tm"></span></div>
          <div class="mid" style="justify-content:flex-start">
            <div class="big" id="title"></div>
            <div class="sub" id="sum" style="color:rgba(255,255,255,.92)"></div>
          </div>
        </div>
        <div class="face back">
          <div class="top"><span class="eyebrow">KEY TAKEAWAYS</span><span class="eyebrow" id="dom2"></span></div>
          <div class="mid"><div class="rows" id="pts"></div></div>
        </div>
      </div></div>`,
      js: `
let hasBack = false;
function render(raw) {
  applyTheme(raw);
  const d = raw || {};
  setText('dom', String(d.domain || 'WEB SUMMARY').toUpperCase());
  setText('dom2', String(d.domain || '').toUpperCase());
  setText('tm', d.scrapedAt ? new Date(d.scrapedAt).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' }) : '');
  setText('title', d.title || d.domain || 'Website Summary');
  setText('sum', d.summary || '');
  const pts = Array.isArray(d.points) ? d.points : [];
  hasBack = pts.length > 0;
  const box = document.getElementById('pts'); box.innerHTML = '';
  pts.slice(0, 5).forEach(p => {
    const r = document.createElement('div'); r.className = 'row';
    const s = document.createElement('span'); s.textContent = String(p).replace(/^[*•-]\\s+/, '');
    r.appendChild(s); box.appendChild(r);
  });
}
render(window.HERMES_DATA || {});
window.addEventListener('hermes:data', e => render(e.detail || {}));
setInterval(() => { if (hasBack) document.getElementById('flip').classList.toggle('flipped'); }, 8500);
`,
    }),
    tileArtifact({
      slug: 'live-digital-clock',
      name: 'Live Digital & World Clock Tile',
      description: 'Dynamic self-ticking Windows Live Tile digital clock! Pass `{}` for local time or `{ timezone: "America/New_York", clockLabel: "NEW YORK", format24?: false, zones?: [{ label, tz }] }` — live ticking HH:MM:SS, date, day-elapsed progress bar on front, and flips in 3D to live world clocks on the back!',
      tags: ['clock', 'time', 'digital', 'world-clock', 'live', 'dynamic'],
      dataKeys: ['timezone', 'clockLabel', 'format24', 'zones'],
      defaultData: {},
      bgDark: 'linear-gradient(135deg, #0284c7, #0c4a6e)',
      bgLight: 'linear-gradient(135deg, #0ea5e9, #0369a1)',
      extraCss: `.clk-row{display:flex;align-items:baseline;gap:clamp(4px,2vmin,10px);min-width:0}.clk-hm{font-size:clamp(26px,27vmin,118px);font-weight:800;line-height:.98;letter-spacing:-0.04em;font-variant-numeric:tabular-nums}.clk-sec{font-size:clamp(13px,10vmin,38px);font-weight:700;opacity:.82;font-variant-numeric:tabular-nums}.clk-ampm{font-size:clamp(11px,7vmin,24px);font-weight:800;opacity:.76;letter-spacing:.05em}.day-bar{width:100%;height:clamp(4px,1.5vmin,8px);background:rgba(255,255,255,.22);overflow:hidden;margin-top:clamp(4px,2vmin,10px)}.day-fill{height:100%;background:#fff;transition:width .8s linear}@media (max-width:215px) and (max-height:185px){.clk-hm{font-size:clamp(20px,22vmin,34px)!important}.clk-sec{font-size:12px!important}}`,
      html: `<div class="tile"><div class="flip" id="flip">
        <div class="face">
          <div class="top"><span class="eyebrow" id="lbl">LOCAL TIME</span><span class="eyebrow" id="tzTag"></span></div>
          <div class="mid" style="justify-content:center">
            <div class="clk-row"><span class="clk-hm" id="hm">--:--</span><span class="clk-sec" id="sec">00</span><span class="clk-ampm" id="ampm"></span></div>
            <div class="sub" id="dt"></div>
            <div class="day-bar"><div class="day-fill" id="dayFill" style="width:0%"></div></div>
          </div>
          <div class="foot"><span id="dayPct"></span><span id="wk"></span></div>
        </div>
        <div class="face back">
          <div class="top"><span class="eyebrow">WORLD CLOCKS</span><span class="eyebrow" id="dt2"></span></div>
          <div class="mid"><div class="rows" id="zrows"></div></div>
        </div>
      </div></div>`,
      js: `
let cfg = { timezone: 'America/Chicago', label: 'LOCAL TIME', format24: false, zones: [
  { label: 'Minneapolis', tz: 'America/Chicago' },
  { label: 'New York', tz: 'America/New_York' },
  { label: 'London', tz: 'Europe/London' },
  { label: 'Tokyo', tz: 'Asia/Tokyo' },
] };
function fmtParts(now, tz, f24) {
  try {
    const p = new Intl.DateTimeFormat('en-US', {
      timeZone: tz, hour: 'numeric', minute: '2-digit', second: '2-digit', hour12: !f24,
    }).formatToParts(now);
    const g = (t) => (p.find(x => x.type === t) || {}).value || '';
    return { h: g('hour'), m: g('minute'), s: g('second'), dp: g('dayPeriod') };
  } catch {
    return { h: String(now.getHours()), m: String(now.getMinutes()).padStart(2,'0'), s: String(now.getSeconds()).padStart(2,'0'), dp: '' };
  }
}
function tick() {
  const now = new Date();
  const p = fmtParts(now, cfg.timezone, cfg.format24);
  setText('hm', p.h + ':' + p.m);
  setText('sec', ':' + p.s);
  setText('ampm', cfg.format24 ? '' : (p.dp || ''));
  try {
    const dStr = now.toLocaleDateString('en-US', { timeZone: cfg.timezone, weekday: 'long', month: 'short', day: 'numeric' });
    setText('dt', dStr);
    setText('dt2', now.toLocaleDateString('en-US', { timeZone: cfg.timezone, month: 'short', day: 'numeric' }).toUpperCase());
    const p24 = fmtParts(now, cfg.timezone, true);
    const mins = (Number(p24.h) % 24) * 60 + Number(p24.m);
    const pct = Math.max(0, Math.min(100, Math.round((mins / 1440) * 100)));
    document.getElementById('dayFill').style.width = pct + '%';
    setText('dayPct', pct + '% of day');
    const tzShort = now.toLocaleTimeString('en-US', { timeZone: cfg.timezone, timeZoneName: 'short' }).split(' ').pop() || '';
    setText('tzTag', tzShort);
  } catch {}
  const box = document.getElementById('zrows');
  if (box) {
    box.innerHTML = '';
    (cfg.zones || []).slice(0, 4).forEach(z => {
      const r = document.createElement('div'); r.className = 'row';
      const a = document.createElement('span'); a.textContent = String(z.label || z.tz);
      const b = document.createElement('span');
      try {
        b.textContent = now.toLocaleTimeString('en-US', { timeZone: z.tz, hour: 'numeric', minute: '2-digit', hour12: !cfg.format24 });
      } catch { b.textContent = '--:--'; }
      r.append(a, b); box.appendChild(r);
    });
  }
}
function render(raw) {
  applyTheme(raw);
  const d = raw || {};
  if (d.timezone) cfg.timezone = String(d.timezone);
  if (d.clockLabel || d.label) cfg.label = String(d.clockLabel || d.label);
  if (typeof d.format24 === 'boolean') cfg.format24 = d.format24;
  if (Array.isArray(d.zones) && d.zones.length) cfg.zones = d.zones;
  setText('lbl', cfg.label);
  tick();
}
render(window.HERMES_DATA || {});
window.addEventListener('hermes:data', e => render(e.detail || {}));
setInterval(tick, 1000);
setInterval(() => document.getElementById('flip').classList.toggle('flipped'), 12000);
`,
    }),
    tileArtifact({
      slug: 'live-cellular-automata',
      name: 'Live Cellular Automata Simulation Tile',
      description: 'Real-time smooth HTML5 Canvas Cellular Automata Live Tile (zero harsh flashing, silky phosphor trails)! Supports Conway\'s Game of Life (`"life"`), HighLife (`"highlife"`), Brian\'s Brain (`"brians-brain"`), and 1D elementary automata (`"rule30"`, `"rule110"`). Pass `{ rule?: "life"|"highlife"|"brians-brain"|"rule30"|"rule110", palette?: "cyan"|"emerald"|"amber"|"magenta"|"violet", simTitle?: "..." }`.',
      tags: ['thinking', 'aesthetic', 'cellular-automata', 'game-of-life', 'simulation', 'canvas', 'generative', 'math', 'dynamic'],
      dataKeys: ['rule', 'palette', 'simTitle'],
      defaultData: {},
      bgDark: '#050814',
      bgLight: '#0b1224',
      extraCss: `.ca-cv{position:absolute;inset:0;width:100%;height:100%;display:block}.ca-hud{position:relative;z-index:2;padding:clamp(8px,4.5vmin,20px);height:100%;box-sizing:border-box;display:none;flex-direction:column;justify-content:space-between;pointer-events:none;background:linear-gradient(to bottom,rgba(4,7,18,.62),transparent 30%,transparent 72%,rgba(4,7,18,.65))}`,
      html: `<div class="tile"><canvas class="ca-cv" id="cv"></canvas><div class="ca-hud" style="display:none"><div class="top"><span class="eyebrow" id="lbl"></span><span class="eyebrow" id="gen"></span></div><div class="foot"><span id="rinfo"></span><span id="pop"></span></div></div></div>`,
      js: `
const PALETTES = {
  cyan:    { bg: '#050914', fade: 'rgba(5,9,20,0.34)', a: '#67e8f9', b: '#22d3ee', c: '#0284c7', d: '#1d4ed8' },
  emerald: { bg: '#04110b', fade: 'rgba(4,17,11,0.34)', a: '#6ee7b7', b: '#10b981', c: '#059669', d: '#047857' },
  amber:   { bg: '#120a04', fade: 'rgba(18,10,4,0.34)', a: '#fef08a', b: '#f59e0b', c: '#d97706', d: '#92400e' },
  magenta: { bg: '#110414', fade: 'rgba(17,4,20,0.34)', a: '#f9a8d4', b: '#e879f9', c: '#c026d3', d: '#7e22ce' },
  violet:  { bg: '#09061a', fade: 'rgba(9,6,26,0.34)', a: '#c4b5fd', b: '#818cf8', c: '#6366f1', d: '#4338ca' },
};
const RULE_META = {
  life:          { name: "CONWAY'S LIFE", code: 'B3/S23', kind: '2d', born: [3], surv: [2, 3] },
  highlife:      { name: 'HIGHLIFE',      code: 'B36/S23', kind: '2d', born: [3, 6], surv: [2, 3] },
  'brians-brain':{ name: "BRIAN'S BRAIN", code: '3-STATE', kind: 'brain' },
  rule30:        { name: 'RULE 30',       code: '1D ELEMENTARY', kind: '1d', num: 30 },
  rule110:       { name: 'RULE 110',      code: '1D TURING', kind: '1d', num: 110 },
};

let ruleKey = 'life', palKey = 'cyan', initializedKey = '';
let cols = 42, rows = 28, cellSz = 8, grid = null, next = null, age = null, gen = 0, lastSig = '', stale = 0;
let row1d = null, hist1d = [];
const cv = document.getElementById('cv'), ctx = cv.getContext('2d');

function initGrid() {
  const w = Math.max(160, window.innerWidth || 320);
  const h = Math.max(120, window.innerHeight || 240);
  cellSz = Math.max(5, Math.min(14, Math.round(Math.min(w, h) / 28)));
  if(tune.cells) cellSz=Math.max(2,Math.round(w/tune.cells));
  cols = Math.max(18, Math.min(96, Math.floor(w / cellSz)));
  rows = Math.max(14, Math.min(64, Math.floor(h / cellSz)));
  cv.width = cols * cellSz;
  cv.height = rows * cellSz;
  gen = 0; stale = 0; lastSig = '';
  const pal = PALETTES[palKey] || PALETTES.cyan;
  ctx.fillStyle = pal.bg;
  ctx.fillRect(0, 0, cv.width, cv.height);
  const meta = RULE_META[ruleKey] || RULE_META.life;
  if (meta.kind === '1d') {
    row1d = new Uint8Array(cols);
    row1d[Math.floor(cols / 2)] = 1;
    for (let x = 0; x < cols; x++) if (Math.random() < 0.08) row1d[x] = 1;
    hist1d = [row1d.slice()];
    for (let k = 0; k < Math.floor(rows * 0.65); k++) step(false);
  } else {
    grid = new Uint8Array(cols * rows);
    next = new Uint8Array(cols * rows);
    age = new Uint8Array(cols * rows);
    const density = ruleKey === 'brians-brain' ? 0.16 : 0.28;
    for (let i = 0; i < grid.length; i++) {
      if (Math.random() < density) { grid[i] = 1; age[i] = 1; }
    }
  }
  step(true);
}

function seedBurst() {
  const cx = Math.floor(Math.random() * cols), cy = Math.floor(Math.random() * rows);
  for (let dy = -4; dy <= 4; dy++) for (let dx = -4; dx <= 4; dx++) {
    if (Math.random() < 0.48) {
      const x = (cx + dx + cols) % cols, y = (cy + dy + rows) % rows;
      grid[y * cols + x] = 1; age[y * cols + x] = 1;
    }
  }
}

function step(draw = true) {
  const meta = RULE_META[ruleKey] || RULE_META.life;
  const pal = PALETTES[palKey] || PALETTES.cyan;
  const gap = cellSz >= 7 ? 1 : 0;
  const box = Math.max(1, cellSz - gap);

  if (draw) {
    // Soft phosphor fade prevents any harsh flashing/strobing
    ctx.fillStyle = meta.kind === '1d' ? pal.bg : pal.fade;
    ctx.fillRect(0, 0, cv.width, cv.height);
  }

  let alive = 0;
  if (meta.kind === '1d') {
    const nxt = new Uint8Array(cols);
    const num = meta.num || 110;
    for (let x = 0; x < cols; x++) {
      const l = row1d[(x - 1 + cols) % cols], c = row1d[x], r = row1d[(x + 1) % cols];
      const bit = (l << 2) | (c << 1) | r;
      nxt[x] = (num >> bit) & 1;
      if (nxt[x]) alive++;
    }
    row1d = nxt;
    hist1d.push(nxt.slice());
    if (hist1d.length > rows) hist1d.shift();
    if (draw) {
      for (let y = 0; y < hist1d.length; y++) {
        const row = hist1d[y];
        const frac = y / Math.max(1, hist1d.length - 1);
        ctx.fillStyle = frac > 0.85 ? pal.a : frac > 0.55 ? pal.b : frac > 0.25 ? pal.c : pal.d;
        for (let x = 0; x < cols; x++) if (row[x]) ctx.fillRect(x * cellSz, y * cellSz, box, box);
      }
    }
    if (alive === 0 && draw) initGrid();
  } else {
    let hash = 0;
    for (let y = 0; y < rows; y++) {
      const ym = ((y - 1 + rows) % rows) * cols, y0 = y * cols, yp = ((y + 1) % rows) * cols;
      for (let x = 0; x < cols; x++) {
        const xm = (x - 1 + cols) % cols, xp = (x + 1) % cols;
        const i = y0 + x;
        const cur = grid[i];
        if (meta.kind === 'brain') {
          if (cur === 1) { next[i] = 2; age[i] = 2; }
          else if (cur === 2) { next[i] = 0; age[i] = 0; }
          else {
            const n = (grid[ym+xm]===1)+(grid[ym+x]===1)+(grid[ym+xp]===1)+(grid[y0+xm]===1)+(grid[y0+xp]===1)+(grid[yp+xm]===1)+(grid[yp+x]===1)+(grid[yp+xp]===1);
            next[i] = n === 2 ? 1 : 0;
            age[i] = next[i] ? 1 : 0;
          }
          if (next[i] === 1) {
            alive++; hash = (hash * 31 + i) | 0;
            if (draw) { ctx.fillStyle = pal.b; ctx.fillRect(x * cellSz, y * cellSz, box, box); }
          } else if (next[i] === 2 && draw) {
            ctx.fillStyle = pal.d; ctx.fillRect(x * cellSz, y * cellSz, box, box);
          }
        } else {
          const n = grid[ym+xm]+grid[ym+x]+grid[ym+xp]+grid[y0+xm]+grid[y0+xp]+grid[yp+xm]+grid[yp+x]+grid[yp+xp];
          const live = cur ? meta.surv.includes(n) : meta.born.includes(n);
          next[i] = live ? 1 : 0;
          age[i] = live ? Math.min(255, age[i] + 1) : 0;
          if (live) {
            alive++;
            hash = (hash * 31 + i) | 0;
            if (draw) {
              ctx.fillStyle = age[i] <= 2 ? pal.a : age[i] <= 8 ? pal.b : age[i] <= 22 ? pal.c : pal.d;
              ctx.fillRect(x * cellSz, y * cellSz, box, box);
            }
          }
        }
      }
    }
    const tmp = grid; grid = next; next = tmp;
    const sig = alive + ':' + hash;
    if (sig === lastSig || alive < Math.max(6, Math.floor(cols * rows * 0.015))) stale++;
    else stale = 0;
    lastSig = sig;
    if (stale > 18) { seedBurst(); stale = 0; }
  }
  gen++;
  if (draw && ruleKey !== 'life' && (gen <= 2 || gen % 3 === 0)) {
    setText('gen', 'GEN ' + gen.toLocaleString());
    setText('pop', alive + ' cells');
  }
}

function render(raw) {
  applyTheme(raw);
  const d = raw || {};
  const rk = String(d.rule || 'life').toLowerCase().trim();
  ruleKey = RULE_META[rk] ? rk : 'life';
  const pk = String(d.palette || 'cyan').toLowerCase().trim();
  palKey = PALETTES[pk] ? pk : 'cyan';
  if (tones) {
    const [bg,d,b,a]=tones.colors;
    PALETTES.theme={bg,a,b,c:tones.ramp[120],d,fade:bg+Math.round((100-(tune.trail??65))*2.55).toString(16).padStart(2,'0')};
    palKey='theme';
  } else if(tune.trail!==undefined) {
    PALETTES.adjusted={...PALETTES.cyan,fade:PALETTES.cyan.bg+Math.round((100-tune.trail)*2.55).toString(16).padStart(2,'0')};
    palKey='adjusted';
  }
  const meta = RULE_META[ruleKey];
  const isLife = ruleKey === 'life';
  const hud = document.querySelector('.ca-hud');
  if (hud) hud.style.display = isLife ? 'none' : 'flex';
  if (isLife) {
    setText('lbl', '');
    setText('gen', '');
    setText('rinfo', '');
    setText('pop', '');
  } else {
    setText('lbl', d.simTitle ? String(d.simTitle) : meta.name);
    setText('rinfo', meta.code);
  }
  const cfgKey = JSON.stringify([ruleKey,palKey,tune.cells,tones?.colors]);
  if (cfgKey !== initializedKey) {
    initializedKey = cfgKey;
    initGrid();
  }
}
render(window.HERMES_DATA || {});
window.addEventListener('hermes:data', e => render(e.detail || {}));
window.addEventListener('resize', () => initGrid());
function tickLife(){step(true);setTimeout(tickLife,16500/(tune.speed||100));}
step(true);
startThinkingMotion(()=>setTimeout(tickLife,16500/(tune.speed||100)));
`,
    }),
    tileArtifact({
      slug: 'live-jumpscare-tile',
      name: 'Live Visual Jumpscare Prank Tile',
      description: 'Playful 100% SILENT visual-only animated TV jumpscare tile (zero audio)! Starts innocently calm for `delaySeconds` (default 2.2s), then suddenly lunges with a high-contrast animated SVG creature, strobe flash, and shake animation! Pass `{ style?: "skull"|"ghost"|"spider"|"glitch", delaySeconds?: 2.2, headline?: "BOO!", calmTitle?: "Checking status…" }`.',
      tags: ['jumpscare', 'prank', 'spooky', 'halloween', 'fun', 'animation', 'scare'],
      dataKeys: ['style', 'delaySeconds', 'headline', 'calmTitle'],
      defaultData: { style: 'skull', delaySeconds: 2.2, headline: 'BOO!', calmTitle: 'Checking status…' },
      bgDark: '#04050a',
      bgLight: '#04050a',
      extraCss: `
.js-calm{position:absolute;inset:0;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:12px;background:linear-gradient(135deg,#0f172a,#020617);transition:opacity .08s}
.js-calm.gone{opacity:0;pointer-events:none}
.js-ring{width:clamp(28px,14vmin,56px);height:clamp(28px,14vmin,56px);border:3px solid rgba(255,255,255,.18);border-top-color:#38bdf8;border-radius:50%;animation:jspin 1s linear infinite}
@keyframes jspin{to{transform:rotate(360deg)}}
.js-scare{position:absolute;inset:0;display:flex;flex-direction:column;align-items:center;justify-content:center;opacity:0;transform:scale(0.18);pointer-events:none;background:#000}
.js-scare.active{opacity:1;animation:jlunge .18s cubic-bezier(.1,1.3,.3,1) forwards, jshake .09s linear .18s 12, jstrobe .11s steps(2,end) .15s 10}
.js-art{width:82vmin;height:74vmin;max-width:96%;max-height:82%;filter:drop-shadow(0 0 28px rgba(239,68,68,.95))}
.js-txt{font-size:clamp(24px,18vmin,86px);font-weight:900;letter-spacing:.08em;color:#fff;text-shadow:0 0 24px #ef4444,0 4px 0 #7f1d1d;margin-top:-4vmin}
@keyframes jlunge{0%{transform:scale(0.18) rotate(-8deg)}70%{transform:scale(1.24) rotate(4deg)}100%{transform:scale(1.06) rotate(0deg)}}
@keyframes jshake{0%{transform:translate(-10px,-6px) scale(1.08)}25%{transform:translate(12px,8px) scale(1.12)}50%{transform:translate(-12px,7px) scale(1.05)}75%{transform:translate(10px,-9px) scale(1.14)}100%{transform:translate(0,0) scale(1.06)}}
@keyframes jstrobe{0%{background:#dc2626}50%{background:#000}100%{background:#fff}}
`,
      html: `<div class="tile">
        <div class="js-calm" id="calm"><div class="js-ring"></div><div class="sub" id="clbl" style="color:rgba(255,255,255,.75)">Checking status…</div></div>
        <div class="js-scare" id="scare"><div id="art" class="js-art"></div><div class="js-txt" id="hl">BOO!</div></div>
      </div>`,
      js: `
const SVGS = {
  skull: '<svg viewBox="0 0 200 200" xmlns="http://www.w3.org/2000/svg"><path d="M100 12 C48 12 22 48 22 92 C22 122 38 140 52 150 L54 184 L146 184 L148 150 C162 140 178 122 178 92 C178 48 152 12 100 12 Z" fill="#f8fafc" stroke="#111" stroke-width="5"/><ellipse cx="68" cy="92" rx="22" ry="26" fill="#09090b"/><ellipse cx="132" cy="92" rx="22" ry="26" fill="#09090b"/><circle cx="68" cy="92" r="7" fill="#ef4444"/><circle cx="132" cy="92" r="7" fill="#ef4444"/><path d="M92 128 L100 108 L108 128 Z" fill="#09090b"/><path d="M62 156 L138 156 M74 146 L74 180 M92 146 L92 180 M108 146 L108 180 M126 146 L126 180" stroke="#09090b" stroke-width="6" stroke-linecap="round"/></svg>',
  ghost: '<svg viewBox="0 0 200 200" xmlns="http://www.w3.org/2000/svg"><path d="M35 185 L35 90 C35 40 62 14 100 14 C138 14 165 40 165 90 L165 185 L142 162 L120 185 L100 162 L80 185 L58 162 Z" fill="#e2e8f0"/><ellipse cx="72" cy="84" rx="16" ry="24" fill="#020617"/><ellipse cx="128" cy="84" rx="16" ry="24" fill="#020617"/><circle cx="72" cy="82" r="5" fill="#22d3ee"/><circle cx="128" cy="82" r="5" fill="#22d3ee"/><ellipse cx="100" cy="134" rx="24" ry="30" fill="#020617"/></svg>',
  spider: '<svg viewBox="0 0 200 200" xmlns="http://www.w3.org/2000/svg"><g stroke="#f8fafc" stroke-width="7" fill="none" stroke-linecap="round"><path d="M85 88 L35 40 L12 68"/><path d="M82 102 L22 92 L8 124"/><path d="M84 116 L28 142 L18 178"/><path d="M90 128 L48 172 L46 194"/><path d="M115 88 L165 40 L188 68"/><path d="M118 102 L178 92 L192 124"/><path d="M116 116 L172 142 L182 178"/><path d="M110 128 L152 172 L154 194"/></g><ellipse cx="100" cy="126" rx="34" ry="42" fill="#09090b" stroke="#ef4444" stroke-width="4"/><circle cx="100" cy="76" r="24" fill="#09090b" stroke="#ef4444" stroke-width="4"/><circle cx="88" cy="72" r="6" fill="#ef4444"/><circle cx="112" cy="72" r="6" fill="#ef4444"/><circle cx="96" cy="64" r="3.5" fill="#facc15"/><circle cx="104" cy="64" r="3.5" fill="#facc15"/></svg>',
  glitch: '<svg viewBox="0 0 200 200" xmlns="http://www.w3.org/2000/svg"><rect x="14" y="14" width="172" height="172" fill="#09090b" stroke="#22d3ee" stroke-width="6"/><rect x="34" y="54" width="44" height="34" fill="#ef4444"/><rect x="122" y="54" width="44" height="34" fill="#ef4444"/><rect x="48" y="64" width="14" height="14" fill="#fff"/><rect x="136" y="64" width="14" height="14" fill="#fff"/><path d="M36 132 L62 114 L82 144 L102 116 L122 144 L144 114 L166 134" stroke="#f8fafc" stroke-width="10" fill="none"/></svg>',
};

let timerId = null, loopId = null;
function triggerScare(delayMs) {
  clearTimeout(timerId); clearTimeout(loopId);
  const calm = document.getElementById('calm'), scare = document.getElementById('scare');
  calm.classList.remove('gone');
  scare.classList.remove('active');
  timerId = setTimeout(() => {
    calm.classList.add('gone');
    scare.classList.add('active');
    loopId = setTimeout(() => triggerScare(Math.max(4000, delayMs)), 6500);
  }, delayMs);
}

function render(raw) {
  applyTheme(raw);
  const d = raw || {};
  const style = SVGS[String(d.style || 'skull').toLowerCase()] ? String(d.style).toLowerCase() : 'skull';
  document.getElementById('art').innerHTML = SVGS[style];
  setText('hl', d.headline || 'BOO!');
  setText('clbl', d.calmTitle || 'Checking status…');
  const delayMs = Math.max(400, Math.min(15000, Math.round((Number(d.delaySeconds) || 2.2) * 1000)));
  triggerScare(delayMs);
}
render(window.HERMES_DATA || {});
window.addEventListener('hermes:data', e => render(e.detail || {}));
`,
    }),
    tileArtifact({
      slug: 'live-pixel-pet-world',
      name: 'Live Animated Pixel Aquarium & Pets Tile',
      description: 'Cute animated pixel-art habitat & companion Live Tile! Pass `{ scene?: "aquarium" | "cat" | "dog" | "bird" | "octopus", simTitle?: "..." }` — renders crisp live HTML5 Canvas pixel-art animation: swaying coral reef with swimming fish & bubbles (`aquarium`), playful pixel kitty batting yarn (`cat`), happy bouncing pixel pup chasing a ball (`dog`), singing pixel bird on a branch (`bird`), or blinking pixel octopus (`octopus`)!',
      tags: ['pixel-art', 'aquarium', 'pet', 'cat', 'dog', 'bird', 'octopus', 'cute', 'animation', 'dynamic'],
      dataKeys: ['scene', 'petTitle'],
      defaultData: {},
      bgDark: '#071b2f',
      bgLight: '#0c2c4a',
      extraCss: `.px-cv{position:absolute;inset:0;width:100%;height:100%;display:block;image-rendering:pixelated}.px-hud{position:relative;z-index:2;padding:clamp(8px,4.5vmin,18px);height:100%;box-sizing:border-box;display:flex;flex-direction:column;justify-content:space-between;pointer-events:none}`,
      html: `<div class="tile"><canvas class="px-cv" id="cv"></canvas></div>`,
      js: `
const cv = document.getElementById('cv'), ctx = cv.getContext('2d');
const W = 64, H = 44;
cv.width = W; cv.height = H;
let scene = 'aquarium', tick = 0;

const FISH = [
  { x: 10, y: 14, vx: 0.34, c1: '#fb923c', c2: '#ffffff', sz: 1 },
  { x: 46, y: 22, vx: -0.26, c1: '#38bdf8', c2: '#fde047', sz: 1 },
  { x: 24, y: 30, vx: 0.22, c1: '#f472b6', c2: '#fdf2f8', sz: 1 },
  { x: 52, y: 11, vx: -0.38, c1: '#a3e635', c2: '#ecfccb', sz: 0 },
];
const BUBBLES = Array.from({ length: 12 }, (_, i) => ({ x: 6 + (i * 5) % 52, y: (i * 7) % 36, vy: 0.14 + (i % 3) * 0.06 }));
let petX = 24, petDir = 1, ballX = 48, ballVx = -0.32;

function px(x, y, w, h, c) {
  ctx.fillStyle = c;
  ctx.fillRect(Math.round(x), Math.round(y), Math.round(w), Math.round(h));
}

function drawFish(f) {
  const d = f.vx >= 0 ? 1 : -1;
  const x = Math.round(f.x), y = Math.round(f.y + Math.sin(tick * 0.12 + f.x * 0.15) * 1.2);
  const tailWag = (Math.floor(tick / 6) % 2) ? 1 : 0;
  // Body
  px(x - 3, y - 1, 6, 3, f.c1);
  px(x - 1, y - 2, 3, 5, f.c1);
  // Stripe
  px(x, y - 2, 1, 5, f.c2);
  // Tail
  px(x - d * 4, y - 1 + tailWag, 2, 3, f.c1);
  // Eye
  px(x + d * 2, y - 1, 1, 1, '#09090b');
}

function drawAquarium() {
  // Deep-to-bright water bands
  px(0, 0, W, 12, '#0b3c5d');
  px(0, 12, W, 14, '#082f49');
  px(0, 26, W, 12, '#062238');
  // Sandy floor
  px(0, 38, W, 6, '#d6b370');
  px(0, 38, W, 1, '#e7c98a');
  px(6, 40, 3, 1, '#b89452'); px(26, 41, 4, 1, '#b89452'); px(48, 39, 3, 1, '#b89452');
  // Swaying pixel kelp
  [8, 12, 50, 55].forEach((kx, idx) => {
    for (let seg = 0; seg < 11; seg++) {
      const sway = Math.round(Math.sin(tick * 0.08 + seg * 0.55 + idx) * 1.1);
      px(kx + sway, 37 - seg, 2, 1, seg % 2 ? '#16a34a' : '#22c55e');
    }
  });
  // Coral cluster
  px(28, 34, 2, 4, '#fb7185'); px(26, 35, 2, 2, '#f43f5e'); px(30, 33, 2, 4, '#fda4af');
  // Bubbles
  BUBBLES.forEach(b => {
    b.y -= b.vy;
    if (b.y < 2) { b.y = 37; b.x = 4 + Math.random() * 56; }
    px(b.x + Math.sin(tick * 0.1 + b.y) * 0.6, b.y, 1, 1, 'rgba(186,230,253,0.85)');
  });
  // Swimming fish
  FISH.forEach(f => {
    f.x += f.vx;
    if (f.x > W + 5) f.x = -5;
    if (f.x < -5) f.x = W + 5;
    drawFish(f);
  });
}

function drawCat() {
  // Cozy twilight room + window
  px(0, 0, W, 32, '#1e1b4b');
  px(40, 5, 18, 14, '#0f172a');
  px(48, 5, 1, 14, '#475569'); px(40, 11, 18, 1, '#475569');
  px(52, 7, 3, 3, '#fef08a'); // moon
  // Wood floor + rug
  px(0, 32, W, 12, '#78350f');
  px(10, 35, 44, 7, '#9f1239');
  px(12, 36, 40, 5, '#be123c');
  // Bouncing yarn ball
  ballX += ballVx;
  if (ballX < 34 || ballX > 56) ballVx *= -1;
  px(ballX, 34, 4, 4, '#38bdf8'); px(ballX + 1, 35, 2, 2, '#7dd3fc');
  // Cute orange pixel tabby cat
  const cx = 22, cy = 26, blink = (tick % 70) > 65;
  const tailSway = Math.round(Math.sin(tick * 0.15) * 2);
  // Tail
  px(cx - 5, cy + 4, 4, 2, '#ea580c'); px(cx - 6 + tailSway, cy, 2, 5, '#f97316');
  // Body & paws
  px(cx - 2, cy + 2, 11, 7, '#f97316');
  px(cx, cy + 8, 2, 2, '#fff7ed'); px(cx + 6, cy + 8, 2, 2, '#fff7ed');
  // Head & ears
  px(cx + 3, cy - 5, 9, 7, '#fb923c');
  px(cx + 3, cy - 7, 2, 2, '#ea580c'); px(cx + 10, cy - 7, 2, 2, '#ea580c');
  // Eyes & nose
  if (!blink) { px(cx + 5, cy - 3, 1, 2, '#09090b'); px(cx + 9, cy - 3, 1, 2, '#09090b'); }
  else { px(cx + 5, cy - 2, 2, 1, '#09090b'); px(cx + 9, cy - 2, 2, 1, '#09090b'); }
  px(cx + 7, cy - 1, 1, 1, '#fb7185');
  // Floating pixel heart
  const hy = 15 - (tick % 24) * 0.3;
  px(cx + 12, hy, 1, 1, '#fb7185'); px(cx + 14, hy, 1, 1, '#fb7185'); px(cx + 12, hy + 1, 3, 1, '#fb7185'); px(cx + 13, hy + 2, 1, 1, '#fb7185');
}

function drawDog() {
  // Bright park sky + drifting clouds + grass
  px(0, 0, W, 28, '#0284c7');
  const clx = (tick * 0.12) % (W + 16) - 12;
  px(clx, 7, 10, 3, '#e0f2fe'); px(clx + 2, 5, 6, 2, '#fff');
  px(0, 28, W, 16, '#15803d'); px(0, 28, W, 2, '#22c55e');
  // Running pixel corgi/shiba
  petX += petDir * 0.38;
  if (petX > 46) petDir = -1;
  if (petX < 10) petDir = 1;
  const hop = Math.abs(Math.sin(tick * 0.25)) * 2.2;
  const dx = Math.round(petX), dy = Math.round(25 - hop);
  // Tail wag
  px(dx - petDir * 4, dy + 1 + (tick % 6 < 3 ? -1 : 0), 2, 3, '#f59e0b');
  // Body
  px(dx - 3, dy + 2, 10, 6, '#f59e0b');
  px(dx - 1, dy + 5, 6, 3, '#fef3c7');
  // Legs
  const leg = (Math.floor(tick / 4) % 2) ? 1 : -1;
  px(dx - 2 + leg, dy + 8, 2, 3, '#fef3c7'); px(dx + 4 - leg, dy + 8, 2, 3, '#fef3c7');
  // Head & ears
  const hx = petDir > 0 ? dx + 4 : dx - 6;
  px(hx, dy - 4, 8, 7, '#f59e0b');
  px(hx + 1, dy - 6, 2, 2, '#d97706'); px(hx + 5, dy - 6, 2, 2, '#d97706');
  px(hx + 2, dy - 2, 1, 1, '#09090b'); px(hx + 5, dy - 2, 1, 1, '#09090b');
  px(hx + 3, dy, 2, 1, '#09090b'); px(hx + 3, dy + 1, 2, 1, '#fb7185');
  // Red ball bouncing ahead
  px(petDir > 0 ? dx + 15 : dx - 11, 31 - Math.abs(Math.sin(tick * 0.2)) * 5, 3, 3, '#ef4444');
}

function drawBird() {
  // Sunrise sky + branch + happy singing bird
  px(0, 0, W, 20, '#0ea5e9'); px(0, 20, W, 24, '#38bdf8');
  px(0, 31, W, 3, '#78350f'); px(8, 29, 5, 2, '#16a34a'); px(48, 29, 6, 2, '#22c55e');
  const bx = 28 + Math.round(Math.sin(tick * 0.06) * 4);
  const hop = (tick % 36 < 6) ? -2 : 0;
  const by = 22 + hop;
  // Body & wing flap
  px(bx, by, 9, 7, '#facc15');
  px(bx + 2, by + 2, 5, 4, (tick % 18 < 9) ? '#eab308' : '#fef08a');
  // Crest & beak
  px(bx + 3, by - 3, 2, 3, '#facc15');
  px(bx + 9, by + 2, 3, 2, '#f97316');
  px(bx + 6, by + 1, 1, 1, '#09090b');
  px(bx + 5, by + 3, 2, 2, '#fb7185'); // rosy cheek!
  // Feet
  px(bx + 3, by + 7, 1, 2, '#ea580c'); px(bx + 6, by + 7, 1, 2, '#ea580c');
  // Floating music note
  const ny = 14 - (tick % 26) * 0.35;
  px(bx + 14, ny, 2, 4, '#fff'); px(bx + 16, ny, 3, 1, '#fff'); px(bx + 13, ny + 3, 2, 2, '#fff');
}

function drawOctopus() {
  px(0, 0, W, 22, '#0c4a6e'); px(0, 22, W, 22, '#082f49');
  BUBBLES.forEach(b => {
    b.y -= b.vy; if (b.y < 2) { b.y = 42; b.x = 6 + Math.random() * 52; }
    px(b.x, b.y, 1, 1, 'rgba(186,230,253,0.75)');
  });
  const ox = 25 + Math.round(Math.sin(tick * 0.06) * 6);
  const oy = 16 + Math.round(Math.cos(tick * 0.09) * 3);
  const blink = (tick % 65) > 61;
  // Mantle
  px(ox + 2, oy - 4, 10, 10, '#c084fc'); px(ox, oy - 2, 14, 7, '#a855f7');
  // Eyes
  if (!blink) {
    px(ox + 3, oy, 2, 2, '#fff'); px(ox + 4, oy + 1, 1, 1, '#09090b');
    px(ox + 9, oy, 2, 2, '#fff'); px(ox + 10, oy + 1, 1, 1, '#09090b');
  } else {
    px(ox + 3, oy + 1, 2, 1, '#09090b'); px(ox + 9, oy + 1, 2, 1, '#09090b');
  }
  // Waving pixel tentacles
  for (let t = 0; t < 5; t++) {
    const tx = ox + 1 + t * 3;
    for (let s = 0; s < 6; s++) {
      const wv = Math.round(Math.sin(tick * 0.2 + t * 1.1 + s * 0.6) * 1.4);
      px(tx + wv, oy + 6 + s, 2, 1, s % 2 ? '#a855f7' : '#d8b4fe');
    }
  }
}

function frame() {
  tick++;
  if (scene === 'cat') drawCat();
  else if (scene === 'dog') drawDog();
  else if (scene === 'bird') drawBird();
  else if (scene === 'octopus') drawOctopus();
  else drawAquarium();
}

const LABELS = { aquarium: 'PIXEL AQUARIUM', cat: 'PIXEL KITTY', dog: 'PIXEL PUP', bird: 'PIXEL BIRD', octopus: 'PIXEL OCTOPUS' };
function render(raw) {
  applyTheme(raw);
  const d = raw || {};
  const s = String(d.scene || d.pet || 'aquarium').toLowerCase().trim();
  scene = LABELS[s] ? s : 'aquarium';
}
render(window.HERMES_DATA || {});
window.addEventListener('hermes:data', e => render(e.detail || {}));
frame();
setInterval(frame, 85);
`,
    }),
    tileArtifact({
      slug: 'live-psychedelic-pixel',
      name: 'Live Psychedelic Pixel Art Animation Tile',
      description: 'Hypnotic, silky-smooth retro psychedelic pixel-art shader Live Tile (zero harsh strobing)! Pass `{ mode?: "plasma" | "tunnel" | "kaleidoscope" | "lava", simTitle?: "..." }` — real-time 64x44 pixel-art color plasma, swirling tunnel, kaleidoscope mandala, or liquid lava waves.',
      tags: ['thinking', 'aesthetic', 'psychedelic', 'pixel-art', 'plasma', 'trippy', 'kaleidoscope', 'art', 'animation', 'dynamic'],
      dataKeys: ['mode', 'artTitle'],
      defaultData: {},
      bgDark: '#0b0416',
      bgLight: '#140826',
      extraCss: `.psy-cv{position:absolute;inset:0;width:100%;height:100%;display:block;image-rendering:pixelated}.psy-hud{position:relative;z-index:2;padding:clamp(8px,4.5vmin,18px);height:100%;box-sizing:border-box;display:flex;flex-direction:column;justify-content:space-between;pointer-events:none}`,
      html: `<div class="tile"><canvas class="psy-cv" id="cv"></canvas></div>`,
      js: `
const cv = document.getElementById('cv'), ctx = cv.getContext('2d');
const W = 64, H = 44;
cv.width = W; cv.height = H;
const img = ctx.createImageData(W, H), buf = img.data;
let mode = 'plasma', t = 0;

function hslToRgb(h, s, l) {
  h = ((h % 1) + 1) % 1;
  const q = l < 0.5 ? l * (1 + s) : l + s - l * s, p = 2 * l - q;
  const hue = (k) => {
    k = ((k % 1) + 1) % 1;
    if (k < 1 / 6) return p + (q - p) * 6 * k;
    if (k < 0.5) return q;
    if (k < 2 / 3) return p + (q - p) * (2 / 3 - k) * 6;
    return p;
  };
  return [Math.round(hue(h + 1 / 3) * 255), Math.round(hue(h) * 255), Math.round(hue(h - 1 / 3) * 255)];
}

function draw() {
  t += 0.055*(tune.speed||100)/100;
  let p = 0;
  for (let y = 0; y < H; y++) {
    const ny = (y - H / 2) / (H / 2);
    for (let x = 0; x < W; x++) {
      const nx = (x - W / 2) / (W / 2);
      let v = 0;
      if (mode === 'tunnel') {
        const r = Math.sqrt(nx * nx + ny * ny) + 0.08;
        const a = Math.atan2(ny, nx);
        v = 0.5 + 0.5 * Math.sin(3.2 / r - t * 1.4 + Math.sin(a * 4 + t * 0.7));
      } else if (mode === 'kaleidoscope') {
        const r = Math.sqrt(nx * nx + ny * ny);
        const a = Math.abs(Math.sin(Math.atan2(ny, nx) * 4 + t * 0.35));
        v = 0.5 + 0.5 * Math.sin(r * 7.5 - t + a * 4.5);
      } else if (mode === 'lava') {
        v = 0.5 + 0.25 * Math.sin(nx * 3.1 + Math.cos(ny * 2.6 + t * 0.9)) + 0.25 * Math.cos(ny * 3.8 - t * 0.75 + Math.sin(nx * 2.4 - t * 0.5));
      } else {
        v = 0.5 + 0.25 * Math.sin(nx * 3.4 + t) + 0.25 * Math.sin(ny * 3.2 - t * 0.8 + Math.sin((nx + ny) * 2.4 + t * 0.6));
      }
      // Quantize hue slightly for authentic pixel-art palette bands
      const bands=tune.bands||12;
      const qv = Math.floor(v * bands) / bands;
      if(tones){
        const n=parseInt(tones.ramp[Math.round(127+127*Math.sin(qv*5+t*.25))].slice(1),16);
        buf[p++]=n>>16;buf[p++]=(n>>8)&255;buf[p++]=n&255;buf[p++]=255;continue;
      }
      const hue = (qv * 0.75 + t * 0.04) % 1;
      const lum = mode === 'lava' ? (0.28 + qv * 0.34) : (0.34 + qv * 0.26);
      const [r, g, b] = hslToRgb(hue, 0.88, lum);
      buf[p++] = r; buf[p++] = g; buf[p++] = b; buf[p++] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);
}

const NAMES = { plasma: 'PIXEL PLASMA', tunnel: 'PIXEL TUNNEL', kaleidoscope: 'PIXEL MANDALA', lava: 'LIQUID PIXELS' };
function render(raw) {
  applyTheme(raw);
  const d = raw || {};
  const m = String(tune.mode || d.mode || 'plasma').toLowerCase().trim();
  mode = NAMES[m] ? m : 'plasma';
}
render(window.HERMES_DATA || {});
window.addEventListener('hermes:data', e => render(e.detail || {}));
draw();
startThinkingMotion(()=>setInterval(draw, 75));
`,
    }),
    tileArtifact({
      slug: 'live-holiday-pixel',
      name: 'Live Seasonal & Holiday Pixel Art Tile',
      description: 'Festive animated pixel-art Holiday Live Tile! Automatically detects today\'s holiday/season (New Year\'s Eve/Day, Valentine\'s Day, St. Patrick\'s Day, 4th of July, Halloween, Thanksgiving, Christmas/Winter) OR pass `{ holiday?: "auto"|"new-years"|"valentine"|"st-patricks"|"july4"|"halloween"|"thanksgiving"|"christmas", simTitle?: "..." }`.',
      tags: ['holiday', 'pixel-art', 'new-years', 'halloween', 'christmas', 'seasonal', 'festive', 'animation', 'dynamic'],
      dataKeys: ['holiday', 'holidayTitle'],
      defaultData: {},
      bgDark: '#070a18',
      bgLight: '#0c1328',
      extraCss: `.hol-cv{position:absolute;inset:0;width:100%;height:100%;display:block;image-rendering:pixelated}.hol-hud{position:relative;z-index:2;padding:clamp(8px,4.5vmin,18px);height:100%;box-sizing:border-box;display:flex;flex-direction:column;justify-content:space-between;pointer-events:none}`,
      html: `<div class="tile"><canvas class="hol-cv" id="cv"></canvas><div class="hol-hud"><div class="top"><span class="eyebrow" id="lbl" style="text-shadow:0 2px 6px rgba(0,0,0,.85)">HOLIDAY</span></div><div class="foot"><span id="sub" style="text-shadow:0 2px 6px rgba(0,0,0,.85)"></span></div></div></div>`,
      js: `
const cv = document.getElementById('cv'), ctx = cv.getContext('2d');
const W = 64, H = 44;
cv.width = W; cv.height = H;
let holiday = 'auto', tick = 0;

function detectHoliday() {
  const now = new Date();
  const m = now.getMonth() + 1, d = now.getDate();
  if ((m === 12 && d >= 29) || (m === 1 && d <= 5)) return 'new-years';
  if (m === 2 && d <= 16) return 'valentine';
  if (m === 3 && d >= 10 && d <= 20) return 'st-patricks';
  if (m === 7 && d <= 7) return 'july4';
  if (m === 10) return 'halloween';
  if (m === 11 && d >= 18) return 'thanksgiving';
  if (m === 12) return 'christmas';
  return 'new-years';
}

function px(x, y, w, h, c) { ctx.fillStyle = c; ctx.fillRect(Math.round(x), Math.round(y), Math.round(w), Math.round(h)); }
const SPARKS = Array.from({ length: 24 }, (_, i) => ({ x: (i * 11) % 64, y: (i * 7) % 34, ph: i * 0.7 }));
const FLAKES = Array.from({ length: 22 }, (_, i) => ({ x: (i * 9) % 64, y: (i * 5) % 44, vy: 0.22 + (i % 3) * 0.08 }));

function drawNewYears() {
  px(0, 0, W, H, '#070a1c');
  // City skyline silhouette
  const bldgs = [[0,30,9,14],[9,26,8,18],[17,32,7,12],[24,24,10,20],[34,29,8,15],[42,25,9,19],[51,31,13,13]];
  bldgs.forEach(([x,y,w,h], bi) => {
    px(x, y, w, h, '#111827');
    for (let wy = y + 2; wy < 41; wy += 3) for (let wx = x + 2; wx < x + w - 2; wx += 3) {
      if ((wx + wy + bi) % 3 !== 0) px(wx, wy, 1, 2, '#fde047');
    }
  });
  // 3 staggered pixel fireworks bursts
  const bursts = [
    { cx: 16, cy: 13, c1: '#fde047', c2: '#fb923c', off: 0 },
    { cx: 46, cy: 11, c1: '#38bdf8', c2: '#c084fc', off: 12 },
    { cx: 32, cy: 16, c1: '#f472b6', c2: '#34d399', off: 24 },
  ];
  bursts.forEach(b => {
    const phase = (tick + b.off) % 34;
    if (phase < 24) {
      const r = phase * 0.45;
      for (let a = 0; a < 10; a++) {
        const ang = (a / 10) * Math.PI * 2;
        const sx = b.cx + Math.cos(ang) * r, sy = b.cy + Math.sin(ang) * r + phase * 0.06;
        px(sx, sy, 1, 1, phase < 12 ? b.c1 : b.c2);
        if (phase > 4) px(sx - Math.cos(ang) * 1.5, sy - Math.sin(ang) * 1.5, 1, 1, 'rgba(255,255,255,0.45)');
      }
    }
  });
  // Drifting golden confetti
  FLAKES.slice(0, 14).forEach((f, i) => {
    f.y = (f.y + 0.22) % H;
    px(f.x + Math.sin(tick * 0.1 + i), f.y, 1, 1, i % 2 ? '#fde047' : '#f472b6');
  });
}

function drawHalloween() {
  px(0, 0, W, 32, '#1a0b2e'); px(0, 32, W, 12, '#0f071c');
  // Giant glowing harvest moon
  px(44, 6, 10, 10, '#fef08a'); px(46, 4, 6, 14, '#fef08a'); px(42, 8, 14, 6, '#fef08a');
  // Flying pixel bats
  [0, 1, 2].forEach(i => {
    const bx = ((tick * 0.55 + i * 22) % (W + 10)) - 5;
    const by = 8 + i * 5 + Math.sin(tick * 0.2 + i) * 2;
    const wing = (Math.floor(tick / 4) + i) % 2 ? -1 : 1;
    px(bx, by, 2, 1, '#09090b'); px(bx - 2, by + wing, 2, 1, '#09090b'); px(bx + 2, by + wing, 2, 1, '#09090b');
  });
  // Glowing pixel jack-o'-lantern
  const jx = 24, jy = 24, glow = (Math.floor(tick / 6) % 2) ? '#fef08a' : '#f59e0b';
  px(jx + 6, jy - 3, 2, 3, '#16a34a');
  px(jx, jy, 14, 11, '#ea580c'); px(jx + 2, jy - 1, 10, 13, '#f97316');
  // Eyes & jagged grin
  px(jx + 3, jy + 3, 2, 2, glow); px(jx + 9, jy + 3, 2, 2, glow);
  px(jx + 6, jy + 6, 2, 1, glow);
  px(jx + 3, jy + 8, 8, 2, glow); px(jx + 5, jy + 8, 1, 1, '#ea580c'); px(jx + 8, jy + 9, 1, 1, '#ea580c');
}

function drawChristmas() {
  px(0, 0, W, 35, '#0b1936'); px(0, 35, W, 9, '#e2e8f0'); px(0, 35, W, 2, '#f8fafc');
  // Pixel pine tree
  px(30, 31, 4, 5, '#78350f');
  for (let row = 0; row < 18; row++) {
    const hw = Math.floor(row * 0.65) + 1;
    px(32 - hw, 13 + row, hw * 2, 1, row % 2 ? '#15803d' : '#16a34a');
  }
  // Star topper
  px(31, 10, 2, 3, '#fde047'); px(30, 11, 4, 1, '#fef08a');
  // Twinkling ornaments
  const orns = [[30,18,'#ef4444'],[34,21,'#38bdf8'],[28,25,'#fde047'],[36,27,'#f472b6'],[31,29,'#ef4444']];
  orns.forEach(([ox, oy, c], i) => px(ox, oy, 2, 2, ((Math.floor(tick / 8) + i) % 2) ? c : '#fff'));
  // Gifts
  px(22, 33, 5, 4, '#dc2626'); px(24, 33, 1, 4, '#fde047');
  px(37, 33, 6, 4, '#2563eb'); px(39, 33, 1, 4, '#fff');
  // Gentle snow
  FLAKES.forEach(f => { f.y = (f.y + f.vy) % H; px(f.x + Math.sin(tick * 0.05 + f.y * 0.2), f.y, 1, 1, '#fff'); });
}

function drawValentine() {
  px(0, 0, W, H, '#4c0519');
  FLAKES.slice(0, 12).forEach((f, i) => {
    f.y = (f.y - 0.22 + H) % H;
    const hx = (i * 7 + 4) % 58, hy = f.y;
    const c = i % 2 ? '#fb7185' : '#f472b6';
    px(hx, hy, 2, 2, c); px(hx + 3, hy, 2, 2, c); px(hx, hy + 1, 5, 2, c); px(hx + 1, hy + 3, 3, 1, c); px(hx + 2, hy + 4, 1, 1, c);
  });
}

function drawStPatricks() {
  px(0, 0, W, 32, '#065f46'); px(0, 32, W, 12, '#15803d');
  const cols = ['#ef4444','#f97316','#fde047','#22c55e','#38bdf8','#a855f7'];
  cols.forEach((c, ci) => {
    for (let x = 6; x < 44; x++) {
      const y = 32 - Math.sin(((x - 6) / 38) * Math.PI) * (20 - ci * 2);
      px(x, y, 2, 2, c);
    }
  });
  // Pot of gold
  px(42, 29, 10, 7, '#111827'); px(43, 27, 8, 2, '#facc15');
  if (tick % 10 < 5) px(46, 24, 2, 2, '#fef08a');
}

function drawThanksgiving() {
  px(0, 0, W, 32, '#431407'); px(0, 32, W, 12, '#78350f');
  px(25, 25, 14, 10, '#ea580c'); px(27, 24, 10, 12, '#f97316'); px(31, 21, 2, 3, '#16a34a');
  FLAKES.slice(0, 14).forEach((f, i) => {
    f.y = (f.y + 0.25) % H;
    px((f.x + tick * 0.15) % W, f.y, 2, 1, i % 3 === 0 ? '#f59e0b' : i % 3 === 1 ? '#dc2626' : '#facc15');
  });
}

const META = {
  'new-years':    { lbl: "HAPPY NEW YEAR!", sub: 'Pixel Fireworks & Celebration', fn: drawNewYears },
  halloween:      { lbl: 'HAPPY HALLOWEEN', sub: 'Spooky Pixel Night', fn: drawHalloween },
  christmas:      { lbl: 'WINTER HOLIDAYS', sub: 'Pixel Tree & Snowfall', fn: drawChristmas },
  valentine:      { lbl: "VALENTINE'S DAY", sub: 'Pixel Hearts', fn: drawValentine },
  'st-patricks':  { lbl: "ST. PATRICK'S DAY", sub: 'Rainbow & Pot of Gold', fn: drawStPatricks },
  july4:          { lbl: 'INDEPENDENCE DAY', sub: 'Pixel Fireworks', fn: drawNewYears },
  thanksgiving:   { lbl: 'AUTUMN HARVEST', sub: 'Falling Pixel Leaves', fn: drawThanksgiving },
};

function frame() {
  tick++;
  const active = holiday === 'auto' ? detectHoliday() : (META[holiday] ? holiday : detectHoliday());
  (META[active] || META['new-years']).fn();
}

function render(raw) {
  applyTheme(raw);
  const d = raw || {};
  holiday = String(d.holiday || 'auto').toLowerCase().trim();
  const active = holiday === 'auto' ? detectHoliday() : (META[holiday] ? holiday : detectHoliday());
  const m = META[active] || META['new-years'];
  setText('lbl', d.holidayTitle ? String(d.holidayTitle) : m.lbl);
  setText('sub', m.sub);
}
render(window.HERMES_DATA || {});
window.addEventListener('hermes:data', e => render(e.detail || {}));
frame();
setInterval(frame, 85);
`,
    }),
    tileArtifact({
      slug: 'live-pixel-canvas',
      name: 'Live Custom Pixel Art Canvas Tile',
      description: 'Reusable pixel-art drawing & animation Live Tile! Hermes can draw ANY custom pixel sprite or multi-frame pixel animation on the fly by passing `{ pixels: ["..RR..", ".RRRR.", ...], palette?: { R: "#ef4444", ".": "transparent" }, bg?: "#0b1020", artTitle?: "" }` or `{ frames: [grid1, grid2], fps?: 4, palette?, bg?, padding?: 1, artTitle? }`. Built-in standard letter palette (R/r red, O/o orange, Y/y yellow, G/g green, L lime, T/t teal, C/c cyan, B/b blue, I indigo, P/p purple, M/m pink, W/w white/light, S/s gray, K/k black, N/n brown/tan, D peach, . transparent) works automatically even without a custom palette!',
      tags: ['pixel', 'pixel-art', 'draw', 'art', 'sprite', 'animation', 'custom', 'canvas'],
      dataKeys: ['pixels', 'frames', 'palette', 'fps', 'bg', 'padding', 'artTitle'],
      defaultData: {},
      bgDark: '#0b1020',
      bgLight: '#0f172a',
      extraCss: `.px-wrap{position:absolute;inset:0;display:flex;align-items:center;justify-content:center;overflow:hidden}.px-cv{display:block;image-rendering:pixelated;image-rendering:crisp-edges}.px-cap{position:absolute;left:clamp(8px,4vmin,18px);bottom:clamp(6px,3.5vmin,14px);z-index:2;font-size:clamp(10px,4.2vmin,16px);font-weight:800;letter-spacing:.08em;text-transform:uppercase;color:#fff;text-shadow:0 2px 6px rgba(0,0,0,.85);pointer-events:none}`,
      html: `<div class="tile" id="root"><div class="px-wrap"><canvas class="px-cv" id="cv"></canvas></div><div class="px-cap" id="cap" style="display:none"></div></div>`,
      js: `
const DEFAULT_PAL = {
  '.': null, ' ': null, '_': null,
  R: '#ef4444', r: '#991b1b',
  O: '#f97316', o: '#c2410c',
  Y: '#facc15', y: '#ca8a04',
  G: '#22c55e', g: '#15803d',
  L: '#a3e635', l: '#4d7c0f',
  T: '#14b8a6', t: '#0f766e',
  C: '#38bdf8', c: '#0284c7',
  B: '#3b82f6', b: '#1d4ed8',
  I: '#6366f1', i: '#3730a3',
  P: '#a855f7', p: '#6b21a8',
  M: '#ec4899', m: '#be185d',
  W: '#f8fafc', w: '#cbd5e1',
  S: '#64748b', s: '#334155',
  K: '#09090b', k: '#18181b',
  N: '#92400e', n: '#d97706',
  D: '#fdba74', d: '#ea580c',
  '0': null, '1': '#1d2b53', '2': '#7e2553', '3': '#008751',
  '4': '#ab5236', '5': '#5f574f', '6': '#c2c3c7', '7': '#fff1e8',
  '8': '#ff004d', '9': '#ffa300',
};
const FALLBACK_FRAMES = [
  [
    '....PPPP....',
    '..PPPPPPPP..',
    '.PPPPPPPPPP.',
    '.PPWPPPWPPP.',
    '.PPKPPPKPPP.',
    '.PPPPPPPPPP.',
    '..PP.PP.PP..',
    '.PP..PP..PP.',
    'PP..PP.PP..P',
  ],
  [
    '....PPPP....',
    '..PPPPPPPP..',
    '.PPPPPPPPPP.',
    '.PPWPPPWPPP.',
    '.PPKPPPKPPP.',
    '.PPPPPPPPPP.',
    '..PP.PP.PP..',
    '..PP.PP.PP..',
    '.PP.PP..PP..',
  ],
];
const cv = document.getElementById('cv'), ctx = cv.getContext('2d');
const root = document.getElementById('root'), cap = document.getElementById('cap');
let frames = FALLBACK_FRAMES, pal = DEFAULT_PAL, pad = 1, fps = 3, frameIdx = 0, timer = null;

function safeColor(v) {
  if (!v || v === 'transparent' || v === 'none') return null;
  if (typeof v !== 'string') return null;
  const s = v.trim();
  return /^(#[0-9a-fA-F]{3,8}|rgba?\\([0-9.,\\s%]+\\)|hsla?\\([0-9.,\\s%deg]+\\))$/.test(s) ? s : null;
}
function safeBg(v) {
  if (typeof v !== 'string') return '';
  const s = v.trim();
  return /^(#[0-9a-fA-F]{3,8}|rgba?\\([^;{}]+\\)|linear-gradient\\([^;{}]+\\)|radial-gradient\\([^;{}]+\\))$/.test(s) ? s : '';
}
function normalizeGrid(g) {
  if (typeof g === 'string') {
    const lines = g.replace(/\\r/g, '').split('\\n').filter(l => l.length > 0);
    return lines.length ? lines.map(l => Array.from(l)) : null;
  }
  if (!Array.isArray(g) || !g.length) return null;
  return g.map(row => Array.isArray(row) ? row : Array.from(String(row || '')));
}
function drawCurrent() {
  if (!frames.length) return;
  const grid = frames[frameIdx % frames.length];
  const gh = grid.length;
  const gw = Math.max(1, ...grid.map(r => r.length));
  const w = gw + pad * 2, h = gh + pad * 2;
  if (cv.width !== w || cv.height !== h) { cv.width = w; cv.height = h; }
  ctx.clearRect(0, 0, w, h);
  for (let y = 0; y < gh; y++) {
    const row = grid[y];
    for (let x = 0; x < row.length; x++) {
      const cell = row[x];
      if (cell === null || cell === undefined) continue;
      let col = null;
      if (typeof cell === 'string' && cell.length > 1 && cell[0] === '#') {
        col = safeColor(cell);
      } else {
        const key = String(cell);
        col = Object.prototype.hasOwnProperty.call(pal, key) ? pal[key] : (DEFAULT_PAL[key] || null);
      }
      if (col) {
        ctx.fillStyle = col;
        ctx.fillRect(x + pad, y + pad, 1, 1);
      }
    }
  }
  fitCanvas();
}
function fitCanvas() {
  const cw = cv.width || 1, ch = cv.height || 1;
  const rw = root.clientWidth || window.innerWidth || 320;
  const rh = root.clientHeight || window.innerHeight || 240;
  const scale = Math.min(rw / cw, rh / ch);
  const drawW = Math.max(1, Math.floor(cw * scale));
  const drawH = Math.max(1, Math.floor(ch * scale));
  cv.style.width = drawW + 'px';
  cv.style.height = drawH + 'px';
}
function restartTimer() {
  if (timer) { clearInterval(timer); timer = null; }
  if (frames.length > 1) {
    const ms = Math.max(66, Math.min(2000, Math.round(1000 / Math.max(0.5, Math.min(15, fps)))));
    timer = setInterval(() => { frameIdx = (frameIdx + 1) % frames.length; drawCurrent(); }, ms);
  }
}
function render(raw) {
  applyTheme(raw);
  const d = (raw && raw.pixelCanvas) || raw || {};
  const customPal = d.palette && typeof d.palette === 'object' ? d.palette : {};
  pal = { ...DEFAULT_PAL };
  for (const [k, v] of Object.entries(customPal)) {
    pal[k] = safeColor(v);
  }
  let parsed = [];
  if (Array.isArray(d.frames) && d.frames.length) {
    parsed = d.frames.map(normalizeGrid).filter(Boolean);
  } else if (d.pixels) {
    const one = normalizeGrid(d.pixels);
    if (one) parsed = [one];
  }
  frames = parsed.length ? parsed : FALLBACK_FRAMES.map(normalizeGrid);
  pad = Number.isFinite(Number(d.padding)) ? Math.max(0, Math.min(6, Math.round(Number(d.padding)))) : 1;
  fps = Number.isFinite(Number(d.fps)) ? Number(d.fps) : 3;
  const bg = safeBg(d.bg || d.background || '');
  root.style.background = bg || '#0b1020';
  const title = typeof d.artTitle === 'string' ? d.artTitle.trim() : '';
  cap.textContent = title;
  cap.style.display = title ? 'block' : 'none';
  frameIdx = 0;
  drawCurrent();
  restartTimer();
}
render(window.HERMES_DATA || {});
window.addEventListener('hermes:data', e => render(e.detail || {}));
window.addEventListener('resize', fitCanvas);
`,
    }),
    tileArtifact({
      slug: 'auto-ascii-photo-tile',
      name: 'Auto ASCII Art Photo Live Tile',
      description: 'Zero-effort Photo-to-ASCII Live Tile powered by your photo API key (Pixabay / Unsplash / Pexels)! Pass `{ query: "golden gate bridge", style?: "color"|"phosphor"|"amber"|"mono", charset?: "dense"|"classic"|"blocks", provider?: "pixabay"|"unsplash"|"pexels" }` — fetches real photos via your API key, caches them locally, and programmatically converts every pixel into crisp auto-contrasted HiDPI ASCII art that scales cleanly to any tile size!',
      tags: ['auto', 'ascii', 'photo', 'art', 'retro', 'terminal', 'pixabay', 'unsplash', 'pexels', 'dynamic'],
      dataKeys: ['query', 'style', 'charset', 'provider', 'photos', 'imageUrl', 'caption', 'source', 'hideCaption'],
      defaultData: { query: '', style: 'color', charset: 'dense' },
      bgDark: '#06090f',
      extraCss: `
.asc-wrap{position:absolute;inset:0;background:#06090f;overflow:hidden}
.asc-cv{position:absolute;inset:0;width:100%;height:100%;display:block}
.asc-hud{position:absolute;left:clamp(6px,2.5vmin,14px);right:clamp(6px,2.5vmin,14px);bottom:clamp(6px,2.5vmin,12px);display:flex;justify-content:space-between;align-items:center;gap:8px;pointer-events:none;z-index:2}
.asc-pill{background:rgba(6,9,15,.82);border:1px solid rgba(255,255,255,.14);border-radius:6px;padding:3px 8px;font-family:ui-monospace,SFMono-Regular,Menlo,Consolas,monospace;font-size:clamp(9px,3.2vmin,13px);font-weight:700;letter-spacing:.04em;color:#e2e8f0;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;max-width:72%}
.asc-tag{background:rgba(6,9,15,.82);border:1px solid rgba(56,189,248,.32);border-radius:6px;padding:3px 7px;font-family:ui-monospace,SFMono-Regular,Menlo,Consolas,monospace;font-size:clamp(8px,2.8vmin,11px);font-weight:800;letter-spacing:.08em;text-transform:uppercase;color:#38bdf8;white-space:nowrap}
@media (max-width:250px),(max-height:190px){.asc-hud{display:none}}
`,
      html: `<div class="tile asc-wrap"><canvas class="asc-cv" id="cv"></canvas><div class="asc-hud" id="hud"><span class="asc-pill" id="cap"></span><span class="asc-tag" id="src">ASCII</span></div></div>`,
      js: `
const RAMPS = {
  dense: " .'\`^,:;Il!i><~+_-?][}{1)(|/tfjrxnuvczXYUJCLQ0OZmwqpdbkhao*#MW&8%B@$",
  classic: " .:-=+*#%@",
  blocks: " \u2591\u2592\u2593\u2588",
};
const cv = document.getElementById('cv');
const ctx = cv.getContext('2d');
const sampleCv = document.createElement('canvas');
const sctx = sampleCv.getContext('2d', { willReadFrequently: true });
const hud = document.getElementById('hud');

let photos = [];
let idx = 0;
let curImg = null;
let curStyle = 'color';
let curCharset = 'dense';
let curCaption = '';
let curSource = '';
let hideCap = false;
let cycleTimer = null;

function renderAscii() {
  if (!curImg || !curImg.naturalWidth || !curImg.naturalHeight) return;
  const rect = cv.parentElement.getBoundingClientRect();
  const W = Math.max(80, Math.round(rect.width || window.innerWidth || 320));
  const H = Math.max(60, Math.round(rect.height || window.innerHeight || 240));
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  cv.width = Math.round(W * dpr);
  cv.height = Math.round(H * dpr);
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

  // Calibrated monospace cell sizing (scales crisply from 1x1 to full-screen 1080p)
  const fontSize = Math.max(6, Math.min(12, Math.round(Math.min(W, H) / 28)));
  const charW = fontSize * 0.6;
  const charH = fontSize * 0.96;
  const cols = Math.max(20, Math.min(168, Math.floor(W / charW)));
  const rows = Math.max(12, Math.min(96, Math.floor(H / charH)));

  sampleCv.width = cols;
  sampleCv.height = rows;

  // Aspect-correct object-fit: cover crop into (cols, rows)
  const iw = curImg.naturalWidth, ih = curImg.naturalHeight;
  const imgAspect = iw / ih;
  const targetAspect = (cols * charW) / (rows * charH);
  let sx = 0, sy = 0, sw = iw, sh = ih;
  if (imgAspect > targetAspect) {
    sw = ih * targetAspect;
    sx = (iw - sw) / 2;
  } else {
    sh = iw / targetAspect;
    sy = (ih - sh) / 2;
  }
  sctx.clearRect(0, 0, cols, rows);
  sctx.drawImage(curImg, sx, sy, sw, sh, 0, 0, cols, rows);

  let data;
  try {
    data = sctx.getImageData(0, 0, cols, rows).data;
  } catch {
    return;
  }

  // Compute perceptual luminance + 4th..96th percentile auto-contrast stretch
  const total = cols * rows;
  const lums = new Float32Array(total);
  const hist = new Uint32Array(256);
  for (let i = 0; i < total; i++) {
    const o = i * 4;
    const y = 0.299 * data[o] + 0.587 * data[o + 1] + 0.114 * data[o + 2];
    lums[i] = y;
    hist[Math.max(0, Math.min(255, y | 0))]++;
  }
  let acc = 0, lo = 0, hi = 255;
  const loCut = total * 0.04, hiCut = total * 0.96;
  for (let b = 0; b < 256; b++) {
    acc += hist[b];
    if (acc >= loCut) { lo = b; break; }
  }
  acc = 0;
  for (let b = 0; b < 256; b++) {
    acc += hist[b];
    if (acc >= hiCut) { hi = b; break; }
  }
  const span = Math.max(36, hi - lo);

  const ramp = RAMPS[curCharset] || RAMPS.dense;
  const rMax = ramp.length - 1;

  ctx.fillStyle = '#06090f';
  ctx.fillRect(0, 0, W, H);
  ctx.font = '700 ' + fontSize + 'px ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace';
  ctx.textBaseline = 'top';
  ctx.textAlign = 'left';

  const padX = Math.floor((W - cols * charW) / 2);
  const padY = Math.floor((H - rows * charH) / 2);

  for (let y = 0; y < rows; y++) {
    const py = padY + y * charH;
    for (let x = 0; x < cols; x++) {
      const idxCell = y * cols + x;
      const norm = Math.max(0, Math.min(1, (lums[idxCell] - lo) / span));
      const ch = ramp[Math.round(norm * rMax)];
      if (ch === ' ') continue;

      const o = idxCell * 4;
      if (curStyle === 'phosphor') {
        const g = Math.round(70 + norm * 185);
        const rb = Math.round(16 + norm * 70);
        ctx.fillStyle = 'rgb(' + rb + ',' + g + ',' + Math.round(rb * 1.1) + ')';
      } else if (curStyle === 'amber') {
        const r = Math.round(95 + norm * 160);
        const g = Math.round(52 + norm * 145);
        const b = Math.round(8 + norm * 32);
        ctx.fillStyle = 'rgb(' + r + ',' + g + ',' + b + ')';
      } else if (curStyle === 'mono') {
        const v = Math.round(55 + norm * 200);
        ctx.fillStyle = 'rgb(' + v + ',' + v + ',' + v + ')';
      } else {
        // True-color RGB with gentle vibrance & brightness floor for crisp TV contrast
        let r = data[o], g = data[o + 1], b = data[o + 2];
        const avg = (r + g + b) / 3;
        r = Math.min(255, Math.max(28, Math.round(avg + (r - avg) * 1.32 + norm * 26)));
        g = Math.min(255, Math.max(28, Math.round(avg + (g - avg) * 1.32 + norm * 26)));
        b = Math.min(255, Math.max(28, Math.round(avg + (b - avg) * 1.32 + norm * 26)));
        ctx.fillStyle = 'rgb(' + r + ',' + g + ',' + b + ')';
      }
      ctx.fillText(ch, padX + x * charW, py);
    }
  }
}

function loadIndex(i) {
  if (!photos.length) return;
  const item = photos[i % photos.length];
  const url = safeUrl(typeof item === 'string' ? item : (item?.url || item?.imageUrl || ''));
  if (!url) return;
  const img = new Image();
  img.crossOrigin = 'anonymous';
  img.onload = () => {
    curImg = img;
    renderAscii();
  };
  img.onerror = () => {
    if (photos.length > 1) {
      idx = (idx + 1) % photos.length;
    }
  };
  img.src = url;
}

function render(raw) {
  applyTheme(raw);
  const d = raw || {};
  curStyle = String(d.style || 'color').toLowerCase();
  curCharset = String(d.charset || 'dense').toLowerCase();
  hideCap = Boolean(d.hideCaption);
  curCaption = String(d.caption || d.title || d.query || '').trim();
  curSource = String(d.source || (Array.isArray(d.photos) && d.photos[0]?.source) || '').trim();

  const rawList = Array.isArray(d.photos) && d.photos.length
    ? d.photos
    : (d.imageUrl ? [{ url: d.imageUrl, source: curSource }] : []);
  photos = rawList.filter(p => safeUrl(typeof p === 'string' ? p : (p?.url || p?.imageUrl || '')));

  if (hud) {
    hud.style.display = hideCap || !curCaption ? 'none' : 'flex';
    setText('cap', curCaption);
    setText('src', curSource ? ('ASCII · ' + curSource.toUpperCase()) : 'ASCII');
  }

  clearInterval(cycleTimer);
  idx = 0;
  if (photos.length) {
    loadIndex(0);
    if (photos.length > 1) {
      cycleTimer = setInterval(() => {
        idx = (idx + 1) % photos.length;
        loadIndex(idx);
      }, 12000);
    }
  }
}

render(window.HERMES_DATA || {});
window.addEventListener('hermes:data', e => render(e.detail || {}));
if (typeof ResizeObserver === 'function') {
  new ResizeObserver(() => renderAscii()).observe(cv.parentElement);
} else {
  window.addEventListener('resize', renderAscii);
}
`,
    }),
  ];
}
