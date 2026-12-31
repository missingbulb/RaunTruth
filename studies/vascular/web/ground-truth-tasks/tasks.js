// The Ground Truth Tasks, in the left bar while the study makes ground truth: the stack's areas, a row each, then
// Submit. An area is open only while the owner annotates (req/shell/annotate/choice); then the main view shows it alone
// and the box lists its four tasks, each open at any time and in any order, one item at a time
// (req/vascular/truth/tasks): its doubts (each low-confidence vessel kept or rejected), its junctions (each a junction, a
// crossing, or can't tell), a look for what was missed, one answer, and each vessel's width at its points; the walk
// opens the first not done. The areas float as a map over the view meanwhile. Every answer is an edit of the model, so
// it is undone, saved and submitted with the rest. The walk itself, and what each answer does to it, is the model's
// (walk.js); this draws it, from the shell's watched state.
import * as Mo from '../model/model.js';
import { modelOf } from '../model/seen.js';
import {
  STEPS, agreed, algorithmUm, answered, cannotTell, count, current, focusOf, go, ids, ioOf, itemsAt, junctionsIn, keyOf, nextOpen,
  onOf, pin, pointNow, progress, range, step, stepButton, stepDone, stepItems, stepNow, stepped, areaBox, fresh,
} from '../model/walk.js';
import { STEP_UM } from '../model/widths.js';
import { junctionPicture, junctionArms, vesselPicture } from './item_pictures.js';
/** @import { Model } from "../model/model.js" */
/** @import { BothAction, PageAction } from "../model/gt_actions.js" */
/** @import { Hit } from "../model/drawing.js" */
/** @import { Io, JunctionItem, On, Step, StepItem, VesselItem, Walk } from "../model/walk.js" */
/** @import { VascularPart } from "../vascular.js" */
/** @import { TaskItem } from "../../../../web/study/study_contract.js" */

/** @typedef {{ readonly io: Io, zScale(): number, answered(action: PageAction | BothAction): void }} CardLend */

const $ = (/** @type {string} */ id) => /** @type {HTMLElement} */ (document.getElementById(id));
// a junction's picture, as wide as the box, and no narrower than this
const MIN_PX = 160;
const STEP_NAMES = { doubts: 'Doubts', junctions: 'Junctions', missed: 'Missed', vessels: 'Vessels' };

// ---------- the box's cards ----------
const label = (/** @type {HTMLElement} */ b, /** @type {string} */ text) => { if (b.firstChild?.nodeType === 3) { if (/** @type {string} */ (b.firstChild.textContent).trim() !== text) b.firstChild.textContent = text; } else b.prepend(text); };
// log: the button's name in the page's log
const button = (/** @type {string} */ label, /** @type {string} */ log, /** @type {() => void} */ fn, cls = '') => { const b = document.createElement('button'); b.type = 'button'; b.dataset.log = log; b.textContent = label; if (cls) b.className = cls; b.onclick = fn; return b; };
// the shell's el (shell.el), taken as the box mounts
/** @type {VascularPart['el'] | null} */
let el = null;
const boxPx = () => Math.max(MIN_PX, Math.round($('gt-tasks').clientWidth || 280));
/** @param {...HTMLElement} bs */
function verdicts(...bs) { const acts = /** @type {VascularPart['el']} */ (el)('div', { className: 'verdict' }); acts.append(...bs); return acts; }

// k: what a card's answers reach, {answered(action), zScale}
/**
 * @param {CardLend} k
 * @param {Model} m
 * @param {VesselItem} v
 */
function doubtCard(k, m, v) {
  const card = /** @type {VascularPart['el']} */ (el)('div', { className: 'task-card' }), cv = document.createElement('canvas'), px = boxPx();
  card.dataset.key = v.key; cv.style.width = cv.style.height = px + 'px';
  requestAnimationFrame(() => vesselPicture(cv, m, v, px));
  const keep = button('Keep', 'keep', () => k.answered({ type: 'decide', segments: ids(m, v), verdict: 'accepted' }), 'yes');
  const reject = button('Reject', 'reject', () => k.answered({ type: 'decide', segments: ids(m, v), verdict: 'rejected' }), 'no');
  keep.dataset.help = 'A vessel: keep it in the model'; reject.dataset.help = 'Not a vessel: leave it out';
  card.append(cv, /** @type {VascularPart['el']} */ (el)('p', { className: 'note' }, `Low confidence · ${v.length.toFixed(0)} µm`), verdicts(keep, reject));
  return card;
}

