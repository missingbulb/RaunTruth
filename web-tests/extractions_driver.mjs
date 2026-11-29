// Drives the one store of extractions (req/shell/extractions/save, req/shell/extractions/list, req/shell/extractions/outsiders,
// req/shell/extractions/model, req/shell/extractions/save-safe, req/shell/analysis/others-model) in headless Chromium on the fixture study, against the stand-in
// Google of stand_in_drive.mjs serving ROOT: Save writing the image's one model and replacing it, keeping the old revision; the
// list of an image's extractions, mine then marked then others folded, and once the image has a model, it then the earlier
// files folded; Edit this annotation saving the model with its base, the other's file left alone; a save that finds the model
// moved ahead writing nothing, replaying this session's edits on the newer model and landing once uploaded again; and someone
// not a member listed the marked alone, with no name. Exits 1 on a failed check, 2 when it cannot run.
//   node web-tests/extractions_driver.mjs ANSWERS STUDIES ROOT IMAGE SECOND
import fs from "node:fs";
import { createHash } from "node:crypto";
import path from "node:path";
import { standIn } from "./stand_in_drive.mjs";
import { openFromDrive } from "./drive_open.mjs";
import { until, idle } from "./page_until.mjs";
import { held } from "./held.mjs";
import { unsettled } from "./page_acts.mjs";
import { fromScratch } from "./annotating.mjs";
import { personFile } from "../web/truth_folders.js";
import * as ta from "../web/truth_actions.js";
import * as fx from "../studies/fixture/web/gt_actions.js";

const [answers, studies, rootDir, image, second] = process.argv.slice(2);
const { w, drive, GT, studyFile, writes, keptForever, open, check, done } = await standIn({ answers, studies, rootDir, rooted: true });
const ME = "someone@example.com", YAEL = "yael@lab.org";

const shaOf = (file) => createHash("sha256").update(fs.readFileSync(file)).digest("hex");
const subName = (file) => `${path.basename(file).replace(/\.[^.]*$/, "")}__${shaOf(file).slice(0, 8)}`;
const sub = w.of(GT.extractions).folder(subName(image), { bySite: true });
const doc = (who, marks) => JSON.stringify({ created: "2026-11-01T10:00:00Z", tagger: who, image: { name: path.basename(image), sha256: shaOf(image) },
  labels: [{ threshold: 100, count: 7 }], marks: marks.map(([x, y], k) => ({ id: "m" + (k + 1), x, y })), checked: true });
// the user's own extraction of IMAGE, another person's and a batch run's
const mine = sub.holds({ name: await personFile(ME), bytes: Buffer.from(doc(ME, [[20, 20]])) }, { bySite: true });
const yael = sub.holds({ name: await personFile(YAEL), bytes: Buffer.from(doc(YAEL, [[12, 12], [55, 35]])) });
const batch = sub.holds({ name: "run_count__0.1.2.json", bytes: Buffer.from(doc(null, [[30, 30]])) });
const yaelBytes = Buffer.from(yael.bytes);
studyFile({ marks: { [shaOf(image)]: { gt: { file: yael.id, by: YAEL } } } });

const loaded = (page, name) => page.waitForFunction((n) => st.fileName === n && !!window.shellForTests?.page.get("image") && /^Image loaded/.test($("#status").textContent), name);
const opened = async (page, file) => { await openFromDrive(page, file); await loaded(page, path.basename(file)); };
const rows = (page) => page.evaluate(() => [...document.querySelectorAll("#annotate-list > button[data-key], #annotate-list > details > summary")].map((e) => e.textContent.replace(/\d{1,2}\/\d{1,2}\/\d{4}.*$/, "").trim()));
// the first upload's write held at Drive: the page counts the whole upload as its work, the steps before the write too
let heldOnce = false;
const saved = async (page) => {
  await page.evaluate(() => $("#gt-submit").click());
  await page.waitForFunction(() => $("#gt-dlg").open && !$("#gt-send").disabled);
  if (!heldOnce) {
    heldOnce = true;
    const write = held();
    drive.hold = (c) => (c.kind === "write" ? write.hold() : null);
    await unsettled(page).click("#gt-send");
    await write.asked;
    const doing = await page.evaluate(() => shellForTests.work.doing);
    check(doing.includes("analysis upload"), "an upload on its way counts as the page's work, from the press to its end", doing);
    drive.hold = () => null; write.release();
    await idle(page);
  } else await page.click("#gt-send");
  await page.waitForFunction(() => /^Uploaded|not uploaded|^Someone saved/.test($("#gt-msg").textContent));
  const msg = await page.textContent("#gt-msg");
  await page.click("#gt-close");
  return msg;
};
const bodyOf = (f) => JSON.parse(f.bytes.toString());

// ---- a member: the list is mine, then the marked, then the others folded, each labelled
let page = await open(true, { email: ME });
await opened(page, image);
await page.waitForFunction(() => !$("#annotate-load").disabled);
await page.click("#annotate-load");
await check(await page.evaluate(() => document.querySelectorAll("#annotate-list button[data-key]").length === 3) && JSON.stringify(await rows(page)) === JSON.stringify(["Yours", "by hand · GT", "Others (1)"]),
  "the list holds mine, then the marked by how it was made and its mark, naming no one, then the others folded", await rows(page));
