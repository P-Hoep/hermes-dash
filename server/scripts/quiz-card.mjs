export const quizCard = {
      extraCss: `#letter{align-self:flex-start;background:#a7f3d0;color:#064e3b;font-weight:900;display:block!important}#letter:empty,#exp:empty,#ch:empty{display:none!important}
    .qz-ans,.qz-q,#exp{overflow-wrap:anywhere}
    #ch .correct{background:#a7f3d0;color:#064e3b}
    #frontMid{gap:2vmin}#ch{gap:1.3vmin}#ch .row{padding:1.2vmin 2vmin;font-size:clamp(10px,5vmin,18px)}#ch .row span{white-space:normal;overflow-wrap:anywhere}#frontMid.choices .qz-q{font-size:clamp(11px,6vmin,24px)}.qz-q{font-weight:800;line-height:1.18;letter-spacing:-0.02em;font-size:clamp(14px,11vmin,42px)}.qz-q.med{font-size:clamp(12px,8.2vmin,30px)}.qz-q.sm{font-size:clamp(11px,6.5vmin,22px)}.qz-ans{font-weight:800;line-height:1.18;color:#6ee7b7;font-size:clamp(16px,13vmin,52px)}.qz-ans.med{font-size:clamp(13px,9.2vmin,34px)}.qz-ans.sm{font-size:clamp(11px,6.8vmin,24px)}`,
      html: `<div class="tile"><div class="flip" id="flip">
        <div class="face">
          <div class="top"><span class="eyebrow" id="cat">QUIZ</span><span class="pill" id="idx" style="display:none"></span></div>
          <div class="mid" id="frontMid"><div class="qz-q" id="q"></div><div class="rows" id="ch"></div></div>
        </div>
        <div class="face back">
          <div class="top"><span class="eyebrow" id="cat2">CORRECT ANSWER</span><span class="pill" id="idx2" style="display:none"></span></div>
          <div class="mid" style="justify-content:center"><div id="letter" class="pill"></div><div class="qz-ans" id="ans"></div><div class="sub" id="exp"></div></div>
        </div>
      </div></div>`,
      js: `
let items = [], pos = 0, flipped = false, timer, lastSig = '';
let showTitle = 'QUIZ';
function pickStr(v) {
  if (v === null || v === undefined) return '';
  if (typeof v === 'object') return String(v.text || v.label || v.value || '').trim();
  return String(v).trim();
}
function normChoices(rawChoices) {
  if (!Array.isArray(rawChoices)) return [];
  return rawChoices.map(pickStr).filter(Boolean).slice(0, 4);
}
function normItem(it, fallbackCat) {
  if (!it || typeof it !== 'object') return null;
  const choices = normChoices(it.choices || it.options || it.answers);
  const question = pickStr(it.question ?? it.q ?? it.prompt ?? it.clue ?? it.front ?? it.setup ?? it.text);
  let answer = pickStr(it.answer ?? it.a ?? it.response ?? it.back ?? it.punchline ?? it.correctAnswer ?? it.correct_answer);
  const idx = it.correctIndex ?? it.answerIndex;
  let correct = Number.isInteger(idx) && choices[idx] ? idx : -1;
  if (correct < 0 && Array.isArray(it.choices)) {
    correct = it.choices.findIndex(c => c?.correct === true || c?.isCorrect === true);
  }
  if (correct < 0 && answer) {
    correct = choices.findIndex(c => c.toLowerCase() === answer.toLowerCase());
    if (correct < 0 && /^[A-D][.)]?$/i.test(answer)) correct = answer.toUpperCase().charCodeAt(0) - 65;
    if (correct < 0 && /^[A-D][.)] /i.test(answer)) {
      correct = choices.findIndex(c => c.toLowerCase() === answer.slice(3).trim().toLowerCase());
    }
  }
  if (choices[correct]) answer = choices[correct];
  else correct = -1;
  if (!question || !answer) return null;
  const explanation = pickStr(it.explanation ?? it.detail ?? it.note ?? it.fact);
  const category = pickStr(it.category || it.topic) || fallbackCat || 'QUIZ';
  return { category, question, choices, answer, correct, explanation };
}
function extractQuiz(raw) {
  const r = raw && typeof raw === 'object' ? raw : {};
  const qsObj = r.question || r.questions?.length || r.items?.length ? null : r.quizShow;
  const d = qsObj && typeof qsObj === 'object' && !Array.isArray(qsObj) ? qsObj : r;
  const title = pickStr(d.category || d.title || d.topic || r.category || r.title || r.topic) || 'QUIZ';
  let list = [];
  if (Array.isArray(qsObj)) list = qsObj;
  else if (Array.isArray(d.questions)) list = d.questions;
  else if (Array.isArray(d.items)) list = d.items;
  else if (Array.isArray(d.quiz)) list = d.quiz;
  else if (Array.isArray(d.clues)) list = d.clues;
  else if (Array.isArray(r.questions)) list = r.questions;
  else if (Array.isArray(r.items)) list = r.items;
  let norm = list.map(it => normItem(it, title)).filter(Boolean);
  if (!norm.length) {
    const single = normItem(d, title) || normItem(r, title);
    if (single) norm = [single];
  }
  return { title, items: norm, startOnAnswer: (d.revealed ?? r.revealed) === true };
}
function fit(id, base, text, hasChoices) {
  const el = document.getElementById(id);
  if (!el) return;
  const s = String(text || '');
  el.textContent = s;
  const medAt = hasChoices ? 36 : 52;
  const smAt = hasChoices ? 78 : 110;
  el.className = base + (s.length > smAt ? ' sm' : s.length > medAt ? ' med' : '');
}
function paint() {
  if (!items.length) {
    setText('cat', showTitle || 'QUIZ');
    setText('q', 'Waiting for quiz question…');
    for (const id of ['ans','ch','idx','idx2','exp','letter']) setText(id, '');
    return;
  }
  const cur = items[pos % items.length];
  const progress = items.length > 1 ? 'Q' + ((pos % items.length) + 1) + '/' + items.length : '';
  const idx1 = document.getElementById('idx');
  const idx2 = document.getElementById('idx2');
  if (idx1) { idx1.textContent = progress; idx1.style.display = progress ? '' : 'none'; }
  if (idx2) { idx2.textContent = progress; idx2.style.display = progress ? '' : 'none'; }
  const label = cur.category || showTitle || 'QUIZ';
  setText('cat', label.toLowerCase().includes(cur.answer.toLowerCase()) ? 'Quiz' : label);
  setText('letter', flipped && cur.correct >= 0 ? '✓ ' + String.fromCharCode(65 + cur.correct) : '');
  fit('q', 'qz-q', cur.question, cur.choices.length > 0);
  fit('ans', 'qz-ans', flipped ? cur.answer : '', false);
  setText('exp', flipped ? cur.explanation : '');
  const fm = document.getElementById('frontMid');
  fm.classList.toggle('choices', !!cur.choices.length);
  fm.style.justifyContent = cur.choices.length ? 'flex-start' : 'center';
  const ch = document.getElementById('ch'); ch.innerHTML = '';
  cur.choices.forEach((c, i) => {
    const r = document.createElement('div'); r.className = flipped && i === cur.correct ? 'row correct' : 'row';
    const a = document.createElement('span'); a.textContent = String.fromCharCode(65 + i) + '. ' + c;
    r.appendChild(a); ch.appendChild(r);
  });
}
function cycle() {
  paint();
  document.getElementById('flip').classList.toggle('flipped', flipped);
  if (!items.length) return;
  const mid = document.querySelector(flipped ? '.back .mid' : '#frontMid');
  mid.scrollTop = 0;
  const travel = Math.max(0, mid.scrollHeight - mid.clientHeight);
  timer = setTimeout(() => {
    if (flipped) pos = (pos + 1) % items.length;
    flipped = !flipped;
    cycle();
  }, Math.max(flipped ? 7000 : 6500, 3000 + travel * 45 / 1.1));
}
function render(raw) {
  applyTheme(raw);
  const quiz = extractQuiz(raw);
  const sig = JSON.stringify(quiz);
  if (sig === lastSig) return;
  clearTimeout(timer);
  lastSig = sig;
  showTitle = quiz.title;
  items = quiz.items;
  pos = 0;
  flipped = quiz.startOnAnswer && items.length > 0;
  cycle();
}
render(window.HERMES_DATA || {});
window.addEventListener('hermes:data', e => render(e.detail || {}));
`,
};
