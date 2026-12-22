// Drives a study's listed folders, its study index, its tags and hiding (req/shell/data/folders, req/shell/data/index,
// req/shell/data/tags, req/shell/data/hidden, req/shell/load/study-images, req/shell/data/damaged,
// req/shell/data/area-of-interest, req/shell/extractions/marks-shown) in headless Chromium on TestStudy, against the stand-in Google of
// stand_in_drive.mjs serving ROOT: a Data folder the study file names, a subfolder in it, and Other and Literature folders.
// Adding and removing folders is Sources' (req/setup/sources), so the study file here names the folders from the start.
// Optional SHOTS: a directory for screenshots. Exits 1 on a failed check, 2 when it cannot run.
//   node web-tests/study_index_driver.mjs ANSWERS STUDIES ROOT [SHOTS]
import { fromScratch } from "./annotating.mjs";
import { standIn } from "./stand_in_drive.mjs";
import { card, openDetail, shownTags as tagsShown, folderMenu, answerTagDialog } from "./setup_images_page.mjs";
import { unfoldTo, unfold } from "./drive_open.mjs";
import { expecting, NETWORK_GONE } from "./harness.mjs";
import { frames } from "./page_frames.mjs";
import { idle, orMissed } from "./page_until.mjs";
import { readsAfterOwnWrite, allowedIn } from "./drive_log.mjs";
import path from "node:path";
import { createHash } from "node:crypto";
import { STEP } from "./deadlines.mjs";
import { held } from "./held.mjs";
import { unsettled } from "./page_acts.mjs";
import { areasName } from "../web/formats/image_names.js";

const [answers, studies, rootDir, shots] = process.argv.slice(2);
const indexes = [], tagFiles = [];
const { ROOT, FILES, hidden, writes, drive, open, dataManagement, check, done } = await standIn({ answers, studies, rootDir,
  // the index file's index (with the hiding the study file carries) and its tags, each kept when it changes, as either file is written
  uploaded: (f) => {
    if (!["rauntruth-study.json", "RaunTruth-images.json"].includes(f.name)) return;
    const doc = JSON.parse(FILES.find((g) => g.name === "rauntruth-study.json" && g.parent === ROOT).bytes.toString()), held = doc.index_file && JSON.parse(FILES.find((g) => g.id === doc.index_file).bytes.toString());
    const ix = held?.images && { built_by: held.built_by, built_at: held.built_at, folders: held.folders, images: held.images, hide: doc.hide ?? [] };
    if (ix && JSON.stringify(ix) !== JSON.stringify(indexes.at(-1))) indexes.push(ix);
    if (held?.tags && JSON.stringify(held.tags) !== JSON.stringify(tagFiles.at(-1))) tagFiles.push(held.tags);
  } });
const idOf = (name) => FILES.find((f) => f.name === name).id;
// the study file names the Data folder, and is the page's own, as one its Set up wrote
const settings = FILES.find((f) => f.name === "rauntruth-study.json" && f.parent === ROOT);
settings.mine = true;
// a folder elsewhere in Drive, shared with the study manager alone
FILES.push({ id: "dmelsewhere000000001", name: "Elsewhere", parent: "someone", folder: true, bytes: null, mine: false, props: {}, modified: "2026-11-05T07:00:00Z" },
  { id: "dmelsewherefile00001", name: "delta.png", parent: "dmelsewhere000000001", folder: false, bytes: FILES.find((f) => f.name === "acme.png").bytes, mine: false, props: {}, modified: "2026-11-05T07:00:00Z" });
