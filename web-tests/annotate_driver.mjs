// Drives the main app's one page for everyone, with no role menu (req/shell/annotate/choice, req/shell/annotate/clear,
// req/shell/annotate/no-save, req/shell/annotate/survives, req/shell/left-bar/shells) in headless Chromium on TestStudy (in its GT
// stage), against the stand-in Google of stand_in_drive.mjs serving ROOT: how an image's analysis is got once it
// loads (Start, its dialog and Run; Load, its dialog), annotation mode and its tools, who may upload, and what keeps the
// work through a token run out and a store that does not answer. Exits 1 on a failed check, 2 when it cannot run.
// How it works: init scripts wrap the page's own startViewTransition and Worker, noting each transition the page starts
// and each message it sends its Python, so that a mode changed in place is seen to start neither; the study's panel node
// is kept in the page before the press, to be compared after it. A wrapped fetch fires beforeunload while a study swap
// is between its two studies, and mutation observers on Load Common Model's button, the hold and the status bar note
// each state they pass through, which the settled page no longer shows.
//   node web-tests/annotate_driver.mjs ANSWERS STUDIES ROOT IMAGE SECOND
import fs from "node:fs";
import { createHash } from "node:crypto";
import path from "node:path";
import { standIn, asksWhereToSave, filePickerOf, openFromDrive, until, idle, expecting, NETWORK_GONE, download, clockOf, timePasses,
  dateIs, orMissed, unsettled } from "./world.mjs";
import { storedDrafts, seedDrafts } from "./device_storage.mjs";
import { fromScratch } from "./world.mjs";
import { helpTip } from "./help_tip.mjs";
import { edgeColours } from "./left_bar_edges.mjs";

import { personFile } from "./old_extractions.mjs";
import { modelName } from "../web/formats/image_names.js";
import { folderImages, holdImages } from "./folder_index.mjs";
import { modelBytes } from "./world.mjs";
import { STEP, LOAD } from "./deadlines.mjs";
import { replay } from "../web/models/truth_actions.js";
import * as teststudy from "./studies/teststudy/web/model/gt_actions.js";

const [answers, studies, rootDir, image, second] = process.argv.slice(2);
const { w, ROOT, root, studyFile, open, deviceOf, check, done } = await standIn({ answers, studies, rootDir, rooted: true });
// a root of the earlier layout still holds an Analysis folder: nothing reads it
const leftover = w.of(ROOT).folder("Analysis", { bySite: true }).writableByAnyone();
const OTHER = "someone@example.com", OWNER = "owner@acme.example";
// the study index says which folder each image is in, which is where its model is saved
// the images are in a data folder of their own, which the study file lists and Drive lets a tagger write, as it does not the root
const DATA = w.of(ROOT).folder("Data").public().id;
w.of(DATA).writableOnlyBy("tester@example.com", OTHER);
holdImages(w.of(DATA), [image, second]);
studyFile({ folders: [DATA] });
root.indexes(folderImages(w.driveFiles(), DATA));

// the owner's extraction of IMAGE on Drive and the user's own, as the page's own saves are made
const bytes = fs.readFileSync(image), sha = createHash("sha256").update(bytes).digest("hex");
const subName = `${path.basename(image).replace(/\.[^.]*$/, "")}__${sha.slice(0, 8)}`;
const sub = w.of(leftover.id).folder(subName, { bySite: true });
const seed = async (who, marks, bySite = false) => sub.holds({ name: await personFile(who),
  bytes: Buffer.from(JSON.stringify({ created: "2026-11-01T10:00:00Z", tagger: who, image: { name: path.basename(image), sha256: sha },
    labels: [{ threshold: 100, count: 7 }], marks: marks.map(([x, y], k) => ({ id: "m" + (k + 1), x, y })), checked: true })) }, { bySite });
await seed(OWNER, [[12, 12], [55, 35]]); await seed(OTHER, [[20, 20]], true);
// the image's common model, beside the image, the one the study file marked GT and official before the owner's lock
const storedBytes = await modelBytes({ created: "2026-11-01T10:00:00Z", tagger: OWNER,
  image: { name: path.basename(image), sha256: sha }, labels: [{ threshold: 100, count: 7 }], marks: [{ id: "m1", x: 12, y: 12 }, { id: "m2", x: 55, y: 35 }], checked: true });
const theModel = w.of(DATA).holds({ name: modelName(path.basename(image)), bytes: storedBytes }, { bySite: true });
studyFile({ marks: { [sha]: { gt: { file: theModel.id, by: OWNER }, official: { file: theModel.id, by: OWNER } } } });

const shown = (page, sel) => page.evaluate((s) => !!document.querySelector(s)?.checkVisibility(), sel);
// the line under the ways to an analysis, "" for none on show
const sayIs = (page) => page.evaluate(() => ($("#annotate-say").checkVisibility() ? $("#annotate-say").textContent.trim() : ""));
// the choices on show, a disabled one in brackets
// the ways to an analysis on show, by the name each icon button carries, a greyed one in brackets
// which of the ways to an analysis leads: the primary ones and the ones that shine, by id
const leads = (page) => page.evaluate(() => ({ primary: [...document.querySelectorAll("#annotate-choices > button.primary")].filter((b) => b.checkVisibility()).map((b) => b.id).join(),
  shine: [...document.querySelectorAll("#annotate-choices > .shine")].map((b) => b.id).join() }));
// the Load button's face and its menu: the face's word, what the menu offers, enabled or (disabled)
const loader = (page) => page.evaluate(() => ({ face: $("#annotate-load .label").textContent.trim(),
  menu: [...document.querySelectorAll("#annotate-load-menu .pop button")].map((b) => (b.disabled ? `(${b.textContent.trim()})` : b.textContent.trim())),
  fits: $("#annotate-choices").scrollWidth <= $("#annotate-choices").clientWidth, widths: [$("#annotate-choices").scrollWidth, $("#annotate-choices").clientWidth] }));
// a file chooser the press opens, or null: listening before the press
const chooses = async (page, press) => { const chosen = orMissed(page.waitForEvent("filechooser", { timeout: STEP })); await press(); return !!(await chosen); };
const choices = (page) => page.evaluate(() => [...document.querySelectorAll("#annotate-choices > button")].filter((b) => b.checkVisibility())
  .map((b) => (b.disabled ? `(${b.getAttribute("aria-label")})` : b.getAttribute("aria-label"))));
