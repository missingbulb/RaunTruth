// req/bbb/truth/walk-pure: where the BBB Leakage study's walk stands next, from the model, the field its areas cut and the
// view state alone (web/model/walk.js), every input frozen through, under Node.
import assert from "node:assert/strict";
import * as G from "../web/model/gt_actions.js";
import { fieldOf } from "../web/model/fragments.js";
import { walk, nextOpen, goTo, moveOn, skip, back, settle, areas, progress } from "../web/model/walk.js";
import * as Areas from "../../../web/study/analysis/gt_areas.js";

const frozen = (v) => { if (v && typeof v === "object" && !Object.isFrozen(v)) { Object.freeze(v); Object.values(v).forEach(frozen); } return v; };
const IMAGE = { name: "drawn.tif", sha256: "ab".repeat(32), width: 200, height: 100 };
// 2 × 2 areas over 200 × 100: area 0 top left, 1 top right, 2 bottom right, 3 bottom left
const N = 2, field = fieldOf({ areaAt: (fx, fy) => Areas.areaAt(fx, fy, N), box: (a, W, H) => Areas.box(a, N, W, H) }, N, { W: 200, H: 100 });
// area 0: a fragment high up, one with a hint lower down; area 1: one fragment
const model = frozen(G.start({ model: { image: IMAGE, fragments: [{ id: "f1", x: 20, y: 10 }, { id: "f2", x: 40, y: 30 }, { id: "f3", x: 150, y: 20 }] }, hints: { f2: { reason: "small" } } }));
const act = (m, a) => frozen(G.run(m, a));
const ui = (o = {}) => frozen({ task: null, selected: null, area: null, tagging: true, ...o });
const study = (o = {}) => frozen({ back: [], started: true, moved: 0, frame: false, ...o });
const keys = (w) => w.map((x) => x.key).join();

// the walk: area by area, the fragments with a hint first, then the rest, each top to bottom, then the vessels added, then the check
let w = walk(model, field);
assert.equal(keys(w), "c:f2,c:f1,a:0,c:f3,a:1,a:2,a:3", "the fragment with a hint first in its area, each area's check last");
assert.equal(walk(model, field), w, "the same model and field give the same walk");
const plus = act(model, { type: "add", item: "u1", to: [10, 40] });
assert.equal(keys(walk(plus, field)), "c:f2,c:f1,c:u1,a:0,c:f3,a:1,a:2,a:3", "a vessel added comes after the area's fragments, done");
assert.ok(walk(plus, field).find((x) => x.key === "c:u1").done);

// a verdict moves on, past what is done, to the area's check and the next area
assert.equal(nextOpen(w, null).key, "c:f2");
const one = act(model, { type: "reject", item: "f2" });
let p = moveOn(one, field, ui({ task: "c:f2", area: 0 }), study());
assert.deepEqual([p.task, p.selected, p.frame], ["c:f1", "f1", false], "on to the next fragment, in the same area, unframed");
p = moveOn(act(one, { type: "approve", item: "f1" }), field, ui({ task: "c:f1", area: 0 }), study());
assert.deepEqual([p.task, p.selected], ["a:0", null], "the area's fragments decided, on to its check");
p = goTo(w, "c:f3", ui({ task: "a:0", area: 0 }), study());
assert.deepEqual([p.area, p.frame, [...p.back]], [1, true, ["a:0"]], "a step in another area frames it and remembers the one left");

// Skip and Back
assert.equal(skip(model, field, ui({ task: "c:f2", area: 0 }), study()).task, "c:f1");
p = back(model, field, ui({ task: "c:f1", area: 0 }), study({ back: ["c:f2"] }));
assert.equal(p.task, "c:f2", "Back returns to the step before");
assert.deepEqual(back(model, field, ui(), study()), { back: [] }, "with none before, Back stays");

// tagging begins at the first step not done; a step gone goes on from its area's check
assert.equal(settle(model, field, ui(), study({ started: false })).task, "c:f2");
assert.deepEqual(settle(model, field, ui({ task: "c:u9", area: 0 }), study()), { task: "a:0", selected: null });

// how far each area has got, and how finished the ground truth is
const a = areas(walk(one, field), N);
assert.deepEqual([a[0].cands, a[0].candsDone, a[0].checked, a[1].done], [2, 1, false, false]);
const pr = progress(one, walk(one, field), N * N);
assert.deepEqual(pr.items.map((x) => x.text), ["Decide every fragment: 2 left", "Check every tile for missed vessels: 4 of 4 left"]);
assert.equal(pr.state, "part");
console.log("ok");
