// A study's own Python as the page runs it: the built site's page fetches Pyodide, the study's packages and its modules,
// and hands them to the study's worker in the sandbox, nothing in the place of any of them. The person opens FILE, starts
// annotating and presses Run, the default version answers, and they download the analysis. Prints its model,
// `model: {...}`, and what the run took, `<study>: ran in <n> s`. Exits 1 where the run fails, 2 when it cannot run.
//   node web-tests/study_python_driver.mjs SITE STUDY FILE
// How it works: the page's address is the released site's. Pyodide's start and the packages' are most of the time.
import fs from "node:fs";
import path from "node:path";
import { pw, launch } from "./harness.mjs";
import { serveSite } from "./site_server.mjs";
import { world, download, fromScratch, idle, look, unsettled, until } from "./world.mjs";
import { FIRST_RUN } from "./deadlines.mjs";
import { parseModel } from "../web/models/model_file.js";

const [site, study, file] = process.argv.slice(2);
const { origin, server } = await serveSite({}, { built: site });
const browser = await launch(pw), w = world(browser, origin);
const page = await w.device().signedInAs(w.tagger(study)).keepsPython().visits(`/app/${study}`);
await page.setInputFiles("#file", { name: path.basename(file), mimeType: "application/octet-stream", buffer: fs.readFileSync(file) });
await idle(page);
await fromScratch(page, "#run", { run: false });
const began = performance.now();
await unsettled(page).click("#run");
await until(page, () => shellForTests.work.pending === 0, null, { timeout: FIRST_RUN });
const failed = await look(page, () => { const s = document.querySelector("#status"); return s.classList.contains("err") ? s.dataset.help || s.textContent : ""; });
if (failed) { console.error(`${study} does not run: ${failed}`); process.exit(1); }
console.log(`${study}: ran in ${((performance.now() - began) / 1000).toFixed(1)} s`);
await idle(page);
// a study with tables of its own lists them in a menu, the analysis among them
const saved = await download(page, async () => {
  await page.click("#analysis-dl");
  if (await look(page, () => document.querySelector("#analysis-dl-menu").checkVisibility())) await page.click('#analysis-dl-menu button:has-text("Analysis (JSON)")');
});
console.log("model: " + JSON.stringify(parseModel(saved.text)));
await browser.close(); server.close();
