// The fixture's model edit layer: a wider ring round the selected mark, Add a mark and Delete mark, and a mark dragged to a new
// place, each a GT action.
// the panels and stylesheet this part adds to the page, files beside it (req/shell/study/parts)
export const panels = "edit.html";
// the viewers it draws on (req/shell/study/viewer-choice)
export const on2d = true;
export const on3d = false;
export function mount(shell, fx) {
  const $ = shell.$;
  const chosen = (m) => { const c = fx.ring(m, 5); c.dataset.selected = m.id; return c; };
  fx.draws.push((m) => {
    $("#fx-del").disabled = !m || !fx.selected;
    $("#fx-add").disabled = !m;
    shell.viewer.layer("fx-edit", "edit").replaceChildren(...(m?.marks ?? []).filter((k) => k.id === fx.selected).map(chosen));
  });
  $("#fx-add").onclick = () => {
    const { W, H } = shell.state, m = fx.model();
    fx.selected = null;
    if (!shell.gt.act({ type: "add-mark", mark: "m" + m.next, to: [Math.round(W / 2), Math.round(H / 2)] })) fx.redraw();
  };
  $("#fx-del").onclick = () => { if (fx.selected && !shell.gt.act({ type: "delete-mark", mark: fx.selected })) fx.redraw(); };
  $("#scroller").addEventListener("pointerdown", (e) => {
    const m = e.button === 0 && shell.tasks.tagging() ? fx.markAt(e) : null;
    if (!m) return;
    e.preventDefault();
    shell.tasks.picked(m.id);
    shell.drag($("#scroller"), e, {
      move: (ev) => {
        const [x, y] = shell.viewer.toImage(ev);
        for (const c of document.querySelectorAll(`#fx-marks circle[data-mark="${m.id}"], #overlay circle[data-selected="${m.id}"]`)) { c.setAttribute("cx", x); c.setAttribute("cy", y); }
      },
      drop: (ev) => {
        const [x, y] = shell.viewer.toImage(ev), to = [Math.round(x), Math.round(y)];
        if ((to[0] !== m.x || to[1] !== m.y) && shell.gt.act({ type: "move-mark", mark: m.id, to })) return;
        fx.drawMarks(fx.model());
      },
      cancel: () => fx.drawMarks(fx.model()),
    });
  }, { signal: shell.signal });
  return {};
}