const ALL = JSON.stringify(["Start New", "Load Common Model"]), NO_MODEL = JSON.stringify(["Start New", "Load from File"]);
// each view transition the page starts, noted as its change ends: whether it held the page for a study coming in again, whether the
// page annotated before and after it, and whether an
// image was open by then
const holds = (ctx) => ctx.addInitScript(() => {
  window.holds = [];
  const start = Document.prototype.startViewTransition;
  if (start) Document.prototype.startViewTransition = function (change) {
    const annotatingBefore = document.documentElement.hasAttribute("data-annotating"), held = "held" in document.documentElement.dataset;
    return start.call(this, async () => {
      await change?.();
      window.holds.push({ held, annotatingBefore, annotatingAfter: document.documentElement.hasAttribute("data-annotating"), imageAfter: !!window.shellForTests?.page.get("image") });
    });
  };
});
// each message the page sends its Python, by type, for the checks that a mode changed in place asks it nothing
const pyMessages = (ctx) => ctx.addInitScript(() => {
  const W = window.Worker; window.pySent = [];
  window.Worker = class extends W { postMessage(m, t) { window.pySent.push(m?.type); return super.postMessage(m, t); } };
});
// how many times the store was asked to list the folder
const listings = (id) => w.driveCalls().filter((c) => c.kind === "list" && c.parent === id).length;
// how many times the store was asked for the image's model, by name, in the image's own folder: the one request an image's opening makes,
// Open Image's batched search for its rows' models apart
const askedStore = () => w.driveCalls().filter((c) => c.kind === "list" && !c.batched && c.parent === DATA && !!c.names?.includes(modelName(path.basename(image)))).length;
const annotating = (page) => page.evaluate(() => document.documentElement.hasAttribute("data-annotating"));
const model = (page) => page.evaluate(() => window.teststudy?.model() ?? null);
// the analysis's mode in the page state (req/shell/analysis/modes), and what the toolbar's mode button reads, "" where it is not shown
const analysisIs = (page) => page.evaluate(() => window.shellForTests.page.get("analysis"));
const editMode = (page) => page.evaluate(() => (document.querySelector("#edit-mode")?.checkVisibility() ? document.querySelector("#edit-mode").textContent.trim() : ""));
const loaded = (page, name) => page.waitForFunction((n) => st.fileName === n && !!window.shellForTests?.page.get("image") && /^Image loaded/.test($("#status").textContent), name);
// a question the page asks, answered as told; its text
// the image opened from the study's folder, the choice of how to annotate it waiting
const opened = async (page, file = image) => { await openFromDrive(page, file, { in: DATA }); await loaded(page, path.basename(file)); };
// Start, then Run in its dialog: the study opens afresh on the same image in annotation mode, and its count has run
const scratch = async (page) => { await fromScratch(page, "#run"); await until(page, () => !!window.teststudy.model()); };
// Enter Edit Mode pressed on a model shown read-only: whether the study's panel is the node it was, what the page sent its
// Python and which holds it started meanwhile, and what the study keeps of the read-only drawing
const inPlace = async (page) => {
  await page.evaluate(() => { window.holdsBefore = window.holds?.length ?? 0; window.sentBefore = window.pySent?.length ?? 0; window.panelBefore = $("#fx-result"); });
  await page.click("#edit-mode");
  await page.waitForFunction(() => document.documentElement.hasAttribute("data-annotating") && $("#busy").hidden && !!window.teststudy?.model());
  return page.evaluate(() => ({ same: $("#fx-result") === window.panelBefore, sent: window.pySent?.slice(window.sentBefore) ?? null,
    holds: window.holds?.slice(window.holdsBefore) ?? null, truth: window.teststudy.truth() }));
};

// ---- no role menu; a signed-in tagger gets Start and Load, the runner only from Start
let page = await open(true, { email: OTHER, prepare: async (ctx) => { await holds(ctx); await pyMessages(ctx); } });
await check(await page.evaluate(() => !document.querySelector("#role-menu, #role-name, header .as")), "the header has no role menu");
await check(!(await shown(page, "#annotate-box")), "before an image loads there is nothing to choose");
await opened(page);
await page.waitForFunction(() => document.documentElement.dataset.gtLookup === "done" && !!$("#annotate-load").checkVisibility() && $("#annotate-load").dataset.loads === "common");
await check(JSON.stringify(await choices(page)) === ALL, "after the image loads, the Analysis box offers Start New and Load, which loads the common model, no work to resume", await choices(page));
let led = await leads(page);
await check(led.primary === "annotate-load" && led.shine === "annotate-load", "with a common model and no draft on the device, Common is the primary and the one that shines; File never is", led);
// the four ways are icons in one line, each with a word under the owner's choice and named in its tooltip, the common
// model's badge shown only for a locked model, so marks of before show none (req/shell/extractions/lock)
const row = await page.evaluate(() => [...document.querySelectorAll("#annotate-choices > button")].filter((b) => b.checkVisibility()).map((b) => {
  const r = b.getBoundingClientRect(); return { top: Math.round(r.top), svg: !!b.querySelector("svg"), words: b.querySelector(".label")?.textContent.trim() ?? "", title: b.dataset.help, name: b.getAttribute("aria-label") };
}));
const badge = await page.evaluate(() => $("#annotate-load .badge")?.checkVisibility() ? $("#annotate-load .badge").innerHTML : null);
await check(row.length === 2 && row.every((b) => b.top === row[0].top && b.svg) && row[0].title === "Start a new analysis. Others see it only after Update Common Model." && row[1].title.startsWith(row[1].name) && row.map((b) => b.words).join() === "New,Load" && badge === null && !/locked|GT|official/i.test(row[1].title),
  "they are icons in one line, each with its word (New, Load), New's tooltip saying what it does and who sees it, Load's naming it; a GT or official mark of before puts no badge on Load Common Model", { row, badge });
let loads = await loader(page);
await check(loads.face === "Load" && loads.menu.join() === "Common Model,From File..." && loads.fits,
  "with a common model, the Load button reads Load, its menu offers Common Model and From File..., and the row fits the box", loads);
