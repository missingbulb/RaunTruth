// The fixture's toolbar part: Pins, a toggle of the study's own, pressed or not, ready once an image is open.
export function mount(shell) {
  const $ = shell.$;
  const pinsWait = (im) => { $("#fx-pins").disabled = !im; };
  shell.page.watch("image", pinsWait, { signal: shell.signal }); pinsWait(shell.page.get("image"));
  $("#fx-pins").onclick = (e) => e.currentTarget.setAttribute("aria-pressed", e.currentTarget.getAttribute("aria-pressed") !== "true");
  return {};
}
