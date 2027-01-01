// req/nor/nodes/derived-not-mirrored: the NoR Finder's nodes as its page lists and draws them (web/model/nodes.js),
// on a finder's answer and a model built here, every input frozen through: a function that wrote what it was given throws.
// Run: node studies/nor/web-tests/test_nodes.mjs
import assert from 'node:assert/strict';
import * as N from '../web/model/gt_actions.js';
import * as C from '../web/model/nodes.js';

const frozen = (x) => { if (x && typeof x === 'object' && !ArrayBuffer.isView(x)) { Object.values(x).forEach(frozen); Object.freeze(x); } return x; };
const level = (x, y, a) => [[x - a / 2, y], [x + a / 2, y]];
const linesAt = (x, y) => ({ length: level(x, y, 10), red: level(x, y, 4), width: [[x, y - 2], [x, y + 2]] });
const IMAGE = { name: 'slide.tif', sha256: 'ab'.repeat(32), width: 400, height: 300, um_per_px: null, location: { source: 'local' } };
// the finder's answer: four nodes in blocks of 4 × 3 pixels, the second failed by it, the third's block empty
const block = [0, 1, 1, 0, 0, 2, 2, 0, 0, 0, 0, 0];
const seg = Uint8Array.from([...block, ...block, ...new Array(12).fill(0), ...block]);
const answer = (i, cx, cy, fail = null) => ({ i, off: 12 * i, h: 3, w: 4, x0: cx - 2, y0: cy - 1, cx, cy, fail, lines: linesAt(cx, cy), m: { length: 10, red_length: 4, width: 4, red_over_length: .4, length_over_width: 2.5 } });
const META = frozen({ finder: 'tl', cands: [answer(0, 40, 90), answer(1, 50, 10, 'dim'), answer(2, 60, 60), answer(3, 20, 30)] });

