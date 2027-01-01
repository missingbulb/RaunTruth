// The saga of a tagger's days on TestStudy (in its GT stage), in headless Chromium against the stand-in Google of
// stand_in_drive.mjs serving ROOT: they open an image that has a model, look at it and change it; start another image from
// nothing, correct the algorithm's answer, undo and redo, follow it all in the Edit History, leave the work and take it up,
// and hand it in. Another day they find the work kept on the device. Then what the page does signed out, without the right
// to save, with the sign-in run out, with a store that does not answer, and on a device that keeps nothing.
//   node web-tests/tagger_saga_driver.mjs ANSWERS STUDIES ROOT IMAGE SECOND YESTERDAY LONG OLD
// How it works: besides a person's acts, init scripts wrap the page's startViewTransition and Worker, noting each
// transition the page starts and each message it sends its Python, so that a mode changed in place is seen to start
// neither, and to hold a run's call until a mark is made. A wrapped fetch fires beforeunload while a study swap is between
// its two studies; mutation observers note what Load Common Model's button, the hold and the status bar pass through; the
// drafts' store is made to refuse; a field of the test's own is typed in; and from another day on the study's logic is
// served as another study's would be, its step done only by a count of the visit. A check that fails is told and the story goes
// on; a step that cannot be made ends it.
import fs from "node:fs";
import path from "node:path";
import { createHash } from "node:crypto";
import { standIn, asksWhereToSave, filePickerOf, openFromDrive, until, untilModeled, idle, expecting, NETWORK_GONE, download, clockOf, timePasses,
  dateIs, orMissed, unsettled, look, act, check, kit, fromScratch, folderImages, holdImages, modelBytes, localTime, stillAt, panel } from "./world.mjs";
import { storedDrafts, seedDrafts } from "./device_storage.mjs";
import { edgeColours } from "./left_bar_edges.mjs";
import { helpTip } from "./help_tip.mjs";
import { personFile } from "./old_extractions.mjs";
import { modelName } from "../web/formats/image_names.js";
import { STEP, LOAD } from "./deadlines.mjs";
import { replay, readHistory } from "../web/models/truth_actions.js";
import { parseModel } from "../web/models/model_file.js";
import * as teststudy from "./studies/teststudy/web/model/gt_actions.js";

const [answers, studies, rootDir, image, second, ofYesterday, long, old] = process.argv.slice(2);
const { w, ROOT, root, studyFile, open, visitedAgain, deviceOf, done } = await standIn({ answers, studies, rootDir, rooted: true });
// a root of the earlier layout still holds an Analysis folder: nothing reads it
const leftover = w.of(ROOT).folder("Analysis", { bySite: true }).writableByAnyone();
const OTHER = "someone@example.com", OWNER = "owner@acme.example";
// the study index says which folder each image is in, which is where its model is saved
// the images are in a data folder of their own, which the study file lists and Drive lets a tagger write, as it does not the root
const DATA = w.of(ROOT).folder("Data").public().id;
w.of(DATA).writableOnlyBy("tester@example.com", OTHER);
holdImages(w.of(DATA), [image, second, ofYesterday, long, old]);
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

const shaOf = (file) => createHash("sha256").update(fs.readFileSync(file)).digest("hex");
const nameOf = (file) => path.basename(file);
const { marks, dragMark, moved, ask } = kit({ drive: { open }, png: null });
const chapter = async (said, run) => {
  console.log(`-- ${said}`);
  try { await run(); } catch (e) { check(false, `${said}: went on to its end`, String(e?.stack ?? e)); await done(1); }
};

const shown = (page, sel) => look(page, (s) => !!document.querySelector(s)?.checkVisibility(), sel);
// the ways to an analysis on show, by the name each icon button carries, a greyed one in brackets
// which of the ways to an analysis leads: the primary ones and the ones that shine, by id
const leads = (page) => look(page, () => ({ primary: [...document.querySelectorAll("#annotate-choices > button.primary")].filter((b) => b.checkVisibility()).map((b) => b.id).join(),
  shine: [...document.querySelectorAll("#annotate-choices > .shine")].map((b) => b.id).join() }));
// the Load button's face and its menu: the face's word, what the menu offers, enabled or (disabled)
const loader = (page) => look(page, () => ({ face: $("#annotate-load .label").textContent.trim(),
  menu: [...document.querySelectorAll("#annotate-load-menu .pop button")].map((b) => (b.disabled ? `(${b.textContent.trim()})` : b.textContent.trim())),
  fits: $("#annotate-choices").scrollWidth <= $("#annotate-choices").clientWidth }));
// a file chooser the press opens, or null: listening before the press
const chooses = async (page, press) => { const chosen = orMissed(page.waitForEvent("filechooser", { timeout: STEP })); await press(); return !!(await chosen); };
const choices = (page) => look(page, () => [...document.querySelectorAll("#annotate-choices > button")].filter((b) => b.checkVisibility())
  .map((b) => (b.disabled ? `(${b.getAttribute("aria-label")})` : b.getAttribute("aria-label"))));
const ALL = JSON.stringify(["Start New", "Load Common Model"]), NO_MODEL = JSON.stringify(["Start New", "Load from File"]);
// each view transition the page starts, noted as its change ends: whether it held the page for a study coming in again, whether the
// page annotated before and after it, and whether an image was
// open by then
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
  const send = MessagePort.prototype.postMessage; window.pySent = [];
  MessagePort.prototype.postMessage = function (m, ...rest) { if (/^python\./.test(m?.t)) window.pySent.push(m.t); return send.call(this, m, ...rest); };
});
// how many times the store was asked to list the folder
const listings = (id) => w.driveCalls().filter((c) => c.kind === "list" && c.parent === id).length;
// how many times the store was asked for the image's model, by name, in the image's own folder: the one request an image's opening makes,
// Open Image's batched search for its rows' models apart
const askedStore = (file = image) => w.driveCalls().filter((c) => c.kind === "list" && !c.batched && c.parent === DATA && !!c.names?.includes(modelName(nameOf(file)))).length;
const annotating = (page) => look(page, () => document.documentElement.hasAttribute("data-annotating"));
const model = (page) => look(page, () => window.shellForTests?.watched?.get().model ?? null);
// the analysis's mode in the page state (req/shell/analysis/modes), and what the toolbar's mode button reads, "" where it is not shown
const analysisIs = (page) => look(page, () => window.shellForTests.page.get("analysis"));
const editMode = (page) => look(page, () => (document.querySelector("#edit-mode")?.checkVisibility() ? document.querySelector("#edit-mode").textContent.trim() : ""));
const loaded = (page, name) => page.waitForFunction((n) => st.fileName === n && !!window.shellForTests?.page.get("image") && /^Image loaded/.test($("#status").textContent), name);
// the image opened from the study's folder, the choice of how to annotate it waiting
const opened = async (page, file = image) => { await openFromDrive(page, file, { in: DATA }); await loaded(page, path.basename(file)); };
// Start, then Run in its dialog: the study opens afresh on the same image in annotation mode, and its count has run
const scratch = async (page) => { await fromScratch(page, "#run"); await until(page, () => !!window.shellForTests?.watched?.get().model); };
// Enter Edit Mode pressed on a model shown read-only: whether the study's panel is the frame it was, what the page sent its
// Python and which holds it started meanwhile, and what the study keeps of the read-only drawing
const inPlace = async (page) => {
  await look(page, () => { window.holdsBefore = window.holds?.length ?? 0; window.sentBefore = window.pySent?.length ?? 0; window.panelBefore = $("#tasks-panel iframe"); });
  await page.click("#edit-mode");
  await page.waitForFunction(() => document.documentElement.hasAttribute("data-annotating") && $("#busy").hidden && !!window.shellForTests?.watched?.get().model);
  return look(page, () => ({ same: $("#tasks-panel iframe") === window.panelBefore, sent: window.pySent?.slice(window.sentBefore) ?? null,
    holds: window.holds?.slice(window.holdsBefore) ?? null, truth: window.shellForTests.watched.get().study.truth }));
};
const update = (page) => look(page, () => ({ text: $("#gt-submit").textContent.trim(), off: $("#gt-submit").disabled }));
const sayIs = (page) => look(page, () => ($("#annotate-say").checkVisibility() ? $("#annotate-say").textContent.trim() : ""));
const looked = (page) => page.waitForFunction(() => document.documentElement.dataset.gtLookup === "done");
// Start New pressed, the study in again on its empty model
const startedNew = async (page) => {
  await page.click("#annotate-scratch");
  await page.waitForFunction(() => document.documentElement.hasAttribute("data-annotating") && !document.documentElement.hasAttribute("data-held") && document.querySelector("#busy").hidden);
};
const unloadedAnalysis = async (page) => {
  await page.click("#annotate-clear");
  await page.waitForFunction(() => window.shellForTests.page.get("analysis") === "none" && $("#annotate-scratch").checkVisibility());
};
const unloadAsks = (page) => look(page, () => { const e = new Event("beforeunload", { cancelable: true }); dispatchEvent(e); return e.defaultPrevented; });
// the device's drafts of one image
const draftsOf = async (page, file) => (await storedDrafts(page)).filter((d) => d.sha256 === shaOf(file));
// every question the page asks from here on, dismissed; what they said, and stop()
const questions = (page) => {
  const heard = [], hear = (d) => { heard.push(d.message()); d.dismiss(); };
  page.on("dialog", hear);
  return { heard, stop: () => page.off("dialog", hear) };
};

// the Edit History window
// hidden, once its drawing in has ended
const hiddenNow = async (page) => { await stillAt(page, "#edit-history"); return page.isHidden("#edit-history"); };

const rowsOf = (page) => look(page, () => [...document.querySelectorAll("#eh-list > li")].map((li) => ({ cls: li.className, text: li.querySelector(".what")?.textContent ?? li.textContent, when: li.querySelector(".when")?.textContent ?? "", go: li.dataset.go ?? null })));
const real = (rows) => rows.filter((r) => !/\b(day|spacer)\b/.test(r.cls));
const click = (page, text) => act(page, (t) => { [...document.querySelectorAll("#eh-list > li")].find((li) => li.textContent.includes(t)).click(); }, text);
const box = (page, sel) => look(page, (s) => { const r = document.querySelector(s).getBoundingClientRect(); return { l: r.left, t: r.top, r: r.right, b: r.bottom, w: r.width, h: r.height }; }, sel);
const settled = (page) => until(page, () => !document.activeViewTransition);

