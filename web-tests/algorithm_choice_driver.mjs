// Drives the page (web/) in headless Chromium on TestStudy, with a stand-in worker answering from ANSWERS
// (tests/test_study_runs.py) and counting one pixel more for the "from" algorithm, and checks the study's algorithm
// (req/shell/processing/algorithms, req/shell/analysis/start): Start runs the one the study's list marks default, whatever
// its place in the list, with no dialog and no list of algorithms on the page; a (?) beside Run algorithm, shown while the
// image carries no model, opens a popup saying how it works and how well it did, with its stamp
// (req/shell/processing/stamp), and then how the study scores (req/shell/processing/scoring); once the model is on the image
// neither shows (req/shell/processing/runner); a list marking no default runs nothing and says so; and a study with no
// algorithms shows no (?). Exits 1 on a failed check, 2 when it cannot run.
//   node web-tests/algorithm_choice_driver.mjs ANSWERS IMAGE.png STUDIES
import { fromScratch, defaultIs } from "./annotating.mjs";
import { EARLY } from "./early_messages.mjs";
import { fileURLToPath } from "node:url";
import fs from "node:fs";
import path from "node:path";

import { pw, launch, mustHold } from "./harness.mjs";
import { serveSite } from "./site_server.mjs";
import { world } from "./world.mjs";
import { studyDir } from "./repo_file.mjs";

const [answers, image, studies] = process.argv.slice(2);
const repo = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");

const STAND_IN = `
const A = await (await fetch("answers.json")).json();
const bytes = (b64) => Uint8Array.from(atob(b64), (c) => c.charCodeAt(0));
postMessage({ type: "ready", info: A.ready.teststudy });
onmessage = ({ data: m }) => {
  if (m.type === "open") { const images = bytes(A.images); postMessage({ type: "opened", meta: A.opened, images }, [images.buffer]); }
  else if (m.type === "call") { const b = bytes(A.mask); postMessage({ type: "result", action: m.action, meta: { ...A.count, count: A.count.count + (m.args.algorithm === "from" ? 1 : 0) }, bytes: b, echo: m.echo }, [b.buffer]); }
};`;
const { origin, server } = await serveSite({
  "/web/worker.js": () => EARLY + STAND_IN,
  "/web/vendor/wheels.json": "[]",
  "/web/answers.json": { file: answers },
  "/web/studies.json": { file: studies },
});

const browser = await launch(pw), w = world(browser, origin);
const done = async (code) => { await browser.close(); server.close(); process.exit(code); };

w.studies.fromThisComputer("teststudy");
const own = (rel) => JSON.parse(fs.readFileSync(path.join(studyDir(repo, "teststudy"), rel), "utf8"));
const LIST = own("web/algorithms.json"), [first, second] = LIST, listed = own("web/algorithm_metrics.json"), SCORING = [listed.scoring].flat().join("\n");
if (first.default !== true || LIST.length < 2) { console.error("TestStudy's list must mark its first of several algorithms default for this driver"); await done(2); }

// the page of a device with the image open, no analysis yet; and Start pressed: the analysis run
const loaded = async (device) => {
  const page = await device.opens("teststudy");
  await page.setInputFiles("#file", image);
  await page.waitForFunction(() => document.querySelector("#status").textContent.startsWith("Image loaded") && document.querySelector("#run")?.disabled === false);
  return page;
};
const run = async (page, started = false) => {
  if (started) {
    await page.click("#run");
    await page.waitForFunction(() => /pixels/.test(document.querySelector("#fx-result")?.textContent) && !document.querySelector("#busy").checkVisibility());
    await page.click("#edit-mode");
    await page.waitForFunction(() => !document.documentElement.hasAttribute("data-annotating") && !document.documentElement.hasAttribute("data-held"));
  } else await fromScratch(page, "#run", { edit: false });
  await page.waitForFunction(() => /pixels/.test(document.querySelector("#fx-result")?.textContent));
  return page;
};
// the (?) beside Run algorithm opened, its popup's description first and how the study scores after it
const help = async (page) => {
  if (!(await page.evaluate(() => document.querySelector("#algorithm-help").checkVisibility()))) await fromScratch(page, "#run", { run: false });
  await page.click("#algorithm-help"); await page.waitForFunction(() => document.querySelector("#algorithm-pop").matches(":popover-open")); };
const seen = (page) => page.evaluate(() => {
  const q = document.querySelector("#algorithm-help"), pop = document.querySelector("#algorithm-pop"), note = document.querySelector("#algorithm-note");
  return { shown: !!q?.checkVisibility(), open: pop.matches(":popover-open"), beside: q?.previousElementSibling === document.querySelector("#run"), label: q?.getAttribute("aria-label"),
    folds: document.querySelectorAll("#processing-box details").length, order: [...pop.children].filter((c) => c.checkVisibility()).map((c) => c.id),
    lists: document.querySelectorAll("#algorithm, select[aria-label=Algorithm]").length + [...document.querySelectorAll("option")].filter((o) => /above/.test(o.textContent)).length, dialog: !!document.querySelector("dialog[open]"), left: document.querySelector("#left").textContent,
    items: [...note.querySelectorAll("li")].map((l) => l.firstChild.textContent), bold: note.querySelector("strong")?.textContent || "", last: note.lastElementChild?.textContent || "",
    result: document.querySelector("#fx-result").textContent };
});

