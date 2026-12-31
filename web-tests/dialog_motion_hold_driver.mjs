// Drives the page (web/) in headless Chromium, with a worker that never answers, and checks that the button a dialog
// would grow out of is not kept once its part of the page is gone: a pressed button that leaves the document is
// collected before any next click. Exits 1 on a failed check, 2 when it cannot run.
//   node web-tests/dialog_motion_hold_driver.mjs
// How it works: a WeakRef of the test's own is the one thing left pointing at the pressed button once its part is
// removed; Chromium is then made to collect garbage over DevTools (instruments/page_counts.mjs's cdpOf) and the
// WeakRef read: kept means something of the page still holds the button.
import { pw, launch, mustHold } from "./harness.mjs";
import { cdpOf } from "./instruments/page_counts.mjs";
import { serveSite } from "./site_server.mjs";
import { world } from "./world.mjs";

const { origin, server } = await serveSite({
  "/web/python_worker.js": "",
  "/web/version_history.json": "[]",
});

const browser = await launch(pw), w = world(browser, origin);
const page = await w.device().opens(undefined, { until: "none" });
await page.waitForFunction(() => $("#sb-version").textContent);

// a part of the page with a button in it, pressed, then replaced; only a WeakRef of the test's own still points at it
await page.evaluate(() => {
  const part = document.createElement("div");
  part.id = "replaced";
  part.innerHTML = "<button type=button data-log=press>Press</button>";
  document.body.append(part);
});
await page.click("#replaced button");
await page.evaluate(() => {
  const part = $("#replaced");
  window.pressedOnce = new WeakRef(part.querySelector("button"));
  part.remove();
});
await (await cdpOf(page)).send("HeapProfiler.collectGarbage");
const kept = await page.evaluate(() => window.pressedOnce.deref() !== undefined);
await mustHold(!kept, "a pressed button whose part of the page was replaced is not kept until the next click", { kept });

await browser.close();
server.close();
process.exit(0);
