// The Vascular study's GT actions: pure functions the shell's action log replays, with no page and no clock. The model is
// model.js's; an action names a point and a segment by its id, a whole number that stays its own through every edit, so it
// means the same item after the model is saved and read again. An action is recorded in the image's own units, pixels
// and slices to the thousandth, as its file is (`recorded`); the page hands one in µm, as the model is in the page.
import * as Mo from './model.js';
import { asksWidth, build, inBox, judged, widthsSaid } from './model_items.js';
/** @import { Vessel } from "./model_items.js" */
/** @import { GtActionsModule } from "../../../../web/study/study_contract.js" */
/** @import { Graph, LegacyFile, Model, ModelFile, Place, Region, UmBox, Width, MeasuredHow, End } from "./model.js" */

// ---------- the actions ----------
/** @typedef {number | string} SegmentId */
/**
 * @typedef {{ node: number, segment?: undefined, t?: undefined, point?: undefined }
 *   | { segment: SegmentId, t: number, node?: undefined, point?: undefined }
 *   | { point: Place, node?: undefined, segment?: undefined, t?: undefined }} Ref
 */
/** @typedef {number | [segment: SegmentId, t: number] | [x: number, y: number, z: number]} RecordedEnd */
/** @typedef {'accepted' | 'rejected'} Verdict */
/** @typedef {{ readonly at?: string }} Stamp */
/**
 * @typedef {Stamp & (
 *   | { type: 'split', segment: SegmentId, t: number }
 *   | { type: 'cut', segment: SegmentId, ta: number, tb: number }
 *   | { type: 'review', segment: SegmentId, verdict: Verdict }
 *   | { type: 'delete-segment', segments: SegmentId[] }
 *   | { type: 'remove-bend' | 'delete-node', node: number }
 *   | { type: 'split-junction', node: number, zScale: number }
 * )} BothAction
 */
/**
 * @typedef {Stamp & (
 *   | { type: 'move-node', node: number, to: Place }
 *   | { type: 'attach', node: number, to: Place, onto: Ref }
 *   | { type: 'connect' | 'draw', from: Ref, to: Ref }
 *   | { type: 'decide', segments: SegmentId[], verdict: Verdict | null }
 *   | { type: 'check-junction', node: number, on: boolean, id?: undefined }
 *   | { type: 'unclear-junction', node: number, on: boolean }
 *   | { type: 'set-width', points: { point: number, width: Width }[], segments?: undefined, width?: undefined }
 *   | { type: 'set-width', segments: SegmentId[], width: Width, points?: undefined }
 *   | { type: 'missed-checked' | 'area-done', area: number, box: UmBox, slices: [number, number], kind?: undefined }
 * )} PageAction
 */
/**
 * @typedef {Stamp & (
 *   | { type: 'move', node: number, x: number, y: number, z: number }
 *   | { type: 'attach', node: number, x: number, y: number, z: number, onto: RecordedEnd, to?: undefined }
 *   | { type: 'connect' | 'draw', from: RecordedEnd, to: RecordedEnd }
 *   | { type: 'approve' | 'unapprove', id: number | SegmentId[] }
 *   | { type: 'decline' | 'undecide', segments: SegmentId[] }
 *   | { type: 'unclear', node: number, on?: boolean }
 *   | { type: 'width', points: [id: number, width?: number | null, how?: 'measured' | 'nudge' | 'unclear' | 'walls'][] }
 *   | { type: 'vessel-width', segments: SegmentId[], width?: number | null, how?: 'measured' | 'nudge' | 'unclear' | 'walls' }
 *   | { type: 'checked' | 'unchecked', kind: string, box: number[], area?: number, seen?: number, seconds?: number }
 * )} OwnRecordedAction
 */
