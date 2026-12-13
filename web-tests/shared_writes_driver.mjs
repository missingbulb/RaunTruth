// Drives req/shell/data/drive-access in headless Chromium on TestStudy, against the stand-in Google of stand_in_drive.mjs
// serving ROOT and the stand-in worker answering from ANSWERS: two managers of one study, each writing what the other's page
// made. The first saves an image's model and locks it; the study file is the first's page's own. The second, whom Drive's
// sharing lets write the root and the data folder as well, unlocks the model and updates it: both the study file and the
// model, made by the first's page, are changed by the second's. Exits 1 on a failed check, 2 when it cannot run.
//   node web-tests/shared_writes_driver.mjs ANSWERS STUDIES ROOT IMAGE
import fs from "node:fs";
import path from "node:path";
import { createHash } from "node:crypto";
import { standIn } from "./stand_in_drive.mjs";
import { openFromDrive } from "./drive_open.mjs";
import { until, idle } from "./page_until.mjs";
import { fromScratch } from "./annotating.mjs";
import { modelName } from "../web/formats/image_names.js";
import { folderImages, holdImages } from "./folder_index.mjs";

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
for (const f of drive.files.filter((g) => g.parent === ROOT && !g.folder)) f.by = EMAIL;
const sha = createHash("sha256").update(fs.readFileSync(image)).digest("hex");
const modelOf = () => drive.files.find((f) => f.parent === DATA && f.name === modelName(path.basename(image)));
const marks = () => root.study()?.marks?.[sha] ?? {};

const opened = async (page) => {
  await openFromDrive(page, image, { in: DATA });
  await page.waitForFunction((n) => st.fileName === n && !!window.shellForTests?.page.get("image") && document.documentElement.dataset.gtLookup === "done", path.basename(image));
  await idle(page);
};
const upload = async (page) => {
  await page.evaluate(() => $("#gt-submit").click());
  await page.waitForFunction(() => $("#gt-dlg").open && !$("#gt-send").disabled);
  await page.click("#gt-send");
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
await page.waitForFunction(() => $("#annotate-load").checkVisibility() && !$("#annotate-load").disabled);
await page.click("#annotate-load");
await page.waitForFunction(() => /^Showing/.test($("#annotate-say").textContent.trim()));
// the model the first made, worked over in edit mode (req/shell/analysis/others-model)
page.once("dialog", (d) => d.accept());
await page.click("#edit-mode");
await page.waitForFunction(() => document.documentElement.hasAttribute("data-annotating") && !document.documentElement.hasAttribute("data-held"));
await idle(page);
await page.waitForFunction(() => document.querySelector("#gt-lock").checkVisibility() && !document.querySelector("#gt-lock").disabled);
await page.click("#gt-lock");
await idle(page);
const status = await page.evaluate(() => $("#status").textContent);
await check(!marks().locked && !/not changed/.test(status), "the second manager unlocks the model the first locked", { marks: marks(), status });

// and updates the model the first's page made
await page.click("#fx-add");
await page.waitForFunction(() => !document.querySelector("#gt-submit").disabled);
const before = modelOf().bytes.toString(), said = await upload(page);
await check(/^Uploaded/.test(said) && modelOf().id === model.id && modelOf().bytes.toString() !== before,
  "and updates the image's model, which the first manager's page made", { said });
await page.context().close();
await done(0);
