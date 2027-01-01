// Whether the page reaches the internet (req/shell/offline/default), on both pages: with no network the page says Offline on the
// status bar's online icon, and each control marked data-needs-network says so and does nothing. No network is the browser saying so,
// or the site not answering, which the page that keeps the site's copy learns from the service worker and tells through unreached().
"use strict";
import { owning } from "./redrawn.js";

// the event each part of the page follows the network by, fired on window as it goes or comes back: detail {online}
export const CONNECTION = "rauntruth-connection";

const NEEDS = "[data-needs-network]", WHY = "Needs the internet: you are offline.";
// each control under root marked data-needs-network says it cannot work while off, and says its own again once on
/** @param {ParentNode} root @param {boolean} off */
export function holdNeeds(root, off) {
  for (const el of /** @type {NodeListOf<HTMLElement>} */ (root.querySelectorAll(NEEDS))) {
    if (off && el.dataset.onlineTitle === undefined) { el.dataset.onlineTitle = el.dataset.help ?? ""; el.dataset.help = WHY; el.setAttribute("aria-disabled", "true"); }
    if (!off && el.dataset.onlineTitle !== undefined) {
      if (el.dataset.onlineTitle) el.dataset.help = el.dataset.onlineTitle; else delete el.dataset.help;
      delete el.dataset.onlineTitle; el.removeAttribute("aria-disabled");
    }
  }
}
// while offline, a press of one does nothing
/** @param {() => boolean} off */
export const blockNeeds = (off) => document.addEventListener("click", (e) => {
  if (off() && /** @type {Element} */ (e.target).closest?.(NEEDS)) { e.preventDefault(); e.stopImmediatePropagation(); }
}, true);

// an attribute the hold on a control owns while it lasts, for what puts the page back to leave as it is
const HOLD = new Set(["data-help", "aria-disabled", "data-online-title"]);
/** @type {(el: HTMLElement | SVGElement, what: string | Element) => boolean} */
export const holdOwns = (el, what) => el.dataset.onlineTitle !== undefined && typeof what === "string" && HOLD.has(what);
owning((el, what) => (el instanceof HTMLElement || el instanceof SVGElement) && holdOwns(el, what));

// online: the status bar's icon, and its help in each state, {online, offline}; net, and netOffline: the network meter, where the
// page has one, and its help while offline
/**
 * @param {{online: HTMLElement, says: {online: string, offline: string}, net?: HTMLElement | null, netOffline?: string}} options
 * @returns {{isOffline: () => boolean, unreached: (v: unknown) => void}}
 */
export function connection({ online, says, net = null, netOffline = "" }) {
  let unreachedNow = false;
  const isOffline = () => !navigator.onLine || unreachedNow;
  const netTitle = net?.dataset.help;
  /** @type {boolean | null} */
  let was = null;
  const mark = () => {
    const off = isOffline();
    if (was !== null && off !== was) dispatchEvent(new CustomEvent(CONNECTION, { detail: { online: !off } }));
    was = off;
    document.documentElement.classList.toggle("offline", off);
    if (net) net.dataset.help = off ? netOffline : netTitle;
    online.dataset.help = off ? says.offline : says.online;
    holdNeeds(document, off);
    for (const el of /** @type {NodeListOf<HTMLElement>} */ (document.querySelectorAll(NEEDS))) {
      // in the avatar's menu a held action carries the status bar's offline icon
      const badge = el.querySelector(":scope > .offline-mark");
      if (off && !badge && el.closest("#user-menu")) { const b = /** @type {Element} */ (/** @type {Element} */ (online.querySelector(".off")).cloneNode(true)); b.setAttribute("class", "offline-mark"); el.prepend(b); }
      if (!off && badge) badge.remove();
    }
  };
  // what is drawn while offline says so too
  new MutationObserver(() => { if (isOffline()) mark(); }).observe(document.body, { childList: true, subtree: true });
  addEventListener("online", mark);
  addEventListener("offline", mark);
  mark();
  // the service worker, which fetches for the page, says when the site stops or starts answering
  /** @param {unknown} v */
  const unreached = (v) => { if (!!v !== unreachedNow) { unreachedNow = !!v; mark(); } };
  navigator.serviceWorker?.addEventListener("message", (e) => { if (e.data?.type === "reach") unreached(e.data.unreached); });
  blockNeeds(isOffline);
  return { isOffline, unreached };
}
