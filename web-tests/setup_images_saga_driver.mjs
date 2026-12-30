// The saga of a study's images, on TestStudy's Images & Models in headless Chromium against the stand-in Google of stand_in_drive.mjs:
// the study's owner opens Study Setup, reads what each card and the detail pane say, selects images and filters them, asks for models of
// some and hides others, tags them, describes one, looks at the study as its members see it and on a phone, and comes back on later days,
// after files changed in Drive. Each act is followed by what the page shows and what the study's files then hold.
// Exits 1 on a failed check, 2 when it cannot run.
//   node web-tests/setup_images_saga_driver.mjs ANSWERS STUDIES ROOT
// How it works: an init script on the device records, at every frame from the moment the list's chips show, the place they stand,
// before the page's own scripts run: "the list stands still" is that list holding one place. Each folder's menu is opened by its
// attribute and the list measured at once, a moment no wait can stop at. Gaps between words are measured on the text itself, by a
// Range. Show in Drive's new page is kept from opening by a capture listener, and the study page's tab is answered blank by a route.
import { standIn, idle, frames, image, unsettled, held, card, pickOf, head, listed, openDetail, addInDetail, shownTags, tagRow, tagTool, flipKind,
  answerTagDialog, look, act, orMissed, expecting, check } from "./world.mjs";
import { createHash } from "node:crypto";
import { CLIPBOARD } from "./engine.mjs";

const [answers, studies, rootDir] = process.argv.slice(2);
const { w, root, EMAIL, open, visitedAgain, deviceOf, done } = await standIn({ answers, studies, rootDir, gt: false });
const sha = (img) => createHash("sha256").update(img.bytes).digest("hex");
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);

// ---- the study: Slides and Fields, which the owner may only view, and Cohorts, a folder of folders; three images with a model each,
// a2's locked, told by the folders' summaries; b1 is tall, its picture in the detail pane narrower than the pane; no tag yet
const A = root.folder("Slides"), B = root.folder("Fields"), C = root.folder("Cohorts");
C.folder("Day 1");
const picture = (name, seed, size = { width: 80, height: 60 }) => image.png(name, { ...size, seed });
const pics = {}, rec = {};
["a1.png", "a2.png", "a3.png", "a4.png", "b1.png", "b2.png"].forEach((n, k) => {
  pics[n] = picture(n, k + 1, n === "b1.png" ? { width: 40, height: 160 } : undefined);
  rec[n] = (n[0] === "a" ? A : B).holds(pics[n]);
});
const id = (n) => rec[n].id;
const model = (name, count, marks) => Buffer.from(JSON.stringify({ format: "rauntruth-model/2", study: "teststudy/1", image: { name },
  model: { labels: [{ threshold: 100, count }], marks, checked: false, size: [80, 60] }, history: [], snapshots: {} }));
const models = { a1: A.holds({ name: "a1_model.json", bytes: model("a1.png", 3, [{ id: "m1", x: 20, y: 15 }]) }),
  a2: A.holds({ name: "a2_model.json", bytes: model("a2.png", 7, [{ id: "m1", x: 10, y: 20 }, { id: "m2", x: 40, y: 30 }]) }),
  b1: B.holds({ name: "b1_model.json", bytes: model("b1.png", 11, []) }) };
// the entry a summary keeps of a model it was made from
const entry = (m, count, dots) => ({ modified: m.modified, measures: { pixels: count }, started: "by hand", made_by: EMAIL, saved_by: EMAIL, edits: 4, reviewed: null, final: null, progress: null, drawing: { size: [80, 60], dots } });
const summaryOf = (folder, entries) => folder.holds({ name: "RaunTruth-models.json", bytes: Buffer.from(JSON.stringify({ format: "rauntruth-models/1", images: entries })) });
const sumA = summaryOf(A, { [id("a1.png")]: entry(models.a1, 3, [[20, 15]]), [id("a2.png")]: entry(models.a2, 7, [[10, 20], [40, 30]]) });
const sumB = summaryOf(B, { [id("b1.png")]: entry(models.b1, 11, []) });
// files the page itself keeps beside the images, which a study accepting these kinds would otherwise list as images
A.holds({ name: "RaunTruth-images.json", bytes: Buffer.from("{}") });
root.indexes(Object.entries(rec).map(([n, r]) => ({ id: r.id, name: n, folder: r.parent, path: [r.parent === A.id ? "Slides" : "Fields"], size: pics[n].bytes.length, sha: sha(pics[n]), modified: r.modified })),
  { folders: [{ id: A.id, name: "Slides" }, { id: B.id, name: "Fields" }] });
root.saysStudy({ folders: [A.id, B.id, C.id], marks: { [sha(pics["a2.png"])]: { locked: { file: models.a2.id, by: EMAIL } } } }).namesSummary(A, sumA).namesSummary(B, sumB);
B.writableOnlyBy("lab@acme.example");
// each PNG's thumbnail its own picture, for the tall image
w.driveThumbnailsArePictures();

// ---- what the study's files hold
const indexDoc = () => JSON.parse(String(w.driveFile(root.study().index_file).bytes));
const entries = () => Object.fromEntries(indexDoc().images.map((e) => [e.name, e]));
const tagsOf = () => indexDoc().tags;
// an image's SHA-256, as the study index says it
const shaOf = (of) => indexDoc().images.find((i) => i.id === of)?.sha;
const INDEX = "RaunTruth-images.json";
// the index file's replaces since a point in the writes
const replaces = (k) => w.driveWrites().slice(k).filter(([kind, n]) => kind === "replace" && n === INDEX).length;

// ---- what the page shows
const KINDS = { files: { from: ["store"], accept: ".png,.json,.tiff", empty: "Load an image." } };
const rows = (page) => look(page, () => [...document.querySelectorAll("#images-rows .img-row")].map((r) => ({
  id: r.dataset.id, name: r.querySelector(".label .name").textContent, folder: r.dataset.folder,
  lock: r.querySelector(".model")?.dataset.state ?? null, edited: r.querySelector("time.edited")?.getAttribute("datetime") ?? null,
  count: r.querySelector(".count")?.textContent ?? null, drawing: r.querySelectorAll(".pic svg.drawing circle").length, pic: !!r.querySelector(".pic img"),
  open: r.querySelector("a.open-page")?.href ?? null, store: r.querySelector("a.in-store")?.href ?? null, text: r.textContent.replace(/\s+/g, " ").trim() })));
const names = async (page) => (await rows(page)).map((r) => r.name);
const chips = (page) => look(page, () => [...document.querySelectorAll("#images-chips button")].map((b) => [b.dataset.chip, +b.querySelector(".n").textContent, b.getAttribute("aria-pressed")]));
const listedN = (page, n = 6) => page.waitForFunction((n) => document.querySelectorAll("#images-rows .img-row").length === n, n);
// an image's address in Drive, as the store's sharing link gives it
const remote = (id) => `https://drive.google.com/file/d/${id}/view?usp=sharing`;

const chip = (page) => look(page, () => { const c = document.querySelector('#sb-calls [data-server="drive"]'); return c ? { text: c.textContent.trim(), turning: c.classList.contains("on"), logo: !!c.querySelector("svg") } : null; });
// what the selection shows: the cards selected and their checkboxes, the detail pane's heading, Select all, the folders' checkboxes
const shown = (p) => look(p, () => {
  const name = (c) => c.querySelector(".label .name").textContent;
  const cards = [...document.querySelectorAll("#images-rows .img-row")];
  const box = (b) => (b.indeterminate ? "some" : b.checked ? "all" : "none");
  return { selected: cards.filter((c) => c.getAttribute("aria-selected") === "true").map(name), ticked: cards.filter((c) => c.querySelector(".pick")?.checked).map(name),
    pane: document.querySelector("#detail-pane .detail-name, #detail-pane .detail-none")?.textContent ?? null, bar: !!document.querySelector("#batch-bar"), all: box(document.querySelector("#batch-all")),
    folders: Object.fromEntries([...document.querySelectorAll("#images-rows .folder-head")].map((h) => [h.dataset.id, box(h.querySelector(".pick-folder"))])) };
});
const is = async (p, names, what) => {
  const s = await shown(p), want = [...names].sort().join(), pane = !names.length ? "No image selected" : names.length === 1 ? names[0] : `${names.length} images`;
  check([...s.selected].sort().join() === want && [...s.ticked].sort().join() === want && s.pane === pane && !s.bar, what, s);
  return s;
};
const click = (p, name, modifiers = []) => p.click(`${card(name)} .label .name`, { modifiers });
// Esc in the list lets the selection go
const clear = async (p) => { await p.focus(`#images-rows .img-row[aria-selected="true"], #images-rows .img-row`); await p.keyboard.press("Escape"); };
const actions = (p) => look(p, () => [...document.querySelectorAll("#detail-pane .detail-acts > *")].filter((b) => b.checkVisibility()).map((b) => b.textContent.trim()));

// what the tags pane lists: each row's tag and count, the tags and the hidden tags apart
const panel = (p) => look(p, () => {
  const rows = (sel) => [...document.querySelectorAll(`${sel} .tag-row[data-tag]`)].map((r) => `${r.dataset.tag} ${r.querySelector(".n").textContent}`);
  return { tags: rows("#tags-list"), hidden: rows("#hidden-tags-list"), title: document.querySelector("#hidden-tags-title").checkVisibility() };
});
// the names of the images selected, in the list's order
const selected = (p) => look(p, () => [...document.querySelectorAll('#images-rows .img-row[aria-selected="true"]')].map((c) => c.querySelector(".label .name").textContent));
const select = async (p, names) => {
  await p.click(`${card(names[0])} .label .name`);
  for (const n of names.slice(1)) await p.click(`${card(n)} .label .name`, { modifiers: ["Control"] });
};
// the place of the list's chips at every frame from the moment they are on show, kept from before the page's own scripts run
const watching = () => {
  window.listTops = [];
  const tick = () => {
    const el = document.querySelector("#images-chips");
    if (el && el.checkVisibility({ visibilityProperty: true })) window.listTops.push(Math.round(el.getBoundingClientRect().top));
    if (!window.listSettled) requestAnimationFrame(tick);
  };
  requestAnimationFrame(tick);
};
// the place the chips stood at, each frame till now, the watching ended
const settledTops = (p) => p.evaluate(() => { window.listSettled = true; return [...new Set(window.listTops)]; });

const toPicture = (p) => p.setViewportSize({ width: 1400, height: 900 });

// a chapter of the story: what breaks it off is told, and the story, which stands on it, ends there
const chapter = async (said, run) => {
  console.log(`-- ${said}`);
  try { await run(); } catch (e) { check(false, `${said}: went on to its end`, String(e?.stack ?? e)); await done(1); }
};
let page, twinned;
const SAYS = "Another image in this folder has this name. Rename one in Drive so each can have its own model.";
const banners = (p = page) => look(p, () => [...document.querySelectorAll("#images-rows .repeat-banner")].map((b) => ({ text: b.firstElementChild?.textContent ?? "", folder: b.closest(".folder-head").dataset.id,
  link: b.querySelector("a") && { text: b.querySelector("a").textContent.trim(), href: b.querySelector("a").href, target: b.querySelector("a").target }, below: b.compareDocumentPosition(document.querySelector(`#images-rows .img-row[data-folder="${b.closest(".folder-head").dataset.id}"]`)) & Node.DOCUMENT_POSITION_FOLLOWING })));
