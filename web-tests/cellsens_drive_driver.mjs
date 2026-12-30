// Drives the page (web/) in headless Chromium on TestStudy, made to open cellSens images, against the
// Google fakes as stand_in_drive.mjs sets them up, serving ROOT, which holds one cellSens pair: scan.vsi and its folder
// _scan_/stack1/frame_t_0.ets. Checks req/shell/image/cellsens: the Open Image dialog lists the pair as one image row
// and not its folder, and opening that row shows the image whole, its slices and its channels: the row of a
// study index naming the .vsi alone, as Study Setup wrote one before it named the .ets, and the image chosen from the recently
// opened, with no copy kept on this device or with the .vsi alone kept there, as the page kept one before #1365; Study Setup's index now names the
// pair's .ets and keeps its folder out of the study's folders, and its row opens with no lookup of the .vsi's folder. From
// this computer, a .vsi chosen alone opens once its .ets is chosen too; Study Setup's Update previews makes the pair's
// preview, which its grid and the Open Image dialog's row show, as Drive pictures no .vsi; the picker offering .ets files from the .vsi's folder.
// Exits 1 on a failed check, 2 when it cannot run.
//   node web-tests/cellsens_drive_driver.mjs ANSWERS STUDIES ROOT
import { standIn, orMissed, pressDrive, pickRecent, filePickerOf, look, until } from "./world.mjs";
import { createHash } from "node:crypto";
import { STEP } from "./deadlines.mjs";

const [answers, studies, rootDir] = process.argv.slice(2);
let written = null;
const { w, open, deviceOf, check, done, studyFile, dataManagement, ROOT } = await standIn({ answers, studies, rootDir,
  uploaded: (f) => {
    if (f.name !== "rauntruth-study.json") return;
    const held = w.driveFile(JSON.parse(f.bytes.toString()).index_file);
    written = (held && JSON.parse(held.bytes.toString())) ?? written;
  } });
const STUDY = { study: { files: { from: ["drive"], accept: ".vsi,.tif,.tiff" } } };

// the dialog's one image row, opened, shows the pair whole
async function opensWhole(page, how) {
  const rows = await look(page, () => [...document.querySelectorAll("#remote-list .item .name")].map((x) => x.textContent));
  check(rows.length === 1 && rows[0] === "scan.vsi", `${how}: the dialog lists the pair as one image row, not its folder (${JSON.stringify(rows)})`);
  await page.dblclick("#remote-list .item");
  await page.waitForFunction(() => shellForTests.page.get("image") || /could not be opened/.test(document.querySelector("#status").textContent));
  const im = await look(page, () => {
    const i = shellForTests.page.get("image");
    return i ? { W: i.W, H: i.H, Z: i.Z, spacing: i.spacing, names: (i.channels || []).map((c) => c.name) } : { status: document.querySelector("#status").textContent };
  });
  check(im.W === 32 && im.H === 32 && im.Z === 3, `${how}: the pair opens whole, 32 × 32 px and 3 slices (${JSON.stringify(im)})`);
  check(im.spacing === 1 && im.names?.join() === "DAPI,Iba1", `${how}: with its z-step and its channels' names (${JSON.stringify(im)})`);
}

// the study index as Study Setup wrote it before it named the .ets: the .vsi alone
const vsi = w.driveFiles().find((f) => f.parent === ROOT && f.name === "scan.vsi");
studyFile({ index: { built_by: "tester@example.com", built_at: "2026-12-01T10:00:00Z", folders: [{ id: ROOT, name: "Study folder one" }],
  images: [{ id: vsi.id, name: "scan.vsi", folder: ROOT, path: ["Study folder one"], size: vsi.bytes.length, sha: null, tags: [] }] } });
const indexed = await open(false, STUDY);
await pressDrive(indexed);
await opensWhole(indexed, "an index row of before");

// the recently opened, in a page that has read no index yet, by a visitor not signed in
const recents = { "rauntruth-drive-recent": JSON.stringify([{ id: vsi.id, name: "scan.vsi", path: [], study: "teststudy", at: 1.7e12 }]) };
async function opensFromRecents(page, how) {
  await until(page, () => window.worldCached.then(() => true));
  await pickRecent(page, 1);
  await page.waitForFunction(() => shellForTests.page.get("image") || /could not be opened/.test(document.querySelector("#status").textContent));
  const got = await look(page, () => { const i = shellForTests.page.get("image"); return i ? { W: i.W, H: i.H, Z: i.Z } : { status: document.querySelector("#status").textContent }; });
  check(got.W === 32 && got.H === 32 && got.Z === 3, `${how}: the pair opens whole (${JSON.stringify(got)})`);
}
await opensFromRecents(await open(false, { ...STUDY, seed: recents }), "a recent image with no copy kept here");
const keptAt = await look(indexed, (id) => new URL("drive-image/" + encodeURIComponent(id), location.href).href, vsi.id);
await opensFromRecents(await open(false, { ...STUDY, seed: recents, cached: [{ cache: "rauntruth-images-v1", url: keptAt, bytes: vsi.bytes, headers: { "x-rauntruth-name": "scan.vsi" } }] }),
  "a recent image whose .vsi alone is kept here");

