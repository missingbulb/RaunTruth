// The vascular study's model edit layer in the shell's 3D viewer: the owner's corrections to the vessel model the model view
// layer draws, and the marks they work with. Drag a point to move it, and a tip onto another vessel to attach it there;
// right-drag from one piece to another to connect them; drag a dot on the rim of the current vessel to set that point's
// width; draw a missed vessel a click at a time. It draws the points to drag, the line being drawn and the current task's
// item in the view's model edit layer (req/shell/image/layers), from the shell's watched state: a dragged point is a
// preview of the model until it is let go (req/shell/study/drag-preview), and each correction one GT action.
import * as Mo from '../model/model.js';
import { FLAT, HANDLES_ZOOM, PICK_POINT_PX, RIM, SURE, cameraOf, doubtAt, fromWorld, marker, overlayLook, pick, projection, ref, screenOf, taskDots, taskRims, taskScale, toWorld, viewMode, visible } from '../model/drawing.js';
import { modelOf, shownOf } from '../model/seen.js';
import { current, dragged, focusOf, taskMark } from '../model/walk.js';
/** @import { PartHooks } from "../../../../web/study/study_contract.js" */
/** @import { AtPoint, End, Model, ModelFile, Place, Point } from "../model/model.js" */
/** @import { Camera, Hit, ScreenPoint, View, ViewMode } from "../model/drawing.js" */
/** @import { MarkItem, MarkWidth, On, VesselItem, Walk } from "../model/walk.js" */
/** @import { Drawing, Thing, VascularPart, VascularSnapshot } from "../vascular.js" */

/** @typedef {{ m: Model, cam: Camera, view: View, cv: HTMLCanvasElement }} Seen */
/** @typedef {{ move(ev: PointerEvent): void, up(ev: PointerEvent): void, cancel?(): void, rim?: boolean }} Grab */
/** @typedef {ReturnType<typeof taskDots>[number]} Dot */
// the panels and stylesheet this part adds to the page, files beside it (req/shell/study/parts)
export const style = "edit.css";

const DRAG_PX = 5;
// a width point's dot on a vessel's rim, its radius in screen pixels
const DOT_PX = 4;
// While a point is dragged the rest of the picture fades: what lies within reach of it (the farthest of
// its neighbours, times SPOT_REACH, and at least SPOT_MIN_PX) stays clear, the rest drops to the model view layer's faded.
const SPOT_REACH = 1.25, SPOT_MIN_PX = 60;
// a junction that waits on a doubt's verdict
const WAITING_ALPHA = .4;
// a missed vessel is drawn in the view each step opens with, in 3D
const BASE3D = { content: null, flat: false };

// the viewers it draws on (req/shell/study/viewer-choice)
export const on2d = false;
export const on3d = true;
/**
 * @param {VascularPart} shell
 * @returns {PartHooks<Thing, ModelFile>['model-edit-layer']}
 */
