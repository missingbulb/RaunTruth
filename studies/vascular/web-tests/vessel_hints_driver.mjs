// What the algorithm's probability does on the Vascular page, and what it never does (req/vascular/model/view,
// req/shell/study/model-schema), in headless Chromium against a stand-in worker (stand_in.mjs) whose Execute answers
// with a run of a model drawn here, each vessel with a probability: in Edit Mode it changes how a vessel waiting in the open
// area is drawn and nothing outside it, and a verdict ends it; a stored file opened in view mode is drawn the same with
// its history or without, is read with no snapshot inflated, its viewer handed no probability and no work, and is final
// by its areas checked. Exits 1 on a failed check.
//   node studies/vascular/web-tests/vessel_hints_driver.mjs STUDIES
import { fromScratch } from "../../../web-tests/annotating.mjs";
import { idle } from "../../../web-tests/page_until.mjs";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { SOFTWARE_3D } from "../../../web-tests/engine.mjs";
import { serve, atStage, drawnStack, STACK_PX } from "./stand_in.mjs";
import { openFromDrive } from "../../../web-tests/drive_open.mjs";
import { viewDrawn } from "../../../web-tests/page_frames.mjs";
import { edgeColours } from "../../../web-tests/left_bar_edges.mjs";
import { pw, launch, check, mustHold } from "../../../web-tests/harness.mjs";
import { world } from "../../../web-tests/world.mjs";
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

const site = await serve(studies, asRan);
const browser = await launch(pw), w = world(browser, site.origin);
atStage(browser, "Develop");
const dir = fs.mkdtempSync(path.join(os.tmpdir(), "vascular-hints-"));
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
  await openFromDrive(page, stack);
  await page.waitForFunction(() => !$("#run").disabled);
  await page.evaluate(() => { $("#notice").hidden = true; });
  return page;
}
// the model's canvas as drawn once the page is idle, by its pixels: Firefox writes a chunk of its own, different on each
// device, into a canvas's PNG, so two devices' files differ where their pixels do not
const drawn = async (page) => {
  await idle(page); await viewDrawn(page);
  return page.evaluate(async () => {
    const c = $("#mcv"), px = testCopy(c).getImageData(0, 0, c.width, c.height).data;
    return [c.width, c.height, ...new Uint8Array(await crypto.subtle.digest("SHA-256", px))].join();
  });
};
// a page in Edit Mode on the run Execute answers, the walk open on its first area, the whole stack in view
async function editing() {
  const page = await opened();
  await fromScratch(page, "#run");
  await page.waitForFunction(() => !$("#vm-review").hidden && window.vascular.tasks().area === 0 && window.vascular.tasks().focused);
  await page.click("#area-key");
  await page.waitForFunction(() => !window.vascular.tasks().focused);
  return page;
}
// the segments of the vessels drawn wholly in the first area
const insideSegments = (page) => page.evaluate(({ IN_W, IN_H }) => {
  const m = window.vascular.model().model, at = new Map(m.nodes.map((n) => [n.id, n]));
  return m.edges.filter((e) => [at.get(e.a), ...e.via, at.get(e.b)].every((p) => p.x < IN_W && p.y < IN_H)).flatMap((e) => e.segment_ids);
}, { IN_W: W / 4 - 5, IN_H: H / 4 - 5 });

try {
  const ran = await editing();
  const asRanDrawn = await drawn(ran);
  check(await ran.evaluate(() => { const es = window.vascular.model().model.edges; return es.some((e) => e.probability != null) && es.every((e) => e.verdict == null); }),
    "in Edit Mode the run's vessels wait for a verdict, each with its probability");

  site.answering(run((e, p) => (pointsOf(e).every(OUT) ? moved(p) : p)));
  const elsewhere = await editing();
  check(await drawn(elsewhere) === asRanDrawn, "the probabilities of the vessels outside the open area moved, not a pixel of the model's canvas changes");
  await elsewhere.context().close();

  site.answering(run((e, p) => (pointsOf(e).every(IN) ? moved(p) : p)));
  const within = await editing();
  const withinDrawn = await drawn(within);
  check(withinDrawn !== asRanDrawn, "the probabilities of the vessels waiting in the open area moved, their dashes change");
  // a verdict on each of them, the same on both pages: their probability no longer shows
  for (const page of [ran, within]) {
    const segments = await insideSegments(page);
    await page.evaluate((segments) => window.vascular.act({ type: "decide", segments, verdict: "accepted" }), segments);
  }
  check(await drawn(within) === await drawn(ran), "once they are accepted, the vessels whose probabilities moved are drawn as the others are");
  await within.context().close();

  // the field done whole, and the analysis downloaded with its history
  await ran.evaluate(({ W, H, Z }) => window.vascular.act({ type: "area-done", area: 0, box: { x0: 0, y0: 0, x1: W, y1: H }, slices: [0, Z - 1] }), { W, H, Z: model.slices });
  check((await edgeColours(ran))[1] === "green", "in Edit Mode, every area done, the model is final: Analysis's edge green", await edgeColours(ran));
  const [dl] = await Promise.all([ran.waitForEvent("download"), ran.click("#analysis-dl")]);
  const file = JSON.parse(fs.readFileSync(await dl.path(), "utf8"));
  mustHold(Array.isArray(file.history) && Object.keys(file.snapshots ?? {}).length > 0, "the analysis file holds its history, the run's snapshot in it");
  const { history: _h, snapshots: _s, ...bare } = file;
  fs.writeFileSync(path.join(dir, "with_history.json"), JSON.stringify(file));
  fs.writeFileSync(path.join(dir, "without_history.json"), JSON.stringify(bare));

  // the file opened read-only on another device
  const viewer = await opened();
  await viewer.setInputFiles("#annotate-file-input", path.join(dir, "with_history.json"));
  await viewer.waitForFunction(() => window.shellForTests.page.get("analysis") === "view");
  const withHistory = await drawn(viewer);
  check(await viewer.evaluate(() => window.inflated) === 0, "a stored file opened in view mode inflates none of its history's snapshots, so replays nothing",
    await viewer.evaluate(() => window.inflated));
  check(await viewer.evaluate(() => window.vascular.model().model.edges.every((e) => e.probability == null && e.verdict == null)),
    "the viewer is handed the file's model alone: no probability and no verdict on its vessels");
  check((await edgeColours(viewer))[1] === "green", "a file whose history checked every area is final, shown read-only: Analysis's edge green", await edgeColours(viewer));
  await viewer.click("#annotate-clear");
  await viewer.waitForFunction(() => window.shellForTests.page.get("analysis") === "none");
  await viewer.setInputFiles("#annotate-file-input", path.join(dir, "without_history.json"));
  await viewer.waitForFunction(() => window.shellForTests.page.get("analysis") === "view");
  check(await drawn(viewer) === withHistory, "the same file with no history is drawn to the pixel as the one with it");
  check((await edgeColours(viewer))[1] === "orange", "with no history, no area is told checked, and the model is not final", await edgeColours(viewer));
} catch (e) {
  check(false, "the run went on", String(e?.stack ?? e));
}
await browser.close(); site.close();
