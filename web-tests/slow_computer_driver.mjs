// Drives the page (web/) in headless Chromium on TestStudy, with a stand-in worker answering from ANSWERS
// (test_study_runs.py) when the test lets it, and checks req/shell/waiting/slow-computers: the image selector and Run algorithm
// are held, with their spinners, until their work is done; the low-memory popup shows on a computer reporting little memory
// and not on one with plenty, stays away once the person asks, and shows whenever the page runs out of memory; an animation
// out of view is paused; and an image chosen while the study's own code is still coming in opens once the study is in.
// Exits 1 on a failed check, 2 when it cannot run.
//   node web-tests/slow_computer_driver.mjs ANSWERS IMAGE.png STUDIES
import { EARLY } from "./early_messages.mjs";
import fs from "node:fs";
import path from "node:path";
import { pw, launch, check, expecting } from "./harness.mjs";
import { serveSite } from "./site_server.mjs";
import { world } from "./world.mjs";
import { openFromDrive } from "./drive_open.mjs";
import { fromScratch } from "./annotating.mjs";
import { unsettled } from "./page_acts.mjs";
import { idle } from "./page_until.mjs";
import { stepsOf } from "./page_steps.mjs";
import { held } from "./held.mjs";

const [answers, image, studies] = process.argv.slice(2);
const A = JSON.parse(fs.readFileSync(answers, "utf8"));
// Python's answer to a run, kept back until the test lets it go, and what it says: the count, or how it failed
let run = held(), failure = null;
// the first image's reading, kept back the same way
const read = held();
const STAND_IN = `
const bytes = (b64) => Uint8Array.from(atob(b64), (c) => c.charCodeAt(0));
postMessage({ type: "ready", info: ${JSON.stringify(A.ready.teststudy)}, heap: 0, files: 0 });
onmessage = async ({ data: m }) => {
  if (m.type === "open") return postMessage({ type: "held" });
  if (m.type !== "call") return;
  const r = await (await fetch("run-answer.json")).json();
  if (r.error) return postMessage({ type: "error", text: r.error });
  const b = bytes(r.mask); postMessage({ type: "result", action: m.action, meta: r.count, bytes: b, echo: m.echo }, [b.buffer]);
};`;
const { origin, server } = await serveSite({
  "/web/worker.js": EARLY + STAND_IN,
  "/web/run-answer.json": async () => { await run.hold(); return JSON.stringify(failure ? { error: failure } : { count: A.count, mask: A.mask }); },
  // the page's own reading of an image, slow as on a slow computer: it waits for the test
  "/web/formats/image_open.js": `import * as real from "./image_open.real.js"; export * from "./image_open.real.js";
export const openImage = async (...a) => { await fetch("/web/reading.json"); return real.openImage(...a); };`,
  "/web/formats/image_open.real.js": { file: path.join(import.meta.dirname, "..", "web", "formats", "image_open.js") },
  "/web/reading.json": async () => { await read.hold(); return "{}"; },
  "/web/vendor/wheels.json": "[]",
  "/web/studies.json": { file: studies },
});
const browser = await launch(pw), w = world(browser, origin);
w.site.withoutGoogleClient();
w.studyFolder("teststudy").holds({ name: "squares.png", mimeType: "image/png", bytes: fs.readFileSync(image) });

// a computer reporting gb of memory, keeping the browser keys given, TestStudy open on it
async function open(gb, keys = {}) {
  const device = w.device().welcomed("anonymous").keeps(keys);
  await (await device.context()).addInitScript((gb) => { Object.defineProperty(Navigator.prototype, "deviceMemory", { get: () => gb, configurable: true }); }, gb);
  return { device, page: await device.opens("teststudy") };
}
const popup = (page) => page.evaluate(() => ($("#memory-dlg").open ? { why: $("#memory-why").textContent, optOut: !$("#memory-never").hidden } : null));
const button = (page, id) => page.evaluate((id) => { const b = $(id); return b.disabled && b.classList.contains("working") ? "held" : b.disabled ? "off" : "free"; }, id);

