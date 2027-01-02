// Hermes Display — Per-Client Cinematic & Retro LUT Filter Engine (100% client-side!)
// Uses hardware-accelerated inline SVG <feColorMatrix> + 1D <feComponentTransfer>
// tone curves (S-curves, split-toning, film stocks, duotones, channel-swaps)
// with smooth 0–100% intensity blending between Identity and target LUT.

const IDENTITY_MATRIX = [
  1, 0, 0, 0, 0,
  0, 1, 0, 0, 0,
  0, 0, 1, 0, 0,
  0, 0, 0, 1, 0,
];

const CURVE_STEPS = 17; // 0, 1/16, 2/16 ... 1

function sampleCurve(fn) {
  const out = [];
  for (let i = 0; i < CURVE_STEPS; i++) {
    const x = i / (CURVE_STEPS - 1);
    const y = Math.max(0, Math.min(1, fn(x)));
    out.push(Number(y.toFixed(4)));
  }
  return out;
}

const IDENTITY_CURVE = sampleCurve((x) => x);

// Smooth S-curve helper: strength > 0 adds contrast, < 0 softens
function sCurve(x, strength = 0.25, lift = 0, gain = 1) {
  const c = x + strength * Math.sin(Math.PI * 2 * x) * -0.14;
  return lift + c * (gain - lift);
}

// Quantized palette curve for multi-shade retro displays (e.g. Game Boy DMG)
function quantizedChannel(values) {
  return sampleCurve((x) => {
    const idx = Math.min(values.length - 1, Math.floor(x * values.length));
    return values[idx];
  });
}

// Luminance-to-RGB matrix helper (for monochrome / duotone / retro LCD LUTs)
function lumaMatrix(wr = 0.299, wg = 0.587, wb = 0.114) {
  return [
    wr, wg, wb, 0, 0,
    wr, wg, wb, 0, 0,
    wr, wg, wb, 0, 0,
    0, 0, 0, 1, 0,
  ];
}

