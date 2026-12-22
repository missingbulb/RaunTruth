// Drives the Open Image dialog (web/) in headless Chromium against a stand-in Drive API that serves
// IMAGE... (each given the id the test gave its ready-made thumbnail, dialogfile<k>) and one image the lab's list lacks from NoR's
// folder, all in its index: a click only selects a row, Open loads the selection, and thumbnails come from the study's ready-made ones (served from THUMBS, a
// stand-in driveThumbs folder) or one saved when an image was opened, never from Drive.
// Prints what it measured; exits 1 when something is wrong, 2 when it cannot run. With SHOT, also saves a
// screenshot of the dialog there.
//   node studies/nor/web-tests/drive_dialog_driver.mjs SHOT|- THUMBS IMAGE...
// How it works: past the dialog's own acts, two things are read inside the page: a thumbnail's colours, drawn onto a
// canvas there, and the thumbnail the page saves of an opened image, made by handing the page's own saving hook an
// image set into its state (no worker runs to open one) and read back from the browser's cache. Drive's fake counts
// the downloads, whole or in pieces, so that no thumbnail comes from Drive.
import fs from "node:fs";
import path from "node:path";

import { testWorld, look, until } from "../../../web-tests/world.mjs";

const [shot, thumbs, ...images] = process.argv.slice(2);

const w = await testWorld({ serves: { "/studies/nor/ready-thumbs/": { dir: thumbs } } });
w.studies.edit("nor", (m) => ({ ...m, driveThumbs: "ready-thumbs/" }));
// the deploy with a Google key
w.site.withoutGoogleClient();
const done = async (code, why) => { if (why) console.error(why); await w.end(); process.exit(code); };
// the browser's Drive, every context's: the lab's images and one it lacks, in NoR's index
const slides = w.folder("Slides").public(), at = { createdTime: "2026-10-01T10:00:00Z" };
w.studies.rootedAt("nor", slides);
const files = images.map((p, k) => slides.holds({ name: path.basename(p), mimeType: "image/tiff", bytes: fs.readFileSync(p) },
  { id: `dialogfile${String(k).padStart(10, "0")}`, ...at }));
const stranger = slides.holds({ name: "Not in the lab's list.tif", mimeType: "image/tiff", bytes: files[0].bytes }, at);
slides.indexes([...files, stranger].map((f) => ({ id: f.id, name: f.name, folder: slides.id, path: ["Slides"], size: f.bytes.length, sha: null, modified: null })));
// what the page took from Drive: per file, how often the whole file and how often a piece of it
const asked = (id) => { const c = w.driveCalls().filter((x) => x.kind === "download" && x.id === id); return { whole: c.filter((x) => !x.range).length, pieces: c.filter((x) => x.range).length }; };
// a device opened at NoR Finder
async function start() {
  const page = await w.device().with({ viewport: { width: 1280, height: 900 } }).opens("nor", { until: "none" });
  await look(page, () => window.worldCached);
  return page;
}
const page = await start();
await page.click("#load-remote");
await until(page, (n) => document.querySelectorAll("#remote-list .item").length === n, files.length + 1).catch((e) => console.error("not seen: " + e.message.split("\n")[0]));
const rows = await look(page, () => [...document.querySelectorAll("#remote-list .item")].map((e) => e.querySelector(".name").textContent));
console.log("rows:", rows.join(" | "));
if (rows.length !== files.length + 1) await done(1, `expected ${files.length + 1} rows`);

// the lab's images show the site's thumbnails, the other none, and nothing is read from Drive
await page.waitForFunction((n) => document.querySelectorAll("#remote-list .item .pic img").length === n, files.length);
const pics = await look(page, () => [...document.querySelectorAll("#remote-list .item")].map((r) => [r.dataset.id, r.querySelector(".pic img")?.naturalWidth || 0]));
console.log("thumbnail widths:", JSON.stringify(pics));
if (pics.find(([id]) => id === stranger.id)[1]) await done(1, "an image the lab's list lacks has a thumbnail");
if ([...files, stranger].some((f) => asked(f.id).whole)) await done(1, "thumbnails were read from Drive");
// a colour thumbnail: its three colours differ
const colour = await page.evaluate(() => {
  const i = document.querySelector("#remote-list .item .pic img"), c = document.createElement("canvas"); c.width = i.naturalWidth; c.height = i.naturalHeight;
  const x = c.getContext("2d"); x.drawImage(i, 0, 0); const d = x.getImageData(0, 0, c.width, c.height).data;
  let rg = 0, gb = 0; for (let j = 0; j < d.length; j += 4) { rg += Math.abs(d[j] - d[j + 1]); gb += Math.abs(d[j + 1] - d[j + 2]); }
  return [rg, gb].map((v) => v / (d.length / 4));
});
console.log("mean |r-g|, |g-b|:", colour.map((v) => v.toFixed(1)).join(", "));
if (Math.min(...colour) < 5) await done(1, "the thumbnail is not in colour");

// a click selects and loads nothing; Open waits for a selection
if (!(await look(page, () => document.querySelector("#remote-open").disabled))) await done(1, "Open is on with nothing selected");
await page.click("#remote-list .item:nth-child(2)");
const selected = await look(page, () => [...document.querySelectorAll("#remote-list .item")].map((e) => e.getAttribute("aria-selected")));
if (selected.join() !== rows.map((_, k) => String(k === 1)).join()) await done(1, "a click did not select just that row: " + selected);
if (!(await look(page, () => document.querySelector("#remote-dlg").open)) || asked(files[0].id).whole) await done(1, "a click loaded the image");
if (shot && shot !== "-") await page.locator("#remote-dlg").screenshot({ path: shot });

// Open loads the selected image
await page.click(`#remote-list .item[data-id="${files[0].id}"]`);
await page.click("#remote-open");
if (await look(page, () => document.querySelector("#remote-dlg").open)) await done(1, "Open left the dialog open");
// Open ends once the page's work for it has: the image's download asked for by then
if (!asked(files[0].id).whole) await done(1, "Open did not load the image");
console.log("select and Open work");

// an opened image keeps its thumbnail in the browser, shown next time without a download
await page.evaluate((id) => { st.W = 8; st.H = 8; const v = (k) => Uint8Array.from({ length: 64 }, (_, i) => (i * k) % 256); st.img = { planes: Uint8Array.from([...v(3), ...v(5), ...v(7)]), n: 3 }; shellForTests.saveThumb(id); }, stranger.id);
await until(page, async (url) => !!(await (await caches.open("rauntruth-thumbs-v1")).match(url)), `${w.origin}/web/drive-thumb/${stranger.id}`);
const kept = await page.evaluate(async () => {
  const c = await caches.open("rauntruth-thumbs-v1");
  return Promise.all((await c.keys()).map(async (q) => {
    const r = await c.match(q), b = new Uint8Array(await r.arrayBuffer());
    return { url: q.url, headers: Object.fromEntries(r.headers), bytes: btoa(Array.from(b, (x) => String.fromCharCode(x)).join("")) };
  }));
});
console.log("thumbnails kept:", kept.map((t) => t.url.split("/").pop()).join(" | "));
if (!kept.some((t) => t.url.endsWith(stranger.id) && /jpeg/.test(t.headers["content-type"]))) await done(1, "the saved thumbnail was not kept in the browser");

await done(0);
