// Drives Data Management (web/study-management/data_mode.js) in headless Chromium on TestStudy, against the stand-in Google
// of stand_in_drive.mjs serving ROOT. Checks req/shell/data/drive-access, req/shell/data/mode,
// req/shell/data/folder, req/shell/data/update-previews and req/shell/data/preview-images; the previews file the page writes is saved to OUT.
// Optional SHOTS: a directory for screenshots. Exits 1 on a failed check, 2 when it cannot run.
//   node web-tests/data_mode_driver.mjs ANSWERS STUDIES ROOT OUT [SHOTS]
import fs from "node:fs";
import path from "node:path";
import { createHash } from "node:crypto";
import { standIn } from "./stand_in_drive.mjs";
import { expecting, NETWORK_GONE } from "./harness.mjs";
import { BLOBS_READ_OFFLINE } from "./engine.mjs";
import { frames } from "./page_frames.mjs";
import { click } from "./page_click.mjs";
import { orMissed } from "./page_until.mjs";

const [answers, studies, rootDir, out, shots] = process.argv.slice(2);
const OURS = "RaunTruth-previews.tiff";
const { ROOT, FILES, GT, writes, thumbs, open, dataManagement, check, done } = await standIn({ answers, studies, rootDir, uploaded: (f) => { if (f.name === OURS) fs.writeFileSync(out, f.bytes); } });
// the data folder's previews file (req/shell/drive/previews) is the one the tool left beside the images, a file the page did not
// make; a Previews folder of before in the root, holding a file under the data folder's id, is never read nor written
const PREVIEWS_DIR = "dmpreviewsfolder00001", BEFORE = `${ROOT}.tiff`;
FILES.push({ id: PREVIEWS_DIR, name: "Previews", parent: ROOT, folder: true, bytes: null, mine: true, props: {}, modified: "2026-11-05T07:00:00Z" },
  { id: "dmpreviewsfile000001", name: BEFORE, parent: PREVIEWS_DIR, folder: false, bytes: FILES.find((f) => f.name === OURS).bytes, mine: true, props: {}, modified: "2026-11-05T07:00:00Z" });
// an image's Needs GT marker, in the extractions folder, named as its image's subfolder
const neededOf = (name) => { const f = FILES.find((g) => g.name === name); return `${name.replace(/\.[^.]*$/, "")}__${createHash("sha256").update(f.bytes).digest("hex").slice(0, 8)}.needs_gt`; };
// someone else marked the stack as needing ground truth
FILES.push({ id: "dmmarker000000000001", name: neededOf("b stack.tif"), parent: GT.extractions, folder: false, bytes: Buffer.alloc(0), mine: false, props: {}, modified: "2026-11-05T07:00:00Z" });
const shot = (name) => shots && page.screenshot({ path: path.join(shots, name + ".png") });

// not signed in: the three drawers, by their titles alone
let page = await open(false);
const drawers = await page.evaluate(() => [...document.querySelectorAll("#left > .box.foldable")].filter((b) => b.checkVisibility()).map((b) => b.querySelector(".sec-head h2").textContent.trim()).join());
await check(drawers === "Image,Analysis,Summary", "the drawers on show before an image are Image, Analysis and Summary, each its title alone", drawers);
await page.context().close();

// the images Data Management lists are the kinds the study opens: here TIFFs, a PNG and a JPEG
page = await open(true, { study: { files: { from: ["drive"], accept: ".png,.tif,.tiff,.jpg", empty: "Load an image." } } });
const width = () => page.evaluate(() => Math.round($("#data-col").getBoundingClientRect().width));
// the page's handlers for what was just done have all run: a click it ignores has had every chance to act
const turned = () => frames(page);
await check(await page.evaluate(() => !$("#data-col") && !document.documentElement.dataset.mode), "the study's own page holds no Data Management: it is Study Setup's, chosen from the avatar's menu");
await dataManagement(page);
await page.waitForFunction(() => document.querySelectorAll("#data-tree .tree-folder").length === 2);
// Edit Image is gone (req/shell/data/damaged): nothing in the mode splits, crops or saves a new image file
await check(await page.evaluate(() => !document.querySelector("#preprocessing-box, #edit-open, #edit-box, #save-dlg")), "Data Management offers no Edit Image");
await check((await width()) > 200 && !(await page.evaluate(() => $("#view")?.checkVisibility({ visibilityProperty: true }))), "Study Setup shows the study's folders in a column of its own layout, and no viewer", await width());
await shot("1-folders");
await check(!(await page.isVisible("#data-approve")), "with the per-file permission given, the tree's head asks for nothing");
const access = await page.evaluate(() => [...document.querySelectorAll("#data-tree .tree-folder")].map((f) => [f.querySelector(":scope > .row .name").textContent, f.querySelector(":scope > .row .access").textContent]));
await check(JSON.stringify(access) === JSON.stringify([["Study folder one", "Writable"], ["sub", "Writable"]]), "the tree shows every folder with its access, as Drive's sharing gives it: a subfolder never picked is writable too", access);
await check(await page.evaluate(() => [...document.querySelectorAll(".tree-images")].every((b) => b.hidden)), "the images stay folded under their folders");

