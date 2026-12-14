// The BBB Leakage study's GT actions: pure functions the shell's action log replays, with no page and no clock. An item
// is named by its id, which the model and the file keep: the algorithm's fragments are f1, f2, … as it lists them, each
// one 3D connected part of the CD31 mask; a vessel the tagger adds where the algorithm missed one is u1, u2, …, an id no
// later one reuses.
//
// A run's output is {image: {name, sha256, width, height, um_per_px}, fragments: [{id, x, y, z, box, voxels, uncertain}],
// metrics}, the answer's fragments as candidates and the numbers it measured (model.schema.json). The model is {image,
// size: [W, H], fragments: [{…, verdict?}], added: [{id, x, y}], checked: [box], metrics, nextU}: a verdict is "yes" (a
// vessel) or "no" (not one), none while undecided; a vessel the tagger adds is one from the start, and their no removes
// it. A fragment's box is [x0, y0, z0, x1, y1, z1] in the stack's voxels; a checked box is [x0, y0, x1, y1] in whole
// pixels, x1 and y1 not in it.
// The file is a model of the study's schema, its pixel size beside: every fragment, `vessel` the tagger's verdict once `checked`, the
// algorithm's guess (not uncertain) before.

export const FORMAT = "bbb-model/1";

/** @import { Box } from "../../../../web/study/study_contract.js" */
/**
 * @typedef {{name: string, sha256: string, width: number, height: number, um_per_px: number | null}} ImageRef
 * @typedef {[x0: number, y0: number, z0: number, x1: number, y1: number, z1: number]} Box3
 * @typedef {{id?: string, x: number, y: number, z?: number, box?: Box3, voxels?: number, uncertain?: boolean}} FoundFragment
 * @typedef {{[name: string]: unknown}} Metrics
 * @typedef {{image?: ImageRef | null, fragments?: FoundFragment[], metrics?: Metrics | null}} Output
 * @typedef {"yes" | "no"} Verdict
 * @typedef {{id: string, x: number, y: number, z?: number, box?: Box3, voxels?: number, uncertain?: boolean, verdict?: Verdict}} Fragment
 * @typedef {{id: string, x: number, y: number}} Added
 * @typedef {Fragment | Added} Item
 * @typedef {{image: ImageRef | null, size: [W: number | null, H: number | null], fragments: Fragment[], added: Added[], checked: Box[], metrics: Metrics | null, nextU: number}} Model
 * @typedef {FoundFragment & {vessel?: boolean, checked?: boolean}} DocFragment
 * @typedef {{format?: string, image?: ImageRef | null, um?: number | null, fragments?: DocFragment[], added?: Added[], checked_areas?: Box[], metrics?: Metrics | null}} Doc
 * @typedef {{type: "approve" | "reject" | "undecide", item: string, at?: string}} VerdictAction
 * @typedef {{type: "add", item: string, to: [x: number, y: number], at?: string}} AddAction
 * @typedef {{type: "check-area", area: number, grid: number, box: Box, on: boolean, item?: undefined, at?: string}} CheckAreaAction
 * @typedef {VerdictAction | AddAction | CheckAreaAction} Action
 * @typedef {{type: "run", output?: Output, item?: undefined} | {type: "base" | "open", item?: undefined}} ShellEntry
 * @typedef {{readonly skip: string}} Skip
 */

const GONE = { skip: "its item is gone" }, SAME = { skip: "nothing to change" }, TAKEN = { skip: "its id is taken" };

/** @param {string} id */
const number = (id) => +String(id).slice(1);
/** @param {string} id */
const mine = (id) => String(id)[0] === "u";
/** @param {FoundFragment} f @param {number} k @returns {Fragment} */
const fragmentOf = (f, k) => ({ id: f.id ?? `f${k + 1}`, x: f.x, y: f.y, ...(f.z != null ? { z: f.z } : {}), ...(f.box ? { box: /** @type {Box3} */ ([...f.box]) } : {}),
  ...(f.voxels != null ? { voxels: f.voxels } : {}), uncertain: !!f.uncertain });
/** @param {ImageRef | null | undefined} image @returns {Model["size"]} */
const sizeOf = (image) => [image?.width ?? null, image?.height ?? null];

// the algorithm's output as a model: its fragments undecided
/** @param {Output} output @returns {Model} */
export function start(output) {
  return { image: output.image ?? null, size: sizeOf(output.image), fragments: (output.fragments ?? []).map(fragmentOf), added: [], checked: [], metrics: output.metrics ?? null, nextU: 1 };
}

