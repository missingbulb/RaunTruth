// The NoR Finder's GT actions: pure functions the shell's action log replays, with no page and no clock (the time an action
// carries is its own, `at`). In the page a node is named c1, c2, … as the finder listed it and a NoR the tagger adds
// u1, u2, …; in the file and in the history each is a whole number, its own for good: the finder's are 1, 2, … and one
// added comes after them, one more than the largest the model has had (`num`, `named`). A NoR added on the image alone,
// before the finder answered, keeps its number, and the finder's are numbered after it.
//
// A run's output is {image: {name, width, height, um_per_px}, finder, finder_settings, filters, numbered, cands: [{id, i, n, x, y, bb, lines, m, fail}]}:
// the nodes the page numbers, with no pixel masks. The model is
// {meta, nodes, deleted, added: [{id, lines, approved?}], checked: [box], nextC, nextU}; a node carries `approved` once
// approved and `edited` ({length, red, width}, those the tagger moved); a rejected one is in `deleted`. A box is
// [x0, y0, x1, y1] in whole image pixels, x1 and y1 not in it; `checked` covers the pixels checked for missed NoRs.
// The file is a model of the study's schema (model.schema.json), the nodes there, each its whole-length line and its red
// rectangle (`toShape`): what the finder was unsure of and a person has not approved is the review's hint, and a
// person's no, their approvals and the areas they checked are the history's, none of them in the file (`work`).

/** @import { Box, GtActionsModule } from "../../../../web/study/study_contract.js" */
/**
 * @typedef {[x: number, y: number]} Point
 * @typedef {[Point, Point]} Segment
 * @typedef {{ length: Segment, red: Segment, width: Segment }} Lines
 * @typedef {keyof Lines} LineKey
 * @typedef {number[]} Rect [x0, y0, x1, y1] in whole image pixels, x1 and y1 not in it
 * @typedef {number[]} Shape [x1, y1, x2, y2, rx1, ry1, rx2, ry2]
 * @typedef {number[]} NodeRow [node's number, ...its Shape]
 * @typedef {{ length: number, red_length: number, width: number, red_over_length?: number, length_over_width?: number }} Measures
 * @typedef {{ name: string, sha256?: string, width: number, height: number, um_per_px: number | null, location?: object | null }} NorImage the shell says which file it is, by its SHA-256, and where it is kept, in the file it writes
 * @typedef {{ readonly [name: string]: unknown }} Settings
 */
/**
 * A node of a run's output, as the log records it.
 * @typedef {object} OutputNode
 * @property {string} [id]
 * @property {number} i
 * @property {number} n
 * @property {number} x
 * @property {number} y
 * @property {Rect} bb
 * @property {Lines} [lines]
 * @property {Measures} [m]
 * @property {string | null} [fail]
 */
/**
 * A run's output: what the finder answered, as the log records it.
 * @typedef {object} RunOutput
 * @property {NorImage} image
 * @property {string | null} finder
 * @property {Settings} finder_settings
 * @property {Settings} [filters]
 * @property {number} numbered
 * @property {readonly OutputNode[]} cands
 */
/** @typedef {Omit<RunOutput, "cands"> & { cands: (OutputNode & { id: string })[] }} IdentifiedOutput */
/** @typedef {Omit<RunOutput, "cands"> & { size: [width: number, height: number], grid?: number }} Meta */
/**
 * A finder's node in the model.
 * @typedef {object} ModelNode
 * @property {string} id
 * @property {number} i
 * @property {number} n
 * @property {number} x
 * @property {number} y
 * @property {Rect} bb
 * @property {Lines | null} [lines]
 * @property {Measures} [m]
 * @property {string | null} fail
 * @property {boolean} [approved]
 * @property {Partial<Lines>} [edited]
 */
/** @typedef {{ id: string, lines: Lines, x?: number, y?: number, approved?: boolean }} AddedNoR a NoR the tagger added */
/**
 * The log's model of the tagger's work.
 * @typedef {object} NorModel
 * @property {Meta} meta
 * @property {ModelNode[]} nodes
 * @property {ModelNode[]} deleted
 * @property {AddedNoR[]} added
 * @property {Rect[]} checked
 * @property {number} nextC
 * @property {number} nextU
 * @property {number} pre
 * @property {number} found
 */
