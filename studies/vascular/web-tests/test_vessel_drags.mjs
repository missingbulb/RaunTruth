// What the gestures over the vessels come to (req/vascular/truth/edits, web/model/drags.js), what a snapshot shows of the
// model and its flat drawing, and what the cards read out of the voxels, on small drawn models with no page:
// node studies/vascular/web-tests/test_vessel_drags.mjs
import assert from 'node:assert/strict';
import { PALETTES } from '../../../web/formats/depth_palettes.js';
import { said, svg } from '../../../web/sandbox/inside/drawings.js';
import { svgTree } from '../../../web/sandbox/svg_allowed.js';
import * as Mo from '../web/model/model.js';
import { vesselDrags } from '../web/model/drags.js';
import { flatVessels } from '../web/model/flat_vessels.js';
import { run } from '../web/model/gt_actions.js';
import { paletteOf, shownOf } from '../web/model/shown.js';
import { deepestAt, depthsIn, pictured } from '../web/model/stack_reads.js';
import { cutAt } from '../web/model/vessel_menu.js';
import { fresh } from '../web/model/walk.js';
import { vesselModel } from './drawn_models.mjs';
import { freezing } from './frozen.mjs';

const Mf = freezing(Mo), UM = .5, TILES = { count: () => 1, areaAt: () => 0, box: (_, W, H) => [0, 0, W, H] };
// 1 to 2 along y = 20 µm, and 3 to 4 across it further right
const two = () => Mf.parse(vesselModel({ um_per_px: UM, nodes: [[1, 10, 20, 0, 1], [2, 40, 20, 2, 1], [3, 60, 5, 1, 1], [4, 60, 45, 1, 1]], edges: [{ id: 1, a: 1, b: 2 }, { id: 2, a: 3, b: 4 }] }));
const segment = (m, a, b) => m.segments.find((s) => s.a === a && s.b === b).id;

// the gestures over a model, their state kept as the page keeps it
function world(m = two()) {
  const made = {}, study = { drawing: null }, walks = [fresh()], hand = { moving: null, band: null, rim: null };
  const on = () => ({ areas: TILES, zum: 2, read: () => 4 });
  const io = { model: () => m, act: () => true, walk: () => walks.at(-1), set: (k) => walks.push(k) };
  const drags = vesselDrags((name, begin, and) => { made[name] = { begin, ...and }; return { takes(t) { made[name].takes = t; } }; },
    { io, on, hand, draw() {}, deepest: () => 3, watched: { get: () => ({ study }), set: (p) => Object.assign(study, p) } });
  // one gesture from start to end, in the image's pixels
  const drag = (name, id, from, at, over = null) => { const now = { id, from, at, over, path: [] }, g = made[name].begin(now); return { preview: g.move?.(now), hand: { ...hand }, action: g.end({ ...now }) }; };
  return { m, made, study, walks, hand, drags, drag };
}
const at = (x, y, z) => ({ x: x / UM, y: y / UM, z });

