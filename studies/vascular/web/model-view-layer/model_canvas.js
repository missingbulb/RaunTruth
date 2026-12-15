// The vessel model drawn on its canvas over the stack, or beside it, in the stack's own camera (the shell's 3D view): the
// canvas is painted in the shell's layers (req/shell/image/layers), each frame its tools and its model passes, from the
// shell's watched state as the frame finds it. A frame is asked for only when what the canvas shows has changed, and the
// view draws a run of asks once.
import * as Mo from '../model/model.js';
import { FLAT, RIM, SAMPLES, cameraOf, dashesOf, marker, overlayColour, projection, runs, samples, screenOf, hoverRadius, shown, toWorld, unverifiedColour, waiting, SURE } from '../model/drawing.js';
import { inBox } from '../model/model_items.js';
import { drawOverlay, rim } from './overlay_look.js';
/** @import { PageValues } from "../../../../web/study/study_contract.js" */
/** @import { Model, UmBox } from "../model/model.js" */
/** @import { Camera, CurveAt, Hit, Run, ScreenPoint, View, ViewMode } from "../model/drawing.js" */
/** @import { Pen, ScreenLine } from "./overlay_look.js" */
/** @import { VascularPart, VascularSnapshot } from "../vascular.js" */

// vessel: the segments of the vessel the task holds open, by their ids joined, so a frame is a new one only as they change
/**
 * @typedef {{ m: Model | null, mode: ViewMode, hot: Hit | null, showWidths: boolean, editing: boolean, vessel: string | null,
 *   analysis: PageValues['analysis'], area: UmBox | null, focused: UmBox | null }} CanvasFrame
 */
/** @typedef {{ line: CurveAt[], r: number[], tint: string }} Piece */

// knots of junctions the extractor marked as probably traced wrong, in amber: none of the other colours
const DENSE = '#ffb020';
// areas left out of the analysis are hatched in grey: damage has no colour of its own to compete with
const EXCLUDED = '#b8b8b8';
// every vessel of the model in one colour and one alpha: beside the stack white, over it the overlay's colour; the vessel
// under the pointer teal beside the stack, white over it
const SURE_ALPHA = .8, OVER_ALPHA = .7, LIT = '#4fd1d9';
// in Edit Mode a vessel waiting for a verdict: a thin line in its own colour on a dark rim
const WAITING_PX = 1.1, WAITING_RIM_PX = 3;
// a tube's shading from its wall to its core, and the narrowest it is drawn, in screen pixels
const TUBE_SHADES = [.5, .7, .85, 1], TUBE_MIN_PX = 1;
// While a point is dragged the rest of the picture fades: what lies within reach of it stays clear, the rest drops to FADED.
const FADED = .15;
// a depth in slices in the depth colour the stack shows it in: the palette of the channel coloured by depth, across
// the slices shown as the stack spreads it, in DEPTH_STEPS colours
const DEPTH_STEPS = 32;
const hex = (/** @type {readonly number[]} */ rgb) => '#' + rgb.map((v) => Math.round(v * 255).toString(16).padStart(2, '0')).join('');
const shade = (/** @type {string} */ hex, /** @type {number} */ f) => `rgb(${[1, 3, 5].map((k) => Math.round(parseInt(hex.slice(k, k + 2), 16) * f)).join(',')})`;

// shell: the part's shell; cv: the canvas; at(s): what a snapshot of the watched state shows, {m, mode, hot, showWidths,
// editing, task, area, focused}: the model shown, the view's mode, the item lit under the pointer or the menu, whether
// widths show, whether the model is edited now (Edit Mode), the task at hand's item and area, the area being checked and
// the area alone in view, boxes in µm
/**
 * @param {VascularPart} shell
 * @param {HTMLCanvasElement} cv
 * @param {(s: VascularSnapshot) => CanvasFrame} at
 */
