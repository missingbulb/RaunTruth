// Drives TestStudy's extractions in headless Chromium, against the stand-in Google of stand_in_drive.mjs
// serving ROOT, the study's root, set up from Data Management. Checks req/shell/ground-truth/setup (Set up makes the
// Extractions folder, shares it by link and writes the study file), req/shell/data/roles (who may save: where the store lets
// the user write the extractions folder), req/shell/annotate/no-save, req/shell/extractions/save (Save writes the image's model into
// the extractions folder, and saving again replaces it keeping the old version), req/shell/ground-truth/clear (the Edit History
// window's), req/shell/extractions/marks-shown, req/shell/extractions/list and req/shell/data/folder's Needs GT (a marker in the
// extractions folder, shown GT wanted in the Drive dialog). Exits 1 on a failed check, 2 when it cannot run.
import { createHash } from "node:crypto";
import { fromScratch } from "./annotating.mjs";
import { standIn } from "./stand_in_drive.mjs";
import { orMissed } from "./page_until.mjs";
import { STEP } from "./deadlines.mjs";
import { readHistory, lastBy } from "../web/shared/truth_actions.js";
import { parseModel } from "../web/shared/model_file.js";
import { aspect } from "./setup_page.mjs";
import { modelName } from "../web/shared/image_names.js";
import { folderImages, holdImages } from "./folder_index.mjs";

const [answers, studies, rootDir] = process.argv.slice(2);
const drive = await standIn({ answers, studies, rootDir, gt: false, rooted: true, editHistory: true });
const { ROOT, FILES, writes, keptForever, viewOnly, sharedOut, studyFile, open, dataManagement, check, done } = drive;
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
// an image's ground-truth subfolder, and what Needs GT writes for it
const subOf = (f) => `${f.name.replace(/\.[^.]*$/, "")}__${createHash("sha256").update(f.bytes).digest("hex").slice(0, 8)}`;
const neededOf = (f) => subOf(f) + ".needs_gt";
const [png, beta] = FILES.filter((f) => /\.png$/.test(f.name));
// the folder's model summary, which only Study Setup writes: no save reads or writes it (req/shell/extractions/summary)
const summary = drive.w.of(ROOT).holds({ name: "RaunTruth-models.json", bytes: Buffer.from("{}") }, { bySite: true });
// Needs GT pressed on an image in Data Management's folder view, the marker's write landed
const markNeeded = async (page, f) => {
  await page.waitForFunction(() => document.querySelectorAll("#data-tree .tree-folder").length >= 1);
  await page.click("#data-tree .tree-folder .name");
  const b = `#folder-items .cell[data-id="${f.id}"] .mark-gt`;
  await page.waitForSelector(b + ":not([disabled])");
  const n = writes.length;
  await page.click(b);
  return writes.slice(n);
};
const pressed = (page) => page.evaluate(() => Object.fromEntries([...document.querySelectorAll("#folder-items .cell")].map((c) => [c.dataset.id, c.querySelector(".mark-gt").getAttribute("aria-pressed")])));
// whether the page offers Save, and the line it gives
const saves = (page) => page.evaluate(() => ({ save: !$("#gt-submit").hidden, download: !$("#analysis-dl").hidden, access: $("#left .gt-access").dataset.access || "" }));

// no Analysis folder set up: a model is saved beside its image, so whoever Drive lets write the image's folder may save
// (req/shell/extractions/layout), and the study manager is still offered Set up Analysis Files
let page = await open(true);
const first = await asTagger(page);
await check(first.access === "write" && (await saves(page)).save, "with no Analysis folder, whoever may write the image's folder may save: there is an Upload", { first, saves: await saves(page) });
await dataManagement(page);
const nudge = () => page.evaluate(() => getComputedStyle(document.querySelector('#setup-rail button[data-aspect="truth"]'), "::after").content);
await page.waitForFunction(() => !$("#gt-setup").hidden);
const dotted = await nudge();
await aspect(page, "truth");
await page.waitForSelector("#gt-setup:not([hidden])");
const top = await page.evaluate(() => ({ first: document.querySelector("#truth-panel").firstElementChild?.id, nudged: $("#gt-setup").classList.contains("nudge"), text: $("#gt-setup").textContent.trim() }));
await check(dotted !== "none" && dotted !== "normal", "while the folder is missing, the rail marks Ground Truth", dotted);
await check(top.text === "Set up Analysis Files…" && top.first === "gt-setup" && top.nudged, "a study manager is offered Set up Analysis Files at the top of Ground Truth, highlighted while the folder is missing", top);
await check(await page.isHidden("#gt-box"), "with no extractions folder, there is no Extractions box");
await page.click("#gt-setup");
await page.click("#setup-go");
await check(!(await page.evaluate(() => $("#setup-dlg").open)), "confirming sets it up and closes the dialog", await page.textContent("#setup-msg"));
const EXT = id("Analysis");
const settings = FILES.find((f) => f.parent === ROOT && f.name === "rauntruth-study.json");
const doc = settings && JSON.parse(settings.bytes.toString());
await check(!!EXT && doc?.extractions === EXT && doc.set_by === "tester@example.com" && !("curated" in doc) && !("submissions" in doc),
  "Set up makes the Analysis folder in the root and names it in its study file", { msg: await page.textContent("#setup-msg"), doc });