let page = await loaded(w.device().signedInAs(w.tagger()));
let s = await seen(page);
mustHold(!s.shown && await page.evaluate(() => !document.querySelector("#run").checkVisibility()), "before Start New there is no Run algorithm and no (?)", s);
await fromScratch(page, "#run", { run: false });
s = await seen(page);
mustHold(s.shown && s.beside && !s.open && s.label === "How the analysis works" && !s.folds && await page.evaluate(() => document.querySelector("#run").checkVisibility()),
  "after Start New, with no model on the image, Run algorithm shows, a (?) beside it, How the analysis works, and no fold", s);
await help(page);
s = await seen(page);
mustHold(s.open && s.items.join("|") === "Count every pixel brighter than the threshold|none equal to it", "opened, it gives the algorithm's steps as a nested list", s);
mustHold(s.bold === `It shows precision of 0.90 and recall of 0.80 ${listed.measured}` && s.last.endsWith(`(${listed.versions[first.key].note})`),
  "... ending in bold with its precision and recall, its note beside it", s);
mustHold(await page.evaluate(() => document.querySelector("#algorithm-stamp").hidden), "a score with no stamp (Develop) shows none");
const scoring = () => page.evaluate(() => {
  const part = document.querySelector("#scoring-part"), note = document.querySelector("#scoring-note");
  return { shown: part.checkVisibility(), heading: part.querySelector("h3")?.textContent, items: [...note.querySelectorAll("li")].map((l) => l.firstChild.textContent) };
});
const q = await scoring();
mustHold(q.shown && s.order.join() === "algorithm-note,scoring-part" && q.heading === "How precision and recall are scored" && q.items.join("|") === SCORING.split("\n").map((l) => l.replace(/^- /, "")).join("|"),
  "after the description, the popup says how precision and recall are scored, as the study's outline", { q, order: s.order });
await page.keyboard.press("Escape");
await run(page, true);
s = await seen(page);
const once = s.result;
mustHold(!s.dialog && once.includes(first.title), "Start opens no dialog and runs the algorithm the study's list marks default", s);
mustHold(s.lists === 0 && !s.left.includes(second.title), "the page lists no algorithms and names no other one", { lists: s.lists });
mustHold(!s.shown && await page.evaluate(() => !document.querySelector("#run").checkVisibility()), "once the model is on the image there is no Run algorithm and no (?)", s);
await page.click("#edit-mode");
await page.waitForFunction(() => document.documentElement.hasAttribute("data-annotating"));
mustHold(await page.evaluate(() => !document.querySelector("#run").checkVisibility() && !document.querySelector("#algorithm-help").checkVisibility()), "nor in edit mode");
await page.context().close();

// the default is the one the list marks, not the first: the same list with its second marked
const other = w.device().signedInAs(w.tagger());
await defaultIs(await other.context(), "teststudy", second.key);
page = await loaded(other);
await help(page);
s = await seen(page);
mustHold(s.items.length === 1 && !s.bold, "how it works is its own, with no precision and recall it never had", s);
await page.keyboard.press("Escape");
await run(page, true);
s = await seen(page);
mustHold(parseInt(s.result) === parseInt(once) + 1 && s.result.includes(second.title), "a list marking its second algorithm default has the page run that one", [once, s.result]);
await other.close();

// a list that marks none: nothing runs, and the page says whose error it is
const none = w.device().signedInAs(w.tagger());
(await none.context()).route("**/studies/teststudy/web/algorithms.json", (route) => route.fulfill({ contentType: "application/json", body: JSON.stringify(LIST.map(({ default: _, ...a }) => a)) }));
// the page says the list is wrong as it loads, so it never rests at Ready
page = await none.opens("teststudy", { until: "title" });
await page.setInputFiles("#file", image);
await fromScratch(page, "#run", { run: false });
await page.click("#run");
mustHold(await page.evaluate(() => /names no default algorithm/.test(document.querySelector("#status").textContent) && !/above the threshold/.test(document.querySelector("#fx-result")?.textContent || "")),
  "a list marking no algorithm default: Run algorithm runs nothing and the status line says the study names no default", await page.textContent("#status"));
await none.close();

// a study from Review on: its metrics carry a stamp for each version, and the fold shows the default's (req/shell/processing/stamp)
const STAMP = { version: first.key, dataset_sha256: "0123456789abcdef".repeat(4), frozen: "2026-11-23", commit: "c0ffee1234567890c0ffee1234567890c0ffee12" };
const reviewed = w.device().signedInAs(w.tagger());
(await reviewed.context()).route("**/algorithm_metrics.json", (route) => route.fulfill({ contentType: "application/json",
  body: JSON.stringify({ ...listed, versions: { ...listed.versions, [first.key]: { ...listed.versions[first.key], stamp: STAMP } } }) }));
page = await loaded(reviewed);
await help(page);
const st = await page.evaluate(() => { const el = document.querySelector("#algorithm-stamp"); return { shown: el.checkVisibility(), text: el.textContent, link: el.querySelector("a")?.href ?? null }; });
mustHold(st.shown && st.text.includes("2026-11-23") && st.text.includes(first.key) && st.text.includes("01234567") && !st.text.includes("0123456789abcdef0123"),
  "from Review on the popup shows the score's version, its data set's short SHA and the freeze date", st);
mustHold(st.link === `https://github.com/missingbulb/RaunTruth/commit/${STAMP.commit}`, "... and a link to the ground truth's commit on GitHub", st);

await reviewed.visits("/web/viewer", { in: page });
mustHold(await page.evaluate(() => document.querySelector("#algorithm-help").hidden && !document.querySelector("#scoring-part").checkVisibility()), "a study offering no algorithms has no (?)");
await done(0);