/**
 * @typedef {"approve" | "undecide" | "unapprove" | "delete" | "set-lines" | "move" | "reset" | "add" | "check-area" | "checked" | "unchecked" | "run"} NorActionType
 */
/**
 * A GT action, as the page hands it (`cand` and `lines`, `area`) or as the history keeps it (`id` or `node`, `shape`, `box`).
 * @typedef {object} NorAction
 * @property {NorActionType} type
 * @property {string} [at]
 * @property {string} [cand]
 * @property {number} [id]
 * @property {number} [node]
 * @property {Partial<Lines>} [lines]
 * @property {Shape} [shape]
 * @property {LineKey} [line]
 * @property {Point} [to]
 * @property {number} [area]
 * @property {number} [grid]
 * @property {Readonly<Rect>} [box]
 * @property {boolean} [on]
 * @property {string} [kind]
 * @property {{ readonly cands?: readonly unknown[] }} [output]
 */
/** @typedef {{ skip: string }} Skip */
/** @typedef {{ approved: number[], checked: { kind: string, box: Rect }[] }} Work */
/** @typedef {{ image: NorImage, nodes: NodeRow[], work?: Work, format?: undefined, labels?: undefined }} NodesDoc the model's file */
/**
 * @typedef {object} OldNoR a NoR of a nor-model/1 file
 * @property {string} [id]
 * @property {number} [x]
 * @property {number} [y]
 * @property {Lines} [lines]
 * @property {boolean} [checked]
 */
/** @typedef {{ format: "nor-model/1", image: NorImage, nors?: OldNoR[], checked_areas?: Rect[], nodes?: undefined, labels?: undefined }} ModelDoc */
/**
 * @typedef {object} OldLabel a label of a norfinder-ground-truth/2 file
 * @property {number | string} [id]
 * @property {number} label
 * @property {string} [kind]
 * @property {number} x
 * @property {number} y
 * @property {Lines} [lines]
 * @property {number} [radius_px]
 */
/** @typedef {{ format: "norfinder-ground-truth/2", image: NorImage, finder?: string | null, finder_settings?: Settings, filters?: Settings, labels?: OldLabel[], nodes?: undefined }} LabelsDoc */
/**
 * A file the page saved of its whole state, a /3 one by its grid's areas.
 * @typedef {Meta & { format?: string, candidates: ModelNode[], added?: AddedNoR[], areas?: number[], grid?: number, checked?: Rect[], next?: { c?: number, u?: number }, nodes?: undefined, labels?: undefined }} StateDoc word-ban waived: the key of the old norfinder-ground-truth/3 and /4 files
 */
/** @typedef {NodesDoc | ModelDoc | LabelsDoc | StateDoc} TruthDoc a file of the model, or one saved before the schema */
/** @typedef {GtActionsModule<NorModel, NorAction, TruthDoc, RunOutput>} NorGtActions */

// the columns the common actions are written by in a history
export const COLUMNS = { add: ["node", "shape"], move: ["node", "shape"], reset: ["node"], delete: ["node"] };
// the version of the model's file
export const VERSION = 2;
// the kind of omission the tagger checks an area for
const MISSED = "missed";

/** @type {Skip} */
const GONE = { skip: "its node is gone" }, SAME = { skip: "nothing to change" }, TAKEN = { skip: "its id is taken" };
const NO_LINES = { skip: "it has no lines" };
/** @param {unknown} r @returns {r is Skip} */
const isSkip = (r) => !!r && typeof r === "object" && "skip" in r;

/** @param {string | number} id */
const number = (id) => +String(id).slice(1);
/** @param {readonly { id: string }[]} list @param {string} kind */
const largest = (list, kind) => list.reduce((n, c) => (c.id[0] === kind ? Math.max(n, number(c.id)) : n), 0);
/** @param {{ x: number, y: number }} c */
const place = (c) => `${Math.round(c.x)},${Math.round(c.y)}`;
/** @param {{ i: number }} a @param {{ i: number }} b */
const byRun = (a, b) => a.i - b.i;

