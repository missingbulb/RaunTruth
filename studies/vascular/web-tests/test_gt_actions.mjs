// The vessel model's ids, and the study's GT actions (web/model/gt_actions.js), on small drawn models, under Node.
// Run: node tests/test_gt_actions.mjs
import assert from 'node:assert/strict';
import * as MoModule from '../web/model/model.js';
import * as SModule from '../web/model/gt_actions.js';
import { build } from '../web/model/model_items.js';
import { DOUBT_BELOW, doubtful } from '../web/model/walk.js';
import { actionLog, replay, readHistory, writeHistory } from '../../../web/models/truth_actions.js';
import { freezing } from './frozen.mjs';
// every model handed to an edit frozen, so one written in place throws
const Mo = freezing(MoModule);
const S = freezing(SModule);

// a v2 file: a vessel 1 - 2 with a curve point between, and two branches off 2, to 3 and to 4
const file = (extra = {}) => ({ format: 'vessel-model/2', source: 'acme.tif', slices: 4, size_px: [100, 100], um_per_px: 1,
  nodes: [{ id: 1, x: 0, y: 0, z: 0 }, { id: 2, x: 20, y: 0, z: 0 }, { id: 3, x: 20, y: 20, z: 0 }, { id: 4, x: 40, y: 0, z: 0 }],
  edges: [{ id: 1, a: 1, b: 2, state: 'vessel', via: [{ x: 10, y: 4, z: 0 }] }, { id: 2, a: 2, b: 3, state: 'vessel', via: [] },
    { id: 3, a: 2, b: 4, state: 'vessel', via: [] }], ...extra });
const ids = (m) => m.segments.map((s) => s.id);
const spans = (m) => Object.fromEntries(m.segments.map((s) => [s.id, `${s.a}-${s.b}`]));

// a drawn model for the actions: a junction at 2 where three vessels meet (one with a curve point), a tip 8 under 3, and a
// low-confidence vessel 5 - 6 across the field's far corner, with radii so the widths are estimates; a run of before, its
// edges with the states it wrote
const OLD_DOUBT = 'candidate';  // word-ban waived: an old run's own state
const DAY = '2026-11-17T10:00:00.000Z';
const drawn = (over = {}) => ({ format: 'vessel-model/2', source: 'acme.tif', slices: 4, size_px: [100, 100], um_per_px: 1, score: { seconds: 3 },
  nodes: [[1, 0, 0], [2, 20, 0], [3, 20, 20], [4, 40, 0], [5, 60, 60], [6, 80, 60], [8, 20, 40]].map(([id, x, y]) => ({ id, x, y, z: 0, r: 2 })),
  edges: [{ a: 1, b: 2, state: 'vessel', proposed: 'vessel', via: [{ x: 10, y: 4, z: 0, r: 2 }] }, { a: 2, b: 3, state: 'vessel', proposed: 'vessel', via: [] },
    { a: 2, b: 4, state: 'vessel', proposed: 'vessel', via: [] }, { a: 5, b: 6, state: OLD_DOUBT, proposed: OLD_DOUBT, confidence: .3, via: [{ x: 70, y: 62, z: 0, r: 2 }] },
    { a: 3, b: 8, state: 'vessel', proposed: 'vessel', via: [] }], ...over });
const start = (over) => S.start(drawn(over));
const doc = (m) => Mo.toJSON(m);
const act = (a) => ({ at: DAY, ...a });

// a run as the algorithm now gives it: no state on its edges, a faint one marked, each traced one with its probability
const run = () => drawn({ edges: [{ a: 1, b: 2, probability: 1, via: [{ x: 10, y: 4, z: 0, r: 2 }] }, { a: 2, b: 3, probability: 1, via: [] },
  { a: 2, b: 4, via: [] }, { a: 5, b: 6, faint: true, probability: .3, via: [{ x: 70, y: 62, z: 0, r: 2 }] }, { a: 3, b: 8, probability: .8, via: [] }] });
const vesselAt = (m, a, b) => build(m).vessels.find((v) => v.ids.includes(a) && (b == null || v.ids.includes(b)));

