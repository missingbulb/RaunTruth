// Drives req/setup/batch and req/setup/images-models/name-filter in headless Chromium on TestStudy, against the stand-in Google of stand_in_drive.mjs: two folders, four images and
// two, one locked. The owner on Study Setup's Images & Models selects cards as a file list does - a click alone, Ctrl to toggle, Shift for a
// range, a checkbox, a folder's checkbox, Select all - and acts on the selection from the detail pane: Hidden from members and Request a model, each a flag on the images.
// Exits 1 on a failed check, 2 when it cannot run.
//   node web-tests/setup_batch_driver.mjs ANSWERS STUDIES ROOT
import { createHash } from "node:crypto";
import { standIn, idle, image, card, pickOf, head, listed, look } from "./world.mjs";

const [answers, studies, rootDir] = process.argv.slice(2);
const { w, root, EMAIL, open, check, done } = await standIn({ answers, studies, rootDir, gt: false });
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
  const settings = root.study();
  const held = w.driveFile(settings.index_file);
  return held ? { ...settings, tags: JSON.parse(held.bytes.toString()).tags, index: JSON.parse(held.bytes.toString()) } : settings;
};
// what the selection shows: the cards selected and their checkboxes, the detail pane's heading, Select all, the folders' checkboxes
const shown = (p) => look(p, () => {
  const name = (c) => c.querySelector(".label .name").textContent;
  const cards = [...document.querySelectorAll("#images-rows .img-row")];
  const box = (b) => (b.indeterminate ? "some" : b.checked ? "all" : "none");
  return { selected: cards.filter((c) => c.getAttribute("aria-selected") === "true").map(name), ticked: cards.filter((c) => c.querySelector(".pick")?.checked).map(name),
    pane: document.querySelector("#detail-pane .detail-name, #detail-pane .detail-none")?.textContent ?? null, bar: !!document.querySelector("#batch-bar"), all: box(document.querySelector("#batch-all")),
    folders: Object.fromEntries([...document.querySelectorAll("#images-rows .folder-head")].map((h) => [h.dataset.id, box(h.querySelector(".pick-folder"))])) };
});
const is = async (p, names, what) => {
  const s = await shown(p), want = [...names].sort().join(), pane = !names.length ? "No image selected" : names.length === 1 ? names[0] : `${names.length} images`;
  await check([...s.selected].sort().join() === want && [...s.ticked].sort().join() === want && s.pane === pane && !s.bar, what, s);
  return s;
};
const click = (p, name, modifiers = []) => p.click(`${card(name)} .label .name`, { modifiers });
// Esc in the list lets the selection go
const clear = async (p) => { await p.focus(`#images-rows .img-row[aria-selected="true"], #images-rows .img-row`); await p.keyboard.press("Escape"); };
const actions = (p) => look(p, () => [...document.querySelectorAll("#detail-pane .detail-acts > *")].filter((b) => b.checkVisibility()).map((b) => b.textContent.trim()));

const page = await open(true, { setup: true });
await page.setViewportSize({ width: 1400, height: 900 });
await page.waitForFunction(() => document.querySelectorAll("#images-rows .img-row").length === 6);
await idle(page);
await is(page, [], "nothing selected at first: every card has a checkbox, and there is no bar at the list's foot");

// a plain click selects that card alone
await click(page, "a2.png");
await is(page, ["a2.png"], "a click selects the card: aria-selected, its checkbox ticked, the detail pane shows it");
await check(JSON.stringify(await actions(page)) === JSON.stringify(["Hidden from members", "Request a model"]), "the detail pane offers Hidden from members and Request a model", await actions(page));
await check(await look(page, () => document.querySelector("#detail-pane .request-model").closest("[data-help]")?.dataset.help) === "Marks the images as Wanted in the members' list. It runs nothing.", "Request a model's help says what it does, and that it runs nothing");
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
await clear(page);
await page.click(`${head(B.id)} .pick-folder`);
await page.click(pickOf("a3.png"), { modifiers: ["Shift"] });
await is(page, ["a3.png", "b1.png", "b2.png"], "a Shift-click on a checkbox after a folder's checkbox adds that card, the folder's images kept");
await page.click(pickOf("a1.png"), { modifiers: ["Shift"] });
await is(page, ["a1.png", "a2.png", "a3.png", "b1.png", "b2.png"], "and a Shift-click on another runs the range from it, the folder's images kept");

