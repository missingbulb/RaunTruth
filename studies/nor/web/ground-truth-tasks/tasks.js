// The NoR Finder's ground-truth tasks, in the panel of their own (req/shell/study/sandbox/panels): one item at a time, tile
// by tile, the walk's tile framed on the image and all of them on the minimap, its node's card (card.js), how finished the
// ground truth is, and what its upload says. It moves the walk, but for what the right-click menu does (logic.js); where the
// walk stands is computed by model/walk.js.
import * as C from "../model/nodes.js";
import * as W from "../model/walk.js";
import { nodeCard } from "./card.js";
/** @import { NorPanel, NorPatch, NorSnapshot, NorView } from "../nor_shell.js" */
/** @import { Grid, Place, Step, StepType } from "../model/walk.js" */

export const watches = { tasks: ["model", "ui.selected", "ui.task", "ui.area", "ui.tagging", "ui.areas", "study.answer", "study.back", "study.dir", "study.went", "page.image", "page.toggles"] };

/** @param {NorPanel} shell */
export function mount(shell) {
  // the study's own state is its logic's to begin with, which may be there after this panel: until then none of it is
  const { $ } = shell, w = shell.watched, tiles = shell.tasks.areas, NONE = Object.freeze(/** @type {string[]} */ ([]));
  const button = (/** @type {string} */ selector) => /** @type {HTMLButtonElement} */ ($(selector));
  const nodes = C.onShow(), runOf = (/** @type {NorSnapshot} */ s) => nodes(s.model, s.study.answer);
  const walkOf = (/** @type {NorSnapshot} */ s) => { const run = runOf(s); return { s, run, ...W.walkOf(s, run, tiles) }; };

  // ---------- the walk moved ----------
  // Each move waits for the one before to have come back from the page, so that two keys pressed fast each act on the item
  // they find, never both on the first.
  let moves = /** @type {Promise<unknown>} */ (Promise.resolve()), arrived = () => {};
  const inTurn = (/** @type {() => unknown} */ move) => { moves = shell.work.during(moves.then(move, move)); };
  /** @typedef {(steps: readonly Step[], p: Place, s: NorView) => NorPatch | null} Move */
  /** @param {Move} patchOf */
  function put(patchOf) {
    const { s, w: steps, p } = walkOf(w.get()), patch = patchOf(steps, p, s.study);
    if (!patch) return undefined;
    w.set(patch);
    return patch.went === undefined ? undefined : /** @type {Promise<void>} */ (new Promise((ok) => { arrived = ok; }));
  }
  const go = (/** @type {Move} */ patchOf) => inTurn(() => put(patchOf));
  w.watch("arrived", (s) => ({ went: s.study.went, image: s.page.image }), () => arrived(), { same: w.shallow });

  // a verdict on the card's node, by its thumb, a second press undoing it; one made or changed moves the walk on
  const card = nodeCard(shell, { runOf, opened: (is) => { open = is; tools(); }, decide: (_id, way) => inTurn(async () => {
    const { s, run } = walkOf(w.get()), c = s.ui.tagging ? C.nodeOf(s.model, run, s.ui.selected) : null;
    if (!c || (way === "remove" && !c.added)) return undefined;
    const v = C.verdictOf(s.model, c);
    if (!await shell.gt.act(C.verdictAction(c, way === "up" ? (v === "in" ? null : "approve") : way === "down" && v === "out" ? null : "reject"))) return undefined;
    const now = w.get(), cc = C.nodeOf(now.model, runOf(now), c.id);
    return cc && C.verdictOf(now.model, cc) ? put(W.moveOn) : undefined;
  }) });
  const skip = () => go((steps, p, s) => { const x = W.nextOpen(steps, p.cur); return x ? W.goTo(steps, x.key, {}, p, s) : null; });
  // Back skips a step that is gone (an added NoR removed)
  const back = () => go(W.goBack);
  // the page draws them on the tile's row (req/shell/ground-truth/task-tools): what the step at hand offers, null outside a
  // tile, and whether its card's options are open
  let offers = /** @type {{ back: boolean, skip: boolean, card: boolean } | null} */ (null), open = false;
  const tools = () => shell.tasks.tools(offers && { back: offers.back, skip: offers.skip, ...(offers.card ? { options: { open, title: "Card options" } } : {}) },
    { back, skip, options: (is) => card.options(is) });
  button("#area-ok").onclick = () => inTurn(async () => {
    const { grid, p } = walkOf(w.get());
    if (p.area == null || !grid) return undefined;
    return await shell.gt.act({ type: "check-area", area: p.area, grid: grid.n, box: grid.box(p.area), on: true }) ? put(W.moveOn) : undefined;
  });

  // where the walk starts, and where it goes on from a step that is gone, written back to the view state; of other nodes, or
  // another count of tiles, it starts again from its first step not done
  w.watch("settle", (s) => ({ run: runOf(s), model: s.model, ...s.ui }), ({ run, areas }, was, s) => {
    const again = !!was && (was.run !== run || was.areas !== areas), ui = again && s.ui.tagging ? { ...s.ui, task: null, area: null, selected: null } : s.ui;
    const patch = W.settled(W.walkOf({ ...s, model: s.model, page: s.page, ui }, run, tiles).p, s.ui);
    if (again || patch) w.set({ ...(again ? { back: NONE } : {}), ...patch });
  }, { same: w.shallow });

  // ---------- a task per tile, then Submit ----------
  /** @param {number | null} n */
  const rowsOf = (n) => Array.from({ length: (n ?? 1) ** 2 }, (_, a) => ({ key: W.areaKey(a), name: `Tile ${a + 1}`, title: "Every node in the tile decided, and the tile checked for NoRs the finder missed" }));
  // How finished the ground truth is (model/walk.js progress), and what the file it gives marks: each node approved or
  // rejected, each added NoR approved. A node nobody voted on is ambiguous and is only listed.
  const progressOf = (/** @type {NorSnapshot} */ s) => {
    const { run, grid, w: steps } = walkOf(s);
    return W.progress(s.model, run, s.ui.tagging, steps, W.areasChecked(s.model, grid), grid?.count ?? 0);
  };
  const hooks = {
    submit() {
      const s = w.get(), m = s.model;
      shell.submitTruth({ count: m ? m.nodes.filter((c) => c.approved).length + m.deleted.length + m.added.filter((a) => a.approved).length : 0,
        items: progressOf(s).items.map(({ grade: _, ...item }) => item),
        empty: "Vote on nodes with the thumbs, or right-click the image to add a NoR the finder missed.", fromStore: true });
    },
    pick(/** @type {string} */ k) { if (runOf(w.get()) && k.startsWith("a")) go((steps, p, s) => W.goArea(steps, +k.slice(1), p, s)); },
    // a node on the image is its step of the walk (req/shell/ground-truth/selection)
    itemsOf: (/** @type {string} */ id) => walkOf(w.get()).w.filter((x) => x.c && x.c.id === id).map((x) => ({ task: W.areaKey(x.a), step: x.t, item: x.key, done: x.done })),
    go: (/** @type {{ item: unknown }} */ x) => go((steps, p, s) => W.goTo(steps, /** @type {string} */ (x.item), {}, p, s)),
    // the walk's next or last step; while viewing, the next node by number of those on show
    swipe(/** @type {number} */ dir) {
      const s = w.get(), { model: m, page: { toggles } } = s, run = runOf(s);
      if (s.ui.tagging) return dir > 0 ? skip() : back();
      const list = [...C.addedNodes(m), ...(run?.order ?? [])].filter((c) => toggles[C.result(m, c.i) === null ? "show-pass" : "show-fails"]);
      if (!list.length) return;
      const k = list.findIndex((c) => c.id === s.ui.selected), c = list[k < 0 ? (dir > 0 ? 0 : list.length - 1) : (k + dir + list.length) % list.length];
      w.set({ selected: c.id });
      shell.view.focus(c.cx, c.cy);
    },
    // view mode: the walk let go, for edit mode to open again at its first step not done
    tagging(/** @type {boolean} */ on) { if (!on) w.set({ task: null, area: null, selected: null, back: NONE }); },
  };
  w.watch("rows", (s) => s.ui.areas, (n) => shell.tasks.list(rowsOf(n), hooks));
  // each tile's row as long as its steps and filled as far as they are done, counting nothing on its row
  w.watch("counts", (s) => {
    const { run, grid, w: steps } = walkOf(s);
    return { n: s.ui.areas, steps: s.ui.tagging && run ? W.areaSteps(steps, grid) : null };
  }, (now, was) => rowsOf(now.n).forEach(({ key }, a) => {
    const x = now.steps?.[a], y = was?.steps?.[a];
    if (was?.n === now.n && !x === !y && x?.did === y?.did && x?.of === y?.of) return;
    shell.tasks.count(key, x ? x.did : null, x?.of || 1, !!x && x.did === x.of, "");
  }), { same: w.shallow });

  // the open tile: its steps at its head, its tools, and the step's item
  w.watch("open", (s) => {
    const { run, grid, w: steps, p } = walkOf(s), ready = s.ui.tagging && !!run, inArea = ready && p.t !== "submit" && p.area != null;
    const finals = inArea ? steps.filter((x) => x.a === p.area && x.t === "pass") : [], waiting = inArea && !!W.waitingIn(s.model, /** @type {Readonly<Grid>} */ (grid), /** @type {number} */ (p.area));
    return { n: s.ui.areas, ready, inArea, area: p.area, t: p.t, cur: p.cur, did: finals.filter((x) => x.done).length, of: finals.length,
      checked: inArea && W.areasChecked(s.model, grid).has(/** @type {number} */ (p.area)) && !waiting, waiting, card: inArea && !!C.nodeOf(s.model, run, s.ui.selected), skip: ready && !!W.nextOpen(steps, p.cur), back: s.study.back?.length > 0 };
  }, (o) => {
    const key = o.inArea ? W.areaKey(/** @type {number} */ (o.area)) : null;
    shell.tasks.open(key ? { task: key, step: o.t, item: o.cur } : o.ready ? { task: "submit", item: null } : null);
    if (key) shell.tasks.steps(key, [
      { key: "pass", name: "Finalists", said: o.of ? `${o.did}/${o.of}` : "none", done: o.did === o.of },
      { key: "missed", name: "Missed", said: o.checked ? "done" : "to do", done: o.checked },
    ], o.t, (t) => go((steps, p, s) => W.goAreaStep(steps, /** @type {StepType} */ (t), p, s)));
    else shell.tasks.steps(null);
    offers = o.inArea ? { back: o.back, skip: o.skip, card: o.card } : null;
    tools();
    // the tile's check: its words and button only on the tile's own step
    $("#area-check").hidden = !(o.inArea && o.cur?.startsWith("a:"));
    button("#area-ok").disabled = o.waiting;
  }, { same: w.shallow });

  // ---------- over the image ----------
  // the tiles on the minimap (req/nor/truth/order): each done, begun or not started, the walk's own marked; a click
  // opens one at its first step not done, else at its check
  w.watch("map", (s) => {
    const { run, grid, w: steps, p } = walkOf(s);
    return s.ui.tagging && run && grid ? { n: grid.n, now: p.area, steps: W.areaSteps(steps, grid) } : null;
  }, (o) => tiles.map(o && { n: o.n, now: o.now,
    state(a) {
      const { did, of } = o.steps[a];
      return { mark: did === of ? "done" : did ? "part" : "", title: `Tile ${a + 1}: ${did === of ? "done" : did ? `${did} of ${of} steps done` : "not started"}` };
    },
    pick: (a) => go((all, p, s) => W.goArea(all, a, p, s)) }), { same: w.shallow });

  // The tile the walk is in is the page's current one, which its key T frames or leaves for the whole image
  // (req/shell/analysis/area-key). It is brought into view as annotating starts, and as the walk goes to another tile or to a
  // tile's check, but not as a run ends while annotating; inside one, the image pans to the node only when it is out of the
  // middle of the view.
  let offered = "";
  w.watch("frame", (s) => {
    const { run, grid, p } = walkOf(s), on = s.ui.tagging && !!run && !!grid && p.area != null;
    return { tagging: s.ui.tagging, area: on ? p.area : null, box: on ? grid.box(/** @type {number} */ (p.area)).join() : "", sel: p.sel, went: s.study.went };
  }, ({ area, box, sel, went }, was, s) => {
    if (area == null) { if (offered) tiles.current(null); offered = ""; return; }
    const started = !was?.tagging, moved = !!was && went !== was.went, whole = started || (moved && (area !== was.area || sel == null));
    if (whole || box !== offered) tiles.current(/** @type {[number, number, number, number]} */ (box.split(",").map(Number)), 0.6, { still: !whole });
    offered = box;
    const c = C.nodeOf(s.model, runOf(s), sel);
    if (c && (started || (moved && !whole))) shell.view.focus(c.cx, c.cy);
  }, { same: w.shallow });

  // the states the keys wait on (req/nor/truth/keys, req/shell/image/keys), wired by the page from study.json's actions
  w.watch("keys", (s) => ({ tagging: s.ui.tagging, step: !!walkOf(s).p.cur }), (k) => shell.actions.report(k), { same: w.shallow });

  // Submit: how finished the ground truth is, once a finder has run
  w.watch("ready", (s) => {
    if (!runOf(s)) return null;
    const { state, items } = progressOf(s), open = items.filter((t) => t.grade && !t.ok);
    return { state, title: (open.length ? open.map((t) => t.text + ".").join(" ") : s.ui.tagging ? "Every task is done." : "Every finalist has your verdict.") + " Click to export or submit." };
  }, (o) => shell.tasks.ready(!!o, o?.state, o?.title), { same: w.shallow });
}
