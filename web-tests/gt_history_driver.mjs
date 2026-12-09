// Drives TestStudy's GT actions in headless Chromium, against the stand-in Google of stand_in_drive.mjs, as a
// annotating. Checks req/shell/ground-truth/save-draft (the draft keeps itself a few seconds after the last edit, and at
// once as the image or the study is left, nothing asked; a failed write said), req/shell/ground-truth/draft-offer (Continue
// brings the draft back, never loaded unasked), req/shell/ground-truth/history (Undo and
// Redo by button and key, and a drag's cancel), req/shell/ground-truth/history-file (Save's file carries the log in
// force, and a viewer's copy is handed the study without it) and req/shell/storage/manage (a draft listed and deleted).
// Exits 1 on a failed check, 2 when it cannot run.
//   node web-tests/gt_history_driver.mjs ANSWERS STUDIES ROOT
import { loadStored, fromScratch } from "./annotating.mjs";
import { createHash } from "node:crypto";
import { standIn } from "./stand_in_drive.mjs";
import { until, idle } from "./page_until.mjs";
import { kit } from "./gt_history_kit.mjs";
import { folderImages } from "./folder_index.mjs";
import { modelName } from "../web/shared/image_names.js";
import { expecting } from "./harness.mjs";
import { readHistory, pack } from "../web/shared/truth_actions.js";
import { parseModel } from "../web/shared/model_file.js";

const [answers, studies, rootDir] = process.argv.slice(2);
const drive = await standIn({ answers, studies, rootDir, editHistory: true });
const { FILES, GT, ROOT, root, open, dataManagement, check, done } = drive;
// the study index says which folder each image is in, which is where its model is saved
root.indexes(folderImages(FILES, ROOT));
const png = FILES.find((f) => /\.png$/.test(f.name));
const sub = `${png.name.replace(/\.[^.]*$/, "")}__${createHash("sha256").update(png.bytes).digest("hex").slice(0, 8)}`;

const { openImage, tagger, openKept, model, marks, counted, dragMark, moved, records, ask } = kit({ drive, png });
const unloadAsks = (page) => page.evaluate(() => { const e = new Event("beforeunload", { cancelable: true }); dispatchEvent(e); return e.defaultPrevented; });
const submit = async (page) => {
  await page.evaluate(() => $("#gt-submit").click());
  await page.waitForFunction(() => $("#gt-dlg").open && !$("#gt-send").disabled);
  await page.click("#gt-send");
  await page.waitForFunction(() => /Uploaded|not uploaded/.test($("#gt-msg").textContent));
  const msg = await page.textContent("#gt-msg");
  await page.click("#gt-close");
  return msg;
};

// the draft saves itself (owner, 2026-11-30): a moment after the last edit the device holds the log and the model, nothing
// pressed
let page = await open(true);
await tagger(page);
await check(await page.evaluate(() => !document.querySelector("#gt-continue, .gt-clear-slot, .gt-clear, #gt-save-draft, #gt-unsaved, #gt-load-draft")),
  "a study with GT actions has no Continue GT tagging, no Clear progress, no Save Draft, no count of unsaved actions and no Load draft");
await counted(page);
await moved(page, "m1", 20, 14); await moved(page, "m2", -16, 10);
let asked = null;
const byWhom = await page.$$eval("#eh-list li .when", (w) => w.map((x) => x.dataset.help));
await check(byWhom.length >= 3 && byWhom.every((t) => t === "by tester@example.com"), "Edit History says, on each row's time, who made it", byWhom);
await idle(page);
const edited2 = await marks(page);
let recs = await records(page);
const kept = await readHistory(recs[0]?.log);
await check(recs.length === 1 && recs[0].study === "teststudy" && recs[0].sha256.length === 64 && Array.isArray(recs[0].log.lines) && Object.keys(recs[0].log.snapshots).length === 1
  && recs[0].log.lines[0].join() === `${kept[0].session.replace(".000Z", "Z")},tester@example.com` && kept[0].type === "run" && kept.filter((a) => a.type === "move-mark").length === 2 && kept.every((a) => a.by === "tester@example.com") && recs[0].count === 2 && recs[0].model.marks.length === 2
  && !(await unloadAsks(page)),
  "a moment later one record per study and image holds the plain history, the run's output a snapshot: the run and the two moves, each by the tagger signed in; leaving asks nothing",
  recs.map((r) => ({ ...r, log: kept.map((a) => [a.type, a.by]) })));