export const LUT_PRESETS = {
  none: {
    id: 'none',
    label: 'Off (Natural)',
    group: 'none',
    swatch: 'linear-gradient(135deg,#334155,#0f172a)',
    description: 'No LUT color grading applied.',
    matrix: IDENTITY_MATRIX,
    curves: null,
  },
  'teal-orange': {
    id: 'teal-orange',
    label: 'Teal & Orange',
    group: 'cinema',
    swatch: 'linear-gradient(135deg,#0891b2 0%,#0f766e 45%,#f97316 100%)',
    description: 'Blockbuster cinema split-tone: cool teal shadows, warm amber highlights.',
    matrix: [
      1.16, -0.06, -0.08, 0, 0.01,
      -0.02, 1.03, 0.04, 0, 0.005,
      -0.14, 0.08, 1.12, 0, 0.025,
      0, 0, 0, 1, 0,
    ],
    curves: {
      r: sampleCurve((x) => sCurve(x, 0.32, 0.01, 1.02) + 0.04 * x * x),
      g: sampleCurve((x) => sCurve(x, 0.22, 0.02, 0.99)),
      b: sampleCurve((x) => sCurve(x, 0.20, 0.06, 0.90) - 0.05 * x * x),
    },
  },
  'kodak-portra': {
    id: 'kodak-portra',
    label: 'Kodak Portra',
    group: 'film',
    swatch: 'linear-gradient(135deg,#d6a87c 0%,#f5d0a9 52%,#7ca6b8 100%)',
    description: 'Warm editorial 35mm film: lifted blacks, golden skin tones, pastel roll-off.',
    matrix: [
      1.06, 0.04, -0.04, 0, 0.025,
      0.01, 1.01, -0.01, 0, 0.02,
      -0.04, 0.02, 0.94, 0, 0.03,
      0, 0, 0, 1, 0,
    ],
    curves: {
      r: sampleCurve((x) => 0.04 + 0.94 * Math.pow(x, 0.95)),
      g: sampleCurve((x) => 0.035 + 0.93 * Math.pow(x, 0.98)),
      b: sampleCurve((x) => 0.05 + 0.87 * Math.pow(x, 1.03)),
    },
  },
  'fuji-velvia': {
    id: 'fuji-velvia',
    label: 'Fuji Velvia',
    group: 'film',
    swatch: 'linear-gradient(135deg,#059669 0%,#2563eb 52%,#db2777 100%)',
    description: 'Vivid landscape slide film: rich emerald greens, deep blues, crisp punch.',
    matrix: [
      1.26, -0.14, -0.10, 0, -0.01,
      -0.10, 1.28, -0.12, 0, -0.01,
      -0.08, -0.10, 1.26, 0, 0.00,
      0, 0, 0, 1, 0,
    ],
    curves: {
      r: sampleCurve((x) => sCurve(x, 0.42, 0.0, 1.0)),
      g: sampleCurve((x) => sCurve(x, 0.40, 0.0, 1.0)),
      b: sampleCurve((x) => sCurve(x, 0.36, 0.01, 1.0)),
    },
  },
  'cinestill-800t': {
    id: 'cinestill-800t',
    label: 'CineStill 800T',
    group: 'film',
    swatch: 'linear-gradient(135deg,#0e7490 0%,#1e3a5f 50%,#ef4444 100%)',
    description: 'Tungsten night cinema stock: cool cyan shadows with warm red-amber highlights.',
    matrix: [
      1.08, -0.04, -0.06, 0, 0.005,
      -0.04, 1.04, 0.06, 0, 0.015,
      -0.06, 0.08, 1.12, 0, 0.035,
      0, 0, 0, 1, 0,
    ],
    curves: {
      r: sampleCurve((x) => sCurve(x, 0.30, 0.01, 1.0) + 0.09 * Math.pow(x, 2.4)),
      g: sampleCurve((x) => sCurve(x, 0.26, 0.025, 0.97)),
      b: sampleCurve((x) => sCurve(x, 0.22, 0.065, 0.94) - 0.04 * Math.pow(x, 2.0)),
    },
  },
  'blade-runner': {
    id: 'blade-runner',
    label: 'Neon Noir',
    group: 'cinema',
    swatch: 'linear-gradient(135deg,#0f172a 0%,#06b6d4 50%,#f43f5e 100%)',
    description: 'Cyberpunk rain-slicked cinema: deep indigo shadows, electric cyan & amber/rose.',
    matrix: [
      1.20, -0.10, 0.05, 0, -0.02,
      -0.06, 1.08, 0.12, 0, -0.01,
      0.06, 0.10, 1.20, 0, 0.02,
      0, 0, 0, 1, 0,
    ],
    curves: {
      r: sampleCurve((x) => sCurve(x, 0.45, 0.0, 1.0) + 0.06 * Math.pow(x, 2.2)),
      g: sampleCurve((x) => sCurve(x, 0.38, 0.01, 0.98)),
      b: sampleCurve((x) => sCurve(x, 0.30, 0.06, 1.02)),
    },
  },
  'noir-silver': {
    id: 'noir-silver',
    label: 'Silver Noir',
    group: 'cinema',
    swatch: 'linear-gradient(135deg,#020617 0%,#64748b 52%,#f8fafc 100%)',
    description: '1940s high-contrast silver-gelatin black & white with dramatic sky weight.',
    matrix: lumaMatrix(0.42, 0.46, 0.12),
    curves: {
      r: sampleCurve((x) => sCurve(x, 0.62, 0.0, 1.0)),
      g: sampleCurve((x) => sCurve(x, 0.62, 0.0, 1.0)),
      b: sampleCurve((x) => sCurve(x, 0.60, 0.015, 1.0)),
    },
  },
  'bleach-bypass': {
    id: 'bleach-bypass',
    label: 'Bleach Bypass',
    group: 'cinema',
    swatch: 'linear-gradient(135deg,#1e293b 0%,#94a3b8 55%,#cbd5e1 100%)',
    description: 'Gritty silver-retention film process: muted steel color and punchy contrast.',
    matrix: [
      0.66, 0.30, 0.10, 0, -0.02,
      0.22, 0.68, 0.14, 0, -0.015,
      0.20, 0.28, 0.60, 0, 0.00,
      0, 0, 0, 1, 0,
    ],
    curves: {
      r: sampleCurve((x) => sCurve(x, 0.56, 0.0, 1.0)),
      g: sampleCurve((x) => sCurve(x, 0.56, 0.0, 1.0)),
      b: sampleCurve((x) => sCurve(x, 0.52, 0.01, 0.99)),
    },
  },
  'kodachrome-64': {
    id: 'kodachrome-64',
    label: 'Kodachrome 64',
    group: 'film',
    swatch: 'linear-gradient(135deg,#991b1b 0%,#d97706 52%,#fde68a 100%)',
    description: 'Classic 1970s archival slide film: rich crimson/gold warmth and deep shadows.',
    matrix: [
      1.18, 0.04, -0.10, 0, 0.01,
      -0.02, 1.06, -0.06, 0, 0.00,
      -0.10, -0.04, 0.96, 0, -0.01,
      0, 0, 0, 1, 0,
    ],
    curves: {
      r: sampleCurve((x) => sCurve(x, 0.36, 0.01, 1.01)),
      g: sampleCurve((x) => sCurve(x, 0.34, 0.005, 0.98)),
      b: sampleCurve((x) => sCurve(x, 0.30, 0.02, 0.90)),
    },
  },
  'gameboy-dmg': {
    id: 'gameboy-dmg',
    label: 'Game Boy DMG',
    group: 'retro',
    swatch: 'linear-gradient(135deg,#0f380f 0%,#306230 35%,#8bac0f 70%,#9bbc0f 100%)',
    description: 'Authentic 4-shade olive Dot Matrix LCD palette.',
    matrix: lumaMatrix(0.299, 0.587, 0.114),
    curves: {
      r: quantizedChannel([0.059, 0.188, 0.545, 0.608]),
      g: quantizedChannel([0.220, 0.384, 0.675, 0.737]),
      b: quantizedChannel([0.059, 0.188, 0.059, 0.059]),
    },
  },
  vaporwave: {
    id: 'vaporwave',
    label: 'Synthwave 84',
    group: 'retro',
    swatch: 'linear-gradient(135deg,#3b0764 0%,#ec4899 52%,#22d3ee 100%)',
    description: 'Retro 80s duotone: deep violet shadows into electric pink and cyan.',
    matrix: [
      1.12, -0.10, 0.22, 0, 0.03,
      -0.08, 0.86, 0.24, 0, -0.02,
      0.24, 0.06, 1.18, 0, 0.08,
      0, 0, 0, 1, 0,
    ],
    curves: {
      r: sampleCurve((x) => 0.10 + 0.90 * Math.pow(x, 0.92)),
      g: sampleCurve((x) => 0.02 + 0.88 * Math.pow(x, 1.15)),
      b: sampleCurve((x) => 0.18 + 0.82 * Math.pow(x, 0.88)),
    },
  },
  'infrared-aero': {
    id: 'infrared-aero',
    label: 'Aerochrome IR',
    group: 'stylized',
    swatch: 'linear-gradient(135deg,#1d4ed8 0%,#e11d48 52%,#fda4af 100%)',
    description: 'Surreal Kodak Aerochrome false-color infrared: foliage & cyans turn vivid crimson.',
    matrix: [
      0.25, 0.95, -0.12, 0, 0.02,
      0.65, 0.12, 0.20, 0, -0.02,
      -0.05, 0.22, 0.92, 0, 0.01,
      0, 0, 0, 1, 0,
    ],
    curves: {
      r: sampleCurve((x) => sCurve(x, 0.34, 0.0, 1.0)),
      g: sampleCurve((x) => sCurve(x, 0.30, 0.0, 0.96)),
      b: sampleCurve((x) => sCurve(x, 0.32, 0.02, 1.0)),
    },
  },
  'e-ink-paper': {
    id: 'e-ink-paper',
    label: 'Warm E-Ink',
    group: 'stylized',
    swatch: 'linear-gradient(135deg,#292524 0%,#a8a29e 52%,#f5f0e6 100%)',
    description: 'Low-glare warm paper & ink tone curve designed for late-night reading.',
    matrix: [
      0.44, 0.46, 0.12, 0, 0.02,
      0.34, 0.52, 0.12, 0, 0.015,
      0.24, 0.38, 0.30, 0, 0.005,
      0, 0, 0, 1, 0,
    ],
    curves: {
      r: sampleCurve((x) => 0.06 + 0.88 * Math.pow(x, 0.96)),
      g: sampleCurve((x) => 0.055 + 0.85 * Math.pow(x, 0.98)),
      b: sampleCurve((x) => 0.045 + 0.78 * Math.pow(x, 1.02)),
    },
  },
};