const summary = () => page.evaluate(() => Object.fromEntries([...document.querySelectorAll("#folder-summary dd")].map((d) => [d.dataset.k, +d.textContent])));
const folderMsg = () => page.textContent("#folder-msg");
await page.click("#data-tree .tree-folder .name");
await check(JSON.stringify(await summary()) === JSON.stringify({ images: 4, previews: 2, stale: 1, extracted: 0, locked: 0, missing: 1 }), "the folder's sums, its photo among its images and pictured by Drive", await summary());
await page.click('#folder-layout button[data-layout="list"]');
await check(await page.evaluate(() => $("#folder-items").dataset.layout === "list"), "the list button lays the images out as a list");

// the study's own two files, which a press that rebuilds the index writes as well
const STUDY_FILES = ["rauntruth-study.json", "RaunTruth-images.json"];
// whether the page made the previews file is asked of Drive, which knows nothing of the page's making it
await page.click("#update-previews");
await check(/Delete it/.test(await folderMsg()) && !writes.filter(([, name]) => !STUDY_FILES.includes(name)).length, "a previews file the page did not make is left alone", writes);
// the user deletes it in Drive; the file in the Previews folder of before stays, unread
FILES.splice(FILES.findIndex((f) => f.name === OURS), 1);
await page.click("#data-tree .tree-folder .name");
await check((await summary()).previews === 1, "the file deleted in Drive, the folder's previews are the photo's alone", await summary());
// what the page counts as its work the moment the button shows it is at work: the button's action itself
await page.evaluate(() => new MutationObserver((_, o) => {
  if (!$("#update-previews").classList.contains("working")) return;
  window.workingWhile = [...shellForTests.work.doing]; o.disconnect();
}).observe($("#update-previews"), { attributes: true, attributeFilter: ["class"] }));
await page.click("#update-previews");
await check((await page.evaluate(() => window.workingWhile || [])).length > 0, "a button's action counts as the page's work from the press", await page.evaluate(() => window.workingWhile));
await check(/3 previews made/.test(await folderMsg()) && JSON.stringify(writes.filter(([, name]) => !STUDY_FILES.includes(name))) === JSON.stringify([["create", OURS]]) && FILES.find((f) => f.name === OURS)?.parent === ROOT,
  "Update previews creates the file beside the folder's images, and writes nothing into the Previews folder of before", writes);
const named = JSON.parse(FILES.find((f) => f.name === "rauntruth-study.json").bytes).previews?.[ROOT];
await check(named === FILES.find((f) => f.name === OURS).id, "and the settings file names it in the same act, for a page that lists no folder", { named, writes });
const shaOf = (f) => createHash("sha256").update(f.bytes).digest("hex"), shaNamed = (id) => JSON.parse(FILES.find((f) => f.name === "rauntruth-study.json").bytes).preview_shas?.[id];
await check(shaNamed(named) === shaOf(FILES.find((f) => f.name === OURS)), "with the file's SHA-256 beside its id, for a page that lists no folder to know its kept copy by", shaNamed(named));
await page.waitForFunction(() => document.querySelector('#folder-summary dd[data-k="previews"]')?.textContent === "4");
await check(JSON.stringify(await summary()) === JSON.stringify({ images: 4, previews: 4, stale: 0, extracted: 0, locked: 0, missing: 1 }), "then every image has a preview, the TIFFs from the file and the photo from Drive", await summary());
await page.waitForFunction(() => document.querySelectorAll("#folder-items .pic img").length === 4);
const photoPic = await page.evaluate(() => [...document.querySelectorAll("#folder-items .cell")].find((c) => c.querySelector(".name").textContent === "d photo.jpg")?.querySelector(".pic img")?.src || "");
await check(photoPic.startsWith("https://lh3.googleusercontent.com/") && thumbs.includes("d photo.jpg") && thumbs.every((n) => n === "d photo.jpg"),
  "the photo shows Drive's own small picture, and no TIFF asks Drive for one", { photoPic, thumbs });
