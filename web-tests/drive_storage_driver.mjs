// Drives the page (web/) in headless Chromium on TestStudy, signed in, against the Drive fake holding the study's root, its settings
// and index files and a data folder with its previews file, and checks req/shell/drive/storage: opening Open Image downloads the
// previews file once; opening it again in the same visit, and again three minutes later, reads only the index, afresh as
// req/shell/drive/dialog asks, and the status bar's Drive logo turns for that read. Exits 1 on a failed check, 2 when it cannot run.
//   node web-tests/drive_storage_driver.mjs ANSWERS IMAGE.png STUDIES
import fs from "node:fs";
import { createHash } from "node:crypto";
import { pw, launch, check } from "./harness.mjs";
import { world } from "./world.mjs";
import { serveSite } from "./site_server.mjs";
import { idle } from "./page_until.mjs";
import { folderImages } from "./folder_index.mjs";
import { EARLY } from "./early_messages.mjs";
import { BOOT } from "./deadlines.mjs";

const [answers, image, studies] = process.argv.slice(2);
const STAND_IN = `
const A = await (await fetch("answers.json")).json();
const bytes = (b64) => Uint8Array.from(atob(b64), (c) => c.charCodeAt(0));
postMessage({ type: "ready", info: A.ready.teststudy, heap: 0, files: 0 });
onmessage = ({ data: m }) => {
  if (m.type === "open") { const images = bytes(A.images); postMessage({ type: "opened", meta: A.opened, images }, [images.buffer]); }
};`;
const { origin, server } = await serveSite({ "/web/worker.js": EARLY + STAND_IN, "/web/answers.json": { file: answers }, "/web/studies.json": { file: studies } });
const browser = await launch(pw), w = world(browser, origin), drive = w.drive;
const done = async (code) => { await browser.close(); server.close(); process.exit(code); };

w.studies.edit("teststudy", (m) => ({ ...m, files: { ...m.files, from: ["local", "drive"] } }));
const tagger = w.tagger("teststudy"), root = w.studyFolder("teststudy");
const data = w.of(root).folder("Data").public(), bytes = fs.readFileSync(image);
for (const n of ["a.png", "b.png", "c.png"]) data.holds({ name: n, mimeType: "image/png", bytes });
const PREVIEWS = Buffer.from("II*\0\0\0\0\0");
const pv = data.holds({ name: "RaunTruth-previews.tiff", mimeType: "image/tiff", bytes: PREVIEWS }, { bySite: true });
root.saysStudy({ folders: [data.id] });
root.indexes(folderImages(drive.files, data.id, "Data").filter((im) => im.id !== pv.id));
root.namesPreviews(data, pv).saysStudy({ preview_shas: { [pv.id]: createHash("sha256").update(PREVIEWS).digest("hex") } });

// the page's clock, moved on by the test; and each text Drive's logo said while it turned
const device = w.device().signedInAs(tagger);
await (await device.context()).addInitScript(() => {
  const now = Date.now.bind(Date); window.skew = 0; Date.now = () => now() + window.skew;
  window.driveSaid = 0;
  new MutationObserver(() => { if (document.querySelector('.net-call[data-server="store"].on')) window.driveSaid++; })
    .observe(document, { subtree: true, childList: true, characterData: true, attributes: true });
});
const page = await device.opens("teststudy", { until: "none" });
await page.waitForFunction(() => document.querySelector("#status").textContent.startsWith("Ready"), null, { timeout: BOOT });
await idle(page);

let from = drive.calls.length;
// the requests Drive got since the last step, by kind and file, and whether the logo turned meanwhile
const step = async () => {
  const got = drive.calls.slice(from).map((c) => `${c.kind}${c.piece ? " piece" : ""}${c.batched ? " batched" : ""} ${drive.files.find((f) => f.id === (c.id || c.parent))?.name ?? c.id ?? c.parent ?? ""}`);
  from = drive.calls.length;
  const said = await page.evaluate(() => { const n = window.driveSaid; window.driveSaid = 0; return n; });
  return { got, said };
};
await step();
const openImages = async () => {
  await page.evaluate(() => document.querySelector("#load-remote").click());
  await page.waitForFunction(() => document.querySelector("#remote-dlg").open && document.querySelectorAll("#remote-list .item").length > 0);
  await idle(page);
  await page.keyboard.press("Escape");
  await idle(page);
};

await openImages();
let s = await step();
check(s.got.filter((g) => g === "download RaunTruth-previews.tiff").length === 1, "Open Image downloads the folder's previews file once: " + JSON.stringify(s.got));

// Open Image reads the study index afresh each time (req/shell/drive/dialog): that one read, and nothing else but the one
// batch request searching the image folder for its models
const indexOnly = (got) => JSON.stringify(got.filter((g) => !/^(batch|list batched) /.test(g))) === '["download RaunTruth-images.json"]'
  && got.filter((g) => g.startsWith("batch ")).length === 1;
await openImages();
s = await step();
check(indexOnly(s.got), "Open Image again in the same visit reads the index afresh and nothing else: " + JSON.stringify(s.got));
check(s.said > 0, "the logo turns for that read");

await page.evaluate(() => { window.skew += 3 * 60e3; });
await openImages();
s = await step();
check(indexOnly(s.got), "three minutes on, Open Image still reads the index alone, the previews file not again: " + JSON.stringify(s.got));

await done(0);
