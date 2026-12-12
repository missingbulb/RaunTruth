// Walks both pages in headless Chromium against the stand-in Google of stand_in_drive.mjs serving ROOT, through the views
// whose looks a stylesheet decides: each study fresh and with its model on screen, Study Setup on each of its tabs, and
// on two of them every dialog, menu and popover open one at a time; each in the dark theme, the light, and no theme of
// its own on a light system; with the page's motion on, off, and asked down by the system; at five widths about the
// stylesheet's breakpoints. Once each view is at rest, every element carrying hidden must compute display none (the
// browser's own rule for it loses to any display a stylesheet sets). With OUT, each view's looks are written there, a
// folder of its own holding styles.json (page_styles.mjs) and dom.txt (page_snapshot.mjs), for style_diff.py.
// SHARD, i/n, walks the views that fall to it, so n runs side by side walk them all. Exits 1 on a hidden element
// shown, 2 when it cannot run.
//   node web-tests/style_sweep_driver.mjs ANSWERS STUDIES ROOT SHARD [OUT]
//   node web-tests/style_sweep_driver.mjs fixture        the hidden check, on a page of its own showing one hidden element
import fs from "node:fs";
import path from "node:path";
import { styles } from "./page_styles.mjs";
import { snapshot } from "./page_snapshot.mjs";
import { motion } from "./page_motions.mjs";
import { frames } from "./page_frames.mjs";
import { idle } from "./page_until.mjs";
import { fallsTo } from "./shards.mjs";
import { aspect } from "./setup_page.mjs";
import { fromScratch } from "./annotating.mjs";
import { moveToData } from "./folder_index.mjs";
import { studyDir } from "./repo_file.mjs";

// the elements carrying hidden that draw all the same: their place in the page, and the display they compute
const shownHidden = (page) => page.evaluate(() => [...document.querySelectorAll("[hidden]")]
  .filter((e) => getComputedStyle(e).display !== "none")
  .map((e) => `${e.localName}${e.id ? "#" + e.id : ""}${[...e.classList].map((c) => "." + c).join("")} (display: ${getComputedStyle(e).display})`));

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
const { w, drive, root, ROOT, open, check, done } = await standIn({ answers, studies, rootDir });
const REPO = path.join(import.meta.dirname, "..");
const FILES_OF = JSON.parse(fs.readFileSync(answers, "utf8")).files ?? {};
const MICROGLIA = JSON.parse(fs.readFileSync(answers, "utf8")).microglia;
// the images are in a data folder the study lists, which Drive lets the signed-in owner write
moveToData({ w, drive, root, ROOT, writers: ["tester@example.com"] });
// the model schema Study Setup's Models tab reads from the repo on GitHub
w.github.serves("teststudy", { schema: { title: "Test model", description: "version 1 of the format" } });

const WIDTHS = [1250, 1100, 680, 500], HEIGHT = 900;
const shown = [];
let views = 0;

// nothing running that ends, over three frames in a row: an animation held at its end, or paused out of view, is still
const still = (page) => page.waitForFunction(() => {
  const moving = document.getAnimations().some((a) => a.playState === "running" && a.effect?.getComputedTiming().endTime !== Infinity);
  window.stillFrames = moving ? 0 : (window.stillFrames || 0) + 1;
  if (window.stillFrames < 3) return false;
  window.stillFrames = 0;
  return true;
}, null, { polling: "raf" });
// the page at rest: the pointer off it, its own work done, nothing moving that ends, and a frame drawn after that
const rest = async (page) => {
  await page.mouse.move(0, 0);
  await idle(page);
  await still(page).catch(async (e) => { throw new Error(`still moving: ${await motion(page)}; ${e.message}`); });
  await frames(page);
};
// one view read: its hidden elements held to display none, and with OUT its looks written
const read = async (page, name) => {
  await rest(page);
  views++;
  for (const s of await shownHidden(page)) shown.push(`${name}: ${s}`);
  if (!out) return;
  const dir = path.join(out, name);
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(path.join(dir, "styles.json"), JSON.stringify(await styles(page)));
  fs.writeFileSync(path.join(dir, "dom.txt"), (await snapshot(page)).join("\n") + "\n");
};
// the view in every theme, motion and width: the page's own attributes set as its settings set them, the system's
// asked of the browser, each put back before the next
const html = (page, fn, arg) => page.evaluate(fn, arg);
const everyWay = async (page, name) => {
  await read(page, name);
  await html(page, () => { document.documentElement.dataset.theme = "light"; });
  await read(page, `${name}~light`);
  await html(page, () => { delete document.documentElement.dataset.theme; });
  await read(page, `${name}~system-light`);
  await html(page, () => { document.documentElement.dataset.theme = "dark"; });
  await html(page, () => { document.documentElement.dataset.motion = "off"; });
  await read(page, `${name}~motion-off`);
  await html(page, () => { document.documentElement.dataset.motion = "on"; });
  await page.emulateMedia({ reducedMotion: "reduce" });
  await read(page, `${name}~reduced-motion`);
  await page.emulateMedia({ reducedMotion: "no-preference" });
  for (const width of WIDTHS) {
    await page.setViewportSize({ width, height: HEIGHT });
    await read(page, `${name}~${width}`);
  }
  await page.setViewportSize({ width: 1400, height: HEIGHT });
};
// every dialog, menu and popover of the view open in turn, as the page opens each, and shut again
const everyOpen = async (page, name) => {
  const all = await page.evaluate(() => [
    ...[...document.querySelectorAll("dialog:not([open])")].map((e) => ["dialog", e.id]),
    ...[...document.querySelectorAll("details.menu:not([open])")].map((e) => ["menu", e.id]),
    ...[...document.querySelectorAll("[popover]")].filter((e) => !e.matches(":popover-open")).map((e) => ["popover", e.id]),
  ].filter(([, id]) => id));
  for (const [kind, id] of all) {
    await page.evaluate(([kind, id]) => {
      const e = document.getElementById(id);
      if (kind === "dialog") e.showModal(); else if (kind === "menu") e.open = true; else e.showPopover();
    }, [kind, id]);
    await read(page, `${name}~open-${id}`);
    await page.evaluate(([kind, id]) => {
      const e = document.getElementById(id);
      if (kind === "dialog") e.close(); else if (kind === "menu") e.open = false; else e.hidePopover();
    }, [kind, id]);
  }
};

