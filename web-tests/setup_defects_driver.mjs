// Drives req/setup/aspects, req/setup/images-models and req/setup/loading in headless Chromium on TestStudy against the stand-in Google of
// stand_in_drive.mjs: twelve small drawn images in one folder, one with a model. Study Setup's rail pressing one item, a row opened coming
// into view, the list not moving once shown, no Lock offered on an image with no model, and every control inside a phone's window.
// Exits 1 on a failed check, 2 when it cannot run.
//   node web-tests/setup_defects_driver.mjs ANSWERS STUDIES ROOT
import { createHash } from "node:crypto";
import { standIn } from "./stand_in_drive.mjs";
import { idle } from "./page_until.mjs";
import { frames } from "./page_frames.mjs";
import { image } from "./images.mjs";
import { aspect } from "./setup_page.mjs";
import { expecting } from "./harness.mjs";

const [answers, studies, rootDir] = process.argv.slice(2);
const { w, root, EMAIL, open, check, done, drive } = await standIn({ answers, studies, rootDir, gt: false });

w.github.serves("teststudy", { schema: { title: "Test model", description: "version 1 of the format" } });
const sha = (img) => createHash("sha256").update(img.bytes).digest("hex");
const A = root.folder("Slides"), B = root.folder("Fields");
const names = Array.from({ length: 12 }, (_, k) => `a${String(k + 1).padStart(2, "0")}.png`);
const pics = names.map((n, k) => image.png(n, { width: 80, height: 60, seed: k + 1 }));
const recs = pics.map((p) => A.holds(p));
const other = image.png("b1.png", { width: 80, height: 60, seed: 40 });
const otherRec = B.holds(other);
const model = Buffer.from(JSON.stringify({ format: "rauntruth-model/2", study: "teststudy/1", image: { name: names[0] },
  model: { labels: [{ threshold: 100, count: 7 }], marks: [{ id: "m1", x: 10, y: 20 }], checked: false, size: [80, 60] }, history: [], snapshots: {} }));
const modelRec = A.holds({ name: "a01_model.json", bytes: model });
const entry = { modified: modelRec.modified, measures: { pixels: 7 }, started: "by hand", made_by: EMAIL, edits: 4, reviewed: null, drawing: { size: [80, 60], dots: [[10, 20]] } };
const summary = A.holds({ name: "RaunTruth-models.json", bytes: Buffer.from(JSON.stringify({ format: "rauntruth-models/1", images: { [recs[0].id]: entry } })) });
A.holds({ name: "RaunTruth-images.json", bytes: Buffer.from("{}") });
root.indexes([...recs.map((r, k) => ({ id: r.id, name: r.name, folder: r.parent, path: ["Slides"], size: pics[k].bytes.length, sha: sha(pics[k]), modified: r.modified })),
  { id: otherRec.id, name: otherRec.name, folder: otherRec.parent, path: ["Fields"], size: other.bytes.length, sha: sha(other), modified: otherRec.modified }],
  { folders: [{ id: A.id, name: "Slides" }, { id: B.id, name: "Fields" }] });
root.saysStudy({ folders: [A.id, B.id], hide: ["damaged"] }).namesSummary(A, summary);

const KINDS = { files: { from: ["drive"], accept: ".png,.json,.tiff", empty: "Load an image." } };
const listed = (page, n = names.length + 1) => page.waitForFunction((n) => document.querySelectorAll("#images-rows .img-row").length === n, n);

// the place of the list's chips at every frame from the moment they are on show, kept from before the page's own scripts run
const watching = () => {
  window.listTops = [];
  const tick = () => {
    const el = document.querySelector("#images-chips");
    if (el && el.checkVisibility({ visibilityProperty: true })) window.listTops.push(Math.round(el.getBoundingClientRect().top));
    requestAnimationFrame(tick);
  };
  requestAnimationFrame(tick);
};

const page = await open(true, { setup: true, study: KINDS, prepare: (ctx) => ctx.addInitScript(watching) });
await listed(page);
await idle(page);
await frames(page);
const tops = await page.evaluate(() => [...new Set(window.listTops)]);
await check(tops.length === 1, "nothing moves once the list is shown: the chips stand at one place from their first frame to the last", tops);

