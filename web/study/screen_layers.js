// What floats over the image area and is not the image (req/shell/image/screen-layers): the one hint line, and the docks
// down each side, whose top and bottom corners hold the panels. Each is named on the page by `data-screen`.
"use strict";

const CORNERS = ["top-left", "bottom-left", "top-right", "bottom-right"];

export function screenLayers($) {
  let cancel = null;
  $("#image-hint-esc").onclick = () => cancel?.();
  return {
    CORNERS,
    // puts a panel in a corner; a side's panels stack, its bottom ones shrinking first
    dock(el, corner) {
      if (!CORNERS.includes(corner)) throw new Error(`a panel docks to one of ${CORNERS.join(", ")}, not "${corner}"`);
      const [end, side] = corner.split("-");
      document.querySelector(`#image-view > .dock[data-side="${side}"] > .dock-${end}`).append(el);
    },
    // the instruction for the gesture under way, null for none; given how to give it up, the line ends with Esc's button
    hint(text, giveUp = null) {
      cancel = text == null ? null : giveUp;
      $("#image-hint").hidden = text == null;
      $("#image-hint-text").textContent = text ?? "";
      $("#image-hint-esc").hidden = !cancel;
    },
  };
}
