// Drives the Microglia Finder's page in headless Chromium against a stand-in worker whose run finds the cells it is given,
// on a drawn section cut into 2 × 2 areas. Checks req/microglia/truth/tasks (the tasks in the left bar, one cell at a
// time, area by area, its area framed, a verdict moving on, Back and Skip, a cell picked on the image opening its step),
// req/microglia/truth/add (a click in the walk's area adding a missed cell, approved, and nowhere else), req/microglia/truth/keys
// (F, J, Space, Backspace and S). Exits 1 on a failed check, 2 when it cannot run.
// How it works: it reads where the walk stands from the page's watched state, and what the study draws by its layers'
// elements and the outline mask's pixels, since the study's own code runs in the sandbox and answers to nothing here.
//   node studies/microglia/web-tests/truth_tasks_page_driver.mjs STUDIES PNG CELLS MISSED [SHOTS]
// SHOTS: a folder the walk's screenshots go to, at twice the pixels, for a person to look at
import { testWorld, fromScratch, idle, check, mustHold, look, act, acceptsDialogs, studyModel, panel, shot as shotOf }
  from "../../../web-tests/world.mjs";
import fs from "node:fs";
import { RUN } from "../../../web-tests/deadlines.mjs";
import { finderWorker } from "./finder_stand_in.mjs";

const [studies, png, cellsJson, missedJson, shots] = process.argv.slice(2);
const CELLS = JSON.parse(cellsJson), MISSED = JSON.parse(missedJson);
const w = await testWorld({ studies, serves: { "/web/python_worker.js": finderWorker(CELLS, { W: 240, H: 160, puncta: [MISSED, [10, 10]] }), "/web/vendor/wheels.json": "[]" } });
const tagger = w.tagger("microglia");
let failed = false;

