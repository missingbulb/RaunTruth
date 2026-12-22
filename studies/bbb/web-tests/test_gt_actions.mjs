// req/bbb/truth/actions: the BBB Leakage study's GT actions (web/model/gt_actions.js) on a small hand-built run, replayed
// by the shell's action log, under Node.
import assert from "node:assert/strict";
import * as G from "../web/model/gt_actions.js";
import { actionLog, check, writeHistory } from "../../../web/models/truth_actions.js";
import { problems } from "../../../web/models/hints.js";

const DAY = "2026-12-14T10:00:00.000Z";
const IMAGE = { name: "drawn.tif", sha256: "ab".repeat(32), width: 200, height: 100, um_per_px: 0.17 };
const METRICS = { primary: { igg_positive_pct_inside: 40, igg_positive_pct_outside: null }, qc: ["extravascular: empty compartment"] };
// what the algorithm hands over, {model, hints}: three fragments, the last noted as small
const output = () => ({ model: { format: "bbb-model/2", image: IMAGE, um: 0.17, metrics: METRICS, added: [], fragments: [
  { id: "f1", x: 20, y: 20, z: 4, box: [10, 10, 0, 30, 30, 8], voxels: 900, vessel: true },
  { id: "f2", x: 150, y: 30, z: 2, box: [140, 20, 0, 160, 40, 5], voxels: 400, vessel: true },
  { id: "f3", x: 60, y: 80, z: 6, box: [59, 79, 5, 62, 82, 7], voxels: 6, vessel: true }] }, hints: { f3: { reason: "small" } } });
const run = (m, a) => G.run(m, { at: DAY, ...a });
const said = (m, a) => run(m, G.recorded(m, a));
const halves = [[0, 0, 100, 100], [100, 0, 200, 100]];

assert.deepEqual(problems(output(), G.ids(output().model)), [], "a run's hints name its model's fragments");
let m = G.start(output());
assert.deepEqual(m.fragments.map((f) => f.id), ["f1", "f2", "f3"], "the fragments keep their ids");
assert.equal(m.metrics, METRICS, "the model keeps the numbers the run measured");
assert.deepEqual(G.hintOf(m, "f3"), { reason: "small" }, "a fragment's hint rides beside it");
assert.equal(G.hintOf(m, "f1"), null);
assert.equal(G.final(m), false, "a run with no verdict is not final");
assert.equal(G.progress(m), 0, "nor any of its tasks done (req/setup/images-models/model-column)");

// the file before any verdict: every fragment, a vessel as the algorithm answered, small or not; nothing a person did
let doc = G.document(m);
assert.equal(doc.format, "bbb-model/2");
assert.equal(G.VERSION, 2);
assert.equal(doc.um, 0.17, "the file carries the stack's pixel size");
assert.deepEqual(doc.fragments.map((f) => [f.id, f.vessel]), [["f1", true], ["f2", true], ["f3", true]]);
assert.ok(doc.fragments.every((f) => !("checked" in f) && !("uncertain" in f)) && !("checked_areas" in doc) && !("hints" in doc), "no work and no hint in the file", doc);
assert.deepEqual(doc.fragments[0].box, [10, 10, 0, 30, 30, 8]);

// verdicts: a yes is the shell's approve, the history's; a no is the fragment's class, the file's
assert.deepEqual(G.recorded(m, { type: "approve", item: "f3" }), { type: "approve", id: "f3" }, "a yes is recorded as the shell's approve");
m = said(m, { type: "approve", item: "f3" });
m = said(m, { type: "reject", item: "f1" });
doc = G.document(m);
assert.deepEqual(doc.fragments.map((f) => [f.id, f.vessel]), [["f1", false], ["f2", true], ["f3", true]], "a no stays in the file, no vessel");
assert.deepEqual(G.work(m), { approved: ["f3"], checked: [] }, "the work: the fragments said to be vessels");
assert.ok(run(m, { type: "reject", item: "f1" }).skip, "a second no changes nothing");
assert.ok(run(m, { type: "approve", id: "f9" }).skip, "a verdict on a fragment that is not there is skipped");
assert.deepEqual(G.recorded(m, { type: "undecide", item: "f3" }), { type: "unapprove", id: "f3" }, "a yes taken back is the shell's unapprove");
assert.ok(!said(m, { type: "undecide", item: "f3" }).fragments[2].verdict, "a yes taken back leaves the fragment undecided");
assert.ok(!said(m, { type: "undecide", item: "f1" }).fragments[0].verdict, "a no taken back leaves the fragment undecided");
assert.equal(G.document(said(m, { type: "undecide", item: "f1" })).fragments[0].vessel, true, "and its class the algorithm's again");
assert.deepEqual(G.load({ ...doc, work: G.work(m) }).fragments.map((f) => f.verdict ?? null), ["no", null, "yes"], "the file read back with its work holds the same verdicts");
assert.deepEqual(G.load(doc).fragments.map((f) => f.verdict ?? null), ["no", null, null], "the file alone holds its no, not its yes");
assert.deepEqual(G.load(doc).hints, {}, "a file holds no hint");
// a fragment of a run of before, a model's fragments at its top and no class, reads as a vessel
assert.equal(G.document(G.start({ image: IMAGE, fragments: [{ id: "f1", x: 1, y: 1 }] })).fragments[0].vessel, true);

