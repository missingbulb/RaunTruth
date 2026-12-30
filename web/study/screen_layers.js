// What floats over the image area and is not the image (req/shell/image/screen-layers): the one hint line, and the docks
// down each side, whose top and bottom corners hold the panels. Each is named on the page by `data-screen`.
"use strict";

const CORNERS = /** @type {const} */ (["top-left", "bottom-left", "top-right", "bottom-right"]);

/** @typedef {typeof CORNERS[number]} Corner */

/** @import { Query } from "../shell/page.js" */
// changed(): told as what a gesture's Esc gives up changes
/**
 * @param {Query} $
 * @param {() => void} changed
 */
export function screenLayers($, changed) {
  /** @type {(() => void) | null} */
  let cancel = null;
  return {
    CORNERS,
    // puts a panel in a corner; a side's panels stack, its bottom ones shrinking first
    /**
     * @param {Element} el
     * @param {string} corner
     */
    dock(el, corner) {
      if (!(/** @type {readonly string[]} */ (CORNERS)).includes(corner)) throw new Error(`a panel docks to one of ${CORNERS.join(", ")}, not "${corner}"`);
      const [end, side] = corner.split("-");
      /** @type {Element} */ (document.querySelector(`#image-view > .dock[data-side="${side}"] > .dock-${end}`)).append(el);
    },
    // the instruction for the gesture under way, null for none; given how to give it up, the keys legend shows Esc
    /**
     * @param {string | null} text
     * @param {(() => void) | null} [giveUp]
     */
    hint(text, giveUp = null) {
      cancel = text == null ? null : giveUp;
      $("#image-hint").hidden = text == null;
      $("#image-hint-text").textContent = text ?? "";
      changed();
    },
    // how the gesture under way is given up, null for none
    giveUp: () => cancel,
  };
}
