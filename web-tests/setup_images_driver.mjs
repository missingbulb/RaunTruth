// Drives req/setup/images-models, req/setup/batch, req/shell/data/hidden-files and req/shell/data/hidden (the list's own part) in headless Chromium on
// TestStudy against the stand-in Google of stand_in_drive.mjs: two data folders and five small drawn images, three with a model, one of them locked.
// One row an image, its model's facts from the folders' summaries, chips, the rail's folders, the selection's actions, and no model's file read to list them.
// Exits 1 on a failed check, 2 when it cannot run.
//   node web-tests/setup_images_driver.mjs ANSWERS STUDIES ROOT
import { createHash } from "node:crypto";
import { standIn } from "./stand_in_drive.mjs";
import { idle } from "./page_until.mjs";
import { image } from "./images.mjs";
import { unsettled } from "./page_acts.mjs";
import { held as answerHeld } from "./held.mjs";
import { CLIPBOARD } from "./engine.mjs";
import { expecting } from "./harness.mjs";

const [answers, studies, rootDir] = process.argv.slice(2);
const { w, root, drive, FILES, writes, EMAIL, open, check, done } = await standIn({ answers, studies, rootDir, gt: false });

const sha = (img) => createHash("sha256").update(img.bytes).digest("hex");
const model = (name, count, marks) => Buffer.from(JSON.stringify({ format: "rauntruth-model/2", study: "teststudy/1", image: { name },
  model: { labels: [{ threshold: 100, count }], marks, checked: false, size: [80, 60] }, history: [], snapshots: {} }));
const A = root.folder("Slides"), B = root.folder("Fields");
const picture = (name, seed) => image.png(name, { width: 80, height: 60, seed });
const pics = { a1: picture("a1.png", 1), a2: picture("a2.png", 2), a3: picture("a3.png", 3), b1: picture("b1.png", 4), b2: picture("b2.png", 5) };
const rec = { a1: A.holds(pics.a1), a2: A.holds(pics.a2), a3: A.holds(pics.a3), b1: B.holds(pics.b1), b2: B.holds(pics.b2) };
const models = { a1: A.holds({ name: "a1_model.json", bytes: model("a1.png", 7, [{ id: "m1", x: 10, y: 20 }, { id: "m2", x: 40, y: 30 }]) }),
  a2: A.holds({ name: "a2_model.json", bytes: model("a2.png", 3, [{ id: "m1", x: 20, y: 15 }]) }),
  b1: B.holds({ name: "b1_model.json", bytes: model("b1.png", 11, []) }) };
// the entry a summary keeps of a model it was made from
const entry = (m, count, dots) => ({ modified: m.modified, measures: { pixels: count }, started: "by hand", made_by: EMAIL, edits: 4, reviewed: null, drawing: { size: [80, 60], dots } });
const summaryOf = (folder, entries) => folder.holds({ name: "RaunTruth-models.json", bytes: Buffer.from(JSON.stringify({ format: "rauntruth-models/1", images: entries })) });
const sumA = summaryOf(A, { [rec.a1.id]: entry(models.a1, 7, [[10, 20], [40, 30]]), [rec.a2.id]: entry(models.a2, 3, [[20, 15]]) });
const sumB = summaryOf(B, { [rec.b1.id]: entry(models.b1, 11, []) });
// files the page itself keeps beside the images, which a study accepting these kinds would otherwise list as images
A.holds({ name: "RaunTruth-images.json", bytes: Buffer.from("{}") });
root.indexes(Object.entries(rec).map(([k, r]) => ({ id: r.id, name: r.name, folder: r.parent, path: [r.parent === A.id ? "Slides" : "Fields"], size: pics[k].bytes.length, sha: sha(pics[k]), modified: r.modified })), { folders: [{ id: A.id, name: "Slides" }, { id: B.id, name: "Fields" }] });
root.saysStudy({ folders: [A.id, B.id], marks: { [sha(pics.a1)]: { locked: { file: models.a1.id, by: EMAIL } } } }).namesSummary(A, sumA).namesSummary(B, sumB);

