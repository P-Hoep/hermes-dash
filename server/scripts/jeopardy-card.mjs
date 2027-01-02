// Both the live library and hand-authored boards use the same reveal rules.
export const jeopardyCard = {
  extraCss: `
    .jval{color:#fde047;font-weight:900;letter-spacing:.04em}
    .jclue{font:700 clamp(11px,8.2vmin,28px)/1.26 Georgia,serif;text-transform:uppercase;letter-spacing:.02em;text-shadow:0 2px 6px #0008}
    .jclue.med{font-size:clamp(10px,6.6vmin,22px)}
    .jclue.sm{font-size:clamp(10px,5.4vmin,18px)}
    .jans{color:#fde047;font-weight:900;font-size:clamp(14px,12vmin,42px);line-height:1.15}
    .jans.med{font-size:clamp(12px,8.5vmin,30px)}
    .jans.sm{font-size:clamp(11px,6.6vmin,22px)}
    .jclue,.jans{overflow-wrap:anywhere;text-align:center}
    .face.back{background:linear-gradient(135deg,#04088a,#030552)}
    #idx:empty{display:none}
  `,
  html: `<div class="tile"><div class="flip" id="flip">
    <div class="face">
      <div class="top"><span class="eyebrow jval" id="val"></span><span class="eyebrow" id="idx"></span></div>
      <div class="mid" style="justify-content:center"><div class="jclue" id="clue"></div></div>
    </div>
    <div class="face back">
      <div class="top"><span class="eyebrow" id="cat2"></span></div>
      <div class="mid" style="justify-content:center"><div class="jans" id="ans"></div></div>
    </div>
  </div></div>`,
  js: `
let clues = [], pos = 0, revealed = false, timer, lastSig;
function fit(id, base, text) {
  const el = document.getElementById(id);
  el.textContent = text;
  el.className = base + (text.length > 130 ? ' sm' : text.length > 65 ? ' med' : '');
}
function paint() {
  const c = clues[pos];
  document.getElementById('flip').classList.toggle('flipped', revealed);
  setText('val', c ? (c.dailyDouble ? 'Daily Double' : c.value) : '');
  setText('idx', clues.length > 1 ? (pos + 1) + ' / ' + clues.length : '');
  fit('clue', 'jclue', c ? c.clue : 'Waiting for a clue…');
  setText('cat2', revealed ? c.category : '');
  fit('ans', 'jans', revealed ? c.answer : '');
}
function schedule() {
  const mid = document.getElementById(revealed ? 'ans' : 'clue').parentElement;
  mid.scrollTop = 0;
  const travel = Math.max(0, mid.scrollHeight - mid.clientHeight);
  timer = setTimeout(() => {
    if (revealed || !clues[pos].answer) {
      revealed = false;
      pos = (pos + 1) % clues.length;
    } else {
      revealed = true;
    }
    paint();
    schedule();
  }, Math.max(7500, 3000 + travel * 45 / 1.1));
}
function render(raw) {
  applyTheme(raw);
  const d = raw?.jeopardyBoard || raw || {};
  const source = d.clues?.length ? d.clues : raw?.clues?.length ? raw.clues : [d.activeClue];
  const list = (Array.isArray(source) ? source : []).filter(Boolean).map(c => ({
    clue: String(c.clue || c.question || '').trim(),
    answer: String(c.answer || c.response || '').trim(),
    category: String(c.category || d.categories?.[0] || 'Answer'),
    value: String(c.value || 400).startsWith('$') ? String(c.value) : '$' + (c.value || 400),
    dailyDouble: Boolean(c.dailyDouble), revealed: c.revealed,
  })).filter(c => c.clue);
  const startOnAnswer = (raw?.revealed ?? d.revealed ?? d.activeClue?.revealed) === true;
  const sig = JSON.stringify([list, startOnAnswer]);
  if (sig === lastSig) return;
  lastSig = sig;
  clearTimeout(timer);
  clues = list;
  pos = 0;
  revealed = startOnAnswer && !!clues.length;
  paint();
  if (clues.length) schedule();
}
render(window.HERMES_DATA || {});
window.addEventListener('hermes:data', e => render(e.detail || {}));
`,
};
