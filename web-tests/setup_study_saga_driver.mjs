// The saga of a study set up, on TestStudy in headless Chromium against the stand-in Google of stand_in_drive.mjs serving ROOT (three
// images) and the GitHub fake: the study's owner opens Study Setup from the study's page, says what the study is and how its images
// show, chooses its looks and its tagging, adds folders to it and takes one out, reads its results and its papers, promotes it until its
// data is frozen, and moves it back. Each act is followed by what the page shows and what the study's settings file then holds.
// Exits 1 on a failed check, 2 when it cannot run.
//   node web-tests/setup_study_saga_driver.mjs ANSWERS STUDIES ROOT
// How it works: Image View Defaults' rows are compared with the channel control's own markup, which the page's modules, imported in the
// page, draw into elements the test mounts beside them; a GitHub read is started from the page's storage module and held; stage colours
// are measured on elements the test adds; the page's panes are scrolled by their scrollTop; and the device records each address it
// asks, to count what each section reads. The rest arranges, acts and reads through the world.
import { standIn, idle, until, held, unsettled, expecting, aspect, stageAct, look, act, download, modelBytes, realWorldClock, openFromDrive,
  untilModeled, fromScratch, check } from "./world.mjs";
import fs from "node:fs";
import path from "node:path";
import { createHash } from "node:crypto";
import { folderImages } from "./folder_index.mjs";
import { WHAT, NEXT, move } from "../web/shell/stages.js";
import { writeHistory } from "../web/models/truth_actions.js";
import { readsAfterOwnWrite, allowedIn } from "./instruments/drive_log.mjs";
import { STAMP } from "../web/storage/chained_saves.js";

const [answers, studies, rootDir] = process.argv.slice(2);
const { w, root, ROOT, EMAIL, studyFile, open, deviceOf, done, origin } = await standIn({ answers, studies, rootDir, rooted: true });
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const Y = "y@lab.example";

// ---- the study: its Data folder, and in it Alpha, holding its three images, and Beta, the study's, and Gamma, not; img1's locked model a
// batch run's of the algorithm `above`, img2's y's own, and img3 with only the GT and official marks of before, on y's own; a folder
// elsewhere in Drive, and the root's Literature folder; another study of the repo's own, under a root its owner writes to
w.github.serves("teststudy", { schema: { title: "Fake model format", description: "The format, version 4 of it." } });
const data = root.folder("Data"), alpha = data.folder("Alpha"), beta = data.folder("Beta"), gamma = data.folder("Gamma");
for (const f of w.driveFiles().filter((f) => f.parent === ROOT && /\.png$/.test(f.name))) w.moveFile(f, alpha.id);
alpha.writableOnlyBy(EMAIL);
const literature = root.folder("Literature");
for (const name of ["Widgets, counted.pdf", "roe-1999-gears.pdf", "An unread paper.pdf"]) literature.holds({ name, bytes: Buffer.from("%PDF-1.4 " + name) });
w.studies.summarised("teststudy", [
  { file: "doe-2021-widgets.md", title: "Doe 2021 — Widgets", paper: "widgets, counted.PDF" },
  { file: "roe-1999-gears.md", title: "Roe 1999 — Gears", paper: null },
  { file: "poe-2003-ravens.md", title: "Poe 2003 — Ravens", paper: "Ravens.pdf" },
]);
const elsewhere = w.folder("Elsewhere", { in: "someone" }).public();
const OTHER = w.studiesOnDrive().find((id) => id !== "teststudy"), otherRoot = w.folder("Other root").readableBy(EMAIL).id;
w.of(otherRoot).writableBy(EMAIL);
w.studies.editList((list) => (Array.isArray(list) ? list.map((m) => (m.id === OTHER ? { ...m, root: otherRoot } : m)) : list));
w.studies.rootedAt(OTHER, otherRoot);
const shaOf = (n) => createHash("sha256").update(fs.readFileSync(path.join(rootDir, n))).digest("hex");
const body = (name, extra, count) => modelBytes({ created: "2026-11-01T10:00:00Z", image: { name, sha256: shaOf(name) }, labels: [{ threshold: 100, count }], marks: [{ id: "m1", x: 12, y: 12 }], checked: true, ...extra });
const run1 = alpha.holds({ name: "img1_model.json",
bytes: await body("img1.png", { created: undefined, history: await writeHistory([{ type: "run", at: "2026-11-01T10:00:00.000Z", algorithm: { key: "above", params: { threshold: 128 } }, version: { site: "1.0", code: "abcdef0123456789" }, output: {} }]) }, 7) }, { bySite: true });
const own2 = alpha.holds({ name: "img2_model.json", bytes: await body("img2.png", { tagger: Y }, 5) }, { bySite: true });
const own3 = alpha.holds({ name: "img3_model.json", bytes: await body("img3.png", { tagger: Y }, 9) }, { bySite: true });
const TWO = [{ name: "Alpha", colour: "#ff0000", shown: true, about: "The first." }, { name: "Beta", colour: "#00ff00", shown: false, black: 10, white: 200 }];
const lockOf = (f) => ({ locked: { file: f.id, by: Y } }), MARKS = { [shaOf("img1.png")]: lockOf(run1), [shaOf("img2.png")]: lockOf(own2),
  [shaOf("img3.png")]: { gt: { file: own3.id, by: Y }, official: { file: own3.id, by: Y } } };
studyFile({ title: "Widgets", description: "About widgets", article: "https://example.org/widgets", kept: { other: "key" }, channels: TWO, areas_by: "owner", stage: "Develop",
  data: data.id, folders: [alpha.id, beta.id], measures: { pixels: "Squares" }, marks: MARKS });
root.indexes(folderImages(w.driveFiles(), alpha.id));
// what the study's code says of it, which stands in only where the settings file says nothing
w.studies.edit("teststudy", (m) => ({ ...m, description: "From the code" }));
const study = () => root.study();
const writes = () => w.driveCalls().filter((c) => c.kind === "write").length;

// ---- what the page shows
// the settings page's sections, in the order the page shows them, and the stages' groups they are in
const SECTIONS = ["about", "people", "sources", "image-view", "literature", "tagging", "model-view", "model-edit", "areas-looks", "results", "algorithm", "article"];
const GROUPS = [["setup", "Initialize", ["About", "People & sharing", "Folders & sources", "Image view defaults", "Literature"]], ["develop", "Tag & Optimize", ["Tagging settings", "Model view", "Model edit", "Areas"]],
  ["analyze", "Finalize & Analyze", ["Results", "Algorithm"]], ["review", "Submitted & Published", ["Article"]]];
const marked = (page) => look(page, () => [...document.querySelectorAll("#setup-rail [aria-current=location]")].map((a) => a.dataset.section));
// the page's scroll ended at the section, whether it glided there or jumped
const arrived = (page, id) => page.waitForFunction((id) => { const s = $("#setup-page"), r = document.getElementById(id).getBoundingClientRect();
  return Math.abs(r.top - s.getBoundingClientRect().top) <= 4 || s.scrollTop + s.clientHeight >= s.scrollHeight - 1; }, id);
const views = (page) => look(page, () => ({ images: !$("#images-view").hidden, page: !$("#setup-page").hidden }));
// where a section stands: its top against the page's, whether the page is at its end
const placed = (page, id) => look(page, (id) => {
  const s = $("#setup-page"), top = document.getElementById(id).getBoundingClientRect().top - s.getBoundingClientRect().top;
  return { top: Math.round(top), end: s.scrollTop + s.clientHeight >= s.scrollHeight - 1 };
}, id);
const cells = (page) => look(page, () => [...document.querySelectorAll("#images-rows .img-row .name")].map((n) => n.textContent));
const chip = (page) => look(page, () => { const c = document.querySelector('#sb-calls [data-server="drive"]'); return c ? { text: c.textContent.trim(), turning: c.classList.contains("on"), logo: !!c.querySelector("svg") } : null; });
// an image's number in the study index file the page wrote
const status = (page) => look(page, () => $("#status").textContent);
const value = (page, sel) => page.inputValue(sel);
const text = (page, sel) => look(page, (s) => document.querySelector(s)?.textContent.trim() ?? null, sel);
// what a file holds but for these keys, whatever order it keeps them in
// what a save says of itself (req/shell/drive/save-check) is no key of the study
const without = (o, ...keys) => Object.fromEntries(Object.entries(o).filter(([k]) => ![STAMP, ...keys].includes(k)).sort(([a], [b]) => (a < b ? -1 : 1)));
// each looks section's rows: label, colour, width, whether its reset shows; and whether the section and its rail entry show
const looks = () => look(page, () => Object.fromEntries(["model-view", "model-edit", "tagging", "areas-looks"].map((id) => {
  const s = document.getElementById(id);
  return [id, { hidden: s.hidden, rail: !document.querySelector(`#setup-rail a[data-section="${id}"]`).hidden,
    rows: [...s.querySelectorAll(".look-row")].map((r) => [r.querySelector("label").textContent, r.querySelector("input[type=color]")?.value ?? null,
      r.querySelector("input[type=text]")?.value ?? null, !r.querySelector(".look-reset").hidden]) }];
})));

const LOCKED = run1.id, lockedIds = new Set([run1.id, own2.id]);
const readsOf = (ids, from) => w.driveCalls().slice(from).filter((c) => c.kind === "download" && ids.has(c.id));
const table = (page) => look(page, () => ({
  rows: [...document.querySelectorAll("#results-scroll table tbody tr")].map((r) => [...r.cells].map((c) => c.textContent.trim())),
  head: [...document.querySelectorAll("#results-scroll table thead th")].map((c) => c.textContent.trim()),
  total: [...(document.querySelector("#results-scroll table tfoot tr")?.cells ?? [])].map((c) => c.textContent.trim()),
}));

const rows = (page, sel) => look(page, (sel) => [...document.querySelectorAll(sel + " li")].map((li) => [...li.children].map((c) => c.textContent)), sel);
const listings = (id) => w.driveCalls().filter((c) => c.kind === "list" && c.parent === id).length;
// every stage change asks first (the owner, 2026-11-25): what the stage is and what the change opens and closes; Cancel writes nothing
const asking = (page) => page.waitForFunction(() => document.querySelector("#stage-change-dlg").open);
// what the stage dialog shows: its meaning line, and the items of its Gained and Lost lists, null for a list whose heading is hidden
const shows = (page) => look(page, () => {
  const list = (id) => { const sec = document.querySelector(id); return sec.checkVisibility() ? [...sec.querySelectorAll("li")].map((li) => li.textContent.trim()) : null; };
  return { means: document.querySelector("#stage-change-means").textContent.trim(), gains: list("#stage-change-gains"), loses: list("#stage-change-loses") };
});
const visible = (page, sel) => look(page, (s) => !!document.querySelector(s)?.checkVisibility(), sel);
const settledStage = (page, stage) => page.waitForFunction((s) => document.querySelector("#stage-steps > li[aria-current]")?.dataset.stage === s && !document.querySelector("#stage-box").classList.contains("busy"), stage);
const saved = () => study().folders;
const sections = (page) => look(page, () => Object.fromEntries([...document.querySelectorAll('[data-panel="sources"] .set-part[data-section]')].map((s) => [s.dataset.section, {
  head: s.querySelector("h4")?.textContent.trim(),
  links: [...s.querySelectorAll("a")].map((a) => ({ text: a.textContent.trim(), href: a.href, target: a.target })),
  rows: Object.fromEntries([...s.querySelectorAll("li[data-row]")].map((li) => [li.dataset.row + (li.dataset.id ? ":" + li.dataset.id : ""), li.textContent.replace(/\s+/g, " ").trim()])),
  rowLinks: s.querySelectorAll("li a").length }])));
