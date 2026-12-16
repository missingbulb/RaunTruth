// Elements as both pages' scripts make them, and as the shell lends a study (shell.el).
"use strict";

// el(tag, props, ...kids): a new element with each prop assigned as its property, in order; a hyphenated name (data-*,
// aria-*) is set as an attribute instead, and help is written as data-help, none when empty. Kids are appended in
// order, null, undefined, false and "" left out, so a condition can stand in the list.
/** @typedef {Record<string, unknown>} Props */
/** @typedef {Node | string | null | undefined | false} Kid */
/**
 * @template {keyof HTMLElementTagNameMap} K
 * @param {K} tag
 * @param {Props} [props]
 * @param {...Kid} kids
 * @returns {HTMLElementTagNameMap[K]}
 */
export function el(tag, props = {}, ...kids) {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(props)) {
    if (k === "help") { if (v) e.dataset.help = /** @type {string} */ (v); }
    else if (k.includes("-")) e.setAttribute(k, /** @type {string} */ (v));
    else /** @type {HTMLElement & Record<string, unknown>} */ (e)[k] = v;
  }
  e.append(...kids.filter(/** @returns {k is Node | string} */ (k) => k != null && k !== false && k !== ""));
  return e;
}
