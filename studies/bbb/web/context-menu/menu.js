// The BBB Leakage study's right-click menu (req/shell/image/menu): while annotating, adding a vessel at the point,
// removing the added one under it, the verdicts on the fragment under it and its area's check, each the GT action its
// task control makes; the walk stays where it is, unless the verdict or the check is on the walk's own step.
import * as G from "../model/gt_actions.js";
import { added, itemAt, checked, fieldOf, verdict } from "../model/fragments.js";
import { areaChecked, moveOn } from "../model/walk.js";
/** @import { MenuItem, PartHooks } from "../../../../web/study/study_contract.js" */
/** @import { Model, Item, Verdict } from "../model/gt_actions.js" */
/** @import { BbbPartShell } from "../bbb.js" */

/** @param {BbbPartShell} shell @returns {PartHooks["context-menu"]} */
export function mount(shell) {
  const st = shell.state, w = shell.watched;
  const field = w.memo(/** @param {number | null} n @param {import("../../../../web/study/study_contract.js").PageImage | null} image */ (n, image) => fieldOf(shell.tasks.areas, n, image));
  const moveOnFrom = /** @param {string} key */ (key) => { const s = w.get(); if (s.ui.task === key) w.set(moveOn(s.model, field(s.ui.areas, s.page.image), s.ui, s.study)); };
  /** @param {Model} m @param {Item} c @returns {MenuItem[]} */
  function verdicts(m, c) {
    const say = /** @param {Verdict | null} v */ (v) => () => { shell.gt.act(verdict(c.id, v)); if (v) moveOnFrom("c:" + c.id); };
    const n = `#${G.numberOf(m, c.id)}`;
    if (G.isAdded(c.id)) return [{ label: `Remove added vessel ${n}`, run: say("no") }];
    const v = /** @type {import("../model/gt_actions.js").Fragment} */ (c).verdict;
    return [...(v === "yes" ? [] : [{ label: `A vessel: ${n}`, run: say("yes") }]),
      ...(v === "no" ? [] : [{ label: `Not a vessel: ${n}`, run: say("no") }]),
      ...(v ? [{ label: `Undecide ${n}`, run: say(null) }] : [])];
  }
  return {
    menuAt(e) {
      if (!st.img || !(shell.makesTruth && shell.tasks.tagging())) return [];
      const [x, y] = shell.viewer.toImage(e);
      if (x < 0 || y < 0 || x > st.W || y > st.H) return [];
      const s = w.get(), m = s.model, f = field(s.ui.areas, s.page.image), c = itemAt(m, [x, y], Math.max(4, 6 / st.zoom)), a = f?.areaOf({ x, y });
      return [...(c ? verdicts(/** @type {Model} */ (m), c) : [{ label: "Add a vessel here", run: () => { const now = w.get().model; if (now) shell.gt.act(added(now, x, y)); } }]),
        ...(m && f && !areaChecked(m, f, /** @type {number} */ (a)) ? [{ label: "No missed vessel here", run: () => { shell.gt.act(checked(f, /** @type {number} */ (a))); moveOnFrom("a:" + a); } }] : [])];
    },
  };
}
