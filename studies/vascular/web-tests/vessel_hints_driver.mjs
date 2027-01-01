// What the algorithm's probability does on the Vascular page, and what it never does (req/vascular/model/view,
// req/shell/study/model-schema), in headless Chromium against a stand-in worker (stand_in.mjs) whose Execute answers
// with a run of a model drawn here, each vessel with a probability: in Edit Mode it changes how a vessel waiting in the open
// area is drawn and nothing outside it, and a verdict ends it; a stored file opened in view mode is drawn the same with
// its history or without, is read with no snapshot inflated, its viewer handed no probability and no work, and is final
// by its areas checked. Exits 1 on a failed check.
//   node studies/vascular/web-tests/vessel_hints_driver.mjs STUDIES
// How it works: it wraps the page's DecompressionStream in an init script to count the snapshots a history inflates,
// compares two pages' model canvases by a hash of their pixels, and gives the walk its verdicts by its own card; the rest arranges, acts and reads through the world and the study's kit (stand_in.mjs).
import { fromScratch, idle, openFromDrive, viewDrawn, check, mustHold, look, download, panel } from "../../../web-tests/world.mjs";
import { SOFTWARE_3D } from "../../../web-tests/engine.mjs";
import { vascularWorld, vascularModel, vascularTasks, untilTasks, drawnStack, STACK_PX } from "./stand_in.mjs";
import { edgeColours } from "../../../web-tests/left_bar_edges.mjs";
import { vesselModel } from "./drawn_models.mjs";

const [studies] = process.argv.slice(2);
// two vessels in the stack's own pixels: one wholly in the first area, whose dashes its probability sets, and one
// wholly out of it, drawn whatever its probability
const model = vesselModel({ size: [STACK_PX, STACK_PX],
  nodes: [[1, 5, 5], [2, 18, 18], [3, 60, 60], [4, 100, 100]], edges: [{ id: 1, a: 1, b: 2 }, { id: 2, a: 3, b: 4 }] });
const [W, H] = [model.size_px[0] * model.um_per_px, model.size_px[1] * model.um_per_px];
const pointsOf = (e) => [model.nodes.find((n) => n.id === e.a), ...e.via, model.nodes.find((n) => n.id === e.b)];
// the first area of the four by four the walk opens on, and a vessel wholly in it or wholly out of it, 5 µm clear of its edge
const IN = (p) => p.x < W / 4 - 5 && p.y < H / 4 - 5, OUT = (p) => p.x > W / 4 + 5 || p.y > H / 4 + 5;
// a run as the algorithm answers now: every vessel in the model, each with its probability
const run = (probability) => ({ ...model, edges: model.edges.map(({ state: _s, confidence, ...e }) => ({ ...e, probability: probability(e, confidence ?? 1) })) });
// a probability moved to another of the three dash bins
const moved = (p) => (p + 1 / 3) % 1;
const asRan = run((e, p) => p), inside = model.edges.filter((e) => pointsOf(e).every(IN)), outside = model.edges.filter((e) => pointsOf(e).every(OUT));
mustHold(inside.length > 0 && outside.length > 0, "the first area holds vessels of its own, and others lie outside it", { inside: inside.length, outside: outside.length });

const w = await vascularWorld({ studies, model: asRan, stage: "Develop" });
const devices = new Map();
const stack = { name: model.source, mimeType: "image/tiff", buffer: drawnStack(model) };
// a page of a device of its own, on the stack; every snapshot a history holds inflated on it counted in window.inflated
async function opened() {
  const device = w.device().signedInAs(w.tagger("vascular")).with({ ...SOFTWARE_3D, acceptDownloads: true }).withStudy("vascular", { groundTruth: { areas: 4 } });
  await (await device.context()).addInitScript(() => {
    const Native = window.DecompressionStream;
    window.inflated = 0;
    window.DecompressionStream = class extends Native { constructor(...a) { super(...a); window.inflated++; } };
  });
  const page = await device.opens("vascular");
  devices.set(page, device);
  await openFromDrive(page, stack);
  await page.waitForFunction(() => !$("#run").disabled);
  if (await page.isVisible("#notice")) await page.click("#notice-ok");
  return page;
}
// the model's canvas as drawn once the page is idle, by its pixels: Firefox writes a chunk of its own, different on each
// device, into a canvas's PNG, so two devices' files differ where their pixels do not
const drawn = async (page) => {
  await idle(page); await viewDrawn(page);
  return look(page, async () => {
    const gl = document.querySelector("#v3-model"), c = Object.assign(document.createElement("canvas"), { width: gl.width, height: gl.height });
    c.getContext("2d").drawImage(gl, 0, 0);
    const px = c.getContext("2d").getImageData(0, 0, c.width, c.height).data;
    return [c.width, c.height, ...new Uint8Array(await crypto.subtle.digest("SHA-256", px))].join();
  });
};
// a page in Edit Mode on the run Execute answers, the walk open on its first area, the whole stack in view
async function editing() {
  const page = await opened();
  await fromScratch(page, "#run");
  await untilTasks(page, (t) => t.area === 0 && t.focused);
  await page.click("#area-key");
  await untilTasks(page, (t) => !t.focused);
  return page;
}
// the vessels drawn wholly in the first area
const insideEdges = async (page) => {
  const m = (await vascularModel(page)).model, at = new Map(m.nodes.map((n) => [n.id, n]));
  return m.edges.filter((e) => [at.get(e.a), ...e.via, at.get(e.b)].every(IN));
};
// a vessel approved from its right-click menu, at the middle of its line
async function approve(page, e) {
  const { points, left, top } = await vascularModel(page), [[x0, y0], [x1, y1]] = [points[e.a], points[e.b]];
  await page.mouse.click(left + (x0 + x1) / 2, top + (y0 + y1) / 2, { button: "right" });
  await page.click('#point-menu .item:has-text("Approve this vessel")');
  await idle(page);
}
// the open tile's asks answered yes, one after another, while there is more to answer
async function answers(page, more) {
  const box = panel(page, "tasks");
  for (let n = 0; n < 40 && await more(); n++) {
    const was = JSON.stringify(await vascularTasks(page));
    await box.click(await box.isVisible("#area-ok") ? "#area-ok" : "#task-card .verdict .yes");
    // an answer moves the walk
    await untilTasks(page, (t) => JSON.stringify(t) !== was);
  }
}

