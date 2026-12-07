// The Vascular study's GT actions: pure functions the shell's action log replays, with no page and no clock (the day an
// action carries is its own, `at`). The model is model.js's; an action names a segment by its id and a point by its
// number, so it means the same item after the model is saved and read again.
import * as Mo from '../model/model.js';
import { build, inBox, region } from '../model/model_items.js';

const GONE_VESSEL = { skip: 'its vessel is gone' }, GONE_POINT = { skip: 'its point is gone' }, SAME = { skip: 'nothing to change' };
const isSkip = (r) => !!r && typeof r === 'object' && 'skip' in r;

// ---------- a run's model ----------
// The algorithm's output as a model.
export const start = (output) => Mo.identify(Mo.parse(output));

// ---------- the model and its file ----------
// the file: the model of the study's schema (model.schema.json), the shell's image block beside it. It holds the vessels
// there, each checked where a person accepted or drew it, the areas done and the widths a person gave; what the
// algorithm was unsure of, and a person's no or can't tell, are the model's being tagged and the history's alone
const MODEL_KEYS = ['source', 'slices', 'size_px', 'um_per_px', 'z_step_um', 'checked_junctions'];
const SAID = ['walls', 'nudge', 'measured'];
const point = ({ id, x, y, z, r, width }, own = false) => ({ ...(own && { id }), x, y, z, ...(Number.isFinite(r) && { r }),
  ...(SAID.includes(width?.how) && width.um > 0 && { width: { um: width.um, how: width.how } }) });
const keys = (o, ks) => Object.fromEntries(ks.filter((k) => k in o && o[k] !== undefined).map((k) => [k, o[k]]));
export function document(model) {
  const whole = Mo.toJSON(model);
  const edges = whole.edges.filter(Mo.confirmed).map((e, k) => ({ id: k + 1, a: e.a, b: e.b, ...keys(e, ['vessel', 'flow']),
    via: e.via.map((p) => point(p)), checked: e.state === 'accepted' || !!e.drawn }));
  const met = new Set(edges.flatMap((e) => [e.a, e.b]));
  return { ...keys(model, [...MODEL_KEYS, 'image']), format: Mo.MODEL_FORMAT,
    nodes: whole.nodes.filter((n) => met.has(n.id)).map((n) => point(n, true)), edges,
    reviewed_regions: areasDone(model).map((g) => keys(g, ['x', 'y', 'z', 'on'])),
    excluded_regions: (model.excluded_regions || []).map((r) => keys(r, ['polygon', 'reason'])) };
}
export const load = (doc) => Mo.identify(Mo.parse(doc));

// ---------- how far the tagger's work has got ----------
// an area done is kept with its last step; a file from the earlier three steps did it with all of these
export const STEP = 'area', STEPS_BEFORE = ['lines', 'missed', 'junctions'];
// a box kept before the steps had names was an area checked for missed vessels
const stepOf = (g) => g.step || 'missed';
// a length in µm as an area's box keeps it
export const hundredths = (v) => Math.round(v * 100) / 100;
const boxesOf = (m, step) => (m.reviewed_regions || []).filter((g) => g.x?.length === 2 && g.y?.length === 2 && stepOf(g) === step);
// whether the point (x, y), in µm, lies in a box kept for the step
export const within = (m, step, x, y) => boxesOf(m, step).some((g) => x >= g.x[0] && x <= g.x[1] && y >= g.y[0] && y <= g.y[1]);
// the boxes of the areas done whole: one of the last step, or a missed box whose middle the earlier steps' boxes all cover
const areasDone = (m) => (m.reviewed_regions || []).filter((g) => g.x?.length === 2 && g.y?.length === 2
  && (stepOf(g) === STEP || (stepOf(g) === 'missed' && STEPS_BEFORE.every((s) => within(m, s, (g.x[0] + g.x[1]) / 2, (g.y[0] + g.y[1]) / 2)))));
