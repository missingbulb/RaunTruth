// The BBB Leakage page's render-cost scenarios (req/checks/render-cost), for web-tests/render_cost_driver.mjs and
// web-tests/model_edit_bench.mjs: its page opened on a field of 2 × 2 areas whose finder proposes 200 fragments, or `times`
// that, the walk under way, and what a tagger does there, each scenario on a fragment of the first 200, so the page does
// the same at every size.
import { serveSite } from "../../../web-tests/site_server.mjs";
import { world } from "../../../web-tests/world.mjs";
import { image } from "../../../web-tests/images.mjs";
import { fromScratch } from "../../../web-tests/annotating.mjs";
import { openFromDrive } from "../../../web-tests/drive_open.mjs";
import { idle } from "../../../web-tests/page_until.mjs";
import { panel } from "../../../web-tests/page_panel.mjs";
import { studyAnswersApart } from "../../../web-tests/page_frames.mjs";
import { atRest } from "../../../web-tests/page_motions.mjs";
import { idleAndLeak, screenOf, presses, tap, truthActionsOf } from "../../../web-tests/instruments/page_counts.mjs";
import { finderWorker } from "./finder_stand_in.mjs";

export const id = "bbb";
const actions = await truthActionsOf(id);
// the field: 1000 × 800 pixels, each of its four areas 500 × 400; the first 200 fragments ten by five in each area, 50
// and 80 pixels apart, and each further 200 shifted by 8 pixels across or 40 down, so no two meet and none leaves its area
const W = 1000, H = 800;
export const items = (times) => 200 * times;
const value = (x, y) => ((x >> 5) + (y >> 5)) % 2 ? 30 : 45;
const METRICS = { primary: { igg_positive_pct_inside: 40, igg_positive_pct_outside: 2, igg_mean_inside: 280, igg_mean_outside: 120 },
  secondary: { cd31_pct: 3.5, vascular_pct: 3.6, leakage_burden_pct: 1.9, outside_inside_ratio: 0.43 }, compartments: {}, qc: [] };

export function fragmentsOf(times) {
  const fragments = [];
  for (let t = 0; t < times; t++) {
    const [dx, dy] = [(t % 5) * 8, Math.floor(t / 5) * 40];
    for (let a = 0; a < 4; a++) for (let k = 0; k < 50; k++) {
      const [ax, ay] = [(a % 2) * 500, Math.floor(a / 2) * 400];
      const [x, y] = [ax + 10 + (k % 10) * 50 + dx, ay + 10 + Math.floor(k / 10) * 80 + dy];
      fragments.push({ id: `f${fragments.length + 1}`, x, y, z: 3, box: [x - 3, y - 3, 0, x + 4, y + 4, 6], voxels: 300 });
    }
  }
  return fragments;
}

export function sized(times) {
  const png = image.greyPng("field.png", { width: W, height: H, value });
  return { image: png, model: actions.start({ model: { image: { name: png.name, width: W, height: H }, fragments: fragmentsOf(times), metrics: METRICS } }) };
}

// one action of each type the study's run takes, on the first fragment
export const actionsOf = (model) => [
  { type: "approve", item: model.fragments[0].id },
  { type: "reject", item: model.fragments[0].id },
  { type: "undecide", item: model.fragments[0].id },
  { type: "add", item: actions.nextAdded(model), to: [5, 5] },
  { type: "check-area", area: 0, grid: 2, box: [0, 0, 500, 400], on: true },
];

export async function open(browser, times, [studies]) {
  const { origin, server } = await serveSite({ "/web/python_worker.js": finderWorker(fragmentsOf(times), METRICS), "/web/vendor/wheels.json": "[]", "/web/studies.json": { file: studies } });
  const w = world(browser, origin), tagger = w.tagger(id);
  // the field opened from the study's Drive as a PNG, walked in 2 × 2 areas
  const device = w.device().signedInAs(tagger).countsDrawing().withStudy(id, { files: { from: ["store"], accept: ".png" }, groundTruth: { areas: 2, ring: "#ff00ff" } });
  await (await device.context()).addInitScript(studyAnswersApart);
  const page = await device.opens(id);
  await openFromDrive(page, image.greyPng("field.png", { width: W, height: H, value }), { in: w.studyFolder(id).study().folders[0] });
  await page.waitForFunction(() => $("#run")?.disabled === false || !!$("#annotate-scratch")?.checkVisibility());
  await fromScratch(page, "#run");
  await page.waitForFunction((n) => shellForTests.watched.get().model?.fragments.length === n && shellForTests.watched.get().ui.task === "c:f1", items(times));
  await idle(page);
  await atRest(panel(page, "tasks"));
  return { page, close: () => server.close() };
}

export const regions = { layer: "#overlay", tasks: "#tasks-box", summary: "#summary-box", menu: "#point-menu" };

const fragmentAt = (page, n) => { const f = fragmentsOf(1)[n - 1]; return screenOf(page, f.x, f.y); };
const undo = (page, n = 1) => presses(page, "Control+z", n);
// the walk on the first fragment, picked on the image: where every scenario starts, as an undo leaves the walk where it was
const home = async (page) => { await tap(page, await fragmentAt(page, 1)); await idle(page); };

export const scenarios = [
  // the walk's fragment said to be a vessel with its key, the walk moving on
  { name: "verdict", before: home, act: (page) => page.keyboard.press("KeyF"), after: (page) => undo(page) },
  { name: "undo", follows: "verdict", before: async (page) => { await home(page); await presses(page, "KeyF"); }, act: (page) => page.keyboard.press("Control+z") },
  // another fragment picked on the image, which opens its step
  { name: "select", before: async (page) => { await home(page); return fragmentAt(page, 7); }, act: (page, at) => tap(page, at) },
  { name: "sweep", before: home, act: (page) => presses(page, "KeyF", 5), after: (page) => undo(page, 5) },
  // on to the next open fragment
  { name: "next", before: home, act: (page) => page.keyboard.press("KeyS") },
  // the area's check: no missed vessel here
  { name: "area", before: async (page) => { await home(page); await page.click('#gt-tasks .gt-steps button[data-step="missed"]'); await idle(page); },
    act: (page) => page.keyboard.press("Space"), after: (page) => undo(page) },
  ...idleAndLeak({ home, undo }),
];