const link = { type: "anyone", role: "reader" };
await check(JSON.stringify([...sharedOut].sort()) === JSON.stringify([["Analysis", link]]), "and shares it with anyone with the link to view; the index file, there already and read by anyone with the link, is left as it is", [...sharedOut]);
const tree = await page.evaluate(() => [...document.querySelectorAll("#data-tree .tree-folder .name")].map((n) => n.textContent));
await check(!tree.some((n) => /^Analysis/.test(n)), "the tree leaves the Analysis folder out of the data", tree);
await check(await orMissed(page.waitForSelector("#gt-setup", { state: "hidden", timeout: 5000 })), "set up, nothing offers to set it up again");
await page.waitForFunction(() => /No image/.test($("#gt-box").textContent));
const box = await page.evaluate(() => ({ text: $("#gt-box").textContent, above: !!$("#gt-box").closest("#truth-panel") && $("#gt-box").checkVisibility() }));
await aspect(page, "images");
await check(box.above && /its Analysis folder,/.test(box.text) && !(await page.$("#gt-switch")), "an Analysis Files box in Ground Truth says where they are kept and that no image has one yet, with no switch between reviewed and not", box);
// Needs GT: a marker in the extractions folder named as the image's subfolder, nothing written beside the image
let marked = await markNeeded(page, png);
const marker = FILES.find((f) => f.name === neededOf(png));
await check(JSON.stringify(marked) === JSON.stringify([["create", neededOf(png)]]) && marker?.parent === EXT,
  "Needs GT creates the image's marker in the extractions folder, and nothing else", { marked, parent: marker?.parent });
let on = await pressed(page);
await check(on[png.id] === "true" && on[beta.id] === "false", "only the image marked shows Needs GT pressed", on);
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
const other = await page.waitForFunction((id) => document.querySelector(`#remote-list .item[data-id="${id}"] .gt-tag`)?.textContent || null, beta.id, { timeout: 5000 }).then((h) => h.jsonValue(), () => "");
const wanted = await page.evaluate((id) => document.querySelector(`#remote-list .item[data-id="${id}"] .gt-tag`)?.textContent || "", png.id);
await check(!wanted && other === "GT wanted", "the Drive dialog tags GT wanted the image whose index entry holds a request, and not the one with a Needs GT marker in the Analysis folder of before, which is no longer read", { wanted, other });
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
await check(msg.before.includes(png.name) && /Analysis Files/.test(msg.before) && !/adding to/.test(msg.before),
  "before the first upload the dialog says where the analysis goes and of which image, and names nothing it replaces", msg.before);
await check(/^Uploaded/.test(msg.status) && msg.status.includes(png.name), "once the dialog is closed the status line still says it was uploaded", msg.status);
await check(!FILES.some((f) => f.folder && f.name === subOf(png)), "Save makes no subfolder of the image's", sub);
const file = FILES.find((f) => f.parent === ROOT && f.name === sub);
await check(!!file && !FILES.some((f) => f.parent === EXT && f.name === `${subOf(png)}.json`), "the file is the image's model beside it, `<stem>_model.json`, named the same whoever saves it, and nothing is written in the Analysis folder", FILES.filter((f) => f.parent === ROOT).map((f) => f.name));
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

// Clear all history, at the Edit History window's foot: asks first, naming the image, then forgets the draft Submit kept
let asked = null;
page.once("dialog", (d) => { asked = d.message(); d.accept(); });
await check(await page.evaluate(() => !document.querySelector("#left .gt-clear") && !!document.querySelector("#edit-history:not([hidden]) #eh-clear")),
  "a study with GT actions has no Clear progress: Clear all history is at the Edit History window's foot");
