// The NoR Finder's right-click menu (req/nor/truth/menu): in edit mode alone (req/shell/image/edits), right-clicking the
// image offers to add a NoR there, or to remove the added one under the pointer, and the verdicts on the candidate under
// it and its area's check, each the GT action its card or #area-ok makes, the walk moving on as theirs does.
import * as N from "../model/gt_actions.js";
import * as C from "../model/candidates.js";
import * as W from "../model/walk.js";
/** @import { NorPartShell } from "../nor.js" */
/** @import { Cand } from "../model/candidates.js" */
/** @import { Point } from "../model/gt_actions.js" */
/** @import { Grid } from "../model/walk.js" */
/** @import { MenuItem } from "../../../../web/study/study_contract.js" */

/** @param {NorPartShell} shell @returns {{ menuAt(e: MouseEvent): MenuItem[] }} */
export function mount(shell) {
  const w = shell.watched;
  const walked = () => { const s = w.get(); return { s, m: s.model, run: s.study.run, ...W.walkOf(s, shell.tasks.areas) }; };
  // the walk's next step not done, after the step it is on was done here
  const moveOn = () => { const { s, w: steps, p } = walked(); w.set(W.moveOn(steps, p, s.study)); };

  // a NoR added where the pointer is, with lines as long as the finalists' typical ones, selected, and while annotating
  // the walk's step
  /** @param {number} x @param {number} y */
  function addAt(x, y) {
    const { m, run } = walked();
    if (!m) return;
    const id = N.nextAdded(m), /** @type {(v: number) => number} */ r1 = (v) => Math.round(v * 10) / 10, /** @type {Point} */ to = [r1(x), r1(y)];
    if (!shell.gt.act({ type: "add", cand: id, to, lines: C.typicalLines(C.finalists(m, run)?.passes, ...to) })) return;
    w.set({ selected: id });
    const { s, w: steps, p } = walked();
    if (s.ui.tagging && run) w.set(W.goTo(steps, "c:" + id, {}, p, s.study));
  }
  /** @param {string} id */
  function remove(id) {
    if (w.get().ui.selected === id) w.set({ selected: null });
    shell.gt.act({ type: "delete", cand: id });
  }
  /** @param {Cand | null | undefined} c @returns {MenuItem[]} */
  function verdictsAt(c) {
    if (!c) return [];
    const { m, run } = walked(), v = C.verdictOf(m, c), name = C.nameOf(run, c);
    // a verdict on the walk's own step moves the walk on, as its card does
    /** @param {"approve" | "reject" | null} d */
    const say = (d) => () => {
      const on = walked().p.cur === "c:" + c.i;
      shell.gt.act(C.verdictAction(c, d));
      const now = walked(), cc = C.candOf(now.m, now.run, c.i);
      if (on && cc && C.verdictOf(now.m, cc)) moveOn();
    };
    return [...(v === "in" ? [] : [{ label: `Approve ${name}`, run: say("approve") }]),
      // an added NoR's thumbs down is its Remove, offered above
      ...(v === "out" || c.added ? [] : [{ label: `Reject ${name}`, run: say("reject") }]),
      ...(v ? [{ label: `Undecide ${name}`, run: say(null) }] : [])];
  }
  /** @param {number} a */
  function checkArea(a) {
    const { grid, p } = /** @type {ReturnType<typeof walked> & { grid: Readonly<Grid> }} */ (walked()), on = p.cur === "a:" + a;
    shell.gt.act({ type: "check-area", area: a, grid: grid.n, box: grid.box(a), on: true });
    if (on) moveOn();
  }
  /** @param {number} x @param {number} y @returns {MenuItem[]} */
  function areaCheckAt(x, y) {
    const { m, grid } = /** @type {ReturnType<typeof walked> & { grid: Readonly<Grid> }} */ (walked()), a = grid.of({ cx: x, cy: y });
    return W.areasChecked(m, grid).has(a) || W.waitingIn(m, grid, a) ? [] : [{ label: "No missed NoRs here", run: () => checkArea(a) }];
  }
  // the run's candidate drawn under the pointer
  /** @param {MouseEvent} e */
  function candAt(e) {
    const g = /** @type {(SVGElement & { dataset: { i: string } }) | null | undefined} */ (/** @type {Element} */ (e.target).closest?.("g[data-i]")), { m, run } = walked();
    return g ? C.candOf(m, run, g.dataset.i[0] === "u" ? g.dataset.i : +g.dataset.i) : null;
  }
  return {
    menuAt(e) {
      const { s, m, run, grid } = walked(), im = s.page.image;
      if (!im || !shell.makesTruth) return [];
      const [x, y] = shell.viewer.toImage(e);
      if (x < 0 || y < 0 || x > im.W || y > im.H) return [];
      const a = C.addedCands(m).find((c) => Math.hypot(c.cx - x, c.cy - y) <= C.radiusOf(c));
      return [!a ? { label: "Add a NoR Here", run: () => addAt(x, y) } : { label: `Remove Added NoR #${C.numOf(run, a)}`, run: () => remove(a.id) },
        ...(s.ui.tagging && run && grid ? [...verdictsAt(a || candAt(e)), ...areaCheckAt(x, y)] : [])];
    },
  };
}
