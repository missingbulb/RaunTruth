// Drives what a lock (req/shell/extractions/lock) meets when its write fails, in headless Chromium on TestStudy, against the
// stand-in Google of stand_in_drive.mjs serving ROOT and the stand-in worker answering from ANSWERS: the study's owner unlocks
// an image's model once the study file is renamed elsewhere, as the network goes and as the sign-in goes: the lock stays each
// time, the status line saying why. And another visit draws the lock this device kept with the recents. The lock's own story is
// model_to_lock_saga_driver.mjs's. Exits 1 on a failed check, 2 when it cannot run.
//   node web-tests/model_lock_driver.mjs ANSWERS STUDIES ROOT IMAGE
// How it works: the store outcomes are claimed through store_cells.mjs.
import { standIn, openFromDrive, pickRecent, untilModeled, idle, orMissed, fromScratch, expecting, held, unsettled, look, act } from "./world.mjs";
import fs from "node:fs";
import path from "node:path";
import { createHash } from "node:crypto";
import { STEP } from "./deadlines.mjs";
import { modelName } from "../web/formats/image_names.js";
import { folderImages, holdImages } from "./folder_index.mjs";
import { covering } from "./instruments/store_cells.mjs";

const [answers, studies, rootDir, image] = process.argv.slice(2);
const { w, ROOT, studyFile, root, settings, open, deviceOf, check, done } = await standIn({ answers, studies, rootDir });
// the study index says which folder each image is in, which is where its model is saved
// the images are in a data folder of their own, which the study file lists and Drive lets a tagger write, as it does not the root
const DATA = w.of(ROOT).folder("Data").public().id;
w.of(DATA).writableOnlyBy("tester@example.com");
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
// the lock beside Update Common Model as it stands
const lock = (page) => look(page, () => ({ pressed: document.querySelector("#gt-lock").getAttribute("aria-pressed") }));
// the lock pressed, and the page done with its write
const press = async (page) => { await page.click("#gt-lock"); await idle(page); };
// the owner saves the image's model and locks it
let page = await open(true);
await opened(page);
await fromScratch(page, "#run");
await untilModeled(page, "teststudy");
await act(page, () => $("#gt-submit").click());
await page.waitForFunction(() => $("#gt-dlg").open && !$("#gt-send").disabled);
await page.click("#gt-send");
await page.waitForFunction(() => /^Updated/.test($("#gt-msg").textContent));
await page.click("#gt-close");
await idle(page);
const model = modelOf();
await check(!!model, "the model is saved beside the image");
await page.waitForFunction(() => document.querySelector("#gt-lock").checkVisibility() && !document.querySelector("#gt-lock").disabled);
await press(page);
await check(marks().locked?.file === model.id, "the owner locks it");
// the recents then keep the lock on this device, for the visit below
await pickRecent(page, null);
await orMissed(page.waitForSelector('#recent .gt-tag[data-state="locked"] .lock-icon', { state: "attached", timeout: STEP }));
await idle(page);
const recent = await look(page, () => ({ kept: JSON.parse(localStorage.getItem("rauntruth-recent-tags") || "{}"), recents: localStorage.getItem("rauntruth-drive-recent") }));
await check(Object.values(recent.kept.teststudy || {}).some((g) => g?.locked), "the recents keep the image's lock on this device", recent.kept);
// another image's model locked elsewhere since the page read the study: that lock stays as this one comes off and goes on again
await covering(page, "tagger.lock", "copy", "edited", async () => {
  studyFile({ marks: { ...root.study().marks, other: { locked: { file: "their-model", by: "other@example.com" } } } });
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

// another visit draws the kept lock with the recents, before the menu is opened or the study file read again: this
// device's, with no settings of the person's kept in Drive, whose recents would replace these as the first visit last saved them
page = await open(true, { seed: { "rauntruth-drive-recent": recent.recents, "rauntruth-recent-tags": JSON.stringify(recent.kept) } });
await page.waitForSelector("#recent .recent", { state: "attached" });
await check(await look(page, () => !$("#image-menu").open && !!document.querySelector('#recent .gt-tag[data-state="locked"] .lock-icon')),
  "on another visit the recents carry the kept lock at once, the menu not yet opened", await look(page, () => ({ ids: [...document.querySelectorAll("#recent .recent")].map((b) => b.dataset.id), tags: localStorage.getItem("rauntruth-recent-tags"), study: window.shellForTests?.study?.id })));
await deviceOf(page).close();

await done(0);
