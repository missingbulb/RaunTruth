// The NoR Finder's GT actions (web/ground-truth-tasks/gt_actions.js), on a small hand-built run, under Node.
// Run: node tests/test_gt_actions.mjs
import assert from 'node:assert/strict';
import * as N from '../web/ground-truth-tasks/gt_actions.js';
import { actionLog, check, canonical } from '../../../web/shared/truth_actions.js';

const DAY = '2026-11-17T10:00:00.000Z';
const act = (a) => ({ at: DAY, ...a });
const seg = (x, y, a) => [[x - a / 2, y], [x + a / 2, y]];
const linesAt = (x, y) => ({ length: seg(x, y, 10), red: seg(x, y, 4), width: [[x, y - 2], [x, y + 2]] });
const cand = (i, x, y, fail = null) => ({ i, n: i + 1, x, y, bb: [x - 5, y - 2, x + 5, y + 2], lines: linesAt(x, y), m: { length: 10, red_length: 4, width: 4, red_over_length: .4, length_over_width: 2.5 }, fail });
// what Find Candidates hands over: four numbered candidates, the second rejected by a filter
const IMAGE = { name: 'slide.tif', sha256: 'ab'.repeat(32), width: 400, height: 300, um_per_px: .17, location: { source: 'local' } };
const output = (over = {}) => ({ image: IMAGE, finder: 'tl', finder_settings: {}, filters: { values: {}, off: [] }, grid: 10, numbered: 4,
  cands: [cand(0, 10, 10), cand(1, 50, 50, 'dim'), cand(2, 80, 80), cand(3, 30, 70)], ...over });
const start = (over) => N.start(output(over));
const cand_ = (m, id) => [...m.cands, ...m.deleted].find((c) => c.id === id);
const ids = (list) => list.map((c) => c.id);
const frozen = (x) => { if (x && typeof x === 'object') { Object.values(x).forEach(frozen); Object.freeze(x); } return x; };
const run = (m, a) => N.run(m, act(a));
const doc = (m) => N.document(m);
// the file the page saved of a model before the study's model schema
const before = (m, format = 'norfinder-ground-truth/4') => JSON.parse(JSON.stringify({ format, image: m.meta.image, size: m.meta.size, finder: m.meta.finder,
  finder_settings: m.meta.finder_settings, filters: m.meta.filters, numbered: m.meta.numbered, candidates: m.cands, added: m.added, checked: m.checked, next: { c: m.nextC, u: m.nextU } }));
const log = (out = output()) => {
  const l = actionLog(N);
  l.open({ name: 'slide.tif' }, 'nor');
  l.ran({ algorithm: { key: 'tl' }, output: N.identify(out) });
  return l;
};

