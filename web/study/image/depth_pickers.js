// Colour by depth on the channels control's rows (req/shell/channels/rows), the same wherever it shows: the 3D view's
// rows and Study Setup's Image view defaults (req/setup/settings/view-defaults). Each channel's row gets an icon tick
// beside its colour picker and, ticked, a palette picker in the colour picker's place; the palettes are in one popup
// the picker opens. depthPickers({levels, changed, idPrefix}) returns the popup, to put on the page, and withRow, to hand the
// rows; levels() gives every row's channel, changed(channel) hears a tick or a palette chosen, and idPrefix goes before
// each tick's id, as it does before the rows' own.
"use strict";
import { PALETTES } from "./depth_palettes.js";
import { popup } from "../../base/placement.js";
import { el, html } from "../../base/dom.js";
import { redrawHTML } from "../../base/redrawn.js";
/** @import { PaletteKey, Palette } from "./depth_palettes.js" */

/** @typedef {{ name: string, depth?: string | true | null }} DepthChannel */

/** @param {PaletteKey} key */
const gradient = (key) => `linear-gradient(90deg, ${PALETTES[key].stops.map((c) => `rgb(${c.map((v) => Math.round(v * 255)).join(",")})`).join(",")})`;

/**
 * @template {DepthChannel} C
 * @param {{ levels: () => C[], changed: (channel: C) => void, idPrefix?: string }} options
 */
export function depthPickers({ levels, changed, idPrefix = "" }) {
  const palettes = el("div", { className: "v3-palettes", popover: "auto" });
  palettes.setAttribute("aria-label", "Depth palettes");
  const palettesAt = popup(palettes, { align: "end", gap: 4 });
  redrawHTML(palettes, html`${/** @type {[PaletteKey, Palette][]} */ (Object.entries(PALETTES)).map(([k, p]) => html`<button type="button" data-palette="${k}"><span class="v3-swatch" style="--scale: ${gradient(k)}"></span>${p.name}</button>`)}`);
  let /** @type {C | null} */ choosing = null; // the channel whose palette the popup chooses
  palettes.onclick = (e) => {
    const b = /** @type {HTMLElement | null} */ (/** @type {Element} */ (e.target).closest("[data-palette]"));
    if (!b || !choosing) return;
    const c = choosing;
    c.depth = /** @type {string} */ (b.dataset.palette); palettes.hidePopover(); changed(c);
  };
  // a palette no other channel coloured by depth has, so two of them read apart
  const freePalette = (/** @type {number} */ k) => { const used = levels().filter((c, j) => j !== k && PALETTES[String(c.depth)]).map((c) => c.depth);
    return Object.keys(PALETTES).find((p) => !used.includes(p)) || Object.keys(PALETTES)[k % Object.keys(PALETTES).length]; };
  /**
   * @param {C} c
   * @param {number} k
   * @param {{ pick: HTMLInputElement }} parts
   * @returns {Node[]}
   */
  function withRow(c, k, { pick }) {
    if (c.depth && !PALETTES[String(c.depth)]) c.depth = freePalette(k);
    const tick = el("input", { type: "checkbox", id: `${idPrefix}depth-${k}`, className: "v3-tick", help: "Colour by depth", checked: !!c.depth });
    tick.setAttribute("aria-label", `${c.name}: colour by depth`);
    tick.onchange = () => { c.depth = tick.checked ? freePalette(k) : null; changed(c); };
    let /** @type {HTMLElement} */ picker = pick;
    if (c.depth) {
      const button = el("button", { type: "button", className: "v3-palette", help: `${c.name} by depth in ${PALETTES[/** @type {PaletteKey} */ (c.depth)].name}: choose its palette` });
      button.dataset.palette = /** @type {PaletteKey} */ (c.depth); button.style.setProperty("--scale", gradient(/** @type {PaletteKey} */ (c.depth))); button.setAttribute("aria-label", `${c.name} depth palette`);
      button.onclick = () => {
        // a palette another channel coloured by depth has is not offered, so the two read apart
        const others = levels().filter((x) => x !== c && PALETTES[String(x.depth)]).map((x) => x.depth);
        for (const o of /** @type {NodeListOf<HTMLButtonElement>} */ (palettes.querySelectorAll("[data-palette]"))) o.disabled = others.includes(/** @type {string} */ (o.dataset.palette));
        choosing = c; palettes.showPopover(); palettesAt.at(button); };
      picker = button;
    }
    const end = el("span", { className: "v3-pickers" });
    pick.replaceWith(end); end.append(tick, picker);
    return [];
  }
  return { palettes, withRow };
}
