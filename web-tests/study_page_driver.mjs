// Drives the page (web/) in headless Chromium on TestStudy, with a stand-in worker answering from
// ANSWERS (what TestStudy's own Python answers, written by tests/test_study_runs.py), and checks that the
// shell runs the study the address names: its title, panels, channel and Python calls, its drawing on the
// image, and none of another study's panels; that a study's path opens it and an old ?study= address is
// rewritten to that path; that the bare address opens the Image Viewer, whose empty right bar gives its
// room to the image; and that the header's switcher lists the studies in STUDIES (the build's list), each with
// its stage as a bordered label and no tick, marks the one on show for assistive tech, finds one by search, and swaps studies in place: no reload, the open image unloaded, the
// leaving study's panels and listeners gone, back and forward too; and that the tab's icon is the study's own, or
// the app's for a study naming none (req/shell/site/icons).
// Then the same with the real worker (web/worker.js), Pyodide served from the copy installed beside the
// tests, since TestStudy needs none of its packages: Python not started until Count, then handed the file's own
// bytes, and a channel hidden changing nothing it counts (req/shell/python/on-run, req/shell/python/file-bytes). Prints what it saw; exits 1 on a failure, 2 when it
// cannot run.
//   node web-tests/study_page_driver.mjs ANSWERS IMAGE.png STUDIES
// How it works: on Chromium a DevTools session counts the listeners on the shell's own objects, an init script wraps the
// Worker to record the bytes the page hands it, and the page's work is read through the shell's test surface; the rest
// arranges, acts and reads through the world.
import { fromScratch, unsettled, held as holding, expecting, NETWORK_GONE, world, orMissed, idle, look, act } from "./world.mjs";
import { EARLY } from "./early_messages.mjs";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";
import fs from "node:fs";
import path from "node:path";
import { ENGINE } from "./engine.mjs";
import { cutShort } from "./page_errors.mjs";
import { settingsOf } from "./fakes/google_drive.mjs";
import { NAME } from "../web/shell/stages.js";
import { pw, launch } from "./harness.mjs";
import { asksWhereToSave, filePicker } from "./fakes/file_picker.mjs";
import { cdnHolds } from "./fakes/cdn.mjs";
import { serveSite, AS_SERVED } from "./site_server.mjs";
import { STEP, BOOT } from "./deadlines.mjs";

const [answers, image, studies] = process.argv.slice(2);
let pyodide;
const require = createRequire(import.meta.url);
try { pyodide = path.dirname(require.resolve("pyodide/pyodide.mjs", { paths: [path.dirname(fileURLToPath(import.meta.url))] })); } catch {
  console.error("no pyodide: npm i --prefix web-tests pyodide@314.0.7"); process.exit(2);
}
let stub = true;
// the files slow to arrive, each held until the test lets it go: path → its hold
const slow = {};
// the switcher's titles, as the build lists the studies
// what the switcher offers a visitor signed in, on whose list every study the build lists is (req/shell/study/own-list) and whose Google can
// read each one's root (shell/study/members): those with no root, the Image Viewer among them, before the others, each by title
const offered = JSON.parse(fs.readFileSync(studies, "utf8")), rooted = offered.filter((m) => m.root),
  byTitle = (list) => list.map((m) => m.title).sort((a, b) => a.localeCompare(b)), titles = [...byTitle(offered.filter((m) => !m.root)), ...byTitle(rooted)];

// answers every request the way web/worker.js does with TestStudy's Python, from answers.json
const STAND_IN = `
const A = await (await fetch("answers.json")).json();
const bytes = (b64) => Uint8Array.from(atob(b64), (c) => c.charCodeAt(0));
const first = new URL(location.href).searchParams.get("study");
if (A.ready[first]) postMessage({ type: "ready", info: A.ready[first] });
onmessage = ({ data: m }) => {
  if (m.type === "study") postMessage({ type: "ready", info: A.ready[m.id] });
  else if (m.type === "open") { const images = bytes(A.images); postMessage({ type: "opened", meta: A.opened, images }, [images.buffer]); }
  else if (m.type === "call") { const b = bytes(A.mask); postMessage({ type: "result", action: m.action, meta: A.count, bytes: b, echo: m.echo }, [b.buffer]); }
};`;
const MODULE = "/studies/teststudy/web/teststudy.js", CHOSEN = "/studies/viewer/study.json";
const slowly = async (q, u) => { if (slow[u]) await slow[u].hold(); return AS_SERVED; };
const { origin, server } = await serveSite({
  "/web/worker.js": () => (stub ? EARLY + STAND_IN : AS_SERVED),
  // the build's list of vendored wheels, which TestStudy needs none of
  "/web/vendor/wheels.json": "[]",
  "/web/answers.json": { file: answers },
  "/web/studies.json": { file: studies },
  [MODULE]: slowly,
  [CHOSEN]: slowly,
});