const tests = {
  'a run\'s faint vessel is a vessel of its model, its probability beside it and not in the file'() {
    const m = S.start(run());
    assert.ok(m.segments.every((s) => Mo.confirmed(s) && Mo.unanswered(s)));
    const g = S.document(m);
    assert.equal(g.links.length, m.segments.length);
    assert.ok(g.links.every((l) => l.length === 2));
    assert.equal(vesselAt(m, 5).probability, .3);
    assert.equal(vesselAt(m, 3, 8).probability, .8);
  },
  'a vessel the algorithm gave under DOUBT_BELOW is a doubt, and none other is'() {
    const m = S.start(run());
    assert.equal(DOUBT_BELOW, .5);
    assert.ok(doubtful(vesselAt(m, 5)));
    assert.ok(!doubtful(vesselAt(m, 3, 8)) && !doubtful(vesselAt(m, 4)) && !doubtful(vesselAt(m, 1)));
    assert.ok(doubtful(vesselAt(S.start(drawn()), 5)), 'an old run\'s faint vessel stays a doubt');
    assert.ok(!doubtful(vesselAt(S.start(drawn({ edges: drawn().edges.map((e) => ({ ...e, confidence: e.confidence ?? .2 })) })), 1)),
      'an old run\'s confidence on a vessel it was sure of makes no doubt');
  },
  'a link\'s third value, written before, is read as nothing'() {
    const g = S.document(S.start(drawn()));
    const old = { ...g, links: g.links.map((l) => [...l, .4]) };
    assert.deepEqual(S.document(S.load(old)), S.document(S.load(g)));
  },
  'the viewer reads the model alone, and a run\'s links are its hints\' ids'() {
    assert.equal(S.MODEL_ONLY_VIEW, true);
    const g = S.document(S.start(run()));
    assert.deepEqual([...S.ids(g)], g.links.map(([a, b]) => `${Math.min(a, b)}-${Math.max(a, b)}`));
  },
  'every segment has an id, none repeated, in creation order'() {
    const m = Mo.parse(file());
    assert.deepEqual(ids(m), [1, 2, 3, 4]);
  },
  'toJSON then parse keeps every point id and segment id'() {
    let m = Mo.parse(file());
    m = Mo.identify(Mo.splitSegment(m, 2, .5)[0]);
    m = Mo.identify(Mo.cutSegment(m, 0, .3, .6));
    const back = Mo.parse(Mo.toJSON(m));
    assert.deepEqual([...back.nodes.keys()].sort((a, b) => a - b), [...m.nodes.keys()].sort((a, b) => a - b));
    assert.deepEqual(spans(back), spans(m));
    assert.equal(new Set(ids(back)).size, ids(back).length);
  },
  'a curve point keeps the id the file gives it, and takes a free one when it has none or a taken one'() {
    const f = file();
    f.edges[0].via = [{ id: 40, x: 5, y: 2, z: 0 }, { id: 2, x: 15, y: 2, z: 0 }, { x: 18, y: 1, z: 0 }];
    const m = Mo.parse(f);
    assert.ok(m.nodes.has(40));
    const free = [...m.nodes.keys()].filter((k) => ![1, 2, 3, 4, 40].includes(k));
    assert.equal(free.length, 2, 'the other two curve points were given ids of their own');
    assert.equal(m.nodes.size, 7);
  },
  'toJSON writes the ids it keeps'() {
    const out = Mo.toJSON(Mo.parse(file()));
    assert.deepEqual(out.edges[0].segment_ids, [1, 2]);
    assert.deepEqual(out.edges[1].segment_ids, [3]);
    assert.deepEqual(out.edges[2].segment_ids, [4]);
    assert.equal(typeof out.edges[0].via[0].id, 'number');
    assert.ok(!('segment_ids' in (out.edges[0].extra ?? {})));
  },
  'an edge whose segment_ids do not fit is given fresh ones, never a repeat'() {
    const f = file();
    f.edges[0].segment_ids = [9]; // two segments, one id
    f.edges[1].segment_ids = [9];
    const m = Mo.parse(f);
    assert.equal(new Set(ids(m)).size, 4);
    assert.equal(m.segments[2].id, 9, 'the edge that fits keeps its id');
  },
  'identify gives a segment without an id, or a repeat, one of its own, and changes nothing otherwise'() {
    const m = Mo.parse(file());
    assert.equal(Mo.identify(m), m);
    const bent = Mo.splitSegment(m, 2, .5)[0];
    const o = Mo.identify(bent);
    assert.notEqual(o, bent);
    assert.equal(o.segments[2].id, 3, 'the first half keeps the vessel\'s id');
    assert.equal(o.segments[3].id, 5, 'the second takes one more than the largest');
    assert.equal(Mo.identify(o), o);
  },
  'a new point takes one more than the largest id the model has had, never one given before'() {
    const m = Mo.parse(file());
    assert.deepEqual([...m.nodes.keys()], [1, 2, 3, 4, 5]);
    const [o, id] = Mo.splitSegment(m, 2, .5);
    assert.equal(id, 6);
    const [p, next] = Mo.splitSegment(o, 2, .5);
    assert.equal(next, 7);
    const gone = Mo.removeBend(Mo.identify(p), 7);
    assert.ok(!gone.nodes.has(7));
    assert.equal(Mo.splitSegment(gone, 0, .5)[1], 8, 'a deleted point\'s id is not given again');
  },
};

