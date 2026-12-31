// The BBB Leakage study's GT actions: pure functions the shell's action log replays, with no page and no clock. An item
// is named by its id, which the model and the file keep: the algorithm's fragments are f1, f2, … as it lists them, each
// one 3D connected part of the CD31 mask; a vessel the tagger adds is u1, u2, …, an id no later one reuses.
//
// A run's output is {model, hints} (req/shell/study/model-schema): the model of the study's schema, its fragments each a
// vessel or not as the algorithm answered and the numbers it measured, its `image` beside; and by a fragment's id its
// hint, the reason it is worth a second look ("small"). The page's model is {image, size: [W, H], fragments: [{…,
// vessel, verdict?}], added: [{id, x, y}], checked: [box], metrics, hints, nextU}: a verdict is "yes" (a vessel) or "no"
// (not one), none while undecided; a vessel the tagger adds is one from the start, and their no removes it. A
// fragment's box is [x0, y0, z0, x1, y1, z1] in the stack's voxels; a checked box is [x0, y0, x1, y1] in whole pixels,
// x1 and y1 not in it.
// The file is a model of the study's schema, its pixel size beside: every fragment, its `vessel` the tagger's no or the
// algorithm's answer. A yes is the shell's approve and an area looked over for missed vessels the shell's checked, both
// the history's (`work`), and a hint is the run's alone.

export const FORMAT = "bbb-model/2";
// the version of the model's file
export const VERSION = 2;
// the kind of omission the tagger checks an area for
const MISSED = "missed";

/** @import { Box } from "../../../../web/study/study_contract.js" */
/**
 * @typedef {{name: string, sha256: string, width: number, height: number, um_per_px: number | null}} ImageRef
 * @typedef {[x0: number, y0: number, z0: number, x1: number, y1: number, z1: number]} Box3
 * @typedef {{id?: string, x: number, y: number, z?: number, box?: Box3, voxels?: number, vessel?: boolean}} DocFragment
 * @typedef {{[name: string]: unknown}} Metrics
 * @typedef {{reason?: string, probability?: number}} Hint
 * @typedef {{readonly [id: string]: Hint}} Hints
 * @typedef {{approved?: string[], checked?: {kind: string, box: Box}[]}} Work
 * @typedef {{format?: string, image?: ImageRef | null, um?: number | null, fragments?: DocFragment[], added?: Added[], metrics?: Metrics | null, work?: Work}} Doc
 * @typedef {{model: Doc, hints?: Hints} | Doc} Output
 * @typedef {"yes" | "no"} Verdict
 * @typedef {{id: string, x: number, y: number, z?: number, box?: Box3, voxels?: number, vessel: boolean, verdict?: Verdict}} Fragment
 * @typedef {{id: string, x: number, y: number}} Added
 * @typedef {Fragment | Added} Item
 * @typedef {{image: ImageRef | null, size: [W: number | null, H: number | null], fragments: Fragment[], added: Added[], checked: Box[], metrics: Metrics | null, hints: Hints, nextU: number}} Model
 * @typedef {{type: "approve" | "reject" | "undecide", item: string, id?: undefined, at?: string}} VerdictAction
 * @typedef {{type: "approve" | "unapprove", id: string, item?: undefined, at?: string}} ApproveAction
 * @typedef {{type: "add", item: string, to: [x: number, y: number], at?: string}} AddAction
 * @typedef {{type: "check-area", area: number, grid: number, box: Box, on: boolean, item?: undefined, at?: string}} CheckAreaAction
 * @typedef {{type: "checked" | "unchecked", kind: string, box: Box, area?: number, item?: undefined, at?: string}} CheckedAction
 * @typedef {VerdictAction | ApproveAction | AddAction | CheckAreaAction | CheckedAction} Action
 * @typedef {{type: "run", output?: {model?: Doc, fragments?: unknown[]}, item?: undefined} | {type: "base" | "open", item?: undefined}} ShellEntry
 * @typedef {{readonly skip: string}} Skip
 */

const GONE = { skip: "its item is gone" }, SAME = { skip: "nothing to change" }, TAKEN = { skip: "its id is taken" };
/** @type {Hints} */
const NO_HINTS = Object.freeze({});

/** @param {string} id */
const number = (id) => +String(id).slice(1);
/** @param {string} id */
const mine = (id) => String(id)[0] === "u";
/** @param {DocFragment} f @param {number} k @returns {Fragment} */
const fragmentOf = (f, k) => ({ id: f.id ?? `f${k + 1}`, x: f.x, y: f.y, ...(f.z != null ? { z: f.z } : {}), ...(f.box ? { box: /** @type {Box3} */ ([...f.box]) } : {}),
  ...(f.voxels != null ? { voxels: f.voxels } : {}), vessel: f.vessel !== false });
