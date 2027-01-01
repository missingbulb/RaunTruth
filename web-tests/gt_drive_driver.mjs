// Drives who may save an image's model on TestStudy, and what a save or an opening meets, in headless Chromium against the
// stand-in Google of stand_in_drive.mjs serving ROOT, the study's root. Checks req/shell/data/roles and req/shell/annotate/no-save
// (who may save: where the store lets the user write the image's folder), req/shell/extractions/marks-shown (an image whose ground
// truth is wanted), req/shell/extractions/unique-names, and the access, the roles and the root's early read (req/shell/study/early-reads)
// asked as the network goes, Drive fails or the root is deleted. A model's own story is model_to_lock_saga_driver.mjs's. Exits 1 on
// a failed check, 2 when it cannot run.
// How it works: it reaches the stand-in Drive's own state (its files, the writes made, the folders view-only) to arrange and
// read a save, and counts what the page keeps through the store_cells instrument; the rest arranges, acts and reads through the world.
import { fromScratch, standIn, held, unsettled, idle, expecting, NETWORK_GONE, look, act } from "./world.mjs";
import { createHash } from "node:crypto";
import { STEP } from "./deadlines.mjs";
import { modelName } from "../web/formats/image_names.js";
import { folderImages } from "./folder_index.mjs";
import { covering } from "./instruments/store_cells.mjs";

const [answers, studies, rootDir] = process.argv.slice(2);
const drive = await standIn({ answers, studies, rootDir, gt: false, rooted: true });
const { w, ROOT, FILES, writes, viewOnly, studyFile, open, deviceOf, check, done } = drive;
// the study index says which folder each image is in, which is where its model is saved
drive.root.indexes(folderImages(FILES, ROOT));
const id = (name) => FILES.find((f) => f.folder && f.name === name)?.id;
// the access line once read: what it says, and whether it takes any room
const line = (page) => page.waitForFunction(() => { const e = document.querySelector("#left .gt-access"); return e?.dataset.access ? { access: e.dataset.access, text: e.textContent.trim(), room: e.getClientRects().length > 0 && e.offsetHeight > 0 } : null; }).then((h) => h.jsonValue());
// the study's image opened from its folder, and annotation from scratch chosen for it: the access line once read
const openPng = async (page, image = png) => {
  await page.click("#load-remote");
  await page.dblclick(`#remote-list .item[data-id="${image.id}"]`);
  await check(await look(page, (n) => st.fileName === n && !$("#run").disabled, image.name), "the study's image opened from its folder");
};
const asTagger = async (page) => { await openPng(page); await fromScratch(page, "#run"); return line(page); };
const [png, beta] = FILES.filter((f) => /\.png$/.test(f.name));
// whether the page offers Save, and the line it gives
const saves = (page) => look(page, () => ({ save: !$("#gt-submit").hidden, download: !$("#analysis-dl").hidden, access: $("#left .gt-access").dataset.access || "" }));

// a user the store lets only view the image's folder may not save;
// the second image is one the study's owner requested ground truth for, which its index entry says (req/shell/extractions/marks-shown)
drive.root.indexes(folderImages(FILES, ROOT).map((im) => (im.id === beta.id ? { ...im, requested: true } : im)));
viewOnly.add(ROOT);
let page = await open(true);
await asTagger(page);
await page.waitForFunction(() => $("#left .gt-access").dataset.access === "nosave");
await check(!(await saves(page)).save && (await saves(page)).download, "where the store lets the user only view the image's folder, there is no Save, and Download is there", await saves(page));
await act(page, () => document.querySelector("#load-remote").click());
await page.waitForFunction(() => document.querySelector("#remote-dlg").open);
const other = await page.waitForFunction((id) => document.querySelector(`#remote-list .item.wanted[data-id="${id}"] .strip`)?.textContent || null, beta.id, { timeout: STEP }).then((h) => h.jsonValue(), () => "");
const wanted = await look(page, (id) => document.querySelector(`#remote-list .item[data-id="${id}"]`)?.classList.contains("wanted"), png.id);
await check(!wanted && other === "Wanted", "the Drive dialog marks Wanted the image whose index entry holds a request, and not the other", { wanted, other });
await deviceOf(page).close();
viewOnly.delete(ROOT);

