// Records an unsupported case (missingbulb/RaunTruth#1422, req/shell/study/directory) in headless Chromium on TestStudy, against
// the Drive fake of stand_in_drive.mjs: a device that read every study's settings file before keeps showing a study's old name
// in the switcher after its owner renamed it elsewhere, while the device opens another study. Exits 1 on a failed check, 2 when
// it cannot run.
//   node web-tests/study_list_lag_driver.mjs ANSWERS ROOT
import { standIn } from "./stand_in_drive.mjs";
import { idle } from "./page_until.mjs";

const [answers, rootDir] = process.argv.slice(2);
const { w, ROOT, studyFile, open, check, done } = await standIn({ answers, rootDir });
w.studies.listed("teststudy", { title: "TestStudy", stage: "Develop", root: ROOT });
studyFile({ title: "New name" });
// the Image Viewer, a study with no root, so no settings file of its own to read
const page = await open(true, { id: "viewer", directory: { teststudy: { title: "Old name" } } });
await idle(page);
const row = await page.evaluate(() => document.querySelector('#study-list a[data-id="teststudy"] .name')?.textContent ?? null);
await check(row === "Old name", "renamed on another device, the study keeps the name this device last read in the switcher, while another study is open", row);
await page.context().close();
await done(0);
