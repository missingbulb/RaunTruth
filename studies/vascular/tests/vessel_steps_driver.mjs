// Drives the vascular study's page in a GT stage in headless Chromium against the stand-in worker (stand_in.mjs), on a
// stack drawn here with vessels of known widths: req/vascular/truth/tasks, req/vascular/truth/widths and
// req/vascular/truth/keys. The first area's four tasks, each listed and open at any time, in any order: a faint vessel
// rejected (J); Missed opened before the junctions and Nothing else missing (Space) given at once, one answer; a junction
// nobody can tell (Q), and in that step a vessel's width set by dragging its rim on the image; then each vessel's width:
// agreed at half height (F), stepped and agreed (+, F), can't tell (Q), a vessel not a vessel (J), Back (B) to one
// answered before; Area done (Space) moves on, and the export carries every answer.
// Exits 1 on a failed check, 2 when it cannot run.
//   node studies/vascular/tests/vessel_steps_driver.mjs STUDIES [SHOTS_DIR]
import { fromScratch } from "../../../web-tests/annotating.mjs";
import { fileURLToPath } from "node:url";
import fs from "node:fs";
import path from "node:path";

import { serve, atStage } from "./stand_in.mjs";
import { openFromDrive } from "../../../web-tests/drive_open.mjs";
import { frames as framesOf } from "../../../web-tests/page_frames.mjs";
import { pw, launch, check } from "../../../web-tests/harness.mjs";
import { world } from "../../../web-tests/world.mjs";
import { image } from "../../../web-tests/images.mjs";

const here = path.dirname(fileURLToPath(import.meta.url));
const [studies, shots] = process.argv.slice(2);

// The stack: 1300 pixels square at 0.55 µm, six slices; everything lies in the first area of 4 × 4 (0 to 178.75 µm
// each way). Three straight vessels from x = 20 to 110 µm: at y = 40 µm 5 µm wide, whose estimate says 3, at y = 90 µm
// 4 µm wide, at y = 140 µm 3 µm wide, one the person drew. From the first vessel's end at (110, 40) two branches 3 µm
// wide run to (150, 15) and (150, 65), so its end is a junction of three; and a faint vessel from (40, 115) to
// (100, 115), low-confidence.
const UM = 0.55, SIDE = 1300, Z = 6, FOCUS = 2;
const LINES = [
  { a: [20, 40], b: [110, 40], w: 5, r: 1.5 }, { a: [20, 90], b: [110, 90], w: 4, r: 2 }, { a: [20, 140], b: [110, 140], w: 3, drawn: true },
  { a: [110, 40], b: [150, 15], w: 3, r: 1.5 }, { a: [110, 40], b: [150, 65], w: 3, r: 1.5 }, { a: [40, 115], b: [100, 115], w: 3, r: 1.5, faint: true },
];
const distance = ([px, py], { a: [ax, ay], b: [bx, by] }) => {
  const dx = bx - ax, dy = by - ay, t = Math.max(0, Math.min(1, ((px - ax) * dx + (py - ay) * dy) / (dx * dx + dy * dy)));
  return Math.hypot(px - ax - t * dx, py - ay - t * dy);
};
const stack = (name) => image.tiff(name, { width: SIDE, height: SIDE, planes: Z, bps: 1, resolution: Array(2).fill([1e6, Math.round(UM * 1e6)]),
  description: `ImageJ=1.54f\nimages=${Z}\nslices=${Z}\nunit=micron\n`,
  value(z, x, y) {
    const p = [(x + .5) * UM, (y + .5) * UM];
    const on = LINES.find((l) => distance(p, l) <= l.w / 2);
    if (!on) return 12;
    return Math.abs(z - FOCUS) <= 1 ? (on.faint ? 90 : 220) : 30;
  } });
