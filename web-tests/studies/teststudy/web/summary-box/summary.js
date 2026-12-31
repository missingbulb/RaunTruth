// TestStudy's summary panel, in a frame of its own (req/shell/study/sandbox/panels): the count, and the rows of its
// download; and Pins, a toggle of the study's own, pressed or not, ready once an image is open.
export const watches = { summary: ["result", "page.image"] };

export function mount(shell) {
  const w = shell.watched, sum = shell.$("#fx-sum"), pins = shell.$("#fx-pins");
  w.watch("pins", (s) => !!s.page.image, (open) => { pins.disabled = !open; });
  pins.onclick = () => pins.setAttribute("aria-pressed", String(pins.getAttribute("aria-pressed") !== "true"));
  w.watch("counts", (s) => (s.result ? { count: s.result.count, threshold: s.result.threshold } : null), (c) => {
    shell.put(sum, { textContent: c ? `${c.count} pixels ${shell.algorithm.title} the threshold` : "Nothing counted yet." });
    shell.summary.set(c && { over: "the whole image", rows: [
      { measurement: "Pixels above the threshold", unit: "pixels", value: c.count },
      { measurement: "Threshold", unit: "grey level", value: c.threshold }] });
  }, { same: w.shallow });
}
