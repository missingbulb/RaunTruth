// Opening an image for the viewers, the same way in every study and with no Python (req/shell/image/open): a TIFF
// read by the page's own TIFF reader, a HEIC (a phone's photo) by libheif, any other image as the browser decodes it. Each channel is shown under the name the file
// gives it and in the colour the file displays it in; its contrast is set once over the whole stack, between its 0.5%
// quantile and its upper one (the study's view.upper, else 99.8%), its black point then lifted where the black-point
// method says (BLACK_POINT), or left as stored where the study's view.stretch is false; a stack comes flattened (each pixel the brightest of every slice) and slice by slice.
// What it gives: {W, H, Z, um, umY, spacing, info, channels: [{name?, colour?}], raw: [per channel, per slice, the
// file's own samples], images: one buffer, the viewers' whole image: planes, the channels' 8-bit flattened planes
// one after another, then volume, every slice of every channel, channel by channel, 8-bit, for a stack (Z > 1);
// planes and volume (null for a flat image) are views into it}.
import { readTiff, fromPlanes, seriesIn } from "./tiff_file.js";
import { fileFields } from "./file_fields.js";
import { omeSays } from "./ome.js";
import { isVsiAlone, pairFiles, readPair } from "./vsi.js";
import { headerUnits } from "./length_units.js";
import { hostLoad, tryAgain } from "./package_host.js";
/** @import { FileChannel } from "./channels.js" */
/** @import { Field, FileFormat } from "./file_fields.js" */
/** @import { ImagePlanes, Rational } from "./tiff_file.js" */
/** @import { VsiImage } from "./vsi.js" */
/**
 * @typedef {Uint8Array | Int8Array | Uint16Array | Int16Array | Uint32Array | Int32Array | Float32Array | Float64Array} Samples
 * @typedef {"quantile" | "triangle" | "background" | "flattened"} BlackPoint
 * @typedef {{ stretch?: boolean, upper?: number, blackPoint?: BlackPoint, details?: Partial<Record<FileFormat | "vsi", string[]>> }} ImageView
 * @typedef {{ um: number | null, umY: number | null, spacing: number | null, info: Field[] }} ImageScale
 * @typedef {ImageScale & { W: number, H: number, Z: number, channels: FileChannel[], raw: Samples[][], images: Uint8Array<ArrayBuffer>, planes: Uint8Array<ArrayBuffer>, volume: Uint8Array<ArrayBuffer> | null }} ShownImage
 * @typedef {ShownImage & { more: Field[] }} OpenedImage
 * @typedef {{ W: number, H: number, rgba: Uint8ClampedArray }} Rgba
 */

const LOWER = 0.005, UPPER = 0.998;
// a robust standard deviation in median absolute deviations, for normal noise, and how many of them a
// background-measured black point stands above the background's median
const SIGMA_PER_MAD = 1.4826, ABOVE = 2.5;
// the share of the flattened image a flattened window leaves black and the share it leaves under full colour
const FLAT_DARK = 0.01, FLAT_LIGHT = 0.987;
// the channels shown at most: each is a plane of the image's size in the page's memory
export const MOST = 8;
/** @type {{ name: string, colour: string }[]} */
const RGB = [{ name: "Red", colour: "#ff0000" }, { name: "Green", colour: "#00ff00" }, { name: "Blue", colour: "#0000ff" }];

// libheif's WebAssembly build, fetched the first time a HEIC is opened
const LIBHEIF = "https://cdn.jsdelivr.net/npm/libheif-js@1.19.8/libheif-wasm/libheif-bundle.mjs";
const HEIF_BRANDS = new Set(["heic", "heix", "hevc", "hevx", "heim", "heis", "hevm", "hevs", "mif1", "msf1"]);
const isHeif = (/** @type {Uint8Array} */ b) => b.length >= 12 && String.fromCharCode(...b.subarray(4, 8)) === "ftyp" && HEIF_BRANDS.has(String.fromCharCode(...b.subarray(8, 12)));
/**
 * @typedef {{
 *   get_width(): number, get_height(): number,
 *   free?: () => void, display(into: { data: Uint8ClampedArray, width: number, height: number },
 *   done: (d: { data: Uint8ClampedArray } | null) => void): void,
 * }} HeifImage
 * @typedef {{ HeifDecoder: new () => { decode(b: Uint8Array): HeifImage[] } }} Libheif
 */