// Select all follows the chip: the images listed
await clear(page);
await is(page, [], "Esc lets the selection go");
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
await is(page, ["a2.png"], "every image selected, the Locked chip on: the detail pane shows the one image listed");
await page.click('#images-chips [data-chip="all"]');
await clear(page);

// the name filter over the list: a part of the name, in either case, * standing for anything, lists as the chips do, together with
// them; the chips count what it lists, a folder it empties goes, and the selection, Select all, a tag and a folder's checkbox act on what is left
const filter = (p, text) => p.fill("#images-filter", text);
const names = async (p) => (await listed(p)).map((c) => c.name).join();
const counts = (p) => look(p, () => [...document.querySelectorAll("#images-chips .n")].map((n) => +n.textContent).join());
const heads = (p) => look(p, () => [...document.querySelectorAll("#images-rows .folder-head")].filter((h) => h.checkVisibility()).map((h) => h.dataset.id).join());
await page.click("#batch-all");
await filter(page, "B");
await check(await names(page) === "b1.png,b2.png" && await heads(page) === B.id, "a part of a name typed, in the other case, lists the images whose name holds it, and their folder alone", [await names(page), await heads(page)]);
await is(page, ["b1.png", "b2.png"], "the images it takes out of the list leave the selection, as with a chip");
await filter(page, "2.p");
await check(await names(page) === "a2.png,b2.png" && await counts(page) === "2,1,0,1", "the dot is a dot, and the chips count the images the name lists", [await names(page), await counts(page)]);
await is(page, ["b2.png"], "the selection narrows with what is typed");
await page.click('#images-chips [data-chip="locked"]');
await check(await names(page) === "a2.png" && await counts(page) === "2,1,0,1", "a chip and a name together list the images both let through", [await names(page), await counts(page)]);
await page.click('#images-chips [data-chip="all"]');
await filter(page, " a*g ");
await page.click("#batch-all");
await is(page, ["a1.png", "a2.png", "a3.png", "a4.png"], "* stands for anything, spaces around are no part of it, and Select all selects what is listed");
await clear(page);
await filter(page, "1");
await page.click("#tags-pane .tag-none");
await is(page, ["a1.png", "b1.png"], "a click in the tags pane selects its images among those listed");
await clear(page);
await page.click(`${head(A.id)} .pick-folder`);
await is(page, ["a1.png"], "a folder's checkbox selects its images listed");
await filter(page, "nothing-has-this");
await check(await names(page) === "" && await heads(page) === "" && await counts(page) === "0,0,0,0", "a name no image has lists none", [await names(page), await counts(page)]);
await is(page, [], "and nothing stays selected");
await page.focus("#images-filter");
await page.keyboard.press("Escape");
await check(await look(page, () => document.querySelector("#images-filter").value) === "" && await counts(page) === "6,1,0,5", "Esc in it clears it, every image listed again", await counts(page));
await is(page, [], "with none selected again");
const x = "#images-filter-clear";
await check(!(await page.isVisible(x)), "with nothing typed the field has no ×");
await filter(page, "b1");
await page.click(pickOf("b1.png"));
await check(await page.isVisible(x), "with a name typed the × stays, the keyboard elsewhere");
await page.click(x);
await check(await look(page, () => document.querySelector("#images-filter").value === "" && document.activeElement?.id === "images-filter") && await counts(page) === "6,1,0,5" && !(await page.isVisible(x)),
  "the × clears the field, lists every image, goes, and leaves the keyboard in the field", await counts(page));
await is(page, ["b1.png"], "and what was selected stays selected");
await clear(page);

