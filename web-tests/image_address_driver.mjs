// Drives req/shell/image/address (with req/setup/image's link) in headless Chromium on TestStudy against the stand-in Google of
// stand_in_drive.mjs: the study page's address names the image open, by the start of its SHA-256 in the study index, and the common model
// loaded on it; Back and Forward unload and load them again; opening such an address loads what it names; the address survives
// the image's rename, move and upload again, an address of before by its number still opens it, and none holds an id of the store. Exits 1 on a failed check, 2 when it cannot run.
//   node web-tests/image_address_driver.mjs ANSWERS STUDIES ROOT IMAGE SECOND
import fs from "node:fs";
import path from "node:path";
import { createHash } from "node:crypto";
import { standIn } from "./stand_in_drive.mjs";
import { openFromDrive } from "./drive_open.mjs";
import { idle } from "./page_until.mjs";
import { fromScratch, loadStored } from "./annotating.mjs";
import { storedDrafts } from "./device_storage.mjs";
import { modelName } from "../web/formats/image_names.js";
import { folderImages, holdImages } from "./folder_index.mjs";
import { expecting, NETWORK_GONE } from "./harness.mjs";
import { BLOBS_READ_OFFLINE } from "./engine.mjs";
import { modelBytes } from "./world.mjs";
import { covering } from "./store_cells.mjs";
import { held } from "./held.mjs";

const [answers, studies, rootDir, image, second] = process.argv.slice(2);
const { w, drive, ROOT, root, studyFile, origin, open, check, done } = await standIn({ answers, studies, rootDir, rooted: true });
const OTHER = "someone@example.com", OWNER = "owner@acme.example";
const STUDY = "/web/teststudy";

// the images are in a data folder of their own, the study index numbering them 1 and 2 in the order held, as addresses of before named them
const DATA = w.of(ROOT).folder("Data").public().id;
w.of(DATA).writableOnlyBy("tester@example.com", OTHER);
const [first, other] = holdImages(w.of(DATA), [image, second]);
studyFile({ folders: [DATA] });
const indexed = () => folderImages(drive.files, DATA);
root.indexes(indexed());
// the second image's common model, beside it
const bytes = fs.readFileSync(second), sha = createHash("sha256").update(bytes).digest("hex");
// each image's address: the first seven hex digits of its SHA-256; one the index holds for no image
const H1 = "#" + createHash("sha256").update(fs.readFileSync(image)).digest("hex").slice(0, 7), H2 = "#" + sha.slice(0, 7), NOWHERE = "#0000000";
const theModel = w.of(DATA).holds({ name: modelName(path.basename(second)), bytes: await modelBytes({ created: "2026-11-01T10:00:00Z", tagger: OWNER,
  image: { name: path.basename(second), sha256: sha }, labels: [{ threshold: 100, count: 7 }], marks: [{ id: "m1", x: 12, y: 12 }], checked: true }) }, { bySite: true });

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
await check(at.path === STUDY && at.hash === H2 && at.entries === base.entries + 1 && at.marker === "same page",
  "choosing an image in Load study images makes the address #<its number> and one more history entry, with no navigation", { base, at });
await page.waitForFunction(() => document.documentElement.dataset.gtLookup === "done" && !!$("#annotate-load").checkVisibility());
await modelOn(page);
at = await where(page);
await check(at.hash === H2 + "+model" && at.entries === base.entries + 2 && at.marker === "same page" && at.analysis === "view",
  "Load Common Model makes it #<number>+model, one more entry", { base, at });

// ---- Back unloads the model as Unload analysis does, and Back again the image
await goes(page, "back", H2);
at = await where(page);
const afterBack = await state(page);
await check(at.analysis === "none" && at.image === path.basename(second) && at.path === STUDY && at.marker === "same page",
  "Back unloads the model: the image stays and the address is #<number>", at);
await goes(page, "back", "");
await noImage(page);
at = await where(page);
await check(at.path === STUDY && at.hash === "" && at.image === null && at.marker === "same page", "Back again unloads the image: the address is the study's own", at);

