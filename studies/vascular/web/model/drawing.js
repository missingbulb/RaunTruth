// The vessel model as the 3D view draws it, with no page: where its points and curves fall on the screen for a camera,
// what lies under a place on the screen, what the main view shows, and the current task's item there.
//
// A camera, cam, is plain numbers and the view's own two functions: {vp, W, H, half, slices, z0, z1, clip, inClip(world),
// xf(matrix, point)}: the view's projection, the canvas's size in CSS pixels, the stack's half extent in world units, its
// slices, the slices shown, the box it is cut to and whether a world point lies in it, and the matrix product.
import * as Mo from './model.js';

// curve samples per segment
export const SAMPLES = 8;
// how near the pointer must be to a point, or to a segment's line, to pick it, in screen pixels
export const PICK_POINT_PX = 9, PICK_SEGMENT_PX = 6;
// The points are handles to drag, shown only once the view is zoomed this far in from the whole stack,
// so the opening picture is the vessels alone.
export const HANDLES_ZOOM = 2;

// ---------- the colours the view and its tools draw in ----------
// The overlay draws the model in green: of every hue, the one furthest from all the depth palettes, so a line never
// vanishes into the signal it is laid over. Over a channel coloured by depth, in the hue furthest from that palette's
// own colours and apart from the amber, grey and white marks drawn with the lines.
const OVERLAY = '#00ff00';
const OVERLAY_BY_PALETTE = { turbo: '#ff00dd', viridis: '#ff0000', plasma: '#00ffbb', cool: '#90ff00' };
export const overlayColour = (depthKey) => OVERLAY_BY_PALETTE[depthKey] ?? OVERLAY;
// Beside the stack, depth is the stack's to show: the model is white, a low-confidence vessel a
// paler blue and fainter.
export const SURE = '#ffffff', UNSURE_ALPHA = .4;
// The current task's item and area: white over a dark rim, which reads over any signal and any depth colour.
export const MARK = '#ffffff', RIM = 'rgba(0,0,0,.7)';
// a mark of the tasks' over any signal, on canvas context c: white over a dark rim
export function marker(c) {
  c.globalAlpha = 1; c.setLineDash([]); c.lineCap = 'round'; c.lineJoin = 'round';
  return (path, w) => { for (const [s, lw] of [[RIM, w + 3], [MARK, w]]) { c.strokeStyle = s; c.lineWidth = lw; path(); c.stroke(); } };
}

// the camera of three (the shell's 3D view) on a canvas W by H CSS pixels
export const cameraOf = (three, W, H) => ({ vp: three.camera(W / H), W, H, half: three.half, slices: three.meta.shape[0],
  z0: three.S.z0, z1: three.S.z1, clip: three.S.clip, inClip: three.inClip, xf: three.M.xf });

// ---------- the model's place in the stack's camera ----------
export function toWorld(m, cam, n) {
  const [W, H] = m.size_px, um = m.um_per_px, [hx, hy, hz] = cam.half;
  return [hx * (2 * n.x / (W * um) - 1), hy * (1 - 2 * n.y / (H * um)), hz * (1 - 2 * (n.z + .5) / cam.slices)];
}
export function fromWorld(m, cam, p) {
  const [W, H] = m.size_px, um = m.um_per_px, [hx, hy, hz] = cam.half, Z = cam.slices;
  const cl = (v, a, b) => Math.min(Math.max(v, a), b);
  return { x: cl((p[0] / hx + 1) / 2 * W * um, 0, W * um), y: cl((1 - p[1] / hy) / 2 * H * um, 0, H * um),
           z: cl((1 - p[2] / hz) / 2 * Z - .5, -.5, Z - .5) };
}
export const inSlab = (m, cam, n) => n.z >= cam.z0 - .5 && n.z <= cam.z1 + .5 && cam.inClip(toWorld(m, cam, n));
// declined candidates are never drawn
export const visible = (s) => Mo.live(s);
// a segment drawn: not declined, and with an end in the slices and the box shown
export const shown = (m, cam, s) => visible(s) && (inSlab(m, cam, m.nodes.get(s.a)) || inSlab(m, cam, m.nodes.get(s.b)));
export const isCandidate = (m, h) => h?.segment != null && m.segments[h.segment]?.state === 'candidate';

