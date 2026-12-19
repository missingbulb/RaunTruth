// Drives req/shell/data/annotations (with req/shell/data/tags, req/shell/data/damaged, req/shell/data/area-of-interest and
// req/setup/image's link) in headless Chromium on the tests' own study, against the stand-in Google of stand_in_drive.mjs serving
// ROOT: a Data folder holding acme.png, beta.png, gamma.png and gamma.tif, the study file listing it, tagging the folder and acme.png, acme.png's areas
// file beside it giving it a damaged area and an area of interest (req/shell/data/areas-file), and beta.png's index entry and
// tags still holding an area as the index file kept them before. Someone not the study's owner sees
// the image's tags and its Annotations, counted, and shows or hides each kind of area; the study's owner adds and removes the
// image's own tags and marks and clears its areas, each removal asked first; in a stage that freezes the study's data the owner
// edits nothing; a tagger, whom Drive lets write the Data folder, marks and clears areas only where the study's setting says
// taggers do, and never its tags; gamma.png, whose name gamma.tif shares, takes no area; and the study page's address naming an
// image opens it. Exits 1 on a failed check, 2 when it cannot run.
//   node web-tests/image_study_data_driver.mjs ANSWERS STUDIES ROOT
import { createHash } from "node:crypto";
import { standIn } from "./stand_in_drive.mjs";
import { unfoldTo, unfold } from "./drive_open.mjs";
import { idle } from "./page_until.mjs";
import { check } from "./checks.mjs";
import { asksWhereToSave, filePicker } from "./fakes/file_picker.mjs";
import { expecting, NETWORK_GONE } from "./harness.mjs";
import { BLOBS_READ_OFFLINE, ENGINE } from "./engine.mjs";
import { areasName } from "../web/formats/image_names.js";
import fs from "node:fs";
import { covering } from "./store_cells.mjs";
import { held } from "./held.mjs";
import { unsettled } from "./page_acts.mjs";