// ---- Forward loads what Back unloaded, the image and then the model
await goes(page, "forward", H2);
await imageIs(page, path.basename(second)); await idle(page);
at = await where(page);
await check(at.image === path.basename(second) && at.analysis === "none" && at.hash === H2, "Forward loads the image again", at);
await goes(page, "forward", H2 + "+model");
await page.waitForFunction(() => shellForTests.page.get("analysis") === "view"); await idle(page);
at = await where(page);
await check(at.analysis === "view" && at.hash === H2 + "+model" && at.entries === base.entries + 2, "Forward loads the model again, with no entry added", at);

// ---- the page's own Unload analysis leaves the address naming what is still open, and is the page Back left
const entries = at.entries, pushes = at.pushes;
await page.click("#annotate-clear");
await page.waitForFunction(() => shellForTests.page.get("analysis") === "none" && !document.documentElement.hasAttribute("data-held") && $("#busy").hidden);
await idle(page);
at = await where(page);
await check(at.hash === H2 && at.entries === entries && at.pushes === pushes, "Unload analysis leaves the address naming the image, with no entry added", at);
const afterUnload = await state(page);
await check(afterBack === afterUnload, "the page after Back is exactly the page after its own Unload analysis", { afterBack, afterUnload });
await check(NO_STORE_ID(await page.evaluate(() => window.addresses)), "no address the page set holds the id of an image or a model in the store", await page.evaluate(() => window.addresses));
await page.context().close();

// ---- Enter Edit Mode on the model loaded keeps the address, and Back unloads the model as Unload analysis does
page = await open(true, { email: OTHER, prepare: recording });
await opened(page, second);
await page.waitForFunction(() => document.documentElement.dataset.gtLookup === "done" && !!$("#annotate-load").checkVisibility());
await modelOn(page);
const viewed = await where(page);
page.once("dialog", (d) => d.accept());
await page.click("#edit-mode");
await page.waitForFunction(() => document.documentElement.hasAttribute("data-annotating") && !document.documentElement.hasAttribute("data-held") && $("#busy").hidden);
await idle(page);
at = await where(page);
await check(at.hash === H2 + "+model" && at.analysis === "edit" && at.entries === viewed.entries && at.pushes === viewed.pushes,
  "Enter Edit Mode on the model loaded leaves the address #<number>+model, with no entry added", { viewed, at });
await page.click("#fx-add"); await page.click("#fx-add");
await idle(page);
await goes(page, "back", H2);
at = await where(page);
await check(at.analysis === "none" && at.image === path.basename(second) && at.path === STUDY && at.marker === "same page" && !(await page.evaluate(() => document.documentElement.hasAttribute("data-annotating"))),
  "Back from Edit Mode unloads the model, as Unload analysis does: the image stays and the address is #<number>", at);
const editDrafts = await storedDrafts(page);
await check(editDrafts.length === 1 && editDrafts[0].sha256 === sha, "the edits stay on this device as the image's draft", editDrafts.map((d) => d.sha256));
await page.waitForFunction(() => document.documentElement.dataset.gtLookup === "done" && !!$("#annotate-local").checkVisibility());
await check(await page.evaluate(() => /^Resume work/.test($("#annotate-local").dataset.help)), "and Continue is offered", await page.getAttribute("#annotate-local", "data-help"));
await goes(page, "back", "");
await noImage(page);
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
await goes(page, "forward", H2);
await imageIs(page, path.basename(second));
await page.waitForFunction(() => document.documentElement.dataset.gtLookup === "done" && !!$("#annotate-local").checkVisibility());
await check(await page.evaluate(() => /^Resume work/.test($("#annotate-local").dataset.help)), "and reopening the image offers to continue them", await page.getAttribute("#annotate-local", "data-help"));
await page.context().close();