const savedAt = recs[0].saved;

// Continue, on a page opened with that record kept: nothing loaded unasked, then the model back with the two moves, and no
// step of the study run again
await page.context().close();
page = await openKept({ drafts: recs, start: false });
await until(page, () => document.documentElement.dataset.gtLookup === "done" && !!$("#annotate-local")?.checkVisibility());
await check((await model(page)) === null, "nothing of the draft is loaded unasked: the image carries no model");
await page.evaluate(() => { window.posted = []; const p = Worker.prototype.postMessage; Worker.prototype.postMessage = function (m, ...r) { posted.push(m.type + ":" + (m.action || "")); return p.call(this, m, ...r); }; });
await page.click("#annotate-local");
await until(page, (e) => JSON.stringify(window.teststudy?.model()?.marks ?? null) === e, edited2);
await until(page, () => /verified/.test($("#status").textContent));
await check(!(await page.evaluate(() => posted.some((p) => p.startsWith("call:")))), "Continue brings the model back with the two moves, its replay verified, the study running nothing again",
  { status: await page.textContent("#status"), posted: await page.evaluate(() => posted) });
await check((await page.textContent("#fx-result")).includes("pixels") && await page.evaluate(() => !document.querySelector("#fx-mask")), "the count is back, with no mask: no Count ran this visit");

// Undo and Redo, by button and by key
const m2 = await marks(page);
await page.click("#gt-undo");
const m1 = await marks(page);
await check(m1 !== m2 && JSON.parse(m1)[1].x !== JSON.parse(m2)[1].x, "Undo takes back the last move", { m1, m2 });
await page.click("#gt-redo");
await check((await marks(page)) === m2, "Redo puts it back");
const keys = await page.evaluate(() => ({ undo: $("#gt-undo kbd.key-on")?.textContent, redo: $("#gt-redo kbd.key-on")?.textContent, tip: $("#gt-undo").dataset.help }));
await check(/Z/.test(keys.undo) && /Y/.test(keys.redo) && /^Undo: Moved mark m2/.test(keys.tip), "each button carries its key, and Undo says what it undoes", keys);
await page.keyboard.press("Control+KeyZ");
await check((await marks(page)) === m1, "Ctrl+Z undoes");
await page.keyboard.press("Control+Shift+KeyZ");
await check((await marks(page)) === m2, "Ctrl+Shift+Z redoes");
await page.keyboard.press("Control+KeyZ"); await page.keyboard.press("Control+KeyY");
await check((await marks(page)) === m2, "Ctrl+Z then Ctrl+Y leaves it as it was");
// a field of the test's own: TestStudy keeps none beside the image
await page.evaluate(() => document.body.append(Object.assign(document.createElement("input"), { id: "test-field" })));
await page.focus("#test-field");
await page.keyboard.press("Control+KeyZ");
await check((await marks(page)) === m2, "typed in a field, Ctrl+Z is the browser's own, not the log's");
await page.evaluate(() => { document.activeElement.blur(); document.querySelector("#test-field").remove(); });
// a drag: Escape puts the mark back and records nothing; Ctrl+Z mid-drag does nothing; a drop is one action
await dragMark(page, "m1", 30, 20, { hold: true });
await page.keyboard.press("Control+KeyZ");
await check((await marks(page)) === m2, "Ctrl+Z during a drag does nothing");
await page.keyboard.press("Escape");
await page.mouse.up();
await check((await marks(page)) === m2, "a drag cancelled with Escape leaves the model and the log as they were");
await moved(page, "m1", 30, 20);
const dropped = await marks(page);
await page.click("#gt-undo");
await check((await marks(page)) === m2, "a drag dropped is exactly one action: one Undo takes it back", { m2, now: await marks(page) });
await page.click("#gt-redo");
await check((await marks(page)) === dropped, "and Redo puts it back");

