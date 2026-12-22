// Drives req/shell/batch in headless Chromium on TestStudy, against the stand-in Google of stand_in_drive.mjs serving ROOT
// (three images, the study index naming them with group tags, one hidden) and the stand-in worker answering from ANSWERS: Batch run…
// in the avatar's menu only for someone who may save in a stage that opens it; its dialog listing the index's images flat by name,
// the hidden one to the study's owner alone; Run saving a model for each picked image with none and leaving one that has a model;
// the page's address as it was after a run; Stop ending the run after the image under way; Close and Escape waiting while it runs. Exits 1 on a failed check, 2 when it
// cannot run.
//   node web-tests/batch_run_driver.mjs ANSWERS STUDIES ROOT
import fs from "node:fs";
import { createHash } from "node:crypto";
import { standIn } from "./stand_in_drive.mjs";
import { modelName } from "../web/formats/image_names.js";
import { idle } from "./page_until.mjs";
import { held } from "./held.mjs";
import { unsettled } from "./page_acts.mjs";
import { RUN } from "./deadlines.mjs";
import { modelBytes } from "./world.mjs";
import { expecting } from "./harness.mjs";
import { covering } from "./instruments/store_cells.mjs";

const [answers, studies, rootDir] = process.argv.slice(2);
const { w, drive, ROOT, FILES, studyFile, open, check, done } = await standIn({ answers, studies, rootDir });
const OTHER = "someone@example.com";

const names = fs.readdirSync(rootDir).filter((n) => n.endsWith(".png")).sort();
// the images are in a data folder of their own, which the study file lists and Drive lets a tagger write, as it does not the root
const DATA = w.of(ROOT).folder("Data").public().id;
for (const f of FILES.filter((g) => g.parent === ROOT && names.includes(g.name))) w.moveFile(f, DATA);
w.of(DATA).writableOnlyBy("tester@example.com", OTHER);
const fileOf = (n) => FILES.find((f) => f.parent === DATA && f.name === n);
const shaOf = (n) => createHash("sha256").update(fileOf(n).bytes).digest("hex");
const modelOf = (n) => FILES.find((f) => f.parent === DATA && f.name === modelName(n));
// the study index as Study Setup writes it, each image numbered: img1 tagged wild-type, img2 and img3 mutant, img3 also hidden
const TAGS = { "img1.png": ["group:wild-type"], "img2.png": ["group:mutant"], "img3.png": ["group:mutant", "hidden"] };
studyFile({ stage: "Develop", group: "group", hide: ["hidden"], folders: [DATA], index: { built_by: "tester@example.com", built_at: "2026-12-01T10:00:00Z", folders: [{ id: DATA, name: "Study folder one" }],
  images: names.map((n, k) => ({ n: k + 1, id: fileOf(n).id, name: n, folder: DATA, path: ["Study folder one"], sha: shaOf(n), tags: TAGS[n] })), next: names.length + 1 } });
// img1 has a model already
const had = w.of(DATA).holds({ name: modelName("img1.png"), bytes: await modelBytes({ created: "2026-11-01T10:00:00Z", tagger: "tester@example.com",
  image: { name: "img1.png", sha256: shaOf("img1.png") }, labels: [{ threshold: 100, count: 3 }], checked: true }) }, { bySite: true });
const hadBytes = Buffer.from(had.bytes);
// the folder's model summary, which only Study Setup writes (req/shell/extractions/summary)
const summary = w.of(DATA).holds({ name: "RaunTruth-models.json", bytes: Buffer.from("{}") }, { bySite: true });