const study = () => {
  const settings = JSON.parse(FILES.find((f) => f.parent === root.id && f.name === "rauntruth-study.json").bytes.toString());
  const held = FILES.find((f) => f.id === settings.index_file);
  return held ? { ...settings, index: JSON.parse(held.bytes.toString()), tags: JSON.parse(held.bytes.toString()).tags } : settings;
};
const KINDS = { files: { from: ["drive"], accept: ".png,.json,.tiff", empty: "Load an image." } };
const rows = (page) => page.evaluate(() => [...document.querySelectorAll("#images-rows .img-row")].map((r) => ({
  id: r.dataset.id, name: r.querySelector(".name").textContent, folder: r.closest(".folder-rows")?.dataset.id,
  lock: r.querySelector(".lock")?.dataset.state ?? null, edited: r.querySelector(".edited time")?.getAttribute("datetime") ?? null,
  count: r.querySelector(".count")?.textContent ?? null, drawing: r.querySelectorAll(".pic svg.drawing circle").length, pic: !!r.querySelector(".pic img"),
  open: r.querySelector("a.open")?.href ?? null, text: r.textContent.replace(/\s+/g, " ").trim() })));
const names = async (page) => (await rows(page)).map((r) => r.name);
const chips = (page) => page.evaluate(() => [...document.querySelectorAll("#images-chips button")].map((b) => [b.dataset.chip, +b.querySelector(".n").textContent, b.getAttribute("aria-pressed")]));
const listed = (page, n = 5) => page.waitForFunction((n) => document.querySelectorAll("#images-rows .img-row").length === n, n);
const pick = (n) => `#images-rows .img-row:has(.name:text-is("${n}")) .pick`;

// every answer the study file's own read waits for is held until all of them are asked: the two summaries and the index file, past the page's
// first read of the index file, which the page's start needs answered
const indexId = JSON.parse(FILES.find((f) => f.name === "rauntruth-study.json" && f.parent === root.id).bytes).index_file;
const downloads = (id) => drive.calls.filter((c) => c.kind === "download" && c.id === id);
const gate = [];
let indexReads = 0;
let allAsked;
const whenAsked = new Promise((ok) => { allAsked = ok; });
drive.hold = (call) => {
  if (!(call.kind === "download" && ([sumA.id, sumB.id].includes(call.id) || (call.id === indexId && ++indexReads > 1)))) return null;
  const kept = new Promise((ok) => gate.push({ call, ok }));
  if ([sumA.id, sumB.id, indexId].every((id) => gate.some((g) => g.call.id === id))) allAsked(true);
  return kept;
};
const opening = open(true, { setup: true, study: KINDS });
await Promise.race([whenAsked, new Promise((ok) => setTimeout(ok, 10000))]); // bounds a hang: a page that waits on one read never asks for the next, and the check below says so
const held = gate.map((g) => g.call);
await check([sumA.id, sumB.id, indexId].every((id) => held.some((c) => c.id === id)), "the two summaries and the index file are all asked before any is answered: none waited on another's answer", held.map((c) => [c.id === indexId ? "index" : "summary", c.began]));
drive.hold = () => null;
gate.splice(0).forEach((g) => g.ok());
const page = await opening;
await listed(page);
await idle(page);

await check(drive.calls.some((c) => c.fields === "name" && c.id === A.id) && !drive.calls.some((c) => c.fields === "name" && !c.batched), "the folders' names are asked for together, none in a request of its own", drive.calls.filter((c) => c.fields === "name").map((c) => [c.id, !!c.batched]));
// 8: no model's file is read to list the rows; each summary once
await check(!Object.values(models).flatMap((m) => downloads(m.id)).length, "no model's file was requested: counts, last edits and drawings come from the summaries", Object.values(models).flatMap((m) => downloads(m.id)).map((c) => c.id));
await check([sumA, sumB].every((s) => downloads(s.id).length === 1), "each folder's summary was read once", [sumA, sumB].map((s) => downloads(s.id).length));
await page.mouse.wheel(0, 2000);
await idle(page);
await check(!Object.values(models).flatMap((m) => downloads(m.id)).length, "nor after scrolling");

// 1: one row each image, and no file the page keeps is a row or counted
const all = await rows(page);
await check((await names(page)).join() === "a1.png,a2.png,a3.png,b1.png,b2.png", "one row an image, folder by folder: no model, summary or index file is a row", await names(page));
await check(await page.evaluate(() => !document.querySelector("#data-tree, #folder-items, #folder-box, #image-panel, #tags-box, #setup-side")), "the old grid, tree and side boxes are gone");

