// Drives req/shell/extractions/lock in headless Chromium on TestStudy, against the stand-in Google of stand_in_drive.mjs
// serving ROOT and the stand-in worker answering from ANSWERS: the study's owner saves an image's model and locks it beside Update
// Common Model, the study file's marks then naming the model and the owner; Update Common Model disabled while it is locked and
// enabled again once unlocked; someone else seeing the lock, disabled, only where the model is locked, Load Common Model's badge
// showing it; and a GT or official mark of before showing no lock. Exits 1 on a failed check, 2 when it cannot run.
//   node web-tests/model_lock_driver.mjs ANSWERS STUDIES ROOT IMAGE
// How it works: one case reaches past a person's acts: the disabled Update Common Model forced on in the page and
// pressed, to show that the upload a locked model refuses is refused there too and not only by the button; the store
// outcomes are claimed through store_cells.mjs.
import { standIn, openFromDrive, pickRecent, untilModeled, idle, orMissed, fromScratch, expecting, held, unsettled, look, act, answersDialog } from "./world.mjs";
import fs from "node:fs";
import path from "node:path";
import { createHash } from "node:crypto";
import { STEP } from "./deadlines.mjs";
import { modelName } from "../web/formats/image_names.js";
import { folderImages, holdImages } from "./folder_index.mjs";
import { covering } from "./instruments/store_cells.mjs";

const [answers, studies, rootDir, image] = process.argv.slice(2);
const { w, ROOT, studyFile, root, settings, open, deviceOf, check, done, EMAIL } = await standIn({ answers, studies, rootDir });
const OTHER = "someone@example.com";
// the study index says which folder each image is in, which is where its model is saved
// the images are in a data folder of their own, which the study file lists and Drive lets a tagger write, as it does not the root
const DATA = w.of(ROOT).folder("Data").public().id;
w.of(DATA).writableOnlyBy("tester@example.com", OTHER);
holdImages(w.of(DATA), [image]);
studyFile({ folders: [DATA] });
root.indexes(folderImages(w.driveFiles(), DATA));
const sha = createHash("sha256").update(fs.readFileSync(image)).digest("hex");
const modelOf = () => w.driveFiles().find((f) => f.parent === DATA && f.name === modelName(path.basename(image)));
const marks = () => root.study()?.marks?.[sha] ?? {};

const NAME = path.basename(image);
const opened = async (page) => {
  await openFromDrive(page, image, { in: DATA });
  await page.waitForFunction((n) => st.fileName === n && !!window.shellForTests?.page.get("image") && document.documentElement.dataset.gtLookup === "done", NAME);
  await idle(page);
};
// the lock beside Update Common Model as it stands: {shown, pressed, disabled, label}
const lock = (page) => look(page, () => {
  const b = document.querySelector("#gt-lock");
  return { shown: b.checkVisibility(), pressed: b.getAttribute("aria-pressed"), disabled: b.disabled, label: b.getAttribute("aria-label"), icon: !!b.querySelector(".lock-icon"),
    help: document.querySelector("#gt-lock-help").checkVisibility() };
});
const submit = (page) => look(page, () => ({ disabled: document.querySelector("#gt-submit").disabled, help: document.querySelector("#gt-submit").dataset.help ?? "" }));
// the lock pressed, and the page done with its write
const press = async (page) => { await page.click("#gt-lock"); await idle(page); };
// Load Common Model's badge, its lock icon where it shows one
const badge = (page) => look(page, () => { const b = document.querySelector("#annotate-load .badge"); return b?.checkVisibility() ? !!b.querySelector(".lock-icon") : null; });
// the image's model entered in edit mode from Load Common Model
const editCommon = async (page) => {
  await page.waitForFunction(() => !!$("#annotate-load").checkVisibility() && $("#annotate-load").dataset.loads === "common" && !$("#annotate-load").disabled);
  await page.click("#annotate-load");
  await page.waitForFunction(() => /^Showing/.test($("#annotate-say").textContent.trim()));
  // someone else's model asks first whether to work over it (req/shell/analysis/others-model): they go on
  answersDialog(page, true);
  await page.click("#edit-mode");
  await page.waitForFunction(() => document.documentElement.hasAttribute("data-annotating") && !document.documentElement.hasAttribute("data-held"));
  await idle(page);
};

