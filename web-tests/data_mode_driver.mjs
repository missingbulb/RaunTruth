// Drives Data Management (web/study-management/data_mode.js) in headless Chromium on TestStudy, against the stand-in Google
// of stand_in_drive.mjs serving ROOT. Checks req/shell/data/drive-access, req/shell/data/mode,
// req/shell/data/folder, req/shell/data/update-previews and req/shell/data/preview-images (no Request GT, no Analysis Files); the previews file the page writes is saved to OUT.
// Optional SHOTS: a directory for screenshots. Exits 1 on a failed check, 2 when it cannot run.
// How it works: three cases reach past the world. What the page counts as its work at the instant a button shows it is
// at work is caught by a mutation observer the driver puts in the page; what the site keeps is made uncountable by
// replacing CacheStorage's keys() in the page; and a previews file that cannot be read is the real one with its TIFF
// strips overwritten, the bytes walked here. The wait for the previews to be asked under a held listing is bounded by
// a timer, so a page that never asks fails the check after it rather than hanging.
//   node web-tests/data_mode_driver.mjs ANSWERS STUDIES ROOT OUT [SHOTS]
import fs from "node:fs";
import { createHash } from "node:crypto";
import { standIn, expecting, NETWORK_GONE, frames, idle, orMissed, until, held, look, act, shot as shotOf } from "./world.mjs";
import { BLOBS_READ_OFFLINE } from "./engine.mjs";
import { click } from "./page_click.mjs";
import { STEP } from "./deadlines.mjs";
import { aspect } from "./setup_page.mjs";

const [answers, studies, rootDir, out, shots] = process.argv.slice(2);
const OURS = "RaunTruth-previews.tiff";
const { w, ROOT, open, deviceOf, visitedAgain, dataManagement, check, done, origin } = await standIn({ answers, studies, rootDir, uploaded: (f) => { if (f.name === OURS) fs.writeFileSync(out, f.bytes); } });
// the data folder's previews file (req/shell/drive/previews) is the one the tool left beside the images, a file the page did not make
const shot = (name) => shots && shotOf(page, shots, name);
const FILE = (name) => w.driveFiles().find((f) => f.name === name);

// not signed in: the three drawers, by their titles alone
let page = await open(false);
const drawers = await look(page, () => [...document.querySelectorAll("#left > .box.foldable")].filter((b) => b.checkVisibility()).map((b) => b.querySelector(".sec-head h2").textContent.trim()).join());
await check(drawers === "Image,Analysis,Summary", "the drawers on show before an image are Image, Analysis and Summary, each its title alone", drawers);
await deviceOf(page).close();

// the images Data Management lists are the kinds the study opens: here TIFFs, a PNG and a JPEG
page = await open(true, { study: { files: { from: ["drive"], accept: ".png,.tif,.tiff,.jpg", empty: "Load an image." } } });
const width = () => look(page, () => Math.round($("#data-col").getBoundingClientRect().width));
// the page's handlers for what was just done have all run: a click it ignores has had every chance to act
const turned = () => frames(page);
await check(await look(page, () => !$("#data-col") && !document.documentElement.dataset.mode), "the study's own page holds no Data Management: it is Study Setup's, chosen from the avatar's menu");
await dataManagement(page);
await page.waitForFunction(() => document.querySelectorAll("#setup-rail [data-folder]").length === 2);
// Edit Image is gone (req/shell/data/damaged): nothing in the mode splits, crops or saves a new image file
await check(await look(page, () => !document.querySelector("#preprocessing-box, #edit-open, #edit-box, #save-dlg")), "Data Management offers no Edit Image");
await check((await width()) > 200 && !(await look(page, () => $("#view")?.checkVisibility({ visibilityProperty: true }))), "Study Setup shows the study's folders in a column of its own layout, and no viewer", await width());
await shot("1-folders");
await check(!(await page.isVisible("#data-approve")), "with the per-file permission given, the page asks for nothing");
const access = await look(page, () => [...document.querySelectorAll("#images-rows .folder-head")].map((h) => [h.querySelector(".group-name").textContent.split(" / ").at(-1), h.querySelector(".access")?.textContent ?? null]));
await check(JSON.stringify(access) === JSON.stringify([["Study folder one", null], ["sub", null]]), "each folder is shown with its access, as Drive's sharing gives it: a subfolder never picked is writable too, so neither carries a badge", access);

