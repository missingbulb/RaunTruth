// What the gestures over the vessels come to (req/vascular/model/correct, web/model/drags.js), what a snapshot shows of the
// model and its flat drawing, and what the cards read out of the voxels, on small drawn models with no page:
// node studies/vascular/web-tests/test_vessel_drags.mjs
import assert from 'node:assert/strict';
import { PALETTES } from '../../../web/formats/depth_palettes.js';
import { said, svg } from '../../../web/sandbox/inside/drawings.js';
import { svgTree } from '../../../web/sandbox/svg_allowed.js';
import * as Mo from '../web/model/model.js';
import { vesselDrags } from '../web/model/drags.js';
import { glb } from '../../../web/sandbox/inside/glb.js';
import { tube } from '../../../web/sandbox/inside/tube.js';
import { flatVessels } from '../web/model/flat_vessels.js';
import { run } from '../web/model/gt_actions.js';
import { paletteOf, shownOf } from '../web/model/shown.js';
import { deepestAt, depthsIn, pictured } from '../web/model/stack_reads.js';
import { vesselGltf } from '../web/model/vessel_gltf.js';
import { cutAt } from '../web/model/vessel_menu.js';
import { fresh } from '../web/model/walk.js';
import { vesselModel } from './drawn_models.mjs';
import { freezing } from './frozen.mjs';

const Mf = freezing(Mo), UM = .5, TILES = { count: () => 1, areaAt: () => 0, box: (_, W, H) => [0, 0, W, H] };
// 1 to 2 along y = 20 µm, and 3 to 4 across it further right
const two = () => Mf.parse(vesselModel({ um_per_px: UM, nodes: [[1, 10, 20, 0, 1], [2, 40, 20, 2, 1], [3, 60, 5, 1, 1], [4, 60, 45, 1, 1]], edges: [{ id: 1, a: 1, b: 2 }, { id: 2, a: 3, b: 4 }] }));
const segment = (m, a, b) => m.segments.find((s) => s.a === a && s.b === b).id;

// the gestures over a model, their state kept as the page keeps it
function world(m = two(), um = UM) {
  const made = {}, study = { drawing: null }, walks = [fresh()], hand = { moving: null, band: null, loose: false, onto: null, rim: null }, clear = [];
  const on = () => ({ areas: TILES, zum: 2, read: () => 4 });
  const io = { model: () => m, act: () => true, walk: () => walks.at(-1), set: (k) => walks.push(k) };
  const drags = vesselDrags((name, begin, and) => { made[name] = { begin, ...and }; return { takes(t) { made[name].takes = t; } }; },
    { io, on, hand, umOf: () => um, draw() {}, near: (at, reach) => clear.push([at, reach]), deepest: () => 3, watched: { get: () => ({ study }), set: (p) => Object.assign(study, p) } });
  // one gesture from start to end, in the image's pixels
  const drag = (name, id, from, at, over = null) => { const now = { id, from, at, over, path: [] }, g = made[name].begin(now); return { preview: g.move?.(now), hand: { ...hand }, action: g.end({ ...now }) }; };
  return { m, made, study, walks, hand, drags, drag, clear };
}
const at = (x, y, z) => ({ x: x / UM, y: y / UM, z });