// the owner, with no model yet: no lock to show
let page = await open(true);
await opened(page);
await fromScratch(page, "#run");
await untilModeled(page, "teststudy");
await check(!(await lock(page)).shown, "with no model on the image there is no lock");
// the model saved, as Update Common Model saves it
await act(page, () => $("#gt-submit").click());
await page.waitForFunction(() => $("#gt-dlg").open && !$("#gt-send").disabled);
await page.click("#gt-send");
await page.waitForFunction(() => /^Updated/.test($("#gt-msg").textContent));
await page.click("#gt-close");
await idle(page);
const model = modelOf();
await check(!!model, "the model is saved beside the image");
let l = await orMissed(page.waitForFunction(() => document.querySelector("#gt-lock").checkVisibility(), null, { timeout: STEP })) && await lock(page);
await check(l && l.shown && l.help && !l.disabled && l.pressed === "false" && l.icon && l.label === "Lock the model",
  "to the study's owner, right after the upload, the lock shows beside Update Common Model, open, with its (?)", l);

// an edit leaves something to send: Update Common Model enabled, then the lock disables it
await page.click("#fx-add");
await page.waitForFunction(() => !document.querySelector("#gt-submit").disabled);
const w0 = w.driveWrites().length;
await press(page);
l = await lock(page);
await check(l.pressed === "true" && !l.disabled && l.label === "Unlock the model", "pressed, the lock closes and offers to unlock", l);
await check(JSON.stringify(marks()) === JSON.stringify({ locked: { file: model.id, by: EMAIL, sha256: createHash("sha256").update(model.bytes).digest("hex") } }) && w.driveWrites().length - w0 === 1,
  "the study file's marks name the model, the owner who locked it and the model's SHA-256, in one write", { marks: marks(), writes: w.driveWrites().slice(w0) });
