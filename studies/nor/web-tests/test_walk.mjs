// req/nor/truth/order: the NoR Finder's walk (web/model/walk.js) on a model built here, every input frozen through: the
// steps area by area, where the walk stands and the view state each move makes, computed from the model, the run and
// the areas alone. Run: node studies/nor/web-tests/test_walk.mjs
import assert from 'node:assert/strict';
import * as N from '../web/model/gt_actions.js';
import * as C from '../web/model/nodes.js';
import * as W from '../web/model/walk.js';

const frozen = (x) => { if (x && typeof x === 'object' && !ArrayBuffer.isView(x)) { Object.values(x).forEach(frozen); Object.freeze(x); } return x; };
const level = (x, y, a) => [[x - a / 2, y], [x + a / 2, y]];
const linesAt = (x, y) => ({ length: level(x, y, 10), red: level(x, y, 4), width: [[x, y - 2], [x, y + 2]] });
// two areas each way on 200 × 200 pixels, walked row by row as the shell's are, the second row back from the right
const AREAS = frozen({ areaAt: (fx, fy) => { const r = Math.min(1, Math.floor(fy * 2)), k = Math.min(1, Math.floor(fx * 2)); return r * 2 + (r % 2 ? 1 - k : k); },
  box: (a, W, H) => { const r = Math.floor(a / 2), k = r % 2 ? 1 - (a % 2) : a % 2; return [k * W / 2, r * H / 2, (k + 1) * W / 2, (r + 1) * H / 2]; } });
const IMAGE = { name: 'slide.tif', sha256: 'ab'.repeat(32), width: 200, height: 200, um_per_px: null, location: { source: 'local' } };
// NoRs at (30, 40) and (60, 20) in area 0, (150, 30) in area 1, (160, 160) in area 2
const places = [[30, 40], [60, 20], [150, 30], [160, 160]];
const m0 = frozen(N.start(N.identify({ image: IMAGE, finder: 'tl', finder_settings: {}, numbered: 4,
  cands: places.map(([x, y], i) => ({ i, n: i + 1, x, y, bb: [x - 5, y - 2, x + 5, y + 2], lines: linesAt(x, y), m: { length: 10, red_length: 4, width: 4 }, fail: null })) })));
const run = C.adopted(m0), grid = W.gridOf(AREAS, 2, 200, 200);
const at = (m, a) => frozen(N.run(m, { at: '2026-12-11T00:00:00.000Z', ...a }));
const start = { task: null, area: null, selected: null }, s0 = { back: Object.freeze([]), went: 0 };

const tests = {
  'the walk goes area by area, each one\'s NoRs top to bottom, then its check'() {
    const w = W.walk(m0, run, grid);
    assert.deepEqual(w.map((x) => x.key), ['c:1', 'c:0', 'a:0', 'c:2', 'a:1', 'c:3', 'a:2', 'a:3']);
    assert.equal(W.walk(m0, run, grid), w, 'the same model, run and areas: the same walk');
    assert.deepEqual(W.walk(m0, null, grid), [], 'no run, no walk');
  },
  'it starts at its first step not done, and goes on from its area\'s check where its step is gone'() {
    const m = at(m0, { type: 'approve', cand: 'c2' }), w = W.walk(m, run, grid);
    const p = W.place(w, true, start);
    assert.deepEqual(p, { cur: 'c:0', t: 'pass', area: 0, sel: 0 });
    assert.deepEqual(W.settled(p, start), { task: 'c:0', area: 0, selected: 0 });
    assert.deepEqual(W.place(w, false, start), { cur: undefined, t: null, area: null, sel: null }, 'not walked: as it was left');
    const gone = { task: 'c:u9', area: 2, selected: 'u9' };
    assert.deepEqual(W.place(w, true, gone), { cur: 'a:2', t: 'missed', area: 2, sel: null });
    assert.equal(W.settled(W.place(w, true, { task: 'a:1', area: 1, selected: null }), { task: 'a:1', area: 1, selected: null }), null);
  },
  'a move remembers where it was for Back, which passes over a step gone'() {
    let w = W.walk(m0, run, grid), p = W.place(w, true, start), s = { ...s0 };
    const go = (patch) => { s = { back: patch.back ?? s.back, went: patch.went ?? s.went }; p = W.place(w, true, { task: patch.task, area: patch.area, selected: patch.selected }); return patch; };
    assert.deepEqual(go(W.goTo(w, 'c:2', {}, p, s)), { task: 'c:2', area: 1, selected: 2, back: ['c:1'], dir: 1, went: 1 });
    assert.deepEqual(go(W.moveOn(w, p, s)).task, 'a:1');
    assert.deepEqual(go(W.goArea(w, 2, p, s)).task, 'c:3');
    assert.deepEqual(s.back, ['c:1', 'c:2', 'a:1']);
    const b = W.goBack(w, p, s);
    assert.deepEqual([b.task, b.dir, b.back], ['a:1', -1, ['c:1', 'c:2']], 'back one, not remembered again');
    const m = at(m0, { type: 'add', cand: 'u1', to: [40, 60], lines: linesAt(40, 60) });
    w = W.walk(m, run, grid);
    assert.deepEqual(w.slice(0, 4).map((x) => x.key), ['c:1', 'c:0', 'c:u1', 'a:0'], 'an added NoR is walked after its area\'s finalists');
    assert.deepEqual(W.goBack(w, p, { back: Object.freeze(['c:0', 'c:u7']), went: 3 }).task, 'c:0', 'a step gone is passed over');
    assert.deepEqual(W.goBack(w, p, { back: Object.freeze(['c:u7']), went: 3 }), { back: [] });
    assert.equal(W.goAreaStep(w, 'missed', { ...p, area: 1 }, s).task, 'a:1');
    assert.equal(W.waitingIn(m, grid, 0).id, 'u1');
  },
  'how far each area and the whole has got'() {
    let m = at(at(m0, { type: 'approve', cand: 'c1' }), { type: 'delete', cand: 'c2' });
    m = at(m, { type: 'check-area', area: 0, grid: 2, box: grid.box(0), on: true });
    const w = W.walk(m, run, grid), checked = W.areasChecked(m, grid);
    assert.deepEqual([...checked], [0]);
    assert.deepEqual(W.areaSteps(w, grid).map(({ did, of }) => [did, of]), [[3, 3], [0, 2], [0, 2], [0, 1]]);
    const p = W.progress(m, run, true, w, checked, grid.count, false, 'Drive');
    assert.equal(p.state, 'part');
    assert.deepEqual(p.items.map((t) => t.ok), [true, false, false, true]);
    assert.equal(W.progress(m, run, true, w, checked, grid.count, false, 'Drive'), p, 'the same inputs, the same object');
    assert.equal(W.progress(m, run, true, w, new Set([0, 1, 2, 3]), grid.count, false, 'Drive').state, 'part',
      'every area checked, a NoR left without a verdict');
    assert.equal(W.progress(null, null, false, [], new Set(), 0, true, 'Drive').state, 'todo');
  },
};

let failed = 0;
for (const [name, t] of Object.entries(tests)) {
  try { t(); console.log('ok', name); } catch (e) { failed++; console.log('FAIL', name, '\n', e); }
}
process.exit(failed ? 1 : 0);
