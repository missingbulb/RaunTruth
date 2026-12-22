// The Microglia Finder's GT actions: pure functions the shell's action log replays, with no page and no clock. A cell is
// named by its id, which the model and the file keep: the finder's are c1, c2, … in the order it lists them, and a cell
// the tagger adds is u1, u2, …, an id no later one reuses.
//
// A run's output is {model, hints} (req/shell/study/model-schema): a microglia model's cells, each with its nucleus and
// outline (model.schema.json), its `image` beside, and no hint. The page's model is {image, size: [W, H], cells: [{id,
// x, y, r?, nucleus?, mask?, verdict?}], checked: [box], nextU}: a verdict is "yes" or "no", none while undecided; a cell
// the tagger adds is "yes" from the start, and their no removes it. A box is [x0, y0, x1, y1] in whole image pixels, x1
// and y1 not in it; `checked` covers the pixels checked for missed cells.
// The file is a model of the study's schema (model.schema.json): a person's no leaves it, and a yes is the shell's
// approve and an area looked over for missed cells the shell's checked, both the history's (`work`).

export const FORMAT = "microglia-model/2";
// the version of the model's file
export const VERSION = 2;
// the kind of omission the tagger checks an area for
const MISSED = "missed";

/** @import { Box } from "../../../../web/study/study_contract.js" */
/**
 * @typedef {{box: Box, runs: number[]}} Mask
 * @typedef {{name: string, sha256: string, width: number, height: number, um_per_px: number | null}} ImageRef
 * @typedef {{id?: string, x: number, y: number, r?: number, nucleus?: [x: number, y: number], mask?: Mask}} DocCell
 * @typedef {{approved?: string[], checked?: {kind: string, box: Box}[]}} Work
 * @typedef {{format?: string, image?: ImageRef | null, cells?: DocCell[], work?: Work}} Doc
 * @typedef {{model: Doc, hints?: {readonly [id: string]: object}} | Doc} Output
 * @typedef {"yes" | "no"} Verdict
 * @typedef {{id: string, x: number, y: number, r?: number, nucleus?: [x: number, y: number], mask?: Mask | null, verdict?: Verdict}} Cell
 * @typedef {{image: ImageRef | null, size: [W: number | null, H: number | null], cells: Cell[], checked: Box[], nextU: number}} Model
 * @typedef {"grow" | "brush" | "erase"} OutlineTool
 * @typedef {{type: "approve" | "reject" | "undecide", cell: string, id?: undefined, at?: string}} VerdictAction
 * @typedef {{type: "approve" | "unapprove", id: string, cell?: undefined, at?: string}} ApproveAction
 * @typedef {{type: "add", cell: string, to: [x: number, y: number], mask?: Mask, at?: string}} AddAction
 * @typedef {{type: "outline", cell: string, mask: Mask | null, tool: OutlineTool, at?: string}} OutlineAction
 * @typedef {{type: "check-area", area: number, grid?: number, box: Box, on: boolean, cell?: undefined, at?: string}} CheckAreaAction
 * @typedef {{type: "checked" | "unchecked", kind: string, box: Box, area?: number, cell?: undefined, at?: string}} CheckedAction
 * @typedef {VerdictAction | ApproveAction | AddAction | OutlineAction | CheckAreaAction | CheckedAction} Action
 * @typedef {{type: "run", output?: {model?: Doc, cells?: unknown[]}, cell?: undefined} | {type: "base" | "open", cell?: undefined}} ShellEntry
 * @typedef {{readonly skip: string}} Skip
 */

const GONE = { skip: "its cell is gone" }, SAME = { skip: "nothing to change" }, TAKEN = { skip: "its id is taken" };

/** @param {string} id */
const number = (id) => +String(id).slice(1);
/** @param {string} id */
const mine = (id) => String(id)[0] === "u";
/** @template {Omit<DocCell, "mask"> & {mask?: Mask | null}} C @param {C} c @returns {DocCell & Pick<C, "id">} */
const cellOf = ({ id, x, y, r, nucleus, mask }) => ({ id, x, y, ...(r != null ? { r } : {}), ...(nucleus ? { nucleus: [...nucleus] } : {}),
  ...(mask ? { mask: { box: [...mask.box], runs: [...mask.runs] } } : {}) });
/** @param {ImageRef | null | undefined} image @returns {Model["size"]} */
const sizeOf = (image) => [image?.width ?? null, image?.height ?? null];
/** @param {Output} output @returns {output is {model: Doc}} */
const isRun = (output) => !!output && typeof output === "object" && "model" in output && !!output.model && typeof output.model === "object";

// the algorithm's output as a model: its cells undecided, each with its id, c1, c2, … where it gave none; a run of
// before, its model's cells at its top, reads the same
/** @param {Output} output @returns {Model} */
export function start(output) {
  const doc = isRun(output) ? output.model : output;
  const cells = (doc.cells ?? []).map((c, k) => ({ ...cellOf(c), id: c.id ?? `c${k + 1}` }));
  return { image: doc.image ?? null, size: sizeOf(doc.image), cells, checked: [], nextU: 1 };
}