const [answers, studies, rootDir] = process.argv.slice(2);
const { w, root, drive, FILES, ROOT, EMAIL, writes, studyFile, settings, open, origin, done } = await standIn({ answers, studies, rootDir });
const OTHER = "someone@example.com", TAGGER = "tagger@example.com";
const fileOf = (name) => FILES.find((f) => f.name === name);
const idOf = (name) => fileOf(name).id;
const DATA = FILES.find((f) => f.folder && f.parent === ROOT && f.name === "Data").id;
const ACME = idOf("acme.png"), BETA = idOf("beta.png"), GAMMA = idOf("gamma.png"), GAMMA_TIF = idOf("gamma.tif");
const sha = (name) => createHash("sha256").update(fileOf(name).bytes).digest("hex");
// a square's outline from (x0, y0) to (x1, y1), in the image's pixels
const square = (x0, y0, x1, y1) => [[x0, y0], [x1, y0], [x1, y1], [x0, y1]];
const DAMAGED = [square(4, 4, 20, 20)], INTEREST = [square(2, 2, 60, 60)];
// an area beta.png's index entry and tags record held before areas moved to each image's areas file: read by no one
const OLD = [square(4, 4, 20, 20)];
// the study file as Study Setup leaves it: the Data folder tagged, acme.png's own tag, the index carrying it
studyFile({
  data: DATA, folders: [DATA],
  tags: { images: { [ACME]: { tags: ["slide-one"] }, [BETA]: { damaged: OLD } }, folders: { [DATA]: { tags: ["group:wild-type"] } } },
  index: { built_by: "tester@example.com", built_at: "2026-12-01T10:00:00Z", folders: [{ id: DATA, name: "Data" }], images: [
    { id: ACME, n: 1, name: "acme.png", folder: DATA, path: ["Data"], sha: sha("acme.png"), tags: ["group:wild-type", "slide-one"] },
    { id: BETA, n: 2, name: "beta.png", folder: DATA, path: ["Data"], sha: sha("beta.png"), tags: ["group:wild-type"], damaged: OLD },
    { id: GAMMA, n: 3, name: "gamma.png", folder: DATA, path: ["Data"], sha: sha("gamma.png"), tags: ["group:wild-type"] },
    { id: GAMMA_TIF, n: 4, name: "gamma.tif", folder: DATA, path: ["Data"], sha: sha("gamma.tif"), tags: ["group:wild-type"] }] },
});
// Drive lets the owner and a tagger write the Data folder, and no one else
w.of(DATA).writableOnlyBy(EMAIL, TAGGER);
// acme.png's areas, in its areas file beside it
w.of(DATA).holdsAreas(fileOf("acme.png"), { damaged: DAMAGED, interest: INTEREST });
const masked = { summary: { mask: true } };
const study = () => {
  const doc = JSON.parse(settings.bytes.toString()), held = FILES.find((f) => f.id === doc.index_file);
  return held ? { ...doc, index: JSON.parse(held.bytes.toString()), tags: JSON.parse(held.bytes.toString()).tags } : doc;
};
const record = (id = ACME) => study().tags?.images?.[id] ?? {};
const entry = (id = ACME) => study().index.images.find((i) => i.id === id);
// an image's areas file beside it, as it holds them now, or null; and how many times the page wrote it
const areasFile = (name) => { const f = drive.files.find((g) => g.parent === DATA && g.name === areasName(name)); return f ? JSON.parse(f.bytes.toString()) : null; };
const areasWrites = (name) => writes.filter(([, n]) => n === areasName(name)).length;
const ISO = /^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d(\.\d+)?Z$/;
// the outlines this device keeps of each image's areas, for working offline
const keptAreas = (page) => page.evaluate((root) => JSON.parse(localStorage.getItem("rauntruth-study-index") || "{}")[root]?.areas ?? null, ROOT);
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
    eye: $(`#areas-${k}-show`).dataset.help, mark: shows(`#areas-${k}-mark`) && $(`#areas-${k}-mark`).getAttribute("aria-label"), markHelp: $(`#areas-${k}-mark`).dataset.help,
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
// a lasso around the image's part from (x0, y0) to (x1, y1), in its pixels, the page done with it where settled
async function lasso(page, x0, y0, x1, y1, settled = true) {
  const pts = await page.evaluate(([x0, y0, x1, y1]) => {
    const r = $("#base").getBoundingClientRect(), at = (x, y) => [r.left + x * st.zoom, r.top + y * st.zoom];
    return [at(x0, y0), at(x1, y0), at(x1, y1), at(x0, y1)];
  }, [x0, y0, x1, y1]);
  await page.mouse.move(...pts[0]); await page.mouse.down();
  for (const p of [...pts.slice(1), pts[0]]) await page.mouse.move(...p, { steps: 6 });
  await page.mouse.up();
  if (settled) await idle(page);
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
// req/shell/data/index: beta.png's index entry and tags record hold an area of before, which no one reads
check(b.drawn.damaged === 0 && (await counted(page)).damaged, "the area beta.png's index entry held before is neither drawn nor left out of the summary", { drawn: b.drawn, counted: await counted(page) });
await page.context().close();

// the study's owner: the image's own tags carry a ×, its folder's dashed; tags added and removed, areas marked and cleared
page = await open(true, { study: masked });
await opened(page, "acme.png");
// the outlines read kept on this device for working offline (req/shell/data/areas-file), with no word of who marked them
const kept = await keptAreas(page);
check(JSON.stringify(kept?.[ACME]) === JSON.stringify({ damaged: DAMAGED, interest: INTEREST }) && !/@/.test(JSON.stringify(kept)),
  "the image's areas as read are kept on this device, their outlines alone", kept);
// what a device keeps of the image and its study's index, for a visit of the device's own offline below
const keptHere = await page.evaluate(async () => {
  const c = await caches.open("rauntruth-images-v1"), out = [];
  for (const q of await c.keys()) { const r = await c.match(q); out.push({ cache: "rauntruth-images-v1", url: q.url, bytes: [...new Uint8Array(await r.arrayBuffer())], headers: Object.fromEntries(r.headers) }); }
  return { cached: out, index: localStorage.getItem("rauntruth-study-index") };
});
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
check(JSON.stringify(record()) === JSON.stringify({ tags: ["batch-2", "slide-one"] }) && areasFile("acme.png").damaged.length === 1 && areasFile("acme.png").interest.length === 1 && !areasWrites("acme.png"),
  "a tag added goes into the study file's tags as one of the image's own, which holds no areas, its areas file untouched", { record: record(), areas: areasFile("acme.png") });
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
check(studyWrites() === w0 && !areasWrites("acme.png") && areasFile("acme.png").damaged.length === 1 && (await box(page)).drawn.damaged === 1, "and the answer no writes nothing, the area kept", areasFile("acme.png"));
asked = await answered(page, true, () => page.click("#areas-damaged-clear"));
b = await box(page);
check(areasFile("acme.png")?.damaged.length === 0 && areasFile("acme.png").interest.length === 1 && areasWrites("acme.png") === 1 && studyWrites() === w0,
  "the answer yes empties the damaged areas in the image's areas file, kept with its area of interest, the study's files not written", { areas: areasFile("acme.png"), study: studyWrites() - w0 });
check(b.damaged.count === "(0)" && b.drawn.damaged === 0 && !b.damaged.clear && b.damaged.markable, "and off the image, the row saying none with no Clear", b);

await page.click("#areas-damaged-mark");
check(await page.evaluate(() => !!document.querySelector("#scroller.lassoing")), "Mark starts a lasso on the image");
await page.keyboard.press("Escape");
check(await page.evaluate(() => !document.querySelector(".lassoing")), "Esc gives the lasso up");
w0 = studyWrites();
let a0 = areasWrites("acme.png");
await page.click("#areas-damaged-mark"); await lasso(page, 4, 4, 20, 20);
b = await box(page);
let marked = areasFile("acme.png").damaged;
check(marked.length === 1 && marked[0].by === EMAIL && ISO.test(marked[0].at) && areasWrites("acme.png") - a0 === 1 && studyWrites() === w0,
  "a damaged area lassoed goes into the image's areas file, with who marked it and when, in one write, the study's files not written", { areas: areasFile("acme.png"), study: studyWrites() - w0 });
check(b.damaged.count === "(1)" && b.drawn.damaged === 1 && b.damaged.clear, "and shows at once, drawn and counted", b);
await page.click("#areas-interest-mark"); await lasso(page, 30, 30, 50, 50);
b = await box(page);
check(areasFile("acme.png").interest.length === 2 && areasFile("acme.png").interest[1].by === EMAIL && b.interest.count === "(2)" && b.drawn.interest === 2 && studyWrites() === w0,
  "a second area of interest joins the first in the areas file", { areas: areasFile("acme.png"), count: b.interest.count, drawn: b.drawn });
asked = await answered(page, false, () => page.click("#areas-interest-clear"));
check(asked === "Remove the area of interest of this image?" && areasFile("acme.png").interest.length === 2, "Clear on Area of interest asks first, and no keeps it", { asked, areas: areasFile("acme.png") });
await answered(page, true, () => page.click("#areas-interest-clear"));
b = await box(page);
check(areasFile("acme.png")?.interest.length === 0 && areasFile("acme.png").damaged.length === 1 && b.interest.count === "(0)" && b.drawn.interest === 0 && b.interest.greyed && studyWrites() === w0,
  "yes empties it in the areas file", { areas: areasFile("acme.png"), b });
check(!/damaged|interest/.test(JSON.stringify([record(), entry()])), "and neither acme.png's tags record nor its index entry holds an area", { record: record(), entry: entry() });

// beta.png has no areas file: the owner's first area makes it, beside the image, and nothing else is written
await opened(page, "beta.png");
w0 = studyWrites();
await page.click("#areas-damaged-mark"); await lasso(page, 4, 4, 20, 20);
b = await box(page);
marked = areasFile("beta.png")?.damaged;
check(marked?.length === 1 && marked[0].by === EMAIL && writes.filter(([k, n]) => k === "create" && n === areasName("beta.png")).length === 1 && studyWrites() === w0,
  "a first area on an image with none makes its areas file beside it, holding that area and who marked it", { areas: areasFile("beta.png"), study: studyWrites() - w0 });
check(b.damaged.count === "(1)" && b.drawn.damaged === 1 && !/damaged|interest/.test(JSON.stringify([record(BETA), entry(BETA)])),
  "and shows at once, the image's tags record and index entry gaining nothing", { count: b.damaged.count, record: record(BETA), entry: entry(BETA) });
// gamma.png shares its name with gamma.tif once the extensions are dropped, so that it can have no areas file of its own
await opened(page, "gamma.png");
b = await box(page);
check(b.damaged.mark && !b.damaged.markable && !b.interest.markable
  && b.damaged.markHelp === "Another image in this folder has this name. Rename one in Drive so each can have its own areas." && b.interest.markHelp === b.damaged.markHelp,
  "an image whose name another in its folder shares shows Add Area disabled, its help saying to rename one", b);
await opened(page, "acme.png");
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

// a tagger, where the study's owner marks the areas: what anyone sees, the rows with their eyes and counts, no Add Area, bin or tag field
page = await open(true, { email: TAGGER, name: "Tagger", study: masked });
await opened(page, "acme.png");
b = await box(page);
check(b.damaged.row && b.damaged.count === "(1)" && !b.damaged.mark && !b.damaged.clear && !b.interest.mark && !b.interest.clear && !b.adds,
  "where the study's owner marks the areas, a tagger sees the rows with their eyes and counts, and no Add Area, bin or tag field", b);
await idle(page);
await page.context().close();

// where the study's setting says taggers mark the areas: Add Area and the bin on each kind, still no tag field, and an area
// lassoed saved as theirs
root.taggersMarkAreas();
page = await open(true, { email: TAGGER, name: "Tagger", study: masked });
await opened(page, "acme.png");
b = await box(page);
check(b.damaged.markable && b.interest.markable && b.damaged.clear && b.interest.row && !b.adds && !b.edited.length,
  "where taggers mark the areas, a tagger sees Add Area and the bin, and no tag field", b);
w0 = studyWrites(); a0 = areasWrites("acme.png");
await page.click("#areas-damaged-mark"); await lasso(page, 30, 30, 40, 40);
marked = areasFile("acme.png").damaged;
check(marked.length === 2 && marked[1].by === TAGGER && ISO.test(marked[1].at) && areasWrites("acme.png") - a0 === 1 && studyWrites() === w0,
  "and their area lassoed goes into the image's areas file as theirs, the study's files not written", { areas: areasFile("acme.png"), study: studyWrites() - w0 });
await page.context().close();

// req/shell/data/areas-file: a device keeping acme.png and the outlines read of its areas, before they changed in Drive,
// shows those outlines where it cannot read the areas file: offline, and where the read fails
const seededDevice = () => open(true, { study: masked, seed: { "rauntruth-study-index": keptHere.index },
  cached: keptHere.cached.map((c) => ({ ...c, bytes: Buffer.from(c.bytes) })) });
const keptShown = async (page) => {
  const b = await box(page), c = await counted(page);
  return { damaged: b.damaged.count, interest: b.interest.count, drawn: b.drawn, counted: c };
};
const asKept = (k) => k.damaged === "(1)" && k.interest === "(1)" && k.drawn.damaged === 1 && k.drawn.interest === 1 && k.counted.middle && !k.counted.damaged && !k.counted.out;
if (BLOBS_READ_OFFLINE) {
  page = await seededDevice();
  await idle(page);
  // what the page was saving as the network went says it could not
  await expecting(NETWORK_GONE, async () => {
    await page.context().setOffline(true);
    await page.waitForFunction(() => document.documentElement.classList.contains("offline"));
    await opened(page, "acme.png");
    const k = await keptShown(page);
    check(asKept(k), "offline, the image kept here opens with the areas this device kept of it drawn, the damaged one left out of the summary", k);
  }, { maybe: true });
  await page.context().close();
} else console.log(`not checked in this ${ENGINE}: an image kept here opening offline, a blob its offline refuses the page`);
drive.fails = (c) => c.kind === "list" && !!c.names?.includes(areasName("acme.png"));
await expecting(/areas|ERR_FAILED|Failed to (fetch|load)|NetworkError|Load failed/, async () => {
  page = await seededDevice();
  await opened(page, "acme.png");
  const k = await keptShown(page);
  check(asKept(k), "where the areas file cannot be read, the image shows the areas this device kept of it", k);
  await page.context().close();
});
drive.fails = () => false;

// req/shell/drive/outcomes: an area marked once the image's folder has changed behind the page, or once the page cannot reach
// Drive: not saved, taken off the image again, and the status says why
{
  const data = FILES.find((f) => f.id === DATA), name = areasName("beta.png");
  const files = () => drive.files.filter((f) => f.parent === DATA && f.name === name);
  page = await open(true, { study: masked });
  await opened(page, "beta.png");
  const before = areasFile("beta.png")?.damaged.length ?? 0;
  const lost = async () => ({ files: files().length, file: areasFile("beta.png")?.damaged.length ?? 0, count: (await box(page)).damaged.count, said: await page.textContent("#status") });
  const mark = async () => { await page.click("#areas-damaged-mark"); await lasso(page, 4, 4, 20, 20); };
  await expecting(/404|not found/i, () => covering(page, "areas.save", "id", "deleted", async () => { w.removeFile(data); await mark(); }), { maybe: true });
  w.restoreFile(data);
  let gone = await lost();
  check(gone.files === 1 && gone.file === before && gone.count === `(${before})` && gone.said !== "Damaged area marked.",
    "an area marked once the image's folder is deleted elsewhere is not saved, is taken off again, and the status says why", gone);
  const had = files()[0];
  await covering(page, "areas.save", "id", "trashed", async () => { w.trashFile(data); await mark(); });
  w.restoreFile(data);
  // Drive makes the file in the binned folder, binned with it; a person restoring the folder would find it there
  for (const f of files()) if (f !== had) w.removeFile(f);
  gone = await lost();
  check(gone.count === `(${before})` && gone.said !== "Damaged area marked.", "an area marked once the image's folder is binned elsewhere is taken off again, and the status says why", gone);
  // a first area, which makes the file: Drive keeps an owner's rights to a file they made (S11), so a later one would still save
  w.removeFile(had);
  await opened(page, "acme.png"); await opened(page, "beta.png");
  await expecting(/403|permission/i, () => covering(page, "areas.save", "id", "unshared", async () => { w.of(DATA).viewableOnly(); await mark(); }), { maybe: true });
  w.of(DATA).editableAgain();
  gone = await lost();
  check(!gone.files && gone.count === "(0)" && gone.said !== "Damaged area marked.",
    "a first area marked once the image's folder is shared for viewing only is not saved, is taken off again, and the status says why", gone);
  const saving = held();
  w.drive.hold = () => saving.hold();
  await expecting(NETWORK_GONE, async () => {
    await covering(page, "areas.save", "id", "offline", async () => {
      await page.click("#areas-damaged-mark"); await lasso(unsettled(page), 4, 4, 20, 20, false);
      await saving.asked;
      await page.context().setOffline(true, { cutting: true });
      await idle(page);
    });
    w.drive.hold = () => null; saving.release();
  }, { maybe: true });
  await page.context().setOffline(false);
  gone = await lost();
  check(!gone.files && gone.count === "(0)" && /offline|internet|network/i.test(gone.said), "an area marked as the network goes is not saved, is taken off again, and the status says so", gone);
  const signing = held();
  w.drive.hold = () => signing.hold();
  await expecting(/401|webmanifest|sign/i, async () => {
    await covering(page, "areas.save", "id", "signed-out", async () => {
      await page.click("#areas-damaged-mark"); await lasso(unsettled(page), 4, 4, 20, 20, false);
      await signing.asked;
      await w.device().signedOutElsewhere(page, { cutting: true });
      w.drive.hold = () => null; signing.release();
      await idle(page);
    });
  }, { maybe: true });
  gone = await lost();
  check(!gone.files && gone.count === "(0)" && /sign/i.test(gone.said), "an area marked as the sign-in goes elsewhere is not saved, is taken off again, and the status says it needs a sign-in", gone);
  await page.context().close();
}

// a stage that freezes the study's data: the owner sees what the image carries and edits none of it
studyFile({ stage: "Review" });
page = await open(true, { study: masked });
await opened(page, "acme.png");
b = await box(page);
check(b.tags.length === 2 && b.tags.every((t) => !t.x && !t.dashed) && !b.adds && !b.damaged.mark && !b.damaged.clear && b.damaged.row,
  "in Review, the owner sees what anyone does: the tags read only, the areas' rows with their eyes alone", b);
await page.context().close();
page = await open(true, { email: TAGGER, name: "Tagger", study: masked });
await opened(page, "acme.png");
b = await box(page);
check(b.damaged.row && !b.damaged.mark && !b.damaged.clear && !b.interest.mark && !b.interest.clear,
  "and where taggers mark the areas, a tagger in Review sees no Add Area or bin", b);
await page.context().close();

// req/shell/image/address: an address of before, naming an image by its number in the study index, opens it
page = await open(false, { at: `${origin}/web/teststudy#2` });
const linked = await page.waitForFunction((id) => st.source?.id === id && !!shellForTests.page.get("image") && { name: st.fileName, hash: location.hash, address: location.pathname }, BETA)
  .then((h) => h.jsonValue(), () => null);
check(linked?.name === "beta.png", "the study page's address naming an image opens that image of the study's store", linked);
check(linked?.hash === "#" + sha("beta.png").slice(0, 7) && linked?.address === "/web/teststudy", "and the address becomes its own, the start of its SHA-256", linked);
await page.context().close();
await done(0);
