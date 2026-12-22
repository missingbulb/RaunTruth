// Drives the Google Drive dialog (web/) in headless Chromium against the Drive fake, which answers Range
// requests, listing ImageJ TIFFs: a flat three-channel image, an eight-slice stack, a TIFF with no ImageJ header
// and a run of stacks below them. Checks req/shell/drive/stacks: no row says what its file holds and no file is read in
// part for it, what a page before kept of it is dropped; opening the stack saves a 3D thumbnail at once, opening the flat
// image does not.
// Optional SHOTS: a directory for screenshots. Exits 1 on a failed check, 2 when it cannot run.
//   node web-tests/drive_shapes_driver.mjs [SHOTS]
import fs from "node:fs";
import path from "node:path";

import { pressDrive, pickRecent } from "./drive_open.mjs";
import { frames as framesOf } from "./page_frames.mjs";
import { until, orMissed, idle } from "./page_until.mjs";
import { pw, launch, check } from "./harness.mjs";
import { serveSite } from "./site_server.mjs";
import { world } from "./world.mjs";
import { image } from "./images.mjs";
import { STEP } from "./deadlines.mjs";

const [shots] = process.argv.slice(2);

// a tube crossing the stack on a slant, so a 3D view of it differs from any one slice
const tube = (k, x, y) => ((x - 60 - 16 * k) ** 2 + (y - 128) ** 2 < 400 ? 3000 : 100);
// each 256x256, its IFD first as the head a reader of the first 64 KB would have
const tiff = (name, planes, description, value) => image.tiff(name, { width: 256, planes, description, value, headFirst: true });
const MORE = tiff("d more.tif", 5, "ImageJ=1.54f\nimages=5\nslices=5\n", tube);
const FILES = [
  { image: tiff("a flat.tif", 3, "ImageJ=1.54f\nimages=3\nchannels=3\nmode=composite\n", (k, x) => 100 + k * x) },
  { image: tiff("b plain.tif", 1, null, () => 500) },
  { image: tiff("c stack.tif", 8, "ImageJ=1.54f\nimages=8\nslices=8\nunit=micron\nspacing=4\n", tube) },
  // two channels, interleaved slice by slice as ImageJ stores a hyperstack: the tube, and a square in the other
  { image: tiff("c two.tif", 8, "ImageJ=1.54f\nimages=8\nchannels=2\nslices=4\nhyperstack=true\n", (k, x, y) => (k % 2 ? (Math.abs(x - 190) < 30 && Math.abs(y - 60) < 30 ? 3000 : 100) : tube(k >> 1, x, y))) },
  // enough rows to scroll the list: the rows a scroll brings into view are what the case is about
  ...Array.from({ length: 12 }, (_, k) => ({ image: { ...MORE, name: `d more ${String(k).padStart(2, "0")}.tif` } })),
];
const { origin, server } = await serveSite({ "/web/worker.js": "" });

const browser = await launch(pw), w = world(browser, origin);
// the browser's Drive, every context's, with the folder of TIFFs; reads(): every read of one of its files' bytes since the
// test cleared them, its row and the Range asked for ("" for the whole file)
const { drive } = w, shapes = w.folder("Shapes").public();
for (const f of FILES) f.id = shapes.holds(f.image, { createdTime: "2026-10-01T10:00:00Z" }).id;
const readsFrom = 0;
const reads = () => drive.calls.slice(readsFrom).filter((c) => c.kind === "download").map((c) => ({ k: FILES.findIndex((f) => f.id === c.id), range: c.range || "" }))
  .filter((r) => r.k >= 0);
// a device remembering the folder's link, opened at the page; keys: kept before the page opens
async function start(keys = {}) {
  const device = w.visitorWithLink(shapes).keeps(keys);
  return { device, page: await device.opens(undefined, { until: "title" }) };
}
// a page that kept what each file held, as one before 2026-12-15 did
const { page } = await start({ "nor-drive-holds": JSON.stringify({ [FILES[0].id]: "2D · 3 channels" }) });

