// Drives req/shell/data/annotations (with req/shell/data/tags, req/shell/data/damaged, req/shell/data/area-of-interest and
// req/setup/image's link) in headless Chromium on the tests' own study, against the stand-in Google of stand_in_drive.mjs serving
// ROOT: a Data folder holding acme.png and beta.png, the study file naming it, tagging the folder and acme.png and giving acme.png
// a damaged area and an area of interest, its index carrying them as Study Setup writes it. Someone not the study's owner sees
// the image's tags and its Annotations, counted, and shows or hides each kind of area; the study's owner adds and removes the
// image's own tags and marks and clears its areas, each removal asked first; in a stage that freezes the study's data the owner
// edits nothing; and the study page's address naming an image opens it. Exits 1 on a failed check, 2 when it cannot run.
//   node web-tests/image_study_data_driver.mjs ANSWERS STUDIES ROOT
import { createHash } from "node:crypto";
import { standIn } from "./stand_in_drive.mjs";
import { unfoldTo, unfold } from "./drive_open.mjs";
import { idle } from "./page_until.mjs";
import { check } from "./checks.mjs";
import { asksWhereToSave, filePicker } from "./fakes/file_picker.mjs";
import fs from "node:fs";
import { covering } from "./store_cells.mjs";
import { expecting } from "./harness.mjs";
import { held } from "./held.mjs";
import { unsettled } from "./page_acts.mjs";

const [answers, studies, rootDir] = process.argv.slice(2);
const { w, FILES, ROOT, writes, studyFile, settings, open, origin, done } = await standIn({ answers, studies, rootDir });
const OTHER = "someone@example.com";
const fileOf = (name) => FILES.find((f) => f.name === name);
const idOf = (name) => fileOf(name).id;
const DATA = FILES.find((f) => f.folder && f.parent === ROOT && f.name === "Data").id;
const ACME = idOf("acme.png"), BETA = idOf("beta.png");
const sha = (name) => createHash("sha256").update(fileOf(name).bytes).digest("hex");
// a square's outline from (x0, y0) to (x1, y1), in the image's pixels
const square = (x0, y0, x1, y1) => [[x0, y0], [x1, y0], [x1, y1], [x0, y1]];
const DAMAGED = [square(4, 4, 20, 20)], INTEREST = [square(2, 2, 60, 60)];
// the study file as Study Setup leaves it: the Data folder tagged, acme.png's own tag and areas, the index carrying both
studyFile({
  data: DATA,
  tags: { images: { [ACME]: { tags: ["slide-one"], damaged: DAMAGED, interest: INTEREST } }, folders: { [DATA]: { tags: ["group:wild-type"] } } },
  index: { built_by: "tester@example.com", built_at: "2026-12-01T10:00:00Z", folders: [{ id: DATA, name: "Data" }], images: [
    { id: ACME, n: 1, name: "acme.png", folder: DATA, path: ["Data"], sha: sha("acme.png"), tags: ["group:wild-type", "slide-one"], damaged: DAMAGED, interest: INTEREST },
    { id: BETA, n: 2, name: "beta.png", folder: DATA, path: ["Data"], sha: sha("beta.png"), tags: ["group:wild-type"] }] },
});
const masked = { summary: { mask: true } };
const study = () => {
  const doc = JSON.parse(settings.bytes.toString()), held = FILES.find((f) => f.id === doc.index_file);
  return held ? { ...doc, index: JSON.parse(held.bytes.toString()), tags: JSON.parse(held.bytes.toString()).tags } : doc;
};
const record = () => study().tags?.images?.[ACME] ?? {};
const entry = () => study().index.images.find((i) => i.id === ACME);
// the writes of the index file, which holds the tags and the index; the settings file is written only where it changed
// (req/setup/open-reads)
const studyWrites = () => writes.filter(([, name]) => name === "RaunTruth-images.json").length;

