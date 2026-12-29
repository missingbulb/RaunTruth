"use strict";
import { html, setHTML } from "../base/dom.js";

// The mark of what is available offline (req/shell/offline/mark): a study whose Python is all on this device, with one
// of its images when it has a remote folder, a study with no Python once the site's copy is, or an image kept on it.
// Its tooltip is a tiny one; what it means in full is said to assistive tech.
export const SAYS = {
  study: "Available offline: this study's Python, and an image when it has a folder of them, are on this device, so the study runs without the internet.",
  site: "Available offline: this study needs nothing beyond the site, which is kept on this device.",
  image: "Available offline: this image is kept on this device, so it opens without the internet.",
};
/** @typedef {keyof typeof SAYS} OfflineWhat */
/** @param {OfflineWhat} what */
export function offlineMark(what) {
  const m = document.createElement("span");
  m.className = "offline-mark"; m.setAttribute("role", "img"); m.setAttribute("aria-label", SAYS[what]); m.dataset.help = "Available for offline";
  // an arrow into a tray: saved to this device
  setHTML(m, html`<svg viewBox="0 0 16 16" width="13" height="13" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round"><path d="M8 2.5v7M5 6.8 8 9.8l3-3"/><path d="M2.5 10.5v2.2c0 .5.4.8.8.8h9.4c.4 0 .8-.3.8-.8v-2.2"/></svg>`);
  return m;
}
// el's mark, put at its end or taken away
/**
 * @param {Element} el
 * @param {OfflineWhat} what
 * @param {boolean} on
 */
export function markOffline(el, what, on) {
  const had = el.querySelector(":scope > .offline-mark");
  if (on && !had) el.append(offlineMark(what));
  if (!on && had) had.remove();
}
