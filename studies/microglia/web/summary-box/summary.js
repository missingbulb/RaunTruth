// The Microglia Finder's summary (req/shell/study/parts): the cells inside the summary's mask (req/shell/summary/mask)
// counted, those the tagger rejected aside, in the Summary box and as the shell's Download Summary saves it.
// the panels and stylesheet this part adds to the page, files beside it (req/shell/study/parts)
export const panels = "summary.html";
export function mount(shell, mg) {
  const { $ } = shell;
  const draw = (m) => {
    const box = $("#mg-summary");
    if (!m) { box.textContent = "No candidates yet."; box.classList.add("dim"); shell.summary.set(null); return; }
    const masked = shell.mask.polygons().length > 0, cells = m.cells.filter((c) => c.verdict !== "no" && shell.mask.inside(c.x, c.y)), approved = cells.filter((c) => c.verdict === "yes").length;
    box.classList.remove("dim");
    box.textContent = `${cells.length} microglia${masked ? " inside the mask" : ""}, ${approved} approved by you.`;
    shell.summary.set({ over: masked ? "the mask" : "the whole image", rows: [
      { measurement: "Microglia", unit: "cells", value: cells.length },
      { measurement: "Approved by you", unit: "cells", value: approved }] });
  };
  mg.draws.push(draw);
  shell.mask.on(() => draw(mg.model()), shell.signal);
  return {};
}