/** @typedef {BothAction | OwnRecordedAction} RecordedAction */
/** @typedef {Stamp & { type: 'run', output: { readonly edges?: readonly unknown[], readonly links?: readonly unknown[] } | null }} RunAction */
/** @typedef {PageAction | RecordedAction | RunAction} VascularAction */
/** @typedef {{ readonly skip: string }} Skip */
/** @typedef {GtActionsModule<Model, VascularAction, ModelFile, ModelFile>} GtActions */

// the columns the common actions are written by in a history
/** @type {GtActions['COLUMNS']} */
export const COLUMNS = { move: ['node', 'x', 'y', 'z'], attach: ['node', 'x', 'y', 'z', 'onto'], connect: ['from', 'to'], draw: ['from', 'to'],
  split: ['segment', 't'], cut: ['segment', 'ta', 'tb'], 'remove-bend': ['node'], 'delete-node': ['node'], 'delete-segment': ['segments'],
  'split-junction': ['node', 'zScale'], review: ['segment', 'verdict'], decline: ['segments'], undecide: ['segments'], unclear: ['node', 'on'],
  width: ['points'], 'vessel-width': ['segments', 'width', 'how'] };
// the version of the model's file
export const VERSION = 4;

const GONE_VESSEL = { skip: 'its vessel is gone' }, GONE_POINT = { skip: 'its point is gone' }, SAME = { skip: 'nothing to change' };
/**
 * @param {Model | Skip} r
 * @returns {r is Skip}
 */
const isSkip = (r) => !!r && typeof r === 'object' && 'skip' in r;
/**
 * @param {unknown} v
 * @returns {v is { readonly [key: string]: unknown }}
 */
const plain = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);

// ---------- a run's model ----------
// The algorithm's output as a model, its points and segments numbered from 1 in the order it lists them
/**
 * @param {ModelFile} output
 * @returns {Model}
 */
export const start = (output) => Mo.identify(Mo.parse(output));

// ---------- the model and its file ----------
// the file is a model of the study's schema (model.schema.json): the graph of the vessels there, and nothing a person did
// on it, which work() says and the history keeps; what the algorithm was unsure of, and a person's no or can't tell, are
// the model's being tagged and the history's alone
/** @type {GtActions['document']} */
export const document = (model) => Mo.graph(model);
/** @type {NonNullable<GtActions['work']>} */
export const work = (model) => Mo.work(model);
/** @type {GtActions['load']} */
export const load = (doc) => Mo.identify(Mo.parse(doc));
// a model shown outside Edit Mode is drawn from its file alone, with nothing a person did on it
export const MODEL_ONLY_VIEW = true;
// the ids a run's hints name the model's elements by: its links', the lower point's id first
/** @param {unknown} model */
export const ids = (model) => /** @type {Graph} */ (model).links.map(([a, b]) => `${Math.min(a, b)}-${Math.max(a, b)}`);

// ---------- how far the tagger's work has got ----------
// an area done is kept with its last step; a file from the earlier three steps did it with all of these
export const STEP = 'area', STEPS_BEFORE = ['lines', 'missed', 'junctions'];
// a box kept before the steps had names was an area checked for missed vessels
/** @param {{ readonly step?: string }} g */
const stepOf = (g) => g.step || 'missed';
// a length in µm as an area's box keeps it
export const hundredths = Mo.hundredth;
/**
 * @param {Model} m
 * @param {string} step
 */
const boxesOf = (m, step) => (m.reviewed_regions || []).filter((g) => g.x?.length === 2 && g.y?.length === 2 && stepOf(g) === step);
// whether the point (x, y), in µm, lies in a box kept for the step
/**
 * @param {Model} m
 * @param {string} step
 * @param {number} x
 * @param {number} y
 */
