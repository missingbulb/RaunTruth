// The BBB Leakage study's ground-truth tasks (req/bbb/truth/tasks), in the panel of their own (req/shell/study/sandbox/panels):
// one fragment at a time, area by area, the walk's area framed on the image and its areas on the minimap, how finished the
// ground truth is, and what its upload says. It moves the walk, but for what the right-click menu does (logic.js); where
// the walk stands is computed by model/walk.js.
import * as G from "../model/gt_actions.js";
import { radius, areasCut, fieldOf, verdict, checked } from "../model/fragments.js";
import { walk, nextOpen, goTo, moveOn, skip, back, goArea, goAreaStep, settle, areas, progress, restart } from "../model/walk.js";
/** @import { Item, Model, Verdict } from "../model/gt_actions.js" */
/** @import { BbbPanel, BbbSnapshot } from "../bbb_shell.js" */
/** @import { Field } from "../model/fragments.js" */
/** @import { Step, StepKind, WalkUi, WalkView, WalkPatch, AreaProgress } from "../model/walk.js" */

export const watches = { tasks: ["model", "blank", "why", "ui.selected", "ui.task", "ui.area", "ui.tagging", "ui.areas", "study.started", "study.back", "study.moved", "study.frame", "page.image"] };

/** @param {BbbPanel} shell */
export function mount(shell) {
  // thumbs up and down (Lucide, ISC licence): the tagger's verdict on a fragment
  const THUMB = shell.html`<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7 10v12"/><path d="M15 5.88 14 10h5.83a2 2 0 0 1 1.92 2.56l-2.33 8A2 2 0 0 1 17.5 22H4a2 2 0 0 1-2-2v-8a2 2 0 0 1 2-2h2.76a2 2 0 0 0 1.79-1.11L12 2a3.13 3.13 0 0 1 3 3.88Z"/></svg>`;
  const { $ } = shell, w = shell.watched, tiles = shell.tasks.areas, NONE = Object.freeze(/** @type {string[]} */ ([]));
  const button = (/** @type {string} */ selector) => /** @type {HTMLButtonElement} */ ($(selector));
  const areaKey = (/** @type {number} */ a) => "a" + a;
  const rowsOf = (/** @type {number | null} */ n) => Array.from({ length: (n ?? 0) ** 2 }, (_, a) => ({ key: areaKey(a), name: `Tile ${a + 1}`, title: "Every fragment in the tile decided, and the tile checked for missed vessels" }));

  // the walk as the snapshot has it: the field its areas cut, its steps, how far each area has got
  const field = (/** @type {BbbSnapshot} */ s) => fieldOf(areasCut(tiles, s.ui.areas), s.ui.areas, s.page.image);
  const steps = (/** @type {BbbSnapshot} */ s) => walk(s.model, field(s));
  /** @type {readonly AreaProgress[] | undefined} */
  let areasWere;
  const areasOf = (/** @type {BbbSnapshot} */ s) => (areasWere = areas(steps(s), s.ui.areas, areasWere));
  const progressOf = (/** @type {BbbSnapshot} */ s) => progress(s.model, steps(s), (s.ui.areas ?? 0) ** 2);
  const ready = (/** @type {BbbSnapshot} */ s) => !!s.model && !!field(s);
  // the walk begins once an algorithm has run: on the empty model Start gives, no area is open (req/bbb/truth/tasks)
  const walking = (/** @type {BbbSnapshot} */ s) => ready(s) && !s.blank;
  const inArea = (/** @type {BbbSnapshot} */ s) => walking(s) && s.ui.tagging && s.ui.area != null;
  const stepOf = (/** @type {BbbSnapshot} */ s) => steps(s).find((x) => x.key === s.ui.task) ?? null;

  // ---------- the walk moved ----------
  // Each move waits for the one before to have come back from the page, so that two keys pressed fast each act on the item
  // they find, never both on the first.
  let moves = /** @type {Promise<unknown>} */ (Promise.resolve()), arrived = () => {};
  const inTurn = (/** @type {() => unknown} */ move) => { moves = shell.work.during(moves.then(move, move)); };
  /** @typedef {(m: Model | null, f: Field | null, ui: WalkUi, study: WalkView) => WalkPatch | null} Move */
  /** @param {Move} to */
  function put(to) {
    const s = w.get(), patch = to(s.model, field(s), s.ui, s.study);
    if (!patch) return undefined;
    w.set(patch);
    return patch.moved === undefined ? undefined : /** @type {Promise<void>} */ (new Promise((ok) => { arrived = ok; }));
  }
  const go = (/** @type {Move} */ to) => inTurn(() => put(to));
  w.watch("arrived", (s) => ({ moved: s.study.moved, image: s.page.image }), () => arrived(), { same: w.shallow });

  // a verdict on the walk's fragment, by its thumb, a second press undoing it; one made moves the walk on
  const decide = (/** @type {"up" | "down"} */ way) => inTurn(async () => {
    const s = w.get(), c = s.ui.tagging ? stepOf(s)?.c : null;
    if (!c) return undefined;
    const said = "verdict" in c ? c.verdict : G.isAdded(c.id) ? "yes" : undefined;
    const say = /** @type {Verdict | null} */ (way === "up" ? (said === "yes" && !G.isAdded(c.id) ? null : "yes") : said === "no" ? null : "no");
    if (!await shell.gt.act(verdict(c.id, say))) return undefined;
    return say ? put(moveOn) : undefined;
  });
  button("#bbb-area-ok").onclick = () => inTurn(async () => {
    const s = w.get(), f = field(s), a = s.ui.area;
    if (a == null || !f || !await shell.gt.act(checked(f, a))) return undefined;
    return w.get().ui.task === "a:" + a ? put(moveOn) : undefined;
  });

  // where the walk stands once the model or the tagging changed: begun, or moved off a step gone; another stack, run or
  // model taken, or another count of areas, starts it again
  const RESTARTS = new Set(["open", "load", "run", "clear"]);
  w.watch("settle", (s) => ({ model: s.model, blank: s.blank, ...s.ui }), (now, was, s) => {
    const again = !!was && ((was.model !== now.model && RESTARTS.has(/** @type {string} */ (s.why))) || was.areas !== now.areas);
    const reset = again ? { ...restart, selected: null, area: null } : null;
    const patch = settle(walking(s) ? s.model : null, field(s), { ...s.ui, ...reset }, { ...s.study, ...reset });
    if (reset || patch) w.set({ ...reset, ...patch });
  }, { same: w.shallow });

  // ---------- a task per area, then Submit ----------
  const hooks = {
    submit() {
      const s = w.get(), m = s.model;
      shell.submitTruth({ count: m ? m.fragments.filter((f) => f.verdict).length + m.added.length + m.checked.length : 0, items: progressOf(s).items, empty: "" });
    },
    pick(/** @type {string} */ k) { if (walking(w.get()) && k.startsWith("a")) go((m, f, ui, study) => goArea(m, f, +k.slice(1), ui, study)); },
    // an item on the image is its step of the walk (req/shell/ground-truth/selection)
    itemsOf: (/** @type {string} */ id) => steps(w.get()).filter((x) => x.c?.id === id).map((x) => ({ task: areaKey(x.a), step: x.t, item: x.key, done: x.done })),
    go: (/** @type {{ item: unknown }} */ x) => go((m, f, ui, study) => goTo(walk(m, f), /** @type {string} */ (x.item), ui, study)),
    // view mode: the walk let go, for annotating to open again at its first step not done
    tagging(/** @type {boolean} */ on) { if (!on) w.set({ ...restart, area: null, selected: null }); },
    // the walk's next or last step (a sideways swipe)
    swipe(/** @type {number} */ dir) { if (w.get().ui.tagging) go(dir > 0 ? skip : back); },
  };
  w.watch("rows", (s) => s.ui.areas, (n) => shell.tasks.list(rowsOf(n), hooks));
  w.watch("counts", (s) => ({ n: s.ui.areas, by: areasOf(s) }), ({ n, by }, was) => rowsOf(n).forEach(({ key }, a) => {
    if (was?.n === n && was.by[a] === by[a]) return;
    shell.tasks.count(key, by[a].did, by[a].of, by[a].done, "");
  }), { same: w.shallow });

  // the open task: the walk's area while annotating, else Save once there is a model; its steps at its head, Back and Skip
  w.watch("open", (s) => {
    const open = inArea(s), x = open ? areasOf(s)[/** @type {number} */ (s.ui.area)] : null;
    return { n: s.ui.areas, inArea: open, ready: ready(s), area: s.ui.area, t: stepOf(s)?.t ?? null, cur: s.ui.task, cands: x?.cands ?? 0, did: x?.candsDone ?? 0, checked: !!x?.checked };
  }, (o) => {
    const key = o.inArea ? areaKey(/** @type {number} */ (o.area)) : null;
    shell.tasks.open(key ? { task: key, step: o.t, item: o.cur } : o.ready ? { task: "submit", item: null } : null);
    if (key) shell.tasks.steps(key, [
      { key: "cand", name: "Fragments", said: o.cands ? `${o.did}/${o.cands}` : "none", done: o.did === o.cands },
      { key: "missed", name: "Missed", said: o.checked ? "done" : "to do", done: o.checked },
    ], o.t, (t) => go((m, f, ui, study) => goAreaStep(m, f, /** @type {StepKind} */ (t), ui, study)));
    else shell.tasks.steps(null);
  }, { same: w.shallow });
  // Back and Skip at the open task's head
  w.watch("tools", (s) => ({ key: inArea(s) ? areaKey(/** @type {number} */ (s.ui.area)) : null, back: !s.study.back?.length, skip: !walking(s) || !nextOpen(steps(s), s.ui.task) }), (t) => {
    shell.tasks.tools(t.key, [
      { key: "back", label: "‹ Back", help: "The one you were on before, to change your mind", off: t.back },
      { key: "skip", label: "Skip ›", help: "The next one, leaving this one for later", off: t.skip },
    ], (tool) => go(tool === "back" ? back : skip));
  }, { same: w.shallow });
  w.watch("buttons", (s) => ({
    ok: s.ui.area == null, check: !inArea(s) || !s.ui.task?.startsWith("a:"),
  }), (b) => {
    button("#bbb-area-ok").disabled = b.ok;
    $("#bbb-area-check").hidden = b.check;
  }, { same: w.shallow });

  // ---------- the walk's fragment ----------
  // its crop the panel's whole width with a ring round it, the verdicts side by side under it, and the reason the run gave a
  // hint on it, its word alone
  /** @type {Map<string, ImageBitmap | null>} */
  let pictures = new Map(), /** @type {BbbSnapshot["page"]["image"]} */ picturesOf = null;
  /** @param {Item} c @param {string | null} why */
  function card(c, why) {
    const d = document.createElement("div");
    d.className = "bbb-card"; d.dataset.item = c.id;
    // wider than tall, so the verdicts under it stay in view: three ring radii about it, at least 24 pixels up and down
    const r = radius(c), halfH = Math.max(24, Math.ceil(r * 3)), halfW = 2 * halfH, width = Math.max(160, document.documentElement.clientWidth || 280);
    const sx = Math.round(c.x - halfW), sy = Math.round(c.y - halfH), s = width / (2 * halfW), dpr = devicePixelRatio || 1;
    const cv = document.createElement("canvas");
    cv.width = Math.round(width * dpr); cv.height = Math.round(2 * halfH * s * dpr);
    const ctx = /** @type {CanvasRenderingContext2D} */ (cv.getContext("2d"));
    ctx.imageSmoothingEnabled = false; ctx.fillStyle = "#000"; ctx.fillRect(0, 0, cv.width, cv.height);
    ctx.setTransform(s * dpr, 0, 0, s * dpr, -sx * s * dpr, -sy * s * dpr);
    const colour = shell.manifest.groundTruth?.ring ?? getComputedStyle(document.documentElement).getPropertyValue("--mark").trim();
    /** @param {ImageBitmap | null} picture */
    const draw = (picture) => {
      if (picture) ctx.drawImage(picture, sx, sy);
      ctx.lineWidth = 1.5 / s; ctx.strokeStyle = colour;
      ctx.beginPath(); ctx.arc(c.x, c.y, r + 2 / s, 0, 2 * Math.PI); ctx.stroke();
      cv.dataset.drawn = "";
    };
    const box = [sx, sy, sx + 2 * halfW, sy + 2 * halfH], key = box.join(), of = pictures;
    if (of.has(key)) draw(of.get(key) ?? null);
    else shell.work.during(shell.crop(box, { w: 2 * halfW, h: 2 * halfH, smooth: false }).then((picture) => { of.set(key, picture); draw(picture); }));
    const v = document.createElement("div");
    v.className = "verdict"; v.setAttribute("role", "group"); v.setAttribute("aria-label", "Your verdict");
    const added = G.isAdded(c.id), said = "verdict" in c ? c.verdict : added ? "yes" : undefined;
    for (const [cls, on, help] of /** @type {["up" | "down", boolean, string][]} */ ([
      ["up", said === "yes", said === "yes" ? (added ? "You added this vessel" : "You said this is a vessel. Click to undo") : "A vessel"],
      ["down", said === "no", added ? "Not a vessel: remove it" : said === "no" ? "You said this is not a vessel. Click to undo" : "Not a vessel"],
    ])) {
      const b = document.createElement("button");
      b.type = "button"; b.dataset.log = `verdict.${cls}`; b.className = cls + (on ? " on" : ""); shell.setHTML(b, THUMB);
      b.dataset.help = help; b.setAttribute("aria-label", help); b.setAttribute("aria-pressed", String(on));
      b.onclick = () => decide(cls);
      v.append(b);
    }
    d.append(cv);
    if (why) { const reason = document.createElement("span"); reason.className = "bbb-reason"; reason.textContent = why; d.append(reason); }
    d.append(v);
    return d;
  }
  w.watch("card", (s) => { const c = inArea(s) ? stepOf(s)?.c ?? null : null; return { c, why: c && s.model ? G.hintOf(s.model, c.id)?.reason ?? null : null, image: s.page.image }; }, ({ c, why, image }) => {
    if (picturesOf !== image) { pictures = new Map(); picturesOf = image; }
    $("#bbb-task-now").hidden = !c;
    // redrawn whole: drawn only when the card or its reason changes
    $("#bbb-task-card").replaceChildren(...(c ? [card(c, why)] : []));
  }, { same: w.shallow });

  // ---------- over the image ----------
  // The area the walk is in is the page's current one, which its key T frames or leaves for the whole image
  // (req/shell/analysis/area-key); a move into an area zooms to it, one inside it pans to its item
  let framed = /** @type {number | null} */ (null);
  w.watch("frame", (s) => {
    const f = field(s), on = inArea(s) && !!f;
    return { area: on ? s.ui.area : null, box: on ? f.box(/** @type {number} */ (s.ui.area)).join() : "", moved: s.study.moved, frame: s.study.frame, c: stepOf(s)?.c ?? null };
  }, (x, was) => {
    if (x.area == null) { if (framed != null) tiles.current(null); framed = null; return; }
    const moved = !!was && x.moved !== was.moved;
    if ((moved && x.frame) || framed !== x.area) tiles.current(/** @type {[number, number, number, number]} */ (x.box.split(",").map(Number)), 0.6);
    else if (moved && x.c) shell.view.focus(x.c.x, x.c.y);
    framed = x.area;
  }, { same: w.shallow });
  // the areas on the minimap (req/shell/ground-truth/area-map): each done, begun or not started; a click opens one
  w.watch("map", (s) => ({ on: walking(s) && s.ui.tagging, n: s.ui.areas, now: s.ui.area, by: areasOf(s) }), ({ on, n, now, by }) => {
    tiles.map(on ? { n: /** @type {number} */ (n), now,
      state(a) {
        const { did, of, done } = by[a];
        return { mark: done ? "done" : did ? "part" : "", title: `Tile ${a + 1}: ${done ? "done" : did ? `${did} of ${of} steps done` : "not started"}` };
      },
      pick: (a) => go((m, f, ui, study) => goArea(m, f, a, ui, study)) } : null);
  }, { same: w.shallow });

  // the states the keys wait on (req/bbb/truth/keys, req/shell/image/keys), wired by the page from study.json's actions
  w.watch("keys", (s) => ({ tagging: s.ui.tagging, step: !!s.ui.task }), (k) => shell.actions.report(k), { same: w.shallow });

  // Submit: how finished the ground truth is, and what is left
  w.watch("ready", (s) => {
    const p = progressOf(s), open = p.items.filter((t) => t.grade && !t.ok);
    return { image: !!s.page.image, state: p.state, title: (open.length ? open.map((t) => t.text + ".").join(" ") : "Every task is done.") + " Click to export or submit." };
  }, ({ image, state, title }) => shell.tasks.ready(image, image ? state : undefined, title), { same: w.shallow });
}