const marks = (p = page) => look(p, () => ({ rows: [...document.querySelectorAll("#images-rows .img-row")].filter((r) => r.querySelector(".repeat-mark")).map((r) => r.dataset.id),
  help: [...document.querySelectorAll("#images-rows .repeat-mark, #rail-folders .repeat-mark")].map((m) => m.dataset.help), titled: document.querySelectorAll(".repeat-mark[title]").length,
  rail: [...document.querySelectorAll("#rail-folders [data-folder]")].filter((b) => b.querySelector(".repeat-mark")).map((b) => b.dataset.folder) }));

await chapter("the owner opens Study Setup", async () => {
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
  const opening = open(true, { setup: true, study: KINDS, prepare: (ctx) => ctx.addInitScript(watching) });
  await Promise.race([whenAsked, new Promise((ok) => setTimeout(ok, 10000))]); // bounds a hang: a page that waits on one read never asks for the next, and the check below says so
  const held = gate.map((g) => g.call);
  check([sumA.id, sumB.id].every((id) => held.some((c) => c.id === id)), "the two summaries are both asked before either is answered: neither waited on the other's answer", held.map((c) => [c.id, c.began]));
  w.driveHolds(null);
  gate.splice(0).forEach((g) => g.ok());
  page = await opening;
  await toPicture(page);
  await listedN(page);
  await idle(page);
  await frames(page);
  const tops = await settledTops(page);
  check(tops.length === 1, "nothing moves once the list is shown: the chips stand at one place from their first frame to the last", tops);
  check(!(await panel(page)).tags.length && !(await panel(page)).hidden.length, "with no tag in the study the tags pane lists none", await panel(page));
  check(w.driveCalls().some((c) => c.fields === "name" && c.id === A.id) && !w.driveCalls().some((c) => c.fields === "name" && !c.batched), "the folders' names are asked for together, none in a request of its own", w.driveCalls().filter((c) => c.fields === "name").map((c) => [c.id, !!c.batched]));
  // no model's file is read to list the rows; each summary once
  check(!Object.values(models).flatMap((m) => downloads(m.id)).length, "no model's file was requested: counts, last edits and drawings come from the summaries", Object.values(models).flatMap((m) => downloads(m.id)).map((c) => c.id));
  check([sumA, sumB].every((s) => downloads(s.id).length === 1), "each folder's summary was read once", [sumA, sumB].map((s) => downloads(s.id).length));
  await page.mouse.wheel(0, 2000);
  await idle(page);
  check(!Object.values(models).flatMap((m) => downloads(m.id)).length, "nor after scrolling");

  await is(page, [], "nothing selected at first: every card has a checkbox, and there is no bar at the list's foot");
  check(!(await page.isVisible("#detail-pane .detail.one")), "with no image selected the detail pane holds no facts");
});

await chapter("each card says what its image has", async () => {
  // one row each image, and no file the page keeps is a row or counted
  const all = await rows(page);
  check((await names(page)).join() === "a1.png,a2.png,a3.png,a4.png,b1.png,b2.png", "one row an image, folder by folder: no model, summary or index file is a row", await names(page));
  check(await look(page, () => !document.querySelector("#data-tree, #folder-items, #folder-box, #image-panel, #tags-box, #setup-side")), "the old grid, tree and side boxes are gone");

  // what a card holds, anchored at its edges, its optional items inward
  const by = Object.fromEntries(all.map((r) => [r.name, r]));
  check(all.every((r) => r.pic), "each card holds its thumbnail", all.map((r) => [r.name, r.pic]));
  check(by["a1.png"].lock === "model" && by["a2.png"].lock === "locked" && by["b1.png"].lock === "model" && !by["a3.png"].lock && !by["b2.png"].lock,
    "the model's icon shows on the cards with a model, locked for the owner's lock", all.map((r) => [r.name, r.lock]));
  check(by["a1.png"].edited === models.a1.modified && by["a2.png"].edited === models.a2.modified && by["b1.png"].edited === models.b1.modified,
    "the model's last-edited time is the listing's date of its file", all.map((r) => [r.name, r.edited]));
  check(by["a1.png"].count === "3" && by["a2.png"].count === "7" && by["b1.png"].count === "11", "the count is the study's first measure, from the summary", all.map((r) => [r.name, r.count]));
  check(!by["a3.png"].edited && !by["a3.png"].count && !by["b2.png"].edited && !by["b2.png"].count, "an image with no model has no count and no last-edited", [by["a3.png"], by["b2.png"]]);
  check(by["a1.png"].drawing === 1 && by["a2.png"].drawing === 2 && by["b1.png"].drawing === 0 && by["a3.png"].drawing === 0, "the model is drawn over the thumbnail from the summary's data: a dot a mark", all.map((r) => [r.name, r.drawing]));
  const dot = await look(page, (of) => { const s = document.querySelector(`#images-rows .img-row[data-id="${of}"] .pic svg.drawing`), c = s.querySelector("circle:nth-of-type(2)"); return [s.getAttribute("viewBox"), c.getAttribute("cx"), c.getAttribute("cy")]; }, id("a2.png"));
  check(dot.join() === "0 0 80 60,40,30", "a drawn dot sits where the model put it, in the image's own extent", dot);
  const edges = await look(page, () => [...document.querySelectorAll("#images-rows .img-row")].map((r) => {
    const box = r.getBoundingClientRect(), pic = r.querySelector(".pic").getBoundingClientRect(), store = r.querySelector("a.in-store").getBoundingClientRect();
    return [Math.round(pic.left - box.left), Math.round(box.right - store.right)];
  }));
  check(new Set(edges.map((e) => e[0])).size === 1 && new Set(edges.map((e) => e[1])).size === 1 && edges.every(([l, r]) => l < 80 && r < 40),
    "the thumbnail and Show in Drive sit at the same places on every card, with or without a model", edges);
  const link = new URL(by["a1.png"].open);
  check(link.pathname === new URL("teststudy", page.url()).pathname && link.hash.length > 1, "Open on the study page leads to the study page, at an address for the image", by["a1.png"].open);
  const icons = await look(page, () => [...document.querySelector("#images-rows .img-row").querySelectorAll("a.open-page, a.in-store")]
    .map((a) => ({ label: a.getAttribute("aria-label"), help: a.dataset.help, target: a.target, rel: a.rel, words: a.textContent.trim() })));
  check(icons.length === 2 && icons[0].label === "Open on the study page" && icons[1].label === "Show in Drive" && icons.every((a) => a.help === a.label && a.target === "_blank" && /noopener/.test(a.rel) && !a.words),
    "the card's two icon links, Open on the study page and Show in Drive, each named and explained, open a new page", icons);
  check(by["a1.png"].store === remote(rec["a1.png"].id), "Show in Drive is the image's own address in Drive", by["a1.png"].store);
  // a press of Show in Drive asks the store for nothing: the new page it would open is kept from opening
  const callsBefore = w.driveCalls().length;
  await look(page, () => addEventListener("click", (e) => { if (e.target.closest?.("a.in-store")) e.preventDefault(); }, { capture: true, once: true }));
  await page.click(`${card("a1.png")} a.in-store`);
  check(w.driveCalls().length === callsBefore, "pressing Show in Drive makes no call to Drive", w.driveCalls().slice(callsBefore));

  // the rail's folders, each with its progress; one chosen brings its heading to the list's top, every image still listed
  const rail = () => look(page, () => [...document.querySelectorAll("#rail-folders [data-folder]")].map((b) => ({ id: b.dataset.folder, name: b.querySelector(".name").textContent, now: b.querySelector("[role=progressbar]")?.getAttribute("aria-valuenow"),
    max: b.querySelector("[role=progressbar]")?.getAttribute("aria-valuemax") })));
  const stands = await rail();
  check(stands.map((s) => [s.name, s.now, s.max].join()).join("|") === "Slides,1,4|Fields,0,2|Cohorts,0,0|Day 1,0,0", "the rail lists the folders under Images & Models, each with a bar of locked over images", stands);
  // the list fills the view's height; a folder's heading stays at the list's top as its images scroll under it
  await page.setViewportSize({ width: 1400, height: 900 });
  await idle(page);
  const fill = await look(page, () => ({ rows: document.querySelector("#images-rows").getBoundingClientRect().bottom, pane: document.querySelector("#list-pane").getBoundingClientRect().bottom }));
  check(Math.abs(fill.pane - fill.rows) <= 8, "the list fills its pane's height", fill);
  // the list's settings are the tags pane's now; the Study index silent while all is well; each folder's access and previews
  const gone = await look(page, () => ["#study-set", "#study-group", "#study-hide-add", ".folder-tags .tags-add", "#study-set-title"].filter((s) => document.querySelector(s)));
  check(!gone.length, "no Study images box, Group Load by, Hide images tagged or a folder's tag field", gone);
  const index = await look(page, () => { const c = document.querySelector("#images-count"); return { line: document.querySelector("#data-index").checkVisibility(), said: document.querySelector("#data-index").textContent, help: c.dataset.help ?? null, underline: getComputedStyle(c).borderBottomStyle, focus: c.tabIndex }; });
  check(!index.line && /^Study index: 6 images, (up to date|written now)\.$/.test(index.said) && index.help === null && index.underline === "none" && index.focus === -1,
    "while all is well nothing is said of the Study index, and the image count is plain text", index);
  const ticks = await look(page, () => ["#batch-all", "#images-rows .pick", "#images-rows .pick-folder"].map((s) => { const r = document.querySelector(s).getBoundingClientRect(); return [r.width, r.height]; }));
  check(ticks.every(([w, h]) => w === 18 && h === 18), "the list's checkboxes are 18 px", ticks);
  const heads = await look(page, () => Object.fromEntries([...document.querySelectorAll("#images-rows .folder-head")].map((h) => [h.dataset.id, { access: h.querySelector(".access")?.textContent ?? null, update: !!h.querySelector(".update-previews") }])));
  check(heads[A.id].access === null && heads[B.id].access === "View only", "a folder the page may write shows no access badge, one it may only view says View only", heads);
  check(!heads[A.id].update && !heads[B.id].update, "with every summary up to date and nothing to preview, no folder offers Update previews", heads);
  const menu = await look(page, (id) => [...document.querySelectorAll(`#images-rows .folder-head[data-id="${id}"] .folder-menu .pop .item`)].map((i) => i.textContent.trim() + (i.disabled ? " (off)" : "")), A.id);
  check(menu.join("|") === "Update previews (off)|Show in Drive", "a folder's ⋯ menu: Update previews, off with nothing to do, and Show in Drive", menu);
  // each line fits the menu
  await page.click(`${head(A.id)} .folder-menu > summary`);
  const lines = await look(page, (s) => {
    const p = document.querySelector(`${s} .folder-menu .pop`), r = p.getBoundingClientRect();
    return [...p.querySelectorAll(".item")].map((b) => {
      const q = document.createRange(); q.selectNodeContents(b);
      const text = q.getBoundingClientRect();
      return { text: b.textContent, in: text.left >= r.left && text.right <= r.right, whole: b.scrollWidth <= b.clientWidth };
    });
  }, head(A.id));
  check(lines.length === 2 && lines.every((l) => l.in && l.whole), "each line of the folder's menu lies whole inside the menu", lines);
  await page.keyboard.press("Escape");

  await page.setViewportSize({ width: 1400, height: 420 });
  await act(page, () => { const r = document.querySelector("#images-rows"); r.scrollTop = 0; });
  await act(page, (id) => { const r = document.querySelector("#images-rows"), c = document.querySelector(`#images-rows .img-row[data-id="${id}"]`); r.scrollTop += c.getBoundingClientRect().top - r.getBoundingClientRect().top; }, id("a3.png"));
  await frames(page);
  const stuck = await look(page, (sel) => ({ head: Math.round(document.querySelector(sel).getBoundingClientRect().top), list: Math.round(document.querySelector("#images-rows").getBoundingClientRect().top),
    scrolled: document.querySelector("#images-rows").scrollTop }), head(A.id));
  check(stuck.scrolled > 0 && Math.abs(stuck.head - stuck.list) <= 1, "scrolled inside a folder, its heading stands at the list's top", stuck);

  await page.click(`#rail-folders [data-folder="${B.id}"]`);
  await page.waitForFunction((sel) => Math.abs(document.querySelector(sel).getBoundingClientRect().top - document.querySelector("#images-rows").getBoundingClientRect().top) <= 2, head(B.id));
  check((await names(page)).length === 6, "choosing a folder brings its heading to the list's top, every folder's images still listed", await names(page));
  // pressed while its heading is held at the top, its images scrolled past, it brings them back to their start
  await act(page, () => { document.querySelector("#images-rows").scrollTop = 189; });
  const down = await look(page, () => document.querySelector("#images-rows").scrollTop);
  await page.click(`#rail-folders [data-folder="${A.id}"]`);
  await orMissed(page.waitForFunction(() => document.querySelector("#images-rows").scrollTop < 60));
  const back = await look(page, () => document.querySelector("#images-rows").scrollTop);
  check(down > 100 && back < 60, "a folder pressed in the rail, its images scrolled past, scrolls them back to their start", { down, back });
  await page.setViewportSize({ width: 1400, height: 900 });
});