// whether the model is final (req/shell/ground-truth/final): every area of the field done, whatever the areas it was walked
// in. The field is cut along every edge a kept box has, and each piece is done where its middle is: in a box of the last
// step, or in a box of each of the three before it
export function final(m) {
  const W = hundredths(m.size_px[0] * m.um_per_px), H = hundredths(m.size_px[1] * m.um_per_px), all = (m.reviewed_regions || []).filter((g) => g.x?.length === 2 && g.y?.length === 2);
  if (!all.length) return false;
  const cuts = (k, L) => [...new Set([0, L, ...all.flatMap((g) => g[k]).filter((v) => v > 0 && v < L)])].sort((p, q) => p - q);
  const xs = cuts('x', W), ys = cuts('y', H);
  const done = (x, y) => within(m, STEP, x, y) || STEPS_BEFORE.every((s) => within(m, s, x, y));
  for (let i = 0; i + 1 < xs.length; i++) for (let j = 0; j + 1 < ys.length; j++) if (!done((xs[i] + xs[i + 1]) / 2, (ys[j] + ys[j + 1]) / 2)) return false;
  return true;
}

// ---------- an action done ----------
const indices = (m, ids) => { const k = ids.map((id) => m.segments.findIndex((s) => s.id === id)); return k.includes(-1) ? null : k; };
// an end of a connection or a drawn vessel, its segment named by index; null when what it names is not there
function end(m, t) {
  if (t.node != null) return m.nodes.has(t.node) ? t : null;
  if (t.segment != null) { const i = m.segments.findIndex((s) => s.id === t.segment); return i < 0 ? null : { segment: i, t: t.t }; }
  return t.point ? t : null;
}
const sameWidth = (m, o, ids) => ids.every((id) => JSON.stringify(Mo.widthAt(m, id)) === JSON.stringify(Mo.widthAt(o, id)));
// the points a set-width names, each with its width: [{point, width}]; or one width for the vessel its segments are, on a
// point at its middle when it runs from a junction to a junction with none of its own (req/vascular/model/point-widths),
// else on every one of its points: [model, pairs]
function widthPairs(m, a) {
  if (a.points) return a.points.every((p) => m.nodes.has(p.point)) ? [m, a.points.map((p) => [p.point, p.width])] : null;
  const idx = indices(m, a.segments);
  if (!idx) return null;
  const [o, mid] = Mo.midpoint(m, idx);
  return [o, mid != null ? [[mid, a.width]] : Mo.widthPoints(m, idx).map((id) => [id, a.width])];
}

// an area done in its four steps: its box kept, its vessels left as the algorithm drew them accepted, its faint ones
// nobody kept declined; a width nobody said stays unsaid
function areaDone(m, a) {
  let o = { ...m, reviewed_regions: [...(m.reviewed_regions || []), { ...region(a.box, a.slices, a.at.slice(0, 10)), area: a.area }] };
  for (const v of build(m, 1).vessels) {
    if (!inBox(m, a.box, v.path[v.path.length >> 1]) || !v.proposed) continue;
    const open = v.segments.filter((i) => o.segments[i].state === v.proposed);
    if (open.length) o = Mo.decide(o, open, v.proposed === 'vessel' ? 'accepted' : 'rejected');
  }
  return o;
}

