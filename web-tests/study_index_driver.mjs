// Drives a study's listed folders, its study index, its tags and hiding (req/shell/data/folders, req/shell/data/index,
// req/shell/data/tags, req/shell/data/hidden, req/shell/load/study-images, req/shell/data/damaged,
// req/shell/data/area-of-interest, req/shell/extractions/marks-shown) in headless Chromium on the fixture study, against the stand-in Google of
// stand_in_drive.mjs serving ROOT: a Data folder the study file names, a subfolder in it, and Other and Literature folders.
// Optional SHOTS: a directory for screenshots. Exits 1 on a failed check, 2 when it cannot run.
//   node web-tests/study_index_driver.mjs ANSWERS STUDIES ROOT [SHOTS]
import { fromScratch } from "./annotating.mjs";
import { standIn } from "./stand_in_drive.mjs";
import { unfoldTo } from "./drive_open.mjs";
import { expecting, NETWORK_GONE } from "./harness.mjs";
import { frames } from "./page_frames.mjs";
import { idle, orMissed } from "./page_until.mjs";
import path from "node:path";
import { createHash } from "node:crypto";
import { openImage } from "./setup_page.mjs";

const [answers, studies, rootDir, shots] = process.argv.slice(2);
const indexes = [], tagFiles = [];
const { ROOT, FILES, hidden, writes, open, dataManagement, check, done } = await standIn({ answers, studies, rootDir,
  // the study file's index section (with the grouping and hiding it carries) and its tags section, each kept when it changes
  uploaded: (f) => {
    if (f.name !== "rauntruth-study.json") return;
    const doc = JSON.parse(f.bytes.toString());
    const ix = doc.index && { ...doc.index, group: doc.group ?? null, hide: doc.hide ?? [] };
    if (ix && JSON.stringify(ix) !== JSON.stringify(indexes.at(-1))) indexes.push(ix);
    if (doc.tags && JSON.stringify(doc.tags) !== JSON.stringify(tagFiles.at(-1))) tagFiles.push(doc.tags);
  } });
const idOf = (name) => FILES.find((f) => f.name === name).id;
// the study file names the Data folder, and is the page's own, as one its Set up wrote
const settings = FILES.find((f) => f.name === "rauntruth-study.json");
settings.mine = true;
settings.bytes = Buffer.from(JSON.stringify({ ...JSON.parse(settings.bytes.toString()), data: idOf("Data") }));
// a folder elsewhere in Drive, shared with the study manager alone
FILES.push({ id: "dmelsewhere000000001", name: "Elsewhere", parent: "someone", folder: true, bytes: null, mine: false, props: {}, modified: "2026-11-05T07:00:00Z" },
  { id: "dmelsewherefile00001", name: "delta.png", parent: "dmelsewhere000000001", folder: false, bytes: FILES.find((f) => f.name === "acme.png").bytes, mine: false, props: {}, modified: "2026-11-05T07:00:00Z" });
hidden.add("dmelsewhere000000001");
// a screenshot once nothing on the page is still moving
const shoot = async (sel, name) => {
  if (!shots) return;
  await orMissed(page.waitForFunction(() => !document.getAnimations().some((a) => a.playState === "running"), null, { timeout: 5000 }));
  await frames(page);
  await page.locator(sel).screenshot({ path: path.join(shots, name) });
};
const studyFile = () => JSON.parse(settings.bytes.toString());
const names = (ix) => ix.images.map((i) => [i.name, i.path.join(" / ")]);
const settled = (page) => orMissed(page.waitForFunction(() => !document.querySelector("#data-tree.busy") && /^Study index/.test(document.querySelector("#data-index").textContent), null, { timeout: 10000 }));

let page = await open(true);
await dataManagement(page);
await page.waitForFunction(() => document.querySelectorAll("#data-tree .tree-folder").length === 2);
await settled(page);
await check(indexes.length === 1 && JSON.stringify(names(indexes[0])) === JSON.stringify([["acme.png", "Data"], ["beta.png", "Data / sub"]])
  && indexes[0].built_by === "tester@example.com" && JSON.stringify(indexes[0].folders) === JSON.stringify([{ id: idOf("Data"), name: "Data" }]),
  "entering Data Management writes the index: the listed folder's images, with their paths", indexes.map(names));