// an image of the study's store opened from Load study images, its study data drawn, the Image box open again after it
async function opened(page, name) {
  await unfold(page);
  await page.click("#load-remote");
  await unfoldTo(page, `#remote-list .item:has(.name:text-is("${name}"))`);
  await page.dblclick(`#remote-list .item:has(.name:text-is("${name}"))`);
  await page.waitForFunction((n) => st.fileName === n && !!shellForTests.page.get("image") && shellForTests.page.get("tags")?.of === st.source?.id, name);
  await idle(page);
  await unfold(page);
  await idle(page);
}
// the Image box's study data as it shows: the tags' chips read only, those the owner's tag field edits, the areas' rows, the
// order of the box's parts, and the areas drawn on the image
const box = (page) => page.evaluate(() => {
  const shows = (s) => !!document.querySelector(s)?.checkVisibility();
  const row = (k) => ({ row: shows(`#areas-${k}-show`), ticked: $(`#areas-${k}-show`).checked, greyed: $(`#areas-${k}-show`).disabled, count: $(`#areas-${k}-count`).textContent,
    eye: $(`#areas-${k}-show`).dataset.help, mark: shows(`#areas-${k}-mark`) && $(`#areas-${k}-mark`).getAttribute("aria-label"),
    markable: shows(`#areas-${k}-mark`) && !$(`#areas-${k}-mark`).disabled, clear: shows(`#areas-${k}-clear`) && $(`#areas-${k}-clear`).dataset.help });
  return {
    tags: [...document.querySelectorAll("#file-tags .tag-chip")].map((c) => ({ tag: c.firstChild.textContent, x: !!c.querySelector(".untag"), dashed: c.classList.contains("inherited") })),
    edited: [...document.querySelectorAll("#areas .tag-chip")].filter((c) => c.checkVisibility()).map((c) => ({ tag: c.firstChild.textContent, x: !!c.querySelector(".untag"), dashed: c.classList.contains("inherited") })),
    order: ["#load", "#file-tags", "#areas", "#channels", "#file-box"].map((s) => document.querySelector(s)).every((e, i, all) => !i || !!(all[i - 1].compareDocumentPosition(e) & Node.DOCUMENT_POSITION_FOLLOWING)),
    addIn: !!document.querySelector("#areas #file-tags-add-row"),
    adds: shows("#file-tags-add-row"), annotations: shows("#areas"), title: !!document.querySelector("#areas h3"), ruled: getComputedStyle($("#channels")).borderTopStyle !== "none", topTags: shows("#file-tags"), hint: shows("#areas-hint"),
    damaged: row("damaged"), interest: row("interest"),
    drawn: { damaged: document.querySelectorAll('#overlay g[data-layer="study-areas"] path.damaged').length,
      interest: document.querySelectorAll('#overlay g[data-layer="study-areas"] path.interest:not(.under)').length },
  };
});
// what the summary counts at points in the area of interest, in the damaged area and outside both
const counted = (page) => page.evaluate(() => ({ middle: shellForTests.mask.inside(40, 40), damaged: shellForTests.mask.inside(10, 10), out: shellForTests.mask.inside(62, 62) }));
// a kind of area shown or hidden by its eye, as a click on it does
const tick = async (page, k, on) => {
  if ((await page.getAttribute(`#areas-${k}-show`, "data-shown")) !== String(on)) await page.click(`#areas-${k}-show`);
  await idle(page);
};
// a lasso around the image's part from (x0, y0) to (x1, y1), in its pixels
async function lasso(page, x0, y0, x1, y1) {
  const pts = await page.evaluate(([x0, y0, x1, y1]) => {
    const r = $("#base").getBoundingClientRect(), at = (x, y) => [r.left + x * st.zoom, r.top + y * st.zoom];
    return [at(x0, y0), at(x1, y0), at(x1, y1), at(x0, y1)];
  }, [x0, y0, x1, y1]);
  await page.mouse.move(...pts[0]); await page.mouse.down();
  for (const p of [...pts.slice(1), pts[0]]) await page.mouse.move(...p, { steps: 6 });
  await page.mouse.up();
  await idle(page);
}
// a removal asked: what the page asked, the answer given (accept or not), the page done with what followed
async function answered(page, accept, act) {
  let asked = null;
  page.once("dialog", (d) => { asked = d.message(); return accept ? d.accept() : d.dismiss(); });
  await act();
  await idle(page);
  return asked;
}

// someone not the study's owner: every tag, read only, and a row with its eye alone for each kind of area the image has
let page = await open(true, { email: OTHER, name: "Someone", study: masked });
await opened(page, "acme.png");
let b = await box(page);
check(JSON.stringify(b.tags) === JSON.stringify([{ tag: "group:wild-type", x: false, dashed: false }, { tag: "slide-one", x: false, dashed: false }]),
  "to someone not the study's owner, the Image box shows every tag the image carries, its folder's and its own, none with a ×", b.tags);
check(!b.adds && b.damaged.row && b.interest.row && b.damaged.ticked && b.interest.ticked && b.damaged.count === "(1)"
  && !b.damaged.mark && !b.damaged.clear && !b.interest.mark && !b.interest.clear && !b.hint,
  "and a row for each kind of area the image has, counted, with its eye open and no Add Area or bin", b);
