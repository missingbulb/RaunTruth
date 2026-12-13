// The Microglia Finder's GT actions: pure functions the shell's action log replays, with no page and no clock. A cell is
// named by its id, which the model and the file keep: the finder's are c1, c2, … in the order it lists them, and a cell
// the tagger adds is u1, u2, …, an id no later one reuses.
//
// A run's output is {image: {name, sha256, width, height, um_per_px}, cells: [{id?, x, y, r?, nucleus?, mask?}]}, a
// microglia model's cells as candidates, each with its nucleus and outline (model.schema.json). The model is {image,
// size: [W, H], cells: [{id, x, y, r?, nucleus?, mask?, verdict?}], checked: [box], nextU}: a verdict is
// "yes" or "no", none while undecided; a cell the tagger adds is "yes" from the start, and their no removes it. A box is
// [x0, y0, x1, y1] in whole image pixels, x1 and y1 not in it; `checked` covers the pixels checked for missed cells.
// The file is a model of the study's schema (model.schema.json): a person's no is the history's, not the file's.

export const FORMAT = "microglia-model/1";

/** @import { Box } from "../../../../web/study/study_contract.js" */
/**
 * @typedef {{box: Box, runs: number[]}} Mask
 * @typedef {{name: string, sha256: string, width: number, height: number, um_per_px: number | null}} ImageRef
 * @typedef {{id?: string, x: number, y: number, r?: number, nucleus?: [x: number, y: number], mask?: Mask}} FoundCell
 * @typedef {{image?: ImageRef | null, cells?: FoundCell[]}} Output
 * @typedef {"yes" | "no"} Verdict
 * @typedef {{id: string, x: number, y: number, r?: number, nucleus?: [x: number, y: number], mask?: Mask | null, verdict?: Verdict}} Cell
 * @typedef {{image: ImageRef | null, size: [W: number | null, H: number | null], cells: Cell[], checked: Box[], nextU: number}} Model
 * @typedef {FoundCell & {checked?: boolean}} DocCell
 * @typedef {{format?: string, image?: ImageRef | null, cells?: DocCell[], checked_areas?: Box[]}} Doc
 * @typedef {"grow" | "brush" | "erase"} OutlineTool
 * @typedef {{type: "approve" | "reject" | "undecide", cell: string, at?: string}} VerdictAction
 * @typedef {{type: "add", cell: string, to: [x: number, y: number], mask?: Mask, at?: string}} AddAction
 * @typedef {{type: "outline", cell: string, mask: Mask | null, tool: OutlineTool, at?: string}} OutlineAction
 * @typedef {{type: "check-area", area: number, grid: number, box: Box, on: boolean, cell?: undefined, at?: string}} CheckAreaAction
 * @typedef {VerdictAction | AddAction | OutlineAction | CheckAreaAction} Action
 * @typedef {{type: "run", output?: Output, cell?: undefined} | {type: "base" | "open", cell?: undefined}} ShellEntry
 * @typedef {{readonly skip: string}} Skip
 */

const GONE = { skip: "its cell is gone" }, SAME = { skip: "nothing to change" }, TAKEN = { skip: "its id is taken" };

/** @param {string} id */
const number = (id) => +String(id).slice(1);
/** @param {string} id */
const mine = (id) => String(id)[0] === "u";
/** @template {Omit<FoundCell, "mask"> & {mask?: Mask | null}} C @param {C} c @returns {FoundCell & Pick<C, "id">} */
const cellOf = ({ id, x, y, r, nucleus, mask }) => ({ id, x, y, ...(r != null ? { r } : {}), ...(nucleus ? { nucleus: [...nucleus] } : {}),
  ...(mask ? { mask: { box: [...mask.box], runs: [...mask.runs] } } : {}) });
/** @param {ImageRef | null | undefined} image @returns {Model["size"]} */
const sizeOf = (image) => [image?.width ?? null, image?.height ?? null];

// the algorithm's output as a model: its cells undecided, each with its id, c1, c2, … where it gave none
/** @param {Output} output @returns {Model} */
export function start(output) {
  const cells = (output.cells ?? []).map((c, k) => ({ ...cellOf(c), id: c.id ?? `c${k + 1}` }));
  return { image: output.image ?? null, size: sizeOf(output.image), cells, checked: [], nextU: 1 };
}

// the file of an image on which no finder has run: no cell
/** @param {ImageRef} image */
export const blank = (image) => document(start({ image, cells: [] }));

// the file: the cells there, each checked once a person approved it, and the boxes checked for missed cells
/** @param {Model} m @returns {Doc & {format: string, cells: (DocCell & {checked: boolean})[], checked_areas: Box[]}} */
export function document(m) {
  return {
    format: FORMAT, ...(m.image ? { image: m.image } : {}),
    cells: m.cells.filter((c) => c.verdict !== "no").map((c) => ({ ...cellOf(c), checked: c.verdict === "yes" })),
    checked_areas: m.checked.map((b) => [...b]),
  };
}

