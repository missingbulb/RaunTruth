// The same visit made on a study in each storage system the site knows, in headless Chromium against their fakes: what each step of it
// asked of the study's system, printed as one line "store-traffic: {json}" for test_store_traffic.py to hold to store_traffic.json.
// Each step ends with the page idle, so what it set off is counted in it.
// How it works: counts the requests each storage system's fake logged between one step's end and the next (instruments/store_traffic.mjs),
// and which reads were asked again with nothing written between; the table holds counts, never times. A visit per system.
//   node web-tests/store_traffic_driver.mjs ANSWERS STUDIES IMAGE KIND      KIND: drive | dropbox | onedrive
import fs from "node:fs";
import path from "node:path";
import { testWorld, idle, until, fromScratch, untilModeled, unfoldTo, pressDrive } from "./world.mjs";
import { traffic } from "./instruments/store_traffic.mjs";

const [answers, studies, image, kind] = process.argv.slice(2);
const w = await testWorld({ answers, studies, serves: { "/web/vendor/wheels.json": "[]" } });
w.site.withGoogle();
const ADA = "ada@acme.example", NAME = path.basename(image);

// the person's own settings file is no study's
const ofStudies = () => w.dropbox.calls().filter((c) => !/rauntruth-settings\.json$/.test(c.arg?.path ?? ""));
// one study, said alike in both
const at = { "drive": { folder: w.folder, study: (id, root) => w.studies.rootedAt(id, root), calls: w.driveCalls }, dropbox: { ...w.dropbox, calls: ofStudies },
  onedrive: { ...w.oneDrive, calls: () => w.oneDrive.calls().filter((c) => !/rauntruth-settings\.json/.test(c.route)) } }[kind];
const root = at.folder("Acme study").public().writableBy(ADA), data = root.folder("Data");
const scan = data.holds({ name: NAME, bytes: fs.readFileSync(image) });
at.study("teststudy", root);
root.saysStudy({ stage: "Analyze", folders: [data.id] });
root.indexes([{ id: scan.id, name: NAME, folder: data.id, path: ["Data"], size: scan.bytes.length, sha: null, modified: null }]);

const told = traffic(at.calls).named({ [root.id]: "the root", [data.id]: "Data", [scan.id]: "the image", [root.studyFile().id]: "the settings", [root.study().index_file]: "the index" });
const steps = {}, step = async (name, act) => { await act(); await idle(page); steps[name] = told.step(); };

const device = w.device()[{ drive: "signedInAs", dropbox: "signedInWithDropboxAs", onedrive: "signedInWithMicrosoftAs" }[kind]](ADA);
device.opensTabs();
let page = await device.opens("teststudy", { until: "none" });
await step("open the study", async () => {
  await until(page, () => document.documentElement.dataset.stage === "Analyze" && document.querySelector("#status").textContent.startsWith("Ready"));
});
const row = `#remote-list .item[data-id="${scan.id}"]`;
await step("list its images", async () => { await pressDrive(page); await unfoldTo(page, row); });
await step("open an image", async () => { await page.dblclick(row); await page.waitForFunction((n) => st.fileName === n && /^Image loaded/.test($("#status").textContent), NAME); });
await step("annotate it", async () => { await fromScratch(page, "#run"); await untilModeled(page, "teststudy"); });
await step("hand the model in", async () => {
  await page.click("#gt-submit");
  await page.waitForFunction(() => $("#gt-dlg").open && !$("#gt-send").disabled);
  await page.click("#gt-send");
  await page.waitForFunction(() => /Updated|not updated/.test($("#gt-msg").textContent));
});
page = await device.opensSetup("teststudy", { until: "none" });
await step("open its Study Setup", () => until(page, () => !!document.querySelector("#images-rows .img-row .pic img")));

console.log("store-traffic: " + JSON.stringify(steps));
await w.end();
