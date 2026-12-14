// The BBB Leakage study's maps as the page draws them: the four [Y, X] counts a run gives beside its fragments (the
// planes where each column is in E, in V, IgG-positive inside V, and IgG-positive outside it), out of the bytes they
// came with, and painted as one RGBA picture over the image: V's edge, IgG inside V and IgG outside it, each in its own
// colour and each on or off.

/**
 * @typedef {{$bytes: number[], dtype: string, shape: number[]}} MetaArray
 * @typedef {{e_planes?: MetaArray, v_planes?: MetaArray, g_inside?: MetaArray, g_outside?: MetaArray}} MapsMeta
 * @typedef {{e: Uint8Array, v: Uint8Array, inside: Uint8Array, outside: Uint8Array, W: number, H: number}} Maps
 * @typedef {{vessels: boolean, inside: boolean, outside: boolean}} MapsLook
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

// the picture: IgG outside V, IgG inside V, then V's edge (a pixel in V beside one out of it) over both. The IgG maps
// count planes, and a projection sums sparse voxels over every plane into a carpet the 3D mask does not hold, so a
// column is as opaque as the square root of its count's share of the map's highest, so a thin profile still shows
/** @param {Maps} m @param {MapsLook} look @returns {Uint8ClampedArray<ArrayBuffer>} */
export function paint(m, look) {
  const { W, H } = m, out = new Uint8ClampedArray(W * H * 4);
  /** @param {number} i @param {readonly number[]} c */
  const put = (i, c) => { out.set(c, i * 4); };
  /** @param {Uint8Array} a */
  const top = (a) => a.reduce((t, n) => (n > t ? n : t), 1);
  const most = { inside: top(m.inside), outside: top(m.outside) };
  /** @param {number} i @param {"inside" | "outside"} k */
  const igg = (i, k) => put(i, [...COLOURS[k].slice(0, 3), Math.round(COLOURS[k][3] * Math.sqrt(m[k][i] / most[k]))]);
  const inV = /** @param {number} x @param {number} y */ (x, y) => x < 0 || y < 0 || x >= W || y >= H || m.v[y * W + x] > 0;
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const i = y * W + x;
    if (look.outside && m.outside[i]) igg(i, "outside");
    if (look.inside && m.inside[i]) igg(i, "inside");
    if (look.vessels && m.v[i] && (!inV(x - 1, y) || !inV(x + 1, y) || !inV(x, y - 1) || !inV(x, y + 1))) put(i, COLOURS.vessels);
  }
  return out;
}
