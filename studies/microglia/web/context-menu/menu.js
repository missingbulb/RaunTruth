// The Microglia Finder's right-click menu (req/shell/image/menu): while annotating, adding a cell at the point, removing
// the added one under it, the verdicts on the finder's cell under it and its area's check, each the GT action its task
// control makes; the walk stays where it is, unless the verdict is on the walk's own cell.
import * as G from "../ground-truth-tasks/gt_actions.js";

export function mount(shell, mg) {
  const st = shell.state;
  function verdicts(c) {
    const on = mg.cur === "c:" + c.id, say = (v) => () => { mg.decide(c.id, v); if (on && v) mg.moveOn(); else mg.redraw(); };
    const n = `#${mg.model().cells.indexOf(c) + 1}`;
    if (G.isAdded(c.id)) return [{ label: `Remove added cell ${n}`, run: say("no") }];
    return [...(c.verdict === "yes" ? [] : [{ label: `Approve ${n}`, run: say("yes") }]),
      ...(c.verdict === "no" ? [] : [{ label: `Reject ${n}`, run: say("no") }]),
      ...(c.verdict ? [{ label: `Undecide ${n}`, run: say(null) }] : [])];
  }
  return {
    menuAt(e) {
      if (!st.img || !mg.tagging()) return [];
      const [x, y] = shell.viewer.toImage(e);
      if (x < 0 || y < 0 || x > st.W || y > st.H) return [];
      const c = mg.cellAt(e), a = mg.areaOf({ x, y });
      return [...(c ? verdicts(c) : [{ label: "Add a cell here", run: () => mg.add(x, y) }]),
        ...(mg.model() && !mg.areaChecked(a) ? [{ label: "No missed microglia here", run: () => mg.checkArea(a) }] : [])];
    },
  };
}
