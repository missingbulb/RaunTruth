// Drives the vascular study's page (web/) in a Review stage in headless Chromium against a stand-in worker
// (stand_in.mjs) whose Execute answers with a model drawn here. Checks req/vascular/model/view: Image, Model and Overlay,
// with no side by side, colour by depth painting the model too, each vessel in the colour of its depth along it, and vessel widths; req/vascular/model/correct: Detected keeps
// only the signal near the model; req/vascular/model/cards: there is no item view, its cards gone
// outside a ground-truth stage and approves a low-confidence vessel from one; and the model's canvas leaves the 3D
// view with the study. Exits 1 on a failed check, 2 when it cannot run.
//   node studies/vascular/web-tests/model_page_driver.mjs STUDIES
import { fromScratch } from "../../../web-tests/annotating.mjs";
import fs from "node:fs";
import { ENGINE, SOFTWARE_3D } from "../../../web-tests/engine.mjs";
import { serve, atStage, drawnStack, STACK_PX } from "./stand_in.mjs";
import { openFromDrive } from "../../../web-tests/drive_open.mjs";
import { frames, viewDrawn } from "../../../web-tests/page_frames.mjs";
import { pw, launch, check } from "../../../web-tests/harness.mjs";
import { world } from "../../../web-tests/world.mjs";
import { vesselModel } from "./drawn_models.mjs";

const [studies] = process.argv.slice(2);
// two sub-networks for the Summary's map, table and CSVs, one in each half of the field so the lasso over the left half
// leaves the junction out, in the stack's own pixels
const model = vesselModel({ size: [STACK_PX, STACK_PX], slices: 4,
  nodes: [
    // the right half's sub-network: a junction, the three vessels meeting there, for a junction to count over the whole
    // field and none inside the lasso
    [1, 90, 60], [2, 90, 15], [3, 90, 105], [4, 110, 60],
    // the left half's: one vessel climbing from the first slice to the last, through enough points that its second and
    // its last but one lie three slices apart, for colour by depth to change along it
    [5, 25, 10, 0], [6, 25, 110, 3],
  ],
  edges: [
    { id: 1, a: 1, b: 2 }, { id: 2, a: 1, b: 3 }, { id: 3, a: 1, b: 4 },
    { id: 4, a: 5, b: 6, via: [{ x: 25, y: 25, z: 0, r: 2 }, { x: 25, y: 60, z: 1.5, r: 2 }, { x: 25, y: 95, z: 3, r: 2 }] },
  ] });
// what a published study shows of the model is driven in a Review study
const site = await serve(studies, model), origin = site.origin;

const browser = await launch(pw), w = world(browser, site.origin);
atStage(browser, "Review");
let failed = false;
const device = w.device().signedInAs(w.tagger("vascular")).with({ ...SOFTWARE_3D, acceptDownloads: true });
let page;

// the 3D view's brightness now, its mean over every pixel of red, green and blue
const brightness = async () => { await viewDrawn(page); return brightnessNow(); };
const brightnessNow = () => page.evaluate(() => {
  const gl = document.querySelector("#v3-gl"), c = document.createElement("canvas"); c.width = gl.width; c.height = gl.height;
  const g = c.getContext("2d"); g.drawImage(gl, 0, 0);
  const d = g.getImageData(0, 0, c.width, c.height).data; let s = 0;
  for (let i = 0; i < d.length; i += 4) s += d[i] + d[i + 1] + d[i + 2];
  return s / (d.length / 4);
});
const facts = () => page.textContent("#model-facts");
// the model's own canvas now: how many pixels are lit, how many of those are coloured rather than grey, and how many
// are thick, lit all round: the body of a tube, which a line a pixel or so wide has none of but where lines cross,
// however the engine smooths the line's edge
const drawn = async () => { await frames(page); return drawnNow(); };
const drawnNow = () => page.evaluate(() => {
  const { width: W, height: H } = document.querySelector("#mcv"), d = testCopy(document.querySelector("#mcv")).getImageData(0, 0, W, H).data;
  const on = new Uint8Array(W * H);
  let lit = 0, coloured = 0, thick = 0;
  for (let i = 0; i < d.length; i += 4) {
    if (d[i + 3] < 128 || d[i] + d[i + 1] + d[i + 2] < 60) continue;
    on[i / 4] = 1;
    lit++; if (Math.max(d[i], d[i + 1], d[i + 2]) - Math.min(d[i], d[i + 1], d[i + 2]) > 60) coloured++;
  }
  for (let y = 1; y < H - 1; y++) for (let x = 1; x < W - 1; x++) {
    let around = 0;
    for (let b = -1; b <= 1; b++) for (let a = -1; a <= 1; a++) around += on[(y + b) * W + x + a];
    if (around === 9) thick++;
  }
  return { lit, coloured, thick };
});

