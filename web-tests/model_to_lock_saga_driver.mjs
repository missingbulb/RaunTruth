// The saga of one image's model, on TestStudy in headless Chromium against the stand-in Google of stand_in_drive.mjs serving
// ROOT and the stand-in worker answering from ANSWERS: the study's owner opens the image, runs the algorithm, fixes the model
// and saves it; a colleague works on it too, meets the owner's lock, saves once it is off, and the owner is asked before
// saving over that; locked again, the colleague, someone signed out and the study's second manager each open it, and the
// second manager unlocks and updates it. Each act is followed by what the page shows and what Drive then holds.
//   node web-tests/model_to_lock_saga_driver.mjs ANSWERS STUDIES ROOT IMAGE
// How it works: two acts reach past a person's: the disabled Update Common Model forced on and pressed, to show that a
// locked model's upload is refused by more than the button, and a lock of before, naming no SHA-256, written to the study
// file behind an open page. A check that fails is told and the story goes on; one the rest stands on ends it.
import { standIn, openFromDrive, pickRecent, untilModeled, googlePickerOf, idle, orMissed, held, unsettled, fromScratch, expecting, check,
  mustHold, look, act, download, answersDialog, dayAsSaid, panel } from "./world.mjs";
import fs from "node:fs";
import path from "node:path";
import { createHash } from "node:crypto";
import { STEP } from "./deadlines.mjs";
import { studyDir } from "./repo_file.mjs";
import { personFile } from "./old_extractions.mjs";
import { folderImages, holdImages } from "./folder_index.mjs";
import { modelName } from "../web/formats/image_names.js";
import { lastBy, readHistory } from "../web/models/truth_actions.js";
import { parseModel } from "../web/models/model_file.js";

const [answers, studies, rootDir, image] = process.argv.slice(2);
const { w, ROOT, studyFile, root, open, deviceOf, dataManagement, done, EMAIL } = await standIn({ answers, studies, rootDir, rooted: true, editHistory: true });
const COLLEAGUE = "someone@example.com", SECOND = "second@example.com", YAEL = "yael@lab.org";
const NAME = path.basename(image), MODEL = modelName(NAME);
const shaOf = (bytes) => createHash("sha256").update(bytes).digest("hex"), sha = shaOf(fs.readFileSync(image));
const chapter = (said) => console.log(`-- ${said}`);

// ---- the study: its images in a data folder the three may write, the root the two managers alone; from its earlier layout, an
// Analysis folder with people's files of the image, and the GT and official marks on one, all of which nothing reads now
const DATA = w.of(ROOT).folder("Data").public().id;
w.of(DATA).writableOnlyBy(EMAIL, COLLEAGUE, SECOND);
w.of(ROOT).writableBy(SECOND);
holdImages(w.of(DATA), [image]);
const leftover = w.of(ROOT).folder("Analysis", { bySite: true }).writableByAnyone();
const sub = w.of(leftover.id).folder(`${NAME.replace(/\.[^.]*$/, "")}__${sha.slice(0, 8)}`, { bySite: true });
const old = async (who) => sub.holds({ name: await personFile(who), bytes: Buffer.from(JSON.stringify({ created: "2026-11-01T10:00:00Z", tagger: who,
  image: { name: NAME, sha256: sha }, labels: [{ threshold: 100, count: 7 }], marks: [{ id: "m1", x: 20, y: 20 }], checked: true })) }, { bySite: true });
const before = [await old(EMAIL), await old(YAEL)], beforeBytes = before.map((f) => Buffer.from(f.bytes));
const OLD_MARKS = { gt: { file: before[1].id, by: YAEL }, official: { file: before[1].id, by: YAEL } };
const summary = w.of(DATA).holds({ name: "RaunTruth-models.json", bytes: Buffer.from("{}") }, { bySite: true });
studyFile({ folders: [DATA], marks: { [sha]: OLD_MARKS } });
root.indexes(folderImages(w.driveFiles(), DATA));
root.filesMadeBy(EMAIL);
const settingsId = root.studyFile().id, indexId = root.study().index_file, imageId = w.driveFiles().find((f) => f.parent === DATA && f.name === NAME).id;

