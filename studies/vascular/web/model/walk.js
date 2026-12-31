// The walk through the Ground Truth Tasks, with no page (req/vascular/truth/tasks): the stack's areas in the order they are
// worked through, each area's four tasks and their items, what the walk has open and what each answer does to it.
//
// on: what the walk is laid over, {areas, zum, read}: the areas (count(), box(a, W, H), areaAt(fx, fy)), the µm per slice the
// view draws, and the width in µm the stack shows across vessel v at its point id, read(m, v, id): null where it shows no
// clear edges, undefined where it is not read yet; read itself null before there is a stack.
// walk: the shell's watched state's walk, as fresh() makes it; step and key: the step picked and the item asked, null for
// the walk's, the first not answered; adjust: µm the person stepped each point's width on the card, by point; point: the
// point chosen on the card's vessel; dir: the way the card slides in; reframe: counts each time the area is to be framed
// anew; moves: counts each time a part in the sandbox moved it.
import * as Mo from './model.js';
import { asksWidth, build, judged, widthsSaid } from './model_items.js';
import { STEP, STEPS_BEFORE, hundredths, within } from './gt_actions.js';
import { umText, widthAt, STEP_UM } from './widths.js';
import { modelOf } from './seen.js';
/** @import { TaskItem, MenuItem, TruthCheck } from "../../../../web/study/study_contract.js" */
/** @import { CurvePoint, MeasuredHow, Model, Place, UmBox, Width } from "./model.js" */
/** @import { Junction, Vessel } from "./model_items.js" */
/** @import { BothAction, PageAction, VascularAction } from "./gt_actions.js" */
/** @import { Pixels } from "./widths.js" */
/** @import { Hit } from "./drawing.js" */
/** @import { VascularPart } from "../vascular.js" */

/** @typedef {'doubts' | 'junctions' | 'missed' | 'vessels'} Step */
/** @typedef {number | 'mid'} WidthPoint */
/**
 * @typedef {Readonly<{ area: number | null, submit: boolean, dir: number, step: Step | null, key: string | null,
 *   adjust: { readonly [point: string]: number }, point: WidthPoint | null, reframe: number, moves: number }>} Walk
 */
/** @typedef {{ count(): number | null, box(a: number, W: number, H: number): number[], areaAt(fx: number, fy: number): number }} Areas */
/** @typedef {(m: Model, v: VesselItem, id: WidthPoint) => number | null | undefined} Reads */
/** @typedef {{ readonly areas: Areas, readonly zum: number, readonly read: Reads | null }} On */
/**
 * @typedef {{ model(): Model | null, act(action: VascularAction): unknown, walk(): Walk, set(walk: Walk): void,
 *   offer?(on: boolean): void }} Io
 */
/** @typedef {Junction & { key: string, at: Place, done: boolean }} JunctionItem */
/** @typedef {Vessel & { key: string, at: CurvePoint, points: WidthPoint[], said: (Width | null)[] }} VesselItem */
/** @typedef {(JunctionItem | VesselItem) & { answered: boolean }} StepItem */
/** @typedef {{ um: number | null, base: number | null, measured: number | null, how: MeasuredHow }} PointWidth */
/** @typedef {{ points: { id: WidthPoint, um: number }[], chosen: WidthPoint | null }} MarkWidth */
/**
 * @typedef {{ node: number, segments?: undefined, width?: undefined }
 *   | { segments: number[], width?: MarkWidth, node?: undefined }} MarkItem
 */
/** @typedef {{ item: MarkItem | null, box: UmBox | null }} Mark */
/** @typedef {Readonly<{ id: WidthPoint, um: number }>} RimDrag */

// an area done: every one of these points across it, each way, lies in a box kept for it
const PROBES = 4;
/** @type {readonly Step[]} */
export const STEPS = ['doubts', 'junctions', 'missed', 'vessels'];
// the Doubts step's vessels, each to keep or reject
export const { DOUBT_BELOW, doubtful } = Mo;
const NONE = Object.freeze({});
/**
 * @param {Walk} [was]
 * @returns {Walk}
 */