/**
 * @param {CardLend} k
 * @param {Model} m
 * @param {JunctionItem} j
 */
function junctionCard(k, m, j) {
  const card = /** @type {VascularPart['el']} */ (el)('div', { className: 'task-card' }), px = Math.floor(boxPx() / 2) - 3, pics = /** @type {VascularPart['el']} */ (el)('div', { className: 'pics' });
  card.dataset.key = j.key;
  const arms = junctionArms(m, j);
  for (const byDepth of [false, true]) {
    const wrap = /** @type {VascularPart['el']} */ (el)('div', { className: 'pic' }), cv = document.createElement('canvas');
    cv.style.width = cv.style.height = px + 'px';
    requestAnimationFrame(() => junctionPicture(cv, m, j, px, byDepth));
    wrap.append(cv);
    if (byDepth) for (const a of arms) {
      const t = /** @type {VascularPart['el']} */ (el)('span', { className: 'arm-z' }, `${a.z_um.toFixed(0)} µm`);
      // kept inside the picture, so no label is cut at its edge
      const clamp = (/** @type {number} */ f) => Math.min(Math.max(f, .14), .86);
      t.style.left = `${(clamp(a.at[0]) * 100).toFixed(1)}%`; t.style.top = `${(clamp(a.at[1]) * 100).toFixed(1)}%`;
      wrap.append(t);
    }
    pics.append(wrap);
  }
  const yes = button('Junction', 'junction', () => k.answered({ type: 'check-junction', node: j.id, on: true }), 'yes');
  // a crossing is a finding, not a rejection: neutral, though J presses it as the box's second answer
  const no = button('They cross', 'cross', () => k.answered({ type: 'split-junction', node: j.id, zScale: k.zScale() }), 'no neutral');
  const unclear = button("Can't tell", 'unclear', () => k.answered({ type: 'unclear-junction', node: j.id, on: true }), 'unclear');
  yes.dataset.help = 'Three or more vessels really meet here'; no.dataset.help = 'The vessels only pass each other at different depths: split them';
  unclear.dataset.help = 'Neither can be told: kept apart and left out of the score';
  card.append(pics, /** @type {VascularPart['el']} */ (el)('p', { className: 'note' }, 'As the image shows it, and coloured by depth: red the first slice, blue the last. Each arm\'s depth where it leaves.'), verdicts(yes, no, unclear));
  return card;
}

function missedCard() {
  const card = /** @type {VascularPart['el']} */ (el)('div', { className: 'task-card' });
  card.dataset.key = 'missed';
  card.append(/** @type {VascularPart['el']} */ (el)('p', {}, 'Look over the tile for vessels the algorithm missed. Right-click the image where one runs to draw it.'));
  return card;
}

// a vessel's width card (req/vascular/model/point-widths, req/vascular/truth/widths): its points' widths at half height
// beside the algorithm's, and the widths an answer records
/**
 * @param {CardLend} k
 * @param {Model} m
 * @param {VesselItem} v
 * @param {Walk} walk
 * @param {On} on
 */