/** @type {Promise<Libheif> | null} */
let libheif = null, heifFailed = 0;

const isTiff = (/** @type {Uint8Array} */ b) => b.length >= 4 && ((b[0] === 0x49 && b[1] === 0x49 && b[2] === 42) || (b[0] === 0x4d && b[1] === 0x4d && b[3] === 42) ||
  (b[0] === 0x49 && b[1] === 0x49 && b[2] === 43) || (b[0] === 0x4d && b[1] === 0x4d && b[3] === 43));

// the image in bytes (an ArrayBuffer or Uint8Array) as the viewers show it; view: the study's study.json view
/**
 * @param {ArrayBuffer | Uint8Array} bytes
 * @param {ImageView} [view]
 * @returns {Promise<OpenedImage>}
 */
export async function openImage(bytes, view = {}) {
  const b = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes);
  if (isVsiAlone(b)) throw new Error("A cellSens .vsi opens only together with its _name_ folder, which holds its pixels.");
  if (isTiff(b)) return withDetails(b, await openTiff(b, view), view);
  if (pairFiles(b)) return withDetails(b, await openVsi(b, view), view, "vsi");
  if (isHeif(b)) return withDetails(b, await openHeif(b, view), view);
  const { W, H, rgba } = await browserPixels(b);
  return withDetails(b, fromPixels(W, H, rgba, view, greyFile(b)), view);
}

// the fields each format pins in the details, by their labels; a study's view.details names its own per format
const PINS = {
  tiff: ["Field", "Pixel", "Depth", "Series", "Microscope", "Objective", "Date", "Slices", "Z-step", "Channels", "Saved by"],
  vsi: ["Field", "Pixel", "Depth", "Microscope", "Objective", "Date", "Slices", "Z-step", "Channels", "Stored", "Saved by"],
  heic: ["Field", "Depth", "Camera", "Taken"], jpeg: ["Field", "Depth", "Camera", "Taken"], png: ["Field", "Depth"], webp: ["Field", "Depth", "Camera", "Taken"], bmp: ["Field", "Depth"], image: ["Field", "Depth"],
};
// the opened image with its details split (req/shell/image/file-info): info, the fields pinned, in the pins' order;
// more, every other field the file carries, in the file's order; as: the format, where the bytes alone do not say it
/**
 * @param {Uint8Array} b
 * @param {ShownImage} im
 * @param {ImageView} [view]
 * @param {"vsi" | null} [as]
 * @returns {Promise<OpenedImage>}
 */
export async function withDetails(b, im, view = {}, as = null) {
  const { format, fields, facts } = as ? { format: as, fields: [], facts: {} } : await fileFields(b);
  /** @type {Field[]} */
  const rows = im.info.map(([k, val]) => [k, k === "Depth" && format !== "tiff" && facts.bits ? val.replace(/^\d+-bit/, `${facts.bits}-bit`) : val]);
  if (format !== "tiff") rows.push(.../** @type {Field[]} */ ([["Camera", facts.camera], ["Taken", facts.taken]].filter(([, val]) => val)));
  /** @type {Field[]} */
  const all = [], seen = /** @type {Map<string, string[]>} */ (new Map());
  // a label the file gives two values is listed for each, the later ones numbered
  for (const [k, val] of [...rows, ...fields]) {
    const said = seen.get(k) || [];
    if (said.includes(val)) continue;
    seen.set(k, [...said, val]); all.push([said.length ? `${k} (${said.length + 1})` : k, val]);
  }
  const pins = view.details?.[format] || PINS[format];
  const info = /** @type {Field[]} */ (pins.map((k) => all.find(([l]) => l === k)).filter(Boolean));
  return { ...im, info, more: all.filter(([k]) => !pins.includes(k)) };
}

/**
 * @param {Uint8Array} b
 * @param {ImageView} view
 */
async function openHeif(b, view) {
  const { W, H, rgba } = await heifPixels(b);
  return fromPixels(W, H, rgba, view, greyFile(b));
}
// a HEIC's primary image, turned as the file says it was held, as RGBA
/**
 * @param {Uint8Array} b
 * @returns {Promise<Rgba>}
 */