hidden.add("dmelsewhere000000001");
settings.bytes = Buffer.from(JSON.stringify({ ...JSON.parse(settings.bytes.toString()), data: idOf("Data"), folders: [idOf("Data"), "dmelsewhere000000001"] }));
// a screenshot once nothing on the page is still moving
const shoot = async (sel, name) => {
  if (!shots) return;
  await orMissed(page.waitForFunction(() => !document.getAnimations().some((a) => a.playState === "running"), null, { timeout: STEP }));
  await frames(page);
  await page.locator(sel).screenshot({ path: path.join(shots, name) });
};
const studyFile = () => JSON.parse(settings.bytes.toString());
const names = (ix) => ix.images.map((i) => [i.name, i.path.join(" / ")]);
const settled = (page) => orMissed(page.waitForFunction(() => document.querySelector("#images-rows").getAttribute("aria-busy") !== "true" && /^Study index/.test(((document.querySelector("#data-index").checkVisibility() && document.querySelector("#data-index").textContent) || document.querySelector("#images-count")?.dataset.help || "")), null, { timeout: STEP }));

let page = await open(true);
// the page asks whether the site's key reads the folder, shared with the study manager alone: Drive knows it not
await expecting(/status of 404.*googleapis/, async () => {
  await dataManagement(page);
  await page.waitForFunction(() => document.querySelectorAll("#setup-rail [data-folder]").length === 3);
  await settled(page);
}, { maybe: true });
await check(indexes.length === 1 && JSON.stringify(names(indexes[0])) === JSON.stringify([["acme.png", "Data"], ["beta.png", "Data / sub"], ["delta.png", "Elsewhere"]])
  && indexes[0].built_by === "tester@example.com" && JSON.stringify(indexes[0].folders) === JSON.stringify([{ id: idOf("Data"), name: "Data" }, { id: "dmelsewhere000000001", name: "Elsewhere" }]),
  "entering Data Management writes the index: the listed folders' images, with their paths", indexes.map(names));
const tree = () => page.evaluate(() => [...document.querySelectorAll("#setup-rail [data-folder] .name")].map((n) => n.textContent));
await check(JSON.stringify(await tree()) === JSON.stringify(["Data", "sub", "Elsewhere"]) && !(await page.evaluate(() => document.querySelector("#data-add, #data-unlisted, .unlist"))),
  "the rail shows the listed folders and their subfolders, and offers none of the root's other folders", await tree());
await shoot("#data-col", "data-management.png");

// nothing changed: going back into Data Management writes no index
const before = indexes.length;
await dataManagement(page, false);
await dataManagement(page);
await page.waitForFunction(() => document.querySelectorAll("#setup-rail [data-folder]").length === 3);
await settled(page);
await frames(page);
await check(indexes.length === before, "an index the same as the one there is not written again", indexes.length - before);
await page.context().close();

// a viewer's Load: the index's images, one flat list by name where the study groups by no tag (req/shell/load/study-images)
page = await open(false);
// what the page counts as its work the moment the dialog opens with its list not drawn yet: the listing itself
await page.evaluate(() => new MutationObserver((_, o) => {
  if (!$("#remote-dlg").open) return;
  window.listingWhile = [...shellForTests.work.doing]; o.disconnect();
}).observe($("#remote-dlg"), { attributes: true, attributeFilter: ["open"] }));
await page.click("#load-remote");
check((await page.evaluate(() => window.listingWhile || [])).length > 0, "the dialog's listing counts as the page's work from its opening", await page.evaluate(() => window.listingWhile));
const listed = await page.evaluate(() => [...document.querySelectorAll("#remote-list > *")].map((e) => (e.classList.contains("group") ? "# " + e.querySelector(".group-name").textContent : e.querySelector(".name").textContent)));
await check(JSON.stringify(listed) === JSON.stringify(["acme.png", "beta.png", "delta.png"]), "Load study images lists the index's images, one list by name, with no group by folder", listed);
const dialog = await page.evaluate(() => ({ title: document.querySelector("#remote-title").textContent, path: !!document.querySelector("#remote-path") }));
await check(dialog.title === "Open Image" && !dialog.path, "the dialog is titled Open Image, with no folder trail", dialog);
await shoot("#remote-dlg", "load-study-images.png");
const reads = writes.length;
await page.dblclick('#remote-list .item:has(.name:text-is("beta.png"))');
await check(await page.evaluate(() => st.fileName === "beta.png") && writes.length === reads, "an image chosen there opens", await page.evaluate(() => st.fileName));

