// The Ground Truth Tasks, in the left bar while the study makes ground truth: the stack's areas, a row each, then
// Submit. An area is open only while the owner annotates (req/shell/annotate/choice); then the main view shows it alone
// (model_view.js) and the box lists its four tasks, each open at any time and in any order, one item at a time
// (req/vascular/truth/tasks): its doubts (each low-confidence vessel kept or rejected), its junctions (each a junction, a
// crossing, or can't tell), a look for what was missed, one answer, and each vessel's width at its points (width_card.js); the walk
// opens the first not done. The areas float as a map over the view meanwhile. Every answer is an edit of the model, so
// it is undone, saved and submitted with the rest.
import * as Mo from './model.js';
import * as MV from './model_view.js';
import { build, junctionPicture, junctionArms, vesselPicture } from './item_pictures.js';
import { umText } from './widths.js';
import { widthAt } from './width_card.js';
import { STEP, STEPS_BEFORE, hundredths, within } from './gt_actions.js';

const $ = (id) => document.getElementById(id);
// an area done: every one of these points across it, each way, lies in a box kept for it
const PROBES = 4;
// a junction's picture, as wide as the box, and no narrower than this
const MIN_PX = 160;

// tools: the open area's cogwheel and Skip, for its row; work: what is done in it, under its row
// n: the areas across the field each way, the shell's Areas menu's (req/shell/ground-truth/areas); framing: the shell's current area,
// which its key 4 frames alone or leaves for the whole stack (req/shell/analysis/area-key)
let V = null, framing = null, areaMap = () => {}, keys = null, T = null, n = null, st = null, items = null, heard = () => {}, tools = null, work = null;
// step and key: the step picked and the item asked, null for the walk's, the first not answered; history: the items
// answered, for Back; adjust: µm the person stepped each point's width on the card, by point; sel: the vessel chosen on
// the image; point: the point chosen, on it or on the card's vessel
const fresh = () => ({ area: null, submit: false, dir: 0, step: null, key: null, history: [], adjust: new Map(), sel: null, point: null });
const STEPS = ['doubts', 'junctions', 'missed', 'vessels'];
const STEP_NAMES = { doubts: 'Doubts', junctions: 'Junctions', missed: 'Missed', vessels: 'Vessels' };
const STEP_UM = .25;

// ---------- the areas, in the order they are worked through: the shell's ----------
const size = (m) => [m.size_px[0] * m.um_per_px, m.size_px[1] * m.um_per_px];
const count = () => n * n;
const keyOf = (a) => `a${a}`;
// an area's box in µm, {x0, y0, x1, y1}
function areaBox(m, a) {
  const [W, H] = size(m), [x0, y0, x1, y1] = T.areas.box(a, W, H).map(hundredths);
  return { x0, y0, x1, y1 };
}
// the area a point lies in; a curve running past the field's edge is in the area at that edge
function areaOf(m, p) {
  const [W, H] = size(m);
  return T.areas.areaAt(p.x / W, p.y / H);
}
function covered(m, a, step) {
  const b = areaBox(m, a);
  for (let i = 0; i < PROBES; i++) for (let j = 0; j < PROBES; j++) {
    if (!within(m, step, b.x0 + (b.x1 - b.x0) * (i + .5) / PROBES, b.y0 + (b.y1 - b.y0) * (j + .5) / PROBES)) return false;
  }
  return true;
}
const done = (m, a) => covered(m, a, STEP) || STEPS_BEFORE.every((s) => covered(m, a, s));
const areasDone = (m) => Array.from({ length: count() }, (_, a) => done(m, a)).filter(Boolean).length;
// the first area not done in the walk from area a on, a itself first; null when all are
function nextOpen(m, a) {
  for (let k = 0; k < count(); k++) { const b = (a + k) % count(); if (!done(m, b)) return b; }
  return null;
}