async function heifPixels(b) {
  // a load that failed is tried again by the next HEIC opened
  libheif ||= hostLoad("heif", () => import(tryAgain(LIBHEIF, heifFailed))).then((m) => m.default(), (e) => { libheif = null; heifFailed++; throw e; });
  const [im] = new (await libheif).HeifDecoder().decode(b);
  if (!im) throw new Error("This HEIC file holds no image.");
  const W = im.get_width(), H = im.get_height();
  /** @type {Uint8ClampedArray} */
  const rgba = await new Promise((ok, no) => im.display({ data: new Uint8ClampedArray(W * H * 4), width: W, height: H },
    (d) => (d ? ok(d.data) : no(new Error("This HEIC file could not be decoded.")))));
  im.free?.();
  return { W, H, rgba };
}
// any other image as the browser decodes it, RGBA
/**
 * @param {Uint8Array} b
 * @returns {Promise<Rgba>}
 */
async function browserPixels(b) {
  const bitmap = await createImageBitmap(new Blob([/** @type {Uint8Array<ArrayBuffer>} */ (b)])), W = bitmap.width, H = bitmap.height;
  const cv = new OffscreenCanvas(W, H), ctx = /** @type {OffscreenCanvasRenderingContext2D} */ (cv.getContext("2d", { willReadFrequently: true }));
  ctx.drawImage(bitmap, 0, 0);
  const rgba = ctx.getImageData(0, 0, W, H).data;
  bitmap.close?.();
  return { W, H, rgba };
}

// the image in bytes as the TIFF reader gives it, read by the decoder the viewers use for it: a TIFF's own
// planes, a photo's red, green and blue
/**
 * @param {ArrayBuffer | Uint8Array} bytes
 * @returns {Promise<ImagePlanes>}
 */
export async function readImage(bytes) {
  const b = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes);
  if (isTiff(b)) return readTiff(b);
  if (pairFiles(b)) return pairPlanes(await readPair(b));
  const { W, H, rgba } = await (isHeif(b) ? heifPixels(b) : browserPixels(b)), n = W * H, planes = [0, 1, 2].map(() => new Uint8Array(n));
  for (let i = 0; i < n; i++) for (let j = 0; j < 3; j++) planes[j][i] = rgba[4 * i + j];
  return fromPlanes(W, H, planes);
}

// a cellSens pair as the TIFF reader gives an image: its channels' display colours as ImageJ's lookup tables, its
// pixel width in µm as a TIFF's resolution
/**
 * @param {VsiImage} p
 * @returns {ImagePlanes}
 */
function pairPlanes(p) {
  const lut = (/** @type {string} */ hex) => { const l = new Array(768).fill(0), [r, g, bl] = [1, 3, 5].map((k) => parseInt(hex.slice(k, k + 2), 16)); l[255] = r; l[511] = g; l[767] = bl; return l; };
  const luts = p.channels.every((c) => c.colour) ? p.channels.map((c) => lut(/** @type {string} */ (c.colour))) : [];
  return { W: p.W, H: p.H, bps: p.bps, sampleFormat: 1, C: p.C, Z: p.Z, T: 1, names: p.channels.map((c) => c.name || ""),
    ij: p.um ? { unit: "micron" } : null, meta: { luts }, xres: p.um ? [1, p.um] : null, yres: p.um ? [1, p.um] : null, resUnit: null,
    plane: async (c, z) => p.planes[c][z] };
}

// Where each channel's black and white points sit, as [black, white] steps of its 256 between the 0.5% and upper
// quantiles that a method measures on the channel's histograms there, the whole stack's (h) and its flattened
// image's (flat); [0, 255] leaves them at the quantiles. The method is a preference, the first set of the image's,
// the user's, the study's (view.blackPoint) and its format's; the shell has the last two.
/** @type {Record<BlackPoint, (h: Float64Array, flat: Float64Array) => [number, number]>} */
const BLACK_POINT = {
  quantile: () => [0, 255],
  triangle: (h) => [triangle(h), 255],
  background: (h) => [background(h), 255],
  // the window that leaves the flattened image's darkest FLAT_DARK black and its brightest 1 - FLAT_LIGHT full colour
  flattened: (h, flat) => [stepAt(flat, FLAT_DARK), stepAt(flat, FLAT_LIGHT)],
};
// the step of a 256-step histogram at quantile q, the lower of the two ranks it falls between
/**
 * @param {Float64Array} h
 * @param {number} q
 */