// ---- opening an address loads what it names
const visit = async (hash) => {
  const p = await open(true, { email: OTHER, prepare: recording, at: `${origin}${STUDY}${hash}` });
  return p;
};
const asked = drive.calls.length;
page = await visit(H2);
await imageIs(page, path.basename(second)); await idle(page);
at = await where(page);
await check(at.image === path.basename(second) && at.analysis === "none" && at.hash === H2, "opening /teststudy#2 loads image 2 and leaves the address", at);
const named = drive.calls.slice(asked).filter((c) => c.kind === "details" && c.id === other.id);
await check(!named.length, "an image opened by its address asks Drive for no name: the index gave it", named.map((c) => c.url));
await page.context().close();

page = await visit(H2 + "+model");
await imageIs(page, path.basename(second));
await page.waitForFunction(() => shellForTests.page.get("analysis") === "view"); await idle(page);
at = await where(page);
await check(at.image === path.basename(second) && at.analysis === "view" && at.hash === H2 + "+model", "opening #2+model loads its common model too", at);
await check(await page.evaluate(() => !!shellForTests.page.get("image")) && (await page.evaluate(() => window.addresses.filter(([k]) => k === "pushState").length)) === 0,
  "an address opened pushes no entry of its own", await page.evaluate(() => window.addresses));
await page.context().close();

// ---- an address of before, by the image's number in the index, opens it and becomes its own address; so does a longer SHA-256
page = await visit("#2+model");
await imageIs(page, path.basename(second));
await page.waitForFunction(() => shellForTests.page.get("analysis") === "view"); await idle(page);
at = await where(page);
const legacy = await page.evaluate(() => window.addresses);
await check(at.hash === H2 + "+model" && at.pushes === 0 && legacy.some(([k, url]) => k === "replaceState" && url.endsWith(H2 + "+model")),
  "#2+model, an address of before, loads image 2 and its model, the address replaced by its own with no entry added", { at, legacy });
await page.context().close();
page = await visit("#" + sha.slice(0, 16));
await imageIs(page, path.basename(second)); await idle(page);
at = await where(page);
await check(at.image === path.basename(second) && at.hash === H2, "a longer start of the SHA-256 opens the image, the address made its own", at);
await page.context().close();

page = await visit(NOWHERE);
await page.waitForFunction(() => $("#status").textContent === "This study has no image 0000000.");
await idle(page);
at = await where(page);
await check(at.image === null && !(await page.evaluate(() => shellForTests.page.get("image"))), "#0000000 loads nothing, and the status line says the study has no image 0000000", at);
const refused = await page.evaluate(() => window.addresses);
await check(at.hash === "" && at.pushes === 0 && refused.some(([k, url]) => k === "replaceState" && !url.includes("#")), "and the address is replaced, with no entry added, by what is open: the study's own", refused);
await opened(page, second);
await goes(page, "back", "");
await noImage(page);
await check((await where(page)).hash === "", "an image loaded after that is named in an entry of its own, which Back unloads", await where(page));
await page.context().close();

// ---- the index cannot be read: the device's kept index answers, and with none the status says so. The image kept is
// read offline, which Playwright's WebKit refuses (engine.mjs)
if (BLOBS_READ_OFFLINE) {
  page = await open(true, { email: OTHER, prepare: recording });
  await opened(page, second);
  await goes(page, "back", "");
  await noImage(page);
  await page.evaluate(() => { const was = Date.now; Date.now = () => was() + 36e5; });
  await expecting(new RegExp(NETWORK_GONE.source + "|sign-in did not load"), async () => {
    await page.context().setOffline(true);
    await goes(page, "forward", H2);
    await imageIs(page, path.basename(second)); await idle(page);
    at = await where(page);
    await check(at.image === path.basename(second) && at.hash === H2, "with the index unreadable, #2 opens image 2 from the index kept on this device", at);
    await goes(page, "back", "");
    await noImage(page);
    await check((await where(page)).image === null, "and Back unloads it: the kept index says its number too", await where(page));
    await page.context().setOffline(false);
  });
  await page.context().close();
}

