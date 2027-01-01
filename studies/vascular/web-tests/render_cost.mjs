// The vascular study's render-cost scenarios (req/checks/render-cost), for web-tests/render_cost_driver.mjs and
// web-tests/model_edit_bench.mjs: its page run on a stack whose field is four by four of a drawn stack's, that stack's
// vessels on its first tile, or on `times` tiles, annotating; and what a tagger does there, in the 3D view and in 2D,
// each scenario in the first area, which is the first tile, so the page does the same at every size.
import { fromScratch } from "../../../web-tests/annotating.mjs";
import { SOFTWARE_3D } from "../../../web-tests/engine.mjs";
import { openFromDrive } from "../../../web-tests/drive_open.mjs";
import { studyAnswersApart } from "../../../web-tests/page_frames.mjs";
import { atRest } from "../../../web-tests/page_motions.mjs";
import { panel } from "../../../web-tests/page_panel.mjs";
import { idle } from "../../../web-tests/page_until.mjs";
import { world } from "../../../web-tests/world.mjs";
import { idleAndLeak, centreOf, drag, presses, tap, REST, truthActionsOf } from "../../../web-tests/instruments/page_counts.mjs";
import { serve, atStage, drawnStack } from "./stand_in.mjs";
import { modelNow, tasksNow } from "./on_page.mjs";
import { nodesOf } from "../web/model/model.js";
import { network } from "./drawn_models.mjs";

export const id = "vascular";
const actions = await truthActionsOf(id);
// a stack's worth of vessels, as the extraction draws on one of the owner's stacks
const stack = network();
const TILES = 4;
export const items = (times) => stack.edges.length * times;

// the stack's vessels on `times` tiles of a field four by four of its own, each tile's ids counted on past the one before;
// its positions and the tiles' offsets on a grid of 1/64 µm, so every sum stays exact and each tile's copy of a vessel is
// as long as the first's to the last bit, and the copies tie
const GRID = 64, onGrid = (v) => Math.round(v * GRID) / GRID;
export function docOf(times) {
  const [W, H] = stack.size_px.map((p) => Math.floor(p * stack.um_per_px * GRID) / GRID);
  const top = (xs) => Math.max(...xs);
  const [N, E, V] = [top(stack.nodes.map((n) => n.id)), top(stack.edges.map((e) => e.id)), top(stack.edges.map((e) => e.vessel))];
  const nodes = [], edges = [];
  for (let t = 0; t < times; t++) {
    const [dx, dy] = [(t % TILES) * W, Math.floor(t / TILES) * H];
    for (const n of stack.nodes) nodes.push({ ...n, id: n.id + N * t, x: onGrid(n.x) + dx, y: onGrid(n.y) + dy });
    for (const e of stack.edges) edges.push({ ...e, id: e.id + E * t, a: e.a + N * t, b: e.b + N * t, vessel: e.vessel + V * t,
      via: e.via.map((p) => ({ ...p, x: onGrid(p.x) + dx, y: onGrid(p.y) + dy })) });
  }
  return { ...stack, size_px: stack.size_px.map((p) => p * TILES), nodes, edges };
}

// the second vessel declined, for undecide to take back
export const sized = (times) => {
  const model = actions.load(docOf(times));
  return { model: actions.run(model, { type: "decline", segments: [model.segments[1].id] }) };
};

// one action of each type the study's run takes, on the first tile's first vessel and point
export const actionsOf = (model) => {
  const s = model.segments[0], n = s.a, at = nodesOf(model).get(n);
  return [
    { type: "review", segment: s.id, verdict: "rejected" },
    { type: "decline", segments: [s.id] },
    { type: "undecide", segments: [model.segments[1].id] },
    { type: "approve", id: n },
    { type: "move", node: n, x: at.x / model.um_per_px + 3, y: at.y / model.um_per_px, z: at.z },
    { type: "delete-segment", segments: [s.id] },
  ];
};

