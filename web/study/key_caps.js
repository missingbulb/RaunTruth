// A keycap's body (req/shell/image/keys), as a person at a keyboard sees it: the top lying back, and the front, facing them,
// under it. Its colours are the style sheet's, by the classes here.
import { html } from "../base/dom.js";

/** @typedef {[number, number]} At */
const H = 66, TOP = 38;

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

/** @param {number} w how wide the cap is, in px */
export function capBody(w) {
  const body = rounded([[6, 1], [w - 6, 1], [w, H], [0, H]], 9), top = rounded([[8, 2], [w - 8, 2], [w - 5, TOP], [5, TOP]], 8);
  return html`<svg class="cap" width="${w}" height="${H}" viewBox="0 0 ${w} ${H}" aria-hidden="true">
    <path class="cap-glow" d="${rounded([[4, 8], [w - 4, 8], [w + 1, H + 1], [-1, H + 1]], 10)}"/>
    <path class="cap-shadow" d="${rounded([[1, H - 16], [w - 1, H - 16], [w + 1, H + 3], [-1, H + 3]], 9)}"/>
    <path class="cap-front" d="${body}"/><path fill="url(#cap-foot)" d="${body}"/><path fill="url(#cap-sides)" d="${body}"/>
    <path class="cap-lip" d="${top}"/><path class="cap-top" d="${top}"/><path fill="url(#cap-sheen)" d="${top}"/><path class="cap-rim" d="${top}"/></svg>`;
}