// ---------- the areas' items: their vessels and their junctions, each by where it lies ----------
const segId = (m, v) => m.segments[v.segments[0]].id;
const MID = 'mid';
function itemsOf(m) {
  const { vessels, junctions } = build(m);
  const js = junctions.map((j) => ({ ...j, key: `j${j.id}`, at: { x: j.x, y: j.y, z: j.z }, done: Mo.checkedJunction(m, j.id) || Mo.unclearJunction(m, j.id) }))
    .sort((p, q) => p.y - q.y || p.x - q.x);
  // a vessel from a junction to a junction with no point of its own between is asked its width at its middle, MID, a
  // point its answer adds
  const vs = vessels.map((v) => { const own = Mo.widthPoints(m, v.segments), points = own.length ? own : [MID]; return { ...v, key: `v${segId(m, v)}`, at: v.path[v.path.length >> 1], points, said: points.map((id) => Mo.widthAt(m, id)) }; })
    .sort((p, q) => p.at.y - q.at.y || p.at.x - q.at.x);
  return { vessels: vs, junctions: js };
}
const junctionsIn = (m, a) => items.junctions.filter((j) => areaOf(m, j) === a);
const vesselsIn = (m, a) => items.vessels.filter((v) => areaOf(m, v.at) === a);
// each step's items in an area, each with whether it is answered; the Missed step has none
function stepItems(m, a, step) {
  if (step === 'doubts') return vesselsIn(m, a).filter((v) => v.proposed === 'candidate').map((v) => ({ ...v, answered: v.state !== 'candidate' }));
  if (step === 'junctions') return junctionsIn(m, a).map((j) => ({ ...j, answered: j.done }));
  if (step === 'vessels') return vesselsIn(m, a).filter((v) => v.proposed !== 'candidate' || v.state === 'accepted')
    .map((v) => ({ ...v, answered: v.state === 'rejected' || (v.said.length > 0 && v.said.every(Boolean)) }));
  return [];
}
const stepDone = (m, a, step) => (step === 'missed' ? covered(m, a, 'missed') : stepItems(m, a, step).every((x) => x.answered));
// the step the area is on: the one picked or Back went to, else the first not done, else the last
const stepNow = (m, a) => st.step ?? STEPS.find((k) => !stepDone(m, a, k)) ?? 'vessels';

// ---------- moving through the areas ----------
// to: an area, or null for Submit
function go(to, dir = 1) {
  if (!MV.current()) return;
  st.area = to ?? st.area; st.submit = to == null;
  st.dir = dir; st.step = null; st.key = null; st.history = []; st.adjust = new Map(); st.point = null;
  offerArea(to != null);
  show(true);
}
// the area open handed to the shell as its current area, each one opening alone in view; on false, none
const offerArea = (on) => framing?.current(on ? () => show(true) : null);
const moveOn = () => { const m = MV.current(); go(nextOpen(m, (st.area + 1) % count())); };
// an area's row, or its square on the map: that area
function pick(key) { const a = +String(key).slice(1); if (String(key)[0] === 'a' && a >= 0 && a < count()) go(a); }
// Skip: the next area not done, leaving this one for later
function skip() { const m = MV.current(); if (!m || st.area == null) return; const to = nextOpen(m, (st.area + 1) % count()); go(to ?? st.area); }
function setGrid(k) {
  const m = MV.current(); n = k;
  if (!m) return;
  st.area = null;
  go(nextOpen(m, 0), 0);
}

// ---------- the answers ----------
// an answer given on the current item: its action done, the item kept for Back, and on to the next
function answered(action) {
  const m = MV.current(); if (!m || st.area == null) return;
  const step = stepNow(m, st.area), key = st.key ?? current(m)?.key;
  // the same answer again, after Back, sends nothing and moves on all the same
  if (action && !same(m, action)) MV.act(action);
  st.history.push({ step, key });
  st.key = null; st.adjust = new Map(); st.point = null; st.dir = 1;
  // a step picked stays until nothing is left in it; then the walk's own
  const m2 = MV.current();
  if (st.step && (!m2 || stepDone(m2, st.area, st.step))) st.step = null;
  show(false);
}
// a task of the area picked from its list, whatever is done
function pickStep(step) {
  if (st.area == null || st.submit || !STEPS.includes(step)) return;
  st.step = step; st.key = null; st.adjust = new Map(); st.point = null; st.dir = 0;
  show(false);
}
// whether an answer is the one the model already holds
function same(m, a) {
  const at = (id) => m.segments.find((x) => x.id === id);
  if (a.type === 'set-width') return !!a.points && a.points.every(({ point, width }) => { const w = Mo.widthAt(m, point); return width ? !!w && w.how === width.how && (w.um ?? null) === (width.um ?? null) : !w; });
  if (a.type === 'decide') return a.segments.every((id) => at(id)?.state === a.verdict);
  if (a.type === 'check-junction') return Mo.checkedJunction(m, a.node) === a.on;
  if (a.type === 'unclear-junction') return Mo.unclearJunction(m, a.node) === a.on;
  return false;
}
function back() {
  const last = st.history.pop(); if (!last) return;
  st.step = last.step; st.key = last.key; st.adjust = new Map(); st.point = null; st.dir = -1;
  show(false);
}
// the step's own button: Nothing else missing while the area's look for what was missed is not given, Area done once
// every task of the area is done
function stepButton() {
  const m = MV.current(); if (!m || st.area == null) return;
  const step = stepNow(m, st.area), box = areaBox(m, st.area), slices = [0, m.slices - 1];
  if (step === 'missed' && !stepDone(m, st.area, 'missed')) return missedChecked(m, st.area);
  if (STEPS.every((k) => stepDone(m, st.area, k)) && MV.act({ type: 'area-done', area: st.area, box, slices })) moveOn();
}
// Nothing else missing in area a: its look for what was missed recorded, one answer, given at any time
function missedChecked(m, a) {
  if (!MV.act({ type: 'missed-checked', area: a, box: areaBox(m, a), slices: [0, m.slices - 1] }) || a !== st.area || st.submit) return;
  st.history.push({ step: 'missed', key: null });
  if (st.step === 'missed') st.step = null;
  show(false);
}
const ids = (m, v) => v.segments.map((i) => m.segments[i].id);
function current(m) {
  const list = stepItems(m, st.area, stepNow(m, st.area));
  return list.find((x) => x.key === st.key) ?? list.find((x) => !x.answered) ?? null;
}

