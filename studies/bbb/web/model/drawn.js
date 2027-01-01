// What the BBB Leakage study draws over the image (req/shell/study/sandbox/drawings), as text: each fragment a thin ring at
// its centre and each vessel the tagger added one in the Ring colour, the walk's ring, and a curated ground truth's. A click
// picks the item whose centre is nearest, within reach of its ring, drawn or not; the pointer shows over what is drawn of one.
import { itemsOf, radius } from "./fragments.js";
import { isAdded } from "./gt_actions.js";
/** @import { Looks, Toggles } from "../bbb_shell.js" */
/** @import { Item, Model } from "./gt_actions.js" */
/** @typedef {(name: string, attrs: Record<string, unknown>) => string} Svg */

const thin = { fill: "none", "vector-effect": "non-scaling-stroke" };

// Each item: the tagger's verdict's look, or todo; added by the tagger, or a fragment. Annotating, a fragment decided
// is drawn no longer
/** @param {Svg} svg @param {Model | null} model @param {{ tagging: boolean, toggles: Toggles, looks: Looks }} how @param {string} ring */
export function itemsDrawn(svg, model, { tagging, toggles, looks }, ring) {
  const on = (/** @type {string} */ key) => toggles[key] !== false;
  const width = looks.fragments?.width ?? 1;
  /** @param {Item} c @returns {{ stroke: string, opacity?: number }} */
  function look(c) {
    if (isAdded(c.id)) return !tagging || on("bbb-show-gt-added") ? { stroke: ring, opacity: .85 } : { stroke: "none" };
    const v = "verdict" in c ? c.verdict : undefined;
    if (!on("bbb-show-fragments") || (tagging && (v || !on("bbb-show-gt-cands")))) return { stroke: "none" };
    if (v === "no") return { stroke: looks.rejected?.colour ?? "none", opacity: .5 };
    return { stroke: looks.fragments?.colour ?? "none", opacity: tagging ? .7 : .6 };
  }
  return itemsOf(model).map((c) => {
    const { stroke, opacity } = look(c);
    return { id: c.id, svg: svg("circle", { "data-id": c.id, cx: c.x, cy: c.y, r: radius(c), ...thin, stroke, "stroke-width": width, "stroke-opacity": opacity, "data-near": `${c.x} ${c.y} ${radius(c)} 4`, cursor: "pointer" }) };
  });
}

/** @param {Svg} svg @param {Item} c @param {{ zoom: number, tagging: boolean, looks: Looks, hinted: boolean }} how @param {string} ring */
export const ringDrawn = (svg, c, { zoom, tagging, looks, hinted }, ring) => svg("circle", {
  cx: c.x, cy: c.y, r: radius(c) + 4 / zoom, ...thin, stroke: tagging ? ring : looks.selection?.colour ?? "none",
  "stroke-width": tagging ? 2 : looks.selection?.width ?? 1, "stroke-dasharray": tagging && hinted ? "4 3" : null, "pointer-events": "none",
});

/** @param {Svg} svg @param {readonly Item[]} vessels @param {string} ring */
export const truthDrawn = (svg, vessels, ring) => vessels.map((c) => svg("circle", { cx: c.x, cy: c.y, r: radius(c), ...thin, stroke: ring, "stroke-width": 1.5, "pointer-events": "none" })).join("");
