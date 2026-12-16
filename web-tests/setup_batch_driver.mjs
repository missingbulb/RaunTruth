// Drives req/setup/batch in headless Chromium on TestStudy, against the stand-in Google of stand_in_drive.mjs: two folders, four images and
// two, one locked. The owner on Study Setup's Images & Models selects cards as a file list does - a click alone, Ctrl to toggle, Shift for a
// range, a checkbox, a folder's checkbox, Select all - and acts on the selection from the bar at the list's foot: Hide and Request a model.
// Exits 1 on a failed check, 2 when it cannot run.
//   node web-tests/setup_batch_driver.mjs ANSWERS STUDIES ROOT
import { createHash } from "node:crypto";
import { standIn } from "./stand_in_drive.mjs";
import { idle } from "./page_until.mjs";
import { image } from "./images.mjs";
import { card, pickOf, head } from "./setup_images_page.mjs";

const [answers, studies, rootDir] = process.argv.slice(2);
const { root, FILES, EMAIL, open, check, done } = await standIn({ answers, studies, rootDir, gt: false });
const sha = (img) => createHash("sha256").update(img.bytes).digest("hex");
const A = root.folder("Slides"), B = root.folder("Fields");
const NAMES = { A: ["a1.png", "a2.png", "a3.png", "a4.png"], B: ["b1.png", "b2.png"] };
const pics = {}, rec = {};
let seed = 1;
for (const [k, f] of [["A", A], ["B", B]]) for (const n of NAMES[k]) { pics[n] = image.png(n, { width: 80, height: 60, seed: seed++ }); rec[n] = f.holds(pics[n]); }
const locked = A.holds({ name: "a2_model.json", bytes: Buffer.from(JSON.stringify({ format: "rauntruth-model/2", study: "teststudy/1", image: { name: "a2.png" }, model: { labels: [], marks: [], checked: false, size: [80, 60] }, history: [], snapshots: {} })) });
root.indexes(Object.entries(rec).map(([n, r]) => ({ id: r.id, name: n, folder: r.parent, path: [r.parent === A.id ? "Slides" : "Fields"], size: pics[n].bytes.length, sha: sha(pics[n]), modified: r.modified })),
  { folders: [{ id: A.id, name: "Slides" }, { id: B.id, name: "Fields" }] });
root.saysStudy({ folders: [A.id, B.id], marks: { [sha(pics["a2.png"])]: { locked: { file: locked.id, by: EMAIL } } } });

const study = () => {
  const settings = JSON.parse(FILES.find((f) => f.parent === root.id && f.name === "rauntruth-study.json").bytes.toString());
  const held = FILES.find((f) => f.id === settings.index_file);
  return held ? { ...settings, tags: JSON.parse(held.bytes.toString()).tags, index: JSON.parse(held.bytes.toString()) } : settings;
};
// what the selection shows: the cards selected and their checkboxes, the bar's words, Select all, the folders' checkboxes
const shown = (p) => p.evaluate(() => {
  const name = (c) => c.querySelector(".label .name").textContent;
  const cards = [...document.querySelectorAll("#images-rows .img-row")];
  const box = (b) => (b.indeterminate ? "some" : b.checked ? "all" : "none");
  return { selected: cards.filter((c) => c.getAttribute("aria-selected") === "true").map(name), ticked: cards.filter((c) => c.querySelector(".pick")?.checked).map(name),
    says: document.querySelector("#batch-for").textContent, bar: document.querySelector("#batch-bar").hidden, all: box(document.querySelector("#batch-all")),
    folders: Object.fromEntries([...document.querySelectorAll("#images-rows .folder-head")].map((h) => [h.dataset.id, box(h.querySelector(".pick-folder"))])) };
});
const is = async (p, names, what) => {
  const s = await shown(p), want = [...names].sort().join(), says = names.length ? `${names.length} selected` : "";
  await check([...s.selected].sort().join() === want && [...s.ticked].sort().join() === want && s.says === says && s.bar === !names.length, what, s);
  return s;
};
const click = (p, name, modifiers = []) => p.click(`${card(name)} .label .name`, { modifiers });
const actions = (p) => p.evaluate(() => [...document.querySelectorAll("#batch-bar button:not(#batch-clear)")].filter((b) => b.checkVisibility()).map((b) => b.textContent.trim()));