// the ids a run's hints would name the model's elements by: its cells'
/** @param {unknown} model */
export const ids = (model) => (/** @type {Doc} */ (model).cells ?? []).map((c, k) => c.id ?? `c${k + 1}`);
// a model shown outside Edit Mode is drawn from its file alone, with nothing a person did on it
export const MODEL_ONLY_VIEW = true;

// the file of an image on which no finder has run: no cell
/** @param {ImageRef} image */
export const blank = (image) => document(start({ image, cells: [] }));

// the file: the cells there, a rejected one gone
/** @param {Model} m @returns {Doc & {format: string, cells: DocCell[]}} */
export function document(m) {
  return { format: FORMAT, ...(m.image ? { image: m.image } : {}), cells: m.cells.filter((c) => c.verdict !== "no").map((c) => cellOf(c)) };
}

// what the tagger did on the model that its file does not hold: the finder's cells approved, and the areas looked over
// for missed ones
/** @param {Model} m @returns {{approved: string[], checked: {kind: string, box: number[]}[]}} */
export const work = (m) => ({ approved: m.cells.filter((c) => c.verdict === "yes" && !mine(c.id)).map((c) => c.id), checked: m.checked.map((b) => ({ kind: MISSED, box: [...b] })) });

// a model file read as the model, with the work it was handed: a cell approved or added a yes, the others undecided
/** @param {Doc} doc @returns {Model} */
export function load(doc) {
  const approved = new Set(doc.work?.approved ?? []);
  const cells = (doc.cells ?? []).map(/** @returns {Cell} */ (c, k) => { const id = c.id ?? `c${k + 1}`; return { ...cellOf(c), id, ...(mine(id) || approved.has(id) ? { verdict: "yes" } : {}) }; });
  const checked = (doc.work?.checked ?? []).filter((c) => c.kind === MISSED && c.box?.length === 4).map((c) => /** @type {Box} */ ([...c.box]));
  return { image: doc.image ?? null, size: sizeOf(doc.image), cells, checked, nextU: cells.filter((c) => mine(c.id)).reduce((n, c) => Math.max(n, number(c.id) + 1), 1) };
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
// The page hands a verdict and an area by the cell and the area; the history keeps a yes as the shell's own `approve`
// and `unapprove`, and an area looked over for missed cells as the shell's `checked` of its box. A no is the study's,
// since it takes the cell out. An action recorded already is returned as it is.
/** @param {Model} m @param {Action} a @returns {Action} */
export function recorded(m, a) {
  if (a.type === "check-area") { const { area, grid: _g, on, box, type: _t, ...rest } = a; return { ...rest, type: on ? "checked" : "unchecked", kind: MISSED, box, area }; }
  if (a.cell == null || mine(a.cell)) return a;
  const { cell, ...rest } = a;
  if (a.type === "approve") return { ...rest, type: "approve", id: cell };
  if (a.type === "undecide" && m.cells[at(m, cell)]?.verdict === "yes") return { ...rest, type: "unapprove", id: cell };
  return a;
}

// ---------- an action done ----------
/** @param {Model} m @param {string} id */
const at = (m, id) => m.cells.findIndex((c) => c.id === id);
/** @param {Model} m @param {number} k @param {Cell} c @returns {Model} */
const swap = (m, k, c) => ({ ...m, cells: m.cells.map((x, j) => (j === k ? c : x)) });
/** @param {Cell} c @returns {Cell} */
const without = ({ verdict: _, ...rest }) => rest;
// the cell an action names, by the page's word or the history's
/** @param {Action | ShellEntry} a @returns {string | undefined} */
const cellIn = (a) => ("cell" in a && a.cell != null ? a.cell : "id" in a && a.id != null ? String(a.id) : undefined);
/** @param {Model} m @param {Box} b @param {boolean} on @returns {Model | Skip} */
const area = (m, b, on) => {
  if (on) return covered(m.checked, b) ? SAME : { ...m, checked: [...m.checked, [...b]] };
  return m.checked.some((q) => meets(q, b)) ? { ...m, checked: takeOut(m.checked, b) } : SAME;
};

/** @param {Model} m @param {Action} a @returns {Model | Skip} */
function apply(m, a) {
  switch (a.type) {
    case "approve": {
      const k = at(m, cellIn(a) ?? "");
      if (k < 0) return GONE;
      return m.cells[k].verdict === "yes" ? SAME : swap(m, k, { ...m.cells[k], verdict: "yes" });
    }
    case "reject": {
      const k = at(m, a.cell);
      if (k < 0) return GONE;
      if (mine(a.cell)) return { ...m, cells: m.cells.filter((c) => c.id !== a.cell) };
      return m.cells[k].verdict === "no" ? SAME : swap(m, k, { ...m.cells[k], verdict: "no" });
    }
    case "undecide": case "unapprove": {
      const id = cellIn(a) ?? "", k = at(m, id);
      if (k < 0) return GONE;
      if (a.type === "unapprove" && m.cells[k].verdict !== "yes") return SAME;
      return mine(id) || !m.cells[k].verdict ? SAME : swap(m, k, without(m.cells[k]));
    }
    case "add": {
      if (a.cell !== `u${m.nextU}` || at(m, a.cell) >= 0) return TAKEN;
      const c = cellOf({ id: a.cell, x: a.to[0], y: a.to[1], mask: a.mask });
      return { ...m, cells: [...m.cells, { ...c, verdict: "yes" }], nextU: m.nextU + 1 };
    }
    case "outline": {
      // the cell's outline as a tool left it; none takes it away
      const k = at(m, a.cell);
      if (k < 0) return GONE;
      const { mask: was, ...rest } = m.cells[k];
      if (String([was?.box, was?.runs]) === String([a.mask?.box, a.mask?.runs])) return SAME;
      return swap(m, k, a.mask ? { ...rest, mask: { box: [...a.mask.box], runs: [...a.mask.runs] } } : rest);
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

// the id the cell added next is given
/** @param {Model} m */
export const nextAdded = (m) => `u${m.nextU}`;
export const isAdded = mine;

// ---------- how far the tagger's work has got ----------
// whether the model is final (req/shell/ground-truth/final): a verdict on every cell the finder found, and every pixel
// of the image checked for missed cells, whatever the areas it was checked in
/** @param {Model} m */
export function final(m) {
  const [W, H] = m.size ?? [];
  return !!W && !!H && m.cells.every((c) => c.verdict) && covered(m.checked, [0, 0, W, H]);
}
// how much of its tasks are done (req/setup/images-models/model-column): the mean of the cells given a verdict and the
// share of the image checked
/** @param {Model} m */
export function progress(m) {
  const [W, H] = m.size ?? [];
  const decided = m.cells.length ? m.cells.filter((c) => c.verdict).length / m.cells.length : 1;
  return (decided + (W && H ? checkedShare(m.checked, [0, 0, W, H]) : 0)) / 2;
}

// ---------- how an action reads, and where it is ----------
// the number the tagger sees: the finder's cells in its order, the added ones after them in the order added
/** @param {Model} m @param {string} id */
export function numberOf(m, id) {
  const k = at(m, id);
  return k < 0 ? null : k + 1;
}
// what each of the outline tools did, as the history says it
/** @type {Record<OutlineTool, string>} */
const TOOL_DID = { grow: "Grew", brush: "Painted", erase: "Erased" };
/** @param {Action | ShellEntry} a @param {number} [count] @param {Model | null} [model] */
export function describe(a, count = 1, model = null) {
  const id = cellIn(a), n = model && id != null ? numberOf(model, id) : null, who = n != null ? `#${n}` : mine(id ?? "") ? "an added cell" : "a cell";
  /** @param {string} one @param {string} more */
  const many = (one, more) => (count > 1 ? more : one);
  switch (a.type) {
    case "run": return `${(a.output?.model ?? a.output)?.cells?.length ?? 0} cells`;
    case "approve": return many(`Approved ${who}`, `Approved ${count} cells`);
    case "reject": return many(mine(id ?? "") ? `Removed ${who}` : `Rejected ${who}`, `Rejected ${count} cells`);
    case "undecide": case "unapprove": return many(`Took back the verdict on ${who}`, `Took back ${count} verdicts`);
    case "add": return many(`Added a cell at ${Math.round(a.to[0])}, ${Math.round(a.to[1])}`, `Added ${count} cells`);
    case "outline": return many(`${TOOL_DID[a.tool] ?? "Changed"} the outline of ${who}`, `Changed ${count} outlines`);
    case "check-area": case "checked": case "unchecked": {
      const on = a.type === "checked" || (a.type === "check-area" && a.on), where = a.area != null ? `tile ${a.area + 1}` : "a tile";
      return count > 1 ? `Judged ${count} tiles` : on ? `No missed microglia in ${where}` : `Took back no missed microglia in ${where}`;
    }
    default: return a.type;
  }
}

// a cell's box when it gives no radius: about a soma's, in image pixels
export const SOMA = 12;
// the item's box in image pixels, [x0, y0, x1, y1], from the model as it stands: null when what it names is not there
/** @param {Action} a @param {Model} m @returns {Box | null} */
export function where(a, m) {
  if (a.type === "check-area" || a.type === "checked" || a.type === "unchecked") return a.box?.length === 4 ? [...a.box] : null;
  if (a.type === "add") return a.mask ? [...a.mask.box] : [a.to[0] - SOMA, a.to[1] - SOMA, a.to[0] + SOMA, a.to[1] + SOMA];
  if (a.type === "outline" && a.mask) return [...a.mask.box];
  const id = cellIn(a), c = id != null ? m.cells[at(m, id)] : null;
  if (!c) return null;
  if (c.mask) return [...c.mask.box];
  const r = c.r ?? SOMA;
  return [c.x - r, c.y - r, c.x + r, c.y + r];
}