const tree = () => page.evaluate(() => ({
  listed: [...document.querySelectorAll("#data-tree > .tree-folder")].map((f) => f.querySelector(":scope > .row .name").textContent),
  unlisted: [...document.querySelectorAll("#data-unlisted .unlisted-folder .name")].map((n) => n.textContent) }));
await check(JSON.stringify(await tree()) === JSON.stringify({ listed: ["Data"], unlisted: [] }) && await page.locator("#data-unlisted").isHidden(),
  "the tree shows the listed folder, and offers none of the root's other folders, Other and Literature not being under Data", await tree());

await page.fill("#data-add-link", `https://drive.google.com/drive/folders/${idOf("Other")}`);
await page.click("#data-add");
await page.waitForFunction(() => document.querySelectorAll("#data-tree > .tree-folder").length === 2);
await check(await page.evaluate(() => document.querySelectorAll("#data-tree > .tree-folder").length === 2) && JSON.stringify(studyFile().folders) === JSON.stringify([idOf("Data"), idOf("Other")]) && !!studyFile().extractions,
  "Add to study writes the folder into the study file, every other key kept", studyFile());
await check(indexes.length === 2 && names(indexes[1]).some(([n, p]) => n === "gamma.png" && p === "Other"), "and the index again, with its images", indexes.map(names));

// the page asks whether the site's key reads the folder, shared with the study manager alone: Drive knows it not
await expecting(/status of 404.*googleapis/, async () => {
  await page.fill("#data-add-link", "https://drive.google.com/drive/folders/dmelsewhere000000001");
  await page.click("#data-add");
});
await check(await page.evaluate(() => document.querySelectorAll("#data-tree > .tree-folder").length === 3) && studyFile().folders.includes("dmelsewhere000000001"), "a pasted folder link adds that folder", studyFile());
await shoot("#data-col", "data-management.png");
await check(/Anyone with the link/.test(await page.textContent("#data-msg")), "and the page says a viewer cannot read it, not being shared as Anyone with the link", await page.textContent("#data-msg"));

await page.evaluate(() => [...document.querySelectorAll("#data-tree > .tree-folder")].find((f) => f.querySelector(":scope > .row .name").textContent === "Other").querySelector(":scope > .row .unlist").click());
await page.waitForFunction(() => document.querySelectorAll("#data-tree > .tree-folder").length === 2);
await settled(page);
await check(JSON.stringify(studyFile().folders) === JSON.stringify([idOf("Data"), "dmelsewhere000000001"]), "Remove from study takes it out of the study file", studyFile());
const last = indexes.at(-1);
await check(!names(last).some(([n]) => n === "gamma.png") && names(last).some(([n, p]) => n === "delta.png" && p === "Elsewhere"), "and out of the index", names(last));

// nothing changed: going back into Data Management writes no index
const before = indexes.length;
await dataManagement(page, false);
await dataManagement(page);
await page.waitForFunction(() => document.querySelectorAll("#data-tree > .tree-folder").length === 2);
await settled(page);
await frames(page);
await check(indexes.length === before, "an index the same as the one there is not written again", indexes.length - before);
await page.context().close();

