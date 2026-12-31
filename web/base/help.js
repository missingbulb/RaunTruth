// The page's one way to explain a control (req/shell/help), on both pages: a [data-help] element's help, while it is hovered, has the
// keyboard's focus or was tapped, in the tip box to its right where it fits there beside its row, else below it (always, for one with
// data-help-side="below"), or above it in the status bar; a hover shows it once the pointer has rested a moment, or at once while another
// help shows. The pointer may move onto the box and rest there, the box taking no clicks from what it covers. A press or
// Escape closes it, but a press on a (?), a question or a warning's mark that only explains shows its help. A screen reader reads the help as the element's description,
// after its name.
"use strict";
import { popup } from "./placement.js";
import { settle as debounce } from "./pacing.js";
import { owning } from "./redrawn.js";

// what the help puts on an element it describes, which drawing the element again leaves as it is
owning((el, what) => what === "data-help-id" || what === "aria-describedby");

// the controls beside el in its row: its siblings shown level with it, not a label laid over its corner, and what a settings row holds
// beside the label el is in
/** @param {HTMLElement} el */
const rowOf = (el) => {
  const r = el.getBoundingClientRect();
  const row = el.closest(".set-row");
  return [...new Set([...(el.parentElement?.children ?? []), ...(row?.children ?? [])])].filter((c) => !c.contains(el) && c.checkVisibility() && getComputedStyle(c).position !== "absolute").map((c) => c.getBoundingClientRect())
    .filter((c) => c.width && c.top < r.bottom && c.bottom > r.top);
};

// the keyboard given by the page rather than taken by the person (where a dialog starts it, a redrawn control's
// replacement): no tip shows for it
/** @type {Element | null} */
let given = null;
/** @param {HTMLElement} el */
export const focusQuietly = (el) => { given = el; try { el.focus(); } finally { given = null; } };