/** @param {ImageRef | null | undefined} image @returns {Model["size"]} */
const sizeOf = (image) => [image?.width ?? null, image?.height ?? null];
/** @param {Output} output @returns {output is {model: Doc, hints?: Hints}} */
const isRun = (output) => !!output && typeof output === "object" && "model" in output && !!output.model && typeof output.model === "object";

// the algorithm's output as a model: its fragments undecided, its hints beside them; a run of before, its model's
// fragments at its top, has none
/** @param {Output} output @returns {Model} */
export function start(output) {
  const doc = isRun(output) ? output.model : output;
  return { image: doc.image ?? null, size: sizeOf(doc.image), fragments: (doc.fragments ?? []).map(fragmentOf), added: [], checked: [], metrics: doc.metrics ?? null,
    hints: isRun(output) ? output.hints ?? NO_HINTS : NO_HINTS, nextU: 1 };
}

// the ids a run's hints name the model's elements by: its fragments'
/** @param {unknown} model */
export const ids = (model) => (/** @type {Doc} */ (model).fragments ?? []).map((f, k) => f.id ?? `f${k + 1}`);
// a fragment's hint, null where the run gave none
/** @param {Model} m @param {string} id @returns {Hint | null} */
export const hintOf = (m, id) => m.hints[id] ?? null;
// a model shown outside Edit Mode is drawn from its file alone, with nothing a person did on it
export const MODEL_ONLY_VIEW = true;

// the file of a stack on which no algorithm has run: no fragment
/** @param {ImageRef} image */
export const blank = (image) => document(start({ image, fragments: [] }));

// the file: every fragment, no vessel where the tagger said so and else as the algorithm answered, and the vessels added
/** @param {Model} m @returns {Doc & {format: string, um: number | null, fragments: (DocFragment & {vessel: boolean})[], added: Added[]}} */
export function document(m) {
  return {
    format: FORMAT, ...(m.image ? { image: m.image } : {}), um: m.image?.um_per_px ?? null,
    fragments: m.fragments.map(({ verdict, box, ...f }) => ({ ...f, ...(box ? { box: /** @type {Box3} */ ([...box]) } : {}), vessel: verdict ? verdict === "yes" : f.vessel })),
    added: m.added.map(({ id, x, y }) => ({ id, x, y })),
    metrics: m.metrics,
  };
}

// what the tagger did on the model that its file does not hold: the fragments they said are vessels, and the areas
// looked over for missed ones
/** @param {Model} m @returns {{approved: string[], checked: {kind: string, box: number[]}[]}} */
export const work = (m) => ({ approved: m.fragments.filter((f) => f.verdict === "yes").map((f) => f.id), checked: m.checked.map((b) => ({ kind: MISSED, box: [...b] })) });

