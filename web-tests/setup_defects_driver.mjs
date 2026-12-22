// Drives req/setup/aspects, req/setup/images-models and req/setup/loading in headless Chromium on TestStudy against the stand-in Google of
// stand_in_drive.mjs: twelve small drawn images in one folder, one with a model. The list not moving once shown, filling its pane, its folder
// heading staying at its top, a card selected moving none, no Lock offered on an image with no model, and every control inside a phone's window.
// How it works: an init script on the device records, at every frame from the moment the list's chips show, the place
// they stand, before the page's own scripts run; "nothing moves" is that list of places holding one. No world tool
// watches a part's place frame by frame, so the script is the test's own.
// Exits 1 on a failed check, 2 when it cannot run.
//   node web-tests/setup_defects_driver.mjs ANSWERS STUDIES ROOT
import { createHash } from "node:crypto";
import { standIn, idle, frames, image, expecting, card, head, look, act } from "./world.mjs";
import { aspect } from "./setup_page.mjs";

const [answers, studies, rootDir] = process.argv.slice(2);
const { w, root, EMAIL, open, deviceOf, check, done } = await standIn({ answers, studies, rootDir, gt: false });

w.github.serves("teststudy", { schema: { title: "Test model", description: "version 1 of the format" } });
const sha = (img) => createHash("sha256").update(img.bytes).digest("hex");
const A = root.folder("Slides"), B = root.folder("Fields");
const names = Array.from({ length: 12 }, (_, k) => `a${String(k + 1).padStart(2, "0")}.png`);
const pics = names.map((n, k) => image.png(n, { width: 80, height: 60, seed: k + 1 }));
const recs = pics.map((p) => A.holds(p));
// b1 is tall, so that its picture in the detail pane is narrower than the pane
const other = image.png("b1.png", { width: 40, height: 160, seed: 40 });
const otherRec = B.holds(other);
const model = Buffer.from(JSON.stringify({ format: "rauntruth-model/2", study: "teststudy/1", image: { name: names[0] },
  model: { labels: [{ threshold: 100, count: 7 }], marks: [{ id: "m1", x: 10, y: 20 }], checked: false, size: [80, 60] }, history: [], snapshots: {} }));
const modelRec = A.holds({ name: "a01_model.json", bytes: model });
const entry = { modified: modelRec.modified, measures: { pixels: 7 }, started: "by hand", made_by: EMAIL, saved_by: EMAIL, edits: 4, reviewed: null, final: null, progress: null, drawing: { size: [80, 60], dots: [[10, 20]] } };
const summary = A.holds({ name: "RaunTruth-models.json", bytes: Buffer.from(JSON.stringify({ format: "rauntruth-models/1", images: { [recs[0].id]: entry } })) });
A.holds({ name: "RaunTruth-images.json", bytes: Buffer.from("{}") });
root.indexes([...recs.map((r, k) => ({ id: r.id, name: r.name, folder: r.parent, path: ["Slides"], size: pics[k].bytes.length, sha: sha(pics[k]), modified: r.modified })),
  { id: otherRec.id, name: otherRec.name, folder: otherRec.parent, path: ["Fields"], size: other.bytes.length, sha: sha(other), modified: otherRec.modified }],
  { folders: [{ id: A.id, name: "Slides" }, { id: B.id, name: "Fields" }] });
root.holdsIndex(null, { images: { [recs[0].id]: { tags: ["damaged"] } }, folders: {} });
root.saysStudy({ folders: [A.id, B.id] }).namesSummary(A, summary);

const KINDS = { files: { from: ["drive"], accept: ".png,.json,.tiff", empty: "Load an image." } };
const listed = (page, n = names.length + 1) => page.waitForFunction((n) => document.querySelectorAll("#images-rows .img-row").length === n, n);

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

// each PNG's thumbnail its own picture, for the tall image below
w.driveThumbnailsArePictures();
const page = await open(true, { setup: true, study: KINDS, prepare: (ctx) => ctx.addInitScript(watching) });
await listed(page);
await idle(page);
await frames(page);
const tops = await settledTops(page);
await check(tops.length === 1, "nothing moves once the list is shown: the chips stand at one place from their first frame to the last", tops);

