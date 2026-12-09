// Drives req/shell/image/address (with req/setup/image's link) in headless Chromium on TestStudy against the stand-in Google of
// stand_in_drive.mjs: the study page's address names the image open, by its number in the study index, and the common model
// loaded on it; Back and Forward unload and load them again; opening such an address loads what it names; the address survives
// the image's rename and move and holds no id of the store. Exits 1 on a failed check, 2 when it cannot run.
//   node web-tests/image_address_driver.mjs ANSWERS STUDIES ROOT IMAGE SECOND
import fs from "node:fs";
import path from "node:path";
import { createHash } from "node:crypto";
import { standIn } from "./stand_in_drive.mjs";
import { openFromDrive } from "./drive_open.mjs";
import { idle } from "./page_until.mjs";
import { fromScratch, loadStored } from "./annotating.mjs";
import { storedDrafts } from "./device_storage.mjs";
import { modelName } from "../web/shared/image_names.js";
import { folderImages, holdImages } from "./folder_index.mjs";

const [answers, studies, rootDir, image, second] = process.argv.slice(2);
const { w, drive, ROOT, root, studyFile, origin, open, check, done } = await standIn({ answers, studies, rootDir, rooted: true });
const OTHER = "someone@example.com", OWNER = "owner@acme.example";
const STUDY = "/web/teststudy";

// the images are in a data folder of their own, the study index numbering them 1 and 2 in the order held
const DATA = w.of(ROOT).folder("Data").public().id;
w.of(DATA).writableOnlyBy("tester@example.com", OTHER);
const [first, other] = holdImages(w.of(DATA), [image, second]);
studyFile({ folders: [DATA] });
const indexed = () => folderImages(drive.files, DATA);
root.indexes(indexed());
// the second image's common model, beside it
const bytes = fs.readFileSync(second), sha = createHash("sha256").update(bytes).digest("hex");
const theModel = w.of(DATA).holds({ name: modelName(path.basename(second)), bytes: Buffer.from(JSON.stringify({ created: "2026-11-01T10:00:00Z", tagger: OWNER,
  image: { name: path.basename(second), sha256: sha }, labels: [{ threshold: 100, count: 7 }], marks: [{ id: "m1", x: 12, y: 12 }], checked: true })) }, { bySite: true });

// every address the page pushes or replaces, as it does, and a marker no navigation could leave standing
const recording = (ctx) => ctx.addInitScript(() => {
  if (window !== window.top) return;
  window.addresses = []; window.marker = "same page";
  for (const kind of ["pushState", "replaceState"]) {
    const was = History.prototype[kind];
    History.prototype[kind] = function (state, title, url) { window.addresses.push([kind, String(url ?? "")]); return was.call(this, state, title, url); };
  }
});
const where = (page) => page.evaluate(() => ({ path: location.pathname, hash: location.hash, entries: history.length, marker: window.marker, image: window.st.fileName || null,
  analysis: window.shellForTests.page.get("analysis"), pushes: window.addresses.filter(([k]) => k === "pushState").length }));
