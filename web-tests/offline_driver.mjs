// Drives the built site (SITE, as dev/tools/build/build.py assembles it with a stand-in GOOGLE_API_KEY) in headless Chromium with the real worker
// and the real Pyodide from its CDN, over a server that answers as Cloudflare does and a stand-in Drive API, and
// checks req/shell/offline/default and req/shell/offline/per-study.
// req/shell/offline/per-study first, online: the Storage tab offers each study not all here Make Available Offline, whose popup lists the
// study's Python and then its Drive folder with its subfolder's images, a Download button saying the total,
// refuses a choice larger than the room left, and downloads the study's Python and images, nothing from Drive
// before Download; the page names no app manifest until Install as an app is clicked, and then the browser finds
// the site installable.
// A first visit whose network drops as the study's modules load, at its first Run, says so plainly.
// Then req/shell/offline/default, with the network gone (the browser offline and the server refusing): the page opens at its address
// and the Python already on this device runs; the status bar's online icon shows offline; what needs the network is held; a
// prepared study opens, and the Drive dialog lists the images kept here and opens one; a study at a root of someone's own opens
// at that root's address where it was opened here before, and is refused where not; a study whose Python is not
// here says so before any Run, and once the network is back keeps its Python and reads its folder in an open Make
// available offline, with no reload (req/shell/python/on-run); and the network going and coming back mid-session, the browser saying online all
// along, shows, an open Drive dialog greying what is not kept, and coming back shows within seconds though a release landed
// meanwhile is still being copied.
// TIFF: a small z-stack the study it walks can open. Optional SHOTS: a directory for screenshots.
// Exits 1 on a failed check, 2 when it cannot run.
//   node web-tests/offline_driver.mjs SITE TIFF [SHOTS]
// How it works: SITE is the release's own build (assembled by the test), served with Cloudflare's headers, and the
// page runs it with the real worker, the real service worker and real Pyodide, as a stand-in could not show what the
// worker really keeps. Online it downloads a study for offline, then the network is cut (the browser offline and the
// server refusing) and the page is opened and used again; Chromium is asked over DevTools whether the site installs.
import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { pressDrive, pickRecent } from "./drive_open.mjs";
import { until, orMissed, idle } from "./page_until.mjs";
import { greyPng } from "./png_fixture.mjs";
import { held } from "./held.mjs";
import { pw, launch, expecting, check } from "./harness.mjs";
import { siteHeaders } from "./site_headers.mjs";
import { world } from "./world.mjs";
import { serveSite, releasedList, AS_SERVED, CUT } from "./site_server.mjs";
import { cdnFile } from "./fakes/cdn.mjs";
import { keptSizesWrong } from "./instruments/kept_sizes.mjs";
import { STEP, BOOT, RUN, LOAD, NETWORK, FIRST_RUN, DOWNLOAD } from "./deadlines.mjs";

const [site, tiffPath, shots] = process.argv.slice(2);
const TIFF = fs.readFileSync(tiffPath);
const shot = async (page, name) => { if (shots) await page.screenshot({ path: path.join(shots, name + ".png") }); };

// the study it walks: one the site serves that runs Python, opens a TIFF and names nothing beyond the site of its own
const [ID, its] = fs.readdirSync(path.join(site, "studies")).sort()
  .map((id) => [id, fs.existsSync(path.join(site, "studies", id, "study.json")) && JSON.parse(fs.readFileSync(path.join(site, "studies", id, "study.json"), "utf8"))])
  .find(([, m]) => m?.python && /\.tif\b/.test(m.files?.accept ?? "") && !m.offline) ?? [];
if (!ID) { console.error("no study served runs Python and opens a TIFF"); process.exit(2); }
// another study running Python, with a package the first does not, so that its Python is never all on this device
const OTHER = fs.readdirSync(path.join(site, "studies")).sort().find((id) => {
  const py = id !== ID && fs.existsSync(path.join(site, "studies", id, "study.json")) && JSON.parse(fs.readFileSync(path.join(site, "studies", id, "study.json"), "utf8")).python;
  return py && py.packages.some((p) => !its.python.packages.includes(p));
});
if (!OTHER) { console.error("no other study served runs Python with a package of its own"); process.exit(2); }
// its group in the storage list
const GROUP = `#storage-list .group[data-group="study:${ID}"]`;
// its root, holding an image and a subfolder with another, and no data folder
// and, served to the page, naming a file its page fetches beyond Python to keep offline (web.offline), as
// a study names a model it fetches: a small one, pinned on jsDelivr
const BEYOND = "https://cdn.jsdelivr.net/npm/onnxruntime-web@1.31.1/dist/ort-wasm-simd-threaded.mjs";
const servedStudy = JSON.stringify({ ...its, offline: [BEYOND] });
// the site's list of its own files names it by what is served
const servedList = (list) => ({ ...list, files: list.files.map((f) => f.path === `../studies/${ID}/study.json` ? { ...f, sha256: crypto.createHash("sha256").update(servedStudy).digest("hex") } : f) });