// ---------- a node ----------
// the nearest tenth of a pixel, as a file and an action keep a place
/** @param {number} v */
export const tenth = (v) => Math.round(v * 10) / 10 + 0;
/** @param {readonly (readonly number[])[]} line @returns {{ o: Point, u: readonly number[], v: Point }} */
const axes = ([[x1, y1], [x2, y2]]) => { const d = Math.hypot(x2 - x1, y2 - y1), u = d > 0 ? [(x2 - x1) / d, (y2 - y1) / d] : [1, 0]; return { o: [x1, y1], u, v: [-u[1], u[0]] }; };
// A node as its file says it, [x1, y1, x2, y2, rx1, ry1, rx2, ry2]: its whole-length line, and two opposite corners of
// its red rectangle, which lies along that line. Of three lines drawn freely the rectangle is centred on the red line's
// middle, as long as the red line and as wide as the width line.
/** @param {Lines} lines @returns {Shape} */
export function toShape(lines) {
  const line = lines.length.map((p) => p.map(tenth)), { u, v } = axes(line);
  const [[a, b], [c, d]] = lines.red, mid = [(a + c) / 2, (b + d) / 2], h = Math.hypot(c - a, d - b) / 2, [[e, f], [g, k]] = lines.width, w = Math.hypot(g - e, k - f) / 2;
  /** @param {number} s @returns {number[]} */
  const corner = (s) => [mid[0] + s * (h * u[0] + w * v[0]), mid[1] + s * (h * u[1] + w * v[1])].map(tenth);
  return [...line[0], ...line[1], ...corner(-1), ...corner(1)];
}
// a place alone, with no lines: a line of no length there
/** @param {number} x @param {number} y @returns {Shape} */
const pointShape = (x, y) => [x, y, x, y, x, y, x, y].map(tenth);
// the three lines a node's shape draws, the red and the width through the rectangle's middle; null for a place alone
/** @param {Shape} shape @returns {Lines | null} */
export function fromShape(shape) {
  const [x1, y1, x2, y2, rx1, ry1, rx2, ry2] = shape;
  if (x1 === x2 && y1 === y2 && rx1 === rx2 && ry1 === ry2) return null;
  const { u, v } = axes([[x1, y1], [x2, y2]]), mid = [(rx1 + rx2) / 2, (ry1 + ry2) / 2];
  const h = ((rx2 - rx1) * u[0] + (ry2 - ry1) * u[1]) / 2, w = ((rx2 - rx1) * v[0] + (ry2 - ry1) * v[1]) / 2;
  /** @param {number} s @param {number} t @returns {Point} */
  const at = (s, t) => [mid[0] + s * u[0] + t * v[0], mid[1] + s * u[1] + t * v[1]];
  return { length: [[x1, y1], [x2, y2]], red: [at(-h, 0), at(h, 0)], width: [at(0, -w), at(0, w)] };
}
/** @param {Lines} lines */
const snapped = (lines) => fromShape(toShape(lines));
/** @param {Shape} shape @returns {Point} */
const middleOf = (shape) => [(shape[4] + shape[6]) / 2, (shape[5] + shape[7]) / 2];

// ---------- a node's number ----------
// m.pre: the NoRs added before the finder answered; m.found: the finder's nodes
/** @param {NorModel} m @param {string | number | undefined} id @returns {number | undefined} */
const num = (m, id) => { if (typeof id !== "string") return id; const k = number(id); return id[0] === "c" ? m.pre + k : k <= m.pre ? k : m.found + k; };
/** @param {NorModel} m @param {string | number | undefined} n @returns {string | undefined} */
const named = (m, n) => (typeof n !== "number" ? n : n <= m.pre ? `u${n}` : n <= m.pre + m.found ? `c${n - m.pre}` : `u${n - m.found}`);

// ---------- a run's model ----------
// The output with an id on every node, c1, c2, … in the finder's order.
/** @param {RunOutput} output @returns {IdentifiedOutput} */
export function identify(output) {
  return { ...output, cands: output.cands.map((c, k) => ({ ...c, id: `c${k + 1}` })) };
}

