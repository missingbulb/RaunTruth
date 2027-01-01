// What a person's gestures over the vessels come to (req/vascular/model/correct): a point dragged, a rim of the vessel whose
// width is asked, two pieces connected, a missed vessel drawn a click at a time. Each shows the model it would make as it
// goes, and ends in one GT action or none.
import * as Mo from './model.js';
import { ref } from './drawing.js';
import { hitOf, pointName, segmentName } from './picks.js';
import { rimPoint } from './rims.js';
import { current, dragged } from './walk.js';
/** @import { VascularLogic, VascularState } from "../vascular_shell.js" */
/** @import { Hit } from "./drawing.js" */
/** @import { End, Model, Place } from "./model.js" */
/** @import { Hand } from "./shown.js" */
/** @import { Io, On, VesselItem } from "./walk.js" */

// while a point is dragged the picture stays clear this many times as far about it as the farthest of its neighbours
const SPOT_REACH = 1.25;
/** @typedef {{ readonly x: number, readonly y: number, readonly z?: number }} At */
/**
 * @typedef {object} Reach
 * @property {Io} io
 * @property {() => On} on
 * @property {(m: Model) => number} umOf               µm one of the image's pixels covers
 * @property {Hand} hand                                 what the gestures draw beside the model
 * @property {() => void} draw                           draws it now
 * @property {VascularLogic['stack']['near']} near          dims the picture but about a place of the image
 * @property {(x: number, y: number) => number} deepest  the slice brightest at a place of the image
 * @property {VascularState['watched']} watched
 */

// a place of the image as one of the model's, in µm and kept inside the stack; z where it has none; um: µm one of
// the image's pixels covers
/** @param {Model} m @param {At} at @param {number} z @param {number} um @returns {Place} */
export function placeOf(m, at, z, um) {
  const [W, H] = m.size_px.map((n) => n * m.um_per_px), within = (/** @type {number} */ v, /** @type {number} */ a, /** @type {number} */ b) => Math.min(Math.max(v, a), b);
  return { x: within(at.x * um, 0, W), y: within(at.y * um, 0, H), z: within(at.z ?? z, -.5, m.slices - .5) };
}
// what an element named so is, at a place of the image
/** @param {Model} m @param {string | null} name @param {At | null} at @param {number} zUm @param {number} um */
export const hitAt = (m, name, at, zUm, um) => hitOf(m, name, at && { x: at.x * um, y: at.y * um, z: at.z }, zUm);
// where an end of a line being drawn lies
/** @param {Model} m @param {End} h @returns {Place | null} */
const endAt = (m, h) => (h.point ? h.point : h.node != null ? Mo.nodesOf(m).get(h.node) ?? null : m.segments[h.segment] ? Mo.curvePoint(m, h.segment, h.t) : null);