export async function open(browser, times, [studies]) {
  const model = docOf(times), site = await serve(studies, model);
  const w = world(browser, site.origin);
  atStage(browser, "Develop");
  w.studyFolder(id).saysStudy({ spacing: { um: 1, by: "the owner" } });
  const device = w.device().signedInAs(w.tagger(id)).with(SOFTWARE_3D).countsDrawing().withStudy(id, { groundTruth: { areas: 4 } });
  await (await device.context()).addInitScript(studyAnswersApart);
  const page = await device.opens(id);
  await openFromDrive(page, { name: model.source, mimeType: "image/tiff", buffer: drawnStack(model) });
  await page.waitForFunction(() => !$("#run").disabled);
  await fromScratch(page, "#run");
  await idle(page);
  const [{ model: drawn }, tasks] = [await modelNow(page), await tasksNow(page)];
  if (drawn?.edges.length !== items(times) || tasks.area !== 0) throw new Error(`not on the first area of the model answered: ${JSON.stringify({ edges: drawn?.edges.length, tasks })}`);
  await page.evaluate(() => { $("#notice").hidden = true; });
  await idle(page);
  // the view the walk opened on, where every scenario starts
  await page.evaluate(() => { const S = window.shellForTests.viewer.three.S; window.__home = { rot: S.rot.map((r) => [...r]), dist: S.dist, pivot: [...S.pivot], clip: S.clip && [...S.clip] }; });
  return { page, close: site.close };
}

export const regions = { layer: "#overlay", tasks: "#tasks-box", summary: "#summary-box", menu: "#point-menu", minimap: "#minimap" };

const undo = (page, n = 1) => presses(page, "Control+z", n);
// the 3D view as the walk opened it on the first area, its first item the one asked
const home = async (page) => {
  if ((await tasksNow(page)).area !== 0) await tap(page, await centreOf(page, '#minimap-areas button[data-area="0"]'));
  await page.evaluate(() => { const v = window.shellForTests.viewer.three, h = window.__home;
    Object.assign(v.S, { rot: h.rot.map((r) => [...r]), dist: h.dist, pivot: [...h.pivot], clip: h.clip && [...h.clip] }); v.redraw(); });
  await idle(page);
};
const dim = async (page, d) => {
  if (await page.evaluate((d) => (d === "2d") !== !!window.shellForTests.page.get("flat"), d)) await page.click("#swap-key");
  await page.mouse.move(...REST);
  await idle(page);
};
const in2d = async (page) => { await home(page); await dim(page, "2d"); };
const back = async (page) => { await dim(page, "3d"); await idle(page); };
// where on the screen a point of the first vessel shows in the view's last draw, on whichever view shows
const first = async (page) => { const { model, points, left, top } = await modelNow(page), [x, y] = points[model.edges[0].a]; return [left + x, top + y]; };
// the middle of the view's bottom edge, clear of the keys legend and of every vessel of the first tile
const edge = (page) => page.evaluate(() => { const r = $("#v3-stage").getBoundingClientRect(); return [r.left + r.width / 2, r.bottom - 5]; });
// the point of the first tile, in µm, farthest from any of its vessels' points
const EMPTY = (() => {
  const pts = stack.edges.flatMap((e) => e.via).concat(stack.nodes), [W, H] = stack.size_px.map((p) => p * stack.um_per_px);
  let best = [0, 0, -1];
  for (let y = H / 8; y < H; y += H / 4) for (let x = W / 8; x < W; x += W / 4) {
    const d = Math.min(...pts.map((p) => Math.hypot(p.x - x, p.y - y)));
    if (d > best[2]) best = [x, y, d];
  }
  return best;
})();
// there on the 2D view's screen
const flatEmpty = (page) => page.evaluate(([x, y, um]) => { const r = $("#base").getBoundingClientRect(), k = r.width / um; return [r.left + x * k, r.top + y * k]; },
  [EMPTY[0], EMPTY[1], stack.size_px[0] * TILES * stack.um_per_px]);
