// The page's keys with the keyboard in a panel, and the panel's controls with it in the page (req/shell/image/keys,
// req/shell/study/sandbox/panels): a key of the page's that acts now is let go of to it; of the actions the study
// declares, those whose control is here are said to the page, which can be pressed and which is on, and are pressed when
// it says so; and the icons its cursors are drawn from.

import { after } from "../../base/pacing.js";

/** @typedef {{ id: string, control: string, hint: string, shortcut: string, keys: readonly Acting[] }} Declared one of the study's actions, with its key as a control wears it */
/** @typedef {{ code: string, mods: readonly string[], field: string | null, own: boolean }} Acting a key that acts now; field: also in these fields; own: but on a button, whose own it is */
/** @typedef {{ declared: readonly Declared[], acting: readonly Acting[] }} Follows */
/** @typedef {(phase: string, on: { control: HTMLElement | null }) => void} Acts */

const MODS = /** @type {const} */ ({ Ctrl: ["ctrlKey", /^Control/], Alt: ["altKey", /^Alt/], Shift: ["shiftKey", /^Shift/], Meta: ["metaKey", /^Meta/] });
const FIELD = 'input, select, textarea, [contenteditable=""], [contenteditable="true"]', BUTTON = "button, a[href], summary, [role=button]";
// how long, in ms, the next key waits for what the last one began
const LONGEST = 2000;
// and how long the page has to say that the one it was sent is an action's here
const SENT = 500;

/**
 * @param {object} deps
 * @param {Readonly<Record<string, unknown>>} deps.manifest
 * @param {Follows} deps.said
 * @param {(kind: string, p?: unknown) => void} deps.tell
 * @param {() => Promise<void>} deps.settled  once the study has no work under way here
 */
export function panelKeys({ manifest, said: { declared, acting: first }, tell, settled }) {
  /** @type {Readonly<Record<string, Acts>>} */
  let handlers = {};
  let acting = first, doing = 0, sent = -SENT;
  const theirs = declared.flatMap((d) => d.keys);
  const controlOf = (/** @type {Declared} */ a) => /** @type {HTMLButtonElement | null} */ (document.querySelector(a.control));
  const usable = (/** @type {HTMLButtonElement | null} */ c) => !!c && !c.disabled && c.checkVisibility() && !c.closest("[inert]");

  // ---- keys pressed here
  /** @type {Set<string>} */
  const held = new Set();
  /** @param {KeyboardEvent} e */
  const typed = (e) => tell("typed", { type: e.type, code: e.code, key: e.key, mods: Object.entries(MODS).filter(([, [on]]) => e[on]).map(([m]) => m), repeat: e.repeat });
  addEventListener("keydown", (e) => {
    const t = e.target instanceof Element ? e.target : null, field = !!t?.closest(FIELD);
    if (e.isComposing) return;
    // while a key's action is under way here the next one of the study's is the page's to keep for after it
    const a = [...acting, ...(doing || performance.now() < sent + SENT ? theirs : [])].find((k) => k.code === e.code && Object.entries(MODS).every(([m, [on, is]]) => is.test(k.code) || e[on] === k.mods.includes(m)));
    const goes = a && !(field && !(a.field && t?.closest(a.field))) && !(a.own && t?.closest(BUTTON));
    if (!goes && e.key !== "Escape") return;
    if (goes) e.preventDefault();
    if (a && theirs.some((k) => k.code === a.code)) sent = performance.now();
    held.add(e.code);
    typed(e);
  });
  addEventListener("keyup", (e) => { if (held.delete(e.code)) typed(e); });
  addEventListener("blur", () => {
    for (const code of held) tell("typed", { type: "keyup", code, key: code, mods: [], repeat: false });
    held.clear();
  });

  // ---- the controls here
  let last = "", icons = "";
  const cursors = /** @type {readonly { icon?: string }[]} */ (manifest.cursors ?? []);
  function changed() {
    const now = { shown: /** @type {string[]} */ ([]), on: /** @type {string[]} */ ([]) };
    for (const a of declared) {
      const c = controlOf(a);
      if (!c) continue;
      if (!c.querySelector(":scope > kbd.key-on")) {
        const k = document.createElement("kbd");
        k.className = "key-on"; k.textContent = a.hint; k.ariaHidden = "true";
        c.append(" ", k); c.setAttribute("aria-keyshortcuts", a.shortcut);
      }
      if (usable(c)) now.shown.push(a.id);
      if (c.getAttribute("aria-pressed") === "true" || /** @type {{ checked?: boolean }} */ (c).checked) now.on.push(a.id);
    }
    const says = JSON.stringify(now);
    if (says !== last) { last = says; tell("controls", now); }
    const drawn = cursors.map(({ icon }) => {
      const s = icon ? document.querySelector(icon) : null;
      return s instanceof SVGSVGElement ? { viewBox: s.getAttribute("viewBox") ?? "0 0 24 24", inner: s.innerHTML } : null;
    });
    const drawing = JSON.stringify(drawn);
    if (drawn.some(Boolean) && drawing !== icons) { icons = drawing; tell("icons", { icons: drawn }); }
  }
  return {
    changed,
    handlers: {
      /** @param {{ keys: readonly Acting[] }} p */
      acting({ keys }) { acting = keys; },
      /** @param {{ id: string, phase: string }} p */
      async act({ id, phase }) {
        const a = declared.find((d) => d.id === id), c = a ? controlOf(a) : null, fn = handlers[id];
        if (fn) fn(phase, { control: c }); else if (phase !== "up" && usable(c)) c?.click();
        doing++; sent = -SENT;
        // done once what it began is, and what can be pressed then is told: none waits for one that goes on and on
        await Promise.race([settled(), new Promise((ok) => { after(LONGEST, () => ok(undefined)); })]);
        doing--;
        changed();
      },
    },
    api: Object.freeze({
      // what the study's actions do, by id: fn(phase, {control}); one with none presses its control
      handle(/** @type {Readonly<Record<string, Acts>>} */ fns) { handlers = { ...handlers, ...fns }; },
      // the states its actions and cursors wait on, as they change
      report: (/** @type {Readonly<Record<string, boolean>>} */ states) => tell("states", { states }),
    }),
  };
}