// offline, the index kept on this device lists the same images; only an image kept here opens
// what the page still asks of the network fails as it would, when it asks anything then
await expecting(NETWORK_GONE, async () => {
  await page.context().setOffline(true);
  await page.waitForFunction(() => document.documentElement.classList.contains("offline"));
  await page.evaluate(() => document.querySelector("#load-remote").click());
  await orMissed(page.waitForFunction(() => document.querySelector("#remote-dlg").open && document.querySelectorAll("#remote-list .item").length === 3 && document.querySelectorAll("#remote-list .item:disabled").length > 0, null, { timeout: STEP }));
  const offline = await page.evaluate(() => [...document.querySelectorAll("#remote-list > *")].map((e) => `${e.querySelector(".name").textContent}${e.disabled ? " (greyed)" : ""}`));
  await check(JSON.stringify(offline) === JSON.stringify(["acme.png (greyed)", "beta.png", "delta.png (greyed)"]),
    "offline, the kept index lists the same images, an image not kept here greyed", offline);
  await page.context().close();
}, { maybe: true });


// tags (req/shell/data/tags): a folder's, an image's own beside it, a description, a tag refused; hiding set from the
// tags pane (req/shell/data/hidden), and no grouping written
page = await open(true);
await dataManagement(page);
await page.waitForFunction(() => document.querySelectorAll("#setup-rail [data-folder]").length === 3);
await settled(page);
const imageOf = (ix, name) => ix.images.find((i) => i.name === name);
const indexed = (n) => orMissed(page.waitForFunction((n) => /^Study index/.test(((document.querySelector("#data-index").checkVisibility() && document.querySelector("#data-index").textContent) || document.querySelector("#images-count")?.dataset.help || "")), n, { timeout: STEP }).then(() => frames(page)));
const folderTag = async (folder, text) => { await folderMenu(page, idOf(folder), "Tag every image in this folder…"); await answerTagDialog(page, { text }); await idle(page); };
const tagIt = async (text) => { await page.fill("#detail-pane .tags-add", text); await page.press("#detail-pane .tags-add", "Enter"); await idle(page); };
// the writes of the index file, which holds the tags and the index; the settings file is written only where it changed
// (req/setup/open-reads)
const studyWrites = () => writes.filter(([, name]) => name === "RaunTruth-images.json").length;
const writesBefore = studyWrites();
// what a save asked of Drive since from, once the page is at rest: no read of what it wrote, but what
// own_write_reads_allowed.json says why it does
const rereads = async (from, name) => { await idle(page); return readsAfterOwnWrite(drive, drive.calls.slice(from), allowedIn(name)); };
const tagging = drive.calls.length;
await folderTag("Data", "Group:Wild Type");
await check(studyWrites() - writesBefore === 1, "one tag edit is one write of the study file, the tags and the index in it together", studyWrites() - writesBefore);
await check(JSON.stringify(tagFiles.at(-1)?.folders?.[idOf("Data")]) === JSON.stringify({ tags: ["group:wild-type"] }), "a folder's tag, written as the page keeps it, goes into the tags file", tagFiles.at(-1));
await check(JSON.stringify(imageOf(indexes.at(-1), "beta.png")?.tags) === JSON.stringify(["group:wild-type"]), "and onto every image under the folder in the index", imageOf(indexes.at(-1), "beta.png"));
const tagReread = await rereads(tagging, "tag save");
await check(!tagReread.length, "the tag's save reads nothing of what it wrote", tagReread);
const chooseImage = async (folder, name) => {
  await page.waitForSelector(card(name, idOf(folder)));
  await openDetail(page, name, idOf(folder));
  await check(true, `the image ${name} chosen in the list`);
};
await chooseImage("sub", "beta.png");
const shownTags = () => tagsShown(page);
await check(JSON.stringify(await shownTags()) === JSON.stringify(["group:wild-type (from folder Data)"]), "an image shows the tags its folders give it, dimmed, naming the folder in words", await shownTags());
await tagIt("group:sick");
await check(JSON.stringify(imageOf(indexes.at(-1), "beta.png")?.tags) === JSON.stringify(["group:sick", "group:wild-type"]), "an image's own tag joins its folder's, a colon making no family", imageOf(indexes.at(-1), "beta.png"));
await shoot("#detail-pane", "tags-box.png");
const before2 = tagFiles.length;
await page.fill("#detail-pane .tags-add", "bad tag!"); await page.press("#detail-pane .tags-add", "Enter"); await frames(page);
await check(tagFiles.length === before2 && /^A tag is words/.test(await page.textContent("#detail-pane .tags-msg")), "a tag not made of words is refused, saying why", await page.textContent("#detail-pane .tags-msg"));
await chooseImage("Data", "acme.png");
await page.fill("#detail-pane textarea.desc", "First slide"); await page.locator("#detail-pane textarea.desc").blur();
await orMissed(page.waitForFunction(() => /Description saved/.test(document.querySelector("#detail-pane .tags-msg").textContent), null, { timeout: STEP }));
await indexed();
await idle(page);
await check(imageOf(indexes.at(-1), "acme.png")?.description === "First slide", "an image's description goes into the index", imageOf(indexes.at(-1), "acme.png"));
await chooseImage("Elsewhere", "delta.png");
await tagIt("damaged-slide");
await idle(page);
const hiding0 = drive.calls.length;
await page.check("#detail-pane .image-hidden");
await idle(page);
const hideReread = await rereads(hiding0, "hidden image save");
await check(!hideReread.length, "hiding an image reads nothing of what it wrote", hideReread);
await check(!("group" in studyFile()) && !(studyFile().hide || []).length && studyFile().folders.length === 2,
  "hiding an image writes no rule into the study file, the folders kept, and no grouping", studyFile());