// ---------- the box's cards ----------
let HINT = '';
const label = (b, text) => { if (b.firstChild?.nodeType === 3) { if (b.firstChild.textContent.trim() !== text) b.firstChild.textContent = text; } else b.prepend(text); };
const button = (label, fn, cls = '') => { const b = document.createElement('button'); b.type = 'button'; b.textContent = label; if (cls) b.className = cls; b.onclick = fn; return b; };
const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };
const boxPx = () => Math.max(MIN_PX, Math.round($('gt-tasks').clientWidth || 280));
function verdicts(...bs) { const acts = el('div', 'verdict'); acts.append(...bs); return acts; }

function doubtCard(m, v) {
  const card = el('div', 'task-card'), cv = document.createElement('canvas'), px = boxPx();
  card.dataset.key = v.key; cv.style.width = cv.style.height = px + 'px';
  requestAnimationFrame(() => vesselPicture(cv, m, v, px));
  const keep = button('Keep', () => answered({ type: 'decide', segments: ids(m, v), verdict: 'accepted' }), 'yes');
  const reject = button('Reject', () => answered({ type: 'decide', segments: ids(m, v), verdict: 'rejected' }), 'no');
  keep.title = 'A vessel: keep it in the model'; reject.title = 'Not a vessel: leave it out';
  card.append(cv, el('p', 'note', `Low confidence · ${v.length.toFixed(0)} µm`), verdicts(keep, reject));
  return card;
}

function junctionCard(m, j) {
  const card = el('div', 'task-card'), px = Math.floor(boxPx() / 2) - 3, pics = el('div', 'pics');
  card.dataset.key = j.key;
  const arms = junctionArms(m, j);
  for (const byDepth of [false, true]) {
    const wrap = el('div', 'pic'), cv = document.createElement('canvas');
    cv.style.width = cv.style.height = px + 'px';
    requestAnimationFrame(() => junctionPicture(cv, m, j, px, byDepth));
    wrap.append(cv);
    if (byDepth) for (const a of arms) {
      const t = el('span', 'arm-z', `${a.z_um.toFixed(0)} µm`);
      // kept inside the picture, so no label is cut at its edge
      const clamp = (f) => Math.min(Math.max(f, .14), .86);
      t.style.left = `${(clamp(a.at[0]) * 100).toFixed(1)}%`; t.style.top = `${(clamp(a.at[1]) * 100).toFixed(1)}%`;
      wrap.append(t);
    }
    pics.append(wrap);
  }
  const yes = button('Junction', () => answered({ type: 'check-junction', node: j.id, on: true }), 'yes');
  // a crossing is a finding, not a rejection: neutral, though J presses it as the box's second answer
  const no = button('They cross', () => answered({ type: 'split-junction', node: j.id, zScale: V.S.zs }), 'no neutral');
  const unclear = button("Can't tell", () => answered({ type: 'unclear-junction', node: j.id, on: true }), 'unclear');
  yes.title = 'Three or more vessels really meet here'; no.title = 'The vessels only pass each other at different depths: split them';
  unclear.title = 'Neither can be told: kept apart and left out of the score';
  card.append(pics, el('p', 'note', 'As the image shows it, and coloured by depth: red the first slice, blue the last. Each arm\'s depth where it leaves.'), verdicts(yes, no, unclear));
  return card;
}

function missedCard() {
  const card = el('div', 'task-card');
  card.dataset.key = 'missed';
  card.append(el('p', null, 'Look over the area for vessels the algorithm missed. Right-click the image where one runs to draw it.'));
  return card;
}

