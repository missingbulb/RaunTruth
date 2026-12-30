// The rows of the channels control, one per channel, drawn the same wherever they show (req/shell/channels/rows).
// channelRows({host, channels, el, onChange, withRow, added, idPrefix}) fills host with one row per channel in channels
// [{name, colour, about, fileName, on, black, white, depth, base: {black, white}}], each kept up to date as its
// controls change. onChange({k, shown, black, white, colour, depth}, {soon}) hears every change; soon is true while a
// point is dragged or a colour is being picked, so a caller may fold a burst into one redraw. el is the page's element
// helper, handed in because this folder reaches nothing outside itself. withRow(channel, k, {row, pick}) may return rows
// to put under that channel's row; added are elements to put after the last row. idPrefix goes before each checkbox's id, so that
// two mounts on one page keep their labels apart; naming(channel, k, renamed) may return the element naming the channel in its label's
// place, which calls renamed(name) as it does; first is the place, from 0, of the first of channels among the image's.
/** @import { Channel } from "./channels.js" */
/**
 * @typedef {Channel & { on: boolean, base: { black: number, white: number } }} RowChannel
 * @typedef {<K extends keyof HTMLElementTagNameMap>(tag: K, props?: Record<string, unknown>) => HTMLElementTagNameMap[K]} MakeElement
 * @typedef {{ k: number, shown: boolean, black: number, white: number, colour: string, depth: string | true | null }} RowChange
 */
/**
 * @template {RowChannel} R
 * @param {{
 *   host: Element, channels: R[], el: MakeElement,
 *   onChange?: (change: RowChange, how: { soon: boolean }) => void, withRow?: ((channel: R, k: number, parts: { row: HTMLDivElement, pick: HTMLInputElement }) => Node[] | null | undefined) | null, added?: Node[], idPrefix?: string, naming?: ((channel: R, k: number, renamed: (name: string) => void) => HTMLElement) | null, first?: number,
 * }} options
 */
export function channelRows({ host, channels, el, onChange = () => {}, withRow = null, added = [], idPrefix = "", naming = null, first = 0 }) {
  // redrawn whole: each row listens for its own channel, which a kept row would go on changing
  host.replaceChildren(...channels.flatMap((c, i) => {
    const k = first + i;
    const row = el("div", { className: "channel" + (c.on ? "" : " off") });
    row.dataset.colour = c.colour; row.style.setProperty("--ch", c.colour);
    const box = el("input", { type: "checkbox", className: "eye-check", id: `${idPrefix}show-${k}`, checked: c.on });
    const pick = el("input", { type: "color", "data-log": `colour-${k}`, value: c.colour });
    const name = el("span", { className: "ch-name" });
    if (c.about) name.append(el("span", { className: "help", tabIndex: 0, textContent: "?", help: c.about }));
    if (c.fileName) name.append(el("span", { className: "from-file", textContent: c.fileName, help: `The file calls this channel ${c.fileName}` }));
    const levels = el("div", { className: "levels", help: "Black and white points: below the black one is dark, above the white one full colour. Double click to put them back." });
    const black = el("input", { type: "range", className: "black", "data-log": `black-${k}`, min: 0, max: 255, value: c.black });
    const white = el("input", { type: "range", className: "white", "data-log": `white-${k}`, min: 0, max: 255, value: c.white });
    const renamed = (/** @type {string} */ to) => {
      pick.dataset.help = "The colour " + to + " is shown in"; pick.setAttribute("aria-label", to + " colour");
      black.setAttribute("aria-label", to + " black point"); white.setAttribute("aria-label", to + " white point");
      if (naming) box.setAttribute("aria-label", "Show " + to);
    };
    renamed(c.name);
    name.prepend(naming?.(c, k, renamed) ?? el("label", { htmlFor: box.id, textContent: c.name, help: c.name }));
    const bubble = el("span", { className: "bubble", hidden: true });
    levels.append(black, white, bubble);
    // the value of the point being dragged, or holding the keyboard's focus, above it
    const tell = (/** @type {HTMLInputElement} */ i) => { bubble.textContent = i.value; bubble.style.setProperty("--v", String(+i.value / 255)); bubble.hidden = false; };
    for (const i of [black, white]) {
      i.addEventListener("pointerdown", () => { tell(i); addEventListener("pointerup", () => { bubble.hidden = true; }, { once: true }); });
      i.addEventListener("focus", () => { if (i.matches(":focus-visible")) tell(i); });
      i.addEventListener("blur", () => { bubble.hidden = true; });
    }
    const changed = (/** @type {boolean} */ soon) => onChange({ k, shown: c.on, black: c.black, white: c.white, colour: c.colour, depth: c.depth ?? null }, { soon });
    pick.oninput = () => { c.colour = pick.value; row.dataset.colour = c.colour; row.style.setProperty("--ch", c.colour); changed(true); };
    box.onchange = () => { c.on = box.checked; row.classList.toggle("off", !c.on); changed(false); };
    black.oninput = () => { c.black = Math.min(+black.value, c.white - 1); black.value = String(c.black); tell(black); changed(true); };
    white.oninput = () => { c.white = Math.max(+white.value, c.black + 1); white.value = String(c.white); tell(white); changed(true); };
    levels.ondblclick = () => { c.black = c.base.black; black.value = String(c.black); c.white = c.base.white; white.value = String(c.white); changed(false); };
    row.append(box, name, levels, pick);
    return [row, ...(withRow?.(c, k, { row, pick }) || [])];
  }), ...added);
}
