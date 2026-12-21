// Drives the vascular study's page in a GT stage in headless Chromium against the stand-in worker (stand_in.mjs), on a
// stack drawn here with vessels of known widths: req/vascular/truth/tasks, req/vascular/truth/widths and
// req/vascular/truth/keys. The first area's four tasks, each listed and open at any time, in any order: a faint vessel
// rejected (J); Missed opened before the junctions and Nothing else missing (Space) given at once, one answer; a junction
// nobody can tell (Q), and in that step a vessel clicked on the image opening its width, a dot on its rim dragged, its
// points stepped together (+) and a point chosen and stepped alone (+), agreed (F); then each vessel's width: agreed at half height
// (F), stepped and agreed (+, F), can't tell (Q), a vessel not a vessel (J); Area done (Space) moves on, and the export
// carries every answer.
// Exits 1 on a failed check, 2 when it cannot run.
//   node studies/vascular/web-tests/vessel_steps_driver.mjs STUDIES [SHOTS_DIR]
import { fromScratch } from "../../../web-tests/annotating.mjs";
import { fileURLToPath } from "node:url";
import fs from "node:fs";
import path from "node:path";

import { serve, atStage } from "./stand_in.mjs";
import { openFromDrive } from "../../../web-tests/drive_open.mjs";
import { frames as framesOf } from "../../../web-tests/page_frames.mjs";
import { pw, launch, check } from "../../../web-tests/harness.mjs";
import { world } from "../../../web-tests/world.mjs";
import { parseModel } from "../../../web/models/model_file.js";
import { readHistory } from "../../../web/models/truth_actions.js";
import { COLUMNS } from "../web/model/gt_actions.js";
import { image } from "../../../web-tests/images.mjs";
import { LOAD } from "../../../web-tests/deadlines.mjs";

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
    ...(l.drawn ? { drawn: true } : { ...(l.faint && { faint: true }), probability: l.faint ? .3 : .9 }) })),
  reviewed_regions: [],
};
model.nodes = [...at.values()].map((n) => ({ ...n, r: 1.5 }));
const JUNCTION = node([110, 40]);
const site = await serve(studies, model);

const browser = await launch(pw), w = world(browser, site.origin);
atStage(browser, "Develop");
let failed = false;
const device = w.device().signedInAs(w.tagger("vascular")).with({ deviceScaleFactor: 1, acceptDownloads: true }).withStudy("vascular", { groundTruth: { areas: 4 } });
let page;

const tasks = () => page.evaluate(() => window.vascular.tasks());
const doc = () => page.evaluate(() => window.vascular.model().model);
const frames = () => framesOf(page);
const button = () => page.evaluate(() => ({ text: $("#area-ok").firstChild.textContent.trim(), off: $("#area-ok").disabled, shown: !$("#area-ok").hidden }));
const edgeOf = (d, a, b) => d.edges.find((e) => (Math.hypot(d.nodes.find((n) => n.id === e.a).x - a[0], d.nodes.find((n) => n.id === e.a).y - a[1]) < 1
  && Math.hypot(d.nodes.find((n) => n.id === e.b).x - b[0], d.nodes.find((n) => n.id === e.b).y - b[1]) < 1)
  || (Math.hypot(d.nodes.find((n) => n.id === e.b).x - a[0], d.nodes.find((n) => n.id === e.b).y - a[1]) < 1
  && Math.hypot(d.nodes.find((n) => n.id === e.a).x - b[0], d.nodes.find((n) => n.id === e.a).y - b[1]) < 1));