await page.click("#annotate-load-more");
await check(await chooses(page, () => page.click("#annotate-file")), "the menu's From File... opens the file selection");
await check(await page.evaluate(() => !$("#annotate-load-menu").open), "and the menu closes");
await check((await loader(page)).face === "Load", "the button still reads Load after From File... was chosen", await loader(page));
await check(await page.evaluate(() => $("#image-box").dataset.edge === "green" && getComputedStyle($("#image-box")).boxShadow !== "none"),
  "an image of the study's store: the Image box's edge is green (req/shell/left-bar/edges)", await page.evaluate(() => $("#image-box").dataset.edge));
await check(await page.evaluate(() => !document.querySelector("#annotate-ask") && !$("#annotate-say").checkVisibility()), "with no line asking how, and none saying where the analysis is from");
await check(askedStore() === 1 && listings(sub.id) === 0 && listings(leftover.id) === 0, "as the image opened the store was asked once, in one request, whether it has Analysis Files, and listed none", { asked: askedStore(), listed: listings(sub.id), analysis: listings(leftover.id) });
await check(!(await shown(page, "#run")) && !(await shown(page, "#algorithm-help")) && !(await annotating(page)),
  "before Start New there is no Run algorithm and no (?), and the page is not in annotation mode (req/shell/processing/runner)", { runner: await shown(page, "#run") });
await check(!(await shown(page, "#tasks-box")) && await page.evaluate(() => $("#summary-box").classList.contains("waits") && $("#summary-box").classList.contains("folded")),
  "with no model on the image, there are no Analysis Tasks and Summary waits, folded");

// Load Common Model: the image's model loaded read-only at once, no dialog, nothing listed
await page.click("#annotate-load");
await until(page, () => /^Ground truth: 7 pixels/.test($("#fx-result").textContent));
await check(await page.evaluate(() => !document.querySelector("dialog[open]")) && listings(sub.id) === 0 && askedStore() === 1,
  "Load Common Model opens no dialog and lists nothing: the press reads the model the image's opening found", { listed: listings(sub.id), asked: askedStore() });
await check(/^Ground truth: 7 pixels/.test(await page.textContent("#fx-result")) && !(await annotating(page)) && !(await shown(page, "#run")) && !(await shown(page, "#gt-undo")) && await editMode(page) === "Enter Edit Mode"
  && await analysisIs(page) === "view",
  "the one loaded is in view mode: no tool, no runner, and the toolbar offers Enter Edit Mode", { annotating: await annotating(page), edit: await editMode(page), analysis: await analysisIs(page) });
await check(await shown(page, "#summary-box") && await page.evaluate(() => !$("#summary-box").classList.contains("waits") && !$("#summary-box").classList.contains("folded")) && !(await shown(page, "#tasks-box")),
  "a model loaded read-only opens Summary");
// what is shown can be counted and downloaded, read-only as it is (req/shell/summary/download, req/shell/extractions/save)
{
  const now = await page.evaluate(() => ({ sum: $("#fx-sum").textContent, analysis: $("#analysis-dl").checkVisibility(), summary: $("#summary-dl").checkVisibility() }));
  await check(/^7 pixels/.test(now.sum) && now.analysis && now.summary, "Summary shows its result, and both downloads are offered", now);
  const [file, table] = [await download(page, () => page.click("#analysis-dl")), await download(page, () => page.click("#summary-dl"))];
  const same = JSON.stringify(JSON.parse(file.text)) === JSON.stringify(JSON.parse(String(storedBytes)));
  await check(/_analysis\.json$/.test(file.name) && same && /,7(,|$)/m.test(table.text),
    "Download Analysis saves the document as it was read, Download Summary its numbers", { name: file.name, saved: file.text, table: table.text });
}
await check(await shown(page, "#annotate-clear") && (await page.textContent("#annotate-clear")).trim() === "Unload analysis",
  "a model on view, read-only, carries Unload analysis on the Analysis header");
await page.click("#annotate-clear");
await check(!(await editMode(page)) && await analysisIs(page) === "none" && !/^Ground truth/.test(await page.textContent("#fx-result")) && await shown(page, "#annotate-choices") && !(await shown(page, "#annotate-clear")),
  "Unload analysis takes the model off the image, asking nothing where nothing is unsaved: the choices are back");
// Open file (req/shell/analysis/from-file): an analysis file from this computer, of this image, is drawn in view mode like one of
// the store's; one of another image is refused, nothing loaded
{
  const doc = async (s, checked = false) => modelBytes({ created: "2026-11-02T10:00:00Z", tagger: OWNER,
    image: { name: path.basename(image), sha256: s }, labels: [{ threshold: 100, count: 5 }], marks: [{ id: "m1", x: 30, y: 30 }], checked });
  const fileOf = (name, buffer) => ({ name, mimeType: name.endsWith(".png") ? "image/png" : "application/json", buffer: Buffer.from(buffer) });
  await page.setInputFiles("#annotate-file-input", fileOf("other_analysis.json", await doc("0".repeat(64))));
  await page.waitForFunction(() => /another image/.test(document.querySelector("#status").textContent));
  await check(await analysisIs(page) === "none" && !/^Ground truth/.test(await page.textContent("#fx-result")), "an analysis file of another image is refused, saying so, and nothing is loaded", await page.textContent("#status"));
  await page.setInputFiles("#annotate-file-input", fileOf("squares.png", [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 13]));
  await page.waitForFunction(() => /squares\.png/.test(document.querySelector("#status").textContent));
  await check(await page.textContent("#status") === "squares.png not loaded: not a readable analysis file", "a file that is no analysis at all is refused in words, not the parser's", await page.textContent("#status"));
  await page.setInputFiles("#annotate-file-input", fileOf("mine_analysis.json", await doc(sha)));
  await page.waitForFunction(() => window.shellForTests.page.get("analysis") === "view");
  await check(/^Ground truth: 5 pixels/.test(await page.textContent("#fx-result")) && /mine_analysis\.json/.test(await page.textContent("#annotate-say")) && await editMode(page) === "Enter Edit Mode" && !(await annotating(page)),
    "one of this image is drawn in view mode, the line naming the file, Enter Edit Mode offered", { result: await page.textContent("#fx-result"), say: await page.textContent("#annotate-say") });
  // the status line tells of the load, never left saying what it said before (owner, 2026-12-08)
  const said = await page.evaluate(() => ({ text: $("#status").textContent, err: $("#status").classList.contains("err") }));
  await check(/mine_analysis\.json/.test(said.text) && !said.err, "the status line says the file is loaded, the refusal before it gone", said);
  // the edge says whether the model on view is final, by the study's rule, in view mode as in edit mode (req/shell/ground-truth/final)
  await check((await edgeColours(page))[1] === "orange", "its count not checked, the model is not final: Analysis's edge orange", await edgeColours(page));
  const fromFile = await inPlace(page);
  await check(fromFile.same && fromFile.sent.length === 0 && fromFile.holds.length === 0 && fromFile.truth === null && (await model(page))?.marks.length === 1 && /^Ground truth: 5 pixels|5 pixels/.test(await page.textContent("#fx-result")),
    "on a file of this computer, Enter Edit Mode changes the mode in place too, the file's model loaded into the session", { ...fromFile, marks: (await model(page))?.marks });
  await page.click("#annotate-clear");
  await page.waitForFunction(() => window.shellForTests.page.get("analysis") === "none");
  await page.setInputFiles("#annotate-file-input", fileOf("final_analysis.json", await doc(sha, true)));
  await page.waitForFunction(() => window.shellForTests.page.get("analysis") === "view");
  await check((await edgeColours(page))[1] === "green", "a file whose count is checked is final, shown read-only: Analysis's edge green", await edgeColours(page));
  await page.click("#annotate-clear");
  await page.waitForFunction(() => window.shellForTests.page.get("analysis") === "none");
}
await page.click("#annotate-load");
await page.waitForFunction(() => document.querySelector("#edit-mode").checkVisibility());
// the common model was saved last by another person: entering edit mode on it says so first (req/shell/analysis/others-model)
let warned = null;
page.once("dialog", (d) => { warned = d.message(); d.accept(); });
const changed = await inPlace(page);
await check(/saved this model last/.test(warned || ""), "the common model saved last by someone else: Enter Edit Mode says so first", warned);
await check(await page.evaluate(() => window.teststudy?.model()?.marks.length === 2) && await annotating(page) && !(await shown(page, "#run")) && await shown(page, "#tasks-box") && await shown(page, "#summary-box") && await shown(page, "#annotate-clear") && !(await shown(page, "#annotate-choices")),
  "Enter Edit Mode enters edit mode on it: the tools and Summary show, the runner does not, the choices give way", { marks: (await model(page))?.marks });