const seed = { "nor-theme": "dark" };
const opened = (id, more = {}) => open(true, { id, seed: { ...seed, ...more.seed }, study: { stage: "Develop", ...more.study }, prepare: more.prepare });
const loaded = (page) => page.waitForFunction(() => !!shellForTests.page.get("image") && document.querySelector("#busy").hidden)
  .catch(async (e) => { throw new Error(`no image loaded: ${await page.textContent("#status")}; ${e.message.split("\n")[0]}`); });
const oneRun = (study) => JSON.parse(fs.readFileSync(path.join(studyDir(REPO, study), "study.json"), "utf8")).phases.some((p) => p.action);
// a study's model on screen, as a person makes one: its image loaded (a z-stack, for a study of stacks), Start, and the
// study's first step run
const withModel = async (page, study, file) => {
  await page.setInputFiles("#file", file);
  await loaded(page);
  await fromScratch(page, "#run", { run: oneRun(study) });
};
// the study's own stand-ins for what its page reaches off the site, as its states.json names them
const ownStandIn = async (study) => {
  const own = JSON.parse(fs.readFileSync(path.join(studyDir(REPO, study), "states.json"), "utf8")).standIn;
  return own ? await import(path.join(studyDir(REPO, study), own)) : {};
};
// the Microglia Finder's run, standing in for its Python: the cells it is given, as the finder's answer carries them
const microgliaWorker = (cells) => `postMessage({ type: "ready", info: {} });
onmessage = ({ data: m }) => {
  if (m.type === "study") postMessage({ type: "ready", info: {} });
  else if (m.type === "open") postMessage({ type: "held" });
  else if (m.type === "call" && m.action === "run")
    postMessage({ type: "result", action: "run", meta: { format: "microglia-model/1", cells: ${JSON.stringify(cells)}, um: 0.34, level: 6, seconds: 0 }, bytes: null, echo: m.echo });
};`;

// each view: its name, and how it is reached; a fresh context each
const VIEWS = [];
for (const study of ["teststudy", "nor", "vascular", "shelves", "microglia", "viewer"]) {
  VIEWS.push([`${study}`, async () => {
    const own = await ownStandIn(study);
    const page = await opened(study, { seed: own.seed, prepare: own.prepare });
    await everyWay(page, study);
    if (study === "teststudy") await everyOpen(page, study);
    return page;
  }]);
}
for (const [study, kind] of [["teststudy", "image"], ["nor", "image"], ["vascular", "stack"], ["shelves", "image"]]) {
  VIEWS.push([`${study}-model`, async () => {
    const own = await ownStandIn(study);
    const page = await opened(study, { seed: own.seed, prepare: own.prepare });
    await withModel(page, study, FILES_OF[study][kind]);
    await everyWay(page, `${study}-model`);
    return page;
  }]);
}
VIEWS.push(["microglia-model", async () => {
  const page = await opened("microglia", {
    study: { files: { from: ["local"], accept: ".png" } },
    prepare: (ctx) => ctx.route("**/web/worker.js", (r) => r.fulfill({ contentType: "text/javascript", body: microgliaWorker(MICROGLIA.cells) })),
  });
  await withModel(page, "microglia", MICROGLIA.image);
  await everyWay(page, "microglia-model");
  return page;
}]);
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
    const page = await open(true, { setup: true, seed, study: { stage: "Develop", files: { from: ["drive"], accept: ".png,.tif,.tiff,.jpg" } } });
    await page.waitForFunction(() => document.querySelectorAll("#setup-rail [data-folder]").length > 0);
    await aspect(page, tab);
    await page.waitForFunction((t) => !!document.querySelector(`#setup-rail button[data-sub="${t}"][aria-pressed=true], #setup-rail button[data-aspect="${t}"][aria-pressed=true]`), tab);
    await everyWay(page, `setup-${tab}`);
    if (tab === "images") await everyOpen(page, `setup-${tab}`);
    return page;
  }]);
}
VIEWS.push(["setup-folder", async () => {
  const page = await open(true, { setup: true, seed, study: { stage: "Develop", files: { from: ["drive"], accept: ".png,.tif,.tiff,.jpg" } } });
  await page.waitForFunction(() => document.querySelectorAll("#setup-rail [data-folder]").length > 0);
  await page.click("#setup-rail [data-folder]");
  await page.waitForFunction(() => document.querySelectorAll("#images-rows .img-row").length > 0);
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
await check(!shown.length, `every element carrying hidden computes display none (${views} views, shard ${shard}, ${Math.round((Date.now() - started) / 1000)} s)`, shown.length);
await done(0);
