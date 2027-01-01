// An edit to the vessel model shares every point and segment it did not change (req/vascular/model/edits-share): each
// edit's new points and segments are only those it made or changed, and a segment is new whenever a point its curve
// passes through or bends towards moves, or a point at its end changes width.
// Run: node web-tests/test_model_shares.mjs
import assert from 'node:assert/strict';
import * as Mo from '../web/model/model.js';
import { applied, changeOf } from '../../../web/sandbox/model_change.js';
import { vesselModel } from './drawn_models.mjs';

// a junction 1 of three branches: a vessel to tip 2 through curve points 7, 8 and 9, so that 8 is a bend between two
// curve points and 7 - 8 a segment inside a vessel; a vessel to tip 3, the branch a junction split leaves over; and an
// old run's doubt to 4 through 10, a piece of two segments a verdict takes whole
const FILE = vesselModel({
  nodes: [[1, 50, 50], [2, 90, 50], [3, 50, 10], [4, 10, 50]],
  edges: [{ id: 1, a: 1, b: 2, via: [7, 8, 9].map((id, k) => ({ id, x: 60 + 10 * k, y: 50 + (k % 2) * 4, z: 0, r: 2 })) },
    { id: 2, a: 1, b: 3 },
    { id: 3, a: 1, b: 4, state: 'candidate', confidence: .3, via: [{ id: 10, x: 30, y: 46, z: 0, r: 2 }] }],  // word-ban waived: an old run's own state
});
const model = () => Mo.parse(FILE);
const sorted = (xs) => [...xs].sort((a, b) => a - b);

// the points and segments of o that m does not hold, by id
function fresh(m, o) {
  const ns = new Set(Mo.nodesOf(m).values()), ss = new Set(m.segments);
  return { nodes: sorted([...Mo.nodesOf(o).values()].filter((n) => !ns.has(n)).map((n) => n.id)), segments: sorted(o.segments.filter((s) => !ss.has(s)).map((s) => s.id)) };
}
const at = (m, id) => m.segments.filter((s) => s.a === id || s.b === id);
const inside = (m) => new Set(Mo.edges(m).flatMap((e) => e.ids.slice(1, -1)));
// the segments whose curve a point shapes: those ending there, and past a point inside an edge, the next one along
function shaped(m, id) {
  const mid = inside(m), out = new Set(at(m, id));
  for (const s of at(m, id)) { const q = s.a === id ? s.b : s.a; if (mid.has(q)) for (const t of at(m, q)) out.add(t); }
  return sorted([...out].map((s) => s.id));
}
const m0 = model(), segment = (a, b) => m0.segments.findIndex((s) => (s.a === a && s.b === b) || (s.a === b && s.b === a));
const bend = 8, tip = 2, junction = 1, doubt = segment(1, 10), vessel = segment(7, 8);
assert.equal(Mo.kind(m0.segments[doubt]), 'doubt');
assert.equal(Mo.degrees(m0, Mo.live).get(junction), 3);

const tests = {
  'moving a point makes it new, and the segments whose curve it shapes'() {
    for (const id of [bend, tip]) {
      const m = model(), o = Mo.moveNode(m, id, { x: 1, y: 2, z: 3 });
      assert.deepEqual(fresh(m, o), { nodes: [id], segments: shaped(m, id) }, `point ${id}`);
    }
  },
  'a width set makes the point new, and the segments ending there'() {
    const m = model(), o = Mo.setWidths(m, [[bend, { um: 3, how: 'measured' }]]);
    assert.deepEqual(fresh(m, o), { nodes: [bend], segments: sorted(at(m, bend).map((s) => s.id)) });
  },
  'a verdict makes new only the segments it is on, and keeps the points'() {
    const m = model(), o = Mo.decide(m, [vessel], 'accepted');
    assert.deepEqual(fresh(m, o), { nodes: [], segments: [m.segments[vessel].id] });
    assert.equal(o.points, m.points, 'the same points');
    const r = Mo.review(m, doubt, 'rejected');
    assert.deepEqual(fresh(m, r), { nodes: [], segments: Mo.piece(m, doubt).map((k) => m.segments[k].id).sort((a, b) => a - b) });
    assert.equal(r.points, m.points);
  },
  'a junction found right, or not to be told, keeps every point and segment'() {
    const m = model();
    for (const o of [Mo.checkJunction(m, junction), Mo.markUnclear(m, junction)]) {
      assert.notEqual(o, m, 'a new model');
      assert.equal(o.points, m.points);
      assert.equal(o.segments, m.segments);
    }
  },
  'a segment deleted, or a point, leaves the rest as they were'() {
    const m = model(), o = Mo.deleteSegment(m, vessel);
    assert.deepEqual(fresh(m, o), { nodes: [], segments: [] });
    assert.equal(o.segments.length, m.segments.length - 1);
    assert.equal(o.points, m.points, 'no point left alone, so none goes');
    const p = Mo.deleteNode(m, junction);
    assert.deepEqual(fresh(m, p), { nodes: [], segments: [] });
    assert.ok(!Mo.nodesOf(p).has(junction));
  },
  'a split makes new the point and the two halves only'() {
    const m = model(), [o, id] = Mo.splitSegment(m, vessel, .5);
    assert.deepEqual(fresh(m, o).nodes, [id]);
    assert.equal(fresh(m, o).segments.length, 2);
    const c = Mo.cutSegment(m, vessel, .3, .6);
    assert.equal(fresh(m, c).nodes.length, 2);
    assert.equal(fresh(m, c).segments.length, 2);
  },
  'a junction split makes new its vessels\' ends and points only'() {
    const m = model(), o = Mo.splitJunction(m, junction);
    assert.equal(fresh(m, o).nodes.length, 2, 'one point for the pair running through, one for the branch left over');
    assert.equal(fresh(m, o).segments.length, 3);
  },
  'a bend removed, or a vessel drawn, makes new only the segment drawn'() {
    const m = model(), o = Mo.removeBend(m, bend);
    assert.deepEqual([fresh(m, o).nodes, fresh(m, o).segments.length], [[], 1]);
    const [d, to] = Mo.drawSegment(m, { node: tip }, { point: { x: 1, y: 1, z: 1 } });
    assert.deepEqual([fresh(m, d).nodes, fresh(m, d).segments.length], [[to], 1]);
  },
  'the model passes between the parts of the study as plain data, an edit as what it changed, its points found there too'() {
    const m = model(), there = applied(null, structuredClone(changeOf(null, m)));
    const o = Mo.moveNode(Mo.deleteNode(Mo.splitSegment(m, vessel, .5)[0], bend), junction, { x: 52, y: 48, z: 0 });
    const got = applied(there, structuredClone(changeOf(m, o)));
    assert.deepEqual(Mo.toJSON(got), Mo.toJSON(o));
    assert.deepEqual([...Mo.nodesOf(got)], [...Mo.nodesOf(o)], 'each by its id, in their order');
    assert.ok(!Mo.nodesOf(got).has(bend));
    assert.equal(Mo.nodesOf(got).get(tip), Mo.nodesOf(there).get(tip), 'a point not changed the same object');
    assert.deepEqual(Mo.toJSON(Mo.deleteNode(got, tip)), Mo.toJSON(Mo.deleteNode(o, tip)), 'and edited on from there');
  },
};

let n = 0;
for (const [name, fn] of Object.entries(tests)) { fn(); n++; console.log('ok', name); }
assert.equal(n, 9);