// 2: what a row holds, anchored at its edges, its optional items inward
const by = Object.fromEntries(all.map((r) => [r.name, r]));
await check(all.every((r) => r.pic), "each row holds its thumbnail", all.map((r) => [r.name, r.pic]));
await check(by["a1.png"].lock === "locked" && by["a2.png"].lock === "unlocked" && by["b1.png"].lock === "unlocked" && !by["a3.png"].lock && !by["b2.png"].lock,
  "the lock state shows on the rows with a model, locked for the owner's lock", all.map((r) => [r.name, r.lock]));
await check(by["a1.png"].edited === models.a1.modified && by["a2.png"].edited === models.a2.modified && by["b1.png"].edited === models.b1.modified,
  "the model's last-edited time is the listing's date of its file", all.map((r) => [r.name, r.edited]));
await check(by["a1.png"].count === "7" && by["a2.png"].count === "3" && by["b1.png"].count === "11", "the count is the study's first measure, from the summary", all.map((r) => [r.name, r.count]));
await check(!by["a3.png"].edited && !by["a3.png"].count && !by["b2.png"].edited && !by["b2.png"].count, "an image with no model has no count and no last-edited", [by["a3.png"], by["b2.png"]]);
await check(by["a1.png"].drawing === 2 && by["a2.png"].drawing === 1 && by["b1.png"].drawing === 0 && by["a3.png"].drawing === 0, "the model is drawn over the thumbnail from the summary's data: a dot a mark", all.map((r) => [r.name, r.drawing]));
const dot = await page.evaluate(() => { const s = document.querySelector('#images-rows .img-row .pic svg.drawing'), c = s.querySelector("circle:nth-of-type(2)"); return [s.getAttribute("viewBox"), c.getAttribute("cx"), c.getAttribute("cy")]; });
await check(dot.join() === "0 0 80 60,40,30", "a drawn dot sits where the model put it, in the image's own extent", dot);
const edges = await page.evaluate(() => [...document.querySelectorAll("#images-rows .img-row")].map((r) => {
  const box = r.getBoundingClientRect(), pic = r.querySelector(".pic").getBoundingClientRect(), open = r.querySelector("a.open").getBoundingClientRect();
  return [Math.round(pic.left - box.left), Math.round(box.right - open.right)];
}));
await check(new Set(edges.map((e) => e[0])).size === 1 && new Set(edges.map((e) => e[1])).size === 1 && edges.every(([l, r]) => l < 80 && r < 40),
  "the thumbnail and Open ↗ sit at the same places on every row, with or without a model", edges);
const link = new URL(by["a1.png"].open);
await check(link.pathname === new URL("teststudy", page.url()).pathname && link.hash.length > 1, "Open ↗ leads to the study page, at an address for the image", by["a1.png"].open);
await check(await page.evaluate(() => { const a = document.querySelector("#images-rows .img-row a.open"); return a.target === "_blank" && /noopener/.test(a.rel) && a.textContent.trim() === "Open ↗"; }), "in a new page");

