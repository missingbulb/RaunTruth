// The rows of the channels control, one per channel, drawn the same wherever they show (req/shell/channels/rows).
// channelRows({host, channels, onChange, help, withRow, added, idPrefix}) fills host with one row per channel in channels
// [{name, colour, about, fileName, on, black, white, depth, base: {black, white}}], each kept up to date as its
// controls change. onChange({k, shown, black, white, colour, depth}, {soon}) hears every change; soon is true while a
// point is dragged or a colour is being picked, so a caller may fold a burst into one redraw. help(element, text)
// puts a tooltip on an element, else its data-help holds the text. withRow(channel, k, {row, pick}) may return rows
// to put under that channel's row; added are elements to put after the last row. idPrefix goes before each checkbox's id, so that
// two mounts on one page keep their labels apart.
export function channelRows({ host, channels, onChange = () => {}, help = (e, text) => { e.dataset.help = text; }, withRow = null, added = [], idPrefix = "" }) {
  const html = (tag, { help: tip, ...props } = {}) => { const e = Object.assign(document.createElement(tag), props); if (tip) help(e, tip); return e; }; // made here: formats/ imports nothing from base/, and help goes through the caller's help()
  host.replaceChildren(...channels.flatMap((c, k) => {
    const row = html("div", { className: "channel" + (c.on ? "" : " off") });
    row.dataset.colour = c.colour; row.style.setProperty("--ch", c.colour);
    const box = html("input", { type: "checkbox", className: "eye-check", id: `${idPrefix}show-${k}`, checked: c.on });
    const pick = html("input", { type: "color", value: c.colour, help: "The colour " + c.name + " is shown in" });
    pick.setAttribute("aria-label", c.name + " colour");
    const name = html("span", { className: "ch-name" });
    name.append(html("label", { htmlFor: box.id, textContent: c.name, help: c.name }));
    if (c.about) { const h = html("span", { className: "help", tabIndex: 0, textContent: "?" }); help(h, c.about); name.append(h); }
    if (c.fileName) name.append(html("span", { className: "from-file", textContent: c.fileName, help: `The file calls this channel ${c.fileName}` }));
    const levels = html("div", { className: "levels", help: "Black and white points: below the black one is dark, above the white one full colour. Double click to put them back." });
    const black = html("input", { type: "range", className: "black", min: 0, max: 255, value: c.black });
    const white = html("input", { type: "range", className: "white", min: 0, max: 255, value: c.white });
    black.setAttribute("aria-label", c.name + " black point"); white.setAttribute("aria-label", c.name + " white point");
    const bubble = html("span", { className: "bubble", hidden: true });
    levels.append(black, white, bubble);
    // the value of the point being dragged, or holding the keyboard's focus, above it
    const tell = (i) => { bubble.textContent = i.value; bubble.style.setProperty("--v", i.value / 255); bubble.hidden = false; };
    for (const i of [black, white]) {
      i.addEventListener("pointerdown", () => { tell(i); addEventListener("pointerup", () => { bubble.hidden = true; }, { once: true }); });
      i.addEventListener("focus", () => { if (i.matches(":focus-visible")) tell(i); });
      i.addEventListener("blur", () => { bubble.hidden = true; });
    }
    const changed = (soon) => onChange({ k, shown: c.on, black: c.black, white: c.white, colour: c.colour, depth: c.depth ?? null }, { soon });
    pick.oninput = () => { c.colour = pick.value; row.dataset.colour = c.colour; row.style.setProperty("--ch", c.colour); changed(true); };
    box.onchange = () => { c.on = box.checked; row.classList.toggle("off", !c.on); changed(false); };
    black.oninput = () => { c.black = Math.min(+black.value, c.white - 1); black.value = c.black; tell(black); changed(true); };
    white.oninput = () => { c.white = Math.max(+white.value, c.black + 1); white.value = c.white; tell(white); changed(true); };
    levels.ondblclick = () => { c.black = black.value = c.base.black; c.white = white.value = c.base.white; changed(false); };
    row.append(box, name, levels, pick);
    return [row, ...(withRow?.(c, k, { row, pick }) || [])];
  }), ...added);
}
