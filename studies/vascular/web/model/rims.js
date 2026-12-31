// The rims of the vessel the width card asks about, as the views draw them (req/vascular/truth/widths): in µm, each its
// line moved out half the width across it, level in the slice it lies in, and a dot on each rim at each of its points, to
// drag. A dot is named for its point and its side.
import * as Mo from './model.js';
import { samples } from './drawing.js';
/** @import { CurvePoint, Model, Place } from "./model.js" */
/** @import { MarkItem, MarkWidth, WidthPoint } from "./walk.js" */

/** @typedef {{ readonly name: string, readonly id: WidthPoint, readonly at: Place, readonly centre: Place, readonly chosen: boolean }} RimDot */

// the point a dot's name says it is of; null for another name
/** @param {string | null} name @returns {number | null} */
export const rimPoint = (name) => { const [, id] = /^w(-?\d+):-?1$/.exec(name ?? '') ?? []; return id === undefined ? null : +id; };

// across the line at its point j
/** @param {readonly Place[]} l @param {number} j @returns {[number, number]} */
const normalAt = (l, j) => { const a = l[Math.max(j - 1, 0)], b = l[Math.min(j + 1, l.length - 1)], L = Math.hypot(b.x - a.x, b.y - a.y) || 1; return [-(b.y - a.y) / L, (b.x - a.x) / L]; };

/** @param {Model} m @param {MarkItem | null} item @returns {{ lines: Place[][], dots: RimDot[] }} */
export function rimsOf(m, item) {
  if (!item?.width) return { lines: [], dots: [] };
  const { segments, width: { points, chosen } } = /** @type {{ segments: number[], width: MarkWidth }} */ (item), shown = new Map(points.map((p) => [p.id, p.um / 2]));
  const at = (/** @type {number} */ id) => shown.get(id) ?? Mo.radius(m, id);
  // the radius at each end of a piece, that of its other end where it ends on a junction
  const radii = (/** @type {number} */ i) => {
    const { a, b } = m.segments[i], ja = Mo.isJunction(m, a), jb = Mo.isJunction(m, b);
    return ja && jb ? Mo.segmentRadii(m, i) : [at(ja ? b : a), at(jb ? a : b)];
  };
  const out = (/** @type {readonly CurvePoint[]} */ l, /** @type {number} */ j, /** @type {number} */ by) => { const [nx, ny] = normalAt(l, j); return { x: l[j].x + nx * by, y: l[j].y + ny * by, z: l[j].z }; };
  const lines = [-1, 1].flatMap((side) => segments.flatMap((i) => {
    const l = samples(m, i), [r1, r2] = radii(i);
    return r1 == null || r2 == null ? [] : [l.map((_, j) => out(l, j, side * (r1 + (r2 - r1) * j / (l.length - 1))))];
  }));
  const dots = points.flatMap(({ id, um }) => {
    const i = segments.find((x) => m.segments[x].a === id || m.segments[x].b === id);
    if (i === undefined) return [];
    const l = samples(m, i), j = m.segments[i].a === id ? 0 : l.length - 1;
    return [-1, 1].map((side) => ({ name: `w${id}:${side}`, id, at: out(l, j, side * um / 2), centre: l[j], chosen: id === chosen }));
  });
  return { lines, dots };
}
