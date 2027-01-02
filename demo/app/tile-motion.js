// Match grid-auto-flow: dense. Validate a proposed change before touching the DOM.
export function pack(spans, columns, rows) {
  const used = new Uint8Array(rows * columns);
  const positions = [];
  for (const [w, h] of spans) {
    let found = false;
    for (let y = 0; !found && y <= rows - h; y++) {
      next: for (let x = 0; x <= columns - w; x++) {
        for (let j = y; j < y + h; j++) {
          for (let i = x; i < x + w; i++) if (used[j * columns + i]) continue next;
        }
        for (let j = y; j < y + h; j++) used.fill(1, j * columns + x, j * columns + x + w);
        positions.push([x, y]);
        found = true;
        break;
      }
    }
    if (!found) return null;
  }
  return positions;
}

const area = ([w,h]) => w*h;
const shapes = [[1,1],[2,1],[1,2],[3,1],[2,2],[3,2],[2,3],[4,2],[2,4],[3,3],[4,3],[3,4],[6,2],[4,4]];
export const shiftModes = ['resize', 'mixed', 'swap'];
export const intervals = [0, 5, 10, 15, 20, 30, 45, 60, 120, 300];

export function nextLayout(base, current, columns, rows, lastMoved, turn) {
  const before = pack(current, columns, rows);
  if (!before || current.length < 2) return null;
  const sizes = base.map(area);
  const max = Math.max(...sizes);
  // Uniform boards can split two equal cards. Keep lead cards at least half sized.
  const ceiling = Math.min(columns*rows, Math.min(...sizes) === max ? max*2 : max);
  let best = null, bestCost = Infinity;
  for (let i = 0; i < current.length; i++) {
    const old = area(current[i]);
    if (old >= ceiling) continue;
    for (const grow of shapes) {
      const delta = area(grow) - old;
      if (delta <= 0 || area(grow) > Math.min(ceiling, Math.max(4, sizes[i]*2))) continue;
      if (grow[0] < current[i][0] || grow[1] < current[i][1]) continue;
      for (let j = 0; j < current.length; j++) {
        const donor = current[j];
        const target = area(donor) - delta;
        if (i === j || target < Math.max(1, sizes[j]/2)) continue;
        for (const shrink of shapes) {
          if (area(shrink) !== target || shrink[0] > donor[0] || shrink[1] > donor[1]) continue;
          const spans = current.slice();
          spans[i] = grow;
          spans[j] = shrink;
          const after = pack(spans, columns, rows);
          if (!after) continue;
          // Prefer local changes, spread turns around and avoid immediately undoing a shift.
          const travel = after.reduce((n,[x,y],k) => n + Math.abs(x-before[k][0]) + Math.abs(y-before[k][1]),0);
          const recent = k => Math.max(0, 5 - (turn - (lastMoved[k] ?? -10)));
          const cost = travel + delta + (area(grow) > 2*sizes[i] ? 24 : 0) + recent(i)*2 + recent(j)*2 +
            (sizes[j] === max && max >= 4 ? 12 : 0) + Math.random();
          if (cost < bestCost) {
            bestCost = cost;
            best = { spans, changed: [i,j] };
          }
        }
      }
    }
  }
  return best;
}

// Keep grid slots fixed and exchange their occupants via CSS order.
// Prefer cards that haven't yet had a turn in the largest slot.
export function swapLargest(ids, spans, featured) {
  const sizes = spans.map(area);
  const largest = Math.max(...sizes);
  const lead = sizes.indexOf(largest);
  let other = -1;
  for (let i = 0; i < ids.length; i++) {
    if (sizes[i] >= largest) continue;
    if (other < 0 || (featured.get(ids[i]) ?? -1) < (featured.get(ids[other]) ?? -1)) other = i;
  }
  if (other < 0) return null;
  const swapped = ids.slice();
  [swapped[lead], swapped[other]] = [ids[other], ids[lead]];
  return {ids: swapped, lead};
}

