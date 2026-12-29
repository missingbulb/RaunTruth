// A new tab or window the page opens (window.open): each opening is kept, with its address and target, and nothing
// opens, so a test reads what the page meant to open through the world (opened(page)) without a tab to wait for. A
// device that opensTabs() (world.mjs) has them open as well, for a case following the page into the new tab. The
// fakes' own windows (Google's sign-in window) open through window.openForReal, as the browser's own.
//   window.openedTabs          [{ url, target }], oldest first
export const NEW_TABS = () => {
  if (window.openedTabs) return;
  const native = window.open.bind(window), opened = [];
  Object.defineProperty(window, "openedTabs", { value: opened });
  Object.defineProperty(window, "openForReal", { value: native });
  window.open = (url, target, features) => {
    opened.push({ url: url == null ? null : String(url), target: target ?? null });
    return window.opensTabs ? native(url, target, features) : null;
  };
};

export const fakeNewTabs = (ctx) => ctx.addInitScript(NEW_TABS);
