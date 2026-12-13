// The Microglia Finder's right-click menu (req/shell/image/menu): while annotating, adding a cell at the point, removing
// the added one under it, the verdicts on the finder's cell under it and its area's check, each the GT action its task
// control makes; the walk stays where it is, unless the verdict or the check is on the walk's own step.
import * as G from "../model/gt_actions.js";
import { added, cellAt, checked, fieldOf, verdict } from "../model/cells.js";
import { areaChecked, moveOn } from "../model/walk.js";
/** @import { MenuItem, PartHooks } from "../../../../web/study/study_contract.js" */
/** @import { Model, Cell, Verdict } from "../model/gt_actions.js" */
/** @import { MgPartShell } from "../microglia.js" */

/** @param {MgPartShell} shell @returns {PartHooks["context-menu"]} */
export function mount(shell) {
  const st = shell.state, w = shell.watched;
  const field = w.memo(/** @param {number | null} n @param {import("../../../../web/study/study_contract.js").PageImage | null} image */ (n, image) => fieldOf(shell.tasks.areas, n, image));
  // what the menu does is read as it opens, and the walk moved on from the model the action made
  const moveOnFrom = /** @param {string} key */ (key) => { const s = w.get(); if (s.ui.task === key) w.set(moveOn(s.model, field(s.ui.areas, s.page.image), s.ui, s.study)); };
  /** @param {Model} m @param {Cell} c @returns {MenuItem[]} */
  function verdicts(m, c) {
    const say = /** @param {Verdict | null} v */ (v) => () => { shell.gt.act(verdict(c.id, v)); if (v) moveOnFrom("c:" + c.id); };
    const n = `#${m.cells.indexOf(c) + 1}`;
    if (G.isAdded(c.id)) return [{ label: `Remove added cell ${n}`, run: say("no") }];
    return [...(c.verdict === "yes" ? [] : [{ label: `Approve ${n}`, run: say("yes") }]),
      ...(c.verdict === "no" ? [] : [{ label: `Reject ${n}`, run: say("no") }]),
      ...(c.verdict ? [{ label: `Undecide ${n}`, run: say(null) }] : [])];
  }
  return {
    menuAt(e) {
      if (!st.img || !(shell.makesTruth && shell.tasks.tagging())) return [];
      const [x, y] = shell.viewer.toImage(e);
      if (x < 0 || y < 0 || x > st.W || y > st.H) return [];
      const s = w.get(), m = s.model, f = field(s.ui.areas, s.page.image), c = cellAt(m, [x, y], Math.max(4, 6 / st.zoom)), a = f?.areaOf({ x, y });
      return [...(c ? verdicts(/** @type {Model} */ (m), c) : [{ label: "Add a cell here", run: () => { const now = w.get().model; if (now) shell.gt.act(added(now, x, y)); } }]),
        ...(m && f && !areaChecked(m, f, /** @type {number} */ (a)) ? [{ label: "No missed microglia here", run: () => { shell.gt.act(checked(f, /** @type {number} */ (a))); moveOnFrom("a:" + a); } }] : [])];
    },
  };
}
