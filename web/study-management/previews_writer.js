// Making a folder's RaunTruth-previews.tiff in the browser (req/shell/data/update-previews, req/shell/drive/previews): from the
// image as the viewer opens it, its channels in the study's order and each already 8-bit on the viewer's own scale, so
// the study's channel settings draw a preview as they draw the image. A flat image is one 8-bit page per channel; a
// stack a mini-volume, one 8-bit page per slice and channel. Pages are deflate-compressed with the horizontal
// predictor, the index the first page's description.
"use strict";
/** @import { ShownImage } from "../formats/image_open.js" */
/** @import { FlatPreview, StackPreview, PreviewIndex, PreviewPage, PreviewEntry } from "../storage/previews.js" */
import { VERSION } from "../storage/previews.js";

/**
 * What the index says of an image's previews beyond its name, its SHA-256 and where its pages are
 * @typedef {Omit<FlatPreview, "name" | "sha256" | "page" | "pages"> | Omit<StackPreview, "name" | "sha256" | "page" | "pages">} PreviewMeta
 */
/**
 * One image's previews: what the index says of them, and their pages
 * @typedef {{ meta: PreviewMeta, pages: PreviewPage[] }} MadePreview
 */
/**
 * A plane shrunk, and its size
 * @typedef {{ a: Float32Array, W: number, H: number }} Shrunk
 */

// the largest side of a flat image's page, of a stack's, and a stack's most slices
export const FLAT = 256, VOL = 96, SLICES = 24;

// a plane at most `side` pixels a side, each pixel the mean of the source area it covers
/**
 * @param {ArrayLike<number>} a
 * @param {number} W
 * @param {number} H
 * @param {number} side
 * @returns {Shrunk}
 */
export function shrink(a, W, H, side) {
  const k = side / Math.max(W, H);
  if (k >= 1) return { a: Float32Array.from(a), W, H };
  const w = Math.max(1, Math.round(W * k)), h = Math.max(1, Math.round(H * k));
  // each output column's [first source column, weights over it]
  /** @param {number} n @param {number} m */
  const spans = (n, m) => Array.from({ length: m }, /** @returns {[number, number[], number]} */ (_, i) => {
    const x0 = (i * n) / m, x1 = ((i + 1) * n) / m, first = Math.floor(x0), /** @type {number[]} */ ws = [];
    for (let x = first; x < Math.min(n, Math.ceil(x1)); x++) ws.push(Math.min(x + 1, x1) - Math.max(x, x0));
    return [first, ws, x1 - x0];
  });
  const sx = spans(W, w), sy = spans(H, h), rows = new Float64Array(w * H), out = new Float32Array(w * h);
  for (let y = 0; y < H; y++) for (let i = 0; i < w; i++) {
    const [f, ws, total] = sx[i];
    let s = 0; for (let j = 0; j < ws.length; j++) s += a[y * W + f + j] * ws[j];
    rows[y * w + i] = s / total;
  }
  for (let o = 0; o < h; o++) {
    const [f, ws, total] = sy[o];
    for (let i = 0; i < w; i++) { let s = 0; for (let j = 0; j < ws.length; j++) s += rows[(f + j) * w + i] * ws[j]; out[o * w + i] = s / total; }
  }
  return { a: out, W: w, H: h };
}

// a shrunk plane as 8-bit, rounded
/** @param {Shrunk} p @returns {PreviewPage} */
const page = (p) => ({ W: p.W, H: p.H, spp: 1, data: Uint8Array.from(p.a, (v) => Math.round(v)) });

// {meta, pages: [{W, H, spp, data}]} of one image, im as openImage gives it, its channels put in the study's order
/**
 * @param {ShownImage} im
 * @returns {MadePreview}
 */
export function makePreview(im) {
  const { W, H, Z } = im, C = im.channels.length, n = W * H, said = im.channels.map(({ name, colour }) => ({ ...(name ? { name } : {}), ...(colour ? { colour } : {}) }));
  if (Z === 1) return { meta: { kind: "flat", channels: C, said }, pages: Array.from({ length: C }, (_, c) => page(shrink(im.planes.subarray(c * n, (c + 1) * n), W, H, FLAT))) };
  // slices grouped evenly into at most SLICES (the first groups one larger), each group's brightest kept
  const vol = /** @type {Uint8Array} */ (im.volume), g = Math.min(Z, SLICES), /** @type {[number, number][]} */ groups = [];
  for (let k = 0, z = 0; k < g; k++) { const size = Math.floor(Z / g) + (k < Z % g ? 1 : 0); groups.push([z, z + size]); z += size; }
  const /** @type {PreviewPage[]} */ pages = [], top = new Uint8Array(n);
  let w = 0, h = 0;
  for (const [z0, z1] of groups) for (let c = 0; c < C; c++) {
    top.set(vol.subarray((c * Z + z0) * n, (c * Z + z0 + 1) * n));
    for (let z = z0 + 1; z < z1; z++) { const p = vol.subarray((c * Z + z) * n, (c * Z + z + 1) * n); for (let i = 0; i < n; i++) if (p[i] > top[i]) top[i] = p[i]; }
    const made = page(shrink(top, W, H, VOL));
    pages.push(made); w = made.W; h = made.H;
  }
  // the source's pixel width in µm (null when the file does not say) and its width in pixels, for the preview's depth
  /** @type {Omit<StackPreview, "name" | "sha256" | "page" | "pages">} */
  const meta = { kind: "stack", channels: C, said, slices: Z, volume: [g, C, h, w], width: W, um: im.um };
  if (im.spacing) meta.spacing = im.spacing;
  return { meta, pages };
}

