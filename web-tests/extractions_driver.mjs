// Drives the one store of extractions (req/shell/extractions/save, req/shell/extractions/model, req/shell/extractions/save-safe,
// req/shell/analysis/others-model, req/shell/annotate/choice) in headless Chromium on TestStudy, against the stand-in
// Google of stand_in_drive.mjs serving ROOT: Save writing the image's one model and replacing it, keeping the old revision, the
// files of before left alone; Load Common Model offered once the image has a model, and loading it; a save that finds the model
// moved ahead asking before writing over it, No downloading the person's own and Yes writing exactly the model on screen; someone
// else's model said before editing it; and someone signed out loading the model, its line naming nobody. Exits 1 on a failed
// check, 2 when it cannot run.
//   node web-tests/extractions_driver.mjs ANSWERS STUDIES ROOT IMAGE SECOND
import fs from "node:fs";
import { createHash } from "node:crypto";
import path from "node:path";
import { standIn, openFromDrive, idle, held, unsettled, fromScratch, look, act, download, answersDialog, untilModeled,
  dayAsSaid } from "./world.mjs";
import { personFile } from "./old_extractions.mjs";
import { modelName } from "../web/formats/image_names.js";
import { folderImages, holdImages } from "./folder_index.mjs";
import { lastBy, readHistory, replay, writeHistory } from "../web/models/truth_actions.js";
import { modelText, parseModel } from "../web/models/model_file.js";
import * as fx from "./studies/teststudy/web/model/gt_actions.js";
import { document as modelDocument } from "./studies/teststudy/web/model/gt_actions.js";

const [answers, studies, rootDir, image, second] = process.argv.slice(2);
const { w, ROOT, root, studyFile, open, deviceOf, check, done } = await standIn({ answers, studies, rootDir, rooted: true });
// a root of the earlier layout still holds an Analysis folder: nothing reads it
const leftover = w.of(ROOT).folder("Analysis", { bySite: true }).writableByAnyone();
const ME = "someone@example.com", YAEL = "yael@lab.org";
// the study index says which folder each image is in, which is where its model is saved
// the images are in a data folder of their own, which the study file lists and Drive lets a tagger write, as it does not the root
const DATA = w.of(ROOT).folder("Data").public().id;
w.of(DATA).writableOnlyBy("tester@example.com", ME);
holdImages(w.of(DATA), [image, second]);
studyFile({ folders: [DATA] });
root.indexes(folderImages(w.driveFiles(), DATA));

const shaOf = (file) => createHash("sha256").update(fs.readFileSync(file)).digest("hex");
const subName = (file) => `${path.basename(file).replace(/\.[^.]*$/, "")}__${shaOf(file).slice(0, 8)}`;
const modelOf = (file) => modelName(path.basename(file));
const sub = w.of(leftover.id).folder(subName(image), { bySite: true });
const doc = (who, marks) => JSON.stringify({ created: "2026-11-01T10:00:00Z", tagger: who, image: { name: path.basename(image), sha256: shaOf(image) },
  labels: [{ threshold: 100, count: 7 }], marks: marks.map(([x, y], k) => ({ id: "m" + (k + 1), x, y })), checked: true });
// the user's own extraction of IMAGE, another person's and a batch run's
const mine = sub.holds({ name: await personFile(ME), bytes: Buffer.from(doc(ME, [[20, 20]])) }, { bySite: true });
const yael = sub.holds({ name: await personFile(YAEL), bytes: Buffer.from(doc(YAEL, [[12, 12], [55, 35]])) });
const batch = sub.holds({ name: "run_count__0.1.2.json", bytes: Buffer.from(doc(null, [[30, 30]])) });
const yaelBytes = Buffer.from(yael.bytes);
studyFile({ marks: { [shaOf(image)]: { gt: { file: yael.id, by: YAEL }, official: { file: yael.id, by: YAEL } } } });

const loaded = (page, name) => page.waitForFunction((n) => st.fileName === n && !!window.shellForTests?.page.get("image") && /^Image loaded/.test($("#status").textContent), name);
const opened = async (page, file) => { await openFromDrive(page, file, { in: DATA }); await loaded(page, path.basename(file)); };
// Load Common Model pressed, and the model it loads on view
const loadCommon = async (page) => {
  await page.waitForFunction(() => !!$("#annotate-load").checkVisibility() && $("#annotate-load").dataset.loads === "common" && !$("#annotate-load").disabled);
  await page.click("#annotate-load");
  await page.waitForFunction(() => /^Showing/.test($("#annotate-say").textContent.trim()));
};
// the first upload's write held at Drive: the page counts the whole upload as its work, the steps before the write too
let heldOnce = false;
const saved = async (page) => {
  await act(page, () => $("#gt-submit").click());
  await page.waitForFunction(() => $("#gt-dlg").open && !$("#gt-send").disabled);
  if (!heldOnce) {
    heldOnce = true;
    const write = held();
    w.driveHolds((c) => (c.kind === "write" ? write.hold() : null));
    await unsettled(page).click("#gt-send");
    await write.asked;
    const doing = await look(page, () => shellForTests.work.doing);
    check(doing.includes("analysis upload"), "an upload on its way counts as the page's work, from the press to its end", doing);
    w.driveHolds(null); write.release();
    await idle(page);
  } else await page.click("#gt-send");
  await page.waitForFunction(() => /^Uploaded|not uploaded|^Nothing was uploaded/.test($("#gt-msg").textContent));
  const msg = await page.textContent("#gt-msg");
  await page.click("#gt-close");
  return msg;
};
const bodyOf = (f) => parseModel(f.bytes.toString());