// a model just loaded from the store, its tasks done, has nothing to update there until it is changed (owner, 2026-11-29)
const update = () => page.evaluate(() => ({ text: $("#gt-submit").textContent.trim(), off: $("#gt-submit").disabled }));
const asLoaded = await update();
await page.click("#fx-add");
const afterAdd = await update();
await check(asLoaded.text === "Update Common Model" && asLoaded.off && !afterAdd.off, "Update Common Model is off on a model as the store has it, and on once it is changed", { asLoaded, afterAdd });
await page.click("#gt-undo");
await check((await update()).off, "and off again once the change is undone, the model as the store has it", await update());
// a file of this computer whose model differs from the store's, loaded after the store's: Update Common Model is on, by what
// is loaded against what the store holds, never by what was done in the page before
{
  const file = { name: "edited_analysis.json", mimeType: "application/json", buffer: await modelBytes({ created: "2026-11-03T10:00:00Z", image: { name: path.basename(image), sha256: sha },
    labels: [{ threshold: 100, count: 9 }], marks: [{ id: "m1", x: 30, y: 30 }, { id: "m2", x: 40, y: 40 }, { id: "m3", x: 50, y: 20 }], checked: false }) };
  await page.click("#edit-mode");
  await page.waitForFunction(() => !document.documentElement.hasAttribute("data-annotating"));
  await page.click("#annotate-clear");
  await page.waitForFunction(() => window.shellForTests.page.get("analysis") === "none");
  await page.setInputFiles("#annotate-file-input", file);
  await page.waitForFunction(() => window.shellForTests.page.get("analysis") === "view");
  await inPlace(page);
  await check(!(await update()).off && (await model(page))?.marks.length === 3, "a file's model that differs from the store's, taken into edit mode after the store's: Update Common Model is on", { update: await update(), marks: (await model(page))?.marks });
  await page.click("#edit-mode");
  await page.waitForFunction(() => !document.documentElement.hasAttribute("data-annotating"));
  await page.click("#annotate-clear");
  await page.waitForFunction(() => window.shellForTests.page.get("analysis") === "none");
  await page.click("#annotate-load");
  await page.waitForFunction(() => window.shellForTests.page.get("analysis") === "view");
  page.once("dialog", (d) => d.accept());
  await inPlace(page);
}
await check(!(await sayIs(page)), "and no line names where the model came from (req/shell/analysis/whose)", await sayIs(page));
await check(changed.same && changed.sent.length === 0 && changed.holds.length === 0 && changed.truth === null,
  "on a model shown read-only, Enter Edit Mode changes the mode in place: the study's panel is the same, Python is sent nothing, the page is not held, and the read-only drawing is let go",
  changed);
// loading another image asks nothing: the edit just made is kept as the first image's draft
let asked = null;
const askedHere = (d) => { asked = d.message(); d.dismiss(); };
page.on("dialog", askedHere);
await page.click("#fx-add");
const marksLeft = (await model(page)).marks.length;
await opened(page, second);
page.off("dialog", askedHere);
await page.waitForFunction(() => document.documentElement.dataset.gtLookup === "done");
await check(asked === null && !(await annotating(page)) && JSON.stringify(await choices(page)) === NO_MODEL && !(await shown(page, "#run"))
  && (await storedDrafts(page)).some((d) => d.sha256 === sha && d.model.marks.length === marksLeft),
  "loading another image asks nothing, keeps the edits as the first image's draft, leaves annotation mode and offers Start New again, no Load Common Model for an image with no model, and no Run algorithm before Start New",
  { asked, choices: await choices(page), drafts: (await storedDrafts(page)).map((d) => [d.sha256.slice(0, 6), d.model.marks.length]) });
led = await leads(page);
await check(led.primary === "annotate-scratch" && led.shine === "annotate-scratch", "with no draft and no common model, New is the primary and the one that shines", led);
loads = await loader(page);
await check(loads.face === "Load File..." && loads.menu.join() === "(Common Model),From File..." && loads.fits,
  "with no common model, the Load button reads Load File... and its menu's Common Model is disabled", loads);
