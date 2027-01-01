// Drives req/shell/study/settings, req/shell/study/directory, req/shell/study/members (the switcher's names), req/shell/study/stage,
// req/shell/study/article, req/shell/study/reads and req/shell/channels/rows (the channels read from the settings file) in headless
// Chromium on TestStudy, against the Drive fake of stand_in_drive.mjs: a study's own settings file in Drive decides what the
// page shows of it, and the Study Directory the site deploys decides what the switcher lists. Exits 1 on a failed check, 2 when
// it cannot run.
//   node web-tests/study_settings_driver.mjs ANSWERS ROOT IMAGE.png
import { standIn, idle, until, expecting, stageAct, indexLine, openFromDrive, look, act, served } from "./world.mjs";
import { NAME } from "../web/shell/stages.js";

const [answers, rootDir, image] = process.argv.slice(2);
const { w, root, ROOT, studyFile, open, deviceOf, check, done } = await standIn({ answers, rootDir });
const SETTINGS = "rauntruth-study.json";
const read = (page, sel, attr) => look(page, ([s, a]) => { const e = document.querySelector(s); return !e ? null : a ? e.getAttribute(a) : e.textContent.trim(); }, [sel, attr]);
const writesOfSettings = () => w.driveWrites().filter((x) => x[1] === SETTINGS);

// the study's settings file, as its owner left it: every setting the page shows is the file's, not study.json's
{
  const settings = { title: "Renamed", description: "What it is now.", article: "https://example.org/a",
    channels: [{ name: "Dim", colour: "#00ff00", shown: true }], truth: { areas: 6, ring: "#ff00ff" } };
  studyFile(settings);
  const page = await open(true);
  await idle(page);
  // the channels' rows are drawn once an image is open
  await openFromDrive(page, image);
  await page.waitForSelector("#channels .channel", { state: "attached" });
  await idle(page);
  const got = await look(page, () => ({
    title: document.querySelector("#title").textContent.trim(), tab: document.title, article: document.querySelector("#article-link").href,
    articleShown: !document.querySelector("#article-link").hidden,
    channel: [document.querySelector("#channels .channel .ch-name label")?.textContent, document.querySelector("#channels .channel")?.dataset.colour],
    ring: document.querySelector("#view").style.getPropertyValue("--gt-ring"), areas: document.querySelector("#gt-areas").value,
    areasShown: !document.querySelector("#gt-areas-row").hidden,
  }));
  await check(got.title === "Renamed" && got.tab === "Renamed", "the study page's title and the tab's are the settings file's", got);
  await check(!got.articleShown, "before Public, the Article pill shows only where the owner asked for it", got);
  await check(got.channel[0] === "Dim" && got.channel[1] === "#00ff00", "the first channel row's name and colour are the settings file's", got);
  await check(got.ring === "#ff00ff" && got.areasShown && got.areas === "6", "the ground truth's ring colour and the Areas menu's count are the settings file's", got);
  // what the page read is kept with the sign-in, for the study opened offline
  const learned = await look(page, () => JSON.parse(localStorage.getItem("rauntruth-google-sign-in")).learned);
  await check(learned?.["settings:teststudy"]?.title === "Renamed", "the page keeps the study's settings with the sign-in", learned);
  await deviceOf(page).close();

  // offline on a device that read the study before: the settings it last read
  const off = await open(true, { tokenLeft: -1, learned });
  await idle(off);
  await check(await read(off, "#title") === "Renamed", "a device that read the study before, its token run out, shows the file's name", await read(off, "#title"));
  await deviceOf(off).close();
}

