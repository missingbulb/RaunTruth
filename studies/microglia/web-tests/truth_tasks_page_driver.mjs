// Drives the Microglia Finder's page in headless Chromium against a stand-in worker whose run finds the cells it is given,
// on a drawn section cut into 2 × 2 areas. Checks req/microglia/truth/tasks (the tasks in the left bar, one cell at a
// time, area by area, its area framed, a verdict moving on, Back and Skip, a cell picked on the image opening its step),
// req/microglia/truth/add (a click in the walk's area adding a missed cell, approved, and nowhere else), req/microglia/truth/keys
// (F, J, Space, Backspace and S) and the model the walk leaves (final, its file). Exits 1 on a failed check, 2 when it cannot run.
//   node studies/microglia/web-tests/truth_tasks_page_driver.mjs STUDIES PNG CELLS MISSED [SHOTS]
// SHOTS: a folder the walk's screenshots go to, at twice the pixels, for a person to look at
import fs from "node:fs";
import path from "node:path";
import { fromScratch } from "../../../web-tests/annotating.mjs";
import { world } from "../../../web-tests/world.mjs";
import { idle } from "../../../web-tests/page_until.mjs";
import { RUN } from "../../../web-tests/deadlines.mjs";
import { pw, launch, check, mustHold } from "../../../web-tests/harness.mjs";
import { serveSite } from "../../../web-tests/site_server.mjs";
import { finderWorker } from "./finder_stand_in.mjs";

const [studies, png, cellsJson, missedJson, shots] = process.argv.slice(2);
const CELLS = JSON.parse(cellsJson), MISSED = JSON.parse(missedJson);
const { origin, server } = await serveSite({ "/web/worker.js": finderWorker(CELLS), "/web/vendor/wheels.json": "[]", "/web/studies.json": { file: studies } });
const browser = await launch(pw), w = world(browser, origin);
const tagger = w.tagger("microglia");
let failed = false;

