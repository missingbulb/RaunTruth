// How it works: Image View Defaults' rows are compared with the channel control's own markup, which the page's modules,
// imported in the page, draw into elements the test mounts beside them, and two such mounts are clicked to show they do not
// clash; a study without ground truth has its device's requests recorded, to show no ringed picture is asked for. The rest
// arranges, acts and reads through the world, its cases wrapped in covering() store-matrix claims (store_cells.mjs).
// Drives req/setup/settings, req/setup/settings/view-defaults and req/setup/settings/tagging in headless Chromium on
// TestStudy, against the stand-in Google of stand_in_drive.mjs serving ROOT (three images, moved into a data folder the study file
// lists, two with a model, one of them locked): the settings page's About, Article, Image view defaults and Tagging settings sections
// each set what the settings file holds, in one write that keeps every other key. Exits 1 on a failed check, 2 when it cannot run.
//   node web-tests/setup_settings_driver.mjs ANSWERS STUDIES ROOT
import { standIn, check, openFromDrive, idle, held, aspect, stageAct, unsettled, realWorldClock, modelBytes, expecting, until, look } from "./world.mjs";
import fs from "node:fs";
import path from "node:path";
import { createHash } from "node:crypto";
import { covering } from "./instruments/store_cells.mjs";
import { STAMP } from "../web/storage/chained_saves.js";

const [answers, studies, rootDir] = process.argv.slice(2);
const { w, root, ROOT, EMAIL, studyFile, open, imagesInData, done, deviceOf } = await standIn({ answers, studies, rootDir, rooted: true });
// the settings page shows Folders & sources beside About, which reads the model format from GitHub
w.github.serves("teststudy", { schema: { title: "Test model", description: "version 1 of the format" } });
const DATA = imagesInData(EMAIL);
// a study of the repo's own besides TestStudy, under a root of its own, which its Setup page writes to
const OTHER = w.studiesOnDrive().find((id) => id !== "teststudy"), otherRoot = w.folder("Other root").readableBy(EMAIL).id;
w.of(otherRoot).writableBy(EMAIL);
w.studies.editList((list) => (Array.isArray(list) ? list.map((m) => (m.id === OTHER ? { ...m, root: otherRoot } : m)) : list));
w.studies.rootedAt(OTHER, otherRoot);
const shaOf = (n) => createHash("sha256").update(fs.readFileSync(path.join(rootDir, n))).digest("hex");
const Y = "y@lab.example";
const model = (name) => ({ created: "2026-11-01T10:00:00Z", tagger: Y, image: { name, sha256: shaOf(name) }, labels: [{ threshold: 100, count: 7 }], marks: [{ id: "m1", x: 12, y: 12 }], checked: true });
const m1 = w.of(DATA).holds({ name: "img1_model.json", bytes: await modelBytes(model("img1.png")) }, { bySite: true });
// the folder's model summary, as Study Setup's Update previews left it: two of the three images have an entry
const idOf = (n) => w.driveFiles().find((f) => f.parent === DATA && f.name === n).id;
const summary = w.of(DATA).holds({ name: "RaunTruth-models.json", bytes: Buffer.from(JSON.stringify({ format: "rauntruth-models/1",
  images: Object.fromEntries(["img1.png", "img2.png"].map((n) => [idOf(n), { modified: "2026-11-01T10:00:00.000Z", measures: {}, started: "by hand", made_by: Y, saved_by: Y, edits: 1, reviewed: true, final: null, progress: null }])) })) }, { bySite: true });
const TWO = [{ name: "Alpha", colour: "#ff0000", shown: true, about: "The first." }, { name: "Beta", colour: "#00ff00", shown: false, black: 10, white: 200 }];
studyFile({ title: "Widgets", description: "About widgets", article: "https://example.org/widgets", kept: { other: "key" }, channels: TWO, areas_by: "owner", marks: { [shaOf("img1.png")]: { locked: { file: m1.id, by: Y } } } });

root.namesSummary(DATA, summary);
// what the study's code says of it, which stands in only where the settings file says nothing
w.studies.edit("teststudy", (m) => ({ ...m, description: "From the code" }));

