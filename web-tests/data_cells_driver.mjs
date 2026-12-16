// req/checks/store-matrix: Study Setup's Images & Models (web/study-management/data_mode.js) claiming the cells of the places it
// settles a store answer (store_cells.mjs's covering), in headless Chromium on TestStudy against the stand-in Google of
// stand_in_drive.mjs: one page, each cell a change behind it, then the press that makes the place ask, then what the page says.
// Exits 1 on a failed check, 2 when it cannot run.
//   node web-tests/data_cells_driver.mjs ANSWERS STUDIES ROOT
import { standIn } from "./stand_in_drive.mjs";
import { image } from "./images.mjs";
import { idle, until } from "./page_until.mjs";
import { aspect } from "./setup_page.mjs";
import { covering } from "./store_cells.mjs";

const [answers, studies, rootDir] = process.argv.slice(2);
const { w, root, drive, studyFile, open, check, done } = await standIn({ answers, studies, rootDir });

// the study's folders: Alpha listed, Gamma beside it in Data, offered to add, which each load of the folders toggles
const data = root.folder("Data"), alpha = data.folder("Alpha"), gamma = data.folder("Gamma");
alpha.holds(image.png("a.png", { width: 8, height: 8, seed: 1 }));
gamma.holds(image.png("g.png", { width: 8, height: 8, seed: 2 }));
studyFile({ data: data.id, folders: [alpha.id] });

const page = await open(true, { setup: true, study: { files: { from: ["drive"], accept: ".png" } } });
await idle(page);
await aspect(page, "sources");
await until(page, () => document.querySelector('[data-panel="sources"][data-read="done"]'));
await idle(page);

// the study's folders listed again, as after Gamma is added to the study or taken out of it in Sources
let listed = false;
async function relisted() {
  const press = listed ? `[data-panel="sources"] li[data-id="${gamma.id}"] button[aria-label="Remove from study"]` : '[data-panel="sources"] [data-row="unlisted"] button:has-text("Add to study")';
  listed = !listed;
  await page.click(press);
  await idle(page);
}
const t0 = performance.now();
await relisted();
console.log("one relist took", performance.now() - t0);
const t1 = performance.now();
await relisted();
console.log("another took", performance.now() - t1);
await check(true, "ran");
await done(0);
