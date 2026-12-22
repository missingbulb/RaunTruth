// The Microglia Finder's model view layer (req/shell/study/parts): each cell its outline over the image, the pixels of
// its soma and every process it reaches (a thin ring at its soma where it has none), and its centre point, numbered by its
// place in the model and drawn alone as it enters, changes or leaves; the walk's cell's outline in magenta; the Model
// menu's look of these; a click on a cell; and a curated ground truth's cells.
import * as G from "../model/gt_actions.js";
import { radius, cell, cellAt, cellsOf } from "../model/cells.js";
import { decode } from "../model/masks.js";
import { outlineImage } from "./outline_image.js";
/** @import { PartHooks } from "../../../../web/study/study_contract.js" */
/** @import { Cell } from "../model/gt_actions.js" */
/** @import { MgPartShell } from "../microglia.js" */
/** @typedef {{g: SVGGElement, ring: SVGCircleElement, t: SVGTextElement, n: number, shape: SVGImageElement | null, nucleus: SVGCircleElement}} Drawn */
// the panels and stylesheet this part adds to the page, files beside it (req/shell/study/parts)
export const style = "layer.css";
// the viewers it draws on (req/shell/study/viewer-choice)
export const on2d = true;
export const on3d = false;

// the Model menu's rows (study.json's modelMenu), each the class the overlay takes while it is off
/** @type {Record<string, string>} */
const SHOW = { "mg-show-cells": "no-cells", "mg-show-rejected": "no-rejected", "mg-show-nums": "no-nums", "mg-show-gt-cands": "no-gt-cands", "mg-show-gt-added": "no-gt-added", "show-gt-frame": "no-gt-frame" };

