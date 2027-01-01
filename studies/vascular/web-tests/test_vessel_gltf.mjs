// Vascular's model as the glTF the shell draws in 3D (req/vascular/model/view, web/model/vessel_gltf.js), read back from
// the file: tubes as wide as the model says, lines and how wide they are, points, rings and dashes, a node for each thing a click finds, and what
// a change sends again. Run under Node, which has no page: node studies/vascular/web-tests/test_vessel_gltf.mjs
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import * as Mo from '../web/model/model.js';
import { SAMPLES, dashesOf } from '../web/model/drawing.js';
import { elementOf, vesselGltf } from '../web/model/vessel_gltf.js';
import { rimPoint } from '../web/model/rims.js';
import { glb } from '../../../web/sandbox/inside/glb.js';
import { tube } from '../../../web/sandbox/inside/tube.js';
import { freezing } from './frozen.mjs';
import { vesselModel } from './drawn_models.mjs';

const TRIANGLES = 4, LINES = 1, POINTS = 0;
const COLOURS = { beside: '#ffffff', lines: '#00ff00', 'lines-turbo': '#ff00dd', unverified: '#ff5100', junctions: '#0000ff', dense: '#ffb020', excluded: '#b8b8b8', mark: '#ffff00', drawing: '#00ffff' };
const Mf = freezing(Mo);
// half a µm to a pixel, two µm to a slice: four pixels
const UM = .5, Z_UM = 2, DEPTH = 4;
const how = (more = {}) => ({ look: (key) => COLOURS[key], over: false, zUm: Z_UM, widths: true, editing: false, ...more });
const drawing = () => vesselGltf({ glb, tube });
const model = (nodes, edges, more = {}) => Mf.parse(vesselModel({ nodes, edges, um_per_px: UM, ...more }));

// each node of a file by its name: how it is drawn, its places, its colour and how opaque it is
function read(file) {
  const view = new DataView(file), length = view.getUint32(12, true), json = JSON.parse(new TextDecoder().decode(new Uint8Array(file, 20, length)));
  return new Map(json.nodes.map((n) => {
    const { mode, attributes, material } = json.meshes[n.mesh].primitives[0], a = json.accessors[attributes.POSITION], v = json.bufferViews[a.bufferView];
    const flat = new Float32Array(file.slice(28 + length + v.byteOffset, 28 + length + v.byteOffset + v.byteLength));
    const [r, g, b, opacity] = json.materials[material].pbrMetallicRoughness.baseColorFactor;
    const byte = (l) => Math.round(255 * (l <= .0031308 ? l * 12.92 : 1.055 * l ** (1 / 2.4) - .055)).toString(16).padStart(2, '0');
    const { label, labels, size, width, ring } = n.extras ?? {}, said = Object.fromEntries(Object.entries({ label, labels, size, width, ring }).filter(([, v]) => v !== undefined));
    const floats = (k) => { if (attributes[k] === undefined) return null; const { bufferView, count } = json.accessors[attributes[k]], w = json.bufferViews[bufferView]; return new Float32Array(file.slice(28 + length + w.byteOffset, 28 + length + w.byteOffset + w.byteLength)); };
    return [n.name, { ...said, radii: floats('_RADIUS'), colours: floats('COLOR_0'), mode, pick: n.extras?.pick !== false, at: Array.from({ length: a.count }, (_, k) => [...flat.slice(3 * k, 3 * k + 3)]), colour: `#${[r, g, b].map(byte).join('')}`, opacity }];
  }));
}
// its drawings of the area, the vessels and the points, as one
const both = (files) => new Map(files.flatMap((f) => (f ? [...read(f)] : [])));
const whole = (m, h) => { const { frame, vessels, points } = drawing(); return both([frame.whole(m, h), vessels.whole(m, h), points.whole(m, h)]); };
const names = (nodes) => [...nodes.keys()].sort();
const apart = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], (a[2] - b[2]) * DEPTH);
const near = (a, b, what) => assert.ok(Math.abs(a - b) < 1e-3, `${what}: ${a}, not ${b}`);
const dashesIn = ({ at }) => at.flatMap((p, k) => (k % 2 ? [] : [[p, at[k + 1]]]));
const segment = (m, a, b) => m.segments.find((s) => (s.a === a && s.b === b) || (s.a === b && s.b === a));
const named = (m, a, b) => `s${segment(m, a, b).id}`;