await check(await chooses(page, () => page.click("#annotate-load")), "and the button opens the file selection");
// a draft and no common model: the row at its widest
await page.click("#annotate-scratch");
await until(page, () => document.documentElement.hasAttribute("data-annotating") && !document.documentElement.hasAttribute("data-held") && $("#busy").hidden);
await page.click("#run");
await until(page, () => $("#fx-add").checkVisibility() && !$("#fx-add").disabled);
await page.click("#fx-add");
await idle(page);
await page.click("#annotate-clear");
await until(page, () => $("#annotate-local").checkVisibility() && $("#annotate-load").checkVisibility());
loads = await loader(page);
await check(loads.face === "Load File..." && loads.fits, "Resume, New and Load File... fit the box in one line too", loads);
// unload image: the page is held as it was until the study has come in again, so nothing of the change between shows
const heldBefore = await page.evaluate(() => window.holds.length);
await page.evaluate(() => $("#unload").click());
await page.waitForFunction(() => !st.img && $("#status").textContent.startsWith("Ready"));
const unloaded = await page.evaluate((n) => window.holds.slice(n), heldBefore);
await check(unloaded.some((h) => h.held && !h.imageAfter), "unloading holds the page as it was until the study is back with no image", unloaded);
await deviceOf(page).close();

// ---- Start, a draft kept on the device, Unload analysis
page = await open(true, { email: OTHER });
await opened(page);
await page.click("#annotate-scratch");
await page.waitForFunction(() => document.documentElement.hasAttribute("data-annotating") && !document.documentElement.hasAttribute("data-held") && document.querySelector("#busy").hidden);
const fresh = await model(page);
await check(await annotating(page) && await analysisIs(page) === "edit" && !(await page.evaluate(() => !!document.querySelector("dialog[open]"))) && fresh?.count === 0
  && fresh?.marks.length === 0 && await page.evaluate(() => !$("#fx-add").disabled) && await editMode(page) === "Back to View Mode",
  "Start runs nothing and opens no dialog: it enters edit mode on the study's empty model, its tools there to mark from nothing",
  { analysis: await analysisIs(page), edit: await editMode(page), model: fresh });
await check(await shown(page, "#run") && await shown(page, "#algorithm-help") && !(await shown(page, "#tasks-box")) && !(await shown(page, "#gt-strip")),
  "after Start New Run algorithm and its (?) show, and the Analysis Tasks do not: the two are never on show together (req/shell/processing/runner)",
  { run: await shown(page, "#run"), tasks: await shown(page, "#tasks-box") });
const helpBox = await page.evaluate(() => { const r = $("#algorithm-help").getBoundingClientRect(), s = getComputedStyle($("#algorithm-help")); return { w: r.width, h: r.height, radius: s.borderRadius, size: s.width }; });
const tipBox = await page.evaluate(() => { const e = document.querySelector(".help:not(button)") || Object.assign(document.body.appendChild(document.createElement("span")), { className: "help" }); return getComputedStyle(e).width; });
await check(helpBox.w === helpBox.h && helpBox.radius === "50%" && helpBox.size === tipBox,
  "the (?) beside Run algorithm is the page's round help mark, the same size as everywhere else", { helpBox, tipBox });
await check(await sayIs(page) === "", "no line says where the model came from", await sayIs(page));
await check(await page.evaluate(() => !!$("#edit-mode").closest("#analysis-box") && ["#history-btn", "#gt-undo", "#gt-redo"].every((sel) => !!$(sel).closest("#image-view") && !$(sel).closest(".toolbar"))),
  "Enter Edit Mode is in the Analysis box; Edit History, Undo and Redo are over the image, not in its toolbar (req/shell/analysis/modes)");
await page.click("#run");
await until(page, () => /pixels above the threshold/.test($("#fx-result").textContent) && !!window.teststudy?.model()?.marks.length);
await check(await analysisIs(page) === "edit" && !(await shown(page, "#run")) && await shown(page, "#gt-undo"),
  "Run algorithm pressed in edit mode runs the study's default algorithm, the model staying in edit mode", { analysis: await analysisIs(page) });
const ranMarks = (await model(page)).marks.length;
await page.click("#fx-add");
await page.click("#edit-mode");
await page.waitForFunction(() => !document.documentElement.hasAttribute("data-annotating") && !document.documentElement.hasAttribute("data-held") && document.querySelector("#busy").hidden && !!window.teststudy?.model());
await check(await analysisIs(page) === "view" && (await model(page)).marks.length === ranMarks + 1 && !(await shown(page, "#gt-undo")) && (await storedDrafts(page)).length === 1,
  "Back to View Mode keeps the edited model on view, its edits kept as the device's draft, and the tools go", { marks: (await model(page)).marks.length, drafts: (await storedDrafts(page)).length });
await check(await sayIs(page) === "", "and no line names where the model came from or its last edit", await sayIs(page));
await page.click("#edit-mode");
await page.waitForFunction(() => document.documentElement.hasAttribute("data-annotating") && !document.documentElement.hasAttribute("data-held") && document.querySelector("#busy").hidden && !!window.teststudy?.model());
await check((await model(page)).marks.length === ranMarks + 1, "and Enter Edit Mode again carries on from it", (await model(page)).marks.length);
await check(!(await shown(page, "#run")) && !(await shown(page, "#algorithm-help")) && await shown(page, "#tasks-box") && await shown(page, "#summary-box") && !(await page.evaluate(() => !!document.querySelector("#algorithm"))),
  "the Analysis box then shows its Analysis Tasks, and with the model on the image no runner and no (?), no list of algorithms; Summary shows beside it");
await check(await page.evaluate(() => !$("#annotate-say").checkVisibility()), "no line says the analysis started from scratch");
// the draft saves itself (owner, 2026-11-30): no Save Draft, no count of what is unsaved, the device's draft a few seconds
// after the last edit
await check(!(await page.evaluate(() => !!document.querySelector("#gt-save-draft, #gt-unsaved"))), "there is no Save Draft and no count of unsaved actions");
await page.click("#fx-add"); await page.click("#fx-add");
const marksNow = (await model(page)).marks.length;
await idle(page);
await check((await storedDrafts(page)).map((d) => d.model.marks.length).join() === String(marksNow), "a few seconds after the last edit the device's draft holds it, nothing pressed",
  (await storedDrafts(page)).map((d) => d.model.marks.length));
await page.click("#fx-add"); await page.click("#fx-add");
const before = w.driveWrites().length, marksAtUnload = (await model(page)).marks.length;
await check(await page.evaluate(() => $("#annotate-clear").closest(".sec-head") === $("#analysis-box > .sec-head") && $("#annotate-clear").textContent.trim() === "Unload analysis"),
  "Unload analysis is a link on the Analysis box's header");