let page, before, n, limits;
// each part runs on its own, a part that cannot go on said to have failed and the next one run
const section = async (name, run) => { try { await run(); } catch (e) { check(false, `${name}: could not go on`, String(e.message).split("\n")[0]); await (page && deviceOf(page)?.close())?.catch(() => {}); } };
const study = () => root.study();
const writes = () => w.driveCalls().filter((c) => c.kind === "write").length;
const status = (page) => look(page, () => $("#status").textContent);
const value = (page, sel) => page.inputValue(sel);
const text = (page, sel) => look(page, (s) => document.querySelector(s)?.textContent.trim() ?? null, sel);
// what a file holds but for these keys, whatever order it keeps them in
// what a save says of itself (req/shell/drive/save-check) is no key of the study
const without = (o, ...keys) => Object.fromEntries(Object.entries(o).filter(([k]) => ![STAMP, ...keys].includes(k)).sort(([a], [b]) => (a < b ? -1 : 1)));
const settingsOpen = async (options = {}) => {
  const page = await open(true, { setup: true, ...options });
  await page.waitForFunction(() => document.querySelectorAll("#setup-rail [data-folder]").length >= 1);
  await idle(page);
  return page;
};
// a page several parts share, each part a section of its own: a part that fails closes it, and the next part opens it again
const shared = () => { let p; return async () => (page = p && !p.isClosed() ? p : (p = await settingsOpen())); };
const onMain = shared(), onCells = shared();
// each looks section's rows: label, colour, width, whether its reset shows; and whether the section and its rail entry show
const looks = () => look(page, () => Object.fromEntries(["model-view", "model-edit", "tagging", "areas-looks"].map((id) => {
  const s = document.getElementById(id);
  return [id, { hidden: s.hidden, rail: !document.querySelector(`#setup-rail a[data-section="${id}"]`).hidden,
    rows: [...s.querySelectorAll(".look-row")].map((r) => [r.querySelector("label").textContent, r.querySelector("input[type=color]")?.value ?? null,
      r.querySelector("input[type=text]")?.value ?? null, !r.querySelector(".look-reset").hidden]) }];
})));

// one page, in Develop, for the parts down to the promotion meeting a sign-out

// ---------- About and Article: name, description, the article's link ----------
await section("About and Article", async () => {
  await onMain();
  await aspect(page, "about");
  const placed = await look(page, () => ["name", "description", "article"].map((k) => [document.querySelector(`label[for="set-${k}"]`)?.textContent.trim(), document.querySelector(`#set-${k}`)?.closest(".set-card")?.id]));
  await check(JSON.stringify(placed) === JSON.stringify([["Name", "about"], ["Description", "about"], ["Article", "article"]]),
    "About has two fields labelled Name and Description, and the Article section, last on the page, the article's", placed);
  await check(JSON.stringify([await value(page, "#set-name"), await value(page, "#set-description"), await value(page, "#set-article")]) === JSON.stringify(["Widgets", "About widgets", "https://example.org/widgets"]),
    "they hold the settings file's values");
  before = study(); n = writes();
  await page.fill("#set-name", "Gadgets"); await page.press("#set-name", "Enter"); await idle(page);
  await check(writes() === n + 1 && study().title === "Gadgets" && JSON.stringify(without(study(), "title")) === JSON.stringify(without(before, "title")),
    "a name typed and Enter pressed makes one write, which keeps every other key of the file", { writes: writes() - n, was: before, now: study() });
  await check(await text(page, "#title") === "Gadgets" && await look(page, () => document.title.endsWith("Gadgets")) && await look(page, () => [...document.querySelectorAll("#study-list a[data-id=teststudy] .name")].map((e) => e.textContent).join()) === "Gadgets",
    "the header's title and the switcher's row follow", await look(page, () => [$("#title").textContent, document.title, [...document.querySelectorAll("#study-list a")].map((a) => a.dataset.id + ":" + a.querySelector(".name")?.textContent)]));
  await check(/^Saved the name to the study\./.test(await status(page)), "and the status line says it was saved", await status(page));
  n = writes();
  await page.fill("#set-name", "   "); await page.press("#set-name", "Enter"); await idle(page);
  await check(writes() === n && await value(page, "#set-name") === "Gadgets" && await text(page, "#set-msg") === "A study needs a name." && await page.getAttribute("#set-name", "aria-invalid") === "true",
    "an empty name writes nothing, keeps the old value and says why", { msg: await text(page, "#set-msg"), value: await value(page, "#set-name") });
  await page.fill("#set-article", "ftp://example.org/x"); await page.press("#set-article", "Enter"); await idle(page);
  await check(writes() === n && study().article === "https://example.org/widgets" && await text(page, "#article-msg") === "An article is a link, starting https://." && await page.getAttribute("#set-article", "aria-invalid") === "true",
    "an article that is not a link is refused the same way, in its own section", { msg: await text(page, "#article-msg") });
  await page.fill("#set-description", "Better words"); await page.locator("#set-description").blur(); await idle(page);
  await check(writes() === n + 1 && study().description === "Better words" && study().article === "https://example.org/widgets", "leaving a field writes it too, and the refused value stays out", study());
  // two fields changed one straight after the other, the second while the first's write is on its way
  n = writes();
  await look(page, () => { for (const [id, v] of [["set-description", "Third words"], ["set-article", "https://example.org/gizmos"]]) { const i = document.querySelector(`#${id}`); i.value = v; i.dispatchEvent(new Event("change", { bubbles: true })); } });
  await idle(page);
  await check(writes() === n + 2 && study().description === "Third words" && study().article === "https://example.org/gizmos" && study().title === "Gadgets",
    "two fields changed one straight after the other are both kept, the second written after the first", { writes: writes() - n, now: without(study(), "marks") });
  await page.fill("#set-description", ""); await page.press("#set-description", "Enter"); await idle(page);
  await check(study().description === "", "a description emptied is written as empty", study().description);
  // Show the article now: before Public the header's Article pill shows only while it is ticked, and the tick is written to the file
  await check(await look(page, () => document.querySelector("#article-link").hidden) && !(await page.isChecked("#set-show-article")),
    "before Public, unticked, the header shows no Article pill");
  // (scrolled to first: the Algorithm section above it is read as it comes into view, and grows, which would move the tick from
  // under a press the scroll was part of)
  await page.locator("#set-show-article").scrollIntoViewIfNeeded();
  await page.waitForFunction(() => document.querySelector("#algorithm").dataset.read === "done"); await idle(page);
  n = writes();
  await page.check("#set-show-article"); await idle(page);
  await check(writes() === n + 1 && study().show_article === true && study().article === "https://example.org/gizmos" && await look(page, () => !document.querySelector("#article-link").hidden && document.querySelector("#article-link").getAttribute("href") === "https://example.org/gizmos"),
    "ticked, Show the article now is written to the settings file and the header shows the Article pill at once", { show: study().show_article });
  await page.uncheck("#set-show-article"); await idle(page);
  await check(writes() === n + 2 && study().show_article === false && await look(page, () => document.querySelector("#article-link").hidden),
    "unticked, it is written and the pill goes", study().show_article);
});