export const fresh = (was) => Object.freeze({ area: null, submit: false, dir: 0, step: null, key: null, adjust: NONE, point: null, reframe: was?.reframe ?? 0, moves: was?.moves ?? 0 });
// the walk with patch, the card's own choices dropped where reset
/**
 * @param {Walk} walk
 * @param {Partial<Walk>} patch
 * @param {boolean} [reset]
 * @returns {Walk}
 */
const changed = (walk, patch, reset = false) => Object.freeze({ ...walk, ...(reset && { key: null, adjust: NONE, point: null }), ...patch });

// ---------- the areas, in the order they are worked through: the shell's ----------
/**
 * @param {Model} m
 * @returns {[number, number]}
 */
const size = (m) => [m.size_px[0] * m.um_per_px, m.size_px[1] * m.um_per_px];
/** @param {On} on */
export const count = (on) => /** @type {number} */ (on.areas.count()) ** 2;
/** @param {number} a */
export const keyOf = (a) => `a${a}`;
// an area's box in µm, {x0, y0, x1, y1}
/**
 * @param {Model} m
 * @param {number} a
 * @param {On} on
 * @returns {UmBox}
 */
export function areaBox(m, a, on) {
  const [W, H] = size(m), [x0, y0, x1, y1] = on.areas.box(a, W, H).map(hundredths);
  return { x0, y0, x1, y1 };
}
// the area a point lies in; a curve running past the field's edge is in the area at that edge
/**
 * @param {Model} m
 * @param {{ readonly x: number, readonly y: number }} p
 * @param {On} on
 */
export function areaOf(m, p, on) {
  const [W, H] = size(m);
  return on.areas.areaAt(p.x / W, p.y / H);
}
/**
 * @param {Model} m
 * @param {number} a
 * @param {string} step
 * @param {On} on
 */
function covered(m, a, step, on) {
  const b = areaBox(m, a, on);
  for (let i = 0; i < PROBES; i++) for (let j = 0; j < PROBES; j++) {
    if (!within(m, step, b.x0 + (b.x1 - b.x0) * (i + .5) / PROBES, b.y0 + (b.y1 - b.y0) * (j + .5) / PROBES)) return false;
  }
  return true;
}
/**
 * @param {Model} m
 * @param {number} a
 * @param {On} on
 */
export const done = (m, a, on) => covered(m, a, STEP, on) || STEPS_BEFORE.every((s) => covered(m, a, s, on));
/**
 * @param {Model} m
 * @param {On} on
 */
const areasDone = (m, on) => Array.from({ length: count(on) }, (_, a) => done(m, a, on)).filter(Boolean).length;
// the first area not done in the walk from area a on, a itself first; null when all are
/**
 * @param {Model} m
 * @param {number} a
 * @param {On} on
 * @returns {number | null}
 */
export function nextOpen(m, a, on) {
  for (let k = 0; k < count(on); k++) { const b = (a + k) % count(on); if (!done(m, b, on)) return b; }
  return null;
}

// ---------- the areas' items: their vessels and their junctions, each by where it lies ----------
/**
 * @param {Model} m
 * @param {Vessel} v
 */
const segId = (m, v) => m.segments[v.segments[0]].id;
export const MID = 'mid';
/** @type {WeakMap<Model, { zum: number, items: { vessels: VesselItem[], junctions: JunctionItem[] } }>} */
const itemsCache = new WeakMap();
/**
 * @param {Model} m
 * @param {On} on
 * @returns {{ vessels: VesselItem[], junctions: JunctionItem[] }}
 */
export function itemsOf(m, on) {
  const had = itemsCache.get(m);
  if (had?.zum === on.zum) return had.items;
  const { vessels, junctions } = build(m, on.zum);
  const js = junctions.map((j) => ({ ...j, key: `j${j.id}`, at: { x: j.x, y: j.y, z: j.z }, done: judged(m, j.id) }))
    .sort((p, q) => p.y - q.y || p.x - q.x);
  // a vessel from a junction to a junction with no point of its own between is asked its width at its middle, MID, a
  // point its answer adds
  const vs = vessels.map(/** @returns {VesselItem} */ (v) => { const own = Mo.widthPoints(m, v.segments), points = own.length ? own : /** @type {WidthPoint[]} */ ([MID]); return { ...v, key: `v${segId(m, v)}`, at: v.path[v.path.length >> 1], points, said: points.map((id) => Mo.widthAt(m, /** @type {number} */ (id))) }; })
    .sort((p, q) => p.at.y - q.at.y || p.at.x - q.at.x);
  const items = { vessels: vs, junctions: js };
  itemsCache.set(m, { zum: on.zum, items });
  return items;
}
/**
 * @param {Model} m
 * @param {number} a
 * @param {On} on
 */
