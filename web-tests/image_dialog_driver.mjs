// Drives the Open Image dialog (web/) in headless Chromium on TestStudy against the Drive fake: a root whose index holds three
// images with tags. Checks req/shell/drive/dialog and req/shell/load/study-images: no link to paste and no folder rows; with no
// grouping one flat list by name, a group key of before in the settings file read as none; the tags as chips that filter it; each open
// reads the index file afresh, one request, so an image indexed since shows; a root with no index lists nothing and says so.
// Each row as a card: tags before the name, the kept mark beside the size, one model icon (locked or not) whose tooltip names
// the model's last editor, a row whose ground truth is wanted shining with a Wanted strip, no word of what a file holds,
// its text not selectable; the models found by one batch request per open.
// Exits 1 on a failed check, 2 when it cannot run.
//   node web-tests/image_dialog_driver.mjs
// How it works: a plain page test, but for the cases wrapped in covering() (instruments/store_cells.mjs): store-matrix
// claims, each proven from the Drive fake's answers and V8's call count of the place's own handler, its CPU seconds held
// to store_matrix_budget.json; the census reads the claims off these calls, so their arguments stay string literals.
import { pressDrive } from "./drive_open.mjs";
import { pw, launch, check, expecting } from "./harness.mjs";
import { covering } from "./instruments/store_cells.mjs";
import { held } from "./held.mjs";
import { unsettled } from "./page_acts.mjs";
import { serveSite } from "./site_server.mjs";
import { world } from "./world.mjs";
import { image } from "./images.mjs";
import { idle, orMissed } from "./page_until.mjs";
import { createHash } from "node:crypto";
import { STEP } from "./deadlines.mjs";

const { origin, server } = await serveSite({ "/web/python_worker.js": "" });
const browser = await launch(pw), w = world(browser, origin);
w.site.withoutGoogleClient();
const root = w.folder("Study root").public(), data = root.folder("Data").public();
w.studies.rootedAt("teststudy", root.id);
const shaOf = (f) => createHash("sha256").update(f.bytes).digest("hex");
const entry = (f, tags, more = {}) => ({ id: f.id, name: f.name, folder: data.id, path: ["Data"], size: f.bytes.length, sha: shaOf(f), modified: null, tags, ...more });
// a: a model Dana last edited; b: a model its owner locked; c: ground truth wanted, no model
const a = await data.holdsWithModel(image.bytes("a.tif", 100), {}, { editedBy: "Dana R." }), b = await data.holdsWithModel(image.bytes("b.tif", 101), {});
const c = data.holds(image.bytes("c.tif", 102));
const three = [entry(c, ["group:sick"], { requested: true }), entry(a, ["group:wild-type", "damaged-slide"]), entry(b, ["group:wild-type"])];
root.saysStudy({ folders: [data.id], marks: { [shaOf(b)]: { locked: { file: "F1", by: "owner@lab.example" } } } }).indexes(three);

const device = w.device(), page = await device.opens("teststudy", { until: "title" });
const rows = () => page.evaluate(() => [...document.querySelectorAll("#remote-list > *")].filter((e) => e.checkVisibility() || (e.classList.contains("group") && !e.hidden))
  .map((e) => (e.classList.contains("group") ? "# " + e.querySelector(".group-name").textContent : e.querySelector(".name").textContent)));
const chips = () => page.evaluate(() => [...document.querySelectorAll("#remote-chips .chip")].map((c) => (c.getAttribute("aria-pressed") === "true" ? `[${c.textContent}]` : c.textContent)));
const chip = (t) => page.click(`#remote-chips .chip:text-is("${t}")`);
const opened = async () => { await pressDrive(page); await idle(page); };
const close = async () => { await page.evaluate(() => document.querySelector("#remote-dlg").close()); await idle(page); };

const fromFirst = w.drive.calls.length;
await opened();
const chosen = () => page.evaluate(() => ({ open: !document.querySelector("#remote-open").disabled, up: document.querySelector("#remote-dlg").open,
  selected: [...document.querySelectorAll('#remote-list .item[aria-selected="true"] .name')].map((e) => e.textContent).join() }));
