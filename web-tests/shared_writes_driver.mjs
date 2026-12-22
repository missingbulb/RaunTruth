// Drives req/shell/data/drive-access in headless Chromium on TestStudy, against the stand-in Google of stand_in_drive.mjs
// serving ROOT and the stand-in worker answering from ANSWERS: two managers of one study, each writing what the other's page
// made, on the per-file permission. The first saves an image's model and locks it; the study file is the first's page's own.
// The second, whom Drive's sharing lets write the root and the data folder as well, unlocks the model and updates it: each
// refused save opens Google's picker, after its guide, on exactly the files it writes; closed, nothing is saved; picked, the
// save goes through and the file is not asked for again. So too for the image's areas file (req/shell/data/areas-file), which
// the first's page made: the picker shows that one file. Exits 1 on a failed check, 2 when it cannot run.
//   node web-tests/shared_writes_driver.mjs ANSWERS STUDIES ROOT IMAGE
import fs from "node:fs";
import path from "node:path";
import { createHash } from "node:crypto";
import { standIn } from "./stand_in_drive.mjs";
import { openFromDrive, unfold } from "./drive_open.mjs";
import { until, idle } from "./page_until.mjs";
import { fromScratch } from "./annotating.mjs";
import { modelName, areasName } from "../web/formats/image_names.js";
import { folderImages, holdImages } from "./folder_index.mjs";
import { googlePicker } from "./fakes/google_picker.mjs";
import { expecting } from "./harness.mjs";

const [answers, studies, rootDir, image] = process.argv.slice(2);
const { w, drive, ROOT, studyFile, root, open, check, done, EMAIL } = await standIn({ answers, studies, rootDir });
const OTHER = "second@example.com";
const DATA = w.of(ROOT).folder("Data").public().id;
w.of(DATA).writableOnlyBy(EMAIL, OTHER);
drive.writableBy(ROOT, OTHER);
holdImages(w.of(DATA), [image]);
studyFile({ folders: [DATA] });
root.indexes(folderImages(drive.files, DATA));
// the study's files, as the first manager's page made them
root.filesMadeBy(EMAIL);
const sha = createHash("sha256").update(fs.readFileSync(image)).digest("hex");
const modelOf = () => drive.files.find((f) => f.parent === DATA && f.name === modelName(path.basename(image)));
const marks = () => root.study()?.marks?.[sha] ?? {};
// the image's areas file as it holds them now
const areasOf = () => JSON.parse(drive.files.find((f) => f.parent === DATA && f.name === areasName(path.basename(image))).bytes.toString());
// a lasso around the image's part from (x0, y0) to (x1, y1), in its pixels
async function lasso(page, x0, y0, x1, y1) {
  const pts = await page.evaluate(([x0, y0, x1, y1]) => {
    const r = $("#base").getBoundingClientRect(), at = (x, y) => [r.left + x * st.zoom, r.top + y * st.zoom];
    return [at(x0, y0), at(x1, y0), at(x1, y1), at(x0, y1)];
  }, [x0, y0, x1, y1]);
  await page.mouse.move(...pts[0]); await page.mouse.down();
  for (const p of [...pts.slice(1), pts[0]]) await page.mouse.move(...p, { steps: 6 });
  await page.mouse.up();
}

const opened = async (page) => {
  await openFromDrive(page, image, { in: DATA });
  await page.waitForFunction((n) => st.fileName === n && !!window.shellForTests?.page.get("image") && document.documentElement.dataset.gtLookup === "done", path.basename(image));
  await idle(page);
};
// a guide of one step reads as an ordinary dialog: no wider than the page's small dialogs (460px), its step not numbered
const throughGuide = async (page) => {
  await page.waitForFunction(() => $("#guide-dlg").open);
  const look = await page.evaluate(() => ({ width: $("#guide-dlg").getBoundingClientRect().width,
    steps: $("#guide-steps").children.length, marker: getComputedStyle($("#guide-steps li")).listStyleType }));
  await check(look.steps === 1 && look.width <= 460 && look.marker === "none", "the picker's guide, one step, is a small dialog with no number", look);
  const pointer = await page.evaluate(() => $("#guide-steps .help")?.dataset.help ?? "");
  await check(/Log & usage/.test(pointer) && /Drive only/.test(pointer), "its step's (?) says where Log & usage lists each file the site saves over (req/shell/report/drive-log)", pointer);
  await page.click("#guide-go");
};
const upload = async (page, guided = false) => {
  await page.evaluate(() => $("#gt-submit").click());
  await page.waitForFunction(() => $("#gt-dlg").open && !$("#gt-send").disabled);
  await page.click("#gt-send");
  if (guided) await throughGuide(page);
  await page.waitForFunction(() => /^Uploaded|not|refused|could/i.test($("#gt-msg").textContent));
  const said = await page.evaluate(() => $("#gt-msg").textContent);
  await page.click("#gt-close");
  await idle(page);
  return said;
};

// the first manager saves the image's model and locks it
let page = await open(true);
await opened(page);
await fromScratch(page, "#run");
await until(page, () => !!window.teststudy.model());
await upload(page);
const model = modelOf();
await check(model?.by === EMAIL, "the first manager's page made the image's model", model && { by: model.by });
await page.waitForFunction(() => document.querySelector("#gt-lock").checkVisibility() && !document.querySelector("#gt-lock").disabled);
await page.click("#gt-lock");
await idle(page);
await check(marks().locked?.by === EMAIL, "and locked it, in the study file", marks());
await page.context().close();