try {
  page = await device.opens("vascular");
  await openFromDrive(page, { name: model.source, mimeType: "image/tiff", buffer: drawnStack(model) });
  await page.waitForFunction(() => !$("#run").disabled);
  await page.evaluate(() => { $("#notice").hidden = true; });
  check(await page.evaluate(() => $("#v3-stage #mcv") === null && $("#vm-review").hidden), "a stack opens with no model");
  // req/vascular/model/run: the Processing box runs the algorithm on the image open; no model file is loaded
  check(await page.evaluate(() => !$("#model-load") && !$("#model-file") && !/model file/i.test($("#processing-box").textContent + $("#model-facts").textContent)),
    "the Processing box offers no model file to load, only Run algorithm");
  await fromScratch(page, "#run");
  await page.waitForFunction(() => !$("#vm-review").hidden);
  check(/vessel edges/.test(await facts()), `Execute opens the model it draws: ${(await facts()).slice(0, 80)}`);
  // req/vascular/summary/metrics and req/vascular/summary/mask: the eight numbers, over the whole field and then inside a lassoed mask
  check(await page.evaluate(() => !!window.vascular.summary().summary), "the run's summary is made");
  const sum = () => page.evaluate(() => ({ s: window.vascular.summary().summary, text: $("#vm-summary").textContent }));
  const whole = await sum();
  const NAMES = ["Vascular volume fraction", "Vessel length density", "Junction density", "Branch density", "Mean branch length",
    "Vessel diameter", "Vessel tortuosity", "Nearest-vessel distance"];
  check(NAMES.every((n) => whole.text.includes(n)) && whole.s.junctions > 0 && whole.s.volumeFraction > 0 && whole.s.nearest.n > 0,
    `Summary gives the eight numbers over the whole field: ${whole.s.junctions} junctions, ${(100 * whole.s.volumeFraction).toFixed(2)}% vessel`);
  // req/vascular/summary/levels: each sub-network on the map and in the table; pointing at one draws its longest path
  const levels = await page.evaluate(() => ({ n: window.vascular.summary().networks.components.length,
    groups: document.querySelectorAll("#vm-net-map g[data-c]").length, rows: document.querySelectorAll("#vm-net-table tr[data-c]").length,
    heat: document.querySelectorAll("#vm-summary .vm-heat rect").length }));
  check(levels.n > 1 && levels.groups === levels.n && levels.rows === levels.n && levels.heat > 0,
    `Summary maps and tables every sub-network: ${levels.n} sub-networks, ${levels.groups} on the map, ${levels.rows} rows, ${levels.heat} squares`);
  // req/vascular/summary/levels: sub-networks carry no number, the table opening longest first, each named apart by its
  // smallest point id (owner, 2026-12-11)
  const named = await page.evaluate(() => {
    const C = window.vascular.summary().networks.components, rows = [...document.querySelectorAll("#vm-net-table tr[data-c]")];
    return { head: [...document.querySelectorAll("#vm-net-table th")].map((h) => h.textContent), first: rows[0].dataset.c, longest: C[0].id,
      hash: /#\d/.test([...document.querySelectorAll("#vm-net-table td, #vm-summary .vm-legend, #vm-summary .vm-share")].map((e) => e.textContent).join(" ")
        + [...document.querySelectorAll("#vm-summary [data-help]")].map((e) => e.dataset.help).join(" ")),
      swatch: !!rows[0].querySelector("td i.c1"), distinct: new Set(rows.map((r) => r.dataset.c)).size === rows.length };
  });
  check(!named.head.includes("#") && named.head[0].startsWith("Length") && named.first === named.longest && named.swatch && named.distinct && !named.hash,
    `the sub-networks carry no number, the longest first with its colour: ${JSON.stringify(named)}`);
  const first = named.first;
  const tableTop = () => page.evaluate(() => Math.round($("#vm-net-table").getBoundingClientRect().top + $("#vm-summary").closest(".box, section, div").scrollTop));
  const top0 = await tableTop();
  await page.dispatchEvent(`#vm-net-table tr[data-c="${first}"]`, "pointerover");
  // what pointing says is a tooltip, so nothing under the map moves (owner, 2026-12-08)
  check(await tableTop() === top0 && await page.evaluate((c) => !!$(`#vm-net-map g[data-c="${c}"]`).dataset.help, first),
    `pointing at a sub-network moves nothing under the map, its figures its tooltip on the map: ${top0} → ${await tableTop()}`);
  check(await page.evaluate(() => $("#vm-net-map .route").getAttribute("d").length > 10 && $("#vm-net-map").classList.contains("focus")),
    "pointing at a sub-network's row brings it forward on the map, its longest shortest path drawn");
  const [nets] = await Promise.all([page.waitForEvent("download"), page.click('#vm-summary [data-dl="networks"]')]);
  const netCsv = fs.readFileSync(await nets.path(), "utf8").trim().split("\n");
  check(nets.suggestedFilename().endsWith("_subnetworks.csv") && netCsv[0].startsWith("subnetwork,length_um") && netCsv.length === levels.n + 1,
    `Sub-networks CSV saves a row per sub-network: ${nets.suggestedFilename()}, ${netCsv.length - 1} rows`);
  const [brs] = await Promise.all([page.waitForEvent("download"), page.click('#vm-summary [data-dl="branches"]')]);
  const named1 = new Set(netCsv.slice(1).map((r) => r.split(",")[0])), brCsv = fs.readFileSync(await brs.path(), "utf8").trim().split("\n").slice(1);
  check(named1.has(first) && named1.size === levels.n && brCsv.every((r) => named1.has(r.split(",")[0])),
    `the CSVs name a sub-network by its smallest point id, each branch's joining a sub-network's: ${brCsv.length} branches over ${named1.size}`);
  await page.click("#mask-add");
  check(await page.evaluate(() => $("#v3-stage").classList.contains("lassoing") && !$("#image-hint").hidden && $("#image-hint-text").textContent === "Drag around the area to count" && !$("#image-hint-esc").hidden),
    "Add mask arms the shell's lasso on the stack from straight above, the hint line saying so, with Esc's button");
  // req/shell/image/screen-layers: the hint line's Esc button gives the lasso up, as the key does; armed again after
  await page.click("#image-hint-esc");
  check(await page.evaluate(() => !$("#v3-stage").classList.contains("lassoing") && $("#image-hint").hidden), "the hint line's Esc button gives the lasso up");
  await page.click("#mask-add");
  // the left half of the field, lassoed by dragging on the view
  const corners = await page.evaluate(() => {
    const T = window.shellForTests.viewer.three, r = T.stage.getBoundingClientRect(), { W: w, H: h } = window.shellForTests.page.get("image");
    const at = (x, y) => { const p = T.toScreen(x, y); return [r.left + p[0], r.top + p[1]]; };
    return [at(1, 1), at(w / 2, 1), at(w / 2, h - 1), at(1, h - 1), at(1, 2)];
  });
  await page.mouse.move(...corners[0]); await page.mouse.down();
  for (let c = 1; c < corners.length; c++) for (let k = 1; k <= 10; k++) {
    const [x0, y0] = corners[c - 1], [x1, y1] = corners[c];
    await page.mouse.move(x0 + ((x1 - x0) * k) / 10, y0 + ((y1 - y0) * k) / 10);
  }
  await page.mouse.up();
  check(await page.evaluate((t) => window.vascular.summary().summary?.tissueMm3 < t * 0.6, whole.s.tissueMm3), "the lasso's mask counts less tissue");
  const half = await sum();
  check(Math.abs(half.s.tissueMm3 / whole.s.tissueMm3 - 0.5) < 0.05 && half.s.junctions < whole.s.junctions && /inside the mask/.test(half.text) && !(await page.evaluate(() => $("#mask-clear").hidden)),
    `the summary counts only inside the mask: tissue ×${(half.s.tissueMm3 / whole.s.tissueMm3).toFixed(2)}, ${whole.s.junctions} → ${half.s.junctions} junctions`);
  // the border drawn where the lasso went: its corners where the drag turned them
  const border = await page.evaluate(() => { const r = $("#v3-stage").getBoundingClientRect(), b = $("#mask-3d .mask-marks path.edge:not(.under)")?.getBBox();
    return b && [r.left + b.x, r.top + b.y, r.left + b.x + b.width, r.top + b.y + b.height]; });
  check(!!border && [border[0] - corners[0][0], border[1] - corners[0][1], border[2] - corners[2][0], border[3] - corners[2][1]].every((d) => Math.abs(d) < 3),
    `the mask's border shows over the view where it was lassoed: ${JSON.stringify(border)} for ${JSON.stringify([corners[0], corners[2]])}`);
  // req/shell/summary/download: the numbers inside the mask, saved through the shell's Download Summary
  const [dl] = await Promise.all([page.waitForEvent("download"), page.click("#summary-dl")]);
  const csv = fs.readFileSync(await dl.path(), "utf8").trim().split("\n").map((r) => r.split(","));
  const row = (name) => csv.find((r) => r[3] === name);
  const jn = row("Junctions"), nearest = row("Nearest-vessel distance");
  check(dl.suggestedFilename() === model.source.replace(/\.tiff?$/, "") + "_summary.csv" && csv.length === 29 && csv[1][2] === "a mask of 1 area"
    && +jn?.[5] === half.s.junctions && +nearest?.[6] === half.s.nearest.n && nearest?.[5] === "",
    `Download Summary saves the twenty-eight rows inside the mask: ${dl.suggestedFilename()}, ${csv.length - 1} rows, junctions ${jn?.[5]}, nearest n ${nearest?.[6]}`);
  await page.click("#mask-clear");
  await page.waitForFunction((t) => window.vascular.summary().summary?.tissueMm3 === t, whole.s.tissueMm3);
  check(true, "Clear mask counts the whole field again");
  // req/vascular/model/view, req/shell/image/toolbar: the views are the keys legend's, with no Show menu; Vessel widths
  // and Everything, Detected, Missed in the shell's Model menu, as the study declares them; no menu of the study's own
  // (outside a ground-truth stage the tasks' Back to image button is not shown)
  const menu = await page.evaluate(() => ({ show: !!$("#show"), model: $("#model summary").textContent.trim(),
    inModel: ["#m-widths", "#review-mode", "#reach"].filter((s) => !$(s)?.closest("#model .pop")),
    hider: !!$("#m-candidates"),  // word-ban waived: the id of the option that hid them, asserted gone
    loose: [...document.querySelectorAll(".toolbar [data-study-panel]")].filter((e) => !e.hidden).map((e) => e.id || e.tagName) }));
  check(!menu.show && menu.model === "Model" && !menu.inModel.length && !menu.loose.length,
    `no Show menu; Model holds Vessel widths and Everything, Detected, Missed: ${JSON.stringify(menu)}`);
  check(!menu.hider, "the low-confidence vessels always show: no option hides them");
  // a control in the menu, reached as a person reaches it: the menu opened first
  const inMenu = async (sel) => {
    const id = await page.evaluate((s) => $(s.split(" ")[0]).closest("details.menu").id, sel);
    await page.evaluate((id) => { for (const m of document.querySelectorAll(".toolbar details.menu[open]")) if (m.id !== id) m.open = false; }, id);
    if (!(await page.evaluate((id) => $("#" + id).open, id))) await page.click(`#${id} summary`);
    return sel;
  };
  const shown = () => page.evaluate(() => ({ pressed: window.vascular.model().view, over: !!$("#v3-stage #mcv") }));
  check(JSON.stringify(await shown()) === JSON.stringify({ pressed: "overlay", over: true }), "the model opens over the stack");
  await page.click("#markings-key");
  check((await drawn()).lit === 0 && (await shown()).pressed === "image", "Markings off shows the stack alone");
  await page.click("#markings-key");
  await page.click("#alone-key");
  const alone = await drawn();
  check(alone.lit > 500, `Model shows the model alone, over the whole view: ${alone.lit} lit pixels`);
  // CD31's Colour by depth, its tick in the image box (req/shell/viewer-3d), paints the model as it paints the stack
  if (await page.evaluate(() => $("#image-box").classList.contains("folded"))) { await page.click("#image-box"); check(await page.evaluate(() => !$("#image-box").classList.contains("folded")), "a click on the folded Image box opens it"); }
  const depth = await page.isChecked("#depth-0");
  await page.setChecked("#depth-0", !depth);
  const flip = await drawn(), [byDepth, plain] = depth ? [alone, flip] : [flip, alone];
  check(byDepth.coloured > plain.coloured * 4 + 100, `Colour by depth paints the model in depth colours: ${plain.coloured} → ${byDepth.coloured} coloured pixels`);
  check(await page.evaluate(() => !!window.shellForTests.viewer.three.depthPalette()) === !depth, "and the stack too");
  // coloured by depth, a vessel changes colour along itself as its depth does, as the stack's signal would: the vessel
  // climbing furthest through the slices, near its two ends, in two colours
  {
    await page.setChecked("#depth-0", true); await frames(page);
    const along = await page.evaluate(() => {
      const m = window.vascular.model(), at = m.at, pts = m.points, cv = document.querySelector("#mcv"), k = cv.width / cv.clientWidth;
      // each vessel as its points on screen, end to end
      const chains = m.model.edges.filter((e) => e.verdict !== "rejected").map((e) => [e.a, ...e.via.map((v) => v.id), e.b])
        .filter((c) => c.length >= 5 && c.every((id) => pts[id]));
      const dz = (c) => Math.abs(at[c[1]].z - at[c.at(-2)].z), chain = chains.sort((p, q) => dz(q) - dz(p))[0];
      const d = testCopy(cv).getImageData(0, 0, cv.width, cv.height).data;
      // the mean colour, as shares of its brightness, of the coloured pixels round one of its points
      const near = (id) => {
        const x = pts[id][0] * k, y = pts[id][1] * k, sum = [0, 0, 0];
        for (let j = Math.round(y - 3 * k); j <= y + 3 * k; j++) for (let i = Math.round(x - 3 * k); i <= x + 3 * k; i++) {
          const o = 4 * (j * cv.width + i), c = [d[o], d[o + 1], d[o + 2]];
          if (d[o + 3] < 128 || Math.max(...c) - Math.min(...c) < 60) continue;
          const t = c[0] + c[1] + c[2]; c.forEach((v, n) => { sum[n] += v / t; });
        }
        const t = sum[0] + sum[1] + sum[2]; return t ? sum.map((v) => +(v / t).toFixed(3)) : null;
      };
      const [p, q] = [chain[1], chain.at(-2)];
      return { dz: dz(chain), ends: [near(p), near(q)] };
    });
    const [p, q] = along.ends, apart = p && q ? Math.max(...p.map((v, n) => Math.abs(v - q[n]))) : 0;
    check(along.dz >= 3 && apart > 0.08, `a vessel climbing through the slices changes colour along itself: ${JSON.stringify(along)}`);
  }
  await page.setChecked("#depth-0", depth);
  await page.uncheck(await inMenu("#m-widths"));
  const thin = await drawn();
  check(thin.thick < alone.thick * 0.2, `Vessel widths off draws the vessels as lines: ${alone.thick} → ${thin.thick} thick pixels`);
  await page.check(await inMenu("#m-widths"));
  await page.click("#alone-key");
  check((await shown()).pressed === "overlay", "Model clicked again shows the model over the stack");

  // what the 3D view draws needs WebGL2, which a headless browser may lack
  if (await page.evaluate(() => !!document.createElement("canvas").getContext("webgl2"))) {
    const all = await brightness();
    await page.click(await inMenu('#review-mode [data-v="detected"]'));
    // the study applies the mask in a task of its own after the click: drawn again until it shows, 60 draws at most
    let detected = await brightness();
    for (let n = 0; n < 60 && detected >= all * 0.8; n++) detected = await brightness();
    check(detected < all * 0.8, `Detected keeps only the signal near the model's vessels: ${all.toFixed(2)} → ${detected.toFixed(2)}`);
    await page.click(await inMenu('#review-mode [data-v="all"]'));
  } else console.log(`not checked in this ${ENGINE}: what Detected leaves in the 3D view, which needs the WebGL2 it lacks`);

  check(await page.isHidden("#tasks-box") && await page.isHidden("#gt-submit") && await page.isHidden("#m-draw") && !(await page.$("#m-lasso")),
    "outside a ground-truth stage there are no tasks, no Submit and no Draw a missed vessel, a ground-truth task; no damaged area is marked on the model, which Data Management does");
  // req/shell/image/toolbar: how the model shows is the toolbar's left, and the left bar holds none of it
  const where = await page.evaluate(() => ["#m-widths", "#review-mode", "#reach"].map((s) => !!$(s)?.closest(".toolbar") && !$(s).closest("#left")));
  check(where.every(Boolean), `what the model shows and how sit at the toolbar's left: ${where}`);
  // the study's options and the viewer's tools together never push one out of the toolbar (a menu's popup hangs below it)
  const out = await page.evaluate(() => { const t = $("#view .toolbar").getBoundingClientRect();
    return [...$("#view .toolbar").querySelectorAll("button, label, input")].filter((e) => e.offsetParent !== null && !e.closest(".pop"))
      .filter((e) => { const r = e.getBoundingClientRect(); return r.right > t.right + 0.5 || r.bottom > t.bottom + 0.5 || r.left < t.left - 0.5; })
      .map((e) => e.id || e.textContent.trim()); });
  check(!out.length, `every toolbar control is inside the toolbar: ${out}`);
  check(await page.evaluate(() => !$("#switch") && !$("#items-view")), "there is no item view and no switch to one");
  check(await page.evaluate(() => !document.querySelector("#m-undo, #m-redo, #m-reset") && !/Discard edits/.test($("#processing-box").textContent)), "the model has no Undo, Redo or Discard edits of its own: the shell's log undoes its edits");

  // the switcher lists the studies once it has read them
  await page.waitForFunction(() => [...document.querySelectorAll("#study-list a")].some((x) => x.textContent.includes("Image Viewer")));
  await page.evaluate(() => { const a = [...document.querySelectorAll("#study-list a")].find((x) => x.textContent.includes("Image Viewer")); a.click(); });
  await page.waitForFunction(() => $("#title").textContent === "Image Viewer");
  check(await page.evaluate(() => !document.querySelector("#mcv")), "the model's canvas leaves the 3D view with the study");
} catch (e) {
  failed = true; console.error(e);
}
await browser.close(); site.close();
process.exit(failed ? 1 : 0);
