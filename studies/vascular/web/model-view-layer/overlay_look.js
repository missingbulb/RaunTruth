// How the model is drawn over the image (req/vascular/model/view), each vessel by how wide it is on screen: thin, its
// centerline alone; wider, the outline of all the vessels together, so walls merge at a junction rather than cross
// into another vessel, with a faint centerline; wider still, also a circle at its steps, the width it has there.

import { OUTLINE_PX } from '../model/drawing.js';

// a vessel's radius on screen, in pixels, from which it is drawn with circles
export const CIRCLES_PX = 6;
// the outline's thickness in pixels, and how faint the centerline and the circles are inside it
const WALL_PX = 1, CENTRE_ALPHA = .45, CIRCLE_ALPHA = .5;
// the circles' spacing along a vessel, as a share of its radius, and never closer than this in pixels
const CIRCLE_STEP = .6, CIRCLE_MIN_STEP_PX = 2;
// items whose alphas round to the same of this many steps are outlined together, which bounds the layers drawn
const ALPHA_STEPS = 20;

/** @typedef {CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D} Pen */
/** @typedef {readonly (readonly number[])[]} ScreenLine */
/** @typedef {{ line: ScreenLine, r: number[] | null, tint: string, alpha: number, width: number }} OverlayItem */

// a vessel's look from its radii on screen: "line", "outline" or "circles"
/**
 * @param {readonly number[] | null | undefined} r
 * @returns {'line' | 'outline' | 'circles'}
 */
export function lookOf(r) {
  if (!r || !r.length) return 'line';
  const m = [...r].sort((a, b) => a - b)[r.length >> 1];
  return m < OUTLINE_PX ? 'line' : m < CIRCLES_PX ? 'outline' : 'circles';
}

// items: [{line: [[x, y], ...] on screen, r: its radius in screen pixels at each point or null, tint, alpha, width: its
// centerline's}]. Items sharing a tint and an alpha are outlined together; no outline is drawn inside any item.
/**
 * @param {Pen} c
 * @param {readonly OverlayItem[]} items
 */
export function drawOverlay(c, items) {
  const looks = items.map((it) => lookOf(it.r)), wide = items.filter((_, k) => looks[k] !== 'line');
  if (wide.length) {
    const inside = layer(c);
    for (const it of wide) tube(inside, it.line, /** @type {number[]} */ (it.r), 0);
    /** @type {Map<string, OverlayItem[]>} */
    const groups = new Map();
    for (const it of wide) {
      const key = `${it.tint} ${Math.round(it.alpha * ALPHA_STEPS)}`;
      if (!groups.has(key)) groups.set(key, []);
      /** @type {OverlayItem[]} */ (groups.get(key)).push(it);
    }
    for (const group of groups.values()) {
      const l = layer(c);
      l.fillStyle = group[0].tint;
      for (const it of group) tube(l, it.line, /** @type {number[]} */ (it.r), WALL_PX);
      l.globalCompositeOperation = 'destination-out';
      l.setTransform(1, 0, 0, 1, 0, 0); l.drawImage(inside.canvas, 0, 0);
      c.save(); c.setTransform(1, 0, 0, 1, 0, 0); c.globalAlpha = group[0].alpha; c.drawImage(l.canvas, 0, 0); c.restore();
    }
  }
  items.forEach((it, k) => {
    const { line, r, tint, alpha, width } = it;
    c.strokeStyle = tint; c.lineCap = 'round'; c.lineJoin = 'round';
    if (looks[k] === 'circles') {
      c.globalAlpha = alpha * CIRCLE_ALPHA; c.lineWidth = 1;
      let s = 0, next = 0;
      line.forEach((q, j) => {
        if (j) s += Math.hypot(q[0] - line[j - 1][0], q[1] - line[j - 1][1]);
        if (s < next && j < line.length - 1) return;
        c.beginPath(); c.arc(q[0], q[1], /** @type {number[]} */ (r)[j], 0, 2 * Math.PI); c.stroke();
        next = s + Math.max(CIRCLE_STEP * /** @type {number[]} */ (r)[j], CIRCLE_MIN_STEP_PX);
      });
    }
    c.globalAlpha = looks[k] === 'line' ? alpha : alpha * CENTRE_ALPHA; c.lineWidth = looks[k] === 'line' ? width : Math.min(width, 1);
    c.beginPath(); c.moveTo(line[0][0], line[0][1]); for (const q of line) c.lineTo(q[0], q[1]); c.stroke();
  });
  c.globalAlpha = 1;
}

// a canvas the size of c's, drawn on in c's own transform
/**
 * @param {Pen} c
 * @returns {OffscreenCanvasRenderingContext2D}
 */
function layer(c) {
  const l = /** @type {OffscreenCanvasRenderingContext2D} */ (new OffscreenCanvas(c.canvas.width, c.canvas.height).getContext('2d'));
  l.setTransform(c.getTransform());
  return l;
}
// a vessel filled `grow` pixels beyond its radius, its ends round
/**
 * @param {Pen} c
 * @param {ScreenLine} line
 * @param {readonly number[]} r
 * @param {number} grow
 */
function tube(c, line, r, grow) {
  const rr = r.map((v) => v + grow), left = rim(line, rr, 1), right = rim(line, rr, -1).reverse();
  c.beginPath(); [...left, ...right].forEach(([x, y], j) => (j ? c.lineTo(x, y) : c.moveTo(x, y))); c.closePath(); c.fill();
  for (const j of [0, line.length - 1]) { c.beginPath(); c.arc(line[j][0], line[j][1], rr[j], 0, 2 * Math.PI); c.fill(); }
}

// One side of a line `r` pixels out from it, at each of its points.
/**
 * @param {ScreenLine} line
 * @param {readonly number[]} r
 * @param {number} side
 * @returns {[number, number][]}
 */
export function rim(line, r, side) {
  return line.map(/** @returns {[number, number]} */ (q, k) => {
    const a = line[Math.max(k - 1, 0)], b = line[Math.min(k + 1, line.length - 1)], len = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
    return [q[0] - side * (b[1] - a[1]) / len * r[k], q[1] + side * (b[0] - a[0]) / len * r[k]];
  });
}
