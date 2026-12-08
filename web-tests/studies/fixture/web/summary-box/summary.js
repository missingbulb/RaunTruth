// The fixture's summary: the count, in its Analysis Tasks line and the Summary box, and the shell's summary rows.
// the panels and stylesheet this part adds to the page, files beside it (req/shell/study/parts)
export const panels = "summary.html";
export function mount(shell, fx) {
  const $ = shell.$;
  fx.draws.push((m) => {
    if (!m) {
      $("#fx-result").textContent = $("#fx-sum").textContent = "Nothing counted yet."; shell.summary.set(null);
      return;
    }
    $("#fx-result").textContent = $("#fx-sum").textContent = `${m.count} pixels ${shell.algorithm.title} the threshold`;
    shell.summary.set({ over: "the whole image", rows: [
      { measurement: "Pixels above the threshold", unit: "pixels", value: m.count },
      { measurement: "Threshold", unit: "grey level", value: m.threshold }] });
  });
  return {};
}