const none = await chosen();
await check(!none.open && none.selected === "", "with no image chosen, Open is off", none);
await orMissed(page.waitForFunction(() => document.querySelectorAll("#remote-list .item .model[data-state]").length === 2, null, { timeout: STEP }));
// req/shell/drive/dialog (2026-12-15): each row as a card
const cards = await page.evaluate(() => [...document.querySelectorAll("#remote-list .item")].map((r) => {
  const tags = r.querySelector(".tags"), name = r.querySelector(".name"), meta = r.querySelector(".meta"), kept = r.querySelector(".kept"), model = r.querySelector(".model");
  const size = (e) => parseFloat(getComputedStyle(e).fontSize);
  return { name: name.textContent, tagsFirst: !!(tags && tags.compareDocumentPosition(name) & Node.DOCUMENT_POSITION_FOLLOWING),
    tagsLarger: !!tags && size(tags.querySelector(".tag-chip")) > size(name), tagsColour: !!tags && getComputedStyle(tags.querySelector(".tag-chip")).color === getComputedStyle(document.body).color,
    keptBySize: !!kept && kept.parentElement === meta.parentElement && kept.nextElementSibling === meta, unitSmall: !!meta.querySelector(".unit") && size(meta.querySelector(".unit")) < size(meta),
    model: model?.dataset.state ?? "", modelHelp: model?.dataset.help ?? "", wanted: r.classList.contains("wanted") && r.classList.contains("shine"),
    strip: r.querySelector(".strip")?.textContent ?? "", shape: !!r.querySelector(".shape"), select: getComputedStyle(r).userSelect };
}));
const card = (n) => cards.find((x) => x.name === n) || {};
await check(cards.every((x) => x.tagsFirst && x.tagsLarger && x.tagsColour), "each row's tags come before its name, larger and in the text's colour", cards);
await check(cards.every((x) => x.keptBySize && x.unitSmall), "the kept mark sits beside the size, whose unit is smaller", cards);
await check(card("a.tif").model === "model" && /Dana R\./.test(card("a.tif").modelHelp) && card("b.tif").model === "locked" && card("c.tif").model === "",
  "one model icon: a model, a locked one, none; the tooltip names who last edited it", cards);
await check(card("c.tif").wanted && /wanted/i.test(card("c.tif").strip) && !card("a.tif").wanted && !card("a.tif").strip, "the image whose ground truth is wanted shines, with a Wanted strip; the others do not", cards);
await check(cards.every((x) => !x.shape && x.select === "none"), "no row says what its file holds, and no row's text is selectable", cards);
// req/shell/image-cards: the rows are the image cards Study Setup draws too
await check(await page.evaluate(() => document.querySelectorAll("#remote-list.image-cards > .item").length) === cards.length, "the rows are the shared image cards", cards.length);
const firstCalls = w.drive.calls.slice(fromFirst);
const batches = firstCalls.filter((x) => x.kind === "batch"), parts = firstCalls.filter((x) => x.batched);
await check(batches.length === 1 && parts.length === 1 && parts[0].parent === data.id && JSON.stringify([...parts[0].names].sort()) === '["a_model.json","b_model.json","c_model.json"]'
  && !firstCalls.some((x) => x.piece), "the models are found by one batch request, a search of the image folder for its images' models, and no file is read in part",
  firstCalls.map((x) => ({ kind: x.kind, batched: x.batched, piece: !!x.piece, names: x.names })));
await check(!(await page.evaluate(() => document.querySelector("#remote-link")?.checkVisibility() ?? false)) && !(await page.evaluate(() => !!document.querySelector("#remote-list .item.folder"))),
  "the dialog has no link to paste and no folder rows");
await check(JSON.stringify(await rows()) === '["a.tif","b.tif","c.tif"]', "with no grouping tag, one flat list by name, no group heads", await rows());
await check(JSON.stringify(await chips()) === '["damaged-slide","group:sick","group:wild-type"]', "a chip for each tag the images carry", await chips());
const lead = () => page.evaluate(() => { const e = document.querySelector("#remote-filter"), c = document.querySelector("#remote-chips"); return { shown: e.checkVisibility(), words: e.querySelector(".say").textContent.trim(), icon: !!e.querySelector(".say svg"),
  before: e.querySelector(".say").getBoundingClientRect().right <= c.getBoundingClientRect().left }; });
await check(((l) => l.shown && l.icon && l.words === "Show only" && l.before)(await lead()), "a funnel and Show only stand before the chips, saying that they filter", await lead());
// a chip filters the listing in place (req/shell/kept-lists): the chip clicked keeps the focus, an image chosen stays chosen
// while it passes, and goes once it does not
await page.evaluate(() => { window.__chip = [...document.querySelectorAll("#remote-chips .chip")].find((c) => c.textContent === "group:wild-type"); });
await chip("group:wild-type");
const focus = await page.evaluate(() => ({ same: document.activeElement === window.__chip, on: window.__chip.getAttribute("aria-pressed"),
  active: document.activeElement?.outerHTML.slice(0, 80) }));
