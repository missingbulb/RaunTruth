// Drives req/setup/algorithm, req/setup/algorithm/history and req/setup/github-facts (the sub-tab never reads GitHub) in headless Chromium on
// TestStudy, against the stand-in Google of stand_in_drive.mjs serving ROOT and the GitHub fake: Study Settings' Algorithm sub-tab reads the
// study's development history, metrics and algorithm list, the site's own files, only when it is first chosen in a visit,
// and shows the scores per version, the current algorithm's and the scorer's pseudocode, and the development history.
// Exits 1 on a failed check, 2 when it cannot run.
// How it works: a person's path, but for one read of the algorithm's history held back at the network, to see what the
// section shows while it waits.
//   node web-tests/setup_algorithm_driver.mjs ANSWERS STUDIES ROOT [SHOTS]
import { standIn, idle, until, expecting, look, shot, aspect, unsettled, orMissed, held } from "./world.mjs";

const [answers, studies, rootDir, shots] = process.argv.slice(2);
const { w, open, deviceOf, check, done } = await standIn({ answers, studies, rootDir });
w.github.serves("teststudy", { schema: { title: "Fake model format", description: "The format, version 4 of it." } });

const HISTORY = "development_history.json", METRICS = "algorithm_metrics.json", LIST = "algorithms.json", RAW = "raw.githubusercontent.com";
// every request the first page's device made, by address
let first;
const heard = [], asked = () => [...heard];
const times = (part) => asked().filter((u) => u.includes(part)).length;
const text = (page, sel) => look(page, (s) => [...document.querySelectorAll(s)].map((e) => e.textContent.trim()), sel);
// the sub-tab chosen, and its reads done and drawn
const chosen = async (page) => { await aspect(page, "algorithm"); await until(page, () => document.querySelector('[data-panel="algorithm"][data-read="done"]')); await idle(page); };

// 1. nothing is read until the sub-tab is chosen; then each of the site's files once, and not again; GitHub never, having nothing to show here
const SITE = [HISTORY, METRICS, LIST], counts = () => ({ history: times(HISTORY), metrics: times(METRICS), list: times(LIST), github: times(RAW) });
let page = first = await open(true, { setup: true, arranging: (d) => d.hears((url) => heard.push(url)) });
await idle(page);
await check([...SITE, RAW].every((p) => times(p) === 0), "before the Algorithm sub-tab is chosen nothing of it is asked: the history, the metrics, the algorithm list, GitHub", asked().filter((u) => /studies|github/.test(u)));
await chosen(page);
await check(SITE.every((p) => times(p) === 1), "choosing it asks for each of the site's files once", counts());
await check(times(RAW) === 0 && !w.github.calls.length, "and for nothing of GitHub's, which the sub-tab shows nothing from", counts());
await aspect(page, "study");
await aspect(page, "algorithm");
await idle(page);
// the way back up passes Folders & sources, which reads GitHub's for itself; of the Algorithm's own files nothing is asked again
await check(SITE.every((p) => times(p) === 1), "and choosing it again asks for nothing of its own", counts());

// 2. the scores: one row per version, the current one in full weight and the older ones dim; a score nobody measured is a dash
const scores = await look(page, () => [...document.querySelectorAll('[data-panel="algorithm"] table.scores tbody tr')].map((tr) => ({
  key: tr.dataset.key, current: tr.classList.contains("current"), dim: tr.classList.contains("dim"), cells: [...tr.children].map((c) => c.textContent.trim()) })));
await check(scores.length === 2 && scores[0].key === "above" && scores[0].current && !scores[0].dim && scores[1].key === "from" && scores[1].dim && !scores[1].current,
  "the scores table has a row per version, the default algorithm's current and the older one dim", scores);
await check(JSON.stringify(scores[0]?.cells.slice(1)) === JSON.stringify(["0.700", "0.900", "0.800", "0.847"]),
  "the current row has the lab's grade from the history, and the owner's models' precision, recall and F1 from the metrics", scores[0]?.cells);
await check(JSON.stringify(scores[1]?.cells.slice(1)) === JSON.stringify(["—", "—", "—", "—"]), "a version nobody scored shows a dash in each", scores[1]?.cells);
const dims = await text(page, '[data-panel="algorithm"] table.scores thead .dim');
await check(dims.includes("on 10 pixels counted by hand") && dims.includes("judged by a model, not the owner"),
  "beside each kind of score its head says in one dim line what it was measured on", dims);
await shot(page, shots, "algorithm");

// 3. the pseudocode: the current algorithm's lines alone, and the scorer's
const code = await look(page, () => Object.fromEntries([...document.querySelectorAll('[data-panel="algorithm"] pre[data-part]')].map((p) => [p.dataset.part, p.textContent.split("\n").filter(Boolean)])));
await check(JSON.stringify(code) === JSON.stringify({ algorithm: ["- Count every pixel brighter than the threshold"], scorer: ["- Compare the counted pixels with the truth's"] })
  && Object.values(code).every((l) => l.length <= 10), "the pseudocode block shows the current algorithm's lines and the scorer's, no more than ten each, with no per-version layers", code);