// a draft record of an image as the page would write it: the log in force, the study's document of its replay (or the one
// given) and when it was saved
const draft = (file, actions, doc) => ({ study: "teststudy", sha256: shaOf(file), name: nameOf(file), saved: new Date().toISOString(), log: actions,
  model: doc ?? teststudy.document(replay(teststudy, actions).model), replay: "verified" });
const yesterday = (h, m, s = 0) => localTime(1, h, m, s);
const head = (file, at) => [{ type: "open", at, image: { name: nameOf(file), sha256: shaOf(file), width: 80, height: 60 }, study: "teststudy" },
  { type: "run", at, algorithm: { key: "teststudy", params: { threshold: 128 } }, output: { threshold: 128, count: 400, spots: [[27, 27], [60, 37]] } }];
const historyShown = async (page) => { if (await page.isHidden("#edit-history")) await page.click("#history-btn"); };
// Resume pressed for the draft the device keeps, its model on the image
const resumed = async (page) => {
  await until(page, () => document.documentElement.dataset.gtLookup === "done" && !!$("#annotate-local")?.checkVisibility());
  await page.click("#annotate-local");
  await until(page, () => document.documentElement.hasAttribute("data-annotating"));
  await untilModeled(page, "teststudy");
};
const pressed = (page) => page.getAttribute("#history-btn", "aria-pressed");

let page, kept;

await chapter("an image that has a model: read, changed, and files of this computer", async () => {
  page = await open(true, { email: OTHER, prepare: async (ctx) => { await holds(ctx); await pyMessages(ctx); } });
  check(await look(page, () => !document.querySelector("#role-menu, #role-name, header .as")), "the header has no role menu");
  check(!(await shown(page, "#annotate-box")), "before an image loads there is nothing to choose");
  await opened(page);
  await page.waitForFunction(() => document.documentElement.dataset.gtLookup === "done" && !!$("#annotate-load").checkVisibility() && $("#annotate-load").dataset.loads === "common");
  check(JSON.stringify(await choices(page)) === ALL, "after the image loads, the Analysis box offers Start New and Load, which loads the common model, no work to resume", await choices(page));
  const led = await leads(page);
  check(led.primary === "annotate-load" && led.shine === "annotate-load", "with a common model and no draft on the device, Common is the primary and the one that shines; File never is", led);
  // the four ways are icons in one line, each with a word under the owner's choice and named in its tooltip, the common
  // model's badge shown only for a locked model, so marks of before show none (req/shell/extractions/lock)
  const row = await look(page, () => [...document.querySelectorAll("#annotate-choices > button")].filter((b) => b.checkVisibility()).map((b) => {
    const r = b.getBoundingClientRect(); return { top: Math.round(r.top), svg: !!b.querySelector("svg"), words: b.querySelector(".label")?.textContent.trim() ?? "", title: b.dataset.help, name: b.getAttribute("aria-label") };
  }));
  const badge = await look(page, () => $("#annotate-load .badge")?.checkVisibility() ? $("#annotate-load .badge").innerHTML : null);
  check(row.length === 2 && row.every((b) => b.top === row[0].top && b.svg) && row[0].title === "Start a new analysis. Others see it only after Update Common Model." && row[1].title.startsWith(row[1].name) && row.map((b) => b.words).join() === "New,Load" && badge === null && !/locked|GT|official/i.test(row[1].title),
    "they are icons in one line, each with its word (New, Load), New's tooltip saying what it does and who sees it, Load's naming it; a GT or official mark of before puts no badge on Load Common Model", { row, badge });
  const loads = await loader(page);
  check(loads.face === "Load" && loads.menu.join() === "Common Model,From File..." && loads.fits,
    "with a common model, the Load button reads Load, its menu offers Common Model and From File..., and the row fits the box", loads);
  await page.click("#annotate-load-more");
  check(await chooses(page, () => page.click("#annotate-file")), "the menu's From File... opens the file selection");
  check(await look(page, () => !$("#annotate-load-menu").open), "and the menu closes");
  check((await loader(page)).face === "Load", "the button still reads Load after From File... was chosen", await loader(page));
  check(await look(page, () => $("#image-box").dataset.edge === "green" && getComputedStyle($("#image-box")).boxShadow !== "none"),
    "an image of the study's store: the Image box's edge is green (req/shell/left-bar/edges)", await look(page, () => $("#image-box").dataset.edge));
  check(await look(page, () => !document.querySelector("#annotate-ask") && !$("#annotate-say").checkVisibility()), "with no line asking how, and none saying where the analysis is from");
  check(askedStore() === 1 && listings(sub.id) === 0 && listings(leftover.id) === 0, "as the image opened the store was asked once, in one request, whether it has Analysis Files, and listed none", { asked: askedStore(), listed: listings(sub.id), analysis: listings(leftover.id) });
  check(await hiddenNow(page) && await page.isHidden("#history-btn"), "before an analysis starts there is no run: the Edit History window is not shown, nor its button");
  check(!(await shown(page, "#run")) && !(await shown(page, "#algorithm-help")) && !(await annotating(page)),
    "before Start New there is no Run algorithm and no (?), and the page is not in annotation mode (req/shell/processing/runner)", { runner: await shown(page, "#run") });
  check(!(await shown(page, "#tasks-box")) && await look(page, () => $("#summary-box").classList.contains("waits") && $("#summary-box").classList.contains("folded")),
    "with no model on the image, there are no Analysis Tasks and Summary waits, folded");

  // Load Common Model: the image's model loaded read-only at once, no dialog, nothing listed
  await look(page, () => {
    const b = $("#annotate-load"), seen = { held: false, hold: "", call: "" };
    new MutationObserver(() => { if (b.classList.contains("working") && b.disabled) seen.held = true; }).observe(b, { attributes: true });
    new MutationObserver(() => { if (!$("#busy").hidden) seen.hold = $("#busy").textContent.trim(); }).observe($("#busy"), { attributes: true });
    new MutationObserver(() => { const c = document.querySelector('#sb-calls .net-call.on[data-server="drive"]'); if (c) seen.call ||= c.textContent; }).observe($("#sb-calls"), { subtree: true, childList: true, characterData: true, attributes: true });
    window.loadSeen = seen;
  });
  await page.click("#annotate-load");
  await until(panel(page, "tasks"), () => /^Ground truth: 7 pixels/.test(document.querySelector("#fx-result").textContent));
  await page.waitForFunction(() => document.querySelector("#edit-mode").checkVisibility() && !$("#annotate-load").classList.contains("working"));
  const seenLoading = await look(page, () => window.loadSeen);
  check(seenLoading.held && /^Loading the common model/.test(seenLoading.hold) && /common model/.test(seenLoading.call),
    "while Common loads, its button is held with a spinner, the image is held under its words, and the store's logo turns saying it loads the common model", seenLoading);
  check(await look(page, () => !document.querySelector("dialog[open]")) && listings(sub.id) === 0 && askedStore() === 1,
    "Load Common Model opens no dialog and lists nothing: the press reads the model the image's opening found", { listed: listings(sub.id), asked: askedStore() });
  check(/^Ground truth: 7 pixels/.test(await panel(page, "tasks").textContent("#fx-result")) && !(await annotating(page)) && !(await shown(page, "#run")) && !(await shown(page, "#gt-undo")) && await editMode(page) === "Enter Edit Mode"
    && await analysisIs(page) === "view",
    "the one loaded is in view mode: no tool, no runner, and the toolbar offers Enter Edit Mode", { annotating: await annotating(page), edit: await editMode(page), analysis: await analysisIs(page) });
  check(await shown(page, "#summary-box") && await look(page, () => !$("#summary-box").classList.contains("waits") && !$("#summary-box").classList.contains("folded")) && !(await shown(page, "#tasks-box")),
    "a model loaded read-only opens Summary");
  // what is shown can be counted and downloaded, read-only as it is (req/shell/summary/download, req/shell/extractions/save)
  const now = await look(page, () => ({ analysis: $("#analysis-dl").checkVisibility(), summary: $("#summary-dl").checkVisibility() }));
  now.sum = await panel(page, "summary").textContent("#fx-sum");
  check(/^7 pixels/.test(now.sum) && now.analysis && now.summary, "Summary shows its result, and both downloads are offered", now);
  const [file, table] = [await download(page, () => page.click("#analysis-dl")), await download(page, () => page.click("#summary-dl"))];
  check(/_analysis\.json$/.test(file.name) && JSON.stringify(JSON.parse(file.text)) === JSON.stringify(JSON.parse(String(storedBytes))) && /,7(,|$)/m.test(table.text),
    "Download Analysis saves the document as it was read, Download Summary its numbers", { name: file.name, saved: file.text, table: table.text });
  check(await shown(page, "#annotate-clear") && (await page.textContent("#annotate-clear")).trim() === "Unload analysis",
    "a model on view, read-only, carries Unload analysis on the Analysis header");
  await page.click("#annotate-clear");
  check(!(await editMode(page)) && await analysisIs(page) === "none" && !/^Ground truth/.test(await panel(page, "tasks").textContent("#fx-result")) && await shown(page, "#annotate-choices") && !(await shown(page, "#annotate-clear")),
    "Unload analysis takes the model off the image, asking nothing where nothing is unsaved: the choices are back");
  // Open file (req/shell/analysis/from-file): an analysis file from this computer, of this image, is drawn in view mode like one of
  // the store's; one of another image is refused, nothing loaded
  {
    const doc = async (s, checked = false) => modelBytes({ created: "2026-11-02T10:00:00Z", tagger: OWNER,
      image: { name: path.basename(image), sha256: s }, labels: [{ threshold: 100, count: 5 }], marks: [{ id: "m1", x: 30, y: 30 }], checked });
    const fileOf = (name, buffer) => ({ name, mimeType: name.endsWith(".png") ? "image/png" : "application/json", buffer: Buffer.from(buffer) });
    await page.setInputFiles("#annotate-file-input", fileOf("other_analysis.json", await doc("0".repeat(64))));
    await page.waitForFunction(() => /another image/.test(document.querySelector("#status").textContent));
    check(await analysisIs(page) === "none" && !/^Ground truth/.test(await panel(page, "tasks").textContent("#fx-result")), "an analysis file of another image is refused, saying so, and nothing is loaded", await page.textContent("#status"));
    await page.setInputFiles("#annotate-file-input", fileOf("squares.png", [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 13]));
    await page.waitForFunction(() => /squares\.png/.test(document.querySelector("#status").textContent));
    check(await page.textContent("#status") === "squares.png not loaded: not a readable analysis file", "a file that is no analysis at all is refused in words, not the parser's", await page.textContent("#status"));
    await page.setInputFiles("#annotate-file-input", fileOf("mine_analysis.json", await doc(sha)));
    await page.waitForFunction(() => window.shellForTests.page.get("analysis") === "view");
    check(/^Ground truth: 5 pixels/.test(await panel(page, "tasks").textContent("#fx-result")) && /mine_analysis\.json/.test(await page.textContent("#annotate-say")) && await editMode(page) === "Enter Edit Mode" && !(await annotating(page)),
      "one of this image is drawn in view mode, the line naming the file, Enter Edit Mode offered", { result: await panel(page, "tasks").textContent("#fx-result"), say: await page.textContent("#annotate-say") });
    // the status line tells of the load, never left saying what it said before (owner, 2026-12-08)
    const said = await look(page, () => ({ text: $("#status").textContent, err: $("#status").classList.contains("err") }));
    check(/mine_analysis\.json/.test(said.text) && !said.err, "the status line says the file is loaded, the refusal before it gone", said);
    // the edge says whether the model on view is final, by the study's rule, in view mode as in edit mode (req/shell/ground-truth/final)
    check((await edgeColours(page))[1] === "orange", "its count not checked, the model is not final: Analysis's edge orange", await edgeColours(page));
    const fromFile = await inPlace(page);
    check(fromFile.same && fromFile.sent.length === 0 && fromFile.holds.length === 0 && fromFile.truth === null && (await model(page))?.marks.length === 1 && /^Ground truth: 5 pixels|5 pixels/.test(await panel(page, "tasks").textContent("#fx-result")),
      "on a file of this computer, Enter Edit Mode changes the mode in place too, the file's model loaded into the session", { ...fromFile, marks: (await model(page))?.marks });
    await page.click("#annotate-clear");
    await page.waitForFunction(() => window.shellForTests.page.get("analysis") === "none");
    await page.setInputFiles("#annotate-file-input", fileOf("final_analysis.json", await doc(sha, true)));
    await page.waitForFunction(() => window.shellForTests.page.get("analysis") === "view");
    check((await edgeColours(page))[1] === "green", "a file whose count is checked is final, shown read-only: Analysis's edge green", await edgeColours(page));
    await page.click("#annotate-clear");
    await page.waitForFunction(() => window.shellForTests.page.get("analysis") === "none");
  }
  await page.click("#annotate-load");
  await page.waitForFunction(() => document.querySelector("#edit-mode").checkVisibility());
  // the common model was saved last by another person: entering edit mode on it says so first (req/shell/analysis/others-model)
  let warned = null;
  page.once("dialog", (d) => { warned = d.message(); d.accept(); });
  const changed = await inPlace(page);
  check(/saved this model last/.test(warned || ""), "the common model saved last by someone else: Enter Edit Mode says so first", warned);
  check(await look(page, () => window.shellForTests?.watched?.get().model?.marks.length === 2) && await annotating(page) && !(await shown(page, "#run")) && await shown(page, "#tasks-box") && await shown(page, "#summary-box") && await shown(page, "#annotate-clear") && !(await shown(page, "#annotate-choices")),
    "Enter Edit Mode enters edit mode on it: the tools and Summary show, the runner does not, the choices give way", { marks: (await model(page))?.marks });
  // a model just loaded from the store, its tasks done, has nothing to update there until it is changed (owner, 2026-11-29)
  const asLoaded = await update(page);
  await panel(page, "tasks").click("#fx-add");
  const afterAdd = await update(page);
  check(asLoaded.text === "Update Common Model" && asLoaded.off && !afterAdd.off, "Update Common Model is off on a model as the store has it, and on once it is changed", { asLoaded, afterAdd });
  await page.click("#gt-undo");
  check((await update(page)).off, "and off again once the change is undone, the model as the store has it", await update(page));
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
    check(!(await update(page)).off && (await model(page))?.marks.length === 3, "a file's model that differs from the store's, taken into edit mode after the store's: Update Common Model is on", { update: await update(page), marks: (await model(page))?.marks });
    await page.click("#edit-mode");
    await page.waitForFunction(() => !document.documentElement.hasAttribute("data-annotating"));
    await page.click("#annotate-clear");
    await page.waitForFunction(() => window.shellForTests.page.get("analysis") === "none");
    await page.click("#annotate-load");
    await page.waitForFunction(() => window.shellForTests.page.get("analysis") === "view");
    page.once("dialog", (d) => d.accept());
    await inPlace(page);
  }
  check(changed.same && changed.sent.length === 0 && changed.holds.length === 0 && changed.truth === null,
    "on a model shown read-only, Enter Edit Mode changes the mode in place: the study's panel is the same, Python is sent nothing, the page is not held, and the read-only drawing is let go",
    changed);
  check(!(await sayIs(page)), "and no line names where the model came from (req/shell/analysis/whose)", await sayIs(page));
});

