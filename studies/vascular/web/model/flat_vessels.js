// The vessel model over the stack seen flat, as elements of a drawing in text (req/vascular/truth/widths): each vessel
// with its width as two rims and written in µm, traced along its line while the pointer is on it. In the image's pixels, but
// for what keeps its size on the screen. svg and said write an element and its words.
import * as Mo from './model.js';
import { samples, visible } from './drawing.js';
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
// how far beyond its rims the pointer is still on a vessel, and how strongly its line is traced then
const REACH_PX = 8, TRACED = .5;
const LOOK = Object.freeze({ set: 'widths-set', cannot: 'widths-cannot', estimate: 'widths-estimate', none: 'widths-estimate' });
const FIXED = Object.freeze({ 'vector-effect': 'non-scaling-stroke' });

// the vessel an element's name says it is, by the id of its first segment; null for another
/** @param {string} name @returns {number | null} */
export const vesselOf = (name) => { const [, id] = /^e(-?\d+)$/.exec(name) ?? []; return id === undefined ? null : +id; };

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

const inside = (/** @type {{ x: number, y: number }} */ { x, y }, /** @type {How["within"]} */ b) => !b || (x >= b.x0 && x <= b.x1 && y >= b.y0 && y <= b.y1);
// the vessels that show any of their length in an area alone in view, so what is drawn there is no more on a larger model
/** @param {Model} m @param {How["within"]} [within] */
const shownIn = (m, within) => Mo.edges(m).filter((e) => visible(m.segments[e.segments[0]]) && (!within || e.segments.some((i) => samples(m, i).some((p) => inside(p, within)))));

/** @param {{ svg: typeof svg, said: typeof said }} write */
export function flatVessels({ svg, said }) {
  /** @typedef {{ from: readonly unknown[], item: Item }} Kept */
  // a layer's drawings one after another: the elements of one, those made from the same things the very ones made last
  function pen() {
    let kept = /** @type {Map<string, Kept>} */ (new Map()), now = /** @type {typeof kept} */ (new Map());
    return { drawn() { kept = now; now = new Map(); return [...kept.values()].map((k) => k.item); }, add(/** @type {string} */ id, /** @type {readonly unknown[]} */ from, /** @type {() => string} */ draw) {
      const had = kept.get(id);
      now.set(id, had && had.from.length === from.length && from.every((v, k) => Object.is(v, had.from[k])) ? had : { from, item: { id, svg: draw() } });
    } };
  }
  const [rimmed, along] = [pen(), pen()];
  const round = (/** @type {number} */ v) => +v.toFixed(2);
  // um: µm one of the image's pixels covers
  /** @param {number} um @param {readonly Place[]} line */
  const points = (um, line) => line.map((p) => `${round(p.x / um)},${round(p.y / um)}`).join(' ');
  /** @param {number} um @param {{ x: number, y: number }} p */
  const spot = (um, p) => `${round(p.x / um)} ${round(p.y / um)}`;

  /** @param {Model} m @param {Edge} e @param {readonly CurvePoint[]} path @param {How} how @param {number} n */
  function vessel(m, e, path, { look, um = m.um_per_px, pointed }, n) {
    const { kind, whole, text, widest } = widthsAlong(m, e, path), colour = look(LOOK[kind]), out = /** @type {string[]} */ ([]);
    const len = [0]; for (let j = 1; j < path.length; j++) len.push(len[j - 1] + Math.hypot(path[j].x - path[j - 1].x, path[j].y - path[j - 1].y));
    const inner = path.map((_, j) => j).filter((j) => len[j] >= END_UM && len[j] <= /** @type {number} */ (len.at(-1)) - END_UM);
    if (whole && inner.length > 1) for (const side of [-1, 1]) {
      const rim = inner.map((j) => { const [x, y] = across(path, j), r = side * /** @type {number} */ (path[j].r); return { x: path[j].x + x * r, y: path[j].y + y * r, z: 0 }; });
      out.push(svg('polyline', { points: points(um, rim), stroke: colour, 'stroke-width': RIM_PX, 'stroke-linejoin': 'round', 'stroke-dasharray': kind === 'cannot' ? '2 3' : null, ...FIXED }));
    }
    if (kind === 'none') out.push(svg('polyline', { points: points(um, path), stroke: colour, 'stroke-width': 1, ...FIXED }));
    const j = path.length >> 1, [x, y] = across(path, j), dir = y <= 0 ? 1 : -1, wide = Math.round(text.length * LETTER_PX + 8), [left, top] = [x, y].map((v) => round(v * dir * BESIDE_PX));
    const words = svg('text', { fill: colour, stroke: 'none', 'font-size': 11, 'text-anchor': 'middle', 'dominant-baseline': 'middle', x: left, y: top + 1 }, said(text));
    out.push(svg('g', { 'data-fixed': spot(um, { x: path[j].x + x * widest * dir, y: path[j].y + y * widest * dir }) },
      [svg('rect', { x: left - wide / 2, y: top - LABEL_PX / 2, width: wide, height: LABEL_PX, fill: 'rgba(0,0,0,.65)', stroke: kind === 'set' ? colour : 'none' }), words]));
    if (pointed === n) out.push(svg('polyline', { points: points(um, path), stroke: look('hover2d'), opacity: TRACED, 'stroke-width': 1, 'stroke-linejoin': 'round', ...FIXED }));
    return svg('g', { 'data-id': `e${n}`, fill: 'none', 'pointer-events': 'none' }, out);
  }

  return {
    // each vessel with its widths, where they show
    /** @param {Model} m @param {How} how @returns {Item[]} */
    widths(m, how) {
      const looks = Object.values(LOOK).map(how.look);
      if (how.widths) for (const e of shownIn(m, how.within)) {
        const n = /** @type {number} */ (m.segments[e.segments[0]].id), lines = e.segments.map((i) => samples(m, i));
        rimmed.add(`e${n}`, [...lines, ...Mo.widthPoints(m, e.segments).map((id) => Mo.widthAt(m, id)), ...looks, how.um, how.pointed === n], () => vessel(m, e, pathOf(m, e), how, n));
      }
      return rimmed.drawn();
    },
    // where the pointer is on a vessel: its line, clear, as wide as it is and a little more
    /** @param {Model} m @param {How} how @returns {Item[]} */
    vessels(m, { um = m.um_per_px, within }) {
      for (const e of shownIn(m, within)) {
        const id = `e${m.segments[e.segments[0]].id}`;
        along.add(id, [...e.segments.map((i) => samples(m, i)), um], () => {
          const path = pathOf(m, e), line = { points: points(um, path), 'pointer-events': 'stroke', 'stroke-linecap': 'round', 'stroke-linejoin': 'round' };
          return svg('g', { 'data-id': id, opacity: 0, fill: 'none', stroke: '#ffffff' }, [svg('polyline', { ...line, 'stroke-width': round(2 * widthsAlong(m, e, path).widest / um) }), svg('polyline', { ...line, 'stroke-width': 2 * REACH_PX, ...FIXED })]);
        });
      }
      return along.drawn();
    },
  };
}