const askedAtReset = askedStore(), listedAtReset = listings(sub.id);
let said = null;
const noted = (d) => { said = d.message(); d.dismiss(); };
page.on("dialog", noted);
await page.click("#annotate-clear");
await page.waitForFunction(() => !document.documentElement.hasAttribute("data-annotating") && window.teststudy?.model() === null && !!window.shellForTests.page.get("image") && !!$("#annotate-load").checkVisibility() && $("#annotate-load").dataset.loads === "common");
const afterUnload = await choices(page);
page.off("dialog", noted);
await check(said === null && !(await annotating(page)) && (await model(page)) === null && afterUnload.join() === "Resume,Start New,Load Common Model"
  && (await storedDrafts(page)).map((d) => d.model.marks.length).join() === String(marksAtUnload) && w.driveWrites().length === before,
  "Unload analysis asks nothing: the page is back just after loading, the device's draft holds the last edits and is offered as Resume, and Drive was not written",
  { said, choices: afterUnload, marks: (await storedDrafts(page)).map((d) => d.model.marks.length), writes: w.driveWrites().length - before });
await check(askedStore() === askedAtReset + 1 && listings(sub.id) === listedAtReset, "the image open again asked the store once more: nothing of it is kept between openings", { asked: askedStore() - askedAtReset, listed: listings(sub.id) - listedAtReset });
await page.click("#annotate-scratch");
await page.waitForFunction(() => document.documentElement.hasAttribute("data-annotating") && !document.documentElement.hasAttribute("data-held") && document.querySelector("#busy").hidden);
// a mark made with no run: TestStudy's tool sits in its task, hidden while Run algorithm is offered, where a real
// study marks on the image
await page.evaluate(() => $("#fx-add").click());
await check(await analysisIs(page) === "edit" && (await model(page))?.marks.length === 1 && (await model(page))?.count === 0 && !(await shown(page, "#run")) && await shown(page, "#tasks-box"),
  "Start over enters edit mode on an empty model too, the user marks with no algorithm run, and Run algorithm is then gone, the tasks shown (req/shell/ground-truth/run-first)", { model: await model(page), run: await shown(page, "#run") });
// a mark made while the algorithm is still at work: its answer, come after, is dropped
await page.click("#annotate-clear");
await page.waitForFunction(() => window.shellForTests.page.get("analysis") === "none" && $("#annotate-scratch").checkVisibility());
await page.click("#annotate-scratch");
await page.waitForFunction(() => document.documentElement.hasAttribute("data-annotating") && !document.documentElement.hasAttribute("data-held") && document.querySelector("#busy").hidden);
await page.evaluate(() => {
  const send = Worker.prototype.postMessage;
  Worker.prototype.postMessage = function (m, ...rest) { if (m?.type !== "call") return send.call(this, m, ...rest); window.sendCall = () => send.call(this, m, ...rest); };
});
await unsettled(page).click("#run");
await page.waitForFunction(() => !!window.sendCall && !document.querySelector("#busy").hidden);
await check(await page.evaluate(() => $("#busy").classList.contains("scan")), "while the algorithm works, the shell sweeps its light over the image, the study not asking (req/shell/waiting/visible)");
await page.evaluate(() => $("#fx-add").click());
await page.evaluate(() => window.sendCall());
await page.waitForFunction(() => /^Answer not used/.test($("#status").textContent));
await check((await model(page))?.marks.length === 1 && (await model(page))?.count === 0 && !(await page.$$eval("#eh-list .what", (h) => h.map((x) => x.textContent))).some((t) => /^Algorithm ran/.test(t)),
  "an answer that comes once something is marked is dropped: the mark stays alone, and no run joins the history (req/shell/ground-truth/run-first)", await model(page));
await idle(page);
// the page asked whether to be left while the study it showed has gone and the next is not yet in (a reload, a tab closed, in
// the swap): nothing is unsaved then, and nothing throws
await page.evaluate(() => {
  const fetchNow = window.fetch;
  window.fetch = function (u, ...rest) {
    if (/studies\/viewer\/study\.json/.test(String(u?.url ?? u))) window.dispatchEvent(new Event("beforeunload", { cancelable: true }));
    return fetchNow.call(this, u, ...rest);
  };
});
page.once("dialog", (d) => d.accept());
await page.click("#study-menu summary");
await page.click('#study-list a[data-id="viewer"]');
await page.waitForFunction(() => document.title === "Image Viewer");
await check(true, "the page asked whether to be left between two studies of a swap throws nothing");
await deviceOf(page).close();

// ---- the device holds a draft: Continue local work, only on that image
// the draft as the page writes it: the image opened, the study's Count run, two marks added
const at = new Date().toISOString();
const draftLog = [{ type: "open", at, image: { name: path.basename(image), sha256: sha, width: 80, height: 60 }, study: "teststudy" },
  { type: "run", at, algorithm: { key: "teststudy", params: { threshold: 128 } }, output: { threshold: 128, count: 400, spots: [[15, 15], [60, 37]] } },
  { type: "add-mark", at, mark: "m3", to: [30, 30] }, { type: "add-mark", at, mark: "m4", to: [40, 20] }];
const drafts = [{ study: "teststudy", sha256: sha, name: path.basename(image), saved: at, log: draftLog, count: 2,
  model: teststudy.document(replay(teststudy, draftLog).model), replay: "verified" }];
page = await open(true, { email: OTHER, prepare: async (ctx) => { await seedDrafts(ctx, drafts); } });
await opened(page);
await page.waitForFunction(() => document.documentElement.dataset.gtLookup === "done" && document.querySelector("#annotate-local").checkVisibility() && !!$("#annotate-load").checkVisibility() && $("#annotate-load").dataset.loads === "common");
const offered = await choices(page), resumeTip = await page.getAttribute("#annotate-local", "data-help");
await check(offered.join() === "Resume,Start New,Load Common Model" && /^Resume · saved today \d\d:\d\d · \d+ edits?$/.test(resumeTip),
  "the image the device holds a draft of offers Resume first, its tooltip saying when it was saved and how many edits", { offered, resumeTip });