// every request the page makes, by address, heard from before it opens
const asked = [];
const hear = async (ctx) => { ctx.on("request", (q) => asked.push(q.url())); };
const times = (part) => asked.filter((u) => u.includes(part)).length;

// what the sections have read of the store, the site and GitHub
const reads = () => ({ literature: w.driveCalls().filter((c) => c.kind === "list" && c.parent === literature.id).length, summaries: times("literature.json"), algorithm: times("development_history.json"), github: w.github.calls.length });

const chapter = async (said, run) => {
  console.log(`-- ${said}`);
  try { await run(); } catch (e) { check(false, `${said}: went on to its end`, String(e?.stack ?? e)); await done(1); }
};
let page, tab, before, n, limits;

await chapter("the owner opens Study Setup", async () => {
  page = await open(true, { setup: true, prepare: hear, arranging: (d) => d.listsStudies(OTHER) });
  await page.waitForFunction(() => document.querySelectorAll("#setup-rail [data-folder]").length === 2);
  await idle(page);
  const layout = await look(page, () => {
    const rail = document.querySelector("#setup-rail");
    const items = [...rail.children].map((e) => e.matches("a[data-section]") ? ["entry", e.dataset.section, e.firstChild.textContent.trim()] : e.id === "rail-folders" ? ["folders", e.querySelectorAll("[data-folder]").length]
      : ["group", e.dataset.stage, e.querySelector(".rail-stage")?.textContent.trim(), [...e.querySelectorAll("a[data-section]:not([hidden])")].map((a) => a.textContent.trim())]);
    // a stage's colour, as its token gives it
    const token = (stage) => { const p = document.createElement("span"); p.style.color = `var(--stage-${stage})`; document.body.append(p); const c = getComputedStyle(p).color; p.remove(); return c; };
    const dots = [...rail.querySelectorAll(".rail-group")].map((g) => [getComputedStyle(g.querySelector(".rail-stage"), "::before").backgroundColor, token(g.dataset.stage)]);
    const heads = [...document.querySelectorAll("#setup-page .set-group")].map((g) => [getComputedStyle(g.querySelector(".set-group-name"), "::before").backgroundColor, token(g.dataset.stage), g.querySelector(".set-group-name").textContent]);
    const scroller = document.querySelector("#setup-page");
    return {
      items, dots, heads, subs: document.querySelectorAll("[data-sub], [data-aspect]").length,
      sections: [...scroller.querySelectorAll(".set-card")].map((c) => [c.id, c.hidden || !!c.closest("[hidden]:not(#setup-page)")]),
      current: [...rail.querySelectorAll("[aria-current=location]")].map((a) => a.dataset.section),
      images: !$("#images-view").hidden, page: !scroller.hidden,
      stages: [...document.querySelectorAll("#stage-steps > li")].map((li) => [li.dataset.stage, li.getAttribute("aria-current")]),
    };
  });
  check(layout.items[0].join() === "entry,images,Images & Models" && layout.items[1][0] === "folders" && layout.items[1][1] === 2,
    "the rail opens with Images & Models, its folders under it", layout.items.slice(0, 2));
  check(await look(page, () => document.querySelector("#rail-count").textContent === String(document.querySelectorAll("#images-rows .img-row").length)), "Images & Models in the rail counts the study's images");
  check(JSON.stringify(layout.items.slice(2)) === JSON.stringify(GROUPS.map(([stage, name, list]) => ["group", stage, name, list])),
    "then the stages' groups in their order, Initialize, Tag & Optimize, Finalize & Analyze, Submitted & Published, each listing its sections", layout.items.slice(2));
  check(layout.dots.length === 4 && layout.dots.every(([dot, token]) => dot === token) && layout.heads.every(([dot, token]) => dot === token),
    "each group's dot, in the rail and on the page, is its stage's colour", { dots: layout.dots, heads: layout.heads });
  check(layout.heads.map((h) => h[2]).join() === GROUPS.map((g) => g[1]).join(), "the page names its groups as the rail does", layout.heads);
  check(!layout.subs && layout.sections.filter((x) => !x[1]).map((x) => x[0]).join() === SECTIONS.join() && layout.sections.filter((x) => x[1]).map((x) => x[0]).join() === "model-view-2d",
    "no sub-tab: the sections are one page, none of them hidden but 2D view, of which the study declares no looks", layout);
  check(layout.images && !layout.page && layout.current.join() === "images", "the page opens on Images & Models, the settings page hidden", layout);
  check(layout.stages.map((s) => s[0]).join() === "Setup,Develop,Analyze,Review,Public" && layout.stages.filter((s) => s[1] === "step").length === 1,
    "the five stages run across the top, one of them the current", layout.stages);
  const at = layout.stages.findIndex((s) => s[1] === "step");
  const acts = await look(page, () => ["#stage-up", "#stage-back"].map((s) => document.querySelector(s)).filter((b) => !b.hidden).map((b) => b.textContent.trim()));
  check(acts.length === (at > 0 ? 1 : 0) + (at < 4 ? 1 : 0) && acts.every((t) => /^(Promote to|Move back to) /.test(t)),
    "the cogwheel's menu offers promoting and moving back, where there is a stage to go to", acts);
  const old = await look(page, () => {
    const words = ["Ground Truth", "People", "Set up Analysis Files", "Analysis Files"];
    const said = [...document.querySelectorAll("body *")].filter((e) => !/^(SCRIPT|STYLE)$/.test(e.tagName)
      && [...e.childNodes].some((n) => n.nodeType === 3 && words.includes(n.textContent.replace(/…/g, "").trim()))).map((e) => e.id || e.tagName);
    return { said, ids: ["#setup-dlg", "#truth-panel", "#marks-box", "#gt-setup", "#gt-box"].filter((s) => document.querySelector(s)) };
  });
  check(!old.said.length && !old.ids.length, "no element says Ground Truth, People, Set up Analysis Files or Analysis Files, and #setup-dlg is gone", old);
  for (const sel of ["#view", "#left", "#image-box", ".toolbar"]) check(!(await visible(page, sel)), `nothing of the viewer or the left bar is on show: ${sel}`);
  check((await visible(page, "#images-rows")) && !(await visible(page, "#sharing-box")) && !(await visible(page, "#results-box")), "Images & Models shows the images and nothing of the settings");
  // Images & Models fills the window's height, down to the status bar
  const tall = await look(page, () => [Math.round(document.querySelector("#images-view").getBoundingClientRect().bottom), Math.round(document.querySelector("#statusbar").getBoundingClientRect().top)]);
  check(tall[1] - tall[0] >= 0 && tall[1] - tall[0] <= 24, "Images & Models reaches down to the status bar", tall);
  const opening = await look(page, () => $("#status").textContent);
  check(opening === "Ready.", "the status line asks for no image: the page has no Load", opening);
  check(same(reads(), { literature: 0, summaries: 0, algorithm: 0, github: 0 }), "opened on Images & Models, the page lists no Literature folder, reads no summaries or algorithm and asks GitHub nothing", reads());
});

await chapter("the study's papers", async () => {
  // the listing kept back: the place is marked loading and the store's logo turns
  const h = held();
  w.driveHolds((call) => (call.kind === "list" && call.parent === literature.id ? h.hold() : null));
  await unsettled(page).click('#setup-rail a[data-section="literature"]');
  await h.asked;
  const waiting = await look(page, () => ({ busy: $("#literature-papers").getAttribute("aria-busy"), bar: !!$("#literature-papers [role=progressbar]"), chip: document.querySelector('#sb-calls [data-server="drive"]')?.textContent.trim() }));
  check(waiting.busy === "true" && waiting.bar && /^Loading from Google Drive/.test(waiting.chip || ""), "while the folder is listed its place says so, and the store's logo turns in the status bar", waiting);
  w.driveHolds(null); h.release();
  await page.waitForFunction(() => !$("#literature-papers").hasAttribute("aria-busy"));
  await idle(page);
  const papers = await rows(page, "#literature-papers");
  check(JSON.stringify(papers) === JSON.stringify([["An unread paper.pdf", "no summary in the repo"], ["roe-1999-gears.pdf", "Roe 1999 — Gears", "summary"], ["Widgets, counted.pdf", "Doe 2021 — Widgets", "summary"]]),
    "its papers by name: one paired by the name its summary gives, one by the two file names, one with no summary", papers);
  check(listings(literature.id) === 1, "... from one listing of the folder", listings(literature.id));
  const links = await look(page, () => [...document.querySelectorAll("#literature-papers a")].map((a) => [a.href, a.target, a.rel]));
  const ids = w.driveCalls().length && (await look(page, () => [...document.querySelectorAll("#literature-papers a")].map((a) => a.href.match(/\/file\/d\/([^/]+)/)?.[1])));
  check(links.length === 3 && links.every(([href, target, rel]) => href.startsWith("https://drive.google.com/file/d/") && target === "_blank" && /noopener/.test(rel)) && new Set(ids).size === 3,
    "each a link that opens its own file in the store in a new page", links);
  const alone = await rows(page, "#literature-summaries");
  check(!(await look(page, () => $("#literature-orphans").hidden)) && JSON.stringify(alone) === JSON.stringify([["Poe 2003 — Ravens", "Ravens.pdf"]]), "the summary no paper pairs with is listed after them", alone);
  const plain = await look(page, () => ({ boxes: document.querySelectorAll("#literature .box, #literature section").length, hints: [...document.querySelectorAll("#literature .hint")].filter((h) => h.id !== "literature-msg").length,
    msg: $("#literature-msg").textContent, room: $("#literature-msg").getBoundingClientRect().height }));
  check(!plain.boxes && !plain.hints && plain.msg === "" && plain.room === 0, "the section holds no box and no hint, and with papers listed no line, taking no room", plain);
});