// 3: a row opened in place, one at a time
const facts = () => page.evaluate(() => {
  const openRows = [...document.querySelectorAll("#images-rows .img-row[aria-expanded=true]")], img = document.querySelector(".facts-image")?.getBoundingClientRect(), mod = document.querySelector(".facts-model")?.getBoundingClientRect();
  const link = document.querySelector(".img-open a.lock-link");
  return { open: openRows.map((r) => r.querySelector(".name").textContent), boxes: document.querySelectorAll(".img-open").length, side: img && mod ? { sameTop: Math.abs(img.top - mod.top) < 6, right: mod.left >= img.right - 1 } : null,
    under: img && mod ? mod.top >= img.bottom - 1 : null, link: link && { text: link.textContent.trim(), href: link.href, target: link.target }, folder: document.querySelector(".img-open [data-fact=folder]")?.textContent,
    buttons: [...document.querySelectorAll("button")].filter((b) => /^(Lock|Unlock)$/.test(b.textContent.trim())).length,
    placed: openRows[0] ? openRows[0].nextElementSibling?.classList.contains("img-open") : null };
});
await page.click('#images-rows .img-row:has(.name:text-is("a2.png")) .name');
let f = await facts();
await check(f.open.join() === "a2.png" && f.boxes === 1 && f.placed && f.folder === "Slides", "clicking a row opens it under itself, with the image's facts", f);
await check(f.side?.sameTop && f.side.right, "at 1400 px the image's facts and the model's sit side by side", f.side);
await check(f.link?.text === "Lock on the study page ↗" && f.link.target === "_blank" && new URL(f.link.href).pathname === link.pathname && f.buttons === 0, "and the model's lock is a link to the study page, with no Lock or Unlock button", f.link);
const shaOf = (id) => JSON.parse(FILES.find((f) => f.parent === root.id && f.name === "RaunTruth-images.json").bytes.toString()).images.find((i) => i.id === id)?.sha;
const n = shaOf(rec.a2.id)?.slice(0, 7);
await check(/^[0-9a-f]{7}$/.test(n) && new URL(f.link.href).hash === `#${n}+model`, "the lock's link is the start of the image's SHA-256 with its model, and no id of the store", f.link.href);
await page.context().grantPermissions(CLIPBOARD);
const copies = await page.evaluate(() => [...document.querySelectorAll(".img-open a.copy-link")].map((a) => ({ text: a.textContent, hash: new URL(a.href).hash })));
await check(copies.length === 2 && copies[0].hash === `#${n}` && copies[1].hash === `#${n}+model` && copies.every((c) => c.text.endsWith(c.hash)),
  "the opened row offers a link to the image and one to the image with its model, each showing its address", copies);
const apart = await page.evaluate(() => { const [a, b] = [...document.querySelectorAll(".img-open a.copy-link")].map((x) => x.getBoundingClientRect()); return { gap: b.left - a.right, below: b.top >= a.bottom }; });
await check(apart.below || apart.gap >= 8, "the two links stand apart, never read as one address", apart);
await page.click(".img-open a.copy-link >> nth=1");
await page.waitForFunction(() => $("#status").textContent === "Link copied.");
await check((await page.evaluate(() => navigator.clipboard.readText())) === new URL(f.link.href).href, "a click copies the link to the clipboard, the status line saying Link copied.");
await page.click('#images-rows .img-row:has(.name:text-is("b1.png")) .name');
f = await facts();
await check(f.open.join() === "b1.png" && f.boxes === 1, "clicking another row closes the first: one is open at a time", f);
// the selection's bar folds in and out above the list scrolled to the row: where a script draws the fold, frame by
// frame (fold_motion.js), Firefox takes the scroll's run of small adjustments for a loop and stops anchoring
const anchoring = (act) => expecting(/Scroll anchoring was disabled/, act, { maybe: true });
await anchoring(() => page.click(pick("b2.png")));
f = await facts();
await check(f.open.join() === "b1.png", "a row's checkbox selects it and opens nothing", f);
await anchoring(() => page.click(pick("b2.png")));
await page.setViewportSize({ width: 600, height: 900 });
f = await facts();
await check(f.under === true, "at 600 px the model's facts go under the image's", f);
await page.setViewportSize({ width: 1400, height: 900 });
await page.click('#images-rows .img-row:has(.name:text-is("b1.png")) .name');
await check((await facts()).boxes === 0, "clicking the open row closes it");

// 4: chips by model state
await check(JSON.stringify((await chips(page)).map((c) => c.slice(0, 2))) === JSON.stringify([["all", 5], ["locked", 1], ["unlocked", 2], ["none", 2]]), "chips All, Locked, Unlocked, No model count 5, 1, 2, 2", await chips(page));
await check((await chips(page)).filter((c) => c[2] === "true").map((c) => c[0]).join() === "all", "All is chosen at first, one at a time");
for (const [chip, want] of [["locked", "a1.png"], ["unlocked", "a2.png,b1.png"], ["none", "a3.png,b2.png"], ["all", "a1.png,a2.png,a3.png,b1.png,b2.png"]]) {
  await page.click(`#images-chips button[data-chip="${chip}"]`);
  await check((await names(page)).join() === want && (await chips(page)).filter((c) => c[2] === "true").map((c) => c[0]).join() === chip, `the ${chip} chip shows ${want}`, await names(page));
}

