// A remote folder's RaunTruth-previews.tiff (req/shell/drive/previews), its TIFFs' previews: its index, the first page's description, and its
// pages, each deflate-compressed with the horizontal predictor, one 8-bit page per channel on the viewer's own scale; a
// flat image's preview is a colour picture of its pages, a stack's a mini-volume drawn by drawVolume, both drawn with
// the study's channel settings.
"use strict";
import { work } from "../base/pending.js";
import { drawVolume, depthOf, TURN } from "../formats/stack.js";
import { previewedHere } from "../formats/accepts.js";
import { resolve, ramp } from "../formats/channels.js";
import { PALETTES, depthPalettes } from "../formats/depth_palettes.js";
import { PREVIEWS } from "./study_root.js";

export { PREVIEWS };
/** @import { Volume } from "../formats/stack.js" */
/** @import { FileChannel, StudyChannel } from "../formats/channels.js" */

// the version of the file this page writes and reads; an older file's previews are stale
export const VERSION = 2;

/**
 * One image's entry in a previews file's index: its pages in the file, and what its preview needs to be drawn
 * One image's entry in a previews file's index: its pages in the file, its channels and what the file says of each
 * @typedef {{ name: string, sha256: string, page: number, pages: number, channels: number, said: FileChannel[] }} PreviewPages
 */
/** @typedef {PreviewPages & { kind: "flat" }} FlatPreview */
/**
 * volume: [slices, channels, height, width] of the mini-volume; width: the image's own, in pixels
 * @typedef {PreviewPages & { kind: "stack", slices: number, volume: [number, number, number, number], width: number, um?: number | null, spacing?: number }} StackPreview
 */
/**
 * @typedef {FlatPreview | StackPreview} PreviewEntry
 * @typedef {{ version?: number, images: PreviewEntry[] }} PreviewIndex
 */
/**
 * A page's pixels, samples interleaved
 * @typedef {{ W: number, H: number, spp: number, data: Uint8Array }} PreviewPage
 */
/** @typedef {{ index: PreviewIndex, entry(name: string, sha: string | null | undefined): PreviewEntry | null, picture(e: PreviewEntry): Promise<string>, pages(e: PreviewEntry): Promise<PreviewPage[]>, volume(e: StackPreview): Promise<Volume> }} Previews */
/** @typedef {() => StudyChannel[] | null | undefined} StudyLook */
// whether a file is a folder's previews file, whatever the letter case of its name
/** @param {string} name */
export const isPreviews = (name) => name.toLowerCase() === PREVIEWS.toLowerCase();

// [red, green, blue] of a flat preview's channel pages (each W × H, 8-bit), drawn as the viewer draws the image:
// each shown channel through its lookup, added together
/**
 * @param {PreviewPage[]} pages
 * @param {{ colour: string, black: number, white: number, shown: boolean }[]} channels
 * @returns {Uint8Array}
 */
export function composite(pages, channels) {
  const { W, H } = pages[0], n = W * H, sum = new Uint16Array(n * 3);
  pages.forEach((p, c) => {
    const ch = channels[c];
    if (!ch?.shown) return;
    const lut = ramp(ch);
    for (let i = 0; i < n; i++) { const v = p.data[i]; for (let j = 0; j < 3; j++) sum[i * 3 + j] += lut[j][v]; }
  });
  return Uint8Array.from(sum, (v) => Math.min(255, v));
}

// {index, entry(name, sha), picture(entry), volume(entry)} from the file's bytes, `spacing` the µm between a stack's
// slices when its entry does not record it, `look` the study's channels as they stand when a preview is drawn; null
// when they are not one
/**
 * @param {ArrayBuffer} buf
 * @param {number | null} [spacing]
 * @param {StudyLook} [look]
 * @returns {Previews | null}
 */
