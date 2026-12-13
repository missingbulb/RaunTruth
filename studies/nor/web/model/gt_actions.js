// The NoR Finder's GT actions: pure functions the shell's action log replays, with no page and no clock (the time an action
// carries is its own, `at`). In the page a candidate is named c1, c2, … as the finder listed it and a NoR the tagger adds
// u1, u2, …; in the file and in the history each is a whole number, its own for good: the finder's are 1, 2, … and one
// added comes after them, one more than the largest the model has had (`num`, `named`). A NoR added on the image alone,
// before the finder answered, keeps its number, and the finder's are numbered after it.
//
// A run's output is {image: {name, sha256, width, height, um_per_px, location}, finder, finder_settings, filters, numbered, cands: [{id, i, n, x, y, bb, lines, m, fail}]}:
// the candidates the page numbers, with no pixel masks. The model is
// {meta, cands, deleted, added: [{id, lines, approved?}], checked: [box], nextC, nextU}; a candidate carries `approved` once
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
 * @typedef {{ source: string, drive_id?: string, url?: string }} ImageLocation
 * @typedef {{ name: string, sha256: string, width: number, height: number, um_per_px: number | null, location: ImageLocation }} NorImage
 * @typedef {{ readonly [name: string]: unknown }} Settings
 */
/**
 * A candidate of a run's output, as the log records it.
 * @typedef {object} OutputCand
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
 * @property {readonly OutputCand[]} cands
 */
/** @typedef {Omit<RunOutput, "cands"> & { cands: (OutputCand & { id: string })[] }} IdentifiedOutput */
/** @typedef {Omit<RunOutput, "cands"> & { size: [width: number, height: number], grid?: number }} Meta */
/**
 * A finder's candidate in the model.
 * @typedef {object} ModelCand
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
 * @property {ModelCand[]} cands
 * @property {ModelCand[]} deleted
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
 * @typedef {Meta & { format?: string, candidates: ModelCand[], added?: AddedNoR[], areas?: number[], grid?: number, checked?: Rect[], next?: { c?: number, u?: number }, nodes?: undefined, labels?: undefined }} StateDoc
 */
/** @typedef {NodesDoc | ModelDoc | LabelsDoc | StateDoc} TruthDoc a file of the model, or one saved before the schema */
/** @typedef {GtActionsModule<NorModel, NorAction, TruthDoc, RunOutput>} NorGtActions */

// the columns the common actions are written by in a history
export const COLUMNS = { add: ["node", "shape"], move: ["node", "shape"], reset: ["node"], delete: ["node"] };
// the version of the model's file
export const VERSION = 2;
// the kind of omission the tagger checks an area for
const MISSED = "missed";
// the model's file of before the nodes
export const FORMAT = "nor-model/1";
const OLD_FORMAT = "norfinder-ground-truth/2", AREAS_FORMAT = "norfinder-ground-truth/3";
// the areas each way a /3 file's `grid` names when it names none, an action checking an area before checks named their box,
// and the areas the browser's older keys kept
export const OLD_GRID = 10;

/** @type {Skip} */
const GONE = { skip: "its candidate is gone" }, SAME = { skip: "nothing to change" }, TAKEN = { skip: "its id is taken" };
const NO_LINES = { skip: "it has no lines" };
/** @param {unknown} r @returns {r is Skip} */
const isSkip = (r) => !!r && typeof r === "object" && "skip" in r;

/** @param {string | number} id */
const number = (id) => +String(id).slice(1);
/** @param {readonly { id: string }[]} list @param {string} kind */
const largest = (list, kind) => list.reduce((n, c) => (c.id[0] === kind ? Math.max(n, number(c.id)) : n), 0);
/** @param {{ x: number, y: number }} c */
const place = (c) => `${Math.round(c.x)},${Math.round(c.y)}`;
/** @template {Partial<Lines> | null | undefined} L @param {L} L @returns {L} */
const copyLines = (L) => (L ? /** @type {L} */ (Object.fromEntries(Object.entries(L).map(([k, seg]) => [k, seg.map((p) => [...p])]))) : L);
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