// what the browser and the page say of a request the network does not carry: each case that takes the network away
const NETWORK_GONE = /ERR_INTERNET_DISCONNECTED|ERR_FAILED|ERR_EMPTY_RESPONSE|ERR_CONNECTION|Failed to fetch|not up to date/;
let down = false, pyDown = false; // pyDown: the network gone for the study's Python modules alone
// release: a release landed while the page was offline, one of its files slow to arrive
let release = false;
const slowFile = held();
// the site's list of its files asked for while the network is gone, kept unanswered until let go: the page not yet
// told that the site does not answer
let unanswered = null;
// the built site as the host serves it, the list of its files as this case has it, and the network as it goes and comes
const HEADERS = siteHeaders(site);
const { origin, server } = await serveSite({
  "/": async (q, u) => {
    if (down && unanswered && u === "/app/offline.json") { await unanswered.hold(); return CUT; }
    if (down || (pyDown && u.endsWith(".py"))) return CUT;
    if (u === "/app/offline.json") {
      const list = servedList(releasedList(site));
      if (!release) return { type: "application/json", headers: HEADERS[u], body: JSON.stringify(list) };
      list.files = [...list.files, { path: "slow.js", sha256: "0".repeat(64) }];
      return { type: "application/json", body: JSON.stringify(list) };
    }
    if (release && u === "/app/slow.js") { await slowFile.hold(); return { type: "text/javascript", body: "" }; }
    if (u === `/studies/${ID}/study.json`) return { type: "application/json", body: servedStudy };
    return AS_SERVED;
  },
}, { built: site });

const browser = await launch(pw), w = world(browser, origin);
// a profile of its own, as a browser's private window can install nothing, with the site's own worker and the
// opening popup not yet answered
const device = w.device().kept().keepsPython().withWorker().welcomed(null).listsStudies(ID, OTHER), ctx = await device.context();
// the page's clock, which runs as the real one does, so the test can move it past a wait on the page's own timers
await ctx.clock.install();
// the page asks whether the site answers every 30 s while the browser says it is online, every 5 s while offline
// (web/study/offline.js)
const pastHeartbeat = () => ctx.clock.fastForward(30000), pastOfflineRetry = () => ctx.clock.fastForward(5000);
// the study's folder on the Drive fake: a stack, and a subfolder holding another
const { drive } = w;
const studyFolder = w.studyFolder(ID);
const stackOne = studyFolder.holds({ name: "stack one.tif", mimeType: "image/tiff", bytes: TIFF });
// a file the page keeps beside the images, of a kind the study opens (req/shell/data/hidden-files)
studyFolder.holds({ name: "rauntruth-kept.tif", mimeType: "image/tiff", bytes: TIFF });
const sub = studyFolder.folder("sub"), stackTwo = sub.holds({ name: "stack two.tif", mimeType: "image/tiff", bytes: TIFF });
// the study's index of its images, as Study Setup builds it (req/shell/data/index)
const entry = (f, folder, path) => ({ id: f.id, name: f.name, folder, path, size: f.bytes.length, sha: null, modified: null });
studyFolder.indexes([entry(stackOne, studyFolder.id, [ID]), entry(stackTwo, sub.id, [ID, "sub"])]);
// two roots of someone's own running that study's code: one opened here, one never
const [second, never] = ["Second lab", "Never opened"].map((title) => {
  const root = w.folder(title).public();
  root.saysStudy({ title, stage: "Develop", folders: [root.folder("Data").id], code: { builtin: ID } });
  return { key: `drive:${root.id}` };
});
// the images downloaded, not the study's own settings and index files
const driveDownloads = () => drive.calls.filter((c) => c.kind === "download" && /\.tif$/.test(drive.files.find((f) => f.id === c.id)?.name ?? "")).length;
// a file beyond its Python the study names, on jsDelivr
cdnFile(ctx, BEYOND, "export {};", "text/javascript");
const page = ctx.pages()[0] || await ctx.newPage();
page.on("pageerror", (e) => console.log("pageerror:", e.message));
page.on("console", (m) => { if (m.type() === "error" || m.type() === "warning") console.log(`console ${m.type()}:`, m.text()); });
page.on("worker", (w) => w.on("console", (m) => { if (m.type() === "error" || m.type() === "warning") console.log(`worker ${m.type()}:`, m.text()); }));
// TestStudy's image, two bright squares, and a Count on it, which starts the study's Python (req/shell/python/on-run)
const SQUARES = greyPng(80, 60, (x, y) => ((x >= 10 && x < 20 && y >= 10 && y < 20) || (x >= 50 && x < 70 && y >= 30 && y < 45) ? 220 : 0));
async function count(p) {
  await p.waitForFunction(() => window.$ && /^Ready/.test($("#status").textContent), null, { timeout: BOOT });
  await p.setInputFiles("#file", { name: "squares.png", mimeType: "image/png", buffer: SQUARES });
  await p.waitForFunction(() => !$("#run").disabled, null, { timeout: BOOT });
  await p.evaluate(() => { $("#fx-result").textContent = ""; $("#run").click(); });
}
const counted = (timeout = FIRST_RUN) => page.waitForFunction(() => /pixels/.test($("#fx-result").textContent), null, { timeout });
const statusText = () => page.textContent("#status");