// a folder of the rail chosen stays no pressed item: the rail marks Images & Models, where the list is
await page.click(`#rail-folders [data-folder="${A.id}"]`);
await idle(page);
const marks = await look(page, () => ({ pressed: document.querySelectorAll("#setup-rail [aria-pressed=true]").length, current: [...document.querySelectorAll("#setup-rail [aria-current=location]")].map((e) => e.dataset.section) }));
await check(!marks.pressed && marks.current.join() === "images", "a folder chosen in the rail leaves nothing pressed, Images & Models the place marked", marks);

// the list fills the view's height; a folder's heading stays at the list's top as its images scroll under it
await page.setViewportSize({ width: 1400, height: 900 });
await idle(page);
const fill = await look(page, () => ({ rows: document.querySelector("#images-rows").getBoundingClientRect().bottom, pane: document.querySelector("#list-pane").getBoundingClientRect().bottom }));
await check(Math.abs(fill.pane - fill.rows) <= 8, "the list fills its pane's height", fill);
await act(page, () => { const r = document.querySelector("#images-rows"); r.scrollTop = 0; });
await act(page, (id) => { const r = document.querySelector("#images-rows"), c = document.querySelector(`#images-rows .img-row[data-id="${id}"]`); r.scrollTop += c.getBoundingClientRect().top - r.getBoundingClientRect().top; }, recs[5].id);
await frames(page);
const stuck = await look(page, (sel) => ({ head: Math.round(document.querySelector(sel).getBoundingClientRect().top), list: Math.round(document.querySelector("#images-rows").getBoundingClientRect().top),
  scrolled: document.querySelector("#images-rows").scrollTop }), head(A.id));
await check(stuck.scrolled > 0 && Math.abs(stuck.head - stuck.list) <= 1, "scrolled inside a folder, its heading stands at the list's top", stuck);

// a card selected shows in the detail pane, and no card moves
await page.setViewportSize({ width: 1200, height: 640 });
await idle(page);
const rects = () => look(page, () => [...document.querySelectorAll("#images-rows .img-row")].map((c) => { const r = c.getBoundingClientRect(); return [c.dataset.id, Math.round(r.top), Math.round(r.left), Math.round(r.width), Math.round(r.height)].join(); }));
// a card in full view, so that the click itself scrolls nothing
const last = recs[2].id;
await act(page, () => { document.querySelector("#images-rows").scrollTop = 0; });
const was = await rects();
await page.click(`${card(names[2])} .label .name`);
await idle(page);
await frames(page);
await check(JSON.stringify(await rects()) === JSON.stringify(was) && await look(page, (id) => document.querySelector("#detail-pane .detail.one")?.dataset.for === id, last),
  "a card selected shows in the detail pane, and no card moves", { was, now: await rects() });

// no Lock on an image with no model
const lockLinks = (p) => look(p, () => document.querySelectorAll("#detail-pane a.lock-link").length);
await check(await lockLinks(page) === 0, "an image with no model, selected, offers no Lock");
const copyLinks = (p) => look(p, () => [...document.querySelectorAll("#detail-pane a.copy-link")].map((a) => new URL(a.href).hash));
const noModel = await copyLinks(page);
await check(noModel.length === 1 && !/model/.test(noModel[0]), "and only its own address to copy, none with its model", noModel);
await page.click(`${card(names[0])} .label .name`);
await idle(page);
await check(await lockLinks(page) === 1, "an image with a model, selected, offers its Lock link");
const withModel = await copyLinks(page);
await check(withModel.length === 2 && /\+model$/.test(withModel[1]), "and both addresses to copy, its own and the one with its model", withModel);

// a tall image selected shows whole in the detail pane: its picture inside the box, its shape kept
await page.click(`${card("b1.png")} .label .name`);
await idle(page);
await page.waitForFunction(() => document.querySelector("#detail-pane .detail.one .detail-pic img")?.complete);
const whole = await look(page, () => {
  const box = document.querySelector("#detail-pane .detail-pic").getBoundingClientRect(), img = document.querySelector("#detail-pane .detail-pic img");
  const r = img.getBoundingClientRect(), k = Math.min(r.width / img.naturalWidth, r.height / img.naturalHeight);
  // the painted picture: object-fit contain draws it at k, centred in the element
  const w = img.naturalWidth * k, h = img.naturalHeight * k, left = r.left + (r.width - w) / 2, top = r.top + (r.height - h) / 2;
  return { inside: left >= box.left - 1 && top >= box.top - 1 && left + w <= box.right + 1 && top + h <= box.bottom + 1, shape: [w / h, img.naturalWidth / img.naturalHeight], painted: [left, top, w, h], box: [box.left, box.top, box.width, box.height] };
});
await check(whole.inside && Math.abs(whole.shape[0] - whole.shape[1]) < 0.02, "a tall image selected shows whole in the detail pane, its shape kept", whole);
// the image with a model selected again, as the phone below meets it
await page.click(`${card(names[0])} .label .name`);
await idle(page);