// ---------- Image View Defaults ----------
await section("Image View Defaults", async () => {
  await onMain();
  await aspect(page, "view_defaults");
  const rows = await look(page, () => document.querySelectorAll("[data-panel=view_defaults] .channel").length);
  await check(rows === 2, "Image View Defaults holds one row per channel the study names", rows);
  const same = await look(page, async () => {
    const { channelRows } = await import(new URL("../formats/channel_rows.js", document.querySelector('script[type=module][src*="setup.js"]').src).href);
    const { el } = await import(new URL("../base/dom.js", document.querySelector('script[type=module][src*="setup.js"]').src).href);
    const { resolve } = await import(new URL("../formats/channels.js", document.querySelector('script[type=module][src*="setup.js"]').src).href);
    const { depthPickers } = await import(new URL("../shell/depth_pickers.js", document.querySelector('script[type=module][src*="setup.js"]').src).href);
    const defs = [{ name: "Alpha", colour: "#ff0000", shown: true, about: "The first." }, { name: "Beta", colour: "#00ff00", shown: false, black: 10, white: 200 }];
    const bare = document.createElement("div"); document.body.append(bare);
    const channels = resolve(defs, null, 2).map((c) => ({ ...c, on: c.shown, base: { black: c.black, white: c.white } }));
    channelRows({ host: bare, el, channels, withRow: depthPickers({ levels: () => channels, changed: () => {} }).withRow });
    // but for the name, a field here and the eye's label there
    const strip = (row) => {
      const r = row.cloneNode(true);
      r.querySelector(".ch-name").firstChild.remove(); r.querySelector(".eye-check").removeAttribute("aria-label");
      return r.outerHTML.replace(/ (id|for|data-help-id|aria-describedby)="[^"]*"/g, "");
    };
    const mine = [...document.querySelectorAll("[data-panel=view_defaults] .channel")].map(strip).join("");
    const theirs = [...bare.querySelectorAll(".channel")].map(strip).join("");
    bare.remove();
    return { equal: mine === theirs, mine, theirs };
  });
  await check(same.equal, "its rows are the channel control's own markup, drawn by channel_rows.js with the 3D view's colour by depth", same);
  const clash = await look(page, async () => {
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
  limits = await look(page, () => ({ host: document.querySelector("[data-panel=view_defaults] .channel").parentElement.getBoundingClientRect().width,
    column: document.querySelector("[data-panel=view_defaults]").getBoundingClientRect().width }));
  await idle(page);
  const named = await look(page, () => [...document.querySelectorAll("[data-panel=view_defaults] *")].filter((e) => ["View", "Black point", "White point"].includes(e.textContent.trim()) && !e.children.length).length);
  await check(named === 0, "no element is labelled View, Black point or White point", named);
  await check(await look(page, () => getComputedStyle(document.querySelector("[data-panel=view_defaults] .channel").parentElement).display) === "grid", "the rows' host is a grid, so the sliders of every row line up");

  // a white point moved with the keyboard, three steps: one write, a moment after the last, the rest of the file and of the channel kept
  const write = held();
  w.driveHolds((c) => (c.kind === "write" ? write.hold() : null));
  n = writes();
  before = study();
  await page.locator("[data-panel=view_defaults] .channel").first().locator("input.white").focus();
  for (let k = 0; k < 3; k++) await unsettled(page).keyboard.press("ArrowLeft");
  await realWorldClock(page).past();
  await write.asked;
  await check(w.driveCalls().filter((c) => c.kind === "write").length === n + 1, "dragging a white point asks the store for one write, after the drag", w.driveCalls().filter((c) => c.kind === "write").length - n);
  write.release(); w.driveHolds(null); await idle(page);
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
  w.driveHolds((c) => (c.kind === "write" && once ? ((once = false), first.hold()) : null));
  await unsettled(page).keyboard.press("ArrowLeft");
  await realWorldClock(page).past();
  await first.asked;
  await look(page, () => { const i = document.querySelector('[data-panel=view_defaults] input[aria-label="Name of channel 2"]'); i.value = "Gamma"; i.dispatchEvent(new Event("change", { bubbles: true })); });
  first.release(); w.driveHolds(null); await idle(page);
  await check(study().channels?.[0]?.white === 251 && study().channels?.[1]?.name === "Gamma" && study().channels?.[1]?.white === 200,
    "a channel named while a moved point is being written: both are kept", study().channels);
  // colour by depth, ticked on the second channel: one write naming the palette its row shows, the rest of the file kept, and taken off again
  n = writes();
  before = study();
  await page.check("#view-depth-1"); await idle(page);
  await check(writes() === n + 1 && study().channels?.[1]?.depth === "turbo" && study().channels?.[1]?.name === "Gamma" && !study().channels?.[0]?.depth
    && JSON.stringify(without(study(), "channels")) === JSON.stringify(without(before, "channels")),
    "Colour by depth ticked writes the channel's depth, the palette its row shows, and keeps the rest", study().channels);
  await check(await page.getAttribute('[data-panel=view_defaults] .view-channel:nth-child(2) .v3-palette', "data-palette") === "turbo", "and the row's colour picker is that palette's picker");
  await page.click('[data-panel=view_defaults] .v3-palette'); await page.click('.v3-palettes [data-palette="viridis"]'); await idle(page);
  await check(writes() === n + 2 && study().channels?.[1]?.depth === "viridis", "another palette chosen is written in its place", study().channels?.[1]);
  await page.uncheck("#view-depth-1"); await idle(page);
  await check(writes() === n + 3 && study().channels?.[1]?.depth === null, "unticked, the channel is coloured by depth no more", study().channels?.[1]);
  // another study chosen and this one again, its channel fields drawn a second time over the ones it drew: a description typed is saved
  for (const id of [OTHER, "teststudy"]) { await page.click("#study-menu summary"); await page.click(`#study-list a[data-id="${id}"]`); await idle(page); }
  n = writes();
  await page.fill('[data-panel=view_defaults] input[aria-label="Description of channel 1"]', "Drawn again."); await page.press('[data-panel=view_defaults] input[aria-label="Description of channel 1"]', "Enter"); await idle(page);
  await check(writes() === n + 1 && study().channels?.[0]?.about === "Drawn again.", "the study chosen again, a channel's description typed is saved", study().channels);
});

// ---------- the study's looks (req/setup/settings/looks), before Tagging settings promotes the study ----------
await section("Looks", async () => {
  await onMain();
  await aspect(page, "model-view");
  await idle(page);
  const theme = await look(page, () => (matchMedia("(prefers-color-scheme: light)").matches && !document.documentElement.dataset.theme ? "light" : document.documentElement.dataset.theme || "dark"));
  const mark = theme === "light" ? "#445566" : "#112233";
  n = writes();
  let got = await looks();
  await check(JSON.stringify(got) === JSON.stringify({
    "model-view": { hidden: false, rail: true, rows: [["Marks", mark, "1.5", false]] },
    "model-edit": { hidden: false, rail: true, rows: [["Pen", "#ff00ff", null, false]] },
    tagging: { hidden: false, rail: true, rows: [["Card outline", "#0000ff", null, false]] },
    "areas-looks": { hidden: false, rail: true, rows: [["Area of interest", "#ffffff", "1.5", false], ["Damaged areas", "#ffffff", "1.5", false], ["Area being drawn", "#ffffff", "1.5", false]] },
  }) && writes() === n, "each look is a row in its part's section, the shell's areas in every study's, showing its default in the theme on show, none written", got);
  // each of the part's pictures beside the rows of the looks it draws, and drawn in a colour as it is chosen, before any write
  const figure = () => look(page, () => { const f = document.querySelector("#model-view .look-figure"), c = f?.querySelector(".look-picture svg circle");
    return f && { rows: [...f.querySelectorAll(".look-figure-rows .look-row")].map((r) => r.dataset.look), stroke: c && getComputedStyle(c).stroke }; });
  const pictured = await figure();
  await check(pictured?.rows.join() === "fx-mark" && pictured.stroke === (mark === "#445566" ? "rgb(68, 85, 102)" : "rgb(17, 34, 51)"), "the part's picture stands beside its own rows, drawn in their colours", pictured);
  await look(page, () => { const c = document.querySelector("#look-fx-mark"); c.value = "#00ff00"; c.dispatchEvent(new Event("input", { bubbles: true })); });
  await check((await figure())?.stroke === "rgb(0, 255, 0)" && writes() === n, "a colour being chosen redraws the picture at once, nothing written", await figure());
  // a look another part's picture draws around its own (data-context) is drawn there in the colour being chosen too
  const around = () => look(page, () => { const c = document.querySelector("#model-edit .look-picture svg circle[data-context]"); return c && getComputedStyle(c).stroke; });
  await check((await around()) === "rgb(0, 255, 0)", "a colour being chosen redraws every picture drawing that look, another part's too", await around());
  before = study();
  await look(page, () => { const c = document.querySelector("#look-fx-mark"); c.value = "#abcdef"; c.dispatchEvent(new Event("change", { bubbles: true })); });
  await idle(page);
  await check(writes() === n + 1 && JSON.stringify(study().looks) === JSON.stringify({ "fx-mark": { colour: "#abcdef" } }) && JSON.stringify(without(study(), "looks")) === JSON.stringify(without(before, "looks")),
    "a colour changed makes one write of the looks changed alone, every other key kept", study().looks);
  await check((await around()) === "rgb(171, 205, 239)", "a colour changed is drawn in every picture drawing that look, another part's too", await around());
  await check(/^Saved the Marks colour to the study\./.test(await status(page)) && (await looks())["model-view"].rows[0][3], "the status line says it, and the row offers its reset", [await status(page), (await looks())["model-view"]]);
  await page.fill("#look-fx-mark-w", "3"); await page.press("#look-fx-mark-w", "Tab"); await idle(page);
  await check(writes() === n + 2 && JSON.stringify(study().looks) === JSON.stringify({ "fx-mark": { colour: "#abcdef", width: 3 } }), "a width changed is kept beside the colour", study().looks);
  await page.fill("#look-fx-mark-w", "20"); await page.press("#look-fx-mark-w", "Tab"); await idle(page);
  const refused = await look(page, () => {
    const w = document.querySelector("#look-fx-mark-w"), row = w.closest(".look-row"), m = row.querySelector(".set-msg"), probe = document.body.appendChild(document.createElement("i"));
    probe.style.color = "var(--err)";
    const red = getComputedStyle(probe).color; probe.remove();
    return [m?.textContent, w.getAttribute("aria-invalid"), !!m && getComputedStyle(m).color === red, [...w.labels].map((l) => l.textContent).join()];
  });
  await check(writes() === n + 2 && refused[0] === "A width is 0.25 to 8." && refused[1] === "true" && refused[2], "a width out of bounds is refused in its own row, in red, and not written", refused);
  await check(refused[3] === "Width", "the width box is labelled Width", refused);
  await page.click("#model-view .look-reset"); await idle(page);
  await check(await look(page, () => document.querySelector("#look-fx-mark-w").getAttribute("aria-invalid") === null && document.querySelector("#model-view .look-row .set-msg").hidden), "the reset takes the refusal away");
  got = await looks();
  await check(writes() === n + 3 && JSON.stringify(study().looks) === JSON.stringify({}) && JSON.stringify(got["model-view"].rows) === JSON.stringify([["Marks", mark, "1.5", false]]),
    "the reset writes the look back to its default, and the row shows it", { file: study().looks, rows: got["model-view"].rows });
});

// ---------- Tagging settings ----------
await section("Tagging settings", async () => {
  await onMain();
  await aspect(page, "tagging");
  await page.waitForFunction(() => document.querySelector("#set-areas").selectedIndex >= 0 || !document.querySelector("#set-areas").disabled);
  await idle(page);
  const rows = await look(page, () => [...document.querySelectorAll("[data-panel=tagging] .set-row:not(.look-row)")].map((r) => [r.querySelector("label").textContent.trim(), r.querySelector(".help")?.dataset.help]));
  await check(JSON.stringify(rows) === JSON.stringify([["Tiles per image", "How many tiles an image is cut into, tagged one tile at a time. A tagger may choose another count in the Tiles menu."],
    ["Ring colour", "The ring drawn around the item being judged. Choose a colour the images do not carry."],
    ["Taggers mark damaged areas and areas of interest", "Ticked, anyone who may save to the study's data folders adds and removes an image's damaged areas and area of interest. Unticked, only those who manage the study do."]]),
  "Tagging settings holds the areas per image, the ring colour and who marks the areas, each with its (?)", rows);
  const gone = await look(page, () => ({ said: [...document.querySelectorAll("#setup-page *")].filter((e) => [...e.childNodes].some((n) => n.nodeType === 3 && /^(Images with a model|Locked)$|^Label of /.test(n.textContent.trim()))).length,
    measures: document.querySelectorAll("[id^=set-measure-], .set-measures").length }));
  await check(!gone.said && !gone.measures, "no Images with a model, no Locked, no Label of a measure on the settings page", gone);
  // the preview: n × n areas, one framed, the ring in its colour, following a change before the write is in
  const preview = () => look(page, () => { const p = document.querySelector("[data-panel=tagging] .tagging-preview"), f = p.querySelector(".framed");
    return { cells: p.querySelectorAll(".cells rect").length, framed: !!f.getAttribute("width"), at: ["x", "y"].map((k) => Math.round(+f.getAttribute(k))), picture: !!p.querySelector(".picture svg"), ring: getComputedStyle(p.querySelector(".picture .ring") ?? p.querySelector(".ring")).stroke }; });
  const rgb = (hex) => `rgb(${[1, 3, 5].map((k) => parseInt(hex.slice(k, k + 2), 16)).join(", ")})`;
  // nothing set in the study's file or its code: the controls and the preview show what a tagger gets, the whole field and the
  // page's own ring colour, and nothing is written
  const unset = await look(page, () => ({ areas: $("#set-areas").value, ring: $("#set-ring").value, mark: getComputedStyle(document.documentElement).getPropertyValue("--mark").trim().toLowerCase() }));
  await check(unset.areas === "1" && /^#[0-9a-f]{6}$/.test(unset.mark) && unset.ring === unset.mark && !study().truth, "with nothing set, Areas per image shows the whole field and Ring colour the page's own ring colour, unwritten", unset);
  await check((await preview()).cells === 1 && (await preview()).ring === rgb(unset.mark), "and the preview draws the whole field with a ring in that colour", await preview());
  const w8 = held();
  w.driveHolds((call) => (call.kind === "write" ? w8.hold() : null));
  before = study(); n = writes();
  await unsettled(page).selectOption("#set-areas", "6");
  await w8.asked;
  await check((await preview()).cells === 36 && (await preview()).framed && (await preview()).picture && (await preview()).at.join() === "80,20",
    "areas per image set to 6 × 6, the preview draws 36 areas over the study's picture, the one holding its ring framed, before the write is in", await preview());
  w.driveHolds(null); w8.release();
  await idle(page);
  await check(writes() === n + 1 && study().truth?.areas === 6 && JSON.stringify(without(study(), "truth")) === JSON.stringify(without(before, "truth")), "changing areas per image makes one write", study().truth);
  await look(page, () => { const c = document.querySelector("#set-ring"); c.value = "#12ab34"; c.dispatchEvent(new Event("input", { bubbles: true })); });
  await check((await preview()).ring === rgb("#12ab34"), "the ring colour chosen, the preview's ring takes it at once", await preview());
  await look(page, () => document.querySelector("#set-ring").dispatchEvent(new Event("change", { bubbles: true }))); await idle(page);
  await check(writes() === n + 2 && study().truth?.ring === "#12ab34" && study().truth?.areas === 6, "changing the ring colour makes one write, the areas kept", study().truth);
  await look(page, () => { for (const [id, v] of [["set-areas", "4"], ["set-ring", "#445566"]]) { const i = document.querySelector(`#${id}`); i.value = v; i.dispatchEvent(new Event("change", { bubbles: true })); } });
  await idle(page);
  await check(writes() === n + 4 && study().truth?.areas === 4 && study().truth?.ring === "#445566", "the areas and the ring colour changed one straight after the other are both kept", study().truth);
  await check((await preview()).cells === 16 && (await preview()).ring === rgb("#445566"), "and the preview follows both", await preview());
  // the section drawn again while the areas' save is under way, by a promotion saved first: it draws the areas asked for, and the
  // ring colour saved after keeps them
  {
    const promoted = held(), saved = held();
    let k = 0;
    w.driveHolds((c) => (c.kind !== "write" ? null : k++ === 0 ? promoted.hold() : saved.hold()));
    await stageAct(page, "#stage-up"); await unsettled(page).click("#stage-change-go");
    await promoted.asked;
    await unsettled(page).selectOption("#set-areas", "2");
    promoted.release();
    await saved.asked;
    await page.waitForFunction(() => !$("#stage-up").disabled);
    const shown = await value(page, "#set-areas");
    w.driveHolds(null); saved.release(); await idle(page);
    await check(shown === "2" && study().truth?.areas === 2, "drawn again by a stage change while the areas are saved, the section shows the areas asked for", { shown, truth: study().truth });
    await look(page, () => { const c = document.querySelector("#set-ring"); c.value = "#778899"; c.dispatchEvent(new Event("change", { bubbles: true })); }); await idle(page);
    await check(study().truth?.ring === "#778899" && study().truth?.areas === 2, "and the ring colour saved after it keeps the areas", study().truth);
  }
});

// last on the page, as it signs the page out: signed out in another tab as a promotion is written, the write held for it
await section("A promotion meeting a sign-out", async () => {
  await onMain();
  const stageWas = study().stage;
  const h = held(), id = root.studyFile().id;
  w.driveHolds((c) => (c.kind === "write" && c.id === id ? h.hold() : null));
  await expecting(/signed out|not saved|webmanifest|401/i, async () => {
    // the promotion sent and the sign-out made before the case, which lets the write go
    await stageAct(page, "#stage-up");
    await unsettled(page).click("#stage-change-go");
    await h.asked;
    await w.device().signedOutElsewhere(page, { cutting: true });
    await covering(page, "setup.stage", "copy", "signed-out", async () => {
      w.driveHolds(null); h.release();
      await until(page, () => $("#stage-msg").classList.contains("err"));
      await idle(page);
      const said = await look(page, () => $("#stage-msg").textContent);
      await check(/signed out/i.test(said) && study().stage === stageWas, "signed out elsewhere as a promotion is written: the stage says why it did not move", said);
    });
  });
  await deviceOf(page).close();
});

// ---------- the study in Review, as it comes in again ----------
await section("In Review", async () => {
  studyFile({ stage: "Review" });
  page = await settingsOpen();
  await aspect(page, "about");
  await check(await look(page, () => ["name", "description", "article"].every((k) => document.querySelector(`#set-${k}`).disabled)) && await value(page, "#set-name") === "Gadgets",
    "in Review the fields show their values and cannot be changed");
  await check(await look(page, () => document.querySelector("#set-show-article").disabled), "and Show the article now cannot be changed either");
  await check(await value(page, "#set-description") === "", "the description emptied stays empty when the study comes in again, whatever the study's code says", await value(page, "#set-description"));
  await deviceOf(page).close();
});

studyFile({ stage: "Develop" });
await section("A fresh device", async () => {
  // a fresh device with that Drive: the study page starts the channel at that point, its left bar the width the rows keep within
  page = await open(true);
  await openFromDrive(page, path.join(rootDir, "img1.png"), { in: DATA });
  await page.waitForFunction(() => /^Image loaded/.test($("#status").textContent));
  const start = await look(page, () => document.querySelector("#channels .channel input.white")?.value);
  await check(start === "251", "the study page opened afterwards starts the channel at that white point", start);
  const bar = await look(page, () => document.querySelector("#left").getBoundingClientRect().width);
  await check(limits.host <= bar && limits.host < limits.column, "its width is at most the study page's left bar's control width, not the column's", { ...limits, bar });
  await deviceOf(page).close();
});

await section("A study without some looks", async () => {
  // a study that declares no looks of a part: that section and its rail entry are not shown; Tagging settings stays. It takes no ground
  // truth either (no Python, as the Image Viewer), so it has no picture of an item ringed: Tagging settings asks for none
  w.studies.edit("teststudy", (m) => ({ ...m, looks: m.looks.filter((l) => l.part === "view") }));
  const asked = [];
  page = await settingsOpen({ study: { python: undefined }, prepare: (ctx) => ctx.on("request", (r) => asked.push(r.url())) });
  await aspect(page, "tagging");
  await idle(page);
  const got = await looks();
  await check(!got["model-view"].hidden && got["model-edit"].hidden && !got["model-edit"].rail && !got.tagging.hidden && !got.tagging.rows.length && !got["areas-looks"].hidden,
    "a part the study declares no looks for has no section and no rail entry; the shell's areas stay", got);
  const ring = asked.filter((u) => u.includes("/looks/ring.svg"));
  await check(!ring.length, "a study without ground truth: Tagging settings asks for no picture of an item ringed", ring);
  await deviceOf(page).close();
});

// ---------- who marks the areas, and the store matrix's cells, on one page ----------
// who marks the areas: where the file says none, the box shows unticked and nothing is written; first on a page whose open writes
// nothing, as the first open of the study writes the file with who marks them
await section("Who marks the areas", async () => {
  studyFile({ stage: "Develop", areas_by: undefined });
  n = writes();
  await onCells();
  await aspect(page, "tagging");
  await page.waitForFunction(() => !document.querySelector("#set-areas-by").disabled);
  await idle(page);
  const box = () => look(page, () => document.querySelector("#set-areas-by").checked);
  await check(!(await box()) && writes() === n && !("areas_by" in study()), "where the settings file says nothing of who marks the areas, the box shows unticked and nothing is written", { ticked: await box(), writes: writes() - n, file: study().areas_by });
  before = study();
  await page.click("#set-areas-by"); await idle(page);
  await check(writes() === n + 1 && study().areas_by === "taggers" && JSON.stringify(without(study(), "areas_by")) === JSON.stringify(without(before, "areas_by")),
    "ticked, it makes one write saying taggers mark the areas, which keeps every other key of the file", { writes: writes() - n, now: study().areas_by });
  await check(/^Saved who marks the areas to the study\./.test(await status(page)), "and the status line says it was saved", await status(page));
  await page.click("#set-areas-by"); await idle(page);
  await check(writes() === n + 2 && study().areas_by === "owner" && !(await box()), "unticked, it writes that the owner marks them", study().areas_by);
});

// ---------- the store matrix's cells of a settings row's save and the stage's (req/checks/store-matrix) ----------
// each change made behind the page while it rests, or under the save's write held for it
await section("Saves meeting a change", async () => {
  await onCells();
  await aspect(page, "about");
  const file = () => root.studyFile();
  const stageSaid = () => look(page, () => ({ text: $("#stage-msg").textContent, err: $("#stage-msg").classList.contains("err") }));
  const named = (name, { held: on = false } = {}) => page.fill("#set-name", name).then(() => (on ? unsettled(page) : page).press("#set-name", "Enter"));
  const promote = async ({ held: on = false } = {}) => { await stageAct(page, "#stage-up"); await (on ? unsettled(page) : page).click("#stage-change-go"); };
  // the settings file's write held from act() on, and the network cut once it is asked; returns what lets it go and the network back
  const cutUnder = async (act, shown) => {
    const h = held(), id = file().id;
    w.driveHolds((c) => (c.kind === "write" && c.id === id ? h.hold() : null));
    await act();
    await h.asked;
    await deviceOf(page).goesOffline(page, { cutting: true });
    await shown();
    return async () => { w.driveHolds(null); h.release(); await deviceOf(page).backOnline(page); await idle(page); };
  };
  // the settings file's write held from act() on, and change() made to the world while it is
  const underWrite = async (act, change) => {
    const h = held(), id = file().id;
    w.driveHolds((c) => (c.kind === "write" && c.id === id ? h.hold() : null));
    await act();
    await h.asked;
    await change();
    w.driveHolds(null); h.release();
    await idle(page);
  };
  let back;
  await expecting(/not saved|not synced|offline|disconnected/i, async () => {
    await covering(page, "setup.settings", "copy", "offline", async () => {
      back = await cutUnder(() => named("Offline name", { held: true }), () => until(page, () => /^Not saved/.test($("#status").textContent)));
      await check(/offline|internet/i.test(await status(page)), "a name saved as the network goes: the status line says it was not saved, and why", await status(page));
    });
    await back();
    await covering(page, "setup.stage", "copy", "offline", async () => {
      back = await cutUnder(() => promote({ held: true }), () => until(page, () => $("#stage-msg").classList.contains("err")));
      const said = await stageSaid();
      await check(/offline|internet/i.test(said.text) && study().stage === "Develop", "a promotion saved as the network goes: the stage says why it did not move", said);
    });
    await back();
  });
  // the held writes, let go, went through
  studyFile({ stage: "Develop", title: "Gadgets" });
  // the looks changed elsewhere since the page showed them: a look changed here is not saved over them, the status line says why
  // and the page shows them as they are now; changed again, it is saved beside the other
  const mark = async (colour) => { await page.fill("#look-fx-mark", colour); await idle(page); };
  await aspect(page, "model-view");
  await mark("#111111");
  studyFile({ looks: { "fx-mark": { colour: "#222222", width: 4 } } });
  await expecting(/not saved/i, async () => {
    await covering(page, "setup.settings", "copy", "edited", async () => {
      await mark("#333333");
      await check(JSON.stringify(study().looks) === JSON.stringify({ "fx-mark": { colour: "#222222", width: 4 } }) && /^Not saved/.test(await status(page)) && /changed elsewhere/.test(await status(page)),
        "a look changed over looks changed elsewhere is not saved, and the status line says why", { looks: study().looks, said: await status(page) });
    });
  });
  await check(await value(page, "#look-fx-mark") === "#222222" && await value(page, "#look-fx-mark-w") === "4", "and the page shows the looks as they are now", await value(page, "#look-fx-mark"));
  await mark("#333333");
  await check(JSON.stringify(study().looks) === JSON.stringify({ "fx-mark": { colour: "#333333", width: 4 } }), "changed again, the look is saved, the width set elsewhere kept", study().looks);
  studyFile({ stage: "Setup" });
  await covering(page, "setup.stage", "copy", "edited", async () => {
    await promote();
    const said = await stageSaid();
    await check(said.err && /changed elsewhere/.test(said.text) && study().stage === "Setup", "the stage moved elsewhere: the promotion is not saved, and the stage says why", said);
  });
  studyFile({ stage: "Develop" });
  await deviceOf(page).close();
  await onCells();
  await aspect(page, "about");
  const was = file().name;
  w.renameFile(file(), "renamed.json");
  const renamedFile = w.driveFiles().find((g) => g.parent === ROOT && g.name === "renamed.json");
  await expecting(/not saved/i, async () => {
    await covering(page, "setup.settings", "copy", "renamed", async () => {
      await named("Renamed name");
      await check(/renamed or moved/.test(await status(page)) && JSON.parse(renamedFile.bytes.toString()).title === "Gadgets", "the settings file renamed elsewhere: the name is not saved, and the status line says why", await status(page));
    });
  });
  await covering(page, "setup.stage", "copy", "renamed", async () => {
    await promote();
    const said = await stageSaid();
    await check(said.err && /renamed or moved/.test(said.text), "the settings file renamed elsewhere: the promotion is not saved, and the stage says why", said);
  });
  w.renameFile(renamedFile, was);
  // last, as they take the settings file away: deleted as a name is written, then binned as a promotion is
  await expecting(/not saved|not found|404/i, async () => {
    await covering(page, "setup.settings", "copy", "deleted", async () => {
      const gone = file();
      await underWrite(() => named("Deleted name", { held: true }), () => w.removeFile(gone));
      await check(/^Not saved/.test(await status(page)), "the settings file deleted as a name is written: the status line says it was not saved", await status(page));
    });
  });
  // a settings file there again, as Study Setup elsewhere would make it
  studyFile({ stage: "Develop", title: "Gadgets" });
  // the file the page last read, deleted since, is asked for at once with the root's listing, which names the new one
  await expecting(/404/, async () => {
    await covering(page, "setup.stage", "copy", "trashed", async () => {
      await underWrite(() => promote({ held: true }), () => w.trashFile(file()));
      const said = await stageSaid();
      await check(said.err && /bin/i.test(said.text), "the settings file binned as a promotion is written: the stage says it is in the bin", said);
    });
  });
  // last, as it signs the page out: signed out in another tab as a name is written, the write held for it
  w.restoreFile(file());
  await expecting(/signed out|not saved|webmanifest|401/i, async () => {
    // the name sent and the sign-out made before the case, which lets the write go
    const h = held(), id = file().id;
    w.driveHolds((c) => (c.kind === "write" && c.id === id ? h.hold() : null));
    await named("Signed out name", { held: true });
    await h.asked;
    await w.device().signedOutElsewhere(page, { cutting: true });
    await covering(page, "setup.settings", "copy", "signed-out", async () => {
      w.driveHolds(null); h.release();
      await idle(page);
      await check(/signed out/i.test(await status(page)) && study().title === "Gadgets", "signed out elsewhere as a name is written: the status line says it was not saved, and why", await status(page));
    });
  });
  await deviceOf(page).close();
});

await done(0);
