// Drives req/setup/settings, req/setup/settings/view-defaults, req/setup/settings/models and req/setup/z-step in headless Chromium on
// TestStudy, against the stand-in Google of stand_in_drive.mjs serving ROOT (three images, moved into a data folder the study file
// lists, two with a model, one of them locked): Study Settings' Study, Image View Defaults and Models sub-tabs each set what the settings
// file holds, in one write that keeps every other key. Exits 1 on a failed check, 2 when it cannot run.
//   node web-tests/setup_settings_driver.mjs ANSWERS STUDIES ROOT
import fs from "node:fs";
import path from "node:path";
import { createHash } from "node:crypto";
import { standIn } from "./stand_in_drive.mjs";
import { check } from "./checks.mjs";
import { moveToData } from "./folder_index.mjs";
import { openFromDrive } from "./drive_open.mjs";
import { idle } from "./page_until.mjs";
import { held } from "./held.mjs";
import { aspect } from "./setup_page.mjs";
import { unsettled } from "./page_acts.mjs";
import { realWorldClock, modelBytes } from "./world.mjs";

const [answers, studies, rootDir] = process.argv.slice(2);
const { w, root, drive, ROOT, EMAIL, studyFile, open, done } = await standIn({ answers, studies, rootDir, rooted: true });
const DATA = moveToData({ w, drive, root, ROOT, writers: [EMAIL] });
const shaOf = (n) => createHash("sha256").update(fs.readFileSync(path.join(rootDir, n))).digest("hex");
const Y = "y@lab.example";
const model = (name) => ({ created: "2026-11-01T10:00:00Z", tagger: Y, image: { name, sha256: shaOf(name) }, labels: [{ threshold: 100, count: 7 }], marks: [{ id: "m1", x: 12, y: 12 }], checked: true });
const m1 = w.of(DATA).holds({ name: "img1_model.json", bytes: await modelBytes(model("img1.png")) }, { bySite: true });
// the folder's model summary, as Study Setup's Update previews left it: two of the three images have an entry
const idOf = (n) => drive.files.find((f) => f.parent === DATA && f.name === n).id;
const summary = w.of(DATA).holds({ name: "RaunTruth-models.json", bytes: Buffer.from(JSON.stringify({ format: "rauntruth-models/1",
  images: Object.fromEntries(["img1.png", "img2.png"].map((n) => [idOf(n), { modified: "2026-11-01T10:00:00.000Z", measures: {}, started: "by hand", made_by: Y, edits: 1, reviewed: true }])) })) }, { bySite: true });
const TWO = [{ name: "Alpha", colour: "#ff0000", shown: true, about: "The first." }, { name: "Beta", colour: "#00ff00", shown: false, black: 10, white: 200 }];
studyFile({ title: "Widgets", description: "About widgets", article: "https://example.org/widgets", kept: { other: "key" }, marks: { [shaOf("img1.png")]: { locked: { file: m1.id, by: Y } } } });

root.namesSummary(DATA, summary);
// what the study's code says of it, which stands in only where the settings file says nothing
w.studies.edit("teststudy", (m) => ({ ...m, description: "From the code" }));

let page, before, n;
// each part runs on its own, a part that cannot go on said to have failed and the next one run
const section = async (name, run) => { try { await run(); } catch (e) { check(false, `${name}: could not go on`, String(e.message).split("\n")[0]); await page?.context().close().catch(() => {}); } };
const study = () => root.study();
const writes = () => drive.calls.filter((c) => c.kind === "write").length;
const status = (page) => page.evaluate(() => $("#status").textContent);
const value = (page, sel) => page.inputValue(sel);
const text = (page, sel) => page.evaluate((s) => document.querySelector(s)?.textContent.trim() ?? null, sel);
// what a file holds but for these keys, whatever order it keeps them in
const without = (o, ...keys) => Object.fromEntries(Object.entries(o).filter(([k]) => !keys.includes(k)).sort(([a], [b]) => (a < b ? -1 : 1)));
const settingsOpen = async (options = {}) => {
  const page = await open(true, { setup: true, ...options });
  await page.waitForFunction(() => document.querySelectorAll("#setup-rail [data-folder]").length >= 1);
  await idle(page);
  return page;
};