export function modelCanvas(shell, cv, at) {
  const V = shell.viewer.three, signal = shell.signal;
  // the frame's own: its canvas context, null where it paints none, its camera, projection and what it shows
  let pen = /** @type {CanvasRenderingContext2D | null} */ (null), cam = /** @type {Camera | null} */ (null), view = /** @type {View | null} */ (null), f = /** @type {CanvasFrame | null} */ (null);
  const slices = () => /** @type {{ shape: number[] }} */ (V.meta).shape[0];
  function draw() {
    pen = null;
    f = at(shell.watched.get());
    if (!f.m || !V.meta || !cv.clientWidth) return;
    const dpr = window.devicePixelRatio || 1;
    cv.width = cv.clientWidth * dpr; cv.height = cv.clientHeight * dpr;
    const c = /** @type {CanvasRenderingContext2D} */ (cv.getContext('2d')); c.scale(dpr, dpr);
    cam = cameraOf(V, cv.clientWidth, cv.clientHeight);
    view = projection(f.m, cam);
    if (!FLAT.has(f.mode)) pen = c;
  }
  // tools: the area being checked, the axes over the model alone and a model of another stack's depth, said
  function toolsPass() {
    if (!pen) return;
    const c = pen, m = /** @type {Model} */ (/** @type {CanvasFrame} */ (f).m);
    areaFrame(c);
    if (/** @type {CanvasFrame} */ (f).mode === 'model') V.axes(c, /** @type {View} */ (view).vp, /** @type {View} */ (view).W, /** @type {View} */ (view).H);
    if (slices() !== m.slices) {
      c.font = '12px "IBM Plex Mono", monospace'; c.fillStyle = '#e8b04a';
      c.fillText(`model has ${m.slices} slices, stack has ${slices()}`, 10, 26);
    }
  }
  const modelPass = () => { if (pen && /** @type {CanvasFrame} */ (f).mode !== 'image') drawModel(pen); };
  // how clearly a line is drawn while a point is dragged: whole near the point, faded away from it
  /** @param {ScreenLine} line */
  function nearness(line) {
    const sp = V.S.spot;
    if (!sp) return 1;
    const x = sp.x * /** @type {View} */ (view).W, y = sp.y * /** @type {View} */ (view).H, r = sp.r * /** @type {View} */ (view).H;
    const d = Math.min(...line.map((q) => Math.hypot(q[0] - x, q[1] - y)));
    return d <= r ? 1 : Math.max(FADED, 1 - (1 - FADED) * (d - r) / (r / 2));
  }
  // a vessel lying mostly in a damaged area is out of the analysis, and fades
  const damageFade = (/** @type {readonly number[]} */ segs) => (2 * segs.filter((i) => Mo.excluded(/** @type {Model} */ (/** @type {CanvasFrame} */ (f).m), samples(/** @type {Model} */ (/** @type {CanvasFrame} */ (f).m), i)[SAMPLES >> 1])).length > segs.length ? .3 : 1);
  /** @type {HTMLCanvasElement | null} */
  let hatch = null;
  /** @param {CanvasRenderingContext2D} c */
  function hatching(c) {
    if (hatch) return c.createPattern(hatch, 'repeat');
    hatch = document.createElement('canvas'); hatch.width = hatch.height = 8;
    const h = /** @type {CanvasRenderingContext2D} */ (hatch.getContext('2d')); h.strokeStyle = EXCLUDED; h.globalAlpha = .55; h.lineWidth = 1;
    h.beginPath(); h.moveTo(0, 8); h.lineTo(8, 0); h.stroke();
    return c.createPattern(hatch, 'repeat');
  }
  // A run, opaque: a shaded tube as wide as the vessel where the model gives its width, so it
  // narrows as the vessel does, and a plain line where it does not or widths are hidden. tint: one colour, or a
  // colour for each depth in slices, the run then drawn in pieces of one colour each as its depth changes.
  /**
   * @param {CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D} c
   * @param {{ readonly line: CurveAt[], readonly r: number[] | null | false }} run
   * @param {string | ((z: number) => string)} tint
   */
  function vessel(c, { line, r }, tint) {
    r = /** @type {CanvasFrame} */ (f).showWidths && r;
    const parts = pieces(line, r, tint);
    if (!r) {
      c.lineWidth = 1.5;
      for (const p of parts) { c.strokeStyle = p.tint; c.beginPath(); c.moveTo(p.line[0][0], p.line[0][1]); for (const q of p.line) c.lineTo(q[0], q[1]); c.stroke(); }
      return;
    }
    // rings of the tube from its wall inwards, each brighter, so it reads round rather than flat; each ring along the
    // whole run before the next, so where two pieces meet the inner ring covers the join
    for (let k = 0; k < TUBE_SHADES.length; k++) {
      const fr = 1 - k / TUBE_SHADES.length;
      for (const p of parts) {
        const rr = p.r.map((v) => Math.max(v, TUBE_MIN_PX) * fr);
        c.fillStyle = shade(p.tint, TUBE_SHADES[k]);
        const left = rim(p.line, rr, 1), right = rim(p.line, rr, -1).reverse();
        c.beginPath(); [...left, ...right].forEach(([x, y], j) => (j ? c.lineTo(x, y) : c.moveTo(x, y))); c.closePath(); c.fill();
        for (const j of [0, p.line.length - 1]) { c.beginPath(); c.arc(p.line[j][0], p.line[j][1], rr[j], 0, 2 * Math.PI); c.fill(); }
      }
    }
  }
  // a run cut where its colour changes, each piece sharing its first point with the last of the piece before
  /**
   * @param {CurveAt[]} line
   * @param {number[] | null | false} r
   * @param {string | ((z: number) => string)} tint
   * @returns {Piece[]}
   */
  function pieces(line, r, tint) {
    if (typeof tint === 'string') return [{ line, r: r || [], tint }];
    /** @type {Piece[]} */
    const out = [];
    line.forEach((q, j) => {
      const t = tint(q[4]), last = out[out.length - 1];
      if (last && last.tint === t) { last.line.push(q); if (r) last.r.push(r[j]); return; }
      if (last) { last.line.push(q); if (r) last.r.push(r[j]); }
      if (j < line.length - 1 || !last) out.push({ line: [q], r: r ? [r[j]] : [], tint: t });
    });
    return out.filter((p) => p.line.length > 1 || out.length === 1);
  }
  const depthTint = (/** @type {(x: number) => readonly number[]} */ palette) => (/** @type {number} */ z) => {
    const x = Math.min(Math.max((z + .5 - V.S.z0) / Math.max(V.S.z1 + 1 - V.S.z0, 1), 0), 1);
    return hex(palette(Math.round(x * DEPTH_STEPS) / DEPTH_STEPS));
  };
  // In Edit Mode, the segments of the task at hand: its vessel's, else those of its area; empty outside Edit Mode
  /**
   * @param {Model} m
   * @param {readonly number[]} order
   * @returns {Set<number>}
   */
  function taskSegments(m, order) {
    const fr = /** @type {CanvasFrame} */ (f), box = fr.area;
    if (!fr.editing) return new Set();
    if (fr.vessel) return new Set(fr.vessel.split(',').map(Number));
    return new Set(box ? order.filter((i) => inBox(m, box, samples(m, i)[SAMPLES >> 1])) : []);
  }
  // A vessel waiting for a verdict, in Edit Mode: thin, in its own colour, on a dark rim; in the task at hand dashed by
  // the probability the algorithm gave it
  /**
   * @param {CanvasRenderingContext2D} c
   * @param {readonly (readonly number[])[]} line
   * @param {string} tint
   * @param {readonly number[]} dash
   * @param {number} alpha
   */
  function waitingLine(c, line, tint, dash, alpha) {
    c.globalAlpha = alpha; c.setLineDash(dash);
    for (const [s, w] of /** @type {[string, number][]} */ ([[RIM, WAITING_RIM_PX], [tint, WAITING_PX]])) {
      c.strokeStyle = s; c.lineWidth = w;
      c.beginPath(); c.moveTo(line[0][0], line[0][1]); for (const q of line) c.lineTo(q[0], q[1]); c.stroke();
    }
    c.setLineDash([]); c.globalAlpha = 1;
  }
  /** @param {CanvasRenderingContext2D} c */
  function drawModel(c) {
    const dpr = window.devicePixelRatio || 1, fr = /** @type {CanvasFrame} */ (f), m = /** @type {Model} */ (fr.m), hover = fr.hot;
    const { pts } = /** @type {View} */ (view);
    const hot = new Set(waiting(m, hover) ? Mo.piece(m, /** @type {number} */ (/** @type {Hit} */ (hover).segment)) : hover?.segment != null ? [hover.segment] : []);
    // far segments first, so nearer vessels draw over the ones they pass in front of
    const order = m.segments.map((s, i) => i).filter((i) => /** @type {View} */ (view).curves.has(i) && shown(m, /** @type {Camera} */ (cam), m.segments[i]));
    order.sort((i, j) => (/** @type {ScreenPoint} */ (pts.get(m.segments[j].a))[2] + /** @type {ScreenPoint} */ (pts.get(m.segments[j].b))[2]) - (/** @type {ScreenPoint} */ (pts.get(m.segments[i].a))[2] + /** @type {ScreenPoint} */ (pts.get(m.segments[i].b))[2]));
    c.lineCap = 'round'; c.lineJoin = 'round';
    // in Edit Mode a vessel waiting for a verdict is drawn apart; outside it every vessel is the model's, drawn alike
    const open = (/** @type {number} */ i) => fr.editing && Mo.unanswered(m.segments[i]);
    const inTask = taskSegments(m, order), unverified = unverifiedColour(V.depthKey());
    const dashOf = (/** @type {readonly number[]} */ segs) => (segs.some((i) => inTask.has(i)) ? dashesOf(m.segments[segs[0]].probability) : []);
    if (fr.mode === 'model') {
      // On its own the model is a picture: its vessels white and nearly opaque, or in the depth colours while the view
      // colours by depth, drawn opaque on a layer and laid on once, so the pieces of a vessel never stack into beads.
      const all = runs(m, /** @type {View} */ (view), new Set(order.filter((i) => !open(i)))), lit = (/** @type {Run} */ run) => run.segs.some((i) => hot.has(i)), palette = V.depthPalette();
      const layer = document.createElement('canvas'); layer.width = cv.width; layer.height = cv.height;
      const l = /** @type {CanvasRenderingContext2D} */ (layer.getContext('2d')); l.scale(dpr, dpr); l.lineCap = 'round'; l.lineJoin = 'round';
      for (const run of all) if (!lit(run)) { l.globalAlpha = nearness(run.line) * damageFade(run.segs); vessel(l, run, palette ? depthTint(palette) : SURE); }
      c.globalAlpha = SURE_ALPHA; c.drawImage(layer, 0, 0, cv.clientWidth, cv.clientHeight);
      const waits = runs(m, /** @type {View} */ (view), new Set(order.filter(open)));
      for (const run of waits) if (!lit(run)) waitingLine(c, run.line, unverified, dashOf(run.segs), nearness(run.line) * damageFade(run.segs));
      c.globalAlpha = 1;
      for (const run of [...all, ...waits]) if (lit(run)) { c.globalAlpha = nearness(run.line); vessel(c, run, LIT); }
      c.globalAlpha = 1;
    } else {
      // over the stack the lines stay thin and let the signal under them show through; how each vessel is drawn
      // follows its width on screen
      const colour = overlayColour(V.depthKey()), curve = (/** @type {number} */ i) => /** @type {CurveAt[]} */ (/** @type {View} */ (view).curves.get(i));
      drawOverlay(c, order.filter((i) => !open(i) || hot.has(i)).map((i) => {
        const line = curve(i), lit = hot.has(i);
        return { line, r: (fr.showWidths && /** @type {View} */ (view).widths.get(i)) || null, tint: lit ? '#fff' : colour, width: lit ? 3 : 1.1,
          alpha: (lit ? 1 : OVER_ALPHA * damageFade([i])) * nearness(line) };
      }));
      for (const i of order) if (open(i) && !hot.has(i)) waitingLine(c, curve(i), unverified, dashOf([i]), damageFade([i]) * nearness(curve(i)));
    }
    c.globalAlpha = V.S.spot ? FADED : 1; c.setLineDash([6, 4]); c.strokeStyle = DENSE; c.lineWidth = 1.5;
    for (const b of /** @type {View} */ (view).boxes) { c.beginPath(); b.forEach((q, k) => (k ? c.lineTo(q[0], q[1]) : c.moveTo(q[0], q[1]))); c.closePath(); c.stroke(); }
    c.setLineDash([]);
    const outline = (/** @type {ScreenLine} */ q) => { c.beginPath(); q.forEach((p, k) => (k ? c.lineTo(p[0], p[1]) : c.moveTo(p[0], p[1]))); c.closePath(); };
    for (const a of /** @type {View} */ (view).areas) { outline(a); c.fillStyle = /** @type {CanvasPattern} */ (hatching(c)); c.fill(); c.strokeStyle = EXCLUDED; c.lineWidth = 1.2; c.stroke(); }
    c.globalAlpha = 1;
    const w = hover && (hover.node == null || pts.has(hover.node)) && hoverRadius(m, hover);
    if (w) {
      const [x, y] = screenOf(m, /** @type {View} */ (view), /** @type {Camera} */ (cam), hover), t = `⌀ ${(2 * w).toFixed(1)} µm`;
      c.font = '11px "IBM Plex Mono", monospace'; c.fillStyle = 'rgba(0,0,0,.6)';
      c.fillRect(x + 8, y - 22, c.measureText(t).width + 8, 16); c.fillStyle = '#fff'; c.fillText(t, x + 12, y - 10);
    }
  }
  // The area being checked, framed at the stack's middle depth, while the whole stack shows
  /** @param {CanvasRenderingContext2D} c */
  function areaFrame(c) {
    const stroke = marker(c), area = /** @type {CanvasFrame} */ (f).area, m = /** @type {Model} */ (/** @type {CanvasFrame} */ (f).m);
    if (area && !/** @type {CanvasFrame} */ (f).focused) {
      const q = [[area.x0, area.y0], [area.x1, area.y0], [area.x1, area.y1], [area.x0, area.y1]].map(([x, y]) => V.M.xf(/** @type {View} */ (view).vp, toWorld(m, /** @type {Camera} */ (cam), { x, y, z: (m.slices - 1) / 2 })));
      if (q.every((v) => v[3] > 0)) {
        const p = q.map(/** @returns {[number, number]} */ (v) => [(v[0] / v[3] + 1) / 2 * /** @type {View} */ (view).W, (1 - v[1] / v[3]) / 2 * /** @type {View} */ (view).H]);
        c.setLineDash([7, 5]);
        stroke(() => { c.beginPath(); p.forEach((o, k) => (k ? c.lineTo(...o) : c.moveTo(...o))); c.closePath(); }, 1.5);
        c.setLineDash([]);
      }
    }
  }
  V.onDraw(draw, signal);
  V.paint('tools', toolsPass, signal); V.paint('model', modelPass, signal);
  // what the canvas shows changed: a frame asked for
  shell.watched.watch('canvas', (s) => at(s), () => V.redraw(), { same: shell.watched.shallow });
}
