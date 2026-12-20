// Drives the vascular study's page in a GT stage (web/) in headless Chromium against a stand-in worker
// (stand_in.mjs) whose Execute answers with a model drawn here. Checks req/vascular/model/run: Processing lists the
// algorithms with their icons, precision and recall, the default first, says how the chosen one works and how well, and Execute runs it with the spacing shown, opening
// its model; req/vascular/truth/tasks and req/vascular/truth/order: how many areas chosen first, a row per area, the
// areas' map floating over the view while tagging, the stack flattened under it, req/shell/ground-truth/tagging: annotating opens the walk once the model is drawn; an area opening from above, turning in 3D, its handles kept in depth from above, a
// tip dropped on a vessel attached there, a right-click on the image drawing a missed vessel, its junctions judged one at
// a time and picked on the view, the Missed step and the widths, Area done, Ctrl or the Model label showing the model alone, Back to image and Back to task, a file of
// the earlier three steps read; req/vascular/truth/marks: an area done stays in the stack, the Show menu offering no cut out; req/vascular/model/ground-truth: Submit
// last, its export carrying every verdict. Exits 1 on a failed check, 2 when it cannot run.
//   node studies/vascular/web-tests/vessel_tasks_driver.mjs STUDIES
import { fromScratch } from "../../../web-tests/annotating.mjs";
import { fileURLToPath } from "node:url";
import fs from "node:fs";
import path from "node:path";
import { ENGINE, SOFTWARE_3D } from "../../../web-tests/engine.mjs";
import { serve, atStage, ALGORITHMS, drawnStack, STACK_PX } from "./stand_in.mjs";
import { vesselModel } from "./drawn_models.mjs";
import { openFromDrive } from "../../../web-tests/drive_open.mjs";
import { frames, viewDrawn } from "../../../web-tests/page_frames.mjs";
import { idle } from "../../../web-tests/page_until.mjs";
import { record, scripted, animated } from "../../../web-tests/page_motions.mjs";
import { pw, launch, check } from "../../../web-tests/harness.mjs";
import { world } from "../../../web-tests/world.mjs";
import { parseModel } from "../../../web/models/model_file.js";
import { readHistory } from "../../../web/models/truth_actions.js";
import { COLUMNS } from "../web/model/gt_actions.js";

const here = path.dirname(fileURLToPath(import.meta.url)), repo = path.resolve(here, "..", "..", "..");
const [studies] = process.argv.slice(2);
// a curve point at (x, y)
const curve = (x, y) => ({ x, y, z: 0, r: 2 });
// the field the stack's own size at 1 µm a pixel; the walk opens on 4 × 4 areas, the first, the top-left 30 µm square,
// holding a junction for its card, and goes on in 2 × 2, every point inside the first, the top-left 60 µm square
const model = vesselModel({ size: [STACK_PX, STACK_PX], nodes: [
  // two junctions, the first the point whose handle is dragged; with the two the test makes, a tip dropped on a curve
  // point and a drawn vessel joined to one, four to judge: one found right, one split, one clicked on the view, and
  // one left
  [1, 18, 20], [2, 40, 40],
  // the tips of their other branches, the first dropped on another vessel's curve point
  [3, 30, 12], [4, 52, 14], [5, 14, 52], [6, 8, 30],
  // the ends of two doubts, one rejected with its card sliding and one with animations off
  [7, 42, 52], [8, 56, 54], [9, 48, 28], [10, 56, 34],
], edges: [
  // the tip to drop, and the vessel with the curve point it drops on, near it
  { id: 1, a: 1, b: 3 }, { id: 2, a: 2, b: 4, via: [curve(42, 20)] },
  // the vessel with the curve point, away from every other, a drawn vessel is joined to
  { id: 3, a: 2, b: 5, via: [curve(26, 48)] },
  { id: 4, a: 1, b: 6 },
  // a vessel between the junctions with three curve points, its segments long enough on screen to split
  { id: 5, a: 1, b: 2, via: [curve(23.5, 25), curve(29, 30), curve(34.5, 35)] },
  // the doubts, the first's curve point the low-confidence bend taken out of its line
  { id: 6, a: 7, b: 8, via: [curve(49, 48)], doubt: true, confidence: 0.3 }, { id: 7, a: 9, b: 10, doubt: true, confidence: 0.3 },
] });
const site = await serve(studies, model);

const browser = await launch(pw), w = world(browser, site.origin);
atStage(browser, "Develop");
// the z-step the owner set in Study Setup (req/setup/z-step), for stacks whose file records none
w.studyFolder("vascular").saysStudy({ spacing: { um: 1, by: "the owner" } });
let failed = false;
const device = w.device().signedInAs(w.tagger("vascular")).with({ ...SOFTWARE_3D, acceptDownloads: true }).withStudy("vascular", { groundTruth: { areas: 4 } });
let page;

// the 3D view's brightness, the whole stack in view from above: its mean over every pixel of red, green and blue
const brightness = async () => {
  await page.evaluate(() => { const v = window.shellForTests.viewer.three; Object.assign(v.S, { rot: v.facing(0, 0), dist: v.FIT_DIST, pivot: [0, 0, 0], clip: null }); });
  await viewDrawn(page);
  return brightnessNow();
};
const brightnessNow = () => page.evaluate(() => {
  const gl = document.querySelector("#v3-gl"), c = document.createElement("canvas"); c.width = gl.width; c.height = gl.height;
  const g = c.getContext("2d"); g.drawImage(gl, 0, 0);
  const d = g.getImageData(0, 0, c.width, c.height).data; let s = 0;
  for (let i = 0; i < d.length; i += 4) s += d[i] + d[i + 1] + d[i + 2];
  return s / (d.length / 4);
});
const tasks = () => page.evaluate(() => window.vascular.tasks());
const doc = () => page.evaluate(() => window.vascular.model().model);
const rows = () => page.evaluate(() => [...document.querySelectorAll("#gt-tasks > li:not([data-task=edits])")].map((li) => li.querySelector(".task-head .t, .task-head #gt-submit").textContent.trim()));
// the rows listed: walked by areas, the open area's alone, then Upload
const listed = () => page.evaluate(() => [...document.querySelectorAll("#gt-tasks > li:not([data-task=edits])")].filter((li) => li.getClientRects().length).map((li) => li.querySelector(".task-head .t, .task-head #gt-submit").textContent.trim()));
const [W, H] = [model.size_px[0] * model.um_per_px, model.size_px[1] * model.um_per_px];

