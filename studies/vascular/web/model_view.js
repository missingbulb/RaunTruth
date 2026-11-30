// The vessel model over the stack, beside it or on its own, in the stack's own camera, and the owner's
// corrections to it: drag a point to move it, and a tip onto another vessel to attach it there, right-click a segment
// or a point to delete it, split it in two or split a junction, right-drag from one piece to another to connect them, click a faded
// low-confidence vessel to approve or decline it. Every edit is one GT action in the shell's log (shell.gt): the model here is
// whatever the shell last handed over, and the corrected model goes to the shell's Submit Ground Truth from it.
//
// The review narrows the stack to what the model accounts for: Detected keeps only the signal around
// the model's vessels, to check and measure them; Missed keeps only the signal away from them, to find
// vessels the extractor did not draw, which can then be drawn in a click at a time. While the owner tags ground
// truth, the current task's item and area are marked on the view.
import * as Mo from './model.js';
import { coverage } from './coverage.js';
import { widthsLook } from './widths.js';

const $ = (id) => document.getElementById(id);
// the shell's 3D view (viewer3d.js `three`): its camera, the stack's place in it and its hooks
let V = null;
// the shell's GT actions (shell.gt): act(action), count(), on(fn)
let gt = null;
const PICK_POINT_PX = 9, PICK_SEGMENT_PX = 6, DRAG_PX = 5;
// The overlay draws the model in green: of every hue, the one furthest from all the depth palettes, so a line never
// vanishes into the signal it is laid over. Over a channel coloured by depth, in the hue furthest from that palette's
// own colours and apart from the amber, grey and white marks drawn with the lines.
const OVERLAY = '#00ff00';
const OVERLAY_BY_PALETTE = { turbo: '#ff00dd', viridis: '#ff0000', plasma: '#00ffbb', cool: '#90ff00' };
const overlay = () => OVERLAY_BY_PALETTE[V.depthKey()] ?? OVERLAY;
// knots of junctions the extractor marked as probably traced wrong, in amber: none of the other colours
const DENSE = '#ffb020';
// areas left out of the analysis are hatched in grey: damage has no colour of its own to compete with
const EXCLUDED = '#b8b8b8';
// Beside the stack, depth is the stack's to show: the model is white, a low-confidence vessel a
// paler blue and fainter, and the vessel under the pointer cyan.
const SURE = '#ffffff', SURE_ALPHA = .8, UNSURE = '#9db8ff', UNSURE_ALPHA = .4, LIT = '#4fd1d9';
// a tube's shading from its wall to its core, and the narrowest it is drawn, in screen pixels
const TUBE_SHADES = [.5, .7, .85, 1], TUBE_MIN_PX = 1;
// The current task's item and area: white over a dark rim, which reads over any signal and any depth colour.
const MARK = '#ffffff', RIM = 'rgba(0,0,0,.7)';
// a width point's dot on a vessel's rim, its radius in screen pixels
const DOT_PX = 4;
// The points are handles to drag, shown only once the view is zoomed this far in from the whole stack,
// so the opening picture is the vessels alone.
const HANDLES_ZOOM = 2;
// a segment split in two leaves its two new tips this far apart on screen, so both read as ends
const SPLIT_GAP_PX = 12;
// While a point is dragged the rest of the picture fades: what lies within reach of it (the farthest of
// its neighbours, times SPOT_REACH, and at least SPOT_MIN_PX) stays clear, the rest drops to FADED.
const SPOT_REACH = 1.25, SPOT_MIN_PX = 60, FADED = .15;

let model = null;
// mode: what the main view shows, "image" (the stack alone), "model" (the model alone), "overlay", "side", or from straight
// above in the stack's own pixels "widths", "grey" (the picture alone), "wside" (the widths beside the model) or
// "wmodel" (the model alone)
let mode = 'image', hover = null, rubber = null, showWidths = true;
let review = 'all', reach = .5, maskKey = null, maskTimer = null, drawing = null, moving = null;
// makingTruth(): whether the study makes ground truth now; tagOn: the owner tags it now; task: the task's item, {segments} or
// {node}; area: the task's area, a box in µm
let makingTruth = () => false, tagOn = false, task = null, area = null, picked = null, answers = null, chosen = null, choose = null;
// focused: the main view shows one area of the ground-truth tasks alone, {box}: opening from straight above with every
// point a handle, turning freely; null for the whole stack. kept: the view toggles as clicked, {content, flat};
// outside: the whole stack's, back once the area is left; held: the toggles whose number is held, in the order pressed
let focused = null, kept = null, outside = null;
const held = [];
// the widths view (widths.js), drawn while the mode is one of FLAT; widthStep: the area open is in its widths step, on
// once its junctions are done; widthPicked hears a vessel selected there; flatSaved: the camera before a flat view, back
// after it
let look = null, widthStep = false, widthPicked = () => {}, flatSaved = null;
const FLAT = new Set(['widths', 'grey', 'wside', 'wmodel']);

