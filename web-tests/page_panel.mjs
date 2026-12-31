// A study's panel in the left bar, or its image browser in the Open Image dialog, which runs in a frame of its own (req/shell/study/sandbox/panels), acted on and read
// as the page is: what is asked of it goes to the frame it has when asked, the study's part come in, so one handle
// serves over a study that comes in again; and an action in it ends, as one on the page does, once the page's work has.
//   const tasks = panel(page, "tasks");              or "summary"
//   await tasks.click("#fx-done");
//   await until(tasks, () => document.querySelector("#fx-done").checked);
//   for (const [which, own] of await panels(page)) ...     the panels the study on show has, for an instrument reading them all
import { settled } from "./page_acts.mjs";

const ACTS = new Set(["click", "dblclick", "fill", "press", "check", "uncheck", "setInputFiles", "selectOption", "tap", "type"]);
// what gives a part of the panel rather than asking it something: at once, found again as it is used
const PARTS = new Set(["locator", "getByRole", "getByText", "getByLabel"]);

export const panels = async (page) => (await page.evaluate(() => ["tasks", "summary"].filter((k) => document.querySelector(`#${k}-panel iframe`)))).map((k) => [k, panel(page, k)]);

export function panel(page, which, settling = true) {
  const outer = which === "browser" ? "#remote-dlg [data-study-panel] > iframe" : `#${which}-panel iframe`;
  const within = async (at, sel) => (await at.waitForSelector(sel, { state: "attached" })).contentFrame();
  const frame = async () => {
    const own = await within(await within(page, outer), "iframe");
    await own.waitForSelector("body > *", { state: "attached" });
    return own;
  };
  return new Proxy({}, { get: (_, k) => {
    if (k === "then") return undefined;
    if (k === "page") return () => page;
    if (k === "unsettled") return () => panel(page, which, false);
    if (PARTS.has(k)) { const at = page.frameLocator(outer).frameLocator("iframe"); return at[k].bind(at); }
    return async (...a) => {
      const own = await frame(), r = await own[k](...a);
      if (!settling || !ACTS.has(k)) return r;
      // what the action said reaches the page as a message, which a frame drawn there leaves the time for; the image
      // browser's action may close its dialog, and a frame not shown draws none, so there the page's frame is waited for
      await (which === "browser" ? page : own).evaluate(() => new Promise(requestAnimationFrame)).catch(() => {});
      await settled(page);
      return r;
    };
  } });
}
