// Which element of a 3D drawing is under the pointer (req/shell/study/sandbox/picking): the first a ray through the scene
// meets, a thin line or a point being met within a few screen pixels. A layer's points come before its surfaces and lines,
// as they are drawn over them; an element with no name, or not to be picked, is seen through. No page here: numbers in, a name out.
/** @import { Node3d } from "../../sandbox/gltf_allowed.js" */

/**
 * How the stack is seen: matrix takes a point of the stack to the screen's clip space and inverse back, 16 numbers by
 * columns; the view's size in pixels; and the box of the image shown, [x0, y0, x1, y1], or null for all of it
 * @typedef {{ matrix: readonly number[], inverse: readonly number[], W: number, H: number, clip: readonly number[] | null }} Seen
 */

// how far from a line, or from the middle of a point, the pointer is still on it, in pixels
export const LINE_REACH = 5, POINT_REACH = 8;

/** @param {readonly number[]} m @param {number} x @param {number} y @param {number} z @returns {[number, number, number, number]} */
const through = (m, x, y, z) => [m[0] * x + m[4] * y + m[8] * z + m[12], m[1] * x + m[5] * y + m[9] * z + m[13], m[2] * x + m[6] * y + m[10] * z + m[14], m[3] * x + m[7] * y + m[11] * z + m[15]];

// an element's points' least and greatest along each axis, read once
/** @type {WeakMap<Float32Array, readonly number[]>} */
const boxes = new WeakMap();
/** @param {Float32Array} at @returns {readonly number[]} */
export function boxOf(at) {
  const had = boxes.get(at);
  if (had) return had;
  const box = [Infinity, Infinity, Infinity, -Infinity, -Infinity, -Infinity];
  for (let i = 0; i < at.length; i++) { const k = i % 3, v = at[i]; if (v < box[k]) box[k] = v; if (v > box[k + 3]) box[k + 3] = v; }
  boxes.set(at, box);
  return box;
}

/**
 * @param {readonly Iterable<Node3d>[]} layers  the elements of each layer, the one drawn last first
 * @param {Seen} seen
 * @param {number} px @param {number} py  the pointer, in pixels from the view's top left
 * @returns {string | null}
 */
export function pickedAt(layers, { matrix, inverse, W, H, clip }, px, py) {
  /** @param {number} x @param {number} y @param {number} z @returns {[number, number, number, number]} pixels across and down, how deep, and what is behind the eye at 0 or less */
  const screen = (x, y, z) => { const [a, b, c, w] = through(matrix, x, y, z); return [(a / w + 1) / 2 * W, (1 - b / w) / 2 * H, c / w, w]; };
  const shown = (/** @type {number} */ x, /** @type {number} */ y) => !clip || (x >= clip[0] && x <= clip[2] && y >= clip[1] && y <= clip[3]);
  // the ray, from the near end of the view to the far one, in the stack's own coordinates
  const [from, to] = [-1, 1].map((d) => { const [x, y, z, w] = through(inverse, px / W * 2 - 1, 1 - py / H * 2, d); return [x / w, y / w, z / w]; });
  const [dx, dy, dz] = to.map((v, k) => v - from[k]);

  // whether an element may lie within reach of the pointer, by its box alone
  /** @param {Float32Array} at @param {number} reach */
  function near(at, reach) {
    const box = boxOf(at);
    let left = Infinity, top = Infinity, right = -Infinity, bottom = -Infinity;
    for (let k = 0; k < 8; k++) {
      const [x, y, , w] = screen(box[k & 1 ? 3 : 0], box[k & 2 ? 4 : 1], box[k & 4 ? 5 : 2]);
      if (w <= 0) return true;
      if (x < left) left = x; if (x > right) right = x; if (y < top) top = y; if (y > bottom) bottom = y;
    }
    return px >= left - reach && px <= right + reach && py >= top - reach && py <= bottom + reach;
  }
  // how deep the ray first meets the element's triangles, from either side; Infinity where it misses them
  /** @param {Float32Array} at @param {Uint16Array | Uint32Array} by */
  function surface(at, by) {
    let first = Infinity;
    for (let k = 0; k < by.length; k += 3) {
      const a = 3 * by[k], b = 3 * by[k + 1], c = 3 * by[k + 2], ax = at[a], ay = at[a + 1], az = at[a + 2];
      const ux = at[b] - ax, uy = at[b + 1] - ay, uz = at[b + 2] - az, vx = at[c] - ax, vy = at[c + 1] - ay, vz = at[c + 2] - az;
      const hx = dy * vz - dz * vy, hy = dz * vx - dx * vz, hz = dx * vy - dy * vx, det = ux * hx + uy * hy + uz * hz;
      if (det === 0) continue;
      const sx = from[0] - ax, sy = from[1] - ay, sz = from[2] - az, u = (sx * hx + sy * hy + sz * hz) / det;
      if (u < 0 || u > 1) continue;
      const qx = sy * uz - sz * uy, qy = sz * ux - sx * uz, qz = sx * uy - sy * ux, v = (dx * qx + dy * qy + dz * qz) / det;
      if (v < 0 || u + v > 1) continue;
      const t = (vx * qx + vy * qy + vz * qz) / det;
      if (t < 0 || t > 1) continue;
      const x = from[0] + t * dx, y = from[1] + t * dy;
      if (shown(x, y)) first = Math.min(first, screen(x, y, from[2] + t * dz)[2]);
    }
    return first;
  }
  /** @param {Float32Array} at */
  function lines(at) {
    let first = Infinity;
    for (let k = 0; k < at.length; k += 6) {
      const [ax, ay, , aw] = screen(at[k], at[k + 1], at[k + 2]), [bx, by, , bw] = screen(at[k + 3], at[k + 4], at[k + 5]);
      if (aw <= 0 || bw <= 0) continue;
      const lx = bx - ax, ly = by - ay, long = lx * lx + ly * ly, s = long ? Math.min(Math.max(((px - ax) * lx + (py - ay) * ly) / long, 0), 1) : 0;
      if (Math.hypot(ax + s * lx - px, ay + s * ly - py) > LINE_REACH) continue;
      // that far along on the screen is less far, or further, along the line itself, as it runs from the eye or to it
      const r = s * aw / (s * aw + (1 - s) * bw), x = at[k] + r * (at[k + 3] - at[k]), y = at[k + 1] + r * (at[k + 4] - at[k + 1]);
      if (shown(x, y)) first = Math.min(first, screen(x, y, at[k + 2] + r * (at[k + 5] - at[k + 2]))[2]);
    }
    return first;
  }

  for (const layer of layers) {
    /** @type {string | null} */
    let point = null;
    /** @type {string | null} */
    let other = null;
    let closest = Infinity, first = Infinity;
    for (const { name, pick, size, mode, positions: at, indices } of layer) {
      const reach = Math.max((size ?? 0) / 2, POINT_REACH);
      if (name === null || !pick || !near(at, mode === "points" ? reach : mode === "lines" ? LINE_REACH : 0)) continue;
      if (mode === "points") for (let k = 0; k < at.length; k += 3) {
        const [x, y, , w] = screen(at[k], at[k + 1], at[k + 2]), far = Math.hypot(x - px, y - py);
        if (w > 0 && shown(at[k], at[k + 1]) && far <= reach && far < closest) { closest = far; point = name; }
      } else {
        const deep = mode === "lines" ? lines(at) : surface(at, /** @type {Uint16Array} */ (indices));
        if (deep < first) { first = deep; other = name; }
      }
    }
    if (point ?? other) return point ?? other;
  }
  return null;
}
