// The NoR Finder's nodes as they are drawn over the image (req/nor/show-menu, req/nor/truth/marks): each an element of its
// own, as text, with a clear shape over it that is what a click or the pointer meets, named by the node's id. While
// viewing, a node has its outlines, its number and its measuring lines; while the study makes ground truth, one waiting
// for a verdict is a thin outline with the cross of its length and width, and one decided keeps only the clear shape.
import * as C from "./nodes.js";
/** @import { Lines, ModelNode, NorModel } from "./gt_actions.js" */
/** @import { AddedNode, FoundNode, Marked, NodeItem, Run } from "./nodes.js" */
/** @typedef {(name: string, attrs?: Readonly<Record<string, unknown>>, inside?: string | readonly string[]) => string} Svg an element as text */
/** @typedef {{ readonly [key: string]: { readonly colour: string | null, readonly width: number | null } }} Looks */
/** @typedef {{ readonly [key: string]: boolean }} Toggles the Model menu's, by the keys of study.json */
/** @typedef {{ readonly tagging: boolean, readonly toggles: Toggles, readonly looks: Looks, readonly um: number | null, readonly run: Run | null }} Shown */
/** @typedef {{ id: string, svg: string }} Item */

const THIN = { "vector-effect": "non-scaling-stroke" };

/** @param {Svg} svg @param {(words: unknown) => string} said */
export function nodesDrawn(svg, said) {
  /** @type {WeakMap<NodeItem, { of: unknown, shown: Shown, n: number, item: Item | null }>} */
  const kept = new WeakMap();

  /** @param {Lines} L @param {Shown} shown */
  const lines = (L, { tagging, looks }) => /** @type {(keyof Lines)[]} */ (tagging ? ["length", "width"] : ["length", "width", "red"]).map((k) => {
    const [[x1, y1], [x2, y2]] = L[k];
    return svg("line", { x1, y1, x2, y2, stroke: looks.lines.colour, "stroke-width": k === "red" ? 2 : 1, ...THIN });
  });
  // the clear shape, with what the pointer over it is told
  /** @param {NodeItem} c @param {NorModel | null} m @param {Shown} shown @param {string} name @param {Readonly<Record<string, unknown>>} at */
  function hit(c, m, { um, run }, name, at) {
    const words = [`${C.nameOf(run, c)} ${c.added ? "added by you, " : ""}${C.result(m, c.i) === null ? "finalist" : C.BY_YOU}`,
      ...(c.m ? C.measures(m, c, um).slice(0, 3).map(([l, v]) => `${l}: ${C.fmt(v)}`) : [])];
    return svg(name, { "data-id": c.id, ...at, fill: "transparent", "pointer-events": "all" }, svg("title", {}, said(words.join("\n"))));
  }
  /** @param {NodeItem} c @param {readonly (string | false)[]} parts @returns {Item} */
  const item = (c, parts) => { const id = `node:${c.id}`; return { id, svg: svg("g", { "data-id": id, "pointer-events": "none" }, /** @type {string[]} */ (parts.filter(Boolean))) }; };

  /** @param {FoundNode} c @param {NorModel | null} m @param {Shown} shown @returns {Item | null} */
  function found(c, m, shown) {
    const { tagging, toggles, looks, run } = shown, v = C.verdictOf(m, c), pass = v !== "out", waiting = tagging && !v;
    if (tagging ? waiting && !toggles["show-gt-pass"] : !toggles[pass ? "show-pass" : "show-fails"]) return null;
    const [x, y, x1, y1] = c.bb, look = looks[pass ? "finalists" : "rejected"], L = C.linesOf(m, c);
    const outline = (/** @type {number} */ val, /** @type {Readonly<Record<string, unknown>>} */ as) => { const d = C.outline(c, c.blk, val); return d && svg("path", { d, fill: "none", ...as, ...THIN }); };
    return item(c, [
      ...(waiting ? [outline(2, { stroke: looks.waiting.colour, "stroke-width": 1, "stroke-opacity": 0.8 })] : []),
      ...(tagging ? [] : [1, 2].map((val) => outline(val, { stroke: look.colour, "stroke-width": look.width, ...(v ? { "stroke-dasharray": "2 1" } : { "stroke-opacity": val === 1 ? 0.45 : 0.6 }) }))),
      ...(L && (waiting || (!tagging && pass && toggles["show-lines"])) ? lines(L, shown) : []),
      !tagging && toggles["show-nums"] && svg("text", { x: x1 + 0.5, y, fill: look.colour }, said(C.numOf(run, c))),
      hit(c, m, shown, "rect", { x, y, width: x1 - x, height: y1 - y }),
    ]);
  }
  /** @param {AddedNode} c @param {NorModel | null} m @param {Shown} shown @returns {Item | null} */
  function added(c, m, shown) {
    const { tagging, toggles, looks, run } = shown, waiting = !c.verdict, r = C.radiusOf(c), colour = looks.added.colour, at = { cx: c.cx, cy: c.cy, r };
    if (tagging && !toggles["show-gt-added"]) return null;
    return item(c, [
      waiting && svg("circle", { ...at, fill: "none", stroke: colour, "stroke-width": 1.5, "stroke-dasharray": "4 3", opacity: 0.8, ...THIN }),
      ...((tagging ? waiting : toggles["show-lines"]) ? lines(c.lines, shown) : []),
      !tagging && svg("text", { x: c.cx + r + 1, y: c.cy - r, fill: colour }, said(C.numOf(run, c))),
      hit(c, m, shown, "circle", at),
    ]);
  }

  let was = /** @type {Shown | null} */ (null);
  // the run's nodes, then those added over them; a node whose model, number and look are as they were is the element it was
  /** @param {NorModel | null} m @param {Shown} now @returns {Item[]} */
  return (m, now) => {
    const last = was, shown = last && /** @type {(keyof Shown)[]} */ (Object.keys(now)).every((k) => last[k] === now[k]) ? last : now;
    was = shown;
    /** @type {<T extends NodeItem>(c: T, of: ModelNode | T | null, draw: (c: T, m: NorModel | null, shown: Shown) => Item | null) => Item | null} */
    const drawn = (c, of, draw) => {
      const had = kept.get(c), n = C.numOf(shown.run, c);
      if (had && had.of === of && had.shown === shown && had.n === n) return had.item;
      const item = draw(c, m, shown);
      kept.set(c, { of, shown, n, item });
      return item;
    };
    return [...(shown.run?.order ?? []).map((c) => drawn(c, C.modelNode(m, c.i), found)), ...C.addedNodes(m).map((c) => drawn(c, c, added))].filter((i) => i !== null);
  };
}