// zlib-compressed bytes
/** @param {Uint8Array<ArrayBuffer>} bytes */
async function deflate(bytes) {
  return new Uint8Array(await new Response(new Blob([bytes]).stream().pipeThrough(new CompressionStream("deflate"))).arrayBuffer());
}

// the file's bytes: index {version, images}, pages [{W, H, spp, data}] in the index's order
/**
 * @param {PreviewIndex} index
 * @param {PreviewPage[]} pages
 * @returns {Promise<Uint8Array<ArrayBuffer>>}
 */
export async function writePreviews(index, pages) {
  const desc = new TextEncoder().encode(JSON.stringify(index) + "\0");
  const strips = await Promise.all(pages.map(({ W, H, spp, data }) => {
    const d = Uint8Array.from(data);
    for (let y = 0; y < H; y++) for (let i = (y + 1) * W * spp - 1; i >= y * W * spp + spp; i--) d[i] = (d[i] - d[i - spp]) & 255;
    return deflate(d);
  }));
  // [tag, type, values]: 3 SHORT, 4 LONG, 2 ASCII (bytes)
  /** @type {(p: PreviewPage, k: number, at: number) => [tag: number, type: number, values: number[] | Uint8Array][]} */
  const tags = (p, k, at) => [[256, 4, [p.W]], [257, 4, [p.H]], [258, 3, Array(p.spp).fill(8)], [259, 3, [8]], [262, 3, [p.spp === 3 ? 2 : 1]],
    ...(k === 0 ? /** @type {[number, number, Uint8Array][]} */ ([[270, 2, desc]]) : []), [273, 4, [at]], [277, 3, [p.spp]], [278, 4, [p.H]], [279, 4, [strips[k].length]], [284, 3, [1]], [317, 3, [2]]];
  const size = (/** @type {number} */ type, /** @type {number[] | Uint8Array} */ v) => (type === 2 ? v.length : v.length * (type === 3 ? 2 : 4));
  let total = 8;
  const at = strips.map((s) => { const a = total; total += s.length + (s.length & 1); return a; });
  const ifdAt = pages.map((p, k) => {
    const a = total, e = tags(p, k, at[k]);
    total += 2 + 12 * e.length + 4 + e.reduce((n, [, t, v]) => n + (size(t, v) > 4 ? (size(t, v) + 1) & ~1 : 0), 0);
    return a;
  });
  const out = new Uint8Array(total), v = new DataView(out.buffer);
  out[0] = out[1] = 0x49; v.setUint16(2, 42, true); v.setUint32(4, ifdAt[0] || 0, true);
  strips.forEach((s, k) => out.set(s, at[k]));
  pages.forEach((p, k) => {
    const e = tags(p, k, at[k]), start = ifdAt[k];
    let extra = start + 2 + 12 * e.length + 4;
    v.setUint16(start, e.length, true);
    e.forEach(([tag, type, vals], j) => {
      const o = start + 2 + 12 * j, n = size(type, vals), where = n > 4 ? extra : o + 8;
      v.setUint16(o, tag, true); v.setUint16(o + 2, type, true); v.setUint32(o + 4, vals.length, true);
      if (n > 4) { v.setUint32(o + 8, extra, true); extra += (n + 1) & ~1; }
      if (type === 2) out.set(vals, where);
      else vals.forEach((x, i) => (type === 3 ? v.setUint16(where + 2 * i, x, true) : v.setUint32(where + 4 * i, x, true)));
    });
    v.setUint32(start + 2 + 12 * e.length, k + 1 < pages.length ? ifdAt[k + 1] : 0, true);
  });
  return out;
}

// The new file's bytes from the previews still valid in the old one (kept: [{entry, pages}], read with
// readPreviews' pages) and the ones just made (made: [{name, sha256, meta, pages}]), sorted by name
/**
 * @param {{ entry: PreviewEntry, pages: PreviewPage[] }[]} kept
 * @param {(MadePreview & { name: string, sha256: string })[]} made
 * @returns {Promise<Uint8Array<ArrayBuffer>>}
 */
export async function buildPreviews(kept, made) {
  const all = [...kept.map(({ entry, pages }) => {
    const { name, sha256, page, pages: n, ...meta } = entry;
    return { name, sha256, meta, pages };
  }), ...made].sort((a, b) => (a.name < b.name ? -1 : a.name > b.name ? 1 : 0));
  const /** @type {PreviewIndex} */ index = { version: VERSION, images: [] }, /** @type {PreviewPage[]} */ pages = [];
  for (const im of all) {
    index.images.push({ name: im.name, sha256: im.sha256, page: pages.length, pages: im.pages.length, ...im.meta });
    pages.push(...im.pages);
  }
  return writePreviews(index, pages);
}
