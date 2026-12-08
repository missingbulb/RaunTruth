// The fixture's toolbar controls: Pins, a toggle of the study's own, pressed or not, ready once an image is open.
// the panels and stylesheet this part adds to the page, files beside it (req/shell/study/parts)
export const panels = "toolbar.html";
export function mount(shell) {
  const $ = shell.$;
  const pinsWait = (im) => { $("#fx-pins").disabled = !im; };
  shell.page.watch("image", pinsWait, { signal: shell.signal }); pinsWait(shell.page.get("image"));
  $("#fx-pins").onclick = (e) => e.currentTarget.setAttribute("aria-pressed", e.currentTarget.getAttribute("aria-pressed") !== "true");
  return {};
}
