// req/microglia/truth/actions: the Microglia Finder's GT actions (web/model/gt_actions.js) on a small hand-built
// run, replayed by the shell's action log, under Node.
import assert from "node:assert/strict";
import * as G from "../web/model/gt_actions.js";
import { actionLog, check, writeHistory } from "../../../web/models/truth_actions.js";
import { problems } from "../../../web/models/hints.js";

const DAY = "2026-12-08T10:00:00.000Z";
const IMAGE = { name: "acme.png", sha256: "ab".repeat(32), width: 200, height: 100, um_per_px: 0.34 };
// what the finder hands over, {model, hints}: three cells, the last with no radius, and no hint
const output = () => ({ model: { format: "microglia-model/2", image: IMAGE, cells: [{ id: "c1", x: 20, y: 20, r: 9, strength: 7 }, { id: "c2", x: 150, y: 30, r: 8 }, { id: "c3", x: 60, y: 80 }] }, hints: {} });
const run = (m, a) => G.run(m, { at: DAY, ...a });
const said = (m, a) => run(m, G.recorded(m, a));
const log = () => { const l = actionLog(G); l.open({ name: "acme.png" }, "microglia"); l.ran({ algorithm: { key: "blobs" }, output: output() }); return l; };
const halves = [[0, 0, 100, 100], [100, 0, 200, 100]];

assert.deepEqual(problems(output(), G.ids(output().model)), []);
let m = G.start(output());
assert.deepEqual(m.cells.map((c) => c.id), ["c1", "c2", "c3"], "the finder's cells keep their ids");
assert.ok(!("strength" in m.cells[0]), "the model keeps a cell's place and radius, not the finder's strength");
assert.equal(G.final(m), false, "a run with no verdict is not final");
assert.deepEqual(G.start({ image: IMAGE, cells: [{ x: 1, y: 2 }, { x: 3, y: 4 }] }).cells.map((c) => c.id), ["c1", "c2"], "a cell given no id is given c1, c2, …");

// verdicts: a yes is the shell's approve, the history's; a no leaves the file; a cell undecided stays in it
assert.deepEqual(G.recorded(m, { type: "approve", cell: "c1" }), { type: "approve", id: "c1" }, "a yes is recorded as the shell's approve");
m = said(m, { type: "approve", cell: "c1" });
m = said(m, { type: "reject", cell: "c2" });
let doc = G.document(m);
assert.equal(doc.format, "microglia-model/2");
assert.equal(G.VERSION, 2);
assert.deepEqual(doc.cells.map((c) => c.id), ["c1", "c3"], "rejected gone, approved and undecided kept");
assert.ok(doc.cells.every((c) => !("checked" in c)) && !("checked_areas" in doc), "no work in the file", doc);
assert.deepEqual(G.work(m), { approved: ["c1"], checked: [] }, "the work: the cells approved");
assert.deepEqual(G.recorded(m, { type: "undecide", cell: "c1" }), { type: "unapprove", id: "c1" }, "a yes taken back is the shell's unapprove");
assert.ok(!said(m, { type: "undecide", cell: "c1" }).cells[0].verdict);
assert.ok(run(m, { type: "reject", cell: "c2" }).skip, "a second no changes nothing");
assert.ok(run(m, { type: "approve", id: "c9" }).skip, "a verdict on a cell that is not there is skipped");
const back = said(m, { type: "undecide", cell: "c2" });
assert.ok(!back.cells.find((c) => c.id === "c2").verdict, "a verdict taken back leaves the cell undecided");
assert.ok(G.document(back).cells.some((c) => c.id === "c2"), "and back in the file");

// adding a missed cell: approved as it is added, its id the next u; a no on it removes it
const added = run(m, { type: "add", cell: "u1", to: [120, 70] });
assert.equal(added.cells.at(-1).verdict, "yes");
assert.equal(G.nextAdded(added), "u2");
assert.ok(run(added, { type: "add", cell: "u1", to: [5, 5] }).skip, "an id taken is not added again");
assert.ok(run(m, { type: "add", cell: "u2", to: [5, 5] }).skip, "an id out of turn is not added");
assert.ok(!run(added, { type: "reject", cell: "u1" }).cells.some((c) => c.id === "u1"), "a no on an added cell removes it");
assert.ok(run(added, { type: "undecide", cell: "u1" }).skip, "an added cell has no verdict to take back");

