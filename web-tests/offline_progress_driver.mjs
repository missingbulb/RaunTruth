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
import { idle } from "./page_until.mjs";
import { expecting } from "./harness.mjs";
import { covering } from "./store_cells.mjs";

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
const device = w.device().kept(), ctx = await device.context();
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

  // req/shell/drive/outcomes: what changes in Drive, or the network going, does to the popup's reading of the folder and to a download
  const sub = folder.folder("sub");
  sub.holds(image.png("six.png", { seed: 6 }));
  const [four, five] = ["four.png", "five.png"].map((name, i) => folder.holds(image.png(name, { seed: 4 + i })));
  const files = () => page.textContent("#offline-files");
  // a visit kept what it listed: a new one lists the folder as it is now
  await device.visits("/web/teststudy", { in: page, until: "title" });
  await page.click("#user-menu summary");
  await page.click("#manage-storage");
  await page.waitForFunction(() => document.querySelector("#usage-dlg").open && !/Reading/.test(document.querySelector("#storage-list").textContent));
  const asked = (gate) => Promise.race([gate.asked, new Promise((_, no) => setTimeout(() => no(new Error("the request held was never asked: " + JSON.stringify(drive.calls.slice(-6).map((c) => [c.kind, c.id, c.parent])))), STEP))]); // bounds a hang: a held request never asked fails the case with what was asked instead
  // the popup opened again, held as its first request of the kind and folder or file asked comes
  const reopened = async (gate, ask) => {
    if (await page.evaluate(() => document.querySelector("#offline-dlg").open)) await page.click("#offline-close");
    drive.hold = (call) => (ask(call) ? gate.hold() : null);
    await unsettled(page).click('#storage-list .group[data-group="study:teststudy"] .make-offline');
    await asked(gate);
  };
  // the network back, and the popup's own reading of the folder that sets off ended, its Download there to press again
  const backOnline = async () => {
    await ctx.setOffline(false);
    await page.waitForFunction(() => !document.documentElement.classList.contains("offline") && !document.querySelector("#offline-go").disabled);
    await idle(page);
  };
  // a download ended short, as the popup says once what it kept is read back, which the page does not count as its work
  const cutShort = async () => { await orMissed(page.waitForFunction(() => /^Could not finish/.test(document.querySelector("#offline-msg").textContent))); await idle(page); };
  // the subfolder deleted as the popup reads it
  let gate = held();
  await expecting(/404/, () => covering(page, "offline.listing", "listing", "deleted", async () => {
    await reopened(gate, (c) => c.kind === "list" && c.parent === sub.id);
    w.removeFile(sub.record); gate.release();
    await idle(page);
  }));
  check(/folder could not be read/.test(await files()), "a folder deleted as the popup reads it: the popup says the folder could not be read: " + JSON.stringify(await files()));
  // the network gone as the popup reads the folder
  gate = held();
  await expecting(/ERR_INTERNET_DISCONNECTED|ERR_FAILED|Failed to fetch/, async () => {
    await covering(page, "offline.listing", "listing", "offline", async () => {
      await reopened(gate, (c) => c.kind === "list" && c.parent === folder.id);
      await ctx.setOffline(true, { cutting: true });
      await idle(page);
    });
    drive.hold = () => null; gate.release();
  }, { maybe: true });
  // the popup's own word on the network gone may replace the failure's, as the page learns it is offline
  check(/folder could not be read|once you are online/.test(await files()), "the network gone as the popup reads the folder: it says the folder could not be read now: " + JSON.stringify(await files()));
  await backOnline();
  // an image deleted as it is about to download, then the network gone under another's download
  await page.click("#offline-close");
  drive.hold = () => null;
  await page.click('#storage-list .group[data-group="study:teststudy"] .make-offline');
  await page.waitForFunction(() => document.querySelectorAll("#offline-files input.file:not(:disabled)").length === 2 && !document.querySelector("#offline-go").disabled);
  gate = held();
  drive.hold = (call) => (call.kind === "download" && call.id === four.id ? gate.hold() : null);
  await expecting(/ERR_INTERNET_DISCONNECTED|ERR_FAILED|Failed to fetch/, async () => {
    await covering(page, "offline.download", "id", "offline", async () => {
      await unsettled(page).click("#offline-go");
      await asked(gate);
      await ctx.setOffline(true, { cutting: true });
      await cutShort();
    });
    drive.hold = () => null; gate.release();
  }, { maybe: true });
  check(/^Could not finish/.test(await line()), "the network gone under a download ends it, saying it could not finish: " + JSON.stringify(await line()));
  await backOnline();
  await page.waitForFunction(() => !document.querySelector("#offline-go").disabled);
  gate = held();
  drive.hold = (call) => (call.kind === "download" && call.id === five.id ? gate.hold() : null);
  await expecting(/404/, () => covering(page, "offline.download", "id", "deleted", async () => {
    await unsettled(page).click("#offline-go");
    await asked(gate);
    w.removeFile(five); gate.release();
    await cutShort();
  }));
  check(/^Could not finish/.test(await line()), "an image deleted as it downloads ends the download, saying it could not finish: " + JSON.stringify(await line()));
  drive.hold = () => null;
} finally {
  await device.close();
  await browser.close();
  server.close();
}