// 5: the rail's folders, each with its progress
const rail = () => page.evaluate(() => [...document.querySelectorAll("#setup-rail [data-folder]")].map((b) => ({ id: b.dataset.folder, name: b.querySelector(".name").textContent, now: b.querySelector("[role=progressbar]")?.getAttribute("aria-valuenow"),
  max: b.querySelector("[role=progressbar]")?.getAttribute("aria-valuemax"), pressed: b.getAttribute("aria-pressed") })));
const stands = await rail();
await check(stands.map((s) => [s.name, s.now, s.max].join()).join("|") === "Slides,1,3|Fields,0,2", "the rail lists both folders under Images & Models, each with a bar of locked over images", stands);
const nest = await page.evaluate(() => {
  const r = document.querySelector("#setup-rail").getBoundingClientRect(), imgs = document.querySelector('#setup-rail button[data-aspect="images"]').getBoundingClientRect(), lit = document.querySelector('#setup-rail button[data-aspect="literature"]').getBoundingClientRect();
  return [...document.querySelectorAll("#setup-rail [data-folder]")].every((b) => { const x = b.getBoundingClientRect(); return x.left >= r.left && x.right <= r.right && x.left > imgs.left && x.top >= imgs.bottom - 1 && x.bottom <= lit.top + 1; });
});
await check(nest, "nested inside the rail between Images & Models and Literature, indented: no second column");
await page.click(`#setup-rail [data-folder="${B.id}"]`);
await check((await names(page)).join() === "b1.png,b2.png" && (await rail()).filter((s) => s.pressed === "true").map((s) => s.name).join() === "Fields", "choosing a folder lists its images", await names(page));
await check(JSON.stringify((await chips(page)).map((c) => c[1])) === "[2,0,1,1]", "and the chips count what is listed", await chips(page));
await page.click('#setup-rail button[data-aspect="images"]');
await check((await names(page)).length === 5 && !(await rail()).some((s) => s.pressed === "true"), "choosing Images & Models lists every folder's");

// 6: the list's settings sit with it
const set = await page.evaluate(() => ["#study-group", "#study-hide-add", "#study-hide-go"].map((s) => !!document.querySelector(s)?.closest('[data-panel="images"]')));
await check(set.every(Boolean), "Group Load by and Hide images tagged sit in the panel", set);
await page.selectOption("#study-group", { index: 0 });
await page.fill("#study-hide-add", "scratch");
await page.click("#study-hide-go");
await idle(page);
await check((study().hide || []).join() === "scratch" && /^Saved the hide rule/.test(await page.textContent("#status")), "a hide rule is written to the study file", study().hide);
await page.click("#study-hide-list .untag");
await idle(page);
await check((study().hide || []).length === 0, "and taken off again");

// 7: the selection and its actions
await check(await page.evaluate(() => document.querySelectorAll("#images-rows .img-row .pick").length === 5 && document.querySelector("#batch-bar").hidden), "each row has a checkbox, and with none selected there is no bar of actions");
await page.click(pick("a1.png"));
await check(await page.evaluate(() => [...document.querySelectorAll("#batch-bar button")].filter((b) => b.checkVisibility()).map((b) => b.textContent.trim()).join()) === "Hide,Request a model", "a selection offers Hide and Request a model, no Tag…");
await check(await page.evaluate(() => document.querySelector("#batch-request").disabled), "Request a model is off for a locked model");
await page.click(pick("a1.png"));
await page.click("#batch-all");
await check((await page.textContent("#batch-for")).startsWith("5 of 5 selected"), "Select all selects every row listed", await page.textContent("#batch-for"));
await page.click("#batch-all");
await page.click(pick("a3.png")); await page.click(pick("b2.png"));
await check(!(await page.evaluate(() => document.querySelector("#batch-request").disabled)), "Request a model is on for images with no locked model");
const before = writes.length;
await page.click("#batch-request");
await idle(page);
const asked = writes.slice(before);
const entries = Object.fromEntries((study().index?.images || []).map((i) => [i.name, i]));
await check(asked.filter(([k, n]) => k === "replace" && n === "RaunTruth-images.json").length === 1 && entries["a3.png"]?.requested === true && entries["b2.png"]?.requested === true && !entries["a1.png"]?.requested,
  "Request a model writes requested: true on each selected image's index entry, in one write", { asked, entries });