// one rail item pressed
const pressed = (p) => p.evaluate(() => [...document.querySelectorAll("#setup-rail button")].filter((b) => b.getAttribute("aria-pressed") === "true").map((b) => b.textContent.trim()));
await page.click(`#setup-rail [data-folder="${A.id}"]`);
let got = await pressed(page);
await check(got.length === 1 && got[0].startsWith("Slides"), "a folder chosen in the rail is the one item pressed", got);
const SHOWN = { study: "Study Settings,Study", models: "Study Settings,Models", permissions: "Study Settings,Permissions", images: "Images & Models", literature: "Literature" };
for (const [word, rail] of Object.entries(SHOWN)) {
  await page.click(`#setup-rail [data-folder="${A.id}"]`);
  await aspect(page, word);
  got = await pressed(page);
  await check(got.join() === rail, `with a folder chosen, choosing ${word} leaves one item pressed at each level and not the folder`, got);
}

// a row opened comes into view
await page.setViewportSize({ width: 1200, height: 640 });
await aspect(page, "images");
await idle(page);
const inView = (p, id) => p.evaluate((rowId) => {
  const r = document.querySelector(`#images-rows .img-row[data-id="${rowId}"]`).getBoundingClientRect(), box = document.querySelector('#setup-aspect > [data-panel="images"]').getBoundingClientRect();
  const facts = document.querySelector("#images-rows .img-open")?.getBoundingClientRect();
  return { top: r.top, bottom: r.bottom, panelTop: box.top, panelBottom: box.bottom, inside: r.top >= box.top - 1 && r.bottom <= box.bottom + 1,
    factsBottom: facts?.bottom, factsInside: !!facts && facts.top >= box.top - 1 && facts.bottom <= box.bottom + 1 };
}, id);
const last = recs[recs.length - 1].id;
const before = await inView(page, last);
await check(!before.inside, "set up: the last row is below the panel's fold", before);
await page.evaluate((id) => document.querySelector(`#images-rows .img-row[data-id="${id}"]`).click(), last);
await idle(page);
await frames(page);
const after = await inView(page, last);
await check(after.inside && after.factsInside, "opening a row below the fold brings it into view, and what it opened with it", after);

// no Lock on an image with no model
const lockLinks = (p) => p.evaluate(() => document.querySelectorAll(".img-open a.lock-link").length);
await check(await lockLinks(page) === 0, "an image with no model, opened, offers no Lock");
const copyLinks = (p) => p.evaluate(() => [...document.querySelectorAll(".img-open a.copy-link")].map((a) => new URL(a.href).hash));
const noModel = await copyLinks(page);
await check(noModel.length === 1 && !/model/.test(noModel[0]), "and only its own address to copy, none with its model", noModel);
await page.evaluate((id) => document.querySelector(`#images-rows .img-row[data-id="${id}"]`).click(), recs[0].id);
await idle(page);
await check(await lockLinks(page) === 1, "an image with a model, opened, offers its Lock link");
const withModel = await copyLinks(page);
await check(withModel.length === 2 && /\+model$/.test(withModel[1]), "and both addresses to copy, its own and the one with its model", withModel);

