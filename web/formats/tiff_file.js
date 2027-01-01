// A TIFF read whole (an ImageJ hyperstack, an OME-TIFF in one file, or plain pages; uncompressed, LZW, Deflate or
// PackBits, in strips or tiles), and a TIFF written as ImageJ reads it.
"use strict";
import { unescaped } from "./length_units.js";
import { NotSupported } from "./not_supported.js";

/**
 * @typedef {[numerator: number, denominator: number]} Rational
 * @typedef {string | Uint8Array | number[] | Rational[]} TagValue
 * @typedef {{
 *   [tag: number]: TagValue | undefined, 254?: number[], 256?: number[], 257?: number[], 258?: number[],
 *   259?: number[], 273?: number[], 277?: number[], 278?: number[], 279?: number[], 282?: Rational[],
 *   283?: Rational[], 284?: number[], 296?: number[], 317?: number[], 322?: number[], 323?: number[],
 *   324?: number[], 325?: number[], 339?: number[], 34665?: number[], 34853?: number[], 40965?: number[],
 *   50838?: number[], 50839?: Uint8Array, readonly types?: Record<number, number>,
 * }} Ifd
 */
/**
 * @typedef {{ info?: string, labels?: string[], ranges?: number[], luts?: Uint8Array[], props?: string[], other?: string[] }} ImageJMeta
 * @typedef {Omit<ImageJMeta, "luts"> & { luts?: (Uint8Array | number[])[] }} PlanesMeta
 * @typedef {{
 *   W: number, H: number, bps: number, sampleFormat: number, C: number, Z: number, T: number,
 *   names: (string | null)[], ij: Record<string, string> | null, meta: PlanesMeta, xres: Rational | null,
 *   yres: Rational | null, resUnit: number | null,
 *   plane(c: number, z: number, t: number): Promise<Uint8Array<ArrayBuffer>>,
 * }} ImagePlanes
 * @typedef {ImagePlanes & { meta: ImageJMeta, tags: Ifd }} TiffImage
 */

// ---------- reading ----------
/** @type {Readonly<Record<number, number>>} */
const SIZE = { 1: 1, 2: 1, 3: 2, 4: 4, 5: 8, 6: 1, 7: 1, 8: 2, 9: 4, 10: 8, 11: 4, 12: 8 };
// a tag's values: a string for ASCII, [numerator, denominator] pairs for a rational, a Uint8Array for bytes, else numbers
/**
 * @param {DataView} v
 * @param {number} type
 * @param {number} count
 * @param {number} at
 * @param {boolean} little
 * @returns {TagValue}
 */
function value(v, type, count, at, little) {
  const bytes = new Uint8Array(v.buffer, v.byteOffset + at, count * SIZE[type]);
  if (type === 2) {
    try { return new TextDecoder("utf-8", { fatal: true }).decode(bytes).replace(/\0+$/, ""); } catch { return new TextDecoder("latin1").decode(bytes).replace(/\0+$/, ""); }
  }
  if (type === 1 || type === 7) return bytes;
  /** @type {(number | Rational)[]} */
  const out = [];
  for (let i = 0; i < count; i++) {
    const o = at + i * SIZE[type];
    out.push(type === 3 ? v.getUint16(o, little) : type === 4 ? v.getUint32(o, little) : type === 8 ? v.getInt16(o, little)
      : type === 9 ? v.getInt32(o, little) : type === 6 ? v.getInt8(o) : type === 11 ? v.getFloat32(o, little) : type === 12 ? v.getFloat64(o, little)
        : type === 5 ? [v.getUint32(o, little), v.getUint32(o + 4, little)] : [v.getInt32(o, little), v.getInt32(o + 4, little)]);
  }
  return /** @type {number[] | Rational[]} */ (out);
}

