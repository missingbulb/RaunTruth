// TestStudy's summary: the count, in its Analysis Tasks line and the Summary box, and the shell's summary rows.
// the panels and stylesheet this part adds to the page, files beside it (req/shell/study/parts)
export const panels = "summary.html";
export function mount(shell) {
  const $ = shell.$, w = shell.watched;
  w.watch("counts", (s) => (s.model ? { count: s.model.count, threshold: s.model.threshold } : null), (c) => {
    if (!c) {
      for (const e of [$("#fx-result"), $("#fx-sum")]) shell.put(e, { textContent: "Nothing counted yet." });
      shell.summary.set(null);
      return;
    }
    for (const e of [$("#fx-result"), $("#fx-sum")]) shell.put(e, { textContent: `${c.count} pixels ${shell.algorithm.title} the threshold` });
    shell.summary.set({ over: "the whole image", rows: [
      { measurement: "Pixels above the threshold", unit: "pixels", value: c.count },
      { measurement: "Threshold", unit: "grey level", value: c.threshold }] });
  }, { same: w.shallow });
  return {};
}
