// The BBB Leakage study's ground-truth controls (req/shell/study/parts, req/bbb/truth/tasks): the tasks in the left bar,
// one fragment at a time, area by area, the walk's area framed on the image and its areas on the minimap, how finished
// the ground truth is, its Save, and the stack with no fragment before the algorithm has run. Where the walk stands is the
// shell's view state, moved by the patches model/walk.js works out; each control here draws its own share of it.
import * as G from "../model/gt_actions.js";
import { radius, fieldOf, imageOf, verdict, checked } from "../model/fragments.js";
import { walk, nextOpen, goTo, moveOn, skip, back, goArea, goAreaStep, settle, areas, progress, restart } from "../model/walk.js";
// the panels and stylesheet this part adds to the page, files beside it (req/shell/study/parts)
export const panels = "tasks.html", style = "tasks.css";
/** @import { PartHooks, Box } from "../../../../web/study/study_contract.js" */
/** @import { Model, Item, Verdict, Action } from "../model/gt_actions.js" */
/** @import { Field } from "../model/fragments.js" */
/** @import { Step, StepKind, WalkUi, WalkView, WalkPatch, AreaProgress } from "../model/walk.js" */
/** @import { BbbPartShell, BbbSnapshot } from "../bbb.js" */

/** @param {BbbPartShell} shell @returns {PartHooks<string, import("../model/gt_actions.js").Doc>["ground-truth-tasks"]} */
export function mount(shell) {
  // thumbs up and down (Lucide, ISC licence): the tagger's verdict on a fragment
  const THUMB = shell.html`<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7 10v12"/><path d="M15 5.88 14 10h5.83a2 2 0 0 1 1.92 2.56l-2.33 8A2 2 0 0 1 17.5 22H4a2 2 0 0 1-2-2v-8a2 2 0 0 1 2-2h2.76a2 2 0 0 0 1.79-1.11L12 2a3.13 3.13 0 0 1 3 3.88Z"/></svg>`;
  const { $ } = shell, st = shell.state, el = shell.svg, AREAS = shell.tasks.areas, w = shell.watched;
  const areaKey = /** @param {number} a */ (a) => "a" + a;
  const countOf = /** @param {number | null} n */ (n) => (n ?? 0) ** 2;
  const areaRows = /** @param {number | null} n */ (n) => Array.from({ length: countOf(n) }, (_, a) => ({ key: areaKey(a), name: `Tile ${a + 1}`, title: "Every fragment in the tile decided, and the tile checked for missed vessels" }));
  const tools = /** @type {HTMLElement} */ ($("#bbb-task-tools")), now = /** @type {HTMLElement} */ ($("#bbb-task-now")), check = /** @type {HTMLElement} */ ($("#bbb-area-check"));

  // the walk as the snapshot has it: the field its areas cut, its steps, where it stands, how far each area has got
  const fieldFor = w.memo(/** @param {number | null} n @param {import("../../../../web/study/study_contract.js").PageImage | null} image */ (n, image) => fieldOf(AREAS, n, image));
  const field = /** @param {BbbSnapshot} s */ (s) => fieldFor(s.ui.areas, s.page.image);
  const steps = /** @param {BbbSnapshot} s */ (s) => walk(s.model, field(s));
  /** @type {readonly AreaProgress[] | undefined} */
  let areasWere;
  const areasOf = w.memo(/** @param {readonly Step[]} wk @param {number | null} n */ (wk, n) => (areasWere = areas(wk, n, areasWere)));
  const progressOf = w.memo(/** @param {Model | null} m @param {readonly Step[]} wk @param {number | null} n */ (m, wk, n) => progress(m, wk, countOf(n)));
  const ready = /** @param {BbbSnapshot} s */ (s) => !!s.model && !!field(s);
  // the walk begins once an algorithm has run: on the empty model Start gives, no area is open (req/bbb/truth/tasks)
  const walking = /** @param {BbbSnapshot} s */ (s) => ready(s) && !shell.gt.blank();
  const inArea = /** @param {BbbSnapshot} s @returns {s is BbbSnapshot & {readonly ui: {readonly area: number}}} */ (s) => walking(s) && s.ui.tagging && s.ui.area != null;
  const stepOf = /** @param {BbbSnapshot} s */ (s) => steps(s).find((x) => x.key === s.ui.task) ?? null;
  // the walk moved by a patch model/walk.js worked out from the state now
  const move = /** @param {(m: Model | null, f: Field | null, ui: WalkUi, study: WalkView) => WalkPatch | null} to */ (to) => { const s = w.get(), p = to(s.model, field(s), s.ui, s.study); if (p) w.set(p); };
  const act = /** @param {Action} a */ (a) => shell.gt.act(a);
  const checkArea = /** @param {number} a */ (a) => {
    const s = w.get(), f = field(s);
    if (!f) return;
    act(checked(f, a));
    if (w.get().ui.task === "a:" + a) move(moveOn);
  };

  // where the walk stands once the model or the tagging changed: begun, or moved off a step gone
  const settled = w.memo(settle);
  w.watch("settle", (s) => settled(walking(s) ? s.model : null, field(s), s.ui, s.study), (p) => { if (p) w.set(p); });

  // the areas' rows, one per area; rows made anew for another grid would take what is on the open one with them
  w.watch("rows", (s) => s.ui.areas, (n) => {
    const count = countOf(n);
    if (!shell.tasks.row(areaKey(count - 1)) || shell.tasks.row(areaKey(count))) /** @type {HTMLElement} */ ($("#bbb-tasks")).append(tools, now, check);
    shell.tasks.list(areaRows(n));
  });
  // how far each area has got, an area's row drawn alone as it changes
  w.watchEach("counts", (s) => areasOf(steps(s), s.ui.areas), (x) => x.a, {
    enter: (x) => count(x), update: (x) => count(x), exit: () => {},
  });
  const count = /** @param {AreaProgress} x */ (x) => shell.tasks.count(areaKey(x.a), x.did, x.of, x.done, "");

  // the open task: the walk's area while annotating, else Save once there is a model; Back and Skip on its head, the item
  // and the check under it
  w.watch("open", (s) => ({ n: s.ui.areas, key: inArea(s) ? areaKey(s.ui.area) : ready(s) ? "submit" : null, inArea: inArea(s) }), ({ key, inArea: on }) => {
    const li = shell.tasks.open(key);
    if (li && on) {
      if (tools.parentNode !== li.querySelector(".task-head")) /** @type {Element} */ (li.querySelector(".task-head")).append(tools);
      const body = /** @type {Element} */ (li.querySelector(".task-body"));
      if (now.parentNode !== body || check.parentNode !== body) body.append(now, check);
    } else if (tools.parentNode !== $("#bbb-tasks")) /** @type {HTMLElement} */ ($("#bbb-tasks")).append(tools, now, check);
    tools.hidden = !li || !on;
  }, { same: w.shallow });
  // the open area's steps at its head: its fragments, how many decided, and its check
  w.watch("steps", (s) => {
    if (!inArea(s)) return { n: s.ui.areas, area: null };
    const x = areasOf(steps(s), s.ui.areas)[s.ui.area];
    return { n: s.ui.areas, area: s.ui.area, cands: x.cands, did: x.candsDone, checked: x.checked, t: stepOf(s)?.t, open: s.ui.tagging };
  }, (x) => {
    if (x.area == null) return shell.tasks.steps(null);
    shell.tasks.steps(areaKey(x.area), [
      { key: "cand", name: "Fragments", said: x.cands ? `${x.did}/${x.cands}` : "none", done: x.did === x.cands },
      { key: "missed", name: "Missed", said: x.checked ? "done" : "to do", done: x.checked },
    ], x.t, (t) => move((m, f, ui, study) => goAreaStep(m, f, /** @type {StepKind} */ (t), ui, study)));
  }, { same: w.shallow });
  w.watch("buttons", /** @returns {Record<string, boolean>} */ (s) => ({
    skip: !walking(s) || !nextOpen(steps(s), s.ui.task), back: !s.study.back.length, ok: s.ui.area == null,
    check: !inArea(s) || !s.ui.task?.startsWith("a:"),
  }), (b, was) => {
    /** @type {Record<string, [HTMLElement & {disabled?: boolean}, "disabled" | "hidden"]>} */
    const to = { skip: [/** @type {HTMLButtonElement} */ ($("#bbb-task-skip")), "disabled"], back: [/** @type {HTMLButtonElement} */ ($("#bbb-task-back")), "disabled"], ok: [/** @type {HTMLButtonElement} */ ($("#bbb-area-ok")), "disabled"], check: [check, "hidden"] };
    for (const [k, [e, prop]] of Object.entries(to)) if (b[k] !== was?.[k]) e[prop] = b[k];
  }, { same: w.shallow });

  // the walk's fragment: its crop the box's whole width with a ring round it, the verdicts side by side under it, and the
  // reason the run gave a hint on it, its word alone
  /** @param {Item} c @param {string | null} why */
  function card(c, why) {
    const d = document.createElement("div");
    d.className = "bbb-card"; d.dataset.item = c.id;
    // wider than tall, so the verdicts under it stay in view: three ring radii about it, at least 24 pixels up and down
    const r = radius(c), halfH = Math.max(24, Math.ceil(r * 3)), halfW = 2 * halfH, width = Math.max(160, Math.round(/** @type {HTMLElement} */ ($("#gt-tasks")).clientWidth || 280));
    const sx = Math.round(c.x - halfW), sy = Math.round(c.y - halfH), s = width / (2 * halfW), dpr = devicePixelRatio || 1;
    const cv = document.createElement("canvas");
    cv.width = Math.round(width * dpr); cv.height = Math.round(2 * halfH * s * dpr);
    const ctx = /** @type {CanvasRenderingContext2D} */ (cv.getContext("2d"));
    ctx.imageSmoothingEnabled = false; ctx.fillStyle = "#000"; ctx.fillRect(0, 0, cv.width, cv.height);
    ctx.setTransform(s * dpr, 0, 0, s * dpr, -sx * s * dpr, -sy * s * dpr);
    const cx0 = Math.max(0, sx), cy0 = Math.max(0, sy), cw = Math.min(st.W, sx + 2 * halfW) - cx0, ch = Math.min(st.H, sy + 2 * halfH) - cy0;
    if (st.plain && cw > 0 && ch > 0) ctx.drawImage(st.plain, cx0, cy0, cw, ch, cx0, cy0, cw, ch);
    ctx.lineWidth = 1.5 / s; ctx.strokeStyle = shell.ring();
    ctx.beginPath(); ctx.arc(c.x, c.y, r + 2 / s, 0, 2 * Math.PI); ctx.stroke();
    const v = document.createElement("div");
    v.className = "verdict"; v.setAttribute("role", "group"); v.setAttribute("aria-label", "Your verdict");
    const added = G.isAdded(c.id), said = "verdict" in c ? c.verdict : added ? "yes" : undefined;
    for (const [cls, on, help, say] of /** @type {[string, boolean, string, Verdict | null][]} */ ([
      ["up", said === "yes", said === "yes" ? (added ? "You added this vessel" : "You said this is a vessel. Click to undo") : "A vessel", said === "yes" && !added ? null : "yes"],
      ["down", said === "no", added ? "Not a vessel: remove it" : said === "no" ? "You said this is not a vessel. Click to undo" : "Not a vessel", said === "no" ? null : "no"],
    ])) {
      const b = document.createElement("button");
      b.type = "button"; b.dataset.log = `verdict.${cls}`; b.className = cls + (on ? " on" : ""); shell.setHTML(b, THUMB);
      b.dataset.help = help; b.setAttribute("aria-label", help); b.setAttribute("aria-pressed", String(on));
      // a verdict moves the walk on to its next step not done
      b.onclick = (e) => { e.stopPropagation(); if (!act(verdict(c.id, say))) return; if (say) move(moveOn); };
      v.append(b);
    }
    d.append(cv);
    if (why) { const r = document.createElement("span"); r.className = "bbb-reason"; r.textContent = why; d.append(r); }
    d.append(v);
    return d;
  }
  w.watch("card", (s) => { const c = inArea(s) ? stepOf(s)?.c ?? null : null; return { c, why: c && s.model ? G.hintOf(s.model, c.id)?.reason ?? null : null }; }, ({ c, why }) => {
    now.hidden = !c;
    // redrawn whole: drawn only when the card or its reason changes
    /** @type {HTMLElement} */ ($("#bbb-task-card")).replaceChildren(...(c ? [card(c, why)] : []));
  }, { same: w.shallow });

  // the area the walk is in, framed on the image, the shell's current area, which its key 4 frames or leaves for the whole
  // image (req/shell/analysis/area-key); a move into an area zooms to it, one inside it pans to its item when that is out
  // of the middle of the view
  /** @type {number | null} */
  let areaOffered = null, frameBox = /** @type {string | null} */ (null), frameLayer = /** @type {Element | null} */ (null);
  /** @param {Item} c */
  function bringIntoView(c) {
    const sc = /** @type {HTMLElement} */ ($("#scroller")), x = c.x * st.zoom - sc.clientWidth / 2 - sc.scrollLeft, y = c.y * st.zoom - sc.clientHeight / 2 - sc.scrollTop;
    if (Math.abs(x) > sc.clientWidth * 0.35 || Math.abs(y) > sc.clientHeight * 0.35) shell.viewer.focus(c.x, c.y);
  }
  w.watch("framing", (s) => {
    const f = field(s), on = walking(s) && s.ui.tagging && s.ui.area != null && !!f;
    return { on, box: on ? f.box(s.ui.area).join() : null, area: s.ui.area, moved: s.study.moved, frame: s.study.frame, c: stepOf(s)?.c ?? null };
  }, (x, was) => {
    if (!x.on) {
      if (frameLayer?.isConnected && frameLayer.firstChild) frameLayer.replaceChildren();
      frameBox = null;
      if (areaOffered != null) { areaOffered = null; shell.area.current(null); }
      return;
    }
    const box = /** @type {[number, number, number, number]} */ (/** @type {string} */ (x.box).split(",").map(Number)), [x0, y0, x1, y1] = box, moved = x.moved !== was?.moved;
    if (!frameLayer?.isConnected) frameLayer = shell.viewer.layer("bbb-area", "tools");
    // redrawn whole: another area, whose frame is all the layer holds
    if (frameBox !== x.box || !frameLayer.firstChild) { frameBox = x.box; frameLayer.replaceChildren(el("rect", { class: "bbb-frame", x: x0, y: y0, width: x1 - x0, height: y1 - y0 })); }
    const go = moved && x.frame;
    if (go || areaOffered !== x.area) { areaOffered = x.area; shell.area.current((framed) => (framed ? shell.viewer.frame(box, 0.6) : shell.viewer.fit())); }
    if (go) shell.viewer.frame(box, 0.6);
    else if (moved && x.c) bringIntoView(x.c);
  }, { same: w.shallow });

  // the areas on the minimap (req/shell/ground-truth/area-map): each done, begun or not started; a click opens one
  w.watch("area-map", (s) => ({ on: walking(s) && s.ui.tagging, n: s.ui.areas, now: s.ui.area, areas: areasOf(steps(s), s.ui.areas) }), ({ on, n, now: at, areas: by }) => {
    if (!on) return shell.viewer.areaMap(null);
    shell.viewer.areaMap({ n: /** @type {number} */ (n), now: at, state(/** @type {number} */ a) {
      const x = by[a], did = x.did, of = x.of;
      return { mark: x.done ? "done" : did ? "part" : "", title: `Tile ${a + 1}: ${x.done ? "done" : did ? `${did} of ${of} steps done` : "not started"}` };
    }, pick(/** @type {number} */ a) { move((m, f, ui, study) => goArea(m, f, a, ui, study)); } });
  }, { same: w.shallow });

  // how finished the ground truth is, Save's state and what it says is left
  w.watch("ready", (s) => {
    const p = progressOf(s.model, steps(s), s.ui.areas), open = p.items.filter((t) => t.grade && !t.ok);
    return { image: !!s.page.image, state: p.state, title: (open.length ? open.map((t) => t.text + ".").join(" ") : "Every task is done.") + " Click to export or submit." };
  }, ({ image, state, title }) => shell.tasks.ready(image, image ? state : undefined, title), { same: w.shallow });
  w.watch("report", (s) => ({ tagging: s.ui.tagging, step: !!s.ui.task }), (r) => shell.actions.report(r), { same: w.shallow });

  /** @type {HTMLElement} */ ($("#bbb-task-skip")).onclick = () => move(skip);
  /** @type {HTMLElement} */ ($("#bbb-task-back")).onclick = () => move(back);
  /** @type {HTMLElement} */ ($("#bbb-area-ok")).onclick = () => { const a = w.get().ui.area; if (a != null) checkArea(a); };
  // another count of areas starts the walk again
  AREAS.on(() => w.set(restart));

  const submit = () => {
    const s = w.get(), m = s.model;
    shell.submitTruth({ count: m ? m.fragments.filter((f) => f.verdict).length + m.added.length + m.checked.length : 0, items: progressOf(m, steps(s), s.ui.areas).items, empty: "" });
  };
  shell.tasks.list(areaRows(AREAS.count()), {
    submit,
    pick: (k) => { if (walking(w.get()) && k.startsWith("a")) move((m, f, ui, study) => goArea(m, f, +k.slice(1), ui, study)); },
    // an item on the image is its step of the walk (req/shell/ground-truth/selection)
    itemsOf: (id) => steps(w.get()).filter((x) => x.c?.id === id).map((x) => ({ task: areaKey(x.a), step: x.t, item: x.key, done: x.done })),
    go: (x) => move((m, f, ui, study) => goTo(walk(m, f), /** @type {string} */ (x.item), ui, study)),
    current: () => { const s = w.get(); return s.ui.task ? { task: areaKey(/** @type {number} */ (s.ui.area)), step: stepOf(s)?.t ?? "missed", item: s.ui.task } : null; },
    tagging: () => {
      w.set({ ...restart, area: null, selected: null });
    },
  });

  return {
    // the stack alone, with no fragment
    blank: () => G.blank(imageOf(st)),
    // the walk's next or last step (a sideways swipe)
    step: (dir) => { if (shell.makesTruth && shell.tasks.tagging()) /** @type {HTMLElement} */ (dir > 0 ? $("#bbb-task-skip") : $("#bbb-task-back")).click(); },
  };
}