// the model the stand-in's Execute answers with: a point per end, the junction's shared
const at = new Map(), node = (p) => { const k = p.join(); if (!at.has(k)) at.set(k, { id: at.size + 1, x: p[0], y: p[1], z: FOCUS }); return at.get(k).id; };
const model = {
  format: "vessel-model/2", status: "draft", source: "acme-steps.tif", slices: Z, size_px: [SIDE, SIDE], um_per_px: UM, z_step_um: 1,
  edges: LINES.map((l, k) => ({ id: k + 1, a: node(l.a), b: node(l.b), via: [],
    ...(l.drawn ? { state: "vessel", drawn: true } : { state: l.faint ? "candidate" : "vessel", proposed: l.faint ? "candidate" : "vessel", confidence: l.faint ? .3 : .9, r_a: l.r, r_b: l.r, taper_known: false }) })),
  reviewed_regions: [],
};
model.nodes = [...at.values()].map((n) => ({ ...n, r: 1.5 }));
const JUNCTION = node([110, 40]);
const site = await serve(studies, model);

const browser = await launch(pw), w = world(browser, site.origin);
atStage(browser, "Develop");
let failed = false;
const device = w.device().signedInAs(w.tagger("vascular")).with({ deviceScaleFactor: 1, acceptDownloads: true });
let page;

const tasks = () => page.evaluate(() => window.vascular.tasks());
const doc = () => page.evaluate(() => window.vascular.model().model);
const frames = () => framesOf(page);
const button = () => page.evaluate(() => ({ text: $("#area-ok").firstChild.textContent.trim(), off: $("#area-ok").disabled, shown: !$("#area-ok").hidden }));
const edgeOf = (d, a, b) => d.edges.find((e) => (Math.hypot(d.nodes.find((n) => n.id === e.a).x - a[0], d.nodes.find((n) => n.id === e.a).y - a[1]) < 1
  && Math.hypot(d.nodes.find((n) => n.id === e.b).x - b[0], d.nodes.find((n) => n.id === e.b).y - b[1]) < 1)
  || (Math.hypot(d.nodes.find((n) => n.id === e.b).x - a[0], d.nodes.find((n) => n.id === e.b).y - a[1]) < 1
  && Math.hypot(d.nodes.find((n) => n.id === e.a).x - b[0], d.nodes.find((n) => n.id === e.a).y - b[1]) < 1));
const shot = async (name) => { if (shots) { await frames(); await page.screenshot({ path: path.join(shots, name) }); } };
const press = async (k) => { await page.keyboard.press(k); await frames(); };

