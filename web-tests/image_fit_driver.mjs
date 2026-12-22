// Drives the page (web/) in headless Chromium on TestStudy, with a stand-in worker answering from
// ANSWERS (tests/test_study_runs.py), and checks the zoom each image opens at: LARGE, larger than the view, whole in
// it; SMALL, smaller than the view, at 100% and centred; and LARGE again, after zooming in, whole in the view again.
// Exits 1 on a failed check, 2 when it cannot run.
//   node web-tests/image_fit_driver.mjs ANSWERS STUDIES LARGE.png SMALL.png
import { testWorld, mustHold, look } from "./world.mjs";

const [answers, studies, large, small] = process.argv.slice(2);
const w = await testWorld({ answers, studies });
w.studies.fromThisComputer("teststudy");

const page = await w.device().with({ deviceScaleFactor: 1 }).opens("teststudy");
// the image's place and zoom in the view once it opens; that it opened, by the status and by a size not the last image's
let last = null;
async function open(file) {
  await page.setInputFiles("#file", file);
  const o = await look(page, () => {
    const v = document.querySelector("#scroller").getBoundingClientRect(), b = document.querySelector("#base").getBoundingClientRect();
    return { status: document.querySelector("#status").textContent, zoom: st.zoom, W: st.W, H: st.H, left: b.left - v.left, right: v.right - b.right,
      top: b.top - v.top, bottom: v.bottom - b.bottom, fitsW: document.querySelector("#scroller").clientWidth, fitsH: document.querySelector("#scroller").clientHeight };
  });
  await mustHold(o.status === "Image loaded." && (!last || last.W !== o.W || last.H !== o.H), "the image opens", { status: o.status, size: [o.W, o.H], last: last && [last.W, last.H] });
  last = o;
  return o;
}
const whole = (o) => o.zoom < 1 && o.W * o.zoom <= o.fitsW + 0.5 && o.H * o.zoom <= o.fitsH + 0.5 &&
  (Math.abs(o.W * o.zoom - o.fitsW) < 1 || Math.abs(o.H * o.zoom - o.fitsH) < 1);

const big = await open(large);
await mustHold(whole(big), "an image larger than the view opens shrunk to fit it", big);
const little = await open(small);
await mustHold(little.zoom === 1 && Math.abs(little.left - little.right) <= 1 && Math.abs(little.top - little.bottom) <= 1,
  "an image smaller than the view opens at 100%, centred", little);
for (let k = 0; k < 3; k++) await page.click("#zoom-in");
const again = await open(large);
await mustHold(whole(again), "the next image opens fitted, whatever the last was zoomed to", again);

await w.end();
