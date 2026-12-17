// Drives TestStudy's extractions in headless Chromium, against the stand-in Google of stand_in_drive.mjs
// serving ROOT, the study's root, set up from Data Management. Checks req/shell/data/roles (who may save: where the store lets
// the user write the extractions folder), req/shell/annotate/no-save, req/shell/extractions/save (Save writes the image's model into
// the extractions folder, and saving again replaces it keeping the old version), req/shell/ground-truth/shared (the Edit History
// window's Common Model and local edits), req/shell/extractions/marks-shown, req/shell/extractions/list and req/shell/data/folder's Needs GT (a marker in the
// extractions folder, shown GT wanted in the Drive dialog). Exits 1 on a failed check, 2 when it cannot run.
import { createHash } from "node:crypto";
import { fromScratch } from "./annotating.mjs";
import { standIn } from "./stand_in_drive.mjs";
import { STEP } from "./deadlines.mjs";
import { held } from "./held.mjs";
import { unsettled } from "./page_acts.mjs";
import { idle } from "./page_until.mjs";
import { readHistory, lastBy } from "../web/models/truth_actions.js";
import { parseModel } from "../web/models/model_file.js";
import { modelName } from "../web/formats/image_names.js";
import { folderImages, holdImages } from "./folder_index.mjs";
import { expecting, NETWORK_GONE } from "./harness.mjs";
import { covering } from "./store_cells.mjs";

const [answers, studies, rootDir] = process.argv.slice(2);
const drive = await standIn({ answers, studies, rootDir, gt: false, rooted: true, editHistory: true });
const { ROOT, FILES, writes, keptForever, viewOnly, studyFile, open, dataManagement, check, done } = drive;
// the study index says which folder each image is in, which is where its model is saved
drive.root.indexes(folderImages(FILES, ROOT));
const id = (name) => FILES.find((f) => f.folder && f.name === name)?.id;
// the access line once read: what it says, and whether it takes any room
const line = (page) => page.waitForFunction(() => { const e = document.querySelector("#left .gt-access"); return e?.dataset.access ? { access: e.dataset.access, text: e.textContent.trim(), room: e.getClientRects().length > 0 && e.offsetHeight > 0 } : null; }).then((h) => h.jsonValue());
// the study's image opened from its folder, and annotation from scratch chosen for it: the access line once read
const openPng = async (page) => {
  await page.click("#load-remote");
  await page.dblclick(`#remote-list .item[data-id="${png.id}"]`);
  await check(await page.evaluate((n) => st.fileName === n && !$("#run").disabled, png.name), "the study's image opened from its folder");
};
const asTagger = async (page) => { await openPng(page); await fromScratch(page, "#run"); return line(page); };
// an image's ground-truth subfolder of before
const subOf = (f) => `${f.name.replace(/\.[^.]*$/, "")}__${createHash("sha256").update(f.bytes).digest("hex").slice(0, 8)}`;
const [png, beta] = FILES.filter((f) => /\.png$/.test(f.name));
// the folder's model summary, which only Study Setup writes: no save reads or writes it (req/shell/extractions/summary)
const summary = drive.w.of(ROOT).holds({ name: "RaunTruth-models.json", bytes: Buffer.from("{}") }, { bySite: true });
// whether the page offers Save, and the line it gives
const saves = (page) => page.evaluate(() => ({ save: !$("#gt-submit").hidden, download: !$("#analysis-dl").hidden, access: $("#left .gt-access").dataset.access || "" }));

// no Analysis folder: a model is saved beside its image, so whoever Drive lets write the image's folder may save
// (req/shell/extractions/layout), and Study Setup has no Analysis folder to make (req/shell/ground-truth/setup)
let page = await open(true);
const first = await asTagger(page);
await check(first.access === "write" && (await saves(page)).save, "with no Analysis folder, whoever may write the image's folder may save: there is an Upload", { first, saves: await saves(page) });
await dataManagement(page);
await page.waitForFunction(() => document.querySelectorAll("#setup-rail [data-folder]").length >= 1);
await check(await page.evaluate(() => !document.querySelector("#gt-setup, #gt-box, #setup-dlg, .mark-gt") && !/Analysis Files/.test(document.body.textContent)),
  "Study Setup offers no Set up Analysis Files, no Analysis Files box and no Needs GT", await page.evaluate(() => document.body.textContent.match(/.{0,40}Analysis Files.{0,40}/)?.[0] ?? null));