await chapter("another image, which has none", async () => {
  // loading another image asks nothing: the edit just made is kept as the first image's draft
  const asks = questions(page);
  await panel(page, "tasks").click("#fx-add");
  const marksLeft = (await model(page)).marks.length;
  await opened(page, second);
  asks.stop();
  await page.waitForFunction(() => document.documentElement.dataset.gtLookup === "done");
  check(!asks.heard.length && !(await annotating(page)) && JSON.stringify(await choices(page)) === NO_MODEL && !(await shown(page, "#run"))
    && (await storedDrafts(page)).some((d) => d.sha256 === sha && d.model.marks.length === marksLeft),
    "loading another image asks nothing, keeps the edits as the first image's draft, leaves annotation mode and offers Start New again, no Load Common Model for an image with no model, and no Run algorithm before Start New",
    { asked: asks.heard, choices: await choices(page), drafts: (await storedDrafts(page)).map((d) => [d.sha256.slice(0, 6), d.model.marks.length]) });
  const led = await leads(page);
  check(led.primary === "annotate-scratch" && led.shine === "annotate-scratch", "with no draft and no common model, New is the primary and the one that shines", led);
  const loads = await loader(page);
  check(loads.face === "Load File..." && loads.menu.join() === "(Common Model),From File..." && loads.fits,
    "with no common model, the Load button reads Load File... and its menu's Common Model is disabled", loads);
  check(await chooses(page, () => page.click("#annotate-load")), "and the button opens the file selection");
  await page.click("#annotate-load-more");
  check((await helpTip(page, "#annotate-load-common")).text === "This image has no common model yet", "the Load menu's Common Model, greyed, says why when hovered (req/shell/annotate/choice)");
  await page.keyboard.press("Escape"); await page.keyboard.press("Escape");
});

await chapter("started from nothing, then by the algorithm", async () => {
  await startedNew(page);
  const fresh = await model(page);
  check(await annotating(page) && await analysisIs(page) === "edit" && !(await look(page, () => !!document.querySelector("dialog[open]"))) && fresh?.count === 0
    && fresh?.marks.length === 0 && await panel(page, "tasks").isEnabled("#fx-add") && await editMode(page) === "Back to View Mode",
    "Start runs nothing and opens no dialog: it enters edit mode on the study's empty model, its tools there to mark from nothing",
    { analysis: await analysisIs(page), edit: await editMode(page), model: fresh });
  check(await shown(page, "#run") && await shown(page, "#algorithm-help") && !(await shown(page, "#tasks-box")) && !(await shown(page, "#gt-strip")),
    "after Start New Run algorithm and its (?) show, and the Analysis Tasks do not: the two are never on show together (req/shell/processing/runner)",
    { run: await shown(page, "#run"), tasks: await shown(page, "#tasks-box") });
  const helpBox = await look(page, () => { const r = $("#algorithm-help").getBoundingClientRect(), s = getComputedStyle($("#algorithm-help")); return { w: r.width, h: r.height, radius: s.borderRadius, size: s.width }; });
  const tipBox = await look(page, () => { const e = document.querySelector(".help:not(button)") || Object.assign(document.body.appendChild(document.createElement("span")), { className: "help" }); return getComputedStyle(e).width; });
  check(helpBox.w === helpBox.h && helpBox.radius === "50%" && helpBox.size === tipBox,
    "the (?) beside Run algorithm is the page's round help mark, the same size as everywhere else", { helpBox, tipBox });
  check(await sayIs(page) === "", "no line says where the model came from", await sayIs(page));
  check(await look(page, () => !!$("#edit-mode").closest("#analysis-box") && ["#history-btn", "#gt-undo", "#gt-redo"].every((sel) => !!$(sel).closest("#image-view") && !$(sel).closest(".toolbar"))),
    "Enter Edit Mode is in the Analysis box; Edit History, Undo and Redo are over the image, not in its toolbar (req/shell/analysis/modes)");
  await page.click("#run");
  await until(page, () => !!window.shellForTests?.watched?.get().model?.marks.length);
  await until(panel(page, "tasks"), () => /pixels above the threshold/.test(document.querySelector("#fx-result").textContent));
  check(await analysisIs(page) === "edit" && !(await shown(page, "#run")) && await shown(page, "#gt-undo"),
    "Run algorithm pressed in edit mode runs the study's default algorithm, the model staying in edit mode", { analysis: await analysisIs(page) });
});

