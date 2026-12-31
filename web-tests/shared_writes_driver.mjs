// Drives req/shell/data/areas-file and req/shell/data/drive-access in headless Chromium on TestStudy, against the stand-in
// Google of stand_in_drive.mjs serving ROOT: a study's second manager marks an area in the image's areas file the first's page
// made. The refused save opens Google's picker, after its guide, on that one file; closed, nothing is saved; picked, the save
// goes through and the file is not asked for again. Then a tab closed in the middle of a save, finished by the next. Exits 1 on a failed check, 2 when it cannot run.
//   node web-tests/shared_writes_driver.mjs ANSWERS STUDIES ROOT IMAGE
import { standIn, openFromDrive, unfold, googlePickerOf, idle, unsettled, held, expecting, look } from "./world.mjs";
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
const page = await open(true, { email: OTHER, name: "Second" });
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
// req/shell/drive/save-check: the tab closed after its area went over another's, before it had made it again: the next opening does
{
  const checking = held(), was = areasOf(), theirs = { ...was.damaged[0], outline: square.map(([x, y]) => [x + 20, y]), by: EMAIL };
  w.rewriteFile(areas.record ?? areas, JSON.stringify({ ...was, damaged: [...was.damaged, theirs] }));
  w.driveHolds((call) => (/\/revisions\?/.test(call.url) ? checking.hold() : null));
  await page.click("#areas-damaged-mark"); await lasso(unsettled(page), 4, 44, 14, 54);
  await checking.asked;
  const device = deviceOf(page), cut = areasOf().damaged;
  await check(cut.length === 4 && !cut.some((a) => a.by === EMAIL && a.outline[0][0] === 24), "a save from the page's own copy goes over what another saved meanwhile, until it is checked", cut);
  // second-visit-in-test: what a visit cut short left to be finished is the case
  await page.close();
  w.driveHolds(null); checking.release();
  const next = await device.opens("teststudy", { until: "none" });
  await next.waitForFunction(() => !!window.shellForTests);
  await idle(next);
  const whole = areasOf().damaged;
  await check(whole.length === 5 && whole.some((a) => a.by === EMAIL && a.outline[0][0] === 24), "a save cut short by its tab closing is finished as the study next opens: both areas are in the file", whole);
  await device.close();
}
await done(0);
