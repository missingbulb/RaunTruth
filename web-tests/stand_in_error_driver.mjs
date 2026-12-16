// Drives a study leaving while its run is on (no warning: the run was cut off by the person), and a study's Python failing on the image it was handed (a colour PNG where TestStudy reads greyscale alone), on the stand-in
// worker answering from the study's own Python: the failure reaches the page as the real worker's does, as an error
// message, so the page says it, the button is pressed again, and nothing goes uncaught. Exits 1 on a failed check,
// 2 when it cannot run.
//   node web-tests/stand_in_error_driver.mjs ANSWERS STUDIES ROOT COLOUR.png GREY.png
import { unsettled } from "./page_acts.mjs";
import { standIn } from "./stand_in_drive.mjs";
import { expecting } from "./harness.mjs";
import { STEP } from "./deadlines.mjs";
import { held } from "./held.mjs";
import { idle } from "./page_until.mjs";

const [answers, studies, rootDir, image, grey] = process.argv.slice(2);
const errors = [];
const drive = await standIn({ answers, studies, rootDir, pageError: (e) => errors.push(e.message) });
const { open, check, done } = drive;
const page = await open(true, { id: "teststudy" });
// the person goes to another study while the finder runs
await page.setInputFiles("#file", grey);
await check(/^Image loaded/.test(await page.textContent("#status")), "the image opens", await page.textContent("#status"));
// the run's button pressed wherever the page has it, before the choice of how to annotate shows its box, once the study has
// taken the image: the status says "Image loaded" a step before the study enables its button, and a press before that is lost
const press = async () => {
  await page.waitForFunction(() => document.querySelector("#run")?.disabled === false, null, { timeout: STEP });
  await page.evaluate(() => document.querySelector("#run").click());
};
// Python's answer to this run kept back until the person has left and come back
const late = held();
drive.python.hold = () => late.hold();
await press();
await page.waitForFunction(() => document.querySelector("#run")?.classList.contains("working"), null, { polling: "raf" });
await page.evaluate(() => document.querySelector('#study-list a[data-id="viewer"]').click());
await page.waitForFunction(() => document.querySelector("#status").textContent.startsWith("Ready") && !document.querySelector("#run")?.classList.contains("working"));
await check(!errors.length, "a study left while its run is on is no uncaught error", errors);
await page.evaluate(() => document.querySelector('#study-list a[data-id="teststudy"]').click());
await page.waitForFunction(() => document.querySelector("#status").textContent.startsWith("Ready"));
await unsettled(page).setInputFiles("#file", image);
await page.waitForFunction(() => document.querySelector("#status").textContent.startsWith("Image loaded"));
// the run they left answers now, on another image: its answer is for a study that is gone
drive.python.hold = () => null; late.release();
await idle(page);
await check(await page.evaluate(() => document.querySelector("#status").textContent.startsWith("Image loaded") && !document.querySelector("#run").classList.contains("working") && !/pixels/.test(document.querySelector("#fx-result")?.textContent ?? "")),
  "the answer to a run the person left, come once they are back in the study, is not taken", await page.textContent("#status"));
// the button's wait warns of the failure when it still waits as the failure comes, and not when the failure came first
await expecting(/Traceback|greyscale/, async () => {
  await press();
  await page.waitForFunction(() => document.querySelector("#status").textContent.startsWith("Error:"), null, { timeout: STEP });
  await page.waitForFunction(() => !document.querySelector("#run").classList.contains("working"), null, { timeout: STEP });
}, { maybe: true });
await check(/greyscale/.test(await page.textContent("#status")), "Python's failure on the image is said on the status line", await page.textContent("#status"));
await check(!errors.length, "... and nothing went uncaught", errors);
await check(!(await page.evaluate(() => document.querySelector("#run").classList.contains("working"))), "... and the run's button is not left held");
await done(0);
