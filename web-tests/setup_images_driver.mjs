// How it works: the gap between a tag and its count is measured on the text itself, a Range over the tag's last letter
// and the count's first digit, and Wanted against its strip the same way; Show in Drive's new page is kept from opening by a capturing click listener, and Open on
// the study page's tab is followed, its study page answered blank by a route, the tab's opening being the case; the
// clipboard's permission is granted and taken back mid-visit, for a copy and for a copy refused. The rest arranges, acts
// and reads through the world.
// Drives req/setup/images-models, req/setup/batch, req/shell/data/hidden-files and req/shell/data/hidden (the list's own part) in headless Chromium on
// TestStudy against the stand-in Google of stand_in_drive.mjs: two data folders, the second shared to view only, and five small drawn images, three with a
// model, one of them locked. One card an image with its model's facts from the folders' summaries and its two icon links, the detail pane of the selection,
// chips, the rail's folders, the view as members see it, the selection's actions, and no model's file read to list them.
// Exits 1 on a failed check, 2 when it cannot run.
//   node web-tests/setup_images_driver.mjs ANSWERS STUDIES ROOT
import { standIn, idle, image, unsettled, held as answerHeld, card, pickOf, head, listed, openDetail, addInDetail, tagRow, flipKind, look, act, orMissed } from "./world.mjs";
import { createHash } from "node:crypto";
import { CLIPBOARD } from "./engine.mjs";

const [answers, studies, rootDir] = process.argv.slice(2);
const { w, root, EMAIL, open, visitedAgain, deviceOf, check, done } = await standIn({ answers, studies, rootDir, gt: false });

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
const entry = (m, count, dots) => ({ modified: m.modified, measures: { pixels: count }, started: "by hand", made_by: EMAIL, saved_by: EMAIL, edits: 4, reviewed: null, final: null, progress: null, drawing: { size: [80, 60], dots } });
const summaryOf = (folder, entries) => folder.holds({ name: "RaunTruth-models.json", bytes: Buffer.from(JSON.stringify({ format: "rauntruth-models/1", images: entries })) });
const sumA = summaryOf(A, { [rec.a1.id]: entry(models.a1, 7, [[10, 20], [40, 30]]), [rec.a2.id]: entry(models.a2, 3, [[20, 15]]) });
const sumB = summaryOf(B, { [rec.b1.id]: entry(models.b1, 11, []) });
// files the page itself keeps beside the images, which a study accepting these kinds would otherwise list as images
A.holds({ name: "RaunTruth-images.json", bytes: Buffer.from("{}") });
root.indexes(Object.entries(rec).map(([k, r]) => ({ id: r.id, name: r.name, folder: r.parent, path: [r.parent === A.id ? "Slides" : "Fields"], size: pics[k].bytes.length, sha: sha(pics[k]), modified: r.modified })), { folders: [{ id: A.id, name: "Slides" }, { id: B.id, name: "Fields" }] });
root.saysStudy({ folders: [A.id, B.id], marks: { [sha(pics.a1)]: { locked: { file: models.a1.id, by: EMAIL } } } }).namesSummary(A, sumA).namesSummary(B, sumB);
// Fields is shared with the owner to view only
B.writableOnlyBy("lab@acme.example");

const study = () => {
  const settings = JSON.parse(w.driveFiles().find((f) => f.parent === root.id && f.name === "rauntruth-study.json").bytes.toString());
  const held = w.driveFiles().find((f) => f.id === settings.index_file);
  return held ? { ...settings, index: JSON.parse(held.bytes.toString()), tags: JSON.parse(held.bytes.toString()).tags } : settings;
};
const KINDS = { files: { from: ["drive"], accept: ".png,.json,.tiff", empty: "Load an image." } };
const rows = (page) => look(page, () => [...document.querySelectorAll("#images-rows .img-row")].map((r) => ({
  id: r.dataset.id, name: r.querySelector(".label .name").textContent, folder: r.dataset.folder,
  lock: r.querySelector(".model")?.dataset.state ?? null, edited: r.querySelector("time.edited")?.getAttribute("datetime") ?? null,
  count: r.querySelector(".count")?.textContent ?? null, drawing: r.querySelectorAll(".pic svg.drawing circle").length, pic: !!r.querySelector(".pic img"),
  open: r.querySelector("a.open-page")?.href ?? null, store: r.querySelector("a.in-store")?.href ?? null, text: r.textContent.replace(/\s+/g, " ").trim() })));
const names = async (page) => (await rows(page)).map((r) => r.name);
const chips = (page) => look(page, () => [...document.querySelectorAll("#images-chips button")].map((b) => [b.dataset.chip, +b.querySelector(".n").textContent, b.getAttribute("aria-pressed")]));
const listedN = (page, n = 5) => page.waitForFunction((n) => document.querySelectorAll("#images-rows .img-row").length === n, n);
// an image's address in Drive, as the store's sharing link gives it
const remote = (id) => `https://drive.google.com/file/d/${id}/view?usp=sharing`;

