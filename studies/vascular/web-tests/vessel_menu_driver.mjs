// Drives the vascular study's page in a GT stage (web/) in headless Chromium against a stand-in worker (stand_in.mjs) whose
// Execute answers with a model drawn here. Checks req/vascular/truth/menu: in edit mode the view's right-click menu offers the
// answers only the tasks gave before, Keep and Reject on a low-confidence vessel, Junction, Can't tell and Take back the
// verdict on a junction, Agree with this width and Can't tell this width on any vessel, Nothing else missing in any area
// at any time, and Area done, each on what it fits alone, greyed saying why where it fits but does not apply now, each the GT action its card makes,
// one row of Edit History; in view mode it offers none of them, and, as req/vascular/model/correct has it, no edit of the model
// at all, by its menu, its A and D or a right-drag. Exits 1 on a failed check, 2 when it cannot run.
//   node studies/vascular/web-tests/vessel_menu_driver.mjs STUDIES
import { fromScratch } from "../../../web-tests/annotating.mjs";
import { SOFTWARE_3D } from "../../../web-tests/engine.mjs";
import { serve, atStage, drawnStack, STACK_PX } from "./stand_in.mjs";
import { vesselModel } from "./drawn_models.mjs";
import { openFromDrive } from "../../../web-tests/drive_open.mjs";
import { viewDrawn } from "../../../web-tests/page_frames.mjs";
import { pw, launch, check } from "../../../web-tests/harness.mjs";
import { world } from "../../../web-tests/world.mjs";

const [studies] = process.argv.slice(2);
// the field the stack's own size at 1 µm a pixel, walked in 2 × 2 areas: area 1, the top-left 60 µm square, holds
// every point, away from the view's edges and the panels over its corners
const model = vesselModel({ size: [STACK_PX, STACK_PX], nodes: [
  // a junction, for its verdicts on the menu
  [1, 30, 30],
  // the tips of its three branches
  [2, 14, 16], [3, 46, 16], [4, 30, 50],
  // the ends of a doubt
  [5, 14, 36], [6, 18, 48],
], edges: [
  // the junction's branches, each with a curve point of its own: the vessel the width card asks about first, another
  // vessel to answer from the menu while the card stays on its own, and the next the card asks about
  { id: 1, a: 1, b: 2, via: [{ x: 22, y: 22, z: 0, r: 2 }] }, { id: 2, a: 1, b: 3, via: [{ x: 38, y: 22, z: 0, r: 2 }] },
  { id: 3, a: 1, b: 4, via: [{ x: 30, y: 40, z: 0, r: 2 }] },
  // a low-confidence vessel, its curve point for Keep and Reject
  { id: 4, a: 5, b: 6, via: [{ x: 15, y: 42, z: 0, r: 2 }], doubt: true, confidence: 0.3 },
] });
const site = await serve(studies, model);

const browser = await launch(pw), w = world(browser, site.origin);
atStage(browser, "Develop");
let failed = false, page;
const ANSWERS = ["Keep", "Reject", "Junction", "Can't tell", "Take back the verdict", "Agree with this width", "Can't tell this width", "Nothing else missing", "Area done"];
const [W, H] = [model.size_px[0] * model.um_per_px, model.size_px[1] * model.um_per_px];

const tasks = () => page.evaluate(() => window.vascular.tasks());
const doc = () => page.evaluate(() => window.vascular.model().model);
// the panels floating over the view as it was last read, in the canvas's own pixels: a point under one is not clickable
let covers = [];
const shown = () => page.evaluate(() => {
  const c = $("#mcv").getBoundingClientRect();
  return { ...window.vascular.model(), covers: [...document.querySelectorAll("#image-view > .dock > div > *")].filter((e) => e.checkVisibility())
    .map((e) => e.getBoundingClientRect()).map((r) => [r.left - c.left, r.top - c.top, r.right - c.left, r.bottom - c.top]) };
}).then((m) => { covers = m.covers; return m; });
// how many actions of the user's the log holds, as Edit History counts them
const actions = () => page.evaluate(() => +(/\d+/.exec($("#eh-count").textContent)?.[0] ?? 0));
// Edit History's newest row, which folds actions of one kind in a row together
const latest = () => page.evaluate(() => document.querySelector("#eh-list .what")?.textContent.trim());
const menu = () => page.evaluate(() => (document.querySelector("#point-menu").hidden ? [] : [...document.querySelectorAll("#point-menu .item")].map((b) => ({ label: b.textContent, off: b.disabled, why: b.dataset.help }))));
// the view from straight above, drawn, and where its canvas sits on the page
const flat = async () => { await page.evaluate(() => { const v = window.shellForTests.viewer.three; v.S.rot = v.facing(0, 0); }); await viewDrawn(page); };
const canvas = () => page.evaluate(() => { const r = $("#mcv").getBoundingClientRect(); return [r.left, r.top, r.width, r.height]; });
// the menu at a point of the model, as the view last drew it
async function menuAt(id) {
  const [cx, cy] = await canvas(), [x, y] = (await shown()).points[id];
  await page.keyboard.press("Escape");
  await page.mouse.click(cx + x, cy + y, { button: "right" });
  return menu();
}
const item = (list, label) => list.find((x) => x.label === label);
async function choose(id, label) {
  const k = (await menuAt(id)).findIndex((x) => x.label === label);
  if (k < 0) throw new Error(`no ${label} on the menu at point ${id}`);
  await page.click(`#point-menu .item >> nth=${k}`);
}