await page.click("#annotate-list .others summary");
const run = await page.evaluate(() => document.querySelector("#annotate-list .others button[data-key]").textContent);
await check(/^count 0\.1\.2/.test(run), "a batch run is named by its algorithm and version", run);

// Edit this annotation on the other's: the next Save writes the user's own, recording its base, and the other's file is left alone
await page.click(`#annotate-list button[data-key="${yael.id}"]`);
await page.click("#load-go");
await check(/^Showing/.test((await page.textContent("#annotate-say")).trim()), "the other's annotation is shown");
await page.click("#edit-mode");
await page.waitForFunction(() => document.documentElement.hasAttribute("data-annotating") && !document.documentElement.hasAttribute("data-held") && document.querySelector("#busy").hidden && window.fixture?.model()?.marks.length === 2);
await check(await page.evaluate(() => document.documentElement.hasAttribute("data-annotating") && window.fixture?.model()?.marks.length === 2 && document.querySelector("#busy").hidden), "Enter Edit Mode enters annotation mode on its two marks");
await page.click("#fx-add");
const w0 = writes.length;
await check(/^Uploaded/.test(await saved(page)), "Save after Edit this annotation lands");
const model = () => drive.files.find((f) => f.parent === GT.extractions && f.name === `${subName(image)}.json`);
await check(!!model() && bodyOf(model()).base === yael.id && bodyOf(model()).tagger === ME && bodyOf(model()).marks.length === 3,
  "the edited one is written as the image's model, recording the other's file as its base", model() && bodyOf(model()));
await check(Buffer.compare(yael.bytes, yaelBytes) === 0 && JSON.stringify(writes.slice(w0)) === JSON.stringify([["create", `${subName(image)}.json`]]) && Buffer.compare(batch.bytes, Buffer.from(doc(null, [[30, 30]]))) === 0
  && bodyOf(mine).marks.length === 1, "the other's file, the user's own of before and the run's are unchanged, and the model alone was written", writes.slice(w0));
await page.click("#annotate-clear");
await page.waitForFunction(() => !$("#annotate-load").hidden && !$("#annotate-load").disabled);
await page.click("#annotate-load");
await page.waitForFunction(() => document.querySelectorAll("#annotate-list button[data-key]").length > 0);
await check(JSON.stringify(await rows(page)) === JSON.stringify(["Model", "Earlier files (3)"]), "the list now leads with the model, the files of before folded as earlier ones", await rows(page));
await page.click("#load-cancel");
await page.context().close();

// ---- Save twice on an image of no extraction: one file in the extractions folder, two revisions (req/shell/extractions/layout)
page = await open(true, { email: ME });
await opened(page, second);
await fromScratch(page, "#run");
await until(page, () => !!window.fixture.model());
const before = writes.length;
await check(/^Uploaded/.test(await saved(page)), "Save on an image with no extraction lands");
await page.click("#fx-add");
const marksNow = await page.evaluate(() => window.fixture.model().marks.length);
await check(/^Uploaded/.test(await saved(page)), "and again");
const files = drive.files.filter((f) => f.parent === GT.extractions && f.name.startsWith(subName(second)));
await check(files.length === 1 && files[0].name === `${subName(second)}.json` && !files[0].folder, "one file `<stem>__<sha8>.json` in the extractions folder, and no subfolder", files.map((f) => f.name));
await check(files[0].revisions.length + 1 === 2 && keptForever.includes(files[0].name) && bodyOf(files[0]).marks.length === marksNow,
  "saved twice, it has two revisions, the old one kept, and holds the later", { revisions: files[0].revisions.length + 1 });
await check(JSON.stringify(writes.slice(before).map(([w]) => w)) === JSON.stringify(["create", "replace"]), "and Save wrote the file and its replacement, nothing else", writes.slice(before));
await page.context().close();

// ---- the model moves ahead after it is loaded: the save writes nothing, replays this session's edits on the newer model, and
// lands once uploaded again
const theModel = files[0];
page = await open(true, { email: ME });
await opened(page, second);
await page.waitForFunction(() => !$("#annotate-load").disabled);
await page.click("#annotate-load");
await page.waitForFunction((id) => !!document.querySelector(`#annotate-list button[data-key="${id}"]`), theModel.id);
await page.click(`#annotate-list button[data-key="${theModel.id}"]`);
await page.click("#load-go");
await page.waitForFunction(() => /^Showing/.test($("#annotate-say").textContent.trim()));
await page.click("#edit-mode");
await page.waitForFunction((n) => document.documentElement.hasAttribute("data-annotating") && !document.documentElement.hasAttribute("data-held") && window.fixture?.model()?.marks.length === n, marksNow);
await page.click("#fx-add");
// yael, elsewhere, checks the count and saves
const was = bodyOf(theModel), at = new Date().toISOString();
const theirs = [...await ta.readHistory(was.history), { type: "check", on: true, at, by: YAEL, session: at }];
const yaelsModel = ta.replay(fx, theirs).model;
w.rewriteFile(theModel, JSON.stringify({ ...fx.document(yaelsModel), created: at, tagger: YAEL, image: was.image, history: { ...await ta.writeHistory(theirs), replay: "verified" } }));
const yaels = Buffer.from(theModel.bytes), w1 = writes.length;
const said = await saved(page);
await check(/^Someone saved this model after you loaded it/.test(said) && /your 1 edit replayed on it/.test(said) && Buffer.compare(theModel.bytes, yaels) === 0 && writes.length === w1,
  "the upload finds the model moved ahead: it writes nothing over it and says the user's edit was replayed on it", { said, writes: writes.slice(w1) });