await chapter("the Edit History, opened", async () => {
  await settled(page);
  check(await hiddenNow(page) && await page.isVisible("#history-btn") && await page.getAttribute("#history-btn", "aria-pressed") === "false",
    "once the image has a run its button shows, up, and the window stays closed until it is pressed");
  await page.click("#history-btn");
  check(await page.isVisible("#edit-history"), "pressed, the window shows");
  const geo = async () => {
    const [w, v, t, vars] = [await box(page, "#edit-history"), await box(page, "#image-view"), await box(page, "#edit-tools"), await look(page, () => { const c = getComputedStyle(document.documentElement); return parseFloat(c.getPropertyValue("--mm-width")); })];
    return { right: v.r - w.r, bottom: v.b - w.b, joined: t.r === w.r && t.b === w.b, w: w.w, h: w.h, expectW: vars * 1.4, expectH: Math.min((vars + 24) * 2.5, v.b - v.t - 24) };
  };
  await stillAt(page, "#edit-history");
  let g = await geo();
  check(g.right === 12 && g.bottom === 12 && g.joined && Math.abs(g.w - g.expectW) < 0.5 && Math.abs(g.h - g.expectH) < 0.5 && g.h === 560, "it floats at the image's bottom right, 12 px in, grown out of its bar at that corner, 1.4 times the minimap's width and 2.5 times its height", g);
  // no Clear all history, and no line of hint: the window's foot is the bar's row alone
  check(await look(page, () => !$("#eh-clear") && !$(".eh-foot")?.textContent.trim()), "there is no Clear all history, nor a line of hint, at the window's foot");
  await page.setViewportSize({ width: 1400, height: 520 });
  await settled(page);
  g = await geo();
  check(g.h < 560 && Math.abs(g.h - g.expectH) < 0.5 && g.bottom === 12 && g.joined, "in a shorter view it is never taller than the view less its margins", g);
  await page.setViewportSize({ width: 1400, height: 900 });
});

await chapter("the Edit History follows the work, and goes back and forward in it", async () => {
  // its rows: the count, newest on top, the current one dotted, what was undone above it until a new action
  const runMarks = await marks(page);
  await moved(page, "m1", 12, 12);
  await act(panel(page, "tasks"), () => document.querySelector("#fx-add").click());
  await moved(page, "m2", -10, 8);
  let rows = real(await rowsOf(page));
  const title = await page.textContent("#eh-count");
  check(title.trim() === "· 3" && /Moved mark m2/.test(rows[0].text) && /here/.test(rows[0].cls) && /Added mark m3/.test(rows[1].text) && /Moved mark m1/.test(rows[2].text)
    && /^Algorithm ran: threshold 128/.test(rows[3].text) && rows[4].text === "Image opened" && rows.length === 5, "newest on top, the current row dotted, the run and the image's opening at the foot, the count in the title", { title, rows });
  check((await page.textContent("#eh-list .here .dot")) === "●", "the dot marks the current row");
  await page.click("#gt-undo"); await page.click("#gt-undo");
  rows = real(await rowsOf(page));
  check(/undone/.test(rows[0].cls) && /undone/.test(rows[1].cls) && /here/.test(rows[2].cls) && /Moved mark m1/.test(rows[2].text) && rows.length === 5,
    "after two undos the two undone rows sit above the dot", rows);
  const ink = (sel) => look(page, (s) => { const c = getComputedStyle(document.querySelector(s)); return { line: c.textDecorationLine, colour: c.color }; }, sel);
  const [struck, plain] = [await ink("#eh-list li.undone .what"), await ink("#eh-list li.here .what")];
  check(struck.line === "line-through" && struck.colour !== plain.colour && plain.line === "none", "an undone row is struck through and dimmed, the current one neither", { struck, plain });
  check(/^Undo: Moved mark m1/.test(await page.getAttribute("#gt-undo", "data-help")), "Undo's tooltip names what it will undo", await page.getAttribute("#gt-undo", "data-help"));
  await act(panel(page, "tasks"), () => document.querySelector("#fx-done").click());
  await until(page, () => !document.querySelector("#eh-list .undone"));
  rows = real(await rowsOf(page));
  check(rows.length === 4 && /Count checked/.test(rows[0].text), "a new action takes the undone rows away", rows);

  // a click on a row goes to it; the run's row is back to the algorithm's output; the image's opening is no row to go to
  await click(page, "Moved mark m1");
  await until(page, () => !!document.querySelector("#eh-list .undone"));
  rows = real(await rowsOf(page));
  check(/here/.test(rows.find((r) => /Moved mark m1/.test(r.text)).cls) && rows.filter((r) => /undone/.test(r.cls)).length === 1, "a click on a row goes to it, the later row now undone", rows);
  await click(page, "Algorithm ran");
  await until(page, () => document.querySelectorAll("#eh-list .undone").length === 2);
  check((await marks(page)) === runMarks && (await model(page)).checked === false, "the run's row goes back to the algorithm's output", await model(page));
  const before = await marks(page);
  await click(page, "Image opened");
  rows = real(await rowsOf(page));
  check((await marks(page)) === before && rows.at(-1).go === null && !/\bgo\b/.test(rows.at(-1).cls), "the image's opening is no row to go to", rows.at(-1));
  await click(page, "Count checked");
  await until(page, () => !document.querySelector("#eh-list .undone"));
  rows = real(await rowsOf(page));
  check(/here/.test(rows[0].cls) && /Count checked/.test(rows[0].text) && (await model(page)).checked === true && (await marks(page)) !== runMarks, "a click on an undone row goes forward to it, what was undone done again", rows);
  await page.click("#gt-undo"); // the count open again, its task's tools with it
});

await chapter("view mode and back, the work keeping itself", async () => {
  const ranMarks = (await model(page)).marks.length;
  await panel(page, "tasks").click("#fx-add");
  await page.click("#edit-mode");
  await page.waitForFunction(() => !document.documentElement.hasAttribute("data-annotating") && !document.documentElement.hasAttribute("data-held") && document.querySelector("#busy").hidden && !!window.shellForTests?.watched?.get().model);
  check(await analysisIs(page) === "view" && (await model(page)).marks.length === ranMarks + 1 && !(await shown(page, "#gt-undo")) && (await draftsOf(page, second)).length === 1,
    "Back to View Mode keeps the edited model on view, its edits kept as the device's draft, and the tools go", { marks: (await model(page)).marks.length, drafts: (await draftsOf(page, second)).length });
  check(await sayIs(page) === "", "and no line names where the model came from or its last edit", await sayIs(page));
  await page.click("#edit-mode");
  await page.waitForFunction(() => document.documentElement.hasAttribute("data-annotating") && !document.documentElement.hasAttribute("data-held") && document.querySelector("#busy").hidden && !!window.shellForTests?.watched?.get().model);
  check((await model(page)).marks.length === ranMarks + 1, "and Enter Edit Mode again carries on from it", (await model(page)).marks.length);
  check(!(await shown(page, "#run")) && !(await shown(page, "#algorithm-help")) && await shown(page, "#tasks-box") && await shown(page, "#summary-box") && !(await look(page, () => !!document.querySelector("#algorithm"))),
    "the Analysis box then shows its Analysis Tasks, and with the model on the image no runner and no (?), no list of algorithms; Summary shows beside it");
  check(await look(page, () => !$("#annotate-say").checkVisibility()), "no line says the analysis started from scratch");
  // the draft saves itself (owner, 2026-11-30): no Save Draft, no count of what is unsaved, the device's draft a few seconds
  // after the last edit
  check(!(await look(page, () => !!document.querySelector("#gt-continue, .gt-clear-slot, .gt-clear, #gt-save-draft, #gt-unsaved, #gt-load-draft"))),
    "there is no Save Draft, no Load draft, no Continue GT tagging, no Clear progress and no count of unsaved actions");
  await panel(page, "tasks").click("#fx-add"); await panel(page, "tasks").click("#fx-add");
  const marksNow = (await model(page)).marks.length;
  await idle(page);
  check((await draftsOf(page, second)).map((d) => d.model.marks.length).join() === String(marksNow), "a few seconds after the last edit the device's draft holds it, nothing pressed",
    (await draftsOf(page, second)).map((d) => d.model.marks.length));
});

await chapter("its switch, and the choice kept across a reload", async () => {
  // the switch, a button in the toolbar beside the minimap's, on the same page: pressed while the window shows; the choice lasts
  // the visit, in the tab's own storage; pressing it hides the window; ✕ hides it and lets the button up
  // changed by the owner on 2026-11-29: the switch is in the Analysis box, beside the mode button, Undo and Redo after it
  const place = await look(page, () => ({ bar: $("#history-btn").parentElement === $("#edit-tools") && $("#edit-tools").previousElementSibling === $("#edit-history") && !$("#history-btn").closest(".toolbar"),
    tool: $("#history-btn").classList.contains("tool"), icon: !!$("#history-btn svg") && !$("#history-btn").textContent.replace(/[123\s]/g, ""),
    afterRedo: !!($("#gt-redo").compareDocumentPosition($("#history-btn")) & Node.DOCUMENT_POSITION_FOLLOWING), box: !!document.querySelector("#left input[type=checkbox]#gt-history-on") }));
  check(place.bar && place.tool && place.icon && place.afterRedo && !place.box && await page.isVisible("#edit-history") && await pressed(page) === "true",
    "Edit History's switch is an icon button in the bar its window grows out of, after Redo, pressed while the window shows; there is no checkbox for it", place);
  const choice = await look(page, () => [sessionStorage.getItem("rauntruth-gt-history"), localStorage.getItem("rauntruth-gt-history")]);
  check(choice[0] === "on" && choice[1] === null, "the choice is kept for the visit, in the tab's storage, and not on the device", choice);
  await visitedAgain(page, { until: "none" }); // visits again on purpose (a reload is the subject): the choice is the visit's, kept by the tab across a reload
  await opened(page, second);
  await looked(page);
  const was = (await draftsOf(page, second))[0].saved;
  await scratch(page);
  check(await page.isVisible("#edit-history") && await pressed(page) === "true", "the page loaded again in the same tab shows it still");
  kept = was;
});