// ---------- a candidate's number ----------
// m.pre: the NoRs added before the finder answered; m.found: the finder's candidates
/** @param {NorModel} m @param {string | number | undefined} id @returns {number | undefined} */
const num = (m, id) => { if (typeof id !== "string") return id; const k = number(id); return id[0] === "c" ? m.pre + k : k <= m.pre ? k : m.found + k; };
/** @param {NorModel} m @param {string | number | undefined} n @returns {string | undefined} */
const named = (m, n) => (typeof n !== "number" ? n : n <= m.pre ? `u${n}` : n <= m.pre + m.found ? `c${n - m.pre}` : `u${n - m.found}`);

// ---------- a run's model ----------
// The output with an id on every candidate, c1, c2, … in the finder's order.
/** @param {RunOutput} output @returns {IdentifiedOutput} */
export function identify(output) {
  return { ...output, cands: output.cands.map((c, k) => ({ ...c, id: `c${k + 1}` })) };
}

// The algorithm's output as a model. An output whose candidates have ids keeps them (the page stamps them as the run is
// recorded, so that the history the lab reads has them); one without is given them. A candidate's lines are a node's:
// to the tenth of a pixel, the red and the width along and across its length. carried: the actions the log replays on
// this model, whose NoRs added on the image alone keep the numbers they had.
/** @param {RunOutput} output @param {readonly NorAction[]} [carried] @returns {NorModel} */
export function start(output, carried = []) {
  const given = output.cands.length > 0 && output.cands.every((c) => c.id != null);
  const { cands } = /** @type {IdentifiedOutput} */ (given ? output : identify(output));
  const { cands: _, ...rest } = output;
  /** @type {Meta} */
  const meta = { ...rest, size: [rest.image.width, rest.image.height] };
  /** @type {ModelCand[]} */
  const fresh = cands.map(({ id, i, n, x, y, bb, lines, m, fail }) => ({ id, i, n, x, y, bb: [...bb], ...(lines ? { lines: snapped(lines), m: /** @type {Measures} */ ({ ...m }) } : {}), fail: fail ?? null }));
  const adds = carried.filter((a) => a.type === "add" && typeof a.node === "number").map((a) => a.node);
  const pre = adds.every((n, k) => n === k + 1) ? adds.length : 0;
  return { meta, cands: fresh, deleted: [], added: [], checked: [], nextU: 1, nextC: largest(cands, "c") + 1, pre, found: largest(cands, "c") };
}

// the file of an image on which no finder has run, with no NoR: what the log starts from when a NoR is added before Find Candidates
/** @param {NorImage} image @returns {NodesDoc} */
export const blank = (image) => document(start({ image, finder: null, finder_settings: {}, filters: {}, numbered: 0, cands: [] }));

// ---------- the model and its file ----------
/** @param {ModelCand} c */
const isNoR = (c) => c.fail == null || !!c.approved;
/** @param {NorModel} m @param {string} id @param {number} x @param {number} y @param {Lines | null | undefined} lines @returns {NodeRow} */
const node = (m, id, x, y, lines) => [/** @type {number} */ (num(m, id)), ...(lines ? toShape(lines) : pointShape(x, y))];
/** @param {ModelCand} c @returns {Lines | null} */
const linesNow = (c) => (c.lines || c.edited ? /** @type {Lines} */ ({ ...c.lines, ...c.edited }) : null);

// the file: the nodes there, the finder's in its order and then those added, with the image the shell keeps beside
// them; no clock in it, and none of what a person did on it
/** @param {NorModel} model @returns {NodesDoc} */
export function document(model) {
  return { image: model.meta.image,
    nodes: [...model.cands.filter(isNoR).map((c) => node(model, c.id, c.x, c.y, linesNow(c))), ...model.added.map((a) => node(model, a.id, /** @type {number} */ (a.x), /** @type {number} */ (a.y), a.lines))] };
}

// what a person did on the model that its file does not hold: the nodes approved, and the boxes checked for a missed NoR
/** @param {NorModel} model @returns {Work} */
export const work = (model) => ({ approved: /** @type {number[]} */ ([...model.cands.filter((c) => c.approved), ...model.added.filter((a) => a.approved)].map((c) => num(model, c.id))),
  checked: model.checked.map((b) => ({ kind: MISSED, box: [...b] })) });

