// req/microglia/truth/outline-tools and req/microglia/truth/summary: the page-free parts of the outline tools and of the
// CD68 tally (web/model/masks.js, grow.js, cd68.js), on small drawn planes, under Node.
import assert from "node:assert/strict";
import * as K from "../web/model/masks.js";
import { pathLevels, at, levelAt } from "../web/model/grow.js";
import { tally } from "../web/model/cd68.js";
import { cellItems, outlineLook } from "../web/model/drawn.js";
import { radius } from "../web/model/cells.js";

// ---------- what a press and the pointer meet ----------
// each cell is met by the distance from its soma's centre, whether or not its mark shows; only one that shows takes the
// shell's ring under the pointer; the pointer shows over a soma's ring alone
const looks = new Proxy({}, { get: () => ({ colour: "#ffffff", width: 1 }) });
const made = (cells, shown) => cellItems(cells, { tagging: false, toggles: {}, looks, ...shown }, (name, attrs, inside) => ({ name, attrs, inside }));
const somas = [{ id: "c1", x: 20, y: 20 }, { id: "c2", x: 28, y: 20, mask: { box: [27, 19, 29, 21], runs: [0, 4] } }, { id: "c3", x: 20, y: 29, verdict: "no" }];
const met = (items) => items.map(({ svg }) => [svg.attrs["data-id"], svg.attrs["data-near"], svg.attrs.fill]);
const near = somas.map((c) => `${c.x} ${c.y} ${radius(c)} 4`);
assert.deepEqual(met(made(somas)), [["c1", near[0], "transparent"], ["c2", near[1], "transparent"], ["c3", near[2], "transparent"]]);
assert.deepEqual(met(made(somas, { toggles: { "mg-show-rejected": false } })).at(-1), ["c3", near[2], null], "hidden, still met, with no ring of the shell's");
assert.deepEqual(met(made(somas, { tagging: true })).at(-1), ["c3", near[2], null], "a rejected cell annotating has no mark");
const pointed = made(somas).map(({ svg }) => svg.inside.filter((e) => e.attrs?.cursor === "pointer").map((e) => e.attrs["pointer-events"]));
assert.deepEqual(pointed, [["visibleStroke"], [], ["visibleStroke"]], "an outlined cell draws no ring to point at");

// ---------- the outline of the cell being judged shows whatever was said of it ----------
assert.equal(outlineLook({ id: "c1", x: 9, y: 9, verdict: "no" }, { tagging: true, toggles: {}, looks }), null);
assert.ok(outlineLook({ id: "c1", x: 9, y: 9, verdict: "no" }, { tagging: true, toggles: {}, looks }, true), "a rejected cell's too");

// ---------- a centre point's rim says its cell's state while annotating ----------
const named = new Proxy({}, { get: (_, k) => ({ colour: k, width: 1 }) });
const rim = (cell, tagging) => {
  const [item] = cellItems([cell], { tagging, toggles: {}, looks: named }, (name, attrs, inside) => ({ name, attrs, inside }));
  return item.svg.inside.find((e) => e?.attrs?.fill === "centre").attrs;
};
const one = { id: "c1", x: 9, y: 9 };
assert.deepEqual([rim(one, true).stroke, rim(one, true)["stroke-opacity"]], ["waiting", 0.7], "waiting, its own faint white");
assert.equal(rim({ ...one, id: "u1", verdict: "yes" }, true).stroke, "added", "added, the added cells' colour");
assert.equal(rim({ ...one, verdict: "yes" }, true).stroke, "#000000", "decided, black");
assert.equal(rim(one, false).stroke, "#000000", "viewing, black");

// ---------- an outline kept as runs and opened again ----------
for (let n = 0; n < 200; n++) {
  const w = 1 + (n % 7), h = 1 + ((n * 3) % 5), on = Uint8Array.from({ length: w * h }, (_, i) => ((i * 7 + n) % 3 === 0 ? 1 : 0));
  const o = { x0: 4, y0: 9, w, h, on }, kept = K.encode(o);
  if (!on.some((v) => v)) { assert.equal(kept, null, "an outline with no pixel is none"); continue; }
  const back = K.decode(kept);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) assert.equal(K.has(back, x + 4, y + 9), !!on[y * w + x], "every pixel reads back");
}
assert.deepEqual(K.encode({ x0: 0, y0: 0, w: 3, h: 2, on: Uint8Array.from([0, 1, 1, 1, 1, 1]) }), { box: [0, 0, 3, 2], runs: [1, 5] }, "the runs are the finder's (masks.py)");

