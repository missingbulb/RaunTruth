// The Vascular study's stored files of before vascular/4 as files of now. An old history names a point a person made by
// an id from 1,000,000 up, given again once its point was gone, and a segment a person made as u1, u2, …; now each has
// one more than the largest id its model has had. So the old actions are followed one at a time on the model, each new
// point and segment paired with the id the old page gave it there, and each action said again with the ids of now.
import { replay } from "../../../web/shared/truth_actions.js";

const OLD_POINTS = 1e6;
const isSkip = (r) => !!r && typeof r === "object" && "skip" in r;
// an id that names nothing, for an action whose item was gone when it was made: it is skipped now as it was then
const GONE = 0;

// the action with every point and segment it names given by `node` and `seg`
function renamed(a, node, seg) {
  const end = (t) => (!t || typeof t !== "object" || Array.isArray(t) ? t : t.node != null ? { ...t, node: node(t.node) } : t.segment != null ? { ...t, segment: seg(t.segment) } : t);
  const out = { ...a };
  if (a.node != null) out.node = node(a.node);
  for (const k of ["from", "to", "onto"]) if (a[k] != null) out[k] = end(a[k]);
  if (a.segment != null) out.segment = seg(a.segment);
  if (Array.isArray(a.segments)) out.segments = a.segments.map(seg);
  if (Array.isArray(a.points)) out.points = a.points.map((p) => ({ ...p, point: node(p.point) }));
  return out;
}

// The actions of an old history as they are said now. It follows one run or base, and the edits after it.
export function history(before, study) {
  const out = [];
  let model = null, nodes = new Map(), segs = new Map();   // the old page's id of each point and segment → its id now
  for (const a of before) {
    if (a.type === "open") { out.push(a); continue; }
    if (a.type === "run" || a.type === "base") {
      if (model) throw new Error("a history with a second run or base is not one this tool follows");
      out.push(a);
      model = replay(study, out).model;
      nodes = new Map([...model.nodes.keys()].map((id) => [id, id]));
      segs = new Map(model.segments.map((s) => [`s${s.id}`, s.id]));
      continue;
    }
    if (!model) throw new Error("a history with an edit before its run is not one this tool follows");
    const said = study.recorded(model, renamed(a, (id) => nodes.get(id) ?? GONE, (id) => segs.get(id) ?? GONE));
    out.push(said);
    const next = study.run(model, said);
    if (isSkip(next)) continue;
    // the points: one the old page added took the next id above every point there, from 1,000,000; a junction told apart
    // was taken out before its new points were added
    const oldOf = new Map([...nodes].map(([old, now]) => [now, old]));
    const there = new Set([...model.nodes.keys()].filter((id) => !(a.type === "split-junction" && id === said.node)).map((id) => oldOf.get(id)));
    nodes = new Map([...nodes].filter(([, now]) => next.nodes.has(now)));
    // a tip attached went once it had its place, a new point on the vessel it met, and before any point added after
    const tipGoes = a.type === "attach" ? (Array.isArray(said.onto) ? 1 : 0) : null;
    [...next.nodes.keys()].filter((k) => !model.nodes.has(k)).sort((p, q) => p - q).forEach((id, k) => {
      if (k === tipGoes) there.delete(oldOf.get(said.node));
      const old = Math.max(Math.max(0, ...there) + 1, OLD_POINTS);
      there.add(old); nodes.set(old, id);
    });
    // the segments: one the old page had no id for took the next u above every u among the segments left
    const oldSeg = new Map([...segs].map(([old, now]) => [now, old])), had = new Set(model.segments.map((s) => s.id));
    let u = Math.max(0, ...next.segments.filter((s) => had.has(s.id)).map((s) => +(/^u(\d+)$/.exec(oldSeg.get(s.id)) ?? [0, 0])[1]));
    segs = new Map(next.segments.map((s) => [had.has(s.id) ? oldSeg.get(s.id) : `u${++u}`, s.id]));
    model = next;
  }
  return out;
}

// A file with no history keeps what a person did on its model beside the model its one session starts from: said as
// actions, an area done would accept again every vessel its box holds, which the file does not say.
export const workInBase = true;

// a thousandth of a pixel is the model's step; a point that comes of others (a split, a cut, an end on a vessel) may land a step aside
const NEAR = 0.0025;
const close = (p, q) => p.length === q.length && p.every((v, k) => Math.abs(v - q[k]) <= NEAR);

// Why two models, each with the work done on it, are not the same vessels and the same work, whatever their points'
// ids and order; null when they are. With work false, the vessels alone.
export function differs(study, ours, theirs, { work = true } = {}) {
  const a = study.document(ours), b = study.document(theirs), wa = study.work(ours), wb = study.work(theirs);
  if (JSON.stringify(a.image) !== JSON.stringify(b.image)) return "the image's size or calibration";
  if (JSON.stringify(a.excluded ?? []) !== JSON.stringify(b.excluded ?? [])) return "the excluded areas";
  if (a.nodes.length !== b.nodes.length || a.links.length !== b.links.length) return `${a.nodes.length} points and ${a.links.length} links, not ${b.nodes.length} and ${b.links.length}`;
  // each point of ours is one of theirs, by its place and width
  const buckets = new Map(), cell = (n) => `${Math.round(n[1])},${Math.round(n[2])}`;
  for (const n of b.nodes) { const k = cell(n); if (!buckets.has(k)) buckets.set(k, []); buckets.get(k).push(n); }
  const to = new Map(), taken = new Set();
  for (const n of a.nodes) {
    const [x, y] = [Math.round(n[1]), Math.round(n[2])];
    let found = null;
    for (let dx = -1; dx <= 1 && !found; dx++) for (let dy = -1; dy <= 1 && !found; dy++) found = (buckets.get(`${x + dx},${y + dy}`) ?? []).find((q) => !taken.has(q[0]) && close(n.slice(1), q.slice(1))) ?? null;
    if (!found) return `the point at ${n.slice(1, 4)} px`;
    taken.add(found[0]); to.set(n[0], found[0]);
  }
  const pair = (p, q) => (p < q ? `${p}-${q}` : `${q}-${p}`), link = (l, id) => `${pair(id(l[0]), id(l[1]))}:${l[2] ?? 1}`, same = (id) => id;
  const mapped = (id) => to.get(id);
  const sorted = (list) => JSON.stringify([...list].sort());
  if (sorted(a.links.map((l) => link(l, mapped))) !== sorted(b.links.map((l) => link(l, same)))) return "the links";
  if (!work) return null;
  const done = (w, id) => JSON.stringify({
    junctions: w.approved.filter(Number.isInteger).map(id).sort((p, q) => p - q), links: w.approved.filter(Array.isArray).map(([p, q]) => pair(id(p), id(q))).sort(),
    unclear: (w.unclear ?? []).map(id).sort((p, q) => p - q), widths: (w.widths ?? []).map(([p, how]) => `${id(p)}:${how}`).sort() });
  if (done(wa, mapped) !== done(wb, same)) return "the vessels, junctions and widths a person answered";
  // an area's box is kept in µm to the hundredth, so its edge in pixels may read a step aside
  const boxes = (w) => w.checked.map((c) => [c.kind, c.area ?? null, c.box]).sort((p, q) => (JSON.stringify(p) < JSON.stringify(q) ? -1 : 1));
  const ba = boxes(wa), bb = boxes(wb);
  if (ba.length !== bb.length || !ba.every(([kind, area, box], k) => kind === bb[k][0] && area === bb[k][1] && close(box, bb[k][2]))) return "the areas checked";
  return null;
}