function widthCard(k, m, v, walk, on) {
  const card = /** @type {VascularPart['el']} */ (el)('div', { className: 'task-card' });
  card.dataset.key = v.key;
  if (!on.read) { card.append(/** @type {VascularPart['el']} */ (el)('p', { className: 'note' }, 'The stack is not loaded yet.')); return card; }
  const now = v.points.map((id) => pointNow(m, v, id, walk, on)), facts = /** @type {VascularPart['el']} */ (el)('p', { className: 'facts' });
  const half = range(now.map((x) => x.measured)), algo = range(v.points.map((id) => algorithmUm(m, id, v)));
  const said = v.said.some(Mo.measured) ? ` · said ${range(v.said.map((w) => (Mo.measured(w) ? w.um : null)))}` : v.said.some((w) => w?.how === 'unclear') ? " · said can't tell" : '';
  const measured = /** @type {VascularPart['el']} */ (el)('span', {}, half ? `Half height ${half}` : 'No clear edges');
  measured.id = 'w-measured'; measured.dataset.um = JSON.stringify(now.map((x) => x.measured));
  const est = /** @type {VascularPart['el']} */ (el)('span', {}, !v.drawn && algo ? ` · algorithm ${algo}` : ' · drawn by you'); est.id = 'w-estimate';
  facts.append(measured, est, said);
  if (now.some((x, i) => x.measured != null && algorithmUm(m, v.points[i], v) != null && Math.abs(x.measured - /** @type {number} */ (algorithmUm(m, v.points[i], v))) / x.measured > .15)) facts.append(/** @type {VascularPart['el']} */ (el)('strong', {}, ' · more than 15% apart'));
  const sel = stepped(v, walk), shown = sel.map((id) => now[v.points.indexOf(id)]);
  const width = /** @type {VascularPart['el']} */ (el)('p', { className: 'w-now' }, shown.some((x) => x.um != null) ? `Width ${range(shown.map((x) => x.um))}` : 'Width ?'); width.id = 'w-um';
  width.dataset.um = JSON.stringify(Object.fromEntries(v.points.map((id, i) => [id, now[i].um])));
  const agree = button('Agree', 'agree', () => agreed(k.io, on, /** @type {Model} */ (k.io.model()), v), 'yes');
  agree.disabled = !now.some((x) => x.um != null);
  const not = button('Not a vessel', 'not-a-vessel', () => k.answered(!v.drawn ? { type: 'decide', segments: ids(m, v), verdict: 'rejected' } : { type: 'delete-segment', segments: ids(m, v) }), 'no');
  const unclear = button("Can't tell", 'unclear', () => cannotTell(k.io, on, /** @type {Model} */ (k.io.model()), v), 'unclear');
  const by = (/** @type {number | null} */ d) => () => step(k.io, on, /** @type {Model} */ (k.io.model()), v, d);
  const narrower = button('−', 'narrower', by(-STEP_UM)), wider = button('+', 'wider', by(STEP_UM));
  const reset = button('Reset', 'reset', by(null));
  narrower.id = 'w-narrower'; wider.id = 'w-wider'; reset.id = 'w-reset';
  reset.disabled = !sel.some((id) => walk.adjust[id]); narrower.disabled = shown.every((x) => x.um == null || x.um <= STEP_UM); wider.disabled = shown.every((x) => x.um == null);
  narrower.dataset.help = '0.25 µm narrower'; wider.dataset.help = '0.25 µm wider'; reset.dataset.help = 'The width at half height again';
  const steps = /** @type {VascularPart['el']} */ (el)('div', { className: 'verdict steps' }); steps.append(narrower, wider, reset);
  card.append(facts, width, verdicts(agree, not, unclear), steps);
  return card;
}
// the next card slides in over the last one's, which slides out the other way; at once while the page is still
/**
 * @param {Element} was
 * @param {HTMLElement} next
 * @param {number} dir
 * @param {Pick<VascularPart, 'still' | 'timing'>} motion
 */
function slideIn(was, next, dir, { still, timing }) {
  if (still()) return;
  $('task-stage').querySelectorAll('.leaving').forEach((e) => e.remove());
  const out = document.createElement('div'); out.className = 'leaving'; out.setAttribute('aria-hidden', 'true'); out.inert = true;
  out.append(was); $('task-stage').append(out);
  const t = timing('slide');
  out.animate([{ transform: 'none', opacity: 1 }, { transform: `translateX(${-dir * 60}%)`, opacity: 0 }], t).finished.then(() => out.remove(), () => out.remove());
  next.animate([{ transform: `translateX(${dir * 60}%)`, opacity: 0 }, { transform: 'none', opacity: 1 }], t);
}