await check(!id("Analysis") && !FILES.some((f) => /\.needs_gt$/.test(f.name)), "and nothing it did made an Analysis folder or a Needs GT marker", FILES.map((f) => f.name));
const settings = FILES.find((f) => f.parent === ROOT && f.name === "rauntruth-study.json");
await page.context().close();

// a user the store lets only view the image's folder may not save
viewOnly.add(ROOT);
page = await open(true);
await asTagger(page);
await page.waitForFunction(() => $("#left .gt-access").dataset.access === "nosave");
await check(!(await saves(page)).save && (await saves(page)).download, "where the store lets the user only view the image's folder, there is no Save, and Download is there", await saves(page));
await page.context().close();
viewOnly.delete(ROOT);

// writable: open the image from the study's folder, annotate from scratch, count, submit
// the second image is one the study's owner requested ground truth for, which its index entry says (req/shell/extractions/marks-shown)
drive.root.indexes(folderImages(FILES, ROOT).map((im) => (im.id === beta.id ? { ...im, requested: true } : im)));
page = await open(true);
let said = await asTagger(page);
await check(said.access === "write" && !said.text && !said.room, "writable: the line says nothing and takes no room", said);
await page.evaluate(() => document.querySelector("#load-remote").click());
await page.waitForFunction(() => document.querySelector("#remote-dlg").open);
const other = await page.waitForFunction((id) => document.querySelector(`#remote-list .item.wanted[data-id="${id}"] .strip`)?.textContent || null, beta.id, { timeout: STEP }).then((h) => h.jsonValue(), () => "");
const wanted = await page.evaluate((id) => document.querySelector(`#remote-list .item[data-id="${id}"]`)?.classList.contains("wanted"), png.id);
await check(!wanted && other === "Wanted", "the Drive dialog marks Wanted the image whose index entry holds a request, and not the one with a Needs GT marker in the Analysis folder of before, which is no longer read", { wanted, other });
await page.keyboard.press("Escape");
// a study that says nothing of what is left: Upload's tooltip names the tasks still open, from the tasks the shell draws
const openTitle = await page.evaluate(() => $("#gt-submit").dataset.help);
await check(/Count checked/.test(openTitle) && /still open/i.test(openTitle), "with a task still open, Upload's tooltip names it", openTitle);
// req/shell/ground-truth/tagging: annotating, the study's task is open once there is a count; a task's name opens it again
const tagging = () => page.evaluate(() => ({ open: document.querySelector("#gt-tasks > li.now")?.dataset.task || null, check: !!document.querySelector("#gt-tasks li.now #fx-check"),
  start: !!$("#gt-start") }));
let tg = await tagging();
await check(tg.open === "check" && tg.check && !tg.start, "counted while annotating, the study's task is open and there is no Start GT tagging", tg);
await page.click('#gt-counters > [data-task="check"]');
tg = await tagging();
await check(tg.open === "check", "clicking a task's name opens it", tg);
const submit = async () => {
  // the button sits in the item view's bar: pressed where it is
  await page.evaluate(() => $("#gt-submit").click());
  await page.waitForFunction(() => $("#gt-dlg").open && !$("#gt-send").disabled);
  const before = await page.textContent("#gt-msg");
  await page.click("#gt-send");
  await page.waitForFunction(() => /Uploaded/.test($("#gt-msg").textContent) || /not uploaded/.test($("#gt-msg").textContent));
  const msg = await page.textContent("#gt-msg");
  await page.click("#gt-close");
  return Object.assign(new String(msg), { before, status: await page.textContent("#status") });
};
let msg = await submit();
const sub = modelName(png.name);
await check(/^Uploaded/.test(msg), "Save says the file landed", msg);
await check(msg.before.includes(png.name) && /beside .* in its folder/.test(msg.before) && !/Analysis Files/.test(msg.before) && !/adding to/.test(msg.before),
  "before the first upload the dialog says where the analysis goes and of which image, and names nothing it replaces", msg.before);
