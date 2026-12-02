// The NoR Finder's right-click menu (req/nor/truth/menu): in edit mode alone (req/shell/image/edits), right-clicking the
// image offers to add a NoR there, or to remove the added one under the pointer, and the verdicts on the candidate under
// it and its area's check, each the GT action its card or #area-ok makes. What it needs of the study's page is the
// page module's shared.
export function mount(shell, n) {
  const st = shell.state, truth = () => shell.makesTruth, tagging = () => truth() && shell.tasks.tagging();
  function verdictsAt(c) {
    if (!c) return [];
    const v = n.verdictOf(c), name = n.nameOf(c);
    // a verdict on the walk's own step moves the walk on, as its card does
    const say = (d) => () => { n.decide(c.i, d); if (st.cur === "c:" + c.i && n.verdictOf(c)) n.moveOn(); };
    return [...(v === "in" ? [] : [{ label: `Approve ${name}`, run: say("approve") }]),
      // an added NoR's thumbs down is its Remove, offered above
      ...(v === "out" || c.added ? [] : [{ label: `Reject ${name}`, run: say("reject") }]),
      ...(v ? [{ label: `Undecide ${name}`, run: say(null) }] : [])];
  }
  function checkArea(a) {
    shell.gt.act({ type: "check-area", area: a, grid: shell.tasks.areas.count(), box: n.areaPixels(a), on: true });
    if (st.cur === "a:" + a) n.moveOn();
  }
  function areaCheckAt(x, y) {
    const a = n.areaOf({ cx: x, cy: y });
    return st.areas.has(a) || n.waitingIn(a) ? [] : [{ label: "No missed NoRs here", run: () => checkArea(a) }];
  }
  return {
    menuAt(e) {
      if (!st.img || !truth()) return [];
      const [x, y] = shell.viewer.toImage(e);
      if (x < 0 || y < 0 || x > st.W || y > st.H) return [];
      const k = n.addedCands().findIndex((c) => Math.hypot(c.cx - x, c.cy - y) <= n.radiusOf(c));
      return [k < 0 ? { label: "Add a NoR Here", run: () => n.addAdded(x, y) } : { label: `Remove Added NoR #${n.numOf(n.addedCand(k))}`, run: () => n.removeAdded(k) },
        ...(tagging() && st.passes ? [...verdictsAt(k < 0 ? n.candAt(e) : n.addedCand(k)), ...areaCheckAt(x, y)] : [])];
    },
  };
}