export function createTileMotion(stage, paused) {
  let timer, board, seconds = 15, mode = 'resize';
  function paint(spans) {
    const nodes = board.ids.map(id => board.entries.get(id).node);
    const before = nodes.map(n => n.getBoundingClientRect());
    nodes.forEach((n,i) => {
      n.style.order = i;
      const [w,h] = spans[i];
      n.style.gridColumn = 'span ' + w;
      n.style.gridRow = 'span ' + h;
      n.classList.toggle('tile-tiny', w*h === 1);
    });
    board.current = spans;
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const after = nodes.map(n => n.getBoundingClientRect());
    nodes.forEach((n,i) => {
      const a = before[i], b = after[i];
      if (!n.animate || !b.width || !b.height || (a.x===b.x && a.y===b.y && a.width===b.width && a.height===b.height)) return;
      n.animate([
        {transformOrigin:'0 0',transform:`translate(${a.x-b.x}px,${a.y-b.y}px) scale(${a.width/b.width},${a.height/b.height})`},
        {transformOrigin:'0 0',transform:'none'}
      ], {duration:780, easing:'cubic-bezier(.22,.75,.25,1)'});
    });
  }
  function tick() {
    if (!board || document.hidden || paused() || stage.classList.contains('has-expanded-tile')) return;
    const {ids, entries, base, current, columns, rows, lastMoved, turn} = board;
    if (stage.children.length !== ids.length || ids.some(id => {
      const item = entries.get(id);
      return !item || item.node.parentNode !== stage || item.el.props?.loading;
    })) return;
    const swap = mode !== 'resize' && swapLargest(ids, current, board.featured);
    const preferSwap = swap && (mode === 'swap' || turn % 2 === 0);
    const next = !preferSwap && mode !== 'swap' && nextLayout(base, current, columns, rows, lastMoved, turn);
    if (!next && swap) {
      board.featured.set(ids[swap.lead], turn);
      board.ids = swap.ids;
      board.turn++;
      paint(current);
      return;
    }
    if (!next) return;
    for (const i of next.changed) lastMoved[i] = turn;
    board.turn++;
    paint(next.spans);
  }
  function restoreLayout() {
    if (!board) return;
    const changed = board.current !== board.base || board.ids !== board.home;
    board.ids = board.home;
    board.featured.clear();
    board.lastMoved = [];
    board.turn = 0;
    if (changed) paint(board.base);
  }
  function schedule() {
    clearInterval(timer);
    if (board && seconds) timer = setInterval(tick, seconds * 1000);
  }
  return {
    reset() { clearInterval(timer); board = null; },
    restore() {
      restoreLayout();
      board = null;
      clearInterval(timer);
    },
    mount(elements, entries, columns, rows) {
      const tiles = elements.filter(el => !el.overlay);
      const base = tiles.map(el => [Number(el.layout?.colSpan || 1), Number(el.layout?.rowSpan || 1)]);
      if (tiles.length < 2 || ![columns,rows,...base.flat()].every(n => Number.isInteger(n) && n > 0 && n <= 12)) return;
      if (base.reduce((sum,s) => sum+area(s),0) !== columns*rows || !pack(base,columns,rows)) return;
      const home = tiles.map(el => el.id);
      board = {home, ids:home, featured:new Map(), entries, base, current:base, columns, rows, lastMoved:[], turn:0};
      schedule();
    },
    configure({shiftSeconds: value, shiftMode}) {
      if (!intervals.includes(value) || !shiftModes.includes(shiftMode)) return;
      if (seconds === value && mode === shiftMode) return;
      if (!value || mode !== shiftMode) restoreLayout();
      mode = shiftMode;
      seconds = value;
      schedule();
    },
    replace(id, node) {
      const i = board?.ids.indexOf(id) ?? -1;
      if (i < 0) return;
      const [w,h] = board.current[i];
      node.style.gridColumn = 'span ' + w;
      node.style.gridRow = 'span ' + h;
      node.classList.toggle('tile-tiny', w*h === 1);
    }
  };
}