export const within = (m, step, x, y) => boxesOf(m, step).some((g) => x >= g.x[0] && x <= g.x[1] && y >= g.y[0] && y <= g.y[1]);
// whether the model is final (req/shell/ground-truth/final): every area of the field done, whatever the areas it was walked
// in. The field is cut along every edge a kept box has, and each piece is done where its middle is: in a box of the last
// step, or in a box of each of the three before it
/** @type {NonNullable<GtActions['final']>} */
export function final(m) {
  const all = fieldPieces(m);
  return !!all.length && all.every((p) => p.done);
}
// its tasks done out of all of them (req/setup/images-models/model-column): a verdict on each doubt and each junction, a
// width at every point of each vessel kept, and the field looked over for missed vessels and done, each one task counted
// by the share of it so; all that lies where the field is done is done with it
/** @type {NonNullable<GtActions['progress']>} */
export function progress(m) {
  const { vessels, junctions } = build(m, 1), W = m.size_px[0] * m.um_per_px, H = m.size_px[1] * m.um_per_px;
  const inField = (/** @type {number} */ v, /** @type {number} */ L) => Math.min(Math.max(v, 0), hundredths(L));
  const settled = (/** @type {Place} */ p) => isDone(m, inField(p.x, W), inField(p.y, H));
  const middle = (/** @type {Vessel} */ v) => v.path[v.path.length >> 1];
  const tasks = [...junctions.map((j) => judged(m, j.id) || settled(j)),
    ...vessels.flatMap((v) => [...(Mo.doubtful(v) ? [v.verdict != null || settled(middle(v))] : []),
      ...(asksWidth(v) ? [v.verdict === 'rejected' || widthsSaid(m, v.segments) || settled(middle(v))] : [])])];
  const pieces = fieldPieces(m), all = pieces.reduce((n, p) => n + p.area, 0);
  const share = (/** @type {'done' | 'looked'} */ how) => (all ? pieces.reduce((n, p) => n + (p[how] ? p.area : 0), 0) / all : 0);
  return (tasks.filter(Boolean).length + share('looked') + share('done')) / (tasks.length + 2);
}
// whether the point (x, y), in µm, lies where the field is done
/** @param {Model} m @param {number} x @param {number} y */
const isDone = (m, x, y) => within(m, STEP, x, y) || STEPS_BEFORE.every((s) => within(m, s, x, y));
// the field's pieces, each its area, whether it is done and whether it was looked over; none while no region is kept
/** @param {Parameters<NonNullable<GtActions['final']>>[0]} m @returns {{ area: number, done: boolean, looked: boolean }[]} */
function fieldPieces(m) {
  const W = hundredths(m.size_px[0] * m.um_per_px), H = hundredths(m.size_px[1] * m.um_per_px), all = (m.reviewed_regions || []).filter((g) => g.x?.length === 2 && g.y?.length === 2);
  if (!all.length) return [];
  const cuts = (/** @type {'x' | 'y'} */ k, /** @type {number} */ L) => [...new Set([0, L, ...all.flatMap((g) => g[k]).filter((v) => v > 0 && v < L)])].sort((p, q) => p - q);
  const xs = cuts('x', W), ys = cuts('y', H);
  const pieces = [];
  for (let i = 0; i + 1 < xs.length; i++) for (let j = 0; j + 1 < ys.length; j++) {
    const x = (xs[i] + xs[i + 1]) / 2, y = (ys[j] + ys[j + 1]) / 2, done = isDone(m, x, y);
    pieces.push({ area: (xs[i + 1] - xs[i]) * (ys[j + 1] - ys[j]), done, looked: done || within(m, 'missed', x, y) });
  }
  return pieces;
}

// ---------- an action as it is recorded ----------
// a share of a segment's length, to the millionth
/** @param {number} t */
const share = (t) => Math.round(t * 1e6) / 1e6;
// The action the page hands, in µm, as a history keeps it: places and widths in pixels, depths in slices, to the
// thousandth; an end of a connection a point's id, [segment, share of its length] or [x, y, z]; a junction found right
// and vessels accepted the shell's approve, of the junction's id or of the list of the vessels' segments; an area done or
// looked over for missed vessels the shell's checked, of the box [x0, y0, z0, x1, y1, z1]. An action recorded already is
// itself.
/**
 * @overload
 * @param {Model} m
 * @param {VascularAction} a
 * @returns {RecordedAction | RunAction}
 */
