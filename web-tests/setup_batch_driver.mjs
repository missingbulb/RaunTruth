// Drives req/setup/batch in headless Chromium on TestStudy, against the stand-in Google of stand_in_drive.mjs serving ROOT
// (three images): the owner on Study Setup selects images of Images & Models and acts on the selection, which offers Hide and Request a model and runs
// nothing: Hide tags them hidden; a request is a flag on the index entry (req/setup/batch), with no Analysis folder to keep a marker in; the flag's own
// cases are in setup_images_driver.mjs.
// Exits 1 on a failed check, 2 when it cannot run.
//   node web-tests/setup_batch_driver.mjs ANSWERS STUDIES ROOT
import { standIn } from "./stand_in_drive.mjs";
import { idle } from "./page_until.mjs";

const [answers, studies, rootDir] = process.argv.slice(2);
const { ROOT, FILES, open, check, done } = await standIn({ answers, studies, rootDir });

const study = () => {
  const settings = JSON.parse(FILES.find((f) => f.parent === ROOT && f.name === "rauntruth-study.json").bytes.toString());
  const held = FILES.find((f) => f.id === settings.index_file);
  return held ? { ...settings, tags: JSON.parse(held.bytes.toString()).tags } : settings;
};
const folder = async (p) => {
  await p.waitForFunction(() => document.querySelectorAll("#setup-rail [data-folder]").length >= 1);
  await p.click("#setup-rail [data-folder]");
  await check(await p.evaluate(() => document.querySelectorAll("#images-rows .img-row").length === 3 && /of 3 selected/.test(document.querySelector("#batch-for").textContent)), "the folder's three images listed");
};
const pick = (n) => `#images-rows .img-row:has(.name:text-is("${n}")) .pick`;
const selected = async (p, n) => check((await p.textContent("#batch-for")).startsWith(`${n} of 3 selected`), `${n} of 3 selected`, await p.textContent("#batch-for"));
const status = (p) => p.textContent("#status");
const actions = (p) => p.evaluate(() => [...document.querySelectorAll("#batch-bar button")].filter((b) => b.checkVisibility()).map((b) => b.textContent.trim()));

// the folder chosen: a checkbox on each image, nothing selected, no bar of actions, no aspect of its own
const page = await open(true, { setup: true });
await folder(page);
const first = await page.evaluate(() => ({ picks: document.querySelectorAll("#images-rows .img-row .pick").length, bar: document.querySelector("#batch-bar").hidden,
  rail: !!document.querySelector('#setup-rail [data-aspect="batch"]'), says: document.querySelector("#batch-for").textContent }));
await check(first.picks === 3 && first.bar && !first.rail && /^0 of 3 selected/.test(first.says),
  "the folder's images each have a checkbox, none selected, no actions yet and no aspect of its own", first);

// a selection shows its action, Hide, and nothing that runs the algorithm: Batch run is the study page's
await page.click(pick("img2.png"));
await selected(page, 1);
await check(!(await page.evaluate(() => document.querySelector("#batch-bar").hidden)), "a selection shows the actions");
await check(JSON.stringify(await actions(page)) === JSON.stringify(["Hide", "Request a model"]), "the selection's actions are Hide and Request a model: no Request GT, which kept a marker in an Analysis folder, and no Tag…", await actions(page));
await page.click(pick("img2.png"));
await selected(page, 0);
await check(await page.evaluate(() => document.querySelector("#batch-bar").hidden), "unselecting the last image takes the actions away");

// Select all selects every image
await page.click("#batch-all");
await selected(page, 3);
await check(await page.evaluate(() => [...document.querySelectorAll("#images-rows .pick")].every((b) => b.checked)), "Select all selects them, their checkboxes ticked");

// Select all again unselects
await page.click("#batch-all");
await selected(page, 0);
await check(await page.evaluate(() => [...document.querySelectorAll("#images-rows .pick")].every((b) => !b.checked)), "Select all again unselects every image");

await page.click(pick("img1.png")); await page.click(pick("img3.png"));
await selected(page, 2);
await page.click(pick("img1.png")); await page.click(pick("img3.png"));
await check(await page.evaluate(() => !document.querySelector("#images-rows .mark-gt, #batch-gt")), "no image has a Request GT button of its own", await page.evaluate(() => document.querySelectorAll("#images-rows .mark-gt").length));

// Hide: each selected image tagged hidden, and hidden a tag that hides
await selected(page, 0);
await page.click(pick("img2.png"));
await selected(page, 1);
await page.click("#batch-hide");
await idle(page);
await check(/^Hid 1 image from the study\./.test(await status(page)), "Hide says it hid the image", await status(page));
const kept = study(), img2 = FILES.find((f) => f.name === "img2.png").id;
await check((kept.hide || []).includes("hidden") && (kept.tags?.images?.[img2]?.tags || []).includes("hidden") && Object.keys(kept.tags?.images || {}).length === 1,
  "Hide tags the selected image hidden, and hidden becomes a tag that hides", { hide: kept.hide, tags: kept.tags });
await check(await page.evaluate(() => document.querySelectorAll("#images-rows .img-row .pick").length === 3 && document.querySelector("#batch-for").textContent.startsWith("0 of 3 selected")), "the folder is drawn again after the write, nothing selected");
await page.click('#images-rows .img-row:has(.name:text-is("img2.png")) .name');
const rowTags = await page.evaluate(() => document.querySelector(".img-open .tags-list").textContent);
await check(/hidden/.test(rowTags), "its row, opened, shows the tag, once the folder is drawn again", rowTags);
await done(0);