// the width a person said at the model's point at xy, an end of a vessel
const widthAt = (d, xy) => d.nodes.find((n) => Math.hypot(n.x - xy[0], n.y - xy[1]) < 1)?.width ?? null;
const pointAt = (d, xy) => d.nodes.find((n) => Math.hypot(n.x - xy[0], n.y - xy[1]) < 1)?.id;
const view = () => page.evaluate(() => { const v = window.vascular.model(), r = $("#mcv").getBoundingClientRect();
  return { rim: v.rim, dots: v.dots.map((d) => ({ ...d, at: [r.left + d.at[0], r.top + d.at[1]] })), points: Object.fromEntries(Object.entries(v.points).map(([k, [x, y]]) => [k, [r.left + x, r.top + y]])) }; });
// a dot of point id dragged by um µm out from its point, the screen's px per µm k: the width that drag stands for
async function dragDot(id, um, k) {
  const v = await view(), dot = v.dots.find((x) => x.id === id), c = v.points[id], L = Math.hypot(dot.at[0] - c[0], dot.at[1] - c[1]);
  const end = [dot.at[0] + (dot.at[0] - c[0]) / L * um * k, dot.at[1] + (dot.at[1] - c[1]) / L * um * k].map(Math.round);
  await page.mouse.move(...dot.at.map(Math.round)); await page.mouse.down(); await page.mouse.move(...end, { steps: 4 }); await page.mouse.up(); await frames();
  return 2 * Math.hypot(end[0] - c[0], end[1] - c[1]) / k;
}
const widthCard = () => page.evaluate(() => ({ key: window.vascular.tasks().key, measured: JSON.parse($("#w-measured")?.dataset.um ?? "[]"),
  now: JSON.parse($("#w-um")?.dataset.um ?? "{}"), profile: !!$("#task-card svg"), strip: !!$("#task-card canvas") }));
const shot = async (name) => { if (shots) { await frames(); await page.screenshot({ path: path.join(shots, name) }); } };
const press = async (k) => { await page.keyboard.press(k); await frames(); };