export const junctionsIn = (m, a, on) => itemsOf(m, on).junctions.filter((j) => areaOf(m, j, on) === a);
/**
 * @param {Model} m
 * @param {number} a
 * @param {On} on
 */
const vesselsIn = (m, a, on) => itemsOf(m, on).vessels.filter((v) => areaOf(m, v.at, on) === a);
// each step's items in an area, each with whether it is answered; the Missed step has none
/**
 * @param {Model} m
 * @param {number} a
 * @param {Step} step
 * @param {On} on
 * @returns {StepItem[]}
 */
export function stepItems(m, a, step, on) {
  if (step === 'doubts') return vesselsIn(m, a, on).filter(doubtful).map((v) => ({ ...v, answered: v.verdict != null }));
  if (step === 'junctions') return junctionsIn(m, a, on).map((j) => ({ ...j, answered: j.done }));
  if (step === 'vessels') return vesselsIn(m, a, on).filter(asksWidth)
    .map((v) => ({ ...v, answered: v.verdict === 'rejected' || widthsSaid(m, v.segments) }));
  return [];
}
/**
 * @param {Model} m
 * @param {number} a
 * @param {Step} step
 * @param {On} on
 */
export const stepDone = (m, a, step, on) => (step === 'missed' ? covered(m, a, 'missed', on) : stepItems(m, a, step, on).every((x) => x.answered));
// the step the area is on: the one picked, else the first not done, else the last
/**
 * @param {Model} m
 * @param {Walk} walk
 * @param {On} on
 * @returns {Step}
 */
export const stepNow = (m, walk, on) => walk.step ?? STEPS.find((k) => !stepDone(m, /** @type {number} */ (walk.area), k, on)) ?? 'vessels';
// the item the walk asks now: the one picked, else the step's first not answered
/**
 * @param {Model} m
 * @param {Walk} walk
 * @param {On} on
 * @returns {StepItem | null}
 */
export function current(m, walk, on) {
  const list = stepItems(m, /** @type {number} */ (walk.area), stepNow(m, walk, on), on);
  return list.find((x) => x.key === walk.key) ?? list.find((x) => !x.answered) ?? null;
}
// the walk with its key the item it asks now, as the card shows it: an item asked stays the one asked while the model
// changes under it
/**
 * @param {Model | null} m
 * @param {Walk} walk
 * @param {On} on
 * @returns {Walk}
 */
export function pin(m, walk, on) {
  if (!m || walk.area == null || walk.submit) return walk;
  const key = current(m, walk, on)?.key ?? null;
  return key === walk.key ? walk : changed(walk, { key });
}
// whether an area is open: annotating, on an area rather than Submit
/**
 * @param {Model | null} m
 * @param {Walk} walk
 * @param {boolean} tagging
 */
export const isOpen = (m, walk, tagging) => !!m && tagging && !walk.submit && walk.area != null;
// how far an area has got: its items answered in every step, its look for what was missed, and itself once done
/**
 * @param {Model} m
 * @param {number} a
 * @param {On} on
 */
export function progress(m, a, on) {
  const d = done(m, a, on);
  let did = 0, of = 2;
  for (const k of /** @type {const} */ (['doubts', 'junctions', 'vessels'])) { const l = stepItems(m, a, k, on); of += l.length; did += l.filter((x) => x.answered).length; }
  did += (covered(m, a, 'missed', on) ? 1 : 0) + (d ? 1 : 0);
  return { did: d ? of : did, of, done: d };
}
// What is still open, for Submit Ground Truth's checklist and the status bar's step; null with no model.
/**
 * @param {Model | null} m
 * @param {On} on
 * @returns {TruthCheck[] | null}
 */
export function openList(m, on) {
  if (!m) return null;
  const left = count(on) - areasDone(m, on);
  return [{ level: 'warn', grade: true, ok: !left, text: left ? `Tiles: ${left} of ${count(on)} left` : 'Tiles: every one done' }];
}