// the two summaries are held until both are asked: neither waits on the other's answer
const downloads = (id) => w.driveCalls().filter((c) => c.kind === "download" && c.id === id);
const gate = [];
let allAsked;
const whenAsked = new Promise((ok) => { allAsked = ok; });
w.driveHolds((call) => {
  if (!(call.kind === "download" && [sumA.id, sumB.id].includes(call.id))) return null;
  const kept = new Promise((ok) => gate.push({ call, ok }));
  if ([sumA.id, sumB.id].every((id) => gate.some((g) => g.call.id === id))) allAsked(true);
  return kept;
});
const opening = open(true, { setup: true, study: KINDS });
await Promise.race([whenAsked, new Promise((ok) => setTimeout(ok, 10000))]); // bounds a hang: a page that waits on one read never asks for the next, and the check below says so
const held = gate.map((g) => g.call);
await check([sumA.id, sumB.id].every((id) => held.some((c) => c.id === id)), "the two summaries are both asked before either is answered: neither waited on the other's answer", held.map((c) => [c.id, c.began]));
w.driveHolds(null);
gate.splice(0).forEach((g) => g.ok());
const page = await opening;
// Esc in the list lets the selection go
const clearSelection = async () => { await page.focus("#images-rows .img-row"); await page.keyboard.press("Escape"); };
await listedN(page);
await idle(page);

await check(w.driveCalls().some((c) => c.fields === "name" && c.id === A.id) && !w.driveCalls().some((c) => c.fields === "name" && !c.batched), "the folders' names are asked for together, none in a request of its own", w.driveCalls().filter((c) => c.fields === "name").map((c) => [c.id, !!c.batched]));
// 8: no model's file is read to list the rows; each summary once
await check(!Object.values(models).flatMap((m) => downloads(m.id)).length, "no model's file was requested: counts, last edits and drawings come from the summaries", Object.values(models).flatMap((m) => downloads(m.id)).map((c) => c.id));
await check([sumA, sumB].every((s) => downloads(s.id).length === 1), "each folder's summary was read once", [sumA, sumB].map((s) => downloads(s.id).length));
await page.mouse.wheel(0, 2000);
await idle(page);
await check(!Object.values(models).flatMap((m) => downloads(m.id)).length, "nor after scrolling");

// 1: one row each image, and no file the page keeps is a row or counted
const all = await rows(page);
await check((await names(page)).join() === "a1.png,a2.png,a3.png,b1.png,b2.png", "one row an image, folder by folder: no model, summary or index file is a row", await names(page));
await check(await look(page, () => !document.querySelector("#data-tree, #folder-items, #folder-box, #image-panel, #tags-box, #setup-side")), "the old grid, tree and side boxes are gone");

// 2: what a card holds, anchored at its edges, its optional items inward
const by = Object.fromEntries(all.map((r) => [r.name, r]));
await check(all.every((r) => r.pic), "each card holds its thumbnail", all.map((r) => [r.name, r.pic]));
await check(by["a1.png"].lock === "locked" && by["a2.png"].lock === "model" && by["b1.png"].lock === "model" && !by["a3.png"].lock && !by["b2.png"].lock,
  "the model's icon shows on the cards with a model, locked for the owner's lock", all.map((r) => [r.name, r.lock]));
await check(by["a1.png"].edited === models.a1.modified && by["a2.png"].edited === models.a2.modified && by["b1.png"].edited === models.b1.modified,
  "the model's last-edited time is the listing's date of its file", all.map((r) => [r.name, r.edited]));
await check(by["a1.png"].count === "7" && by["a2.png"].count === "3" && by["b1.png"].count === "11", "the count is the study's first measure, from the summary", all.map((r) => [r.name, r.count]));
await check(!by["a3.png"].edited && !by["a3.png"].count && !by["b2.png"].edited && !by["b2.png"].count, "an image with no model has no count and no last-edited", [by["a3.png"], by["b2.png"]]);
await check(by["a1.png"].drawing === 2 && by["a2.png"].drawing === 1 && by["b1.png"].drawing === 0 && by["a3.png"].drawing === 0, "the model is drawn over the thumbnail from the summary's data: a dot a mark", all.map((r) => [r.name, r.drawing]));
const dot = await look(page, () => { const s = document.querySelector('#images-rows .img-row .pic svg.drawing'), c = s.querySelector("circle:nth-of-type(2)"); return [s.getAttribute("viewBox"), c.getAttribute("cx"), c.getAttribute("cy")]; });
await check(dot.join() === "0 0 80 60,40,30", "a drawn dot sits where the model put it, in the image's own extent", dot);
const edges = await look(page, () => [...document.querySelectorAll("#images-rows .img-row")].map((r) => {
  const box = r.getBoundingClientRect(), pic = r.querySelector(".pic").getBoundingClientRect(), store = r.querySelector("a.in-store").getBoundingClientRect();
  return [Math.round(pic.left - box.left), Math.round(box.right - store.right)];
}));
await check(new Set(edges.map((e) => e[0])).size === 1 && new Set(edges.map((e) => e[1])).size === 1 && edges.every(([l, r]) => l < 80 && r < 40),
  "the thumbnail and Show in Drive sit at the same places on every card, with or without a model", edges);
const link = new URL(by["a1.png"].open);
await check(link.pathname === new URL("teststudy", page.url()).pathname && link.hash.length > 1, "Open on the study page leads to the study page, at an address for the image", by["a1.png"].open);
const icons = await look(page, () => [...document.querySelector("#images-rows .img-row").querySelectorAll("a.open-page, a.in-store")]
  .map((a) => ({ label: a.getAttribute("aria-label"), help: a.dataset.help, target: a.target, rel: a.rel, words: a.textContent.trim() })));
await check(icons.length === 2 && icons[0].label === "Open on the study page" && icons[1].label === "Show in Drive" && icons.every((a) => a.help === a.label && a.target === "_blank" && /noopener/.test(a.rel) && !a.words),
  "the card's two icon links, Open on the study page and Show in Drive, each named and explained, open a new page", icons);
