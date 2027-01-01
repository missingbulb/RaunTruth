// The keyboard's actions (req/shell/image/keys): what a study declares in its study.json's `actions`, and what a
// viewer adds of its own, wired to the keys here, each listed in the keys legend at the image's bottom left while it
// acts. A study hands over only its handlers and the states its actions wait on.
import { el, setHTML, nodeOf } from "../base/dom.js";
/** @import { Markup } from "../base/dom.js" */
import { work } from "../base/pending.js";
import { owning } from "../base/redrawn.js";
import { CAP, CAP_SHADES, WIDE_CAP, capBody } from "./key_caps.js";
/** @import { ActionSpec, ViewerActionSpec, ActionPhase, ActionHandler, StudyActions } from "./study_contract.js" */
/**
 * @typedef {{ code: string, mods: string[] }} ParsedKey
 * @typedef {{ spec: ViewerActionSpec, keys: ParsedKey[], order: number, codes: string[], held: boolean,
 *   control: () => HTMLElement | null, active: () => boolean, on: () => boolean, tile: boolean, mini: boolean,
 *   label: HTMLButtonElement, hint: HTMLElement, row: HTMLDivElement }} Action
 */

// how the legend writes a key the declaration names by its place
/** @type {{ [code: string]: string }} */
const NAMES = { Space: "Space", Backspace: "⌫", Enter: "Enter", NumpadEnter: "Enter", Escape: "Esc", Minus: "−", Equal: "=",
  ArrowLeft: "←", ArrowRight: "→", ArrowUp: "↑", ArrowDown: "↓", ShiftLeft: "shift", ShiftRight: "shift" };
// each modifier: what the event says of it, and the keys that are it
/** @type {{ [mod: string]: [held: "ctrlKey" | "altKey" | "shiftKey" | "metaKey", is: RegExp] }} */
const MODS = { Ctrl: ["ctrlKey", /^Control/], Alt: ["altKey", /^Alt/], Shift: ["shiftKey", /^Shift/], Meta: ["metaKey", /^Meta/] };
const nameOf = (/** @type {string} */ code) => NAMES[code] || code.replace(/^(Key|Digit|Numpad)/, "");
// what an action puts on its control, for what puts the page back to leave as it is
/** @type {(el: Element, what: string | Element) => boolean} */
export const actionsOwn = (el, what) => (typeof what === "string" ? what === "aria-keyshortcuts" : what.matches("kbd.key-on"));
owning(actionsOwn);
// "Alt+ArrowLeft" → {code: "ArrowLeft", mods: ["Alt"]}
/**
 * @param {string} key
 * @returns {ParsedKey}
 */
function parse(key) { const parts = key.split("+"), code = /** @type {string} */ (parts.pop()); return { code, mods: parts }; }
const hintOf = (/** @type {readonly string[]} */ keys) => { const { code, mods } = parse(keys[0]); return [...mods, nameOf(code)].join("+"); };
const shortcutOf = (/** @type {ViewerActionSpec} */ spec) => spec.keys[0].replace(/(^|\+)(Key|Digit)/g, "$1");
// the keys the shell keeps for the channels and the views, in every study
const KEPT = /^(?:Digit[1-9]|Numpad[1-9]|Key[QWERT])$/;
// the modifiers held with the key, those it is itself aside, exactly those it names
/**
 * @param {ParsedKey} key
 * @param {KeyboardEvent} e
 */
function matches({ code, mods }, e) {
  if (e.code !== code) return false;
  return Object.entries(MODS).every(([m, [held, is]]) => is.test(code) || !!e[held] === mods.includes(m));
}
const FIELD = 'input, select, textarea, [contenteditable=""], [contenteditable="true"]';
// a menu, a popover, a dialog or a context menu open takes the keys
export const busy = () => !!document.querySelector('dialog[open], details.menu[open], #task-options[aria-expanded="true"], :popover-open')
  || [...document.querySelectorAll('[role="menu"]:not([hidden])')].some((m) => m.checkVisibility());
const shown = (/** @type {HTMLElement | null} */ el) => !!el && !(/** @type {HTMLButtonElement} */ (el)).disabled && el.checkVisibility() && !el.closest("[inert]");

