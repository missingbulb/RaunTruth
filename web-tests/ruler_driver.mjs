// Drives the page (web/) in headless Chromium on TestStudy, with a stand-in worker answering from
// ANSWERS (tests/test_study_runs.py) and the pixel size SCALE gives, and checks the ruler: dragging shows the
// reach as a circle, the drop leaves the ruler alone with its distance, in µm from the pixel's width and height
// each on its own axis or in pixels without a scale; a click measures nothing; the image pans once the ruler
// is down; zoom keeps it on its points; the button again, or another image, takes it away. Optional SHOTS: a
// directory for screenshots. Exits 1 on a failed check, 2 when it cannot run.
//   node web-tests/ruler_driver.mjs ANSWERS IMAGE.png STUDIES [SHOTS]
import fs from "node:fs";
import { testWorld, mustHold, image as drawn, shot as shotOf, look, act, idle } from "./world.mjs";

const [answers, image, studies, shots] = process.argv.slice(2);
const A = JSON.parse(fs.readFileSync(answers, "utf8")), plane = Buffer.from(A.images, "base64");
let scale = [null, null]; // the pixel's width and height in µm the image opens with, null for a file without a scale
const w = await testWorld({ answers, studies, opensImages: true, serves: {
  "/web/answers.json": () => JSON.stringify({ ...A, opened: { ...A.opened, um: scale[0], um_y: scale[1] } }),
} });
w.studies.fromThisComputer("teststudy");
const shot = (page, name) => shotOf(page, shots, name, "#view");
// TestStudy's image as an ImageJ TIFF recording a pixel um[0] µm wide and um[1] µm tall
const scaledImage = (um) => {
  const t = drawn.tiff("squares.tif", { width: A.opened.W, height: A.opened.H, bps: 1, value: (k, x, y) => plane[y * A.opened.W + x],
    resolution: um.map((side) => [1e6, Math.round(side * 1e6)]), description: "ImageJ=1.54f\nunit=micron\n" });
  return { name: t.name, mimeType: t.mimeType, buffer: t.bytes };
};