const browser = await launch(pw), w = world(browser, origin);
w.studies.fromThisComputer("teststudy");
w.site.withGoogle();
// a visitor signed in with Google, whose Google can read every study's root (shell/study/members)
const tester = w.user("tester@example.com").named("Tester");
const problems = [];
const done = async () => { await browser.close(); server.close(); for (const p of problems) console.error(p); process.exitCode = problems.length ? 1 : 0; };
const device = w.device().signedInAs(tester).listsStudies(...rooted.map((m) => m.id)).with({ acceptDownloads: true }), ctx = await device.context();
ctx.on("weberror", (e) => { if (!cutShort(e.error())) problems.push("page error: " + e.error().message); });
// Python's files kept in the background are the page's work while they come, which a test's idle() waits for
const keeping = holding();
cdnHolds(ctx, (href) => (href.endsWith("/pyodide-lock.json") ? keeping.hold() : null));
try {
  const page = await device.visits("/web/index.html?study=teststudy");
  await keeping.asked;
  if (!(await look(page, () => window.shellForTests.work.doing.includes("Python's files kept")))) problems.push("Python's files kept in the background are not counted as the page's work");
  keeping.release();
  const seen = await look(page, () => ({
    title: document.title, h1: document.querySelector("#title").textContent,
    channels: [...document.querySelectorAll("#channels label")].map((l) => l.textContent), accept: document.querySelector("#file").accept,
    other: [...document.querySelectorAll("link[rel=stylesheet]")].some((l) => /\/studies\/(?!teststudy\/)/.test(l.getAttribute("href"))), path: location.pathname, icon: document.querySelector("#favicon").href,
  }));
  console.log(JSON.stringify(seen));
  if (seen.title !== "TestStudy" || seen.h1 !== "TestStudy") problems.push("the page does not carry the study's title");
  if (!seen.icon.endsWith("/studies/teststudy/web/icon.svg")) problems.push("the tab's icon is not the study's own: " + seen.icon);
  // no image is open yet, so no channel rows (req/shell/channels/rows)
  if (seen.channels.length || seen.accept !== ".png") problems.push("the page lists channels before an image, or the study's file types are not the page's");
  if (seen.other) problems.push("another study's stylesheet is on the page");
  if (seen.path !== "/web/teststudy") problems.push("the old ?study= address was not rewritten to the study's path: " + seen.path);
  await look(page, () => { window.stayed = true; });
  const menu = () => look(page, () => ({
    items: [...document.querySelectorAll("#study-list a")].map((a) => a.querySelector(".name").textContent + (a.getAttribute("aria-current") ? "*" : "")),
    right: !!document.querySelector("#right, #gutter-right"),
  }));
  const testStudyMenu = await menu();
  console.log(JSON.stringify(testStudyMenu));
  if (testStudyMenu.items.join() !== titles.map((t) => (t === "TestStudy" ? t + "*" : t)).join()) problems.push("the switcher does not list the listed studies, or marks one not on show: " + testStudyMenu.items);
  if (testStudyMenu.right) problems.push("the page still has a right bar");
  // req/shell/header: each row ends in its study's stage, a small bordered label in its colour no wider than its
  // word; a study with no stage shows none; the icons lined up; room to the row's right edge, and no tick on the one on show
  const rowsLook = await look(page, () => [...document.querySelectorAll("#study-list a")].map((a) => {
    const t = a.querySelector(".stage-tag"), shown = t && t.textContent && getComputedStyle(t).visibility !== "hidden" ? t : null, cs = shown && getComputedStyle(shown);
    const on = [...a.children].filter((c) => c.offsetParent), icon = a.querySelector(".study-icon:not([hidden])");
    return { id: a.dataset.id, stage: shown ? shown.dataset.stage : null, name: shown ? shown.textContent : null, border: cs && cs.borderTopStyle !== "none" && parseFloat(cs.borderTopWidth) > 0 && cs.borderTopColor,
      small: cs && parseFloat(cs.fontSize) <= 10, last: !shown || on[on.length - 1] === shown,
      snug: !shown || shown.getBoundingClientRect().width <= shown.textContent.length * 8 + 16, iconLeft: icon && Math.round(icon.getBoundingClientRect().left),
      room: on.length && a.getBoundingClientRect().right - on[on.length - 1].getBoundingClientRect().right, tick: !!a.querySelector(".tick, .tick-icon") };
  }));
  console.log(JSON.stringify(rowsLook));
  const colours = new Set(rowsLook.map((r) => r.border));
  for (const listed of offered) {
    // a rooted study's stage is its settings file's, which the directory reads over the build's Setup (shell/study/directory)
    const s = { ...listed, stage: settingsOf(listed.id)?.stage ?? listed.stage };
    const r = rowsLook.find((x) => x.id === s.id) || {};
    if (s.stage === null ? r.stage !== null : r.stage !== s.stage || r.name !== NAME[s.stage] || !r.border || !r.small || !r.last || !r.snug) problems.push(`the switcher does not label ${s.id} with its stage, ${s.stage}, by its shown name, last, small, snug and bordered: ${JSON.stringify(r)}`);
    // to within the sub-pixel Firefox lays out in
    if (!(r.room >= 8 - 0.01)) problems.push(`the switcher's ${s.id} row leaves ${r.room} px at its right, not 8`);
    if (r.tick) problems.push(`the switcher's ${s.id} row carries a tick`);
  }
  if (new Set(rowsLook.map((r) => r.iconLeft)).size !== 1) problems.push("the switcher's icons do not line up: " + rowsLook.map((r) => r.iconLeft));
  if (new Set(rowsLook.map((r) => r.stage).filter(Boolean)).size > 1 && colours.size < 2) problems.push("the stages' labels are all one colour: " + [...colours]);
  // each study's own icon beside its title, loaded; the generic one for a study naming none
  await page.waitForFunction(() => [...document.querySelectorAll("#study-list img")].every((i) => i.complete));
  const icons = await look(page, () => [...document.querySelectorAll("#study-list a")].map((a) => {
    const img = a.querySelector("img.study-icon");
    return { id: a.dataset.id, src: img && !img.hidden && img.naturalWidth ? new URL(img.src).pathname : null, generic: a.querySelector("svg.study-icon:not([hidden])") instanceof SVGSVGElement };
  }));
  console.log(JSON.stringify(icons));
  // the control showing the study on show carries its icon too: its own, loaded, or the generic one
  const headIcon = async (want) => {
    const shown = () => {
      const img = document.querySelector("#study-menu summary img.study-icon:not([hidden])");
      if (img) return img.complete && img.naturalWidth ? new URL(img.src).pathname : "loading";
      const svg = document.querySelector("#study-menu summary svg.study-icon:not([hidden])");
      return svg instanceof SVGSVGElement ? "generic" : "none";
    };
    const got = () => look(page, shown);
    await orMissed(page.waitForFunction(new Function("want", `return (${shown})() === want`), want, { timeout: STEP }));
    const seen = await got();
    if (seen !== want) problems.push(`the switcher's control shows ${seen}, not ${want}`);
  };
  await headIcon("/studies/teststudy/web/icon.svg");
  for (const s of offered) {
    const got = icons.find((i) => i.id === s.id) || {};
    const want = s.icon ? `/studies/${s.id}/${s.icon}` : null;
    if (got.src !== want || got.generic === !!s.icon) problems.push(`the switcher shows ${s.id} with ${got.src || (got.generic ? "the generic icon" : "no icon")}, not ${want || "the generic icon"}`);
  }
  await page.setInputFiles("#file", image);
  await page.waitForFunction(() => !document.querySelector("#run").disabled);
  await fromScratch(page, "#run", { edit: false });
  const base = await look(page, () => [document.querySelector("#base").width, document.querySelector("#base").height]);
  if (base.join() !== "80,60") problems.push(`the viewer drew ${base} for an 80 x 60 image`);
  const opened = await look(page, () => [...document.querySelectorAll("#channels label")].map((l) => l.textContent).join());
  if (opened !== "Grey") problems.push("the opened image's channels are not the study's: " + opened);
  await page.waitForFunction(() => /pixels/.test(document.querySelector("#fx-result").textContent));
  const result = await look(page, () => [document.querySelector("#fx-result").textContent, !!document.querySelector('#overlay g[data-layer="fx"] #fx-mask')]);
  console.log(result[0]);
  if (result[0] !== "400 pixels above the threshold" || !result[1]) problems.push("the call's answer did not reach the study, or its layer was not drawn");
  // req/shell/summary/download: the study's summary, handed to the shell as data, saved as the shell's one CSV
  if (!(await page.isVisible("#summary-dl"))) problems.push("Download Summary is not offered once the study set its summary");
  else {
    const [dl] = await Promise.all([page.waitForEvent("download"), page.click("#summary-dl")]);
    const csv = fs.readFileSync(await dl.path(), "utf8").trim().split("\n");
    console.log(dl.suggestedFilename(), csv);
    if (dl.suggestedFilename() !== path.basename(image).replace(/\.[^.]*$/, "") + "_summary.csv") problems.push("the summary's file is named " + dl.suggestedFilename());
    if (await asksWhereToSave(page) && filePicker(page.context()).saving.offered !== dl.suggestedFilename()) problems.push("Download Summary did not ask where to save, offering its name: " + JSON.stringify(filePicker(page.context()).saving));
    if (csv[0] !== "image,study,counted_over,measurement,unit,value,n,mean,sd,median,min,max") problems.push("the summary's columns are " + csv[0]);
    const name = path.basename(image);
    if (!csv.includes(`${name},TestStudy,the whole image,Pixels above the threshold,pixels,400,,,,,,`)) problems.push("the summary holds no row for the count: " + csv.slice(1));
    if (!csv.some((r) => r.startsWith(`${name},TestStudy,the whole image,Threshold,grey level,128,`))) problems.push("the summary holds no row for the threshold: " + csv.slice(1));
  }

  // the switcher swaps studies in place: found by search, the image unloaded, TestStudy's panels gone
  // the listeners on the shell's own objects, as only Chromium's DevTools count them: null, not counted, in another engine
  const cdp = ENGINE === "chromium" ? await ctx.newCDPSession(page) : null;
  const listeners = async () => {
    if (!cdp) return null;
    let n = 0;
    for (const expression of ["document", "window", "document.querySelector('#scroller')", "document.querySelector('#overlay')"]) {
      const { result } = await cdp.send("Runtime.evaluate", { expression });
      n += (await cdp.send("DOMDebugger.getEventListeners", { objectId: result.objectId })).listeners.length;
    }
    return n;
  };
  const shown = () => look(page, () => ({
    stayed: !!window.stayed, path: location.pathname, title: document.title, h1: document.querySelector("#title").textContent,
    image: !document.querySelector("#stage").hidden && [document.querySelector("#base").width, document.querySelector("#base").height].join(),
    file: document.querySelector("#file-name").textContent, unload: !document.querySelector("#unload").hidden,
    loaded: !!shellForTests.steps.find((p) => p.name === "Load image")?.done, teststudy: !!document.querySelector("#fx-result"),
    css: [...document.querySelectorAll("link[rel=stylesheet]")].map((l) => l.getAttribute("href")).filter((h) => h.includes("studies/")),
    channels: [...document.querySelectorAll("#channels label")].map((l) => l.textContent).join(),
    noHelp: !document.querySelector("#channels .help"), icon: document.querySelector("#favicon").href,
  }));
  await page.click("#study-menu summary");
  const focused = await look(page, () => document.activeElement?.type === "search");
  if (!focused) problems.push("the switcher does not open on its search box");
  const lined = await look(page, () => $("#study-menu .pop").getBoundingClientRect().left - $("#study-menu .caret").getBoundingClientRect().left);
  if (Math.abs(lined) > 1) problems.push(`the switcher's popup does not open under its caret: ${lined} px off`);
  await page.keyboard.type("image");
  const found = await look(page, () => [...document.querySelectorAll("#study-list a")].filter((a) => !a.hidden).map((a) => a.querySelector(".name").textContent).join());
  if (found !== "Image Viewer") problems.push("searching 'image' leaves " + found);
  await page.keyboard.press("Enter");
  await page.waitForFunction(() => document.title === "Image Viewer" && document.querySelector("#busy").hidden && document.querySelector("#status").textContent === "Ready. Load an image.");
  const inViewer = await shown(), alone = await listeners();
  console.log(JSON.stringify(inViewer), "listeners", alone);
  if (!inViewer.stayed) problems.push("switching study reloaded the page");
  if (!inViewer.icon.endsWith("/studies/viewer/web/icon.svg")) problems.push("switching to the Image Viewer did not swap in its icon: " + inViewer.icon);
  if (inViewer.path !== "/web/") problems.push("the Image Viewer's address is not the bare one: " + inViewer.path);
  if (inViewer.image || inViewer.file !== "" || inViewer.unload || inViewer.loaded) problems.push("switching study did not unload the image: " + JSON.stringify(inViewer));
  // the Image Viewer's own, its image browser's (req/viewer/image-browser), stays
  const others = (css) => css.filter((h) => !h.includes("studies/viewer/"));
  if (inViewer.teststudy || others(inViewer.css).length) problems.push("TestStudy left its panels or stylesheet behind: " + inViewer.css);
  // the Image Viewer names no channels, and no image is open to give any: none are listed
  if (inViewer.channels !== "" || !inViewer.noHelp) problems.push("the channels are still the old study's: " + inViewer.channels);
  // the last row opens Add my Study in place (req/shell/study/request-form), the walk study_request_driver.mjs drives
  const request = await look(page, () => {
    const b = document.querySelector("#study-request");
    return b && { text: b.textContent.trim(), tag: b.localName, last: document.querySelector("#study-menu .pop").lastElementChild === b };
  });
  if (!request || request.text !== "Add my Study" || !request.last || request.tag !== "button") problems.push("no Add my Study button at the end of the switcher: " + JSON.stringify(request));
  const viewerMenu = await menu();
  if (viewerMenu.items.join() !== titles.map((t) => (t === "Image Viewer" ? t + "*" : t)).join()) problems.push("the switcher does not mark the study on show: " + viewerMenu.items);
  await headIcon("/studies/viewer/web/icon.svg");

  // into another study by a click, then back: its panels and listeners leave with it
  const other = offered.find((m) => m.id !== "teststudy" && m.id !== "viewer");
  await page.click("#study-menu summary");
  await page.click(`#study-list a[data-id="${other.id}"]`);
  await page.waitForFunction((t) => document.title === t, other.title);
  await page.waitForFunction(() => document.querySelector("#status").textContent !== "Reading the image…" && document.querySelector("#busy").hidden);
  const inOther = await shown();
  console.log(JSON.stringify(inOther), "listeners", await listeners());
  if (inOther.css.some((h) => h.includes("studies/viewer/"))) problems.push("the Image Viewer left its stylesheet behind: " + inOther.css);
  if (!inOther.stayed || inOther.path !== `/web/${other.id}` || inOther.title !== other.title) problems.push(`choosing ${other.title} did not swap it in at /web/${other.id}: ` + JSON.stringify(inOther));
  if (inOther.image || inOther.file !== "") problems.push(`an image opened in ${other.title} after the switch: ` + JSON.stringify(inOther));
  // a summary goes with the study that set it: the other study carries no Download Summary of TestStudy's
  if (await page.isVisible("#summary-dl")) problems.push("Download Summary is still offered after the study that set the summary left");
  if (!inOther.icon.endsWith(`/studies/${other.id}/web/icon.svg`)) problems.push(`switching to ${other.title} did not swap in its icon: ` + inOther.icon);
  await headIcon(`/studies/${other.id}/web/icon.svg`);
  await page.goBack();
  await page.waitForFunction((id) => document.title === "Image Viewer"
    && ![...document.querySelectorAll("link[rel=stylesheet]")].some((l) => l.getAttribute("href").includes(`/studies/${id}/`)), other.id);
  const back = await shown(), after = await listeners();
  console.log(JSON.stringify(back), "listeners", after);
  if (!back.stayed || back.path !== "/web/") problems.push("Back did not return to the Image Viewer in place: " + JSON.stringify(back));
  if (after !== alone) problems.push(`${other.title} left listeners behind: ${after} on the shell, ${alone} before it came`);
  if (others(back.css).length) problems.push(`${other.title} left its stylesheet behind: ` + back.css);
  await page.goForward();
  await page.waitForFunction((t) => document.title === t, other.title);
  if (!(await shown()).stayed) problems.push("Forward reloaded the page");

  // a study's own path opens it fresh
  await device.visits("/web/teststudy", { in: page, until: "none" });
  if (!(await orMissed(page.waitForFunction(() => document.title === "TestStudy")))) problems.push("TestStudy's path does not open TestStudy");
  // the network gone, a study chosen in the switcher cannot come in: the page stays the study it was, at its address, and says so
  await page.waitForFunction(() => /^Ready/.test(document.querySelector("#status").textContent)); await idle(page);
  await expecting(new RegExp(NETWORK_GONE.source + "|Failed to fetch"), async () => {
    await ctx.setOffline(true);
    await page.click("#study-menu summary");
    await page.click("#study-list a >> text=Image Viewer");
    await page.waitForFunction(() => /^Error/.test(document.querySelector("#status").textContent));
    await orMissed(page.waitForFunction(() => document.title === "TestStudy" && !!document.querySelector("#fx-result")));
    const failed = await look(page, () => ({ title: document.title, path: location.pathname, head: document.querySelector("#title").textContent, teststudy: !!document.querySelector("#fx-result"), status: document.querySelector("#status").textContent }));
    console.log("a study chosen offline: " + JSON.stringify(failed));
    if (failed.path !== "/web/teststudy" || failed.title !== "TestStudy" || failed.head !== "TestStudy" || !failed.teststudy) problems.push("a study that could not come in left the page in neither study: " + JSON.stringify(failed));
  });
  await ctx.setOffline(false);
  await device.visits("/web/index.html", { in: page, until: "none" });
  await page.waitForFunction(() => document.title === "Image Viewer");
  if (new URL(page.url()).pathname !== "/web/") problems.push("index.html was not rewritten to the bare address: " + page.url());

  // a study chosen in the switcher while the one the address names is still coming in, its module slow to arrive,
  // waits its turn: the first comes in whole, then leaves for the one chosen, and the page never says Error
  slow[MODULE] = holding(); slow[CHOSEN] = holding();
  const elsewhere = w.device().signedInAs(tester);
  (await elsewhere.context()).on("weberror", (e) => { if (!cutShort(e.error())) problems.push("page error, a study chosen while another came in: " + e.error().message); });
  const early = await elsewhere.opens("teststudy", { until: "none" });
  await slow[MODULE].asked;
  await look(early, () => {
    window.statuses = [];
    new MutationObserver(() => window.statuses.push(document.querySelector("#status").textContent)).observe(document.querySelector("#status"), { childList: true, characterData: true, subtree: true });
  });
  await unsettled(early).click("#study-menu summary");
  await unsettled(early).click("#study-list a >> text=Image Viewer");
  slow[MODULE].release();
  // the first study is in, or its coming in has failed
  await early.waitForFunction(() => /^(Ready|Error)/.test(document.querySelector("#status").textContent));
  await slow[CHOSEN].asked;
  slow[CHOSEN].release();
  const swapped = await orMissed(early.waitForFunction(() => document.title === "Image Viewer" && document.querySelector("#busy").hidden && document.querySelector("#status").textContent === "Ready. Load an image."));
  const chosen = await look(early, () => ({ title: document.title, path: location.pathname, teststudy: !!document.querySelector("#fx-result"),
    errors: window.statuses.filter((t) => /^Error/.test(t)) }));
  console.log("chosen while another came in: " + JSON.stringify(chosen));
  if (!swapped || chosen.path !== "/web/" || chosen.teststudy) problems.push("a study chosen while another was coming in is not the one on show, alone: " + JSON.stringify(chosen));
  if (chosen.errors.length) problems.push("a study chosen while another was coming in made the page say: " + chosen.errors.join(" | "));
  await elsewhere.close();

  delete slow[MODULE]; delete slow[CHOSEN];

  // the real worker: TestStudy's own Python in Pyodide, answering the page
  stub = false;
  const python = w.device().signedInAs(tester).keepsPython(), real = await python.context();
  real.on("weberror", (e) => { if (!cutShort(e.error())) problems.push("page error: " + e.error().message); });
  // each worker the page starts, and the bytes each open hands it, copied before they are transferred
  await real.addInitScript(() => {
    window.__workers = 0; window.__ended = 0; window.__held = [];
    const Base = window.Worker;
    window.Worker = class extends Base {
      constructor(...a) { super(...a); window.__workers++; }
      postMessage(m, t) { if (m?.type === "open") window.__held.push(Array.from(new Uint8Array(m.bytes))); return super.postMessage(m, t); }
      terminate() { window.__ended++; return super.terminate(); }
    };
  });
  const live = await python.visits("/web/index.html?study=teststudy", { until: "none" });
  live.setDefaultTimeout(BOOT);
  await live.waitForFunction(() => /^(Ready|Error)/.test(document.querySelector("#status").textContent));
  const ready = await live.textContent("#status");
  if (!ready.startsWith("Ready")) throw new Error("the real worker did not start: " + ready);
  await live.setInputFiles("#file", image);
  await live.waitForFunction(() => !document.querySelector("#run").disabled);
  if (await look(live, () => window.__workers) !== 0) problems.push("Python started before the first run");
  await fromScratch(live, "#run", { edit: false });
  await live.waitForFunction(() => /pixels/.test(document.querySelector("#fx-result").textContent));
  const said = await live.textContent("#fx-result");
  console.log("real worker: " + said);
  if (said !== "400 pixels above the threshold") problems.push("the real worker answered " + said);
  const held = await look(live, () => window.__held), file = [...fs.readFileSync(image)];
  if (held.length !== 1 || held[0].length !== file.length || held[0].some((b, i) => b !== file[i])) problems.push(`Python was not handed the file as stored: ${held.map((h) => h.length)} bytes, the file ${file.length}`);
  // a second Count is Unload analysis, then Start, the channel hidden between (req/shell/processing/runner)
  await live.click("#annotate-clear");
  await live.waitForFunction(() => window.shellForTests.page.get("analysis") === "none");
  await live.$eval("#show-0", (b) => b.click());
  await fromScratch(live, "#run", { edit: false });
  await live.waitForFunction(() => /pixels/.test(document.querySelector("#fx-result").textContent));
  const hidden = await live.textContent("#fx-result");
  if (hidden !== said) problems.push("with its channel hidden the real worker answered " + hidden);
  // the study opens afresh on the image as the analysis is unloaded, so the file is handed again, but Python is not started again
  if (await look(live, () => window.__workers) !== 1) problems.push("a second Count started Python again");
  const heldBase = await look(live, () => window.__held.length);
  // Unload Python after each run (req/shell/resources-dialog/unload-python): Python, idle, shut down as soon as it is
  // checked; then started again by the next Count, handed the file again, answering as before, and shut down as it ends
  if (await look(live, () => window.__ended) !== 0) problems.push("Python was shut down with Unload Python after each run off");
  await act(live, () => { const c = document.querySelector("#unload-python"); c.checked = true; c.dispatchEvent(new Event("change")); });
  if (await look(live, () => [window.__workers, window.__ended].join()) !== "1,1") problems.push("checked with Python idle, Unload Python after each run did not shut it down at once");
  await live.click("#annotate-clear");
  await live.waitForFunction(() => window.shellForTests.page.get("analysis") === "none");
  await fromScratch(live, "#run", { edit: false });
  await live.waitForFunction(() => /pixels/.test(document.querySelector("#fx-result").textContent));
  const again = await live.textContent("#fx-result");
  await orMissed(live.waitForFunction(() => window.__ended === 2, null, { timeout: STEP }));
  const afterUnload = await look(live, (b) => [window.__workers, window.__ended, window.__held.length - b].join(), heldBase);
  if (again !== said || afterUnload !== "2,2,1")
    problems.push(`with Unload Python after each run, the next Count answered ${again}, workers started, shut down and handed the file: ${afterUnload}`);
} catch (e) {
  problems.push(String(e.message || e));
}
await done();
