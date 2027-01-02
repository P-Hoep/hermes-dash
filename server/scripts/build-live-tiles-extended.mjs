// Extended Library Live Tiles (13 tiles -> 16-extended-library.json):
// Structured Decision/Visual: comparison-versus-tile, timeline-milestones-tile,
//   checklist-itinerary-tile, pros-cons-matrix-tile, ascii-table-tile
// Zero-Key Auto Data: auto-joke-tile, auto-aqi-pollen-tile, auto-flight-radar-tile,
//   auto-art-museum-tile, auto-hackernews-tile, auto-country-tile, auto-github-repo-tile
// Terminal Ambient: live-ascii-clock-tile

export function buildExtendedLibraryTiles(tileArtifact) {
  // The shared tile scroller measures each list independently. Keep the headers fixed.
  const columnScrollCss = `
    .scroll-body { flex:1; min-height:0; overflow-y:auto; overflow-x:hidden; overflow-wrap:anywhere; scrollbar-width:none }
    .scroll-body::-webkit-scrollbar { display:none }
    .pc-col,.vs-col { min-width:0; min-height:0 }
    .pc-h,.vs-hdr { flex:none }
  `;
  return [
    // 1) comparison-versus-tile
    tileArtifact({
      slug: 'comparison-versus-tile',
      name: 'Side-by-Side Comparison (A vs B) Live Tile',
      description: 'Clean two-column side-by-side comparison card for comparing two movies, products, tools, cities, or options! Pass `{ title?, left: { name, badge?, points: [...] }, right: { name, badge?, points: [...] }, rows?: [{ label, left, right }], verdict? }`.',
      tags: ['comparison', 'versus', 'vs', 'specs', 'decision', 'structured'],
      dataKeys: ['title', 'left', 'right', 'rows', 'verdict'],
      defaultData: {
        title: 'ARRIVAL vs DUNE',
        left: { name: 'Arrival (2016)', badge: '★ 7.9', points: ['Intimate sci-fi', 'Linguistics focus', '116 min runtime'] },
        right: { name: 'Dune: Part Two', badge: '★ 8.5', points: ['Epic desert scale', 'IMAX spectacle', '166 min runtime'] },
        verdict: 'Arrival for cerebral mystery · Dune for grand spectacle',
      },
      bgDark: 'linear-gradient(135deg, #1e3a8a, #0f172a)',
      bgLight: 'linear-gradient(135deg, #2563eb, #1e40af)',
      extraCss: `${columnScrollCss}.vs-grid{display:grid;grid-template-columns:1fr 1fr;gap:clamp(6px,2.5vmin,14px);flex:1;min-height:0}.vs-col{background:var(--chip);border-radius:4px;padding:clamp(6px,2.8vmin,14px);display:flex;flex-direction:column;gap:clamp(4px,1.6vmin,8px);min-width:0;overflow:hidden}.vs-hdr{display:flex;flex-wrap:wrap;justify-content:space-between;align-items:baseline;gap:2px 6px;border-bottom:1px solid rgba(255,255,255,.18);padding-bottom:4px}.vs-name{font-weight:800;font-size:clamp(11px,5.2vmin,19px);line-height:1.15;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;max-width:100%}.vs-badge{font-size:clamp(9px,3.6vmin,12px);font-weight:700;opacity:.82;letter-spacing:.05em;flex-shrink:0}.vs-pt{font-size:clamp(10px,5.0vmin,16px);line-height:1.25;opacity:.92}.vs-row{display:grid;grid-template-columns:1fr auto 1fr;gap:8px;align-items:center;padding:clamp(4px,2vmin,10px) clamp(6px,2.8vmin,12px);background:var(--chip);border-radius:4px;font-size:clamp(10px,5.4vmin,18px);font-weight:600}.vs-row .lbl{font-size:.82em;opacity:.72;text-transform:uppercase;letter-spacing:.06em;text-align:center}.vs-row .r{text-align:right}`,
      html: `<div class="tile"><div class="flip" id="flip">
        <div class="face">
          <div class="top"><span class="eyebrow" id="ttl">COMPARISON</span><span class="pill">VS</span></div>
          <div class="mid" id="frontMid">
            <div class="vs-grid">
              <div class="vs-col"><div class="vs-hdr"><span class="vs-name" id="ln"></span><span class="vs-badge" id="lb"></span></div><div class="scroll-body" id="lp"></div></div>
              <div class="vs-col"><div class="vs-hdr"><span class="vs-name" id="rn"></span><span class="vs-badge" id="rb"></span></div><div class="scroll-body" id="rp"></div></div>
            </div>
          </div>
          <div class="foot"><span id="vd"></span><span id="ft"></span></div>
        </div>
        <div class="face back">
          <div class="top"><span class="eyebrow" id="ttl2">BREAKDOWN</span><span class="pill">SPECS</span></div>
          <div class="mid"><div class="rows" id="vrows"></div></div>
          <div class="foot"><span id="vd2"></span></div>
        </div>
      </div></div>`,
      js: `
let hasBack = false;
function str(v){ return v === null || v === undefined ? '' : String(v).trim(); }
function render(raw) {
  applyTheme(raw);
  const d = raw || {};
  const left = d.left || d.a || d.optionA || {};
  const right = d.right || d.b || d.optionB || {};
  const ln = str(left.name || left.title || d.leftName || 'Option A');
  const rn = str(right.name || right.title || d.rightName || 'Option B');
  setText('ttl', str(d.title || (ln + ' vs ' + rn)));
  setText('ttl2', str(d.title || 'HEAD TO HEAD'));
  setText('ln', ln); setText('lb', str(left.badge || left.score || ''));
  setText('rn', rn); setText('rb', str(right.badge || right.score || ''));
  const fillCol = (id, pts) => {
    const el = document.getElementById(id); el.innerHTML = '';
    (Array.isArray(pts) ? pts : []).slice(0, 5).forEach(p => {
      const div = document.createElement('div'); div.className = 'vs-pt';
      div.textContent = '• ' + (typeof p === 'object' ? (p.label ? p.label + ': ' + p.value : str(p.text || p.value)) : str(p));
      el.appendChild(div);
    });
  };
  const rows = Array.isArray(d.rows || d.specs || d.metrics) ? (d.rows || d.specs || d.metrics) : [];
  fillCol('lp', Array.isArray(left.points || left.pros) ? (left.points || left.pros) : rows.map(r => (r.label ? r.label + ': ' : '') + str(r.left ?? r.a)));
  fillCol('rp', Array.isArray(right.points || right.pros) ? (right.points || right.pros) : rows.map(r => (r.label ? r.label + ': ' : '') + str(r.right ?? r.b)));
  const vr = document.getElementById('vrows'); vr.innerHTML = '';
  rows.slice(0, 6).forEach(r => {
    const row = document.createElement('div'); row.className = 'vs-row';
    const l = document.createElement('span'); l.textContent = str(r.left ?? r.a);
    const m = document.createElement('span'); m.className = 'lbl'; m.textContent = str(r.label || r.metric || '—');
    const rg = document.createElement('span'); rg.className = 'r'; rg.textContent = str(r.right ?? r.b);
    row.append(l, m, rg); vr.appendChild(row);
  });
  hasBack = rows.length > 0;
  setText('vd', str(d.verdict || d.summary || ''));
  setText('vd2', str(d.verdict || d.summary || ''));
  setText('ft', hasBack ? 'SPECS ↻' : '');
}
render(window.HERMES_DATA || {});
window.addEventListener('hermes:data', e => render(e.detail || {}));
// Allow a full scroll cycle on long lists, including the pauses at each end.
let flipTimer;
function scheduleFlip() {
  clearTimeout(flipTimer);
  const flip = document.getElementById('flip');
  if (!hasBack) { flip.classList.remove('flipped'); return; }
  const face = flip.querySelector(flip.classList.contains('flipped') ? '.back' : '.face:not(.back)');
  const overflow = Math.max(0, ...Array.from(face.querySelectorAll('.scroll-body,.mid'), el => el.scrollHeight - el.clientHeight));
  flipTimer = setTimeout(() => {
    flip.classList.toggle('flipped');
    scheduleFlip();
  }, Math.max(8000, 3000 + 2 * overflow * 45 / 1.1));
}
window.addEventListener('resize', scheduleFlip);
window.addEventListener('hermes:data', scheduleFlip);
scheduleFlip();
`,
    }),

    // 2) timeline-milestones-tile
    tileArtifact({
      slug: 'timeline-milestones-tile',
      name: 'Chronological Timeline & Milestones Live Tile',
      description: 'Vertical chronological timeline for historical events, filmographies, project roadmaps, or biographies! Pass `{ title?, subtitle?, events: [{ date|year, title|label, detail? }, ...] }`.',
      tags: ['timeline', 'history', 'roadmap', 'milestones', 'chronology', 'structured'],
      dataKeys: ['title', 'subtitle', 'events', 'milestones'],
      defaultData: {
        title: 'SPACEFLIGHT TIMELINE',
        events: [
          { year: '1957', title: 'Sputnik 1', detail: 'First artificial satellite orbits Earth' },
          { year: '1969', title: 'Apollo 11', detail: 'First crewed Moon landing' },
          { year: '1998', title: 'ISS Assembly', detail: 'Permanent human orbital outpost' },
          { year: '2021', title: 'JWST Launch', detail: 'Deep-space infrared observatory' },
        ],
      },
      bgDark: 'linear-gradient(135deg, #312e81, #1e1b4b)',
      bgLight: 'linear-gradient(135deg, #4338ca, #312e81)',
      extraCss: `.tl-list{display:flex;flex-direction:column;gap:clamp(6px,2.2vmin,12px);border-left:2px solid rgba(255,255,255,.32);padding-left:clamp(10px,3.2vmin,18px);margin-left:4px}.tl-item{position:relative;display:flex;flex-direction:column;gap:2px;padding:clamp(4px,1.8vmin,9px) clamp(8px,2.8vmin,14px);background:var(--chip);border-radius:4px}.tl-item::before{content:"";position:absolute;left:calc(-1 * clamp(10px,3.2vmin,18px) - 5px);top:50%;transform:translateY(-50%);width:8px;height:8px;background:var(--accent,#38bdf8);border-radius:50%}.tl-top{display:flex;align-items:baseline;gap:8px;min-width:0}.tl-yr{font-weight:800;font-size:clamp(10px,5.4vmin,17px);color:var(--accent,#38bdf8);flex-shrink:0;font-variant-numeric:tabular-nums}.tl-ttl{font-weight:700;font-size:clamp(11px,6vmin,20px);overflow:hidden;text-overflow:ellipsis;white-space:nowrap}.tl-det{font-size:clamp(9px,4.8vmin,15px);opacity:.82;line-height:1.25}`,
      html: `<div class="tile"><div class="face">
        <div class="top"><span class="eyebrow" id="ttl">TIMELINE</span><span class="pill" id="cnt"></span></div>
        <div class="mid"><div class="tl-list" id="list"></div></div>
        <div class="foot"><span id="sub"></span><span id="span"></span></div>
      </div></div>`,
      js: `
function render(raw) {
  applyTheme(raw);
  const d = raw || {};
  const evs = Array.isArray(d.events || d.milestones || d.items) ? (d.events || d.milestones || d.items) : [];
  setText('ttl', d.title || 'TIMELINE');
  setText('cnt', evs.length ? evs.length + ' EVENTS' : '');
  setText('sub', d.subtitle || '');
  const list = document.getElementById('list'); list.innerHTML = '';
  evs.slice(0, 8).forEach(ev => {
    const o = typeof ev === 'object' && ev ? ev : { title: String(ev) };
    const div = document.createElement('div'); div.className = 'tl-item';
    const top = document.createElement('div'); top.className = 'tl-top';
    const yr = document.createElement('span'); yr.className = 'tl-yr'; yr.textContent = String(o.year ?? o.date ?? o.time ?? o.step ?? '');
    const tt = document.createElement('span'); tt.className = 'tl-ttl'; tt.textContent = String(o.title || o.label || o.event || o.name || '');
    if (yr.textContent) top.appendChild(yr);
    top.appendChild(tt);
    div.appendChild(top);
    if (o.detail || o.description || o.note) {
      const det = document.createElement('div'); det.className = 'tl-det';
      det.textContent = String(o.detail || o.description || o.note);
      div.appendChild(det);
    }
    list.appendChild(div);
  });
  if (evs.length >= 2) {
    const first = String(evs[0]?.year ?? evs[0]?.date ?? '');
    const last = String(evs[evs.length - 1]?.year ?? evs[evs.length - 1]?.date ?? '');
    setText('span', first && last ? first + ' → ' + last : '');
  } else {
    setText('span', '');
  }
}
render(window.HERMES_DATA || {});
window.addEventListener('hermes:data', e => render(e.detail || {}));
`,
    }),

    // 3) checklist-itinerary-tile
    tileArtifact({
      slug: 'checklist-itinerary-tile',
      name: 'Checklist & Travel Itinerary Live Tile',
      description: 'Structured day-by-day travel itinerary, packing checklist, or step-by-step schedule! Pass `{ title?, subtitle?, items: [{ time|day?, label|text, done?, note? }, ...] }`.',
      tags: ['checklist', 'itinerary', 'travel', 'schedule', 'plan', 'todo', 'structured'],
      dataKeys: ['title', 'subtitle', 'items', 'steps', 'days'],
      defaultData: {
        title: 'TOKYO DAY 1',
        subtitle: 'Shibuya & Meiji Shrine',
        items: [
          { time: '09:00', label: 'Meiji Jingu Shrine walk', done: true },
          { time: '11:30', label: 'Harajuku & Omotesando coffee', done: true },
          { time: '14:00', label: 'Shibuya Crossing & Sky deck', done: false },
          { time: '19:00', label: 'Omoide Yokocho yakitori', done: false },
        ],
      },
      bgDark: 'linear-gradient(135deg, #0f766e, #134e4a)',
      bgLight: 'linear-gradient(135deg, #0d9488, #0f766e)',
      extraCss: `.ck-row{display:flex;align-items:center;gap:clamp(6px,2.2vmin,12px);padding:clamp(5px,2.2vmin,11px) clamp(8px,3vmin,14px);background:var(--chip);border-radius:4px;font-size:clamp(10px,5.8vmin,19px);font-weight:600;min-width:0}.ck-box{font-weight:800;flex-shrink:0;color:var(--accent,#6ee7b7)}.ck-time{font-size:.82em;font-weight:800;opacity:.85;flex-shrink:0;font-variant-numeric:tabular-nums}.ck-lbl{flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}.ck-row.is-done .ck-lbl{opacity:.62;text-decoration:line-through}`,
      html: `<div class="tile"><div class="face">
        <div class="top"><span class="eyebrow" id="ttl">ITINERARY</span><span class="pill" id="prog"></span></div>
        <div class="mid"><div class="rows" id="list"></div></div>
        <div class="foot"><span id="sub"></span><span id="cnt"></span></div>
      </div></div>`,
      js: `
function render(raw) {
  applyTheme(raw);
  const d = raw || {};
  const src = Array.isArray(d.items || d.steps || d.days || d.checklist) ? (d.items || d.steps || d.days || d.checklist) : [];
  setText('ttl', d.title || 'CHECKLIST');
  setText('sub', d.subtitle || '');
  const list = document.getElementById('list'); list.innerHTML = '';
  let doneCount = 0;
  src.slice(0, 8).forEach((it, idx) => {
    const o = typeof it === 'object' && it ? it : { label: String(it) };
    const done = Boolean(o.done || o.checked || o.completed);
    if (done) doneCount++;
    const row = document.createElement('div'); row.className = 'ck-row' + (done ? ' is-done' : '');
    const box = document.createElement('span'); box.className = 'ck-box'; box.textContent = done ? '[✓]' : '[ ]';
    row.appendChild(box);
    const tm = String(o.time || o.day || o.slot || '').trim();
    if (tm) {
      const t = document.createElement('span'); t.className = 'ck-time'; t.textContent = tm;
      row.appendChild(t);
    }
    const lbl = document.createElement('span'); lbl.className = 'ck-lbl';
    lbl.textContent = String(o.label || o.text || o.title || o.activity || ('Step ' + (idx + 1)));
    row.appendChild(lbl);
    list.appendChild(row);
  });
  setText('prog', src.length ? doneCount + '/' + src.length : '');
  setText('cnt', src.length + ' ITEMS');
}
render(window.HERMES_DATA || {});
window.addEventListener('hermes:data', e => render(e.detail || {}));
`,
    }),

    // 4) pros-cons-matrix-tile
    tileArtifact({
      slug: 'pros-cons-matrix-tile',
      name: 'Pros & Cons Decision Matrix Live Tile',
      description: 'Split Pros vs Cons decision card with bottom verdict for buying, travel, or trade-off questions! Pass `{ title?, pros: [...], cons: [...], verdict? }`.',
      tags: ['pros', 'cons', 'decision', 'tradeoffs', 'review', 'buying', 'structured'],
      dataKeys: ['title', 'pros', 'cons', 'verdict'],
      defaultData: {
        title: 'OLED TV UPGRADE',
        pros: ['Infinite black contrast', 'Instant pixel response', 'Wide viewing angles'],
        cons: ['Higher purchase price', 'Lower peak HDR in bright rooms'],
        verdict: 'Best pick for dark living rooms & movies',
      },
      bgDark: 'linear-gradient(135deg, #111827, #0f172a)',
      bgLight: 'linear-gradient(135deg, #1e293b, #0f172a)',
      extraCss: `${columnScrollCss}.pc-grid{display:grid;grid-template-columns:1fr 1fr;gap:clamp(6px,2.5vmin,14px);flex:1;min-height:0}.pc-col{background:var(--chip);border-radius:4px;padding:clamp(6px,2.6vmin,14px);display:flex;flex-direction:column;gap:clamp(4px,1.6vmin,8px);border-top:3px solid #10b981;overflow:hidden}.pc-col.cons{border-top-color:#f43f5e}.pc-h{font-size:clamp(9px,5vmin,15px);font-weight:800;letter-spacing:.08em;text-transform:uppercase;color:#6ee7b7}.pc-col.cons .pc-h{color:#fda4af}.pc-it{font-size:clamp(10px,5.3vmin,17px);line-height:1.25}`,
      html: `<div class="tile"><div class="face">
        <div class="top"><span class="eyebrow" id="ttl">PROS &amp; CONS</span><span class="pill" id="cnt"></span></div>
        <div class="mid">
          <div class="pc-grid">
            <div class="pc-col pros"><div class="pc-h">+ PROS</div><div class="scroll-body" id="pl"></div></div>
            <div class="pc-col cons"><div class="pc-h">− CONS</div><div class="scroll-body" id="cl"></div></div>
          </div>
        </div>
        <div class="foot"><span id="vd"></span></div>
      </div></div>`,
      js: `
function render(raw) {
  applyTheme(raw);
  const d = raw || {};
  const pros = Array.isArray(d.pros || d.strengths) ? (d.pros || d.strengths) : [];
  const cons = Array.isArray(d.cons || d.weaknesses) ? (d.cons || d.weaknesses) : [];
  setText('ttl', d.title || 'PROS & CONS');
  setText('cnt', '+' + pros.length + ' / −' + cons.length);
  setText('vd', d.verdict || d.summary || '');
  const fill = (id, arr, pfx) => {
    const el = document.getElementById(id); el.innerHTML = '';
    arr.slice(0, 5).forEach(x => {
      const div = document.createElement('div'); div.className = 'pc-it';
      div.textContent = pfx + (typeof x === 'object' ? String(x.text || x.label || '') : String(x));
      el.appendChild(div);
    });
  };
  fill('pl', pros, '+ ');
  fill('cl', cons, '− ');
}
render(window.HERMES_DATA || {});
window.addEventListener('hermes:data', e => render(e.detail || {}));
`,
    }),

    // 5) ascii-table-tile
    tileArtifact({
      slug: 'ascii-table-tile',
      name: 'Monospace Data Table & Leaderboard Live Tile',
      description: 'Crisp aligned monospace table / leaderboard with optional proportional sparkbars! Pass `{ title?, badge?, headers: ["Item","Score","Delta"], rows: [["A", 98, "+4%"], ...], footer?, barColumn? }`.',
      tags: ['table', 'leaderboard', 'rankings', 'benchmarks', 'data', 'ascii', 'terminal'],
      dataKeys: ['title', 'badge', 'headers', 'rows', 'footer', 'barColumn'],
      defaultData: {
        title: 'BENCHMARK SCORES',
        headers: ['Model', 'Tok/s', 'Mem'],
        rows: [
          ['Llama-3 8B', 142, '5.2G'],
          ['Qwen-2.5 14B', 84, '9.1G'],
          ['DeepSeek-R1', 61, '12.4G'],
          ['Mistral 7B', 158, '4.6G'],
        ],
        barColumn: 1,
      },
      bgDark: 'linear-gradient(135deg, #090f1a, #04070d)',
      bgLight: 'linear-gradient(135deg, #1e293b, #0f172a)',
      extraCss: `.at-wrap{font-family:"JetBrains Mono",ui-monospace,Menlo,Consolas,monospace;width:100%;border-collapse:collapse;font-size:clamp(10px,5.2vmin,17px);font-variant-numeric:tabular-nums}.at-wrap th{text-align:left;padding:4px 6px;border-bottom:1px solid rgba(255,255,255,.26);font-size:.82em;text-transform:uppercase;letter-spacing:.06em;opacity:.76}.at-wrap td{padding:clamp(4px,1.8vmin,8px) 6px;border-bottom:1px solid rgba(255,255,255,.1);white-space:nowrap;overflow:hidden;text-overflow:ellipsis;max-width:160px}.at-wrap .num{text-align:right;font-weight:700}.at-bar{display:inline-block;height:8px;background:var(--accent,#38bdf8);vertical-align:middle;margin-left:6px;min-width:4px}`,
      html: `<div class="tile"><div class="face">
        <div class="top"><span class="eyebrow" id="ttl">DATA TABLE</span><span class="pill" id="bdg"></span></div>
        <div class="mid"><table class="at-wrap" id="tbl"></table></div>
        <div class="foot"><span id="ft"></span><span id="cnt"></span></div>
      </div></div>`,
      js: `
function render(raw) {
  applyTheme(raw);
  const d = raw || {};
  const headers = Array.isArray(d.headers || d.columns) ? (d.headers || d.columns) : [];
  const rows = Array.isArray(d.rows || d.items) ? (d.rows || d.items) : [];
  setText('ttl', d.title || 'DATA TABLE');
  const ownBadge = d.tableBadge || (d.badge && d.badge !== 'PHOTO' ? d.badge : '');
  setText('bdg', ownBadge || (rows.length ? rows.length + ' ROWS' : ''));
  setText('ft', d.footer || d.subtitle || (rows.length ? 'MONOSPACE TABLE' : ''));
  setText('cnt', headers.length ? headers.length + ' COLS' : '');
  const tbl = document.getElementById('tbl'); tbl.innerHTML = '';
  const barCol = Number.isInteger(d.barColumn) ? d.barColumn : -1;
  let maxBar = 0;
  if (barCol >= 0) {
    rows.forEach(r => { const n = Number(Array.isArray(r) ? r[barCol] : null); if (Number.isFinite(n) && n > maxBar) maxBar = n; });
  }
  if (headers.length) {
    const tr = document.createElement('tr');
    headers.forEach((h, i) => {
      const th = document.createElement('th');
      th.textContent = String(h);
      if (i > 0) th.className = 'num';
      tr.appendChild(th);
    });
    tbl.appendChild(tr);
  }
  rows.slice(0, 8).forEach(r => {
    const cells = Array.isArray(r) ? r : Object.values(r || {});
    const tr = document.createElement('tr');
    cells.slice(0, 5).forEach((val, i) => {
      const td = document.createElement('td');
      const isNum = i > 0 && (typeof val === 'number' || /^[-+$€£]?\d/.test(String(val ?? '')));
      if (isNum || i > 0) td.className = 'num';
      td.textContent = String(val ?? '');
      if (i === barCol && maxBar > 0 && Number.isFinite(Number(val))) {
        const bar = document.createElement('span'); bar.className = 'at-bar';
        bar.style.width = Math.max(4, Math.round((Number(val) / maxBar) * 48)) + 'px';
        td.appendChild(bar);
      }
      tr.appendChild(td);
    });
    tbl.appendChild(tr);
  });
}
render(window.HERMES_DATA || {});
window.addEventListener('hermes:data', e => render(e.detail || {}));
`,
    }),

    // 6) auto-joke-tile
    tileArtifact({
      slug: 'auto-joke-tile',
      name: 'Auto Joke & Dad Joke Live Tile',
      description: 'Zero-effort Joke & Dad Joke Live Tile! Pass `{}` or `{ category?: "dad"|"programming"|"pun", query? }` — fetches clean jokes automatically (or renders custom `{ setup, punchline }` / `{ jokes: [...] }`) and flips in 3D from setup to punchline!',
      tags: ['auto', 'joke', 'dad-joke', 'humor', 'comedy', 'fun'],
      dataKeys: ['category', 'query', 'jokes', 'setup', 'punchline'],
      defaultData: { category: 'dad' },
      bgDark: 'linear-gradient(135deg, #b45309, #78350f)',
      bgLight: 'linear-gradient(135deg, #d97706, #b45309)',
      extraCss: `.jk-txt{font-weight:800;line-height:1.22;font-size:clamp(14px,11vmin,40px)}.jk-txt.med{font-size:clamp(12px,8.2vmin,28px)}.jk-txt.sm{font-size:clamp(11px,6.4vmin,22px)}.jk-punch{font-weight:800;line-height:1.2;color:#fef08a;font-size:clamp(15px,12vmin,44px)}.jk-punch.med{font-size:clamp(12px,8.8vmin,32px)}.jk-punch.sm{font-size:clamp(11px,6.6vmin,23px)}`,
      html: `<div class="tile"><div class="flip" id="flip">
        <div class="face">
          <div class="top"><span class="eyebrow" id="cat">DAD JOKE</span><span class="pill" id="idx">1/1</span></div>
          <div class="mid" style="justify-content:center"><div class="jk-txt" id="setup">Loading joke…</div></div>
          <div class="foot"><span>Punchline flips soon…</span><span id="cnt"></span></div>
        </div>
        <div class="face back">
          <div class="top"><span class="eyebrow">PUNCHLINE</span><span class="pill">😄</span></div>
          <div class="mid" style="justify-content:center"><div class="jk-punch" id="punch"></div></div>
          <div class="foot"><span id="cat2"></span><span id="idx2"></span></div>
        </div>
      </div></div>`,
      js: `
let list = [], pos = 0, flipped = false, lastSig = '';
function fit(id, base, txt) {
  const el = document.getElementById(id); if (!el) return;
  const s = String(txt || ''); el.textContent = s;
  el.className = base + (s.length > 105 ? ' sm' : s.length > 48 ? ' med' : '');
}
function paint() {
  if (!list.length) return;
  const j = list[pos % list.length];
  const p = list.length > 1 ? ((pos % list.length) + 1) + '/' + list.length : 'JOKE';
  setText('cat', j.category || 'JOKE');
  setText('cat2', j.category || 'JOKE');
  setText('idx', p); setText('idx2', p);
  fit('setup', 'jk-txt', j.setup || j.joke || '');
  fit('punch', 'jk-punch', j.punchline || j.delivery || j.setup || '');
}
function render(raw) {
  applyTheme(raw);
  const d = raw || {};
  let next = [];
  if (Array.isArray(d.jokes) && d.jokes.length) next = d.jokes;
  else if (d.setup || d.punchline || d.joke) next = [{ category: d.category || 'JOKE', setup: d.setup || d.joke || '', punchline: d.punchline || d.delivery || '' }];
  const sig = JSON.stringify(next);
  if (next.length && sig !== lastSig) {
    lastSig = sig; list = next; pos = 0; flipped = false;
    document.getElementById('flip').classList.remove('flipped');
    paint();
  }
}
render(window.HERMES_DATA || {});
window.addEventListener('hermes:data', e => render(e.detail || {}));
setInterval(() => {
  if (!list.length) return;
  const cur = list[pos % list.length];
  if (!cur.punchline) { pos = (pos + 1) % list.length; paint(); return; }
  flipped = !flipped;
  document.getElementById('flip').classList.toggle('flipped', flipped);
  if (!flipped && list.length > 1) { pos = (pos + 1) % list.length; setTimeout(paint, 320); }
}, 6000);
`,
    }),

    // 7) auto-aqi-pollen-tile
    tileArtifact({
      slug: 'auto-aqi-pollen-tile',
      name: 'Auto Air Quality (AQI) & UV Index Live Tile',
      description: 'Zero-effort live US AQI, PM2.5, PM10, Ozone, and UV Index Live Tile powered by Open-Meteo! Pass `{ location: "Minneapolis, MN" }` (or `{}` for default). Flips to 6-hour AQI & UV forecast.',
      tags: ['auto', 'aqi', 'air-quality', 'uv', 'pollen', 'health', 'weather', 'environment'],
      dataKeys: ['location', 'aqi', 'pm25', 'uv'],
      defaultData: { location: 'Minneapolis, MN' },
      bgDark: 'linear-gradient(135deg, #065f46, #064e3b)',
      bgLight: 'linear-gradient(135deg, #059669, #047857)',
      extraCss: `.aqi-stats{display:flex;gap:clamp(6px,2.2vmin,12px);flex-wrap:wrap}.aqi-stat{background:var(--chip);border-radius:4px;padding:clamp(3px,1.5vmin,7px) clamp(6px,2.5vmin,12px);font-size:clamp(10px,5.2vmin,16px);font-weight:700}`,
      html: `<div class="tile"><div class="flip" id="flip">
        <div class="face">
          <div class="top"><span class="eyebrow" id="loc">AIR QUALITY</span><span class="pill" id="cat">—</span></div>
          <div class="mid" style="justify-content:center">
            <div class="hero" id="aqi">—</div>
            <div class="aqi-stats"><span class="aqi-stat" id="pm25"></span><span class="aqi-stat" id="uv"></span><span class="aqi-stat" id="o3"></span></div>
          </div>
          <div class="foot"><span>US AQI · Open-Meteo</span><span id="upd"></span></div>
        </div>
        <div class="face back">
          <div class="top"><span class="eyebrow">NEXT 6 HOURS</span><span class="eyebrow">AQI · UV</span></div>
          <div class="mid"><div class="rows" id="rows"></div></div>
        </div>
      </div></div>`,
      js: `
let hasHourly = false;
function render(raw) {
  applyTheme(raw);
  const d = raw || {};
  if (d.aqi === undefined) return;
  setText('loc', (d.location || 'AIR QUALITY').toUpperCase());
  setText('cat', d.category || 'AQI');
  setText('aqi', String(d.aqi));
  setText('pm25', 'PM2.5 ' + (d.pm25 ?? 0));
  setText('uv', 'UV ' + (d.uv ?? 0));
  setText('o3', 'O₃ ' + (d.ozone ?? 0));
  setText('upd', d.updatedAt ? new Date(d.updatedAt).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' }) : '');
  const list = Array.isArray(d.hourly) ? d.hourly : [];
  hasHourly = list.length > 0;
  const rows = document.getElementById('rows'); rows.innerHTML = '';
  list.slice(0, 6).forEach(h => {
    const r = document.createElement('div'); r.className = 'row';
    const a = document.createElement('span'); a.textContent = h.hour;
    const b = document.createElement('span'); b.textContent = 'AQI ' + h.aqi + ' · UV ' + h.uv;
    r.append(a, b); rows.appendChild(r);
  });
}
render(window.HERMES_DATA || {});
window.addEventListener('hermes:data', e => render(e.detail || {}));
setInterval(() => { if (hasHourly) document.getElementById('flip').classList.toggle('flipped'); }, 7500);
`,
    }),

    // 8) auto-flight-radar-tile
    tileArtifact({
      slug: 'auto-flight-radar-tile',
      name: 'Auto Live Overhead Flight Radar Tile',
      description: 'Zero-effort live overhead aircraft radar powered by OpenSky Network! Pass `{ location: "Minneapolis, MN", radiusKm?: 110 }` — plots live nearby flights on an animated SVG radar scope and flips to callsigns, altitude, and speed!',
      tags: ['auto', 'flights', 'aviation', 'radar', 'planes', 'opensky', 'live'],
      dataKeys: ['location', 'radiusKm', 'flights'],
      defaultData: { location: 'Minneapolis, MN', radiusKm: 110 },
      bgDark: 'linear-gradient(135deg, #061812, #020806)',
      bgLight: 'linear-gradient(135deg, #0b2920, #04120e)',
      extraCss: `.fr-scope{flex:1;min-height:0;display:flex;align-items:center;justify-content:center}.fr-scope svg{width:100%;height:100%;max-height:66vmin}`,
      html: `<div class="tile"><div class="flip" id="flip">
        <div class="face">
          <div class="top"><span class="eyebrow" id="loc">FLIGHT RADAR</span><span class="pill" id="cnt">0 LIVE</span></div>
          <div class="mid"><div class="fr-scope" id="scope"></div></div>
          <div class="foot"><span id="near">Scanning airspace…</span><span id="rad"></span></div>
        </div>
        <div class="face back">
          <div class="top"><span class="eyebrow">OVERHEAD FLIGHTS</span><span class="eyebrow" id="st">LIVE</span></div>
          <div class="mid"><div class="rows" id="rows"></div></div>
        </div>
      </div></div>`,
      js: `
let hasList = false;
function render(raw) {
  applyTheme(raw);
  const d = raw || {};
  const flights = Array.isArray(d.flights) ? d.flights : [];
  hasList = flights.length > 0;
  setText('loc', (d.location || 'FLIGHT RADAR').toUpperCase());
  setText('cnt', flights.length + ' LIVE');
  setText('st', d.status || 'LIVE');
  setText('rad', (d.radiusKm || 110) + ' KM');
  if (flights[0]) {
    setText('near', 'CLOSEST: ' + flights[0].callsign + ' · ' + flights[0].altFt.toLocaleString() + ' FT');
  } else {
    setText('near', d.status === 'RATE-LIMITED' ? 'OpenSky busy — retrying' : 'No airborne flights in range');
  }
  const ns = 'http://www.w3.org/2000/svg';
  const svg = document.createElementNS(ns, 'svg');
  svg.setAttribute('viewBox', '-110 -110 220 220');
  const add = (tag, attrs, text) => {
    const el = document.createElementNS(ns, tag);
    for (const [k, v] of Object.entries(attrs)) el.setAttribute(k, String(v));
    if (text !== undefined) el.textContent = text;
    svg.appendChild(el);
  };
  [34, 68, 100].forEach(r => add('circle', { r, fill: 'none', stroke: 'currentColor', 'stroke-opacity': '0.26', 'stroke-width': '1' }));
  add('line', { x1: -102, y1: 0, x2: 102, y2: 0, stroke: 'currentColor', 'stroke-opacity': '0.22', 'stroke-width': '1' });
  add('line', { x1: 0, y1: -102, x2: 0, y2: 102, stroke: 'currentColor', 'stroke-opacity': '0.22', 'stroke-width': '1' });
  add('circle', { r: 3, fill: '#00e5ff' });
  flights.slice(0, 12).forEach(f => {
    const x = Math.round((Number(f.dx) || 0) * 90);
    const y = Math.round((Number(f.dy) || 0) * 90);
    const hdg = Number(f.heading) || 0;
    const g = document.createElementNS(ns, 'g');
    g.setAttribute('transform', 'translate(' + x + ',' + y + ')');
    const tri = document.createElementNS(ns, 'polygon');
    tri.setAttribute('points', '0,-5 4,4 0,2 -4,4');
    tri.setAttribute('fill', '#00ff66');
    tri.setAttribute('transform', 'rotate(' + hdg + ')');
    g.appendChild(tri);
    const lbl = document.createElementNS(ns, 'text');
    lbl.setAttribute('x', '6'); lbl.setAttribute('y', '3');
    lbl.setAttribute('fill', '#e6f7ec'); lbl.setAttribute('font-size', '9');
    lbl.setAttribute('font-family', 'monospace');
    lbl.textContent = String(f.callsign || '').slice(0, 7);
    g.appendChild(lbl);
    svg.appendChild(g);
  });
  const scope = document.getElementById('scope');
  if (scope) { scope.innerHTML = ''; scope.appendChild(svg); }
  const rows = document.getElementById('rows'); rows.innerHTML = '';
  flights.slice(0, 6).forEach(f => {
    const r = document.createElement('div'); r.className = 'row';
    const a = document.createElement('span'); a.textContent = f.callsign + (f.country ? ' · ' + f.country.slice(0, 12) : '');
    const b = document.createElement('span'); b.textContent = f.altFt.toLocaleString() + 'ft · ' + f.speedKt + 'kt';
    r.append(a, b); rows.appendChild(r);
  });
}
render(window.HERMES_DATA || {});
window.addEventListener('hermes:data', e => render(e.detail || {}));
setInterval(() => { if (hasList) document.getElementById('flip').classList.toggle('flipped'); }, 8000);
`,
    }),

    // 9) auto-art-museum-tile
    tileArtifact({
      slug: 'auto-art-museum-tile',
      name: 'Auto Fine Art Museum Gallery Live Tile',
      description: 'Zero-effort full-bleed fine art gallery tile powered by the Art Institute of Chicago & Met Museum public APIs! Pass `{ query?: "impressionism"|"monet"|"hokusai" }` — displays curated artwork full-bleed and flips to curatorial notes!',
      tags: ['auto', 'art', 'museum', 'painting', 'gallery', 'culture', 'photo'],
      dataKeys: ['query', 'artist', 'title', 'imageUrl'],
      defaultData: { query: 'impressionism' },
      bgDark: 'linear-gradient(135deg, #1c1917, #0c0a09)',
      bgLight: 'linear-gradient(135deg, #292524, #1c1917)',
      html: `<div class="tile"><div class="flip" id="flip">
        <div class="face" style="padding:0">
          <img class="photo-bg" id="img" alt="" />
          <div class="photo-scrim"></div>
          <div class="photo-fg">
            <div class="top"><span class="eyebrow" id="mus">MUSEUM GALLERY</span><span class="pill" id="yr"></span></div>
            <div><div class="big" id="ttl"></div><div class="sub" id="art"></div></div>
          </div>
        </div>
        <div class="face back">
          <div class="top"><span class="eyebrow">CURATORIAL NOTES</span><span class="eyebrow" id="yr2"></span></div>
          <div class="mid">
            <div class="big" id="ttl2"></div>
            <div class="sub" id="art2"></div>
            <div class="rows" id="meta"></div>
          </div>
          <div class="foot"><span id="mus2"></span></div>
        </div>
      </div></div>`,
      js: `
let hasBack = false;
function render(raw) {
  applyTheme(raw);
  const d = raw || {};
  const u = safeUrl(d.imageUrl || '');
  const img = document.getElementById('img');
  if (img && u) img.src = u;
  setText('mus', d.museum || 'MUSEUM GALLERY');
  setText('mus2', d.museum || 'MUSEUM GALLERY');
  setText('yr', d.year || ''); setText('yr2', d.year || '');
  setText('ttl', d.title || ''); setText('ttl2', d.title || '');
  setText('art', d.artist || ''); setText('art2', d.artist || '');
  const meta = document.getElementById('meta'); meta.innerHTML = '';
  const pairs = [['Medium', d.medium], ['Origin', d.origin]].filter(p => p[1]);
  pairs.forEach(([k, v]) => {
    const r = document.createElement('div'); r.className = 'row';
    const a = document.createElement('span'); a.textContent = k;
    const b = document.createElement('span'); b.textContent = String(v).slice(0, 44);
    r.append(a, b); meta.appendChild(r);
  });
  hasBack = pairs.length > 0;
}
render(window.HERMES_DATA || {});
window.addEventListener('hermes:data', e => render(e.detail || {}));
setInterval(() => { if (hasBack) document.getElementById('flip').classList.toggle('flipped'); }, 9500);
`,
    }),

    // 10) auto-hackernews-tile
    tileArtifact({
      slug: 'auto-hackernews-tile',
      name: 'Auto Hacker News Live Feed Tile',
      description: 'Zero-effort live Hacker News stories tile! Pass `{ feed?: "top"|"new"|"best"|"ask"|"show", query? }` — cycles top tech headlines with points, comments, and source domains, and flips to the full ranked list.',
      tags: ['auto', 'hackernews', 'hn', 'tech', 'news', 'programming', 'dev'],
      dataKeys: ['feed', 'query', 'stories'],
      defaultData: { feed: 'top' },
      bgDark: 'linear-gradient(135deg, #c2410c, #7c2d12)',
      bgLight: 'linear-gradient(135deg, #ea580c, #c2410c)',
      html: `<div class="tile"><div class="flip" id="flip">
        <div class="face">
          <div class="top"><span class="eyebrow" id="lbl">HACKER NEWS</span><span class="pill" id="pts">▲ 0</span></div>
          <div class="mid" style="justify-content:center">
            <div class="big" id="ttl">Loading Hacker News…</div>
            <div class="sub" id="dom"></div>
          </div>
          <div class="foot"><span id="cmt"></span><span id="idx"></span></div>
        </div>
        <div class="face back">
          <div class="top"><span class="eyebrow">TOP STORIES</span><span class="eyebrow">POINTS</span></div>
          <div class="mid"><div class="rows" id="rows"></div></div>
        </div>
      </div></div>`,
      js: `
let stories = [], pos = 0;
function show() {
  if (!stories.length) return;
  const s = stories[pos % stories.length];
  setText('pts', '▲ ' + (s.points || 0));
  setText('ttl', s.title || '');
  setText('dom', s.domain || '');
  setText('cmt', (s.comments || 0) + ' comments · by ' + (s.author || 'hn'));
  setText('idx', ((pos % stories.length) + 1) + '/' + stories.length);
}
function render(raw) {
  applyTheme(raw);
  const d = raw || {};
  setText('lbl', d.label || 'HACKER NEWS');
  if (Array.isArray(d.stories) && d.stories.length) {
    stories = d.stories; pos = 0; show();
    const rows = document.getElementById('rows'); rows.innerHTML = '';
    stories.slice(0, 5).forEach(s => {
      const r = document.createElement('div'); r.className = 'row';
      const a = document.createElement('span'); a.textContent = s.title;
      const b = document.createElement('span'); b.textContent = '▲' + (s.points || 0);
      r.append(a, b); rows.appendChild(r);
    });
  }
}
render(window.HERMES_DATA || {});
window.addEventListener('hermes:data', e => render(e.detail || {}));
setInterval(() => {
  if (!stories.length) return;
  pos = (pos + 1) % stories.length;
  show();
  if (pos === 0) document.getElementById('flip').classList.toggle('flipped');
}, 6000);
`,
    }),

    // 11) auto-country-tile
    tileArtifact({
      slug: 'auto-country-tile',
      name: 'Auto Country Profile & Flag Live Tile',
      description: 'Zero-effort country fact card powered by REST Countries API! Pass `{ country: "Japan" }` (or country code like `"IS"`) — shows flag, capital, population, region, currency, languages, and timezone.',
      tags: ['auto', 'country', 'geography', 'travel', 'flag', 'reference'],
      dataKeys: ['country', 'name', 'code', 'capital'],
      defaultData: { country: 'Japan' },
      bgDark: 'linear-gradient(135deg, #1e40af, #1e1b4b)',
      bgLight: 'linear-gradient(135deg, #2563eb, #1d4ed8)',
      extraCss: `.ct-top{display:flex;align-items:center;gap:clamp(8px,3vmin,16px)}.ct-flag{width:clamp(44px,18vmin,96px);aspect-ratio:3/2;object-fit:cover;border:1px solid rgba(255,255,255,.28);border-radius:2px;flex-shrink:0}`,
      html: `<div class="tile"><div class="flip" id="flip">
        <div class="face">
          <div class="top"><span class="eyebrow" id="reg">COUNTRY</span><span class="pill" id="cc"></span></div>
          <div class="mid" style="justify-content:center">
            <div class="ct-top">
              <img class="ct-flag" id="flag" alt="" style="display:none" />
              <div style="min-width:0"><div class="big" id="nm"></div><div class="sub" id="cap"></div></div>
            </div>
            <div class="rows" id="quick"></div>
          </div>
          <div class="foot"><span id="cur"></span><span id="tz"></span></div>
        </div>
        <div class="face back">
          <div class="top"><span class="eyebrow">COUNTRY FACTS</span><span class="eyebrow" id="cc2"></span></div>
          <div class="mid"><div class="rows" id="facts"></div></div>
        </div>
      </div></div>`,
      js: `
let hasBack = false;
function render(raw) {
  applyTheme(raw);
  const d = raw || {};
  if (!d.name && !d.capital) return;
  setText('reg', d.region || 'COUNTRY');
  setText('cc', d.code || ''); setText('cc2', d.code || '');
  setText('nm', d.name || '');
  setText('cap', d.capital ? 'Capital: ' + d.capital : '');
  setText('cur', d.currencies || '');
  setText('tz', d.timezone || '');
  const u = safeUrl(d.flagUrl || '');
  const fl = document.getElementById('flag');
  if (fl) { if (u) { fl.src = u; fl.style.display = 'block'; } else fl.style.display = 'none'; }
  const addRows = (id, pairs) => {
    const el = document.getElementById(id); el.innerHTML = '';
    pairs.filter(p => p[1]).forEach(([k, v]) => {
      const r = document.createElement('div'); r.className = 'row';
      const a = document.createElement('span'); a.textContent = k;
      const b = document.createElement('span'); b.textContent = String(v);
      r.append(a, b); el.appendChild(r);
    });
  };
  addRows('quick', [['Population', d.population], ['Area', d.areaKm2 ? d.areaKm2 + ' km²' : '']]);
  addRows('facts', [['Official', d.officialName], ['Languages', d.languages], ['Currency', d.currencies], ['Timezone', d.timezone]]);
  hasBack = Boolean(d.languages || d.officialName);
}
render(window.HERMES_DATA || {});
window.addEventListener('hermes:data', e => render(e.detail || {}));
setInterval(() => { if (hasBack) document.getElementById('flip').classList.toggle('flipped'); }, 8000);
`,
    }),

    // 12) auto-github-repo-tile
    tileArtifact({
      slug: 'auto-github-repo-tile',
      name: 'Auto GitHub Repository Live Tile',
      description: 'Zero-effort GitHub repository stats Live Tile! Pass `{ repo: "owner/name" }` or `{ query: "neovim" }` — shows stars, forks, open issues, primary language, latest release, and description.',
      tags: ['auto', 'github', 'code', 'repo', 'opensource', 'dev', 'software'],
      dataKeys: ['repo', 'query', 'fullName', 'stars'],
      defaultData: { repo: 'P-Hoep/hermes-dash' },
      bgDark: 'linear-gradient(135deg, #161b22, #0d1117)',
      bgLight: 'linear-gradient(135deg, #24292f, #161b22)',
      extraCss: `.gh-stats{display:flex;gap:clamp(6px,2.2vmin,12px);flex-wrap:wrap}.gh-st{background:var(--chip);border-radius:4px;padding:clamp(3px,1.5vmin,7px) clamp(6px,2.5vmin,12px);font-size:clamp(10px,5.2vmin,16px);font-weight:700}`,
      html: `<div class="tile"><div class="flip" id="flip">
        <div class="face">
          <div class="top"><span class="eyebrow" id="own">GITHUB</span><span class="pill" id="lang">CODE</span></div>
          <div class="mid" style="justify-content:center">
            <div class="big" id="nm">Loading repo…</div>
            <div class="sub" id="desc"></div>
            <div class="gh-stats"><span class="gh-st" id="st">★ —</span><span class="gh-st" id="fk">⑂ —</span><span class="gh-st" id="iss">! —</span></div>
          </div>
          <div class="foot"><span id="rel"></span><span id="lic"></span></div>
        </div>
        <div class="face back">
          <div class="top"><span class="eyebrow">REPO DETAILS</span><span class="eyebrow" id="own2"></span></div>
          <div class="mid"><div class="rows" id="rows"></div></div>
        </div>
      </div></div>`,
      js: `
let hasBack = false;
function render(raw) {
  applyTheme(raw);
  const d = raw || {};
  if (!d.fullName && !d.name) return;
  setText('own', (d.owner || 'GITHUB').toUpperCase());
  setText('own2', d.fullName || '');
  setText('lang', d.language || 'CODE');
  setText('nm', d.name || d.fullName || '');
  setText('desc', d.description || '');
  setText('st', '★ ' + (d.stars ?? '0'));
  setText('fk', '⑂ ' + (d.forks ?? '0'));
  setText('iss', '! ' + (d.issues ?? '0'));
  setText('rel', d.latestRelease ? 'Release ' + d.latestRelease : (d.pushedAt ? 'Pushed ' + String(d.pushedAt).slice(0, 10) : ''));
  setText('lic', d.license || '');
  const rows = document.getElementById('rows'); rows.innerHTML = '';
  const pairs = [
    ['Repository', d.fullName],
    ['Stars / Forks', (d.stars ?? '0') + ' / ' + (d.forks ?? '0')],
    ['Latest Release', d.latestRelease || '—'],
    ['Topics', Array.isArray(d.topics) && d.topics.length ? d.topics.join(', ') : ''],
  ].filter(p => p[1]);
  pairs.forEach(([k, v]) => {
    const r = document.createElement('div'); r.className = 'row';
    const a = document.createElement('span'); a.textContent = k;
    const b = document.createElement('span'); b.textContent = String(v).slice(0, 34);
    r.append(a, b); rows.appendChild(r);
  });
  hasBack = pairs.length > 0;
}
render(window.HERMES_DATA || {});
window.addEventListener('hermes:data', e => render(e.detail || {}));
setInterval(() => { if (hasBack) document.getElementById('flip').classList.toggle('flipped'); }, 8500);
`,
    }),

    // 13) live-ascii-clock-tile
    tileArtifact({
      slug: 'live-ascii-clock-tile',
      name: 'Live Block-ASCII Terminal Clock Tile',
      description: 'Big Unicode block-character FIGlet digital clock (█▀█ ▀ █▀█) with live seconds, date, and ASCII day-progress bar! Pass `{ timezone?, label?, format24? }` or `{}`.',
      tags: ['clock', 'ascii', 'terminal', 'crt', 'time', 'ambient', 'live'],
      dataKeys: ['timezone', 'label', 'format24'],
      defaultData: { timezone: 'America/Chicago', label: 'SYS // CLOCK' },
      bgDark: 'linear-gradient(135deg, #030604, #08110b)',
      bgLight: 'linear-gradient(135deg, #0b1220, #050914)',
      extraCss: `.ac-pre{margin:0;font-family:"JetBrains Mono",ui-monospace,Menlo,Consolas,monospace;font-size:clamp(8px,5.4vmin,24px);line-height:1.06;color:#00ff66;text-shadow:0 0 12px rgba(0,255,102,.45);white-space:pre;text-align:center;letter-spacing:0.04em}.ac-bar{font-family:"JetBrains Mono",ui-monospace,Menlo,Consolas,monospace;font-size:clamp(9px,4.6vmin,16px);color:#00e5ff;text-align:center;letter-spacing:0.06em}`,
      html: `<div class="tile"><div class="face">
        <div class="top"><span class="eyebrow" id="lbl">SYS // CLOCK</span><span class="pill" id="sec">00s</span></div>
        <div class="mid" style="justify-content:center;align-items:center">
          <pre class="ac-pre" id="ascii"></pre>
          <div class="ac-bar" id="bar"></div>
        </div>
        <div class="foot"><span id="dt"></span><span id="tz"></span></div>
      </div></div>`,
      js: `
const FONT = {
  '0': ['███','█ █','█ █','█ █','███'],
  '1': [' ██','  █','  █','  █','███'],
  '2': ['███','  █','███','█  ','███'],
  '3': ['███','  █','███','  █','███'],
  '4': ['█ █','█ █','███','  █','  █'],
  '5': ['███','█  ','███','  █','███'],
  '6': ['███','█  ','███','█ █','███'],
  '7': ['███','  █','  █','  █','  █'],
  '8': ['███','█ █','███','█ █','███'],
  '9': ['███','█ █','███','  █','███'],
  ':': ['   ',' █ ','   ',' █ ','   '],
  ' ': ['   ','   ','   ','   ','   '],
};
let cfg = { timezone: 'America/Chicago', label: 'SYS // CLOCK', format24: false };
function renderAscii(str) {
  const rows = ['', '', '', '', ''];
  for (const ch of str) {
    const g = FONT[ch] || FONT[' '];
    for (let r = 0; r < 5; r++) rows[r] += g[r] + ' ';
  }
  return rows.map(r => r.trimEnd()).join('\\n');
}
function tick() {
  const now = new Date();
  let parts = [];
  try {
    parts = new Intl.DateTimeFormat('en-US', {
      timeZone: cfg.timezone, hour: '2-digit', minute: '2-digit', second: '2-digit', hour12: !cfg.format24
    }).formatToParts(now);
  } catch {
    parts = new Intl.DateTimeFormat('en-US', { hour: '2-digit', minute: '2-digit', second: '2-digit', hour12: !cfg.format24 }).formatToParts(now);
  }
  const get = t => (parts.find(p => p.type === t) || {}).value || '';
  const hh = get('hour').padStart(2, '0');
  const mm = get('minute').padStart(2, '0');
  const ss = get('second').padStart(2, '0');
  const dp = get('dayPeriod');
  const colon = (Number(ss) % 2 === 0) ? ':' : ' ';
  setText('ascii', renderAscii(hh + colon + mm));
  setText('sec', ':' + ss + (dp ? ' ' + dp : ''));
  const mins = now.getHours() * 60 + now.getMinutes();
  const pct = Math.round((mins / 1440) * 100);
  const w = 14, filled = Math.round((pct / 100) * w);
  setText('bar', '[' + '█'.repeat(filled) + '░'.repeat(w - filled) + '] ' + pct + '%');
  try {
    setText('dt', now.toLocaleDateString('en-US', { timeZone: cfg.timezone, weekday: 'short', month: 'short', day: 'numeric' }).toUpperCase());
  } catch {
    setText('dt', now.toDateString().toUpperCase());
  }
  setText('lbl', cfg.label || 'SYS // CLOCK');
  setText('tz', String(cfg.timezone || 'LOCAL').split('/').pop().replace(/_/g, ' ').toUpperCase());
}
function render(raw) {
  applyTheme(raw);
  const d = raw || {};
  cfg = {
    timezone: d.timezone || 'America/Chicago',
    label: d.label || d.clockLabel || 'SYS // CLOCK',
    format24: Boolean(d.format24),
  };
  tick();
}
render(window.HERMES_DATA || {});
window.addEventListener('hermes:data', e => render(e.detail || {}));
setInterval(tick, 1000);
`,
    }),

    // 14) auto-multi-photo-tile
    tileArtifact({
      slug: 'auto-multi-photo-tile',
      name: 'Auto Multi-Photo Storyboard & Captioned Gallery Live Tile',
      description: 'Multi-query photo gallery & storyboard Live Tile! Queries the photo API with multiple distinct search terms and pairs each photo with its own accompanying title & caption text. Supports `layout: "carousel"` (full-bleed Ken Burns storyboard with progress pips) or `layout: "grid"` (simultaneous captioned photo collage). Pass `{ title?, layout?: "carousel"|"grid", intervalSec?: 7, items: [{ query: "2-5 search words", title: "...", text: "Accompanying description..." }, ...] }` (2 to 6 items).',
      tags: ['auto', 'photo', 'multi-photo', 'gallery', 'storyboard', 'collage', 'visuals', 'slides'],
      dataKeys: ['title', 'layout', 'intervalSec', 'items'],
      defaultData: {
        title: 'PHOTO STORY',
        layout: 'carousel',
        intervalSec: 7,
      },
      bgDark: '#060a14',
      bgLight: '#0f172a',
      extraCss: `.mp-root{position:relative;width:100%;height:100%;overflow:hidden;background:#060a14}
.mp-slide{position:absolute;inset:0;opacity:0;transition:opacity .7s ease;pointer-events:none}
.mp-slide.active{opacity:1;pointer-events:auto}
.mp-img{position:absolute;inset:0;width:100%;height:100%;object-fit:cover;transform:scale(1.03);transition:transform 8s ease-out}
.mp-slide.active .mp-img{transform:scale(1.11)}
.mp-scrim{position:absolute;inset:0;background:linear-gradient(180deg,rgba(4,8,18,.68) 0%,rgba(4,8,18,.08) 32%,rgba(4,8,18,.18) 54%,rgba(4,8,18,.90) 100%)}
.mp-top{position:absolute;top:0;left:0;right:0;z-index:3;padding:clamp(7px,2.8vmin,14px) clamp(9px,3.6vmin,16px) 0;display:flex;flex-direction:column;gap:6px}
.mp-pips{display:flex;gap:4px;width:100%}
.mp-pip{flex:1;height:3px;background:rgba(255,255,255,.28);overflow:hidden}
.mp-pip.done{background:#fff}
.mp-pip.active{background:rgba(255,255,255,.45)}
.mp-pip.active>i{display:block;height:100%;background:#38bdf8;width:100%;animation:mpFill var(--mp-dur,7s) linear infinite}
@keyframes mpFill{from{transform:scaleX(0);transform-origin:left}to{transform:scaleX(1);transform-origin:left}}
.mp-bar{display:flex;justify-content:space-between;align-items:center;gap:8px}
.mp-cap{position:absolute;left:0;right:0;bottom:0;z-index:3;padding:clamp(9px,3.6vmin,18px);display:flex;flex-direction:column;gap:clamp(2px,1vmin,6px)}
.mp-cttl{font-weight:800;font-size:clamp(13px,6.8vmin,28px);line-height:1.12;color:#fff;text-shadow:0 2px 10px rgba(0,0,0,.75);display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden}
.mp-ctxt{font-size:clamp(10px,4.4vmin,17px);line-height:1.28;color:rgba(241,245,249,.92);text-shadow:0 1px 6px rgba(0,0,0,.85);display:-webkit-box;-webkit-line-clamp:3;-webkit-box-orient:vertical;overflow:hidden}
.mp-grid-wrap{display:flex;flex-direction:column;width:100%;height:100%;background:#060a14}
.mp-grid-hdr{display:flex;justify-content:space-between;align-items:center;gap:8px;padding:clamp(5px,2vmin,10px) clamp(8px,3vmin,14px);background:rgba(15,23,42,.92);border-bottom:1px solid rgba(255,255,255,.12);flex-shrink:0}
.mp-grid{display:grid;flex:1;min-height:0;gap:3px;padding:3px}
.mp-cell{position:relative;overflow:hidden;background:#0f172a;min-height:0;min-width:0}
.mp-cell img{position:absolute;inset:0;width:100%;height:100%;object-fit:cover}
.mp-cell-scrim{position:absolute;inset:0;background:linear-gradient(180deg,rgba(4,8,18,.04) 28%,rgba(4,8,18,.88) 100%)}
.mp-cell-cap{position:absolute;left:0;right:0;bottom:0;padding:clamp(4px,1.8vmin,10px);z-index:2;display:flex;flex-direction:column;gap:2px}
.mp-cell-ttl{font-weight:800;font-size:clamp(10px,3.8vmin,16px);line-height:1.15;color:#fff;text-shadow:0 1px 6px rgba(0,0,0,.9);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.mp-cell-txt{font-size:clamp(9px,2.9vmin,12.5px);line-height:1.22;color:rgba(241,245,249,.9);text-shadow:0 1px 4px rgba(0,0,0,.9);display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden}
.mp-compact .mp-ctxt{-webkit-line-clamp:2}
.mp-tight-cell .mp-cell-txt{display:none}
.mp-tight-cell .mp-cell-ttl{font-size:clamp(9px,3.4vmin,13px)}`,
      html: `<div class="mp-root" id="root"></div>`,
      js: `
let slides = [], pos = 0, timer = null, lastSig = '', mode = 'carousel', intervalMs = 7000, deckTitle = '', lastSizeKey = '';
function okUrl(u) { return typeof u === 'string' && /^(?:\\/assets\\/|https?:\\/\\/|data:image\\/|blob:)/i.test(u.trim()); }
function normItems(d) {
  const raw = Array.isArray(d.items) ? d.items : (Array.isArray(d.slides) ? d.slides : (Array.isArray(d.photos) ? d.photos : []));
  return raw.slice(0, 6).map((it, i) => {
    if (typeof it === 'string') return { imageUrl: okUrl(it) ? it : '', title: 'Photo ' + (i + 1), text: '' };
    const u = it.imageUrl || it.url || it.photoUrl || '';
    return {
      imageUrl: okUrl(u) ? u.trim() : '',
      title: String(it.title || it.label || it.heading || it.query || ('Stop ' + (i + 1))).trim(),
      text: String(it.text || it.caption || it.description || it.subtitle || it.note || '').trim(),
    };
  }).filter(x => x.imageUrl || x.title || x.text);
}
function bestGridDims(n, w, h) {
  if (n <= 1) return { cols: 1, rows: 1 };
  const arBox = w / Math.max(1, h);
  if (arBox < 0.85) return { cols: 1, rows: n };
  if (arBox > 2.15) return { cols: n, rows: 1 };
  let best = { cols: Math.min(n, 2), rows: Math.ceil(n / Math.min(n, 2)), err: Infinity };
  for (let cols = 1; cols <= n; cols++) {
    const rows = Math.ceil(n / cols);
    const cellAr = (w / cols) / Math.max(1, h / rows);
    const emptyPenalty = (cols * rows - n) * 0.45;
    const err = Math.abs(Math.log(cellAr / 1.45)) + emptyPenalty;
    if (err < best.err) best = { cols, rows, err };
  }
  return best;
}
function paintGrid(root, w, h) {
  root.innerHTML = '';
  const showHdr = Boolean(deckTitle) && h >= 150;
  const wrap = document.createElement('div'); wrap.className = 'mp-grid-wrap';
  if (showHdr) {
    const hdr = document.createElement('div'); hdr.className = 'mp-grid-hdr';
    const e = document.createElement('span'); e.className = 'eyebrow'; e.textContent = deckTitle;
    const p = document.createElement('span'); p.className = 'pill'; p.textContent = slides.length + ' PHOTOS';
    hdr.append(e, p); wrap.appendChild(hdr);
  }
  const availH = showHdr ? Math.max(60, h - 30) : h;
  const { cols, rows } = bestGridDims(slides.length, w, availH);
  const cellW = w / cols, cellH = availH / rows;
  const tightCell = cellH < 72 || cellW < 115;
  const grid = document.createElement('div'); grid.className = 'mp-grid' + (tightCell ? ' mp-tight-cell' : '');
  grid.style.gridTemplateColumns = 'repeat(' + cols + ', 1fr)';
  grid.style.gridTemplateRows = 'repeat(' + rows + ', 1fr)';
  slides.forEach((s) => {
    const cell = document.createElement('div'); cell.className = 'mp-cell';
    if (s.imageUrl) {
      const img = document.createElement('img'); img.src = s.imageUrl; img.alt = s.title;
      cell.appendChild(img);
    }
    const scrim = document.createElement('div'); scrim.className = 'mp-cell-scrim';
    const cap = document.createElement('div'); cap.className = 'mp-cell-cap';
    const t = document.createElement('div'); t.className = 'mp-cell-ttl'; t.textContent = s.title;
    cap.appendChild(t);
    if (s.text) {
      const tx = document.createElement('div'); tx.className = 'mp-cell-txt'; tx.textContent = s.text;
      cap.appendChild(tx);
    }
    cell.append(scrim, cap); grid.appendChild(cell);
  });
  wrap.appendChild(grid); root.appendChild(wrap);
}
function paintCarousel(root, w, h) {
  root.innerHTML = '';
  root.classList.toggle('mp-compact', h < 190);
  root.style.setProperty('--mp-dur', (intervalMs / 1000) + 's');
  const top = document.createElement('div'); top.className = 'mp-top';
  if (slides.length > 1) {
    const pips = document.createElement('div'); pips.className = 'mp-pips'; pips.id = 'mp-pips';
    slides.forEach((_, i) => {
      const pip = document.createElement('div'); pip.className = 'mp-pip' + (i === 0 ? ' active' : '');
      const bar = document.createElement('i'); pip.appendChild(bar); pips.appendChild(pip);
    });
    top.appendChild(pips);
  }
  const bar = document.createElement('div'); bar.className = 'mp-bar';
  const ey = document.createElement('span'); ey.className = 'eyebrow'; ey.textContent = deckTitle || 'PHOTO STORY';
  const cnt = document.createElement('span'); cnt.className = 'pill'; cnt.id = 'mp-cnt'; cnt.textContent = '1 / ' + slides.length;
  bar.append(ey, cnt); top.appendChild(bar); root.appendChild(top);

  slides.forEach((s, i) => {
    const sl = document.createElement('div'); sl.className = 'mp-slide' + (i === 0 ? ' active' : ''); sl.dataset.idx = String(i);
    if (s.imageUrl) {
      const img = document.createElement('img'); img.className = 'mp-img'; img.src = s.imageUrl; img.alt = s.title;
      sl.appendChild(img);
    }
    const scrim = document.createElement('div'); scrim.className = 'mp-scrim';
    const cap = document.createElement('div'); cap.className = 'mp-cap';
    const t = document.createElement('div'); t.className = 'mp-cttl'; t.textContent = s.title;
    cap.appendChild(t);
    if (s.text) {
      const tx = document.createElement('div'); tx.className = 'mp-ctxt'; tx.textContent = s.text;
      cap.appendChild(tx);
    }
    sl.append(scrim, cap); root.appendChild(sl);
  });
}
function showSlide(idx) {
  pos = ((idx % slides.length) + slides.length) % slides.length;
  document.querySelectorAll('.mp-slide').forEach((el, i) => el.classList.toggle('active', i === pos));
  document.querySelectorAll('#mp-pips .mp-pip').forEach((el, i) => {
    el.classList.remove('active', 'done');
    if (i < pos) el.classList.add('done');
    else if (i === pos) { void el.offsetWidth; el.classList.add('active'); }
  });
  const cnt = document.getElementById('mp-cnt');
  if (cnt) cnt.textContent = (pos + 1) + ' / ' + slides.length;
}
function mountLayout(force) {
  const root = document.getElementById('root');
  if (!root || !slides.length) { if (root) root.innerHTML = ''; return; }
  const rect = root.getBoundingClientRect();
  const w = Math.round(rect.width || window.innerWidth || 480);
  const h = Math.round(rect.height || window.innerHeight || 320);
  const tooSmallForGrid = mode === 'grid' && slides.length >= 3 && w < 245 && h < 200;
  const effectiveMode = tooSmallForGrid ? 'carousel' : mode;
  const sizeKey = effectiveMode + ':' + w + 'x' + h;
  if (!force && sizeKey === lastSizeKey) return;
  lastSizeKey = sizeKey;
  if (timer) { clearInterval(timer); timer = null; }
  pos = 0;
  if (effectiveMode === 'grid') {
    paintGrid(root, w, h);
  } else {
    paintCarousel(root, w, h);
    if (slides.length > 1) {
      timer = setInterval(() => showSlide(pos + 1), intervalMs);
    }
  }
}
function render(raw) {
  applyTheme(raw);
  const d = raw || {};
  const next = normItems(d);
  const nextMode = String(d.layout || 'carousel').toLowerCase() === 'grid' || String(d.layout || '').toLowerCase() === 'collage' ? 'grid' : 'carousel';
  const nextInt = Math.max(3, Math.min(30, Number(d.intervalSec) || 7)) * 1000;
  const nextTitle = String(d.title || '').trim();
  const sig = JSON.stringify({ next, nextMode, nextInt, nextTitle });
  if (sig === lastSig) return;
  lastSig = sig;
  slides = next; mode = nextMode; intervalMs = nextInt; deckTitle = nextTitle;
  mountLayout(true);
}
if (typeof ResizeObserver !== 'undefined') {
  new ResizeObserver(() => mountLayout(false)).observe(document.getElementById('root'));
}
render(window.HERMES_DATA || {});
window.addEventListener('hermes:data', e => render(e.detail || {}));
`,
    }),
  ];
}