// every action type, done by the study's run and by calling model.js directly, on the same model by the same ids
const CASES = (m) => {
  const at = (id) => m.segments.findIndex((x) => x.id === id), to = { x: 25, y: 22, z: 1 };
  return {
    'move-node': [{ node: 3, to }, Mo.moveNode(m, 3, to)],
    attach: [{ node: 6, to: { x: 78, y: 58, z: 0 }, onto: { segment: 4, t: .5 } }, Mo.attach(Mo.moveNode(m, 6, { x: 78, y: 58, z: 0 }), 6, { segment: at(4), t: .5 })],
    connect: [{ from: { node: 8 }, to: { segment: 4, t: .5 } }, Mo.connect(m, { node: 8 }, { segment: at(4), t: .5 })],
    draw: [{ from: { node: 4 }, to: { point: { x: 60, y: 20, z: 0 } } }, Mo.drawSegment(m, { node: 4 }, { point: { x: 60, y: 20, z: 0 } })[0]],
    split: [{ segment: 3, t: .5 }, Mo.splitSegment(m, at(3), .5)[0]],
    cut: [{ segment: 3, ta: .4, tb: .6 }, Mo.cutSegment(m, at(3), .4, .6)],
    'remove-bend': [{ node: 9 }, Mo.removeBend(m, 9)],
    'delete-node': [{ node: 8 }, Mo.deleteNode(m, 8)],
    'delete-segment': [{ segments: [5, 6] }, Mo.deleteSegment(Mo.deleteSegment(m, at(6)), at(5))],
    'split-junction': [{ node: 2, zScale: 2 }, Mo.splitJunction(m, 2, 2)],
    review: [{ segment: 5, verdict: 'accepted' }, Mo.review(m, at(5), 'accepted')],
    decide: [{ segments: [1, 2], verdict: 'rejected' }, Mo.decide(m, [at(1), at(2)], 'rejected')],
    'check-junction': [{ node: 2, on: true }, Mo.checkJunction(m, 2, true)],
    'set-width': [{ points: [{ point: 3, width: { um: 3, how: 'nudge' } }, { point: 8, width: { um: 2.5, how: 'measured' } }] },
      Mo.setWidths(m, [[3, { um: 3, how: 'nudge' }], [8, { um: 2.5, how: 'measured' }]])],
  };
};