/** @param {MgPartShell} shell @returns {PartHooks<string>["model-view-layer"]} */
export function mount(shell) {
  const { $ } = shell, st = shell.state, el = shell.svg, w = shell.watched;
  const drawing = () => shell.viewer.layer("mg", "model");

  // a cell's state as the overlay styles it: the tagger's verdict, or todo; added by the tagger, or the finder's
  const kind = /** @param {Cell} c */ (c) => ["cell", G.isAdded(c.id) ? "added" : "found", c.verdict === "yes" ? "yes" : c.verdict === "no" ? "no" : "todo", c.mask ? "outlined" : ""].join(" ").trim();
  // an outline's colour, which its image is drawn in: the study's, rejected or added by the tagger in theirs (req/setup/settings/looks)
  const colourOf = /** @param {Cell} c */ (c) => /** @type {string} */ (shell.look(G.isAdded(c.id) ? "added" : c.verdict === "no" ? "rejected" : "outlines").colour);
  const outline = /** @param {Cell} c */ (c) => (c.mask ? outlineImage(el, decode(c.mask), colourOf(c)) : null);
  // a cell's centre point: its nucleus, else its soma's centre
  const centreOf = /** @param {Cell} c @returns {[x: number, y: number]} */ (c) => (c.nucleus ? [c.nucleus[0] + 0.5, c.nucleus[1] + 0.5] : [c.x, c.y]);
  const dot = /** @param {Cell} c */ (c) => { const [cx, cy] = centreOf(c); return el("circle", { class: "mg-centre", cx, cy, r: 1.2 }); };
  // a cell's outline (a ring where it has none), its centre point and its number, the number its place in the model
  /** @param {Cell} c @returns {Drawn} */
  const make = (c) => {
    const g = el("g", { class: kind(c), "data-cell": c.id }), ring = el("circle", { cx: c.x, cy: c.y, r: radius(c) }), t = el("text", { x: c.x + radius(c) + 1, y: c.y - radius(c) });
    const shape = outline(c), n = dot(c);
    g.append(.../** @type {SVGElement[]} */ ([shape, ring, n, t].filter(Boolean)));
    return { g, ring, t, n: 0, shape, nucleus: n };
  };
  const number = /** @param {Drawn} d @param {number} n */ (d, n) => { if (d.n !== n) { d.t.textContent = String(n); d.n = n; } };

  // the cells shown, each its group; a layer the viewer made anew (another image) is drawn whole
  /** @type {Map<string, Drawn>} */
  const drawn = new Map();
  /** @type {SVGGElement | null} */
  let into = null, entering = /** @type {[Cell, number][]} */ ([]);
  w.watchEach("cells", (s) => cellsOf(s.shown), (c) => c.id, {
    enter: (c, i) => entering.push([c, i]),
    update: (c, was) => {
      const d = drawn.get(c.id);
      if (!d) return;
      if (kind(c) !== kind(was)) d.g.setAttribute("class", kind(c));
      if (c.mask !== was.mask || colourOf(c) !== colourOf(was)) {
        const next = outline(c);
        if (d.shape) d.shape.remove();
        if (next) d.g.prepend(next);
        d.shape = next;
      }
      if (c.x !== was.x || c.y !== was.y || c.nucleus !== was.nucleus || radius(c) !== radius(was)) {
        for (const [k, v] of Object.entries({ cx: c.x, cy: c.y, r: radius(c) })) d.ring.setAttribute(k, String(v));
        const [cx, cy] = centreOf(c);
        d.nucleus.setAttribute("cx", String(cx)); d.nucleus.setAttribute("cy", String(cy));
        d.t.setAttribute("x", String(c.x + radius(c) + 1)); d.t.setAttribute("y", String(c.y - radius(c)));
      }
    },
    exit: (c) => { drawn.get(c.id)?.g.remove(); drawn.delete(c.id); },
    done: (items) => {
      if (!into?.isConnected && !items.length) { into = null; drawn.clear(); entering = []; return; }
      if (!into?.isConnected) {
        into = el("g", { class: "mg-cells" }); drawn.clear();
        into.append(...items.map((c) => { const d = make(c); drawn.set(c.id, d); return d.g; }));
        drawing().prepend(into);
      } else for (const [c, i] of entering) { const d = make(c); drawn.set(c.id, d); into.insertBefore(d.g, into.children[i] ?? null); }
      entering = [];
      // a cell's number follows its place, so one taken out renumbers those after it
      items.forEach((c, i) => number(/** @type {Drawn} */ (drawn.get(c.id)), i + 1));
    },
  });

  // the walk's cell, or the one picked: its outline in magenta, else a ring
  /** @type {SVGGElement | SVGCircleElement | null} */
  let ring = null;
  w.watch("ring", (s) => {
    // its place and outline alone: a verdict on the cell leaves its ring as it is
    const c = cell(s.shown, s.ui.selected);
    return { x: c?.x ?? 0, y: c?.y ?? 0, r: c && radius(c), mask: c?.mask, zoom: s.ui.zoom };
  }, ({ x, y, r, mask, zoom }) => {
    if (r == null) { ring?.remove(); ring = null; return; }
    const next = mask ? el("g", { class: "mg-ring mg-ring-outline" }) : el("circle", { class: "mg-ring", cx: x, cy: y, r: r + 4 / zoom });
    if (mask) next.append(/** @type {SVGImageElement} */ (outlineImage(el, decode(mask), shell.ring(), { edge: 1, fill: 0.18 })));
    if (ring?.isConnected) ring.replaceWith(next); else if (into?.isConnected) into.after(next); else drawing().append(next);
    ring = next;
  }, { same: w.shallow });

  // annotating, the overlay takes its look; the Model menu's rows turn each kind of mark on or off
  const applyShow = () => {
    for (const [id, cls] of Object.entries(SHOW)) { const inp = /** @type {HTMLInputElement | null} */ ($("#" + id)); /** @type {Element} */ ($("#overlay")).classList.toggle(cls, !!inp && !inp.checked); }
  };
  w.watch("look", (s) => s.ui.tagging, (tagging) => { /** @type {Element} */ ($("#overlay")).classList.toggle("mg-gt", tagging); applyShow(); });
  for (const id of Object.keys(SHOW)) $("#" + id)?.addEventListener("input", applyShow, { signal: shell.signal });

  return {
    pickAt: (e) => cellAt(w.get().model, shell.viewer.toImage(e), Math.max(4, 6 / st.zoom))?.id ?? null,
    // out of annotating, a click rings a cell or lets it go; annotating, the tasks pick it (req/shell/ground-truth/selection)
    pick: (id) => w.set({ selected: id && w.get().ui.selected !== id ? id : null }),
    // a curated ground truth's final results (req/shell/ground-truth/view): each cell it holds, ringed and numbered
    showTruth(doc) {
      /** @type {Element} */ ($("#overlay")).querySelector(".mg-truth")?.remove();
      const m = G.load(doc), g = el("g", { class: "mg-truth" });
      m.cells.forEach((c, k) => {
        const t = el("text", { x: c.x + radius(c) + 1, y: c.y - radius(c) });
        t.textContent = String(k + 1);
        g.append(c.mask ? /** @type {SVGImageElement} */ (outlineImage(el, decode(c.mask), /** @type {string} */ (shell.look("cells").colour))) : el("circle", { cx: c.x, cy: c.y, r: radius(c) }), dot(c), t);
      });
      drawing().append(g);
      const added = m.cells.filter((c) => G.isAdded(c.id)).length;
      return `${m.cells.length} cell${m.cells.length === 1 ? "" : "s"} (${added} added by hand)`;
    },
    dropTruth() { /** @type {Element} */ ($("#overlay")).querySelector(".mg-truth")?.remove(); },
  };
}