await check(by["a1.png"].store === remote(rec.a1.id), "Show in Drive is the image's own address in Drive", by["a1.png"].store);
// a press of Show in Drive asks the store for nothing: the new page it would open is kept from opening
const callsBefore = w.driveCalls().length;
await look(page, () => addEventListener("click", (e) => { if (e.target.closest?.("a.in-store")) e.preventDefault(); }, { capture: true, once: true }));
await page.click(`${card("a1.png")} a.in-store`);
await idle(page);
await check(w.driveCalls().length === callsBefore, "pressing Show in Drive makes no call to Drive", w.driveCalls().slice(callsBefore));

// 3: the image selected shows in the detail pane, nothing opened in the list
const facts = () => look(page, () => {
  const d = document.querySelector("#detail-pane .detail.one"), link = d?.querySelector("a.lock-link");
  return { name: d?.querySelector(".detail-name").textContent ?? null, folder: d?.querySelector("[data-fact=folder]")?.textContent, size: d?.querySelector("[data-fact=size]")?.textContent,
    state: d?.querySelector("[data-fact=state]")?.textContent, link: link && { text: link.textContent.trim(), href: link.href, target: link.target },
    buttons: [...document.querySelectorAll("button")].filter((b) => /^(Lock|Unlock)$/.test(b.textContent.trim())).length, opened: document.querySelectorAll(".img-open, #images-rows [aria-expanded=true]").length };
});
await openDetail(page, "a2.png");
let f = await facts();
await check(f.name === "a2.png" && f.folder === "Slides" && /KB$/.test(f.size || "") && f.state === "Unlocked" && f.opened === 0, "a click shows the image's facts in the detail pane, nothing opened in the list", f);
await check(f.link?.text === "Lock on the study page ↗" && f.link.target === "_blank" && new URL(f.link.href).pathname === link.pathname && f.buttons === 0, "the model's lock is a link to the study page, with no Lock or Unlock button", f.link);
const shaOf = (id) => JSON.parse(w.driveFiles().find((f) => f.parent === root.id && f.name === "RaunTruth-images.json").bytes.toString()).images.find((i) => i.id === id)?.sha;
const n = shaOf(rec.a2.id)?.slice(0, 7);
await check(/^[0-9a-f]{7}$/.test(n) && new URL(f.link.href).hash === `#${n}+model`, "the lock's link is the start of the image's SHA-256 with its model, and no id of the store", f.link.href);
await page.context().grantPermissions(CLIPBOARD);
const copies = await look(page, () => [...document.querySelectorAll("#detail-pane a.copy-link")].map((a) => ({ text: a.textContent, hash: new URL(a.href).hash })));
await check(copies.length === 2 && copies[0].hash === `#${n}` && copies[1].hash === `#${n}+model` && copies.every((c) => c.text.endsWith(c.hash)),
  "the detail pane offers a link to the image and one to the image with its model, each showing its address", copies);
const apart = await look(page, () => { const [a, b] = [...document.querySelectorAll("#detail-pane a.copy-link")].map((x) => x.getBoundingClientRect()); return { gap: b.left - a.right, below: b.top >= a.bottom }; });
await check(apart.below || apart.gap >= 8, "the two links stand apart, never read as one address", apart);
await page.click("#detail-pane a.copy-link >> nth=1");
await page.waitForFunction(() => $("#status").textContent === "Link copied.");
await check((await look(page, () => navigator.clipboard.readText())) === new URL(f.link.href).href, "a click copies the link to the clipboard, the status line saying Link copied.");
await openDetail(page, "b1.png");
await check((await facts()).name === "b1.png", "a click on another card shows that one instead", await facts());
// two selected: the tags on all and on some
await addInDetail(page, "stained");
await idle(page);
await page.click(pickOf("b2.png"));
const both = () => look(page, () => ({ head: document.querySelector("#detail-pane .detail.many .detail-name")?.textContent,
  all: [...document.querySelectorAll("#detail-pane .on-all .tag-chip")].map((c) => c.dataset.tag), some: [...document.querySelectorAll("#detail-pane .on-some .tag-chip")].map((c) => c.textContent.replace(/\s+/g, " ").trim()) }));
let many = await both();
await check(many.head === "2 images" && !many.all.length && many.some.length === 1 && /^stained 1 of 2/.test(many.some[0]), "two selected: the pane says 2 images, and a tag one of them holds is on some, 1 of 2", many);
// the tag and its count stand apart: a gap between the tag's last letter and the count's first digit
const gap = await look(page, () => {
  const chip = document.querySelector("#detail-pane .on-some .tag-chip"), of = chip.querySelector(".of"), word = [...chip.childNodes].find((n) => n.nodeType === 3 && n.textContent.trim());
  const at = (node, from, to) => { const r = document.createRange(); r.setStart(node, from); r.setEnd(node, to); return r.getBoundingClientRect(); };
  const digit = of.firstChild.textContent.search(/\d/);
  return at(of.firstChild, digit, digit + 1).left - at(word, word.textContent.length - 1, word.textContent.length).right;
});
await check(gap >= 2, "on some, the tag and its count stand apart", gap);
const headings = () => look(page, () => [...document.querySelectorAll("#detail-pane h4")].map((h) => h.textContent));
await check(JSON.stringify(await headings()) === '["On some"]', "with no tag on all of them, only On some is headed", await headings());
await page.click("#detail-pane .on-some .give-rest");
await idle(page);
many = await both();
await check(many.all.join() === "stained" && !many.some.length, "+ gives it to the rest: then it is on all", many);
await check(JSON.stringify(await headings()) === '["Tags on all 2"]', "with nothing on some, no On some heading stands over nothing", await headings());
await clearSelection();