// final: every cell decided and every pixel checked, whatever the areas
m = run(added, { type: "approve", cell: "c3" });
assert.equal(G.final(m), false, "every cell decided, nothing checked: not final");
assert.equal(G.progress(m), 0.5, "its progress: the mean of every verdict given and nothing checked (req/setup/images-models/model-column)");
const area = (a, box, on) => G.recorded(m, { type: "check-area", area: a, box, on });
assert.deepEqual(area(0, halves[0], true), { type: "checked", kind: "missed", box: halves[0], area: 0 }, "an area checked is the shell's checked");
m = run(m, area(0, halves[0], true));
assert.equal(G.final(m), false, "half the image checked: not final");
assert.equal(G.progress(m), 0.75);
m = run(m, area(1, halves[1], true));
assert.equal(G.final(m), true, "every cell decided and the whole image checked: final");
assert.equal(G.progress(m), 1);
assert.ok(run(m, area(1, [100, 0, 150, 50], true)).skip, "a box already checked changes nothing");
const unchecked = run(m, area(1, [100, 0, 150, 50], false));
assert.equal(G.final(unchecked), false, "taking part of a check back leaves the image not final");
assert.ok(G.covered(unchecked.checked, [0, 0, 100, 100]) && !G.covered(unchecked.checked, [100, 0, 200, 100]));

// the file read back with its work: the same cells, verdicts, checks and next added id
doc = G.document(m);
const again = G.load({ ...doc, work: G.work(m) });
assert.deepEqual(G.document(again), doc, "a file read and written again is the same file");
assert.equal(G.final(again), true);
assert.equal(G.final(G.load(doc)), false, "the file alone holds no approval and no check");
assert.equal(G.load(doc).cells.find((c) => c.id === "u1").verdict, "yes", "an added cell is the tagger's own, a yes");
assert.equal(G.nextAdded(again), "u2", "the next added id counts on from the file's");
assert.equal(G.final(G.load(G.blank(IMAGE))), false, "the image alone, nothing checked, is not final");

// the shell's log replays the actions on the run to the same model
const l = log();
for (const a of [{ type: "approve", cell: "c1" }, { type: "reject", cell: "c2" }, { type: "add", cell: "u1", to: [120, 70] }, { type: "check-area", area: 0, box: halves[0], on: true }]) {
  const r = l.act({ at: DAY, ...a });
  assert.ok(!r.skip, `the log takes ${a.type}`);
}
assert.deepEqual(G.document(l.model).cells.map((c) => c.id), ["c1", "c3", "u1"]);
const history = await writeHistory(l.actions);
assert.deepEqual(history.lines.slice(-4).map((x) => x[1]), ["approve", "reject", "add", "checked"]);
assert.equal(history.lines.at(-4)[2], "c1", "an approval names its cell as the shell's approve does");
assert.equal((await check(G, history, G.document(l.model))).replay, "verified", "the file and its history agree");
assert.equal(G.describe({ type: "approve", id: "c1" }, 1, l.model), "Approved #1");
assert.equal(G.describe({ type: "checked", kind: "missed", box: halves[0], area: 0 }), "No missed microglia in tile 1");
assert.equal(G.describe({ type: "run", output: output() }), "3 cells");
assert.equal(G.describe({ type: "add", to: [120.4, 70] }), "Added a cell at 120, 70");
assert.deepEqual(G.where({ type: "approve", id: "c1" }, l.model), [11, 11, 29, 29], "an action's place is its cell's soma");
assert.equal(G.where({ type: "approve", cell: "c2" }, l.model)[0], 142);

// outlines: the finder's travel into the model and the file; a tool's outline replaces the cell's, and replays
const OUT = { box: [10, 12, 14, 15], runs: [1, 3, 1, 3, 1, 3] };
const drawn = G.start({ image: IMAGE, cells: [{ id: "c1", x: 12, y: 13, nucleus: [12, 13], mask: OUT }] });
assert.deepEqual(G.document(drawn).cells[0].mask, OUT, "the finder's outline is the file's");
assert.deepEqual(G.document(drawn).cells[0].nucleus, [12, 13], "and so is its nucleus");
const NEW = { box: [9, 12, 15, 16], runs: [0, 24] };
const redrawn = run(drawn, { type: "outline", cell: "c1", mask: NEW, tool: "brush" });
assert.deepEqual(G.document(redrawn).cells[0].mask, NEW, "an outline action replaces the cell's outline");
assert.ok(!redrawn.cells[0].verdict, "and leaves its verdict to the tagger");
assert.deepEqual(G.document(G.load(G.document(redrawn))), G.document(redrawn), "an outline read back is the same");
assert.ok(run(drawn, { type: "outline", cell: "c9", mask: NEW }).skip, "an outline for a cell not there is skipped");
assert.deepEqual(G.where({ type: "outline", cell: "c1", mask: NEW }, redrawn), [9, 12, 15, 16], "an outline's place is its box");
assert.equal(G.describe({ type: "outline", cell: "c1", tool: "erase" }, 1, redrawn), "Erased the outline of #1");
const addedWith = run(drawn, { type: "add", cell: "u1", to: [30, 30], mask: NEW });
assert.deepEqual(G.document(addedWith).cells.at(-1).mask, NEW, "a cell added with an outline keeps it");
console.log("ok");