// ---- an image whose store holds only files of before, no model: Load Common Model is not offered; Start New and Save write the
// image's model, the files of before left alone; then the model is offered
let page = await open(true, { email: ME });
await opened(page, image);
await page.waitForFunction(() => document.documentElement.dataset.gtLookup === "done" && !!$("#annotate-load").checkVisibility());
await idle(page);
await check(await look(page, () => $("#annotate-load").dataset.loads === "file" && $("#annotate-load-common").disabled), "with files of before and no model, Load Common Model is not offered: Load opens a file");
// req/shell/extractions/list: the opening asked for the image's model once, by name in the image's own folder, and asked about no other
// folder; Open Image's batched search for its rows' models apart
const asks = w.driveCalls().filter((c) => c.kind === "list" && !c.batched && c.names?.includes(modelOf(image)));
await check(asks.length === 1 && asks[0].parent === DATA && !w.driveCalls().some((c) => c.parent === leftover.id || c.parent === sub.id),
  "an image opening makes one request for its model, a query by name on the image's own folder, and asks nothing of the Analysis folder of before", asks.map((c) => [c.parent, c.names]));
await fromScratch(page, "#run");
await untilModeled(page, "teststudy");
await page.click("#fx-add");
const w0 = w.driveWrites().length;
await check(/^Uploaded/.test(await saved(page)), "Save on it lands");
const model = () => w.driveFiles().find((f) => f.parent === DATA && f.name === modelOf(image));
await check(!!model() && (await lastBy(bodyOf(model()).history)).by === ME,
  "it is written as the image's model", model() && bodyOf(model()));
await check(yael.bytes.equals(yaelBytes) && JSON.stringify(w.driveWrites().slice(w0)) === JSON.stringify([["create", modelOf(image)]]) && batch.bytes.equals(Buffer.from(doc(null, [[30, 30]])))
  && JSON.parse(mine.bytes.toString()).marks.length === 1, "the other's file, the user's own of before and the run's are unchanged, and the model alone was written", w.driveWrites().slice(w0));
await page.click("#annotate-clear");
await page.waitForFunction(() => !!$("#annotate-load").checkVisibility() && $("#annotate-load").dataset.loads === "common");
await check(await look(page, () => !$("#annotate-load .badge").checkVisibility()), "the model is offered now, not locked: a GT or official mark of before locks nothing");
await deviceOf(page).close();

// ---- Save twice on an image of no extraction: one file beside the image, two revisions (req/shell/extractions/layout)
page = await open(true, { email: ME });
await opened(page, second);
await fromScratch(page, "#run");
await untilModeled(page, "teststudy");
const before = w.driveWrites().length;
await check(/^Uploaded/.test(await saved(page)), "Save on an image with no extraction lands");
await page.click("#fx-add");
const marksNow = (await untilModeled(page, "teststudy")).marks.length;
await check(/^Uploaded/.test(await saved(page)), "and again");
const files = w.driveFiles().filter((f) => f.parent === DATA && f.name === modelOf(second));
await check(files.length === 1 && !files[0].folder && !w.driveFiles().some((f) => f.parent === leftover.id && f.name.startsWith(subName(second))), "one file `<stem>_model.json` beside the image, and nothing in the Analysis folder", files.map((f) => f.name));
await check(files[0].revisions.length + 1 === 2 && w.driveKeptForever().includes(files[0].name) && bodyOf(files[0]).marks.length === marksNow,
  "saved twice, it has two revisions, the old one kept, and holds the later", { revisions: files[0].revisions.length + 1 });
await check(JSON.stringify(w.driveWrites().slice(before).map(([how]) => how)) === JSON.stringify(["create", "replace"]), "and Save wrote the file and its replacement, nothing else", w.driveWrites().slice(before));
await deviceOf(page).close();

