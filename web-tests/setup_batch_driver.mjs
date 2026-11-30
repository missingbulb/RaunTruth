// Drives req/setup/batch in headless Chromium on the fixture study, against the stand-in Google of stand_in_drive.mjs serving ROOT
// (three images) and the stand-in worker answering from ANSWERS: the owner on Study Setup selects images of a folder and acts on the
// selection. Run analysis gives each an Analysis File at the default algorithm's version and the image's model where it has none,
// leaving one there alone unless Replace models is ticked; a rerun writes none, a token run out holds the run until the next click,
// and Mark official marks each image the run reached, Undo taking the marks off; Hide tags them hidden and Request GT marks each as
// needing ground truth.
// Exits 1 on a failed check, 2 when it cannot run.
//   node web-tests/setup_batch_driver.mjs ANSWERS STUDIES ROOT
import fs from "node:fs";
import path from "node:path";
import { createHash } from "node:crypto";
import { standIn } from "./stand_in_drive.mjs";
import { expecting } from "./harness.mjs";
import { idle } from "./page_until.mjs";
import { readHistory } from "../web/truth_actions.js";

const [answers, studies, rootDir] = process.argv.slice(2);
// armed: the first run file Drive takes is the last the token lasts for: before Drive's next listing is answered the clock is put on
// and Google's window cannot open without a click to renew it
let armed = false, expiring = false, page = null;
const { w, drive, google, ROOT, FILES, GT, open, check, done } = await standIn({ answers, studies, rootDir,
  uploaded: (f) => { if (armed && /\.above__/.test(f.name)) { armed = false; expiring = true; } } });
drive.hold = async (call) => {
  if (!expiring || call.kind !== "list") return;
  expiring = false;
  google.answer = "blocked";
  await page.evaluate(() => { window.skew = 2 * 3600 * 1000; });
};

const names = fs.readdirSync(rootDir).filter((n) => n.endsWith(".png")).sort();
const shaOf = (n) => createHash("sha256").update(fs.readFileSync(path.join(rootDir, n))).digest("hex");
// the run records, in the Runs folder of the Analysis folder (req/shell/extractions/layout), and an image's model beside it
const runsFolder = () => FILES.find((f) => f.folder && f.name === "Runs" && f.parent === GT.extractions);
const runFiles = () => FILES.filter((f) => !f.folder && !!runsFolder() && f.parent === runsFolder().id);
const subOf = (n) => `${n.replace(/\.[^.]*$/, "")}__${shaOf(n).slice(0, 8)}`;
const runOf = (n) => runFiles().find((f) => f.name.startsWith(subOf(n) + "."));
const modelOf = (n) => FILES.find((f) => f.parent === GT.extractions && f.name === `${subOf(n)}.json`);
const study = () => JSON.parse(FILES.find((f) => f.parent === ROOT && f.name === "rauntruth-study.json").bytes.toString());
const said = (p) => p.evaluate(() => document.querySelector("#batch-msg").textContent);
const finished = async (p, re) => check(await p.evaluate((s) => new RegExp(s).test(document.querySelector("#batch-msg").textContent) && !document.querySelector("#batch-run").textContent.startsWith("Stop"), re.source),
  `the run ends saying ${re}`, { said: await said(p), run: await p.evaluate(() => document.querySelector("#batch-run").outerHTML + document.querySelector("#batch-bar").hidden) });
const clock = (ctx) => ctx.addInitScript(() => { const now = Date.now.bind(Date); window.skew = 0; Date.now = () => now() + window.skew; });
const folder = async (p) => {
  await p.waitForFunction(() => document.querySelectorAll("#data-tree .tree-folder").length >= 1);
  await p.click("#data-tree .tree-folder .name");
  await check(await p.evaluate(() => document.querySelectorAll("#folder-items .cell").length === 3 && /of 3 selected/.test(document.querySelector("#batch-for").textContent)), "the folder's three images listed");
};
const pick = (n) => `#folder-items .cell:has(.name:text-is("${n}")) .pick`;
const selected = async (p, n) => check((await p.textContent("#batch-for")).startsWith(`${n} of 3 selected`), `${n} of 3 selected`, await p.textContent("#batch-for"));
const status = (p) => p.textContent("#status");