try {
  // the section opened from this computer as a PNG, walked in 2 × 2 areas
  const device = w.device().signedInAs(tagger).withEditHistoryShown()
    .withStudy("microglia", { files: { from: ["local"], accept: ".png" }, groundTruth: { areas: 2, ring: "#ff00ff" } })
    .with(shots ? { deviceScaleFactor: 2 } : {});
  const page = await device.opens("microglia");
  page.on("dialog", (d) => d.accept());
  await page.setInputFiles("#file", { name: "section.png", mimeType: "image/png", buffer: fs.readFileSync(png) });
  await page.waitForFunction(() => $("#run")?.disabled === false || !!$("#annotate-scratch")?.checkVisibility());
  // Start alone: the empty model in edit mode, no algorithm run yet, so the walk has not begun and no area is framed
  await fromScratch(page, "#run", { run: false });
  await idle(page);
  const before = await page.evaluate(() => ({ ...window.microglia.current(), frame: !!document.querySelector("#overlay .mg-frame"), tiles: document.querySelectorAll("#minimap-areas > *").length }));
  check(before.area == null && before.cur === undefined && !before.frame && before.tiles === 0, "before a run, no area is open, framed or on the minimap", before);
  await page.click("#run");
  await page.waitForFunction(() => { const first = window.shellForTests.steps[1]; return (!first || first.done) && document.querySelector("#busy").hidden; }, null, { timeout: RUN });
  await idle(page);

  const now = () => page.evaluate(() => window.microglia.current());
  const verdicts = () => page.evaluate(() => Object.fromEntries(window.microglia.model().cells.map((c) => [c.id, c.verdict ?? null])));
  const steps = () => page.$$eval("#gt-tasks .gt-steps button", (b) => b.map((x) => x.textContent.trim()));
  const openRow = () => page.$eval("#gt-tasks > li.now .t", (b) => b.textContent.trim()).catch(() => null);
  const toScreen = (x, y) => page.evaluate(([x, y]) => { const r = $("#base").getBoundingClientRect(); return [r.left + x * st.zoom, r.top + y * st.zoom]; }, [x, y]);
  const clickAt = async (x, y) => { await page.mouse.click(...(await toScreen(x, y))); await idle(page); };
  const press = async (key) => { await page.keyboard.press(key); await idle(page); };
  const frame = () => page.$eval("#overlay .mg-frame", (r) => ["x", "y", "width", "height"].map((k) => +r.getAttribute(k))).catch(() => null);
  const ring = () => page.$eval("#overlay .mg-ring", (c) => [+c.getAttribute("cx"), +c.getAttribute("cy")]).catch(() => null);
  const shot = async (name) => { if (shots) await page.screenshot({ path: path.join(shots, name) }); };

  // the walk opens at its first step: area 1's first cell, top to bottom
  let at = await now();
  mustHold(at.cur === "c:c1" && at.area === 0, "annotating opens the walk at the first area's first cell", at);
  check(await openRow() === "Tile 1" && (await page.$$eval("#gt-tasks > li[data-task^=a]:not([hidden])", (l) => l.length)) === 1,
    "the left bar lists the open area alone, as Area 1", await openRow());
  check((await steps()).join() === "Cells 0/2,Missed to do", "its steps at its head, each saying how far it has come", await steps());
  check(await page.$eval("#mg-task-card .mg-card", (c) => c.dataset.cell === "c1" && !!c.querySelector("canvas") && c.querySelectorAll(".verdict button").length === 2),
    "the cell shows under the area, its crop and two verdict buttons");
  check(JSON.stringify(await ring()) === "[40,30]" && JSON.stringify(await frame()) === "[0,0,120,80]", "its cell is ringed on the image, its area framed", [await ring(), await frame()]);
  check(await page.$eval("#mg-task-back", (b) => b.disabled), "Back waits for a step before this one");
  check(await page.$$eval("#overlay .mg-cells .found.todo", (g) => g.length) === 4, "every cell waiting is drawn on the image");
  // req/microglia/truth/marks: each cell's centre point, at its soma's centre where it has no nucleus, in every state but rejected
  const centres = () => page.$$eval("#overlay .mg-cells .cell", (g) => Object.fromEntries(g.map((x) => {
    const d = x.querySelector("circle.mg-centre");
    return [x.dataset.cell, d && d.checkVisibility() ? [+d.getAttribute("cx"), +d.getAttribute("cy")] : null];
  })));
  check(JSON.stringify(await centres()) === JSON.stringify({ c1: [40, 30], c2: [90, 60], c3: [200, 40], c4: [180, 120] }),
    "every cell's centre point is drawn, at its soma's centre where it has no nucleus", await centres());
  // req/microglia/truth/outline-tools: two tools, Brush and Erase, each its icon
  check(JSON.stringify(await page.$$eval("#mg-outline-tools [data-tool]", (b) => b.map((x) => [x.dataset.tool, !!x.querySelector("svg"), x.getAttribute("aria-label")])))
    === JSON.stringify([["brush", true, "Brush"], ["erase", true, "Erase"]]), "the outline tools are Brush and Erase, each a paintbrush or an eraser icon",
    await page.$eval("#mg-outline-tools", (e) => e.innerHTML));
  check(!(await page.$("#mg-tool-grow")), "Grow is gone");
  check(!(await page.$("#mg-outline-tools input")) && !(await page.$("#mg-brush")), "the brush has one size, no slider for it");
  // req/shell/image/cursor: a tool on, the pointer over the image is that tool's icon, over the cell's own outline too
  const cursors = () => page.evaluate(() => [$("#scroller"), document.querySelector('#overlay .mg-cells .cell[data-cell="c1"]')].map((e) => getComputedStyle(e).cursor));
  const plain = await cursors();
  await press("KeyB");
  const brush = await cursors();
  await press("KeyE");
  const erase = await cursors();
  await press("KeyE");
  const off = await cursors();
  const icon = (c) => /^url\("data:image\/svg\+xml,.+"\) \d+ \d+, crosshair$/.test(c);
  check(plain[0] === "grab" && icon(brush[0]) && brush[1] === brush[0] && icon(erase[0]) && erase[1] === erase[0] && erase[0] !== brush[0]
    && JSON.stringify(off) === JSON.stringify(plain),
    "Brush on, the pointer is the paintbrush, over the cell too; Erase, the eraser; neither, the viewer's own again", { plain, brush, erase, off });
  await shot("1-cell.png");

  // a verdict moves the walk on by itself; a key does as its button does
  await page.click("#mg-task-card .verdict .up");
  await idle(page);
  at = await now();
  check((await verdicts()).c1 === "yes" && at.cur === "c:c2", "A microglia approves the cell and moves on to the next cell", [await verdicts(), at]);
  check((await steps())[0] === "Cells 1/2", "the step's count follows", await steps());
  check(/^\d+$/.test(await page.$eval("#mg-summary", (b) => b.textContent)), "the Summary box shows the count alone, no words with it",
    await page.$eval("#mg-summary", (b) => b.textContent));
  await press("KeyJ");
  at = await now();
  check((await verdicts()).c2 === "no" && at.cur === "a:0", "J says not a microglia, and the walk goes on to the area's check for missed cells", [await verdicts(), at]);
  check(await page.$eval("#mg-area-check", (e) => !e.hidden) && await page.$eval("#mg-task-now", (e) => e.hidden), "the check shows its button, no cell");
  check(await page.$$eval("#overlay .mg-cells .found.no circle:not(.mg-centre), #overlay .mg-cells .found.yes circle:not(.mg-centre)", (c) => c.filter((x) => getComputedStyle(x).display !== "none").length) === 0,
    "a decided cell's ring goes from the image");
  const kept = await centres();
  check(JSON.stringify(kept.c1) === "[40,30]" && kept.c2 === null, "an approved cell keeps its centre point, a rejected one's goes", kept);
  await press("Backspace");
  at = await now();
  check(at.cur === "c:c2" && await page.$eval("#mg-task-card .verdict .down", (b) => b.classList.contains("on")), "Backspace goes back to the cell before, its verdict shown", at);
  await press("KeyS");
  check((await now()).cur === "a:0", "S skips on to the walk's next step not done", await now());

  // the area's check: a click in the framed area adds the cell the finder missed there; a click outside it adds nothing
  await clickAt(100, 70);
  const added = await page.evaluate(() => window.microglia.model().cells.filter((c) => c.id.startsWith("u")));
  check(added.length === 1 && added[0].verdict === "yes" && Math.abs(added[0].x - 100) < 1.5 && Math.abs(added[0].y - 70) < 1.5,
    "a click on no cell in the walk's area adds a cell there, approved", added);
  check(await page.$$eval("#overlay .mg-cells .added circle:not(.mg-centre)", (c) => c.length) === 1, "and draws it as a ring at its soma");
  check(!!(await centres())[added[0].id], "with its centre point", await centres());
  await press("Control+KeyZ");
  check(!(await page.evaluate(() => window.microglia.model().cells.some((c) => c.id.startsWith("u")))), "Ctrl+Z takes the added cell back");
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
  await page.keyboard.down("Digit4");
  await idle(page);
  check(await page.evaluate(() => { const r = $("#base").getBoundingClientRect(), s = $("#scroller").getBoundingClientRect(); return r.top >= s.top - 1 && r.left >= s.left - 1; }),
    "4 held shows the whole image");
  await clickAt(150, 10);
  await page.keyboard.up("Digit4");
  await idle(page);
  check(!(await page.evaluate(() => window.microglia.model().cells.some((c) => c.id.startsWith("u")))) && (await now()).cur === "a:3", "a click on no cell outside the walk's area adds nothing", await now());
  await clickAt(...MISSED);
  check((await page.evaluate(() => window.microglia.model().cells.filter((c) => c.id.startsWith("u")).length)) === 1, "the missed soma clicked is added");
  await shot("2-added-cell.png");
  await press("Space");
  at = await now();
  check(at.cur === "c:c3", "the walk wraps round to the step it skipped", at);
  await press("KeyF");
  await press("Space");
  at = await now();
  check(at.cur === null && await page.$eval("#gt-submit", (b) => b.dataset.state) === "done", "every step done, the walk ends at Save, which says the work is done", at);

  // the model the walk leaves: its file, final
  const doc = await page.evaluate(() => window.microglia.document());
  const work = await page.evaluate(() => window.microglia.model().checked.length);
  check(doc.format === "microglia-model/2" && doc.cells.map((c) => c.id).join() === "c1,c3,c4,u1" && doc.cells.every((c) => !("checked" in c)) && !("checked_areas" in doc) && work >= 4,
    "the file holds the cells approved and added, the rejected one gone; the areas checked are its history's", [doc, work]);
  await shot("3-done.png");
  await page.context().close();
} catch (e) { failed = true; console.error(e); }
await browser.close(); server.close();
process.exit(failed ? 1 : 0);