await chapter("an image chosen shows in the detail pane", async () => {
  const rects = () => look(page, () => [...document.querySelectorAll("#images-rows .img-row")].map((c) => { const r = c.getBoundingClientRect(); return [c.dataset.id, Math.round(r.top), Math.round(r.left), Math.round(r.width), Math.round(r.height)].join(); }));
  // a card in full view, so that the click itself scrolls nothing
  const last = id("a3.png");
  await act(page, () => { document.querySelector("#images-rows").scrollTop = 0; });
  const was = await rects();
  await page.click(`${card("a3.png")} .label .name`);
  await frames(page);
  check(JSON.stringify(await rects()) === JSON.stringify(was) && await look(page, (id) => document.querySelector("#detail-pane .detail.one")?.dataset.for === id, last),
    "a card selected shows in the detail pane, and no card moves", { was, now: await rects() });

  const lockLinks = (p) => look(p, () => document.querySelectorAll("#detail-pane a.lock-link").length);
  check(await lockLinks(page) === 0, "an image with no model, selected, offers no Lock");
  const copyLinks = (p) => look(p, () => [...document.querySelectorAll("#detail-pane a.copy-link")].map((a) => new URL(a.href).hash));
  const noModel = await copyLinks(page);
  check(noModel.length === 1 && !/model/.test(noModel[0]), "and only its own address to copy, none with its model", noModel);
  // a tall image selected shows whole in the detail pane: its picture inside the box, its shape kept
  await page.click(`${card("b1.png")} .label .name`);
  await page.waitForFunction(() => document.querySelector("#detail-pane .detail.one .detail-pic img")?.complete);
  const whole = await look(page, () => {
    const box = document.querySelector("#detail-pane .detail-pic").getBoundingClientRect(), img = document.querySelector("#detail-pane .detail-pic img");
    const r = img.getBoundingClientRect(), k = Math.min(r.width / img.naturalWidth, r.height / img.naturalHeight);
    // the painted picture: object-fit contain draws it at k, centred in the element
    const w = img.naturalWidth * k, h = img.naturalHeight * k, left = r.left + (r.width - w) / 2, top = r.top + (r.height - h) / 2;
    return { inside: left >= box.left - 1 && top >= box.top - 1 && left + w <= box.right + 1 && top + h <= box.bottom + 1, shape: [w / h, img.naturalWidth / img.naturalHeight], painted: [left, top, w, h], box: [box.left, box.top, box.width, box.height] };
  });
  check(whole.inside && Math.abs(whole.shape[0] - whole.shape[1]) < 0.02, "a tall image selected shows whole in the detail pane, its shape kept", whole);
  // the image selected: its card's links lead to the study page, and nothing of the image is read
  const readFrom = w.driveCalls().length, saidBefore = await look(page, () => $("#status").textContent);
  await page.click("#images-rows .img-row .label .name");
  const link = await look(page, () => { const a = document.querySelector("#images-rows .img-row a.open-page"), row = a.closest(".img-row"); return { shown: a.checkVisibility({ visibilityProperty: true }), href: a.href, target: a.target, rel: a.rel, id: row.dataset.id }; });
  const to = link.href ? new URL(link.href) : null;
  check(link.shown && link.id && to?.origin + to?.pathname === new URL("teststudy", page.url()).href && to?.hash === `#${shaOf(link.id)?.slice(0, 7)}` && link.target === "_blank" && /noopener/.test(link.rel),
    "a card's Open on the study page shows, a link opening the study page in a new page at an address for the image", link);
  const previews = w.driveFiles().find((f) => f.parent === w.driveFile(link.id)?.parent && /previews/.test(f.name))?.id;
  const read = w.driveCalls().slice(readFrom).filter((c) => (c.kind === "download" || c.kind === "piece") && [link.id, previews].includes(c.id));
  check(!read.length, "selecting an image reads nothing of the image or its previews", { previews, read });
  check((await page.isVisible("#detail-pane .detail.one")) && !(await page.isVisible("#view")), "the image selected shows in the detail pane and no viewer shows");
  check(!(await look(page, () => !!document.querySelector("#image-dlg, dialog #view"))), "the page has no dialog to show the image in");
  const said = await look(page, () => $("#status").textContent);
  check(said === saidBefore, "the status line tells of no image loaded", [saidBefore, said]);

  // the image selected shows in the detail pane, nothing opened in the list
  const facts = () => look(page, () => {
    const d = document.querySelector("#detail-pane .detail.one"), link = d?.querySelector("a.lock-link");
    return { name: d?.querySelector(".detail-name").textContent ?? null, folder: d?.querySelector("[data-fact=folder]")?.textContent, size: d?.querySelector("[data-fact=size]")?.textContent,
      state: d?.querySelector("[data-fact=state]")?.textContent, link: link && { text: link.textContent.trim(), href: link.href, target: link.target },
      buttons: [...document.querySelectorAll("button")].filter((b) => /^(Lock|Unlock)$/.test(b.textContent.trim())).length, opened: document.querySelectorAll(".img-open, #images-rows [aria-expanded=true]").length };
  });
  await openDetail(page, "a1.png");
  let f = await facts();
  check(f.name === "a1.png" && f.folder === "Slides" && /KB$/.test(f.size || "") && f.state === "Unlocked" && f.opened === 0, "a click shows the image's facts in the detail pane, nothing opened in the list", f);
  check(f.link?.text === "Lock on the study page ↗" && f.link.target === "_blank" && new URL(f.link.href).pathname === new URL("teststudy", page.url()).pathname && f.buttons === 0, "the model's lock is a link to the study page, with no Lock or Unlock button", f.link);
  const n = shaOf(id("a1.png"))?.slice(0, 7);
  check(/^[0-9a-f]{7}$/.test(n) && new URL(f.link.href).hash === `#${n}+model`, "the lock's link is the start of the image's SHA-256 with its model, and no id of the store", f.link.href);
  await page.context().grantPermissions(CLIPBOARD);
  const copies = await look(page, () => [...document.querySelectorAll("#detail-pane a.copy-link")].map((a) => ({ text: a.textContent, hash: new URL(a.href).hash })));
  check(copies.length === 2 && copies[0].hash === `#${n}` && copies[1].hash === `#${n}+model` && copies.every((c) => c.text.endsWith(c.hash)),
    "the detail pane offers a link to the image and one to the image with its model, each showing its address", copies);
  const apart = await look(page, () => { const [a, b] = [...document.querySelectorAll("#detail-pane a.copy-link")].map((x) => x.getBoundingClientRect()); return { gap: b.left - a.right, below: b.top >= a.bottom }; });
  check(apart.below || apart.gap >= 8, "the two links stand apart, never read as one address", apart);
  await page.click("#detail-pane a.copy-link >> nth=1");
  await page.waitForFunction(() => $("#status").textContent === "Link copied.");
  check((await look(page, () => navigator.clipboard.readText())) === new URL(f.link.href).href, "a click copies the link to the clipboard, the status line saying Link copied.");
  await openDetail(page, "b1.png");
  check((await facts()).name === "b1.png", "a click on another card shows that one instead", await facts());
  // a clipboard that refuses is told on the status line as an error: where the engine refuses a write with its permission
  // taken away (Firefox and WebKit let a click write whatever is granted)
  if (CLIPBOARD.includes("clipboard-write")) {
    await page.context().clearPermissions();
    await page.click("#detail-pane a.copy-link >> nth=0");
    await page.waitForFunction(() => $("#status").textContent === "Could not copy the link." && $("#status").classList.contains("err"));
    check(true, "a clipboard that refuses is told as an error on the status line: Could not copy the link.");
  }

  await clear(page);
});

