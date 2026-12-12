// The NoR Finder's candidates as its page lists and draws them (req/nor/candidates/derived-not-mirrored). A run is what the
// finder answered: its candidates with their outlines and lines as Python gave them, numbered top to bottom; where the
// log's model holds other candidates, the model's own stand in for them, with no outline. Of the model, each candidate's
// verdict, the lines the tagger moved, the NoRs added and the areas checked are read from it each time, never kept
// beside it. Everything here is computed from what it is given.
import * as N from "./gt_actions.js";

// the result a candidate rejected by the tagger shows
export const BY_YOU = "rejected by you";
// an added NoR counts as found when a candidate lies within this distance of its middle: about half a NoR's length on
// the lab's slide (median 26 px)
export const MISSING_RADIUS = 12;
// a new NoR's lines before any finder has run: the lab slide's median finalist (px)
const TYPICAL = { length: 25, red_length: 10, width: 4.6 };
// each measure: its key, its label and whether it is a length, scaled by the image's pixel size
export const MEASURES = [
  ["length", "length", true], ["red_length", "red length", true], ["width", "width", true],
  ["red_over_length", "red / length", false], ["length_over_width", "length / width", false],
];

// one result per input object, kept while the object lives
const per = (fn) => {
  const kept = new WeakMap();
  return (o) => {
    if (o == null) return fn(o);
    if (!kept.has(o)) kept.set(o, fn(o));
    return kept.get(o);
  };
};

export const fmt = (v, d = 2) => (v == null || !isFinite(v) ? "–" : Number(v).toFixed(d));
export const dist = ([[a, b], [c, d]]) => Math.hypot(c - a, d - b);
export function stats(xs) {
  const v = xs.filter((x) => x != null && isFinite(x)).sort((a, b) => a - b), n = v.length;
  if (!n) return { n };
  const mean = v.reduce((a, b) => a + b, 0) / n, sd = Math.sqrt(v.reduce((a, b) => a + (b - mean) ** 2, 0) / Math.max(n - 1, 1));
  const med = n % 2 ? v[(n - 1) / 2] : (v[n / 2 - 1] + v[n / 2]) / 2;
  return { n, mean, sd, med, min: v[0], max: v[n - 1], v };
}

// Pixel-edge outlines of one segment value inside a candidate's block, as SVG path data in image coordinates.
export function outline(c, blk, val) {
  const { h, w, x0, y0 } = c; let d = "";
  const at = (y, x) => (y >= 0 && y < h && x >= 0 && x < w ? blk[y * w + x] : 0);
  const isv = val === 2 ? (v) => v === 2 || v === 3 : (v) => v === val;
  for (let y = 0; y <= h; y++) { // horizontal edges between rows y-1 and y
    let run = -1;
    for (let x = 0; x <= w; x++) {
      const e = x < w && isv(at(y - 1, x)) !== isv(at(y, x));
      if (e && run < 0) run = x;
      if (!e && run >= 0) { d += `M${x0 + run} ${y0 + y}h${x - run}`; run = -1; }
    }
  }
  for (let x = 0; x <= w; x++) { // vertical edges between columns x-1 and x
    let run = -1;
    for (let y = 0; y <= h; y++) {
      const e = y < h && isv(at(y, x - 1)) !== isv(at(y, x));
      if (e && run < 0) run = y;
      if (!e && run >= 0) { d += `M${x0 + x} ${y0 + run}v${y - run}`; run = -1; }
    }
  }
  return d;
}

