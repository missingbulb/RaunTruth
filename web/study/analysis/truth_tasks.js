// The study's Analysis Tasks in the shell's Analysis box (req/shell/ground-truth/tasks): under the box's header a strip of
// their progress, a bar of one part per task and a counter per task; under the runner the open task's row, and Upload last. The study says what its tasks are and how far each has
// got; how a task is worked through stays the study's, which puts what it needs on the open task's row. A task is open
// only while the user annotates, from the choice that enters annotation mode to its end (req/shell/annotate/choice).
"use strict";
import * as Areas from "../../models/gt_areas.js";
import { firstOpen } from "../../models/task_items.js";
import { countLabel } from "../../models/area_counts.js";
import { keptChildren } from "../../base/kept_children.js";
import { redraw } from "../../base/redrawn.js";
import { html, setHTML } from "../../base/dom.js";
/** @import { TaskDef, TaskHooks, TaskItem, TaskNow, TaskStep, TaskTools, TaskToolHooks } from "../study_contract.js" */
/** @import { Query } from "../../shell/page.js" */
/** @typedef {HTMLLIElement & {dataset: {task: string}}} TaskElement */
/** @typedef {{closest(selector: string): TaskElement | null} & Element} Closest */
/** @typedef {{tagging?: boolean, areas?: number | null}} Held */
/** @typedef {TaskStep & {on: boolean}} StepShown */
/** @typedef {TaskToolHooks & { menu?(items: NonNullable<NonNullable<TaskTools["options"]>["menu"]>, at: DOMRect): void }} RowHooks menu: its options asked for where they are a menu, at their cogwheel */

// started(): whether the study's first step is done; until it is, Submit stays off whatever the study says; heardBy(on):
// the shell's own listener, told as the study is each time tagging starts or stops; restated(): told each time the study
// says again how far its ground truth has got; changed(): whether the model differs from the store's copy, Update Common Model off where not;
// locked(): whether the image's model is locked (req/shell/extractions/lock), Update Common Model off while it is;
// held(patch): told each time tagging starts or stops, {tagging}, and the areas' count changes, {areas}
/**
 * @param {object} deps
 * @param {Query} deps.$
 * @param {(name: string, cls?: string) => SVGSVGElement} deps.icon
 * @param {() => boolean} deps.started
 * @param {(on: boolean) => void} deps.heardBy
 * @param {() => void} deps.restated
 * @param {() => boolean} deps.changed
 * @param {() => boolean} [deps.locked]
 * @param {(patch: Held) => void} [deps.held]
 */