await check(/^Uploaded/.test(msg.status) && msg.status.includes(png.name), "once the dialog is closed the status line still says it was uploaded", msg.status);
await check(!FILES.some((f) => f.folder && f.name === subOf(png)), "Save makes no subfolder of the image's", sub);
const file = FILES.find((f) => f.parent === ROOT && f.name === sub);
await check(!!file && !id("Analysis"), "the file is the image's model beside it, `<stem>_model.json`, named the same whoever saves it, and nothing is written in the Analysis folder", FILES.filter((f) => f.parent === ROOT).map((f) => f.name));
const gtDoc = parseModel(file.bytes.toString()), gtLast = await lastBy(gtDoc.history);
await check(gtLast.by === "tester@example.com" && !Number.isNaN(Date.parse(gtLast.at)) && !("tagger" in gtDoc) && !("created" in gtDoc) && gtDoc.image.sha256 === createHash("sha256").update(png.bytes).digest("hex") && gtDoc.labels.length === 1,
  "the file's history names who made it and when, and the file the image's SHA-256, and holds the study's marks", gtDoc);
const run = (await readHistory(gtDoc.history)).find((a) => a.type === "run");
await check(run?.version?.site === (await page.evaluate(() => $("#site-version").title.replace(/^version /, ""))) && run.version.code === "standin0",
  "its run records the site's version and the code version the worker reported", run?.version);
// Update Model sends only a model that differs from the store's copy (owner, 2026-11-29): a mark added to send again
await check(await page.evaluate(() => $("#gt-submit").disabled), "just uploaded, Update Model is off: the store has the model in hand");
await page.click("#fx-add");
msg = await submit();
await check(/^Uploaded/.test(msg) && !writes.some(([w, n]) => w === "folder" && n === subOf(png)) && JSON.stringify(writes.slice(-1)) === JSON.stringify([["replace", file.name]]) && keptForever.includes(file.name),
  "saving again replaces the model, keeping the old version, and writes nothing else", writes);
await check(/adding to the one there/.test(msg.before), "before uploading again the dialog says it adds to the model there", msg.before);
await check(!drive.drive.calls.some((c) => c.id === summary.id) && !writes.some(([, n]) => n === summary.name), "saving reads and writes no model summary: the folder's RaunTruth-models.json is not touched", writes);

// Edit History tells the Common Model's edits from this device's (req/shell/ground-truth/shared): what the upload sent folds
// into one row, its time blue, the algorithm's run standing apart; a mark added since is the device's own, its time orange
const uploaded = await readHistory(parseModel(FILES.find((f) => f.parent === ROOT && f.name === sub).bytes.toString()).history);
const sharedEdits = uploaded.filter((a) => !["open", "run", "base"].includes(a.type)).length;
await page.click("#fx-add");
await page.waitForFunction(() => document.querySelector("#eh-list > li .when.local"));
const listed = () => page.evaluate(() => {
  const css = (v) => getComputedStyle(document.documentElement).getPropertyValue(v).trim();
  const paint = (el) => { const probe = document.createElement("span"); probe.style.color = el; document.body.append(probe); const c = getComputedStyle(probe).color; probe.remove(); return c; };
  return [...document.querySelectorAll("#eh-list > li")].map((li) => {
    const when = li.querySelector(".when"), what = li.querySelector(".what");
    return { cls: li.className, what: what?.textContent.trim(), text: li.textContent, local: !!when?.classList.contains("local"), shared: !!when?.classList.contains("shared"),
      blue: !!when && getComputedStyle(when).color === paint(css("--accent")), orange: !!when && getComputedStyle(when).color === paint(css("--orange")),
      help: when?.dataset.help ?? "", left: !!when && !!what && when.getBoundingClientRect().right <= what.getBoundingClientRect().left,
      x: when?.getBoundingClientRect().left, lead: li.firstElementChild?.getBoundingClientRect().left, chev: !!li.querySelector(".eh-fold"), member: li.classList.contains("member") };
  });
});
let rowsNow = await listed();
const group = rowsNow.find((r) => /\bshared\b/.test(r.cls));
const mine = rowsNow.filter((r) => r.local);
await check(!!group && group.what === `Common Model · ${sharedEdits} edit${sharedEdits === 1 ? "" : "s"}` && group.blue && /Go back/.test(group.text)
  && mine.length === 1 && mine[0].orange && /^Local edit/.test(mine[0].help) && rowsNow.every((r) => !r.what || r.left)
  && rowsNow.some((r) => /^Algorithm ran/.test(r.what) && r.shared && r.blue) && rowsNow.some((r) => r.what === "Image opened" && r.shared && r.blue),
  "Edit History folds the Common Model's edits into one blue-timed row, the run and the image's opening under it blue too, the edit since orange and called a local edit, each row's time on its left", rowsNow);