// req/shell/extractions/unique-names: a second image of the same name once the extension is dropped, in the same folder: Update Common
// Model writes nothing and says why; once it is renamed (and the index says so) the save goes through
const sub = modelName(png.name);
const twin = w.of(ROOT).holds({ name: png.name.replace(/\.png$/, ".jpg"), bytes: Buffer.from(png.bytes) });
const indexed = (images) => drive.root.indexes(images.map((f) => ({ id: f.id, name: f.name, folder: ROOT, path: ["Study folder"], size: f.bytes.length, sha: createHash("sha256").update(f.bytes).digest("hex"), modified: null })));
indexed([png, beta, twin]);
studyFile({ marks: {} });
page = await open(true);
await asTagger(page);
const before = writes.length;
await page.click("#fx-add");
const refused = await (async () => {
  await act(page, () => $("#gt-submit").click());
  await page.waitForFunction(() => $("#gt-dlg").open);
  await page.click("#gt-send");
  await page.waitForFunction(() => /Another image|Updated|not updated/.test($("#gt-msg").textContent));
  return page.textContent("#gt-msg");
})();
await check(refused === "Another image in this folder has this name. Rename one in Drive so each can have its own model." && writes.length === before,
  "an image whose name another image in its folder shares gets no model: nothing is written and the approved sentence is said", { refused, writes: writes.slice(before) });
await page.click("#gt-close");
await deviceOf(page).close();
w.renameFile(twin, "other_name.jpg");
indexed([png, beta, twin]);
studyFile({ marks: {} });
page = await open(true);
await asTagger(page);
await page.click("#fx-add");
await act(page, () => $("#gt-submit").click());
await page.waitForFunction(() => $("#gt-dlg").open && !$("#gt-send").disabled);
await page.click("#gt-send");
await page.waitForFunction(() => /^Updated|Another image|not updated/.test($("#gt-msg").textContent));
await check(/^Updated/.test(await page.textContent("#gt-msg")) && !!FILES.find((f) => f.parent === ROOT && f.name === sub), "once the names differ the save goes through", await page.textContent("#gt-msg"));
await check(!id("Analysis") && !FILES.some((f) => /\.needs_gt$/.test(f.name)), "and nothing made an Analysis folder or a Needs GT marker", FILES.map((f) => f.name));
await deviceOf(page).close();

// the access to the image's folder not read, which the visit asks once: offline, the line says the work stays on this device
// and an upload waits for a click online; with Drive failing to answer, it shows the error; neither speaks of a sign-in. The image is
// in a folder below the root that the study does not name, so no question of the study's opening has told its access already
const below = w.of(ROOT).folder("Below"), deep = below.holds({ name: "deep.png", bytes: Buffer.from(png.bytes) });
drive.root.indexes([...folderImages(FILES, ROOT), { id: deep.id, name: deep.name, folder: below.id, path: ["Study folder", "Below"], size: png.bytes.length, sha: createHash("sha256").update(png.bytes).digest("hex"), modified: null }]);
let said;
for (const offline of [true, false]) {
  w.driveFails((call) => /canAddChildren/.test(call.fields) && !call.batched);
  page = await open(true);
  await openPng(page, deep);
  await expecting(new RegExp(NETWORK_GONE.source + "|ERR_FAILED"), async () => {
    if (offline) {
      // the network goes as the access is asked
      const asked = held();
      w.driveHolds((call) => (/canAddChildren/.test(call.fields) ? asked.hold() : null));
      said = await covering(page, "tagger.access", "verdict", "offline", async () => {
        await unsettled(page).click("#annotate-scratch");
        await asked.asked;
        await deviceOf(page).goesOffline(page, { cutting: true });
        w.driveHolds(null);
        asked.release();
        return line(page);
      });
    } else {
      await fromScratch(page, "#run", { run: false });
      said = await line(page);
    }
    await deviceOf(page).close();
  }, { maybe: true });
  w.driveFails(null);
  if (offline) await check(said.access === "offline" && /offline/.test(said.text) && /on this device/.test(said.text) && !/sign/i.test(said.text),
    "offline, the line says the work stays on this device, and nothing of a sign-in", said);
  else await check(said.access === "failed" && NETWORK_GONE.test(said.text) && /[^.]\.$/.test(said.text) && !/sign/i.test(said.text),
    "with Drive failing to answer, the line shows the error, one full stop ending it, and nothing of a sign-in", said);
}

