// Drives the Open Image dialog (web/) in headless Chromium on TestStudy against the Drive fake: a root whose index holds three
// images with tags. Checks req/shell/drive/dialog and req/shell/load/study-images: no link to paste and no folder rows; with no
// grouping tag one flat list by name; the tags as chips that filter it; grouped by a tag, heads with no folder icon; each open
// reads the index file afresh, one request, so an image indexed since shows; a root with no index lists nothing and says so.
// Each row as a card: tags before the name, the kept mark beside the size, one model icon (locked or not) whose tooltip names
// the model's last editor, a row whose ground truth is wanted shining with a Wanted strip, no word of what a file holds,
// its text not selectable; the models found by one batch request per open.
// Exits 1 on a failed check, 2 when it cannot run.
//   node web-tests/image_dialog_driver.mjs
import { pressDrive } from "./drive_open.mjs";
import { pw, launch, check } from "./harness.mjs";
import { serveSite } from "./site_server.mjs";
import { world } from "./world.mjs";
import { image } from "./images.mjs";
import { idle, orMissed } from "./page_until.mjs";
import { createHash } from "node:crypto";

const { origin, server } = await serveSite({ "/web/worker.js": "" });
const browser = await launch(pw), w = world(browser, origin);
w.site.withoutGoogleClient();
const root = w.folder("Study root").public(), data = root.folder("Data").public();
w.studies.rootedAt("teststudy", root.id);
const shaOf = (f) => createHash("sha256").update(f.bytes).digest("hex");
const entry = (f, tags, more = {}) => ({ id: f.id, name: f.name, folder: data.id, path: ["Data"], size: f.bytes.length, sha: shaOf(f), modified: null, tags, ...more });
// a: a model Dana last edited; b: a model its owner locked; c: ground truth wanted, no model
const a = await data.holdsWithModel(image.bytes("a.tif", 100), {}, { editedBy: "Dana R." }), b = await data.holdsWithModel(image.bytes("b.tif", 101), {});
const c = data.holds(image.bytes("c.tif", 102));
const three = [entry(c, ["folder:Data", "group:sick"], { requested: true }), entry(a, ["folder:Data", "group:wild-type", "damaged-slide"]), entry(b, ["folder:Data", "group:wild-type"])];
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
await orMissed(page.waitForFunction(() => document.querySelectorAll("#remote-list .item .model[data-state]").length === 2, null, { timeout: 10000 }));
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
await check(JSON.stringify(await chips()) === '["damaged-slide","group:sick","group:wild-type"]', "a chip for each tag the images carry, folder's apart", await chips());
// a chip filters the listing in place (req/shell/kept-lists): the chip clicked keeps the focus, an image chosen stays chosen
// while it passes, and goes once it does not
await page.evaluate(() => { window.__chip = [...document.querySelectorAll("#remote-chips .chip")].find((c) => c.textContent === "group:wild-type"); });
await chip("group:wild-type");
const focus = await page.evaluate(() => ({ same: document.activeElement === window.__chip, on: window.__chip.getAttribute("aria-pressed"),
  active: document.activeElement?.outerHTML.slice(0, 80) }));
await check(focus.same && focus.on === "true", "the chip clicked is the same chip, on and focused", focus);
await page.evaluate(() => { window.__row = [...document.querySelectorAll("#remote-list .item")].find((r) => r.querySelector(".name").textContent === "b.tif"); });
await page.click('#remote-list .item[data-id] >> text="b.tif"');
await chip("group:sick"); await chip("group:sick");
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
await check(JSON.stringify(await rows()) === '["a.tif","b.tif","c.tif"]', "two values of one tag let through an image carrying either", await rows());
await chip("damaged-slide");
await check(JSON.stringify(await rows()) === '["a.tif"]', "chips of different tags let through only an image carrying each", await rows());
await chip("group:sick"); await chip("group:wild-type");
await check(JSON.stringify(await rows()) === '["a.tif"]' && JSON.stringify(await chips()) === '["[damaged-slide]","group:sick","group:wild-type"]', "a chip clicked again goes off", await chips());
await chip("damaged-slide");
await close();

