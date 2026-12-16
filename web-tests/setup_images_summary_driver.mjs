// Drives req/shell/extractions/summary and req/shell/data/update-previews (its model summary) in headless Chromium on TestStudy against the stand-in
// Google of stand_in_drive.mjs: a folder of two images with a model each and no summary. Update previews reads the models once, writes the folder's
// summary once and names it in the study file in the same act; pressed with nothing changed it reads no model; a model saved since the summary shows
// what the listing and the study file say alone, "—" for the rest, until the next press brings it up to date; an entry whose model is gone is dropped;
// a study giving no drawing shows the small mark that an image has a model. Exits 1 on a failed check, 2 when it cannot run.
//   node web-tests/setup_images_summary_driver.mjs ANSWERS STUDIES ROOT
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { standIn } from "./stand_in_drive.mjs";
import { idle } from "./page_until.mjs";
import { image } from "./images.mjs";

const [answers, studies, rootDir] = process.argv.slice(2);
const { w, root, drive, FILES, writes, EMAIL, open, check, done } = await standIn({ answers, studies, rootDir, gt: false });

const model = (name, count, marks) => Buffer.from(JSON.stringify({ format: "rauntruth-model/2", study: "teststudy/1", image: { name },
  model: { labels: [{ threshold: 100, count }], marks, checked: false, size: [80, 60] }, history: [], snapshots: {} }));
const A = root.folder("Slides");
const a1 = A.holds(image.png("a1.png", { width: 80, height: 60, seed: 1 })), a2 = A.holds(image.png("a2.png", { width: 80, height: 60, seed: 2 }));
const m1 = A.holds({ name: "a1_model.json", bytes: model("a1.png", 7, [{ id: "m1", x: 10, y: 20 }, { id: "m2", x: 40, y: 30 }]) });
const m2 = A.holds({ name: "a2_model.json", bytes: model("a2.png", 3, [{ id: "m1", x: 20, y: 15 }]) });
root.saysStudy({ folders: [A.id] });
const KINDS = { files: { from: ["drive"], accept: ".png,.json", empty: "Load an image." } };
const study = () => JSON.parse(FILES.find((f) => f.parent === root.id && f.name === "rauntruth-study.json").bytes.toString());
const summaryFile = () => FILES.find((f) => f.parent === A.id && f.name === "RaunTruth-models.json");
const summary = () => JSON.parse(summaryFile().bytes.toString());
const reads = (...ms) => ms.map((m) => drive.calls.filter((c) => c.kind === "download" && c.id === m.id).length);
const rows = (page) => page.evaluate(() => Object.fromEntries([...document.querySelectorAll("#images-rows .img-row")].map((r) => [r.querySelector(".label .name").textContent, {
  lock: r.querySelector(".model")?.dataset.state ?? null, edited: r.querySelector("time.edited")?.getAttribute("datetime") ?? null, count: r.querySelector(".count")?.textContent ?? null,
  dots: r.querySelectorAll(".pic svg.drawing circle").length, mark: !!r.querySelector(".pic .model-mark"), text: r.textContent.replace(/\s+/g, " ").trim() }])));
const press = async (page) => { await page.click(".folder-head .update-previews"); await idle(page); };
// Update previews off: not offered, or offered and waiting
const updateOff = (page) => page.evaluate(() => document.querySelector(".folder-head .update-previews")?.disabled ?? true);
const visit = async (options = {}) => { const page = await open(true, { setup: true, study: KINDS, ...options }); await page.waitForFunction(() => document.querySelectorAll("#images-rows .img-row").length === 2); await idle(page); return page; };
const here = path.dirname(fileURLToPath(import.meta.url));
const plain = fs.readFileSync(path.join(here, "studies", "teststudy", "web", "model", "gt_actions.js"), "utf8").replace(/\/\/ what a thumbnail draws[\s\S]*?\n}\n/, "");

// a study that gives no drawing: its images show the mark that they have a model
let page = await visit({ prepare: (ctx) => ctx.route("**/studies/teststudy/web/model/gt_actions.js", (route) => route.fulfill({ contentType: "text/javascript", body: plain })) });
let r = await rows(page);
await check(r["a1.png"].edited === m1.modified && r["a2.png"].edited === m2.modified && r["a1.png"].count === "—" && r["a2.png"].count === "—" && !r["a1.png"].dots && !r["a1.png"].mark,
  "with no summary a row shows the listing's last edit, '—' for the count and neither a drawing nor a mark", r);
await check(!/stale|old|out of date|newer|update/i.test(r["a1.png"].text), "no element on the card says anything about it", r["a1.png"].text);
await check(!(await updateOff(page)) && await page.textContent(".folder-head .update-previews") === "2 previews out of date · Update", "Update previews is offered, a model having no entry, saying how many", await page.textContent(".folder-head .update-previews"));
await press(page);
await check(JSON.stringify(reads(m1, m2)) === "[1,1]", "Update previews reads each model once", reads(m1, m2));
const made = writes.filter(([, n]) => n === "RaunTruth-models.json");
await check(JSON.stringify(made) === '[["create","RaunTruth-models.json"]]' && study().summaries?.[A.id] === summaryFile()?.id, "writes the folder's summary once and names it in the study file", { made, summaries: study().summaries });
const doc = summary();
await check(doc.format === "rauntruth-models/1" && doc.images[a1.id]?.modified === m1.modified && doc.images[a1.id].measures.pixels === 7 && doc.images[a2.id].measures.pixels === 3 && doc.images[a1.id].started === "by hand",
  "each entry holds the model's file time, the study's measures by key and what it started from", doc);
