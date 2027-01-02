const designs = [
  ['line', 'Line chart', 'Trends over time, temperatures, history or performance', '#073e70'],
  ['bar', 'Bar chart', 'Compare positive or negative amounts across categories', '#42317f'],
  ['donut', 'Donut chart', 'Parts of a whole, shares and allocations. Nonnegative values only', '#153950'],
  ['area', 'Area chart', 'Volume, usage or activity over time with a filled baseline', '#09545c'],
];

export function buildCharts(tileArtifact) {
  const charts = designs.map(([kind, name, use, bgDark]) => tileArtifact({
    slug: 'chart-' + kind, name, bgDark, tags: ['chart', kind, 'data', 'graph', 'statistics'],
    description: use + '. Pass title, labels and numeric values (2–12 points), optional unit. Use sourced data.',
    dataKeys: ['title', 'labels', 'values', 'unit'], defaultData: {},
    html: '<div class="tile plot"><strong id="heading"></strong><div id="graph"></div><div id="legend"></div></div>',
    extraCss: `
.plot{display:flex;flex-direction:column;padding:5vmin 6vmin;gap:3vmin;font-variant-numeric:tabular-nums}
#heading{font-size:8vmin;overflow:hidden;white-space:nowrap;text-overflow:ellipsis}
#graph{flex:1;min-height:0;display:flex;align-items:center;justify-content:center}
#graph svg{width:100%;height:100%;overflow:visible}
#legend{display:flex;gap:2vmin 5vmin;flex-wrap:wrap;justify-content:space-between;font-size:6vmin;line-height:1.2}
#legend span{white-space:nowrap;overflow:hidden;text-overflow:ellipsis;max-width:100%}
#legend i{display:inline-block;width:1em;height:.75em;margin-right:.4em;border-radius:2px}`,
    js: '(' + drawChart.toString() + ')(' + JSON.stringify(kind) + ');',
  }));
  charts.push(tileArtifact({
    slug: 'auto-stock-tile', name: 'Stock quote', bgDark: '#102942',
    description: 'US stock price, daily percentage change, session range and quote time from Finnhub. Pass one ticker as symbol, e.g. AAPL. Repeat for a watchlist.',
    tags: ['stock', 'shares', 'equities', 'price', 'finance', 'market', 'ticker', 'Finnhub'],
    dataKeys: ['symbol'], defaultData: {},
    html: '<div class="tile quote"><strong id="symbol"></strong><b id="price"></b><span id="change"></span><div id="range"></div><div id="stamp"></div></div>',
    extraCss: '.quote{padding:6vmin;display:flex;flex-direction:column;justify-content:space-between;font-size:7vmin;font-variant-numeric:tabular-nums}#symbol{letter-spacing:.08em}#price{font-size:17vmin;letter-spacing:-.04em}#change{font-size:11vmin;font-weight:650}#stamp{font-size:5.7vmin;opacity:.8}',
    js: `
function paint(d) {
  applyTheme(d);
  if (!Number.isFinite(d.price)) throw new Error('No quote');
  setText('symbol',d.symbol+' · USD');
  setText('price','$'+d.price.toFixed(2));
  setText('change',(d.percent>0?'+':'')+d.percent.toFixed(2)+'%');
  document.getElementById('change').style.color=d.percent<0?'#ff9eaa':'#71f2c4';
  setText('range','Low '+d.low.toFixed(2)+'   ·   High '+d.high.toFixed(2));
  setText('stamp','Finnhub · '+new Date(d.asOf).toLocaleString([], {month:'short',day:'numeric',hour:'numeric',minute:'2-digit'}));
}
paint(window.HERMES_DATA);
window.addEventListener('hermes:data',e=>paint(e.detail));`,
  }));
  return charts;
}

function drawChart(kind) {
  const colors = ['#64f4e2','#ffbf64','#bbabff','#fd8ba6','#74beff','#cef279','#ff9467','#e58dff','#42c9ba','#ffe793','#8e9fff','#ffaecd'];
  let page = 0, data;
  function legend() {
    const box = document.getElementById('legend');
    box.replaceChildren();
    const start = page * 3;
    data.values.slice(start, start + 3).forEach((n, j) => {
      const i = start + j, span = document.createElement('span'), mark = document.createElement('i');
      mark.style.background = colors[i];
      span.append(mark, String(data.labels[i]) + ' ' + n.toLocaleString() + (data.unit || ''));
      box.appendChild(span);
    });
  }
  function paint(d) {
    applyTheme(d);
    const v = d.values;
    if (!Array.isArray(v) || v.length < 2 || !v.every(Number.isFinite) || d.labels?.length !== v.length) throw new Error('Invalid chart data');
    data = d;
    setText('heading', d.title || 'Chart');
    const graph = document.getElementById('graph');
    const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    function add(tag, attrs) {
      const el = document.createElementNS(svg.namespaceURI, tag);
      for (const [k, value] of Object.entries(attrs)) el.setAttribute(k, value);
      svg.appendChild(el);
    }
    const sum = v.reduce((a,b)=>a+b,0);
    if (kind === 'donut') {
      if (sum <= 0 || v.some(x=>x<0)) throw new Error('Invalid proportions');
      svg.setAttribute('viewBox','-52 -52 104 104');
      let offset = 0;
      v.forEach((n,i)=>{
        const pct = n / sum * 100;
        add('circle',{ r:39, pathLength:100, fill:'none', stroke:colors[i], 'stroke-width':20,
          'stroke-dasharray':pct+' '+(100-pct), 'stroke-dashoffset':-offset, transform:'rotate(-90)' });
        offset += pct;
      });
    } else {
      svg.setAttribute('viewBox','0 0 240 100');
      svg.setAttribute('preserveAspectRatio','none');
      const min = Math.min(...v,0), max = Math.max(...v,0), step = 240/v.length;
      const y = n => 94 - 88*(n-min)/(max-min||1);
      const points = v.map((n,i)=>[(i+.5)*step,y(n)]);
      for(const h of [6,50,94,y(0)]) add('path',{d:'M0 '+h+'h240',stroke:'#ffffff40'});
      if (kind !== 'bar') {
        const line = 'M'+points.join(' L');
        if (kind === 'area') add('path',{d:line+' V'+y(0)+' H'+points[0][0]+' Z',fill:'#77ead54d'});
        add('path',{d:line,stroke:'#d1fff9','stroke-width':3,fill:'none'});
      }
      points.forEach(([x,h],i)=>{
        if(kind==='bar') add('rect',{x:x-step*.34,y:Math.min(h,y(0)),width:step*.68,height:Math.max(.6,Math.abs(h-y(0))),fill:colors[i]});
        else add('circle',{cx:x,cy:h,r:4,fill:colors[i]});
      });
    }
    graph.replaceChildren(svg);
    page %= Math.ceil(v.length/3);
    legend();
  }
  paint(window.HERMES_DATA);
  window.addEventListener('hermes:data',e=>paint(e.detail));
  setInterval(()=>{ if(data.values.length>3){ page=(page+1)%Math.ceil(data.values.length/3);legend(); } },4500);
}
