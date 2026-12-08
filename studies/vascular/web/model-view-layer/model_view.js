// The vessel model over the stack, beside it or on its own, in the stack's own camera, what the pointer is over and what
// a click on it does: click a faded low-confidence vessel to approve or decline it on the view's menu (the context menu's,
// context-menu/), pick a vessel or a junction of the task. The owner's corrections to it are the model edit layer's
// (model-edit-layer/edit.js), which reads the view's state exported here. Every edit is one GT action in the shell's log
// (shell.gt): the model here is whatever the shell last handed over, and the corrected model goes to the shell's Submit
// Ground Truth from it.
//
// The review narrows the stack to what the model accounts for: Detected keeps only the signal around
// the model's vessels, to check and measure them; Missed keeps only the signal away from them, to find
// vessels the extractor did not draw, which can then be drawn in a click at a time. While the owner tags ground
// truth, the current task's item and area are marked on the view.
import * as Mo from '../model/model.js';
import { coverage } from './coverage.js';
import { drawOverlay, rim } from './overlay_look.js';
import { widthsLook } from '../ground-truth-tasks/widths.js';

const $ = (id) => document.getElementById(id);
// the shell's 3D view (viewer3d.js `three`): its camera, the stack's place in it and its hooks
export let V = null;
// the shell's GT actions (shell.gt): act(action), count(), on(fn)
let gt = null;
export const PICK_POINT_PX = 9;
const PICK_SEGMENT_PX = 6;
// a press moved further than this on the 2D viewer is its pan, no click
const DRAG_PX = 4;
// The overlay draws the model in green: of every hue, the one furthest from all the depth palettes, so a line never
// vanishes into the signal it is laid over. Over a channel coloured by depth, in the hue furthest from that palette's
// own colours and apart from the amber, grey and white marks drawn with the lines.
const OVERLAY = '#00ff00';
const OVERLAY_BY_PALETTE = { turbo: '#ff00dd', viridis: '#ff0000', plasma: '#00ffbb', cool: '#90ff00' };
export const overlay = () => OVERLAY_BY_PALETTE[V.depthKey()] ?? OVERLAY;
// knots of junctions the extractor marked as probably traced wrong, in amber: none of the other colours
const DENSE = '#ffb020';
// areas left out of the analysis are hatched in grey: damage has no colour of its own to compete with
const EXCLUDED = '#b8b8b8';
// Beside the stack, depth is the stack's to show: the model is white, a low-confidence vessel a
// paler blue and fainter, and the vessel under the pointer cyan.
export const SURE = '#ffffff', UNSURE_ALPHA = .4;
const SURE_ALPHA = .8, UNSURE = '#9db8ff', LIT = '#4fd1d9';
// a tube's shading from its wall to its core, and the narrowest it is drawn, in screen pixels
const TUBE_SHADES = [.5, .7, .85, 1], TUBE_MIN_PX = 1;
// The current task's item and area: white over a dark rim, which reads over any signal and any depth colour.
export const MARK = '#ffffff', RIM = 'rgba(0,0,0,.7)';
// The points are handles to drag, shown only once the view is zoomed this far in from the whole stack,
// so the opening picture is the vessels alone.
const HANDLES_ZOOM = 2;
// While a point is dragged the rest of the picture fades: what lies within reach of it stays clear, the rest drops to FADED.
const FADED = .15;

export let model = null;
// mode: what the main view shows, in 3D "image" (the stack alone), "model" (the model alone) or "overlay", or in the
// 2D viewer "widths", "wbare" (the picture alone) or "wmodel" (the widths alone)
export let mode = 'image', hover = null, showWidths = true;
let review = 'all', reach = .5, maskKey = null, maskTimer = null;
// makingTruth(): whether the study makes ground truth now; tagOn: the owner tags it now; task: the task's item, {segments} or
// {node}; area: the task's area, a box in µm
export let task = null;
let makingTruth_ = () => false, tagOn = false, area = null, picked = null, answers = null;
export const makingTruth = () => makingTruth_();
// focused: the main view shows one area of the ground-truth tasks alone, {box}: opening from straight above with every
// point a handle, turning freely; null for the whole stack. outside: the whole stack's view as kept, back once the area
// is left
export let focused = null;
let outside = null;
// the widths view (widths.js), the 2D viewer's layer, drawn while the mode is one of FLAT; widthStep: the area open is in its
// widths step, on once its junctions are done; widthPicked hears a vessel selected there
export let look = null, widthStep = false;
let widthPicked = () => {};
const FLAT = new Set(['widths', 'wbare', 'wmodel']);
// the shell's 2D viewer, as the widths view draws on it: in2d() while it shows, frame(box) and fit() in the image's pixels
let two = { in2d: () => false, frame() {}, fit() {}, size: () => [1, 1] };

// ---------- the model's place in the stack's camera ----------
const slices = () => V.meta.shape[0];
export function toWorld(n) {
  const [W, H] = model.size_px, um = model.um_per_px, [hx, hy, hz] = V.half;
  return [hx * (2 * n.x / (W * um) - 1), hy * (1 - 2 * n.y / (H * um)), hz * (1 - 2 * (n.z + .5) / slices())];
}
export function fromWorld(p) {
  const [W, H] = model.size_px, um = model.um_per_px, [hx, hy, hz] = V.half, Z = slices();
  const cl = (v, a, b) => Math.min(Math.max(v, a), b);
  return { x: cl((p[0] / hx + 1) / 2 * W * um, 0, W * um), y: cl((1 - p[1] / hy) / 2 * H * um, 0, H * um),
           z: cl((1 - p[2] / hz) / 2 * Z - .5, -.5, Z - .5) };
}

