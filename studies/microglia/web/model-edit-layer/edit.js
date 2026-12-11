// The Microglia Finder's model edit layer (req/shell/study/parts): a cell the finder missed added where the tagger clicks,
// in the walk's area, a GT action.
import { added, cellAt, fieldOf, inArea } from "../model/cells.js";
// the viewers it draws on (req/shell/study/viewer-choice)
export const on2d = true;
export const on3d = false;

export function mount(shell) {
  const { $ } = shell, st = shell.state, w = shell.watched;
  const tagging = () => shell.makesTruth && shell.tasks.tagging();
  const field = w.memo((n, image) => fieldOf(shell.tasks.areas, n, image));
  // a click, not a drag, on no cell while annotating adds one there
  let press = null;
  $("#scroller").addEventListener("pointerdown", (e) => {
    press = e.button === 0 && tagging() && !cellAt(w.get().model, shell.viewer.toImage(e), Math.max(4, 6 / st.zoom)) ? { x: e.clientX, y: e.clientY, id: e.pointerId } : null;
  }, { signal: shell.signal });
  $("#scroller").addEventListener("pointerup", (e) => {
    const p = press; press = null;
    if (!p || p.id !== e.pointerId || Math.hypot(e.clientX - p.x, e.clientY - p.y) > 4 || !tagging()) return;
    const [x, y] = shell.viewer.toImage(e), s = w.get();
    if (s.model && inArea(field(s.ui.areas, s.page.image), s.ui.area, x, y)) shell.gt.act(added(s.model, x, y));
  }, { signal: shell.signal });
  return {};
}