// The widths of a vessel's points (req/vascular/model/point-widths, req/vascular/truth/widths).
// a point's width as read from the stack across the vessel there, kept
const reads = new Map();
function readAt(m, v, id) {
  const P = V.pixels(), n = id === MID ? v.at : m.nodes.get(id), key = `${v.key}:${id}:${n.x},${n.y},${n.z}`;
  return P && (reads.get(key) ?? (reads.set(key, widthAt(P, m, v, n)), reads.get(key)));
}
// the algorithm's width at a point, a diameter; null where it gave none
const algorithmUm = (m, id, v) => { const r = id === MID ? v?.at.r : m.nodes.get(id)?.r; return Number.isFinite(r) ? 2 * r : null; };
// what a point's width is now: on the card's own vessel, the one at half height, else the algorithm's, stepped by the
// person; elsewhere the person's answer, else that; with how it was got
function pointNow(m, v, id) {
  const w = readAt(m, v, id), measured = w?.measured ?? null, base = measured ?? algorithmUm(m, id, v);
  const said = Mo.widthAt(m, id), card = onCard(m, v), adjust = card ? st.adjust.get(id) ?? 0 : 0;
  if (!card && Mo.measured(said)) return { um: said.um, base, measured, how: said.how };
  return { um: base != null ? Math.max(STEP_UM, base + adjust) : null, base, measured, how: !adjust && measured != null ? 'measured' : 'nudge' };
}
// whether v is the vessel the width card asks about now
function onCard(m, v) {
  if (st.area == null || st.submit || stepNow(m, st.area) !== 'vessels') return false;
  return current(m)?.key === v.key;
}
// the points of v the steps act on: the one chosen, or every one
const stepped = (v) => (v.points.includes(st.point) ? [st.point] : v.points);
const range = (ums) => { const u = ums.filter((x) => x != null); return !u.length ? null : Math.max(...u) - Math.min(...u) < .005 ? umText(u[0]) : `${Math.min(...u).toFixed(2)}–${umText(Math.max(...u))}`; };
// the card's steps: its points' widths, or the one chosen, a step narrower or wider, or back at half height
function step(m, v, by) {
  for (const id of stepped(v)) { const now = pointNow(m, v, id); if (now.base != null) st.adjust.set(id, by == null ? 0 : Math.round((Math.max(STEP_UM, now.um + by) - now.base) / STEP_UM) * STEP_UM); }
  show(false);
}
// a vessel's width card: its points' widths at half height beside the algorithm's, and the widths an answer records
function widthCard(m, v) {
  const card = el('div', 'task-card');
  card.dataset.key = v.key;
  if (!V.pixels()) { card.append(el('p', 'note', 'The stack is not loaded yet.')); return card; }
  const now = v.points.map((id) => pointNow(m, v, id)), facts = el('p', 'facts');
  const half = range(now.map((x) => x.measured)), algo = range(v.points.map((id) => algorithmUm(m, id, v)));
  const said = v.said.some(Mo.measured) ? ` · said ${range(v.said.map((w) => (Mo.measured(w) ? w.um : null)))}` : v.said.some((w) => w?.how === 'unclear') ? " · said can't tell" : '';
  const measured = el('span', null, half ? `Half height ${half}` : 'No clear edges');
  measured.id = 'w-measured'; measured.dataset.um = JSON.stringify(now.map((x) => x.measured));
  const est = el('span', null, v.proposed && algo ? ` · algorithm ${algo}` : ' · drawn by you'); est.id = 'w-estimate';
  facts.append(measured, est, said);
  if (now.some((x, k) => x.measured != null && algorithmUm(m, v.points[k], v) != null && Math.abs(x.measured - algorithmUm(m, v.points[k], v)) / x.measured > .15)) facts.append(el('strong', null, ' · more than 15% apart'));
  const on = stepped(v), shown = on.map((id) => now[v.points.indexOf(id)]);
  const width = el('p', 'w-now', shown.some((x) => x.um != null) ? `Width ${range(shown.map((x) => x.um))}` : 'Width ?'); width.id = 'w-um';
  width.dataset.um = JSON.stringify(Object.fromEntries(v.points.map((id, k) => [id, now[k].um])));
  const agree = button('Agree', () => agreed(m, v), 'yes');
  agree.disabled = !now.some((x) => x.um != null);
  const not = button('Not a vessel', () => answered(v.proposed ? { type: 'decide', segments: ids(m, v), verdict: 'rejected' } : { type: 'delete-segment', segments: ids(m, v) }), 'no');
  const unclear = button("Can't tell", () => cannotTell(m, v), 'unclear');
  const narrower = button('−', () => step(m, v, -STEP_UM)), wider = button('+', () => step(m, v, STEP_UM));
  const reset = button('Reset', () => step(m, v, null));
  narrower.id = 'w-narrower'; wider.id = 'w-wider'; reset.id = 'w-reset';
  reset.disabled = !on.some((id) => st.adjust.get(id)); narrower.disabled = shown.every((x) => x.um == null || x.um <= STEP_UM); wider.disabled = shown.every((x) => x.um == null);
  narrower.title = '0.25 µm narrower'; wider.title = '0.25 µm wider'; reset.title = 'The width at half height again';
  const steps = el('div', 'verdict steps'); steps.append(narrower, wider, reset);
  card.append(facts, width, verdicts(agree, not, unclear), steps);
  return card;
}
// Agree: each point's width shown now, and how it was got; and Can't tell, on each point
function agreed(m, v) {
  const points = v.points.map((id) => ({ id, now: pointNow(m, v, id) })).filter((x) => x.now.um != null)
    .map(({ id, now }) => ({ point: id, width: { um: +now.um.toFixed(3), how: onCard(m, v) ? now.how : now.measured != null && Math.abs(now.um - now.measured) < 1e-9 ? 'measured' : 'nudge' } }));
  if (points.length) answer(v.key, widthAction(m, v, points));
}
const cannotTell = (m, v) => answer(v.key, widthAction(m, v, v.points.map((id) => ({ point: id, width: { how: 'unclear' } }))));
// the set-width of points; at MID, of the vessel, whose answer adds the point
const widthAction = (m, v, points) => (points[0]?.point === MID ? { type: 'set-width', segments: ids(m, v), width: points[0].width } : { type: 'set-width', points });
// The vessel chosen on the image in edit mode, whatever task is on (req/vascular/truth/widths): its points' widths set
// from the image, by the dots on its rims dragged, by − and + and ⌫, or by the menu, each one set-width. The width
// card's own vessel stays the card's.
const chosenVessel = (m) => (st.sel && items ? items.vessels.find((v) => v.key === st.sel && v.state !== 'rejected' && !onCard(m, v)) ?? null : null);
// the points given a width each, [id, µm], or put at half height with um null, one set-width
function setPoints(m, v, pairs) {
  const points = pairs.flatMap(([id, um]) => {
    if (um == null) { const h = pointNow(m, v, id).measured; return h != null ? [{ point: id, width: { um: +h.toFixed(3), how: 'measured' } }] : []; }
    return [{ point: id, width: { um: +Math.max(STEP_UM, um).toFixed(3), how: 'nudge' } }];
  });
  if (points.length) answer(v.key, widthAction(m, v, points));
}
// a vessel marked for the view with its points' widths, each previewed while its dot is dragged; set(id, um) gives the
// width a dot was dragged to, drop(id, um) where it was let go, choose(id) a dot clicked
function widthMark(m, v, set, drop) {
  const points = v.points.map((id) => ({ id, um: pointNow(m, v, id).um }));
  if (points.some((p) => p.um == null)) return null;
  const width = { points, chosen: v.points.includes(st.point) ? st.point : null,
    set: (id, um) => { const p = points.find((x) => x.id === id); if (p) p.um = um; set?.(id, um); V.redraw(); },
    drop, choose: (id) => { st.point = id; show(false); } };
  return { segments: v.segments, width };
}
const chosenMark = (m) => { const v = chosenVessel(m); return v ? widthMark(m, v, null, (id, um) => setPoints(m, v, [[id, um]])) : null; };
// the card's own vessel: a dot dragged steps that point's width in the card's steps from where it started
const cardMark = (m, v) => widthMark(m, v, null, (id, um) => { const b = pointNow(m, v, id).base; if (b != null) { st.adjust.set(id, Math.round((um - b) / STEP_UM) * STEP_UM); show(false); } });
// a vessel clicked on the image chosen, or with none clicked none
function chose(h) {
  const m = MV.current();
  if (!m || !items || !T.tagging()) return false;
  const v = h && items.vessels.find((x) => x.segments.includes(h.segment) && x.state !== 'rejected');
  const to = v && !onCard(m, v) ? v.key : null;
  if (to === st.sel) return !!v;
  st.sel = to; st.point = null; show(false);
  return !!v;
}
// − and + step the chosen vessel's chosen point, or every point of it, ⌫ puts it back at half height
const nudgeChosen = (by) => { const m = MV.current(), v = m && chosenVessel(m); if (v) setPoints(m, v, stepped(v).map((id) => [id, by == null ? null : pointNow(m, v, id).um + by])); };
const CHOSEN_KEYS = {
  'chosen-narrower': () => nudgeChosen(-STEP_UM),
  'chosen-wider': () => nudgeChosen(STEP_UM),
  'chosen-reset': () => nudgeChosen(null),
};