await check(!("drawing" in doc.images[a1.id]) || doc.images[a1.id].drawing === null, "a study giving no drawing leaves none in the entry", doc.images[a1.id]);
r = await rows(page);
await check(r["a1.png"].count === "7" && r["a2.png"].count === "3" && r["a1.png"].mark && !r["a1.png"].dots, "the counts are back, and each row shows the small mark of a model in place of a drawing", r);
await check(await updateOff(page), "with nothing changed Update previews is not offered");
const marked = writes.length;
await page.reload(); // visits again on purpose (a reload is the subject): that a visit reads no model nor writes is the case
await page.waitForFunction(() => document.querySelectorAll("#images-rows .img-row").length === 2);
await idle(page);
await check(JSON.stringify(reads(m1, m2)) === "[1,1]" && writes.length === marked, "and a visit again reads no model and writes nothing", { reads: reads(m1, m2), writes: writes.slice(marked) });
await page.context().close();

// the study that gives a drawing: models saved since the summary
w.rewriteFile(m1, model("a1.png", 9, [{ id: "m1", x: 10, y: 20 }, { id: "m2", x: 40, y: 30 }, { id: "m3", x: 60, y: 50 }]));
w.rewriteFile(m2, model("a2.png", 3, [{ id: "m1", x: 20, y: 15 }]));
page = await visit();
r = await rows(page);
await check(r["a1.png"].edited === drive.get(m1.id).modified && r["a1.png"].count === "—" && !r["a1.png"].dots && !r["a1.png"].mark && r["a2.png"].count === "—",
  "a model rewritten since the summary shows its lock and last edit from the listing and '—' for the count, with no drawing and no mark", r);
await check(!/stale|old|out of date|newer|update/i.test(r["a1.png"].text) && !(await page.evaluate(() => /stale|out of date|newer than/i.test(document.querySelector("#images-rows").textContent.replace(/\d+ previews? out of date · Update/, "")))), "and nothing on the row or the page says anything about it", r["a1.png"].text);
await page.click('#images-rows .img-row:has(.name:text-is("a1.png")) .label .name');
const open1 = await page.evaluate(() => Object.fromEntries([...document.querySelectorAll("#detail-pane [data-fact]")].map((f) => [f.dataset.fact, f.textContent.trim()])));
await check(open1.started === "—" && open1.reviewed === "—" && open1.history === "—", "selected, its model's facts show '—'", open1);
await page.click("#batch-clear");
const before = reads(m1, m2);
await press(page);
const after = reads(m1, m2);
await check(after[0] === before[0] + 1 && after[1] === before[1] + 1, "Update previews reads the models newer than their entries", { before, after });
r = await rows(page);
await check(r["a1.png"].count === "9" && r["a1.png"].dots === 3 && r["a2.png"].dots === 1, "and the count and the drawing are back", r);
await check(JSON.stringify(writes.filter(([, n]) => n === "RaunTruth-models.json").map(([k]) => k)) === '["create","replace"]', "the summary replaced once, not made anew", writes.filter(([, n]) => n === "RaunTruth-models.json"));
await page.click('#images-rows .img-row:has(.name:text-is("a1.png")) .label .name');
const open2 = await page.evaluate(() => Object.fromEntries([...document.querySelectorAll("#detail-pane [data-fact]")].map((f) => [f.dataset.fact, f.textContent.trim()])));
await check(open2.started === "by hand" && open2.history !== "—", "selected, its facts come from the summary again", open2);
await page.context().close();

// one model rewritten: that one alone is read
w.rewriteFile(m2, model("a2.png", 5, [{ id: "m1", x: 20, y: 15 }]));
page = await visit();
const mark = reads(m1, m2);
await press(page);
const one = reads(m1, m2);
await check(one[0] === mark[0] && one[1] === mark[1] + 1, "after one model is rewritten, Update previews reads that one alone", { mark, one });
await check(summary().images[a2.id].measures.pixels === 5 && (await rows(page))["a2.png"].count === "5", "and its entry is the new one", summary().images[a2.id]);
await page.context().close();

// a model removed: its entry is dropped
w.removeFile(FILES.find((f) => f.id === m2.id));
page = await visit();
await check(!(await updateOff(page)), "an entry whose model is gone leaves Update previews on");
await press(page);
await check(Object.keys(summary().images).join() === a1.id, "and Update previews drops it", summary());
await check(!drive.calls.some((c) => c.kind === "write" && /\.needs_gt/.test(c.url)), "no marker file is written");
await done(0);