await chapter("started again: runs of one kind of edit fold", async () => {
  // runs of one type fold into one row, unfolded by its chevron; Undo still takes one action: on the log Start New began afresh
  let rows = real(await rowsOf(page));
  check(JSON.stringify(rows.map((r) => r.text.replace(/:.*/, ""))) === JSON.stringify(["Algorithm ran", "Image opened"]), "started afresh, the log holds the run and the opening alone", rows);
  await moved(page, "m1", 12, 12);
  {
    const now = await idle(page).then(() => draftsOf(page, second));
    check(now.length === 1 && now[0].saved !== kept && (await readHistory(now[0].log)).filter((a) => a.type === "move-mark").length === 1,
      "Start New's work replaces the image's draft once it rests", now.map((d) => d.saved));
  }
  // with no Common Model, each edit is a local edit, its time on the row's left
  await idle(page);
  const local = await look(page, () => [...document.querySelectorAll("#eh-list > li")].map((li) => { const w = li.querySelector(".when"), t = li.querySelector(".what");
    return { what: t?.textContent, local: !!w?.classList.contains("local"), help: w?.dataset.help ?? "", left: !!w && !!t && w.getBoundingClientRect().right <= t.getBoundingClientRect().left }; }));
  check(local.every((r) => r.left) && local.filter((r) => r.local).length === 1 && /^Local edit/.test(local.find((r) => r.local).help)
    && !local.some((r) => /Common Model/.test(r.what)) && local.some((r) => /^Algorithm ran/.test(r.what) && !r.local),
    "with no Common Model, the edit is a local edit, each row's time on its left, and the run's row stands apart", local);
  await moved(page, "m2", 10, 10); await moved(page, "m1", -6, -6);
  rows = real(await rowsOf(page));
  check(rows.length === 3 && rows[0].text === "Moved 3 marks" && /here/.test(rows[0].cls) && /^\d\d:\d\d(–\d\d:\d\d)?$/.test(rows[0].when), "three moves in a row fold into one row, with its count and its time", rows);
  await page.click("#eh-list .eh-fold");
  rows = real(await rowsOf(page));
  check(rows.filter((r) => /member/.test(r.cls)).length === 3 && rows.filter((r) => /here/.test(r.cls)).length === 1, "its chevron unfolds the three, one of them current", rows);
  await page.click("#eh-list .eh-fold");
  await page.keyboard.press("Control+KeyZ");
  rows = real(await rowsOf(page));
  check(rows[0].text === "Moved mark m1" && /undone/.test(rows[0].cls) && rows[1].text === "Moved 2 marks" && /here/.test(rows[1].cls), "Ctrl+Z takes one action off the folded row, leaving two", rows);
  await page.keyboard.press("Control+KeyZ"); await page.keyboard.press("Control+KeyZ");
  rows = real(await rowsOf(page));
  check(rows.filter((r) => /undone/.test(r.cls) && /^Moved mark/.test(r.text)).length === 3 && !rows.some((r) => /Moved \d marks/.test(r.text)), "what was undone is never folded: each action has its own row", rows);

  // the switch again, the window showing
  await page.click("#history-btn");
  check(await hiddenNow(page) && await pressed(page) === "false", "pressed again it hides the window and lets the button up");
  await page.click("#history-btn");
  await page.click("#eh-close");
  check(await hiddenNow(page) && await pressed(page) === "false", "its ✕ hides it and lets the button up");
  const focused = await look(page, () => document.activeElement?.id || document.activeElement?.tagName);
  check(focused === "history-btn", "and hands the keyboard to the button that shows it again", focused);
});

await chapter("two marks corrected, undone and redone", async () => {
  await moved(page, "m1", 20, 14); await moved(page, "m2", -16, 10);
  const byWhom = await page.$$eval("#eh-list li .when", (w) => w.map((x) => x.dataset.help));
  check(byWhom.length >= 3 && byWhom.every((t) => t.includes(`by ${OTHER}`)), "Edit History says, on each row's time, who made it", byWhom);
  await idle(page);
  const recs = await draftsOf(page, second), log = await readHistory(recs[0]?.log);
  check(recs.length === 1 && recs[0].study === "teststudy" && recs[0].sha256.length === 64 && Array.isArray(recs[0].log.lines) && Object.keys(recs[0].log.snapshots).length === 1
    && recs[0].log.lines[0].join() === `${log[0].session.replace(".000Z", "Z")},${OTHER}` && log[0].type === "run" && log.filter((a) => a.type === "move-mark").length === 2 && log.every((a) => a.by === OTHER) && recs[0].count === 2 && recs[0].model.marks.length === 2
    && !(await unloadAsks(page)),
    "a moment later one record per study and image holds the plain history, the run's output a snapshot: the run and the two moves, each by the tagger signed in; leaving asks nothing",
    recs.map((r) => ({ ...r, log: log.map((a) => [a.type, a.by]) })));
  kept = recs[0];
  // Undo and Redo, by button and by key
  const m2 = await marks(page);
  await page.click("#gt-undo");
  const m1 = await marks(page);
  check(m1 !== m2 && JSON.parse(m1)[1].x !== JSON.parse(m2)[1].x, "Undo takes back the last move", { m1, m2 });
  await page.click("#gt-redo");
  check((await marks(page)) === m2, "Redo puts it back");
  const keys = await look(page, () => ({ undo: $("#gt-undo kbd.key-on")?.textContent, redo: $("#gt-redo kbd.key-on")?.textContent, tip: $("#gt-undo").dataset.help }));
  check(/Z/.test(keys.undo) && /Y/.test(keys.redo) && /^Undo: Moved mark m2/.test(keys.tip), "each button carries its key, and Undo says what it undoes", keys);
  await page.keyboard.press("Control+KeyZ");
  check((await marks(page)) === m1, "Ctrl+Z undoes");
  await page.keyboard.press("Control+Shift+KeyZ");
  check((await marks(page)) === m2, "Ctrl+Shift+Z redoes");
  await page.keyboard.press("Control+KeyZ"); await page.keyboard.press("Control+KeyY");
  check((await marks(page)) === m2, "Ctrl+Z then Ctrl+Y leaves it as it was");
  // a field of the test's own: TestStudy keeps none beside the image
  await look(page, () => document.body.append(Object.assign(document.createElement("input"), { id: "test-field" })));
  await page.focus("#test-field");
  await page.keyboard.press("Control+KeyZ");
  check((await marks(page)) === m2, "typed in a field, Ctrl+Z is the browser's own, not the log's");
  await act(page, () => { document.activeElement.blur(); document.querySelector("#test-field").remove(); });
  await page.focus("#gt-undo"); // the page hands the keyboard of a field gone to one near it, where a checkbox takes the keys
  // a drag: Escape puts the mark back and records nothing; Ctrl+Z mid-drag does nothing; a drop is one action
  await dragMark(page, "m1", 30, 20, { hold: true });
  await page.keyboard.press("Control+KeyZ");
  check((await marks(page)) === m2, "Ctrl+Z during a drag does nothing");
  await page.keyboard.press("Escape");
  await page.mouse.up();
  check((await marks(page)) === m2, "a drag cancelled with Escape leaves the model and the log as they were");
  await moved(page, "m1", 30, 20);
  const dropped = await marks(page);
  await page.keyboard.press("Control+KeyZ");
  check((await marks(page)) === m2, "a drag dropped is exactly one action: one Ctrl+Z, dead a moment before, takes it back", { m2, now: await marks(page) });
  await page.click("#gt-redo");
  check((await marks(page)) === dropped, "and Redo puts it back");
});

await chapter("the work left and taken up again", async () => {
  await panel(page, "tasks").click("#fx-add");
  const before = w.driveWrites().length, marksAtUnload = (await model(page)).marks.length + 1;
  check(await look(page, () => $("#annotate-clear").closest(".sec-head") === $("#analysis-box > .sec-head") && $("#annotate-clear").textContent.trim() === "Unload analysis"),
    "Unload analysis is a link on the Analysis box's header");
  const askedAtReset = askedStore(second), listedAtReset = listings(sub.id);
  const asks = questions(page);
  // the last mark made and the analysis unloaded in one go, before the draft could save itself
  await look(panel(page, "tasks"), () => document.querySelector("#fx-add").click());
  await act(page, async (n) => { while (window.shellForTests?.watched?.get().model?.marks.length < n) await new Promise(requestAnimationFrame); $("#annotate-clear").click(); }, marksAtUnload);
  await page.waitForFunction(() => !document.documentElement.hasAttribute("data-annotating") && window.shellForTests?.watched?.get().model === null && !!window.shellForTests.page.get("image") && !!$("#annotate-load").checkVisibility() && $("#annotate-load").dataset.loads === "file");
  const afterUnload = await choices(page);
  asks.stop();
  check(!asks.heard.length && !(await annotating(page)) && (await model(page)) === null && afterUnload.join() === "Resume,Start New,Load from File"
    && (await draftsOf(page, second)).map((d) => d.model.marks.length).join() === String(marksAtUnload) && w.driveWrites().length === before,
    "Unload analysis asks nothing: the page is back just after loading, the device's draft holds the last edits and is offered as Resume, and Drive was not written",
    { said: asks.heard, choices: afterUnload, marks: (await draftsOf(page, second)).map((d) => d.model.marks.length), writes: w.driveWrites().length - before });
  check(askedStore(second) === askedAtReset + 1 && listings(sub.id) === listedAtReset, "the image open again asked the store once more: nothing of it is kept between openings", { asked: askedStore(second) - askedAtReset, listed: listings(sub.id) - listedAtReset });
  // a draft and no common model: the row at its widest
  const widest = await loader(page);
  check(widest.face === "Load File..." && widest.fits, "Resume, New and Load File... fit the box in one line too", widest);
  await page.click("#annotate-local");
  await untilModeled(page, "teststudy");
  await page.waitForFunction(() => document.documentElement.hasAttribute("data-annotating") && !document.documentElement.hasAttribute("data-held") && document.querySelector("#busy").hidden);
  check((await model(page)).marks.length === marksAtUnload && await page.getAttribute("#gt-undo", "disabled") === null, "Resume takes the work up where it was, Undo with it", (await model(page)).marks.length);
});

