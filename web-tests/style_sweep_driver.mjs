// Walks both pages in headless Chromium against the stand-in Google of stand_in_drive.mjs serving ROOT, through the views
// whose looks a stylesheet decides: each study fresh, and with its model on screen both annotating, a verdict given each way, and in view mode;
// Study Setup on each of its tabs; on two views every dialog, menu and popover open one at a time; each in the dark theme, the light, and no theme of
// its own on a light system; with the page's motion on, off, and asked down by the system; at five widths about the
// stylesheet's breakpoints. Once each view is at rest, every element carrying hidden must compute display none (the
// browser's own rule for it loses to any display a stylesheet sets). With OUT, each view's looks are written there, a
// folder of its own holding styles.json (page_styles.mjs) and dom.txt (page_snapshot.mjs), for style_diff.py.
// SHARD, i/n, walks the views that fall to it, so n runs side by side walk them all. Exits 1 on a hidden element
// shown, 2 when it cannot run.
//   node web-tests/style_sweep_driver.mjs ANSWERS STUDIES ROOT SHARD [OUT]
//   node web-tests/style_sweep_driver.mjs fixture        the hidden check, on a page of its own showing one hidden element
//   node web-tests/style_sweep_driver.mjs forced OUT     the forced states' looks of a page of its own, written under OUT
// Each view a person reaches (not the theme, motion and width it is read again in) is read too with its elements under
// forced states and its controls disabled (page_styles.mjs forced), each a view of its own named for the state.
// How it works: a walk of every view a stylesheet decides, in each theme, motion and width, the views falling to its
// shard (SHARD=i/n); at rest every element carrying hidden is read as computing display none. Its looks
// (instruments/page_styles.mjs, page_snapshot.mjs) are only written where OUT is given, for style_diff.py: a recording,
// never compared here.
import fs from "node:fs";
import path from "node:path";
import { styles, still, forced } from "./instruments/page_styles.mjs";
import { snapshot } from "./instruments/page_snapshot.mjs";
import { motion } from "./page_motions.mjs";
import { frames } from "./page_frames.mjs";
import { idle, untilHeard } from "./page_until.mjs";
import { STEP } from "./deadlines.mjs";
import { fallsTo } from "./shards.mjs";
import { aspect } from "./setup_page.mjs";
import { fromScratch } from "./annotating.mjs";
import { panel, panels } from "./page_panel.mjs";
import { moveToData } from "./folder_index.mjs";
import { studyDir, studyDirs } from "./repo_file.mjs";
import { complete } from "../web/storage/study_layout.js";

// the elements carrying hidden that draw all the same: their place in the page, and the display they compute
const shownHidden = (page) => page.evaluate(() => [...document.querySelectorAll("[hidden]")]
  .filter((e) => getComputedStyle(e).display !== "none")
  .map((e) => `${e.localName}${e.id ? "#" + e.id : ""}${[...e.classList].map((c) => "." + c).join("")} (display: ${getComputedStyle(e).display})`));

// the forced states' looks of a view, each written as a view named for its state
const writeForced = async (page, dir) => {
  for (const [state, looks] of Object.entries(await forced(page) ?? {})) {
    fs.mkdirSync(`${dir}~${state}`, { recursive: true });
    fs.writeFileSync(path.join(`${dir}~${state}`, "styles.json"), JSON.stringify(looks));
    fs.writeFileSync(path.join(`${dir}~${state}`, "dom.txt"), "");
  }
};

