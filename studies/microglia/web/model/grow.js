// The map a cell added by a click is outlined from (docs/research/tagging.md): around a cell's soma, how bright the brightest path from the soma to each pixel
// stays at its dimmest, in robust sigmas of the plane's noise over its local background. A cell at level t is then
// every pixel whose path never dips below t, joined to the soma, so a click on a process sets t to that pixel's value
// and pulls it in with what lies between, and t moved up or down grows or shrinks the cell at once. Page-free.

// [scale] how far the map reaches from the soma's centre, the local background's half-width, and how near the soma's
// centre a path starts, in µm (the finder's REACH_UM, BACKGROUND_UM and a soma's core)
export const REACH_UM = 40, BACKGROUND_UM = 15, CORE_UM = 2;

/** @import { Outline } from "./masks.js" */
/** @typedef {{x0: number, y0: number, w: number, h: number, z: Float32Array, sigma: number}} LevelMap */

// plane: the Iba1 plane's pixels (W * H), W, H, at: the soma's centre [x, y], um: µm per pixel. Returns {x0, y0, w, h,
// z: Float32Array, the level reached at each pixel, -Infinity where none}
/** @param {ArrayLike<number>} plane @param {number} W @param {number} H @param {readonly [x: number, y: number]} at @param {number} um @returns {LevelMap} */
export function pathLevels(plane, W, H, [cx, cy], um) {
  const reach = Math.ceil(REACH_UM / um), half = Math.ceil(BACKGROUND_UM / um);
  const x0 = Math.max(0, Math.floor(cx) - reach), y0 = Math.max(0, Math.floor(cy) - reach);
  const x1 = Math.min(W, Math.floor(cx) + reach + 1), y1 = Math.min(H, Math.floor(cy) + reach + 1), w = x1 - x0, h = y1 - y0;
  // the local background: the mean over a square of side 2·half+1, from a summed table over the map and its margin
  const X0 = Math.max(0, x0 - half), Y0 = Math.max(0, y0 - half), X1 = Math.min(W, x1 + half), Y1 = Math.min(H, y1 + half), SW = X1 - X0 + 1;
  const sum = new Float64Array(SW * (Y1 - Y0 + 1));
  for (let y = Y0; y < Y1; y++) for (let x = X0; x < X1; x++) {
    const i = (y - Y0 + 1) * SW + (x - X0 + 1);
    sum[i] = plane[y * W + x] + sum[i - 1] + sum[i - SW] - sum[i - SW - 1];
  }
  const z = new Float32Array(w * h), diff = new Float32Array(w * h);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const gx = x + x0, gy = y + y0;
    const ax = Math.max(X0, gx - half) - X0, bx = Math.min(X1, gx + half + 1) - X0, ay = Math.max(Y0, gy - half) - Y0, by = Math.min(Y1, gy + half + 1) - Y0;
    const mean = (sum[by * SW + bx] - sum[ay * SW + bx] - sum[by * SW + ax] + sum[ay * SW + ax]) / ((bx - ax) * (by - ay));
    // the pixel's own value smoothed over its four neighbours, so a single noisy pixel neither breaks nor bridges a path
    let v = plane[gy * W + gx], n = 1;
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const qx = gx + dx, qy = gy + dy; if (qx >= 0 && qy >= 0 && qx < W && qy < H) { v += plane[qy * W + qx]; n++; } }
    diff[y * w + x] = v / n - mean;
  }
  // the noise: the spread of the pixels at or below their background, mirrored (the bright side is the cells')
  const low = Array.from(diff).filter((v) => v <= 0).map((v) => -v).sort((a, b) => a - b);
  const sigma = Math.max(1e-3, 1.4826 * (low.length ? low[Math.floor(low.length / 2)] : 1));
  for (let i = 0; i < z.length; i++) z[i] = diff[i] / sigma;
  // the brightest path's dimmest level, a flood from the soma's core that always takes the brightest pixel next
  const best = new Float32Array(w * h).fill(-Infinity), core = CORE_UM / um;
  const heap = new Heap(w * h);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    if (Math.hypot(x + x0 + 0.5 - cx, y + y0 + 0.5 - cy) <= core) { const p = y * w + x; best[p] = z[p]; heap.push(p, z[p]); }
  }
  const r2 = reach * reach;
  while (heap.size) {
    const [p, v] = heap.pop();
    if (v < best[p]) continue;
    const px = p % w, py = (p - px) / w;
    for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
      const qx = px + dx, qy = py + dy;
      if ((!dx && !dy) || qx < 0 || qy < 0 || qx >= w || qy >= h) continue;
      const ex = qx + x0 + 0.5 - cx, ey = qy + y0 + 0.5 - cy;
      if (ex * ex + ey * ey > r2) continue;
      const q = qy * w + qx, nv = Math.min(v, z[q]);
      if (nv > best[q]) { best[q] = nv; heap.push(q, nv); }
    }
  }
  return { x0, y0, w, h, z: best, sigma };
}

// the cell at level t: every pixel of the map at or above it, never one taken(x, y) says another cell holds
/** @param {LevelMap} map @param {number} t @param {(x: number, y: number) => boolean} [taken] @returns {Outline} */
export function at(map, t, taken = () => false) {
  const on = new Uint8Array(map.w * map.h);
  for (let y = 0; y < map.h; y++) for (let x = 0; x < map.w; x++) {
    const p = y * map.w + x;
    if (map.z[p] >= t && !taken(x + map.x0, y + map.y0)) on[p] = 1;
  }
  return { x0: map.x0, y0: map.y0, w: map.w, h: map.h, on };
}

// the level a point is reached at, -Infinity off the map
/** @param {LevelMap} map @param {number} x @param {number} y @returns {number} */
export function levelAt(map, x, y) {
  const px = Math.floor(x) - map.x0, py = Math.floor(y) - map.y0;
  return px < 0 || py < 0 || px >= map.w || py >= map.h ? -Infinity : map.z[py * map.w + px];
}

// a binary max-heap of (index, value) pairs on typed arrays
class Heap {
  /** @param {number} n */
  constructor(n) { this.i = new Int32Array(n * 2 + 16); this.v = new Float32Array(n * 2 + 16); this.size = 0; }
  /** @param {number} i @param {number} v */
  push(i, v) {
    if (this.size === this.i.length) { const I = new Int32Array(this.size * 2), V = new Float32Array(this.size * 2); I.set(this.i); V.set(this.v); this.i = I; this.v = V; }
    let k = this.size++;
    while (k > 0) { const up = (k - 1) >> 1; if (this.v[up] >= v) break; this.i[k] = this.i[up]; this.v[k] = this.v[up]; k = up; }
    this.i[k] = i; this.v[k] = v;
  }
  /** @returns {[index: number, value: number]} */
  pop() {
    /** @type {[index: number, value: number]} */
    const top = [this.i[0], this.v[0]], li = this.i[--this.size], lv = this.v[this.size];
    let k = 0;
    for (;;) {
      let c = 2 * k + 1;
      if (c >= this.size) break;
      if (c + 1 < this.size && this.v[c + 1] > this.v[c]) c++;
      if (this.v[c] <= lv) break;
      this.i[k] = this.i[c]; this.v[k] = this.v[c]; k = c;
    }
    this.i[k] = li; this.v[k] = lv;
    return top;
  }
}
