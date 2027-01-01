// req/shell/dialogs/focus-returns: when a modal dialog or a menu closes, the keyboard goes back to the control that
// opened it; where that control is gone or hidden by then, to the one that leads back to it.
// req/shell/dialogs/focus-kept: when the control holding the keyboard is redrawn, hidden or disabled, the keyboard goes
// to the one in its place, else the nearest one still there, never the page's body; a page reloaded by a control of its
// own starts with the keyboard where that control named.
import { after } from "./pacing.js";
import { work } from "./pending.js";
import { focusQuietly } from "./help.js";

// a control disabled with the keyboard on it gets it back when enabled again this soon, as one disabled while the page is
// busy is, unless the keyboard has moved on since
const SINCE_CLICK_MS = 1000, FOCUS_KEPT = 30, COMES_BACK_MS = 10000;
const PRESSABLE = "button, a, summary, input, select, [role=button], [role=menuitem], [role=tab]";
// what a click can give the keyboard to; a click on anything else leaves it on the body, by the person's choice
const TAKES = "button, a[href], summary, input, select, textarea, label, [tabindex], [contenteditable]";
export const FOCUSABLE = "button, a[href], summary, input, select, textarea, [tabindex]:not([tabindex='-1']), [contenteditable]";

// what finds an element again once a redraw has replaced it: its place among the look-alikes under its nearest
// ancestor with an id; it holds the page's elements weakly, so what a redraw removed is not kept alive by it
/** @typedef {HTMLElement & {disabled?: boolean}} Control */
/** @typedef {Element & {disabled?: boolean}} Disableable */
/** @typedef {{ref: WeakRef<Control>, root: WeakRef<Element>, scopes: WeakRef<Element>[], dialog: WeakRef<HTMLDialogElement> | null, localName: string, id: string, same: (x: Element) => boolean, at: number, moved?: boolean}} Remembered */
/**
 * @param {HTMLElement} el
 * @returns {Remembered}
 */
function remembered(el) {
  const root = el.parentElement?.closest("[id]") || document.body;
  const { localName, className, textContent } = el;
  const same = /** @param {Element} x */ (x) => x.localName === localName && x.className === className && x.textContent === textContent;
  /** @type {WeakRef<Element>[]} */
  const scopes = [];
  for (let up = /** @type {Element | null | undefined} */ (root); up; up = up.parentElement?.closest("[id]")) scopes.push(new WeakRef(up));
  if (root !== document.body) scopes.push(new WeakRef(document.body));
  const dialog = el.closest("dialog");
  return { ref: new WeakRef(el), root: new WeakRef(root), scopes, dialog: dialog && new WeakRef(dialog), localName, id: el.id, same,
    at: [...root.querySelectorAll(localName)].filter(same).indexOf(el) };
}

// the modal dialogs open, in the order they opened, and the one over the rest; asked as each opens, which keeps the order
/** @type {Element[]} */
let modals = [];
function topModal() {
  const open = [...document.querySelectorAll("dialog:modal")];
  modals = [...modals.filter((d) => open.includes(d)), ...open.filter((d) => !modals.includes(d))];
  return modals.at(-1);
}
// an element outside an open modal dialog takes no focus, though nothing marks it inert
/** @param {Element} el */
const blocked = (el) => { const modal = topModal(); return !!modal && !modal.contains(el); };
// there to take the keyboard but for being disabled
// (a dialog closing with a motion is still drawn, but takes no focus once it is no longer open)
/** @param {Disableable | null | undefined} el */
const present = (el) => el?.isConnected && el.checkVisibility?.({ visibilityProperty: true }) !== false && !el.closest("[inert]") && !blocked(el)
  && el.closest("dialog")?.open !== false;
/** @param {Disableable | null | undefined} el */
export const usable = (el) => present(el) && !/** @type {Disableable} */ (el).disabled;
// usable, and still a place for the keyboard: a list that takes it only while it scrolls takes it no more once it does not
/** @param {Element | null | undefined} el */
const takes = (el) => usable(el) && (/** @type {Element} */ (el).matches(FOCUSABLE) || /** @type {Element} */ (el).scrollHeight > /** @type {Element} */ (el).clientHeight
  || /** @type {Element} */ (el).scrollWidth > /** @type {Element} */ (el).clientWidth);

