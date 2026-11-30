// The widths view (req/vascular/truth/widths): a box of the stack in its own pixels, every slice flattened, grey, from
// straight above, each vessel's width drawn as two rims through its points' widths and written in µm, or the grey
// picture alone. In an area's widths step a click selects a vessel, and the person's word on it is a step narrower or
// wider at each of its points or the estimate put back.
import * as Mo from './model.js';

// magenta: the algorithm's estimate, a colour the grey picture never carries; amber: set by the person; grey dotted:
// it cannot be told
const ESTIMATE = '#ff4fd8', SET = '#ffb020', CANNOT = '#a8a8a8';
const RIM_PX = 2;
// the rims stop this short of each end, where a vessel meets a junction or fades into a tip
const END_UM = 2;
// a step, and how near the pointer must be to a vessel's line, beyond its rims, to pick it
const STEP_UM = .25, PICK_PX = 8;
// how many samples along each segment of a vessel's curve
const SAMPLES = 8;
// the grey picture runs from this share of the area's pixels to this one
const LO_Q = .01, HI_Q = .997;

// a width as the step and the box write it: to the hundredth, a whole tenth with one place
export const umText = (um) => `${um.toFixed(2).replace(/0$/, '')} µm`;

// ctx: {V, model(), act(action): the model, or null when nothing changed, ids(segs): their ids, canvas, plane(x, y): [sx, sy] screen at the stack's middle depth, msg(text), chose(): a
// vessel selected, selecting(): a click selects}
export function widthsLook(ctx) {
  const { V } = ctx;
  // box: the part of the stack, kept while shown or while the step is on it; shown: drawn now; chosen: the selected
  // vessel's number
  let box = null, shown = false, bare = false, hover = null, chosen = null, picture = null, vessels = null;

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
  // tell none, else the estimate), its narrowest and widest diameter in µm, and whether its rims can be drawn
  function shape(v) {
    const m = ctx.model(), said = v.points.map((id) => Mo.widthAt(m, id)), rs = v.path.map((p) => p.r);
    const whole = rs.every(Number.isFinite), ds = rs.filter(Number.isFinite).map((r) => 2 * r);
    const range = ds.length ? [Math.min(...ds), Math.max(...ds)] : null;
    const kind = said.some(Mo.measured) ? 'set' : said.length && said.every((w) => w && ['cannot', 'unclear'].includes(w.how)) ? 'cannot' : range ? 'estimate' : 'none';
    return { kind, um: range && ds.reduce((a, b) => a + b) / ds.length, range, rims: whole && !!range };
  }
  // the line's direction and its normal at point k of a vessel, in µm
  function frame(path, k) {
    const a = path[Math.max(k - 1, 0)], b = path[Math.min(k + 1, path.length - 1)], L = Math.hypot(b.x - a.x, b.y - a.y) || 1;
    return { t: [(b.x - a.x) / L, (b.y - a.y) / L], n: [-(b.y - a.y) / L, (b.x - a.x) / L] };
  }
  const widest = (v) => Math.max(0, ...v.path.map((p) => p.r).filter(Number.isFinite));

  // ---------- µm and the screen, from straight above ----------
  function rect() { const [X0, Y0] = ctx.plane(box.x0, box.y0), [X1, Y1] = ctx.plane(box.x1, box.y1); return [X0, Y0, X1, Y1]; }
  const toScreen = (r, x, y) => [r[0] + (x - box.x0) / (box.x1 - box.x0) * (r[2] - r[0]), r[1] + (y - box.y0) / (box.y1 - box.y0) * (r[3] - r[1])];
  const pxPerUm = (r) => (r[2] - r[0]) / (box.x1 - box.x0);
  const at = (e) => { const b = ctx.canvas.getBoundingClientRect(); return [e.clientX - b.left, e.clientY - b.top]; };

  // the stack's own pixels per µm, each way
  function scale(P) { const m = ctx.model(); return [P.X / (m.size_px[0] * m.um_per_px), P.Y / (m.size_px[1] * m.um_per_px)]; }
  // the area flattened through every slice at the stack's own pixels, grey, kept until the area or the stack changes
  function flattened() {
    const P = V.pixels();
    if (!P) return null;
    if (picture?.data === P.data && picture.box === box) return picture;
    const [sx, sy] = scale(P), x0 = Math.max(0, Math.floor(box.x0 * sx)), y0 = Math.max(0, Math.floor(box.y0 * sy));
    const x1 = Math.min(P.X, Math.ceil(box.x1 * sx)), y1 = Math.min(P.Y, Math.ceil(box.y1 * sy)), w = x1 - x0, h = y1 - y0, n = P.X * P.Y;
    const top = new Uint8Array(w * h);
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      let mv = 0; const o = (y0 + y) * P.X + x0 + x;
      for (let z = 0; z < P.Z; z++) { const v = P.data[z * n + o]; if (v > mv) mv = v; }
      top[y * w + x] = mv;
    }
    const cv = document.createElement('canvas'); cv.width = w; cv.height = h;
    grey(cv, top);
    picture = { data: P.data, box, cv, um: [x0 / sx, y0 / sy, x1 / sx, y1 / sy] };
    return picture;
  }
  // values onto a canvas in grey, stretched from their low to their high quantile
  function grey(cv, vals) {
    const hist = new Uint32Array(256); for (const v of vals) hist[v]++;
    const q = (f) => { let s = 0; for (let i = 0; i < 256; i++) { s += hist[i]; if (s >= f * vals.length) return i; } return 255; };
    const lo = q(LO_Q), hi = Math.max(q(HI_Q), lo + 1), c = cv.getContext('2d'), img = c.createImageData(cv.width, cv.height), d = img.data;
    for (let i = 0; i < vals.length; i++) { const g = Math.round(Math.min(Math.max((vals[i] - lo) / (hi - lo), 0), 1) * 255); d[4 * i] = d[4 * i + 1] = d[4 * i + 2] = g; d[4 * i + 3] = 255; }
    c.putImageData(img, 0, 0);
  }

  // ---------- drawing ----------
  // a vessel's rims on screen: each a line its offset out from the vessel's, stopping short of its ends
  function rims(v, s, r) {
    if (!s.rims) return null;
    const len = [0]; for (let k = 1; k < v.path.length; k++) len.push(len[k - 1] + Math.hypot(v.path[k].x - v.path[k - 1].x, v.path[k].y - v.path[k - 1].y));
    const L = len.at(-1), keep = v.path.map((_, k) => k).filter((k) => len[k] >= END_UM && len[k] <= L - END_UM);
    if (keep.length < 2) return null;
    return [-1, 1].map((side) => keep.map((k) => { const p = v.path[k], { n } = frame(v.path, k); return toScreen(r, p.x + n[0] * side * p.r, p.y + n[1] * side * p.r); }));
  }
  // a width as written beside a vessel: one, or its narrowest to its widest
  const rangeText = (s) => (!s.range ? '?' : s.range[1] - s.range[0] < .005 ? umText(s.range[0]) : `${s.range[0].toFixed(2)}–${umText(s.range[1])}`);
  function label(v, s, r) {
    const k = v.path.length >> 1, p = v.path[k], { n } = frame(v.path, k), out = widest(v) * pxPerUm(r) + 13;
    const [x, y] = toScreen(r, p.x, p.y), dir = n[1] <= 0 ? 1 : -1;
    return { text: rangeText(s), at: [x + n[0] * out * dir, y + n[1] * out * dir] };
  }
  function draw(c) {
    const W = ctx.canvas.clientWidth, H = ctx.canvas.clientHeight, r = rect();
    c.fillStyle = '#000'; c.fillRect(0, 0, W, H);
    const pic = flattened();
    if (pic) {
      c.imageSmoothingEnabled = false;
      const [a, b] = toScreen(r, pic.um[0], pic.um[1]), [d, e] = toScreen(r, pic.um[2], pic.um[3]);
      c.drawImage(pic.cv, a, b, d - a, e - b);
    }
    if (bare) return;
    c.lineCap = 'butt'; c.lineJoin = 'round';
    for (const v of list()) {
      const s = shape(v), lines = rims(v, s, r), colour = { set: SET, cannot: CANNOT, estimate: ESTIMATE, none: ESTIMATE }[s.kind];
      if (lines) {
        c.strokeStyle = colour; c.lineWidth = RIM_PX; c.setLineDash(s.kind === 'cannot' ? [2, 3] : []);
        for (const l of lines) { c.beginPath(); l.forEach(([x, y], k) => (k ? c.lineTo(x, y) : c.moveTo(x, y))); c.stroke(); }
        c.setLineDash([]);
      }
      if (s.kind === 'none') {
        // a vessel the person drew with no width: its line alone
        c.strokeStyle = ESTIMATE; c.lineWidth = 1; c.beginPath(); v.path.forEach((p, k) => { const [x, y] = toScreen(r, p.x, p.y); k ? c.lineTo(x, y) : c.moveTo(x, y); }); c.stroke();
      }
      const t = label(v, s, r);
      c.font = '11px "IBM Plex Mono", monospace'; c.textAlign = 'center'; c.textBaseline = 'middle';
      const tw = c.measureText(t.text).width + 8;
      c.fillStyle = 'rgba(0,0,0,.65)'; c.fillRect(t.at[0] - tw / 2, t.at[1] - 8, tw, 16);
      if (s.kind === 'set') { c.strokeStyle = SET; c.lineWidth = 1; c.strokeRect(t.at[0] - tw / 2 + .5, t.at[1] - 7.5, tw - 1, 15); }
      c.fillStyle = colour; c.fillText(t.text, t.at[0], t.at[1] + 1);
      if (chosen === v.n || hover?.v.n === v.n) {
        c.globalAlpha = chosen === v.n ? .9 : .5; c.strokeStyle = '#fff'; c.lineWidth = chosen === v.n ? 2 : 1;
        c.beginPath(); v.path.forEach((p, k) => { const [x, y] = toScreen(r, p.x, p.y); k ? c.lineTo(x, y) : c.moveTo(x, y); }); c.stroke(); c.globalAlpha = 1;
      }
    }
    c.textAlign = 'start'; c.textBaseline = 'alphabetic';
  }

  // ---------- the person's word ----------
  // the vessel under a place on screen, within its rims and a little beyond: {v, k}, k its nearest point
  function under(sx, sy) {
    const r = rect(), k = pxPerUm(r);
    let best = null, bd = Infinity;
    for (const v of list()) {
      const reach = widest(v) * k + PICK_PX;
      v.path.forEach((p, j) => { const [x, y] = toScreen(r, p.x, p.y), d = Math.hypot(x - sx, y - sy); if (d < reach && d < bd) { bd = d; best = { v, k: j }; } });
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
    hover = under(...at(e));
    V.redraw();
  }
  // a click on a vessel selects it; it sets nothing, and a drag is the view's
  function click(e) {
    if (e.button !== 0 || !ctx.selecting()) return;
    const h = under(...at(e));
    if (h && chosen !== h.v.n) { chosen = h.v.n; ctx.chose(); }
    V.redraw();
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
      hover = null; V.redraw();
    },
    // drawn or not, and with its rims or as the grey picture alone; the caller turns the view
    display(on, alone = false) { shown = !!on && !!box; bare = alone; if (!shown) hover = null; V.redraw(); },
    // the selected vessel: its number, segments, width in µm and what that width is
    selected() { const v = box && selected(); if (!v) return null; const s = shape(v); return { n: v.n, segs: v.segs, um: s.um, kind: s.kind, drawn: v.drawn }; },
    draw, click, move, nudge, reset,
    leave() { if (hover) { hover = null; V.redraw(); } },
    inspect() {
      if (!box || !shown) return null;
      const r = rect();
      return { rect: r, box, image: !!flattened(), marks: !bare, selected: chosen,
        vessels: list().map((v) => {
          const s = shape(v), l = rims(v, s, r), t = label(v, s, r);
          return { n: v.n, mid: { x: v.path[v.path.length >> 1].x, y: v.path[v.path.length >> 1].y }, kind: s.kind, label: t.text, um: s.um,
            rims: l && l.map((q) => q[q.length >> 1]), span: l && [Math.min(...l[0].map((q) => q[0])), Math.max(...l[0].map((q) => q[0]))] };
        }) };
    },
  };
}
