// The Microglia Finder's ground-truth tasks, in the panel of their own (req/shell/study/sandbox/panels,
// req/microglia/truth/tasks): one cell at a time, area by area, the walk's area framed on the image and all of them on the
// minimap, the walk's cell in its card, how finished the ground truth is, and what its upload says. It moves the walk, but
// for what the right-click menu does (logic.js); where the walk stands is computed by model/walk.js.
import * as G from "../model/gt_actions.js";
import { radius, fieldIn, verdict, checked, cell } from "../model/cells.js";
import { decode } from "../model/masks.js";
import { walk, nextOpen, goTo, moveOn, skip, back, goArea, goAreaStep, settle, areas, progress, restart } from "../model/walk.js";
import { cellOfElement } from "../model/drawn.js";
/** @import { MgPanel, MgSnapshot, Tool } from "../microglia_shell.js" */
/** @import { Model, Cell, Verdict, Action } from "../model/gt_actions.js" */
/** @import { Field } from "../model/cells.js" */
/** @import { Step, StepKind, WalkUi, WalkView, WalkPatch, AreaProgress } from "../model/walk.js" */

export const watches = { tasks: ["model", "blank", "ui.selected", "ui.task", "ui.area", "ui.tagging", "ui.areas",
  "study.started", "study.back", "study.moved", "study.frame", "study.tool", "page.image"] };

// the Ring colour where the study's settings give none
const RING = "#ffd400";