// how far an area has got: its items answered in every step, its look for what was missed, and itself once done
function progress(m, a) {
  const d = done(m, a);
  let did = 0, of = 2;
  for (const k of ['doubts', 'junctions', 'vessels']) { const l = stepItems(m, a, k); of += l.length; did += l.filter((x) => x.answered).length; }
  did += (covered(m, a, 'missed') ? 1 : 0) + (d ? 1 : 0);
  return { did: d ? of : did, of, done: d };
}
// the areas on the shell's minimap while tagging, as the field is laid out (req/shell/ground-truth/area-map): each
// done, partly judged or not started, the current one marked; a click opens it
function map(m, on) {
  if (!on) return areaMap(null);
  areaMap({ n, now: st.submit ? null : st.area, pick: go, state(a) {
    const p = progress(m, a);
    return { mark: p.done ? 'done' : p.did ? 'part' : '', title: `Area ${a + 1}: ${p.done ? 'done' : p.did ? `${p.did} of ${p.of} answers given` : 'not started'}` };
  } });
}
// the current junction's options, under the cogwheel
function options(j) {
  const out = [];
  const item = (label, fn) => { const b = button(label, () => { $('task-menu').open = false; fn(); }); b.className = 'item'; out.push(b); };
  if (j) {
    item('Look at it from the side', () => MV.lookAt(j.id));
    if (j.done) item('Take back the verdict', () => MV.act({ type: 'check-junction', node: j.id, on: false }));
  }
  $('task-opts').replaceChildren(...out);
  $('task-menu').hidden = !out.length;
}
// The answers only the cards gave, on the view's right-click menu too (req/vascular/truth/menu): what was clicked, {node}
// or {segment, t}, given each as its card words it, greyed saying why where it does not apply
function menuItems(h) {
  const m = MV.current();
  if (!m || !items) return [];
  const live = (i) => Mo.live(m.segments[i]);
  // the vessel clicked: the one its segment is of, or the one vessel through a point
  const vessels = items.vessels.filter((v) => (h.segment != null ? v.segments.includes(h.segment) : v.segments.some((i) => live(i) && (m.segments[i].a === h.node || m.segments[i].b === h.node))));
  const v = vessels.length === 1 ? vessels[0] : null, doubt = v?.proposed === 'candidate' ? v : null;
  const j = h.node != null ? items.junctions.find((x) => x.id === h.node) ?? null : null;
  const p = h.node != null ? m.nodes.get(h.node) : Mo.curvePoint(m, h.segment, h.t);
  const a = p ? areaOf(m, p) : null, ready = a != null && !done(m, a) && STEPS.every((k) => stepDone(m, a, k));
  const onDoubt = 'Only on a low-confidence vessel', onJunction = 'Only on a junction of the area';
  const opt = (label, fn, why) => (fn ? [label, fn] : [label, null, why]);
  const checked = j && Mo.checkedJunction(m, j.id), unclear = j && Mo.unclearJunction(m, j.id);
  // the width card's answers, on any vessel; Nothing else missing, in the area clicked
  const kept = v && v.state !== 'rejected', measured = kept && v.points.some((id) => pointNow(m, v, id).um != null);
  const onWidth = v ? 'Not on a vessel declined' : 'Only on a vessel';
  const missing = a != null && !stepDone(m, a, 'missed');
  return [
    opt('Keep', doubt && (() => answer(doubt.key, { type: 'decide', segments: ids(m, doubt), verdict: 'accepted' })), onDoubt),
    opt('Reject', doubt && (() => answer(doubt.key, { type: 'decide', segments: ids(m, doubt), verdict: 'rejected' })), onDoubt),
    opt('Junction', j && !checked && (() => answer(j.key, { type: 'check-junction', node: j.id, on: true })), j ? 'Found right already' : onJunction),
    opt("Can't tell", j && !unclear && (() => answer(j.key, { type: 'unclear-junction', node: j.id, on: true })), j ? "Said can't tell already" : onJunction),
    opt('Take back the verdict', j && (checked || unclear) && (() => MV.act({ type: checked ? 'check-junction' : 'unclear-junction', node: j.id, on: false })),
      j ? 'Not judged yet' : onJunction),
    opt('Agree with this width', measured && (() => agreed(m, v)), kept ? 'No width to agree with yet' : onWidth),
    opt("Can't tell this width", kept && (() => cannotTell(m, v)), onWidth),
    opt('Nothing else missing', missing && (() => missedChecked(m, a)), a == null ? 'Only inside an area' : 'Said of this area already'),
    opt('Area done', ready && (() => areaDone(m, a)), a != null && done(m, a) ? 'This area is done already' : 'A step of this area is not done yet'),
  ];
}
// an answer from the menu: on the card's own item, as the card gives it, on to the next; on another, that item alone
function answer(key, action) {
  const m = MV.current(), open = st.area != null && !st.submit && current(m)?.key === key;
  if (open) return answered(action);
  if (!same(m, action)) MV.act(action);
}
function areaDone(m, a) {
  if (!MV.act({ type: 'area-done', area: a, box: areaBox(m, a), slices: [0, m.slices - 1] })) return;
  if (a === st.area && !st.submit) moveOn();
}
const rows = () => Array.from({ length: count() }, (_, a) => ({ key: keyOf(a), name: `Area ${a + 1}`, title: 'Every line, point and junction in the area right' }));

