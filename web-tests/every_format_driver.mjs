// Opens a drawn sample of every format a study may accept (study_samples.py, its expectations in SAMPLES) in one page of
// TestStudy, told to accept them all, in headless Chromium against the stand-in Google of stand_in_drive.mjs serving ROOT:
// a visitor not signed in, each sample among the recently opened with no copy kept on this device, picks each in turn.
// Each must show whole: its name, its size and, for a stack, its slices. Exits 1 on a failed check, 2 when it cannot run.
//   node web-tests/every_format_driver.mjs ANSWERS STUDIES ROOT SAMPLES
import fs from "node:fs";
import { standIn, unfold, orMissed, until, look } from "./world.mjs";
import { click } from "./page_click.mjs";
import { STEP } from "./deadlines.mjs";

const [answers, studies, rootDir, samplesFile] = process.argv.slice(2);
const SAMPLES = JSON.parse(fs.readFileSync(samplesFile, "utf8"));
const { w, open, check, done, ROOT } = await standIn({ answers, studies, rootDir });

const formats = Object.keys(SAMPLES).sort();
const fileOf = (name) => w.driveFiles().find((f) => f.parent === ROOT && f.name === name);
const recents = formats.map((ext, k) => ({ id: fileOf(SAMPLES[ext].name).id, name: SAMPLES[ext].name, path: [], study: "teststudy", at: 1.7e12 - k }));
const page = await open(false, { study: { files: { from: ["drive"], accept: formats.join(",") } }, seed: { "rauntruth-drive-recent": JSON.stringify(recents) } });
await until(page, () => window.worldCached.then(() => true));

const whole = (got, s) => got.name === s.name && got.W === s.W && got.H === s.H && (s.Z === 1 ? !(got.Z > 1) : got.Z === s.Z);
for (const ext of formats) {
  const s = SAMPLES[ext];
  await unfold(page);
  await click(page, "#image-pick");
  await page.click(`#recent .recent[data-id="${fileOf(s.name).id}"]`);
  const ended = await orMissed(until(page, (name) => window.shellForTests?.page.get("image")?.name === name
    || /could not be read|Error|cannot/.test(document.querySelector("#status")?.textContent || ""), s.name, { timeout: STEP * 2 })) !== null;
  const got = await look(page, (ended) => {
    const i = window.shellForTests?.page.get("image");
    return { ended, name: i?.name, W: i?.W, H: i?.H, Z: i?.Z, status: document.querySelector("#status")?.textContent };
  }, ended);
  check(whole(got, s), `${ext}: ${s.name} opens whole from the recently opened`, got);
}
await done();
