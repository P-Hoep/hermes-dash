// Small, native-size dashboard tiles. No separate browser network requests.
export function buildGlanceTiles(tileArtifact) {
  const specs = [
    ['analog', 'Local dial', 'Analog clock with minute ticks and a sweeping second marker', '#153347', '#64f7d5'],
    ['world', 'World clock', 'Time and local day in a second city. Pass timezone as an IANA zone and label as a city.', '#5031a4', '#d3bdff'],
    ['calendar', 'Today', 'Date, day of week and the next seven calendar dates', '#ae2946', '#ffbcae'],
    ['week', 'Week progress', 'ISO week number and progress through the week from Monday to Sunday', '#125957', '#88f6cb'],
    ['rain', 'Precipitation', 'Peak precipitation probability and hourly bars for the next six hours', '#005a9f', '#82e8ff'],
    ['sun', 'Daylight', 'Countdown to the next sunrise or sunset and local event time', '#94421a', '#ffdc83'],
    ['wind', 'Wind', 'Current sustained wind, gusts and direction the wind comes from', '#23528d', '#aee7ff'],
    ['trend', 'Temperature', 'Six-hour temperature trend and forecast sparkline', '#683790', '#ffbfea'],
  ];
  return specs.map(([kind, name, description, bg, accent], i) => tileArtifact({
    slug: 'glance-' + kind, name, description: description + '. Compact 1×1 Live Tile.',
    tags: ['compact', kind, i < 2 ? 'clock' : i < 4 ? 'date' : 'weather'],
    dataKeys: i >= 4 ? ['location', 'weatherKey'] : kind === 'world' ? ['timezone', 'label'] : [],
    defaultData: kind === 'world' ? {timezone:'Europe/London'} : {}, bgDark: bg,
    html: '<div class="tile glance"><strong id="label"></strong><div id="value"></div><div id="graphic"></div><div id="note"></div></div>',
    extraCss: `
.glance{--accent:${accent};padding:6vmin 7vmin;display:flex;flex-direction:column;align-items:stretch;justify-content:space-between;gap:1vmin;font-variant-numeric:tabular-nums}
.glance>*{white-space:nowrap;overflow:hidden;text-overflow:ellipsis;line-height:1.1}
#label{font-size:7vmin;text-transform:uppercase;letter-spacing:.1em}
#value{font-size:24vmin;font-weight:600;letter-spacing:-.05em}
#note{font-size:7.4vmin;font-weight:500}
#graphic{color:var(--accent);display:flex;align-items:center;justify-content:space-between;gap:2vmin}
#graphic:empty,#value:empty{display:none}
#graphic svg{width:100%;height:24vmin;display:block}
#graphic .dial{height:64vmin}
#graphic span{flex:1;text-align:center;font-size:7vmin;line-height:13vmin}
#graphic .active{background:var(--accent);color:${bg};font-weight:700}
`,
    js: '(' + renderGlance.toString() + ')(' + JSON.stringify(kind) + ');',
  }));
}