await chapter("images selected as a file list selects them", async () => {
  // a plain click selects that card alone
  await click(page, "a2.png");
  await is(page, ["a2.png"], "a click selects the card: aria-selected, its checkbox ticked, the detail pane shows it");
  check(JSON.stringify(await actions(page)) === JSON.stringify(["Hidden from members", "Request a model"]), "the detail pane offers Hidden from members and Request a model", await actions(page));
  await click(page, "a3.png");
  await is(page, ["a3.png"], "a click on another card selects it alone");

  // Ctrl-click adds, and again removes
  await click(page, "a1.png", ["Control"]);
  await is(page, ["a1.png", "a3.png"], "a Ctrl-click adds a card to the selection");
  await click(page, "a1.png", ["Control"]);
  await is(page, ["a3.png"], "a Ctrl-click again takes it off");

  // Shift-click: a range from the card clicked before
  await click(page, "a1.png");
  await click(page, "a4.png", ["Shift"]);
  await is(page, ["a1.png", "a2.png", "a3.png", "a4.png"], "a click on the 1st then a Shift-click on the 4th selects all four");
  check((await shown(page)).folders[A.id] === "all" && (await shown(page)).folders[B.id] === "none", "the first folder's checkbox checked, the second's not", (await shown(page)).folders);
  await click(page, "a3.png");
  await click(page, "b1.png", ["Shift"]);
  await is(page, ["a3.png", "a4.png", "b1.png"], "a Shift-click across a folder's heading selects the cards between, the heading skipped");
  const across = await shown(page);
  check(across.folders[A.id] === "some" && across.folders[B.id] === "some" && across.all === "some", "each folder's checkbox and Select all show a part selected", across);

  // a checkbox toggles its card without clearing the others
  await page.click(pickOf("b2.png"));
  await is(page, ["a3.png", "a4.png", "b1.png", "b2.png"], "a card's checkbox adds it, the others kept");
  check((await shown(page)).folders[B.id] === "all", "with both its images selected the second folder's checkbox is checked", (await shown(page)).folders);
  await page.click(pickOf("a3.png"));
  await is(page, ["a4.png", "b1.png", "b2.png"], "a card's checkbox again takes it off, the others kept");

  // a folder's checkbox: every image of it, then none
  await page.click(`${head(A.id)} .pick-folder`);
  await is(page, ["a1.png", "a2.png", "a3.png", "a4.png", "b1.png", "b2.png"], "a folder's checkbox selects its images, the others kept");
  await page.click(`${head(B.id)} .pick-folder`);
  await is(page, ["a1.png", "a2.png", "a3.png", "a4.png"], "a checked folder's checkbox lets its images go");
  check((await shown(page)).folders[B.id] === "none", "and is unchecked", (await shown(page)).folders);

  // a Shift-click on a checkbox after a folder's checkbox keeps what the folder's checkbox selected
  await clear(page);
  await page.click(`${head(B.id)} .pick-folder`);
  await page.click(pickOf("a3.png"), { modifiers: ["Shift"] });
  await is(page, ["a3.png", "b1.png", "b2.png"], "a Shift-click on a checkbox after a folder's checkbox adds that card, the folder's images kept");
  await page.click(pickOf("a1.png"), { modifiers: ["Shift"] });
  await is(page, ["a1.png", "a2.png", "a3.png", "b1.png", "b2.png"], "and a Shift-click on another runs the range from it, the folder's images kept");

  // Select all follows the chip: the images listed
  await clear(page);
  await is(page, [], "Esc lets the selection go");
  await page.click('#images-chips [data-chip="locked"]');
  await page.click("#batch-all");
  await is(page, ["a2.png"], "with the Locked chip on, Select all selects the one image listed");
  await page.click('#images-chips [data-chip="all"]');
  await is(page, ["a2.png"], "the selection survives the chip's change");
  check((await shown(page)).all === "some", "Select all shows a part of the images listed selected", await shown(page));
  await page.click("#batch-all");
  await is(page, ["a1.png", "a2.png", "a3.png", "a4.png", "b1.png", "b2.png"], "Select all selects every image listed");
  await page.click("#batch-all");
  await is(page, [], "Select all again lets them go");

  // a filter takes what it no longer lists out of the selection: what the bar counts is what is listed, and what is acted on
  await page.click("#batch-all");
  await page.click('#images-chips [data-chip="none"]');
  await is(page, ["a3.png", "a4.png", "b2.png"], "the No model chip on, the images with a model leave the selection with the list");
  await page.click('#images-chips [data-chip="all"]');
  await is(page, ["a3.png", "a4.png", "b2.png"], "and the chip back on All, they are not selected again");
  await page.click('#images-chips [data-chip="locked"]');
  await is(page, [], "the Locked chip on, none of the selected images is listed and nothing stays selected");
  await page.click('#images-chips [data-chip="all"]');
  await page.click("#batch-all");
  await page.click('#images-chips [data-chip="locked"]');
  await is(page, ["a2.png"], "every image selected, the Locked chip on: the detail pane shows the one image listed");
  await page.click('#images-chips [data-chip="all"]');
  await clear(page);

  await page.click('#images-chips [data-chip="none"]');
  // chips by model state
  const names = async () => (await listed(page)).map((r) => r.name);
  check(JSON.stringify((await chips(page)).map((c) => c.slice(0, 2))) === JSON.stringify([["all", 6], ["locked", 1], ["unlocked", 2], ["none", 3]]), "chips All, Locked, Unlocked, No model count 6, 1, 2, 3", await chips(page));

  for (const [chip, want] of [["locked", "a2.png"], ["unlocked", "a1.png,b1.png"], ["none", "a3.png,a4.png,b2.png"], ["all", "a1.png,a2.png,a3.png,a4.png,b1.png,b2.png"]]) {
    await page.click(`#images-chips button[data-chip="${chip}"]`);
    check((await names()).join() === want && (await chips(page)).filter((c) => c[2] === "true").map((c) => c[0]).join() === chip, `the ${chip} chip shows ${want}`, await names());
  }
});

await chapter("the list filtered by name", async () => {
  // the name filter over the list: a part of the name, in either case, * standing for anything, lists as the chips do, together with
  // them; the chips count what it lists, a folder it empties goes, and the selection, Select all, a tag and a folder's checkbox act on what is left
  const filter = (p, text) => p.fill("#images-filter", text);
  const names = async (p) => (await listed(p)).map((c) => c.name).join();
  const counts = (p) => look(p, () => [...document.querySelectorAll("#images-chips .n")].map((n) => +n.textContent).join());
  const heads = (p) => look(p, () => [...document.querySelectorAll("#images-rows .folder-head")].filter((h) => h.checkVisibility()).map((h) => h.dataset.id).join());
  await page.click("#batch-all");
  await filter(page, "B");
  check(await names(page) === "b1.png,b2.png" && await heads(page) === [B.id, C.id].join(), "a part of a name typed, in the other case, lists the images whose name holds it, and of the folders with images theirs alone, one holding folders kept", [await names(page), await heads(page)]);
  await is(page, ["b1.png", "b2.png"], "the images it takes out of the list leave the selection, as with a chip");
  await filter(page, "2.p");
  check(await names(page) === "a2.png,b2.png" && await counts(page) === "2,1,0,1", "the dot is a dot, and the chips count the images the name lists", [await names(page), await counts(page)]);
  await is(page, ["b2.png"], "the selection narrows with what is typed");
  await page.click('#images-chips [data-chip="locked"]');
  check(await names(page) === "a2.png" && await counts(page) === "2,1,0,1", "a chip and a name together list the images both let through", [await names(page), await counts(page)]);
  await page.click('#images-chips [data-chip="all"]');
  await filter(page, " a*g ");
  await page.click("#batch-all");
  await is(page, ["a1.png", "a2.png", "a3.png", "a4.png"], "* stands for anything, spaces around are no part of it, and Select all selects what is listed");
  await clear(page);
  await filter(page, "1");
  await page.click("#tags-pane .tag-none");
  await is(page, ["a1.png", "b1.png"], "a click in the tags pane selects its images among those listed");
  await clear(page);
  await page.click(`${head(A.id)} .pick-folder`);
  await is(page, ["a1.png"], "a folder's checkbox selects its images listed");
  await filter(page, "nothing-has-this");
  check(await names(page) === "" && await counts(page) === "0,0,0,0", "a name no image has lists none", [await names(page), await counts(page)]);
  await is(page, [], "and nothing stays selected");
  // folders tell nothing of a name no image has: with an empty folder's heading left out, only the words
  const none = await look(page, () => ({ heads: [...document.querySelectorAll("#images-rows .folder-head")].filter((h) => h.checkVisibility()).length,
    says: document.querySelector("#images-nomatch").checkVisibility() && document.querySelector("#images-nomatch").textContent }));
  check(none.heads === 0 && none.says === "No images match.", "the list reads No images match., with no folder's heading", none);
  await page.focus("#images-filter");
  await page.keyboard.press("Escape");
  check(await look(page, () => document.querySelector("#images-filter").value) === "" && await counts(page) === "6,1,2,3", "Esc in it clears it, every image listed again", await counts(page));
  await is(page, [], "with none selected again");
  const x = "#images-filter-clear";
  check(!(await page.isVisible(x)), "with nothing typed the field has no ×");
  await filter(page, "b1");
  await page.click(pickOf("b1.png"));
  check(await page.isVisible(x), "with a name typed the × stays, the keyboard elsewhere");
  await page.click(x);
  check(await look(page, () => document.querySelector("#images-filter").value === "" && document.activeElement?.id === "images-filter") && await counts(page) === "6,1,2,3" && !(await page.isVisible(x)),
    "the × clears the field, lists every image, goes, and leaves the keyboard in the field", await counts(page));
  await is(page, ["b1.png"], "and what was selected stays selected");
  await clear(page);
});

await chapter("models asked for, and images hidden from members", async () => {
  const asking = w.driveWrites().length;
  // the selection survives a rail folder's click, and the bar shows inside the window with the list at its end
  await click(page, "a1.png"); await click(page, "b2.png", ["Control"]);
  await page.click(`#rail-folders [data-folder="${B.id}"]`);
  await is(page, ["a1.png", "b2.png"], "a folder of the rail chosen scrolls to it and keeps the selection");
  // Request a model: a locked image in the selection holds it back; without it, each entry flagged in one write
  const request = '#detail-pane .request-model';
  check(await look(page, (sel) => !document.querySelector(sel).disabled, request), "Request a model offered with no locked image selected");
  check(await look(page, (sel) => document.querySelector(sel).closest("[data-help]")?.dataset.help, request) === "Marks the images as Wanted in the members' list. It runs nothing.",
    "its help says what it does, and that it runs nothing");
  await click(page, "a2.png", ["Control"]);
  check(await look(page, (sel) => document.querySelector(sel).disabled, request), "a locked image selected holds Request a model back");
  await click(page, "a2.png", ["Control"]);
  await page.click(request);
  check(replaces(asking) === 1 && !w.driveWrites().some(([, n]) => /\.needs_gt$/.test(n)), "in one write of the index, and no marker file", w.driveWrites().slice(asking));
  check(entries()["a1.png"]?.requested === true && entries()["b2.png"]?.requested === true && !entries()["a3.png"]?.requested, "Request a model flags each selected image's index entry", entries());
  await is(page, ["a1.png", "b2.png"], "the selection kept once the write is done");
  const wanted = await look(page, () => [...document.querySelectorAll("#images-rows .img-row.wanted")].filter((r) => r.querySelector(".strip")?.textContent === "Wanted").map((r) => r.querySelector(".label .name").textContent).sort().join());
  check(wanted === "b2.png", "and the card of the one with no model reads Wanted, as the members' Open Image shows an image whose ground truth is wanted", wanted);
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
    check(fit.length === 1 && fit.every((f) => f.inside), `and in a window ${width} px wide the word is whole inside its strip`, fit);
    check(fit.every((f) => f.full), `and in a window ${width} px wide the strip runs the card's whole height`, fit);
  }
  await page.setViewportSize(wideWindow);
  // a flag on each image, ticked where every image selected is requested, part-ticked where some are, and taken back by unticking it
  const flagOf = (p) => look(p, (sel) => { const b = document.querySelector(sel); return b.indeterminate ? "some" : b.checked ? "all" : "none"; }, request);
  check(await flagOf(page) === "all", "Request a model is ticked where every image selected is requested", await flagOf(page));
  await click(page, "a3.png", ["Control"]);
  check(await flagOf(page) === "some", "and part-ticked where only some are", await flagOf(page));
  await click(page, "a3.png", ["Control"]);
  await page.click(request);
  const unasked = entries();
  check(!("requested" in unasked["a1.png"]) && !("requested" in unasked["b2.png"]) && await flagOf(page) === "none", "unticking it takes the request back off each selected image's index entry", unasked);
  await page.click(request);
  check(await flagOf(page) === "all", "and ticking it again asks once more", await flagOf(page));

  // Hidden from members: a property of each selected image, no tag and no hide rule
  const hiddenBox = "#detail-pane .image-hidden";
  const boxState = (p) => look(p, (sel) => { const b = document.querySelector(sel); return b.indeterminate ? "some" : b.checked ? "all" : "none"; }, hiddenBox);
  check(await boxState(page) === "none", "with no selected image hidden the box is clear");
  await click(page, "a3.png");
  await page.check(hiddenBox);
  let kept = tagsOf();
  check(kept?.images?.[rec["a3.png"].id]?.hidden === true && !(root.study().hide || []).length && !(kept?.images?.[rec["a3.png"].id]?.tags || []).length,
    "Hidden from members marks the image hidden in its record, with no tag and no hide rule", { hide: root.study().hide, kept });
  check(entries()["a3.png"].hidden === true && !entries()["a1.png"].hidden, "and its index entry hidden, the others not", entries());
  check(/^Hid 1 image from members\./.test(await page.textContent("#status")), "it says it hid the image", await page.textContent("#status"));
  check(await look(page, (n) => document.querySelector(`#images-rows .img-row[data-id="${n}"]`).dataset.hidden === "true", rec["a3.png"].id), "and its card shows it hidden");
  await click(page, "a1.png", ["Control"]);
  check(await boxState(page) === "some", "one hidden and one not selected: the box shows a part");
  await page.check(hiddenBox);
  kept = tagsOf();
  check(kept.images[rec["a1.png"].id]?.hidden === true && kept.images[rec["a3.png"].id]?.hidden === true, "checked, it hides them both", kept);
  await page.uncheck(hiddenBox);
  kept = tagsOf();
  check(!kept.images[rec["a1.png"].id] && !kept.images[rec["a3.png"].id] && !indexDoc().images.some((e) => e.hidden), "cleared, neither is hidden, and their records go with nothing left in them", kept);
  check(entries()["a1.png"].requested === true && entries()["b2.png"].requested === true, "a model asked for survives the index being rebuilt by another change", entries());
});