// ---- the model moves ahead after it is loaded (req/shell/extractions/save-safe): the upload asks before replacing it; No
// writes nothing and downloads the user's analysis, Yes writes the model on screen as it is, nothing of the other's merged in
const theModel = files[0];
page = await open(true, { email: ME });
await opened(page, second);
await loadCommon(page);
await page.click("#edit-mode");
await page.waitForFunction(() => document.documentElement.hasAttribute("data-annotating") && !document.documentElement.hasAttribute("data-held"));
await untilModeled(page, "teststudy", `(m) => m.marks.length === ${marksNow}`);
await page.click("#fx-add");
const onScreen = await untilModeled(page, "teststudy");
// yael, elsewhere, checks the count and saves
const was = bodyOf(theModel), at = new Date().toISOString();
const theirs = [...await readHistory(was.history), { type: "check", on: !was.checked, at, by: YAEL, session: at }];
w.rewriteFile(theModel, await modelText({ ...(modelDocument(replay(fx, theirs).model)), study: was.study, image: was.image, history: await writeHistory(theirs) }));
const yaels = Buffer.from(theModel.bytes), w1 = w.driveWrites().length, revs = theModel.revisions.length;
const askedOver = answersDialog(page, false);
let said;
const got = await download(page, async () => { said = await saved(page); });
await check(askedOver.length === 1 && askedOver[0] === `${YAEL} saved a model of this image on ${dayAsSaid(at)}. Replace it with yours? Theirs stays in Drive's version history.`,
  "the upload finds yael's model there and asks, naming her and the day", askedOver);
await check(said === "Nothing was uploaded. Your analysis was downloaded as a file." && theModel.bytes.equals(yaels) && w.driveWrites().length === w1 && /_analysis\.json$/.test(got.name),
  "No: nothing written over hers, the user's analysis downloaded", { said, writes: w.driveWrites().slice(w1), name: got.name });
await check(JSON.stringify(await untilModeled(page, "teststudy")) === JSON.stringify(onScreen), "and the model on screen is the user's, untouched");
answersDialog(page, true, askedOver);
await check(/^Uploaded/.test(await saved(page)) && askedOver.length === 2, "Yes: it uploads", askedOver);
const over = bodyOf(theModel), overActs = await readHistory(over.history);
await check(JSON.stringify(over.marks.map((m) => [m.id, m.x, m.y])) === JSON.stringify(onScreen.marks.map((m) => [m.id, m.x, m.y])) && over.checked === onScreen.checked && !overActs.some((a) => a.by === YAEL && a.at === at)
  && theModel.revisions.length === revs + 1 && w.driveKeptForever().includes(theModel.name),
  "the file is the model the user saw, nothing of yael's check merged in, and hers kept as a past version", { checked: over.checked, by: overActs.map((a) => a.by ?? null) });
const mergedActs = overActs, merged = over;
await deviceOf(page).close();

// ---- someone else's model (req/shell/analysis/others-model): yael saves last; entering edit mode on it says so once, the user
// may stay in view, and in edit mode the Analysis box's edge is red until the user's own upload
const later = new Date().toISOString(), hers = [...mergedActs, { type: "check", on: false, at: later, by: YAEL, session: later }];
w.rewriteFile(theModel, await modelText({ ...(modelDocument(replay(fx, hers).model)), study: merged.study, image: merged.image, history: await writeHistory(hers) }));
page = await open(true, { email: ME });
await opened(page, second);
await loadCommon(page);
const asked = [];
const answer = (accept) => answersDialog(page, accept, asked);
answer(false);
await page.click("#edit-mode");
await idle(page);
const day = dayAsSaid(later);
await check(asked.length === 1 && asked[0] === `${YAEL} saved this model last, on ${day}. Make sure you are not working over their edits.`
  && !(await look(page, () => document.documentElement.hasAttribute("data-annotating"))), "entering edit mode on yael's model says who saved it last and when; staying, the page stays in view mode", asked);
answer(true);
await page.click("#edit-mode");
await page.waitForFunction(() => document.documentElement.hasAttribute("data-annotating") && !document.documentElement.hasAttribute("data-held"));
await untilModeled(page, "teststudy");
await check(asked.length === 2 && await look(page, () => $("#analysis-box").dataset.edge === "red"), "going on, edit mode is entered, the Analysis box's edge red", await look(page, () => $("#analysis-box").dataset.edge));
await page.click("#fx-add");
await check(/^Uploaded/.test(await saved(page)) && await look(page, () => $("#analysis-box").dataset.edge !== "red"), "once the user uploads, the model is theirs last and the edge is red no more",
  await look(page, () => $("#analysis-box").dataset.edge));
await deviceOf(page).close();

// ---- someone who is not a member, signed out: the common model, locked, loaded at Load Common Model's press, naming nobody
studyFile({ marks: { [shaOf(second)]: { locked: { file: theModel.id, by: "owner@lab.example" } } } });
page = await open(false);
await opened(page, second);
await loadCommon(page);
await check(/locked/i.test(await page.textContent("#annotate-say")) && !(await page.textContent("#annotate-say")).includes("@") && !(await look(page, () => document.body.innerText.includes("yael") || document.body.innerText.includes("owner@"))),
  "signed out, Load Common Model loads the model, its line saying it is locked and naming nobody", await page.textContent("#annotate-say"));
await deviceOf(page).close();
await done(0);