// every IFD of a classic TIFF: [{tag: value}]
/** @param {Uint8Array} buf */
function ifds(buf) {
  const v = new DataView(buf instanceof ArrayBuffer ? buf : buf.buffer, buf.byteOffset || 0, buf.byteLength);
  const mark = v.getUint16(0), little = mark === 0x4949;
  if (!little && mark !== 0x4d4d) throw new Error("not a TIFF file");
  const magic = v.getUint16(2, little);
  if (magic === 43) throw new NotSupported("BigTIFF files cannot be opened here yet", "BigTIFF images");
  if (magic !== 42) throw new Error("not a TIFF file");
  const out = [], seen = new Set();
  for (let at = v.getUint32(4, little); at && !seen.has(at) && at + 2 <= v.byteLength; at = v.getUint32(at + 2 + 12 * v.getUint16(at, little), little)) {
    seen.add(at);
    out.push(ifdAt(v, at, little));
  }
  return { v, little, pages: out };
}
// the classic-TIFF IFD at byte at of v, its offsets counted from v's start: {tag: value}, and types[tag] the tag's type
/**
 * @param {DataView} v
 * @param {number} at
 * @param {boolean} little
 * @returns {Ifd}
 */
export function ifdAt(v, at, little) {
  /** @type {Ifd} */
  const tags = {}, types = /** @type {Record<number, number>} */ ({});
  if (at + 2 > v.byteLength) return tags;
  for (let i = 0, n = v.getUint16(at, little); i < n && at + 14 + 12 * i <= v.byteLength; i++) {
    const e = at + 2 + 12 * i, tag = v.getUint16(e, little), type = v.getUint16(e + 2, little), count = v.getUint32(e + 4, little);
    if (!SIZE[type]) continue;
    const where = count * SIZE[type] <= 4 ? e + 8 : v.getUint32(e + 8, little);
    if (where + count * SIZE[type] <= v.byteLength) { tags[tag] = value(v, type, count, where, little); types[tag] = type; }
  }
  return Object.defineProperty(tags, "types", { value: types });
}

// LZW as TIFF writes it: codes most significant bit first, the code width growing one code early
/**
 * @param {Uint8Array} src
 * @param {number} size
 * @returns {Uint8Array<ArrayBuffer>}
 */
export function lzw(src, size) {
  const out = new Uint8Array(size), prefix = new Int32Array(4096), suffix = new Uint8Array(4096), first = new Uint8Array(4096), len = new Int32Array(4096);
  for (let i = 0; i < 256; i++) { prefix[i] = -1; suffix[i] = first[i] = i; len[i] = 1; }
  let next = 258, width = 9, old = -1, bit = 0, op = 0;
  const read = () => {
    const b = bit >> 3;
    if (b >= src.length) return 257;
    const w = (src[b] << 16) | ((src[b + 1] || 0) << 8) | (src[b + 2] || 0);
    bit += width;
    return (w >> (24 - ((bit - width) & 7) - width)) & ((1 << width) - 1);
  };
  const emit = (/** @type {number} */ code) => {
    let i = op + len[code] - 1;
    for (let c = code; c >= 0; c = prefix[c], i--) if (i < size) out[i] = suffix[c];
    op += len[code];
  };
  const add = (/** @type {number} */ p, /** @type {number} */ c) => { if (next < 4096) { prefix[next] = p; suffix[next] = c; first[next] = first[p]; len[next] = len[p] + 1; next++; } };
  while (op < size) {
    const code = read();
    if (code === 257) break;
    if (code === 256) { next = 258; width = 9; old = -1; continue; }
    if (old < 0) { if (code >= 256) break; emit(code); old = code; continue; }
    if (code < next) { emit(code); add(old, first[code]); }
    else if (code === next) { add(old, first[old]); emit(code); }
    else break;
    old = code;
    if (next >= (1 << width) - 1 && width < 12) width++;
  }
  return out;
}

/**
 * @param {Uint8Array} src
 * @param {number} size
 */
function packbits(src, size) {
  const out = new Uint8Array(size);
  for (let i = 0, o = 0; i < src.length && o < size;) {
    const n = (src[i++] << 24) >> 24;
    if (n >= 0) { out.set(src.subarray(i, i + n + 1).subarray(0, size - o), o); o += n + 1; i += n + 1; }
    else if (n !== -128) { out.fill(src[i++], o, Math.min(size, o + 1 - n)); o += 1 - n; }
  }
  return out;
}

/** @param {Uint8Array} src */
async function inflate(src) {
  const s = new Blob([/** @type {Uint8Array<ArrayBuffer>} */ (src)]).stream().pipeThrough(new DecompressionStream("deflate"));
  return new Uint8Array(await new Response(s).arrayBuffer());
}

