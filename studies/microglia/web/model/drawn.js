// The Microglia Finder's cells as they are drawn over the image (req/microglia/truth/marks): their outlines as one picture
// of the image's pixels, a byte each (req/shell/study/sandbox/drawings/mask), and each cell's ring at its soma (where it
// has no outline), centre point and number, as elements of its own, which a click or the pointer meets by distance.
// The walk's cell, or the one picked, is drawn apart, its outline as paths, so that painting it redraws those alone.
import { isAdded } from "./gt_actions.js";
import { radius } from "./cells.js";
import { decode } from "./masks.js";
/** @import { Cell } from "./gt_actions.js" */
/** @import { Mask } from "./gt_actions.js" */
/** @import { Outline } from "./masks.js" */
/** @typedef {(name: string, attrs?: Readonly<Record<string, unknown>>, inside?: string | readonly string[]) => string} Svg an element as text */
/** @typedef {{ readonly [key: string]: { readonly colour: string | null, readonly width: number | null } }} Looks */
/** @typedef {{ readonly [key: string]: boolean }} Toggles the Model menu's, by the keys of study.json */
/** @typedef {{ readonly tagging: boolean, readonly toggles: Toggles, readonly looks: Looks }} Shown */
/** @typedef {{ id: string, svg: string }} Item */

const THIN = { "vector-effect": "non-scaling-stroke" };
// an outline's edge and its inside, how much of the image each covers
const EDGE = 1, FILL = 0.12;

// the element a cell is, by a name of its own, apart from the id the page marks a selection by
/** @param {string} id */
export const elementOf = (id) => "cell:" + id;
/** @param {unknown} element @returns {string | null} */
export const cellOfElement = (element) => (typeof element === "string" && element.startsWith("cell:") ? element.slice(5) : null);

/** @param {Cell} c @returns {[x: number, y: number]} a cell's centre point: its nucleus, else its soma's centre */
export const centreOf = (c) => (c.nucleus ? [c.nucleus[0] + 0.5, c.nucleus[1] + 0.5] : [c.x, c.y]);

// whether a cell is shown at all, by the Model menu's rows
/** @param {Cell} c @param {Shown} shown */
export function visible(c, { tagging, toggles }) {
  const off = (/** @type {string} */ key) => toggles[key] === false;
  if (c.verdict === "no" ? off("mg-show-rejected") : off("mg-show-cells")) return false;
  return !tagging || !off(isAdded(c.id) ? "mg-show-gt-added" : "mg-show-gt-cands");
}

// an outline's colour and how much of its look shows: annotating, a decided cell's fades and a rejected one's goes
/** @param {Cell} c @param {Shown} shown @returns {{ colour: string, alpha: number } | null} */
export function outlineLook(c, { tagging, looks }) {
  const colour = /** @type {string} */ (looks[isAdded(c.id) ? "added" : c.verdict === "no" ? "rejected" : "outlines"].colour);
  if (tagging && !isAdded(c.id) && c.verdict) return c.verdict === "no" ? null : { colour, alpha: 0.4 };
  return { colour, alpha: c.verdict === "no" ? 0.45 : 0.75 };
}

/** @type {WeakMap<Mask, Outline>} */
const open = new WeakMap();
/** @param {Mask} mask @returns {Outline} */
const opened = (mask) => { let o = open.get(mask); if (!o) open.set(mask, (o = decode(mask))); return o; };
// an outline's pixels: f(x, y, edge) for each, edge where one of its four neighbours is not its
/** @param {Outline} o @param {(x: number, y: number, edge: boolean) => void} f */
function pixels(o, f) {
  const on = (/** @type {number} */ x, /** @type {number} */ y) => x >= 0 && y >= 0 && x < o.w && y < o.h && o.on[y * o.w + x] === 1;
  for (let y = 0; y < o.h; y++) for (let x = 0; x < o.w; x++) if (on(x, y)) f(o.x0 + x, o.y0 + y, !on(x - 1, y) || !on(x + 1, y) || !on(x, y - 1) || !on(x, y + 1));
}

// the picture of the outlines of the cells given, a later one over an earlier where they meet, for a W × H image; null
// with none to show
/** @param {readonly { mask: Mask, colour: string, alpha: number }[]} outlines @param {number} W @param {number} H */
export function outlinesMask(outlines, W, H) {
  if (!outlines.length) return null;
  const bytes = new Uint8Array(W * H), /** @type {{ colour: string, alpha: number }[]} */ palette = [], /** @type {Map<string, number>} */ at = new Map();
  const place = (/** @type {string} */ colour, /** @type {number} */ alpha) => {
    const key = `${colour} ${alpha}`;
    if (!at.has(key)) at.set(key, palette.push({ colour, alpha }));
    return /** @type {number} */ (at.get(key));
  };
  for (const { mask, colour, alpha } of outlines) {
    const edge = place(colour, alpha * EDGE), fill = place(colour, alpha * FILL);
    pixels(opened(mask), (x, y, rim) => { if (x >= 0 && y >= 0 && x < W && y < H) bytes[y * W + x] = rim ? edge : fill; });
  }
  return { w: W, h: H, bytes, palette };
}