// the page on TestStudy with an image open; um: [width, height] of a pixel in µm, or nothing for a file without a scale
async function open(um) {
  scale = um || [null, null];
  const page = await w.device().opens("teststudy");
  await page.setInputFiles("#file", um ? scaledImage(um) : image);
  await mustHold(await page.textContent("#status") === "Image loaded.", "the image opens", await page.textContent("#status"));
  return page;
}
// where an image point is on the screen
const screen = (page, x, y) => look(page, ([x, y]) => {
  const r = document.querySelector("#base").getBoundingClientRect();
  // a whole CSS pixel, as every engine can place the pointer: WebKit moves it to whole pixels only
  return [Math.round(r.left + x * st.zoom), Math.round(r.top + y * st.zoom)];
}, [x, y]);
const ruler = (page) => look(page, () => ({
  pressed: document.querySelector("#ruler-btn").getAttribute("aria-pressed"),
  circles: document.querySelectorAll("#ruler circle").length, paths: document.querySelectorAll("#ruler path").length,
  text: document.querySelector("#ruler text")?.textContent ?? null,
  // the ruler's ends, back in image pixels
  ends: (() => { const d = document.querySelector("#ruler path")?.getAttribute("d"); if (!d) return null; return d.match(/-?[\d.]+/g).slice(0, 4).map((v) => Math.round(+v / st.zoom)); })(),
}));
// zoomed in n steps, the image's top left corner in view
async function zoomIn(page, n) {
  for (let k = 0; k < n; k++) await page.click("#zoom-in");
  await act(page, () => document.querySelector("#scroller").scrollTo(0, 0));
}
async function measure(page, [x1, y1], [x2, y2], during) {
  const a = await screen(page, x1, y1), b = await screen(page, x2, y2);
  await page.mouse.move(...a); await page.mouse.down();
  await page.mouse.move((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, { steps: 3 }); await page.mouse.move(...b, { steps: 3 });
  if (during) await during();
  await page.mouse.up();
}

// a pixel 0.2 µm wide and 0.5 µm tall: 30 px across and 20 down is 6 µm by 10 µm, 11.7 µm
{
  const page = await open([0.2, 0.5]);
  // in far enough that the image is larger than the view, so a drag that is not a measure would pan it
  await zoomIn(page, 11);
  await page.click("#ruler-btn");
  await mustHold((await ruler(page)).pressed === "true", "the Ruler button arms the ruler");
  const scroll = await look(page, () => [document.querySelector("#scroller").scrollLeft, document.querySelector("#scroller").scrollTop]);
  // up and to the left from the corner in view: the way a drag that slipped through to the pan would scroll
  await measure(page, [40, 30], [10, 10], async () => {
    const r = await ruler(page); await shot(page, "ruler-dragging");
    await mustHold(r.circles > 0 && r.text === "11.7 µm", "dragging shows the reach as a circle and the distance so far", r);
  });
  let r = await ruler(page); await shot(page, "ruler-dropped");
  await mustHold(r.circles === 0 && r.paths > 0 && r.text === "11.7 µm", "the drop leaves the ruler, not the circle, with its distance from each axis's own pixel size", r);
  await mustHold(r.ends.join() === "40,30,10,10", "the ruler lies between the two points", r.ends);
  const after = await look(page, () => [document.querySelector("#scroller").scrollLeft, document.querySelector("#scroller").scrollTop]);
  await mustHold(after.join() === scroll.join(), "measuring does not pan the image", [scroll, after]);

  await zoomIn(page, 1);
  r = await ruler(page);
  await mustHold(r.ends.join() === "40,30,10,10" && r.text === "11.7 µm", "zoom keeps the ruler on its points", r);

  // once down, a drag pans again and leaves the ruler as it is
  const sc = await look(page, () => { const r = document.querySelector("#scroller").getBoundingClientRect(); return { x: r.x, y: r.y, width: r.width, height: r.height }; });
  const before = await look(page, () => document.querySelector("#scroller").scrollLeft);
  await page.mouse.move(sc.x + sc.width / 2, sc.y + sc.height / 2); await page.mouse.down();
  await page.mouse.move(sc.x + sc.width / 2 - 60, sc.y + sc.height / 2, { steps: 5 }); await page.mouse.up();
  const panned = await look(page, () => document.querySelector("#scroller").scrollLeft);
  r = await ruler(page);
  await mustHold(panned !== before && r.text === "11.7 µm" && r.circles === 0, "with the ruler down, dragging pans the image and keeps the ruler", { before, panned, r });

  await page.click("#ruler-btn");
  r = await ruler(page);
  await mustHold(r.pressed === "false" && r.paths === 0 && r.text === null, "the Ruler button again takes the ruler away", r);

  // a click is no measure: the ruler stays armed with nothing on the image
  await page.click("#ruler-btn");
  await act(page, () => document.querySelector("#scroller").scrollTo(0, 0));
  const p = await screen(page, 20, 20); await page.mouse.click(...p);
  r = await ruler(page);
  await mustHold(r.pressed === "true" && r.paths === 0, "a click with no drag measures nothing and keeps the ruler armed", r);

  await measure(page, [10, 10], [40, 30]);
  await page.setInputFiles("#file", scale[0] ? scaledImage(scale) : image);
  await mustHold(await page.textContent("#status") === "Image loaded.", "the image opens", await page.textContent("#status"));
  r = await ruler(page);
  await mustHold(r.pressed === "false" && r.paths === 0, "another image takes the ruler away", r);
}

// the study coming in again on the same image, by New, keeps the ruler where it lies
{
  const page = await open([0.2, 0.5]);
  await page.click("#ruler-btn");
  await measure(page, [10, 10], [40, 30]);
  const was = await ruler(page);
  await page.click("#annotate-scratch");
  await page.waitForFunction(() => document.querySelector("#run").checkVisibility());
  await idle(page);
  const r = await ruler(page);
  await mustHold(was.text === "11.7 µm" && r.pressed === "true" && r.text === was.text && r.ends.join() === was.ends.join(), "New keeps the ruler on the image", { was, r });
}
// a file without a scale: the same ruler is 36.1 px
{
  const page = await open();
  await page.click("#ruler-btn");
  await measure(page, [10, 10], [40, 30]);
  const r = await ruler(page);
  await mustHold(r.text === "36.1 px", "without a scale the distance is in pixels", r);
}
await w.end();