const page = await open(true, { setup: true });
await page.setViewportSize({ width: 1400, height: 900 });
await page.waitForFunction(() => document.querySelectorAll("#images-rows .img-row").length === 6);
await idle(page);
await is(page, [], "nothing selected at first: every card has a checkbox, the bar hidden");

// a plain click selects that card alone
await click(page, "a2.png");
await is(page, ["a2.png"], "a click selects the card: aria-selected, its checkbox ticked, the bar says 1 selected");
await check(JSON.stringify(await actions(page)) === JSON.stringify(["Add a tag…", "Take a tag off…", "Request a model", "Hide"]), "the bar offers Add a tag…, Take a tag off…, Request a model and Hide", await actions(page));
await click(page, "a3.png");
await is(page, ["a3.png"], "a click on another card selects it alone");

// Ctrl-click adds, and again removes
await click(page, "a1.png", ["Control"]);
await is(page, ["a1.png", "a3.png"], "a Ctrl-click adds a card to the selection");
await click(page, "a1.png", ["Control"]);
await is(page, ["a3.png"], "a Ctrl-click again takes it off");

// Shift-click: a range from the card clicked before
await click(page, "a1.png");
await click(page, "a4.png", ["Shift"]);
await is(page, ["a1.png", "a2.png", "a3.png", "a4.png"], "a click on the 1st then a Shift-click on the 4th selects all four");
await check((await shown(page)).folders[A.id] === "all" && (await shown(page)).folders[B.id] === "none", "the first folder's checkbox checked, the second's not", (await shown(page)).folders);
await click(page, "a3.png");
await click(page, "b1.png", ["Shift"]);
await is(page, ["a3.png", "a4.png", "b1.png"], "a Shift-click across a folder's heading selects the cards between, the heading skipped");
const across = await shown(page);
await check(across.folders[A.id] === "some" && across.folders[B.id] === "some" && across.all === "some", "each folder's checkbox and Select all show a part selected", across);

// a checkbox toggles its card without clearing the others
await page.click(pickOf("b2.png"));
await is(page, ["a3.png", "a4.png", "b1.png", "b2.png"], "a card's checkbox adds it, the others kept");
await check((await shown(page)).folders[B.id] === "all", "with both its images selected the second folder's checkbox is checked", (await shown(page)).folders);
await page.click(pickOf("a3.png"));
await is(page, ["a4.png", "b1.png", "b2.png"], "a card's checkbox again takes it off, the others kept");

// a folder's checkbox: every image of it, then none
await page.click(`${head(A.id)} .pick-folder`);
await is(page, ["a1.png", "a2.png", "a3.png", "a4.png", "b1.png", "b2.png"], "a folder's checkbox selects its images, the others kept");
await page.click(`${head(B.id)} .pick-folder`);
await is(page, ["a1.png", "a2.png", "a3.png", "a4.png"], "a checked folder's checkbox lets its images go");
await check((await shown(page)).folders[B.id] === "none", "and is unchecked", (await shown(page)).folders);

// a Shift-click on a checkbox after a folder's checkbox keeps what the folder's checkbox selected
await page.click("#batch-clear");
await page.click(`${head(B.id)} .pick-folder`);
await page.click(pickOf("a3.png"), { modifiers: ["Shift"] });
await is(page, ["a3.png", "b1.png", "b2.png"], "a Shift-click on a checkbox after a folder's checkbox adds that card, the folder's images kept");
await page.click(pickOf("a1.png"), { modifiers: ["Shift"] });
await is(page, ["a1.png", "a2.png", "a3.png", "b1.png", "b2.png"], "and a Shift-click on another runs the range from it, the folder's images kept");

// Select all follows the chip: the images listed
await page.click("#batch-clear");
await is(page, [], "the bar's × clears the selection, and the bar goes");
await page.click('#images-chips [data-chip="locked"]');
await page.click("#batch-all");
await is(page, ["a2.png"], "with the Locked chip on, Select all selects the one image listed");
await page.click('#images-chips [data-chip="all"]');
await is(page, ["a2.png"], "the selection survives the chip's change");
await check((await shown(page)).all === "some", "Select all shows a part of the images listed selected", await shown(page));
await page.click("#batch-all");
await is(page, ["a1.png", "a2.png", "a3.png", "a4.png", "b1.png", "b2.png"], "Select all selects every image listed");
await page.click("#batch-all");
await is(page, [], "Select all again lets them go");