// ---------- the brush and the eraser ----------
const box = K.within(null, [0, 0, 40, 40]);
K.stroke(box, [[5, 20], [35, 20]], 2, 1);
assert.ok(K.has(box, 20, 20) && K.has(box, 34, 21) && !K.has(box, 20, 25), "a stroke paints a band along its path");
K.stroke(box, [[20, 10], [20, 30]], 1.5, 0);
const kept = K.joined(box, 8, 20);
assert.ok(K.has(kept, 10, 20) && !K.has(kept, 30, 20), "an erase across the band cuts it, and the part joined to the soma is what stays");
const guarded = K.stroke(K.within(null, [0, 0, 10, 10]), [[5, 5]], 3, 1, (x) => x >= 5);
assert.ok(K.has(guarded, 3, 5) && !K.has(guarded, 6, 5), "a brush never paints a pixel another cell holds");

// ---------- Grow: the brightest path's dimmest level ----------
// a plane at 100 with a bright soma at (50, 50), a process along y = 50 to x = 90, and a dim one along x = 50 upward
const W = 120, H = 120, plane = new Uint8Array(W * H);
for (let i = 0; i < W * H; i++) plane[i] = 100 + ((i * 7919) % 5) - 2;
const put = (x, y, v) => { plane[y * W + x] = v; };
for (let y = 44; y <= 56; y++) for (let x = 44; x <= 56; x++) if (Math.hypot(x - 50, y - 50) <= 6) put(x, y, 220);
for (let x = 56; x <= 90; x++) for (const y of [49, 50, 51]) put(x, y, 170);
for (let y = 10; y <= 44; y++) for (const x of [49, 50, 51]) put(x, y, 130);
const map = pathLevels(plane, W, H, [50.5, 50.5], 1);
const bright = levelAt(map, 85, 50), dim = levelAt(map, 50, 15), off = levelAt(map, 80, 90);
assert.ok(bright > dim && dim > off, `a bright process is reached at a higher level than a dim one, and both above the ground (${bright}, ${dim}, ${off})`);
const toBright = at(map, bright), toDim = at(map, dim);
assert.ok(K.has(toBright, 85, 50) && !K.has(toBright, 50, 15), "a click on the bright process pulls it in, and not the dim one");
assert.ok(K.has(toDim, 85, 50) && K.has(toDim, 50, 15) && !K.has(toDim, 80, 90), "a click on the dim one pulls in both, not the ground");
assert.ok(!K.has(at(map, dim, (x) => x > 70), 85, 50), "Grow never takes a pixel another cell holds");

// ---------- the CD68 tally ----------
// a 20 x 10 image: a cell on x < 6, the band beside it, Iba1 with no cell at x 10–12, and puncta in each place
const TW = 20, TH = 10, signal = new Uint16Array(TW * TH), iba1 = new Uint8Array(TW * TH);
const cell = { x0: 0, y0: 0, w: 6, h: 10, on: new Uint8Array(60).fill(1) };
for (let y = 0; y < TH; y++) for (const x of [10, 11, 12]) iba1[y * TW + x] = 1;
for (const [x, y, s] of [[2, 2, 10], [3, 2, 10], [6, 5, 5], [11, 5, 5], [16, 5, 20], [17, 5, 20]]) signal[y * TW + x] = s;
const t = tally({ cells: [cell], signal, iba1, W: TW, H: TH, um: 1 });
assert.deepEqual(Object.fromEntries(Object.entries(t.places).map(([k, v]) => [k, v.cd68])), { M: 2, B: 1, U: 1, O: 2 }, "each punctum's pixels counted in its place");
assert.equal(t.inside, 2 / 6);
assert.equal(t.insideWithBand, 3 / 6);
assert.equal(t.ratio, 2 / 4, "inside over everything outside the cells");
assert.equal(t.insideByIntensity, 20 / 70);
assert.equal(t.enrichment, (2 / 60) / (2 / t.places.O.area), "the cells' CD68 density over the tissue's with no cell or Iba1");
const region = new Uint8Array(TW * TH);
for (let y = 0; y < TH; y++) for (let x = 0; x < 8; x++) region[y * TW + x] = 1;
const left = tally({ cells: [cell], signal, iba1, W: TW, H: TH, um: 1, region });
assert.equal(left.places.O.cd68, 0, "outside the region nothing counts");
assert.equal(left.enrichment, null, "and a ratio over nothing is none, not zero");
console.log("ok");
