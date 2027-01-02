// Drives Study Setup's Sources where the store fails it or another change meets it (req/checks/store-matrix) in headless Chromium on TestStudy,
// against the stand-in Google of stand_in_drive.mjs serving ROOT: its reads and saves as the network goes, the settings file renamed or binned,
// the Data folder deleted, and signed out in another tab. What Sources shows and does is setup_study_saga_driver.mjs's.
// How it works: each case is wrapped in a covering() claim (store_cells.mjs), a request held by the Drive fake while the world
// changes behind the page. Exits 1 on a failed check, 2 when it cannot run.
//   node web-tests/setup_sources_driver.mjs ANSWERS STUDIES ROOT
import { standIn, idle, until, expecting, aspect, held, unsettled, look } from "./world.mjs";
import { covering } from "./instruments/store_cells.mjs";

const [answers, studies, rootDir] = process.argv.slice(2);
const { w, root, studyFile, open, deviceOf, check, done } = await standIn({ answers, studies, rootDir });
w.github.serves("teststudy", { schema: { title: "Fake model format", description: "The format, version 4 of it." } });

// the Data folder holds the study's folder and two that are not; one more lies elsewhere
const data = root.folder("Data"), alpha = data.folder("Alpha");
data.folder("Beta"); data.folder("Gamma");
const elsewhere = w.folder("Elsewhere", { in: "someone" }).public();
studyFile({ data: data.id, stage: "Develop", folders: [alpha.id] });
const saved = () => root.study().folders;
const sections = (page) => look(page, () => Object.fromEntries([...document.querySelectorAll('[data-panel="sources"] .set-part[data-section]')].map((s) => [s.dataset.section, {
  head: s.querySelector("h4")?.textContent.trim(),
  links: [...s.querySelectorAll("a")].map((a) => ({ text: a.textContent.trim(), href: a.href, target: a.target })),
  rows: Object.fromEntries([...s.querySelectorAll("li[data-row]")].map((li) => [li.dataset.row + (li.dataset.id ? ":" + li.dataset.id : ""), li.textContent.replace(/\s+/g, " ").trim()])),
  rowLinks: s.querySelectorAll("li a").length }])));
const chosen = async (page) => { await aspect(page, "sources"); await until(page, () => document.querySelector('[data-panel="sources"][data-read="done"]')); await idle(page); };

// each change made behind the page while it rests, or the network cut under a request held for it, and the section's next request meeting it
let page = await open(true, { setup: true });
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
    back = await cutUnder((c) => c.kind === "write" && c.id === settingsFile.id, async () => { await page.click('[data-panel="sources"] li[data-id="' + alpha.id + '"] button[aria-label="Remove from study"]'); await unsettled(page).click("#folder-dlg-go"); },
      () => until(page, () => document.querySelector('[data-panel="sources"] [role=status]').classList.contains("err")));
    await check(/offline|internet/i.test(await status()), "offline as a folder is taken out: the section says so", await status());
  });
  await back();
});
// the held write, let go, went through
studyFile({ folders: [alpha.id] });
// folders added elsewhere since the page read the study: one added here joins them, one taken out here leaves them
{
  const was = saved(), theirs = w.folder("Theirs", { in: "someone" }).public();
  studyFile({ folders: [...was, theirs.id] });
  await covering(page, "sources.folders", "copy", "edited", async () => {
    await page.fill('[data-panel="sources"] input[type=url]', `https://drive.google.com/drive/folders/${elsewhere.id}`);
    await page.click('[data-panel="sources"] button:has-text("Add folder")');
    return () => saved().includes(theirs.id) && saved().includes(elsewhere.id);
  });
  await check(JSON.stringify(saved()) === JSON.stringify([...was, theirs.id, elsewhere.id]), "a folder added elsewhere meanwhile stays as another is added here", saved());
  const more = w.folder("Theirs too", { in: "someone" }).public();
  studyFile({ folders: [...was, theirs.id, elsewhere.id, more.id] });
  await page.click(`[data-panel="sources"] li[data-row="data"][data-id="${elsewhere.id}"] button[aria-label="Remove from study"]`);
  await page.click("#folder-dlg-go");
  await check(JSON.stringify(saved()) === JSON.stringify([...was, theirs.id, more.id]), "and as one is taken out here", saved());
}
// the settings file renamed elsewhere since the page read it: the save stops, saying so
w.renameFile(settingsFile, "renamed.json");
await covering(page, "sources.folders", "copy", "renamed", async () => {
  await page.click('[data-panel="sources"] li[data-id="' + alpha.id + '"] button[aria-label="Remove from study"]');
  await page.click("#folder-dlg-go");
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
    await page.click('[data-panel="sources"] li[data-id="' + alpha.id + '"] button[aria-label="Remove from study"]');
    await unsettled(page).click("#folder-dlg-go");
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
  await page.click('[data-panel="sources"] li[data-id="' + alpha.id + '"] button[aria-label="Remove from study"]');
  await unsettled(page).click("#folder-dlg-go");
  await h.asked;
  w.trashFile(settingsFile);
  w.driveHolds(null); h.release();
  await until(page, () => document.querySelector('[data-panel="sources"] [role=status]').classList.contains("err"));
  await idle(page);
  await check(/bin/i.test(await status()), "the settings file binned under the save: the section says it is in the bin", await status());
});
await done(0);
