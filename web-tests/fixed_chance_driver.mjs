// Drives the page (web/) in headless Chromium on TestStudy, with a stand-in worker, and checks req/checks/fixed-chance:
// what the page picks at random, the tip its empty viewer opens on, is the same on every fresh device of a test.
// Exits 1 on a failed check, 2 when it cannot run.
//   node web-tests/fixed_chance_driver.mjs ANSWERS STUDIES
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

const firsts = [];
for (let k = 0; k < 4; k++) {
  const page = await w.device().opens("teststudy");
  await until(page, () => document.querySelector("#idle-tip")?.dataset.tip);
  firsts.push(await page.evaluate(() => document.querySelector("#idle-tip").dataset.tip));
  await page.context().close();
}
check(new Set(firsts).size === 1, "four fresh devices open the empty viewer on the same tip, the page's chance fixed", firsts);
await done(0);
