// Drives req/setup/tags-panel, req/shell/data/hidden-tags and req/shell/data/tags on Study Setup's Images & Models in headless Chromium on
// TestStudy, against the stand-in Google of stand_in_drive.mjs: two folders, a1-a3 and b1, a1 and a2 tagged group:sick, a3 group:wild-type,
// a2 the hidden tag cohort:b. The owner sees the tags and the hidden tags apart, adds both kinds to a selection in one save each, makes a
// tag a hide rule and the grouping, renames one, takes one off every image, and tags a folder - each in the files the study keeps.
// Exits 1 on a failed check, 2 when it cannot run.
//   node web-tests/setup_tags_driver.mjs ANSWERS STUDIES ROOT
import { createHash } from "node:crypto";
import { standIn } from "./stand_in_drive.mjs";
import { idle } from "./page_until.mjs";
import { image } from "./images.mjs";
import { card, head, openDetail, shownTags, tagRow, tagMenu, tagMenuItems, hideRule, groupBy, answerTagDialog, tagFolder } from "./setup_images_page.mjs";

const [answers, studies, rootDir] = process.argv.slice(2);
const { root, FILES, writes, open, check, done } = await standIn({ answers, studies, rootDir, gt: false });
const sha = (img) => createHash("sha256").update(img.bytes).digest("hex");
const A = root.folder("Slides"), B = root.folder("Fields");
const pics = {}, rec = {};
let seed = 1;
for (const [f, n] of [[A, "a1.png"], [A, "a2.png"], [A, "a3.png"], [B, "b1.png"]]) { pics[n] = image.png(n, { width: 80, height: 60, seed: seed++ }); rec[n] = f.holds(pics[n]); }
const id = (n) => rec[n].id;
root.indexes(Object.entries(rec).map(([n, r]) => ({ id: r.id, name: n, folder: r.parent, path: [r.parent === A.id ? "Slides" : "Fields"], size: pics[n].bytes.length, sha: sha(pics[n]), modified: r.modified,
  tags: n === "a3.png" ? ["group:wild-type"] : n === "b1.png" ? [] : ["group:sick"] })), { folders: [{ id: A.id, name: "Slides" }, { id: B.id, name: "Fields" }] });
root.holdsIndex(null, { images: { [id("a1.png")]: { tags: ["group:sick"] }, [id("a2.png")]: { tags: ["group:sick"], hidden_tags: ["cohort:b"] }, [id("a3.png")]: { tags: ["group:wild-type"] } }, folders: {} });
root.saysStudy({ folders: [A.id, B.id] });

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

// (1) the tags with their counts, a multi-value tag a heading over its values; the hidden tags under a heading of their own
const first = await panel(page);
await check(same(first.tags, ["group 3", "group:sick 2", "group:wild-type 1"]) && same(first.hidden, ["cohort 1", "cohort:b 1"]) && first.title,
  "the pane lists the tags with their counts, and the hidden tags apart under their own heading", first);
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

// (3) the menus: a hidden tag's three items, a multi-value heading's five, a value's four
const hiddenItems = await tagMenuItems(page, "litter:3", "hidden_tags");
await check(same(hiddenItems, ["Show only these images", "Rename…", "Take off all 2 images…"]), "a hidden tag's menu: Show only these images, Rename…, Take off all", hiddenItems);
const headItems = await tagMenuItems(page, "group");
await check(same(headItems, ["Show only these images", "Hide these images from members", "Group Open Image by this tag", "Rename…", "Take off all 3 images…"]), "a multi-value tag's heading has the five", headItems);
const valueItems = await tagMenuItems(page, "group:sick");
await check(!valueItems.includes("Group Open Image by this tag") && valueItems.length === 4, "a value has no Group Open Image", valueItems);

// Show only these images filters the list to the tag's images
await tagMenu(page, "group:sick", "Show only these images");
await page.waitForFunction(() => [...document.querySelectorAll("#images-rows .img-row")].filter((c) => !c.hidden).length === 2);
await page.click(`${tagRow("group:sick")} .tag-pick`);
await page.waitForFunction(() => [...document.querySelectorAll("#images-rows .img-row")].filter((c) => !c.hidden).length === 4);

// (4) Hide these images from members: the rule written, the mark shown, then taken away
await hideRule(page, "group:sick");
await check((root.study().hide || []).includes("group:sick") && await page.isVisible(`${tagRow("group:sick")} .hide-mark`), "Hide these images from members writes the hide rule and marks the tag", root.study().hide);
await hideRule(page, "group:sick");
await check(!(root.study().hide || []).includes("group:sick") && !(await page.isVisible(`${tagRow("group:sick")} .hide-mark`)), "unticking takes the rule and the mark away", root.study().hide);
await hideRule(page, "group:sick");
await groupBy(page, "group");
await check(root.study().group === "group" && await page.isVisible(`${tagRow("group")} .group-mark`), "Group Open Image by this tag writes the grouping and marks the heading", root.study().group);

// (5) Rename…: a refused name says why in the dialog; group:sick to group:ill in one save, its rule following
await tagMenu(page, "group:sick", "Rename…");
await answerTagDialog(page, { text: "group:ill:x" });
await check(await page.evaluate(() => document.querySelector("#tag-dlg").open && document.querySelector("#tag-dlg-msg").textContent === "A tag has at most one colon: name:value."),
  "a name the parser refuses keeps the dialog open, saying the parser's sentence");
k = writes.length;
await page.fill("#tag-dlg-text", "group:ill");
await page.click("#tag-dlg-go");
await idle(page);
t = tagsOf(); e = entries();
await check(replaces(k) === 1, "the rename is one write of the index file", writes.slice(k));
await check(t.images[id("a1.png")].tags.includes("group:ill") && !JSON.stringify(t).includes("group:sick") && e["a2.png"].tags.includes("group:ill") && !JSON.stringify(e).includes("group:sick"),
  "every image's record and index entry renamed", { t, e });
await check(same(root.study().hide, ["group:ill"]) && root.study().group === "group", "the hide rule naming it follows, the grouping by its name kept", root.study());

// (6) Take off all N images…: the dialog names the count; Cancel writes nothing; confirming removes it everywhere in one save
await tagFolder(page, B.id, "stained");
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

// (7) a folder's menu: Tag every image in this folder… writes the folder's record, its heading shows the chip; Hidden tag ticked, its hidden_tags
await tagFolder(page, A.id, "day:1");
await tagFolder(page, A.id, "mouse:7", { hidden: true });
const folder = tagsOf().folders[A.id];
await check(same(folder?.tags, ["day:1"]) && same(folder?.hidden_tags, ["mouse:7"]), "the folder's record holds the tag and the hidden tag", folder);
await check(await page.isVisible(`${head(A.id)} .folder-tags .tag-chip[data-tag="day:1"]`) && await page.isVisible(`${head(A.id)} .folder-tags .tag-chip.off-page[data-tag="mouse:7"]`),
  "the folder's heading shows the chip of each");
await done(0);