// a viewer's Load: the index's images, grouped by folder, the listed folders' order kept
page = await open(false);
// what the page counts as its work the moment the dialog opens with its list not drawn yet: the listing itself
await page.evaluate(() => new MutationObserver((_, o) => {
  if (!$("#remote-dlg").open) return;
  window.listingWhile = [...shellForTests.work.doing]; o.disconnect();
}).observe($("#remote-dlg"), { attributes: true, attributeFilter: ["open"] }));
await page.click("#load-remote");
check((await page.evaluate(() => window.listingWhile || [])).length > 0, "the dialog's listing counts as the page's work from its opening", await page.evaluate(() => window.listingWhile));
const listed = await page.evaluate(() => [...document.querySelectorAll("#remote-list > *")].map((e) => (e.classList.contains("group") ? "# " + e.querySelector(".group-name").textContent : e.querySelector(".name").textContent)));
await check(JSON.stringify(listed) === JSON.stringify(["# Data", "acme.png", "# Data / sub", "beta.png", "# Elsewhere", "delta.png"]), "Load study images lists the index's images, a group per folder", listed);
const dialog = await page.evaluate(() => ({ title: document.querySelector("#remote-title").textContent, path: document.querySelector("#remote-path").checkVisibility() ? document.querySelector("#remote-path").textContent : "" }));
await check(dialog.title === "Open Image" && dialog.path === "", "the dialog is titled Open Image, with no line naming the study's images over the list", dialog);
const heads = () => page.evaluate(() => [...document.querySelectorAll("#remote-list .group")].map((g) => ({ open: g.getAttribute("aria-expanded"), folder: !!g.querySelector("svg.folder-icon"), count: g.querySelector(".group-count").textContent })));
const showing = () => page.evaluate(() => [...document.querySelectorAll("#remote-list .item")].filter((e) => e.checkVisibility()).map((e) => e.querySelector(".name").textContent));
await check((await heads()).every((h) => h.open === "false" && h.folder && h.count === "(1)") && !(await showing()).length,
  "each group is folded at first, under a folder with its number of images in brackets", { heads: await heads(), showing: await showing() });
await shoot("#remote-dlg", "load-study-images.png");
await page.click('#remote-list .group:has(.group-name:text-is("Data / sub"))');
await check(JSON.stringify(await showing()) === '["beta.png"]' && (await heads())[1].open === "true", "a click on a group unfolds its images, and no other's", { heads: await heads(), showing: await showing() });
const reads = writes.length;
await page.dblclick('#remote-list .item:has(.name:text-is("beta.png"))');
await check(await page.evaluate(() => st.fileName === "beta.png") && writes.length === reads, "an image chosen there opens", await page.evaluate(() => st.fileName));

// offline, the index kept on this device lists the same groups; only an image kept here opens
// what the page still asks of the network fails as it would, when it asks anything then
await expecting(NETWORK_GONE, async () => {
  await page.context().setOffline(true);
  await page.waitForFunction(() => document.documentElement.classList.contains("offline"));
  await page.evaluate(() => document.querySelector("#load-remote").click());
  await orMissed(page.waitForFunction(() => document.querySelector("#remote-dlg").open && document.querySelectorAll("#remote-list .item").length === 3 && document.querySelectorAll("#remote-list .item:disabled").length > 0, null, { timeout: 10000 }));
  const offline = await page.evaluate(() => [...document.querySelectorAll("#remote-list > *")].map((e) => (e.classList.contains("group") ? "# " + e.querySelector(".group-name").textContent : `${e.querySelector(".name").textContent}${e.disabled ? " (greyed)" : ""}`)));
  await check(JSON.stringify(offline) === JSON.stringify(["# Data", "acme.png (greyed)", "# Data / sub", "beta.png", "# Elsewhere", "delta.png (greyed)"]),
    "offline, the kept index lists the same groups, an image not kept here greyed", offline);
  await page.context().close();
}, { maybe: true });