/** @param {(selector: string) => Element | null} $ */
export function helps($) {
  const box = /** @type {HTMLElement} */ ($("#tip")), helped = /** @param {{target: EventTarget | null}} e */ (e) => /** @type {HTMLElement | null | undefined} */ (/** @type {Element} */ (e.target).closest?.("[data-help]"));
  box.setAttribute("role", "tooltip");
  let owner = /** @type {HTMLElement | null} */ (null), resting = false;
  // where the mouse last pressed, until it moves from there
  let pressedAt = /** @type {{x: number, y: number} | null} */ (null);
  const later = debounce(300, () => close());
  const stay = () => later.cancel();
  const rested = debounce(400, /** @param {HTMLElement} el */ (el) => { if (el.isConnected && el.matches(":hover")) open(el); });
  const close = () => { stay(); owner = null; resting = false; box.hidden = true; };
  /** @param {HTMLElement} el */
  const open = (el) => {
    stay(); owner = el; resting = false; box.textContent = /** @type {string} */ (el.dataset.help); box.hidden = false;
    // a modal dialog is drawn above all but what lies within it, so the box goes where its element is
    const host = el.closest("dialog[open]") || document.body;
    if (box.parentElement !== host) host.append(box);
    popup(box, el.closest("#statusbar") ? { anchor: el, side: "top", gap: 6 } : el.dataset.helpSide === "below" ? { anchor: el, side: "bottom", gap: 8 }
      : { anchor: el, side: "right", gap: 8, row: () => rowOf(el) }).place();
  };
  // the box is shared (a study's own tip under the pointer shows in it too): hidden by another, or given its text, it
  // shows the help no more
  new MutationObserver(() => { if (owner && (box.hidden || box.textContent !== owner.dataset.help)) { stay(); owner = null; resting = false; } })
    .observe(box, { attributes: true, attributeFilter: ["hidden"], childList: true, characterData: true, subtree: true });
  // over the box, or the gap between it and its element
  /** @param {MouseEvent} e */
  const onBox = (e) => {
    if (box.hidden) return false;
    const r = box.getBoundingClientRect();
    return e.clientX >= r.left - 8 && e.clientX <= r.right + 8 && e.clientY >= r.top - 8 && e.clientY <= r.bottom + 8;
  };
  /** @param {PointerEvent | FocusEvent} e */
  const show = (e) => {
    const el = helped(e);
    if (!el || !el.dataset.help || (e.type === "focusin" && (!el.matches(":focus-visible") || e.target === given))) return;
    if (e.type === "pointerover" && (/** @type {PointerEvent} */ (e).pointerType === "touch" || (owner && el !== owner && resting && onBox(/** @type {PointerEvent} */ (e))))) return;
    if (el === owner) { resting = false; return stay(); }
    // what a press brought under a pointer left still is not hovered yet: it waits for the pointer to move
    if (e.type === "pointerover" && pressedAt && /** @type {PointerEvent} */ (e).clientX === pressedAt.x && /** @type {PointerEvent} */ (e).clientY === pressedAt.y) return;
    if (e.type === "pointerover" && !owner) return rested(el);
    open(el);
  };
  // the pointer leaving the element for the box keeps it; leaving for anywhere else goes on showing it a moment
  /** @param {PointerEvent | FocusEvent} e */
  const hide = (e) => {
    if (e.type === "pointerout" && !helped({ target: e.relatedTarget ?? document })) rested.cancel();
    if (!owner || !owner.contains(/** @type {Node} */ (e.target)) || (e.relatedTarget instanceof Node && owner.contains(e.relatedTarget))) return;
    if (e.type === "focusout") return close();
    if (onBox(/** @type {PointerEvent} */ (e))) { resting = true; return; }
    later();
  };
  document.addEventListener("pointerover", show); document.addEventListener("focusin", show);
  document.addEventListener("pointerout", hide); document.addEventListener("focusout", hide);
  document.addEventListener("pointermove", (e) => {
    if (pressedAt && (e.clientX !== pressedAt.x || e.clientY !== pressedAt.y)) {
      pressedAt = null;
      const el = helped(e);
      if (el?.dataset.help && !owner) rested(el);
    }
    if (!owner || e.pointerType === "touch") return;
    if (onBox(e) && !owner.contains(/** @type {Node} */ (e.target))) { resting = true; stay(); }
    else if (resting && !owner.contains(/** @type {Node} */ (e.target))) close();
  });
  // a (?), a question or a warning's mark, which do nothing but explain: a press asks for its help
  const explaining = (/** @type {MouseEvent} */ e) => { const el = helped(e); return el?.matches(".help:not([popovertarget]), .edge-why, .asks-why") && el.dataset.help ? el : null; };
  document.addEventListener("pointerdown", (e) => { if (e.pointerType === "touch") return; pressedAt = { x: e.clientX, y: e.clientY }; rested.cancel(); if (owner && owner !== explaining(e)) close(); }, true);
  document.addEventListener("click", (e) => { const el = explaining(e); if (el && el !== owner) open(el); });
  // a tap shows an element's help, and the next tap anywhere else closes it
  document.addEventListener("pointerup", (e) => {
    if (e.pointerType !== "touch") return;
    const el = helped(e);
    if (el?.dataset.help && el !== owner) open(el); else close();
  });
  document.addEventListener("keydown", (e) => { if (e.key === "Escape") { rested.cancel(); if (owner) close(); } }, true);
  // each help's text, kept apart for the element's aria-describedby
  const kept = Object.assign(document.createElement("div"), { id: "helps", hidden: true });
  document.body.append(kept);
  let n = 0;
  /** @param {HTMLElement} el */
  const describe = (el) => {
    let id = el.dataset.helpId;
    const text = el.dataset.help;
    if (!text) {
      if (id) { document.getElementById(id)?.remove(); delete el.dataset.helpId; el.removeAttribute("aria-describedby"); }
      return;
    }
    if (!id) id = el.dataset.helpId = `help-${++n}`;
    // put back where what restores a control as it loaded took it off
    if (el.getAttribute("aria-describedby") !== id) el.setAttribute("aria-describedby", id);
    let s = document.getElementById(id);
    if (!s) { s = Object.assign(document.createElement("span"), { id }); kept.append(s); }
    // written only when it changed: a write is itself a change others watching the page answer
    if (s.textContent !== text) s.textContent = text;
    if (owner === el && box.textContent !== text) box.textContent = text;
  };
  /** @type {NodeListOf<HTMLElement>} */ (document.querySelectorAll("[data-help]")).forEach(describe);
  new MutationObserver((records) => {
    for (const r of records) {
      if (r.type === "attributes") describe(/** @type {HTMLElement} */ (r.target));
      else {
        for (const a of /** @type {NodeListOf<HTMLElement>} */ (r.addedNodes)) if (a.nodeType === 1) { if (a.matches("[data-help]")) describe(a); /** @type {NodeListOf<HTMLElement>} */ (a.querySelectorAll("[data-help]")).forEach(describe); }
        for (const a of /** @type {NodeListOf<HTMLElement>} */ (r.removedNodes)) if (a.nodeType === 1 && !a.isConnected) for (const el of [a, .../** @type {NodeListOf<HTMLElement>} */ (a.querySelectorAll("[data-help-id]"))]) if (el.dataset.helpId) document.getElementById(el.dataset.helpId)?.remove();
      }
    }
    if (owner && !owner.isConnected) close();
  }).observe(document.body, { subtree: true, childList: true, attributes: true, attributeFilter: ["data-help", "data-help-id", "aria-describedby"] });
}
