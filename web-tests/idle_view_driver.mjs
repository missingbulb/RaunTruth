// Drives the page (web/) in headless Chromium on TestStudy, with a stand-in worker, and checks the page before
// an image (req/shell/image/idle, req/shell/load/from): from the first paint, the study's file held back, the
// viewer's tools are greyed out, the Minimap button is not there, there is no Grid, and the empty view, tips off, holds
// nothing; once the study's file is read, the Image box takes the study's form with Drive
// still held; and the Model menu is not there until an analysis is under way.
// Exits 1 on a failed check, 2 when it cannot run.
//   node web-tests/idle_view_driver.mjs ANSWERS IMAGE.png STUDIES
import { testWorld, check, held, look, until, orMissed, fromScratch } from "./world.mjs";

const [answers, image, studies] = process.argv.slice(2);
const w = await testWorld({ answers, studies });
const studyFile = held();
w.studies.holdsStudy("teststudy", () => studyFile.hold());
// TestStudy opening from this computer and from Drive, as the Image Viewer does
w.studies.edit("teststudy", (m) => ({ ...m, files: { ...m.files, from: ["local", "store"] } }));
const tagger = w.tagger("teststudy");
// Drive answers nothing until the test lets it
const driveAnswers = held();
w.driveHolds(() => driveAnswers.hold());
// tips turned off, so the empty viewer holds nothing (req/shell/image/tips is idle_tips_driver.mjs's)
const device = w.device().signedInAs(tagger).keeps({ "rauntruth-tips-off": "true" });

const page = await device.opens("teststudy", { until: "none" });
await studyFile.asked;

// before the study has arrived
const idle = () => look(page, () => ({
  tools: ["#ruler-btn", "#zoom-in", "#zoom-out"].map((s) => document.querySelector(s).disabled),
  minimap: !document.querySelector("#minimap-btn")?.checkVisibility(),
  grid: !!document.querySelector("#grid-btn, #grid-pop, #grid"),
  middle: document.querySelector("#empty").innerText.trim(),
  load: document.querySelector("#load").checkVisibility({ visibilityProperty: true }),
}));
let at = await idle();
check(at.tools.every(Boolean), "before the study arrives, the Ruler and Zoom are greyed out: " + JSON.stringify(at.tools));
check(at.minimap, "before the study arrives, no Minimap button shows");
check(!at.load, "before the study arrives, the Image box shows no controls to load with, which only the study's form gives");
check(!at.grid, "the viewer has no Grid");
check(!at.middle, "with tips off the empty view holds nothing: " + at.middle);

// the study's file read, Drive still silent: the Image box has the study's form, Drive's
studyFile.release();
const formed = await orMissed(until(page, () => document.querySelector("#load")?.hasAttribute("data-remote")));
check(formed, "the Image box takes the study's form (Google Drive) before Drive answers");
check(await look(page, () => document.querySelector("#file").accept) === ".png", "the file chooser takes the study's types before Drive answers");
driveAnswers.release();
w.driveHolds(null);
await page.waitForFunction(() => document.querySelector("#status").textContent.startsWith("Ready"));

// the toolbar's Model menu comes with an analysis, not before (req/shell/image/model-preview)
const menu = () => look(page, () => document.querySelector("#model").checkVisibility());
check(!(await menu()), "with no image, there is no Model menu");
await page.setInputFiles("#file", image);
check(await page.textContent("#status") === "Image loaded.", "the image opens", await page.textContent("#status"));
check(!(await menu()), "nor with an image open and no analysis begun");
at = await idle();
check(!at.tools.some(Boolean), "with an image open, the Ruler and Zoom are usable", at.tools);
await fromScratch(page, "#run", { run: false });
check(await menu(), "an analysis started, the Model menu is there");
await page.click("#model summary");
await page.click("#annotate-clear");
await page.waitForFunction(() => window.shellForTests.page.get("analysis") === "none");
check(!(await menu()), "the analysis unloaded, it goes, open as it was");
await fromScratch(page, "#run", { run: false });
check(await menu() && !(await look(page, () => document.querySelector("#model").open)), "and comes back closed");

await w.end();
