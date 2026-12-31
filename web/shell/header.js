// The header's own controls, on both pages: the theme button, dark or light, which follows the user, and its
// dropdowns, each closing when the user clicks anywhere else. signIn: told the theme changed, so it follows the user.
"use strict";
import { THEME } from "../base/follows.js";
import { popup } from "../base/placement.js";
import { addTips } from "../base/tips.js";
/** @import { Query } from "./page.js" */

// the header's popups, placed as every popup is (req/shell/popups/placement): the switcher's list from its caret, the avatar's menu over
// the avatar, and the tip by the pointer
/** @param {Query} $ */
export function headerPopups($) {
  const study = $("#study-menu"), user = $("#user-menu"), card = $("#user-menu > .pop");
  popup($("#study-menu > .pop"), { gap: 8, anchor: () => {
    const c = /** @type {Element} */ (study.querySelector(".caret")).getBoundingClientRect(), s = /** @type {Element} */ (study.querySelector("summary")).getBoundingClientRect();
    return { left: c.left, right: c.right, top: s.top, bottom: s.bottom };
  } });
  popup(card, { side: "over", align: "end", anchor: () => {
    const d = user.getBoundingClientRect(), p = getComputedStyle(card), x = parseFloat(p.paddingRight) + 1, y = parseFloat(p.paddingTop) + 1;
    return { left: d.left - x, right: d.right + x, top: d.top - y, bottom: d.bottom + y };
  } });
  popup($("#tip"), { gap: 14 });
}

/** @param {{ $: Query, signIn: { changed(key: string): void } }} deps */
export function header({ $, signIn }) {
  const computers = () => (matchMedia("(prefers-color-scheme: light)").matches ? "light" : "dark");
  $("#theme").onclick = () => {
    const page = document.documentElement, t = (page.dataset.theme || computers()) === "dark" ? "light" : "dark";
    // what the computer uses anyway is no choice of its own: the page follows the computer again
    const follows = t === computers();
    if (follows) delete page.dataset.theme; else page.dataset.theme = t;
    try { if (follows) localStorage.removeItem(THEME); else localStorage.setItem(THEME, t); } catch { /* private mode: lasts for this page only */ }
    signIn.changed(THEME);
  };
  // a dropdown closes when the user clicks anywhere else
  document.addEventListener("click", (e) => { document.querySelectorAll("details.menu[open]").forEach((m) => { if (!m.contains(/** @type {Node} */ (e.target))) /** @type {HTMLDetailsElement} */ (m).open = false; }); });
}

// its tips in the empty viewer (req/shell/image/tips)
addTips([
  { n: 21, title: "Dark page", text: "The switch at the header's right turns the page dark, kinder in a dim microscope room.", show: "#theme", retires: { clicks: ["#theme"] }, demo: "dark" },
]);