// a chunk (a strip or a tile) of a page, decompressed and its horizontal predictor undone: rows of `across`
// pixels of `spc` samples each
/**
 * @param {TiffPage} page
 * @param {Uint8Array} raw
 * @param {number} size
 * @param {number} across
 * @param {number} spc
 * @param {number} bps
 * @param {boolean} little
 * @returns {Promise<Uint8Array>}
 */
async function chunk(page, raw, size, across, spc, bps, little) {
  const c = page.compression;
  let b = c === 1 ? raw : c === 5 ? lzw(raw, size) : c === 8 || c === 32946 ? await inflate(raw) : c === 32773 ? packbits(raw, size) : null;
  if (!b) throw new NotSupported(`this TIFF's compression (${c}) cannot be read here`, `TIFF images of compression ${c}`);
  if (page.predictor === 2) {
    b = b === raw ? raw.slice() : b;
    const row = across * spc, rows = Math.floor(b.length / (row * bps)), dv = new DataView(b.buffer, b.byteOffset, b.byteLength);
    for (let y = 0; y < rows; y++) for (let i = spc; i < row; i++) {
      const o = (y * row + i) * bps, p = o - spc * bps;
      if (bps === 1) b[o] = (b[o] + b[p]) & 255;
      else if (bps === 2) dv.setUint16(o, (dv.getUint16(o, little) + dv.getUint16(p, little)) & 0xffff, little);
      else dv.setUint32(o, (dv.getUint32(o, little) + dv.getUint32(p, little)) >>> 0, little);
    }
  } else if (page.predictor && page.predictor !== 1) throw new NotSupported(`this TIFF's predictor (${page.predictor}) cannot be read here`, `TIFF images of predictor ${page.predictor}`);
  return b;
}

// a page's samples, one little-endian plane of W × H per sample
/**
 * @param {Uint8Array} buf
 * @param {TiffPage} page
 * @param {boolean} little
 */
async function decodePage(buf, page, little) {
  const { W, H, spp, bps } = page, planes = Array.from({ length: spp }, () => new Uint8Array(W * H * bps));
  const tiled = !!page.tileW, cw = tiled ? /** @type {number} */ (page.tileW) : W, chh = tiled ? /** @type {number} */ (page.tileH) : Math.min(page.rps, H);
  const across = Math.ceil(W / cw), down = Math.ceil(H / chh), separate = page.planar === 2 && spp > 1, spc = separate ? 1 : spp;
  for (let s0 = 0; s0 < (separate ? spp : 1); s0++) for (let ty = 0; ty < down; ty++) for (let tx = 0; tx < across; tx++) {
    const k = s0 * across * down + ty * across + tx, at = page.offsets[k], n = page.counts[k];
    if (at === undefined || at + n > buf.byteLength) throw new Error("this TIFF is cut short");
    const rows = tiled ? chh : Math.min(chh, H - ty * chh);
    const b = await chunk(page, new Uint8Array(buf.buffer || buf, (buf.byteOffset || 0) + at, n), cw * rows * spc * bps, cw, spc, bps, little);
    const x0 = tx * cw, y0 = ty * chh, w = Math.min(cw, W - x0), h = Math.min(rows, H - y0);
    for (let s = 0; s < spc; s++) {
      const p = planes[s0 + s];
      for (let y = 0; y < h; y++) {
        const dst = ((y0 + y) * W + x0) * bps, src = (y * cw * spc) * bps;
        if (spc === 1 && (little || bps === 1)) { p.set(b.subarray(src, src + w * bps), dst); continue; }
        for (let x = 0; x < w; x++) {
          const si = src + (x * spc + s) * bps, di = dst + x * bps;
          for (let q = 0; q < bps; q++) p[di + q] = b[si + (little ? q : bps - 1 - q)];
        }
      }
    }
  }
  return planes;
}

// ImageJ's own metadata, tags 50838 and 50839: its Info, each plane's label, the display ranges, the LUTs and its
// properties
/** @type {Readonly<Record<"info" | "labels" | "ranges" | "luts" | "props", number>>} */
const IJ = { info: 0x696e666f, labels: 0x6c61626c, ranges: 0x72616e67, luts: 0x6c757473, props: 0x70726f70 };
// its regions and its overlay, bytes the page reads nothing of
/** @type {Record<number, string>} */
const IJ_BYTES = { 0x726f6920: "Region of interest", 0x6f766572: "Overlay" };
/**
 * @param {number[] | undefined} counts
 * @param {Uint8Array | undefined} data
 * @param {boolean} little
 * @returns {ImageJMeta}
 */
