// The tab the page is shown in and the site's service worker, as the page reads them. The tab: document.hidden and
// document.visibilityState read as the browser's own until a test hides or shows it (world.mjs: tabHidden(page),
// tabShown(page)), which also fires visibilitychange, as a browser does when its tab is switched. The worker: on a
// device withStandInWorker() (world.mjs), navigator.serviceWorker is a stand-in that is ready and in control at once
// and answers the page's ask for the site's copy at once, up to date, counting each ask; any other message it takes
// and leaves. Elsewhere it is the browser's own, which the world takes away from a device not withWorker().
//   window.tabAndWorker        { hidden: null (as the browser says) | true | false, standIn, siteAsks }
export const TAB_AND_WORKER = () => {
  if (window.tabAndWorker) return;
  const tab = { hidden: null, standIn: false, siteAsks: 0 };
  Object.defineProperty(window, "tabAndWorker", { value: tab });
  const doc = Document.prototype;
  const hidden = Object.getOwnPropertyDescriptor(doc, "hidden"), state = Object.getOwnPropertyDescriptor(doc, "visibilityState");
  Object.defineProperty(doc, "hidden", { configurable: true, get() { return tab.hidden ?? hidden.get.call(this); } });
  Object.defineProperty(doc, "visibilityState", { configurable: true,
    get() { return tab.hidden === null ? state.get.call(this) : tab.hidden ? "hidden" : "visible"; } });

  const own = Object.getOwnPropertyDescriptor(Navigator.prototype, "serviceWorker");
  if (!own) return;
  let container;
  const standIn = () => {
    if (container) return container;
    const heard = new EventTarget();
    const active = { postMessage(m) {
      if (m?.type !== "site") return;
      tab.siteAsks++;
      queueMicrotask(() => heard.dispatchEvent(new MessageEvent("message", { data: { type: "site", files: 0, cache: "site-test" } })));
    } };
    container = { ready: Promise.resolve({ active }), controller: active, register: async () => ({ active }),
      addEventListener: (t, f, o) => heard.addEventListener(t, f, o), removeEventListener: (t, f, o) => heard.removeEventListener(t, f, o) };
    return container;
  };
  Object.defineProperty(Navigator.prototype, "serviceWorker", { configurable: true, enumerable: own.enumerable,
    get() { return tab.standIn ? standIn() : own.get.call(this); } });
};

export const fakeTabAndWorker = (ctx) => ctx.addInitScript(TAB_AND_WORKER);