await chapter("the model handed in", async () => {
  // Save after one undo: the file carries the log in force, and the draft is saved with it
  const [{ saved: draftBefore, log: logBefore }] = await draftsOf(page, second);
  const movesBefore = (await readHistory(logBefore)).filter((a) => a.type === "move-mark").length;
  await moved(page, "m2", -10, -10); await moved(page, "m1", 8, -6);
  await page.click("#gt-undo");
  await act(page, () => $("#gt-submit").click());
  await page.waitForFunction(() => $("#gt-dlg").open && !$("#gt-send").disabled);
  const goes = await page.textContent("#gt-msg");
  await page.click("#gt-send");
  await page.waitForFunction(() => /Updated|not updated/.test($("#gt-msg").textContent));
  const went = await page.textContent("#gt-msg");
  check(/common model of .+ in its folder/.test(goes) && /^Updated/.test(went) && /common model of /.test(went) && ![goes, went].some((t) => /Analysis Files/.test(t)),
    "the Update Common Model dialog says the model goes beside the image as its common model, and that it was updated, naming no Analysis Files", [goes, went]);
  await page.click("#gt-close");
  const file = w.driveFiles().find((f) => f.parent === DATA && f.name === modelName(nameOf(second)));
  const written = JSON.parse(file.bytes.toString()), doc = parseModel(file.bytes.toString());
  const sessions = written.history.filter((l) => l.length === 2 && typeof l[0] === "string");
  check(Object.keys(written).join() === "format,study,image,model,history,snapshots" && written.format === "rauntruth-model/2" && written.study === "teststudy/1"
    && Array.isArray(written.model.labels) && !("history" in written.model) && !("tagger" in written) && !("created" in written)
    && sessions.length === 2 && written.history[0] === sessions[0] && sessions.every((l) => l[1] === OTHER) && written.history.every((l) => sessions.includes(l) || (Number.isInteger(l[0]) && typeof l[1] === "string"))
    && Object.keys(written.snapshots).join() === written.history[1][5],
    "the file is the shell's envelope: the study's document under model, the history plain lines of its two sessions, before and after Resume, and their actions, the run's output a snapshot", { keys: Object.keys(written), history: written.history });
  const acts = await readHistory(doc.history);
  check(acts.filter((a) => a.type === "move-mark").length === movesBefore + 1 && acts.every((a) => typeof a.at === "string") && Array.isArray(acts.find((a) => a.type === "run").output.spots)
    && acts.every((a) => a.by === OTHER),
    "the undone move is not written, each action has its time and its author", acts.map((a) => [a.type, a.by]));
  await idle(page);
  const recs = await draftsOf(page, second);
  check(recs.length === 1 && recs[0].saved !== draftBefore && (await readHistory(recs[0].log)).filter((a) => a.type === "move-mark").length === movesBefore + 1,
    "Save saved the draft too, the action it had not saved with it", recs.map((r) => ({ saved: r.saved, count: r.count })));

  // the draft is now the same as the common model
  await unloadedAnalysis(page);
  await page.waitForFunction(() => document.documentElement.dataset.gtLookup === "done" && $("#annotate-local").checkVisibility() && $("#annotate-load").checkVisibility() && $("#annotate-load").dataset.loads === "common");
  const led = await leads(page);
  check(led.primary === "annotate-load" && led.shine === "annotate-load", "a draft the same as the common model just uploaded: Common leads and shines, Resume work offered plain", led);
});

await chapter("marks made with no run", async () => {
  await startedNew(page);
  // a mark made with no run: TestStudy's tool sits in its task, hidden while Run algorithm is offered, where a real
  // study marks on the image
  await act(panel(page, "tasks"), () => document.querySelector("#fx-add").click());
  check(await analysisIs(page) === "edit" && (await model(page))?.marks.length === 1 && (await model(page))?.count === 0 && !(await shown(page, "#run")) && await shown(page, "#tasks-box"),
    "Start over enters edit mode on an empty model too, the user marks with no algorithm run, and Run algorithm is then gone, the tasks shown (req/shell/ground-truth/run-first)", { model: await model(page), run: await shown(page, "#run") });
  // a mark made while the algorithm is still at work: its answer, come after, is dropped
  await unloadedAnalysis(page);
  await startedNew(page);
  await look(page, () => {
    const send = window.sendNow = MessagePort.prototype.postMessage;
    MessagePort.prototype.postMessage = function (m, ...rest) { if (m?.t !== "python.call") return send.call(this, m, ...rest); window.sendCall = () => send.call(this, m, ...rest); };
  });
  await unsettled(page).click("#run");
  await page.waitForFunction(() => !!window.sendCall && !document.querySelector("#busy").hidden);
  check(await look(page, () => $("#busy").classList.contains("scan")), "while the algorithm works, the shell sweeps its light over the image, the study not asking (req/shell/waiting/visible)");
  await unsettled(panel(page, "tasks")).evaluate(() => document.querySelector("#fx-add").click());
  await until(page, () => window.shellForTests?.watched?.get().model?.marks.length === 1);
  await look(page, () => { window.sendCall(); MessagePort.prototype.postMessage = window.sendNow; });
  await page.waitForFunction(() => /^Answer not used/.test($("#status").textContent));
  check((await model(page))?.marks.length === 1 && (await model(page))?.count === 0 && !(await page.$$eval("#eh-list .what", (h) => h.map((x) => x.textContent))).some((t) => /^Algorithm ran/.test(t)),
    "an answer that comes once something is marked is dropped: the mark stays alone, and no run joins the history (req/shell/ground-truth/run-first)", await model(page));
  await idle(page);
});

await chapter("the image unloaded, and its draft deleted in Manage storage", async () => {
  // unloading the image straight after an edit: nothing asked, the edit kept as the draft, and the page held as it was until the
  // study has come in again, so nothing of the change between shows
  const asks = questions(page);
  const heldBefore = await look(page, () => window.holds.length);
  const had = (await model(page)).marks.length;
  await look(panel(page, "tasks"), () => document.querySelector("#fx-add").click());
  const left = await act(page, async (n) => { while (window.shellForTests?.watched?.get().model?.marks.length <= n) await new Promise(requestAnimationFrame); const m = JSON.stringify(window.shellForTests?.watched?.get().model?.marks); $("#unload").click(); return m; }, had);
  await page.waitForFunction(() => !st.img && $("#status").textContent.startsWith("Ready"));
  await idle(page);
  const unloaded = await look(page, (n) => window.holds.slice(n), heldBefore);
  check(unloaded.some((h) => h.held && !h.imageAfter), "unloading holds the page as it was until the study is back with no image", unloaded);
  check(!asks.heard.length && JSON.stringify((await draftsOf(page, second))[0]?.model.marks) === left, "Unload straight after an edit asks nothing and keeps the edit as the image's draft",
    { asked: asks.heard, kept: (await draftsOf(page, second))[0]?.model.marks });
  asks.stop();
  await page.click("#user-menu summary");
  await page.click("#manage-storage");
  await page.waitForFunction(() => $("#usage-dlg").open && !/Reading/.test($("#storage-list").textContent));
  for (const s of await page.$$("#storage-list .group > summary")) await s.click();
  const entry = `#storage-list .entry[data-kind=selections][data-name="${nameOf(second)}"]`;
  const listed = await page.textContent(entry, { timeout: STEP }).catch(async () => "none: " + JSON.stringify(await page.$$eval("#storage-list .group", (g) => g.map((x) => [x.dataset.group, x.textContent.slice(0, 200)]))));
  check(/ground-truth draft/.test(listed), "Manage storage lists the draft among the image's selections", listed);
  await ask(page, true, () => page.click(entry + " .del"));
  await page.waitForFunction((e) => !document.querySelector(e), entry);
  check((await draftsOf(page, second)).length === 0 && (await draftsOf(page, image)).length === 1, "deleting it removes that record from this device, the other image's draft kept");
  await page.keyboard.press("Escape");
  await page.waitForFunction(() => !$("#usage-dlg").open);
});

await chapter("the study left and come back to, straight after an edit", async () => {
  await opened(page, second);
  await looked(page);
  await scratch(page);
  await moved(page, "m1", 12, 12);
  const asks = questions(page);
  // the page asked whether to be left while the study it showed has gone and the next is not yet in (a reload, a tab closed, in
  // the swap): nothing is unsaved then, and nothing throws
  await look(page, () => {
    const fetchNow = window.fetch;
    window.fetch = function (u, ...rest) {
      if (/studies\/viewer\/study\.json/.test(String(u?.url ?? u))) window.dispatchEvent(new Event("beforeunload", { cancelable: true }));
      return fetchNow.call(this, u, ...rest);
    };
  });
  await page.click("#study-menu summary");
  await page.click('#study-list a[data-id="viewer"]');
  await page.waitForFunction(() => document.title === "Image Viewer");
  check(true, "the page asked whether to be left between two studies of a swap throws nothing");
  await page.goBack();
  // the study back on show, not only its address: what the first visit left on the page says nothing of this one
  await page.waitForFunction(() => /\/teststudy$/.test(location.pathname) && document.title === "TestStudy");
  await idle(page);
  // with its image, which the address names (req/shell/image/address)
  await page.waitForFunction((n) => st.fileName === n && !$("#run").disabled, nameOf(second));
  await looked(page);
  await scratch(page);
  await moved(page, "m1", 12, 12);
  await page.goForward();
  await page.waitForFunction(() => document.title === "Image Viewer");
  check(!asks.heard.length, "Forward swapped the study straight after an edit while tagging, without a question and without an error", asks.heard);
  await deviceOf(page).close();
});

