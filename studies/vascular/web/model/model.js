// A vessel model: junctions and tips joined by smooth curves, the format algorithm/vessel_model.py
// writes (vessel-model/2). Each edge is a centripetal Catmull-Rom curve from node a to node b through
// its "via" points, which sit on the vessel. x, y and r (radius) are µm from the image's top-left
// corner, z is in slices. Everything here is plain data in, data out, so the edits can be tested
// without a browser.
//
// A vessel's width is on its points (req/vascular/model/point-widths): every point but a junction carries one, and
// it runs straight from one point to the next; from a junction to a vessel's nearest point it is that point's.
//
// In memory the model is points joined by segments: an edge's via points are points where only that
// edge passes, so moving a point drags the curve, adding one adds a bend, and removing one lets the
// curve run smoother. Writing the model back collapses each run of such points into one edge again.
//
// Each edge has a state. "vessel" is drawn by the extractor with confidence, or by the owner;
// "candidate" is a low-confidence vessel the extractor kept for the owner to review, which becomes
// "accepted" or "rejected". A rejected edge stays in the model as a recorded "no", but is no part
// of the network: junctions, tips and every edit see only the others. Junctions and tips are counted
// over confirmed vessels only, so a candidate turns a point into a junction once it is accepted.
// The owner's verdict goes on a confident vessel too; "proposed" keeps the state the extractor gave
// each edge it drew ("vessel" or "candidate"), so the verdicts can be scored against it, and an edge
// the owner drew has none. The study's saved file is a model of model.schema.json, the graph of the vessels there:
// every point a node [id, x, y, z, width], in pixels and slices, and every stretch between two points a link [a, b]
// (graph writes it, parse reads it back). It holds none of these states, and nothing a person did on it.
//
// No function here writes the model it is given: an edit returns a new model holding every point and segment it did
// not change as the same object (req/vascular/model/edits-share), and a segment as a new one whenever a point its
// curve passes through or bends towards moves, or a point at its end changes width.

/** @import { Json } from "../../../../web/study/study_contract.js" */

/** @typedef {'vessel' | 'candidate' | 'accepted' | 'rejected'} SegmentState */
/** @typedef {'ab' | 'ba'} Flow */
/** @typedef {'measured' | 'nudge' | 'walls'} MeasuredHow */
/** @typedef {{ readonly um: number, readonly how: MeasuredHow }} MeasuredWidth */
/** @typedef {MeasuredWidth | { readonly how: 'unclear', readonly um?: undefined }} Width */
/** @typedef {{ x: number, y: number, z: number }} Place */
/** @typedef {Place & { r?: number }} CurvePoint */
/** @typedef {CurvePoint & { id: number, width?: Width }} Point */
/**
 * @typedef {{ id?: number, a: number, b: number, state: SegmentState, proposed?: 'vessel' | 'candidate', confidence?: number,
 *   vessel?: Json, flow?: Flow, extra?: { readonly [key: string]: unknown }, part?: number }} Segment
 */
/** @typedef {{ x: number[], y: number[], z?: number[], step?: string, area?: number, slices_seen?: number, seconds?: number }} Region */
/** @typedef {{ polygon: [x: number, y: number][], reason?: string }} Excluded */
/** @typedef {{ x0: number, y0: number, x1: number, y1: number }} UmBox */
/** @typedef {{ last: [number, number], lastSeg: [number, number] }} Held */
/**
 * @typedef {{ format: string, status?: string, source?: string, slices: number, size_px: [W: number, H: number], um_per_px: number,
 *   z_step_um?: number | null, nodes: Points, segments: Segment[], dense_regions?: UmBox[], reviewed_regions?: Region[],
 *   excluded_regions?: Excluded[], checked_junctions?: number[], unclear_junctions?: number[], last?: number, lastSeg?: number,
 *   held?: Held }} Model
 */
/** @typedef {Omit<Model, 'nodes'> & { nodes: Map<number, Point> }} ModelRead */
/** @typedef {'checked_junctions' | 'unclear_junctions'} JunctionList */
/** @typedef {{ node: number, segment?: undefined, t?: undefined, point?: undefined }} AtNode */
/** @typedef {{ segment: number, t: number, node?: undefined, point?: undefined }} AtSegment */
/** @typedef {{ point: Place, node?: undefined, segment?: undefined, t?: undefined }} AtPoint */
/** @typedef {AtNode | AtSegment | AtPoint} End */

// ---------- the files a model is read from ----------
/** @typedef {CurvePoint & { id: number, width?: Width }} FilePoint */
/**
 * @typedef {{ a: number, b: number, via?: (CurvePoint & { id?: number, width?: Width })[], segment_ids?: number[],
 *   state?: SegmentState, proposed?: 'vessel' | 'candidate', confidence?: number, vessel?: Json, flow?: Flow, drawn?: boolean,
 *   checked?: boolean, id?: number, [key: string]: unknown }} FileEdge
 */
/**
 * @typedef {{ format: string, slices: number, um_per_px: number, size_px: [W: number, H: number], nodes: FilePoint[], edges?: FileEdge[],
 *   segments?: FileEdge[], work?: unknown, reviewed_regions?: Region[], excluded_regions?: Excluded[], [key: string]: unknown }} LegacyFile
 */
/** @typedef {[id: number, how: 'measured' | 'nudge' | 'unclear' | 'walls']} SaidWidth */
/** @typedef {{ kind: string, box: number[], area?: number }} CheckedBox */
/** @typedef {{ approved?: (number | [a: number, b: number])[], checked?: CheckedBox[], unclear?: number[], widths?: SaidWidth[] }} Work */
/**
 * @typedef {{ image: { name?: string, size: [W: number, H: number, Z: number], um_per_px: number, z_step_um?: number },
 *   nodes: [id: number, x: number, y: number, z: number, width?: number][], links: [a: number, b: number, confidence?: number][],
 *   excluded?: Excluded[], work?: Work, format?: undefined }} Graph
 */
/** @typedef {Graph | LegacyFile} ModelFile */

export const FORMAT = 'vessel-model/2';
// the model as a file held it before the graph: the vessels that are there, each checked once a person accepted it
export const MODEL_FORMAT = 'vessel-model/3';
const FORMATS = ['vessel-model/1', FORMAT, MODEL_FORMAT];

/** @type {readonly SegmentState[]} */
export const STATES = ['vessel', 'candidate', 'accepted', 'rejected'];
/** @type {ReadonlySet<SegmentState>} */
const CONFIRMED = new Set(['vessel', 'accepted']);
/** @param {{ readonly state: SegmentState }} s */
export const confirmed = (s) => CONFIRMED.has(s.state);
/** @param {{ readonly state: SegmentState }} s */
export const live = (s) => s.state !== 'rejected';

export class ModelError extends Error {}

