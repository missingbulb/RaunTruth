// Drives req/shell/study/stage in headless Chromium on TestStudy, against the stand-in Google of stand_in_drive.mjs serving ROOT
// (three images): the study file holds each of the five stages in turn, and the page's controls are held to web-tests/stage_table.json,
// the map's table transcribed: on the study's page the way to start annotating, the owner's lock and the avatar menu's batch run, on
// Study Setup the data controls, are present where the table opens the action and absent where it closes it.
// Exits 1 on a failed check, 2 when it cannot run.
//   node web-tests/stage_table_driver.mjs ANSWERS STUDIES ROOT
import fs from "node:fs";
import path from "node:path";
import { createHash } from "node:crypto";
import { fileURLToPath } from "node:url";
import { standIn } from "./stand_in_drive.mjs";
import { pressDrive } from "./drive_open.mjs";
import { analysisName } from "../web/models/truth_folders.js";
import { personFile } from "./old_extractions.mjs";
import { aspect, aspectOf } from "./setup_page.mjs";
import { folderImages } from "./folder_index.mjs";
import { modelName } from "../web/formats/image_names.js";
import { fromScratch } from "./annotating.mjs";
import { modelBytes } from "./world.mjs";

const [answers, studies, rootDir] = process.argv.slice(2);
const { w, FILES, ROOT, root, drive, studyFile, open, check, done } = await standIn({ answers, studies, rootDir, rooted: true });
// a root of the earlier layout still holds an Analysis folder: nothing reads it
const leftover = w.of(ROOT).folder("Analysis", { bySite: true }).writableByAnyone();
const TABLE = JSON.parse(fs.readFileSync(path.join(path.dirname(fileURLToPath(import.meta.url)), "stage_table.json"), "utf8"));
const Y = "y@lab.example";

// img1's common model in the Analysis folder of before, and a person's extraction in the image's own folder
// there, both as the site made them
const image = path.join(rootDir, "img1.png"), sha = createHash("sha256").update(fs.readFileSync(image)).digest("hex");
const img1 = w.of(leftover.id).folder(`img1__${sha.slice(0, 8)}`, { bySite: true });
const extraction = (tagger) => modelBytes({ created: "2026-11-01T10:00:00Z", tagger,
  image: { name: "img1.png", sha256: sha }, labels: [{ threshold: 100, count: 7 }], marks: [{ id: "m1", x: 12, y: 12 }], checked: true });
img1.holds({ name: await personFile(Y), bytes: await extraction(Y) }, { bySite: true });
w.of(leftover.id).holds({ name: `${analysisName("img1.png", sha)}.json`, bytes: await extraction(Y) }, { bySite: true });
// the study index names the folder each image is in, and img1's model is there beside it
root.indexes(folderImages(drive.files, ROOT));
w.of(ROOT).holds({ name: modelName("img1.png"), bytes: await extraction(Y) }, { bySite: true });

// an image of the study opened the way a person does, from the study's own list in the Drive dialog
const openFromStudy = async (page, file) => {
  await pressDrive(page);
  await page.dblclick(`#remote-list .item[data-id="${FILES.find((f) => f.parent === ROOT && f.name === path.basename(file)).id}"]`);
};

const seen = (page, sel) => page.evaluate((s) => [...document.querySelectorAll(s)].some((e) => e.checkVisibility()), sel);
// a control inside a menu is looked for with the menu open, and the menu closed again
const here = async (page, sel, menu) => {
  if (!menu) return seen(page, sel);
  const toggled = (open) => page.evaluate(([m, o]) => new Promise((done) => {
    const d = document.querySelector(m);
    d.addEventListener("toggle", done, { once: true });
    d.open = o;
  }), [menu, open]);
  await toggled(true);
  const is = await seen(page, sel);
  await toggled(false);
  return is;
};

