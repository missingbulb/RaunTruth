// Drives req/setup/sources, req/setup/github-facts (the sub-tab's part) and req/shell/data/folders (its controls' new place) in headless
// Chromium on TestStudy, against the stand-in Google of stand_in_drive.mjs serving ROOT and the GitHub fake: Study Settings' Sources sub-tab
// lists where the study's things live in two sections, Google Drive and GitHub, each with one Open link, its rows plain text, and the
// study's folders added to the study and taken out of it there. Exits 1 on a failed check, 2 when it cannot run.
//   node web-tests/setup_sources_driver.mjs ANSWERS STUDIES ROOT [SHOTS]
import path from "node:path";
import { standIn } from "./stand_in_drive.mjs";
import { idle, until } from "./page_until.mjs";
import { expecting } from "./harness.mjs";
import { aspect, stageAct } from "./setup_page.mjs";

const [answers, studies, rootDir, shots] = process.argv.slice(2);
const { w, root, drive, ROOT, studyFile, open, check, done } = await standIn({ answers, studies, rootDir });
const shot = (page, name) => shots && page.screenshot({ path: path.join(shots, name + ".png") });
w.github.serves("teststudy", { schema: { title: "Fake model format", description: "The format, version 4 of it." } });

// the Data folder holds the study's folders; two are listed, and one lies elsewhere
const data = root.folder("Data"), alpha = data.folder("Alpha"), beta = data.folder("Beta"), gamma = data.folder("Gamma");
const elsewhere = w.folder("Elsewhere", { in: "someone" }).public();
const literature = root.folder("Literature");
studyFile({ data: data.id, folders: [alpha.id, beta.id] });
const saved = () => root.study().folders;
const sections = (page) => page.evaluate(() => Object.fromEntries([...document.querySelectorAll('[data-panel="sources"] section[data-section]')].map((s) => [s.dataset.section, {
  head: s.querySelector("h2")?.textContent.trim(),
  links: [...s.querySelectorAll("a")].map((a) => ({ text: a.textContent.trim(), href: a.href, target: a.target })),
  rows: Object.fromEntries([...s.querySelectorAll("li[data-row]")].map((li) => [li.dataset.row + (li.dataset.id ? ":" + li.dataset.id : ""), li.textContent.replace(/\s+/g, " ").trim()])),
  rowLinks: s.querySelectorAll("li a").length }])));
const chosen = async (page) => { await aspect(page, "sources"); await until(page, () => document.querySelector('[data-panel="sources"][data-read="done"]')); await idle(page); };

let page = await open(true, { setup: true });
await idle(page);
const reads = w.github.calls.length;
let from = drive.calls.length;
await chosen(page);
// what the store was asked since `from`: the names asked for, and how; the listings of the Data folder
const since = () => { const c = drive.calls.slice(from); return { batches: c.filter((x) => x.kind === "batch").length, names: c.filter((x) => x.fields === "name").map((x) => x.id).sort(),
  alone: c.filter((x) => x.fields === "name" && !x.batched).length, listings: c.filter((x) => x.kind === "list" && x.parent === data.id).length }; };
const first = since();
const s = await sections(page);
await shot(page, "sources");

// 6. two sections, each with exactly one link with its arrow, rows of plain text
await check(Object.keys(s).join() === "store,github" && s.store.head === "Google Drive" && s.github.head === "GitHub", "Sources has two sections, Google Drive and GitHub", s);
await check(s.store.links.length === 1 && /↗/.test(s.store.links[0].text) && s.store.links[0].href === `https://drive.google.com/drive/folders/${ROOT}?usp=sharing` && s.store.links[0].target === "_blank",
  "Google Drive has one Open ↗, to the root folder in Drive", s.store.links);
await check(s.github.links.length === 1 && /↗/.test(s.github.links[0].text) && s.github.links[0].href === "https://github.com/missingbulb/RaunTruth/tree/HEAD/studies/teststudy",
  "GitHub has one Open ↗, to the study's folder in the repo", s.github.links);
