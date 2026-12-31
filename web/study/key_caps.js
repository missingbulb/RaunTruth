// A keycap's body (req/shell/image/keys), as a person at a keyboard sees it: the top lying back, and the front, facing them,
// under it. Its colours are the style sheet's, by the classes here.
import { el, html, nodeOf } from "../base/dom.js";
import { put } from "../base/redrawn.js";
import { addTips } from "../base/tips.js";
import { drawViewIconIn } from "./image/view_key_icons.js";

/** @typedef {[number, number]} At */
/** @typedef {{ w: number, h: number, top: number }} CapSize how wide and tall a cap is, and how tall its top, in px */
/** @type {CapSize} */
export const CAP = { w: 64, h: 66, top: 38 };
/** @type {CapSize} */
export const WIDE_CAP = { w: 98, h: 54, top: 30 };

// a shape through the points, its corners rounded
/**
 * @param {At[]} points
 * @param {number} r
 */
function rounded(points, r) {
  return points.map(([x, y], i) => {
    const [a, b] = [points[(i || points.length) - 1], points[(i + 1) % points.length]].map(([px, py]) => {
      const k = Math.min(r / Math.hypot(px - x, py - y), 0.5);
      return `${(x + (px - x) * k).toFixed(1)} ${(y + (py - y) * k).toFixed(1)}`;
    });
    return `${i ? "L" : "M"}${a}Q${x} ${y} ${b}`;
  }).join("") + "Z";
}

// the shading every cap shares: darker to the front's foot and to its sides, lighter down its top
export const CAP_SHADES = html`<svg width="0" height="0" class="cap-shades" aria-hidden="true"><defs>
  <linearGradient id="cap-foot" x1="0" y1="0" x2="0" y2="1"><stop offset=".55" class="cap-dark" stop-opacity="0"/><stop offset="1" class="cap-dark"/></linearGradient>
  <linearGradient id="cap-sides"><stop offset="0" class="cap-dark"/><stop offset=".12" class="cap-dark" stop-opacity="0"/><stop offset=".88" class="cap-dark" stop-opacity="0"/><stop offset="1" class="cap-dark"/></linearGradient>
  <linearGradient id="cap-sheen" x1="0" y1="0" x2="0" y2="1"><stop offset="0" class="cap-light" stop-opacity="0"/><stop offset="1" class="cap-light"/></linearGradient></defs></svg>`;

/** @param {CapSize} size */
export function capBody({ w, h: H, top: TOP }) {
  const body = rounded([[6, 1], [w - 6, 1], [w, H], [0, H]], 9), top = rounded([[8, 2], [w - 8, 2], [w - 5, TOP], [5, TOP]], 8);
  return html`<svg class="cap" width="${w}" height="${H}" viewBox="0 0 ${w} ${H}" aria-hidden="true">
    <path class="cap-glow" d="${rounded([[4, 8], [w - 4, 8], [w + 1, H + 1], [-1, H + 1]], 10)}"/>
    <path class="cap-shadow" d="${rounded([[1, H - 16], [w - 1, H - 16], [w + 1, H + 3], [-1, H + 3]], 9)}"/>
    <path class="cap-front" d="${body}"/><path fill="url(#cap-foot)" d="${body}"/><path fill="url(#cap-sides)" d="${body}"/>
    <path class="cap-lip" d="${top}"/><path class="cap-top" d="${top}"/><path fill="url(#cap-sheen)" d="${top}"/><path class="cap-rim" d="${top}"/></svg>`;
}

// how the keys look, as the user set them (req/shell/image/keys-look): each number in percent, first where never set
export const KEYS_SIZES = { min: 60, max: 150, first: 100 };
export const KEYS_CLEARS = { min: 0, max: 80, first: 20 };
/** @type {(v: unknown, range: { min: number, max: number, first: number }) => number} */
const within = (v, { min, max, first }) => (typeof v === "number" && Number.isFinite(v) ? Math.min(max, Math.max(min, v)) : first);
/**
 * @param {HTMLElement} legend
 * @param {{ look: unknown, size: unknown, clear: unknown }} kept
 */
export function lookOfKeys(legend, { look, size, clear }) {
  put(legend, { attrs: { "data-keys-look": look === "laptop" ? "laptop" : "keyboard",
    style: `zoom: ${within(size, KEYS_SIZES) / 100}; opacity: ${1 - within(clear, KEYS_CLEARS) / 100}` } });
}

// a few keys to show a look on, one of them on: pictures of keys, which nothing presses
export function sampleKeys() {
  const key = (/** @type {string} */ hint, /** @type {string} */ label, on = false) => {
    const chip = el("span", { className: "key-chip" }), row = el("div", { className: "key-row key-tile" });
    chip.setAttribute("aria-pressed", String(on));
    chip.append(nodeOf(capBody(CAP)), el("span", { className: "key-thumb" }), el("span", { className: "key-label", textContent: label }));
    row.append(chip, el("kbd", { className: "key-hint", textContent: hint }));
    return row;
  };
  const channel = key("1", "Red", true), view = key("Q", "Model"), tile = key("T", "Tile"), row = el("div", { className: "key-tiles" }), legend = el("div", { className: "keys-legend" });
  channel.dataset.channel = ""; channel.style.setProperty("--ch", "var(--cap-ch-1)");
  drawViewIconIn(view, "alone-key"); drawViewIconIn(tile, "area-key");
  row.append(channel, view, tile); legend.append(nodeOf(CAP_SHADES), row);
  legend.setAttribute("aria-hidden", "true");
  return legend;
}

addTips([
  { n: 36, title: "Keys your way", text: "The keys over the image can look like an old keyboard's or a laptop's, larger or smaller, and more or less see-through: choose in Settings.", link: { words: "Settings", opens: "#open-settings", at: '#settings-dlg [data-group="keys"]' }, demo: "keylooks" },
]);
