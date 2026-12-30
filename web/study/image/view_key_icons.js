// The pictures on the view keys' caps (req/shell/image/keys): a fixed drawing of what each view shows, the same in every
// study; key E's the view a click turns to.
import { replaceChangedHTML } from "../../base/redrawn.js";
import { html } from "../../base/dom.js";

// a few cells of an image, and the marks a model draws round them
const CELLS = [[11, 12, 6], [28, 10, 4.5], [22, 25, 7], [9, 31, 4.5], [32, 31, 5.5]];
const image = (cls = "k-cell") => CELLS.map(([x, y, r]) => html`<circle cx="${x}" cy="${y}" r="${r}" class="${cls}"/>`);
const marks = (filled = false) => html`<g class="${filled ? "k-mark k-filled" : "k-mark"}" stroke-width="1.7">${CELLS.map(([x, y, r]) =>
  html`<circle cx="${x}" cy="${y}" r="${filled ? r * 0.9 : r + 1.2}"/>`)}</g>`;

/** @type {Record<string, () => import("../../base/dom.js").Markup>} */
const ICONS = {
  // Q the model alone
  "alone-key": () => marks(true),
  // W the image with its markings over it
  "markings-key": () => html`${image()}${marks()}`,
  // T the area framed, the rest faint
  "area-key": () => html`${image("k-cell k-faint")}<circle cx="22" cy="25" r="7" class="k-cell"/><rect x="11.5" y="14.5" width="21" height="21" rx="2.5" class="k-frame" stroke-width="2.2"/>`,
  // R the stack from the top: an arrow down onto its top face
  "v3-reset-key": () => html`<g class="k-line" stroke-width="2" stroke-linejoin="round" stroke-linecap="round">
    <path d="M20 15 32 21 20 27 8 21ZM8 21v8l12 6 12-6v-8M20 27v8M20 3v9M16 8.5 20 12.5l4-4"/></g>`,
  // E the stack in 3D, a box of slices; or flat, from straight above
  "swap-3d": () => html`<g class="k-line" stroke-width="2" stroke-linejoin="round"><path d="M20 5 34 12v16L20 35 6 28V12zM6 12l14 7 14-7M20 19v16"/></g>`,
  "swap-2d": () => html`<rect x="5" y="5" width="30" height="30" rx="3" class="k-line" stroke-width="2"/><g transform="translate(8.5 8.5) scale(.57)">${image()}</g>`,
};

// the icon of the view key id names onto its cap; key E's by the view a click turns to
/**
 * @param {string} id
 * @param {{ flat?: boolean }} [opts]
 */
export function drawViewIcon(id, { flat = false } = {}) {
  const thumb = document.querySelector(`#${id} .key-thumb, #key-${id} .key-thumb`);
  const draw = ICONS[id === "swap-key" ? (flat ? "swap-3d" : "swap-2d") : id];
  if (!thumb || !draw) return;
  replaceChangedHTML(thumb, html`<svg viewBox="0 0 40 40" aria-hidden="true">${draw()}</svg>`);
}

// the 3D view's Panning cap: what a drag does now, a hand while it pans, an orbit while it turns the view (Lucide's
// hand and rotate-3d, ISC licence)
/** @type {(name: string, d: string[]) => import("../../base/dom.js").Markup} */
const line = (name, d) => html`<svg viewBox="-1 -1 26 26" data-icon="${name}" aria-hidden="true"><g class="k-line"
  stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round">${d.map((p) => html`<path d="${p}"/>`)}</g></svg>`;
export const PAN_ICONS = {
  pan: line("pan", ["M18 11V6a2 2 0 0 0-4 0", "M14 10V4a2 2 0 0 0-4 0v2", "M10 10.5V6a2 2 0 0 0-4 0v8",
    "M18 8a2 2 0 1 1 4 0v6a8 8 0 0 1-8 8h-2c-2.8 0-4.5-.86-5.99-2.34l-3.6-3.6a2 2 0 0 1 2.83-2.82L7 15"]),
  turn: line("turn", ["M16.466 7.5C15.643 4.237 13.952 2 12 2 9.239 2 7 6.477 7 12s2.239 10 5 10c.342 0 .677-.069 1-.2",
    "m15.194 13.707 3.814 1.86-1.86 3.814", "M19 15.57c-1.804.885-4.274 1.43-7 1.43-5.523 0-10-2.239-10-5s4.477-5 10-5c4.838 0 8.873 1.718 9.8 4"]),
};