await check(!writes.some(([, n]) => /\.needs_gt$/.test(n)), "and creates no marker file", writes);
const kept = (await page.evaluate(() => document.querySelector("#batch-for").textContent));
await check(/^0 of 5 selected/.test(kept), "the selection is let go once it is written", kept);
// the index rebuilt by another change keeps what an entry carries beside what it computes
await page.click(pick("a2.png"));
await page.click("#batch-hide");
await idle(page);
const hid = study(), hidEntries = Object.fromEntries((hid.index?.images || []).map((i) => [i.name, i]));
await check(hidEntries["a3.png"]?.requested === true && hidEntries["b2.png"]?.requested === true, "an entry's request survives the index being rebuilt by another change", hidEntries);
await check((hid.hide || []).includes("hidden") && (hid.tags?.images?.[rec.a2.id]?.tags || []).includes("hidden") && /^Hid 1 image from the study\./.test(await page.textContent("#status")), "Hide tags the selected image hidden and makes hidden a tag that hides", { hide: hid.hide, tags: hid.tags });

// 9: names a folder holds twice (req/setup/images-models/repeated-names): two images named r_4 and three named u_7, one of another kind, in Slides, none in Fields
const twinned = [A.holds(picture("r_4.png", 6)), A.holds(picture("r_4.png", 7)), ...[8, 9].map((seed) => A.holds(picture("u_7.png", seed))), A.holds(picture("u_7.tiff", 10))];
const SAYS = "Another image in this folder has this name. Rename one in Drive so each can have its own model.";
const banners = () => page.evaluate(() => [...document.querySelectorAll("#images-rows .repeat-banner")].map((b) => ({ text: b.firstElementChild?.textContent ?? "", folder: b.closest(".folder-rows").dataset.id,
  link: b.querySelector("a") && { text: b.querySelector("a").textContent.trim(), href: b.querySelector("a").href, target: b.querySelector("a").target }, below: b.compareDocumentPosition(b.closest(".folder-rows").querySelector(".rows")) & Node.DOCUMENT_POSITION_FOLLOWING })));
const marks = () => page.evaluate(() => ({ rows: [...document.querySelectorAll("#images-rows .img-row")].filter((r) => r.querySelector(".repeat-mark")).map((r) => r.dataset.id),
  help: [...document.querySelectorAll("#images-rows .repeat-mark, #rail-folders .repeat-mark")].map((m) => m.dataset.help), titled: document.querySelectorAll(".repeat-mark[title]").length,
  rail: [...document.querySelectorAll("#rail-folders [data-folder]")].filter((b) => b.querySelector(".repeat-mark")).map((b) => b.dataset.folder) }));
await page.reload(); // visits again on purpose (a reload is the subject): a folder changed in Drive is listed again by the next visit
await listed(page, 10);
await idle(page);
let said = await banners();
await check(said.map((b) => b.text).sort().join("|") === "Slides: 2 images share the name r_4. Rename them in Drive so each can have its own model.|Slides: 3 images share the name u_7. Rename them in Drive so each can have its own model.",
  "a banner for each name the folder holds twice or more, saying how many share it", said);
await check(said.every((b) => b.folder === A.id && b.below && b.link?.text === "Open the folder in Drive ↗" && b.link.target === "_blank" && b.link.href.includes(A.id)),
  "above Slides' rows, with a link that opens the folder in Drive in a new page", said);
let seen = await marks();
await check(seen.rows.length === 5 && twinned.every((t) => seen.rows.includes(t.id)) && !seen.rows.some((id) => [rec.a1, rec.a2, rec.a3, rec.b1, rec.b2].some((r) => r.id === id)),
  "a ⚠ on each repeated row and on no other, in Slides or in Fields", seen);
await check(seen.rail.join() === A.id, "and on Slides in the rail, not on Fields", seen.rail);
const railBox = await page.evaluate(() => { const box = (e) => { const r = e.getBoundingClientRect(); return { top: r.top, bottom: r.bottom, height: r.height }; };
  const [marked, plain] = [true, false].map((has) => [...document.querySelectorAll("#rail-folders [data-folder]")].find((b) => !!b.querySelector(".repeat-mark") === has));
  return { name: box(marked.querySelector(".name")), mark: box(marked.querySelector(".repeat-mark")), marked: box(marked), plain: box(plain) }; });