const modelFile = () => w.driveFiles().find((f) => f.parent === DATA && f.name === MODEL);
const savedModel = () => parseModel(modelFile().bytes.toString());
const marks = () => root.study()?.marks?.[sha] ?? {};
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const lockedAs = (by) => ({ locked: { file: modelFile().id, by, sha256: shaOf(modelFile().bytes) } });
const untouched = () => before.every((f, k) => f.bytes.equals(beforeBytes[k])) && !w.driveCalls().some((c) => [c.id, c.parent].some((of) => of === leftover.id || of === sub.id));
const writesFrom = (n) => w.driveWrites().slice(n);

// ---- a person's acts, and what the page shows
const opened = async (page) => {
  await openFromDrive(page, image, { in: DATA });
  await page.waitForFunction((n) => st.fileName === n && !!window.shellForTests?.page.get("image") && document.documentElement.dataset.gtLookup === "done", NAME);
  await idle(page);
};
const loadCommon = async (page) => {
  await page.waitForFunction(() => !!$("#annotate-load").checkVisibility() && $("#annotate-load").dataset.loads === "common" && !$("#annotate-load").disabled);
  await page.click("#annotate-load");
  await page.waitForFunction(() => /^Showing/.test($("#annotate-say").textContent.trim()));
};
const editing = (page) => look(page, () => document.documentElement.hasAttribute("data-annotating"));
// edit mode asked for, the question about someone else's model answered; what was asked
const editMode = async (page, yes = true) => {
  const asked = answersDialog(page, yes);
  await page.click("#edit-mode");
  if (yes) await page.waitForFunction(() => document.documentElement.hasAttribute("data-annotating") && !document.documentElement.hasAttribute("data-held"));
  await idle(page);
  return asked;
};
const addMark = async (page) => { await panel(page, "tasks").click("#fx-add"); await page.waitForFunction(() => !$("#gt-submit").disabled); };
const lock = (page) => look(page, () => { const b = $("#gt-lock"); return { shown: b.checkVisibility(), pressed: b.getAttribute("aria-pressed"), disabled: b.disabled,
  label: b.getAttribute("aria-label"), icon: !!b.querySelector(".lock-icon"), help: $("#gt-lock-help").checkVisibility() }; });
const pressLock = async (page) => { await page.waitForFunction(() => $("#gt-lock").checkVisibility() && !$("#gt-lock").disabled); await page.click("#gt-lock"); await idle(page); };
const update = (page) => look(page, () => ({ disabled: $("#gt-submit").disabled, help: $("#gt-submit").dataset.help ?? "" }));
const badge = (page) => look(page, () => { const b = document.querySelector("#annotate-load .badge"); return b?.checkVisibility() ? !!b.querySelector(".lock-icon") : null; });
const edge = (page) => look(page, () => $("#analysis-box").dataset.edge);
const status = (page) => look(page, () => $("#status").textContent);
// Update Common Model pressed and Upload sent: what its dialog said before and after, and the status line once closed
const upload = async (page, sending = () => page.click("#gt-send")) => {
  await act(page, () => $("#gt-submit").click());
  await page.waitForFunction(() => $("#gt-dlg").open && !$("#gt-send").disabled);
  const goes = await look(page, () => $("#gt-msg").textContent);
  await sending();
  await page.waitForFunction((was) => { const t = $("#gt-msg").textContent; return !!t && t !== "Updating…" && t !== was; }, goes);
  await idle(page);
  const said = await look(page, () => $("#gt-msg").textContent);
  await page.click("#gt-close");
  return { goes, said, status: await status(page) };
};
// the picker's guide, one step: an ordinary small dialog, its step not numbered
const throughGuide = async (page) => {
  await page.waitForFunction(() => $("#guide-dlg").open);
  const g = await look(page, () => ({ width: $("#guide-dlg").getBoundingClientRect().width, steps: $("#guide-steps").children.length,
    marker: getComputedStyle($("#guide-steps li")).listStyleType, pointer: $("#guide-steps .help")?.dataset.help ?? "" }));
  check(g.steps === 1 && g.width <= 460 && g.marker === "none", "the picker's guide, one step, is a small dialog with no number", g);
  check(/Log & usage/.test(g.pointer) && /Drive only/.test(g.pointer), "its step's (?) says where Log & usage lists each file the site saves over", g.pointer);
  await page.click("#guide-go");
};
// the model's icon on the image's row of the Drive dialog, once it reads want
const dialogIcon = async (page, want) => {
  await act(page, () => $("#load-remote").click());
  await page.waitForFunction(() => $("#remote-dlg").open);
  const row = `#remote-list .item[data-id="${imageId}"] .model`;
  await orMissed(page.waitForFunction(([r, s]) => document.querySelector(r)?.dataset.state === s, [row, want], { timeout: STEP }));
  const state = await look(page, (r) => document.querySelector(r)?.dataset.state ?? "", row);
  await page.keyboard.press("Escape");
  return state;
};

