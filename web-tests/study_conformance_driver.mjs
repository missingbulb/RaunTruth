// Drives every real study (studies/*) in headless Chromium against the stand-in Google of stand_in_drive.mjs serving
// ROOT, which holds one drawn sample of each format a study may accept (study_samples.py, its expectations in SAMPLES).
// For each study and each format it accepts, a visitor not signed in, each time in a fresh browser context, opens the
// sample the ways a visitor reaches an image (req/shell/load/from): from the Open Image dialog's folder listing, before
// Study Setup has built the study's index; from the dialog's index row, once it has; from the recently opened, with no
// copy kept on this device; from an address naming it by its number; and offline, from the copy this device kept. Each must
// show the image whole: its name, its size and, for a stack, its slices. Exits 1 on a failed check, 2 when it cannot run.
//   node web-tests/study_conformance_driver.mjs ANSWERS STUDIES ROOT SAMPLES [STUDY ...]
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { standIn } from "./stand_in_drive.mjs";
import { pressDrive, pickRecent, unfoldTo } from "./drive_open.mjs";
import { idle, orMissed } from "./page_until.mjs";
import { STEP } from "./deadlines.mjs";

const [answers, studies, rootDir, samplesFile, ...only] = process.argv.slice(2);
const SAMPLES = JSON.parse(fs.readFileSync(samplesFile, "utf8"));
const repo = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const { w, open, check, done, studyFile, dataManagement, FILES, ROOT, origin } = await standIn({ answers, studies, rootDir });

const real = fs.readdirSync(path.join(repo, "studies")).sort()
  .map((id) => ({ id, json: path.join(repo, "studies", id, "study.json") }))
  .filter(({ json }) => fs.existsSync(json)).map(({ id, json }) => ({ id, m: JSON.parse(fs.readFileSync(json, "utf8")) }))
  .filter(({ id, m }) => m.root && (!only.length || only.includes(id)));
check(only.length || real.length >= 4, "every real study with a Drive root is driven", real.map((s) => s.id));

const formats = (m) => [...new Set((m.files?.accept || "").split(",").map((e) => e.trim().toLowerCase()).filter(Boolean))];
const fileOf = (name) => FILES.find((f) => f.parent === ROOT && f.name === name);
// an image's number in the study index, as Study Setup wrote it
const numberOf = (name) => JSON.parse(FILES.find((f) => f.parent === ROOT && f.name === "RaunTruth-images.json").bytes.toString()).images.find((i) => i.id === fileOf(name).id)?.n;

// the image shown, once the page has opened the one asked for or said it could not
async function shown(page, name) {
  const ended = await orMissed(page.waitForFunction((name) => window.shellForTests?.page.get("image")?.name === name
    || /could not be read|Error|cannot/.test(document.querySelector("#status")?.textContent || ""), name, { timeout: STEP * 2 })) !== null;
  return page.evaluate((ended) => {
    const i = window.shellForTests?.page.get("image");
    return { ended, name: i?.name, W: i?.W, H: i?.H, Z: i?.Z, status: document.querySelector("#status")?.textContent };
  }, ended);
}
const whole = (got, s) => got.name === s.name && got.W === s.W && got.H === s.H && (s.Z === 1 ? !(got.Z > 1) : got.Z === s.Z);

async function fromDialog(page, s) {
  const id = fileOf(s.name).id;
  await pressDrive(page);
  await page.waitForSelector(`#remote-list .item[data-id="${id}"]`, { state: "attached", timeout: STEP * 2 });
  await unfoldTo(page, `#remote-list .item[data-id="${id}"]`);
  await page.dblclick(`#remote-list .item[data-id="${id}"]`);
}
const recents = (s, study) => ({ "nor-drive-recent": JSON.stringify([{ id: fileOf(s.name).id, name: s.name, path: [], study, at: Date.now() }]) });

for (const { id, m } of real) {
  const cases = formats(m).filter((e) => SAMPLES[e]);
  check(cases.length === formats(m).length, `${id}: every format it accepts has a drawn sample`, { accepts: formats(m), drawn: cases });
  const opens = async (how, ext, go) => {
    const s = SAMPLES[ext];
    let got;
    try { got = await go(s); } catch (e) { got = { failed: e.message.split("\n")[0] }; }
    check(got && whole(got, s), `${id}: ${s.name} opens whole ${how}`, got);
  };
  // before Study Setup has built the index, the root holding no index file: the dialog lists the study's folder
  const built = FILES.find((f) => f.parent === ROOT && f.name === "RaunTruth-images.json");
  if (built) w.removeFile(built);
  studyFile({ index: undefined, index_file: undefined });
  for (const ext of cases) await opens("from the Open Image dialog's folder listing", ext, async (s) => {
    const page = await open(false, { id });
    await fromDialog(page, s);
    const got = await shown(page, s.name); await page.context().close(); return got;
  });
  // Study Setup builds the index, as the study's owner opens it
  const setup = await open(true, { id });
  await dataManagement(setup);
  await setup.waitForFunction(() => !document.querySelector("#data-tree.busy") && /^Study index/.test(document.querySelector("#data-index").textContent), null, { timeout: STEP * 4 });
  await idle(setup);
  await setup.context().close();
  for (const ext of cases) {
    await opens("from the dialog's index row", ext, async (s) => {
      const page = await open(false, { id });
      await fromDialog(page, s);
      const got = await shown(page, s.name); await page.context().close(); return got;
    });
    await opens("from the recently opened, no copy kept here", ext, async (s) => {
      const page = await open(false, { id, seed: recents(s, id) });
      await page.evaluate(() => window.worldCached);
      await pickRecent(page, 1);
      const got = await shown(page, s.name); await page.context().close(); return got;
    });
    await opens("from an address naming it", ext, async (s) => {
      const page = await open(false, { id, at: `${origin}/web/${id}#${numberOf(s.name)}` });
      const got = await shown(page, s.name); await page.context().close(); return got;
    });
    await opens("offline, from the copy this device kept", ext, async (s) => {
      // the copy as the page keeps one it opened from Drive: opened online once, then the network gone
      const page = await open(false, { id, seed: recents(s, id) });
      await page.evaluate(() => window.worldCached);
      await pickRecent(page, 1);
      await shown(page, s.name);
      await idle(page);
      await page.context().setOffline(true);
      await page.waitForFunction(() => document.documentElement.classList.contains("offline"));
      // the image opened anew, not the one already shown
      await page.evaluate(() => { window.openedBefore = window.shellForTests.page.get("image"); });
      await pickRecent(page, 1);
      await page.waitForFunction(() => window.shellForTests.page.get("image") !== window.openedBefore
        || /could not|Error|cannot/.test(document.querySelector("#status")?.textContent || ""), null, { timeout: STEP * 2 });
      const got = await shown(page, s.name); await page.context().close(); return got;
    });
  }
}
await done();