// the first folder's heading, and its cards: those that carry its id
const FIRST = `#images-rows .folder-head[data-id="${ROOT}"]`;
const firstCards = (sel = "") => `#images-rows .img-row[data-folder="${ROOT}"]${sel}`;
const summary = () => look(page, (all) => { const rows = [...document.querySelectorAll(all)], n = (v) => rows.filter((r) => r.dataset.preview === v).length;
  return { images: rows.length, previews: n("ok"), stale: n("stale"), locked: rows.filter((r) => r.querySelector(".model[data-state=locked]")).length }; }, firstCards());
const folderMsg = () => page.textContent(`${FIRST} .folder-msg`);
await check(JSON.stringify(await summary()) === JSON.stringify({ images: 4, previews: 2, stale: 1, locked: 0 }), "the folder's rows, its photo among its images and pictured by Drive, and no count of Analysis Files or of requests", await summary());

// the study's own two files, which a press that rebuilds the index writes as well
const STUDY_FILES = ["rauntruth-study.json", "RaunTruth-images.json"];
// whether the page made the previews file is asked of Drive, which knows nothing of the page's making it
await page.click(`${FIRST} .update-previews`);
await check(/Delete it/.test(await folderMsg()) && !w.driveWrites().filter(([, name]) => !STUDY_FILES.includes(name)).length, "a previews file the page did not make is left alone", w.driveWrites());
// the user deletes it in Drive; the next visit reads the folder as it is then
const visitAgain = async () => {
  await visitedAgain(page, { until: "none" }); // visits again on purpose (a reload is the subject): a folder changed in Drive is read again by the next visit
  await page.waitForFunction(() => document.querySelectorAll("#setup-rail [data-folder]").length === 2);
  await idle(page);
};
// a visit after the previews file the settings file names is deleted: the page asks for it, unless it finds the copy it
// keeps (Chromium does here, WebKit not), and takes the store's 404 as no previews
const visitGone = () => expecting(/status of 404 .*\/files\/\w+\?alt=media/, visitAgain, { maybe: true });
await idle(page);
w.removeFile(FILE(OURS));
await visitGone();
await check((await summary()).previews === 1, "the file deleted in Drive, the folder's previews are the photo's alone", await summary());
// what the page counts as its work the moment the button shows it is at work: the button's action itself
await act(page, () => { const b = document.querySelector("#images-rows .folder-head .update-previews"); new MutationObserver((_, o) => {
  if (!b.classList.contains("working")) return;
  window.workingWhile = [...shellForTests.work.doing]; o.disconnect();
}).observe(b, { attributes: true, attributeFilter: ["class"] }); });
await page.click(`${FIRST} .update-previews`);
await check((await look(page, () => window.workingWhile || [])).length > 0, "a button's action counts as the page's work from the press", await look(page, () => window.workingWhile));
await check(/3 previews made/.test(await folderMsg()) && JSON.stringify(w.driveWrites().filter(([, name]) => !STUDY_FILES.includes(name))) === JSON.stringify([["create", OURS]]) && FILE(OURS)?.parent === ROOT,
  "Update previews creates the file beside the folder's images, and writes nothing else", w.driveWrites());
const named = JSON.parse(w.driveFiles().find((f) => f.name === "rauntruth-study.json" && f.parent === ROOT).bytes).previews?.[ROOT];
await check(named === FILE(OURS).id, "and the settings file names it in the same act, for a page that lists no folder", { named, writes: w.driveWrites() });
const shaOf = (f) => createHash("sha256").update(f.bytes).digest("hex"), shaNamed = (id) => JSON.parse(w.driveFiles().find((f) => f.name === "rauntruth-study.json" && f.parent === ROOT).bytes).preview_shas?.[id];
await check(shaNamed(named) === shaOf(FILE(OURS)), "with the file's SHA-256 beside its id, for a page that lists no folder to know its kept copy by", shaNamed(named));
await page.waitForFunction((sel) => document.querySelectorAll(sel).length === 4, firstCards("[data-preview=ok]"));
await check(JSON.stringify(await summary()) === JSON.stringify({ images: 4, previews: 4, stale: 0, locked: 0 }), "then every image has a preview, the TIFFs from the file and the photo from Drive", await summary());
await page.waitForFunction((sel) => document.querySelectorAll(sel).length === 4, firstCards(" .pic img"));
const photoPic = await look(page, () => [...document.querySelectorAll("#images-rows .img-row")].find((c) => c.querySelector(".label .name").textContent === "d photo.jpg")?.querySelector(".pic img")?.src || "");
await check(photoPic.startsWith("https://lh3.googleusercontent.com/") && w.driveThumbnails().includes("d photo.jpg") && w.driveThumbnails().every((n) => !/\.tiff?$/i.test(n)),
  "the photo shows Drive's own small picture, and no TIFF asks Drive for one", { photoPic, thumbs: w.driveThumbnails() });
