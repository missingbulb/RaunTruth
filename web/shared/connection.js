// Whether the page reaches the internet (req/shell/offline/default), on both pages: with no network the page says Offline on the
// status bar's online icon, and each control marked data-needs-network says so and does nothing. No network is the browser saying so,
// or the site not answering, which the page that keeps the site's copy learns from the service worker and tells through unreached().
"use strict";

// the event each part of the page follows the network by, fired on window as it goes or comes back: detail {online}
export const CONNECTION = "nor-connection";

// an attribute the hold on a control owns while it lasts, for what puts the page back to leave as it is
const HOLD = new Set(["data-help", "aria-disabled", "data-online-title"]);
export const holdOwns = (el, name) => el.dataset.onlineTitle !== undefined && HOLD.has(name);

// online: the status bar's icon, and its help in each state, {online, offline}; net, and netOffline: the network meter, where the
// page has one, and its help while offline
export function connection({ online, says, net = null, netOffline = "" }) {
  const NEEDS = "[data-needs-network]", WHY = "Needs the internet: you are offline.";
  let unreachedNow = false;
  const isOffline = () => !navigator.onLine || unreachedNow;
  const netTitle = net?.dataset.help;
  let was = null;
  const mark = () => {
    const off = isOffline();
    if (was !== null && off !== was) dispatchEvent(new CustomEvent(CONNECTION, { detail: { online: !off } }));
    was = off;
    document.documentElement.classList.toggle("offline", off);
    if (net) net.dataset.help = off ? netOffline : netTitle;
    online.dataset.help = off ? says.offline : says.online;
    for (const el of document.querySelectorAll(NEEDS)) {
      if (off && el.dataset.onlineTitle === undefined) { el.dataset.onlineTitle = el.dataset.help ?? ""; el.dataset.help = WHY; el.setAttribute("aria-disabled", "true"); }
      if (!off && el.dataset.onlineTitle !== undefined) {
        if (el.dataset.onlineTitle) el.dataset.help = el.dataset.onlineTitle; else delete el.dataset.help;
        delete el.dataset.onlineTitle; el.removeAttribute("aria-disabled");
      }
      // in the avatar's menu a held action carries the status bar's offline icon
      const badge = el.querySelector(":scope > .offline-mark");
      if (off && !badge && el.closest("#user-menu")) { const b = online.querySelector(".off").cloneNode(true); b.setAttribute("class", "offline-mark"); el.prepend(b); }
      if (!off && badge) badge.remove();
    }
  };
  // what is drawn while offline says so too
  new MutationObserver(() => { if (isOffline()) mark(); }).observe(document.body, { childList: true, subtree: true });
  addEventListener("online", mark);
  addEventListener("offline", mark);
  mark();
  // the service worker, which fetches for the page, says when the site stops or starts answering
  const unreached = (v) => { if (!!v !== unreachedNow) { unreachedNow = !!v; mark(); } };
  navigator.serviceWorker?.addEventListener("message", (e) => { if (e.data?.type === "reach") unreached(e.data.unreached); });
  document.addEventListener("click", (e) => {
    if (isOffline() && e.target.closest?.(NEEDS)) { e.preventDefault(); e.stopImmediatePropagation(); }
  }, true);
  return { isOffline, unreached };
}
