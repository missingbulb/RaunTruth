// The NoR Finder's walk through its ground-truth tasks (req/nor/truth/order): area by area, in each its finalists and
// the NoRs added there, each top to bottom, and last the area's check. Where the walk stands is the shell's view state:
// `task` the step's key ("c:<candidate>" or "a:<area>"), "submit" past the last step and null before the walk starts;
// `area` the step's area; `selected` its candidate; and the study's `back`, the steps it was on before, newest last.
// Going somewhere is a patch of that state, computed here from the model, the run and the areas alone.
import * as N from "./gt_actions.js";
import { addedCands, verdictOf, finalists } from "./candidates.js";

// the last result while every argument is the same as the last call's
const last = (fn) => {
  let args = null, out;
  return (...a) => {
    if (args && a.length === args.length && a.every((x, i) => Object.is(x, args[i]))) return out;
    out = fn(...a); args = a;
    return out;
  };
};

export const areaKey = (a) => "a" + a;

// the image's areas at a count each way: count, how many; of(c), the area a candidate's middle is in; box(a), an
// area's box in whole pixels, [x0, y0, x1, y1], a pixel in the area its column and row fall in. areas: the shell's
// (areaAt, box); null with no count or no image
export const gridOf = last((areas, n, W, H) => (n == null || !W ? null : Object.freeze({
  n, count: n * n, of: (c) => areas.areaAt(c.cx / W, c.cy / H), box: (a) => areas.box(a, W, H).map(Math.ceil),
})));

// the areas at the count now whose every pixel is checked, by checks made under any count
export const areasChecked = last((m, grid) => (grid ? new Set(Array.from({ length: grid.count }, (_, a) => a).filter((a) => N.covered(m ? m.checked : [], grid.box(a)))) : new Set()));

// The tasks as one walk: each step {key, a, t, c (a candidate's), done}; none before a run
export const walk = last((m, run, grid) => {
  if (!run || !grid) return Object.freeze([]);
  const checked = areasChecked(m, grid);
  const by = Array.from({ length: grid.count }, () => ({ pass: [], missed: [] }));
  for (const c of [...run.order, ...addedCands(m)]) by[grid.of(c)][c.added ? "missed" : "pass"].push(c);
  const out = [];
  by.forEach((g, a) => {
    for (const t of ["pass", "missed"]) {
      for (const c of g[t].sort((x, y) => x.cy - y.cy || x.cx - y.cx)) out.push({ key: "c:" + c.i, a, t, c, done: !!verdictOf(m, c) });
    }
    out.push({ key: "a:" + a, a, t: "missed", done: checked.has(a) });
  });
  return Object.freeze(out);
});

// the candidates of a task: the finder's NoRs in the walk's order, or the NoRs added
export const taskItems = (w, m, t) => (t === "missed" ? addedCands(m) : w.filter((x) => x.c && x.t === t).map((x) => x.c));
// the walk's next step not done after key (from the start when key is null), else null
export function nextOpen(w, key, t = null) {
  const k = w.findIndex((x) => x.key === key);
  return [...w.slice(k + 1), ...w.slice(0, Math.max(k, 0))].find((x) => !x.done && x.key !== key && (!t || x.t === t)) || null;
}
// an added NoR in area a with no verdict yet: the area waits for it
export const waitingIn = (m, grid, a) => addedCands(m).find((c) => !c.verdict && grid.of(c) === a);

// how far each area has got: [{did, of}], of the steps in it
export const areaSteps = last((w, grid) => {
  if (!grid) return Object.freeze([]);
  const out = Array.from({ length: grid.count }, () => ({ did: 0, of: 0 }));
  for (const x of w) { out[x.a].of++; if (x.done) out[x.a].did++; }
  return Object.freeze(out.map(Object.freeze));
});