// the count after "Common Model" is greyed a little (owner, 2026-12-17)
await check(await page.evaluate(() => { const what = document.querySelector("#eh-list > li.shared .what"), n = what?.querySelector(".count");
  return !!n && /edits?$/.test(n.textContent) && !what.firstChild.textContent.includes("edit") && getComputedStyle(n).color !== getComputedStyle(what).color; }),
  "the Common Model's row greys its count of edits, not its name");
// the times are one column, the fold's chevron in the column of the dot (owner, 2026-12-17)
const timed = rowsNow.filter((r) => r.x !== undefined);
await check(timed.length >= 4 && timed.every((r) => r.x === timed[0].x && r.lead === timed[0].lead) && rowsNow.some((r) => r.chev),
  "every row's time starts in one column, the chevron where the other rows have their dot", timed);
await check(await page.evaluate(() => !document.querySelector("#eh-clear")), "there is no Clear all history");
// unfolded, the Common Model's edits each show, their times blue
await page.click("#eh-list > li.shared .eh-fold");
rowsNow = await listed();
const members = rowsNow.filter((r) => r.member), column = rowsNow.find((r) => !r.member && r.x !== undefined)?.x ?? NaN;
await check(members.length === sharedEdits && members.every((r) => r.blue && /^In the Common Model/.test(r.help) && r.x > column && r.x <= column + 16),
  "unfolded, each of the Common Model's edits shows, its time blue and indented a little", { column, rowsNow });
await page.click("#eh-list > li.shared .eh-fold");
// a click on the folded row goes back to the Common Model: the edit since is undone, struck, and can be redone
await page.click("#eh-list > li.shared .what");
rowsNow = await listed();
await check(rowsNow.some((r) => r.local && /\bundone\b/.test(r.cls)) && /\bhere\b/.test(rowsNow.find((r) => /\bshared\b/.test(r.cls))?.cls ?? "")
  && await page.evaluate(() => !$("#gt-redo").disabled && $("#gt-submit").disabled),
  "a click on the Common Model's row goes back to it: the local edit is struck and can be redone, and there is nothing to upload", rowsNow);

// req/shell/extractions/marks-shown: the Drive dialog and the image selector's recents say the image has an extraction of yours saved
// the row's tag once it reads want, or what it read instead once the step's time is up: a row drawn from what the
// device kept shows its old tag until the folder's listing comes, and draws it again then
const tagAs = (row, want) => page.waitForFunction(([r, w]) => document.querySelector(r)?.textContent === w, [row, want], { timeout: STEP })
  .then(() => want, () => page.evaluate((r) => document.querySelector(r)?.textContent ?? "", row));
