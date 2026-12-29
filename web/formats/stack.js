// What a TIFF holds, read from its first IFD and the ImageJ header in its description, and a small 3D picture of
// a stack: its planes, sampled down, turned a little and drawn brightest-first along each line of sight.
"use strict";
import { stopsAt } from "./depth_palettes.js";
import { headerUnits, unescaped } from "./length_units.js";

// {W, H, bits, spp, little, offset, compression, um (a pixel's width) and spacing (between slices), both in µm where
// scaled, else in a unit that is no known length, images, channels, slices, frames} from the start of
// a TIFF (an ArrayBuffer, the whole file or its first bytes); the ImageJ fields are null when it has no ImageJ
// header; null when it is not a TIFF
/**
 * @typedef {{
 *   W: number, H: number, bits: number, spp: number, little: boolean, offset: number, compression: number,
 *   um: number | null, scaled: boolean, images: number | null, channels: number | null, slices: number | null,
 *   frames: number | null, spacing: number | null,
 * }} TiffShape
 */
/**
 * @param {ArrayBuffer} buf
 * @returns {TiffShape | null}
 */
export function shape(buf) {
  const v = new DataView(buf), len = buf.byteLength;
  if (len < 8) return null;
  const little = v.getUint16(0) === 0x4949;
  if ((!little && v.getUint16(0) !== 0x4d4d) || v.getUint16(2, little) !== 42) return null;
  const ifd = v.getUint32(4, little);
  if (ifd + 2 > len) return null;
  /** @type {Record<number, number | string>} */
  const tags = {};
  for (let i = 0, n = v.getUint16(ifd, little); i < n; i++) {
    const e = ifd + 2 + 12 * i;
    if (e + 12 > len) break;
    const tag = v.getUint16(e, little), type = v.getUint16(e + 2, little), count = v.getUint32(e + 4, little);
    if (type === 2) {
      const at = count <= 4 ? e + 8 : v.getUint32(e + 8, little);
      if (at + count <= len) tags[tag] = new TextDecoder("latin1").decode(new Uint8Array(buf, at, count));
    } else if (type === 5) {
      const at = v.getUint32(e + 8, little);
      if (at + 8 <= len) tags[tag] = v.getUint32(at, little) / (v.getUint32(at + 4, little) || 1);
    } else {
      const one = type === 3 ? 2 : 4, at = count * one <= 4 ? e + 8 : v.getUint32(e + 8, little);
      if (at + one <= len) tags[tag] = one === 2 ? v.getUint16(at, little) : v.getUint32(at, little);
    }
  }
  const ij = typeof tags[270] === "string" && tags[270].startsWith("ImageJ=") ? tags[270] : "";
  const says = (/** @type {string} */ k) => unescaped(ij.match(new RegExp(`^${k}=(.*)$`, "m"))?.[1] || "");
  const units = headerUnits({ unit: says("unit"), zunit: says("zunit") }), step = Math.abs(Number(says("spacing"))) || null;
  const field = (/** @type {string} */ k) => { const m = ij.match(new RegExp(`^${k}=([\\d.]+)$`, "m")); return m ? +m[1] : null; };
  return {
    W: /** @type {number} */ (tags[256]), H: /** @type {number} */ (tags[257]), bits: /** @type {number} */ (tags[258]) || 1, spp: /** @type {number} */ (tags[277]) || 1, little, offset: /** @type {number} */ (tags[273]), compression: /** @type {number} */ (tags[259]) || 1,
    um: tags[282] ? 1 / /** @type {number} */ (tags[282]) * (units.across || 1) : null, scaled: !!units.across,
    images: ij ? field("images") || 1 : null, channels: field("channels"), slices: field("slices"), frames: field("frames"), spacing: step && (units.across ? units.deep && step * units.deep : step),
  };
}

// a stack's depth in pixels of a picture `shrunk` times smaller than its slices: Z slices `spacing` µm apart over
// pixels `um` µm wide, the slices as far apart as the pixels are wide while either is unknown
/**
 * @param {number} Z
 * @param {number | null | undefined} spacing
 * @param {number | null | undefined} um
 * @param {number} [shrunk]
 */