Object.assign(tests, {
  'every action does what calling model.js directly does'() {
    const m = start();
    const cases = CASES(m);
    assert.equal(Object.keys(cases).length, 14);
    for (const [type, [fields, want]] of Object.entries(cases)) {
      const got = S.run(m, act({ type, ...fields }));
      assert.ok(!('skip' in got), `${type}: ${got.skip}`);
      assert.deepEqual(doc(got), doc(Mo.identify(want)), type);
    }
  },
  'an action leaves the model it was given as it was'() {
    const m = start(), before = JSON.stringify(doc(m));
    for (const [type, [fields]] of Object.entries(CASES(m))) S.run(m, act({ type, ...fields }));
    assert.equal(JSON.stringify(doc(m)), before);
  },
  'an action whose item is gone, or that changes nothing, is skipped with why'() {
    const m = start();
    assert.deepEqual(S.run(m, act({ type: 'split', segment: 99, t: .5 })), { skip: 'its vessel is gone' });
    assert.deepEqual(S.run(m, act({ type: 'delete-segment', segments: [1, 99] })), { skip: 'its vessel is gone' });
    assert.deepEqual(S.run(m, act({ type: 'move-node', node: 99, to: { x: 1, y: 1, z: 1 } })), { skip: 'its point is gone' });
    assert.deepEqual(S.run(m, act({ type: 'connect', from: { node: 1 }, to: { node: 99 } })), { skip: 'its point is gone' });
    const kept = S.run(m, act({ type: 'review', segment: 1, verdict: 'accepted' }));
    assert.ok(!('skip' in kept), 'a vessel waiting for a verdict takes one');
    assert.deepEqual(S.run(kept, act({ type: 'review', segment: 1, verdict: 'rejected' })), { skip: 'nothing to change' }, 'only a vessel waiting for a verdict is reviewed');
    assert.deepEqual(S.run(m, act({ type: 'move-node', node: 1, to: { x: 0, y: 0, z: 0 } })), { skip: 'nothing to change' });
    assert.deepEqual(S.run(m, act({ type: 'set-width', points: [{ point: 3, width: null }] })), { skip: 'nothing to change' });
    assert.deepEqual(S.run(m, act({ type: 'set-width', points: [{ point: 99, width: { how: 'unclear' } }] })), { skip: 'its point is gone' });
    assert.deepEqual(S.run(m, act({ type: 'set-width', segments: [1], width: null })), { skip: 'nothing to change' });
    assert.ok(S.run(m, act({ type: 'unknown' })).skip);
  },
  'undo then redo through the action log gives an equal document, step by step'() {
    const log = actionLog(S);
    log.open({ name: 'a.tif' }, 'vascular');
    log.ran({ algorithm: { key: 'v2' }, output: drawn() });
    const m = log.model, types = [], docs = [doc(m)];
    for (const [type, [fields]] of Object.entries(CASES(m)).filter(([t]) => !['attach', 'connect', 'remove-bend', 'delete-node', 'delete-segment', 'split-junction', 'draw'].includes(t))) {
      const r = log.act({ type, ...fields }); assert.ok(r.model, type);
      types.push(type); docs.push(doc(log.model));
    }
    for (let k = types.length; k > 0; k--) { log.undo(); assert.deepEqual(doc(log.model), docs[k - 1], `undone ${types[k - 1]}`); }
    for (let k = 1; k <= types.length; k++) { log.redo(); assert.deepEqual(doc(log.model), docs[k], `redone ${types[k - 1]}`); }
  },
  'the log replays to the same document as the file it wrote reads back to'() {
    const log = actionLog(S);
    log.open({ name: 'a.tif' }, 'vascular');
    log.ran({ algorithm: { key: 'v2' }, output: drawn() });
    log.act({ type: 'split', segment: 3, t: .5 });
    log.act({ type: 'move-node', node: 11, to: { x: 22, y: 9, z: 0 } });
    log.act({ type: 'delete-segment', segments: [8] });
    const stored = S.document(log.model);
    assert.deepEqual(S.document(replay(S, log.actions).model), stored);
    assert.deepEqual(S.document(S.load(JSON.parse(JSON.stringify(stored)))), stored, 'the study\'s document of what it loaded is the file');
  },
  'a model read again counts its ids on from its largest, so no point or segment id is given twice'() {
    let m = start();
    m = S.run(m, act({ type: 'split', segment: 3, t: .5 }));
    m = S.run(m, act({ type: 'split', segment: 3, t: .3 }));
    const back = S.load(JSON.parse(JSON.stringify(S.document(m))));
    const more = S.run(back, act({ type: 'split', segment: 4, t: .5 }));
    const nodes = [...more.nodes.keys()], segs = more.segments.map((x) => x.id);
    assert.equal(new Set(nodes).size, nodes.length);
    assert.equal(new Set(segs).size, segs.length);
    assert.ok(Math.max(...nodes) > Math.max(...back.nodes.keys()));
  },
  'a width keeps what was said and how, and neither a day nor who said it'() {
    const m = start();
    const got = S.run(m, { type: 'set-width', points: [{ point: 1, width: { um: 3, how: 'nudge', on: '2000-01-01' } }], at: '2027-01-02T23:00:00.000Z', by: 'jane@lab.example' });
    assert.deepEqual(Mo.widthAt(got, 1), { um: 3, how: 'nudge' });
  },
  'where is in the image\'s pixels, whatever a pixel measures'() {
    const m = start({ um_per_px: .5 }), n = m.nodes.get(3);
    assert.deepEqual([n.x, n.y], [20, 20], 'the point is at 20 µm, pixel 40');
    assert.deepEqual(S.where(act({ type: 'delete-node', node: 3 }), m), [35, 35, 45, 45, 0]);
    assert.deepEqual(S.where(act({ type: 'move-node', node: 3, to: { x: 30, y: 10, z: 2 } }), m), [55, 15, 65, 25, 2]);
  },
  'the file has no clock: the same model is the same document a day apart'() {
    const m = start(), real = Date;
    const at = (iso) => { globalThis.Date = class extends real { constructor(...a) { super(...(a.length ? a : [iso])); } static now() { return new real(iso).getTime(); } }; };
    try {
      at('2026-11-17T09:00:00Z'); const one = JSON.stringify(S.document(m));
      at('2026-11-18T09:00:00Z'); const two = JSON.stringify(S.document(m));
      assert.equal(one, two);
    } finally { globalThis.Date = real; }
    assert.ok(!('corrected_at' in S.document({ ...m, corrected_at: 'x', corrections: 4 })) && !('corrections' in S.document({ ...m, corrections: 4 })));
  },
  'the file is the graph of the vessels there, and what a person did on them is work'() {
    // req/vascular/model/no-undecided, req/shell/study/model-schema
    let m = start();
    m = S.run(m, act({ type: 'draw', from: { node: 4 }, to: { point: { x: 60, y: 20, z: 0 } } }));
    m = S.run(m, act({ type: 'decide', segments: [3], verdict: 'rejected' }));
    m = S.run(m, act({ type: 'decide', segments: [1, 2], verdict: 'accepted' }));
    const file = S.document(m);
    assert.deepEqual(Object.keys(file).sort(), ['image', 'links', 'nodes']);
    assert.deepEqual(file.image, { size: [100, 100, 4], um_per_px: 1 });
    const by = (a, b) => file.links.filter(([p, q]) => (p === a && q === b) || (p === b && q === a));
    assert.deepEqual([by(1, 9), by(9, 2), by(2, 4), by(3, 8), by(4, 11)].map((l) => l.length), [1, 1, 1, 1, 1], 'a vessel is there whether anyone judged it');
    assert.deepEqual(by(2, 3), [], 'the tagger\'s no is the history\'s');
    assert.deepEqual(by(5, 6).concat(by(5, 10)), [], 'a faint vessel the tagger never took into the model');
    assert.deepEqual(file.nodes.find(([id]) => id === 9), [9, 10, 4, 0, 4], 'a point is its id, its place and its width');
    assert.ok(!file.nodes.some(([id]) => id === 5 || id === 10), 'a point no vessel passes is not there');
    assert.deepEqual(S.work(m).approved, [[1, 9], [9, 2], [4, 11]], 'accepted or drawn: the person\'s');
    // the model being tagged is not touched: what is undecided there is still to be judged
    assert.equal(m.segments.filter(Mo.unanswered).length, 4);
    assert.deepEqual(S.document(S.load(JSON.parse(JSON.stringify(file)))), file);
  },
  'a link carries no confidence: a vessel kept is [a, b] like any other'() {
    const m = S.run(start(), act({ type: 'review', segment: 5, verdict: 'accepted' }));
    assert.deepEqual(S.document(m).links.filter(([a]) => a === 5 || a === 10), [[5, 10], [10, 6]]);
    assert.ok(S.document(m).links.every((l) => l.length === 2));
  },
  'a file is read with the work its history says was done on it, and gives the same work back'() {
    let m = start();
    for (const a of [{ type: 'decide', segments: [1, 2], verdict: 'accepted' }, { type: 'check-junction', node: 2, on: true },
      { type: 'set-width', points: [{ point: 3, width: { um: 3.4, how: 'nudge' } }, { point: 8, width: { how: 'unclear' } }] },
      { type: 'missed-checked', area: 0, box: { x0: 0, y0: 0, x1: 50, y1: 50 }, slices: [0, 3] }, { type: 'area-done', area: 1, box: { x0: 50, y0: 0, x1: 100, y1: 50 }, slices: [0, 3] }]) m = S.run(m, act(a));
    const junction = S.run(start(), act({ type: 'unclear-junction', node: 2, on: true }));
    assert.deepEqual(S.work(junction).unclear, [2]);
    const file = JSON.parse(JSON.stringify(S.document(m))), work = S.work(m);
    assert.ok(work.approved.includes(2) && work.approved.some((l) => String(l) === '1,9'));
    assert.deepEqual(work.checked, [{ kind: 'missed', box: [0, 0, 0, 50, 50, 3], area: 0 }, { kind: 'area', box: [50, 0, 0, 100, 50, 3], area: 1 }]);
    assert.deepEqual(work.widths, [[3, 'nudge'], [8, 'unclear']]);
    const bare = S.load(file), back = S.load({ ...file, work });
    assert.deepEqual(S.work(bare), { approved: [], checked: [] }, 'the file alone says nothing a person did');
    assert.deepEqual(S.work(back), work);
    assert.deepEqual(S.document(back), file);
    assert.deepEqual([Mo.widthAt(back, 3), Mo.widthAt(back, 8), back.nodes.get(8).r], [{ um: 3.4, how: 'nudge' }, { how: 'unclear' }, 2]);
    assert.equal(back.segments.find((x) => x.a === 1).verdict, 'accepted');
    assert.ok(Mo.checkedJunction(back, 2) && !S.final(back));
  },
  'a model file of before the graph is refused'() {
    const file = { format: 'vessel-model/3', source: 'acme.tif', slices: 4, size_px: [100, 100], um_per_px: 1, z_step_um: 1,
      nodes: [{ id: 1, x: 0, y: 0, z: 0, r: 2 }, { id: 2, x: 40, y: 0, z: 0, r: 2 }],
      edges: [{ id: 1, a: 1, b: 2, vessel: 1, checked: true, via: [{ x: 20, y: 1, z: 0, r: 2 }] }], reviewed_regions: [], excluded_regions: [] };
    assert.throws(() => S.load(JSON.parse(JSON.stringify(file))), Mo.ModelError);
  },
  'describe and where read every action, and where is null for an item that is gone'() {
    const m = start();
    const cases = CASES(m);
    let boxes = 0;
    for (const [type, [fields]] of Object.entries(cases)) {
      const a = act({ type, ...fields });
      assert.ok(S.describe(a, 1, m) && S.describe(a, 3, m), type);
      const w = S.where(a, m);
      assert.ok(w && w.length === 5 && w[2] > w[0] && w[3] > w[1], type);
      boxes++;
    }
    assert.equal(boxes, 14);
    assert.equal(S.describe(act({ type: 'delete-segment', segments: ['a', 'b', 'c'] }), 1), 'Deleted 3 segments');
    assert.equal(S.describe({ type: 'run', output: drawn() }), '5 vessels');
    assert.equal(S.where(act({ type: 'split', segment: 99, t: .5 }), m), null);
    assert.equal(S.where(act({ type: 'delete-node', node: 99 }), m), null);
  },
});