// tagging started: the walk's first area not done, from the one it was on; stopped: the whole stack as viewed
function tagged(on) {
  const m = MV.current();
  MV.tagging(on);
  if (!m) return;
  if (on) {
    const to = nextOpen(m, st.area ?? 0);
    st.area = to ?? st.area; st.submit = to == null; st.step = null; st.key = null;
  }
  offerArea(on && st.area != null && !st.submit);
  show(true);
}
// moved: the main view turns to what the task now shows
function show(moved) {
  const m = MV.current(), on = T.tagging();
  $('vm-tasks').hidden = !m;
  // rows made anew for another grid take what was on the open one with them
  $('vm-tasks').append(tools, work);
  T.list(m ? rows() : null);
  if (!m) { keys?.report({ tagging: on, area: false }); MV.mark(null, null); MV.focusArea(null); map(null, false); return; }
  items = itemsOf(m);
  for (let a = 0; a < count(); a++) { const p = progress(m, a); T.count(keyOf(a), p.did, p.of, p.done, ''); }
  const open = on && !st.submit && st.area != null;
  const li = T.open(open ? keyOf(st.area) : 'submit');
  if (open) { li.querySelector('.task-head').append(tools); li.querySelector('.task-body').append(work); }
  tools.hidden = work.hidden = !open;
  map(m, on);
  const step = open ? stepNow(m, st.area) : null, item = open ? current(m) : null;
  if (item) st.key = item.key;
  // the area's tasks, each picked at any time, the one on pressed, each saying how far it has come
  if (open) {
    T.steps(keyOf(st.area), STEPS.map((k) => {
      const list = stepItems(m, st.area, k), done = stepDone(m, st.area, k);
      const said = k === 'missed' ? (done ? 'done' : 'to do') : list.length ? `${list.filter((x) => x.answered).length}/${list.length}` : 'none';
      return { key: k, name: STEP_NAMES[k], said, done };
    }), step, pickStep);
    $('task-back').disabled = !st.history.length;
  } else T.steps(null);
  // the step's own button: Nothing else missing while the look for what was missed is to give, Area done once every
  // task of the area is done, on whichever task is on
  const allDone = open && STEPS.every((k) => stepDone(m, st.area, k));
  const missing = open && step === 'missed' && !stepDone(m, st.area, 'missed');
  const own = missing || allDone;
  $('area-ok').hidden = !own;
  if (missing) {
    label($('area-ok'), 'Nothing else missing'); $('area-ok').disabled = false;
    $('area-ok').title = 'Nothing else missing here';
  } else if (own) {
    label($('area-ok'), 'Area done'); $('area-ok').disabled = false;
    $('area-ok').title = 'Every task here done: on to the next area';
  }
  work.querySelector('.hint').textContent = open ? { doubts: 'Is each faint line a vessel?', junctions: 'Do the vessels meet here, or only pass each other at different depths?',
    missed: 'What did the algorithm miss here?', vessels: item ? 'How wide is this vessel?' : 'Every vessel here has an answer.' }[step] : HINT;
  $('junctions-note').textContent = ''; $('widths-note').textContent = '';
  options(step === 'junctions' ? item : null);
  const was = $('task-card').firstElementChild;
  const card_ = !open ? null : step === 'missed' ? (stepDone(m, st.area, 'missed') ? null : missedCard()) : !item ? null
    : step === 'doubts' ? doubtCard(m, item) : step === 'junctions' ? junctionCard(m, item) : widthCard(m, item);
  $('task-card').replaceChildren(...(card_ ? [card_] : []));
  if (was && card_ && was.dataset.key !== card_.dataset.key && st.dir) slideIn(was, card_, st.dir);
  st.dir = 0;
  const box = open ? areaBox(m, st.area) : null;
  if (!on) { st.sel = null; MV.mark(null, null); if (MV.focusedArea()) MV.focusArea(null); keys?.report({ tagging: on, area: open, chosen: false }); heard(); return; }
  // a vessel's width is drawn as its two rims through its points' widths, a dot at each point, which a drag sets; the
  // vessel chosen on the image too
  const rims = step === 'vessels' && item && V.pixels() ? cardMark(m, item) : null, chosen = chosenMark(m);
  MV.mark(item ? (step === 'junctions' ? { node: item.id } : rims ?? { segments: item.segments }) : null, box, chosen);
  // the area alone in the main view, or the whole stack once it is left or key 4 shows it
  const focus = !!framing?.framed && box, f = MV.focusedArea();
  if (focus && (moved || !f || JSON.stringify(f.box) !== JSON.stringify(box))) MV.focusArea(box);
  else if (!focus && f) MV.focusArea(null);
  MV.widthsStep(false);
  keys?.report({ tagging: on, area: open, chosen: !!chosen });
  heard();
}
// the next junction's card slides in over the last one's, which slides out the other way
function slideIn(was, next, dir) {
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  $('task-stage').querySelectorAll('.leaving').forEach((e) => e.remove());
  const out = document.createElement('div'); out.className = 'leaving'; out.setAttribute('aria-hidden', 'true'); out.inert = true;
  out.append(was); $('task-stage').append(out);
  const t = { duration: 220, easing: 'cubic-bezier(.2,.7,.3,1)' };
  out.animate([{ transform: 'none', opacity: 1 }, { transform: `translateX(${-dir * 60}%)`, opacity: 0 }], t).finished.then(() => out.remove(), () => out.remove());
  next.animate([{ transform: `translateX(${dir * 60}%)`, opacity: 0 }, { transform: 'none', opacity: 1 }], t);
}