await check(await page.evaluate((n) => window.fixture.model().checked === true && window.fixture.model().marks.length === n + 1, marksNow),
  "the page now holds yael's check, and the user's added mark on it");
await check(/^Uploaded/.test(await saved(page)), "uploaded again, it lands");
const merged = bodyOf(theModel), mergedActs = await ta.readHistory(merged.history);
await check(merged.checked === true && merged.marks.length === marksNow + 1 && mergedActs.some((a) => a.by === YAEL) && mergedActs.at(-1).by === ME,
  "the model holds both: yael's session, then the user's", { checked: merged.checked, marks: merged.marks.length, by: mergedActs.map((a) => a.by ?? null) });
await page.context().close();

// ---- someone else's model (req/shell/analysis/others-model): yael saves last; entering edit mode on it says so once, the user
// may stay in view, and in edit mode the Analysis box's edge is red until the user's own upload
const later = new Date().toISOString(), hers = [...mergedActs, { type: "check", on: false, at: later, by: YAEL, session: later }];
w.rewriteFile(theModel, JSON.stringify({ ...fx.document(ta.replay(fx, hers).model), created: later, tagger: YAEL, image: merged.image, history: { ...await ta.writeHistory(hers), replay: "verified" } }));
page = await open(true, { email: ME });
await opened(page, second);
await page.waitForFunction(() => !$("#annotate-load").disabled);
await page.click("#annotate-load");
await page.waitForFunction((id) => !!document.querySelector(`#annotate-list button[data-key="${id}"]`), theModel.id);
await page.click(`#annotate-list button[data-key="${theModel.id}"]`);
await page.click("#load-go");
await page.waitForFunction(() => /^Showing/.test($("#annotate-say").textContent.trim()));
const asked = [];
const answer = (accept) => page.once("dialog", (d) => { asked.push(d.message()); return accept ? d.accept() : d.dismiss(); });
answer(false);
await page.click("#edit-mode");
await idle(page);
const day = new Date(later).toLocaleDateString("en-US");
await check(asked.length === 1 && asked[0] === `${YAEL} saved this model last, on ${day}. Make sure you are not working over their edits.`
  && !(await page.evaluate(() => document.documentElement.hasAttribute("data-annotating"))), "entering edit mode on yael's model says who saved it last and when; staying, the page stays in view mode", asked);
answer(true);
await page.click("#edit-mode");
await page.waitForFunction(() => document.documentElement.hasAttribute("data-annotating") && !document.documentElement.hasAttribute("data-held") && !!window.fixture?.model());
await check(asked.length === 2 && await page.evaluate(() => $("#analysis-box").dataset.edge === "red"), "going on, edit mode is entered, the Analysis box's edge red", await page.evaluate(() => $("#analysis-box").dataset.edge));
await page.click("#fx-add");
await check(/^Uploaded/.test(await saved(page)) && await page.evaluate(() => $("#analysis-box").dataset.edge !== "red"), "once the user uploads, the model is theirs last and the edge is red no more",
  await page.evaluate(() => $("#analysis-box").dataset.edge));
await page.context().close();

// ---- someone who is not a member, signed out: the marked extractions alone, by hand or by version, with no name
studyFile({ marks: { [shaOf(image)]: { gt: { file: yael.id, by: YAEL }, official: { file: batch.id, by: null } } } });
page = await open(false);
await opened(page, image);
await page.click("#annotate-load");
const outsider = await page.evaluate(() => [...document.querySelectorAll("#annotate-list button[data-key]")].map((b) => b.textContent));
await check(outsider.length === 3 && outsider.every((t) => !t.includes("@")) && JSON.stringify(await rows(page)) === JSON.stringify(["Model", "Earlier files (2)"]),
  "signed out, the list holds the model, then two earlier rows folded, the GT and the official one, none with an @, and nobody's unmarked file", outsider);
await check(/^by hand · GT/.test(outsider[1]) && /^count 0\.1\.2 · official/.test(outsider[2]), "labelled by hand or by algorithm version, with the mark", outsider);
await page.click("#annotate-list .others summary");
await page.click(`#annotate-list button[data-key="${yael.id}"]`);
await page.click("#load-go");
await check(/^Showing/.test((await page.textContent("#annotate-say")).trim()) && !(await page.textContent("#annotate-say")).includes("@") && !(await page.evaluate(() => document.body.innerText.includes("yael"))), "its line names nobody", await page.textContent("#annotate-say"));
await page.context().close();
await done(0);