await check(focus.same && focus.on === "true", "the chip clicked is the same chip, on and focused", focus);
await page.evaluate(() => { window.__row = [...document.querySelectorAll("#remote-list .item")].find((r) => r.querySelector(".name").textContent === "b.tif"); });
const readBefore = w.drive.calls.filter((c) => c.kind === "download").length;
await page.click('#remote-list .item[data-id] >> text="b.tif"');
const picked = await chosen();
await check(picked.open && picked.up && picked.selected === "b.tif" && w.drive.calls.filter((c) => c.kind === "download").length === readBefore,
  "a click only chooses its row: Open is on, the dialog stays and nothing is downloaded", picked);
await chip("group:wild-type"); await chip("group:wild-type");
const kept = await page.evaluate(() => ({ same: window.__row.isConnected, selected: window.__row.getAttribute("aria-selected"),
  open: !document.querySelector("#remote-open").disabled }));
await check(kept.same && kept.selected === "true" && kept.open, "an image chosen stays the same row, chosen, Open on, while it passes the chips", kept);
await chip("damaged-slide");
const gone = await page.evaluate(() => ({ open: !document.querySelector("#remote-open").disabled,
  selected: [...document.querySelectorAll("#remote-list .item")].filter((r) => r.getAttribute("aria-selected") === "true").length }));
await check(!gone.open && gone.selected === 0, "an image chosen that a chip filters out is no longer chosen, Open off", gone);
await chip("damaged-slide"); await chip("group:wild-type");
await chip("damaged-slide");
await check(JSON.stringify(await rows()) === '["a.tif"]', "a chip on lets through only the images carrying its tag", await rows());
await chip("damaged-slide"); await chip("group:sick"); await chip("group:wild-type");
await check(JSON.stringify(await rows()) === '[]', "a colon makes no family: group:sick and group:wild-type on let through only an image carrying both", await rows());
await chip("group:sick");
await check(JSON.stringify(await rows()) === '["a.tif","b.tif"]', "one chip on lets through every image carrying it", await rows());
await chip("damaged-slide");
await check(JSON.stringify(await rows()) === '["a.tif"]', "chips of different tags let through only an image carrying each", await rows());
await chip("group:wild-type");
await check(JSON.stringify(await rows()) === '["a.tif"]' && JSON.stringify(await chips()) === '["[damaged-slide]","group:sick","group:wild-type"]', "a chip clicked again goes off", await chips());
await chip("damaged-slide");
await close();

// req/shell/rendering/outside-text: a file, a tag and a description named with markup show as the text they are, and
// nothing in them runs
const named = 'x&<img src=x onerror="window.__pwned=1">.tif', tagged = "<i>tag</i>", described = "<b>d</b> & 'q'";
const nasty = data.holds(image.bytes(named, 103));
root.indexes([...three, entry(nasty, [tagged], { description: described })]);
await opened();
await orMissed(page.waitForFunction((n) => [...document.querySelectorAll("#remote-list .item .name")].some((e) => e.textContent === n), named, { timeout: STEP }));
const shown = await page.evaluate((n) => {
  const row = [...document.querySelectorAll("#remote-list .item")].find((r) => r.querySelector(".name")?.textContent === n);
  return { desc: row?.querySelector(".desc")?.textContent, tags: [...(row?.querySelectorAll(".tag-chip") ?? [])].map((c) => c.textContent),
    chips: [...document.querySelectorAll("#remote-chips .chip")].map((c) => c.textContent),
    made: document.querySelectorAll("#remote-list img, #remote-list i, #remote-list b, #remote-chips i").length, ran: "__pwned" in window };
}, named);
await check(shown.desc === described && JSON.stringify(shown.tags) === JSON.stringify([tagged]) && shown.chips.includes(tagged) && shown.made === 0 && !shown.ran,
  "a name, a tag and a description holding markup show as their text: no element is made of them and nothing in them runs", shown);
await close();
root.indexes(three);

// two images of one name, in two folders: no row names a folder, the owner's tags telling them apart where the owner gave any
{
  const d1 = data.holds(image.bytes("same.tif", 104)), d7 = data.holds(image.bytes("same.tif", 105));
  root.indexes([...three, entry(d1, ["day-1"], { path: ["Data", "Day 1"] }), entry(d7, ["day-7"], { path: ["Data", "Day 7"] })]);
  await opened();
  await orMissed(page.waitForFunction(() => [...document.querySelectorAll("#remote-list .item .name")].filter((e) => e.textContent === "same.tif").length === 2, null, { timeout: STEP }));
  const said = await page.evaluate(() => [...document.querySelectorAll("#remote-list .item")].map((r) => [r.querySelector(".name")?.textContent, r.querySelector(".desc")?.textContent ?? "", r.querySelector(".tags")?.textContent ?? ""]));
  await check(JSON.stringify(said.filter(([n]) => n === "same.tif").map(([, , t]) => t).sort()) === '["day-1","day-7"]' && said.every(([, d]) => d === ""),
    "two images of one name carry the tags the owner gave them, and none names a folder", said);
  await close();
  root.indexes(three);
}

