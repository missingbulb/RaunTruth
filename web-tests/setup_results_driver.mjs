// Drives req/setup/results in headless Chromium on TestStudy, against the stand-in Google of stand_in_drive.mjs serving ROOT
// (three images): locked models seeded on two of them, one an algorithm's extraction and one a person's, and the third carrying a GT and
// an official mark of before. Study Setup's Results box reads nothing until Show results is pressed; then it lists one row per image with a
// locked model (the image, the algorithm and version or "by hand", the study's measures) and the totals last; Download CSV saves the same
// rows from the page, asking nothing of the network; each press reads the locks afresh. A measure's column is titled by the study's own
// title of it, whatever label a settings file of before still holds.
// Exits 1 on a failed check, 2 when it cannot run.
//   node web-tests/setup_results_driver.mjs ANSWERS STUDIES ROOT
import fs from "node:fs";
import path from "node:path";
import { createHash } from "node:crypto";
import { standIn, idle, personFile, aspect, modelBytes, look, download, unsettled } from "./world.mjs";
import { writeHistory } from "../web/models/truth_actions.js";

const [answers, studies, rootDir] = process.argv.slice(2);
const { ROOT, w, studyFile, open, check, done } = await standIn({ answers, studies, rootDir, rooted: true });
// a root of the earlier layout still holds an Analysis folder: nothing reads it
const leftover = w.of(ROOT).folder("Analysis", { bySite: true }).writableByAnyone();
const Y = "y@lab.example";

const shaOf = (n) => createHash("sha256").update(fs.readFileSync(path.join(rootDir, n))).digest("hex");
const subOf = (name) => w.of(leftover.id).folder(`${name.replace(/\.[^.]*$/, "")}__${shaOf(name).slice(0, 8)}`, { bySite: true });
const body = (name, extra, count) => modelBytes({ created: "2026-11-01T10:00:00Z", image: { name, sha256: shaOf(name) }, labels: [{ threshold: 100, count }], marks: [{ id: "m1", x: 12, y: 12 }], checked: true, ...extra });
// img1's locked model is a batch run's of the algorithm `above` (it names no tagger and begins with that run); img2's is y's own; img3 has
// only the marks of before, GT and official, on y's own
const run1 = subOf("img1.png").holds({ name: "run_above__abcdef01.json",
  bytes: await body("img1.png", { created: undefined, history: await writeHistory([{ type: "run", at: "2026-11-01T10:00:00.000Z", algorithm: { key: "above", params: { threshold: 128 } }, version: { site: "1.0", code: "abcdef0123456789" }, output: {} }]) }, 7) }, { bySite: true });
const own2 = subOf("img2.png").holds({ name: await personFile(Y), bytes: await body("img2.png", { tagger: Y }, 5) }, { bySite: true });
const own3 = subOf("img3.png").holds({ name: await personFile(Y), bytes: await body("img3.png", { tagger: Y }, 9) }, { bySite: true });
studyFile({ stage: "Analyze", measures: { pixels: "Squares" }, marks: { [shaOf("img1.png")]: { locked: { file: run1.id, by: Y } }, [shaOf("img2.png")]: { locked: { file: own2.id, by: Y } },
  [shaOf("img3.png")]: { gt: { file: own3.id, by: Y }, official: { file: own3.id, by: Y } } } });
const locked = new Set([run1.id, own2.id]);
const readsOf = (ids) => w.driveCalls().filter((c) => c.kind === "download" && ids.has(c.id));
const table = (page) => look(page, () => ({
  rows: [...document.querySelectorAll("#results-scroll table tbody tr")].map((r) => [...r.cells].map((c) => c.textContent.trim())),
  head: [...document.querySelectorAll("#results-scroll table thead th")].map((c) => c.textContent.trim()),
  total: [...(document.querySelector("#results-scroll table tfoot tr")?.cells ?? [])].map((c) => c.textContent.trim()),
}));