// the file of a stack on which no algorithm has run: no fragment
/** @param {ImageRef} image */
export const blank = (image) => document(start({ image, fragments: [] }));

// the file: every fragment, vessel or not as the tagger said once checked, the vessels added and the boxes checked
/** @param {Model} m @returns {Doc & {format: string, um: number | null, fragments: (DocFragment & {vessel: boolean, checked: boolean})[], added: Added[], checked_areas: Box[]}} */
export function document(m) {
  return {
    format: FORMAT, ...(m.image ? { image: m.image } : {}), um: m.image?.um_per_px ?? null,
    fragments: m.fragments.map(({ verdict, box, ...f }) => ({ ...f, ...(box ? { box: /** @type {Box3} */ ([...box]) } : {}), vessel: verdict ? verdict === "yes" : !f.uncertain, checked: !!verdict })),
    added: m.added.map(({ id, x, y }) => ({ id, x, y })),
    checked_areas: m.checked.map((b) => [...b]),
    metrics: m.metrics,
  };
}

// a model file read as the model: a checked fragment decided as its vessel says, the others undecided
/** @param {Doc} doc @returns {Model} */
export function load(doc) {
  const fragments = (doc.fragments ?? []).map((f, k) => ({ ...fragmentOf(f, k), ...(f.checked ? { verdict: /** @type {Verdict} */ (f.vessel ? "yes" : "no") } : {}) }));
  const added = (doc.added ?? []).map(({ id, x, y }) => ({ id, x, y }));
  return { image: doc.image ?? null, size: sizeOf(doc.image), fragments, added, checked: (doc.checked_areas ?? []).map((b) => [...b]),
    metrics: doc.metrics ?? null, nextU: added.reduce((n, a) => Math.max(n, number(a.id) + 1), 1) };
}

// ---------- what is checked ----------
// the boxes cut along every edge any of them has, the pieces each [x0, y0, x1, y1]: f(piece) for each, until one says true
/** @param {readonly Box[]} boxes @param {Box} b @param {(piece: Box) => boolean} f */
function pieces(boxes, b, f) {
  /** @param {number} i @param {number} j */
  const cuts = (i, j) => [...new Set([b[i], b[j], ...boxes.flatMap((q) => [q[i], q[j]]).filter((v) => v > b[i] && v < b[j])])].sort((p, q) => p - q);
  const xs = cuts(0, 2), ys = cuts(1, 3);
  for (let i = 0; i + 1 < xs.length; i++) for (let j = 0; j + 1 < ys.length; j++) if (f([xs[i], ys[j], xs[i + 1], ys[j + 1]])) return true;
  return false;
}
/** @param {Box} q @param {number} x @param {number} y */
const inside = (q, x, y) => x >= q[0] && x < q[2] && y >= q[1] && y < q[3];
// whether every pixel of box b is in one of the boxes
/** @param {readonly Box[]} boxes @param {Box} b */
export function covered(boxes, b) {
  if (b[2] <= b[0] || b[3] <= b[1]) return true;
  return !pieces(boxes, b, (p) => !boxes.some((q) => inside(q, (p[0] + p[2]) / 2, (p[1] + p[3]) / 2)));
}
/** @param {Box} q @param {Box} b */
const meets = (q, b) => q[0] < b[2] && b[0] < q[2] && q[1] < b[3] && b[1] < q[3];
// the boxes with box b's pixels taken out of them
/** @param {readonly Box[]} boxes @param {Box} b @returns {Box[]} */
function takeOut(boxes, b) {
  return boxes.flatMap(/** @returns {Box[]} */ (q) => {
    if (!meets(q, b)) return [q];
    const [x0, y0, x1, y1] = q, cx0 = Math.max(x0, b[0]), cx1 = Math.min(x1, b[2]), cy0 = Math.max(y0, b[1]), cy1 = Math.min(y1, b[3]);
    return /** @type {Box[]} */ ([[x0, y0, x1, cy0], [x0, cy1, x1, y1], [x0, cy0, cx0, cy1], [cx1, cy0, x1, cy1]]).filter((p) => p[2] > p[0] && p[3] > p[1]);
  });
}

// ---------- an action done ----------
/** @param {Model} m @param {string} id */
const at = (m, id) => m.fragments.findIndex((f) => f.id === id);
/** @param {Model} m @param {number} k @param {Fragment} f @returns {Model} */
const swap = (m, k, f) => ({ ...m, fragments: m.fragments.map((x, j) => (j === k ? f : x)) });
/** @param {Fragment} f @returns {Fragment} */
const without = ({ verdict: _, ...rest }) => rest;