/**
 * @param {Remembered} opener
 * @returns {Control | null | undefined}
 */
function target(opener) {
  const el = opener.ref.deref();
  if (usable(el)) return el;
  const menu = el?.closest?.("details.menu");
  if (menu?.isConnected && usable(/** @type {HTMLElement | null} */ (menu.querySelector(":scope > summary")))) return /** @type {HTMLElement} */ (menu.querySelector(":scope > summary"));
  if (opener.id && usable(document.getElementById(opener.id))) return document.getElementById(opener.id);
  const root = opener.root.deref();
  const found = root?.isConnected ? [.../** @type {NodeListOf<HTMLElement>} */ (root.querySelectorAll(opener.localName))].filter(opener.same) : [];
  return usable(found[opener.at]) ? found[opener.at] : found.find(usable);
}

// a control still there in the nearest box around where el was (its box, the box around that, out to the page): the
// box's primary action, else its first
/**
 * @param {Remembered} el
 * @returns {Control | null}
 */
function nearby(el) {
  for (const ref of el.scopes) {
    const scope = ref.deref();
    if (!scope?.isConnected || (scope !== document.body && !usable(scope))) continue;
    const found = [.../** @type {NodeListOf<HTMLElement>} */ (scope.querySelectorAll(FOCUSABLE))].filter(usable);
    if (found.length) return found.find((f) => f.classList.contains("primary")) || found[0];
  }
  return null;
}

// where the keyboard starts in this tab's next page, said by a control about to reload it: a selector, read once
const NEXT = "rauntruth-keyboard-next";
/** @param {string} selector */
export function keyboardAfterReload(selector) { try { sessionStorage.setItem(NEXT, selector); } catch { /* no storage: the page starts on its body */ } }
function startHere() {
  let selector = null;
  try { selector = sessionStorage.getItem(NEXT); sessionStorage.removeItem(NEXT); } catch { /* no storage */ }
  const el = /** @type {HTMLElement | null} */ (selector && document.querySelector(selector));
  if (el && usable(el)) focusQuietly(el);
}

