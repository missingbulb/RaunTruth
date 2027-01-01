// An Olympus cellSens image (req/shell/image/cellsens): a .vsi, whose tag tree says what the image is, and beside it
// _<name>_/stack1/frame_t_0.ets, whose tiles hold its pixels, one per channel and slice. The page keeps the two as one
// stored zip, the .vsi first (pairBytes), so the image is one file to everything that holds one.
import { BLOB } from "./file_fields.js";
import { NotSupported } from "./not_supported.js";
import { hostLoad, tryAgain } from "./package_host.js";
import { textFields } from "./text_fields.js";
import { DEVICES, DOCUMENT_NAMES, NAMES } from "./vsi_names.js";

// OpenJPEG's WebAssembly build, fetched the first time a JPEG 2000 tile is decoded
const OPENJPEG = "https://cdn.jsdelivr.net/npm/@cornerstonejs/codec-openjpeg@1.3.6/dist/";
/** @type {Record<number, string>} */
const COMPRESSIONS = { 1: "an unknown format", 2: "JPEG", 5: "lossless JPEG", 8: "PNG", 9: "BMP" };
// tag numbers of the .vsi's tree
const IMAGE = 2001, DIMENSIONS = 2003, STACK = 2005, PIXEL = 2019, DIMENSION = 2007, ENTRY = 2008, NAME = 2419, LUT = 2004,
  STEP = 2013, UNIT = 268435456, VALUE = 268435458;
// and, by their published names (Bio-Formats' CellSensReader), those of how the image was taken: its time, the devices of its light path,
// each with its settings, and its camera's and objective's; in the document's own details, the software's name and version
const TAKEN = 2015, PATH = 2043, SETTINGS = 120114, DEVICE = 120116, SUBTYPE = 120130, MAKER = 120133, EXPOSURE = 100002, BINNING = [100015, 100016],
  MAGNIFICATION = 120060, APERTURE = 120061, OBJECTIVE = 120063, DOCUMENT = 2109, AUTHOR = 15, SOFTWARE = [34, 35];
const CAMERA = 0, FRAME = 40500, FRAMES = 2002;
const INDEX = new Set([8195, 8199, 8200]), NESTED = 0x10000000, EXTRA = 0x08000000, INLINE = 0x40000000, UNICODE = 8192;

/** @import { FileChannel } from "./channels.js" */
/** @import { Field } from "./file_fields.js" */
/**
 * @typedef {{ tag: number, second: number, type: number, data?: Uint8Array, value?: number, kids?: VsiNode[] }} VsiNode
 * @typedef {{ W: number, H: number, Z: number, C: number, bps: number, compression: number, planes: Uint8Array<ArrayBuffer>[][] }} EtsPixels
 * @typedef {EtsPixels & { um: number | null, spacing: number | null, channels: FileChannel[], compressed: boolean, taken: Field[] }} VsiImage
 */

export const etsPath = (/** @type {string} */ name) => `_${name.replace(/\.vsi$/i, "")}_/stack1/frame_t_0.ets`;
export const isVsi = (/** @type {string} */ name) => /\.vsi$/i.test(name);

// a .vsi on its own: a TIFF whose own header is followed at once by the cellSens tag tree, the image's details
// without its pixels
export const isVsiAlone = (/** @type {Uint8Array} */ b) => b.length > 12 && b[0] === 0x49 && b[1] === 0x49 && b[2] === 42 && b[10] === 0x49 && b[11] === 0x53;

// the .vsi named name and its .ets as the one file the page keeps: Uint8Array
/**
 * @param {string} name
 * @param {Uint8Array<ArrayBuffer>} vsi
 * @param {Uint8Array<ArrayBuffer>} ets
 * @returns {Promise<Uint8Array<ArrayBuffer>>}
 */
export async function pairBytes(name, vsi, ets) {
  return new Uint8Array(await zip([{ name, bytes: vsi }, { name: etsPath(name), bytes: ets }]).arrayBuffer());
}

// the stored zip's files, {name: Uint8Array}; null when b is no zip holding a .vsi first
/**
 * @template {ArrayBufferLike} [B=ArrayBufferLike]
 * @param {Uint8Array<B>} b
 * @returns {Record<string, Uint8Array<B>> | null}
 */
