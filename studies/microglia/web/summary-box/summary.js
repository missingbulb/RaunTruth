// The Microglia Finder's summary (req/shell/study/parts): the cells inside the summary's mask (req/shell/summary/mask)
// counted, those the tagger rejected aside, in the Summary box and as the shell's Download Summary saves it.
// the panels and stylesheet this part adds to the page, files beside it (req/shell/study/parts)
export const panels = "summary.html";
export function mount(shell) {
  const { $ } = shell, w = shell.watched;
  w.watch("counts", (s) => ({ cells: s.model?.cells ?? null, mask: s.ui.mask }), ({ cells: all }) => {
    const box = $("#mg-summary");
    if (!all) { box.textContent = ""; box.classList.add("dim"); shell.summary.set(null); return; }
    const masked = shell.mask.polygons().length > 0, cells = all.filter((c) => c.verdict !== "no" && shell.mask.inside(c.x, c.y)), approved = cells.filter((c) => c.verdict === "yes").length;
    box.classList.remove("dim");
    box.textContent = `${cells.length}`;
    shell.summary.set({ over: masked ? "the mask" : "the whole image", rows: [
      { measurement: "Microglia", unit: "cells", value: cells.length },
      { measurement: "Approved by you", unit: "cells", value: approved }] });
  }, { same: w.shallow });
  return {};
}
