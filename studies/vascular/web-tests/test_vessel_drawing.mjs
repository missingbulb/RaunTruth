// What drawing the model takes (req/vascular/model/view) from the model alone (web/model/drawing.js): its segments'
// curves are sampled once and kept while what they are drawn from holds, the points at their ends and either side of
// them and the radius at each end, so an edit samples anew only the segments it reshaped, and the curves kept are the
// ones sampled afresh, bit for bit, through moves, attaches, deletions and a junction forming at a segment's end; and a
// junction is looked at from the side its straightest pair of branches runs across.
// Run: node web-tests/test_vessel_drawing.mjs
import assert from 'node:assert/strict';
import * as Mo from '../web/model/model.js';
import { SAMPLES, besideJunction, counted, samples } from '../web/model/drawing.js';
import { freezing } from './frozen.mjs';
import { vesselModel } from './drawn_models.mjs';

// a vessel from tip 1 to tip 2 through curve points 5, 6 and 7, its width growing along it so that a junction forming at
// 7 changes the radius the kept segment 6 - 7 has there; and a vessel from tip 3 to tip 4, whose tips are dropped on it:
// 3 on the segment 5 - 6, then 4 on the curve point 7
const FILE = vesselModel({
  nodes: [[1, 0, 0, 0, 1], [2, 60, 0, 0, 3], [3, 25, 30], [4, 50, 30]],
  edges: [{ id: 1, a: 1, b: 2, via: [[5, 15, 2, 1.5], [6, 30, 0, 2], [7, 45, -2, 2.5]].map(([id, x, y, r]) => ({ id, x, y, z: 1, r })) },
    { id: 2, a: 3, b: 4 }],
});
const Mf = freezing(Mo);

// every segment's curve sampled through the cache, each the same as a fresh sampling
const all = (m) => m.segments.map((_, i) => samples(m, i));
function sameAsFresh(m, what) {
  m.segments.forEach((_, i) => assert.deepEqual(samples(m, i), Mo.sampleSegment(m, i, SAMPLES), `${what}: segment ${m.segments[i].id} is drawn as sampled afresh`));
}
const sampledBy = (fn) => { const k = counted.samples; fn(); return counted.samples - k; };

const m0 = Mf.parse(FILE), n = m0.segments.length;
const segment = (m, a, b) => m.segments.findIndex((s) => (s.a === a && s.b === b) || (s.a === b && s.b === a));
assert.equal(sampledBy(() => all(m0)), n, 'the first frame samples every segment');
assert.equal(sampledBy(() => all(m0)), 0, 'the next samples none');
sameAsFresh(m0, 'the model as read');

assert.equal(sampledBy(() => all(structuredClone(m0))), 0, 'nor a copy of it, as a panel is handed each model');

// a curve point moved: the segments it shapes alone are sampled anew
const bend = 5, at = Mo.nodesOf(m0).get(bend);
const m1 = Mf.moveNode(m0, bend, { x: at.x + 3, y: at.y, z: at.z });
const anew = sampledBy(() => all(m1));
assert.equal(anew, 3, `a curve point moved samples only the three segments it shapes, 1 - 5, 5 - 6 and 6 - 7: ${anew} of ${n}`);
sameAsFresh(m1, 'a curve point moved');

// a tip dropped onto another vessel: a junction forms there, its radius changing the ends of segments it did not replace
const m2 = Mf.attach(m1, 3, { segment: segment(m1, 5, 6), t: .5 });
assert.notEqual(m2, m1, 'the tip attaches');
sampledBy(() => all(m2));
sameAsFresh(m2, 'a tip attached, a junction formed');

// a tip dropped onto a curve point of another vessel: that point becomes a junction, and a segment ending there, which
// the edit keeps as it was, takes its radius there from its other end
const m3 = Mf.attach(m2, 4, { node: 7 }), kept = m2.segments[segment(m2, 6, 7)];
assert.ok(m3.segments.includes(kept), 'the edit keeps the segment 6 - 7');
assert.notEqual(Mo.segmentRadii(m3, m3.segments.indexOf(kept)).join(), Mo.segmentRadii(m2, m2.segments.indexOf(kept)).join(), 'its radius at 7 changes');
sampledBy(() => all(m3));
sameAsFresh(m3, 'a junction formed at the end of a segment the edit kept');

// a segment and a point deleted
sameAsFresh(Mf.deleteSegment(m2, m2.segments.findIndex(Mo.live)), 'a segment deleted');
const j = [...Mo.degrees(m2, Mo.live)].find(([, k]) => k >= 3)[0];
sameAsFresh(Mf.deleteNode(m2, j), 'a junction deleted');

// a junction with a vessel running on along y and a branch off it: level along the vessel, close enough to tell the two apart
const cross = Mf.parse(vesselModel({ um_per_px: .5, nodes: [[1, 20, 20, 3, 1], [2, 20, 5, 3], [3, 20, 40, 3], [4, 35, 20, 0]], edges: [{ id: 1, a: 2, b: 1 }, { id: 2, a: 1, b: 3 }, { id: 3, a: 1, b: 4 }] }));
const beside = besideJunction(cross, 1);
assert.deepEqual([beside.at, beside.half, Math.abs(beside.along)], [{ x: 40, y: 40, z: 3 }, 20, Math.PI / 2]);
const wide = Mf.parse(vesselModel({ um_per_px: .5, nodes: [[1, 20, 20, 3, 4], [2, 20, 5, 3], [3, 20, 40, 3], [4, 35, 20, 0]], edges: [{ id: 1, a: 2, b: 1 }, { id: 2, a: 1, b: 3 }, { id: 3, a: 1, b: 4 }] }));
assert.equal(besideJunction(wide, 1).half, 64, 'a wide one from farther');
console.log(`ok the model's curves are sampled once each and kept through edits, ${n} segments; a junction is seen from the side`);