/** @param {Model} m @param {Action} a @returns {Model | Skip} */
function apply(m, a) {
  switch (a.type) {
    case "approve": case "reject": case "undecide": {
      if (mine(a.item)) {
        if (!m.added.some((x) => x.id === a.item)) return GONE;
        return a.type === "reject" ? { ...m, added: m.added.filter((x) => x.id !== a.item) } : SAME;
      }
      const k = at(m, a.item);
      if (k < 0) return GONE;
      const f = m.fragments[k], v = a.type === "approve" ? "yes" : a.type === "reject" ? "no" : undefined;
      if (f.verdict === v) return SAME;
      return swap(m, k, v ? { ...f, verdict: v } : without(f));
    }
    case "add": {
      if (a.item !== `u${m.nextU}` || m.added.some((x) => x.id === a.item)) return TAKEN;
      return { ...m, added: [...m.added, { id: a.item, x: a.to[0], y: a.to[1] }], nextU: m.nextU + 1 };
    }
    case "check-area": {
      const b = a.box;
      if (a.on) return covered(m.checked, b) ? SAME : { ...m, checked: [...m.checked, [...b]] };
      return m.checked.some((q) => meets(q, b)) ? { ...m, checked: takeOut(m.checked, b) } : SAME;
    }
    default: return { skip: "not an action of this study" };
  }
}

/** @param {Model} model @param {Action} action */
export function run(model, action) {
  return apply(model, action);
}

// the id the vessel added next is given
/** @param {Model} m */
export const nextAdded = (m) => `u${m.nextU}`;
export const isAdded = mine;

// ---------- how far the tagger's work has got ----------
// whether the model is final (req/shell/ground-truth/final): a verdict on every fragment, and every pixel of the stack's
// plane checked for missed vessels, whatever the areas it was checked in
/** @param {Model} m */
export function final(m) {
  const [W, H] = m.size ?? [];
  return !!W && !!H && m.fragments.every((f) => f.verdict) && covered(m.checked, [0, 0, W, H]);
}

// ---------- how an action reads, and where it is ----------
// the number the tagger sees: the fragments in the algorithm's order, the added vessels after them in the order added
/** @param {Model} m @param {string} id */
export function numberOf(m, id) {
  const k = mine(id) ? m.added.findIndex((x) => x.id === id) : at(m, id);
  return k < 0 ? null : (mine(id) ? m.fragments.length : 0) + k + 1;
}
/** @param {Action | ShellEntry} a @param {number} [count] @param {Model | null} [model] */
export function describe(a, count = 1, model = null) {
  const n = model && a.item != null ? numberOf(model, a.item) : null, who = n != null ? `#${n}` : mine(a.item ?? "") ? "an added vessel" : "a fragment";
  /** @param {string} one @param {string} more */
  const many = (one, more) => (count > 1 ? more : one);
  switch (a.type) {
    case "run": return `${a.output?.fragments?.length ?? 0} fragments`;
    case "approve": return many(`Said ${who} is a vessel`, `Said ${count} fragments are vessels`);
    case "reject": return many(mine(a.item ?? "") ? `Removed ${who}` : `Said ${who} is not a vessel`, `Said ${count} fragments are not vessels`);
    case "undecide": return many(`Took back the verdict on ${who}`, `Took back ${count} verdicts`);
    case "add": return many(`Added a vessel at ${Math.round(a.to[0])}, ${Math.round(a.to[1])}`, `Added ${count} vessels`);
    case "check-area": return count > 1 ? `Judged ${count} areas` : a.on ? `No missed vessel in area ${a.area + 1}` : `Took back no missed vessel in area ${a.area + 1}`;
    default: return a.type;
  }
}

// an added vessel's box half-width, and the least a fragment's has, in image pixels
export const REACH = 6;
// an item's box in image pixels, [x0, y0, x1, y1]
/** @param {Item} it @returns {Box} */
export function boxOf(it) {
  if ("box" in it && it.box) return [it.box[0], it.box[1], it.box[3], it.box[4]];
  return [it.x - REACH, it.y - REACH, it.x + REACH, it.y + REACH];
}
// the item's box in image pixels from the model as it stands: null when what it names is not there
/** @param {Action} a @param {Model} m @returns {Box | null} */
export function where(a, m) {
  if (a.type === "check-area") return a.box;
  if (a.type === "add") return [a.to[0] - REACH, a.to[1] - REACH, a.to[0] + REACH, a.to[1] + REACH];
  const it = a.item == null ? null : mine(a.item) ? m.added.find((x) => x.id === a.item) : m.fragments[at(m, a.item)];
  return it ? boxOf(it) : null;
}