// ---------- the answers ----------
// whether an answer is the one the model already holds
/**
 * @param {Model} m
 * @param {PageAction | BothAction} a
 */
export function same(m, a) {
  const at = (/** @type {number | string} */ id) => m.segments.find((x) => x.id === id);
  if (a.type === 'set-width') return !!a.points && a.points.every(({ point, width }) => { const w = Mo.widthAt(m, point); const px = (/** @type {number | undefined} */ um) => (um == null ? null : Mo.milli(um / m.um_per_px)); return width ? !!w && w.how === width.how && px(w.um) === px(width.um) : !w; });
  if (a.type === 'decide') return a.verdict != null && a.segments.every((id) => at(id)?.verdict === a.verdict);
  if (a.type === 'check-junction') return Mo.checkedJunction(m, a.node) === a.on;
  if (a.type === 'unclear-junction') return Mo.unclearJunction(m, a.node) === a.on;
  return false;
}
/**
 * @param {Model} m
 * @param {{ readonly segments: readonly number[] }} v
 * @returns {number[]}
 */
export const ids = (m, v) => v.segments.map((i) => /** @type {number} */ (m.segments[i].id));

// io: what an answer does through the page, {model(), act(action), walk(), set(walk), offer(on)}: the model shown, a GT
// action of the log's, the walk and a new one for it, and the walk's area handed to the shell as its current one or none.
// to: an area, or null for Submit
// on and io as a part of the page has them: shell the study's shell, its watched state holding the walk
/**
 * @param {Pick<VascularPart, 'tasks' | 'viewer'>} shell
 * @returns {On}
 */
export const onOf = (shell) => ({ areas: shell.tasks.areas, zum: shell.viewer.three.S.zs, read: readsIn(shell.viewer.three.pixels()) });
/** @type {{ pixels: Pixels, read: Reads } | null} */
let stack = null;
const readsIn = (/** @type {Pixels | null} */ pixels) => { if (!pixels) return null; if (stack?.pixels !== pixels) stack = { pixels, read: readsOf(pixels) }; return stack.read; };
/**
 * @param {Pick<VascularPart, 'watched' | 'gt' | 'area'>} shell
 * @returns {Io}
 */
export function ioOf(shell) {
  const w = shell.watched, walk = () => w.get().study.walk, set = (/** @type {Walk} */ k) => w.set({ walk: k });
  // the shell's key T frames the open area anew
  const frame = () => set(changed(walk(), { reframe: walk().reframe + 1 }));
  return { model: () => modelOf(w.get()), act: shell.gt.act, walk, set, offer: (/** @type {boolean} */ on) => shell.area.current(on ? frame : null) };
}
/**
 * @param {Io} io
 * @param {On} on
 * @param {number | null} to
 * @param {number} [dir]
 */
export function go(io, on, to, dir = 1) {
  const walk = io.walk();
  if (!io.model()) return;
  io.set(pin(io.model(), changed(walk, { area: to ?? walk.area, submit: to == null, dir, step: null, reframe: walk.reframe + 1 }, true), on));
  io.offer?.(to != null);
}
/**
 * @param {Io} io
 * @param {On} on
 */
export const moveOn = (io, on) => { const m = io.model(), walk = io.walk(); go(io, on, nextOpen(/** @type {Model} */ (m), (/** @type {number} */ (walk.area) + 1) % count(on), on)); };
// an answer given on the current item: its action done, and on to the next
/**
 * @param {Io} io
 * @param {On} on
 * @param {PageAction | BothAction} action
 */
export async function answered(io, on, action) {
  const m = io.model(), walk = io.walk();
  if (!m || walk.area == null) return;
  // the answer the model already holds sends nothing and moves on all the same
  if (!same(m, action) && !await io.act(action)) return;
  // a step picked stays until nothing is left in it; then the walk's own
  const m2 = io.model();
  io.set(pin(m2, changed(walk, { dir: 1, step: walk.step && (!m2 || stepDone(m2, walk.area, walk.step, on)) ? null : walk.step }, true), on));
}
// an answer from the menu: on the card's own item, as the card gives it, on to the next; on another, that item alone
/**
 * @param {Io} io
 * @param {On} on
 * @param {string} key
 * @param {PageAction | BothAction} action
 */
