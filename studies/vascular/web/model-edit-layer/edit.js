// The vascular study's model edit layer in the shell's 3D viewer: the owner's corrections to the vessel model drawn by the
// model view layer (model_view.js), and the marks they work with. Drag a point to move it, and a tip onto another vessel to
// attach it there; right-drag from one piece to another to connect them; drag a dot on the rim of the current
// vessel to set that point's width; draw a missed vessel a click at a time. It draws the points to drag, the line being
// drawn and the current task's item in the view's model edit layer (req/shell/image/layers).
import * as Mo from '../model/model.js';
import {
  V, cv, model, view, mode, hover, focused, task, widthStep, look, showWidths, pen,
  preview, setHover, alone, overlay, handles, editing, makingTruth, inSlab, visible, pick, taskPick, screenOf, toWorld, fromWorld, ref,
  act, changed, clicked, closeMenu, keep, BASE3D, marker, MARK, RIM, SURE, UNSURE_ALPHA, PICK_POINT_PX,
} from '../model-view-layer/model_view.js';
// the panels and stylesheet this part adds to the page, files beside it (req/shell/study/parts)
export const style = "edit.css";

const $ = (id) => document.getElementById(id);
const DRAG_PX = 5;
// a width point's dot on a vessel's rim, its radius in screen pixels
const DOT_PX = 4;
// a segment split in two leaves its two new tips this far apart on screen, so both read as ends
const SPLIT_GAP_PX = 12;
// While a point is dragged the rest of the picture fades: what lies within reach of it (the farthest of
// its neighbours, times SPOT_REACH, and at least SPOT_MIN_PX) stays clear, the rest drops to the model view layer's faded.
const SPOT_REACH = 1.25, SPOT_MIN_PX = 60;

// rubber: the line of a right-drag connecting two pieces; drawing: a missed vessel being drawn, {from, to}; moving: the
// point being dragged; live: a drag of this layer's under way
let rubber = null, drawing = null, moving = null, live = false;