if (process.argv[2] === "forced") {
  const { pw, launch } = await import("./harness.mjs");
  const browser = await launch(pw), page = await browser.newPage();
  await page.setContent(`<style>@layer base { button { border: 1px solid gray; transition: border-color 1s; }
    button:not(:disabled):hover { border-color: red; } button:active { color: green; } button:focus-visible { outline: 2px solid blue; }
    button:disabled { opacity: .5; } #meter { display: inline-block; } #meter:hover { color: inherit; } }
    @layer motion { :root[data-motion="off"] * { transition: none !important; } }</style><button id="b">a</button><p id="still">b</p><span id="meter">c</span>
    <script>
      // a live figure, as the status bar's resources are: it widens on its own between any two readings
      const read = getComputedStyle, meter = document.querySelector("#meter");
      window.getComputedStyle = (el, pseudo) => { if (el === meter && !pseudo) meter.style.width = meter.offsetWidth + 1 + "px"; return read(el, pseudo); };
    </script>`);
  await writeForced(page, path.join(process.argv[3], "fixture"));
  console.log(JSON.stringify(await page.evaluate(() => ({ motion: document.documentElement.dataset.motion ?? null, disabled: document.querySelector("#b").disabled,
    border: getComputedStyle(document.querySelector("#b")).borderTopColor }))));
  await browser.close();
  process.exit(0);
}

if (process.argv[2] === "fixture") {
  const { pw, launch } = await import("./harness.mjs");
  const browser = await launch(pw), page = await browser.newPage();
  await page.setContent(`<style>.row { display: flex; }</style><div class="row" id="shown" hidden>a</div><div class="row" id="gone" hidden style="display: none">b</div><p id="kept" hidden>c</p>`);
  const shown = await shownHidden(page);
  await browser.close();
  for (const s of shown) console.error("SHOWN: fixture: " + s);
  process.exit(shown.length ? 1 : 0);
}

const { standIn } = await import("./stand_in_drive.mjs");
const [answers, studies, rootDir, shard, out] = process.argv.slice(2);
const REPO = path.join(import.meta.dirname, "..");
const FILES_OF = JSON.parse(fs.readFileSync(answers, "utf8")).files ?? {};
// what its sweep's samples wrote, of each study that has them
const SAMPLED = JSON.parse(fs.readFileSync(answers, "utf8")).sweep ?? {};
// the studies swept with their models, each as its web-tests/style_sweep.json says
const SWEPT = studyDirs(REPO).filter(({ dir }) => fs.existsSync(path.join(dir, "web-tests", "style_sweep.json")))
  .map(({ id, dir }) => ({ id, dir, ...JSON.parse(fs.readFileSync(path.join(dir, "web-tests", "style_sweep.json"), "utf8")) }));
const OF = Object.fromEntries(SWEPT.map((s) => [s.id, s]));
// a study's Python stood in for where its sweep names a run
const runs = Object.fromEntries(await Promise.all(SWEPT.filter((s) => s.runs).map(async (s) => [s.id, (await import(path.join(s.dir, s.runs))).sweepRun(SAMPLED[s.id])])));
const { w, drive, root, ROOT, open: openPage, check, done, origin } = await standIn({ answers, studies, rootDir, runs });
// each view opened with the stage it gives in the study file too: a page of an earlier view may have saved its own there
/** @type {typeof openPage} */
const open = (signedIn, o) => { if (o?.study && "stage" in o.study) root.saysStudy({ stage: o.study.stage }); return openPage(signedIn, o); };
// the images are in a data folder the study lists, which Drive lets the signed-in owner write
moveToData({ w, drive, root, ROOT, writers: ["tester@example.com"] });
// the model schema Study Setup's Models tab reads from the repo on GitHub
w.github.serves("teststudy", { schema: { title: "Test model", description: "version 1 of the format" } });

const WIDTHS = [1250, 1100, 680, 500], HEIGHT = 900;
const shown = [];
let views = 0;