export async function answer(io, on, key, action) {
  const m = io.model(), walk = io.walk(), open = walk.area != null && !walk.submit && current(/** @type {Model} */ (m), walk, on)?.key === key;
  if (open) return answered(io, on, action);
  if (!same(/** @type {Model} */ (m), action)) await io.act(action);
}
// Nothing else missing in area a: its look for what was missed recorded, one answer, given at any time
/**
 * @param {Io} io
 * @param {On} on
 * @param {Model} m
 * @param {number} a
 */
export async function missedChecked(io, on, m, a) {
  if (!await io.act({ type: 'missed-checked', area: a, box: areaBox(m, a, on), slices: [0, m.slices - 1] })) return;
  const walk = io.walk();
  if (a !== walk.area || walk.submit) return;
  if (walk.step === 'missed') io.set(pin(io.model(), changed(walk, { step: null }), on));
}
/**
 * @param {Io} io
 * @param {On} on
 * @param {Model} m
 * @param {number} a
 */
export async function areaDone(io, on, m, a) {
  if (!await io.act({ type: 'area-done', area: a, box: areaBox(m, a, on), slices: [0, m.slices - 1] })) return;
  const walk = io.walk();
  if (a === walk.area && !walk.submit) moveOn(io, on);
}
// the step's own button: Nothing else missing while the area's look for what was missed is not given, Tile done once
// every task of the area is done
/**
 * @param {Io} io
 * @param {On} on
 */
export async function stepButton(io, on) {
  const m = io.model(), walk = io.walk();
  if (!m || walk.area == null) return;
  const step = stepNow(m, walk, on);
  if (step === 'missed' && !stepDone(m, walk.area, 'missed', on)) return missedChecked(io, on, m, walk.area);
  if (STEPS.every((k) => stepDone(m, /** @type {number} */ (walk.area), k, on))) return areaDone(io, on, m, walk.area);
}

// ---------- the widths of a vessel's points (req/vascular/model/point-widths, req/vascular/truth/widths) ----------
// where a vessel's point lies, and the name its width is read by: another once the point moves
/** @param {Model} m @param {VesselItem} v @param {WidthPoint} id @returns {Place} */
const pointOf = (m, v, id) => (id === MID ? v.at : /** @type {Mo.Point} */ (m.nodes.get(id)));
/** @param {Model} m @param {VesselItem} v @param {WidthPoint} id */
export const readKey = (m, v, id) => { const n = pointOf(m, v, id); return `${v.key}:${id}:${n.x},${n.y},${n.z}`; };
// widths read out of a stack's own pixels, each once
/** @param {Pixels} pixels @returns {Reads} */
export function readsOf(pixels) {
  /** @type {Map<string, number | null>} */
  const kept = new Map();
  return (m, v, id) => {
    const key = readKey(m, v, id);
    if (!kept.has(key)) kept.set(key, widthAt(pixels, m, v, pointOf(m, v, id)).measured);
    return kept.get(key);
  };
}
// the algorithm's width at a point, a diameter; null where it gave none
/**
 * @param {Model} m
 * @param {WidthPoint} id
 * @param {VesselItem} [v]
 * @returns {number | null}
 */
export const algorithmUm = (m, id, v) => { const r = id === MID ? v?.at.r : m.nodes.get(id)?.r; return Number.isFinite(r) ? 2 * /** @type {number} */ (r) : null; };
// whether v is the vessel the width card asks about now
/**
 * @param {Model} m
 * @param {VesselItem} v
 * @param {Walk} walk
 * @param {On} on
 */
function onCard(m, v, walk, on) {
  if (walk.area == null || walk.submit || stepNow(m, walk, on) !== 'vessels') return false;
  return current(m, walk, on)?.key === v.key;
}
// what a point's width is now: on the card's own vessel, the one at half height, else the algorithm's, stepped by the
// person; elsewhere the person's answer, else that; with how it was got
/**
 * @param {Model} m
 * @param {VesselItem} v
 * @param {WidthPoint} id
 * @param {Walk} walk
 * @param {On} on
 * @returns {PointWidth}
 */
