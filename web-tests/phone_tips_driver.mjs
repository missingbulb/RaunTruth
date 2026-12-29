// Drives the page (web/) in headless Chromium on TestStudy, with a stand-in worker, on a phone's width of 390 px, which the
// page does not support (req/shell/browsers/supported): the empty viewer's tip card and the status bar reach past the
// screen's right edge, as they do today.
// Exits 1 on a failed check, 2 when it cannot run.
//   node web-tests/phone_tips_driver.mjs ANSWERS STUDIES
import { testWorld, check, look } from "./world.mjs";

const [answers, studies] = process.argv.slice(2);
const w = await testWorld({ answers, studies });

const WIDTH = 390;
const page = await w.device().with({ viewport: { width: WIDTH, height: 844 } }).opens("teststudy");
// how far past the screen's right edge each control reaches, in CSS pixels, of those on show
const past = await look(page, (width) => Object.fromEntries(["#idle-tip-next", "#idle-tip-close", "#idle-tip-off", "#sb-version"]
  .map((s) => [s, document.querySelector(s)]).filter(([, e]) => e?.checkVisibility())
  .map(([s, e]) => [s, Math.round(e.getBoundingClientRect().right - width)])), WIDTH);
check(Object.values(past).some((d) => d > 0), "at 390 px some of the tip card's and the status bar's controls reach past the right edge", past);
await w.end();