// req/vascular/truth/tasks and req/vascular/truth/widths: the four steps' own answers
Object.assign(tests, {
  'a junction nobody can tell is kept apart from those found right, and taken back'() {
    const m = start();
    const got = S.run(m, act({ type: 'unclear-junction', node: 2, on: true }));
    assert.deepEqual(got.unclear_junctions, [2]);
    assert.ok(!Mo.checkedJunction(got, 2), 'can\'t tell is no verdict that it is right');
    assert.ok(!('unclear_junctions' in S.document(got)) && !(S.document(got).checked_junctions ?? []).includes(2), 'the file is the model; a can\'t tell is the history\'s');
    const back = S.run(got, act({ type: 'unclear-junction', node: 2, on: false }));
    assert.deepEqual(back.unclear_junctions ?? [], []);
    assert.deepEqual(S.run(m, act({ type: 'unclear-junction', node: 99, on: true })), { skip: 'its point is gone' });
    // a verdict after it replaces it, and it replaces a verdict
    const right = S.run(got, act({ type: 'check-junction', node: 2, on: true }));
    assert.ok(Mo.checkedJunction(right, 2) && !(right.unclear_junctions ?? []).includes(2));
    const unsure = S.run(right, act({ type: 'unclear-junction', node: 2, on: true }));
    assert.ok(!Mo.checkedJunction(unsure, 2) && unsure.unclear_junctions.includes(2));
  },
  'Nothing else missing, one answer, keeps the area\'s missed box, and no slices seen or seconds it does not say'() {
    const m = start(), box = { x0: 0, y0: 0, x1: 50, y1: 50 };
    const got = S.run(m, act({ type: 'missed-checked', area: 0, box, slices: [0, 3] }));
    assert.deepEqual(got.reviewed_regions.at(-1), { x: [0, 50], y: [0, 50], z: [0, 3], step: 'missed', area: 0 });
  },
  'Nothing else missing from an older file keeps the area\'s missed box with the slices seen and the seconds spent'() {
    const m = start(), box = { x0: 0, y0: 0, x1: 50, y1: 50 };
    const got = S.run(m, act({ type: 'missed-checked', area: 0, box, slices: [0, 3], seen: 4, seconds: 95 }));
    assert.deepEqual(got.reviewed_regions.at(-1), { x: [0, 50], y: [0, 50], z: [0, 3], step: 'missed', area: 0, slices_seen: 4, seconds: 95 });
    assert.deepEqual(S.where(act({ type: 'missed-checked', area: 0, box, slices: [0, 3], seen: 4, seconds: 95 }), m), [0, 0, 50, 50, 1.5]);
    assert.ok(/missing/i.test(S.describe(act({ type: 'missed-checked', area: 0 }), 1)));
  },
  'Area done approves what stands, a doubt nobody answered kept, and says no width (req/vascular/truth/tasks)'() {
    const m = start(), box = { x0: 50, y0: 50, x1: 100, y1: 100 };
    const got = S.run(m, act({ type: 'area-done', area: 2, box, slices: [0, 3] }));
    assert.deepEqual(got.reviewed_regions.at(-1), { x: [50, 100], y: [50, 100], z: [0, 3], step: 'area', area: 2 });
    assert.equal(got.segments.find((x) => x.id === 5).verdict, 'accepted', 'an old run\'s doubt left unanswered is kept');
    const fresh = S.start(run()), doubt = (x) => x.segments.filter((g) => g.a === 5 || g.b === 6);
    const kept = S.run(fresh, act({ type: 'area-done', area: 2, box, slices: [0, 3] }));
    assert.ok(doubt(kept).every((g) => g.verdict === 'accepted') && S.work(kept).approved.some((l) => String(l) === '5,10'), 'a run\'s doubt left unanswered is approved');
    const no = S.run(S.run(fresh, act({ type: 'decide', segments: doubt(fresh).map((g) => g.id), verdict: 'rejected' })), act({ type: 'area-done', area: 2, box, slices: [0, 3] }));
    assert.ok(doubt(no).every((g) => g.verdict === 'rejected'), 'a doubt rejected stays rejected');
    const top = S.run(m, act({ type: 'area-done', area: 0, box: { x0: 0, y0: 0, x1: 50, y1: 50 }, slices: [0, 3] }));
    assert.equal(top.segments.find((x) => x.id === 3).verdict, 'accepted');
    assert.ok([...top.nodes.values()].every((x) => !x.width), 'a width nobody said stays unsaid');
    assert.equal(S.describe(act({ type: 'area-done', area: 2 }), 1), 'Area 3 done');
  },
  'the model is final once every area of the field is done, whatever the areas it was walked in (req/shell/ground-truth/final)'() {
    const done = (m, x0, y0, x1, y1, area = 0) => S.run(m, act({ type: 'area-done', area, box: { x0, y0, x1, y1 }, slices: [0, 3] }));
    let m = start();
    assert.equal(S.final(m), false, 'the algorithm\'s output alone is not final');
    assert.equal(S.progress(m), 0, 'nor any of the field done (req/setup/images-models/model-column)');
    m = done(done(done(m, 0, 0, 50, 50), 50, 0, 100, 50, 1), 50, 50, 100, 100, 2);
    assert.equal(S.final(m), false, 'three areas of four done is not final');
    assert.equal(S.progress(m), 0.75, 'its progress: the share of the field done');
    assert.equal(S.final(done(m, 0, 50, 50, 100, 3)), true, 'every area done is final');
    assert.equal(S.progress(done(m, 0, 50, 50, 100, 3)), 1);
    // a field walked in 2 x 2 areas for a while and then as a single one is final once their boxes cover it
    assert.equal(S.final(done(done(start(), 0, 0, 50, 50), 0, 0, 100, 100)), true);
    assert.equal(S.final(done(start(), 0, 0, 100, 99.9)), false, 'a strip left out is not done');
    // a file from the earlier steps did an area with all three of its steps; two of them alone do not
    const region = (step) => ({ x: [0, 100], y: [0, 100], z: [0, 3], on: '2026-11-01', step });
    const older = (steps) => ({ ...start(), reviewed_regions: steps.map(region) });
    assert.equal(S.final(older(['lines', 'missed', 'junctions'])), true);
    assert.equal(S.final(older(['lines', 'missed'])), false);
  },
  'a width is measured, stepped from it, or unclear, on a point; the file holds the width that stands there'() {
    const m = start();
    for (const width of [{ um: 3.4, how: 'measured' }, { um: 3.65, how: 'nudge' }, { how: 'unclear' }]) {
      const got = S.run(m, act({ type: 'set-width', points: [{ point: 3, width }] }));
      assert.deepEqual(Mo.widthAt(got, 3), width);
      assert.equal(Mo.widthAt(got, 8), null, 'the vessel’s other point is its own');
      assert.deepEqual(S.document(got).nodes.find(([id]) => id === 3), [3, 20, 20, 0, width.um ?? 4], 'a person\'s width where they gave one, else the algorithm\'s');
      assert.equal(Mo.widthAt(S.load(JSON.parse(JSON.stringify(S.document(got)))), 3), null, 'whose width it is, the history says');
    }
    assert.ok(Mo.measured({ um: 3.4, how: 'measured' }) && !Mo.measured({ how: 'unclear' }));
    assert.match(S.describe(act({ type: 'set-width', points: [{ point: 3, width: { how: 'unclear' } }] }), 1, m), /can.t tell/i);
    assert.equal(S.describe(act({ type: 'set-width', points: [{ point: 3, width: { um: 2, how: 'measured' } }, { point: 8, width: { um: 3, how: 'measured' } }] }), 1, m), 'Set the widths at 2 points');
    assert.equal(S.describe(act({ type: 'set-width', points: [{ point: 3, width: { um: 2, how: 'measured' } }] }), 1, m), 'Set a width: 2.00 µm');
    assert.deepEqual(S.where(act({ type: 'set-width', points: [{ point: 3, width: null }] }), m), [15, 15, 25, 25, 0]);
  },
  'a vessel from a junction to a junction, its width said, gets a point of its own at its middle carrying it'() {
    // junctions 1 and 2 joined straight, each with two tips of its own
    const m = S.start({ format: 'vessel-model/2', source: 'acme.tif', slices: 4, size_px: [100, 100], um_per_px: 1,
      nodes: [[1, 20, 50], [2, 60, 50], [3, 10, 40], [4, 10, 60], [5, 70, 40], [6, 70, 60]].map(([id, x, y]) => ({ id, x, y, z: 0, r: 2 })),
      edges: [[1, 2], [1, 3], [1, 4], [2, 5], [2, 6]].map(([a, b]) => ({ a, b, state: 'vessel', proposed: 'vessel', via: [] })) });
    const got = S.run(m, act({ type: 'set-width', segments: [1], width: { um: 3, how: 'measured' } }));
    const e = doc(got).edges.find((x) => [x.a, x.b].sort().join() === '1,2');
    assert.equal(e.via.length, 1);
    assert.deepEqual([e.via[0].x, e.via[0].width], [40, { um: 3, how: 'measured' }]);
  },
  'a width said of a vessel by its segments sets every one of its points'() {
    const m = start(), got = S.run(m, act({ type: 'set-width', segments: [3, 7], width: { um: 3, how: 'measured' } }));
    assert.deepEqual([2, 3, 8].map((id) => Mo.widthAt(got, id)?.um ?? null), [null, 3, 3], 'the junction carries none');
  },
});

