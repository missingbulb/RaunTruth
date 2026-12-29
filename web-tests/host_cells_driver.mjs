// Drives the page (web/) in headless Chromium on TestStudy against the jsDelivr fake with its reach changed, and claims each
// cell of the package host's matrix (req/checks/host-matrix): for each place the shell loads from the host, nothing of it
// kept on this device, the network gone, the host down and the host blocked each fail the load, which the page says. A
// HEIC opened, then a cellSens pair, whose decoders come from the host; a Count, which starts Python; the page's loading,
// which keeps Python's files in the background; and Prepare for Offline, which lists each study's Python and downloads it.
// Once the host answers again, the next HEIC and cellSens pair opened decode; and a decoder the service worker kept past
// its age opens a HEIC while the host is down. Exits 1 on a failed check, 2 when it cannot run.
//   node web-tests/host_cells_driver.mjs HEIC PAIR      PAIR: a cellSens pair, as the page keeps one (a stored zip)
// How it works: each case is a claim on a cell of the host matrix, made through the host cells instrument, which sets
// the change to the jsDelivr fake's reach, runs the load and proves the cell from the fake's answers and what the page
// shows. Around the claims the driver works the fakes by hand (the host's answers held, the service worker served with
// the host's scope header, a decoder kept past its age by a dated cache entry) and reads the page's own state and
// console, since what fails is a load the page makes on its own, not a person's act.
import fs from "node:fs";
import { pw, launch, expecting, check, NETWORK_GONE } from "./harness.mjs";
import { world } from "./world.mjs";
import { serveSite } from "./site_server.mjs";
import { studies as studiesOf } from "./fakes/studies.mjs";
import { idle } from "./page_until.mjs";
import { frames } from "./page_frames.mjs";
import { hostCovering } from "./instruments/host_cells.mjs";
import { BOOT, STEP } from "./deadlines.mjs";
import { greyPng } from "./png_fixture.mjs";
import { held } from "./held.mjs";
import { image } from "./images.mjs";
import { unsettled } from "./page_acts.mjs";
import { cdnHolds, cdnReach, cdnCalls } from "./fakes/cdn.mjs";

const [heicPath, pairPath] = process.argv.slice(2);
const HEIC = fs.readFileSync(heicPath), PAIR = fs.readFileSync(pairPath);
const SQUARES = greyPng(40, 30, (x, y) => (x >= 10 && x < 20 && y >= 10 && y < 20 ? 220 : 0));
// the service worker's scope allowed as the host allows it (the release's _headers)
const { origin, server } = await serveSite({ "/web/vendor/wheels.json": "[]", "/web/sw.js": () => ({ file: new URL("../web/sw.js", import.meta.url).pathname, headers: { "Service-Worker-Allowed": "/web" } }) });
const browser = await launch(pw), w = world(browser, origin);
w.site.withGoogle();
// TestStudy listed with a folder of its own on Drive, holding an image, for Prepare for Offline to download beside its Python
w.studies.editList((list) => [...list, { id: "teststudy", title: "TestStudy", stage: "Develop", icon: "web/icon.svg", root: w.drive.rootOf("teststudy").id }]);
w.studyFolder("teststudy").holds(image.png("one.png", { width: 50, height: 50, seed: 1 }));
// whatever the page said last on its status bar, and whether as an error
const said = (page) => page.evaluate(() => ({ text: document.querySelector("#status").dataset.help || document.querySelector("#status").textContent, err: document.querySelector("#status").classList.contains("err") }));
const ready = (page) => page.waitForFunction(() => window.$ && /^Ready/.test($("#status").textContent), null, { timeout: BOOT });
// a visit of TestStudy's on a device of its own, nothing of the host's kept on it, that opens HEIC and cellSens files
async function visit(device = w.device()) {
  const ctx = await device.context();
  studiesOf(ctx).edit("teststudy", (m) => ({ ...m, files: { ...m.files, from: ["local"], accept: ".png,.heic,.vsi" } }));
  const page = await device.opens("teststudy");
  const warned = [];
  page.on("console", (m) => { if (m.type() === "warning" || m.type() === "error") warned.push(m.text()); });
  await ready(page); await idle(page);
  return { page, warned };
}
const open = async (page, name, buffer) => { await page.setInputFiles("#file", { name, mimeType: "application/octet-stream", buffer }); await idle(page); };
const opened = (page, name) => page.evaluate((n) => st.fileName === n && !!shellForTests.page.get("image"), name);
// the page says the file did not open, as an error
const notOpened = (page, name) => async () => !(await opened(page, name)) && (await said(page)).err;

