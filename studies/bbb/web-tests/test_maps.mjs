// req/bbb/truth/marks: a run's four maps out of the bytes they came with, and each drawn over the image as a mask
// (web/model/maps.js): V's edge, IgG inside V and IgG outside it, each in its own colour, under Node.
import assert from "node:assert/strict";
import { mapsOf, masksOf, COLOURS } from "../web/model/maps.js";
import { radius } from "../web/model/fragments.js";
import { REACH } from "../web/model/gt_actions.js";

// 4 × 3 maps, one after the other in the bytes: V the middle two columns, IgG inside at (1, 1), outside at (3, 2)
const W = 4, H = 3, v = [0, 1, 1, 0, 0, 1, 1, 0, 0, 1, 1, 0], inside = Array(12).fill(0), outside = Array(12).fill(0);
inside[1 * W + 1] = 2; outside[2 * W + 3] = 5; outside[0 * W + 3] = 1;
const bytes = new Uint8Array([...v, ...v, ...inside, ...outside]);
const arr = (k) => ({ $bytes: [k * 12, 12], dtype: "uint8", shape: [H, W] });
const meta = { e_planes: arr(0), v_planes: arr(1), g_inside: arr(2), g_outside: arr(3) };
const m = mapsOf(meta, bytes);
assert.deepEqual([m.W, m.H, [...m.inside].indexOf(2), [...m.outside].indexOf(5)], [W, H, 5, 11]);
assert.equal(mapsOf({ ...meta, g_outside: undefined }, bytes), null, "a map missing, none");
assert.equal(mapsOf(meta, null), null, "no bytes, none");

const masks = masksOf(m);
// a mask's pixel as the page paints it (req/shell/study/sandbox/drawings): 0 clear, else its palette's colour and alpha
const px = (mask, x, y) => {
  const at = mask.bytes[y * W + x];
  if (!at) return [0, 0, 0, 0];
  const { colour, alpha } = mask.palette[at - 1];
  return [...[1, 3, 5].map((k) => parseInt(colour.slice(k, k + 2), 16)), Math.round(alpha * 255)];
};
for (const mask of Object.values(masks)) assert.deepEqual([mask.w, mask.h, mask.bytes.length, mask.palette.length <= 255], [W, H, W * H, true]);
assert.deepEqual(Object.keys(masks), ["outside", "inside", "vessels"], "in the order they lie, each over the one before");
assert.deepEqual(px(masks.vessels, 1, 1), COLOURS.vessels, "a V pixel beside one out of V is its edge");
assert.deepEqual(px(masks.outside, 3, 2), COLOURS.outside, "IgG outside in its colour");
assert.deepEqual(px(masks.inside, 1, 1), COLOURS.inside, "IgG inside in its colour");
for (const mask of Object.values(masks)) assert.deepEqual(px(mask, 0, 0), [0, 0, 0, 0], "elsewhere nothing");
// a projection sums sparse IgG over every plane: a column positive in one plane is drawn fainter than one positive in many
const faint = px(masks.outside, 3, 0);
assert.deepEqual(faint.slice(0, 3), COLOURS.outside.slice(0, 3), "a column positive in one plane in IgG outside's colour");
assert.ok(faint[3] > 0 && faint[3] < COLOURS.outside[3] / 2, `and fainter by its share of the map's most planes: ${faint[3]}`);
// a fragment's ring marks where it is, never its whole reach: a fragment spanning the field is ringed no wider than a small one's few times
const wide = radius({ id: "f1", x: 500, y: 500, z: 3, box: [0, 0, 0, 1000, 1000, 30], voxels: 9, vessel: true });
const small = radius({ id: "f2", x: 5, y: 5, z: 3, box: [3, 3, 0, 7, 8, 4], voxels: 9, vessel: true });
assert.ok(wide <= 3 * REACH && small >= REACH / 2, `rings ${wide} and ${small}`);
console.log("ok");