export function readIJ(counts, data, little) {
  /** @type {ImageJMeta} */
  const out = {};
  if (!counts || !data || data.length < 4) return out;
  const v = new DataView(data.buffer, data.byteOffset, data.byteLength), utf16 = new TextDecoder(little ? "utf-16le" : "utf-16be");
  let at = counts[0], k = 1;
  for (let h = 4; h + 8 <= counts[0]; h += 8) {
    const type = v.getUint32(h, little), n = v.getUint32(h + 4, little), items = [];
    for (let i = 0; i < n; i++, k++) { items.push(data.subarray(at, at + counts[k])); at += counts[k]; }
    if (IJ_BYTES[type]) (out.other ??= []).push(IJ_BYTES[type]);
    const key = /** @type {(keyof typeof IJ)[]} */ (Object.keys(IJ)).find((name) => IJ[name] === type);
    if (key === "info") out.info = utf16.decode(items[0]);
    else if (key === "labels") out.labels = items.map((b) => utf16.decode(b));
    else if (key === "props") out.props = items.map((b) => utf16.decode(b));
    else if (key === "luts") out.luts = items.map((b) => b.slice());
    else if (key === "ranges") out.ranges = items.flatMap((b) => Array.from({ length: b.length / 8 }, (_, i) => new DataView(b.buffer, b.byteOffset).getFloat64(i * 8, little)));
  }
  return out;
}

const keyed = (/** @type {string} */ text) => Object.fromEntries(unescaped(text).split("\n").map((l) => l.match(/^([^=]+)=(.*)$/)).filter(Boolean).map((m) => [/** @type {RegExpMatchArray} */ (m)[1].trim(), /** @type {RegExpMatchArray} */ (m)[2].trim()]));

// each channel's name as its first plane's label gives it, null for a label ImageJ made up
const channelNames = (/** @type {string[] | undefined} */ labels, /** @type {number} */ C) => (labels || []).slice(0, C).map((l) => (/^c:\d+\/\d+\b/.test(l.trim()) ? null : l.trim() || null));

// the series name every label carries after its place in the stack, null where they carry none or not one alone
/** @param {string[] | undefined} labels */
export function seriesIn(labels) {
  const names = new Set((labels || []).filter((l) => l.includes(" - ")).map((l) => l.split(" - ").slice(1).join(" - ")));
  return names.size === 1 ? [...names][0] : null;
}

// what the first bytes of a TIFF ImageJ saved say of it, its pixels not needed: null for another file, or where its header lies
// further on
/** @param {Uint8Array} buf */
export function readHead(buf) {
  if (buf.length < 8) return null;
  const v = new DataView(buf.buffer, buf.byteOffset, buf.byteLength), little = v.getUint16(0) === 0x4949;
  if ((!little && v.getUint16(0) !== 0x4d4d) || v.getUint16(2, little) !== 42) return null;
  const tags = ifdAt(v, v.getUint32(4, little), little), desc = tags[270];
  if (typeof desc !== "string" || !desc.startsWith("ImageJ=")) return null;
  const ij = keyed(desc), meta = readIJ(tags[50838], tags[50839], little);
  return { tags, ij, meta, names: channelNames(meta.labels, +ij.channels || 1) };
}

// What a TIFF holds and how to read any one plane of it: {W, H, bps, sampleFormat, C, Z, T, names, xres, yres,
// resUnit, ij (the ImageJ header's fields), meta (ImageJ's metadata), plane(c, z, t) -> its pixels, little-endian}
/**
 * @typedef {{
 *   W: number, H: number, spp: number, bits: number, bps: number, compression: number, predictor: number,
 *   planar: number, rps: number, tileW: number | undefined, tileH: number | undefined, offsets: number[],
 *   counts: number[], sampleFormat: number, sub: number,
 * }} TiffPage
 */
/**
 * @param {ArrayBuffer | Uint8Array} input
 * @returns {TiffImage}
 */