/** @param {Segment} segment */
const dist = ([[a, b], [c, d]]) => Math.hypot(c - a, d - b);
/** @param {Partial<Lines>} lines @returns {[x0: number, y0: number, x1: number, y1: number]} */
const boxOf = (lines) => { const pts = Object.values(lines).flat(); return [Math.min(...pts.map((p) => p[0])), Math.min(...pts.map((p) => p[1])), Math.max(...pts.map((p) => p[0])), Math.max(...pts.map((p) => p[1]))]; };
/** @param {Lines} lines @returns {Measures} */
const measuresOf = (lines) => ({ length: dist(lines.length), red_length: dist(lines.red), width: dist(lines.width) });
/** @param {Segment} segment @returns {Point} */
const middle = ([[a, b], [c, d]]) => [(a + c) / 2, (b + d) / 2];

// a model file read as the model: its NoRs a person added (ids u…) the added ones, the rest the finder's, numbered top to
// bottom; what it never held (the finder's doubts, a person's no, the finder's settings) the model has none of, and the
// next ids count on from the largest it holds
/** @param {ModelDoc} doc @returns {NorModel} */
function loadModel(doc) {
  const { width, height } = doc.image ?? {};
  /** @param {OldNoR} n */
  const mine = (n) => String(n.id ?? "")[0] === "u";
  const found = (doc.nors ?? []).filter((n) => !mine(n)).map((n, i) => {
    const lines = n.lines ? copyLines(n.lines) : null, [x, y] = n.x != null && n.y != null ? [n.x, n.y] : middle(/** @type {Lines} */ (n.lines).red);
    return { id: n.id ?? `c${i + 1}`, i, x, y, bb: lines ? boxOf(lines).map(Math.round) : [x - 8, y - 8, x + 8, y + 8].map(Math.round),
      ...(lines ? { lines, m: measuresOf(lines) } : {}), fail: null, ...(n.checked ? { approved: true } : {}) };
  });
  const rank = new Map([...found].sort((a, b) => a.y - b.y || a.x - b.x).map((c, k) => [c.i, k + 1]));
  const cands = found.map((c) => ({ ...c, n: /** @type {number} */ (rank.get(c.i)) }));
  const added = /** @type {AddedNoR[]} */ ((doc.nors ?? []).filter(mine).map((n) => ({ id: n.id, ...(n.lines ? { lines: copyLines(n.lines) } : { x: n.x, y: n.y }), ...(n.checked ? { approved: true } : {}) })));
  return { meta: { image: doc.image, size: [width, height], finder: null, finder_settings: {}, filters: {}, numbered: cands.length },
    cands, deleted: [], added, checked: (doc.checked_areas ?? []).map((b) => [...b]), nextC: largest(cands, "c") + 1, nextU: largest(added, "u") + 1, pre: 0, found: largest(cands, "c") };
}

// a file of nodes read as the model, with the work done on it where the shell hands that (`work`): each node a
// candidate under its number, in the file's order, numbered top to bottom for the tagger; who made a node the file
// does not say, and the next added comes after the largest it holds
/** @param {NodesDoc} doc @returns {NorModel} */
function loadNodes(doc) {
  const { width, height } = doc.image ?? {}, approved = new Set(doc.work?.approved ?? []);
  const found = doc.nodes.map(([n, ...shape], i) => {
    const lines = fromShape(shape), [x, y] = middleOf(shape);
    return { id: `c${n}`, i, x, y, bb: lines ? boxOf(lines).map(Math.round) : [x - 8, y - 8, x + 8, y + 8].map(Math.round), ...(lines ? { lines, m: measuresOf(lines) } : {}), fail: null, ...(approved.has(n) ? { approved: true } : {}) };
  });
  const rank = new Map([...found].sort((a, b) => a.y - b.y || a.x - b.x).map((c, k) => [c.i, k + 1]));
  const last = largest(found, "c");
  return { meta: { image: doc.image, size: [width, height], finder: null, finder_settings: {}, filters: {}, numbered: found.length },
    cands: found.map((c) => ({ ...c, n: /** @type {number} */ (rank.get(c.i)) })), deleted: [], added: [],
    checked: (doc.work?.checked ?? []).filter((c) => c.kind === MISSED).map((c) => [...c.box]), nextC: last + 1, nextU: 1, pre: 0, found: last };
}

