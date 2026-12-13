// The pictures of a junction or a vessel the ground-truth tasks' cards show: the stack around the item, flattened over
// the shown slices, with the model drawn over it.
import * as Mo from '../model/model.js';
import { SAMPLES } from '../model/model_items.js';
/** @import { StudyViewer } from "../../../../web/study/study_contract.js" */
/** @import { CurvePoint, Model, Point } from "../model/model.js" */
/** @import { EndKind, Junction, Vessel } from "../model/model_items.js" */

/** @typedef {(p: { readonly x: number, readonly y: number }) => [number, number]} ToCard */
/** @typedef {(c: CanvasRenderingContext2D, at: ToCard, k: number, dpr: number) => void} Mark */

// the shell's 3D view (viewer3d.js `three`)
/** @type {StudyViewer['three'] | null} */
let V = null;
/** @param {StudyViewer['three']} view */
export function init(view) { V = view; }

const CARD_PX = 168;           // a picture, CSS pixels square, unless asked for another size
const MIN_HALF_UM = 12;        // the least the picture shows around its item, each way
// the model in green and the item in white, as the overlay draws them
const MODEL = 'rgba(0,255,0,.75)', ITEM = '#fff';
// how much a low-confidence vessel is faded against a confident one
const FADED = .4;

// ---------- a card's picture ----------
// image µm to volume pixels: the model's own size against the volume's, so binning never matters
/**
 * @param {Model} m
 * @returns {[number, number]}
 */
function scale(m) { const [, Y, X] = /** @type {{ shape: number[] }} */ (/** @type {StudyViewer['three']} */ (V).meta).shape; return [X / (m.size_px[0] * m.um_per_px), Y / (m.size_px[1] * m.um_per_px)]; }

// the stack around box (µm) drawn on canvas cv, px CSS pixels square, the model over it, then mark(c, at, k, dpr)
// byDepth: each pixel coloured by the slice it is brightest in, as bright as it is there, whatever the image box paints
/**
 * @param {HTMLCanvasElement} cv
 * @param {Model} m
 * @param {readonly number[]} box
 * @param {Mark} mark
 * @param {number} [px]
 * @param {boolean} [byDepth]
 */
function picture(cv, m, box, mark, px = CARD_PX, byDepth = false) {
  // a picture asked for in a frame that comes after the study, or its stack, has gone
  if (!V?.meta) return;
  const [, Y, X] = V.meta.shape, [sx, sy] = scale(m), vol = /** @type {NonNullable<ReturnType<StudyViewer['three']['volume']>>} */ (V.volume()), n = X * Y;
  const cx = (box[0] + box[2]) / 2, cy = (box[1] + box[3]) / 2;
  const half = Math.max(box[2] - box[0], box[3] - box[1], 2 * MIN_HALF_UM) / 2 * 1.15;
  const x0 = Math.floor((cx - half) * sx), y0 = Math.floor((cy - half) * sy), w = Math.max(1, Math.ceil(2 * half * sx)), h = Math.max(1, Math.ceil(2 * half * sy));
  const src = document.createElement('canvas'); src.width = w; src.height = h;
  const c0 = /** @type {CanvasRenderingContext2D} */ (src.getContext('2d')), img = c0.createImageData(w, h), d = img.data, { z0, z1 } = V.S;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const X0 = x0 + x, Y0 = y0 + y, o = 4 * (y * w + x);
    d[o + 3] = 255;
    if (X0 < 0 || Y0 < 0 || X0 >= X || Y0 >= Y) continue;
    let mv = -1, mz = 0;
    for (let z = z0; z <= z1; z++) { const v = vol[z * n + Y0 * X + X0]; if (v > mv) { mv = v; mz = z; } }
    const [r, g, b] = byDepth ? depthColour(V.lut2d(mv, 0), (mz - z0) / Math.max(z1 - z0, 1)) : V.lut2d(mv, (mz - z0) / Math.max(z1 - z0, 1));
    d[o] = r; d[o + 1] = g; d[o + 2] = b;
  }
  c0.putImageData(img, 0, 0);
  const dpr = window.devicePixelRatio || 1;
  cv.width = px * dpr; cv.height = px * dpr;
  const c = /** @type {CanvasRenderingContext2D} */ (cv.getContext('2d'));
  c.imageSmoothingEnabled = false;
  c.drawImage(src, 0, 0, cv.width, cv.height);
  // µm to card pixels
  const k = cv.width / (w / sx), at = /** @returns {[number, number]} */ (/** @type {{ readonly x: number, readonly y: number }} */ p) => [(p.x - x0 / sx) * k, (p.y - y0 / sy) * k];
  c.lineCap = 'round'; c.lineJoin = 'round';
  // the rest of the model, thin, so the item's neighbours are in view too
  c.strokeStyle = MODEL; c.lineWidth = dpr;
  m.segments.forEach((s, i) => {
    if (!Mo.live(s)) return;
    const a = /** @type {Point} */ (m.nodes.get(s.a)), b = /** @type {Point} */ (m.nodes.get(s.b));
    if (Math.max(a.x, b.x) < cx - half || Math.min(a.x, b.x) > cx + half || Math.max(a.y, b.y) < cy - half || Math.min(a.y, b.y) > cy + half) return;
    // a low-confidence vessel fainter
    c.globalAlpha = s.state === 'candidate' ? FADED : 1;
    const pts = Mo.sampleSegment(m, i, SAMPLES).map(at);
    c.beginPath(); c.moveTo(...pts[0]); for (const p of pts) c.lineTo(...p); c.stroke();
  });
  c.globalAlpha = 1;
  mark(c, at, k, dpr);
}