await check(imageOf(indexes.at(-1), "delta.png")?.hidden === true && !imageOf(indexes.at(-1), "acme.png")?.hidden, "the index marks the image hidden, and only it", indexes.at(-1).images);
// Study Setup still shows the hidden image, marked hidden, with its tags (req/shell/data/hidden)
const stillListed = await page.evaluate(() => document.querySelector("#detail-pane .detail.one .detail-name")?.textContent);
await check(stillListed === "delta.png" && JSON.stringify(await shownTags()) === JSON.stringify(["damaged-slide"]) && await page.isChecked("#detail-pane .image-hidden"),
  "Study Setup still shows the hidden image, ticked hidden, with its tag", [stillListed, await shownTags()]);
const rows = () => page.evaluate(() => [...document.querySelectorAll("#remote-list > *")].map((e) => (e.classList.contains("group") ? "# " + e.querySelector(".group-name").textContent
  : [e.querySelector(".name").textContent, e.querySelector(".desc")?.textContent, [...e.querySelectorAll(".tags .tag-chip")].map((c) => c.textContent).join(" ")].filter(Boolean).join(" | "))));
await shoot("#tags-pane", "study-images.png");
await page.context().close();


// a viewer's: the hidden image left out
page = await open(false);
await page.click("#load-remote");
const viewerRows = await rows();
await check(JSON.stringify(viewerRows) === JSON.stringify(["acme.png | First slide | group:wild-type", "beta.png | group:sick group:wild-type"]),
  "a viewer's Load leaves the hidden image out, one flat list by name", viewerRows);
// req/shell/image/file-info: the image's tags in the Image box, over its details
await page.dblclick('#remote-list .item:has(.name:text-is("acme.png"))');
const boxTags = await page.evaluate(() => { const t = document.querySelector("#file-tags");
  return { tags: [...t.querySelectorAll(".tag-chip")].map((c) => c.textContent), above: !!(t.compareDocumentPosition(document.querySelector("#file-box")) & Node.DOCUMENT_POSITION_FOLLOWING), shown: !t.hidden }; });
await check(JSON.stringify(boxTags.tags) === '["group:wild-type"]' && boxTags.above && boxTags.shown, "an image opened shows its tags in the Image box, above its details", boxTags);
await shoot("#image-box", "image-box-tags.png");
await page.context().close();