// whether the avatar's menu, opened, shows Batch run…, read once the menu's toggle has been handled
async function offered(page) {
  await page.evaluate(() => { window.menuToggled = new Promise((ok) => document.querySelector("#user-menu").addEventListener("toggle", () => ok(), { once: true })); });
  await page.click("#user-menu summary");
  await page.evaluate(() => window.menuToggled);
  const shown = await page.evaluate(() => document.querySelector("#open-batch-run").checkVisibility());
  await page.evaluate(() => { document.querySelector("#user-menu").open = false; });
  return shown;
}
// Batch run… pressed, its dialog listing the study's images: [[group's label, [image names]]]
async function listed(page) {
  await page.click("#user-menu summary");
  await page.click("#open-batch-run");
  await page.waitForFunction(() => document.querySelector("#batch-run-dlg").open && document.querySelectorAll("#batch-run-list .batch-group").length > 0);
  await idle(page);
  return page.evaluate(() => [...document.querySelectorAll("#batch-run-list .batch-group")].map((g) =>
    [g.querySelector("legend").textContent.replace(/\s+/g, " ").trim(), [...g.querySelectorAll(".batch-image .name")].map((n) => n.textContent)]));
}
const pick = (page, n) => page.check(`#batch-run-list label.batch-image:has(.name:text-is("${n}")) input.pick`);
const came = (page) => page.evaluate(() => Object.fromEntries([...document.querySelectorAll("#batch-run-list .batch-image")].map((l) => [l.querySelector(".name").textContent, l.querySelector(".came").textContent])));
const said = (page) => page.textContent("#batch-run-msg");
const ended = (page) => page.waitForFunction(() => document.querySelector("#batch-run-go").textContent === "Run" && /^(Done|Stopped|The run stopped|Your sign-in)/.test(document.querySelector("#batch-run-msg").textContent), null, { timeout: RUN });

// signed out: nobody may save, so the menu holds no Batch run…
let page = await open(false);
await check(!(await offered(page)), "signed out, the avatar's menu holds no Batch run…");
await page.context().close();

// in Review the stage closes it, for the owner too
studyFile({ stage: "Review" });
page = await open(true);
await check(!(await offered(page)), "in Review the avatar's menu holds no Batch run…, even for the study's owner");
await page.context().close();
studyFile({ stage: "Develop" });

// someone who may save, not the study's owner: offered it, listed the images by tag, the hidden one left out
page = await open(true, { email: OTHER, name: "Someone" });
await check(await offered(page), "someone who may save a model, in Develop, is offered Batch run…");
let groups = await listed(page);
await check(JSON.stringify(groups) === JSON.stringify([["All images (2)", ["img1.png", "img2.png"]]]),
  "its dialog lists the study's images flat by name, as Open Image does, grouping by nothing the settings file names, leaving out the one the study hides", groups);
await check(await page.evaluate(() => document.querySelector("#batch-run-go").disabled), "with nothing picked, Run is disabled");
await page.context().close();

// the study's owner: the hidden image listed too
page = await open(true);
groups = await listed(page);
await check(JSON.stringify(groups) === JSON.stringify([["All images (3)", ["img1.png", "img2.png", "img3.png"]]]),
  "to the study's owner the dialog lists the hidden image too", groups);
// the list's checkbox picks every image; one image unpicked leaves it part-ticked
await page.check('#batch-run-list .batch-group:has(.name:text-is("img2.png")) input.pick-group');
const part = async () => page.evaluate(() => { const g = document.querySelector("#batch-run-list .batch-group input.pick-group"); return { checked: g.checked, part: g.indeterminate, picked: [...document.querySelectorAll("#batch-run-list input.pick:checked")].length }; });
let state = await part();
await check(state.checked && !state.part && state.picked === 3, "the list's checkbox picks every image of it", state);
await page.uncheck('#batch-run-list label.batch-image:has(.name:text-is("img3.png")) input.pick');
state = await part();
await check(!state.checked && state.part && state.picked === 2, "one of them unpicked leaves the list's checkbox part-ticked", state);

// Run over img1 (a model already) and img2 (none): img2's model saved, img1's left as it was and not run
await pick(page, "img1.png");
const writes0 = drive.writes.length, calls0 = drive.calls.length, address = page.url(), entries = await page.evaluate(() => history.length);
await page.click("#batch-run-go");
await ended(page);
let result = await came(page);
const after = { address: page.url(), entries: await page.evaluate(() => history.length) };
await check(after.address === address && after.entries === entries, "Run leaves the page's address as it was, adding no history entry", { before: { address, entries }, after });
await check(/^Done: 1 model saved, 1 already had one\.$/.test(await said(page)) && result["img1.png"] === "already has a model" && result["img2.png"] === "model saved" && result["img3.png"] === "",
  "Run saves a model for the picked image with none and says the other already has one", { said: await said(page), result });
const saved = modelOf("img2.png");
await check(!!saved && JSON.parse(saved.bytes.toString()).image?.sha256 === shaOf("img2.png") && JSON.parse(saved.bytes.toString()).history[0].length === 1,
  "img2's model is beside it, for its image, naming no one", saved && JSON.parse(saved.bytes.toString()));
