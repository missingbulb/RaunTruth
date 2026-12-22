// Drives req/shell/extractions/lock's lock set after a page read the study file, in headless Chromium on TestStudy against the
// stand-in Google of stand_in_drive.mjs serving ROOT: an upload reads the study file afresh, one download of it alone, and
// learns the stage from that read rather than reading the root again; the owner's lock records the model's SHA-256; and a
// page opened before a lock, by the owner's press or one of before naming its file alone, uploads nothing over the locked
// model. Exits 1 on a failed check, 2 when it cannot run.
//   node web-tests/model_lock_stale_driver.mjs ANSWERS STUDIES ROOT IMAGE
import fs from "node:fs";
import path from "node:path";
import { createHash } from "node:crypto";
import { standIn } from "./stand_in_drive.mjs";
import { openFromDrive } from "./drive_open.mjs";
import { until, idle } from "./page_until.mjs";
import { fromScratch } from "./annotating.mjs";
import { modelName } from "../web/formats/image_names.js";
import { folderImages, holdImages } from "./folder_index.mjs";
import { check as holds } from "./checks.mjs";

const [answers, studies, rootDir, image] = process.argv.slice(2);
const { w, drive, ROOT, studyFile, root, open, check, done, EMAIL } = await standIn({ answers, studies, rootDir });
const OTHER = "someone@example.com";
const DATA = w.of(ROOT).folder("Data").public().id;
w.of(DATA).writableOnlyBy("tester@example.com", OTHER);
holdImages(w.of(DATA), [image]);
studyFile({ folders: [DATA] });
root.indexes(folderImages(drive.files, DATA));
const sha = createHash("sha256").update(fs.readFileSync(image)).digest("hex");
const modelOf = () => drive.files.find((f) => f.parent === DATA && f.name === modelName(path.basename(image)));
const marks = () => root.study()?.marks?.[sha] ?? {};
const settingsId = root.studyFile().id, indexId = root.study().index_file;

const opened = async (page) => {
  await openFromDrive(page, image, { in: DATA });
  await page.waitForFunction((n) => st.fileName === n && !!window.shellForTests?.page.get("image") && document.documentElement.dataset.gtLookup === "done", path.basename(image));
  await idle(page);
};
// the image's model entered in edit mode from Load Common Model, someone else's worked over at their word, and a mark added
const editCommon = async (page) => {
  await page.waitForFunction(() => !!$("#annotate-load").checkVisibility() && $("#annotate-load").dataset.loads === "common" && !$("#annotate-load").disabled);
  await page.click("#annotate-load");
  await page.waitForFunction(() => /^Showing/.test($("#annotate-say").textContent.trim()));
  page.once("dialog", (d) => d.accept());
  await page.click("#edit-mode");
  await page.waitForFunction(() => document.documentElement.hasAttribute("data-annotating") && !document.documentElement.hasAttribute("data-held"));
  await page.click("#fx-add");
  await page.waitForFunction(() => !document.querySelector("#gt-submit").disabled);
  await idle(page);
};
// Update Common Model pressed and Upload sent: what the dialog then says, the page done with its work
const upload = async (page) => {
  await page.evaluate(() => $("#gt-submit").click());
  await page.waitForFunction(() => $("#gt-dlg").open && !$("#gt-send").disabled);
  await page.click("#gt-send");
  await page.waitForFunction(() => { const t = $("#gt-msg").textContent; return !!t && t !== "Uploading…" && !/^Goes beside/.test(t); });
  await idle(page);
  return page.textContent("#gt-msg");
};
const LOCKED = "The model is locked by the study's owner, so nothing was uploaded.";

// the owner's first upload: the study file downloaded once, by its id, and neither the root listed nor the index file read again
let owner = await open(true);
await opened(owner);
await fromScratch(owner, "#run");
await until(owner, () => !!window.teststudy.model());
const from = drive.calls.length;
const said = await upload(owner);
const asked = drive.calls.slice(from);
await check(/^Uploaded/.test(said) && !!modelOf(), "the owner's model is uploaded beside the image", said);
const reads = { settings: asked.filter((c) => c.kind === "download" && c.id === settingsId).length, rootListed: asked.filter((c) => c.kind === "list" && c.parent === ROOT).length,
  index: asked.filter((c) => c.kind === "download" && c.id === indexId).length };
holds(reads.settings === 1 && reads.rootListed === 0 && reads.index === 0,
  "the upload reads the study file afresh once, by its id, and learns the stage from it: no listing of the root and no index file read", { reads, asked: asked.map((c) => [c.kind, c.id ?? c.parent, c.names]) });
// before the fresh read, a first upload made 6 requests, 3 of them reading the stage again after it
holds(asked.length <= 6, "and it asks Drive no more than it did before", asked.map((c) => [c.kind, c.id ?? c.parent, c.names]));
await owner.click("#gt-close");
await idle(owner);
const model = modelOf();
// the model's file one someone else's page may write, as once they picked it (req/shell/data/drive-access): only the lock stands in their way
w.of(DATA).filesMadeBy(OTHER);

// someone else's page, open with an edit to send before the owner locks: the lock pressed records the model's SHA-256, and
// their upload, its study file read before the lock, writes nothing
let other = await open(true, { email: OTHER, name: "Someone" });
await opened(other);
await editCommon(other);
await owner.waitForFunction(() => document.querySelector("#gt-lock").checkVisibility() && !document.querySelector("#gt-lock").disabled);
await owner.click("#gt-lock");
await idle(owner);
const asLocked = Buffer.from(model.bytes), sum = createHash("sha256").update(asLocked).digest("hex");
holds(JSON.stringify(marks()) === JSON.stringify({ locked: { file: model.id, by: EMAIL, sha256: sum } }),
  "the owner's lock records the model's file, the owner and the file's SHA-256 as it was locked", marks());
let writes = drive.writes.length;
let refused = await upload(other);
holds(refused === LOCKED && drive.writes.length === writes && Buffer.compare(modelOf().bytes, asLocked) === 0,
  "a page that read the study file before the lock uploads nothing over the locked model, saying it is locked", { refused, writes: drive.writes.slice(writes) });
await other.context().close();
await owner.click("#gt-lock");
await idle(owner);
await check(!marks().locked, "the owner unlocks the model");
await owner.context().close();

// a lock of before, naming the file alone, set while someone else's page has the image open: their upload writes nothing either
other = await open(true, { email: OTHER, name: "Someone" });
await opened(other);
await editCommon(other);
await idle(other);
studyFile({ marks: { [sha]: { locked: { file: model.id, by: EMAIL } } } });
const before = Buffer.from(modelOf().bytes);
writes = drive.writes.length;
refused = await upload(other);
holds(refused === LOCKED && drive.writes.length === writes && Buffer.compare(modelOf().bytes, before) === 0,
  "a lock with no SHA-256, set behind an open page, refuses its upload as a lock read at load does", { refused, writes: drive.writes.slice(writes) });
await other.context().close();
await done(0);
