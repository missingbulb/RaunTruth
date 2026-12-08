// The widths view (req/vascular/truth/widths): a layer of the 2D viewer, over the stack's flattened planes, each vessel of
// a box of the stack drawn with its width as two rims through its points' widths and written in µm, or nothing. In an
// area's widths step a click selects a vessel, and the person's word on it is a step narrower or wider at each of its
// points or the estimate put back.
import * as Mo from '../model/model.js';

// magenta: the algorithm's estimate, apart from the channels' red and blue; amber: set by the person; grey dotted: it cannot
// be told
const ESTIMATE = '#ff4fd8', SET = '#ffb020', CANNOT = '#a8a8a8';
const RIM_PX = 2;
// the rims stop this short of each end, where a vessel meets a junction or fades into a tip
const END_UM = 2;
// a step, and how near the pointer must be to a vessel's line, beyond its rims, to pick it
const STEP_UM = .25, PICK_PX = 8;
// how many samples along each segment of a vessel's curve
const SAMPLES = 8;

// a width as the step and the box write it: to the hundredth, a whole tenth with one place
export const umText = (um) => `${um.toFixed(2).replace(/0$/, '')} µm`;

// ctx: {model(), act(action): the model, or null when nothing changed, layer(make): the 2D viewer's group it draws in, made
// when asked to, else null until it is, el(tag, attrs): an SVG element, pxPerUm(): the image's pixels per µm of the model,
// zoom(): screen pixels per image pixel,
// toImage(event): [x, y] in the image's pixels, msg(text), chose(): a vessel selected, selecting(): a click selects}
export function widthsLook(ctx) {
  // box: the part of the stack, kept while shown or while the step is on it; shown: drawn now; chosen: the selected
  // vessel's number
  let box = null, shown = false, bare = false, hover = null, chosen = null, vessels = null;

  // ---------- the area's vessels, each with the widths of its points ----------
  function list() {
    const m = ctx.model();
    if (vessels?.m === m && vessels.box === box) return vessels.list;
    const out = [];
    Mo.edges(m).forEach((e, k) => {
      if (!Mo.live(e)) return;
      const path = e.segments.flatMap((i, j) => { const p = Mo.sampleSegment(m, i, SAMPLES); return (m.segments[i].a === e.ids[j] ? p : p.reverse()).slice(j ? 1 : 0); });
      if (!path.some((p) => p.x >= box.x0 && p.x <= box.x1 && p.y >= box.y0 && p.y <= box.y1)) return;
      out.push({ n: k + 1, segs: e.segments, path, points: Mo.widthPoints(m, e.segments), drawn: !e.proposed });
    });
    vessels = { m, box, list: out };
    return out;
  }
  // what is drawn of a vessel: its kind (set where a person said a width at any of its points, cannot where they could
  // tell at none of them, else the estimate), its narrowest and widest diameter in µm, and whether its rims can be drawn
  function shape(v) {
    const m = ctx.model(), said = v.points.map((id) => Mo.widthAt(m, id)), rs = v.path.map((p) => p.r);
    const whole = rs.every(Number.isFinite), ds = rs.filter(Number.isFinite).map((r) => 2 * r);
    const range = ds.length ? [Math.min(...ds), Math.max(...ds)] : null;
    const kind = said.some(Mo.measured) ? 'set' : said.length && said.every((w) => w?.how === 'unclear') ? 'cannot' : range ? 'estimate' : 'none';
    return { kind, um: range && ds.reduce((a, b) => a + b) / ds.length, range, rims: whole && !!range };
  }
  // the line's direction and its normal at point k of a vessel, in µm
  function frame(path, k) {
    const a = path[Math.max(k - 1, 0)], b = path[Math.min(k + 1, path.length - 1)], L = Math.hypot(b.x - a.x, b.y - a.y) || 1;
    return { t: [(b.x - a.x) / L, (b.y - a.y) / L], n: [-(b.y - a.y) / L, (b.x - a.x) / L] };
  }
  const widest = (v) => Math.max(0, ...v.path.map((p) => p.r).filter(Number.isFinite));

  // ---------- µm, the image's pixels and the screen ----------
  // a point in µm in the image's pixels, which the layer is drawn in; a screen pixel in them at the 2D viewer's zoom
  const toPx = (x, y) => { const k = pxPerUm(); return [x * k, y * k]; };
  const onScreen = (px) => px / ctx.zoom();
  const pxPerUm = () => ctx.pxPerUm();

  // ---------- drawing ----------
  // a vessel's rims: each a line its offset out from the vessel's, stopping short of its ends
  function rims(v, s) {
    if (!s.rims) return null;
    const len = [0]; for (let k = 1; k < v.path.length; k++) len.push(len[k - 1] + Math.hypot(v.path[k].x - v.path[k - 1].x, v.path[k].y - v.path[k - 1].y));
    const L = len.at(-1), keep = v.path.map((_, k) => k).filter((k) => len[k] >= END_UM && len[k] <= L - END_UM);
    if (keep.length < 2) return null;
    return [-1, 1].map((side) => keep.map((k) => { const p = v.path[k], { n } = frame(v.path, k); return toPx(p.x + n[0] * side * p.r, p.y + n[1] * side * p.r); }));
  }
  // a width as written beside a vessel: one, or its narrowest to its widest
  const rangeText = (s) => (!s.range ? '?' : s.range[1] - s.range[0] < .005 ? umText(s.range[0]) : `${s.range[0].toFixed(2)}–${umText(s.range[1])}`);
  function label(v, s) {
    const k = v.path.length >> 1, p = v.path[k], { n } = frame(v.path, k), out = widest(v) * pxPerUm() + onScreen(13);
    const [x, y] = toPx(p.x, p.y), dir = n[1] <= 0 ? 1 : -1;
    return { text: rangeText(s), at: [x + n[0] * out * dir, y + n[1] * out * dir] };
  }
  const FONT = '11px "IBM Plex Mono", monospace';
  let measure = null;
  const textWidth = (t) => { measure ??= document.createElement('canvas').getContext('2d'); measure.font = FONT; return measure.measureText(t).width; };
  const line = (pts, attrs) => ctx.el('polyline', { points: pts.map((q) => q.join(',')).join(' '), fill: 'none', ...attrs });
  const centre = (v) => v.path.map((p) => toPx(p.x, p.y));
  // the widths drawn into the 2D viewer's layer, or the layer emptied
  function draw() {
    if (!box || !shown || bare || !ctx.model()) return ctx.layer(false)?.replaceChildren();
    const g = ctx.layer(true);
    g.style.pointerEvents = 'none';
    const kids = [], px = onScreen(1);
    for (const v of list()) {
      const s = shape(v), lines = rims(v, s), colour = { set: SET, cannot: CANNOT, estimate: ESTIMATE, none: ESTIMATE }[s.kind];
      const one = ctx.el('g', { 'data-vessel': v.n, 'data-kind': s.kind });
      if (lines) for (const l of lines) one.append(line(l, { stroke: colour, 'stroke-width': RIM_PX * px, 'stroke-linejoin': 'round', ...(s.kind === 'cannot' ? { 'stroke-dasharray': `${2 * px} ${3 * px}` } : {}) }));
      // a vessel the person drew with no width: its line alone
      if (s.kind === 'none') one.append(line(centre(v), { stroke: ESTIMATE, 'stroke-width': px }));
      const t = label(v, s), tw = (textWidth(t.text) + 8) * px;
      one.append(ctx.el('rect', { x: t.at[0] - tw / 2, y: t.at[1] - 8 * px, width: tw, height: 16 * px, fill: 'rgba(0,0,0,.65)',
        ...(s.kind === 'set' ? { stroke: SET, 'stroke-width': px } : {}) }));
      const text = ctx.el('text', { x: t.at[0], y: t.at[1] + px, fill: colour, 'font-size': 11 * px, 'font-family': '"IBM Plex Mono", monospace', 'text-anchor': 'middle', 'dominant-baseline': 'middle' });
      text.textContent = t.text; one.append(text);
      if (chosen === v.n || hover?.v.n === v.n) one.append(line(centre(v), { stroke: '#fff', opacity: chosen === v.n ? .9 : .5, 'stroke-width': (chosen === v.n ? 2 : 1) * px, 'stroke-linejoin': 'round' }));
      kids.push(one);
    }
    g.replaceChildren(...kids);
  }

  // ---------- the person's word ----------
  // the vessel under a place on the image, in its pixels, within its rims and a little beyond: {v, k}, k its nearest point
  function under([ix, iy]) {
    let best = null, bd = Infinity;
    for (const v of list()) {
      const reach = widest(v) * pxPerUm() + onScreen(PICK_PX);
      v.path.forEach((p, j) => { const [x, y] = toPx(p.x, p.y), d = Math.hypot(x - ix, y - iy); if (d < reach && d < bd) { bd = d; best = { v, k: j }; } });
    }
    return best;
  }
  const selected = () => list().find((v) => v.n === chosen) ?? null;
  // the person's word on the widths at points, [id, width object or none (the estimate again)] each, one GT action; the
  // day it carries is its own
  function word(pairs, said) {
    if (!pairs.length || !ctx.act({ type: 'set-width', points: pairs.map(([point, width]) => ({ point, width })) })) return;
    if (said) ctx.msg(said);
  }
  function move(e) {
    const h = under(ctx.toImage(e));
    if (h?.v.n !== hover?.v.n) { hover = h; draw(); }
  }
  // a click on a vessel selects it; it sets nothing, and a drag is the view's
  function click(e) {
    if (e.button !== 0 || !ctx.selecting()) return;
    const h = under(ctx.toImage(e));
    if (h && chosen !== h.v.n) { chosen = h.v.n; ctx.chose(); }
    draw();
  }
  // each point of the selected vessel a step narrower (-1) or wider (1), from its width, else, where it has none, the
  // median of the area's other widths; or its estimate again
  function nudge(dir) {
    const v = selected(); if (!v) return;
    const others = list().filter((x) => x !== v).map((x) => shape(x).um).filter((u) => u > 0).sort((a, b) => a - b);
    const mid = others.length ? (others[(others.length - 1) >> 1] + others[others.length >> 1]) / 2 : null, m = ctx.model();
    word(v.points.flatMap((id) => { const r = Mo.radius(m, id), from = r != null ? 2 * r : mid; return from > 0 ? [[id, { um: Math.max(STEP_UM, from + dir * STEP_UM), how: 'nudge' }]] : []; }));
  }
  function reset() {
    const v = selected(), m = ctx.model();
    if (v) word(v.points.filter((id) => Mo.widthAt(m, id)).map((id) => [id, null]), `Vessel ${v.n}'s width is the estimate again.`);
  }

  return {
    // on: the view is drawn now
    get on() { return !!box && shown; },
    // the box (µm) it is of, or null; another box drops the selection
    setBox(b) {
      if (JSON.stringify(b) !== JSON.stringify(box)) { chosen = null; vessels = null; }
      box = b; if (!b) shown = false;
      hover = null; draw();
    },
    // drawn or not, and with its rims or nothing; the 2D viewer draws the picture under it
    display(on, alone = false) { shown = !!on && !!box; bare = alone; if (!shown) hover = null; draw(); },
    // the selected vessel: its number, segments, width in µm and what that width is
    selected() { const v = box && selected(); if (!v) return null; const s = shape(v); return { n: v.n, segs: v.segs, um: s.um, kind: s.kind, drawn: v.drawn }; },
    draw, click, move, nudge, reset,
    leave() { if (hover) { hover = null; draw(); } },
    // where each vessel's rims and label are, in the image's pixels
    inspect() {
      if (!box || !shown) return null;
      return { box, marks: !bare, selected: chosen,
        vessels: list().map((v) => {
          const s = shape(v), l = rims(v, s), t = label(v, s);
          return { n: v.n, mid: { x: v.path[v.path.length >> 1].x, y: v.path[v.path.length >> 1].y }, kind: s.kind, label: t.text, um: s.um,
            rims: l && l.map((q) => q[q.length >> 1]) };
        }) };
    },
  };
}