await chapter("another day, on the device that kept the work", async () => {
  // the second image's draft as this page stored it above; and one for each of three images, as days before left them
  const yes = [...head(ofYesterday, yesterday(12, 0)), ...[0, 5, 10, 20].map((m, k) => ({ type: "move-mark", at: yesterday(12, m + 1), mark: "m1", to: [30 + k, 30] })), { type: "check", at: yesterday(12, 40), on: true }];
  const many = [...head(long, yesterday(8, 0))];
  for (let k = 0; k < 1100; k++) many.push(k % 2 ? { type: "check", at: yesterday(9, Math.floor(k / 60), k % 60), on: k % 4 === 1 } : { type: "move-mark", at: yesterday(9, Math.floor(k / 60), k % 60), mark: "m1", to: [20 + (k % 50), 20] });
  const unlike = [...head(old, yesterday(12, 0)), { type: "move-mark", at: yesterday(12, 1), mark: "m1", to: [30, 30] }];
  const drafts = [kept, draft(ofYesterday, yes), draft(long, many), draft(old, unlike, { labels: [{ threshold: 99, count: 7 }], marks: [{ id: "m1", x: 1, y: 2 }], checked: true })];
  // the study's logic as another study's would be from this day on: its first step done only by a count of the visit
  const logic = fs.readFileSync(path.join(import.meta.dirname, "studies/teststudy/web/logic.js"), "utf8")
    .replace("done: s.model ? (!s.blank) : null", "done: s.model ? !!s.study.counted : null");
  page = await open(true, { email: OTHER, prepare: async (ctx) => {
    await pyMessages(ctx); await seedDrafts(ctx, drafts);
    await ctx.route("**/studies/teststudy/web/logic.js", (r) => r.fulfill({ contentType: "text/javascript", body: logic }));
  } });
  await opened(page, second);
  await page.waitForFunction(() => document.documentElement.dataset.gtLookup === "done" && $("#annotate-local").checkVisibility() && $("#annotate-load").checkVisibility() && $("#annotate-load").dataset.loads === "common");
  check((await model(page)) === null, "nothing of the draft is loaded unasked: the image carries no model");
  const offered = await choices(page), resumeTip = await page.getAttribute("#annotate-local", "data-help");
  check(offered.join() === "Resume,Start New,Load Common Model" && /^Resume · saved today \d\d:\d\d · \d+ edits?$/.test(resumeTip),
    "the image the device holds a draft of offers Resume first, its tooltip saying when it was saved and how many edits", { offered, resumeTip });
  check((await loader(page)).fits, "Resume, New and Load fit the box in one line", await loader(page));
  // and with a wider font, as some machines have
  const wider = await page.addStyleTag({ content: "#annotate-choices button, #annotate-choices summary { letter-spacing: 1px; }" });
  check((await loader(page)).fits, "and still with a wider font", await loader(page));
  await wider.evaluate((e) => e.remove());
  const lead = await look(page, () => ({ local: $("#annotate-local").classList.contains("primary"), start: $("#annotate-scratch").classList.contains("primary"),
    shine: [...document.querySelectorAll(".shine")].map((e) => e.id).join() }));
  check(lead.local && !lead.start && lead.shine === "annotate-local", "Resume is the primary button and the one that shines, Start New plain", lead);
  await look(page, () => { window.sentBefore = window.pySent.length; });
  await page.click("#annotate-local");
  await until(page, (e) => JSON.stringify(window.shellForTests?.watched?.get().model?.marks ?? null) === e, JSON.stringify(kept.model.marks));
  await until(page, () => /^Your work is back/.test($("#status").textContent));
  check(await annotating(page) && !(await shown(page, "#run")) && await page.textContent("#status") === "Your work is back: 2 edits.",
    "continuing enters annotation mode with the draft's two moves and no runner, the status line saying the work is back, counting its edits", await page.textContent("#status"));
  const sent = await look(page, () => window.pySent.slice(window.sentBefore));
  check(!sent.includes("python.call"), "and the study runs nothing again", sent);
  check((await panel(page, "tasks").textContent("#fx-result")).includes("pixels") && await look(page, () => !document.querySelector('canvas[data-layer="study:counted"]')), "the count is back, with no mask: no Count ran this visit");
  check(!(await update(page)).off, "the draft's model differs from the store's: Update Common Model is on, though nothing was changed since it loaded", await update(page));
  // hovering a row rings its item; a click pans there when it is out of view
  await page.click("#history-btn");
  await moved(page, "m2", 4, 4);
  await page.click("#eh-list .eh-fold");
  const m2 = (await model(page)).marks.find((m) => m.id === "m2");
  const ringBox = () => look(page, () => document.querySelector('#overlay g[data-layer="ring"]')?.dataset.box ?? null);
  // a row is where it will stay once the window has drawn out; where its item is comes from the study, which answers later
  const hover = async (text) => { await stillAt(page, "#edit-history"); const r = await look(page, (t) => { const b = [...document.querySelectorAll("#eh-list > li")].find((li) => li.textContent.includes(t)).getBoundingClientRect(); return [b.x + b.width / 2, b.y + b.height / 2]; }, text); await page.mouse.move(r[0], r[1]); await idle(page); };
  await hover("Moved mark m2");
  await until(page, () => !!document.querySelector('#overlay g[data-layer="ring"]'));
  check((await ringBox()) === [m2.x - 3, m2.y - 3, m2.x + 3, m2.y + 3].join(","), "hovering a row rings its item on the image, in the image's pixels, as the study's where says", await ringBox());
  // the ring as drawn on the screen, and the mark it is for
  const drawnRing = await look(page, (id) => {
    const mid = (r) => [r.x + r.width / 2, r.y + r.height / 2];
    const rings = [...document.querySelectorAll('#overlay g[data-layer="ring"] ellipse')].map((e) => ({ r: e.getBoundingClientRect(), stroke: getComputedStyle(e).stroke, width: parseFloat(getComputedStyle(e).strokeWidth), scaled: e.getAttribute("vector-effect") !== "non-scaling-stroke" }));
    const m = document.querySelector(`[data-layer="study:marks"] circle[data-id="${id}"]`).getBoundingClientRect(), line = rings.at(-1);
    return line ? { at: mid(line.r), mark: mid(m), wide: line.r.width, markWide: m.width, stroke: line.stroke, width: line.width, scaled: line.scaled, edge: [rings[0].stroke, rings[0].width > line.width && rings[0].width < 2 * line.width] } : null;
  }, "m2");
  check(drawnRing && Math.abs(drawnRing.at[0] - drawnRing.mark[0]) < 1 && Math.abs(drawnRing.at[1] - drawnRing.mark[1]) < 1 && drawnRing.wide > drawnRing.markWide
    && drawnRing.stroke === "rgb(255, 212, 0)" && drawnRing.width >= 2 && !drawnRing.scaled, "the ring is drawn round the mark, wider than it, in a yellow line no zoom thins below two screen pixels", drawnRing);
  check(drawnRing.edge.join() === "rgb(0, 0, 0),true", "with a dark edge, as the page's rings have", drawnRing);
  await page.mouse.move(700, 300);
  await until(page, () => !document.querySelector('#overlay g[data-layer="ring"]'));
  check(true, "the ring goes when the pointer leaves the list");
  await page.setViewportSize({ width: 900, height: 700 });
  await settled(page);
  for (let k = 0; k < 12; k++) await page.click("#zoom-in");
  await act(page, () => { document.querySelector("#scroller").scrollLeft = 0; });
  const scrolled = await look(page, () => document.querySelector("#scroller").scrollLeft);
  await act(page, () => { document.querySelector("#scroller").scrollTop = 0; });
  const mid = await look(page, (x) => { const s = document.querySelector("#scroller"), b = document.querySelector("#base").getBoundingClientRect(), r = s.getBoundingClientRect(); return b.left + x * st.zoom > r.right || b.left + x * st.zoom < r.left; }, m2.x);
  check(scrolled === 0 && mid, "zoomed in, the second mark is out of view");
  await hover("Moved mark m2");
  const titleOf = () => look(page, () => [...document.querySelectorAll("#eh-list > li")].find((li) => li.textContent.includes("Moved mark m2")).dataset.help);
  const offTitle = await titleOf();
  check(offTitle === "Off screen — click to go there" && (await ringBox()) === null, "hovering the row of an item out of view rings nothing, and its title says to click to go there", { offTitle, ring: await ringBox() });
  // the rows move as one is undone, so another comes to be under the pointer, of an item out of view too
  const under = () => look(page, () => { const li = document.querySelector("#eh-list > li:hover"); return li && [li.textContent, li.dataset.help]; });
  const [at, ...drawnAgain] = [await under()];
  for (const key of ["Control+z", "Control+Shift+z"]) { await page.keyboard.press(key); await idle(page); drawnAgain.push(await under()); }
  check([at, ...drawnAgain].every((r) => r?.[1] === offTitle) && at[0] !== drawnAgain[0][0] && at[0] === drawnAgain[1][0], "and so does whichever row is under the resting pointer as the list is drawn again", [at, ...drawnAgain]);
  await click(page, "Moved mark m2");
  await until(page, () => { const s = document.querySelector("#scroller"), b = document.querySelector("#base").getBoundingClientRect(), r = s.getBoundingClientRect(); const x = b.left + 60 * st.zoom; return x >= r.left && x <= r.right; });
  check(true, "a click on its row pans to it");
  // a study whose first step is done only by a count of this visit: the draft's model, which carries its run, still has
  // something to update, by what was loaded against what the store holds
  await page.setViewportSize({ width: 1400, height: 900 });
  await unloadedAnalysis(page);
  await page.waitForFunction(() => document.documentElement.dataset.gtLookup === "done" && $("#annotate-local").checkVisibility());
  await page.click("#annotate-local");
  await untilModeled(page, "teststudy");
  const steps = await look(page, () => JSON.parse(JSON.stringify(window.shellForTests.steps)));
  check(steps[1]?.done === false && !(await update(page)).off, "with the study's first step not done in this visit, the draft's model loaded: Update Common Model is on", { update: await update(page), steps });
});

await chapter("yesterday's work", async () => {
  await opened(page, ofYesterday);
  await resumed(page);
  await historyShown(page);
  let rows = await rowsOf(page);
  const fold = rows.find((r) => /Moved 4 marks/.test(r.text));
  check(rows[0].cls.includes("day") && rows[0].text === "Yesterday" && /^\d\d:\d\d–\d\d:\d\d$/.test(fold?.when ?? ""), "a draft from yesterday shows a Yesterday rule, and a fold shows its span of time", { rows, fold });
  await act(panel(page, "tasks"), () => document.querySelector("#fx-add").click());
  await untilModeled(page, "teststudy", (m) => m.marks.length === 3);
  rows = await rowsOf(page);
  check(rows[0].text.startsWith("Added mark") && rows[1].text === "Yesterday", "a sitting today is told from yesterday's by the rule", rows.slice(0, 3));
});