export function focusReturn() {
  let pressed = /** @type {Remembered | null} */ (null), at = 0, kept = /** @type {Remembered | null} */ (null);
  /** @type {Remembered[]} */
  const focused = [];
  /** @type {WeakMap<HTMLDialogElement, Remembered>} */
  const openers = new WeakMap();

  // the keyboard fallen to the body, or left on a control that went: to its replacement, else to its dialog's
  // opener, else to the nearest control still there
  /** @type {{from: Remembered, to: Control, at: number} | null} */
  let displaced = null; // {from, to, at}: the keyboard moved off a control only disabled, while it has not moved on
  const keep = () => {
    const now = document.activeElement;
    if (displaced && (now !== displaced.to || performance.now() - displaced.at > COMES_BACK_MS)) displaced = null;
    if (displaced) {
      const back = target(displaced.from);
      if (back) { displaced = null; focusQuietly(back); return; }
    }
    if ((now && now !== document.body && usable(now)) || !kept) return;
    // a control still in its place, the keyboard taken off it (a blur, a press that gives the keyboard to nothing):
    // left on the body
    if (!kept.moved && usable(kept.ref.deref())) { kept = null; return; }
    const el = kept.ref.deref(), dialog = kept.dialog?.deref(), from = dialog && !dialog.open && openers.get(dialog);
    const back = target(kept), opener = from ? target(from) : null;
    const to = (takes(back) ? back : null) || (takes(opener) ? opener : null) || (from ? nearby(from) : null) || nearby(kept);
    if (!to) return;
    const was = kept;
    focusQuietly(to);
    if (el?.disabled && present(el)) displaced = { from: was, to, at: performance.now() };
  };
  document.addEventListener("pointerdown", (e) => { if (!/** @type {Element} */ (e.target).closest?.(TAKES)) kept = null; }, true);
  document.addEventListener("focusout", (e) => {
    if (e.relatedTarget) return;
    // let go as it stopped being a place for the keyboard, not by the person: as good as gone, wherever it is by the look
    if (kept && kept.ref.deref() === e.target && !takes(/** @type {Element} */ (e.target))) kept.moved = true;
    const end = work.begin("a look at where the keyboard fell");
    after(0, () => { end(); keep(); });
  });
  new MutationObserver((changes) => {
    const el = kept?.ref.deref();
    if (el && changes.some((c) => [...c.removedNodes].some((n) => n.contains(el)))) /** @type {Remembered} */ (kept).moved = true;
    keep();
  }).observe(document.body, { subtree: true, childList: true, attributes: true,
    attributeFilter: ["hidden", "disabled", "class", "style", "open", "inert"] });

  document.addEventListener("click", (e) => {
    const el = /** @type {HTMLElement | null} */ (/** @type {Element} */ (e.target).closest?.(PRESSABLE));
    pressed = el ? remembered(el) : null;
    at = performance.now();
  }, true);
  /** @param {HTMLElement} el */
  const took = (el) => {
    kept = remembered(el);
    focused.push(kept);
    if (focused.length > FOCUS_KEPT) focused.shift();
  };
  document.addEventListener("focusin", (e) => took(/** @type {HTMLElement} */ (e.target)));
  startHere();
  // the keyboard given before this starts (a dialog's autofocus as the page opens) is kept as one given after
  if (document.activeElement instanceof HTMLElement && document.activeElement !== document.body) took(document.activeElement);

  new MutationObserver((changes) => {
    for (const c of changes) {
      const d = /** @type {HTMLDialogElement} */ (c.target);
      if (d.localName !== "dialog" || c.oldValue !== null || !d.open || !d.matches(":modal")) continue;
      topModal();
      const from = pressed && !d.contains(pressed.ref.deref() ?? null) && performance.now() - at <= SINCE_CLICK_MS ? pressed : focused.findLast((f) => f.ref.deref() && !d.contains(/** @type {Control} */ (f.ref.deref())));
      if (from) openers.set(d, from);
      pressed = null;
    }
  }).observe(document.body, { subtree: true, attributeFilter: ["open"], attributeOldValue: true });

  // the browser puts focus back itself when it can; what it could not (the opener hidden, replaced) is done here
  document.addEventListener("close", (e) => {
    const from = openers.get(/** @type {HTMLDialogElement} */ (e.target));
    openers.delete(/** @type {HTMLDialogElement} */ (e.target));
    if (!from) return;
    const now = document.activeElement;
    if (!now || now === document.body || /** @type {HTMLDialogElement} */ (e.target).contains(now)) target(from)?.focus();
  }, true);

  // a menu the keyboard leaves closes; a popup or a dialog opened from it stands over it
  document.addEventListener("focusin", (e) => {
    const on = /** @type {Element} */ (e.target);
    if (on.closest(":popover-open")) return;
    for (const m of /** @type {NodeListOf<HTMLDetailsElement>} */ (document.querySelectorAll("details.menu[open]"))) if (!m.contains(on)) m.open = false;
  });
  // a menu closing with the keyboard inside it, by Escape or a choice, leaves it on the menu's own button. Escape closes one
  // open with the keyboard elsewhere too: Safari's click on its button gives the button no keyboard
  document.addEventListener("keydown", (e) => {
    if (e.key !== "Escape" || e.defaultPrevented) return;
    const on = /** @type {Element} */ (e.target);
    const menu = /** @type {HTMLDetailsElement | null} */ (on.closest?.("details.menu[open]") ?? (on.closest?.("dialog, :popover-open") ? null : document.querySelector("details.menu[open]")));
    if (menu) { menu.open = false; /** @type {HTMLElement | null} */ (menu.querySelector(":scope > summary"))?.focus(); }
  });
  document.addEventListener("toggle", (e) => {
    const menu = /** @type {HTMLDetailsElement} */ (e.target);
    if (!menu.matches?.("details.menu") || menu.open || !menu.contains(document.activeElement) || /** @type {Element} */ (document.activeElement).localName === "summary") return;
    /** @type {HTMLElement | null} */ (menu.querySelector(":scope > summary"))?.focus();
  }, true);
}