// one image in two folders, asked for in one: the other, the same name and bytes, is not wanted (req/setup/batch)
{
  const twin = [image.bytes("twin.tif", 106), image.bytes("twin.tif", 106)].map((f) => data.holds(f));
  root.indexes([...three, entry(twin[0], [], { path: ["Data", "Day 1"], requested: true }), entry(twin[1], [], { path: ["Data", "Day 7"] })]);
  await opened();
  await orMissed(page.waitForFunction((id) => document.querySelector(`#remote-list .item[data-id="${id}"]`)?.classList.contains("wanted"), twin[0].id, { timeout: STEP }));
  const wanted = await page.evaluate((ids) => ids.map((id) => document.querySelector(`#remote-list .item[data-id="${id}"]`)?.classList.contains("wanted")), twin.map((f) => f.id));
  await check(wanted.join() === "true,false", "a model asked for one image is not shown as wanted on its identical copy in another folder", wanted);
  await close();
  root.indexes(three);
}

// an image indexed since the dialog last opened is listed on the next open, read by one request for the index file
const d = data.holds(image.bytes("d.tif", 100));
root.indexes([...three, entry(d, ["group:sick"])]);
const from = w.drive.calls.length;
await opened();
await orMissed(page.waitForFunction(() => [...document.querySelectorAll("#remote-list .item .name")].some((n) => n.textContent === "d.tif"), null, { timeout: STEP }));
// the batch request finding the models, and its search, are not reads of the index
const calls = w.drive.calls.slice(from).filter((c) => c.kind !== "batch" && !c.batched).map((c) => c.kind);
await check(JSON.stringify(await rows()) === '["a.tif","b.tif","c.tif","d.tif"]', "each open reads the index afresh: the image indexed since is listed", await rows());
await check(calls.filter((k) => k === "list").length === 0 && calls.filter((k) => k === "download").length === 1, "by one download of the index file, and no listing", calls);
// a chip left on whose tag no image carries any more goes, and filters nothing
await chip("damaged-slide");
await close();
const untagged = [...three, entry(d, ["group:sick"])].map((e) => ({ ...e, tags: e.tags.filter((t) => t !== "damaged-slide") }));
root.indexes(untagged);
await opened();
await orMissed(page.waitForFunction(() => !document.querySelector('#remote-chips .chip[aria-pressed="true"]')
  && ![...document.querySelectorAll("#remote-chips .chip")].some((c) => c.textContent === "damaged-slide"), null, { timeout: STEP }));
const left = { rows: await rows(), chips: await chips(), msg: await page.textContent("#remote-msg") };
await check(JSON.stringify(left.rows) === '["a.tif","b.tif","c.tif","d.tif"]' && !left.msg, "a chip whose tag no image carries any more goes, and every image is listed", left);
root.indexes([...three, entry(d, ["group:sick"])]);
await close();

// req/shell/drive/outcomes: an image listed, then changed in Drive behind the dialog, and opened from it
const listed = async () => { await opened(); await orMissed(page.waitForFunction(() => document.querySelectorAll("#remote-list .item[data-id]").length === 4, null, { timeout: STEP })); };
const pick = (name) => page.click(`#remote-list .item[data-id] >> text="${name}"`);
const said = () => page.evaluate(() => ({ msg: document.querySelector("#remote-msg").textContent, open: document.querySelector("#remote-dlg").open,
  rows: [...document.querySelectorAll("#remote-list .item")].filter((e) => e.checkVisibility()).map((e) => e.querySelector(".name").textContent),
  failed: [...document.querySelectorAll(".net-call.failed")].map((c) => c.textContent) }));
await listed();
await expecting(/404/, () => covering(page, "images.open", "id", "deleted", async () => {
  w.removeFile(d);
  await pick("d.tif"); await page.click("#remote-open"); await idle(page);
}));
const goneSaid = await said();
await check(/d\.tif is no longer in Google Drive/.test(goneSaid.msg) && goneSaid.open && JSON.stringify(goneSaid.rows) === '["a.tif","b.tif","c.tif"]' && !goneSaid.failed.length,
  "an image deleted from Drive since it was listed is said to be gone, and its row leaves the list; Drive answered, so the status bar says no failure", goneSaid);