const shown = async () => (await listed(page)).map((r) => r.name);
// 4: chips by model state; a filter matching nothing leaves no folder heading, only the words saying so
{
  await page.fill("#images-filter", "no such image");
  const none = await look(page, () => ({ heads: [...document.querySelectorAll("#images-rows .folder-head")].filter((h) => h.checkVisibility()).length, says: document.querySelector("#images-nomatch").checkVisibility() && document.querySelector("#images-nomatch").textContent }));
  await check((await shown()).length === 0 && none.heads === 0 && none.says === "No images match.", "a filter matching nothing: the folder headings go and the list reads No images match. (req/setup/images-models)", none);
  await page.click("#images-filter-clear");
  await check((await shown()).length === 5 && await look(page, () => document.querySelector("#images-nomatch").hidden), "the filter cleared, the images and their headings are back");
}
await check(JSON.stringify((await chips(page)).map((c) => c.slice(0, 2))) === JSON.stringify([["all", 5], ["locked", 1], ["unlocked", 2], ["none", 2]]), "chips All, Locked, Unlocked, No model count 5, 1, 2, 2", await chips(page));
await check((await chips(page)).filter((c) => c[2] === "true").map((c) => c[0]).join() === "all", "All is chosen at first, one at a time");
for (const [chip, want] of [["locked", "a1.png"], ["unlocked", "a2.png,b1.png"], ["none", "a3.png,b2.png"], ["all", "a1.png,a2.png,a3.png,b1.png,b2.png"]]) {
  await page.click(`#images-chips button[data-chip="${chip}"]`);
  await check((await shown()).join() === want && (await chips(page)).filter((c) => c[2] === "true").map((c) => c[0]).join() === chip, `the ${chip} chip shows ${want}`, await shown());
}

// 5: the rail's folders, each with its progress; one chosen brings its heading to the list's top, every image still listed
const rail = () => look(page, () => [...document.querySelectorAll("#rail-folders [data-folder]")].map((b) => ({ id: b.dataset.folder, name: b.querySelector(".name").textContent, now: b.querySelector("[role=progressbar]")?.getAttribute("aria-valuenow"),
  max: b.querySelector("[role=progressbar]")?.getAttribute("aria-valuemax") })));
const stands = await rail();
await check(stands.map((s) => [s.name, s.now, s.max].join()).join("|") === "Slides,1,3|Fields,0,2", "the rail lists both folders under Images & Models, each with a bar of locked over images", stands);
await page.setViewportSize({ width: 1400, height: 420 });
await page.click(`#rail-folders [data-folder="${B.id}"]`);
await page.waitForFunction((sel) => Math.abs(document.querySelector(sel).getBoundingClientRect().top - document.querySelector("#images-rows").getBoundingClientRect().top) <= 2, head(B.id));
await check((await shown()).length === 5, "choosing a folder brings its heading to the list's top, every folder's images still listed", await shown());
await page.setViewportSize({ width: 1400, height: 900 });

// 6: the list's settings are the tags pane's now; the Study index said in the count's hover help while all is well; each folder's access and previews
const gone = await look(page, () => ["#study-set", "#study-group", "#study-hide-add", ".folder-tags .tags-add", "#study-set-title"].filter((s) => document.querySelector(s)));
await check(!gone.length, "no Study images box, Group Load by, Hide images tagged or a folder's tag field", gone);
const index = await look(page, () => ({ line: document.querySelector("#data-index").checkVisibility(), help: document.querySelector("#images-count").dataset.help }));
await check(!index.line && /^Study index: 5 images, (up to date|written now)\.$/.test(index.help || ""), "the Study index's sentence is the image count's hover help, no line of its own while all is well", index);
const heads = await look(page, () => Object.fromEntries([...document.querySelectorAll("#images-rows .folder-head")].map((h) => [h.dataset.id, { access: h.querySelector(".access")?.textContent ?? null, update: !!h.querySelector(".update-previews") }])));
await check(heads[A.id].access === null && heads[B.id].access === "View only", "a folder the page may write shows no access badge, one it may only view says View only", heads);
await check(!heads[A.id].update && !heads[B.id].update, "with every summary up to date and nothing to preview, no folder offers Update previews", heads);
const menu = await look(page, (id) => [...document.querySelectorAll(`#images-rows .folder-head[data-id="${id}"] .folder-menu .pop .item`)].map((i) => i.textContent.trim() + (i.disabled ? " (off)" : "")), A.id);
await check(menu.join("|") === "Update previews (off)|Show in Drive", "a folder's ⋯ menu: Update previews, off with nothing to do, and Show in Drive", menu);