// What is still open, for Submit Ground Truth's checklist and the status bar's step; null with no model.
export function open() {
  const m = MV.current(); if (!m || !items) return null;
  const left = count() - areasDone(m);
  return [{ level: 'warn', grade: true, ok: !left, text: left ? `Areas: ${left} of ${count()} left` : 'Areas: every one done' }];
}

// view: the shell's 3D view; tasks: the shell's list of them; changed() hears every redraw of the tasks; submit() sends them;
// actions: the shell's keys, which press the tasks' buttons while an area is open (the study's declared actions)
// areas(map): the shell's minimap of the areas; area: the shell's current area (req/shell/analysis/area-key)
export function init(view, tasks, changed, submit, actions, areas, area) {
  areaMap = areas;
  framing = area; V = view; keys = actions; T = tasks; n = T.areas.count(); tools = $('task-tools'); work = $('task-now');
  T.list([], { pick, submit, tagging: tagged });
  T.list(null); st = fresh(); items = null; heard = changed || (() => {});
  T.areas.on(setGrid);
  // annotating from scratch starts before there is a model: the walk opens at its first area once the first one arrives
  let had = false;
  MV.onChange((m) => {
    if (!m) { st = fresh(); items = null; }
    const first = !!m && !had;
    had = !!m;
    if (first && T.tagging()) return tagged(true);
    show(false);
  });
  // a junction of the area clicked on the view, in the Junctions step, becomes the one to judge
  MV.onPick((h) => {
    const m = MV.current();
    if (!items || !MV.focusedArea() || st.area == null || h.node == null || stepNow(m, st.area) !== 'junctions') return false;
    const j = junctionsIn(m, st.area).find((x) => x.id === h.node);
    if (!j) return false;
    st.key = j.key; show(false);
    return true;
  });
  MV.onMenu(menuItems);
  MV.onChoose(chose);
  keys?.handle(CHOSEN_KEYS);
  HINT = work.querySelector('.hint').textContent;
  $('task-skip').onclick = skip;
  $('task-back').onclick = back;
  $('area-ok').onclick = stepButton;
}
// for the study's page tests, which drive it from outside
export const inspect = () => {
  const m = MV.current(), open = !!m && !!items && st.area != null && !st.submit;
  const step = open ? stepNow(m, st.area) : null;
  return { area: st.submit ? null : st.area, grid: n, focused: !!MV.focusedArea(), box: st.area != null && m ? areaBox(m, st.area) : null,
    step, key: open ? current(m)?.key ?? null : null, items: open ? stepItems(m, st.area, step).length : 0,
    junctions: open ? junctionsIn(m, st.area).map((j) => ({ key: j.key, done: j.done })) : [], point: st.point };
};