const tests = {
  'a point dragged is shown there with its vessel, and moves there; one with no depth said keeps its own'() {
    const { m, drag, hand, clear } = world();
    const r = drag('move-point', 'p1', at(10, 20, 0), at(14, 26, 1.5));
    assert.deepEqual([Mo.nodesOf(r.preview).get(1).x, Mo.nodesOf(r.preview).get(1).y, Mo.nodesOf(r.preview).get(1).z, r.hand.moving], [14, 26, 1.5, 1]);
    assert.deepEqual(r.action, { type: 'move-node', node: 1, to: { x: 14, y: 26, z: 1.5 } });
    assert.equal(hand.moving, null);
    // the picture stays clear about it, a quarter farther than to its one neighbour, and is whole again once it is let go
    const [[near, reach], whole] = clear;
    assert.deepEqual([near, reach, whole], [at(14, 26, 1.5), 1.25 * Math.hypot(26, 6) / UM, [null, undefined]]);
    assert.equal(drag('move-point', 'p2', at(40, 20), at(44, 20)).action.to.z, 2);
    assert.equal(drag('move-point', 'p1', at(10, 20), at(-9, 20)).action.to.x, 0, 'never out of the stack');
    assert.ok(run(m, r.action), 'an action of the study\'s own');
  },
  'over an image of half the pixels the model says, it is drawn, taken and dragged where it lies on the image'() {
    const m = two(), coarse = (p) => ({ x: p.x / 2, y: p.y / 2, z: p.z }), { drag } = world(m, 2 * UM), mine = `s${segment(m, 1, 2)}`;
    assert.equal(m.size_px[0], 100);
    assert.deepEqual(drag('move-point', 'p1', coarse(at(10, 20, 0)), coarse(at(14, 26, 1.5))).action.to, { x: 14, y: 26, z: 1.5 });
    assert.ok(Math.abs(drag('connect', mine, coarse(at(25, 20, 1)), coarse(at(60, 25, 1)), 'p4').action.from.t - .5) < .02);
    const page = { image: { W: 50, H: 50 }, flat: true, framed: true, imageView: null, looks: {}, toggles: {}, zoomed: { past: 1, zoom: 1 } };
    const { how } = shownOf({ read: null, shown: m, model: m, ui: { tagging: true, hover: null }, study: { walk: { ...fresh(), area: 0 } }, page }, { areas: TILES, zum: 2, read: () => 4 }, { solid: true, zUm: 2, palette: null, colourAt: () => null }, { moving: null, band: null, loose: false, onto: null, rim: null });
    assert.match(flatVessels({ svg, said }).vessels(m, how)[0].svg, /points="10,20 /);
    const [node] = JSON.parse(new TextDecoder().decode(new Uint8Array(vesselGltf({ glb, tube }).points.whole(m, how), 20)).match(/^.*\}/)[0]).accessors;
    assert.deepEqual(node.min.slice(0, 2).map(Math.round), [10, 20]);
  },
  'a tip let go over another vessel attaches there; one where it cannot only moves'() {
    const { m, drag } = world(), name = `s${segment(m, 3, 4)}`, r = drag('move-point', 'p2', at(40, 20, 2), at(60, 25, 1), name);
    assert.deepEqual([r.action.type, r.hand.onto], ['attach', name], 'what it would attach to is told of on the way');
    assert.equal(r.action.onto.segment, segment(m, 3, 4));
    assert.ok(Math.abs(r.action.onto.t - .5) < .02, `half way along it, at ${r.action.onto.t}`);
    assert.equal(Mo.nodesOf(run(m, r.action)).size, 4, 'the tip is a point of it');
    assert.equal(drag('move-point', 'p2', at(40, 20, 2), at(20, 20, 1), `s${segment(m, 1, 2)}`).action.type, 'move-node', 'not onto its own vessel');
  },
  'a right-drag connects two pieces, its line drawn to what it would join; back on itself it does nothing'() {
    const { m, drag, hand } = world(), mine = `s${segment(m, 1, 2)}`, r = drag('connect', mine, at(25, 20, 1), at(60, 25, 1), 'p4');
    assert.deepEqual([r.action.type, r.action.from.segment, r.action.to], ['connect', segment(m, 1, 2), { node: 4 }]);
    assert.deepEqual([Math.round(r.hand.band[0].x), r.hand.band[1].y], [25, 45]);
    assert.deepEqual([hand.band, hand.onto, r.hand.loose, r.hand.onto], [null, null, false, 'p4']);
    assert.equal(drag('connect', mine, at(25, 20, 1), at(35, 20, 1), mine).action, null);
    assert.equal(drag('connect', mine, at(25, 20, 1), at(80, 80, 1)).action, null);
  },
  'a missed vessel is drawn a click at a time, at the brightest slice, and ends on the network'() {
    const { m, study, drag, made } = world();
    study.drawing = { from: null };
    assert.equal(drag('draw', null, at(20, 48), at(20, 48)).action, null);
    assert.deepEqual(study.drawing.from.point, { x: 20, y: 48, z: 3 });
    const r = drag('draw', null, at(30, 48), at(30, 48, 1));
    assert.deepEqual([r.action.type, r.action.to.point.z, r.hand.band.map((p) => p.x), r.hand.loose], ['draw', 1, [20, 30], true]);
    const next = run(m, r.action);
    assert.ok(Mo.nodesOf(next).has(study.drawing.from.node), 'on from the point it made');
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
    drags.takes({ handles: false, tracing: false, deaf: false });
    assert.deepEqual(taken().sort(), ['choose-point', 'connect', 'move-rim']);
    drags.takes({ handles: true, tracing: false, deaf: false });
    assert.ok(taken().includes('move-point'));
    drags.takes({ handles: true, tracing: true, deaf: false });
    assert.deepEqual(taken(), ['draw']);
    drags.takes({ handles: true, tracing: true, deaf: true });
    assert.deepEqual(taken(), [], 'none in the flat view');
  },
  'a segment is cut so its two tips stand apart on the screen, or as far as it is long'() {
    const m = two(), i = m.segments.findIndex((s) => s.id === segment(m, 1, 2));
    // 60 of the image's pixels long
    const one = cutAt(m, { segment: i, t: .5 }, UM);
    assert.ok(Math.abs((one.tb - one.ta) * 60 - 12) < .1, JSON.stringify(one));
    assert.deepEqual(cutAt(m, { segment: i, t: .5 }, 20 * UM), { ta: .25, tb: .75 });
  },
  'the stack\'s palette is told by its colours'() {
    for (const key of Object.keys(PALETTES)) assert.equal(paletteOf(PALETTES[key].stops), key);
    assert.equal(paletteOf(undefined), null);
  },
  'the flat drawing is one the page takes: each vessel\'s widths, and where the pointer finds it'() {
    const m = two(), looks = {}, s = { read: null, shown: m, model: m, ui: { tagging: true, hover: null }, study: { walk: { ...fresh(), area: 0, step: 'vessels' } },
      page: { image: { W: 200, H: 200 }, flat: true, framed: false, imageView: null, looks, toggles: {}, zoomed: { past: 99, zoom: 1 } } };
    const on = { areas: TILES, zum: 2, read: () => 4 }, stack = { solid: true, zUm: 2, palette: null, colourAt: () => null };
    const { how, flat, item } = shownOf(s, on, stack, { moving: null, band: null, loose: false, onto: null, rim: null });
    assert.ok(flat && how.handles && how.widths && item);
    const f = flatVessels({ svg, said }), drawn = { widths: f.widths(m, how), vessels: f.vessels(m, how) };
    for (const items of Object.values(drawn)) assert.equal(svgTree(items.map((i) => i.svg).join('')).length, items.length);
    assert.deepEqual([drawn.vessels.length, drawn.vessels.every((i) => / opacity="0"/.test(i.svg))], [2, true], 'where the pointer finds each, clear');
    assert.match(drawn.widths[0].svg, /2\.0 µm/);
    for (const part of ['widths', 'vessels']) assert.ok(f[part](m, how).every((x, k) => x === drawn[part][k]), `${part}: what did not change is not made again`);
    assert.ok(f.widths(m, { ...how, perScreen: how.perScreen / 2 }).every((x, k) => x === drawn.widths[k]), 'zooming makes no width again');
    // the pointer on the first, its line is traced, and it alone is made again
    const over = shownOf({ ...s, ui: { ...s.ui, hover: drawn.vessels[0].id } }, on, stack, { moving: null, band: null, loose: false, onto: null, rim: null }).how, traced = f.widths(m, over);
    assert.deepEqual(traced.map((x, k) => x === drawn.widths[k]), [false, true]);
    assert.ok(/<polyline[^>]* opacity="0\.5"/.test(traced[0].svg) && !/opacity="0\.5"/.test(drawn.widths[0].svg), traced[0].svg);
    assert.equal(shownOf({ ...s, ui: { ...s.ui, tagging: false } }, on, stack, { moving: null, band: null, loose: false, onto: null, rim: null }).how.handles, false);
  },
  'the width said is that of what the pointer is on; while something is dragged, of it or of what it would join'() {
    const m = two(), at = (id) => `⌀ ${(2 * Mo.radius(m, id)).toFixed(1)} µm`, none = { moving: null, band: null, loose: false, onto: null, rim: null };
    const on = { areas: TILES, zum: 2, read: () => 4 }, stack = { solid: true, zUm: 2, palette: null, colourAt: () => null };
    const page = { image: { W: 200, H: 200 }, flat: false, framed: false, imageView: null, looks: {}, toggles: {}, zoomed3d: { past: 99, zoom: 1 } };
    const says = (hover, hand) => shownOf({ read: null, shown: m, model: m, ui: { tagging: true, hover }, study: { walk: { ...fresh(), area: 0 } }, page }, on, stack, { ...none, ...hand }).how.said?.labels.map((l) => l.text) ?? null;
    assert.deepEqual([says('p1'), says(null), says('p1', { moving: 2, onto: 'p3' }), says('p1', { moving: 2 })], [[at(1)], null, [at(3)], null]);
  },
  'an area alone in view is drawn flat with its own vessels and no others; seen with the rest, with all'() {
    const m = two(), left = { ...TILES, box: () => [0, 0, 25, 50] }, on = { areas: left, zum: 2, read: () => 4 }, stack = { solid: true, zUm: 2, palette: null, colourAt: () => null };
    const seen = (framed) => {
      const page = { image: { W: 100, H: 100 }, flat: true, framed, imageView: null, looks: {}, toggles: {}, zoomed: { past: null, zoom: .5 } };
      const { how } = shownOf({ read: null, shown: m, model: m, ui: { tagging: true, hover: null }, study: { walk: { ...fresh(), area: 0 } }, page }, on, stack, { moving: null, band: null, loose: false, onto: null, rim: null }), f = flatVessels({ svg, said });
      return [f.widths(m, how).length, f.vessels(m, how).length];
    };
    assert.deepEqual([seen(true), seen(false)], [[1, 1], [2, 2]]);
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