// Start over on an image the device holds a draft of: the draft is replaced once the new work rests
await idle(page);
recs = await records(page);
await page.context().close();
page = await openKept({ drafts: recs });
await counted(page);
await moved(page, "m1", 12, 12);
await idle(page);
recs = await records(page);
await check(recs.length === 1 && recs[0].saved !== savedAt && (await readHistory(recs[0].log)).filter((a) => a.type === "move-mark").length === 1, "Start over's work replaces the image's draft", recs.length);

// Save after one undo: the file carries the log in force, and the draft is saved with it
await moved(page, "m2", -10, -10); await moved(page, "m1", 8, -6);
await page.click("#gt-undo");
const draftBefore = recs[0].saved;
const msg = await submit(page);
await check(/^Uploaded/.test(msg), "Save says the file landed", msg);
const file = FILES.find((f) => f.parent === ROOT && f.name === modelName(png.name));
const written = JSON.parse(file.bytes.toString()), doc = parseModel(file.bytes.toString());
await check(Object.keys(written).join() === "format,study,image,model,history,snapshots" && written.format === "rauntruth-model/2" && written.study === "teststudy/1"
  && Array.isArray(written.model.labels) && !("history" in written.model) && !("tagger" in written) && !("created" in written)
  && written.history[0].length === 2 && written.history[0][1] === "tester@example.com" && written.history.slice(1).every((l) => Number.isInteger(l[0]) && typeof l[1] === "string")
  && Object.keys(written.snapshots).join() === written.history[1][5],
  "the file is the shell's envelope: the study's document under model, the history plain lines of a session and its actions, the run's output a snapshot", { keys: Object.keys(written), history: written.history });
const acts = await readHistory(doc.history);
await check(acts.filter((a) => a.type === "move-mark").length === 2 && acts.every((a) => typeof a.at === "string") && Array.isArray(acts.find((a) => a.type === "run").output.spots)
  && acts.every((a) => a.by === "tester@example.com"),
  "the undone move is not written, each action has its time and its author", acts.map((a) => [a.type, a.by]));
recs = await records(page);
await check(recs.length === 1 && recs[0].saved !== draftBefore && (await readHistory(recs[0].log)).filter((a) => a.type === "move-mark").length === 2,
  "Save saved the draft too, the action it had not saved with it", recs.map((r) => ({ saved: r.saved, count: r.count })));

// a viewer loading that file is handed the study's document, without the history
await page.context().close();
page = await open(false);
await page.click("#load-remote");
await page.dblclick(`#remote-list .item[data-id="${png.id}"]`);
await check(await page.evaluate((n) => st.fileName === n && !$("#run").disabled, png.name), "a viewer opens the image from the Drive dialog");
await loadStored(page);
await until(page, () => !!window.teststudy.truth());
const shown = await page.evaluate(() => Object.keys(window.teststudy.truth()));
await check(shown.includes("labels") && !shown.includes("history"), "a viewer loading the model from Drive hands the study the file without its history", shown);
await page.context().close();

page = await open(true);
await tagger(page);
await counted(page);
await moved(page, "m1", 12, 12);
await idle(page);
// with the model on the image there is no run to make after the draft was saved
await check(await page.evaluate(() => !$("#run").checkVisibility()), "with the model on the image there is no Run algorithm");
await until(page, () => !document.activeViewTransition);
// choosing another study, or unloading the image, straight after an edit asks nothing: the edit is kept as the draft first
let dialogs = 0;
page.on("dialog", (d) => { dialogs++; d.dismiss(); });
const first = await page.evaluate(() => window.teststudy.model().marks[0].id);
await moved(page, first, 9, 9);
const kept1 = await marks(page);
await page.evaluate(() => $("#unload").click());
await page.waitForFunction(() => !st.img);
await idle(page);
await check(dialogs === 0 && JSON.stringify((await records(page))[0]?.model.marks) === kept1, "Unload straight after an edit asks nothing and keeps the edit as the image's draft",
  { dialogs, kept: (await records(page))[0]?.model.marks });
