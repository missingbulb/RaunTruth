// The vessel model's edits give what they gave before they shared what they did not change (req/vascular/model/edits-share):
// seeded random runs of every edit on the fixtures, each applied to the model as it stands and, through
// fixtures/model_before_sharing.js, to the model as the edits kept it before, the two written out the same to the byte
// after every step, and at the end of one run in ten its counts, the Summary's numbers and its networks too. Files whose point ids are not
// whole numbers among them. PART/PARTS plays only the runs whose number leaves PART over PARTS, and the fixtures' own cases in
// part 0 alone, so the parts together play every run once. Run: node web-tests/test_model_equivalence.mjs [runs] [PART/PARTS]
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import * as Mo from '../web/model/model.js';
import * as Before from './fixtures/model_before_sharing.js';
import { summarize } from '../web/summary-box/summary.js';
import { networks } from '../web/summary-box/networks.js';

const RUNS = Number(process.argv[2] ?? 2000), [PART, PARTS] = (process.argv[3] ?? '0/1').split('/').map(Number);
const read = (name) => JSON.parse(readFileSync(new URL(`./fixtures/${name}`, import.meta.url)));
const TWELVE = read('cd31_frontal_x20_r_1_slices1-12.vessels.json'), SAMPLE = read('format-v2-sample.vessels.json');
// a file with its points' ids turned into others of the same file
const renamed = (j, f) => ({ ...j, nodes: j.nodes.map((n) => ({ ...n, id: f(n.id) })), edges: j.edges.map((e) => ({ ...e, a: f(e.a), b: f(e.b) })) });
const FILES = {
  twelve: TWELVE, sample: SAMPLE,
  halves: renamed(TWELVE, (id) => id + .5), negative: renamed(TWELVE, (id) => -id), far: renamed(TWELVE, (id) => id + 1e9),
  // a point added to a model whose ids are words takes the id NaN, and a second one never finds an id: runs on it add none
  words: renamed(TWELVE, (id) => `p${id}`),
  graph: Mo.graph(Mo.parse(TWELVE)),
};
const ADDS = new Set(['split', 'cut', 'split-junction', 'draw', 'connect', 'midpoint', 'attach']);

