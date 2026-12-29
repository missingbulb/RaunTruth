// The areas of a ground-truth walk drawn as a map (req/shell/ground-truth/area-map): a button per area, laid out as the
// field is cut, each done, partly done or not started, the walk's own marked; a click picks one.
"use strict";
import { redraw } from "../../base/redrawn.js";
import { addTips } from "../../base/tips.js";

// body: the element the buttons fill; n: the areas each way; state(a): {mark: "done" | "part" | "", title} of area a;
// now: the walk's own area, or none; pick(a): heard on a click
/** @typedef {{ mark: "done" | "part" | "", title: string }} AreaState */
/** @typedef {{ n: number, state: (a: number) => AreaState, now: number | null | undefined, pick: (a: number) => void }} AreaMap */
/**
 * @param {HTMLElement} body
 * @param {AreaMap} map
 */
export function areaMap(body, { n, state, now, pick }) {
  body.style.gridTemplateColumns = `repeat(${n}, 1fr)`;
  const cells = [];
  for (let r = 0; r < n; r++) for (let k = 0; k < n; k++) {
    const a = r * n + (r % 2 ? n - 1 - k : k), s = state(a), b = document.createElement("button");
    b.type = "button"; b.dataset.area = String(a); b.dataset.log = "tile"; b.className = s.mark || "";
    if (a === now) b.classList.add("now");
    b.dataset.help = s.title; b.setAttribute("aria-label", s.title);
    b.onclick = () => pick(a);
    cells.push(b);
  }
  redraw(body, ...cells);
}

// its tips in the empty viewer (req/shell/image/tips)
addTips([
  { n: 13, for: "taggers", title: "The tile map", text: "While you annotate, the tile map in the Analysis Tasks shows each tile as done, begun or not started; click a tile to go there.", needs: ["areas"], demo: "areas" },
]);