export function pointNow(m, v, id, walk, on) {
  const read = on.read?.(m, v, id), measured = read ?? null, base = on.read && read === undefined ? null : measured ?? algorithmUm(m, id, v);
  const said = Mo.widthAt(m, /** @type {number} */ (id)), card = onCard(m, v, walk, on), adjust = card ? walk.adjust[id] ?? 0 : 0;
  if (!card && Mo.measured(said)) return { um: said.um, base, measured, how: said.how };
  return { um: base != null ? Math.max(STEP_UM, base + adjust) : null, base, measured, how: !adjust && measured != null ? 'measured' : 'nudge' };
}
// the points of v the steps act on: the one chosen, or every one
/**
 * @param {VesselItem} v
 * @param {Walk} walk
 * @returns {WidthPoint[]}
 */
export const stepped = (v, walk) => (v.points.includes(/** @type {WidthPoint} */ (walk.point)) ? [/** @type {WidthPoint} */ (walk.point)] : v.points);
/**
 * @param {readonly (number | null)[]} ums
 * @returns {string | null}
 */
export const range = (ums) => { const u = /** @type {number[]} */ (ums.filter((x) => x != null)); return !u.length ? null : Math.max(...u) - Math.min(...u) < .005 ? umText(u[0]) : `${Math.min(...u).toFixed(2)}–${umText(Math.max(...u))}`; };
// the card's steps: its points' widths, or the one chosen, a step narrower or wider, or back at half height
/**
 * @param {Io} io
 * @param {On} on
 * @param {Model} m
 * @param {VesselItem} v
 * @param {number | null} by
 */
export function step(io, on, m, v, by) {
  const walk = io.walk(), adjust = { ...walk.adjust };
  for (const id of stepped(v, walk)) { const now = pointNow(m, v, id, walk, on); if (now.base != null) adjust[id] = by == null ? 0 : Math.round((Math.max(STEP_UM, /** @type {number} */ (now.um) + by) - now.base) / STEP_UM) * STEP_UM; }
  io.set(changed(walk, { adjust: Object.freeze(adjust) }));
}
// a dot of the card's vessel dragged to um: that point's width stepped in the card's steps from where it started
/**
 * @param {Io} io
 * @param {On} on
 * @param {Model} m
 * @param {VesselItem} v
 * @param {WidthPoint} id
 * @param {number} um
 */
export function dragged(io, on, m, v, id, um) {
  const walk = io.walk(), b = pointNow(m, v, id, walk, on).base;
  if (b != null) io.set(changed(walk, { adjust: Object.freeze({ ...walk.adjust, [id]: Math.round((um - b) / STEP_UM) * STEP_UM }) }));
}
// the set-width of points; at MID, of the vessel, whose answer adds the point
/**
 * @param {Model} m
 * @param {VesselItem} v
 * @param {{ point: WidthPoint, width: Width }[]} points
 * @returns {PageAction}
 */
const widthAction = (m, v, points) => (points[0]?.point === MID ? { type: 'set-width', segments: ids(m, v), width: points[0].width } : { type: 'set-width', points: /** @type {{ point: number, width: Width }[]} */ (points) });
// Agree: each point's width shown now, and how it was got; and Can't tell, on each point
/**
 * @param {Io} io
 * @param {On} on
 * @param {Model} m
 * @param {VesselItem} v
 */
export async function agreed(io, on, m, v) {
  const walk = io.walk();
  const points = v.points.map((id) => ({ id, now: pointNow(m, v, id, walk, on) })).filter((x) => x.now.um != null)
    .map(/** @returns {{ point: WidthPoint, width: Width }} */ ({ id, now }) => ({ point: id, width: { um: +/** @type {number} */ (now.um).toFixed(3), how: onCard(m, v, walk, on) ? now.how : now.measured != null && Math.abs(/** @type {number} */ (now.um) - now.measured) < 1e-9 ? 'measured' : 'nudge' } }));
  if (points.length) return answer(io, on, v.key, widthAction(m, v, points));
}
/**
 * @param {Io} io
 * @param {On} on
 * @param {Model} m
 * @param {VesselItem} v
 */
export const cannotTell = (io, on, m, v) => answer(io, on, v.key, widthAction(m, v, v.points.map((id) => ({ point: id, width: { how: 'unclear' } }))));