// the dialog's model icon once its state is want ("model", "locked"), or the state it has once the step's time is up
const iconAs = (row, want) => page.waitForFunction(([r, w]) => document.querySelector(r)?.dataset.state === w, [row, want], { timeout: STEP })
  .then(() => want, () => page.evaluate((r) => document.querySelector(r)?.dataset.state ?? "", row));
const dialogTag = async (want) => {
  await page.evaluate(() => document.querySelector("#load-remote").click());
  await page.waitForFunction(() => document.querySelector("#remote-dlg").open);
  const row = `#remote-list .item[data-id="${png.id}"] .model`;
  const tag = await iconAs(row, want);
  await page.keyboard.press("Escape");
  return tag;
};
let tag = await dialogTag("model");
await check(tag === "model", "the Drive dialog shows the saved image's model", tag);
const recentTag = async (want) => {
  await page.evaluate(() => { $("#image-menu").open = true; });
  const row = `#recent .recent[data-id="${png.id}"] .gt-tag`;
  const tag = await tagAs(row, want);
  await page.evaluate(() => { $("#image-menu").open = false; });
  return tag;
};
tag = await recentTag("yours: saved");
await check(tag === "yours: saved", "and so does the image selector's list of recent images", tag);

// Data Management shows the owner's lock in the study file (req/shell/extractions/lock)
await dataManagement(page);
await page.waitForFunction(() => document.querySelectorAll("#setup-rail [data-folder]").length >= 1);
await page.click("#setup-rail [data-folder]");
const cell = `#images-rows .img-row[data-id="${png.id}"]`;
await page.waitForSelector(cell);
const locked = () => page.evaluate(() => +document.querySelector('#images-chips button[data-chip="locked"] .n').textContent);
await check((await locked()) === 0 && !(await page.$(cell + " .review-gt")), "Study Setup counts no image with a locked model, and offers no review", await locked());
await page.context().close();
studyFile({ marks: { [createHash("sha256").update(png.bytes).digest("hex")]: { locked: { file: file.id, by: "tester@example.com" } } } });
page = await open(true);
await dataManagement(page);
await page.waitForFunction(() => document.querySelectorAll("#setup-rail [data-folder]").length >= 1);
await page.click("#setup-rail [data-folder]");
await page.waitForSelector(cell);
await page.waitForFunction(() => +document.querySelector('#images-chips button[data-chip="locked"] .n')?.textContent === 1, null, { timeout: STEP });
await check(!!(await page.$(cell + " .model[data-state=locked]")), "an image whose model is locked shows the lock");
// the Drive dialog is the study page's
await page.context().close();
page = await open(true);
tag = await dialogTag("locked");
await check(tag === "locked", "its model locked, the Drive dialog shows the locked model", tag);
await page.context().close();

// req/shell/annotate/choice, req/shell/extractions/outsiders: someone not signed in loads the image and, from Drive, the locked model, with no algorithm run
page = await open(false);
// what the page downloads from the store, to tell the listing from reading the extraction
const downloads = [];
page.on("request", (q) => { const u = new URL(q.url()); if (u.searchParams.get("alt") === "media") downloads.push(decodeURIComponent(u.pathname.split("/").pop())); });
await openPng(page);
await page.waitForFunction(() => document.querySelector("#annotate-load")?.checkVisibility());
const beforeGt = await page.evaluate(() => ({ processing: !$("#processing-box").hidden }));
await check(!beforeGt.processing, "before choosing an annotation, with no model on the image, Run algorithm is not shown: it waits for Start New (req/shell/processing/runner)", beforeGt);
const indexFile = drive.w.of(ROOT).study()?.index_file;
await check(downloads.every((d) => d === png.id || d === settings.id || d === indexFile), "before Load Common Model is pressed, only the image, the root's study file (which holds the marks) and the study's index Open Image lists are downloaded", downloads);
await page.click("#annotate-load");
await page.waitForFunction(() => window.shellForTests.page.get("analysis") === "view");
await check(downloads.filter((d) => d !== png.id && d !== settings.id && d !== indexFile).join() === file.id, "signed out, its press reads the model alone", downloads);
const summed = await page.textContent("#annotate-say"), shown = await page.textContent("#fx-result");
await check(/locked/.test(summed) && !/@/.test(summed) && /pixels counted/.test(summed), "its line says the model is locked, with the study's counts and no name", summed);
await check(/^Ground truth: \d+ pixels/.test(shown) && await page.evaluate(() => !document.querySelector("#busy") || $("#busy").hidden), "the study shows the final result, with nothing run", shown);
// ground truth loaded or the algorithm run, never both: Processing is not shown
const afterGt = await page.evaluate(() => ({ processing: !$("#processing-box").hidden, image: !$("#image-view").hidden }));
await check(!afterGt.processing && afterGt.image, "with an extraction loaded, Processing is gone, the image in view", afterGt);
await page.context().close();

