// The NoR Finder's ground-truth controls (req/shell/study/parts): the candidates' cards (cards.js), the tasks in the
// left bar, one item at a time, area by area, the walk's area framed on the image and its areas on the minimap, how
// finished the ground truth is, its Submit, and the image with no candidate before any finder has run. Each is drawn
// from the shell's watched state (req/shell/study/watched); where the walk stands is computed by model/walk.js.
import * as N from "../model/gt_actions.js";
import * as C from "../model/candidates.js";
import * as W from "../model/walk.js";
import { cards } from "./cards.js";
/** @import { NorPartShell, NorShared, NorSnapshot } from "../nor.js" */
/** @import { Cand } from "../model/candidates.js" */
/** @import { TruthDoc } from "../model/gt_actions.js" */
/** @import { Grid, Place, Step, StepType } from "../model/walk.js" */
/** @import { Frozen, PartHooks } from "../../../../web/study/study_contract.js" */
/** @import { StoreSource } from "../../../../web/storage/drive.js" */
/** @import { SetsAnyAttribute } from "../dom_strings.js" */
// the panels and stylesheet this part adds to the page, files beside it (req/shell/study/parts)
export const panels = "tasks.html", style = "tasks.css";

/** @param {NorPartShell} shell @param {Frozen<NorShared>} shared @returns {Required<PartHooks<Cand, TruthDoc>["ground-truth-tasks"]>} */
export function mount(shell, shared) {
  const { stepSelected } = cards(shell, shared);
  const { $ } = shell, st = shell.state, el = shell.svg, w = shell.watched;
  const AREAS = shell.tasks.areas;
  const walked = () => { const s = w.get(); return { s, ...W.walkOf(s, AREAS) }; };
  // a tool over the image, apart from the model: the walk's area frame
  const framing = () => shell.viewer.layer("nor-area", "tools");
  const image = () => { const src = st.source || { kind: "local" }; return C.imageOf(st, shell.remote.owns(src) ? shell.remote.locate(/** @type {StoreSource} */ (src)) : { source: "local" }); };

  // how finished the ground truth is (model/walk.js progress)
  /** @param {NorSnapshot} s @param {Readonly<Grid> | null} grid @param {readonly Step[]} steps */
  const progressOf = (s, grid, steps) =>
    W.progress(s.model, s.study.run, s.ui.tagging, steps, W.areasChecked(s.model, grid), grid?.count ?? 0, !shell.remote.owns(st.source), shell.remote.label);
  // The file Submit Ground Truth gives is the shell's: the log's model as gt_actions.js's document, with the history that made it. What it
  // marks, for the popup: each candidate approved or rejected, each added NoR approved. A candidate nobody voted on is ambiguous and
  // is only listed.
  const submit = () => {
    const { s, grid, w: steps } = walked(), m = s.model;
    const count = m ? m.cands.filter((c) => c.approved).length + m.deleted.length + m.added.filter((a) => a.approved).length : 0;
    shell.submitTruth({ count, items: progressOf(s, grid, steps).items,
      empty: "Vote on candidates with the thumbs, or right-click the image to add a NoR the finder missed." });
  };

  // ---------- the ground-truth tasks: in the left bar, one item at a time, area by area ----------
  // A task per area of the image, then Submit; the open area's steps, its finalists and its look for missed NoRs, at its
  // head. The open step shows its current item; a verdict moves on to the next with none.
  /** @param {number} count */
  const areaRows = (count) => Array.from({ length: count }, (_, a) => ({ key: W.areaKey(a), name: `Area ${a + 1}`, title: "Every candidate in the area decided, and the area checked for NoRs the finder missed" }));
  /** @param {number | null} n */
  const rowsOf = (n) => areaRows(n == null ? /** @type {number} */ (AREAS.count()) ** 2 : n * n);
  // the walk moved: each a patch of the view state (model/walk.js)
  /** @param {(steps: readonly Step[], p: Place, s: NorSnapshot["study"]) => ReturnType<typeof W.goBack> | null} patchOf */
  const go = (patchOf) => { const { s, w: steps, p } = walked(), patch = patchOf(steps, p, s.study); if (patch) w.set(patch); };
  /** @param {string} key @param {{ dir?: number, remember?: boolean }} [o] */
  const goTo = (key, o) => go((steps, p, s) => W.goTo(steps, key, o, p, s));
  const moveOn = () => go(W.moveOn);
  $("#task-skip").onclick = () => go((steps, p, s) => { const x = W.nextOpen(steps, p.cur); return x ? W.goTo(steps, x.key, {}, p, s) : null; });
  // Back skips a step that is gone (an added NoR removed)
  $("#task-back").onclick = () => go(W.goBack);
  $("#area-ok").onclick = () => {
    const { grid, p } = walked();
    if (p.area == null) return;
    shell.gt.act({ type: "check-area", area: p.area, grid: /** @type {Readonly<Grid>} */ (grid).n, box: /** @type {Readonly<Grid>} */ (grid).box(p.area), on: true });
    moveOn();
  };

  // where the walk starts, and where it goes on from a step that is gone, written back to the view state
  w.watch("settle", (s) => W.settled(W.walkOf(s, AREAS).p, s.ui), (patch) => { if (patch) w.set(patch); }, { same: w.shallow });

  // a task per area; rows made anew for another grid would take what is on the open one with them
  w.watch("rows", (s) => (s.ui.tagging ? s.ui.areas : undefined), (n) => {
    if (n === undefined) return;
    const rows = rowsOf(n);
    if (!shell.tasks.row(/** @type {{ key: string }} */ (rows.at(-1)).key) || shell.tasks.row(W.areaKey(rows.length))) $("#nor-tasks").append($("#task-tools"), $("#task-now"), $(".missed-slot"), $("#area-check"));
    shell.tasks.list(rows);
  });
  // each area's row as long as its steps and filled as far as they are done, counting nothing on its row
  w.watch("counts", (s) => {
    if (!s.ui.tagging) return null;
    const { grid, w: steps } = W.walkOf(s, AREAS), ready = !!s.study.run;
    return { n: s.ui.areas, ready, steps: ready ? W.areaSteps(steps, grid) : null };
  }, (now, was) => {
    if (!now) return;
    const rows = rowsOf(now.n), all = !was || was.n !== now.n || was.ready !== now.ready || !was.steps !== !now.steps;
    rows.forEach(({ key }, a) => {
      const x = now.steps?.[a], y = was?.steps?.[a];
      if (!all && x && y && x.did === y.did && x.of === y.of) return;
      shell.tasks.count(key, now.ready ? x?.did ?? 0 : null, x?.of || 1, now.ready && !!x && x.did === x.of, "");
    });
  }, { same: w.shallow });

  // the open area: its tools on its row, its steps at its head, and the step's item under them
  w.watch("open", (s) => {
    if (!s.ui.tagging) return null;
    const { grid, w: steps, p } = W.walkOf(s, AREAS), ready = !!s.study.run;
    const inArea = ready && p.t !== "submit" && p.area != null;
    const finals = inArea ? steps.filter((x) => x.a === p.area && x.t === "pass") : [], waiting = inArea && !!W.waitingIn(s.model, /** @type {Readonly<Grid>} */ (grid), /** @type {number} */ (p.area));
    return { n: s.ui.areas, ready, inArea, area: p.area, t: p.t, cur: p.cur, did: finals.filter((x) => x.done).length, of: finals.length,
      checked: inArea && W.areasChecked(s.model, grid).has(p.area) && !waiting, waiting, skip: ready && !!W.nextOpen(steps, p.cur), back: s.study.back.length > 0 };
  }, (o) => {
    if (!o) return;
    const li = shell.tasks.open(o.inArea ? W.areaKey(/** @type {number} */ (o.area)) : o.ready ? "submit" : null), now = $("#task-now"), tools = $("#task-tools");
    if (li && o.inArea) {
      /** @type {Element} */ (li.querySelector(".task-head")).append(tools);
      const slot = $(".missed-slot");
      /** @type {Element} */ (li.querySelector(".task-body")).append(slot, $("#area-check"));
      if (o.t === "missed") slot.append(now); else slot.before(now);
      shell.tasks.steps(W.areaKey(/** @type {number} */ (o.area)), [
        { key: "pass", name: "Finalists", said: o.of ? `${o.did}/${o.of}` : "none", done: o.did === o.of },
        { key: "missed", name: "Missed", said: o.checked ? "done" : "to do", done: o.checked },
      ], o.t, (t) => go((steps, p, s) => W.goAreaStep(steps, /** @type {StepType} */ (t), p, s)));
    } else { $("#nor-tasks").append(tools, $(".missed-slot"), $("#area-check")); shell.tasks.steps(null); }
    tools.hidden = !li || !o.inArea;
    // the area's check: its words and button only on the area's own step
    $("#area-check").hidden = !(o.cur && o.cur.startsWith("a:"));
    /** @type {HTMLButtonElement} */ ($("#task-skip")).disabled = !o.skip;
    /** @type {HTMLButtonElement} */ ($("#task-back")).disabled = !o.back;
    /** @type {HTMLButtonElement} */ ($("#area-ok")).disabled = o.area == null || o.waiting;
  }, { same: w.shallow });

  // the areas on the minimap (req/nor/truth/order): each done, begun or not started, the walk's own marked; a click
  // opens one at its first step not done, else at its check
  w.watch("map", /** @returns {{ ready: false } | { ready: true, n: number, now: number | null | undefined, steps: string } | null} */ (s) => {
    if (!s.ui.tagging) return null;
    const { grid, w: steps, p } = W.walkOf(s, AREAS);
    if (!s.study.run || !grid) return { ready: false };
    return { ready: true, n: grid.n, now: p.area, steps: W.areaSteps(steps, grid).map((x) => x.did + "/" + x.of).join() };
  }, (o) => {
    if (!o) return;
    if (!o.ready) return shell.viewer.areaMap(null);
    const steps = o.steps.split(",").map((x) => x.split("/").map(Number));
    shell.viewer.areaMap({ n: o.n, now: o.now,
      /** @param {number} a */
      state(a) {
      const [did, of] = steps[a];
      return { mark: did === of ? "done" : did ? "part" : "",
        title: `Area ${a + 1}: ${did === of ? "done" : did ? `${did} of ${of} steps done` : "not started"}` };
    }, pick: /** @param {number} a */ (a) => go((all, p, s) => W.goArea(all, a, p, s)) });
  }, { same: w.shallow });

  // the image pans to the candidate only when it is out of the middle of the view
  /** @param {Cand} c */
  function bringIntoView(c) {
    const sc = $("#scroller"), x = c.cx * st.zoom - sc.clientWidth / 2 - sc.scrollLeft, y = c.cy * st.zoom - sc.clientHeight / 2 - sc.scrollTop;
    if (Math.abs(x) > sc.clientWidth * 0.35 || Math.abs(y) > sc.clientHeight * 0.35) shell.viewer.focus(c.cx, c.cy);
  }
  // The area the walk is in, framed on the image. It is the shell's current area, which its key 4 frames or leaves for the
  // whole image (req/shell/analysis/area-key). Annotating starts with it brought into view, filling much of it, and so does
  // the walk going to another area or to an area's check; inside one, the image pans to the candidate only when it is out
  // of the middle of the view.
  /** @type {number | null} */
  let offered = null;
  w.watch("frame", (s) => {
    const { grid, p } = W.walkOf(s, AREAS), on = s.ui.tagging && !!s.study.run && p.area != null && !!grid;
    return { on, tagging: s.ui.tagging, area: p.area, grid, sel: p.sel, went: s.study.went };
  }, (now, was) => {
    let f = $("#overlay").querySelector(".area-frame");
    if (!now.on) {
      f?.setAttribute("hidden", "");
      if (offered != null) { offered = null; shell.area.current(null); }
      return;
    }
    if (!f) { f = el("rect", { class: "area-frame" }); framing().append(f); }
    const box = /** @type {Readonly<Grid>} */ (now.grid).box(/** @type {number} */ (now.area)), [x, y, x1, y1] = box;
    for (const [k, v] of Object.entries({ x, y, width: x1 - x, height: y1 - y })) /** @type {SetsAnyAttribute} */ (f).setAttribute(k, v);
    f.removeAttribute("hidden");
    const started = !was?.tagging, moved = !!was && now.went !== was.went, go = started || (moved && (now.area !== was.area || now.sel == null));
    if (go || offered !== now.area) { offered = now.area; shell.area.current((framed) => (framed ? shell.viewer.frame(box, 0.6) : shell.viewer.fit())); }
    if (go) shell.viewer.frame(box, 0.6);
    const s = w.get(), c = now.sel != null ? C.candOf(s.model, s.study.run, now.sel) : null;
    if (c && (started || (moved && !go))) bringIntoView(c);
  }, { same: w.shallow });

  // the keys (req/nor/truth/keys, req/shell/image/keys), wired by the shell from study.json's actions: it presses the
  // open item's buttons itself, and the states the keys wait on are told as they change; hiding the NoRs over the
  // image is the shell's key 2 (req/shell/image/markings-key)
  w.watch("keys", (s) => ({ tagging: s.ui.tagging, step: !!W.walkOf(s, AREAS).p.cur }), (k) => shell.actions.report(k), { same: w.shallow });

  // Submit: how finished the ground truth is, once a finder has run
  w.watch("ready", (s) => {
    if (!s.study.run) return null;
    const { grid, w: steps } = W.walkOf(s, AREAS), { state, items } = progressOf(s, grid, steps), open = items.filter((t) => t.grade && !t.ok);
    return { n: s.ui.areas, img: !!s.page.image, state,
      title: (open.length ? open.map((t) => t.text + ".").join(" ") : s.ui.tagging ? "Every task is done." : "Every finalist has your verdict.") + " Click to export or submit." };
  }, (o) => { if (o) shell.tasks.ready(o.img, o.img ? o.state : undefined, o.title); }, { same: w.shallow });

  // another count of areas: the walk starts again from its first step not done
  AREAS.on(() => w.set({ task: null, back: Object.freeze([]) }));
  /** @type {HTMLDetailsElement} */ ($("#card-menu")).open = false; $("#task-back").before($("#card-menu"));
  shell.tasks.list(rowsOf(w.get().ui.areas),
  { submit, pick: (k) => { if (w.get().study.run && k.startsWith("a")) go((steps, p, s) => W.goArea(steps, +k.slice(1), p, s)); },
    // a candidate on the image is its step of the walk (req/shell/ground-truth/selection)
    itemsOf: (c) => walked().w.filter((x) => x.c && x.c.i === c.i).map((x) => ({ task: W.areaKey(x.a), step: x.t, item: x.key, done: x.done })),
    go: (x) => goTo(/** @type {string} */ (x.item)),
    current: () => { const { p } = walked(); return p.cur ? { task: W.areaKey(/** @type {number} */ (p.area)), step: p.t, item: p.cur } : null; },
    tagging: (on) => {
      /** @type {HTMLButtonElement} */ ($("#show-gt-frame")).disabled = !on;
      // view mode: the walk let go, for edit mode to open again at its first step not done
      if (!shell.makesTruth) w.set({ task: null, area: null, selected: null, back: Object.freeze([]) });
    } });
  /** @type {HTMLButtonElement} */ ($("#show-gt-frame")).disabled = true;

  // the next candidate by number among those on show; while the study makes ground truth, the walk's next or last step
  /** @param {number} dir */
  function step(dir) {
    if (shell.makesTruth) return w.get().ui.tagging && (dir > 0 ? $("#task-skip").click() : $("#task-back").click());
    stepSelected(dir);
  }
  $("#sel-prev").onclick = () => step(-1);
  $("#sel-next").onclick = () => step(1);

  return {
    // the image alone, with no candidate
    blank: () => N.blank(image()),
    step,
  };
}
