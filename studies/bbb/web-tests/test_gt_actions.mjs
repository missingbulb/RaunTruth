// req/bbb/truth/actions: the BBB Leakage study's GT actions (web/model/gt_actions.js) on a small hand-built run, replayed
// by the shell's action log, under Node.
import assert from "node:assert/strict";
import * as G from "../web/model/gt_actions.js";
import { actionLog } from "../../../web/models/truth_actions.js";

const DAY = "2026-12-14T10:00:00.000Z";
const IMAGE = { name: "drawn.tif", sha256: "ab".repeat(32), width: 200, height: 100, um_per_px: 0.17 };
const METRICS = { primary: { igg_positive_pct_inside: 40, igg_positive_pct_outside: null }, qc: ["extravascular: empty compartment"] };
// what the algorithm hands over: three fragments, the last unsure
const output = () => ({ image: IMAGE, metrics: METRICS, fragments: [
  { id: "f1", x: 20, y: 20, z: 4, box: [10, 10, 0, 30, 30, 8], voxels: 900, uncertain: false },
  { id: "f2", x: 150, y: 30, z: 2, box: [140, 20, 0, 160, 40, 5], voxels: 400, uncertain: false },
  { id: "f3", x: 60, y: 80, z: 6, box: [59, 79, 5, 62, 82, 7], voxels: 6, uncertain: true }] });
const run = (m, a) => G.run(m, { at: DAY, ...a });
const halves = [[0, 0, 100, 100], [100, 0, 200, 100]];

let m = G.start(output());
assert.deepEqual(m.fragments.map((f) => f.id), ["f1", "f2", "f3"], "the fragments keep their ids");
assert.equal(m.metrics, METRICS, "the model keeps the numbers the run measured");
assert.equal(G.final(m), false, "a run with no verdict is not final");

// the file before any verdict: every fragment, unchecked, vessel as the algorithm guessed
let doc = G.document(m);
assert.equal(doc.format, "bbb-model/1");
assert.equal(doc.um, 0.17, "the file carries the stack's pixel size");
assert.deepEqual(doc.fragments.map((f) => [f.id, f.vessel, f.checked]), [["f1", true, false], ["f2", true, false], ["f3", false, false]]);
assert.deepEqual(doc.fragments[0].box, [10, 10, 0, 30, 30, 8]);

// verdicts: a yes and a no both stay in the file, checked; one taken back leaves the fragment unchecked
m = run(m, { type: "approve", item: "f3" });
m = run(m, { type: "reject", item: "f1" });
doc = G.document(m);
assert.deepEqual(doc.fragments.map((f) => [f.id, f.vessel, f.checked]), [["f1", false, true], ["f2", true, false], ["f3", true, true]],
  "a vessel and a no vessel both kept, checked; an undecided one unchecked");
assert.ok(run(m, { type: "reject", item: "f1" }).skip, "a second no changes nothing");
assert.ok(run(m, { type: "approve", item: "f9" }).skip, "a verdict on a fragment that is not there is skipped");
assert.ok(!run(m, { type: "undecide", item: "f1" }).fragments[0].verdict, "a verdict taken back leaves the fragment undecided");
assert.deepEqual(G.load(doc).fragments.map((f) => f.verdict ?? null), ["no", null, "yes"], "the file read back holds the same verdicts");

// a vessel added where the algorithm missed one: its id the next u; a no on it removes it
const added = run(m, { type: "add", item: "u1", to: [120, 70] });
assert.deepEqual(added.added, [{ id: "u1", x: 120, y: 70 }]);
assert.equal(G.nextAdded(added), "u2");
assert.ok(run(added, { type: "add", item: "u1", to: [5, 5] }).skip, "an id taken is not added again");
assert.ok(run(m, { type: "add", item: "u2", to: [5, 5] }).skip, "an id out of turn is not added");
assert.deepEqual(run(added, { type: "reject", item: "u1" }).added, [], "a no on an added vessel removes it");
assert.equal(G.load(G.document(added)).nextU, 2, "a file read back goes on numbering after its added vessels");
assert.equal(G.numberOf(added, "u1"), 4, "an added vessel is numbered after the fragments");

// the areas checked: final once every fragment is decided and the whole plane checked
let done = run(run(m, { type: "approve", item: "f2" }), { type: "check-area", area: 0, grid: 2, box: halves[0], on: true });
assert.equal(G.final(done), false, "half the plane checked is not final");
done = run(done, { type: "check-area", area: 1, grid: 2, box: halves[1], on: true });
assert.equal(G.final(done), true, "every fragment decided and the plane checked is final");
assert.equal(G.final(run(done, { type: "check-area", area: 1, grid: 2, box: halves[1], on: false })), false, "an area taken back is not");

// where an item is, and how an action reads
assert.deepEqual(G.where({ type: "approve", item: "f1" }, m), [10, 10, 30, 30], "a fragment's box, across and down");
assert.equal(G.where({ type: "approve", item: "f9" }, m), null);
assert.equal(G.describe({ type: "reject", item: "f1" }, 1, m), "Said #1 is not a vessel");
assert.equal(G.describe({ type: "run", output: output() }), "3 fragments");

// the shell's action log replays them
const log = actionLog(G);
log.open({ name: "drawn.tif" }, "bbb");
log.ran({ algorithm: { key: "v1" }, output: output() });
log.act({ type: "approve", item: "f2" });
log.act({ type: "add", item: "u1", to: [50, 50] });
assert.deepEqual([log.model.fragments[1].verdict, log.model.added.length], ["yes", 1], "the log's model holds what was done");
log.undo();
assert.equal(log.model.added.length, 0, "and undoing takes the last back");
console.log("ok");
