// The vessel model over the stack seen flat, as elements of a drawing in text (req/vascular/truth/widths): each vessel
// with its width as two rims and written in µm, each of its segments a line a click finds, its points to drag, the rims of
// the vessel whose width is asked, and the line being drawn. In the image's pixels, but for what keeps its size on the
// screen. svg and said write an element and its words.
import * as Mo from './model.js';
import { DRAWING_DASH, UNVERIFIED, dashesOf, samples, visible } from './drawing.js';
import { rimsOf } from './rims.js';
import { umText } from './widths.js';
/** @import { said, svg } from "../../../../web/sandbox/inside/drawings.js" */
/** @import { CurvePoint, Edge, Model, Place } from "./model.js" */
/** @import { How } from "./vessel_gltf.js" */

/** @typedef {{ readonly id: string, readonly svg: string }} Item */
/** @typedef {'set' | 'cannot' | 'estimate' | 'none'} Kind */

// a rim is this wide, and stops this short of each end, where a vessel meets a junction or fades into a tip
const RIM_PX = 2, END_UM = 2;
// a label's height, how wide one of its letters is and how far beyond the rim its middle stands, in screen pixels
const LABEL_PX = 16, LETTER_PX = 6.6, BESIDE_PX = 13;
// how wide a line's place for a click is
const REACH_PX = 6;
const LOOK = Object.freeze({ set: 'widths-set', cannot: 'widths-cannot', estimate: 'widths-estimate', none: 'widths-estimate' });
const FIXED = Object.freeze({ 'vector-effect': 'non-scaling-stroke' });

// a vessel's widths: set where a person said one at any of its points, cannot where they could tell at none, else the
// estimate, or none; its narrowest and widest; and whether every place along it has one
/** @param {Model} m @param {Edge} e @param {readonly CurvePoint[]} path */
export function widthsAlong(m, e, path) {
  const said = Mo.widthPoints(m, e.segments).map((id) => Mo.widthAt(m, id)), ds = path.flatMap((p) => (Number.isFinite(p.r) ? [2 * /** @type {number} */ (p.r)] : []));
  const range = ds.length ? [Math.min(...ds), Math.max(...ds)] : null;
  /** @type {Kind} */
  const kind = said.some(Mo.measured) ? 'set' : said.length && said.every((w) => w?.how === 'unclear') ? 'cannot' : range ? 'estimate' : 'none';
  return { kind, whole: ds.length === path.length && !!range, text: !range ? '?' : range[1] - range[0] < .005 ? umText(range[0]) : `${range[0].toFixed(2)}–${umText(range[1])}`, widest: (range?.[1] ?? 0) / 2 };
}
// the line across at point k of a path
/** @param {readonly Place[]} path @param {number} k */
const across = (path, k) => { const a = path[Math.max(k - 1, 0)], b = path[Math.min(k + 1, path.length - 1)], L = Math.hypot(b.x - a.x, b.y - a.y) || 1; return [-(b.y - a.y) / L, (b.x - a.x) / L]; };
// a vessel's whole line, end to end
/** @param {Model} m @param {Edge} e */
const pathOf = (m, e) => e.segments.flatMap((i, j) => { const l = samples(m, i); return (m.segments[i].a === e.ids[j] ? l : [...l].reverse()).slice(j ? 1 : 0); });