// the folder chosen: a checkbox on each image, nothing selected, no bar of actions, no algorithm to choose, no aspect of its own
page = await open(true, { setup: true, prepare: clock });
await folder(page);
const first = await page.evaluate(() => ({ picks: document.querySelectorAll("#folder-items .cell .pick").length, bar: document.querySelector("#batch-bar").hidden,
  algorithm: !!document.querySelector("#batch-algorithm"), rail: !!document.querySelector('#setup-rail [data-aspect="batch"]'), says: document.querySelector("#batch-for").textContent }));
await check(first.picks === 3 && first.bar && !first.algorithm && !first.rail && /^0 of 3 selected/.test(first.says),
  "the folder's images each have a checkbox, none selected, no actions yet, no algorithm to choose and no aspect of its own", first);

// one image selected and run: its Analysis File alone, at the study's default algorithm, its result listed from the run
await page.click(pick("img2.png"));
await selected(page, 1);
await check(!(await page.evaluate(() => document.querySelector("#batch-bar").hidden)), "a selection shows the actions");
await page.click("#batch-run");
await finished(page, /^Done: 1 image run\./);
await check(runFiles().length === 1 && runFiles()[0].name.startsWith("img2__"), "one image selected, one run record, in the Runs folder: that image's", FILES.map((f) => f.name));
await check(!!modelOf("img2.png") && Buffer.compare(modelOf("img2.png").bytes, runFiles()[0].bytes) === 0, "and the image, which had no model, has the run's as its model", FILES.map((f) => f.name));
const listed = await page.evaluate(() => [...document.querySelectorAll("#batch-results li")].map((l) => l.textContent));
await check(listed.length === 1 && /^img2\.png/.test(listed[0]) && /Pixels counted: \d+/.test(listed[0]), "the run's result is listed for the image, the study's measure read from the run", listed);
await check(/Mark it official to see it in Results/.test(await said(page)), "and the bar says to mark it official to see it in Results", await said(page));
// the page done with what the run set off, so that what Results asks is told apart from it
await idle(page);
const asked = drive.calls.length;

// Results, before any mark: what was run and not marked, and the way back to it
await page.click('#setup-rail [data-aspect="results"]');
const pending = await page.evaluate(() => ({ text: document.querySelector("#results-pending").textContent, hidden: document.querySelector("#results-pending").hidden }));
await check(!pending.hidden && /^1 image was run but not marked official/.test(pending.text), "Results says how many images were run but not marked official", pending);
await check(drive.calls.length === asked, "... from what the page knows, asking the store nothing", drive.calls.slice(asked));
await page.click("#results-to-images");
await check(await page.evaluate(() => document.querySelector("#setup-aspect").dataset.aspect === "images" && !document.querySelector("#batch-bar").hidden), "and its link goes back to the images, the selection as it was");