await chapter("the images tagged", async () => {
  let k = w.driveWrites().length;
  await select(page, ["a1.png", "a2.png"]);
  await addInDetail(page, "group:sick");
  let t = tagsOf(), e = entries();
  check(replaces(k) === 1, "a tag added to two images is one write of the index file", w.driveWrites().slice(k));
  check(["a1.png", "a2.png"].every((n) => same(t.images[id(n)], { tags: ["group:sick"] }) && same(e[n].tags, ["group:sick"])), "the file and the index entries hold the tag on both images", { t: t.images, e });
  check(await page.inputValue("#detail-pane .tags-add") === "", "the field is cleared once it is saved");
  await openDetail(page, "a3.png");
  await addInDetail(page, "group:wild-type");
  await openDetail(page, "a2.png");
  await addInDetail(page, "cohort:b");
  await flipKind(page, "cohort:b");
  // the tags with their counts, flat; the hidden tags under a heading of their own; each row a pick, a pencil, a bin and an eye, and no menu
  const first = await panel(page);
  check(same(first.tags, ["group:sick 2", "group:wild-type 1"]) && same(first.hidden, ["cohort:b 1"]) && first.title,
    "the pane lists the tags flat with their counts, and the hidden tags apart under their own heading", first);
  const parts = await look(page, () => [...document.querySelectorAll("#tags-pane .tag-row[data-tag]")].map((r) => [...r.children].map((c) => c.className).join(" ")));
  check(parts.every((x) => x === "tag-pick tag-tool tag-rename tag-tool tag-take-off tag-tool tag-kind") && !(await page.locator("#tags-pane details, #tags-pane .tag-menu").count()),
    "each row is the tag, its pencil, its bin and its eye, with no ⋯ menu", parts);
  const eyes = await look(page, () => [...document.querySelectorAll("#tags-pane .tag-kind")].map((b) => `${b.closest(".tag-row").dataset.tag} ${b.getAttribute("aria-pressed")} ${b.getAttribute("aria-label")}`));
  check(same(eyes, ["group:sick false Make group:sick hidden", "group:wild-type false Make group:wild-type hidden", "cohort:b true Make cohort:b a tag members see"]),
    "the eye makes a tag hidden, and is pressed on a hidden tag", eyes);
  check(await look(page, () => document.querySelector("#tags-list .tag-untagged .n")?.textContent === "3"), "No tags counts the three images carrying none");

  // a click on a tag selects its images; with Ctrl, beside the selection; No tags selects the images carrying none
  await page.click(`${tagRow("group:sick")} .tag-pick`);
  check(same(await selected(page), ["a1.png", "a2.png"]), "a click on a tag selects its images", await selected(page));
  await page.click(`${tagRow("group:wild-type")} .tag-pick`, { modifiers: ["Control"] });
  check(same(await selected(page), ["a1.png", "a2.png", "a3.png"]), "Ctrl and a click adds a tag's images to the selection", await selected(page));
  await page.click("#tags-pane .tag-none");
  check(same(await selected(page), ["a4.png", "b1.png", "b2.png"]), "No tags selects the images carrying none", await selected(page));
  await page.click(`${tagRow("cohort:b", "hidden_tags")} .tag-pick`);
  check(same(await selected(page), ["a2.png"]), "a hidden tag's click selects its images too", await selected(page));
  // a tag clicked again: the selection it makes is the one already made, so the detail pane keeps what it shows, never drawn anew
  await page.click(`${tagRow("group:sick")} .tag-pick`);
  const shown = await page.waitForSelector("#detail-pane > .detail", { state: "attached" });
  await page.click(`${tagRow("group:sick")} .tag-pick`);
  check(await look(page, (d) => d.isConnected, shown), "a tag's click that selects what is selected keeps the detail pane as it was");

  // two selected: the tags on all and on some
  await openDetail(page, "b1.png");
  await addInDetail(page, "stained");
  await page.click(pickOf("b2.png"));
  const both = () => look(page, () => ({ head: document.querySelector("#detail-pane .detail.many .detail-name")?.textContent,
    all: [...document.querySelectorAll("#detail-pane .on-all .tag-chip")].map((c) => c.dataset.tag), some: [...document.querySelectorAll("#detail-pane .on-some .tag-chip")].map((c) => c.textContent.replace(/\s+/g, " ").trim()) }));
  let many = await both();
  check(many.head === "2 images" && !many.all.length && many.some.length === 1 && /^stained 1 of 2/.test(many.some[0]), "two selected: the pane says 2 images, and a tag one of them holds is on some, 1 of 2", many);
  // the tag and its count stand apart: a gap between the tag's last letter and the count's first digit
  const gap = await look(page, () => {
    const chip = document.querySelector("#detail-pane .on-some .tag-chip"), of = chip.querySelector(".of"), word = [...chip.childNodes].find((n) => n.nodeType === 3 && n.textContent.trim());
    const at = (node, from, to) => { const r = document.createRange(); r.setStart(node, from); r.setEnd(node, to); return r.getBoundingClientRect(); };
    const digit = of.firstChild.textContent.search(/\d/);
    return at(of.firstChild, digit, digit + 1).left - at(word, word.textContent.length - 1, word.textContent.length).right;
  });
  check(gap >= 2, "on some, the tag and its count stand apart", gap);
  const headings = () => look(page, () => [...document.querySelectorAll("#detail-pane h4")].map((h) => h.textContent));
  check(JSON.stringify(await headings()) === '["On some"]', "with no tag on all of them, only On some is headed", await headings());
  k = w.driveWrites().length;
  await page.click("#detail-pane .on-some .give-rest");
  many = await both();
  check(many.all.join() === "stained" && !many.some.length && replaces(k) === 1, "+ gives it to the rest, in one write: then it is on all", many);
  check(JSON.stringify(await headings()) === '["Tags on all 2"]', "with nothing on some, no On some heading stands over nothing", await headings());
  // the eye makes a tag hidden: one save, every record holding it moves it to hidden_tags, the index entries lose it, and it lists under
  // Hidden tags; pressed again it is a tag members see again
  k = w.driveWrites().length;
  await flipKind(page, "stained");
  t = tagsOf(); e = entries();
  check(replaces(k) === 1 && ["b1.png", "b2.png"].every((n) => t.images[id(n)].hidden_tags?.includes("stained") && !t.images[id(n)].tags?.includes("stained") && !e[n].tags.includes("stained")),
    "the eye moves the tag to the hidden tags on every image, in one write, out of the index entries", { t: t.images, e });
  check((await panel(page)).hidden.includes("stained 2") && !(await panel(page)).tags.some((r) => r.startsWith("stained")), "the pane lists it under Hidden tags", await panel(page));
  check(/^Made stained a hidden tag\./.test(await page.textContent("#status")), "the status line says so", await page.textContent("#status"));
  await flipKind(page, "stained", "hidden_tags");
  t = tagsOf();
  check(["b1.png", "b2.png"].every((n) => t.images[id(n)].tags?.includes("stained") && !t.images[id(n)].hidden_tags?.includes("stained")), "pressed again, it is a tag members see on them all", t.images);
  await flipKind(page, "stained");

  // a tag the study holds keeps its kind: typed into one image's field it is added as the hidden tag it is
  await openDetail(page, "a3.png");
  await addInDetail(page, "stained");
  check(tagsOf().images[id("a3.png")].hidden_tags?.includes("stained") && !tagsOf().images[id("a3.png")].tags?.includes("stained"), "a held hidden tag typed is added as a hidden tag", tagsOf().images[id("a3.png")]);
  check(same(await shownTags(page), ["group:wild-type", "hidden stained"]), "the field shows the tag and, marked off the page, the hidden tag, inside it", await shownTags(page));
  check(!(await page.locator("#detail-pane .tags-add-hidden, #detail-pane input[type=checkbox]:not(.image-hidden, .request-model)").count()), "the pane has no Hidden tag box");

  // a save that fails says so in the pane's line, as an error, and keeps what was typed; once the store is back, Enter saves
  w.driveDown();
  await expecting(/Failed to fetch|ERR_FAILED|not saved|Not saved/i, async () => {
    await addInDetail(page, "late");
    await page.waitForFunction(() => document.querySelector("#detail-pane .tags-msg")?.textContent);
  });
  const failed = await look(page, () => ({ text: document.querySelector("#detail-pane .tags-add").value, msg: document.querySelector("#detail-pane .tags-msg").textContent,
    err: document.querySelector("#detail-pane .tags-msg").classList.contains("err") }));
  check(failed.text === "late" && /^Not saved to Google Drive: /.test(failed.msg) && failed.err, "a failed save says so in the pane's error line, keeping the tag typed", failed);
  // a line below the pane's fold says nothing to the person who typed
  const sees = () => look(page, () => { const m = document.querySelector("#detail-pane .tags-msg"), r = m.getBoundingClientRect(), hit = document.elementFromPoint(r.left + 4, r.bottom - 4);
    return { seen: hit === m, line: [r.top, r.bottom], pane: document.querySelector("#detail-pane").getBoundingClientRect().bottom }; });
  await page.setViewportSize({ width: 1400, height: 900 });
  check((await sees()).seen, "the line is in view in a laptop's window, the pane not scrolled", await sees());
  w.driveDown(false);
  await page.press("#detail-pane .tags-add", "Enter");
  check(tagsOf().images[id("a3.png")].tags.includes("late"), "once the store is back, Enter saves", tagsOf().images[id("a3.png")]);

  // the pencil: a refused name says why in the dialog; group:sick to group:ill in one save, no hide rule anywhere
  await tagTool(page, "group:sick", "rename");
  await answerTagDialog(page, { text: "group:ill!" });
  check(await look(page, () => document.querySelector("#tag-dlg").open && document.querySelector("#tag-dlg-msg").textContent === "A tag is words of letters and digits joined by hyphens or colons, like damaged-slide or group:sick."),
    "a name the parser refuses keeps the dialog open, saying the parser's sentence");
  k = w.driveWrites().length;
  await page.fill("#tag-dlg-text", "group:ill");
  await page.click("#tag-dlg-go");
  t = tagsOf(); e = entries();
  check(replaces(k) === 1, "the rename is one write of the index file", w.driveWrites().slice(k));
  check(t.images[id("a1.png")].tags.includes("group:ill") && !JSON.stringify(t).includes("group:sick") && e["a2.png"].tags.includes("group:ill") && !JSON.stringify(e).includes("group:sick"),
    "every image's record and index entry renamed", { t, e });
  check(!(root.study().hide || []).length, "no hide rule is written", root.study());

  // the bin: the dialog names the count; Cancel writes nothing; confirming removes it everywhere in one save
  await tagTool(page, "stained", "take-off", "hidden_tags");
  check(await page.textContent("#tag-dlg-title") === "Take stained off all 3 images?", "the dialog names the count", await page.textContent("#tag-dlg-title"));
  k = w.driveWrites().length;
  await page.click('#tag-dlg button[value="close"]');
  check(w.driveWrites().length === k && tagsOf().images[id("b1.png")].hidden_tags.includes("stained"), "Cancel writes nothing");
  await tagTool(page, "stained", "take-off", "hidden_tags");
  await page.click("#tag-dlg-go");
  t = tagsOf();
  check(replaces(k) === 1 && !JSON.stringify(t).includes("stained"), "confirming takes it off the images and the folders in one write", { w: w.driveWrites().slice(k), t });
});

