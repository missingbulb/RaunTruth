// Drives the BBB Leakage page in headless Chromium against a stand-in worker whose run finds the fragments it is given, on
// a drawn image cut into 2 × 2 areas. Checks req/bbb/truth/tasks (one fragment at a time, area by area, the small ones
// first, a verdict moving on, Back and Skip), req/bbb/truth/add (a click in the walk's area adding a missed vessel),
// req/bbb/truth/keys, req/bbb/truth/summary (a missing value a dash with its flag) and the file the walk leaves. Exits 1 on
// a failed check, 2 when it cannot run.
//   node studies/bbb/web-tests/truth_tasks_page_driver.mjs STUDIES PNG FRAGMENTS METRICS
import { testWorld, fromScratch, idle, check, mustHold, look, acceptsDialogs, studyModel, studySays } from "../../../web-tests/world.mjs";
import fs from "node:fs";
import { RUN } from "../../../web-tests/deadlines.mjs";
import { finderWorker } from "./finder_stand_in.mjs";

const [studies, png, fragmentsJson, metricsJson] = process.argv.slice(2);
const w = await testWorld({ studies, serves: { "/web/worker.js": finderWorker(JSON.parse(fragmentsJson), JSON.parse(metricsJson)), "/web/vendor/wheels.json": "[]" } });
const tagger = w.tagger("bbb");
let failed = false;

