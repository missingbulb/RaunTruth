// The NoR Finder's nodes as its page lists and draws them (req/nor/nodes/derived-not-mirrored). A run is what the
// finder answered: its nodes with their outlines and lines as Python gave them, numbered top to bottom; where the
// log's model holds other nodes, the model's own stand in for them, with no outline. Of the model, each node's
// verdict, the lines the tagger moved, the NoRs added and the areas checked are read from it each time, never kept
// beside it. Everything here is computed from what it is given.
import * as N from "./gt_actions.js";
/** @import { AddedNoR, Lines, Measures, ModelNode, NodesDoc, NorAction, NorImage, NorModel, OldLabel, Rect, RunOutput, Segment, TruthDoc } from "./gt_actions.js" */
/**
 * @typedef {keyof Measures} MeasureKey
 * @typedef {"in" | "out"} Verdict the tagger's on a node: approved or rejected
 */
/**
 * A spot as the finder answered it, its block of the segment's bytes at `off`.
 * @typedef {object} FinderSpot
 * @property {number} i
 * @property {number} off
 * @property {number} h
 * @property {number} w
 * @property {number} x0
 * @property {number} y0
 * @property {number} cx
 * @property {number} cy
 * @property {string | null} fail
 * @property {Lines} [lines]
 * @property {Measures} [m]
 */
/** @typedef {{ finder: string, cands: FinderSpot[] }} FinderAnswer the finder's answer, its result's meta */
/**
 * A finder's node on show: its block's values (`blk`, h by w at x0, y0), its box and middle.
 * @typedef {object} FoundNode
 * @property {number} i
 * @property {string} [id]
 * @property {number} cx
 * @property {number} cy
 * @property {Rect} bb
 * @property {number} x0
 * @property {number} y0
 * @property {number} h
 * @property {number} w
 * @property {ArrayLike<number>} blk
 * @property {Lines | null} [lines]
 * @property {Measures} [m]
 * @property {string | null} [fail]
 * @property {undefined} [added]
 */
/**
 * A NoR the tagger added, as a node: its id in place of a finder's index, k its place among those added.
 * @typedef {object} AddedNode
 * @property {string} i
 * @property {string} id
 * @property {number} k
 * @property {true} added
 * @property {Lines} lines
 * @property {number} cx
 * @property {number} cy
 * @property {Measures} m
 * @property {number} x0
 * @property {number} y0
 * @property {number} h
 * @property {number} w
 * @property {ArrayLike<number>} blk
 * @property {"in" | null} verdict
 * @property {Rect} bb
 */
/** @typedef {FoundNode | AddedNode} NodeItem */
/** @typedef {NodeItem["i"]} NodeIndex a finder's node's index, or an added NoR's id */
/** @typedef {{ readonly meta: FinderAnswer, readonly bytes: Uint8Array, readonly by?: string | null }} Answer the finder's answer, as its run gave it, and the finder */
/**
 * @typedef {object} RunBase
 * @property {FoundNode[]} spots the spots by the finder's index
 * @property {FoundNode[]} order the NoRs, top to bottom
 * @property {Map<number, number>} numbers index -> number
 */
/** @typedef {RunBase & { meta: FinderAnswer, seg: Uint8Array }} DetectedRun the finder's answer */
/** @typedef {RunBase & { meta: { finder: string | null, drafted: true }, seg: null }} AdoptedRun the model's own nodes */
/** @typedef {Readonly<DetectedRun> | Readonly<AdoptedRun>} Run */
/** @typedef {{ passes: readonly NodeItem[], rejects: readonly FoundNode[] }} Finalists */
/** @typedef {{ n: number, mean: number, sd: number, med: number, min: number, max: number, v: number[] }} SomeStats statistics of one value or more */
/** @typedef {{ n: 0, mean?: undefined, sd?: undefined, med?: undefined, min?: undefined, max?: undefined, v?: undefined } | SomeStats} Stats */