function apply(m, a) {
  const vessel = () => indices(m, [a.segment]);
  switch (a.type) {
    case 'move-node': {
      const n = m.nodes.get(a.node);
      if (!n) return GONE_POINT;
      return n.x === a.to.x && n.y === a.to.y && n.z === a.to.z ? m : Mo.moveNode(m, a.node, a.to);
    }
    case 'attach': {
      if (!m.nodes.has(a.node)) return GONE_POINT;
      const onto = end(m, a.onto);
      if (!onto) return a.onto.node != null ? GONE_POINT : GONE_VESSEL;
      const moved = Mo.moveNode(m, a.node, a.to), joined = Mo.attach(moved, a.node, onto), at = m.nodes.get(a.node);
      // a tip dropped where it cannot attach has only moved
      return joined === moved && at.x === a.to.x && at.y === a.to.y && at.z === a.to.z ? m : joined;
    }
    case 'connect': case 'draw': {
      const [from, to] = [a.from, a.to].map((t) => end(m, t));
      if (!from || !to) return [a.from, a.to].some((t) => t.segment != null && !end(m, t)) ? GONE_VESSEL : GONE_POINT;
      return a.type === 'connect' ? Mo.connect(m, from, to) : Mo.drawSegment(m, from, to)[0];
    }
    case 'split': { const [i] = vessel() ?? []; return i == null ? GONE_VESSEL : Mo.splitSegment(m, i, a.t)[0]; }
    case 'cut': { const [i] = vessel() ?? []; return i == null ? GONE_VESSEL : Mo.cutSegment(m, i, a.ta, a.tb); }
    case 'remove-bend': return m.nodes.has(a.node) ? Mo.removeBend(m, a.node) : GONE_POINT;
    case 'delete-node': return m.nodes.has(a.node) ? Mo.deleteNode(m, a.node) : GONE_POINT;
    case 'delete-segment': {
      const idx = indices(m, a.segments);
      if (!idx) return GONE_VESSEL;
      let o = m;
      for (const i of [...idx].sort((p, q) => q - p)) o = Mo.deleteSegment(o, i);
      return o;
    }
    case 'split-junction': return m.nodes.has(a.node) ? Mo.splitJunction(m, a.node, a.zScale) : GONE_POINT;
    case 'review': { const [i] = vessel() ?? []; return i == null ? GONE_VESSEL : Mo.review(m, i, a.verdict); }
    case 'decide': { const idx = indices(m, a.segments); return idx ? Mo.decide(m, idx, a.verdict) : GONE_VESSEL; }
    case 'check-junction': return m.nodes.has(a.node) ? Mo.checkJunction(m, a.node, a.on) : GONE_POINT;
    case 'set-width': {
      const got = widthPairs(m, a);
      if (!got) return a.points ? GONE_POINT : GONE_VESSEL;
      const [base, pairs] = got, o = Mo.setWidths(base, pairs.map(([id, w]) => [id, w ? { ...w, on: a.at.slice(0, 10) } : null]));
      return base === m && sameWidth(m, o, pairs.map(([id]) => id)) ? m : o;
    }
    case 'unclear-junction': return m.nodes.has(a.node) ? Mo.markUnclear(m, a.node, a.on) : GONE_POINT;
    case 'missed-checked': return { ...m, reviewed_regions: [...(m.reviewed_regions || []),
      { ...region(a.box, a.slices, a.at.slice(0, 10)), step: 'missed', area: a.area,
        // an older file's answer came once every slice was seen, and says how many and how long it took
        ...(a.seen != null ? { slices_seen: a.seen } : {}), ...(a.seconds != null ? { seconds: a.seconds } : {}) }] };
    case 'area-done': return areaDone(m, a);
    default: return { skip: 'not an action of this study' };
  }
}

export function run(model, action) {
  const r = apply(model, action);
  if (isSkip(r)) return r;
  return r === model ? SAME : Mo.identify(r);
}