// an outline as two paths, its edge pixels and its inside, each a square per pixel joined along its row
/** @param {Mask} mask @param {string} colour @param {number} alpha @param {number} fill @param {Svg} svg */
export function outlinePaths(mask, colour, alpha, fill, svg) {
  /** @type {[string[], string[]]} */
  const runs = [[], []];
  let /** @type {{ x: number, y: number, n: number, edge: boolean } | null} */ run = null;
  const end = () => { if (run) runs[run.edge ? 0 : 1].push(`M${run.x} ${run.y}h${run.n}v1h${-run.n}z`); };
  pixels(opened(mask), (x, y, edge) => {
    if (run && run.y === y && run.x + run.n === x && run.edge === edge) run.n++;
    else { end(); run = { x, y, n: 1, edge }; }
  });
  end();
  return runs.map((d, k) => (d.length ? svg("path", { d: d.join(""), fill: colour, "fill-opacity": alpha * (k ? fill : EDGE), "pointer-events": "none" }) : "")).join("");
}

// the thin ring at a soma with no outline, in the look its state gives it, or nothing
/** @param {Cell} c @param {Shown} shown @param {Svg} svg */
function ring(c, { tagging, looks }, svg) {
  const added = isAdded(c.id), v = c.verdict;
  if (c.mask || (tagging && !added && v)) return "";
  const at = { cx: c.x, cy: c.y, r: radius(c), fill: "none", "stroke-width": looks.cells.width, cursor: "pointer", "pointer-events": "visibleStroke", ...THIN };
  if (tagging && added) return svg("circle", { ...at, stroke: looks.added.colour, "stroke-opacity": 0.85 });
  if (v === "no") return svg("circle", { ...at, stroke: looks.rejected.colour, "stroke-dasharray": "3 2", "stroke-opacity": 0.7 });
  return tagging ? svg("circle", { ...at, stroke: looks.waiting.colour, "stroke-opacity": 0.7 }) : svg("circle", { ...at, stroke: looks.cells.colour, "stroke-opacity": 0.85 });
}
// a cell's centre point, its rim black or the one given
/** @param {Cell} c @param {Looks} looks @param {Svg} svg @param {{ stroke: string | null, "stroke-opacity"?: number }} [rim] */
export function centre(c, looks, svg, rim = { stroke: "#000000" }) {
  const [cx, cy] = centreOf(c);
  return svg("circle", { cx, cy, r: 1.2, fill: looks.centre.colour, ...rim, "stroke-width": 0.4, "pointer-events": "none", ...THIN });
}
// annotating, a waiting cell's rim is as faint as its ring, and an added one's in its colour
/** @param {Cell} c @param {Shown} shown */
function rimOf(c, { tagging, looks }) {
  if (tagging && isAdded(c.id)) return { stroke: looks.added.colour };
  return tagging && !c.verdict ? { stroke: looks.waiting.colour, "stroke-opacity": 0.7 } : undefined;
}
// a cell's number, its black rim drawn under it
/** @param {Cell} c @param {number} n @param {string} colour @param {Svg} svg */
export function number(c, n, colour, svg) {
  const at = { x: c.x + radius(c) + 1, y: c.y - radius(c), "font-size": 10, "pointer-events": "none" };
  return svg("text", { ...at, fill: "#000000", stroke: "#000000", "stroke-width": 2 }, String(n)) + svg("text", { ...at, fill: colour }, String(n));
}

// how far past its radius a press is still on a cell, in the image's pixels at least
const REACH = 4;

// each cell, numbered by its place in the model: met by a press and the pointer by how near its soma's centre they are,
// hidden or not, and taking the shell's ring only while it shows a mark (req/shell/study/sandbox/drawings)
/** @param {readonly Cell[]} cells @param {Shown} shown @param {Svg} svg @returns {Item[]} */
export function cellItems(cells, shown, svg) {
  const { tagging, toggles, looks } = shown;
  return cells.map((c, k) => {
    const colour = /** @type {string} */ (looks[c.verdict === "no" ? "rejected" : "cells"].colour), id = elementOf(c.id);
    const inside = !visible(c, shown) ? [] : [ring(c, shown, svg), tagging && c.verdict === "no" ? "" : centre(c, looks, svg, rimOf(c, shown)),
      tagging || toggles["mg-show-nums"] === false ? "" : number(c, k + 1, colour, svg)].filter(Boolean);
    return { id, svg: svg("g", { "data-id": id, "data-near": `${c.x} ${c.y} ${radius(c)} ${REACH}`, fill: inside.length ? "transparent" : null, "pointer-events": "none" }, inside) };
  });
}