function stepAt(h, q) {
  const k = Math.floor(q * (h.reduce((a, v) => a + v, 0) - 1));
  let seen = 0;
  for (let b = 0; b < 256; b++) { seen += h[b]; if (seen > k) return b; }
  return 255;
}

// Zack's triangle: the step farthest below the line from the histogram's peak to its brightest filled step, where
// the background's fall meets the signal's tail; none for a peak in the bright half, a light background
/** @param {Float64Array} h */
function triangle(h) {
  let p = 0, e = 255;
  for (let b = 1; b < 256; b++) if (h[b] > h[p]) p = b;
  while (e > p && !h[e]) e--;
  if (p > 127 || e <= p) return 0;
  let t = p, most = -Infinity;
  for (let b = p; b <= e; b++) { const d = h[p] * (e - b) - h[b] * (e - p); if (d > most) { most = d; t = b; } }
  return t;
}
// the background's median step and ABOVE robust standard deviations over it
/** @param {Float64Array} h */
function background(h) {
  const m = stepAt(h, 0.5), d = new Float64Array(256);
  for (let b = 0; b < 256; b++) d[Math.abs(b - m)] += h[b];
  return Math.min(254, m + ABOVE * SIGMA_PER_MAD * stepAt(d, 0.5));
}
// a format's own black-point method: a fluorescence TIFF's background is most of its pixels, a photo's is not
/** @type {Record<"tiff" | "photo", BlackPoint>} */
const FORMAT_BLACK = { tiff: "triangle", photo: "quantile" };

// whether a PNG or a JPEG says it is grey (true) or in colour (false), a HEIC always shown in colour; null for a file
// that does not say
/**
 * @param {Uint8Array} b
 * @returns {boolean | null}
 */
export function greyFile(b) {
  if (isHeif(b)) return false;
  if (b[0] === 0x89 && b[1] === 0x50 && b[2] === 0x4e && b[3] === 0x47 && b.length > 25) return b[25] === 0 || b[25] === 4;
  if (b[0] === 0xff && b[1] === 0xd8) {
    for (let at = 2; at + 9 < b.length && b[at] === 0xff;) {
      const kind = b[at + 1], len = (b[at + 2] << 8) | b[at + 3];
      if (kind >= 0xc0 && kind <= 0xcf && kind !== 0xc4 && kind !== 0xc8 && kind !== 0xcc) return b[at + 9] === 1;
      at += 2 + len;
    }
  }
  return null;
}

// an image the browser decoded, RGBA: one grey channel where the file says it is grey, or, where it does not say,
// when red, green and blue agree everywhere; else the three
/**
 * @param {number} W
 * @param {number} H
 * @param {Uint8ClampedArray} rgba
 * @param {ImageView} [view]
 * @param {boolean | null} [said]
 * @returns {ShownImage}
 */
export function fromPixels(W, H, rgba, view = {}, said = null) {
  const n = W * H, ch = [0, 1, 2].map((k) => { const p = new Uint8Array(n); for (let i = 0; i < n; i++) p[i] = rgba[4 * i + k]; return p; });
  let grey = said ?? true;
  if (said === null) for (let i = 0; i < n && grey; i++) grey = ch[0][i] === ch[1][i] && ch[1][i] === ch[2][i];
  const chans = grey ? [ch[0]] : ch, names = grey ? [{ name: "Grey", colour: "#ffffff" }] : RGB;
  /** @type {Field[]} */
  const info = [["Field", `${W} × ${H} px`], ["Depth", grey ? "8-bit grey" : "8-bit RGB"]];
  return shown(W, H, 1, chans.map((p) => [p]), names, view, "photo", { um: null, umY: null, spacing: null, info });
}

// a TIFF read whole, its first time point
/**
 * @param {Uint8Array} b
 * @param {ImageView} [view]
 * @returns {Promise<ShownImage>}
 */
