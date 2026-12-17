// The BBB Leakage study's model edit layer (req/shell/study/parts, req/bbb/truth/add): while annotating, a vessel the
// algorithm missed added where the tagger clicks in the walk's area, a click and not a drag, on no item.
import { added, itemAt, fieldOf, inArea } from "../model/fragments.js";
/** @import { PartHooks } from "../../../../web/study/study_contract.js" */
/** @import { BbbPartShell } from "../bbb.js" */
// the viewers it draws on (req/shell/study/viewer-choice)
export const on2d = true;
export const on3d = false;

/** @param {BbbPartShell} shell @returns {PartHooks["model-edit-layer"]} */
export function mount(shell) {
  const { $ } = shell, st = shell.state, w = shell.watched;
  const tagging = () => shell.makesTruth && shell.tasks.tagging();
  const field = w.memo(/** @param {number | null} n @param {import("../../../../web/study/study_contract.js").PageImage | null} image */ (n, image) => fieldOf(shell.tasks.areas, n, image));

  /** @type {{x: number, y: number, id: number} | null} */
  let press = null;
  /** @type {HTMLElement} */ ($("#scroller")).addEventListener("pointerdown", (e) => {
    if (e.button !== 0) return;
    press = tagging() && !itemAt(w.get().model, shell.viewer.toImage(e), Math.max(4, 6 / st.zoom)) ? { x: e.clientX, y: e.clientY, id: e.pointerId } : null;
  }, { signal: shell.signal });
  /** @type {HTMLElement} */ ($("#scroller")).addEventListener("pointerup", (e) => {
    const p = press; press = null;
    if (!p || p.id !== e.pointerId || Math.hypot(e.clientX - p.x, e.clientY - p.y) > 4 || !tagging()) return;
    const [x, y] = shell.viewer.toImage(e), s = w.get();
    if (!s.model || !inArea(field(s.ui.areas, s.page.image), s.ui.area, x, y)) return;
    shell.gt.act(added(s.model, x, y));
  }, { signal: shell.signal });

  return {};
}
