// Drives req/setup/tags-panel, req/shell/data/hidden-tags and req/shell/data/tags on Study Setup's Images & Models in headless Chromium on
// TestStudy, against the stand-in Google of stand_in_drive.mjs: two folders, a1-a3 and b1, a1 and a2 tagged group:sick, a3 group:wild-type,
// a2 the hidden tag cohort:b, and a third folder holding only an empty folder. The owner sees the tags flat and the hidden tags apart, each
// row with its pencil, bin and eye and no menu; types tags into the detail pane's field for one image and for a selection, one save each, a
// held tag keeping the kind the study holds it as; sees a failed save in the pane with what was typed; selects a tag's images with a click;
// makes a tag hidden with its eye and back; renames one; takes one off every image; tags a folder, a folder of folders too; and takes a
// card's first tag off with its other chips kept - each in the files the study keeps. A study a page of before left hide rules in opens
// with each image a rule hid hidden itself, and the rules gone.
// Exits 1 on a failed check, 2 when it cannot run.
// How it works: a person's path, but for one check, which opens each folder's menu by its attribute and measures the list
// at once, before the page can hear of it: the moment between the two is one no wait can stop at.
//   node web-tests/setup_tags_driver.mjs ANSWERS STUDIES ROOT
import { expecting, standIn, idle, image, card, head, openDetail, shownTags, addInDetail, tagRow, tagTool, flipKind, answerTagDialog, look } from "./world.mjs";
import { createHash } from "node:crypto";

const [answers, studies, rootDir] = process.argv.slice(2);
const { w, root, open, deviceOf, check, done } = await standIn({ answers, studies, rootDir, gt: false });
const sha = (img) => createHash("sha256").update(img.bytes).digest("hex");
const A = root.folder("Slides"), B = root.folder("Fields"), C = root.folder("Cohorts");
C.folder("Day 1");
const pics = {}, rec = {};
let seed = 1;
for (const [f, n] of [[A, "a1.png"], [A, "a2.png"], [A, "a3.png"], [B, "b1.png"]]) { pics[n] = image.png(n, { width: 80, height: 60, seed: seed++ }); rec[n] = f.holds(pics[n]); }
const id = (n) => rec[n].id;
root.indexes(Object.entries(rec).map(([n, r]) => ({ id: r.id, name: n, folder: r.parent, path: [r.parent === A.id ? "Slides" : "Fields"], size: pics[n].bytes.length, sha: sha(pics[n]), modified: r.modified,
  tags: n === "a3.png" ? ["group:wild-type"] : n === "b1.png" ? [] : ["group:sick"] })), { folders: [{ id: A.id, name: "Slides" }, { id: B.id, name: "Fields" }] });
root.holdsIndex(null, { images: { [id("a1.png")]: { tags: ["group:sick"] }, [id("a2.png")]: { tags: ["group:sick"], hidden_tags: ["cohort:b"] }, [id("a3.png")]: { tags: ["group:wild-type"] } }, folders: {} });
root.saysStudy({ folders: [A.id, B.id, C.id] });

const INDEX = "RaunTruth-images.json";
const indexDoc = () => JSON.parse(String(w.driveFiles().find((f) => f.id === root.study().index_file).bytes));
const entries = () => Object.fromEntries(indexDoc().images.map((e) => [e.name, e]));
const tagsOf = () => indexDoc().tags;
// the index file's replaces since a point in the writes
const replaces = (k) => w.driveWrites().slice(k).filter(([w, n]) => w === "replace" && n === INDEX).length;
// what the tags pane lists: each row's tag and count, the tags and the hidden tags apart
const panel = (p) => look(p, () => {
  const rows = (sel) => [...document.querySelectorAll(`${sel} .tag-row[data-tag]`)].map((r) => `${r.dataset.tag} ${r.querySelector(".n").textContent}`);
  return { tags: rows("#tags-list"), hidden: rows("#hidden-tags-list"), title: document.querySelector("#hidden-tags-title").checkVisibility() };
});
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
// the names of the images selected, in the list's order
const selected = (p) => look(p, () => [...document.querySelectorAll('#images-rows .img-row[aria-selected="true"]')].map((c) => c.querySelector(".label .name").textContent));
const select = async (p, names) => {
  await p.click(`${card(names[0])} .label .name`);
  for (const n of names.slice(1)) await p.click(`${card(n)} .label .name`, { modifiers: ["Control"] });
};
const visit = async () => {
  const p = await open(true, { setup: true });
  await p.setViewportSize({ width: 1400, height: 900 });
  await p.waitForFunction(() => document.querySelectorAll("#images-rows .img-row").length === 4);
  await idle(p);
  return p;
};

