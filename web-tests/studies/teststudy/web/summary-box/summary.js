// TestStudy's summary: the count, in its Analysis Tasks line and the Summary box, and the shell's summary rows.
// the panels and stylesheet this part adds to the page, files beside it (req/shell/study/parts)
export const panels = "summary.html";
export function mount(shell) {
  const $ = shell.$, w = shell.watched;
  w.watch("counts", (s) => (s.result ? { count: s.result.count, threshold: s.result.threshold, read: !!s.read } : null), (c) => {
    if (!c) {
      for (const e of [$("#fx-result"), $("#fx-sum")]) shell.put(e, { textContent: "Nothing counted yet." });
      shell.summary.set(null);
      return;
    }
    // a document shown read-only keeps the line its drawing gave
    for (const e of c.read ? [$("#fx-sum")] : [$("#fx-result"), $("#fx-sum")]) shell.put(e, { textContent: `${c.count} pixels ${shell.algorithm.title} the threshold` });
    shell.summary.set({ over: "the whole image", rows: [
      { measurement: "Pixels above the threshold", unit: "pixels", value: c.count },
      { measurement: "Threshold", unit: "grey level", value: c.threshold }] });
  }, { same: w.shallow });
  // the curated ground truth's final result, while it is shown read-only
  let was = null;
  w.watch("truth", (s) => s.study.truth ?? null, (doc) => {
    const c = doc?.labels?.[0];
    if (doc || was) shell.put($("#fx-result"), { textContent: !doc ? "Nothing counted yet." : c ? `Ground truth: ${c.count} pixels above ${c.threshold}` : "Ground truth: nothing counted" });
    was = doc;
  });
  return {};
}
