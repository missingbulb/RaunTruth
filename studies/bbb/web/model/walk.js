// The BBB Leakage study's walk (req/bbb/truth/tasks, req/bbb/truth/walk-pure): the tasks as one walk, area by area, and
// where it stands next, from the model, the field its areas cut and the page's view state alone. Where the walk stands
// is the view state's task (the step's key), selected (its item), area (its area), and the study's own started (whether
// it has begun), back (the keys gone through, newest last), moved (how many times the tagger moved it) and frame
// (whether the last move enters an area, which the image frames). A move is a patch of those keys.
import { covered, final, hintOf } from "./gt_actions.js";
/** @import { Model, Item, Fragment } from "./gt_actions.js" */
/** @import { Field } from "./fragments.js" */
/** @import { TruthCheck } from "../../../../web/study/study_contract.js" */
/**
 * @typedef {"cand" | "missed"} StepKind
 * @typedef {{readonly key: string, readonly a: number, readonly t: StepKind, readonly c?: Item, readonly done: boolean}} Step
 * @typedef {{readonly task: string | null, readonly area: number | null, readonly tagging: boolean}} WalkUi
 * @typedef {{readonly started: boolean, readonly back: readonly string[], readonly moved: number, readonly frame: boolean}} WalkView
 * @typedef {{task?: string | null, selected?: string | null, area?: number | null, started?: boolean, back?: readonly string[], moved?: number, frame?: boolean}} WalkPatch
 * @typedef {{readonly a: number, readonly n: number | null, readonly did: number | null, readonly of: number, readonly done: boolean, readonly cands: number, readonly candsDone: number, readonly checked: boolean}} AreaProgress
 */

/** @type {readonly never[]} */
const NONE = Object.freeze([]);

// the view state of a walk not begun
export const restart = Object.freeze({ task: null, started: false, back: NONE });

// The steps, area by area, so a whole region of the stack is done before the next: in each area its fragments, those the
// run gave a hint on first, then the vessels added there, each top to bottom, and last the area's check. Each step: {key, a,
// t, c, done}, key "c:<item>" or "a:<area>", t "cand" or "missed". The same model and field give the same list.
/** @type {WeakMap<Model, Map<string, readonly Step[]>>} */
const made = new WeakMap();
/** @param {Model | null} model @param {Field | null} field @returns {readonly Step[]} */
export function walk(model, field) {
  if (!model || !field) return NONE;
  const key = `${field.n} ${field.W} ${field.H}`;
  let byField = made.get(model);
  if (!byField) made.set(model, (byField = new Map()));
  if (!byField.has(key)) byField.set(key, steps(model, field));
  return /** @type {readonly Step[]} */ (byField.get(key));
}
/** @param {Item} p @param {Item} q */
const downward = (p, q) => p.y - q.y || p.x - q.x;
/** @param {Model} m @param {Field} field @returns {readonly Step[]} */
function steps(m, field) {
  const by = Array.from({ length: field.count }, () => ({ hinted: /** @type {Fragment[]} */ ([]), rest: /** @type {Fragment[]} */ ([]), added: /** @type {Item[]} */ ([]) }));
  for (const f of m.fragments) by[field.areaOf(f)][hintOf(m, f.id) ? "hinted" : "rest"].push(f);
  for (const v of m.added) by[field.areaOf(v)].added.push(v);
  /** @type {Step[]} */
  const out = [];
  by.forEach((g, a) => {
    for (const f of [...g.hinted.sort(downward), ...g.rest.sort(downward)]) out.push(Object.freeze({ key: "c:" + f.id, a, t: /** @type {StepKind} */ ("cand"), c: f, done: !!f.verdict }));
    for (const v of g.added.sort(downward)) out.push(Object.freeze({ key: "c:" + v.id, a, t: /** @type {StepKind} */ ("missed"), c: v, done: true }));
    out.push(Object.freeze({ key: "a:" + a, a, t: /** @type {StepKind} */ ("missed"), done: areaChecked(m, field, a) }));
  });
  return Object.freeze(out);
}

// whether every pixel of area a is checked for missed vessels
/** @param {Model | null} model @param {Field | null} field @param {number} a @returns {boolean} */
export const areaChecked = (model, field, a) => !!model && !!field && covered(model.checked, field.box(a));

// the walk's next step not done after key (from the start when key is null), else null
/** @param {readonly Step[]} w @param {string | null} key @returns {Step | null} */
export function nextOpen(w, key) {
  const k = w.findIndex((x) => x.key === key);
  return [...w.slice(k + 1), ...w.slice(0, Math.max(k, 0))].find((x) => !x.done && x.key !== key) || null;
}

// going to a step sets its item, its area and what Back returns to; none, Save. remember: whether Back comes back here
/** @param {readonly Step[]} w @param {string | null | undefined} key @param {WalkUi} ui @param {WalkView} study @param {{remember?: boolean}} [opts] @returns {WalkPatch} */
export function goTo(w, key, ui, study, { remember = true } = {}) {
  const x = (key && w.find((y) => y.key === key)) || null, to = x ? x.key : null;
  return {
    task: to, selected: x?.c ? x.c.id : null, area: x ? x.a : null, started: true,
    back: remember && ui.task && ui.task !== to ? Object.freeze([...study.back, ui.task]) : study.back,
    moved: study.moved + 1, frame: !!x && (x.a !== ui.area || !x.c),
  };
}