check(b.order && !b.title && b.ruled, "the Image box runs: the image picked, its tags and areas, untitled, a rule, its channels, then its details", b);
// req/shell/image/download: Download Image, on the box's header at its right, saves the file as it was opened, asking where first
const dl = await page.evaluate(() => ({ shown: $("#image-dl").checkVisibility(), help: $("#image-dl").dataset.help,
  last: $("#image-box > .sec-head").lastElementChild === $("#image-dl") }));
check(dl.shown && dl.last && dl.help === "Download Image: the file as it was opened", "Download Image is the Image box header's last control", dl);
const picker = filePicker(page.context());
if (await asksWhereToSave(page)) {
  picker.cancelsSave();
  let downloads = 0; page.on("download", () => downloads++);
  await page.click("#image-dl"); await idle(page);
  check(picker.saving.shown === 1 && picker.saving.offered === "acme.png" && downloads === 0, "Download Image asks where to save, offering the image's name; closed unanswered, it saves nothing", { saving: picker.saving, downloads });
  picker.savesAs("mine.png");
  const [saved] = await Promise.all([page.waitForEvent("download"), page.click("#image-dl")]);
  check(saved.suggestedFilename() === "mine.png" && fs.readFileSync(await saved.path()).equals(fileOf("acme.png").bytes),
    "and saves the image's own bytes under the name the person gives", saved.suggestedFilename());
  picker.savesAs(null);
} else {
  const [saved] = await Promise.all([page.waitForEvent("download"), page.click("#image-dl")]);
  check(saved.suggestedFilename() === "acme.png" && fs.readFileSync(await saved.path()).equals(fileOf("acme.png").bytes),
    "where the browser has no save dialog, Download Image saves the image's own bytes under its name", saved.suggestedFilename());
}
check(b.drawn.damaged === 1 && b.drawn.interest === 1, "both areas drawn on the image", b.drawn);
const counts = await counted(page);
check(counts.middle && !counts.damaged && !counts.out, "the summary counts inside the area of interest, the damaged area left out", counts);
await tick(page, "damaged", false);
b = await box(page);
check(b.drawn.damaged === 0 && !b.damaged.ticked, "its eye shut, the damaged area is drawn no more for them too", b);
// beta.png has no areas and no tag of its own: its folder's tag, and no row
await opened(page, "beta.png");
b = await box(page);
check(!b.annotations && b.tags.length === 1, "an image with no areas shows its tags and no area row", b);
await page.context().close();

// the study's owner: the image's own tags carry a ×, its folder's dashed; tags added and removed, areas marked and cleared
page = await open(true, { study: masked });
await opened(page, "acme.png");
b = await box(page);
check(!b.topTags && b.ruled, "to the study's owner, the tags show in their field alone, not again read only, ruled off from the channels", b);
check(JSON.stringify(b.edited) === JSON.stringify([{ tag: "group:wild-type", x: false, dashed: true }, { tag: "slide-one", x: true, dashed: false }]) && b.addIn,
  "where the image's own tag carries a ×, the one its folder gives it shows dashed, beside the field to add one", b);
check(b.adds && b.damaged.markable && b.interest.markable && b.damaged.clear && b.interest.clear && !b.hint,
  "with Add a tag, and Add Area and the bin on each kind of area, the image itself open", b);
// each kind counted, its eye showing it as the image opens; the eye hides it from view only
check(b.damaged.count === "(1)" && b.interest.count === "(1)" && b.damaged.ticked && b.interest.ticked && !b.damaged.greyed && !b.interest.greyed,
  "each kind of area counted, its eye open as the image opens", b);
check(b.damaged.eye === "Hide the damaged areas on the image; the summary and analysis still leave them out"
  && b.interest.eye === "Hide the area of interest on the image; the summary still counts inside it"
  && b.damaged.mark === "Add Area" && b.damaged.clear === "Remove the damaged areas" && b.interest.clear === "Remove the area of interest",
  "the eye says it only hides; Add Area marks; the bin removes", b);
check(b.drawn.damaged === 1 && b.drawn.interest === 1, "both areas drawn on the image", b.drawn);
await tick(page, "damaged", false);
b = await box(page);
check(b.drawn.damaged === 0 && b.drawn.interest === 1 && !b.damaged.ticked && /^Show the damaged areas/.test(b.damaged.eye),
  "its eye shut, Damaged areas are drawn no more, the area of interest still is", b);