// the article's link (req/shell/study/article): before Public only where the settings file says to show it, and from Public always
for (const [settings, shown, why] of [
  [{ stage: "Develop", show_article: true }, true, "before Public, the owner having ticked Show the article now, the Article pill is the settings file's"],
  [{ stage: "Public", show_article: false }, true, "in Public the Article pill shows whatever the tick says"],
  [{ stage: "Review", show_article: false }, false, "in Review, unticked, no Article pill"],
  [{ stage: "Public", article: null }, false, "a study naming no article has no Article pill, in Public either"],
  [{ stage: "Public", article: "javascript:void 0" }, false, "a file naming a script for its article gets no Article pill"],
  [{ stage: "Public", article: "http://example.org/a" }, false, "a file naming an address that is not https gets no Article pill"],
]) {
  studyFile({ article: "https://example.org/a", ...settings });
  const page = await open(true);
  await idle(page);
  const got = await look(page, () => { const a = document.querySelector("#article-link"); return { shown: a.getClientRects().length > 0, href: a.getAttribute("href"), target: a.target, rel: a.rel, text: a.textContent.trim() }; });
  await check(got.shown === shown && got.href === (shown ? "https://example.org/a" : null) && got.target === "_blank" && /noopener/.test(got.rel) && got.text === "Article", why, { settings, got });
  await deviceOf(page).close();
}
studyFile({ show_article: null });

// the file lacks a key: study.json's stands in, and nothing is written for it; the next ordinary write carries it
{
  studyFile({ title: null, description: null, article: null, channels: null, truth: null, stage: "Develop" });
  const before = writesOfSettings().length, every = w.driveWrites().length;
  const page = await open(true);
  await idle(page);
  await check(await read(page, "#title") === "TestStudy" && w.driveWrites().length === every, "a study whose file lacks a title shows study.json's, and opening the study page as its owner writes nothing to the store", [await read(page, "#title"), w.driveWrites().slice(every)]);
  await deviceOf(page).close();
  const setup = await open(true, { setup: true });
  await idle(setup);
  // what Study Setup writes of its own accord on opening (the study's images indexed) is an ordinary write, carrying the fallbacks
  const opened = writesOfSettings().length;
  await check(await read(setup, "#title") === "TestStudy" && (opened === before || root.study().title === "TestStudy"), "Study Setup shows study.json's title, and any write it makes on opening carries the fallbacks", [writesOfSettings(), root.study()]);
  await stageAct(setup, "#stage-up");
  await setup.waitForFunction(() => document.querySelector("#stage-change-dlg").open);
  await setup.click("#stage-change-go");
  await until(setup, () => document.querySelector("#stage-steps > li[aria-current]")?.dataset.stage === "Analyze");
  await idle(setup);
  const wrote = writesOfSettings().slice(opened), doc = root.study();
  await check(wrote.length === 1 && doc.stage === "Analyze" && doc.title === "TestStudy" && Array.isArray(doc.channels) && doc.channels[0]?.name === "Grey",
    "the owner changing a setting makes one write, which holds the title and the other fallbacks beside the change", { wrote, doc });
  await deviceOf(setup).close();
  // the images indexed already, the file lacking a title again: opening Study Setup fills nothing in
  studyFile({ title: null });
  const quiet = w.driveWrites().length;
  const again = await open(true, { setup: true });
  await again.waitForFunction(() => /up to date|written now/.test(document.querySelector("#data-index").textContent));
  await idle(again);
  await check(w.driveWrites().length === quiet && root.study().title == null && await read(again, "#title") === "TestStudy",
    "Study Setup opened on a study whose index is up to date writes nothing to the store: the title the file lacks waits for an ordinary write", [w.driveWrites().slice(quiet), await indexLine(again)]);
  await deviceOf(again).close();
  studyFile({ stage: "Develop" });
}

