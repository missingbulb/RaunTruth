// The Microglia Finder's model view layer (req/shell/study/parts): each cell a thin ring at its soma over the image, the
// walk's cell ringed, the Model menu's look of these, a click on a cell, and a curated ground truth's cells.
import * as G from "../ground-truth-tasks/gt_actions.js";
// the panels and stylesheet this part adds to the page, files beside it (req/shell/study/parts)
export const style = "layer.css";
// the viewers it draws on (req/shell/study/viewer-choice)
export const on2d = true;
export const on3d = false;

// the Model menu's rows (study.json's modelMenu), each the class the overlay takes while it is off
const SHOW = { "mg-show-cells": "no-cells", "mg-show-rejected": "no-rejected", "mg-show-nums": "no-nums", "mg-show-gt-cands": "no-gt-cands", "mg-show-gt-added": "no-gt-added", "show-gt-frame": "no-gt-frame" };

export function mount(shell, mg) {
  const { $ } = shell, st = shell.state, el = shell.svg;
  const drawing = () => shell.viewer.layer("mg", "model");
  const truth = () => shell.makesTruth;

  // a cell's state as the overlay styles it: the tagger's verdict, or todo; added by the tagger, or the finder's
  const kind = (c) => [G.isAdded(c.id) ? "added" : "found", c.verdict === "yes" ? "yes" : c.verdict === "no" ? "no" : "todo"].join(" ");
  function draw(m) {
    const svg = drawing();
    $("#overlay").classList.toggle("mg-gt", truth());
    const g = el("g", { class: "mg-cells" });
    (m?.cells ?? []).forEach((c, k) => {
      const one = el("g", { class: "cell " + kind(c), "data-cell": c.id });
      one.append(el("circle", { cx: c.x, cy: c.y, r: mg.radius(c) }));
      const t = el("text", { x: c.x + mg.radius(c) + 1, y: c.y - mg.radius(c) });
      t.textContent = k + 1;
      one.append(t);
      g.append(one);
    });
    const ring = mg.cell(mg.sel, m);
    const marks = ring && (truth() ? mg.tagging() : true) ? [el("circle", { class: "mg-ring", cx: ring.x, cy: ring.y, r: mg.radius(ring) + 4 / st.zoom })] : [];
    svg.replaceChildren(g, ...marks);
    applyShow();
  }
  mg.draws.push((m) => draw(m));

  function applyShow() {
    for (const [id, cls] of Object.entries(SHOW)) { const inp = $("#" + id); $("#overlay").classList.toggle(cls, !!inp && !inp.checked); }
  }
  for (const id of Object.keys(SHOW)) { const inp = $("#" + id); if (inp && id !== "show-gt-frame") inp.addEventListener("input", applyShow, { signal: shell.signal }); }
  $("#show-gt-frame")?.addEventListener("input", applyShow, { signal: shell.signal });

  return {
    pickAt: (e) => mg.cellAt(e)?.id ?? null,
    // out of annotating, a click rings a cell or lets it go; annotating, the tasks pick it (req/shell/ground-truth/selection)
    pick: (id) => { mg.sel = id && mg.sel !== id ? id : null; mg.redraw(); },
    zoomed: () => mg.redraw(),
    // a curated ground truth's final results (req/shell/ground-truth/view): each cell it holds, ringed and numbered
    showTruth(doc) {
      $("#overlay").querySelector(".mg-truth")?.remove();
      const m = G.load(doc), g = el("g", { class: "mg-truth" });
      m.cells.forEach((c, k) => {
        const t = el("text", { x: c.x + mg.radius(c) + 1, y: c.y - mg.radius(c) });
        t.textContent = k + 1;
        g.append(el("circle", { cx: c.x, cy: c.y, r: mg.radius(c) }), t);
      });
      drawing().append(g);
      const added = m.cells.filter((c) => G.isAdded(c.id)).length;
      return `${m.cells.length} cell${m.cells.length === 1 ? "" : "s"} (${added} added by hand)`;
    },
    dropTruth() { $("#overlay").querySelector(".mg-truth")?.remove(); },
  };
}