const tests = {
  'a point dragged is shown there with its vessel, and moves there; one with no depth said keeps its own'() {
    const { m, drag, hand } = world();
    const r = drag('move-point', 'p1', at(10, 20, 0), at(14, 26, 1.5));
    assert.deepEqual([r.preview.nodes.get(1).x, r.preview.nodes.get(1).y, r.preview.nodes.get(1).z, r.hand.moving], [14, 26, 1.5, 1]);
    assert.deepEqual(r.action, { type: 'move-node', node: 1, to: { x: 14, y: 26, z: 1.5 } });
    assert.equal(hand.moving, null);
    assert.equal(drag('move-point', 'p2', at(40, 20), at(44, 20)).action.to.z, 2);
    assert.equal(drag('move-point', 'p1', at(10, 20), at(-9, 20)).action.to.x, 0, 'never out of the stack');
    assert.ok(run(m, r.action), 'an action of the study\'s own');
  },
  'a tip let go over another vessel attaches there; one where it cannot only moves'() {
    const { m, drag } = world(), name = `s${segment(m, 3, 4)}`, r = drag('move-point', 'p2', at(40, 20, 2), at(60, 25, 1), name);
    assert.equal(r.action.type, 'attach');
    assert.equal(r.action.onto.segment, segment(m, 3, 4));
    assert.ok(Math.abs(r.action.onto.t - .5) < .02, `half way along it, at ${r.action.onto.t}`);
    assert.equal(run(m, r.action).nodes.size, 4, 'the tip is a point of it');
    assert.equal(drag('move-point', 'p2', at(40, 20, 2), at(20, 20, 1), `s${segment(m, 1, 2)}`).action.type, 'move-node', 'not onto its own vessel');
  },
  'a right-drag connects two pieces, its line drawn to what it would join; back on itself it does nothing'() {
    const { m, drag, hand } = world(), mine = `s${segment(m, 1, 2)}`, r = drag('connect', mine, at(25, 20, 1), at(60, 25, 1), 'p4');
    assert.deepEqual([r.action.type, r.action.from.segment, r.action.to], ['connect', segment(m, 1, 2), { node: 4 }]);
    assert.deepEqual([Math.round(r.hand.band[0].x), r.hand.band[1].y], [25, 45]);
    assert.equal(hand.band, null);
    assert.equal(drag('connect', mine, at(25, 20, 1), at(35, 20, 1), mine).action, null);
    assert.equal(drag('connect', mine, at(25, 20, 1), at(80, 80, 1)).action, null);
  },
  'a missed vessel is drawn a click at a time, at the brightest slice, and ends on the network'() {
    const { m, study, drag, made } = world();
    study.drawing = { from: null };
    assert.equal(drag('draw', null, at(20, 48), at(20, 48)).action, null);
    assert.deepEqual(study.drawing.from.point, { x: 20, y: 48, z: 3 });
    const r = drag('draw', null, at(30, 48), at(30, 48, 1));
    assert.deepEqual([r.action.type, r.action.to.point.z, r.hand.band.map((p) => p.x)], ['draw', 1, [20, 30]]);
    const next = run(m, r.action);
    assert.ok(next.nodes.has(study.drawing.from.node), 'on from the point it made');
    const w2 = world(next);
    w2.study.drawing = study.drawing;
    const joined = w2.drag('draw', null, at(60, 45, 1), at(60, 45, 1), 'p4');
    assert.deepEqual([joined.action.to, w2.study.drawing], [{ node: 4 }, null]);
    study.drawing = { from: { node: 1 } };
    made.draw.cancelled();
    assert.equal(study.drawing, null, 'Escape');
    study.drawing = { from: { node: 999 } };
    drag('draw', null, at(20, 48), at(20, 48));
    assert.ok(study.drawing.from.point, 'a point an undo took away begins it anew');
  },
  'a rim dragged shows the vessel as wide, and steps that point on the card; pressed in place it chooses the point'() {
    const w = world(), r = w.drag('move-rim', 'w1:1', at(10, 21, 0), at(10, 23, 0));
    assert.equal(r.action, null);
    assert.equal(Mo.radius(r.preview, 1), 3);
    assert.deepEqual(r.hand.rim, { id: 1, um: 6 });
    w.drag('choose-point', 'w2:-1', at(40, 19), at(40, 19));
    assert.equal(w.walks.at(-1).point, 2);
  },
  'presses are taken by what is on show: while a line is drawn nothing else, points only where they are handles'() {
    const { made, drags } = world(), taken = () => Object.keys(made).filter((k) => made[k].takes);
    drags.takes({ handles: false, tracing: false });
    assert.deepEqual(taken().sort(), ['choose-point', 'connect', 'move-rim']);
    drags.takes({ handles: true, tracing: false });
    assert.ok(taken().includes('move-point'));
    drags.takes({ handles: true, tracing: true });
    assert.deepEqual(taken(), ['draw']);
  },
  'a segment is cut so its two tips stand apart on the screen, or as far as it is long'() {
    const m = two(), i = m.segments.findIndex((s) => s.id === segment(m, 1, 2));
    // 60 of the image's pixels long
    const one = cutAt(m, { segment: i, t: .5 }, 1);
    assert.ok(Math.abs((one.tb - one.ta) * 60 - 12) < .1, JSON.stringify(one));
    assert.deepEqual(cutAt(m, { segment: i, t: .5 }, 20), { ta: .25, tb: .75 });
  },
  'the stack\'s palette is told by its colours'() {
    for (const key of Object.keys(PALETTES)) assert.equal(paletteOf(PALETTES[key].stops), key);
    assert.equal(paletteOf(undefined), null);
  },
  'the flat drawing is one the page takes: each vessel\'s widths, its segments to click, handles and rims'() {
    const m = two(), looks = {}, s = { read: null, shown: m, result: m, ui: { tagging: true, hover: null }, study: { walk: { ...fresh(), area: 0, step: 'vessels' } },
      page: { image: { W: 200, H: 200 }, flat: true, imageView: null, looks, toggles: {}, zoomed: { past: 1, zoom: 1 } } };
    const on = { areas: TILES, zum: 2, read: () => 4 }, stack = { solid: true, zUm: 2, palette: null, colourAt: () => null };
    const { how, flat, item } = shownOf(s, on, stack, { moving: null, band: null, rim: null });
    assert.ok(flat && how.handles && how.widths && item);
    const f = flatVessels({ svg, said }), drawn = { vessels: f.vessels(m, how), points: f.points(m, how), rims: f.rims(m, { ...how, item: { segments: [0], width: { points: [{ id: 1, um: 2 }], chosen: 1 } } }) };
    for (const items of Object.values(drawn)) assert.equal(svgTree(items.map((i) => i.svg).join('')).length, items.length);
    assert.equal(drawn.vessels.filter((i) => i.id.startsWith('s')).length, 2);
    assert.deepEqual(drawn.points.map((i) => i.id), ['p1', 'p2', 'p3', 'p4']);
    assert.deepEqual(drawn.rims.map((i) => i.id), ['rim0', 'rim1', 'w1:-1', 'w1:1']);
    assert.match(drawn.vessels[0].svg, /2\.0 µm/);
    assert.ok(f.vessels(m, how).every((x, k) => x === drawn.vessels[k]), 'what did not change is not made again');
    assert.equal(shownOf({ ...s, ui: { ...s.ui, tagging: false } }, on, stack, {}).how.handles, false);
  },
  'the slice brightest at a place, and about a junction, as shares of the stack\'s depth'() {
    const W = 4, H = 3, Z = 3, data = new Uint8Array(W * H * Z).fill(1);
    data[2 * W * H + 1 * W + 2] = 9; data[1 * W * H + 0] = 9;
    const v = { W, H, Z, data };
    assert.deepEqual([deepestAt(v, 2.6, 1.2), deepestAt(v, 0, 0), deepestAt(v, 3, 2)], [2, 1, 0]);
    assert.deepEqual([...depthsIn(v, [-1, 0, 4, 2]).share], [0, 128, 0, 0, 0, 0, 0, 255]);
    // twelve µm each way at the least, and a margin, on a field of 50 µm
    assert.deepEqual(pictured(two(), [20, 20, 20, 20], { W: 200, H: 200 }).slice(2), [111, 111]);
  },
};
for (const [name, fn] of Object.entries(tests)) { fn(); console.log('ok', name); }