let page = await visit();

// (1) the tags with their counts, flat; the hidden tags under a heading of their own; each row a pick, a pencil, a bin and an eye, and no menu
const first = await panel(page);
await check(same(first.tags, ["group:sick 2", "group:wild-type 1"]) && same(first.hidden, ["cohort:b 1"]) && first.title,
  "the pane lists the tags flat with their counts, and the hidden tags apart under their own heading", first);
const parts = await look(page, () => [...document.querySelectorAll("#tags-pane .tag-row[data-tag]")].map((r) => [...r.children].map((c) => c.className).join(" ")));
await check(parts.every((x) => x === "tag-pick tag-tool tag-rename tag-tool tag-take-off tag-tool tag-kind") && !(await page.locator("#tags-pane details, #tags-pane .tag-menu").count()),
  "each row is the tag, its pencil, its bin and its eye, with no ⋯ menu", parts);
const eyes = await look(page, () => [...document.querySelectorAll("#tags-pane .tag-kind")].map((b) => `${b.closest(".tag-row").dataset.tag} ${b.getAttribute("aria-pressed")} ${b.getAttribute("aria-label")}`));
await check(same(eyes, ["group:sick false Make group:sick hidden", "group:wild-type false Make group:wild-type hidden", "cohort:b true Make cohort:b a tag members see"]),
  "the eye makes a tag hidden, and is pressed on a hidden tag", eyes);
await check(await look(page, () => document.querySelector("#tags-list .tag-untagged .n")?.textContent === "1"), "No tags counts the one image carrying none");

// (2) a click on a tag selects its images; with Ctrl, beside the selection; No tags selects the images carrying none
await page.click(`${tagRow("group:sick")} .tag-pick`);
await check(same(await selected(page), ["a1.png", "a2.png"]), "a click on a tag selects its images", await selected(page));
await page.click(`${tagRow("group:wild-type")} .tag-pick`, { modifiers: ["Control"] });
await check(same(await selected(page), ["a1.png", "a2.png", "a3.png"]), "Ctrl and a click adds a tag's images to the selection", await selected(page));
await page.click("#tags-pane .tag-none");
await check(same(await selected(page), ["b1.png"]), "No tags selects the image carrying none", await selected(page));
await page.click(`${tagRow("cohort:b", "hidden_tags")} .tag-pick`);
await check(same(await selected(page), ["a2.png"]), "a hidden tag's click selects its images too", await selected(page));
// a tag clicked again: the selection it makes is the one already made, so the detail pane keeps what it shows, never drawn anew
await page.click(`${tagRow("group:sick")} .tag-pick`);
await idle(page);
const shown = await page.waitForSelector("#detail-pane > .detail", { state: "attached" });
await page.click(`${tagRow("group:sick")} .tag-pick`);
await idle(page);
await check(await look(page, (d) => d.isConnected, shown), "a tag's click that selects what is selected keeps the detail pane as it was");

// (3) a tag typed into the detail pane's field for two images, Enter: one save, on both, a new tag a tag members see, the index entries
// gaining it
await select(page, ["a1.png", "b1.png"]);
let k = w.driveWrites().length;
await addInDetail(page, "stained");
await idle(page);
await check(replaces(k) === 1, "a tag added to two images is one write of the index file", w.driveWrites().slice(k));
let t = tagsOf(), e = entries();
await check(["a1.png", "b1.png"].every((n) => t.images[id(n)].tags.includes("stained") && e[n].tags.includes("stained")), "the file and the index entries hold the tag on both images", { t: t.images, e });
await check(await page.inputValue("#detail-pane .tags-add") === "", "the field is cleared once it is saved");
// a tag's fields take at most 40 characters; a longer tag of before stays (req/shell/data/tags)
await page.locator("#detail-pane .tags-add").pressSequentially("x".repeat(45));
await check((await page.inputValue("#detail-pane .tags-add")).length === 40, "the tag field takes no more than 40 characters", await page.inputValue("#detail-pane .tags-add"));
await page.fill("#detail-pane .tags-add", "");