try {
  const device = w.device().signedInAs(tagger).withEditHistoryShown()
    .withStudy("bbb", { files: { from: ["local"], accept: ".png" }, groundTruth: { areas: 2, ring: "#ff00ff" } });
  const page = await device.opens("bbb");
  acceptsDialogs(page);
  await page.setInputFiles("#file", { name: "drawn.png", mimeType: "image/png", buffer: fs.readFileSync(png) });
  await page.waitForFunction(() => $("#run")?.disabled === false || !!$("#annotate-scratch")?.checkVisibility());
  // Start alone: the empty model in edit mode, no algorithm run yet, so the walk has not begun and no area is framed
  await fromScratch(page, "#run", { run: false });
  await idle(page);
  const before = { ...await studySays(page, "bbb", "current"), ...await look(page, () => ({ frame: !!document.querySelector("#overlay .bbb-frame"), tiles: document.querySelectorAll("#minimap-areas > *").length })) };
  check(before.area == null && before.cur === undefined && !before.frame && before.tiles === 0, "before a run, no area is open, framed or on the minimap", before);
  await page.click("#run");
  await page.waitForFunction(() => { const first = window.shellForTests.steps[1]; return (!first || first.done) && document.querySelector("#busy").hidden; }, null, { timeout: RUN });
  await idle(page);

  const now = () => studySays(page, "bbb", "current");
  const verdicts = async () => Object.fromEntries((await studyModel(page, "bbb")).fragments.map((f) => [f.id, f.verdict ?? null]));
  const steps = () => look(page, (s) => ((b) => b.map((x) => x.textContent.trim()))([...document.querySelectorAll(s)]), "#gt-tasks .gt-steps button");
  const toScreen = (x, y) => look(page, ([x, y]) => { const r = $("#base").getBoundingClientRect(); return [r.left + x * st.zoom, r.top + y * st.zoom]; }, [x, y]);
  const clickAt = async (x, y) => { await page.mouse.click(...(await toScreen(x, y))); await idle(page); };
  const press = async (key) => { await page.keyboard.press(key); await idle(page); };
  const frame = () => look(page, (s) => ((r) => ["x", "y", "width", "height"].map((k) => +r.getAttribute(k)))(document.querySelector(s)), "#overlay .bbb-frame").catch(() => null);
  const ring = () => look(page, (s) => ((c) => [+c.getAttribute("cx"), +c.getAttribute("cy")])(document.querySelector(s)), "#overlay .bbb-ring").catch(() => null);
  const added = async () => (await studyModel(page, "bbb")).added;

  // the walk opens on area 1's small fragment, before the other one higher up
  let at = await now();
  mustHold(at.cur === "c:f2" && at.area === 0, "annotating opens the walk on the first area's small fragment", at);
  check((await steps()).join() === "Fragments 0/2,Missed to do", "its steps at its head, each saying how far it has come", await steps());
  check(await look(page, (s) => ((c) => c.dataset.item === "f2" && !!c.querySelector("canvas") && c.querySelectorAll(".verdict button").length === 2)(document.querySelector(s)), "#bbb-task-card .bbb-card"),
    "the fragment shows under the area, its crop and two verdict buttons");
  check(JSON.stringify(await ring()) === "[90,60]" && JSON.stringify(await frame()) === "[0,0,120,80]", "its fragment is ringed on the image, its area framed", [await ring(), await frame()]);
  check(await look(page, (s) => ((g) => g.length)([...document.querySelectorAll(s)]), "#overlay .bbb-items .found.todo") === 4 && await look(page, (s) => ((g) => g.every((c) => getComputedStyle(c).strokeDasharray === "none"))([...document.querySelectorAll(s)]), "#overlay .bbb-items circle"),
    "every fragment waiting is drawn on the image, each a plain ring");
  const reason = () => look(page, (s) => ((c) => c.querySelector(".bbb-reason")?.textContent ?? null)(document.querySelector(s)), "#bbb-task-card .bbb-card");
  const dashed = () => look(page, (s) => ((c) => getComputedStyle(c).strokeDasharray !== "none")(document.querySelector(s)), "#overlay .bbb-ring").catch(() => null);
  check(await reason() === "small" && await dashed() === true, "the active fragment's hint: its ring dashed and \"small\" on its card", [await reason(), await dashed()]);

  // req/bbb/truth/summary: the four endpoints inside against outside, a missing one a dash with its flag
  const summary = await look(page, (s) => ((b) => ({ text: b.textContent, flagged: [...b.querySelectorAll("td[data-help]")].map((t) => t.dataset.help) }))(document.querySelector(s)), "#bbb-summary");
  check(summary.text.includes("49.45 %") && summary.text.includes("—") && !/\b0 %/.test(summary.text) && summary.flagged.some((f) => f.startsWith("extravascular: empty")),
    "the summary gives the endpoints, a missing one a dash carrying its flag, never 0", summary);

  // a verdict moves the walk on by itself; a key does as its button does
  await page.click("#bbb-task-card .verdict .up");
  await idle(page);
  at = await now();
  check((await verdicts()).f2 === "yes" && at.cur === "c:f1", "A vessel says so and moves on to the next fragment", [await verdicts(), at]);
  check(await reason() === null && await dashed() === false, "a fragment with no hint: a plain ring, no reason on its card", [await reason(), await dashed()]);
  await press("KeyJ");
  at = await now();
  check((await verdicts()).f1 === "no" && at.cur === "a:0", "J says not a vessel, and the walk goes on to the area's check", [await verdicts(), at]);
  check(await look(page, (s) => ((e) => !e.hidden)(document.querySelector(s)), "#bbb-area-check") && await look(page, (s) => ((e) => e.hidden)(document.querySelector(s)), "#bbb-task-now"), "the check shows its button, no fragment");
  await press("Backspace");
  at = await now();
  check(at.cur === "c:f1" && await look(page, (s) => ((b) => b.classList.contains("on"))(document.querySelector(s)), "#bbb-task-card .verdict .down"), "Backspace goes back to the fragment before, its verdict shown", at);
  await press("KeyS");
  check((await now()).cur === "a:0", "S skips on to the walk's next step not done", await now());

  // the area's check: a click in the framed area adds the vessel the algorithm missed there; Ctrl+Z takes it back
  await clickAt(105, 45);
  const got = await added();
  check(got.length === 1 && Math.abs(got[0].x - 105) < 1.5 && Math.abs(got[0].y - 45) < 1.5, "a click on no fragment in the walk's area adds a vessel there", got);
  check(await look(page, (s) => ((c) => c.length)([...document.querySelectorAll(s)]), "#overlay .bbb-items .added") === 1, "and draws it as a magenta ring");
  await press("Control+KeyZ");
  check(!(await added()).length, "Ctrl+Z takes the added vessel back");
  await clickAt(105, 45);
  await press("Space");
  at = await now();
  check(at.cur === "c:f3" && at.area === 1 && JSON.stringify(await frame()) === "[120,0,120,80]", "Space checks the area and the walk enters the next one, framed", [at, await frame()]);

  // the rest of the walk, by keys alone, to Save
  for (const k of ["KeyF", "Space", "KeyF", "Space", "Space"]) await press(k);
  at = await now();
  check(at.cur === null && await look(page, (s) => ((b) => b.dataset.state)(document.querySelector(s)), "#gt-submit") === "done", "every step done, the walk ends at Save, which says the work is done", at);

  // the file the walk leaves: every fragment with its class, the vessel added and the run's numbers; the yeses and the
  // areas checked are its history's
  const doc = await studySays(page, "bbb", "document");
  check(doc.format === "bbb-model/2" && doc.fragments.map((f) => `${f.id}:${f.vessel}`).join() === "f1:false,f2:true,f3:true,f4:true"
    && doc.fragments.every((f) => !("checked" in f)) && !("checked_areas" in doc) && doc.added.length === 1 && doc.metrics?.primary?.igg_positive_pct_inside === 49.446,
    "the file holds every fragment with its class, the vessel added and the run's numbers", doc);
  await device.close();
} catch (e) { failed = true; console.error(e); }
await w.end();
process.exit(failed ? 1 : 0);