// the switcher lists names and stages from the directory, and asks Drive only who may open each; the study on show is drawn by its
// own file, whatever the directory says
{
  // a study of the repo's own besides TestStudy
  const other = w.studiesOnDrive().find((id) => id !== "teststudy");
  w.studies.listed("teststudy", { title: "TestStudy", stage: "Develop" });
  w.studies.listed(other, { title: "Listed name", stage: "Analyze" });
  studyFile({ stage: "Analyze" });
  const members = (calls) => calls.filter((c) => c.kind === "batch" && calls[calls.indexOf(c) + 1]?.batched && calls[calls.indexOf(c) + 1].fields === "id");
  let n = w.driveCalls().length;
  const page = await open(true, { directory: true, arranging: (d) => d.listsStudies("teststudy", other) });
  await idle(page);
  const row = await look(page, (id) => { const a = document.querySelector(`#study-list a[data-id="${id}"]`); return a && [a.querySelector(".name").textContent, a.querySelector(".stage-tag").textContent]; }, other);
  await check(row?.[0] === "Listed name" && row?.[1] === NAME.Analyze, "the switcher's row is the directory's name and stage", row);
  const got = await look(page, () => ({ page: document.documentElement.dataset.stage, row: document.querySelector('#study-list a[data-id="teststudy"] .stage-tag')?.textContent }));
  await check(got.page === "Analyze" && got.row === NAME.Analyze, "the directory says Develop, the file says Analyze: the page and its own row say Analyze", got);
  const calls = w.driveCalls().slice(n);
  const rootsListed = (await served(page, "studies.json").catch(() => [])).map((m) => m.root?.split("/").pop()).filter(Boolean);
  await check(members(calls).length === 1 && !calls.some((c) => !c.batched && c.kind === "details" && rootsListed.includes(c.id)),
    "signed in, the switcher makes one Drive request, the members' batch, and none for a study's name", calls.map((c) => [c.kind, c.id, c.batched]));
  await deviceOf(page).close();
  n = w.driveCalls().length;
  const out = await open(false, { directory: true });
  await idle(out);
  const none = w.driveCalls().slice(n).filter((c) => c.kind === "batch" || rootsListed.includes(c.id));
  await check(none.length === 0, "signed out, the switcher asks Drive nothing", none.map((c) => [c.kind, c.id]));
  await deviceOf(out).close();
  studyFile({ stage: "Develop" });
}

// no double hop: with every answer held, the settings file read, every request it addresses is out before any is answered
{
  const settingsId = root.studyFile().id;
  w.of(ROOT).indexes([]);
  const indexId = root.study().index_file;
  let letting = true;
  let free;
  const gate = new Promise((ok) => { free = ok; });
  const rootListing = (c) => c.kind === "list" && c.parent === ROOT;
  // the switcher's members batch is let through, as the page waits for it before it reads the study; every other answer waits
  let batches = 0, together;
  const bothAsked = new Promise((ok) => { together = ok; });
  const arrived = [];
  w.driveHolds(async (c) => {
    arrived.push(c);
    if (arrived.some((a) => a.id === indexId && a.kind === "download") && arrived.filter((a) => a.kind === "batch").length >= 2) together();
    if (letting && (rootListing(c) || (c.id === settingsId && c.kind === "download") || (c.batched && c.fields === "id") || (c.kind === "batch" && ++batches === 1))) return;
    await gate;
  });
  const n = w.driveCalls().length;
  const opening = open(true, { directory: true, arranging: (d) => d.listsStudies(w.studiesOnDrive().find((id) => id !== "teststudy")) });
  await bothAsked;
  const pending = w.driveCalls().slice(n).filter((c) => !c.answered);
  const named = (c) => c.kind === "download" && c.id === indexId;
  const roles = pending.filter((c) => c.kind === "batch");
  await check(pending.some(named) && roles.length >= 1, "with every answer held, the index file and the roles batch are both asked before either is answered",
    w.driveCalls().slice(n).map((c) => [c.kind, c.id === indexId ? "index" : c.id === settingsId ? "settings" : c.id, c.fields, !!c.batched, !!c.answered]));
  letting = false; free();
  w.driveHolds(null);
  const page = await opening;
  await idle(page);
  await deviceOf(page).close();
}

// a previews file the settings file names and Drive holds no longer: the folder has no previews, and nothing is warned of
{
  w.of(ROOT).indexes([{ id: "I-kept", name: "a.png", folder: ROOT, path: ["Study"], size: 1, sha: "x", modified: null }]).namesPreviews(ROOT, "gone-from-drive");
  let asked;
  const gone = new Promise((ok) => { asked = ok; });
  w.driveHolds((c) => { if (c.id === "gone-from-drive") asked(); return null; });
  const page = await open(true);
  await idle(page);
  // the browser's own line for the answer, the only one: the page says nothing of its own
  await expecting(/404/, async () => {
    await act(page, () => document.querySelector("#load-remote").click());
    await gone;
    await idle(page);
  });
  w.driveHolds(null);
  await check(await look(page, () => document.querySelector("#remote-dlg").open && !document.querySelector("#remote-list .pic img")), "a named previews file gone from Drive: the dialog lists the image with no preview, quietly");
  await deviceOf(page).close();
}

await done(0);