await chapter("where the study lives, and its folders", async () => {
  let from = w.driveCalls().length;
  await aspect(page, "sources");
  await until(page, () => document.querySelector('[data-panel="sources"][data-read="done"]'));
  await idle(page);
  // what the store was asked since `from`: the names asked for, and how; the listings of the Data folder
  const since = () => { const c = w.driveCalls().slice(from); return { batches: c.filter((x) => x.kind === "batch").length, names: c.filter((x) => x.fields === "name").map((x) => x.id).sort(),
    alone: c.filter((x) => x.fields === "name" && !x.batched).length, listings: c.filter((x) => x.kind === "list" && x.parent === data.id).length }; };
  const first = since();
  const s = await sections(page);

  // 6. two sections, each with exactly one link with its arrow, rows of plain text
  check(Object.keys(s).join() === "store,github" && s.store.head === "Google Drive" && s.github.head === "GitHub", "Sources has two sections, Google Drive and GitHub", s);
  check(s.store.links.length === 1 && /↗/.test(s.store.links[0].text) && s.store.links[0].href === `https://drive.google.com/drive/folders/${ROOT}?usp=sharing` && s.store.links[0].target === "_blank",
    "Google Drive has one Open ↗, to the root folder in Drive", s.store.links);
  check(s.github.links.length === 1 && /↗/.test(s.github.links[0].text) && s.github.links[0].href === "https://github.com/missingbulb/RaunTruth/tree/HEAD/studies/teststudy",
    "GitHub has one Open ↗, to the study's folder in the repo", s.github.links);
  check(s.store.rowLinks === 0 && s.github.rowLinks === 0, "and no row is a link");
  check(/Alpha/.test(s.store.rows["data:" + alpha.id] ?? "") && /Beta/.test(s.store.rows["data:" + beta.id] ?? "") && "root" in s.store.rows && "literature" in s.store.rows
    && /rauntruth-study\.json/.test(s.store.rows.settings ?? "") && "index" in s.store.rows, "the Drive rows name the root, the data folders, the Literature folder, the settings file and the index file", s.store.rows);
  check(/\.png/.test(s.store.rows.accepted ?? ""), "Files accepted is a row of the Drive section, with study.json's files.accept", s.store.rows.accepted);
  check(/Fake model format/.test(s.github.rows.format ?? "") && ["folder", "study", "algorithm", "scorer", "ui"].every((k) => k in s.github.rows),
    "the GitHub rows name the folder, study.json, the algorithm, the scorer and the UI controls, and the model format row shows the schema's title", s.github.rows);
  check(w.github.calls.length === 1 && w.github.calls.every((c) => c.file === "model.schema.json"), "GitHub is asked for the schema alone, once", w.github.calls);

  // the store's part: the names in one request, whatever the number of folders, and the Data folder listed once for its folders to add
  check(first.batches === 1 && first.alone === 0 && JSON.stringify(first.names) === JSON.stringify([ROOT, alpha.id, beta.id, literature.id].sort()),
    "the names of the root, the data folders and the Literature folder are asked for in one request, none on its own", first);
  check(first.listings === 1, "and the Data folder is listed once, for its folders to add", first);
  check(/Literature/.test(s.store.rows.literature ?? "") && !/—/.test(s.store.rows.root ?? "—"), "the root's row and the Literature folder's carry their names", s.store.rows);

  // 7. adding a folder to the study and taking one out, from Sources
  const folderRows = () => look(page, () => [...document.querySelectorAll('[data-panel="sources"] li[data-row="data"]')].map((li) => li.querySelector(".name").textContent.trim()));
  const unlisted = () => look(page, () => [...document.querySelectorAll('[data-panel="sources"] [data-row="unlisted"] .name')].map((n) => n.textContent.trim()));
  check(JSON.stringify(await unlisted()) === JSON.stringify(["Gamma"]), "the Data folder's own folders that no listed folder is are offered, each to add", await unlisted());
  from = w.driveCalls().length;
  await page.click('[data-panel="sources"] [data-row="unlisted"] button:has-text("Add to study")');
  await until(page, (n) => document.querySelectorAll('[data-panel="sources"] li[data-row="data"]').length === n, 3);
  await idle(page);
  check(JSON.stringify(saved()) === JSON.stringify([alpha.id, beta.id, gamma.id]) && JSON.stringify(await folderRows()) === JSON.stringify(["Alpha", "Beta", "Gamma"]) && !(await unlisted()).length,
    "Add to study writes the folder into the study file and lists it in the section", { saved: saved(), shown: await folderRows() });
  check(!since().names.length, "with no name asked for again: the listing named the folder, and the rest were known", since());
  const railFolders = () => look(page, () => [...document.querySelectorAll("#setup-rail [data-folder]")].map((b) => b.querySelector(".name").textContent.trim()));
  check(JSON.stringify(await railFolders()) === JSON.stringify(["Alpha", "Beta", "Gamma"]), "and Images & Models lists the folder added, in the rail", await railFolders());
  const cross = await look(page, (id) => getComputedStyle(document.querySelector(`[data-panel="sources"] li[data-id="${id}"] button[aria-label="Remove from study"] path`)).stroke, beta.id);
  check(cross !== "none", "Remove from study shows its cross: the icon's lines are drawn", cross);
  // asked first: which folder, and how many images leave the study with it
  const remove = (id) => page.click(`[data-panel="sources"] li[data-id="${id}"] button[aria-label="Remove from study"]`);
  const asks = () => look(page, () => document.querySelector("#folder-dlg[open]")?.innerText ?? "");
  await remove(alpha.id);
  const removal = await asks();
  check(/Take Alpha out of the study\?/.test(removal) && /Its 3 images leave the study/.test(removal), "Remove from study asks first, naming the folder and how many images leave with it", removal);
  await page.click("#folder-dlg-cancel");
  await idle(page);
  check(saved().length === 3 && (await folderRows()).length === 3, "Cancel leaves the folder in the study", saved());
  await remove(beta.id);
  check(/No image leaves the study/.test(await asks()), "and says so where none does", await asks());
  await page.click("#folder-dlg-go");
  await until(page, (n) => document.querySelectorAll('[data-panel="sources"] li[data-row="data"]').length === n, 2);
  await idle(page);
  check(JSON.stringify(saved()) === JSON.stringify([alpha.id, gamma.id]) && JSON.stringify(await unlisted()) === JSON.stringify(["Beta"]),
    "Remove from study takes it out of the study file, and the folder is offered again", { saved: saved(), unlisted: await unlisted() });
  // a pasted link adds a folder elsewhere in Drive
  await page.fill('[data-panel="sources"] input[type=url]', `https://drive.google.com/drive/folders/${elsewhere.id}`);
  await page.click('[data-panel="sources"] button:has-text("Add folder")');
  await until(page, (n) => document.querySelectorAll('[data-panel="sources"] li[data-row="data"]').length === n, 3);
  await idle(page);
  check(saved().includes(elsewhere.id), "a pasted folder link adds that folder", saved());
  await page.fill('[data-panel="sources"] input[type=url]', "not a link");
  await page.click('[data-panel="sources"] button:has-text("Add folder")');
  check(/Paste the link of a folder/.test(await page.textContent('[data-panel="sources"] [role=status]')), "a pasted text that is no folder link is refused in words");
  await page.fill('[data-panel="sources"] input[type=url]', "https://acme.app.box.com/folder/12");
  await page.click('[data-panel="sources"] button:has-text("Add folder")');
  const unsupported = await look(page, () => { const s = document.querySelector('[data-panel="sources"] [role=status]'); return { text: s.textContent, href: s.querySelector("a")?.href }; });
  check(/^Box is not supported yet/.test(unsupported.text) && /^mailto:.*Box/.test(unsupported.href), "a Box link is said to be not supported yet, with an email asking for it", unsupported);
  await page.fill('[data-panel="sources"] input[type=url]', `https://drive.google.com/drive/folders/${elsewhere.id}`);
  await page.click('[data-panel="sources"] button:has-text("Add folder")');
  check(/in the study already/.test(await page.textContent('[data-panel="sources"] [role=status]')) && saved().length === 3, "a folder already in the study is said to be, and not added again", saved());
});