await chapter("a tag written while the store is slow, then refused", async () => {
  await openDetail(page, "a3.png");
  const field = "#detail-pane .tags-add";
  // a tag's field takes at most 40 characters (req/shell/data/tags)
  await page.locator(field).pressSequentially("x".repeat(45));
  check((await page.inputValue(field)).length === 40, "the tag field takes no more than 40 characters", await page.inputValue(field));
  const write = held();
  w.driveHolds((call) => (call.kind === "write" ? write.hold() : null));
  await page.fill(field, "acme-slow");
  await unsettled(page).press(field, "Enter");
  await write.asked;
  const saving = await chip(page);
  check(/^Saving to Google Drive/.test(saving?.text || ""), "while a tag is written the status bar says Saving to the store", saving);
  check(!/^Saved the tag/.test(await page.textContent("#status")), "while the store still holds the write, the status line does not say the tag is saved", await page.textContent("#status"));
  w.driveHolds(null); write.release();
  await idle(page);
  check(await page.textContent("#status") === "Saved the tag acme-slow to the study.", "once the write is taken the status line says the tag, as it was kept, is saved to the study", await page.textContent("#status"));
  // a write the store refuses is said not to be saved
  w.driveRefusesWrites();
  await expecting(/./, async () => { await addInDetail(page, "acme-refused"); await idle(page); }, { maybe: true });
  const refused = await look(page, () => ({ msg: document.querySelector("#detail-pane .tags-msg").textContent, text: document.querySelector("#detail-pane .tags-add").value }));
  check(/^Not saved to Google Drive: /.test(refused.msg) && refused.text === "acme-refused", "a write the store refuses is said not to be saved, beside the field, the tag typed kept", refused);
  w.driveRefusesWrites(false);
  await page.fill(field, "");
  await page.click('#detail-pane .tag-field .tag-chip[data-tag="acme-slow"] .untag');
});

await chapter("folders tagged before, when a folder could be", async () => {
  // each heading shows its folder's chips, the images under it hold them, and its menu offers no tagging (req/shell/data/tags)
  root.holdsIndex(null, { ...tagsOf(), folders: { [A.id]: { tags: ["day:1", "mouse:7"] }, [B.id]: { tags: ["mouse:7"] }, [C.id]: { tags: ["cohort-a", "cohort-b"] } } });
  await visitedAgain(page); // visits again on purpose (a reload is the subject): a file changed elsewhere is read by the next visit
  await listedN(page);
  // (a menu opened is out of the list's own layout from the start, before the page has placed it: WebKit may draw a frame
  // between the two, where the menu would have the list scroll; so each is measured as it opens, before the page hears)
  const opening = await look(page, () => {
    const rows = document.querySelector("#images-rows"), size = () => [rows.clientWidth, rows.clientHeight, rows.scrollWidth, rows.scrollHeight].join();
    return [...rows.querySelectorAll("details.folder-menu")].map((menu) => { const was = size(); menu.open = true; const now = size(); menu.open = false; return { was, now }; });
  });
  check(opening.length === 4 && opening.every((o) => o.was === o.now), "a folder's menu opening leaves the list's size and scroll as they were", opening);
  // a tag made hidden, every folder's record holds it under hidden_tags
  await flipKind(page, "mouse:7");
  const folder = tagsOf().folders[A.id];
  check(same(folder?.tags, ["day:1"]) && same(folder?.hidden_tags, ["mouse:7"]) && same(tagsOf().folders[B.id]?.hidden_tags, ["mouse:7"]), "each folder's record holds the tag and the hidden tag", tagsOf().folders);
  check(await page.isVisible(`${head(A.id)} .folder-tags .tag-chip[data-tag="day:1"]`) && await page.isVisible(`${head(A.id)} .folder-tags .tag-chip.off-page[data-tag="mouse:7"]`),
    "the folder's heading shows the chip of each");
  await page.click(`${head(C.id)} .folder-tags .tag-chip[data-tag="cohort-b"] .untag`);
  await idle(page);
  check(same(tagsOf().folders[C.id]?.tags, ["cohort-a"]), "a folder's tag is taken off from its heading, a folder of folders' too", tagsOf().folders[C.id]);

  // renamed onto a hidden tag, a tag becomes hidden; the pane lists each string once
  await tagTool(page, "late", "rename");
  await answerTagDialog(page, { text: "cohort:b" });
  const t = tagsOf();
  check(t.images[id("a3.png")].hidden_tags?.includes("cohort:b") && !t.images[id("a3.png")].tags?.includes("cohort:b") && !JSON.stringify(t).includes('"late"'),
    "a tag renamed onto a hidden tag becomes that hidden tag", t.images[id("a3.png")]);
  const once = await panel(page), word = (rows) => rows.map((r) => r.split(" ")[0]);
  check(!word(once.tags).some((x) => word(once.hidden).includes(x)) && once.tags.includes("day:1 4") && once.hidden.includes("mouse:7 6"),
    "the pane lists each string once, a folder's tag counted for every image under it", once);

  await openDetail(page, "a4.png");
  check(same(await shownTags(page), ["day:1 (from folder Slides)", "hidden mouse:7 (from folder Slides)"]),
    "an image of the folder shows its tags at once, as the folder's", await shownTags(page));
});

