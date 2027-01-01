// The BBB Leakage study's maps as the page draws them: the four [Y, X] counts a run gives beside its fragments (the
// planes where each column is in E, in V, IgG-positive inside V, and IgG-positive outside it), out of the bytes they
// came with, and three of them as masks over the image: IgG outside V, IgG inside V and V's edge, each in its own colour.

/**
 * @typedef {{$bytes: number[], dtype: string, shape: number[]}} MetaArray
 * @typedef {{e_planes?: MetaArray, v_planes?: MetaArray, g_inside?: MetaArray, g_outside?: MetaArray}} MapsMeta
 * @typedef {{e: Uint8Array, v: Uint8Array, inside: Uint8Array, outside: Uint8Array, W: number, H: number}} Maps
 * @typedef {{w: number, h: number, bytes: Uint8Array, palette: {colour: string, alpha: number}[]}} Mask
 * @typedef {{outside: Mask, inside: Mask, vessels: Mask}} Masks
 */

// the colours, none the image's own (its CD31 green and IgG red; DAPI is hidden): on the first stack's brightest 5% of
// pixels as shown, magenta's median cosine similarity in RGB is 0.09, blue's 0, white's 0.65 (req/bbb/truth/marks)
export const COLOURS = Object.freeze({ vessels: [255, 255, 255, 150], inside: [70, 120, 255, 150], outside: [255, 0, 255, 170] });

/** @param {Uint8Array | null} bytes @param {MetaArray | undefined} a */
const arrayOf = (bytes, a) => {
  if (!a?.$bytes || !bytes || a.dtype !== "uint8" || a.shape?.length !== 2) return null;
  const [o, n] = a.$bytes;
  return new Uint8Array(bytes.slice(o, o + n));
};

// the maps out of a run's answer, null where one is missing
/** @param {MapsMeta | null | undefined} meta @param {Uint8Array | null} bytes @returns {Maps | null} */
export function mapsOf(meta, bytes) {
  const e = arrayOf(bytes, meta?.e_planes), v = arrayOf(bytes, meta?.v_planes), inside = arrayOf(bytes, meta?.g_inside), outside = arrayOf(bytes, meta?.g_outside);
  if (!e || !v || !inside || !outside) return null;
  const [H, W] = /** @type {MetaArray} */ (meta?.v_planes).shape;
  return [e, v, inside, outside].every((m) => m.length === W * H) ? { e, v, inside, outside, W, H } : null;
}

// The masks, in the order they lie, each over the one before: IgG outside V, IgG inside V, V's edge (a pixel in V beside
// one out of it). The IgG maps count planes, and a projection sums sparse voxels over every plane into a carpet the 3D
// mask does not hold, so a column is as opaque as the square root of its count's share of the map's highest, so a thin
// profile still shows
/** @param {Maps} m @returns {Masks} */
export function masksOf(m) {
  const { W, H } = m;
  /** @param {readonly number[]} c */
  const hex = (c) => "#" + c.slice(0, 3).map((v) => v.toString(16).padStart(2, "0")).join("");
  /** @param {"inside" | "outside"} k @returns {Mask} */
  const igg = (k) => {
    const most = m[k].reduce((t, n) => (n > t ? n : t), 1), [, , , alpha] = COLOURS[k];
    return { w: W, h: H, bytes: m[k].map((n) => Math.round(alpha * Math.sqrt(n / most))),
      palette: Array.from({ length: alpha }, (_, a) => ({ colour: hex(COLOURS[k]), alpha: (a + 1) / 255 })) };
  };
  const inV = /** @param {number} x @param {number} y */ (x, y) => x < 0 || y < 0 || x >= W || y >= H || m.v[y * W + x] > 0;
  const edge = new Uint8Array(W * H);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    if (m.v[y * W + x] && (!inV(x - 1, y) || !inV(x + 1, y) || !inV(x, y - 1) || !inV(x, y + 1))) edge[y * W + x] = 1;
  }
  return { outside: igg("outside"), inside: igg("inside"), vessels: { w: W, h: H, bytes: edge, palette: [{ colour: hex(COLOURS.vessels), alpha: COLOURS.vessels[3] / 255 }] } };
}
