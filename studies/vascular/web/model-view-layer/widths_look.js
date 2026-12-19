// The widths view (req/vascular/truth/widths): a layer of the 2D viewer, over the stack's flattened planes, each vessel of
// a box of the stack drawn with its width as two rims through its points' widths and written in µm, or nothing; the vessel
// under the pointer traced along its line.
import * as Mo from '../model/model.js';
import { umText } from '../model/widths.js';
/** @import { svgEl } from "../../../../web/base/svg.js" */
/** @import { CurvePoint, Model, Place, UmBox } from "../model/model.js" */

/**
 * @typedef {{ layer(make: boolean): Element | null, el: typeof svgEl, pxPerUm(m: Model): number, zoom(): number,
 *   toImage(e: MouseEvent): number[], replaceChanged(parent: ParentNode & Node, ...nodes: (Node | string)[]): void, look(key: string): string }} WidthsCtx
 */
/** @typedef {{ readonly m: Model | null, readonly box?: UmBox | null, readonly bare?: boolean, readonly hover?: number | null, readonly zoom?: number }} WidthsAt */
/** @typedef {{ n: number, segs: number[], path: CurvePoint[], points: number[], drawn: boolean }} WidthVessel */
/** @typedef {{ kind: 'set' | 'cannot' | 'estimate' | 'none', um: number | null, range: number[] | null, rims: boolean }} WidthShape */

// the study's looks: the algorithm's estimate, set by the person, and grey dotted where it cannot be told
const RIM_PX = 2;
// the rims stop this short of each end, where a vessel meets a junction or fades into a tip
const END_UM = 2;
// how near the pointer must be to a vessel's line, beyond its rims, to pick it
const PICK_PX = 8;
// how many samples along each segment of a vessel's curve
const SAMPLES = 8;