// a filter takes what it no longer lists out of the selection: what the bar counts is what is listed, and what is acted on
await page.click("#batch-all");
await page.click('#images-chips [data-chip="none"]');
await is(page, ["a1.png", "a3.png", "a4.png", "b1.png", "b2.png"], "the No model chip on, the locked image leaves the selection with the list");
await page.click('#images-chips [data-chip="all"]');
await is(page, ["a1.png", "a3.png", "a4.png", "b1.png", "b2.png"], "and the chip back on All, it is not selected again");
await page.click('#images-chips [data-chip="locked"]');
await is(page, [], "the Locked chip on, none of the selected images is listed and nothing stays selected");
await page.click('#images-chips [data-chip="all"]');
await page.click("#batch-all");
await page.click('#images-chips [data-chip="locked"]');
await page.click("#batch-tag");
await page.waitForFunction(() => document.querySelector("#tag-dlg").open);
const asked = await page.textContent("#tag-dlg-title");
await page.keyboard.press("Escape");
await check(asked === "Add a tag to 1 image" && (await shown(page)).says === "1 selected", "Add a tag… asks for as many images as the bar counts", { asked, says: (await shown(page)).says });
await page.click('#images-chips [data-chip="all"]');
await page.click("#batch-clear");

// the selection survives a rail folder's click, and the bar shows inside the window with the list at its end
await click(page, "a1.png"); await click(page, "b2.png", ["Control"]);
await page.click(`#rail-folders [data-folder="${B.id}"]`);
await idle(page);
await is(page, ["a1.png", "b2.png"], "a folder of the rail chosen scrolls to it and keeps the selection");
await page.evaluate(() => { const r = document.querySelector("#images-rows"); r.scrollTop = r.scrollHeight; });
const bar = await page.evaluate(() => { const b = document.querySelector("#batch-bar").getBoundingClientRect(); return { top: b.top, bottom: b.bottom, h: innerHeight, w: b.width }; });
await check(bar.w > 0 && bar.top >= 0 && bar.bottom <= bar.h, "the bar shows inside the window with the list scrolled to its end", bar);

// Request a model: a locked image in the selection holds it back; without it, each entry flagged in one write
await check(await page.evaluate(() => !document.querySelector("#batch-request").disabled), "Request a model offered with no locked image selected");
await click(page, "a2.png", ["Control"]);
await check(await page.evaluate(() => document.querySelector("#batch-request").disabled), "a locked image selected holds Request a model back");
await click(page, "a2.png", ["Control"]);
await page.click("#batch-request");
await idle(page);
const entries = Object.fromEntries((study().index.images || []).map((e) => [e.name, e]));
await check(entries["a1.png"]?.requested === true && entries["b2.png"]?.requested === true && !entries["a3.png"]?.requested, "Request a model flags each selected image's index entry", entries);
await is(page, [], "the selection let go once the write is done");

// Hide: each selected image tagged hidden, and hidden made a tag that hides
await click(page, "a3.png");
await page.click("#batch-hide");
await idle(page);
const kept = study();
await check((kept.hide || []).includes("hidden") && (kept.tags?.images?.[rec["a3.png"].id]?.tags || []).includes("hidden") && Object.keys(kept.tags?.images || {}).length === 1,
  "Hide tags the selected image hidden, and hidden becomes a tag that hides", { hide: kept.hide, tags: kept.tags });
await check(/^Hid 1 image from the study\./.test(await page.textContent("#status")), "Hide says it hid the image", await page.textContent("#status"));
await is(page, [], "nothing selected after the write, the list drawn again");

// Take a tag off… is there to press only while a selected image holds a tag of its own
const untag = (p) => p.evaluate(() => document.querySelector("#batch-untag").disabled);
await click(page, "a1.png");
await check(await untag(page), "Take a tag off… is off with no selected image holding a tag of its own");
await click(page, "a3.png", ["Control"]);
await check(!(await untag(page)), "and on once a selected image holds one", await shown(page));
await done(0);
