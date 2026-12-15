// Drives req/setup/tags-panel, req/shell/data/hidden-tags and req/shell/data/tags on Study Setup's Images & Models in headless Chromium on
// TestStudy, against the stand-in Google of stand_in_drive.mjs: two folders, a1-a3 and b1, a1 and a2 tagged group:sick, a3 group:wild-type,
// a2 the hidden tag cohort:b, and a third folder holding only an empty folder. The owner sees the tags flat and the hidden tags apart, adds
// both kinds to a selection in one save each, is refused a string an image holds as the other kind, sees a failed save in the dialog with
// what was typed, makes a tag a hide rule beside one another manager wrote, renames one, takes one off every image with its rule, and tags
// a folder, a folder of folders too - each in the files the study keeps.
// Exits 1 on a failed check, 2 when it cannot run.
//   node web-tests/setup_tags_driver.mjs ANSWERS STUDIES ROOT
import { createHash } from "node:crypto";
import { expecting } from "./harness.mjs";
import { standIn } from "./stand_in_drive.mjs";
import { idle } from "./page_until.mjs";
import { image } from "./images.mjs";
import { card, head, openDetail, shownTags, addInDetail, tagRow, tagMenu, tagMenuItems, hideRule, answerTagDialog, tagFolder } from "./setup_images_page.mjs";

const [answers, studies, rootDir] = process.argv.slice(2);
const { w, root, FILES, writes, open, check, done } = await standIn({ answers, studies, rootDir, gt: false });
const sha = (img) => createHash("sha256").update(img.bytes).digest("hex");
const A = root.folder("Slides"), B = root.folder("Fields"), C = root.folder("Cohorts"), D = C.folder("Day 1");
const pics = {}, rec = {};
let seed = 1;
for (const [f, n] of [[A, "a1.png"], [A, "a2.png"], [A, "a3.png"], [B, "b1.png"]]) { pics[n] = image.png(n, { width: 80, height: 60, seed: seed++ }); rec[n] = f.holds(pics[n]); }
const id = (n) => rec[n].id;
root.indexes(Object.entries(rec).map(([n, r]) => ({ id: r.id, name: n, folder: r.parent, path: [r.parent === A.id ? "Slides" : "Fields"], size: pics[n].bytes.length, sha: sha(pics[n]), modified: r.modified,
  tags: n === "a3.png" ? ["group:wild-type"] : n === "b1.png" ? [] : ["group:sick"] })), { folders: [{ id: A.id, name: "Slides" }, { id: B.id, name: "Fields" }] });
root.holdsIndex(null, { images: { [id("a1.png")]: { tags: ["group:sick"] }, [id("a2.png")]: { tags: ["group:sick"], hidden_tags: ["cohort:b"] }, [id("a3.png")]: { tags: ["group:wild-type"] } }, folders: {} });
root.saysStudy({ folders: [A.id, B.id, C.id] });

const INDEX = "RaunTruth-images.json";
const indexDoc = () => JSON.parse(String(FILES.find((f) => f.id === root.study().index_file).bytes));
const entries = () => Object.fromEntries(indexDoc().images.map((e) => [e.name, e]));
const tagsOf = () => indexDoc().tags;
// the index file's replaces since a point in the writes
const replaces = (k) => writes.slice(k).filter(([w, n]) => w === "replace" && n === INDEX).length;
// what the tags pane lists: each row's tag and count, the tags and the hidden tags apart
const panel = (p) => p.evaluate(() => {
  const rows = (sel) => [...document.querySelectorAll(`${sel} .tag-row[data-tag]`)].map((r) => `${r.dataset.tag} ${r.querySelector(".n").textContent}`);
  return { tags: rows("#tags-list"), hidden: rows("#hidden-tags-list"), title: document.querySelector("#hidden-tags-title").checkVisibility() };
});
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const select = async (p, names) => {
  await p.click(`${card(names[0])} .label .name`);
  for (const n of names.slice(1)) await p.click(`${card(n)} .label .name`, { modifiers: ["Control"] });
};