// (4) the eye makes a tag hidden: one save, every record holding it moves it to hidden_tags, the index entries lose it, and it lists under
// Hidden tags; pressed again it is a tag members see again
k = w.driveWrites().length;
await flipKind(page, "stained");
t = tagsOf(); e = entries();
await check(replaces(k) === 1 && ["a1.png", "b1.png"].every((n) => t.images[id(n)].hidden_tags?.includes("stained") && !t.images[id(n)].tags?.includes("stained") && !e[n].tags.includes("stained")),
  "the eye moves the tag to the hidden tags on every image, in one write, out of the index entries", { t: t.images, e });
await check((await panel(page)).hidden.includes("stained 2") && !(await panel(page)).tags.some((r) => r.startsWith("stained")), "the pane lists it under Hidden tags", await panel(page));
await check(/^Made stained a hidden tag\./.test(await page.textContent("#status")), "the status line says so", await page.textContent("#status"));
await flipKind(page, "stained", "hidden_tags");
t = tagsOf();
await check(["a1.png", "b1.png"].every((n) => t.images[id(n)].tags?.includes("stained") && !t.images[id(n)].hidden_tags?.includes("stained")), "pressed again, it is a tag members see on them all", t.images);
await flipKind(page, "stained");

// (5) a tag the study holds keeps its kind: typed into one image's field it is added as the hidden tag it is
await openDetail(page, "a3.png");
await addInDetail(page, "stained");
await idle(page);
await check(tagsOf().images[id("a3.png")].hidden_tags?.includes("stained") && !tagsOf().images[id("a3.png")].tags?.includes("stained"), "a held hidden tag typed is added as a hidden tag", tagsOf().images[id("a3.png")]);
await check(same(await shownTags(page), ["group:wild-type", "hidden stained"]), "the field shows the tag and, marked off the page, the hidden tag, inside it", await shownTags(page));
await check(!(await page.locator("#detail-pane .tags-add-hidden, #detail-pane input[type=checkbox]:not(.image-hidden, .request-model)").count()), "the pane has no Hidden tag box");

// (6) a save that fails says so in the pane's line, as an error, and keeps what was typed; once the store is back, Enter saves
w.driveDown();
await expecting(/Failed to fetch|ERR_FAILED|not saved|Not saved/i, async () => {
  await addInDetail(page, "late");
  await page.waitForFunction(() => document.querySelector("#detail-pane .tags-msg")?.textContent);
});
const failed = await look(page, () => ({ text: document.querySelector("#detail-pane .tags-add").value, msg: document.querySelector("#detail-pane .tags-msg").textContent,
  err: document.querySelector("#detail-pane .tags-msg").classList.contains("err") }));
await check(failed.text === "late" && /^Not saved to Google Drive: /.test(failed.msg) && failed.err, "a failed save says so in the pane's error line, keeping the tag typed", failed);
// a line below the pane's fold says nothing to the person who typed
const sees = () => look(page, () => { const m = document.querySelector("#detail-pane .tags-msg"), r = m.getBoundingClientRect(), hit = document.elementFromPoint(r.left + 4, r.bottom - 4);
  return { seen: hit === m, line: [r.top, r.bottom], pane: document.querySelector("#detail-pane").getBoundingClientRect().bottom }; });
await page.setViewportSize({ width: 1400, height: 900 });
await check((await sees()).seen, "the line is in view in a laptop's window, the pane not scrolled", await sees());
w.driveDown(false);
await page.press("#detail-pane .tags-add", "Enter");
await idle(page);
await check(tagsOf().images[id("a3.png")].tags.includes("late"), "once the store is back, Enter saves", tagsOf().images[id("a3.png")]);

// kept in the study's file, which the pane is drawn from on a visit as (1) shows
t = tagsOf();
await check(t.images[id("a3.png")].tags.includes("late") && ["a1.png", "b1.png", "a3.png"].every((n) => t.images[id(n)].hidden_tags?.includes("stained")),
  "the file keeps the tag and the hidden tag on their images", t.images);

