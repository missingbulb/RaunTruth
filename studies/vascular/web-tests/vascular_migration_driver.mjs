// The migration of the Vascular study's stored files (dev/tools/model-migration/), on hand-built files of each form the
// store holds, printed as JSON for test_vascular_migration.py: per case, the new file and what reading it gives.
import * as S from "../web/ground-truth-tasks/gt_actions.js";
import * as Mo from "../web/model/model.js";
import { migrate } from "../../../dev/tools/model-migration/migrate.mjs";
import * as how from "../../../dev/tools/model-migration/vascular.mjs";
import { canonical, check, modelOf, readHistory, replay, withWork } from "../../../web/shared/truth_actions.js";
import { parseModel } from "../../../web/shared/model_file.js";

const image = { name: "acme.tif", sha256: "ab".repeat(32), drive_id: "D1" };
// a junction at 2 where three vessels meet (one with a curve point), a tip 8 under 3, and a faint vessel 5 - 6; a pixel is half a µm
const output = { format: "vessel-model/2", source: "acme.tif", slices: 4, size_px: [200, 200], um_per_px: .5, z_step_um: 1, dense_regions: [],
  nodes: [[1, 0, 0], [2, 20, 0], [3, 20, 20], [4, 40, 0], [5, 60, 60], [6, 80, 60], [8, 20, 40]].map(([id, x, y]) => ({ id, x, y, z: 0, r: 2 })),
  edges: [{ id: 1, a: 1, b: 2, vessel: 1, state: "vessel", confidence: .9, via: [{ x: 10, y: 4, z: 0, r: 2 }] }, { id: 2, a: 2, b: 3, vessel: 2, state: "vessel", confidence: .8, via: [] },
    { id: 3, a: 2, b: 4, vessel: 1, state: "vessel", confidence: 1, via: [] }, { id: 4, a: 5, b: 6, vessel: 3, state: "candidate", confidence: .3, via: [{ x: 70, y: 62, z: 0, r: 2 }] },
    { id: 5, a: 3, b: 8, vessel: 2, state: "vessel", confidence: .6, via: [] }] };

// what a tagger did, as the page of before said it: a point it made named from 1,000,000 up, the number given again
// once its point was gone, and a segment it made named u1, u2, …
const said = [
  [1, "draw", { from: { node: 4 }, to: { point: { x: 60.123456, y: 20, z: 1 } } }],          // point 1000000, segment u1
  [2, "move-node", { node: 1000000, to: { x: 61.3333, y: 21, z: 1.25 } }],
  [3, "split", { segment: "u1", t: .5 }],                                                      // point 1000001, segment u2
  [4, "remove-bend", { node: 1000001 }],                                                       // the point goes, and the two segments are u1 again
  [5, "draw", { from: { node: 1000000 }, to: { point: { x: 70, y: 30, z: 2 } } }],             // 1000001 and u2, each given a second time
  [6, "draw", { from: { node: 8 }, to: { segment: "s3", t: .5 } }],                            // point 1000002 on the vessel 2 - 3, its far half u3, the vessel drawn u4
  [7, "delete-segment", { segments: ["u4"] }],
  [8, "draw", { from: { node: 8 }, to: { node: 1000002 } }],                                   // u4 a second time
  [9, "set-width", { points: [{ point: 1000001, width: { um: 3.1, how: "measured" } }, { point: 1000000, width: { how: "unclear" } }] }],
  [10, "check-junction", { node: 2, on: true }],
  [11, "decide", { segments: ["s1", "s2"], verdict: "accepted" }],
  [12, "review", { segment: "s5", verdict: "rejected" }],
  [13, "split", { segment: "u4", t: .5 }],                                                     // point 1000003
  [14, "missed-checked", { area: 0, box: { x0: 0, y0: 0, x1: 50, y1: 50 }, slices: [0, 3] }],
];
const FROM = "2026-11-20T08:00:00.000Z";
const at = (k) => new Date(Date.parse(FROM) + k * 1000).toISOString();
// the same, as the page says it now, on which the stored model is built: the file a page of before would have saved
const now = [{ type: "draw", from: 4, to: [120.247, 40, 1] }, { type: "move", node: 11, x: 122.667, y: 42, z: 1.25 }, { type: "split", segment: 8, t: .5 }, { type: "remove-bend", node: 12 },
  { type: "draw", from: 11, to: [140, 60, 2] }, { type: "draw", from: 8, to: [3, .5] }, { type: "delete-segment", segments: [12] }, { type: "draw", from: 8, to: 14 },
  { type: "width", points: [[13, 6.2], [11, null, "unclear"]] }, { type: "approve", id: 2 }, { type: "approve", id: [1, 2] },
  { type: "review", segment: 5, verdict: "rejected" }, { type: "split", segment: 13, t: .5 }, { type: "checked", kind: "missed", box: [0, 0, 0, 100, 100, 3], area: 0 }];