try {
  page = await device.opens("vascular");
  page.setDefaultTimeout(LOAD);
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
  // the faint vessel clicked on the image, the Vessels step on, opens the Doubts step at it (req/shell/ground-truth/selection)
  {
    const d = await doc(), P = (await view()).points, a = P[pointAt(d, [40, 115])], b = P[pointAt(d, [100, 115])];
    await page.mouse.click(Math.round((a[0] + b[0]) / 2), Math.round((a[1] + b[1]) / 2)); await frames();
    const t = await tasks();
    check(t.step === "doubts" && t.key === `v${edgeOf(d, [40, 115], [100, 115]).segment_ids[0]}` && await page.evaluate(() => $("#point-menu").hidden),
      `a doubt clicked on the image is the Doubts step's item, no menu over it: ${JSON.stringify(t)}`);
  }
  await page.click('#gt-tasks .gt-steps button[data-step="vessels"]');
  await page.click('#gt-tasks .gt-steps button[data-step="doubts"]');
  await page.mouse.click(vx, vy);
  check((await tasks()).step === "doubts", "and Doubts picked again shows the doubt");
  await shot("step-doubts.png");
  // the keyboard on the Doubts step: its button redrawn done keeps it (req/shell/kept-lists)
  await page.focus('#gt-tasks .gt-steps button[data-step="doubts"]');
  await page.evaluate(() => { window.__step = document.activeElement; });
  await press("j");
  check(edgeOf(await doc(), [40, 115], [100, 115]).verdict === "rejected", "J rejects the faint vessel");
  const kept = await page.evaluate(() => ({ same: window.__step.isConnected && document.activeElement === window.__step,
    done: window.__step.classList.contains("done"), text: window.__step.textContent, active: document.activeElement?.outerHTML.slice(0, 80) }));
  check(kept.same && kept.done, `the Doubts step's button, done now, is the same button and keeps the keyboard: ${JSON.stringify(kept)}`);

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
  // in the junctions step, the drawn vessel clicked on the image opens its task at it (req/shell/ground-truth/selection):
  // the Vessels step on its card, its two rims through its two points' widths, a dot at each; a dot dragged steps that
  // point's width on the card, + every point a step, and a dot clicked chooses its point, which + then widens alone; F
  // records them, each point a width set. The junction clicked on the image is then the one asked again
  {
    let d = await doc();
    const A = pointAt(d, [20, 140]), B = pointAt(d, [110, 140]), key = `v${edgeOf(d, [20, 140], [110, 140]).segment_ids[0]}`;
    const ends = (await view()).points, k = Math.hypot(ends[B][0] - ends[A][0], ends[B][1] - ends[A][1]) / 90;
    const mid = [(ends[A][0] + ends[B][0]) / 2, (ends[A][1] + ends[B][1]) / 2];
    const none = (await view()).rim;
    await page.mouse.click(...mid.map(Math.round)); await frames();
    let v = await view(), t = await tasks();
    check(none === null && t.area === 0 && t.step === "vessels" && t.key === key && v.rim?.length === 2 && v.rim.every((p) => Number.isFinite(p.um)) && v.dots.filter((x) => [A, B].includes(x.id)).length === 4,
      `a click on a vessel in the junctions step opens the Vessels step at it, its rims through its points' widths, a dot on each rim at each point: ${JSON.stringify({ t, rim: v.rim })}`);
    const card = async () => (await widthCard()).now;
    const from = await card(), meant = await dragDot(A, 2, k);
    let now = await card();
    check(Math.abs(now[A] - meant) <= 0.25 && now[B] === from[B] && !widthAt(await doc(), [20, 140]), `a dot dragged steps its point's width on the card alone, nothing recorded yet: ${JSON.stringify({ from, now, meant })}`);
    await press("Equal");
    const wider = await card();
    check(Math.abs(wider[A] - now[A] - 0.25) < 1e-6 && Math.abs(wider[B] - now[B] - 0.25) < 1e-6, `+ with no point chosen widens every point of the vessel a step: ${JSON.stringify(wider)}`);
    const dot = (await view()).dots.find((x) => x.id === B);
    await page.mouse.click(...dot.at.map(Math.round)); await frames();
    check((await tasks()).point === B && (await view()).dots.filter((x) => x.chosen).every((x) => x.id === B), "a dot clicked chooses its point");
    await press("Equal");
    now = await card();
    check(now[A] === wider[A] && Math.abs(now[B] - wider[B] - 0.25) < 1e-6, `+ widens the chosen point alone: ${JSON.stringify({ wider, now })}`);
    await press("f");
    d = await doc();
    check([widthAt(d, [20, 140]), widthAt(d, [110, 140])].every((w) => w?.how === "nudge") && Math.abs(widthAt(d, [110, 140]).um - now[B]) < UM / 1000,
      `F records each point's width as stepped: ${JSON.stringify([widthAt(d, [20, 140]), widthAt(d, [110, 140])])}`);
    const J = (await view()).points[JUNCTION];
    await page.mouse.click(...J.map(Math.round)); await frames();
    t = await tasks();
    check(t.step === "junctions" && t.key === `j${JUNCTION}`, `the junction clicked on the image, in the vessels step, is the one asked: ${JSON.stringify(t)}`);
  }
  await page.mouse.click(vx, vy);
  await press("q");
  d = await doc();
  check((d.unclear_junctions ?? []).includes(JUNCTION) && !(d.checked_junctions ?? []).includes(JUNCTION), "Q keeps the junction as one nobody can tell");

  // 4. Vessels: each live vessel of the area, its width at half height beside the algorithm's
  t = await tasks();
  check(t.step === "vessels" && t.items === 5, `then the vessels, the five left: ${JSON.stringify(t)}`);
  const seen = new Set();
  let wc = await widthCard();
  check(!wc.profile && !wc.strip && wc.measured.length === 1 && Number.isFinite(wc.measured[0]),
    `the vessel's card: its one point's width at half height, the vessel neither straightened nor its brightness drawn: ${JSON.stringify(wc)}`);
  await shot("step-vessels.png");
  // on the image, the card's vessel with a dot at its one point (a tip; its other end is the junction): a dot dragged sets
  // the width the card records there, in its steps
  {
    const d = await doc(), tip = pointAt(d, [150, 15]), J = pointAt(d, [110, 40]), P = (await view()).points;
    const k = Math.hypot(P[tip][0] - P[J][0], P[tip][1] - P[J][1]) / Math.hypot(40, 25);
    check((await view()).dots.every((x) => x.id === tip), "the junction has no dot: a vessel's width there is its nearest point's");
    const from = wc.measured[0], meant = await dragDot(tip, 2, k);
    const now = (await widthCard()).now[tip];
    check(Math.abs(meant - from - 4) < 0.4 && Math.abs(now - meant) <= 0.25, `a dot dragged 2 µm out widens the width the card records there by 4 µm: ${now} from ${from}, the drag meaning ${meant.toFixed(2)}`);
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
  const upper = widthAt(d, [150, 15]), wide = widthAt(d, [20, 40]), lower = widthAt(d, [150, 65]);
  const four = edgeOf(d, [20, 90], [110, 90]), drawn = [widthAt(d, [20, 140]), widthAt(d, [110, 140])];
  check(upper?.how === "measured" && Math.abs(upper.um - 3) <= .8, `F records the width at half height at the vessel's point, near the true 3 µm: ${JSON.stringify(upper)}`);
  check(wide?.how === "nudge" && Math.abs(wide.um - (answered[1].measured[0] + .25)) < UM / 1000 && Math.abs(answered[1].measured[0] - 5) <= .8,
    `+ then F records the half-height width, near the true 5 µm and not the estimate's 3, a step wider: ${JSON.stringify(wide)} from ${answered[1].measured}`);
  check(lower?.how === "unclear" && !("um" in lower), `Q records can't tell, with no µm: ${JSON.stringify(lower)}`);
  check(four.verdict === "rejected" && !widthAt(d, [20, 90]), `J declines the vessel: ${four.verdict}`);
  check(drawn.every((w) => w?.how === "nudge"), `the drawn vessel keeps the widths its points were set to: ${JSON.stringify(drawn)}`);
  check(!widthAt(d, [110, 40]), "the junction carries no width");

  t = await tasks(); b = await button();
  check(t.step === "vessels" && b.text === "Tile done" && !b.off, `every vessel answered, Area done is on: ${JSON.stringify({ t, b })}`);

  // Area done: the area kept and the walk moves to the next one
  await press("Space");
  d = await doc(); t = await tasks();
  check(d.reviewed_regions.some((g) => g.step === "area" && g.area === 0) && t.area === 1, `Space does the area and opens the next: ${JSON.stringify({ area: t.area })}`);

  // the export is the model: the area done and the widths agreed on its points; a junction nobody could tell is the history's
  const [dl] = await Promise.all([page.waitForEvent("download"), page.click("#analysis-dl")]);
  const out = parseModel(fs.readFileSync(await dl.path(), "utf8"));
  const said = await readHistory(out.history, { columns: COLUMNS }), widths = said.filter((a) => a.type === "width").flatMap((a) => a.points);
  check(Object.keys(out).sort().join() === "history,image,links,nodes,study" && said.filter((a) => a.type === "checked" && a.kind === "area").length === 1
    && said.some((a) => a.type === "unclear" && a.node === JUNCTION) && widths.some((w) => w.length === 2) && widths.some((w) => w[2] === "unclear" && w[1] == null),
    `the export is the graph alone; the area done, the widths agreed, and each can't tell are its history's: ${Object.keys(out).sort()}`);
  check(out.nodes.every((n) => n.length === 4 || n[4] > 0), "no width is written as a zero");
} catch (err) {
  failed = true; console.error(err);
}
await browser.close(); site.close();
process.exit(failed ? 1 : 0);