// The algorithm's output as a model. An output whose nodes have ids keeps them (the page stamps them as the run is
// recorded, so that the history the lab reads has them); one without is given them. A node's lines are as its file keeps them:
// to the tenth of a pixel, the red and the width along and across its length.
/** @param {RunOutput} output @returns {NorModel} */
export function start(output) {
  const given = output.cands.length > 0 && output.cands.every((c) => c.id != null);
  const { cands: rows } = /** @type {IdentifiedOutput} */ (given ? output : identify(output));
  const { cands: _, ...rest } = output;
  /** @type {Meta} */
  const meta = { ...rest, size: [rest.image.width, rest.image.height] };
  /** @type {ModelNode[]} */
  const fresh = rows.map(({ id, i, n, x, y, bb, lines, m, fail }) => ({ id, i, n, x, y, bb: [...bb], ...(lines ? { lines: snapped(lines), m: /** @type {Measures} */ ({ ...m }) } : {}), fail: fail ?? null }));
  return { meta, nodes: fresh, deleted: [], added: [], checked: [], nextU: 1, nextC: largest(rows, "c") + 1, pre: 0, found: largest(rows, "c") };
}

// the file of an image on which no finder has run, with no NoR: what the log starts from when a NoR is added before Find Nodes
/** @param {NorImage} image @returns {NodesDoc} */
export const blank = (image) => document(start({ image, finder: null, finder_settings: {}, filters: {}, numbered: 0, cands: [] }));

// ---------- the model and its file ----------
/** @param {ModelNode} c */
const isNoR = (c) => c.fail == null || !!c.approved;
/** @param {NorModel} m @param {string} id @param {number} x @param {number} y @param {Lines | null | undefined} lines @returns {NodeRow} */
const node = (m, id, x, y, lines) => [/** @type {number} */ (num(m, id)), ...(lines ? toShape(lines) : pointShape(x, y))];
/** @param {ModelNode} c @returns {Lines | null} */
const linesNow = (c) => (c.lines || c.edited ? /** @type {Lines} */ ({ ...c.lines, ...c.edited }) : null);

// the file: the nodes there, the finder's in its order and then those added, with the image the shell keeps beside
// them; no clock in it, and none of what a person did on it
/** @param {NorModel} model @returns {NodesDoc} */
export function document(model) {
  return { image: model.meta.image,
    nodes: [...model.nodes.filter(isNoR).map((c) => node(model, c.id, c.x, c.y, linesNow(c))), ...model.added.map((a) => node(model, a.id, /** @type {number} */ (a.x), /** @type {number} */ (a.y), a.lines))] };
}

// what a person did on the model that its file does not hold: the nodes approved, and the boxes checked for a missed NoR
/** @param {NorModel} model @returns {Work} */
export const work = (model) => ({ approved: /** @type {number[]} */ ([...model.nodes.filter((c) => c.approved), ...model.added.filter((a) => a.approved)].map((c) => num(model, c.id))),
  checked: model.checked.map((b) => ({ kind: MISSED, box: [...b] })) });

/** @param {Segment} segment */
const dist = ([[a, b], [c, d]]) => Math.hypot(c - a, d - b);
/** @param {Partial<Lines>} lines @returns {[x0: number, y0: number, x1: number, y1: number]} */
const boxOf = (lines) => { const pts = Object.values(lines).flat(); return [Math.min(...pts.map((p) => p[0])), Math.min(...pts.map((p) => p[1])), Math.max(...pts.map((p) => p[0])), Math.max(...pts.map((p) => p[1]))]; };
/** @param {Lines} lines @returns {Measures} */
const measuresOf = (lines) => ({ length: dist(lines.length), red_length: dist(lines.red), width: dist(lines.width) });