// ---------- a segment's curve ----------
// A segment's samples along its curve, kept with the segment: what they are drawn from is the segment's ends, the points
// either side of it along its edge, and its radius at each end, which a junction forming or going at an end changes
// without the segment itself changing. counted.samples: how many segments were sampled anew.
export const counted = { samples: 0 };
const sampled = new WeakMap();
export function samples(m, i) {
  const s = m.segments[i], [pa, pb] = Mo.neighbourhood(m)[i], [r1, r2] = Mo.segmentRadii(m, i);
  const from = [m.nodes.get(s.a), m.nodes.get(s.b), pa == null ? null : m.nodes.get(pa), pb == null ? null : m.nodes.get(pb), r1, r2];
  const had = sampled.get(s);
  if (had && had.from.every((v, k) => Object.is(v, from[k]))) return had.at;
  counted.samples++;
  const at = Mo.sampleSegment(m, i, SAMPLES);
  sampled.set(s, { from, at });
  return at;
}

// ---------- the model on the screen ----------
// The projection of model m in camera cam: each point on screen ([x, y, w, ndc z]), each segment's stretch of its edge's
// curve with each point's depth in slices last, each segment's radius on screen along it where the model gives one, and
// the dense and damaged areas' outlines. The last one asked is kept: the view and the tools over it ask for the same frame.
let projected = null;
const sameCamera = (a, b) => a.W === b.W && a.H === b.H && a.slices === b.slices && a.z0 === b.z0 && a.z1 === b.z1 && a.inClip === b.inClip
  && a.vp.every((v, k) => v === b.vp[k]) && a.half.every((v, k) => v === b.half[k]) && (a.clip ?? []).join() === (b.clip ?? []).join();
export function projection(m, cam) {
  if (projected?.m === m && sameCamera(projected.cam, cam)) return projected.view;
  const view = project(m, cam);
  projected = { m, cam, view };
  return view;
}
// a point of m on the screen of cam: [x, y, w, ndc z], or null behind the camera
const screenAt = (m, cam, p) => {
  const v = cam.xf(cam.vp, toWorld(m, cam, p));
  return v[3] > 0 ? [(v[0] / v[3] + 1) / 2 * cam.W, (1 - v[1] / v[3]) / 2 * cam.H, v[3], v[2] / v[3]] : null;
};
function project(m, cam) {
  const { W, H, vp } = cam, pts = new Map(), at = (p) => screenAt(m, cam, p);
  for (const n of m.nodes.values()) { const q = at(n); if (q) pts.set(n.id, q); }
  const curves = new Map(), widths = new Map();
  m.segments.forEach((s, i) => {
    if (!pts.has(s.a) || !pts.has(s.b)) return;
    const q = samples(m, i), c = q.map((p) => { const v = at(p); return v && [...v, p.z]; });
    if (!c.every(Boolean)) return;
    curves.set(i, c);
    // a vessel's radius on screen: µm to pixels where the segment is, the larger of the two in-plane
    // directions, since a tilt foreshortens only one of them
    const mid = q[q.length >> 1], o = at(mid), dx = at({ ...mid, x: mid.x + 1 }), dy = at({ ...mid, y: mid.y + 1 });
    if (o && dx && dy && q.every((p) => Number.isFinite(p.r))) {
      const ppu = Math.max(Math.hypot(dx[0] - o[0], dx[1] - o[1]), Math.hypot(dy[0] - o[0], dy[1] - o[1]));
      widths.set(i, q.map((p) => p.r * ppu));
    }
  });
  const boxes = (m.dense_regions || []).map((b) => [[b.x0, b.y0], [b.x1, b.y0], [b.x1, b.y1], [b.x0, b.y1]]
    .map(([x, y]) => at({ x, y, z: (m.slices - 1) / 2 }))).filter((c) => c.every(Boolean));
  const areas = (m.excluded_regions || []).map((r) => r.polygon.map(([x, y]) => at({ x, y, z: (m.slices - 1) / 2 }))).filter((c) => c.every(Boolean));
  return { vp, W, H, pts, curves, widths, boxes, areas };
}

// The drawn segments as unbroken runs along the model's edges, each a line on screen with its
// widths where every piece of it has them, far runs first. A run is drawn whole, so a tube's shading
// carries on through its curve points without a seam.
const edgesOf = new WeakMap();
export function runs(m, view, drawn) {
  let es = edgesOf.get(m);
  if (!es) edgesOf.set(m, (es = Mo.edges(m)));
  const out = [];
  for (const e of es) {
    let run = null;
    e.segments.forEach((i, k) => {
      if (!drawn.has(i)) { run = null; return; }
      if (!run) out.push((run = { segs: [], line: [], r: [], depth: 0 }));
      const fwd = m.segments[i].a === e.ids[k], line = view.curves.get(i), r = view.widths.get(i);
      const o = fwd ? line : [...line].reverse(), w = r && (fwd ? r : [...r].reverse()), skip = run.segs.length ? 1 : 0;
      run.segs.push(i); run.line.push(...o.slice(skip));
      if (run.r && w) run.r.push(...w.slice(skip)); else run.r = null;
    });
  }
  for (const run of out) run.depth = run.line.reduce((t, q) => t + q[2], 0) / run.line.length;
  return out.sort((p, q) => q.depth - p.depth);
}

