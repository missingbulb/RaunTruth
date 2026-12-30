// Drives req/setup/sources, req/setup/github-facts (the sub-tab's part) and req/shell/data/folders (its controls' new place) in headless
// Chromium on TestStudy, against the stand-in Google of stand_in_drive.mjs serving ROOT and the GitHub fake: Study Settings' Sources sub-tab
// lists where the study's things live in two sections, Google Drive and GitHub, each with one Open link, its rows plain text, and the
// study's folders added to the study and taken out of it there. Exits 1 on a failed check, 2 when it cannot run.
//   node web-tests/setup_sources_driver.mjs ANSWERS STUDIES ROOT [SHOTS]
import { standIn, idle, until, expecting, aspect, stageAct, held, unsettled, look, shot } from "./world.mjs";
import { covering } from "./instruments/store_cells.mjs";

const [answers, studies, rootDir, shots] = process.argv.slice(2);
const { w, root, ROOT, studyFile, open, deviceOf, check, done } = await standIn({ answers, studies, rootDir });
w.github.serves("teststudy", { schema: { title: "Fake model format", description: "The format, version 4 of it." } });

// the Data folder holds the study's folders; two are listed, and one lies elsewhere
const data = root.folder("Data"), alpha = data.folder("Alpha"), beta = data.folder("Beta"), gamma = data.folder("Gamma");
const elsewhere = w.folder("Elsewhere", { in: "someone" }).public();
const literature = root.folder("Literature");
studyFile({ data: data.id, folders: [alpha.id, beta.id] });
const saved = () => root.study().folders;
const sections = (page) => look(page, () => Object.fromEntries([...document.querySelectorAll('[data-panel="sources"] .set-part[data-section]')].map((s) => [s.dataset.section, {
  head: s.querySelector("h4")?.textContent.trim(),
  links: [...s.querySelectorAll("a")].map((a) => ({ text: a.textContent.trim(), href: a.href, target: a.target })),
  rows: Object.fromEntries([...s.querySelectorAll("li[data-row]")].map((li) => [li.dataset.row + (li.dataset.id ? ":" + li.dataset.id : ""), li.textContent.replace(/\s+/g, " ").trim()])),
  rowLinks: s.querySelectorAll("li a").length }])));
const chosen = async (page) => { await aspect(page, "sources"); await until(page, () => document.querySelector('[data-panel="sources"][data-read="done"]')); await idle(page); };

let page = await open(true, { setup: true });
await idle(page);
const reads = w.github.calls.length;
let from = w.driveCalls().length;
await chosen(page);
// what the store was asked since `from`: the names asked for, and how; the listings of the Data folder
const since = () => { const c = w.driveCalls().slice(from); return { batches: c.filter((x) => x.kind === "batch").length, names: c.filter((x) => x.fields === "name").map((x) => x.id).sort(),
  alone: c.filter((x) => x.fields === "name" && !x.batched).length, listings: c.filter((x) => x.kind === "list" && x.parent === data.id).length }; };
const first = since();
const s = await sections(page);
await shot(page, shots, "sources");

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
const folderRows = () => look(page, () => [...document.querySelectorAll('[data-panel="sources"] li[data-row="data"]')].map((li) => li.querySelector(".name").textContent.trim()));
const unlisted = () => look(page, () => [...document.querySelectorAll('[data-panel="sources"] [data-row="unlisted"] .name')].map((n) => n.textContent.trim()));
await check(JSON.stringify(await unlisted()) === JSON.stringify(["Gamma"]), "the Data folder's own folders that no listed folder is are offered, each to add", await unlisted());
from = w.driveCalls().length;
await page.click('[data-panel="sources"] [data-row="unlisted"] button:has-text("Add to study")');
await until(page, (n) => document.querySelectorAll('[data-panel="sources"] li[data-row="data"]').length === n, 3);
await idle(page);
await check(JSON.stringify(saved()) === JSON.stringify([alpha.id, beta.id, gamma.id]) && JSON.stringify(await folderRows()) === JSON.stringify(["Alpha", "Beta", "Gamma"]) && !(await unlisted()).length,
  "Add to study writes the folder into the study file and lists it in the section", { saved: saved(), shown: await folderRows() });