const heard = [];
const page = await open(true, { setup: true, arranging: (d) => d.hears((url) => heard.push(url)) });
await page.waitForFunction(() => document.querySelectorAll("#setup-rail [data-folder]").length >= 1);
await idle(page);
await aspect(page, "results");
await check(await look(page, () => document.querySelector("#results-box")?.checkVisibility() === true && !!document.querySelector("#results-box").closest("#results")), "Study Setup has Results, a section of its own");
const show = await look(page, () => [document.querySelector("#results-show")?.textContent.trim(), document.querySelector("#results-show")?.dataset.help, document.querySelectorAll("#results .hint:not(#results-msg)").length]);
await check(show[0] === "Show results" && show[1] === "Reads each image's locked model, only when you press it. To run the algorithm on many images at once, use Batch run… on the study page, in the menu under your picture." && !show[2], "it offers a Show results button, saying what it reads in its hover help rather than a line", show);
await check(await look(page, () => !document.querySelector("#results-csv")?.checkVisibility()) && (await table(page)).rows.length === 0, "with nothing read yet there is no table and no download");
await check(readsOf(locked).length === 0 && readsOf(new Set([own3.id])).length === 0, "opening Study Setup reads no extraction of an image's results", readsOf(locked).map((c) => c.id));

// read slowly, the line of its own says so
let go;
const slow = new Promise((ok) => { go = ok; });
w.driveHolds((call) => (call.kind === "download" && locked.has(call.id) ? slow : null));
await unsettled(page).click("#results-show");
await page.waitForFunction(() => document.querySelector("#results-show").disabled);
await check(/^Reading the locked models/.test(await page.textContent("#results-msg")), "while the results are read their own line says so", await page.textContent("#results-msg"));
go();
w.driveHolds(null);
await idle(page);
let t = await table(page);
await check(JSON.stringify(t.head) === JSON.stringify(["Image", "Algorithm", "Pixels counted"]), "the table's columns are the image, the algorithm and the study's measures, by the study's own titles", t.head);
await check(JSON.stringify(t.rows) === JSON.stringify([["img1.png", "above abcdef01", "7"], ["img2.png", "by hand", "5"]]), "one row per image with a locked model, none for the image with only the GT and official marks of before", t.rows);
await check(JSON.stringify(t.total) === JSON.stringify(["Total (2 images)", "", "12"]), "the totals come last", t.total);
await check(readsOf(locked).length === 2 && readsOf(new Set([own3.id])).length === 0, "the press read the two locked models and nothing else", readsOf(new Set([own3.id])).length);

// the CSV is made on the page from those rows: no request goes out for it
const before = w.driveCalls().length;
let saved;
const from = heard.length;
saved = await download(page, () => page.click("#results-csv"));
const seen = heard.slice(from);
const csv = saved.text;
await check(saved.name === "results.csv" || /results\.csv$/.test(saved.name), "Download CSV saves a file named for the results", saved.name);
await check(csv === "Image,Algorithm,Pixels counted\nimg1.png,above abcdef01,7\nimg2.png,by hand,5\nTotal (2 images),,12\n", "the CSV holds the same rows and the totals", csv);
await check(w.driveCalls().length === before && !seen.some((u) => !u.startsWith("blob:")), "downloading it asks the network for nothing", seen);
await check(await page.textContent("#status") === "Saved results.csv.", "and the status line says the file was saved", await page.textContent("#status"));

// a lock added, as the study page writes it: the next press reads the locks again and lists that image too
studyFile({ marks: { [shaOf("img1.png")]: { locked: { file: run1.id, by: Y } }, [shaOf("img2.png")]: { locked: { file: own2.id, by: Y } },
  [shaOf("img3.png")]: { locked: { file: own3.id, by: Y } } } });
await page.click("#results-show");
t = await table(page);
await check(JSON.stringify(t.rows.map((r) => r[0])) === JSON.stringify(["img1.png", "img2.png", "img3.png"]) && t.total[2] === "21", "the next press lists the newly locked image too", t);

// locks taken off: the next press lists one row fewer
studyFile({ marks: { [shaOf("img1.png")]: { locked: { file: run1.id, by: Y } } } });
await page.click("#results-show");
t = await table(page);
await check(JSON.stringify(t.rows) === JSON.stringify([["img1.png", "above abcdef01", "7"]]) && t.total[2] === "7", "a press reads the locks again: an image no longer locked has no row", t);

// none locked: the box says so
studyFile({ marks: { [shaOf("img3.png")]: { official: { file: own3.id, by: Y } } } });
await page.click("#results-show");
t = await table(page);
const none = await page.textContent("#results-msg");
await check(t.rows.length === 0 && none === "No image has a locked model.", "with no image locked, no row, and the box says no image has a locked model", { rows: t.rows, said: none });
await done(0);