try {
  // the section opened from this computer as a PNG, walked in 2 × 2 areas
  const device = w.device().signedInAs(tagger).withEditHistoryShown()
    .withStudy("microglia", { files: { from: ["local"], accept: ".png" }, groundTruth: { areas: 2, ring: "#ff00ff" } })
    .with(shots ? { deviceScaleFactor: 2 } : {});
  const page = await device.opens("microglia");
  acceptsDialogs(page);
  await page.setInputFiles("#file", { name: "section.png", mimeType: "image/png", buffer: fs.readFileSync(png) });
  await page.waitForFunction(() => $("#run")?.disabled === false || !!$("#annotate-scratch")?.checkVisibility());
  // Start alone: the empty model in edit mode, no algorithm run yet, so the walk has not begun and no area is framed
  await fromScratch(page, "#run", { run: false });
  await idle(page);
  const tasks = panel(page, "tasks"), summary = panel(page, "summary");
  // where the walk stands, as the page's state holds it
  const now = () => look(page, () => { const s = shellForTests.watched.get(); return { cur: s.study.started ? s.ui.task : undefined, area: s.ui.area, sel: s.ui.selected }; });
  const before = { ...await now(), ...await look(page, () => ({ frame: !!document.querySelector('#overlay g[data-layer="study:area"] rect'), tiles: document.querySelectorAll("#minimap-areas > *").length })) };
  check(before.area == null && before.cur === undefined && !before.frame && before.tiles === 0, "before a run, no area is open, framed or on the minimap", before);
  await page.click("#run");
  await page.waitForFunction(() => { const first = window.shellForTests.steps[1]; return (!first || first.done) && document.querySelector("#busy").hidden; }, null, { timeout: RUN });
  await idle(page);

  // req/shell/ground-truth/task-tools: Back and Skip on the open tile's row, drawn by the page as the study says
  const tools = () => look(page, () => [...document.querySelectorAll("#gt-tasks > li.now .task-head button[id^=task-]")].filter((b) => b.checkVisibility())
    .map((b) => [b.id, b.firstChild.textContent.trim(), b.dataset.help, b.disabled, b.querySelector("kbd")?.textContent ?? ""]));
  const offered = (back) => JSON.stringify([["task-back", "‹ Back", "The one you were on before, to change your mind", !back, "⌫"], ["task-skip", "Skip ›", "The next one, leaving this one for later", false, "S"]]);
  const cells = async () => (await studyModel(page, "microglia")).cells;
  const verdicts = async () => Object.fromEntries((await cells()).map((c) => [c.id, c.verdict ?? null]));
  const steps = () => look(page, (s) => ((b) => b.map((x) => x.textContent.trim()))([...document.querySelectorAll(s)]), "#gt-tasks .gt-steps button");
  const openRow = () => look(page, (s) => ((b) => b.textContent.trim())(document.querySelector(s)), "#gt-tasks > li.now .t").catch(() => null);
  const toScreen = (x, y) => look(page, ([x, y]) => { const r = $("#base").getBoundingClientRect(); return [r.left + x * st.zoom, r.top + y * st.zoom]; }, [x, y]);
  const clickAt = async (x, y) => { await page.mouse.click(...(await toScreen(x, y))); await idle(page); };
  const press = async (key) => { await page.keyboard.press(key); await idle(page); };
  const frame = () => look(page, (s) => ((r) => r && ["x", "y", "width", "height"].map((k) => +r.getAttribute(k)))(document.querySelector(s)), '#overlay g[data-layer="study:area"] rect');
  // the page's ring round the cell selected, and how many circles the study draws round it
  const ring = () => look(page, () => { const g = document.querySelector('#overlay g[data-layer="marked"] > [data-id="selected"]'), c = g?.querySelector("circle:last-child"); return c ? { of: g.dataset.of, at: [+c.getAttribute("cx"), +c.getAttribute("cy")], colour: getComputedStyle(c).stroke } : null; });
  const own = () => look(page, () => document.querySelectorAll('#overlay g[data-layer="study:chosen"] *').length);
  // the cells drawn, by id: each one's ring and centre point, where it has them (the dot is 1.2 wide)
  const drawn = () => look(page, () => Object.fromEntries([...document.querySelectorAll('#overlay g[data-layer="study:cells"] > g')].map((g) => {
    const circles = [...g.querySelectorAll("circle")].filter((c) => c.getAttribute("fill") === "none" || c.getAttribute("r") === "1.2");
    const dot = circles.find((c) => c.getAttribute("r") === "1.2"), ring = circles.find((c) => c !== dot);
    return [g.dataset.id, { centre: dot ? [+dot.getAttribute("cx"), +dot.getAttribute("cy")] : null, ring: ring ? ring.getAttribute("stroke") : null }];
  })));
  // how many pixels of the image's outlines are painted within r of a point
  const painted = (x, y, r = 4) => look(page, ([x, y, r]) => {
    const c = document.querySelector('canvas.study-mask[data-layer="study:outlines"]');
    if (!c) return 0;
    const d = c.getContext("2d").getImageData(x - r, y - r, 2 * r + 1, 2 * r + 1).data;
    let n = 0;
    for (let i = 3; i < d.length; i += 4) if (d[i]) n++;
    return n;
  }, [x, y, r]);
  const shot = async (name) => { if (shots) await shotOf(page, shots, name.replace(/\.png$/, "")); };

  // the walk opens at its first step: area 1's first cell, top to bottom
  let at = await now();
  mustHold(at.cur === "c:c1" && at.area === 0, "annotating opens the walk at the first area's first cell", at);
  check(await openRow() === "Tile 1" && (await look(page, (s) => ((l) => l.length)([...document.querySelectorAll(s)]), "#gt-tasks > li[data-task^=a]:not([hidden])")) === 1,
    "the left bar lists the open area alone, as Area 1", await openRow());
  check((await steps()).join() === "Cells 0/2,Missed to do", "its steps at its head, each saying how far it has come", await steps());
  check(await tasks.evaluate(() => { const c = document.querySelector("#mg-task-card .mg-card"); return c.dataset.cell === "c1" && !!c.querySelector("canvas") && c.querySelectorAll(".verdict button").length === 2; }),
    "the cell shows under the area, its crop and two verdict buttons");
  const of1 = await ring();
  check(of1?.of === "c1" && of1.at.join() === "40,30" && of1.colour === "rgb(255, 0, 255)" && await own() === 0 && JSON.stringify(await frame()) === "[0,0,120,80]", "its cell has the page's ring alone on the image, in the study's Ring colour, its area framed", [of1, await own(), await frame()]);
  check(JSON.stringify(await tools()) === offered(false), "the open tile's row has Back, waiting for a step before this one, and Skip, each with its key", await tools());
  check(Object.values(await drawn()).filter((c) => c.ring).length === 4, "every cell waiting is drawn on the image", await drawn());
  // req/microglia/truth/marks: each cell's centre point, at its soma's centre where it has no nucleus, in every state but rejected
  const centres = async () => Object.fromEntries(Object.entries(await drawn()).map(([id, c]) => [id, c.centre]));
  check(JSON.stringify(await centres()) === JSON.stringify({ c1: [40, 30], c2: [90, 60], c3: [200, 40], c4: [180, 120] }),
    "every cell's centre point is drawn, at its soma's centre where it has no nucleus", await centres());
  // req/microglia/truth/outline-tools: two tools, Brush and Erase, each its icon
  check(JSON.stringify(await tasks.evaluate(() => [...document.querySelectorAll("#mg-outline-tools [data-tool]")].map((x) => [x.dataset.tool, !!x.querySelector("svg"), x.getAttribute("aria-label")])))
    === JSON.stringify([["brush", true, "Brush"], ["erase", true, "Erase"]]), "the outline tools are Brush and Erase, each a paintbrush or an eraser icon",
    await tasks.evaluate(() => document.querySelector("#mg-outline-tools").innerHTML));
  check(!(await tasks.evaluate(() => !!document.querySelector("#mg-tool-grow"))), "Grow is gone");
  check(!(await tasks.evaluate(() => !!document.querySelector("#mg-outline-tools input, #mg-brush"))), "the brush has one size, no slider for it");
  // req/shell/image/cursor: a tool on, the pointer over the image is that tool's icon, over the cell's own outline too
  const cursors = () => look(page, () => [$("#scroller"), document.querySelector('#overlay [data-layer="study:cells"] [data-id="c1"]')].map((e) => getComputedStyle(e).cursor));
  const plain = await cursors();
  await press("KeyB");
  const brush = await cursors();
  await press("KeyX");
  const erase = await cursors();
  await press("KeyX");
  const off = await cursors();
  const icon = (c) => /^url\("data:image\/svg\+xml,.+"\) \d+ \d+, crosshair$/.test(c);
  check(plain[0] === "grab" && icon(brush[0]) && brush[1] === brush[0] && icon(erase[0]) && erase[1] === erase[0] && erase[0] !== brush[0]
    && JSON.stringify(off) === JSON.stringify(plain),
    "Brush on, the pointer is the paintbrush, over the cell too; Erase, the eraser; neither, the viewer's own again", { plain, brush, erase, off });
  await shot("1-cell.png");

  // a sideways swipe over the image is Skip, and Backspace comes back
  await page.mouse.move(...(await toScreen(120, 80)));
  await page.mouse.wheel(120, 0);
  await idle(page);
  check((await now()).cur === "c:c2", "a sideways swipe over the image goes on to the next step", await now());
  await press("Backspace");
  check((await now()).cur === "c:c1", "and Backspace comes back", await now());

  // a verdict moves the walk on by itself; a key does as its button does
  await tasks.click("#mg-task-card .verdict .up");
  await idle(page);
  at = await now();
  check((await verdicts()).c1 === "yes" && at.cur === "c:c2", "A microglia approves the cell and moves on to the next cell", [await verdicts(), at]);
  check((await steps())[0] === "Cells 1/2", "the step's count follows", await steps());
  const said = () => summary.evaluate(() => document.querySelector("#mg-summary").textContent);
  check(/^\d+$/.test(await said()), "the Summary box shows the count alone, no words with it", await said());
  await press("KeyJ");
  at = await now();
  check((await verdicts()).c2 === "no" && at.cur === "a:0", "J says not a microglia, and the walk goes on to the area's check for missed cells", [await verdicts(), at]);
  check(await tasks.evaluate(() => !document.querySelector("#mg-area-check").hidden && document.querySelector("#mg-task-now").hidden), "the check shows its button, no cell");
  check(!(await drawn()).c1.ring && !(await drawn()).c2?.ring,
    "a decided cell's ring goes from the image");
  const kept = await centres();
  check(JSON.stringify(kept.c1) === "[40,30]" && !kept.c2, "an approved cell keeps its centre point, a rejected one's goes", kept);
  await press("Backspace");
  at = await now();
  check(at.cur === "c:c2" && await tasks.evaluate(() => document.querySelector("#mg-task-card .verdict .down").classList.contains("on")), "Backspace goes back to the cell before, its verdict shown", at);
  await press("KeyS");
  check((await now()).cur === "a:0", "S skips on to the walk's next step not done", await now());

  // the area's check: a click in the framed area adds the cell the finder missed there; a click outside it adds nothing
  await clickAt(100, 70);
  const added = (await cells()).filter((c) => c.id.startsWith("u"));
  check(added.length === 1 && added[0].verdict === "yes" && Math.abs(added[0].x - 100) < 1.5 && Math.abs(added[0].y - 70) < 1.5,
    "a click on no cell in the walk's area adds a cell there, approved", added);
  check(added[0].mask ? (await painted(100, 70)) > 0 : !!(await drawn())[added[0].id].ring, "and draws it, its outline or a ring at its soma", [added[0].mask, await drawn()]);
  check(!!(await centres())[added[0].id], "with its centre point", await centres());
  await press("Control+KeyZ");
  await press("Space");
  at = await now();
  check(at.cur === "c:c3" && at.area === 1 && JSON.stringify(await frame()) === "[120,0,120,80]", "Space checks the area and the walk enters the next one, framed", [at, await frame()]);

  // a cell picked on the image opens its step of the walk
  await clickAt(180, 120);
  at = await now();
  check(at.cur === "c:c4" && at.area === 2, "a cell clicked on the image opens its step, in its area", at);
  await press("KeyF");
  await press("Space");
  at = await now();
  check(at.cur === "a:3" && at.area === 3, "the walk goes on to the next area not done, the one with no cell to decide", at);
  // the whole image in view while 4 is held, so the click lands on the image outside the framed area
  await page.keyboard.down("KeyT");
  await idle(page);
  check(await look(page, () => { const r = $("#base").getBoundingClientRect(), s = $("#scroller").getBoundingClientRect(); return r.top >= s.top - 1 && r.left >= s.left - 1; }),
    "4 held shows the whole image");
  await clickAt(150, 10);
  await page.keyboard.up("KeyT");
  await idle(page);
  check(!(await cells()).some((c) => c.id.startsWith("u")) && (await now()).cur === "a:3", "a click on no cell outside the walk's area adds nothing", await now());
  await clickAt(...MISSED);
  const missed = (await cells()).find((c) => c.id.startsWith("u"));
  check((await cells()).filter((c) => c.id.startsWith("u")).length === 1 && !!missed.mask, "the missed soma clicked is added, outlined from the image's Iba1", missed);
  check((await painted(...MISSED)) > 0, "its outline is drawn on the image");
  await shot("2-added-cell.png");
  await press("Space");
  at = await now();
  check(at.cur === "c:c3", "the walk wraps round to the step it skipped", at);
  await press("KeyF");
  await press("Space");
  at = await now();
  check(at.cur === null && await look(page, (s) => ((b) => b.dataset.state)(document.querySelector(s)), "#gt-submit") === "done", "every step done, the walk ends at Save, which says the work is done", at);

  await shot("3-done.png");
  check(await said() === "4CD68 in cells 50%", "the Summary counts the cells not rejected, and CD68 inside their outlines, from the run's maps", await said());

  // req/microglia/truth/outline-tools: a stroke of Brush paints pixels into the walk's cell's outline, one of Erase takes them out
  const c1 = async () => (await cells()).find((c) => c.id === "c1");
  // (on the left, clear of the edit history over the image)
  const drag = async (from, to) => {
    await page.mouse.move(...(await toScreen(...from)));
    await page.mouse.down();
    await page.mouse.move(...(await toScreen(...to)), { steps: 4 });
    await page.mouse.up();
    await idle(page);
  };
  // the walk left the view at the image's right, this cell on its very edge: a pixel engines round to either side of
  await act(page, () => { document.querySelector("#scroller").scrollLeft = 0; });
  await clickAt(40, 30);
  check((await now()).cur === "c:c1" && !(await c1()).mask, "a cell clicked opens its step, its outline none yet", await c1());
  await press("KeyB");
  await drag([40, 30], [50, 30]);
  const brushed = (await c1()).mask;
  check(!!brushed && brushed.box[0] >= 36 && brushed.box[2] >= 50 && brushed.box[2] <= 54, "Brush paints the stroke into its outline", brushed);
  check(await look(page, () => !!document.querySelector('#overlay g[data-layer="study:chosen"] path')), "the walk's cell's outline is drawn");
  check(await look(page, () => document.querySelector('#overlay g[data-layer="study:chosen"] path').getAttribute("fill")) === "#ffffff" && (await ring()).of === "c1", "in the look of any outline, the page's ring saying which it is", await ring());
  await press("KeyX");
  await drag([46, 24], [46, 36]);
  const cut = (await c1()).mask;
  check(!!cut && cut.box[2] <= 46, "Erase cuts the stroke off, and what it parts from the soma with it", cut);
  await press("KeyX");

  // req/shell/image/menu: the finder's cell under the pointer offers its verdicts
  await page.mouse.click(...(await toScreen(40, 30)), { button: "right" });
  await idle(page);
  const menu = () => look(page, () => [...document.querySelectorAll('[role="menu"] [role="menuitem"]')].map((e) => e.textContent.trim()));
  check((await menu()).filter((t) => t.endsWith("#1")).join("|") === "Reject #1|Undecide #1", "the right-click menu offers the cell's other verdicts", await menu());
  await page.locator('[role="menu"] [role="menuitem"]', { hasText: "Undecide #1" }).click();
  await idle(page);
  check(!(await cells()).find((c) => c.id === "c1").verdict, "a verdict chosen there is taken", await verdicts());
  await device.close();
} catch (e) { failed = true; console.error(e); }
await w.end();
process.exit(failed ? 1 : 0);