// The tasks on the shell's list (shell.tasks), drawn from the watched state; submit() sends them.
/**
 * @param {VascularPart} shell
 * @param {() => void} submit
 */
export function tasksBox(shell, submit) {
  el = shell.el;
  const T = shell.tasks, w = shell.watched, V = shell.viewer.three, io = ioOf(shell), on = () => onOf(shell);
  const tools = $('task-tools'), work = $('task-now'), HINT = /** @type {Element} */ (work.querySelector('.hint')).textContent;
  const walkNow = () => w.get().study.walk, model = () => modelOf(w.get());
  const k = { io, zScale: () => V.S.zs, answered: (/** @type {PageAction | BothAction} */ action) => answered(io, on(), action) };
  const reframed = (/** @type {Walk} */ walk) => Object.freeze({ ...walk, reframe: walk.reframe + 1 });

  // ---------- moving through the areas ----------
  // an area's row, or its square on the map: that area
  /** @param {string} key */
  function pick(key) { const a = +String(key).slice(1); if (String(key)[0] === 'a' && a >= 0 && a < count(on())) go(io, on(), a); }
  function setGrid() {
    const m = model();
    if (!m) return;
    io.set(Object.freeze({ ...walkNow(), area: null }));
    go(io, on(), nextOpen(m, 0, on()), 0);
  }
  // a task of the area picked from its list, whatever is done
  /** @param {string} s */
  function pickStep(s) {
    const walk = walkNow();
    if (walk.area == null || walk.submit || !STEPS.includes(/** @type {Step} */ (s))) return;
    io.set(Object.freeze({ ...walk, step: /** @type {Step} */ (s), key: null, adjust: fresh().adjust, point: null, dir: 0 }));
  }
  // tagging started: the walk's first area not done, from the one it was on, framed anew; stopped: the whole stack
  /** @param {boolean} now */
  function tagged(now) {
    const m = model();
    if (!m) return;
    let walk = walkNow();
    if (now) {
      const to = nextOpen(m, walk.area ?? 0, on());
      walk = reframed({ ...walk, area: to ?? walk.area, submit: to == null, step: null, key: null });
      io.set(pin(m, walk, on()));
    }
    io.offer?.(now && walk.area != null && !walk.submit);
  }
  // one of the items the view's pick made the open item: its area, its step and itself
  /** @param {TaskItem} picked */
  function goItem({ task, step: s, item }) {
    const walk = walkNow(), a = +String(task).slice(1);
    if (!model()) return;
    const moved = a !== walk.area || walk.submit;
    const next = { ...walk, area: a, submit: false, step: /** @type {Step | null} */ (s), key: /** @type {string} */ (item), adjust: fresh().adjust, point: null, dir: 0 };
    io.set(moved ? reframed(next) : Object.freeze(next));
    if (moved) io.offer?.(true);
  }
  // the open item, {task, step, item}; null on Submit or with no model
  function openItem() {
    const m = model(), walk = walkNow();
    if (!m || walk.area == null || walk.submit) return null;
    return { task: keyOf(walk.area), step: stepNow(m, walk, on()), item: current(m, walk, on())?.key ?? null };
  }
  const rows = () => Array.from({ length: count(on()) }, (_, a) => ({ key: keyOf(a), name: `Tile ${a + 1}`, title: 'Every line, point and junction in the tile right' }));
  T.list([], { pick, submit, tagging: tagged, itemsOf: (h) => itemsAt(model(), /** @type {Hit} */ (h), on()), go: goItem, current: openItem });
  T.list(null);
  T.areas.on(setGrid);
  $('area-ok').onclick = () => stepButton(io, on());
  // what a click answered is drawn before the click is over, so the next click lands on the next card
  document.addEventListener('click', () => w.flush(), { signal: shell.signal });

  // the areas on the shell's minimap while tagging, as the field is laid out (req/shell/ground-truth/area-map): each
  // done, partly judged or not started, the current one marked; a click opens it, and on the current one leaves it for
  // no area at all, the whole stack in view
  /**
   * @param {Model | null} m
   * @param {Walk} [walk]
   * @param {boolean} [tagging]
   */
  function map(m, walk, tagging) {
    if (!m || !tagging) return shell.viewer.areaMap(null);
    const now = /** @type {Walk} */ (walk).submit ? null : /** @type {Walk} */ (walk).area;
    shell.viewer.areaMap({ n: /** @type {number} */ (T.areas.count()), now, pick: (/** @type {number} */ a) => go(io, on(), a === now ? null : a), state(/** @type {number} */ a) {
      const p = progress(m, a, on());
      return { mark: p.done ? 'done' : p.did ? 'part' : '', title: `Tile ${a + 1}: ${p.done ? 'done' : p.did ? `${p.did} of ${p.of} answers given` : 'not started'}${a === now ? '; click to leave it' : ''}` };
    } });
  }
  // the current junction's options, under the cogwheel
  /** @param {JunctionItem | null} j */
  function options(j) {
    /** @type {HTMLButtonElement[]} */
    const out = [];
    const item = (/** @type {string} */ text, /** @type {() => void} */ fn) => { const b = button(text, 'take-back-verdict', () => { /** @type {HTMLDetailsElement} */ ($('task-menu')).open = false; fn(); }); b.className = 'item'; out.push(b); };
    if (j?.done) item('Take back the verdict', () => io.act({ type: 'check-junction', node: j.id, on: false }));
    // redrawn whole: one option at most, in a menu its click closes
    $('task-opts').replaceChildren(...out);
    $('task-menu').hidden = !out.length;
  }

  // ---------- the box, drawn ----------
  // the walk the box was last drawn for: a card slides in once, as the walk asks
  let drawnFor = /** @type {Walk | null} */ (null), listed = false;
  /** @param {{ m: Model | null, walk: Walk, tagging: boolean }} now */
  function show({ m, walk, tagging }) {
    const o = on(), dir = walk !== drawnFor ? walk.dir : 0;
    drawnFor = walk;
    $('vm-tasks').hidden = !m;
    // rows made anew for another grid take what was on the open one with them
    $('vm-tasks').append(tools, work);
    // the list goes, and tagging with it, as the model does; annotating from scratch waits for one
    if (m) T.list(rows()); else if (listed) T.list(null);
    listed = !!m;
    if (!m) { shell.actions.report({ tagging, area: false }); map(null); return; }
    for (let a = 0; a < count(o); a++) { const p = progress(m, a, o); T.count(keyOf(a), p.did, p.of, p.done, ''); }
    const open = tagging && !walk.submit && walk.area != null;
    const li = T.open(open ? keyOf(walk.area) : 'submit');
    if (open) { /** @type {Element} */ (/** @type {HTMLLIElement} */ (li).querySelector('.task-head')).append(tools); /** @type {Element} */ (/** @type {HTMLLIElement} */ (li).querySelector('.task-body')).append(work); }
    tools.hidden = work.hidden = !open;
    map(m, walk, tagging);
    const s = open ? stepNow(m, walk, o) : null, item = open ? current(m, walk, o) : null;
    // the area's tasks, each picked at any time, the one on pressed, each saying how far it has come
    if (open) {
      T.steps(keyOf(walk.area), STEPS.map((key) => {
        const list = stepItems(m, /** @type {number} */ (walk.area), key, o), done = stepDone(m, /** @type {number} */ (walk.area), key, o);
        const said = key === 'missed' ? (done ? 'done' : 'to do') : list.length ? `${list.filter((x) => x.answered).length}/${list.length}` : 'none';
        return { key, name: STEP_NAMES[key], said, done };
      }), s, pickStep);
    } else T.steps(null);
    // the step's own button: Nothing else missing while the look for what was missed is to give, Area done once every
    // task of the area is done, on whichever task is on
    const allDone = open && STEPS.every((key) => stepDone(m, /** @type {number} */ (walk.area), key, o));
    const missing = open && s === 'missed' && !stepDone(m, walk.area, 'missed', o);
    const own = missing || allDone;
    $('area-ok').hidden = !own;
    if (missing) {
      label($('area-ok'), 'Nothing else missing'); /** @type {HTMLButtonElement} */ ($('area-ok')).disabled = false;
      $('area-ok').dataset.help = 'Nothing else missing here';
    } else if (own) {
      label($('area-ok'), 'Tile done'); /** @type {HTMLButtonElement} */ ($('area-ok')).disabled = false;
      $('area-ok').dataset.help = 'Every task here done: on to the next area';
    }
    /** @type {Element} */ (work.querySelector('.hint')).textContent = open ? { doubts: 'Is each faint line a vessel?', junctions: 'Do the vessels meet here, or only pass each other at different depths?',
      missed: 'What did the algorithm miss here?', vessels: item ? 'How wide is this vessel?' : 'Every vessel here has an answer.' }[/** @type {Step} */ (s)] : HINT;
    $('junctions-note').textContent = ''; $('widths-note').textContent = '';
    options(s === 'junctions' ? /** @type {JunctionItem | null} */ (item) : null);
    const was = $('task-card').firstElementChild;
    const card = !open ? null : s === 'missed' ? (stepDone(m, walk.area, 'missed', o) ? null : missedCard()) : !item ? null
      : s === 'doubts' ? doubtCard(k, m, /** @type {VesselItem} */ (item)) : s === 'junctions' ? junctionCard(k, m, /** @type {JunctionItem} */ (item)) : widthCard(k, m, /** @type {VesselItem} */ (item), walk, o);
    // the same task's card is brought up to date in place; another slides in
    if (was && card && /** @type {HTMLElement} */ (was).dataset.key === card.dataset.key) shell.replaceChanged($('task-card'), card);
    // redrawn whole: another task's card; the same one's is brought up to date above
    else $('task-card').replaceChildren(...(card ? [card] : []));
    if (was && card && /** @type {HTMLElement} */ (was).dataset.key !== card.dataset.key && dir) slideIn(was, card, dir, shell);
    shell.actions.report({ tagging, area: open });
  }
  w.watch('box', (s) => ({ m: modelOf(s), walk: s.study.walk, tagging: s.ui.tagging, areas: s.ui.areas, pixels: !!V.pixels() }), (now) => {
    // the item asked stays the one asked while the model changes under it
    const pinned = now.m && pin(now.m, now.walk, on());
    if (pinned && pinned !== now.walk) return w.set({ walk: Object.freeze({ ...pinned, dir: 0 }) });
    show(now);
  }, { same: w.shallow });

  // annotating from scratch starts before there is a model, or on the study's empty one: the walk opens at its first area
  // not done once a model arrives, and again on another one (a run's, one loaded); none leaves the walk where it began
  w.watch('model', (s) => modelOf(s), (m, was, s) => {
    if (!m) { if (s.study.walk.area != null || s.study.walk.submit) w.set({ walk: fresh(s.study.walk) }); return; }
    if ((!was || s.why === 'run' || s.why === 'load') && s.ui.tagging) tagged(true);
  });

  // for the study's page tests, which drive it from outside
  return () => {
    const s = w.get(), m = modelOf(s), walk = s.study.walk, o = on(), open = !!m && walk.area != null && !walk.submit;
    const st = open ? stepNow(m, walk, o) : null;
    return { area: walk.submit ? null : walk.area, grid: T.areas.count(), focused: !!focusOf(m, walk, s.ui.tagging, shell.area.framed, o),
      box: walk.area != null && m ? areaBox(m, walk.area, o) : null,
      step: st, key: open ? current(m, walk, o)?.key ?? null : null, items: open ? stepItems(m, walk.area, /** @type {Step} */ (st), o).length : 0,
      junctions: open ? junctionsIn(m, walk.area, o).map((j) => ({ key: j.key, done: j.done })) : [], point: walk.point };
  };
}