// the result a node rejected by the tagger shows
export const BY_YOU = "rejected by you";
// an added NoR counts as found when a node lies within this distance of its middle: about half a NoR's length on
// the lab's slide (median 26 px)
export const MISSING_RADIUS = 12;
// a new NoR's lines before any finder has run: the lab slide's median finalist (px)
/** @type {Record<"length" | "red_length" | "width", number>} */
const TYPICAL = { length: 25, red_length: 10, width: 4.6 };
// each measure: its key, its label and whether it is a length, scaled by the image's pixel size
/** @type {[key: MeasureKey, label: string, scaled: boolean][]} */
export const MEASURES = [
  ["length", "length", true], ["red_length", "red length", true], ["width", "width", true],
  ["red_over_length", "red / length", false], ["length_over_width", "length / width", false],
];

// one result per input object, kept while the object lives
/** @template {object} O @template R @param {(o: O | null | undefined) => R} fn @returns {(o: O | null | undefined) => R} */
const per = (fn) => {
  /** @type {WeakMap<O, R>} */
  const kept = new WeakMap();
  return (o) => {
    if (o == null) return fn(o);
    if (!kept.has(o)) kept.set(o, fn(o));
    return /** @type {R} */ (kept.get(o));
  };
};

/** @param {number | null | undefined} v @param {number} [d] @returns {string} */
export const fmt = (v, d = 2) => (v == null || !isFinite(v) ? "–" : Number(v).toFixed(d));
/** @param {readonly (readonly number[])[]} segment */
export const dist = ([[a, b], [c, d]]) => Math.hypot(c - a, d - b);
/** @param {readonly (number | null | undefined)[]} xs @returns {Stats} */
export function stats(xs) {
  const v = /** @type {number[]} */ (xs.filter((x) => x != null && isFinite(x))).sort((a, b) => a - b), n = v.length;
  if (!n) return { n: /** @type {0} */ (n) };
  const mean = v.reduce((a, b) => a + b, 0) / n, sd = Math.sqrt(v.reduce((a, b) => a + (b - mean) ** 2, 0) / Math.max(n - 1, 1));
  const med = n % 2 ? v[(n - 1) / 2] : (v[n / 2 - 1] + v[n / 2]) / 2;
  return { n, mean, sd, med, min: v[0], max: v[n - 1], v };
}

// Pixel-edge outlines of one segment value inside a node's block, as SVG path data in image coordinates.
/** @param {{ h: number, w: number, x0: number, y0: number }} c @param {ArrayLike<number>} blk @param {number} val */
export function outline(c, blk, val) {
  const { h, w, x0, y0 } = c; let d = "";
  /** @param {number} y @param {number} x */
  const at = (y, x) => (y >= 0 && y < h && x >= 0 && x < w ? blk[y * w + x] : 0);
  /** @type {(v: number) => boolean} */
  const isv = val === 2 ? (v) => v === 2 || v === 3 : (v) => v === val;
  for (let y = 0; y <= h; y++) { // horizontal edges between rows y-1 and y
    let run = -1;
    for (let x = 0; x <= w; x++) {
      const e = x < w && isv(at(y - 1, x)) !== isv(at(y, x));
      if (e && run < 0) run = x;
      if (!e && run >= 0) { d += `M${x0 + run} ${y0 + y}h${x - run}`; run = -1; }
    }
  }
  for (let x = 0; x <= w; x++) { // vertical edges between columns x-1 and x
    let run = -1;
    for (let y = 0; y <= h; y++) {
      const e = y < h && isv(at(y, x - 1)) !== isv(at(y, x));
      if (e && run < 0) run = y;
      if (!e && run >= 0) { d += `M${x0 + x} ${y0 + run}v${y - run}`; run = -1; }
    }
  }
  return d;
}

