// Tips: a bubble below its anchor, pointing at it, until the user closes it, after which it never shows again on any page.
// readJSON and writeJSON: the page's settings, under the key that follows the user.
"use strict";
import { popup } from "./placement.js";
import { TIPS } from "./follows.js";

export function tips({ readJSON, writeJSON }) {
  function tip(id, anchor, text) {
    if (readJSON(TIPS, []).includes(id)) return;
    let t = document.querySelector(`.tip-bubble[data-tip="${id}"]`);
    if (!t) {
      t = Object.assign(document.createElement("div"), { className: "tip-bubble" });
      t.dataset.tip = id; t.dataset.screen = "menu"; t.setAttribute("role", "status");
      t.innerHTML = `<span></span><button type="button" class="x" aria-label="Close">×</button>`;
      t.querySelector(".x").onclick = () => closeTip(id);
      document.body.append(t);
    }
    t.querySelector("span").textContent = text;
    popup(t, { anchor, gap: 10 });
  }
  function closeTip(id) {
    const t = document.querySelector(`.tip-bubble[data-tip="${id}"]`);
    if (!t) return;
    t.remove(); writeJSON(TIPS, [...new Set([...readJSON(TIPS, []), id])]);
  }
  return { tip, closeTip };
}