export function pairFiles(b) {
  const v = new DataView(b.buffer, b.byteOffset, b.byteLength), out = /** @type {Record<string, Uint8Array<B>>} */ ({}), dec = new TextDecoder();
  let at = 0;
  while (at + 30 <= b.length && v.getUint32(at, true) === 0x04034b50) {
    const method = v.getUint16(at + 8, true), size = v.getUint32(at + 18, true), n = v.getUint16(at + 26, true), extra = v.getUint16(at + 28, true);
    const name = dec.decode(b.subarray(at + 30, at + 30 + n)), start = at + 30 + n + extra;
    if (method !== 0) return null;
    out[name] = b.subarray(start, start + size);
    at = start + size;
  }
  const names = Object.keys(out);
  return names.length && isVsi(names[0]) ? out : null;
}

// the file the store's checksum describes: a pair's .vsi, else the bytes themselves
/**
 * @param {ArrayBuffer | Uint8Array<ArrayBuffer>} bytes
 * @returns {Uint8Array<ArrayBuffer>}
 */
export function storedPart(bytes) {
  const b = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes), files = pairFiles(b);
  return files ? files[Object.keys(files)[0]].slice() : b;
}

// the .vsi's tag tree: [{tag, second, type, data | kids}]
/**
 * @param {Uint8Array} b
 * @returns {VsiNode[]}
 */
function tree(b) {
  const v = new DataView(b.buffer, b.byteOffset, b.byteLength);
  /** @type {(at: number, depth: number) => VsiNode[] | null} */
  const volume = (at, depth) => {
    if (depth > 64 || at + 24 > b.length || v.getUint16(at + 2, true) !== 0x5349) return null;
    const first = Number(v.getBigUint64(at + 8, true)), count = v.getUint32(at + 16, true) & 0xfffffff, nodes = [];
    let fp = at + first;
    for (let i = 0; i < count && fp + 16 <= b.length; i++) {
      const ftype = v.getUint32(fp, true), tag = v.getUint32(fp + 4, true), next = v.getUint32(fp + 8, true), size = v.getUint32(fp + 12, true);
      let p = fp + 16, second = -1;
      if (ftype & EXTRA) { second = v.getInt32(p, true); p += 4; }
      /** @type {VsiNode} */
      const node = { tag, second, type: ftype & 0xffffff };
      if (ftype & NESTED) node.kids = volume(p, depth + 1) || [];
      // a small value stands where the others say their size
      else if (ftype & INLINE) node.value = size;
      else node.data = b.subarray(p, p + size);
      nodes.push(node);
      if (!next) break;
      fp = at + next;
    }
    return nodes;
  };
  return volume(8, 0) || [];
}

const kid = (/** @type {VsiNode | null | undefined} */ n, /** @type {number} */ tag) => n?.kids?.find((k) => k.tag === tag);
const kids = (/** @type {VsiNode | null | undefined} */ n, /** @type {number} */ tag) => (n?.kids || []).filter((k) => k.tag === tag);
/** @type {(nodes: VsiNode[], tag: number) => VsiNode | null} */
const find = (nodes, tag) => { for (const n of nodes) { if (n.tag === tag) return n; const f = n.kids && find(n.kids, tag); if (f) return f; } return null; };
const view = (/** @type {Uint8Array} */ d) => new DataView(d.buffer, d.byteOffset, d.byteLength);
const text = (/** @type {Uint8Array | undefined} */ d) => (d ? new TextDecoder("utf-16le").decode(d).replace(/\0+$/, "").trim() : "");
const double = (/** @type {Uint8Array | undefined} */ d, k = 0) => (d && d.length >= 8 * (k + 1) ? view(d).getFloat64(8 * k, true) : null);
// a measure ("10^-6m^1" and a value) in micrometres
/**
 * @param {VsiNode} n
 * @returns {number | null}
 */
function microns(n) {
  const unit = text(kid(n, UNIT)?.data), value = double(kid(n, VALUE)?.data), m = unit.match(/^10\^(-?\d+)m\^1$/);
  return m && value != null ? value * 10 ** (Number(m[1]) + 6) : null;
}

