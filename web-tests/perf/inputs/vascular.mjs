// Vascular as the perf driver measures it: a large network on one field, drawn in 3D over its stack.
import { network } from "../../../studies/vascular/web-tests/drawn_models.mjs";
import { writeTiff } from "../../../web/formats/tiff_file.js";
import { answering } from "../stand_ins.mjs";

// The largest model, in vessels (its network's edges): a stated size, the largest real one's not yet read.
export const VESSELS = 1200;
// the stack: side x side pixels a slice
export const STACK = { side: 600, slices: 30 };

// the drawn network's vessels grow with its field's area: 215 on one 1200 pixels across
const drawn = network({ across: Math.round(1200 * Math.sqrt(VESSELS / 215)), slices: STACK.slices });
const { side, slices } = STACK, um = (drawn.um_per_px * drawn.size_px[0]) / side;
// the signal: a grid of bright lines
const plane = new Uint8Array(side * side);
for (let y = 0; y < side; y++) for (let x = 0; x < side; x++) plane[y * side + x] = x % 85 < 6 || y % 115 < 6 ? 240 : 10;
const res = [1e6, Math.round(um * 1e6)];
const bytes = Buffer.from(writeTiff({
  w: side, h: side, bps: 1, planes: Array(slices).fill(plane), xres: res, yres: res,
  description: `ImageJ=1.54f\nimages=${slices}\nslices=${slices}\nunit=micron\n`,
}));

export const file = { name: drawn.source, mimeType: "image/tiff", bytes };
export const worker = answering({ ...drawn, algorithm: "v5-no-short-islands" });
export const given = { groundTruth: { areas: 4 } };
// its stack is drawn in 3D first, and the 2D view is a key away
export const in3D = true;
export const stage = "Develop";
export const says = { spacing: { um: 1, by: "the owner" } };
// each act takes the page up to a second
export const samples = 5;