await check(s.store.rowLinks === 0 && s.github.rowLinks === 0, "and no row is a link");
await check(/Alpha/.test(s.store.rows["data:" + alpha.id] ?? "") && /Beta/.test(s.store.rows["data:" + beta.id] ?? "") && "root" in s.store.rows && "literature" in s.store.rows
  && /rauntruth-study\.json/.test(s.store.rows.settings ?? "") && "index" in s.store.rows, "the Drive rows name the root, the data folders, the Literature folder, the settings file and the index file", s.store.rows);
await check(/\.png/.test(s.store.rows.accepted ?? ""), "Files accepted is a row of the Drive section, with study.json's files.accept", s.store.rows.accepted);
await check(/Fake model format/.test(s.github.rows.format ?? "") && ["folder", "study", "algorithm", "scorer", "ui"].every((k) => k in s.github.rows),
  "the GitHub rows name the folder, study.json, the algorithm, the scorer and the UI controls, and the model format row shows the schema's title", s.github.rows);
await check(w.github.calls.length - reads === 1 && w.github.calls.every((c) => c.file === "model.schema.json"), "GitHub is asked for the schema alone, once", w.github.calls);

// the store's part: the names in one request, whatever the number of folders, and the Data folder listed once for its folders to add
await check(first.batches === 1 && first.alone === 0 && JSON.stringify(first.names) === JSON.stringify([ROOT, alpha.id, beta.id, literature.id].sort()),
  "the names of the root, the data folders and the Literature folder are asked for in one request, none on its own", first);
await check(first.listings === 1, "and the Data folder is listed once, for its folders to add", first);
await check(/Literature/.test(s.store.rows.literature ?? "") && !/—/.test(s.store.rows.root ?? "—"), "the root's row and the Literature folder's carry their names", s.store.rows);

// 7. adding a folder to the study and taking one out, from Sources
const folderRows = () => page.evaluate(() => [...document.querySelectorAll('[data-panel="sources"] li[data-row="data"]')].map((li) => li.querySelector(".name").textContent.trim()));
const unlisted = () => page.evaluate(() => [...document.querySelectorAll('[data-panel="sources"] [data-row="unlisted"] .name')].map((n) => n.textContent.trim()));
await check(JSON.stringify(await unlisted()) === JSON.stringify(["Gamma"]), "the Data folder's own folders that no listed folder is are offered, each to add", await unlisted());
from = drive.calls.length;
await page.click('[data-panel="sources"] [data-row="unlisted"] button:has-text("Add to study")');
await until(page, (n) => document.querySelectorAll('[data-panel="sources"] li[data-row="data"]').length === n, 3);
await idle(page);
await check(JSON.stringify(saved()) === JSON.stringify([alpha.id, beta.id, gamma.id]) && JSON.stringify(await folderRows()) === JSON.stringify(["Alpha", "Beta", "Gamma"]) && !(await unlisted()).length,
  "Add to study writes the folder into the study file and lists it in the section", { saved: saved(), shown: await folderRows() });
await check(!since().names.length, "with no name asked for again: the listing named the folder, and the rest were known", since());
const railFolders = () => page.evaluate(() => [...document.querySelectorAll("#setup-rail [data-folder]")].map((b) => b.querySelector(".name").textContent.trim()));
await check(JSON.stringify(await railFolders()) === JSON.stringify(["Alpha", "Beta", "Gamma"]), "and Images & Models lists the folder added, in the rail", await railFolders());
const cross = await page.evaluate((id) => getComputedStyle(document.querySelector(`[data-panel="sources"] li[data-id="${id}"] button[aria-label="Remove from study"] path`)).stroke, beta.id);
await check(cross !== "none", "Remove from study shows its cross: the icon's lines are drawn", cross);
await page.click('[data-panel="sources"] li[data-id="' + beta.id + '"] button[aria-label="Remove from study"]');
await until(page, (n) => document.querySelectorAll('[data-panel="sources"] li[data-row="data"]').length === n, 2);
await idle(page);
await check(JSON.stringify(saved()) === JSON.stringify([alpha.id, gamma.id]) && JSON.stringify(await unlisted()) === JSON.stringify(["Beta"]),
  "Remove from study takes it out of the study file, and the folder is offered again", { saved: saved(), unlisted: await unlisted() });