// a phone: every control of Images & Models inside the window, the cards' names cut short and never gone, the folder heading's parts apart
await page.setViewportSize({ width: 390, height: 844 });
await aspect(page, "images");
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
await check(!out.outside.length && out.wide <= 1, "at 390 px every control of Images & Models is inside the window", out);
const cards = await look(page, () => [...document.querySelectorAll("#images-rows .img-row")].map((r) => {
  const box = (e) => e.getBoundingClientRect(), row = box(r), name = r.querySelector(".label .name"), n = box(name);
  const sees = [...r.children].map(box).filter((b) => b.width);
  return { name: name.textContent, nameWidth: Math.round(n.width), ellipsis: getComputedStyle(name).textOverflow === "ellipsis", clipped: sees.some((b) => b.right > row.right + 1 || b.left < row.left - 1), spill: r.scrollWidth > r.clientWidth + 1 };
}));
await check(cards.length > 1 && cards.every((r) => r.nameWidth >= 60 && r.ellipsis && !r.clipped && !r.spill), "at 390 px each card's name is cut short and never gone, nothing clipped", cards.filter((r) => !(r.nameWidth >= 60 && r.ellipsis && !r.clipped && !r.spill)));
const heads = await look(page, () => [...document.querySelectorAll("#images-rows .folder-head")].map((h) => {
  const parts = [...h.querySelectorAll(".folder-lead, .name, .folder-tags > *, .folder-end > *")].map((e) => [e.className || e.tagName, e.getBoundingClientRect()]).filter(([, b]) => b.width);
  const hits = [];
  for (let i = 0; i < parts.length; i++) for (let j = i + 1; j < parts.length; j++) {
    const a = parts[i][1], b = parts[j][1];
    if (a.left < b.right - 1 && b.left < a.right - 1 && a.top < b.bottom - 1 && b.top < a.bottom - 1) hits.push([parts[i][0], parts[j][0]]);
  }
  return hits;
}));
await check(heads.every((h) => !h.length), "at 390 px no part of a folder's heading overlaps another", heads);
await deviceOf(page).close();

// the index not written (an image added since, and the store refusing the write): the error said, the tags pane drawn from the tags kept, the list standing still
B.holds(image.png("b2.png", { width: 80, height: 60, seed: 41 }));
w.driveRefusesWrites();
let quiet;
await expecting(/Failed to load resource/, async () => {
  quiet = await open(true, { setup: true, study: KINDS, prepare: (ctx) => ctx.addInitScript(watching) });
  await listed(quiet, names.length + 2);
  await idle(quiet);
  await frames(quiet);
});
const band = await quiet.evaluate(() => { const line = document.querySelector("#data-index"), m = getComputedStyle(line);
  window.listSettled = true;
  return { tops: [...new Set(window.listTops)], rule: !!document.querySelector('#tags-list .tag-row[data-tag="damaged"]'), index: line.checkVisibility() ? line.textContent : null,
    line: Math.round(line.getBoundingClientRect().height + parseFloat(m.marginTop) + parseFloat(m.marginBottom)) }; });
// the error's line, shown only once the write fails, is the one thing that moves the list, by its own height
const moved = band.tops.length === 1 || (band.tops.length === 2 && Math.abs(band.tops[1] - band.tops[0] - band.line) <= 1);
await check(moved && band.rule && /not written/.test(band.index || ""), "with the index not written its error shows, the tags pane lists the tag the study keeps, and the list moves only by the error's line", band);
await deviceOf(quiet).close();
// a study with no tag: the list still stands still
w.driveRefusesWrites(false);
root.holdsIndex(null, { images: {}, folders: {} });
const plain = await open(true, { setup: true, study: KINDS, prepare: (ctx) => ctx.addInitScript(watching) });
await listed(plain, names.length + 2);
await idle(plain);
await frames(plain);
const strip = await plain.evaluate(() => { window.listSettled = true; return { tops: [...new Set(window.listTops)], rules: document.querySelectorAll("#tags-list .tag-row[data-tag]").length }; });
await check(strip.tops.length === 1 && !strip.rules, "with no tag the tags pane lists none, and the list stands still", strip);
await deviceOf(plain).close();
await done(0);