// Each section takes its cells' claims, one per change, each naming its cell where the census reads it
const DECODED = new RegExp(NETWORK_GONE.source + "|503|ERR_FAILED|ERR_EMPTY_RESPONSE|ERR_ABORTED|could not be read|dynamically imported module|decoder");
let tried = 0;
// a HEIC and a cellSens pair opened under one change, on the same page
async function decoders(page, heif, openjpeg) {
  const n = ++tried;
  await expecting(DECODED, async () => {
    await heif(page, () => open(page, `photo-${n}.heic`, HEIC), { shown: { by: notOpened(page, `photo-${n}.heic`) }, readsFile: true });
    // back online, the page keeps Python's files again
    await idle(page);
    await openjpeg(page, () => open(page, `scan-${n}.vsi`, PAIR), { shown: { by: notOpened(page, `scan-${n}.vsi`) }, readsFile: true });
    await idle(page);
  }, { maybe: true });
}

// a Count starts Python, its code and the study's packages from the host: started online, its first file held until the
// change is made, so that what fails is Python's own load; says: whether the status line gives the reason the change is
// (only the network gone is the internet out of reach)
const NO_INTERNET = /internet cannot be reached/;
async function count(claim, says, page) {
  const python = held();
  await open(page, "squares.png", SQUARES);
  await page.waitForFunction(() => !$("#run").disabled, null, { timeout: STEP });
  cdnHolds(page.context(), (href) => (href.endsWith("/pyodide.mjs") ? python.hold() : null));
  await unsettled(page).evaluate(() => $("#run").click());
  await python.asked;
  // the study's own files read first, from the site: a visitor's own service worker keeps those, this device none
  await page.waitForFunction(() => /^Downloading Python/.test($("#status").textContent), null, { timeout: STEP });
  // said plainly, not as an error
  const failed = async () => { const { text, err } = await said(page); return /not on this device|did not answer/.test(text) && says(text) && !err; };
  await expecting(new RegExp(NETWORK_GONE.source + "|503|ERR_FAILED|ERR_EMPTY_RESPONSE|ERR_ABORTED|could not be read|dynamically imported module|Python|wasm instantiation|WebAssembly|Unexpected response MIME type"), async () => {
    await claim(page, async () => {
      python.release();
      await page.waitForFunction(() => !document.querySelector("#spin").classList.contains("on") && /not on this device|did not answer|did not load|Error/.test($("#status").textContent), null, { timeout: STEP });
    }, { shown: { by: failed } });
    await idle(page);
    // the host answering again, a start of Python still under way meets the fake's empty wasm and says so as it ends
    await page.context().close();
  }, { maybe: true });
}

// the page's loading, its first request for Python's lock file held until the change is made: Python's files kept in
// the background, and the studies' Python listed for Prepare for Offline, each claimed on the one load (kept, listed);
// the page left open, on a device of its own
async function loading(kept, listed) {
  const device = w.device(), ctx = await device.context(), first = held(), warned = [];
  studiesOf(ctx).edit("teststudy", (m) => ({ ...m, files: { ...m.files, from: ["local"], accept: ".png,.heic,.vsi" } }));
  cdnHolds(ctx, (href) => (href.endsWith("/pyodide-lock.json") ? first.hold() : null));
  const page = await device.opens("teststudy", { until: "title" });
  page.on("console", (m) => { if (m.type() === "warning") warned.push(m.text()); });
  await first.asked;
  const keeps = async () => warned.some((t) => /not kept yet/.test(t)) || /not on this device/i.test((await said(page)).text);
  const lists = async () => warned.some((t) => /studies could not be read/.test(t));
  await expecting(new RegExp(NETWORK_GONE.source + "|503|ERR_FAILED|ERR_EMPTY_RESPONSE|not kept yet|could not be read"), async () => {
    await kept(page, () => listed(page, async () => { first.release(); await idle(page); }, { shown: { by: lists } }), { shown: { by: keeps } });
    await idle(page);
  }, { maybe: true });
  return page;
}