// As members see it (req/setup/images-models/as-members): the study's Open Image dialog over Setup, listing what a member is shown: the
// hidden images gone, flat by name, no hidden tag; no Open button, and an image opened there opens nothing
await openDetail(page, "a1.png");
await addInDetail(page, "secret-word");
await idle(page);
await check(!(await page.inputValue("#detail-pane .tags-add")), "once a tag is added, the field is cleared");
await flipKind(page, "secret-word");
await openDetail(page, "a3.png");
await addInDetail(page, "group:sick");
await idle(page);
// the images tagged stained selected by their tag, and hidden from members
await page.click(`${tagRow("stained")} .tag-pick`);
await page.check("#detail-pane .image-hidden");
await idle(page);
await page.click(pickOf("a2.png"));
await check(await look(page, () => !document.querySelector("#images-as") && document.querySelector("#images-members")?.tagName === "BUTTON"), "As members see it is one button, with no By folder beside it");
const picked = () => look(page, () => [...document.querySelectorAll("#images-rows .pick:checked")].map((c) => c.closest(".img-row").dataset.id).join());
const pickedBefore = await picked();
await page.click("#images-members");
await page.waitForFunction(() => document.querySelector("#remote-dlg").open && document.querySelectorAll("#remote-list .item").length > 0);
await idle(page);
const asMembers = () => look(page, () => ({ title: document.querySelector("#remote-title").textContent, names: [...document.querySelectorAll("#remote-list .item")].filter((c) => !c.hidden).map((c) => c.querySelector(".name").textContent),
  text: document.querySelector("#remote-list").textContent, chips: [...document.querySelectorAll("#remote-chips .chip")].map((c) => c.textContent), open: document.querySelector("#remote-open").checkVisibility() }));
const members = await asMembers();
await check(members.title === "Open Image" && JSON.stringify(members.names) === '["a1.png","a2.png","a3.png"]', "the study's Open Image dialog opens over Setup, a hidden image absent, the rest flat by name", members);
await check(!/secret-word/.test(members.text) && !members.chips.includes("secret-word") && members.chips.includes("group:sick"), "no hidden tag on a card or a chip, a tag members see among the chips", members);
await check(!members.open, "it has no Open button", members);
await check(await look(page, () => /blur/.test(getComputedStyle(document.querySelector("#remote-dlg"), "::backdrop").backdropFilter)), "the page behind it is out of focus, so it does not read as Open Image itself");
const downloadsBefore = w.driveCalls().filter((c) => c.kind === "download").length;
await page.dblclick(`#remote-list .item[data-id="${rec.a2.id}"]`);
await page.focus(`#remote-list .item[data-id="${rec.a1.id}"]`);
await page.keyboard.press("Enter");
await idle(page);
await check(await look(page, () => document.querySelector("#remote-dlg").open), "an image opened there opens nothing: the dialog stays");
await check(w.driveCalls().filter((c) => c.kind === "download").length === downloadsBefore, "and reads none of its bytes", w.driveCalls().slice(-5));
await page.click("#remote-dlg button[value=close]");
await page.waitForFunction(() => !document.querySelector("#remote-dlg").open);
await check((await picked()) === pickedBefore && (await look(page, () => document.activeElement?.id)) === "images-members", "Cancel closes it, the selection as it was and the button holding the keyboard", pickedBefore);
await clearSelection();

// 7: the detail pane's actions on the selection
await page.click(pickOf("a3.png")); await page.click(pickOf("b2.png"));
await check(!(await look(page, () => document.querySelector("#detail-pane .request-model").disabled)), "Request a model is on for images with no locked model");
const before = w.driveWrites().length;
await page.click("#detail-pane .request-model");
await idle(page);
const asked = w.driveWrites().slice(before);
const entries = Object.fromEntries((study().index?.images || []).map((i) => [i.name, i]));
await check(asked.filter(([k, n]) => k === "replace" && n === "RaunTruth-images.json").length === 1 && entries["a3.png"]?.requested === true && entries["b2.png"]?.requested === true && !entries["a1.png"]?.requested,
  "Request a model writes requested: true on each selected image's index entry, in one write", { asked, entries });
await check(!w.driveWrites().some(([, n]) => /\.needs_gt$/.test(n)), "and creates no marker file", w.driveWrites());
const wanted = await look(page, () => [...document.querySelectorAll("#images-rows .img-row.wanted")].filter((r) => r.querySelector(".strip")?.textContent === "Wanted").map((r) => r.querySelector(".label .name").textContent).sort().join());
await check(wanted === "a3.png,b2.png", "and their cards read Wanted, as the members' Open Image shows an image whose ground truth is wanted", wanted);
// the word against its strip, in a wide window and in a narrow one, whose cards have columns of their own
const wideWindow = page.viewportSize();
for (const width of [wideWindow.width, 600]) {
  await page.setViewportSize({ width, height: wideWindow.height });
  const fit = await look(page, () => [...document.querySelectorAll("#images-rows .img-row.wanted .strip")].map((s) => {
    const word = document.createRange(); word.selectNodeContents(s);
    const w = word.getBoundingClientRect(), b = s.getBoundingClientRect(), c = s.closest(".img-row").getBoundingClientRect();
    return { word: [w.left, w.right, w.top, w.bottom], strip: [b.left, b.right, b.top, b.bottom],
      full: Math.abs(b.top - c.top) <= 1 && Math.abs(b.bottom - c.bottom) <= 1,
      inside: w.left >= b.left - 0.5 && w.right <= b.right + 0.5 && w.top >= b.top - 0.5 && w.bottom <= b.bottom + 0.5 };
  }));
  await check(fit.length === 2 && fit.every((f) => f.inside), `and in a window ${width} px wide the word is whole inside its strip`, fit);
  await check(fit.every((f) => f.full), `and in a window ${width} px wide the strip runs the card's whole height`, fit);
}
await page.setViewportSize(wideWindow);
await clearSelection();
// the index rebuilt by another change keeps what an entry carries beside what it computes
await page.click(pickOf("a2.png"));
await page.check("#detail-pane .image-hidden");
await idle(page);
const hid = study(), hidEntries = Object.fromEntries((hid.index?.images || []).map((i) => [i.name, i]));
await check(hidEntries["a3.png"]?.requested === true && hidEntries["b2.png"]?.requested === true, "an entry's request survives the index being rebuilt by another change", hidEntries);
await check(!(hid.hide || []).length && hid.tags?.images?.[rec.a2.id]?.hidden === true && /^Hid 1 image from members\./.test(await page.textContent("#status")), "Hidden from members marks the selected image hidden, with no rule", { hide: hid.hide, tags: hid.tags });
// 9: names a folder holds twice (req/setup/images-models/repeated-names): two images named r_4 and three named u_7, one of another kind, in Slides, none in Fields
const twinned = [A.holds(picture("r_4.png", 6)), A.holds(picture("r_4.png", 7)), ...[8, 9].map((seed) => A.holds(picture("u_7.png", seed))), A.holds(picture("u_7.tiff", 10))];
const SAYS = "Another image in this folder has this name. Rename one in Drive so each can have its own model.";
const banners = (p = page) => look(p, () => [...document.querySelectorAll("#images-rows .repeat-banner")].map((b) => ({ text: b.firstElementChild?.textContent ?? "", folder: b.closest(".folder-head").dataset.id,
  link: b.querySelector("a") && { text: b.querySelector("a").textContent.trim(), href: b.querySelector("a").href, target: b.querySelector("a").target }, below: b.compareDocumentPosition(document.querySelector(`#images-rows .img-row[data-folder="${b.closest(".folder-head").dataset.id}"]`)) & Node.DOCUMENT_POSITION_FOLLOWING })));