export function readTiff(input) {
  const buf = input instanceof ArrayBuffer ? new Uint8Array(input) : input;
  const { v, little, pages: raw } = ifds(buf);
  /** @type {(t: Ifd) => TiffPage} */
  const page = (t) => {
    const bits = /** @type {number[]} */ ([]).concat(t[258] || [1]);
    return { W: /** @type {number} */ (t[256]?.[0]), H: /** @type {number} */ (t[257]?.[0]), spp: t[277]?.[0] || 1, bits: bits[0], bps: bits[0] / 8, compression: t[259]?.[0] || 1, predictor: t[317]?.[0] || 1,
      planar: t[284]?.[0] || 1, rps: /** @type {number} */ (t[278]?.[0] || t[257]?.[0]), tileW: t[322]?.[0], tileH: t[323]?.[0],
      offsets: t[324] || t[273] || [], counts: t[325] || t[279] || [], sampleFormat: t[339]?.[0] || 1, sub: t[254]?.[0] || 0 };
  };
  const t0 = raw[0], p0 = page(t0);
  if (![1, 2, 4, 8].includes(p0.bps)) throw new NotSupported(`${p0.bits}-bit images cannot be opened here`, `${p0.bits}-bit TIFF images`);
  // the full-size planes: reduced-resolution copies and thumbnails are left out
  let pages = raw.map(page).filter((p) => !(p.sub & 1) && p.W === p0.W && p.H === p0.H);
  const desc = typeof t0[270] === "string" ? t0[270] : "", ij = desc.startsWith("ImageJ=") ? keyed(desc) : null;
  const meta = readIJ(t0[50838], t0[50839], little);
  let C = p0.spp, Z = pages.length, T = 1, index = (/** @type {number} */ c, /** @type {number} */ z, /** @type {number} */ t) => [t * Z + z, c], names = /** @type {(string | null)[]} */ ([]);
  if (ij && p0.spp === 1) {
    const n = +ij.images || 1;
    C = +ij.channels || 1; T = +ij.frames || 1; Z = +ij.slices || Math.max(1, Math.floor(n / (C * T)));
    if (C * Z * T !== n) { Z = n; C = 1; T = 1; }
    // ImageJ writes a stack's planes one after another and may keep only the first page's IFD
    if (pages.length < n && p0.compression === 1 && p0.offsets.length === 1) {
      const step = p0.W * p0.H * p0.bps;
      pages = Array.from({ length: n }, (_, i) => ({ ...p0, offsets: [p0.offsets[0] + i * step], counts: [step] }));
    }
    index = (c, z, t) => [(t * Z + z) * C + c, 0];
    names = channelNames(meta.labels, C);
  } else if (desc.includes("<OME") && p0.spp === 1) {
    const px = desc.match(/<Pixels\b[^>]*>/)?.[0] || "", at = (/** @type {string} */ k) => +(px.match(new RegExp(`\\b${k}="(\\d+)"`))?.[1] || 1);
    const order = px.match(/\bDimensionOrder="(\w+)"/)?.[1] || "XYCZT";
    C = at("SizeC"); Z = at("SizeZ"); T = at("SizeT");
    if (C * Z * T > pages.length) throw new Error("this OME-TIFF keeps its planes in other files; open the file that holds them all");
    const size = { C, Z, T }, axes = /** @type {("C" | "Z" | "T")[]} */ (order.slice(2).split(""));
    index = (c, z, t) => { const at = { C: c, Z: z, T: t }; let i = 0, m = 1; for (const a of axes) { i += at[a] * m; m *= size[a]; } return [i, 0]; };
    names = [...desc.matchAll(/<Channel\b[^>]*>/g)].map((m) => m[0].match(/\bName="([^"]*)"/)?.[1] || null).slice(0, C);
  }
  else if (desc.startsWith("{") && p0.spp === 1) {
    // tifffile's own description: the array's shape, and its axes when it names them; pages in row-major order
    /** @type {{ axes?: unknown, shape?: unknown } | null} */
    let shaped = null;
    try { shaped = JSON.parse(desc); } catch { shaped = null; }
    const axes = typeof shaped?.axes === "string" ? shaped.axes.toUpperCase() : "", shape = Array.isArray(shaped?.shape) ? shaped.shape : [];
    if (axes.length === shape.length && axes.endsWith("YX")) {
      const lead = axes.slice(0, -2).split(""), size = lead.map((_, i) => shape[i]);
      const of = (/** @type {string} */ a) => { const i = lead.indexOf(a); return i < 0 ? 1 : size[i]; };
      const depth = ["Z", "Q", "I"].find((a) => lead.includes(a));
      C = of("C"); Z = depth ? of(depth) : 1; T = of("T");
      index = (c, z, t) => { const at = { C: c, T: t, [String(depth)]: z }; let i = 0; lead.forEach((a, k) => { i = i * size[k] + (at[a] || 0); }); return [i, 0]; };
    }
  }
  if (C * Z * T > pages.length * (p0.spp === 1 ? 1 : p0.spp)) throw new Error("this TIFF has fewer planes than its header says");
  /** @type {{ at: number, planes: Uint8Array<ArrayBuffer>[] | null }} */
  let cache = { at: -1, planes: null };
  return {
    W: p0.W, H: p0.H, bps: p0.bps, sampleFormat: p0.sampleFormat, C, Z, T, names, ij, meta, tags: t0,
    xres: t0[282]?.[0] || null, yres: t0[283]?.[0] || null, resUnit: t0[296]?.[0] || null,
    async plane(c, z, t) {
      const [i, s] = index(c, z, t);
      if (cache.at !== i) cache = { at: i, planes: await decodePage(buf, pages[i], little) };
      return /** @type {Uint8Array<ArrayBuffer>[]} */ (cache.planes)[s];
    },
  };
}