await close();
// the models' search under way as the network goes: the rows are listed with no model marks
const search = held();
w.drive.hold = (call) => (call.kind === "batch" ? search.hold() : null);
await expecting(/models not listed|ERR_INTERNET_DISCONNECTED|ERR_FAILED|Failed to fetch/, async () => {
  await covering(page, "images.models", "listing", "offline", async () => {
    await pressDrive(unsettled(page));
    await search.asked;
    await page.context().setOffline(true, { cutting: true });
    await idle(page);
  });
  w.drive.hold = () => null; search.release();
}, { maybe: false });
const unmarked = await page.evaluate(() => document.querySelectorAll('#remote-list .item .model[data-state="model"]').length);
await check(unmarked === 0, "the models not found offline, no row says it has one", unmarked);
await device.backOnline(page);
await close();
// the network gone while an image downloads from the list
await listed();
const download = held();
w.drive.hold = (call) => (call.kind === "download" && call.id === a.id ? download.hold() : null);
await expecting(/ERR_INTERNET_DISCONNECTED|ERR_FAILED|Failed to fetch/, async () => {
  await covering(page, "images.open", "id", "offline", async () => {
    await pick("a.tif"); await unsettled(page).click("#remote-open");
    await download.asked;
    await page.context().setOffline(true, { cutting: true });
    await idle(page);
  });
  w.drive.hold = () => null; download.release();
}, { maybe: true });
const unreached = { ...(await said()), image: await page.evaluate(() => window.st.fileName || null), busy: await page.evaluate(() => !document.querySelector("#busy").hidden) };
await check(unreached.open && unreached.image === null && !unreached.busy, "the network gone under a download, no image opens and the dialog is open again", unreached);
await device.backOnline(page);
await close();
// a settings file of before naming a grouping tag: nothing groups by it, the list one flat list by name with no head
root.saysStudy({ group: "group" });
await device.visits("/web/teststudy", { in: page, until: "title" });
await opened();
await orMissed(page.waitForFunction(() => document.querySelectorAll("#remote-list .item[data-id]").length === 4, null, { timeout: STEP }));
const flat = { rows: await rows(), heads: await page.evaluate(() => document.querySelectorAll("#remote-list .group").length) };
await check(JSON.stringify(flat) === '{"rows":["a.tif","b.tif","c.tif","d.tif"],"heads":0}', "a group key of before groups nothing: one flat list by name, no head", flat);
// req/shell/dialogs/focus-returns: opened again, the dialog holds the keyboard, where the first place the browser gives it
// goes as the dialog lists afresh: no tag, so no chip, and the list from before long enough to scroll
await close();
const plain = [a, b, c, d, ...["e", "f", "g"].map((n, i) => data.holds(image.bytes(`${n}.tif`, 110 + i)))].map((f) => entry(f, []));
root.indexes(plain);
await opened();
await orMissed(page.waitForFunction(() => { const l = document.querySelector("#remote-list"); return l.querySelectorAll(".item[data-id]").length === 7 && l.scrollHeight > l.clientHeight; }, null, { timeout: STEP }));
await page.keyboard.press("Escape");
await idle(page);
await opened();
const again = await page.evaluate(() => { const a = document.activeElement; return { inside: document.querySelector("#remote-dlg").contains(a), at: a === document.body ? "body" : a.id || a.localName }; });
await check(again.inside, "Open Image opened a second time holds the keyboard inside it", again);
// req/shell/dialogs/first-focus: once listed, the first image has the keyboard, so arrows and paging move through the list
const first = !!(await orMissed(page.waitForFunction(() => document.activeElement === document.querySelector("#remote-list .item[data-id]"), null, { timeout: STEP })));
await check(first, "Open Image starts with the keyboard on its first image", await page.evaluate(() => document.activeElement.id || document.activeElement.className));
await close();

// a root with no index yet: nothing listed, and the dialog says so
const bare = w.folder("Bare root").public();
w.studies.rootedAt("teststudy", bare.id);
await device.visits("/web/teststudy", { in: page, until: "title" });
await opened();
await orMissed(page.waitForFunction(() => /no image index yet/.test(document.querySelector("#remote-msg").textContent), null, { timeout: STEP }));
await check(await page.evaluate(() => document.querySelectorAll("#remote-list .item").length === 0) && /no image index yet/.test(await page.textContent("#remote-msg")),
  "a study with no index lists nothing and says it has no image index yet", await page.textContent("#remote-msg"));

await browser.close(); server.close();