/** @param {MgPanel} shell */
export function mount(shell) {
  const { $ } = shell, w = shell.watched, tiles = shell.tasks.areas;
  const ringColour = shell.manifest.groundTruth?.ring ?? RING;
  const button = (/** @type {string} */ selector) => /** @type {HTMLButtonElement} */ ($(selector));
  const areaKey = (/** @type {number} */ a) => "a" + a;
  const countOf = (/** @type {number | null} */ n) => (n ?? 0) ** 2;
  const areaRows = (/** @type {number | null} */ n) => Array.from({ length: countOf(n) }, (_, a) => ({ key: areaKey(a), name: `Tile ${a + 1}`, title: "Every cell in the tile decided, and the tile checked for missed microglia" }));

  // the walk as the snapshot has it: the field its areas cut, its steps, where it stands, how far each area has got
  const fieldFor = w.memo(/** @param {number | null} n @param {MgSnapshot["page"]["image"]} image */ (n, image) => fieldIn(tiles, n, image));
  const field = (/** @type {MgSnapshot} */ s) => fieldFor(s.ui.areas, s.page.image);
  const steps = (/** @type {MgSnapshot} */ s) => walk(s.model, field(s));
  /** @type {readonly AreaProgress[] | undefined} */
  let areasWere;
  const areasOf = w.memo(/** @param {readonly Step[]} wk @param {number | null} n */ (wk, n) => (areasWere = areas(wk, n, areasWere)));
  const progressOf = w.memo(/** @param {Model | null} m @param {readonly Step[]} wk @param {number | null} n */ (m, wk, n) => progress(m, wk, countOf(n)));
  const ready = (/** @type {MgSnapshot} */ s) => !!s.model && !!field(s);
  // the walk begins once an algorithm has run: on the empty model Start gives, no area is open (req/microglia/truth/tasks)
  const walking = (/** @type {MgSnapshot} */ s) => ready(s) && !s.blank;
  const inArea = /** @returns {s is MgSnapshot & { readonly ui: { readonly area: number } }} */ (/** @type {MgSnapshot} */ s) => walking(s) && s.ui.tagging && s.ui.area != null;
  const stepOf = (/** @type {MgSnapshot} */ s) => steps(s).find((x) => x.key === s.ui.task) ?? null;

  // ---------- the walk moved ----------
  // this panel can run before the logic has declared the study's view state, and may write none of the walk until then
  const declared = () => !!w.get().study.back;
  // Each move waits for the one before to have come back from the page, so that two keys pressed fast each act on the
  // item they find, never both on the first.
  let moves = /** @type {Promise<unknown>} */ (Promise.resolve()), arrived = () => {};
  const inTurn = (/** @type {() => unknown} */ move) => { moves = shell.work.during(moves.then(move, move)); };
  /** @typedef {(m: Model | null, f: Field | null, ui: WalkUi, study: WalkView) => WalkPatch | null} Move */
  /** @param {Move} to */
  function put(to) {
    const s = w.get(), patch = to(s.model, field(s), s.ui, s.study);
    if (!patch || !declared()) return undefined;
    w.set(patch);
    return patch.moved === undefined ? undefined : /** @type {Promise<void>} */ (new Promise((ok) => { arrived = ok; }));
  }
  const go = (/** @type {Move} */ to) => inTurn(() => put(to));
  w.watch("arrived", (s) => ({ moved: s.study.moved, image: s.page.image }), () => arrived(), { same: w.shallow });
  const act = (/** @type {Action} */ a) => shell.gt.act(a);

  // where the walk stands once the model or the tagging changed: begun, or moved off a step gone
  const settled = w.memo(settle);
  w.watch("settle", (s) => settled(walking(s) ? s.model : null, field(s), s.ui, s.study), (p) => { if (p) w.set(p); });
  // another count of areas starts the walk again
  w.watch("count", (s) => s.ui.areas, (n, was) => { if (was !== undefined && was !== n && declared()) w.set(restart); });

  // ---------- a task per area, then Save ----------
  const hooks = {
    submit() {
      const s = w.get(), m = s.model;
      shell.submitTruth({ count: m ? m.cells.filter((c) => c.verdict).length + m.checked.length : 0, items: progressOf(m, steps(s), s.ui.areas).items, empty: "" });
    },
    pick(/** @type {string} */ k) { if (walking(w.get()) && k.startsWith("a")) go((m, f, ui, study) => goArea(m, f, +k.slice(1), ui, study)); },
    // a cell on the image is its step of the walk (req/shell/ground-truth/selection)
    itemsOf(/** @type {unknown} */ element) {
      const id = cellOfElement(element);
      return steps(w.get()).filter((x) => x.c?.id === id).map((x) => ({ task: areaKey(x.a), step: x.t, item: x.key, done: x.done }));
    },
    go: (/** @type {{ item: unknown }} */ x) => go((m, f, ui, study) => goTo(walk(m, f), /** @type {string} */ (x.item), ui, study)),
    tagging() { if (declared()) w.set({ ...restart, area: null, selected: null }); },
    // the image's sideways swipe is Skip, or back the other way
    swipe(/** @type {number} */ dir) { const s = w.get(); if (s.ui.tagging && walking(s)) go(dir > 0 ? skip : back); },
  };
  w.watch("rows", (s) => s.ui.areas, (n) => shell.tasks.list(areaRows(n), hooks));
  // how far each area has got, an area's row drawn alone as it changes
  const count = (/** @type {AreaProgress} */ x) => shell.tasks.count(areaKey(x.a), x.did, x.of, x.done, "");
  w.watchEach("counts", (s) => areasOf(steps(s), s.ui.areas), (x) => x.a, { enter: count, update: count, exit: () => {} });

  // the open task: the walk's area while annotating, else Save once there is a model
  w.watch("open", (s) => ({ n: s.ui.areas, key: inArea(s) ? areaKey(s.ui.area) : ready(s) ? "submit" : null, inArea: inArea(s), item: s.ui.task, t: stepOf(s)?.t ?? "missed" }),
    ({ key, inArea: on, item, t }) => shell.tasks.open(key ? (on ? { task: key, step: t, item } : { task: key, item: null }) : null), { same: w.shallow });
  // the open area's steps at its head: its cells, how many decided, and its check
  w.watch("steps", (s) => {
    if (!inArea(s)) return { n: s.ui.areas, area: null };
    const x = areasOf(steps(s), s.ui.areas)[s.ui.area];
    return { n: s.ui.areas, area: s.ui.area, cands: x.cands, did: x.candsDone, checked: x.checked, t: stepOf(s)?.t, open: s.ui.tagging };
  }, (x) => {
    if (x.area == null) return shell.tasks.steps(null);
    shell.tasks.steps(areaKey(x.area), [
      { key: "cand", name: "Cells", said: x.cands ? `${x.did}/${x.cands}` : "none", done: x.did === x.cands },
      { key: "missed", name: "Missed", said: x.checked ? "done" : "to do", done: x.checked },
    ], x.t, (t) => go((m, f, ui, study) => goAreaStep(m, f, /** @type {StepKind} */ (t), ui, study)));
  }, { same: w.shallow });
  // Back and Skip, drawn by the page on the open tile's row (req/shell/ground-truth/task-tools), none outside a tile
  const toolHooks = { back: () => go(back), skip: () => go(skip) };
  w.watch("task-tools", (s) => ({ on: inArea(s), back: !!s.study.back?.length, skip: walking(s) && !!nextOpen(steps(s), s.ui.task) }),
    (t) => shell.tasks.tools(t.on ? { back: t.back, skip: t.skip } : null, toolHooks), { same: w.shallow });
  w.watch("buttons", (s) => ({
    ok: s.ui.area == null,
    check: !inArea(s) || !s.ui.task?.startsWith("a:"),
  }), (b) => {
    button("#mg-area-ok").disabled = b.ok;
    $("#mg-area-check").hidden = b.check;
  }, { same: w.shallow });

  // ---------- the walk's cell ----------
  // thumbs up and down (Lucide, ISC licence): the tagger's verdict on a cell
  const THUMB = shell.html`<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7 10v12"/><path d="M15 5.88 14 10h5.83a2 2 0 0 1 1.92 2.56l-2.33 8A2 2 0 0 1 17.5 22H4a2 2 0 0 1-2-2v-8a2 2 0 0 1 2-2h2.76a2 2 0 0 0 1.79-1.11L12 2a3.13 3.13 0 0 1 3 3.88Z"/></svg>`;
  // its crop the panel's whole width with its outline, else a ring at its soma, the verdicts side by side under it
  /** @param {Cell} c @param {{ W: number, H: number }} image */
  function card(c, image) {
    const d = document.createElement("div");
    d.className = "mg-card"; d.dataset.cell = c.id;
    // wider than tall, so the verdicts under it stay in view: the soma and the processes either side of it
    // the crop holds the cell's whole outline where it has one, else three soma radii about it
    const r = radius(c), box = c.mask?.box, reachOf = box ? Math.max(c.x - box[0], box[2] - c.x, 2 * (c.y - box[1]), 2 * (box[3] - c.y)) / 2 : 0;
    const halfH = Math.max(24, Math.ceil(r * 3), Math.ceil(reachOf) + 4), halfW = 2 * halfH, width = Math.max(160, document.documentElement.clientWidth || 280);
    const sx = Math.round(c.x - halfW), sy = Math.round(c.y - halfH), s = width / (2 * halfW), dpr = devicePixelRatio || 1;
    const cv = document.createElement("canvas");
    cv.width = Math.round(width * dpr); cv.height = Math.round(2 * halfH * s * dpr);
    const ctx = /** @type {CanvasRenderingContext2D} */ (cv.getContext("2d"));
    ctx.imageSmoothingEnabled = false; ctx.fillStyle = "#000"; ctx.fillRect(0, 0, cv.width, cv.height);
    ctx.setTransform(s * dpr, 0, 0, s * dpr, -sx * s * dpr, -sy * s * dpr);
    const marks = () => {
      ctx.lineWidth = 1.5 / s; ctx.strokeStyle = ctx.fillStyle = ringColour;
      const o = c.mask ? decode(c.mask) : null;
      if (o) {
        // the outline's edge pixels, each a pixel of the crop
        const on = (/** @type {number} */ x, /** @type {number} */ y) => x >= 0 && y >= 0 && x < o.w && y < o.h && o.on[y * o.w + x] === 1;
        for (let y = 0; y < o.h; y++) for (let x = 0; x < o.w; x++)
          if (on(x, y) && (!on(x - 1, y) || !on(x + 1, y) || !on(x, y - 1) || !on(x, y + 1))) ctx.fillRect(o.x0 + x, o.y0 + y, 1, 1);
      } else { ctx.beginPath(); ctx.arc(c.x, c.y, r + 2 / s, 0, 2 * Math.PI); ctx.stroke(); }
    };
    const cx0 = Math.max(0, sx), cy0 = Math.max(0, sy), cw = Math.min(image.W, sx + 2 * halfW) - cx0, ch = Math.min(image.H, sy + 2 * halfH) - cy0;
    if (cw > 0 && ch > 0) shell.work.during(shell.crop([cx0, cy0, cx0 + cw, cy0 + ch], { w: cw, h: ch, smooth: false }).then((picture) => {
      if (picture) ctx.drawImage(picture, cx0, cy0);
      marks();
    }));
    else marks();
    const v = document.createElement("div");
    v.className = "verdict"; v.setAttribute("role", "group"); v.setAttribute("aria-label", "Your verdict");
    const added = G.isAdded(c.id);
    for (const [cls, on, help, say] of /** @type {[string, boolean, string, Verdict | null][]} */ ([
      ["up", c.verdict === "yes", c.verdict === "yes" ? (added ? "You added this microglia" : "You said this is a microglia. Click to undo") : "A microglia", c.verdict === "yes" && !added ? null : "yes"],
      ["down", c.verdict === "no", added ? "Not a microglia: remove it" : c.verdict === "no" ? "You said this is not a microglia. Click to undo" : "Not a microglia", c.verdict === "no" ? null : "no"],
    ])) {
      const b = document.createElement("button");
      b.type = "button"; b.dataset.log = `verdict.${cls}`; b.className = cls + (on ? " on" : ""); shell.setHTML(b, THUMB);
      b.dataset.help = help; b.setAttribute("aria-label", help); b.setAttribute("aria-pressed", String(on));
      // a verdict moves the walk on to its next step not done
      b.onclick = (e) => { e.stopPropagation(); inTurn(async () => (await act(verdict(c.id, say))) && say ? put(moveOn) : undefined); };
      v.append(b);
    }
    d.append(cv, v);
    return d;
  }
  w.watch("card", (s) => ({ c: inArea(s) ? stepOf(s)?.c ?? null : null, image: s.page.image }), ({ c, image }) => {
    $("#mg-task-now").hidden = !c;
    // redrawn whole: drawn only when the card changes
    $("#mg-task-card").replaceChildren(...(c && image ? [card(c, image)] : []));
  }, { same: w.shallow });

  // ---------- the image and the minimap ----------
  // the area the walk is in, the page's current one, which its key T frames or leaves for the whole image
  // (req/shell/analysis/area-key); a move into an area zooms to it, one inside it pans to its cell when that is out of the
  // middle of the view
  let areaOffered = /** @type {number | null} */ (null);
  w.watch("framing", (s) => {
    const f = field(s), on = walking(s) && s.ui.tagging && s.ui.area != null && !!f;
    return { box: on ? f.box(/** @type {number} */ (s.ui.area)).join() : "", area: s.ui.area, moved: s.study.moved, frame: s.study.frame, c: stepOf(s)?.c ?? null };
  }, (x, was) => {
    if (!x.box) {
      if (areaOffered != null) { areaOffered = null; tiles.current(null); }
      return;
    }
    const moved = x.moved !== was?.moved, to = moved && x.frame;
    if (to || areaOffered !== x.area) { areaOffered = x.area; tiles.current(x.box.split(",").map(Number), 0.6); }
    else if (moved && x.c) shell.view.focus(x.c.x, x.c.y);
  }, { same: w.shallow });
  // the areas on the minimap (req/shell/ground-truth/area-map): each done, begun or not started; a click opens one
  w.watch("area-map", (s) => ({ on: walking(s) && s.ui.tagging, n: s.ui.areas, now: s.ui.area, areas: areasOf(steps(s), s.ui.areas) }), ({ on, n, now: at, areas: by }) => {
    if (!on) return tiles.map(null);
    tiles.map({ n: /** @type {number} */ (n), now: at, state(a) {
      const x = by[a], did = x.did, of = x.of;
      return { mark: x.done ? "done" : did ? "part" : "", title: `Tile ${a + 1}: ${x.done ? "done" : did ? `${did} of ${of} steps done` : "not started"}` };
    }, pick: (a) => go((m, f, ui, study) => goArea(m, f, a, ui, study)) });
  }, { same: w.shallow });

  // how finished the ground truth is, Save's state and what it says is left
  w.watch("ready", (s) => {
    const p = progressOf(s.model, steps(s), s.ui.areas), open = p.items.filter((t) => t.grade && !t.ok);
    return { image: !!s.page.image, state: p.state, title: (open.length ? open.map((t) => t.text + ".").join(" ") : "Every task is done.") + " Click to export or submit." };
  }, ({ image, state, title }) => shell.tasks.ready(image, image ? state : undefined, title), { same: w.shallow });
  // brush and erase: the tool on while it has the walk's cell to work on, the image's cursor its icon (study.json)
  w.watch("report", (s) => {
    const tool = s.ui.tagging && cell(s.model, s.ui.selected) ? s.study.tool : null;
    return { tagging: s.ui.tagging, step: !!s.ui.task, brush: tool === "brush", erase: tool === "erase" };
  }, (r) => shell.actions.report(r), { same: w.shallow });

  // the outline tools: one on at a time, its button pressed again turning it off
  const toolButtons = /** @type {HTMLButtonElement[]} */ ([button("#mg-tool-brush"), button("#mg-tool-erase")]);
  for (const b of toolButtons) b.onclick = () => { const t = /** @type {Tool} */ (b.dataset.tool); w.set({ tool: w.get().study.tool === t ? null : t }); };
  w.watch("tools", (s) => s.study.tool, (tool) => {
    for (const b of toolButtons) b.setAttribute("aria-pressed", String(b.dataset.tool === tool));
  });

  button("#mg-area-ok").onclick = () => inTurn(async () => {
    const s = w.get(), f = field(s), a = s.ui.area;
    if (a == null || !f) return undefined;
    await act(checked(f, a));
    return w.get().ui.task === "a:" + a ? put(moveOn) : undefined;
  });
}