// the file read again as the model, with the work done on it where the shell hands that (`work`): each node a
// node under its number, in the file's order, numbered top to bottom for the tagger; who made a node the file
// does not say, and the next added comes after the largest it holds. A file that holds no nodes is refused.
/** @param {NodesDoc} doc @returns {NorModel} */
export function load(doc) {
  if (!Array.isArray(doc?.nodes)) throw new Error("this is not a NoR model file: it holds no nodes");
  const { width, height } = doc.image ?? {}, approved = new Set(doc.work?.approved ?? []);
  const found = doc.nodes.map(([n, ...shape], i) => {
    const lines = fromShape(shape), [x, y] = middleOf(shape);
    return { id: `c${n}`, i, x, y, bb: lines ? boxOf(lines).map(Math.round) : [x - 8, y - 8, x + 8, y + 8].map(Math.round), ...(lines ? { lines, m: measuresOf(lines) } : {}), fail: null, ...(approved.has(n) ? { approved: true } : {}) };
  });
  const rank = new Map([...found].sort((a, b) => a.y - b.y || a.x - b.x).map((c, k) => [c.i, k + 1]));
  const last = largest(found, "c");
  return { meta: { image: doc.image, size: [width, height], finder: null, finder_settings: {}, filters: {}, numbered: found.length },
    nodes: found.map((c) => ({ ...c, n: /** @type {number} */ (rank.get(c.i)) })), deleted: [], added: [],
    checked: (doc.work?.checked ?? []).filter((c) => c.kind === MISSED).map((c) => [...c.box]), nextC: last + 1, nextU: 1, pre: 0, found: last };
}

// ---------- what is checked ----------
// the boxes cut along every edge any of them has, the pieces each [x0, y0, x1, y1]: f(piece) for each, until one says true
/** @param {readonly Rect[]} boxes @param {readonly number[]} b @param {(piece: Rect) => boolean} f */
function pieces(boxes, b, f) {
  const xs = [...new Set([b[0], b[2], ...boxes.flatMap((q) => [q[0], q[2]]).filter((v) => v > b[0] && v < b[2])])].sort((p, q) => p - q);
  const ys = [...new Set([b[1], b[3], ...boxes.flatMap((q) => [q[1], q[3]]).filter((v) => v > b[1] && v < b[3])])].sort((p, q) => p - q);
  for (let i = 0; i + 1 < xs.length; i++) for (let j = 0; j + 1 < ys.length; j++) if (f([xs[i], ys[j], xs[i + 1], ys[j + 1]])) return true;
  return false;
}
/** @param {Rect} q @param {number} x @param {number} y */
const inside = (q, x, y) => x >= q[0] && x < q[2] && y >= q[1] && y < q[3];
// whether every pixel of box b is in one of the boxes
/** @param {readonly Rect[]} boxes @param {readonly number[]} b */
export function covered(boxes, b) {
  if (b[2] <= b[0] || b[3] <= b[1]) return true;
  return !pieces(boxes, b, (p) => !boxes.some((q) => inside(q, (p[0] + p[2]) / 2, (p[1] + p[3]) / 2)));
}
// the share of box b's area in the boxes, 0 to 1
/** @param {readonly Rect[]} boxes @param {Rect} b */
export function checkedShare(boxes, b) {
  const all = (b[2] - b[0]) * (b[3] - b[1]);
  if (all <= 0) return 1;
  let inBoxes = 0;
  pieces(boxes, b, (p) => { if (boxes.some((q) => inside(q, (p[0] + p[2]) / 2, (p[1] + p[3]) / 2))) inBoxes += (p[2] - p[0]) * (p[3] - p[1]); return false; });
  return inBoxes / all;
}
/** @param {Rect} q @param {Rect} b */
const meets = (q, b) => q[0] < b[2] && b[0] < q[2] && q[1] < b[3] && b[1] < q[3];
// the boxes with box b's pixels taken out of them
/** @param {readonly Rect[]} boxes @param {Rect} b @returns {Rect[]} */
function takeOut(boxes, b) {
  return boxes.flatMap((q) => {
    if (!meets(q, b)) return [q];
    const [x0, y0, x1, y1] = q, cx0 = Math.max(x0, b[0]), cx1 = Math.min(x1, b[2]), cy0 = Math.max(y0, b[1]), cy1 = Math.min(y1, b[3]);
    return [[x0, y0, x1, cy0], [x0, cy1, x1, y1], [x0, cy0, cx0, cy1], [cx1, cy0, x1, cy1]].filter((p) => p[2] > p[0] && p[3] > p[1]);
  });
}