// a vessel added where the algorithm missed one: its id the next u; a no on it removes it
const added = run(m, { type: "add", item: "u1", to: [120, 70] });
assert.deepEqual(added.added, [{ id: "u1", x: 120, y: 70 }]);
assert.equal(G.nextAdded(added), "u2");
assert.ok(run(added, { type: "add", item: "u1", to: [5, 5] }).skip, "an id taken is not added again");
assert.ok(run(m, { type: "add", item: "u2", to: [5, 5] }).skip, "an id out of turn is not added");
assert.deepEqual(run(added, { type: "reject", item: "u1" }).added, [], "a no on an added vessel removes it");
assert.equal(G.load(G.document(added)).nextU, 2, "a file read back goes on numbering after its added vessels");
assert.equal(G.numberOf(added, "u1"), 4, "an added vessel is numbered after the fragments");

// the areas checked, the shell's `checked`: final once every fragment is decided and the whole plane checked
const area = (a, on) => G.recorded(m, { type: "check-area", area: a, grid: 2, box: halves[a], on });
assert.deepEqual(area(0, true), { type: "checked", kind: "missed", box: halves[0], area: 0 }, "an area checked is the shell's checked");
let done = run(said(m, { type: "approve", item: "f2" }), area(0, true));
assert.equal(G.final(done), false, "half the plane checked is not final");
assert.equal(G.progress(done), 0.75, "its progress: the mean of every verdict given and half the plane checked");
done = run(done, area(1, true));
assert.equal(G.final(done), true, "every fragment decided and the plane checked is final");
assert.equal(G.progress(done), 1);
assert.deepEqual(G.work(done).checked, halves.map((box) => ({ kind: "missed", box })), "the areas checked are the work's");
assert.equal(G.final(G.load({ ...G.document(done), work: G.work(done) })), true, "and the file read back with its work is final");
assert.equal(G.final(run(done, area(1, false))), false, "an area taken back is not");

// where an item is, and how an action reads
assert.deepEqual(G.where({ type: "approve", id: "f1" }, m), [10, 10, 30, 30], "a fragment's box, across and down");
assert.equal(G.where({ type: "approve", id: "f9" }, m), null);
assert.deepEqual(G.where(area(1, true), m), halves[1]);
assert.equal(G.describe({ type: "reject", item: "f1" }, 1, m), "Said #1 is not a vessel");
assert.equal(G.describe({ type: "approve", id: "f3" }, 1, m), "Said #3 is a vessel");
assert.equal(G.describe({ type: "unapprove", id: "f3" }, 1, m), "Took back the verdict on #3");
assert.equal(G.describe(area(0, true)), "No missed vessel in tile 1");
assert.equal(G.describe({ type: "run", output: output() }), "3 fragments");

// the shell's action log replays them
const log = actionLog(G);
log.open({ name: "drawn.tif" }, "bbb");
log.ran({ algorithm: { key: "v1" }, output: output() });
log.act({ type: "approve", item: "f2" });
log.act({ type: "reject", item: "f1" });
log.act({ type: "check-area", area: 0, grid: 2, box: halves[0], on: true });
log.act({ type: "add", item: "u1", to: [50, 50] });
assert.deepEqual([log.model.fragments[1].verdict, log.model.added.length], ["yes", 1], "the log's model holds what was done");
// the file it saves replays to its model, the work read back from its history
const history = await writeHistory(log.actions);
assert.deepEqual(history.lines.slice(-4).map((l) => l[1]), ["approve", "reject", "checked", "add"]);
assert.equal(history.lines.at(-4)[2], "f2", "an approval names its fragment as the shell's approve does");
assert.equal((await check(G, history, G.document(log.model))).replay, "verified", "the file and its history agree");
log.undo();
assert.equal(log.model.added.length, 0, "and undoing takes the last back");
console.log("ok");