// a model file read as the model: a checked cell approved, the others undecided
/** @param {Doc} doc @returns {Model} */
export function load(doc) {
  const cells = (doc.cells ?? []).map(/** @returns {Cell} */ (c, k) => ({ ...cellOf(c), id: c.id ?? `c${k + 1}`, ...(c.checked ? { verdict: "yes" } : {}) }));
  return { image: doc.image ?? null, size: sizeOf(doc.image), cells, checked: (doc.checked_areas ?? []).map((b) => [...b]),
    nextU: cells.filter((c) => mine(c.id)).reduce((n, c) => Math.max(n, number(c.id) + 1), 1) };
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
const at = (m, id) => m.cells.findIndex((c) => c.id === id);
/** @param {Model} m @param {number} k @param {Cell} c @returns {Model} */
const swap = (m, k, c) => ({ ...m, cells: m.cells.map((x, j) => (j === k ? c : x)) });
/** @param {Cell} c @returns {Cell} */
const without = ({ verdict: _, ...rest }) => rest;

/** @param {Model} m @param {Action} a @returns {Model | Skip} */
function apply(m, a) {
  switch (a.type) {
    case "approve": {
      const k = at(m, a.cell);
      if (k < 0) return GONE;
      return m.cells[k].verdict === "yes" ? SAME : swap(m, k, { ...m.cells[k], verdict: "yes" });
    }
    case "reject": {
      const k = at(m, a.cell);
      if (k < 0) return GONE;
      if (mine(a.cell)) return { ...m, cells: m.cells.filter((c) => c.id !== a.cell) };
      return m.cells[k].verdict === "no" ? SAME : swap(m, k, { ...m.cells[k], verdict: "no" });
    }
    case "undecide": {
      const k = at(m, a.cell);
      if (k < 0) return GONE;
      return mine(a.cell) || !m.cells[k].verdict ? SAME : swap(m, k, without(m.cells[k]));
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
      const { mask: _, ...rest } = m.cells[k];
      return swap(m, k, a.mask ? { ...rest, mask: { box: [...a.mask.box], runs: [...a.mask.runs] } } : rest);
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

// the id the cell added next is given
/** @param {Model} m */
export const nextAdded = (m) => `u${m.nextU}`;
export const isAdded = mine;

// ---------- how far the tagger's work has got ----------
// whether the model is final (req/shell/ground-truth/final): a verdict on every cell the finder proposed, and every pixel
// of the image checked for missed cells, whatever the areas it was checked in
/** @param {Model} m */
export function final(m) {
  const [W, H] = m.size ?? [];
  return !!W && !!H && m.cells.every((c) => c.verdict) && covered(m.checked, [0, 0, W, H]);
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
  const n = model && a.cell != null ? numberOf(model, a.cell) : null, who = n != null ? `#${n}` : mine(a.cell ?? "") ? "an added cell" : "a cell";
  /** @param {string} one @param {string} more */
  const many = (one, more) => (count > 1 ? more : one);
  switch (a.type) {
    case "run": return `${a.output?.cells?.length ?? 0} candidates`;
    case "approve": return many(`Approved ${who}`, `Approved ${count} cells`);
    case "reject": return many(mine(a.cell ?? "") ? `Removed ${who}` : `Rejected ${who}`, `Rejected ${count} cells`);
    case "undecide": return many(`Took back the verdict on ${who}`, `Took back ${count} verdicts`);
    case "add": return many(`Added a cell at ${Math.round(a.to[0])}, ${Math.round(a.to[1])}`, `Added ${count} cells`);
    case "outline": return many(`${TOOL_DID[a.tool] ?? "Changed"} the outline of ${who}`, `Changed ${count} outlines`);
    case "check-area": return count > 1 ? `Judged ${count} areas` : a.on ? `No missed microglia in area ${a.area + 1}` : `Took back no missed microglia in area ${a.area + 1}`;
    default: return a.type;
  }
}

// a cell's box when it gives no radius: about a soma's, in image pixels
export const SOMA = 12;
// the item's box in image pixels, [x0, y0, x1, y1], from the model as it stands: null when what it names is not there
/** @param {Action} a @param {Model} m @returns {Box | null} */
export function where(a, m) {
  if (a.type === "check-area") return a.box;
  if (a.type === "add") return a.mask ? [...a.mask.box] : [a.to[0] - SOMA, a.to[1] - SOMA, a.to[0] + SOMA, a.to[1] + SOMA];
  if (a.type === "outline" && a.mask) return [...a.mask.box];
  const c = a.cell != null ? m.cells[at(m, a.cell)] : null;
  if (!c) return null;
  if (c.mask) return [...c.mask.box];
  const r = c.r ?? SOMA;
  return [c.x - r, c.y - r, c.x + r, c.y + r];
}