await shot("3-list");
await page.click('#folder-layout button[data-layout="grid"]');
await page.waitForFunction(() => $("#folder-items").dataset.layout === "grid" && !document.getAnimations().some((a) => a.playState === "running"));
await page.click("#data-tree .tree-folder .count");
await page.waitForFunction(() => document.querySelectorAll("#data-tree .tree-folder .tree-image .pic img").length === 4);
await shot("2-grid");
await page.click("#data-tree .tree-folder .count");
// one image changes; the page replaces its own file, making that one preview alone
FILES.find((f) => f.name === "e plain.tif").bytes = Buffer.concat([FILES.find((f) => f.name === "e plain.tif").bytes, Buffer.from([0])]);
await page.click("#data-tree .tree-folder .name");
await check((await summary()).stale === 1, "the changed image's preview is out of date", await summary());
await page.click("#update-previews");
await check(/1 preview made, 2 kept/.test(await folderMsg()) && JSON.stringify(writes.slice(-2)) === JSON.stringify([["replace", OURS], ["replace", "rauntruth-study.json"]]) && shaNamed(named) === shaOf(FILES.find((f) => f.name === OURS)),
  "a changed image: the page's own file is replaced, the rest kept, and the settings file holds its new SHA-256 in the same act", writes);
// the page's own file deleted in Drive, the settings file still naming it: the page starts over
FILES.splice(FILES.findIndex((f) => f.name === OURS), 1);
await page.click("#data-tree .tree-folder .name");
await check((await summary()).previews === 1, "the page's own file deleted in Drive, the folder's previews are the photo's alone", await summary());
await page.click("#update-previews");
const again = FILES.find((f) => f.name === OURS);
await check(/3 previews made/.test(await folderMsg()) && !!again && JSON.parse(FILES.find((f) => f.name === "rauntruth-study.json").bytes).previews?.[ROOT] === again.id,
  "Update previews then makes the file anew, and the settings file names the new one", { said: await folderMsg(), writes });
await check(shaNamed(again.id) === shaOf(again), "with the new file's SHA-256", shaNamed(again.id));
await page.waitForFunction(() => document.querySelector('#folder-summary dd[data-k="previews"]')?.textContent === "4");
fs.writeFileSync(out, FILES.find((f) => f.name === OURS).bytes);

const cell = (name) => `#folder-items .cell:has(.name:text-is("${name}"))`;
await page.click(cell("e plain.tif") + " .mark-gt");
const eMarker = neededOf("e plain.tif");
await check((await summary()).missing === 2 && JSON.stringify(writes.at(-1)) === JSON.stringify(["create", eMarker]) && FILES.find((f) => f.name === eMarker)?.parent === GT.extractions,
  "marking an image creates its marker in the extractions folder, not beside the image", writes);
await page.click(cell("e plain.tif") + " .mark-gt");
await check((await summary()).missing === 1 && JSON.stringify(writes.at(-1)) === JSON.stringify(["trash", eMarker]), "unmarking trashes the page's own marker", writes);
await page.click(cell("b stack.tif") + " .mark-gt");
await check(/Someone else/.test(await folderMsg()) && writes.at(-1)[1] !== neededOf("b stack.tif"), "a marker someone else made is left alone");

await page.click("#data-tree .tree-folder .count");
await page.waitForFunction(() => document.querySelectorAll("#data-tree .tree-folder .tree-image .pic img").length === 4);
await check(true, "a folder's images unfold with small previews");
await page.click('#data-tree .tree-image:has(.name:text-is("a flat.tif"))');
await check(await page.evaluate(() => !shellForTests.page?.get("image") && $("#image-panel-name").textContent === "a flat.tif"), "an image chosen in the tree is chosen, and opens nothing here (req/setup/image)");