// the step type of a step's key
const typeOf = (key) => (key == null ? "submit" : key.startsWith("a:") || key[2] === "u" ? "missed" : "pass");
// Where the walk stands, {cur, t, area, sel}: cur the step's key, null at Submit and undefined before the walk starts; t
// its type ("pass", "missed" or "submit"). While it is walked (on: annotating, a run there) it starts at its first step
// not done, and goes on from its area's check where its step is gone (an added NoR removed).
export function place(w, on, { task, area, selected }) {
  let cur = task === null ? undefined : task === "submit" ? null : task;
  if (on && cur === undefined) {
    const x = nextOpen(w, null);
    return { cur: x ? x.key : null, t: x ? x.t : "submit", area: x ? x.a : null, sel: x && x.c ? x.c.i : null };
  }
  if (on && cur && !w.some((x) => x.key === cur)) return { cur: "a:" + area, t: "missed", area, sel: null };
  return { cur, t: cur === undefined ? null : typeOf(cur), area, sel: selected };
}
const placed = last((w, on, task, area, selected) => Object.freeze(place(w, on, { task, area, selected })));
// a snapshot of the page's watched state walked by the shell's areas: grid, its areas; w, its steps; p, where it stands
// (place(), walked while annotating once there is a run)
export function walkOf(s, areas) {
  const im = s.page.image, grid = gridOf(areas, s.ui.areas, im?.W, im?.H), w = walk(s.model, s.study.run, grid);
  return { grid, w, p: placed(w, s.ui.tagging && !!s.study.run, s.ui.task, s.ui.area, s.ui.selected) };
}
// the view state that puts the walk where place() says it stands, or null when it is there
export function settled(p, { task, area, selected }) {
  const now = { task: p.cur === undefined ? null : p.cur === null ? "submit" : p.cur, area: p.area, selected: p.sel };
  return now.task === task && now.area === area && now.selected === selected ? null : now;
}
// Going to a step: its candidate selected, its area the walk's, where it stood remembered for Back; dir, the way it
// went (1 on, -1 back); went counts the moves. A key not in the walk is Submit.
export function goTo(w, key, { dir = 1, remember = true } = {}, p, { back, went }) {
  const x = key && w.find((y) => y.key === key);
  const was = remember && p.cur && p.cur !== (x ? x.key : null) ? Object.freeze([...back, p.cur]) : back;
  return { task: x ? x.key : "submit", area: x ? x.a : null, selected: x && x.c ? x.c.i : null, back: was, dir, went: went + 1 };
}
// after a verdict, or Skip: the walk's next step not done
export const moveOn = (w, p, s) => goTo(w, nextOpen(w, p.cur)?.key ?? null, {}, p, s);
// Back: the newest step remembered that is still there (an added NoR removed is passed over); none, Back emptied
export function goBack(w, p, s) {
  const back = [...s.back];
  while (back.length) { const k = back.pop(); if (w.some((x) => x.key === k)) return goTo(w, k, { dir: -1, remember: false }, p, { ...s, back: Object.freeze(back) }); }
  return { back: Object.freeze([]) };
}
// an area clicked: its first step not done, else its check
export function goArea(w, a, p, s) {
  const steps = w.filter((x) => x.a === a);
  return goTo(w, (steps.find((x) => !x.done) || steps.at(-1))?.key ?? null, {}, p, s);
}
// one of the open area's steps clicked: its first item not done there, else its first; null when it has none
export function goAreaStep(w, t, p, s) {
  const steps = w.filter((x) => x.a === p.area && x.t === t), x = steps.find((y) => !y.done) || steps[0];
  return x ? goTo(w, x.key, {}, p, s) : null;
}

// How finished the user's ground truth is, as a checklist of every issue it can have, each resolved or not (the graded
// ones set the button's state): "done" when every finalist has a verdict, "part" when some candidates have one but a
// finalist does not, "todo" when none has one yet or an added NoR still waits for one. tagging: whether the study makes
// ground truth now; checked, the areas checked; count, the areas there are; local, whether the image is kept on this
// device; label, the name of where images are kept.
export const progress = last((m, run, tagging, w, checked, count, local, label) => {
  const { waiting, voted } = m ? N.tally(m) : { waiting: 0, voted: 0 };
  const finals = tagging ? taskItems(w, m, "pass") : (finalists(m, run)?.passes || []).filter((c) => !c.added), open = finals.filter((c) => !verdictOf(m, c)).length;
  const s = (k) => (k === 1 ? "" : "s");
  // instructions to the user, crossed out once done; the added NoRs show only when there are any
  const items = [
    m?.added.length && { level: "error", grade: true, ok: !waiting, text: waiting ? `Approve or reject the ${waiting} NoR${s(waiting)} you added` : "Approve or reject the NoRs you added" },
    { level: "error", grade: true, ok: voted > 0, text: "Vote on at least one candidate" },
    { level: "warn", grade: true, ok: voted > 0 && !open, text: open ? `Vote on every finalist: ${open} of ${finals.length} have no vote and won't be uploaded` : "Vote on every finalist" },
    tagging && { level: "warn", grade: true, ok: checked.size === count, text: checked.size === count ? "Check every area for missed NoRs" : `Check every area for missed NoRs: ${count - checked.size} of ${count} left` },
    { level: "warn", ok: !local, text: `Only images from ${label} can be uploaded` },
  ].filter(Boolean);
  return Object.freeze({ state: !voted || waiting ? "todo" : open || (tagging && checked.size < count) ? "part" : "done", items });
});