// req/shell/extractions/marks-shown, req/shell/extractions/lock: the study file's marks, seeded as the owner's lock writes them, shown on
// each image's row in Load: a locked model as the lock, a GT or official mark of before as nothing
{
  const shaOf = (name) => createHash("sha256").update(FILES.find((f) => f.name === name).bytes).digest("hex");
  const sha = { acme: shaOf("acme.png"), beta: shaOf("beta.png") };
  settings.bytes = Buffer.from(JSON.stringify({ ...studyFile(), marks: {
    [sha.acme]: { locked: { file: "F1", by: "owner@lab.example" } },
    [sha.beta]: { gt: { file: "F2", by: "yael@lab.org" }, official: { file: "F3", by: "yael@lab.org" } } } }));
  page = await open(true);
  await page.evaluate(() => document.querySelector("#load-remote").click());
  await orMissed(page.waitForFunction(() => document.querySelectorAll("#remote-list .item").length === 2, null, { timeout: STEP }));
  await orMissed(page.waitForFunction(() => !!document.querySelector('#remote-list .item .model[data-state="locked"] svg'), null, { timeout: STEP }));
  const tags = await page.evaluate(() => [...document.querySelectorAll("#remote-list .item")].map((e) => {
    const t = e.querySelector(".model");
    return [e.querySelector(".name").textContent, t.dataset.state ?? "", !!t.querySelector("svg")];
  }));
  await check(JSON.stringify(tags) === JSON.stringify([["acme.png", "locked", true], ["beta.png", "", false]]),
    "each row shows the locked model where its model is locked, and nothing for marks of before", tags);
  await page.context().close();
}

// the Study Manager's areas (req/shell/data/damaged, req/shell/data/area-of-interest): marked on the image itself, in the study
// page's Image box (req/shell/data/annotations), kept in the image's areas file beside it (req/shell/data/areas-file), never the
// tags file or the index; a viewer sees both, the summary starts as the area of interest, Python is handed the damaged ones,
// only once they are read, and a mask of the viewer's own is warned of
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
  await idle(page);
};
page = await open(true, { study: masked, scale: shots ? 2 : 1 });
await page.click("#load-remote");
await unfoldTo(page, '#remote-list .item:has(.name:text-is("acme.png"))');
await page.dblclick('#remote-list .item:has(.name:text-is("acme.png"))');
await page.waitForFunction(() => st.fileName === "acme.png" && !!shellForTests.page.get("image") && !$("#areas").hidden);
await idle(page);
await unfold(page);
await check(await page.evaluate(() => $("#areas-damaged-mark").checkVisibility() && !$("#areas-damaged-mark").disabled && !$("#areas-interest-mark").disabled), "with the image itself open on the study page, its areas can be marked");
await page.click("#areas-damaged-mark"); await lasso(4, 4, 20, 20);
await page.click("#areas-interest-mark"); await lasso(2, 2, 60, 60);
await shoot("#image-view", "areas-lassoed.png");
const acme = FILES.find((f) => f.name === "acme.png"), areasFile = FILES.find((f) => f.parent === acme.parent && f.name === areasName("acme.png"));
const acmeAreas = areasFile && JSON.parse(areasFile.bytes.toString());
await check(acmeAreas?.damaged?.length === 1 && acmeAreas?.interest?.length === 1, "a damaged area and the area of interest go into the image's areas file beside it", acmeAreas);
const acmeRecord = tagFiles.at(-1).images[idOf("acme.png")];
await check(acmeRecord?.description === "First slide" && !("damaged" in acmeRecord) && !("interest" in acmeRecord), "the tags file keeps the image's description and holds no area", acmeRecord);
await check(!("damaged" in imageOf(indexes.at(-1), "acme.png")) && !("interest" in imageOf(indexes.at(-1), "acme.png")), "nor does the index", imageOf(indexes.at(-1), "acme.png"));
await shoot("#areas", "areas-box.png");
await page.context().close();

