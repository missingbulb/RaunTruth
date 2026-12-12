// The Microglia Finder's walk (req/microglia/truth/tasks, req/microglia/truth/walk-pure): the tasks as one walk, area by
// area, and where it stands next, from the model, the field its areas cut and the page's view state alone. Where the walk
// stands is the view state's task (the step's key), selected (its cell), area (its area), and the study's own started
// (whether it has begun: false until it stands on its first step), back (the keys gone through, newest last), moved
// (how many times the tagger moved it) and frame (whether the last move enters an area, which the image frames).
// A move is a patch of those keys.
import { isAdded, covered, final } from "./gt_actions.js";

const NONE = Object.freeze([]);

// the view state of a walk not begun
export const restart = Object.freeze({ task: null, started: false, back: NONE });

// The steps, area by area, so a whole region of the image is done before the next: in each area its candidates, then
// the cells added there, each top to bottom, and last the area's check. Each step: {key, a, t, c, done}, key "c:<cell>"
// or "a:<area>", t "cand" or "missed". The same model and field give the same list.
const made = new WeakMap();
export function walk(model, field) {
  if (!model || !field) return NONE;
  const key = `${field.n} ${field.W} ${field.H}`;
  let byField = made.get(model);
  if (!byField) made.set(model, (byField = new Map()));
  if (!byField.has(key)) byField.set(key, steps(model, field));
  return byField.get(key);
}
function steps(m, field) {
  const by = Array.from({ length: field.count }, () => ({ cand: [], missed: [] }));
  for (const c of m.cells) by[field.areaOf(c)][isAdded(c.id) ? "missed" : "cand"].push(c);
  const out = [];
  by.forEach((g, a) => {
    for (const t of ["cand", "missed"]) for (const c of g[t].sort((p, q) => p.y - q.y || p.x - q.x)) out.push(Object.freeze({ key: "c:" + c.id, a, t, c, done: !!c.verdict }));
    out.push(Object.freeze({ key: "a:" + a, a, t: "missed", done: areaChecked(m, field, a) }));
  });
  return Object.freeze(out);
}

// whether every pixel of area a is checked for missed cells
export const areaChecked = (model, field, a) => !!model && !!field && covered(model.checked, field.box(a));

// the walk's next step not done after key (from the start when key is null), else null
export function nextOpen(w, key) {
  const k = w.findIndex((x) => x.key === key);
  return [...w.slice(k + 1), ...w.slice(0, Math.max(k, 0))].find((x) => !x.done && x.key !== key) || null;
}

// going to a step sets its cell, its area and what Back returns to; none, Save. remember: whether Back comes back here
export function goTo(w, key, ui, study, { remember = true } = {}) {
  const x = (key && w.find((y) => y.key === key)) || null, to = x ? x.key : null;
  return {
    task: to, selected: x?.c ? x.c.id : null, area: x ? x.a : null, started: true,
    back: remember && ui.task && ui.task !== to ? Object.freeze([...study.back, ui.task]) : study.back,
    moved: study.moved + 1, frame: !!x && (x.a !== ui.area || !x.c),
  };
}

// on to the next step not done
export const moveOn = (model, field, ui, study) => { const w = walk(model, field); return goTo(w, nextOpen(w, ui.task)?.key ?? null, ui, study); };

// Skip: on to the next step not done, leaving this one; none, nowhere
export function skip(model, field, ui, study) {
  const w = walk(model, field), x = nextOpen(w, ui.task);
  return x ? goTo(w, x.key, ui, study) : null;
}

// Back: the step before, passing over one gone (an added cell removed)
export function back(model, field, ui, study) {
  const w = walk(model, field), left = [...study.back];
  while (left.length) {
    const k = left.pop();
    if (w.some((x) => x.key === k)) return goTo(w, k, ui, { ...study, back: Object.freeze(left) }, { remember: false });
  }
  return { back: NONE };
}

// area a: its first step not done, else its last
export function goArea(model, field, a, ui, study) {
  const w = walk(model, field), s = w.filter((x) => x.a === a), x = s.find((y) => !y.done) || s.at(-1);
  return goTo(w, x ? x.key : null, ui, study);
}

// the walk's area's candidates ("cand") or its check ("missed"): the first not done, else the first; none, nowhere
export function goAreaStep(model, field, t, ui, study) {
  const w = walk(model, field), s = w.filter((x) => x.a === ui.area && x.t === t), x = s.find((y) => !y.done) || s[0];
  return x ? goTo(w, x.key, ui, study) : null;
}

// Where the walk stands once the model or the tagging changed, null where it stands right: tagging, a walk not begun
// begins at its first step not done; a step gone (an added cell removed) goes on from its area's check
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
export function areas(w, n, was = NONE) {
  const count = n == null ? 0 : n * n, out = [];
  for (let a = 0; a < count; a++) {
    const s = w.filter((x) => x.a === a), cands = s.filter((x) => x.t === "cand");
    const now = { a, n, did: w.length ? s.filter((x) => x.done).length : null, of: s.length || 1, done: !!w.length && s.every((x) => x.done),
      cands: cands.length, candsDone: cands.filter((x) => x.done).length, checked: !!s.at(-1)?.done };
    const old = was[a];
    out.push(old && Object.keys(now).every((k) => old[k] === now[k]) ? old : Object.freeze(now));
  }
  return out.length === was.length && out.every((x, a) => x === was[a]) ? was : Object.freeze(out);
}

// how finished the ground truth is, each issue it can have resolved or not; count, the areas there are
export function progress(model, w, count) {
  const open = model ? model.cells.filter((c) => !c.verdict).length : 0, left = count - w.filter((x) => x.key.startsWith("a:") && x.done).length;
  const items = [
    { level: "warn", grade: true, ok: !open, text: open ? `Decide every candidate: ${open} left` : "Decide every candidate" },
    { level: "warn", grade: true, ok: !left, text: left ? `Check every area for missed microglia: ${left} of ${count} left` : "Check every area for missed microglia" },
  ];
  return { state: !model ? "todo" : final(model) ? "done" : w.some((x) => x.done) ? "part" : "todo", items };
}