const marks = (p = page) => look(p, () => ({ rows: [...document.querySelectorAll("#images-rows .img-row")].filter((r) => r.querySelector(".repeat-mark")).map((r) => r.dataset.id),
  help: [...document.querySelectorAll("#images-rows .repeat-mark, #rail-folders .repeat-mark")].map((m) => m.dataset.help), titled: document.querySelectorAll(".repeat-mark[title]").length,
  rail: [...document.querySelectorAll("#rail-folders [data-folder]")].filter((b) => b.querySelector(".repeat-mark")).map((b) => b.dataset.folder) }));
await visitedAgain(page); // visits again on purpose (a reload is the subject): a folder changed in Drive is listed again by the next visit
await listedN(page, 10);
await idle(page);
let said = await banners();
await check(said.map((b) => b.text).sort().join("|") === "Slides: 2 images share the name r_4. Rename them in Drive so each can have its own model.|Slides: 3 images share the name u_7. Rename them in Drive so each can have its own model.",
  "a banner for each name the folder holds twice or more, saying how many share it", said);
await check(said.every((b) => b.folder === A.id && b.below && b.link?.text === "Open the folder in Drive ↗" && b.link.target === "_blank" && b.link.href.includes(A.id)),
  "in Slides' heading, above its cards, with a link that opens the folder in Drive in a new page", said);
let seen = await marks();
await check(seen.rows.length === 5 && twinned.every((t) => seen.rows.includes(t.id)) && !seen.rows.some((id) => [rec.a1, rec.a2, rec.a3, rec.b1, rec.b2].some((r) => r.id === id)),
  "a ⚠ on each repeated row and on no other, in Slides or in Fields", seen);
await check(seen.rail.join() === A.id, "and on Slides in the rail, not on Fields", seen.rail);
const railBox = await look(page, () => { const box = (e) => { const r = e.getBoundingClientRect(); return { top: r.top, bottom: r.bottom, height: r.height }; };
  const [marked, plain] = [true, false].map((has) => [...document.querySelectorAll("#rail-folders [data-folder]")].find((b) => !!b.querySelector(".repeat-mark") === has));
  return { name: box(marked.querySelector(".name")), mark: box(marked.querySelector(".repeat-mark")), marked: box(marked), plain: box(plain) }; });
await check(railBox.mark.top < railBox.name.bottom && railBox.mark.bottom > railBox.name.top && Math.abs(railBox.marked.height - railBox.plain.height) < 1,
  "the rail's ⚠ sits beside the folder's name, its entry no taller than one without", railBox);
await check(seen.help.length === 6 && seen.help.every((h) => h === SAYS) && seen.titled === 0, "each ⚠ explains itself in the page's own help box, with no title attribute", seen);
await check(!(await look(page, (id) => !!document.querySelector(`#images-rows .folder-head[data-id="${id}"] .repeat-banner, #images-rows .img-row[data-folder="${id}"] .repeat-mark`), B.id)), "Fields' heading and cards carry no banner and no mark");

w.renameFile(twinned[1], "r_4_other.png");
w.renameFile(twinned[2], "u_7_other.png");
await visitedAgain(page); // visits again on purpose (a reload is the subject): a name changed in Drive is listed again by the next visit
await listedN(page, 10);
await idle(page);
said = await banners();
await check(said.map((b) => b.text).join() === "Slides: 2 images share the name u_7. Rename them in Drive so each can have its own model.", "once one name is unique the banner of it goes and the other counts what is left", said);
// the last repeated name changed in Drive, met by the next open, which 10 below is
w.renameFile(twinned[3], "u_7_third.png");