// the page at rest: the pointer off it (unless what is read shows under it), its own work done, nothing moving that ends, and a frame drawn after that
const rest = async (page, pointer = true) => {
  if (pointer) await page.mouse.move(0, 0);
  await idle(page);
  await still(page).catch(async (e) => { throw new Error(`still moving: ${await motion(page)}; ${e.message}`); });
  await frames(page);
};
// one view read: its hidden elements held to display none, and with OUT its looks written
const read = async (page, name, { pointer = true, states = true } = {}) => {
  await rest(page, pointer);
  views++;
  for (const s of await shownHidden(page)) shown.push(`${name}: ${s}`);
  if (!out) return;
  const dir = path.join(out, name);
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(path.join(dir, "styles.json"), JSON.stringify(await styles(page)));
  fs.writeFileSync(path.join(dir, "dom.txt"), (await snapshot(page)).join("\n") + "\n");
  if (states) await writeForced(page, dir);
};
// the view in every theme, motion and width: the page's own attributes set as its settings set them, the system's
// asked of the browser, each put back before the next
const html = (page, fn, arg) => page.evaluate(fn, arg);
const everyWay = async (page, name) => {
  await read(page, name);
  await html(page, () => { document.documentElement.dataset.theme = "light"; });
  await read(page, `${name}~light`, { states: false });
  await html(page, () => { delete document.documentElement.dataset.theme; });
  await read(page, `${name}~system-light`, { states: false });
  await html(page, () => { document.documentElement.dataset.theme = "dark"; });
  await html(page, () => { document.documentElement.dataset.motion = "off"; });
  await read(page, `${name}~motion-off`, { states: false });
  await html(page, () => { document.documentElement.dataset.motion = "on"; });
  await page.emulateMedia({ reducedMotion: "reduce" });
  await read(page, `${name}~reduced-motion`, { states: false });
  await page.emulateMedia({ reducedMotion: "no-preference" });
  for (const width of WIDTHS) {
    await page.setViewportSize({ width, height: HEIGHT });
    await read(page, `${name}~${width}`, { states: false });
  }
  await page.setViewportSize({ width: 1400, height: HEIGHT });
};
// the controls that open a dialog, pressed in turn, as a person opens it: what it draws inside is what its opening fills in
const OPENERS = {
  "remote-dlg": ["#load-remote"],
  "history-dlg": ["#sb-version"],
  "report-dlg": ["#sb-report"],
  "request-dlg": ["#study-menu summary", "#study-request"],
  "settings-dlg": ["#user-menu summary", "#open-settings"],
  "usage-dlg": ["#user-menu summary", "#manage-storage"],
  "batch-run-dlg": ["#user-menu summary", "#open-batch-run"],
  "offline-dlg": ["#user-menu summary", "#manage-storage", '#storage-list .group[data-group^="study:"] .make-offline'],
  "stage-change-dlg": ["#stage-menu > summary", "#stage-up"],
};
const visible = (page, sel) => page.evaluate((s) => !!document.querySelector(s)?.checkVisibility(), sel);
const shut = (page) => page.evaluate(() => {
  for (const d of document.querySelectorAll("dialog[open]")) d.close();
  for (const m of document.querySelectorAll("details.menu[open]")) m.open = false;
});
// what a dialog opened lists, from what the view keeps: an empty list would leave its rows' rules unread
const HOLDS = { "usage-dlg": "#storage-list .entry" };
// a dialog opened through its opener where the view offers it; one the page opens of itself alone (the memory running out,
// the welcome on a first visit) shown as the page shows it. Gives how it was opened.
const openDialog = async (page, id) => {
  const steps = OPENERS[id] ?? [];
  if (steps.length && await visible(page, steps[0])) {
    for (const sel of steps) {
      await page.waitForFunction((s) => !!document.querySelector(s)?.checkVisibility(), sel);
      await page.click(sel);
    }
    await page.waitForFunction((d) => document.getElementById(d).open, id);
    if (HOLDS[id]) await page.waitForFunction((s) => document.querySelector(s), HOLDS[id]).catch(() => { throw new Error(`${id} opened without ${HOLDS[id]}`); });
    return "opener";
  }
  await page.evaluate((d) => document.getElementById(d).showModal(), id);
  return "shown";
};
// every dialog, menu and popover of the view open in turn, and shut again: a dialog through openDialog, the stages'
// popover under the pointer on a stage label, any other menu or popover opened as its control opens it
const opens = { opener: 0, shown: 0 };
const everyOpen = async (page, name) => {
  const all = await page.evaluate(() => [
    ...[...document.querySelectorAll("dialog:not([open])")].map((e) => ["dialog", e.id]),
    ...[...document.querySelectorAll("details.menu:not([open])")].map((e) => ["menu", e.id]),
    ...[...document.querySelectorAll("[popover]")].filter((e) => !e.matches(":popover-open")).map((e) => ["popover", e.id]),
  ].filter(([, id]) => id));
  for (const [kind, id] of all) {
    if (kind === "dialog") opens[await openDialog(page, id)]++;
    else if (id === "stage-pop") {
      // the stages, which a study's stage label in the switcher shows while the pointer is on it
      await page.click("#study-menu summary");
      await page.hover("#study-list .stage-tag[data-stage]");
      await page.waitForFunction(() => document.querySelector("#stage-pop").matches(":popover-open") && document.querySelector("#stage-list li"));
    } else await page.evaluate(([kind, id]) => { const e = document.getElementById(id); if (kind === "menu") e.open = true; else e.showPopover(); }, [kind, id]);
    await read(page, `${name}~open-${id}`, { pointer: id !== "stage-pop" });
    await page.mouse.move(0, 0);
    await page.evaluate(([kind, id]) => { const e = document.getElementById(id); if (kind === "popover" && e.matches(":popover-open")) e.hidePopover(); }, [kind, id]);
    await shut(page);
  }
};