page = await open(false, { study: masked, prepare: (c) => c.addInitScript(() => {
  window.posted = [];
  const send = Worker.prototype.postMessage;
  Worker.prototype.postMessage = function (m, t) { window.posted.push(m); return send.call(this, m, t); };
}) });
// the areas file's download held, so that a Run pressed before it is in waits for it
const areasRead = held();
drive.hold = (c) => (c.kind === "download" && c.id === areasFile.id ? areasRead.hold() : null);
await page.click("#load-remote");
await unfoldTo(page, '#remote-list .item:has(.name:text-is("acme.png"))');
// the open's work holds until the areas file is in, which the case keeps back on purpose
await unsettled(page).dblclick('#remote-list .item:has(.name:text-is("acme.png"))');
await page.waitForFunction(() => st.fileName === "acme.png" && !!shellForTests.page.get("image"));
await areasRead.asked;
// Start New, then Run pressed while the areas file is held: their work holds with it, on purpose
await unsettled(page).click("#annotate-scratch");
await page.waitForFunction(() => $("#run").checkVisibility() && !$("#run").disabled);
await unsettled(page).click("#run");
await page.waitForFunction(() => window.shellForTests.work.doing.some((w) => /^Python/.test(w)));
await check(!(await page.evaluate(() => window.posted.some((m) => m.type === "call"))), "a Run pressed while the image's areas file is being read hands Python nothing yet");
areasRead.release();
drive.hold = () => null;
await idle(page);
const marks = await page.evaluate(() => ({ damaged: document.querySelectorAll('#overlay g[data-layer="study-areas"] .damaged').length, interest: document.querySelectorAll('#overlay g[data-layer="study-areas"] .interest:not(.under)').length }));
await check(marks.damaged === 1 && marks.interest === 1, "a viewer sees the damaged area marked and the area of interest outlined", marks);
const sent = await page.evaluate(() => window.posted.filter((m) => m.type === "call").at(-1)?.damaged);
await check(sent?.length === 1 && sent[0].length >= 4, "Python is handed the image's damaged areas with each call", sent);
const maskNow = () => page.evaluate(() => ({ n: window.shellForTests.mask.polygons().length, warned: !$("#mask-warning").hidden, middle: window.shellForTests.mask.inside(40, 40), damaged: window.shellForTests.mask.inside(10, 10), out: window.shellForTests.mask.inside(62, 62) }));
let m = await maskNow();
await check(m.n === 1 && !m.warned && m.middle && !m.damaged && !m.out, "the summary counts inside the area of interest, the damaged area left out, with no warning", m);
await shoot("#image-view", "viewer-areas.png");
// a lasso Escape ends before it is let go draws no mask (req/shell/drag/escape)
{
  await page.click("#mask-add");
  const r = await page.locator("#base").boundingBox(), lassoing = () => page.evaluate(() => ({ on: $("#scroller").classList.contains("lassoing"), line: !!$("#overlay .lasso-live") }));
  await page.mouse.move(r.x + r.width * 0.3, r.y + r.height * 0.3); await page.mouse.down();
  await page.mouse.move(r.x + r.width * 0.7, r.y + r.height * 0.3, { steps: 4 }); await page.mouse.move(r.x + r.width * 0.7, r.y + r.height * 0.7, { steps: 4 });
  const live = await lassoing();
  await page.keyboard.press("Escape"); await page.mouse.up(); await idle(page);
  const after = await lassoing(), left = await maskNow();
  await check(live.on && live.line && !after.on && !after.line && JSON.stringify(left) === JSON.stringify(m), "Escape mid-lasso draws no mask and ends the lasso", { live, after, left });
}
await page.click("#mask-add"); await lasso(30, 30, 50, 50);
m = await maskNow();
await check(m.warned && (await page.textContent("#mask-warning")) === "This isn't the study's area of interest.", "a mask of the viewer's own is warned of on top of the summary", [m, await page.textContent("#mask-warning")]);
await shoot("#image-view", "own-mask.png");
await page.click("#mask-clear");
m = await maskNow();
await check(m.n === 1 && !m.warned && m.middle, "Clear mask goes back to the study's area of interest", m);
await page.context().close();

await done(0);