// ---------- the open item, on the view ----------
// The current task's item as the view marks it, {item, box}: item {segments: [i], width?} or {node: id}, or null; box the
// area being checked, in µm, or null. A width is its points' widths, {points: [{id, um}], chosen: id or null}, a dot on its
// rims at each point dragged to set that point's width (drag: {id, um}, the dot dragged now) or clicked to choose it.
/** @type {{ text: string, b: UmBox } | null} */
let boxed = null;
/**
 * @param {Model} m
 * @param {number} a
 * @param {On} on
 * @returns {UmBox}
 */
const steadyBox = (m, a, on) => { const b = areaBox(m, a, on), text = JSON.stringify(b); if (boxed?.text !== text) boxed = { text, b }; return boxed.b; };
/**
 * @param {Model | null} m
 * @param {Walk} walk
 * @param {boolean} tagging
 * @param {RimDrag | null} drag
 * @param {On} on
 * @returns {Mark}
 */
function markOf(m, walk, tagging, drag, on) {
  if (!isOpen(m, walk, tagging)) return { item: null, box: null };
  const step = stepNow(/** @type {Model} */ (m), walk, on), item = current(/** @type {Model} */ (m), walk, on), box = steadyBox(/** @type {Model} */ (m), /** @type {number} */ (walk.area), on);
  if (!item) return { item: null, box };
  if (step === 'junctions') return { item: { node: /** @type {JunctionItem} */ (item).id }, box };
  if (step === 'vessels' && on.read) {
    const points = /** @type {VesselItem} */ (item).points.map((id) => ({ id, um: drag?.id === id ? drag.um : pointNow(/** @type {Model} */ (m), /** @type {VesselItem} */ (item), id, walk, on).um }));
    if (!points.some((p) => p.um == null)) return { item: { segments: /** @type {VesselItem} */ (item).segments, width: { points: /** @type {MarkWidth['points']} */ (points), chosen: /** @type {VesselItem} */ (item).points.includes(/** @type {WidthPoint} */ (walk.point)) ? walk.point : null } }, box };
  }
  return { item: { segments: /** @type {VesselItem} */ (item).segments }, box };
}
// the mark as it was asked last, the same object while it reads the same
/** @type {{ args: unknown[], mark: Mark, text: string } | null} */
let marked = null;
/**
 * @param {Model | null} m
 * @param {Walk} walk
 * @param {boolean} tagging
 * @param {RimDrag | null} drag
 * @param {On} on
 * @returns {Mark}
 */
export function taskMark(m, walk, tagging, drag, on) {
  const args = [m, walk, tagging, drag, on.read, on.zum, on.areas.count()];
  if (marked && args.every((v, k) => Object.is(v, /** @type {{ args: unknown[] }} */ (marked).args[k]))) return marked.mark;
  const mark = markOf(m, walk, tagging, drag, on), text = JSON.stringify(mark);
  marked = { args, mark: marked?.text === text ? marked.mark : mark, text };
  return marked.mark;
}
// the area alone in the main view, a box in µm, while the shell frames the open area (req/shell/analysis/area-key); null
// for the whole stack
/**
 * @param {Model | null} m
 * @param {Walk} walk
 * @param {boolean} tagging
 * @param {boolean} framed
 * @param {On} on
 * @returns {UmBox | null}
 */
export const focusOf = (m, walk, tagging, framed, on) => (framed && isOpen(m, walk, tagging) ? steadyBox(/** @type {Model} */ (m), /** @type {number} */ (walk.area), on) : null);

// ---------- what is picked on the view, and the menu's answers ----------
// the vessels through what was picked, {node} or {segment}: the one its segment is of, or the ones through a point
/**
 * @param {Model} m
 * @param {Hit} h
 * @param {On} on
 */
function vesselsAt(m, h, on) {
  const live = (/** @type {number} */ i) => Mo.live(m.segments[i]);
  return itemsOf(m, on).vessels.filter((v) => (h.segment != null ? v.segments.includes(h.segment) : v.segments.some((i) => live(i) && (m.segments[i].a === h.node || m.segments[i].b === h.node))));
}
// What is picked on the view, {node} or {segment}, as the areas' task items (req/shell/ground-truth/selection): a junction
// is its Junctions step's; a vessel, or a point that is one vessel's alone, its Doubts step's and its Vessels step's, as
// each lists it, in the steps' order
/**
 * @param {Model | null} m
 * @param {Hit | null} h
 * @param {On} on
 * @returns {TaskItem[]}
 */