export const VALID_LUT_FILTERS = Object.keys(LUT_PRESETS);

export function clampLutIntensity(val) {
  const n = Number(val);
  if (!Number.isFinite(n)) return 100;
  return Math.max(0, Math.min(100, Math.round(n)));
}

export function interpolateMatrix(target, alpha) {
  const a = Math.max(0, Math.min(1, Number(alpha)));
  return IDENTITY_MATRIX.map((idVal, i) => Number((idVal + (target[i] - idVal) * a).toFixed(4)));
}

export function interpolateCurve(targetCurve, alpha) {
  const a = Math.max(0, Math.min(1, Number(alpha)));
  const src = Array.isArray(targetCurve) && targetCurve.length === CURVE_STEPS ? targetCurve : IDENTITY_CURVE;
  return IDENTITY_CURVE.map((idVal, i) => Number((idVal + (src[i] - idVal) * a).toFixed(4)));
}

export function buildLutFilterMarkup(lutId, intensity = 100, filterId = 'hd-lut-active') {
  const preset = LUT_PRESETS[lutId];
  const pct = clampLutIntensity(intensity);
  if (!preset || preset.id === 'none' || pct <= 0) return null;

  const alpha = pct / 100;
  const mat = interpolateMatrix(preset.matrix, alpha).join(' ');
  const rVals = preset.curves ? interpolateCurve(preset.curves.r, alpha).join(' ') : null;
  const gVals = preset.curves ? interpolateCurve(preset.curves.g, alpha).join(' ') : null;
  const bVals = preset.curves ? interpolateCurve(preset.curves.b, alpha).join(' ') : null;

  const transfer = rVals
    ? `<feComponentTransfer color-interpolation-filters="sRGB"><feFuncR type="table" tableValues="${rVals}"/><feFuncG type="table" tableValues="${gVals}"/><feFuncB type="table" tableValues="${bVals}"/></feComponentTransfer>`
    : '';

  return `<filter id="${filterId}" color-interpolation-filters="sRGB"><feColorMatrix type="matrix" values="${mat}"/>${transfer}</filter>`;
}

