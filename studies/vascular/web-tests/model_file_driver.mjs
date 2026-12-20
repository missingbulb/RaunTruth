// The study's file (req/shell/study/model-schema) of models a run and its actions make, for test_model_file.py to hold to
// the schema and to the Python model of the same: prints {name: {file, work, reloaded, raw}} as JSON, where file is
// document(model), work what a person did on it, reloaded document(load(file with that work)) and raw the model as
// model.js writes it whole, states and all; the extractor's run also carries answer, the run's own file, for Python to
// read the same.
// Run: node model_file_driver.mjs
import * as Mo from '../web/model/model.js';
import * as S from '../web/model/gt_actions.js';
import { vesselModel } from './drawn_models.mjs';

const DAY = '2026-11-17T10:00:00.000Z';
const act = (a) => ({ at: DAY, ...a });

// a junction at 2 where three vessels meet (one with a curve point), a tip 8 under 3, and a low-confidence vessel 5 - 6:
// a run of before, its edges with the states it wrote
const OLD_DOUBT = 'candidate';  // word-ban waived: an old run's own state
const drawn = () => ({ format: 'vessel-model/2', source: 'acme.tif', slices: 4, size_px: [100, 100], um_per_px: 1, z_step_um: null, score: { seconds: 3 },
  dense_regions: [], image: { name: 'acme.tif' },
  nodes: [[1, 0, 0], [2, 20, 0], [3, 20, 20], [4, 40, 0], [5, 60, 60], [6, 80, 60], [8, 20, 40]].map(([id, x, y]) => ({ id, x, y, z: 0, r: 2 })),
  edges: [{ id: 1, a: 1, b: 2, vessel: 1, state: 'vessel', confidence: .9, via: [{ x: 10, y: 4, z: 0, r: 2 }] }, { id: 2, a: 2, b: 3, vessel: 2, state: 'vessel', confidence: .8, via: [] },
    { id: 3, a: 2, b: 4, vessel: 1, state: 'vessel', confidence: .7, bridged: true, via: [] }, { id: 4, a: 5, b: 6, vessel: 3, state: OLD_DOUBT, confidence: .3, via: [{ x: 70, y: 62, z: 0, r: 2 }] },
    { id: 5, a: 3, b: 8, vessel: 2, state: 'vessel', confidence: .6, via: [] }] });

// a run as the extractor writes it: in µm at a scale that is no whole number of pixels, through six slices, its points
// the tips and junctions alone, their ids with gaps; at junction 9, vessel 1 running on from tip 3 to tip 12 and a
// bridged branch to tip 4, each edge curving through points of its own depths and widths; and a doubt of before from 9 to
// tip 14, which leaves 14 out of the file. No two of its edges meet at a point of nothing else, so the page keeps its
// order as it came.
const EXTRACTED = vesselModel({
  size: [200, 120], slices: 6, um_per_px: .55, z_step_um: 1,
  nodes: [[3, 4.13, 10.5, 0, 1.2], [9, 40.07, 30.61, 2.5, 3.1], [4, 70.4, 8.25, 5, .9], [12, 80.33, 50.02, 4, 2.6], [14, 30.8, 60.1, 1, 1.1]],
  edges: [{ id: 1, a: 3, b: 9, vessel: 1, confidence: .97, via: [[12.2, 14.9, .4, 1.4], [21.71, 20.3, 1.2, 1.9], [30.05, 26.66, 2, 2.4]] },
    { id: 2, a: 9, b: 4, vessel: 2, confidence: .61, bridged: true, via: [[55.5, 19.37, 4.1, 1.6]] },
    { id: 3, a: 12, b: 9, vessel: 1, confidence: 1, via: [[66.9, 45.12, 3.6, 2.9], [52.44, 37.8, 3.1, 3]] },
    { id: 4, a: 9, b: 14, vessel: 4, state: OLD_DOUBT, confidence: .22, via: [[33.3, 47.75, 1.7, 1.3]] }]
    .map(({ via, ...e }) => ({ ...e, via: via.map(([x, y, z, r]) => ({ x, y, z, r })) })),
});

const steps = (m, ...actions) => actions.reduce((o, a) => { const r = S.run(o, act(a)); if ('skip' in r) throw new Error(`${a.type}: ${r.skip}`); return r; }, m);
const box = (x0, y0, x1, y1) => ({ x0, y0, x1, y1 });

const run = S.start(drawn());
const models = {
  run,
  'an extractor run': S.start(EXTRACTED),
  accept: steps(run, { type: 'decide', segments: [1, 2], verdict: 'accepted' }),
  reject: steps(run, { type: 'decide', segments: [3], verdict: 'rejected' }),
  'a faint vessel kept': steps(run, { type: 'review', segment: 5, verdict: 'accepted' }),
  'a faint vessel declined': steps(run, { type: 'review', segment: 5, verdict: 'rejected' }),
  add: steps(run, { type: 'draw', from: { node: 4 }, to: { point: { x: 60, y: 20, z: 0 } } }),
  'width change': steps(run, { type: 'set-width', points: [{ point: 3, width: { um: 3, how: 'nudge' } }, { point: 8, width: { um: 2.5, how: 'measured' } }] },
    { type: 'set-width', points: [{ point: 9, width: { how: 'unclear' } }] }),
  'area done': steps(run, { type: 'missed-checked', area: 0, box: box(0, 0, 50, 50), slices: [0, 3] }, { type: 'area-done', area: 0, box: box(0, 0, 50, 50), slices: [0, 3] },
    { type: 'missed-checked', area: 3, box: box(50, 50, 100, 100), slices: [0, 3] }),
  junctions: steps(run, { type: 'check-junction', node: 2, on: true }, { type: 'unclear-junction', node: 2, on: true }, { type: 'check-junction', node: 2, on: true }),
  'a junction told apart': steps(run, { type: 'unclear-junction', node: 2, on: true }),
  'edits': steps(run, { type: 'split', segment: 3, t: .5 }, { type: 'cut', segment: 1, ta: .3, tb: .6 }, { type: 'move-node', node: 3, to: { x: 22, y: 21, z: 1 } },
    { type: 'connect', from: { node: 8 }, to: { segment: 5, t: .5 } }),
  'all done': steps(run, ...[[0, 0, 50, 50], [50, 0, 100, 50], [0, 50, 50, 100], [50, 50, 100, 100]].map((b, area) => ({ type: 'area-done', area, box: box(...b), slices: [0, 3] }))),
  'an older three-step file': S.load({ ...Mo.toJSON(run), reviewed_regions: ['lines', 'missed', 'junctions'].map((step) => ({ x: [0, 50], y: [0, 50], z: [0, 3], on: '2026-11-01', step }))
    .concat([{ x: [50, 100], y: [0, 50], z: [0, 3], on: '2026-11-01' }]) }),
};

const out = {};
for (const [name, m] of Object.entries(models)) {
  const file = S.document(m), work = S.work(m), back = S.load({ ...JSON.parse(JSON.stringify(file)), work });
  out[name] = { file, work, reloaded: S.document(back), reloadedWork: S.work(back), raw: Mo.toJSON(m), final: S.final(m), reloadedFinal: S.final(back) };
}
out['an extractor run'].answer = EXTRACTED;
console.log(JSON.stringify(out));