// the three selected and run: an Analysis File each, named for the default algorithm and the version; the one done is skipped;
// img1, not migrated yet, whose model someone made by hand in its subfolder of before, keeps it
const byHand = w.of(GT.extractions).folder(subOf("img1.png"), { bySite: true }).holds({ name: "model.json", bytes: Buffer.from('{"by":"hand"}') }, { bySite: true });
await page.click("#batch-all");
await selected(page, 3);
await check(await page.evaluate(() => [...document.querySelectorAll("#folder-items .pick")].every((b) => b.checked)), "Select all selects them, their checkboxes ticked");
await page.click("#batch-run");
await finished(page, /^Done/);
const made = runFiles();
await check(made.length === 3, "the run wrote three Analysis Files", made.map((f) => f.name));
await check(names.every((n) => made.some((f) => f.name === `${subOf(n)}.above__standin0.json`)), "each is named for its image, the study's default algorithm and the version", made.map((f) => f.name));
await check(FILES.filter((f) => f.folder && f.name === "Runs").length === 1 && runsFolder().parent === GT.extractions, "all in the one Runs folder of the Analysis folder", made.map((f) => f.parent));
const read = (n) => JSON.parse(runOf(n).bytes.toString());
const doc = read(names[0]), logged = await readHistory(doc.history);
await check(doc.image.sha256 === shaOf(names[0]) && doc.tagger === undefined && logged.some((a) => a.type === "run" && a.algorithm.key === "above") && logged.every((a) => a.by === undefined),
  "a file holds the image's SHA, the run as the log keeps it and no person's name, in its history neither", { image: doc.image, tagger: doc.tagger, actions: logged.map((a) => [a.type, a.by]) });
await check(/^Done: 2 images run, 1 image already had it/.test(await said(page)), "the bar says how many ran and how many it skipped", await said(page));
const rows = await page.evaluate(() => [...document.querySelectorAll("#batch-results li")].map((l) => l.textContent));
await check(rows.length === 3 && rows.filter((r) => /already had one/.test(r)).length === 1 && rows.filter((r) => /Pixels counted: \d+/.test(r)).length === 2,
  "each image the run reached is listed: its result, or that it already had one", rows);
await check(byHand.bytes.toString() === '{"by":"hand"}' && !!modelOf("img3.png") && rows.filter((r) => /^img1\.png .*· its model kept$/.test(r)).length === 1,
  "the model made by hand is left alone, and its row says so; the image with none gets the run's", rows);

// again: every image already has one at that version, so nothing is written
const wrote = drive.writes.length;
await page.click("#batch-run");
await finished(page, /^Done: 0 images run, 3 images already had it/);
await check(drive.writes.length === wrote, "a rerun writes nothing: the images done are skipped", drive.writes.slice(wrote));

// Mark official: each image the run reached, in one write; then Undo takes the marks off, in one
const before = drive.writes.length;
await page.click("#batch-official");
await check(/^Marked 3 images official/.test(await said(page)), "Mark official says it marked the three", await said(page));
const official = () => Object.fromEntries(Object.entries(study().marks || {}).map(([sha, m]) => [sha, m.official?.file]));
await check(names.every((n) => official()[shaOf(n)] === runOf(n).id),
  "each image's official mark names its run's file", official());
await check(names.every((n) => study().marks[shaOf(n)].official.by === null), "a run's mark names no author", study().marks);
await check(drive.writes.length === before + 1, "... in one write", drive.writes.slice(before));
await check(/^Marked 3 images official in the study\./.test(await status(page)), "and the status line says so", await status(page));
await check((await page.textContent("#batch-official")) === "Official ✓ · Undo", "the button then offers to undo it", await page.textContent("#batch-official"));
await page.click("#batch-official");
await check(await page.textContent("#batch-official") === "Mark official" && names.every((n) => !official()[shaOf(n)]) && drive.writes.length === before + 2, "Undo takes the three marks off, in one write", { marks: official(), writes: drive.writes.slice(before) });
// Replace models ticked: img1's model is the run's, read from the run's own file, nothing run again
await check(await page.evaluate(() => !document.querySelector("#batch-over").checked), "Replace models is off until the owner ticks it");
await page.click("#batch-all");
await page.click(pick("img1.png"));
await page.check("#batch-over");
const over = drive.writes.length;
await page.click("#batch-run");
await finished(page, /^Done: 0 images run, 1 image already had it/);
await check(JSON.stringify(drive.writes.slice(over)) === JSON.stringify([["create", `${subOf("img1.png")}.json`]]) && Buffer.compare(modelOf("img1.png").bytes, runOf("img1.png").bytes) === 0
  && byHand.bytes.toString() === '{"by":"hand"}', "ticked, the run writes img1's model in the Analysis folder, from its run's file, leaving the file of before alone and writing nothing else", drive.writes.slice(over));