const downloaded = (n) => drive.calls.slice(calls0).some((c) => c.kind === "download" && c.id === fileOf(n).id);
await check(!downloaded("img1.png") && downloaded("img2.png"), "img1, which has a model, is not run: only img2 is read to run it", drive.calls.slice(calls0).filter((c) => c.kind === "download").map((c) => c.id));
await check(Buffer.compare(had.bytes, hadBytes) === 0 && !modelOf("img3.png"), "img1's model is untouched and the unpicked img3 has none", FILES.filter((f) => f.parent === DATA).map((f) => f.name));
await check(!FILES.some((f) => f.folder && f.name === "Runs"), "and no run record is written anywhere", drive.writes.slice(writes0));
await check(!drive.calls.some((c) => c.id === summary.id) && !drive.writes.slice(writes0).some((x) => JSON.stringify(x).includes(summary.name)), "and the folder's model summary is neither read nor written", drive.writes.slice(writes0));
await idle(page);

// Stop: a run over img2 (its model taken off) and img3 holds at img2's model's write; while it runs Close and Escape wait and the
// checkboxes are locked; Stop, then the write let go, ends the run after img2, img3 not run
FILES.splice(FILES.indexOf(saved), 1);
await page.uncheck('#batch-run-list label.batch-image:has(.name:text-is("img1.png")) input.pick');
await pick(page, "img3.png");
const write = held();
drive.hold = (c) => (c.kind === "write" ? write.hold() : null);
await unsettled(page).click("#batch-run-go");
await write.asked;
const running = await page.evaluate(() => ({ go: document.querySelector("#batch-run-go").textContent, close: document.querySelector("#batch-run-close").disabled,
  boxes: [...document.querySelectorAll("#batch-run-list input")].every((b) => b.disabled) }));
await check(running.go === "Stop" && running.close && running.boxes, "while it runs Run reads Stop, Close is disabled and the checkboxes wait", running);
await unsettled(page).keyboard.press("Escape");
await unsettled(page).click("#batch-run-close", { force: true });
await check(await page.evaluate(() => document.querySelector("#batch-run-dlg").open), "Escape and Close leave the dialog open while it runs");
await unsettled(page).click("#batch-run-go");
drive.hold = () => null; write.release();
await ended(page);
result = await came(page);
await check(/^Stopped: 1 model saved\.$/.test(await said(page)) && result["img2.png"] === "model saved" && result["img3.png"] === "" && !!modelOf("img2.png") && !modelOf("img3.png"),
  "Stop ends the run once the image under way is saved: img2's model saved, img3 not run", { said: await said(page), result });
await idle(page);

// img3, still picked, read as the network goes, then as it is deleted from the store: each run stops on it, saying why
const third = fileOf("img3.png"), gate = held();
drive.hold = (c) => (c.kind === "download" && c.id === third.id ? gate.hold() : null);
await expecting(/ERR_INTERNET_DISCONNECTED|ERR_FAILED|Failed to fetch|offline/i, async () => {
  await covering(page, "study.batchImage", "id", "offline", async () => {
    await unsettled(page).click("#batch-run-go");
    await gate.asked;
    await page.context().setOffline(true, { cutting: true });
    await ended(page);
  });
  drive.hold = () => null; gate.release();
}, { maybe: true });
await check(/^The run stopped/.test(await said(page)) && !modelOf("img3.png"), "the network gone as img3 is read stops the run there, saying so", await said(page));
await page.context().setOffline(false);
await idle(page);
w.removeFile(third);
await expecting(/404|not found/i, () => covering(page, "study.batchImage", "id", "deleted", async () => {
  await page.click("#batch-run-go");
  await ended(page);
}));
await check(/^The run stopped/.test(await said(page)) && !modelOf("img3.png"), "img3 deleted from the store stops the run there, saying so", await said(page));
await idle(page);
await page.click("#batch-run-close");
await check(!(await page.evaluate(() => document.querySelector("#batch-run-dlg").open)), "once it has ended, Close closes the dialog");
await page.context().close();

// someone Drive lets only view the images' folder may not save a model: no Batch run…
w.of(DATA).viewableOnly();
page = await open(true, { email: OTHER, name: "Someone" });
await check(!(await offered(page)), "someone who may not save a model is offered no Batch run…");
await page.context().close();
await done(0);