// req/shell/extractions/unique-names: a second image of the same name once the extension is dropped, in the same folder: Update Common
// Model writes nothing and says why; once it is renamed (and the index says so) the save goes through
const twin = drive.w.of(ROOT).holds({ name: png.name.replace(/\.png$/, ".jpg"), bytes: Buffer.from(png.bytes) });
const indexed = (images) => drive.root.indexes(images.map((f) => ({ id: f.id, name: f.name, folder: ROOT, path: ["Study folder"], size: f.bytes.length, sha: createHash("sha256").update(f.bytes).digest("hex"), modified: null })));
indexed([png, beta, twin]);
studyFile({ marks: {} });
FILES.splice(FILES.indexOf(FILES.find((f) => f.parent === ROOT && f.name === sub)), 1);
page = await open(true);
await asTagger(page);
const before = writes.length;
await page.click("#fx-add");
const refused = await (async () => {
  await page.evaluate(() => $("#gt-submit").click());
  await page.waitForFunction(() => $("#gt-dlg").open);
  await page.click("#gt-send");
  await page.waitForFunction(() => /Another image|Uploaded|not uploaded/.test($("#gt-msg").textContent));
  return page.textContent("#gt-msg");
})();
await check(refused === "Another image in this folder has this name. Rename one in Drive so each can have its own model." && writes.length === before,
  "an image whose name another image in its folder shares gets no model: nothing is written and the approved sentence is said", { refused, writes: writes.slice(before) });
await page.click("#gt-close");
await page.context().close();
drive.w.renameFile(twin, "other_name.jpg");
indexed([png, beta, twin]);
studyFile({ marks: {} });
page = await open(true);
await asTagger(page);
await page.click("#fx-add");
await page.evaluate(() => $("#gt-submit").click());
await page.waitForFunction(() => $("#gt-dlg").open && !$("#gt-send").disabled);
await page.click("#gt-send");
await page.waitForFunction(() => /^Uploaded|Another image|not uploaded/.test($("#gt-msg").textContent));
await check(/^Uploaded/.test(await page.textContent("#gt-msg")) && !!FILES.find((f) => f.parent === ROOT && f.name === sub), "once the names differ the save goes through", await page.textContent("#gt-msg"));
await page.context().close();

// the access to the image's folder not read, which the visit asks once: offline, the line says the work stays on this device
// and an upload waits for a click online; with Drive failing to answer, it shows the error; neither speaks of a sign-in
for (const offline of [true, false]) {
  drive.drive.fails = (call) => /canAddChildren/.test(call.fields) && !call.batched;
  page = await open(true);
  await openPng(page);
  await expecting(new RegExp(NETWORK_GONE.source + "|ERR_FAILED"), async () => {
    if (offline) {
      // the network goes as the access is asked
      const asked = held();
      drive.drive.hold = (call) => (/canAddChildren/.test(call.fields) ? asked.hold() : null);
      said = await covering(page, "tagger.access", "verdict", "offline", async () => {
        await unsettled(page).click("#annotate-scratch");
        await asked.asked;
        await page.context().setOffline(true, { cutting: true });
        drive.drive.hold = () => null;
        asked.release();
        return line(page);
      });
    } else {
      await fromScratch(page, "#run", { run: false });
      said = await line(page);
    }
    await page.context().close();
  }, { maybe: true });
  drive.drive.fails = () => false;
  if (offline) await check(said.access === "offline" && /offline/.test(said.text) && /on this device/.test(said.text) && !/sign/i.test(said.text),
    "offline, the line says the work stays on this device, and nothing of a sign-in", said);
  else await check(said.access === "failed" && NETWORK_GONE.test(said.text) && /[^.]\.$/.test(said.text) && !/sign/i.test(said.text),
    "with Drive failing to answer, the line shows the error, one full stop ending it, and nothing of a sign-in", said);
}