await page.context().close();
// the browser's Back and Forward cannot be cancelled: the study is swapped with an action unsaved, and nothing is asked
page = await open(true);
dialogs = 0;
page.on("dialog", (d) => { dialogs++; d.dismiss(); });
await tagger(page);
await page.click("#study-menu summary"); await page.click('#study-list a[data-id="viewer"]');
await page.waitForFunction(() => document.title === "Image Viewer" && !st.img);
await page.goBack();
// the study back on show, not only its address: what the first visit left on the page says nothing of this one
await page.waitForFunction(() => /\/teststudy$/.test(location.pathname) && document.title === "TestStudy");
await idle(page);
// with its image, which the address names (req/shell/image/address)
await page.waitForFunction((n) => st.fileName === n && !$("#run").disabled, png.name);
await fromScratch(page, "#run");
await counted(page);
await moved(page, "m1", 12, 12);
await page.goForward();
await page.waitForFunction(() => document.title === "Image Viewer");
await check(dialogs === 0, "Forward swapped the study straight after an edit while tagging, without a question and without an error", dialogs);
await page.context().close();
// a write that fails is said, and leaving the page still asks; the page warns of each refusal
await expecting(/storage refused/, async () => {
  page = await open(true, { prepare: (ctx) => ctx.addInitScript(() => {
    const real = IDBFactory.prototype.open;
    IDBFactory.prototype.open = function (name, ...rest) { if (name === "gt-drafts") throw new Error("storage refused"); return real.call(this, name, ...rest); };
  }) });
  await openImage(page);
  await page.waitForFunction(() => /could not be read/.test($("#status").textContent));
  await check(true, "a draft that cannot be looked up is said on the status line", await page.textContent("#status"));
  await fromScratch(page, "#run");
  await counted(page);
  await moved(page, "m1", 12, 12);
  await idle(page, { timeout: 15000 });
  await check(/could not be saved/.test(await page.textContent("#notice")) && await unloadAsks(page), "a draft that cannot be written is said, and leaving the page still asks", await page.textContent("#notice"));
  await page.context().close();
});
// a draft kept before the history's version 2, its log the packed actions themselves, is offered and loaded as it was,
// and written again as version 2, the action made since by the tagger signed in
const { count: _, ...older } = recs[0];
older.log = await pack((await readHistory(recs[0].log)).map(({ by, session, ...a }) => a));
page = await openKept({ drafts: [older], start: false });
await until(page, () => document.documentElement.dataset.gtLookup === "done" && !!$("#annotate-local")?.checkVisibility());
const olderOffer = await page.getAttribute("#annotate-local", "data-help");
await page.click("#annotate-local");
await until(page, () => /^Draft loaded: replay verified/.test($("#status").textContent));
await moved(page, "m1", 6, 6);
await idle(page);
const rewritten = (await records(page))[0], again = await readHistory(rewritten.log);
await check(/2 edits$/.test(olderOffer.trim()) && Array.isArray(rewritten.log.lines) && again.filter((a) => a.type === "move-mark").length === 3
  && again.filter((a) => a.by === "tester@example.com").map((a) => a.type).join() === "move-mark",
  "a draft of version 1 is offered with its count, loaded, and written again plain, the new action by its author", { olderOffer, kinds: again.map((a) => [a.type, a.by ?? null]) });
await page.context().close();
// a draft is listed in Manage storage, under its image, and deleted there
page = await open(true);
await tagger(page);
await counted(page);
await moved(page, "m1", 12, 12);
await idle(page);
await page.click("#user-menu summary");
await page.click("#manage-storage");
await page.waitForFunction(() => $("#usage-dlg").open && !/Reading/.test($("#storage-list").textContent));
for (const s of await page.$$("#storage-list .group > summary")) await s.click();
const entry = `#storage-list .entry[data-kind=selections][data-name="${png.name}"]`;
const listed = await page.textContent(entry, { timeout: 2000 }).catch(async () => "none: " + JSON.stringify(await page.$$eval("#storage-list .group", (g) => g.map((x) => [x.dataset.group, x.textContent.slice(0, 200)]))));
await check(/ground-truth draft/.test(listed), "Manage storage lists the draft among the image's selections", listed);
await ask(page, true, () => page.click(entry + " .del"));
await page.waitForFunction((e) => !document.querySelector(e), entry);
await check((await records(page)).length === 0, "deleting it removes the record from this device");
await page.context().close();
await done(0);