// 10: an image the index does not hold yet has no address, so no Open on the study page, lock link or copy links, until the index holds it (req/setup/image)
const unwritten = [];
B.holds(picture("new.png", 11));
w.driveHolds((call) => (call.kind === "write" ? new Promise((ok) => unwritten.push(ok)) : null));
const fresh = await open(true, { setup: true, study: KINDS });
await listedN(fresh, 11);
seen = await marks(fresh);
await check(!(await banners(fresh)).length && !seen.rows.length && !seen.rail.length, "once every name is unique the banners and the marks are gone", { seen, banners: await banners(fresh) });
const linked = () => look(fresh, () => Object.fromEntries([...document.querySelectorAll("#images-rows .img-row")].map((r) => [r.querySelector(".label .name").textContent, !!r.querySelector("a.open-page")])));
let has = await linked();
await check(has["new.png"] === false && Object.entries(has).filter(([k]) => k !== "new.png").every(([, v]) => v), "an image the index does not hold has no Open on the study page and the ones it holds keep theirs", has);
await unsettled(fresh).click(`${card("new.png")} .label .name`);
const bare = await look(fresh, () => ({ lock: document.querySelectorAll("#detail-pane a.lock-link").length, copy: document.querySelectorAll("#detail-pane a.copy-link").length, name: document.querySelector("#detail-pane .detail-name")?.textContent }));
await check(bare.name === "new.png" && bare.lock === 0 && bare.copy === 0, "selected, its detail pane offers no lock link and no copy links", bare);
w.driveHolds(null);
unwritten.splice(0).forEach((ok) => ok());
await fresh.waitForFunction(() => !!document.querySelector('#images-rows .img-row[data-id] a.open-page[href*="#"]') && [...document.querySelectorAll("#images-rows .img-row")].every((r) => !!r.querySelector("a.open-page")));
await idle(fresh);
const given = await look(fresh, () => {
  const r = [...document.querySelectorAll("#images-rows .img-row")].find((x) => x.querySelector(".label .name").textContent === "new.png");
  return { open: new URL(r.querySelector("a.open-page").href).hash, lock: document.querySelector("#detail-pane a.lock-link") && new URL(document.querySelector("#detail-pane a.lock-link").href).hash,
    copies: [...document.querySelectorAll("#detail-pane a.copy-link")].map((a) => ({ hash: new URL(a.href).hash, same: a.textContent === new URL(a.href).pathname + new URL(a.href).hash })), opened: document.querySelector("#detail-pane .detail-name")?.textContent === "new.png" };
});
const nNew = given.open.slice(1);
await check(nNew === shaOf(w.driveFiles().find((f) => f.name === "new.png").id)?.slice(0, 7) && given.lock === null && given.copies.map((c) => c.hash).join() === `#${nNew}` && given.copies.every((c) => c.same) && given.opened,
  "once the index is written the card has its address: Open on the study page and the copy link appear, no lock link nor link with its model as it has none, the copy link's text the address it copies", given);

// a clipboard that refuses is told on the status line as an error: where the engine refuses a write with its permission
// taken away (Firefox and WebKit let a click write whatever is granted)
if (CLIPBOARD.includes("clipboard-write")) {
  await fresh.context().clearPermissions();
  await fresh.click("#detail-pane a.copy-link >> nth=0");
  await fresh.waitForFunction(() => $("#status").textContent === "Could not copy the link." && $("#status").classList.contains("err"));
  await check(true, "a clipboard that refuses is told as an error on the status line: Could not copy the link.");
}

// what is being typed in the detail pane stays through the index write an edit just before it set off
const tagged = answerHeld();
w.driveHolds((call) => (call.kind === "write" ? tagged.hold() : null));
await fresh.fill("#detail-pane .tags-add", "acme-kept");
await unsettled(fresh).click("#detail-pane .tags-add-go");
await tagged.asked;
await unsettled(fresh).type("#detail-pane .desc", "half a sentence");
w.driveHolds(null); tagged.release();
await idle(fresh);
const typed = await look(fresh, () => ({ text: document.querySelector("#detail-pane .desc")?.value, focused: document.activeElement === document.querySelector("#detail-pane .desc") }));
const stored = JSON.parse(w.driveFiles().find((f) => f.parent === root.id && f.name === "RaunTruth-images.json").bytes.toString()).tags.images[w.driveFiles().find((f) => f.name === "new.png").id];
await check(typed.text === "half a sentence" && typed.focused && stored.tags.includes("acme-kept") && !("description" in stored),
  "a description being typed stays as typed, unsaved, while the tag added before it is written", { typed, stored });

// a link pressed while a description is still being typed opens, and leaving the field saves the description; the study page
// it opens is answered blank, the tab's opening being the case
const studyAt = new URL(await fresh.getAttribute("#detail-pane a.open-page", "href"), fresh.url());
const blank = (u) => u.origin === studyAt.origin && u.pathname === studyAt.pathname && u.search === studyAt.search;
await fresh.context().route(blank, (r) => (r.request().isNavigationRequest() ? r.fulfill({ contentType: "text/html", body: "<!doctype html>" }) : r.fallback()));
const [tab] = await Promise.all([fresh.context().waitForEvent("page"), fresh.click("#detail-pane a.open-page")]);
await idle(fresh);
const described = JSON.parse(w.driveFiles().find((f) => f.parent === root.id && f.name === "RaunTruth-images.json").bytes.toString()).tags.images[w.driveFiles().find((f) => f.name === "new.png").id];
await check(!!tab && described.description === "half a sentence" && await look(fresh, () => document.querySelector("#detail-pane .desc")?.value) === "half a sentence",
  "pressing Open on the study page with a description still being typed opens the study page, the description saved by leaving the field and still shown", described);