export function mount(shell) {
  // a look's colour and width as the shell gives them now
  const look = (/** @type {string} */ key) => shell.look(key).colour ?? '', lookWidth = (/** @type {string} */ key) => shell.look(key).width ?? 1;
  const signal = shell.signal, V = shell.viewer.three, w = shell.watched, viewer = shell.viewer, $ = (/** @type {string} */ id) => document.getElementById(id);
  const on = /** @returns {On} */ () => ({ areas: shell.tasks.areas, zum: V.S.zs, pixels: V.pixels() });
  // the model view layer's canvas, which this layer paints its marks on and takes presses from
  const canvas = /** @returns {HTMLCanvasElement | null} */ () => V.stage.querySelector('canvas#mcv');
  const modeOf = (/** @type {VascularSnapshot} */ s) => viewMode(modelOf(s), s.page, viewer.can3d);
  const focusIn = (/** @type {VascularSnapshot} */ s) => focusOf(modelOf(s), s.study.walk, s.ui.tagging, shell.area.framed, on());
  const markIn = (/** @type {VascularSnapshot} */ s) => taskMark(modelOf(s), s.study.walk, s.ui.tagging, s.study.rimDrag, on()).item;
  const handlesIn = (/** @type {VascularSnapshot} */ s) => s.ui.tagging && (!!focusIn(s) || V.S.dist <= V.FIT_DIST / HANDLES_ZOOM);
  const editing = (/** @type {VascularSnapshot} */ s) => shell.makesTruth && s.ui.tagging;
  const deaf = (/** @type {VascularSnapshot} */ s) => (modeOf(s) === 'image' && !focusIn(s)) || FLAT.has(modeOf(s));
  // live: a drag of this layer's under way
  let live = false;

  // ---------- the frame's projection, and what is under the pointer ----------
  /** @returns {Seen | null} */
  function seen(s = w.get()) {
    const m = shownOf(s), cv = canvas();
    if (!m || !V.meta || !cv?.clientWidth) return null;
    const cam = cameraOf(V, cv.clientWidth, cv.clientHeight);
    return { m, cam, view: projection(m, cam), cv };
  }
  /**
   * @param {MouseEvent} e
   * @param {{ segmentsOnly?: boolean, except?: number | null }} [options]
   */
  function pickAt(e, { segmentsOnly = false, except = null } = {}) {
    const s = w.get(), at = seen(s);
    if (!at) return null;
    const r = at.cv.getBoundingClientRect();
    return pick(at.m, at.view, at.cam, e.clientX - r.left, e.clientY - r.top, { segmentsOnly, except, handles: handlesIn(s) });
  }
  const hot = (/** @type {VascularSnapshot} */ s) => s.study.lit ?? s.ui.hover;
  function closeMenu() {
    if (V.menuOpen) V.closeMenu();
    if (w.get().study.lit) w.set({ lit: null });
  }
  // a press let go where it was on a doubt waiting for a verdict asks for it, on the view's menu, as a click there does
  /** @param {PointerEvent} e */
  function verdict(e) {
    const s = w.get(), m = shownOf(s);
    if (!m || deaf(s)) return;
    const h = pickAt(e, { segmentsOnly: true });
    if (doubtAt(m, h) && editing(s)) { w.set({ menuFor: Object.freeze(h) }); V.menu(e); w.set({ menuFor: null }); }
  }

  // ---------- drawing: the points to drag, the line being drawn and the task's item ----------
  function editPass() {
    const s = w.get(), at = seen(s), mode = modeOf(s);
    if (!at || FLAT.has(mode)) return;
    const c = /** @type {CanvasRenderingContext2D} */ (at.cv.getContext('2d'));
    if (mode !== 'image') drawGlyphs(c, s, at, mode);
    taskMarks(c, s, at);
  }
  // The edit glyphs: the points to drag, the line of a missed vessel being drawn and the rubber band of a connection
  /**
   * @param {CanvasRenderingContext2D} c
   * @param {VascularSnapshot} s
   * @param {Seen} at
   * @param {ViewMode} mode
   */
  function drawGlyphs(c, s, { m, view, cam }, mode) {
    const { pts } = view, deg = Mo.degrees(m), seenDeg = Mo.degrees(m, visible), moving = s.study.moving, hover = hot(s), focused = focusIn(s);
    const all = Mo.degrees(m, Mo.live), cand = Mo.degrees(m, (x) => Mo.kind(x) === 'doubt'), handles = handlesIn(s);
    const tint = look(overlayLook(V.depthKey())), colour = () => (mode === 'overlay' ? tint : look(SURE));
    // a tube runs smoothly through its curve points, so only its ends are marked
    const tubes = mode === 'model' && s.study.showWidths;
    c.globalAlpha = 1; c.setLineDash([]);
    // the handles: none in the opening view, and only the one being dragged while it moves
    for (const n of m.nodes.values()) {
      if (moving != null ? n.id !== moving : !handles) continue;
      const p = pts.get(n.id), v = seenDeg.get(n.id) || 0;
      if (!p || !v || !(n.z >= V.S.z0 - .5 && n.z <= V.S.z1 + .5 && V.inClip(toWorld(m, cam, n)))) continue;
      const d = deg.get(n.id) || 0, lit = hover?.node === n.id;
      c.beginPath();
      // a junction is where three vessels of the model meet; one that waits on a doubt's verdict is faded
      if (v >= 3) {
        c.globalAlpha = d >= 3 || lit ? 1 : WAITING_ALPHA;
        c.arc(p[0], p[1], lit ? 6 : 4, 0, 2 * Math.PI); c.strokeStyle = lit ? look('mark') : mode === 'overlay' ? tint : look('junctions'); c.lineWidth = lit ? 2 : 1.2; c.stroke();
        // in an area of the tasks, a junction already judged carries a dot
        if (focused && Mo.checkedJunction(m, n.id)) { c.beginPath(); c.arc(p[0], p[1], 1.8, 0, 2 * Math.PI); c.fillStyle = c.strokeStyle; c.fill(); }
        c.globalAlpha = 1;
      } else if (lit || (all.get(n.id) !== cand.get(n.id) && !(v === 2 && tubes))) {
        // a doubt's own points are left undrawn, so it reads as one line and not as a row of dots
        c.arc(p[0], p[1], lit ? 4.5 : (v === 1 ? 2.2 : 1.6) * (mode === 'overlay' ? .7 : 1), 0, 2 * Math.PI); c.fillStyle = lit ? look('mark') : colour(); c.fill();
      }
    }
    const drawing = s.study.drawing, end = drawEnd(s, m, view, cam);
    if (end) {
      c.setLineDash([5, 4]); c.strokeStyle = look('drawing'); c.lineWidth = lookWidth('drawing');
      c.beginPath(); c.moveTo(...screenOf(m, view, cam, /** @type {End} */ (/** @type {Drawing} */ (drawing).from))); c.lineTo(...end); c.stroke(); c.setLineDash([]);
      if (/** @type {End} */ (/** @type {Drawing} */ (drawing).from).point) { const [x, y] = screenOf(m, view, cam, /** @type {End} */ (/** @type {Drawing} */ (drawing).from)); c.beginPath(); c.arc(x, y, 3, 0, 2 * Math.PI); c.fillStyle = look('drawing'); c.fill(); }
    }
    const rubber = s.study.rubber;
    if (rubber) {
      c.setLineDash([5, 4]); c.strokeStyle = look('drawing'); c.lineWidth = lookWidth('drawing');
      c.beginPath(); c.moveTo(...rubber.from); c.lineTo(...rubber.to); c.stroke(); c.setLineDash([]);
    }
  }
  // The current task's item, its line or its ring, and the dots on a vessel's rims, one at each of its points on each
  // side, the chosen point's filled
  /**
   * @param {CanvasRenderingContext2D} c
   * @param {VascularSnapshot} s
   * @param {Seen} at
   */
  function taskMarks(c, s, { m, view, cam }) {
    const stroke = marker(c, look('mark')), item = markIn(s);
    if (item?.segments) for (const i of item.segments) {
      const line = view.curves.get(i); if (!line) continue;
      stroke(() => { c.beginPath(); c.moveTo(line[0][0], line[0][1]); for (const q of line) c.lineTo(q[0], q[1]); }, 2);
    }
    for (const l of taskRims(m, view, cam, item) ?? []) stroke(() => { c.beginPath(); l.forEach(([x, y], k) => (k ? c.lineTo(x, y) : c.moveTo(x, y))); }, 1.5);
    for (const d of taskDots(m, view, cam, item)) {
      c.beginPath(); c.arc(d.at[0], d.at[1], DOT_PX, 0, 2 * Math.PI);
      c.fillStyle = d.id === /** @type {MarkWidth} */ (/** @type {MarkItem} */ (item).width).chosen ? look('mark') : RIM; c.fill(); c.strokeStyle = look('mark'); c.lineWidth = 1.5; c.stroke();
    }
    if (item?.node != null) {
      const p = view.pts.get(item.node), n = /** @type {Point} */ (m.nodes.get(item.node));
      if (p) {
        const o = V.M.xf(view.vp, toWorld(m, cam, { ...n, x: n.x + (n.r || 0) })), rr = o[3] > 0 ? Math.hypot((o[0] / o[3] + 1) / 2 * view.W - p[0], (1 - o[1] / o[3]) / 2 * view.H - p[1]) : 0;
        stroke(() => { c.beginPath(); c.arc(p[0], p[1], Math.max(9, 2 * rr), 0, 2 * Math.PI); }, 2);
      }
    }
  }
  // While a missed vessel is drawn: where the line being drawn ends, on the point or vessel under the pointer, lit as a
  // dragged tip's target is, which a click joins it to, else at the pointer.
  const drawEnd = (/** @type {VascularSnapshot} */ s, /** @type {Model} */ m, /** @type {View} */ view, /** @type {Camera} */ cam) => { const d = s.study.drawing; return d?.from && d.to ? (s.ui.hover ? screenOf(m, view, cam, s.ui.hover) : d.to) : null; };
  V.paint('edit', editPass, signal);
  // what this layer draws changed: a frame asked for
  w.watch('marks', (s) => ({ item: markIn(s), drawing: s.study.drawing, rubber: s.study.rubber, moving: s.study.moving }), () => V.redraw(), { same: w.shallow });

  // ---------- a dot on the current vessel's rim ----------
  // a press on a dot of the current vessel drags it, the other rim mirroring it about the vessel's line: the
  // point's width is twice the pointer's distance from the point, shown as its width now, and stepped to there on the
  // card once let go; a press let go where it was chooses the point
  /**
   * @param {PointerEvent} e
   * @returns {Grab | null}
   */
  function rimGrab(e) {
    if (e.button !== 0 || e.shiftKey || V.panning) return null;
    const s = w.get(), at = seen(s), item = markIn(s);
    if (!at || !item?.width) return null;
    const r = at.cv.getBoundingClientRect(), x = e.clientX - r.left, y = e.clientY - r.top;
    let hit = /** @type {Dot | null} */ (null), bd = PICK_POINT_PX;
    // a dot nearer its point than the pointer is leaves the press to the point's own handle
    for (const d of taskDots(at.m, at.view, at.cam, item)) { const dd = Math.hypot(d.at[0] - x, d.at[1] - y); if (dd < bd && dd < Math.hypot(d.centre[0] - x, d.centre[1] - y)) { bd = dd; hit = d; } }
    if (!hit) return null;
    const d = hit, was = /** @type {{ um: number }} */ (item.width.points.find((p) => p.id === d.id)).um;
    let to = was, moved = false;
    return {
      move(ev) {
        const now = seen(), k = now && taskScale(now.m, now.view, now.cam, item), px = ev.clientX - r.left, py = ev.clientY - r.top;
        if (!moved && Math.hypot(px - x, py - y) < DRAG_PX) return;
        moved = true;
        if (k) { to = 2 * Math.hypot(px - d.centre[0], py - d.centre[1]) / k; w.set({ rimDrag: Object.freeze({ id: d.id, um: to }) }); }
      },
      up() {
        const s2 = w.get(), m = modelOf(s2), walk = s2.study.walk;
        if (!moved) return w.set({ walk: Object.freeze({ ...walk, point: d.id }) });
        const io = { model: () => modelOf(w.get()), act: shell.gt.act, walk: () => w.get().study.walk, set: (/** @type {Walk} */ k) => w.set({ walk: k }), offer() {} };
        if (to !== was) { const v = current(/** @type {Model} */ (m), walk, on()); if (v) dragged(io, on(), /** @type {Model} */ (m), /** @type {VesselItem} */ (v), d.id, to); }
        w.set({ rimDrag: null });
      },
      cancel() { w.set({ rimDrag: null }); },
    };
  }

  // ---------- a point dragged, a connection right-dragged ----------
  // The drag a press on the model's canvas starts, or null where it leaves the press to the view
  /**
   * @param {PointerEvent} e
   * @returns {Grab | null}
   */
  function grab(e) {
    const s = w.get(), m = shownOf(s), mode = modeOf(s);
    const rim = m && rimGrab(e);
    if (rim) return { ...rim, rim: true };
    if (!m || FLAT.has(mode) || (mode === 'image' && !focusIn(s))) return null;
    closeMenu();
    const h = pickAt(e), at = seen(s);
    if (e.button === 0 && !e.shiftKey && !V.panning && h?.node != null && !s.study.drawing && handlesIn(s)) {
      const base = m, id = h.node, ndcZ = /** @type {ScreenPoint} */ (/** @type {Seen} */ (at).view.pts.get(id))[3], tip = Mo.neighbours(base, id).length === 1, r = /** @type {Seen} */ (at).cv.getBoundingClientRect();
      // moved: the point has been dragged; to: where it was last, which the log hears only at the drop
      let moved = false, to = /** @type {Place | null} */ (null);
      // a tip's hover is where a drag showed it would attach: a press let go where it was keeps the point's own
      const done = () => { V.S.spot = null; w.set({ moving: null, preview: null, ...(tip && moved && { hover: null }) }); };
      return {
        move(ev) {
          const { view, cam } = /** @type {Seen} */ (seen()), x = ev.clientX - r.left, y = ev.clientY - r.top;
          const nx = x / view.W * 2 - 1, ny = 1 - y / view.H * 2;
          const far = Math.max(0, .../** @type {ScreenPoint[]} */ (Mo.neighbours(base, id).map((k) => view.pts.get(k)).filter(Boolean)).map((q) => Math.hypot(q[0] - x, q[1] - y)));
          V.S.spot = { x: x / view.W, y: y / view.H, r: Math.max(SPOT_MIN_PX, SPOT_REACH * far) / view.H };
          const p = V.M.xf(V.M.inv(view.vp), [nx, ny, ndcZ]);
          to = fromWorld(base, cam, [p[0] / p[3], p[1] / p[3], p[2] / p[3]]);
          // in an area seen from straight above a point moves across the picture, never in depth
          if (focusIn(w.get()) && Math.abs(V.S.rot[2][2]) > 0.999) to.z = /** @type {Point} */ (base.nodes.get(id)).z;
          // the point shown where it would land; nothing is recorded until it is let go
          moved = true;
          w.set({ moving: id, preview: Mo.moveNode(base, id, to) });
          // a tip over another vessel shows where it would attach
          if (tip) { const over = pickAt(ev, { except: id }); w.set({ hover: over && Object.freeze(over) }); }
        },
        up(ev) {
          // a tip let go over another vessel attaches there
          const onto = moved && tip ? pickAt(ev, { except: id }) : null;
          done();
          if (!moved) return verdict(ev);
          // a tip let go where it cannot attach has only moved
          const dropped = Mo.moveNode(base, id, /** @type {Place} */ (to)), there = onto && Mo.attach(dropped, id, onto) !== dropped ? ref(base, onto) : null;
          shell.gt.act(there ? { type: 'attach', node: id, to: /** @type {Place} */ (to), onto: there } : { type: 'move-node', node: id, to: /** @type {Place} */ (to) });
        },
        cancel: done,
      };
    }
    // a right press is the view's menu where it is let go where it was (viewer3d.js); dragged from a piece in edit mode, it
    // connects that piece to the one it is let go on
    if (e.button === 2) {
      const x0 = e.clientX, y0 = e.clientY, cv = at?.cv;
      const off = () => { cv?.classList.remove('connecting'); w.set({ rubber: null }); };
      return {
        move(ev) {
          if (!h || !editing(w.get())) return;
          if (!w.get().study.rubber && Math.hypot(ev.clientX - x0, ev.clientY - y0) < DRAG_PX) return;
          const now = /** @type {Seen} */ (seen()), r = now.cv.getBoundingClientRect(), target = pickAt(ev);
          w.set({ hover: target && Object.freeze(target), rubber: Object.freeze({ from: screenOf(now.m, now.view, now.cam, h), to: target ? screenOf(now.m, now.view, now.cam, target) : [ev.clientX - r.left, ev.clientY - r.top] }) });
          now.cv.classList.add('connecting');
        },
        up(ev) {
          const band = w.get().study.rubber;
          off();
          if (!band) return;
          const to = pickAt(ev), m2 = shownOf(w.get());
          if (to && !(to.segment != null && to.segment === /** @type {Hit} */ (h).segment)) shell.gt.act({ type: 'connect', from: ref(/** @type {Model} */ (m2), /** @type {Hit} */ (h)), to: ref(/** @type {Model} */ (m2), to) });
        },
        cancel: off,
      };
    }
    return null;
  }

  // ---------- drawing a missed vessel ----------
  // Each click places its next point, on an existing point or vessel when the click lands on one, else at the brightest
  // shown voxel under the pointer. Joining the network, Enter or Escape ends it. The context menu starts it.
  const stopDrawing = () => { if (w.get().study.drawing) w.set({ drawing: null }); };
  w.watch('drawing', (s) => !!s.study.drawing, (drawing) => {
    canvas()?.classList.toggle('connecting', drawing);
    if (drawing && modeOf(w.get()) !== 'overlay') shell.views.set(BASE3D);
    /** @type {HTMLElement} */ ($('draw-note')).textContent = drawing ? 'Click along the vessel, a point at a time; each point goes to the brightest spot under the pointer. Click an existing vessel, press Enter or Escape to end. Undo takes back a point.' : '';
  });
  // a model handed over by anything but an edit leaves the line being drawn without its start; none, without the line
  w.watch('handed', (s) => s.model, (m, was, s) => {
    const d = s.study.drawing;
    if (!d) return;
    if (!m) w.set({ drawing: null });
    else if (s.why !== 'act' && d.from) w.set({ drawing: Object.freeze({ ...d, from: null }) });
  });
  // the brightest shown voxel under the pointer, as a point of the model; null where the pointer meets none
  /**
   * @param {MouseEvent} e
   * @returns {AtPoint | null}
   */
  function brightestAt(e) {
    const at = seen();
    if (!at) return null;
    const r = at.cv.getBoundingClientRect();
    const p = V.brightestOnRay((e.clientX - r.left) / at.view.W * 2 - 1, 1 - (e.clientY - r.top) / at.view.H * 2, at.view.W / at.view.H);
    return p ? { point: fromWorld(at.m, at.cam, p) } : null;
  }
  /** @param {MouseEvent} e */
  function drawClick(e) {
    const s = w.get(), m = /** @type {Model} */ (shownOf(s)), d = /** @type {Drawing} */ (s.study.drawing);
    const h = pickAt(e, { except: d.from?.node ?? null });
    const to = h || brightestAt(e);
    if (!to) return;
    // an undo can take away the point the line was drawing from
    const from = d.from?.node != null && !m.nodes.has(d.from.node) ? null : d.from;
    if (!from) return w.set({ drawing: Object.freeze({ ...d, from: to }) });
    // the point drawn to: the action does what drawSegment does, and the point is the one it gives
    const [, id] = Mo.drawSegment(m, from, to);
    if (id == null || !shell.gt.act({ type: 'draw', from: ref(m, from), to: ref(m, to) })) {
      if (from !== d.from) w.set({ drawing: Object.freeze({ ...d, from }) });
      return;
    }
    if (h) return stopDrawing();
    w.set({ drawing: Object.freeze({ .../** @type {Drawing} */ (w.get().study.drawing), from: { node: id } }) });
  }

  // a press on the model's canvas this layer drags takes it from the view, before the view hears it; an armed ruler and a
  // second finger on a turn of the view keep theirs
  V.stage.addEventListener('pointerdown', (/** @type {PointerEvent} */ e) => {
    if (e.target !== canvas() || (V.measuring && e.button === 0) || V.S.dragging) return;
    const g = grab(e);
    if (!g) return;
    e.preventDefault();
    live = true;
    // a point, not a rim's dot, pressed with the left button and let go where it was is picked as a click picks it,
    // once its drag is done (req/shell/ground-truth/selection)
    const s = w.get(), at = e.button === 0 && !g.rim && editing(s) && !deaf(s) ? pickAt(e) : null, clicked = (/** @type {PointerEvent} */ ev) => Math.hypot(ev.clientX - e.clientX, ev.clientY - e.clientY) < 4;
    shell.drag(/** @type {Element} */ (e.target), e, { move: g.move, drop: (ev) => {
      live = false; g.up(ev);
      if (at && clicked(ev)) shell.tasks.picked(at);
    }, cancel: () => { live = false; g.cancel?.(); } });
  }, { capture: true, signal });
  V.stage.addEventListener('pointermove', (/** @type {PointerEvent} */ e) => {
    const d = w.get().study.drawing;
    if (!d || e.buttons || e.target !== canvas()) return;
    const r = /** @type {Element} */ (e.target).getBoundingClientRect();
    w.set({ drawing: Object.freeze({ ...d, to: [e.clientX - r.left, e.clientY - r.top] }) });
  }, { signal });
  // a click on the view while a missed vessel is drawn: its next point
  V.stage.addEventListener('click', (/** @type {MouseEvent} */ e) => {
    const s = w.get();
    if (e.target !== canvas() || !s.study.drawing || !shownOf(s) || deaf(s)) return;
    drawClick(e);
  }, { signal });
  document.addEventListener('keydown', (e) => {
    if (!modelOf(w.get()) || /** @type {Element} */ (e.target).closest('input, textarea, select')) return;
    if (e.key === 'Escape' || e.key === 'Enter') stopDrawing();
  }, { signal });
  return { capturesPointer: () => live };
}