// ---------- a run ----------
// {meta, seg, cands (by the finder's index), order (the NoRs, top to bottom), numbers (index -> number)}, each
// candidate {i, id, cx, cy, bb, x0, y0, h, w, blk, lines?, m?}
const frozen = (run) => {
  for (const c of run.cands) if (c) Object.freeze(c);
  Object.freeze(run.cands); Object.freeze(run.order);
  return Object.freeze(run);
};
// The finder's answer: meta {finder, cands: [{i, off, h, w, x0, y0, cx, cy, fail, lines?, m?, …}]} and seg, the bytes
// of every candidate's block. The NoRs are the candidates it passes, one number each for as long as this run lasts, top
// to bottom, and an id each, c1, c2, … in the finder's order, as the log records them.
export function detected(meta, seg) {
  const cands = meta.cands.map((c) => {
    const blk = seg.subarray(c.off, c.off + c.h * c.w);
    let ty0 = c.h, tx0 = c.w, ty1 = -1, tx1 = -1;
    for (let y = 0; y < c.h; y++) for (let x = 0; x < c.w; x++) if (blk[y * c.w + x]) {
      if (y < ty0) ty0 = y; if (y > ty1) ty1 = y; if (x < tx0) tx0 = x; if (x > tx1) tx1 = x;
    }
    return { ...c, blk, bb: [c.x0 + tx0, c.y0 + ty0, c.x0 + tx1 + 1, c.y0 + ty1 + 1] };
  });
  const order = cands.filter((c) => c.bb[2] > c.bb[0] && c.fail === null).sort((a, b) => a.cy - b.cy || a.cx - b.cx);
  const ids = new Map([...order].sort((a, b) => a.i - b.i).map((c, k) => [c.i, `c${k + 1}`]));
  for (const c of order) cands[c.i] = { ...c, id: ids.get(c.i) };
  return frozen({ meta, seg, cands, order: order.map((c) => cands[c.i]), numbers: new Map(order.map((c, k) => [c.i, k + 1])) });
}
// the model's candidates as the page's, with no outline: its masks are not in the log (the run's output holds none)
export function adopted(m) {
  const all = [...m.cands, ...m.deleted], cands = [];
  for (const c of all) cands[c.i] = { i: c.i, id: c.id, cx: c.x, cy: c.y, bb: c.bb, x0: 0, y0: 0, h: 0, w: 0, blk: [], ...(c.lines ? { lines: c.lines, m: c.m } : {}) };
  return frozen({ meta: { finder: m.meta.finder, drafted: true }, seg: null, cands,
    order: [...all].sort((a, b) => a.n - b.n).map((c) => cands[c.i]), numbers: new Map(all.map((c) => [c.i, c.n])) });
}
// whether the run's candidates are those the model holds; with no run, whether the model holds none
export const aligned = (m, run) => N.holds(m, (run?.order ?? []).map((c) => ({ i: c.i, id: c.id, x: c.cx, y: c.cy })));
// the action of a verdict on a candidate: "approve", "reject" (taken out of the candidates that remain) or null (none)
export const verdictAction = (c, d) => ({ type: d === "approve" ? "approve" : d === "reject" ? "delete" : "undecide", cand: c.id });
// the run as the log keeps it: the numbered NoRs, each with its place, box and lines
export function outputOf(run, image) {
  const cands = [...run.order].sort((a, b) => a.i - b.i).map((c) => ({ i: c.i, n: run.numbers.get(c.i), x: c.cx, y: c.cy, bb: c.bb, ...(c.lines ? { lines: c.lines, m: c.m } : {}) }));
  return { image, finder: run.meta.finder, finder_settings: {}, numbered: cands.length, cands };
}
// the image as the model's file names it: st, the shell's facts of it; location, where it is kept
export const imageOf = (st, location) => ({ name: st.fileName, sha256: st.sha, width: st.W, height: st.H, um_per_px: st.um || null, location });

// ---------- the model's word on the run's candidates ----------
// a finder's candidate of the model by its index in the run, kept and rejected alike
const byIndex = per((m) => new Map(m ? [...m.cands, ...m.deleted].map((c) => [c.i, c]) : []));
export const modelCand = (m, i) => byIndex(m).get(i) ?? null;
// what the tagger decided of each finder's candidate: index -> "in" (approved) or "out" (rejected)
export const verdicts = per((m) => {
  const v = new Map();
  if (!m) return v;
  for (const c of m.cands) if (c.approved) v.set(c.i, "in");
  for (const c of m.deleted) v.set(c.i, "out");
  return v;
});
// the lines the tagger moved, and the approvals: index -> {length?, red?, width?, approved?}
export const edits = per((m) => {
  const e = new Map();
  if (!m) return e;
  for (const c of m.cands) {
    const x = { ...c.edited, ...(c.approved ? { approved: true } : {}) };
    if (Object.keys(x).length) e.set(c.i, x);
  }
  for (const c of m.deleted) if (c.edited) e.set(c.i, { ...c.edited });
  return e;
});
// the NoRs added by hand, [{id, lines, verdict}], verdict "in" once approved
export const added = per((m) => (m ? m.added.map((a) => ({ id: a.id, lines: a.lines, verdict: a.approved ? "in" : null })) : []));
// the boxes checked for missed NoRs
export const checked = (m) => (m ? m.checked : []);