/** @param {VascularLogic['gesture']} gesture @param {Reach} reach */
export function vesselDrags(gesture, { io, on, umOf, hand, draw, near, deepest, watched: w }) {
  const letGo = () => { hand.moving = hand.band = hand.onto = hand.rim = null; near(null); draw(); };
  const drawing = () => w.get().study.drawing;
  const nameOf = (/** @type {Model} */ m, /** @type {Hit | null} */ h) => (!h ? null : h.node != null ? pointName(h.node) : segmentName(m, h.segment));

  // a point dragged: the model with it there; a tip let go over another vessel attaches there
  const move = gesture('move-point', ({ id }) => {
    const m = io.model(), h = m && hitOf(m, id);
    if (!m || h?.node == null) return null;
    const node = h.node, tip = Mo.neighbours(m, node).length === 1, own = /** @type {Place} */ (Mo.nodesOf(m).get(node)).z;
    return {
      move({ at, over }) {
        const to = placeOf(m, at, own, umOf(m)), um = umOf(m), nodes = Mo.nodesOf(m);
        hand.moving = node; hand.onto = tip ? nameOf(m, hitAt(m, over, at, on().zum, um)) : null;
        near({ x: to.x / um, y: to.y / um, z: to.z }, SPOT_REACH * Math.max(0, ...Mo.neighbours(m, node).map((k) => { const n = /** @type {Place} */ (nodes.get(k)); return Math.hypot(n.x - to.x, n.y - to.y) / um; })));
        return Mo.moveNode(m, node, to);
      },
      end({ at, over }) {
        const to = placeOf(m, at, own, umOf(m)), moved = Mo.moveNode(m, node, to), onto = tip ? hitAt(m, over, at, on().zum, umOf(m)) : null;
        letGo();
        return onto && Mo.attach(moved, node, onto) !== moved ? { type: 'attach', node, to, onto: ref(m, onto) } : { type: 'move-node', node, to };
      },
    };
  }, { cancelled: letGo });

  // a dot on a rim dragged: the point's width twice the pointer's distance from it, stepped to there on the card once let go
  const widen = gesture('move-rim', ({ id }) => {
    const m = io.model(), point = rimPoint(id), n = m && point !== null ? Mo.nodesOf(m).get(point) : null;
    if (!m || !n || point === null) return null;
    let um = /** @type {number | null} */ (null);
    return {
      move({ at }) {
        um = 2 * Math.hypot(at.x * umOf(m) - n.x, at.y * umOf(m) - n.y);
        hand.rim = Object.freeze({ id: point, um });
        return Mo.setWidths(m, [[point, { um, how: 'nudge' }]]);
      },
      end() {
        const now = io.model(), v = now && io.walk().area != null ? current(now, io.walk(), on()) : null;
        if (now && v && um !== null) dragged(io, on(), now, /** @type {VesselItem} */ (v), point, um);
        letGo();
        return null;
      },
    };
  }, { cancelled: letGo });
  // and pressed in place, that point the one the card's steps act on
  const choose = gesture('choose-point', ({ id }) => ({ end() { const point = rimPoint(id); if (point !== null) io.set({ ...io.walk(), point }); return null; } }));

  // from one piece to another with the right button: the two connected
  const connect = gesture('connect', ({ id, from }) => {
    const m = io.model(), h = m && hitAt(m, id, from, on().zum, umOf(m)), start = m && h && endAt(m, h);
    if (!m || !h || !start) return null;
    const other = (/** @type {string | null} */ over, /** @type {At} */ at) => { const to = hitAt(m, over, at, on().zum, umOf(m)); return to && !(to.segment != null && to.segment === h.segment) ? to : null; };
    return {
      move({ at, over }) { const to = other(over, at); hand.loose = false; hand.onto = nameOf(m, to); hand.band = [start, (to && endAt(m, to)) ?? placeOf(m, at, start.z, umOf(m))]; draw(); },
      end({ at, over }) { const to = other(over, at); letGo(); return to && { type: 'connect', from: ref(m, h), to: ref(m, to) }; },
    };
  }, { cancelled: letGo });

  // A missed vessel drawn: each click its next point, on what the click lands on, else on the brightest slice there; one
  // on the network, or Escape, ends it.
  const stop = () => { if (drawing()) w.set({ drawing: null }); letGo(); };
  const trace = gesture('draw', () => {
    // an undo can take away the point the line was drawn from
    const from = (/** @type {Model} */ m) => { const f = drawing()?.from; return f && (f.node == null || Mo.nodesOf(m).has(f.node)) ? f : null; };
    /** @param {Model} m @param {string | null} over @param {At} at @returns {Hit | null} */
    const met = (m, over, at) => {
      const h = hitAt(m, over, at, on().zum, umOf(m)), last = from(m)?.node, s = h?.segment != null ? m.segments[h.segment] : null;
      return last != null && (h?.node === last || s?.a === last || s?.b === last) ? null : h;
    };
    const place = (/** @type {Model} */ m, /** @type {At} */ at) => placeOf(m, at, at.z === undefined ? deepest(at.x, at.y) : 0, umOf(m));
    return {
      move({ at, over }) {
        const m = io.model(), f = m && at && from(m), start = m && f && endAt(m, f), h = m && at && met(m, over, at);
        hand.band = m && start ? [start, (h && endAt(m, h)) ?? place(m, at)] : null; hand.loose = !!f?.point; hand.onto = m ? nameOf(m, h || null) : null;
        draw();
      },
      end({ at, over }) {
        const m = io.model();
        if (!m || !at) return null;
        const h = met(m, over, at), to = h ?? { point: place(m, at) }, f = from(m);
        hand.band = null;
        if (!f) { w.set({ drawing: Object.freeze({ from: to }) }); return null; }
        const [, id] = Mo.drawSegment(m, f, to);
        if (id == null) return null;
        w.set({ drawing: h ? null : Object.freeze({ from: { node: id } }) });
        return { type: 'draw', from: ref(m, f), to: ref(m, to) };
      },
    };
  }, { cancelled: stop });

  const AIMS = Object.freeze(['vessels', 'points']);
  return {
    // which of them a press begins: those of the points where they are handles, or a missed vessel drawn and no other; none in
    // the flat view, deaf
    /** @param {{ handles: boolean, tracing: boolean, deaf: boolean }} now */
    takes({ handles, tracing, deaf }) {
      if (deaf) { for (const g of [trace, move, widen, choose, connect]) g.takes(null); return; }
      trace.takes(tracing ? { on: 'image', shape: 'click', follow: true, aims: AIMS, cursor: 'cross' } : null);
      move.takes(handles && !tracing ? { on: ['points'], aims: AIMS } : null);
      widen.takes(tracing ? null : { on: ['item'] });
      choose.takes(tracing ? null : { on: ['item'], shape: 'click' });
      connect.takes(tracing ? null : { on: AIMS, right: true, aims: AIMS });
    },
  };
}
