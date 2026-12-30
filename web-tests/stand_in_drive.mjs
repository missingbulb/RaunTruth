// The Data Management drivers' Drive and the page that reaches it: on the Drive fake, the folder ROOT (the files of a
// directory on disk, and its subdirectories as subfolders) shared with anyone with the link, read by the site's key and
// the signed-in user's token alike; the site approved for ROOT alone, and for the folders and files the page makes;
// TestStudy given ROOT as its root; a stand-in worker answering ANSWERS
// (tests/test_study_runs.py), which keeps the last file it was handed as self.lastOpen (the page reads and shows
// images itself), and answers the calls of a study ANSWERS' live names from that study's own Python (study_calls.py),
// a run asked before of the same image answered from the folder ANSWERS' kept names, where it names one. Exits 2 when it cannot run.
import { spawn } from "node:child_process";
import { createHash } from "node:crypto";
import { fileURLToPath } from "node:url";
import fs from "node:fs";
import path from "node:path";
import { serveSite } from "./site_server.mjs";
import { mustHold } from "./checks.mjs";
import { folderImages, moveToData } from "./folder_index.mjs";

import { cutShort } from "./page_errors.mjs";
import { pw, launch } from "./harness.mjs";
import { world, standInWorker } from "./world.mjs";
import { SCOPES } from "./fakes/google_sign_in.mjs";
import { settingsOf } from "./fakes/google_drive.mjs";
import { studies as studiesOf } from "./fakes/studies.mjs";

