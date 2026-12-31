// What of an image the Summary counts (req/shell/summary/mask, req/shell/data/damaged): the mask's areas, combined by
// exclusive or, but for the study's damaged areas. Areas are polygons, [[x, y], ...] in the image's pixels.

/** @typedef {readonly (readonly [x: number, y: number])[]} Outline */
/** @typedef {{ readonly areas: readonly Outline[], readonly damaged: readonly Outline[] }} Counted */

// whether x, y lies inside one polygon: a ray from it crosses the border an odd number of times
/**
 * @param {Outline} poly
 * @param {number} x
 * @param {number} y
 * @returns {boolean}
 */
export function inPolygon(poly, x, y) {
  let k = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const [xi, yi] = poly[i], [xj, yj] = poly[j];
    if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) k = !k;
  }
  return k;
}
// whether x, y lies inside the mask; everywhere is inside no mask
/** @type {(mask: readonly Outline[], x: number, y: number) => boolean} */
export const insideMask = (mask, x, y) => !mask.length || mask.reduce((k, p) => k !== inPolygon(p, x, y), false);
/** @type {(counted: Counted, x: number, y: number) => boolean} */
export const isCounted = ({ areas, damaged }, x, y) => insideMask(areas, x, y) && !damaged.some((p) => inPolygon(p, x, y));