// the second manager unlocks it: the study file the first's page made, changed by the second's
page = await open(true, { email: OTHER, name: "Second" });
await opened(page);
await page.waitForFunction(() => $("#annotate-load").checkVisibility() && $("#annotate-load").dataset.loads === "common" && !$("#annotate-load").disabled);
await page.click("#annotate-load");
await page.waitForFunction(() => /^Showing/.test($("#annotate-say").textContent.trim()));
// the model the first made, worked over in edit mode (req/shell/analysis/others-model)
page.once("dialog", (d) => d.accept());
await page.click("#edit-mode");
await page.waitForFunction(() => document.documentElement.hasAttribute("data-annotating") && !document.documentElement.hasAttribute("data-held"));
await idle(page);
const picker = googlePicker(page.context()), studyIds = drive.files.filter((g) => g.parent === ROOT && !g.folder).map((g) => g.id).sort();
// each save Google refuses before the pick is a 403 the browser tells of
await expecting(/status of 403/, async () => {
  await page.waitForFunction(() => document.querySelector("#gt-lock").checkVisibility() && !document.querySelector("#gt-lock").disabled);
  // the picker closed: nothing changes
  picker.closes();
  await page.click("#gt-lock");
  await throughGuide(page);
  await idle(page);
  let status = await page.evaluate(() => $("#status").textContent);
  await check(marks().locked?.by === EMAIL && /not picked/.test(status), "the picker closed, the lock stays, the status saying the file was not picked", { marks: marks(), status });
  await check(picker.shown.length === 1 && JSON.stringify([...picker.shown[0].ids].sort()) === JSON.stringify(studyIds) && picker.shown[0].email === OTHER,
    "the picker showed the study's two files together, to the second manager", { shown: picker.shown, studyIds });
  // picked: the unlock goes through
  picker.picks();
  await page.click("#gt-lock");
  await throughGuide(page);
  await idle(page);
  status = await page.evaluate(() => $("#status").textContent);
  await check(!marks().locked && !/not changed/.test(status), "picked, the second manager unlocks the model the first locked", { marks: marks(), status });
  // the study's files picked once: a later change asks nothing
  await page.click("#gt-lock");
  await idle(page);
  await check(marks().locked?.by === OTHER && picker.shown.length === 2, "and locks it again with no picker", { marks: marks(), shown: picker.shown.length });
  await page.click("#gt-lock");
  await idle(page);

  // and updates the model the first's page made, through the picker on that one file
  await page.click("#fx-add");
  await page.waitForFunction(() => !document.querySelector("#gt-submit").disabled);
  const before = modelOf().bytes.toString(), said = await upload(page, true);
  await check(/^Uploaded/.test(said) && modelOf().id === model.id && modelOf().bytes.toString() !== before,
    "and updates the image's model, which the first manager's page made", { said });
  await check(JSON.stringify(picker.shown.at(-1)?.ids) === JSON.stringify([model.id]), "the picker showing the model alone", picker.shown.at(-1));

  // and marks a damaged area in the image's areas file the first's page made, through the picker on that one file
  await idle(page);
  const square = [[4, 4], [20, 4], [20, 20], [4, 20]];
  const areas = w.of(DATA).holdsAreas({ name: path.basename(image) }, { damaged: [square] }, { madeBy: EMAIL });
  await page.context().close();
  page = await open(true, { email: OTHER, name: "Second" });
  const pickerAgain = googlePicker(page.context());
  await opened(page);
  await unfold(page);
  await page.waitForFunction(() => $("#areas-damaged-mark").checkVisibility() && !$("#areas-damaged-mark").disabled);
  const areasBefore = areasOf(), count = () => page.evaluate(() => $("#areas-damaged-count").textContent);
  pickerAgain.closes();
  await page.click("#areas-damaged-mark"); await lasso(page, 30, 30, 40, 40);
  await throughGuide(page);
  await idle(page);
  status = await page.evaluate(() => $("#status").textContent);
  await check(JSON.stringify(pickerAgain.shown.at(-1)?.ids) === JSON.stringify([areas.id]) && pickerAgain.shown.at(-1)?.email === OTHER,
    "a damaged area marked in the areas file the first's page made opens the picker on that one file", pickerAgain.shown);
  await check(JSON.stringify(areasOf()) === JSON.stringify(areasBefore) && /not picked/.test(status) && (await count()) === "(1)",
    "the picker closed, the file is as it was and the area is taken off again, the status saying the file was not picked", { areas: areasOf(), status, count: await count() });
  pickerAgain.picks();
  await page.click("#areas-damaged-mark"); await lasso(page, 30, 30, 40, 40);
  await throughGuide(page);
  await idle(page);
  await check(areasOf().damaged.length === 2 && areasOf().damaged[1].by === OTHER && (await count()) === "(2)",
    "picked, the second manager's area joins the first's in the file, marked as theirs", areasOf());
  const shown = pickerAgain.shown.length;
  await page.click("#areas-damaged-mark"); await lasso(page, 44, 44, 54, 54);
  await idle(page);
  await check(areasOf().damaged.length === 3 && pickerAgain.shown.length === shown, "and a third is saved with no picker", { areas: areasOf().damaged.length, shown: pickerAgain.shown.length });
});
await page.context().close();
await done(0);