// edit: the points to drag, the line being drawn and the task's item
function editPass() {
  if (!pen) return;
  if (mode !== 'image') drawGlyphs(pen);
  taskMarks(pen);
}
// The edit glyphs: the points to drag, the line of a missed vessel being drawn and the rubber band of a connection
function drawGlyphs(c) {
  const { pts } = view, deg = Mo.degrees(model), seen = Mo.degrees(model, visible);
  const all = Mo.degrees(model, Mo.live), cand = Mo.degrees(model, (s) => s.state === 'candidate');
  const colour = () => (mode === 'overlay' ? overlay() : SURE);
  // a tube runs smoothly through its curve points, so only its ends are marked
  const tubes = alone() && showWidths;
  c.globalAlpha = 1; c.setLineDash([]);
  // the handles: none in the opening view, and only the one being dragged while it moves
  for (const n of model.nodes.values()) {
    if (moving != null ? n.id !== moving : !handles()) continue;
    const p = pts.get(n.id), v = seen.get(n.id) || 0; if (!p || !v || !inSlab(n)) continue;
    const d = deg.get(n.id) || 0, hot = hover?.node === n.id;
    c.beginPath();
    // a junction is where three confirmed vessels meet; one that waits on a candidate's review is faded
    if (v >= 3) {
      c.globalAlpha = d >= 3 || hot ? 1 : UNSURE_ALPHA;
      c.arc(p[0], p[1], hot ? 6 : 4, 0, 2 * Math.PI); c.strokeStyle = hot ? '#fff' : mode === 'overlay' ? overlay() : 'rgba(255,255,255,.85)'; c.lineWidth = hot ? 2 : 1.2; c.stroke();
      // in an area of the tasks, a junction already judged carries a dot
      if (focused && Mo.checkedJunction(model, n.id)) { c.beginPath(); c.arc(p[0], p[1], 1.8, 0, 2 * Math.PI); c.fillStyle = c.strokeStyle; c.fill(); }
      c.globalAlpha = 1;
    } else if (hot || (all.get(n.id) !== cand.get(n.id) && !(v === 2 && tubes))) {
      // a candidate's own points are left undrawn, so it reads as one faded line and not as a row of dots
      c.arc(p[0], p[1], hot ? 4.5 : (v === 1 ? 2.2 : 1.6) * (mode === 'overlay' ? .7 : 1), 0, 2 * Math.PI); c.fillStyle = hot ? '#fff' : colour(); c.fill();
    }
  }
  const end = drawEnd();
  if (end) {
    c.setLineDash([5, 4]); c.strokeStyle = '#fff'; c.lineWidth = 1.5;
    c.beginPath(); c.moveTo(...screenOf(drawing.from)); c.lineTo(...end); c.stroke(); c.setLineDash([]);
    if (drawing.from.point) { const [x, y] = screenOf(drawing.from); c.beginPath(); c.arc(x, y, 3, 0, 2 * Math.PI); c.fillStyle = '#fff'; c.fill(); }
  }
  if (rubber) {
    c.setLineDash([5, 4]); c.strokeStyle = '#fff'; c.lineWidth = 1.5;
    c.beginPath(); c.moveTo(...rubber.from); c.lineTo(...rubber.to); c.stroke(); c.setLineDash([]);
  }
}
// The current task's item, its line or its ring
function taskMarks(c) {
  const stroke = marker(c);
  // in the widths step, in any view, its selected vessel is the item
  const item = widthStep ? (look.selected() && { segments: look.selected().segs }) : task;
  if (item?.segments) for (const i of item.segments) {
    const line = view.curves.get(i); if (!line) continue;
    stroke(() => { c.beginPath(); c.moveTo(line[0][0], line[0][1]); for (const q of line) c.lineTo(q[0], q[1]); }, 2);
  }
  for (const l of taskRims() ?? []) stroke(() => { c.beginPath(); l.forEach(([x, y], k) => (k ? c.lineTo(x, y) : c.moveTo(x, y))); }, 1.5);
  widthDots(c, task);
  if (!widthStep && task?.node != null) {
    const p = view.pts.get(task.node), n = model.nodes.get(task.node);
    if (p) {
      const o = V.M.xf(view.vp, toWorld({ ...n, x: n.x + (n.r || 0) })), rr = o[3] > 0 ? Math.hypot((o[0] / o[3] + 1) / 2 * view.W - p[0], (1 - o[1] / o[3]) / 2 * view.H - p[1]) : 0;
      stroke(() => { c.beginPath(); c.arc(p[0], p[1], Math.max(9, 2 * rr), 0, 2 * Math.PI); }, 2);
    }
  }
}
// the dots on a vessel's rims, one at each of its points on each side, the chosen point's filled
function widthDots(c, t) {
  for (const d of taskDots(t)) {
    c.beginPath(); c.arc(d.at[0], d.at[1], DOT_PX, 0, 2 * Math.PI);
    c.fillStyle = d.id === t.width.chosen ? MARK : RIM; c.fill(); c.strokeStyle = MARK; c.lineWidth = 1.5; c.stroke();
  }
}