// ---------- the model's place in the stack's camera ----------
const slices = () => V.meta.shape[0];
function toWorld(n) {
  const [W, H] = model.size_px, um = model.um_per_px, [hx, hy, hz] = V.half;
  return [hx * (2 * n.x / (W * um) - 1), hy * (1 - 2 * n.y / (H * um)), hz * (1 - 2 * (n.z + .5) / slices())];
}
function fromWorld(p) {
  const [W, H] = model.size_px, um = model.um_per_px, [hx, hy, hz] = V.half, Z = slices();
  const cl = (v, a, b) => Math.min(Math.max(v, a), b);
  return { x: cl((p[0] / hx + 1) / 2 * W * um, 0, W * um), y: cl((1 - p[1] / hy) / 2 * H * um, 0, H * um),
           z: cl((1 - p[2] / hz) / 2 * Z - .5, -.5, Z - .5) };
}

let cv = null, view = null;   // the canvas the model is drawn on, and its last projection
let menuAt = null;           // the menu's placement, the shell's
// the widths view's own canvas while it shows beside the model, over the stack's half
let wcv = null;
function project() {
  const W = cv.clientWidth, H = cv.clientHeight, vp = V.camera(W / H), pts = new Map();
  const at = (p) => { const v = V.M.xf(vp, toWorld(p)); return v[3] > 0 ? [(v[0] / v[3] + 1) / 2 * W, (1 - v[1] / v[3]) / 2 * H, v[3], v[2] / v[3]] : null; };
  for (const n of model.nodes.values()) { const q = at(n); if (q) pts.set(n.id, q); }
  // each segment's stretch of its edge's curve, on screen
  const curves = new Map(), widths = new Map();
  model.segments.forEach((s, i) => {
    if (!pts.has(s.a) || !pts.has(s.b)) return;
    const q = samples(i), c = q.map(at);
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
const inSlab = (n) => n.z >= V.S.z0 - .5 && n.z <= V.S.z1 + .5 && V.inClip(toWorld(n));
// declined candidates are never drawn; the rest are, unless the owner has hidden the low-confidence ones
const visible = (s) => Mo.live(s);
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
const handles = () => tagOn && (!!focused || V.S.dist <= V.FIT_DIST / HANDLES_ZOOM);
// whether the model is edited now: in edit mode alone (req/shell/image/edits), while the owner tags
const editing = () => makingTruth() && tagOn;
const pickable = handles;
// how clearly a line is drawn while a point is dragged: whole near the point, faded away from it
function nearness(line) {
  const sp = V.S.spot;
  if (!sp) return 1;
  const x = sp.x * view.W, y = sp.y * view.H, r = sp.r * view.H;
  const d = Math.min(...line.map((q) => Math.hypot(q[0] - x, q[1] - y)));
  return d <= r ? 1 : Math.max(FADED, 1 - (1 - FADED) * (d - r) / (r / 2));
}

// One side of a line `r` pixels out from it, at each of its points.
function rim(line, r, side) {
  return line.map((q, k) => {
    const a = line[Math.max(k - 1, 0)], b = line[Math.min(k + 1, line.length - 1)], len = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
    return [q[0] - side * (b[1] - a[1]) / len * r[k], q[1] + side * (b[0] - a[0]) / len * r[k]];
  });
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
    const zs = run.segs.flatMap((i) => [model.nodes.get(model.segments[i].a).z, model.nodes.get(model.segments[i].b).z]);
    run.z = zs.reduce((t, z) => t + z, 0) / zs.length;
  }
  return out.sort((p, q) => q.depth - p.depth);
}

// A run, opaque: a shaded tube as wide as the vessel where the model gives its width, so it
// narrows as the vessel does, and a plain line where it does not or widths are hidden.
function vessel(c, { line, r }, tint) {
  r = showWidths && r;
  if (!r) {
    c.strokeStyle = tint; c.lineWidth = 1.5;
    c.beginPath(); c.moveTo(line[0][0], line[0][1]); for (const q of line) c.lineTo(q[0], q[1]); c.stroke();
    return;
  }
  // rings of the tube from its wall inwards, each brighter, so it reads round rather than flat
  for (let k = 0; k < TUBE_SHADES.length; k++) {
    const f = 1 - k / TUBE_SHADES.length, rr = r.map((v) => Math.max(v, TUBE_MIN_PX) * f);
    c.fillStyle = shade(tint, TUBE_SHADES[k]);
    const left = rim(line, rr, 1), right = rim(line, rr, -1).reverse();
    c.beginPath(); [...left, ...right].forEach(([x, y], j) => (j ? c.lineTo(x, y) : c.moveTo(x, y))); c.closePath(); c.fill();
    for (const j of [0, line.length - 1]) { c.beginPath(); c.arc(line[j][0], line[j][1], rr[j], 0, 2 * Math.PI); c.fill(); }
  }
}
// a depth in slices in the depth colour the stack shows it in: the palette of the channel coloured by depth
const hex = (rgb) => '#' + rgb.map((v) => Math.round(v * 255).toString(16).padStart(2, '0')).join('');
const depthTint = (palette, z) => hex(palette((z - V.S.z0) / Math.max(V.S.z1 - V.S.z0, 1)));
const shade = (hex, f) => `rgb(${[1, 3, 5].map((k) => Math.round(parseInt(hex.slice(k, k + 2), 16) * f)).join(',')})`;

const alone = () => mode === 'side' || mode === 'model' || mode === 'wside' || mode === 'wmodel';
// The canvas is painted in the shell's layers (req/shell/image/layers): draw() sets the frame, and the shell then calls
// each pass whose kind it shows, tools, model and edit in that order. pen: the frame's canvas, null where it paints none
let pen = null;
function draw() {
  pen = null;
  if (!V || !model || !V.meta || !cv.clientWidth) return;
  const dpr = window.devicePixelRatio || 1;
  cv.width = cv.clientWidth * dpr; cv.height = cv.clientHeight * dpr;
  const c = cv.getContext('2d'); c.scale(dpr, dpr);
  if (alone()) { c.fillStyle = '#000'; c.fillRect(0, 0, cv.clientWidth, cv.clientHeight); }
  view = project();
  if (look.on && mode !== 'wside') return look.draw(c);
  if (mode === 'wside' && wcv.clientWidth) {
    wcv.width = wcv.clientWidth * dpr; wcv.height = wcv.clientHeight * dpr;
    const w = wcv.getContext('2d'); w.scale(dpr, dpr); look.draw(w);
  }
  pen = c;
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
// edit: the points to drag, the line being drawn and the task's item
function editPass() {
  if (!pen) return;
  if (mode !== 'image') drawGlyphs(pen);
  taskMarks(pen);
}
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
      for (const run of rs) if (unsure(run.segs[0]) === which && !lit(run)) { l.globalAlpha = nearness(run.line) * damageFade(run.segs); vessel(l, run, palette ? depthTint(palette, run.z) : tint); }
      c.globalAlpha = alpha; c.drawImage(layer, 0, 0, cv.clientWidth, cv.clientHeight);
    }
    c.globalAlpha = 1;
    for (const run of rs) if (lit(run)) { c.globalAlpha = nearness(run.line); vessel(c, run, LIT); }
    c.globalAlpha = 1;
  } else {
    for (const i of order) {
      const line = view.curves.get(i), lit = hot.has(i);
      c.strokeStyle = lit ? '#fff' : overlay();
      // over the stack the lines stay thin and let the signal under them show through, a low-confidence
      // one fainter still, and one the owner has decided faint
      c.globalAlpha = (lit ? 1 : (unsure(i) ? .35 : makingTruth() && Mo.decided(model.segments[i]) ? .3 : .7) * damageFade([i])) * nearness(line);
      c.lineWidth = lit ? 3 : 1.1;
      c.beginPath(); c.moveTo(line[0][0], line[0][1]); for (const q of line) c.lineTo(q[0], q[1]); c.stroke();
      const r = showWidths && view.widths.get(i);
      if (r) {
        // the vessel's width as two slim edges either side of its centerline, never a fill over the signal
        c.globalAlpha *= .5; c.lineWidth = 1;
        for (const side of [1, -1]) {
          c.beginPath();
          rim(line, r, side).forEach(([x, y], k) => (k ? c.lineTo(x, y) : c.moveTo(x, y)));
          c.stroke();
        }
      }
    }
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
// a mark of the tasks' over any signal: white over a dark rim
function marker(c) {
  c.globalAlpha = 1; c.setLineDash([]); c.lineCap = 'round'; c.lineJoin = 'round';
  return (path, w) => { for (const [s, lw] of [[RIM, w + 3], [MARK, w]]) { c.strokeStyle = s; c.lineWidth = lw; path(); c.stroke(); } };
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
  // the vessel chosen on the image, its line and its rims
  if (!widthStep && chosen) {
    for (const i of chosen.segments) {
      const line = view.curves.get(i); if (!line) continue;
      stroke(() => { c.beginPath(); c.moveTo(line[0][0], line[0][1]); for (const q of line) c.lineTo(q[0], q[1]); }, 2);
    }
    for (const l of taskRims(chosen) ?? []) stroke(() => { c.beginPath(); l.forEach(([x, y], k) => (k ? c.lineTo(x, y) : c.moveTo(x, y))); }, 1.5);
    widthDots(c, chosen);
  }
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
// a press on a dot of the current or the chosen vessel drags it, the other rim mirroring it about the vessel's line: the
// point's width is twice the pointer's distance from the point, set as its width now, and dropped there; a press let go
// where it was chooses the point
function rimGrab(e) {
  if (e.button !== 0 || e.shiftKey || V.panning) return null;
  const r = cv.getBoundingClientRect(), x = e.clientX - r.left, y = e.clientY - r.top;
  let hit = null, bd = PICK_POINT_PX;
  // a dot nearer its point than the pointer is leaves the press to the point's own handle
  for (const t of [chosen, task]) for (const d of taskDots(t)) { const dd = Math.hypot(d.at[0] - x, d.at[1] - y); if (dd < bd && dd < Math.hypot(d.centre[0] - x, d.centre[1] - y)) { bd = dd; hit = { t, d }; } }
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

// what is under the pointer: {node: id} or {segment: i, t} (t along the segment, from its first point); never the
// point except, nor a segment ending on it
function pick(e, segmentsOnly = false, except = null) {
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
// While a missed vessel is drawn: the point it is drawn from, never a place to join it to, nor a segment ending on it; and
// where the line being drawn ends, on the point or vessel under the pointer, lit as a dragged tip's target is, which a
// click joins it to, else at the pointer.
const drawnFrom = () => drawing?.from?.node ?? null;
const drawEnd = () => (drawing?.from && drawing.to ? (hover ? screenOf(hover) : drawing.to) : null);
// the vessel's radius in µm under a picked point or segment, when the model gives it
const hoverRadius = (h) => (h.node != null ? model.nodes.get(h.node)?.r : model.segments[h.segment] ? Mo.curvePoint(model, h.segment, h.t).r : null);
const screenOf = (h) => {
  if (h.point) { const v = V.M.xf(view.vp, toWorld(h.point)); return [(v[0] / v[3] + 1) / 2 * view.W, (1 - v[1] / v[3]) / 2 * view.H]; }
  if (h.node != null) return view.pts.get(h.node).slice(0, 2);
  const line = view.curves.get(h.segment), f = h.t * (line.length - 1), k = Math.min(Math.floor(f), line.length - 2), u = f - k;
  return [line[k][0] + (line[k + 1][0] - line[k][0]) * u, line[k][1] + (line[k + 1][1] - line[k][1]) * u];
};

// ---------- edits ----------
// A GT action of the shell's log; the model that comes back through gt.on is the one drawn. The model returned, or null when
// the action changed nothing, as the log refused it.
export function act(action) { closeMenu(); return gt.act(action); }
// the ids of segments i, which stay the same through every edit and the file; an action names a segment by them
export const ids = (segs) => segs.map((i) => model.segments[i].id);
// what an item picked on the view, {node} or {segment: i, t}, is called in an action
const ref = (h, m = model) => (h.node != null ? { node: h.node } : h.point ? { point: h.point } : { segment: m.segments[h.segment].id, t: h.t });
const listeners = [];
// Other views of the model (the item cards) hear every change to it, a new model included.
export const onChange = (fn) => listeners.push(fn);
// the study left: nothing hears the model any more, and its canvas leaves the 3D view
export function leave() { listeners.length = 0; V?.place(null); wcv?.remove(); V = null; }
const tell = () => listeners.forEach((fn) => fn(model));
export const current = () => model;
function changed() {
  tell(); facts(); refreshMask(); V.redraw();
}
// the shell handed over a model: the algorithm's, a draft's or an edit's, or none as another image opens
function handed(m, why) {
  if (!m) { if (model) stackOpened(); return; }
  const first = !model || why === 'run' || why === 'load';
  model = m;
  if (drawing && why !== 'act') drawing.from = null;
  if (!first) return changed();
  msg('');
  if (V.meta && m.slices !== slices()) msg(`This model has ${m.slices} slices and the stack has ${slices()}: they are probably not the same stack.`, true);
  $('vm-review').hidden = false;
  maskKey = null; refreshMask(true);
  show();
  facts(); tell();
}

function grab(e) {
  const rim = model && rimGrab(e);
  if (rim) return rim;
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
    const done = () => { moving = null; V.S.spot = null; if (tip) hover = null; };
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
        moved = true; model = Mo.moveNode(base, id, to);
        // a tip over another vessel shows where it would attach
        if (tip) hover = pick(ev, false, id);
        V.redraw();
      },
      up(ev) {
        // a tip let go over another vessel attaches there
        const onto = moved && tip ? pick(ev, false, id) : null;
        done();
        model = base;
        if (!moved) { V.redraw(); return clicked(ev); }
        // a tip let go where it cannot attach has only moved
        const dropped = Mo.moveNode(base, id, to), there = onto && Mo.attach(dropped, id, onto) !== dropped ? ref(onto, base) : null;
        if (!act(there ? { type: 'attach', node: id, to, onto: there } : { type: 'move-node', node: id, to })) changed();
      },
      cancel() { done(); model = base; V.redraw(); },
    };
  }
  if (e.button === 2) {
    const x0 = e.clientX, y0 = e.clientY;
    return {
      move(ev) {
        if (!h || !editing()) return;
        if (!rubber && Math.hypot(ev.clientX - x0, ev.clientY - y0) < DRAG_PX) return;
        const r = cv.getBoundingClientRect(), target = pick(ev);
        hover = target;
        rubber = { from: screenOf(h), to: target ? screenOf(target) : [ev.clientX - r.left, ev.clientY - r.top] };
        cv.classList.add('connecting'); V.redraw();
      },
      up(ev) {
        cv.classList.remove('connecting');
        if (rubber) {
          rubber = null;
          const to = pick(ev);
          if (to && !(to.segment != null && to.segment === h.segment)) act({ type: 'connect', from: ref(h), to: ref(to) });
          V.redraw();
        } else if (h) openMenu(h, ev.clientX, ev.clientY);
        else if (makingTruth() && focused && !drawing) offerDrawing(ev);
      },
      cancel() { rubber = null; cv.classList.remove('connecting'); V.redraw(); },
    };
  }
  return null;
}

// A left click on a faded vessel asks for its verdict.
function clicked(e) {
  if (look?.on && mode !== 'wside') return look.click(e);
  if (!model || (mode === 'image' && !focused) || widthStep || look.on) return;
  if (drawing) return drawClick(e);
  // while the study makes ground truth a junction picked on the view is the current task's
  const at = makingTruth() && picked && focused && pick(e);
  if (at?.node != null && picked(at, e)) return;
  const h = pick(e, true);
  if (isCandidate(h) && editing()) return openMenu(h, e.clientX, e.clientY);
  if (editing()) choose?.(h?.segment != null ? h : null);
}

// A menu of buttons at the pointer: items are [label, fn doing it], [label, null, why it does not apply here], greyed, or
// [note, null].
export function showMenu(items, x, y) {
  const m = $('ctx');
  m.replaceChildren(...items.map(([label, fn, why]) => {
    if (!fn && !why) { const p = document.createElement('div'); p.className = 'note'; p.textContent = label; return p; }
    const b = document.createElement('button'); b.type = 'button'; b.className = 'item'; b.textContent = label;
    if (fn) b.onclick = () => { closeMenu(); fn(); V.redraw(); };
    else { b.disabled = true; b.title = why; }
    return b;
  }));
  m.hidden = false;
  menuAt.at({ x, y });
}

// The same options on every vessel, in one order; what does not apply to what was clicked stays, greyed, saying why.
function openMenu(h, x, y) {
  const items = [];
  const zScale = V.S.zs;   // µm per slice, as the view draws it
  const seg = h.segment != null, cand = isCandidate(h);
  // every vessel at the point counts, a low-confidence one too, as the edits see them
  const d = seg ? 0 : Mo.neighbours(model, h.node).length;
  const onSeg = 'Right-click the vessel’s line, between its points';
  const onPoint = handles() ? 'Right-click one of the vessel’s points' : 'Zoom in to pick a vessel’s points';
  // an edit is offered in edit mode alone; the look from the side in any mode
  const opt = (label, ok, why, fn, edit = true) => { if (edit && !editing()) return; items.push(ok ? [label, fn] : [label, null, why]); };
  opt('Approve this vessel (A)', cand, 'Only for a faded vessel still to decide', () => act({ type: 'review', segment: ref(h).segment, verdict: 'accepted' }));
  opt('Decline this vessel (D)', cand, 'Only for a faded vessel still to decide', () => act({ type: 'review', segment: ref(h).segment, verdict: 'rejected' }));
  if (cand) { const c = model.segments[h.segment].confidence; if (c != null) items.push([`low confidence: ${c.toFixed(2)}`, null]); }
  opt('Delete this segment', seg, onSeg, () => act({ type: 'delete-segment', segments: [ref(h).segment] }));
  opt('Split this segment here', seg, onSeg, () => splitAt(h));
  opt('Add a curve point here', seg, onSeg, () => act({ type: 'split', segment: ref(h).segment, t: h.t }));
  const junction = seg ? onPoint : 'Only where three or more vessels meet';
  opt('Look at it from the side: crossing or split?', d >= 3, junction, () => lookAt(h.node), false);
  opt('Wrong junction: these vessels cross, split them', d >= 3, junction, () => act({ type: 'split-junction', node: h.node, zScale }));
  opt('Remove this point: its two lines become one', d === 2, seg ? onPoint : 'Only on a point between two lines', () => act({ type: 'remove-bend', node: h.node }));
  opt(d === 1 ? 'Delete this tip and its segment' : 'Delete this point and its segments', !seg, onPoint, () => act({ type: 'delete-node', node: h.node }));
  if (editing() && answers) items.push(...answers(h));
  showMenu(items, x, y);
  hover = h; V.redraw();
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
// chose: the vessel chosen on the image in edit mode, {segments, width}, or null. A width is its points' widths,
// {points: [{id, um}], chosen: id or null, set(id, um), drop(id, um), choose(id)}, a dot on its rims at each point
// dragged to set that point's width or clicked to choose it (req/vascular/truth/widths)
export function mark(item, box, chose = null) { task = item; area = box; chosen = chose; V?.redraw(); }
export function onPick(fn) { picked = fn; }
// fn(h) hears a vessel clicked in edit mode ({segment}, or null for none) and says whether it took it as the one chosen
export function onChoose(fn) { choose = fn; }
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
    focused = null; kept = outside;
    Object.assign(V.S, { clip: null, held: false, rot: V.facing(0, 0), pivot: [0, 0, 0], dist: V.FIT_DIST });
    show(); refreshMask(true);
    return;
  }
  if (!focused) outside = kept;
  focused = { box: b }; kept = BASE3D;
  frameFocus(); show(); refreshMask(true);
}
export const focusedArea = () => focused;
// The open area's widths step (req/vascular/truth/widths), on or off, its view the widths; idempotent
export function widthsStep(on) {
  if (!model || !focused || !tagOn || !!on === widthStep) return;
  if (drawing) setDrawing(false);
  closeMenu(); hover = null; held.length = 0;
  widthStep = !!on; look.setBox(on ? focused.box : null);
  kept = base(); show();
}
export const widthsOpen = () => widthStep;
export const onWidthPick = (fn) => { widthPicked = fn; };
// the selected vessel of the widths step, its width stepped (-1 narrower, 1 wider) or put back to the estimate
export const selectedWidth = () => (widthStep ? look.selected() : null);
export const stepWidth = (dir) => widthStep && look.nudge(dir);
export const resetWidth = () => widthStep && look.reset();
// the flat view dropped at once, the camera left to the caller
function dropFlat() { look?.display(false); if (!widthStep) look?.setBox(null); flatSaved = null; if (FLAT.has(mode)) mode = 'overlay'; }
const field = () => ({ x0: 0, y0: 0, x1: model.size_px[0] * model.um_per_px, y1: model.size_px[1] * model.um_per_px });
// the owner tags ground truth now or not
export function tagging(on) {
  tagOn = !!on;
  if (!tagOn && widthStep) { widthStep = false; look.setBox(null); if (FLAT.has(mode)) { kept = base(); show(); } }
  refreshMask(true); V?.redraw(); tellKeys();
}
// The view is three toggles in the Show menu, on 1, 3 and 5 and in the keys legend: Model (the model alone) and Side by
// side over what the view's content is, at most one of them on, and 3D | 2D (swap), from straight above in the stack's
// own pixels. A click keeps a toggle on or off; a held number flips it over what is kept while held, numbers held
// together in the order pressed. The shell's No markings, on 2 (req/shell/image/markings-key), shows the picture without
// the lines or widths, whichever is on, and leaves Side by side as it is. Each step's view opens with none on: 2D in an area's widths step, else 3D.
const CONTENT = { alone: 'model', side: 'side' };
const BASE3D = { content: 'overlay', flat: false };
const base = () => ({ content: 'overlay', flat: widthStep });
const flip = (v, n) => (n === 'swap' ? { ...v, flat: !v.flat } : { ...v, content: v.content === CONTENT[n] ? 'overlay' : CONTENT[n] });
const shown3 = () => held.reduce(flip, kept);
const MODES = { false: { overlay: 'overlay', model: 'model', bare: 'image', side: 'side' },
  true: { overlay: 'widths', model: 'wmodel', bare: 'grey', side: 'wside' } };
const show = () => { const v = shown3(); setMode(MODES[v.flat][markings() || v.content === 'side' ? v.content : 'bare']); };
// whether the shell shows the markings now; told again each time it changes
let markings = () => true;
export const markingsChanged = () => { if (V && kept) show(); };
// the toggles kept as v, none held
function keep(v) { kept = v; held.length = 0; show(); }
// the area filling the view from straight above, the rest of the stack cut away
const FILL = 1.05;
function frameFocus() {
  const b = focused.box, z = (model.slices - 1) / 2, lo = toWorld({ x: b.x0, y: b.y1, z }), hi = toWorld({ x: b.x1, y: b.y0, z });
  const h = Math.max(hi[0] - lo[0], hi[1] - lo[1]) / 2;
  Object.assign(V.S, { rot: V.facing(0, 0), clip: [lo[0], lo[1], hi[0], hi[1]],
    pivot: [(lo[0] + hi[0]) / 2, (lo[1] + hi[1]) / 2, 0], dist: Math.max(.15, V.FIT_DIST * h * FILL), held: false });
  V.redraw();
}
// a number's toggle: flipped while its key is held, kept flipped by a click on its button
function peekKey(name, phase) {
  if (phase === 'click') kept = flip(kept, name);
  else if (phase === 'down') { if (!held.includes(name)) held.push(name); } else if (held.includes(name)) held.splice(held.indexOf(name), 1);
  show();
}
function closeMenu() { if (!$('ctx').hidden) { $('ctx').hidden = true; hover = null; V.redraw(); } }

// ---------- the review: detected or missed ----------
function setReview(r) {
  review = r;
  for (const b of $('review-mode').querySelectorAll('button')) b.setAttribute('aria-pressed', String(b.dataset.v === r));
  $('review-mode').title = {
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
// the brightest shown voxel under the pointer, as a point of the model; null where the pointer meets none
function brightestAt(e) {
  const r = cv.getBoundingClientRect();
  const w = V.brightestOnRay((e.clientX - r.left) / view.W * 2 - 1, 1 - (e.clientY - r.top) / view.H * 2, view.W / view.H);
  return w ? { point: fromWorld(w) } : null;
}
// A right-click on the image in an area seen from straight above offers to draw a missed vessel, its first point there.
function offerDrawing(e) {
  const at = brightestAt(e);
  if (!at) return;
  showMenu([['Draw a missed vessel', () => { setDrawing(true); drawing.from = at; }]], e.clientX, e.clientY);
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

// ---------- loading, modes, saving ----------
function setMode(m) {
  const was = FLAT.has(mode);
  mode = model ? m : 'image';
  const flat = FLAT.has(mode);
  if (flat) {
    if (!was) {
      flatSaved = { rot: V.S.rot, pivot: V.S.pivot, dist: V.S.dist, clip: V.S.clip, held: V.S.held };
      if (!widthStep) look.setBox(focused?.box ?? field());
      Object.assign(V.S, { rot: V.facing(0, 0), held: true });
    }
    look.display(mode !== 'wmodel', mode === 'grey');
  } else if (was) {
    look.display(false); if (!widthStep) look.setBox(null);
    if (flatSaved) Object.assign(V.S, flatSaved);
    flatSaved = null;
  }
  const v = shown3(), on = { alone: v.content === 'model', side: v.content === 'side', '3d': !v.flat, '2d': v.flat };
  for (const b of document.querySelectorAll('#model-mode button, #model-dim button')) { b.setAttribute('aria-pressed', String(!!model && on[b.dataset.v])); b.disabled = !model; }
  // the model's canvas stays over the stack in every mode, for the tasks' marks; beside the widths, the widths over the
  // stack's half
  V.place(model ? cv : null, mode === 'side' || mode === 'wside');
  if (mode === 'wside') V.stage.append(wcv); else wcv?.remove();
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
  model = null; task = null; area = null; focused = null; kept = outside = BASE3D; held.length = 0;
  $('vm-review').hidden = true; msg(''); setMode('image');
  $('model-facts').textContent = 'No vessel model yet: Run algorithm draws one.';
  if (drawing) setDrawing(false);
  maskKey = null; refreshMask(true);
  tell();
}
export { msg };

// The model as it stands and where each of its points was last drawn, for scripts driving the page.
// at: each point in µm; kinds: each point's state and whether it is a curve point inside one vessel or an end
// handles: the points are handles to drag now; drawing: while a missed vessel is drawn, where the line ends on screen and
// what a click there joins it to
export const inspect = () => ({ model: model && Mo.toJSON(model), points: view && Object.fromEntries(view.pts), edits: edits(), widths: look?.inspect() ?? null, view: mode, rim: chosen?.width?.points ?? null, dots: [chosen, task].flatMap((t) => taskDots(t).map((d) => ({ id: d.id, at: d.at, chosen: d.id === t.width.chosen }))), selected: look?.selected()?.n ?? null,
  handles: !!V && handles(), drawing: drawing && { end: drawEnd(), onto: hover },
  at: model && Object.fromEntries([...model.nodes].map(([id, n]) => [id, { x: n.x, y: n.y, z: n.z }])),
  kinds: model && Object.fromEntries([...model.nodes.keys()].map((id) => {
    const on = model.segments.filter((s) => Mo.live(s) && (s.a === id || s.b === id)), st = new Set(on.map((s) => s.state));
    return [id, `${st.size === 1 ? [...st][0] : 'mixed'}-${on.length === 2 ? 'curve' : 'end'}`];
  })) });

// ---------- the keys: the study's declared actions (study.json), its part of them the handlers and the states ----------
// what each action does; the shell hears the keys (req/shell/image/keys)
const HANDLERS = {
  model: (phase) => peekKey('alone', phase),
  side: (phase) => peekKey('side', phase),
  swap: (phase) => peekKey('swap', phase),
};
// the states the actions wait on, told the shell as they change
let keys = null;
// each view toggle's state, as shown now, its key held or not; 3D | 2D as its two halves, the one shown filled
function tellKeys() {
  const v = kept && shown3(), on = { alone: v?.content === 'model', side: v?.content === 'side', swap: !!v?.flat };
  keys?.report({ model: !!model, focused: !!focused, look: widthStep, ...on, truthTagging: makingTruth() && tagOn });
  const c = $('key-swap');
  if (c && !c.querySelector('span')) {
    c.textContent = ''; c.setAttribute('aria-label', '2D');
    for (const [label, flat] of [['3D', false], ['2D', true]]) {
      const h = Object.assign(document.createElement('span'), { textContent: label });
      h.addEventListener('click', (e) => { e.stopPropagation(); if (model && kept.flat !== flat) { kept = { ...kept, flat }; show(); } });
      c.append(h);
    }
  }
}

// view: the shell's 3D view; signal ends the listeners outside the study's own panels when the study leaves;
// makesTruth(): whether the study makes ground truth now; actions: the shell's keys;
// gts: the shell's GT actions (shell.gt); shown(): whether the shell shows the markings; popup: the shell's placement of a popup
export function init(view, signal, makesTruth, actions, gts, status, shown, popup) {
  say = status; markings = shown; menuAt = popup($('ctx'), { gap: 0 });
  V = view; keys = actions; gt = gts; keys?.handle(HANDLERS); makingTruth = makesTruth; tagOn = false;
  model = null; mode = 'image'; task = null; area = null; picked = null; answers = null; chosen = null; choose = null;
  focused = null; kept = outside = BASE3D; held.length = 0;
  cv = document.createElement('canvas'); cv.id = 'mcv';
  wcv = document.createElement('canvas'); wcv.id = 'wcv';
  Object.assign(wcv.style, { position: 'absolute', top: '0', left: '0', width: '50%', height: '100%' });
  // the widths view's canvas: the model's, or its own beside the model
  const wCanvas = () => (mode === 'wside' ? wcv : cv);
  // the stack's middle depth on that canvas, from straight above, for the widths view
  const plane = (x, y) => { const el = wCanvas(), v = V.M.xf(V.camera(el.clientWidth / el.clientHeight), toWorld({ x, y, z: (model.slices - 1) / 2 }));
    return [(v[0] / v[3] + 1) / 2 * el.clientWidth, (1 - v[1] / v[3]) / 2 * el.clientHeight]; };
  look = widthsLook({ V, get canvas() { return wCanvas(); }, model: () => model, act: (action) => act(action), ids, plane, msg: (t) => msg(t), chose: () => widthPicked(), selecting: () => widthStep });
  V.onDraw(draw, signal);
  V.paint('tools', toolsPass, signal); V.paint('model', modelPass, signal); V.paint('edit', editPass, signal);
  V.controls(cv, grab, clicked);
  V.controls(wcv, null, (e) => look.click(e));
  wcv.addEventListener('pointermove', (e) => { if (look.on && !e.buttons) look.move(e); });
  wcv.addEventListener('pointerleave', () => look.leave());
  cv.addEventListener('pointermove', (e) => {
    if (look.on && !e.buttons) return look.move(e);
    if (!model || e.buttons || rubber) return;
    if (drawing) { const r = cv.getBoundingClientRect(); drawing.to = [e.clientX - r.left, e.clientY - r.top]; }
    const h = pick(e, false, drawnFrom()), same = JSON.stringify(h) === JSON.stringify(hover);
    cv.classList.toggle('over-point', !!h);
    if ((!same || drawing) && $('ctx').hidden) { hover = h; V.redraw(); }
  });
  cv.addEventListener('pointerleave', () => { if (look.on) look.leave(); });
  cv.addEventListener('pointerleave', () => { if (hover && $('ctx').hidden) { hover = null; V.redraw(); } });
  $('model-mode').addEventListener('click', (e) => { const b = e.target.closest('button'); if (b && !b.disabled) peekKey(b.dataset.v, 'click'); });
  $('model-dim').addEventListener('click', (e) => { const b = e.target.closest('button'); if (b && !b.disabled && kept.flat !== (b.dataset.v === '2d')) peekKey('swap', 'click'); });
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
    if (drawing && (e.key === 'Escape' || e.key === 'Enter')) { setDrawing(false); return; }
    const k0 = e.key.toLowerCase();
    if (!(e.ctrlKey || e.metaKey || e.altKey) && (k0 === 'a' || k0 === 'd') && editing() && isCandidate(hover)) {
      const h = hover; closeMenu(); hover = null; act({ type: 'review', segment: ref(h).segment, verdict: k0 === 'a' ? 'accepted' : 'rejected' });
    }
  }, { signal });
  V.onReset(() => { if (!focused || !model) return false; frameFocus(); if (FLAT.has(mode)) V.S.held = true; return true; }, signal);
  document.addEventListener('pointerdown', (e) => { if (!$('ctx').contains(e.target) && e.target !== cv) closeMenu(); }, { signal });
}
