// What a study's 2D drawing may hold (req/shell/study/sandbox/drawings/svg): shapes, paths, words and groups, each with
// the attributes named here at values of their form, and nothing else. A drawing comes as text and is never handed to a
// parser of the browser's, which may fetch what it names or make more of it than is written: it is read here, strictly, as a
// tree of plain data, and new elements are made from that. Anything not on the list, or not written whole, has
// the drawing refused.
import { refused, WHY } from "./plain_data.js";

// the most one drawing may hold, and the longest id
const LENGTH = 5e6, ELEMENTS = 50000, DEEP = 40, ID = 200;
// a number no greater than this either way: past it a browser draws nothing that is seen
const GREATEST = 1e9;

/** @typedef {{ name: string, attrs: Record<string, string>, children: (Drawn | string)[] }} Drawn an element, as it was sent */
/** @typedef {(v: string) => boolean} Holds whether a value is of a form */

const NUMBER = /^[-+]?(?:\d+(?:\.\d*)?|\.\d+)(?:[eE][-+]?\d+)?$/;
/** @type {Holds} */
export const number = (v) => NUMBER.test(v) && Math.abs(Number(v)) <= GREATEST;
/** @type {Holds} */
const numbers = (v) => v.trim() === "" || v.trim().split(/\s*,\s*|\s+/).every(number);
/** @param {string[]} words @returns {Holds} */
const oneOf = (...words) => (v) => words.includes(v);
// a path's letters, and the numbers after each, which may run together
const STEPS = /^[MmLlHhVvCcSsQqTtAaZz\d\s.,eE+-]*$/;
const COLOUR = /^(?:#(?:[\da-fA-F]{3,4}|[\da-fA-F]{6}|[\da-fA-F]{8})|[a-zA-Z]{3,24}|(?:rgb|hsl)a?\([\d\s.,%/+-]{1,80}(?:deg[\d\s.,%/+-]{1,80})?\))$/;
/** @type {Holds} */
export const colour = (v) => COLOUR.test(v);
const TURN = /(?:\s*,)?\s*(?:matrix|translate|scale|rotate|skewX|skewY)\s*\(([^()]*)\)/y;
/** @type {Holds} */
const transform = (v) => {
  TURN.lastIndex = 0;
  for (let at = 0; at < v.trimEnd().length; at = TURN.lastIndex) { const m = TURN.exec(v); if (!m || !m[1].trim() || !numbers(m[1])) return false; }
  return v.trim() !== "";
};
/** @type {Holds} */
const point = (v) => { const at = v.split(" "); return at.length === 2 && at.every(number); };
/** @type {Holds} */
const id = (v) => { if (v.length > ID) throw refused(WHY.LONG); return v !== ""; };

/** @param {string} names @param {Holds} holds @returns {Record<string, Holds>} */
const each = (names, holds) => Object.fromEntries(names.split(" ").map((name) => [name, holds]));
/** @type {Readonly<Record<string, Holds>>} */
const COMMON = {
  transform, fill: colour, stroke: colour, "stroke-width": number, "stroke-dasharray": (v) => v === "none" || (v.trim() !== "" && numbers(v)),
  "stroke-linecap": oneOf("butt", "round", "square"), "stroke-linejoin": oneOf("miter", "round", "bevel"), ...each("opacity fill-opacity stroke-opacity font-size", number),
  "text-anchor": oneOf("start", "middle", "end"), "dominant-baseline": oneOf("auto", "middle", "central", "hanging", "alphabetic", "mathematical", "ideographic", "text-before-edge", "text-after-edge"),
  "pointer-events": oneOf("none", "all", "auto", "fill", "stroke", "painted", "visible", "visibleFill", "visibleStroke", "visiblePainted"),
  "vector-effect": oneOf("none", "non-scaling-stroke"), "data-id": id, cursor: oneOf("pointer"),
  // a point of the image, how far around it the element is met there, and at least how far past that
  "data-near": (v) => numbers(v) && v.trim().split(/\s*,\s*|\s+/).length === 4,
};
/** @type {readonly string[]} */
const SHAPES = ["path", "circle", "ellipse", "line", "polyline", "polygon", "rect"];
/** @typedef {{ attrs: Readonly<Record<string, Holds>>, holds: readonly string[], words?: boolean }} Element holds: what may stand in it; words: whether words may */
/** @param {Record<string, Holds>} own @returns {Element} */
const shape = (own) => ({ attrs: { ...COMMON, ...own }, holds: ["title"] });
/** @type {Readonly<Record<string, Element>>} */
export const LIST = Object.freeze({
  g: { attrs: { ...COMMON, "data-fixed": point }, holds: ["g", ...SHAPES, "text", "title"] },
  path: shape({ d: (v) => STEPS.test(v) }), circle: shape(each("cx cy r", number)), ellipse: shape(each("cx cy rx ry", number)), line: shape(each("x1 y1 x2 y2", number)),
  polyline: shape({ points: numbers }), polygon: shape({ points: numbers }), rect: shape(each("x y width height rx ry", number)),
  text: { attrs: { ...COMMON, ...each("x y dx dy", number) }, holds: ["tspan", "title"], words: true }, tspan: { attrs: { ...COMMON, ...each("x y dx dy", number) }, holds: ["tspan", "title"], words: true },
  title: { attrs: {}, holds: [], words: true },
});

/** @type {Readonly<Record<string, string>>} */
const WORDS = { "&amp;": "&", "&lt;": "<", "&gt;": ">", "&quot;": '"', "&apos;": "'" };
/** @param {string} text */
const words = (text) => text.replace(/&(?:[a-z]+;)?/g, (e) => { if (!Object.hasOwn(WORDS, e)) throw refused(WHY.MALFORMED); return WORDS[e]; });
// no character that a page would not hold, nor half of one
const UNFIT = /[\0-\x08\x0b\x0c\x0e-\x1f\x7f\ufffe\uffff]|\p{Surrogate}/u;
const NAME = /[a-zA-Z][a-zA-Z\d-]*/y, ATTRIBUTE = /[ \t\r\n]+([a-zA-Z][a-zA-Z\d-]*)[ \t\r\n]*=[ \t\r\n]*(?:"([^"<]*)"|'([^'<]*)')/y, OPENED = /[ \t\r\n]*(\/?)>/y;