const tests = {
  'a run gives each candidate an id c1, c2, … in the order found, none approved or deleted'() {
    const m = start();
    assert.deepEqual(ids(m.cands), ['c1', 'c2', 'c3', 'c4']);
    assert.deepEqual([m.deleted, m.added, m.checked, m.nextC, m.nextU], [[], [], [], 5, 1]);
    assert.deepEqual(m.meta.size, [400, 300]);
    assert.equal(m.meta.finder, 'tl');
    assert.ok(m.cands.every((c) => !('approved' in c) && c.fail !== undefined));
    assert.equal(cand_(m, 'c2').fail, 'dim');
    assert.ok(!('mask' in m.cands[0]) && !('blk' in m.cands[0]), 'no pixel masks');
  },
  'a run whose candidates have ids keeps them; the next model counts past every id given'() {
    const stamped = output({ cands: [{ ...cand(0, 10, 10), id: 'c1' }, { ...cand(1, 200, 200), id: 'c5' }] });
    const m = N.start(stamped);
    assert.deepEqual(ids(m.cands), ['c1', 'c5']);
    assert.equal(m.nextC, 6);
  },
  'approve marks a candidate approved, once; a rejected one is brought back first'() {
    const m = start(), o = run(m, { type: 'approve', cand: 'c3' });
    assert.equal(cand_(o, 'c3').approved, true);
    assert.equal(cand_(m, 'c3').approved, undefined, 'the model before is not changed');
    assert.deepEqual(run(o, { type: 'approve', cand: 'c3' }), { skip: 'nothing to change' });
    const back = run(run(m, { type: 'delete', cand: 'c2' }), { type: 'approve', cand: 'c2' });
    assert.deepEqual([ids(back.cands), back.deleted, cand_(back, 'c2').approved], [['c1', 'c2', 'c3', 'c4'], [], true], 'it stands among the others again');
  },
  'delete takes a finder\'s candidate out and keeps it, with its lines, apart; deleting an approved one drops its approval'() {
    const m = run(run(start(), { type: 'approve', cand: 'c3' }), { type: 'set-lines', cand: 'c3', lines: { length: seg(80, 80, 14) } });
    const o = run(m, { type: 'delete', cand: 'c3' });
    assert.deepEqual([ids(o.cands), ids(o.deleted)], [['c1', 'c2', 'c4'], ['c3']]);
    assert.equal(o.deleted[0].approved, undefined);
    assert.deepEqual(o.deleted[0].edited.length, seg(80, 80, 14));
    assert.deepEqual(run(o, { type: 'delete', cand: 'c3' }), { skip: 'nothing to change' });
  },
  'undecide clears an approval, or brings a rejected candidate back with its lines'() {
    const m = start(), approved = run(m, { type: 'approve', cand: 'c1' });
    assert.equal(cand_(run(approved, { type: 'undecide', cand: 'c1' }), 'c1').approved, undefined);
    assert.deepEqual(run(m, { type: 'undecide', cand: 'c1' }), { skip: 'nothing to change' });
    const gone = run(run(m, { type: 'set-lines', cand: 'c4', lines: { red: seg(30, 70, 6) } }), { type: 'delete', cand: 'c4' });
    const back = run(gone, { type: 'undecide', cand: 'c4' });
    assert.deepEqual([ids(back.cands), back.deleted], [['c1', 'c2', 'c3', 'c4'], []]);
    assert.deepEqual(cand_(back, 'c4').edited, { red: seg(30, 70, 6) });
    assert.deepEqual(cand_(back, 'c4').lines, linesAt(30, 70), 'the finder\'s lines are kept beside the edit');
  },
  'set-lines keeps only the lines that changed, merges the next drop, and null puts the finder\'s back'() {
    const one = run(start(), { type: 'set-lines', cand: 'c1', lines: { length: seg(10, 10, 12) } });
    assert.deepEqual(Object.keys(cand_(one, 'c1').edited), ['length']);
    const two = run(one, { type: 'set-lines', cand: 'c1', lines: { width: [[10, 7], [10, 13]] } });
    assert.deepEqual(Object.keys(cand_(two, 'c1').edited), ['length', 'width']);
    assert.deepEqual(run(two, { type: 'set-lines', cand: 'c1', lines: { width: [[10, 7], [10, 13]] } }), { skip: 'nothing to change' });
    const reset = run(two, { type: 'set-lines', cand: 'c1', lines: null });
    assert.deepEqual(cand_(reset, 'c1'), cand_(start(), 'c1'));
    assert.deepEqual(run(reset, { type: 'set-lines', cand: 'c1', lines: null }), { skip: 'nothing to change' });
    assert.deepEqual(run(start(), { type: 'set-lines', cand: 'c1', lines: { length: seg(10, 10, 12) } }).cands[0].lines, linesAt(10, 10));
  },
  'add makes a NoR of the tagger\'s own kind of id, undecided, and takes the next id only'() {
    const m = start(), o = run(m, { type: 'add', cand: 'u1', to: [200, 100], lines: linesAt(200, 100) });
    assert.deepEqual([ids(o.added), o.added[0].approved, o.nextU], [['u1'], undefined, 2]);
    assert.deepEqual(run(o, { type: 'add', cand: 'u1', to: [1, 1], lines: linesAt(1, 1) }), { skip: 'its id is taken' });
    assert.deepEqual(run(m, { type: 'add', cand: 'u7', to: [1, 1], lines: linesAt(1, 1) }), { skip: 'its id is taken' });
    assert.equal(N.nextAdded(o), 'u2');
  },
  'an added id is not reused after a delete, and an added NoR is approved, edited, taken back and deleted by id'() {
    let m = run(start(), { type: 'add', cand: 'u1', to: [200, 100], lines: linesAt(200, 100) });
    m = run(m, { type: 'add', cand: 'u2', to: [300, 100], lines: linesAt(300, 100) });
    m = run(m, { type: 'approve', cand: 'u2' });
    assert.equal(m.added[1].approved, true);
    m = run(m, { type: 'set-lines', cand: 'u2', lines: { red: seg(300, 100, 3) } });
    assert.deepEqual(m.added[1].lines.red, seg(300, 100, 3));
    assert.deepEqual(m.added[1].lines.length, seg(300, 100, 10), 'its other lines stay');
    assert.deepEqual(run(m, { type: 'set-lines', cand: 'u2', lines: null }), { skip: 'it has no lines' });
    assert.equal(run(m, { type: 'undecide', cand: 'u2' }).added[1].approved, undefined);
    const gone = run(m, { type: 'delete', cand: 'u2' });
    assert.deepEqual(ids(gone.added), ['u1']);
    assert.equal(N.nextAdded(gone), 'u3');
    assert.deepEqual(run(gone, { type: 'add', cand: 'u2', to: [1, 1], lines: linesAt(1, 1) }), { skip: 'its id is taken' });
    assert.deepEqual(run(gone, { type: 'delete', cand: 'u2' }), { skip: 'its candidate is gone' });
  },
  'check-area checks the pixels of its box and takes them back, whatever count of areas it was made under'() {
    const m = run(start(), { type: 'check-area', area: 0, grid: 2, box: [0, 0, 200, 150], on: true });
    assert.deepEqual(m.checked, [[0, 0, 200, 150]]);
    assert.deepEqual(run(m, { type: 'check-area', area: 0, grid: 10, box: [0, 0, 40, 30], on: true }), { skip: 'nothing to change' }, 'its pixels are checked already');
    const back = run(m, { type: 'check-area', area: 0, grid: 10, box: [0, 0, 40, 30], on: false });
    assert.equal(N.covered(back.checked, [0, 0, 40, 30]), false, 'the area taken back is not checked');
    for (const b of [[40, 0, 200, 30], [0, 30, 200, 150], [40, 0, 200, 150]]) assert.equal(N.covered(back.checked, b), true, `the rest stays checked: ${b}`);
    assert.equal(N.covered(back.checked, [0, 0, 200, 150]), false);
    assert.deepEqual(run(m, { type: 'check-area', area: 3, grid: 2, box: [200, 150, 400, 300], on: false }), { skip: 'nothing to change' });
    const four = [[0, 0, 200, 150], [200, 0, 400, 150], [200, 150, 400, 300], [0, 150, 200, 300]].reduce((x, box, area) => run(x, { type: 'check-area', area, grid: 2, box, on: true }), start());
    assert.equal(N.covered(four.checked, [0, 0, 400, 300]), true, 'the whole image, checked under 2 × 2, is checked under any count');
    assert.equal(N.covered(four.checked, [133, 100, 267, 200]), true);
  },
  'a check-area kept before checks named their box checks its area of the model\'s grid'() {
    const m = run(start(), { type: 'check-area', area: 10, on: true });
    assert.deepEqual(m.checked, [[360, 30, 400, 60]], 'area 10 of 10 × 10 is the first of the second row, which runs back');
    assert.deepEqual(run(m, { type: 'check-area', area: 10, on: false }).checked, []);
  },
  'an action on a candidate that is gone is skipped'() {
    for (const a of [{ type: 'approve' }, { type: 'delete' }, { type: 'undecide' }, { type: 'set-lines', lines: null }]) {
      assert.deepEqual(run(start(), { ...a, cand: 'c9' }), { skip: 'its candidate is gone' }, a.type);
    }
    assert.deepEqual(run(start(), { type: 'mystery' }), { skip: 'not an action of this study' });
  },
  'every action leaves the model before it as it was'() {
    let m = frozen(start());
    for (const a of [{ type: 'approve', cand: 'c1' }, { type: 'set-lines', cand: 'c1', lines: { length: seg(10, 10, 12) } }, { type: 'delete', cand: 'c3' }, { type: 'undecide', cand: 'c3' },
      { type: 'add', cand: 'u1', to: [5, 5], lines: linesAt(5, 5) }, { type: 'approve', cand: 'u1' }, { type: 'check-area', area: 2, grid: 10, box: [80, 0, 120, 30], on: true }, { type: 'delete', cand: 'u1' }]) {
      m = frozen(run(m, a));
    }
  },
  'the document is the nodes there, each its number, its line and its red rectangle, and nothing a person did; the same twice'() {
    let m = start();
    m = run(m, { type: 'approve', cand: 'c1' });
    m = run(m, { type: 'delete', cand: 'c3' });
    m = run(m, { type: 'set-lines', cand: 'c4', lines: { length: seg(30, 70, 14) } });
    m = run(m, { type: 'add', cand: 'u1', to: [200, 100], lines: linesAt(200, 100) });
    m = run(m, { type: 'check-area', area: 4, grid: 10, box: [160, 0, 200, 30], on: true });
    const d = doc(m);
    assert.deepEqual(Object.keys(d).sort(), ['image', 'nodes']);
    // a rejected candidate and one a filter failed are absent; the added NoR comes after the finder's four
    assert.deepEqual(d.nodes, [[1, 5, 10, 15, 10, 8, 8, 12, 12], [4, 23, 70, 37, 70, 28, 68, 32, 72], [5, 195, 100, 205, 100, 198, 98, 202, 102]]);
    assert.equal(d.image.name, 'slide.tif');
    assert.deepEqual(N.work(m), { approved: [1], checked: [{ kind: 'missed', box: [160, 0, 200, 30] }] });
    assert.equal(canonical(doc(m)), canonical(d));
    const again = N.load({ ...JSON.parse(JSON.stringify(d)), work: N.work(m) });
    assert.equal(canonical(doc(again)), canonical(d), 'read again, it is the same file');
    assert.deepEqual(N.work(again), N.work(m), 'and the work handed with it the same work');
    assert.deepEqual(N.work(N.load(JSON.parse(JSON.stringify(d)))), { approved: [], checked: [] }, 'a file alone says nothing a person did');
  },
  'a node is its whole-length line and the rectangle along it, to the tenth of a pixel, however its lines were drawn'() {
    // a red line drawn askew keeps its middle and its length, a width line its length: both lie along and across the length line
    const drawn = { length: [[10, 10], [30, 25.37]], red: [[15, 13], [22.2, 19]], width: [[18, 20], [21, 15.5]] };
    const shape = N.toShape(drawn), L = N.fromShape(shape), len = ([[a, b], [c, d]]) => Math.hypot(c - a, d - b);
    assert.deepEqual(shape, [10, 10, 30, 25.4, 16.5, 11, 20.7, 21]);
    assert.ok(Math.abs(len(L.red) - len(drawn.red)) < .15 && Math.abs(len(L.width) - len(drawn.width)) < .15, 'the red length and the width are the lines\' own');
    const along = (seg) => Math.abs((seg[1][0] - seg[0][0]) * (L.length[1][1] - L.length[0][1]) - (seg[1][1] - seg[0][1]) * (L.length[1][0] - L.length[0][0]));
    assert.ok(along(L.red) < 1e-9, 'the red line runs along the length line');
    assert.deepEqual(N.toShape(L), shape, 'and its shape read again is the same shape');
    // 0.25 is a tenth up, never cut
    assert.deepEqual(N.toShape({ length: [[0.25, 0.04], [9.96, 0.04]], red: seg(5, 0, 2), width: [[5, -1], [5, 1]] }).slice(0, 4), [0.3, 0, 10, 0]);
    assert.equal(N.fromShape([7, 7, 7, 7, 7, 7, 7, 7]), null, 'a place alone has no lines');
  },
  'an action is recorded as the file would say it: the node\'s number and shape, the shell\'s own approval and check'() {
    const l = log(), said = () => { const { at: _a, session: _s, ...a } = l.actions.at(-1); return a; };
    l.act(act({ type: 'approve', cand: 'c3' }));
    assert.deepEqual(said(), { type: 'approve', id: 3 });
    l.act(act({ type: 'undecide', cand: 'c3' }));
    assert.deepEqual(said(), { type: 'unapprove', id: 3 });
    l.act(act({ type: 'set-lines', cand: 'c4', lines: { red: seg(30, 70, 6) } }));
    assert.deepEqual(said(), { type: 'move', node: 4, shape: [25, 70, 35, 70, 27, 68, 33, 72], line: 'red' });
    l.act(act({ type: 'set-lines', cand: 'c4', lines: null }));
    assert.deepEqual(said(), { type: 'reset', node: 4 });
    l.act(act({ type: 'add', cand: 'u1', to: [200.04, 100], lines: linesAt(200.04, 100) }));
    assert.deepEqual(said(), { type: 'add', node: 5, shape: [195, 100, 205, 100, 198, 98, 202, 102] });
    l.act(act({ type: 'delete', cand: 'u1' }));
    assert.deepEqual(said(), { type: 'delete', node: 5 });
    l.act(act({ type: 'check-area', area: 4, grid: 10, box: [160, 0, 200, 30], on: true }));
    assert.deepEqual(said(), { type: 'checked', kind: 'missed', box: [160, 0, 200, 30], area: 4 });
    l.act(act({ type: 'check-area', area: 4, grid: 10, box: [160, 0, 200, 30], on: false }));
    assert.deepEqual(said(), { type: 'unchecked', kind: 'missed', box: [160, 0, 200, 30], area: 4 });
    // said again as recorded, an action is the same action
    const m = start();
    for (const a of l.actions.slice(2)) assert.deepEqual(N.recorded(m, a), a);
  },
  'a number is a node\'s for good: one added after a delete takes the next, and one added before the finder answered keeps its own'() {
    const l = log();
    l.act(act({ type: 'add', cand: 'u1', to: [1, 1], lines: linesAt(1, 1) }));
    l.act(act({ type: 'delete', cand: 'u1' }));
    l.act(act({ type: 'add', cand: 'u2', to: [2, 2], lines: linesAt(2, 2) }));
    assert.deepEqual(doc(l.model).nodes.map((n) => n[0]), [1, 3, 4, 6], 'the 5 a deleted NoR had is not given again');
    // on the image alone: the first NoR is 1, and the finder's four are 2 to 5 when it answers
    const alone = actionLog(N);
    alone.load([{ type: 'open', at: DAY }, { type: 'base', at: DAY, model: N.blank(IMAGE), from: { note: 'the image alone', blank: true } }]);
    alone.act(act({ type: 'add', cand: 'u1', to: [200, 100], lines: linesAt(200, 100) }));
    alone.act(act({ type: 'approve', cand: 'u1' }));
    assert.deepEqual([doc(alone.model).nodes.map((n) => n[0]), N.work(alone.model).approved], [[1], [1]]);
    alone.ran({ algorithm: { key: 'tl' }, output: N.identify(output()) });
    assert.deepEqual(doc(alone.model).nodes.map((n) => n[0]), [2, 4, 5, 1], 'the finder\'s in its order, then the one added');
    assert.deepEqual([N.work(alone.model).approved, ids(alone.model.added), alone.skipped.size], [[1], ['u1'], 0]);
    alone.act(act({ type: 'add', cand: N.nextAdded(alone.model), to: [300, 100], lines: linesAt(300, 100) }));
    assert.equal(doc(alone.model).nodes.at(-1)[0], 6);
  },
  'a candidate a filter failed is in the document once approved'() {
    assert.deepEqual(doc(run(start(), { type: 'approve', cand: 'c2' })).nodes.map((n) => n[0]), [1, 2, 3, 4]);
  },
  'a file of nodes read again has them as candidates under their numbers, numbered top to bottom, and counts on from the largest'() {
    const d = doc(run(run(start(), { type: 'add', cand: 'u1', to: [1, 1], lines: linesAt(1, 1) }), { type: 'delete', cand: 'c1' }));
    const m = N.load(JSON.parse(JSON.stringify(d)));
    assert.deepEqual([ids(m.cands), m.deleted, ids(m.added), N.nextAdded(m)], [['c3', 'c4', 'c5'], [], [], 'u1']);
    assert.equal(doc(run(m, { type: 'add', cand: 'u1', to: [9, 9], lines: linesAt(9, 9) })).nodes.at(-1)[0], 6, 'who made a node the file does not say; the next is one more than its largest');
    assert.deepEqual(m.cands.map((c) => c.n), [3, 2, 1], 'the one added stands at the top, then c4 above c3');
    assert.deepEqual([m.meta.size, m.meta.numbered], [[400, 300], 3]);
    assert.deepEqual(N.where(act({ type: 'approve', cand: 'c3' }), m), [75, 78, 85, 82]);
    assert.deepEqual([m.cands[0].x, m.cands[0].y], [80, 80], 'a node is at the middle of its red rectangle');
    const point = N.load({ image: IMAGE, nodes: [[2, 60, 40, 60, 40, 60, 40, 60, 40]], work: { approved: [2], checked: [] } });
    assert.deepEqual([point.cands[0].x, point.cands[0].y, point.cands[0].approved, 'lines' in point.cands[0]], [60, 40, true, false], 'a place alone is a candidate with no lines');
    // a file of the model's first version still reads
    const placed = N.load({ format: 'nor-model/1', image: IMAGE, nors: [{ id: 'c2', lines: linesAt(60, 40), checked: true }, { id: 'u1', lines: linesAt(90, 40), checked: false }], checked_areas: [[0, 0, 40, 30]] });
    assert.deepEqual([placed.cands[0].x, placed.cands[0].y, placed.cands[0].approved], [60, 40, true]);
    assert.deepEqual([doc(placed).nodes.map((n) => n[0]), N.work(placed)], [[2, 3], { approved: [2], checked: [{ kind: 'missed', box: [0, 0, 40, 30] }] }], 'its u1 is the number after its largest c');
  },
  'a /4 file read again has the model\'s candidates, and counts ids on from them'() {
    const m = N.load(before(run(run(start(), { type: 'add', cand: 'u1', to: [1, 1], lines: linesAt(1, 1) }), { type: 'delete', cand: 'c1' })));
    assert.deepEqual([ids(m.cands), m.deleted, ids(m.added), m.nextC, m.nextU], [['c2', 'c3', 'c4'], [], ['u1'], 5, 2]);
    assert.deepEqual(doc(m).nodes.map((n) => n[0]), [3, 4, 5], 'a candidate a filter failed, read from it, is not written back');
  },
  'a /2 file is read: what was marked right is approved, an added NoR is added, what was marked wrong is a rejected candidate'() {
    const labels = [
      { id: 3, x: 80, y: 80, label: 1, source: 'user', decision: 'approved', measured: 'approved', lines: linesAt(80, 80) },
      { id: 2, x: 50, y: 50, label: 0, source: 'user', decision: 'rejected', measured: null, lines: linesAt(50, 50) },
      { id: 5, kind: 'missing', origin: 'added by user', x: 200, y: 100, label: 1, source: 'user', radius_px: 12, lines: linesAt(200, 100) },
      { id: 6, kind: 'missing', origin: 'added by user', x: 220, y: 100, label: 0, source: 'user', radius_px: 12, lines: linesAt(220, 100) }];
    const m = N.load({ format: 'norfinder-ground-truth/2', image: IMAGE, finder: 'tl', finder_settings: {}, filters: { values: {}, off: [] }, labels });
    assert.deepEqual([ids(m.cands), m.cands[0].approved, m.cands[0].n, ids(m.deleted), m.deleted[0].approved, m.deleted[0].n, ids(m.added), m.added[0].approved], [['c1'], true, 3, ['c2'], undefined, 2, ['u1'], true]);
    assert.deepEqual(m.meta.size, [400, 300]);
    assert.deepEqual([m.nextC, m.nextU], [3, 2], 'a rejected candidate\'s id is taken; an added NoR marked wrong is not kept');
    assert.deepEqual([N.document(m).nodes.map((n) => n[0]), N.work(m).approved], [[1, 3], [1, 3]], 'its file keeps what remains, the added NoR numbered after the two candidates');
  },
  'a /4 file\'s next ids are kept, so an id given up before it was written is not given again after it is read'() {
    let m = start();
    m = run(run(run(m, { type: 'add', cand: 'u1', to: [1, 1], lines: linesAt(1, 1) }), { type: 'add', cand: 'u2', to: [2, 2], lines: linesAt(2, 2) }), { type: 'delete', cand: 'u2' });
    m = run(m, { type: 'delete', cand: 'c4' });
    const back = N.load(before(m));
    assert.deepEqual([ids(back.cands), ids(back.added), back.nextC, back.nextU], [['c1', 'c2', 'c3'], ['u1'], 5, 3]);
    assert.deepEqual(N.load({ ...before(m), next: undefined }).nextC, 4, 'a file without them counts on from its largest ids');
  },
  'undo and redo take each action back and forward'() {
    const l = log();
    const types = [{ type: 'approve', cand: 'c1' }, { type: 'delete', cand: 'c2' }, { type: 'set-lines', cand: 'c3', lines: { length: seg(80, 80, 14) } },
      { type: 'add', cand: 'u1', to: [200, 100], lines: linesAt(200, 100) }, { type: 'check-area', area: 7, on: true }, { type: 'undecide', cand: 'c1' }];
    for (const t of types) {
      const before = canonical(l.model);
      assert.ok(l.act(act(t)).model, t.type);
      const after = canonical(l.model);
      assert.notEqual(after, before, t.type);
      l.undo();
      assert.equal(canonical(l.model), before, `undo ${t.type}`);
      l.redo();
      assert.equal(canonical(l.model), after, `redo ${t.type}`);
    }
    assert.equal(l.count, types.length);
  },
  'delete then undo brings the candidate back with its lines'() {
    const l = log();
    l.act(act({ type: 'set-lines', cand: 'c4', lines: { red: seg(30, 70, 6) } }));
    l.act(act({ type: 'delete', cand: 'c4' }));
    l.undo();
    assert.deepEqual(cand_(l.model, 'c4').edited, { red: seg(30, 70, 6) });
    assert.deepEqual(l.model.deleted, []);
  },
  'a /3 file\'s checked areas, each an area of its grid, are read as their pixels'() {
    const three = { ...before(start(), 'norfinder-ground-truth/3'), grid: 10, areas: [4, 10] };
    delete three.checked;
    const m = N.load(JSON.parse(JSON.stringify(three)));
    assert.deepEqual(m.checked, [[160, 0, 200, 30], [360, 30, 400, 60]]);
    assert.ok(!('areas' in doc(m)) && !('grid' in doc(m)));
    const odd = N.load({ ...three, image: { ...IMAGE, width: 401, height: 299 }, areas: [0, 1] });
    assert.deepEqual(odd.checked, [[0, 0, 41, 30], [41, 0, 81, 30]], 'a pixel is in the area its column falls in, as the /3 scorer reads it');
  },
  'describe names the candidate by its number, and every action reads'() {
    const m = run(run(start(), { type: 'add', cand: 'u1', to: [812.4, 440.2], lines: linesAt(812, 440) }), { type: 'delete', cand: 'c4' });
    assert.equal(N.describe(act({ type: 'approve', cand: 'c3' }), 1, m), 'Approved #3');
    assert.equal(N.describe(act({ type: 'approve', cand: 'c3' }), 31, m), 'Approved 31 candidates');
    assert.equal(N.describe(act({ type: 'delete', cand: 'c4' }), 1, m), 'Deleted #4', 'a rejected candidate keeps its number');
    assert.equal(N.describe(act({ type: 'approve', cand: 'u1' }), 1, m), 'Approved #5', 'an added NoR is numbered after the finder\'s');
    assert.equal(N.describe(act({ type: 'set-lines', cand: 'c3', lines: { length: seg(1, 1, 1) } }), 1, m), 'Moved the length line of #3');
    assert.equal(N.describe(act({ type: 'set-lines', cand: 'c3', lines: { length: seg(1, 1, 1), red: seg(1, 1, 1) } }), 1, m), 'Moved the lines of #3');
    assert.equal(N.describe(act({ type: 'set-lines', cand: 'c3', lines: null }), 1, m), 'Reset the lines of #3');
    assert.equal(N.describe(act({ type: 'add', cand: 'u1', to: [812.4, 440.2] }), 1, m), 'Added a NoR at 812, 440');
    assert.equal(N.describe(act({ type: 'check-area', area: 7, on: true }), 1, m), 'No missed NoRs in area 8');
    assert.equal(N.describe(act({ type: 'check-area', area: 7, on: false }), 1, m), 'Took back no missed NoRs in area 8');
    assert.equal(N.describe(act({ type: 'undecide', cand: 'c3' }), 1, m), 'Took back the verdict on #3');
    assert.equal(N.describe(act({ type: 'approve', cand: 'c9' }), 1, m), 'Approved a candidate');
    assert.equal(N.describe(act({ type: 'delete', cand: 'u1' }), 1, run(m, { type: 'delete', cand: 'u1' })), 'Deleted an added NoR', 'a removed NoR has no number left to name');
    assert.equal(N.describe({ type: 'run', output: output() }), '4 candidates');
    for (const a of [{ type: 'approve', cand: 'c1' }, { type: 'undecide', cand: 'c1' }, { type: 'delete', cand: 'c1' }, { type: 'set-lines', cand: 'c1', lines: null },
      { type: 'add', cand: 'u1', to: [1, 1] }, { type: 'check-area', area: 1, on: true }]) assert.notEqual(N.describe(act(a), 3, m), N.describe(act(a), 1, m), a.type);
  },
  'where is the candidate\'s box in image pixels, an added NoR\'s lines\' box, an area\'s rectangle'() {
    const m = run(run(start(), { type: 'add', cand: 'u1', to: [200, 100], lines: linesAt(200, 100) }), { type: 'delete', cand: 'c4' });
    assert.deepEqual(N.where(act({ type: 'approve', cand: 'c3' }), m), [75, 78, 85, 82]);
    assert.deepEqual(N.where(act({ type: 'delete', cand: 'c4' }), m), [25, 68, 35, 72], 'a rejected candidate is still on the image');
    assert.deepEqual(N.where(act({ type: 'approve', cand: 'u1' }), m), [195, 98, 205, 102]);
    assert.equal(N.where(act({ type: 'approve', cand: 'c9' }), m), null);
    assert.equal(N.where({ type: 'run' }, m), null);
    assert.deepEqual(N.where(act({ type: 'check-area', area: 1, grid: 2, box: [200, 0, 400, 150], on: true }), m), [200, 0, 400, 150]);
    // one kept before checks named their box: area 0 is the top left of 10 × 10, area 10 the first of the second row, which runs back
    assert.deepEqual(N.where(act({ type: 'check-area', area: 0, on: true }), m), [0, 0, 40, 30]);
    assert.deepEqual(N.where(act({ type: 'check-area', area: 10, on: true }), m), [360, 30, 400, 60]);
    assert.deepEqual(N.where(act({ type: 'check-area', area: 19, on: true }), m), [0, 30, 40, 60]);
  },
  'a model holds the page\'s candidates only when each is there by its id at its place, and none more'() {
    const m = run(start(), { type: 'delete', cand: 'c2' });
    const page = [...m.cands, ...m.deleted].map((c) => ({ i: c.i, id: c.id, x: c.x + .2, y: c.y - .2 }));
    assert.equal(N.holds(m, page), true, 'kept and rejected alike, places rounded');
    assert.equal(N.holds(m, page.map((c) => (c.id === 'c3' ? { ...c, x: c.x + 7 } : c))), false, 'the same id at another place is another candidate');
    assert.equal(N.holds(m, [...page, { i: 9, id: 'c5', x: 1, y: 1 }]), false, 'a candidate the model does not know');
    assert.equal(N.holds(m, page.slice(1)), false, 'a candidate the page does not have');
    assert.equal(N.holds(m, page.map((c) => (c.id === 'c1' ? { ...c, id: 'c7' } : c))), false, 'another id');
  },
  'lines changed in several rows folded into one are not said to be of several candidates'() {
    assert.equal(N.describe(act({ type: 'set-lines', cand: 'c3', lines: null }), 2, start()), 'Changed lines 2 times');
  },
  'a check against the document it replays to says verified'() {
    const out = N.identify(output());
    return check(N, [{ type: 'open', at: DAY }, { type: 'run', at: DAY, output: out }, act({ type: 'delete', cand: 'c2' })],
      doc(run(N.start(out), { type: 'delete', cand: 'c2' })), { now: () => DAY }).then((r) => assert.equal(r.replay, 'verified'));
  },
};