await tab.close();
await fresh.context().unroute(blank);

// the count of images is underlined only where it has something to say
const underline = (page) => look(page, () => { const c = document.querySelector("#images-count"), line = () => getComputedStyle(c).borderBottomStyle, help = c.dataset.help, said = line(); delete c.dataset.help; const bare = line(); c.dataset.help = help; return { said, bare }; });
const lined = await underline(fresh);
await check(lined.said === "dotted" && lined.bare === "none", "the count of images is underlined where it has hover help, and only there", lined);
// a description saved shows on its card and is still in its field when the image is chosen again; As members see it, pressed as
// the field is left, lists it
await openDetail(fresh, "a2.png");
await fresh.fill("#detail-pane .desc", "acme described");
await fresh.press("#detail-pane .desc", "Tab");
await idle(fresh);
await openDetail(fresh, "a1.png"); await openDetail(fresh, "a2.png");
const redrawn = await look(fresh, (c) => ({ card: document.querySelector(c).textContent, field: document.querySelector("#detail-pane .desc").value }), card("a2.png").replace(/:has\(.*$/, `[data-id="${rec.a2.id}"]`));
await check(/acme described/.test(redrawn.card) && redrawn.field === "acme described", "a description saved shows on its card, and in its field when the image is chosen again", redrawn);
await openDetail(fresh, "a1.png");
await fresh.fill("#detail-pane .desc", "acme for members");
await fresh.click("#images-members");
await fresh.waitForFunction(() => document.querySelector("#remote-dlg").open && document.querySelectorAll("#remote-list .item").length > 0);
await idle(fresh);
await check(/acme for members/.test(await fresh.textContent(`#remote-list .item[data-id="${rec.a1.id}"]`)), "As members see it, pressed as a description is left, lists the description", await fresh.textContent(`#remote-list .item[data-id="${rec.a1.id}"]`));
await fresh.click("#remote-dlg button[value=close]");
// a folder in the rail brings its heading back from below, its images scrolled past; from the settings too
const headAt = (id) => look(fresh, (id) => { const r = document.querySelector("#images-rows"), h = document.querySelector(`#images-rows .folder-head[data-id="${id}"]`); return { top: r.scrollTop, room: r.scrollHeight - r.clientHeight, head: Math.round(h.getBoundingClientRect().top - r.getBoundingClientRect().top) }; }, id);
await fresh.setViewportSize({ width: 1400, height: 420 });
await act(fresh, () => { document.querySelector("#images-rows").scrollTop = 189; });
const down = await headAt(A.id);
await fresh.click(`#rail-folders [data-folder="${A.id}"]`);
await orMissed(fresh.waitForFunction(() => document.querySelector("#images-rows").scrollTop < 60));
const back = await headAt(A.id);
await check(down.top > 100 && back.top < 60, "a folder pressed in the rail while its heading is held at the top scrolls its images back to their start", { down, back });
await fresh.setViewportSize({ width: 1400, height: 900 });
// the folder menu's lines fit the menu
await fresh.click(`${head(A.id)} .folder-menu > summary`);
const lines = await look(fresh, (s) => { const p = document.querySelector(`${s} .folder-menu .pop`), r = p.getBoundingClientRect(); return [...p.querySelectorAll(".item")].map((b) => { const q = document.createRange(); q.selectNodeContents(b); const t = q.getBoundingClientRect(); return { text: b.textContent, in: t.left >= r.left && t.right <= r.right, whole: b.scrollWidth <= b.clientWidth }; }); }, head(A.id));
await check(lines.length === 2 && lines.every((l) => l.in && l.whole), "each line of the folder's menu lies whole inside the menu", lines);
await fresh.keyboard.press("Escape");

// 11: what another device saved since the page loaded survives the page's own saves (req/shell/study/one-file): a tag added
// here writes that tag, never the page's copy of the rest, and the index rebuilt by a tag made hidden takes each
// image's tags and description from the study file as it is then
await idle(fresh);
root.annotatedElsewhere(rec.b2, { tags: ["elsewhere"], description: "said in another tab" });
await openDetail(fresh, "a3.png");
await addInDetail(fresh, "acme-here");
await idle(fresh);
const kept11 = (id) => { const s = study(); return { own: s.tags?.images?.[id] ?? {}, entry: s.index?.images?.find((i) => i.id === id) ?? {} }; };
let b2 = kept11(rec.b2.id), a3 = kept11(rec.a3.id);
await check((b2.own.tags || []).includes("elsewhere") && b2.own.description === "said in another tab" && (b2.entry.tags || []).includes("elsewhere") && b2.entry.description === "said in another tab",
  "a tag saved here keeps the tag and description another device saved since the page loaded, in the tags and the index", b2);
await check((a3.own.tags || []).includes("acme-here") && (a3.entry.tags || []).includes("acme-here"), "and the tag saved here is written too", a3);
root.annotatedElsewhere(rec.b1, { description: "said later" });
await flipKind(fresh, "acme-here");
const b1 = kept11(rec.b1.id);
b2 = kept11(rec.b2.id);
await check(b1.own.description === "said later" && b1.entry.description === "said later" && (b2.entry.tags || []).includes("elsewhere") && (study().tags?.images?.[rec.a3.id]?.hidden_tags || []).includes("acme-here"),
  "the index rebuilt by a tag made hidden keeps the description another device saved since, and what it saved before", { b1, b2 });
await done(0);