export let cv = null, view = null;   // the canvas the model is drawn on, and its last projection
function project() {
  const W = cv.clientWidth, H = cv.clientHeight, vp = V.camera(W / H), pts = new Map();
  const at = (p) => { const v = V.M.xf(vp, toWorld(p)); return v[3] > 0 ? [(v[0] / v[3] + 1) / 2 * W, (1 - v[1] / v[3]) / 2 * H, v[3], v[2] / v[3]] : null; };
  for (const n of model.nodes.values()) { const q = at(n); if (q) pts.set(n.id, q); }
  // each segment's stretch of its edge's curve, on screen
  const curves = new Map(), widths = new Map();
  model.segments.forEach((s, i) => {
    if (!pts.has(s.a) || !pts.has(s.b)) return;
    // each point on screen carries its depth in slices last, which the model alone is coloured by
    const q = samples(i), c = q.map((p) => { const v = at(p); return v && [...v, p.z]; });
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
  const boxes = (model.dense_regions || []).map((b) => [[b.x0, b.y0], [b.x1, b.y0], [b.x1, b.y1], [b.x0, b.y1]]
    .map(([x, y]) => at({ x, y, z: (model.slices - 1) / 2 }))).filter((c) => c.every(Boolean));
  const areas = (model.excluded_regions || []).map((r) => r.polygon.map(([x, y]) => at({ x, y, z: (model.slices - 1) / 2 }))).filter((c) => c.every(Boolean));
  return { vp, W, H, pts, curves, widths, boxes, areas };
}
const SAMPLES = 8, sampled = new WeakMap();
function samples(i) {
  let c = sampled.get(model);
  if (!c) sampled.set(model, (c = []));
  return (c[i] ??= Mo.sampleSegment(model, i, SAMPLES));
}
export const inSlab = (n) => n.z >= V.S.z0 - .5 && n.z <= V.S.z1 + .5 && V.inClip(toWorld(n));
// declined candidates are never drawn; the rest are, unless the owner has hidden the low-confidence ones
export const visible = (s) => Mo.live(s);
const shown = (s) => visible(s) && (inSlab(model.nodes.get(s.a)) || inSlab(model.nodes.get(s.b)));
const isCandidate = (h) => h?.segment != null && model.segments[h.segment]?.state === 'candidate';
// a vessel lying mostly in a damaged area is out of the analysis, and fades
const damageFade = (segs) => (2 * segs.filter((i) => Mo.excluded(model, samples(i)[SAMPLES >> 1])).length > segs.length ? .3 : 1);
let hatch = null;
function hatching(c) {
  if (hatch) return c.createPattern(hatch, 'repeat');
  hatch = document.createElement('canvas'); hatch.width = hatch.height = 8;
  const h = hatch.getContext('2d'); h.strokeStyle = EXCLUDED; h.globalAlpha = .55; h.lineWidth = 1;
  h.beginPath(); h.moveTo(0, 8); h.lineTo(8, 0); h.stroke();
  return c.createPattern(hatch, 'repeat');
}
// points are handles, and picked, only while the owner tags ground truth: in an area of the tasks and once zoomed in
export const handles = () => tagOn && (!!focused || V.S.dist <= V.FIT_DIST / HANDLES_ZOOM);
// whether the model is edited now: in edit mode alone (req/shell/image/edits), while the owner tags
export const editing = () => makingTruth() && tagOn;
const pickable = handles;
// how clearly a line is drawn while a point is dragged: whole near the point, faded away from it
function nearness(line) {
  const sp = V.S.spot;
  if (!sp) return 1;
  const x = sp.x * view.W, y = sp.y * view.H, r = sp.r * view.H;
  const d = Math.min(...line.map((q) => Math.hypot(q[0] - x, q[1] - y)));
  return d <= r ? 1 : Math.max(FADED, 1 - (1 - FADED) * (d - r) / (r / 2));
}

// The drawn segments as unbroken runs along the model's edges, each a line on screen with its
// widths where every piece of it has them, far runs first. A run is drawn whole, so a tube's shading
// carries on through its curve points without a seam.
const edgesOf = new WeakMap();
function runs(drawn) {
  let es = edgesOf.get(model);
  if (!es) edgesOf.set(model, (es = Mo.edges(model)));
  const out = [];
  for (const e of es) {
    let run = null;
    e.segments.forEach((i, k) => {
      if (!drawn.has(i)) { run = null; return; }
      if (!run) out.push((run = { segs: [], line: [], r: [], depth: 0 }));
      const fwd = model.segments[i].a === e.ids[k], line = view.curves.get(i), r = view.widths.get(i);
      const o = fwd ? line : [...line].reverse(), w = r && (fwd ? r : [...r].reverse()), skip = run.segs.length ? 1 : 0;
      run.segs.push(i); run.line.push(...o.slice(skip));
      if (run.r && w) run.r.push(...w.slice(skip)); else run.r = null;
    });
  }
  for (const run of out) {
    run.depth = run.line.reduce((t, q) => t + q[2], 0) / run.line.length;
  }
  return out.sort((p, q) => q.depth - p.depth);
}

// A run, opaque: a shaded tube as wide as the vessel where the model gives its width, so it
// narrows as the vessel does, and a plain line where it does not or widths are hidden. tint: one colour, or a
// colour for each depth in slices, the run then drawn in pieces of one colour each as its depth changes.
function vessel(c, { line, r }, tint) {
  r = showWidths && r;
  const parts = pieces(line, r, tint);
  if (!r) {
    c.lineWidth = 1.5;
    for (const p of parts) { c.strokeStyle = p.tint; c.beginPath(); c.moveTo(p.line[0][0], p.line[0][1]); for (const q of p.line) c.lineTo(q[0], q[1]); c.stroke(); }
    return;
  }
  // rings of the tube from its wall inwards, each brighter, so it reads round rather than flat; each ring along the
  // whole run before the next, so where two pieces meet the inner ring covers the join
  for (let k = 0; k < TUBE_SHADES.length; k++) {
    const f = 1 - k / TUBE_SHADES.length;
    for (const p of parts) {
      const rr = p.r.map((v) => Math.max(v, TUBE_MIN_PX) * f);
      c.fillStyle = shade(p.tint, TUBE_SHADES[k]);
      const left = rim(p.line, rr, 1), right = rim(p.line, rr, -1).reverse();
      c.beginPath(); [...left, ...right].forEach(([x, y], j) => (j ? c.lineTo(x, y) : c.moveTo(x, y))); c.closePath(); c.fill();
      for (const j of [0, p.line.length - 1]) { c.beginPath(); c.arc(p.line[j][0], p.line[j][1], rr[j], 0, 2 * Math.PI); c.fill(); }
    }
  }
}
// a run cut where its colour changes, each piece sharing its first point with the last of the piece before
function pieces(line, r, tint) {
  if (typeof tint === 'string') return [{ line, r: r || [], tint }];
  const out = [];
  line.forEach((q, j) => {
    const t = tint(q[4]), last = out[out.length - 1];
    if (last && last.tint === t) { last.line.push(q); if (r) last.r.push(r[j]); return; }
    if (last) { last.line.push(q); if (r) last.r.push(r[j]); }
    if (j < line.length - 1 || !last) out.push({ line: [q], r: r ? [r[j]] : [], tint: t });
  });
  return out.filter((p) => p.line.length > 1 || out.length === 1);
}
// a depth in slices in the depth colour the stack shows it in: the palette of the channel coloured by depth, across
// the slices shown as the stack spreads it, in DEPTH_STEPS colours
const DEPTH_STEPS = 32;
const hex = (rgb) => '#' + rgb.map((v) => Math.round(v * 255).toString(16).padStart(2, '0')).join('');
const depthTint = (palette) => (z) => {
  const x = Math.min(Math.max((z + .5 - V.S.z0) / Math.max(V.S.z1 + 1 - V.S.z0, 1), 0), 1);
  return hex(palette(Math.round(x * DEPTH_STEPS) / DEPTH_STEPS));
};
const shade = (hex, f) => `rgb(${[1, 3, 5].map((k) => Math.round(parseInt(hex.slice(k, k + 2), 16) * f)).join(',')})`;

export const alone = () => mode === 'model';
// The canvas is painted in the shell's layers (req/shell/image/layers): draw() sets the frame, and the shell then calls
// each pass whose kind it shows, tools, model and edit in that order. pen: the frame's canvas, null where it paints none
export let pen = null;
function draw() {
  pen = null;
  if (!V || !model || !V.meta || !cv.clientWidth) return;
  const dpr = window.devicePixelRatio || 1;
  cv.width = cv.clientWidth * dpr; cv.height = cv.clientHeight * dpr;
  const c = cv.getContext('2d'); c.scale(dpr, dpr);
  view = project();
  if (!FLAT.has(mode)) pen = c;
}
// tools: the area being checked, the axes over the model alone and a model of another stack's depth, said
function toolsPass() {
  if (!pen) return;
  const c = pen;
  areaFrame(c);
  if (alone()) V.axes(c, view.vp, view.W, view.H);
  if (slices() !== model.slices) {
    c.font = '12px "IBM Plex Mono", monospace'; c.fillStyle = '#e8b04a';
    c.fillText(`model has ${model.slices} slices, stack has ${slices()}`, 10, 26);
  }
}
const modelPass = () => { if (pen && mode !== 'image') drawModel(pen); };
function drawModel(c) {
  const dpr = window.devicePixelRatio || 1;
  const { pts } = view;
  const hot = new Set(isCandidate(hover) ? Mo.piece(model, hover.segment) : hover?.segment != null ? [hover.segment] : []);
  // far segments first, so nearer vessels draw over the ones they pass in front of
  const order = model.segments.map((s, i) => i).filter((i) => view.curves.has(i) && shown(model.segments[i]));
  order.sort((i, j) => (pts.get(model.segments[j].a)[2] + pts.get(model.segments[j].b)[2]) - (pts.get(model.segments[i].a)[2] + pts.get(model.segments[i].b)[2]));
  c.lineCap = 'round'; c.lineJoin = 'round';
  const unsure = (i) => model.segments[i].state === 'candidate';
  if (alone()) {
    // On its own the model is a picture: confident vessels white and nearly opaque, or in the depth colours
    // while the view colours by depth, low-confidence ones faded. Each kind is drawn opaque on a layer of its own
    // and laid on once, so the pieces of a vessel never stack into beads.
    const rs = runs(new Set(order)), lit = (run) => run.segs.some((i) => hot.has(i)), palette = V.depthPalette();
    for (const [which, tint, alpha] of [[true, UNSURE, UNSURE_ALPHA], [false, SURE, SURE_ALPHA]]) {
      const layer = document.createElement('canvas'); layer.width = cv.width; layer.height = cv.height;
      const l = layer.getContext('2d'); l.scale(dpr, dpr); l.lineCap = 'round'; l.lineJoin = 'round';
      for (const run of rs) if (unsure(run.segs[0]) === which && !lit(run)) { l.globalAlpha = nearness(run.line) * damageFade(run.segs); vessel(l, run, palette ? depthTint(palette) : tint); }
      c.globalAlpha = alpha; c.drawImage(layer, 0, 0, cv.clientWidth, cv.clientHeight);
    }
    c.globalAlpha = 1;
    for (const run of rs) if (lit(run)) { c.globalAlpha = nearness(run.line); vessel(c, run, LIT); }
    c.globalAlpha = 1;
  } else {
    // over the stack the lines stay thin and let the signal under them show through, a low-confidence one fainter
    // still, and one the owner has decided faint; how each vessel is drawn follows its width on screen
    drawOverlay(c, order.map((i) => {
      const line = view.curves.get(i), lit = hot.has(i);
      return { line, r: (showWidths && view.widths.get(i)) || null, tint: lit ? '#fff' : overlay(), width: lit ? 3 : 1.1,
        alpha: (lit ? 1 : (unsure(i) ? .35 : makingTruth() && Mo.decided(model.segments[i]) ? .3 : .7) * damageFade([i])) * nearness(line) };
    }));
  }
  c.globalAlpha = V.S.spot ? FADED : 1; c.setLineDash([6, 4]); c.strokeStyle = DENSE; c.lineWidth = 1.5;
  for (const b of view.boxes) { c.beginPath(); b.forEach((q, k) => (k ? c.lineTo(q[0], q[1]) : c.moveTo(q[0], q[1]))); c.closePath(); c.stroke(); }
  c.setLineDash([]);
  const outline = (q) => { c.beginPath(); q.forEach((p, k) => (k ? c.lineTo(p[0], p[1]) : c.moveTo(p[0], p[1]))); c.closePath(); };
  for (const a of view.areas) { outline(a); c.fillStyle = hatching(c); c.fill(); c.strokeStyle = EXCLUDED; c.lineWidth = 1.2; c.stroke(); }
  c.globalAlpha = 1;
  const w = hover && (hover.node == null || pts.has(hover.node)) && hoverRadius(hover);
  if (w) {
    const [x, y] = screenOf(hover), t = `⌀ ${(2 * w).toFixed(1)} µm`;
    c.font = '11px "IBM Plex Mono", monospace'; c.fillStyle = 'rgba(0,0,0,.6)';
    c.fillRect(x + 8, y - 22, c.measureText(t).width + 8, 16); c.fillStyle = '#fff'; c.fillText(t, x + 12, y - 10);
  }
}
// a mark of the tasks' over any signal: white over a dark rim
export function marker(c) {
  c.globalAlpha = 1; c.setLineDash([]); c.lineCap = 'round'; c.lineJoin = 'round';
  return (path, w) => { for (const [s, lw] of [[RIM, w + 3], [MARK, w]]) { c.strokeStyle = s; c.lineWidth = lw; path(); c.stroke(); } };
}
// The area being checked, framed at the stack's middle depth, while the whole stack shows
function areaFrame(c) {
  const stroke = marker(c);
  if (area && !focused) {
    const q = [[area.x0, area.y0], [area.x1, area.y0], [area.x1, area.y1], [area.x0, area.y1]].map(([x, y]) => V.M.xf(view.vp, toWorld({ x, y, z: (model.slices - 1) / 2 })));
    if (q.every((v) => v[3] > 0)) {
      const pts = q.map((v) => [(v[0] / v[3] + 1) / 2 * view.W, (1 - v[1] / v[3]) / 2 * view.H]);
      c.setLineDash([7, 5]);
      stroke(() => { c.beginPath(); pts.forEach((p, k) => (k ? c.lineTo(...p) : c.moveTo(...p))); c.closePath(); }, 1.5);
      c.setLineDash([]);
    }
  }
}

// screen distance from (x, y) to a polyline
function toLine(l, x, y) {
  let bd = Infinity;
  for (let k = 0; k < l.length - 1; k++) {
    const a = l[k], b = l[k + 1], dx = b[0] - a[0], dy = b[1] - a[1], L = dx * dx + dy * dy || 1;
    const u = Math.min(Math.max(((x - a[0]) * dx + (y - a[1]) * dy) / L, 0), 1);
    bd = Math.min(bd, Math.hypot(a[0] + u * dx - x, a[1] + u * dy - y));
  }
  return bd;
}
// what is under the pointer: {node: id} or {segment: i, t} (t along the segment, from its first point); never the
// point except, nor a segment ending on it
export function pick(e, segmentsOnly = false, except = null) {
  if (!view) return null;
  const r = cv.getBoundingClientRect(), x = e.clientX - r.left, y = e.clientY - r.top;
  let best = null, bd = PICK_POINT_PX;
  const on = Mo.degrees(model, visible);
  if (!segmentsOnly && pickable()) for (const [id, p] of view.pts) {
    if (id === except || !on.get(id) || !inSlab(model.nodes.get(id))) continue;
    const d = Math.hypot(p[0] - x, p[1] - y);
    if (d < bd) { bd = d; best = { node: id }; }
  }
  if (best) return best;
  bd = PICK_SEGMENT_PX;
  for (const [i, line] of view.curves) {
    const s = model.segments[i];
    if (!shown(s) || (except != null && (s.a === except || s.b === except))) continue;
    for (let k = 0; k < line.length - 1; k++) {
      const a = line[k], b = line[k + 1], dx = b[0] - a[0], dy = b[1] - a[1], L = dx * dx + dy * dy || 1;
      const u = Math.min(Math.max(((x - a[0]) * dx + (y - a[1]) * dy) / L, 0), 1);
      const d = Math.hypot(a[0] + u * dx - x, a[1] + u * dy - y);
      if (d < bd) { bd = d; best = { segment: i, t: Math.min(Math.max((k + u) / (line.length - 1), .02), .98) }; }
    }
  }
  return best;
}
// the vessel's radius in µm under a picked point or segment, when the model gives it
const hoverRadius = (h) => (h.node != null ? model.nodes.get(h.node)?.r : model.segments[h.segment] ? Mo.curvePoint(model, h.segment, h.t).r : null);
export const screenOf = (h) => {
  if (h.point) { const v = V.M.xf(view.vp, toWorld(h.point)); return [(v[0] / v[3] + 1) / 2 * view.W, (1 - v[1] / v[3]) / 2 * view.H]; }
  if (h.node != null) return view.pts.get(h.node).slice(0, 2);
  const line = view.curves.get(h.segment), f = h.t * (line.length - 1), k = Math.min(Math.floor(f), line.length - 2), u = f - k;
  return [line[k][0] + (line[k + 1][0] - line[k][0]) * u, line[k][1] + (line[k + 1][1] - line[k][1]) * u];
};

// ---------- edits ----------
// what the study's parts share (vascular.js and its parts' shared), the model edit layer's edits among it
let parts = {};
const NO_EDITS = { drawing: () => false, rubbering: () => false, drawnFrom: () => null, click: () => false, stopDrawing() {}, handed() {},
  inspect: () => ({}) };
const edit = () => parts.edit ?? NO_EDITS;
// the model shown while a point is dragged, before the log hears of it; and what the pointer is over
export function preview(m) { model = m; }
export function setHover(h) { hover = h; }
// A press on the view (the model view layer's pickAt and pick): the press itself, where it lands on the model's canvas,
// which a click there acts on.
// a click the view acts on itself, on its own click listener: one while a missed vessel is drawn
const ownClick = () => edit().drawing();
function ownClicked(e) {
  if (!model || (mode === 'image' && !focused) || widthStep || look.on) return;
  edit().click(e);
}
// what a press on the view hands the shell to pick (req/shell/ground-truth/selection): while the study makes ground
// truth, the vessel or junction under it, which the tasks take; else the press itself, for clicked; nothing for a press
// the view takes as its own click
export const pressAt = (e) => {
  if (e.target !== cv || ownClick(e)) return null;
  return makingTruth() && tagOn ? taskPick(e) : e;
};
// the vessel or junction a click picks for the tasks while the study makes ground truth, where the view lets one be
// picked; null elsewhere
export const taskPick = (e) => (makingTruth() && tagOn && model && !(mode === 'image' && !focused) && !widthStep && !look?.on && pick(e)) || null;
export function clickAt(e) { if (e) clicked(e); }
// A GT action of the shell's log; the model that comes back through gt.on is the one drawn. The model returned, or null when
// the action changed nothing, as the log refused it.
export function act(action) { closeMenu(); return gt.act(action); }
// the ids of segments i, which stay the same through every edit and the file; an action names a segment by them
export const ids = (segs) => segs.map((i) => model.segments[i].id);
// what an item picked on the view, {node} or {segment: i, t}, is called in an action
export const ref = (h, m = model) => (h.node != null ? { node: h.node } : h.point ? { point: h.point } : { segment: m.segments[h.segment].id, t: h.t });
const listeners = [];
// Other views of the model (the item cards) hear every change to it, a new model included.
export const onChange = (fn) => listeners.push(fn);
// the study left: nothing hears the model any more, and its canvas leaves the 3D view
export function leave() { listeners.length = 0; V?.place(null); look?.setBox(null); V = null; }
// anew: the model is another one (a run's, one loaded), not the same one changed
const tell = (anew = false) => listeners.forEach((fn) => fn(model, anew));
export const current = () => model;
export function changed() {
  tell(); facts(); refreshMask(); V.redraw(); look.draw();
}
// the shell handed over a model: the algorithm's, a draft's or an edit's, or none as another image opens
function handed(m, why) {
  if (!m) { if (model) stackOpened(); return; }
  const first = !model || why === 'run' || why === 'load';
  model = m;
  edit().handed(why);
  if (!first) return changed();
  msg('');
  if (V.meta && m.slices !== slices()) msg(`This model has ${m.slices} slices and the stack has ${slices()}: they are probably not the same stack.`, true);
  $('vm-review').hidden = false;
  maskKey = null; refreshMask(true);
  show();
  facts(); tell(true);
}

// A left click on a faded vessel asks for its verdict.
export function clicked(e) {
  if (!model || (mode === 'image' && !focused) || widthStep || look.on) return;
  const h = pick(e, true);
  if (isCandidate(h) && editing()) { menuOn = h; V.menu(e); menuOn = null; return; }
}

// ---------- the menu (the context menu's, context-menu/menu.js, opened by the shell) ----------
// menuOn: the vessel a click opens the menu on, in place of what is under the pointer; lit: the vessel under the pointer
// is the one the menu is open on, lit until it closes
let menuOn = null, lit = false;
// What the menu at an event is about, its vessel lit while it is open: {h}, a vessel or point; {h: null}, the image there;
// null where the view offers no menu.
export function menuAt(e) {
  if (e.target !== cv || !model || look?.on || widthStep || (mode === 'image' && !focused)) return null;
  const h = menuOn ?? pick(e);
  return { h };
}
// the menu opened on h: the vessel under the pointer kept lit
export function menuShown(h) { hover = h; lit = true; V.redraw(); }
// what the menu lends the items it lists (context-menu/menu3d.js)
export const menuKit = () => ({ model, zScale: V.S.zs, editing, handles, isCandidate, act, ref, lookAt, answers });
// the menu closed, the vessel it was open on no longer lit
export function closeMenu() {
  if (V?.menuOpen) V.menu(null);
  if (lit) { lit = false; hover = null; V?.redraw(); }
}

// ---------- looking closer ----------
// The junction from the side, cut out of the stack: two vessels that only cross sit apart in depth.
// The view looks across the straightest pair of branches through it, the vessel running on.
const LOOK_RADII = 8, LOOK_MIN_UM = 10;
export function lookAt(id) {
  const N = model.nodes.get(id), w = toWorld(N), nb = Mo.neighbours(model, id).map((k) => toWorld(model.nodes.get(k)));
  const dir = nb.map((q) => { const v = [q[0] - w[0], q[1] - w[1]], l = Math.hypot(...v) || 1; return [v[0] / l, v[1] / l]; });
  let best = [0, 1, 2];
  for (let i = 0; i < dir.length; i++) for (let j = i + 1; j < dir.length; j++) {
    const c = dir[i][0] * dir[j][0] + dir[i][1] * dir[j][1];
    if (c < best[2]) best = [i, j, c];
  }
  const along = Math.atan2(dir[best[0]][1] - dir[best[1]][1], dir[best[0]][0] - dir[best[1]][0]);
  const um = Math.max(LOOK_RADII * (N.r || 0), LOOK_MIN_UM);
  V.focus(w, um / (model.size_px[0] * model.um_per_px) * 2 * V.half[0], along);
  if (mode !== 'overlay' && !focused) keep(BASE3D);
  msg('Showing this junction from the side. Top, Tilted, Side or Front shows the whole stack again.');
}
// ---------- the ground-truth tasks' marks ----------
// The current task's item, marked on the view: {segments: [i], width?} or {node: id}, or null; and the area being
// checked, a box in µm, or null. fn(h) hears an item picked on the view ({segment} or {node}) and says whether it
// took it.
// A width is its points' widths, {points: [{id, um}], chosen: id or null, set(id, um), drop(id, um), choose(id)}, a dot on
// its rims at each point dragged to set that point's width or clicked to choose it (req/vascular/truth/widths)
export function mark(item, box) { task = item; area = box; V?.redraw(); }
export function onPick(fn) { picked = fn; }
// fn(h) -> the tasks' own answers on what was right-clicked, as the menu's items, which it lists after its own while the
// owner tags (req/vascular/truth/menu)
export function onMenu(fn) { answers = fn; }
// a point of the model at the middle of the view, the view turned no further, when it is out of the middle third
export function reveal(p) {
  if (!view || !model) return;
  const v = V.M.xf(view.vp, toWorld(p)), x = (v[0] / v[3] + 1) / 2, y = (1 - v[1] / v[3]) / 2;
  if (v[3] > 0 && Math.abs(x - .5) < .35 && Math.abs(y - .5) < .35) return;
  V.S.pivot = toWorld(p); V.S.clip = null; V.redraw();
}
// One area of the ground-truth tasks alone in the main view, a box in µm: opening from straight above, the lines over
// the stack with a handle on every point, turning freely. null shows the whole stack
// again, in the mode chosen for it. Numbers still held apply over either, as before the change.
export function focusArea(b) {
  if (!model || !V) return;
  widthStep = false; dropFlat();
  if (!b) {
    if (!focused) return;
    focused = null; views.set(outside);
    V.fit(); if (two.in2d()) two.fit();
    show(); refreshMask(true);
    return;
  }
  if (!focused) outside = views.get();
  focused = { box: b }; views.set(BASE3D);
  frameFocus(); show(); refreshMask(true);
}
export const focusedArea = () => focused;
// The open area's widths step (req/vascular/truth/widths), on or off, its view the widths; idempotent
export function widthsStep(on) {
  if (!model || !focused || !tagOn || !!on === widthStep) return;
  edit().stopDrawing();
  closeMenu(); hover = null;
  widthStep = !!on; look.setBox(on ? focused.box : null);
  keep(base());
}
export const widthsOpen = () => widthStep;
export const onWidthPick = (fn) => { widthPicked = fn; };
// the selected vessel of the widths step, its width stepped (-1 narrower, 1 wider) or put back to the estimate
export const selectedWidth = () => (widthStep ? look.selected() : null);
export const stepWidth = (dir) => widthStep && look.nudge(dir);
export const resetWidth = () => widthStep && look.reset();
// the flat view dropped at once, the camera left to the caller
function dropFlat() { look?.display(false); if (!widthStep) look?.setBox(null); if (FLAT.has(mode)) mode = 'overlay'; }
const field = () => ({ x0: 0, y0: 0, x1: model.size_px[0] * model.um_per_px, y1: model.size_px[1] * model.um_per_px });
// the owner tags ground truth now or not
export function tagging(on) {
  tagOn = !!on;
  if (!tagOn && widthStep) { widthStep = false; look.setBox(null); if (FLAT.has(mode)) keep(base()); }
  refreshMask(true); V?.redraw(); tellKeys();
}
// The view on show is the shell's (req/shell/image/views-2d): Model (the model alone) over what the view's content is,
// and 3D | 2D, the 2D viewer with the widths as its layer, on its keys 1 and 3 and in its Show menu. The shell's No
// markings, on 2 (req/shell/image/markings-key), shows the picture without the lines or widths, whichever is on. Each step's view opens with none on: 2D in an area's widths step, else 3D, which
// the study tells the shell as what is kept; keys held then still apply over it. A flat image shows in 2D alone.
export const BASE3D = { content: null, flat: false };
const base = () => ({ content: null, flat: widthStep });
const MODES = { false: { overlay: 'overlay', model: 'model', bare: 'image' },
  true: { overlay: 'widths', model: 'wmodel', bare: 'wbare' } };
// the shell's views: get() what is kept, set(v) a step's own, now() the view on show
let views = { get: () => ({ ...BASE3D }), set() {}, now: () => ({ ...BASE3D }) };
const show = () => {
  const content = views.now().content === 'alone' ? 'model' : 'overlay';
  setMode(MODES[two.in2d()][markings() ? content : 'bare']);
};
// whether the shell shows the markings now; told again each time it or the view changes
let markings = () => true;
export const markingsChanged = () => { if (V) show(); };
// the 2D viewer frames the area open as it comes to show
let was2d = false;
export const viewChanged = () => {
  if (!V) return;
  show();
  if (two.in2d() && !was2d && focused && model) frameFocus();
  was2d = two.in2d();
};
// the widths drawn again at the 2D viewer's zoom
export const zoomed = () => { if (look?.on) look.draw(); };
// the step's own view, what is kept
export function keep(v) { views.set(v); show(); }
// the area filling the view from straight above, the rest of the stack cut away, as the shell's view frames a box
const FILL = 1 / 1.05;
function frameFocus() {
  const b = focused.box, k = pxPerUm();
  V.frame([b.x0, b.y0, b.x1, b.y1], FILL);
  if (two.in2d()) two.frame([b.x0 * k, b.y0 * k, b.x1 * k, b.y1 * k], FILL);
}
// the 2D image's pixels per µm of the model, whose field is the whole image, as it is the whole stack in 3D
const pxPerUm = () => two.size()[0] / (model.size_px[0] * model.um_per_px);

// ---------- the review: detected or missed ----------
function setReview(r) {
  review = r;
  for (const b of $('review-mode').querySelectorAll('button')) b.setAttribute('aria-pressed', String(b.dataset.v === r));
  $('review-mode').dataset.help = {
    all: 'The whole stack.',
    detected: 'Only the signal within reach of the model’s vessels: check them and measure their widths (hover a vessel).',
    missed: 'Only the signal away from the model’s vessels: whatever bright line is left is a vessel the model does not have.',
  }[r];
  $('reach-row').hidden = r === 'all';
  refreshMask(true); tellKeys();
}
// Detected keeps the stack inside the tubes of the model's vessels still to decide; Missed keeps it outside every
// vessel shown; Everything keeps all of it. The mask follows the model, the
// vessels shown, the reach and the slice spacing, recomputed a moment after the last change so a run of edits
// paints it once.
function refreshMask(now) {
  clearTimeout(maskTimer);
  if (!V?.meta) return;
  if (!model || review === 'all') { maskKey = null; return V.setMask(null); }
  const key = [model, reach, V.S.zs, review, !!focused, tagOn];
  if (maskKey && key.every((v, k) => v === maskKey.key[k])) return V.setMask(maskKey.mask, maskKey.side);
  maskTimer = setTimeout(() => { // timed here: a study loads no shell module; a run of edits recomputes the mask once
    const o = { zStepUm: V.S.zs, reachOfWidth: reach };
    const [side, mask] = review === 'detected' ? ['inside', coverage(model, V.meta.shape, { ...o, which: visible })]
      : ['outside', coverage(model, V.meta.shape, { ...o, which: visible })];
    maskKey = { key, mask, side }; V.setMask(mask, side);
  }, now ? 0 : 150);
}

// ---------- loading, modes, saving ----------
function setMode(m) {
  const was = FLAT.has(mode);
  mode = model ? m : 'image';
  const flat = FLAT.has(mode);
  if (flat) {
    if (!was && !widthStep) look.setBox(focused?.box ?? field());
    look.display(true, mode === 'wbare');
  } else if (was) {
    look.display(false); if (!widthStep) look.setBox(null);
  }
  // the model's canvas stays over the stack in every mode, for the tasks' marks; the shell hides the stack under it or
  // sets it beside the stack as the view says
  V.place(model ? cv : null);
  V.redraw();
  tellKeys();
}

function facts() {
  if (!model) return;
  const s = Mo.stats(model), v = Mo.pieceCounts(model);
  $('model-facts').textContent = `${model.status === 'corrected' ? 'Corrected' : 'Draft'} model of ${model.source}: ` +
    `${v.vessel + v.accepted} vessel edges, ${s.junctions} junctions, ${s.tips} tips, ${model.slices} slices. ` +
    (v.candidate || v.accepted || v.rejected ? `${v.candidate} low-confidence vessel${v.candidate === 1 ? '' : 's'} to review` +
      `${s.pendingJunctions ? ` (they would add up to ${s.pendingJunctions} junctions)` : ''}, ${v.accepted} approved, ${v.rejected} declined. ` : '') +
    (model.dense_regions?.length ? `${model.dense_regions.length} area${model.dense_regions.length === 1 ? '' : 's'} with far more junctions ` +
      'than the rest of the stack, likely traced wrong, outlined in amber. ' : '') +
    (model.excluded_regions?.length ? `${model.excluded_regions.length} damaged area${model.excluded_regions.length === 1 ? '' : 's'} ` +
      `(${(100 * Mo.excludedFraction(model)).toFixed(1)}% of the field, hatched) left out of the analysis, with the ${v.excluded} ` +
      `vessel edge${v.excluded === 1 ? '' : 's'} in ${model.excluded_regions.length === 1 ? 'it' : 'them'}. ` : '') +
    (edits() ? `${edits()} edit${edits() === 1 ? '' : 's'} so far.` : 'No edits yet.');
}
// how many edits the log holds
const edits = () => gt?.count() ?? 0;
// what the model view has to say, on the shell's status line
let say = () => {};
const msg = (t, err) => { if (t) say(t, !!err); };

// a model shown for looking at only, with no log behind it: the curated ground truth a viewer is shown
export function drawn(text, name) {
  let m;
  try { m = Mo.parse(JSON.parse(text)); } catch (err) {
    return msg(`Could not read ${name}: ${err instanceof Mo.ModelError ? err.message : 'it is not valid JSON'}.`, true);
  }
  handed(m, 'load');
}

// The corrected model, as ground truth: its file name, how many edits it carries and what is still open in it, for the
// shell's Submit Ground Truth, which writes the file from the log.
export function truth() {
  if (!model) return null;
  const stem = String(model.source || 'vessels').replace(/\.tiff?$/i, ''), v = Mo.pieceCounts(model);
  return { file: `${stem}.vessels.corrected.json`, edits: edits(), stem,
    items: [{ level: 'warn', ok: !v.candidate, text: v.candidate ? `${v.candidate} low-confidence vessel${v.candidate === 1 ? '' : 's'} still to approve or decline` : 'Every low-confidence vessel has your verdict' }] };
}

// Called whenever a stack opens: it opens with no model until the algorithm draws one.
export function stackOpened() {
  widthStep = false; dropFlat();
  model = null; task = null; area = null; focused = null; outside = { ...BASE3D };
  $('vm-review').hidden = true; msg(''); setMode('image');
  $('model-facts').textContent = 'No vessel model yet: Run algorithm draws one.';
  edit().stopDrawing();
  maskKey = null; refreshMask(true);
  tell();
}
export { msg };

// The model as it stands and where each of its points was last drawn, for scripts driving the page.
// at: each point in µm; kinds: each point's state and whether it is a curve point inside one vessel or an end
// handles: the points are handles to drag now; drawing: while a missed vessel is drawn, where the line ends on screen and
// what a click there joins it to
export const inspect = () => ({ model: model && Mo.toJSON(model), points: view && Object.fromEntries(view.pts), edits: edits(), widths: look?.inspect() ?? null, view: mode, rim: task?.width?.points ?? null, dots: [], drawing: null, ...edit().inspect(), selected: look?.selected()?.n ?? null,
  handles: !!V && handles(),
  at: model && Object.fromEntries([...model.nodes].map(([id, n]) => [id, { x: n.x, y: n.y, z: n.z }])),
  kinds: model && Object.fromEntries([...model.nodes.keys()].map((id) => {
    const on = model.segments.filter((s) => Mo.live(s) && (s.a === id || s.b === id)), st = new Set(on.map((s) => s.state));
    return [id, `${st.size === 1 ? [...st][0] : 'mixed'}-${on.length === 2 ? 'curve' : 'end'}`];
  })) });

// ---------- the keys: the states the study's declared actions (study.json) wait on, told the shell as they change ----------
let keys = null;
function tellKeys() {
  keys?.report({ model: !!model, focused: !!focused, look: widthStep, truthTagging: makingTruth() && tagOn });
}

// view: the shell's 3D view; signal ends the listeners outside the study's own panels when the study leaves;
// makesTruth(): whether the study makes ground truth now; actions: the shell's keys;
// gts: the shell's GT actions (shell.gt); shown(): whether the shell shows the markings; shellViews: the shell's views,
// {get(), set(v), now()}; shared: what the study's parts share, the model edit layer's among it (model-edit-layer/edit.js);
// flat: the 2D viewer, {in2d(), frame(box, fill), fit(), size(): [W, H] of the image in its pixels, layer(make), el(tag,
// attrs), zoom(), toImage(e), scroller}
export function init(view, signal, makesTruth, actions, gts, status, shown, shellViews, shared, flat) {
  say = status; markings = shown; views = shellViews; parts = shared; two = flat; was2d = false;
  V = view; keys = actions; gt = gts; makingTruth_ = makesTruth; tagOn = false; lit = false; menuOn = null;
  model = null; mode = 'image'; task = null; area = null; picked = null; answers = null;
  focused = null; outside = { ...BASE3D };
  cv = document.createElement('canvas'); cv.id = 'mcv';
  look = widthsLook({ model: () => model, act: (action) => act(action), layer: flat.layer, el: flat.el, pxPerUm, zoom: flat.zoom, toImage: flat.toImage,
    msg: (t) => msg(t), chose: () => widthPicked(), selecting: () => widthStep });
  V.onDraw(draw, signal);
  V.paint('tools', toolsPass, signal); V.paint('model', modelPass, signal);
  V.controls(cv);
  // on the 2D viewer the widths hear the pointer, and a click there that was no drag
  const sc = flat.scroller;
  let down = null;
  sc.addEventListener('pointermove', (e) => { if (look.on && !e.buttons) look.move(e); }, { signal });
  sc.addEventListener('pointerleave', () => { if (look.on) look.leave(); }, { signal });
  sc.addEventListener('pointerdown', (e) => { down = [e.clientX, e.clientY]; }, { signal });
  sc.addEventListener('click', (e) => { if (look.on && down && Math.hypot(e.clientX - down[0], e.clientY - down[1]) <= DRAG_PX) look.click(e); }, { signal });
  cv.addEventListener('pointermove', (e) => {
    if (!model || e.buttons || edit().rubbering()) return;
    if (lit && !V.menuOpen) lit = false;
    const h = pick(e, false, edit().drawnFrom()), same = JSON.stringify(h) === JSON.stringify(hover);
    cv.classList.toggle('over-point', !!h);
    if ((!same || edit().drawing()) && !V.menuOpen) { hover = h; V.redraw(); }
  });
  cv.addEventListener('click', (e) => { if (ownClick(e)) ownClicked(e); }, { signal });
  cv.addEventListener('pointerleave', () => { if (hover && !V.menuOpen) { hover = null; V.redraw(); } });
  $('review-mode').addEventListener('click', (e) => { const b = e.target.closest('button'); if (b) setReview(b.dataset.v); });
  const reachOut = () => { $('reach-o').value = `${Math.round(reach * 100)}% of its width`; };
  $('reach').addEventListener('input', (e) => { reach = e.target.value / 100; reachOut(); refreshMask(); });
  reachOut();
  V.onSpacing(() => refreshMask(), signal);
  $('m-widths').onchange = (e) => { showWidths = e.target.checked; V.redraw(); tellKeys(); };
  gt.on(handed, signal);
  document.addEventListener('keydown', (e) => {
    if (!model || e.target.closest('input, textarea, select')) return;
    if (e.key === 'Escape') closeMenu();
    if (edit().drawing() && (e.key === 'Escape' || e.key === 'Enter')) return;
    const k0 = e.key.toLowerCase();
    if (!(e.ctrlKey || e.metaKey || e.altKey) && (k0 === 'a' || k0 === 'd') && editing() && isCandidate(hover)) {
      const h = hover; closeMenu(); hover = null; act({ type: 'review', segment: ref(h).segment, verdict: k0 === 'a' ? 'accepted' : 'rejected' });
    }
  }, { signal });
  V.onReset(() => { if (!focused || !model) return false; frameFocus(); return true; }, signal);
  document.addEventListener('pointerdown', (e) => { if (!e.target.closest?.('[role="menu"]') && e.target !== cv) closeMenu(); }, { signal });
}
