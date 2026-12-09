// Drives req/setup/batch in headless Chromium on TestStudy, against the stand-in Google of stand_in_drive.mjs serving ROOT
// (three images): the owner on Study Setup selects images of a folder and acts on the selection, which offers Hide and Request GT and
// runs nothing: Hide tags them hidden and Request GT marks each as needing ground truth.
// Exits 1 on a failed check, 2 when it cannot run.
//   node web-tests/setup_batch_driver.mjs ANSWERS STUDIES ROOT
import { standIn } from "./stand_in_drive.mjs";
import { idle } from "./page_until.mjs";

const [answers, studies, rootDir] = process.argv.slice(2);
const { ROOT, FILES, GT, open, check, done } = await standIn({ answers, studies, rootDir });

const study = () => {
  const settings = JSON.parse(FILES.find((f) => f.parent === ROOT && f.name === "rauntruth-study.json").bytes.toString());
  const held = FILES.find((f) => f.id === settings.index_file);
  return held ? { ...settings, tags: JSON.parse(held.bytes.toString()).tags } : settings;
};
const folder = async (p) => {
  await p.waitForFunction(() => document.querySelectorAll("#data-tree .tree-folder").length >= 1);
  await p.click("#data-tree .tree-folder .name");
  await check(await p.evaluate(() => document.querySelectorAll("#folder-items .cell").length === 3 && /of 3 selected/.test(document.querySelector("#batch-for").textContent)), "the folder's three images listed");
};
const pick = (n) => `#folder-items .cell:has(.name:text-is("${n}")) .pick`;
const selected = async (p, n) => check((await p.textContent("#batch-for")).startsWith(`${n} of 3 selected`), `${n} of 3 selected`, await p.textContent("#batch-for"));
const status = (p) => p.textContent("#status");
const actions = (p) => p.evaluate(() => [...document.querySelectorAll("#batch-bar button")].filter((b) => b.checkVisibility()).map((b) => b.textContent.trim()));

// the folder chosen: a checkbox on each image, nothing selected, no bar of actions, no aspect of its own
const page = await open(true, { setup: true });
await folder(page);
const first = await page.evaluate(() => ({ picks: document.querySelectorAll("#folder-items .cell .pick").length, bar: document.querySelector("#batch-bar").hidden,
  rail: !!document.querySelector('#setup-rail [data-aspect="batch"]'), says: document.querySelector("#batch-for").textContent }));
await check(first.picks === 3 && first.bar && !first.rail && /^0 of 3 selected/.test(first.says),
  "the folder's images each have a checkbox, none selected, no actions yet and no aspect of its own", first);

// a selection shows its actions, Hide and Request GT, and nothing that runs the algorithm: Batch run is the study page's
await page.click(pick("img2.png"));
await selected(page, 1);
await check(!(await page.evaluate(() => document.querySelector("#batch-bar").hidden)), "a selection shows the actions");
await check(JSON.stringify(await actions(page)) === JSON.stringify(["Hide", "Request GT"]), "the selection's actions are Hide and Request GT alone", await actions(page));
await page.click(pick("img2.png"));
await selected(page, 0);
await check(await page.evaluate(() => document.querySelector("#batch-bar").hidden), "unselecting the last image takes the actions away");

// Select all selects every image
await page.click("#batch-all");
await selected(page, 3);
await check(await page.evaluate(() => [...document.querySelectorAll("#folder-items .pick")].every((b) => b.checked)), "Select all selects them, their checkboxes ticked");

// Select all again unselects
await page.click("#batch-all");
await selected(page, 0);
await check(await page.evaluate(() => [...document.querySelectorAll("#folder-items .pick")].every((b) => !b.checked)), "Select all again unselects every image");

// Request GT: each selected image marked as needing ground truth, a file each in the Analysis folder
const markers = () => FILES.filter((f) => f.parent === GT.extractions && /\.needs_gt$/.test(f.name)).map((f) => f.name).sort();
await page.click(pick("img1.png")); await page.click(pick("img3.png"));
await selected(page, 2);
await page.click("#batch-gt");
await idle(page);
await check(/^Requested ground truth for 2 images\./.test(await status(page)) && markers().length === 2 && markers().every((m) => /^img[13]__/.test(m)), "Request GT marks each selected image as needing ground truth", { markers: markers(), status: await status(page) });
await check(await page.evaluate(() => document.querySelectorAll('#folder-items .mark-gt[aria-pressed="true"]').length === 2), "two images' buttons pressed");
const requested = await page.evaluate(() => [...document.querySelectorAll("#folder-items .cell")].map((c) => `${c.querySelector(".name").textContent}: ${c.querySelector(".mark-gt").textContent}`));
await check(requested.join("|") === "img1.png: GT requested|img2.png: Request GT|img3.png: GT requested", "their buttons read GT requested, the other's Request GT", requested);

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
await check(await page.evaluate(() => document.querySelectorAll("#folder-items .cell .pick").length === 3 && document.querySelector("#batch-for").textContent.startsWith("0 of 3 selected")), "the folder is drawn again after the write, nothing selected");
const cellTags = await page.evaluate(() => document.querySelector("#folder-items .cell:nth-of-type(2) .tags").textContent);
await check(/hidden/.test(cellTags), "its cell shows the tag, once the folder is drawn again", cellTags);
await done(0);