// ---------- a run ----------
// {meta, seg, spots (by the finder's index), order (the NoRs, top to bottom), numbers (index -> number)}, each
// node {i, id, cx, cy, bb, x0, y0, h, w, blk, lines?, m?}
/** @template {DetectedRun | AdoptedRun} T @param {T} run @returns {Readonly<T>} */
const frozen = (run) => {
  for (const c of run.spots) if (c) Object.freeze(c);
  Object.freeze(run.spots); Object.freeze(run.order);
  return Object.freeze(run);
};
// The finder's answer: meta {finder, cands: [{i, off, h, w, x0, y0, cx, cy, fail, lines?, m?, …}]} and seg, the bytes
// of every spot's block. The NoRs are the spots it passes, one number each for as long as this run lasts, top
// to bottom, and an id each, c1, c2, … in the finder's order, as the log records them.
/** @param {FinderAnswer} meta @param {Uint8Array} seg @returns {Readonly<DetectedRun>} */
export function detected(meta, seg) {
  /** @type {FoundNode[]} */
  const spots = meta.cands.map((c) => {
    const blk = seg.subarray(c.off, c.off + c.h * c.w);
    let ty0 = c.h, tx0 = c.w, ty1 = -1, tx1 = -1;
    for (let y = 0; y < c.h; y++) for (let x = 0; x < c.w; x++) if (blk[y * c.w + x]) {
      if (y < ty0) ty0 = y; if (y > ty1) ty1 = y; if (x < tx0) tx0 = x; if (x > tx1) tx1 = x;
    }
    return { ...c, blk, bb: [c.x0 + tx0, c.y0 + ty0, c.x0 + tx1 + 1, c.y0 + ty1 + 1] };
  });
  const order = spots.filter((c) => c.bb[2] > c.bb[0] && c.fail === null).sort((a, b) => a.cy - b.cy || a.cx - b.cx);
  const ids = new Map([...order].sort((a, b) => a.i - b.i).map((c, k) => [c.i, `c${k + 1}`]));
  for (const c of order) spots[c.i] = { ...c, id: ids.get(c.i) };
  return frozen({ meta, seg, spots, order: order.map((c) => spots[c.i]), numbers: new Map(order.map((c, k) => [c.i, k + 1])) });
}
// the model's nodes as the page's, with no outline: its masks are not in the log (the run's output holds none)
/** @param {NorModel} m @returns {Readonly<AdoptedRun>} */
export function adopted(m) {
  const all = [...m.nodes, ...m.deleted], /** @type {FoundNode[]} */ spots = [];
  for (const c of all) spots[c.i] = { i: c.i, id: c.id, cx: c.x, cy: c.y, bb: c.bb, x0: 0, y0: 0, h: 0, w: 0, blk: [], ...(c.lines ? { lines: c.lines, m: c.m } : {}) };
  return frozen({ meta: { finder: m.meta.finder, drafted: true }, seg: null, spots,
    order: [...all].sort((a, b) => a.n - b.n).map((c) => spots[c.i]), numbers: new Map(all.map((c) => [c.i, c.n])) });
}
// whether the run's nodes are those the model holds; with no run, whether the model holds none
/** @param {NorModel} m @param {Run | null | undefined} run */
export const aligned = (m, run) => N.holds(m, (run?.order ?? []).map((c) => ({ i: c.i, id: c.id, x: c.cx, y: c.cy })));
// The nodes on show, of a model and the finder's answer there is of the image: those the answer holds while they are the
// model's, else the model's own (a draft, a stored model); null with no model, and for one of no node that no answer
// made. The same object from one model to the next while its nodes are the model's.
/** @returns {(m: NorModel | null, answer: Answer | null) => Run | null} */
export function onShow() {
  let last = /** @type {Run | null} */ (null), of = /** @type {Answer | null} */ (null), found = /** @type {Readonly<DetectedRun> | null} */ (null);
  return (m, answer) => {
    if (answer !== of) { of = answer; last = null; found = answer && detected(answer.meta, answer.bytes); }
    if (!m) return last = null;
    if (last && aligned(m, last) && (last === found || !found || !aligned(m, found))) return last;
    return last = found && aligned(m, found) ? found : m.nodes.length || m.deleted.length ? adopted(m) : null;
  };
}
// the action of a verdict on a node: "approve", "reject" (taken out of the nodes that remain) or null (none)
/** @param {{ id?: string }} c @param {"approve" | "reject" | null} d @returns {NorAction} */
export const verdictAction = (c, d) => ({ type: d === "approve" ? "approve" : d === "reject" ? "delete" : "undecide", cand: c.id });
// the run as the log keeps it: the numbered NoRs, each with its place, box and lines
/** @param {Run} run @param {NorImage} image @returns {RunOutput} */
export function outputOf(run, image) {
  const rows = [...run.order].sort((a, b) => a.i - b.i).map((c) => ({ i: c.i, n: /** @type {number} */ (run.numbers.get(c.i)), x: c.cx, y: c.cy, bb: c.bb, ...(c.lines ? { lines: c.lines, m: c.m } : {}) }));
  return { image, finder: run.meta.finder, finder_settings: {}, numbered: rows.length, cands: rows };
}
// whether an answer is the one the finder now chosen gave
/** @param {Answer | null} answer @param {string | undefined} finder */
export const ranBy = (answer, finder) => !!answer && !!finder && answer.by === finder;
// the image as the model's file names it; which file that is, its SHA-256 and where it is kept, is the shell's to add
/** @param {{ name: string, W: number, H: number, um: number | null }} image @returns {NorImage} */
export const imageOf = ({ name, W, H, um }) => ({ name, width: W, height: H, um_per_px: um || null, location: null });