// a study's Python downloaded by Prepare for Offline, its first file held until the change is made; the dialogs closed
// after, the page left as it was
async function prepared(claim, page) {
  const ctx = page.context();
  await ready(page); await idle(page);
  await page.click("#user-menu summary");
  await page.click("#manage-storage");
  await page.waitForFunction(() => document.querySelector("#usage-dlg").open && !/Reading/.test(document.querySelector("#storage-list").textContent));
  await page.click('#storage-list .group[data-group="study:teststudy"] .make-offline');
  await page.waitForFunction(() => !document.querySelector("#offline-go").disabled);
  const python = held();
  cdnHolds(ctx, (href) => (href.endsWith("/pyodide.mjs") ? python.hold() : null));
  await unsettled(page).click("#offline-go");
  await python.asked;
  const msg = () => page.textContent("#offline-msg");
  await expecting(new RegExp(NETWORK_GONE.source + "|503|ERR_FAILED|ERR_EMPTY_RESPONSE|HTTP"), async () => {
    await claim(page, async () => {
      python.release();
      await page.waitForFunction(() => /^Could not finish/.test(document.querySelector("#offline-msg").textContent), null, { timeout: STEP });
      await idle(page);
    }, { shown: { by: async () => /^Could not finish/.test(await msg()) && !(await msg()).includes("available offline") } });
    await idle(page);
  }, { maybe: true });
  await page.evaluate(() => { for (const d of document.querySelectorAll("dialog[open]")) d.close(); });
  await idle(page);
}

// each of the host's loads of Python, under one change on one device: its loading, then Prepare for Offline, then a
// Count; each load meets the host with nothing of Python kept on this device, which is asserted before each
const PYODIDE = "https://cdn.jsdelivr.net/pyodide/";
const keepsPython = (page) => page.evaluate(async (base) => {
  for (const n of await caches.keys()) if ((await (await caches.open(n)).keys()).some((q) => q.url.startsWith(base))) return true;
  return false;
}, PYODIDE);
async function python(change, { kept, listed, offline, count: started, says }) {
  const page = await loading(kept, listed);
  check(!(await keepsPython(page)), `${change}: nothing of Python kept on the device before Prepare for Offline`);
  await prepared(offline, page);
  check(!(await keepsPython(page)), `${change}: nothing of Python kept on the device before the Count`);
  await count(started, says, page);
}