export function buildLutFilterUrl(lutId, intensity = 100) {
  const markup = buildLutFilterMarkup(lutId, intensity, 'lut');
  if (!markup) return '';
  const svg = `<svg xmlns="http://www.w3.org/2000/svg">${markup}</svg>`;
  return `url("data:image/svg+xml,${encodeURIComponent(svg)}#lut")`;
}

export function applyLutFilterState(prefs, doc = typeof document !== 'undefined' ? document : null) {
  const id = prefs && VALID_LUT_FILTERS.includes(prefs.lutFilter) ? prefs.lutFilter : 'none';
  const intensity = clampLutIntensity(prefs?.lutIntensity ?? 100);
  const active = id !== 'none' && intensity > 0;
  const preset = LUT_PRESETS[id] || LUT_PRESETS.none;

  if (!doc) return { id, intensity, active, preset };

  const html = doc.documentElement;
  if (html) {
    html.classList.toggle('lut-active', active);
    if (active) {
      html.setAttribute('data-lut', id);
      html.setAttribute('data-lut-intensity', String(intensity));
    } else {
      html.removeAttribute('data-lut');
      html.removeAttribute('data-lut-intensity');
    }
  }

  let layer = doc.getElementById('local-lut-layer');
  if (!active) {
    if (layer) layer.remove();
    return { id: 'none', intensity, active: false, preset: LUT_PRESETS.none, cssFilter: '' };
  }

  // Apply the self-contained SVG LUT via a pointer-events:none backdrop-filter overlay
  // inside #app-root (z-index: 67, just beneath the dimmer at 68 and modals at 100).
  // Unlike element filter: url(), backdrop-filter composites cleanly over sandboxed
  // out-of-process tile iframes while keeping Settings/Ask modals and status controls crisp.
  if (!layer) {
    layer = doc.createElement('div');
    layer.id = 'local-lut-layer';
    layer.className = 'local-lut-layer';
    layer.setAttribute('aria-hidden', 'true');
    layer.style.cssText = 'position:fixed;inset:0;z-index:67;pointer-events:none;';
    const appRoot = doc.getElementById('app-root') || doc.body || doc.documentElement;
    const dimLayer = doc.getElementById('local-dim-layer');
    if (dimLayer && dimLayer.parentNode === appRoot) {
      appRoot.insertBefore(layer, dimLayer);
    } else {
      appRoot.appendChild(layer);
    }
  }

  const cssFilter = buildLutFilterUrl(id, intensity);
  layer.style.backdropFilter = cssFilter;
  layer.style.webkitBackdropFilter = cssFilter;
  return { id, intensity, active: true, preset, cssFilter };
}
