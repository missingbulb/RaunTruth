// TestStudy's model view layer: its two groups, the counted pixels of this visit's Count and a ring per mark, each mark
// drawn alone as it enters, moves or leaves, those of a model shown read-only too; a click on a mark selects it; and the curated ground truth's final
// result, the count.
import { markAt } from "../model/marks.js";
// the viewers it draws on (req/shell/study/viewer-choice)
export const on2d = true;
export const on3d = false;
const NONE = [];
export function mount(shell) {
  const $ = shell.$, w = shell.watched, NS = "http://www.w3.org/2000/svg", RING = "#ffd400";
  const groups = () => {
    const g = shell.viewer.layer("fx", "model");
    let masks = g.querySelector("#fx-masks"), marks = g.querySelector("#fx-marks");
    if (!masks) { masks = document.createElementNS(NS, "g"); masks.id = "fx-masks"; marks = document.createElementNS(NS, "g"); marks.id = "fx-marks"; g.append(masks, marks); }
    return { masks, marks };
  };
  const circle = (m) => {
    const c = document.createElementNS(NS, "circle");
    c.setAttribute("cx", m.x); c.setAttribute("cy", m.y); c.setAttribute("r", 3);
    c.setAttribute("fill", "none"); c.setAttribute("stroke", RING); c.setAttribute("stroke-width", 1);
    c.dataset.mark = m.id;
    return c;
  };

  // the marks shown, each its circle; a group the viewer made anew (another image) is drawn whole
  const drawn = new Map();
  let into = null, entering = [];
  w.watchEach("marks", (s) => s.shown?.marks ?? s.study.truth?.marks ?? NONE, (k) => k.id, {
    enter: (k, i) => entering.push([k, i]),
    update: (k) => { const c = drawn.get(k.id); if (c) { c.setAttribute("cx", k.x); c.setAttribute("cy", k.y); } },
    exit: (k) => { drawn.get(k.id)?.remove(); drawn.delete(k.id); },
    done: (items) => {
      if (!into?.isConnected && !items.length) { into = null; drawn.clear(); entering = []; return; }
      const g = into?.isConnected ? into : groups().marks;
      if (g !== into) {
        into = g; drawn.clear();
        g.replaceChildren(...items.map((k) => { const c = circle(k); drawn.set(k.id, c); return c; }));
      } else for (const [k, i] of entering) { const c = circle(k); drawn.set(k.id, c); g.insertBefore(c, g.children[i] ?? null); }
      entering = [];
    },
  });

  w.watch("counted", (s) => s.study.counted, (counted) => {
    const { W } = shell.state;
    if (!counted) return shell.$("#fx-masks")?.replaceChildren();
    let d = "";
    for (let i = 0; i < counted.bytes.length; i++) if (counted.bytes[i]) d += `M${i % W} ${Math.floor(i / W)}h1v1h-1z`;
    const p = document.createElementNS(NS, "path");
    p.setAttribute("d", d); p.setAttribute("fill", "rgba(255, 0, 200, 0.4)"); p.id = "fx-mask";
    groups().masks.replaceChildren(p);
  });

  return {
    pickAt: (e) => markAt(w.get().model, shell.viewer.toImage(e), Math.max(4, 6 / shell.state.zoom))?.id ?? null,
    // out of annotating, what a click picks; annotating, the tasks pick it (req/shell/ground-truth/selection)
    pick: (id) => w.set({ selected: id }),
    // the curated ground truth's final result: the count, and no task
    showTruth(doc) {
      w.set({ truth: doc });
      const c = doc.labels?.[0];
      $("#fx-result").textContent = c ? `Ground truth: ${c.count} pixels above ${c.threshold}` : "Ground truth: nothing counted";
      return c ? `${c.count} pixels counted` : "nothing counted";
    },
    // what showTruth drew let go, as the model shown read-only is taken into edit mode
    dropTruth() { w.set({ truth: null }); $("#fx-result").textContent = "Nothing counted yet."; },
  };
}