// ---------- how an action reads, and where it is ----------
const plural = (n, one, many) => (n === 1 ? one : `${n} ${many}`);
export function describe(a, count = 1) {
  switch (a.type) {
    case 'run': return `${a.output?.edges?.length ?? 0} vessels`;
    case 'move-node': return count > 1 ? `Moved ${count} points` : 'Moved a point';
    case 'attach': return count > 1 ? `Attached ${count} tips to vessels` : 'Attached a tip to a vessel';
    case 'connect': return count > 1 ? `Joined ${count} pairs of vessels` : 'Joined two vessels';
    case 'draw': return count > 1 ? `Drew ${count} vessel segments` : 'Drew a vessel segment';
    case 'split': return count > 1 ? `Added ${count} curve points` : 'Added a curve point';
    case 'cut': return count > 1 ? `Split ${count} vessels in two` : 'Split a vessel in two';
    case 'remove-bend': return count > 1 ? `Removed ${count} curve points` : 'Removed a curve point';
    case 'delete-node': return count > 1 ? `Deleted ${count} points` : 'Deleted a point';
    case 'delete-segment': return count > 1 ? `Deleted segments ${count} times` : `Deleted ${plural(a.segments.length, 'a segment', 'segments')}`;
    case 'split-junction': return count > 1 ? `Split ${count} junctions into crossing vessels` : 'Split a junction into crossing vessels';
    case 'review': return count > 1 ? `${a.verdict === 'accepted' ? 'Approved' : 'Declined'} ${count} vessels` : `${a.verdict === 'accepted' ? 'Approved' : 'Declined'} a vessel`;
    case 'decide': {
      const word = a.verdict === 'accepted' ? 'Approved' : a.verdict === 'rejected' ? 'Declined' : 'Took back the verdict on';
      return count > 1 ? `${word} ${count} vessels` : `${word} ${plural(a.segments.length, 'a vessel', 'vessels')}`;
    }
    case 'check-junction': return count > 1 ? `Judged ${count} junctions` : a.on ? 'Found a junction right' : 'Took back a junction verdict';
    case 'set-width': {
      if (count > 1) return `Set ${count} widths`;
      const ws = a.points ? a.points.map((p) => p.width) : [a.width], w = ws[0];
      if (!w) return 'Went back to the estimated width';
      if (['cannot', 'unclear'].includes(w.how)) return 'Said can\'t tell of a width';
      const ums = [...new Set(ws.map((x) => x?.um))];
      return ums.length === 1 ? `Set a width: ${(+w.um).toFixed(2)} µm` : `Set the widths at ${plural(ws.length, "a point", "points")}`;
    }
    case 'unclear-junction': return count > 1 ? `Said ${count} junctions can't be told` : a.on ? 'Said a junction can\'t be told' : 'Took back can\'t tell on a junction';
    case 'missed-checked': return count > 1 ? `Nothing else missing in ${count} areas` : `Nothing else missing in area ${a.area + 1}`;
    case 'area-done': return count > 1 ? `${count} areas done` : `Area ${a.area + 1} done`;
    default: return a.type;
  }
}

const PAD_PX = 5;
// the item's box in image pixels, [x0, y0, x1, y1, z], z in slices: from the model as it stands, null when it is not there
export function where(a, m) {
  const px = m.um_per_px;
  const point = (id) => m.nodes.get(id) ?? null;
  const segmentPoints = (ids) => { const k = indices(m, ids); return k && k.flatMap((i) => [point(m.segments[i].a), point(m.segments[i].b)]); };
  let ps = null, at = null;
  switch (a.type) {
    case 'move-node': case 'attach': { const n = point(a.node); ps = n ? [{ x: a.to.x, y: a.to.y, z: a.to.z }] : null; break; }
    case 'remove-bend': case 'delete-node': case 'split-junction': case 'check-junction': case 'unclear-junction': { const n = point(a.node); ps = n && [n]; break; }
    case 'split': case 'cut': case 'review': ps = segmentPoints([a.segment]); break;
    case 'delete-segment': case 'decide': ps = segmentPoints(a.segments); break;
    case 'set-width': ps = a.points ? a.points.map((p) => point(p.point)) : segmentPoints(a.segments); break;
    case 'connect': case 'draw': {
      ps = [a.from, a.to].map((t) => (t.point ?? (t.node != null ? point(t.node) : segmentPoints([t.segment])?.[0])));
      if (ps.some((p) => !p)) ps = null;
      break;
    }
    case 'missed-checked': case 'area-done': at = [a.box.x0 / px, a.box.y0 / px, a.box.x1 / px, a.box.y1 / px, (a.slices[0] + a.slices[1]) / 2]; break;
    default: return null;
  }
  if (at) return at;
  if (!ps?.length || ps.some((p) => !p)) return null;
  const xs = ps.map((p) => p.x / px), ys = ps.map((p) => p.y / px);
  return [Math.min(...xs) - PAD_PX, Math.min(...ys) - PAD_PX, Math.max(...xs) + PAD_PX, Math.max(...ys) + PAD_PX, ps.reduce((t, p) => t + p.z, 0) / ps.length];
}
