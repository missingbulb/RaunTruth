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
  'the document is the NoRs there, each checked once approved, and the checked areas, and the same twice'() {
    let m = start();
    m = run(m, { type: 'approve', cand: 'c1' });
    m = run(m, { type: 'delete', cand: 'c3' });
    m = run(m, { type: 'set-lines', cand: 'c4', lines: { length: seg(30, 70, 14) } });
    m = run(m, { type: 'add', cand: 'u1', to: [200, 100], lines: linesAt(200, 100) });
    m = run(m, { type: 'check-area', area: 4, grid: 10, box: [160, 0, 200, 30], on: true });
    const d = doc(m);
    assert.equal(d.format, 'nor-model/1');
    assert.deepEqual(Object.keys(d).sort(), ['checked_areas', 'format', 'image', 'nors']);
    assert.deepEqual(ids(d.nors), ['c1', 'c4', 'u1'], 'a rejected candidate and one a filter failed are absent');
    assert.deepEqual(d.nors.map((n) => n.checked), [true, false, false]);
    assert.deepEqual(d.nors[1].lines, { ...linesAt(30, 70), length: seg(30, 70, 14) }, 'the tagger\'s lines over the finder\'s');
    assert.deepEqual([d.checked_areas, d.image.name], [[[160, 0, 200, 30]], 'slide.tif']);
    assert.equal(canonical(doc(m)), canonical(d));
    assert.equal(canonical(doc(N.load(JSON.parse(JSON.stringify(d))))), canonical(d), 'read again, it is the same file');
  },
  'a candidate a filter failed is in the document once approved'() {
    assert.deepEqual(ids(doc(run(start(), { type: 'approve', cand: 'c2' })).nors), ['c1', 'c2', 'c3', 'c4']);
  },
  'a model file read again has its NoRs, numbered top to bottom, and counts ids on from the largest'() {
    const d = doc(run(run(start(), { type: 'add', cand: 'u1', to: [1, 1], lines: linesAt(1, 1) }), { type: 'delete', cand: 'c1' }));
    const m = N.load(JSON.parse(JSON.stringify(d)));
    assert.deepEqual([ids(m.cands), m.deleted, ids(m.added), m.nextC, m.nextU], [['c3', 'c4'], [], ['u1'], 5, 2]);
    assert.deepEqual(m.cands.map((c) => c.n), [2, 1], 'c4 stands above c3');
    assert.deepEqual([m.meta.size, m.meta.numbered, N.numberOf(m, 'u1')], [[400, 300], 2, 3]);
    assert.deepEqual(N.where(act({ type: 'approve', cand: 'c3' }), m), [75, 78, 85, 82]);
    const placed = N.load({ format: 'nor-model/1', image: IMAGE, nors: [{ id: 'c2', lines: linesAt(60, 40), checked: true }] });
    assert.deepEqual([placed.cands[0].x, placed.cands[0].y, placed.cands[0].approved], [60, 40, true], 'a NoR with no point of its own is at the middle of its red line');
  },
  'a /4 file read again has the model\'s candidates, and counts ids on from them'() {
    const m = N.load(before(run(run(start(), { type: 'add', cand: 'u1', to: [1, 1], lines: linesAt(1, 1) }), { type: 'delete', cand: 'c1' })));
    assert.deepEqual([ids(m.cands), m.deleted, ids(m.added), m.nextC, m.nextU], [['c2', 'c3', 'c4'], [], ['u1'], 5, 2]);
    assert.deepEqual(ids(doc(m).nors), ['c3', 'c4', 'u1'], 'a candidate a filter failed, read from it, is not written back');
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
    assert.deepEqual(N.document(m).nors.map((c) => [c.id, c.checked]), [['c1', true], ['u1', true]], 'its file keeps what remains');
    assert.equal(N.document(m).format, 'nor-model/1');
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