// The current vessel's width on screen, where the task gives one: its two rims through its points' widths
// (req/vascular/model/point-widths), each its line moved out half the width across it, and a dot on each rim at each of
// its points; the screen pixels to a µm at its first point
function taskScale(t = task) {
  const i = t?.segments?.[0], n = i != null && model.nodes.get(model.segments[i]?.a);
  if (!n || !view) return null;
  const at = (p) => { const v = V.M.xf(view.vp, toWorld(p)); return v[3] > 0 ? [(v[0] / v[3] + 1) / 2 * view.W, (1 - v[1] / v[3]) / 2 * view.H] : null; };
  const o = at(n), x = at({ ...n, x: n.x + 1 }), y = at({ ...n, y: n.y + 1 });
  return o && x && y ? (Math.hypot(x[0] - o[0], x[1] - o[1]) + Math.hypot(y[0] - o[0], y[1] - o[1])) / 2 : null;
}
// the radius at each end of segment i with the widths the task shows in place of its points' own
function shownRadii(t, i) {
  const over = new Map(t.width.points.map((p) => [p.id, p.um / 2])), s = model.segments[i];
  const r = (id) => over.get(id) ?? Mo.radius(model, id), ja = Mo.isJunction(model, s.a), jb = Mo.isJunction(model, s.b);
  if (ja && jb) return Mo.segmentRadii(model, i);
  return [ja ? r(s.b) : r(s.a), jb ? r(s.a) : r(s.b)];
}
const normalAt = (l, j) => { const a = l[Math.max(j - 1, 0)], b = l[Math.min(j + 1, l.length - 1)], L = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1; return [-(b[1] - a[1]) / L, (b[0] - a[0]) / L]; };
function taskRims(t = task) {
  const k = t?.width && taskScale(t);
  if (!k) return null;
  return [-1, 1].flatMap((side) => t.segments.filter((i) => view.curves.get(i)?.length > 1).map((i) => {
    const l = view.curves.get(i), [r1, r2] = shownRadii(t, i);
    if (r1 == null || r2 == null) return null;
    return l.map((q, j) => { const half = (r1 + (r2 - r1) * j / (l.length - 1)) * k * side, n = normalAt(l, j); return [q[0] + n[0] * half, q[1] + n[1] * half]; });
  }).filter(Boolean));
}
// the dots of the task's points, two each, one on each rim: {id, at: [x, y], centre: [x, y]}
function taskDots(t = task) {
  const k = t?.width && taskScale(t);
  if (!k) return [];
  const out = [];
  for (const p of t.width.points) {
    const i = t.segments.find((x) => (model.segments[x].a === p.id || model.segments[x].b === p.id) && view.curves.get(x)?.length > 1);
    if (i == null) continue;
    const l = view.curves.get(i), j = model.segments[i].a === p.id ? 0 : l.length - 1, n = normalAt(l, j), half = p.um / 2 * k;
    for (const side of [-1, 1]) out.push({ id: p.id, at: [l[j][0] + n[0] * half * side, l[j][1] + n[1] * half * side], centre: l[j] });
  }
  return out;
}
// a press on a dot of the current vessel drags it, the other rim mirroring it about the vessel's line: the
// point's width is twice the pointer's distance from the point, set as its width now, and dropped there; a press let go
// where it was chooses the point
function rimGrab(e) {
  if (e.button !== 0 || e.shiftKey || V.panning) return null;
  const r = cv.getBoundingClientRect(), x = e.clientX - r.left, y = e.clientY - r.top;
  let hit = null, bd = PICK_POINT_PX;
  // a dot nearer its point than the pointer is leaves the press to the point's own handle
  for (const d of taskDots(task)) { const dd = Math.hypot(d.at[0] - x, d.at[1] - y); if (dd < bd && dd < Math.hypot(d.centre[0] - x, d.centre[1] - y)) { bd = dd; hit = { t: task, d }; } }
  if (!hit) return null;
  const { t, d } = hit, was = t.width.points.find((p) => p.id === d.id).um;
  let to = was, moved = false;
  return {
    move(ev) {
      const k = taskScale(t), px = ev.clientX - r.left, py = ev.clientY - r.top;
      if (!moved && Math.hypot(px - x, py - y) < DRAG_PX) return;
      moved = true;
      if (k) { to = 2 * Math.hypot(px - d.centre[0], py - d.centre[1]) / k; t.width.set(d.id, to); }
    },
    up() { if (!moved) t.width.choose?.(d.id); else if (to !== was) t.width.drop?.(d.id, to); },
    cancel() { t.width.set(d.id, was); },
  };
}