export function depthOf(Z, spacing, um, shrunk = 1) {
  return (Z * (spacing && um ? spacing / um : 1)) / shrunk;
}

// a JPEG data URL of the stack, at most SIDE pixels a side, `spacing` the slices' µm apart when the file does not say; null when its planes are not stored as ImageJ stores
// them, uncompressed one after another
/**
 * @param {ArrayBuffer} buf
 * @param {TiffShape} s
 * @param {number | null} [spacing]
 * @param {number} [SIDE]
 * @returns {string | null}
 */
export function stackPicture(buf, s, spacing = null, SIDE = 96) {
  const C = s.channels || 1, Z = s.slices || 1, by = s.bits / 8;
  if (Z < 2 || s.compression !== 1 || s.spp !== 1 || ![1, 2].includes(by) || !s.offset) return null;
  const plane = s.W * s.H * by;
  if (s.offset + C * Z * plane > buf.byteLength) return null;
  const v = new DataView(buf, s.offset);
  const px = by === 1 ? (/** @type {number} */ o) => v.getUint8(o) : (/** @type {number} */ o) => v.getUint16(o, s.little);
  // each plane sampled down to n × m, keeping each block's brightest pixel so thin bright structures stay
  const step = Math.ceil(Math.max(s.W, s.H) / SIDE), n = Math.ceil(s.W / step), m = Math.ceil(s.H / step);
  const vol = Array.from({ length: C }, () => new Float32Array(Z * n * m));
  for (let c = 0; c < C; c++) for (let z = 0; z < Z; z++) {
    const at = (z * C + c) * plane, out = vol[c], base = z * n * m;
    for (let y = 0; y < s.H; y++) for (let x = 0, row = at + y * s.W * by, j = base + ((y / step) | 0) * n; x < s.W; x++) {
      const q = px(row + x * by), k = j + ((x / step) | 0);
      if (q > out[k]) out[k] = q;
    }
  }
  const z = s.spacing || (s.scaled ? spacing : null);
  return drawVolume({ vol, Z, n, m, depth: depthOf(Z, z, s.um, step) }, TURN, SIDE).toDataURL("image/jpeg", 0.85);
}

// the turn a still picture of a stack is drawn at, in radians about the vertical axis
export const TURN = (30 * Math.PI) / 180;

// a channel's black and white points where none are set: its median and its 99.8th percentile
/** @param {Float32Array} src @returns {[number, number]} */
function stretched(src) {
  const sorted = Float32Array.from(src).sort(), lo = sorted[Math.floor(0.5 * (sorted.length - 1))];
  return [lo, Math.max(lo + 1, sorted[Math.floor(0.998 * (sorted.length - 1))])];
}

// a canvas, at most SIDE pixels a side, of a volume: per channel, Z planes of n × m (vol[c], plane-major), its
// depth in the planes' pixels, and optionally each channel's colour as [r, g, b] of 0 to 1. Turned by `turn` about the vertical axis and tilted a little, each channel drawn
// brightest-first along each line of sight in its own colour, or, given its depth palette, in that palette's colour at the
// depth of the brightest point, with the volume's edges faint. Drawn as deep as it
// is, every slice at its own depth; the canvas is the same size at every turn.
/**
 * windows: each channel's black and white points on its 0–255 scale, where they are set; palettes: each channel's depth
 * palette's eight stops, null for one in its colour
 * @typedef {{ vol: Float32Array[], Z: number, n: number, m: number, depth: number, colours?: number[][], windows?: [number, number][], palettes?: (number[][] | null)[] }} Volume
 */
/**
 * @param {Volume} volume
 * @param {number} turn
 * @param {number} [SIDE]
 * @returns {HTMLCanvasElement}
 */