/**
 * @overload
 * @param {Model | null} m
 * @param {VascularAction} a
 * @returns {VascularAction}
 */
/**
 * @param {Model | null} m
 * @param {VascularAction} a
 * @returns {VascularAction}
 */
export function recorded(m, a) {
  if (!m || !a || typeof a !== 'object') return a;
  const um = m.um_per_px, px = (/** @type {number} */ v) => Mo.milli(v / um);
  /** @returns {RecordedEnd} */
  const end = (/** @type {Ref | RecordedEnd} */ t) => (!plain(t) ? t : t.node != null ? t.node : t.segment != null ? [t.segment, share(t.t)] : [px(t.point.x), px(t.point.y), Mo.milli(t.point.z)]);
  /** @returns {[] | [number] | [number, MeasuredHow] | [null, 'unclear']} */
  const width = (/** @type {Width | null | undefined} */ w) => (!w ? [] : Mo.measured(w) ? /** @type {[number] | [number, MeasuredHow]} */ ([px(w.um), ...(w.how === 'measured' ? [] : [w.how])]) : [null, 'unclear']);
  /** @returns {Extract<OwnRecordedAction, { type: 'checked' | 'unchecked' }>} */
  const area = (/** @type {string} */ kind) => { const { box, slices, type: _t, ...rest } = /** @type {Extract<PageAction, { type: 'missed-checked' | 'area-done' }>} */ (a); return { ...rest, type: 'checked', kind, box: [px(box.x0), px(box.y0), slices[0], px(box.x1), px(box.y1), slices[1]] }; };
  switch (a.type) {
    case 'move-node': { const { to, type: _t, ...rest } = a; return { ...rest, type: 'move', x: px(to.x), y: px(to.y), z: Mo.milli(to.z) }; }
    case 'attach': { if (!a.to) return a; const { to, ...rest } = a; return { ...rest, x: px(to.x), y: px(to.y), z: Mo.milli(to.z), onto: end(a.onto) }; }
    case 'connect': case 'draw': return { ...a, from: end(a.from), to: end(a.to) };
    case 'split': return { ...a, t: share(a.t) };
    case 'cut': return { ...a, ta: share(a.ta), tb: share(a.tb) };
    case 'decide': {
      const { segments: ids, verdict, type: _t, ...rest } = a;
      return verdict === 'accepted' ? { ...rest, type: 'approve', id: ids } : { ...rest, type: verdict === 'rejected' ? 'decline' : 'undecide', segments: ids };
    }
    case 'check-junction': { const { node, on, type: _t, ...rest } = a; return { ...rest, type: on ? 'approve' : 'unapprove', id: node }; }
    case 'unclear-junction': { const { on, ...rest } = a; return { ...rest, type: 'unclear', ...(on ? {} : { on: false }) }; }
    case 'set-width': {
      const { points, segments, width: w, type: _t, ...rest } = a;
      if (points) return { ...rest, type: 'width', points: points.map((p) => [p.point, ...width(p.width)]) };
      const [said, how] = width(w);
      return { ...rest, type: 'vessel-width', segments, ...(said != null && { width: said }), ...(how && { how }) };
    }
    case 'missed-checked': return area('missed');
    case 'area-done': return area(STEP);
    default: return a;
  }
}

// ---------- an action done ----------
/**
 * @param {Model} m
 * @param {readonly SegmentId[]} ids
 * @returns {number[] | null}
 */
const indices = (m, ids) => { const k = ids.map((id) => m.segments.findIndex((s) => s.id === id)); return k.includes(-1) ? null : k; };
// an end of a connection or a drawn vessel as the model's edits take it, its segment named by index; null when what it
// names is not there
/**
 * @param {Model} m
 * @param {RecordedEnd} t
 * @returns {End | null}
 */