try {
  page = await device.opens("vascular");
  page.setDefaultTimeout(15000);
  await openFromDrive(page, stack(model.source));
  await page.waitForFunction(() => !$("#run").disabled);
  await fromScratch(page, "#run");
  await page.evaluate(() => { $("#notice").hidden = true; });
  check(await page.evaluate(() => window.vascular.tasks().focused), "an analysis started, the tasks hold the focus");
  // a click on the image where nothing is, so no button keeps the focus: Space presses a focused one (req/vascular/truth/keys)
  const [vx, vy] = await page.evaluate(() => { const r = $("#mcv").getBoundingClientRect(); return [r.left + 6, r.top + 6]; });
  await page.mouse.click(vx, vy);
  await frames();

  // 1. Doubts: the faint vessel, pictured; J rejects it and the step, its only item, is done
  let t = await tasks();
  check(t.area === 0 && t.step === "doubts" && t.items === 1 && !!t.key, `the area opens on its doubts, the one faint vessel: ${JSON.stringify(t)}`);
  check(await page.evaluate(() => !!$("#task-card canvas") && /Keep/.test($("#task-card .verdict .yes").textContent) && /Reject/.test($("#task-card .verdict .no").textContent)),
    "... pictured in the box, Keep and Reject under it");
  const steps = () => page.evaluate(() => [...document.querySelectorAll("#gt-tasks .gt-steps button")].map((b) => ({ step: b.dataset.step, on: b.getAttribute("aria-pressed") === "true", off: b.disabled })));
  let tabs = await steps();
  check(tabs.map((x) => x.step).join() === "doubts,junctions,missed,vessels" && tabs.every((x) => !x.off) && tabs[0].on,
    `the area's four tasks are listed, each open to pick, Doubts the one on: ${JSON.stringify(tabs)}`);
  // any task at any time: Vessels picked first shows a width card, and Doubts picked again its doubt
  await page.click('#gt-tasks .gt-steps button[data-step="vessels"]');
  t = await tasks();
  check(t.step === "vessels" && !!t.key && await page.evaluate(() => !!$("#w-um")), `Vessels picked before the doubts asks a vessel's width: ${JSON.stringify(t)}`);
  await page.click('#gt-tasks .gt-steps button[data-step="doubts"]');
  await page.mouse.click(vx, vy);
  check((await tasks()).step === "doubts", "and Doubts picked again shows the doubt");
  await shot("step-doubts.png");
  await press("j");
  check(edgeOf(await doc(), [40, 115], [100, 115]).state === "rejected", "J rejects the faint vessel");

  // 2. Missed before the junctions: one answer, Nothing else missing, with every slice shown as before
  t = await tasks();
  check(t.step === "junctions" && t.key === `j${JUNCTION}`, `with no doubt left the walk suggests the junctions: ${JSON.stringify(t)}`);
  const slab = () => page.evaluate(() => { const S = window.shellForTests.viewer.three.S; return [S.z0, S.z1]; });
  await page.click('#gt-tasks .gt-steps button[data-step="missed"]');
  await page.mouse.click(vx, vy);
  t = await tasks();
  let b = await button();
  check(t.step === "missed" && b.text === "Nothing else missing" && !b.off && b.shown && JSON.stringify(await slab()) === `[0,${Z - 1}]`,
    `Missed picked: Nothing else missing on at once, every slice still shown: ${JSON.stringify({ t, b, slab: await slab() })}`);
  check(await page.evaluate(() => !$("#slice-prev") && !$("#slice-next")), "no slice to step through");
  await shot("step-missed.png");
  await press("Space");
  let d = await doc();
  const missed = d.reviewed_regions.find((g) => g.step === "missed");
  check(!!missed && missed.area === 0 && !("slices_seen" in missed), `Nothing else missing keeps the area's missed box: ${JSON.stringify(missed)}`);

  // 3. Junctions: the junction of three, grey and coloured by depth, each arm's depth written; Q says can't tell
  t = await tasks();
  check(t.step === "junctions" && t.key === `j${JUNCTION}`, `the walk goes back to the junctions, the first task not done: ${JSON.stringify(t)}`);
  const card = await page.evaluate(() => ({ pictures: document.querySelectorAll("#task-card canvas").length, arms: document.querySelectorAll("#task-card .arm-z").length,
    can: /Can.t tell/.test($("#task-card .verdict").textContent) }));
  check(card.pictures === 2 && card.arms === 3 && card.can, `the junction is pictured twice, grey and by depth, its three arms' depths written, Can't tell offered: ${JSON.stringify(card)}`);
  await shot("step-junctions.png");
  // in the junctions step, the drawn vessel chosen by a click on the image, its two rims shown: a drag on one sets its
  // width at the drop, and + widens it a step, each a width set as the card sets one
  {
    const ends = await page.evaluate(([a, b]) => { const P = window.vascular.model().points, r = $("#mcv").getBoundingClientRect();
      return [P[a], P[b]].map(([x, y]) => [r.left + x, r.top + y]); }, [node([20, 140]), node([110, 140])]);
    const [a, b2] = ends, L = Math.hypot(b2[0] - a[0], b2[1] - a[1]), k = L / 90, n = [-(b2[1] - a[1]) / L, (b2[0] - a[0]) / L];
    const mid = [(a[0] + b2[0]) / 2, (a[1] + b2[1]) / 2];
    const none = await page.evaluate(() => window.vascular.model().rim);
    await page.mouse.click(...mid.map(Math.round)); await frames();
    const from = await page.evaluate(() => window.vascular.model().rim);
    check(none === null && Number.isFinite(from) && (await tasks()).step === "junctions", `a click on a vessel chooses it, its rims at its width, the junctions step kept: ${from}`);
    const out = (um) => [mid[0] + n[0] * um / 2 * k, mid[1] + n[1] * um / 2 * k].map(Math.round);
    const end = out(from + 2), meant = 2 * ((end[0] - mid[0]) * n[0] + (end[1] - mid[1]) * n[1]) / k;
    await page.mouse.move(...out(from)); await page.mouse.down(); await page.mouse.move(...end, { steps: 4 }); await page.mouse.up(); await frames();
    const w = edgeOf(await doc(), [20, 140], [110, 140]).width;
    check(Number.isFinite(from) && w?.how === "nudge" && Math.abs(w.um - meant) <= 0.25 && (await tasks()).step === "junctions",
      `in the junctions step a vessel's rim dragged sets its width, the step kept: ${JSON.stringify({ from, w, meant })}`);
    await press("Equal");
    const wider = edgeOf(await doc(), [20, 140], [110, 140]).width;
    check(wider?.how === "nudge" && Math.abs(wider.um - w.um - 0.25) < 1e-6 && (await tasks()).key === `j${JUNCTION}`,
      `+ widens the chosen vessel a step, the junction still asked: ${JSON.stringify({ w, wider })}`);
  }
  await page.mouse.click(vx, vy);
  await press("q");
  d = await doc();
  check((d.unclear_junctions ?? []).includes(JUNCTION) && !(d.checked_junctions ?? []).includes(JUNCTION), "Q keeps the junction as one nobody can tell");

  // 4. Vessels: each live vessel of the area, its width at half height beside the algorithm's
  t = await tasks();
  check(t.step === "vessels" && t.items === 5, `then the vessels, the five left: ${JSON.stringify(t)}`);
  const seen = new Set();
  const widthCard = () => page.evaluate(() => ({ key: window.vascular.tasks().key, measured: +($("#w-measured")?.dataset.um ?? NaN), estimate: $("#w-estimate")?.dataset.um ?? null,
    profile: !!$("#task-card svg.profile"), strip: !!$("#task-card canvas.strip") }));
  let wc = await widthCard();
  check(wc.profile && wc.strip && Number.isFinite(wc.measured), `the vessel's card: straightened, its profile, its width at half height: ${JSON.stringify(wc)}`);
  await shot("step-vessels.png");
  // on the image, the vessel's two rims at the card's width: a drag on one sets the width the card records, in its steps
  {
    const ends = await page.evaluate(([a, b]) => { const P = window.vascular.model().points, r = $("#mcv").getBoundingClientRect();
      return [P[a], P[b]].map(([x, y]) => [r.left + x, r.top + y]); }, [node([110, 40]), node([150, 15])]);
    const [a, b] = ends, L = Math.hypot(b[0] - a[0], b[1] - a[1]), k = L / Math.hypot(40, 25), n = [-(b[1] - a[1]) / L, (b[0] - a[0]) / L];
    // a pointer lands on whole pixels (Firefox reports no fraction of one), so the drag ends on one, and the width it
    // stands for is the one the card is to record: twice its distance from the vessel's line
    const mid = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2], out = (um) => [mid[0] + n[0] * um / 2 * k, mid[1] + n[1] * um / 2 * k].map(Math.round);
    const from = wc.measured, end = out(from + 2), meant = 2 * ((end[0] - mid[0]) * n[0] + (end[1] - mid[1]) * n[1]) / k - from;
    await page.mouse.move(...out(from)); await page.mouse.down(); await page.mouse.move(...end, { steps: 4 }); await page.mouse.up(); await frames();
    const said = await page.textContent("#w-um"), plus = +said.match(/\+ ([\d.]+)\)$/)?.[1];
    check(Math.abs(meant - 2) < 0.4 && Math.abs(plus - meant) <= 0.25, `a rim dragged 1 µm out widens the width the card records by 2 µm: ${said} from ${from}, the drag meaning ${meant.toFixed(2)}`);
    await page.click("#w-reset");
  }
  // in the walk's order, each by its middle top to bottom: the upper branch F, the 5 µm vessel + and F, the lower branch
  // Q, the 4 µm vessel J; the drawn one has its width from the junctions step
  const answered = [];
  for (const keys of [["f"], ["Equal", "f"], ["q"], ["j"]]) {
    wc = await widthCard();
    check(!seen.has(wc.key), `each vessel is asked once: ${wc.key}`);
    seen.add(wc.key); answered.push(wc);
    for (const key of keys) await press(key);
  }
  d = await doc();
  const upper = edgeOf(d, [110, 40], [150, 15]), wide = edgeOf(d, [20, 40], [110, 40]), lower = edgeOf(d, [110, 40], [150, 65]);
  const four = edgeOf(d, [20, 90], [110, 90]), drawn = edgeOf(d, [20, 140], [110, 140]);
  check(upper.width?.how === "measured" && Math.abs(upper.width.um - 3) <= .8, `F records the width at half height, near the true 3 µm: ${JSON.stringify(upper.width)}`);
  check(wide.width?.how === "nudge" && Math.abs(wide.width.um - (answered[1].measured + .25)) < 1e-6 && Math.abs(answered[1].measured - 5) <= .8,
    `+ then F records the half-height width, near the true 5 µm and not the estimate's 3, a step wider: ${JSON.stringify(wide.width)} from ${answered[1].measured}`);
  check(lower.width?.how === "unclear" && !("um" in lower.width), `Q records can't tell, with no µm: ${JSON.stringify(lower.width)}`);
  check(four.state === "rejected" && !four.width, `J declines the vessel: ${four.state}`);
  check(drawn.width?.how === "nudge", `the drawn vessel keeps the width its rim was dragged to: ${JSON.stringify(drawn.width)}`);

  // Back: B returns to the vessel answered before
  t = await tasks(); b = await button();
  check(t.step === "vessels" && b.text === "Area done" && !b.off, `every vessel answered, Area done is on: ${JSON.stringify({ t, b })}`);
  await press("b");
  t = await tasks();
  check(t.key === answered[3].key, `B goes back to the vessel answered last: ${t.key} vs ${answered[3].key}`);
  await press("j");
  check((await button()).text === "Area done", "the same answer again moves on");

  // Area done: the area kept and the walk moves to the next one
  await press("Space");
  d = await doc(); t = await tasks();
  check(d.reviewed_regions.some((g) => g.step === "area" && g.area === 0) && t.area === 1, `Space does the area and opens the next: ${JSON.stringify({ area: t.area })}`);

  // the export carries every answer, and still names the algorithm's widths unchecked
  const [dl] = await Promise.all([page.waitForEvent("download"), page.click("#analysis-dl")]);
  const out = JSON.parse(fs.readFileSync(await dl.path(), "utf8"));
  check((out.unclear_junctions ?? []).includes(JUNCTION) && out.reviewed_regions.some((g) => g.step === "missed") && out.edges.some((e) => e.width?.how === "measured")
    && ["r", "r_a", "r_b", "taper_known"].every((k) => out.unchecked?.includes(k)), "the export carries every answer, the estimates named unchecked");
  check(out.edges.every((x) => !x.width || !("um" in x.width) || x.width.um > 0), "no width is written as a zero");
} catch (err) {
  failed = true; console.error(err);
}
await browser.close(); site.close();
process.exit(failed ? 1 : 0);
