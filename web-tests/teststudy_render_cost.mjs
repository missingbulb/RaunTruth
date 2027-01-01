// TestStudy's render-cost scenarios (req/checks/render-cost), for render_cost_driver.mjs and model_edit_bench.mjs: its
// page opened on a model of 100 marks, or `times` that, in edit mode, and what a person does there, each scenario on a
// mark of the first hundred, so the page does the same at every size.
import { pythonStandIn } from "./python_stand_in.mjs";
import { serveSite } from "./site_server.mjs";
import { world } from "./world.mjs";
import { image } from "./images.mjs";
import { openFromDrive } from "./drive_open.mjs";
import { frames, studyAnswersApart } from "./page_frames.mjs";
import { panel } from "./page_panel.mjs";
import { idle } from "./page_until.mjs";
import { centreOf as centre, screenOf, drag, presses, tap, truthActionsOf, REST } from "./instruments/page_counts.mjs";
import { studyTag } from "../web/models/model_file.js";
import { createHash } from "node:crypto";

export const id = "teststudy";
const actions = await truthActionsOf(id);
// the image: a tile of 160 x 120 pixels for each hundred marks, five tiles a row, room for ten hundred
const W = 800, H = 600, TILE = [160, 120], PER = 10;
export const items = (times) => 100 * times;

// the marks of `times` hundreds, ten by ten on a tile each, ids counted on from the first tile's
export function sized(times) {
  const spots = [];
  for (let t = 0; t < times; t++) {
    const [ox, oy] = [(t % 5) * TILE[0], Math.floor(t / 5) * TILE[1]];
    for (let k = 0; k < PER * PER; k++) spots.push([ox + 8 + (k % PER) * 16, oy + 6 + Math.floor(k / PER) * 12]);
  }
  const model = actions.start({ threshold: 128, count: spots.length, spots });
  return { image: image.greyPng("field.png", { width: W, height: H, value: (x, y) => ((x >> 4) + (y >> 4)) % 2 ? 40 : 60 }), model };
}

// one action of each type the study's run takes, on the first mark
export const actionsOf = (model) => [
  { type: "move-mark", mark: model.marks[0].id, to: [model.marks[0].x + 3, model.marks[0].y] },
  { type: "add-mark", mark: "m" + model.next, to: [4, 4] },
  { type: "delete-mark", mark: model.marks[0].id },
  { type: "check", on: true },
];

// the study's Python as these scenarios need it: it takes the image and is asked nothing else
const STAND_IN = `
postMessage({ type: "ready", info: {} });
onmessage = ({ data: m }) => { if (m.type === "open") postMessage({ type: "held" }); };`;

// prepare(context): what a test sets on the device's browser context before the page opens (a route, say)
export async function open(browser, times, [studies], { prepare } = {}) {
  const { image: png, model } = sized(times);
  const { origin, server } = await serveSite({
    "/web/python_worker.js": pythonStandIn(STAND_IN),
    "/web/vendor/wheels.json": "[]",
    "/web/studies.json": { file: studies },
  });
  const w = world(browser, origin), tagger = w.tagger(id);
  const data = w.of(w.studyFolder(id).study().folders[0]);
  const doc = actions.document(model);
  await data.holdsWithModel(png, { ...doc, study: studyTag(id, doc), image: { name: png.name, sha256: createHash("sha256").update(png.bytes).digest("hex") } });
  const device = w.device().signedInAs(tagger).countsDrawing();
  await (await device.context()).addInitScript(studyAnswersApart);
  await prepare?.(await device.context());
  const page = await device.opens(id);
  await openFromDrive(page, png, { in: data });
  await page.waitForFunction(() => /^Image loaded/.test($("#status").textContent) && !!$("#annotate-load")?.checkVisibility() && $("#annotate-load").dataset.loads === "common");
  await page.click("#annotate-load");
  await page.waitForFunction(() => window.shellForTests.page.get("analysis") === "view" && $("#edit-mode").checkVisibility());
  await page.click("#edit-mode");
  await page.waitForFunction((n) => document.documentElement.hasAttribute("data-annotating") && $("#busy").hidden && window.shellForTests?.watched?.get().model?.marks.length === n, items(times));
  await idle(page);
  return { page, close: () => server.close() };
}