// ---------- an action done ----------
// level lines centred on a place that the tagger adds a NoR at are the page's to make; an added NoR's own are its lines
/** @typedef {{ node: ModelNode, where: "nodes" | "deleted", k: number }} Found */
/** @param {NorModel} m @param {string | number | undefined} id @returns {Found | null} */
const finder = (m, id) => {
  const k = m.nodes.findIndex((c) => c.id === id);
  if (k >= 0) return { node: m.nodes[k], where: "nodes", k };
  const d = m.deleted.findIndex((c) => c.id === id);
  return d >= 0 ? { node: m.deleted[d], where: "deleted", k: d } : null;
};
/** @param {NorModel} m @param {string | number | undefined} id */
const addedAt = (m, id) => m.added.findIndex((a) => a.id === id);
/** @template T @param {readonly T[]} list @param {number} k @param {T} c */
const swap = (list, k, c) => list.map((x, j) => (j === k ? c : x));
/** @template {{ approved?: boolean }} T @param {T} c @returns {Omit<T, "approved">} */
const without = ({ approved: _a, ...rest }) => rest;

// a finder's node put back among those that remain, with `change` applied
/** @param {NorModel} m @param {string | undefined} id @param {(c: ModelNode) => ModelNode} change @returns {NorModel} */
function restored(m, id, change) {
  const f = /** @type {Found} */ (finder(m, id));
  if (f.where === "nodes") return { ...m, nodes: swap(m.nodes, f.k, change(f.node)) };
  return { ...m, deleted: m.deleted.filter((c) => c.id !== id), nodes: [...m.nodes, change(f.node)].sort(byRun) };
}

// ---------- an action as it is recorded ----------
// The page hands an action by the node's name and its lines; the history keeps it as the file would: the node's
// number, its shape to the tenth of a pixel, an approval the shell's own `approve` and `unapprove`, an area looked over
// for missed NoRs the shell's `checked` of its box. Lines moved are the node's whole shape after the move. An action
// recorded already is returned as it is, and so is one whose node is gone.
/** @param {NorModel} m @param {string | undefined} id @returns {Lines | null} */
const fullLines = (m, id) => {
  const k = addedAt(m, id);
  if (k >= 0) return m.added[k].lines;
  const f = finder(m, id);
  return f ? linesNow(f.node) : null;
};
/** @param {NorModel} m @param {NorAction} a @returns {NorAction} */
export function recorded(m, a) {
  const { cand, lines, to: _to, area, grid: _grid, on, box, ...rest } = a;
  switch (a.type) {
    case "approve": return cand == null ? a : { ...rest, id: num(m, cand) };
    case "undecide": return { ...rest, type: "unapprove", id: num(m, cand) };
    case "delete": return cand == null ? a : { ...rest, node: num(m, cand) };
    case "set-lines": {
      if (!lines) return { ...rest, type: "reset", node: num(m, cand) };
      const all = { ...fullLines(m, cand), ...lines };
      // which line the tagger took hold of, where it was one, is said beside the shape: the history reads by it
      const keys = Object.keys(lines);
      return all.length && all.red && all.width ? { ...rest, type: "move", node: num(m, cand), shape: toShape(/** @type {Lines} */ (all)), ...(keys.length === 1 && { line: /** @type {LineKey} */ (keys[0]) }) } : a;
    }
    case "add": return cand == null || !lines ? a : { ...rest, node: num(m, cand), shape: toShape(/** @type {Lines} */ (lines)) };
    case "check-area": return { ...rest, type: on ? "checked" : "unchecked", kind: MISSED, box, ...(area != null && { area }) };
    default: return a;
  }
}