for (const [k, stage] of TABLE.stages.entries()) {
  studyFile({ stage });
  const want = (action) => TABLE.actions[action].open[k];
  const where = (page) => Object.entries(TABLE.actions).filter(([, a]) => a.control?.page === page);

  // the study's page: the image from the study's folder open, the way to annotate it and the button for one's own image
  let page = await open(true);
  await check(await page.evaluate((s) => document.documentElement.dataset.stage === s, stage), `${stage}: the page knows the study is in ${stage}, from its study file`, await page.evaluate(() => document.documentElement.dataset.stage));
  for (const [action, a] of where("main").filter(([, x]) => !x.control.after)) {
    await check(await here(page, a.control.selector, a.control.menu) === want(action), `${stage}: ${action} is ${want(action) ? "open" : "closed"}: ${a.control.selector} is ${want(action) ? "there" : "not there"}`);
  }
  await openFromStudy(page, image);
  await check(await page.evaluate(() => st.fileName === "img1.png" && !!window.shellForTests?.page.get("image") && /^Image loaded/.test($("#status").textContent) && document.querySelector("#busy").hidden),
    `${stage}: the study's image opens`);
  for (const [action, a] of where("main").filter(([, x]) => x.control.after === "an image loads")) {
    await check(await here(page, a.control.selector, a.control.menu) === want(action), `${stage}: ${action} is ${want(action) ? "open" : "closed"}: ${a.control.selector} is ${want(action) ? "there" : "not there"}`);
  }
  // where annotating is open, the image's common model found on Drive and an annotation started and run beside it
  if (want("annotate")) {
    await page.waitForFunction(() => !!document.querySelector("#annotate-load")?.checkVisibility() && document.querySelector("#annotate-load").dataset.loads === "common" && !document.querySelector("#annotate-load").disabled);
    await fromScratch(page);
  }
  for (const [action, a] of where("main").filter(([, x]) => x.control.after === "an annotation starts beside the common model")) {
    await check(await here(page, a.control.selector, a.control.menu) === want(action), `${stage}: ${action} is ${want(action) ? "open" : "closed"}: ${a.control.selector} is ${want(action) ? "there" : "not there"}`);
  }
  await page.context().close();

  // Study Setup: a folder and then an image chosen
  page = await open(true, { setup: true });
  await page.waitForFunction(() => document.querySelectorAll("#setup-rail [data-folder]").length >= 1);
  await page.waitForFunction(() => document.querySelectorAll("#images-rows .img-row").length === 3);
  await check(await here(page, "#data-col"), `${stage}: Study Setup opens whatever the stage, its stage, sharing and people there`);
  await check(await here(page, "#stage-box"), `${stage}: the stage box shows`);
  await page.click("#setup-rail [data-folder]");
  await check(await page.evaluate(() => document.querySelectorAll("#images-rows .img-row").length === 3 && !document.querySelector("#images-rows .img-row[aria-selected=true]")), `${stage}: the folder's three images listed, none selected`);
  const holds = async (a, action) => check((await aspectOf(page, a.control.selector), await here(page, a.control.selector)) === want(action), `${stage}: ${action} is ${want(action) ? "open" : "closed"}: ${a.control.selector} is ${want(action) ? "there" : "not there"}`);
  for (const [action, a] of where("setup").filter(([, x]) => !x.control.after)) await holds(a, action);
  await aspect(page, "images");
  await page.click('#images-rows .img-row:has(.name:text-is("img1.png")) .name');
  await check(await page.evaluate(() => !document.querySelector("#marks-box, #marks-list")), `${stage}: the image chosen lists no Analysis Files: Study Setup has none to list`);
  for (const [action, a] of where("setup").filter(([, x]) => x.control.after)) await holds(a, action);
  // a folder's own way of making its previews, a data action too
  await check(await here(page, ".folder-head .folder-update", ".folder-head .folder-menu") === want("setup-data"), `${stage}: setup-data: a folder's Update previews follows it`);
  await page.context().close();
}
await done(0);