// uploaded(file): each file the page creates or replaces, {name, bytes}; editHistory: its pages open with the Edit History window
// shown; members: emails Drive's sharing lets read ROOT
// (and what it holds, until a folder has readers of its own), which then no longer shares it with anyone with the link
// rooted: see inList below; pageError(e): what a page's uncaught error does, in place of ending the run; runs: what a
// study's run answers, by its id, for a study whose Python the test stands in for with an answer of its own
export async function standIn({ answers, studies, rootDir, uploaded = () => {}, gt = true, members, rooted: inList = false, pageError, editHistory = false, runs = {} }) {
  const repo = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
  const EMAIL = "tester@example.com";
  // the studies' own Python, for the live studies' calls: one request a line, answered in turn
  // python.hold = () => promise: an answer of the study's Python kept back until the promise settles (held.mjs)
  const python = { hold: () => null };
  let py = null;
  const waiting = [], { kept } = JSON.parse(fs.readFileSync(answers, "utf8"));
  const ask = (body) => new Promise((ok) => {
    if (!py) {
      py = spawn("python3", [path.join(repo, "web-tests", "study_calls.py")], { stdio: ["pipe", "pipe", "inherit"] });
      let buf = "";
      py.stdout.on("data", (d) => { buf += d; for (let n; (n = buf.indexOf("\n")) >= 0; buf = buf.slice(n + 1)) waiting.shift()(buf.slice(0, n)); });
    }
    waiting.push(ok); py.stdin.write(body.replace(/\n/g, " ") + "\n");
  });
  // a stage works on the run before it in the study's own process: one answered from kept is run there first
  let untold = null;
  const asked = async (body) => {
    if (!kept) return ask(body);
    if (JSON.parse(body).action !== "run") {
      if (untold) { const run = untold; untold = null; await ask(run); }
      return ask(body);
    }
    const at = path.join(kept, createHash("sha256").update(body).digest("hex") + ".json");
    if (fs.existsSync(at)) { untold = body; return fs.readFileSync(at, "utf8"); }
    untold = null;
    const said = await ask(body);
    if (!JSON.parse(said).error) { fs.writeFileSync(`${at}.${process.pid}`, said); fs.renameSync(`${at}.${process.pid}`, at); }
    return said;
  };
  const body = (q) => new Promise((ok) => { const chunks = []; q.on("data", (c) => chunks.push(c)).on("end", () => ok(Buffer.concat(chunks).toString())); });
  const { origin, server } = await serveSite({
    "/py": async (q) => {
      if (q.method !== "POST") return null;
      const said = await asked(await body(q));
      await python.hold();
      return { type: "application/json", body: said };
    },
    "/web/worker.js": standInWorker({ runs }),
    // the host lets the service worker serve the app's address itself, as _headers says (dev/tools/build/build.py)
    "/web/sw.js": () => ({ file: path.join(repo, "web", "sw.js"), headers: { "Service-Worker-Allowed": "/web" } }),
    "/web/vendor/wheels.json": "[]",
    "/web/answers.json": { file: answers },
  });

  const browser = await launch(pw), w = world(browser, origin), { drive, google } = w;
  const tester = w.user(EMAIL).named("Tester");
  drive.uploaded = uploaded;

  // the Drive fake, ROOT its folder: {id, name, parent, folder, bytes, mine, props, modified}; Drive's clock moves a
  // second each write
  const FILES = drive.files;
  const root = w.folder("Study folder one", { id: "dmrootfolder00000001" }).public(), ROOT = root.id;
  const add = (dir, folder) => {
    for (const name of fs.readdirSync(dir).sort()) {
      const p = path.join(dir, name);
      if (fs.statSync(p).isDirectory()) add(p, folder.folder(name)); else folder.holds({ name, bytes: fs.readFileSync(p) });
    }
  };
  add(rootDir, root);
  if (members) root.readableBy(...members);
  const SUB = FILES.find((f) => f.folder && f.parent === ROOT)?.id ?? null;
  // gt: the study set up, its study file in ROOT, the page's own as its set-up wrote it
  if (gt) {
    root.saysStudy({ data: null }, { id: "dmsettings00000000001" });
    // and its index of the images ROOT and its subfolders hold, as Study Setup builds it (req/shell/data/index)
    const images = FILES.filter((f) => f.folder && f.parent === ROOT).flatMap((f) => folderImages(FILES, f.id, f.name));
    const all = [...folderImages(FILES, ROOT, "Study folder one"), ...images];
    if (all.length) root.indexes(all);
  }
  const settings = root.studyFile();
  // the study file's keys changed, as the owner's Study Setup would have written them (the marks, the stage), the rest kept;
  // an index or tags given go to the index file it names
  const studyFile = ({ index, tags, ...changes }) => {
    if (index || tags) root.holdsIndex(index, tags);
    return root.saysStudy(changes);
  };
  // the folders Drive lets the user only view
  const viewOnly = drive.viewOnly;
  // the folders shared with the signed-in user alone, not "Anyone with the link": the site's key reads neither them nor what they hold
  const hidden = drive.hidden;
  // who Drive's sharing lets write to ROOT, which makes them its study manager (req/shell/data/roles)
  tester.manages(ROOT);
  const writers = drive.writers.get(ROOT);
  // the folders the page shared with anyone with the link, every write it made, Drive's own small pictures it asked
  // for, and the files replaced keeping the version they replace forever
  const sharedOut = drive.shared, writes = drive.writes, thumbs = drive.thumbs, keptForever = drive.keptForever;

  // the deploy with a Google key and client; TestStudy, and every other study with a root, given ROOT as its
  // root, and the list of studies the test's own
  w.site.withGoogle();
  for (const id of fs.readdirSync(path.join(repo, "studies"))) {
    const json = path.join(repo, "studies", id, "study.json");
    if (fs.existsSync(json) && JSON.parse(fs.readFileSync(json, "utf8")).root) w.studies.rootedAt(id, ROOT);
  }
  w.studies.rootedAt("teststudy", ROOT);
  if (studies) w.studies.editList(() => JSON.parse(fs.readFileSync(studies, "utf8")));
  // inList: the list of studies names ROOT as each rooted study's root, so that Drive's sharing of it decides who is a member (shell/study/members)
  // (TestStudy, which the site never publishes, is put in it rooted)
  if (inList) w.studies.editList((list) => (Array.isArray(list) ? [...list.map((m) => (m.root || m.id === "teststudy" ? { ...m, root: ROOT } : m)), ...(list.some((m) => m.id === "teststudy") ? [] : [{ id: "teststudy", title: "TestStudy", stage: "Develop", root: ROOT }])] : list));

  // a real study opened on ROOT finds there the settings file the Drive fake gives its own root, with what the test's
  // study says of its channels, article and ground truth's areas and ring over it; its stage where the file names none
  const ownSettings = (id, study = {}) => {
    const own = settingsOf(id);
    if (!own) return;
    const { areas, ring } = study.groundTruth ?? {};
    root.saysStudy({ channels: study.channels ?? own.channels, article: study.article ?? own.article,
      truth: { ...own.truth, ...(areas !== undefined ? { areas } : {}), ...(ring !== undefined ? { ring } : {}) },
      stage: study.stage ?? root.study()?.stage ?? own.stage });
  };

  const close = async () => { await browser.close(); server.close(); py?.kill(); };
  const done = async (code) => { await close(); process.exit(code); };
  // a page or a check gone wrong ends the run

  // scopes: what the signed-in user's token may do, in place of all the site asks; email: who is signed in, in place
  // of the study's study manager; cached: Cache Storage entries kept before the page opens, [{cache, url, bytes, headers}],
  // the page's window.worldCached settling once they are; seed: browser keys kept before the page opens, over the sign-in and the welcome
  // popup's answer; id: the study opened, TestStudy unless named; study: what its study.json says otherwise for this
  // page (its stage, say: a real study's is the one ROOT's study file names); scale: the screen's pixels per CSS pixel; prepare(ctx): routes of a driver's own, taking
  // precedence over these; keepSettings: the settings an earlier visit saved to Drive, kept; viewport: the window's
  // size; name: the signed-in user's, picture: the address of theirs, or none; until: when their token runs out, in place of an hour on, or tokenLeft: in how
  // many ms from now (below 0: run out already); learned: what the
  // page last learned from Google for them, kept with the sign-in; welcome: the welcome
  // popup not yet answered, as on a first visit; directory: the study list's settings files read before (world.mjs's
// keepsStudyDirectory), true for none known; setup: the study's Study Setup page, not the study; at: an address
  // opened in place of the study's own, its caller waiting for what it shows; arranging(device): what the world's device
  // (world.mjs) is told besides, before it opens
  // each page open() opened, by the device it was opened on
  const devices = new WeakMap();
  async function open(signedIn, { scopes, email, seed = {}, cached = [], id = "teststudy", study, prepare, scale = 1, keepSettings = false,
    viewport, name = "Tester", picture = null, until, tokenLeft, learned, welcome = false, setup = false, at, directory, arranging } = {}) {
    // each visit a user whose Drive holds no settings of the site's yet, unless keepSettings: what an earlier visit saved
    if (!keepSettings) for (const { owner } of [...google.settings]) google.savedSettings(owner, null);
    const device = w.device().with({ deviceScaleFactor: scale, ...(viewport ? { viewport } : {}) }).keeps(seed);
    for (const { cache, ...entry } of cached) device.keepsCached(cache, [entry]);
    if (editHistory) device.withEditHistoryShown();
    if (directory) device.keepsStudyDirectory(directory === true ? {} : directory);
    const who = (email && email !== EMAIL) || name !== tester.name ? { email: email || EMAIL, name, picture, scopes: SCOPES } : tester;
    if (signedIn && !("rauntruth-google-sign-in" in seed)) device.signedInAs(who, { scopes, learned, ...(until ? { tokenLeft: until - Date.now() } : tokenLeft !== undefined ? { tokenLeft } : {}) });
    // the welcome popup answered before, and remembered (req/shell/account/welcome), unless a first visit
    device.welcomed(welcome || "rauntruth-welcome" in seed ? null : signedIn ? "google" : "anonymous");
    if (arranging) arranging(device);
    const ctx = await device.context();
    if (study) studiesOf(ctx).edit(id, (m) => ({ ...m, ...study }));
    ownSettings(id, study);
    if (prepare) await prepare(ctx);
    const page = await ctx.newPage();
    page.on("pageerror", async (e) => { if (cutShort(e)) return; if (pageError) return pageError(e); console.error("page error: " + e.message); await done(1); });
    devices.set(page, device);
    if (at) return device.visits(at.slice(origin.length), { until: "none" });
    return setup ? device.opensSetup(id) : device.opens(id);
  }


  // the address a page of open()'s shows, visited again in that page by its device, as after pressing Enter in its
  // address bar; until as world.mjs's visits()
  const visitedAgain = (page, { until = "ready" } = {}) => {
    const at = new URL(page.url());
    return devices.get(page).visits(at.pathname + at.search, { in: page, until });
  };

  // Study Setup (req/setup/page) opened (on) from the study's Manage this study, or left by the avatar's menu for the study again, the page then showing it
  async function dataManagement(page, on = true) {
    await page.click("#user-menu summary");
    await page.waitForSelector("#open-setup:not([hidden])");
    const now = await page.evaluate(() => document.documentElement.dataset.page === "setup");
    if (now === on) return void (await page.click("#user-menu summary"));
    // the button opens Study Setup in a new page, which a driver that goes on in this one reaches by its address; leaving stays in the page
    if (on) { const to = await page.evaluate(() => document.querySelector("#open-setup").href); await devices.get(page).visits(to.slice(origin.length), { in: page, until: "none" }); }
    else await Promise.all([page.waitForNavigation(), page.click("#open-setup")]);
    await page.waitForFunction(() => document.querySelector("#status").textContent.startsWith("Ready"));
    if (on) await page.waitForFunction(() => document.documentElement.dataset.mode === "data");
  }

  // the device a page of open()'s was opened on, for the world's changes made on it (world.mjs)
  const deviceOf = (page) => devices.get(page);

  // the images in ROOT moved into a data folder of their own, which the study file lists and only these users may write; its id
  const imagesInData = (...writers) => moveToData({ w, drive, root, ROOT, writers });
  // the studies' own Python holding each answer back until the promise hold() gives settles (held.mjs), or none held: null
  const pythonHolds = (hold) => { python.hold = hold ?? (() => null); };

  return { w, tester, root, drive, google, python, pythonHolds, imagesInData, ROOT, FILES, SUB, settings, studyFile, hidden, writers, writes, keptForever, viewOnly, sharedOut, thumbs, open, visitedAgain, deviceOf, dataManagement, check: mustHold, done, close, origin, EMAIL };
}