await check(railBox.mark.top < railBox.name.bottom && railBox.mark.bottom > railBox.name.top && Math.abs(railBox.marked.height - railBox.plain.height) < 1,
  "the rail's ⚠ sits beside the folder's name, its entry no taller than one without", railBox);
await check(seen.help.length === 6 && seen.help.every((h) => h === SAYS) && seen.titled === 0, "each ⚠ explains itself in the page's own help box, with no title attribute", seen);
await check(!(await page.evaluate((id) => !!document.querySelector(`#images-rows section[data-id="${id}"] .repeat-banner, #images-rows section[data-id="${id}"] .repeat-mark`), B.id)), "Fields' rows carry no banner and no mark");

w.renameFile(twinned[1], "r_4_other.png");
w.renameFile(twinned[2], "u_7_other.png");
await page.reload(); // visits again on purpose (a reload is the subject): a name changed in Drive is listed again by the next visit
await listed(page, 10);
await idle(page);
said = await banners();
await check(said.map((b) => b.text).join() === "Slides: 2 images share the name u_7. Rename them in Drive so each can have its own model.", "once one name is unique the banner of it goes and the other counts what is left", said);
w.renameFile(twinned[3], "u_7_third.png");
await page.reload(); // visits again on purpose (a reload is the subject): a name changed in Drive is listed again by the next visit
await listed(page, 10);
await idle(page);
seen = await marks();
await check(!(await banners()).length && !seen.rows.length && !seen.rail.length, "once every name is unique the banners and the marks are gone", { seen, banners: await banners() });

// 10: an image the index does not hold yet has no address, so no Open ↗, lock link or copy links, until the index holds it (req/setup/image)
const unwritten = [];
B.holds(picture("new.png", 11));
drive.hold = (call) => (call.kind === "write" ? new Promise((ok) => unwritten.push(ok)) : null);
const fresh = await open(true, { setup: true, study: KINDS });
await listed(fresh, 11);
const linked = () => fresh.evaluate(() => Object.fromEntries([...document.querySelectorAll("#images-rows .img-row")].map((r) => [r.querySelector(".name").textContent, !!r.querySelector("a.open")])));
let has = await linked();
await check(has["new.png"] === false && Object.entries(has).filter(([k]) => k !== "new.png").every(([, v]) => v), "an image the index does not hold has no Open ↗ and the ones it holds keep theirs", has);
await unsettled(fresh).click('#images-rows .img-row:has(.name:text-is("new.png")) .name');
const bare = await fresh.evaluate(() => ({ lock: document.querySelectorAll(".img-open a.lock-link").length, copy: document.querySelectorAll(".img-open a.copy-link").length, box: document.querySelectorAll(".img-open").length }));
await check(bare.box === 1 && bare.lock === 0 && bare.copy === 0, "opened, its row offers no lock link and no copy links", bare);
drive.hold = () => null;
unwritten.splice(0).forEach((ok) => ok());
await fresh.waitForFunction(() => !!document.querySelector('#images-rows .img-row[data-id] a.open[href*="#"]') && [...document.querySelectorAll("#images-rows .img-row")].every((r) => !!r.querySelector("a.open")));
await idle(fresh);
const given = await fresh.evaluate(() => {
  const r = [...document.querySelectorAll("#images-rows .img-row")].find((x) => x.querySelector(".name").textContent === "new.png");
  return { open: new URL(r.querySelector("a.open").href).hash, lock: document.querySelector(".img-open a.lock-link") && new URL(document.querySelector(".img-open a.lock-link").href).hash,
    copies: [...document.querySelectorAll(".img-open a.copy-link")].map((a) => ({ hash: new URL(a.href).hash, same: a.textContent === new URL(a.href).pathname + new URL(a.href).hash })), opened: r.getAttribute("aria-expanded") };
});
const nNew = given.open.slice(1);
await check(nNew === shaOf(FILES.find((f) => f.name === "new.png").id)?.slice(0, 7) && given.lock === null && given.copies.map((c) => c.hash).join() === `#${nNew}` && given.copies.every((c) => c.same) && given.opened === "true",
  "once the index is written the row has its address: Open ↗ and the copy link appear, no lock link nor link with its model as it has none, the copy link's text the address it copies", given);