// the ring round the selected node, clear of its markings: thin while viewing, and round the walk's own while annotating
/** @param {NodeItem} c @param {boolean} tagging @param {Looks} looks @param {number} zoom @param {Svg} svg */
export function ringDrawn(c, tagging, { selection, current }, zoom, svg) {
  const [x, y, x1, y1] = c.bb;
  return svg("circle", { "data-id": c.id, cx: (x + x1) / 2, cy: (y + y1) / 2, r: Math.hypot(x1 - x, y1 - y) / 2 + 4 / zoom, fill: "none", "pointer-events": "none",
    ...(tagging ? { stroke: current.colour, "stroke-width": 2 } : { stroke: selection.colour, "stroke-width": selection.width, "stroke-opacity": 0.9 }), ...THIN });
}

// a curated ground truth's NoRs (req/shell/ground-truth/view), ringed and numbered in the colour of the NoRs added
/** @param {readonly Marked[]} nors @param {Looks} looks @param {Svg} svg @param {(words: unknown) => string} said */
export const markedDrawn = (nors, { added: { colour } }, svg, said) => nors.map(({ id, x, y, r }) => [x, y, r || C.MISSING_RADIUS, id ?? ""]).map(([cx, cy, r, id]) =>
  svg("circle", { cx, cy, r, fill: "none", stroke: colour, "stroke-width": 1.5, ...THIN }) + svg("text", { x: +cx + +r + 1, y: +cy - +r, fill: colour, "font-size": 11 }, said(id))).join("");