// the elements a drawing's text holds, refused where it holds anything but the list's
/** @param {unknown} text @param {Readonly<Record<string, Element>>} [list] @returns {Drawn[]} */
export function svgTree(text, list = LIST) {
  const no = () => refused(WHY.MALFORMED);
  if (typeof text !== "string") throw no();
  if (text.length > LENGTH) throw refused(WHY.LONG);
  if (UNFIT.test(text)) throw no();
  /** @type {Drawn[]} */
  const all = [];
  /** @type {{ el: Drawn, fixed: boolean }[]} what is open, outermost first */
  const open = [];
  /** @type {Set<string>} */
  const ids = new Set();
  let at = 0, elements = 0;
  /** @param {RegExp} what */
  const take = (what) => { what.lastIndex = at; const m = what.exec(text); if (m) at = what.lastIndex; return m; };
  /** @param {string} run what stands between two tags */
  const said = (run) => {
    const { el } = open.at(-1) ?? {};
    if (run.includes(">")) throw no();
    if (el && list[el.name].words) { if (run) el.children.push(words(run)); } else if (/[^ \t\r\n]/.test(run)) throw no();
  };
  while (at < text.length) {
    const tag = text.indexOf("<", at);
    said(text.slice(at, tag < 0 ? text.length : tag));
    if (tag < 0) break;
    at = tag + 1;
    const closes = text[at] === "/";
    if (closes) at++;
    const name = take(NAME)?.[0] ?? "";
    if (!Object.hasOwn(list, name)) throw no();
    if (closes) {
      if (open.pop()?.el.name !== name || take(OPENED)?.[1] !== "") throw no();
      continue;
    }
    const parent = open.at(-1), { attrs: may } = list[name];
    if (parent ? !list[parent.el.name].holds.includes(name) : name === "tspan") throw no();
    if (++elements > ELEMENTS) throw refused(WHY.LONG);
    /** @type {Drawn} */
    const el = { name, attrs: {}, children: [] };
    for (let a = take(ATTRIBUTE); a; a = take(ATTRIBUTE)) {
      const [, key, double, single] = a, value = words(double ?? single);
      if (!Object.hasOwn(may, key) || Object.hasOwn(el.attrs, key) || !may[key](value)) throw no();
      el.attrs[key] = value;
    }
    const own = el.attrs["data-id"], fixed = "data-fixed" in el.attrs;
    if (own !== undefined) { if (ids.has(own)) throw no(); ids.add(own); }
    // a point kept to its size is placed by the page alone, and only once
    if (fixed && (parent?.fixed || "transform" in el.attrs)) throw no();
    (parent?.el.children ?? all).push(el);
    const ends = take(OPENED);
    if (!ends) throw no();
    if (ends[1]) continue;
    if (open.length >= DEEP) throw refused(WHY.LONG);
    open.push({ el, fixed: fixed || !!parent?.fixed });
  }
  if (open.length) throw no();
  return all;
}

// new elements of such a tree, in that document
/** @param {readonly Drawn[]} tree @param {Pick<Document, "createElementNS">} doc @returns {SVGElement[]} */
export const svgElements = (tree, doc) => tree.map(({ name, attrs, children }) => {
  const el = /** @type {SVGElement} */ (doc.createElementNS("http://www.w3.org/2000/svg", name));
  for (const [key, value] of Object.entries(attrs)) el.setAttribute(key, value);
  el.append(...children.map((c) => (typeof c === "string" ? c : svgElements([c], doc)[0])));
  return el;
});