// a clipboard that refuses is told on the status line as an error: where the engine refuses a write with its permission
// taken away (Firefox and WebKit let a click write whatever is granted)
if (CLIPBOARD.includes("clipboard-write")) {
  await fresh.context().clearPermissions();
  await fresh.click(".img-open a.copy-link >> nth=0");
  await fresh.waitForFunction(() => $("#status").textContent === "Could not copy the link." && $("#status").classList.contains("err"));
  await check(true, "a clipboard that refuses is told as an error on the status line: Could not copy the link.");
}

// what is being typed in the row opened stays through the index write an edit just before it set off
const tagged = answerHeld();
drive.hold = (call) => (call.kind === "write" ? tagged.hold() : null);
await fresh.fill(".img-open .tags-add", "acme-kept");
await unsettled(fresh).click(".img-open .tags-add-go");
await tagged.asked;
await unsettled(fresh).type(".img-open .desc", "half a sentence");
drive.hold = () => null; tagged.release();
await idle(fresh);
const typed = await fresh.evaluate(() => ({ text: document.querySelector(".img-open .desc")?.value, focused: document.activeElement === document.querySelector(".img-open .desc") }));
const stored = JSON.parse(FILES.find((f) => f.parent === root.id && f.name === "RaunTruth-images.json").bytes.toString()).tags.images[FILES.find((f) => f.name === "new.png").id];
await check(typed.text === "half a sentence" && typed.focused && stored.tags.includes("acme-kept") && !("description" in stored),
  "a description being typed stays as typed, unsaved, while the tag added before it is written: the rows already indexed are not drawn again", { typed, stored });

// a link pressed while a description is still being typed opens, and leaving the field saves the description
const [tab] = await Promise.all([fresh.context().waitForEvent("page"), fresh.click("#images-rows .img-row[aria-expanded=true] a.open")]);
await idle(fresh);
const described = JSON.parse(FILES.find((f) => f.parent === root.id && f.name === "RaunTruth-images.json").bytes.toString()).tags.images[FILES.find((f) => f.name === "new.png").id];
await check(!!tab && described.description === "half a sentence" && await fresh.evaluate(() => document.querySelector(".img-open .desc")?.value) === "half a sentence",
  "pressing the row's Open ↗ with a description still being typed opens the study page, the description saved by leaving the field and still shown", described);
await tab.close();

// 11: what another device saved since the page loaded survives the page's own saves (req/shell/study/one-file): a tag added
// here writes that tag, never the page's copy of the rest, and the index rebuilt by a change of the list's settings takes each
// image's tags and description from the study file as it is then
await idle(fresh);
root.annotatedElsewhere(rec.b2, { tags: ["elsewhere"], description: "said in another tab" });
await fresh.click('#images-rows .img-row:has(.name:text-is("a3.png")) .name');
await fresh.fill(".img-open .tags-add", "acme-here");
await fresh.click(".img-open .tags-add-go");
await idle(fresh);
const kept11 = (id) => { const s = study(); return { own: s.tags?.images?.[id] ?? {}, entry: s.index?.images?.find((i) => i.id === id) ?? {} }; };
let b2 = kept11(rec.b2.id), a3 = kept11(rec.a3.id);
await check((b2.own.tags || []).includes("elsewhere") && b2.own.description === "said in another tab" && (b2.entry.tags || []).includes("elsewhere") && b2.entry.description === "said in another tab",
  "a tag saved here keeps the tag and description another device saved since the page loaded, in the tags and the index", b2);
await check((a3.own.tags || []).includes("acme-here") && (a3.entry.tags || []).includes("acme-here"), "and the tag saved here is written too", a3);
root.annotatedElsewhere(rec.b1, { description: "said later" });
await fresh.fill("#study-hide-add", "scratch");
await fresh.click("#study-hide-go");
await idle(fresh);
const b1 = kept11(rec.b1.id);
b2 = kept11(rec.b2.id);
await check(b1.own.description === "said later" && b1.entry.description === "said later" && (b2.entry.tags || []).includes("elsewhere") && (study().hide || []).includes("scratch"),
  "the index rebuilt by a hide rule keeps the description another device saved since, and what it saved before", { b1, b2 });
await done(0);