// the file read again: a model file, or one the page saved before the schema. A /2 file lists its marked candidates as
// labels: those marked right are the model's approved candidates and added NoRs, and the model has no more of them.
/** @param {TruthDoc} doc @returns {NorModel} */
export function load(doc) {
  if (Array.isArray(doc.nodes)) return loadNodes(/** @type {NodesDoc} */ (doc));
  if (doc.format === FORMAT) return loadModel(/** @type {ModelDoc} */ (doc));
  if (doc.format === OLD_FORMAT) {
    let c = 0, u = 0;
    const /** @type {ModelCand[]} */ cands = [], /** @type {ModelCand[]} */ deleted = [], /** @type {AddedNoR[]} */ added = [];
    for (const L of doc.labels ?? []) {
      const right = L.label === 1;
      if (L.kind === "missing") { if (right) added.push({ id: `u${++u}`, lines: /** @type {Lines} */ (copyLines(L.lines)), approved: true }); continue; }
      if (!right && L.label !== 0) continue;
      const lines = copyLines(L.lines);
      ++c;
      // the lines a /2 file holds are the tagger's own: they stand over the finder's
      (right ? cands : deleted).push({ id: `c${c}`, i: c - 1, n: typeof L.id === "number" ? L.id : c, x: L.x, y: L.y, bb: lines ? boxOf(lines).map(Math.round) : [L.x - 8, L.y - 8, L.x + 8, L.y + 8],
        ...(lines ? { lines, m: measuresOf(lines), edited: copyLines(lines) } : {}), fail: null, ...(right ? { approved: true } : {}) });
    }
    const { name, sha256, width, height, um_per_px, location } = doc.image ?? {};
    return { meta: { image: { name, sha256, width, height, um_per_px, location }, size: [width, height], finder: doc.finder ?? null, finder_settings: doc.finder_settings ?? {}, filters: doc.filters ?? {},
      numbered: cands.length + deleted.length }, cands, deleted, added, checked: [], nextC: c + 1, nextU: u + 1, pre: 0, found: c };
  }
  const { format, candidates, added, areas, grid, checked, next, ...meta } = /** @type {StateDoc} */ (doc);
  const cands = candidates.map((c) => ({ ...c, bb: [...c.bb], ...(c.lines ? { lines: copyLines(c.lines) } : {}) })).sort(byRun);
  // a /3 file's checked areas, each an area of its grid
  const boxes = format === AREAS_FORMAT ? (areas ?? []).map((a) => areaPixels(a, meta.image?.width ?? meta.size[0], meta.image?.height ?? meta.size[1], grid ?? OLD_GRID)) : checked ?? [];
  return { meta, cands, deleted: [], added: (added ?? []).map((a) => ({ ...a, lines: copyLines(a.lines) })), checked: boxes.map((b) => [...b]),
    nextC: Math.max(next?.c ?? 1, largest(cands, "c") + 1), nextU: Math.max(next?.u ?? 1, largest(added ?? [], "u") + 1), pre: 0, found: Math.max(next?.c ?? 1, largest(cands, "c") + 1) - 1 };
}

// ---------- what is checked ----------
// An area of a grid as a /3 file and an action before checks named their box meant it: rows of areas top to bottom, each
// the way back from the last, a pixel in the area its column and row fall in; its box in whole pixels.
/** @param {number} area @param {number} W @param {number} H @param {number} grid @returns {Rect} */
function areaPixels(area, W, H, grid) {
  const r = Math.floor(area / grid), k = r % 2 ? grid - 1 - (area % grid) : area % grid, /** @type {(v: number, L: number) => number} */ e = (v, L) => Math.ceil((v * L) / grid);
  return [e(k, W), e(r, H), e(k + 1, W), e(r + 1, H)];
}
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
/** @typedef {{ cand: ModelCand, where: "cands" | "deleted", k: number }} Found */
/** @param {NorModel} m @param {string | number | undefined} id @returns {Found | null} */
const finder = (m, id) => {
  const k = m.cands.findIndex((c) => c.id === id);
  if (k >= 0) return { cand: m.cands[k], where: "cands", k };
  const d = m.deleted.findIndex((c) => c.id === id);
  return d >= 0 ? { cand: m.deleted[d], where: "deleted", k: d } : null;
};
/** @param {NorModel} m @param {string | number | undefined} id */
const addedAt = (m, id) => m.added.findIndex((a) => a.id === id);
/** @template T @param {readonly T[]} list @param {number} k @param {T} c */
const swap = (list, k, c) => list.map((x, j) => (j === k ? c : x));
/** @template {{ approved?: boolean }} T @param {T} c @returns {Omit<T, "approved">} */
const without = ({ approved: _a, ...rest }) => rest;