await chapter("a long day's work, drawn by what is in view", async () => {
  // just past the length the window starts drawing only the rows in view at: the current one pinned to the edge of the list
  await opened(page, long);
  await resumed(page);
  await historyShown(page);
  const drawn = () => look(page, () => ({ li: document.querySelectorAll("#eh-list > li").length, here: !!document.querySelector("#eh-list > li.here"), top: document.querySelector("#eh-list").scrollTop }));
  let d = await drawn();
  check(d.li < 200 && d.here, "a draft of 1,100 actions draws fewer than 200 rows, the current one among them", d);
  for (const to of [2000, 5000, 10000]) {
    await act(page, (y) => { document.querySelector("#eh-list").scrollTop = y; }, to);
    await until(page, (y) => Math.abs(document.querySelector("#eh-list").scrollTop - y) < 2, to);
    await until(page, () => document.querySelector("#eh-list > li.here") && document.querySelectorAll("#eh-list > li").length < 200);
    const inView = await look(page, () => { const l = document.querySelector("#eh-list").getBoundingClientRect(), h = document.querySelector("#eh-list > li.here").getBoundingClientRect(); return h.top >= l.top - 1 && h.bottom <= l.bottom + 1; });
    const n = (await drawn()).li;
    check(inView && n < 200, `scrolled to ${to}, the current row stays at the list's edge and fewer than 200 rows are drawn`, { inView, n });
  }
});

await chapter("work whose history does not replay to its model", async () => {
  // the stored model wins, the earlier rows are greyed
  await opened(page, old);
  await resumed(page);
  await historyShown(page);
  check(/Its earlier edits cannot be undone$/.test(await page.textContent("#status")) && !(await page.locator("#status.err").count()),
    "the status says, not as an error, that the edits cannot be undone", await page.textContent("#status"));
  let rows = await rowsOf(page);
  const text = rows.map((r) => r.text);
  check(JSON.stringify((await model(page)).marks) === JSON.stringify([{ id: "m1", x: 1, y: 2 }]) && /^Ground truth/.test(text[0]) && text.includes("Earlier history, not replayable in this version")
    && rows.filter((r) => /dead/.test(r.cls)).length >= 2, "a draft whose log does not replay says so, the stored model wins, its earlier rows are greyed and set aside", { rows });
  const opening = await look(page, () => { const li = [...document.querySelectorAll("#eh-list > li")].find((l) => l.querySelector(".what")?.textContent === "Image opened"); return { cls: li.className, title: li.dataset.help }; });
  check(!/dead/.test(opening.cls) && !opening.title, "the image's opening is not among the rows set aside: it was never history to replay", opening);
  await deviceOf(page).close();
});

await chapter("signed out", async () => {
  page = await open(false);
  const listedBefore = listings(sub.id), askedBefore = askedStore();
  await opened(page);
  check(JSON.stringify(await choices(page)) === ALL && listings(sub.id) === listedBefore && askedStore() === askedBefore, "signed out, the three ways are offered, and the store was asked nothing as the image opened",
    { choices: await choices(page), listed: listings(sub.id) - listedBefore, asked: askedStore() - askedBefore });
  await page.click("#annotate-load");
  await until(panel(page, "tasks"), () => /^Ground truth: 7 pixels/.test(document.querySelector("#fx-result").textContent));
  check(askedStore() === askedBefore + 1 && listings(sub.id) === listedBefore, "its press asks the store once and loads the model, listing nothing", { asked: askedStore() - askedBefore, listed: listings(sub.id) - listedBefore });
  const handed = await look(page, () => Object.keys(window.shellForTests.watched.get().study.truth));
  check(handed.includes("labels") && !handed.includes("history"), "the study is handed the file's model without its history", handed);
  await page.click("#annotate-clear");
  await page.waitForFunction(() => window.shellForTests.page.get("analysis") === "none");
  await scratch(page);
  const line = await look(page, () => ({ upload: !!$("#gt-submit").checkVisibility(), download: $("#analysis-dl").checkVisibility() && !$("#analysis-dl").disabled, title: $("#analysis-dl").dataset.help,
    onHeader: $("#analysis-dl").closest(".sec-head") === $("#analysis-box > .sec-head"), say: $("#left .gt-access").textContent.trim() }));
  line.tools = await panel(page, "tasks").isVisible("#fx-add");
  check(!line.upload && line.download && line.onHeader && line.title === "Download Analysis" && line.tools && /sign in/i.test(line.say),
    "signed out, there is no Upload, Download Analysis is on the box's header, the tools work and a line says to sign in", line);
  const file = await download(page, () => page.click("#analysis-dl"));
  check(/_analysis\.json$/.test(file.name) && (!(await asksWhereToSave(page)) || /_analysis\.json$/.test(filePickerOf(page).saving.offered)),
    "Download Analysis asks where to save, offering the analysis file's name, and saves it there", { file: file.name, saving: filePickerOf(page).saving });
  await deviceOf(page).close();
});

await chapter("the sign-in run out, then signed in without the right to save", async () => {
  w.of(DATA).viewableOnly();
  // the token run out by the page's own record: Drive cannot be asked without a click, so the page asks to sign back in
  // (req/shell/account/sign-in-again) and the line gives no verdict meanwhile; once signed back in, an image from this device
  // annotated, Drive's answer shows
  page = await open(true, { email: OTHER, until: 1 });
  await page.waitForFunction(() => $("#sign-in-again-dlg").open, null, { timeout: LOAD });
  const line = await look(page, () => ({ access: $("#left .gt-access").dataset.access || null, say: $("#left .gt-access").textContent.trim() }));
  check(!line.access && !/ask the study owner/i.test(line.say), "with the token run out, the page asks to sign back in and the line says no verdict", line);
  await page.click("#sign-in-again");
  await page.setInputFiles("#file", image);
  await loaded(page, path.basename(image));
  await scratch(page);
  await page.waitForFunction(() => $("#left .gt-access").dataset.access === "nosave", null, { timeout: LOAD })
    .catch(async () => check(false, "signed back in, Drive's answer shows", await look(page, () => $("#left .gt-access").textContent)));
  const may = async () => look(page, () => ({ upload: $("#gt-submit").checkVisibility(), download: $("#analysis-dl").checkVisibility(), say: $("#left .gt-access").textContent.trim() }));
  const mine = await may();
  check(!mine.upload && mine.download && /ask the study owner/i.test(mine.say), "signed in without the right to upload, there is no Upload, Download Analysis is there and the line says to ask the study owner", mine);
  await opened(page);
  await scratch(page);
  await page.waitForFunction(() => $("#left .gt-access").dataset.access === "nosave");
  const theirs = await may();
  check(!theirs.upload && theirs.download && /ask the study owner/i.test(theirs.say), "and the same on the study's own image", theirs);
  await deviceOf(page).close();
  w.of(DATA).editableAgain();
});

await chapter("a store that does not answer", async () => {
  // the token running out, and the store not answering: the mode and the work stay, Save waits for the next click; the
  // images with no model of before, so that each Save writes the first
  w.removeFile(theModel); w.removeFile(w.driveFiles().find((f) => f.parent === DATA && f.name === modelName(nameOf(second))));
  page = await open(true, { email: OTHER, arranging: (d) => d.dated() });
  const sinceTokens = await clockOf(page);
  await opened(page);
  await scratch(page);
  await panel(page, "tasks").click("#fx-add"); await panel(page, "tasks").click("#fx-add"); await panel(page, "tasks").click("#fx-add");
  const work = (await model(page)).marks.length;
  // the settings the page syncs meanwhile meet the token it was just refused, and the network that went
  await expecting(new RegExp(NETWORK_GONE.source + "|401|settings not (synced|saved)"), async () => {
    await deviceOf(page).googleRefusesTokens();
    await timePasses(page, 2 * 3600 * 1000);
    check(await annotating(page) && (await model(page)).marks.length === work && !(await look(page, () => $("#gt-undo").disabled)),
      "the token run out, annotation mode and the work stay, Undo still counting them", { work, now: (await model(page)).marks.length });
    await deviceOf(page).goesOffline(page);
    await page.waitForFunction(() => document.documentElement.classList.contains("offline"));
    check(await annotating(page) && (await model(page)).marks.length === work, "offline too, annotation mode and the work stay", { work, now: (await model(page)).marks.length });
    await deviceOf(page).backOnline(page);
    await page.waitForFunction(() => !document.documentElement.classList.contains("offline"));
  }, { maybe: true });
  // the store not answering: Save on each of two images waits on the device, a count says how many
  w.driveRefusesWrites();
  const save = async () => {
    await act(page, () => $("#gt-submit").click());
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
    check(/waits on this device/.test(msg) && wrote() === w0, "Save, the store not answering, waits on this device", msg);
    await opened(page, second);
    await scratch(page);
    await panel(page, "tasks").click("#fx-add");
    msg = await save();
    const waiting = await look(page, () => $("#gt-waiting").hidden ? "" : $("#gt-waiting").textContent.trim());
    check(/waits on this device/.test(msg) && /^2 images waiting to upload/.test(waiting), "the second image's Save waits too, and a count says 2 are waiting", { msg, waiting });
  }, { maybe: true });
  // back, and a click: both go. The settings sync the revoked token left behind may meet the page's clock put back first.
  await expecting(/settings not (synced|saved)/, async () => {
    w.driveRefusesWrites(false);
    w.googleHonoursTokens();
    await dateIs(page, sinceTokens);
    await page.click("#tasks-title");
    await until(page, () => $("#gt-waiting").hidden, undefined, { timeout: STEP });
    check(wrote() - w0 === 2, "back online, the next click sends both, and the count goes", { wrote: wrote() - w0 });
  }, { maybe: true });
  await deviceOf(page).close();
});

await chapter("a device that refuses to keep the work", async () => {
  // a write that fails is said, and leaving the page still asks; the page warns of each refusal
  await expecting(/storage refused/, async () => {
    page = await open(true, { email: OTHER, prepare: (ctx) => ctx.addInitScript(() => {
      const real = IDBFactory.prototype.open;
      IDBFactory.prototype.open = function (name, ...rest) { if (name === "gt-drafts") throw new Error("storage refused"); return real.call(this, name, ...rest); };
    }) });
    await openFromDrive(page, image, { in: DATA });
    await page.waitForFunction(() => /^Draft not read/.test($("#status").textContent));
    check(true, "a draft that cannot be looked up is said on the status line", await page.textContent("#status"));
    await scratch(page);
    await moved(page, "m1", 12, 12);
    await idle(page, { timeout: LOAD });
    check(/could not be saved/.test(await page.textContent("#notice")) && await unloadAsks(page), "a draft that cannot be written is said, and leaving the page still asks", await page.textContent("#notice"));
    await deviceOf(page).close();
  });
});

await done(0);
