// The icons on the keys legend's tiles (req/shell/image/keys): a fixed drawing of what each numbered view shows, the
// same in every study; key 3's the view a click turns to.
import { replaceChangedHTML } from "../../base/redrawn.js";
import { html } from "../../base/dom.js";

// a few cells of an image, and the marks a model draws round them
const CELLS = [[11, 12, 6], [28, 10, 4.5], [22, 25, 7], [9, 31, 4.5], [32, 31, 5.5]];
const image = (dx = 0, k = 1) => CELLS.map(([x, y, r]) => html`<circle cx="${dx + x * k}" cy="${y * k + (1 - k) * 20}" r="${r * k}" class="k-cell"/>`);
const marks = (dx = 0, k = 1, filled = false) => html`<g class="${filled ? "k-mark k-filled" : "k-mark"}" stroke-width="1.4">${CELLS.map(([x, y, r]) =>
  html`<circle cx="${dx + x * k}" cy="${y * k + (1 - k) * 20}" r="${r * k * 0.8}"/>`)}</g>`;
const BG = html`<rect width="40" height="40" class="k-bg"/>`;

/** @type {Record<string, () => import("../../base/dom.js").Markup>} */
const ICONS = {
  // 1 the model alone, over black
  "alone-key": () => marks(0, 1, true),
  // 2 the image with its markings over it
  "markings-key": () => html`${image()}${marks()}`,
  // 4 the area framed, the rest dimmed
  "area-key": () => html`${image()}${marks()}<path d="M0 0h40v40H0z M13 15h19v18H13z" class="k-dim" fill-rule="evenodd"/>
    <rect x="13" y="15" width="19" height="18" class="k-frame" stroke-width="1.6"/>`,
  // 3 the stack in 3D, a box of slices; or flat, from straight above
  "swap-3d": () => html`<g class="k-box" stroke-width="1.3" stroke-linejoin="round"><path d="M20 7 33 13.5v14L20 34 7 27.5v-14z" class="k-box-fill"/>
    <path d="M7 13.5l13 6.5 13-6.5M20 20v14"/></g>`,
  "swap-2d": () => html`<rect x="8" y="8" width="24" height="24" class="k-box k-box-fill" stroke-width="1.3"/>${image(0, 0.6)}`,
};

// the icon of the view key id names into its tile; key 3's by the view a click turns to
/**
 * @param {string} id
 * @param {{ flat?: boolean }} [opts]
 */
export function drawViewIcon(id, { flat = false } = {}) {
  const thumb = document.querySelector(`#${id} .key-thumb, #key-${id} .key-thumb`);
  const draw = ICONS[id === "swap-key" ? (flat ? "swap-3d" : "swap-2d") : id];
  if (!thumb || !draw) return;
  replaceChangedHTML(thumb, html`<svg viewBox="0 0 40 40" aria-hidden="true">${BG}${draw()}</svg>`);
}

// the 3D view's Panning tile: what a drag does now, a hand while it pans, an orbit while it turns the view (Lucide's
// hand and rotate-3d, ISC licence)
/** @type {(name: string, d: string[]) => import("../../base/dom.js").Markup} */
const line = (name, d) => html`<svg viewBox="-3 -3 30 30" data-icon="${name}" aria-hidden="true"><rect x="-3" y="-3" width="30" height="30" class="k-bg"/><g class="k-line"
  stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round">${d.map((p) => html`<path d="${p}"/>`)}</g></svg>`;
export const PAN_ICONS = {
  pan: line("pan", ["M18 11V6a2 2 0 0 0-4 0", "M14 10V4a2 2 0 0 0-4 0v2", "M10 10.5V6a2 2 0 0 0-4 0v8",
    "M18 8a2 2 0 1 1 4 0v6a8 8 0 0 1-8 8h-2c-2.8 0-4.5-.86-5.99-2.34l-3.6-3.6a2 2 0 0 1 2.83-2.82L7 15"]),
  turn: line("turn", ["M16.466 7.5C15.643 4.237 13.952 2 12 2 9.239 2 7 6.477 7 12s2.239 10 5 10c.342 0 .677-.069 1-.2",
    "m15.194 13.707 3.814 1.86-1.86 3.814", "M19 15.57c-1.804.885-4.274 1.43-7 1.43-5.523 0-10-2.239-10-5s4.477-5 10-5c4.838 0 8.873 1.718 9.8 4"]),
};
