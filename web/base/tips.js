// Tips: a bubble below its anchor, pointing at it, until the user closes it, after which it never shows again on any page.
// readJSON and writeJSON: the page's settings, under the key that follows the user. And the tips of the empty viewer
// (req/shell/image/tips), each added by the module of the feature it teaches, with addTips([...]) beside that feature: a
// literal array, which the tips' check reads.
"use strict";
import { popup } from "./placement.js";
import { TIPS } from "./follows.js";
import { html, setHTML } from "./dom.js";

/** @import { Anchor } from "./placement.js" */

// a tip of the empty viewer: numbered for good, the page's 1 to 100; its text writes a key as [Key]
//   for: the role it is for, where it is not for everyone, which its card says and which hides it from no one; needs: what the study or device must have for it to show; retires: the keys (action ids) and controls whose first
//   use closes it for good; show: the control "Show me" rings; demo: the picture its card draws; link: the words of the
//   text that link, one or several in the text's order, and where: an address, or the control they press for the reader (opens, a selector), with the part of
//   what it opens to bring into view and ring (at), the words plain while the page offers no such control; copy: the address its Copy link puts on the clipboard
/** @typedef {"model" | "areas" | "annotating" | "store" | "recents" | "keyboard" | "signed-out"} TipNeed */
/** @typedef {"taggers" | "owners"} TipFor */
/** @typedef {{ words: string, href: string } | { words: string, opens: string, at?: string }} TipLink */
/**
 * @typedef {{ n: number, for?: TipFor, title?: string, text: string, needs?: TipNeed[], retires?: { keys?: string[], clicks?: string[] },
 *   show?: string, demo?: "alone" | "markings" | "blink" | "channel" | "address" | "keys" | "edges" | "history" | "areas" | "damaged" | "rightclick"
 *   | "leftbar" | "stack" | "whole" | "turn3d" | "scroll3d" | "undo" | "resume" | "recents" | "filter" | "properties" | "download" | "offline"
 *   | "dark" | "travel" | "addstudy" | "looks" | "hide" | "keylooks" | "sharing" | "stores" | "star", link?: TipLink | TipLink[], copy?: string }} Tip
 */
/** @type {Tip[]} */
const added = [];
/** @param {Tip[]} list */
export function addTips(list) { added.push(...list); }
/** @returns {readonly Tip[]} the page's tips, by number */
export const pageTips = () => [...added].sort((a, b) => a.n - b.n);

/**
 * @param {{readJSON: (key: string, fallback: string[]) => unknown, writeJSON: (key: string, v: string[]) => void}} settings
 * @returns {{tip: (id: string, anchor: Anchor, text: string) => void, closeTip: (id: string) => void}}
 */
export function tips({ readJSON, writeJSON }) {
  // the bubbles a press elsewhere put away this visit
  const putAway = new Set();
  /**
   * @param {string} id
   * @param {Anchor} anchor
   * @param {string} text
   */
  function tip(id, anchor, text) {
    if (/** @type {string[]} */ (readJSON(TIPS, [])).includes(id)) return;
    let t = /** @type {HTMLElement | null} */ (document.querySelector(`.tip-bubble[data-tip="${id}"]`));
    if (!t) {
      t = Object.assign(document.createElement("div"), { className: "tip-bubble" });
      t.dataset.tip = id; t.dataset.screen = "menu"; t.setAttribute("role", "status");
      setHTML(t, html`<span></span><button type="button" class="x" data-log="tip-close" aria-label="Close">×</button>`);
      /** @type {HTMLElement} */ (t.querySelector(".x")).onclick = () => closeTip(id);
      document.body.append(t);
      // a press elsewhere puts it away for this visit; only its × closes it for good
      const bubble = t, away = (/** @type {PointerEvent} */ e) => {
        if (bubble.contains(/** @type {Node} */ (e.target))) return;
        document.removeEventListener("pointerdown", away, true); bubble.remove(); putAway.add(id);
      };
      document.addEventListener("pointerdown", away, true);
    }
    /** @type {HTMLSpanElement} */ (t.querySelector("span")).textContent = text;
    popup(t, { anchor, gap: 10 });
  }
  /** @param {string} id */
  function closeTip(id) {
    const t = document.querySelector(`.tip-bubble[data-tip="${id}"]`);
    // put away by the very press that closes it for good, as one on the control it points at
    if (!t && !putAway.has(id)) return;
    t?.remove(); putAway.delete(id); writeJSON(TIPS, [...new Set([.../** @type {string[]} */ (readJSON(TIPS, [])), id])]);
  }
  return { tip, closeTip };
}
