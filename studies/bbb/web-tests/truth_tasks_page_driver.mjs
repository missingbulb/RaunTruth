// Drives the BBB Leakage page in headless Chromium against a stand-in worker whose run finds the fragments it is given, on
// a drawn image cut into 2 × 2 areas. Checks req/bbb/truth/tasks (one fragment at a time, area by area, the small ones
// first, a verdict moving on, Back and Skip), req/bbb/truth/add (a click in the walk's area adding a missed vessel),
// req/bbb/truth/keys, req/bbb/truth/add (its menu too), req/bbb/truth/marks (the maps and rings, viewing and annotating),
// req/bbb/truth/summary (a missing value a dash with its flag). Exits 1 on a failed check, 2 when it cannot run.
//   node studies/bbb/web-tests/truth_tasks_page_driver.mjs STUDIES PNG FRAGMENTS METRICS MAPS.json
// How it works: the study's code runs in the sandbox, as on the site, so its cards and summary are read in their panels'
// frames, what it draws over the image off the page's own elements, and where the walk stands off the page's watched state.
import { testWorld, fromScratch, frames, idle, check, mustHold, look, acceptsDialogs, studyModel, panel } from "../../../web-tests/world.mjs";
import { createHash } from "node:crypto";
import fs from "node:fs";
import { RUN } from "../../../web-tests/deadlines.mjs";
import { finderWorker } from "./finder_stand_in.mjs";