try {
  // a first visit, no copy of the site kept yet, the network dropping as the study's own Python modules are fetched:
  // the status says what the network's going stops, never Python's traceback
  {
    // a context of its own in the same browser: it shares no cache, storage or worker with the device's
    const firstVisit = world(browser, origin).device().keepsPython().withWorker().welcomed(null);
    // the page's requests failing as the network drops
    await expecting(NETWORK_GONE, async () => {
      pyDown = true;
      const first = await firstVisit.visits("/app/teststudy", { until: "none" });
      await count(first);
      // the status and the spinner read at the one moment the failure is told: the site still answering, the page
      // soon takes the network as back and tries the Python again, which is its own, later state
      const seen = await first.waitForFunction(() => {
        const s = document.querySelector("#status");
        return /not on this device|did not answer|Error/.test(s.textContent) && { said: s.textContent, red: s.classList.contains("err"), spin: document.querySelector("#spin").classList.contains("on") };
      }, null, { timeout: FIRST_RUN }).then((h) => h.jsonValue(), () => ({ said: "", red: false, spin: true }));
      check(/did not answer/i.test(seen.said) && !/Traceback|Error/.test(seen.said) && !seen.red, "the network dropping while the study's modules load says so plainly, not as an error: " + seen.said.slice(-300));
      check(!seen.spin, "and the spinner stops: nothing is loading any more");
      await firstVisit.close(); pyDown = false;
    });
  }

  await device.visits("/app/teststudy", { in: page, until: "none" });
  await count(page); await counted();
  check(true, "TestStudy's Python runs online");
  check(!(await page.$("link[rel=manifest]")), "the page names no app manifest before the user asks for the app (req/shell/offline/per-study)");

  // every file offline.json lists is kept, once the page has run
  const listed = releasedList(site).files.map((f) => f.path);
  const missing = () => page.evaluate(async (paths) => {
    const out = [];
    for (const p of paths) {
      const u = new URL(p.replace(/(^|\/)index\.html$/, "$1").replace(/\.html$/, ""), location.origin + "/app/").href;
      if (!(await caches.match(u))) out.push(p);
    }
    return out;
  }, listed);
  await orMissed(until(page, async (paths) => {
    for (const p of paths) if (!(await caches.match(new URL(p.replace(/(^|\/)index\.html$/, "$1").replace(/\.html$/, ""), location.origin + "/app/").href))) return false;
    return true;
  }, listed, { timeout: LOAD }));
  const left = await missing();
  check(listed.length > 30 && !left.length, `the site's own ${listed.length} files are kept on this device` + (left.length ? `; missing ${left.slice(0, 5)}` : ""));

  // req/shell/offline/per-study: the Storage tab, where each study is made available offline
  await page.click("#user-menu summary");
  await page.click("#manage-storage");
  await page.waitForFunction(() => document.querySelector("#usage-dlg").open && !/Reading/.test(document.querySelector("#storage-list").textContent));
  const offers = await page.$$eval("#storage-list .group[data-group^='study:']", (gs) => gs.map((g) => ({ id: g.dataset.group.slice(6), offer: g.querySelector(".make-offline")?.getAttribute("aria-label") || "" })));
  check(offers.map((o) => o.id).sort().join() === [ID, OTHER].sort().join() && offers.find((o) => o.id === ID).offer === "Make Available Offline",
    "the Storage tab has a section per study opened here, each not available offline offering Make Available Offline: " + JSON.stringify(offers));
  const install = await page.evaluate(() => { const b = document.querySelector("#offline-install"); return { top: !!b?.closest(".storage-sum"), help: b?.dataset.help ?? "" }; });
  check(install.top && /own window/.test(install.help), "Install as an app sits beside the total, its hover saying what the app is", install);
  await page.click(GROUP + " .make-offline");
  await page.waitForSelector("#offline-dlg[open]");
  await orMissed(page.waitForFunction(() => document.querySelectorAll("#offline-files input.file").length === 2, null, { timeout: LOAD }));
  check((await page.textContent("#offline-title")) === "Prepare for Offline", "the popup is titled Prepare for Offline: " + (await page.textContent("#offline-title")));
  const data = await page.$$eval("#offline-files .file-row:not(.python)", (rs) => rs.map((r) => ({ text: r.textContent, on: r.querySelector("input").checked })));
  check(data.some((t) => t.text.includes("stack one.tif")) && data.some((t) => t.text.includes("stack two.tif") && !t.text.includes("sub")) && data.every((t) => t.on),
    "the popup lists the images in the study's Drive folder, its subfolder's too, naming no folder, all ticked: " + JSON.stringify(data));
  check(data.length === 2, "and none of the files the page keeps beside them: " + JSON.stringify(data));
  check(driveDownloads() === 0, "listing the folder downloads no image");
  await page.waitForFunction(() => /\d/.test(document.querySelector("#offline-go").textContent));
  const py = await page.$eval("#offline-dlg .file-row", (r) => ({ python: r.classList.contains("python"), text: r.textContent, on: r.querySelector("input").checked, held: r.querySelector("input").disabled }));
  check(py.python && /Python/.test(py.text) && /MB/.test(py.text) && py.on && py.held, "its first row is the study's Python, ticked and greyed, with its size: " + JSON.stringify(py));
  check(/^Python and models/.test(py.text), "a study naming files beyond Python to keep offline says so in that row: " + JSON.stringify(py.text));
  const go = await page.evaluate(() => {
    const row = document.querySelector("#offline-go").parentElement, shown = [...row.querySelectorAll("button")].filter((b) => b.offsetParent);
    const extra = [...document.querySelectorAll("#offline-dlg > :not(h2, .python, #offline-files, .dlg-row, progress)")].filter((e) => e.offsetParent && e.textContent.trim()).map((e) => e.textContent);
    return { text: document.querySelector("#offline-go").textContent, last: shown.at(-1)?.id, extra };
  });
  check(/^Download \d+(\.\d)? (KB|MB|GB) Now$/.test(go.text) && go.last === "offline-go", "its button, at the right, says what it downloads: " + JSON.stringify(go));
  check(!go.extra.length, "and the popup carries no text below the list: " + JSON.stringify(go.extra));
  // a choice larger than the room left is refused
  await page.evaluate(() => { window.realEstimate = navigator.storage.estimate.bind(navigator.storage); navigator.storage.estimate = async () => ({ quota: 1e6, usage: 9e5 }); });
  await page.uncheck("#offline-files input.all"); await page.check("#offline-files input.all");
  await page.waitForFunction(() => document.querySelector("#offline-go").disabled);
  check(/more than/i.test(await page.textContent("#offline-warn")), "a choice larger than the room left is refused, saying so: " + (await page.textContent("#offline-warn")));
  await shot(page, "offline-too-much");
  await page.evaluate(() => { navigator.storage.estimate = window.realEstimate; });
  await page.uncheck("#offline-files input.all"); await page.check("#offline-files input.all");
  await page.waitForFunction(() => !document.querySelector("#offline-go").disabled);
  await shot(page, "offline-dialog");
  const files = await page.$$("#offline-files input.file:not(:disabled)"), all = () => page.$eval("#offline-files input.all", (b) => [b.checked, b.indeterminate].join());
  const seenAll = [await all()];
  await files[0].uncheck(); seenAll.push(await all());
  await files[0].check(); seenAll.push(await all());
  check(files.length > 1 && seenAll.join(" ") === "true,false false,true true,false", "All images shows some are ticked once one is not, and all again once it is: " + JSON.stringify({ n: files.length, seenAll }));
  await page.waitForFunction(() => !document.querySelector("#offline-go").disabled);
  await page.click("#offline-go");
  await page.waitForFunction(() => /available offline/i.test(document.querySelector("#offline-msg").textContent) || /could not/i.test(document.querySelector("#offline-msg").textContent), null, { timeout: DOWNLOAD });
  check(/available offline/i.test(await page.textContent("#offline-msg")), "Download ends saying what is on this device: " + (await page.textContent("#offline-msg")));
  check(driveDownloads() === 2, `it downloads the two ticked images (${driveDownloads()})`);
  check(await page.evaluate((u) => caches.match(u).then((r) => !!r), BEYOND), "and, with its Python, the files beyond it the study names, kept on this device");
  // req/shell/storage/manage: all of it, the site's copy, its Python, its files and its images, records its true size
  const unsized = await keptSizesWrong(page);
  check(!unsized.length, `every file kept on this device records its size (${unsized.length} do not)`, unsized.slice(0, 5));
  await page.click("#offline-close");
  await orMissed(page.waitForFunction((g) => document.querySelector(g + " summary .offline-mark"), GROUP, { timeout: STEP }));
  check(!!(await page.$(GROUP + " summary .offline-mark")) && !!(await page.$(GROUP + " .make-offline")),
    "the study, its Python and images here, is then marked available offline, and with a Drive folder still offers to fetch more");
  await shot(page, "offline-prepared");
  // its Python here but none of its images: not available offline
  const keptImages = await page.evaluate(async () => {
    const c = await caches.open("rauntruth-images-v1"), out = [];
    for (const q of await c.keys()) { out.push([q.url, await c.match(q)]); await c.delete(q); }
    window.keptImages = out; return out.length;
  });
  await page.click("#usage-dlg [role=tab][data-tab=memory]"); await page.click("#usage-dlg [role=tab][data-tab=storage]");
  await orMissed(page.waitForFunction((g) => !document.querySelector(g + " summary .offline-mark"), GROUP, { timeout: STEP }));
  check(keptImages === 2 && !(await page.$(GROUP + " summary .offline-mark")), "with its Python here and none of its images, the study is not marked");
  await page.evaluate(async () => { const c = await caches.open("rauntruth-images-v1"); for (const [u, r] of window.keptImages) await c.put(u, r); });

  // Install as an app: only now does the page name its manifest, and the browser finds the site installable
  await page.click("#offline-install");
  await page.waitForSelector("link[rel=manifest]", { state: "attached" });
  const cdp = await ctx.newCDPSession(page);
  let errors = ["not asked"];
  for (let t = 0; t < 20; t++) {
    errors = (await cdp.send("Page.getInstallabilityErrors")).installabilityErrors.map((e) => e.errorId);
    if (!errors.length) break;
    await page.waitForTimeout(500); // waits on purpose (no event): Chromium tells installability only when asked, with no event to wait on
  }
  check(!errors.length, "once asked for, the site is installable" + (errors.length ? ": " + errors.join(", ") : ""));
  await page.keyboard.press("Escape");

  // a root of someone's own, running the first study's code, opened while online
  await device.visits(`/app/?study=${second.key}`, { in: page, until: "none" });
  await page.waitForFunction(() => document.querySelector("#title")?.textContent === "Second lab" && /^Ready/.test(document.querySelector("#status").textContent), null, { timeout: BOOT });
  await idle(page);

  // req/shell/offline/default: the network goes
  // the page's requests failing while the network is gone
  await expecting(NETWORK_GONE, async () => {
    await ctx.setOffline(true); down = true;
    const reached = await page.evaluate(() => fetch("https://cdn.jsdelivr.net/pyodide/v314.0.7/full/pyodide-lock.json?offline-probe").then(() => true, () => false));
    check(!reached, "offline, nothing the cache lacks is reached, the service worker's own downloads included");
    await device.visits("/app/teststudy", { in: page, until: "none" });
    await orMissed(page.waitForFunction(() => document.querySelector("#title")?.textContent, null, { timeout: STEP }));
    check(!!(await page.textContent("#title")), "offline, the page opens at its address: " + (await page.textContent("#title")));
    await count(page); await counted(RUN);
    check(true, "offline, the Python already on this device runs");
    check(await page.isVisible("#sb-online .off"), "the status bar's online icon shows offline");
    check(/offline/i.test(await page.getAttribute("#sb-net", "data-help")), "its tooltip says the page is offline: " + (await page.getAttribute("#sb-net", "data-help")));
    // going offline leaves the resources block folded (req/shell/status-bar/resources): the network is a hover away
    await page.hover("#sb-res-icon");
    await page.click("#sb-net");
    check(await page.evaluate(() => document.querySelector("#usage-dlg").open && document.querySelector("#usage-dlg").dataset.tab === "network"), "clicking it still opens the Network tab");
    check(/offline/i.test(await page.textContent("#net-total")), "whose total says the page is offline: " + (await page.textContent("#net-total")));
    await page.keyboard.press("Escape");
    check(await page.$eval("#study-request", (a) => a.getAttribute("aria-disabled") === "true" && /offline/i.test(a.dataset.help)), "Add my Study is held, its tooltip saying why");
    // the avatar's menu: a held action struck through in red beside the offline icon, not dimmed
    await page.click("#user-menu summary");
    const held = await page.$eval("#report-problem", (b) => { const c = getComputedStyle(b), m = b.querySelector(".offline-mark");
      return { line: c.textDecorationLine, red: c.textDecorationColor !== c.color && c.textDecorationColor === getComputedStyle(document.querySelector("#sb-online .off")).color,
        opacity: c.opacity, mark: !!m && m.getBoundingClientRect().width > 0 && m.innerHTML === document.querySelector("#sb-online .off").innerHTML, off: b.getAttribute("aria-disabled") }; });
    check(held.line === "line-through" && held.red && held.opacity === "1" && held.mark && held.off === "true", "in the avatar's menu a held action is struck through in red, the offline icon beside it", held);
    check(await page.$eval("#open-settings", (b) => getComputedStyle(b).textDecorationLine === "none" && !b.querySelector(".offline-mark")), "and one that needs no network is plain");
    await shot(page, "menu-offline");
    await page.click("#who-avatar");
    check(!(await page.$eval("#user-menu", (m) => m.open)), "a click on the menu's avatar closes it");
    // a click on it opens nothing
    const popups = [], heard = (p) => popups.push(p);
    page.on("popup", heard);
    await page.evaluate(() => document.querySelector("#study-request").click());
    await idle(page);
    page.off("popup", heard);
    check(!popups.length && !(await page.$eval("#request-dlg", (d) => d.open)), "offline, Add my Study opens nothing");
    await shot(page, "offline-page");

    // the addresses the site redirects online lead where it would: the app's with no slash, a study's with one
    for (const [from, to] of [["/app", "/app/"], [`/app/${ID}/`, `/app/${ID}`]]) {
      await device.visits(from, { in: page, until: "none" }).catch(() => {});
      await orMissed(page.waitForFunction(() => window.$ && $("#title").textContent, null, { timeout: STEP }));
      const at = new URL(page.url()), styled = await page.evaluate(() => [...document.styleSheets].some((s) => s.cssRules.length)).catch(() => false);
      check(at.origin === origin && at.pathname === to && styled && !!(await page.textContent("#title").catch(() => "")),
        `offline, ${from} opens at ${to}, styled and running: ${page.url()}`);
    }
    await page.waitForFunction(() => window.$ && /^Ready/.test($("#status").textContent), null, { timeout: BOOT });
    check(new URL(page.url()).pathname === `/app/${ID}`, "offline, the prepared study opens");
    await pressDrive(page);
    await orMissed(page.waitForFunction(() => document.querySelectorAll("#remote-list .item").length >= 2, null, { timeout: STEP }));
    const kept = await page.$$eval("#remote-list .item .name", (ns) => ns.map((n) => n.textContent));
    check(kept.includes("stack one.tif") && kept.includes("stack two.tif"), "offline, the Drive dialog lists the images kept here: " + kept.join(", "));
    await shot(page, "offline-drive");
    await page.dblclick('#remote-list .item:has-text("stack two.tif")');
    await orMissed(page.waitForFunction(() => window.shellForTests.page.get("image")?.name === "stack two.tif", null, { timeout: BOOT }));
    check((await page.evaluate(() => window.shellForTests.page.get("image")?.name)) === "stack two.tif", "offline, a kept image opens");

    // req/shell/study/key-and-address: the root opened before, and one never opened here
    await device.visits(`/app/?study=${second.key}`, { in: page, until: "none" });
    await orMissed(page.waitForFunction(() => document.querySelector("#title")?.textContent === "Second lab" && /^Ready/.test(document.querySelector("#status").textContent), null, { timeout: BOOT }));
    await idle(page);
    const again = await page.evaluate((id) => ({ title: document.querySelector("#title").textContent, at: location.pathname + location.search, status: document.querySelector("#status").textContent,
      row: document.querySelector(`#study-list a[data-id="${CSS.escape(id)}"] .name`)?.textContent }), second.key);
    check(again.title === "Second lab" && again.at === `/app/?study=${second.key}` && /^Ready/.test(again.status) && again.row === "Second lab",
      "offline, a study opened here before at its root's address opens there from what this device keeps, and is in the switcher", again);
    await page.click("#user-menu summary");
    await page.click("#manage-storage");
    await idle(page);
    check(!!(await page.$(`#storage-list .group[data-group="study:${second.key}"]`)), "and has its section in the Storage tab");
    await page.keyboard.press("Escape");
    await device.visits(`/app/?study=${never.key}`, { in: page, until: "none" });
    await orMissed(page.waitForFunction(() => document.querySelector("#notice") && !document.querySelector("#notice").hidden, null, { timeout: BOOT }));
    await idle(page);
    const refused = await page.evaluate(() => ({ at: location.pathname + location.search, says: document.querySelector("#notice").hidden ? null : document.querySelector("#notice-text").textContent }));
    check(refused.at === "/app/" && /not open right now/.test(refused.says ?? ""), "offline, one never opened here is refused, the Image Viewer in its place", refused);

    await device.visits(`/app/${OTHER}`, { in: page, until: "none" });
    await orMissed(page.waitForFunction(() => /not on this device/i.test(document.querySelector("#status").textContent), null, { timeout: BOOT }));
    check(/not on this device/i.test(await statusText()) && !/Error/.test(await statusText()) && !(await page.$eval("#status", (e) => e.classList.contains("err"))),
      "offline, a study whose Python is not here says so before any Run, not as an error: " + (await statusText()));
    // its Make Available Offline, opened offline: nothing to read yet, Download held
    await page.click("#user-menu summary");
    await page.click("#manage-storage");
    await page.waitForSelector(`#storage-list .group[data-group="study:${OTHER}"] .make-offline`, { state: "attached", timeout: LOAD });
    await page.$eval(`#storage-list .group[data-group="study:${OTHER}"] .make-offline`, (b) => b.click());
    await page.waitForSelector("#offline-dlg[open]");
    await orMissed(page.waitForFunction(() => /once you are online/.test(document.querySelector("#offline-files").textContent), null, { timeout: STEP }));
    check(/once you are online/.test(await page.textContent("#offline-files")) && (await page.$eval("#offline-go", (b) => b.disabled)),
      "offline, Make Available Offline says the study's folder waits for the network, Download held");
  });
  // the network back: a download the study's Python began as it came back may still meet it gone
  await expecting(NETWORK_GONE, async () => {
    await ctx.setOffline(false); down = false;
    // what Download would then fetch depends on whether the study's Python, loading again meanwhile, is all here yet
    await orMissed(page.waitForFunction(() => /Drive folder holds/.test(document.querySelector("#offline-files").textContent) && document.querySelector("#offline-python").textContent, null, { timeout: NETWORK }));
    check(/Drive folder holds/.test(await page.textContent("#offline-files")) && !!(await page.textContent("#offline-python")),
      "back online, the open Prepare for Offline popup reads the study's folder and counts again: " + (await page.textContent("#offline-files")) + " " + (await page.textContent("#offline-python")));
    await page.click("#offline-close");
    await page.keyboard.press("Escape");
    await orMissed(page.waitForFunction(() => /^Ready/.test($("#status").textContent), null, { timeout: DOWNLOAD }));
    check(/^Ready/.test(await statusText()), "back online, the study whose Python was not here keeps it, with no reload: " + (await statusText()));
  }, { maybe: true });
  // the browser here still says it is online, as on a plane's Wi-Fi: the page notices the site answering again
  await orMissed(page.waitForSelector("#sb-online .off", { state: "hidden", timeout: NETWORK }));
  check(!(await page.isVisible("#sb-online .off")), "back online, the online icon shows online again");
  check(!/offline/i.test(await page.getAttribute("#sb-net", "data-help")), "and the network's tooltip is its own again");
  check(await page.$eval("#study-request", (a) => !a.hasAttribute("aria-disabled")), "back online, Add my Study is offered again");
  check(await page.$eval("#report-problem", (b) => getComputedStyle(b).textDecorationLine === "none" && !b.querySelector(".offline-mark")), "and the menu's held action is plain again");

  // the network goes mid-session while the browser still says it is online (a dead Wi-Fi), the Drive dialog open on
  // the study's index: the page notices by itself, and the dialog follows
  // the study's index, its two stacks kept here and a third never opened
  studyFolder.alsoIndexes([entry(studyFolder.holds({ name: "stack three.tif", mimeType: "image/tiff", bytes: TIFF }), studyFolder.id, [ID])]);
  await device.visits(`/app/${ID}`, { in: page, until: "none" });
  await page.waitForFunction(() => window.$ && $("#title").textContent);
  await pressDrive(page);
  await page.waitForSelector("#remote-dlg[open]");
  await page.waitForFunction(() => document.querySelectorAll("#remote-list .item").length === 3);
  down = true;
  await pastHeartbeat();
  await orMissed(page.waitForSelector("#sb-online .off", { state: "visible", timeout: NETWORK }));
  check(await page.isVisible("#sb-online .off"), "mid-session, with the browser still saying online, the page notices the site not answering");
  // req/shell/drive/dialog: offline, the index kept here, what is not kept here greyed
  const greyed = () => page.evaluate(() => Object.fromEntries([...document.querySelectorAll("#remote-list .item")].map((b) => [b.querySelector(".name").textContent, b.disabled])));
  await orMissed(page.waitForFunction(() => document.querySelector("#remote-list .item:disabled"), null, { timeout: STEP }));
  let g = await greyed();
  check(g["stack three.tif"] === true && g["stack one.tif"] === false && g["stack two.tif"] === false, "the open Drive dialog then greys the image not kept here, the kept ones left to open: " + JSON.stringify(g));
  down = false;
  await pastOfflineRetry();
  await orMissed(page.waitForSelector("#sb-online .off", { state: "hidden", timeout: NETWORK }));
  check(!(await page.isVisible("#sb-online .off")), "and notices it answering again");
  await orMissed(page.waitForFunction(() => document.querySelector("#remote-list .item") && !document.querySelector("#remote-list .item:disabled"), null, { timeout: STEP }));
  g = await greyed();
  check(Object.keys(g).length === 3 && !Object.values(g).some(Boolean), "and every image in the Drive dialog can be opened again: " + JSON.stringify(g));
  await page.keyboard.press("Escape");

  // the network dies as a study opens, the browser saying online all along, one of its Python's files not on this
  // device: that file fails before the page learns the site does not answer, and the page says so once it learns
  const wheels = await page.evaluate(async () => {
    let n = 0;
    for (const name of await caches.keys()) {
      const c = await caches.open(name);
      for (const q of await c.keys()) if (/\/vendor\/[^/]+\.whl$/.test(new URL(q.url).pathname)) { await c.delete(q); n++; }
    }
    return n;
  });
  unanswered = held(); down = true;
  await expecting(NETWORK_GONE, async () => {
    const failing = orMissed(page.waitForEvent("console", { predicate: (m) => /not kept yet/.test(m.text()), timeout: BOOT }));
    await device.visits(`/app/${OTHER}`, { in: page, until: "none" });
    const told = await failing;
    check(wheels > 0 && !!told && !(await page.isVisible("#sb-online .off")), `a file of the study's Python (${wheels} taken off this device) fails while the page still takes the network as there`);
    unanswered.release();
    await orMissed(page.waitForFunction(() => /not on this device/i.test(document.querySelector("#status").textContent), null, { timeout: LOAD }));
    check(/not on this device/i.test(await statusText()) && !(await page.$eval("#status", (e) => e.classList.contains("err"))),
      "once the page learns the site does not answer, it says the study's Python is not here, not as an error: " + (await statusText()));
    unanswered = null; down = false;
    await pastOfflineRetry();
    await orMissed(page.waitForFunction(() => /^Ready/.test(document.querySelector("#status").textContent), null, { timeout: BOOT }));
    check(/^Ready/.test(await statusText()), "and the site answering again, it keeps that file and says Ready: " + (await statusText()));
    await orMissed(page.waitForSelector("#sb-online .off", { state: "hidden", timeout: NETWORK }));
  });

  // a release lands while the page is offline: back online, the icon says so at once, not once the new copy is in
  down = true;
  await pastHeartbeat();
  await orMissed(page.waitForSelector("#sb-online .off", { state: "visible", timeout: NETWORK }));
  release = true; down = false;
  const back = Date.now();
  await pastOfflineRetry();
  await orMissed(page.waitForSelector("#sb-online .off", { state: "hidden", timeout: LOAD }));
  check(!(await page.isVisible("#sb-online .off")), `back online with a release to copy, the online icon shows online within seconds (${Date.now() - back} ms)`);
} catch (e) {
  console.error("status: " + (await statusText().catch(() => "(no page)")));
  throw e;
} finally {
  await device.close(); await browser.close(); server.close();
}