// ---------- Study: name, description, article ----------
await section("Study", async () => {
  page = await settingsOpen();
  await aspect(page, "study");
  await check(await page.evaluate(() => ["name", "description", "article"].map((k) => document.querySelector(`label[for="set-${k}"]`)?.textContent.trim()).join()) === "Name,Description,Article",
    "the Study sub-tab has three fields labelled Name, Description and Article");
  await check(JSON.stringify([await value(page, "#set-name"), await value(page, "#set-description"), await value(page, "#set-article")]) === JSON.stringify(["Widgets", "About widgets", "https://example.org/widgets"]),
    "they hold the settings file's values");
  before = study(); n = writes();
  await page.fill("#set-name", "Gadgets"); await page.press("#set-name", "Enter"); await idle(page);
  await check(writes() === n + 1 && study().title === "Gadgets" && JSON.stringify(without(study(), "title")) === JSON.stringify(without(before, "title")),
    "a name typed and Enter pressed makes one write, which keeps every other key of the file", { writes: writes() - n, was: before, now: study() });
  await check(await text(page, "#title") === "Gadgets" && await page.evaluate(() => document.title.endsWith("Gadgets")) && await page.evaluate(() => [...document.querySelectorAll("#study-list a[data-id=teststudy] .name")].map((e) => e.textContent).join()) === "Gadgets",
    "the header's title and the switcher's row follow", await page.evaluate(() => [$("#title").textContent, document.title, [...document.querySelectorAll("#study-list a")].map((a) => a.dataset.id + ":" + a.querySelector(".name")?.textContent)]));
  await check(/^Saved the name to the study\./.test(await status(page)), "and the status line says it was saved", await status(page));
  n = writes();
  await page.fill("#set-name", "   "); await page.press("#set-name", "Enter"); await idle(page);
  await check(writes() === n && await value(page, "#set-name") === "Gadgets" && await text(page, "#set-msg") === "A study needs a name." && await page.getAttribute("#set-name", "aria-invalid") === "true",
    "an empty name writes nothing, keeps the old value and says why", { msg: await text(page, "#set-msg"), value: await value(page, "#set-name") });
  await page.fill("#set-article", "ftp://example.org/x"); await page.press("#set-article", "Enter"); await idle(page);
  await check(writes() === n && study().article === "https://example.org/widgets" && await text(page, "#set-msg") === "An article is a link, starting https://." && await page.getAttribute("#set-article", "aria-invalid") === "true",
    "an article that is not a link is refused the same way", { msg: await text(page, "#set-msg") });
  await page.fill("#set-description", "Better words"); await page.locator("#set-description").blur(); await idle(page);
  await check(writes() === n + 1 && study().description === "Better words" && study().article === "https://example.org/widgets", "leaving a field writes it too, and the refused value stays out", study());
  // two fields changed one straight after the other, the second while the first's write is on its way
  n = writes();
  await page.evaluate(() => { for (const [id, v] of [["set-description", "Third words"], ["set-article", "https://example.org/gizmos"]]) { const i = document.querySelector(`#${id}`); i.value = v; i.dispatchEvent(new Event("change", { bubbles: true })); } });
  await idle(page);
  await check(writes() === n + 2 && study().description === "Third words" && study().article === "https://example.org/gizmos" && study().title === "Gadgets",
    "two fields changed one straight after the other are both kept, the second written after the first", { writes: writes() - n, now: without(study(), "marks") });
  await page.fill("#set-description", ""); await page.press("#set-description", "Enter"); await idle(page);
  await check(study().description === "", "a description emptied is written as empty", study().description);
  await page.context().close();

  studyFile({ stage: "Review" });
  page = await settingsOpen();
  await aspect(page, "study");
  await check(await page.evaluate(() => ["name", "description", "article"].every((k) => document.querySelector(`#set-${k}`).disabled)) && await value(page, "#set-name") === "Gadgets",
    "in Review the fields show their values and cannot be changed");
  await check(await value(page, "#set-description") === "", "the description emptied stays empty when the study comes in again, whatever the study's code says", await value(page, "#set-description"));
});
await page.context().close();

studyFile({ stage: "Develop" });