// how the image was taken, as the .vsi says, each [label, text]
/**
 * @param {VsiNode[]} nodes
 * @param {VsiNode} image
 * @param {FileChannel[]} channels
 * @param {VsiNode[]} entries each channel's own
 * @returns {Field[]}
 */
function takenFields(nodes, image, channels, entries) {
  const stack = kid(image, STACK), devices = kid(stack, PATH)?.kids || [], out = /** @type {Field[]} */ ([]);
  const add = (/** @type {string} */ label, /** @type {string | false | null | undefined} */ said) => { if (said) out.push([label, said]); };
  const camera = devices.find((d) => kid(d, SUBTYPE)?.value === CAMERA), lens = devices.map((d) => kid(d, SETTINGS)).find((d) => kid(d, OBJECTIVE));
  add("Microscope", called(devices.find((d) => kid(d, SUBTYPE)?.value === FRAME)));
  const times = double(kid(lens, MAGNIFICATION)?.data), aperture = double(kid(lens, APERTURE)?.data);
  add("Objective", [text(kid(lens, OBJECTIVE)?.data), times && `${times}×`, aperture && `NA ${aperture}`].filter(Boolean).join(", "));
  const when = kid(stack, TAKEN)?.data;
  add("Date", when?.length === 8 && `${whenOf(when)} UTC`);
  add("Camera", called(camera));
  const bins = BINNING.map((t) => kid(kid(camera, SETTINGS), t)?.value);
  add("Binning", bins.every(Boolean) && bins.join(" × "));
  entries.forEach((e, k) => {
    const us = (kid(e, PATH)?.kids || []).map((d) => kid(kid(d, SETTINGS), EXPOSURE)?.value).find((x) => x != null);
    add(`${channels[k].name || `Channel ${k + 1}`} exposure`, us != null && `${us / 1000} ms`);
  });
  const doc = find(nodes, DOCUMENT);
  add("Saved by", SOFTWARE.map((t) => text(kid(doc, t)?.data)).filter(Boolean).join(" "));
  add("Author", text(kid(doc, AUTHOR)?.data));
  return [...out, ...treeFields(nodes)];
}

// a value of the tree as text; "" for one that only orders the tree, or is empty
/** @param {VsiNode} n */
function valueOf(n) {
  const d = n.data ?? new Uint8Array(Uint32Array.of(n.value ?? 0).buffer), v = view(d), all = (/** @type {number} */ size, /** @type {(at: number) => number | bigint} */ at) =>
    Array.from({ length: Math.floor(d.length / size) }, (_, i) => String(at(i * size)));
  const some = (/** @type {string[]} */ list) => (list.length > 16 ? `${list.length} values…` : list.join(", "));
  const short = (/** @type {number} */ x) => +x.toPrecision(9), t = n.type;
  if (INDEX.has(t) || !d.length) return "";
  if (t === 13 || t === UNICODE || t === 8194) return text(d);
  if (t === 1 || t === 2) return new TextDecoder("latin1").decode(d).replace(/\0+$/, "").trim();
  if (t === 12) return d[0] ? "yes" : "no";
  if (t === 3 || t === 4) return String(t === 3 ? v.getInt16(0, true) : v.getUint16(0, true));
  if (t === 6 || t === 14) return some(all(4, (o) => v.getUint32(o, true)));
  if (t === 7 || t === 8 || t === 17) return some(all(8, (o) => v.getBigInt64(o, true)));
  if (t === 9) return some(all(4, (o) => short(v.getFloat32(o, true))));
  if (t === 5 || (t >= 256 && t <= 259) || t === 267 || (t >= 274 && t <= 277)) return some(all(4, (o) => v.getInt32(o, true)));
  if (t === 10 || (t >= 260 && t <= 266) || t === 268 || t === 279 || t === 280) return some(all(8, (o) => short(v.getFloat64(o, true))));
  return BLOB;
}
/** @type {Record<string, string>} */
const UNITS = { "10^-6m^1": "µm", "10^-9m^1": "nm", "10^-3m^1": "mm", "10^-3s^1": "ms", "10^-6s^1": "µs", "10^0s^1": "s", "10^0%^1": "%", "10^0^1": "" };
const inUnit = (/** @type {string} */ said, /** @type {string} */ unit) => `${said} ${UNITS[unit] ?? unit}`.trim();