await check(!since().names.length, "with no name asked for again: the listing named the folder, and the rest were known", since());
const railFolders = () => look(page, () => [...document.querySelectorAll("#setup-rail [data-folder]")].map((b) => b.querySelector(".name").textContent.trim()));
await check(JSON.stringify(await railFolders()) === JSON.stringify(["Alpha", "Beta", "Gamma"]), "and Images & Models lists the folder added, in the rail", await railFolders());
const cross = await look(page, (id) => getComputedStyle(document.querySelector(`[data-panel="sources"] li[data-id="${id}"] button[aria-label="Remove from study"] path`)).stroke, beta.id);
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
// folders added elsewhere since the page read the study: one added here joins them, one taken out here leaves them
{
  const was = saved(), theirs = w.folder("Theirs", { in: "someone" }).public();
  studyFile({ folders: [...was, theirs.id] });
  await covering(page, "sources.folders", "copy", "edited", async () => {
    await page.click(`[data-panel="sources"] [data-row="unlisted"][data-id="${beta.id}"] button`);
    await idle(page);
    return () => saved().includes(theirs.id) && saved().includes(beta.id);
  });
  await check(JSON.stringify(saved()) === JSON.stringify([...was, theirs.id, beta.id]), "a folder added elsewhere meanwhile stays as another is added here", saved());
  const more = w.folder("Theirs too", { in: "someone" }).public();
  studyFile({ folders: [...was, theirs.id, beta.id, more.id] });
  await page.click(`[data-panel="sources"] li[data-row="data"][data-id="${beta.id}"] button[aria-label="Remove from study"]`);
  await check(JSON.stringify(saved()) === JSON.stringify([...was, theirs.id, more.id]), "and as one is taken out here", saved());
}
await page.fill('[data-panel="sources"] input[type=url]', "not a link");
await page.click('[data-panel="sources"] button:has-text("Add folder")');
await check(/Paste the link of a folder/.test(await page.textContent('[data-panel="sources"] [role=status]')), "a pasted text that is no folder link is refused in words");
await deviceOf(page).close();

// the stage no longer lets the study's data change: nothing is added or taken out
studyFile({ stage: "Review" });
page = await open(true, { setup: true });
await idle(page);
from = w.driveCalls().length;
await chosen(page);
await check(!(await look(page, () => !!document.querySelector('[data-panel="sources"] button, [data-panel="sources"] input'))), "in a stage that freezes the study's data, Sources has no control to add or take out a folder");
await check(since().listings === 0 && since().batches === 1, "and the Data folder is not listed, there being nobody to offer its folders to", since());
// the stage moved back to one that lets the data change: the folders to add are listed then
await stageAct(page, "#stage-back");
await page.waitForSelector("#stage-change-dlg[open]");
await page.click("#stage-change-go");
await until(page, () => document.querySelector('[data-panel="sources"] [data-row="unlisted"] button'));
await idle(page);
await check(since().listings === 1, "once the stage lets the study's data change again, the Data folder is listed, once, and its folders offered", since());
await deviceOf(page).close();

// the study's top Data folder is not one to take out: only the folders added under it offer Remove from study
studyFile({ stage: "Develop", folders: [data.id, alpha.id] });
page = await open(true, { setup: true });
await chosen(page);
const removable = await look(page, () => Object.fromEntries([...document.querySelectorAll('[data-panel="sources"] li[data-row="data"]')]
  .map((li) => [li.dataset.id, !!li.querySelector('button[aria-label="Remove from study"]')])));
await check(removable[data.id] === false && removable[alpha.id] === true, "the study's top Data folder offers no Remove from study, a folder added under it does", removable);
await deviceOf(page).close();

// GitHub not answering: the model format's place says so, and the Drive section stands
studyFile({ stage: "Develop" });
w.github.down();
page = await open(true, { setup: true });
await expecting(/503|GitHub|Failed to load/, async () => { await idle(page); await chosen(page); });
const down = await sections(page);
await check(/GitHub did not answer/.test(down.github.rows.format ?? "") && /\.png/.test(down.store.rows.accepted ?? "") && "root" in down.store.rows,
  "with GitHub down the model format's place says GitHub did not answer, and the Drive section stands", down);
// The store matrix's cells of Sources (req/checks/store-matrix): each change made behind the page while it rests, or the network
// cut under a request held for it, and the section's next request meeting it
w.github.down(false);
studyFile({ stage: "Develop", folders: [alpha.id] });
page = await open(true, { setup: true });
await idle(page);
const status = () => page.textContent('[data-panel="sources"] [role=status]');
// the calls that match held from act() on, the network cut once the first is asked, and shown() awaited; returns what lets them go
const cutUnder = async (match, act, shown) => {
  const h = held();
  w.driveHolds((c) => (match(c) ? h.hold() : null));
  await act();
  await h.asked;
  await deviceOf(page).goesOffline(page, { cutting: true });
  await shown();
  return async () => { w.driveHolds(null); h.release(); await deviceOf(page).backOnline(page); await idle(page); };
};
let back;
// the section's first read, its names and the Data folder's listing, met by the network going
const readCut = () => cutUnder((c) => c.kind === "batch" || c.kind === "list", () => aspect(page, "sources"),
  () => until(page, () => document.querySelector('[data-panel="sources"][data-read="done"]')));