// 4. the development history: a row per version with eight columns; unrecorded counts are dashes under the dim note
const timeline = await look(page, () => ({
  heads: [...document.querySelectorAll('[data-panel="algorithm"] table.timeline thead th')].map((h) => h.textContent.trim()),
  rows: [...document.querySelectorAll('[data-panel="algorithm"] table.timeline tbody tr')].map((tr) => [...tr.children].map((c) => c.textContent.trim())),
  note: [...document.querySelectorAll('[data-panel="algorithm"] .dim')].map((e) => e.textContent.trim()).filter((t) => /^Counts recorded/.test(t)) }));
await check(timeline.heads.length === 8 && timeline.rows.length === 2 && timeline.rows.every((r) => r.length === 8),
  "the timeline has a row per version and eight columns", timeline);
await check(timeline.rows[0]?.[0] === "2026-12-09" && /Count the pixels strictly above/.test(timeline.rows[0][1]) && timeline.rows[0].slice(2, 7).every((c) => c === "—"),
  "a row has its date and idea, and a count nobody recorded is a dash", timeline.rows[0]);
await check(timeline.rows[0]?.[7] === "0.847", "and its F1 against the owner's models", timeline.rows[0]);
await check(JSON.stringify(timeline.note) === JSON.stringify(["Counts recorded from the next version on."]), "the note says counts are recorded from the next version on while one is missing", timeline.note);
await deviceOf(page).close();

// the same, with a history that records every count: no note
const full = { format: "rauntruth-development-history/1", pseudocode: { algorithm: "- a", scorer: "- b" }, versions: [
  { key: "above", date: "2026-12-09", idea: "Strictly above.", cycles: 3, tokens: 1000, owner_prompts: 2, options: 4, images_tagged: 10 },
  { key: "from", date: null, idea: "At or above.", cycles: 1, tokens: 500, owner_prompts: 1, options: 2, images_tagged: 5 }] };
page = await open(true, { setup: true, arranging: (d) => d.answers(`**/studies/teststudy/web/${HISTORY}`, { status: 200, contentType: "application/json", body: JSON.stringify(full) }) });
await chosen(page);
const filled = await look(page, () => ({
  rows: [...document.querySelectorAll('[data-panel="algorithm"] table.timeline tbody tr')].map((tr) => [...tr.children].map((c) => c.textContent.trim())),
  note: [...document.querySelectorAll('[data-panel="algorithm"] .dim')].some((e) => /^Counts recorded/.test(e.textContent)) }));
await check(!filled.note && filled.rows[0]?.slice(2, 7).join() === "3,1000,2,4,10" && filled.rows[1]?.[0] === "—",
  "a history with every count shows them with no note, and a version nobody dated shows a dash for its date", filled);
await deviceOf(page).close();

// the wait for the reads is shown where the scores will be
{
  let go;
  const kept = new Promise((ok) => { go = ok; });
  page = await open(true, { setup: true });
  await page.context().route(`**/studies/teststudy/web/${HISTORY}`, async (r) => { await kept; await r.fallback(); });
  await unsettled(page).click('#setup-rail [data-section="algorithm"]');
  const waits = () => look(page, () => document.querySelectorAll('[data-panel="algorithm"] .net-wait').length);
  await orMissed(page.waitForFunction(() => document.querySelector('[data-panel="algorithm"] .net-wait')));
  const during = await waits();
  go();
  await until(page, () => document.querySelector('[data-panel="algorithm"][data-read="done"]'));
  await check(during === 1 && (await waits()) === 0, "while the algorithm's files are read the section shows the page's waiting control, gone once they are in", { during, after: await waits() });
  await deviceOf(page).close();
}
// so too for Folders & sources, for the store's part and GitHub's
{
  const read = held();
  w.github.holds(() => read.hold());
  page = await open(true, { setup: true });
  await unsettled(page).click('#setup-rail [data-section="sources"]');
  await read.asked;
  const waits = () => look(page, () => document.querySelectorAll('[data-panel="sources"] .net-wait').length);
  const during = await waits();
  read.release(); w.github.holds(() => null);
  await until(page, () => document.querySelector('[data-panel="sources"][data-read="done"]'));
  await idle(page);
  await check(during >= 1 && (await waits()) === 0, "while Folders & sources is read it shows the page's waiting control, gone once it is in", { during, after: await waits() });
  await deviceOf(page).close();
}
// 5. no history file: the three parts stand with their heads, empty, and nothing else is said
page = await open(true, { setup: true, arranging: (d) => d.answers(`**/studies/teststudy/web/${HISTORY}`, { status: 404, body: "" }) });
await expecting(/404/, async () => {
  await chosen(page);
});
const bare = await look(page, () => ({
  heads: [...document.querySelectorAll('[data-panel="algorithm"] h4')].map((h) => h.textContent.trim()),
  rows: document.querySelectorAll('[data-panel="algorithm"] tbody tr').length, lines: [...document.querySelectorAll('[data-panel="algorithm"] pre')].map((p) => p.textContent.trim()),
  said: document.querySelectorAll('[data-panel="algorithm"] .err').length }));
await check(bare.heads.length === 3 && !bare.rows && bare.lines.every((l) => !l) && !bare.said, "a study with no history file shows the three heads and no rows, and says nothing in their place", bare);
await done(0);