let page = await open(true, { setup: true });
await page.setViewportSize({ width: 1400, height: 900 });
await page.waitForFunction(() => document.querySelectorAll("#images-rows .img-row").length === 4);
await idle(page);

// (1) the tags with their counts, flat, a colon no heading; the hidden tags under a heading of their own
const first = await panel(page);
await check(same(first.tags, ["group:sick 2", "group:wild-type 1"]) && same(first.hidden, ["cohort:b 1"]) && first.title,
  "the pane lists the tags flat with their counts, and the hidden tags apart under their own heading", first);
await check(await page.evaluate(() => !document.querySelector("#tags-pane .tag-name-row, #tags-pane .tag-value, #tags-pane .group-mark")), "no row is a heading over values and none carries a grouping mark");
await check(await page.evaluate(() => document.querySelector("#tags-list .tag-untagged .n")?.textContent === "1"), "No tags counts the one image carrying none");

// (2) Add a tag… on two images, a tag then a hidden tag: one save each, both kinds on both, the index entries never the hidden one
await select(page, ["a1.png", "b1.png"]);
let k = writes.length;
await page.click("#batch-tag");
await answerTagDialog(page, { text: "stained" });
await idle(page);
await check(replaces(k) === 1, "a tag added to two images is one write of the index file", writes.slice(k));
k = writes.length;
await page.click("#batch-tag");
await answerTagDialog(page, { text: "litter:3", hidden: true });
await idle(page);
await check(replaces(k) === 1, "a hidden tag added to two images is one write of the index file", writes.slice(k));
let t = tagsOf(), e = entries();
await check(["a1.png", "b1.png"].every((n) => t.images[id(n)].tags.includes("stained") && t.images[id(n)].hidden_tags.includes("litter:3")),
  "the file holds the tag under tags and the hidden tag under hidden_tags, on both images", t.images);
await check(["a1.png", "b1.png"].every((n) => e[n].tags.includes("stained") && !e[n].tags.includes("litter:3")), "the index entries gain the tag and never the hidden tag", e);

// a string an image holds as the other kind is refused, saying so, the dialog kept open with what was typed, nothing written
await select(page, ["a1.png"]);
k = writes.length;
await page.click("#batch-tag");
await answerTagDialog(page, { text: "stained", hidden: true });
await idle(page);
const refusedKind = await page.evaluate(() => ({ open: document.querySelector("#tag-dlg").open, text: document.querySelector("#tag-dlg-text").value,
  msg: document.querySelector("#tag-dlg-msg").checkVisibility() ? document.querySelector("#tag-dlg-msg").textContent : null }));
await check(refusedKind.open && refusedKind.text === "stained" && refusedKind.msg === "This image holds stained as a tag already." && writes.length === k,
  "a hidden tag an image holds as a tag is refused in the dialog, what was typed kept, nothing written", refusedKind);
await page.click('#tag-dlg button[value="close"]');
await openDetail(page, "b1.png");
await addInDetail(page, "litter:3");
await idle(page);
const refusedHere = await page.evaluate(() => ({ text: document.querySelector("#detail-pane .tags-add").value, msg: document.querySelector("#detail-pane .tags-msg")?.textContent,
  err: document.querySelector("#detail-pane .tags-msg")?.classList.contains("err") }));
await check(refusedHere.text === "litter:3" && refusedHere.msg === "This image holds litter:3 as a hidden tag already." && refusedHere.err && writes.length === k,
  "a tag an image holds as a hidden tag is refused in the detail pane too, in an error line, what was typed kept", refusedHere);
await page.fill("#detail-pane .tags-add", "");

