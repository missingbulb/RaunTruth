// Drives req/shell/extractions/summary and req/shell/data/update-previews (its model summary) in headless Chromium on TestStudy against the stand-in
// Google of stand_in_drive.mjs: a folder of two images with a model each and no summary. Study Setup, opening, reads the models once, writes the
// folder's summary once and names it in the study file in the same act, unasked; a visit with nothing changed reads no model; a model saved since
// the summary is read on the next visit, alone; an entry whose model is gone is dropped; Update previews is never offered for models; a study
// giving no drawing shows the small mark that an image has a model; and the study's reading of a model runs in the
// sandbox, never in Setup's page. Exits 1 on a failed check, 2 when it cannot run.
//   node web-tests/setup_images_summary_driver.mjs ANSWERS STUDIES ROOT
import { standIn, idle, image, modelBytes, TAGGER, look, testStudyFile } from "./world.mjs";

const [answers, studies, rootDir] = process.argv.slice(2);
const { w, root, open, visitedAgain, deviceOf, check, done } = await standIn({ answers, studies, rootDir, gt: false });

const model = (name, count, marks) => Buffer.from(JSON.stringify({ format: "rauntruth-model/2", study: "teststudy/1", image: { name },
  model: { labels: [{ threshold: 100, count }], marks, checked: false, size: [80, 60] }, history: [], snapshots: {} }));
const A = root.folder("Slides");
const a1 = A.holds(image.png("a1.png", { width: 80, height: 60, seed: 1 })), a2 = A.holds(image.png("a2.png", { width: 80, height: 60, seed: 2 }));
const m1 = A.holds({ name: "a1_model.json", bytes: model("a1.png", 7, [{ id: "m1", x: 10, y: 20 }, { id: "m2", x: 40, y: 30 }]) });
const m2 = A.holds({ name: "a2_model.json", bytes: model("a2.png", 3, [{ id: "m1", x: 20, y: 15 }]) });
root.saysStudy({ folders: [A.id] });
const KINDS = { files: { from: ["store"], accept: ".png,.json", empty: "Load an image." } };
const study = () => JSON.parse(w.driveFiles().find((f) => f.parent === root.id && f.name === "rauntruth-study.json").bytes.toString());
const summaryFile = () => w.driveFiles().find((f) => f.parent === A.id && f.name === "RaunTruth-models.json");
const summary = () => JSON.parse(summaryFile().bytes.toString());
const reads = (...ms) => ms.map((m) => w.driveCalls().filter((c) => c.kind === "download" && c.id === m.id).length);
const rows = (page) => look(page, () => Object.fromEntries([...document.querySelectorAll("#images-rows .img-row")].map((r) => [r.querySelector(".label .name").textContent, {
  lock: r.querySelector(".model")?.dataset.state ?? null, edited: r.querySelector("time.edited")?.getAttribute("datetime") ?? null, count: r.querySelector(".count")?.textContent ?? null,
  dots: r.querySelectorAll(".pic svg.drawing circle").length, mark: !!r.querySelector(".pic .model-mark"), text: r.textContent.replace(/\s+/g, " ").trim(),
  final: r.querySelector(".side .model-final")?.textContent ?? null, progress: r.querySelector(".side .model-progress")?.textContent ?? null, help: r.querySelector(".model")?.dataset.help ?? null,
  wanted: r.classList.contains("wanted") && r.querySelector(".strip")?.textContent === "Wanted" }])));
// Update previews off: not offered, or offered and waiting
const updateOff = (page) => look(page, () => document.querySelector(".folder-head .update-previews")?.disabled ?? true);
// served so, a study's module says so where a page runs it: the sandbox runs it with no window
const actions = (text) => ({ arranging: (d) => d.servesTestStudyFile("web/model/gt_actions.js", `${text}\nif (globalThis.window) throw new Error("a study's module run in the page");\n`) });
const visit = async (options = actions(testStudyFile("web/model/gt_actions.js"))) => { const page = await open(true, { setup: true, study: KINDS, ...options }); await page.waitForFunction(() => document.querySelectorAll("#images-rows .img-row").length === 2); await idle(page); return page; };
const plain = testStudyFile("web/model/gt_actions.js").replace(/\/\/ what a thumbnail draws[\s\S]*?\n}\n/, "");

// a study that gives no drawing: its images show the mark that they have a model
let page = await visit(actions(plain));
await check(JSON.stringify(reads(m1, m2)) === "[1,1]", "opening reads each model once, unasked", reads(m1, m2));
const made = w.driveWrites().filter(([, n]) => n === "RaunTruth-models.json");
await check(JSON.stringify(made) === '[["create","RaunTruth-models.json"]]' && study().summaries?.[A.id] === summaryFile()?.id, "writes the folder's summary once and names it in the study file", { made, summaries: study().summaries });
const doc = summary();
await check(doc.format === "rauntruth-models/1" && doc.images[a1.id]?.modified === m1.modified && doc.images[a1.id].measures.pixels === 7 && doc.images[a2.id].measures.pixels === 3 && doc.images[a1.id].started === "by hand",
  "each entry holds the model's file time, the study's measures by key and what it started from", doc);
await check(doc.images[a1.id].final === false && doc.images[a1.id].progress === 0 && doc.images[a1.id].saved_by === null,
  "and whether the study calls it final, its progress where the study says one, and who saved it last, null where its history names no one", doc.images[a1.id]);