// (7) the pencil: a refused name says why in the dialog; group:sick to group:ill in one save, no hide rule anywhere
await tagTool(page, "group:sick", "rename");
await answerTagDialog(page, { text: "group:ill!" });
await check(await look(page, () => document.querySelector("#tag-dlg").open && document.querySelector("#tag-dlg-msg").textContent === "A tag is words of letters and digits joined by hyphens or colons, like damaged-slide or group:sick."),
  "a name the parser refuses keeps the dialog open, saying the parser's sentence");
k = w.driveWrites().length;
await page.fill("#tag-dlg-text", "group:ill");
await page.click("#tag-dlg-go");
await idle(page);
t = tagsOf(); e = entries();
await check(replaces(k) === 1, "the rename is one write of the index file", w.driveWrites().slice(k));
await check(t.images[id("a1.png")].tags.includes("group:ill") && !JSON.stringify(t).includes("group:sick") && e["a2.png"].tags.includes("group:ill") && !JSON.stringify(e).includes("group:sick"),
  "every image's record and index entry renamed", { t, e });
await check(!(root.study().hide || []).length, "no hide rule is written", root.study());

// (8) the bin: the dialog names the count; Cancel writes nothing; confirming removes it everywhere in one save
await tagTool(page, "stained", "take-off", "hidden_tags");
await check(await page.textContent("#tag-dlg-title") === "Take stained off all 3 images?", "the dialog names the count", await page.textContent("#tag-dlg-title"));
k = w.driveWrites().length;
await page.click('#tag-dlg button[value="close"]');
await idle(page);
await check(w.driveWrites().length === k && tagsOf().images[id("a1.png")].hidden_tags.includes("stained"), "Cancel writes nothing");
await tagTool(page, "stained", "take-off", "hidden_tags");
await page.click("#tag-dlg-go");
await idle(page);
t = tagsOf();
await check(replaces(k) === 1 && !JSON.stringify(t).includes("stained"), "confirming takes it off the images and the folders in one write", { w: w.driveWrites().slice(k), t });

// (9) folders carrying tags given them before: each heading shows its chips, the images under it hold them, and its menu offers
// no tagging (req/shell/data/tags); a tag made hidden, every folder's record holds it under hidden_tags; a chip's × takes it off
await deviceOf(page).close();
root.holdsIndex(null, { ...tagsOf(), folders: { [A.id]: { tags: ["day:1", "mouse:7"] }, [B.id]: { tags: ["mouse:7"] }, [C.id]: { tags: ["cohort-a", "cohort-b"] } } });
page = await visit();
// (a menu opened is out of the list's own layout from the start, before the page has placed it: WebKit may draw a frame
// between the two, where the menu would have the list scroll; so each is measured as it opens, before the page hears)
const opening = await look(page, () => {
  const rows = document.querySelector("#images-rows"), size = () => [rows.clientWidth, rows.clientHeight, rows.scrollWidth, rows.scrollHeight].join();
  return [...rows.querySelectorAll("details.folder-menu")].map((menu) => { const was = size(); menu.open = true; const now = size(); menu.open = false;
    return { was, now, items: [...menu.querySelectorAll(".item")].map((i) => i.textContent).join() }; });
});
await check(opening.length === 4 && opening.every((o) => o.was === o.now), "a folder's menu opening leaves the list's size and scroll as they were", opening);
await check(opening.every((o) => o.items === "Update previews,Show in Drive"), "and it offers no tagging of the folder", opening);
await flipKind(page, "mouse:7");
const folder = tagsOf().folders[A.id];
await check(same(folder?.tags, ["day:1"]) && same(folder?.hidden_tags, ["mouse:7"]) && same(tagsOf().folders[B.id]?.hidden_tags, ["mouse:7"]), "each folder's record holds the tag and the hidden tag", tagsOf().folders);
await check(await page.isVisible(`${head(A.id)} .folder-tags .tag-chip[data-tag="day:1"]`) && await page.isVisible(`${head(A.id)} .folder-tags .tag-chip.off-page[data-tag="mouse:7"]`),
  "the folder's heading shows the chip of each");
await page.click(`${head(C.id)} .folder-tags .tag-chip[data-tag="cohort-b"] .untag`);
await idle(page);
await check(same(tagsOf().folders[C.id]?.tags, ["cohort-a"]), "a folder's tag is taken off from its heading, a folder of folders' too", tagsOf().folders[C.id]);