// ---------- Image View Defaults ----------
await section("Image View Defaults", async () => {
  studyFile({ channels: TWO });
  page = await settingsOpen();
  await aspect(page, "view_defaults");
  const rows = await page.evaluate(() => document.querySelectorAll("[data-panel=view_defaults] .channel").length);
  await check(rows === 2, "Image View Defaults holds one row per channel the study names", rows);
  const same = await page.evaluate(async () => {
    const { channelRows } = await import(new URL("../formats/channel_rows.js", document.querySelector('script[type=module][src*="setup.js"]').src).href);
    const { el } = await import(new URL("../base/dom.js", document.querySelector('script[type=module][src*="setup.js"]').src).href);
    const { resolve } = await import(new URL("../formats/channels.js", document.querySelector('script[type=module][src*="setup.js"]').src).href);
    const defs = [{ name: "Alpha", colour: "#ff0000", shown: true, about: "The first." }, { name: "Beta", colour: "#00ff00", shown: false, black: 10, white: 200 }];
    const bare = document.createElement("div"); document.body.append(bare);
    channelRows({ host: bare, el, channels: resolve(defs, null, 2).map((c) => ({ ...c, on: c.shown, base: { black: c.black, white: c.white } })) });
    const strip = (h) => h.replace(/ (id|for|data-help-id|aria-describedby)="[^"]*"/g, "");
    const mine = [...document.querySelectorAll("[data-panel=view_defaults] .channel")].map((r) => strip(r.outerHTML)).join("");
    const theirs = [...bare.querySelectorAll(".channel")].map((r) => strip(r.outerHTML)).join("");
    bare.remove();
    return { equal: mine === theirs, mine, theirs };
  });
  await check(same.equal, "its rows are the channel control's own markup, drawn by channel_rows.js", same);
  const clash = await page.evaluate(async () => {
    const { channelRows } = await import(new URL("../formats/channel_rows.js", document.querySelector('script[type=module][src*="setup.js"]').src).href);
    const { el } = await import(new URL("../base/dom.js", document.querySelector('script[type=module][src*="setup.js"]').src).href);
    const a = document.createElement("div"), b = document.createElement("div"); document.body.append(a, b);
    const one = [{ name: "One", colour: "#ff0000", on: false, black: 0, white: 255, base: { black: 0, white: 255 } }];
    channelRows({ host: a, el, channels: one.map((c) => ({ ...c })) });
    channelRows({ host: b, el, channels: one.map((c) => ({ ...c })), idPrefix: "second-" });
    b.querySelector("label").click();
    const out = { first: a.querySelector("input[type=checkbox]").checked, second: b.querySelector("input[type=checkbox]").checked };
    a.remove(); b.remove();
    return out;
  });
  await check(!clash.first && clash.second, "two mounts on one page do not clash: a label click toggles its own mount's box", clash);
  const limits = await page.evaluate(() => ({ host: document.querySelector("[data-panel=view_defaults] .channel").parentElement.getBoundingClientRect().width,
    column: document.querySelector("[data-panel=view_defaults]").getBoundingClientRect().width }));
  const study_page = await open(true);
  const bar = await study_page.evaluate(() => document.querySelector("#left").getBoundingClientRect().width);
  await study_page.context().close();
  await check(limits.host <= bar && limits.host < limits.column, "its width is at most the study page's left bar's control width, not the column's", { ...limits, bar });
  const named = await page.evaluate(() => [...document.querySelectorAll("[data-panel=view_defaults] *")].filter((e) => ["View", "Black point", "White point"].includes(e.textContent.trim()) && !e.children.length).length);
  await check(named === 0, "no element is labelled View, Black point or White point", named);
  await check(await page.evaluate(() => getComputedStyle(document.querySelector("[data-panel=view_defaults] .channel").parentElement).display) === "grid", "the rows' host is a grid, so the sliders of every row line up");

  // a white point moved with the keyboard, three steps: one write, a moment after the last, the rest of the file and of the channel kept
  const write = held();
  drive.hold = (c) => (c.kind === "write" ? write.hold() : null);
  n = writes();
  before = study();
  await page.locator("[data-panel=view_defaults] .channel").first().locator("input.white").focus();
  for (let k = 0; k < 3; k++) await unsettled(page).keyboard.press("ArrowLeft");
  await realWorldClock(page).past();
  await write.asked;
  await check(drive.calls.filter((c) => c.kind === "write").length === n + 1, "dragging a white point asks the store for one write, after the drag", drive.calls.filter((c) => c.kind === "write").length - n);
  write.release(); drive.hold = () => null; await idle(page);
  await check(writes() === n + 1 && study().channels?.[0]?.white === 252 && study().channels?.[0]?.name === "Alpha" && study().channels?.[1]?.white === 200 && study().channels?.[1]?.black === 10
    && JSON.stringify(without(study(), "channels")) === JSON.stringify(without(before, "channels")),
    "channels[0].white is written, the other channels and keys of the file kept", study().channels);
  await check(/^Saved the channel defaults to the study\./.test(await status(page)), "and the status line says so", await status(page));
  // a point moved and put back where it was is no change, so nothing is written
  n = writes();
  await unsettled(page).keyboard.press("ArrowLeft"); await unsettled(page).keyboard.press("ArrowRight");
  await idle(page);
  await check(writes() === n, "a point moved and put back writes nothing", writes() - n);
  // a channel named while a moved point's write is on its way: the name's write keeps the point, and the point's the name
  const first = held();
  let once = true;
  drive.hold = (c) => (c.kind === "write" && once ? ((once = false), first.hold()) : null);
  await unsettled(page).keyboard.press("ArrowLeft");
  await realWorldClock(page).past();
  await first.asked;
  await page.evaluate(() => { const i = document.querySelector('[data-panel=view_defaults] input[aria-label="Name of channel 2"]'); i.value = "Gamma"; i.dispatchEvent(new Event("change", { bubbles: true })); });
  first.release(); drive.hold = () => null; await idle(page);
  await check(study().channels?.[0]?.white === 251 && study().channels?.[1]?.name === "Gamma" && study().channels?.[1]?.white === 200,
    "a channel named while a moved point is being written: both are kept", study().channels);
  // another study chosen and this one again, its channel fields drawn a second time over the ones it drew: a description typed is saved
  for (const id of ["nor", "teststudy"]) { await page.click("#study-menu summary"); await page.click(`#study-list a[data-id="${id}"]`); await idle(page); }
  n = writes();
  await page.fill('[data-panel=view_defaults] input[aria-label="Description of channel 1"]', "Drawn again."); await page.press('[data-panel=view_defaults] input[aria-label="Description of channel 1"]', "Enter"); await idle(page);
  await check(writes() === n + 1 && study().channels?.[0]?.about === "Drawn again.", "the study chosen again, a channel's description typed is saved", study().channels);
  await page.context().close();

  // a fresh device with that Drive: the study page starts the channel at that point
  page = await open(true);
  await openFromDrive(page, path.join(rootDir, "img1.png"), { in: DATA });
  await page.waitForFunction(() => /^Image loaded/.test($("#status").textContent));
  const start = await page.evaluate(() => document.querySelector("#channels .channel input.white")?.value);
  await check(start === "251", "the study page opened afterwards starts the channel at that white point", start);
  await page.context().close();
});

