// req/microglia/truth/walk-pure: where the Microglia Finder's walk stands next, from the model, the field its areas cut
// and the view state alone (web/model/walk.js), every input frozen through, under Node.
import assert from "node:assert/strict";
import * as G from "../web/model/gt_actions.js";
import { fieldOf } from "../web/model/cells.js";
import { walk, nextOpen, goTo, moveOn, skip, back, goArea, goAreaStep, settle, areas, restart } from "../web/model/walk.js";
import * as Areas from "../../../web/models/gt_areas.js";

const frozen = (v) => { if (v && typeof v === "object" && !Object.isFrozen(v)) { Object.freeze(v); Object.values(v).forEach(frozen); } return v; };
const IMAGE = { name: "acme.png", sha256: "ab".repeat(32), width: 200, height: 100 };
// 2 × 2 areas over 200 × 100: area 0 top left, 1 top right, 2 bottom right, 3 bottom left
const N = 2, field = fieldOf({ areaAt: (fx, fy) => Areas.areaAt(fx, fy, N), box: (a, W, H) => Areas.box(a, N, W, H) }, N, { W: 200, H: 100 });
// two cells in area 0, one in area 1, none in areas 2 and 3
const model = frozen(G.start({ image: IMAGE, cells: [{ id: "c1", x: 20, y: 30 }, { id: "c2", x: 40, y: 10 }, { id: "c3", x: 150, y: 20 }] }));
const act = (m, a) => frozen(G.run(m, a));
const ui = (o = {}) => frozen({ task: null, selected: null, area: null, tagging: true, ...o });
const study = (o = {}) => frozen({ back: [], started: true, moved: 0, frame: false, ...o });
const keys = (w) => w.map((x) => x.key).join();

// the walk: area by area, its cells top to bottom, then its check
let w = walk(model, field);
assert.equal(keys(w), "c:c2,c:c1,a:0,c:c3,a:1,a:2,a:3", "cells top to bottom, area by area, each area's check last");
assert.equal(walk(model, field), w, "the same model and field give the same walk");
assert.equal(walk(null, field).length, 0, "no model, no walk");
assert.equal(walk(model, null).length, 0, "no image, no walk");

// an empty model: the areas' checks alone
const empty = frozen(G.load(G.blank(IMAGE)));
assert.equal(keys(walk(empty, field)), "a:0,a:1,a:2,a:3", "an image with no cell is walked by its checks alone");
assert.equal(nextOpen(walk(empty, field), null).key, "a:0", "and begins at the first area's check");

// nextOpen: from the start, after a step, wrapping round, skipping what is done
assert.equal(nextOpen(w, null).key, "c:c2");
assert.equal(nextOpen(w, "c:c2").key, "c:c1");
assert.equal(nextOpen(w, "a:3").key, "c:c2", "past the last step it wraps round");
const decided = act(act(model, { type: "approve", cell: "c2" }), { type: "reject", cell: "c1" });
assert.equal(nextOpen(walk(decided, field), null).key, "a:0", "decided cells are passed over");

// a checked area: its check is done, and passed over
const checked = act(model, { type: "check-area", area: 1, grid: N, box: field.box(1), on: true });
assert.equal(nextOpen(walk(checked, field), "c:c3").key, "a:2", "a checked area's check is passed over");

// goTo: the step's cell, area and what Back returns to
let p = goTo(w, "c:c3", ui({ task: "c:c1", area: 0 }), study({ back: ["c:c2"] }));
assert.deepEqual({ ...p, back: [...p.back] }, { task: "c:c3", selected: "c3", area: 1, started: true, back: ["c:c2", "c:c1"], moved: 1, frame: true },
  "going to a step in another area remembers the one left and frames the area");
p = goTo(w, "c:c1", ui({ task: "c:c2", area: 0 }), study());
assert.equal(p.frame, false, "a cell in the same area is not framed");
assert.equal(goTo(w, "a:0", ui({ task: "c:c1", area: 0 }), study()).frame, true, "an area's check is framed");
p = goTo(w, null, ui({ task: "a:3", area: 3 }), study());
assert.deepEqual([p.task, p.selected, p.area], [null, null, null], "no step: Save, no cell, no area");