check(JSON.stringify(await counted(page)) === JSON.stringify(counts), "and the summary counts as before", await counted(page));
await tick(page, "interest", false);
b = await box(page);
check(b.drawn.damaged === 0 && b.drawn.interest === 0, "its eye shut, Area of interest is drawn no more", b.drawn);
check(JSON.stringify(await counted(page)) === JSON.stringify(counts), "and the summary still counts as before", await counted(page));
await tick(page, "damaged", true);
b = await box(page);
check(b.drawn.damaged === 1 && b.drawn.interest === 0, "its eye open again, Damaged areas are drawn again", b.drawn);
// beta.png has none: its rows say so, the eyes greyed
await opened(page, "beta.png");
b = await box(page);
check(b.damaged.count === "(0)" && b.interest.count === "(0)" && b.damaged.greyed && b.interest.greyed && !b.damaged.clear, "an image with no areas counts (0), each eye greyed, no bin", b);
// acme.png again, the area of interest hidden before: each image opens with both shown (tentative)
await opened(page, "acme.png");
b = await box(page);
check(b.damaged.ticked && b.interest.ticked && b.drawn.damaged === 1 && b.drawn.interest === 1, "an image opens with both kinds shown and drawn, whatever was hidden before", b);

let w0 = studyWrites();
await page.fill("#file-tags-add", "Batch 2");
await page.click("#file-tags-go");
await idle(page);
check(JSON.stringify(record().tags) === JSON.stringify(["batch-2", "slide-one"]) && record().damaged?.length === 1 && record().interest?.length === 1,
  "a tag added goes into the study file's tags as one of the image's own, its areas kept", record());
check(JSON.stringify(entry().tags) === JSON.stringify(["batch-2", "group:wild-type", "slide-one"]) && studyWrites() - w0 === 1,
  "and into the image's index entry, its folder's kept, in one write", { entry: entry(), writes: studyWrites() - w0 });
b = await box(page);
check(b.edited.some((t) => t.tag === "batch-2" && t.x) && b.tags.some((t) => t.tag === "batch-2" && !t.x), "the added tag shows at once, with its × in the tag field", b);

// the tip to load recent files, under Load study images, lies over the tag row: closed, as a person would
await page.click('.tip-bubble[data-tip="recent-files"] .x');
const untag = (t) => page.click(`#areas .tag-chip:has-text("${t}") .untag`);
w0 = studyWrites();
let asked = await answered(page, false, () => untag("slide-one"));
check(asked === "Remove the tag slide-one from this image?", "a tag's × asks first", asked);
check(studyWrites() === w0 && record().tags.includes("slide-one") && (await box(page)).tags.some((t) => t.tag === "slide-one"),
  "and the answer no writes nothing, the tag kept", { tags: record().tags, writes: studyWrites() - w0 });
asked = await answered(page, true, () => untag("slide-one"));
check(JSON.stringify(record().tags) === JSON.stringify(["batch-2"]) && JSON.stringify(entry().tags) === JSON.stringify(["batch-2", "group:wild-type"]),
  "the answer yes takes the tag off the study file's tags and the index entry", { record: record(), entry: entry() });
check(!(await box(page)).tags.some((t) => t.tag === "slide-one"), "and off the Image box", (await box(page)).tags);

w0 = studyWrites();
asked = await answered(page, false, () => page.click("#areas-damaged-clear"));
check(asked === "Remove the damaged areas of this image?", "Clear on Damaged areas asks first", asked);
check(studyWrites() === w0 && record().damaged?.length === 1 && (await box(page)).drawn.damaged === 1, "and the answer no writes nothing, the area kept", record());
asked = await answered(page, true, () => page.click("#areas-damaged-clear"));
b = await box(page);
check(!record().damaged && !entry().damaged && record().interest?.length === 1, "the answer yes takes the damaged areas off the study file and the index entry, the area of interest kept",
  { record: record(), entry: entry() });
check(b.damaged.count === "(0)" && b.drawn.damaged === 0 && !b.damaged.clear && b.damaged.markable, "and off the image, the row saying none with no Clear", b);

await page.click("#areas-damaged-mark");
check(await page.evaluate(() => !!document.querySelector("#scroller.lassoing")), "Mark starts a lasso on the image");
await page.keyboard.press("Escape");
check(await page.evaluate(() => !document.querySelector(".lassoing")), "Esc gives the lasso up");
w0 = studyWrites();
await page.click("#areas-damaged-mark"); await lasso(page, 4, 4, 20, 20);
b = await box(page);
check(record().damaged?.length === 1 && entry().damaged?.length === 1 && studyWrites() - w0 === 1, "a damaged area lassoed goes into the study file and the index entry, in one write",
  { record: record(), entry: entry() });