// The drag a press on the model's canvas starts, or null where it leaves the press to the view
function grab(e) {
  const rim = model && rimGrab(e);
  if (rim) return { ...rim, rim: true };
  if (look?.on) return null;
  // the widths step in another view: a drag only turns and pans it
  if (widthStep) return null;
  if (!model || (mode === 'image' && !focused)) return null;
  closeMenu();
  const h = pick(e);
  if (e.button === 0 && !e.shiftKey && !V.panning && h?.node != null && !drawing && handles()) {
    const base = model, id = h.node, ndcZ = view.pts.get(id)[3], tip = Mo.neighbours(base, id).length === 1;
    // moved: the point has been dragged; to: where it was last, which the log hears only at the drop
    let moved = false, to = null;
    const done = () => { moving = null; V.S.spot = null; if (tip) setHover(null); };
    return {
      move(ev) {
        const r = cv.getBoundingClientRect(), x = ev.clientX - r.left, y = ev.clientY - r.top;
        const nx = x / view.W * 2 - 1, ny = 1 - y / view.H * 2;
        const far = Math.max(0, ...Mo.neighbours(base, id).map((k) => view.pts.get(k)).filter(Boolean).map((q) => Math.hypot(q[0] - x, q[1] - y)));
        moving = id; V.S.spot = { x: x / view.W, y: y / view.H, r: Math.max(SPOT_MIN_PX, SPOT_REACH * far) / view.H };
        const w = V.M.xf(V.M.inv(view.vp), [nx, ny, ndcZ]);
        to = fromWorld([w[0] / w[3], w[1] / w[3], w[2] / w[3]]);
        // in an area seen from straight above a point moves across the picture, never in depth
        if (focused && Math.abs(V.S.rot[2][2]) > 0.999) to.z = base.nodes.get(id).z;
        // the point shown where it would land; nothing is recorded until it is let go
        moved = true; preview(Mo.moveNode(base, id, to));
        // a tip over another vessel shows where it would attach
        if (tip) setHover(pick(ev, false, id));
        V.redraw();
      },
      up(ev) {
        // a tip let go over another vessel attaches there
        const onto = moved && tip ? pick(ev, false, id) : null;
        done();
        preview(base);
        if (!moved) { V.redraw(); return clicked(ev); }
        // a tip let go where it cannot attach has only moved
        const dropped = Mo.moveNode(base, id, to), there = onto && Mo.attach(dropped, id, onto) !== dropped ? ref(onto, base) : null;
        if (!act(there ? { type: 'attach', node: id, to, onto: there } : { type: 'move-node', node: id, to })) changed();
      },
      cancel() { done(); preview(base); V.redraw(); },
    };
  }
  // a right press is the view's menu where it is let go where it was (viewer3d.js); dragged from a piece in edit mode, it
  // connects that piece to the one it is let go on
  if (e.button === 2) {
    const x0 = e.clientX, y0 = e.clientY;
    return {
      move(ev) {
        if (!h || !editing()) return;
        if (!rubber && Math.hypot(ev.clientX - x0, ev.clientY - y0) < DRAG_PX) return;
        const r = cv.getBoundingClientRect(), target = pick(ev);
        setHover(target);
        rubber = { from: screenOf(h), to: target ? screenOf(target) : [ev.clientX - r.left, ev.clientY - r.top] };
        cv.classList.add('connecting'); V.redraw();
      },
      up(ev) {
        cv.classList.remove('connecting');
        if (!rubber) return;
        rubber = null;
        const to = pick(ev);
        if (to && !(to.segment != null && to.segment === h.segment)) act({ type: 'connect', from: ref(h), to: ref(to) });
        V.redraw();
      },
      cancel() { rubber = null; cv.classList.remove('connecting'); V.redraw(); },
    };
  }
  return null;
}

// The segment under the pointer cut in two there, its two new tips set SPLIT_GAP_PX apart along it on screen, or less
// on a segment too short on screen for that.
function splitAt(h) {
  const line = view.curves.get(h.segment);
  let L = 0;
  for (let k = 1; k < line.length; k++) L += Math.hypot(line[k][0] - line[k - 1][0], line[k][1] - line[k - 1][1]);
  const d = Math.min(SPLIT_GAP_PX / 2 / (L || 1), h.t / 2, (1 - h.t) / 2);
  act({ type: 'cut', segment: ref(h).segment, ta: h.t - d, tb: h.t + d });
}

