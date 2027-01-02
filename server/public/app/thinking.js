// Shared by the settings editor and server. Numeric controls are [label,min,max,step,default].
export const palettes = {
  theme: null, original: null,
  lagoon: ['#052138','#008eac','#41f4cf','#e4fffb'],
  ember: ['#240c21','#d62d62','#ff892e','#fff0ac'],
  orchid: ['#170f37','#8056fc','#ff75cf','#fff0ff'],
  ink: ['#f9f2e5','#b34a36','#1d6267','#13263b'],
  graphite: ['#101218','#515660','#afb6bf','#ffffff'],
  custom: ['#080b14','#0078d4','#00b7c3','#f8fafc'],
};
export const options = {
  'live-cellular-automata': { cells:['Cells across',20,96,4,56], trail:['Trail length',0,90,5,65] },
  'live-psychedelic-pixel': { mode:['Pattern','plasma','tunnel','kaleidoscope','lava'], bands:['Color bands',4,32,2,12] },
  'thinking-night-drive': { lanes:['Grid spacing',60,220,10,150], sun:['Sun size',70,190,10,160] },
  'thinking-crane-valley': { flock:['Birds',0,24,1,13], sun:['Sun size',50,180,10,110] },
  'thinking-moon-jellies': { count:['Jellies',1,4,1,4], tentacles:['Tentacle pairs',4,16,1,12] },
  'thinking-event-horizon': { tilt:['Tilt °',-60,60,5,-15], disk:['Disk thickness',2,16,1,5] },
  'thinking-prism-knot': { strands:['Strands',32,160,16,128], twists:['Twists',1,9,1,5] },
  'thinking-synapse': { layers:['Layers',3,12,1,7], nodes:['Nodes per layer',3,10,1,6] },
  'thinking-edge-runner': { width:['Stroke',3,24,1,9], length:['Trail %',10,90,5,45] },
  'thinking-flat-trace': { width:['Stroke',2,36,2,14], length:['Trail %',4,96,4,28] },
  'thinking-chromatic-tide': { waves:['Waves',3,10,1,8], amplitude:['Wave height',10,150,10,80] },
  'thinking-warp-flight': { count:['Stars',100,1400,50,550], size:['Star size',1,8,1,3], streak:['Trail length',0,30,1,0], drift:['Drift %',0,20,1,3] },
  'thinking-pixel-julia': { pixel:['Pixel size',4,18,1,7], depth:['Iterations',12,60,2,38] },
  'thinking-switchboard': { size:['Block size',60,200,10,120], width:['Band width %',10,75,5,30] },
  'thinking-regatta': { scale:['Sail size %',50,130,10,100], amplitude:['Wave height',2,28,2,14] },
  'thinking-paper-tunnel': { sides:['Sides',3,12,1,6], twist:['Twist °',-30,30,1,11] },
};
export const speed = ['Speed %', 25, 250, 25, 100];
export function cleanOptions(slug, raw) {
  const result = {};
  if (!Object.prototype.hasOwnProperty.call(options, slug) || !raw || typeof raw !== 'object') return result;
  for (const [key, [,min,max,step]] of Object.entries({speed,...options[slug]})) {
    const value = raw[key];
    if (typeof min === 'string') {
      if (options[slug][key].slice(1).includes(value)) result[key] = value;
    } else if (Number.isFinite(value)) {
      result[key] = Math.min(max,Math.max(min,min+Math.round((value-min)/step)*step));
    }
  }
  if (typeof raw.scheme === 'string' && Object.prototype.hasOwnProperty.call(palettes,raw.scheme)) result.scheme = raw.scheme;
  if (Array.isArray(raw.colors) && raw.colors.length === 4 && raw.colors.every(v=>typeof v === 'string' && /^#[a-f0-9]{6}$/i.test(v))) result.colors = raw.colors;
  return result;
}

// Serialized into each thinking iframe. Compute the ramp once per configuration.
export function colorRamp(data, palettes) {
  const tune = data?.tuning || {};
  const scheme = tune.scheme || (data?.tuning ? 'theme' : 'original');
  const theme = data?.__theme || {};
  const colors = scheme === 'theme' ? theme.animationColors : scheme === 'custom' ? (tune.colors || palettes.custom) : palettes[scheme];
  if (!Array.isArray(colors) || colors.length !== 4 || !colors.every(x=>/^#[0-9a-f]{6}$/i.test(x))) return null;
  const rgb = colors.map(x => x.slice(1).match(/../g).map(y=>parseInt(y,16)));
  const ramp = Array.from({length:256}, (_,i)=>{
    const v = i/85, j = Math.min(2,Math.floor(v));
    return '#' + rgb[j].map((x,k)=>Math.round(x+(rgb[j+1][k]-x)*(v-j)).toString(16).padStart(2,'0')).join('');
  });
  const cache = new Map();
  return { colors, ramp, light: rgb[0].reduce((a,b)=>a+b)>382, map(hex) {
    if (typeof hex !== 'string' || hex[0] !== '#') return hex;
    if (!cache.has(hex)) {
      const n=parseInt(hex.slice(1,7),16), r=n>>16,g=(n>>8)&255,b=n&255;
      const value=Math.round(.3*r+.46*g+.24*b);
      cache.set(hex,ramp[value<23?0:value]+hex.slice(7));
    }
    return cache.get(hex);
  }};
}

// Native vector Switchboard for the splash and loaders. A WebView can present
// a newly mounted iframe before its canvas has painted, especially in a grid.
// Build the complete opaque picture synchronously, with no embedded tile code.
export function switchboard(data) {
  const ns = 'http://www.w3.org/2000/svg';
  const tune = cleanOptions('thinking-switchboard', data.tuning);
  const tones = colorRamp({...data,tuning:tune}, palettes);
  const ink = hex => tones ? tones.map(hex) : hex;
  const size = tune.size || 120;
  const quarter = 100 / ((tune.speed || 100) * .72);
  const svg = document.createElementNS(ns,'svg');
  svg.setAttribute('viewBox','0 0 1067 600');
  svg.setAttribute('preserveAspectRatio','xMidYMid slice');
  svg.setAttribute('fill','none');
  svg.setAttribute('stroke-width',size*(tune.width || 30)/100);
  svg.style.backgroundColor = ink('#102736');
  const radius = size/2;
  const arcs = 'M0 '+radius+' A'+radius+' '+radius+' 0 0 0 '+radius+' 0 M'+size+' '+radius+
    ' A'+radius+' '+radius+' 0 0 0 '+radius+' '+size;
  const colors = ['#ff6945','#ffca51','#71e2ca'].map(ink);
  for (let y=0,j=0; y<600; y+=size,j++) {
    for (let x=0,i=0; x<1067; x+=size,i++) {
      const group = document.createElementNS(ns,'g');
      group.setAttribute('transform','translate('+x+' '+y+')');
      const path = document.createElementNS(ns,'path');
      path.setAttribute('d',arcs);
      path.setAttribute('stroke',colors[(i+j)%3]);
      const turn = document.createElementNS(ns,'animateTransform');
      turn.setAttribute('attributeName','transform');
      turn.setAttribute('type','rotate');
      turn.setAttribute('repeatCount','indefinite');
      turn.setAttribute('dur',2*quarter+'s');
      const phase = ((i+j)*.16+(i*7+j*11+i*j)%3)%2;
      turn.setAttribute('begin',-phase*quarter+'s');
      turn.setAttribute('keyTimes','0;.1923;.5;.6923;1');
      turn.setAttribute('calcMode','spline');
      turn.setAttribute('keySplines','.33 0 .67 1;0 0 1 1;.33 0 .67 1;0 0 1 1');
      turn.setAttribute('values',[0,90,90,180,180].map(a=>[a,radius,radius].join(' ')).join(';'));
      path.appendChild(turn);
      group.appendChild(path);
      svg.appendChild(group);
    }
  }
  return svg;
}