// tags (req/shell/data/tags): a folder's, an image's own value winning over it, a description, a tag refused; grouping
// and hiding set in Study images (req/shell/data/hidden)
page = await open(true);
await dataManagement(page);
await page.waitForFunction(() => document.querySelectorAll("#data-tree > .tree-folder").length === 2);
await settled(page);
const imageOf = (ix, name) => ix.images.find((i) => i.name === name);
const indexed = (n) => orMissed(page.waitForFunction((n) => /^Study index/.test(document.querySelector("#data-index").textContent), n, { timeout: 10000 }).then(() => frames(page)));
const tagIt = async (text) => { await page.fill("#tags-add", text); await page.press("#tags-add", "Enter"); };
await page.evaluate(() => [...document.querySelectorAll("#data-tree > .tree-folder > .row .name")].find((b) => b.textContent === "Data").click());
await page.waitForFunction(() => /^Folder Data/.test(document.querySelector("#tags-for").textContent));
const studyWrites = () => writes.filter(([, name]) => name === "rauntruth-study.json").length;
const writesBefore = studyWrites();
await tagIt("Group:Wild Type");
await check(studyWrites() - writesBefore === 1, "one tag edit is one write of the study file, the tags and the index in it together", studyWrites() - writesBefore);
await check(JSON.stringify(tagFiles.at(-1)?.folders?.[idOf("Data")]) === JSON.stringify({ tags: ["group:wild-type"] }), "a folder's tag, written as the page keeps it, goes into the tags file", tagFiles.at(-1));
await check(JSON.stringify(imageOf(indexes.at(-1), "beta.png")?.tags) === JSON.stringify(["group:wild-type"]), "and onto every image under the folder in the index", imageOf(indexes.at(-1), "beta.png"));
const chooseImage = async (folder, name) => {
  await page.evaluate(([folder, name]) => {
    const f = [...document.querySelectorAll("#data-tree .tree-folder")].find((x) => x.querySelector(":scope > .row .name").textContent === folder);
    const imgs = f.querySelector(":scope > .tree-images");
    if (imgs.hidden) f.querySelector(":scope > .row .count").click();
  }, [folder, name]);
  await page.waitForSelector(`#data-tree .tree-image:has(.name:text-is("${name}"))`);
  await page.click(`#data-tree .tree-image:has(.name:text-is("${name}"))`);
  await check(await page.textContent("#tags-for") === "Image " + name, `the image ${name} chosen in the tree`);
};
await chooseImage("sub", "beta.png");
const shownTags = () => page.evaluate(() => [...document.querySelectorAll("#tags-list .tag-chip")].map((c) => c.dataset.tag + (c.classList.contains("inherited") ? " (" + c.querySelector(".from").textContent.trim() + ")" : "")));
await check(JSON.stringify(await shownTags()) === JSON.stringify(["group:wild-type (from folder Data)"]), "an image shows the tags its folders give it, dimmed, naming the folder in words", await shownTags());
// an image chosen in the tree keeps its folder chosen: highlighted, its images and its sums on show beside the image's own
const kept = await page.evaluate(() => ({ folder: document.querySelector("#data-tree .tree-folder.chosen > .row .name span")?.textContent, grid: !document.querySelector("#folder-view").hidden,
  cells: document.querySelectorAll("#folder-items .cell").length, outlined: document.querySelector("#folder-items .cell.chosen .name")?.textContent,
  sums: document.querySelector("#folder-box").checkVisibility(), image: document.querySelector("#image-panel").checkVisibility() }));
await check(kept.folder === "sub" && kept.grid && kept.cells >= 1 && kept.outlined === "beta.png" && kept.sums && kept.image,
  "an image chosen in the tree keeps its folder chosen: highlighted, its images and sums on show, the image's panel beside them", kept);