// every value the tree holds, each named by what it lies in (a channel, a frame, a device) and by its tag's published name, or by the
// tag's number where it has none
/** @param {VsiNode[]} nodes @returns {Field[]} */
function treeFields(nodes) {
  const out = /** @type {Field[]} */ ([]);
  /** @param {VsiNode[]} list @param {string[]} at @param {Record<number, string>} names */
  const walk = (list, at, names) => {
    for (const n of list) {
      const label = names[n.tag] || NAMES[n.tag] || `Tag ${n.tag}`, value = n.kids && kid(n, VALUE);
      const add = (/** @type {string} */ said) => { if (said) out.push([[...at, label].join(" · "), said]); };
      if (value) add(inUnit(valueOf(value), text(kid(n, UNIT)?.data)));
      else if (n.kids) {
        const kind = kid(n, SUBTYPE)?.value, name = text(kid(n, NAME)?.data);
        const own = kind != null ? [text(kid(n, DEVICE)?.data) && called(n) || DEVICES[kind] || `Device ${n.tag}`] : name ? [name] : n.tag === FRAMES ? [`Frame ${n.second + 1}`] : [];
        walk(n.kids, [...at, ...own], n.tag === DOCUMENT ? DOCUMENT_NAMES : names);
      } else if (n.tag === UNIT || n.tag === VALUE || n.tag === UNIT + 3) continue;
      else if (n.tag === SUBTYPE) add(DEVICES[n.value ?? -1] || String(n.value));
      else if ((n.tag === TAKEN || label === "Document creation time") && n.data?.length === 8) add(whenOf(n.data));
      else if (n.type === 13 && UNITS[text(n.data)]) add(UNITS[text(n.data)]);
      else { const said = valueOf(n); if (said) out.push(...textFields([...at, label].join(" · "), said)); }
    }
  };
  walk(nodes, [], {});
  return out;
}
const whenOf = (/** @type {Uint8Array} */ d) => new Date(Number(view(d).getBigInt64(0, true)) * 1000).toISOString().slice(0, 16).replace("T", " ");
// a device by its maker and its name, which may open with the maker's
const called = (/** @type {VsiNode | undefined} */ d) => { const maker = text(kid(d, MAKER)?.data), name = text(kid(d, DEVICE)?.data); return (name.startsWith(maker) ? name : `${maker} ${name}`).trim(); };

// what the .vsi says of its image: {um, spacing, channels: [{name, colour}], taken: [[label, text]]}
/**
 * @param {Uint8Array} vsi
 * @returns {{ um: number | null, spacing: number | null, channels: FileChannel[], taken: Field[] }}
 */
function details(vsi) {
  const nodes = tree(vsi), image = find(nodes, IMAGE);
  if (!image) throw new Error("This .vsi file holds no image details.");
  const um = double(kid(kid(image, STACK), PIXEL)?.data);
  /** @type {number | null} */
  let spacing = null;
  /** @type {FileChannel[]} */
  const channels = [], entries = /** @type {VsiNode[]} */ ([]);
  for (const dim of kids(image, DIMENSION)) for (const e of kids(dim, ENTRY)) {
    const step = kid(e, STEP);
    if (step && spacing == null) spacing = microns(step);
    const name = kid(e, NAME);
    if (!name) continue;
    const lut = kid(kid(e, LUT), VALUE)?.data, c = {};
    if (text(name.data)) c.name = text(name.data);
    if (lut?.length === 768) c.colour = "#" + [lut[767], lut[766], lut[765]].map((x) => x.toString(16).padStart(2, "0")).join("");
    channels.push(c); entries.push(e);
  }
  /** @type {Field[]} */
  let taken = [];
  // a value written wrong costs the details, never the image
  try { taken = takenFields(nodes, image, channels, entries); } catch (e) { console.warn("the file's details could not all be read:", e); }
  return { um: /** @type {number} */ (um) > 0 ? um : null, spacing: /** @type {number} */ (spacing) > 0 ? spacing : null, channels, taken };
}