function random(seed) {
  let a = seed >>> 0;
  return () => { a = (a + 0x6d2b79f5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}

// one edit, picked from the model as it stands: [name, (module, model) => model]
function pick(m, r, adds) {
  const ids = [...m.nodes.keys()], one = (xs) => xs[Math.floor(r() * xs.length)], id = () => one(ids), seg = () => Math.floor(r() * m.segments.length);
  const t = () => Math.round(r() * 1000) / 1000, where = () => ({ x: r() * 200, y: r() * 200, z: r() * 12 });
  const end = () => { const k = r(); return k < .5 || !adds ? { node: id() } : k < .8 ? { segment: seg(), t: t() } : { point: where() }; };
  const width = () => { const k = r(); return k < .2 ? null : k < .4 ? { how: 'unclear' } : { um: 1 + r() * 5, how: k < .7 ? 'measured' : 'nudge' }; };
  const all = {
    move: () => { const n = id(), p = where(); return (M, x) => M.moveNode(x, n, p); },
    width: () => { const ps = Array.from({ length: 1 + Math.floor(r() * 3) }, () => [id(), width()]); return (M, x) => M.setWidths(x, ps); },
    'delete-segment': () => { const k = seg(); return (M, x) => M.deleteSegment(x, k); },
    'delete-node': () => { const n = id(); return (M, x) => M.deleteNode(x, n); },
    'remove-bend': () => { const n = id(); return (M, x) => M.removeBend(x, n); },
    split: () => { const k = seg(), at = t(); return (M, x) => M.splitSegment(x, k, at)[0]; },
    cut: () => { const k = seg(), p = t(), q = t(); return (M, x) => M.cutSegment(x, k, p, q); },
    'split-junction': () => { const n = id(), z = r() * 3; return (M, x) => M.splitJunction(x, n, z); },
    attach: () => { const n = id(), to = r() < .5 ? { node: id() } : { segment: seg(), t: t() }; return (M, x) => M.attach(x, n, to); },
    connect: () => { const p = end(), q = end(); return (M, x) => M.connect(x, p, q); },
    draw: () => { const p = end(), q = end(); return (M, x) => M.drawSegment(x, p, q)[0]; },
    midpoint: () => { const k = seg(); return (M, x) => M.midpoint(x, M.piece(x, k))[0]; },
    review: () => { const k = seg(), v = one(['accepted', 'rejected']); return (M, x) => M.review(x, k, v); },
    decide: () => { const ks = Array.from({ length: 1 + Math.floor(r() * 3) }, seg), v = one(['accepted', 'rejected', null]); return (M, x) => M.decide(x, ks, v); },
    'check-junction': () => { const n = id(), on = r() < .7; return (M, x) => M.checkJunction(x, n, on); },
    unclear: () => { const n = id(), on = r() < .7; return (M, x) => M.markUnclear(x, n, on); },
  };
  const names = Object.keys(all).filter((k) => adds || !ADDS.has(k)), name = one(names);
  return [name, all[name]()];
}

// everything a model holds, and everything written from it
const written = (M, m) => JSON.stringify([{ ...m, nodes: [...m.nodes.entries()] }, M.toJSON(m), M.graph(m), M.work(m)]);
const counted = (M, m) => JSON.stringify([M.stats(m), M.pieceCounts(m)]);
const outcome = (f) => { try { return { model: f() }; } catch (e) { return { threw: `${e.constructor.name}: ${e.message}` }; } };

const fixtures = {
  'each fixture reads and writes back as before'() {
    for (const [name, j] of Object.entries(FILES)) assert.equal(written(Mo, Mo.parse(j)), written(Before, Before.parse(j)), name);
    for (const j of [TWELVE, SAMPLE]) assert.deepEqual(Mo.toJSON(Mo.parse(j)), Before.toJSON(Before.parse(j)));
  },
  'points deleted one by one, past the most a model keeps deleted, leave the rest in their order'() {
    let now = Mo.parse(TWELVE), was = Before.parse(TWELVE);
    const r = random(7);
    for (let k = 0; k < 400 && now.nodes.size; k++) {
      const ids = [...now.nodes.keys()], id = ids[Math.floor(r() * ids.length)], sit = r() < .5;
      [now, was] = sit ? [Mo.removeBend(now, id), Before.removeBend(was, id)] : [Mo.deleteNode(now, id), Before.deleteNode(was, id)];
      assert.equal(written(Mo, now), written(Before, was), `after ${k + 1}`);
    }
  },
};
const tests = {
  ...(PART === 0 ? fixtures : {}),
  [`${RUNS} seeded runs of random edits write out the same, step by step${PARTS > 1 ? `, part ${PART} of ${PARTS}` : ''}`]() {
    const files = Object.keys(FILES), seen = {};
    for (let run = PART; run < RUNS; run += PARTS) {
      const r = random(run + 1), file = files[run % files.length], adds = file !== 'words';
      let now = Mo.parse(FILES[file]), was = Before.parse(FILES[file]);
      const steps = 1 + Math.floor(r() * 8), done = [];
      for (let k = 0; k < steps && now.segments.length; k++) {
        const [name, edit] = pick(now, r, adds);
        done.push(name); seen[name] = (seen[name] || 0) + 1;
        const a = outcome(() => edit(Mo, now)), b = outcome(() => edit(Before, was));
        const at = `run ${run} on ${file}, after ${done.join(', ')}`;
        assert.equal(a.threw, b.threw, at);
        if (a.threw) break;
        assert.equal(a.model === now, b.model === was, `${at}: the model unchanged in one and not the other`);
        [now, was] = [a.model, b.model];
        assert.equal(written(Mo, now), written(Before, was), at);
      }
      if (run % 10) continue;
      assert.equal(counted(Mo, now), counted(Before, was), `run ${run}: the counts`);
      for (const f of [summarize, networks]) assert.equal(JSON.stringify(f(now, { zStepUm: 1 })), JSON.stringify(f(was, { zStepUm: 1 })), `run ${run}: ${f.name}`);
    }
    console.log('edits tried:', JSON.stringify(seen));
  },
};

let n = 0;
for (const [name, fn] of Object.entries(tests)) { fn(); n++; console.log('ok', name); }
assert.equal(n, PART === 0 ? 3 : 1);
