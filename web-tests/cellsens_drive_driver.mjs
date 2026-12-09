// Drives the page (web/) in headless Chromium on TestStudy, made to open cellSens images, against the
// Google fakes as stand_in_drive.mjs sets them up, serving ROOT, which holds one cellSens pair: scan.vsi and its folder
// _scan_/stack1/frame_t_0.ets. Checks req/shell/image/cellsens: the Google Drive dialog lists the pair as one image row
// and not its folder, and opening that row shows the image whole, its slices and its channels; and so does the row of a
// study index naming the .vsi, as Study Setup writes one.
// Exits 1 on a failed check, 2 when it cannot run.
//   node web-tests/cellsens_drive_driver.mjs ANSWERS STUDIES ROOT
import { standIn } from "./stand_in_drive.mjs";
import { pressDrive } from "./drive_open.mjs";

const [answers, studies, rootDir] = process.argv.slice(2);
const { open, check, done, studyFile, FILES, ROOT } = await standIn({ answers, studies, rootDir });
const STUDY = { study: { files: { from: ["drive"], accept: ".vsi,.tif,.tiff" } } };

// the dialog's one image row, opened, shows the pair whole
async function opensWhole(page, how) {
  const rows = await page.$$eval("#remote-list .item .name", (e) => e.map((x) => x.textContent));
  check(rows.length === 1 && rows[0] === "scan.vsi", `${how}: the dialog lists the pair as one image row, not its folder (${JSON.stringify(rows)})`);
  await page.dblclick("#remote-list .item");
  await page.waitForFunction(() => shellForTests.page.get("image") || /could not be read/.test(document.querySelector("#status").textContent));
  const im = await page.evaluate(() => {
    const i = shellForTests.page.get("image");
    return i ? { W: i.W, H: i.H, Z: i.Z, spacing: i.spacing, names: (i.channels || []).map((c) => c.name) } : { status: document.querySelector("#status").textContent };
  });
  check(im.W === 32 && im.H === 32 && im.Z === 3, `${how}: the pair opens whole, 32 × 32 px and 3 slices (${JSON.stringify(im)})`);
  check(im.spacing === 1 && im.names?.join() === "DAPI,Iba1", `${how}: with its z-step and its channels' names (${JSON.stringify(im)})`);
}

const listed = await open(false, STUDY);
await pressDrive(listed);
await opensWhole(listed, "a folder listed");

// the study index as Study Setup writes it, naming the .vsi alone
const vsi = FILES.find((f) => f.parent === ROOT && f.name === "scan.vsi");
studyFile({ index: { built_by: "tester@example.com", built_at: "2026-12-01T10:00:00Z", folders: [{ id: ROOT, name: "Study folder one" }],
  images: [{ id: vsi.id, name: "scan.vsi", folder: ROOT, path: ["Study folder one"], size: vsi.bytes.length, sha: null, tags: [] }] } });
const indexed = await open(false, STUDY);
await pressDrive(indexed);
await opensWhole(indexed, "a study index's row");
await done();