function end(m, t) {
  if (typeof t === 'number') return Mo.nodesOf(m).has(t) ? { node: t } : null;
  if (t.length === 2) { const i = m.segments.findIndex((s) => s.id === t[0]); return i < 0 ? null : { segment: i, t: t[1] }; }
  return { point: { x: t[0] * m.um_per_px, y: t[1] * m.um_per_px, z: t[2] } };
}
/**
 * @param {Model} m
 * @param {Model} o
 * @param {readonly number[]} ids
 */
const sameWidth = (m, o, ids) => ids.every((id) => JSON.stringify(Mo.widthAt(m, id)) === JSON.stringify(Mo.widthAt(o, id)));
// a width as the model keeps a person's word: a diameter in µm with how it was got, a can't tell, or none (the
// algorithm's again)
/**
 * @param {Model} m
 * @param {number | null | undefined} w
 * @param {'measured' | 'nudge' | 'unclear' | 'walls' | undefined} how
 * @returns {Width | null}
 */
const said = (m, w, how) => (how === 'unclear' ? { how } : /** @type {number} */ (w) > 0 ? { um: /** @type {number} */ (w) * m.um_per_px, how: how ?? 'measured' } : null);
// a box of an action, in µm, as the model's areas keep one, with the slices it runs through
/**
 * @param {Model} m
 * @param {number[]} box
 * @returns {{ box: UmBox, slices: [number, number] }}
 */
const boxOf = (m, [x0, y0, z0, x1, y1, z1]) => {
  const um = (/** @type {number} */ v) => hundredths(v * m.um_per_px);
  return { box: { x0: um(x0), y0: um(y0), x1: um(x1), y1: um(y1) }, slices: [z0, z1] };
};
/**
 * @param {{ box: UmBox, slices: [number, number] }} at
 * @param {string} step
 * @param {{ readonly area?: number, readonly seen?: number, readonly seconds?: number }} a
 */
const region = ({ box, slices }, step, a) => ({ x: [box.x0, box.x1], y: [box.y0, box.y1], z: slices, step, ...(a.area != null && { area: a.area }),
  // an older file's answer came once every slice was seen, and says how many and how long it took
  ...(a.seen != null && { slices_seen: a.seen }), ...(a.seconds != null && { seconds: a.seconds }) });

// an area done in its four steps: its box kept, and every vessel the algorithm drew there that still waits for a
// verdict accepted, a doubt nobody answered too (req/vascular/truth/tasks); a width nobody said stays unsaid
/**
 * @param {Model} m
 * @param {{ box: UmBox, slices: [number, number] }} at
 * @param {{ readonly area?: number, readonly seen?: number, readonly seconds?: number }} a
 * @returns {Model}
 */
function areaDone(m, at, a) {
  /** @type {Model} */
  let o = { ...m, reviewed_regions: [...(m.reviewed_regions || []), region(at, STEP, a)] };
  for (const v of build(m, 1).vessels) {
    if (!inBox(m, at.box, v.path[v.path.length >> 1])) continue;
    const open = v.segments.filter((i) => Mo.unanswered(o.segments[i]));
    if (open.length) o = Mo.decide(o, open, 'accepted');
  }
  return o;
}

/**
 * @param {Model} m
 * @param {RecordedAction | RunAction} a
 * @returns {Model | Skip}
 */