try {
  await record(await device.context());
  page = await device.opens("vascular");
  // the numbers the page shows are the shipped metrics file's, which the lab writes
  const quality = JSON.parse(fs.readFileSync(path.join(repo, "studies", "vascular", "web", "algorithm_metrics.json"), "utf8"));
  const two = (x) => x.toFixed(2).replace(/^0/, "");
  await page.waitForFunction(() => !!$("#algorithm-note strong"));
  const algos = await page.evaluate(() => ({ lists: document.querySelectorAll("#left select#algorithm, dialog select").length, title: $("#algorithm-help").getAttribute("aria-label"),
    note: $("#algorithm-note").textContent, run: $("#run").disabled, own: !$("#processing-box [data-study-panel]"),
    nested: !!$("#algorithm-note").querySelector("ul > li > ul > li"), bold: $("#algorithm-note").lastElementChild?.querySelector("strong")?.textContent || "" }));
  check(!algos.lists, "the page lists no algorithms to choose from", algos.lists);
  check(algos.title === "How the analysis works" && algos.note.includes("touches no junction") && algos.nested,
    `How the analysis works gives the default algorithm's steps as a nested list: ${algos.title}`);
  const q0 = quality.versions[ALGORITHMS[0].key], said = `precision of ${q0.precision.toFixed(2)} and recall of ${q0.recall.toFixed(2)}`;
  check(algos.bold === `It shows ${said} ${quality.measured}`,
    `... and ends with its precision and recall in bold, and what they were measured on: ${algos.bold}`);
  check(algos.run && algos.own, "the runner is the shell's Run algorithm, off until a stack is open, the study adding nothing to it");

  await openFromDrive(page, { name: model.source, mimeType: "image/tiff", buffer: drawnStack(model) });
  await page.waitForFunction(() => !$("#run").disabled);
  await page.evaluate(() => { $("#notice").hidden = true; });
  const before = await page.evaluate(() => ({ model: !$("#vm-review").hidden, tasks: !$("#vm-tasks").hidden,
    alone: !!$("#alone-key")?.checkVisibility() }));
  check(!before.model && !before.tasks && !before.alone, `a stack opens with no model until Execute: ${JSON.stringify(before)}`);

  // what the box shows each time the busy veil lifts, and which of its controls took the keyboard
  await page.evaluate(() => {
    window.lifted = []; window.boxFocus = [];
    new MutationObserver(() => { if ($("#busy").hidden) window.lifted.push({ ok: !!$("#area-ok")?.checkVisibility(), card: !!$("#task-card .task-card") }); })
      .observe($("#busy"), { attributes: true, attributeFilter: ["hidden"] });
    addEventListener("focusin", (e) => { if (e.target.closest("#tasks-box")) window.boxFocus.push(e.target.textContent.trim()); });
  });
  await fromScratch(page, "#run");
  await page.waitForFunction(() => !$("#vm-review").hidden);
  const lifted = await page.evaluate(() => ({ last: window.lifted.at(-1), focus: window.boxFocus }));
  check(lifted.last?.card && !lifted.last.ok && !lifted.focus.length,
    `the run's model is in the tasks box as the busy veil lifts, so the keyboard falls on none of the empty model's controls (req/shell/dialogs/focus-kept): ${JSON.stringify(lifted)}`);
  const ran = await doc();
  check(ran.algorithm === ALGORITHMS[0].name && ran.asked?.algorithm === ALGORITHMS[0].key && ran.asked.z_step === 1 && ran.asked.source === model.source,
    `Run algorithm runs the study's default algorithm on the stack, with the spacing shown: ${JSON.stringify(ran.asked)}`);
  check(await page.evaluate(() => window.vascular.model().view === "overlay"), "the model opens over the stack");
  check(await page.evaluate(() => !!($("#run").compareDocumentPosition($("#tasks-box")) & Node.DOCUMENT_POSITION_FOLLOWING) && !$("#tasks-box").hidden && !$("#vm-tasks").hidden),
    "Analysis Tasks sits under the runner once a model is open");

  const view = () => page.evaluate(() => { const v = window.shellForTests.viewer.three; return { rot: v.S.rot.map((r) => [...r]), clip: v.S.clip && [...v.S.clip], held: !!v.S.held,
    mode: window.vascular.model().view, show: !$("#model").hidden, button: !!$("#vm-focus"),
    area: (() => { const b = $("#area-key"); return b?.checkVisibility() ? { label: b.textContent.trim(), on: b.getAttribute("aria-pressed") === "true", key: b.nextElementSibling?.textContent.trim() } : null; })(),
    analysis: window.shellForTests.page.get("analysis"), open: document.querySelector("#gt-tasks > li.now")?.dataset.task || null }; });
  // req/shell/ground-truth/tagging: Execute while annotating opens the walk on the first area, alone in view
  let t = await tasks(), v = await view();
  check(t.focused && t.area === 0 && !!v.clip && v.show && v.open === "a0" && v.mode === "overlay", `drawn, annotating opens the walk on the first area, alone in view: ${JSON.stringify({ focused: t.focused, clip: v.clip, show: v.show, open: v.open })}`);
  check(await page.evaluate(() => window.vascular.model().handles) === true, "the model's points have handles on the main view");

  // the tasks are the stack's areas, a row each, 4 × 4 at first, the choice of how many first in the box
  t = await tasks();
  const r0 = await rows(), all = t.grid * t.grid;
  check(t.grid === 4 && r0.length === all + 1 && r0.slice(0, all).every((x, k) => x === `Area ${k + 1}`) && /Update Common Model/.test(r0[all]),
    `a row per area, 4 × 4 at first, then Upload: ${r0.join(" | ")}`);
  const l0 = await listed();
  check(l0.length === 2 && l0[0] === "Area 1" && /Update Common Model/.test(l0[1]), `only the open area's row is listed, then Upload: ${l0.join(" | ")}`);
  check(await page.evaluate(() => $("#gt-bar").children.length === 16), "the bar has a part per area");
  check(await page.evaluate(() => !!($("#gt-areas").compareDocumentPosition($("#gt-bar")) & Node.DOCUMENT_POSITION_FOLLOWING)), "how many areas is the box's first row, the bar after it");
  check(await page.evaluate(() => !$("#m-draw") && !$("#m-lasso") && ![...document.querySelectorAll("button")].some((b) => /Draw a missed vessel|No missed vessels|Area done|Lines are right|Mark a damaged area/.test(b.textContent)) && !/Hold Ctrl/.test(document.body.textContent)),
    "no Draw a missed vessel, No missed vessels here, Area done, Mark a damaged area or Ctrl note on the page");
  v = await view();
  check(v.open === "a0", `the first area's row is open: ${v.open}`);
  check(!v.button && v.show && v.area?.label === "Area" && v.area.on && v.area.key === "4",
    `in an area no Back to image button: the shell's Area on 4 is in the keys legend, blue, and the Model menu stays (req/shell/analysis/area-key): ${JSON.stringify({ button: v.button, show: v.show, area: v.area })}`);
  check(v.rot[2][2] > 0.99 && !v.held && v.mode === "overlay" && !!v.clip, `the area shows alone, from straight above, the lines over the stack, free to turn: ${JSON.stringify({ z: v.rot[2][2], held: v.held, mode: v.mode, clip: v.clip })}`);
  const mini = () => page.evaluate(() => { const el = $("#minimap"), r = el?.getBoundingClientRect(), mm = getComputedStyle(document.documentElement).getPropertyValue("--mm-width");
    return el && { shown: el.checkVisibility(), cells: el.querySelectorAll(".mm-body button").length, now: [...el.querySelectorAll(".mm-body button")].findIndex((b) => b.classList.contains("now")),
      done: [...el.querySelectorAll(".mm-body button")].filter((b) => b.classList.contains("done")).length, width: Math.round(r.width),
      mm: parseFloat(mm), inTasks: !!el.closest("#gt-strip") }; });
  let mm = await mini();
  check(mm?.shown && mm.inTasks && mm.cells === 16 && mm.now === 0, `while tagging the areas show on the shell's minimap in the Analysis Tasks, the current one marked: ${JSON.stringify(mm)}`);
  // a click on the current area leaves it for no area at all, the whole stack in view, still annotating; another opens it
  // again (owner, 2026-12-08)
  const cell = (a) => page.click(`#minimap-areas button[data-area="${a}"]`);
  await cell(0); await frames(page);
  const none = { mm: await mini(), area: (await tasks()).area, clip: (await view()).clip, key: (await view()).area, annotating: await page.evaluate(() => document.documentElement.hasAttribute("data-annotating")) };
  check(none.mm.now === -1 && none.area == null && !none.clip && !none.key && none.annotating,
    `a click on the current area leaves it: no area marked or framed, no Area key, still annotating: ${JSON.stringify(none)}`);
  await cell(0); await frames(page);
  const again = { mm: await mini(), area: (await tasks()).area, clip: (await view()).clip };
  check(again.mm.now === 0 && again.area === 0 && !!again.clip, `another click opens it again, framed: ${JSON.stringify(again)}`);
  // under the areas, the stack flattened through every slice, in the colours the image box paints it
  const under = await page.evaluate(() => {
    const cv = $("#minimap-canvas"), v = window.shellForTests.viewer.three;
    if (!cv) return null;
    const [Z, Y, X] = v.meta.shape, vol = v.volume(), d = testCopy(cv).getImageData(0, 0, cv.width, cv.height).data;
    let worst = 0, lit = 0, n = 0;
    for (let cy = 0; cy < cv.height; cy += 7) for (let cx = 0; cx < cv.width; cx += 5) {
      let mv = -1, mz = 0;
      for (let y = Math.floor(cy * Y / cv.height); y < Math.max(Math.floor((cy + 1) * Y / cv.height), Math.floor(cy * Y / cv.height) + 1); y++)
        for (let x = Math.floor(cx * X / cv.width); x < Math.max(Math.floor((cx + 1) * X / cv.width), Math.floor(cx * X / cv.width) + 1); x++)
          for (let z = 0; z < Z; z++) { const val = vol[(z * Y + y) * X + x]; if (val > mv) { mv = val; mz = z; } }
      const want = v.lut2d(mv, mz / Math.max(Z - 1, 1)), o = 4 * (cy * cv.width + cx);
      n++; worst = Math.max(worst, ...want.map((w, k) => Math.abs(w - d[o + k])));
      if (d[o] + d[o + 1] + d[o + 2] > 60) lit++;
    }
    const img = cv.getBoundingClientRect(), areas = $("#minimap-areas").getBoundingClientRect();
    return { n, worst, lit, aspect: cv.width / cv.height, want: X / Y, covers: Math.abs(img.width - areas.width) < 2 && Math.abs(img.height - areas.height) < 2 };
  });
  check(under && under.n >= 100 && under.worst <= 2 && under.lit > 0 && Math.abs(under.aspect - under.want) < 0.05 && under.covers,
    `the map shows the stack under its areas, every slice flattened, in the image box's colours: ${JSON.stringify(under)}`);
  check(await page.evaluate(() => !!$("#gt-tasks li.now #task-card canvas") && $("#task-card .verdict").children.length >= 2), "the area's current item is pictured in the box, its verdicts under it");

  // how many areas is the person's to choose
  await page.selectOption("#gt-areas", "2");
  t = await tasks();
  check(t.grid === 2 && (await rows()).length === 5 && Math.abs(t.box.x1 - W / 2) < 0.01 && t.box.x0 === 0 && t.box.y0 === 0, `choosing 2 × 2 makes four areas, the first the top-left quarter: ${JSON.stringify(t.box)}`);
  mm = await mini();
  check(mm.cells === 4 && mm.now === 0, `the map shows the four areas, the first current: ${JSON.stringify(mm)}`);

  const mcv = () => page.evaluate(() => { const r = $("#mcv").getBoundingClientRect(); return [r.left, r.top, r.width, r.height]; });
  const [cx, cy, cw, ch] = await mcv();
  const rot0 = (await view()).rot;
  // dragging a handle from straight above moves its point across the picture, never in depth
  let m = await doc();
  // the points' places are those of the view's last draw: the one of the area just chosen
  await viewDrawn(page);
  const pts = await page.evaluate(() => window.vascular.model().points);
  // inside the current area, the top-left quarter, at least margin µm from its edges
  const inArea = (n, margin = 0) => n.x > margin && n.x < W / 2 - margin && n.y > margin && n.y < H / 2 - margin;
  const deg = (d) => { const g = new Map(); for (const e of d.edges) if (e.verdict !== "rejected") for (const id of [e.a, e.b]) g.set(id, (g.get(id) || 0) + 1); return g; };
  const node = m.nodes.find((n) => pts[n.id] && n.x > W * 0.1 && n.x < W * 0.4 && n.y > H * 0.1 && n.y < H * 0.4);
  const [px, py] = pts[node.id];
  await page.mouse.move(cx + px, cy + py); await page.mouse.down(); await page.mouse.move(cx + px + 25, cy + py + 15, { steps: 5 }); await page.mouse.up();
  m = await doc();
  const moved = m.nodes.find((n) => n.id === node.id);
  check(moved && (moved.x !== node.x || moved.y !== node.y) && moved.z === node.z, `a handle drags its point across the picture and keeps its depth: (${node.x.toFixed(1)}, ${node.y.toFixed(1)}, ${node.z}) → (${moved?.x.toFixed(1)}, ${moved?.y.toFixed(1)}, ${moved?.z})`);
  check(JSON.stringify((await view()).rot) === JSON.stringify(rot0), "... and the view stays as it was");

  // a vessel's tip dragged onto another vessel's point is attached there, a junction made
  {
    const d = await doc(), { points, at, kinds } = await page.evaluate(() => window.vascular.model());
    const degree = deg(d);
    const onScreen = (p) => p && p[0] > 20 && p[0] < cw - 20 && p[1] > 20 && p[1] < ch - 20;
    const near = (p, q) => Math.hypot(p.x - q.x, p.y - q.y);
    let pair = null;
    for (const e of d.edges) {
      if (e.verdict === "rejected" || pair) continue;
      for (const [tip, from] of [[e.a, e.b], [e.b, e.a]]) {
        if (degree.get(tip) !== 1 || !onScreen(points[tip]) || !inArea(at[tip], 10) || pair) continue;
        const own = [at[from], ...e.via];
        const to = Object.keys(at).find((k) => /^(vessel|accepted)-curve$/.test(kinds[k]) && onScreen(points[k]) && inArea(at[k], 10) && !own.some((p) => near(p, at[k]) < 1e-6)
          && near(at[k], at[tip]) > 8 && Math.hypot(points[k][0] - points[tip][0], points[k][1] - points[tip][1]) < 200);
        if (to) pair = [tip, +to];
      }
    }
    if (pair) {
      const [tip, to] = pair, [tx, ty] = points[tip], [qx, qy] = points[to];
      await page.mouse.move(cx + tx, cy + ty); await page.mouse.down(); await page.mouse.move(cx + qx, cy + qy, { steps: 8 }); await page.mouse.up();
      const after = await page.evaluate(() => window.vascular.model());
      check(!after.at[tip] && /-end$/.test(after.kinds[to] || ""), `a tip dropped on another vessel's point attaches there, the point now a junction: tip ${tip} → point ${to} (${after.kinds[to]})`);
      check((await tasks()).junctions.some((j) => j.key === `j${to}`), "... and the new junction is one of the area's to judge");
    } else check(false, "a vessel's tip in the area, near another vessel's point, to attach");
  }

  // the area turns in 3D
  await page.mouse.move(cx + 5, cy + ch - 5); await page.mouse.down(); await page.mouse.move(cx + 80, cy + ch - 60, { steps: 6 }); await page.mouse.up();
  check(JSON.stringify((await view()).rot) !== JSON.stringify(rot0), "a drag where no point is turns the area");
  const flat = async () => { await page.evaluate(() => { const v = window.shellForTests.viewer.three; v.S.rot = v.facing(0, 0); }); await viewDrawn(page); };

  // a right-click on the image where no line is offers to draw a missed vessel, from that spot
  {
    await flat();
    const { points } = await page.evaluate(() => window.vascular.model());
    const ps = Object.values(points).filter(Boolean), far = ([x, y]) => ps.every((p) => Math.hypot(p[0] - x, p[1] - y) > 30);
    const spots = [];
    // the area fills a square in the middle of the view
    const side = Math.min(cw, ch) * 0.8, x0 = (cw - side) / 2, y0 = (ch - side) / 2;
    for (let i = 1; i < 16; i++) for (let j = 1; j < 16; j++) { const s = [x0 + side * i / 16, y0 + side * j / 16]; if (far(s)) spots.push(s); }
    check(spots.length >= 10, `spots on the image away from every point: ${spots.length}`);
    const menuNow = () => page.evaluate(() => (document.querySelector("#point-menu").hidden ? [] : [...document.querySelectorAll("#point-menu .item")].map((b) => b.textContent)));
    let from = null, menu = [];
    for (const s of spots.slice(0, 12)) {
      await page.mouse.click(cx + s[0], cy + s[1], { button: "right" });
      menu = await menuNow();
      if (menu.includes("Draw a missed vessel")) { from = s; break; }
      await page.keyboard.press("Escape");
    }
    check(!!from, `a right-click on the image offers Draw a missed vessel: ${menu}`);
    if (from) {
      const before = (await doc()).edges.length;
      await page.click("#point-menu .item");
      const drawingNow = () => page.evaluate(() => !!$("#draw-note").textContent && !$("#draw-note").closest("[hidden]"));
      check(await drawingNow(), "... which starts drawing, its note in view");
      const to = spots.find((s) => Math.hypot(s[0] - from[0], s[1] - from[1]) > 60);
      await page.mouse.click(cx + to[0], cy + to[1]);
      await page.keyboard.press("Escape");
      const after = await doc();
      check(after.edges.length === before + 1 && !(await drawingNow()), `the right-clicked spot is the drawn vessel's first point, the next click its next: ${before} → ${after.edges.length} edges`);

      // drawn again, the line's end snaps onto a vessel's point under the pointer, as a dragged tip's target lights,
      // never onto the vessel just drawn; the click joins it there
      const seg = (p, a, b) => { const dx = b[0] - a[0], dy = b[1] - a[1], u = Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / (dx * dx + dy * dy)));
        return Math.hypot(a[0] + u * dx - p[0], a[1] + u * dy - p[1]); };
      let from2 = null;
      for (const s of spots.filter((s) => seg(s, from, to) > 30)) {
        await page.mouse.click(cx + s[0], cy + s[1], { button: "right" });
        if ((await menuNow()).includes("Draw a missed vessel")) { from2 = s; break; }
        await page.keyboard.press("Escape");
      }
      check(!!from2, "a second spot away from the drawn vessel to draw from");
      await page.click("#point-menu .item");
      const to2 = spots.find((s) => seg(s, from, to) > 30 && Math.hypot(s[0] - from2[0], s[1] - from2[1]) > 60);
      await page.mouse.click(cx + to2[0], cy + to2[1]);
      const { points, at, kinds } = await page.evaluate(() => window.vascular.model());
      const onScreen = (p) => p && p[0] > 20 && p[0] < cw - 20 && p[1] > 20 && p[1] < ch - 20;
      const alone = (k) => Object.entries(points).every(([j, q]) => j === k || !q || Math.hypot(q[0] - points[k][0], q[1] - points[k][1]) > 30);
      const target = Object.keys(at).find((k) => /^(vessel|accepted)-curve$/.test(kinds[k]) && onScreen(points[k]) && inArea(at[k], 10) && alone(k));
      check(!!target, "a vessel's point in the area to draw to");
      if (target) {
        const [qx, qy] = points[target];
        await page.mouse.move(cx + qx + 5, cy + qy + 4, { steps: 3 });
        const snap = await page.evaluate(() => window.vascular.model().drawing);
        check(snap?.onto?.node === +target && Math.hypot(snap.end[0] - qx, snap.end[1] - qy) < 0.5,
          `over a vessel's point, the line being drawn ends on it, not at the pointer: ${JSON.stringify(snap)} vs point ${target} at ${qx.toFixed(1)}, ${qy.toFixed(1)}`);
        // on a whole pixel of the page: Firefox tells a page its pointer's place in whole pixels
        const mid = [Math.round(cx + (from2[0] + to2[0]) / 2) - cx, Math.round(cy + (from2[1] + to2[1]) / 2) - cy];
        await page.mouse.move(cx + mid[0], cy + mid[1], { steps: 3 });
        const own = await page.evaluate(() => window.vascular.model().drawing);
        check(own && !own.onto && Math.hypot(own.end[0] - mid[0], own.end[1] - mid[1]) < 0.5,
          `over the segment just drawn, the line ends at the pointer: ${JSON.stringify(own)}`);
        const n0 = (await doc()).edges.length;
        await page.mouse.click(cx + qx + 5, cy + qy + 4);
        const joined = await page.evaluate(() => window.vascular.model());
        check(joined.model.edges.length === n0 + 1 && /-end$/.test(joined.kinds[target]) && !(await drawingNow()),
          `the click there joins the drawn vessel to that point and ends drawing: ${n0} → ${joined.model.edges.length} edges, point ${target} ${joined.kinds[target]}`);
      }
      await page.keyboard.press("Escape");
    }
  }

  // a curve point's menu takes it out of its line, the two lines into it one; a segment's middle is split there into
  // two tips set a little apart
  {
    await flat();
    const { points, kinds } = await page.evaluate(() => window.vascular.model());
    const onScreen = (p) => p && p[0] > 20 && p[0] < cw - 20 && p[1] > 20 && p[1] < ch - 20;
    const at0 = (await page.evaluate(() => window.vascular.model())).at;
    const menuNow = () => page.evaluate(() => (document.querySelector("#point-menu").hidden ? [] : [...document.querySelectorAll("#point-menu .item")].map((b) => b.textContent)));
    // req/vascular/model/correct: the options that fit what was clicked, a point's on a point and a line's on a line
    const menuState = () => page.evaluate(() => [...document.querySelectorAll("#point-menu .item")].map((b) => ({ label: b.textContent, off: b.disabled, why: b.dataset.help })));
    const bend = Object.keys(kinds).find((k) => kinds[k] === "doubt-curve" && onScreen(points[k]) && inArea(at0[k], 10));
    check(!!bend, "a low-confidence vessel's curve point in the area");
    if (bend) {
      const n0 = (await doc()).edges.length, segs0 = (await page.evaluate(() => window.vascular.model())).kinds;
      await page.mouse.click(cx + points[bend][0], cy + points[bend][1], { button: "right" });
      const menu = await menuNow(), k = menu.findIndex((x) => /^Remove this point/.test(x));
      const pointMenu = await menuState();
      check(k >= 0, `a curve point's menu offers to remove it from its line: ${menu}`);
      check(k >= 0 && !pointMenu[k].off && !pointMenu.some((x) => x.label === "Split this segment here"), `... and none of a line's options: ${JSON.stringify(pointMenu)}`);
      if (k >= 0) {
        await page.click(`#point-menu .item >> nth=${k}`);
        const after = await page.evaluate(() => window.vascular.model());
        check(!after.at[bend] && after.model.edges.length === n0 && Object.keys(after.kinds).length === Object.keys(segs0).length - 1,
          `... which takes it out, the line running on through its neighbours: ${n0} → ${after.model.edges.length} edges`);
      } else await page.keyboard.press("Escape");
    }
    const m1 = await page.evaluate(() => window.vascular.model()), d1 = await doc();
    // the middle of a segment between two curve points of one confident vessel, on screen and in the area
    let mid = null;
    for (const e of d1.edges) {
      if (mid || e.verdict != null || e.doubt || e.via.length < 3) continue;
      const ids = Object.keys(m1.at).filter((k) => e.via.some((p) => Math.hypot(p.x - m1.at[k].x, p.y - m1.at[k].y) < 1e-6 && p.z === m1.at[k].z));
      for (let i = 0; i + 1 < ids.length && !mid; i++) {
        const p = m1.points[ids[i]], q = m1.points[ids[i + 1]];
        if (onScreen(p) && onScreen(q) && inArea(m1.at[ids[i]], 10) && Math.hypot(p[0] - q[0], p[1] - q[1]) > 40) mid = [(p[0] + q[0]) / 2, (p[1] + q[1]) / 2];
      }
    }
    check(!!mid, "a segment in the area, long enough on screen to split");
    if (mid) {
      const n0 = d1.edges.length, tips0 = Object.values(m1.kinds).filter((k) => /-end$/.test(k)).length;
      await page.mouse.click(cx + mid[0], cy + mid[1], { button: "right" });
      const menu = await menuNow(), k = menu.indexOf("Split this segment here");
      check(k >= 0 && menu.includes("Delete this segment"), `a segment's menu offers Split this segment here beside Delete this segment: ${menu}`);
      const segMenu = await menuState();
      check(k >= 0 && !segMenu[k].off && !segMenu.some((x) => /^(Remove this point|Delete this point|Delete this tip)/.test(x.label)), `... and none of a point's options: ${JSON.stringify(segMenu)}`);
      if (k >= 0) {
        await page.click(`#point-menu .item >> nth=${k}`);
        const after = await page.evaluate(() => window.vascular.model()), fresh = Object.keys(after.at).filter((id) => !m1.at[id]);
        const gap = fresh.length === 2 && Math.hypot(after.points[fresh[0]][0] - after.points[fresh[1]][0], after.points[fresh[0]][1] - after.points[fresh[1]][1]);
        check(fresh.length === 2 && fresh.every((id) => /-end$/.test(after.kinds[id])) && after.model.edges.length === n0 + 1 && gap > 6,
          `... which cuts it into two tips, set apart on screen: ${n0} → ${after.model.edges.length} edges, new points ${fresh.map((id) => after.kinds[id])}, ${gap && gap.toFixed(1)} px apart`);
      } else await page.keyboard.press("Escape");
    }
  }

  // 1 shows the model alone while it is held, a Model tile of the keys legend under Panning saying so, its "1" in the corner
  const peekLabel = () => page.evaluate(() => {
    const b = $("#alone-key"), p = $("#v3-pan").getBoundingClientRect(), r = b?.getBoundingClientRect(), k = b?.nextElementSibling, kr = k?.getBoundingClientRect();
    return b && { text: b.textContent.trim(), shown: b.checkVisibility(), on: b.getAttribute("aria-pressed") === "true", rim: getComputedStyle(b.querySelector(".key-thumb")).borderTopColor,
      key: k?.textContent.trim(), keyShown: !!k?.checkVisibility(),
      under: r.top >= p.bottom, corner: !!kr && (() => { const i = b.querySelector(".key-thumb").getBoundingClientRect(); return kr.top <= i.top + 8 && kr.left > i.left + i.width / 2 && kr.left < i.right; })() };
  });
  const free = await peekLabel();
  check(free && free.text === "Model" && free.shown && !free.on && free.under && free.key === "1" && free.keyShown && free.corner,
    `in an area a Model tile shows under Panning, off, its "1" in its icon's top right corner: ${JSON.stringify(free)}`);
  await page.keyboard.down("1");
  const held = (await view()).mode, heldLabel = await peekLabel();
  await page.keyboard.up("1");
  check(held === "model" && (await view()).mode === "overlay", `holding 1 shows the model alone, letting go the lines over the stack again: ${held} → ${(await view()).mode}`);
  check(heldLabel.on && /^rgba?\(\s*\d{1,2},\s*\d+,\s*2\d\d(,\s*1)?\)$/.test(heldLabel.rim) && !(await peekLabel()).on,
    `the Model tile is rimmed blue while 1 is held, and off once it is let go: ${heldLabel.rim}`);
  await page.click("#alone-key");
  const clicked = (await view()).mode;
  await page.click("#alone-key");
  check(clicked === "model" && (await view()).mode === "overlay", `clicking the Model label shows the model alone, clicking it again the lines over the stack: ${clicked} → ${(await view()).mode}`);

  // the area's doubts first (req/vascular/truth/tasks), each rejected here, then its junctions, one at a time
  check((await tasks()).step === "doubts", `the area opens on its doubts: ${(await tasks()).step}`);
  // the next doubt's card slides in over the last; with the page's animations turned off
  // (req/shell/resources-dialog/animations) it comes in at once, nothing sliding
  {
    // the cards' slides as they begin and end (page_motions.mjs): the one leaving and the one coming in, each its own
    const reject = async () => {
      const since = await scripted(page);
      const was = await page.evaluate(() => { const k = window.vascular.tasks().key; document.querySelector("#task-card .verdict .no").click(); return k; });
      await idle(page);
      const slid = await page.evaluate((n) => window.scriptMotions.slice(n).length, since);
      const out = slid ? await animated(page, since, ".leaving", "transform") : { missing: true };
      const into = slid ? await animated(page, since, "#task-card > *", "transform") : { missing: true };
      await page.waitForFunction(() => !document.querySelector("#task-stage .leaving") && !$("#task-stage").getAnimations({ subtree: true }).length);
      return { moved: await page.evaluate((was) => window.vascular.tasks().key !== was, was), slid, out: !out.missing, in: !into.missing,
        leaving: await page.evaluate(() => document.querySelectorAll("#task-stage .leaving").length) };
    };
    const moving = await reject();
    await page.evaluate(() => $("#motion").click());
    const cut = await reject();
    await page.evaluate(() => $("#motion").click());
    check(moving.moved && moving.slid === 2 && moving.out && moving.in && cut.moved && cut.slid === 0 && cut.leaving === 0,
      `a doubt's card slides in over the last, and at once with animations off: ${JSON.stringify({ moving, cut })}`);
  }
  await page.evaluate(() => { for (let k = 0; k < 200 && window.vascular.tasks().step === "doubts"; k++) document.querySelector("#task-card .verdict .no").click(); });
  t = await tasks();
  const js = t.junctions;
  check(t.step === "junctions" && js.length > 2 && t.key === js.find((j) => !j.done).key, `the area's junctions come one at a time: ${js.length} here`);
  check(await page.evaluate(() => $("#area-ok").hidden), "the junctions step has no button of its own");
  const j1 = Number(t.key.slice(1));
  await page.click("#task-card .verdict .yes");
  m = await doc(); t = await tasks();
  check(!!m.checked_junctions?.includes(j1) && t.key !== "j" + j1, `Junction marks it found right and moves on: ${m.checked_junctions}`);
  const j2 = t.key, n2 = t.junctions.length;
  await page.click("#task-card .verdict .no");
  t = await tasks();
  check(!t.junctions.some((x) => x.key === j2) && t.junctions.length < n2, `They cross splits the junction: ${n2} → ${t.junctions.length} junctions here`);
  // a junction clicked on the view becomes the one to judge
  {
    await flat();
    const { points } = await page.evaluate(() => window.vascular.model()), now = (await tasks()).key;
    const other = (await tasks()).junctions.find((j) => !j.done && j.key !== now && points[j.key.slice(1)]);
    if (other) {
      const [x, y] = points[other.key.slice(1)];
      await page.mouse.click(cx + x, cy + y);
      check((await tasks()).key === other.key, `a junction clicked on the view is the one to judge: ${now} → ${(await tasks()).key} (wanted ${other.key})`);
    } else check(false, "a second junction of the area on screen to click");
  }

  // every junction judged, then the Missed step and each vessel's width, and Area done does the area
  // the rest by the cards' own buttons, clicked in the page one after another with no draw awaited between: the click
  // by hand is the one above
  await page.evaluate(() => { for (let k = 0; k < 200 && window.vascular.tasks().step === "junctions"; k++) document.querySelector("#task-card .verdict .yes").click(); });
  check((await tasks()).step === "missed" && (await tasks()).area === 0, "every junction judged, the look for what was missed comes, in the same area");
  await page.evaluate(() => $("#area-ok").click());
  check((await tasks()).step === "vessels", "Nothing else missing, one answer, opens the vessels");
  await page.evaluate(() => { for (let k = 0; k < 400 && window.vascular.tasks().key; k++) document.querySelector("#task-card .verdict .yes").click(); });
  check(!(await page.evaluate(() => $("#area-ok").disabled || $("#area-ok").hidden)), "Area done is on once every vessel there has an answer");
  await page.click("#area-ok");
  m = await doc(); t = await tasks();
  const nodeAt = new Map(m.nodes.map((n) => [n.id, n]));
  const mid = (e) => { const ps = [nodeAt.get(e.a), ...(e.via || []), nodeAt.get(e.b)]; return ps[ps.length >> 1]; };
  // (a vessel whose middle lies on the area's edge may fall either side, and a curve running past the field's edge is in
  // the area at that edge)
  const clear = (e) => { const p = mid(e); return Math.abs(p.x - W / 2) > 5 && Math.abs(p.y - H / 2) > 5; };
  const inQuarter = (p) => p.x < W / 2 && p.y < H / 2;
  const there = m.edges.filter((e) => !e.drawn && clear(e) && inQuarter(mid(e))), elsewhere = m.edges.filter((e) => !e.drawn && clear(e) && !inQuarter(mid(e)));
  check(there.length > 0 && there.every((e) => e.verdict != null) && there.some((e) => e.verdict === "accepted") && elsewhere.every((e) => e.verdict == null),
    `Area done accepts what stands in the area, its unanswered doubts too, a no given before kept, and nothing elsewhere: ${JSON.stringify({ there: there.length, open: there.filter((e) => e.verdict == null).map((e) => e.id), elsewhere: elsewhere.filter((e) => e.verdict != null).map((e) => e.id) })}`);
  check(m.reviewed_regions?.filter((g) => g.step === "area").length === 1 && t.area === 1, `... keeps the area done and moves to the next: ${JSON.stringify(m.reviewed_regions)} area ${t.area}`);
  const doneRows = () => page.evaluate(() => [...document.querySelectorAll("#gt-tasks > li.done")].map((li) => li.dataset.task));
  check((await doneRows()).join() === "a0", `the first area's row is done: ${await doneRows()}`);
  mm = await mini();
  check(mm.done === 1 && mm.now === 1, `the map shows the area done and the next current: ${JSON.stringify(mm)}`);
  check(await page.evaluate(() => { const b = $("#minimap-areas button.done"); if (!b) return false;
    // its colour laid on a clear pixel: how opaque it is, whatever the notation it is computed in
    const c = document.createElement("canvas").getContext("2d"); c.fillStyle = getComputedStyle(b).backgroundColor; c.fillRect(0, 0, 1, 1);
    const a = c.getImageData(0, 0, 1, 1).data[3]; return a > 0 && a < 0.8 * 255; }),
    "an area done is tinted, the stack still seen through it");
  check(await page.evaluate(() => { const ps = [...$("#gt-bar").children]; return ps.length === 4 && parseFloat(ps[0].style.getPropertyValue("--done")) === 1; }), "the bar's first part is full");

  // a finer choice keeps what was done over the areas it covers
  await page.selectOption("#gt-areas", "4");
  check((await doneRows()).join() === "a0,a1,a6,a7", `the top-left quarter done is four areas of 4 × 4: ${await doneRows()}`);
  await page.selectOption("#gt-areas", "2");

  // 4, the shell's (req/shell/analysis/area-key), its row clicked: the whole stack kept, the map still over it, edit mode
  // kept; a click again returns
  await page.click("#area-key");
  v = await view(); t = await tasks();
  check(!t.focused && !v.clip && !v.held && v.show && !v.area.on && v.analysis === "edit" && t.area === 1,
    `the Area row clicked shows the whole stack, its row grey, still in edit mode on the same area: ${JSON.stringify({ clip: v.clip, area: v.area, analysis: v.analysis, at: t.area })}`);
  check((await mini()).shown, "the map of the areas shows over the whole stack too");
  const gl = await page.evaluate(() => !!document.createElement("canvas").getContext("webgl2"));
  if (gl) {
    const done = await brightness();
    await page.keyboard.press("Control+z");
    const before = await brightness();
    await page.keyboard.press("Control+y");
    check(Math.abs(done - before) < 1e-6, `an area done stays in the stack: brightness ${before.toFixed(2)} → ${done.toFixed(2)}`);
  } else console.log(`not checked in this ${ENGINE}: the stack in the 3D view, which needs the WebGL2 it lacks`);
  check(await page.evaluate(() => !/Cut out/i.test($("#model").textContent)), "the Model menu offers no Cut out what is done");
  await page.click("#area-key");
  v = await view(); t = await tasks();
  check(t.focused && !!v.clip && v.area.on && v.analysis === "edit" && t.area === 1, "clicked again it returns to the area alone, its row blue", { area: v.area, at: t.area });

  t = await tasks();

  await page.click("#gt-submit");
  check(await page.evaluate(() => $("#gt-dlg").open && !$("#gt-export")), "Upload, the last task, opens its dialog, which has no export of its own");
  const open = await page.evaluate(() => $("#gt-dlg").textContent);
  check(/Areas: 3 of 4 left/.test(open), `its checklist says how many areas are left: ${open.replace(/\s+/g, " ").slice(0, 200)}`);
  await page.click("#gt-close");
  const [dl] = await Promise.all([page.waitForEvent("download"), page.click("#analysis-dl")]);
  const out = parseModel(fs.readFileSync(await dl.path(), "utf8"));
  const kinds = (await readHistory(out.history, { columns: COLUMNS })).map((a) => a.type);
  check(Object.keys(out).sort().join() === "history,image,links,nodes,study" && out.study === "vascular/4" && out.nodes.every((n) => n.length === 5 && n[4] > 0),
    `the export is the model alone, the graph of the vessels, each point with one width: ${Object.keys(out).sort()}`);
  check(["approve", "width", "checked"].every((t) => kinds.includes(t)) && !kinds.some((t) => /^(check-junction|unclear-junction|set-width|area-done|missed-checked|decide|move-node)$/.test(t)),
    `the vessels and junctions found right, the widths agreed and the area done are its history's: ${[...new Set(kinds)]}`);

  await page.keyboard.press("Control+z");
  check(!(await doc()).reviewed_regions.some((g) => g.step === "area") && !(await doneRows()).length, "Undo takes the area back");

  // a file from the three steps: an area whose lines, missed and junctions boxes all cover it is done
  await page.evaluate(() => { const m = window.vascular.model().model; window.vascular.base({ ...m, reviewed_regions: ["lines", "missed", "junctions"].map((step) => ({ x: [0, m.size_px[0] * m.um_per_px / 2], y: [0, m.size_px[1] * m.um_per_px / 2], z: [0, m.slices - 1], step })) }); });
  check((await doneRows()).join() === "a0", `an area its earlier lines, missed and junctions steps all cover is done: ${await doneRows()}`);
  await page.evaluate(() => { const m = window.vascular.model().model; window.vascular.base({ ...m, reviewed_regions: ["lines", "missed"].map((step) => ({ x: [0, m.size_px[0] * m.um_per_px / 2], y: [0, m.size_px[1] * m.um_per_px / 2], z: [0, m.slices - 1], step })) }); });
  check(!(await doneRows()).length, "... and one missing its junctions step is not");

} catch (e) {
  failed = true; console.error(e);
}
await browser.close(); site.close();
process.exit(failed ? 1 : 0);