/** @param {{ svg: typeof svg, said: typeof said }} write */
export function flatVessels({ svg, said }) {
  /** @typedef {{ from: readonly unknown[], item: Item }} Kept */
  /** @type {Map<string, Kept>} */
  let kept = new Map();
  // the elements of one drawing, those made from the same things the very ones made last
  function pen() {
    const now = /** @type {typeof kept} */ (new Map());
    return { now, add(/** @type {string} */ id, /** @type {readonly unknown[]} */ from, /** @type {() => string} */ draw) {
      const had = kept.get(id);
      now.set(id, had && had.from.length === from.length && from.every((v, k) => Object.is(v, had.from[k])) ? had : { from, item: { id, svg: draw() } });
    } };
  }
  const round = (/** @type {number} */ v) => +v.toFixed(2);
  /** @param {Model} m @param {readonly Place[]} line */
  const points = (m, line) => line.map((p) => `${round(p.x / m.um_per_px)},${round(p.y / m.um_per_px)}`).join(' ');
  /** @param {Model} m @param {{ x: number, y: number }} p */
  const spot = (m, p) => `${round(p.x / m.um_per_px)} ${round(p.y / m.um_per_px)}`;

  /** @param {Model} m @param {Edge} e @param {readonly CurvePoint[]} path @param {How} how @param {number} n */
  function vessel(m, e, path, { look, perScreen = 1 }, n) {
    const { kind, whole, text, widest } = widthsAlong(m, e, path), colour = look(LOOK[kind]), out = /** @type {string[]} */ ([]);
    const len = [0]; for (let j = 1; j < path.length; j++) len.push(len[j - 1] + Math.hypot(path[j].x - path[j - 1].x, path[j].y - path[j - 1].y));
    const inner = path.map((_, j) => j).filter((j) => len[j] >= END_UM && len[j] <= /** @type {number} */ (len.at(-1)) - END_UM);
    if (whole && inner.length > 1) for (const side of [-1, 1]) {
      const rim = inner.map((j) => { const [x, y] = across(path, j), r = side * /** @type {number} */ (path[j].r); return { x: path[j].x + x * r, y: path[j].y + y * r, z: 0 }; });
      out.push(svg('polyline', { points: points(m, rim), stroke: colour, 'stroke-width': RIM_PX, 'stroke-linejoin': 'round', 'stroke-dasharray': kind === 'cannot' ? '2 3' : null, ...FIXED }));
    }
    if (kind === 'none') out.push(svg('polyline', { points: points(m, path), stroke: colour, 'stroke-width': 1, ...FIXED }));
    const j = path.length >> 1, [x, y] = across(path, j), dir = y <= 0 ? 1 : -1, wide = Math.round(text.length * LETTER_PX + 8), far = widest + BESIDE_PX * perScreen * m.um_per_px;
    const words = svg('text', { fill: colour, stroke: 'none', 'font-size': 11, 'text-anchor': 'middle', 'dominant-baseline': 'middle', y: 1 }, said(text));
    out.push(svg('g', { 'data-fixed': spot(m, { x: path[j].x + x * far * dir, y: path[j].y + y * far * dir }) },
      [svg('rect', { x: -wide / 2, y: -LABEL_PX / 2, width: wide, height: LABEL_PX, fill: 'rgba(0,0,0,.65)', stroke: kind === 'set' ? colour : 'none' }), words]));
    return svg('g', { 'data-id': `e${n}`, fill: 'none', 'pointer-events': 'none' }, out);
  }

  return {
    // the vessels, each with its widths where they show, and over them a line to click for each segment, seen only while the
    // model is edited
    /** @param {Model} m @param {How} how @returns {Item[]} */
    vessels(m, how) {
      const { look, widths, editing, task, moving = null, perScreen = 1 } = how, { now, add } = pen(), es = Mo.edges(m).filter((e) => visible(m.segments[e.segments[0]]));
      const looks = Object.values(LOOK).map(look);
      if (widths) for (const e of es) {
        const n = /** @type {number} */ (m.segments[e.segments[0]].id), lines = e.segments.map((i) => samples(m, i));
        add(`e${n}`, [...lines, ...Mo.widthPoints(m, e.segments).map((id) => Mo.widthAt(m, id)), ...looks, perScreen], () => vessel(m, e, pathOf(m, e), how, n));
      }
      for (const e of es) for (const i of e.segments) {
        const s = m.segments[i], line = samples(m, i), open = editing && Mo.unanswered(s), colour = look(open ? UNVERIFIED : 'lines');
        const dash = open && task?.has(i) ? dashesOf(s.probability).join(' ') : '', passed = moving !== null && (s.a === moving || s.b === moving);
        add(`s${s.id}`, [line, editing, colour, dash, passed], () => svg('g', { 'data-id': `s${s.id}`, fill: 'none', 'pointer-events': passed ? 'none' : null }, [
          svg('polyline', { points: points(m, line), stroke: colour, 'stroke-opacity': 0, 'stroke-width': REACH_PX, 'pointer-events': passed ? 'none' : 'stroke', ...FIXED }),
          ...(editing ? [svg('polyline', { points: points(m, line), stroke: colour, 'stroke-width': 1, 'stroke-dasharray': dash || null, 'pointer-events': 'none', ...FIXED })] : [])]));
      }
      kept = now;
      return [...now.values()].map((k) => k.item);
    },
    // the points to drag, where they are handles, and the line being drawn
    /** @param {Model} m @param {How} how @returns {Item[]} */
    points(m, { look, handles, band }) {
      const out = /** @type {Item[]} */ ([]), meet = Mo.degrees(m, visible);
      if (handles) for (const n of m.nodes.values()) {
        const d = meet.get(n.id) || 0, id = `p${n.id}`;
        if (d) out.push({ id, svg: svg('g', { 'data-id': id, 'data-fixed': spot(m, n) }, svg('circle', { r: d >= 3 ? 4 : 3, fill: d >= 3 ? 'none' : look('lines'), stroke: look(d >= 3 ? 'junctions' : 'lines'), 'stroke-width': 1.2, 'pointer-events': 'all' })) });
      }
      if (band) out.push({ id: 'drawing', svg: svg('polyline', { 'data-id': 'drawing', points: points(m, band), fill: 'none', stroke: look('drawing'), 'stroke-width': 1.5, 'stroke-dasharray': DRAWING_DASH.join(' '), 'pointer-events': 'none', ...FIXED }) });
      return out;
    },
    /** @param {Model} m @param {How} how @returns {Item[]} */
    rims(m, { look, item }) {
      const { lines, dots } = rimsOf(m, item ?? null), mark = look('mark');
      return [...lines.map((l, k) => ({ id: `rim${k}`, svg: svg('polyline', { 'data-id': `rim${k}`, points: points(m, l), fill: 'none', stroke: mark, 'stroke-width': 1.5, 'pointer-events': 'none', ...FIXED }) })),
        ...dots.map(({ name, at, chosen }) => ({ id: name, svg: svg('g', { 'data-id': name, 'data-fixed': spot(m, at) }, svg('circle', { r: 4, fill: chosen ? mark : 'rgba(0,0,0,.7)', stroke: mark, 'stroke-width': 1.5, 'pointer-events': 'all' })) }))];
    },
  };
}
