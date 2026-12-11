// The NoR Finder's ground-truth controls (req/shell/study/parts): the candidates' cards (cards.js), the tasks in the
// left bar, one item at a time, area by area, the walk's area framed on the image and its areas on the minimap, how
// finished the ground truth is, its Submit, and the image with no candidate before any finder has run. What it needs of the study's page is the page module's
// shared, to which it adds the walk the page and the other parts move along.
import * as N from "../model/gt_actions.js";
import { cards } from "./cards.js";
// the panels and stylesheet this part adds to the page, files beside it (req/shell/study/parts)
export const panels = "tasks.html", style = "tasks.css";

export function mount(shell, n) {
  cards(shell, n);
  const { $ } = shell, st = shell.state, el = shell.svg;
  const truth = () => shell.makesTruth, tagging = () => truth() && shell.tasks.tagging();
  const AREAS = shell.tasks.areas;
  // a tool over the image, apart from the model: the walk's area frame
  const framing = () => shell.viewer.layer("nor-area", "tools");
  // the walk's area handed to the shell as its current area, or null
  let areaOffered = null;

  // the task that reviews a candidate: the finder's NoRs, or the ones the user added
  const groupOf = (c) => (c.added ? "missed" : "pass");

  // How finished the user's ground truth is, as a checklist of every issue it can have, each resolved or not
  // (the graded ones set the button's state):
  // "done" when every finalist has a verdict, "part" when some candidates have one but a finalist does not,
  // "todo" when none has one yet or an added NoR still waits for one
  function gtState() {
    const verdict = n.verdictOf, m = shell.gt.model();
    const { waiting, voted } = m ? N.tally(m) : { waiting: 0, voted: 0 };
    const finalists = truth() ? taskItems("pass") : (st.passes || []).filter((c) => !c.added), open = finalists.filter((c) => !verdict(c)).length;
    const local = !shell.remote.owns(st.source), s = (k) => (k === 1 ? "" : "s"), areaCount = n.areaCount;
    // instructions to the user, crossed out once done; the added NoRs show only when there are any
    const items = [
      st.added.length && { level: "error", grade: true, ok: !waiting, text: waiting ? `Approve or reject the ${waiting} NoR${s(waiting)} you added` : "Approve or reject the NoRs you added" },
      { level: "error", grade: true, ok: voted > 0, text: "Vote on at least one candidate" },
      { level: "warn", grade: true, ok: voted > 0 && !open, text: open ? `Vote on every finalist: ${open} of ${finalists.length} have no vote and won't be uploaded` : "Vote on every finalist" },
      truth() && { level: "warn", grade: true, ok: st.areas.size === areaCount(), text: st.areas.size === areaCount() ? "Check every area for missed NoRs" : `Check every area for missed NoRs: ${areaCount() - st.areas.size} of ${areaCount()} left` },
      { level: "warn", ok: !local, text: `Only images from ${shell.remote.label} can be uploaded` },
    ].filter(Boolean);
    return { state: !voted || waiting ? "todo" : open || (truth() && st.areas.size < areaCount()) ? "part" : "done", items };
  }
  function gtButton() {
    const { state, items } = gtState(), open = items.filter((t) => t.grade && !t.ok);
    shell.tasks.ready(!!st.img, st.img ? state : undefined,
      (open.length ? open.map((t) => t.text + ".").join(" ") : truth() ? "Every task is done." : "Every finalist has your verdict.") + " Click to export or submit.");
    n.steps();
  }
  // The file Submit Ground Truth gives is the shell's: the log's model as gt_actions.js's document, with the history that made it. What it
  // marks, for the popup: each candidate approved or rejected, each added NoR approved. A candidate nobody voted on is ambiguous and
  // is only listed.
  const submit = () => {
    const m = shell.gt.model(), count = m ? m.cands.filter((c) => c.approved).length + m.deleted.length + m.added.filter((a) => a.approved).length : 0;
    shell.submitTruth({ count, items: gtState().items,
      empty: "Vote on candidates with the thumbs, or right-click the image to add a NoR the finder missed." });
  };

  // ---------- the ground-truth tasks: in the left bar, one item at a time, area by area ----------
  // A task per area of the image, then Submit; the open area's steps, its finalists and its look for missed NoRs, at its
  // head. The open step shows its current item; a verdict moves on to the next with none.
  const areaKey = (a) => "a" + a;
  const areaRows = () => Array.from({ length: n.areaCount() }, (_, a) => ({ key: areaKey(a), name: `Area ${a + 1}`, title: "Every candidate in the area decided, and the area checked for NoRs the finder missed" }));
  // an area's rectangle on the image: [x, y, w, h]
  function areaRect(a) {
    const [x0, y0, x1, y1] = n.areaPixels(a);
    return [x0, y0, x1 - x0, y1 - y0];
  }
  // The tasks as one walk, area by area, so a whole region of the image is done before the next: in each area
  // its finalists, the NoRs added there, each top to bottom, and last the area's check.
  // Each step: {key, a, t, c (a candidate's), done}; key "c:<candidate>" or "a:<area>".
  function walk() {
    if (!st.passes) return [];
    const by = Array.from({ length: n.areaCount() }, () => ({ pass: [], missed: [] }));
    for (const c of [...st.order, ...n.addedCands()]) by[n.areaOf(c)][groupOf(c)].push(c);
    const out = [];
    by.forEach((g, a) => {
      for (const t of ["pass", "missed"]) {
        for (const c of g[t].sort((x, y) => x.cy - y.cy || x.cx - y.cx)) out.push({ key: "c:" + c.i, a, t, c, done: !!n.verdictOf(c) });
      }
      out.push({ key: "a:" + a, a, t: "missed", done: st.areas.has(a) });
    });
    return out;
  }
  function taskItems(t) {
    if (t === "missed") return n.addedCands();
    return walk().filter((x) => x.c && x.t === t).map((x) => x.c);
  }
  // an area is done once every candidate in it is decided and it is checked for missed NoRs
  const areaDone = (a, w) => st.areas.has(a) && w.every((x) => x.a !== a || x.done);
  // the walk's next step not done after key (from the start when key is null), else null
  function nextOpen(key, w = walk(), t = null) {
    const k = w.findIndex((x) => x.key === key);
    return [...w.slice(k + 1), ...w.slice(0, Math.max(k, 0))].find((x) => !x.done && x.key !== key && (!t || x.t === t)) || null;
  }
  // The step the user is on, st.cur, and the ones they were on before it, st.back, newest last. Going to a step
  // sets the candidate on the card (st.sel), its task (st.task) and its area (st.area); none left: Submit.
  function goTo(key, { dir = 1, remember = true } = {}) {
    const w = walk(), x = key && w.find((y) => y.key === key);
    if (remember && st.cur && st.cur !== (x ? x.key : null)) st.back.push(st.cur);
    const was = st.area;
    st.cur = x ? x.key : null; st.taskDir = dir;
    st.task = x ? x.t : "submit"; st.sel = x && x.c ? x.c.i : null; st.area = x ? x.a : null;
    renderTasks(); n.placeRing();
    // entering an area frames it; inside one, the image pans to the candidate only when it is out of the middle
    frameArea(st.area != null && (st.area !== was || !x.c));
    if (x && x.c && st.area === was) bringIntoView(x.c);
  }
  const goStep = (x, o) => goTo(x ? x.key : null, o);
  // after a verdict, or Skip: the walk's next step not done
  const moveOn = () => goStep(nextOpen(st.cur));
  // clicking an area: its first step not done, else its check
  function goArea(a) {
    const steps = walk().filter((x) => x.a === a);
    goStep(steps.find((x) => !x.done) || steps.at(-1));
  }
  // clicking one of the open area's steps: its first item not done there, else its first
  function goAreaStep(t) {
    const steps = walk().filter((x) => x.a === st.area && x.t === t);
    const x = steps.find((y) => !y.done) || steps[0];
    if (x) goStep(x);
  }
  $("#task-skip").onclick = () => { const x = nextOpen(st.cur); if (x) goStep(x); };
  // Back skips a step that is gone (an added NoR removed)
  $("#task-back").onclick = () => {
    const w = walk();
    while (st.back.length) { const k = st.back.pop(); if (w.some((x) => x.key === k)) return goTo(k, { dir: -1, remember: false }); }
    renderTasks();
  };
  $("#area-ok").onclick = () => {
    if (st.area == null) return;
    shell.gt.act({ type: "check-area", area: st.area, grid: AREAS.count(), box: n.areaPixels(st.area), on: true });
    moveOn();
  };
  // the image pans to the candidate only when it is out of the middle of the view
  function bringIntoView(c) {
    const sc = $("#scroller"), x = c.cx * st.zoom - sc.clientWidth / 2 - sc.scrollLeft, y = c.cy * st.zoom - sc.clientHeight / 2 - sc.scrollTop;
    if (Math.abs(x) > sc.clientWidth * 0.35 || Math.abs(y) > sc.clientHeight * 0.35) n.focusOn(c);
  }
  // the area the walk is in, framed on the image; brought into view, filling much of it. It is the shell's current area, which
  // its key 4 frames or leaves for the whole image (req/shell/analysis/area-key)
  function frameArea(go) {
    let f = $("#overlay").querySelector(".area-frame");
    const on = tagging() && st.area != null && !!st.W;
    if (!on) {
      if (f) f.style.display = "none";
      if (areaOffered != null) { areaOffered = null; shell.area.current(null); }
      return;
    }
    if (!f) { f = el("rect", { class: "area-frame" }); framing().append(f); }
    const [x, y, w, h] = areaRect(st.area), box = [x, y, x + w, y + h];
    for (const [k, v] of Object.entries({ x, y, width: w, height: h })) f.setAttribute(k, v);
    f.style.display = "";
    if (go || areaOffered !== st.area) { areaOffered = st.area; shell.area.current((framed) => (framed ? shell.viewer.frame(box, 0.6) : shell.viewer.fit())); }
    if (!go) return;
    shell.viewer.frame(box, 0.6);
  }
  // the keys (req/nor/truth/keys, req/shell/image/keys), wired by the shell from study.json's actions: it presses the
  // open item's buttons itself, and the states the keys wait on are told as they change; hiding the NoRs over the
  // image is the shell's key 2 (req/shell/image/markings-key)
  function tellKeys() {
    shell.actions.report({ tagging: tagging(), step: !!st.cur });
  }
  function renderTasks() {
    if (!truth()) return;
    const ready = !!st.meta && !!st.passes, areaCount = n.areaCount;
    st.areas = n.areasChecked();
    // the walk starts at its first step not done
    if (ready && st.cur === undefined) {
      const x = nextOpen(null);
      st.cur = x ? x.key : null; st.task = x ? x.t : "submit"; st.sel = x && x.c ? x.c.i : null; st.area = x ? x.a : null;
      n.placeRing(); frameArea();
    }
    // a step gone (an added NoR removed): the walk goes on from its area's check
    if (ready && st.cur && !walk().some((x) => x.key === st.cur)) { st.cur = "a:" + st.area; st.sel = null; st.task = "missed"; }
    // a task per area, as long as its steps and filled as far as they are done, counting nothing on its row
    // rows made anew for another grid would take what is on the open one with them
    if (!shell.tasks.row(areaKey(areaCount() - 1)) || shell.tasks.row(areaKey(areaCount()))) $("#nor-tasks").append($("#task-tools"), $("#task-now"), $(".missed-slot"), $("#area-check"));
    shell.tasks.list(areaRows());
    const w = ready ? walk() : [];
    for (let a = 0; a < areaCount(); a++) {
      const steps = w.filter((x) => x.a === a);
      shell.tasks.count(areaKey(a), ready ? steps.filter((x) => x.done).length : null, steps.length || 1, ready && areaDone(a, w), "");
    }
    // the open area: its tools on its row, its steps at its head, and the step's item under them
    const inArea = ready && st.task !== "submit" && st.area != null;
    const li = shell.tasks.open(inArea ? areaKey(st.area) : ready ? "submit" : null), now = $("#task-now"), tools = $("#task-tools");
    const c = ready && tagging() && st.sel != null ? n.candOf(st.sel) : null;
    if (li && inArea) {
      li.querySelector(".task-head").append(tools);
      const slot = $(".missed-slot");
      li.querySelector(".task-body").append(slot, $("#area-check"));
      if (st.task === "missed") slot.append(now); else slot.before(now);
      const finalists = w.filter((x) => x.a === st.area && x.t === "pass"), did = finalists.filter((x) => x.done).length;
      const checked = st.areas.has(st.area) && !n.waitingIn(st.area);
      shell.tasks.steps(areaKey(st.area), [
        { key: "pass", name: "Finalists", said: finalists.length ? `${did}/${finalists.length}` : "none", done: did === finalists.length },
        { key: "missed", name: "Missed", said: checked ? "done" : "to do", done: checked },
      ], st.task, goAreaStep);
    } else { $("#nor-tasks").append(tools, $(".missed-slot"), $("#area-check")); shell.tasks.steps(null); }
    tools.hidden = !li || !inArea;
    // the area's check: its words and button only on the area's own step
    const checking = !!st.cur && st.cur.startsWith("a:");
    $("#area-check").hidden = !checking;
    $("#card-menu").hidden = !c;
    $("#task-skip").disabled = !ready || !nextOpen(st.cur);
    $("#task-back").disabled = !st.back.length;
    $("#area-ok").disabled = st.area == null || !!n.waitingIn(st.area);
    now.hidden = !c;
    const was = $("#task-card .card"), fresh = c ? n.card(c, "task") : null;
    $("#task-card").replaceChildren(...(fresh ? [fresh] : []));
    if (was && fresh && was.dataset.i !== fresh.dataset.i) slideIn(was, fresh, st.taskDir || 1);
    st.taskDir = 0;
    drawAreaMap(ready);
    tellKeys();
  }
  // the areas on the minimap (req/nor/truth/order): each done, begun or not started, the walk's own marked; a click
  // opens one at its first step not done, else at its check
  function drawAreaMap(ready) {
    if (!ready) return shell.viewer.areaMap(null);
    const w = walk(), by = new Map();
    for (const x of w) by.set(x.a, [...(by.get(x.a) || []), x]);
    shell.viewer.areaMap({ n: AREAS.count(), now: st.area, state(a) {
      const steps = by.get(a), did = steps.filter((x) => x.done).length;
      return { mark: did === steps.length ? "done" : did ? "part" : "",
        title: `Area ${a + 1}: ${did === steps.length ? "done" : did ? `${did} of ${steps.length} steps done` : "not started"}` };
    }, pick(a) { const steps = by.get(a); goStep(steps.find((x) => !x.done) || steps.at(-1)); } });
  }
  // the next item's card slides in over the last one's, which slides out the other way
  function slideIn(was, fresh, dir) {
    if (matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    $("#task-stage").querySelectorAll(".leaving").forEach((e) => e.remove());
    const out = document.createElement("div"); out.className = "leaving"; out.setAttribute("aria-hidden", "true"); out.inert = true;
    out.append(was); $("#task-stage").append(out);
    const t = { duration: 220, easing: "cubic-bezier(.2,.7,.3,1)" };
    out.animate([{ transform: "none", opacity: 1 }, { transform: `translateX(${-dir * 60}%)`, opacity: 0 }], t).finished.then(() => out.remove(), () => out.remove());
    fresh.animate([{ transform: `translateX(${dir * 60}%)`, opacity: 0 }, { transform: "none", opacity: 1 }], t);
  }
  Object.assign(n, { gtState, gtButton, walk, taskItems, goTo, moveOn, tellKeys, renderTasks, step });
  // another count of areas: the walk starts again from its first step not done
  AREAS.on(() => { st.cur = undefined; st.back = []; renderTasks(); gtButton(); });
  $("#card-menu").open = false; $("#task-back").before($("#card-menu"));
  shell.tasks.list(areaRows(),
  { submit, pick: (k) => { if (st.meta && k.startsWith("a")) goArea(+k.slice(1)); },
    // a candidate on the image is its step of the walk (req/shell/ground-truth/selection)
    itemsOf: (c) => walk().filter((x) => x.c && x.c.i === c.i).map((x) => ({ task: areaKey(x.a), step: x.t, item: x.key, done: x.done })),
    go: (x) => goTo(x.item),
    current: () => (st.cur ? { task: areaKey(st.area), step: st.task, item: st.cur } : null),
    tagging: (on) => {
    $("#show-gt-frame").disabled = !on;
    // view mode: the walk let go, for edit mode to open again at its first step not done
    if (!truth()) { st.cur = undefined; st.task = null; st.area = null; st.sel = null; st.back = []; }
    n.moded();
    tellKeys();
    if (!st.meta || !st.passes) return;
    // started, the walk opens where it is, its area framed and brought into view; stopped, the image is as viewed
    renderTasks(); n.placeRing(); frameArea(on && st.area != null);
    if (on && st.sel != null && n.candOf(st.sel)) bringIntoView(n.candOf(st.sel));
  } });
  $("#show-gt-frame").disabled = true;

  // the next candidate by number among those on show; while the study makes ground truth, the walk's next or last step
  function step(dir) {
    if (truth()) return tagging() && (dir > 0 ? $("#task-skip").click() : $("#task-back").click());
    n.stepSelected(dir);
  }

  return {
    // the image alone, with no candidate
    blank: () => n.blankDoc(),
    step,
  };
}