const [studies, png, fragmentsJson, metricsJson, mapsFile] = process.argv.slice(2);
const w = await testWorld({ studies, serves: { "/web/python_worker.js": finderWorker(JSON.parse(fragmentsJson), JSON.parse(metricsJson), JSON.parse(fs.readFileSync(mapsFile))), "/web/vendor/wheels.json": "[]" } });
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
  const tasks = panel(page, "tasks"), summaryPanel = panel(page, "summary");
  // what the study draws over the image, each layer's elements and each mask's pixels
  const drawn = (layer, attrs) => look(page, ([layer, attrs]) => [...document.querySelectorAll(`#overlay g[data-layer="study:${layer}"] > *`)]
    .map((e) => Object.fromEntries(attrs.map((a) => [a, e.getAttribute(a)]))), [layer, attrs]);
  const painted = (name) => look(page, (name) => {
    const c = document.querySelector(`canvas[data-layer="study:maps-${name}"]`);
    if (!c?.checkVisibility()) return null;
    // read off a copy, made for reading back
    const copy = Object.assign(document.createElement("canvas"), { width: c.width, height: c.height }).getContext("2d", { willReadFrequently: true });
    copy.drawImage(c, 0, 0);
    const data = copy.getImageData(0, 0, c.width, c.height).data;
    return data.reduce((n, v, i) => n + (i % 4 === 3 && v > 0 ? 1 : 0), 0);
  }, name);
  const paintedAll = async () => [await painted("outside"), await painted("inside"), await painted("vessels")];
  // where the walk stands, as the page holds it
  const now = () => look(page, () => { const { ui, study } = shellForTests.watched.get(); return { cur: study.started ? ui.task : undefined, area: ui.area, sel: ui.selected }; });
  const items = () => drawn("items", ["data-id", "stroke", "stroke-dasharray"]);
  const waiting = async () => (await items()).filter((i) => !i["data-id"].startsWith("u") && i.stroke !== "none").map((i) => i["data-id"]).sort().join();
  const before = { ...await now(), frame: (await drawn("area", ["x"])).length, tiles: await look(page, () => document.querySelectorAll("#minimap-areas > *").length) };
  check(before.area == null && before.cur === undefined && !before.frame && before.tiles === 0, "before a run, no area is open, framed or on the minimap", before);
  await page.click("#run");
  await page.waitForFunction(() => { const first = window.shellForTests.steps[1]; return (!first || first.done) && document.querySelector("#busy").hidden; }, null, { timeout: RUN });
  await idle(page);

  // req/shell/ground-truth/task-tools: Back and Skip on the open tile's row, drawn by the page as the study says
  const tools = () => look(page, () => [...document.querySelectorAll("#gt-tasks > li.now .task-head button[id^=task-]")].filter((b) => b.checkVisibility())
    .map((b) => [b.id, b.firstChild.textContent.trim(), b.dataset.help, b.disabled, b.querySelector("kbd")?.textContent ?? ""]));
  const offered = (back) => JSON.stringify([["task-back", "‹ Back", "The one you were on before, to change your mind", !back, "⌫"], ["task-skip", "Skip ›", "The next one, leaving this one for later", false, "S"]]);
  const verdicts = async () => Object.fromEntries((await studyModel(page, "bbb")).fragments.map((f) => [f.id, f.verdict ?? null]));
  const steps = () => look(page, (s) => ((b) => b.map((x) => x.textContent.trim()))([...document.querySelectorAll(s)]), "#gt-tasks .gt-steps button");
  const toScreen = (x, y) => look(page, ([x, y]) => { const r = $("#base").getBoundingClientRect(); return [r.left + x * st.zoom, r.top + y * st.zoom]; }, [x, y]);
  const clickAt = async (x, y) => { await page.mouse.click(...(await toScreen(x, y))); await idle(page); };
  const menuAt = async (x, y) => { await page.mouse.click(...(await toScreen(x, y)), { button: "right" }); await idle(page);
    return look(page, () => [...document.querySelectorAll("#point-menu .item")].filter((e) => e.checkVisibility()).map((e) => e.textContent.trim())); };
  const pick = async (label) => { await page.click(`#point-menu .item:text-is("${label}")`); await idle(page); };
  const press = async (key) => { await page.keyboard.press(key); await idle(page); };
  const frame = async () => (await drawn("area", ["x", "y", "width", "height"])).map((r) => Object.values(r).map(Number))[0] ?? null;
  // the page's ring round the item selected, and the items whose own ring is dashed
  const ring = () => look(page, () => { const g = document.querySelector('#overlay g[data-layer="marked"] > [data-id="selected"]'), c = g?.querySelector("circle:last-child"); return c ? { of: g.dataset.of, at: [+c.getAttribute("cx"), +c.getAttribute("cy")], colour: getComputedStyle(c).stroke } : null; });
  const dashed = async () => (await items()).filter((i) => i["stroke-dasharray"]).map((i) => i["data-id"]).join();
  const added = async () => (await studyModel(page, "bbb")).added;
  const card = () => look(tasks, () => { const c = document.querySelector("#bbb-task-card .bbb-card"); return c && { item: c.dataset.item, canvas: !!c.querySelector("canvas[data-drawn]"), verdicts: c.querySelectorAll(".verdict button").length, reason: c.querySelector(".bbb-reason")?.textContent ?? null }; });

  check(JSON.stringify(await tools()) === offered(false), "the open tile's row has Back, waiting for a step before this one, and Skip, each with its key", await tools());

  // what the pointer meets over a fragment's ring: the cursor there and the shell's mark
  const radii = Object.fromEntries((await drawn("items", ["data-id", "r"])).map((i) => [i["data-id"], +i.r]));
  const pointerAt = async (x, y) => { const at = await toScreen(x, y); await page.mouse.move(...at); await idle(page); await frames(page, 3);
    return look(page, ([x, y]) => ({ cursor: getComputedStyle(document.elementFromPoint(x, y)).cursor, marked: document.querySelectorAll('#overlay g[data-layer="marked"] > g[data-id="hovered"]').length }), at); };
  const stack = (await studyModel(page, "bbb")).image;
  check(stack.name === "drawn.png" && stack.sha256 === createHash("sha256").update(fs.readFileSync(png)).digest("hex"), "the model names the image the run was on", stack);

  // the walk opens on area 1's small fragment, before the other one higher up
  let at = await now();
  mustHold(at.cur === "c:f2" && at.area === 0, "annotating opens the walk on the first area's small fragment", at);
  check((await steps()).join() === "Fragments 0/2,Missed to do", "its steps at its head, each saying how far it has come", await steps());
  const first = await card();
  check(first?.item === "f2" && first.canvas && first.verdicts === 2, "the fragment shows under the area, its crop and two verdict buttons", first);
  const of1 = await ring();
  check(of1?.at.join() === "90,60" && of1.colour === "rgb(255, 0, 255)" && !(await drawn("ring", ["r"])).length && JSON.stringify(await frame()) === "[0,0,120,80]", "its fragment has the page's ring alone on the image, in the study's Ring colour, its area framed", [of1, await frame()]);
  check(await waiting() === "f1,f2,f3,f4", "every fragment waiting is drawn on the image", await items());
  check(first?.reason === "small" && await dashed() === of1.of, "the active fragment's hint: its own ring dashed, no other and \"small\" on its card", [first, await dashed()]);
  check(JSON.stringify(await paintedAll()) === "[0,0,0]", "annotating, no map is drawn", await paintedAll());

  // req/bbb/truth/summary: the four endpoints inside against outside, a missing one a dash with its flag
  const summary = await look(summaryPanel, () => { const b = document.querySelector("#bbb-summary"); return { text: b.textContent, flagged: [...b.querySelectorAll("td[data-help]")].map((t) => t.dataset.help) }; });
  check(summary.text.includes("49.45 %") && summary.text.includes("—") && !/\b0 %/.test(summary.text) && summary.flagged.some((f) => f.startsWith("extravascular: empty")),
    "the summary gives the endpoints, a missing one a dash carrying its flag, never 0", summary);

  // req/bbb/truth/add: at a point of no fragment, and on a fragment the walk is not at, which leaves the walk where it was;
  // the view wheeled out for it, to have the other areas' fragments on screen
  await page.mouse.move(...(await toScreen(30, 30)));
  await page.mouse.wheel(0, 500);
  await idle(page);
  check((await menuAt(60, 140)).join("|") === "Add a vessel here|No missed vessel here", "the menu off any fragment adds a vessel or checks its area", await menuAt(60, 140));
  await press("Escape");
  check((await menuAt(200, 40)).join("|") === "A vessel: #3|Not a vessel: #3|No missed vessel here", "on a fragment, its verdicts and its area's check", await menuAt(200, 40));
  await pick("A vessel: #3");
  check((await verdicts()).f3 === "yes" && (await now()).cur === "c:f2", "a verdict from the menu leaves the walk where it was", [await verdicts(), await now()]);
  await menuAt(200, 40);
  await pick("Undecide #3");
  check((await verdicts()).f3 === null, "and Undecide takes it back", await verdicts());


  // a verdict moves the walk on by itself; a key does as its button does
  await tasks.click("#bbb-task-card .verdict .up");
  await idle(page);
  at = await now();
  check((await verdicts()).f2 === "yes" && at.cur === "c:f1", "A vessel says so and moves on to the next fragment", [await verdicts(), at]);
  check((await card()).reason === null && !await dashed(), "a fragment with no hint: plain rings, no reason on its card", [await card(), await dashed()]);
  check(await waiting() === "f1,f3,f4", "a fragment decided is drawn no longer", await items());
  const hidden = await pointerAt(90 + radii.f2, 60), shownRing = await pointerAt(40 + radii.f1, 30);
  check(hidden.cursor !== "pointer" && !hidden.marked, "over the hidden ring of a decided fragment, no pointer cursor and no mark", hidden);
  check(shownRing.cursor === "pointer", "over a ring on show, the pointer cursor", shownRing);
  await press("KeyJ");
  at = await now();
  check((await verdicts()).f1 === "no" && at.cur === "a:0", "J says not a vessel, and the walk goes on to the area's check", [await verdicts(), at]);
  const shown = () => look(tasks, () => ({ check: !document.querySelector("#bbb-area-check").hidden, now: !document.querySelector("#bbb-task-now").hidden }));
  check(JSON.stringify(await shown()) === '{"check":true,"now":false}', "the check shows its button, no fragment", await shown());
  await press("Backspace");
  at = await now();
  check(at.cur === "c:f1" && await look(tasks, () => document.querySelector("#bbb-task-card .verdict .down").classList.contains("on")), "Backspace goes back to the fragment before, its verdict shown", at);
  await press("KeyS");
  check((await now()).cur === "a:0", "S skips on to the walk's next step not done", await now());
  // a sideways swipe over the image goes back and forward through the walk
  await page.mouse.move(...(await toScreen(120, 80)));
  await page.mouse.wheel(-100, 0);
  await idle(page);
  check((await now()).cur === "c:f1", "a swipe back is Back", await now());

  await press("KeyS");
  // the area's check: a click in the framed area adds the vessel the algorithm missed there
  await clickAt(105, 45);
  const got = await added();
  check(got.length === 1 && Math.abs(got[0].x - 105) < 1.5 && Math.abs(got[0].y - 45) < 1.5, "a click on no fragment in the walk's area adds a vessel there", got);
  const own = (await items()).filter((i) => i["data-id"].startsWith("u"));
  check(own.length === 1 && own[0].stroke === "#ff00ff", "and draws it as a magenta ring", own);
  await clickAt(150, 100);
  check((await added()).length === 1, "a click outside the walk's area adds none", await added());
  await press("Space");
  at = await now();
  check(at.cur === "c:f3" && at.area === 1 && JSON.stringify(await frame()) === "[120,0,120,80]", "Space checks the area and the walk enters the next one, framed", [at, await frame()]);

  // the rest of the walk, by keys alone, to Save
  for (const k of ["KeyF", "Space", "KeyF", "Space", "Space"]) await press(k);
  at = await now();
  check(at.cur === null && await look(page, (s) => ((b) => b.dataset.state)(document.querySelector(s)), "#gt-submit") === "done", "every step done, the walk ends at Save, which says the work is done", at);
  // back to viewing: the maps over the image, each the study's own toggle's
  await page.click("#edit-mode");
  await idle(page);
  const all = await paintedAll();
  check(all.every((n) => n > 0), "viewing, each map is drawn over the image", all);
  // the view wheeled out again, to have them all on screen
  await page.mouse.move(...(await toScreen(150, 90)));
  await page.mouse.wheel(0, 500);
  await idle(page);
  const onRing = await pointerAt(200 + radii.f3, 40), inside = await pointerAt(200, 40);
  check(onRing.cursor === "pointer" && inside.cursor !== "pointer", "viewing, the pointer cursor over a ring's line, as much as is drawn of it", [onRing, inside]);
  await clickAt(180 + radii.f4 + 3, 120);
  check((await now()).sel === "f4", "and a click just past a ring picks its fragment", await now());
  await page.$eval("#bbb-show-vessels", (i) => i.click());
  await idle(page);
  const without = await paintedAll();
  check(without[2] === 0 && without[0] === all[0] && without[1] === all[1], "Vessels off, its map alone is gone", without);
  check(await look(page, () => window.bbb === undefined && !document.querySelector("#bbb-tasks, #bbb-summary")), "none of the study's code or markup is in the page");
  await device.close();
} catch (e) { failed = true; console.error(e); }
await w.end();
process.exit(failed ? 1 : 0);