// req/shell/data/roles: the roles asked as the study opens, and the network gone under the question: no Study Setup and no Upload
// on a guess, though this user manages the study
{
  const asked = held();
  drive.drive.hold = (call) => (call.batched && /canAddChildren/.test(call.fields) ? asked.hold() : null);
  page = await open(true, { at: `${drive.origin}/web/teststudy` });
  let shown;
  await expecting(new RegExp(NETWORK_GONE.source + "|ERR_FAILED|ERR_INTERNET_DISCONNECTED|not kept|roles not read"), async () => {
    await covering(page, "study.roles", "verdict", "offline", async () => {
      await asked.asked;
      // the study's files read first, which the question does not wait on
      await page.waitForFunction(() => !window.shellForTests?.work.doing.includes("the study's files"));
      const unread = page.waitForEvent("console", { predicate: (m) => /roles not read/.test(m.text()), timeout: STEP });
      await page.context().setOffline(true, { cutting: true });
      await unread;
    });
    // the network back as soon as the question failed, so the study's own parts load
    await page.context().setOffline(false);
    await page.waitForFunction(() => document.querySelector("#status")?.textContent.startsWith("Ready"));
    drive.drive.hold = () => null; asked.release();
    shown = await page.evaluate(() => ({ setup: !document.querySelector("#open-setup").hidden, upload: !document.querySelector("#gt-submit").hidden }));
    await page.context().close();
  }, { maybe: true });
  await check(!shown.setup && !shown.upload, "the roles not answered, neither Study Setup nor Upload is offered on a guess", shown);
}

// req/shell/study/early-reads: the study's root read as the study opens, and the network gone under it: the reads that take
// it over meet that themselves
{
  const listing = held();
  drive.drive.hold = (call) => (call.kind === "list" && call.parent === drive.ROOT ? listing.hold() : null);
  page = await open(true, { at: `${drive.origin}/web/teststudy` });
  await expecting(new RegExp(NETWORK_GONE.source + "|ERR_FAILED|ERR_INTERNET_DISCONNECTED|not kept|not read"), async () => {
    await covering(page, "study.earlyRoot", "listing", "offline", async () => {
      await listing.asked;
      await page.context().setOffline(true, { cutting: true });
      await page.waitForFunction(() => !window.shellForTests?.work.doing.includes("the study's root read"));
    });
    await page.context().setOffline(false);
    drive.drive.hold = () => null; listing.release();
    await idle(page);
  }, { maybe: true });
  await page.context().close();
}
// and the root deleted elsewhere under it: the root's read meets it gone, the reads that take it over meet that themselves
{
  const listing = held(), record = FILES.find((f) => f.id === ROOT);
  drive.drive.hold = (call) => (call.kind === "list" && call.parent === ROOT ? listing.hold() : null);
  page = await open(true, { at: `${drive.origin}/web/teststudy` });
  await expecting(/404|not found|not read|not kept/i, async () => {
    await covering(page, "study.earlyRoot", "listing", "deleted", async () => {
      await listing.asked;
      drive.w.removeFile(record);
      drive.drive.hold = () => null; listing.release();
      await page.waitForFunction(() => !window.shellForTests?.work.doing.includes("the study's root read"));
    });
    drive.w.restoreFile(record);
    await idle(page);
  }, { maybe: true });
  await page.context().close();
}
await done(0);