w.driveDown();
await expecting(/ERR_FAILED|Failed to fetch|could not|not read/i, async () => {
  page = await visit(H2);
  await page.waitForFunction((t) => $("#status").textContent === t, "Could not read the study's images to find image " + H2.slice(1) + ".");
  await idle(page);
  at = await where(page);
  await check(at.image === null && at.hash === "", "with no index kept either, the status says the images could not be read, not that there is no image 2, and the address names what is open", at);
});
w.driveDown(false);
await page.context().close();

// the old address naming an image by its id in the store is no longer honoured
page = await visit(`#image=${first.id}`);
await idle(page);
at = await where(page);
await check(at.image === null && !(await page.evaluate(() => shellForTests.page.get("image"))), "#image=<id> opens nothing any more", at);
await page.context().close();

// ---- an image renamed and moved elsewhere in the store keeps its address
const MOVED = w.of(ROOT).folder("Moved").public().id;
w.renameFile(other, "renamed.png");
w.moveFile(other, MOVED);
studyFile({ folders: [DATA, MOVED] });
root.indexes(drive.files.filter((f) => !f.folder && /\.png$/.test(f.name) && (f.parent === DATA || f.parent === MOVED))
  .map((f) => ({ id: f.id, name: f.name, folder: f.parent, path: [f.parent === MOVED ? "Moved" : "Study folder"], size: f.bytes.length, sha: createHash("sha256").update(f.bytes).digest("hex"), modified: null,
    n: f.id === first.id ? 1 : 2 })));
page = await visit(H2);
await imageIs(page, "renamed.png"); await idle(page);
at = await where(page);
await check(at.image === "renamed.png" && at.hash === H2, "after the image is renamed and moved, its address still opens it", at);
await page.context().close();

// ---- the same image uploaded again under a new id, in an index written anew that numbers it otherwise, keeps its address
const again = w.of(MOVED).holds({ name: "again.png", mimeType: "image/png", bytes: fs.readFileSync(second) });
const rewritten = drive.files.filter((f) => f.id === first.id || f.id === again.id)
  .map((f) => ({ id: f.id, name: f.name, folder: f.parent, path: ["Study folder"], size: f.bytes.length, sha: createHash("sha256").update(f.bytes).digest("hex"), modified: null, n: f.id === first.id ? 1 : 3 }));
root.indexes(rewritten);
page = await visit(H2);
await imageIs(page, "again.png"); await idle(page);
at = await where(page);
await check(at.image === "again.png" && at.hash === H2, "the image uploaded again under a new id, numbered anew, opens at the same address", at);
await page.context().close();
w.removeFile(again);
root.indexes(drive.files.filter((f) => !f.folder && /\.png$/.test(f.name) && (f.parent === DATA || f.parent === MOVED))
  .map((f) => ({ id: f.id, name: f.name, folder: f.parent, path: [f.parent === MOVED ? "Moved" : "Study folder"], size: f.bytes.length, sha: createHash("sha256").update(f.bytes).digest("hex"), modified: null,
    n: f.id === first.id ? 1 : 2 })));

// ---- #<n>+model on an image with no model loads the image alone, and the address drops +model
w.removeFile(theModel);
studyFile({ folders: [DATA, MOVED] });
page = await visit(H2 + "+model");
await imageIs(page, "renamed.png"); await idle(page);
await page.waitForFunction((h) => location.hash === h, H2);
at = await where(page);
await check(at.image === "renamed.png" && at.analysis === "none" && at.hash === H2, "#2+model with no model loads the image, and the address becomes #2", at);
await page.context().close();
// ---- an address-driven load that fails leaves nothing in progress: Load Common Model on the image still open names itself
w.of(DATA).holds({ name: modelName(path.basename(image)), bytes: await modelBytes({ created: "2026-11-01T10:00:00Z", tagger: OWNER,
  image: { name: path.basename(image), sha256: createHash("sha256").update(fs.readFileSync(image)).digest("hex") }, labels: [{ threshold: 100, count: 3 }], marks: [{ id: "m1", x: 9, y: 9 }], checked: true }) }, { bySite: true });