// ---------- the z-distance ----------
await section("z-distance", async () => {
  page = await settingsOpen();
  await aspect(page, "view_defaults");
  before = study(); n = writes();
  await page.fill("#view-zstep", "1.5"); await page.press("#view-zstep", "Enter"); await idle(page);
  await check(study().spacing?.um === 1.5 && typeof study().spacing?.by === "string" && writes() === n + 1 && JSON.stringify(without(study(), "spacing")) === JSON.stringify(without(before, "spacing")),
    "the z-distance is written into the settings file with who set it, the rest kept", study().spacing);
  await page.fill("#view-zstep", "0"); await page.press("#view-zstep", "Enter"); await idle(page);
  await check(study().spacing?.um === 1.5 && writes() === n + 1 && await text(page, "#view-msg") === "A z-step is a number of µm above 0.", "a value not above 0 is refused, saying why", await text(page, "#view-msg"));
  await page.fill("#view-zstep", ""); await page.press("#view-zstep", "Enter"); await idle(page);
  await check(!study().spacing, "emptied, the study states none", study().spacing);
  await page.context().close();
});

// ---------- Models ----------
await section("Models", async () => {
  // a measure the study's code gives no title of its own, as every one is once the titles live in the settings file alone
  w.studies.edit("teststudy", (m) => ({ ...m, results: { ...m.results, measures: [...m.results.measures, { key: "bright", path: "labels.0.threshold" }] } }));
  page = await settingsOpen();
  await idle(page);
  const chosenAt = drive.calls.length;
  await aspect(page, "models");
  const rowsOf = () => page.evaluate(() => Object.fromEntries([...document.querySelectorAll("[data-panel=models] .set-row")].map((r) => [r.querySelector(".set-label").textContent.trim(), r.querySelector(".set-value, select, input")?.value ?? r.querySelector(".set-value").textContent.trim()])));
  await page.waitForFunction(() => /of/.test(document.querySelector("[data-panel=models] .set-value")?.textContent ?? ""));
  const counts = await rowsOf();
  await check(counts["Images with a model"] === "2 of 3" && counts["Locked"] === "1", "the Models sub-tab counts the images with a model and the locked ones: 2 of 3, 1", counts);
  await idle(page);
  const asked = drive.calls.slice(chosenAt).filter((c) => (c.kind === "list" && c.parent === DATA) || (c.kind === "download" && c.id === m1.id));
  await check(!asked.length, "from the folders' model summaries: choosing Models lists no folder and reads no model", asked.map((c) => [c.kind, c.parent ?? c.id]));
  await check(await text(page, 'label[for="set-measure-bright"]') === "Label of bright" && await value(page, "#set-measure-bright") === "",
    "a measure with no title has its row too, named by its key", await text(page, 'label[for="set-measure-bright"]'));
  // another study chosen with Models on show: its counts are read, and the first study's again once it is back
  for (const id of ["nor", "teststudy"]) {
    await page.click("#study-menu summary"); await page.click(`#study-list a[data-id="${id}"]`); await idle(page);
    await check(/ of /.test(await text(page, "[data-panel=models] .set-value")), `Models still on show as the study ${id} comes in, its images are counted`, await text(page, "[data-panel=models] .set-value"));
  }
  before = study(); n = writes();
  await page.selectOption("#set-areas", "6"); await idle(page);
  await check(writes() === n + 1 && study().truth?.areas === 6 && JSON.stringify(without(study(), "truth")) === JSON.stringify(without(before, "truth")), "changing areas per image makes one write", study().truth);
  await page.evaluate(() => { const c = document.querySelector("#set-ring"); c.value = "#12ab34"; c.dispatchEvent(new Event("change", { bubbles: true })); }); await idle(page);
  await check(writes() === n + 2 && study().truth?.ring === "#12ab34" && study().truth?.areas === 6, "changing the ring colour makes one write, the areas kept", study().truth);
  await page.evaluate(() => { for (const [id, v] of [["set-areas", "4"], ["set-ring", "#445566"]]) { const i = document.querySelector(`#${id}`); i.value = v; i.dispatchEvent(new Event("change", { bubbles: true })); } });
  await idle(page);
  await check(writes() === n + 4 && study().truth?.areas === 4 && study().truth?.ring === "#445566", "the areas and the ring colour changed one straight after the other are both kept", study().truth);
  // Models chosen again, so drawn a second time over the rows it drew: the label typed next is saved all the same
  await aspect(page, "study"); await aspect(page, "models"); await idle(page);
  n = writes() - 2;
  await page.fill("#set-measure-pixels", "Squares counted"); await page.press("#set-measure-pixels", "Enter"); await idle(page);
  await check(writes() === n + 3 && study().measures?.pixels === "Squares counted", "changing a measure's label makes one write, keyed by the measure's key", study().measures);
  await page.fill("#set-measure-pixels", ""); await page.press("#set-measure-pixels", "Enter"); await idle(page);
  await check(writes() === n + 3 && await value(page, "#set-measure-pixels") === "Squares counted" && await page.getAttribute("#set-measure-pixels", "aria-invalid") === "true", "a label left empty is refused");
  await aspect(page, "results");
  await page.click("#results-show");
  await page.waitForFunction(() => document.querySelectorAll("#results-scroll table thead th").length);
  const head = await page.evaluate(() => [...document.querySelectorAll("#results-scroll table thead th")].map((c) => c.textContent.trim()));
  await check(head.at(-1) === "Squares counted", "Results' column head shows the new label", head);
  await aspect(page, "models");
  // the sub-tab drawn again while the areas' save is under way: it draws the areas asked for, and the ring colour saved after keeps them
  {
    const write = held();
    drive.hold = (c) => (c.kind === "write" ? write.hold() : null);
    await unsettled(page).selectOption("#set-areas", "2");
    await write.asked;
    await aspect(unsettled(page), "study"); await aspect(unsettled(page), "models");
    await page.waitForFunction(() => !document.querySelector("[data-panel=models]").hidden);
    const shown = await value(page, "#set-areas");
    drive.hold = () => null; write.release(); await idle(page);
    await check(shown === "2" && study().truth?.areas === 2, "drawn again while the areas are saved, the sub-tab shows the areas asked for", { shown, truth: study().truth });
    await page.evaluate(() => { const c = document.querySelector("#set-ring"); c.value = "#778899"; c.dispatchEvent(new Event("change", { bubbles: true })); }); await idle(page);
    await check(study().truth?.ring === "#778899" && study().truth?.areas === 2, "and the ring colour saved after it keeps the areas", study().truth);
  }
  await page.context().close();
});

await done(0);
