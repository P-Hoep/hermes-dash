// Client-side-only AsciiFin CRT Terminal UI aesthetic override module.
// Matches the AsciiFin / couch-tv / dumbtv / Kodi skin.asciiconsole design language:
// pitch-black phosphor canvas, sharp 1-2px terminal frames, JetBrains Mono / monospace
// typography, #00FF66 primary phosphor green, #00E5FF cyan accents, #FFB000 amber,
// glowing focus frames, inverted highlights, and toggleable CRT scanlines.

export const VALID_ASCII_THEMES = ['phosphor', 'matrix', 'amber', 'cyan', 'mono'];

export const ASCII_PALETTES = {
  phosphor: {
    label: 'Phosphor Green',
    canvas: '#030604',
    panel: '#08110b',
    surface: '#0d1b12',
    dialog: 'rgba(5, 11, 7, 0.96)',
    primary: '#00ff66',
    primarySoft: 'rgba(0, 255, 102, 0.14)',
    secondary: '#00e5ff',
    accent: '#ffb000',
    danger: '#ff5252',
    text: '#e6f7ec',
    dim: '#6ea882',
    faint: '#3e6b4f',
    ink: '#030604',
    border: '#1e402b',
    glow: 'rgba(0, 255, 102, 0.48)',
    glowSoft: 'rgba(0, 255, 102, 0.18)',
    scanline: 'rgba(0, 255, 102, 0.036)',
    chart: ['#00ff66', '#00e5ff', '#ffb000', '#7dff9b', '#ff5252', '#e6f7ec'],
  },
  matrix: {
    label: 'Matrix',
    canvas: '#020603',
    panel: '#061008',
    surface: '#0b1c0e',
    dialog: 'rgba(4, 10, 5, 0.96)',
    primary: '#00ff41',
    primarySoft: 'rgba(0, 255, 65, 0.14)',
    secondary: '#7dff9b',
    accent: '#39ff14',
    danger: '#ff5252',
    text: '#d6ffe0',
    dim: '#5a9a68',
    faint: '#2d5e39',
    ink: '#020603',
    border: '#1a4d26',
    glow: 'rgba(0, 255, 65, 0.48)',
    glowSoft: 'rgba(0, 255, 65, 0.18)',
    scanline: 'rgba(0, 255, 65, 0.04)',
    chart: ['#00ff41', '#7dff9b', '#39ff14', '#b8ffc9', '#ff5252', '#d6ffe0'],
  },
  amber: {
    label: 'Amber CRT',
    canvas: '#080500',
    panel: '#120c02',
    surface: '#1f1504',
    dialog: 'rgba(13, 8, 1, 0.96)',
    primary: '#ffb000',
    primarySoft: 'rgba(255, 176, 0, 0.15)',
    secondary: '#ffd670',
    accent: '#ff8800',
    danger: '#ff5252',
    text: '#fff0cc',
    dim: '#9e7b38',
    faint: '#664d1e',
    ink: '#080500',
    border: '#52390a',
    glow: 'rgba(255, 176, 0, 0.48)',
    glowSoft: 'rgba(255, 176, 0, 0.18)',
    scanline: 'rgba(255, 176, 0, 0.036)',
    chart: ['#ffb000', '#ffd670', '#ff8800', '#ffe8a8', '#ff5252', '#fff0cc'],
  },
  cyan: {
    label: 'Cyber Cyan',
    canvas: '#02070a',
    panel: '#061118',
    surface: '#0b1e2a',
    dialog: 'rgba(4, 13, 18, 0.96)',
    primary: '#00f0ff',
    primarySoft: 'rgba(0, 240, 255, 0.14)',
    secondary: '#7af6ff',
    accent: '#ff4fd8',
    danger: '#ff5252',
    text: '#e0faff',
    dim: '#5c9aa8',
    faint: '#2e5c6b',
    ink: '#02070a',
    border: '#164a5e',
    glow: 'rgba(0, 240, 255, 0.48)',
    glowSoft: 'rgba(0, 240, 255, 0.18)',
    scanline: 'rgba(0, 240, 255, 0.035)',
    chart: ['#00f0ff', '#ff4fd8', '#7af6ff', '#ffb000', '#ff5252', '#e0faff'],
  },
  mono: {
    label: 'Mono CRT',
    canvas: '#040404',
    panel: '#0d0d0d',
    surface: '#181818',
    dialog: 'rgba(8, 8, 8, 0.96)',
    primary: '#f2f2f2',
    primarySoft: 'rgba(242, 242, 242, 0.14)',
    secondary: '#c0c0c0',
    accent: '#ffffff',
    danger: '#ff5252',
    text: '#eaeaea',
    dim: '#888888',
    faint: '#555555',
    ink: '#040404',
    border: '#3d3d3d',
    glow: 'rgba(242, 242, 242, 0.36)',
    glowSoft: 'rgba(242, 242, 242, 0.14)',
    scanline: 'rgba(255, 255, 255, 0.032)',
    chart: ['#f2f2f2', '#c0c0c0', '#8f8f8f', '#ffffff', '#6e6e6e', '#eaeaea'],
  },
};

