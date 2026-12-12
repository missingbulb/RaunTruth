// req/microglia/truth/actions: the Microglia Finder's GT actions (web/model/gt_actions.js) on a small hand-built
// run, replayed by the shell's action log, under Node.
import assert from "node:assert/strict";
import * as G from "../web/model/gt_actions.js";
import { actionLog } from "../../../web/shared/truth_actions.js";

const DAY = "2026-12-08T10:00:00.000Z";
const IMAGE = { name: "acme.png", sha256: "ab".repeat(32), width: 200, height: 100, um_per_px: 0.34 };
// what the finder hands over: three cells, as its answer carries them, the last with no radius
const output = () => ({ image: IMAGE, cells: [{ id: "c1", x: 20, y: 20, r: 9, checked: false, strength: 7 }, { id: "c2", x: 150, y: 30, r: 8, checked: false }, { id: "c3", x: 60, y: 80 }] });
const run = (m, a) => G.run(m, { at: DAY, ...a });
const log = () => { const l = actionLog(G); l.open({ name: "acme.png" }, "microglia"); l.ran({ algorithm: { key: "blobs" }, output: output() }); return l; };
const halves = [[0, 0, 100, 100], [100, 0, 200, 100]];

let m = G.start(output());
assert.deepEqual(m.cells.map((c) => c.id), ["c1", "c2", "c3"], "the finder's cells keep their ids");
assert.ok(!("strength" in m.cells[0]), "the model keeps a cell's place and radius, not the finder's strength");
assert.equal(G.final(m), false, "a run with no verdict is not final");
assert.deepEqual(G.start({ image: IMAGE, cells: [{ x: 1, y: 2 }, { x: 3, y: 4 }] }).cells.map((c) => c.id), ["c1", "c2"], "a cell given no id is given c1, c2, …");

// verdicts: a yes stays in the file checked, a no leaves it, a cell undecided stays in it unchecked
m = run(m, { type: "approve", cell: "c1" });
m = run(m, { type: "reject", cell: "c2" });
let doc = G.document(m);
assert.equal(doc.format, "microglia-model/1");
assert.deepEqual(doc.cells.map((c) => [c.id, c.checked]), [["c1", true], ["c3", false]], "approved checked, rejected gone, undecided unchecked");
assert.ok(run(m, { type: "reject", cell: "c2" }).skip, "a second no changes nothing");
assert.ok(run(m, { type: "approve", cell: "c9" }).skip, "a verdict on a cell that is not there is skipped");
const back = run(m, { type: "undecide", cell: "c2" });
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
m = run(m, { type: "check-area", area: 0, box: halves[0], on: true });
assert.equal(G.final(m), false, "half the image checked: not final");
m = run(m, { type: "check-area", area: 1, box: halves[1], on: true });
assert.equal(G.final(m), true, "every cell decided and the whole image checked: final");
assert.ok(run(m, { type: "check-area", area: 1, box: [100, 0, 150, 50], on: true }).skip, "a box already checked changes nothing");
const unchecked = run(m, { type: "check-area", area: 1, box: [100, 0, 150, 50], on: false });
assert.equal(G.final(unchecked), false, "taking part of a check back leaves the image not final");
assert.ok(G.covered(unchecked.checked, [0, 0, 100, 100]) && !G.covered(unchecked.checked, [100, 0, 200, 100]));

// the file read back: the same cells, checks and next added id
doc = G.document(m);
const again = G.load(doc);
assert.deepEqual(G.document(again), doc, "a file read and written again is the same file");
assert.equal(G.final(again), true);
assert.equal(G.nextAdded(again), "u2", "the next added id counts on from the file's");
assert.equal(G.final(G.load(G.blank(IMAGE))), false, "the image alone, nothing checked, is not final");

// the shell's log replays the actions on the run to the same model
const l = log();
for (const a of [{ type: "approve", cell: "c1" }, { type: "reject", cell: "c2" }, { type: "add", cell: "u1", to: [120, 70] }, { type: "check-area", area: 0, box: halves[0], on: true }]) {
  const r = l.act({ at: DAY, ...a });
  assert.ok(!r.skip, `the log takes ${a.type}`);
}
assert.deepEqual(G.document(l.model).cells.map((c) => c.id), ["c1", "c3", "u1"]);
assert.equal(G.describe({ type: "add", to: [120.4, 70] }), "Added a cell at 120, 70");
assert.deepEqual(G.where({ type: "approve", cell: "c1" }, l.model), [11, 11, 29, 29], "an action's place is its cell's soma");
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
