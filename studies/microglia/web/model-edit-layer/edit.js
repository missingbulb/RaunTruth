// The Microglia Finder's model edit layer (req/shell/study/parts): a cell the finder missed added where the tagger clicks,
// in the walk's area, and a cell's verdict, each a GT action; what the tasks and the right-click menu edit with.
import * as G from "../ground-truth-tasks/gt_actions.js";
// the viewers it draws on (req/shell/study/viewer-choice)
export const on2d = true;
export const on3d = false;

export function mount(shell, mg) {
  const { $ } = shell, st = shell.state;
  const r1 = (v) => Math.round(v * 10) / 10;

  // a cell added at (x, y): the tagger's own, approved as it is added
  mg.add = (x, y) => {
    if (!mg.rooted()) return null;
    return shell.gt.act({ type: "add", cell: G.nextAdded(shell.gt.model()), to: [r1(x), r1(y)] });
  };
  // the tagger's word on a cell: "yes", "no" or null to take it back
  mg.decide = (id, v) => shell.gt.act({ type: v === "yes" ? "approve" : v === "no" ? "reject" : "undecide", cell: id });
  // whether (x, y) lies in the walk's area, or on the image where the walk has none
  const inArea = (x, y) => {
    if (x < 0 || y < 0 || x >= st.W || y >= st.H) return false;
    if (mg.area == null) return true;
    const [x0, y0, x1, y1] = mg.areaPixels(mg.area);
    return x >= x0 && x < x1 && y >= y0 && y < y1;
  };
  // a click, not a drag, on no cell while annotating adds one there
  let press = null;
  $("#scroller").addEventListener("pointerdown", (e) => {
    press = e.button === 0 && mg.tagging() && !mg.cellAt(e) ? { x: e.clientX, y: e.clientY, id: e.pointerId } : null;
  }, { signal: shell.signal });
  $("#scroller").addEventListener("pointerup", (e) => {
    const p = press; press = null;
    if (!p || p.id !== e.pointerId || Math.hypot(e.clientX - p.x, e.clientY - p.y) > 4 || !mg.tagging()) return;
    const [x, y] = shell.viewer.toImage(e);
    if (inArea(x, y)) mg.add(x, y);
  }, { signal: shell.signal });
  return {};
}
