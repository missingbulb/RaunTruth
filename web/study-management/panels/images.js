// Study Setup's Images & Models (req/setup/aspects): the view of its own the rail's first entry shows, told what the page tells every
// part of it; Data Management draws what is in it.
"use strict";
/** @import { Lent, Panel } from "../setup_parts.js" */

// ctx: what the page lends its parts ($, the page's selector, among them)
/**
 * @param {Pick<Lent, "$">} lent
 * @returns {Panel}
 */
export function panel({ $ }) {
  const el = $("#images-view");
  return { el, mount() {}, open() {}, stageChanged() {}, show() {} };
}