const onCell = await page.evaluate(() => [...document.querySelectorAll("#folder-items .cell.chosen .tags .tag-chip")].map((c) => c.textContent + (c.classList.contains("inherited") ? " (dashed)" : "")));
await check(JSON.stringify(onCell) === JSON.stringify(["group:wild-type (dashed)"]), "the image's cell shows the tag its folder gives it, dashed", onCell);
await tagIt("group:sick");
await check(JSON.stringify(imageOf(indexes.at(-1), "beta.png")?.tags) === JSON.stringify(["group:sick"]), "an image's own value of a multi-value tag wins over its folder's", imageOf(indexes.at(-1), "beta.png"));
await shoot("#tags-box", "tags-box.png");
const before2 = tagFiles.length;
await page.fill("#tags-add", "folder:mine"); await page.press("#tags-add", "Enter"); await frames(page);
await check(tagFiles.length === before2 && /page's own tag/.test(await page.textContent("#tags-msg")), "a tag named folder is refused, saying why", await page.textContent("#tags-msg"));
await chooseImage("Data", "acme.png");
await page.fill("#tags-desc", "First slide"); await page.locator("#tags-desc").blur();
await orMissed(page.waitForFunction(() => /Description saved/.test(document.querySelector("#tags-msg").textContent), null, { timeout: 10000 }));
await indexed();
await idle(page);
await check(imageOf(indexes.at(-1), "acme.png")?.description === "First slide", "an image's description goes into the index", imageOf(indexes.at(-1), "acme.png"));
await chooseImage("Elsewhere", "delta.png");
await tagIt("damaged-slide");
await page.selectOption("#study-group", "group");
await page.fill("#study-hide-add", "damaged-slide"); await page.press("#study-hide-add", "Enter");
await check(studyFile().group === "group" && JSON.stringify(studyFile().hide) === JSON.stringify(["damaged-slide"]) && studyFile().folders.length === 2,
  "Study images writes the grouping tag and the hiding rule into the study file, the folders kept", studyFile());
await check(indexes.at(-1).group === "group" && JSON.stringify(indexes.at(-1).hide) === JSON.stringify(["damaged-slide"]), "and the index carries them", { group: indexes.at(-1).group, hide: indexes.at(-1).hide });
await check(/1 image hidden/.test(await page.textContent("#study-hide-count")), "Study images says how many images its rules hide", await page.textContent("#study-hide-count"));
// req/setup/z-step: the µm between a stack's slices, for a file that does not record it, kept in the study file with who set it
await page.fill("#study-zstep", "1.5"); await page.press("#study-zstep", "Enter"); await idle(page);
await check(studyFile().spacing?.um === 1.5 && typeof studyFile().spacing?.by === "string" && studyFile().group === "group",
  "Study images writes the z-step into the study file, with who set it, the rest kept", studyFile().spacing);
await page.fill("#study-zstep", "0"); await page.press("#study-zstep", "Enter"); await idle(page);
await check(studyFile().spacing?.um === 1.5 && !!(await page.textContent("#study-msg")), "a z-step that is not above 0 is refused, saying why", await page.textContent("#study-msg"));
// the Study Manager's Load: grouped by the tag, the hidden image there, marked
await page.evaluate(() => document.querySelector("#load-remote").click());
await orMissed(page.waitForFunction(() => document.querySelectorAll("#remote-list .item").length === 3, null, { timeout: 10000 }));
const rows = () => page.evaluate(() => [...document.querySelectorAll("#remote-list > *")].map((e) => (e.classList.contains("group") ? "# " + e.querySelector(".group-name").textContent
  : [e.querySelector(".name").textContent, e.querySelector(".desc")?.textContent, [...e.querySelectorAll(".tags .tag-chip")].map((c) => c.textContent).join(" ")].filter(Boolean).join(" | "))));
await shoot("#study-set", "study-images.png");
const managerRows = await rows();
await shoot("#remote-dlg", "load-by-tag.png");
await check(JSON.stringify(managerRows) === JSON.stringify(["# group: sick", "beta.png | group:sick", "# group: wild-type", "acme.png | First slide | group:wild-type", "# No group", "delta.png | hidden damaged-slide"]),
  "a Study Manager's Load groups by the tag, the untagged last, a hidden image there and marked", managerRows);
await page.context().close();

// a viewer's: the hidden image left out
page = await open(false);
await page.click("#load-remote");
const viewerRows = await rows();
await check(JSON.stringify(viewerRows) === JSON.stringify(["# group: sick", "beta.png | group:sick", "# group: wild-type", "acme.png | First slide | group:wild-type"]),
  "a viewer's Load leaves the hidden image out", viewerRows);
// req/shell/image/file-info: the image's tags in the Image box, over its details
await page.click('#remote-list .group:has(.group-name:text-is("group: wild-type"))');
await page.dblclick('#remote-list .item:has(.name:text-is("acme.png"))');
const boxTags = await page.evaluate(() => { const t = document.querySelector("#file-tags");
  return { tags: [...t.querySelectorAll(".tag-chip")].map((c) => c.textContent), above: t.nextElementSibling === document.querySelector("#file-box"), shown: !t.hidden }; });
await check(JSON.stringify(boxTags.tags) === '["group:wild-type"]' && boxTags.above && boxTags.shown, "an image opened shows its tags in the Image box, above its details", boxTags);
await shoot("#image-box", "image-box-tags.png");
await page.context().close();

// req/shell/extractions/marks-shown: the study file's marks, seeded as Study Setup would write them, shown on each image's row in Load,
// yours first and what another's marked after, and one line of the popup counting them
{
  const shaOf = (name) => createHash("sha256").update(FILES.find((f) => f.name === name).bytes).digest("hex");
  const sha = { acme: shaOf("acme.png"), beta: shaOf("beta.png") };
  settings.bytes = Buffer.from(JSON.stringify({ ...studyFile(), marks: {
    [sha.acme]: { gt: { file: "F1", by: "tester@example.com" } },
    [sha.beta]: { gt: { file: "F2", by: "yael@lab.org" }, official: { file: "F3", by: "yael@lab.org" } } } }));
  page = await open(true);
  await page.evaluate(() => document.querySelector("#load-remote").click());
  await orMissed(page.waitForFunction(() => document.querySelectorAll("#remote-list .item").length === 2, null, { timeout: 10000 }));
  await orMissed(page.waitForFunction(() => /^Yours/.test(document.querySelector("#remote-msg").textContent), null, { timeout: 10000 }));
  const tags = await page.evaluate(() => [...document.querySelectorAll("#remote-list .item")].map((e) => [e.querySelector(".name").textContent, e.querySelector(".gt-tag").textContent]));
  await check(JSON.stringify(tags) === JSON.stringify([["beta.png", "GT marked · official marked"], ["acme.png", "yours: GT"]]),
    "each row says what the study's marks say of its image: yours first, then another's, ", tags);
  const line = await page.textContent("#remote-msg");
  await check(line === "Yours: 1 GT. 1 with another's marked.", "one line of the popup counts them", line);
  await page.context().close();
}

// the Study Manager's areas (req/shell/data/damaged, req/shell/data/area-of-interest): marked on the image itself, kept
// in the tags file and the index; a viewer sees both, the summary starts as the area of interest, Python is handed the
// damaged ones, and a mask of the viewer's own is warned of
const masked = { summary: { mask: true } };
// a lasso around the image's part from (x0, y0) to (x1, y1), in its pixels
const lasso = async (x0, y0, x1, y1) => {
  const pts = await page.evaluate(([x0, y0, x1, y1]) => {
    const r = $("#base").getBoundingClientRect(), at = (x, y) => [r.left + x * st.zoom, r.top + y * st.zoom];
    return [at(x0, y0), at(x1, y0), at(x1, y1), at(x0, y1)];
  }, [x0, y0, x1, y1]);
  await page.mouse.move(...pts[0]); await page.mouse.down();
  for (const p of [...pts.slice(1), pts[0]]) await page.mouse.move(...p, { steps: 6 });
  await page.mouse.up();
};
page = await open(true, { study: masked, scale: shots ? 2 : 1 });
await dataManagement(page);
await page.waitForFunction(() => document.querySelectorAll("#data-tree > .tree-folder").length === 2);
await settled(page);
await chooseImage("Data", "acme.png");
await orMissed(page.waitForFunction(() => st.fileName === "acme.png" && !$("#areas-damaged-mark").disabled, null, { timeout: 10000 }));
await openImage(page);
await check(await page.evaluate(() => !$("#areas-damaged-mark").disabled && !$("#areas-interest-mark").disabled), "with the image itself open in its dialog, its areas can be marked");
await page.click("#areas-damaged-mark");
await check(await page.evaluate(() => !!document.querySelector("#image-dlg .lassoing")), "Mark damaged area starts a lasso");
await page.keyboard.press("Escape");
await check(await page.evaluate(() => $("#image-dlg").open && !document.querySelector("#image-dlg .lassoing")), "Esc while an area is being lassoed gives the lasso up and leaves the dialog open");
await page.click("#areas-damaged-mark"); await lasso(4, 4, 20, 20);
await page.click("#areas-interest-mark"); await lasso(2, 2, 60, 60);
await shoot("#image-dlg", "areas-lassoed.png");
const acmeAreas = tagFiles.at(-1).images[idOf("acme.png")];
await check(acmeAreas?.damaged?.length === 1 && acmeAreas?.interest?.length === 1 && acmeAreas.description === "First slide",
  "a damaged area and the area of interest go into the tags file, the image's description kept", acmeAreas);
await check(imageOf(indexes.at(-1), "acme.png")?.damaged?.length === 1 && imageOf(indexes.at(-1), "acme.png")?.interest?.length === 1, "and into the index", imageOf(indexes.at(-1), "acme.png"));
await check(/1 damaged area/.test(await page.textContent("#areas-damaged-count")), "the dialog counts the damaged areas", await page.textContent("#areas-damaged-count"));
await shoot("#areas", "areas-box.png");
await page.context().close();

page = await open(false, { study: masked, prepare: (c) => c.addInitScript(() => {
  window.posted = [];
  const send = Worker.prototype.postMessage;
  Worker.prototype.postMessage = function (m, t) { window.posted.push(m); return send.call(this, m, t); };
}) });
await page.click("#load-remote");
await unfoldTo(page, '#remote-list .item:has(.name:text-is("acme.png"))');
await page.dblclick('#remote-list .item:has(.name:text-is("acme.png"))');
const marks = await page.evaluate(() => ({ damaged: document.querySelectorAll('#overlay g[data-layer="study-areas"] .damaged').length, interest: document.querySelectorAll('#overlay g[data-layer="study-areas"] .interest:not(.under)').length }));
await check(marks.damaged === 1 && marks.interest === 1, "a viewer sees the damaged area marked and the area of interest outlined", marks);
await fromScratch(page, "#run");
const sent = await page.evaluate(() => window.posted.filter((m) => m.type === "call").at(-1)?.damaged);
await check(sent?.length === 1 && sent[0].length >= 4, "Python is handed the image's damaged areas with each call", sent);
const maskNow = () => page.evaluate(() => ({ n: window.shellForTests.mask.polygons().length, warned: !$("#mask-warning").hidden, middle: window.shellForTests.mask.inside(40, 40), damaged: window.shellForTests.mask.inside(10, 10), out: window.shellForTests.mask.inside(62, 62) }));
let m = await maskNow();
await check(m.n === 1 && !m.warned && m.middle && !m.damaged && !m.out, "the summary counts inside the area of interest, the damaged area left out, with no warning", m);
await shoot("#image-view", "viewer-areas.png");
await page.click("#mask-add"); await lasso(30, 30, 50, 50);
m = await maskNow();
await check(m.warned && /not set by the study/.test(await page.textContent("#mask-warning")), "a mask of the viewer's own is warned of on top of the summary", [m, await page.textContent("#mask-warning")]);
await shoot("#image-view", "own-mask.png");
await page.click("#mask-clear");
m = await maskNow();
await check(m.n === 1 && !m.warned && m.middle, "Clear mask goes back to the study's area of interest", m);
await page.context().close();

// a study listing only a folder elsewhere is offered the folders under Data, and none of the root's others
settings.bytes = Buffer.from(JSON.stringify({ ...studyFile(), folders: ["dmelsewhere000000001"] }));
page = await open(true);
await dataManagement(page);
await page.waitForFunction(() => document.querySelectorAll("#data-tree > .tree-folder").length === 1);
await settled(page);
await check(JSON.stringify((await tree()).unlisted) === JSON.stringify(["sub"]), "Not in the study offers the Data folder's own folders alone", await tree());
await page.click('#data-unlisted .unlisted-folder:has-text("sub") .add');
await page.waitForFunction(() => document.querySelectorAll("#data-tree > .tree-folder").length === 2);
await check(JSON.stringify(studyFile().folders) === JSON.stringify(["dmelsewhere000000001", idOf("sub")]) && !!studyFile().extractions,
  "Add to study writes the folder into the study file, every other key kept", studyFile());
await done(0);
