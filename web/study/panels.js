// The page's side of a study's panels, each in a frame of its own in the left bar (req/shell/study/sandbox/panels), and of
// its image browser in one in the Open Image dialog (req/shell/study/sandbox/image-browser): its
// place and height, the page's look and keys kept told to it, its hover help and menus drawn as plain text, and what it
// says of the study's tasks, summary and image done here, each only as far as a study may.
import { el } from "../base/dom.js";
import { settle } from "../base/pacing.js";
import { work } from "../base/pending.js";
import { popup } from "../base/placement.js";
import { refused, WHY } from "../sandbox/plain_data.js";
import { svgTree } from "../sandbox/svg_allowed.js";
import { moving } from "../sandbox/protocol.js";
/** @import { Role } from "../sandbox/protocol.js" */
/** @import { Query } from "../shell/page.js" */
/** @import { Box, StudyTasks, StudySummary, StudyTable, StudyViewer, TableRow, TaskDef, TaskNow, TaskStep, TaskTools, TruthSubmission } from "./study_contract.js" */
/** @import { actions } from "./actions.js" */
/** @import { imageCursor, Icon } from "./image/cursor.js" */
/** @import { OwnBrowser } from "../shell/image_dialog.js" */
/** @typedef {{ x: number, y: number, w: number, h: number }} Rect */
/** @import { viewToggles } from "./image/image_layers.js" */
/** @import { truthTasks } from "./analysis/truth_tasks.js" */
/** @typedef {{ label: string, token: string } | { label: string, why: string } | { note: string }} Item */
/** @typedef {Exclude<Role, "runtime" | "python">} Panel */

// what of the page's root a panel's own says too, for the rules that ask it
const ROOT = ["theme", "motion", "stage", "annotating"];
const MODS = /** @type {const} */ ({ Ctrl: "ctrlKey", Alt: "altKey", Shift: "shiftKey", Meta: "metaKey" });
const PLACES = /** @type {const} */ ({ tasks: "#tasks-panel", summary: "#summary-panel" });
// how long, as text, the settings a study keeps may be
const SETTINGS = 20000;
// the image browser's place in the Open Image dialog
const BROWSER_SLOT = 'slot-here[data-slot-for="image-browser"]';

/**
 * One for the study on show.
 * @param {object} deps
 * @param {Query} deps.$
 * @param {readonly Panel[]} deps.has  the panels the study has
 * @param {ReturnType<typeof actions>} deps.keys
 * @param {ReturnType<typeof imageCursor>} deps.cursor
 * @param {Omit<StudyTasks<unknown>, "tools"> & Pick<ReturnType<typeof truthTasks>, "tools">} deps.tasks
 * @param {{ current(fn: ((on: boolean) => void) | null): void }} deps.area
 * @param {() => StudyViewer | null} deps.view
 * @param {{ get(key: "flat"): unknown, get(key: "image"): { um?: number | null } | null }} deps.page
 * @param {() => HTMLCanvasElement | null} deps.picture  what is drawn of the image, in its own pixels
 * @param {(checks: TruthSubmission) => void} deps.submitTruth
 * @param {{ set(summary: StudySummary | null): void }} deps.summary
 * @param {(tables: StudyTable[]) => void} deps.tables  the study's own tables, those there were before gone
 * @param {Pick<ReturnType<typeof viewToggles>, "get" | "set">} deps.views
 * @param {(key: string) => void} deps.saveTable  one of them saved
 * @param {{ readonly key?: string, readonly title?: string, on(fn: () => void): void }} deps.algorithm
 * @param {HTMLStyleElement} deps.looks  the study's colours, as the page draws them
 * @param {{ read(): object, write(settings: object): void }} deps.kept  the study's own settings in this browser
 * @param {(role: Role, kind: string, p: object) => Promise<unknown> | void} deps.tell  settled once the part is done with it
 * @param {(role: Role, kind: string, p: object) => Promise<unknown>} deps.ask
 * @param {OwnBrowser} deps.browser  what the dialog does for the study's image browser
 * @param {AbortSignal} deps.signal
 */