// ================
chapter("the owner opens the image, which has no model");
const owner = await open(true);
await opened(owner);
check(await look(owner, () => $("#annotate-load").dataset.loads === "file" && $("#annotate-load-common").disabled),
  "with files of before and no model, Load Common Model is not offered: Load opens a file");
const asks = w.driveCalls().filter((c) => c.kind === "list" && !c.batched && c.names?.includes(MODEL));
check(asks.length === 1 && asks[0].parent === DATA, "the opening makes one request for the image's model, by name in the image's own folder", asks.map((c) => [c.parent, c.names]));
check(!(await lock(owner)).shown, "with no model on the image there is no lock");

chapter("runs the algorithm");
await fromScratch(owner, "#run");
await untilModeled(owner, "teststudy");
const access = await owner.waitForFunction(() => { const e = document.querySelector("#left .gt-access"); return e?.dataset.access && { access: e.dataset.access, text: e.textContent.trim(), room: e.offsetHeight > 0 }; }).then((h) => h.jsonValue());
check(access.access === "write" && !access.text && !access.room && await look(owner, () => !$("#gt-submit").hidden),
  "whoever may write the image's folder may save: Upload is there, and the access line says nothing and takes no room", access);
const task = async () => ({ ...await look(owner, () => ({ open: document.querySelector("#gt-tasks > li.now")?.dataset.task || null, start: !!document.querySelector("#gt-start") })), check: await panel(owner, "tasks").isVisible("#fx-check") });
check(same(await task(), { open: "check", start: false, check: true }), "counted, the study's task is open, with no Start GT tagging", await task());
await owner.click('#gt-counters > [data-task="check"]');
check((await task()).open === "check", "clicking a task's name opens it", await task());
let u = await update(owner);
check(/^Saves your model as the one everyone sees\. Until then it is only on this device\. Tasks left: .*Count checked.*\.$/.test(u.help), "with a task still open, Update Common Model's help says what it does and names it", u);

