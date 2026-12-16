// The store's wait (req/shell/drive/throttle), on both pages: once the store throttles the site's downloads, the page calls it for no
// download for a while. The end is kept in the browser, so neither a reload nor the other page cuts it short.
"use strict";

// when the wait after the store throttled the site's downloads ends, in ms
export const THROTTLE = "rauntruth-drive-throttled-until";
export const THROTTLE_WAIT = 15 * 60000;
/** @returns {number} */
export function throttledUntil() {
  try { return Number(JSON.parse(/** @type {string} */ (localStorage.getItem(THROTTLE)))) || 0; } catch { return 0; }
}
export const throttled = () => throttledUntil() > Date.now();
// the wait begun now
export function throttle() {
  try { localStorage.setItem(THROTTLE, JSON.stringify(Date.now() + THROTTLE_WAIT)); } catch { /* private mode: lasts for this page only */ }
}
