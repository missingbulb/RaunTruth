// The vessel-model edits the 3D MicroViewer offers, on small drawn models.
// Run: node tests/test_vessel_model_edits.mjs
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import * as MoModule from '../web/model/model.js';
import { freezing } from './frozen.mjs';
// every model handed to an edit frozen, so one written in place throws
const Mo = freezing(MoModule);

const base = (nodes, segments) => ({ format: 'vessel-model/2', source: 'acme.tif', slices: 4, size_px: [100, 100], um_per_px: 1,
  nodes: nodes.map(([id, x, y, z]) => ({ id, x, y, z })),
  edges: segments.map(([a, b, state, probability]) => ({ a, b, ...(state && { state }), ...(probability != null && { probability }) })) });
// an old run's mark on a vessel it was not sure of, which keeps its meaning when read
const OLD_DOUBT = 'candidate';  // word-ban waived: an old run's own state
// a vessel 1-2-3 along y = 0, and an old run's two-segment doubt 2-4-5 branching off its middle
const branching = () => Mo.parse(base([[1, 0, 0, 0], [2, 10, 0, 0], [3, 20, 0, 0], [4, 10, 10, 0], [5, 10, 20, 0]],
  [[1, 2, 'vessel', .9], [2, 3, 'vessel', .9], [2, 4, OLD_DOUBT, .4], [4, 5, OLD_DOUBT, .4]]));
const states = (m) => m.segments.map((s) => `${Math.min(s.a, s.b)}-${Math.max(s.a, s.b)}:${Mo.kind(s)}`).sort();
const SAMPLE = JSON.parse(readFileSync(new URL('./fixtures/format-v2-sample.vessels.json', import.meta.url)));
const round = (v) => Math.round(v * 1e9) / 1e9;
const pairs = (m) => m.segments.map(({ a, b }) => [Math.min(a, b), Math.max(a, b)].join('-')).sort();