await check(!("drawing" in doc.images[a1.id]) || doc.images[a1.id].drawing === null, "a study giving no drawing leaves none in the entry", doc.images[a1.id]);
let r = await rows(page);
await check(r["a1.png"].count === "7" && r["a2.png"].count === "3" && r["a1.png"].mark && !r["a1.png"].dots && r["a1.png"].edited === m1.modified,
  "each row shows its count, the listing's last edit and the small mark of a model in place of a drawing", r);
await check(!/stale|old|out of date|newer|update/i.test(r["a1.png"].text), "no element on the card says anything about it", r["a1.png"].text);
await check(!r["a1.png"].final && r["a1.png"].progress === "0%" && !r["a1.png"].wanted, "a model not final shows the study's progress, not the Final mark", r["a1.png"]);
await check(await updateOff(page), "Update previews is not offered: photos need no preview, and models are not its to count");
const marked = w.driveWrites().length;
await visitedAgain(page, { until: "none" }); // visits again on purpose (a reload is the subject): that a visit reads no model nor writes is the case
await page.waitForFunction(() => document.querySelectorAll("#images-rows .img-row").length === 2);
await idle(page);
await check(JSON.stringify(reads(m1, m2)) === "[1,1]" && w.driveWrites().length === marked, "and a visit again reads no model and writes nothing", { reads: reads(m1, m2), writes: w.driveWrites().slice(marked) });
await deviceOf(page).close();

// the study that gives a drawing: models saved since the summary are read on the next visit
w.rewriteFile(m1, await modelBytes({ tagger: TAGGER, created: "2026-12-01T09:00:00.000Z", format: "rauntruth-model/2", study: "teststudy/1", image: { name: "a1.png" },
  labels: [{ threshold: 100, count: 9 }], marks: [{ id: "m1", x: 10, y: 20 }, { id: "m2", x: 40, y: 30 }, { id: "m3", x: 60, y: 50 }], checked: true, size: [80, 60] }));
w.rewriteFile(m2, model("a2.png", 3, [{ id: "m1", x: 20, y: 15 }]));
const before = reads(m1, m2);
page = await visit();
const after = reads(m1, m2);
await check(after[0] === before[0] + 1 && after[1] === before[1] + 1, "opening reads the models newer than their entries", { before, after });
r = await rows(page);
await check(r["a1.png"].count === "9" && r["a1.png"].dots === 3 && r["a2.png"].dots === 1 && r["a1.png"].edited === w.driveFile(m1.id).modified, "and the count and the drawing are the new ones", r);
await check(JSON.stringify(w.driveWrites().filter(([, n]) => n === "RaunTruth-models.json").map(([k]) => k)) === '["create","replace"]', "the summary replaced once, not made anew", w.driveWrites().filter(([, n]) => n === "RaunTruth-models.json"));
await check(await updateOff(page), "and nothing offers to update anything");
await check(summary().images[a1.id].final === true && summary().images[a1.id].saved_by === TAGGER, "a final model's entry says so, and who saved it last", summary().images[a1.id]);
await check(r["a1.png"].final === "100%" && r["a1.png"].progress === null && r["a1.png"].help.includes(TAGGER) && !r["a2.png"].final,
  "its card shows 100%, the Final mark, in place of the progress, and the model's help names who saved it last", r);
await page.click('#images-rows .img-row:has(.name:text-is("a1.png")) .label .name');
const open2 = await look(page, () => Object.fromEntries([...document.querySelectorAll("#detail-pane [data-fact]")].map((f) => [f.dataset.fact, f.textContent.trim()])));
await check(open2.started === "by hand" && open2.history !== "—", "selected, its facts come from the summary", open2);
await deviceOf(page).close();

// one model rewritten: that one alone is read
w.rewriteFile(m2, model("a2.png", 5, [{ id: "m1", x: 20, y: 15 }]));
const mark = reads(m1, m2), asked = w.driveCalls().length, saved = w.driveWrites().length;
page = await visit();
const one = reads(m1, m2);
const rootReads = w.driveCalls().slice(asked).filter((c) => (c.kind === "list" && c.parent === root.id) || (c.kind === "download" && w.driveFile(c.id)?.parent === root.id)).map((c) => `${c.kind} ${c.id ?? c.parent}`);
await check(rootReads.length === 3 && new Set(rootReads).size === 3 && w.driveWrites().length === saved + 1,
  "the summary is written in one write, the study's folder, settings and index read once in the visit and not again for it", { rootReads, writes: w.driveWrites().slice(saved) });
await check(one[0] === mark[0] && one[1] === mark[1] + 1, "after one model is rewritten, opening reads that one alone", { mark, one });
await check(summary().images[a2.id].measures.pixels === 5 && (await rows(page))["a2.png"].count === "5", "and its entry is the new one", summary().images[a2.id]);
await deviceOf(page).close();

// a model removed: its entry is dropped
w.removeFile(w.driveFiles().find((f) => f.id === m2.id));
page = await visit();
await check(Object.keys(summary().images).join() === a1.id, "a model removed, opening drops its entry", summary());
await check(!w.driveCalls().some((c) => c.kind === "write" && /\.needs_gt/.test(c.url)), "no marker file is written");
await done(0);
