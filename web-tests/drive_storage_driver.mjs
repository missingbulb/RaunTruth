// Drives the page (web/) in headless Chromium on TestStudy, signed in, against the Drive fake holding the study's root, its settings
// and index files and a data folder with its previews file, and checks req/shell/drive/storage: opening Open Image downloads the
// previews file once; opening it again in the same visit, and again three minutes later, reads only the index, afresh as
// req/shell/drive/dialog asks, and the status bar's Drive logo turns for that read. Exits 1 on a failed check, 2 when it cannot run.
//   node web-tests/drive_storage_driver.mjs ANSWERS IMAGE.png STUDIES
import fs from "node:fs";
import { createHash } from "node:crypto";
import { testWorld, check, idle, until, orMissed, held, unsettled, timePasses, folderImages } from "./world.mjs";

const [answers, image, studies] = process.argv.slice(2);
const w = await testWorld({ answers, studies });

w.studies.edit("teststudy", (m) => ({ ...m, files: { ...m.files, from: ["local", "store"] } }));
const tagger = w.tagger("teststudy"), root = w.studyFolder("teststudy");
const data = w.of(root).folder("Data").public(), bytes = fs.readFileSync(image);
for (const n of ["a.png", "b.png", "c.png"]) data.holds({ name: n, mimeType: "image/png", bytes });
const PREVIEWS = Buffer.from("II*\0\0\0\0\0");
const pv = data.holds({ name: "RaunTruth-previews.tiff", mimeType: "image/tiff", bytes: PREVIEWS }, { bySite: true });
root.saysStudy({ folders: [data.id] });
root.indexes(folderImages(w.driveFiles(), data.id, "Data").filter((im) => im.id !== pv.id));
root.namesPreviews(data, pv).saysStudy({ preview_shas: { [pv.id]: createHash("sha256").update(PREVIEWS).digest("hex") } });

// the page's clock, which the test moves on
const device = w.device().signedInAs(tagger).dated();
const page = await device.opens("teststudy");
await idle(page);

let from = w.driveCalls().length;
// the requests Drive got since the last step, by kind and file
const step = () => {
  const calls = w.driveCalls(), got = calls.slice(from).map((c) => `${c.kind}${c.piece ? " piece" : ""}${c.batched ? " batched" : ""} ${w.driveFile(c.id || c.parent)?.name ?? c.id ?? c.parent ?? ""}`);
  from = calls.length;
  return { got };
};
// Open Image opened and its list shown, then closed; turned: with the index's read held, whether Drive's logo turns for it
const INDEX = root.study().index_file;
const openImages = async ({ turned = false } = {}) => {
  const read = held();
  if (turned) w.driveHolds((call) => (call.kind === "download" && call.id === INDEX ? read.hold() : null));
  await unsettled(page).click("#load-remote");
  if (turned) {
    await read.asked;
    turned = !!await orMissed(until(page, () => !!document.querySelector('.net-call[data-server="drive"].on')));
    w.driveHolds(null);
    read.release();
  }
  await page.waitForFunction(() => document.querySelector("#remote-dlg").open && document.querySelectorAll("#remote-list .item").length > 0);
  await idle(page);
  await page.keyboard.press("Escape");
  await idle(page);
  return turned;
};

await openImages();
let s = step();
check(s.got.filter((g) => g === "download RaunTruth-previews.tiff").length === 1, "Open Image downloads the folder's previews file once: " + JSON.stringify(s.got));

// Open Image reads the study index afresh each time (req/shell/drive/dialog): that one read, and nothing else but the one
// batch request searching the image folder for its models
const indexOnly = (got) => JSON.stringify(got.filter((g) => !/^(batch|list batched) /.test(g))) === '["download RaunTruth-images.json"]'
  && got.filter((g) => g.startsWith("batch ")).length === 1;
const turned = await openImages({ turned: true });
s = step();
check(indexOnly(s.got), "Open Image again in the same visit reads the index afresh and nothing else: " + JSON.stringify(s.got));
check(turned, "the logo turns for that read");

await timePasses(page, 3 * 60e3);
await openImages();
s = step();
check(indexOnly(s.got), "three minutes on, Open Image still reads the index alone, the previews file not again: " + JSON.stringify(s.got));

// several reads sent as one request are said to be read, though the request itself is a POST
const several = held();
w.driveHolds((call) => (call.kind === "batch" ? several.hold() : null));
await unsettled(page).click("#load-remote");
await several.asked;
const said = await unsettled(page).evaluate(() => document.querySelector('.net-call[data-server="drive"].on .net-text').textContent);
w.driveHolds(null);
several.release();
await idle(page);
check(/^Loading from Google Drive/.test(said), "reads asked together are said to load, not to save", said);

await w.end();