// ---------- what is under the pointer ----------
// What is under (x, y) on the screen of view: {node: id} or {segment: i, t} (t along the segment, from its first point);
// points only where they are handles, and never the point except, nor a segment ending on it.
export function pick(m, view, cam, x, y, { segmentsOnly = false, except = null, handles = false } = {}) {
  let best = null, bd = PICK_POINT_PX;
  if (!segmentsOnly && handles) {
    const on = Mo.degrees(m, visible);
    for (const [id, p] of view.pts) {
      if (id === except || !on.get(id) || !inSlab(m, cam, m.nodes.get(id))) continue;
      const d = Math.hypot(p[0] - x, p[1] - y);
      if (d < bd) { bd = d; best = { node: id }; }
    }
  }
  if (best) return best;
  bd = PICK_SEGMENT_PX;
  for (const [i, line] of view.curves) {
    const s = m.segments[i];
    if (!shown(m, cam, s) || (except != null && (s.a === except || s.b === except))) continue;
    for (let k = 0; k < line.length - 1; k++) {
      const a = line[k], b = line[k + 1], dx = b[0] - a[0], dy = b[1] - a[1], L = dx * dx + dy * dy || 1;
      const u = Math.min(Math.max(((x - a[0]) * dx + (y - a[1]) * dy) / L, 0), 1);
      const d = Math.hypot(a[0] + u * dx - x, a[1] + u * dy - y);
      if (d < bd) { bd = d; best = { segment: i, t: Math.min(Math.max((k + u) / (line.length - 1), .02), .98) }; }
    }
  }
  return best;
}
// where a picked item lies on the screen of view: a point drawn freely ({point}), a point of the model or a place along a
// segment
export function screenOf(m, view, cam, h) {
  if (h.point) { const v = cam.xf(view.vp, toWorld(m, cam, h.point)); return [(v[0] / v[3] + 1) / 2 * view.W, (1 - v[1] / v[3]) / 2 * view.H]; }
  if (h.node != null) return view.pts.get(h.node).slice(0, 2);
  const line = view.curves.get(h.segment), f = h.t * (line.length - 1), k = Math.min(Math.floor(f), line.length - 2), u = f - k;
  return [line[k][0] + (line[k + 1][0] - line[k][0]) * u, line[k][1] + (line[k + 1][1] - line[k][1]) * u];
}
// the vessel's radius in µm under a picked point or segment, when the model gives it
export const hoverRadius = (m, h) => (h.node != null ? m.nodes.get(h.node)?.r : m.segments[h.segment] ? Mo.curvePoint(m, h.segment, h.t).r : null);
// what an item picked on the view, {node} or {segment: i, t}, is called in an action
export const ref = (m, h) => (h.node != null ? { node: h.node } : h.point ? { point: h.point } : { segment: m.segments[h.segment].id, t: h.t });

// ---------- what the main view shows ----------
// The view on show is the shell's (req/shell/image/views-2d): in 3D "image" (the stack alone), "model" (the model alone) or
// "overlay", or in the 2D viewer "widths", "wbare" (the picture alone) or "wmodel" (the widths alone): Model (the model
// alone) over what the view's content is, 3D | 2D, and the shell's No markings, its page's imageView, flat and modelShown.
// A flat image shows in 2D alone (can3d false).
const MODES = { false: { overlay: 'overlay', model: 'model', bare: 'image' },
  true: { overlay: 'widths', model: 'wmodel', bare: 'wbare' } };
export const FLAT = new Set(['widths', 'wbare', 'wmodel']);
export function viewMode(m, page, can3d) {
  if (!m) return 'image';
  const content = page.imageView === 'alone' ? 'model' : 'overlay';
  return MODES[!!page.flat || !can3d][page.modelShown ? content : 'bare'];
}