await chapter("the settings as one page", async () => {
  // a folder chosen in the rail shows Images & Models

  const name = (id) => `#setup-rail [data-folder="${id}"]`;
  const first = await cells(page);

  // a section chosen in the rail: the settings page shown at it, its heading taking the keyboard, its address in the address bar
  const visits = await look(page, () => history.length);
  for (const id of ["literature", "algorithm", "about"]) {
    await page.click(`#setup-rail a[data-section="${id}"]`);
    await page.waitForFunction((id) => document.querySelector("#setup-rail [aria-current=location]")?.dataset.section === id, id);
    await arrived(page, id);
    const got = { ...(await placed(page, id)), ...(await views(page)), hash: await look(page, () => location.hash), focus: await look(page, () => document.activeElement?.id), visits: await look(page, () => history.length) };
    check(got.page && !got.images && (Math.abs(got.top) <= 4 || got.end) && got.hash === `#${id}` && got.focus === `${id}-title` && got.visits === visits,
      `${id} chosen: the settings page shows it at its top, the rail marks it, its heading has the keyboard and the address names it, with no new history entry`, got);
  }
  // scrolled by the wheel, the rail follows: Results once its top has passed the reading line, Article at the page's end
  await page.hover("#setup-page");
  for (let k = 0; k < 60 && (await marked(page)).join() !== "results"; k++) { await page.mouse.wheel(0, 120); await idle(page); }
  check((await marked(page)).join() === "results", "scrolled down to Results, the rail marks Results alone", await marked(page));
  for (let k = 0; k < 60 && !(await placed(page, "article")).end; k++) { await page.mouse.wheel(0, 400); await idle(page); }
  await page.waitForFunction(() => document.querySelector("#setup-rail [aria-current=location]")?.dataset.section === "article");
  check((await marked(page)).join() === "article", "at the page's end the rail marks Article, the last section", await marked(page));
  // a section chosen, then the page dragged back to its top by its scrollbar: the rail lets the section chosen go and follows
  await page.click('#setup-rail a[data-section="article"]');
  await arrived(page, "article");
  await idle(page);
  // (the headless browser's scrollbars overlay the page and take no press, so the drag is the scroll it makes, with no wheel, touch or key)
  await look(page, () => { $("#setup-page").scrollTop = 0; });
  await page.waitForFunction(() => $("#setup-page").scrollTop === 0);
  await idle(page);
  // at the page's very top the reader is in its first section, however many tops sit above the reading line, 30% down the page
  const reading = await look(page, () => $("#setup-page").querySelector(".set-card[id]").id);
  await page.waitForFunction((id) => document.querySelector("#setup-rail [aria-current=location]")?.dataset.section === id, reading);
  check(reading === "about" && (await marked(page)).join() === reading, "dragged by its scrollbar to the top, the rail marks the first section, not the one chosen before", [reading, await marked(page)]);
  // a window too short for the rail: the rail scrolled to its end keeps Images & Models in sight, and a folder's bar of no locked model is not drawn
  await page.setViewportSize({ width: 1400, height: 560 });
  const railEnd = await look(page, () => {
    const rail = $("#setup-rail"); rail.scrollTop = rail.scrollHeight;
    const box = rail.getBoundingClientRect(), images = rail.querySelector('a[data-section="images"]').getBoundingClientRect(), hit = document.elementFromPoint(images.left + images.width / 2, images.top + images.height / 2);
    return { scrolls: rail.scrollHeight > rail.clientHeight, top: images.top - box.top, bottom: box.bottom - images.bottom, onTop: !!hit?.closest('a[data-section="images"]'),
      bars: [...rail.querySelectorAll("#rail-folders .bar")].map((b) => [b.getAttribute("aria-valuenow"), b.checkVisibility({ visibilityProperty: true })]) };
  });
  check(railEnd.top >= -1 && railEnd.bottom >= 0 && railEnd.onTop, "in a short window, the rail scrolled to its end still shows Images & Models, nothing over it", railEnd);
  check(railEnd.bars.length && railEnd.bars.every(([n, shown]) => shown === (n !== "0")), "a folder's progress bar is drawn only once it has a locked model", railEnd.bars);
  await page.setViewportSize({ width: 1400, height: 900 });

  // Images & Models again, every folder's images listed; each view keeps its own scroll while the other shows
  await page.click('#setup-rail a[data-section="images"]');
  check((await views(page)).images && !(await views(page)).page && (await cells(page)).join() === first.join() && (await marked(page)).join() === "images",
    "Images & Models chosen shows its view again, every folder's images listed", await views(page));
  await page.setViewportSize({ width: 1400, height: 480 });
  const down = await look(page, () => { const r = $("#images-rows"); r.scrollTop = r.scrollHeight; return r.scrollTop; });
  await aspect(page, "about");
  await page.click('#setup-rail a[data-section="images"]');
  const back = await look(page, () => $("#images-rows").scrollTop);
  check(down > 0 && Math.abs(back - down) <= 2, "the images' list, left scrolled for a section, is where it was left", [down, back]);
  await page.setViewportSize({ width: 1400, height: 900 });
  await aspect(page, "algorithm");
  await page.click(name(alpha.id));
  check((await views(page)).images, "a folder chosen in the rail shows Images & Models", await views(page));

  // Literature, Sources and Algorithm were each on show twice by now
  check(same(reads(), { literature: 1, summaries: 1, algorithm: 1, github: 1 }) && (await look(page, () => document.querySelectorAll("#literature-papers li").length)) === 3,
    "each section is read once, as it first comes into view: shown again, the Literature folder, the summaries, the algorithm's history and GitHub are asked no more, and show what they read", reads());
  // the GitHub read shows in the status bar as the store's does (req/shell/status-bar/calls, req/setup/github-facts)
  {
    // another study's: the Sources sub-tab has read teststudy's already, and a study is read once in a visit
    w.github.serves("elsewhere", { schema: { title: "Elsewhere model", description: "version 1 of the format" } });
    const read = held();
    w.github.holds(() => read.hold());
    await look(page, async () => {
      const base = document.querySelector('script[type=module][src*="setup.js"]').src;
      window.reading = (await import(new URL("../storage/github.js", base).href)).facts("elsewhere", { calls: shellForTests.calls });
    });
    await read.asked;
    const gh = await look(page, () => { const c = document.querySelector('#sb-calls [data-server="github"]'); return c && { text: c.textContent.trim(), turning: c.classList.contains("on"), logo: !!c.querySelector("svg use") }; });
    check(gh?.turning && gh.logo && /^Loading from GitHub/.test(gh.text), "a GitHub read held shows a chip for GitHub in the status bar, its logo turning", gh);
    w.github.holds(() => null); read.release();
    await look(page, () => window.reading);
    await idle(page);
    check(!(await look(page, () => document.querySelector('#sb-calls [data-server="github"]'))), "and the chip goes once GitHub has answered");
  }

  // the channel rows lay themselves out in any host (req/shell/channels/rows): one line a row, four tracks, as in the study's own list
  {
    const rows = await look(page, async () => {
      const { channelRows } = await import(new URL("../formats/channel_rows.js", document.querySelector('script[type=module][src*="setup.js"]').src).href);
      const { el } = await import(new URL("../base/dom.js", document.querySelector('script[type=module][src*="setup.js"]').src).href);
      const host = Object.assign(document.createElement("div"), { id: "bare-host" });
      document.body.append(host);
      const channels = ["DAPI", "CD31"].map((name, k) => ({ name, colour: ["#4c8dff", "#ff4c4c"][k], on: true, black: 0, white: 255, base: { black: 0, white: 255 } }));
      channelRows({ host, channels, el });
      const row = host.querySelector(".channel"), style = getComputedStyle(row), kids = [...row.children].map((c) => c.getBoundingClientRect());
      const out = { display: style.display, tracks: style.gridTemplateColumns.split(" ").length, oneLine: kids.every((r) => Math.abs(r.top + r.height / 2 - (kids[0].top + kids[0].height / 2)) < 12),
        rowsStacked: host.querySelectorAll(".channel").length === 2 && host.querySelectorAll(".channel")[1].getBoundingClientRect().top >= row.getBoundingClientRect().bottom - 1 };
      host.remove();
      return out;
    });
    check(rows.display === "grid" && rows.tracks === 4 && rows.oneLine && rows.rowsStacked, "channel rows in a host that is not #channels are grids of four tracks, one line each, one row under the next", rows);
  }
});

await chapter("what the study is", async () => {
  await aspect(page, "about");
  const fields = await look(page, () => ["name", "description", "article"].map((k) => [document.querySelector(`label[for="set-${k}"]`)?.textContent.trim(), document.querySelector(`#set-${k}`)?.closest(".set-card")?.id]));
  check(JSON.stringify(fields) === JSON.stringify([["Name", "about"], ["Description", "about"], ["Article", "article"]]),
    "About has two fields labelled Name and Description, and the Article section, last on the page, the article's", fields);
  check(JSON.stringify([await value(page, "#set-name"), await value(page, "#set-description"), await value(page, "#set-article")]) === JSON.stringify(["Widgets", "About widgets", "https://example.org/widgets"]),
    "they hold the settings file's values");
  before = study(); n = writes();
  await page.fill("#set-name", "Gadgets"); await page.press("#set-name", "Enter");
  check(writes() === n + 1 && study().title === "Gadgets" && JSON.stringify(without(study(), "title")) === JSON.stringify(without(before, "title")),
    "a name typed and Enter pressed makes one write, which keeps every other key of the file", { writes: writes() - n, was: before, now: study() });
  check(await text(page, "#title") === "Gadgets" && await look(page, () => document.title.endsWith("Gadgets")) && await look(page, () => [...document.querySelectorAll("#study-list a[data-id=teststudy] .name")].map((e) => e.textContent).join()) === "Gadgets",
    "the header's title and the switcher's row follow", await look(page, () => [$("#title").textContent, document.title, [...document.querySelectorAll("#study-list a")].map((a) => a.dataset.id + ":" + a.querySelector(".name")?.textContent)]));
  check(/^Saved the name to the study\./.test(await status(page)), "and the status line says it was saved", await status(page));
  n = writes();
  await page.fill("#set-name", "   "); await page.press("#set-name", "Enter");
  check(writes() === n && await value(page, "#set-name") === "Gadgets" && await text(page, "#set-msg") === "A study needs a name." && await page.getAttribute("#set-name", "aria-invalid") === "true",
    "an empty name writes nothing, keeps the old value and says why", { msg: await text(page, "#set-msg"), value: await value(page, "#set-name") });
  await page.fill("#set-article", "ftp://example.org/x"); await page.press("#set-article", "Enter");
  check(writes() === n && study().article === "https://example.org/widgets" && await text(page, "#article-msg") === "An article is a link, starting https://." && await page.getAttribute("#set-article", "aria-invalid") === "true",
    "an article that is not a link is refused the same way, in its own section", { msg: await text(page, "#article-msg") });
  await page.fill("#set-description", "Better words"); await page.locator("#set-description").blur(); await idle(page);
  check(writes() === n + 1 && study().description === "Better words" && study().article === "https://example.org/widgets", "leaving a field writes it too, and the refused value stays out", study());
  // two fields changed one straight after the other, the second while the first's write is on its way
  n = writes();
  await look(page, () => { for (const [id, v] of [["set-description", "Third words"], ["set-article", "https://example.org/gizmos"]]) { const i = document.querySelector(`#${id}`); i.value = v; i.dispatchEvent(new Event("change", { bubbles: true })); } });
  await idle(page);
  check(writes() === n + 2 && study().description === "Third words" && study().article === "https://example.org/gizmos" && study().title === "Gadgets",
    "two fields changed one straight after the other are both kept, the second written after the first", { writes: writes() - n, now: without(study(), "marks") });
  await page.fill("#set-description", ""); await page.press("#set-description", "Enter");
  check(study().description === "", "a description emptied is written as empty", study().description);
  // Show the article now: before Public the header's Article pill shows only while it is ticked, and the tick is written to the file
  check(await look(page, () => document.querySelector("#article-link").hidden) && !(await page.isChecked("#set-show-article")),
    "before Public, unticked, the header shows no Article pill");
  // (scrolled to first: the Algorithm section above it is read as it comes into view, and grows, which would move the tick from
  // under a press the scroll was part of)
  await page.locator("#set-show-article").scrollIntoViewIfNeeded();
  await page.waitForFunction(() => document.querySelector("#algorithm").dataset.read === "done"); await idle(page);
  n = writes();
  await page.check("#set-show-article");
  check(writes() === n + 1 && study().show_article === true && study().article === "https://example.org/gizmos" && await look(page, () => !document.querySelector("#article-link").hidden && document.querySelector("#article-link").getAttribute("href") === "https://example.org/gizmos"),
    "ticked, Show the article now is written to the settings file and the header shows the Article pill at once", { show: study().show_article });
  await page.uncheck("#set-show-article");
  check(writes() === n + 2 && study().show_article === false && await look(page, () => document.querySelector("#article-link").hidden),
    "unticked, it is written and the pill goes", study().show_article);
  // a (?) in a row's label: its box covers none of the row's own controls (req/shell/help)
  await page.hover(".set-row:has(#set-show-article) .help");
  await page.waitForFunction(() => !document.querySelector("#tip").hidden);
  const covers = await look(page, () => {
    const [tip, box] = ["#tip", "#set-show-article"].map((s) => document.querySelector(s).getBoundingClientRect());
    return { over: tip.left < box.right && tip.right > box.left && tip.top < box.bottom && tip.bottom > box.top, tip: [tip.left, tip.top, tip.right, tip.bottom], box: [box.left, box.top, box.right, box.bottom] };
  });
  check(!covers.over, "the help of Show the article now leaves its tick box uncovered", covers);
  await page.mouse.move(2, 2);
  // another section opened, the status line lets go of what was saved in the one left; Images & Models chosen, the rail is back
  // at its top (req/shell/status-bar/saved, req/setup/aspects)
  const size = page.viewportSize();
  await page.setViewportSize({ width: size.width, height: 300 });
  await page.click('#setup-rail a[data-section="results"]');
  await idle(page);
  const left = await look(page, () => ({ status: document.querySelector("#status").textContent, rail: document.querySelector("#setup-rail").scrollTop }));
  check(left.status === "Ready." && left.rail > 0, "another section opened, the status line is back to Ready.", left);
  await page.click('#setup-rail a[data-section="images"]');
  await idle(page);
  check(await look(page, () => document.querySelector("#setup-rail").scrollTop) === 0, "Images & Models chosen brings the rail back to its top");
  await page.setViewportSize(size);
  await idle(page);
});

