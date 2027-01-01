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
  // the avatar's menu lies over the avatar, hiding where the keyboard is: opened by a key, its first line has it, and the arrows go round its lines
  const menu = /** @type {HTMLDetailsElement} */ ($("#user-menu")), button = /** @type {HTMLElement} */ (menu.querySelector("summary"));
  const lines = () => [.../** @type {NodeListOf<HTMLElement>} */ (menu.querySelectorAll(".pop :is(.item, a)"))].filter((l) => l.checkVisibility() && !l.matches(":disabled"));
  menu.addEventListener("toggle", () => { if (menu.open && button.matches(":focus-visible")) lines()[0]?.focus(); });
  menu.addEventListener("keydown", (e) => {
    if (!menu.open || (e.key !== "ArrowDown" && e.key !== "ArrowUp")) return;
    e.preventDefault();
    const all = lines(), at = all.indexOf(/** @type {HTMLElement} */ (document.activeElement)), down = e.key === "ArrowDown";
    all[at < 0 ? (down ? 0 : all.length - 1) : (at + (down ? 1 : all.length - 1)) % all.length]?.focus();
  });
}

// its tips in the empty viewer (req/shell/image/tips)
addTips([
  { n: 21, title: "Dark page", text: "The switch at the header's right turns the page dark, kinder in a dim microscope room.", show: "#theme", retires: { clicks: ["#theme"] }, demo: "dark" },
]);
