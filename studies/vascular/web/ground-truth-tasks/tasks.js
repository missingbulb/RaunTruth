// The Ground Truth Tasks, in the panel of their own while the study makes ground truth (req/shell/study/sandbox/panels):
// the stack's tiles, a row each, then Submit. The open one is shown alone in the view, and has four tasks, each open at any
// time and in any order, one item at a time (req/vascular/truth/tasks): its doubts, its junctions, a look for what was
// missed, one answer, and each vessel's width at its points; the walk opens the first not done. Every answer is an edit of
// the model, so it is undone, saved and submitted with the rest. The walk itself, and what each answer does to it, is the
// model's (model/walk.js); this draws it, and moves it but for what is done on the view (logic.js).
import { final, progress as shareDone } from '../model/gt_actions.js';
import { hitOf, pointName, segmentName } from '../model/picks.js';
import { ioOf, modelIn, onIn, readsIn, walkOf } from '../model/io.js';
import { depthsKey } from '../model/stack_reads.js';
import * as Mo from '../model/model.js';
import { STEPS, count, current, fresh, go, isOpen, itemsAt, keyOf, nextOpen, openList, pin, progress, stepButton, stepDone, stepItems, stepNow } from '../model/walk.js';
import { ANSWERS, vesselCards } from './cards.js';
/** @import { VascularPanel, VascularSnapshot } from "../vascular_shell.js" */
/** @import { Model } from "../model/model.js" */
/** @import { JunctionItem, On, Step, VesselItem, Walk } from "../model/walk.js" */

export const watches = { tasks: ["model", "read", "why", "edits", "ui.tagging", "ui.areas", "study.walk", "study.drawing", "study.zUm", "study.reads", "study.depths", "page.image", "page.imageView", "page.flat", "page.looks"] };

// how much of the view the open tile fills
const FILL = 1 / 1.05;
const STEP_NAMES = { doubts: 'Doubts', junctions: 'Junctions', missed: 'Missed', vessels: 'Vessels' };
const ASKS = { doubts: 'Is each faint line a vessel?', junctions: 'Do the vessels meet here, or only pass each other at different depths?', missed: 'What did the algorithm miss here?' };