// ---------- added candidates: NoRs the user added where the finder proposed none ----------
// an added NoR as a candidate: its id ("u1", "u2", ...) in place of a finder's index, k its place among those added
const shapes = new WeakMap();
function addedCand(a, k) {
  const was = shapes.get(a);
  if (was && was.k === k) return was;
  const L = a.lines, pts = [...L.length, ...L.red, ...L.width], [[p, q], [r, t]] = L.length;
  const m = { length: dist(L.length), red_length: dist(L.red), width: dist(L.width) };
  m.red_over_length = m.red_length / m.length; m.length_over_width = m.length / m.width;
  const c = Object.freeze({ i: a.id, id: a.id, k, added: true, lines: L, cx: (p + r) / 2, cy: (q + t) / 2, m, x0: 0, y0: 0, h: 0, w: 0, blk: [],
    verdict: a.approved ? "in" : null,
    bb: [Math.min(...pts.map((v) => v[0])), Math.min(...pts.map((v) => v[1])), Math.max(...pts.map((v) => v[0])), Math.max(...pts.map((v) => v[1]))] });
  shapes.set(a, c);
  return c;
}
export const addedCands = per((m) => Object.freeze(m ? m.added.map(addedCand) : []));
export const isAdded = (i) => typeof i === "string";
// the candidate i names, a finder's by its index or an added NoR by its id; null when there is none
export const candOf = (m, run, i) => (i == null ? null : isAdded(i) ? addedCands(m).find((c) => c.id === i) ?? null : run?.cands[i] ?? null);
// a candidate's one number: the finder's top to bottom, then the added NoRs in the order added
export const numOf = (run, c) => (c.added ? (run?.order.length ?? 0) + c.k + 1 : run.numbers.get(c.i));
export const nameOf = (run, c) => "#" + numOf(run, c);
export const radiusOf = (c) => Math.max(MISSING_RADIUS, dist(c.lines.length) / 2 + 4);
// the result shown for candidate i: null = a NoR, else rejected by the user
export const result = (m, i) => (!isAdded(i) && verdicts(m).get(i) === "out" ? BY_YOU : null);
export const verdictOf = (m, c) => (c.added ? c.verdict : verdicts(m).get(c.i));
export const reviewed = (v) => (v === "in" ? "yes" : v === "out" ? "no" : "todo");

// ---------- measurements ----------
// the measuring lines as the user left them: their own length and red lines, else the finder's
export function linesOf(m, c) {
  if (c.added) return c.lines;
  if (!c.lines) return null;
  const e = edits(m).get(c.i) || {};
  return { ...c.lines, length: e.length || c.lines.length, red: e.red || c.lines.red, width: e.width || c.lines.width };
}
// the numbers behind the table, in pixels, with the user's lengths where they set them
export function measuresPx(m, c) {
  if (!c.m) return {};
  const e = (!c.added && edits(m).get(c.i)) || {}, x = { ...c.m };
  if (e.length) x.length = dist(e.length);
  if (e.red) x.red_length = dist(e.red);
  if (e.width) x.width = dist(e.width);
  if (e.length || e.red || e.width) { x.red_over_length = x.red_length / x.length; x.length_over_width = x.length / x.width; }
  return x;
}
export const unitName = (um) => (um ? "µm" : "px");
// each measure as [label, value], lengths in µm where the image has a pixel size
export function measures(m, c, um) {
  const f = um || 1, x = measuresPx(m, c);
  return MEASURES.map(([k, label, scaled]) => [label + (scaled ? ` (${unitName(um)})` : ""), x[k] == null ? null : scaled ? x[k] * f : x[k]]);
}
// whether the user set a candidate's lengths, or approved the finder's
export const measured = (m, c) => { if (c.added) return "adjusted"; const e = edits(m).get(c.i) || {}; return e.length || e.red || e.width ? "adjusted" : e.approved ? "approved" : null; };
// each measure's label and its statistics over the candidates given
export function summaryRows(m, passes, um) {
  return MEASURES.map((_, k) => [measures(m, passes[0] || { m: {} }, um)[k][0], stats(passes.map((c) => measures(m, c, um)[k][1]))]);
}

// ---------- the finalists ----------
// the run's NoRs the tagger did not reject, then the NoRs added; and those rejected
const finalistsOf = new WeakMap();
export function finalists(m, run) {
  if (!run) return null;
  let byModel = finalistsOf.get(run);
  if (!byModel) finalistsOf.set(run, (byModel = new WeakMap()));
  const key = m ?? run;
  if (!byModel.has(key)) {
    const passes = [], rejects = [];
    for (const c of run.order) (result(m, c.i) === null ? passes : rejects).push(c);
    passes.push(...addedCands(m));
    byModel.set(key, Object.freeze({ passes: Object.freeze(passes), rejects: Object.freeze(rejects) }));
  }
  return byModel.get(key);
}
// level lines centred on (x, y), as long and wide as the finalists' medians, else as the lab's typical NoR
export function typicalLines(passes, x, y) {
  const med = (k) => { const s = stats((passes || []).filter((c) => !c.added).map((c) => c.m && c.m[k])); return s.n ? s.med : TYPICAL[k]; };
  const len = med("length"), red = Math.min(len - 2, med("red_length")), w = med("width");
  const level = (a) => [[x - a / 2, y], [x + a / 2, y]];
  return { length: level(len), red: level(red), width: [[x, y - w / 2], [x, y + w / 2]] };
}
