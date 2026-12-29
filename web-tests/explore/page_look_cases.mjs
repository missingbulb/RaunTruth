// What page_look.mjs reads of a page it is handed, on pages drawn here for each case: a link wrapped over two lines is
// one a person can press, and of two modal dialogs the one opened last is the one in scope. Exits 1 on a failure.
//   node web-tests/explore/page_look_cases.mjs
import { pw, launch, check } from "../harness.mjs";
import { look } from "./page_look.mjs";

const browser = await launch(pw), page = await browser.newPage({ viewport: { width: 400, height: 300 } });
// (the link longer than its paragraph is wide, in whatever font the engine draws it, so it wraps on each)
await page.setContent(`<p style="width: 240px; font: 16px/40px sans-serif">Help others by <a href="https://example.org/">starring it on the site every single day</a>.</p>`);
const link = (await look(page)).controls.find((c) => c.tag === "a");
check(link?.reachable === true && (await page.evaluate(() => document.querySelector("a").getClientRects().length)) === 2,
  "a link wrapped over two lines is one a person can press", link);

// the one opened last stands first in the page, as the Prepare for Offline box before Resource Usage
await page.setContent(`<dialog id="over" style="width: 120px; height: 80px"><button>Over</button></dialog>
  <dialog id="under" style="width: 300px; height: 200px"><button>Under</button></dialog>`);
await page.evaluate(() => { document.querySelector("#under").showModal(); document.querySelector("#over").showModal(); });
const now = await look(page);
check(now.modal === "#over" && now.controls.find((c) => c.text === "Over")?.inScope && !now.controls.find((c) => c.text === "Under")?.inScope,
  "of two modal dialogs, the one opened last, later in the page or not, is the one whose controls can be used", now.modal);
await browser.close();
