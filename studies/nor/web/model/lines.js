// The NoR Finder's measuring lines as the tagger drags them on a card's crop: where they go, and what of them a drop
// records.
/** @import { LineKey, Lines, Point, Segment } from "./gt_actions.js" */
/** @typedef {readonly number[]} Vec */

// The measuring lines after a handle (line k, end j) is dragged to P. The two green ends and the two red
// ends stay on one straight axis, in order and at least a pixel apart. A red end only slides along it. A
// green end turns the axis, through P, about the other green end, and every other point keeps its
// distance from that end.
// A width end sets where along the axis the width is measured and, mirrored across the axis, how wide.
/** @param {Lines} L @param {LineKey} k @param {number} j @param {Point} P @returns {Lines} */
export function dragLines(L, k, j, P) {
  const /** @type {(a: Vec, b: Vec) => Point} */ sub = (a, b) => [a[0] - b[0], a[1] - b[1]], /** @type {(a: Vec, b: Vec) => number} */ dot = (a, b) => a[0] * b[0] + a[1] * b[1];
  const /** @type {(o: Vec, u: Vec, s: number) => Point} */ at = (o, u, s) => [o[0] + s * u[0], o[1] + s * u[1]], /** @type {(a: Vec) => Point} */ unit = (a) => { const n = Math.hypot(...a) || 1; return [a[0] / n, a[1] / n]; };
  /** @type {(segment: readonly Vec[]) => Point} */
  const mid = ([a, b]) => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
  const [A, B] = L.length, u = unit(sub(B, A)), n = [-u[1], u[0]], len = Math.hypot(...sub(B, A));
  const wc = mid(L.width), hw = Math.hypot(...sub(L.width[1], L.width[0])) / 2, side = Math.sign(dot(sub(L.width[0], wc), n)) || 1;
  if (k === "width") {
    const s = Math.max(0, Math.min(len, dot(sub(P, A), u))), off = dot(sub(P, A), n), c = at(A, u, s);
    const w = Math.max(0.5, Math.abs(off)), sg = Math.sign(off) || 1, /** @type {Segment} */ out = [at(c, n, sg * w), at(c, n, -sg * w)];
    return { ...L, width: j === 0 ? out : [out[1], out[0]] };
  }
  // the turning end, and the distance of each point from it along the axis
  const piv = k === "length" ? 1 - j : dot(sub(L.red[j], A), u) < len / 2 ? 1 : 0;
  const O = L.length[piv], v = unit(sub(L.length[1 - piv], O)), /** @type {(p: Vec) => number} */ d = (p) => dot(sub(p, O), v);
  const pts = /** @type {["length" | "red", number, number][]} */ ([["length", 1 - piv, len], ["red", 0, d(L.red[0])], ["red", 1, d(L.red[1])]]).sort((a, b) => a[2] - b[2]);
  const me = pts.findIndex(([kk, jj]) => kk === k && jj === j);
  const lo = me > 0 ? pts[me - 1][2] + 1 : 1, hi = me < pts.length - 1 ? pts[me + 1][2] - 1 : Infinity;
  const nv = k === "red" ? v : unit(sub(P, O)), /** @type {Point} */ nn = [-nv[1] * Math.sign(dot(n, [-v[1], v[0]])), nv[0] * Math.sign(dot(n, [-v[1], v[0]]))];
  pts[me][2] = Math.max(lo, Math.min(hi, k === "red" ? d(P) : Math.hypot(...sub(P, O))));
  /** @type {Pick<Lines, "length" | "red">} */
  const out = { length: [[...A], [...B]], red: [[...L.red[0]], [...L.red[1]]] };
  for (const [kk, jj, s] of pts) out[kk][jj] = at(O, nv, s);
  out.length[piv] = [...O];
  const far = /** @type {["length" | "red", number, number]} */ (pts.find(([kk]) => kk === "length"))[2], ws = Math.max(0, Math.min(far, d(wc))), c = at(O, nv, ws);
  return { ...L, ...out, width: [at(c, nn, side * hw), at(c, nn, -side * hw)] };
}

// the lines of L that moved from `from`, each to the hundredth of a pixel, as a set-lines action carries them; {} for none
/** @param {Lines} from @param {Lines} L @returns {Partial<Lines>} */
export function movedLines(from, L) {
  const /** @type {(seg: readonly Vec[]) => number[][]} */ r2 = (seg) => seg.map((p) => p.map((v) => Math.round(v * 100) / 100)), /** @type {{ [k: string]: number[][] }} */ moved = {};
  for (const k of /** @type {LineKey[]} */ (["length", "red", "width"])) if (JSON.stringify(r2(L[k])) !== JSON.stringify(r2(from[k]))) moved[k] = r2(L[k]);
  return /** @type {Partial<Lines>} */ (moved);
}