function renderGlance(kind) {
  const graphic = document.getElementById('graphic');
  const value = document.getElementById('value');
  const fmt = (date, options) => date.toLocaleString('en-US', options);
  function draw(label, number, note, chart = '') {
    setText('label', label);
    setText('value', number);
    value.style.fontSize = Math.min(27, 137 / Math.max(1, String(number).length)) + 'vmin';
    setText('note', note);
    const noteEl = document.getElementById('note');
    noteEl.style.fontSize = Math.min(7.4, 145 / Math.max(1, note.length)) + 'vmin';
    if (graphic.source !== chart) {
      graphic.source = chart;
      graphic.innerHTML = chart; // Only locally generated geometry and numeric date parts.
    }
  }
  function paint() {
    const raw = window.HERMES_DATA || {};
    applyTheme(raw);
    const now = new Date();
    if (kind === 'analog') {
      const ticks = Array.from({ length: 60 }, (_, i) =>
        '<path transform="rotate(' + i * 6 + ')" d="M0 -47v' + (i % 5 ? 2 : 6) + '" stroke-width="' + (i % 5 ? 0.7 : 2) + '"/>').join('');
      const hands = [(now.getHours() + now.getMinutes() / 60) * 30, now.getMinutes() * 6, now.getSeconds() * 6]
        .map((a, i) => '<path transform="rotate(' + a + ')" d="M0 4V-' + [24, 36, 43][i] + '" stroke="' + (i === 2 ? 'currentColor' : 'white') + '" stroke-width="' + [4, 2.5, 1][i] + '"/>').join('');
      return draw('Local time', '', fmt(now, { weekday: 'long', day: 'numeric', month: 'short' }),
        '<svg class="dial" viewBox="-50 -50 100 100" stroke="currentColor" stroke-linecap="round">' + ticks + hands + '<circle r="2"/></svg>');
    }
    if (kind === 'world') {
      const timeZone = raw.timezone || 'Europe/London';
      try {
        return draw(raw.label || timeZone.split('/').pop().replace(/_/g, ' '),
          fmt(now, { timeZone, hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }),
          fmt(now, { timeZone, weekday: 'short', month: 'short', day: 'numeric' }));
      } catch { return draw('World clock', '—', 'Check time zone'); }
    }
    if (kind === 'calendar' || kind === 'week') {
      const day = (now.getDay() + 6) % 7;
      const strip = Array.from({ length: 7 }, (_, i) => {
        const d = new Date(now);
        d.setDate(d.getDate() + i);
        return '<span class="' + (i === (kind === 'week' ? day : 0) ? 'active' : '') + '">' +
          (kind === 'week' ? 'MTWTFSS'[i] : d.getDate()) + '</span>';
      }).join('');
      if (kind === 'calendar') return draw(fmt(now, { weekday: 'long' }), now.getDate(), fmt(now, { month: 'long', year: 'numeric' }), strip);
      const thu = new Date(Date.UTC(now.getFullYear(), now.getMonth(), now.getDate() + 3 - day));
      const week = Math.ceil(((thu - Date.UTC(thu.getUTCFullYear(), 0, 1)) / 86400000 + 1) / 7);
      return draw('Week ' + week, Math.floor((day * 24 + now.getHours()) / 1.68) + '%', 'Week elapsed', strip);
    }
    const forecast = raw.weatherKey ? raw[raw.weatherKey] : raw.weatherForecast;
    const w = forecast?.current;
    const hours = forecast?.hourly?.slice(0, 6);
    if (!w || !hours?.length) return draw('Forecast', '—', 'Awaiting weather');
    const city = w.location.split(',')[0];
    if (Date.now() - Date.parse(w.updatedAt) > 1500000) return draw(city, '—', 'Forecast delayed');
    if (kind === 'sun') {
      const event = w.solarEvents?.find(e => e.at > Date.now());
      if (!event) return draw(city, '—', 'No solar event');
      const mins = Math.ceil((event.at - Date.now()) / 60000);
      return draw(event.label + ' in', Math.floor(mins / 60) + 'h ' + mins % 60 + 'm', city + ' · ' + event.time);
    }
    if (kind === 'wind') {
      const dir = ['N','NE','E','SE','S','SW','W','NW'][Math.round(w.windDirection / 45) % 8];
      return draw('Wind ' + (dir || ''), w.windSpeed + ' ' + w.windUnit, 'Gusts ' + w.windGust + ' · ' + city);
    }
    const rain = kind === 'rain';
    const points = hours.map(h => rain ? h.precipProb : h.temp);
    const hi = Math.max(...points), lo = Math.min(...points);
    const chart = rain ? points.map((p, i) => {
      const height = Math.max(1, p * .24);
      return '<rect x="' + i * 17 + '" y="' + (25 - height) + '" width="13" height="' + height + '"/>';
    }).join('') : '<polyline fill="none" stroke="currentColor" stroke-width="2.5" points="' +
      points.map((p, i) => (i * 19 + 2) + ',' + (22 - (p - lo) * 18 / (hi - lo || 1))).join(' ') + '"/>';
    draw(rain ? 'Precip · 6h' : 'Temp · 6h', rain ? hi + '%' : points[0] + '° → ' + points[points.length - 1] + '°',
      city + (rain ? ' · peak' : ' · ' + w.unit), '<svg viewBox="0 0 100 26" fill="currentColor">' + chart + '</svg>');
  }
  paint();
  window.addEventListener('hermes:data', paint);
  setInterval(paint, kind === 'analog' ? 1000 : 15000);
}