/**
 * @typedef {{
 *   getEncodedBuffer(length: number): Uint8Array, decode(): void,
 *   getFrameInfo(): { width: number, height: number, componentCount: number }, getDecodedBuffer(): Uint8Array,
 *   delete(): void,
 * }} J2KDecoder
 * @typedef {{ J2KDecoder: new () => J2KDecoder }} OpenJpeg
 */
/** @type {Promise<OpenJpeg> | null} */
let openjpeg = null, openjpegFailed = 0;
/**
 * @param {Uint8Array} tile
 * @param {number} w
 * @param {number} h
 * @returns {Promise<Uint8Array>}
 */
async function decodeJ2k(tile, w, h) {
  // a load that failed is tried again by the next tile
  openjpeg ||= hostLoad("openjpeg", () => Promise.all([import(tryAgain(OPENJPEG + "openjpegwasm_decode.js/+esm", openjpegFailed)), fetch(OPENJPEG + "openjpegwasm_decode.wasm").then((r) => {
    if (!r.ok) throw new Error(`The JPEG 2000 decoder could not be fetched (${r.status}).`);
    return r.arrayBuffer();
  })])).then(([m, wasm]) => m.default({ wasmBinary: wasm, print: () => {}, printErr: () => {} }), (e) => { openjpeg = null; openjpegFailed++; throw e; });
  const codec = await openjpeg, d = new codec.J2KDecoder();
  try {
    d.getEncodedBuffer(tile.length).set(tile);
    d.decode();
    const f = d.getFrameInfo();
    if (f.width !== w || f.height !== h || f.componentCount !== 1) throw new Error("A JPEG 2000 tile does not match its image.");
    return d.getDecodedBuffer().slice();
  } finally { d.delete(); }
}

// the .ets's pixels: {W, H, Z, C, bps, planes: [channel][slice] little-endian bytes}
/**
 * @param {Uint8Array} ets
 * @returns {Promise<EtsPixels>}
 */
async function pixels(ets) {
  const v = view(ets);
  if (String.fromCharCode(...ets.subarray(0, 3)) !== "SIS") throw new Error("The .ets file is not a cellSens pixel file.");
  const dims = v.getUint32(12, true), head = v.getUint32(16, true), table = Number(v.getBigUint64(32, true)), n = v.getUint32(40, true);
  if (String.fromCharCode(...ets.subarray(head, head + 3)) !== "ETS") throw new Error("The .ets file is not a cellSens pixel file.");
  const type = v.getUint32(head + 8, true), compression = v.getUint32(head + 20, true), tw = v.getUint32(head + 28, true), th = v.getUint32(head + 32, true);
  const bps = /** @type {Record<number, number>} */ ({ 2: 1, 4: 2 })[type];
  if (!bps) throw new NotSupported(`This cellSens image stores samples of a kind the page cannot read yet (type ${type}).`, `cellSens images of sample type ${type}`);
  const stored = COMPRESSIONS[compression] || `format ${compression}`;
  if (compression !== 0 && compression !== 3) throw new NotSupported(`This cellSens image stores its pixels as ${stored}, which the page cannot read yet.`, `cellSens images stored as ${stored}`);
  if (dims !== 6) throw new NotSupported("This cellSens image is laid out in a way the page cannot read yet.", `cellSens images of ${dims} dimensions`);
  const tiles = [];
  for (let i = 0; i < n; i++) {
    const r = table + i * (4 + 4 * dims + 16), c = Array.from({ length: dims }, (_, k) => v.getUint32(r + 4 + 4 * k, true));
    tiles.push({ x: c[0], y: c[1], z: c[3], ch: c[4], more: c[2] || c[5], at: Number(v.getBigUint64(r + 4 + 4 * dims, true)), size: v.getUint32(r + 12 + 4 * dims, true) });
  }
  if (tiles.some((t) => t.more)) throw new NotSupported("This cellSens image is a tiled pyramid, which the page cannot read yet.", "cellSens tiled pyramids");
  const across = Math.max(...tiles.map((t) => t.x)) + 1, down = Math.max(...tiles.map((t) => t.y)) + 1;
  const W = across * tw, H = down * th, Z = Math.max(...tiles.map((t) => t.z)) + 1, C = Math.max(...tiles.map((t) => t.ch)) + 1;
  const planes = Array.from({ length: C }, () => Array.from({ length: Z }, () => new Uint8Array(W * H * bps)));
  for (const t of tiles) {
    const raw = ets.subarray(t.at, t.at + t.size), px = compression === 3 ? await decodeJ2k(raw, tw, th) : raw;
    if (px.length < tw * th * bps) throw new Error("A tile of this cellSens image is cut short.");
    const plane = planes[t.ch][t.z], row = tw * bps;
    for (let y = 0; y < th; y++) plane.set(px.subarray(y * row, (y + 1) * row), ((t.y * th + y) * W + t.x * tw) * bps);
  }
  return { W, H, Z, C, bps, compression, planes };
}