try {
  const ran = await editing();
  const asRanDrawn = await drawn(ran);
  const es = (await vascularModel(ran)).model.edges;
  check(es.some((e) => e.probability != null) && es.every((e) => e.verdict == null),
    "in Edit Mode the run's vessels wait for a verdict, each with its probability");

  w.answering(run((e, p) => (pointsOf(e).every(OUT) ? moved(p) : p)));
  const elsewhere = await editing();
  check(await drawn(elsewhere) === asRanDrawn, "the probabilities of the vessels outside the open area moved, not a pixel of the model's canvas changes");
  await devices.get(elsewhere).close();

  w.answering(run((e, p) => (pointsOf(e).every(IN) ? moved(p) : p)));
  const within = await editing();
  const withinDrawn = await drawn(within);
  check(withinDrawn !== asRanDrawn, "the probabilities of the vessels waiting in the open area moved, their dashes change");
  // a verdict on each of them, the same on both pages: their probability no longer shows
  for (const page of [ran, within]) {
    for (const e of await insideEdges(page)) await approve(page, e);
  }
  check(await drawn(within) === await drawn(ran), "once they are accepted, the vessels whose probabilities moved are drawn as the others are");
  await devices.get(within).close();

  // the field done whole, and the analysis downloaded with its history
  await ran.selectOption("#gt-areas", "1"); await idle(ran);
  await answers(ran, async () => (await vascularTasks(ran)).area !== null);
  check((await edgeColours(ran))[1] === "green", "in Edit Mode, every area done, the model is final: Analysis's edge green", await edgeColours(ran));
  const file = JSON.parse((await download(ran, () => ran.click("#analysis-dl"))).text);
  mustHold(Array.isArray(file.history) && Object.keys(file.snapshots ?? {}).length > 0, "the analysis file holds its history, the run's snapshot in it");
  const { history: _h, snapshots: _s, ...bare } = file;
  const asFile = (name, value) => ({ name, mimeType: "application/json", buffer: Buffer.from(JSON.stringify(value)) });

  // the file opened read-only on another device
  const viewer = await opened();
  await viewer.setInputFiles("#annotate-file-input", asFile("with_history.json", file));
  await viewer.waitForFunction(() => window.shellForTests.page.get("analysis") === "view");
  const withHistory = await drawn(viewer);
  check(await look(viewer, () => window.inflated) === 0, "a stored file opened in view mode inflates none of its history's snapshots, so replays nothing",
    await look(viewer, () => window.inflated));
  check((await vascularModel(viewer)).model.edges.every((e) => e.probability == null && e.verdict == null),
    "the viewer is handed the file's model alone: no probability and no verdict on its vessels");
  check((await edgeColours(viewer))[1] === "green", "a file whose history checked every area is final, shown read-only: Analysis's edge green", await edgeColours(viewer));
  await viewer.click("#annotate-clear");
  await viewer.waitForFunction(() => window.shellForTests.page.get("analysis") === "none");
  await viewer.setInputFiles("#annotate-file-input", asFile("without_history.json", bare));
  await viewer.waitForFunction(() => window.shellForTests.page.get("analysis") === "view");
  check(await drawn(viewer) === withHistory, "the same file with no history is drawn to the pixel as the one with it");
  check((await edgeColours(viewer))[1] === "orange", "with no history, no area is told checked, and the model is not final", await edgeColours(viewer));
} catch (e) {
  check(false, "the run went on", String(e?.stack ?? e));
}
await w.end();