await page.click("#eh-clear");
await check(/History cleared/.test(await page.textContent("#status")) && asked && asked.includes(png.name), "Clear all history asks first, naming the image", asked);
await check(await page.evaluate(() => new Promise((ok) => { const q = indexedDB.open("gt-drafts", 1); q.onsuccess = () => { const r = q.result.transaction("drafts").objectStore("drafts").getAll(); r.onsuccess = () => ok(r.result.length === 0); }; })),
  "and forgets the image's draft on this device");

// req/shell/extractions/marks-shown: the Drive dialog and the image selector's recents say the image has an extraction of yours saved
// the row's tag once it reads want, or what it read instead once the step's time is up: a row drawn from what the
// device kept shows its old tag until the folder's listing comes, and draws it again then
const tagAs = (row, want) => page.waitForFunction(([r, w]) => document.querySelector(r)?.textContent === w, [row, want], { timeout: STEP })
  .then(() => want, () => page.evaluate((r) => document.querySelector(r)?.textContent ?? "", row));
const dialogTag = async (want, as = tagAs) => {
  await page.evaluate(() => document.querySelector("#load-remote").click());
  await page.waitForFunction(() => document.querySelector("#remote-dlg").open);
  const row = `#remote-list .item[data-id="${png.id}"] .gt-tag`;
  const tag = await as(row, want);
  await page.keyboard.press("Escape");
  return tag;
};
let tag = await dialogTag("yours: saved");
await check(tag === "yours: saved", "the Drive dialog says the saved image has an extraction of yours", tag);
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
await page.waitForFunction(() => document.querySelectorAll("#data-tree .tree-folder").length >= 1);
await page.click("#data-tree .tree-folder .name");
const cell = `#folder-items .cell[data-id="${png.id}"]`;
await page.waitForSelector(cell);
const sums = () => page.evaluate(() => Object.fromEntries([...document.querySelectorAll("#folder-summary dd")].map((d) => [d.dataset.k, +d.textContent])));
let s = await sums();
await check(s.locked === 0 && s.pending === undefined && !(await page.$(cell + " .review-gt")), "Data Management counts no image with a locked model, and offers no review", s);
await page.context().close();
studyFile({ marks: { [createHash("sha256").update(png.bytes).digest("hex")]: { locked: { file: file.id, by: "tester@example.com" } } } });
page = await open(true);
await dataManagement(page);
await page.waitForFunction(() => document.querySelectorAll("#data-tree .tree-folder").length >= 1);
await page.click("#data-tree .tree-folder .name");
await page.waitForSelector(cell);
await page.waitForFunction(() => +document.querySelector('#folder-summary dd[data-k="locked"]')?.textContent === 1, null, { timeout: 8000 });
await check(await page.isDisabled(cell + " .mark-gt") && !!(await page.$(cell + " .tag.lock .lock-icon")), "an image whose model is locked shows the lock and needs no marker");
// the tag's state once it is want, the lock drawn in it; or its state and text once the step's time is up
const stateAs = (row, want) => page.waitForFunction(([r, w]) => { const t = document.querySelector(r); return t?.dataset.state === w && !!t.querySelector(".lock-icon"); }, [row, want], { timeout: STEP })
  .then(() => want, () => page.evaluate((r) => { const t = document.querySelector(r); return `${t?.dataset.state ?? ""}: ${t?.textContent ?? ""}`; }, row));
// the Drive dialog is the study page's
await page.context().close();
page = await open(true);
tag = await dialogTag("locked", stateAs);
await check(tag === "locked", "its model locked, the Drive dialog shows the lock in place of yours: saved", tag);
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
await check(downloads.every((d) => d === png.id || d === settings.id), "before Load Common Model is pressed, only the image and the root's study file (which holds the study index and the marks) are downloaded", downloads);
await page.click("#annotate-load");
await page.waitForFunction(() => window.shellForTests.page.get("analysis") === "view");
await check(downloads.filter((d) => d !== png.id && d !== settings.id).join() === file.id, "signed out, its press reads the model alone", downloads);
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

// a study whose folder still has its name of before: Ground Truth says the name it has in the store
FILES.find((f) => f.id === EXT).name = "Extractions";
page = await open(true);
await dataManagement(page);
await aspect(page, "truth");
await page.waitForFunction(() => !$("#gt-box").hidden && $("#gt-mode").textContent);
const named = await page.textContent("#gt-mode");
await check(/its Analysis folder \(named Extractions in [^)]*Drive\)/.test(named), "a folder still named Extractions is the Analysis folder, its name in the store said", named);
await page.context().close();
await done(0);
