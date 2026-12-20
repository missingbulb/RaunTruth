// The NoR Finder's render-cost scenarios (req/checks/render-cost), for web-tests/render_cost_driver.mjs and
// web-tests/model_edit_bench.mjs: its page opened on an image whose common model holds 170 NoRs with their measuring
// lines, or `times` that, taken into edit mode, and what a tagger does there, each scenario on a NoR of the first 170, so
// the page does the same at every size.
import { serveSite } from "../../../web-tests/site_server.mjs";
import { world } from "../../../web-tests/world.mjs";
import { image } from "../../../web-tests/images.mjs";
import { openFromDrive } from "../../../web-tests/drive_open.mjs";
import { frames } from "../../../web-tests/page_frames.mjs";
import { idle } from "../../../web-tests/page_until.mjs";
import { atRest } from "../../../web-tests/page_motions.mjs";
import { centreOf, screenOf, drag, presses, tap, truthActionsOf, REST } from "../../../web-tests/page_counts.mjs";
import { studyTag } from "../../../web/models/model_file.js";
import { createHash } from "node:crypto";

export const id = "nor";
const actions = await truthActionsOf(id);
// the image: 1632 × 720 pixels; the first 170 NoRs seventeen a row in ten rows, 24 pixels apart, on a block of 408 × 240
// pixels, and each further 170 on the next block, four blocks a row; each NoR a level line 16 pixels long, its red
// rectangle 10 × 6 around its middle
const W = 1632, H = 720;
export const items = (times) => 170 * times;
const value = (x, y) => ((x >> 4) + (y >> 4)) % 2 ? 50 : 70;

export function nodesOf(times) {
  const nodes = [];
  for (let t = 0; t < times; t++) {
    const [bx, by] = [(t % 4) * 408, Math.floor(t / 4) * 240];
    for (let k = 0; k < 170; k++) {
      const [x, y] = [bx + 12 + (k % 17) * 24, by + 12 + Math.floor(k / 17) * 24];
      nodes.push([nodes.length + 1, x - 8, y, x + 8, y, x - 5, y - 3, x + 5, y + 3]);
    }
  }
  return nodes;
}
const png = () => image.greyPng("section.png", { width: W, height: H, value });
const docOf = (times) => {
  const p = png();
  return { image: { name: p.name, sha256: createHash("sha256").update(p.bytes).digest("hex"), width: W, height: H }, nodes: nodesOf(times) };
};

export function sized(times) {
  return { image: png(), model: actions.load(docOf(times)) };
}

// one action of each type the study's run takes, on the first NoR
export const actionsOf = (model) => {
  const c = model.nodes[0];
  return [
    { type: "approve", cand: c.id }, { type: "reject", cand: c.id }, { type: "undecide", cand: c.id },
    { type: "set-lines", cand: c.id, lines: { length: [[c.x - 9, c.y], [c.x + 8, c.y]] } },
    { type: "add", cand: actions.nextAdded(model), to: [4, 4], lines: { length: [[0, 4], [8, 4]], red: [[2, 4], [6, 4]], width: [[4, 2], [4, 6]] } },
    { type: "check-area", area: 0, grid: 10, box: [0, 0, 164, 72], on: true },
  ];
};

// the study's Python as the bridge runs it: it opens the image and is asked nothing else here
const WORKER = `
postMessage({ type: "ready", info: {}, secs: 0 });
onmessage = ({ data: m }) => { if (m.type === "open") postMessage({ type: "held", secs: 0 }); };`;

export async function open(browser, times, [studies]) {
  const { origin, server } = await serveSite({ "/web/worker.js": WORKER, "/web/vendor/wheels.json": "[]", "/web/studies.json": { file: studies } });
  const w = world(browser, origin), tagger = w.tagger(id);
  const data = w.of(w.studyFolder(id).study().folders[0]), doc = docOf(times);
  await data.holdsWithModel(png(), { ...doc, study: studyTag(id, doc, actions.VERSION) });
  const page = await w.device().signedInAs(tagger).countsDrawing().withStudy(id, { groundTruth: { areas: 10 } }).opens(id);
  await openFromDrive(page, png(), { in: data });
  await page.waitForFunction(() => /^Image loaded/.test($("#status").textContent) && !!$("#annotate-load")?.checkVisibility());
  await page.click("#annotate-load");
  await page.waitForFunction(() => window.shellForTests.page.get("analysis") === "view" && $("#edit-mode").checkVisibility());
  await page.click("#edit-mode");
  await page.waitForFunction((n) => document.documentElement.hasAttribute("data-annotating") && $("#busy").hidden && window.nor.model()?.nodes.length === n, items(times));
  await idle(page);
  return { page, close: () => server.close() };
}