const built = replay(S, [{ type: "run", algorithm: { key: "v9" }, output }, ...now]);
if (built.skipped.size) throw new Error(`the test's own actions do not all apply: ${JSON.stringify([...built.skipped])}`);
const stored = Mo.toJSON(built.model);
const deflate = async (v) => Buffer.from(await new Response(new Blob([JSON.stringify(v)]).stream().pipeThrough(new CompressionStream("deflate"))).arrayBuffer()).toString("base64");
const history = async (actions) => ({ format: "rauntruth-gt-history/2", replay: "verified", deflate: await deflate({ people: ["b@y.org"], sessions: [{ by: 0, from: FROM, parent: null,
  actions: [[0, "run", { algorithm: { key: "v9" }, output }], ...actions] }] }) });
const logged = { ...stored, image, created: at(14), tagger: "b@y.org", history: await history(said) };
// from before the history: the model as it stood, who made it and when
const bare = { ...stored, image, created: "2026-11-10T08:00:00.000Z", tagger: "a@x.org" };

const told = async (file, opts = {}) => {
  const text = await migrate("vascular", S, JSON.stringify(file), { ...how, ...opts }), raw = JSON.parse(text), doc = parseModel(text);
  const read = await check(S, doc.history, doc);
  return { raw, replay: read.replay, work: (await withWork(S, doc)).work, bytes: [JSON.stringify(file).length, text.length],
    actions: (await readHistory(doc.history, { columns: S.COLUMNS })).map(({ model: _m, output: _o, ...a }) => a), again: await migrate("vascular", S, JSON.stringify(file), { ...how, ...opts }) === text };
};
const refused = async (file, opts = {}) => { try { await migrate("vascular", S, JSON.stringify(file), { ...how, ...opts }); return null; } catch (e) { return e.message; } };
// its history lacking the last vessel drawn: another model. Its history lacking an approval the file holds: other work
const without = async (k) => ({ ...logged, history: await history(said.filter((a) => a[0] !== k)) });
// the file of before opened unmigrated, as the page takes a stored history and its model
const opened = async (file) => {
  const doc = parseModel(JSON.stringify(file)), read = await check(S, doc.history, doc), last = read.actions.at(-1);
  return { replay: read.replay, last: last.type, kept: read.actions.length - 1,
    intact: canonical(S.document(replay(S, read.actions).model)) === canonical(S.document(S.load(modelOf(doc)))) };
};
console.log(JSON.stringify({
  opened: await opened(logged),
  expected: { model: S.document(built.model), work: S.work(built.model) },
  bare: await told(bare), logged: await told(logged),
  now: now.map(({ type, ...a }) => [type, a]),
  // a calibration as the stack's own file gives it, the TIFF's rational 1000000/1818181
  calibrated: (await told({ ...bare, um_per_px: 0.5500002475001113, z_step_um: 1.2500000001 })).raw.image,
  other: await refused(await without(6)), unapproved: await refused(await without(11)), asReplayed: await told(await without(11), { workAsReplayed: true }),
}));
