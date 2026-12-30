// The NoR Finder's channel display (req/shell/study/parts): the file's channels in the study's order.
/** @import { OpenedImage } from "../../../../web/study/study_contract.js" */

// channels.blob_area over the first rows of a channel: the mean size of the pieces its brightest 3% make
// after a sigma-2 blur, large for nuclei
/** @param {ArrayLike<number>} v @param {number} W @param {number} H */
function blobArea(v, W, H) {
  const R = 6, k = Array.from({ length: 2 * R + 1 }, (_, i) => Math.exp(-((i - R) ** 2) / 8));
  const s = k.reduce((a, b) => a + b), /** @type {(i: number, n: number) => number} */ mirror = (i, n) => (i < 0 ? -i - 1 : i >= n ? 2 * n - i - 1 : i);
  const a = new Float32Array(W * H), b = new Float32Array(W * H);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    let t = 0; for (let i = -R; i <= R; i++) t += k[i + R] * v[y * W + mirror(x + i, W)]; a[y * W + x] = t / s;
  }
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    let t = 0; for (let i = -R; i <= R; i++) t += k[i + R] * a[mirror(y + i, H) * W + x]; b[y * W + x] = t / s;
  }
  const sorted = Float32Array.from(b).sort(), q = 0.97 * (sorted.length - 1), lo = Math.floor(q);
  const thr = sorted[lo] + (sorted[Math.min(lo + 1, sorted.length - 1)] - sorted[lo]) * (q - lo);
  const seen = new Uint8Array(W * H), /** @type {number[]} */ stack = [];
  let on = 0, pieces = 0;
  for (let p = 0; p < W * H; p++) {
    if (b[p] <= thr || seen[p]) continue;
    pieces++; seen[p] = 1; stack.push(p);
    while (stack.length) {
      const c = /** @type {number} */ (stack.pop()), x = c % W; on++;
      for (const d of [x > 0 ? c - 1 : -1, x < W - 1 ? c + 1 : -1, c - W, c + W])
        if (d >= 0 && d < W * H && !seen[d] && b[d] > thr) { seen[d] = 1; stack.push(d); }
    }
  }
  return on / Math.max(pieces, 1);
}

// the file's channels in the study's order, Nav, Caspr, DAPI (data/README.md): Caspr the one the file displays
// green, DAPI the other with the larger blobs, Nav the rest; none for a file not shaped so
/** @param {OpenedImage} im @returns {number[]} */
export function order(im) {
  if (im.channels.length !== 3) return [];
  const green = im.channels.map((c) => { const v = [1, 3, 5].map((i) => parseInt((c.colour || "#000000").slice(i, i + 2), 16)); return v.indexOf(Math.max(...v)) === 1 && Math.max(...v) > 0; });
  if (green.filter(Boolean).length !== 1) return [];
  const caspr = green.indexOf(true), others = [0, 1, 2].filter((k) => k !== caspr);
  const n = Math.ceil(im.H / 3), /** @type {(k: number) => number} */ area = (k) => blobArea(Float32Array.from(im.raw[k][0].subarray(0, im.W * n)), im.W, n);
  const [a, b] = others.map(area), dapi = a >= b ? others[0] : others[1], nav = a >= b ? others[1] : others[0];
  return [nav, caspr, dapi];
}

export function mount() { return { order }; }