tests['the model is final once every candidate is decided, every added NoR approved and every pixel checked (req/shell/ground-truth/final)'] = () => {
  let m = start();
  assert.equal(N.final(m), false, 'the finder\'s output alone is not final');
  m = run(run(run(m, { type: 'approve', cand: 'c1' }), { type: 'delete', cand: 'c2' }), { type: 'approve', cand: 'c3' });
  assert.equal(N.final(run(m, { type: 'check-area', area: 0, on: true, box: [0, 0, 400, 300] })), false, 'a candidate with no verdict is not final');
  m = run(m, { type: 'approve', cand: 'c4' });
  assert.equal(N.final(m), false, 'nothing checked for missed NoRs is not final');
  m = run(run(m, { type: 'check-area', area: 0, on: true, box: [0, 0, 200, 300] }), { type: 'check-area', area: 1, on: true, box: [200, 0, 400, 150] });
  assert.equal(N.final(m), false, 'a quarter of the image not checked is not final');
  m = run(m, { type: 'check-area', area: 2, on: true, box: [200, 150, 400, 300] });
  assert.equal(N.final(m), true, 'every candidate decided and every pixel checked, under any areas');
  const added = run(m, { type: 'add', cand: 'u1', to: [100, 100], lines: linesAt(100, 100) });
  assert.equal(N.final(added), false, 'a NoR added and not yet approved is not final');
  assert.equal(N.final(run(added, { type: 'approve', cand: 'u1' })), true);
  assert.equal(N.final(N.load(N.blank(IMAGE))), false, 'nothing decided is not final');
};

let n = 0;
for (const [name, fn] of Object.entries(tests)) { await fn(); n++; console.log('ok', name); }
assert.equal(n, Object.keys(tests).length);