try {
  {
    const { page } = await visit();
    await decoders(page, (p, b, o) => hostCovering(p, "heif", "uncached", "offline", b, o), (p, b, o) => hostCovering(p, "openjpeg", "uncached", "offline", b, o));
    await decoders(page, (p, b, o) => hostCovering(p, "heif", "uncached", "down", b, o), (p, b, o) => hostCovering(p, "openjpeg", "uncached", "down", b, o));
    await decoders(page, (p, b, o) => hostCovering(p, "heif", "uncached", "blocked", b, o), (p, b, o) => hostCovering(p, "openjpeg", "uncached", "blocked", b, o));
    await open(page, "photo.heic", HEIC);
    check(await opened(page, "photo.heic"), "once the host answers again, the next HEIC opened decodes", await said(page));
    await open(page, "scan.vsi", PAIR);
    check(await opened(page, "scan.vsi"), "once the host answers again, the next cellSens pair opened decodes", await said(page));
    await page.context().close();
  }
  // Table 1's cached x down: a decoder the service worker kept past its age opens the next HEIC while the host is down
  {
    const LIBHEIF = "https://cdn.jsdelivr.net/npm/libheif-js@1.19.8/libheif-wasm/libheif-bundle.mjs";
    const bundle = fs.readFileSync(new URL("./node_modules/libheif-js/libheif-wasm/libheif-bundle.mjs", import.meta.url));
    const expired = String(Date.now() - 31 * 24 * 3600 * 1000);
    const device = w.device().withWorker().keepsCached("third-party-v1", [{ url: LIBHEIF, bytes: bundle, headers: { "content-type": "text/javascript", "x-rauntruth-cached-at": expired } }]);
    const { page } = await visit(device);
    cdnReach(page.context(), "down");
    await open(page, "kept.heic", HEIC);
    const asked = cdnCalls(page.context()).filter((c) => c.href === LIBHEIF).map((c) => c.reach);
    check(asked.includes("down"), "the expired decoder sent the service worker to the host, which was down", asked);
    check(await opened(page, "kept.heic"), "the host down, the expired copy kept opens the HEIC", await said(page));
    await page.context().close();
  }
  // a loading that fails is under way until each of its reads has ended: the host down answers first, the site's own list late
  {
    const device = w.device(), ctx = await device.context(), wheels = held();
    // the host's answers to Python's keeping and to the studies' listing, both read whole
    let left = 2;
    const answered = new Promise((ok) => ctx.on("response", (r) => { if (r.url().endsWith("/pyodide-lock.json")) r.finished().then(() => { if (!--left) ok(); }); }));
    cdnReach(ctx, "down");
    await ctx.route("**/vendor/wheels.json", async (route) => { await wheels.hold(); await route.continue(); });
    await expecting(/503|not kept yet|could not be read/, async () => {
      const page = await device.opens("teststudy", { until: "title" });
      await wheels.asked;
      await answered;
      await frames(page, 3);
      const doing = await page.evaluate(() => window.shellForTests.work.doing);
      check(["Python's files kept", "the studies' files listed"].every((x) => doing.includes(x)), "Python's keeping and the studies' listing are under way while a read of theirs is", doing);
      wheels.release();
      await idle(page);
      await ctx.close();
    });
  }
  // Table 1's uncached x slow: the JPEG 2000 decoder, not kept, waits on the slow host and opens the pair once it answers
  {
    const { page } = await visit();
    cdnReach(page.context(), "slow");
    const from = cdnCalls(page.context()).length;
    const asked = page.waitForRequest((r) => r.url().includes("/codec-openjpeg@"), { timeout: STEP });
    await unsettled(page).setInputFiles("#file", { name: "slow.vsi", mimeType: "application/octet-stream", buffer: PAIR });
    await asked;
    check(!(await opened(page, "slow.vsi")), "the host slow, the pair waits on the decoder", await said(page));
    cdnReach(page.context(), null);
    await idle(page);
    check(cdnCalls(page.context()).slice(from).some((c) => c.reach === "slow"), "the decoder was asked of the slow host");
    check(await opened(page, "slow.vsi"), "the slow host answering, the pair opens", await said(page));
    await page.context().close();
  }
  await python("offline", {
    kept: (p, b, o) => hostCovering(p, "python.keep", "uncached", "offline", b, o), listed: (p, b, o) => hostCovering(p, "offline.listing", "uncached", "offline", b, o),
    offline: (p, b, o) => hostCovering(p, "offline.python", "uncached", "offline", b, o),
    count: (p, b, o) => hostCovering(p, "python", "uncached", "offline", b, o), says: (t) => NO_INTERNET.test(t) });
  await python("down", {
    kept: (p, b, o) => hostCovering(p, "python.keep", "uncached", "down", b, o), listed: (p, b, o) => hostCovering(p, "offline.listing", "uncached", "down", b, o),
    offline: (p, b, o) => hostCovering(p, "offline.python", "uncached", "down", b, o),
    count: (p, b, o) => hostCovering(p, "python", "uncached", "down", b, o), says: (t) => !NO_INTERNET.test(t) });
  await python("blocked", {
    kept: (p, b, o) => hostCovering(p, "python.keep", "uncached", "blocked", b, o), listed: (p, b, o) => hostCovering(p, "offline.listing", "uncached", "blocked", b, o),
    offline: (p, b, o) => hostCovering(p, "offline.python", "uncached", "blocked", b, o),
    count: (p, b, o) => hostCovering(p, "python", "uncached", "blocked", b, o), says: (t) => !NO_INTERNET.test(t) });
} finally {
  await browser.close(); server.close();
}