export function itemsAt(m, h, on) {
  if (!m || !h) return [];
  const j = h.node != null ? itemsOf(m, on).junctions.find((x) => x.id === h.node) : null;
  const vs = j ? [] : vesselsAt(m, h, on);
  const thing = j ?? (vs.length === 1 ? vs[0] : null);
  if (!thing) return [];
  const a = areaOf(m, j ?? thing.at, on);
  return STEPS.flatMap((k) => stepItems(m, a, k, on).filter((x) => x.key === thing.key).map((x) => ({ task: keyOf(a), step: k, item: x.key, done: x.answered })));
}
// The answers only the cards gave, on the view's right-click menu too (req/vascular/truth/menu): what was clicked, {node}
// or {segment, t}, given each as its card words it; items as the shell's menu
// takes them, {label, run} or {label, why}
/**
 * @param {Io} io
 * @param {On} on
 * @param {Hit} h
 * @returns {MenuItem[]}
 */
export function menuAnswers(io, on, h) {
  const m = io.model();
  if (!m) return [];
  const walk = io.walk(), vessels = vesselsAt(m, h, on);
  const v = vessels.length === 1 ? vessels[0] : null, doubt = v && doubtful(v) ? v : null;
  const j = h.node != null ? itemsOf(m, on).junctions.find((x) => x.id === h.node) ?? null : null;
  const p = h.node != null ? m.nodes.get(h.node) : Mo.curvePoint(m, h.segment, h.t);
  const a = p ? areaOf(m, p, on) : null, ready = a != null && !done(m, a, on) && STEPS.every((k) => stepDone(m, a, k, on));
  // an answer is listed where it fits what was clicked (a low-confidence vessel, a junction, a vessel, a place in an area),
  // greyed saying why where it fits but does not apply now
  /** @returns {MenuItem[]} */
  const opt = (/** @type {unknown} */ fits, /** @type {string} */ label, /** @type {(() => void) | false | null | undefined} */ fn, /** @type {string} */ why) =>
    (!fits ? [] : [fn ? { label, run: fn } : { label, why }]);
  const checked = j && Mo.checkedJunction(m, j.id), unclear = j && Mo.unclearJunction(m, j.id);
  // the width card's answers, on any vessel; Nothing else missing, in the area clicked
  const kept = v && v.verdict !== 'rejected', measured = kept && v.points.some((id) => pointNow(m, v, id, walk, on).um != null);
  const missing = a != null && !stepDone(m, a, 'missed', on);
  return [
    ...opt(doubt, 'Keep', doubt && (() => answer(io, on, doubt.key, { type: 'decide', segments: ids(m, doubt), verdict: 'accepted' })), ''),
    ...opt(doubt, 'Reject', doubt && (() => answer(io, on, doubt.key, { type: 'decide', segments: ids(m, doubt), verdict: 'rejected' })), ''),
    ...opt(j, 'Junction', j && !checked && (() => answer(io, on, j.key, { type: 'check-junction', node: j.id, on: true })), 'Found right already'),
    ...opt(j, "Can't tell", j && !unclear && (() => answer(io, on, j.key, { type: 'unclear-junction', node: j.id, on: true })), "Said can't tell already"),
    ...opt(j, 'Take back the verdict', j && (checked || unclear) && (() => io.act({ type: checked ? 'check-junction' : 'unclear-junction', node: j.id, on: false })), 'Not judged yet'),
    ...opt(v, 'Agree with this width', measured && (() => agreed(io, on, m, /** @type {VesselItem} */ (v))), kept ? 'No width to agree with yet' : 'Not on a vessel declined'),
    ...opt(v, "Can't tell this width", kept && (() => cannotTell(io, on, m, /** @type {VesselItem} */ (v))), 'Not on a vessel declined'),
    ...opt(a != null, 'Nothing else missing', missing && (() => missedChecked(io, on, m, /** @type {number} */ (a))), 'Said of this tile already'),
    ...opt(a != null, 'Tile done', ready && (() => areaDone(io, on, m, /** @type {number} */ (a))), a != null && done(m, a, on) ? 'This tile is done already' : 'A step of this tile is not done yet'),
  ];
}