// req/shell/data/roles: the roles asked as the study opens, and the network gone under the question: no Study Setup and no Upload
// on a guess, though this user manages the study
{
  const asked = held();
  w.driveHolds((call) => (call.batched && /canAddChildren/.test(call.fields) ? asked.hold() : null));
  page = await open(true, { at: `${drive.origin}/web/teststudy` });
  let shown;
  await expecting(new RegExp(NETWORK_GONE.source + "|ERR_FAILED|ERR_INTERNET_DISCONNECTED|not kept|roles not read"), async () => {
    await covering(page, "study.roles", "verdict", "offline", async () => {
      await asked.asked;
      // the study's files read first, which the question does not wait on
      await page.waitForFunction(() => !window.shellForTests?.work.doing.includes("the study's files"));
      const unread = page.waitForEvent("console", { predicate: (m) => /roles not read/.test(m.text()), timeout: STEP });
      await deviceOf(page).goesOffline(page, { cutting: true });
      await unread;
    });
    // the network back as soon as the question failed, so the study's own parts load
    await deviceOf(page).backOnline(page);
    await page.waitForFunction(() => document.querySelector("#status")?.textContent.startsWith("Ready"));
    w.driveHolds(null); asked.release();
    shown = await look(page, () => ({ setup: !document.querySelector("#open-setup").hidden, upload: !document.querySelector("#gt-submit").hidden }));
    await deviceOf(page).close();
  }, { maybe: true });
  await check(!shown.setup && !shown.upload, "the roles not answered, neither Study Setup nor Upload is offered on a guess", shown);
}

// req/shell/study/early-reads: the study's root read as the study opens, and the network gone under it: the reads that take
// it over meet that themselves
{
  const listing = held();
  w.driveHolds((call) => (call.kind === "list" && call.parent === ROOT ? listing.hold() : null));
  page = await open(true, { at: `${drive.origin}/web/teststudy` });
  await expecting(new RegExp(NETWORK_GONE.source + "|ERR_FAILED|ERR_INTERNET_DISCONNECTED|not kept|not read"), async () => {
    await covering(page, "study.earlyRoot", "listing", "offline", async () => {
      await listing.asked;
      await deviceOf(page).goesOffline(page, { cutting: true });
      await page.waitForFunction(() => !window.shellForTests?.work.doing.includes("the study's root read"));
    });
    await deviceOf(page).backOnline(page);
    w.driveHolds(null); listing.release();
    await idle(page);
  }, { maybe: true });
  await deviceOf(page).close();
}
// and the root deleted elsewhere under it: the root's read meets it gone, the reads that take it over meet that themselves
{
  const listing = held(), record = FILES.find((f) => f.id === ROOT);
  w.driveHolds((call) => (call.kind === "list" && call.parent === ROOT ? listing.hold() : null));
  page = await open(true, { at: `${drive.origin}/web/teststudy` });
  await expecting(/404|not found|not read|not kept/i, async () => {
    await covering(page, "study.earlyRoot", "listing", "deleted", async () => {
      await listing.asked;
      w.removeFile(record);
      w.driveHolds(null); listing.release();
      await page.waitForFunction(() => !window.shellForTests?.work.doing.includes("the study's root read"));
    });
    w.restoreFile(record);
    await idle(page);
  }, { maybe: true });
  await deviceOf(page).close();
}
await done(0);