// ---------- the current task's item on the screen ----------
// A task's item, {segments: [i], width?} or {node: id}: a width is its points' widths, {points: [{id, um}], chosen: id or null}.
// The screen pixels to a µm at the item's first point.
export function taskScale(m, view, cam, t) {
  const i = t?.segments?.[0], n = i != null && m.nodes.get(m.segments[i]?.a);
  if (!n || !view) return null;
  const at = (p) => { const v = cam.xf(view.vp, toWorld(m, cam, p)); return v[3] > 0 ? [(v[0] / v[3] + 1) / 2 * view.W, (1 - v[1] / v[3]) / 2 * view.H] : null; };
  const o = at(n), x = at({ ...n, x: n.x + 1 }), y = at({ ...n, y: n.y + 1 });
  return o && x && y ? (Math.hypot(x[0] - o[0], x[1] - o[1]) + Math.hypot(y[0] - o[0], y[1] - o[1])) / 2 : null;
}
// the radius at each end of segment i with the widths the task shows in place of its points' own
function shownRadii(m, t, i) {
  const over = new Map(t.width.points.map((p) => [p.id, p.um / 2])), s = m.segments[i];
  const r = (id) => over.get(id) ?? Mo.radius(m, id), ja = Mo.isJunction(m, s.a), jb = Mo.isJunction(m, s.b);
  if (ja && jb) return Mo.segmentRadii(m, i);
  return [ja ? r(s.b) : r(s.a), jb ? r(s.a) : r(s.b)];
}
const normalAt = (l, j) => { const a = l[Math.max(j - 1, 0)], b = l[Math.min(j + 1, l.length - 1)], L = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1; return [-(b[1] - a[1]) / L, (b[0] - a[0]) / L]; };
// The current vessel's width on screen, where the task gives one: its two rims through its points' widths
// (req/vascular/model/point-widths), each its line moved out half the width across it
export function taskRims(m, view, cam, t) {
  const k = t?.width && taskScale(m, view, cam, t);
  if (!k) return null;
  return [-1, 1].flatMap((side) => t.segments.filter((i) => view.curves.get(i)?.length > 1).map((i) => {
    const l = view.curves.get(i), [r1, r2] = shownRadii(m, t, i);
    if (r1 == null || r2 == null) return null;
    return l.map((q, j) => { const half = (r1 + (r2 - r1) * j / (l.length - 1)) * k * side, n = normalAt(l, j); return [q[0] + n[0] * half, q[1] + n[1] * half]; });
  }).filter(Boolean));
}
// the dots of the task's points, two each, one on each rim: {id, at: [x, y], centre: [x, y]}
export function taskDots(m, view, cam, t) {
  const k = t?.width && taskScale(m, view, cam, t);
  if (!k) return [];
  const out = [];
  for (const p of t.width.points) {
    const i = t.segments.find((x) => (m.segments[x].a === p.id || m.segments[x].b === p.id) && view.curves.get(x)?.length > 1);
    if (i == null) continue;
    const l = view.curves.get(i), j = m.segments[i].a === p.id ? 0 : l.length - 1, n = normalAt(l, j), half = p.um / 2 * k;
    for (const side of [-1, 1]) out.push({ id: p.id, at: [l[j][0] + n[0] * half * side, l[j][1] + n[1] * half * side], centre: l[j] });
  }
  return out;
}

// ---------- looking closer ----------
// The junction from the side, cut out of the stack: two vessels that only cross sit apart in depth.
// The view looks across the straightest pair of branches through it, the vessel running on: {at: the junction in world
// units, across: how much of the view it fills, in world units, along: the angle the view looks at it from}.
const LOOK_RADII = 8, LOOK_MIN_UM = 10;
export function sideView(m, cam, id) {
  const N = m.nodes.get(id), w = toWorld(m, cam, N), nb = Mo.neighbours(m, id).map((k) => toWorld(m, cam, m.nodes.get(k)));
  const dir = nb.map((q) => { const v = [q[0] - w[0], q[1] - w[1]], l = Math.hypot(...v) || 1; return [v[0] / l, v[1] / l]; });
  let best = [0, 1, 2];
  for (let i = 0; i < dir.length; i++) for (let j = i + 1; j < dir.length; j++) {
    const c = dir[i][0] * dir[j][0] + dir[i][1] * dir[j][1];
    if (c < best[2]) best = [i, j, c];
  }
  const along = Math.atan2(dir[best[0]][1] - dir[best[1]][1], dir[best[0]][0] - dir[best[1]][0]);
  const um = Math.max(LOOK_RADII * (N.r || 0), LOOK_MIN_UM);
  return { at: w, across: um / (m.size_px[0] * m.um_per_px) * 2 * cam.half[0], along };
}