// Drawing a missed vessel: each click places its next point, on an existing point or vessel when the
// click lands on one, else at the brightest shown voxel under the pointer. Joining the network, Enter or
// Escape ends it.
function setDrawing(on) {
  if (on && !model) return;
  drawing = on ? { from: null, to: null } : null;
  cv.classList.toggle('connecting', !!on);
  if (on && mode !== 'overlay') keep(BASE3D);
  $('draw-note').textContent = on ? 'Click along the vessel, a point at a time; each point goes to the brightest spot under the pointer. Click an existing vessel, press Enter or Escape to end. Undo takes back a point.' : '';
  V.redraw();
}
// While a missed vessel is drawn: the point it is drawn from, never a place to join it to, nor a segment ending on it; and
// where the line being drawn ends, on the point or vessel under the pointer, lit as a dragged tip's target is, which a
// click joins it to, else at the pointer.
const drawnFrom = () => drawing?.from?.node ?? null;
const drawEnd = () => (drawing?.from && drawing.to ? (hover ? screenOf(hover) : drawing.to) : null);
// the brightest shown voxel under the pointer, as a point of the model; null where the pointer meets none
function brightestAt(e) {
  const r = cv.getBoundingClientRect();
  const w = V.brightestOnRay((e.clientX - r.left) / view.W * 2 - 1, 1 - (e.clientY - r.top) / view.H * 2, view.W / view.H);
  return w ? { point: fromWorld(w) } : null;
}
// A right-click on the image in an area seen from straight above offers to draw a missed vessel, its first point there:
// the menu's item, none where the pointer meets no signal.
function offerDrawing(e) {
  if (!makingTruth() || !focused || drawing) return [];
  const at = brightestAt(e);
  return at ? [{ label: 'Draw a missed vessel', run: () => { setDrawing(true); drawing.from = at; } }] : [];
}
function drawClick(e) {
  const h = pick(e, false, drawnFrom());
  const to = h || brightestAt(e);
  if (!to) return;
  // an undo can take away the point the line was drawing from
  if (drawing.from?.node != null && !model.nodes.has(drawing.from.node)) drawing.from = null;
  if (!drawing.from) { drawing.from = to; return V.redraw(); }
  // the point drawn to: the action does what drawSegment does, and the point is the one it gives
  const [, id] = Mo.drawSegment(model, drawing.from, to);
  if (id == null || !act({ type: 'draw', from: ref(drawing.from), to: ref(to) })) return;
  if (h) return setDrawing(false);
  drawing.from = { node: id };
}

// What the model view layer and the context menu reach of this layer, through the study's shared parts (shared.edit).
const lent = {
  // a missed vessel is being drawn
  drawing: () => !!drawing,
  rubbering: () => !!rubber,
  // the point the line being drawn starts from, which the pointer never picks
  drawnFrom,
  // a click on the view while a missed vessel is drawn: its next point; false while none is drawn
  click(e) { if (!drawing) return false; drawClick(e); return true; },
  stopDrawing() { if (drawing) setDrawing(false); },
  // a model handed over by anything but an edit leaves the line being drawn without its start
  handed(why) { if (drawing && why !== 'act') drawing.from = null; },
  splitAt,
  offerDrawing,
  // for scripts driving the page: the dots on the rims, and where the line being drawn ends and what it would join
  inspect: () => ({ dots: taskDots(task).map((d) => ({ id: d.id, at: d.at, chosen: d.id === task.width.chosen })),
    drawing: drawing && { end: drawEnd(), onto: hover } }),
};

// the viewers it draws on (req/shell/study/viewer-choice)
export const on2d = false;
export const on3d = true;
export function mount(shell, v) {
  const signal = shell.signal;
  rubber = null; drawing = null; moving = null; live = false;
  v.edit = lent;
  V.paint('edit', editPass, signal);
  // a press on the model's canvas this layer drags takes it from the view, before the view hears it; an armed ruler and a
  // second finger on a turn of the view keep theirs
  V.stage.addEventListener('pointerdown', (e) => {
    if (e.target !== cv || (V.measuring && e.button === 0) || V.S.dragging) return;
    const g = grab(e);
    if (!g) return;
    e.preventDefault();
    live = true;
    // a point, not a rim's dot, pressed with the left button and let go where it was is picked as a click picks it,
    // once its drag is done
    // (req/shell/ground-truth/selection)
    const at = e.button === 0 && !g.rim ? taskPick(e) : null, clicked = (ev) => Math.hypot(ev.clientX - e.clientX, ev.clientY - e.clientY) < 4;
    shell.drag(cv, e, { move: g.move, drop: (ev) => {
      live = false; g.up(ev);
      if (at && clicked(ev)) shell.tasks.picked(at);
    }, cancel: () => { live = false; g.cancel?.(); } });
  }, { capture: true, signal });
  cv.addEventListener('pointermove', (e) => {
    if (!drawing || e.buttons) return;
    const r = cv.getBoundingClientRect(); drawing.to = [e.clientX - r.left, e.clientY - r.top];
  }, { signal });
  document.addEventListener('keydown', (e) => {
    if (!model || e.target.closest('input, textarea, select')) return;
    if (drawing && (e.key === 'Escape' || e.key === 'Enter')) setDrawing(false);
  }, { signal });
  return { capturesPointer: () => live };
}