function apply(m, a) {
  const vessel = () => indices(m, [/** @type {{ segment: SegmentId }} */ (a).segment]);
  const decided = (/** @type {readonly SegmentId[]} */ ids, /** @type {Verdict | null} */ verdict) => { const idx = indices(m, ids); return idx ? Mo.decide(m, idx, verdict) : GONE_VESSEL; };
  switch (a.type) {
    case 'move': {
      const n = Mo.nodesOf(m).get(a.node), to = { x: a.x * m.um_per_px, y: a.y * m.um_per_px, z: a.z };
      if (!n) return GONE_POINT;
      return n.x === to.x && n.y === to.y && n.z === to.z ? m : Mo.moveNode(m, a.node, to);
    }
    case 'attach': {
      if (!Mo.nodesOf(m).has(a.node)) return GONE_POINT;
      const onto = end(m, a.onto), to = { x: a.x * m.um_per_px, y: a.y * m.um_per_px, z: a.z };
      if (!onto) return typeof a.onto === 'number' ? GONE_POINT : GONE_VESSEL;
      const moved = Mo.moveNode(m, a.node, to), joined = Mo.attach(moved, a.node, onto), at = /** @type {Mo.Point} */ (Mo.nodesOf(m).get(a.node));
      // a tip dropped where it cannot attach has only moved
      return joined === moved && at.x === to.x && at.y === to.y && at.z === to.z ? m : joined;
    }
    case 'connect': case 'draw': {
      const [from, to] = [a.from, a.to].map((t) => end(m, t));
      if (!from || !to) return [a.from, a.to].some((t) => Array.isArray(t) && t.length === 2 && !end(m, t)) ? GONE_VESSEL : GONE_POINT;
      return a.type === 'connect' ? Mo.connect(m, from, to) : Mo.drawSegment(m, from, to)[0];
    }
    case 'split': { const [i] = vessel() ?? []; return i == null ? GONE_VESSEL : Mo.splitSegment(m, i, a.t)[0]; }
    case 'cut': { const [i] = vessel() ?? []; return i == null ? GONE_VESSEL : Mo.cutSegment(m, i, a.ta, a.tb); }
    case 'remove-bend': return Mo.nodesOf(m).has(a.node) ? Mo.removeBend(m, a.node) : GONE_POINT;
    case 'delete-node': return Mo.nodesOf(m).has(a.node) ? Mo.deleteNode(m, a.node) : GONE_POINT;
    case 'delete-segment': {
      const idx = indices(m, a.segments);
      if (!idx) return GONE_VESSEL;
      let o = m;
      for (const i of [...idx].sort((p, q) => q - p)) o = Mo.deleteSegment(o, i);
      return o;
    }
    case 'split-junction': return Mo.nodesOf(m).has(a.node) ? Mo.splitJunction(m, a.node, a.zScale) : GONE_POINT;
    case 'review': { const [i] = vessel() ?? []; return i == null ? GONE_VESSEL : Mo.review(m, i, a.verdict); }
    // the shell's approve: of vessels, by the list of their segments, or of a junction, by its id
    case 'approve': return Array.isArray(a.id) ? decided(a.id, 'accepted') : Mo.nodesOf(m).has(a.id) ? Mo.checkJunction(m, a.id, true) : GONE_POINT;
    case 'unapprove': return Array.isArray(a.id) ? decided(a.id, null) : Mo.nodesOf(m).has(a.id) ? Mo.checkJunction(m, a.id, false) : GONE_POINT;
    case 'decline': return decided(a.segments, 'rejected');
    case 'undecide': return decided(a.segments, null);
    case 'unclear': return Mo.nodesOf(m).has(a.node) ? Mo.markUnclear(m, a.node, a.on !== false) : GONE_POINT;
    case 'width': {
      if (!a.points.every(([id]) => Mo.nodesOf(m).has(id))) return GONE_POINT;
      const o = Mo.setWidths(m, a.points.map(([id, w, how]) => [id, said(m, w, how)]));
      return sameWidth(m, o, a.points.map(([id]) => id)) ? m : o;
    }
    // one width for the vessel its segments are, on a point at its middle when it runs from a junction to a junction
    // with none of its own (req/vascular/model/point-widths), else on every one of its points
    case 'vessel-width': {
      const idx = indices(m, a.segments);
      if (!idx) return GONE_VESSEL;
      const [base, mid] = Mo.midpoint(m, idx), w = said(m, a.width, a.how), ids = mid != null ? [mid] : Mo.widthPoints(m, idx);
      const o = Mo.setWidths(base, ids.map((id) => [id, w]));
      return base === m && sameWidth(m, o, ids) ? m : o;
    }
    case 'checked': {
      if (!Array.isArray(a.box) || a.box.length !== 6) return { skip: 'it names no box' };
      const at = boxOf(m, a.box);
      return a.kind === STEP ? areaDone(m, at, a) : { ...m, reviewed_regions: [...(m.reviewed_regions || []), region(at, a.kind, a)] };
    }
    case 'unchecked': {
      if (!Array.isArray(a.box) || a.box.length !== 6) return { skip: 'it names no box' };
      const at = region(boxOf(m, a.box), a.kind, {}), same = (/** @type {Region} */ g) => stepOf(g) === a.kind && JSON.stringify([g.x, g.y, g.z]) === JSON.stringify([at.x, at.y, at.z]);
      const k = (m.reviewed_regions || []).findLastIndex(same);
      return k < 0 ? m : { ...m, reviewed_regions: /** @type {Region[]} */ (m.reviewed_regions).filter((_, i) => i !== k) };
    }
    default: return { skip: 'not an action of this study' };
  }
}

