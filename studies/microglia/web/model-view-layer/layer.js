// The Microglia Finder's model view layer (req/shell/study/parts): each cell a thin ring at its soma over the image,
// numbered by its place in the model and drawn alone as it enters, changes or leaves; the walk's cell ringed; the Model
// menu's look of these; a click on a cell; and a curated ground truth's cells.
import * as G from "../model/gt_actions.js";
import { radius, cell, cellAt, cellsOf } from "../model/cells.js";
// the panels and stylesheet this part adds to the page, files beside it (req/shell/study/parts)
export const style = "layer.css";
// the viewers it draws on (req/shell/study/viewer-choice)
export const on2d = true;
export const on3d = false;

// the Model menu's rows (study.json's modelMenu), each the class the overlay takes while it is off
const SHOW = { "mg-show-cells": "no-cells", "mg-show-rejected": "no-rejected", "mg-show-nums": "no-nums", "mg-show-gt-cands": "no-gt-cands", "mg-show-gt-added": "no-gt-added", "show-gt-frame": "no-gt-frame" };

export function mount(shell) {
  const { $ } = shell, st = shell.state, el = shell.svg, w = shell.watched;
  const drawing = () => shell.viewer.layer("mg", "model");

  // a cell's state as the overlay styles it: the tagger's verdict, or todo; added by the tagger, or the finder's
  const kind = (c) => ["cell", G.isAdded(c.id) ? "added" : "found", c.verdict === "yes" ? "yes" : c.verdict === "no" ? "no" : "todo"].join(" ");
  // a cell's ring and its number, the number its place in the model
  const make = (c) => {
    const g = el("g", { class: kind(c), "data-cell": c.id }), ring = el("circle", { cx: c.x, cy: c.y, r: radius(c) }), t = el("text", { x: c.x + radius(c) + 1, y: c.y - radius(c) });
    g.append(ring, t);
    return { g, ring, t, n: 0 };
  };
  const number = (d, n) => { if (d.n !== n) { d.t.textContent = n; d.n = n; } };

  // the cells shown, each its group; a layer the viewer made anew (another image) is drawn whole
  const drawn = new Map();
  let into = null, entering = [];
  w.watchEach("cells", (s) => cellsOf(s.shown), (c) => c.id, {
    enter: (c, i) => entering.push([c, i]),
    update: (c, was) => {
      const d = drawn.get(c.id);
      if (!d) return;
      if (kind(c) !== kind(was)) d.g.setAttribute("class", kind(c));
      if (c.x !== was.x || c.y !== was.y || radius(c) !== radius(was)) {
        for (const [k, v] of Object.entries({ cx: c.x, cy: c.y, r: radius(c) })) d.ring.setAttribute(k, v);
        d.t.setAttribute("x", c.x + radius(c) + 1); d.t.setAttribute("y", c.y - radius(c));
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
      items.forEach((c, i) => number(drawn.get(c.id), i + 1));
    },
  });

  // the walk's cell, or the one picked, ringed
  let ring = null;
  w.watch("ring", (s) => ({ c: cell(s.shown, s.ui.selected), zoom: s.ui.zoom }), ({ c, zoom }) => {
    if (!c) { ring?.remove(); ring = null; return; }
    const next = el("circle", { class: "mg-ring", cx: c.x, cy: c.y, r: radius(c) + 4 / zoom });
    if (ring?.isConnected) ring.replaceWith(next); else if (into?.isConnected) into.after(next); else drawing().append(next);
    ring = next;
  }, { same: w.shallow });

  // annotating, the overlay takes its look; the Model menu's rows turn each kind of mark on or off
  const applyShow = () => {
    for (const [id, cls] of Object.entries(SHOW)) { const inp = $("#" + id); $("#overlay").classList.toggle(cls, !!inp && !inp.checked); }
  };
  w.watch("look", (s) => s.ui.tagging, (tagging) => { $("#overlay").classList.toggle("mg-gt", tagging); applyShow(); });
  for (const id of Object.keys(SHOW)) $("#" + id)?.addEventListener("input", applyShow, { signal: shell.signal });

  return {
    pickAt: (e) => cellAt(w.get().model, shell.viewer.toImage(e), Math.max(4, 6 / st.zoom))?.id ?? null,
    // out of annotating, a click rings a cell or lets it go; annotating, the tasks pick it (req/shell/ground-truth/selection)
    pick: (id) => w.set({ selected: id && w.get().ui.selected !== id ? id : null }),
    // a curated ground truth's final results (req/shell/ground-truth/view): each cell it holds, ringed and numbered
    showTruth(doc) {
      $("#overlay").querySelector(".mg-truth")?.remove();
      const m = G.load(doc), g = el("g", { class: "mg-truth" });
      m.cells.forEach((c, k) => {
        const t = el("text", { x: c.x + radius(c) + 1, y: c.y - radius(c) });
        t.textContent = k + 1;
        g.append(el("circle", { cx: c.x, cy: c.y, r: radius(c) }), t);
      });
      drawing().append(g);
      const added = m.cells.filter((c) => G.isAdded(c.id)).length;
      return `${m.cells.length} cell${m.cells.length === 1 ? "" : "s"} (${added} added by hand)`;
    },
    dropTruth() { $("#overlay").querySelector(".mg-truth")?.remove(); },
  };
}