// ---------- the model's word on the run's nodes ----------
// a finder's node of the model by its index in the run, kept and rejected alike
/** @type {(m: NorModel | null | undefined) => Map<number, ModelNode>} */
const byIndex = per((m) => new Map(m ? [...m.nodes, ...m.deleted].map((c) => [c.i, c]) : []));
/** @param {NorModel | null | undefined} m @param {number} i */
export const modelNode = (m, i) => byIndex(m).get(i) ?? null;
// what the tagger decided of each finder's node: index -> "in" (approved) or "out" (rejected)
/** @type {(m: NorModel | null | undefined) => Map<number, Verdict>} */
export const verdicts = per((m) => {
  /** @type {Map<number, Verdict>} */
  const v = new Map();
  if (!m) return v;
  for (const c of m.nodes) if (c.approved) v.set(c.i, "in");
  for (const c of m.deleted) v.set(c.i, "out");
  return v;
});
// the lines the tagger moved, and the approvals: index -> {length?, red?, width?, approved?}
/** @type {(m: NorModel | null | undefined) => Map<number, Partial<Lines> & { approved?: boolean }>} */
export const edits = per((m) => {
  /** @type {Map<number, Partial<Lines> & { approved?: boolean }>} */
  const e = new Map();
  if (!m) return e;
  for (const c of m.nodes) {
    const x = { ...c.edited, ...(c.approved ? { approved: true } : {}) };
    if (Object.keys(x).length) e.set(c.i, x);
  }
  for (const c of m.deleted) if (c.edited) e.set(c.i, { ...c.edited });
  return e;
});
// the NoRs added by hand, [{id, lines, verdict}], verdict "in" once approved
/** @type {(m: NorModel | null | undefined) => { id: string, lines: Lines, verdict: Verdict | null }[]} */
export const added = per((m) => (m ? m.added.map((a) => ({ id: a.id, lines: a.lines, verdict: a.approved ? "in" : null })) : []));
// the boxes checked for missed NoRs
/** @param {NorModel | null | undefined} m @returns {Rect[]} */
export const checked = (m) => (m ? m.checked : []);