/**
 * @param {HTMLCanvasElement} cv
 * @param {Model} m
 * @param {Vessel} v
 * @param {number} px
 */
export function vesselPicture(cv, m, v, px) {
  const xs = v.path.map((p) => p.x), ys = v.path.map((p) => p.y);
  picture(cv, m, [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)], (c, at, k, dpr) => {
    // the vessel's own width, where the model gives one, as a translucent band under its centre line;
    // drawn opaque apart and laid on once, so the band's pieces never stack into beads
    if (v.width != null) {
      const band = document.createElement('canvas'); band.width = c.canvas.width; band.height = c.canvas.height;
      const b = /** @type {CanvasRenderingContext2D} */ (band.getContext('2d')); b.lineCap = 'round'; b.strokeStyle = '#fff';
      for (let i = 1; i < v.path.length; i++) {
        const p = v.path[i - 1], q = v.path[i], r = ((p.r ?? q.r ?? 0) + (q.r ?? p.r ?? 0)) / 2;
        b.lineWidth = Math.max(2 * r * k, dpr);
        b.beginPath(); b.moveTo(...at(p)); b.lineTo(...at(q)); b.stroke();
      }
      c.globalAlpha = .18; c.drawImage(band, 0, 0); c.globalAlpha = 1;
    }
    c.strokeStyle = ITEM; c.globalAlpha = .85 * (v.state === 'candidate' ? FADED : 1); c.lineWidth = dpr;
    c.beginPath(); c.moveTo(...at(v.path[0])); for (const p of v.path) c.lineTo(...at(p)); c.stroke(); c.globalAlpha = 1;
    for (const [p, e] of /** @type {[CurvePoint, EndKind][]} */ ([[v.path[0], v.ends[0]], [v.path.at(-1), v.ends[1]]])) {
      const [x, y] = at(p); c.beginPath();
      if (e === 'junction') { c.arc(x, y, 4 * dpr, 0, 2 * Math.PI); c.strokeStyle = ITEM; c.lineWidth = 1.5 * dpr; c.stroke(); }
      else { c.arc(x, y, 2.5 * dpr, 0, 2 * Math.PI); c.fillStyle = ITEM; c.fill(); }
    }
  }, px);
}

// a pixel's brightness, [r, g, b] as the image box paints it, coloured by depth: hue from red at the first slice shown
// through green to blue at the last
/**
 * @param {readonly number[]} rgb
 * @param {number} depth
 */
function depthColour(rgb, depth) {
  const v = Math.max(...rgb) / 255, h = depth * 240 / 60, x = 1 - Math.abs((h % 2) - 1);
  const [r, g, b] = h < 1 ? [1, x, 0] : h < 2 ? [x, 1, 0] : h < 3 ? [0, 1, x] : [0, x, 1];
  return [r, g, b].map((c) => Math.round(c * v * 255));
}
// a junction's half extent in its picture, µm
const junctionHalf = (/** @type {{ readonly r?: number }} */ j) => Math.max(MIN_HALF_UM, 3 * (j.r || 0)) * 1.15;
// each branch of junction j: its depth in µm over its first stretch away from j, and where it leaves the picture as a
// share of the picture's side from its top left, [0..1, 0..1]
/**
 * @param {Model} m
 * @param {Junction} j
 */
export function junctionArms(m, j) {
  const half = junctionHalf(j), out = /** @type {{ z_um: number, at: [number, number] }[]} */ ([]);
  m.segments.forEach((s, i) => {
    if (!Mo.live(s) || (s.a !== j.id && s.b !== j.id)) return;
    let pts = Mo.sampleSegment(m, i, SAMPLES);
    if (s.a !== j.id) pts = [...pts].reverse();
    const near = pts.slice(1, Math.max(2, pts.length >> 1));
    const z = near.reduce((t, p) => t + p.z, 0) / near.length;
    const far = /** @type {CurvePoint} */ (pts.find((p) => Math.max(Math.abs(p.x - j.x), Math.abs(p.y - j.y)) > half * .8) ?? pts.at(-1));
    const d = Math.hypot(far.x - j.x, far.y - j.y) || 1, reach = half * .78;
    out.push({ z_um: z * (m.z_step_um || 1), at: [.5 + (far.x - j.x) / d * reach / (2 * half), .5 + (far.y - j.y) / d * reach / (2 * half)] });
  });
  return out;
}

/**
 * @param {HTMLCanvasElement} cv
 * @param {Model} m
 * @param {Junction} j
 * @param {number} px
 * @param {boolean} [byDepth]
 */
export function junctionPicture(cv, m, j, px, byDepth = false) {
  const r = junctionHalf(j) / 1.15;
  picture(cv, m, [j.x - r, j.y - r, j.x + r, j.y + r], (c, at, k, dpr) => {
    // its branches as far as their next point, in white
    c.strokeStyle = ITEM; c.lineWidth = 1.5 * dpr;
    m.segments.forEach((s, i) => {
      if (!Mo.live(s) || (s.a !== j.id && s.b !== j.id)) return;
      c.globalAlpha = s.state === 'candidate' ? FADED : 1;
      const pts = Mo.sampleSegment(m, i, SAMPLES).map(at);
      c.beginPath(); c.moveTo(...pts[0]); for (const p of pts) c.lineTo(...p); c.stroke();
    });
    c.globalAlpha = 1;
    const [x, y] = at(j);
    c.beginPath(); c.arc(x, y, Math.max((j.r || 0) * k, 5 * dpr), 0, 2 * Math.PI); c.lineWidth = 1.5 * dpr; c.stroke();
  }, px, byDepth);
}