export async function openTiff(b, view = {}) {
  const t = readTiff(b), tags = t.tags, ij = t.ij || {};
  const units = headerUnits(ij), ome = typeof tags[270] === "string" ? omeSays(tags[270]) : null;
  const side = (/** @type {Rational | null} */ r, /** @type {number | null} */ unit) => (unit && r && r[0] ? (r[1] / r[0]) * unit : null);
  const um = side(t.xres, units.across) ?? ome?.um ?? null, umY = side(t.yres, units.down) ?? ome?.umY ?? null;
  const rgb = /** @type {number} */ (tags[277]?.[0]) >= 3;
  const n = rgb ? Math.min(3, t.C) : Math.min(t.C, MOST);
  const luts = t.meta.luts || [];
  const said = rgb ? RGB.slice(0, n) : Array.from({ length: n }, (_, k) => {
    const c = luts[k] ? lutColour(luts[k]) : null, name = t.names[k];
    return { ...(name ? { name } : {}), ...(c ? { colour: c } : {}) };
  });
  const raw = [];
  for (let c = 0; c < n; c++) {
    const slices = [];
    for (let z = 0; z < t.Z; z++) slices.push(samples(await t.plane(c, z, 0), t.bps, t.sampleFormat));
    raw.push(slices);
  }
  const text = (/** @type {number} */ k) => (typeof tags[k] === "string" ? tags[k].trim() : "");
  const x = um, y = umY, W = t.W, H = t.H, info = /** @type {Field[]} */ ([]);
  info.push(["Field", x && y ? `${(W * x).toFixed(1)} × ${(H * y).toFixed(1)} µm (${W} × ${H} px)` : `${W} × ${H} px`]);
  if (x && y) info.push(["Pixel", x === y ? `${x.toFixed(4)} µm` : `${x.toFixed(4)} × ${y.toFixed(4)} µm`]);
  info.push(["Depth", `${t.bps * 8}-bit`]);
  const series = seriesIn(t.meta.labels);
  if (series != null) info.push(["Series", series]);
  const scope = [text(271), text(272)].filter(Boolean).join(" ") || ome?.scope;
  if (scope) info.push(["Microscope", scope]);
  if (ome?.lens) info.push(["Objective", ome.lens]);
  if (text(306) || ome?.date) info.push(["Date", text(306) || String(ome?.date)]);
  if (t.Z > 1) info.push(["Slices", String(t.Z)]);
  const spacing = (units.deep && ij.spacing ? Math.abs(Number(ij.spacing)) * units.deep || null : null) ?? ome?.spacing ?? null;
  if (t.Z > 1 && spacing) info.push(["Z-step", `${+spacing.toPrecision(6)} µm`]);
  info.push(["Channels", rgb ? String(t.C) : channelsSaid(t.C, n, said)]);
  const saved = text(305) || (ij.ImageJ ? `ImageJ ${ij.ImageJ}` : "");
  if (saved) info.push(["Saved by", saved]);
  return shown(W, H, t.Z, raw, said, view, rgb ? "photo" : "tiff", { um, umY, spacing, info });
}

// how many channels the file holds, how many of them are shown, and what it calls those it names
/** @param {number} count @param {number} n @param {readonly FileChannel[]} channels */
const channelsSaid = (count, n, channels) => {
  const names = channels.slice(0, n).map((c) => c.name || "unnamed"), named = channels.slice(0, n).some((c) => c.name);
  return `${count}${n < count ? `, the first ${n} shown` : ""}${named ? `: ${names.join(", ")}` : ""}`;
};

// an Olympus cellSens image, its .vsi and .ets kept as one file (req/shell/image/cellsens), shown as a fluorescence
// TIFF of the same channels is
/**
 * @param {Uint8Array} b
 * @param {ImageView} view
 */