const tests = {
  'a model whose point ids are not numbers numbers the points it adds, a second add as the first'() {
    const named = Mo.parse(base([['a', 0, 0, 0], ['b', 10, 0, 0]], [['a', 'b']]));
    const [once, first] = Mo.splitSegment(named, 0, .5), [, second] = Mo.splitSegment(once, 0, .5);
    assert.ok(Number.isInteger(first) && Number.isInteger(second) && first !== second, `${first}, ${second}`);
  },
  'parse refuses a file that is not a model, and one naming a missing point'() {
    assert.throws(() => Mo.parse({ format: 'x' }), Mo.ModelError);
    for (const format of ['vessel-model/1', 'vessel-model/3']) assert.throws(() => Mo.parse({ ...base([[1, 0, 0, 0], [2, 1, 0, 0]], [[1, 2]]), format }), Mo.ModelError, format);
    assert.throws(() => Mo.parse({ ...base([], []), slices: 0 }), Mo.ModelError);
    assert.throws(() => Mo.parse({ ...base([], []), size_px: [1] }), Mo.ModelError);
    assert.throws(() => Mo.parse(base([[1, 0, 0, null]], [])), Mo.ModelError);
    assert.throws(() => Mo.parse(base([[1, 0, 0, 0]], [[1, 9]])), Mo.ModelError);
  },
  'parse drops repeated and self segments and unconnected points'() {
    const m = Mo.parse(base([[1, 0, 0, 0], [2, 1, 0, 0], [3, 5, 5, 0]], [[1, 2], [2, 1], [1, 1]]));
    assert.deepEqual(pairs(m), ['1-2']);
    assert.equal(Mo.nodesOf(m).has(3), false);
  },
  'edits leave the model they were given unchanged'() {
    const m = Mo.parse(base([[1, 0, 0, 0], [2, 10, 0, 0]], [[1, 2]]));
    const o = Mo.moveNode(m, 2, { x: 3, y: 4, z: 1 });
    assert.deepEqual(Mo.nodesOf(m).get(2), { id: 2, x: 10, y: 0, z: 0 });
    assert.deepEqual(Mo.nodesOf(o).get(2), { id: 2, x: 3, y: 4, z: 1 });
  },
  'deleting a segment drops the points it leaves alone'() {
    const m = Mo.parse(base([[1, 0, 0, 0], [2, 10, 0, 0], [3, 20, 0, 0]], [[1, 2], [2, 3]]));
    const o = Mo.deleteSegment(m, 1);
    assert.deepEqual(pairs(o), ['1-2']);
    assert.deepEqual([...Mo.nodesOf(o).keys()].sort(), [1, 2]);
  },
  'deleting a junction point removes all its segments'() {
    const m = Mo.parse(base([[1, 50, 50, 0], [2, 40, 50, 0], [3, 60, 50, 0], [4, 50, 40, 0]], [[1, 2], [1, 3], [1, 4]]));
    const o = Mo.deleteNode(m, 1);
    assert.equal(o.segments.length, 0); assert.equal(Mo.nodesOf(o).size, 0);
  },
  'removing a bend joins its neighbours'() {
    const m = Mo.parse(base([[1, 0, 0, 0], [2, 10, 5, 0], [3, 20, 0, 0]], [[1, 2], [2, 3]]));
    assert.deepEqual(pairs(Mo.removeBend(m, 2)), ['1-3']);
  },
  'a crossing junction splits into two vessels passing through, each at its own depth'() {
    // an X: 2-1-3 runs left to right at depth 0, 4-1-5 top to bottom at depth 3
    const m = Mo.parse(base([[1, 50, 50, 1], [2, 40, 50, 0], [3, 60, 50, 0], [4, 50, 40, 3], [5, 50, 60, 3]],
      [[1, 2], [1, 4], [1, 3], [1, 5]]));
    const o = Mo.splitJunction(m, 1), deg = Mo.degrees(o);
    assert.equal(Mo.nodesOf(o).has(1), false);
    const mids = [...Mo.nodesOf(o).values()].filter((n) => deg.get(n.id) === 2);
    assert.equal(mids.length, 2);
    assert.deepEqual(mids.map((n) => Mo.neighbours(o, n.id).sort((a, b) => a - b).join(',')).sort(), ['2,3', '4,5']);
    assert.deepEqual(mids.map((n) => n.z).sort(), [0, 3]);
  },
  'a split Y keeps the straight pair and detaches the third branch as a tip'() {
    const m = Mo.parse(base([[1, 50, 50, 0], [2, 40, 50, 0], [3, 60, 50, 0], [4, 55, 40, 0]], [[1, 2], [1, 3], [1, 4]]));
    const o = Mo.splitJunction(m, 1), s = Mo.stats(o);
    assert.equal(s.junctions, 0); assert.equal(s.tips, 4); assert.equal(o.segments.length, 3);
    const tip = [...Mo.nodesOf(o).values()].find((n) => Mo.neighbours(o, n.id)[0] === 4 && Mo.degrees(o).get(n.id) === 1);
    assert.ok(tip.y < 50 && tip.y > 40, 'the detached tip sits back from the crossing');
  },
  'connecting two points adds one segment, and never a repeated one'() {
    const m = Mo.parse(base([[1, 0, 0, 0], [2, 10, 0, 0], [3, 30, 0, 0], [4, 40, 0, 0]], [[1, 2], [3, 4]]));
    const o = Mo.connect(m, { node: 2 }, { node: 3 });
    assert.deepEqual(pairs(o), ['1-2', '2-3', '3-4']);
    assert.equal(Mo.connect(o, { node: 2 }, { node: 3 }), o);
  },
  'a tip dropped on another vessel\'s point attaches there: its segment ends on that point, the tip gone'() {
    // a vessel 1-2 whose tip 2 stops short of the vessel 3-4-5
    const m = Mo.parse(base([[1, 0, 0, 0], [2, 8, 0, 1], [3, 10, -10, 0], [4, 10, 0, 0], [5, 10, 10, 0]], [[1, 2, 'vessel', .9], [3, 4], [4, 5]]));
    const o = Mo.attach(m, 2, { node: 4 });
    assert.equal(Mo.nodesOf(o).has(2), false);
    assert.deepEqual(pairs(o), ['1-4', '3-4', '4-5']);
    assert.equal(o.segments.find((s) => Math.min(s.a, s.b) === 1).probability, .9);
    assert.equal(Mo.degrees(o, () => true).get(4), 3);
  },
  'a tip dropped on another vessel\'s line attaches at a new point there'() {
    const m = Mo.parse(base([[1, 0, 0, 0], [2, 8, 0, 0], [3, 10, -10, 0], [5, 10, 10, 0]], [[1, 2], [3, 5]]));
    const o = Mo.attach(m, 2, { segment: 1, t: .5 });
    assert.equal(Mo.nodesOf(o).has(2), false);
    const mid = [...Mo.nodesOf(o).values()].find((n) => ![1, 3, 5].includes(n.id));
    assert.deepEqual([round(mid.x), round(mid.y)], [10, 0]);
    assert.deepEqual(Mo.neighbours(o, mid.id).sort((a, b) => a - b), [1, 3, 5]);
  },
  'only a tip attaches, and never onto its own vessel'() {
    const m = Mo.parse(base([[1, 0, 0, 0], [2, 8, 0, 0], [3, 16, 0, 0], [4, 30, 0, 0]], [[1, 2], [2, 3], [3, 4]]));
    assert.equal(Mo.attach(m, 2, { node: 4 }), m);
    assert.equal(Mo.attach(m, 1, { node: 2 }), m);
    assert.equal(Mo.attach(m, 1, { segment: 0, t: .5 }), m);
    assert.equal(Mo.attach(m, 1, { node: 1 }), m);
  },
  'connecting onto the middle of segments places a point on each'() {
    const m = Mo.parse(base([[1, 0, 0, 0], [2, 10, 0, 2], [3, 0, 20, 0], [4, 10, 20, 0]], [[1, 2], [3, 4]]));
    const o = Mo.connect(m, { segment: 0, t: .5 }, { segment: 1, t: .25 });
    assert.equal(o.segments.length, 6, 'and, junction to junction, one of its own between them');
    const added = [...Mo.nodesOf(o).values()].filter((n) => n.id > 4).sort((a, b) => a.y - b.y);
    assert.deepEqual([added[0], added.at(-1)].map(({ x, y, z }) => [x, y, z].map(round)), [[5, 0, 1], [2.5, 20, 0]]);
    assert.equal(Mo.stats(o).junctions, 2);
  },
  'toJSON round-trips through parse'() {
    const m = Mo.parse(base([[1, 0, 0, 0], [2, 10, 0, 1]], [[1, 2]]));
    const back = Mo.parse(Mo.toJSON(m));
    assert.deepEqual(pairs(back), ['1-2']); assert.deepEqual(Mo.nodesOf(back).get(2), Mo.nodesOf(m).get(2));
  },
  'a file without states reads as confirmed vessels, and an unknown state is refused'() {
    const m = Mo.parse(base([[1, 0, 0, 0], [2, 10, 0, 0]], [[1, 2]]));
    assert.equal(Mo.kind(m.segments[0]), 'vessel'); assert.ok(Mo.confirmed(m.segments[0]) && Mo.unanswered(m.segments[0]));
    assert.equal('probability' in m.segments[0], false, 'a segment nobody scored stays unscored');
    assert.throws(() => Mo.parse(base([[1, 0, 0, 0], [2, 10, 0, 0]], [[1, 2, 'maybe']])), Mo.ModelError);
  },
  'junctions and tips count the model\'s vessels only; an old run\'s doubt makes a pending junction'() {
    const s = Mo.stats(branching());
    assert.deepEqual([s.junctions, s.tips, s.pendingJunctions, s.segments], [0, 2, 1, 2]);
  },
  'approving a doubt accepts its whole vessel, and its branch point becomes a junction'() {
    const m = branching(), o = Mo.review(m, 3, 'accepted');
    assert.deepEqual(states(o), ['1-2:vessel', '2-3:vessel', '2-4:accepted', '4-5:accepted']);
    assert.deepEqual(states(m), ['1-2:vessel', '2-3:vessel', '2-4:doubt', '4-5:doubt'], 'the model given stays unchanged');
    const s = Mo.stats(o);
    assert.deepEqual([s.junctions, s.tips, s.pendingJunctions], [1, 3, 0]);
  },
  'a review covers one vessel: it stops at a junction and leaves a neighbouring doubt alone'() {
    // two doubts meeting a vessel at the same point: 2-4 and 2-6
    const m = Mo.parse(base([[1, 0, 0, 0], [2, 10, 0, 0], [3, 20, 0, 0], [4, 10, 10, 0], [6, 10, -10, 0]],
      [[1, 2, 'vessel'], [2, 3, 'vessel'], [2, 4, OLD_DOUBT], [2, 6, OLD_DOUBT]]));
    const r = Mo.review(m, 2, 'rejected');
    assert.deepEqual(states(r), ['1-2:vessel', '2-3:vessel', '2-4:rejected', '2-6:doubt']);
    assert.equal(Mo.review(r, 2, 'accepted'), r, 'only a vessel waiting for a verdict is reviewed');
    const [drawn] = Mo.drawSegment(m, { node: 3 }, { point: { x: 30, y: 5, z: 0 } });
    assert.equal(Mo.review(drawn, drawn.segments.length - 1, 'rejected'), drawn, 'a vessel a person drew takes no verdict');
    assert.deepEqual(states(Mo.review(m, 0, 'accepted')), ['1-2:accepted', '2-3:vessel', '2-4:doubt', '2-6:doubt'], 'any vessel waiting for one does');
  },
  'a declined doubt stays in the file but is no part of the network'() {
    const o = Mo.review(branching(), 2, 'rejected');
    assert.deepEqual(states(o), ['1-2:vessel', '2-3:vessel', '2-4:rejected', '4-5:rejected']);
    assert.deepEqual(Mo.neighbours(o, 2).sort(), [1, 3]);
    assert.deepEqual(Mo.pieceCounts(o), { vessel: 1, doubt: 0, accepted: 0, rejected: 1, excluded: 0, doubtful: 0 });
    // with the rejected branch ignored, point 2 is a plain bend and can be straightened
    const straight = Mo.removeBend(o, 2);
    assert.deepEqual(states(straight), ['1-3:vessel', '2-4:rejected', '4-5:rejected']);
    const back = Mo.parse(Mo.toJSON(o));
    assert.deepEqual(Mo.pieceCounts(back), Mo.pieceCounts(o));
    assert.deepEqual(back.segments.filter((s) => s.verdict === 'rejected').map((s) => s.probability), [.4, .4]);
  },
  'edits keep a segment\'s kind: a bend point splits a doubt into two doubts'() {
    const [o] = Mo.splitSegment(branching(), 3, .5);
    assert.deepEqual(o.segments.filter((s) => Mo.kind(s) === 'doubt').length, 3);
    assert.equal(Mo.piece(o, 2).length, 3, 'the split doubt is still one vessel');
    const c = Mo.connect(branching(), { node: 1 }, { node: 5 });
    assert.ok(Mo.approved(c.segments.at(-1)) && Mo.confirmed(c.segments.at(-1)), 'a segment the owner draws is an approved vessel');
    assert.equal('probability' in c.segments.at(-1), false);
  },
  'a segment cut in two leaves two tips a little apart on its curve, each half keeping its state'() {
    const m = branching(), i = m.segments.findIndex((s) => s.a === 1 && s.b === 2);
    const o = Mo.cutSegment(m, i, .4, .6);
    assert.equal(o.segments.length, m.segments.length + 1);
    const d = Mo.degrees(o), tips = [...Mo.nodesOf(o).keys()].filter((id) => !Mo.nodesOf(m).has(id));
    assert.equal(tips.length, 2);
    assert.ok(tips.every((id) => d.get(id) === 1), 'both new points are tips');
    const [p, q] = tips.map((id) => Mo.nodesOf(o).get(id)), want = [Mo.curvePoint(m, i, .4), Mo.curvePoint(m, i, .6)];
    assert.ok([p, q].every((n, k) => Math.hypot(n.x - want[k].x, n.y - want[k].y) < 1e-9), 'the tips sit on the curve where it was cut');
    assert.deepEqual(Mo.neighbours(o, p.id), [1]); assert.deepEqual(Mo.neighbours(o, q.id), [2]);
    assert.ok(o.segments.filter((s) => tips.includes(s.a) || tips.includes(s.b)).every((s) => Mo.kind(s) === 'vessel' && s.probability === .9));
    assert.equal(Mo.cutSegment(m, i, .6, .4), m, 'unchanged when the cut runs backwards');
  },
  'a v2 file reads as points along curves and writes back as the same edges'() {
    const m = Mo.parse(SAMPLE);
    assert.equal(Mo.nodesOf(m).size, 6, 'four junctions and tips, and two curve points');
    assert.equal(m.segments.length, 5);
    assert.deepEqual([Mo.stats(m).junctions, Mo.stats(m).tips], [1, 3]);
    const out = Mo.toJSON(m);
    assert.equal(out.format, Mo.FORMAT); assert.equal('segments' in out, false);
    assert.deepEqual(out.nodes, SAMPLE.nodes);
    // a curve point is written with the id it keeps
    const bare = (via) => via.map(({ id: _id, ...p }) => p);
    assert.deepEqual(out.edges.map(({ a, b, vessel, via }) => ({ a, b, vessel, via: bare(via) })), SAMPLE.edges.map(({ a, b, vessel, via }) => ({ a, b, vessel, via })));
    assert.deepEqual(out.reviewed_regions, SAMPLE.reviewed_regions);
  },
  'the curve passes through every point, and smoothly through a curve point'() {
    const m = Mo.parse(SAMPLE), via = [...Mo.nodesOf(m).values()].find((n) => n.x === 126.1);
    const [i, j] = m.segments.map((s, k) => k).filter((k) => [m.segments[k].a, m.segments[k].b].includes(via.id));
    const end = (k, n) => Mo.curvePoint(m, k, m.segments[k].a === n ? 0 : 1);
    for (const k of [i, j]) assert.deepEqual(['x', 'y', 'z'].map((c) => round(end(k, via.id)[c])), [via.x, via.y, via.z]);
    // the direction leaving the curve point is the direction arriving at it
    const near = (k, n, d) => Mo.curvePoint(m, k, m.segments[k].a === n ? d : 1 - d);
    const a = near(i, via.id, 1e-4), b = near(j, via.id, 1e-4);
    const va = [a.x - via.x, a.y - via.y], vb = [b.x - via.x, b.y - via.y];
    const cos = (va[0] * vb[0] + va[1] * vb[1]) / Math.hypot(...va) / Math.hypot(...vb);
    assert.ok(cos < -0.999, `the curve bends sharply at its curve point (cos ${cos})`);
    assert.ok(Math.abs(Mo.curvePoint(m, i, .5).r - 3.05) < 1e-9, 'the radius runs between the points carrying it');
  },
  'a curve point added or removed keeps one edge, with one more or one fewer point'() {
    const m = Mo.parse(SAMPLE), i = m.segments.findIndex((s) => s.a === 2 && s.b === 3);
    const [o, id] = Mo.splitSegment(m, i, .5);
    const e = Mo.toJSON(o).edges.find((x) => x.a === 2 && x.b === 3);
    assert.equal(e.via.length, 1); assert.equal(e.vessel, 1);
    assert.equal(Mo.toJSON(Mo.removeBend(o, id)).edges.find((x) => x.a === 2 && x.b === 3).via.length, 0);
  },
  'an edge ends where the kind or the vessel changes, even where only two segments meet'() {
    const m = Mo.parse(base([[1, 0, 0, 0], [2, 10, 0, 0], [3, 20, 0, 0], [4, 30, 0, 0], [5, 40, 0, 0]],
      [[1, 2, 'vessel'], [2, 3, 'vessel'], [3, 4, OLD_DOUBT, .3], [4, 5, OLD_DOUBT, .3]]));
    const out = Mo.toJSON(m);
    assert.deepEqual(out.edges.map(({ a, b, doubt, via }) => [a, b, !!doubt, via.length]), [[1, 3, false, 1], [3, 5, true, 1]]);
    assert.deepEqual(out.nodes.map((n) => n.id), [1, 3, 5]);
  },
  'splitting a crossing keeps each vessel running through as one vessel'() {
    const m = Mo.parse({ ...SAMPLE, nodes: [{ id: 1, x: 50, y: 50, z: 1 }, { id: 2, x: 40, y: 50, z: 0 }, { id: 3, x: 60, y: 50, z: 0 }, { id: 4, x: 50, y: 40, z: 3 }, { id: 5, x: 50, y: 60, z: 3 }],
      edges: [[1, 2, 7], [1, 3, 8], [1, 4, 9], [1, 5, 9]].map(([a, b, vessel], k) => ({ id: k + 1, a, b, vessel, via: [] })) });
    const out = Mo.toJSON(Mo.splitJunction(m, 1));
    assert.equal(out.edges.length, 2, 'two vessels, each one edge through its own crossing point');
    assert.deepEqual(out.edges.map((e) => e.via.length), [1, 1]);
  },
  'between a point and a junction a vessel has the point’s width, and runs straight from point to point'() {
    // edge 2-4 of the sample: junction 2 (2.9 µm), via point (1.6 µm), tip 4 (1.4 µm)
    const m = Mo.parse(SAMPLE), radius = (i, t) => Mo.curvePoint(m, i, t).r;
    const tip = m.segments.findIndex((s) => s.b === 4), root = m.segments.findIndex((s) => s.a === 2 && s.b === m.segments[tip].a);
    assert.ok(Mo.isJunction(m, 2) && !Mo.isJunction(m, 4));
    assert.equal(radius(root, 0), 1.6, 'at the junction, the via point’s width, not the junction’s 2.9');
    assert.equal(radius(root, .5), 1.6, 'throughout the stretch to the junction');
    assert.equal(round(radius(tip, .5)), 1.5, 'halfway from the via point to the tip, halfway between their widths');
    assert.deepEqual(Mo.widthPoints(m, [root, tip]).sort(), [m.segments[tip].a, 4].sort(), 'the junction carries none');
  },
  'edits keep a vessel’s widths and flow'() {
    const m = Mo.parse({ ...SAMPLE, nodes: SAMPLE.nodes.map((n) => (n.id === 1 ? { ...n, r: 3 } : n.id === 2 ? { ...n, r: 1 } : n)),
      edges: [{ id: 1, a: 1, b: 2, vessel: 1, flow: 'ba', via: [] }, { id: 2, a: 2, b: 3, vessel: 2, via: [] }] });
    const [o, id] = Mo.splitSegment(m, 0, .5);
    assert.ok(Math.abs(Mo.curvePoint(o, 0, 1).r - Mo.curvePoint(m, 0, .5).r) < 1e-9, 'the new curve point sits at the width it was placed at');
    assert.equal(Mo.toJSON(o).edges.find((x) => x.a === 1).flow, 'ba');
    const back = Mo.removeBend(o, id);
    const k = back.segments.findIndex((x) => x.a === 1 || x.b === 1), t = back.segments[k].a === 1 ? .25 : .75;
    assert.ok(Math.abs(Mo.curvePoint(back, k, t).r - Mo.curvePoint(m, 0, .25).r) < 1e-9, 'taken out, the width runs straight between its neighbours again');
    assert.equal(Mo.toJSON(back).edges.find((x) => x.a === 1).flow, 'ba');
  },
  'an edge keeps the fields the viewer does not know through edits and the download'() {
    const m = Mo.parse({ ...SAMPLE, edges: [{ id: 1, a: 1, b: 2, vessel: 1, lumen: 'open', bridged: true, via: [] }, { id: 2, a: 2, b: 3, vessel: 2, via: [] }] });
    const [o] = Mo.splitSegment(m, 0, .5);
    const out = Mo.toJSON(o).edges;
    assert.deepEqual([out[0].lumen, out[0].bridged, out[0].via.length], ['open', true, 1]);
    assert.equal(out[1].bridged, undefined);
  },
  'a missed vessel is drawn point by point, as one edge that joins the network where it ends'() {
    const m = Mo.parse(base([[1, 0, 0, 0], [2, 20, 0, 0]], [[1, 2, 'vessel', .9]]));
    let [o, id] = Mo.drawSegment(m, { point: { x: 10, y: 30, z: 1 } }, { point: { x: 10, y: 20, z: 1 } });
    assert.equal(m.segments.length, 1, 'the model drawn on is unchanged');
    [o, id] = Mo.drawSegment(o, { node: id }, { point: { x: 10, y: 10, z: 0 } });
    [o] = Mo.drawSegment(o, { node: id }, { segment: 0, t: .5 });
    const out = Mo.toJSON(o);
    assert.equal(Mo.stats(o).junctions, 1, 'the drawn vessel meets the old one in a junction');
    const drawn = out.edges.find((e) => e.via.length === 2);
    assert.ok(drawn, 'the three drawn segments are one edge through two curve points');
    assert.equal(drawn.drawn, true); assert.equal(drawn.probability, undefined);
    assert.deepEqual(Mo.drawSegment(o, { node: 1 }, { node: 1 }), [o, null]);
  },
  'a vessel a person draws has a width at once: that of the vessel it joins, else the mean of the model\'s vessels'() {
    // req/vascular/model/every-width. Two vessels, 2 µm in radius along y = 0 (40 µm long) and 5 µm along y = 50 (20 µm long)
    const wide = { format: 'vessel-model/2', source: 'acme.tif', slices: 4, size_px: [100, 100], um_per_px: 1,
      nodes: [{ id: 1, x: 0, y: 0, z: 0, r: 2 }, { id: 2, x: 40, y: 0, z: 0, r: 2 }, { id: 3, x: 0, y: 50, z: 0, r: 5 }, { id: 4, x: 20, y: 50, z: 0, r: 5 }],
      edges: [{ id: 1, a: 1, b: 2, state: 'vessel', via: [] }, { id: 2, a: 3, b: 4, state: 'vessel', via: [] }] };
    const m = Mo.parse(wide);
    const drawn = (o) => Mo.toJSON(o).edges.filter((e) => e.drawn);
    const widths = (o, e) => [e.a, ...e.via.map((p) => p.id), e.b].map((id) => Mo.radius(o, id));
    // from a point on the thin vessel out into the open: the thin vessel's width at its new points
    let [o, id] = Mo.drawSegment(m, { segment: 0, t: .5 }, { point: { x: 20, y: 20, z: 0 } });
    assert.deepEqual(widths(o, drawn(o)[0]), [2, 2]);
    // drawn on from there, it keeps that width; ending on the wide vessel's tip, it runs to that vessel's width
    [o, id] = Mo.drawSegment(o, { node: id }, { point: { x: 20, y: 35, z: 0 } });
    [o] = Mo.drawSegment(o, { node: id }, { node: 4 });
    assert.deepEqual(widths(o, drawn(o)[0]).sort(), [2, 2, 2, 5]);
    // in the open at both ends: the mean of the model's vessels by their length, (2 × 40 + 5 × 20) / 60
    const [alone] = Mo.drawSegment(m, { point: { x: 70, y: 70, z: 0 } }, { point: { x: 90, y: 70, z: 0 } });
    assert.deepEqual(widths(alone, drawn(alone)[0]), [3, 3]);
    // a model with no width anywhere has none to give
    const bare = Mo.parse(base([[1, 0, 0, 0], [2, 20, 0, 0]], [[1, 2, 'vessel', .9]]));
    const b = Mo.drawSegment(bare, { node: 2 }, { point: { x: 30, y: 10, z: 0 } })[0];
    assert.deepEqual(widths(b, drawn(b)[0]), [null, null]);
    // a width is the vessel's own from then on: a person's word on it still goes in `width`, never over it
    assert.ok(Mo.toJSON(alone).nodes.every((n) => !('width' in n)));
  },
  'a vessel drawn from a junction to a junction gets a point of its own at its middle'() {
    // req/vascular/model/point-widths. Two vessels along y = 0 and y = 20, 2 and 4 µm wide; joined from middle to middle
    const m = Mo.parse({ format: 'vessel-model/2', source: 'acme.tif', slices: 4, size_px: [100, 100], um_per_px: 1,
      nodes: [{ id: 1, x: 0, y: 0, z: 0, r: 2 }, { id: 2, x: 40, y: 0, z: 0, r: 2 }, { id: 3, x: 0, y: 20, z: 0, r: 4 }, { id: 4, x: 40, y: 20, z: 0, r: 4 }],
      edges: [{ id: 1, a: 1, b: 2, state: 'vessel', via: [] }, { id: 2, a: 3, b: 4, state: 'vessel', via: [] }] });
    const [o] = Mo.drawSegment(m, { segment: 0, t: .5 }, { segment: 1, t: .5 });
    const e = Mo.toJSON(o).edges.find((x) => x.drawn);
    assert.equal(e.via.length, 1, 'its middle point');
    assert.equal(Mo.radius(o, e.via[0].id), 3, 'at the width between its ends’');
    // a tip attached across to another vessel, its far end already a junction, gets one too
    const t = Mo.parse({ ...Mo.toJSON(m), nodes: [...Mo.toJSON(m).nodes, { id: 5, x: 20, y: 0, z: 0, r: 2 }, { id: 6, x: 20, y: 10, z: 0, r: 2 }, { id: 7, x: 60, y: 0, z: 0, r: 2 }],
      edges: [{ id: 1, a: 1, b: 5, via: [] }, { id: 2, a: 5, b: 7, via: [] }, { id: 3, a: 5, b: 2, via: [] }, { id: 4, a: 3, b: 4, via: [] }, { id: 5, a: 5, b: 6, via: [] }] });
    const at = Mo.attach(t, 6, { segment: t.segments.findIndex((s) => s.a === 3), t: .5 });
    const across = Mo.toJSON(at).edges.find((x) => x.a === 5 && x.b !== 7 && x.b !== 2 && x.b !== 1);
    assert.equal(across.via.length, 1);
  },
  'an area marked as damaged leaves the vessels inside it out of the counts'() {
    // a vessel 1-2-3 along y = 0 with a branch 2-4-5 down to y = 50, and a damaged area around the branch
    const m = Mo.parse(base([[1, 0, 0, 0], [2, 20, 0, 0], [3, 40, 0, 0], [4, 20, 30, 0], [5, 20, 50, 0]], [[1, 2], [2, 3], [2, 4], [4, 5]]));
    const square = [[10, 10], [30, 10], [30, 60], [10, 60]];
    const o = { ...m, excluded_regions: [{ polygon: square, reason: 'fold' }] };
    assert.ok(Mo.excluded(o, { x: 20, y: 40 })); assert.ok(!Mo.excluded(o, { x: 20, y: 5 }));
    assert.deepEqual(Mo.stats(m).segments, 4);
    const s = Mo.stats(o);
    assert.equal(s.segments, 2, 'the segments inside the area are left out'); assert.equal(s.excludedSegments, 2);
    assert.equal(s.tips, 2, 'and so is the tip inside it');
    assert.equal(Mo.excludedFraction(o), 20 * 50 / (100 * 100));
    assert.deepEqual([Mo.pieceCounts(m).vessel, Mo.pieceCounts(m).excluded], [3, 0]);
    assert.deepEqual([Mo.pieceCounts(o).vessel, Mo.pieceCounts(o).excluded], [2, 1], 'the branch 2-4-5 lies mostly in the area');
  },
  'the areas go into the file unchanged, each an outline of at least three points'() {
    const m = Mo.parse(base([[1, 0, 0, 0], [2, 20, 0, 0]], [[1, 2]]));
    const o = { ...m, excluded_regions: [{ polygon: [[0, 0], [10, 0], [10, 10]] }] };
    assert.deepEqual(Mo.parse(Mo.toJSON(o)).excluded_regions, o.excluded_regions);
    assert.throws(() => Mo.parse({ ...Mo.toJSON(o), excluded_regions: [{ polygon: [[0, 0], [1, 1]] }] }), Mo.ModelError);
    assert.throws(() => Mo.parse({ ...Mo.toJSON(o), excluded_regions: [{ polygon: [[0, 0], [1, 'x'], [2, 0]] }] }), Mo.ModelError);
  },
  'a person’s width is on the point it was set on, written there, the estimate untouched'() {
    // one vessel 1-v-3 through a curve point, ending at a junction 3, and two more vessels from 3
    const j = { ...base([[1, 0, 0, 0], [3, 20, 0, 0], [4, 20, 20, 0], [5, 40, 0, 0]], []), format: 'vessel-model/2',
      edges: [{ a: 1, b: 3, via: [{ id: 9, x: 10, y: 0, z: 0, r: 1.5 }] }, { a: 3, b: 4, via: [{ x: 20, y: 10, z: 0, r: 2 }] }, { a: 3, b: 5, via: [{ x: 30, y: 0, z: 0, r: 2 }] }] };
    delete j.segments;
    const m = Mo.parse(j), first = Mo.edges(m).find((e) => e.ids.includes(1)).segments;
    assert.deepEqual(Mo.widthPoints(m, first), [1, 9], 'its tip and its curve point; the junction has none');
    assert.equal(Mo.widthAt(m, 9), null, 'nobody said anything of it: no width');
    const o = Mo.setWidths(m, [[9, { um: 4, how: 'measured', on: '2026-11-30' }]]);
    assert.equal(Mo.widthAt(m, 9), null, 'the model it was given is unchanged');
    assert.equal(Mo.radius(o, 9), 2, 'the person’s width counts over the estimate');
    const seg = o.segments.findIndex((s) => s.a === 9 || s.b === 9 ? (s.a === 3 || s.b === 3) : false);
    assert.equal(Mo.curvePoint(o, seg, .5).r, 2, 'and on to the junction');
    const out = Mo.toJSON(o), e1 = out.edges.find((e) => e.a === 1 || e.b === 1);
    assert.equal(out.edges.length, 3, 'a width keeps the vessel one edge');
    assert.deepEqual([e1.via[0].width, e1.via[0].r, e1.width], [{ um: 4, how: 'measured', on: '2026-11-30' }, 1.5, undefined], 'on the point, beside the estimate');
    assert.deepEqual(Mo.toJSON(Mo.parse(out)), out, 'it reads back as written');
    assert.equal(Mo.widthAt(Mo.setWidths(o, [[9, null]]), 9), null, 'taken back, the estimate again');
  },
  'parse refuses a width it cannot read, and keeps one it can'() {
    const one = (width) => ({ ...base([[1, 0, 0, 0], [2, 20, 0, 0]], []), format: 'vessel-model/2', edges: [{ a: 1, b: 2, via: [{ x: 10, y: 0, z: 0, width }] }] });
    assert.throws(() => Mo.parse(one({ how: 'guessed' })), Mo.ModelError);
    assert.throws(() => Mo.parse(one({ how: 'measured' })), Mo.ModelError, 'a measured width carries its µm');
    assert.throws(() => Mo.parse(one({ how: 'nudge', um: 0 })), Mo.ModelError, 'and never a zero');
    assert.throws(() => Mo.parse(one({ how: 'looked' })), Mo.ModelError, 'and only a width a person can give');
    const m = Mo.parse(one({ how: 'unclear' }));
    assert.deepEqual(Mo.toJSON(m).edges[0].via[0].width, { how: 'unclear' });
    assert.throws(() => Mo.parse({ ...Mo.toJSON(m), nodes: Mo.toJSON(m).nodes.map((n) => ({ ...n, width: { how: 'x' } })) }), Mo.ModelError, 'on a tip too');
  },
};

let n = 0;
for (const [name, fn] of Object.entries(tests)) { fn(); n++; console.log('ok', name); }
assert.equal(n, 37);
