// Drives the page (web/) in headless Chromium on TestStudy, with a stand-in worker, on a phone's width of 390 px, which the
// page does not support (req/shell/browsers/supported): the empty viewer's tip card and the status bar reach past the
// screen's right edge, as they do today.
// Exits 1 on a failed check, 2 when it cannot run.
//   node web-tests/phone_width_driver.mjs ANSWERS STUDIES
import { EARLY } from "./early_messages.mjs";
import { pw, launch, check } from "./harness.mjs";
import { world } from "./world.mjs";
import { serveSite } from "./site_server.mjs";
import { until } from "./page_until.mjs";

const [answers, studies] = process.argv.slice(2);
const STAND_IN = `
const A = await (await fetch("answers.json")).json();
postMessage({ type: "ready", info: A.ready.teststudy, heap: 0, files: 0 });`;
const { origin, server } = await serveSite({
  "/web/worker.js": EARLY + STAND_IN,
  "/web/answers.json": { file: answers },
  "/web/studies.json": { file: studies },
});
const browser = await launch(pw), w = world(browser, origin);
const done = async (code) => { await browser.close(); server.close(); process.exit(code); };

const WIDTH = 390;
const page = await w.device().with({ viewport: { width: WIDTH, height: 844 } }).opens("teststudy");
await until(page, () => document.querySelector("#status")?.textContent.startsWith("Ready"));
// how far past the screen's right edge each control reaches, in CSS pixels, of those on show
const past = await page.evaluate((width) => Object.fromEntries(["#idle-tip-next", "#idle-tip-close", "#idle-tip-off", "#sb-version"]
  .map((s) => [s, document.querySelector(s)]).filter(([, e]) => e?.checkVisibility())
  .map(([s, e]) => [s, Math.round(e.getBoundingClientRect().right - width)])), WIDTH);
check(Object.values(past).some((d) => d > 0), "at 390 px some of the tip card's and the status bar's controls reach past the right edge", past);
await page.context().close();
await done(0);
