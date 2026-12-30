// The pictures on the view keys' caps (req/shell/image/keys): a fixed drawing of what each view shows, the same in every
// study; key E's the view a click turns to.
import { replaceChangedHTML } from "../../base/redrawn.js";
import { html } from "../../base/dom.js";

/** @type {Record<string, () => import("../../base/dom.js").Markup>} */
const ICONS = {
  // Q the model alone: the shapes it is made of
  "alone-key": () => html`<path class="k-shape" d="M12 4c7-2 12 2 11 8s-3 8-9 9S3 18 3 13s3-7 9-9z"/><circle class="k-shape-in" cx="12.5" cy="12.5" r="3.6"/>
    <path class="k-shape" d="M27 20c6-2 10 2 10 7s-4 10-11 10-10-4-9-9 4-6 10-8z"/><circle class="k-shape-in" cx="27" cy="28.5" r="3.6"/>`,
  // W what is drawn over the image: a pen and the line it leaves
  "markings-key": () => html`<path class="k-pen-line" d="M4 33c5-6 8 4 13 0s6-3 9-1" stroke-width="3.4" stroke-linecap="round"/>
    <path class="k-pen" d="M30.5 3.5a3.4 3.4 0 0 1 4.8 0l1.7 1.7a3.4 3.4 0 0 1 0 4.8L22 25l-6.5-6.5z"/><path class="k-ink" d="M14 20l6.5 6.5L11.5 29z"/>`,
  // T one tile of the image's grid
  "area-key": () => html`${[4, 15, 26].flatMap((y) => [4, 15, 26].map((x) => html`<rect x="${x}" y="${y}" width="9.5" height="9.5" rx="2" class="${x === 15 && y === 15 ? "k-tile" : "k-grid"}"/>`))}`,
  // R back to where the view started
  "v3-reset-key": () => html`<g class="k-line" stroke-width="3.6" stroke-linejoin="round" stroke-linecap="round"><path d="M7 21a13.5 13.5 0 1 0 4-10.5L6 15"/><path d="M6 5.5V15h9.5"/></g>`,
  // E the stack in 3D, a solid; or flat, one face
  "swap-3d": () => html`<g stroke-linejoin="round"><path class="k-solid-1" d="M20 4 34 11.5 20 19 6 11.5z"/><path class="k-solid-2" d="M6 11.5 20 19v17L6 28.5z"/><path class="k-solid-3" d="M34 11.5 20 19v17l14-7.5z"/></g>`,
  "swap-2d": () => html`<rect class="k-solid-2" x="6" y="6" width="28" height="28" rx="4"/><path class="k-solid-1" d="M10 6h20L6 30V10a4 4 0 0 1 4-4z"/>`,
};

// the icon of the view key id names onto its cap; key E's by the view a click turns to
/**
 * @param {string} id
 * @param {{ flat?: boolean }} [opts]
 */
export function drawViewIcon(id, { flat = false } = {}) {
  drawViewIconIn(document.querySelector(`#${id}, #key-${id}`), id, flat);
}
// the same on the cap in holder, wherever it stands
/** @param {Element | null} holder @param {string} id */
export function drawViewIconIn(holder, id, flat = false) {
  const thumb = holder?.querySelector(".key-thumb");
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
