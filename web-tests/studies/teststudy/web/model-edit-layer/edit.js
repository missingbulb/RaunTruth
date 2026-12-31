// TestStudy's model edit layer: a wider ring round the selected mark, and a mark dragged to a new place, a GT action, shown
// as a preview while it moves (req/shell/study/drag-preview).
import { run } from "../model/gt_actions.js";
import { markAt, selectedMark } from "../model/marks.js";
// the viewers it draws on (req/shell/study/viewer-choice)
export const on2d = true;
export const on3d = false;
export function mount(shell) {
  const $ = shell.$, w = shell.watched, NS = "http://www.w3.org/2000/svg", RING = "#ffd400";
  let ring = null;
  w.watch("ring", (s) => selectedMark(s.shown, s.ui.task, s.ui.selected), (m) => {
    if (!m) { ring?.remove(); ring = null; return; }
    const g = ring?.isConnected ? ring.parentNode : shell.viewer.layer("fx-edit", "edit");
    if (ring?.parentNode !== g || ring.dataset.selected !== m.id) {
      ring = document.createElementNS(NS, "circle");
      ring.setAttribute("r", 5); ring.setAttribute("fill", "none"); ring.setAttribute("stroke", RING); ring.setAttribute("stroke-width", 1);
      ring.dataset.selected = m.id;
      g.replaceChildren(ring);
    }
    ring.setAttribute("cx", m.x); ring.setAttribute("cy", m.y);
  });
  $("#scroller").addEventListener("pointerdown", (e) => {
    const base = w.get().model;
    const m = e.button === 0 && shell.tasks.tagging() ? markAt(base, shell.viewer.toImage(e), Math.max(4, 6 / shell.state.zoom)) : null;
    if (!m) return;
    e.preventDefault();
    shell.tasks.picked(m.id);
    shell.drag($("#scroller"), e, {
      move: (ev) => {
        const shown = run(base, { type: "move-mark", mark: m.id, to: shell.viewer.toImage(ev) });
        if (!shown.skip) w.set({ preview: shown });
      },
      drop: async (ev) => {
        const [x, y] = shell.viewer.toImage(ev), to = [Math.round(x), Math.round(y)];
        if ((to[0] !== m.x || to[1] !== m.y) && await shell.gt.act({ type: "move-mark", mark: m.id, to })) return;
        w.set({ preview: null });
      },
      cancel: () => w.set({ preview: null }),
    });
  }, { signal: shell.signal });
  return {};
}
