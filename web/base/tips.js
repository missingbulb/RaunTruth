// Tips: a bubble below its anchor, pointing at it, until the user closes it, after which it never shows again on any page.
// readJSON and writeJSON: the page's settings, under the key that follows the user.
"use strict";
import { popup } from "./placement.js";
import { TIPS } from "./follows.js";
import { html, setHTML } from "./dom.js";

/** @import { Anchor } from "./placement.js" */

/**
 * @param {{readJSON: (key: string, fallback: string[]) => unknown, writeJSON: (key: string, v: string[]) => void}} settings
 * @returns {{tip: (id: string, anchor: Anchor, text: string) => void, closeTip: (id: string) => void}}
 */
export function tips({ readJSON, writeJSON }) {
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
      setHTML(t, html`<span></span><button type="button" class="x" aria-label="Close">×</button>`);
      /** @type {HTMLElement} */ (t.querySelector(".x")).onclick = () => closeTip(id);
      document.body.append(t);
    }
    /** @type {HTMLSpanElement} */ (t.querySelector("span")).textContent = text;
    popup(t, { anchor, gap: 10 });
  }
  /** @param {string} id */
  function closeTip(id) {
    const t = document.querySelector(`.tip-bubble[data-tip="${id}"]`);
    if (!t) return;
    t.remove(); writeJSON(TIPS, [...new Set([.../** @type {string[]} */ (readJSON(TIPS, [])), id])]);
  }
  return { tip, closeTip };
}
