// req/nor/candidates/derived-not-mirrored: what the page read of the log's model before it was drawn from the watched state,
// copied here as the oracle (the mirrors its sync() rebuilt after every change, and the candidates adopt() took from a
// model), equals what model/candidates.js computes, over random sequences of the study's actions on a made-up run: each
// mirror deep-equal to its selector, and each selector handing back the same object while the model is the same.
// Run: node studies/nor/web-tests/test_mirrors_equal.mjs
import assert from 'node:assert/strict';
import * as N from '../web/model/gt_actions.js';
import * as C from '../web/model/candidates.js';

// ---------- the oracle: nor.js's sync() and adopt() as they stood ----------
function oracle(m) {
  const all = [...m.cands, ...m.deleted], cands = [];
  for (const c of all) cands[c.i] = { i: c.i, id: c.id, cx: c.x, cy: c.y, bb: c.bb, x0: 0, y0: 0, h: 0, w: 0, blk: [], ...(c.lines ? { lines: c.lines, m: c.m } : {}) };
  const order = [...all].sort((a, b) => a.n - b.n).map((c) => cands[c.i]);
  const numbers = new Map(all.map((c) => [c.i, c.n]));
  const forced = new Map(), edits = new Map();
  for (const c of m.cands) {
    if (c.approved) forced.set(c.i, 'in');
    const e = { ...c.edited, ...(c.approved ? { approved: true } : {}) };
    if (Object.keys(e).length) edits.set(c.i, e);
  }
  for (const c of m.deleted) { forced.set(c.i, 'out'); if (c.edited) edits.set(c.i, { ...c.edited }); }
  const added = m.added.map((a) => ({ id: a.id, lines: a.lines, verdict: a.approved ? 'in' : null }));
  return { cands, order, numbers, forced, edits, added, checked: m.checked };
}

// ---------- a made-up run, and random actions on it ----------
let seed = 1313;
const rand = () => ((seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648);
const pick = (xs) => xs[Math.floor(rand() * xs.length)];
const level = (x, y, a) => [[x - a / 2, y], [x + a / 2, y]];
const linesAt = (x, y) => ({ length: level(x, y, 10), red: level(x, y, 4), width: [[x, y - 2], [x, y + 2]] });
const IMAGE = { name: 'slide.tif', sha256: 'ab'.repeat(32), width: 400, height: 300, um_per_px: .17, location: { source: 'local' } };
function made(count) {
  const cands = Array.from({ length: count }, (_, i) => {
    const x = 10 + Math.round(rand() * 380), y = 10 + Math.round(rand() * 280);
    return { i, x, y, bb: [x - 5, y - 2, x + 5, y + 2], ...(rand() < .9 ? { lines: linesAt(x, y), m: { length: 10, red_length: 4, width: 4, red_over_length: .4, length_over_width: 2.5 } } : {}), fail: null };
  });
  const order = [...cands].sort((a, b) => a.y - b.y || a.x - b.x);
  order.forEach((c, k) => { c.n = k + 1; });
  return N.start(N.identify({ image: IMAGE, finder: 'tl', finder_settings: {}, numbered: count, cands }));
}
const frozen = (x) => { if (x && typeof x === 'object' && !ArrayBuffer.isView(x)) { Object.values(x).forEach(frozen); Object.freeze(x); } return x; };
function action(m) {
  const ids = [...m.cands, ...m.deleted].map((c) => c.id), added = m.added.map((a) => a.id), any = () => pick([...ids, ...added]);
  const x = 10 + Math.round(rand() * 380), y = 10 + Math.round(rand() * 280);
  switch (pick(['approve', 'approve', 'delete', 'undecide', 'lines', 'reset', 'add', 'check', 'uncheck'])) {
    case 'approve': return { type: 'approve', cand: any() };
    case 'delete': return { type: 'delete', cand: any() };
    case 'undecide': return { type: 'undecide', cand: any() };
    case 'lines': { const id = any(); return { type: 'set-lines', cand: id, lines: { [pick(['length', 'red', 'width'])]: level(x, y, 4 + Math.round(rand() * 20)) } }; }
    case 'reset': return { type: 'set-lines', cand: pick(ids), lines: null };
    case 'add': return { type: 'add', cand: N.nextAdded(m), to: [x, y], lines: linesAt(x, y) };
    case 'check': return { type: 'check-area', area: Math.floor(rand() * 100), grid: 10, box: [x - 40, y - 30, x, y], on: true };
    default: return { type: 'check-area', area: Math.floor(rand() * 100), grid: 10, box: [x - 40, y - 30, x, y], on: false };
  }
}

const plain = (v) => JSON.parse(JSON.stringify(v, (_, x) => (x instanceof Map ? [...x] : x)));
let steps = 0, changed = 0;
for (let sequence = 0; sequence < 500; sequence++) {
  let m = frozen(made(1 + Math.floor(rand() * 30)));
  for (let k = 0; k < 1 + Math.floor(rand() * 25); k++) {
    const r = N.run(m, { at: '2026-12-11T00:00:00.000Z', ...action(m) });
    if (r.skip) continue;
    m = frozen(r); steps++;
    const want = oracle(m), run = C.adopted(m);
    assert.deepEqual(plain(run.cands), plain(want.cands), 'the candidates');
    assert.deepEqual(plain(run.order), plain(want.order), 'their order');
    assert.deepEqual([...run.numbers], [...want.numbers], 'their numbers');
    assert.ok(C.aligned(m, run), 'the model holds the candidates taken from it');
    assert.deepEqual([...C.verdicts(m)], [...want.forced], 'the verdicts');
    assert.deepEqual(plain(C.edits(m)), plain(want.edits), 'the lines moved');
    assert.deepEqual(plain(C.added(m)), plain(want.added), 'the NoRs added');
    assert.deepEqual(C.checked(m), want.checked, 'the areas checked');
    for (const [name, f] of [['verdicts', C.verdicts], ['edits', C.edits], ['added', C.added], ['addedCands', C.addedCands]]) assert.equal(f(m), f(m), `${name}: the same model, the same object`);
    if (want.edits.size || want.forced.size) changed++;
  }
}
assert.ok(steps > 1500 && changed > 1000, `the sequences reached the cases (${steps} actions, ${changed} with a verdict or a line moved)`);
console.log(`ok every mirror equals its selector over ${steps} actions in 500 sequences`);
