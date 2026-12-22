// Drives the page (web/) in headless Chromium on TestStudy, with a stand-in worker answering from
// ANSWERS (tests/test_study_runs.py), opens CHECKER (a checkerboard of black and white pixels) and checks what the
// screen shows of it: zoomed out, the average grey of the pixels under each screen pixel; from 100% up, black and
// white squares. Exits 1 on a failed check, 2 when it cannot run.
// How it works: what is checked is the pixels the browser composites, which no element of the page holds: it takes a
// screenshot of a 40-pixel square in the middle of the view, decodes it back in the page and compares its greys with
// mid-grey zoomed out and with black or white from 100% up.
//   node web-tests/image_scaling_driver.mjs ANSWERS STUDIES CHECKER.png
import { testWorld, mustHold, frames, look } from "./world.mjs";

const [answers, studies, checker] = process.argv.slice(2);
const w = await testWorld({ answers, studies });
w.studies.fromThisComputer("teststudy");

const page = await w.device().with({ deviceScaleFactor: 1 }).opens("teststudy");
await page.setInputFiles("#file", checker);
await mustHold(await page.textContent("#status") === "Image loaded.", "the image opens", await page.textContent("#status"));
await page.mouse.move(1, 1);

// the greys the screen shows over a 40-pixel square in the middle of the view, once drawing has settled
async function onScreen() {
  await frames(page);
  const r = await look(page, () => { const s = document.querySelector("#scroller").getBoundingClientRect(); return { x: s.x + s.width / 2 - 20, y: s.y + s.height / 2 - 20 }; });
  const png = (await page.screenshot({ clip: { ...r, width: 40, height: 40 } })).toString("base64");
  return page.evaluate(async (png) => {
    const i = new Image(); i.src = "data:image/png;base64," + png; await i.decode();
    const c = new OffscreenCanvas(i.width, i.height), g = c.getContext("2d"); g.drawImage(i, 0, 0);
    const d = g.getImageData(0, 0, i.width, i.height).data, v = [];
    for (let k = 0; k < d.length; k += 4) v.push(d[k]);
    return v;
  }, png);
}
const mean = (v) => v.reduce((a, b) => a + b, 0) / v.length;

while ((await look(page, () => st.zoom)) > 0.3) await page.click("#zoom-out");
const out = await onScreen(), far = Math.max(...out.map((v) => Math.abs(v - 128)));
await mustHold(far <= 24, "zoomed out, every screen pixel is the average grey of the black and white pixels under it", { mean: mean(out), far });

while ((await look(page, () => st.zoom)) < 2) await page.click("#zoom-in");
const near = await onScreen(), sharp = near.filter((v) => v < 8 || v > 247).length / near.length;
await mustHold(sharp > 0.95, "from 100% up, each image pixel is a sharp black or white square", { sharp, zoom: await look(page, () => st.zoom) });

await w.end();