try {
  const device = w.device().signedInAs(w.tagger("vascular")).with({ ...SOFTWARE_3D }).withEditHistoryShown().withStudy("vascular", { groundTruth: { areas: 4 } });
  page = await device.opens("vascular");
  await openFromDrive(page, { name: model.source, mimeType: "image/tiff", buffer: drawnStack(model) });
  await page.waitForFunction(() => !$("#run").disabled);
  await page.evaluate(() => { $("#notice").hidden = true; });

  // view mode: the model Start drew, none of the tasks' answers on its menu
  await fromScratch(page, "#run", { edit: false });
  await page.waitForFunction(() => !$("#vm-review").hidden && window.shellForTests.page.get("analysis") === "view");
  await flat();
  const [, , cw, ch] = await canvas();
  const onScreen = (p) => p && p[0] > 20 && p[0] < cw - 20 && p[1] > 20 && p[1] < ch - 20 && !covers.some(([l, t, r, b]) => p[0] > l - 8 && p[0] < r + 8 && p[1] > t - 8 && p[1] < b + 8);
  let s = await shown();
  // the menus at points on screen: in view mode no point is picked, only the lines, and on a line the menu has nothing
  // that fits, no edit of the model (req/shell/image/edits) and none of the tasks' answers
  const tried = Object.keys(s.kinds).filter((k) => onScreen(s.points[k])).slice(0, 8), viewLabels = [];
  for (const k of tried) viewLabels.push(...(await menuAt(k)).map((x) => x.label));
  check(tried.length === 8 && !viewLabels.length, `in view mode the menu offers nothing on the model, at ${tried.length} points: ${viewLabels}`);
  await page.keyboard.press("Escape");
  // a low-confidence vessel hovered: its A approves nothing in view mode, and a right-drag between two points connects nothing
  const before0 = JSON.stringify(await doc());
  const [vx, vy] = await canvas(), faded = Object.keys(s.kinds).find((k) => s.kinds[k] === "doubt-curve" && onScreen(s.points[k]));
  await page.mouse.move(vx + s.points[faded][0], vy + s.points[faded][1]);
  await page.keyboard.press("a");
  const [p0, p1] = Object.keys(s.kinds).filter((k) => onScreen(s.points[k]) && s.kinds[k].endsWith("-end")).map((k) => s.points[k]);
  await page.mouse.move(vx + p0[0], vy + p0[1]); await page.mouse.down({ button: "right" });
  await page.mouse.move(vx + (p0[0] + p1[0]) / 2, vy + (p0[1] + p1[1]) / 2, { steps: 4 }); await page.mouse.move(vx + p1[0], vy + p1[1], { steps: 4 });
  await page.mouse.up({ button: "right" });
  await page.keyboard.press("Escape");
  check(JSON.stringify(await doc()) === before0 && !(await page.evaluate(() => $("#eh-count").textContent)), "in view mode neither A on a faded vessel nor a right-drag between points edits the model");

  // edit mode, the stack in four areas, the first open
  await page.click("#edit-mode");
  await page.waitForFunction(() => document.documentElement.hasAttribute("data-annotating") && $("#busy").hidden
    && window.vascular.tasks().area === 0 && window.vascular.tasks().focused);
  await page.selectOption("#gt-areas", "2");
  await flat();
  const inArea = (n, margin = 10) => n.x > margin && n.x < W / 2 - margin && n.y > margin && n.y < H / 2 - margin;
  s = await shown();
  const ids = Object.keys(s.kinds), n0 = await actions();

  // a low-confidence vessel's curve point: Keep and Reject, no junction's answer, Area done greyed
  const bend = ids.find((k) => s.kinds[k] === "doubt-curve" && onScreen(s.points[k]) && inArea(s.at[k]));
  check(!!bend, "a low-confidence vessel's curve point in the area, on screen");
  let m = await menuAt(bend);
  check(item(m, "Keep")?.off === false && item(m, "Reject")?.off === false && !item(m, "Junction") && !item(m, "Take back the verdict") && item(m, "Area done")?.off && !!item(m, "Area done").why,
    `in edit mode the menu lists the answers that fit, Keep and Reject on a low-confidence vessel, no junction's, Area done greyed with why: ${JSON.stringify(m.slice(-6))}`);
  const via = (d, id) => d.edges.find((e) => e.via?.some((p) => Math.hypot(p.x - s.at[id].x, p.y - s.at[id].y) < 1e-6 && p.z === s.at[id].z));
  await choose(bend, "Keep");
  let d = await doc();
  check(via(d, bend)?.verdict === "accepted" && await actions() === n0 + 1 && /^Approved /.test(await latest()), `Keep is the card's: the vessel accepted, one GT action: ${via(d, bend)?.state}, ${await latest()}`);
  await choose(bend, "Reject");
  d = await doc();
  check(via(d, bend)?.verdict === "rejected" && await actions() === n0 + 2 && /^Declined /.test(await latest()), `Reject is the card's: the vessel declined, one GT action: ${via(d, bend)?.state}, ${await latest()}`);

  // a junction of the area: Junction, Take back the verdict and Can't tell
  s = await shown();
  const j = (await tasks()).junctions.map((x) => x.key.slice(1)).find((k) => onScreen(s.points[k]));
  check(!!j, "a junction of the area on screen");
  m = await menuAt(j);
  check(!item(m, "Junction").off && !item(m, "Can't tell").off && item(m, "Take back the verdict").off && !item(m, "Keep"),
    `on a junction not yet judged, Junction and Can't tell: ${JSON.stringify(m.slice(-6))}`);
  await choose(j, "Junction");
  check((await doc()).checked_junctions?.includes(+j) && await actions() === n0 + 3 && await latest() === "Found a junction right", `Junction marks it found right: ${await latest()}`);
  m = await menuAt(j);
  check(item(m, "Junction").off && !item(m, "Take back the verdict").off, `judged, it offers Take back the verdict: ${JSON.stringify(m.slice(-6))}`);
  await choose(j, "Take back the verdict");
  check(!(await doc()).checked_junctions?.includes(+j) && await actions() === n0 + 4 && /^(Took back a junction verdict|Judged 2 junctions)$/.test(await latest()), `Take back the verdict takes it back: ${await latest()}`);
  await choose(j, "Can't tell");
  check((await doc()).unclear_junctions?.includes(+j) && await actions() === n0 + 5 && await latest() === "Said a junction can't be told", `Can't tell marks it unclear: ${await latest()}`);

  // Area done: greyed until every step of the area is done, then the area done and the walk on to the next
  m = await menuAt(j);
  check(item(m, "Area done").off && !!item(m, "Area done").why, `Area done is greyed while a step of the area is open: ${JSON.stringify(item(m, "Area done"))}`);
  await page.keyboard.press("Escape");
  await page.evaluate(() => { for (let k = 0; k < 200 && window.vascular.tasks().step === "doubts"; k++) document.querySelector("#task-card .verdict .no").click(); });
  await page.evaluate(() => { for (let k = 0; k < 200 && window.vascular.tasks().step === "junctions"; k++) document.querySelector("#task-card .verdict .yes").click(); });

  // the Missed step's Nothing else missing: one answer, offered at once, its button's action, the walk on to the vessels
  check((await tasks()).step === "missed", `the walk is on the Missed step: ${(await tasks()).step}`);
  s = await shown();
  const anyIn = () => ids.find((k) => s.points[k] && onScreen(s.points[k]) && s.at[k] && inArea(s.at[k]));
  m = await menuAt(anyIn());
  check(!item(m, "Nothing else missing")?.off, `Nothing else missing is offered at once, with no slice to step through: ${JSON.stringify(m.slice(-3))}`);
  await page.keyboard.press("Escape");
  let n1 = await actions();
  await choose(anyIn(), "Nothing else missing");
  d = await doc();
  check(d.reviewed_regions?.filter((g) => g.step === "missed").length === 1 && (await tasks()).step === "vessels" && await actions() === n1 + 1 && await latest() === "Nothing else missing in area 1",
    `Nothing else missing is the step's button: the area's look recorded, one GT action, the walk on to the vessels: ${(await tasks()).step}, ${await latest()}`);

  // the width card's Agree and Can't tell, on the vessel it asks about as its card gives them, and on any other vessel too
  // the file's edge holding the vessel an item's key names, by its first segment ("v" and the segment's id)
  const edgeOf = (d, key) => d.edges.find((x) => x.segment_ids?.includes(+key.slice(1)));
  // a point inside the file's edge, on screen
  const insideOf = (e) => Object.keys(s.at).find((k) => onScreen(s.points[k]) && s.kinds[k]?.endsWith("-curve")
    && e.via.some((p) => Math.hypot(p.x - s.at[k].x, p.y - s.at[k].y) < 1e-6 && p.z === s.at[k].z));
  // a point inside the vessel the card asks about, on screen; the card answered by its own button until one has such a point
  const pointOfAsked = async () => {
    for (let k = 0; k < 400; k++) {
      const key = (await tasks()).key;
      if (!key) return null;
      await flat(); s = await shown();
      const e = edgeOf(s.model, key), p = e && insideOf(e);
      if (p != null) return { key, p, e };
      await page.evaluate(() => document.querySelector("#task-card .verdict .yes").click());
    }
    return null;
  };
  let asked = await pointOfAsked();
  check(!!asked, "a vessel the width card asks about, with a point of its own on screen");
  m = await menuAt(asked.p);
  check(!item(m, "Agree with this width").off && !item(m, "Can't tell this width").off && item(m, "Nothing else missing").off,
    `on the vessel the width card asks about, Agree with this width and Can't tell this width: ${JSON.stringify(m.slice(-4))}`);
  // the widths a person said at an edge's curve points
  const saidOn = (e) => (e?.via ?? []).map((p) => p.width ?? null);
  const otherEdge = s.model.edges.find((x) => x !== asked.e && x.verdict !== "rejected" && insideOf(x) && saidOn(x).every((w) => !w));
  const mo = await menuAt(insideOf(otherEdge));
  check(!item(mo, "Agree with this width").off && !item(mo, "Can't tell this width").off,
    `on another vessel they are offered too: ${JSON.stringify(mo.slice(-4))}`);
  await page.keyboard.press("Escape");
  n1 = await actions();
  await choose(insideOf(otherEdge), "Can't tell this width");
  check(saidOn((await doc()).edges.find((x) => JSON.stringify(x.segment_ids) === JSON.stringify(otherEdge.segment_ids))).every((w) => w?.how === "unclear") && await actions() === n1 + 1 && (await tasks()).key === asked.key,
    `Can't tell this width on another vessel sets that vessel's width, the card still on its own: ${(await tasks()).key}`);
  const said = await page.evaluate(() => JSON.parse($("#w-um").dataset.um));
  n1 = await actions();
  await choose(asked.p, "Agree with this width");
  const got = edgeOf(await doc(), asked.key);
  check(got.via.length > 0 && got.via.every((p) => p.width?.um != null && Math.abs(p.width.um - said[p.id]) < 0.01) && await actions() === n1 + 1
    && /^Set (a width: |the widths at |\d+ widths$)/.test(await latest()) && (await tasks()).key !== asked.key,
    `Agree with this width is the card's Agree: the width it shows at each point set, one GT action, the walk on: ${JSON.stringify(saidOn(got))} for ${JSON.stringify(said)}, ${await latest()}`);
  asked = await pointOfAsked();
  check(!!asked, "a next vessel the width card asks about, with a point of its own on screen");
  n1 = await actions();
  await choose(asked.p, "Can't tell this width");
  const width = saidOn(edgeOf(await doc(), asked.key));
  check(width.length > 0 && width.every((w) => w?.how === "unclear") && await actions() === n1 + 1 && /^(Said can't tell of a width|Set \d+ widths)$/.test(await latest()) && (await tasks()).key !== asked.key,
    `Can't tell this width is the card's Can't tell: one GT action, the walk on: ${JSON.stringify(width)}, ${await latest()}`);
  await page.evaluate(() => { for (let k = 0; k < 400 && window.vascular.tasks().key; k++) document.querySelector("#task-card .verdict .yes").click(); });
  check(!(await page.evaluate(() => $("#area-ok").disabled || $("#area-ok").hidden)), "every step of the area done by its cards");
  await flat();
  s = await shown();
  const inside = ids.find((k) => s.points[k] && onScreen(s.points[k]) && s.at[k] && inArea(s.at[k]));
  const before = await actions();
  await choose(inside, "Area done");
  d = await doc();
  check(d.reviewed_regions?.filter((g) => g.step === "area").length === 1 && (await tasks()).area === 1 && await actions() === before + 1 && await latest() === "Area 1 done",
    `Area done does the area, as its button does, and the walk goes on: ${JSON.stringify(d.reviewed_regions?.map((g) => g.step))}, area ${(await tasks()).area}, ${await latest()}`);
} catch (e) {
  failed = true; console.error(e);
}
await browser.close(); site.close();
process.exit(failed ? 1 : 0);