// a save that fails says so in the dialog, in an error line, and keeps what was typed; once the store is back, the same press saves
await select(page, ["a3.png"]);
await page.click("#batch-tag");
w.driveDown();
await expecting(/Failed to fetch|ERR_FAILED|not saved|Not saved/i, async () => {
  await answerTagDialog(page, { text: "late" });
  await page.waitForFunction(() => document.querySelector("#tag-dlg-msg").checkVisibility());
});
const failed = await page.evaluate(() => ({ open: document.querySelector("#tag-dlg").open, text: document.querySelector("#tag-dlg-text").value,
  msg: document.querySelector("#tag-dlg-msg").textContent, err: document.querySelector("#tag-dlg-msg").classList.contains("err") }));
await check(failed.open && failed.text === "late" && /^Not saved to Google Drive: /.test(failed.msg) && failed.err, "a failed save says so in the dialog's error line, keeping the tag typed", failed);
w.driveDown(false);
await page.click("#tag-dlg-go");
await idle(page);
await check(!(await page.evaluate(() => document.querySelector("#tag-dlg").open)) && tagsOf().images[id("a3.png")].tags.includes("late"), "once the store is back, the same press saves and closes the dialog", tagsOf().images[id("a3.png")]);
await page.click("#batch-clear");

// drawn back on another visit: the pane and the detail pane, each kind apart
page = await open(true, { setup: true });
await page.setViewportSize({ width: 1400, height: 900 });
await page.waitForFunction(() => document.querySelectorAll("#images-rows .img-row").length === 4);
await idle(page);
const back = await panel(page);
await check(back.tags.includes("stained 2") && back.hidden.includes("litter:3 2") && !back.tags.some((r) => r.startsWith("litter")), "another visit lists the tag and the hidden tag, each in its own list", back);
await openDetail(page, "b1.png");
const detail = await shownTags(page);
await check(detail.includes("stained") && detail.includes("hidden litter:3"), "the detail pane shows the tag and, marked off the page, the hidden tag", detail);
await check(await page.evaluate(() => !!document.querySelector('#detail-pane .hidden-list .tag-chip.off-page[data-tag="litter:3"]') && !document.querySelector('#detail-pane .tags-list:not(.hidden-list) [data-tag="litter:3"]')),
  "the hidden tag drawn apart from the tags");

// (3) the menus: a hidden tag's three items, a tag's four, none grouping
const hiddenItems = await tagMenuItems(page, "litter:3", "hidden_tags");
await check(same(hiddenItems, ["Show only these images", "Rename…", "Take off all 2 images…"]), "a hidden tag's menu: Show only these images, Rename…, Take off all", hiddenItems);
const tagItems = await tagMenuItems(page, "group:sick");
await check(same(tagItems, ["Show only these images", "Hide these images from members", "Rename…", "Take off all 2 images…"]), "a tag's menu has the four, no Group Open Image", tagItems);

// Show only these images filters the list to the tag's images
await tagMenu(page, "group:sick", "Show only these images");
await page.waitForFunction(() => [...document.querySelectorAll("#images-rows .img-row")].filter((c) => !c.hidden).length === 2);
// a folder holding only folders keeps its heading while a filter is on; an empty folder's goes
const heads = () => page.evaluate(([c, d]) => [c, d].map((id) => document.querySelector(`#images-rows .folder-head[data-id="${id}"]`)?.checkVisibility() ?? false), [C.id, D.id]);
await check(same(await heads(), [true, false]), "filtered, a folder of folders keeps its heading, an empty folder with none listed loses its", await heads());
await page.click(`${tagRow("group:sick")} .tag-pick`);
await page.waitForFunction(() => [...document.querySelectorAll("#images-rows .img-row")].filter((c) => !c.hidden).length === 4);
await check(same(await heads(), [true, true]), "unfiltered, every folder has its heading, a folder of folders and an empty one too", await heads());