chapter("saves the model");
await panel(owner, "tasks").click("#fx-add");
let w0 = w.driveWrites().length, c0 = w.driveCalls().length;
const write = held();
let said = await upload(owner, async () => {
  w.driveHolds((c) => (c.kind === "write" ? write.hold() : null));
  await unsettled(owner).click("#gt-send");
  await write.asked;
  const doing = await look(owner, () => shellForTests.work.doing);
  check(doing.includes("analysis upload"), "an upload on its way counts as the page's work", doing);
  w.driveHolds(null); write.release();
});
mustHold(/^Updated/.test(said.said) && !!modelFile(), "the owner's model is saved beside the image, as its `<stem>_model.json`", { said, files: w.driveFiles().map((f) => f.name) });
const id = modelFile().id;
check(said.goes.includes(NAME) && /beside .* in its folder/.test(said.goes) && !/Analysis Files|adding to/.test(said.goes), "before a first upload the dialog says where the model goes and of which image, and names nothing it replaces", said.goes);
check(/^Updated/.test(said.status) && said.status.includes(NAME), "the dialog closed, the status line still says it was updated", said.status);
check(same(writesFrom(w0), [["create", MODEL]]) && untouched(), "the model alone is written, the files of before neither asked for nor changed", writesFrom(w0));
const calls = w.driveCalls().slice(c0), read = (kind, of) => calls.filter((c) => c.kind === kind && (c.id === of || c.parent === of)).length;
check(read("download", settingsId) === 1 && !read("list", ROOT) && !read("download", indexId) && calls.length <= 6,
  "the upload reads the study file afresh once, and neither lists the root nor reads the index", calls.map((c) => [c.kind, c.id ?? c.parent, c.names]));
let doc = savedModel(), last = await lastBy(doc.history);
check(last.by === EMAIL && !Number.isNaN(Date.parse(last.at)) && !("tagger" in doc) && !("created" in doc) && doc.image.sha256 === sha && doc.labels.length === 1,
  "the file's history says who made it and when, the file the image's SHA-256 and the study's marks", { last, doc });
const run = (await readHistory(doc.history)).find((a) => a.type === "run");
const sha256 = (what) => createHash("sha256").update(what).digest("hex");
const code = sha256(`teststudy.py ${sha256(fs.readFileSync(path.join(studyDir(path.resolve(import.meta.dirname, ".."), "teststudy"), "algorithm", "teststudy.py")))}\n`);
check(run?.version?.code === code && run.version.site === await look(owner, () => $("#site-version").title.replace(/^version /, "")), "its run records the site's version and the hash of the study's Python", run?.version);
check((await update(owner)).disabled, "just uploaded, Update Common Model is off: the store has the model in hand");
let l = await lock(owner);
check(same(l, { shown: true, pressed: "false", disabled: false, label: "Lock the model", icon: true, help: true }), "to the owner the lock now shows beside it, open, with its (?): the GT and official marks of before lock nothing", l);

chapter("fixes the model and saves it again");
await addMark(owner);
w0 = w.driveWrites().length;
said = await upload(owner);
check(/^Updated/.test(said.said) && /adding to the one there/.test(said.goes), "before uploading again the dialog says it adds to the model there", said);
check(same(writesFrom(w0), [["replace", MODEL]]) && modelFile().id === id && modelFile().revisions.length === 1 && w.driveKeptForever().includes(MODEL)
  && savedModel().marks.length === (await untilModeled(owner, "teststudy")).marks.length, "saving again replaces the one file, the version before kept, and it holds the later model", { writes: writesFrom(w0), revisions: modelFile().revisions.length });
check(await dialogIcon(owner, "model") === "model", "the Drive dialog shows the image has a model");
await look(owner, () => { $("#image-menu").open = true; });
await orMissed(owner.waitForFunction((r) => document.querySelector(r)?.textContent === "yours: saved", `#recent .recent[data-id="${imageId}"] .gt-tag`, { timeout: STEP }));
check(await look(owner, (r) => document.querySelector(r)?.textContent, `#recent .recent[data-id="${imageId}"] .gt-tag`) === "yours: saved", "and so do the recent images, as the owner's own");
await look(owner, () => { $("#image-menu").open = false; });