// a model file read as the model, with the work it was handed: a fragment that is no vessel said so, one approved a
// vessel, the others undecided
/** @param {Doc} doc @returns {Model} */
export function load(doc) {
  const approved = new Set(doc.work?.approved ?? []);
  const fragments = (doc.fragments ?? []).map((f, k) => {
    const g = fragmentOf(f, k);
    return { ...g, ...(f.vessel === false ? { verdict: /** @type {Verdict} */ ("no") } : approved.has(g.id) ? { verdict: /** @type {Verdict} */ ("yes") } : {}) };
  });
  const added = (doc.added ?? []).map(({ id, x, y }) => ({ id, x, y }));
  const checked = (doc.work?.checked ?? []).filter((c) => c.kind === MISSED && c.box?.length === 4).map((c) => /** @type {Box} */ ([...c.box]));
  return { image: doc.image ?? null, size: sizeOf(doc.image), fragments, added, checked, metrics: doc.metrics ?? null, hints: NO_HINTS,
    nextU: added.reduce((n, a) => Math.max(n, number(a.id) + 1), 1) };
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
// the share of box b's area in the boxes, 0 to 1
/** @param {readonly Box[]} boxes @param {Box} b */
export function checkedShare(boxes, b) {
  const all = (b[2] - b[0]) * (b[3] - b[1]);
  if (all <= 0) return 1;
  let inBoxes = 0;
  pieces(boxes, b, (p) => { if (boxes.some((q) => inside(q, (p[0] + p[2]) / 2, (p[1] + p[3]) / 2))) inBoxes += (p[2] - p[0]) * (p[3] - p[1]); return false; });
  return inBoxes / all;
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

// ---------- an action as it is recorded ----------
// The page hands a verdict and an area by the item and the area; the history keeps a yes as the shell's own `approve`
// and `unapprove`, and an area looked over for missed vessels as the shell's `checked` of its box. A no is the study's,
// since it sets the fragment's class. An action recorded already is returned as it is.
/** @param {Model} m @param {Action} a @returns {Action} */
export function recorded(m, a) {
  if (a.type === "check-area") { const { area, grid: _g, on, box, type: _t, ...rest } = a; return { ...rest, type: on ? "checked" : "unchecked", kind: MISSED, box, area }; }
  if (a.item == null || mine(a.item)) return a;
  const { item, ...rest } = a;
  if (a.type === "approve") return { ...rest, type: "approve", id: item };
  if (a.type === "undecide" && m.fragments[at(m, item)]?.verdict === "yes") return { ...rest, type: "unapprove", id: item };
  return a;
}

// ---------- an action done ----------
/** @param {Model} m @param {string} id */
const at = (m, id) => m.fragments.findIndex((f) => f.id === id);
/** @param {Model} m @param {number} k @param {Fragment} f @returns {Model} */
const swap = (m, k, f) => ({ ...m, fragments: m.fragments.map((x, j) => (j === k ? f : x)) });
/** @param {Fragment} f @returns {Fragment} */
const without = ({ verdict: _, ...rest }) => rest;
// the item an action names, by the page's word or the history's
/** @param {Action | ShellEntry} a @returns {string | undefined} */
const itemOf = (a) => ("item" in a && a.item != null ? a.item : "id" in a && a.id != null ? String(a.id) : undefined);
/** @param {Model} m @param {Box} b @param {boolean} on @returns {Model | Skip} */
const area = (m, b, on) => {
  if (on) return covered(m.checked, b) ? SAME : { ...m, checked: [...m.checked, [...b]] };
  return m.checked.some((q) => meets(q, b)) ? { ...m, checked: takeOut(m.checked, b) } : SAME;
};

/** @param {Model} m @param {Action} a @returns {Model | Skip} */
function apply(m, a) {
  switch (a.type) {
    case "approve": case "unapprove": case "reject": case "undecide": {
      const id = itemOf(a);
      if (id == null) return GONE;
      if (mine(id)) {
        if (!m.added.some((x) => x.id === id)) return GONE;
        return a.type === "reject" ? { ...m, added: m.added.filter((x) => x.id !== id) } : SAME;
      }
      const k = at(m, id);
      if (k < 0) return GONE;
      const f = m.fragments[k], v = a.type === "approve" ? "yes" : a.type === "reject" ? "no" : undefined;
      if (a.type === "unapprove" && f.verdict !== "yes") return SAME;
      if (f.verdict === v) return SAME;
      return swap(m, k, v ? { ...f, verdict: v } : without(f));
    }
    case "add": {
      if (a.item !== `u${m.nextU}` || m.added.some((x) => x.id === a.item)) return TAKEN;
      return { ...m, added: [...m.added, { id: a.item, x: a.to[0], y: a.to[1] }], nextU: m.nextU + 1 };
    }
    case "checked": case "unchecked": return a.kind === MISSED && a.box?.length === 4 ? area(m, a.box, a.type === "checked") : { skip: "not an action of this study" };
    case "check-area": return area(m, a.box, a.on);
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
// its tasks done out of all of them (req/setup/images-models/model-column): a verdict on each fragment, each vessel added,
// and the plane checked for missed vessels, one task counted by the share of it checked
/** @param {Model} m */
export function progress(m) {
  const [W, H] = m.size ?? [];
  const done = m.fragments.filter((f) => f.verdict).length + m.added.length + (W && H ? checkedShare(m.checked, [0, 0, W, H]) : 0);
  return done / (m.fragments.length + m.added.length + 1);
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
  const id = itemOf(a), n = model && id != null ? numberOf(model, id) : null, who = n != null ? `#${n}` : mine(id ?? "") ? "an added vessel" : "a fragment";
  /** @param {string} one @param {string} more */
  const many = (one, more) => (count > 1 ? more : one);
  switch (a.type) {
    case "run": return `${(a.output?.model ?? a.output)?.fragments?.length ?? 0} fragments`;
    case "approve": return many(`Said ${who} is a vessel`, `Said ${count} fragments are vessels`);
    case "reject": return many(mine(id ?? "") ? `Removed ${who}` : `Said ${who} is not a vessel`, `Said ${count} fragments are not vessels`);
    case "undecide": case "unapprove": return many(`Took back the verdict on ${who}`, `Took back ${count} verdicts`);
    case "add": return many(`Added a vessel at ${Math.round(a.to[0])}, ${Math.round(a.to[1])}`, `Added ${count} vessels`);
    case "check-area": case "checked": case "unchecked": {
      const on = a.type === "checked" || (a.type === "check-area" && a.on), where = a.area != null ? `tile ${a.area + 1}` : "a tile";
      return count > 1 ? `Judged ${count} tiles` : on ? `No missed vessel in ${where}` : `Took back no missed vessel in ${where}`;
    }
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
  if (a.type === "check-area" || a.type === "checked" || a.type === "unchecked") return a.box?.length === 4 ? [...a.box] : null;
  if (a.type === "add") return [a.to[0] - REACH, a.to[1] - REACH, a.to[0] + REACH, a.to[1] + REACH];
  const id = itemOf(a), it = id == null ? null : mine(id) ? m.added.find((x) => x.id === id) : m.fragments[at(m, id)];
  return it ? boxOf(it) : null;
}