// An image already in memory as 8-bit planes (a PNG the browser decoded), in the shape readTiff gives
/**
 * @param {number} W
 * @param {number} H
 * @param {Uint8Array<ArrayBuffer>[]} planes
 * @returns {ImagePlanes}
 */
export function fromPlanes(W, H, planes) {
  return { W, H, bps: 1, sampleFormat: 1, C: planes.length, Z: 1, T: 1, names: [], ij: null, meta: {},
    xres: null, yres: null, resUnit: null, plane: async (c) => planes[c] };
}

// ---------- writing ----------
const ascii = (/** @type {string} */ s) => { const b = new Uint8Array(s.length + 1); for (let i = 0; i < s.length; i++) b[i] = s.charCodeAt(i) & 255; return b; };
/** @param {string} s */
function utf16le(s) { const b = new Uint8Array(s.length * 2), v = new DataView(b.buffer); for (let i = 0; i < s.length; i++) v.setUint16(i * 2, s.charCodeAt(i), true); return b; }

// ImageJ's metadata as tags 50838 (the byte count of each entry) and 50839 (the entries), little-endian
/**
 * @param {ImageJMetaToWrite} meta
 * @returns {{ counts: number[], data: Uint8Array } | null}
 */
function writeIJ({ info, labels, ranges, luts, props }) {
  /** @type {[number, number][]} */
  const head = [], body = /** @type {Uint8Array[]} */ ([]);
  const put = (/** @type {number} */ type, /** @type {Uint8Array[] | null | undefined} */ items) => { if (!items?.length) return; head.push([type, items.length]); body.push(...items); };
  put(IJ.info, info ? [utf16le(info)] : null);
  put(IJ.labels, labels?.some((l) => l) ? labels.map((/** @type {string | null} */ l) => utf16le(l || "")) : null);
  put(IJ.ranges, ranges?.length ? [new Uint8Array(new Float64Array(ranges).buffer)] : null);
  put(IJ.luts, luts?.length ? luts : null);
  put(IJ.props, props?.length ? props.map(utf16le) : null);
  if (!body.length) return null;
  const header = new Uint8Array(4 + head.length * 8), hv = new DataView(header.buffer);
  hv.setUint32(0, 0x494a494a, true);
  head.forEach(([type, n], i) => { hv.setUint32(4 + i * 8, type, true); hv.setUint32(8 + i * 8, n, true); });
  const all = [header, ...body], data = new Uint8Array(all.reduce((a, b) => a + b.length, 0));
  let at = 0; for (const b of all) { data.set(b, at); at += b.length; }
  return { counts: all.map((b) => b.length), data };
}