// an image indexed since the dialog last opened is listed on the next open, read by one request for the index file
const d = data.holds(image.bytes("d.tif", 100));
root.indexes([...three, entry(d, ["folder:Data", "group:sick"])]);
const from = w.drive.calls.length;
await opened();
await orMissed(page.waitForFunction(() => [...document.querySelectorAll("#remote-list .item .name")].some((n) => n.textContent === "d.tif"), null, { timeout: 10000 }));
// the batch request finding the models, and its search, are not reads of the index
const calls = w.drive.calls.slice(from).filter((c) => c.kind !== "batch" && !c.batched).map((c) => c.kind);
await check(JSON.stringify(await rows()) === '["a.tif","b.tif","c.tif","d.tif"]', "each open reads the index afresh: the image indexed since is listed", await rows());
await check(calls.filter((k) => k === "list").length === 0 && calls.filter((k) => k === "download").length === 1, "by one download of the index file, and no listing", calls);
// a chip left on whose tag no image carries any more goes, and filters nothing
await chip("damaged-slide");
await close();
const untagged = [...three, entry(d, ["folder:Data", "group:sick"])].map((e) => ({ ...e, tags: e.tags.filter((t) => t !== "damaged-slide") }));
root.indexes(untagged);
await opened();
await orMissed(page.waitForFunction(() => !document.querySelector('#remote-chips .chip[aria-pressed="true"]')
  && ![...document.querySelectorAll("#remote-chips .chip")].some((c) => c.textContent === "damaged-slide"), null, { timeout: 10000 }));
const left = { rows: await rows(), chips: await chips(), msg: await page.textContent("#remote-msg") };
await check(JSON.stringify(left.rows) === '["a.tif","b.tif","c.tif","d.tif"]' && !left.msg, "a chip whose tag no image carries any more goes, and every image is listed", left);
root.indexes([...three, entry(d, ["folder:Data", "group:sick"])]);
await close();

// grouped by a multi-value tag: a head per value, with no folder icon; the settings file naming the tag read as the page opens
root.saysStudy({ group: "group" });
await device.visits("/web/teststudy", { in: page, until: "title" });
await opened();
await orMissed(page.waitForFunction(() => document.querySelectorAll("#remote-list .group").length === 2, null, { timeout: 10000 }));
const heads = await page.evaluate(() => [...document.querySelectorAll("#remote-list .group")].map((g) => ({ name: g.querySelector(".group-name").textContent, folder: !!g.querySelector(".folder-icon") })));
await check(JSON.stringify(heads) === '[{"name":"group: sick","folder":false},{"name":"group: wild-type","folder":false}]', "grouped by a tag, a head per value and no folder icon", heads);
await chip("group:sick");
const sick = await page.evaluate(() => [...document.querySelectorAll("#remote-list .group")].filter((g) => !g.hidden)
  .map((g) => g.querySelector(".group-name").textContent + " " + g.querySelector(".group-count").textContent));
await check(JSON.stringify(sick) === '["group: sick (2)"]', "a chip emptying a group hides its head, and the other's count is of the images passing", sick);
await chip("group:sick");
await close();

// a root with no index yet: nothing listed, and the dialog says so
const bare = w.folder("Bare root").public();
w.studies.rootedAt("teststudy", bare.id);
await device.visits("/web/teststudy", { in: page, until: "title" });
await opened();
await orMissed(page.waitForFunction(() => /no image index yet/.test(document.querySelector("#remote-msg").textContent), null, { timeout: 10000 }));
await check(await page.evaluate(() => document.querySelectorAll("#remote-list .item").length === 0) && /no image index yet/.test(await page.textContent("#remote-msg")),
  "a study with no index lists nothing and says it has no image index yet", await page.textContent("#remote-msg"));

await browser.close(); server.close();
