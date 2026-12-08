// Drives shell.gt.legacy (req/shell/ground-truth/legacy) in headless Chromium on TestStudy, against the stand-in Google of
// stand_in_drive.mjs, annotating: an old store of the study's own is offered once its run is in the log, is never
// loaded unasked, loads as a base, and is forgotten once the draft, which keeps itself, holds it. Exits 1 on a failed check, 2
// when it cannot run.
//   node web-tests/gt_legacy_driver.mjs ANSWERS STUDIES ROOT
import { standIn } from "./stand_in_drive.mjs";
import { kit } from "./gt_history_kit.mjs";
import { fromScratch } from "./annotating.mjs";
import { until, idle } from "./page_until.mjs";
import { readHistory } from "../web/shared/truth_actions.js";

const [answers, studies, rootDir] = process.argv.slice(2);
const drive = await standIn({ answers, studies, rootDir, editHistory: true });
const { GT, FILES, open, check, done } = drive;
const png = FILES.find((f) => /\.png$/.test(f.name));
const { openImage, openKept, marks, records, ask } = kit({ drive, png });

const KEY = `fx-legacy:${png.name}`;
const OLD = { edits: 3, model: { labels: [{ threshold: 5, count: 3 }], marks: [{ id: "m1", x: 11, y: 12 }, { id: "m2", x: 30, y: 31 }, { id: "m9", x: 5, y: 5 }], checked: true } };
const offers = (page) => page.evaluate(() => ({ box: !$("#gt-offers").hidden, legacy: !$("#gt-load-legacy").hidden,
  text: $("#gt-load-legacy").textContent.trim(), title: $("#gt-load-legacy").dataset.help }));
const kept = (page) => page.evaluate((k) => localStorage.getItem(k) !== null, KEY);

let page = await open(true);
await openImage(page);
await page.evaluate(([k, v]) => localStorage.setItem(k, JSON.stringify(v)), [KEY, OLD]);

// offered once the run is in the log, and never loaded unasked: the run Start makes, the one there is with no model
await fromScratch(page, "#run");
await until(page, () => !!window.teststudy.model());
const fromRun = await marks(page);
await check(await page.evaluate(() => !$("#gt-offers").hidden), "the earlier work is offered");
let o = await offers(page);
await check(o.box && o.legacy && /^Load earlier edits/.test(o.text) && /marks kept in this browser/.test(o.title), "the old store is offered once the run lands, saying where it came from", o);
await check(JSON.parse(fromRun).length === 2 && (await kept(page)), "nothing is loaded unasked, and the old store is still there");

// loaded as a base; once the draft keeps it, forgotten
await page.click("#gt-load-legacy");
await check(await page.evaluate(() => window.teststudy.model().marks.length === 3), "the three marks are loaded");
const loaded = (await page.evaluate(() => window.teststudy.model())).marks.map((m) => m.id).join();
o = await offers(page);
await check(loaded === "m1,m2,m9" && !o.box, "Load earlier edits makes the document the base", { loaded, o });
await check(await page.isDisabled("#gt-undo"), "there is nothing to undo before the base");
const rows = await page.evaluate(() => [...document.querySelectorAll("#eh-list .what")].map((x) => x.textContent));
await check(rows.some((r) => /marks kept in this browser/.test(r)), "Edit History names where the base came from", rows);
await idle(page);
const recs = await records(page), drafted = await readHistory(recs[0]?.log);
await check(!(await kept(page)) && recs.length === 1 && drafted.at(-1).type === "base" && recs[0].model.marks.length === 3,
  "a moment later the draft keeps the base, and only then the old store is forgotten", { kept: await kept(page), log: drafted.map((a) => a.type) });

// Clear all history keeps the base it was loaded as, and says so
await ask(page, true, () => page.click("#eh-clear"));
await check(await page.evaluate(() => /History cleared/.test($("#status").textContent)), "the status says the history is cleared");
await check(/back to the earlier edits/.test(await page.textContent("#status")) && (await page.evaluate(() => window.teststudy.model().marks.length)) === 3,
  "Clear all history goes back to the earlier edits, not to the algorithm's output, and says so", await page.textContent("#status"));
await idle(page);

// a page opened on the draft that kept the base: nothing of the old store is offered, Continue is, and it brings the base back with its replay verified
await page.context().close();
page = await openKept({ drafts: recs, start: false });
await until(page, () => document.documentElement.dataset.gtLookup === "done" && !!$("#annotate-local")?.checkVisibility());
await page.click("#annotate-local");
await until(page, () => window.teststudy?.model()?.marks.length === 3);
o = await offers(page);
await check(!o.legacy, "the old store is gone", o);
await check(/verified/.test(await page.textContent("#status")) && (await page.evaluate(() => window.teststudy.model().marks.map((m) => m.id).join())) === "m1,m2,m9", "Continue brings the base back, its replay verified");
await page.context().close();

// an old store handed over as the GT actions it implies: recorded on the run's model at the click, each the tagger's own
{
  const page = await open(true);
  await openImage(page);
  const ACTIONS = [{ type: "move-mark", mark: "m1", to: [40, 41] }, { type: "delete-mark", mark: "m7" }, { type: "check", on: true }];
  await page.evaluate(([k, v]) => localStorage.setItem(k, JSON.stringify(v)), [KEY, { actions: ACTIONS }]);
  const there = () => kept(page);
  await fromScratch(page, "#run");
  await until(page, () => !!window.teststudy.model());
  await until(page, () => !$("#gt-offers").hidden);
  let o = await offers(page);
  await check(o.legacy && /3 actions/.test(o.title) && !(await page.evaluate(() => window.teststudy.model().checked)), "actions of an old store are offered, and none is done unasked", o);
  await page.click("#gt-load-legacy");
  await check(await page.evaluate(() => window.teststudy.model().checked), "the old store's actions are done");
  const m = await page.evaluate(() => window.teststudy.model());
  const rows = await page.evaluate(() => [...document.querySelectorAll("#eh-list .what")].map((x) => x.textContent));
  o = await offers(page);
  await check(m.marks.find((x) => x.id === "m1").x === 40 && m.marks.length === 2 && !o.legacy
    && /Count checked/.test(rows[0]) && /Moved mark m1/.test(rows[1]) && !rows.some((r) => /marks kept in this browser/.test(r)),
    "Load earlier edits records each as a GT action of the tagger's, leaving out the one whose mark is not there, with no base", { m, rows, o });
  await page.click("#gt-undo");
  await check(!(await page.evaluate(() => window.teststudy.model().checked)) && (await page.evaluate(() => window.teststudy.model().marks.find((x) => x.id === "m1").x)) === 40, "and Undo takes back the last of them alone");
  await idle(page);
  await check(!(await there()), "the draft keeps them and only then the old store is forgotten");
  await page.context().close();
}
await done(0);