// moveOn: the last cell of an area goes on to its check
const one = act(model, { type: "approve", cell: "c2" }), two = act(one, { type: "approve", cell: "c1" });
p = moveOn(two, field, ui({ task: "c:c1", area: 0 }), study());
assert.equal(p.task, "a:0", "the area's last cell decided, the walk goes on to its check");
assert.equal(moveOn(two, field, ui({ task: "c:c2", area: 0 }), study()).task, "a:0", "a step done in between is passed over");

// skip and back
assert.equal(skip(model, field, ui({ task: "c:c2", area: 0 }), study()).task, "c:c1");
const done = [{ type: "approve", cell: "c1" }, { type: "approve", cell: "c2" }, { type: "approve", cell: "c3" },
  { type: "check-area", area: 0, grid: N, box: [0, 0, 200, 100], on: true }].reduce(act, model);
assert.equal(skip(done, field, ui({ task: null }), study()), null, "nothing left: Skip goes nowhere");
const withAdded = act(model, { type: "add", cell: "u1", to: [60, 40] });
p = back(model, field, ui({ task: "a:0", area: 0 }), study({ back: ["c:c2", "c:u1"] }));
assert.deepEqual([p.task, [...p.back]], ["c:c2", []], "Back passes over a step that is gone, and does not remember the one it leaves");
assert.equal(back(withAdded, field, ui({ task: "a:0", area: 0 }), study({ back: ["c:u1"] })).task, "c:u1", "an added cell is a step Back returns to");
assert.deepEqual(back(model, field, ui({ task: "a:0" }), study({ back: ["c:u9"] })), { back: [] }, "nothing to go back to: Back forgets the gone");

// an area, and its steps
assert.equal(goArea(one, field, 0, ui(), study()).task, "c:c1", "an area opens at its first step not done");
assert.equal(goArea(done, field, 0, ui(), study()).task, "a:0", "a finished area opens at its last step");
assert.equal(goAreaStep(model, field, "missed", ui({ area: 0 }), study()).task, "a:0");
assert.equal(goAreaStep(two, field, "cand", ui({ area: 0 }), study()).task, "c:c2", "every cell done: the first");
assert.equal(goAreaStep(model, field, "cand", ui({ area: 2 }), study()), null, "an area with no cell has no cell step");

// settle: a walk not begun begins while tagging; a step gone goes to its area's check; else it stands
p = settle(model, field, ui(), study({ ...restart, back: [] }));
assert.deepEqual([p.task, p.selected, p.area, p.started, p.frame], ["c:c2", "c2", 0, true, true], "tagging, the walk begins at its first step not done, framed");
assert.equal(settle(model, field, ui({ tagging: false }), study({ started: false })), null, "not tagging, the walk waits");
assert.equal(settle(null, field, ui(), study({ started: false })), null, "with no model, the walk waits");
assert.equal(settle(model, field, ui(), /** before the logic has declared the view state */ {}), null, "with no view state yet, the walk waits");
assert.deepEqual(settle(model, field, ui({ task: "c:u1", selected: "u1", area: 0 }), study()), { task: "a:0", selected: null }, "a step gone: its area's check");
assert.equal(settle(model, field, ui({ task: "c:c1", area: 0 }), study()), null, "a step there: it stands");
assert.equal(settle(done, field, ui({ task: null }), study()), null, "at Save: it stands");

// the areas' progress, the same objects where an area did not change
const a0 = areas(w, N), a1 = areas(walk(act(model, { type: "approve", cell: "c3" }), field), N, a0);
assert.deepEqual(a0.map((x) => [x.did, x.of, x.done, x.cands, x.candsDone, x.checked]), [[0, 3, false, 2, 0, false], [0, 2, false, 1, 0, false], [0, 1, false, 0, 0, false], [0, 1, false, 0, 0, false]]);
assert.ok(a1[0] === a0[0] && a1[1] !== a0[1] && a1[1].did === 1, "a verdict in area 1 changes area 1's object alone");
assert.equal(areas(w, N, a0), a0, "nothing changed: the same list");
assert.deepEqual(areas([], N).map((x) => [x.did, x.of, x.done]), [[null, 1, false], [null, 1, false], [null, 1, false], [null, 1, false]], "no walk: nothing known");

console.log("ok");