// ---- plenty of memory: no popup; slow buttons are held until their work is done ----
{
  const { device, page } = await open(8);
  check(!(await popup(page)), "no memory popup on a computer with 8 GB", await popup(page));
  const opens = openFromDrive(unsettled(page), image, { in: w.studyFolder("teststudy") });
  await read.asked;
  const opening = await button(page, "#image-pick");
  read.release();
  await opens;
  await page.waitForFunction(() => !!shellForTests.page.get("image") && !$("#image-pick").classList.contains("working"));
  check(opening === "held" && await button(page, "#image-pick") === "free", "the image selector is held while the image opens, and free once it is open", [opening, await button(page, "#image-pick")]);

  await fromScratch(page, "#run", { run: false });
  await unsettled(page).click("#run");
  await run.asked;
  const running = await button(page, "#run");
  run.release();
  await idle(page);
  check(running === "held" && await button(page, "#run") === "free", "Run algorithm is held, with its spinner, until its answer is in", [running, await button(page, "#run")]);

  const playing = () => page.evaluate(() => $("#far").getAnimations({ subtree: true })[0].playState);
  await page.evaluate(() => $("#left").insertAdjacentHTML("beforeend", '<div style="height:3000px"></div><div id="far" class="shine">x</div>'));
  await page.waitForFunction(() => $("#far").classList.contains("offscreen"));
  const away = await playing();
  await page.evaluate(() => $("#far").scrollIntoView());
  await page.waitForFunction(() => !$("#far").classList.contains("offscreen"));
  check(away === "paused" && await playing() === "running", "an animation scrolled out of view is paused, and runs again once in view", [away, await playing()]);
  await device.close();
}

// ---- little memory: the popup, until the person asks not to see it ----
{
  const { device, page } = await open(4);
  const said = await popup(page);
  check(said?.optOut && /4 GB/.test(said.why) && /close other tabs/.test(said.why), "a computer with 4 GB gets the popup", said);
  await page.check("#memory-off"); await page.click("#memory-dlg button.primary");
  const kept = await page.evaluate(() => localStorage.getItem("rauntruth-memory-tip-off"));
  check(kept === "true" && !(await popup(page)), "Don't show this again is kept", kept);
  await device.close();
}
{
  const { device, page } = await open(4, { "rauntruth-memory-tip-off": "true" });
  check(!(await popup(page)), "a page opened with the popup turned off does not show it", await popup(page));
  await openFromDrive(page, image, { in: w.studyFolder("teststudy") });
  await fromScratch(page, "#run", { run: false });
  run = held(); run.release(); failure = "MemoryError";
  await expecting(/MemoryError/, async () => { await page.click("#run"); await idle(page); }, { maybe: true });
  const said = await popup(page);
  check(said && !said.optOut && /ran out of memory/.test(said.why), "running out of memory shows it, whatever the person chose", said);
  check(await button(page, "#run") === "free", "and Run algorithm is free again after the failure", await button(page, "#run"));
  await device.close();
}

// ---- an image chosen before the study's code has come: once the study is in, the image is loaded, its first step to do ----
{
  const device = w.device().welcomed("anonymous"), code = held();
  await (await device.context()).route("**/studies/teststudy/web/teststudy.js", async (r) => { await code.hold(); await r.continue(); });
  const page = await device.opens("teststudy", { until: "none" });
  await code.asked;
  await page.waitForFunction(() => window.shellForTests && $("#file").onchange);
  await unsettled(page).setInputFiles("#file", image);
  await page.waitForFunction(() => !!st.img || shellForTests.work.doing.includes("waiting for the study"));
  code.release();
  await idle(page);
  const steps = await stepsOf(page);
  check(steps === "Load image › Count*" && await page.evaluate(() => !!st.img), "an image chosen as the study came in is loaded, its first step the one to do", steps);
  await device.close();
}
await browser.close(); server.close();