// on to the next step not done
/** @param {Model | null} model @param {Field | null} field @param {WalkUi} ui @param {WalkView} study @returns {WalkPatch} */
export const moveOn = (model, field, ui, study) => { const w = walk(model, field); return goTo(w, nextOpen(w, ui.task)?.key ?? null, ui, study); };

// Skip: on to the next step not done, leaving this one; none, nowhere
/** @param {Model | null} model @param {Field | null} field @param {WalkUi} ui @param {WalkView} study @returns {WalkPatch | null} */
export function skip(model, field, ui, study) {
  const w = walk(model, field), x = nextOpen(w, ui.task);
  return x ? goTo(w, x.key, ui, study) : null;
}

// Back: the step before, passing over one gone (an added vessel removed)
/** @param {Model | null} model @param {Field | null} field @param {WalkUi} ui @param {WalkView} study @returns {WalkPatch} */
export function back(model, field, ui, study) {
  const w = walk(model, field), left = [...study.back];
  while (left.length) {
    const k = left.pop();
    if (w.some((x) => x.key === k)) return goTo(w, k, ui, { ...study, back: Object.freeze(left) }, { remember: false });
  }
  return { back: NONE };
}

// area a: its first step not done, else its last
/** @param {Model | null} model @param {Field | null} field @param {number} a @param {WalkUi} ui @param {WalkView} study @returns {WalkPatch} */
export function goArea(model, field, a, ui, study) {
  const w = walk(model, field), s = w.filter((x) => x.a === a), x = s.find((y) => !y.done) || s.at(-1);
  return goTo(w, x ? x.key : null, ui, study);
}

// the walk's area's fragments ("cand") or its check ("missed"): the first not done, else the first; none, nowhere
/** @param {Model | null} model @param {Field | null} field @param {StepKind} t @param {WalkUi} ui @param {WalkView} study @returns {WalkPatch | null} */
export function goAreaStep(model, field, t, ui, study) {
  const w = walk(model, field), s = w.filter((x) => x.a === ui.area && x.t === t), x = s.find((y) => !y.done) || s[0];
  return x ? goTo(w, x.key, ui, study) : null;
}

// Where the walk stands once the model or the tagging changed, null where it stands right: tagging, a walk not begun
// begins at its first step not done; a step gone (an added vessel removed) goes on from its area's check
/** @param {Model | null} model @param {Field | null} field @param {WalkUi} ui @param {WalkView} study @returns {WalkPatch | null} */
export function settle(model, field, ui, study) {
  if (!model || !field) return null;
  const w = walk(model, field);
  if (ui.tagging && !study.started) {
    const x = nextOpen(w, null);
    return { task: x ? x.key : null, selected: x?.c ? x.c.id : null, area: x ? x.a : null, started: true, moved: study.moved + 1, frame: true };
  }
  if (ui.task && !w.some((x) => x.key === ui.task)) return { task: "a:" + ui.area, selected: null };
  return null;
}

// how far each area has got: [{a, n, did, of, done, cands, candsDone, checked}], did null while there is no walk; the
// same objects for the areas that did not change
/** @param {readonly Step[]} w @param {number | null} n @param {readonly AreaProgress[]} [was] @returns {readonly AreaProgress[]} */
export function areas(w, n, was = NONE) {
  const count = n == null ? 0 : n * n, out = /** @type {AreaProgress[]} */ ([]);
  for (let a = 0; a < count; a++) {
    const s = w.filter((x) => x.a === a), cands = s.filter((x) => x.t === "cand");
    const now = { a, n, did: w.length ? s.filter((x) => x.done).length : null, of: s.length || 1, done: !!w.length && s.every((x) => x.done),
      cands: cands.length, candsDone: cands.filter((x) => x.done).length, checked: !!s.at(-1)?.done };
    const old = was[a];
    out.push(old && /** @type {(keyof AreaProgress)[]} */ (Object.keys(now)).every((k) => old[k] === now[k]) ? old : Object.freeze(now));
  }
  return out.length === was.length && out.every((x, a) => x === was[a]) ? was : Object.freeze(out);
}

// how finished the ground truth is, each issue it can have resolved or not; count, the areas there are
/** @param {Model | null} model @param {readonly Step[]} w @param {number} count @returns {{state: "todo" | "part" | "done", items: TruthCheck[]}} */
export function progress(model, w, count) {
  const open = model ? model.fragments.filter((f) => !f.verdict).length : 0, left = count - w.filter((x) => x.key.startsWith("a:") && x.done).length;
  /** @type {TruthCheck[]} */
  const items = [
    { level: "warn", grade: true, ok: !open, text: open ? `Decide every fragment: ${open} left` : "Decide every fragment" },
    { level: "warn", grade: true, ok: !left, text: left ? `Check every tile for missed vessels: ${left} of ${count} left` : "Check every tile for missed vessels" },
  ];
  return { state: !model ? "todo" : final(model) ? "done" : w.some((x) => x.done) ? "part" : "todo", items };
}
