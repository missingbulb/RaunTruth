// The Microglia Finder's render-cost scenarios (req/checks/render-cost), for web-tests/render_cost_driver.mjs and
// web-tests/model_edit_bench.mjs: its page opened on a section of 2 × 2 areas whose finder proposes 200 cells, or `times`
// that, the walk under way, and what a tagger does there, each scenario on a cell of the first 200, so the page does the
// same at every size.
import { pythonStandIn } from "../../../web-tests/python_stand_in.mjs";
import { serveSite } from "../../../web-tests/site_server.mjs";
import { world } from "../../../web-tests/world.mjs";
import { image } from "../../../web-tests/images.mjs";
import { fromScratch } from "../../../web-tests/annotating.mjs";
import { openFromDrive } from "../../../web-tests/drive_open.mjs";
import { idle } from "../../../web-tests/page_until.mjs";
import { panel } from "../../../web-tests/page_panel.mjs";
import { studyAnswersApart } from "../../../web-tests/page_frames.mjs";
import { atRest } from "../../../web-tests/page_motions.mjs";
import { idleAndLeak, screenOf, presses, tap, truthActionsOf, REST } from "../../../web-tests/instruments/page_counts.mjs";

export const id = "microglia";
const actions = await truthActionsOf(id);
// the section: 1000 × 800 pixels, each of its four areas 500 × 400; the first 200 cells ten by five in each area, 50
// and 80 pixels apart, and each further 200 shifted by 8 pixels across or 40 down, so no two meet and none leaves its area
const W = 1000, H = 800;
export const items = (times) => 200 * times;
const value = (x, y) => ((x >> 5) + (y >> 5)) % 2 ? 30 : 45;

export function cellsOf(times) {
  const cells = [];
  for (let t = 0; t < times; t++) {
    const [dx, dy] = [(t % 5) * 8, Math.floor(t / 5) * 40];
    for (let a = 0; a < 4; a++) for (let k = 0; k < 50; k++) {
      const [ax, ay] = [(a % 2) * 500, Math.floor(a / 2) * 400];
      cells.push({ id: `c${cells.length + 1}`, x: ax + 10 + (k % 10) * 50 + dx, y: ay + 10 + Math.floor(k / 10) * 80 + dy, r: 4 });
    }
  }
  return cells;
}

export function sized(times) {
  const png = image.greyPng("section.png", { width: W, height: H, value });
  return { image: png, model: actions.start({ image: { name: png.name, width: W, height: H }, cells: cellsOf(times) }) };
}

// one action of each type the study's run takes, on the first cell
export const actionsOf = (model) => [
  { type: "approve", cell: model.cells[0].id },
  { type: "reject", cell: model.cells[0].id },
  { type: "undecide", cell: model.cells[0].id },
  { type: "add", cell: actions.nextAdded(model), to: [5, 5] },
  { type: "check-area", area: 0, grid: 2, box: [0, 0, 500, 400], on: true },
];

// the study's Python as the bridge runs it: its run answers the cells
const worker = (cells) => pythonStandIn(`
const CELLS = ${JSON.stringify(cells)};
postMessage({ type: "ready", info: {} });
onmessage = ({ data: m }) => {
  if (m.type === "open") postMessage({ type: "held" });
  else if (m.type === "call" && m.action === "run")
    postMessage({ type: "result", action: "run", meta: { format: "microglia-model/1", cells: CELLS, um: 0.34, level: 6, seconds: 0 }, bytes: null });
};`);

export async function open(browser, times, [studies]) {
  const { origin, server } = await serveSite({ "/web/python_worker.js": worker(cellsOf(times)), "/web/vendor/wheels.json": "[]", "/web/studies.json": { file: studies } });
  const w = world(browser, origin), tagger = w.tagger(id);
  // the section opened from the study's Drive as a PNG, walked in 2 × 2 areas
  const device = w.device().signedInAs(tagger).countsDrawing()
    .withStudy(id, { files: { from: ["store"], accept: ".png" }, groundTruth: { areas: 2, ring: "#ff00ff" } });
  await (await device.context()).addInitScript(studyAnswersApart);
  const page = await device.opens(id);
  await openFromDrive(page, image.greyPng("section.png", { width: W, height: H, value }), { in: w.studyFolder(id).study().folders[0] });
  await page.waitForFunction(() => $("#run")?.disabled === false || !!$("#annotate-scratch")?.checkVisibility());
  await fromScratch(page, "#run");
  await page.waitForFunction((n) => { const s = shellForTests.watched.get(); return s.model?.cells.length === n && s.ui.task === "c:c1"; }, items(times));
  await idle(page);
  return { page, close: () => server.close() };
}

export const regions = { layer: "#overlay", tasks: "#tasks-box", summary: "#summary-box", menu: "#point-menu" };

const cellAt = (page, n) => { const c = cellsOf(1)[n - 1]; return screenOf(page, c.x, c.y); };
const undo = (page, n = 1) => presses(page, "Control+z", n);
// the walk on the first cell, picked on the image: where every scenario starts, as an undo leaves the walk where it was
const home = async (page) => { await tap(page, await cellAt(page, 1)); await idle(page); };

const played = [
  // the walk's cell approved with its key, the walk moving on
  { name: "verdict", before: home, act: (page) => page.keyboard.press("KeyF"), after: (page) => undo(page) },
  { name: "undo", follows: "verdict", before: async (page) => { await home(page); await presses(page, "KeyF"); }, act: (page) => page.keyboard.press("Control+z") },
  // another cell picked on the image, which opens its step
  { name: "select", before: async (page) => { await home(page); return cellAt(page, 7); }, act: (page, at) => tap(page, at) },
  { name: "sweep", before: home, act: (page) => presses(page, "KeyF", 5), after: (page) => undo(page, 5) },
  // on to the next open cell
  { name: "next", before: home, act: (page) => page.keyboard.press("KeyS") },
  // the area's check: no missed microglia here
  { name: "area", before: async (page) => { await home(page); await page.click('#gt-tasks .gt-steps button[data-step="missed"]'); await idle(page); },
    act: (page) => page.keyboard.press("Space"), after: (page) => undo(page) },
  ...idleAndLeak({ home, undo }),
];

// the page at rest on both sides of what is counted: its work done and nothing moving that ends, so that the counts hold
// no motion begun before them and leave none running after
const rest = async (page) => { await page.mouse.move(...REST); await idle(page); await atRest(page); await atRest(panel(page, "tasks")); await idle(page); };
export const scenarios = played.map((s) => ({
  ...s,
  before: async (page) => { const at = await s.before?.(page); await rest(page); return at; },
  act: async (page, at, phase) => { await s.act(page, at, phase); await rest(page); },
}));