const offeredNone = async () => {
  const rows = (await sections(page)).store.rows;
  await check(/—/.test(rows["data:" + alpha.id] ?? "") && !Object.keys(rows).some((k) => k.startsWith("unlisted")),
    "offline as Sources is read: the folders' names stand as a dash, and no folder is offered to add", rows);
};
const settingsFile = root.studyFile();
await expecting(/not read|not listed|not saved|not synced|offline|disconnected/i, async () => {
  await covering(page, "sources.names", "id", "offline", async () => { back = await readCut(); await offeredNone(); });
  await back();
  // a pasted link: whether it is shared by link, met by the network going; the save after it fails offline
  await page.fill('[data-panel="sources"] input[type=url]', `https://drive.google.com/drive/folders/${elsewhere.id}`);
  await covering(page, "sources.publicly", "verdict", "offline", async () => {
    back = await cutUnder((c) => c.id === elsewhere.id, () => unsettled(page).click('[data-panel="sources"] button:has-text("Add folder")'),
      () => until(page, () => document.querySelector('[data-panel="sources"] [role=status]').classList.contains("err")));
    await check(/offline|internet/i.test(await status()) && !saved().includes(elsewhere.id), "offline as a pasted folder is added: the section says so, and the study file is as it was", { said: await status(), saved: saved() });
  });
  await back();
  // the save itself met by the network going
  await covering(page, "sources.folders", "copy", "offline", async () => {
    back = await cutUnder((c) => c.kind === "write" && c.id === settingsFile.id, () => unsettled(page).click('[data-panel="sources"] li[data-id="' + alpha.id + '"] button[aria-label="Remove from study"]'),
      () => until(page, () => document.querySelector('[data-panel="sources"] [role=status]').classList.contains("err")));
    await check(/offline|internet/i.test(await status()), "offline as a folder is taken out: the section says so", await status());
  });
  await back();
});
// the held write, let go, went through
studyFile({ folders: [alpha.id] });
// the settings file renamed elsewhere since the page read it: the save stops, saying so
w.renameFile(settingsFile, "renamed.json");
await covering(page, "sources.folders", "copy", "renamed", async () => {
  await page.click('[data-panel="sources"] li[data-id="' + alpha.id + '"] button[aria-label="Remove from study"]');
  await check(/renamed or moved/.test(await status()) && JSON.parse(settingsFile.bytes.toString()).folders.includes(alpha.id), "the settings file renamed elsewhere: Remove from study writes nothing and says why", await status());
});
w.renameFile(settingsFile, "rauntruth-study.json");
await deviceOf(page).close();
// the Data folder's listing alone met by the network going, on a page of its own: the section reads once a visit
page = await open(true, { setup: true });
await idle(page);
await expecting(/not read|not listed|not synced|offline|disconnected/i, async () => {
  await covering(page, "sources.unlisted", "listing", "offline", async () => { back = await readCut(); await offeredNone(); });
  await back();
});
// last on this page, as it signs it out: signed out in another tab as a folder is taken out, the save's write held for it
await expecting(/signed out|not saved|webmanifest|401/i, async () => {
  await covering(page, "sources.folders", "copy", "signed-out", async () => {
    const h = held();
    w.driveHolds((c) => (c.kind === "write" && c.id === settingsFile.id ? h.hold() : null));
    await unsettled(page).click('[data-panel="sources"] li[data-id="' + alpha.id + '"] button[aria-label="Remove from study"]');
    await h.asked;
    await w.device().signedOutElsewhere(page, { cutting: true });
    w.driveHolds(null); h.release();
    await until(page, () => /^Not saved/.test($("#status").textContent));
    await idle(page);
    const said = await page.textContent("#status");
    await check(/signed out/i.test(said) && saved().includes(alpha.id), "signed out elsewhere as a folder is taken out: the status line says why, and the study file is as it was", { said, saved: saved() });
  });
});
await deviceOf(page).close();
// the Data folder deleted elsewhere, what it holds with it: its listing finds nothing, and no folder is offered to add
w.removeFile(data.record);
await expecting(/not listed|404|cannot see this sharing/i, async () => {
  page = await open(true, { setup: true });
  await idle(page);
  await covering(page, "sources.unlisted", "listing", "deleted", async () => {
    await chosen(page);
    const rows = (await sections(page)).store.rows;
    await check(!Object.keys(rows).some((k) => k.startsWith("unlisted")) && "data:" + alpha.id in rows, "the Data folder deleted elsewhere: none of its folders is offered, the study's own listed", rows);
  });
});
// last, as it bins the settings file: binned elsewhere as the save is under way, the save lands in the bin, and says it did not save
await covering(page, "sources.folders", "copy", "trashed", async () => {
  const h = held();
  w.driveHolds((c) => (c.kind === "write" && c.id === settingsFile.id ? h.hold() : null));
  await unsettled(page).click('[data-panel="sources"] li[data-id="' + alpha.id + '"] button[aria-label="Remove from study"]');
  await h.asked;
  w.trashFile(settingsFile);
  w.driveHolds(null); h.release();
  await until(page, () => document.querySelector('[data-panel="sources"] [role=status]').classList.contains("err"));
  await idle(page);
  await check(/bin/i.test(await status()), "the settings file binned under the save: the section says it is in the bin", await status());
});
await done(0);