// the study's colour defaults changed in Image view defaults: back in Images & Models the TIFFs' pictures follow them, Drive's photo as it was
const tiffPics = () => look(page, () => [...document.querySelectorAll("#images-rows .img-row")].filter((c) => /\.tiff?$/.test(c.querySelector(".label .name").textContent)).map((c) => c.querySelector(".pic img")?.src ?? null));
const picsBefore = await tiffPics();
{
  await aspect(page, "view_defaults");
  await page.waitForSelector("[data-panel=view_defaults] .channel input[type=color]");
  await act(page, () => { const pick = document.querySelector("[data-panel=view_defaults] .channel input[type=color]"); pick.value = pick.value === "#ff00ff" ? "#00ffff" : "#ff00ff"; pick.dispatchEvent(new Event("input", { bubbles: true })); });
  await page.waitForFunction(() => /Saved the channel defaults/.test(document.querySelector("#status")?.textContent || ""), null, { timeout: STEP });
  await aspect(page, "images");
  await idle(page);
  await page.waitForFunction((was) => { const now = [...document.querySelectorAll("#images-rows .img-row")].filter((c) => /\.tiff?$/.test(c.querySelector(".label .name").textContent)).map((c) => c.querySelector(".pic img")?.src ?? null); return now.every((s, k) => s && s !== was[k]); }, picsBefore, { timeout: STEP });
  const after = await tiffPics();
  await check(picsBefore.length > 0 && after.every((s, k) => s && s !== picsBefore[k]), "a colour default changed, the TIFFs' pictures in Images & Models are drawn again in it", { before: picsBefore.map((s) => s?.slice(-20)), after: after.map((s) => s?.slice(-20)) });
}
await shot("3-list");
await shot("2-grid");
// one image changes; the page replaces its own file, making that one preview alone
w.rewriteFile(FILE("e plain.tif"), Buffer.concat([FILE("e plain.tif").bytes, Buffer.from([0])]));
await visitAgain();
await page.waitForFunction((sel) => document.querySelectorAll(sel).length === 1, firstCards("[data-preview=stale]"));
await check((await summary()).stale === 1, "the changed image's preview is out of date", await summary());
await page.click(`${FIRST} .update-previews`);
await check(/1 preview made, 2 kept/.test(await folderMsg()) && JSON.stringify(w.driveWrites().slice(-2)) === JSON.stringify([["replace", OURS], ["replace", "rauntruth-study.json"]]) && shaNamed(named) === shaOf(FILE(OURS)),
  "a changed image: the page's own file is replaced, the rest kept, and the settings file holds its new SHA-256 in the same act", w.driveWrites());
// the page's own file deleted in Drive, the settings file still naming it: the page starts over
w.removeFile(FILE(OURS));
await visitGone();
await check((await summary()).previews === 1, "the page's own file deleted in Drive, the folder's previews are the photo's alone", await summary());
await page.click(`${FIRST} .update-previews`);
const again = FILE(OURS);
await check(/3 previews made/.test(await folderMsg()) && !!again && JSON.parse(w.driveFiles().find((f) => f.name === "rauntruth-study.json" && f.parent === ROOT).bytes).previews?.[ROOT] === again.id,
  "Update previews then makes the file anew, and the settings file names the new one", { said: await folderMsg(), writes: w.driveWrites() });
await check(shaNamed(again.id) === shaOf(again), "with the new file's SHA-256", shaNamed(again.id));
await page.waitForFunction((sel) => document.querySelectorAll(sel).length === 4, firstCards("[data-preview=ok]"));
fs.writeFileSync(out, FILE(OURS).bytes);