studyFile({ folders: [DATA, MOVED] });
page = await visit(H1);
await imageIs(page, path.basename(image)); await idle(page);
await page.waitForFunction(() => document.documentElement.dataset.gtLookup === "done" && !!$("#annotate-load").checkVisibility());
w.removeFile(other);
await expecting(/not found|404|Failed to load/i, async () => {
  await page.evaluate((h) => { location.hash = h; }, H2);
  await page.waitForFunction(() => $("#remote-dlg").open);
  await idle(page);
  await page.keyboard.press("Escape");
});
await page.waitForFunction(() => !$("#remote-dlg").open);
await check((await where(page)).image === path.basename(image), "image 2 could not be loaded: image 1 stays open", await where(page));
const failed = await where(page);
await check(failed.hash === H1, "and the address is replaced by what is open, #1, not left naming image 2", failed);
await modelOn(page);
at = await where(page);
await check(at.analysis === "view" && at.hash === H1 + "+model" && at.pushes === failed.pushes + 1, "Load Common Model on it works and names itself in an entry of its own", { failed, at });
const asked2 = drive.calls.length;
await goes(page, "back", H1);
at = await where(page);
await check(at.analysis === "none" && at.image === path.basename(image) && at.hash === H1 && !drive.calls.slice(asked2).some((c) => c.id === other.id),
  "Back from it unloads the model and never retries image 2", { at, retried: drive.calls.slice(asked2).filter((c) => c.id === other.id).map((c) => c.url) });
await page.evaluate((h) => { location.hash = h; }, NOWHERE);
await page.waitForFunction(() => $("#status").textContent === "This study has no image 0000000.");
await idle(page);
at = await where(page);
await check(at.image === path.basename(image) && at.hash === H1, "a SHA-256 the index does not hold, asked for with image 1 open, leaves it open and the address naming it", at);
await page.context().close();

// ---- an address naming an image the store no longer holds: begun early, it meets the image gone, and the open from the
// address says so
page = await open(true, { email: OTHER });
await idle(page);
await expecting(/not found|404|Failed to load/i, async () => {
  await covering(page, "study.addressImage", "id", "deleted", async () => {
    const gone = page.waitForResponse((r) => r.status() === 404 && r.url().includes(other.id));
    await page.evaluate((h) => { history.replaceState(null, "", h); location.reload(); }, H2); // visits again on purpose (a reload is the subject): the early begin runs only as the study loads
    await gone;
    await page.waitForFunction(() => !window.shellForTests?.work.doing.includes("the address's image begun"));
  });
  await page.waitForFunction(() => $("#remote-dlg").open && /no longer in/.test($("#remote-msg").textContent));
  await idle(page);
});
const opens = await page.evaluate(() => shellForTests.page.get("image") ?? null);
await check(opens === null, "an address naming an image deleted from the store opens nothing", opens);
await page.context().close();

// ---- the same address begun early, meeting the network gone under its download: the open from the address meets that itself,
// and nothing is left working
const begun = () => page.waitForFunction(() => !window.shellForTests?.work.doing.includes("the address's image begun"));
const downloading = held();
drive.hold = (c) => (c.kind === "download" && c.id === first.id ? downloading.hold() : null);
page = await open(true, { email: OTHER, at: `${origin}${STUDY}${H1}` });
await expecting(new RegExp(NETWORK_GONE.source + "|ERR_INTERNET_DISCONNECTED|ERR_FAILED"), async () => {
  await covering(page, "study.addressImage", "id", "offline", async () => {
    await downloading.asked;
    await page.context().setOffline(true, { cutting: true });
    await begun();
  });
  await page.context().setOffline(false);
  drive.hold = () => null; downloading.release();
  await idle(page);
}, { maybe: true });
await page.context().close();
await done(0);