check(b.damaged.count === "(1)" && b.drawn.damaged === 1 && b.damaged.clear, "and shows at once, drawn and counted", b);
await page.click("#areas-interest-mark"); await lasso(page, 30, 30, 50, 50);
b = await box(page);
check(record().interest?.length === 2 && entry().interest?.length === 2 && b.interest.count === "(2)" && b.drawn.interest === 2,
  "a second area of interest joins the first", { record: record(), count: b.interest.count, drawn: b.drawn });
asked = await answered(page, false, () => page.click("#areas-interest-clear"));
check(asked === "Remove the area of interest of this image?" && record().interest?.length === 2, "Clear on Area of interest asks first, and no keeps it", { asked, record: record() });
await answered(page, true, () => page.click("#areas-interest-clear"));
b = await box(page);
check(!record().interest && !entry().interest && b.interest.count === "(0)" && b.drawn.interest === 0 && b.interest.greyed, "yes takes it off", { record: record(), b });
// req/shell/drive/outcomes: a tag added once the study file is renamed elsewhere, then once the network has gone: not saved, and
// taken off the image again
const addTag = async (t) => { await page.fill("#file-tags-add", t); await page.click("#file-tags-go"); await idle(page); };
const lost = async (t) => ({ kept: record().tags?.includes(t) ?? false, shown: (await box(page)).tags.some((x) => x.tag === t), said: await page.textContent("#status") });
const name = settings.name;
await covering(page, "images.save", "copy", "renamed", async () => { w.renameFile(settings, "renamed elsewhere.json"); await addTag("Lost one"); });
let gone = await lost("lost-one");
check(!gone.kept && !gone.shown && /renamed or moved/.test(gone.said), "a tag added once the study file is renamed elsewhere is not saved, is taken off again, and the status says why", gone);
w.renameFile(settings, name);
const saving = held();
w.drive.hold = () => saving.hold();
await expecting(/Failed to fetch|ERR_INTERNET_DISCONNECTED|ERR_FAILED/, async () => {
  await covering(page, "images.save", "copy", "offline", async () => {
    await page.fill("#file-tags-add", "Lost two"); await unsettled(page).click("#file-tags-go");
    await saving.asked;
    await page.context().setOffline(true, { cutting: true });
    await idle(page);
  });
  w.drive.hold = () => null; saving.release();
}, { maybe: true });
gone = await lost("lost-two");
check(!gone.kept && !gone.shown && /offline|internet/i.test(gone.said), "a tag added offline is not saved, is taken off again, and the status says so", gone);
await page.context().setOffline(false);
// a tag added, and signed out in another tab while its save is under way: not saved, and taken off the image again
const signing = held();
w.drive.hold = () => signing.hold();
await expecting(/401|webmanifest|sign/i, async () => {
  await covering(page, "images.save", "copy", "signed-out", async () => {
    await page.fill("#file-tags-add", "Lost three"); await unsettled(page).click("#file-tags-go");
    await signing.asked;
    await w.device().signedOutElsewhere(page, { cutting: true });
    w.drive.hold = () => null; signing.release();
    await idle(page);
  });
}, { maybe: true });
gone = await lost("lost-three");
check(!gone.kept && !gone.shown && /sign/i.test(gone.said), "a tag added as the sign-in goes elsewhere is not saved, is taken off again, and the status says it needs a sign-in", gone);
await page.context().close();

// a stage that freezes the study's data: the owner sees what the image carries and edits none of it
studyFile({ stage: "Review" });
page = await open(true, { study: masked });
await opened(page, "acme.png");
b = await box(page);
check(b.tags.length === 2 && b.tags.every((t) => !t.x && !t.dashed) && !b.adds && !b.damaged.mark && !b.damaged.clear && b.damaged.row,
  "in Review, the owner sees what anyone does: the tags read only, the areas' rows with their eyes alone", b);
await page.context().close();

// req/shell/image/address: an address of before, naming an image by its number in the study index, opens it
page = await open(false, { at: `${origin}/web/teststudy#2` });
const linked = await page.waitForFunction((id) => st.source?.id === id && !!shellForTests.page.get("image") && { name: st.fileName, hash: location.hash, address: location.pathname }, BETA)
  .then((h) => h.jsonValue(), () => null);
check(linked?.name === "beta.png", "the study page's address naming an image opens that image of the study's store", linked);
check(linked?.hash === "#" + sha("beta.png").slice(0, 7) && linked?.address === "/web/teststudy", "and the address becomes its own, the start of its SHA-256", linked);
await page.context().close();
await done(0);