await check((await loader(page)).fits, "Resume, New and Load fit the box in one line", await loader(page));
// and with a wider font, as some machines have
const wider = await page.addStyleTag({ content: "#annotate-choices button, #annotate-choices summary { letter-spacing: 1px; }" });
await check((await loader(page)).fits, "and still with a wider font", await loader(page));
await wider.evaluate((e) => e.remove());
const lead = await page.evaluate(() => ({ local: $("#annotate-local").classList.contains("primary"), start: $("#annotate-scratch").classList.contains("primary"),
  shine: [...document.querySelectorAll(".shine")].map((e) => e.id).join() }));
await check(lead.local && !lead.start && lead.shine === "annotate-local", "Resume is the primary button and the one that shines, Start New plain", lead);
await page.click("#annotate-local");
await check(await page.evaluate(() => window.teststudy?.model()?.marks.length === 4) && await annotating(page) && !(await shown(page, "#run")), "continuing enters annotation mode with the draft loaded and no runner", { marks: (await model(page))?.marks.length });
const backSays = await page.textContent("#status");
await check(backSays === "Your work is back: 2 edits.", "and the status line says the work is back, counting its edits", backSays);
await check(!(await update()).off, "the draft's model differs from the store's: Update Common Model is on, though nothing was changed since it loaded", await update());
await deviceOf(page).close();
// a study whose first step is done only by its own run in the page: the draft's model, which carries its run, still has
// something to update, by what was loaded against what the store holds
page = await open(true, { email: OTHER, prepare: async (ctx) => { await seedDrafts(ctx, drafts); await ctx.addInitScript(() => localStorage.setItem("teststudy-step-by-run", "1")); } });
await opened(page);
await page.waitForFunction(() => document.documentElement.dataset.gtLookup === "done" && document.querySelector("#annotate-local").checkVisibility());
await page.click("#annotate-local");
await page.waitForFunction(() => window.teststudy?.model()?.marks.length === 4);
await check(!(await update()).off, "with the study's first step not done in this visit, the draft's model loaded: Update Common Model is on",
  { update: await update(), steps: await page.evaluate(() => window.shellForTests.steps) });
await opened(page, second);
await page.waitForFunction(() => document.documentElement.dataset.gtLookup === "done");
await check(JSON.stringify(await choices(page)) === NO_MODEL, "the other image, with no draft and no model, offers neither", await choices(page));
await page.click("#annotate-load-more");
await check((await helpTip(page, "#annotate-load-common")).text === "This image has no common model yet", "the Load menu's Common Model, greyed, says why when hovered (req/shell/annotate/choice)", await page.textContent("#tip"));
await page.keyboard.press("Escape"); await page.keyboard.press("Escape");
await deviceOf(page).close();

// ---- who may not upload: Start and the tools, no Upload, Download Analysis on the box's header, a line saying what to do;
// signed out, the store is asked nothing as the image opens: Load Common Model asks at its press
page = await open(false);
const listedBefore = listings(sub.id), askedBefore = askedStore();
await opened(page);
await check(JSON.stringify(await choices(page)) === ALL && listings(sub.id) === listedBefore && askedStore() === askedBefore, "signed out, the three ways are offered, and the store was asked nothing as the image opened",
  { choices: await choices(page), listed: listings(sub.id) - listedBefore, asked: askedStore() - askedBefore });
await page.click("#annotate-load");
await until(page, () => /^Ground truth: 7 pixels/.test($("#fx-result").textContent));
await check(askedStore() === askedBefore + 1 && listings(sub.id) === listedBefore, "its press asks the store once and loads the model, listing nothing", { asked: askedStore() - askedBefore, listed: listings(sub.id) - listedBefore });
await page.click("#annotate-clear");
await page.waitForFunction(() => window.shellForTests.page.get("analysis") === "none");
await scratch(page);
let line = await page.evaluate(() => ({ upload: !!$("#gt-submit").checkVisibility(), download: $("#analysis-dl").checkVisibility() && !$("#analysis-dl").disabled, title: $("#analysis-dl").dataset.help,
  onHeader: $("#analysis-dl").closest(".sec-head") === $("#analysis-box > .sec-head"), say: $("#left .gt-access").textContent.trim(), tools: !!$("#fx-add").checkVisibility() }));
await check(!line.upload && line.download && line.onHeader && line.title === "Download Analysis" && line.tools && /sign in/i.test(line.say),
  "signed out, there is no Upload, Download Analysis is on the box's header, the tools work and a line says to sign in", line);
const file = await download(page, () => page.click("#analysis-dl"));
await check(/_analysis\.json$/.test(file.name) && (!(await asksWhereToSave(page)) || /_analysis\.json$/.test(filePickerOf(page).saving.offered)),
  "Download Analysis asks where to save, offering the analysis file's name, and saves it there", { file: file.name, saving: filePickerOf(page).saving });
await deviceOf(page).close();
w.of(DATA).viewableOnly();
page = await open(true, { email: OTHER });
await opened(page);
await scratch(page);
await page.waitForFunction(() => $("#left .gt-access").dataset.access === "nosave");
line = await page.evaluate(() => ({ upload: !!$("#gt-submit").checkVisibility(), download: $("#analysis-dl").checkVisibility(), say: $("#left .gt-access").textContent.trim() }));
await check(!line.upload && line.download && /ask the study owner/i.test(line.say), "signed in without the right to upload, there is no Upload, Download Analysis is there and the line says to ask the study owner", line);
await deviceOf(page).close();
// the token run out by the page's own record: Drive cannot be asked without a click, so the page asks to sign back in
// (req/shell/account/sign-in-again) and the line gives no verdict meanwhile; once signed back in, an image from this device
// annotated, Drive's answer shows
page = await open(true, { email: OTHER, until: 1 });
await page.waitForFunction(() => $("#sign-in-again-dlg").open, null, { timeout: LOAD });
line = await page.evaluate(() => ({ access: $("#left .gt-access").dataset.access || null, say: $("#left .gt-access").textContent.trim() }));
await check(!line.access && !/ask the study owner/i.test(line.say), "with the token run out, the page asks to sign back in and the line says no verdict", line);
await page.click("#sign-in-again");
await page.setInputFiles("#file", image);
await loaded(page, path.basename(image));
await scratch(page);
await page.waitForFunction(() => $("#left .gt-access").dataset.access === "nosave", null, { timeout: LOAD })
  .catch(async () => check(false, "signed back in, Drive's answer shows", await page.evaluate(() => $("#left .gt-access").textContent)));
await deviceOf(page).close();
w.of(DATA).editableAgain();

