// Drives Study Setup's listing of a study's folders (req/shell/data/folders, req/shell/data/index) in headless Chromium on
// TestStudy, against the stand-in Google of stand_in_drive.mjs: a root holding more folders than the page lists, one of
// them a cellSens image's _scan_ folder, which leaves the study's folders once listed (req/shell/image/cellsens), and a
// folder deep down holding an image the walk never reaches. The index is not written from the walk cut short.
// Exits 1 on a failed check, 2 when it cannot run.
//   node web-tests/data_mode_cut_walk_driver.mjs ANSWERS STUDIES ROOT
import { standIn } from "./stand_in_drive.mjs";
import { image } from "./images.mjs";
import { orMissed } from "./page_until.mjs";
import { STEP } from "./deadlines.mjs";

const [answers, studies, rootDir] = process.argv.slice(2);
const { root, writes, open, check, done } = await standIn({ answers, studies, rootDir });

// the page lists 200 folders: the root, its 198 folders, then _scan_'s stack1; the deep folder is left unlisted, and
// _scan_ with stack1 leave the study's folders after
root.holds({ name: "scan.vsi", bytes: Buffer.from("vsi") });
root.folder("_scan_").folder("stack1").holds({ name: "frame_t_0.ets", bytes: Buffer.from("ets") });
const first = root.folder("F001");
for (let k = 2; k <= 197; k++) root.folder(`F${String(k).padStart(3, "0")}`);
first.folder("deep").holds(image.png("deep.png", { width: 8, height: 8, seed: 1 }));

const page = await open(true, { setup: true, study: { files: { from: ["drive"], accept: ".vsi,.png" } } });
const said = await orMissed(page.waitForFunction(() => /^Study index/.test(document.querySelector("#data-index").textContent)
  && document.querySelector("#data-index").textContent, null, { timeout: STEP * 2 })).then((h) => h && h.jsonValue());
const indexWrites = writes.filter(([, name]) => /^(rauntruth-study\.json|RaunTruth-images\.json)$/i.test(name));
await check(/not written, as not every folder could be listed/.test(said || "") && !indexWrites.length,
  "a walk cut short by the folders' cap writes no index, though the cellSens pair's folders leave the list after it", { said, indexWrites });
await done(0);