export function studyPanels({ $, has, keys, cursor, tasks, area, view, page, picture, submitTruth, summary, tables, saveTable, views, algorithm, looks, kept, tell, ask, browser, signal }) {
  /** @type {Partial<Record<Panel, HTMLElement>>} */
  const places = {};
  for (const role of has) {
    places[role] = el("div", { "data-study-panel": "" });
    if (role === "browser") $(BROWSER_SLOT).before(places[role]); else $(PLACES[role]).append(places[role]);
  }
  const frameOf = (/** @type {Panel} */ role) => /** @type {HTMLIFrameElement | null | undefined} */ (places[role]?.querySelector("iframe"));
  const every = (/** @type {string} */ kind, /** @type {object} */ p) => { for (const role of has) if (told.has(role)) tell(role, kind, p); };
  /** @type {Set<Panel>} the panels begun, which what changes is told to */
  const told = new Set();
  // a box of a panel's as one of the window's, no part of it past the panel
  /** @param {Panel} role @param {Rect} by */
  const onPage = (role, { x, y, w, h }) => {
    const f = /** @type {HTMLIFrameElement} */ (frameOf(role)).getBoundingClientRect();
    const across = (/** @type {number} */ v) => f.left + Math.min(Math.max(v, 0), f.width), down = (/** @type {number} */ v) => f.top + Math.min(Math.max(v, 0), f.height);
    return { left: across(x), top: down(y), right: across(x + w), bottom: down(y + h) };
  };

  // ---- the page's look
  const look = () => {
    const { dataset } = document.documentElement, { key, title } = algorithm;
    return { root: Object.fromEntries(ROOT.filter((k) => k in dataset).map((k) => [k, dataset[k]])), css: looks.textContent, algorithm: key ? { key, title: title ?? "" } : null,
      offline: document.documentElement.classList.contains("offline") };
  };
  let looked = "";
  const lookAgain = () => { const now = look(), says = JSON.stringify(now); if (says !== looked) { looked = says; every("look", now); } };
  const watching = new MutationObserver(lookAgain);
  watching.observe(document.documentElement, { attributes: true, attributeFilter: ["class", ...ROOT.map((k) => `data-${k}`)] });
  algorithm.on(lookAgain);

  // ---- hover help, in the page's one box for it (req/shell/help)
  const tip = /** @type {HTMLElement} */ ($("#tip"));
  let helping = /** @type {{ role: Panel, by: Rect, text: string } | null} */ (null), at = { x: -1, y: -1 };
  const onTip = () => { const r = tip.getBoundingClientRect(); return !tip.hidden && at.x >= r.left - 8 && at.x <= r.right + 8 && at.y >= r.top - 8 && at.y <= r.bottom + 8; };
  const unhelp = () => { rested.cancel(); leaving.cancel(); if (helping && tip.textContent === helping.text) tip.hidden = true; helping = null; };
  const leaving = settle(300, () => { if (!onTip()) unhelp(); });
  /** @param {{ role: Panel, by: Rect, text: string }} of */
  const help = (of) => {
    leaving.cancel(); rested.cancel();
    helping = of; tip.textContent = of.text; tip.hidden = false;
    // a modal dialog is drawn above all but what lies within it
    const host = frameOf(of.role)?.closest("dialog[open]") ?? document.body;
    if (tip.parentElement !== host) host.append(tip);
    popup(tip, { anchor: () => (frameOf(of.role) ? onPage(of.role, of.by) : null), side: "right", gap: 8 }).place();
  };
  const rested = settle(400, help);
  document.addEventListener("pointermove", (e) => { at = { x: e.clientX, y: e.clientY }; if (helping && !tip.hidden && !onTip()) leaving(); }, { signal });
  document.addEventListener("keydown", (e) => { if (e.key === "Escape") unhelp(); }, { signal, capture: true });

  // ---- a menu (req/shell/study/sandbox/panels)
  const menu = /** @type {HTMLElement} */ ($("#panel-menu")), placing = popup(menu, { gap: 0 });
  const shut = () => { if (menu.hidden) return; menu.hidden = true; menu.replaceChildren(); };
  /** @param {Panel} role @param {{ x: number, y: number }} point @param {readonly Item[]} items */
  function open(role, point, items) {
    const { left, top } = onPage(role, { ...point, w: 0, h: 0 });
    menuAt({ x: left, y: top }, items, (token) => { frameOf(role)?.focus(); ask(role, "menu.run", { token }).catch(() => {}); });
  }
  /** @param {{ x: number, y: number }} at @param {readonly Item[]} items @param {(token: string) => void} run */
  function menuAt(at, items, run) {
    shut();
    if (!items.length) return;
    menu.append(...items.map((item) => {
      if ("note" in item) return el("div", { className: "note", textContent: item.note });
      const b = el("button", { type: "button", role: "menuitem", className: "item", textContent: item.label });
      if ("why" in item) { b.disabled = true; b.dataset.help = item.why; } else b.onclick = () => {
        shut(); run(item.token);
      };
      return b;
    }));
    menu.hidden = false;
    placing.at(at);
    /** @type {HTMLElement | null} */ (menu.querySelector(".item:enabled"))?.focus();
  }
  document.addEventListener("pointerdown", (e) => { if (!menu.contains(/** @type {Node} */ (e.target))) shut(); }, { signal, capture: true });
  document.addEventListener("keydown", (e) => { if (e.key === "Escape") shut(); }, { signal });
  // a press in a panel reaches no listener of the page's, whose menus close on a press elsewhere: it is one on the frame
  addEventListener("blur", () => {
    const f = document.activeElement;
    if (f && has.some((role) => frameOf(role) === f)) for (const type of ["pointerdown", "click"]) f.dispatchEvent(new MouseEvent(type, { bubbles: true }));
  }, { signal });

  // ---- the keys (req/shell/image/keys)
  let acting = "";
  /** @type {Map<string, Panel>} the keys down in a panel */
  const down = new Map();
  /** @type {Map<Panel, { shown: Set<string>, on: Set<string> }>} */
  const controls = new Map();
  const shows = (/** @type {Panel} */ role) => !!frameOf(role)?.checkVisibility();
  // what the last key pressed began in the panels, null once it is done
  let doing = /** @type {Promise<unknown> | null} */ (null);
  keys.inFrames(has.length ? {
    shown: (id) => [...controls].some(([role, c]) => c.shown.has(id) && shows(role)), on: (id) => [...controls.values()].some((c) => c.on.has(id)),
    act: (id, phase) => {
      const all = doing = Promise.all(has.filter((role) => told.has(role)).map((role) => tell(role, "act", { id, phase })));
      all.finally(() => { if (doing === all) doing = null; });
    },
    done: () => doing,
  } : null, () => { const now = keys.acting(), says = JSON.stringify(now); if (says !== acting) { acting = says; every("acting", { keys: now }); } });

  // the panels with a drag under way that Esc gives up
  /** @type {Set<Panel>} */
  const cancels = new Set();
  let submitting = false, now = /** @type {TaskNow | null} */ (null);
  const did = (/** @type {string} */ what, /** @type {object} */ p = {}) => tell("tasks", "tasks.did", { what, ...p });
  // what only one of the panels says
  /** @template P @param {Panel} role @param {(p: P) => unknown} take @returns {(p: P, from: Role) => unknown} */
  const of = (role, take) => (p, from) => { if (from !== role) throw refused(WHY.FORBIDDEN); return take(p); };
  // what any panel says, and its logic, which has no frame, does not
  /** @template P @param {(p: P, role: Panel) => unknown} take @returns {(p: P, from: Role) => unknown} */
  const panel = (take) => (p, from) => { if (from === "runtime" || from === "python") throw refused(WHY.FORBIDDEN); return take(p, from); };
  // the dialog answers null for a folder it never handed the study
  const handed = async (/** @type {Promise<object | null>} */ answer) => { const a = await answer; if (!a) throw refused(WHY.FORBIDDEN); return a; };
  // whether a point of the image is on show in the middle of the view already
  const central = (/** @type {{ x: number, y: number }} */ { x, y }) => {
    const shown = $("#scroller").getBoundingClientRect(), of = $("#stage").getBoundingClientRect(), { width, height } = /** @type {HTMLCanvasElement} */ (picture());
    const across = of.left + x / width * of.width - (shown.left + shown.width / 2), down = of.top + y / height * of.height - (shown.top + shown.height / 2);
    return Math.abs(across) <= shown.width * 0.35 && Math.abs(down) <= shown.height * 0.35;
  };
  const image = () => { const v = view(); if (!v || !picture()) throw refused(WHY.EARLY); return v; };
  // a box of the image framed, or for null the whole of it, in the 2D viewer where it shows and, of a stack, in the 3D one
  /** @param {Box | null} box @param {number} [fill] */
  function frame(box, fill = 0.6) {
    const v = image(), um = page.get("image")?.um || 1;
    if (!v.can3d || page.get("flat")) { if (box) v.frame(box, fill); else v.fit(); }
    if (!v.can3d) return;
    if (box) v.three.frame([box[0] * um, box[1] * um, box[2] * um, box[3] * um], fill); else v.three.fit();
  }
  // the walk's area while the 3D view shows it alone, which its key back to where it began then frames again
  let alone = /** @type {(() => void) | null} */ (null), resets = false;
  const back = () => { if (outside) views.set(outside); outside = null; };
  // the views a study's area took the place of, null for none
  let outside = /** @type {ReturnType<typeof views.get> | null} */ (null);
  const PLAIN = Object.freeze({ content: null, flat: false });

  // ---- the image browser: told once its frame has the study mounted, and never where the study stopped
  /** @type {(to: boolean) => void} */
  let came = () => {};
  const coming = () => new Promise((ok) => { came = ok; });
  let mounted = coming(), held = false;
  /** @param {string} kind @param {() => object} p */
  const toBrowser = (kind, p) => work.during(mounted.then((ok) => { if (ok) tell("browser", kind, p()); }), "the study's image browser");

  signal.addEventListener("abort", () => {
    came(false);
    watching.disconnect(); unhelp(); shut();
    keys.inFrames(null);
    for (const place of Object.values(places)) place.remove();
  });
  return {
    places,
    // the hooks of the Open Image dialog, for a study with a browser of its own
    browserHooks: {
      browserOpened: (/** @type {{ id: string, name?: string } | undefined} */ folder) => toBrowser("browser.opened", () => browser.opening(folder, held)),
      browserOnline: (/** @type {boolean} */ online) => { if (online) toBrowser("browser.online", () => ({})); else browser.kept(); },
      browserHeld: (/** @type {boolean} */ on) => { if (on !== held) { held = on; toBrowser("browser.held", () => ({ on })); } },
    },
    // the image's sideways swipe, its step back or on through what the study's tasks walk
    taskHooks: { step: (/** @type {number} */ dir) => did("swipe", { dir }) },
    cancellable: () => cancels.size > 0,
    // the study's frames mounted
    ready() { came(true); },
    // what a panel begins with beside its study's description
    /** @param {Role} role */
    begins(role) {
      if (role === "runtime" || role === "python") return {};
      told.add(role); controls.delete(role);
      return { look: look(), keys: { declared: keys.declared(), acting: keys.acting() }, settings: kept.read() };
    },
    /** @type {Record<string, (p: never, role: Role) => unknown>} */
    takes: {
      size: panel(/** @param {{ h: number }} p */ ({ h }, role) => { const f = frameOf(role); if (f) f.style.height = `${h}px`; }),
      help: panel(/** @param {{ by: Rect, text: string, now: boolean }} p */ ({ by, text, now: soon }, role) => {
        if (!text) { rested.cancel(); if (helping) leaving(); return; }
        if (soon || helping) help({ role, by, text }); else rested({ role, by, text });
      }),
      menu: panel(/** @param {{ at: { x: number, y: number }, items: Item[] }} p */ ({ at: point, items }, role) => open(role, point, items)),
      typed: panel(/** @param {{ type: "keydown" | "keyup", code: string, key: string, mods: (keyof typeof MODS)[], repeat: boolean }} p */ ({ type, code, key, mods, repeat }, role) => {
        const f = frameOf(role);
        // the page hears of a key only while the keyboard is there, and of one it can do something with
        if (!f || (type === "keyup" ? !down.delete(code) : document.activeElement !== f || (key !== "Escape" && !doing && !keys.acting().some((k) => k.code === code)))) return;
        if (type === "keydown") down.set(code, role);
        // a key made by the page does nothing of its own, so Escape closes the dialog itself
        if (key === "Escape" && type === "keydown") f.closest("dialog")?.close();
        f.dispatchEvent(new KeyboardEvent(type, { code, key, repeat, bubbles: true, cancelable: true, ...Object.fromEntries(mods.map((m) => [MODS[m], true])) }));
      }),
      controls: panel(/** @param {{ shown: string[], on: string[] }} p */ ({ shown, on }, role) => { controls.set(role, { shown: new Set(shown), on: new Set(on) }); keys.refresh(); }),
      states: panel(/** @param {{ states: Record<string, boolean> }} p */ ({ states }) => keys.api.report(states)),
      keep: panel(/** @param {{ settings: object }} p */ ({ settings }) => {
        if (JSON.stringify(settings).length > SETTINGS) throw refused(WHY.LONG);
        kept.write(settings);
      }),
      cancels: panel(/** @param {{ on: boolean }} p */ ({ on }, role) => { if (on) cancels.add(role); else cancels.delete(role); keys.refreshSoon(); }),
      icons: panel(/** @param {{ icons: (Icon | null)[] }} p */ ({ icons }) => {
        // held to what a drawing may be, as it is drawn by the browser as a picture, which may be made never to end
        for (const icon of icons) if (icon) svgTree(icon.inner);
        cursor.drawn(icons);
      }),
      crop: panel(/** @param {{ box: Box, w: number, h: number, smooth: boolean }} p */ ({ box: [x0, y0, x1, y1], w, h, smooth }) => {
        const from = picture();
        if (!from || !w || !h) return {};
        const c = new OffscreenCanvas(w, h), ctx = /** @type {OffscreenCanvasRenderingContext2D} */ (c.getContext("2d"));
        ctx.imageSmoothingEnabled = smooth;
        ctx.drawImage(from, x0, y0, x1 - x0, y1 - y0, 0, 0, w, h);
        const drawn = c.transferToImageBitmap();
        return moving({ picture: drawn }, [drawn]);
      }),
      "tasks.list": of("tasks", /** @param {{ tasks: TaskDef[] | null, unticks: boolean, items: boolean }} p */ ({ tasks: list, unticks, items }) => tasks.list(list, {
        pick: (key) => did("pick", { key }), submit: () => { submitting = true; did("submit"); }, tagging: (on) => did("tagging", { on }),
        ...(unticks ? { untick: (/** @type {string} */ key) => did("untick", { key }) } : {}),
        // the study says which of its items the thing is, and opens it, where its items are
        ...(items ? { itemsOf: (/** @type {unknown} */ thing) => { did("thing", { thing }); return []; }, go() {}, current: () => now } : {}) })),
      "tasks.count": of("tasks", /** @param {{ key: string, did: number | null, of: number | null, done?: boolean, shown?: string }} p */ (p) => tasks.count(p.key, p.did, p.of, p.done, p.shown)),
      "tasks.open": of("tasks", /** @param {{ key: string | null }} p */ ({ key }) => { tasks.open(key); }),
      "tasks.steps": of("tasks", /** @param {{ key: string | null, steps: TaskStep[], now: string | null }} p */ ({ key, steps, now: on }) => tasks.steps(key, steps, on, (step) => did("step", { key: step }))),
      "tasks.tools": of("tasks", /** @param {{ tools: TaskTools | null }} p */ ({ tools }) => tasks.tools(tools, { back: () => did("back"), skip: () => did("skip"), options: (on) => did("options", { on }),
        menu: (items, { left, bottom }) => menuAt({ x: left, y: bottom }, items.map(({ key, label }) => ({ label, token: key })), (key) => did("option", { key })) })),
      "tasks.ready": of("tasks", /** @param {{ on: boolean, state?: "done" | "part" | "todo", title?: string }} p */ ({ on, state, title }) => tasks.ready(on, state, title)),
      "tasks.now": of("tasks", /** @param {{ now: TaskNow | null }} p */ (p) => { now = p.now; }),
      // the Upload dialog is opened by the user's press alone
      submit: of("tasks", /** @param {TruthSubmission} checks */ (checks) => { if (!submitting) throw refused(WHY.FORBIDDEN); submitting = false; submitTruth(checks); }),
      summary: of("summary", /** @param {{ summary: StudySummary | null }} p */ (p) => summary.set(p.summary)),
      // the user's press alone saves a file
      "table.save": of("summary", /** @param {{ key: string }} p */ ({ key }) => { if (!navigator.userActivation?.isActive) throw refused(WHY.FORBIDDEN); saveTable(key); }),
      tables: of("summary", /** @param {{ tables: { key: string, label: string, suffix: string, linked?: boolean }[] }} p */ (p) => tables(p.tables.map(({ key, label, suffix, linked }) => ({ key, label, suffix, linked,
        // (none where the study stopped before it answered, which the page says)
        read: () => ask("summary", "table.rows", { key }).then((r) => /** @type {{ rows: TableRow[] }} */ (r).rows, () => null) })))),
      "area.map": of("tasks", /** @param {{ map: { n: number, now: number | null, areas: { mark: "done" | "part" | "", title: string }[] } | null }} p */ ({ map }) => view()?.areaMap(map && {
        n: map.n, now: map.now, state: (a) => map.areas[a] ?? { mark: "", title: "" }, pick: (a) => tell("tasks", "area.pick", { a }) })),
      "area.current": of("tasks", /** @param {{ box: Box | null, fill?: number, still?: boolean, plain?: boolean }} p */ ({ box, fill = 0.6, still, plain }) => {
        if (!box) {
          area.current(null);
          const within = outside;
          back();
          if (alone && picture()) { if (within) frame(null); else view()?.three.fit(); }
          alone = null;
          return;
        }
        const show = (/** @type {boolean} */ on) => { if (!on) back(); else if (plain) { outside ??= views.get(); views.set(PLAIN); } alone = on ? () => frame(box, fill) : null; frame(on ? box : null, fill); };
        if (!resets) { resets = true; image().three.onReset(() => { alone?.(); return !!alone; }, signal); }
        area.current(show);
        if (still) alone = null; else show(true);
      }),
      "browser.link": of("browser", /** @param {{ text: string }} p */ ({ text }) => browser.link(text)),
      "browser.show": of("browser", /** @param {{ trail: string[] }} p */ ({ trail }) => handed(browser.show(trail))),
      "browser.up": of("browser", /** @param {{ ref: string }} p */ ({ ref }) => handed(browser.up(ref))),
      view: panel(/** @param {{ box?: Box, fill?: number, at?: { x: number, y: number }, plain?: true }} p */ ({ box, fill = 0.6, at: point, plain }) => {
        if (plain) return views.set(PLAIN);
        const v = image();
        if (box || !point) frame(box ?? null, fill); else if (!central(point)) v.focus(point.x, point.y);
      }),
    },
    // the study's frames gone, by a stop or before they come again: what of them is on the page goes
    gone(/** @type {boolean} */ stopped) {
      tables([]); told.clear(); controls.clear(); cancels.clear(); down.clear(); submitting = false; now = null; alone = outside = null; unhelp(); shut(); keys.refresh();
      came(false); mounted = coming(); if (stopped) came(false);
    },
  };
}