// ---- the token running out, and the store not answering: the mode and the work stay, Save waits for the next click; the
// images with no model of before, so that each Save writes the first
w.removeFile(theModel);
page = await open(true, { email: OTHER, arranging: (d) => d.dated() });
const sinceTokens = await clockOf(page);
await opened(page);
await scratch(page);
await page.click("#fx-add"); await page.click("#fx-add"); await page.click("#fx-add");
const work = (await model(page)).marks.length;
// the settings the page syncs meanwhile meet the token it was just refused, and the network that went
await expecting(new RegExp(NETWORK_GONE.source + "|401|settings not (synced|saved)"), async () => {
  await deviceOf(page).googleRefusesTokens();
  await timePasses(page, 2 * 3600 * 1000);
  await check(await annotating(page) && (await model(page)).marks.length === work && !(await page.evaluate(() => $("#gt-undo").disabled)),
    "the token run out, annotation mode and the work stay, Undo still counting them", { work, now: (await model(page)).marks.length });
  await deviceOf(page).goesOffline(page);
  await page.waitForFunction(() => document.documentElement.classList.contains("offline"));
  await check(await annotating(page) && (await model(page)).marks.length === work, "offline too, annotation mode and the work stay", { work, now: (await model(page)).marks.length });
  await deviceOf(page).backOnline(page);
  await page.waitForFunction(() => !document.documentElement.classList.contains("offline"));
}, { maybe: true });
// the store not answering: Save on each of two images waits on the device, a count says how many
w.driveRefusesWrites();
const save = async () => {
  await page.evaluate(() => $("#gt-submit").click());
  await page.waitForFunction(() => $("#gt-dlg").open && !$("#gt-send").disabled);
  await page.click("#gt-send");
  await page.waitForFunction(() => /waits on this device|Updated|not updated/.test($("#gt-msg").textContent));
  const msg = await page.textContent("#gt-msg");
  await page.click("#gt-close");
  return msg;
};
const wrote = () => w.driveWrites().filter(([how]) => how === "create" || how === "replace").length;
const w0 = wrote();
await expecting(new RegExp(NETWORK_GONE.source + "|ERR_EMPTY_RESPONSE|Failed to load resource|waiting save|settings not (synced|saved)"), async () => {
  let msg = await save();
  await check(/waits on this device/.test(msg) && wrote() === w0, "Save, the store not answering, waits on this device", msg);
  await opened(page, second);
  await scratch(page);
  await page.click("#fx-add");
  msg = await save();
  const waiting = await page.evaluate(() => $("#gt-waiting").hidden ? "" : $("#gt-waiting").textContent.trim());
  await check(/waits on this device/.test(msg) && /^2 images waiting to upload/.test(waiting), "the second image's Save waits too, and a count says 2 are waiting", { msg, waiting });
}, { maybe: true });
// back, and a click: both go. The settings sync the revoked token left behind may meet the page's clock put back first.
await expecting(/settings not (synced|saved)/, async () => {
  w.driveRefusesWrites(false);
  w.googleHonoursTokens();
  await dateIs(page, sinceTokens);
  await page.click("#tasks-title");
  await until(page, () => $("#gt-waiting").hidden, undefined, { timeout: STEP });
  await check(wrote() - w0 === 2, "back online, the next click sends both, and the count goes", { wrote: wrote() - w0 });
}, { maybe: true });
await deviceOf(page).close();

// ---- a draft the same as the common model: Common leads, Resume work offered plain
page = await open(true, { email: OTHER });
await opened(page);
await page.waitForFunction(() => document.documentElement.dataset.gtLookup === "done" && !!$("#annotate-load").checkVisibility() && $("#annotate-load").dataset.loads === "common");
const loadPress = await page.evaluate(() => {
  const b = $("#annotate-load"), seen = { held: false, hold: false, call: "" };
  new MutationObserver(() => { if (b.classList.contains("working") && b.disabled) seen.held = true; }).observe(b, { attributes: true });
  new MutationObserver(() => { if (!$("#busy").hidden) seen.hold = true; }).observe($("#busy"), { attributes: true });
  new MutationObserver(() => { const c = document.querySelector('#sb-calls .net-call.on[data-server="store"]'); if (c) seen.call ||= c.textContent; }).observe($("#sb-calls"), { subtree: true, childList: true, characterData: true, attributes: true });
  window.loadSeen = seen;
});
await page.click("#annotate-load");
await page.waitForFunction(() => document.querySelector("#edit-mode").checkVisibility() && !$("#annotate-load").classList.contains("working"));
const seenLoading = await page.evaluate(() => window.loadSeen);
await check(seenLoading.held && seenLoading.hold && /common model/.test(seenLoading.call),
  "while Common loads, its button is held with a spinner, the image is held, and the store's logo turns saying it loads the common model", seenLoading);
page.once("dialog", (d) => d.accept());
await page.click("#edit-mode");
await page.waitForFunction(() => document.documentElement.hasAttribute("data-annotating") && $("#busy").hidden && !!window.teststudy?.model());
await page.click("#fx-add");
await page.evaluate(() => $("#gt-submit").click());
await page.waitForFunction(() => $("#gt-dlg").open && !$("#gt-send").disabled);
const goes = await page.evaluate(() => $("#gt-msg").textContent);
await page.click("#gt-send");
await page.waitForFunction(() => /^Updated/.test($("#gt-msg").textContent));
const went = await page.evaluate(() => $("#gt-msg").textContent);
await check(/common model of .+ in its folder/.test(goes) && /common model of /.test(went) && ![goes, went].some((t) => /Analysis Files/.test(t)),
  "the Update Common Model dialog says the model goes beside the image as its common model, and that it was updated, naming no Analysis Files", [goes, went]);
await page.click("#gt-close");
await idle(page);
const asCommon = await storedDrafts(page);
await deviceOf(page).close();
page = await open(true, { email: OTHER, prepare: async (ctx) => { await seedDrafts(ctx, asCommon); } });
await opened(page);
await page.waitForFunction(() => document.documentElement.dataset.gtLookup === "done" && !!$("#annotate-local").checkVisibility() && !!$("#annotate-load").checkVisibility() && $("#annotate-load").dataset.loads === "common");
led = await leads(page);
await check(led.primary === "annotate-load" && led.shine === "annotate-load", "a draft the same as the common model just uploaded: Common leads and shines, Resume work offered plain", led);
await deviceOf(page).close();

await done(0);