/** @type {GtActions['run']} */
export function run(model, action) {
  const r = apply(model, recorded(model, action));
  if (isSkip(r)) return r;
  return r === model ? SAME : Mo.identify(r);
}

// ---------- how an action reads, and where it is ----------
/**
 * @param {number} n
 * @param {string} one
 * @param {string} many
 */
const plural = (n, one, many) => (n === 1 ? one : `${n} ${many}`);
// m: the model as it stands, whose µm per pixel a width is told in
/** @type {NonNullable<GtActions['describe']>} */
export function describe(given, count = 1, m = null) {
  const a = recorded(m, given), verdict = (/** @type {string} */ said, /** @type {number} */ n) => (count > 1 ? `${said} ${count} vessels` : `${said} ${plural(n, 'a vessel', 'vessels')}`);
  switch (a.type) {
    case 'run': return `${a.output?.edges?.length ?? a.output?.links?.length ?? 0} vessels`;
    case 'move': case 'move-node': return count > 1 ? `Moved ${count} points` : 'Moved a point';
    case 'attach': return count > 1 ? `Attached ${count} tips to vessels` : 'Attached a tip to a vessel';
    case 'connect': return count > 1 ? `Joined ${count} pairs of vessels` : 'Joined two vessels';
    case 'draw': return count > 1 ? `Drew ${count} vessel segments` : 'Drew a vessel segment';
    case 'split': return count > 1 ? `Added ${count} curve points` : 'Added a curve point';
    case 'cut': return count > 1 ? `Split ${count} vessels in two` : 'Split a vessel in two';
    case 'remove-bend': return count > 1 ? `Removed ${count} curve points` : 'Removed a curve point';
    case 'delete-node': return count > 1 ? `Deleted ${count} points` : 'Deleted a point';
    case 'delete-segment': return count > 1 ? `Deleted segments ${count} times` : `Deleted ${plural(a.segments.length, 'a segment', 'segments')}`;
    case 'split-junction': return count > 1 ? `Split ${count} junctions into crossing vessels` : 'Split a junction into crossing vessels';
    case 'review': return count > 1 ? `${a.verdict === 'accepted' ? 'Approved' : 'Declined'} ${count} vessels` : `${a.verdict === 'accepted' ? 'Approved' : 'Declined'} a vessel`;
    case 'decide': return verdict(a.verdict === 'accepted' ? 'Approved' : a.verdict === 'rejected' ? 'Declined' : 'Took back the verdict on', a.segments.length);
    case 'decline': return verdict('Declined', a.segments.length);
    case 'undecide': return verdict('Took back the verdict on', a.segments.length);
    case 'approve': case 'unapprove': case 'check-junction': {
      const on = a.type === 'check-junction' ? a.on : a.type === 'approve';
      if (Array.isArray(a.id)) return verdict(on ? 'Approved' : 'Took back the verdict on', a.id.length);
      return count > 1 ? `Judged ${count} junctions` : on ? 'Found a junction right' : 'Took back a junction verdict';
    }
    case 'width': case 'vessel-width': case 'set-width': {
      if (count > 1) return `Set ${count} widths`;
      const ws = a.type === 'width' ? a.points.map(([, w, how]) => ({ w, how })) : a.type === 'vessel-width' ? [{ w: a.width, how: a.how }] : [];
      if (!ws.length) return 'Set a width';
      if (ws[0].how === 'unclear') return 'Said can\'t tell of a width';
      if (ws[0].w == null) return 'Went back to the estimated width';
      return new Set(ws.map((x) => x.w)).size === 1 && m ? `Set a width: ${(ws[0].w * m.um_per_px).toFixed(2)} µm` : ws.length === 1 ? 'Set a width' : `Set the widths at ${plural(ws.length, 'a point', 'points')}`;
    }
    case 'unclear': case 'unclear-junction': return count > 1 ? `Said ${count} junctions can't be told` : a.on !== false ? 'Said a junction can\'t be told' : 'Took back can\'t tell on a junction';
    case 'checked': case 'missed-checked': case 'area-done': {
      if (a.type === 'area-done' || a.kind === STEP) return count > 1 ? `${count} tiles done` : `Tile ${/** @type {number} */ (a.area) + 1} done`;
      return count > 1 ? `Nothing else missing in ${count} tiles` : `Nothing else missing in tile ${/** @type {number} */ (a.area) + 1}`;
    }
    default: return a.type;
  }
}

