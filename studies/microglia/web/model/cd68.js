// CD68 inside and outside the microglia over the summary's region (docs/research/cd68.md). The finder hands the page the plane's
// CD68 puncta (signal: each pixel's CD68 over its background on a punctum, 0 off one) and its Iba1 foreground; the
// cells' outlines are the model's as the tagger left them. Every pixel of the region falls in one of four places: a
// cell (M), the 1 µm band around the cells (B), Iba1 no cell holds (U, fragments with no nucleus in the plane) and the
// rest (O). Page-free.

// [scale] the band around the cells where a punctum may sit on a cell blurred past its outline, in µm
export const BAND_UM = 1;

/** @import { Outline } from "./masks.js" */
/** @typedef {"M" | "B" | "U" | "O"} Place */

// cells: [{x0, y0, w, h, on}] open outlines; signal: Uint16Array W * H; iba1: Uint8Array W * H; region: Uint8Array W * H,
// 1 inside the summary's region, or null for the whole image. Returns, per place, its area (px), its CD68 area (px) and
// its CD68 summed, and the headline numbers: null where they divide by nothing.
/**
 * @param {{cells: readonly Outline[], signal: Uint8Array | Uint16Array, iba1: Uint8Array | Uint16Array, W: number, H: number, region?: Uint8Array | null, um: number}} args
 * @returns {{places: {[place: string]: {area: number, cd68: number, sum: number}}, inside: number | null, insideWithBand: number | null,
 *   insideByIntensity: number | null, ratio: number | null, densityIn: number | null, densityOut: number | null, enrichment: number | null}}
 */
export function tally({ cells, signal, iba1, W, H, region = null, um }) {
  const place = new Uint8Array(W * H);
  for (const o of cells) for (let y = 0; y < o.h; y++) for (let x = 0; x < o.w; x++) {
    const X = o.x0 + x, Y = o.y0 + y;
    if (o.on[y * o.w + x] && X >= 0 && Y >= 0 && X < W && Y < H) place[Y * W + X] = 1;
  }
  // the band: within BAND_UM of a cell, on no cell (a square reach, one pass across and one down)
  const r = Math.max(1, Math.round(BAND_UM / um)), near = new Uint8Array(W * H), rows = new Uint8Array(W * H);
  for (let y = 0; y < H; y++) { let last = -1e9; for (let x = 0; x < W; x++) { if (place[y * W + x] === 1) last = x; if (x - last <= r) rows[y * W + x] = 1; } last = 1e9; for (let x = W - 1; x >= 0; x--) { if (place[y * W + x] === 1) last = x; if (last - x <= r) rows[y * W + x] = 1; } }
  for (let x = 0; x < W; x++) { let last = -1e9; for (let y = 0; y < H; y++) { if (rows[y * W + x]) last = y; if (y - last <= r) near[y * W + x] = 1; } last = 1e9; for (let y = H - 1; y >= 0; y--) { if (rows[y * W + x]) last = y; if (last - y <= r) near[y * W + x] = 1; } }
  /** @type {Record<Place, [area: number, cd68: number, sum: number]>} */
  const t = { M: [0, 0, 0], B: [0, 0, 0], U: [0, 0, 0], O: [0, 0, 0] };
  for (let i = 0; i < W * H; i++) {
    if (region && !region[i]) continue;
    const k = place[i] ? "M" : near[i] ? "B" : iba1[i] ? "U" : "O", s = signal[i], row = t[k];
    row[0]++;
    if (s) { row[1]++; row[2] += s; }
  }
  const a2 = um * um, A = /** @param {Place} k */ (k) => t[k][1], all = A("M") + A("B") + A("U") + A("O");
  /** @param {number} p @param {number} q */
  const ratio = (p, q) => (q ? p / q : null);
  const dIn = ratio(A("M"), t.M[0]), dOut = ratio(A("O"), t.O[0]);
  return {
    places: Object.fromEntries(Object.entries(t).map(([k, [area, cd, sum]]) => [k, { area: area * a2, cd68: cd * a2, sum }])),
    // the share of the region's CD68 in the cells, by area and by intensity, and with the band counted in
    inside: ratio(A("M"), all),
    insideWithBand: ratio(A("M") + A("B"), all),
    insideByIntensity: ratio(t.M[2], t.M[2] + t.B[2] + t.U[2] + t.O[2]),
    // CD68 area inside the cells over CD68 area outside them, everything not a cell outside
    ratio: ratio(A("M"), A("B") + A("U") + A("O")),
    // how much denser CD68 is in the cells than in the tissue no cell or Iba1 holds
    densityIn: dIn, densityOut: dOut, enrichment: dIn != null && dOut ? dIn / dOut : null,
  };
}
