// A cell's outline as the model keeps it (model.schema.json, the study's algorithm/masks.py): its box [x0, y0, x1, y1]
// in the image's pixels, x1 and y1 not in it, and the runs of its pixels row by row through the box, off first. On the
// page an outline is open as {x0, y0, w, h, on: Uint8Array(w * h)}, 1 on the cell's pixels. Page-free: the tools, the
// view and the summary share these.

/** @import { Box } from "../../../../web/study/study_contract.js" */
/** @import { Mask } from "./gt_actions.js" */
/** @typedef {{x0: number, y0: number, w: number, h: number, on: Uint8Array}} Outline */

/**
 * @overload
 * @param {Mask} mask
 * @returns {Outline}
 */
/**
 * @overload
 * @param {Mask | null | undefined} mask
 * @returns {Outline | null}
 */
/** @param {Mask | null | undefined} mask @returns {Outline | null} */
export function decode(mask) {
  if (!mask) return null;
  const [x0, y0, x1, y1] = mask.box, w = x1 - x0, h = y1 - y0, on = new Uint8Array(Math.max(0, w * h));
  let at = 0, lit = false;
  for (const r of mask.runs) { if (lit) on.fill(1, at, Math.min(on.length, at + r)); at += r; lit = !lit; }
  return { x0, y0, w, h, on };
}

// an open outline as the model keeps it, its box shrunk to its pixels; null when it holds none
/** @param {Outline} o @returns {Mask | null} */
export function encode(o) {
  let x0 = o.w, y0 = o.h, x1 = -1, y1 = -1;
  for (let y = 0; y < o.h; y++) for (let x = 0; x < o.w; x++) if (o.on[y * o.w + x]) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
  if (x1 < 0) return null;
  /** @type {number[]} */
  const runs = [];
  let lit = 0, n = 0;
  for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
    const v = o.on[y * o.w + x];
    if (v === lit) n++; else { runs.push(n); n = 1; lit = v; }
  }
  if (lit) runs.push(n);
  return { box: [o.x0 + x0, o.y0 + y0, o.x0 + x1 + 1, o.y0 + y1 + 1], runs };
}

// whether image pixel (x, y) is the outline's
/** @param {Outline | null} o @param {number} x @param {number} y @returns {boolean} */
export const has = (o, x, y) => !!o && x >= o.x0 && y >= o.y0 && x < o.x0 + o.w && y < o.y0 + o.h && o.on[(y - o.y0) * o.w + (x - o.x0)] === 1;

// the outline in a box [x0, y0, x1, y1] that holds it, so a tool can paint past its edge
/** @param {Outline | null} o @param {Box} box @returns {Outline} */
export function within(o, [x0, y0, x1, y1]) {
  const w = x1 - x0, h = y1 - y0, on = new Uint8Array(w * h);
  if (o) for (let y = 0; y < o.h; y++) for (let x = 0; x < o.w; x++) {
    const X = o.x0 + x - x0, Y = o.y0 + y - y0;
    if (o.on[y * o.w + x] && X >= 0 && Y >= 0 && X < w && Y < h) on[Y * w + X] = 1;
  }
  return { x0, y0, w, h, on };
}

// the pixels joined to (x, y) by their eight neighbours; none when (x, y) is not on
/** @param {Outline} o @param {number} x @param {number} y @returns {Outline} */
export function joined(o, x, y) {
  const out = new Uint8Array(o.w * o.h), sx = Math.round(x) - o.x0, sy = Math.round(y) - o.y0;
  if (sx < 0 || sy < 0 || sx >= o.w || sy >= o.h || !o.on[sy * o.w + sx]) return { ...o, on: out };
  const stack = [sy * o.w + sx];
  out[stack[0]] = 1;
  while (stack.length) {
    const p = /** @type {number} */ (stack.pop()), px = p % o.w, py = (p - px) / o.w;
    for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
      const qx = px + dx, qy = py + dy;
      if (qx < 0 || qy < 0 || qx >= o.w || qy >= o.h) continue;
      const q = qy * o.w + qx;
      if (o.on[q] && !out[q]) { out[q] = 1; stack.push(q); }
    }
  }
  return { ...o, on: out };
}

// a stroke of a round brush of radius r through the image points, its pixels set to v (1 or 0) in o, in place; never on
// a pixel taken(x, y) says another cell holds
/** @param {Outline} o @param {readonly (readonly [x: number, y: number])[]} points @param {number} r @param {0 | 1} v @param {(x: number, y: number) => boolean} [taken] @returns {Outline} */
export function stroke(o, points, r, v, taken = () => false) {
  const r2 = r * r;
  /** @param {number} cx @param {number} cy */
  const dab = (cx, cy) => {
    for (let y = Math.max(0, Math.floor(cy - r - o.y0)); y <= Math.min(o.h - 1, Math.ceil(cy + r - o.y0)); y++)
      for (let x = Math.max(0, Math.floor(cx - r - o.x0)); x <= Math.min(o.w - 1, Math.ceil(cx + r - o.x0)); x++) {
        const dx = x + o.x0 + 0.5 - cx, dy = y + o.y0 + 0.5 - cy;
        if (dx * dx + dy * dy <= r2 && !(v && taken(x + o.x0, y + o.y0))) o.on[y * o.w + x] = v;
      }
  };
  points.forEach(([x, y], i) => {
    if (!i) return dab(x, y);
    const [px, py] = points[i - 1], n = Math.max(1, Math.ceil(Math.hypot(x - px, y - py) / Math.max(0.5, r / 2)));
    for (let k = 1; k <= n; k++) dab(px + ((x - px) * k) / n, py + ((y - py) * k) / n);
  });
  return o;
}

// the outline's area in pixels
/** @param {Outline | null} o @returns {number} */
export const area = (o) => (o ? o.on.reduce((n, v) => n + v, 0) : 0);