let s = await submit(page);
await check(s.disabled && /locked by the study's owner/.test(s.help), "while the model is locked, Update Common Model is disabled, its tooltip saying why, with the edit still to send", s);
// the study's own upload reached anyway, as by a button forced on: no upload opens, the status line says why
await act(page, () => { const b = $("#gt-submit"); b.disabled = false; b.click(); });
await idle(page);
const forced = await look(page, () => ({ open: $("#gt-dlg").open, status: $("#status").textContent }));
await check(!forced.open && forced.status === "Not uploaded: the study owner locked this model", "and a locked model's upload is never opened, the status line saying why", forced);
await look(page, () => { window.shellForTests.tasks.stepped?.(); });

// unlocked: the lock opens, the mark goes, and Update Common Model is enabled for the edit again
await press(page);
l = await lock(page);
s = await submit(page);
await check(l.pressed === "false" && !marks().locked && !s.disabled, "pressed again, the model is unlocked, its mark gone, and Update Common Model enabled", { l, marks: marks(), s });
await press(page);
await check(marks().locked?.file === model.id, "and locked once more");
// another image's model locked elsewhere since the page read the study: that lock stays as this one comes off and goes on again
await covering(page, "tagger.lock", "copy", "edited", async () => {
  studyFile({ marks: { ...root.study().marks, other: { locked: { file: "their-model", by: OTHER } } } });
  await press(page);
  return () => !marks().locked && root.study().marks.other?.locked.file === "their-model";
});
await press(page);
await check(marks().locked?.file === model.id && root.study().marks.other?.locked.file === "their-model", "and it is locked again beside it", root.study().marks);
// req/shell/drive/outcomes: unlocked once the study file is renamed elsewhere, then once the network goes under the write: the lock
// stays, and the status says it was not changed
const name = settings.name, stays = async () => ({ locked: marks().locked?.file === model.id, pressed: (await lock(page)).pressed, said: await page.textContent("#status"), whole: await page.getAttribute("#status", "data-help") });
await covering(page, "tagger.lock", "copy", "renamed", async () => { w.renameFile(settings, "renamed elsewhere.json"); await press(page); });
w.renameFile(settings, name);
let kept = await stays();
await check(kept.locked && kept.pressed === "true" && kept.said === "Model lock not changed" && /renamed or moved/.test(kept.whole), "unlocked once the study file is renamed elsewhere, the lock stays and the status says why", kept);
const writing = held();
w.driveHolds(() => writing.hold());
await expecting(/Failed to fetch|ERR_INTERNET_DISCONNECTED|ERR_FAILED/, async () => {
  await covering(page, "tagger.lock", "copy", "offline", async () => {
    await unsettled(page).click("#gt-lock");
    await writing.asked;
    await deviceOf(page).goesOffline(page, { cutting: true });
    await idle(page);
  });
  w.driveHolds(null); writing.release();
}, { maybe: true });
kept = await stays();
await check(kept.locked && kept.pressed === "true" && kept.said === "Model lock not changed: you are offline", "unlocked as the network goes, the lock stays and the status says it was not changed", kept);
await deviceOf(page).backOnline(page);
// unlocked, and signed out in another tab while the write is under way: the lock stays, and the status says it was not changed
const unlocking = held();
w.driveHolds(() => unlocking.hold());
await expecting(/401|webmanifest|sign/i, async () => {
  await covering(page, "tagger.lock", "copy", "signed-out", async () => {
    await unsettled(page).click("#gt-lock");
    await unlocking.asked;
    await w.device().signedOutElsewhere(page, { cutting: true });
    w.driveHolds(null); unlocking.release();
    await idle(page);
  });
}, { maybe: true });
kept = await stays();
await check(kept.locked && kept.pressed === "true" && kept.said === "Model lock not changed: you are signed out of Google", "unlocked as the sign-in goes elsewhere, the lock stays and the status says it was not changed for want of a sign-in", kept);
await deviceOf(page).close();

// someone else, the model locked: the lock shown closed and disabled, Load Common Model's badge showing it
page = await open(true, { email: OTHER, name: "Someone" });
await opened(page);
await check(await badge(page) === true, "to someone else, Load Common Model carries the lock where the model is locked", await badge(page));
await editCommon(page);
l = await lock(page);
s = await submit(page);
await check(l.shown && l.disabled && l.pressed === "true", "they see the lock, closed and disabled", l);
await check(s.disabled && /locked by the study's owner/.test(s.help), "and Update Common Model disabled, its tooltip saying the owner locked it", s);
// the recents list the image with its lock, in gold (owner, 2026-12-08), and keep what they showed on this device
await pickRecent(page, null);
await orMissed(page.waitForSelector('#recent .gt-tag[data-state="locked"] .lock-icon', { state: "attached", timeout: STEP }));
await idle(page);
const recent = await look(page, () => ({ colour: getComputedStyle(document.querySelector('#recent .gt-tag[data-state="locked"] .lock-icon')).color,
  kept: JSON.parse(localStorage.getItem("rauntruth-recent-tags") || "{}"), recents: localStorage.getItem("rauntruth-drive-recent") }));
await check(["rgb(245, 196, 0)", "rgb(184, 134, 11)"].includes(recent.colour), "the recents show the locked model's lock in gold", recent.colour);
await check(Object.values(recent.kept.teststudy || {}).some((g) => g?.locked), "and keep each recent's tag on this device", recent.kept);
await deviceOf(page).close();
// another visit draws the kept lock with the recents, before the menu is opened or the study file read again: this
// device's, with no settings of the person's kept in Drive, whose recents would replace these as the first visit last saved them
page = await open(true, { email: OTHER, name: "Someone", seed: { "rauntruth-drive-recent": recent.recents, "rauntruth-recent-tags": JSON.stringify(recent.kept) } });
await page.waitForSelector("#recent .recent", { state: "attached" });
await check(await look(page, () => !$("#image-menu").open && !!document.querySelector('#recent .gt-tag[data-state="locked"] .lock-icon')),
  "on another visit the recents carry the kept lock at once, the menu not yet opened", await look(page, () => ({ ids: [...document.querySelectorAll("#recent .recent")].map((b) => b.dataset.id), tags: localStorage.getItem("rauntruth-recent-tags"), study: window.shellForTests?.study?.id })));
await deviceOf(page).close();

// the model unlocked: someone else is shown no lock and no badge
studyFile({ marks: {} });
page = await open(true, { email: OTHER, name: "Someone" });
await opened(page);
await check(await badge(page) === null, "the model not locked, Load Common Model carries no badge", await badge(page));
await editCommon(page);
await check(!(await lock(page)).shown, "and someone else is shown no lock");
await deviceOf(page).close();

// a GT and an official mark of before on the model lock nothing: no lock to someone else, and the owner's lock open
studyFile({ marks: { [sha]: { gt: { file: model.id, by: EMAIL }, official: { file: model.id, by: EMAIL } } } });
page = await open(true, { email: OTHER, name: "Someone" });
await opened(page);
await check(await badge(page) === null, "a GT or official mark of before puts no badge on Load Common Model", await badge(page));
await editCommon(page);
await check(!(await lock(page)).shown, "and shows someone else no lock");
await page.click("#fx-add");
await page.waitForFunction(() => !document.querySelector("#gt-submit").disabled);
await deviceOf(page).close();
page = await open(true);
await opened(page);
await editCommon(page);
l = await lock(page);
await check(l.shown && l.pressed === "false" && !l.disabled, "to the owner, the lock shows open", l);
await deviceOf(page).close();
await done(0);
