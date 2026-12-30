// Drives req/shell/data/areas-file and req/shell/data/drive-access in headless Chromium on TestStudy, against the stand-in
// Google of stand_in_drive.mjs serving ROOT: a study's second manager marks an area in the image's areas file the first's page
// made. The refused save opens Google's picker, after its guide, on that one file; closed, nothing is saved; picked, the save
// goes through and the file is not asked for again. A third, in Study Setup, picks the study's two
// files once. Exits 1 on a failed check, 2 when it cannot run.
//   node web-tests/shared_writes_driver.mjs ANSWERS STUDIES ROOT IMAGE
import { standIn, openFromDrive, unfold, googlePickerOf, idle, expecting, look, openDetail } from "./world.mjs";
import path from "node:path";
import { areasName } from "../web/formats/image_names.js";
import { folderImages, holdImages } from "./folder_index.mjs";

const [answers, studies, rootDir, image] = process.argv.slice(2);
const { w, ROOT, studyFile, root, open, deviceOf, check, done, EMAIL } = await standIn({ answers, studies, rootDir });
const OTHER = "second@example.com";
const DATA = w.of(ROOT).folder("Data").public().id;
w.of(DATA).writableOnlyBy(EMAIL, OTHER);
w.of(ROOT).writableBy(OTHER);
holdImages(w.of(DATA), [image]);
studyFile({ folders: [DATA] });
root.indexes(folderImages(w.driveFiles(), DATA));
// the study's files, as the first manager's page made them
root.filesMadeBy(EMAIL);
// the image's areas file as it holds them now
const areasOf = () => JSON.parse(w.driveFiles().find((f) => f.parent === DATA && f.name === areasName(path.basename(image))).bytes.toString());
// a lasso around the image's part from (x0, y0) to (x1, y1), in its pixels
async function lasso(page, x0, y0, x1, y1) {
  const pts = await look(page, ([x0, y0, x1, y1]) => {
    const r = $("#base").getBoundingClientRect(), at = (x, y) => [r.left + x * st.zoom, r.top + y * st.zoom];
    return [at(x0, y0), at(x1, y0), at(x1, y1), at(x0, y1)];
  }, [x0, y0, x1, y1]);
  await page.mouse.move(...pts[0]); await page.mouse.down();
  for (const p of [...pts.slice(1), pts[0]]) await page.mouse.move(...p, { steps: 6 });
  await page.mouse.up();
}

const NAME = path.basename(image);
const opened = async (page) => {
  await openFromDrive(page, image, { in: DATA });
  await page.waitForFunction((n) => st.fileName === n && !!window.shellForTests?.page.get("image") && document.documentElement.dataset.gtLookup === "done", NAME);
  await idle(page);
};
// a guide of one step reads as an ordinary dialog: no wider than the page's small dialogs (460px), its step not numbered
const throughGuide = async (page) => {
  await page.waitForFunction(() => $("#guide-dlg").open);
  const guide = await look(page, () => ({ width: $("#guide-dlg").getBoundingClientRect().width,
    steps: $("#guide-steps").children.length, marker: getComputedStyle($("#guide-steps li")).listStyleType }));
  await check(guide.steps === 1 && guide.width <= 460 && guide.marker === "none", "the picker's guide, one step, is a small dialog with no number", guide);
  const pointer = await look(page, () => $("#guide-steps .help")?.dataset.help ?? "");
  await check(/Log & usage/.test(pointer) && /Drive only/.test(pointer), "its step's (?) says where Log & usage lists each file the site saves over (req/shell/report/drive-log)", pointer);
  await page.click("#guide-go");
};

// the second manager marks a damaged area in the image's areas file the first's page made, through the picker on that one file
const square = [[4, 4], [20, 4], [20, 20], [4, 20]];
const areas = w.of(DATA).holdsAreas({ name: NAME }, { damaged: [square] }, { madeBy: EMAIL });
let page = await open(true, { email: OTHER, name: "Second" });
const picker = googlePickerOf(page);
await opened(page);
await unfold(page);
await page.waitForFunction(() => $("#areas-damaged-mark").checkVisibility() && !$("#areas-damaged-mark").disabled);
const areasBefore = areasOf(), count = () => look(page, () => $("#areas-damaged-count").textContent);
// each save Google refuses before the pick is a 403 the browser tells of
await expecting(/status of 403/, async () => {
  picker.closes();
  await page.click("#areas-damaged-mark"); await lasso(page, 30, 30, 40, 40);
  await throughGuide(page);
  await idle(page);
  const status = await look(page, () => $("#status").textContent);
  await check(JSON.stringify(picker.shown.at(-1)?.ids) === JSON.stringify([areas.id]) && picker.shown.at(-1)?.email === OTHER,
    "a damaged area marked in the areas file the first's page made opens the picker on that one file", picker.shown);
  await check(JSON.stringify(areasOf()) === JSON.stringify(areasBefore) && /not selected/.test(status) && (await count()) === "(1)",
    "the picker closed, the file is as it was and the area is taken off again, the status saying the file was not picked", { areas: areasOf(), status, count: await count() });
  picker.picks();
  await page.click("#areas-damaged-mark"); await lasso(page, 30, 30, 40, 40);
  await throughGuide(page);
  await idle(page);
  await check(areasOf().damaged.length === 2 && areasOf().damaged[1].by === OTHER && (await count()) === "(2)",
    "picked, the second manager's area joins the first's in the file, marked as theirs", areasOf());
  const shown = picker.shown.length;
  await page.click("#areas-damaged-mark"); await lasso(page, 44, 44, 54, 54);
  await idle(page);
  await check(areasOf().damaged.length === 3 && picker.shown.length === shown, "and a third is saved with no picker", { areas: areasOf().damaged.length, shown: picker.shown.length });
});
await deviceOf(page).close();

// a third manager in Study Setup, which writes the study's index on opening: its files, which others' pages made, are asked for in
// one picker, both together, so a change after it asks nothing
const THIRD = "third@example.com";
w.of(ROOT).writableBy(THIRD); w.of(DATA).writableBy(THIRD);
const studyIds = w.driveFiles().filter((g) => g.parent === ROOT && !g.folder).map((g) => g.id).sort();
let setupPicker;
await expecting(/status of 403/, async () => {
  page = await open(true, { setup: true, email: THIRD, name: "Third" });
  setupPicker = googlePickerOf(page);
  setupPicker.picks();
  await throughGuide(page);
  await idle(page);
  await openDetail(page, NAME);
  await page.fill("#detail-pane .desc", "described by a third");
  await page.press("#detail-pane .desc", "Tab");
  await idle(page);
  await check(setupPicker.shown.length === 1 && JSON.stringify([...setupPicker.shown[0].ids].sort()) === JSON.stringify(studyIds) && !(await look(page, () => $("#guide-dlg").open)),
    "Study Setup asks for the study's two files in one picker, and a description saved after it asks nothing", setupPicker.shown);
});
await deviceOf(page).close();
await done(0);
