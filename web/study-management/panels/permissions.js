// Study Setup's Permissions panel (req/setup/aspects): the element its tab shows, told what the page tells every part of it.
"use strict";
/** @import { Lent, Panel } from "../setup_parts.js" */

// ctx: what the page lends its parts ($, the page's selector, among them)
/**
 * @param {Pick<Lent, "$">} lent
 * @returns {Panel}
 */
export function panel({ $ }) {
  const el = $('#setup-aspect > [data-panel="permissions"]');
  return { el, mount() {}, open() {}, stageChanged() {}, show(on) { el.hidden = !on; } };
}
