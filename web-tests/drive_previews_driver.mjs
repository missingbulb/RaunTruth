// Drives the Google Drive dialog (web/) in headless Chromium against the Drive fake serving the folder
// IMAGES, its RaunTruth-previews.tiff among them, each file with its SHA-256 where a request's fields ask, as
// Drive gives it. Checks req/shell/drive/previews: the file is not listed and is downloaded once; the images it covers show their
// preview and what they hold with no read of their own, a stack turning while the pointer is over its row; one
// it lacks, or one changed since it was made, is read as without it; a page opened with the copy kept reads it, and
// a new file on Drive is downloaded again; Manage storage counts it with its study's thumbnails. Drive's own small picture
// (req/shell/drive/dialog) shows for every photo, the file's picture of one ignored, and never for a TIFF, which may be a stack;
// the log tells each one fetched (req/shell/report/drive-log).
// How it works: pixels are read in the page, a canvas drawn from a row's preview for its colour and the turning stack's
// canvas as data URLs compared frame to frame; quiet() waits on the browser's finished requests and Drive's calls in
// flight until no read is on its way. The world has no reader of a picture's pixels, so these are made raw.
// Optional SHOTS: a directory for screenshots. Exits 1 on a failed check, 2 when it cannot run.
//   node web-tests/drive_previews_driver.mjs IMAGES [SHOTS]
import { createHash } from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { testWorld, pressDrive, frames as framesOf, check, orMissed, until, look, shot } from "./world.mjs";
import { untilHeard } from "./page_until.mjs";
import { STEP } from "./deadlines.mjs";
import { folderImages } from "./folder_index.mjs";

const [images, shots] = process.argv.slice(2);
const PREVIEWS = "RaunTruth-previews.tiff";
const FILES = fs.readdirSync(images).sort().map((name) => ({ name, bytes: fs.readFileSync(path.join(images, name)) }));
const w = await testWorld();
// IMAGES on Drive, and the Image Viewer opening photos too
const shown = w.folder("Previews test").public();
const files = FILES.map((f) => shown.holds(f, { createdTime: "2026-10-01T10:00:00Z" }));
w.studies.edit("viewer", (own) => ({ ...own, files: { ...own.files, accept: own.files.accept + ",.jpg" } }));
const file = (name) => files.find((f) => f.name === name);
// a device of its own remembering the folder's link, opened at the page; previews: a copy of the folder's previews
// file kept on it before the page opens, {url, headers, bytes} as Cache Storage holds it
async function start(previews) {
  const device = w.visitorWithLink(shown).kept();
  if (previews) device.keepsCached("rauntruth-previews-v1", [{ ...previews, bytes: Buffer.from(previews.bytes, "base64") }]);
  const page = await device.opens(undefined, { until: "title" });
  if (previews) await until(page, () => window.worldCached.then(() => true));
  return { device, page, readsFrom: w.driveCalls().length };
}
const main = await start();
const { device, page } = main;
// reads(): every read of a file's bytes since the test cleared them, by name, "whole" or "piece"; driveThumbs: Drive's
// own small pictures asked for, by file name
const reads = (s = main) => w.driveCalls().slice(s.readsFrom).filter((c) => c.kind === "download").map((c) => ({ name: w.driveFile(c.id)?.name, how: c.range ? "piece" : "whole" }));
const driveThumbs = () => w.driveThumbnails();

// the page's handlers for what was just done have all run: a read it would start has started
// the page says its thumbnails are in (the status bar's "Thumbnails n of m" gone), and no
// read is on the way once the page has run its handlers; 10 s at most, the
// checks after it saying what is missing
const quiet = async ({ page } = main) => {
  const done = await untilHeard(async () => {
    await orMissed(page.waitForFunction(() => !/^Thumbnails /.test($("#status").textContent), null, { timeout: STEP }));
    await framesOf(page);
    return !w.driveBusy();
  }, () => orMissed(page.waitForEvent("requestfinished", { timeout: STEP })), { timeout: STEP });
  if (!done) console.log("quiet: gave up after 10 s", JSON.stringify({ inflight: w.driveBusy(), rows: await rows(page) }));
};
const open = async (s = main) => {
  await pressDrive(s.page);
  check(await look(s.page, (n) => document.querySelectorAll("#remote-list .item").length === n, FILES.length - 1), "the dialog lists the folder's files");
  await quiet(s);
};
// each row: its name and whether it shows a picture
const rows = (p = page) => look(p, () => [...document.querySelectorAll("#remote-list .item")].map((b) => ({
  name: b.querySelector(".name").textContent, pic: !!b.querySelector(".pic img, .pic canvas") })));
const row = (all, name) => all.find((r) => r.name === name) || {};
const readsOf = (name, s = main) => reads(s).filter((r) => r.name === name).map((r) => r.how).join();

