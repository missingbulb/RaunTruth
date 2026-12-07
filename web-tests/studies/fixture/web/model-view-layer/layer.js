// The fixture's model view layer: its two groups, the counted pixels of this visit's Count and a ring per mark; a click on a
// mark selects it; and the curated ground truth's final result, the count.
// the viewers it draws on (req/shell/study/viewer-choice)
export const on2d = true;
export const on3d = false;
export function mount(shell, fx) {
  const $ = shell.$, NS = "http://www.w3.org/2000/svg", RING = "#ffd400";
  const groups = () => {
    const g = shell.viewer.layer("fx", "model");
    let masks = g.querySelector("#fx-masks"), marks = g.querySelector("#fx-marks");
    if (!masks) { masks = document.createElementNS(NS, "g"); masks.id = "fx-masks"; marks = document.createElementNS(NS, "g"); marks.id = "fx-marks"; g.append(masks, marks); }
    return { masks, marks };
  };
  fx.ring = (m, r = 3) => {
    const c = document.createElementNS(NS, "circle");
    c.setAttribute("cx", m.x); c.setAttribute("cy", m.y); c.setAttribute("r", r);
    c.setAttribute("fill", "none"); c.setAttribute("stroke", RING); c.setAttribute("stroke-width", 1);
    return c;
  };
  const mark = (m) => { const c = fx.ring(m); c.dataset.mark = m.id; return c; };
  fx.drawMarks = (m) => groups().marks.replaceChildren(...(m?.marks ?? []).map(mark));
  const drawMask = () => {
    const { W } = shell.state;
    if (!fx.mask) return groups().masks.replaceChildren();
    let d = "";
    for (let i = 0; i < fx.mask.length; i++) if (fx.mask[i]) d += `M${i % W} ${Math.floor(i / W)}h1v1h-1z`;
    const p = document.createElementNS(NS, "path");
    p.setAttribute("d", d); p.setAttribute("fill", "rgba(255, 0, 200, 0.4)"); p.id = "fx-mask";
    groups().masks.replaceChildren(p);
  };
  fx.draws.push((m) => { drawMask(); fx.drawMarks(m); });
  // the mark a pointer is over, in the image's pixels
  fx.markAt = (e) => {
    const [x, y] = shell.viewer.toImage(e), reach = Math.max(4, 6 / shell.state.zoom);
    let best = null, near = reach;
    for (const k of fx.model()?.marks ?? []) { const d = Math.hypot(k.x - x, k.y - y); if (d <= near) { best = k; near = d; } }
    return best;
  };
  return {
    pickAt: (e) => fx.markAt(e)?.id ?? null,
    // out of annotating, what a click picks; annotating, the tasks pick it (req/shell/ground-truth/selection)
    pick: (id) => fx.select(id),
    // the curated ground truth's final result: the count, and no task
    showTruth(doc) {
      fx.truthDoc = doc;
      const c = doc.labels?.[0];
      $("#fx-result").textContent = c ? `Ground truth: ${c.count} pixels above ${c.threshold}` : "Ground truth: nothing counted";
      return c ? `${c.count} pixels counted` : "nothing counted";
    },
    // what showTruth drew let go, as the model shown read-only is taken into edit mode
    dropTruth() { fx.truthDoc = null; $("#fx-result").textContent = "Nothing counted yet."; },
  };
}
