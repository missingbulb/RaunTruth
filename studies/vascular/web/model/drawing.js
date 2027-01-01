// What drawing the vessel model takes in any view, with no page: its looks, its segments' curves, each sampled once while
// what it is drawn from holds, and a junction seen from the side.
import * as Mo from './model.js';
/** @import { AtNode, AtSegment, CurvePoint, End, Model, Segment } from "./model.js" */
/** @import { Ref } from "./gt_actions.js" */

/** @typedef {AtNode | AtSegment} Hit */

// curve samples per segment
export const SAMPLES = 8;
// The points are handles to drag, shown only once the view is zoomed this far in from the whole stack,
// so the opening picture is the vessels alone.
export const HANDLES_ZOOM = 2;

// ---------- the colours the view and its tools draw in ----------
// Each is one of the study's looks (req/setup/settings/looks), named here by its key and drawn as the shell gives it.
// The overlay draws the model in the look lines, over a channel coloured by depth in that palette's own, lines-<palette>.
const OVER_PALETTE = new Set(['turbo', 'viridis', 'plasma', 'cool']);
/** @param {string | null} depthKey */
export const overlayLook = (depthKey) => (depthKey && OVER_PALETTE.has(depthKey) ? `lines-${depthKey}` : 'lines');
// Beside the stack, depth is the stack's to show: the model is in the look beside. In Edit Mode a vessel still waiting
// for a person's verdict is drawn in a look of its own, unverified (req/vascular/model/view).
export const SURE = 'beside', UNVERIFIED = 'unverified';
// The dashes a vessel waiting for a verdict in the task at hand is drawn with, by the probability the algorithm gave it:
// dotted under a third, short dashes to two thirds, long dashes above; solid where it gave none. In CSS pixels, so they
// read apart at the stack's own zoom.
/** @param {number | undefined} p */
export const dashesOf = (p) => (p == null ? [] : p < 1 / 3 ? [2, 5] : p < 2 / 3 ? [7, 5] : [16, 5]);
// How strongly each part is drawn: a vessel beside the stack and over it, one lying mostly in a damaged area as a share of
// that, a junction waiting on a doubt's verdict, and the hatching of a damaged area.
export const SURE_ALPHA = .8, OVER_ALPHA = .7, DAMAGED_SHARE = .3, WAITING_ALPHA = .4, HATCH_ALPHA = .55;
// how wide a vessel's line is, in screen pixels: over the stack, where the model gives it no width, and one waiting for a
// verdict, whose dashes are to read
export const LINE_PX = 1.1, BARE_PX = 1.5, WAITING_PX = 1.5;
// The dashes of a dense area's box, of the area being checked and of a line being drawn, and how far apart a damaged
// area's hatching runs, in CSS pixels.
export const DENSE_DASH = [6, 4], AREA_DASH = [7, 5], DRAWING_DASH = [5, 4], HATCH_PX = 8;
// The current task's item and area: the look mark over a dark rim, which reads over any signal and any depth colour; the rim's
// colour and strength, and how much wider than the mark it is, in screen pixels.
export const RIM = '#000000', RIM_ALPHA = .7, RIM_PX = 3;

// declined vessels are never drawn
/** @param {Segment} s */
export const visible = (s) => Mo.live(s);
/**
 * @param {Model} m
 * @param {End | null | undefined} h
 */
export const waiting = (m, h) => h?.segment != null && !!m.segments[h.segment] && Mo.unanswered(m.segments[h.segment]);
// ---------- a segment's curve ----------
// A segment's samples along its curve, kept while what they are drawn from holds: where the segment's ends are and the
// points either side of it along its edge, and its radius at each end, which a junction forming or going at an end changes
// without the segment itself changing. Kept by the segment's id and told by value, so a model handed over whole, each
// segment of it a copy, has those of the one before. counted.samples: how many segments were sampled anew.
export const counted = { samples: 0 };
/** @type {Map<number, { from: readonly (number | null)[], at: CurvePoint[] }>} */
const sampled = new Map();
/**
 * @param {Model} m
 * @param {number} i
 * @returns {CurvePoint[]}
 */
export function samples(m, i) {
  const s = m.segments[i], [pa, pb] = Mo.neighbourhood(m)[i], from = /** @type {(number | null)[]} */ (Mo.segmentRadii(m, i)), points = Mo.nodesOf(m);
  for (const id of [s.a, s.b, pa, pb]) { const p = id === null ? null : points.get(id); p ? from.push(p.x, p.y, p.z) : from.push(null); }
  const id = /** @type {number} */ (s.id), had = sampled.get(id);
  if (had && had.from.length === from.length && had.from.every((v, k) => Object.is(v, from[k]))) return had.at;
  counted.samples++;
  const at = Mo.sampleSegment(m, i, SAMPLES);
  sampled.set(id, { from, at });
  return at;
}

// what an item picked on the view, {node} or {segment: i, t}, is called in an action
/**
 * @param {Model} m
 * @param {End} h
 * @returns {Ref}
 */
export const ref = (m, h) => (h.node != null ? { node: h.node } : h.point ? { point: h.point } : { segment: /** @type {number} */ (m.segments[h.segment].id), t: h.t });

// ---------- looking closer ----------
// The junction from the side: {at: where it is, in the image's pixels and slices, half: how much of the stack about it
// shows, each way, along: the way the view is level, across the straightest pair of branches through it}.
const LOOK_RADII = 8, LOOK_MIN_UM = 10;
/** @param {Model} m @param {number} id */
export function besideJunction(m, id) {
  const n = /** @type {Mo.Point} */ (Mo.nodesOf(m).get(id)), um = m.um_per_px;
  const ways = Mo.neighbours(m, id).map((k) => { const p = /** @type {Mo.Point} */ (Mo.nodesOf(m).get(k)), l = Math.hypot(p.x - n.x, p.y - n.y) || 1; return [(p.x - n.x) / l, (p.y - n.y) / l]; });
  let straightest = 2, along = 0;
  ways.forEach((a, i) => ways.slice(i + 1).forEach((b) => {
    const c = a[0] * b[0] + a[1] * b[1];
    if (c < straightest) { straightest = c; along = Math.atan2(a[1] - b[1], a[0] - b[0]); }
  }));
  return { at: { x: n.x / um, y: n.y / um, z: n.z }, half: Math.max(LOOK_RADII * (n.r || 0), LOOK_MIN_UM) / um, along };
}
