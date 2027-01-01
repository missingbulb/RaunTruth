// What a name the page hands back says of the model: the vessel or the point an element drawn stands for, with where along
// it a place lies. Places are in µm, and slices.
import * as Mo from './model.js';
import { SAMPLES, samples } from './drawing.js';
import { elementOf } from './vessel_gltf.js';
/** @import { Hit } from "./drawing.js" */
/** @import { Model } from "./model.js" */

// how near an end of a segment a place on it may be said to lie
const END = .02;
/** @typedef {{ readonly x: number, readonly y: number, readonly z?: number }} Somewhere z: its slice, where it is told */

// how far along segment i the place lies, from its first point: the nearest place of its line, in depth too where the
// place has one
/** @param {Model} m @param {number} i @param {Somewhere} p @param {number} zUm */
function along(m, i, p, zUm) {
  const line = samples(m, i), deep = p.z === undefined ? 0 : zUm;
  let best = .5, far = Infinity;
  for (let k = 0; k < SAMPLES; k++) {
    const a = line[k], b = line[k + 1], v = [b.x - a.x, b.y - a.y, (b.z - a.z) * deep], w = [p.x - a.x, p.y - a.y, ((p.z ?? 0) - a.z) * deep];
    const u = Math.min(Math.max((v[0] * w[0] + v[1] * w[1] + v[2] * w[2]) / (v[0] ** 2 + v[1] ** 2 + v[2] ** 2 || 1), 0), 1);
    const d = Math.hypot(w[0] - u * v[0], w[1] - u * v[1], w[2] - u * v[2]);
    if (d < far) { far = d; best = (k + u) / SAMPLES; }
  }
  return Math.min(Math.max(best, END), 1 - END);
}

// what of model m the element named so is, {node} or {segment: i, t}; null for no such thing
/** @param {Model | null} m @param {string | null} name @param {Somewhere | null} [at] @param {number} [zUm] @returns {Hit | null} */
export function hitOf(m, name, at = null, zUm = 1) {
  const e = m && name !== null ? elementOf(name) : null;
  if (!m || !e) return null;
  if ('node' in e) return Mo.nodesOf(m).has(e.node) ? { node: e.node } : null;
  const i = m.segments.findIndex((s) => s.id === e.segment);
  return i < 0 || !Mo.live(m.segments[i]) ? null : { segment: i, t: at ? along(m, i, at, zUm) : .5 };
}
// the name of the element drawn for segment i, and for a point
/** @param {Model} m @param {number} i */
export const segmentName = (m, i) => `s${m.segments[i].id}`;
/** @param {number} id */
export const pointName = (id) => `p${id}`;