// req/shell/ground-truth/history-file: an action as its history keeps it
Object.assign(tests, {
  'an action is recorded in pixels and slices to the nearest thousandth, whatever a pixel measures'() {
    const m = start({ um_per_px: .55 });
    assert.deepEqual(S.recorded(m, act({ type: 'move-node', node: 3, to: { x: 57.567689862824544, y: 61.21424903438384, z: 1.855466593003697 } })),
      { at: DAY, type: 'move', node: 3, x: 104.669, y: 111.299, z: 1.855 });
    assert.deepEqual(S.recorded(m, { type: 'draw', from: { point: { x: 54.66264990826599, y: 62.92978836881598, z: -0.4999999999999887 } }, to: { node: 8 } }),
      { type: 'draw', from: [99.387, 114.418, -.5], to: 8 });
    assert.deepEqual(S.recorded(m, { type: 'connect', from: { node: 8 }, to: { segment: 4, t: .5195729243815967 } }), { type: 'connect', from: 8, to: [4, .519573] });
    assert.deepEqual(S.recorded(m, { type: 'set-width', points: [{ point: 3, width: { um: 4.495, how: 'measured' } }, { point: 8, width: { um: 2.2, how: 'nudge' } }, { point: 1, width: { how: 'unclear' } }] }),
      { type: 'width', points: [[3, 8.173], [8, 4, 'nudge'], [1, null, 'unclear']] });
    // 0.59999999 is 0.6: to the nearest, never cut
    assert.equal(S.recorded(m, { type: 'move-node', node: 3, to: { x: .59999999 * .55, y: 0, z: 0 } }).x, .6);
  },
  'a junction found right and vessels accepted are the shell\'s approve, an area done or looked over its checked'() {
    const m = start({ um_per_px: .5 });
    assert.deepEqual(S.recorded(m, { type: 'check-junction', node: 2, on: true }), { type: 'approve', id: 2 });
    assert.deepEqual(S.recorded(m, { type: 'check-junction', node: 2, on: false }), { type: 'unapprove', id: 2 });
    assert.deepEqual(S.recorded(m, { type: 'decide', segments: [1, 2], verdict: 'accepted' }), { type: 'approve', id: [1, 2] });
    assert.deepEqual(S.recorded(m, { type: 'decide', segments: [3], verdict: 'rejected' }), { type: 'decline', segments: [3] });
    assert.deepEqual(S.recorded(m, { type: 'decide', segments: [3], verdict: null }), { type: 'undecide', segments: [3] });
    assert.deepEqual(S.recorded(m, { type: 'area-done', area: 2, box: { x0: 25, y0: 0, x1: 50, y1: 25 }, slices: [0, 3] }), { type: 'checked', kind: 'area', box: [50, 0, 0, 100, 50, 3], area: 2 });
    assert.deepEqual(S.recorded(m, { type: 'missed-checked', area: 0, box: { x0: 0, y0: 0, x1: 25, y1: 25 }, slices: [0, 3] }), { type: 'checked', kind: 'missed', box: [0, 0, 0, 50, 50, 3], area: 0 });
  },
  'an action recorded is itself, and does what the page\'s own did'() {
    const m = start({ um_per_px: .5 });
    for (const [type, [fields]] of Object.entries(CASES(m))) {
      const a = S.recorded(m, act({ type, ...fields }));
      assert.deepEqual(S.recorded(m, a), a, type);
      assert.deepEqual(doc(S.run(m, a)), doc(S.run(m, act({ type, ...fields }))), type);
    }
  },
  async 'the log keeps each action as recorded, its history a line of values, and the history replays to the model'() {
    const log = actionLog(S, { now: () => DAY });
    log.open({ name: 'a.tif' }, 'vascular');
    log.ran({ algorithm: { key: 'v2' }, output: drawn({ um_per_px: .5 }) });
    log.act({ type: 'move-node', node: 3, to: { x: 12.25, y: 11, z: 1 } });
    log.act({ type: 'decide', segments: [1, 2], verdict: 'accepted' });
    log.act({ type: 'check-junction', node: 2, on: true });
    log.act({ type: 'area-done', area: 0, box: { x0: 0, y0: 0, x1: 25, y1: 25 }, slices: [0, 3] });
    log.act({ type: 'set-width', points: [{ point: 8, width: { um: 2, how: 'measured' } }] });
    assert.deepEqual(log.actions.slice(2).map((a) => a.type), ['move', 'approve', 'approve', 'checked', 'width']);
    const h = await writeHistory(log.actions, { columns: S.COLUMNS });
    assert.deepEqual(h.lines.slice(2), [[0, 'move', 3, 24.5, 22, 1], [0, 'approve', [1, 2]], [0, 'approve', 2], [0, 'checked', 'area', 0, 0, 0, 50, 50, 3, { area: 0 }], [0, 'width', [[8, 4]]]]);
    const back = await readHistory(JSON.parse(JSON.stringify(h)), { columns: S.COLUMNS });
    assert.deepEqual(S.document(replay(S, back).model), S.document(log.model));
    assert.deepEqual(S.work(replay(S, back).model), S.work(log.model));
  },
  'a segment is named by its number alone: one named as before the numbers, s and its number, names none'() {
    const m = start();
    assert.ok('skip' in S.run(m, act({ type: 'split', segment: 's3', t: .5 })));
    assert.deepEqual(S.recorded(m, { type: 'decide', segments: ['s1', 's2'], verdict: 'accepted' }), { type: 'approve', id: ['s1', 's2'] });
  },
  'a width put back to the estimate, which the page no longer offers, still replays from a history that holds it'() {
    const m = S.run(start(), act({ type: 'set-width', points: [{ point: 3, width: { um: 3, how: 'measured' } }] }));
    const got = S.run(m, act({ type: 'width', points: [[3]] }));
    assert.equal(Mo.widthAt(got, 3), null);
    assert.equal(Mo.radius(got, 3), 2);
  },
  'a run is refused once a person drew on the stack alone (req/shell/ground-truth/run-first)'() {
    const blank = { image: { name: 'acme.tif', size: [100, 100, 4], um_per_px: 1 }, nodes: [], links: [] };
    const log = actionLog(S, { now: () => DAY });
    log.load([{ type: 'base', at: DAY, model: blank, from: { blank: true } }]);
    assert.equal(log.runnable, true);
    log.act({ type: 'draw', from: { point: { x: 90, y: 90, z: 0 } }, to: { point: { x: 95, y: 95, z: 0 } } });
    assert.equal(log.runnable, false);
    assert.throws(() => log.ran({ algorithm: { key: 'v2' }, output: drawn() }));
    assert.deepEqual([[...log.model.nodes.keys()], log.actions.map((a) => a.type)], [[1, 2], ['base', 'draw']]);
  },
});

let n = 0;
for (const [name, fn] of Object.entries(tests)) { await fn(); n++; console.log('ok', name); }
assert.equal(n, 40);