const PAD_PX = 5;
// the item's box in image pixels, [x0, y0, x1, y1, z], z in slices: from the model as it stands, null when it is not there
/**
 * @param {VascularAction} given
 * @param {Model} m
 * @returns {[x0: number, y0: number, x1: number, y1: number, z: number] | null}
 */
export function where(given, m) {
  const a = recorded(m, given), um = m.um_per_px;
  const point = (/** @type {number} */ id) => { const n = Mo.nodesOf(m).get(id); return n ? { x: n.x / um, y: n.y / um, z: n.z } : null; };
  const segmentPoints = (/** @type {readonly SegmentId[]} */ ids) => { const k = indices(m, ids); return k && k.flatMap((i) => [point(m.segments[i].a), point(m.segments[i].b)]); };
  const at = (/** @type {RecordedEnd} */ t) => (typeof t === 'number' ? point(t) : t.length === 2 ? segmentPoints([t[0]])?.[0] : { x: t[0], y: t[1], z: t[2] });
  /** @type {({ x: number, y: number, z: number } | null | undefined)[] | null} */
  let ps = null;
  switch (a.type) {
    case 'move': case 'attach': ps = point(a.node) ? [{ x: a.x, y: a.y, z: a.z }] : null; break;
    case 'remove-bend': case 'delete-node': case 'split-junction': case 'unclear': ps = [point(a.node)]; break;
    case 'split': case 'cut': case 'review': ps = segmentPoints([a.segment]); break;
    case 'delete-segment': case 'decline': case 'undecide': case 'vessel-width': ps = segmentPoints(a.segments); break;
    case 'approve': case 'unapprove': ps = Array.isArray(a.id) ? segmentPoints(a.id) : [point(a.id)]; break;
    case 'width': ps = a.points.map(([id]) => point(id)); break;
    case 'connect': case 'draw': ps = [a.from, a.to].map(at); break;
    case 'checked': case 'unchecked': return a.box?.length === 6 ? [a.box[0], a.box[1], a.box[3], a.box[4], (a.box[2] + a.box[5]) / 2] : null;
    default: return null;
  }
  if (!ps?.length || ps.some((p) => !p)) return null;
  const xs = ps.map((p) => /** @type {Place} */ (p).x), ys = ps.map((p) => /** @type {Place} */ (p).y);
  return [Math.min(...xs) - PAD_PX, Math.min(...ys) - PAD_PX, Math.max(...xs) + PAD_PX, Math.max(...ys) + PAD_PX, ps.reduce((t, p) => t + /** @type {Place} */ (p).z, 0) / ps.length];
}