// ctx: {layer(make): the 2D viewer's group it draws in, made when asked to, else null until it is, el(tag, attrs): an SVG
// element, pxPerUm(m): the image's pixels per µm of model m, zoom(): screen pixels per image pixel, toImage(event): [x, y]
// in the image's pixels, look(key): a look's colour as the shell gives it now}. What it draws, at: {m, box, bare, hover}:
// the model, the part of the stack shown (µm), or null for none; the picture alone; the number of the vessel under the
// pointer.
/** @param {WidthsCtx} ctx */
export function widthsLook(ctx) {
  const look = ctx.look;
  /** @type {{ m: Model, box: UmBox, list: WidthVessel[] } | null} */
  let vessels = null;

  // ---------- the area's vessels, each with the widths of its points ----------
  /**
   * @param {Model} m
   * @param {UmBox} box
   * @returns {WidthVessel[]}
   */
  function list(m, box) {
    if (vessels?.m === m && vessels.box === box) return vessels.list;
    /** @type {WidthVessel[]} */
    const out = [];
    Mo.edges(m).forEach((e, k) => {
      if (!Mo.live(e)) return;
      const path = e.segments.flatMap((i, j) => { const p = Mo.sampleSegment(m, i, SAMPLES); return (m.segments[i].a === e.ids[j] ? p : p.reverse()).slice(j ? 1 : 0); });
      if (!path.some((p) => p.x >= box.x0 && p.x <= box.x1 && p.y >= box.y0 && p.y <= box.y1)) return;
      out.push({ n: k + 1, segs: e.segments, path, points: Mo.widthPoints(m, e.segments), drawn: !!e.drawn });
    });
    vessels = { m, box, list: out };
    return out;
  }
  // what is drawn of a vessel: its kind (set where a person said a width at any of its points, cannot where they could
  // tell at none of them, else the estimate), its narrowest and widest diameter in µm, and whether its rims can be drawn
  /**
   * @param {Model} m
   * @param {WidthVessel} v
   * @returns {WidthShape}
   */
  function shape(m, v) {
    const said = v.points.map((id) => Mo.widthAt(m, id)), rs = v.path.map((p) => p.r);
    const whole = rs.every(Number.isFinite), ds = rs.filter(Number.isFinite).map((r) => 2 * /** @type {number} */ (r));
    const range = ds.length ? [Math.min(...ds), Math.max(...ds)] : null;
    const kind = said.some(Mo.measured) ? 'set' : said.length && said.every((w) => w?.how === 'unclear') ? 'cannot' : range ? 'estimate' : 'none';
    return { kind, um: range && ds.reduce((a, b) => a + b) / ds.length, range, rims: whole && !!range };
  }
  // the line's direction and its normal at point k of a vessel, in µm
  /**
   * @param {readonly Place[]} path
   * @param {number} k
   */
  function frame(path, k) {
    const a = path[Math.max(k - 1, 0)], b = path[Math.min(k + 1, path.length - 1)], L = Math.hypot(b.x - a.x, b.y - a.y) || 1;
    return { t: [(b.x - a.x) / L, (b.y - a.y) / L], n: [-(b.y - a.y) / L, (b.x - a.x) / L] };
  }
  const widest = (/** @type {WidthVessel} */ v) => Math.max(0, .../** @type {number[]} */ (v.path.map((p) => p.r).filter(Number.isFinite)));

  // ---------- µm, the image's pixels and the screen ----------
  // a point in µm in the image's pixels, which the layer is drawn in; a screen pixel in them at the 2D viewer's zoom
  let k = 1;
  const toPx = /** @returns {[number, number]} */ (/** @type {number} */ x, /** @type {number} */ y) => [x * k, y * k];
  const onScreen = (/** @type {number} */ px) => px / ctx.zoom();

  // ---------- drawing ----------
  // a vessel's rims: each a line its offset out from the vessel's, stopping short of its ends
  /**
   * @param {WidthVessel} v
   * @param {WidthShape} s
   */
  function rims(v, s) {
    if (!s.rims) return null;
    const len = [0]; for (let j = 1; j < v.path.length; j++) len.push(len[j - 1] + Math.hypot(v.path[j].x - v.path[j - 1].x, v.path[j].y - v.path[j - 1].y));
    const L = /** @type {number} */ (len.at(-1)), keep = v.path.map((_, j) => j).filter((j) => len[j] >= END_UM && len[j] <= L - END_UM);
    if (keep.length < 2) return null;
    return [-1, 1].map((side) => keep.map((j) => { const p = v.path[j], { n } = frame(v.path, j); return toPx(p.x + n[0] * side * /** @type {number} */ (p.r), p.y + n[1] * side * /** @type {number} */ (p.r)); }));
  }
  // a width as written beside a vessel: one, or its narrowest to its widest
  const rangeText = (/** @type {WidthShape} */ s) => (!s.range ? '?' : s.range[1] - s.range[0] < .005 ? umText(s.range[0]) : `${s.range[0].toFixed(2)}–${umText(s.range[1])}`);
  /**
   * @param {WidthVessel} v
   * @param {WidthShape} s
   */
  function label(v, s) {
    const j = v.path.length >> 1, p = v.path[j], { n } = frame(v.path, j), out = widest(v) * k + onScreen(13);
    const [x, y] = toPx(p.x, p.y), dir = n[1] <= 0 ? 1 : -1;
    return { text: rangeText(s), at: [x + n[0] * out * dir, y + n[1] * out * dir] };
  }
  const FONT = '11px "IBM Plex Mono", monospace';
  /** @type {CanvasRenderingContext2D | null} */
  let measure = null;
  const textWidth = (/** @type {string} */ t) => { measure ??= /** @type {CanvasRenderingContext2D} */ (document.createElement('canvas').getContext('2d')); measure.font = FONT; return measure.measureText(t).width; };
  const line = (/** @type {readonly (readonly number[])[]} */ pts, /** @type {Record<string, string | number>} */ attrs) => ctx.el('polyline', { points: pts.map((q) => q.join(',')).join(' '), fill: 'none', ...attrs });
  const centre = (/** @type {WidthVessel} */ v) => v.path.map((p) => toPx(p.x, p.y));
  // the widths drawn into the 2D viewer's layer, or the layer emptied
  /** @param {WidthsAt} at */
  function draw({ m, box, bare, hover }) {
    if (!box || bare || !m) return ctx.layer(false)?.replaceChildren();
    k = ctx.pxPerUm(m);
    const g = /** @type {Element} */ (ctx.layer(true));
    const kids = /** @type {Element[]} */ ([]), px = onScreen(1);
    for (const v of list(m, box)) {
      const s = shape(m, v), lines = rims(v, s), colour = look({ set: 'widths-set', cannot: 'widths-cannot', estimate: 'widths-estimate', none: 'widths-estimate' }[s.kind]);
      const one = ctx.el('g', { 'data-vessel': v.n, 'data-kind': s.kind });
      if (lines) for (const l of lines) one.append(line(l, { stroke: colour, 'stroke-width': RIM_PX * px, 'stroke-linejoin': 'round', ...(s.kind === 'cannot' ? { 'stroke-dasharray': `${2 * px} ${3 * px}` } : {}) }));
      // a vessel the person drew with no width: its line alone
      if (s.kind === 'none') one.append(line(centre(v), { stroke: look('widths-estimate'), 'stroke-width': px }));
      const t = label(v, s), tw = (textWidth(t.text) + 8) * px;
      one.append(ctx.el('rect', { x: t.at[0] - tw / 2, y: t.at[1] - 8 * px, width: tw, height: 16 * px, fill: 'rgba(0,0,0,.65)',
        ...(s.kind === 'set' ? { stroke: look('widths-set'), 'stroke-width': px } : {}) }));
      const text = ctx.el('text', { x: t.at[0], y: t.at[1] + px, fill: colour, 'font-size': 11 * px, 'font-family': '"IBM Plex Mono", monospace', 'text-anchor': 'middle', 'dominant-baseline': 'middle' });
      text.textContent = t.text; one.append(text);
      if (hover === v.n) one.append(line(centre(v), { stroke: look('hover2d'), opacity: .5, 'stroke-width': px, 'stroke-linejoin': 'round' }));
      kids.push(one);
    }
    ctx.replaceChanged(g, ...kids);
  }

  // ---------- the pointer ----------
  // the number of the vessel under the pointer, within its rims and a little beyond; null over none
  /**
   * @param {WidthsAt} at
   * @param {MouseEvent} e
   * @returns {number | null}
   */
  function under({ m, box }, e) {
    if (!m || !box) return null;
    k = ctx.pxPerUm(m);
    const [ix, iy] = ctx.toImage(e);
    let best = /** @type {number | null} */ (null), bd = Infinity;
    for (const v of list(m, box)) {
      const reach = widest(v) * k + onScreen(PICK_PX);
      v.path.forEach((p) => { const [x, y] = toPx(p.x, p.y), d = Math.hypot(x - ix, y - iy); if (d < reach && d < bd) { bd = d; best = v.n; } });
    }
    return best;
  }
  return {
    draw, under,
    // where each vessel's rims and label are, in the image's pixels
    /** @param {WidthsAt} at */
    inspect({ m, box, bare }) {
      if (!box || !m) return null;
      k = ctx.pxPerUm(m);
      return { box, marks: !bare, selected: null,
        vessels: list(m, box).map((v) => {
          const s = shape(m, v), l = rims(v, s), t = label(v, s);
          return { n: v.n, mid: { x: v.path[v.path.length >> 1].x, y: v.path[v.path.length >> 1].y }, kind: s.kind, label: t.text, um: s.um,
            rims: l && l.map((q) => q[q.length >> 1]) };
        }) };
    },
  };
}
