// A storage system's wait (req/shell/drive/throttle), on both pages: once a system throttles the site's downloads, the page calls it for no
// download for a while. The end is kept in the browser, by the system's kind, so neither a reload nor the other page cuts it short, and one
// system's wait holds no other.
"use strict";

/**
 * A system's wait, ms long once begun, or as long as the system told
 * @param {string} kind
 * @param {number} ms
 */
export function storeWait(kind, ms) {
  // when the wait ends, in ms
  const key = `rauntruth-${kind}-throttled-until`;
  /** @returns {number} */
  const until = () => { try { return Number(JSON.parse(/** @type {string} */ (localStorage.getItem(key)))) || 0; } catch { return 0; } };
  return {
    key, until, on: () => until() > Date.now(),
    begin(told = ms) { try { localStorage.setItem(key, JSON.stringify(Date.now() + told)); } catch { /* private mode: lasts for this page only */ } },
  };
}