// Where a study's panels run in frames of their own, what of its declared actions is in them, by id: whether a control
// can be pressed there and is on, and doing one there
/** @typedef {{ shown(id: string): boolean, on(id: string): boolean, act(id: string, phase: ActionPhase): void, done(): Promise<unknown> | null }} Framed done: once what the last of them began is, null with none under way */

// legend: the element the rows go into, top to bottom as on a keyboard: a study's own rows as chips, Esc's keycap, the
// channels', the views' (their picture on top, their label on the front edge), and Shift's; acted(id) hears each action taken by its key
/**
 * @param {HTMLElement} legend
 * @param {(id: string) => void} [acted]
 */
export function actions(legend, acted = () => {}) {
  const trays = { cancel: el("div", { className: "key-tiles" }), channels: el("div", { className: "key-tiles" }), views: el("div", { className: "key-tiles" }) };
  legend.append(nodeOf(CAP_SHADES), trays.cancel, trays.channels, trays.views);
  // every action now: {spec, keys, codes, order, row, label, hint, active(), on(), control(), held: its key went down
  // and it acted}; down: the codes held now, typed in no field
  /** @type {Action[]} */
  const list = [];
  let /** @type {{ [id: string]: ActionHandler }} */ handlers = {}, /** @type {{ [state: string]: boolean }} */ state = {}, painting = 0;
  /** @type {Set<Element>} */
  const left = new Set();

  const down = new Set();
  /** @type {((holds: (c: string) => boolean) => void)[]} */
  const hearing = [];
  let framed = /** @type {Framed | null} */ (null), painted = () => {};
  // the actions a key would do, as last painted
  let able = /** @type {Action[]} */ ([]);
  // the study's keys pressed while what another began in its frames is under way, each to act, or not, on what that leaves
  // (req/shell/image/keys)
  /** @type {{ a: Action, e: KeyboardEvent }[]} */
  let next = [];
  async function inTurn() {
    for (const mine = next; next === mine && next.length;) {
      await framed?.done();
      const one = next === mine ? next.shift() : null;
      if (one && !busy() && one.a.active()) { act(one.a, "press", one.e); paint(); }
    }
  }
  // a declared condition, "name" or "!name", over the states reported
  const holds = (/** @type {string} */ c) => (c[0] === "!" ? !state[c.slice(1)] : !!state[c]);
  // every action says whether it is a state of the view, listed in the legend, or not, its key only on its control
  /**
   * @param {ViewerActionSpec} spec
   * @param {number} order
   * @param {AbortSignal} [signal]
   * @returns {Action | void}
   */
  function add(spec, order, signal) {
    if (typeof spec.legend !== "boolean") return console.error(`the action ${spec.id} says nothing of the legend: give it legend true or false`);
    const keys = spec.keys.map(parse);
    const a = /** @type {Action} */ ({ spec, keys, order, codes: keys.map((k) => k.code), held: false });
    // a study's is in its panels, or a tool the page put on its task's row for it: one naming any other part of the page
    // names nothing, as a panel can say by itself that its key was pressed
    const own = Number.isFinite(order);
    a.control = () => {
      const c = typeof spec.control === "string" ? /** @type {HTMLElement | null} */ (document.querySelector(spec.control)) : null;
      return own && !c?.closest("#task-tools") ? null : c;
    };
    a.active = () => (typeof spec.active === "function" ? spec.active() : (spec.when || []).every(holds)) && (!spec.control || shown(a.control()) || !!framed?.shown(spec.id));
    a.on = () => {
      if (typeof spec.on === "function") return !!spec.on();
      if (typeof spec.on === "string") return !!state[spec.on];
      const c = a.control();
      return spec.kind === "toggle" && (c ? c.getAttribute("aria-pressed") === "true" || !!(/** @type {HTMLInputElement} */ (c)).checked : !!framed?.on(spec.id));
    };
    a.tile = !!spec.cap;
    // icons: an icon for the row while it is on and one while off, {on, off} as SVG, drawn as a wide keycap
    a.mini = !a.tile && !!spec.icons;
    a.label = el("button", { type: "button", "data-log": `key.${spec.id}`, className: "key-chip", help: spec.title || "" });
    if (a.tile) {
      // the picture on the cap's top, and the label on its front
      a.label.append(nodeOf(capBody(CAP)), el("span", { className: "key-thumb" }), el("span", { className: "key-label", textContent: spec.label ?? "" }));
    } else if (a.mini) {
      a.label.append(nodeOf(capBody(WIDE_CAP)), el("span", { className: "key-thumb" }), el("span", { className: "key-label", textContent: spec.label ?? "" }));
    } else a.label.textContent = spec.label ?? "";
    a.label.id = Number.isFinite(order) ? `key-${spec.id}` : spec.id;
    a.label.onclick = () => { if (a.active()) { act(a, "click"); paint(); } };
    a.hint = el(a.tile || a.mini ? "kbd" : "span", { className: "key-hint", textContent: spec.hint || hintOf(spec.keys) });
    a.row = el("div", { className: a.tile ? "key-row key-tile" : a.mini ? "key-row key-tile key-mini" : "key-row" }); a.row.append(a.label, a.hint);
    list.push(a); list.sort((x, y) => (x.spec.cap?.at ?? 0) - (y.spec.cap?.at ?? 0) || x.order - y.order);
    const listed = list.filter((x) => x.spec.legend);
    if (spec.cap) trays[spec.cap.row].append(...listed.filter((x) => x.spec.cap?.row === spec.cap?.row).map((x) => x.row));
    else if (a.mini) legend.append(...listed.filter((x) => x.mini).map((x) => x.row));
    else legend.prepend(...listed.filter((x) => !x.tile && !x.mini).map((x) => x.row));
    signal?.addEventListener("abort", () => {
      list.splice(list.indexOf(a), 1); a.row.remove();
      const c = a.control();
      if (c) { left.add(c); later(); }
    });
    paint();
    return a;
  }
  // a viewer's own action carries its handler; a study's is handed over by id
  const handlerOf = (/** @type {Action} */ a) => a.spec.handler || handlers[a.spec.id];
  // what an action does: phase "press" as its key goes down (a hold's "down"), "up" as a hold's is let go, "click" on its row
  /**
   * @param {Action} a
   * @param {ActionPhase} phase
   * @param {KeyboardEvent} [e]
   */
  function act(a, phase, e) {
    const fn = handlerOf(a), c = a.control();
    if (e && phase !== "up") acted(a.spec.id);
    if (fn) return fn(phase, { event: e, control: c });
    if (!c) return framed?.act(a.spec.id, phase);
    if (phase !== "up") c.click();
  }
  // every row shown or not, filled or not, and each control carrying its key
  function paint(onFrame = false) {
    // a control no action has any more loses its hint once a frame, so one registered again within it keeps it (req/shell/rendering/no-rebuild)
    if (onFrame) for (const c of left) if (!list.some((b) => b.control() === c)) c.querySelector(":scope > kbd.key-on")?.remove();
    if (onFrame) left.clear();
    able = [];
    for (const a of list) {
      const on = a.active();
      if (on) able.push(a);
      if (a.row.hidden === on) a.row.hidden = !on;
      const pressed = String(on && a.on());
      if (a.spec.kind !== "press" && a.label.getAttribute("aria-pressed") !== pressed) a.label.setAttribute("aria-pressed", pressed);
      const icon = pressed === "true" ? "on" : "off", thumb = a.mini && /** @type {HTMLElement | null} */ (a.label.querySelector(".key-thumb"));
      if (thumb && thumb.dataset.state !== icon) { thumb.dataset.state = icon; setHTML(thumb, /** @type {{ on: Markup, off: Markup }} */ (a.spec.icons)[icon]); }
      a.label.classList.toggle("held", on && a.codes.some((c) => down.has(c)));
      const c = a.control();
      if (c && !c.querySelector(":scope > kbd.key-on")) {
        const k = el("kbd", { className: "key-on", textContent: a.spec.hint || hintOf(a.spec.keys) });
        k.setAttribute("aria-hidden", "true"); c.append(" ", k); c.setAttribute("aria-keyshortcuts", shortcutOf(a.spec));
      }
    }
    painted();
  }
  // the page changes under the actions: once a frame at most, their rows and controls follow
  const later = () => { if (!painting) painting = requestAnimationFrame(() => { painting = 0; paint(true); }); };
  new MutationObserver(later).observe(document.body, { subtree: true, childList: true, attributes: true, attributeFilter: ["disabled", "hidden", "aria-pressed", "open", "class"] });

  addEventListener("keydown", (e) => {
    const t = e.target instanceof Element ? e.target : null;
    if (!t?.closest(FIELD)) down.add(e.code);
    const late = framed?.done() && !e.repeat && !busy() && !t?.closest(FIELD) && list.find((x) => Number.isFinite(x.order) && !!x.spec.control && x.spec.kind === "press" && x.spec.wired !== false && x.keys.some((k) => matches(k, e)));
    if (late) {
      e.preventDefault();
      next.push({ a: late, e });
      if (next.length === 1) work.during(inTurn(), "the keys waiting their turn");
      return paint();
    }
    const a = !e.isComposing && e.keyCode !== 229 && list.find((x) => x.spec.wired !== false && x.keys.some((k) => matches(k, e)) && x.active());
    if (a && !e.repeat && !busy() && !(t?.closest(FIELD) && !(a.spec.inField && t.closest(a.spec.inField)))
      && !(a.spec.ownControl && t !== document.body && t?.closest("button, a[href], summary, [role=button]"))) {
      e.preventDefault();
      a.held = true;
      act(a, a.spec.kind === "hold" ? "down" : "press", e);
    } else if (e.repeat && list.some((x) => x.held && x.codes.includes(e.code))) e.preventDefault();
    paint();
  });
  addEventListener("keyup", (e) => {
    down.delete(e.code);
    for (const a of list) if (a.held && a.codes.includes(e.code)) { a.held = false; if (a.spec.kind === "hold") act(a, "up", e); }
    paint();
  });
  addEventListener("blur", () => {
    down.clear();
    for (const a of list) if (a.held) { a.held = false; if (a.spec.kind === "hold") act(a, "up"); }
    paint();
  });

  const keysOf = (/** @type {Pick<Action, "spec" | "keys">} */ { spec, keys }) => keys.map(({ code, mods }) => ({ code, mods, field: spec.inField ?? null, own: !!spec.ownControl }));
  return {
    // a viewer's own action, its handler with it, below every study's, until signal ends it
    add: /** @type {(spec: ViewerActionSpec, signal?: AbortSignal) => Action | void} */ ((spec, signal) => add(spec, Infinity, signal)),

    // a study's declared actions, until signal (the study's) ends them
    /**
     * @param {readonly ActionSpec[] | undefined} declared
     * @param {AbortSignal} signal
     */
    mount(declared, signal) {
      handlers = {}; state = {};
      (declared || []).forEach((spec, k) => {
        const taken = spec.keys.find((key) => KEPT.test(key));
        if (taken) return console.error(`the action ${spec.id} is on ${taken}, a key the shell keeps for the channels and the views: give it another`);
        add(spec, k, signal);
      });
      signal.addEventListener("abort", () => { handlers = {}; state = {}; paint(); for (const fn of hearing) fn(holds); });
    },
    // for the study: its handlers by action id, and its states as they change
    /** @type {Pick<StudyActions, "handle" | "report">} */
    api: {
      handle(fns) { handlers = { ...handlers, ...fns }; paint(); },
      report(s) { state = { ...state, ...s }; paint(); for (const fn of hearing) fn(holds); },
    },
    refresh: () => paint(),
    // the same with the next frame, for what changes in the middle of a drag
    refreshSoon: later,
    // the study's panels in frames of their own (req/shell/study/sandbox/panels), null for none: what of its actions is in
    // them, and fn told each time a key may act that did not, or no more
    /** @param {Framed | null} at @param {() => void} [fn] */
    inFrames(at, fn = () => {}) { framed = at; painted = fn; next = []; },
    // the study's actions on a control, each with its key as a control wears it, and the keys that act now, as last painted
    declared: () => list.filter((a) => Number.isFinite(a.order) && a.spec.control)
      .map(({ spec, keys }) => ({ id: spec.id, keys: keysOf({ spec, keys }), control: /** @type {string} */ (spec.control), hint: spec.hint || hintOf(spec.keys), shortcut: shortcutOf(spec) })),
    acting: () => able.filter((a) => a.spec.wired !== false).flatMap(keysOf),
    // fn(holds) as the states the study reports change, holds(c) over them as a declared condition reads
    /** @param {(holds: (c: string) => boolean) => void} fn */
    states(fn) { hearing.push(fn); },
  };
}