// a finder's candidate put back among those that remain, with `change` applied
/** @param {NorModel} m @param {string | undefined} id @param {(c: ModelCand) => ModelCand} change @returns {NorModel} */
function restored(m, id, change) {
  const f = /** @type {Found} */ (finder(m, id));
  if (f.where === "cands") return { ...m, cands: swap(m.cands, f.k, change(f.cand)) };
  return { ...m, deleted: m.deleted.filter((c) => c.id !== id), cands: [...m.cands, change(f.cand)].sort(byRun) };
}

// ---------- an action as it is recorded ----------
// The page hands an action by the candidate's name and its lines; the history keeps it as the file would: the node's
// number, its shape to the tenth of a pixel, an approval the shell's own `approve` and `unapprove`, an area looked over
// for missed NoRs the shell's `checked` of its box. Lines moved are the node's whole shape after the move. An action
// recorded already is returned as it is, and so is one whose candidate is gone.
/** @param {NorModel} m @param {string | undefined} id @returns {Lines | null} */
const fullLines = (m, id) => {
  const k = addedAt(m, id);
  if (k >= 0) return m.added[k].lines;
  const f = finder(m, id);
  return f ? linesNow(f.cand) : null;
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
    case "check-area": return { ...rest, type: on ? "checked" : "unchecked", kind: MISSED, box: box ?? areaPixels(/** @type {number} */ (area), ...m.meta.size, m.meta.grid ?? OLD_GRID), ...(area != null && { area }) };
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
      return f.where === "cands" && f.cand.approved ? SAME : restored(m, id, (c) => ({ ...c, approved: true }));
    }
    case "unapprove": {
      const id = named(m, a.id), k = addedAt(m, id);
      if (k >= 0) return m.added[k].approved ? { ...m, added: swap(m.added, k, without(m.added[k])) } : SAME;
      const f = finder(m, id);
      if (!f) return GONE;
      return f.where === "cands" && !f.cand.approved ? SAME : restored(m, id, without);
    }
    case "delete": {
      const id = named(m, a.node), k = addedAt(m, id);
      if (k >= 0) return { ...m, added: m.added.filter((x) => x.id !== id) };
      const f = finder(m, id);
      if (!f) return GONE;
      if (f.where === "deleted") return SAME;
      return { ...m, cands: m.cands.filter((c) => c.id !== id), deleted: [...m.deleted, without(f.cand)].sort(byRun) };
    }
    case "reset": {
      const id = named(m, a.node);
      if (addedAt(m, id) >= 0) return NO_LINES;
      const f = finder(m, id);
      if (!f) return GONE;
      if (!f.cand.lines) return NO_LINES;
      if (!f.cand.edited) return SAME;
      const { edited: _e, ...rest } = f.cand;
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
      if (!f.cand.lines || !lines) return NO_LINES;
      // the lines the tagger's shape draws otherwise than the finder's
      const moved = Object.fromEntries(Object.entries(lines).filter(([key, seg]) => JSON.stringify(seg) !== JSON.stringify(/** @type {Record<string, Segment>} */ (f.cand.lines)[key])));
      const { edited: _e, ...rest } = f.cand;
      const now = Object.keys(moved).length ? { ...rest, edited: moved } : rest;
      if (JSON.stringify(now) === JSON.stringify(f.cand)) return SAME;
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

// whether the model's candidates, kept and rejected, are those of the page, [{i, id, x, y}]: each by its id at its place, and none more
/** @param {NorModel} m @param {readonly { i: number, id?: string, x: number, y: number }[]} cands */
export function holds(m, cands) {
  const all = [...m.cands, ...m.deleted], at = new Map(cands.map((c) => [c.i, c]));
  return all.length === cands.length && all.every((c) => at.get(c.i)?.id === c.id && place(/** @type {{ x: number, y: number }} */ (at.get(c.i))) === place(c));
}

// the id the NoR added next is given
/** @param {NorModel} m */
export const nextAdded = (m) => `u${m.nextU}`;

// ---------- how far the tagger's work has got ----------
// the verdicts the model holds: waiting, the added NoRs with none yet; voted, the candidates and added NoRs with one;
// open, the finder's candidates with none, filtered out or not
/** @param {NorModel} m */
export function tally(m) {
  const waiting = m.added.filter((a) => !a.approved).length;
  return { waiting, voted: m.cands.filter((c) => c.approved).length + m.deleted.length + m.added.length - waiting, open: m.cands.filter((c) => !c.approved).length };
}
// whether the model is final (req/shell/ground-truth/final): a verdict on every candidate and every added NoR, at least
// one given, and every pixel of the image checked for missed NoRs, whatever the areas it was checked in
/** @param {NorModel} m */
export function final(m) {
  const { waiting, voted, open } = tally(m);
  return voted > 0 && !waiting && !open && covered(m.checked, [0, 0, ...m.meta.size]);
}

// ---------- how an action reads, and where it is ----------
// the number the tagger sees: the finder's candidates are numbered top to bottom, the added NoRs after them in the order added
/** @param {NorModel} m @param {string | number | undefined} id @returns {number | null} */
export function numberOf(m, id) {
  const k = addedAt(m, id);
  if (k >= 0) return m.meta.numbered + k + 1;
  return finder(m, id)?.cand.n ?? null;
}
/** @type {Record<LineKey, string>} */
const LINE = { length: "length", red: "red length", width: "width" };
/** @param {NorAction} given @param {number} [count] @param {NorModel | null} [model] @returns {string} */
export function describe(given, count = 1, model = null) {
  const a = model ? recorded(model, given) : given, id = a.id ?? a.node ?? a.cand, name = typeof given.cand === "string" ? given.cand : model && typeof id === "number" ? named(model, id) : id;
  const n = model && name != null ? numberOf(model, name) : null, who = n != null ? `#${n}` : String(name ?? "")[0] === "u" ? "an added NoR" : "a candidate";
  const many = (/** @type {string} */ one, /** @type {string} */ more) => (count > 1 ? more : one);
  switch (a.type) {
    case "run": return `${a.output?.cands?.length ?? 0} candidates`;
    case "approve": return many(`Approved ${who}`, `Approved ${count} candidates`);
    case "unapprove": case "undecide": return many(`Took back the verdict on ${who}`, `Took back ${count} verdicts`);
    case "delete": return many(`Deleted ${who}`, `Deleted ${count} candidates`);
    case "reset": return many(`Reset the lines of ${who}`, `Changed lines ${count} times`);
    case "move": case "set-lines": {
      // the rows folded may be of one candidate
      if (count > 1) return `Changed lines ${count} times`;
      const keys = a.line ? [a.line] : [];
      return keys.length === 1 ? `Moved the ${LINE[keys[0]]} line of ${who}` : `Moved the lines of ${who}`;
    }
    case "add": { const [x, y] = /** @type {Point} */ (a.shape ? middleOf(a.shape) : a.to); return many(`Added a NoR at ${Math.round(x)}, ${Math.round(y)}`, `Added ${count} NoRs`); }
    case "checked": case "unchecked": case "check-area": {
      const on = a.type === "checked" || (a.type === "check-area" && a.on), where = a.area != null ? `area ${a.area + 1}` : "an area";
      return count > 1 ? `Judged ${count} areas` : on ? `No missed NoRs in ${where}` : `Took back no missed NoRs in ${where}`;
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
  return /** @type {Box | null} */ (finder(m, id)?.cand.bb ?? null);
}