// (4) Hide these images from members: the rule written beside one another manager wrote since this page read the file, the mark shown,
// then taken away, the other's kept
root.saysStudy({ hide: ["from-elsewhere"] });
await hideRule(page, "group:sick");
await check(same(root.study().hide, ["from-elsewhere", "group:sick"]) && await page.isVisible(`${tagRow("group:sick")} .hide-mark`), "Hide these images from members writes the hide rule beside the other manager's, and marks the tag", root.study().hide);
await hideRule(page, "group:sick");
await check(same(root.study().hide, ["from-elsewhere"]) && !(await page.isVisible(`${tagRow("group:sick")} .hide-mark`)), "unticking takes the rule and the mark away, the other manager's kept", root.study().hide);
await hideRule(page, "group:sick");

// (5) Rename…: a refused name says why in the dialog; group:sick to group:ill in one save, its rule following
await tagMenu(page, "group:sick", "Rename…");
await answerTagDialog(page, { text: "group:ill!" });
await check(await page.evaluate(() => document.querySelector("#tag-dlg").open && document.querySelector("#tag-dlg-msg").textContent === "A tag is words of letters and digits joined by hyphens or colons, like damaged-slide or group:sick."),
  "a name the parser refuses keeps the dialog open, saying the parser's sentence");
k = writes.length;
await page.fill("#tag-dlg-text", "group:ill");
await page.click("#tag-dlg-go");
await idle(page);
t = tagsOf(); e = entries();
await check(replaces(k) === 1, "the rename is one write of the index file", writes.slice(k));
await check(t.images[id("a1.png")].tags.includes("group:ill") && !JSON.stringify(t).includes("group:sick") && e["a2.png"].tags.includes("group:ill") && !JSON.stringify(e).includes("group:sick"),
  "every image's record and index entry renamed", { t, e });
await check(same(root.study().hide, ["from-elsewhere", "group:ill"]) && !("group" in root.study()), "the hide rule naming it follows, and no grouping is written", root.study());

// (6) Take off all N images…: the dialog names the count; Cancel writes nothing; confirming removes it everywhere, its hide rule with it, in one save
await tagFolder(page, B.id, "stained");
await hideRule(page, "stained");
await tagMenu(page, "stained", "Take off all 2 images…");
await check(await page.textContent("#tag-dlg-title") === "Take stained off all 2 images?", "the dialog names the count", await page.textContent("#tag-dlg-title"));
k = writes.length;
await page.click('#tag-dlg button[value="close"]');
await idle(page);
await check(writes.length === k && tagsOf().images[id("a1.png")].tags.includes("stained"), "Cancel writes nothing");
await tagMenu(page, "stained", "Take off all 2 images…");
await page.click("#tag-dlg-go");
await idle(page);
t = tagsOf();
await check(replaces(k) === 1 && !JSON.stringify(t).includes("stained") && !JSON.stringify(entries()).includes("stained"), "confirming takes it off the images and the folders in one write", { w: writes.slice(k), t });
await check(same(root.study().hide, ["from-elsewhere", "group:ill"]), "the hide rule naming the tag taken off every image goes with it", root.study().hide);

// (7) a folder's menu: Tag every image in this folder… writes the folder's record, its heading shows the chip; Hidden tag ticked, its hidden_tags
await tagFolder(page, A.id, "day:1");
await tagFolder(page, A.id, "mouse:7", { hidden: true });
const folder = tagsOf().folders[A.id];
await check(same(folder?.tags, ["day:1"]) && same(folder?.hidden_tags, ["mouse:7"]), "the folder's record holds the tag and the hidden tag", folder);
await check(await page.isVisible(`${head(A.id)} .folder-tags .tag-chip[data-tag="day:1"]`) && await page.isVisible(`${head(A.id)} .folder-tags .tag-chip.off-page[data-tag="mouse:7"]`),
  "the folder's heading shows the chip of each");
// a folder holding only folders is tagged from its own heading's menu
await tagFolder(page, C.id, "cohort-a");
await check(same(tagsOf().folders[C.id]?.tags, ["cohort-a"]), "a folder of folders, with no image of its own, is tagged from its heading", tagsOf().folders[C.id]);
await done(0);