// two vessels: 1 to 2 through curve point 5, widening from a radius of 1 to 3 µm, and 3 to 4 with no width known
const two = () => model([[1, 10, 20, 0, 1], [2, 50, 20, 2, 3], [3, 10, 40, 1, null], [4, 30, 40, 1, null]],
  [{ id: 1, a: 1, b: 2, via: [{ id: 5, x: 30, y: 20, z: 1, r: 2 }] }, { id: 2, a: 3, b: 4 }]);
// a vessel along y = 20, 40 µm long, that waits for a verdict, its curve point at 11 µm: dashes cross it mid-dash
const waiting = (probability) => model([[1, 10, 20], [2, 50, 20]], [{ id: 1, a: 1, b: 2, via: [{ id: 5, x: 21, y: 20, z: 0, r: 2 }], probability }]);

const tests = {
  'each segment is a node of its own, in the stack\'s pixels and slices, its tube as wide as the model says there'() {
    const m = two(), nodes = whole(m, how()), sides = 8;
    assert.deepEqual(names(nodes), m.segments.map((s) => `s${s.id}`).sort());
    for (const [a, b, from, to] of [[1, 5, 1, 2], [5, 2, 2, 3]]) {
      const { mode, at, colour, opacity } = nodes.get(named(m, a, b)), i = m.segments.indexOf(segment(m, a, b)), line = Mo.sampleSegment(m, i, SAMPLES);
      assert.equal(mode, TRIANGLES);
      assert.deepEqual([colour, opacity], [COLOURS.beside, .8]);
      // the end of a vessel is closed round, by three more rings
      const lead = a === 1 ? 3 : 0;
      assert.equal(at.length, sides * (SAMPLES + 4) + 2);
      line.forEach((p, k) => {
        const centre = [p.x / UM, p.y / UM, p.z], r = (from + (to - from) * k / SAMPLES) / UM;
        for (let s = 0; s < sides; s++) near(apart(at[(k + lead) * sides + s], centre), r, `segment ${a}-${b}, point ${k}, vertex ${s}`);
      });
    }
  },
  'a vessel with no width, or any while widths are hidden, is a hairline along its curve'() {
    const m = two(), bare = whole(m, how()).get(named(m, 3, 4));
    assert.equal(bare.mode, LINES);
    assert.deepEqual([bare.at[0], bare.at.at(-1)], [[20, 80, 1], [60, 80, 1]]);
    assert.equal(bare.at.length, 2 * SAMPLES, 'joined end to end');
    assert.ok([...whole(m, how({ widths: false })).values()].every((n) => n.mode === LINES));
  },
  'over the stack a vessel is its line and how far it reaches either side, for the page to outline, in the colour its palette calls for'() {
    // a radius of 2 µm is 4 of the image's pixels
    const m = two(), wide = named(m, 1, 5), bare = named(m, 3, 4), at = (more) => whole(m, how({ over: true, ...more }));
    const { mode, colour, opacity, radii, width } = at().get(wide);
    assert.deepEqual([mode, colour, opacity, width], [LINES, COLOURS.lines, .7, 1.1]);
    assert.deepEqual([radii.length, radii[0], radii.at(-1)], [2 * SAMPLES, 1 / UM, 2 / UM]);
    assert.equal(at({ perScreen: 9 }).get(wide).radii.length, 2 * SAMPLES, 'however far zoomed out: the page tells the line from the outline');
    assert.deepEqual([at().get(bare).radii, at({ widths: false }).get(wide).radii], [null, null], 'no width, no outline');
    assert.equal(at({ palette: 'turbo' }).get(wide).colour, COLOURS['lines-turbo']);
    assert.ok([...at().values()].every((n) => n.mode === LINES), 'no tube lies over the stack');
  },
  'the model alone keeps a vessel no thinner than a pixel of the screen either side'() {
    const m = two(), name = named(m, 1, 5), reach = (perScreen) => { const { at } = whole(m, how({ perScreen })).get(name); return Math.max(...at.slice(24, 32).map((p) => Math.abs(p[1] - 40))); };
    near(reach(1), 1 / UM, 'its own radius'); near(reach(5), 5, 'five of the image\'s pixels to one of the screen\'s');
  },
  'the model alone by depth takes each place\'s colour from its own depth'() {
    const m = two(), byDepth = (z) => (z < .5 ? '#ff0000' : '#0000ff'), nodes = whole(m, how({ byDepth })), { at, colours } = nodes.get(named(m, 1, 5));
    assert.equal(colours.length, 3 * at.length);
    const red = (k) => colours[3 * k] === 1 && colours[3 * k + 2] === 0;
    assert.deepEqual([red(0), red(8 * (SAMPLES + 3))], [true, false]);
    assert.equal(whole(m, how({ byDepth, over: true })).get(named(m, 1, 5)).colours, null, 'over the stack one colour');
  },
  'in edit mode a vessel waiting for a verdict is a line of its own colour, dashed by its probability in the open task alone'() {
    let dashed = 0;
    for (const p of [.2, .5, .9]) {
      const m = waiting(p), task = new Set([0, 1]), nodes = whole(m, how({ editing: true, task })), [on, off] = dashesOf(p);
      const [first, second] = [[1, 5], [5, 2]].map(([a, b]) => nodes.get(named(m, a, b)));
      assert.deepEqual([first.mode, first.colour, first.width], [LINES, COLOURS.unverified, 1.5]);
      // the ink along the 80 pixels of the whole vessel runs on through the curve point, in and out as the page's dash
      const inked = [first, second].flatMap(dashesIn).map((d) => d.map(([x]) => x - 20)), ink = (x) => inked.some(([a, b]) => x > a && x < b);
      for (let x = .5; x < 80; x++) { if (Math.abs(x % (on + off) - on) > .3 && x % (on + off) > .3) { assert.equal(ink(x), x % (on + off) < on, `p ${p}, ${x} pixels along`); dashed++; } }
      assert.equal(whole(m, how({ editing: true })).get(named(m, 1, 5)).at.length, 2 * SAMPLES, 'solid out of the task');
      assert.equal(whole(m, how({ task })).get(named(m, 1, 5)).mode, TRIANGLES, 'and out of edit mode a vessel like any');
    }
    assert.ok(dashed > 200, `${dashed} places read`);
    const sure = whole(waiting(undefined), how({ editing: true, task: new Set([0, 1]) }));
    assert.ok([...sure.values()].every((n) => n.at.length === 2 * SAMPLES), 'no probability, no dash');
    // twice the image's pixels to a screen pixel, twice as long
    const m = waiting(.9), wide = dashesIn(whole(m, how({ editing: true, task: new Set([0, 1]), perScreen: 2 })).get(named(m, 5, 2)));
    const k = wide.findIndex(([, end], i) => wide[i + 1]?.[0][0] - end[0] > 1);
    near(wide[k][1][0], 20 + 32, 'the first dash is of 32'); near(wide[k + 1][0][0], 20 + 42, 'and the second begins after a gap of 10');
  },
  'a dash runs on into a segment that goes the other way, and is as long in depth as across'() {
    const task = new Set([0, 1]), editing = { editing: true, task };
    // the vessel runs from 2 by 5 to 1, its two segments both from 5
    const back = model([[1, 10, 20], [2, 50, 20], [5, 21, 20]], [{ id: 1, a: 5, b: 1, vessel: 1, probability: .5 }, { id: 2, a: 5, b: 2, vessel: 1, probability: .5 }]);
    const inked = [...whole(back, how(editing)).values()].flatMap(dashesIn).map((d) => d.map(([x]) => 100 - x).sort((a, b) => a - b));
    for (let x = .5; x < 80; x++) assert.equal(inked.some(([a, b]) => x >= a && x < b), x % 12 < 7, `${x} pixels along`);
    // straight down through nine slices, four pixels each
    const down = model([[1, 10, 20, 0], [2, 10, 20, 9]], [{ id: 1, a: 1, b: 2, probability: .5 }], { slices: 10 });
    const inks = dashesIn(whole(down, how(editing)).get('s1'));
    near(inks.reduce((t, [a, b]) => t + apart(a, b), 0), 3 * 7, 'three dashes of seven in 36 pixels');
  },
  'a stretch lying whole in a dash\'s gap still shows, so a click finds it'() {
    // the gap of a dotted line is five pixels; points two pixels apart
    const m = model([[1, 10, 20], [2, 20, 20]], [{ id: 1, a: 1, b: 2, via: [11.25, 12.25].map((x, k) => ({ id: 5 + k, x, y: 20, z: 0, r: 2 })), probability: .1 }]);
    const nodes = whole(m, how({ editing: true, task: new Set([0, 1, 2]) }));
    assert.equal(nodes.size, 3);
    assert.ok(nodes.get(named(m, 5, 6)).at.length >= 2);
  },
  'points are handles while asked for, each a node a click finds, the ones the page leaves undrawn clear'() {
    // a junction at 2, tips at 1, 3 and 4, a curve point at 5; 4 is a doubt's own tip
    const m = model([[1, 10, 20], [2, 30, 20], [3, 50, 20], [4, 30, 40]], [{ id: 1, a: 1, b: 2, via: [{ id: 5, x: 20, y: 20, z: 0, r: 2 }] }, { id: 2, a: 2, b: 3 }, { id: 3, a: 2, b: 4, doubt: true }]);
    const points = (more) => new Map([...whole(m, how(more))].filter(([, n]) => n.mode === POINTS));
    assert.equal(points().size, 0);
    const all = points({ handles: true });
    assert.deepEqual(names(all), ['p1', 'p2', 'p3', 'p4', 'p5']);
    assert.deepEqual(all.get('p3').at, [[100, 40, 0]]);
    assert.deepEqual([all.get('p2').colour, all.get('p1').colour], [COLOURS.junctions, COLOURS.beside]);
    const opacity = (list) => names(list).map((k) => Math.round(list.get(k).opacity * 10) / 10);
    assert.deepEqual(opacity(all), [1, .4, 1, 0, 0], 'the junction waits on the doubt; the doubt\'s tip and the tube\'s curve point are clear');
    const over = points({ handles: true, over: true });
    assert.deepEqual(opacity(over), [1, .4, 1, 0, 1]);
    // smaller over the stack, a junction a ring as wide in both
    assert.deepEqual([all, over].map((list) => ['p1', 'p2', 'p5'].map((k) => [list.get(k).size, list.get(k).ring].map((v) => v && +v.toFixed(2)))), [[[4.4, undefined], [9.2, 1.2], [3.2, undefined]], [[3.08, undefined], [9.2, 1.2], [2.24, undefined]]]);
  },
  'while a point is dragged a click passes through the lines it draws after it, for what lies under them to be found'() {
    const m = two(), at = whole(m, how({ handles: true, moving: 1 }));
    assert.deepEqual([[1, 5], [5, 2], [3, 4]].map(([a, b]) => at.get(named(m, a, b)).pick), [false, true, true]);
    assert.ok(['p1', 'p2', 'p3'].every((p) => at.get(p).pick), 'the points stay');
    assert.deepEqual(['p1', 'p2', 'p3'].map((p) => at.get(p).opacity), [1, 0, 0], 'the one dragged alone shows');
    const along = whole(m, how({ handles: true, moving: 5 })).get('p5');
    assert.deepEqual([at.get('p1').colour, along.colour, along.size, along.opacity], [COLOURS.beside, COLOURS.mark, 9, 1], 'marked, but for the end of a vessel');
  },
  'the vessel whose width is asked has its two rims, and a dot on each at each of its points, the one chosen filled'() {
    const m = two(), own = m.segments.map((_, i) => i).filter((i) => !named(m, 3, 4).endsWith(`s${m.segments[i].id}`));
    const item = (chosen) => ({ segments: own, width: { points: [{ id: 1, um: 4 }, { id: 5, um: 4 }], chosen } });
    const nodes = read(drawing().item.whole(m, how({ item: item(5) })));
    assert.deepEqual(names(nodes).filter((k) => nodes.get(k).pick), ['w1:-1', 'w1:1', 'w5:-1', 'w5:1']);
    // the vessel runs along y = 40 pixels; two µm out are four pixels
    for (const [name, at] of [['w1:-1', [20, 36, 0]], ['w1:1', [20, 44, 0]], ['w5:1', [60, 44, 1]]]) assert.deepEqual([nodes.get(name).at, nodes.get(name).ring], [[at], 1.5], name);
    assert.deepEqual([nodes.get('w1:1-in').colour, nodes.get('w5:1-in').colour], ['#000000', COLOURS.mark], 'the ones not chosen are hollow');
    const rim = nodes.get('rims').at.filter(([x]) => x < 60);
    assert.ok(rim.length > 20 && rim.every(([, y]) => Math.abs(Math.abs(y - 40) - 4) < 1e-3), 'the rims as far apart as the width');
    assert.equal(rimPoint('w5:-1'), 5);
    assert.deepEqual(['p5', 's1', 'w5:1-in', null].map(rimPoint), [null, null, null, null]);
    // the vessel itself a line of the marks' over a dark one
    const line = nodes.get('item'), under = nodes.get('item-rim');
    assert.deepEqual([line.colour, line.width, under.colour, under.width], [COLOURS.mark, 2, '#000000', 5]);
    assert.deepEqual(names(read(drawing().item.whole(m, how({ item: { segments: own } })))), ['item', 'item-rim'], 'no rims where no width is asked');
  },
  'the junction asked about has a ring round it, over a dark one, that keeps clear of the vessels there'() {
    const m = two(), nodes = read(drawing().item.whole(m, how({ perScreen: 2, item: { node: 2 } }))), { at, colour, size, ring, radii, pick } = nodes.get('item');
    assert.deepEqual([at, colour, size, ring, pick], [[[100, 40, 2]], COLOURS.mark, 20, 2, false]);
    // twice its radius of 3 µm, and half the ring's own line
    assert.deepEqual([...radii], [2 * 3 / UM + 2]);
    assert.deepEqual([nodes.get('item-rim').colour, nodes.get('item-rim').ring], ['#000000', 5]);
    assert.equal(drawing().item.whole(m, how()), null, 'none where nothing is asked');
  },
  'what is said of an element stands beside it, at the places along it it is said of'() {
    const m = two(), name = named(m, 1, 5), nodes = whole(m, how({ said: { id: name, labels: [{ at: { x: 10, y: 20, z: 0 }, text: '⌀ 2.0 µm' }] } }));
    assert.deepEqual(nodes.get(name).labels, [{ at: [20, 40, 0], text: '⌀ 2.0 µm' }]);
    assert.equal([...nodes.values()].filter((n) => n.labels).length, 1);
  },
  'what never moves is merged: the dense boxes dashed, the damaged areas outlined and hatched'() {
    const box = (x0, y0) => ({ x0, y0, x1: x0 + 5, y1: y0 + 5 }), area = [[30, 30], [40, 30], [40, 40], [30, 40]];
    const m = model([[1, 10, 20], [2, 50, 20], [3, 31, 35], [4, 39, 35]], [{ id: 1, a: 1, b: 2 }, { id: 2, a: 3, b: 4 }],
      { dense_regions: [box(5, 5), box(20, 5)], excluded_regions: [{ polygon: area }] });
    const nodes = whole(m, how()), middle = (m.slices - 1) / 2;
    assert.deepEqual(names(nodes), ['dense', 'excluded', 'excluded-hatch', 's1', 's2']);
    const dense = dashesIn(nodes.get('dense'));
    assert.deepEqual([nodes.get('dense').colour, nodes.get('dense').at.every((p) => p[2] === middle)], [COLOURS.dense, true]);
    assert.deepEqual(dense[0], [[10, 10, middle], [16, 10, middle]]);
    // forty pixels round, six in ten of them inked
    near(dense.reduce((t, [a, b]) => t + apart(a, b), 0), 2 * 24, 'the two boxes\' ink');
    assert.equal(nodes.get('excluded').at.length, 2 * area.length);
    const hatch = dashesIn(nodes.get('excluded-hatch'));
    assert.ok(hatch.length > 3 && hatch.every((d) => d.every(([x, y]) => x >= 60 && x <= 80 && y >= 60 && y <= 80)), 'the hatching stays inside the area');
    assert.deepEqual([nodes.get('s1').opacity, nodes.get('s2').opacity].map((v) => +v.toFixed(2)), [.8, .24], 'a vessel lying in it fades');
    assert.equal(+whole(m, how({ widths: false })).get('s2').opacity.toFixed(2), .24, 'a hairline too');
  },
  'the hatching leaves out the hollow of a damaged area that is no plain shape'() {
    // a U, its hollow open upwards, crossed by lines that enter it twice
    const u = [[10, 10], [20, 10], [20, 30], [30, 30], [30, 10], [40, 10], [40, 40], [10, 40]];
    const m = model([[1, 60, 60], [2, 80, 60]], [{ id: 1, a: 1, b: 2 }], { excluded_regions: [{ polygon: u }] });
    const hatch = dashesIn(whole(m, how()).get('excluded-hatch')), inside = hatch.map(([a, b]) => Mo.excluded(m, { x: (a[0] + b[0]) / 2 * UM, y: (a[1] + b[1]) / 2 * UM }));
    assert.ok(hatch.length > 10 && inside.every(Boolean), `${inside.filter((x) => !x).length} of ${hatch.length} lines outside it`);
  },
  'the area being checked and the line being drawn are dashed'() {
    const m = two(), at = [{ x: 10, y: 20, z: 0 }, { x: 10, y: 45, z: 0 }], nodes = whole(m, how({ area: { x0: 0, y0: 0, x1: 20, y1: 20 }, band: at }));
    assert.deepEqual([nodes.get('area').colour, nodes.get('drawing').colour], [COLOURS.mark, COLOURS.drawing]);
    near(apart(...dashesIn(nodes.get('area'))[0]), 7, 'the area\'s dash');
    assert.ok(!whole(m, how({ area: { x0: 0, y0: 0, x1: 20, y1: 20 }, within: { x0: 0, y0: 0, x1: 20, y1: 20 } })).has('area'), 'none while the area fills the view');
    assert.deepEqual(['drawing-start', 'drawing'].map((k) => whole(m, how({ band: at, loose: true })).get(k)?.size), [6, undefined], 'a dot where it starts from nothing');
    assert.ok(!nodes.has('drawing-start'));
    near(apart(...dashesIn(nodes.get('drawing'))[0]), 5, 'the drawn line\'s dash');
  },
  'a declined vessel is not drawn, nor one with both ends out of what is shown'() {
    const m = two(), i = m.segments.indexOf(segment(m, 3, 4));
    assert.ok(!whole(Mf.decide(m, [i], 'rejected'), how()).has(named(m, 3, 4)));
    assert.deepEqual(names(whole(m, how({ handles: true, seen: (n) => n.x < 25 && n.y < 30 }))), ['p1', named(m, 1, 5)].sort());
    const none = model([], []);
    assert.deepEqual([drawing().vessels.whole(none, how()), drawing().points.whole(none, how())], [null, null], 'nothing to draw, no file');
  },
  'a name says what of the model it is, and nothing of what no click takes'() {
    assert.deepEqual(['s12', 'p5', 'dense', 'excluded-hatch', 'area'].map(elementOf), [{ segment: 12 }, { node: 5 }, null, null, null]);
  },
  'a click passes through all that is no vessel and no point, and the points are a drawing of their own'() {
    const m = model([[1, 10, 20], [2, 50, 20]], [{ id: 1, a: 1, b: 2 }], { dense_regions: [{ x0: 5, y0: 5, x1: 10, y1: 10 }], excluded_regions: [{ polygon: [[30, 30], [40, 30], [40, 40], [30, 40]] }] });
    const h = how({ handles: true, area: { x0: 0, y0: 0, x1: 20, y1: 20 }, band: [{ x: 10, y: 20, z: 0 }, { x: 10, y: 45, z: 0 }] }), { vessels, points } = drawing();
    const v = read(vessels.whole(m, h)), p = read(points.whole(m, h)), taken = (nodes) => names(nodes).filter((k) => nodes.get(k).pick);
    assert.deepEqual([names(v), taken(v)], [['dense', 'excluded', 'excluded-hatch', 's1'], ['s1']]);
    assert.deepEqual([names(p), taken(p)], [['drawing', 'p1', 'p2'], ['p1', 'p2']]);
  },
  'a change sends again only the nodes it changed, and names the ones gone'() {
    const m = two(), { vessels, points } = drawing(), h = how({ handles: true });
    const patch = (to, now) => { const p = [vessels.patch(to, now), points.patch(to, now)]; return { files: p.map((x) => x.file), nodes: both(p.map((x) => x.file)), gone: p.flatMap((x) => x.gone).sort() }; };
    vessels.whole(m, h); points.whole(m, h);
    assert.deepEqual(patch(m, h), { files: [null, null], nodes: new Map(), gone: [] });
    const moved = Mf.moveNode(m, 1, { x: 12, y: 24, z: 0 }), p = patch(moved, h), now = whole(moved, h);
    // 1's own segment, and the next, whose curve bends towards it
    assert.deepEqual([names(p.nodes), p.gone], [['p1', named(m, 1, 5), named(m, 5, 2)].sort(), []]);
    for (const [name, node] of p.nodes) assert.deepEqual(node, now.get(name), `${name} as the whole drawing has it`);
    const rest = Mf.deleteSegment(moved, moved.segments.indexOf(segment(moved, 3, 4))), less = patch(rest, h);
    assert.deepEqual([less.files, less.gone], [[null, null], ['p3', 'p4', named(m, 3, 4)].sort()]);
    assert.equal(patch(rest, { ...h, look: () => '#123456' }).nodes.size, 5, 'a look set anew, every node in it');
  },
  'a small drawing whole, by its hash'() {
    const { vessels, points } = drawing(), h = how({ handles: true }), hash = crypto.createHash('sha256');
    for (const d of [vessels, points]) hash.update(new Uint8Array(d.whole(two(), h)));
    assert.equal(hash.digest('hex').slice(0, 16), '7c3a19aab5fbe9f4');
  },
};

for (const [name, fn] of Object.entries(tests)) { fn(); console.log('ok', name); }