export const regions = { layer: "#overlay", tasks: "#tasks-box", summary: "#summary-box", menu: "#point-menu" };

const nodeAt = (page, n) => { const [, x1, y1, x2] = nodesOf(1)[n - 1]; return screenOf(page, (x1 + x2) / 2, y1); };
const undo = (page, n = 1) => presses(page, "Control+z", n);
// the walk on its first step, through the study's own hook as its page drivers go to a step: where every scenario
// starts, as the view follows the walk and the first NoR may be out of it
const home = async (page) => { await page.evaluate(() => window.nor.goTo("c:0", { remember: false })); await idle(page); };
// a handle of the open card's measuring lines: the whole length's far end
const handle = (page) => centreOf(page, '#task-card .marks circle.handle:not(.r):not(.w)[data-j="1"]');

const played = [
  // the walk's NoR approved with its key, the walk moving on
  { name: "verdict", before: home, act: (page) => page.keyboard.press("KeyF"), after: (page) => undo(page) },
  { name: "undo", before: async (page) => { await home(page); await presses(page, "KeyF"); }, act: (page) => page.keyboard.press("Control+z") },
  // another NoR picked on the image, which opens its step
  { name: "select", before: async (page) => { await home(page); return nodeAt(page, 7); }, act: (page, at) => tap(page, at) },
  // the open card's line end dragged
  { name: "line", last: "drop", before: async (page) => { await home(page); return handle(page); }, act: (page, at, phase) => drag(page, at, [8, 3], phase), after: (page) => undo(page) },
  { name: "sweep", before: home, act: (page) => presses(page, "KeyF", 20), after: (page) => undo(page, 20) },
  // on to the next open NoR
  { name: "next", before: home, act: (page) => page.keyboard.press("KeyS") },
  // a NoR added where the finder proposed none, from the right-click menu, between the first two rows
  { name: "add", before: async (page) => { await home(page); return screenOf(page, 24, 24); },
    act: async (page, at) => { await page.mouse.click(...at, { button: "right" }); await page.click('#point-menu .item:text-is("Add a NoR Here")'); },
    after: (page) => undo(page) },
  // the first area's check: no missed NoRs here
  { name: "area", before: async (page) => { await page.evaluate(() => window.nor.goTo("a:0", { remember: false })); await idle(page); },
    act: (page) => page.keyboard.press("Space"), after: (page) => undo(page) },
  { name: "zoom", before: async (page) => { await home(page); return [await centreOf(page, "#zoom-in"), await centreOf(page, "#zoom-out")]; },
    act: (page, [zoomIn]) => tap(page, zoomIn), after: async (page, [, zoomOut]) => { await tap(page, zoomOut); await idle(page); } },
  // a drag from between the first two rows, where no NoR is at any size
  { name: "pan", before: async (page) => { await home(page); return screenOf(page, 24, 24); }, act: (page, at) => drag(page, at, [-60, -40]),
    after: async (page, at) => { await drag(page, [at[0] - 60, at[1] - 40], [60, 40]); await idle(page); } },
  { name: "idle", before: home, act: (page) => frames(page, 10) },
  { name: "leak", before: home, act: async (page) => { for (let k = 0; k < 5; k++) { await home(page); await presses(page, "KeyF"); await undo(page); } } },
];

// the page at rest on both sides of what is counted: its work done and nothing moving that ends (the card's slide out
// of the walk's last step), so that the counts hold no motion begun before them and leave none running after
const rest = async (page) => { await page.mouse.move(...REST); await idle(page); await atRest(page); await idle(page); };
export const scenarios = played.map((s) => ({
  ...s,
  before: async (page) => { const at = await s.before?.(page); await rest(page); return at; },
  act: async (page, at, phase) => { await s.act(page, at, phase); await rest(page); },
}));