// Study Setup writes the index again: the .vsi with its .ets and the pair's size; the pair's folder no folder of the study
const setup = await open(true, STUDY);
await dataManagement(setup);
await setup.waitForFunction(() => document.querySelectorAll("#images-rows .img-row").length && /^Study index/.test(((document.querySelector("#data-index").checkVisibility() && document.querySelector("#data-index").textContent) || document.querySelector("#images-count")?.dataset.help || "")));
const ets = w.driveFiles().find((f) => f.name === "frame_t_0.ets");
const im = written?.images?.[0];
check(written?.images?.length === 1 && im.name === "scan.vsi" && im.ets === ets.id && im.size === vsi.bytes.length + ets.bytes.length,
  "Study Setup's index names the pair's .ets and its size, the .vsi's and the .ets's", written);
const folders = await look(setup, () => [...document.querySelectorAll("#setup-rail [data-folder] .name")].map((x) => x.textContent));
check(!folders.some((n) => n === "_scan_" || n === "stack1"), "and its rail shows no folder of the pair's", folders);
await setup.click("#setup-rail [data-folder]");
await setup.waitForFunction(() => document.querySelectorAll("#images-rows .img-row").length === 1);
check(!(await setup.isDisabled(".folder-head .update-previews")), "Update previews offers the pair a preview, which Drive does not draw",
  await setup.getAttribute(".folder-head .update-previews", "data-help"));
await setup.click(".folder-head .update-previews");
await setup.waitForFunction(() => /preview.* made|could not|Error/.test(document.querySelector(".folder-head .folder-msg").textContent));
const made = await setup.textContent(".folder-head .folder-msg");
check(/^1 preview made/.test(made), "and makes it", made);
await setup.waitForFunction(() => document.querySelector("#images-rows .img-row[data-preview=ok] .pic img"));
check(true, "the row shows the pair's preview, which the folder's previews file now holds");
await deviceOf(setup).close();

const fromIndex = await open(false, STUDY), from = w.driveCalls().length;
await pressDrive(fromIndex);
check(!!(await orMissed(fromIndex.waitForFunction(() => document.querySelector("#remote-list .item .pic img"), null, { timeout: STEP }))), "the Open Image dialog's row shows the pair's preview");
await opensWhole(fromIndex, "an index row naming the .ets");
const asked = w.driveCalls().slice(from).map((c) => decodeURIComponent(c.url));
const known = await look(fromIndex, () => st.sha), vsiSha = createHash("sha256").update(vsi.bytes).digest("hex");
check(known === vsiSha, "the image is known by its .vsi's SHA-256, as Drive and the index name it", { known, vsiSha });
check(!asked.some((u) => /fields=[^&]*parents|'[^']+' in parents/.test(u) && !u.includes(ROOT)), "with no lookup of the .vsi's folder or of the pair's", asked);

const local = await open(false, { study: { files: { from: ["local", "drive"], accept: ".vsi" } } }), picker = filePickerOf(local);
if (await look(local, () => typeof window.showOpenFilePicker === "function")) {
  picker.picks("scan.vsi", vsi.bytes);
  await local.click("#load-more"); await local.click('#load-ways [data-from="local"]');
  await local.waitForFunction(() => /^Choose _scan_\/stack1\/frame_t_0\.ets/.test(document.querySelector("#status").textContent));
  check(!(await look(local, () => !!shellForTests.page.get("image"))), "from this computer, a .vsi chosen alone waits for its .ets");
  picker.picks("frame_t_0.ets", ets.bytes);
  await local.click("#load-more"); await local.click('#load-ways [data-from="local"]');
  check(picker.asked?.accept.join() === ".ets" && picker.asked.startIn, "Load then offers .ets files alone, from the .vsi's folder", picker.asked);
  await local.waitForFunction(() => shellForTests.page.get("image"));
  const got = await look(local, () => { const i = shellForTests.page.get("image"); return { W: i.W, H: i.H, Z: i.Z }; });
  check(got.W === 32 && got.H === 32 && got.Z === 3, "and the pair opens whole", got);
}
await done();