/** @param {VascularPanel} shell */
export function mount(shell) {
  const { $, tasks: T } = shell, w = shell.watched, tiles = T.areas, io = ioOf(shell), cards = vesselCards(shell);
  const on = /** @returns {On} */ (s = w.get()) => onIn(tiles, s.ui.areas, s.study.zUm ?? 1, readsIn(s.study.reads));
  const isTagging = () => w.get().ui.tagging;
  // Each move waits for the one before to have come back from the page, so that two keys pressed fast each act on the item
  // they find, never both on the first.
  let moves = /** @type {Promise<unknown>} */ (Promise.resolve());
  const inTurn = (/** @type {() => unknown} */ move) => { moves = shell.work.during(moves.then(move, move)); };
  // what is open as the walk stands: the tile, its step and the item asked; null on Submit, or with no model
  /** @param {VascularSnapshot} s @param {Walk} [walk] */
  function openIn(s, walk = walkOf(s)) {
    const m = modelIn(s), o = on(s);
    if (!m || !isOpen(m, walk, s.ui.tagging)) return null;
    return { m, on: o, area: /** @type {number} */ (walk.area), step: stepNow(m, walk, o), item: current(m, walk, o) };
  }

  // ---------- moving through the tiles ----------
  const reframed = (/** @type {Walk} */ walk) => ({ ...walk, reframe: walk.reframe + 1 });
  // a tile's first step not done, whatever was picked in the last
  const goTile = (/** @type {number | null} */ a) => inTurn(() => { if (modelIn(w.get()) && (a === null || (a >= 0 && a < count(on())))) go(io, on(), a); });
  const pickStep = (/** @type {string} */ s) => inTurn(() => {
    const walk = io.walk();
    if (walk.area != null && !walk.submit && STEPS.includes(/** @type {Step} */ (s))) io.set({ ...walk, step: /** @type {Step} */ (s), key: null, adjust: fresh().adjust, point: null, dir: 0 });
  });
  // the first tile not done, from the one it was on, framed anew
  const start = () => {
    const m = modelIn(w.get()), walk = io.walk();
    if (!m) return;
    const to = nextOpen(m, walk.area ?? 0, on());
    io.set(pin(m, reframed({ ...walk, area: to ?? walk.area, submit: to == null, step: null, key: null }), on()));
  };
  // Annotating starts the walk, and so does a model that comes while annotating, a run's or one loaded; another image or log, or no
  // model, leaves it where it began; another count of tiles starts it again.
  w.watch('begun', (s) => ({ image: s.page.image, m: modelIn(s), tagging: s.ui.tagging, areas: s.ui.areas }), ({ image, m, tagging, areas }, was, s) => {
    const walk = io.walk(), given = !!was && m !== was.m && ['run', 'load', 'open'].includes(s.why ?? '');
    if (was && (image !== was.image || !m || (given && s.why === 'open')) && (walk.area != null || walk.submit)) io.set(fresh(walk));
    if (!m || !tagging) return;
    if (was && areas !== was.areas && was.tagging) { io.set({ ...io.walk(), area: null }); go(io, on(), nextOpen(m, 0, on()), 0); }
    else if (!was?.tagging || !was.m || image !== was.image || given) start();
  }, { same: w.shallow });
  // the item asked stays the one asked while the model changes under it
  w.watch('pinned', (s) => ({ m: modelIn(s), walk: walkOf(s), tagging: s.ui.tagging }), ({ m, tagging }) => {
    const walk = io.walk(), pinned = m && tagging ? pin(m, walk, on()) : walk;
    if (pinned !== walk) io.set({ ...pinned, dir: 0 });
  }, { same: w.shallow });

  // ---------- a task per tile, then Submit ----------
  const hooks = {
    pick(/** @type {string} */ key) { if (key.startsWith('a')) goTile(+key.slice(1)); },
    submit() {
      const s = w.get(), m = modelIn(s), v = m && Mo.pieceCounts(m);
      if (!m || !v) return;
      shell.submitTruth({ count: s.edits, items: s.ui.tagging ? openList(m, on(s)) ?? [] : [{ level: 'warn', ok: !v.doubtful, text: v.doubtful ? `${v.doubtful} low-confidence vessel${v.doubtful === 1 ? '' : 's'} still to approve or decline` : 'Every low-confidence vessel has your verdict' }],
        empty: 'Correct the model first: approve or decline a vessel, judge a junction, do a tile or draw a missed vessel.' });
    },
    // what is picked on the view is its item of the walk (req/shell/ground-truth/selection)
    itemsOf: (/** @type {string} */ id) => itemsAt(modelIn(w.get()), hitOf(modelIn(w.get()), id), on()),
    go: (/** @type {{ task: string, step?: string | null, item: unknown }} */ x) => inTurn(() => {
      const walk = io.walk(), a = +x.task.slice(1), moved = a !== walk.area || walk.submit;
      if (!modelIn(w.get()) || !isTagging()) return;
      const next = { ...walk, area: a, submit: false, step: /** @type {Step | null} */ (x.step ?? null), key: /** @type {string} */ (x.item), adjust: fresh().adjust, point: null, dir: 0 };
      io.set(moved ? reframed(next) : next);
    }),
  };
  const rowsOf = (/** @type {number} */ n) => Array.from({ length: n * n }, (_, a) => ({ key: keyOf(a), name: `Tile ${a + 1}`, title: 'Every line, point and junction in the tile right' }));
  // the rows stand whether or not there is a model: to list none ends the annotating, which may have begun meanwhile
  w.watch('rows', (s) => s.ui.areas ?? 1, (n) => T.list(rowsOf(n), hooks));
  w.watch('some', (s) => !!modelIn(s), (some) => { $('#vm-tasks').hidden = !some; });

  /** @typedef {ReturnType<typeof progress>} Got */
  const tilesOf = (/** @type {VascularSnapshot} */ s) => { const m = modelIn(s), o = on(s); return m ? Array.from({ length: count(o) }, (_, a) => progress(m, a, o)) : null; };
  const told = (/** @type {readonly Got[] | null} */ a, /** @type {readonly Got[] | null | undefined} */ b) => a === b || JSON.stringify(a) === JSON.stringify(b);
  w.watch('counts', tilesOf, (all, was) => all?.forEach((p, a) => { const y = was?.length === all.length ? was[a] : null; if (!y || y.did !== p.did || y.of !== p.of || y.done !== p.done) T.count(keyOf(a), p.did, p.of, p.done, ''); }), { same: told });
  // the tiles on the minimap (req/shell/ground-truth/area-map); a click on the current one leaves it for the whole stack
  w.watch('map', (s) => ({ now: walkOf(s).submit ? null : walkOf(s).area, all: s.ui.tagging ? tilesOf(s) : null }), ({ now, all }) => tiles.map(all && { n: Math.sqrt(all.length), now, pick: (a) => goTile(a === now ? null : a),
    state(a) { const p = all[a]; return { mark: p.done ? 'done' : p.did ? 'part' : '', title: `Tile ${a + 1}: ${p.done ? 'done' : p.did ? `${p.did} of ${p.of} answers given` : 'not started'}${a === now ? '; click to leave it' : ''}` }; } }),
  { same: (a, b) => a.now === b?.now && told(a.all, b.all) });
  // the open tile, the page's current one, which its key T frames or leaves (req/shell/analysis/area-key)
  w.watch('framed', (s) => { const x = openIn(s), { image } = s.page; return x && image ? { box: tiles.box(x.area, s.ui.areas ?? 1, image.W, image.H).join(), reframe: walkOf(s).reframe } : null; },
    (now, was) => { if (now) tiles.current(/** @type {[number, number, number, number]} */ (now.box.split(',').map(Number)), FILL, { plain: true }); else if (was) tiles.current(null); },
    { same: (a, b) => a === b || (!!a && !!b && w.shallow(a, b)) });
  // said again with each list of tiles, which takes back what was said of the last
  /** @param {Model | null} m @returns {'done' | 'part' | 'todo' | undefined} */
  const reach = (m) => (!m ? undefined : final(m) ? 'done' : shareDone(m) > 0 ? 'part' : 'todo');
  let counted = /** @type {{ m: Model | null, state: ReturnType<typeof reach> }} */ ({ m: null, state: undefined });
  const reached = (/** @type {Model | null} */ m) => { if (m !== counted.m) counted = { m, state: reach(m) }; return counted.state; };
  w.watch('ready', (s) => ({ of: s.ui.areas, state: reached(modelIn(s)) }), ({ state }) => T.ready(!!state, state), { same: w.shallow });

  // ---------- the open tile ----------
  $('#area-ok').onclick = () => inTurn(() => stepButton(io, on()));
  $('#task-card').addEventListener('click', (e) => {
    const log = /** @type {Element} */ (e.target).closest('button')?.dataset.log;
    if (log) inTurn(() => { const x = openIn(w.get(), io.walk()); return x?.item ? ANSWERS[log]({ m: x.m, item: x.item, io, on: x.on }) : undefined; });
  });
  const OPTIONS = Object.freeze([{ key: 'options', label: "This junction's options", help: "This junction's options", icon: /** @type {const} */ ('options'), menu: [{ key: 'take-back-verdict', label: 'Take back the verdict' }] }]);
  const tooled = () => inTurn(() => {
    const x = openIn(w.get()), j = x?.step === 'junctions' ? /** @type {JunctionItem | null} */ (x.item) : null;
    return x && j?.done ? shell.gt.act({ type: Mo.checkedJunction(x.m, j.id) ? 'check-junction' : 'unclear-junction', node: j.id, on: false }) : undefined;
  });
  // the card slides in over the last one's, which slides out the other way
  /** @param {HTMLElement} was @param {HTMLElement} next @param {number} dir */
  function slideIn(was, next, dir) {
    if (document.documentElement.dataset.motion === 'off' || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const stage = $('#task-stage'), out = document.createElement('div');
    stage.querySelectorAll('.leaving').forEach((e) => e.remove());
    out.className = 'leaving'; out.setAttribute('aria-hidden', 'true'); out.inert = true;
    out.append(was); stage.append(out);
    for (const e of [out, next]) e.style.setProperty('--way', String(dir));
    next.classList.add('coming');
    out.onanimationend = out.onanimationcancel = () => out.remove(); // ends with animations off: none starts then, as above, and one turned off on the way is canceled
    next.onanimationend = next.onanimationcancel = () => next.classList.remove('coming'); // ends with animations off: as the one leaving does
  }
  // the walk's move the card was last drawn for: a card slides in once, as the walk asks
  let drawnFor = -1, wrote = '';
  /** @param {VascularSnapshot} s */
  function show(s) {
    const walk = walkOf(s), x = openIn(s);
    T.tools(x && keyOf(x.area), x?.step === 'junctions' && /** @type {JunctionItem | null} */ (x.item)?.done ? OPTIONS : null, tooled);
    $('#task-now').hidden = !x;
    T.open(x ? { task: keyOf(x.area), step: x.step, item: x.item?.key ?? null } : s.ui.tagging && modelIn(s) ? { task: 'submit', item: null } : null);
    if (!x) { T.steps(null); wrote = ''; drawnFor = walk.moves; $('#task-card').replaceChildren(); return; }
    const { m, area, step, item } = x, looked = stepDone(m, area, 'missed', x.on);
    // the tile's tasks, each picked at any time, the one on pressed, each saying how far it has come
    T.steps(keyOf(area), STEPS.map((key) => {
      const list = stepItems(m, area, key, x.on), done = stepDone(m, area, key, x.on);
      return { key, name: STEP_NAMES[key], said: key === 'missed' ? (done ? 'done' : 'to do') : list.length ? `${list.filter((i) => i.answered).length}/${list.length}` : 'none', done };
    }), step, pickStep);
    // the step's own button: Nothing else missing while the look for what was missed is to give, Tile done once every task
    // of the tile is, on whichever is on
    const ok = /** @type {HTMLButtonElement} */ ($('#area-ok')), missing = step === 'missed' && !looked, all = STEPS.every((key) => stepDone(m, area, key, x.on));
    ok.hidden = !missing && !all;
    const text = missing ? 'Nothing else missing' : 'Tile done';
    if (ok.firstChild?.textContent?.trim() !== text) { if (ok.firstChild?.nodeType === Node.TEXT_NODE) ok.firstChild.textContent = text; else ok.prepend(text); }
    ok.dataset.help = missing ? 'Nothing else missing here' : 'Every task here done: on to the next area';
    const hint = /** @type {Element} */ ($('#task-now').querySelector('.hint')), asks = step === 'vessels' ? (item ? 'How wide is this vessel?' : 'Every vessel here has an answer.') : ASKS[step];
    if (hint.textContent !== asks) hint.textContent = asks;
    // until the widths a card asks are read off the stack the last one stands, its buttons waiting too
    $('#task-card').inert = !cards.read(m, step, item, x.on);
    if ($('#task-card').inert) return;
    const card = cards.card(m, step, item, walk, x.on, looked), was = /** @type {HTMLElement | null} */ ($('#task-card').firstElementChild), dir = walk.moves !== drawnFor ? walk.dir : 0;
    drawnFor = walk.moves;
    if ((card?.text ?? '') === wrote) return;
    wrote = card?.text ?? '';
    const next = card && /** @type {HTMLElement} */ (shell.nodeOf(card));
    // the same item's card is brought up to date in place; another slides in
    if (was && next && was.dataset.key === next.dataset.key) shell.replaceChanged(was, ...next.childNodes);
    // redrawn whole: another item's card
    else { $('#task-card').replaceChildren(...(next ? [next] : [])); if (was && next && dir) slideIn(was, next, dir); }
  }
  w.watch('box', (s) => ({ m: modelIn(s), walk: walkOf(s), tagging: s.ui.tagging, areas: s.ui.areas, zUm: s.study.zUm, reads: s.study.reads }), (_now, _was, s) => show(s), { same: w.shallow });
  // the card's pictures, drawn again as what they show changes
  w.watch('pictures', (s) => { const x = openIn(s), item = x?.step === 'doubts' || x?.step === 'junctions' ? x.item : null; return { m: item && x?.m, key: item?.key ?? '', step: x?.step ?? '', deep: item && x?.step === 'junctions' ? s.study.depths?.[depthsKey(/** @type {JunctionItem} */ (item))] ?? null : null, image: s.page.image, view: s.page.imageView, looks: s.page.looks }; }, (_now, _was, s) => {
    const x = openIn(s), card = $('#task-card').firstElementChild, { image, looks } = s.page;
    if (x?.item && card && image && (x.step === 'doubts' || x.step === 'junctions')) shell.work.during(cards.draw(card, x.m, x.step, x.item, { image, crop: shell.crop, look: (key) => looks[key]?.colour ?? '' }, s.study.depths ?? {}));
  }, { same: w.shallow });

  // ---------- on the view ----------
  w.watch('drawing', (s) => !!s.study.drawing, (drawing) => { if (drawing && (w.get().page.imageView || w.get().page.flat)) shell.view.plain(); $('#draw-note').textContent = drawing ? 'Click along the vessel, a point at a time; each point goes to the brightest spot under the pointer. Click an existing vessel, press Enter or Escape to end. Undo takes back a point.' : ''; });
  // the states the keys wait on (req/shell/image/keys), wired by the page from study.json's actions
  /** @param {"accepted" | "rejected"} verdict */
  const says = (verdict) => () => w.set({ said: Object.freeze({ verdict }) });
  shell.actions.handle({ accept: says('accepted'), decline: says('rejected') });
  w.watch('keys', (s) => ({ tagging: s.ui.tagging, area: !!openIn(s) }), (k) => shell.actions.report(k), { same: w.shallow });
}