export function truthTasks({ $, icon, started, heardBy, restated, changed, locked = () => false, held = () => {} }) {
  let pick = /** @type {((key: string) => void) | null} */ (null), submit = /** @type {(() => void) | null} */ (null), heard = /** @type {((on: boolean) => void) | null} */ (null), untick = /** @type {((key: string) => void) | null} */ (null), wants = false, on = false;
  // the study's items on the image (req/shell/ground-truth/selection): itemsOf(thing), go(item), current(); listed, whether
  // it has said its tasks
  let itemsOf = /** @type {((thing: unknown) => readonly TaskItem[] | null | undefined) | null} */ (null), go = /** @type {((item: TaskItem) => void) | null} */ (null), current = /** @type {(() => TaskNow | null) | null} */ (null), listed = false;
  // the areas each way the study's walk takes, null for a study not walked by areas; who hears each change of it
  let n = /** @type {number | null} */ (null), moved = /** @type {((count: number) => void)[]} */ ([]);
  // the open task's steps, kept by key from one redraw to the next so the keyboard stays on a step (req/shell/kept-lists):
  // their group, its buttons and the pick their clicks go to
  let stepBox = /** @type {HTMLDivElement | null} */ (null), stepKids = /** @type {ReturnType<typeof keptChildren<StepShown, HTMLButtonElement>> | null} */ (null), stepPick = /** @type {((key: string) => void) | null | undefined} */ (null);
  /** @type {(b: HTMLButtonElement, t: StepShown) => void} */
  const drawStep = (b, t) => {
    const text = t.said ? `${t.name} ${t.said}` : t.name;
    if (b.textContent !== text) b.textContent = text;
    if (b.getAttribute("aria-pressed") !== String(t.on)) b.setAttribute("aria-pressed", String(t.on));
    b.classList.toggle("done", !!t.done);
  };
  /** @param {StepShown} t */
  const makeStep = (t) => {
    const b = Object.assign(document.createElement("button"), { type: "button" });
    b.dataset.step = t.key; b.dataset.log = `step.${t.key}`; b.onclick = () => stepPick?.(t.key);
    drawStep(b, t);
    return b;
  };
  // the open task's tools: what the study says its step offers, who hears them pressed, and their place on its row
  let offered = /** @type {TaskTools | null} */ (null), toolHooks = /** @type {RowHooks} */ ({}), toolBox = /** @type {HTMLSpanElement | null} */ (null);
  const optionsOpen = () => !!toolBox?.isConnected && !!offered?.options?.open;
  function makeTools() {
    const box = /** @type {HTMLSpanElement} */ (/** @type {HTMLTemplateElement} */ ($('template[data-template="task-tools"]')).content.cloneNode(true).firstChild);
    const on = (/** @type {string} */ id, /** @type {() => void} */ press) => { /** @type {HTMLButtonElement} */ (box.querySelector(id)).onclick = press; };
    on("#task-back", () => toolHooks.back?.());
    on("#task-skip", () => toolHooks.skip?.());
    on("#task-options", () => {
      const menu = offered?.options?.menu;
      if (menu) toolHooks.menu?.(menu, /** @type {Element} */ (box.querySelector("#task-options")).getBoundingClientRect()); else toolHooks.options?.(!optionsOpen());
    });
    return box;
  }
  function drawTools() {
    const li = rows().find((x) => x.classList.contains("now"));
    if (!li || !offered || !(offered.options || offered.back !== undefined || offered.skip !== undefined)) return void toolBox?.remove();
    const box = toolBox ??= makeTools(), { options } = offered;
    for (const [id, can] of /** @type {const} */ ([["#task-back", offered.back], ["#task-skip", offered.skip]])) {
      const b = /** @type {HTMLButtonElement} */ (box.querySelector(id));
      if (b.hidden !== (can === undefined)) b.hidden = can === undefined;
      if (b.disabled !== !can) b.disabled = !can;
    }
    const cog = /** @type {HTMLButtonElement} */ (box.querySelector("#task-options"));
    if (cog.hidden !== !options) cog.hidden = !options;
    if (options && cog.dataset.help !== options.title) { cog.dataset.help = options.title; cog.setAttribute("aria-label", options.title); }
    if (cog.getAttribute("aria-expanded") !== String(!!options?.open)) cog.setAttribute("aria-expanded", String(!!options?.open));
    if (cog.ariaHasPopup !== (options?.menu ? "menu" : null)) cog.ariaHasPopup = options?.menu ? "menu" : null;
    const head = /** @type {HTMLElement} */ (li.querySelector(".task-head"));
    if (box.parentElement !== head) head.append(box);
  }
  // options open are shut by Escape and by a press anywhere but on their button or in the study's panel, which shuts its own
  document.addEventListener("pointerdown", (e) => { if (optionsOpen() && !/** @type {Element} */ (e.target).closest("#task-options, #tasks-panel")) toolHooks.options?.(false); });
  document.addEventListener("keydown", (e) => { if (e.key === "Escape" && optionsOpen()) toolHooks.options?.(false); });
  redraw($("#gt-areas"), ...Areas.COUNTS.map((k) => new Option(countLabel(k), String(k))));
  $("#gt-areas").onchange = (e) => { n = +/** @type {HTMLSelectElement} */ (e.target).value; held({ areas: n }); for (const fn of moved) fn(n); };
  const rows = () => [.../** @type {HTMLCollectionOf<TaskElement>} */ ($("#gt-tasks").children)].filter((li) => li.dataset.task && li.dataset.task !== "submit");
  /** @param {string} key */
  const counter = (key) => [.../** @type {HTMLCollectionOf<TaskElement>} */ ($("#gt-counters").children)].find((b) => b.dataset.task === key);
  /** @param {string} key */
  const row = (key) => rows().find((li) => li.dataset.task === key) || null;
  /** @param {string} key */
  const part = (key) => [.../** @type {HTMLCollectionOf<TaskElement>} */ ($("#gt-bar").children)].find((p) => p.dataset.task === key);
  const ico = $("#gt-submit .gt-ico");
  redraw(ico, ...["done", "part", "todo"].map((n) => icon(n, n)));

  $("#gt-submit").onclick = () => submit?.();
  $("#gt-tasks").addEventListener("click", (e) => {
    const t = /** @type {Element} */ (e.target).closest("button.t, button.tick"), li = /** @type {TaskElement | null | undefined} */ (t?.closest("li"));
    if (!li || li.parentElement !== $("#gt-tasks")) return;
    // a done task's tick takes it back where the study says how, else opens it again as its name does
    if (/** @type {Element} */ (t).classList.contains("tick") && untick) return untick(li.dataset.task);
    pick?.(li.dataset.task);
  });
  $("#gt-counters").addEventListener("click", (e) => { const b = /** @type {Closest} */ (e.target).closest("button[data-task]"); if (b) pick?.(b.dataset.task); });
  $("#gt-bar").addEventListener("click", (e) => { const p = /** @type {Closest} */ (e.target).closest("span[data-task]"); if (p) pick?.(p.dataset.task); });
  // Upload's tooltip: what the study says is left to do, else the tasks still open, by name
  let said = "";
  const saves = $("#gt-submit").dataset.help ?? "";
  function retitle() {
    const done = new Set(rows().filter((li) => li.classList.contains("done")).map((li) => li.dataset.task));
    const open = [.../** @type {HTMLCollectionOf<TaskElement>} */ ($("#gt-bar").children)].filter((p) => !done.has(p.dataset.task)).map((p) => p.dataset.help);
    const submit = $("#gt-submit");
    const left = said || (open.length ? `Tasks left: ${open.join(", ")}.` : "");
    const says = locked() ? "The model is locked by the study's owner"
      : `${saves}${left ? ` ${left}` : ""}`;
    if (submit.dataset.help !== says) submit.dataset.help = says;
  }
  /** @param {boolean} now */
  function tagged(now) {
    if (!now) for (const el of [...rows(), ...$("#gt-counters").children, ...$("#gt-bar").children]) el.classList.remove("now");
  }
  const itemed = () => { if (on && !(itemsOf && go && current)) console.error("the study's tasks name no items on the image: it gives no itemsOf, go and current (req/shell/ground-truth/selection)"); };

  const api = {
    // tasks: [{key, name, title}] in the order they are done, or null to show none for now; hooks: {pick(key), submit(),
    // tagging(on), untick(key), itemsOf(thing), go(item), current()}, tagging heard each time tagging starts or stops, untick
    // how the study takes a done task back; itemsOf the task items a thing on the image is, [{task, step, item, done}],
    // go(item) making one the open task's item and current() saying which is, {task, step, item}, item null where the open
    // task has none (req/shell/ground-truth/selection). The same tasks again keep their rows, and what the study put on them.
    /**
     * @param {readonly TaskDef[] | null} tasks
     * @param {TaskHooks<unknown>} [hooks]
     */
    list(tasks, hooks = {}) {
      pick = hooks.pick || pick; submit = hooks.submit || submit; heard = hooks.tagging || heard; untick = hooks.untick || untick;
      itemsOf = hooks.itemsOf || itemsOf; go = hooks.go || go; current = hooks.current || current;
      const late = !listed;
      listed = true;
      if (!tasks) api.tagging(false);
      // tasks said only once the user annotates hear of it as those said before do
      if (late && on) { heard?.(on); itemed(); }
      $("#gt-list").hidden = !tasks;
      if (!tasks || rows().map((li) => li.dataset.task).join() === tasks.map((t) => t.key).join()) return;
      for (const li of rows()) li.remove();
      $("#gt-bar").replaceChildren(); $("#gt-counters").replaceChildren();
      for (const t of tasks) {
        const li = document.createElement("li");
        li.dataset.task = t.key;
        setHTML(li, html`<div class="task-head"><button class="tick" data-log="task.${t.key}.reopen" type="button" role="checkbox" aria-checked="true" aria-label="Task done" data-help="Done. Press to open it again"></button><button class="t" data-log="task.${t.key}" type="button"><span class="n"></span> </button></div><div class="task-body"></div>`);
        const b = /** @type {HTMLElement} */ (li.querySelector(".t"));
        b.append(t.name);
        if (t.title) b.dataset.help = t.title;
        $("#tasks-panel").before(li);
        const c = Object.assign(document.createElement("button"), { type: "button" });
        setHTML(c, html`<span class="n"></span> `);
        c.dataset.task = t.key; c.hidden = true; c.append(t.name, Object.assign(document.createElement("span"), { className: "tick", ariaHidden: "true" }));
        if (t.title) c.dataset.help = t.title;
        $("#gt-counters").append(c);
        const p = document.createElement("span");
        p.dataset.task = t.key; p.dataset.help = t.name;
        $("#gt-bar").append(p);
      }
      api.ready(false);
    },
    // how far a task has got: did of all, done once every one is (or as the study says); did null while not known,
    // of null for a task with no total, which shows its count alone and is done when the study says; shown, when given,
    // what the row says in the count's place, "" for nothing, the bar's part still did of all
    /**
     * @param {string} key
     * @param {number | null} did
     * @param {number | null} of
     * @param {boolean} [done]
     * @param {string} [shown]
     */
    count(key, did, of, done = did != null && /** @type {number} */ (of) > 0 && did >= /** @type {number} */ (of), shown) {
      const li = row(key), p = /** @type {TaskElement} */ (part(key));
      if (!li) return;
      const says = shown ?? (did == null ? "" : of == null ? String(did) : `${did}/${of}`), c = /** @type {TaskElement} */ (counter(key));
      /** @type {HTMLElement} */ (li.querySelector(".n")).textContent = /** @type {HTMLElement} */ (c.querySelector(".n")).textContent = says;
      // a task that says no count is its bar part alone, done or not
      c.hidden = !says; li.classList.toggle("bare", !says);
      li.classList.toggle("done", !!done); c.classList.toggle("done", !!done);
      retitle();
      const whole = of == null ? 1 : Math.max(of, 1), part_ = of == null ? (done ? 1 : 0) : did != null && of ? Math.min(did / of, 1) : 0;
      p.style.flexGrow = String(did == null ? 1 : whole); p.style.setProperty("--done", String(did == null ? 0 : part_));
    },
    // the open task, its name in bold: its row, for the study to put its item and tools on; null for none, and
    // always null while the user is not annotating
    /**
     * @param {string | null} key
     * @returns {TaskElement | null}
     */
    open(key) {
      if (!on) key = null;
      for (const el of [...rows(), .../** @type {HTMLCollectionOf<TaskElement>} */ ($("#gt-counters").children), .../** @type {HTMLCollectionOf<TaskElement>} */ ($("#gt-bar").children)]) el.classList.toggle("now", el.dataset.task === key);
      // walked by areas, the open area's row alone is listed (req/shell/ground-truth/tasks); its part of the bar stands for each
      for (const li of rows()) li.hidden = n != null && li.dataset.task !== key;
      drawTools();
      return key == null ? null : row(key);
    },
    // the steps of the open task, at the head of its work: steps [{key, name, said, done}], now the one on, pick(key) heard
    // on a click; none, or no open task, clears them
    /**
     * @param {string | null} key
     * @param {readonly TaskStep[] | null} [steps]
     * @param {string | null} [now]
     * @param {(key: string) => void} [pick]
     */
    steps(key, steps, now, pick) {
      for (const el of $("#gt-tasks").querySelectorAll(".gt-steps")) if (el !== stepBox) el.remove();
      const li = key == null ? null : row(key);
      if (!li || !steps?.length) { stepBox?.remove(); stepBox = stepKids = null; return; }
      if (!stepBox) {
        stepBox = Object.assign(document.createElement("div"), { className: "gt-steps", role: "group" });
        stepBox.setAttribute("aria-label", "The tile's steps");
        stepKids = keptChildren(stepBox, makeStep, { refresh: drawStep });
      }
      stepPick = pick;
      /** @type {NonNullable<typeof stepKids>} */ (stepKids).set(steps.map((t) => ({ ...t, on: t.key === now })));
      const body = /** @type {HTMLElement} */ (li.querySelector(".task-body"));
      if (body.firstElementChild !== stepBox) body.prepend(stepBox);
    },
    // the tools on the open task's row, for the step at hand: back and skip, each true where it can be pressed and false
    // where not, options its cogwheel, {open, title}, title its help; one not named is not there, and null for none.
    // hooks: {back(), skip(), options(open)}, options asked to open or shut, which the study answers by saying them again
    /**
     * @param {TaskTools | null} tools
     * @param {RowHooks} [hooks]
     */
    tools(tools, hooks) { offered = tools; if (hooks) toolHooks = hooks; drawTools(); },
    // whether the user annotates now; with a value, annotation started or ended, the study told when it changes
    /**
     * @param {boolean} [now]
     * @returns {boolean}
     */
    tagging(now) {
      if (now === undefined) return on;
      now = !!now;
      if (now === on) return on;
      on = now; held({ tagging: on }); tagged(on); heardBy?.(on); heard?.(on);
      if (listed) itemed();
      return on;
    },
    // a thing picked on the image while the user annotates opens its task at it (req/shell/ground-truth/selection): whether
    // it was one of the tasks' items
    /** @param {unknown} thing */
    picked(thing) {
      if (!on || thing == null || !itemsOf) return false;
      const e = firstOpen(itemsOf(thing) ?? []);
      if (!e) return false;
      /** @type {(item: TaskItem) => void} */ (go)(e);
      const now = /** @type {() => TaskNow | null} */ (current)();
      if (now?.task !== e.task || now?.item !== e.item || (e.step != null && now?.step !== e.step))
        console.error(`the item picked is not the open task's (req/shell/ground-truth/selection): picked ${JSON.stringify(e)}, open ${JSON.stringify(now)}`);
      return true;
    },
    // the open task's item, {task, step, item}; null while the user does not annotate
    current: () => (on ? current?.() ?? null : null),
    row,
    // the areas the study's ground truth is walked through (req/shell/ground-truth/areas): count(), the areas each way now,
    // the whole field where the study's settings name no count; on(fn), fn(count) heard each time the tagger chooses another;
    // place(a), areaAt(fx, fy) and box(a, W, H), as gt_areas.js, at the count now
    areas: {
      count: () => n ?? 1,
      /** @param {(count: number) => void} fn */
      on(fn) { moved.push(fn); },
      /** @param {number} a */
      place: (a) => Areas.place(a, n ?? 1),
      /** @type {(fx: number, fy: number) => number} */
      areaAt: (fx, fy) => Areas.areaAt(fx, fy, n ?? 1),
      /** @type {(a: number, W?: number, H?: number) => [x0: number, y0: number, x1: number, y1: number]} */
      box: (a, W, H) => Areas.box(a, n ?? 1, W, H),
    },
    // the study arriving: start, the count it starts at from its study.json, or none
    /** @param {number | null} [start] */
    mount(start) {
      n = start ?? null; moved = []; held({ areas: n });
      $("#gt-areas-row").hidden = n == null;
      if (n != null) /** @type {HTMLSelectElement} */ ($("#gt-areas")).value = String(n);
    },
    // whether Submit can be pressed, whether the ground truth is done, partly done or not started where known, and
    // what is left to do as its tooltip
    /**
     * @param {boolean} on
     * @param {"done" | "part" | "todo"} [state]
     * @param {string} [title]
     */
    ready(on, state, title) {
      const b = /** @type {HTMLButtonElement} */ ($("#gt-submit"));
      wants = !!on; b.disabled = !wants || !started() || !changed() || locked();
      if (!state) delete b.dataset.state; else if (b.dataset.state !== state) b.dataset.state = state;
      said = title || ""; retitle();
      restated?.();
    },
    // the study's steps moved: Submit follows its first one
    stepped() { /** @type {HTMLButtonElement} */ ($("#gt-submit")).disabled = !wants || !started() || !changed() || locked(); retitle(); },
    // the study leaving: its tasks go
    leave() {
      api.tagging(false);
      pick = submit = heard = untick = itemsOf = go = current = stepBox = stepKids = stepPick = offered = null; toolHooks = {}; drawTools(); listed = false; n = null; held({ areas: n }); moved = []; $("#gt-areas-row").hidden = true; /** @type {HTMLSelectElement} */ ($("#gt-areas")).selectedIndex = 0;
      for (const li of rows()) li.remove();
      $("#gt-bar").replaceChildren(); $("#gt-counters").replaceChildren(); $("#gt-list").hidden = true; api.ready(false);
    },
  };
  return api;
}