await chapter("how its images show at first", async () => {
  await aspect(page, "view_defaults");
  const rows = await look(page, () => document.querySelectorAll("[data-panel=view_defaults] .channel").length);
  check(rows === 2, "Image View Defaults holds one row per channel the study names", rows);
  check(await value(page, '[data-panel=view_defaults] input[aria-label="Description of channel 1"]') === "The first.", "a channel's description shows as the study holds it");
  const same = await look(page, async () => {
    const { channelRows } = await import(new URL("../formats/channel_rows.js", document.querySelector('script[type=module][src*="setup.js"]').src).href);
    const { el } = await import(new URL("../base/dom.js", document.querySelector('script[type=module][src*="setup.js"]').src).href);
    const { resolve } = await import(new URL("../formats/channels.js", document.querySelector('script[type=module][src*="setup.js"]').src).href);
    const { depthPickers } = await import(new URL("../shell/depth_pickers.js", document.querySelector('script[type=module][src*="setup.js"]').src).href);
    const defs = [{ name: "Alpha", colour: "#ff0000", shown: true, about: "The first." }, { name: "Beta", colour: "#00ff00", shown: false, black: 10, white: 200 }];
    const bare = document.createElement("div"); document.body.append(bare);
    const channels = resolve(defs, null, 2).map((c) => ({ ...c, on: c.shown, base: { black: c.black, white: c.white } }));
    channelRows({ host: bare, el, channels, withRow: depthPickers({ levels: () => channels, changed: () => {} }).withRow });
    // but for the name, a field here and the eye's label there
    const strip = (row) => {
      const r = row.cloneNode(true);
      r.querySelector(".ch-name").firstChild.remove(); r.querySelector(".eye-check").removeAttribute("aria-label");
      return r.outerHTML.replace(/ (id|for|data-help-id|aria-describedby)="[^"]*"/g, "");
    };
    const mine = [...document.querySelectorAll("[data-panel=view_defaults] .channel")].map(strip).join("");
    const theirs = [...bare.querySelectorAll(".channel")].map(strip).join("");
    bare.remove();
    return { equal: mine === theirs, mine, theirs };
  });
  check(same.equal, "its rows are the channel control's own markup, drawn by channel_rows.js with the 3D view's colour by depth", same);
  const clash = await look(page, async () => {
    const { channelRows } = await import(new URL("../formats/channel_rows.js", document.querySelector('script[type=module][src*="setup.js"]').src).href);
    const { el } = await import(new URL("../base/dom.js", document.querySelector('script[type=module][src*="setup.js"]').src).href);
    const a = document.createElement("div"), b = document.createElement("div"); document.body.append(a, b);
    const one = [{ name: "One", colour: "#ff0000", on: false, black: 0, white: 255, base: { black: 0, white: 255 } }];
    channelRows({ host: a, el, channels: one.map((c) => ({ ...c })) });
    channelRows({ host: b, el, channels: one.map((c) => ({ ...c })), idPrefix: "second-" });
    b.querySelector("label").click();
    const out = { first: a.querySelector("input[type=checkbox]").checked, second: b.querySelector("input[type=checkbox]").checked };
    a.remove(); b.remove();
    return out;
  });
  check(!clash.first && clash.second, "two mounts on one page do not clash: a label click toggles its own mount's box", clash);
  limits = await look(page, () => ({ host: document.querySelector("[data-panel=view_defaults] .channel").parentElement.getBoundingClientRect().width,
    column: document.querySelector("[data-panel=view_defaults]").getBoundingClientRect().width }));
  await idle(page);
  const named = await look(page, () => [...document.querySelectorAll("[data-panel=view_defaults] *")].filter((e) => ["View", "Black point", "White point"].includes(e.textContent.trim()) && !e.children.length).length);
  check(named === 0, "no element is labelled View, Black point or White point", named);
  check(await look(page, () => getComputedStyle(document.querySelector("[data-panel=view_defaults] .channel").parentElement).display) === "grid", "the rows' host is a grid, so the sliders of every row line up");

  // a white point moved with the keyboard, three steps: one write, a moment after the last, the rest of the file and of the channel kept
  const write = held();
  w.driveHolds((c) => (c.kind === "write" ? write.hold() : null));
  n = writes();
  before = study();
  await page.locator("[data-panel=view_defaults] .channel").first().locator("input.white").focus();
  for (let k = 0; k < 3; k++) await unsettled(page).keyboard.press("ArrowLeft");
  await realWorldClock(page).past();
  await write.asked;
  check(w.driveCalls().filter((c) => c.kind === "write").length === n + 1, "dragging a white point asks the store for one write, after the drag", w.driveCalls().filter((c) => c.kind === "write").length - n);
  write.release(); w.driveHolds(null); await idle(page);
  check(writes() === n + 1 && study().channels?.[0]?.white === 252 && study().channels?.[0]?.name === "Alpha" && study().channels?.[1]?.white === 200 && study().channels?.[1]?.black === 10
    && JSON.stringify(without(study(), "channels")) === JSON.stringify(without(before, "channels")),
    "channels[0].white is written, the other channels and keys of the file kept", study().channels);
  check(/^Saved the channel defaults to the study\./.test(await status(page)), "and the status line says so", await status(page));
  // a point moved and put back where it was is no change, so nothing is written
  n = writes();
  await unsettled(page).keyboard.press("ArrowLeft"); await unsettled(page).keyboard.press("ArrowRight");
  await idle(page);
  check(writes() === n, "a point moved and put back writes nothing", writes() - n);
  // a channel named while a moved point's write is on its way: the name's write keeps the point, and the point's the name
  const first = held();
  let once = true;
  w.driveHolds((c) => (c.kind === "write" && once ? ((once = false), first.hold()) : null));
  await unsettled(page).keyboard.press("ArrowLeft");
  await realWorldClock(page).past();
  await first.asked;
  await look(page, () => { const i = document.querySelector('[data-panel=view_defaults] input[aria-label="Name of channel 2"]'); i.value = "Gamma"; i.dispatchEvent(new Event("change", { bubbles: true })); });
  first.release(); w.driveHolds(null); await idle(page);
  check(study().channels?.[0]?.white === 251 && study().channels?.[1]?.name === "Gamma" && study().channels?.[1]?.white === 200,
    "a channel named while a moved point is being written: both are kept", study().channels);
  // colour by depth, ticked on the second channel: one write naming the palette its row shows, the rest of the file kept, and taken off again
  n = writes();
  before = study();
  await page.check("#view-depth-1");
  check(writes() === n + 1 && study().channels?.[1]?.depth === "turbo" && study().channels?.[1]?.name === "Gamma" && !study().channels?.[0]?.depth
    && JSON.stringify(without(study(), "channels")) === JSON.stringify(without(before, "channels")),
    "Colour by depth ticked writes the channel's depth, the palette its row shows, and keeps the rest", study().channels);
  check(await page.getAttribute('[data-panel=view_defaults] .view-channel:nth-child(2) .v3-palette', "data-palette") === "turbo", "and the row's colour picker is that palette's picker");
  await page.click('[data-panel=view_defaults] .v3-palette'); await page.click('.v3-palettes [data-palette="viridis"]');
  check(writes() === n + 2 && study().channels?.[1]?.depth === "viridis", "another palette chosen is written in its place", study().channels?.[1]);
  await page.uncheck("#view-depth-1");
  check(writes() === n + 3 && study().channels?.[1]?.depth === null, "unticked, the channel is coloured by depth no more", study().channels?.[1]);
  // another study chosen and this one again, its channel fields drawn a second time over the ones it drew: a description typed is saved
  for (const id of [OTHER, "teststudy"]) { await page.click("#study-menu summary"); await page.click(`#study-list a[data-id="${id}"]`); await idle(page); }
  n = writes();
  await page.fill('[data-panel=view_defaults] input[aria-label="Description of channel 1"]', "Drawn again."); await page.press('[data-panel=view_defaults] input[aria-label="Description of channel 1"]', "Enter");
  check(writes() === n + 1 && study().channels?.[0]?.about === "Drawn again.", "the study chosen again, a channel's description typed is saved", study().channels);
});

await chapter("its looks", async () => {
  await aspect(page, "model-view");
  await idle(page);
  const theme = await look(page, () => (matchMedia("(prefers-color-scheme: light)").matches && !document.documentElement.dataset.theme ? "light" : document.documentElement.dataset.theme || "dark"));
  const mark = theme === "light" ? "#445566" : "#112233";
  n = writes();
  let got = await looks();
  check(JSON.stringify(got) === JSON.stringify({
    "model-view": { hidden: false, rail: true, rows: [["Marks", mark, "1.5", false]] },
    "model-edit": { hidden: false, rail: true, rows: [["Pen", "#ff00ff", null, false]] },
    tagging: { hidden: false, rail: true, rows: [["Card outline", "#0000ff", null, false]] },
    "areas-looks": { hidden: false, rail: true, rows: [["Area of interest", "#ffffff", "1.5", false], ["Damaged areas", "#ffffff", "1.5", false], ["Area being drawn", "#ffffff", "1.5", false]] },
  }) && writes() === n, "each look is a row in its part's section, the shell's areas in every study's, showing its default in the theme on show, none written", got);
  // each of the part's pictures beside the rows of the looks it draws, and drawn in a colour as it is chosen, before any write
  const figure = () => look(page, () => { const f = document.querySelector("#model-view .look-figure"), c = f?.querySelector(".look-picture svg circle");
    return f && { rows: [...f.querySelectorAll(".look-figure-rows .look-row")].map((r) => r.dataset.look), stroke: c && getComputedStyle(c).stroke }; });
  const pictured = await figure();
  check(pictured?.rows.join() === "fx-mark" && pictured.stroke === (mark === "#445566" ? "rgb(68, 85, 102)" : "rgb(17, 34, 51)"), "the part's picture stands beside its own rows, drawn in their colours", pictured);
  await look(page, () => { const c = document.querySelector("#look-fx-mark"); c.value = "#00ff00"; c.dispatchEvent(new Event("input", { bubbles: true })); });
  check((await figure())?.stroke === "rgb(0, 255, 0)" && writes() === n, "a colour being chosen redraws the picture at once, nothing written", await figure());
  // a look another part's picture draws around its own (data-context) is drawn there in the colour being chosen too
  const around = () => look(page, () => { const c = document.querySelector("#model-edit .look-picture svg circle[data-context]"); return c && getComputedStyle(c).stroke; });
  check((await around()) === "rgb(0, 255, 0)", "a colour being chosen redraws every picture drawing that look, another part's too", await around());
  before = study();
  await look(page, () => { const c = document.querySelector("#look-fx-mark"); c.value = "#abcdef"; c.dispatchEvent(new Event("change", { bubbles: true })); });
  await idle(page);
  check(writes() === n + 1 && JSON.stringify(study().looks) === JSON.stringify({ "fx-mark": { colour: "#abcdef" } }) && JSON.stringify(without(study(), "looks")) === JSON.stringify(without(before, "looks")),
    "a colour changed makes one write of the looks changed alone, every other key kept", study().looks);
  check((await around()) === "rgb(171, 205, 239)", "a colour changed is drawn in every picture drawing that look, another part's too", await around());
  check(/^Saved the Marks colour to the study\./.test(await status(page)) && (await looks())["model-view"].rows[0][3], "the status line says it, and the row offers its reset", [await status(page), (await looks())["model-view"]]);
  await page.fill("#look-fx-mark-w", "3"); await page.press("#look-fx-mark-w", "Tab");
  check(writes() === n + 2 && JSON.stringify(study().looks) === JSON.stringify({ "fx-mark": { colour: "#abcdef", width: 3 } }), "a width changed is kept beside the colour", study().looks);
  await page.fill("#look-fx-mark-w", "20"); await page.press("#look-fx-mark-w", "Tab");
  const refused = await look(page, () => {
    const w = document.querySelector("#look-fx-mark-w"), row = w.closest(".look-row"), m = row.querySelector(".set-msg"), probe = document.body.appendChild(document.createElement("i"));
    probe.style.color = "var(--err)";
    const red = getComputedStyle(probe).color; probe.remove();
    return [m?.textContent, w.getAttribute("aria-invalid"), !!m && getComputedStyle(m).color === red, [...w.labels].map((l) => l.textContent).join()];
  });
  check(writes() === n + 2 && refused[0] === "A width is 0.25 to 8." && refused[1] === "true" && refused[2], "a width out of bounds is refused in its own row, in red, and not written", refused);
  check(refused[3] === "Width", "the width box is labelled Width", refused);
  await page.click("#model-view .look-reset");
  check(await look(page, () => document.querySelector("#look-fx-mark-w").getAttribute("aria-invalid") === null && document.querySelector("#model-view .look-row .set-msg").hidden), "the reset takes the refusal away");
  got = await looks();
  check(writes() === n + 3 && JSON.stringify(study().looks) === JSON.stringify({}) && JSON.stringify(got["model-view"].rows) === JSON.stringify([["Marks", mark, "1.5", false]]),
    "the reset writes the look back to its default, and the row shows it", { file: study().looks, rows: got["model-view"].rows });
});