const imageIs = (page, name) => page.waitForFunction((n) => st.fileName === n && !!shellForTests.page.get("image") && $("#busy").hidden, name);
const opened = async (page, file) => { await openFromDrive(page, file, { in: DATA }); await imageIs(page, path.basename(file)); await idle(page); };
const modelOn = async (page) => { await loadStored(page); await page.waitForFunction(() => shellForTests.page.get("analysis") === "view"); await idle(page); };
const noImage = async (page) => { await page.waitForFunction(() => !shellForTests.page.get("image") && !st.fileName && $("#busy").hidden); await idle(page); };
const goes = async (page, how, hash) => {
  await idle(page);
  await page.evaluate((h) => history[h](), how);
  await page.waitForFunction((h) => location.hash === h, hash);
  await idle(page).catch(async (e) => { throw new Error(e.message.split("\n")[0] + "; the page was doing " + await page.evaluate(() => JSON.stringify(shellForTests.work.doing))); });
};
// the page as its own state says it, for two ways to the same place to be compared
const state = (page) => page.evaluate(() => {
  const image = shellForTests.page.get("image"), { planes: _, ...rest } = image ?? {};
  return JSON.stringify({ analysis: shellForTests.page.get("analysis"), modelShown: shellForTests.page.get("modelShown"), imageView: shellForTests.page.get("imageView"),
    flat: shellForTests.page.get("flat"), tags: shellForTests.page.get("tags"), image: image && rest, annotating: document.documentElement.hasAttribute("data-annotating"),
    status: $("#status").textContent, choices: [...document.querySelectorAll("#annotate-choices > button")].filter((b) => b.checkVisibility()).map((b) => b.id) });
});
const NO_STORE_ID = (addresses) => addresses.every(([, url]) => !/[A-Za-z0-9_-]{20,}/.test(url) && !url.includes(first.id) && !url.includes(other.id) && !url.includes(theModel.id));

// ---- choosing an image, then its common model, adds one entry each and navigates nowhere
let page = await open(true, { email: OTHER, prepare: recording });
const base = await where(page);
await opened(page, second);
let at = await where(page);
await check(at.path === STUDY && at.hash === "#2" && at.entries === base.entries + 1 && at.marker === "same page",
  "choosing an image in Load study images makes the address #<its number> and one more history entry, with no navigation", { base, at });
await page.waitForFunction(() => document.documentElement.dataset.gtLookup === "done" && !!$("#annotate-load").checkVisibility());
await modelOn(page);
at = await where(page);
await check(at.hash === "#2+model" && at.entries === base.entries + 2 && at.marker === "same page" && at.analysis === "view",
  "Load Common Model makes it #<number>+model, one more entry", { base, at });

// ---- Back unloads the model as Unload analysis does, and Back again the image
await goes(page, "back", "#2");
at = await where(page);
const afterBack = await state(page);
await check(at.analysis === "none" && at.image === path.basename(second) && at.path === STUDY && at.marker === "same page",
  "Back unloads the model: the image stays and the address is #<number>", at);
await goes(page, "back", "");
await noImage(page);
at = await where(page);
await check(at.path === STUDY && at.hash === "" && at.image === null && at.marker === "same page", "Back again unloads the image: the address is the study's own", at);

// ---- Forward loads what Back unloaded, the image and then the model
await goes(page, "forward", "#2");
await imageIs(page, path.basename(second)); await idle(page);
at = await where(page);
await check(at.image === path.basename(second) && at.analysis === "none" && at.hash === "#2", "Forward loads the image again", at);
await goes(page, "forward", "#2+model");
await page.waitForFunction(() => shellForTests.page.get("analysis") === "view"); await idle(page);
at = await where(page);
await check(at.analysis === "view" && at.hash === "#2+model" && at.entries === base.entries + 2, "Forward loads the model again, with no entry added", at);

// ---- the page's own Unload analysis leaves the address naming what is still open, and is the page Back left
const entries = at.entries, pushes = at.pushes;
await page.click("#annotate-clear");
await page.waitForFunction(() => shellForTests.page.get("analysis") === "none" && !document.documentElement.hasAttribute("data-held") && $("#busy").hidden);
await idle(page);
at = await where(page);
await check(at.hash === "#2" && at.entries === entries && at.pushes === pushes, "Unload analysis leaves the address naming the image, with no entry added", at);
const afterUnload = await state(page);
await check(afterBack === afterUnload, "the page after Back is exactly the page after its own Unload analysis", { afterBack, afterUnload });
await check(NO_STORE_ID(await page.evaluate(() => window.addresses)), "no address the page set holds the id of an image or a model in the store", await page.evaluate(() => window.addresses));
await page.context().close();