// (10) renamed onto a hidden tag, a tag becomes hidden; the pane lists each string once
await tagTool(page, "late", "rename");
await answerTagDialog(page, { text: "cohort:b" });
await idle(page);
t = tagsOf();
await check(t.images[id("a3.png")].hidden_tags?.includes("cohort:b") && !t.images[id("a3.png")].tags?.includes("cohort:b") && !JSON.stringify(t).includes('"late"'),
  "a tag renamed onto a hidden tag becomes that hidden tag", t.images[id("a3.png")]);
const once = await panel(page), word = (rows) => rows.map((r) => r.split(" ")[0]);
await check(!word(once.tags).some((x) => word(once.hidden).includes(x)) && once.tags.includes("day:1 3") && once.hidden.includes("mouse:7 4"),
  "the pane lists each string once, a folder's tag counted for every image under it", once);

// (11) the first of a card's tags taken off from the detail pane: the card's other chips stay as
// they are (the page tests' no-rebuild guard)
await openDetail(page, "b1.png");
for (const x of ["aa", "bb", "cc"]) { await addInDetail(page, x); await idle(page); }
await page.click('#detail-pane .tag-field .tag-chip[data-tag="aa"] .untag');
await idle(page);
await check(same(tagsOf().images[id("b1.png")].tags, ["bb", "cc"]) && await page.isVisible(`${card("b1.png")} .tag-chip[data-tag="cc"]`), "the first of a card's tags taken off, the rest kept", tagsOf().images[id("b1.png")]);

// an image added to the study elsewhere since this page listed the folders, a model asked for it: a tag saved here leaves it in the
// index, with its number and what was asked
{
  const late = A.holds(image.png("late.png", { width: 8, height: 8, seed: 40 })), held = indexDoc(), n = held.next;
  root.holdsIndex({ images: [...held.images, { id: late.id, n, name: "late.png", folder: A.id, path: ["Slides"], size: late.bytes.length, sha: sha(late), modified: late.modified, tags: ["late-tag"], requested: true }], next: n + 1 },
    { ...held.tags, images: { ...held.tags.images, [late.id]: { tags: ["late-tag"] } } });
  await addInDetail(page, "dd"); await idle(page);
  const now = entries()["late.png"];
  await check(now?.n === n && now.requested === true && now.tags.includes("late-tag") && entries()["b1.png"].tags.includes("dd") && indexDoc().images.length === 5,
    "an image listed elsewhere since stays in the index as a tag is saved here, its number and the model asked for it kept", { now, images: indexDoc().images.map((i) => i.name) });
  root.holdsIndex({ images: indexDoc().images.filter((i) => i.id !== late.id) }, { ...tagsOf(), images: Object.fromEntries(Object.entries(tagsOf().images).filter(([k]) => k !== late.id)) });
  w.removeFile(late);
}

// (12) hide rules a page of before left: the study opened, each image a rule hid is hidden itself, a "hidden" tag that rule named taken
// off, and the rules gone, in one write
t = tagsOf();
root.holdsIndex(null, { ...t, images: { ...t.images, [id("a3.png")]: { ...t.images[id("a3.png")], tags: [...t.images[id("a3.png")].tags, "hidden"] } } });
root.saysStudy({ hide: ["day:1", "hidden"] });
await deviceOf(page).close();
page = await visit();
t = tagsOf(); e = entries();
await check(!(root.study().hide || []).length, "the rules are gone from the study file", root.study());
await check(["a1.png", "a2.png", "a3.png"].every((n) => t.images[id(n)].hidden === true && e[n].hidden === true) && !t.images[id("b1.png")].hidden && !e["b1.png"].hidden,
  "each image a rule hid is hidden itself, in its record and its index entry; the others are not", { t: t.images, e });
await check(!t.images[id("a3.png")].tags.includes("hidden"), "the hidden tag the Hide of before gave is taken off", t.images[id("a3.png")]);
await check(await look(page, () => [...document.querySelectorAll('#images-rows .img-row[data-hidden="true"]')].length) === 3, "their cards show them hidden");
await deviceOf(page).close();
await done(0);
