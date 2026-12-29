// The render-cost counts start from a page at rest (req/checks/render-cost): what the page's own second writes on the
// status bar at the last moment before its cadences are held still is drawn before the counts are zeroed, so that it is
// never drawn, and counted, with the action after it.
//   node web-tests/counts_from_rest_driver.mjs STUDIES
// How it works: the tests' clock in the page (real_world_clock.mjs) is given a tick as it is told to hold the cadences,
// and the frames from there to the counts' own zero are counted in the page. The extra layout itself comes only on a
// loaded machine, whose frame is late, so it is the order that is checked.
// Exits 1 on a failed check, 2 when it cannot run.
import { launch, pw } from "./harness.mjs";
import { check } from "./world.mjs";
import { counting, fromRest } from "./instruments/page_counts.mjs";
import * as teststudy from "./teststudy_render_cost.mjs";

const browser = await launch(pw), { page, close } = await teststudy.open(browser, 1, process.argv.slice(2));
await counting(page, teststudy.regions);
await page.evaluate(() => {
  const clock = window.realWorldClock, counts = window.__counts, { stillCadences } = clock, { zero } = counts;
  let frames = null;
  const frame = () => { if (frames !== null) frames++; requestAnimationFrame(frame); };
  requestAnimationFrame(frame);
  clock.stillCadences = () => { document.querySelector("#sb-cpu .v").textContent = "99%"; frames = 0; stillCadences(); };
  counts.zero = () => { window.framesFromTick ??= frames; zero(); };
});
await fromRest(page);
const drawn = await page.evaluate(() => window.framesFromTick);
await check(drawn >= 2, "the last tick is drawn before the counts are zeroed", { frames: drawn });
await close?.();
await browser.close();
