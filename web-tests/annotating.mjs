// An analysis started the way a person does (req/shell/annotate/choice, req/shell/analysis/start): once an image has loaded,
// where the stage lets the user annotate, the Analysis box's Start, which enters edit mode on an empty model, then Run
// algorithm in it, the study's default algorithm run; a model wanted in view mode is Run algorithm pressed before Start. Where
// the stage does not annotate, Start runs the algorithm itself.
//   await fromScratch(page);                        returns once that run is done and the page is not busy
//   await fromScratch(page, "#run", { run: false });   Start alone, the runner waiting to be pressed
//   await fromScratch(page, "#run", { edit: false });  the model the run made left in view mode
//   await defaultIs(context, "nor", "rf");          before the page opens: the study's list marks that algorithm default
//   await loadStored(page, key);                    Load, and in its dialog the Analysis File with that key, read-only
//   await leaveAnnotating(page);                    Unload analysis, confirmed
// Where the study has a first step's button (a selector), the wait includes it being usable again.
// Each wait includes the hold on the page, kept while the study comes in again (Continue, a file loaded into edit mode), being over:
// until then the page takes no press.
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { unsettled } from "./page_acts.mjs";

const REPO = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");

// The study's own list served with another of its algorithms marked default: the page offers no choice of algorithm, so a
// test of a study's other algorithm on the page has the study say it is the default. list: the list to start from, where
// the test serves one of its own
export async function defaultIs(context, study, key, list = JSON.parse(fs.readFileSync(path.join(REPO, "studies", study, "web", "algorithms.json"), "utf8"))) {
  if (!list.some((a) => a.key === key)) throw new Error(`${study} lists no algorithm "${key}"`);
  const body = JSON.stringify(list.map(({ default: _, ...a }) => (a.key === key ? { ...a, default: true } : a)));
  await context.route(`**/studies/${study}/web/algorithms.json`, (route) => route.fulfill({ contentType: "application/json", body }));
}

export async function fromScratch(page, button, { run = true, edit = true } = {}) {
  await page.waitForFunction(() => !!document.querySelector("#annotate-scratch")?.checkVisibility() && !document.querySelector("#busy").checkVisibility())
    .catch(async (e) => { throw new Error(e.message.split("\n")[0] + "; the page: " + await page.evaluate(() => JSON.stringify({ box: !!document.querySelector("#annotate-box")?.checkVisibility(), busy: !document.querySelector("#busy").hidden,
      status: document.querySelector("#status").textContent, stage: document.documentElement.dataset.stage, image: !!window.shellForTests?.page.get("image") }))); });
  // a stage that annotates offers Open saved analysis beside Start
  const edits = await page.evaluate(() => !document.querySelector("#annotate-load").hidden);
  if (edits && edit) {
    await page.click("#annotate-scratch");
    await page.waitForFunction(() => document.documentElement.hasAttribute("data-annotating") && !document.documentElement.hasAttribute("data-held") && document.querySelector("#busy").hidden);
  }
  const runner = await page.evaluate(() => !!document.querySelector("#run")?.checkVisibility());
  if (edits && (!run || !runner)) return;
  // the run is the study's own work, which can outlast an ordinary press's wait on a slow machine: the press is not waited
  // on, the run's end is, with a run's time
  await unsettled(page).click(edits ? "#run" : "#annotate-scratch");
  await page.waitForFunction(([b, r]) => {
    const steps = window.shellForTests.steps, first = steps[1];
    // run, the model is on the image and the runner gone (req/shell/processing/runner); not run, the runner waits to be pressed
    return !!window.shellForTests.page.get("image") && document.querySelector("#busy").hidden && !document.documentElement.hasAttribute("data-held")
      && (r ? !first || first.done : !!document.querySelector("#processing-box")?.checkVisibility() && (!b || document.querySelector(b)?.disabled === false));
  }, [button, run], { timeout: 60000 });
}

// the analysis unloaded and started again (req/shell/processing/runner): the one way to run the algorithm once a model is
// on the image; a confirm about unsaved actions accepted
export async function startAgain(page, button, opts) {
  const ok = (d) => d.accept();
  page.once("dialog", ok);
  await page.click("#annotate-clear");
  page.off("dialog", ok);
  await page.waitForFunction(() => window.shellForTests.page.get("analysis") === "none" && !!document.querySelector("#annotate-scratch")?.checkVisibility());
  await fromScratch(page, button, opts);
}

// an Analysis File of the store loaded read-only, as a person does: Load once it is on, the file chosen in its dialog (the one
// with that key, or the first), and Load there
export async function loadStored(page, key) {
  await page.waitForFunction(() => !!document.querySelector("#annotate-load")?.checkVisibility() && !document.querySelector("#annotate-load").disabled);
  await page.click("#annotate-load");
  await page.click(key ? `#annotate-list button[data-key="${key}"]` : "#annotate-list button[data-key]");
  await page.click("#load-go");
}

export async function leaveAnnotating(page) {
  // it asks only where something is unsaved
  const agree = (d) => d.accept();
  page.on("dialog", agree);
  await page.click("#annotate-clear");
  await page.waitForFunction(() => !document.documentElement.hasAttribute("data-annotating") && !document.documentElement.hasAttribute("data-held") && !!window.shellForTests.page.get("image") && document.querySelector("#busy").hidden);
  page.off("dialog", agree);
}

// the image open and an analysis started on it: for a test that works a study whatever its stage
export async function annotateIfAsked(page, button) {
  await page.waitForFunction(() => !!window.shellForTests?.page.get("image") && document.querySelector("#busy").hidden);
  if (await page.evaluate(() => !!document.querySelector("#annotate-scratch")?.checkVisibility())) await fromScratch(page, button);
}