const open = async (p = page) => {
  await pressDrive(p);
  check(await p.evaluate((n) => document.querySelectorAll("#remote-list .item").length === n, FILES.length), "the dialog lists every file");
  await idle(p);
};
// a saved thumbnail as a data URL, "" before it is saved
const thumbOf = (k) => page.evaluate(async (id) => {
  const r = await (await caches.open("rauntruth-thumbs-v1")).match(new URL("drive-thumb/" + id, location.href).href);
  return r ? new Promise((ok) => { const f = new FileReader(); f.onload = () => ok(f.result); r.blob().then((b) => f.readAsDataURL(b)); }) : "";
}, FILES[k].id);
const thumbSaved = (k, timeout = STEP) => orMissed(until(page, async (id) => !!(await (await caches.open("rauntruth-thumbs-v1")).match(new URL("drive-thumb/" + id, location.href).href)), FILES[k].id, { timeout }));

try {
  await open();
  check(await page.evaluate(() => $("#remote-list").scrollHeight > 2 * $("#remote-list").clientHeight), "the list is taller than twice its view");
  await page.evaluate(() => { $("#remote-list").scrollTop = $("#remote-list").scrollHeight; });
  await framesOf(page); await idle(page);
  check(reads().length === 0, `no file is read for what it holds, whatever rows come into view: ${JSON.stringify(reads().slice(0, 3))}`);
  check(await page.evaluate(() => !document.querySelector("#remote-list .shape") && !/slices|channels|2D|3D/.test($("#remote-list").textContent)), "no row says what its file holds");
  check(await page.evaluate(() => localStorage.getItem("nor-drive-holds") === null), "what a page before kept of what each file held is dropped");
  if (shots) await page.locator("#remote-dlg").screenshot({ path: path.join(shots, "drive_shapes.png") });
  await page.evaluate(() => { $("#remote-list").scrollTop = 0; });

  // opening the stack saves its 3D thumbnail at once; opening the flat image does not (its waits for the image to show)
  await page.dblclick("#remote-list .item:nth-child(3)");
  check(await page.evaluate(() => !$("#remote-dlg").open && st.fileName === "c stack.tif"), "the stack opens, the dialog shut");
  await thumbSaved(2);
  const pic = await thumbOf(2);
  check(reads().some((r) => r.k === 2 && !r.range), "opening the stack downloads the whole file");
  check(!!pic && pic.startsWith("data:image/"), "and saves a thumbnail of it as it opens");
  const size = pic && await page.evaluate((u) => new Promise((ok) => { const i = new Image(); i.onload = () => ok([i.naturalWidth, i.naturalHeight]); i.src = u; }), pic);
  check(size && size[0] > 0 && size[0] <= 128 && size[1] <= 128, `a small picture: ${size}`);
  if (shots && pic) fs.writeFileSync(path.join(shots, "stack_preview.png"), Buffer.from(pic.split(",")[1], "base64"));
  await open();
  check(await page.evaluate(() => !!document.querySelector("#remote-list .item:nth-child(3) .pic img")), "the dialog shows it on the stack's row");
  // a two-channel stack: each channel in its own colour
  await page.dblclick("#remote-list .item:nth-child(4)");
  check(await page.evaluate(() => st.fileName === "c two.tif"), "the two-channel stack opens");
  await thumbSaved(3);
  const two = await thumbOf(3);
  const hues = two && await page.evaluate((u) => new Promise((ok) => {
    const i = new Image();
    i.onload = () => {
      const c = document.createElement("canvas"); c.width = i.naturalWidth; c.height = i.naturalHeight;
      const g = c.getContext("2d"); g.drawImage(i, 0, 0);
      const d = g.getImageData(0, 0, c.width, c.height).data; let green = 0, magenta = 0;
      for (let j = 0; j < d.length; j += 4) { if (d[j + 1] > 150 && d[j] < 80) green++; if (d[j] > 150 && d[j + 2] > 150 && d[j + 1] < 80) magenta++; }
      ok({ green, magenta });
    };
    i.src = u;
  }), two);
  check(hues && hues.green > 10 && hues.magenta > 10, `a two-channel stack's thumbnail shows one channel green and the other magenta: ${JSON.stringify(hues)}`);
  if (shots && two) fs.writeFileSync(path.join(shots, "two_preview.png"), Buffer.from(two.split(",")[1], "base64"));
  await open();
  await page.dblclick("#remote-list .item:nth-child(1)");
  check(await page.evaluate(() => st.fileName === "a flat.tif"), "the flat image opens");
  const shownFirst = (await thumbOf(0)) === "" || (await page.evaluate(() => !!st.img));
  const thumbed = await thumbSaved(0, 10000);
  check(shownFirst && thumbed, "a flat image's thumbnail is saved once it shows, never before");
} finally {
  await browser.close(); server.close();
}