try {
  await open();
  let all = await rows();
  check(!all.some((r) => r.name === PREVIEWS) && all.length === FILES.length - 1, `the previews file is not listed: ${all.map((r) => r.name)}`);
  check(readsOf(PREVIEWS) === "whole", `it is downloaded, once: ${readsOf(PREVIEWS)}`);
  check(row(all, "a flat.tif").pic && !readsOf("a flat.tif"),
    `a flat image it covers shows its preview, with no read of its own: ${JSON.stringify(row(all, "a flat.tif"))}, reads ${readsOf("a flat.tif")}`);
  check(row(all, "b stack.tif").pic && !readsOf("b stack.tif"),
    `so does a stack: ${JSON.stringify(row(all, "b stack.tif"))}, reads ${readsOf("b stack.tif")}`);
  check(row(all, "f covered.png").pic && !readsOf("f covered.png"), `so does a PNG: ${JSON.stringify(row(all, "f covered.png"))}`);
  check(!readsOf("c changed.tif") && !readsOf("d new.tif") && !row(all, "c changed.tif").pic && !row(all, "d new.tif").pic,
    `an image changed since the file was made, and one it lacks, show no picture and are not read: ${readsOf("c changed.tif")} / ${readsOf("d new.tif")}`);
  check(row(all, "e photo.jpg").pic && JSON.stringify(driveThumbs().sort()) === JSON.stringify(["e photo.jpg", "f covered.png"]),
    `a photo shows Drive's own small picture, even one an older previews file pictures, and a TIFF, which may be a stack, never does: ${JSON.stringify(row(all, "e photo.jpg"))}, Drive's pictures of ${driveThumbs()}`);
  const colour = await page.evaluate(() => {
    const i = [...document.querySelectorAll("#remote-list .item")].find((b) => b.querySelector(".name").textContent === "a flat.tif").querySelector(".pic img");
    const c = document.createElement("canvas"); c.width = i.naturalWidth; c.height = i.naturalHeight;
    const g = c.getContext("2d"); g.drawImage(i, 0, 0); const d = g.getImageData(0, 0, c.width, c.height).data;
    let rg = 0, gb = 0; for (let j = 0; j < d.length; j += 4) { rg += Math.abs(d[j] - d[j + 1]); gb += Math.abs(d[j + 1] - d[j + 2]); }
    return [rg, gb].map((v) => v / (d.length / 4));
  });
  check(Math.min(...colour) > 5, `the flat preview is in colour: mean |r-g|, |g-b| ${colour.map((v) => v.toFixed(1))}`);
  await shot(page, shots, "drive_previews", "#remote-dlg");

  // the stack turns while the pointer is over its row, and shows its still again after
  const stackRow = `#remote-list .item:nth-child(${all.findIndex((r) => r.name === "b stack.tif") + 1})`;
  // the turning canvas's picture, null when the row shows its still
  const frame = () => page.evaluate((sel) => document.querySelector(sel + " .pic canvas")?.toDataURL() ?? null, stackRow);
  await page.hover(stackRow);
  await orMissed(page.waitForFunction((sel) => document.querySelector(sel + " .pic canvas"), stackRow, { timeout: STEP }));
  const f1 = await frame();
  // the picture the wait saw, never the canvas read again: at the tests' motion pace a frame turns the stack by tens of
  // degrees, and a later read can find f1's picture back
  const f2 = await orMissed(page.waitForFunction(([sel, f1]) => { const now = document.querySelector(sel + " .pic canvas")?.toDataURL(); return now && now !== f1 && now; },
    [stackRow, f1], { timeout: STEP }).then((h) => h.jsonValue()));
  check(!!f1 && !!f2 && f1 !== f2, "hovering a stack's row turns it");
  if (shots && f2) fs.writeFileSync(path.join(shots, "turning.png"), Buffer.from(f2.split(",")[1], "base64"));
  await page.mouse.move(5, 5);
  await orMissed(page.waitForFunction((sel) => !document.querySelector(sel + " .pic canvas"), stackRow, { timeout: STEP }));
  check((await frame()) === null, "and leaving it shows its still again");
  check(!readsOf("b stack.tif"), "turning reads nothing");

  await page.click("#remote-dlg button[value=close]");

  // req/shell/report/drive-log: each small picture of Drive's the browser fetched is told, by its file's name
  await page.click("#user-menu summary"); await page.click("#open-log");
  await page.waitForFunction(() => $("#log-dlg").open);
  await page.click('#log-dlg [role=tab][data-tab="timeline"]');
  await page.click("#log-store");
  const pictured = await look(page, () => [...document.querySelectorAll('#log-dlg [data-tab="timeline"] li')].map((l) => l.textContent.trim()).filter((l) => / small picture /.test(l)));
  check(["e photo.jpg", "f covered.png"].every((n) => pictured.some((l) => l.includes(`small picture of “${n}”`))) && pictured.every((l) => !/\.tif/.test(l)),
    "the log tells each of Drive's small pictures the page showed, by its file's name", pictured);
  await page.click("#log-close");

  // the copy kept on this device; a page opened with it reads it, and a new previews file on Drive is downloaded again
  const kept = await page.evaluate(async () => {
    const c = await caches.open("rauntruth-previews-v1"), [q] = await c.keys(), r = q && await c.match(q);
    if (!r) return null;
    const b = new Uint8Array(await r.arrayBuffer());
    return { url: q.url, headers: Object.fromEntries(r.headers), bytes: btoa(Array.from(b, (x) => String.fromCharCode(x)).join("")) };
  });
  const pvBytes = file(PREVIEWS).bytes;
  check(kept && kept.url.endsWith("/drive-previews/" + shown.id) && Buffer.from(kept.bytes, "base64").equals(pvBytes)
    && kept.headers["x-rauntruth-sha256"] === createHash("sha256").update(pvBytes).digest("hex"),
    `the previews file is kept on this device, by its folder, with its SHA-256: ${kept?.url}, ${JSON.stringify(kept?.headers)}`);
  {
    const seeded = await start(kept);
    await open(seeded);
    check(!readsOf(PREVIEWS, seeded) && row(await rows(seeded.page), "b stack.tif").pic, `a page opened with it kept reads it from this device: ${readsOf(PREVIEWS, seeded) || "no read"}`);
    await seeded.device.close();
  }
  {
    // the visit reads the store once (req/shell/drive/storage): a change made there shows on the next visit
    const pv = file(PREVIEWS); w.rewriteFile(pv, Buffer.concat([pv.bytes, Buffer.from([0])]));
    const seeded = await start(kept);
    await open(seeded);
    // the new file read and its pictures drawn on the rows it covers
    await orMissed(seeded.page.waitForFunction(() => [...document.querySelectorAll("#remote-list .item")].find((b) => b.querySelector(".name").textContent === "a flat.tif")?.querySelector(".pic img, .pic canvas"),
      null, { timeout: STEP }));
    check(readsOf(PREVIEWS, seeded) === "whole" && row(await rows(seeded.page), "a flat.tif").pic, `changed on Drive, it is downloaded again: ${readsOf(PREVIEWS, seeded)}`);
    await seeded.device.close();
  }

  await page.click("#user-menu summary"); await page.click("#manage-storage");
  check(await look(page, () => $("#usage-dlg").open && !/Reading/.test($("#storage-list").textContent)), "Manage storage opens, its listing read");
  const thumbs = await look(page, () => [...document.querySelectorAll("#storage-list .entry[data-kind=thumb] .what")].map((e) => e.textContent));
  check(thumbs.some((t) => /1 folder's previews/.test(t)), `Manage storage counts it with its study's thumbnails: ${thumbs}`);

  // a study with a root: its data folder's previews file, beside the images, whatever its letter case; the Previews
  // folder of the root, of before, is never listed nor read
  const pvFile = file(PREVIEWS).bytes;
  const rooted = async ({ name, decoy = false }) => {
    const root = w.folder("Study root").public(), data = root.folder("Data").public();
    for (const f of FILES) if (f.name !== PREVIEWS) data.holds(f, { createdTime: "2026-10-01T10:00:00Z" });
    const beside = name ? data.holds({ name, bytes: pvFile }) : null;
    const old = decoy ? root.folder("Previews").public() : null;
    const former = old?.holds({ name: `${data.id}.tiff`, bytes: pvFile });
    root.saysStudy({ folders: [data.id] });
    // the study's index of the folder's images, and its previews file named in the study file, as Study Setup writes them
    root.indexes(folderImages(w.driveFiles(), data.id, "Data"));
    if (beside) root.namesPreviews(data, beside);
    w.studies.rootedAt("teststudy", root.id);
    w.studies.edit("teststudy", (own) => ({ ...own, files: { ...own.files, accept: ".tif,.tiff,.png" } }));
    const own = w.device(), p = await own.opens("teststudy", { until: "title" }), from = w.driveCalls().length;
    await pressDrive(p);
    await p.waitForFunction(() => document.querySelectorAll("#remote-list .item").length > 0);
    await quiet({ page: p });
    const seen = w.driveCalls().slice(from), shown = await rows(p);
    const out = { shown, covered: !!row(shown, "a flat.tif").pic, previewsRead: !!beside && seen.some((c) => c.kind === "download" && c.id === beside.id),
      formerRead: !!former && seen.some((c) => c.kind === "download" && c.id === former.id), oldListed: !!old && seen.some((c) => c.kind === "list" && c.parent === old.id) };
    await own.close();
    return out;
  };
  for (const name of [PREVIEWS, PREVIEWS.toLowerCase()]) {
    const r = await rooted({ name, decoy: true });
    check(r.covered && r.previewsRead && !r.formerRead && !r.oldListed && !r.shown.some((x) => x.name.toLowerCase() === PREVIEWS.toLowerCase()),
      `${name} beside a study's images pictures every TIFF it covers, is not listed, and the root's Previews folder is never read: ${JSON.stringify(r)}`);
  }
  const bare = await rooted({ decoy: true });
  check(!bare.formerRead && !bare.oldListed, `a root's Previews/<folder id>.tiff gives none and is never requested: ${JSON.stringify(bare)}`);
} finally {
  await device.close(); await w.end();
}