await chapter("its tagging", async () => {
  await aspect(page, "tagging");
  await page.waitForFunction(() => document.querySelector("#set-areas").selectedIndex >= 0 || !document.querySelector("#set-areas").disabled);
  await idle(page);
  const rows = await look(page, () => [...document.querySelectorAll("[data-panel=tagging] .set-row:not(.look-row)")].map((r) => [r.querySelector("label").textContent.trim(), r.querySelector(".help")?.dataset.help]));
  check(JSON.stringify(rows) === JSON.stringify([["Tiles per image", "How many tiles an image is cut into, tagged one tile at a time. A tagger may choose another count in the Tiles menu."],
    ["Ring colour", "The ring drawn around the item being judged. Choose a colour the images do not carry."],
    ["Taggers mark damaged areas and areas of interest", "Ticked, anyone who may save to the study's data folders adds and removes an image's damaged areas and area of interest. Unticked, only those who manage the study do."]]),
  "Tagging settings holds the areas per image, the ring colour and who marks the areas, each with its (?)", rows);
  const gone = await look(page, () => ({ said: [...document.querySelectorAll("#setup-page *")].filter((e) => [...e.childNodes].some((n) => n.nodeType === 3 && /^(Images with a model|Locked)$|^Label of /.test(n.textContent.trim()))).length,
    measures: document.querySelectorAll("[id^=set-measure-], .set-measures").length }));
  check(!gone.said && !gone.measures, "no Images with a model, no Locked, no Label of a measure on the settings page", gone);
  // the preview: n × n areas, one framed, the ring in its colour, following a change before the write is in
  const preview = () => look(page, () => { const p = document.querySelector("[data-panel=tagging] .tagging-preview"), f = p.querySelector(".framed");
    return { cells: p.querySelectorAll(".cells rect").length, framed: !!f.getAttribute("width"), at: ["x", "y"].map((k) => Math.round(+f.getAttribute(k))), picture: !!p.querySelector(".picture svg"), ring: getComputedStyle(p.querySelector(".picture .ring") ?? p.querySelector(".ring")).stroke }; });
  const rgb = (hex) => `rgb(${[1, 3, 5].map((k) => parseInt(hex.slice(k, k + 2), 16)).join(", ")})`;
  // nothing set in the study's file or its code: the controls and the preview show what a tagger gets, the whole field and the
  // page's own ring colour, and nothing is written
  const unset = await look(page, () => ({ areas: $("#set-areas").value, ring: $("#set-ring").value, mark: getComputedStyle(document.documentElement).getPropertyValue("--mark").trim().toLowerCase() }));
  check(unset.areas === "1" && /^#[0-9a-f]{6}$/.test(unset.mark) && unset.ring === unset.mark && !study().truth, "with nothing set, Areas per image shows the whole field and Ring colour the page's own ring colour, unwritten", unset);
  check((await preview()).cells === 1 && (await preview()).ring === rgb(unset.mark), "and the preview draws the whole field with a ring in that colour", await preview());
  const w8 = held();
  w.driveHolds((call) => (call.kind === "write" ? w8.hold() : null));
  before = study(); n = writes();
  await unsettled(page).selectOption("#set-areas", "6");
  await w8.asked;
  check((await preview()).cells === 36 && (await preview()).framed && (await preview()).picture && (await preview()).at.join() === "80,20",
    "areas per image set to 6 × 6, the preview draws 36 areas over the study's picture, the one holding its ring framed, before the write is in", await preview());
  w.driveHolds(null); w8.release();
  await idle(page);
  check(writes() === n + 1 && study().truth?.areas === 6 && JSON.stringify(without(study(), "truth")) === JSON.stringify(without(before, "truth")), "changing areas per image makes one write", study().truth);
  await look(page, () => { const c = document.querySelector("#set-ring"); c.value = "#12ab34"; c.dispatchEvent(new Event("input", { bubbles: true })); });
  check((await preview()).ring === rgb("#12ab34"), "the ring colour chosen, the preview's ring takes it at once", await preview());
  await look(page, () => document.querySelector("#set-ring").dispatchEvent(new Event("change", { bubbles: true }))); await idle(page);
  check(writes() === n + 2 && study().truth?.ring === "#12ab34" && study().truth?.areas === 6, "changing the ring colour makes one write, the areas kept", study().truth);
  await look(page, () => { for (const [id, v] of [["set-areas", "4"], ["set-ring", "#445566"]]) { const i = document.querySelector(`#${id}`); i.value = v; i.dispatchEvent(new Event("change", { bubbles: true })); } });
  await idle(page);
  check(writes() === n + 4 && study().truth?.areas === 4 && study().truth?.ring === "#445566", "the areas and the ring colour changed one straight after the other are both kept", study().truth);
  check((await preview()).cells === 16 && (await preview()).ring === rgb("#445566"), "and the preview follows both", await preview());
  // the section drawn again while the areas' save is under way, by a promotion saved first: it draws the areas asked for, and the
  // ring colour saved after keeps them
  {
    const promoted = held(), saved = held();
    let k = 0;
    w.driveHolds((c) => (c.kind !== "write" ? null : k++ === 0 ? promoted.hold() : saved.hold()));
    await stageAct(page, "#stage-up"); await unsettled(page).click("#stage-change-go");
    await promoted.asked;
    await unsettled(page).selectOption("#set-areas", "2");
    promoted.release();
    await saved.asked;
    await page.waitForFunction(() => !$("#stage-up").disabled);
    const shown = await value(page, "#set-areas");
    w.driveHolds(null); saved.release(); await idle(page);
    check(shown === "2" && study().truth?.areas === 2, "drawn again by a stage change while the areas are saved, the section shows the areas asked for", { shown, truth: study().truth });
    await look(page, () => { const c = document.querySelector("#set-ring"); c.value = "#778899"; c.dispatchEvent(new Event("change", { bubbles: true })); }); await idle(page);
    check(study().truth?.ring === "#778899" && study().truth?.areas === 2, "and the ring colour saved after it keeps the areas", study().truth);
  }
  // moved back to where the study was, for what comes next
  await stageAct(page, "#stage-back");
  await page.click("#stage-change-go");
  check(study().stage === "Develop", "and the study moved back is in Tag & Optimize again", study().stage);
});

await chapter("its results", async () => {
  const opened = w.driveCalls().length;
  await aspect(page, "results");
  check(await look(page, () => document.querySelector("#results-box")?.checkVisibility() === true && !!document.querySelector("#results-box").closest("#results")), "Study Setup has Results, a section of its own");
  const button = await look(page, () => [document.querySelector("#results-show")?.textContent.trim(), document.querySelector("#results-show")?.dataset.help, document.querySelectorAll("#results .hint:not(#results-msg)").length]);
  check(button[0] === "Show results" && button[1] === "Reads each image's locked model, only when you press it. To run the algorithm on many images at once, use Batch run… on the study page, in the menu under your picture." && !button[2], "it offers a Show results button, saying what it reads in its hover help rather than a line", button);
  check(await look(page, () => !document.querySelector("#results-csv")?.checkVisibility()) && (await table(page)).rows.length === 0, "with nothing read yet there is no table and no download");
  check(readsOf(lockedIds, opened).length === 0 && readsOf(new Set([own3.id]), opened).length === 0, "opening Study Setup reads no extraction of an image's results", readsOf(lockedIds, opened).map((c) => c.id));

  // read slowly, the line of its own says so
  const reading = held();
  w.driveHolds((call) => (call.kind === "download" && lockedIds.has(call.id) ? reading.hold() : null));
  await unsettled(page).click("#results-show");
  await reading.asked;
  check(/^Reading the locked models/.test(await page.textContent("#results-msg")), "while the results are read their own line says so", await page.textContent("#results-msg"));
  w.driveHolds(null); reading.release();
  await idle(page);
  let t = await table(page);
  check(JSON.stringify(t.head) === JSON.stringify(["Image", "Algorithm", "Pixels counted"]), "the table's columns are the image, the algorithm and the study's measures, by the study's own titles", t.head);
  check(JSON.stringify(t.rows) === JSON.stringify([["img1.png", "above abcdef01", "7"], ["img2.png", "by hand", "5"]]), "one row per image with a locked model, none for the image with only the GT and official marks of before", t.rows);
  check(JSON.stringify(t.total) === JSON.stringify(["Total (2 images)", "", "12"]), "the totals come last", t.total);
  check(readsOf(lockedIds, opened).length === 2 && readsOf(new Set([own3.id]), opened).length === 0, "the press read the two locked models and nothing else", readsOf(new Set([own3.id]), opened).length);

  // the CSV is made on the page from those rows: no request goes out for it
  const calls = w.driveCalls().length;

  const from = asked.length;
  const file = await download(page, () => page.click("#results-csv"));
  const during = asked.slice(from);
  const csv = file.text;
  check(file.name === "results.csv" || /results\.csv$/.test(file.name), "Download CSV saves a file named for the results", file.name);
  check(csv === "Image,Algorithm,Pixels counted\nimg1.png,above abcdef01,7\nimg2.png,by hand,5\nTotal (2 images),,12\n", "the CSV holds the same rows and the totals", csv);
  check(w.driveCalls().length === calls && !during.some((u) => !u.startsWith("blob:")), "downloading it asks the network for nothing", during);
  check(await page.textContent("#status") === "Saved results.csv.", "and the status line says the file was saved", await page.textContent("#status"));

  // a lock added, as the study page writes it: the next press reads the locks again and lists that image too
  studyFile({ marks: { [shaOf("img1.png")]: { locked: { file: run1.id, by: Y } }, [shaOf("img2.png")]: { locked: { file: own2.id, by: Y } },
    [shaOf("img3.png")]: { locked: { file: own3.id, by: Y } } } });
  await page.click("#results-show");
  t = await table(page);
  check(JSON.stringify(t.rows.map((r) => r[0])) === JSON.stringify(["img1.png", "img2.png", "img3.png"]) && t.total[2] === "21", "the next press lists the newly locked image too", t);

  // locks taken off: the next press lists one row fewer
  studyFile({ marks: { [shaOf("img1.png")]: { locked: { file: run1.id, by: Y } } } });
  await page.click("#results-show");
  t = await table(page);
  check(JSON.stringify(t.rows) === JSON.stringify([["img1.png", "above abcdef01", "7"]]) && t.total[2] === "7", "a press reads the locks again: an image no longer locked has no row", t);

  // none locked: the box says so
  studyFile({ marks: { [shaOf("img3.png")]: { official: { file: own3.id, by: Y } } } });
  await page.click("#results-show");
  t = await table(page);
  const none = await page.textContent("#results-msg");
  check(t.rows.length === 0 && none === "No image has a locked model.", "with no image locked, no row, and the box says no image has a locked model", { rows: t.rows, said: none });
  studyFile({ marks: MARKS });
});

await chapter("the stages, and what a move means", async () => {
  check(await visible(page, "#stage-box"), "Study Setup has a stage box, whatever the stage");
  check(await text(page, "#stage-up") === "Promote to Finalize & Analyze…" && await text(page, "#stage-back") === "Move back to Initialize…", "it offers the next stage and the one before", { up: await text(page, "#stage-up"), back: await text(page, "#stage-back") });
  // the strip carries the stages' names alone, each its help on hover; the changes are a cogwheel's menu at its left (owner, 2026-12-09)
  const strip = await look(page, () => {
    const cog = document.querySelector("#stage-menu > summary"), steps = document.querySelector("#stage-steps");
    return { blocks: [...steps.children].map((li) => [li.textContent.trim(), li.dataset.help, li.dataset.stage]), under: [...document.querySelectorAll("#stage-box p")].filter((p) => p.id !== "stage-msg" && p.checkVisibility() && p.textContent.trim()).map((p) => p.textContent),
      cogLeft: !!cog && cog.getBoundingClientRect().right <= steps.getBoundingClientRect().left, inMenu: ["#stage-up", "#stage-back"].every((s) => document.querySelector(s)?.closest("#stage-menu")),
      shut: !document.querySelector("#stage-up").checkVisibility() };
  });
  check(strip.blocks.map((b) => b[0]).join() === "Initialize,Tag & Optimize,Finalize & Analyze,Submitted,Published", "each stage's block holds its shown name alone", strip.blocks);
  check(strip.blocks.map((b) => b[2]).join() === "Setup,Develop,Analyze,Review,Public", "while each block keeps the stage's stored key", strip.blocks);
  check(strip.blocks.every(([, h, k]) => h === `${WHAT[k]} ${NEXT[k]}`), "and, hovered, says what the stage is and what moves the study on", strip.blocks);
  check(strip.blocks[1][1] === "Locked models score the algorithm: each version's precision and recall is recorded. To move on to Finalize & Analyze: the owner judges the analysis valid."
    && strip.blocks[2][1] === "Models and results are finalized: locked models replace the algorithm's answer in the study's numbers. To move on to Submitted: the owner calls the results final.",
    "the help names the next stage by its shown name, and Analyze's says the models and results are finalized (the owner, 2026-12-09)", strip.blocks);
  check(strip.under.length === 0, "no line runs under the strip", strip.under);
  check(strip.cogLeft && strip.inMenu && strip.shut, "promoting and moving back are a menu under a cogwheel left of the strip, shut until opened", strip);
  // a stage's help opens below its block, lined up with it, covering nothing of the strip (owner, 2026-12-09)
  await page.hover('#stage-steps > li[data-stage="Develop"]');
  await page.waitForFunction(() => document.querySelector("#tip").checkVisibility() && document.querySelector("#tip").textContent === document.querySelector('#stage-steps > li[data-stage="Develop"]').dataset.help);
  const under = await look(page, () => {
    const t = document.querySelector("#tip").getBoundingClientRect(), lis = [...document.querySelectorAll("#stage-steps > li")], li = lis.find((l) => l.dataset.stage === "Develop").getBoundingClientRect();
    const covers = lis.filter((l) => { const r = l.getBoundingClientRect(); return l.dataset.stage !== "Develop" && t.left < r.right && t.right > r.left && t.top < r.bottom && t.bottom > r.top; }).map((l) => l.dataset.stage);
    return { below: t.top >= li.bottom - 0.5, lined: Math.abs(t.left - li.left) <= 1, covers, tip: [t.left, t.top, t.right, t.bottom], block: [li.left, li.top, li.right, li.bottom] };
  });
  check(under.below && under.lined && under.covers.length === 0, "a stage's help opens below its block, lined up with it, covering no other stage", under);
  await page.mouse.move(2, 2);
  await page.keyboard.press("Escape");
  // at 900 px wide no stage's name is cut off or overlaps another, and a stage's help still shows whole (the owner, 2026-12-09)
  const wide = await look(page, () => ({ width: innerWidth, height: innerHeight }));
  await page.setViewportSize({ width: 900, height: wide.height });
  const narrow = await look(page, () => {
    const names = [...document.querySelectorAll("#stage-steps .stage-name")].map((n) => n.getBoundingClientRect());
    return { overlap: names.some((r, k) => k && r.left < names[k - 1].right), inside: [...document.querySelectorAll("#stage-steps > li")].every((li) => {
      const r = li.getBoundingClientRect(), n = li.querySelector(".stage-name").getBoundingClientRect(); return n.left >= r.left && n.right <= r.right; }),
      cut: [...document.querySelectorAll("#stage-steps .stage-name")].filter((n) => n.scrollWidth > n.clientWidth).map((n) => [n.textContent, n.scrollWidth, n.clientWidth]),
      names: names.map((r) => [Math.round(r.left), Math.round(r.right)]), end: document.querySelector("#stage-steps > li:last-child").getBoundingClientRect().right,
      fits: document.documentElement.scrollWidth <= innerWidth };
  });
  check(!narrow.overlap && narrow.inside, "at 900 px no stage's name overlaps another's or leaves its block", narrow);
  check(narrow.cut.length === 0, "and no stage's name is cut off", narrow);
  check(narrow.fits && narrow.end <= 900, "and the strip ends inside the window, the page not widened by the names", narrow);
  await page.hover('#stage-steps > li[data-stage="Analyze"]');
  await page.waitForFunction(() => document.querySelector("#tip").checkVisibility() && document.querySelector("#tip").textContent === document.querySelector('#stage-steps > li[data-stage="Analyze"]').dataset.help);
  const whole = await look(page, () => { const t = document.querySelector("#tip"), r = t.getBoundingClientRect(); return { fits: r.left >= 0 && r.right <= innerWidth && t.scrollWidth <= t.clientWidth + 1 && t.scrollHeight <= t.clientHeight + 1, r: [r.left, r.right] }; });
  check(whole.fits, "and its help shows whole, inside the window", whole);
  await page.mouse.move(2, 2);
  await page.setViewportSize(wide);

  // promote to Analyze: the stage is written into the study file, its other keys kept, and the sharing is checked again
  const was = await look(page, () => +document.querySelector("#sharing-box").dataset.checks);
  const wrote = w.driveWrites().length;
  await stageAct(page, "#stage-up");
  await asking(page);
  check(await text(page, "#stage-change-title") === "Promote to Finalize & Analyze" && await text(page, "#stage-change-go") === "Promote to Finalize & Analyze",
    "Promote to Finalize & Analyze asks first, naming the stage", await text(page, "#stage-change-dlg"));
  // the dialog's three parts (the owner, 2026-12-17): what the move means, then what is gained and what is lost, a list each
  const told = move("Develop", "Analyze"), lines = (l) => l.map((x) => x.line);
  check(JSON.stringify(await shows(page)) === JSON.stringify({ means: told.means, gains: lines(told.gains), loses: lines(told.loses) }),
    "and says what the move means, what it gains and what it loses", await shows(page));
  await page.click("#stage-change-cancel");
  await page.waitForFunction(() => !document.querySelector("#stage-change-dlg").open);
  await idle(page);
  check(study().stage === "Develop" && w.driveWrites().length === wrote, "Cancel writes nothing", { stage: study().stage, writes: w.driveWrites().slice(wrote) });
  await stageAct(page, "#stage-up");
  await asking(page);
  const promoting = w.driveCalls().length;
  await page.click("#stage-change-go");
  await settledStage(page, "Analyze");
  check(await text(page, "#status") === "Moved the study to Finalize & Analyze.", "the status line says the study was moved", await text(page, "#status"));
  await idle(page);
  const kept = await look(page, () => ({ on: document.activeElement?.className || document.activeElement?.localName, text: document.activeElement?.textContent.trim() }));
  check(kept.on === "summary" && await look(page, () => document.activeElement.closest("#stage-menu") && !document.querySelector("#stage-menu").open), "the keyboard is back on the cogwheel, its menu shut", kept);
  check(study().stage === "Analyze" && study().marks?.[shaOf("img1.png")]?.locked?.file === LOCKED, "promoting writes the stage into the study file and keeps the rest of it", study());
  check((await until(page, (n) => +document.querySelector("#sharing-box").dataset.checks > n && document.querySelector("#sharing-title").textContent === "Sharing (Finalize & Analyze)", was)) !== false, "and the sharing is checked again, for the new stage", await text(page, "#sharing-title"));
  check(w.driveWrites().slice(wrote).every((w) => w[0] === "replace" && w[1] === "rauntruth-study.json"), "the promotion writes the study file and nothing else", w.driveWrites().slice(wrote));
  await idle(page);
  const reread = readsAfterOwnWrite({ get: w.driveFile }, w.driveCalls().slice(promoting), allowedIn("stage save"));
  check(!reread.length, "and reads nothing of what it wrote, but what own_write_reads_allowed.json says why it does", reread);
});

// the study's own page in Finalize & Analyze, from what its settings now say, a model made on it and not yet saved
await chapter("a tagger's page, before the freeze", async () => {
  tab = await open(true);
  const item = await look(tab, () => { const a = $("#open-setup"); return [a.target, a.rel, !!a.querySelector("svg.new-page"), a.lastElementChild?.matches("svg.new-page")]; });
  check(item[0] === "_blank" && /noopener/.test(item[1]) && item[2] && item[3], "Manage this study opens in a new page and carries the new-page icon at its end", item);
  // a call to the store shows in the status bar while it is in flight, here too
  // (Open Image reads the study's index as it opens)
  const listing = held();
  w.driveHolds((call) => (call.kind === "download" ? listing.hold() : null));
  await unsettled(tab).click("#load-remote");
  await listing.asked;
  await tab.waitForFunction(() => document.querySelector('#sb-calls [data-server="drive"]'));
  const main = await chip(tab);
  check(main?.turning && main.logo && /^Loading from Google Drive/.test(main.text), "on the study's tab, a call to the store shows its logo turning in the status bar", main);
  w.driveHolds(null); listing.release();
  await tab.waitForFunction(() => !document.querySelector("#sb-calls [data-server]"));
  check(true, "and it goes once the store has answered");

  await openFromDrive(tab, path.join(rootDir, "img3.png"), { in: alpha.id });
  await tab.waitForFunction(() => st.fileName === "img3.png" && !!window.shellForTests?.page.get("image") && /^Image loaded/.test($("#status").textContent));
  const start = await look(tab, () => document.querySelector("#channels .channel input.white")?.value);
  check(start === "251", "the study page opened afterwards starts the channel at that white point", start);
  const bar = await look(tab, () => document.querySelector("#left").getBoundingClientRect().width);
  check(limits.host <= bar && limits.host < limits.column, "its width is at most the study page's left bar's control width, not the column's", { ...limits, bar });
  await fromScratch(tab, "#run");
  await untilModeled(tab, "teststudy");
  await tab.click("#fx-add");
});

await chapter("the study's data frozen", async () => {
  // promote to Review: the same dialog, its Lost list naming what freezes; Cancel writes nothing
  check(await text(page, "#stage-up") === "Promote to Submitted…", "the way into Review is marked as asking", await text(page, "#stage-up"));
  await stageAct(page, "#stage-up");
  await asking(page);
  const freezing = await shows(page);
  check(await text(page, "#stage-change-title") === "Promote to Submitted" && await text(page, "#stage-change-go") === "Promote to Submitted"
    && freezing.loses.includes("You: locking models") && freezing.loses.includes("You: changing folders, tags and areas"), "titled with the shown name, its Lost list says locking and data close", freezing);
  await page.click("#stage-change-cancel");
  await page.waitForFunction(() => !document.querySelector("#stage-change-dlg").open);
  check(study().stage === "Analyze", "Cancel leaves the stage as it was", study().stage);
  await stageAct(page, "#stage-up");
  await asking(page);
  await page.click("#stage-change-go");
  await settledStage(page, "Review");
  check(study().stage === "Review", "its button writes Review into the study file", study().stage);
  // a move that loses nothing shows no Lost heading
  await stageAct(page, "#stage-up");
  await asking(page);
  const listing = await shows(page);
  check(listing.loses === null && listing.gains.length === 2, "Promote to Published shows Gained alone, losing nothing", listing);
  await page.click("#stage-change-cancel");
  await page.waitForFunction(() => !document.querySelector("#stage-change-dlg").open);

  // frozen: no data control; the extractions still listed, the lock on; the stage and the way back stay
  await aspect(page, "images");

  await page.click('#images-rows .img-row:has(.name:text-is("img1.png")) .name');
  check(await look(page, () => [...document.querySelectorAll("#images-rows .img-row")].some((c) => c.querySelector(".name").textContent === "img1.png" && c.querySelector(".model")?.dataset.state === "locked")), "after the freeze the locked model's image still shows its lock");
  check(await look(page, () => document.querySelector("#set-areas").disabled && document.querySelector("#set-ring").disabled && document.querySelector("#set-areas-by").disabled) && !(await visible(page, ".folder-head .update-previews")), "and the data controls are gone");
  check(await look(page, () => !document.querySelector("#stage-back").hidden) && await text(page, "#stage-back") === "Move back to Finalize & Analyze…" && await text(page, "#stage-up") === "Promote to Published…", "while the stage's menu still offers both", { up: await text(page, "#stage-up") });

  await deviceOf(page).close();
  // the study's page, open since before the freeze, saves after it; the save is made and says it is not counted
  const from = w.driveWrites().length;
  await act(tab, () => $("#gt-submit").click());
  await tab.waitForFunction(() => $("#gt-dlg").open && !$("#gt-send").disabled);
  // the image has a model of y's: replaced at the person's word
  tab.once("dialog", (d) => d.accept());
  await tab.click("#gt-send");
  await tab.waitForFunction(() => /^Updated/.test($("#gt-msg").textContent));
  const said = await text(tab, "#gt-msg");
  check(/after the freeze, not counted/.test(said), "the main app's Save still works after the freeze and says it is after the freeze, not counted", said);
  check(w.driveWrites().slice(from).some((w) => w[0] === "replace" && /_model\.json$/.test(w[1])), "and the extraction is written", w.driveWrites().slice(from));
  await deviceOf(tab).close();
});

await chapter("the owner back while it is frozen, at its tagging settings, and moving it back", async () => {
  studyFile({ areas_by: undefined });
  n = writes();
  page = await open(true, { setup: true, at: `${origin}/web/setup?study=teststudy#tagging` });
  await page.waitForFunction(() => !$("#setup").hidden && document.querySelector("#setup-rail [aria-current=location]")?.dataset.section === "tagging");
  await idle(page);
  await arrived(page, "tagging");
  const got = { ...(await placed(page, "tagging")), ...(await views(page)) };
  check(got.page && (Math.abs(got.top) <= 4 || got.end), "opened at #tagging, the page shows the settings at Tagging settings", got);
  const box = () => look(page, () => document.querySelector("#set-areas-by").checked);
  check(!(await box()) && writes() === n && !("areas_by" in study()), "where the settings file says nothing of who marks the areas, the box shows unticked and nothing is written", { ticked: await box(), writes: writes() - n, file: study().areas_by });
  check(await look(page, () => ["name", "description", "article"].every((k) => document.querySelector(`#set-${k}`).disabled) && document.querySelector("#view-zstep").disabled) && await value(page, "#set-name") === "Gadgets",
    "in Review the fields show their values and cannot be changed");
  check(await look(page, () => document.querySelector("#set-show-article").disabled), "and Show the article now cannot be changed either");
  check(await value(page, "#set-description") === "", "the description emptied stays empty when the study comes in again, whatever the study's code says", await value(page, "#set-description"));
  let from = w.driveCalls().length;
  const listings = () => w.driveCalls().slice(from).filter((c) => c.kind === "list" && c.parent === data.id).length;
  await aspect(page, "sources");
  await until(page, () => document.querySelector('[data-panel="sources"][data-read="done"]'));
  check(!(await look(page, () => !!document.querySelector('[data-panel="sources"] button, [data-panel="sources"] input'))), "in a stage that freezes the study's data, Sources has no control to add or take out a folder");
  check(listings() === 0, "and the Data folder is not listed, there being nobody to offer its folders to", listings());
  // moving back reopens them
  await stageAct(page, "#stage-back");
  await asking(page);
  const reopening = await shows(page);
  check(await text(page, "#stage-change-title") === "Move back to Finalize & Analyze" && reopening.gains.includes("You: locking models") && reopening.gains.includes("You: changing folders, tags and areas"),
    "Move back asks first too, its Gained list saying what reopens", reopening);
  check(study().stage === "Review", "and writes nothing until its button is pressed", study().stage);
  await page.click("#stage-change-go");
  await settledStage(page, "Analyze");
  check(study().stage === "Analyze", "Move back writes the earlier stage", study().stage);
  await idle(page);
  const after = await look(page, () => !!document.activeElement?.matches("#stage-menu > summary"));
  check(after, "and the keyboard is on the cogwheel again", after);
  await page.waitForFunction(() => !document.querySelector("#set-areas").disabled);
  check(await look(page, () => !document.querySelector("#set-ring").disabled && !document.querySelector("#set-areas-by").disabled), "and data is open again");
  await until(page, () => document.querySelector('[data-panel="sources"] [data-row="unlisted"] button'));
  await idle(page);
  check(listings() === 1, "once the stage lets the study's data change again, the Data folder is listed, once, and its folders offered", listings());
  // open to change again, the taggers let to mark the areas, and then the owner alone
  await aspect(page, "tagging");
  n = writes();
  before = study();
  await page.click("#set-areas-by");
  check(writes() === n + 1 && study().areas_by === "taggers" && JSON.stringify(without(study(), "areas_by")) === JSON.stringify(without(before, "areas_by")),
    "ticked, it makes one write saying taggers mark the areas, which keeps every other key of the file", { writes: writes() - n, now: study().areas_by });
  check(/^Saved who marks the areas to the study\./.test(await status(page)), "and the status line says it was saved", await status(page));
  await page.click("#set-areas-by");
  check(writes() === n + 2 && study().areas_by === "owner" && !(await box()), "unticked, it writes that the owner marks them", study().areas_by);
  await deviceOf(page).close();
});

// a study that declares no looks of a part and takes no ground truth, its top Data folder among its folders, its root without a Literature
// folder, and GitHub not answering
await chapter("a study with less to set", async () => {
  w.studies.edit("teststudy", (m) => ({ ...m, looks: m.looks.filter((l) => l.part === "view") }));
  studyFile({ stage: "Develop", folders: [data.id, alpha.id] });
  w.removeFile(literature.record);
  w.github.down();
  asked.length = 0;
  page = await open(true, { setup: true, study: { python: undefined }, prepare: hear, at: `${origin}/web/setup?study=teststudy#nowhere` });
  await page.waitForFunction(() => !$("#setup").hidden);
  await idle(page);
  check((await views(page)).images && (await marked(page)).join() === "images", "opened at an address it does not know, the page shows Images & Models", await views(page));
  await expecting(/503|GitHub|Failed to load/, async () => {
    await aspect(page, "sources");
    await until(page, () => document.querySelector('[data-panel="sources"][data-read="done"]'));
    await idle(page);
  });
  const down = await sections(page);
  check(/GitHub did not answer/.test(down.github.rows.format ?? "") && /\.png/.test(down.store.rows.accepted ?? "") && "root" in down.store.rows,
    "with GitHub down the model format's place says GitHub did not answer, and the Drive section stands", down);
  const removable = await look(page, () => Object.fromEntries([...document.querySelectorAll('[data-panel="sources"] li[data-row="data"]')]
    .map((li) => [li.dataset.id, !!li.querySelector('button[aria-label="Remove from study"]')])));
  check(removable[data.id] === false && removable[alpha.id] === true, "the study's top Data folder offers no Remove from study, a folder added under it does", removable);
  await aspect(page, "literature");
  check((await look(page, () => $("#literature-msg").textContent)) === "The study's root has no Literature folder." && !(await rows(page, "#literature-papers")).length, "a root with no Literature folder says so");
  await aspect(page, "tagging");
  await idle(page);
  const got = await looks();
  check(!got["model-view"].hidden && got["model-edit"].hidden && !got["model-edit"].rail && !got.tagging.hidden && !got.tagging.rows.length && !got["areas-looks"].hidden,
    "a part the study declares no looks for has no section and no rail entry; the shell's areas stay", got);
  const ring = asked.filter((u) => u.includes("/looks/ring.svg"));
  check(!ring.length, "a study without ground truth: Tagging settings asks for no picture of an item ringed", ring);
});
await done(0);