chapter("adds an edit, which Edit History tells from the saved ones");
const edits = (await readHistory(savedModel().history)).filter((a) => !["open", "run", "base"].includes(a.type)).length;
await panel(owner, "tasks").click("#fx-add");
await owner.waitForFunction(() => document.querySelector("#eh-list > li .when.local"));
const rows = () => look(owner, () => {
  const paint = (v) => { const p = document.createElement("span"); p.style.color = `var(${v})`; document.body.append(p); const c = getComputedStyle(p).color; p.remove(); return c; };
  const blue = paint("--accent"), orange = paint("--orange");
  return [...document.querySelectorAll("#eh-list > li")].map((li) => {
    const when = li.querySelector(".when"), what = li.querySelector(".what"), colour = when && getComputedStyle(when).color, at = when?.getBoundingClientRect();
    return { cls: [...li.classList], what: what?.textContent.trim(), text: li.textContent, local: !!when?.classList.contains("local"), shared: !!when?.classList.contains("shared"),
      blue: colour === blue, orange: colour === orange, help: when?.dataset.help ?? "", left: !!at && !!what && at.right <= what.getBoundingClientRect().left, x: at?.left,
      lead: li.firstElementChild?.getBoundingClientRect().left, fold: !!li.querySelector(".eh-fold") };
  });
});
let r = await rows();
const group = () => r.find((x) => x.cls.includes("shared")), mine = r.filter((x) => x.local), timed = r.filter((x) => x.x !== undefined);
check(group()?.what === `Common Model · ${edits} edit${edits === 1 ? "" : "s"}` && group().blue && /Go back/.test(group().text), "the Common Model's edits fold into one row, its time blue", r);
check(mine.length === 1 && mine[0].orange && /^Local edit/.test(mine[0].help), "the edit since is orange and called a local edit", mine);
check(["Algorithm ran", "Image opened"].every((what) => r.some((x) => x.what?.startsWith(what) && x.shared && x.blue)), "the run and the image's opening stand under it, blue too", r);
check(timed.length >= 4 && timed.every((x) => x.left && x.x === timed[0].x && x.lead === timed[0].lead) && r.some((x) => x.fold), "every row's time is on its left in one column, the chevron where the others have their dot", timed);
check(await look(owner, () => { const what = document.querySelector("#eh-list > li.shared .what"), n = what?.querySelector(".count");
  return !!n && /edits?$/.test(n.textContent) && !what.firstChild.textContent.includes("edit") && getComputedStyle(n).color !== getComputedStyle(what).color && !document.querySelector("#eh-clear"); }),
  "its count of edits is greyed, not its name, and there is no Clear all history");
await owner.click("#eh-list > li.shared .eh-fold");
r = await rows();
const members = r.filter((x) => x.cls.includes("member")), column = r.find((x) => !x.cls.includes("member") && x.x !== undefined)?.x ?? NaN;
check(members.length === edits && members.every((x) => x.blue && /^In the Common Model/.test(x.help) && x.x > column && x.x <= column + 16), "unfolded, each of its edits shows, blue and indented a little", { column, members });
await owner.click("#eh-list > li.shared .eh-fold");
await owner.click("#eh-list > li.shared .what");
r = await rows();
check(r.some((x) => x.local && x.cls.includes("undone")) && group()?.cls.includes("here") && await look(owner, () => !$("#gt-redo").disabled && $("#gt-submit").disabled),
  "a click on its row goes back to it: the local edit is struck and can be redone, and there is nothing to upload", r);

chapter("a colleague opens the image and works on the owner's model");
// keepSettings: the owner's page is open still, and its settings stay where it saved them
const colleague = await open(true, { email: COLLEAGUE, name: "Someone", keepSettings: true });
await opened(colleague);
check(await badge(colleague) === null, "the model not locked, Load Common Model carries no badge, whatever the marks of before", await badge(colleague));
await loadCommon(colleague);
const day = dayAsSaid((await lastBy(savedModel().history)).at);
let asked = await editMode(colleague, false);
check(same(asked, [`${EMAIL} saved this model last, on ${day}. Make sure you are not working over their edits.`]) && !(await editing(colleague)),
  "entering edit mode says who saved the model last and when; staying, the page stays in view mode", asked);