// a pasted link adds a folder elsewhere in Drive
await page.fill('[data-panel="sources"] input[type=url]', `https://drive.google.com/drive/folders/${elsewhere.id}`);
await page.click('[data-panel="sources"] button:has-text("Add folder")');
await until(page, (n) => document.querySelectorAll('[data-panel="sources"] li[data-row="data"]').length === n, 3);
await idle(page);
await check(saved().includes(elsewhere.id), "a pasted folder link adds that folder", saved());
await page.fill('[data-panel="sources"] input[type=url]', "not a link");
await page.click('[data-panel="sources"] button:has-text("Add folder")');
await check(/Paste the link of a folder/.test(await page.textContent('[data-panel="sources"] [role=status]')), "a pasted text that is no folder link is refused in words");
await page.context().close();

// the stage no longer lets the study's data change: nothing is added or taken out
studyFile({ stage: "Review" });
page = await open(true, { setup: true });
await idle(page);
from = drive.calls.length;
await chosen(page);
await check(!(await page.evaluate(() => !!document.querySelector('[data-panel="sources"] button, [data-panel="sources"] input'))), "in a stage that freezes the study's data, Sources has no control to add or take out a folder");
await check(since().listings === 0 && since().batches === 1, "and the Data folder is not listed, there being nobody to offer its folders to", since());
// the stage moved back to one that lets the data change: the folders to add are listed then
await stageAct(page, "#stage-back");
await page.waitForSelector("#stage-change-dlg[open]");
await page.click("#stage-change-go");
await until(page, () => document.querySelector('[data-panel="sources"] [data-row="unlisted"] button'));
await idle(page);
await check(since().listings === 1, "once the stage lets the study's data change again, the Data folder is listed, once, and its folders offered", since());
await page.context().close();

// the study's top Data folder is not one to take out: only the folders added under it offer Remove from study
studyFile({ stage: "Develop", folders: [data.id, alpha.id] });
page = await open(true, { setup: true });
await chosen(page);
const removable = await page.evaluate(() => Object.fromEntries([...document.querySelectorAll('[data-panel="sources"] li[data-row="data"]')]
  .map((li) => [li.dataset.id, !!li.querySelector('button[aria-label="Remove from study"]')])));
await check(removable[data.id] === false && removable[alpha.id] === true, "the study's top Data folder offers no Remove from study, a folder added under it does", removable);
await page.context().close();

// a root still holding the index and tags files of before, made by the page: a change of folders here writes the study as
// one file and trashes the old two, as any manager save does
studyFile({ stage: "Develop", folders: [alpha.id] });
const oldFiles = ["rauntruth-index.json", "rauntruth-tags.json"].map((name) => root.holds({ name, mimeType: "application/json",
  bytes: Buffer.from(JSON.stringify(name.includes("index") ? { format: "rauntruth-index/1", folders: [], images: [] } : { format: "rauntruth-tags/1", images: {}, folders: {} })) }, { bySite: true }));
page = await open(true, { setup: true });
await chosen(page);
await page.click('[data-panel="sources"] [data-row="unlisted"] button:has-text("Add to study")');
await until(page, (n) => document.querySelectorAll('[data-panel="sources"] li[data-row="data"]').length === n, 2);
await idle(page);
await check(oldFiles.every((f) => !drive.files.includes(f)), "a change of folders trashes the index and tags files of before the page made",
  drive.files.filter((f) => f.parent === root.id).map((f) => f.name));
await page.context().close();

// GitHub not answering: the model format's place says so, and the Drive section stands
studyFile({ stage: "Develop" });
w.github.down();
page = await open(true, { setup: true });
await expecting(/503|GitHub|Failed to load/, async () => { await chosen(page); });
const down = await sections(page);
await check(/GitHub did not answer/.test(down.github.rows.format ?? "") && /\.png/.test(down.store.rows.accepted ?? "") && "root" in down.store.rows,
  "with GitHub down the model format's place says GitHub did not answer, and the Drive section stands", down);
await done(0);