// a device that keeps nothing: the previews file the settings file names is asked for beside the folder's listing, never after its answer
// (req/shell/study/reads), and once; the same user's, whose settings in Drive stay as the open page keeps them
{
  const asked = () => w.driveCalls().filter((c) => c.kind === "download" && c.id === again.id), had = asked().length, gate = [];
  let previewsAsked, listingHeld;
  const whenAsked = new Promise((ok) => { previewsAsked = ok; }), whenHeld = new Promise((ok) => { listingHeld = ok; });
  w.driveHolds((call) => {
    if (call.kind === "download" && call.id === again.id) previewsAsked(true);
    if (!(call.kind === "list" && /thumbnailLink/.test(call.url))) return null;
    listingHeld(true);
    return new Promise((ok) => gate.push(ok));
  });
  const opening = open(true, { setup: true, keepSettings: true, study: { files: { from: ["drive"], accept: ".png,.tif,.tiff,.jpg", empty: "Load an image." } } });
  // both requests go out together, in either order; every listing is held, so a page that waits for one never asks for the previews
  await Promise.race([Promise.all([whenAsked, whenHeld]), new Promise((ok) => setTimeout(ok, STEP))]); // bounds a hang: the check below says what never came
  await check(gate.length > 0 && asked().length === had + 1, "the named previews file is asked for while the folder's listing is still unanswered: it waits on no other read", { listingsHeld: gate.length, asked: asked().length - had });
  w.driveHolds(null);
  gate.splice(0).forEach((ok) => ok());
  const fresh = await opening;
  await fresh.waitForFunction((sel) => document.querySelectorAll(sel).length === 4, firstCards("[data-preview=ok]"));
  await idle(fresh);
  await check(asked().length === had + 1, "and it is read once", asked().length - had);
  await deviceOf(fresh).close();
}

const cell = (name) => `#images-rows .img-row:has(.name:text-is("${name}")) .label .name`;
await check(await look(page, () => !document.querySelector("#images-rows .mark-gt, #gt-setup, #gt-box, #setup-dlg"))
  && !w.driveWrites().some(([, name]) => /\.needs_gt$/.test(name)), "no image has a Request GT button and no marker is written", w.driveWrites());

await page.click(cell("a flat.tif"));
await check(await look(page, () => !shellForTests.page?.get("image") && document.querySelector("#detail-pane .detail.one .detail-name")?.textContent === "a flat.tif"), "an image chosen in the list shows in the detail pane, and opens nothing of the study (req/setup/image)");

// offline (req/shell/offline/default): no bar asking for folders, and nothing written to Drive
await check(await look(page, (sel) => document.querySelectorAll(sel).length === 4, firstCards()), "the folder's four images listed");
// its previews drawn first: Playwright's WebKit, set offline, fails every read of a Blob's bytes, the previews' among them
await page.waitForFunction((sel) => [...document.querySelectorAll(sel)].every((p) => p.querySelector("img") || p.classList.contains("none")), firstCards(" .pic"));
const before = w.driveWrites().length;
// offline, what the page still asks of Drive fails as the network would, when it asks anything then; and where
// offline refuses the page a Blob's bytes, so does each preview the page draws again as the network goes
const gone = BLOBS_READ_OFFLINE ? NETWORK_GONE : new RegExp(NETWORK_GONE.source + "|preview could not be read");
await expecting(gone, async () => {
  await deviceOf(page).goesOffline(page);
  await page.waitForFunction(() => document.documentElement.classList.contains("offline"));
  // the list as the page shows it offline, whatever it drew again as the network went
  await act(page, () => { document.querySelector("#detail-pane .tags-add").value = "offline-tag"; });
  await click(page, "#detail-pane .tags-add-go", { force: true });
  await turned();
  await check(w.driveWrites().length === before, "offline, adding a tag does nothing", w.driveWrites().slice(before));
  await deviceOf(page).backOnline(page);
  await page.waitForFunction(() => !document.documentElement.classList.contains("offline"));
}, { maybe: true });

await dataManagement(page, false);
const leftMode = () => !$("#data-col") && !$("#load").classList.contains("gone") && !document.documentElement.dataset.mode;
await orMissed(page.waitForFunction(leftMode, null, { timeout: STEP }));
await check(await look(page, leftMode),
  "choosing its item again leaves Study Setup for the study: the column gone, Load back");
// offline, Study Setup is listed in the avatar's menu but says it needs the internet, and choosing it does nothing
// (req/setup/page)
await expecting(NETWORK_GONE, async () => {
  await deviceOf(page).goesOffline(page);
  await page.waitForFunction(() => document.documentElement.classList.contains("offline"));
  await page.click("#user-menu summary");
  const offered = await look(page, () => { const b = document.querySelector("#open-setup");
    return !b.hidden && { needs: /needs the internet/i.test(b.dataset.help), struck: getComputedStyle(b).textDecorationLine === "line-through" }; });
  await page.click("#open-setup", { force: true });
  // the item's own click closes the menu at once, so a menu still open is a click that reached nothing
  const after = await look(page, () => ({ open: $("#user-menu").open, mode: document.documentElement.dataset.mode || "" }));
  await check(offered?.needs && offered.struck && after.open && !after.mode, "offline, Study Setup is listed, says it needs the internet, and choosing it does nothing", { offered, after });
  await act(page, () => $("#user-menu summary").click());
  await deviceOf(page).backOnline(page);
  await page.waitForFunction(() => !document.documentElement.classList.contains("offline"));
}, { maybe: true });