export function readPreviews(buf, spacing = null, look = () => null) {
  const v = new DataView(buf), little = v.getUint16(0) === 0x4949;
  if ((!little && v.getUint16(0) !== 0x4d4d) || v.getUint16(2, little) !== 42) return null;
  /** @type {Record<number, number>} */
  const size = { 1: 1, 2: 1, 3: 2, 4: 4, 16: 8 };
  /** @param {number} e @returns {string | number[]} */
  const values = (e) => {
    const type = v.getUint16(e + 2, little), count = v.getUint32(e + 4, little), one = size[type] || 4;
    const at = count * one <= 4 ? e + 8 : v.getUint32(e + 8, little);
    if (type === 2) return new TextDecoder().decode(new Uint8Array(buf, at, Math.max(0, count - 1)));
    return Array.from({ length: count }, (_, i) => (one === 1 ? v.getUint8(at + i) : one === 2 ? v.getUint16(at + 2 * i, little) : v.getUint32(at + 4 * i, little)));
  };
  /** @type {Record<number, string | number[]>[]} */
  const pages = [];
  for (let ifd = v.getUint32(4, little); ifd; ) {
    const t = /** @type {Record<number, string | number[]>} */ ({}), n = v.getUint16(ifd, little);
    for (let i = 0; i < n; i++) { const e = ifd + 2 + 12 * i; t[v.getUint16(e, little)] = values(e); }
    pages.push(t);
    ifd = v.getUint32(ifd + 2 + 12 * n, little);
  }
  /** @type {PreviewIndex | null} */
  let index;
  try { index = JSON.parse(/** @type {string} */ (pages[0]?.[270])); } catch { return null; }
  if (!index || !Array.isArray(index.images)) return null;

  // a page's pixels, samples interleaved
  const pixels = work.counting("a preview read", /** @returns {Promise<PreviewPage>} */ async (/** @type {number} */ p) => {
    // a page's tags but its description are numbers
    const t = /** @type {Record<number, number[]>} */ (pages[p]), W = t[256][0], H = t[257][0], spp = (t[277] || [1])[0];
    const parts = t[273].map((o, i) => new Uint8Array(buf, o, t[279][i]));
    const strips = await Promise.all(parts.map((s) => ([8, 32946].includes(t[259]?.[0])
      ? new Response(new Blob([s]).stream().pipeThrough(new DecompressionStream("deflate"))).arrayBuffer().then((b) => new Uint8Array(b))
      : s)));
    const out = new Uint8Array(W * H * spp);
    let at = 0;
    for (const s of strips) { out.set(s.subarray(0, out.length - at), at); at += s.length; }
    if ((t[317] || [1])[0] === 2) for (let y = 0; y < H; y++) for (let i = y * W * spp + spp; i < (y + 1) * W * spp; i++) out[i] = (out[i] + out[i - spp]) & 255;
    return { W, H, spp, data: out };
  });
  return {
    index,
    // the TIFF's entry when the file was made, by this page's version of it, from the bytes the store has for it now; a
    // photo has none, the remote store picturing it, whatever an older file holds
    entry: (name, sha) => ((index.version ?? 1) >= VERSION && previewedHere(name) && index.images.find((e) => e.name === name && sha && e.sha256 === sha)) || null,
    // a data URL of a flat image's picture, or of a stack's still
    async picture(e) {
      if (e.kind === "stack") return drawVolume(await this.volume(e), TURN).toDataURL("image/jpeg", 0.85);
      const pages = await this.pages(e), { W, H } = pages[0], rgb = composite(pages, resolve(look(), e.said, e.channels)), cv = document.createElement("canvas");
      cv.width = W; cv.height = H;
      const g = /** @type {CanvasRenderingContext2D} */ (cv.getContext("2d")), im = g.createImageData(W, H);
      for (let i = 0; i < W * H; i++) { for (let j = 0; j < 3; j++) im.data[4 * i + j] = rgb[i * 3 + j]; im.data[4 * i + 3] = 255; }
      g.putImageData(im, 0, 0);
      return cv.toDataURL("image/jpeg", 0.85);
    },
    // an image's pages as they are, to write into a new file: [{W, H, spp, data}]
    pages: (e) => Promise.all(Array.from({ length: e.pages }, (_, i) => pixels(e.page + i))),
    // a stack's mini-volume, as drawVolume takes it, as deep as its slices' spacing makes it: its shown channels, each
    // in its colour, or its depth palette, between its black and white points
    async volume(e) {
      const [Z, C] = e.volume, planes = await Promise.all(Array.from({ length: e.pages }, (_, i) => pixels(e.page + i)));
      const { W, H } = planes[0], vol = Array.from({ length: C }, () => new Float32Array(Z * W * H));
      planes.forEach((p, i) => vol[i % C].set(p.data, Math.floor(i / C) * W * H));
      const channels = resolve(look(), e.said, C), keys = depthPalettes(channels);
      const shown = channels.map((ch, c) => ({ ch, v: vol[c], key: keys[c] })).filter(({ ch }) => ch.shown);
      return { vol: shown.map(({ v }) => v), Z, n: W, m: H, depth: depthOf(e.slices, e.spacing || spacing, e.um, e.width / W),
        colours: shown.map(({ ch }) => [1, 3, 5].map((k) => parseInt(ch.colour.slice(k, k + 2), 16) / 255)),
        windows: shown.map(({ ch }) => /** @type {[number, number]} */ ([ch.black, ch.white])),
        palettes: shown.map(({ key }) => (key ? PALETTES[key].stops : null)) };
    },
  };
}