const tests = {
  'a run numbers the NoRs the finder passes top to bottom, its box tight on the block, an id each in its order'() {
    const run = C.detected(META, seg);
    assert.deepEqual(run.order.map((c) => c.i), [3, 0], 'the failed one and the one with no pixel are not NoRs');
    assert.deepEqual([...run.numbers], [[3, 1], [0, 2]]);
    assert.deepEqual(run.order.map((c) => c.id), ['c2', 'c1'], 'ids in the finder\'s order');
    assert.deepEqual(run.spots[0].bb, [39, 89, 41, 91]);
    assert.equal(run.spots[1].id, undefined, 'a spot that is no NoR has no id');
    assert.ok(Object.isFrozen(run) && Object.isFrozen(run.order) && Object.isFrozen(run.spots[0]));
  },
  'the run as the log keeps it is the model the page aligns with; another model is adopted, numbered as it says'() {
    const run = C.detected(META, seg), out = C.outputOf(run, IMAGE);
    assert.deepEqual(out.cands.map((c) => [c.i, c.n]), [[0, 2], [3, 1]]);
    const m = frozen(N.start(N.identify(out)));
    assert.ok(C.aligned(m, run), 'the model of the run holds its nodes');
    const other = frozen(N.load({ image: IMAGE, nodes: [[1, 10, 50, 20, 50, 13, 49, 17, 51], [2, 10, 20, 20, 20, 13, 19, 17, 21]] }));
    assert.ok(!C.aligned(other, run), 'one of another run does not');
    assert.ok(C.aligned(frozen(N.load(N.blank(IMAGE))), null) && !C.aligned(other, null), 'with no run, a model of no node is the page\'s, one of some is not');
    const took = C.adopted(other);
    assert.ok(took.meta.drafted && C.aligned(other, took));
    assert.deepEqual(took.order.map((c) => [c.i, took.numbers.get(c.i)]), [[1, 1], [0, 2]], 'numbered top to bottom as the model has them');
    assert.equal(C.outline(took.spots[0], took.spots[0].blk, 1), '', 'no outline: the log keeps no block');
  },
  'a verdict, a line moved and a NoR added are read from the model; the finalists follow'() {
    const run = C.detected(META, seg), m0 = frozen(N.start(N.identify(C.outputOf(run, IMAGE))));
    const at = (m, a) => frozen(N.run(m, { at: '2026-12-11T00:00:00.000Z', ...a }));
    let m = at(m0, { type: 'delete', cand: 'c2' });
    assert.equal(C.result(m, 3), C.BY_YOU); assert.equal(C.verdictOf(m, run.spots[3]), 'out');
    assert.deepEqual(C.finalists(m, run).passes.map((c) => c.i), [0]);
    assert.equal(C.finalists(m, run), C.finalists(m, run), 'the same model and run, the same finalists');
    m = at(m, { type: 'set-lines', cand: 'c1', lines: { length: level(40, 90, 16) } });
    assert.equal(C.linesOf(m, run.spots[0]).length[1][0], 48);
    assert.equal(C.measured(m, run.spots[0]), 'adjusted');
    assert.equal(C.measures(m, run.spots[0], .5)[0][1], 8, 'the length as moved, in µm');
    m = at(m, { type: 'add', cand: N.nextAdded(m), to: [100, 100], lines: linesAt(100, 100) });
    const [u1] = C.addedNodes(m);
    assert.deepEqual([u1.id, u1.cx, u1.cy, u1.verdict, C.numOf(run, u1), C.nameOf(run, u1)], ['u1', 100, 100, null, 3, '#3']);
    assert.equal(C.nodeOf(m, run, 'u1'), u1); assert.equal(C.nodeOf(m, run, 'c1'), run.spots[0]); assert.equal(C.nodeOf(m, run, 'c9'), null); assert.equal(C.nodeOf(m, run, null), null);
    const m2 = at(m, { type: 'approve', cand: 'c1' });
    assert.equal(C.addedNodes(m2)[0], u1, 'an added NoR untouched keeps its object');
    const m3 = at(m2, { type: 'approve', cand: 'u1' });
    assert.notEqual(C.addedNodes(m3)[0], u1); assert.equal(C.addedNodes(m3)[0].verdict, 'in');
    assert.equal(C.modelNode(m3, 0), m3.nodes.find((c) => c.i === 0));
  },
  'the nodes on show follow the model: the finder\'s answer while the model holds its nodes, else the model\'s own'() {
    const nodes = C.onShow(), answer = frozen({ meta: META, bytes: null }), whole = { ...answer, bytes: seg };
    assert.equal(nodes(null, null), null);
    const empty = frozen(N.load(N.blank(IMAGE)));
    assert.equal(nodes(empty, null), null, 'a model of no node, before any run');
    assert.equal(nodes(empty, whole), null, 'and as the answer comes, before the log has it');
    const m = frozen(N.start(N.identify(C.outputOf(C.detected(META, seg), IMAGE)))), run = nodes(m, whole);
    assert.equal(run.meta, META);
    const rejected = frozen(N.run(m, { type: 'delete', cand: 'c1', at: '2026-12-11T00:00:00.000Z' }));
    assert.equal(nodes(rejected, whole), run, 'an action on it: the same nodes');
    const other = frozen(N.load({ image: IMAGE, nodes: [[1, 10, 50, 20, 50, 13, 49, 17, 51]] })), took = nodes(other, whole);
    assert.ok(took.meta.drafted && C.aligned(other, took), 'another model\'s own nodes');
    assert.equal(nodes(m, whole).meta, META, 'and the answer\'s again where the model is its own again');
    assert.ok(nodes(m, null) && C.onShow()(m, null).meta.drafted, 'with no answer, the model\'s own');
  },
  'the finder has run once its own answer is in, not another finder\'s'() {
    const answer = { meta: META, bytes: seg, by: 'tl' };
    assert.deepEqual([C.ranBy(answer, 'tl'), C.ranBy(answer, 'rf'), C.ranBy(answer, undefined), C.ranBy(null, 'tl')], [true, false, false, false]);
  },
  'typical lines: the finalists\' medians, else the lab\'s NoR'() {
    assert.equal(C.dist(C.typicalLines([], 50, 50).length), 25);
    const run = C.detected(META, seg);
    assert.equal(C.dist(C.typicalLines(run.order, 50, 50).length), 10);
  },
  'no model: nothing decided, nothing added'() {
    assert.deepEqual([C.verdicts(null).size, C.edits(null).size, C.added(null).length, C.addedNodes(null).length, C.checked(null).length], [0, 0, 0, 0, 0]);
    assert.equal(C.finalists(null, null), null);
  },
};

let failed = 0;
for (const [name, t] of Object.entries(tests)) {
  try { t(); console.log('ok', name); } catch (e) { failed++; console.log('FAIL', name, '\n', e); }
}
process.exit(failed ? 1 : 0);