// ---------- added nodes: NoRs the user added where the finder proposed none ----------
// an added NoR as a node: its id ("u1", "u2", ...) in place of a finder's index, k its place among those added
/** @type {WeakMap<AddedNoR, AddedNode>} */
const shapes = new WeakMap();
/** @param {AddedNoR} a @param {number} k @returns {AddedNode} */
function addedNode(a, k) {
  const was = shapes.get(a);
  if (was && was.k === k) return was;
  const L = a.lines, pts = [...L.length, ...L.red, ...L.width], [[p, q], [r, t]] = L.length;
  /** @type {Measures} */
  const m = { length: dist(L.length), red_length: dist(L.red), width: dist(L.width) };
  m.red_over_length = m.red_length / m.length; m.length_over_width = m.length / m.width;
  const c = Object.freeze({ i: a.id, id: a.id, k, added: true, lines: L, cx: (p + r) / 2, cy: (q + t) / 2, m, x0: 0, y0: 0, h: 0, w: 0, blk: [],
    verdict: a.approved ? "in" : null,
    bb: [Math.min(...pts.map((v) => v[0])), Math.min(...pts.map((v) => v[1])), Math.max(...pts.map((v) => v[0])), Math.max(...pts.map((v) => v[1]))] });
  shapes.set(a, c);
  return c;
}
/** @type {(m: NorModel | null | undefined) => readonly AddedNode[]} */
export const addedNodes = per((m) => Object.freeze(m ? m.added.map(addedNode) : []));
/** @param {NodeIndex | null | undefined} i @returns {i is string} */
export const isAdded = (i) => typeof i === "string";
/** @type {(run: Run | null | undefined) => Map<string | undefined, FoundNode>} */
const byId = per((run) => new Map(run ? run.order.map((c) => [c.id, c]) : []));
// the node an id names, the finder's or one added; null when there is none
/** @param {NorModel | null | undefined} m @param {Run | null | undefined} run @param {string | null | undefined} id @returns {NodeItem | null} */
export const nodeOf = (m, run, id) => (id == null ? null : id.startsWith("u") ? addedNodes(m).find((c) => c.id === id) ?? null : byId(run).get(id) ?? null);
// a node's one number: the finder's top to bottom, then the added NoRs in the order added
/** @param {Run | null | undefined} run @param {NodeItem} c @returns {number} */
export const numOf = (run, c) => (c.added ? (run?.order.length ?? 0) + c.k + 1 : /** @type {number} */ (/** @type {Run} */ (run).numbers.get(c.i)));
/** @param {Run | null | undefined} run @param {NodeItem} c */
export const nameOf = (run, c) => "#" + numOf(run, c);
/** @param {AddedNode} c */
export const radiusOf = (c) => Math.max(MISSING_RADIUS, dist(c.lines.length) / 2 + 4);
// the result shown for node i: null = a NoR, else rejected by the user
/** @param {NorModel | null | undefined} m @param {NodeIndex} i @returns {typeof BY_YOU | null} */
export const result = (m, i) => (!isAdded(i) && verdicts(m).get(i) === "out" ? BY_YOU : null);
/** @param {NorModel | null | undefined} m @param {NodeItem} c @returns {Verdict | null | undefined} */
export const verdictOf = (m, c) => (c.added ? c.verdict : verdicts(m).get(c.i));
/** @param {Verdict | null | undefined} v */
export const reviewed = (v) => (v === "in" ? "yes" : v === "out" ? "no" : "todo");

// ---------- measurements ----------
// the measuring lines as the user left them: their own length and red lines, else the finder's
/** @param {NorModel | null | undefined} m @param {NodeItem} c @returns {Lines | null} */
export function linesOf(m, c) {
  if (c.added) return c.lines;
  if (!c.lines) return null;
  const e = edits(m).get(c.i) || {};
  return { ...c.lines, length: e.length || c.lines.length, red: e.red || c.lines.red, width: e.width || c.lines.width };
}
// the numbers behind the table, in pixels, with the user's lengths where they set them
/** @param {NorModel | null | undefined} m @param {{ i?: NodeIndex, added?: true, m?: Measures }} c @returns {Partial<Measures>} */
export function measuresPx(m, c) {
  if (!c.m) return {};
  const e = (!c.added && edits(m).get(/** @type {number} */ (c.i))) || {}, x = { ...c.m };
  if (e.length) x.length = dist(e.length);
  if (e.red) x.red_length = dist(e.red);
  if (e.width) x.width = dist(e.width);
  if (e.length || e.red || e.width) { x.red_over_length = x.red_length / x.length; x.length_over_width = x.length / x.width; }
  return x;
}
/** @param {number | null | undefined} um */
export const unitName = (um) => (um ? "µm" : "px");
// each measure as [label, value], lengths in µm where the image has a pixel size
/** @param {NorModel | null | undefined} m @param {{ i?: NodeIndex, added?: true, m?: Measures }} c @param {number | null | undefined} um @returns {[label: string, value: number | null][]} */
export function measures(m, c, um) {
  const f = um || 1, x = measuresPx(m, c);
  return MEASURES.map(([k, label, scaled]) => [label + (scaled ? ` (${unitName(um)})` : ""), x[k] == null ? null : scaled ? x[k] * f : x[k]]);
}
// whether the user set a node's lengths, or approved the finder's
/** @param {NorModel | null | undefined} m @param {NodeItem} c @returns {"adjusted" | "approved" | null} */
export const measured = (m, c) => { if (c.added) return "adjusted"; const e = edits(m).get(c.i) || {}; return e.length || e.red || e.width ? "adjusted" : e.approved ? "approved" : null; };
// each measure's label and its statistics over the nodes given
/** @param {NorModel | null | undefined} m @param {readonly NodeItem[]} passes @param {number | null | undefined} um @returns {[label: string, stats: Stats][]} */
export function summaryRows(m, passes, um) {
  return MEASURES.map((_, k) => [measures(m, passes[0] || { m: {} }, um)[k][0], stats(passes.map((c) => measures(m, c, um)[k][1]))]);
}