// ---- unsaved edits stay on the device through Back, and Continue is offered on reopening
page = await open(true, { email: OTHER, prepare: recording });
await opened(page, second);
await fromScratch(page, "#run");
await page.click("#fx-add"); await page.click("#fx-add");
await idle(page);
await goes(page, "back", "");
await noImage(page);
const drafts = await storedDrafts(page);
await check(drafts.length === 1 && drafts[0].sha256 === sha, "Back keeps the unsaved edits as the image's draft on this device", drafts.map((d) => d.sha256));
await goes(page, "forward", "#2");
await imageIs(page, path.basename(second));
await page.waitForFunction(() => document.documentElement.dataset.gtLookup === "done" && !!$("#annotate-local").checkVisibility());
await check(await page.evaluate(() => /^Resume work/.test($("#annotate-local").dataset.help)), "and reopening the image offers to continue them", await page.getAttribute("#annotate-local", "data-help"));
await page.context().close();

// ---- opening an address loads what it names
const visit = async (hash) => {
  const p = await open(true, { email: OTHER, prepare: recording, at: `${origin}${STUDY}${hash}` });
  return p;
};
page = await visit("#2");
await imageIs(page, path.basename(second)); await idle(page);
at = await where(page);
await check(at.image === path.basename(second) && at.analysis === "none" && at.hash === "#2", "opening /teststudy#2 loads image 2 and leaves the address", at);
await page.context().close();

page = await visit("#2+model");
await imageIs(page, path.basename(second));
await page.waitForFunction(() => shellForTests.page.get("analysis") === "view"); await idle(page);
at = await where(page);
await check(at.image === path.basename(second) && at.analysis === "view" && at.hash === "#2+model", "opening #2+model loads its common model too", at);
await check(await page.evaluate(() => !!shellForTests.page.get("image")) && (await page.evaluate(() => window.addresses.filter(([k]) => k === "pushState").length)) === 0,
  "an address opened pushes no entry of its own", await page.evaluate(() => window.addresses));
await page.context().close();

page = await visit("#99");
await page.waitForFunction(() => $("#status").textContent === "This study has no image numbered 99.");
await idle(page);
at = await where(page);
await check(at.image === null && !(await page.evaluate(() => shellForTests.page.get("image"))), "#99 loads nothing, and the status line says the study has no image numbered 99", at);
await page.context().close();

// the old address naming an image by its id in the store is no longer honoured
page = await visit(`#image=${first.id}`);
await idle(page);
at = await where(page);
await check(at.image === null && !(await page.evaluate(() => shellForTests.page.get("image"))), "#image=<id> opens nothing any more", at);
await page.context().close();

// ---- an image renamed and moved elsewhere in the store is still the same number
const MOVED = w.of(ROOT).folder("Moved").public().id;
w.renameFile(other, "renamed.png");
w.moveFile(other, MOVED);
studyFile({ folders: [DATA, MOVED] });
root.indexes(drive.files.filter((f) => !f.folder && /\.png$/.test(f.name) && (f.parent === DATA || f.parent === MOVED))
  .map((f) => ({ id: f.id, name: f.name, folder: f.parent, path: [f.parent === MOVED ? "Moved" : "Study folder"], size: f.bytes.length, sha: createHash("sha256").update(f.bytes).digest("hex"), modified: null,
    n: f.id === first.id ? 1 : 2 })));
page = await visit("#2");
await imageIs(page, "renamed.png"); await idle(page);
at = await where(page);
await check(at.image === "renamed.png" && at.hash === "#2", "after the image is renamed and moved, its address still opens it", at);
await page.context().close();

// ---- #<n>+model on an image with no model loads the image alone, and the address drops +model
w.removeFile(theModel);
studyFile({ folders: [DATA, MOVED] });
page = await visit("#2+model");
await imageIs(page, "renamed.png"); await idle(page);
await page.waitForFunction(() => location.hash === "#2");
at = await where(page);
await check(at.image === "renamed.png" && at.analysis === "none" && at.hash === "#2", "#2+model with no model loads the image, and the address becomes #2", at);
await page.context().close();
await done(0);