export const regions = { layer: "#overlay", tasks: "#tasks-box", summary: "#summary-box", menu: "#point-menu" };

// where a mark, or an element, is on the screen now
const markAt = (page, id) => page.evaluate((id) => { const r = document.querySelector(`[data-layer="study:marks"] circle[data-id="${id}"]`).getBoundingClientRect(); return [r.x + r.width / 2, r.y + r.height / 2]; }, id);
const undo = (page, n = 1) => presses(page, "Control+z", n);
// where Delete mark is on the screen, in the tasks' panel; read in the page, since a driver's handle on an element is
// a node more until the next press, which the leak scenario would count
const del = async (page) => {
  const [x, y] = await page.evaluate(() => { const r = document.querySelector("#tasks-panel iframe").getBoundingClientRect(); return [r.x, r.y]; });
  const [dx, dy] = await centre(panel(page, "tasks"), "#fx-del");
  return [x + dx, y + dy];
};
const pick = async (page, id) => { await tap(page, await markAt(page, id)); await idle(page); };
// as drag() is, but each move let be answered by the study, which draws the mark there, before the next
async function dragMark(page, from, by, phase) {
  await page.mouse.move(...from); await page.mouse.down(); await idle(page);
  for (let k = 1; k <= 10; k++) { await page.mouse.move(from[0] + (by[0] * k) / 10, from[1] + (by[1] * k) / 10); await idle(page); }
  await phase("moving");
  await page.mouse.up(); await page.mouse.move(...REST);
}

export const scenarios = [
  // a verdict: the mark picked deleted
  { name: "verdict", before: async (page) => { await pick(page, "m1"); return del(page); },
    act: (page, del) => tap(page, del), after: (page) => undo(page) },
  { name: "undo", follows: "verdict", before: async (page) => { await pick(page, "m1"); await tap(page, await del(page)); await idle(page); },
    act: (page) => page.keyboard.press("Control+z") },
  { name: "select", before: async (page) => { await pick(page, "m1"); return markAt(page, "m2"); }, act: (page, at) => tap(page, at) },
  // the mark picked already, so the drag picks nothing, and each of the ten moves past what makes a press a drag
  { name: "drag", last: "drop", before: async (page) => { await pick(page, "m1"); return markAt(page, "m1"); }, act: (page, at, phase) => dragMark(page, at, [50, 40], phase), after: (page) => undo(page) },
  { name: "sweep", before: async (page) => ({ marks: await Promise.all(Array.from({ length: 5 }, (_, k) => markAt(page, "m" + (k + 1)))), del: await del(page) }),
    act: async (page, { marks, del }) => { for (const at of marks) { await tap(page, at); await idle(page); await tap(page, del); await idle(page); } },
    after: (page) => undo(page, 5) },
  { name: "zoom", before: async (page) => [await centre(page, "#zoom-in"), await centre(page, "#zoom-out")],
    act: (page, [zoomIn]) => tap(page, zoomIn), after: async (page, [, zoomOut]) => { await tap(page, zoomOut); await idle(page); } },
  { name: "pan", before: (page) => screenOf(page, 16, 12), act: (page, at) => drag(page, at, [-60, -40]), after: async (page, at) => { await drag(page, [at[0] - 60, at[1] - 40], [60, 40]); await idle(page); } },
  { name: "idle", act: (page) => frames(page, 10) },
  { name: "leak", before: async (page) => ({ at: await markAt(page, "m1"), del: await del(page) }),
    act: async (page, { at, del }) => { for (let k = 0; k < 2; k++) { await tap(page, at); await idle(page); await tap(page, del); await idle(page); await page.keyboard.press("Control+z"); await idle(page); } } },
];