// ---------- the finalists ----------
// the run's NoRs the tagger did not reject, then the NoRs added; and those rejected
/** @type {WeakMap<Run, WeakMap<NorModel | Run, Readonly<Finalists>>>} */
const finalistsOf = new WeakMap();
/** @param {NorModel | null | undefined} m @param {Run | null | undefined} run @returns {Readonly<Finalists> | null} */
export function finalists(m, run) {
  if (!run) return null;
  let byModel = finalistsOf.get(run);
  if (!byModel) finalistsOf.set(run, (byModel = new WeakMap()));
  const key = m ?? run;
  if (!byModel.has(key)) {
    const /** @type {NodeItem[]} */ passes = [], /** @type {FoundNode[]} */ rejects = [];
    for (const c of run.order) (result(m, c.i) === null ? passes : rejects).push(c);
    passes.push(...addedNodes(m));
    byModel.set(key, Object.freeze({ passes: Object.freeze(passes), rejects: Object.freeze(rejects) }));
  }
  return /** @type {Readonly<Finalists>} */ (byModel.get(key));
}
// level lines centred on (x, y), as long and wide as the finalists' medians, else as the lab's typical NoR
/** @param {readonly NodeItem[] | null | undefined} passes @param {number} x @param {number} y @returns {Lines} */
export function typicalLines(passes, x, y) {
  /** @param {"length" | "red_length" | "width"} k @returns {number} */
  const med = (k) => { const s = stats((passes || []).filter((c) => !c.added).map((c) => c.m && c.m[k])); return s.n ? /** @type {number} */ (s.med) : TYPICAL[k]; };
  const len = med("length"), red = Math.min(len - 2, med("red_length")), w = med("width");
  /** @param {number} a @returns {Lines["length"]} */
  const level = (a) => [[x - a / 2, y], [x + a / 2, y]];
  return { length: level(len), red: level(red), width: [[x, y - w / 2], [x, y + w / 2]] };
}

// ---------- a curated ground truth shown read-only ----------
// the NoRs it marks, numbered as in its file, and what it holds in a few words
/** @typedef {{ id?: number | string | null, x: number, y: number, r?: number, added?: boolean }} Marked */
/** @param {TruthDoc} doc @returns {{ nors: Marked[], says: string }} */
export function markedIn(doc) {
  let /** @type {Marked[]} */ nors, /** @type {number | null} */ not = null;
  if (!Array.isArray(doc.labels)) {
    const m = N.load(/** @type {NodesDoc} */ (doc));
    nors = [...m.nodes.filter((c) => c.approved).map((c) => ({ id: c.n, x: c.x, y: c.y })),
      ...m.added.filter((a) => a.approved).map((a) => { const [[p, q], [r, t]] = a.lines.length; return { id: N.numberOf(m, a.id), x: (p + r) / 2, y: (q + t) / 2, added: true }; })];
  } else {
    const labels = /** @type {OldLabel[]} */ (doc.labels);
    nors = labels.filter((x) => x.label === 1).map((L) => ({ id: L.id, x: L.x, y: L.y, r: L.radius_px, added: L.kind === "missing" }));
    not = labels.filter((x) => x.label === 0).length;
  }
  const by = nors.filter((x) => x.added).length;
  return { nors, says: `${nors.length} NoR${nors.length === 1 ? "" : "s"} (${by} added by hand)${not == null ? "" : `, ${not} node${not === 1 ? "" : "s"} rejected`}` };
}