// a phone: every control inside the window
await page.setViewportSize({ width: 390, height: 844 });
for (const word of ["images", "study", "view_defaults", "models", "algorithm", "permissions", "sources", "literature", "results"]) {
  await aspect(page, word);
  await idle(page);
  await frames(page);
  const out = await page.evaluate(() => {
    const panel = [...document.querySelectorAll("#setup-aspect > [data-panel]")].find((p) => !p.hidden);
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
    const outside = [...document.querySelectorAll("header *, #stage-box *, #setup-rail *, #setup-aspect > [data-panel]:not([hidden]) *")]
      .filter((e) => e.matches("button, input, select, textarea, a, summary") && e.checkVisibility({ visibilityProperty: true }))
      .filter((e) => e.getBoundingClientRect().width && cut(e))
      .map((e) => (e.id || e.className || e.tagName) + ":" + Math.round(e.getBoundingClientRect().right));
    return { panel: panel?.dataset.panel, outside, wide: document.documentElement.scrollWidth - innerWidth };
  });
  await check(!out.outside.length && out.wide <= 1, `at 390 px every control of ${word} is inside the window`, out);
  if (word !== "images") continue;
  // an image row on two lines: the thumbnail and the name above, the link and the facts below, the name cut short and never gone
  const rows = await page.evaluate(() => [...document.querySelectorAll("#images-rows .img-row")].map((r) => {
    const box = (e) => e?.getBoundingClientRect(), row = box(r), name = r.querySelector(".name"), n = box(name), pic = box(r.querySelector(".pic"));
    const below = [...r.querySelectorAll("a.open, .lock, .edited, .count")].map(box);
    const sees = [...r.children].map(box).filter((b) => b.width);
    return { name: name.textContent, nameWidth: Math.round(n.width), ellipsis: getComputedStyle(name).textOverflow === "ellipsis", sameLine: Math.abs((n.top + n.bottom) / 2 - (pic.top + pic.bottom) / 2) < 12,
      below: below.every((b) => b.top >= pic.bottom - 1), open: !!r.querySelector("a.open"), clipped: sees.some((b) => b.right > row.right + 1 || b.left < row.left - 1), spill: r.scrollWidth > r.clientWidth + 1 };
  }));
  await check(rows.length > 1 && rows.every((r) => r.nameWidth >= 60 && r.ellipsis && r.sameLine && r.below && !r.clipped && !r.spill), "at 390 px each image row has the thumbnail and its name cut short on one line and the link and facts under it, nothing clipped", rows.filter((r) => !(r.nameWidth >= 60 && r.ellipsis && r.sameLine && r.below && !r.clipped && !r.spill)));
  const head = await page.evaluate(() => [...document.querySelectorAll("#images-rows .folder-rows > header")].map((h) => {
    const parts = [...h.querySelectorAll(":scope > h3, :scope > .access, :scope > .update-previews, :scope .tags-add, :scope .tags-add-go")].map((e) => [e.className || e.tagName, e.getBoundingClientRect()]).filter(([, b]) => b.width);
    const hits = [];
    for (let i = 0; i < parts.length; i++) for (let j = i + 1; j < parts.length; j++) {
      const a = parts[i][1], b = parts[j][1];
      if (a.left < b.right - 1 && b.left < a.right - 1 && a.top < b.bottom - 1 && b.top < a.bottom - 1) hits.push([parts[i][0], parts[j][0]]);
    }
    return hits;
  }));
  await check(head.every((h) => !h.length), "at 390 px the folder head's Add a tag field overlaps nothing", head);
}
// the index not written (an image added since, and the store refusing the write): the Study images section is drawn all the same, from the settings file, and the list stands still
B.holds(image.png("b2.png", { width: 80, height: 60, seed: 41 }));
drive.outage = "writes";
let quiet;
await expecting(/Failed to load resource/, async () => {
  quiet = await open(true, { setup: true, study: KINDS, prepare: (ctx) => ctx.addInitScript(watching) });
  await listed(quiet, names.length + 2);
  await idle(quiet);
  await frames(quiet);
});
const band = await quiet.evaluate(() => ({ waiting: document.querySelector("#study-set").hasAttribute("data-waiting"), tops: [...new Set(window.listTops)],
  hidden: document.querySelector("#study-set").hidden, tags: document.querySelector("#study-hide-list").children.length, index: document.querySelector("#data-index").textContent }));
await check(!band.waiting && !band.hidden && band.tops.length === 1 && band.tags === 1 && /not written/.test(band.index), "with the index not written the Study images section is drawn from the settings file: no blank reserved band, the list standing still", band);
// a study hiding no tag: the Study images section takes no room for the tags it does not have, and the list still stands still
drive.outage = null;
root.saysStudy({ folders: [A.id, B.id], hide: [] });
const plain = await open(true, { setup: true, study: KINDS, prepare: (ctx) => ctx.addInitScript(watching) });
await listed(plain, names.length + 2);
await idle(plain);
await frames(plain);
const strip = await plain.evaluate(() => ({ tops: [...new Set(window.listTops)], list: document.querySelector("#study-hide-list").getBoundingClientRect().height,
  count: document.querySelector("#study-hide-count").getBoundingClientRect().height }));
await check(strip.tops.length === 1 && strip.list === 0 && strip.count === 0, "with no hide tag the section keeps no blank strip for tags, and the list stands still", strip);
await done(0);