export function drawVolume({ vol, Z, n, m, depth, colours, windows, palettes }, turn, SIDE = 96) {
  const C = vol.length, D = Math.max(1, depth);
  const b = (20 * Math.PI) / 180, ca = Math.cos(turn), sa = Math.sin(turn), cb = Math.cos(b), sb = Math.sin(b);
  const at = (/** @type {number} */ x, /** @type {number} */ y, /** @type {number} */ d) => { const x1 = x * ca + d * sa, z1 = -x * sa + d * ca; return [x1, y * cb - z1 * sb]; };
  // bounds that hold at every turn: the footprint's diagonal across, and the tilt's reach down
  const R = Math.hypot(n, D) / 2, W = 2 * R, H = m * cb + 2 * R * sb, x0 = -R, y0 = -(m / 2) * cb - R * sb;
  const k = SIDE / Math.max(W, H), OW = Math.max(1, Math.ceil(W * k)), OH = Math.max(1, Math.ceil(H * k));
  const COLOURS = colours || (C === 1 ? [[1, 1, 1]] : C === 2 ? [[0, 1, 0], [1, 0, 1]] : [[1, 0, 0], [0, 1, 0], [0, 0, 1], [0, 1, 1], [1, 0, 1], [1, 1, 0]]);
  const img = new Float32Array(OW * OH * 3);
  for (let c = 0; c < C; c++) {
    const src = vol[c], [lo, hi] = windows?.[c] ? [windows[c][0], Math.max(windows[c][0] + 1, windows[c][1])] : stretched(src);
    const flat = new Float32Array(OW * OH), deep = new Float32Array(OW * OH), col = COLOURS[c % COLOURS.length], stops = palettes?.[c];
    for (let z = 0; z < Z; z++) {
      const d = ((z + 0.5) * D) / Z, base = z * n * m;
      for (let y = 0; y < m; y++) for (let x = 0; x < n; x++) {
        const q = (src[base + y * n + x] - lo) / (hi - lo);
        if (q <= 0) continue;
        const [px1, py1] = at(x - n / 2, y - m / 2, d - D / 2), i = Math.min(OH - 1, ((py1 - y0) * k) | 0) * OW + Math.min(OW - 1, ((px1 - x0) * k) | 0);
        if (q > flat[i]) { flat[i] = q; deep[i] = z / Math.max(1, Z - 1); }
      }
    }
    for (let i = 0; i < flat.length; i++) {
      if (!flat[i]) continue;
      const at = stops ? stopsAt(stops, deep[i]) : col;
      for (let j = 0; j < 3; j++) img[3 * i + j] += Math.min(1, flat[i]) * at[j];
    }
  }
  const cv = document.createElement("canvas"); cv.width = OW; cv.height = OH;
  const g = /** @type {CanvasRenderingContext2D} */ (cv.getContext("2d")), data = g.createImageData(OW, OH);
  for (let i = 0; i < OW * OH; i++) { for (let j = 0; j < 3; j++) data.data[4 * i + j] = Math.min(255, 255 * img[3 * i + j]); data.data[4 * i + 3] = 255; }
  g.putImageData(data, 0, 0);
  g.strokeStyle = "rgba(255,255,255,0.35)"; g.lineWidth = 1; g.beginPath();
  /** @type {(x: number, y: number, d: number) => [number, number]} */
  const p = (x, y, d) => { const [u, w] = at(x - n / 2, y - m / 2, d - D / 2); return [(u - x0) * k, (w - y0) * k]; };
  for (const [e1, e2] of /** @type {[number, number, number][][]} */ ([[[0, 0, 0], [n, 0, 0]], [[0, m, 0], [n, m, 0]], [[0, 0, D], [n, 0, D]], [[0, m, D], [n, m, D]], [[0, 0, 0], [0, m, 0]], [[n, 0, 0], [n, m, 0]],
    [[0, 0, D], [0, m, D]], [[n, 0, D], [n, m, D]], [[0, 0, 0], [0, 0, D]], [[n, 0, 0], [n, 0, D]], [[0, m, 0], [0, m, D]], [[n, m, 0], [n, m, D]]])) {
    g.moveTo(...p(...e1)); g.lineTo(...p(...e2));
  }
  g.stroke();
  return cv;
}
