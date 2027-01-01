// The vessel model taken apart into its units of work, with no page: the junctions and the vessels (an edge from a junction
// to a junction or a tip) of a model, each with its numbers, and where a vessel lies in an area. The ground-truth tasks'
// cards and the study's GT actions both read them.
import * as Mo from './model.js';
import { samples } from './drawing.js';
/** @import { CurvePoint, Model, Place, Point, UmBox, Verdict } from "./model.js" */

/** @typedef {'junction' | 'tip' | 'point'} EndKind */
/**
 * @typedef {{ n: number, ids: number[], segments: number[], verdict?: Verdict, drawn?: true, doubt?: true, probability?: number,
 *   path: CurvePoint[], length: number, width: number | null, wmin: number | null, wmax: number | null, ends: [EndKind, EndKind] }} Vessel
 */
/**
 * @typedef {{ id: number, x: number, y: number, z: number, r?: number, branches: number, pending: boolean, neighbours: number[],
 *   crowd: number }} Junction
 */

export const CROWD_UM = 20;           // how near another junction must be to count as crowding

// {junctions, vessels} of model m: each vessel an edge with its segments, its path, a person's verdict on it, whether a
// person drew it, whether an old run marked it a doubt, the probability the algorithm gave it, and its numbers, zum the µm per slice; each junction a point where three or more
// live edges meet
/**
 * @param {Model | null} m
 * @param {number} zum
 * @returns {{ junctions: Junction[], vessels: Vessel[] }}
 */
export function build(m, zum) {
  if (!m) return { junctions: [], vessels: [] };
  let made = builds.get(m);
  if (!made) { made = apart(m); builds.set(m, made); }
  const vessels = made.vessels.map((v) => {
    let length = 0;
    for (let i = 1; i < v.path.length; i++) {
      const a = v.path[i - 1], b = v.path[i];
      length += Math.hypot(b.x - a.x, b.y - a.y, (b.z - a.z) * zum);
    }
    return { ...v, length };
  });
  return { junctions: [...made.junctions], vessels };
}
// all of it but the lengths, which alone ask how far apart the slices are
/** @type {WeakMap<Model, ReturnType<typeof apart>>} */
const builds = new WeakMap();
/** @param {Model} m */
function apart(m) {
  const deg = Mo.degrees(m), all = Mo.degrees(m, Mo.live);
  const vessels = Mo.edges(m).map(/** @returns {Omit<Vessel, 'length'>} */ (e, k) => {
    const rs = [];
    const path = e.segments.flatMap((i, j) => {
      const s = m.segments[i], pts = samples(m, i);
      // a segment may run against its edge's direction
      return (s.a === e.ids[j] ? pts : pts.toReversed()).slice(j ? 1 : 0);
    });
    for (const p of path) if (Number.isFinite(p.r)) rs.push(2 * /** @type {number} */ (p.r));
    const end = (/** @type {number} */ id) => ((all.get(id) || 0) >= 3 ? 'junction' : (all.get(id) || 0) === 1 ? 'tip' : 'point');
    return { n: k + 1, ids: e.ids, segments: e.segments, verdict: e.verdict, drawn: e.drawn, doubt: e.doubt, probability: e.probability, path,
      width: rs.length ? rs.reduce((a, b) => a + b) / rs.length : null, wmin: rs.length ? Math.min(...rs) : null, wmax: rs.length ? Math.max(...rs) : null,
      ends: [end(e.ids[0]), end(/** @type {number} */ (e.ids.at(-1)))] };
  });
  const nb = neighboursOf(m);
  const junctions = [...all].filter(([, d]) => d >= 3).map(([id, d]) => {
    const n = /** @type {Point} */ (Mo.nodesOf(m).get(id)), confirmedDeg = deg.get(id) || 0;
    return /** @type {Junction} */ ({ id, x: n.x, y: n.y, z: n.z, r: n.r, branches: d, pending: confirmedDeg < 3 || confirmedDeg !== d,
      neighbours: nb.get(id) || [] });
  });
  // how crowded each junction's surroundings are: many junctions close together hints the trace went wrong there
  const cell = (/** @type {number} */ v) => Math.floor(v / CROWD_UM), grid = new Map(), at = (/** @type {number} */ cx, /** @type {number} */ cy) => `${cx},${cy}`;
  for (const j of junctions) { const k = at(cell(j.x), cell(j.y)); grid.has(k) ? grid.get(k).push(j) : grid.set(k, [j]); }
  for (const j of junctions) {
    let crowd = 0;
    for (let dx = -1; dx <= 1; dx++) for (let dy = -1; dy <= 1; dy++)
      for (const o of grid.get(at(cell(j.x) + dx, cell(j.y) + dy)) || []) if (o !== j && Math.hypot(o.x - j.x, o.y - j.y) < CROWD_UM) crowd++;
    j.crowd = crowd;
  }
  return { junctions, vessels };
}
// every point's Mo.neighbours at once
/**
 * @param {Model} m
 * @returns {Map<number, number[]>}
 */
function neighboursOf(m) {
  const nb = new Map(), add = (/** @type {number} */ id, /** @type {number} */ k) => (nb.has(id) ? nb.get(id).push(k) : nb.set(id, [k]));
  for (const s of m.segments) if (Mo.live(s)) { add(s.a, s.b); if (s.b !== s.a) add(s.b, s.a); }
  return nb;
}

// whether a point of the model lies in an area's box (µm): lower edges in, upper edges out, and a side of the box on the
// field's edge reaching past it, as a curve running past the field is in the area at that edge
/**
 * @param {Model} m
 * @param {UmBox} box
 * @param {Place} p
 */
export function inBox(m, box, p) {
  const W = m.size_px[0] * m.um_per_px, H = m.size_px[1] * m.um_per_px, eps = .005;
  return (box.x0 <= eps || p.x >= box.x0) && (box.x1 >= W - eps || p.x < box.x1) && (box.y0 <= eps || p.y >= box.y0) && (box.y1 >= H - eps || p.y < box.y1);
}
// an area done, as the model's reviewed_regions keep it: the box through the slices [first, last], with the day and the step
/**
 * @param {UmBox} box
 * @param {[number, number]} slices
 * @param {string} on
 */
export const region = (box, slices, on) => ({ x: [box.x0, box.x1], y: [box.y0, box.y1], z: slices, on, step: 'area' });

// ---------- what a person has said of them ----------
// a junction said to be one, or that it cannot be told
/** @param {Model} m @param {number} id */
export const judged = (m, id) => Mo.checkedJunction(m, id) || Mo.unclearJunction(m, id);
// whether a vessel is asked its width: any but a doubt nobody kept
/** @param {Vessel} v */
export const asksWidth = (v) => !Mo.doubtful(v) || v.verdict === 'accepted';
// every point of a vessel, by its segments, with a width said or said not to be told; one with no point of its own has none
/** @param {Model} m @param {readonly number[]} segments */
export const widthsSaid = (m, segments) => { const own = Mo.widthPoints(m, segments); return own.length > 0 && own.every((id) => Mo.widthAt(m, id)); };
