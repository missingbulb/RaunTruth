// Drives Prepare for Offline (web/study/offline.js) in headless Chromium against the Drive fake, the study's Python from the CDN fake,
// and checks how a download shows its progress (req/shell/offline/per-study, req/shell/status-bar/calls): while an image comes
// from Drive the status bar names it, its row in the popup says it is the one downloading while the rows after it wait, the
// line below the list counts the files and says the speed and the time left, and each image in is marked kept in its row.
// Optional SHOTS: a directory for screenshots. Exits 1 on a failed check, 2 when it cannot run.
//   node web-tests/offline_progress_driver.mjs [SHOTS]
import path from "node:path";
import { held } from "./held.mjs";
import { orMissed } from "./page_until.mjs";
import { unsettled } from "./page_acts.mjs";
import { pw, launch, check } from "./harness.mjs";
import { serveSite } from "./site_server.mjs";
import { world } from "./world.mjs";
import { image } from "./images.mjs";
import { STEP } from "./deadlines.mjs";

const [shots] = process.argv.slice(2);
const shot = (page, name) => shots && page.screenshot({ path: path.join(shots, name + ".png") });
const { origin, server } = await serveSite({ "/web/worker.js": "" });
const browser = await launch(pw), w = world(browser, origin), drive = w.drive;
w.site.withGoogle();
// TestStudy listed, its Python Pyodide's own alone, and its own folder holding three images
w.studies.editList((list) => [...list, { id: "teststudy", title: "TestStudy", stage: "Develop", icon: "web/icon.svg", root: drive.rootOf("teststudy").id }]);
const NAMES = ["one.png", "two.png", "three.png"];
const folder = w.studyFolder("teststudy");
const ids = NAMES.map((name, i) => folder.holds(image.png(name, { width: 200, height: 200, seed: i + 1 })).id);
// each image's download kept back until the test lets it go
const holds = new Map(ids.map((id) => [id, held()]));
drive.hold = (call) => (call.kind === "download" && holds.has(call.id) ? holds.get(call.id).hold() : null);

// the page's clock, which runs as the real one does, so the test can make a download take long enough to time its speed
const device = w.device(), ctx = await device.context();
await ctx.clock.install();
const page = await device.opens("teststudy", { until: "title" });
// the store's chip in the status bar, the popup's rows by name and the line below its list
const chip = () => page.evaluate(() => document.querySelector('#sb-calls .net-call.on[data-server="store"]')?.textContent.trim() || "");
const rows = () => page.$$eval("#offline-files .file-row", (rs) => Object.fromEntries(rs.map((r) => [r.querySelector(".name").textContent,
  { state: r.dataset.state || "", size: r.querySelector(".size").textContent, kept: !!r.querySelector(".size .offline-mark") }])));
const line = () => page.textContent("#offline-msg");

try {
  await page.click("#user-menu summary");
  await page.click("#manage-storage");
  await page.waitForFunction(() => document.querySelector("#usage-dlg").open && !/Reading/.test(document.querySelector("#storage-list").textContent));
  await page.click('#storage-list .group[data-group="study:teststudy"] .make-offline');
  await page.waitForFunction((n) => document.querySelectorAll("#offline-files input.file").length === n && !document.querySelector("#offline-go").disabled, NAMES.length);
  // Download, its downloads held by the test
  await unsettled(page).click("#offline-go");

  // the first image held: Python is in, and one.png is being downloaded
  await holds.get(ids[0]).asked;
  await orMissed(page.waitForFunction(() => /one\.png/.test(document.querySelector('#sb-calls .net-call.on[data-server="store"]')?.textContent || ""), null, { timeout: STEP }));
  check(/^Loading from Google Drive: one\.png/.test(await chip()), "while an image downloads from Drive, the status bar names it: " + JSON.stringify(await chip()));
  let r = await rows();
  check(r["one.png"].state === "downloading" && r["two.png"].state === "waiting" && r["three.png"].state === "waiting",
    "its row says it is downloading, the rows after it wait: " + JSON.stringify(r));
  check(/^Downloading 1 of 3 · /.test(await line()), "the line below the list counts the files: " + JSON.stringify(await line()));
  await shot(page, "offline-progress");

  // one.png in two seconds on, two.png held: one.png kept in its row, the speed and time left said
  await ctx.clock.fastForward(2000);
  holds.get(ids[0]).release();
  await holds.get(ids[1]).asked;
  await page.waitForFunction(() => document.querySelector("#offline-files .file-row[data-state=done]"));
  r = await rows();
  check(r["one.png"].state === "done" && r["one.png"].kept && r["two.png"].state === "downloading",
    "an image in is marked kept in its row, and the next one downloads: " + JSON.stringify(r));
  check(/^Downloading 2 of 3 · .+ of .+ · .+\/s · .+ left$/.test(await line()), "the line says the speed and the time left: " + JSON.stringify(await line()));

  holds.get(ids[1]).release(); holds.get(ids[2]).release();
  await page.waitForFunction(() => /available offline/.test(document.querySelector("#offline-msg").textContent));
  r = await rows();
  check(NAMES.every((n) => r[n].kept), "once done, every image is marked kept: " + JSON.stringify(r));
  await orMissed(page.waitForFunction(() => !document.querySelector('#sb-calls .net-call.on[data-server="store"]'), null, { timeout: STEP }));
  check(!(await chip()), "and the status bar no longer shows a call to Drive: " + JSON.stringify(await chip()));
} finally {
  await browser.close();
  server.close();
}