await chapter("tags and descriptions written as another device writes too", async () => {
  // the first of a card's tags taken off from the detail pane: the card's other chips stay as
  // they are (the page tests' no-rebuild guard)
  await openDetail(page, "b1.png");
  for (const x of ["aa", "bb", "cc"]) await addInDetail(page, x);
  await page.click('#detail-pane .tag-field .tag-chip[data-tag="aa"] .untag');
  check(same(tagsOf().images[id("b1.png")].tags, ["bb", "cc"]) && await page.isVisible(`${card("b1.png")} .tag-chip[data-tag="cc"]`), "the first of a card's tags taken off, the rest kept", tagsOf().images[id("b1.png")]);

  // an image added to the study elsewhere since this page listed the folders, a model asked for it: a tag saved here leaves it in the
  // index, with its number and what was asked
  {
    const late = A.holds(image.png("late.png", { width: 8, height: 8, seed: 40 })), held = indexDoc(), n = held.next;
    root.holdsIndex({ images: [...held.images, { id: late.id, n, name: "late.png", folder: A.id, path: ["Slides"], size: late.bytes.length, sha: sha(late), modified: late.modified, tags: ["late-tag"], requested: true }], next: n + 1 },
      { ...held.tags, images: { ...held.tags.images, [late.id]: { tags: ["late-tag"] } } });
    await addInDetail(page, "dd");
    const now = entries()["late.png"];
    check(now?.n === n && now.requested === true && now.tags.includes("late-tag") && entries()["b1.png"].tags.includes("dd") && indexDoc().images.length === 7,
      "an image listed elsewhere since stays in the index as a tag is saved here, its number and the model asked for it kept", { now, images: indexDoc().images.map((i) => i.name) });
    root.holdsIndex({ images: indexDoc().images.filter((i) => i.id !== late.id) }, { ...tagsOf(), images: Object.fromEntries(Object.entries(tagsOf().images).filter(([k]) => k !== late.id)) });
    w.removeFile(late);
  }

  // what another device saved since the page loaded survives the page's own saves (req/shell/study/one-file): a tag added
  // here writes that tag, never the page's copy of the rest, and the index rebuilt by a tag made hidden takes each
  // image's tags and description from the study file as it is then
  root.annotatedElsewhere(rec["b2.png"], { tags: ["elsewhere"], description: "said in another tab" });
  await openDetail(page, "a3.png");
  await addInDetail(page, "acme-here");
  const keptOf = (id) => { return { own: tagsOf().images?.[id] ?? {}, entry: indexDoc().images.find((i) => i.id === id) ?? {} }; };
  let b2 = keptOf(rec["b2.png"].id), a3 = keptOf(rec["a3.png"].id);
  check((b2.own.tags || []).includes("elsewhere") && b2.own.description === "said in another tab" && (b2.entry.tags || []).includes("elsewhere") && b2.entry.description === "said in another tab",
    "a tag saved here keeps the tag and description another device saved since the page loaded, in the tags and the index", b2);
  check((a3.own.tags || []).includes("acme-here") && (a3.entry.tags || []).includes("acme-here"), "and the tag saved here is written too", a3);
  root.annotatedElsewhere(rec["b1.png"], { description: "said later" });
  await flipKind(page, "acme-here");
  const b1 = keptOf(rec["b1.png"].id);
  b2 = keptOf(rec["b2.png"].id);
  check(b1.own.description === "said later" && b1.entry.description === "said later" && (b2.entry.tags || []).includes("elsewhere") && (tagsOf().images?.[rec["a3.png"].id]?.hidden_tags || []).includes("acme-here"),
    "the index rebuilt by a tag made hidden keeps the description another device saved since, and what it saved before", { b1, b2 });
  // what is being typed in the detail pane stays through the index write an edit just before it set off
  await openDetail(page, "a4.png");
  const tagged = held();
  w.driveHolds((call) => (call.kind === "write" ? tagged.hold() : null));
  await page.fill("#detail-pane .tags-add", "acme-kept");
  await unsettled(page).click("#detail-pane .tags-add-go");
  await tagged.asked;
  await unsettled(page).type("#detail-pane .desc", "half a sentence");
  w.driveHolds(null); tagged.release();
  await idle(page);
  const typed = await look(page, () => ({ text: document.querySelector("#detail-pane .desc")?.value, focused: document.activeElement === document.querySelector("#detail-pane .desc") }));
  const stored = tagsOf().images[id("a4.png")];
  check(typed.text === "half a sentence" && typed.focused && stored.tags.includes("acme-kept") && !("description" in stored),
    "a description being typed stays as typed, unsaved, while the tag added before it is written", { typed, stored });

  // a link pressed while a description is still being typed opens, and leaving the field saves the description; the study page
  // it opens is answered blank, the tab's opening being the case
  const studyAt = new URL(await page.getAttribute("#detail-pane a.open-page", "href"), page.url());
  const blank = (u) => u.origin === studyAt.origin && u.pathname === studyAt.pathname && u.search === studyAt.search;
  await page.context().route(blank, (r) => (r.request().isNavigationRequest() ? r.fulfill({ contentType: "text/html", body: "<!doctype html>" }) : r.fallback()));
  const [tab] = await Promise.all([page.context().waitForEvent("page"), page.click("#detail-pane a.open-page")]);
  await idle(page);
  const described = tagsOf().images[id("a4.png")];
  check(!!tab && described.description === "half a sentence" && await look(page, () => document.querySelector("#detail-pane .desc")?.value) === "half a sentence",
    "pressing Open on the study page with a description still being typed opens the study page, the description saved by leaving the field and still shown", described);
  await tab.close();
  await page.context().unroute(blank);

  // a description saved shows on its card, and in its field when the image is chosen again; As members see it, pressed as
  // the field is left, lists it
  await openDetail(page, "a2.png");
  await page.fill("#detail-pane .desc", "acme described");
  await page.press("#detail-pane .desc", "Tab");
  await idle(page);
  await openDetail(page, "a1.png"); await openDetail(page, "a2.png");
  const redrawn = await look(page, (of) => ({ card: document.querySelector(`#images-rows .img-row[data-id="${of}"]`).textContent, field: document.querySelector("#detail-pane .desc").value }), id("a2.png"));
  check(/acme described/.test(redrawn.card) && redrawn.field === "acme described", "a description saved shows on its card, and in its field when the image is chosen again", redrawn);
  await openDetail(page, "a1.png");
  await page.fill("#detail-pane .desc", "acme for members");
  await page.click("#images-members");
  await page.waitForFunction(() => document.querySelector("#remote-dlg").open && document.querySelectorAll("#remote-list .item").length > 0);
  await idle(page);
  const listing = await page.textContent(`#remote-list .item[data-id="${id("a1.png")}"]`);
  check(/acme for members/.test(listing), "As members see it, pressed as a description is left, lists the description", listing);
  await page.click("#remote-dlg button[value=close]");
});

await chapter("the study as its members see it", async () => {
  await openDetail(page, "b1.png");
  await page.check("#detail-pane .image-hidden");
  await openDetail(page, "a2.png");
  check(await look(page, () => !document.querySelector("#images-as") && document.querySelector("#images-members")?.tagName === "BUTTON"), "As members see it is one button, with no By folder beside it");
  const picked = () => look(page, () => [...document.querySelectorAll("#images-rows .pick:checked")].map((c) => c.closest(".img-row").dataset.id).join());
  const pickedBefore = await picked();
  await page.click("#images-members");
  await page.waitForFunction(() => document.querySelector("#remote-dlg").open && document.querySelectorAll("#remote-list .item").length > 0);
  await idle(page);
  const asMembers = () => look(page, () => ({ title: document.querySelector("#remote-title").textContent, names: [...document.querySelectorAll("#remote-list .item")].filter((c) => !c.hidden).map((c) => c.querySelector(".name").textContent),
    text: document.querySelector("#remote-list").textContent, chips: [...document.querySelectorAll("#remote-chips .chip")].map((c) => c.textContent), open: document.querySelector("#remote-open").checkVisibility() }));
  const members = await asMembers();
  check(members.title === "Open Image" && JSON.stringify(members.names) === '["a1.png","a2.png","a3.png","a4.png","b2.png"]', "the study's Open Image dialog opens over Setup, a hidden image absent, the rest flat by name", members);
  check(!/cohort:b|mouse:7/.test(members.text) && !members.chips.some((c) => /cohort:b|mouse:7/.test(c)) && members.chips.includes("group:ill"), "no hidden tag on a card or a chip, a tag members see among the chips", members);
  check(!members.open, "it has no Open button", members);
  check(await look(page, () => /blur/.test(getComputedStyle(document.querySelector("#remote-dlg"), "::backdrop").backdropFilter)), "the page behind it is out of focus, so it does not read as Open Image itself");
  const downloadsBefore = w.driveCalls().filter((c) => c.kind === "download").length;
  await page.dblclick(`#remote-list .item[data-id="${rec["a2.png"].id}"]`);
  await page.focus(`#remote-list .item[data-id="${rec["a1.png"].id}"]`);
  await page.keyboard.press("Enter");
  check(await look(page, () => document.querySelector("#remote-dlg").open), "an image opened there opens nothing: the dialog stays");
  check(w.driveCalls().filter((c) => c.kind === "download").length === downloadsBefore, "and reads none of its bytes", w.driveCalls().slice(-5));
  await page.click("#remote-dlg button[value=close]");
  await page.waitForFunction(() => !document.querySelector("#remote-dlg").open);
  check((await picked()) === pickedBefore && (await look(page, () => document.activeElement?.id)) === "images-members", "Cancel closes it, the selection as it was and the button holding the keyboard", pickedBefore);
});

await chapter("the page in the dark and on a phone", async () => {
  const paneActs = (page) => look(page, () => {
    const pane = $("#detail-pane").getBoundingClientRect(), all = [...document.querySelectorAll("#detail-pane .detail-acts > *")].filter((x) => x.checkVisibility());
    return { n: all.length, out: all.filter((x) => { const r = x.getBoundingClientRect(); return r.left < pane.left - 1 || r.right > Math.min(pane.right, innerWidth) + 1; }).length, width: document.documentElement.scrollWidth <= innerWidth };
  });
  // in the dark theme the description's field is drawn as the tag field beside it is
  const theme = () => look(page, () => document.documentElement.dataset.theme);
  await page.click("#theme");
  if ((await theme()) !== "dark") await page.click("#theme");
  const fields = await look(page, () => [document.querySelector("#detail-pane textarea.desc"), document.querySelector("#detail-pane .tag-field")].map((f) => { const c = getComputedStyle(f); return [c.backgroundColor, c.color, c.borderTopColor]; }));
  check((await theme()) === "dark" && JSON.stringify(fields[0]) === JSON.stringify(fields[1]), "in the dark theme the description's field takes the tag field's colours", fields);
  await page.click("#theme");
  { const b = await paneActs(page); check(b.n === 2 && !b.out && b.width, "at 1400 px the detail pane's two actions stand inside it", b); }
  await page.setViewportSize({ width: 390, height: 844 });
  { const b = await paneActs(page); check(b.n === 2 && !b.out && b.width, "at 390 px the detail pane's two actions stand inside it and the window", b); }
  const apart = await look(page, () => {
    const items = [...document.querySelectorAll("#setup-rail a[data-section], #setup-rail #rail-folders button, #setup-rail .rail-stage")].filter((e) => e.checkVisibility()).map((e) => [e.textContent.trim(), e.getBoundingClientRect()]);
    const clash = [];
    for (let i = 0; i < items.length; i++) for (let j = i + 1; j < items.length; j++) {
      const [a, r] = items[i], [b, q] = items[j];
      if (r.left < q.right - 1 && q.left < r.right - 1 && r.top < q.bottom - 1 && q.top < r.bottom - 1) clash.push([a, b]);
    }
    return { clash, tops: [...new Set(items.map(([, r]) => Math.round(r.top + r.height / 2)))].length };
  });
  check(!apart.clash.length, "at 390 px no entry of the rail lies over another", apart);

  await idle(page);
  await frames(page);
  const out = await look(page, () => {
    // a control cut off is one past the window or past an ancestor that clips
    const cut = (e) => {
      const r = e.getBoundingClientRect();
      if (r.right > innerWidth + 1 || r.left < -1) return true;
      for (let a = e.parentElement; a && a !== document.documentElement; a = a.parentElement) {
        if (getComputedStyle(a).overflowX === "visible") continue;
        const b = a.getBoundingClientRect();
        if (r.right > b.right + 1 || r.left < b.left - 1) return true;
      }
      return false;
    };
    const outside = [...document.querySelectorAll("header *, #stage-box *, #images-view *")]
      .filter((e) => e.matches("button, input, select, textarea, a, summary") && e.checkVisibility({ visibilityProperty: true }))
      .filter((e) => e.getBoundingClientRect().width && cut(e))
      .map((e) => (e.id || e.className || e.tagName) + ":" + Math.round(e.getBoundingClientRect().right));
    return { outside, wide: document.documentElement.scrollWidth - innerWidth };
  });
  check(!out.outside.length && out.wide <= 1, "at 390 px every control of Images & Models is inside the window", out);
  // (a card shining, as a wanted one does when drawn, clips the light passing over it)
  const cards = await look(page, () => [...document.querySelectorAll("#images-rows .img-row")].map((r) => {
    const box = (e) => e.getBoundingClientRect(), row = box(r), name = r.querySelector(".label .name"), n = box(name);
    const sees = [...r.children].map(box).filter((b) => b.width);
    return { name: name.textContent, nameWidth: Math.round(n.width), ellipsis: getComputedStyle(name).textOverflow === "ellipsis", clipped: sees.some((b) => b.right > row.right + 1 || b.left < row.left - 1), spill: !r.matches(".shine") && r.scrollWidth > r.clientWidth + 1 };
  }));
  check(cards.length > 1 && cards.every((r) => r.nameWidth >= 60 && r.ellipsis && !r.clipped && !r.spill), "at 390 px each card's name is cut short and never gone, nothing clipped", cards.filter((r) => !(r.nameWidth >= 60 && r.ellipsis && !r.clipped && !r.spill)));
  const heads = await look(page, () => [...document.querySelectorAll("#images-rows .folder-head")].map((h) => {
    const parts = [...h.querySelectorAll(".folder-lead, .name, .folder-tags > *, .folder-end > *")].map((e) => [e.className || e.tagName, e.getBoundingClientRect()]).filter(([, b]) => b.width);
    const hits = [];
    for (let i = 0; i < parts.length; i++) for (let j = i + 1; j < parts.length; j++) {
      const a = parts[i][1], b = parts[j][1];
      if (a.left < b.right - 1 && b.left < a.right - 1 && a.top < b.bottom - 1 && b.top < a.bottom - 1) hits.push([parts[i][0], parts[j][0]]);
    }
    return hits;
  }));
  check(heads.every((h) => !h.length), "at 390 px no part of a folder's heading overlaps another", heads);
  // a narrow window: the rail is one row across the top, the view under it
  await page.setViewportSize({ width: 600, height: 900 });
  const row = await look(page, () => {
    const entries = [...document.querySelectorAll("#setup-rail a[data-section]:not([hidden])")].map((a) => a.getBoundingClientRect()), view = document.querySelector("#setup-page:not([hidden]), #images-view:not([hidden])").getBoundingClientRect();
    return { tops: [...new Set(entries.map((r) => Math.round(r.top)))], under: entries.every((r) => r.bottom <= view.top + 1), wide: document.documentElement.scrollWidth <= innerWidth };
  });
  check(row.tops.length === 1 && row.under && row.wide, "at 600 px the rail is one row above the view, the page no wider than the window", row);
  await page.setViewportSize({ width: 1400, height: 900 });
});