// offline (req/shell/offline/default): no bar asking for folders, and nothing written to Drive
await page.click("#data-tree .tree-folder .name");
await check(await page.evaluate(() => document.querySelectorAll("#folder-items .cell").length === 4), "the folder's four images listed again");
// its previews drawn first: Playwright's WebKit, set offline, fails every read of a Blob's bytes, the previews' among them
await page.waitForFunction(() => [...document.querySelectorAll("#folder-items .cell .pic")].every((p) => p.querySelector("img") || p.classList.contains("none")));
const before = writes.length;
// offline, what the page still asks of Drive fails as the network would, when it asks anything then; and where
// offline refuses the page a Blob's bytes, so does each preview the page draws again as the network goes
const gone = BLOBS_READ_OFFLINE ? NETWORK_GONE : new RegExp(NETWORK_GONE.source + "|preview could not be read");
await expecting(gone, async () => {
  await page.context().setOffline(true);
  await page.waitForFunction(() => document.documentElement.classList.contains("offline"));
  // the list as the page shows it offline, whatever it drew again as the network went
  await page.waitForSelector(cell("e plain.tif") + " .mark-gt", { state: "visible" });
  await click(page, cell("e plain.tif") + " .mark-gt", { force: true });
  await turned();
  await check(writes.length === before, "offline, marking an image does nothing", writes.slice(before));
  await page.context().setOffline(false);
  await page.waitForFunction(() => !document.documentElement.classList.contains("offline"));
}, { maybe: true });

await dataManagement(page, false);
const leftMode = () => !$("#data-col") && !$("#load").classList.contains("gone") && !document.documentElement.dataset.mode;
await orMissed(page.waitForFunction(leftMode, null, { timeout: 5000 }));
await check(await page.evaluate(leftMode),
  "choosing its item again leaves Study Setup for the study: the column gone, Load back");
// offline, Study Setup is listed in the avatar's menu but says it needs the internet, and choosing it does nothing
// (req/setup/page)
await expecting(NETWORK_GONE, async () => {
  await page.context().setOffline(true);
  await page.waitForFunction(() => document.documentElement.classList.contains("offline"));
  await page.click("#user-menu summary");
  const offered = await page.evaluate(() => { const b = document.querySelector("#open-setup");
    return !b.hidden && { needs: /needs the internet/i.test(b.dataset.help), struck: getComputedStyle(b).textDecorationLine === "line-through" }; });
  await page.click("#open-setup", { force: true });
  // the item's own click closes the menu at once, so a menu still open is a click that reached nothing
  const after = await page.evaluate(() => ({ open: $("#user-menu").open, mode: document.documentElement.dataset.mode || "" }));
  await check(offered?.needs && offered.struck && after.open && !after.mode, "offline, Study Setup is listed, says it needs the internet, and choosing it does nothing", { offered, after });
  await page.evaluate(() => { $("#user-menu").open = false; });
  await page.context().setOffline(false);
  await page.waitForFunction(() => !document.documentElement.classList.contains("offline"));
}, { maybe: true });

// a previews file whose pictures cannot be read, its index intact: each image shows no preview, and one chosen
// is chosen, with nothing left uncaught; nor is it when what the site keeps cannot be counted as it is stored
await expecting(/could not be (read|counted)|is corrupted/, async () => {
  await page.evaluate(() => { CacheStorage.prototype.keys = () => Promise.reject(new Error("keys refused for the test")); });
  const damage = (bytes) => {
    const v = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength), le = v.getUint16(0) === 0x4949;
    const values = (e) => {
      const type = v.getUint16(e + 2, le), count = v.getUint32(e + 4, le), one = type === 3 ? 2 : 4;
      const at = count * one <= 4 ? e + 8 : v.getUint32(e + 8, le);
      return Array.from({ length: count }, (_, i) => (one === 2 ? v.getUint16(at + 2 * i, le) : v.getUint32(at + 4 * i, le)));
    };
    for (let ifd = v.getUint32(4, le); ifd; ) {
      const n = v.getUint16(ifd, le), tags = {};
      for (let i = 0; i < n; i++) { const e = ifd + 2 + 12 * i; tags[v.getUint16(e, le)] = e; }
      const offsets = values(tags[273]), counts = values(tags[279]);
      offsets.forEach((o, i) => bytes.fill(0xff, o + 2, o + counts[i]));
      ifd = v.getUint32(ifd + 2 + 12 * n, le);
    }
    return bytes;
  };
  const kept = FILES.find((f) => f.name === OURS);
  kept.bytes = damage(Buffer.from(kept.bytes));
  await dataManagement(page);
  await page.click("#data-tree .tree-folder .name");
  await check(await page.evaluate(() => document.querySelectorAll("#folder-items .cell .pic.none").length === 3), "a previews file that cannot be read: each TIFF shows no preview, the photo still Drive's");
  await page.click(cell("a flat.tif"));
  await check(await page.evaluate(() => $("#image-panel-name").textContent === "a flat.tif" && !$("#image-open").hidden), "and an image chosen is chosen, Open image… shown");
  // the test's last case, which lasts until it closes: the page says each preview it cannot read, and what it cannot
  // count, until then
  await done(0);
});