// A classic little-endian TIFF of planes of w × h, uncompressed, one strip a page, laid out as ImageJ reads it:
// the planes one after another, then the IFDs
/**
 * @typedef {Omit<ImageJMeta, "labels"> & { labels?: (string | null)[] }} ImageJMetaToWrite
 * @typedef {{
 *   w: number, h: number, bps: number, sampleFormat?: number, planes: Uint8Array[], xres?: Rational | null,
 *   yres?: Rational | null, resUnit?: number | null, description?: string, software?: string,
 *   ijmeta?: ImageJMetaToWrite | null,
 * }} TiffToWrite
 * @typedef {[tag: number, type: number, values: number[] | Rational[] | Uint8Array]} TiffEntry
 */
/**
 * @param {TiffToWrite} tiff
 * @returns {Uint8Array<ArrayBuffer>}
 */
export function writeTiff({ w, h, bps, sampleFormat = 1, planes, xres, yres, resUnit, description, software, ijmeta }) {
  const plane = w * h * bps, dataEnd = 8 + plane * planes.length;
  const ij = ijmeta && writeIJ(ijmeta);
  // each IFD's entries: [tag, type, values (numbers, or a Uint8Array for bytes and ASCII)]
  const entries = (/** @type {number} */ i) => {
    /** @type {TiffEntry[]} */
    const e = [[254, 4, [0]], [256, 4, [w]], [257, 4, [h]], [258, 3, [bps * 8]], [259, 3, [1]], [262, 3, [1]]];
    if (i === 0 && description) e.push([270, 2, ascii(description)]);
    e.push([273, 4, [8 + i * plane]], [277, 3, [1]], [278, 4, [h]], [279, 4, [plane]]);
    if (xres) e.push([282, 5, [xres]]);
    if (yres) e.push([283, 5, [yres]]);
    if (resUnit) e.push([296, 3, [resUnit]]);
    if (i === 0 && software) e.push([305, 2, ascii(software)]);
    if (sampleFormat !== 1) e.push([339, 3, [sampleFormat]]);
    if (i === 0 && ij) e.push([50838, 4, ij.counts], [50839, 1, ij.data]);
    return e;
  };
  const outside = (/** @type {number} */ type, /** @type {TiffEntry[2]} */ vals) => (vals instanceof Uint8Array ? vals.length : vals.length * SIZE[type]);
  const sizes = planes.map((_, i) => { const e = entries(i); return 2 + 12 * e.length + 4 + e.reduce((a, [, t, x]) => a + (outside(t, x) > 4 ? (outside(t, x) + 1) & ~1 : 0), 0); });
  const total = dataEnd + (dataEnd & 1) + sizes.reduce((a, b) => a + b, 0);
  if (total > 2 ** 32 - 1) throw new Error("a part would be larger than 4 GB: split it into more parts, or keep fewer channels or slices");
  const out = new Uint8Array(total), v = new DataView(out.buffer);
  out[0] = out[1] = 0x49; v.setUint16(2, 42, true);
  planes.forEach((p, i) => out.set(p, 8 + i * plane));
  let at = dataEnd + (dataEnd & 1);
  v.setUint32(4, at, true);
  planes.forEach((_, i) => {
    const e = entries(i), start = at;
    let extra = start + 2 + 12 * e.length + 4;
    v.setUint16(start, e.length, true);
    e.forEach(([tag, type, vals], k) => {
      const o = start + 2 + 12 * k, n = vals.length;
      v.setUint16(o, tag, true); v.setUint16(o + 2, type, true); v.setUint32(o + 4, n, true);
      const size = outside(type, vals), where = size > 4 ? extra : o + 8;
      if (size > 4) { v.setUint32(o + 8, extra, true); extra += (size + 1) & ~1; }
      if (vals instanceof Uint8Array) out.set(vals, where);
      else vals.forEach((x, j) => {
        if (type === 3) v.setUint16(where + j * 2, /** @type {number} */ (x), true);
        else if (type === 4) v.setUint32(where + j * 4, /** @type {number} */ (x), true);
        else if (type === 5) { v.setUint32(where + j * 8, /** @type {Rational} */ (x)[0], true); v.setUint32(where + j * 8 + 4, /** @type {Rational} */ (x)[1], true); }
      });
    });
    at = extra;
    v.setUint32(start + 2 + 12 * e.length, i + 1 < planes.length ? at : 0, true);
  });
  return out;
}
