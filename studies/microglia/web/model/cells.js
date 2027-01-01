// The Microglia Finder's cells as its page reads them: a cell by its id, the cell at a point, the field its areas cut,
// and the GT action each of the tagger's words on a cell or an area is.
import { SOMA, nextAdded } from "./gt_actions.js";
/** @import { Box, TaskAreas } from "../../../../web/study/study_contract.js" */
/** @import { Model, Cell, ImageRef, Verdict, VerdictAction, AddAction, CheckAreaAction } from "./gt_actions.js" */
/**
 * @typedef {{x: number, y: number}} Point
 * @typedef {{readonly n: number, readonly count: number, readonly W: number, readonly H: number, readonly areaOf: (p: Point) => number, readonly box: (a: number) => Box}} Field
 */

/** @type {readonly Cell[]} */
const NONE = Object.freeze([]);
/** @param {Model | null | undefined} model @returns {readonly Cell[]} */
export const cellsOf = (model) => model?.cells ?? NONE;

// a cell's radius, about a soma's where it gives none
/** @param {{r?: number}} c @returns {number} */
export const radius = (c) => c.r ?? SOMA;

/** @param {Model | null | undefined} model @param {string | null | undefined} id @returns {Cell | null} */
export const cell = (model, id) => (id == null || !model ? null : model.cells.find((c) => c.id === id) ?? null);

// the cell nearest a point of the image, within reach of its soma
/** @param {Model | null | undefined} model @param {readonly [x: number, y: number]} at @param {number} reach @returns {Cell | null} */
export function cellAt(model, [x, y], reach) {
  let best = null, near = Infinity;
  for (const c of cellsOf(model)) { const d = Math.hypot(c.x - x, c.y - y); if (d <= radius(c) + reach && d < near) { best = c; near = d; } }
  return best;
}

// The image cut into the shell's areas, n each way (areas: the shell's place, areaAt and box at n), for an image W × H:
// {n, count, areaOf(point), box(a)}, a box in whole pixels, as a pixel is in the area its column and row fall in; null
// while there is no image or no count
/** @param {Pick<TaskAreas, "areaAt" | "box">} areas @param {number | null} n @param {{readonly W: number, readonly H: number} | null | undefined} image @returns {Field | null} */
export function fieldOf(areas, n, image) {
  if (n == null || !image?.W || !image?.H) return null;
  const { W, H } = image;
  return Object.freeze({ n, count: n * n, W, H, areaOf: (p) => areas.areaAt(p.x / W, p.y / H), box: (a) => /** @type {[number, number, number, number]} */ (areas.box(a, W, H).map(Math.ceil)) });
}

// that field as the sandbox's code takes it, areas being the shell's areaAt and box, which are told n each time
/** @param {Pick<typeof import("../../../../web/models/gt_areas.js"), "areaAt" | "box">} areas @param {number | null} n @param {{readonly W: number, readonly H: number} | null | undefined} image @returns {Field | null} */
export const fieldIn = (areas, n, image) => fieldOf({ areaAt: (fx, fy) => areas.areaAt(fx, fy, /** @type {number} */ (n)), box: (a, W, H) => areas.box(a, /** @type {number} */ (n), W, H) }, n, image);

// whether (x, y) lies in area a of the field, or on the image where a is null
/** @param {Field | null} field @param {number | null} a @param {number} x @param {number} y */
export function inArea(field, a, x, y) {
  if (!field || x < 0 || y < 0 || x >= field.W || y >= field.H) return false;
  if (a == null) return true;
  const [x0, y0, x1, y1] = field.box(a);
  return x >= x0 && x < x1 && y >= y0 && y < y1;
}

// the image a run and a blank file name, from what the page says of it, which puts its own name and SHA in them
/** @param {{ readonly name: string, readonly W: number, readonly H: number, readonly um: number | null }} image @returns {ImageRef} */
export const imageOf = ({ name, W, H, um }) => ({ name, sha256: "", width: W, height: H, um_per_px: um || null });

// the tagger's word on a cell: "yes", "no" or null to take it back
/** @param {string} id @param {Verdict | null} v @returns {VerdictAction} */
export const verdict = (id, v) => ({ type: v === "yes" ? "approve" : v === "no" ? "reject" : "undecide", cell: id });
// a cell added at (x, y): the tagger's own, approved as it is added
/** @param {number} v */
const r1 = (v) => Math.round(v * 10) / 10;
/** @param {Model} model @param {number} x @param {number} y @returns {AddAction} */
export const added = (model, x, y) => ({ type: "add", cell: nextAdded(model), to: [r1(x), r1(y)] });
// area a checked for missed cells
/** @param {Field} field @param {number} a @returns {CheckAreaAction} */
export const checked = (field, a) => ({ type: "check-area", area: a, grid: field.n, box: field.box(a), on: true });