await chapter("the owner back another day: names given twice in Drive, and a hide rule of before", async () => {
  // two images named r_4 and three named u_7, one of another kind, in Slides, none in Fields
  twinned = [["r_4.png", 21], ["r_4.png", 22], ["u_7.png", 23], ["u_7.png", 24], ["u_7.tiff", 25]].map(([n, seed]) => A.holds(picture(n, seed)));
  // a rule of before hides what day:1 is on, and one the tag "hidden", which a3 carries
  let t = tagsOf();
  root.holdsIndex(null, { ...t, images: { ...t.images, [id("a3.png")]: { ...t.images[id("a3.png")], tags: [...t.images[id("a3.png")].tags, "hidden"] } } });
  root.saysStudy({ hide: ["day:1", "hidden"] });
  // the folders' listing held: their place emptied and marked loading while the store is read, the call in the status bar
  const listing = held();
  w.driveHolds((call) => (call.kind === "list" && call.parent === B.id ? listing.hold() : null));
  await visitedAgain(page, { until: "none" }); // visits again on purpose (a reload is the subject): files changed in Drive are listed again by the next visit
  await listing.asked;
  // a device that opened the study asks the listing ahead, before the page is on show: what a person sees is the place once shown
  await page.waitForFunction(() => $("#images-rows").checkVisibility({ visibilityProperty: true }));
  const waiting = await look(page, () => ({ rows: document.querySelectorAll("#images-rows .img-row").length, wait: document.querySelector("#images-rows .net-wait")?.textContent.trim() || null, busy: $("#images-rows").getAttribute("aria-busy") }));
  check(waiting.rows === 0 && /Loading the study's folders from Google Drive/.test(waiting.wait || "") && waiting.busy === "true", "while the folders are read the rows' place is empty and says what is loading", waiting);
  const during = await chip(page);
  check(during?.turning && /^Loading from Google Drive: the study's folders/.test(during.text), "the status bar names the store and what is read from it, its logo turning", during);
  w.driveHolds(null); listing.release();
  await listedN(page, 11);
  await idle(page);
  check(!(await chip(page)) && (await look(page, () => !$("#images-rows").hasAttribute("aria-busy") && !document.querySelector("#images-rows .net-wait"))), "the rows drawn, the place and the status bar say no more of it", await chip(page));
  const said = await banners();
  check(said.map((b) => b.text).sort().join("|") === "Slides: 2 images share the name r_4. Rename them in Drive so each can have its own model.|Slides: 3 images share the name u_7. Rename them in Drive so each can have its own model.",
    "a banner for each name the folder holds twice or more, saying how many share it", said);
  check(said.every((b) => b.folder === A.id && b.below && b.link?.text === "Open the folder in Drive ↗" && b.link.target === "_blank" && b.link.href.includes(A.id)),
    "in Slides' heading, above its cards, with a link that opens the folder in Drive in a new page", said);
  const seen = await marks();
  check(seen.rows.length === 5 && twinned.every((t) => seen.rows.includes(t.id)) && !seen.rows.some((id) => Object.values(rec).some((r) => r.id === id)),
    "a ⚠ on each repeated row and on no other, in Slides or in Fields", seen);
  check(seen.rail.join() === A.id, "and on Slides in the rail, not on Fields", seen.rail);
  const railBox = await look(page, () => { const box = (e) => { const r = e.getBoundingClientRect(); return { top: r.top, bottom: r.bottom, height: r.height }; };
    const [marked, plain] = [true, false].map((has) => [...document.querySelectorAll("#rail-folders [data-folder]")].find((b) => !!b.querySelector(".repeat-mark") === has));
    return { name: box(marked.querySelector(".name")), mark: box(marked.querySelector(".repeat-mark")), marked: box(marked), plain: box(plain) }; });
  check(railBox.mark.top < railBox.name.bottom && railBox.mark.bottom > railBox.name.top && Math.abs(railBox.marked.height - railBox.plain.height) < 1,
    "the rail's ⚠ sits beside the folder's name, its entry no taller than one without", railBox);
  check(seen.help.length === 6 && seen.help.every((h) => h === SAYS) && seen.titled === 0, "each ⚠ explains itself in the page's own help box, with no title attribute", seen);
  check(!(await look(page, (id) => !!document.querySelector(`#images-rows .folder-head[data-id="${id}"] .repeat-banner, #images-rows .img-row[data-folder="${id}"] .repeat-mark`), B.id)), "Fields' heading and cards carry no banner and no mark");

  t = tagsOf();
  const e = entries();
  check(!(root.study().hide || []).length, "the rules are gone from the study file", root.study());
  check(["a1.png", "a2.png", "a3.png", "a4.png"].every((n) => t.images[id(n)].hidden === true && e[n].hidden === true) && !t.images[id("b2.png")].hidden && !e["b2.png"].hidden,
    "each image a rule hid is hidden itself, in its record and its index entry; the others are not", { t: t.images, e });
  check(!t.images[id("a3.png")].tags.includes("hidden"), "the hidden tag the Hide of before gave is taken off", t.images[id("a3.png")]);
  check(await look(page, () => [...document.querySelectorAll('#images-rows .img-row[data-hidden="true"]')].length) === 10, "their cards show them hidden");
  w.renameFile(twinned[1], "r_4_other.png");
  w.renameFile(twinned[2], "u_7_other.png");
  await deviceOf(page).close();
});

await chapter("a day later, on a new computer: one name mended, and an image added", async () => {
  // an image the index does not hold yet has no address, so no Open on the study page, lock link or copy links, until the index holds it (req/setup/image)
  const unwritten = [];
  const newer = B.holds(picture("new.png", 31));
  w.driveHolds((call) => (call.kind === "write" ? new Promise((ok) => unwritten.push(ok)) : null));
  page = await open(true, { setup: true, study: KINDS, prepare: (ctx) => ctx.addInitScript(watching) });
  await listedN(page, 12);
  const said = await banners();
  check(said.map((b) => b.text).join() === "Slides: 2 images share the name u_7. Rename them in Drive so each can have its own model.", "once one name is unique the banner of it goes and the other counts what is left", said);
  const linked = () => look(page, () => Object.fromEntries([...document.querySelectorAll("#images-rows .img-row")].map((r) => [r.querySelector(".label .name").textContent, !!r.querySelector("a.open-page")])));
  let has = await linked();
  check(has["new.png"] === false && Object.entries(has).filter(([k]) => k !== "new.png").every(([, v]) => v), "an image the index does not hold has no Open on the study page and the ones it holds keep theirs", has);
  await unsettled(page).click(`${card("new.png")} .label .name`);
  const bare = await look(page, () => ({ lock: document.querySelectorAll("#detail-pane a.lock-link").length, copy: document.querySelectorAll("#detail-pane a.copy-link").length, name: document.querySelector("#detail-pane .detail-name")?.textContent }));
  check(bare.name === "new.png" && bare.lock === 0 && bare.copy === 0, "selected, its detail pane offers no lock link and no copy links", bare);
  w.driveHolds(null);
  unwritten.splice(0).forEach((ok) => ok());
  await page.waitForFunction(() => !!document.querySelector('#images-rows .img-row[data-id] a.open-page[href*="#"]') && [...document.querySelectorAll("#images-rows .img-row")].every((r) => !!r.querySelector("a.open-page")));
  await idle(page);
  const given = await look(page, () => {
    const r = [...document.querySelectorAll("#images-rows .img-row")].find((x) => x.querySelector(".label .name").textContent === "new.png");
    return { open: new URL(r.querySelector("a.open-page").href).hash, lock: document.querySelector("#detail-pane a.lock-link") && new URL(document.querySelector("#detail-pane a.lock-link").href).hash,
      copies: [...document.querySelectorAll("#detail-pane a.copy-link")].map((a) => ({ hash: new URL(a.href).hash, same: a.textContent === new URL(a.href).pathname + new URL(a.href).hash })), opened: document.querySelector("#detail-pane .detail-name")?.textContent === "new.png" };
  });
  const address = given.open.slice(1);
  check(address === shaOf(newer.id)?.slice(0, 7) && given.lock === null && given.copies.map((c) => c.hash).join() === `#${address}` && given.copies.every((c) => c.same) && given.opened,
    "once the index is written the card has its address: Open on the study page and the copy link appear, no lock link nor link with its model as it has none, the copy link's text the address it copies", given);

  await frames(page);
  const tops = await settledTops(page);
  check(tops.length === 1, "with tags in the study too, the list stands still from its first frame", tops);
  await deviceOf(page).close();
});

await chapter("the store refusing the index", async () => {
  w.renameFile(twinned[3], "u_7_third.png");
  B.holds(picture("newest.png", 41));
  w.driveRefusesWrites();

  await expecting(/Failed to load resource/, async () => {
    page = await open(true, { setup: true, study: KINDS, prepare: (ctx) => ctx.addInitScript(watching) });
    await listedN(page, 13);
    await idle(page);
    await frames(page);
  });
  const band = await page.evaluate(() => { const line = document.querySelector("#data-index"), m = getComputedStyle(line);
    window.listSettled = true;
    return { tops: [...new Set(window.listTops)], rule: !!document.querySelector('#tags-list .tag-row[data-tag="group:ill"]'), index: line.checkVisibility() ? line.textContent : null,
      line: Math.round(line.getBoundingClientRect().height + parseFloat(m.marginTop) + parseFloat(m.marginBottom)) }; });
  // the error's line, shown only once the write fails, is the one thing that moves the list, by its own height
  const moved = band.tops.length === 1 || (band.tops.length === 2 && Math.abs(band.tops[1] - band.tops[0] - band.line) <= 1);
  check(moved && band.rule && /not written/.test(band.index || ""), "with the index not written its error shows, the tags pane lists the tag the study keeps, and the list moves only by the error's line", band);
  const seen = await marks();
  check(!(await banners()).length && !seen.rows.length && !seen.rail.length, "once every name is unique the banners and the marks are gone", { seen, banners: await banners() });
});
await done(0);