async function openVsi(b, view) {
  const p = await readPair(b), n = Math.min(p.C, MOST), x = p.um, info = /** @type {Field[]} */ ([]);
  const raw = p.planes.slice(0, n).map((slices) => slices.map((s) => samples(s, p.bps, 1)));
  info.push(["Field", x ? `${(p.W * x).toFixed(1)} × ${(p.H * x).toFixed(1)} µm (${p.W} × ${p.H} px)` : `${p.W} × ${p.H} px`]);
  if (x) info.push(["Pixel", `${x.toFixed(4)} µm`]);
  info.push(["Depth", `${p.bps * 8}-bit`]);
  if (p.Z > 1) info.push(["Slices", String(p.Z)]);
  if (p.spacing) info.push(["Z-step", `${p.spacing} µm`]);
  info.push(["Channels", channelsSaid(p.C, n, p.channels)], ["Stored", p.compressed ? "JPEG 2000" : "uncompressed"], ...p.taken);
  if (!p.taken.some(([k]) => k === "Saved by")) info.push(["Saved by", "Olympus cellSens"]);
  return shown(p.W, p.H, p.Z, raw, p.channels.slice(0, n), view, "tiff", { um: x, umY: x, spacing: p.spacing, info });
}

// a plane's little-endian bytes as numbers
/**
 * @param {Uint8Array} bytes
 * @param {number} bps
 * @param {number} format
 * @returns {Samples}
 */
function samples(bytes, bps, format) {
  const buf = bytes.byteOffset % bps ? bytes.slice().buffer : bytes.buffer, at = bytes.byteOffset % bps ? 0 : bytes.byteOffset, n = bytes.length / bps;
  if (format === 3) return bps === 8 ? new Float64Array(buf, at, n) : new Float32Array(buf, at, n);
  if (format === 2) return bps === 1 ? new Int8Array(buf, at, n) : bps === 2 ? new Int16Array(buf, at, n) : new Int32Array(buf, at, n);
  return bps === 1 ? new Uint8Array(buf, at, n) : bps === 2 ? new Uint16Array(buf, at, n) : new Uint32Array(buf, at, n);
}

// the colour an ImageJ LUT (256 reds, greens, blues) lights at its top, as #rrggbb at full brightness; null for a dark one
/**
 * @param {ArrayLike<number>} lut
 * @returns {string | null}
 */
export function lutColour(lut) {
  const top = [lut[255], lut[511], lut[767]], most = Math.max(...top);
  if (!(most > 0)) return null;
  return "#" + top.map((v) => Math.round((v / most) * 255).toString(16).padStart(2, "0")).join("");
}

/**
 * @param {number} W
 * @param {number} H
 * @param {number} Z
 * @param {Samples[][]} raw
 * @param {FileChannel[]} said
 * @param {ImageView} view
 * @param {"tiff" | "photo"} format
 * @param {ImageScale} rest
 * @returns {ShownImage}
 */
function shown(W, H, Z, raw, said, view, format, rest) {
  const n = W * H, C = raw.length, keep = view.stretch === false;
  const upper = view.upper ?? UPPER, black = BLACK_POINT[view.blackPoint ?? FORMAT_BLACK[format]];
  // a flat image's one slice is its flattened plane, so it is drawn there and nothing else is held
  const images = new Uint8Array(C * n * (Z > 1 ? 1 + Z : 1)), planes = images.subarray(0, C * n);
  const volume = Z > 1 ? images.subarray(C * n) : planes;
  raw.forEach((slices, c) => {
    const eight = keep && slices[0] instanceof Uint8Array;
    let lo = 0, hi = 255;
    if (!eight) {
      [lo, hi] = quantiles(slices, [LOWER, upper]);
      if (!(hi > lo)) [lo, hi] = extremes(slices);
      if (hi > lo) {
        // the stack's histogram and, in the plane drawn over below, its flattened image's
        const h = new Float64Array(256), hf = new Float64Array(256), span = hi - lo, top = planes.subarray(c * n, (c + 1) * n);
        for (const s of slices) for (let i = 0; i < n; i++) {
          const v = (s[i] - lo) / span, e = Math.trunc((v < 0 ? 0 : v > 1 ? 1 : v) * 255);
          h[e]++; if (e > top[i]) top[i] = e;
        }
        for (let i = 0; i < n; i++) hf[top[i]]++;
        top.fill(0);
        const [b, w] = black(h, hf);
        if ((b || w < 255) && w > b) [lo, hi] = [lo + (b * (hi - lo)) / 255, lo + (w * (hi - lo)) / 255];
      }
    }
    const flat = planes.subarray(c * n, (c + 1) * n);
    slices.forEach((s, z) => {
      const out = volume.subarray((c * Z + z) * n, (c * Z + z + 1) * n);
      if (eight) out.set(s);
      else if (hi > lo) {
        const span = hi - lo;
        for (let i = 0; i < n; i++) { const v = (s[i] - lo) / span; out[i] = Math.trunc((v < 0 ? 0 : v > 1 ? 1 : v) * 255); }
      }
      if (Z > 1) for (let i = 0; i < n; i++) if (out[i] > flat[i]) flat[i] = out[i];
    });
  });
  return { W, H, Z, channels: said, raw, images, planes, volume: Z > 1 ? volume : null, ...rest };
}