/** @param {NorModel} m @param {NorAction} a @returns {NorModel | Skip} */
function apply(m, a) {
  switch (a.type) {
    case "approve": {
      const id = named(m, a.id), k = addedAt(m, id);
      if (k >= 0) return m.added[k].approved ? SAME : { ...m, added: swap(m.added, k, { ...m.added[k], approved: true }) };
      const f = finder(m, id);
      if (!f) return GONE;
      return f.where === "nodes" && f.node.approved ? SAME : restored(m, id, (c) => ({ ...c, approved: true }));
    }
    case "unapprove": {
      const id = named(m, a.id), k = addedAt(m, id);
      if (k >= 0) return m.added[k].approved ? { ...m, added: swap(m.added, k, without(m.added[k])) } : SAME;
      const f = finder(m, id);
      if (!f) return GONE;
      return f.where === "nodes" && !f.node.approved ? SAME : restored(m, id, without);
    }
    case "delete": {
      const id = named(m, a.node), k = addedAt(m, id);
      if (k >= 0) return { ...m, added: m.added.filter((x) => x.id !== id) };
      const f = finder(m, id);
      if (!f) return GONE;
      if (f.where === "deleted") return SAME;
      return { ...m, nodes: m.nodes.filter((c) => c.id !== id), deleted: [...m.deleted, without(f.node)].sort(byRun) };
    }
    case "reset": {
      const id = named(m, a.node);
      if (addedAt(m, id) >= 0) return NO_LINES;
      const f = finder(m, id);
      if (!f) return GONE;
      if (!f.node.lines) return NO_LINES;
      if (!f.node.edited) return SAME;
      const { edited: _e, ...rest } = f.node;
      return { ...m, [f.where]: swap(m[f.where], f.k, rest) };
    }
    case "move": {
      const id = named(m, a.node), k = addedAt(m, id), lines = a.shape ? fromShape(a.shape) : null;
      if (k >= 0) {
        if (!lines) return NO_LINES;
        return JSON.stringify(lines) === JSON.stringify(m.added[k].lines) ? SAME : { ...m, added: swap(m.added, k, { ...m.added[k], lines }) };
      }
      const f = finder(m, id);
      if (!f) return GONE;
      if (!f.node.lines || !lines) return NO_LINES;
      // the lines the tagger's shape draws otherwise than the finder's
      const moved = Object.fromEntries(Object.entries(lines).filter(([key, seg]) => JSON.stringify(seg) !== JSON.stringify(/** @type {Record<string, Segment>} */ (f.node.lines)[key])));
      const { edited: _e, ...rest } = f.node;
      const now = Object.keys(moved).length ? { ...rest, edited: moved } : rest;
      if (JSON.stringify(now) === JSON.stringify(f.node)) return SAME;
      return { ...m, [f.where]: swap(m[f.where], f.k, now) };
    }
    case "add": {
      if (named(m, a.node) !== `u${m.nextU}`) return TAKEN;
      const lines = a.shape ? fromShape(a.shape) : null;
      if (!lines) return NO_LINES;
      return { ...m, added: [...m.added, { id: `u${m.nextU}`, lines }], nextU: m.nextU + 1 };
    }
    case "checked": case "unchecked": {
      if (a.kind !== MISSED) return { skip: "not an action of this study" };
      const b = /** @type {Rect} */ (a.box);
      if (a.type === "checked") return covered(m.checked, b) ? SAME : { ...m, checked: [...m.checked, [...b]] };
      return m.checked.some((q) => meets(q, b)) ? { ...m, checked: takeOut(m.checked, b) } : SAME;
    }
    default: return { skip: "not an action of this study" };
  }
}

/** @param {NorModel} model @param {NorAction} action @returns {NorModel | Skip} */
export function run(model, action) {
  const r = apply(model, recorded(model, action));
  return r === model ? SAME : r;
}

// whether the model's nodes, kept and rejected, are those of the page, [{i, id, x, y}]: each by its id at its place, and none more
/** @param {NorModel} m @param {readonly { i: number, id?: string, x: number, y: number }[]} places */
export function holds(m, places) {
  const all = [...m.nodes, ...m.deleted], at = new Map(places.map((c) => [c.i, c]));
  return all.length === places.length && all.every((c) => at.get(c.i)?.id === c.id && place(/** @type {{ x: number, y: number }} */ (at.get(c.i))) === place(c));
}

// the id the NoR added next is given
/** @param {NorModel} m */
export const nextAdded = (m) => `u${m.nextU}`;