export function getAsciiPalette(themeKey) {
  return ASCII_PALETTES[themeKey] || ASCII_PALETTES.phosphor;
}

export function applyAsciiDocumentState(prefs) {
  const enabled = Boolean(prefs?.asciiUi);
  const themeKey = VALID_ASCII_THEMES.includes(prefs?.asciiTheme) ? prefs.asciiTheme : 'phosphor';
  const scanlines = prefs?.asciiScanlines !== false;
  const html = document.documentElement;
  const body = document.body;

  html.classList.toggle('ascii-ui', enabled);
  html.classList.toggle('ascii-scanlines', enabled && scanlines);
  if (enabled) {
    html.dataset.asciiTheme = themeKey;
  } else {
    delete html.dataset.asciiTheme;
  }
  if (body) {
    body.classList.toggle('ascii-ui', enabled);
    body.classList.toggle('ascii-scanlines', enabled && scanlines);
    if (enabled) body.dataset.asciiTheme = themeKey;
    else delete body.dataset.asciiTheme;
  }
  return { enabled, themeKey, scanlines, palette: getAsciiPalette(themeKey) };
}

// CSS injected into sandboxed HTML Live Tile iframes when AsciiFin CRT mode is active.
// Carefully restyles typography, panels, rows, pills, bars, glance/chart/MCP tiles while
// leaving <img>, <video>, <canvas>, and photo/map visuals intact and unobscured.
export function buildAsciiTileOverrideCss(enabled, themeKey = 'phosphor') {
  if (!enabled) return '';
  const p = getAsciiPalette(themeKey);
  return `
:root {
  --ascii-bg: ${p.canvas};
  --ascii-panel: ${p.panel};
  --ascii-surface: ${p.surface};
  --ascii-primary: ${p.primary};
  --ascii-primary-soft: ${p.primarySoft};
  --ascii-secondary: ${p.secondary};
  --ascii-accent: ${p.accent};
  --ascii-danger: ${p.danger};
  --ascii-text: ${p.text};
  --ascii-dim: ${p.dim};
  --ascii-faint: ${p.faint};
  --ascii-ink: ${p.ink};
  --ascii-border: ${p.border};
  --ascii-glow: ${p.glow};
  --hd-font: "JetBrains Mono", "Fira Code", "SF Mono", "Roboto Mono", ui-monospace, Menlo, Consolas, monospace;
  --bg-dark: ${p.panel};
  --bg-light: ${p.panel};
  --fg: ${p.text};
  --muted: ${p.dim};
  --chip: ${p.surface};
  --accent: ${p.primary};
}
html, body, body.day, body.night, body.day.neutral, body.night.neutral {
  background: ${p.panel} !important;
  color: ${p.text} !important;
  font-family: var(--hd-font) !important;
  letter-spacing: 0.02em;
}
button, input, select, textarea, code, pre {
  font-family: var(--hd-font) !important;
}
.face, body.day .face, body.night .face, body.day.neutral .face, body.night.neutral .face,
.mcpv-overlay, .glance, .plot, .quote, .js-calm {
  background: ${p.panel} !important;
  color: ${p.text} !important;
}
.js-spin {
  border-color: ${p.border} !important;
  border-top-color: ${p.primary} !important;
}
.face.back {
  background: ${p.canvas} !important;
}
.eyebrow, #label, #heading, #symbol {
  color: ${p.secondary} !important;
  text-transform: uppercase !important;
  letter-spacing: 0.08em !important;
  opacity: 1 !important;
}
.top > .eyebrow:first-child::before,
.glance #label::before,
.plot #heading::before,
.quote #symbol::before {
  content: "> ";
  color: ${p.primary};
}
.hero, #value, #price, .clk-hm {
  color: ${p.primary} !important;
  text-shadow: 0 0 14px ${p.glow} !important;
  letter-spacing: 0.01em !important;
}
.clk-sec, .clk-ampm {
  color: ${p.secondary} !important;
  opacity: 0.9 !important;
}
.big {
  color: ${p.text} !important;
}
.sub, #note, #stamp, #range, #legend {
  color: ${p.dim} !important;
}
.pill, .badge, .chip, .tag {
  border-radius: 2px !important;
  background: ${p.canvas} !important;
  border: 1px solid ${p.border} !important;
  color: ${p.primary} !important;
  text-transform: uppercase;
  letter-spacing: 0.06em;
}
.row, .sc-row, .card, .item, .vs-col, .vs-row, .tl-item, .ck-row, .pc-col, .aqi-stat, .gh-st, .mp-grid-hdr {
  border-radius: 2px !important;
  background: ${p.surface} !important;
  border: 1px solid ${p.border} !important;
  color: ${p.text} !important;
}
.mp-cell {
  border: 1px solid ${p.border} !important;
  background: ${p.bg} !important;
}
.mp-cttl, .mp-cell-ttl {
  color: ${p.primary} !important;
}
.mp-ctxt, .mp-cell-txt {
  color: ${p.text} !important;
}
.mp-pip.done, .mp-pip.active > i {
  background: ${p.primary} !important;
}
.pc-col.pros { border-top: 2px solid ${p.primary} !important; }
.pc-col.cons { border-top: 2px solid ${p.danger} !important; }
.pc-col.pros .pc-h, .ck-box, .tl-yr { color: ${p.primary} !important; }
.pc-col.cons .pc-h { color: ${p.danger} !important; }
.tl-list { border-left-color: ${p.border} !important; }
.tl-item::before, .at-bar { background: ${p.primary} !important; }
.ac-pre { color: ${p.primary} !important; text-shadow: 0 0 12px ${p.glow} !important; }
.ac-bar { color: ${p.secondary} !important; }
.row span:last-child {
  color: ${p.secondary};
}
.sc-num {
  color: ${p.primary} !important;
  text-shadow: 0 0 10px ${p.glow};
}
.clue-txt, .jclue {
  font-family: var(--hd-font) !important;
  color: ${p.text} !important;
  text-shadow: none !important;
}
.ans-txt, .jans, .qz-ans, .jk-punch {
  color: ${p.primary} !important;
  text-shadow: 0 0 12px ${p.glow} !important;
}
.val, .jval {
  color: ${p.accent} !important;
}
#spark polyline {
  stroke: ${p.primary} !important;
}
.plot svg path[stroke="#d1fff9"] {
  stroke: ${p.primary} !important;
}
.plot svg path[fill="#77ead54d"] {
  fill: ${p.primarySoft} !important;
}
.plot svg path[stroke="#ffffff40"] {
  stroke: ${p.border} !important;
}
.mcpv-ok { color: ${p.primary} !important; }
.mcpv-warn { color: ${p.accent} !important; }
.bar-track, .day-bar {
  border-radius: 0 !important;
  background: ${p.canvas} !important;
  border: 1px solid ${p.border} !important;
}
.bar-fill, .day-fill {
  border-radius: 0 !important;
  background: ${p.primary} !important;
  box-shadow: 0 0 8px ${p.glow};
}
.foot {
  color: ${p.dim} !important;
  opacity: 1 !important;
  text-transform: uppercase;
  letter-spacing: 0.05em;
}
.face > .foot, .mcpv-overlay > .foot {
  border-top: 1px solid ${p.border};
  padding-top: 4px;
}
.glance {
  --accent: ${p.primary} !important;
}
.glance #graphic {
  color: ${p.primary} !important;
}
.glance #graphic .active {
  background: ${p.primary} !important;
  color: ${p.ink} !important;
  box-shadow: 0 0 10px ${p.glow};
}
.photo-scrim {
  background: linear-gradient(to top, rgba(3, 6, 4, 0.92), rgba(3, 6, 4, 0.34) 55%, rgba(3, 6, 4, 0.14)) !important;
}
.photo-fg .big, .photo-fg .hero {
  color: ${p.primary} !important;
  text-shadow: 0 0 12px ${p.glow}, 0 2px 6px rgba(0, 0, 0, 0.9) !important;
}
.photo-fg .sub, .photo-fg .foot {
  color: ${p.text} !important;
  border-top-color: ${p.border};
}
table {
  border-collapse: collapse;
}
th {
  color: ${p.secondary} !important;
  border-bottom: 1px solid ${p.border} !important;
  text-transform: uppercase;
}
td {
  border-bottom: 1px solid ${p.border} !important;
  color: ${p.text} !important;
}
blockquote {
  border-left: 3px solid ${p.primary} !important;
  background: ${p.surface} !important;
  padding-left: 10px;
}
hr {
  border: 0;
  border-top: 1px solid ${p.border} !important;
}
`;
}