// the folders' access not read: the network gone just before it is asked, or Drive not answering it: each folder says which,
// and nothing of a sign-in
const accessSaid = (p) => until(p, () => { const a = document.querySelector("#images-rows .folder-head .access");
  return a && { key: a.dataset.access, text: a.textContent, help: a.dataset.help }; });
// a page closed with a preview read under way: WebKit ends that fetch as aborted, and the page says so as it dies
const closing = new RegExp(NETWORK_GONE.source + "|ERR_FAILED|previews were not read|no previews|access not read");
{
  // the batch that asks the folders' access, the one after the study folder's name is asked, failing
  const since = w.driveCalls().length;
  w.driveFails((call) => call.kind === "batch" && w.driveCalls().slice(since).some((c) => c.batched && c.fields === "name" && c.answered));
  const other = await open(true, { at: `${origin}/web/setup?study=teststudy`, keepSettings: true });
  let said;
  await expecting(/access not read|ERR_FAILED|no previews/, async () => { said = await accessSaid(other); await idle(other); await deviceOf(other).close(); });
  w.driveFails(null);
  await check(said.key === "failed" && said.text === "Not known" && NETWORK_GONE.test(said.help) && /[^.]\.$/.test(said.help) && !/sign/i.test(said.help),
    "with Drive not answering, each folder says its access is not known with the error, one full stop ending it, and nothing of a sign-in", said);
}
{
  // the study folder's name asked, just before the folders' access, and the network gone as it is answered
  const listing = held();
  w.driveHolds((call) => (call.batched && call.fields === "name" ? listing.hold() : null));
  const other = await open(true, { at: `${origin}/web/setup?study=teststudy`, keepSettings: true });
  let said;
  // a request the cut catches under way fails as ERR_FAILED, not as disconnected
  await expecting(closing, async () => {
    await listing.asked;
    await deviceOf(other).goesOffline(other, { cutting: true });
    w.driveHolds(null);
    listing.release();
    said = await accessSaid(other);
    await deviceOf(other).close();
  }, { maybe: true });
  await check(said.key === "offline" && said.text === "Offline" && /offline/.test(said.help) && !/sign/i.test(said.help),
    "offline as the folders' access is asked, each folder says so, and nothing of a sign-in", said);
}
{
  // the folders' access asked, the call after the study folder's name, and the network gone while Drive's answer never
  // comes, as on a connection that died
  const access = held(), since = w.driveCalls().length;
  const named = () => w.driveCalls().slice(since).some((c) => c.batched && c.fields === "name" && c.answered);
  w.driveHolds((call) => (call.batched && /canAddChildren/.test(call.fields) && named() ? access.hold() : null));
  const other = await open(true, { at: `${origin}/web/setup?study=teststudy`, keepSettings: true });
  let said;
  await expecting(closing, async () => {
    await access.asked;
    await deviceOf(other).goesOffline(other, { cutting: true });
    said = await accessSaid(other);
    w.driveHolds(null);
    access.release();
    await deviceOf(other).close();
  }, { maybe: true });
  await check(said.key === "offline" && said.text === "Offline",
    "the network gone while the folders' access is under way, each folder says it is offline, the wait ended", said);
}
// a previews file whose pictures cannot be read, its index intact: each image shows no preview, and one chosen
// is chosen, with nothing left uncaught; nor is it when what the site keeps cannot be counted as it is stored
await expecting(/could not be (read|counted)|is corrupted/, async () => {
  await act(page, () => { CacheStorage.prototype.keys = () => Promise.reject(new Error("keys refused for the test")); });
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
  const kept = FILE(OURS);
  w.rewriteFile(kept, damage(Buffer.from(kept.bytes)));
  await dataManagement(page);
  await page.waitForFunction((sel) => document.querySelectorAll(sel).length === 3, firstCards("[data-preview=none]"));
  await check(true, "a previews file that cannot be read: each TIFF shows no preview, the photo still Drive's");
  await page.click(cell("a flat.tif"));
  await check(await look(page, () => document.querySelector("#detail-pane .detail.one .detail-name")?.textContent === "a flat.tif" && !!document.querySelector("#detail-pane a.copy-link")), "and an image chosen is chosen, the detail pane showing it with its links");
  // the test's last case, which lasts until it closes: the page says each preview it cannot read, and what it cannot
  // count, until then
  await done(0);
});