asked = await editMode(colleague);
check(asked.length === 1 && await edge(colleague) === "red" && !(await lock(colleague)).shown, "going on, edit mode is entered, the Analysis box's edge red, and there is no lock to see", { asked, edge: await edge(colleague), lock: await lock(colleague) });
await addMark(colleague);

chapter("the owner locks the model, an edit still to send");
await owner.click("#gt-redo");
await owner.waitForFunction(() => !$("#gt-submit").disabled);
w0 = w.driveWrites().length;
await pressLock(owner);
l = await lock(owner);
check(l.pressed === "true" && !l.disabled && l.label === "Unlock the model", "pressed, the lock closes and offers to unlock", l);
check(same(marks(), lockedAs(EMAIL)) && writesFrom(w0).length === 1, "the study file names the model, who locked it and the model's SHA-256, the marks of before gone, in one write", { marks: marks(), writes: writesFrom(w0) });
u = await update(owner);
check(u.disabled && /locked by the study's owner/.test(u.help), "locked, Update Common Model is disabled, its tooltip saying why", u);
await act(owner, () => { const b = $("#gt-submit"); b.disabled = false; b.click(); });
await idle(owner);
check(await look(owner, () => !$("#gt-dlg").open) && await status(owner) === "Not uploaded: the study owner locked this model", "forced on and pressed, it opens no upload, the status line saying why", await status(owner));
await look(owner, () => { window.shellForTests.tasks.stepped?.(); });

chapter("the colleague, their page opened before the lock, cannot save");
const REFUSED = "The model is locked by the study's owner, so nothing was uploaded.";
const refusal = async (what) => {
  const n = w.driveWrites().length, bytes = Buffer.from(modelFile().bytes);
  said = await upload(colleague);
  check(said.said === REFUSED && w.driveWrites().length === n && modelFile().bytes.equals(bytes), what, { said, writes: writesFrom(n) });
};
await refusal("a page that read the study file before the lock uploads nothing over the locked model, saying it is locked");

chapter("the owner unlocks it, and the colleague saves");
await pressLock(owner);
l = await lock(owner);
check(l.pressed === "false" && same(marks(), {}) && !(await update(owner)).disabled, "pressed again, the lock opens, its mark gone, and Update Common Model is on for the edit", { l, marks: marks() });
await expecting(/status of 403/, async () => {
  const picker = googlePickerOf(colleague);
  picker.picks();
  said = await upload(colleague, async () => { await colleague.click("#gt-send"); await throughGuide(colleague); });
  check(same(picker.shown.map((s) => [s.ids, s.email]), [[[id], COLLEAGUE]]), "a model the owner's page made: Google's picker opens on it alone, for the colleague", picker.shown);
});
last = await lastBy(savedModel().history);
mustHold(/^Updated/.test(said.said) && last.by === COLLEAGUE && modelFile().id === id, "picked, the colleague's model is saved in the same file", { said, last });
check(await edge(colleague) !== "red", "theirs last now, the box's edge is red no more", await edge(colleague));

chapter("the owner is asked before saving over it");
const theirs = Buffer.from(modelFile().bytes), mineNow = await untilModeled(owner, "teststudy"), over = [], versions = modelFile().revisions.length;
w0 = w.driveWrites().length;
answersDialog(owner, false, over);
const got = await orMissed(download(owner, async () => { said = await upload(owner); }));
check(same(over, [`${COLLEAGUE} saved a model of this image on ${dayAsSaid(last.at)}. Replace it with yours? Theirs stays in Drive's version history.`]), "the upload finds the colleague's model there and asks, naming them and the day", over);
check(said.said === "The common model was not updated. Your analysis was downloaded as a file." && modelFile().bytes.equals(theirs) && w.driveWrites().length === w0 && /_analysis\.json$/.test(got?.name),
  "No: nothing is written over theirs, the owner's analysis downloaded", { said, writes: writesFrom(w0), name: got?.name });
check(same(await untilModeled(owner, "teststudy"), mineNow), "and the model on screen is the owner's, untouched");
answersDialog(owner, true, over);
said = await upload(owner);
doc = savedModel();
const at = (m) => m.marks.map((k) => [k.id, k.x, k.y]);
check(/^Updated/.test(said.said) && over.length === 2 && same(at(doc), at(mineNow)) && doc.checked === mineNow.checked && !(await readHistory(doc.history)).some((a) => a.by === COLLEAGUE),
  "Yes: the file is the model the owner saw, nothing of the colleague's merged in", { said, marks: at(doc) });
check(modelFile().revisions.length === versions + 1 && modelFile().revisions.length === 3, "and the colleague's is kept as a past version", modelFile().revisions.length);

chapter("a lock of before, naming no SHA-256, holds too");
await addMark(colleague);
studyFile({ marks: { [sha]: { locked: { file: id, by: EMAIL } } } });
await refusal("a lock with no SHA-256, set behind an open page, refuses its upload as well");
studyFile({ marks: {} });

chapter("the owner locks it for good");
await pressLock(owner);
mustHold(marks().locked?.file === id, "the owner locks the model", marks());
check(await dialogIcon(owner, "locked") === "locked", "the Drive dialog shows it locked");
check(!w.driveCalls().some((c) => c.id === summary.id) && summary.bytes.toString() === "{}", "no save read or wrote the folder's model summary, which only Study Setup writes");
await dataManagement(owner);
await owner.waitForSelector("#setup-rail [data-folder]");
await owner.click(`#setup-rail [data-folder="${DATA}"]`);
const cell = `#images-rows .img-row[data-id="${imageId}"]`;
await owner.waitForSelector(cell);
await orMissed(owner.waitForFunction(() => document.querySelector('#images-chips button[data-chip="locked"] .n')?.textContent === "1", null, { timeout: STEP }));
check(await look(owner, (c) => document.querySelector('#images-chips button[data-chip="locked"] .n')?.textContent === "1" && !!document.querySelector(c + " .model[data-state=locked]"), cell),
  "Study Setup counts one image with a locked model, and shows the lock on it");
check(await look(owner, (c) => !document.querySelector("#gt-setup, #gt-box, #setup-dlg, .mark-gt, " + c + " .review-gt") && !/Analysis Files/.test(document.body.textContent), cell),
  "and offers no Set up Analysis Files, no Needs GT and no review, though the root still holds an Analysis folder of before");
await deviceOf(owner).close();

chapter("the colleague opens it again, locked");
await colleague.click("#annotate-clear");
await colleague.waitForFunction(() => $("#annotate-load").checkVisibility() && $("#annotate-load").dataset.loads === "common" && document.documentElement.dataset.gtLookup === "done");
await idle(colleague);
await opened(colleague);
check(await badge(colleague) === true, "Load Common Model carries the lock", await badge(colleague));
await loadCommon(colleague);
await editMode(colleague);
l = await lock(colleague); u = await update(colleague);
check(l.shown && l.disabled && l.pressed === "true" && u.disabled && /locked by the study's owner/.test(u.help), "in edit mode they see the lock, closed and disabled, and Update Common Model disabled, saying why", { l, u });
await pickRecent(colleague, null);
await orMissed(colleague.waitForSelector('#recent .gt-tag[data-state="locked"] .lock-icon', { state: "attached", timeout: STEP }));
await idle(colleague);
const recent = await look(colleague, () => ({ colour: getComputedStyle(document.querySelector('#recent .gt-tag[data-state="locked"] .lock-icon')).color, kept: JSON.parse(localStorage.getItem("rauntruth-recent-tags") || "{}") }));
check(["rgb(245, 196, 0)", "rgb(184, 134, 11)"].includes(recent.colour) && Object.values(recent.kept.teststudy || {}).some((g) => g?.locked), "the recents show the lock in gold, and the device keeps it", recent);
await deviceOf(colleague).close();

chapter("someone signed out looks at it");
const visitor = await open(false, { keepSettings: true }), downloads = [];
visitor.on("request", (q) => { const a = new URL(q.url()); if (a.searchParams.get("alt") === "media") downloads.push(decodeURIComponent(a.pathname.split("/").pop())); });
await opened(visitor);
const modelReads = () => downloads.filter((d) => ![imageId, settingsId, indexId].includes(d));
check(!modelReads().length && await look(visitor, () => $("#processing-box").hidden), "before Load Common Model is pressed nothing of the model is downloaded, and Run algorithm is not shown", downloads);
await loadCommon(visitor);
await visitor.waitForFunction(() => window.shellForTests.page.get("analysis") === "view");
await idle(visitor);
check(same(modelReads(), [id]), "its press reads the model alone", downloads);
const line = await look(visitor, () => $("#annotate-say").textContent), shown = await look(visitor, () => document.body.innerText);
check(/locked/.test(line) && /pixels counted/.test(line) && ![EMAIL, COLLEAGUE, "@"].some((who) => line.includes(who)) && ![EMAIL, COLLEAGUE].some((who) => shown.includes(who)), "its line says the model is locked, with the study's counts, and the page names nobody", line);
check(await look(visitor, () => $("#processing-box").hidden && !$("#image-view").hidden && (!document.querySelector("#busy") || $("#busy").hidden)) && /^Ground truth: \d+ pixels/.test(await panel(visitor, "tasks").textContent("#fx-result")), "the study shows the final result with the image in view, and nothing to run");
await deviceOf(visitor).close();

chapter("the second manager unlocks and updates what the first's page made");
const second = await open(true, { email: SECOND, name: "Second", keepSettings: true });
await opened(second);
await loadCommon(second);
await editMode(second);
const picker = googlePickerOf(second), studyIds = w.driveFiles().filter((g) => g.parent === ROOT && !g.folder).map((g) => g.id).sort();
const guidedLock = async () => {
  await second.waitForFunction(() => $("#gt-lock").checkVisibility() && !$("#gt-lock").disabled);
  await second.click("#gt-lock");
  await throughGuide(second);
  await idle(second);
};
await expecting(/status of 403/, async () => {
  picker.closes();
  await guidedLock();
  check(same(marks(), lockedAs(EMAIL)) && /not selected/.test(await status(second)), "the picker closed, the lock stays, the status saying the file was not picked", { marks: marks(), status: await status(second) });
  check(same(picker.shown.map((s) => [[...s.ids].sort(), s.email]), [[studyIds, SECOND]]), "the picker showed the study's two files together, to the second manager", { shown: picker.shown, studyIds });
  picker.picks();
  await guidedLock();
  check(same(marks(), {}) && !/not changed/.test(await status(second)), "picked, the second manager unlocks the model the first locked", { marks: marks(), status: await status(second) });
  await pressLock(second);
  check(same(marks(), lockedAs(SECOND)) && picker.shown.length === 2, "and locks it again with no picker", { marks: marks(), shown: picker.shown.length });
  await pressLock(second);
  await addMark(second);
  const was = Buffer.from(modelFile().bytes);
  said = await upload(second, async () => { await second.click("#gt-send"); await throughGuide(second); });
  check(/^Updated/.test(said.said) && modelFile().id === id && !modelFile().bytes.equals(was) && (await lastBy(savedModel().history)).by === SECOND, "and updates the model the first's page made", said);
  check(picker.shown.length === 3 && same(picker.shown.at(-1).ids, [id]), "the picker showing the model alone", picker.shown.at(-1));
});
await deviceOf(second).close();

check(w.driveFiles().filter((f) => f.name === MODEL).length === 1 && untouched(), "through it all the image has one model, and the files of before are as they were", w.driveFiles().map((f) => f.name));
await done(0);