const hover = async (page, from) => { for (let k = 0; k < 10; k++) await page.mouse.move(from[0] + k * 12, from[1] + k * 6); await page.mouse.move(...REST); };
const zoomKeys = async (page) => [await centreOf(page, "#zoom-out"), await centreOf(page, "#zoom-in")];
const wheel = async (page, at, dy) => { await page.mouse.move(...at); await page.mouse.wheel(0, dy); await page.mouse.move(...REST); };

const played = [
  // the walk's item said yes to with its key, the walk moving on
  { name: "verdict", before: home, act: (page) => page.keyboard.press("KeyF"), after: (page) => undo(page) },
  { name: "undo", follows: "verdict", before: async (page) => { await home(page); await presses(page, "KeyF"); }, act: (page) => page.keyboard.press("Control+z") },
  // the pointer brought onto the point, redrawing its hover, then the press that picks it, each counted on its own
  { name: "select", last: "press", before: async (page) => { await home(page); return first(page); },
    act: async (page, at, phase) => {
      await page.mouse.move(...at);
      await idle(page);
      await phase("hover");
      await page.mouse.down();
      await page.mouse.up();
    }, after: async (page) => { await page.mouse.move(...REST); await home(page); } },
  // a handle of the first vessel's end dragged across the picture
  { name: "drag", last: "drop", before: async (page) => { await home(page); return first(page); },
    act: (page, at, phase) => drag(page, at, [12, 8], phase), after: (page) => undo(page) },
  { name: "sweep", before: home, act: (page) => presses(page, "KeyF", 5), after: (page) => undo(page, 5) },
  // the pointer run over the view, nothing pressed
  { name: "hover", before: async (page) => { await home(page); return first(page); }, act: hover },
  // the 3D view turned, panned and zoomed
  { name: "turn", before: async (page) => { await home(page); return edge(page); }, act: (page, at) => drag(page, at, [60, -40]) },
  { name: "pan", before: async (page) => { await home(page); return edge(page); },
    act: async (page, at) => { await page.keyboard.down("Shift"); await drag(page, at, [60, -40]); await page.keyboard.up("Shift"); } },
  { name: "zoom", before: async (page) => { await home(page); return centreOf(page, "#v3-stage"); }, act: (page, at) => wheel(page, at, -240) },
  // the view switched to 2D, and there the walk's item said yes to, the view zoomed and panned, one after the other in
  // one visit to 2D, each but the last putting back what it did and leaving the view in 2D for the next
  { name: "flat", before: home, act: (page) => dim(page, "2d"), after: back },
  { name: "flat-verdict", follows: "flat", before: in2d, act: (page) => page.keyboard.press("KeyF"),
    handOff: (page) => undo(page), after: async (page) => { await undo(page); await back(page); } },
  // out, as the area opens framed as close as the 2D view goes
  { name: "flat-zoom", follows: "flat-verdict", prep: (page) => zoomKeys(page), before: async (page) => { await in2d(page); return zoomKeys(page); },
    act: (page, [zoomOut]) => tap(page, zoomOut), handOff: async (page, [, zoomIn]) => { await tap(page, zoomIn); await idle(page); },
    after: async (page, [, zoomIn]) => { await tap(page, zoomIn); await back(page); } },
  { name: "flat-pan", follows: "flat-zoom", prep: (page) => flatEmpty(page), before: async (page) => { await in2d(page); return flatEmpty(page); },
    act: (page, at) => drag(page, at, [-60, -40]), after: back },
  ...idleAndLeak({ home, undo }),
];

// the page at rest on both sides of what is counted: its work done, the study's drawing in, and nothing moving that ends
const rest = async (page) => { await idle(page); await atRest(page); await atRest(panel(page, "tasks")); await idle(page); };
export const scenarios = played.map((s) => ({
  ...s,
  before: async (page) => { const at = await s.before?.(page); await rest(page); return at; },
  act: async (page, at, phase) => { await s.act(page, at, phase); await rest(page); },
}));
