// The drawings in one of a study's pictures of its looks (req/setup/settings/looks), one nested <svg> a drawing, each
// ready to stand on the page and take its colours: read by the list a study's drawings are held to (svg_allowed.js), and
// what a picture has beside it, the looks by their names on the page, and the masks, patterns and shadings it names in itself.
import { refused, WHY } from "./plain_data.js";
import { colour, LIST, number, svgElements, svgTree } from "./svg_allowed.js";
/** @import { Drawn, Element as Listed, Holds } from "./svg_allowed.js" */

const NAME = /^[\w-]{1,40}$/, NAMED = /^url\(#([\w-]{1,40})\)$/;
/** @type {Holds} */
const paint = (v) => colour(v) || /^var\(--(?:look-[\w-]{1,60}|gt-ring)\)$/.test(v);
/** @param {...string} words @returns {Holds} */
const only = (...words) => (v) => words.includes(v);
/** @type {Holds} */
const words = (v) => /^[\w ,-]{0,200}$/.test(v);
/** @type {Holds} */
const named = (v) => NAMED.test(v);
/** @type {Record<string, Holds>} */
const MORE = { stroke: paint, fill: (v) => paint(v) || named(v), mask: named, style: (v) => /^stroke-width:var\(--look-[\w-]{1,60}-w\)$/.test(v), class: only("ring"), "font-family": words, "paint-order": only("stroke"),
  "data-control": words, "data-off": words, "data-context": only("") };
const NOT = ["data-id", "data-fixed"], UNITS = only("userSpaceOnUse", "objectBoundingBox");
const inside = [.../** @type {Listed} */ (LIST.g).holds, "defs", "mask"];
/** @param {Record<string, Holds>} attrs @param {readonly string[]} holds @returns {Listed} */
const more = (attrs, holds) => ({ attrs, holds });
const sides = { x: number, y: number, width: number, height: number };
/** @type {Readonly<Record<string, Listed>>} */
const PICTURE = Object.freeze({
  ...Object.fromEntries(Object.entries(LIST).map(([name, l]) => [name, name === "title" ? l
    : { ...l, attrs: Object.fromEntries(Object.entries({ ...l.attrs, ...MORE }).filter(([k]) => !NOT.includes(k))) }])),
  svg: more({ xmlns: only("http://www.w3.org/2000/svg"), viewBox: (v) => v.split(" ").length === 4 && v.split(" ").every(number) }, [...inside, "svg"]),
  defs: more({}, ["mask", "pattern", "linearGradient"]),
  mask: more({ id: (v) => NAME.test(v), maskUnits: UNITS, ...sides }, inside),
  pattern: more({ id: (v) => NAME.test(v), patternUnits: UNITS, ...sides }, inside),
  linearGradient: more({ id: (v) => NAME.test(v), x1: number, y1: number, x2: number, y2: number }, ["stop"]),
  stop: more({ offset: number, "stop-color": colour }, []),
});

// a picture's own name, the same each time it is read
/** @param {string} text */
const nameOf = (text) => { let h = 0x811c9dc5; for (let k = 0; k < text.length; k++) h = Math.imul(h ^ text.charCodeAt(k), 0x01000193); return `picture${(h >>> 0).toString(36)}-`; };
/** @param {string} text the picture file's own @returns {Drawn[]} one a drawing, refused where it holds what a picture may not */
export function pictureTrees(text) {
  const [file, ...others] = svgTree(text.trim(), PICTURE);
  if (file?.name !== "svg" || others.length || !file.children.every((c) => typeof c !== "string" && c.name === "svg")) throw refused(WHY.MALFORMED);
  // what it names is its own, whatever else the page holds of that name
  const own = nameOf(text);
  /** @type {Set<string>} */
  const ids = new Set();
  /** @param {(el: Drawn) => void} fn @param {Drawn} el */
  const each = (fn, el) => { fn(el); for (const c of el.children) if (typeof c !== "string") each(fn, c); };
  each(({ attrs }) => { if (attrs.id === undefined) return; if (ids.has(attrs.id)) throw refused(WHY.MALFORMED); ids.add(attrs.id); attrs.id = own + attrs.id; }, file);
  each(({ attrs }) => {
    for (const k of ["fill", "mask"]) {
      const to = NAMED.exec(attrs[k] ?? "")?.[1];
      if (to === undefined) continue;
      if (!ids.has(to)) throw refused(WHY.MALFORMED);
      attrs[k] = `url(#${own}${to})`;
    }
  }, file);
  return /** @type {Drawn[]} */ (file.children);
}

// none of a picture refused, the page going on without it
/** @param {string} text @returns {SVGSVGElement[]} */
export function drawingsIn(text) {
  let trees;
  try { trees = pictureTrees(text); } catch (e) { console.warn(`a picture of a study's looks is not shown: ${/** @type {Error} */ (e).message}`); return []; }
  return /** @type {SVGSVGElement[]} */ (svgElements(trees, document));
}