const seed = { "rauntruth-theme": "dark" };
const opened = (id, more = {}) => open(true, { id, seed: { ...seed, ...more.seed }, study: { stage: "Develop", ...more.study }, prepare: more.prepare, cached: more.cached });
// an image this device keeps, so the storage list holds a row; its date fixed, so its age reads the same each run
const KEPT = (id) => [{ cache: "rauntruth-images-v1", url: `${origin}/web/drive-image/kept`, bytes: fs.readFileSync(FILES_OF[id].image),
  headers: { "x-rauntruth-name": "kept.png", "x-rauntruth-saved-at": String(Date.UTC(2026, 0, 1)), "x-rauntruth-path": encodeURIComponent("[]"), "x-rauntruth-study": id } }];
const loaded = (page) => page.waitForFunction(() => !!shellForTests.page.get("image") && document.querySelector("#busy").hidden)
  .catch(async (e) => { throw new Error(`no image loaded: ${await page.textContent("#status")}; ${e.message.split("\n")[0]}`); });
// a study's study.json as the page reads it, the shell's defaults filled in (req/shell/study/defaults)
const oneRun = (study) => complete(JSON.parse(fs.readFileSync(path.join(studyDir(REPO, study), "study.json"), "utf8")), study).phases.some((p) => p.action);
// the study's own stand-ins for what its page reaches off the site, as its states.json names them
const ownStandIn = async (study) => {
  const own = JSON.parse(fs.readFileSync(path.join(studyDir(REPO, study), "states.json"), "utf8")).standIn;
  return own ? await import(path.join(studyDir(REPO, study), own)) : {};
};
// each view: its name, and how it is reached; a fresh context each
const VIEWS = [];
for (const study of ["teststudy", ...SWEPT.map((s) => s.id), "viewer"]) {
  VIEWS.push([`${study}`, async () => {
    const own = await ownStandIn(study);
    const page = await opened(study, { seed: own.seed, prepare: own.prepare, cached: study === "teststudy" ? KEPT(study) : [] });
    await everyWay(page, study);
    if (study === "teststudy") await everyOpen(page, study);
    return page;
  }]);
}
// what each study's model draws on the image, each mark a match, and how many at least: a model with none drawn would
// leave its marks' rules unread with nothing to say so
const MARKS = Object.fromEntries(SWEPT.filter((s) => s.marks).map((s) => [s.id, s.marks]));
// and the card of the walk's step, where the study annotates item by item
const CARD = Object.fromEntries(SWEPT.filter((s) => s.card).map((s) => [s.id, s.card]));
// where a study's walk is: its tasks' panel, or the page where they are its own
const tasksOf = async (page) => Object.fromEntries(await panels(page)).tasks ?? page;
const drawn = async (page, study, where) => {
  const [sel, least] = MARKS[study] ?? [];
  const n = sel ? await page.evaluate((s) => document.querySelectorAll(s).length, sel) : null;
  if (sel && n < least) throw new Error(`${where}: ${n} of ${sel} drawn, ${least} at least; the status says ${await page.textContent("#status")}`);
  if (CARD[study] && !(await visible(await tasksOf(page), CARD[study]))) throw new Error(`${where}: no card of a step at ${CARD[study]}`);
};
// the verdicts of a study whose walk goes item by item: the card's buttons to approve and reject, Back, and
// what must then be drawn, each a match, so a verdict's rules cannot go unread unnoticed
const VERDICTS = Object.fromEntries(SWEPT.filter((s) => s.verdicts).map((s) => [s.id, s.verdicts]));
// one item approved and the next rejected, then Back twice to the approved one's card; with no buttons named,
// the card as it first shows
const verdicts = async (page, study, where) => {
  const v = VERDICTS[study], tasks = await tasksOf(page);
  // the whole field one area, so the first area holds two items to decide
  if (await visible(page, "#gt-areas")) {
    await page.evaluate(() => { const s = document.querySelector("#gt-areas"); s.value = String(Math.min(...[...s.options].map((o) => +o.value))); s.dispatchEvent(new Event("change")); });
    await idle(page);
  }
  for (const sel of v.yes ? [v.yes, v.no] : []) {
    await tasks.waitForFunction((s) => !!document.querySelector(s)?.checkVisibility(), sel)
      .catch(async () => { throw new Error(`${where}: no ${sel} to press; the walk shows ${await page.evaluate(() => document.querySelector("#gt-tasks li.now")?.outerHTML.slice(0, 1500))}`); });
    await tasks.click(sel);
    await idle(page);
  }
  for (let k = 0; v.back && k < 2; k++) { await page.click(v.back); await idle(page); }
  // on the image, or on the card in the tasks' panel
  const missingIn = (at) => at.evaluate((all) => all.filter((s) => !document.querySelector(s)?.checkVisibility()), v.drawn);
  const missing = async () => { const [here, there] = [await missingIn(page), await missingIn(tasks)]; return here.filter((s) => there.includes(s)); };
  await untilHeard(async () => !(await missing()).length, () => frames(page), { timeout: STEP });
  if ((await missing()).length) throw new Error(`${where}: after the verdicts, nothing drawn at ${(await missing()).join(", ")}`);
};
// a study's model on screen: annotating (the walk at its first step), and taken back to view mode, where the study draws
// its verdicts; the Edit History window shown over the first
const MODELS = [["teststudy", "image"], ...SWEPT.filter((s) => s.model).map((s) => [s.id, s.model])];
for (const [study, kind] of MODELS) {
  for (const edit of [true, false]) {
    const name = `${study}-${edit ? "model" : "view"}`;
    VIEWS.push([name, async () => {
      const own = await ownStandIn(study);
      const page = await opened(study, { seed: own.seed, prepare: own.prepare, study: OF[study]?.study ?? own.study });
      await page.setInputFiles("#file", SAMPLED[study]?.[kind] ?? FILES_OF[study][kind]);
      await loaded(page);
      await fromScratch(page, "#run", { run: oneRun(study), edit });
      if (edit) await drawn(page, study, name); else if (MARKS[study]) await page.waitForFunction((s) => document.querySelector(s), MARKS[study][0]);
      await everyWay(page, name);
      if (edit && await visible(page, "#history-btn")) {
        await page.click("#history-btn");
        await page.waitForFunction(() => document.querySelector("#eh-list").childElementCount > 0);
        await read(page, `${name}~edit-history`);
      }
      if (edit && VERDICTS[study]) {
        await page.evaluate(() => document.querySelector("#eh-close")?.click());
        await verdicts(page, study, name);
        await read(page, `${name}~verdicts`);
      }
      // the Update Common Model dialog, which a model made ready to save opens
      if (edit && study === "teststudy") {
        await panel(page, "tasks").evaluate(() => document.querySelector("#fx-done").click());
        await page.waitForFunction(() => !document.querySelector("#gt-submit").disabled);
        await page.click("#gt-submit");
        await page.waitForFunction(() => document.querySelector("#gt-dlg").open);
        opens.opener++;
        await read(page, `${name}~open-gt-dlg`);
      }
      return page;
    }]);
  }
}
VIEWS.push(["viewer-image", async () => {
  const page = await opened("viewer");
  await page.setInputFiles("#file", FILES_OF.viewer?.image ?? FILES_OF.teststudy.image);
  await loaded(page);
  await everyWay(page, "viewer-image");
  return page;
}]);
const SETUP = ["settings", "study", "view_defaults", "models", "algorithm", "permissions", "sources", "images", "literature", "results"];
for (const tab of SETUP) {
  VIEWS.push([`setup-${tab}`, async () => {
    const page = await open(true, { setup: true, seed, study: { stage: "Develop", files: { from: ["store"], accept: ".png,.tif,.tiff,.jpg" } } });
    await page.waitForFunction(() => document.querySelectorAll("#setup-rail [data-folder]").length > 0);
    await aspect(page, tab);
    await everyWay(page, `setup-${tab}`);
    if (tab === "images") await everyOpen(page, `setup-${tab}`);
    return page;
  }]);
}
// Promote to Submitted, which a study in Finalize & Analyze asks before it freezes
VIEWS.push(["setup-analyze", async () => {
  const page = await open(true, { setup: true, seed, study: { stage: "Analyze", files: { from: ["store"], accept: ".png,.tif,.tiff,.jpg" } } });
  await page.waitForFunction(() => document.querySelectorAll("#setup-rail [data-folder]").length > 0);
  await page.click("#stage-menu > summary");
  await page.click("#stage-up");
  await page.waitForFunction(() => document.querySelector("#stage-change-dlg").open);
  opens.opener++;
  await read(page, "setup-analyze~open-stage-change-dlg");
  return page;
}]);
VIEWS.push(["setup-folder", async () => {
  const page = await open(true, { setup: true, seed, study: { stage: "Develop", files: { from: ["store"], accept: ".png,.tif,.tiff,.jpg" } } });
  await page.waitForFunction(() => document.querySelectorAll("#setup-rail [data-folder]").length > 0);
  await page.click("#setup-rail [data-folder]");
  await page.waitForFunction(() => document.querySelectorAll("#images-rows .img-row").length > 0);
  // an image selected: the detail pane and the selection's bar drawn
  await page.click("#images-rows .img-row .label .name");
  await idle(page);
  await everyWay(page, "setup-folder");
  return page;
}]);

const mine = fallsTo(shard);
const started = Date.now();
for (const [k, [name, walk]] of VIEWS.entries()) {
  if (!mine(k)) continue;
  const page = await walk().catch(async (e) => {
    console.error(`${name}: could not be reached: ${e.message.split("\n")[0]}\n${e.stack}`);
    await done(1);
  });
  await page.context().close();
}
for (const s of shown) console.error("SHOWN: " + s);
await check(!shown.length, `every element carrying hidden computes display none (${views} views, ${opens.opener} dialogs opened by their controls and ${opens.shown} by the page's own call, shard ${shard}, ${Math.round((Date.now() - started) / 1000)} s)`, shown.length);
await done(0);