// the pair kept as one file: {W, H, Z, C, bps, planes, um, spacing, channels, compressed, taken}
/**
 * @param {Uint8Array} b
 * @returns {Promise<VsiImage>}
 */
export async function readPair(b) {
  const files = pairFiles(b), names = Object.keys(files || {});
  const ets = names.find((n) => /\.ets$/i.test(n));
  if (!ets) throw new Error("This cellSens image came without its pixels (its _name_ folder's .ets file).");
  const d = details(/** @type {Record<string, Uint8Array>} */ (files)[names[0]]), p = await pixels(/** @type {Record<string, Uint8Array>} */ (files)[ets]);
  const channels = Array.from({ length: p.C }, (_, k) => d.channels[k] || {});
  return { ...p, um: d.um, spacing: p.Z > 1 ? d.spacing : null, channels, compressed: p.compression === 3, taken: d.taken };
}

const CRC = (() => { const t = new Uint32Array(256); for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; t[n] = c >>> 0; } return t; })();
/** @param {Uint8Array} b */
function crc32(b) { let c = 0xffffffff; for (let i = 0; i < b.length; i++) c = CRC[(c ^ b[i]) & 255] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0; }

// a ZIP of files [{name, bytes}], stored as they are: TIFF planes barely compress, and storing keeps it quick
/**
 * @param {{ name: string, bytes: Uint8Array<ArrayBuffer> }[]} files
 * @returns {Blob}
 */
function zip(files) {
  const enc = new TextEncoder(), local = [], central = [];
  let at = 0;
  for (const f of files) {
    const name = enc.encode(f.name), crc = crc32(f.bytes), size = f.bytes.length;
    if (at + 30 + name.length + size > 2 ** 32 - 1) throw new Error("the image comes to more than 4 GB");
    const h = new Uint8Array(30 + name.length), v = new DataView(h.buffer);
    v.setUint32(0, 0x04034b50, true); v.setUint16(4, 20, true); v.setUint16(6, 0x0800, true);
    v.setUint32(14, crc, true); v.setUint32(18, size, true); v.setUint32(22, size, true); v.setUint16(26, name.length, true);
    h.set(name, 30);
    const c = new Uint8Array(46 + name.length), cv = new DataView(c.buffer);
    cv.setUint32(0, 0x02014b50, true); cv.setUint16(4, 20, true); cv.setUint16(6, 20, true); cv.setUint16(8, 0x0800, true);
    cv.setUint32(16, crc, true); cv.setUint32(20, size, true); cv.setUint32(24, size, true); cv.setUint16(28, name.length, true);
    cv.setUint32(42, at, true); c.set(name, 46);
    local.push(h, f.bytes); central.push(c);
    at += h.length + size;
  }
  const dir = central.reduce((a, b) => a + b.length, 0), end = new Uint8Array(22), ev = new DataView(end.buffer);
  ev.setUint32(0, 0x06054b50, true); ev.setUint16(8, files.length, true); ev.setUint16(10, files.length, true);
  ev.setUint32(12, dir, true); ev.setUint32(16, at, true);
  return new Blob([...local, ...central, end], { type: "application/zip" });
}