// Where a point's slot is kept: a whole-number id in an array of CHUNK ids, one of a Map of them, so an edit copies the
// Map and the arrays it writes, however far apart the ids; any other id a file gives in a Map beside.
const CHUNK = 1024, indexed = Number.isSafeInteger, chunkOf = (/** @type {number} */ id) => Math.floor(id / CHUNK), inChunk = (/** @type {number} */ id) => ((id % CHUNK) + CHUNK) % CHUNK;
// The model's points, read as a Map (get, has, size, keys, values, entries, forEach, each in the order the points were
// added) and written only by an edit here, through edit(). They are kept as arrays, so an edit copies two arrays and the
// points it changes, never every point.
/** @extends {Map<number, Point>} */
class Points extends Map {
  /** @type {(Point | undefined)[]} */ #slots; /** @type {Map<number, (number | undefined)[]>} */ #at; /** @type {Map<number, number> | null} */ #odd; /** @type {number} */ #size;
  /**
   * @param {(Point | undefined)[]} [slots]
   * @param {Map<number, (number | undefined)[]>} [at]
   * @param {Map<number, number> | null} [odd]
   * @param {number} [size]
   */
  constructor(slots = [], at = new Map(), odd = null, size = 0) { super(); this.#slots = slots; this.#at = at; this.#odd = odd; this.#size = size; }
  /**
   * @param {Iterable<readonly [number, Point]>} entries
   * @returns {Points}
   */
  static from(entries) { const w = new Points().edit(); for (const [id, n] of entries) w.set(id, n); return w.done(); }
  /** @param {number} id */
  #slot(id) { return indexed(id) ? this.#at.get(chunkOf(id))?.[inChunk(id)] : this.#odd?.get(id); }
  /** @param {number} id */
  get(id) { const k = this.#slot(id); return k === undefined ? undefined : this.#slots[k]; }
  /** @param {number} id */
  has(id) { return this.#slot(id) !== undefined; }
  get size() { return this.#size; }
  /** @returns {MapIterator<Point>} */
  *values() { for (const n of this.#slots) if (n !== undefined) yield n; }
  /** @returns {MapIterator<number>} */
  *keys() { for (const n of this.#slots) if (n !== undefined) yield n.id; }
  /** @returns {MapIterator<[number, Point]>} */
  *entries() { for (const n of this.#slots) if (n !== undefined) yield [n.id, n]; }
  [Symbol.iterator]() { return this.entries(); }
  /**
   * @param {(value: Point, key: number, map: Map<number, Point>) => void} f
   * @param {unknown} [self]
   */
  forEach(f, self) { for (const n of this.#slots) if (n !== undefined) f.call(self, n, n.id, this); }
  /** @returns {never} */
  set() { throw new TypeError('a model\'s points change only by an edit, which returns a new model'); }
  /** @returns {never} */
  delete() { this.set(); }
  /** @returns {never} */
  clear() { this.set(); }
  // a writer over these points that copies an array on its first write to it; done() gives the points it leaves, these
  // same points when it wrote none
  edit() {
    const base = this;
    let slots = this.#slots, at = this.#at, odd = this.#odd, size = this.#size, own = false, ownAt = /** @type {Set<number> | null} */ (null), ownOdd = false;
    const slot = (/** @type {number} */ id) => (indexed(id) ? at.get(chunkOf(id))?.[inChunk(id)] : odd?.get(id));
    const mine = () => { if (!own) { slots = slots.slice(); own = true; } return slots; };
    const place = (/** @type {number} */ id, /** @type {number | undefined} */ k) => {
      if (indexed(id)) {
        if (!ownAt) { at = new Map(at); ownAt = new Set(); }
        const c = chunkOf(id);
        if (!ownAt.has(c)) { at.set(c, at.get(c)?.slice() ?? []); ownAt.add(c); }
        /** @type {(number | undefined)[]} */ (at.get(c))[inChunk(id)] = k;
        return;
      }
      if (!ownOdd) { odd = new Map(odd); ownOdd = true; }
      if (k === undefined) /** @type {Map<number, number>} */ (odd).delete(id); else /** @type {Map<number, number>} */ (odd).set(id, k);
    };
    return {
      get: (/** @type {number} */ id) => { const k = slot(id); return k === undefined ? undefined : slots[k]; },
      has: (/** @type {number} */ id) => slot(id) !== undefined,
      /**
       * @param {number} id
       * @param {Point} n
       */
      set(id, n) {
        const k = slot(id);
        if (k !== undefined) { mine()[k] = n; return; }
        mine().push(n); place(id, slots.length - 1); size++;
      },
      /** @param {number} id */
      delete(id) { const k = slot(id); if (k === undefined) return; mine()[k] = undefined; place(id, undefined); size--; },
      *keys() { for (const n of slots) if (n !== undefined) yield n.id; },
      /** @returns {Points} */
      done() {
        if (!own) return base;
        // the gaps points deleted leave, closed once they outnumber the points
        if (slots.length > 2 * size + 64) return Points.from((/** @returns {Generator<[number, Point]>} */ function* () { for (const n of slots) if (n !== undefined) yield [n.id, n]; })());
        return new Points(slots, at, odd, size);
      },
    };
  }
}

// One edit's working copy of model m: d.model is the new model, its fields m's until the edit writes one. A point or a
// segment is copied on the edit's first write to it (node, segment), the arrays that hold them on their first change;
// done() gives the new model.
/** @param {Model} m */
function draft(m) {
  const o = { ...m }, points = m.nodes.edit(), mine = /** @type {Set<Point | Segment>} */ (new Set());
  let own = false;
  const segments = () => { if (!own) { o.segments = m.segments.slice(); own = true; } return o.segments; };
  return {
    model: o, points, segments,
    /** @param {number} id */
    node(id) {
      const n = points.get(id);
      if (n === undefined || mine.has(n)) return n;
      const c = { ...n }; mine.add(c); points.set(id, c); return c;
    },
    /** @param {number} k */
    segment(k) {
      const s = o.segments[k];
      if (s === undefined || mine.has(s)) return s;
      const c = { ...s }; mine.add(c); segments()[k] = c; return c;
    },
    /** @param {(s: Segment) => boolean} keep */
    keep(keep) { o.segments = o.segments.filter(keep); own = true; },
    /** @returns {Model} */
    done() { o.nodes = points.done(); return o; },
  };
}
/** @typedef {ReturnType<typeof draft>} Draft */

// Every point and every segment has an id, a whole number that stays its own through edits: a run's are numbered in the
// order its output lists them, and a new one's is one more than the largest the model has had (`last` for points,
// `lastSeg` for segments), so none is given twice. A run that follows a person's own points and segments is numbered
// after them (`held`, the span of ids that are the run's, which a new id steps over).
/**
 * @param {{ last?: number, lastSeg?: number, readonly held?: Held }} m
 * @param {'last' | 'lastSeg'} key
 * @param {(id: number) => boolean} taken
 * @param {() => number} [floor]
 */
const nextId = (m, key, taken, floor = () => 0) => {
  let id = (m[key] ?? floor()) + 1;
  const span = m.held?.[key];
  if (span && id >= span[0] && id <= span[1]) id = span[1] + 1;
  while (taken(id)) id++;
  m[key] = id;
  return id;
};
// the nearest thousandth: of a pixel, a slice or a width, as a file and an action keep them
/** @param {number} v */
export const milli = (v) => Math.round(v * 1000) / 1000 + 0;

// Checks a parsed JSON file and returns the model with ids made consistent: every segment names two
// existing, different points, no segment is listed twice, and no point is left unconnected. Reads
// the straight-segment vessel-model/1 files and the model files of vessel-model/3 too.
/**
 * @param {ModelFile} j
 * @returns {Model}
 */
export function parse(j) {
  if (isGraph(j)) return fromGraph(j);
  if (!j || !FORMATS.includes(j.format)) throw new ModelError(`it is not a vessel model (expected format "${MODEL_FORMAT}")`);
  for (const k of /** @type {const} */ (['slices', 'um_per_px'])) if (!(j[k] > 0)) throw new ModelError(`it has no "${k}"`);
  if (!Array.isArray(j.size_px) || j.size_px.length !== 2) throw new ModelError('it has no "size_px"');
  const v3 = j.format === MODEL_FORMAT, v2 = j.format === FORMAT || v3, list = v2 ? j.edges : j.segments;
  if (!Array.isArray(j.nodes) || !Array.isArray(list)) throw new ModelError(`it has no "nodes" or "${v2 ? 'edges' : 'segments'}"`);
  const { nodes: _n, segments: _s, edges: _e, work: _w, ...rest } = j;
  /** @type {ModelRead} */
  const m = { ...rest, format: FORMAT, nodes: new Map(), segments: [] };
  // a model file's boxes are areas done, and it is a model saved, so corrected
  if (v3) Object.assign(m, { status: 'corrected', reviewed_regions: (j.reviewed_regions || []).map((g) => ({ ...g, step: 'area' })) });
  for (const n of j.nodes) {
    if (![n.x, n.y, n.z].every(Number.isFinite)) throw new ModelError(`point ${n.id} has no position`);
    m.nodes.set(n.id, pt(n.id, n));
  }
  let next = newId(m.nodes);
  const seen = new Set();
  // the ids the file gives: a curve point's own, when it is a whole number no other point holds, and an edge's segment_ids,
  // when it names one segment of its edge each and none another edge has
  const reserved = new Set(), claimed = /** @type {Set<number>} */ (new Set()), given = /** @type {Map<number, number[]>} */ (new Map());
  list.forEach((e, k) => {
    for (const p of (v2 && e.via) || []) if (Number.isInteger(p?.id) && !m.nodes.has(/** @type {number} */ (p.id)) && !reserved.has(p.id)) reserved.add(p.id);
    const want = ((v2 && e.via) || []).length + 1, own = e.segment_ids;
    if (Array.isArray(own) && own.length === want && own.every((x) => Number.isInteger(x) && x > 0) && new Set(own).size === want && own.every((x) => !claimed.has(x))) {
      own.forEach((x) => claimed.add(x)); given.set(k, own);
    }
  });
  let nextSeg = 1;
  const freshSeg = () => { while (claimed.has(nextSeg)) nextSeg++; claimed.add(nextSeg); return nextSeg++; };
  const freshPoint = () => { while (m.nodes.has(next) || reserved.has(next)) next++; return next++; };
  const taken = new Set();
  for (const n of j.nodes) if (n.width != null) readWidth(n.width, `(point ${n.id})`);
  for (const [ei, s] of list.entries()) {
    if (!m.nodes.has(s.a) || !m.nodes.has(s.b)) throw new ModelError(`${v2 ? 'an edge' : 'a segment'} names a point that does not exist (${s.a}–${s.b})`);
    // a file written before segments had a state holds only the extractor's confident vessels; a model file's checked
    // vessel reads as accepted, one a person drew among them, and an unchecked one as open to a verdict
    const state = v3 ? (s.checked ? 'accepted' : 'vessel') : s.state ?? 'vessel';
    if (!STATES.includes(state)) throw new ModelError(`${v2 ? 'an edge' : 'a segment'} has the unknown state "${state}" (${s.a}–${s.b})`);
    const ids = [s.a], flow = FLOWS.includes(s.flow) ? s.flow : null;
    // a verdict in a file written before "proposed": only a candidate could take one
    const proposed = v3 ? 'vessel' : /** @type {unknown[]} */ (['vessel', 'candidate']).includes(s.proposed) ? s.proposed : state === 'vessel' || state === 'candidate' ? state : 'candidate';
    const { id: _i, a: _a, b: _b, via: _v, segment_ids: _si, state: _st, confidence: _c, vessel: _ve, flow: _f, proposed: _p, drawn: _d, checked: _ch, ...rest } = s;
    const extra = Object.keys(rest).length ? rest : null;
    // a model file's edge stays the edge it is: its ends are where the file put them, whatever met there before
    const part = v3 ? ei + 1 : null;
    for (const p of (v2 && s.via) || []) {
      if (![p.x, p.y, p.z].every(Number.isFinite)) throw new ModelError(`a curve point on edge ${s.a}–${s.b} has no position`);
      if (p.width != null) readWidth(p.width, `(a curve point on edge ${s.a}–${s.b})`);
      const id = Number.isInteger(p.id) && reserved.has(p.id) && !taken.has(p.id) ? /** @type {number} */ (p.id) : freshPoint();
      taken.add(id); m.nodes.set(id, pt(id, p)); ids.push(id);
    }
    ids.push(s.b);
    for (let i = 1; i < ids.length; i++) {
      const k = key(ids[i - 1], ids[i]);
      if (ids[i - 1] !== ids[i] && !seen.has(k)) {
        seen.add(k);
        m.segments.push(seg(ids[i - 1], ids[i], { id: given.get(ei)?.[i - 1] ?? freshSeg(), state, proposed: s.drawn ? null : proposed, confidence: s.confidence, vessel: s.vessel, flow, extra, part }));
      }
    }
  }
  if (j.excluded_regions != null) {
    if (!Array.isArray(j.excluded_regions)) throw new ModelError('its "excluded_regions" is not a list');
    for (const r of j.excluded_regions) if (!Array.isArray(r?.polygon) || r.polygon.length < 3 || !r.polygon.every((q) => q?.length === 2 && q.every(Number.isFinite)))
      throw new ModelError('an excluded area has no outline of at least three points');
  }
  m.last = Math.max(0, ...m.nodes.keys()); m.lastSeg = Math.max(0, ...claimed);
  return pruned(m);
}

// ---------- the model as its file holds it ----------
/**
 * @param {ModelFile} j
 * @returns {j is Graph}
 */
const isGraph = (j) => !!j && typeof j === 'object' && j.format === undefined && Array.isArray(j.nodes) && Array.isArray(j.links);
// The graph of the model's vessels (model.schema.json): the points its confirmed segments pass, in the model's own
// order, each [id, x, y, z, width], x, y and the width (a diameter: a person's where they gave one, else the
// algorithm's; left out where neither is known) in pixels and z in slices, to the thousandth; each confirmed segment a
// link [a, b], with the algorithm's confidence third where it is below 1; the damaged areas' outlines in pixels; and
// in `image` the stack's size, [width, height, slices], with its calibration.
/**
 * @param {Model} m
 * @returns {Graph}
 */
export function graph(m) {
  const um = m.um_per_px, px = (/** @type {number} */ v) => milli(v / um), links = m.segments.filter(confirmed), met = new Set(links.flatMap((s) => [s.a, s.b]));
  const areas = (m.excluded_regions || []).map((r) => ({ polygon: r.polygon.map(([x, y]) => /** @type {[number, number]} */ ([px(x), px(y)])), ...(r.reason != null && { reason: r.reason }) }));
  return { image: { size: [...m.size_px, m.slices], um_per_px: um, ...(m.z_step_um != null && { z_step_um: m.z_step_um }) },
    nodes: [...m.nodes.values()].filter((n) => met.has(n.id)).map((n) => { const r = radius(m, n.id); return /** @type {[number, number, number, number, number?]} */ ([n.id, px(n.x), px(n.y), milli(n.z), ...(r != null ? [px(2 * r)] : [])]); }),
    links: links.map((s) => /** @type {[number, number, number?]} */ ([s.a, s.b, ...(Number.isFinite(s.confidence) && /** @type {number} */ (s.confidence) < 1 ? [s.confidence] : [])])),
    ...(areas.length && { excluded: areas }) };
}
// A file's graph as the model: every link a vessel there, its points' widths the algorithm's until `work` says whose
// they are. work: what a person did on the model, which no file holds (the links and junctions they approved, the
// junctions and widths they could not tell, the widths they set, the areas they checked), handed by the shell from
// the file's history.
/**
 * @param {Graph} j
 * @returns {Model}
 */
function fromGraph(j) {
  const im = j.image ?? {}, um = im.um_per_px, [W, H, Z] = Array.isArray(im.size) ? im.size : /** @type {number[]} */ ([]);
  if (!(um > 0)) throw new ModelError('it has no "um_per_px"');
  if (!(W > 0) || !(H > 0) || !(Z > 0)) throw new ModelError('it has no "size"');
  const work = j.work ?? {}, said = new Map((work.widths ?? []).map(([id, how]) => [id, how]));
  const approved = new Set(/** @type {[number, number][]} */ ((work.approved ?? []).filter(Array.isArray)).map(([a, b]) => key(a, b)));
  /** @type {ModelRead} */
  const m = { format: FORMAT, status: j.links.length ? 'corrected' : 'draft', source: im.name, slices: Z, size_px: [W, H], um_per_px: um, z_step_um: im.z_step_um ?? null,
    nodes: new Map(), segments: [], dense_regions: [],
    reviewed_regions: (work.checked ?? []).filter((c) => c.box?.length === 6).map(({ kind, box: [x0, y0, z0, x1, y1, z1], area }) => (
      { x: [hundredth(x0 * um), hundredth(x1 * um)], y: [hundredth(y0 * um), hundredth(y1 * um)], z: [z0, z1], step: kind, ...(area != null && { area }) })),
    excluded_regions: (j.excluded ?? []).map((r) => ({ polygon: r.polygon.map(([x, y]) => [x * um, y * um]), ...(r.reason != null && { reason: r.reason }) })),
    checked_junctions: /** @type {number[]} */ ((work.approved ?? []).filter(Number.isInteger)).sort((a, b) => a - b), unclear_junctions: [...(work.unclear ?? [])].sort((a, b) => a - b) };
  if (!/** @type {number[]} */ (m.unclear_junctions).length) delete m.unclear_junctions;
  for (const [id, x, y, z, w] of /** @type {[number, number, number, number, number][]} */ (j.nodes)) {
    if (!Number.isInteger(id) || m.nodes.has(id) || ![x, y, z].every(Number.isFinite)) throw new ModelError(`point ${id} has no position, or is listed twice`);
    const how = said.get(id), width = how === 'unclear' ? { how } : how && w > 0 ? { um: w * um, how } : null;
    m.nodes.set(id, { id, x: x * um, y: y * um, z, ...(w > 0 && { r: w * um / 2 }), ...(width && { width }) });
  }
  const seen = new Set();
  for (const [a, b, confidence] of j.links) {
    if (!m.nodes.has(a) || !m.nodes.has(b) || a === b || seen.has(key(a, b))) throw new ModelError(`a link names a point that does not exist, or is listed twice (${a}–${b})`);
    seen.add(key(a, b));
    m.segments.push(seg(a, b, { id: m.segments.length + 1, state: approved.has(key(a, b)) ? 'accepted' : 'vessel', proposed: 'vessel', confidence }));
  }
  m.last = Math.max(0, ...m.nodes.keys()); m.lastSeg = m.segments.length;
  return pruned(m);
}
// A run's model numbered after a person's own points and segments, the first `points` and `segs` ids: its ids moved up
// past them, and the ids below left for the actions that made theirs to give again as they are replayed on it.
/**
 * @param {Model} m
 * @param {number} points
 * @param {number} segs
 * @returns {Model}
 */
export function after(m, points, segs) {
  if (!points && !segs) return m;
  /** @type {Model} */
  const o = { ...m, nodes: Points.from([...m.nodes.values()].map((n) => [n.id + points, { ...n, id: n.id + points }])),
    segments: m.segments.map((s) => ({ ...s, id: /** @type {number} */ (s.id) + segs, a: s.a + points, b: s.b + points })),
    held: { last: [points + 1, points + (m.last ?? 0)], lastSeg: [segs + 1, segs + (m.lastSeg ?? 0)] }, last: 0, lastSeg: 0 };
  for (const k of /** @type {const} */ (['checked_junctions', 'unclear_junctions'])) if (m[k]) o[k] = m[k].map((id) => id + points);
  return o;
}
// a length in µm as an area's box keeps it
/** @param {number} v */
export const hundredth = (v) => Math.round(v * 100) / 100;
// What a person did on the model that its file does not hold: the junctions found right, by their ids, and the vessels
// accepted or drawn, each link by its two points; the areas checked, each by the step it was checked for, its box
// [x0, y0, z0, x1, y1, z1] in pixels and slices; the junctions nobody could tell; and the points whose width a
// person said, each with how.
/**
 * @param {Model} m
 * @returns {Work}
 */
export function work(m) {
  const um = m.um_per_px, px = (/** @type {number} */ v) => milli(v / um), has = (/** @type {number} */ id) => m.nodes.has(id);
  const widths = [...m.nodes.values()].filter((n) => n.width).map((n) => /** @type {SaidWidth} */ ([n.id, /** @type {Width} */ (n.width).how]));
  const unclear = (m.unclear_junctions || []).filter(has);
  return { approved: [...(m.checked_junctions || []).filter(has), ...m.segments.filter((s) => confirmed(s) && (s.state === 'accepted' || !s.proposed)).map((s) => /** @type {[number, number]} */ ([s.a, s.b]))],
    checked: (m.reviewed_regions || []).filter((g) => g.x?.length === 2 && g.y?.length === 2).map((g) => (
      { kind: g.step || 'missed', box: [px(g.x[0]), px(g.y[0]), g.z?.[0] ?? 0, px(g.x[1]), px(g.y[1]), g.z?.[1] ?? m.slices - 1], ...(g.area != null && { area: g.area }) })),
    ...(unclear.length && { unclear }), ...(widths.length && { widths }) };
}

// Blood flows along an edge as "ab" (from a to b) or "ba"; with no flow the direction is unknown.
/** @type {readonly unknown[]} */
const FLOWS = ['ab', 'ba'];
// A segment carries its flow as "ab" or "ba" between its own ends. Seen from its end p: whether blood flows away from p.
/**
 * @param {Segment} s
 * @param {number} p
 * @returns {{ out: boolean | null }}
 */
const from = (s, p) => ({ out: s.flow == null ? null : (s.flow === 'ab') === (p === s.a) });
// the fields of a segment running from p, given what `from` reports for it there
/**
 * @param {{ out: boolean | null }} at
 * @returns {{ flow?: Flow }}
 */
const flowing = ({ out }) => (out != null ? { flow: out ? 'ab' : 'ba' } : {});
/** @param {Segment} s */
const bare = ({ flow: _f, ...rest }) => rest;

/**
 * @param {number} a
 * @param {number} b
 */
const key = (a, b) => (a < b ? `${a}-${b}` : `${b}-${a}`);
// a radius the file does not give stays unknown rather than zero; width is a person's word on the width there
/**
 * @param {number} id
 * @param {CurvePoint & { width?: Width }} p
 * @returns {Point}
 */
const pt = (id, p) => ({ id, x: p.x, y: p.y, z: p.z, ...(Number.isFinite(p.r) && { r: p.r }), ...(p.width && { width: p.width }) });
// confidence is the extractor's score and vessel its guess at which branch continues a trunk; a
// segment the owner drew has neither, and stays without them
// extra holds the edge's fields this viewer has no use for, written back as they came
/**
 * @param {number} a
 * @param {number} b
 * @param {{ id?: number, state: SegmentState, proposed?: 'vessel' | 'candidate' | null, confidence?: number, vessel?: Json, flow?: Flow | null,
 *   extra?: { readonly [key: string]: unknown } | null, part?: number | null }} like
 * @returns {Segment}
 */
const seg = (a, b, { id, state, proposed, confidence, vessel, flow, extra, part }) => ({ ...(id != null && { id }), a, b, state, ...(proposed && { proposed }), ...(confidence != null && { confidence }),
  ...(vessel != null && { vessel }), ...(flow != null && { flow }), ...(extra && { extra }), ...(part != null && { part }) });
/**
 * @param {Segment} p
 * @param {Segment} q
 */
const sameEdge = (p, q) => p.state === q.state && p.proposed === q.proposed && p.confidence === q.confidence && p.vessel === q.vessel && p.extra === q.extra && p.part === q.part;

// The segments at each point, rejected ones included, since a recorded "no" keeps its own ends.
/** @param {Model} m */
function incidence(m) {
  const inc = /** @type {Map<number, number[]>} */ (new Map());
  m.segments.forEach((s, i) => { for (const n of [s.a, s.b]) { if (!inc.has(n)) inc.set(n, []); /** @type {number[]} */ (inc.get(n)).push(i); } });
  return inc;
}
// A point inside one edge: exactly two segments meet there, and they belong to the same edge.
/**
 * @param {Model} m
 * @param {Map<number, number[]>} inc
 * @param {number} id
 */
function throughPoint(m, inc, id) {
  const l = inc.get(id);
  return l?.length === 2 && l[0] !== l[1] && sameEdge(m.segments[l[0]], m.segments[l[1]]) ? l : null;
}

// The model's edges: each a run of segments between points that are not inside one edge, as the
// ordered point ids from a to b.
/** @typedef {Segment & { ids: number[], segments: number[] }} Edge */
/**
 * @param {Model} m
 * @returns {Edge[]}
 */
export function edges(m) {
  const inc = incidence(m), used = new Set(), out = /** @type {Edge[]} */ ([]);
  const other = (/** @type {Segment} */ s, /** @type {number} */ n) => (s.a === n ? s.b : s.a);
  m.segments.forEach((s, i) => {
    if (used.has(i)) return;
    used.add(i);
    const ids = [s.a, s.b], segs = [i];
    for (const forward of [true, false]) {
      for (;;) {
        const end = forward ? /** @type {number} */ (ids.at(-1)) : ids[0], l = throughPoint(m, inc, end);
        const j = l && l.find((k) => !used.has(k));
        if (j == null) break;
        used.add(j);
        if (forward) { ids.push(other(m.segments[j], end)); segs.push(j); } else { ids.unshift(other(m.segments[j], end)); segs.unshift(j); }
      }
    }
    out.push({ ids, segments: segs, ...m.segments[i] });
  });
  return out;
}

// ---------- a point's width, as a person said it ----------
// {um, how, on}: how is "measured" (the width at half height across the vessel there, agreed), "nudge" (stepped from it)
// or "unclear" (the person could not tell); um, a diameter in µm, on "measured" and "nudge". A point nobody said anything
// of has none, and its width is the algorithm's.
/** @type {readonly unknown[]} */
export const WIDTH_HOWS = ['measured', 'nudge', 'unclear'];
// walls: a width a model file may carry that the page does not set
/** @type {ReadonlySet<unknown>} */
const MEASURED = new Set(['measured', 'nudge', 'walls']);
/**
 * @param {Width | null | undefined} w
 * @returns {w is MeasuredWidth}
 */
export const measured = (w) => !!w && MEASURED.has(w.how);
/**
 * @param {{ readonly how?: string, readonly um?: number }} w
 * @param {string} at
 */
function readWidth(w, at) {
  if (!WIDTH_HOWS.includes(w?.how) && !MEASURED.has(w?.how)) throw new ModelError(`a width says neither of ${WIDTH_HOWS.join(', ')} ${at}`);
  if (MEASURED.has(w.how) && !(/** @type {number} */ (w.um) > 0)) throw new ModelError(`a width set by hand has no µm ${at}`);
}
// a point's radius: the person's where they said one, else the algorithm's; null when unknown
/**
 * @param {Model} m
 * @param {number} id
 * @returns {number | null}
 */
export function radius(m, id) {
  const n = m.nodes.get(id), w = n?.width;
  if (measured(w)) return w.um / 2;
  return Number.isFinite(n?.r) ? /** @type {number} */ (/** @type {Point} */ (n).r) : null;
}
// whether a point is a junction, three or more of the live vessels meeting there, which carries no vessel's width
/** @type {WeakMap<Model, Set<number>>} */
const junctionsOf = new WeakMap();
/**
 * @param {Model} m
 * @param {number} id
 */
export function isJunction(m, id) {
  if (!junctionsOf.has(m)) { const d = degrees(m, live); junctionsOf.set(m, new Set([...d].filter(([, k]) => k >= 3).map(([k]) => k))); }
  return /** @type {Set<number>} */ (junctionsOf.get(m)).has(id);
}
// the points along segments segs, one vessel's, that carry its width, in their order along it
/**
 * @param {Model} m
 * @param {readonly number[]} segs
 * @returns {number[]}
 */
export function widthPoints(m, segs) {
  const out = [], seen = new Set();
  for (const i of segs) for (const id of [m.segments[i]?.a, m.segments[i]?.b]) if (id != null && !seen.has(id)) { seen.add(id); if (!isJunction(m, id)) out.push(id); }
  return out;
}
/**
 * @param {Model} m
 * @param {number} id
 * @returns {Width | null}
 */
export const widthAt = (m, id) => m.nodes.get(id)?.width ?? null;
// the points given each their width ([id, width] pairs), or none with width null
/**
 * @param {Model} m
 * @param {Iterable<readonly [number, Width | null]>} pairs
 * @returns {Model}
 */
export function setWidths(m, pairs) {
  const d = draft(m), set = new Set();
  for (const [id, w] of pairs) { const n = d.node(id); if (!n) continue; delete n.width; if (w) n.width = w; set.add(id); }
  m.segments.forEach((s, k) => { if (set.has(s.a) || set.has(s.b)) d.segment(k); });
  return d.done();
}
// a vessel from a junction to a junction with no point of its own between: one at its middle, which takes its width there
/**
 * @param {Model} m
 * @param {readonly number[]} segs
 * @returns {[Model, number | null]}
 */
export function midpoint(m, segs) {
  if (widthPoints(m, segs).length) return [m, null];
  const i = segs[0], s = m.segments[i];
  if (!s) return [m, null];
  return splitSegment(m, i, .5);
}

/**
 * @param {Model} m
 * @param {{ readonly [key: string]: unknown }} [extra]
 */
export function toJSON(m, extra = {}) {
  const { nodes, segments, last: _l, lastSeg: _ls, held: _h, ...rest } = m;
  const es = edges(m), ends = new Set(es.flatMap((e) => [e.ids[0], e.ids.at(-1)]));
  const at = (/** @type {number} */ id) => ({ ...nodes.get(id) });
  return { ...rest, ...extra, format: FORMAT,
    nodes: [...nodes.values()].filter((n) => ends.has(n.id)),
    edges: es.map((e, k) => {
      const start = from(m.segments[e.segments[0]], e.ids[0]), end = from(m.segments[/** @type {number} */ (e.segments.at(-1))], /** @type {number} */ (e.ids.at(-1)));
      const out = start.out ?? (end.out == null ? null : !end.out);
      return { ...e.extra, id: k + 1, segment_ids: e.segments.map((i) => m.segments[i].id), a: e.ids[0], b: e.ids.at(-1), ...(e.vessel != null && { vessel: e.vessel }), state: e.state,
        ...(e.proposed ? { proposed: e.proposed } : { drawn: true }),
        ...(e.confidence != null && { confidence: e.confidence }),
        ...(out != null && { flow: out ? 'ab' : 'ba' }), via: e.ids.slice(1, -1).map(at) };
    }) };
}

// ---------- the curve ----------
// For each segment, the points either side of it along its edge (null at an edge's end), cached
// per model since a model is never changed in place.
/** @type {WeakMap<Model, [number | null, number | null][]>} */
const around = new WeakMap();
/**
 * @param {Model} m
 * @returns {[number | null, number | null][]}
 */
export function neighbourhood(m) {
  if (around.has(m)) return /** @type {[number | null, number | null][]} */ (around.get(m));
  const inc = incidence(m), out = m.segments.map((s, i) => {
    const beyond = (/** @type {number} */ n) => { const l = throughPoint(m, inc, n); if (!l) return null; const t = m.segments[l[0] === i ? l[1] : l[0]]; return t.a === n ? t.b : t.a; };
    return /** @type {[number | null, number | null]} */ ([beyond(s.a), beyond(s.b)]);
  });
  around.set(m, out);
  return out;
}

// The point at t (0..1) along segment i's stretch of its curve: centripetal Catmull-Rom through the
// segment's ends and the points either side, with an edge's end continued straight past itself.
/**
 * @param {Model} m
 * @param {number} i
 * @param {number} t
 * @returns {CurvePoint}
 */
export function curvePoint(m, i, t) {
  const s = m.segments[i], [pa, pb] = neighbourhood(m)[i];
  const P1 = /** @type {Point} */ (m.nodes.get(s.a)), P2 = /** @type {Point} */ (m.nodes.get(s.b));
  const mirror = (/** @type {Place} */ p, /** @type {Place} */ q) => ({ x: 2 * p.x - q.x, y: 2 * p.y - q.y, z: 2 * p.z - q.z });
  const P0 = pa != null ? /** @type {Point} */ (m.nodes.get(pa)) : mirror(P1, P2), P3 = pb != null ? /** @type {Point} */ (m.nodes.get(pb)) : mirror(P2, P1);
  /** @type {CurvePoint} */
  const out = catmullRom(P0, P1, P2, P3, t), [r1, r2] = segmentRadii(m, i);
  if (r1 != null && r2 != null) out.r = r1 + (r2 - r1) * t;
  return out;
}

// Segment i's radius at its two ends, the width running straight between them: a junction end takes the other end's;
// null where unknown.
/**
 * @param {Model} m
 * @param {number} i
 * @returns {[number | null, number | null]}
 */
export function segmentRadii(m, i) {
  const s = m.segments[i], ja = isJunction(m, s.a), jb = isJunction(m, s.b);
  const own = (/** @type {number} */ id) => { const r = m.nodes.get(id)?.r; return Number.isFinite(r) ? /** @type {number} */ (r) : null; };
  // a segment between two junctions, a vessel with no point between: its ends' own size
  if (ja && jb) return [own(s.a), own(s.b)];
  const ra = radius(m, s.a), rb = radius(m, s.b);
  return [ja ? rb : ra, jb ? ra : rb];
}

// Centripetal Catmull-Rom between P1 and P2 (Barry and Goldman's form), over x, y and z as stored.
/**
 * @param {Place} P0
 * @param {Place} P1
 * @param {Place} P2
 * @param {Place} P3
 * @param {number} t
 * @returns {Place}
 */
export function catmullRom(P0, P1, P2, P3, t) {
  const P = [P0, P1, P2, P3].map((p) => [p.x, p.y, p.z]);
  const d = (/** @type {number[]} */ a, /** @type {number[]} */ b) => Math.max(Math.sqrt(Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2])), 1e-6);
  const t0 = 0, t1 = d(P[0], P[1]), t2 = t1 + d(P[1], P[2]), t3 = t2 + d(P[2], P[3]);
  const u = t1 + (t2 - t1) * t;
  const lerp = (/** @type {number[]} */ a, /** @type {number[]} */ b, /** @type {number} */ ta, /** @type {number} */ tb) => a.map((v, k) => ((tb - u) * v + (u - ta) * b[k]) / (tb - ta));
  const A1 = lerp(P[0], P[1], t0, t1), A2 = lerp(P[1], P[2], t1, t2), A3 = lerp(P[2], P[3], t2, t3);
  const B1 = lerp(A1, A2, t0, t2), B2 = lerp(A2, A3, t1, t3), C = lerp(B1, B2, t1, t2);
  return { x: C[0], y: C[1], z: C[2] };
}

// n + 1 points along segment i's stretch of curve, ends included.
/**
 * @param {Model} m
 * @param {number} i
 * @param {number} n
 * @returns {CurvePoint[]}
 */
export const sampleSegment = (m, i, n) => Array.from({ length: n + 1 }, (_, k) => curvePoint(m, i, k / n));

// The model with every segment that has no id, or repeats one an earlier segment has, given the next one; the model
// itself when none needs one.
/**
 * @param {Model} m
 * @returns {Model}
 */
export function identify(m) {
  if (identified(m.segments)) return m;
  const seen = new Set(), taken = new Set(m.segments.map((s) => s.id));
  const o = { lastSeg: m.lastSeg ?? Math.max(0, .../** @type {number[]} */ (m.segments.map((s) => s.id).filter(Number.isInteger))), held: m.held };
  let changed = false;
  const segments = m.segments.map((s) => {
    if (Number.isInteger(s.id) && !seen.has(s.id)) { seen.add(s.id); return s; }
    changed = true;
    const id = nextId(o, 'lastSeg', (k) => taken.has(k)); seen.add(id); taken.add(id);
    return { ...s, id };
  });
  return changed ? { ...m, segments, lastSeg: o.lastSeg } : m;
}

// whether every segment's id is a whole number no other segment holds, told by marks in an array as long as the ids
// reach, which an edit can afford where a Set of every id it cannot; false too when the ids reach far past the segments
/** @param {readonly Segment[]} segs */
function identified(segs) {
  const seen = new Uint8Array(4 * segs.length + 1024);
  for (const s of segs) {
    const id = s.id;
    if (!(Number.isInteger(id) && /** @type {number} */ (id) >= 0 && /** @type {number} */ (id) < seen.length) || seen[/** @type {number} */ (id)]) return false;
    seen[/** @type {number} */ (id)] = 1;
  }
  return true;
}

// How many segments meet at each point: confirmed vessels by default, or those `which` picks.
/**
 * @param {Model | ModelRead} m
 * @param {(s: Segment) => boolean} [which]
 */
export function degrees(m, which = confirmed) {
  const d = /** @type {Map<number, number>} */ (new Map());
  for (const s of m.segments) if (which(s)) { d.set(s.a, (d.get(s.a) || 0) + 1); d.set(s.b, (d.get(s.b) || 0) + 1); }
  return d;
}
/**
 * @param {Model} m
 * @param {number} id
 * @returns {number[]}
 */
export const neighbours = (m, id) => m.segments.filter((s) => live(s) && (s.a === id || s.b === id)).map((s) => (s.a === id ? s.b : s.a));
/**
 * @param {Model} m
 * @param {number} a
 * @param {number} b
 */
const between = (m, a, b) => m.segments.find((s) => live(s) && key(s.a, s.b) === key(a, b));

// a file's model, read into a Map, with no point that no segment reaches, its points as an edit keeps them
/**
 * @param {ModelRead} m
 * @returns {Model}
 */
function pruned(m) {
  const d = degrees(m, () => true);
  for (const id of [...m.nodes.keys()]) if (!d.get(id)) m.nodes.delete(id);
  m.nodes = Points.from(m.nodes);
  return /** @type {Model} */ (m);
}
// of the points ids, those no segment reaches any more taken out of the draft; a model has no other such point
/**
 * @param {Draft} d
 * @param {readonly number[]} ids
 */
function prune(d, ids) {
  const left = new Set(ids);
  for (const s of d.model.segments) { left.delete(s.a); left.delete(s.b); if (!left.size) return; }
  for (const id of left) d.points.delete(id);
}
/** @param {{ keys(): Iterable<number> }} points */
function newId(points) { let k = 0; for (const id of points.keys()) if (id > k) k = id; return k + 1; }
/**
 * @param {Draft} d
 * @param {CurvePoint & { width?: Width }} p
 */
function addNode(d, p) {
  const id = nextId(d.model, 'last', (k) => d.points.has(k), () => newId(d.points) - 1);
  d.points.set(id, pt(id, p));
  return id;
}
/** @type {{ readonly state: SegmentState }} */
const DRAWN = { state: 'vessel' };
/**
 * @param {Draft} d
 * @param {number} a
 * @param {number} b
 * @param {Parameters<typeof seg>[2]} [like]
 */
function link(d, a, b, like = DRAWN) {
  if (a === b) return false;
  const old = d.model.segments.findIndex((s) => key(s.a, s.b) === key(a, b));
  if (old >= 0 && live(d.model.segments[old])) return false;
  if (old >= 0) d.segments().splice(old, 1);   // drawn again where a rejected candidate lay: the owner has changed their mind
  d.segments().push(seg(a, b, like)); return true;
}
// the ends of the segments that the draft takes out with keep
/**
 * @param {Draft} d
 * @param {(s: Segment) => boolean} keep
 */
function dropped(d, keep) {
  /** @type {number[]} */
  const ends = [];
  for (const s of d.model.segments) if (!keep(s)) ends.push(s.a, s.b);
  d.keep(keep);
  return ends;
}
// the less certain of two segments' states, for a segment that replaces both
/**
 * @param {Segment} p
 * @param {Segment} q
 */
const merged = (p, q) => (p.state === 'candidate' ? p : q.state === 'candidate' ? q : confirmed(p) ? p : q);

// Each edit returns a new model and leaves the one it was given unchanged.

/**
 * @param {Model} m
 * @param {number} id
 * @param {Place} p
 * @returns {Model}
 */
export function moveNode(m, id, p) {
  const d = draft(m);
  Object.assign(/** @type {Point} */ (d.node(id)), { x: p.x, y: p.y, z: p.z });
  shaped(d, id);
  return d.done();
}
// the draft's segments whose curve point id shapes copied: those ending there and, past a point inside an edge, the next
// one along it, whose curve bends towards id
/**
 * @param {Draft} d
 * @param {number} id
 */
function shaped(d, id) {
  const segs = d.model.segments, far = [];
  for (let k = 0; k < segs.length; k++) { const s = segs[k]; if (s.a === id || s.b === id) { d.segment(k); far.push(s.a === id ? s.b : s.a); } }
  if (!far.length) return;
  const at = far.map(() => /** @type {number[]} */ ([]));
  for (let k = 0; k < segs.length; k++) for (let j = 0; j < far.length; j++) if (segs[k].a === far[j] || segs[k].b === far[j]) at[j].push(k);
  for (const l of at) if (l.length === 2 && sameEdge(segs[l[0]], segs[l[1]])) l.forEach((k) => d.segment(k));
}

/**
 * @param {Model} m
 * @param {number} i
 * @returns {Model}
 */
export function deleteSegment(m, i) {
  const d = draft(m), s = m.segments[i];
  d.segments().splice(i, 1);
  if (s) prune(d, [s.a, s.b]);
  return d.done();
}

/**
 * @param {Model} m
 * @param {number} id
 * @returns {Model}
 */
export function deleteNode(m, id) {
  const d = draft(m);
  prune(d, dropped(d, (s) => !live(s) || (s.a !== id && s.b !== id)));
  return d.done();
}

// A curve point taken out: the curve runs on from one neighbour to the other.
/**
 * @param {Model} m
 * @param {number} id
 * @returns {Model}
 */
export function removeBend(m, id) {
  const nb = neighbours(m, id);
  if (nb.length !== 2) return m;
  const p = /** @type {Segment} */ (between(m, id, nb[0])), q = /** @type {Segment} */ (between(m, id, nb[1])), here = from(p, nb[0]), there = from(q, nb[1]);
  const d = draft(m);
  prune(d, dropped(d, (s) => !live(s) || (s.a !== id && s.b !== id)));
  for (const n of nb) if (!d.points.has(n)) d.points.set(n, /** @type {Point} */ (m.nodes.get(n)));
  link(d, nb[0], nb[1], { ...bare(merged(p, q)), ...flowing({ out: here.out ?? (there.out == null ? null : !there.out) }) });
  return d.done();
}

// A point placed on the curve of segment i at fraction t from its first end, so the curve and its width keep their
// shape until the point is moved; returns [model, new point id].
/**
 * @param {Model} m
 * @param {number} i
 * @param {number} t
 * @returns {[Model, number]}
 */
export function splitSegment(m, i, t) {
  const d = draft(m), s = m.segments[i], p = curvePoint(m, i, t);
  const id = addNode(d, p);
  d.segments().splice(i, 1, seg(s.a, id, s), seg(id, s.b, s));
  return [d.done(), id];
}

// Segment i cut in two between fractions ta < tb along it: each half ends in a tip of its own, on the curve where it
// was cut, and keeps the segment's state. Unchanged when ta and tb are not in order inside the segment.
/**
 * @param {Model} m
 * @param {number} i
 * @param {number} ta
 * @param {number} tb
 * @returns {Model}
 */
export function cutSegment(m, i, ta, tb) {
  const s = m.segments[i];
  if (!s || !(0 < ta && ta < tb && tb < 1)) return m;
  const d = draft(m), p = curvePoint(m, i, ta), q = curvePoint(m, i, tb), pa = addNode(d, p), qb = addNode(d, q);
  d.segments().splice(i, 1, seg(s.a, pa, s), seg(qb, s.b, s));
  return d.done();
}

// The junction is wrong: its vessels pass each other instead of meeting. The branches are paired off
// most-opposite first (a vessel runs straight through a crossing), each pair keeps its own point at
// the depth between its two neighbours, and a branch left over becomes a tip set a little back from
// the crossing so it reads as detached. zScale converts slices to µm for the angles.
/**
 * @param {Model} m
 * @param {number} id
 * @param {number} [zScale]
 * @returns {Model}
 */
export function splitJunction(m, id, zScale = 1) {
  const nb = neighbours(m, id);
  if (nb.length < 3) return m;
  const N = /** @type {Point} */ (m.nodes.get(id));
  const dir = nb.map((k) => { const P = /** @type {Point} */ (m.nodes.get(k)), v = [P.x - N.x, P.y - N.y, (P.z - N.z) * zScale], l = Math.hypot(...v) || 1; return v.map((x) => x / l); });
  const left = new Set(nb.map((_, i) => i)), groups = [];
  while (left.size >= 2) {
    let best = /** @type {[number, number, number] | null} */ (null);
    for (const i of left) for (const j of left) if (i < j) {
      const c = dir[i][0] * dir[j][0] + dir[i][1] * dir[j][1] + dir[i][2] * dir[j][2];
      if (!best || c < best[2]) best = [i, j, c];
    }
    groups.push([/** @type {[number, number, number]} */ (best)[0], /** @type {[number, number, number]} */ (best)[1]]); left.delete(/** @type {[number, number, number]} */ (best)[0]); left.delete(/** @type {[number, number, number]} */ (best)[1]);
  }
  for (const i of left) groups.push([i]);
  const like = nb.map((k) => /** @type {Segment} */ (between(m, id, k)));
  const d = draft(m);
  d.keep((s) => !live(s) || (s.a !== id && s.b !== id));
  if (!d.model.segments.some((s) => s.a === id || s.b === id)) d.points.delete(id);
  for (const g of groups) {
    const ps = g.map((i) => /** @type {Point} */ (m.nodes.get(nb[i])));
    /** @type {CurvePoint} */
    const p = g.length === 2
      ? { x: N.x, y: N.y, z: (ps[0].z + ps[1].z) / 2 }
      : { x: N.x + (ps[0].x - N.x) * .25, y: N.y + (ps[0].y - N.y) * .25, z: N.z + (ps[0].z - N.z) * .25 };
    // no longer a junction, the point takes the width its vessels had there
    const rs = /** @type {number[]} */ (g.map((i) => curvePoint(m, m.segments.indexOf(like[i]), like[i].a === id ? 0 : 1).r).filter(Number.isFinite));
    if (rs.length) p.r = rs.reduce((a, b) => a + b) / rs.length; else if (Number.isFinite(N.r)) p.r = N.r;
    const nid = addNode(d, p);
    // the pair is one vessel running through
    for (const i of g) { if (!d.points.has(nb[i])) d.points.set(nb[i], /** @type {Point} */ (m.nodes.get(nb[i]))); link(d, nid, nb[i], { ...bare(like[i]), vessel: like[g[0]].vessel, ...flowing(from(like[i], id)) }); }
  }
  return d.done();
}

// Two parts of one vessel joined. Each end is {node: id} or {segment: i, t}, a point on a segment.
/**
 * @param {Model} m
 * @param {End} from
 * @param {End} to
 * @returns {Model}
 */
export const connect = (m, from, to) => join(m, from, to)[0];

// A vessel's tip dropped on another vessel, for a connection the extractor missed: the tip's one segment ends there
// instead, on a point of it ({node: id}) or on a new point of its line ({segment: i, t}), and the tip goes. Unchanged
// when id is no tip, or the place is the tip itself, its own segment, its neighbour or a point it already reaches.
/**
 * @param {Model} m
 * @param {number} id
 * @param {End} to
 * @returns {Model}
 */
export function attach(m, id, to) {
  const own = m.segments.flatMap((s, i) => (live(s) && (s.a === id || s.b === id) ? [i] : []));
  if (own.length !== 1) return m;
  const i = own[0], s = m.segments[i], nb = s.a === id ? s.b : s.a;
  if (to.node != null ? to.node === id || to.node === nb || !m.nodes.has(to.node) : !m.segments[/** @type {number} */ (to.segment)]) return m;
  let o = m, at = to.node;
  if (at == null) [o, at] = splitSegment(m, /** @type {number} */ (to.segment), /** @type {number} */ (to.t));
  if (between(o, nb, at)) return m;
  const d = draft(o), k = o.segments.findIndex((x) => live(x) && (x.a === id || x.b === id)), x = o.segments[k];
  d.segments()[k] = { ...x, ...(x.a === id ? { a: at } : { b: at }) };
  prune(d, [id]);
  o = d.done();
  const deg = degrees(o, live);
  if (/** @type {number} */ (deg.get(at)) >= 3 && /** @type {number} */ (deg.get(nb)) >= 3) [o] = splitSegment(o, k, .5);
  return o;
}

// A vessel the extractor missed, drawn a segment at a time: from one end to the next, where an end
// may also be {point: {x, y, z}}, a new point in the open. Returns [model, id of the point drawn to],
// or the model unchanged and null when the two ends are one point or already joined. The segment has
// a width from the start (no vessel is without one): at an end on the model, the radius of the vessel
// there; at an end in the open, the other end's; with both in the open, the mean of the model's vessels.
/**
 * @param {Model} m
 * @param {End} from
 * @param {End} to
 * @returns {[Model, number | null]}
 */
export const drawSegment = (m, from, to) => { const [o, ids] = join(m, from, to); return o === m ? [m, null] : [o, ids[1]]; };

/**
 * @param {Model} m
 * @param {End} from
 * @param {End} to
 * @returns {[Model, number[]]}
 */
function join(m, from, to) {
  let o = m;
  /** @type {number[]} */
  const ids = [];
  // split the later-listed segment first so the earlier index stays valid
  const ends = [from, to].map((e, k) => ({ ...e, k })).sort((p, q) => (q.segment ?? -1) - (p.segment ?? -1));
  for (const e of ends) {
    if (e.node != null) { ids[e.k] = e.node; continue; }
    if (e.point) { const d = draft(o); ids[e.k] = addNode(d, e.point); o = d.done(); continue; }
    [o, ids[e.k]] = splitSegment(o, e.segment, e.t);
  }
  if (ids[0] === ids[1]) return [m, ids];
  const joined = [from, to].map((e, k) => (e.point ? null : radiusAt(o, ids[k])));
  const lone = joined[0] ?? joined[1] ?? meanRadius(m), [ra, rb] = joined.map((r) => r ?? lone);
  const d = draft(o);
  if (!link(d, ids[0], ids[1], DRAWN)) return [m, ids];
  [ra, rb].forEach((r, k) => { if (Number.isFinite(r) && !Number.isFinite(/** @type {Point} */ (d.points.get(ids[k])).r)) radiusTo(d, ids[k], /** @type {number} */ (r)); });
  o = d.done();
  // between two junctions the drawn vessel has a point of its own, at the width between its ends'
  const i = o.segments.length - 1, deg = degrees(o, live);
  if (/** @type {number} */ (deg.get(ids[0])) >= 3 && /** @type {number} */ (deg.get(ids[1])) >= 3) {
    let mid; [o, mid] = splitSegment(o, i, .5);
    if (Number.isFinite(ra) && Number.isFinite(rb)) { const e = draft(o); radiusTo(e, mid, (/** @type {number} */ (ra) + /** @type {number} */ (rb)) / 2); o = e.done(); }
  }
  return [o, ids];
}
// point id given radius r in the draft, with the segments ending there, whose width it sets
/**
 * @param {Draft} d
 * @param {number} id
 * @param {number} r
 */
function radiusTo(d, id, r) {
  /** @type {Point} */ (d.node(id)).r = r;
  d.model.segments.forEach((s, k) => { if (s.a === id || s.b === id) d.segment(k); });
}
// the width of the model's vessels at a point: the radius their segments have where they end there, else the point's
// own; null when unknown
/**
 * @param {Model} m
 * @param {number} id
 * @returns {number | null}
 */
function radiusAt(m, id) {
  const rs = /** @type {number[]} */ (m.segments.flatMap((s, i) => (live(s) && (s.a === id || s.b === id) ? [curvePoint(m, i, s.a === id ? 0 : 1).r] : [])).filter(Number.isFinite));
  if (rs.length) return rs.reduce((a, b) => a + b) / rs.length;
  const r = m.nodes.get(id)?.r;
  return Number.isFinite(r) ? /** @type {number} */ (r) : null;
}
// the mean radius of the model's vessels, each segment by its length in the image plane; null when none has a width
/**
 * @param {Model} m
 * @returns {number | null}
 */
function meanRadius(m) {
  let sum = 0, length = 0;
  m.segments.forEach((s, i) => {
    if (!confirmed(s)) return;
    const a = /** @type {Point} */ (m.nodes.get(s.a)), b = /** @type {Point} */ (m.nodes.get(s.b)), ra = curvePoint(m, i, 0).r, rb = curvePoint(m, i, 1).r, L = Math.hypot(b.x - a.x, b.y - a.y);
    if (Number.isFinite(ra) && Number.isFinite(rb)) { sum += (/** @type {number} */ (ra) + /** @type {number} */ (rb)) / 2 * L; length += L; }
  });
  return length ? sum / length : null;
}

// The segments of the one vessel segment i belongs to, as far as its state runs: it continues
// through points where only it and one other segment meet, and stops at a junction, a tip, or where
// a segment in another state takes over.
/**
 * @param {Model} m
 * @param {number} i
 * @returns {number[]}
 */
export const piece = (m, i) => pieceIn(m, i, pieceDegrees(m, m.segments[i].state), ends(m));
/**
 * @param {Model} m
 * @param {SegmentState} state
 */
const pieceDegrees = (m, state) => degrees(m, (t) => live(t) || t.state === state);
// each point's segments, by their index, in order
/** @param {Model} m */
function ends(m) {
  const at = /** @type {Map<number, number[]>} */ (new Map());
  m.segments.forEach((s, k) => {
    for (const n of [s.a, s.b]) { const l = at.get(n); if (!l) at.set(n, [k]); else if (l[l.length - 1] !== k) l.push(k); }
  });
  return at;
}
/**
 * @param {Model} m
 * @param {number} i
 * @param {Map<number, number>} d
 * @param {Map<number, number[]>} at
 */
function pieceIn(m, i, d, at) {
  const state = m.segments[i].state, out = new Set([i]), todo = [i];
  while (todo.length) {
    const s = m.segments[/** @type {number} */ (todo.pop())];
    for (const n of [s.a, s.b]) {
      if (d.get(n) !== 2) continue;
      const j = /** @type {number[]} */ (at.get(n)).find((k) => !out.has(k) && m.segments[k].state === state);
      if (j !== undefined) { out.add(j); todo.push(j); }
    }
  }
  return [...out].sort((a, b) => a - b);
}

// The owner's verdict on a candidate: the whole vessel it belongs to is accepted or rejected.
/**
 * @param {Model} m
 * @param {number} i
 * @param {SegmentState} verdict
 * @returns {Model}
 */
export function review(m, i, verdict) {
  if (m.segments[i]?.state !== 'candidate' || !['accepted', 'rejected'].includes(verdict)) return m;
  const d = draft(m);
  for (const k of piece(m, i)) d.segment(k).state = verdict;
  return d.done();
}

// The owner's verdict on a vessel the extractor drew, confident or not: each of the segments `segs` accepted or
// rejected, or, with verdict null, back to the state the extractor proposed.
/**
 * @param {Model} m
 * @param {readonly number[]} segs
 * @param {'accepted' | 'rejected' | null} verdict
 * @returns {Model}
 */
export function decide(m, segs, verdict) {
  if (![null, 'accepted', 'rejected'].includes(verdict) || !segs.some((i) => m.segments[i]?.proposed)) return m;
  const d = draft(m);
  for (const i of segs) if (m.segments[i]?.proposed) { const s = /** @type {Segment} */ (d.segment(i)); s.state = verdict || /** @type {SegmentState} */ (s.proposed); }
  return d.done();
}
/** @param {Segment} s */
export const decided = (s) => !!s.proposed && (s.state === 'accepted' || s.state === 'rejected');

// A junction the owner found right is kept by its id in checked_junctions; one found to be vessels that only cross
// is split instead (splitJunction).
/**
 * @param {Model} m
 * @param {number} id
 */
export const checkedJunction = (m, id) => (m.checked_junctions || []).includes(id);
// A junction nobody could tell is kept by its id in unclear_junctions; it and a verdict that it is right replace each other.
/**
 * @param {Model} m
 * @param {JunctionList} key
 * @param {number} id
 */
const listed = (m, key, id) => (m[key] || []).includes(id);
/**
 * @param {Model} m
 * @param {JunctionList} key
 * @param {JunctionList} other
 * @param {number} id
 * @param {boolean} on
 * @returns {Model}
 */
function mark(m, key, other, id, on) {
  if (listed(m, key, id) === on && !(on && listed(m, other, id))) return m;
  const now = new Set(m[key] || []), was = new Set(m[other] || []);
  on ? now.add(id) : now.delete(id);
  if (on) was.delete(id);
  /** @type {Model} */
  const o = { ...m, [key]: [...now].sort((a, b) => a - b) };
  if (m[other]) o[other] = [...was].sort((a, b) => a - b);
  return o;
}
/**
 * @param {Model} m
 * @param {number} id
 * @param {boolean} [on]
 */
export const checkJunction = (m, id, on = true) => mark(m, 'checked_junctions', 'unclear_junctions', id, on);
/**
 * @param {Model} m
 * @param {number} id
 */
export const unclearJunction = (m, id) => listed(m, 'unclear_junctions', id);
/**
 * @param {Model} m
 * @param {number} id
 * @param {boolean} [on]
 */
export const markUnclear = (m, id, on = true) => mark(m, 'unclear_junctions', 'checked_junctions', id, on);

// How many vessels (junction to junction, not segments between curve points) are in each state, and
// how many of the live ones lie mostly in an area marked as damaged, counted there instead.
/**
 * @param {Model} m
 * @returns {{ [state in SegmentState | 'excluded']: number }}
 */
export function pieceCounts(m) {
  const n = /** @type {{ [state in SegmentState | 'excluded']: number }} */ ({ ...Object.fromEntries(STATES.map((s) => [s, 0])), excluded: 0 }), seen = new Set(), at = ends(m), d = /** @type {Map<SegmentState, Map<number, number>>} */ (new Map());
  m.segments.forEach((s, i) => {
    if (seen.has(i)) return;
    if (!d.has(s.state)) d.set(s.state, pieceDegrees(m, s.state));
    const p = pieceIn(m, i, /** @type {Map<number, number>} */ (d.get(s.state)), at);
    for (const k of p) seen.add(k);
    n[live(s) && 2 * p.filter((k) => excluded(m, curvePoint(m, k, .5))).length > p.length ? 'excluded' : s.state]++;
  });
  return n;
}

// Counts over the confirmed vessels, leaving out whatever lies in an area marked as damaged.
/** @param {Model} m */
export function stats(m) {
  const d = degrees(m), all = degrees(m, live), out = (/** @type {number} */ id) => excluded(m, /** @type {Point} */ (m.nodes.get(id)));
  let junctions = 0, tips = 0, pending = 0, segments = 0, excludedSegments = 0;
  for (const [id, v] of d) { if (out(id)) continue; if (v >= 3) junctions++; else if (v === 1) tips++; }
  for (const [id, v] of all) if (v >= 3 && !((d.get(id) || 0) >= 3) && !out(id)) pending++;
  m.segments.forEach((s, i) => { if (confirmed(s)) { if (excluded(m, curvePoint(m, i, .5))) excludedSegments++; else segments++; } });
  return { points: m.nodes.size, segments, excludedSegments, junctions, tips, pendingJunctions: pending };
}

// ---------- areas excluded from analysis ----------
// Areas a model file marks as damaged sample (a fold, a tear, a bubble, debris, out of focus), each an
// outline of x, y points in µm drawn from above. An area runs through every slice: the stacks are thin
// and damage cuts through them. Analysis leaves out what lies inside, and measures density over the
// rest of the field.

/**
 * @param {readonly (readonly number[])[]} poly
 * @param {number} x
 * @param {number} y
 */
function inPolygon(poly, x, y) {
  let inside = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const [xi, yi] = poly[i], [xj, yj] = poly[j];
    if ((yi > y) !== (yj > y) && x < (xj - xi) * (y - yi) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
}
/**
 * @param {{ readonly excluded_regions?: readonly Excluded[] }} m
 * @param {{ readonly x: number, readonly y: number }} p
 */
export const excluded = (m, p) => (m.excluded_regions || []).some((r) => inPolygon(r.polygon, p.x, p.y));

// The share of the field the areas cover, overlaps counted once, sampled on a fine grid.
/**
 * @param {Model} m
 * @param {number} [n]
 */
export function excludedFraction(m, n = 500) {
  const rs = m.excluded_regions || [];
  if (!rs.length) return 0;
  const W = m.size_px[0] * m.um_per_px, H = m.size_px[1] * m.um_per_px;
  let hit = 0;
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) if (excluded(m, { x: (i + .5) * W / n, y: (j + .5) * H / n })) hit++;
  return hit / (n * n);
}