/**
 * @param {Samples[]} slices
 * @returns {[number, number]}
 */
function extremes(slices) {
  let lo = Infinity, hi = -Infinity;
  for (const s of slices) for (let i = 0; i < s.length; i++) { const v = s[i]; if (v < lo) lo = v; if (v > hi) hi = v; }
  return [lo, hi];
}

// numpy's quantile (its linear method, to the last bit) of every sample of every slice, at each of qs
/**
 * @param {Samples[]} slices
 * @param {number[]} qs
 * @returns {number[]}
 */
export function quantiles(slices, qs) {
  const count = slices.reduce((a, s) => a + s.length, 0), at = order(slices, count);
  return qs.map((q) => {
    const v = (count - 1) * q, prev = Math.floor(v), gamma = v - prev;
    const a = at(Math.min(Math.max(prev, 0), count - 1)), b = at(Math.min(Math.max(prev + 1, 0), count - 1));
    const d = b - a;
    return gamma >= 0.5 ? b - d * (1 - gamma) : a + d * gamma;
  });
}

// the k-th smallest sample (from 0): by counting for 8- and 16-bit samples, else by sorting
/**
 * @param {Samples[]} slices
 * @param {number} count
 * @returns {(k: number) => number}
 */
function order(slices, count) {
  const s0 = slices[0], small = s0 instanceof Uint8Array || s0 instanceof Int8Array || s0 instanceof Uint16Array || s0 instanceof Int16Array;
  if (small) {
    const off = s0 instanceof Int8Array ? 128 : s0 instanceof Int16Array ? 32768 : 0;
    const hist = new Float64Array(s0 instanceof Uint8Array || s0 instanceof Int8Array ? 256 : 65536);
    for (const s of slices) for (let i = 0; i < s.length; i++) hist[s[i] + off]++;
    return (k) => { let seen = 0; for (let v = 0; v < hist.length; v++) { seen += hist[v]; if (seen > k) return v - off; } return hist.length - 1 - off; };
  }
  const all = new Float64Array(count);
  let at = 0;
  for (const s of slices) { all.set(s, at); at += s.length; }
  all.sort();
  return (k) => all[k];
}

// the image's channels in a study's own order, where its rule (order(im) -> the file's channel for each of the study's
// channels) says which holds what (req/shell/image/open); the ones it leaves out after them, as the file has them
/**
 * @param {OpenedImage} im
 * @param {((im: OpenedImage) => number[] | null | undefined) | null} [rule]
 * @returns {OpenedImage}
 */
export function inOrder(im, rule) {
  const C = im.channels.length, want = rule?.(im) || [];
  const order = [...want.filter((k) => k >= 0 && k < C), ...Array.from({ length: C }, (_, k) => k).filter((k) => !want.includes(k))];
  if (order.every((k, i) => k === i)) return im;
  const n = im.W * im.H, per = n * im.Z, images = new Uint8Array(im.images.length), planes = images.subarray(0, im.planes.length);
  const volume = im.volume && images.subarray(im.planes.length);
  order.forEach((k, i) => {
    planes.set(im.planes.subarray(k * n, (k + 1) * n), i * n);
    volume?.set(/** @type {Uint8Array} */ (im.volume).subarray(k * per, (k + 1) * per), i * per);
  });
  return { ...im, channels: order.map((k) => im.channels[k]), raw: order.map((k) => im.raw[k]), images, planes, volume };
}