// ---------- how far the tagger's work has got ----------
// the verdicts the model holds: waiting, the added NoRs with none yet; voted, the nodes and added NoRs with one;
// open, the finder's nodes with none, filtered out or not
/** @param {NorModel} m */
export function tally(m) {
  const waiting = m.added.filter((a) => !a.approved).length;
  return { waiting, voted: m.nodes.filter((c) => c.approved).length + m.deleted.length + m.added.length - waiting, open: m.nodes.filter((c) => !c.approved).length };
}
// whether the model is final (req/shell/ground-truth/final): a verdict on every node and every added NoR, at least
// one given, and every pixel of the image checked for missed NoRs, whatever the areas it was checked in
/** @param {NorModel} m */
export function final(m) {
  const { waiting, voted, open } = tally(m);
  return voted > 0 && !waiting && !open && covered(m.checked, [0, 0, ...m.meta.size]);
}
// its tasks done out of all of them (req/setup/images-models/model-column): a verdict on each node and each added NoR,
// and the image checked for missed NoRs, one task counted by the share of it checked
/** @param {NorModel} m */
export function progress(m) {
  const { waiting, voted, open } = tally(m);
  return (voted + checkedShare(m.checked, [0, 0, ...m.meta.size])) / (voted + waiting + open + 1);
}

// ---------- how an action reads, and where it is ----------
// the number the tagger sees: the finder's nodes are numbered top to bottom, the added NoRs after them in the order added
/** @param {NorModel} m @param {string | number | undefined} id @returns {number | null} */
export function numberOf(m, id) {
  const k = addedAt(m, id);
  if (k >= 0) return m.meta.numbered + k + 1;
  return finder(m, id)?.node.n ?? null;
}
/** @type {Record<LineKey, string>} */
const LINE = { length: "length", red: "red length", width: "width" };
/** @param {NorAction} given @param {number} [count] @param {NorModel | null} [model] @returns {string} */
export function describe(given, count = 1, model = null) {
  const a = model ? recorded(model, given) : given, id = a.id ?? a.node ?? a.cand, name = typeof given.cand === "string" ? given.cand : model && typeof id === "number" ? named(model, id) : id;
  const n = model && name != null ? numberOf(model, name) : null, who = n != null ? `#${n}` : String(name ?? "")[0] === "u" ? "an added NoR" : "a node";
  const many = (/** @type {string} */ one, /** @type {string} */ more) => (count > 1 ? more : one);
  switch (a.type) {
    case "run": return `${a.output?.cands?.length ?? 0} nodes`;
    case "approve": return many(`Approved ${who}`, `Approved ${count} nodes`);
    case "unapprove": case "undecide": return many(`Took back the verdict on ${who}`, `Took back ${count} verdicts`);
    case "delete": return many(`Deleted ${who}`, `Deleted ${count} nodes`);
    case "reset": return many(`Reset the lines of ${who}`, `Changed lines ${count} times`);
    case "move": case "set-lines": {
      // the rows folded may be of one node
      if (count > 1) return `Changed lines ${count} times`;
      const keys = a.line ? [a.line] : [];
      return keys.length === 1 ? `Moved the ${LINE[keys[0]]} line of ${who}` : `Moved the lines of ${who}`;
    }
    case "add": { const [x, y] = /** @type {Point} */ (a.shape ? middleOf(a.shape) : a.to); return many(`Added a NoR at ${Math.round(x)}, ${Math.round(y)}`, `Added ${count} NoRs`); }
    case "checked": case "unchecked": case "check-area": {
      const on = a.type === "checked" || (a.type === "check-area" && a.on), where = a.area != null ? `tile ${a.area + 1}` : "a tile";
      return count > 1 ? `Judged ${count} tiles` : on ? `No missed NoRs in ${where}` : `Took back no missed NoRs in ${where}`;
    }
    default: return a.type;
  }
}

// the item's box in image pixels, [x0, y0, x1, y1], from the model as it stands: null when what it names is not there
/** @param {NorAction} given @param {NorModel} m @returns {Box | null} */
export function where(given, m) {
  const a = recorded(m, given);
  if (a.type === "checked" || a.type === "unchecked") return /** @type {Box} */ (a.box);
  const id = named(m, a.id ?? a.node ?? a.cand);
  if (id == null) return null;
  const k = addedAt(m, id);
  if (k >= 0) return boxOf(m.added[k].lines);
  return /** @type {Box | null} */ (finder(m, id)?.node.bb ?? null);
}