await page.context().close();

// the token runs out after the first: the run is held, the next click goes on with the other two
for (const f of runFiles()) FILES.splice(FILES.indexOf(f), 1);
armed = true;
page = await open(true, { setup: true, prepare: clock });
await folder(page);
await expecting(/sign-in has run out|popup_failed_to_open/, async () => {
  await page.click("#batch-all");
  await page.click("#batch-run");
  await finished(page, /sign-in ran out/);
  await check(runFiles().length === 1 && /held \(1 image run\)/.test(await said(page)), "with the token run out after one image, the run holds with one file written", { files: runFiles().length, said: await said(page) });
  await check(await page.evaluate(() => document.querySelector("#batch-run").textContent === "Run analysis" && !document.querySelector("#batch-run").disabled), "and Run analysis is there for the next click");
  google.answer = "grant";
  await page.evaluate(() => { window.skew = 0; });
  await page.click("#batch-run");
  await finished(page, /^Done/);
  await check(runFiles().length === 3 && /2 images run, 1 image already had it/.test(await said(page)), "the next click goes on: the other two follow, the first is not run again", { files: runFiles().length, said: await said(page) });
}, { maybe: true });

// Select all again unselects
await page.click("#batch-all");
await selected(page, 0);
await check(await page.evaluate(() => [...document.querySelectorAll("#folder-items .pick")].every((b) => !b.checked)), "Select all again unselects every image");

// Request GT: each selected image marked as needing ground truth, a file each in the Analysis folder
const markers = () => FILES.filter((f) => f.parent === GT.extractions && /\.needs_gt$/.test(f.name)).map((f) => f.name).sort();
await page.click(pick("img1.png")); await page.click(pick("img3.png"));
await selected(page, 2);
await page.click("#batch-gt");
await check(/^Requested ground truth for 2 images\./.test(await status(page)) && markers().length === 2 && markers().every((m) => /^img[13]__/.test(m)), "Request GT marks each selected image as needing ground truth", markers());
await check(await page.evaluate(() => document.querySelectorAll('#folder-items .mark-gt[aria-pressed="true"]').length === 2), "two images' buttons pressed");
const requested = await page.evaluate(() => [...document.querySelectorAll("#folder-items .cell")].map((c) => `${c.querySelector(".name").textContent}: ${c.querySelector(".mark-gt").textContent}`));
await check(requested.join("|") === "img1.png: GT requested|img2.png: Request GT|img3.png: GT requested", "their buttons read GT requested, the other's Request GT", requested);

// Hide: each selected image tagged hidden, and hidden a tag that hides
await selected(page, 0);
await page.click(pick("img2.png"));
await selected(page, 1);
await page.click("#batch-hide");
await check(/^Hid 1 image from the study\./.test(await status(page)), "Hide says it hid the image", await status(page));
const kept = study(), img2 = FILES.find((f) => f.name === "img2.png").id;
await check((kept.hide || []).includes("hidden") && (kept.tags?.images?.[img2]?.tags || []).includes("hidden") && Object.keys(kept.tags?.images || {}).length === 1,
  "Hide tags the selected image hidden, and hidden becomes a tag that hides", { hide: kept.hide, tags: kept.tags });
await check(await page.evaluate(() => document.querySelectorAll("#folder-items .cell .pick").length === 3 && document.querySelector("#batch-for").textContent.startsWith("0 of 3 selected")), "the folder is drawn again after the write, nothing selected");
const cellTags = await page.evaluate(() => document.querySelector("#folder-items .cell:nth-of-type(2) .tags").textContent);
await check(/hidden/.test(cellTags), "its cell shows the tag, once the folder is drawn again", cellTags);
await done(0);
