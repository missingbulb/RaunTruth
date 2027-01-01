// What the tasks' cards read out of the stack's own voxels, a byte each, slice after slice: how deep it is brightest about
// a junction, and the slice brightest at one place.
/** @import { Depths } from "../vascular_shell.js" */
/** @import { Model } from "./model.js" */

/** @typedef {{ readonly W: number, readonly H: number, readonly Z: number, readonly data: Uint8Array }} Voxels */

// how many µm one of the image's pixels covers: the model lies over the whole image, whatever its own pixels are
/** @param {Model} m @param {{ readonly W: number } | null | undefined} image */
export const umPerPixel = (m, image) => (!image || image.W === m.size_px[0] ? m.um_per_px : m.size_px[0] * m.um_per_px / image.W);

// a card's picture shows at least this much round its item, each way, and this much more than the item itself
const MIN_HALF_UM = 12, MARGIN = 1.15;
// the part of the stack in a picture round box, [x0, y0, x1, y1] in µm: [x, y, wide, high] in the image's pixels, square
/** @param {Model} m @param {readonly number[]} box @param {{ readonly W: number, readonly H: number }} image */
export function pictured(m, [x0, y0, x1, y1], { W, H }) {
  const sx = W / (m.size_px[0] * m.um_per_px), sy = H / (m.size_px[1] * m.um_per_px), cx = (x0 + x1) / 2, cy = (y0 + y1) / 2;
  const half = Math.max(x1 - x0, y1 - y0, 2 * MIN_HALF_UM) / 2 * MARGIN;
  return [Math.floor((cx - half) * sx), Math.floor((cy - half) * sy), Math.max(1, Math.ceil(2 * half * sx)), Math.max(1, Math.ceil(2 * half * sy))];
}
// round a junction: as far each way as its picture shows
/** @param {{ readonly x: number, readonly y: number, readonly r?: number }} j */
export const aboutJunction = (j) => { const r = Math.max(MIN_HALF_UM, 3 * (j.r || 0)); return [j.x - r, j.y - r, j.x + r, j.y + r]; };
/** @param {{ readonly r?: number }} j */
export const junctionHalf = (j) => Math.max(MIN_HALF_UM, 3 * (j.r || 0)) * MARGIN;
// the name a junction's depths are kept by, another once it moves
/** @param {{ readonly key: string, readonly x: number, readonly y: number, readonly r?: number }} j */
export const depthsKey = (j) => `${j.key}:${j.x},${j.y},${j.r ?? ''}`;

/** @param {Voxels} v @param {number} x @param {number} y @returns {number} */
export function deepestAt({ W, H, Z, data }, x, y) {
  const at = Math.min(Math.max(Math.floor(y), 0), H - 1) * W + Math.min(Math.max(Math.floor(x), 0), W - 1);
  let best = 0;
  for (let z = 1; z < Z; z++) if (data[z * W * H + at] > data[best * W * H + at]) best = z;
  return best;
}
/** @param {Voxels} v @param {readonly number[]} box @returns {Depths} */
export function depthsIn(v, box) {
  const [x0, y0, w, h] = box, share = new Uint8Array(w * h);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (x0 + x >= 0 && y0 + y >= 0 && x0 + x < v.W && y0 + y < v.H) share[y * w + x] = Math.round(255 * deepestAt(v, x0 + x, y0 + y) / Math.max(v.Z - 1, 1));
  return { box, share };
}
