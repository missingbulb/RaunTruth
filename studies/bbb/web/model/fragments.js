// The BBB Leakage study's fragments and added vessels as its page reads them: an item by its id, the item at a point,
// the field its areas cut, and the GT action each of the tagger's words on an item or an area is.
import { REACH, nextAdded } from "./gt_actions.js";
/** @import { Box, TaskAreas } from "../../../../web/study/study_contract.js" */
/** @import { Model, Item, ImageRef, Verdict, VerdictAction, AddAction, CheckAreaAction } from "./gt_actions.js" */
/**
 * @typedef {{x: number, y: number}} Point
 * @typedef {{readonly n: number, readonly count: number, readonly W: number, readonly H: number, readonly areaOf: (p: Point) => number, readonly box: (a: number) => Box}} Field
 */

/** @type {readonly never[]} */
const NONE = Object.freeze([]);
/** @param {Model | null | undefined} model @returns {readonly Item[]} */
export const itemsOf = (model) => (model ? [...model.fragments, ...model.added] : NONE);

// an item's ring radius on the image: half its box's longer side, between half an added vessel's reach and three
// reaches, since a fragment of a vessel network spans the field and a ring that wide marks nothing
/** @param {Item} it @returns {number} */
export const radius = (it) => ("box" in it && it.box ? Math.min(3 * REACH, Math.max(REACH / 2, Math.max(it.box[3] - it.box[0], it.box[4] - it.box[1]) / 2)) : REACH);

/** @param {Model | null | undefined} model @param {string | null | undefined} id @returns {Item | null} */
export const item = (model, id) => (id == null || !model ? null : itemsOf(model).find((x) => x.id === id) ?? null);

// the item nearest a point of the image, within reach of its ring
/** @param {Model | null | undefined} model @param {readonly [x: number, y: number]} at @param {number} reach @returns {Item | null} */
export function itemAt(model, [x, y], reach) {
  let best = null, near = Infinity;
  for (const c of itemsOf(model)) { const d = Math.hypot(c.x - x, c.y - y); if (d <= radius(c) + reach && d < near) { best = c; near = d; } }
  return best;
}

// the sandbox's areas, cut n each way, as fieldOf reads them
/** @param {{ areaAt(fx: number, fy: number, n: number): number, box(a: number, n: number, W?: number, H?: number): [number, number, number, number] }} areas @param {number | null} n @returns {Pick<TaskAreas, "areaAt" | "box">} */
export const areasCut = (areas, n) => ({ areaAt: (fx, fy) => areas.areaAt(fx, fy, n ?? 1), box: (a, W, H) => areas.box(a, n ?? 1, W, H) });

// The image cut into the shell's areas, n each way, for an image W × H: {n, count, areaOf(point), box(a)}, a box in whole
// pixels; null while there is no image or no count
/** @param {Pick<TaskAreas, "areaAt" | "box">} areas @param {number | null} n @param {{readonly W: number, readonly H: number} | null | undefined} image @returns {Field | null} */
export function fieldOf(areas, n, image) {
  if (n == null || !image?.W || !image?.H) return null;
  const { W, H } = image;
  return Object.freeze({ n, count: n * n, W, H, areaOf: (p) => areas.areaAt(p.x / W, p.y / H), box: (a) => /** @type {[number, number, number, number]} */ (areas.box(a, W, H).map(Math.ceil)) });
}

// whether (x, y) lies in area a of the field, or on the image where a is null
/** @param {Field | null} field @param {number | null} a @param {number} x @param {number} y */
export function inArea(field, a, x, y) {
  if (!field || x < 0 || y < 0 || x >= field.W || y >= field.H) return false;
  if (a == null) return true;
  const [x0, y0, x1, y1] = field.box(a);
  return x >= x0 && x < x1 && y >= y0 && y < y1;
}

// the tagger's word on an item: "yes", "no" or null to take it back
/** @param {string} id @param {Verdict | null} v @returns {VerdictAction} */
export const verdict = (id, v) => ({ type: v === "yes" ? "approve" : v === "no" ? "reject" : "undecide", item: id });
/** @param {number} v */
const r1 = (v) => Math.round(v * 10) / 10;
// a vessel added at (x, y), the tagger's own
/** @param {Model} model @param {number} x @param {number} y @returns {AddAction} */
export const added = (model, x, y) => ({ type: "add", item: nextAdded(model), to: [r1(x), r1(y)] });
// area a checked for missed vessels
/** @param {Field} field @param {number} a @returns {CheckAreaAction} */
export const checked = (field, a) => ({ type: "check-area", area: a, grid: field.n, box: field.box(a), on: true });