// the selection survives a rail folder's click, and the bar shows inside the window with the list at its end
await click(page, "a1.png"); await click(page, "b2.png", ["Control"]);
await page.click(`#rail-folders [data-folder="${B.id}"]`);
await idle(page);
await is(page, ["a1.png", "b2.png"], "a folder of the rail chosen scrolls to it and keeps the selection");
// Request a model: a locked image in the selection holds it back; without it, each entry flagged in one write
const request = '#detail-pane .request-model';
await check(await look(page, (sel) => !document.querySelector(sel).disabled, request), "Request a model offered with no locked image selected");
await click(page, "a2.png", ["Control"]);
await check(await look(page, (sel) => document.querySelector(sel).disabled, request), "a locked image selected holds Request a model back");
await click(page, "a2.png", ["Control"]);
await page.click(request);
await idle(page);
const entries = Object.fromEntries((study().index.images || []).map((e) => [e.name, e]));
await check(entries["a1.png"]?.requested === true && entries["b2.png"]?.requested === true && !entries["a3.png"]?.requested, "Request a model flags each selected image's index entry", entries);
await is(page, ["a1.png", "b2.png"], "the selection kept once the write is done");
// a flag on each image, ticked where every image selected is requested, part-ticked where some are, and taken back by unticking it
const flagOf = (p) => look(p, (sel) => { const b = document.querySelector(sel); return b.indeterminate ? "some" : b.checked ? "all" : "none"; }, request);
await check(await flagOf(page) === "all", "Request a model is ticked where every image selected is requested", await flagOf(page));
await click(page, "a3.png", ["Control"]);
await check(await flagOf(page) === "some", "and part-ticked where only some are", await flagOf(page));
await click(page, "a3.png", ["Control"]);
await page.click(request);
await idle(page);
const unasked = Object.fromEntries((study().index.images || []).map((e) => [e.name, e]));
await check(!("requested" in unasked["a1.png"]) && !("requested" in unasked["b2.png"]) && await flagOf(page) === "none", "unticking it takes the request back off each selected image's index entry", unasked);
await page.click(request);
await idle(page);
await check(await flagOf(page) === "all", "and ticking it again asks once more", await flagOf(page));

// Hidden from members: a property of each selected image, no tag and no hide rule
const hiddenBox = "#detail-pane .image-hidden";
const boxState = (p) => look(p, (sel) => { const b = document.querySelector(sel); return b.indeterminate ? "some" : b.checked ? "all" : "none"; }, hiddenBox);
await check(await boxState(page) === "none", "with no selected image hidden the box is clear");
await click(page, "a3.png");
await page.check(hiddenBox);
await idle(page);
let kept = study();
await check(kept.tags?.images?.[rec["a3.png"].id]?.hidden === true && !(kept.hide || []).length && !(kept.tags?.images?.[rec["a3.png"].id]?.tags || []).length,
  "Hidden from members marks the image hidden in its record, with no tag and no hide rule", { hide: kept.hide, tags: kept.tags });
await check(kept.index.images.find((e) => e.name === "a3.png")?.hidden === true && !kept.index.images.find((e) => e.name === "a1.png")?.hidden, "and its index entry hidden, the others not", kept.index.images);
await check(/^Hid 1 image from members\./.test(await page.textContent("#status")), "it says it hid the image", await page.textContent("#status"));
await check(await look(page, (n) => document.querySelector(`#images-rows .img-row[data-id="${n}"]`).dataset.hidden === "true", rec["a3.png"].id), "and its card shows it hidden");
await click(page, "a1.png", ["Control"]);
await check(await boxState(page) === "some", "one hidden and one not selected: the box shows a part");
await page.check(hiddenBox);
await idle(page);
kept = study();
await check(kept.tags.images[rec["a1.png"].id]?.hidden === true && kept.tags.images[rec["a3.png"].id]?.hidden === true, "checked, it hides them both", kept.tags);
await page.uncheck(hiddenBox);
await idle(page);
kept = study();
await check(!kept.tags.images[rec["a1.png"].id] && !kept.tags.images[rec["a3.png"].id] && !kept.index.images.some((e) => e.hidden), "cleared, neither is hidden, and their records go with nothing left in them", kept.tags);
await done(0);
