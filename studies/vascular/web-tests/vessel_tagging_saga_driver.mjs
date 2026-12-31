// The saga of one stack's ground truth on the vascular study's page, in headless Chromium against a stand-in worker
// (stand_in.mjs) whose Execute answers with a model drawn here: a tagger runs the algorithm, looks at its model in every
// view, then corrects it and answers for it tile by tile, the first tile by its cards, the second by keys and clicks, the
// third by the right-click menu, until one is left. Each act is followed by what the page shows and what the model then
// holds.
//   node studies/vascular/web-tests/vessel_tagging_saga_driver.mjs STUDIES
// How it works: besides a person's acts, it reaches into the page: it reads the views' pixels off copies of their
// canvases (the stack hidden, flattened, an area done or not), watches the busy veil lift with a MutationObserver, sets the
// 3D view's turn and the study's base model through their test surfaces, zooms and fits the 2D viewer, sends a key itself
// where it asks whether the page kept it, and clicks through a step's verdicts in a loop inside the page. Its device draws
// the 3D view at a quarter of the pixels, which is all its brightness and its places need. A check that fails is told and
// the story goes on; a step that cannot be made ends it.
import { fromScratch, openFromDrive, frames as framesOf, viewDrawn, idle, scripted, animated, check, image, look, act }
  from "../../../web-tests/world.mjs";
import { ENGINE } from "../../../web-tests/engine.mjs";
import { vascularWorld, vascularModel, vascularTasks, untilTasks, ALGORITHMS, legend, legendKeys } from "./stand_in.mjs";
import { vesselModel } from "./drawn_models.mjs";

const [studies] = process.argv.slice(2);
const chapter = (said) => console.log(`-- ${said}`);
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);

// ---- the stack and its model: a field of four tiles, 120 µm square each at 0.5 µm a pixel, four slices, each vessel wholly
// inside its tile and drawn as a bright line; the second tile's of known widths, which the algorithm's estimates miss
const UM = 0.5, SIDE = 480, TILE = SIDE * UM / 2, Z = 4, FOCUS = 2;
const bend = (x, y) => ({ x, y, z: FOCUS, r: 2 });
const point = (id, x, y, r = 2) => [id, x, y, FOCUS, r];
// the first tile, for the cards: two junctions, the first the point whose handle is dragged; with the two the tagger
// makes, a tip dropped on a curve point and a drawn vessel joined to one, four to judge: one found right, one split, one
// clicked on the view, and one left
const cards = { nodes: [point(1, 36, 40), point(2, 80, 80),
  // the tips of their other branches, the first dropped on another vessel's curve point
  point(3, 60, 24), point(4, 104, 28), point(5, 28, 104), point(6, 16, 58),
  // the ends of two doubts, one rejected with its card sliding and one with animations off
  point(7, 84, 104), point(8, 112, 108), point(9, 96, 56), point(10, 112, 68),
], edges: [
  // the tip to drop, and the vessel with the curve point it drops on, near it
  { id: 1, a: 1, b: 3 }, { id: 2, a: 2, b: 4, via: [bend(84, 40)] },
  // the vessel with the curve point, away from every other, a drawn vessel is joined to
  { id: 3, a: 2, b: 5, via: [bend(52, 96)] }, { id: 4, a: 1, b: 6 },
  // a vessel between the junctions with three curve points, its segments long enough on screen to split
  { id: 5, a: 1, b: 2, via: [bend(47, 50), bend(58, 60), bend(69, 70)] },
  // the doubts, the first's curve point the low-confidence bend taken out of its line
  { id: 6, a: 7, b: 8, via: [bend(98, 96)], doubt: true, confidence: 0.3 }, { id: 7, a: 9, b: 10, doubt: true, confidence: 0.3 },
] };
// the second, for the keys: three straight vessels 5, 4 and 3 µm wide, the last one drawn by a person; the 5 µm one ends in
// a junction with two branches 3 µm wide; two more junctions, for F and J; and two doubts
const at2 = { left5: [134, 27], junction: [194, 27], up: [221, 10], down: [221, 44], left4: [134, 60], right4: [194, 60], left3: [134, 94], right3: [194, 94],
  doubtL: [147, 77], doubtR: [187, 77] };
const keyed = { nodes: [point(20, ...at2.left5, 1.5), point(21, ...at2.junction, 1.5), point(22, ...at2.up, 1.5), point(23, ...at2.down, 1.5),
  point(24, ...at2.left4), point(25, ...at2.right4), point(26, ...at2.left3), point(27, ...at2.right3), point(28, ...at2.doubtL, 1.5), point(29, ...at2.doubtR, 1.5),
  point(30, 216, 66), point(31, 206, 56), point(32, 228, 58), point(34, 216, 98), point(35, 206, 90), point(36, 228, 90), point(37, 216, 112),
  point(38, 140, 108), point(39, 170, 112),
], edges: [
  { id: 20, a: 20, b: 21, wide: 5 }, { id: 21, a: 21, b: 22, wide: 3 }, { id: 22, a: 21, b: 23, wide: 3 }, { id: 23, a: 24, b: 25, wide: 4 },
  { id: 24, a: 26, b: 27, wide: 3, drawn: true }, { id: 25, a: 28, b: 29, wide: 3, faint: true, doubt: true, confidence: 0.3 },
  { id: 26, a: 30, b: 31 }, { id: 27, a: 30, b: 32 }, { id: 28, a: 30, b: 34 }, { id: 29, a: 34, b: 35 }, { id: 30, a: 34, b: 36 }, { id: 31, a: 34, b: 37 },
  { id: 32, a: 38, b: 39, faint: true, doubt: true, confidence: 0.3 },
] };
// the third, below the second as the walk turns back, for the menu: a junction's three branches, each with a curve point of its own: the vessel the width card asks
// about first, another to answer from the menu while the card stays on its own, and the next the card asks about; and a doubt
const menued = { nodes: [point(40, 180, 180), point(41, 148, 152), point(42, 212, 152), point(43, 180, 220), point(44, 148, 192), point(45, 156, 216)], edges: [
  { id: 40, a: 40, b: 41, via: [bend(164, 164)] }, { id: 41, a: 40, b: 42, via: [bend(196, 164)] }, { id: 42, a: 40, b: 43, via: [bend(180, 200)] },
  { id: 43, a: 44, b: 45, via: [bend(150, 204)], doubt: true, confidence: 0.3 },
] };
// the fourth, which the tagger leaves: a vessel and a doubt, answered by nothing
const left = { nodes: [point(50, 20, 140), point(51, 100, 150), point(52, 30, 200), point(53, 100, 220)], edges: [{ id: 50, a: 50, b: 51 }, { id: 51, a: 52, b: 53, doubt: true, confidence: 0.3 }] };
const parts = [cards, keyed, menued, left], places = new Map(parts.flatMap((p) => p.nodes).map(([id, x, y]) => [id, [x, y]]));
const lines = parts.flatMap((p) => p.edges).flatMap(({ a, b, via = [], wide = 3, faint }) => {
  const ps = [places.get(a), ...via.map((p) => [p.x, p.y]), places.get(b)];
  return ps.slice(1).map((p, k) => ({ a: ps[k], b: p, wide, faint }));
});
const away = ([px, py], [ax, ay], [bx, by]) => {
  const dx = bx - ax, dy = by - ay, t = Math.max(0, Math.min(1, ((px - ax) * dx + (py - ay) * dy) / (dx * dx + dy * dy)));
  return Math.hypot(px - ax - t * dx, py - ay - t * dy);
};
const lit = new Uint8Array(SIDE * SIDE);
for (const { a, b, wide, faint } of lines) {
  const from = (k) => Math.max(0, Math.floor((Math.min(a[k], b[k]) - wide) / UM)), to = (k) => Math.min(SIDE - 1, Math.ceil((Math.max(a[k], b[k]) + wide) / UM));
  for (let y = from(1); y <= to(1); y++) for (let x = from(0); x <= to(0); x++)
    if (away([(x + .5) * UM, (y + .5) * UM], a, b) <= wide / 2) lit[y * SIDE + x] = Math.max(lit[y * SIDE + x], faint ? 90 : 220);
}
const model = vesselModel({ nodes: parts.flatMap((p) => p.nodes), edges: parts.flatMap((p) => p.edges).map(({ wide, ...e }) => e), size: [SIDE, SIDE], slices: Z, um_per_px: UM });
const drawn = (name, slices) => image.tiff(name, { width: SIDE, height: SIDE, planes: slices, bps: 1, resolution: Array(2).fill([1e6, Math.round(UM * 1e6)]),
  description: `ImageJ=1.54f\nimages=${slices}\nslices=${slices}\nunit=micron\n`,
  value: (z, x, y) => { const v = lit[y * SIDE + x]; return !v ? 12 : slices === 1 || Math.abs(z - FOCUS) <= 1 ? v : 30; } });
const stack = drawn(model.source, Z);

const w = await vascularWorld({ studies, model, stage: "Develop" });
// the z-step the owner set in Study Setup (req/setup/z-step), for stacks whose file records none
w.studyFolder("vascular").saysStudy({ spacing: { um: 1, by: "the owner" } });
// edits kept on the device before Edit History, under a key of the study's own
const OLD_EDITS = "mv-model:abc123";
const device = w.device().signedInAs(w.tagger("vascular")).with({ deviceScaleFactor: 0.25 }).withEditHistoryShown().keeps({ [OLD_EDITS]: JSON.stringify({ edits: 2, model }) })
  .withStudy("vascular", { groundTruth: { areas: 4, ring: "#00ff00" } });
let page;

// ---- what the page shows
const tasks = () => vascularTasks(page);
const doc = async () => (await vascularModel(page)).model;
const frames = () => framesOf(page);
const flat = async () => { await look(page, () => { const v = window.shellForTests.viewer.three; v.S.rot = v.facing(0, 0); }); await viewDrawn(page); };
const canvas = () => look(page, () => { const r = $("#mcv").getBoundingClientRect(); return [r.left, r.top, r.width, r.height]; });
// the 3D view's brightness, the whole stack in view from above: its mean over every pixel of red, green and blue
const brightness = async () => {
  await look(page, () => { const v = window.shellForTests.viewer.three; Object.assign(v.S, { rot: v.facing(0, 0), dist: v.FIT_DIST, pivot: [0, 0, 0], clip: null }); });
  await viewDrawn(page);
  return brightnessNow();
};
const brightnessNow = () => look(page, () => {
  const gl = document.querySelector("#v3-gl"), c = document.createElement("canvas"); c.width = gl.width; c.height = gl.height;
  const g = c.getContext("2d"); g.drawImage(gl, 0, 0);
  const d = g.getImageData(0, 0, c.width, c.height).data; let s = 0;
  for (let i = 0; i < d.length; i += 4) s += d[i] + d[i + 1] + d[i + 2];
  return s / (d.length / 4);
});
const rows = () => look(page, () => [...document.querySelectorAll("#gt-tasks > li[data-task]:not([data-task=edits])")].map((li) => li.querySelector(".task-head .t, .task-head #gt-submit").textContent.trim()));
// the rows listed: walked by areas, the open area's alone, then Upload
const listed = () => look(page, () => [...document.querySelectorAll("#gt-tasks > li[data-task]:not([data-task=edits])")].filter((li) => li.getClientRects().length).map((li) => li.querySelector(".task-head .t, .task-head #gt-submit").textContent.trim()));
// the panels floating over the view as it was last read, in the canvas's own pixels: a point under one is not clickable
let covers = [];
const shown = async () => {
  const m = await vascularModel(page);
  covers = await look(page, () => {
    const c = $("#mcv").getBoundingClientRect();
    return [...document.querySelectorAll("#image-view > .dock > div > *")].filter((e) => e.checkVisibility())
      .map((e) => e.getBoundingClientRect()).map((r) => [r.left - c.left, r.top - c.top, r.right - c.left, r.bottom - c.top]);
  });
  size = (await canvas()).slice(2);
  return { ...m, covers };
};
// how many actions of the user's the log holds, as Edit History counts them
const actions = () => look(page, () => +(/\d+/.exec($("#eh-count").textContent)?.[0] ?? 0));
// Edit History's newest row, which folds actions of one kind in a row together
const latest = () => look(page, () => document.querySelector("#eh-list .what")?.textContent.trim());
const menu = () => look(page, () => (document.querySelector("#point-menu").hidden ? [] : [...document.querySelectorAll("#point-menu .item")].map((b) => ({ label: b.textContent, off: b.disabled, why: b.dataset.help }))));
// the menu at a point of the model, as the view last drew it
async function menuAt(id) {
  const [cx, cy] = await canvas(), [x, y] = (await shown()).points[id];
  if ((await menu()).length) await page.keyboard.press("Escape");
  await page.mouse.click(cx + x, cy + y, { button: "right" });
  return menu();
}
const item = (list, label) => list.find((x) => x.label === label);
const choose = async (id, label) => pick(await menuAt(id), label);

const steps = () => look(page, () => [...document.querySelectorAll("#gt-tasks .gt-steps button")].map((b) => ({ step: b.dataset.step, on: b.getAttribute("aria-pressed") === "true", off: b.disabled })));
const button = () => look(page, () => ({ text: $("#area-ok").firstChild.textContent.trim(), off: $("#area-ok").disabled, shown: !$("#area-ok").hidden }));
// the model's edge between the points at a and b, whichever way it runs, and the point at xy
const pointAt = (d, xy) => d.nodes.find((n) => Math.hypot(n.x - xy[0], n.y - xy[1]) < 1)?.id;
const between = (d, a, b) => d.edges.find((e) => same([e.a, e.b].sort(), [pointAt(d, a), pointAt(d, b)].sort()));
// the width a person said at the model's point at xy, an end of a vessel
const widthAt = (d, xy) => d.nodes.find((n) => Math.hypot(n.x - xy[0], n.y - xy[1]) < 1)?.width ?? null;
const marks = async () => { const v = await vascularModel(page), r = await look(page, () => { const b = $("#mcv").getBoundingClientRect(); return { left: b.left, top: b.top }; });
  return { rim: v.rim, dots: v.dots.map((d) => ({ ...d, at: [r.left + d.at[0], r.top + d.at[1]] })), points: Object.fromEntries(Object.entries(v.points).map(([k, [x, y]]) => [k, [r.left + x, r.top + y]])) }; };
// a dot of point id dragged by um µm out from its point, the screen's px per µm k: the width that drag stands for
async function dragDot(id, um, k) {
  const v = await marks(), dot = v.dots.find((x) => x.id === id), c = v.points[id], L = Math.hypot(dot.at[0] - c[0], dot.at[1] - c[1]);
  const end = [dot.at[0] + (dot.at[0] - c[0]) / L * um * k, dot.at[1] + (dot.at[1] - c[1]) / L * um * k].map(Math.round);
  await page.mouse.move(...dot.at.map(Math.round)); await page.mouse.down(); await page.mouse.move(...end, { steps: 4 }); await page.mouse.up();
  return 2 * Math.hypot(end[0] - c[0], end[1] - c[1]) / k;
}
const widthCard = async () => ({ key: (await tasks()).key, ...await look(page, () => ({ measured: JSON.parse($("#w-measured")?.dataset.um ?? "[]"),
  now: JSON.parse($("#w-um")?.dataset.um ?? "{}"), profile: !!$("#task-card svg"), strip: !!$("#task-card canvas") })) });
// the id of the model's point at (x, y) µm, a bend included; where any place of the field is on the page now; the pointer
// dragged from one place on the page to another; a place right-clicked, the menu's labels
const pointId = async (x, y) => { const { at } = await vascularModel(page); return +Object.keys(at).find((k) => Math.hypot(at[k].x - x, at[k].y - y) < .5); };
async function field() {
  const { at } = await vascularModel(page), { points } = await marks(), ids = Object.keys(at).filter((k) => points[k]);
  const a = ids[0], b = ids.find((k) => Math.abs(at[k].x - at[a].x) > 20), k = (points[b][0] - points[a][0]) / (at[b].x - at[a].x);
  return (x, y) => [points[a][0] + (x - at[a].x) * k, points[a][1] + (y - at[a].y) * k];
}
async function drag(from, to, { drop = true } = {}) {
  await page.mouse.move(...from); await page.mouse.down(); await page.mouse.move(...to, { steps: 8 });
  if (drop) await page.mouse.up();
}
const menuOn = async (at) => { await page.mouse.click(...at, { button: "right" }); return menu(); };
async function pick(list, label) {
  const k = list.findIndex((x) => x.label === label);
  if (k < 0 || list[k].off) throw new Error(`the menu ${k < 0 ? "offers no" : "greys"} ${label}: ${JSON.stringify(list)}`);
  await page.click(`#point-menu .item >> nth=${k}`);
}
// a real key pressed; and a key sent where the page hears it, on the element given or the page: whether the page kept it
const press = (k) => page.keyboard.press(k);
const sent = (code, { on = null, repeat = false } = {}) => act(page, ({ code, on, repeat }) => {
  const key = { Space: " ", Backspace: "Backspace" }[code] || code.replace(/^(Key|Digit|Numpad)/, "").toLowerCase();
  const e = new KeyboardEvent("keydown", { code, key, repeat, bubbles: true, cancelable: true });
  (on ? document.querySelector(on) : document.body).dispatchEvent(e);
  document.body.dispatchEvent(new KeyboardEvent("keyup", { code, key, bubbles: true }));
  return e.defaultPrevented;
}, { code, on, repeat });
const state = async () => { const t = await tasks(), m = await doc(); return { area: t.area, key: t.key, junctions: t.junctions.length,
  checked: (m.checked_junctions || []).length, regions: (m.reviewed_regions || []).length, nodes: m.nodes.length }; };
// what the main view shows; a row of the keys legend by its key
const mode = async () => (await vascularModel(page)).view;
// the view toggles as the keys legend draws them: label and pressed, in order
const toggles = () => look(page, () => ({
  legend: ["#alone-key", "#markings-key", "#swap-key"].map((id) => { const b = $(id); return `${b.textContent.trim()}${b.getAttribute("aria-pressed") === "true" ? "*" : ""}`; }).join(" "),
}));
// a keycap while its key is held: down, edged as on or not
const ring = (id) => look(page, (id) => { const b = $(`#${{ model: "alone", swap: "swap" }[id]}-key`), cs = getComputedStyle(b);
  return { held: b.classList.contains("held"), down: cs.transform !== "none", pressed: b.getAttribute("aria-pressed") }; }, id);
const row = async (key) => (await legend(page)).find((r) => r.key === key);
// which viewer shows, and the widths' 2D layer over it: its vessels and labels, and whether it shows
const in2d = () => look(page, () => {
  const g = document.querySelector('#overlay g[data-layer="vessel-widths"]');
  // an SVG group's checkVisibility() does not see an ancestor's display: none
  const shown = (e) => { for (; e?.nodeType === 1; e = e.parentNode) if (getComputedStyle(e).display === "none") return false; return !!e; };
  return { flat: $("#stage").checkVisibility(), in3d: !!$("#v3-stage")?.checkVisibility(), vessels: g?.querySelectorAll("[data-vessel]").length ?? 0,
    labels: g?.querySelectorAll("text").length ?? 0, shown: shown(g),
    // the lines' extent, labels aside, as shares of the image's width and height
    spans: g && shown(g) ? [...g.querySelectorAll("polyline")].map((l) => l.getBBox())
      .reduce((a, b) => [Math.min(a[0], b.x / window.st.W), Math.min(a[1], b.y / window.st.H), Math.max(a[2], (b.x + b.width) / window.st.W), Math.max(a[3], (b.y + b.height) / window.st.H)], [Infinity, Infinity, -Infinity, -Infinity])
      .map((f) => +f.toFixed(2)) : null };
});

const view = () => look(page, () => { const v = window.shellForTests.viewer.three; return { rot: v.S.rot.map((r) => [...r]), clip: v.S.clip && [...v.S.clip], held: !!v.S.held,
  mode: window.vascular.model().view, show: !$("#model").hidden, button: !!$("#vm-focus"),
  area: (() => { const b = $("#area-key"); return b?.checkVisibility() ? { label: b.textContent.trim(), on: b.getAttribute("aria-pressed") === "true", key: b.nextElementSibling?.textContent.trim() } : null; })(),
  analysis: window.shellForTests.page.get("analysis"), open: document.querySelector("#gt-tasks > li.now")?.dataset.task || null }; });
const mini = () => look(page, () => { const el = $("#minimap"), r = el?.getBoundingClientRect(), mm = getComputedStyle(document.documentElement).getPropertyValue("--mm-width");
  return el && { shown: el.checkVisibility(), cells: el.querySelectorAll(".mm-body button").length, now: [...el.querySelectorAll(".mm-body button")].findIndex((b) => b.classList.contains("now")),
    done: [...el.querySelectorAll(".mm-body button")].filter((b) => b.classList.contains("done")).length, width: Math.round(r.width),
    mm: parseFloat(mm), inTasks: !!el.closest("#gt-strip") }; });
const doneRows = () => look(page, () => [...document.querySelectorAll("#gt-tasks > li.done")].map((li) => li.dataset.task));
const yes = "#task-card .verdict .yes", no = "#task-card .verdict .no";

// a point of the view on screen and clear of the panels over it, for the canvas's size as it was last read
let size = [0, 0];
const onScreen = (p) => p && p[0] > 20 && p[0] < size[0] - 20 && p[1] > 20 && p[1] < size[1] - 20 && !covers.some(([l, t, r, b]) => p[0] > l - 8 && p[0] < r + 8 && p[1] > t - 8 && p[1] < b + 8);

try {
  chapter("a tagger opens a stack and runs the algorithm");
  page = await device.recordsMotions().opens("vascular");
  await page.waitForFunction(() => !!$("#algorithm-note").textContent);
  const algos = await look(page, () => ({ note: $("#algorithm-note").textContent, run: $("#run").disabled }));
  check(algos.note.includes("touches no junction"), `How the analysis works gives the default algorithm's steps: ${algos.note.slice(0, 200)}`);
  check(algos.run, "Run algorithm is off until a stack is open");

  await openFromDrive(page, stack);
  await page.waitForFunction(() => !$("#run").disabled);
  if (await page.isVisible("#notice")) await page.click("#notice-ok");
  const opened = await look(page, () => ({ model: !$("#vm-review").hidden, tasks: !$("#vm-tasks").hidden,
    alone: !!$("#alone-key")?.checkVisibility() }));
  check(!opened.model && !opened.tasks && !opened.alone, `a stack opens with no model until Execute: ${JSON.stringify(opened)}`);

  // what the box shows each time the busy veil lifts, and which of its controls took the keyboard
  await look(page, () => {
    window.lifted = []; window.boxFocus = [];
    new MutationObserver(() => { if ($("#busy").hidden) window.lifted.push({ ok: !!$("#area-ok")?.checkVisibility(), card: !!$("#task-card .task-card") }); })
      .observe($("#busy"), { attributes: true, attributeFilter: ["hidden"] });
    addEventListener("focusin", (e) => { if (e.target.closest("#tasks-box")) window.boxFocus.push(e.target.textContent.trim()); });
  });
  await fromScratch(page, "#run");
  await page.waitForFunction(() => !$("#vm-review").hidden);
  const lifted = await look(page, () => ({ last: window.lifted.at(-1), focus: window.boxFocus }));
  check(lifted.last?.card && !lifted.last.ok && !lifted.focus.length,
    `the run's model is in the tasks box as the busy veil lifts, so the keyboard falls on none of the empty model's controls (req/shell/dialogs/focus-kept): ${JSON.stringify(lifted)}`);
  const ran = await doc();
  check(ran.algorithm === ALGORITHMS[0].name && ran.asked?.algorithm === ALGORITHMS[0].key && ran.asked.z_step === 1 && ran.asked.source === model.source,
    `Run algorithm runs the study's default algorithm on the stack, with the spacing shown: ${JSON.stringify(ran.asked)}`);
  check((await vascularModel(page)).view === "overlay", "the model opens over the stack");
  check(await look(page, () => !!($("#run").compareDocumentPosition($("#tasks-box")) & Node.DOCUMENT_POSITION_FOLLOWING) && !$("#tasks-box").hidden && !$("#vm-tasks").hidden),
    "Analysis Tasks sits under the runner once a model is open");

  // req/shell/ground-truth/tagging: Execute while annotating opens the walk on the first area, alone in view
  let t = await tasks(), v = await view();
  check(t.focused && t.area === 0 && !!v.clip && v.show && v.open === "a0" && v.mode === "overlay", `drawn, annotating opens the walk on the first area, alone in view: ${JSON.stringify({ focused: t.focused, clip: v.clip, show: v.show, open: v.open })}`);
  check((await vascularModel(page)).handles === true, "the model's points have handles on the main view");

  // the tasks are the stack's areas, a row each, 4 × 4 at first, the choice of how many first in the box
  t = await tasks();
  const r0 = await rows(), all = t.grid * t.grid;
  check(t.grid === 4 && r0.length === all + 1 && r0.slice(0, all).every((x, k) => x === `Tile ${k + 1}`) && /Update Common Model/.test(r0[all]),
    `a row per area, 4 × 4 at first, then Upload: ${r0.join(" | ")}`);
  const l0 = await listed();
  check(l0.length === 2 && l0[0] === "Tile 1" && /Update Common Model/.test(l0[1]), `only the open area's row is listed, then Upload: ${l0.join(" | ")}`);
  check(await look(page, () => $("#gt-bar").children.length === 16), "the bar has a part per area");
  check(await look(page, () => !!($("#gt-areas").compareDocumentPosition($("#gt-bar")) & Node.DOCUMENT_POSITION_FOLLOWING)), "how many areas is the box's first row, the bar after it");
  check(await look(page, () => !$("#m-draw") && !$("#m-lasso") && ![...document.querySelectorAll("button")].some((b) => /Draw a missed vessel|No missed vessels|Tile done|Lines are right|Mark a damaged area/.test(b.textContent)) && !/Hold Ctrl/.test(document.body.textContent)),
    "no Draw a missed vessel, No missed vessels here, Tile done, Mark a damaged area or Ctrl note on the page");
  v = await view();
  check(v.open === "a0", `the first area's row is open: ${v.open}`);
  check(!v.button && v.show && v.area?.label === "Tile" && v.area.on && v.area.key === "T",
    `in an area no Back to image button: the shell's Tile on T is in the keys legend, blue, and the Model menu stays (req/shell/analysis/area-key): ${JSON.stringify({ button: v.button, show: v.show, area: v.area })}`);
  check(v.rot[2][2] > 0.99 && !v.held && v.mode === "overlay" && !!v.clip, `the area shows alone, from straight above, the lines over the stack, free to turn: ${JSON.stringify({ z: v.rot[2][2], held: v.held, mode: v.mode, clip: v.clip })}`);
  let mm = await mini();
  check(mm?.shown && mm.inTasks && mm.cells === 16 && mm.now === 0, `while tagging the areas show on the shell's minimap in the Analysis Tasks, the current one marked: ${JSON.stringify(mm)}`);
  // a click on the current area leaves it for no area at all, the whole stack in view, still annotating; another opens it
  // again (owner, 2026-12-08)
  const cell = (a) => page.click(`#minimap-areas button[data-area="${a}"]`);
  await cell(0); await frames();
  const none = { mm: await mini(), area: (await tasks()).area, clip: (await view()).clip, key: (await view()).area, annotating: await look(page, () => document.documentElement.hasAttribute("data-annotating")) };
  check(none.mm.now === -1 && none.area == null && !none.clip && !none.key && none.annotating,
    `a click on the current area leaves it: no area marked or framed, no Area key, still annotating: ${JSON.stringify(none)}`);
  await cell(0); await frames();
  const again = { mm: await mini(), area: (await tasks()).area, clip: (await view()).clip };
  check(again.mm.now === 0 && again.area === 0 && !!again.clip, `another click opens it again, framed: ${JSON.stringify(again)}`);
  // under the areas, the stack flattened through every slice, in the colours the image box paints it
  const under = await look(page, () => {
    const cv = $("#minimap-canvas"), v = window.shellForTests.viewer.three;
    if (!cv) return null;
    const [Z, Y, X] = v.meta.shape, vol = v.volume(), d = testCopy(cv).getImageData(0, 0, cv.width, cv.height).data;
    let worst = 0, lit = 0, n = 0;
    for (let cy = 0; cy < cv.height; cy += 7) for (let cx = 0; cx < cv.width; cx += 5) {
      let mv = -1, mz = 0;
      for (let y = Math.floor(cy * Y / cv.height); y < Math.max(Math.floor((cy + 1) * Y / cv.height), Math.floor(cy * Y / cv.height) + 1); y++)
        for (let x = Math.floor(cx * X / cv.width); x < Math.max(Math.floor((cx + 1) * X / cv.width), Math.floor(cx * X / cv.width) + 1); x++)
          for (let z = 0; z < Z; z++) { const val = vol[(z * Y + y) * X + x]; if (val > mv) { mv = val; mz = z; } }
      const want = v.lut2d(mv, mz / Math.max(Z - 1, 1)), o = 4 * (cy * cv.width + cx);
      n++; worst = Math.max(worst, ...want.map((w, k) => Math.abs(w - d[o + k])));
      if (d[o] + d[o + 1] + d[o + 2] > 60) lit++;
    }
    const img = cv.getBoundingClientRect(), areas = $("#minimap-areas").getBoundingClientRect();
    return { n, worst, lit, aspect: cv.width / cv.height, want: X / Y, covers: Math.abs(img.width - areas.width) < 2 && Math.abs(img.height - areas.height) < 2 };
  });
  check(under && under.n >= 100 && under.worst <= 2 && under.lit > 0 && Math.abs(under.aspect - under.want) < 0.05 && under.covers,
    `the map shows the stack under its areas, every slice flattened, in the image box's colours: ${JSON.stringify(under)}`);
  check(await look(page, () => !!$("#gt-tasks li.now #task-card canvas") && $("#task-card .verdict").children.length >= 2), "the area's current item is pictured in the box, its verdicts under it");
  check(await look(page, (k) => localStorage.getItem(k) === null && ![...document.querySelectorAll("button")].some((b) => /earlier edits/i.test(b.textContent)), OLD_EDITS),
    "edits this device kept before Edit History are gone, and nothing of them is offered");
  {
    const ids = (await doc()).edges.flatMap((e) => e.segment_ids);
    check(ids.length > 0 && new Set(ids).size === ids.length && (await doc()).edges.every((e) => e.segment_ids.length === e.via.length + 1), `every segment has an id of its own, an edge naming one per segment: ${ids.length} segments`);
  }

  chapter("looks at the model in every view, out of edit mode");
  {
    await page.click("#edit-mode");
    await page.waitForFunction(() => window.shellForTests.page.get("analysis") === "view");
    await flat();
    let s = await shown();
    // the menus at a point of each kind on screen, an end and a bend of a vessel and of a doubt: in view mode no point is
    // picked, only the lines, and on a line the menu has nothing that fits, no edit of the model (req/shell/image/edits) and
    // none of the tasks' answers
    const kinds = ["vessel-end", "vessel-curve", "doubt-end", "doubt-curve"], viewLabels = [];
    const tried = kinds.map((kind) => Object.keys(s.kinds).find((k) => s.kinds[k] === kind && onScreen(s.points[k]))).filter(Boolean);
    for (const k of tried) viewLabels.push(...(await menuAt(k)).map((x) => x.label));
    check(tried.length === kinds.length && !viewLabels.length, `in view mode the menu offers nothing on the model, at ${tried.length} points: ${viewLabels}`);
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
    check(JSON.stringify(await doc()) === before0 && !(await look(page, () => $("#eh-count").textContent)), "in view mode neither A on a faded vessel nor a right-drag between points edits the model");

    // 1 held hides the stack for the model alone, its box black as the 2D viewer's image is, and shows it again once let go
    const stackLit = () => look(page, () => {
      const gl = $("#v3-gl"), c = document.createElement("canvas"); c.width = gl.width; c.height = gl.height;
      const g = c.getContext("2d"); g.drawImage(gl, 0, 0);
      const d = g.getImageData(0, 0, c.width, c.height).data; let lit = 0, box = 0;
      for (let i = 0; i < d.length; i += 4) { if (d[i + 3]) box++; if (d[i] + d[i + 1] + d[i + 2] > 30) lit++; }
      return { lit, box };
    });
    await page.keyboard.down("q"); await frames();
    const hid = await stackLit();
    await page.keyboard.up("q"); await frames();
    check(hid.lit === 0 && hid.box > 0 && (await stackLit()).lit > 0, `holding Q hides the stack for the model alone, its box black, showing it again once let go: ${JSON.stringify(hid)}`);
    // E is the 2D viewer with the widths of the whole stack drawn over it, and T, the area's, no key out of an area; no key switches Vessel widths or Missed
    const w0 = await look(page, () => $("#m-widths").checked);
    const seen = [];
    let held5 = null;
    for (const k of ["e", "t"]) { await page.keyboard.down(k); seen.push((await vascularModel(page)).view); if (k === "e") held5 = await in2d(); await page.keyboard.up(k); }
    check(seen.join() === "widths,overlay" && (await mode()) === "overlay" && (await look(page, () => $("#m-widths").checked)) === w0
      && (await look(page, () => $("#review-mode [aria-pressed=true]").dataset.v)) === "all",
      `holding E shows the whole stack with its widths, T nothing, and no key switches Vessel widths or Missed: ${seen}`);
    check(held5.flat && !held5.in3d && held5.vessels > 0 && held5.labels === held5.vessels && held5.shown,
      `holding E shows the stack in the 2D viewer, each vessel's width drawn over it, labelled: ${JSON.stringify(held5)}`);
    const [x0, y0, x1, y1] = held5.spans ?? [];
    check(x0 > -.1 && y0 > -.1 && x1 < 1.1 && y1 < 1.1 && x1 - x0 > .5 && y1 - y0 > .5, `the widths' lines lie over the image they were traced on, across it: ${JSON.stringify(held5.spans)}`);
    const after5 = await in2d();
    check(!after5.flat && after5.in3d && !after5.shown, `letting E go shows the 3D view, the 2D widths with the 2D viewer gone: ${JSON.stringify(after5)}`);

    // req/vascular/model/view, req/shell/image/toolbar: the legend holds the views, a click on one keeps it, and a held
    // number flips its toggle over what is kept, whatever the view
    let legends = await toggles();
    check(legends.legend === "Model Markings* 2D", `the keys legend holds the views, 3D shown: ${JSON.stringify(legends)}`);
    await page.click("#swap-key");
    legends = await toggles();
    check((await mode()) === "widths" && legends.legend.endsWith("Markings* 3D"), `2D clicked on the legend shows 2D, its cap on E offering 3D: ${await mode()} ${JSON.stringify(legends)}`);
    // in 2D the widths are the 2D viewer's layer: zoomed, they stay on the vessels and their labels keep their size on screen
    {
      const kept = await in2d();
      const label = () => look(page, () => { const t = document.querySelector('#overlay g[data-layer="vessel-widths"] text'), r = t.getBoundingClientRect(); return r.height; });
      const h1 = await label();
      await look(page, () => window.shellForTests.viewer.setZoom(4)); await frames();
      const h4 = await label();
      await look(page, () => window.shellForTests.viewer.fit()); await frames();
      check(kept.flat && !kept.in3d && kept.vessels > 0 && kept.shown && h1 > 5 && Math.abs(h4 - h1) < h1 * .3,
        `with 2D kept the 2D viewer shows the widths, their labels the same size on screen at any zoom: ${JSON.stringify({ kept, h1, h4 })}`);
    }
    await page.keyboard.down("e");
    const inverse4 = await mode(), ring4 = await ring("swap");
    await page.keyboard.up("e");
    check(inverse4 === "overlay" && ring4.held && ring4.down && ring4.pressed === "false" && (await mode()) === "widths",
      `with 2D kept, holding E shows 3D, its cap down and never on, letting go 2D again: ${inverse4} ${JSON.stringify(ring4)} → ${await mode()}`);
    await page.keyboard.down("w");
    const bare2d = await mode(), hidden2d = await in2d();
    await page.keyboard.up("w");
    check(bare2d === "wbare" && hidden2d.flat && !hidden2d.shown && (await in2d()).shown, `holding W in 2D hides the widths over the stack, letting go shows them: ${bare2d} ${JSON.stringify(hidden2d)}`);
    await page.keyboard.down("q");
    const over1 = await mode(), ring1 = await ring("model"), alone2d = await in2d();
    await page.keyboard.up("q");
    check(over1 === "wmodel" && ring1.held && ring1.pressed === "true" && (await mode()) === "widths" && alone2d.flat && alone2d.shown && alone2d.vessels > 0,
      `holding Q over what is kept shows the model alone in 2D, its widths: ${over1} ${JSON.stringify(alone2d)} → ${await mode()}`);
    await page.click("#alone-key");
    const menuOn = await mode();
    await page.click("#alone-key");
    const menuOff = await mode();
    await page.click("#swap-key");
    check(menuOn === "wmodel" && menuOff === "widths" && (await mode()) === "overlay", `clicking an on tile turns it off: ${menuOn} → ${menuOff} → ${await mode()}`);
    const offer3 = (await toggles()).legend;
    await page.click("#swap-key");
    const flat2 = await mode(), offer2 = (await toggles()).legend;
    await page.click("#swap-key");
    check(offer3.endsWith(" 2D") && flat2 === "widths" && offer2.endsWith(" 3D") && (await mode()) === "overlay",
      `the legend's cap on E names the view a click turns to, and turns to it: ${offer3} → ${flat2} ${offer2} → ${await mode()}`);
    // never shown on, the cap on E is drawn as an off tile is, Model's on Q here
    const looks = await look(page, () => ["#alone-key", "#swap-key"].map((id) => {
      const b = $(id), look = (e, ...of) => of.map((k) => getComputedStyle(e)[k]);
      return JSON.stringify({ rim: look(b.querySelector(".cap-rim"), "stroke"), glow: look(b.querySelector(".cap-glow"), "fill"), top: look(b.querySelector(".cap-top"), "fill"),
        thumb: look(b.querySelector(".key-thumb"), "opacity", "width"), label: look(b.querySelector(".key-label"), "color", "opacity"), key: look(b.nextElementSibling, "color") });
    }));
    check(looks[0] === looks[1], `the cap on E looks as the off cap on Q does: ${looks[0]} | ${looks[1]}`);
    // the model alone is Q: kept from its tile, the markings hidden over it show the stack alone
    await page.click("#alone-key");
    const alone = await mode(), aloneRow = await row("Q");
    await page.keyboard.down("e");
    const over3 = await mode();
    await page.keyboard.up("e");
    await frames();
    await page.click("#markings-key");
    const over2 = await mode();
    await page.click("#markings-key");
    check(alone === "model" && aloneRow?.label === "Model" && aloneRow.lit && over3 === "wmodel" && over2 === "image" && (await mode()) === "model",
      `Model in the Show menu keeps the model alone, its Q cap blue; E held applies over it, and Markings turned off shows the stack alone: ${alone} → ${over3}, ${over2} → ${await mode()}`);
    await page.click("#alone-key");
    check((await mode()) === "overlay" && !(await row("Q")).lit, `clicking the Q cap turns the model alone off: ${await mode()}`);
  }

  chapter("goes back to edit mode, in four tiles, and corrects the model");
  await page.click("#edit-mode");
  await page.waitForFunction(() => document.documentElement.hasAttribute("data-annotating") && $("#busy").hidden);
  await untilTasks(page, (t) => t.area === 0 && t.focused);
  // how many areas is the person's to choose
  await page.selectOption("#gt-areas", "2");
  t = await tasks();
  check(t.grid === 2 && (await rows()).length === 5 && Math.abs(t.box.x1 - TILE) < 0.01 && t.box.x0 === 0 && t.box.y0 === 0, `choosing 2 × 2 makes four areas, the first the top-left quarter: ${JSON.stringify(t.box)}`);
  mm = await mini();
  check(mm.cells === 4 && mm.now === 0, `the map shows the four areas, the first current: ${JSON.stringify(mm)}`);

  // the first junction dragged across the picture: one action at its drop, none while it moves or when Escape cancels it
  const undoable = () => look(page, () => !$("#gt-undo").disabled), node = async (id) => (await doc()).nodes.find((n) => n.id === id);
  await viewDrawn(page);
  const { rot } = await view(), untouched = await doc(), was = await node(1), [px, py] = (await marks()).points[1];
  check(!(await undoable()), "no action yet");
  await drag([px, py], [px + 25, py + 15], { drop: false });
  const during = await node(1);
  check((during.x !== was.x || during.y !== was.y) && !(await undoable()), `while the point is dragged it is shown moved and the log holds nothing: ${JSON.stringify([was, during])}`);
  await page.keyboard.press("Escape");
  await page.mouse.up();
  check(same(await doc(), untouched) && !(await undoable()), "a drag cancelled with Escape leaves the model and the log as they were");
  await drag([px, py], [px + 30, py + 18]);
  const after = await node(1);
  check(await actions() === 1 && (after.x !== was.x || after.y !== was.y) && after.z === was.z, `a drop is exactly one action, the point moved across the picture and its depth kept: ${JSON.stringify([was, after])}`);
  check(same((await view()).rot, rot), "... and the view stays as it was");

  // Edit History over the stack, and its ring in the study's own colour, which the stack and the model do not carry
  const history = await look(page, () => { const w = $("#edit-history"), r = w.getBoundingClientRect(), top = document.elementFromPoint(r.left + r.width / 2, r.top + 8);
    return { v3: $("#view").dataset.v3 !== undefined, seen: !w.hidden && getComputedStyle(w).display !== "none" && r.width > 0 && r.height > 0, onTop: w.contains(top),
      rows: [...document.querySelectorAll("#eh-list .what")].map((x) => x.textContent) }; });
  check(history.v3 && history.seen && history.onTop && history.rows[0] === "Moved a point", `Edit History shows over the 3D view, the move its newest row: ${JSON.stringify(history)}`);
  await page.hover("#eh-list li.go");
  await page.waitForFunction(() => !document.querySelector(".v3-ring").hidden);
  const ringAt = (await vascularModel(page)).points[1];
  const ringed = await look(page, (p) => { const r = document.querySelector(".v3-ring"), b = r.getBoundingClientRect(), c = $("#mcv").getBoundingClientRect();
    return { in3d: !r.hidden, colour: getComputedStyle(r).borderTopColor, off: Math.hypot(b.left + b.width / 2 - c.left - p[0], b.top + b.height / 2 - c.top - p[1]) }; }, ringAt);
  check(ringed.in3d && ringed.colour === "rgb(0, 255, 0)" && ringed.off < 6, `the row's ring is drawn over the stack round the point moved, in the green the study's settings name: ${JSON.stringify(ringed)}`);
  // a tip dropped on the next point of its own vessel cannot attach there: it has only moved, and the log says so
  {
    const { points } = await marks();
    await drag(points[3], points[1]);
    const title = await page.getAttribute("#gt-undo", "data-help");
    check(await actions() === 2 && title === "Undo: Moved a point (Ctrl+Z)", `a tip dropped on its vessel's next point is one move, not an attachment: ${title}`);
    await page.click("#gt-undo");
    check(await actions() === 1, "and Undo takes it back");
  }

  // the same tip dropped on another vessel's point is attached there, a junction made
  {
    const { points } = await marks(), onto = await pointId(84, 40);
    await drag(points[3], points[onto]);
    const { at, kinds } = await vascularModel(page);
    check(!at[3] && /-end$/.test(kinds[onto] || ""), `a tip dropped on another vessel's point attaches there, the point now a junction: ${kinds[onto]}`);
    check((await tasks()).junctions.some((j) => j.key === `j${onto}`), "... and the new junction is one of the area's to judge");
  }

  // the area turns in 3D
  {
    const [x, y, , h] = await canvas();
    await drag([x + 5, y + h - 5], [x + 80, y + h - 60]);
    check(!same((await view()).rot, rot), "a drag where no point is turns the area");
    await flat();
  }

  // a right-click on the image where no line is offers to draw a missed vessel, from that spot
  {
    const place = await field(), DRAW = "Draw a missed vessel", drawing = () => look(page, () => !!$("#draw-note").textContent && !$("#draw-note").closest("[hidden]"));
    const edges = async () => (await doc()).edges.length, had = await edges();
    let offered = await menuOn(place(14, 76));
    check(!!item(offered, DRAW), `a right-click on the image offers Draw a missed vessel: ${JSON.stringify(offered)}`);
    await pick(offered, DRAW);
    check(await drawing(), "... which starts drawing, its note in view");
    await page.mouse.click(...place(34, 80));
    await page.keyboard.press("Escape");
    check(await edges() === had + 1 && !(await drawing()), `the right-clicked spot is the drawn vessel's first point, the next click its next: ${had} → ${await edges()} edges`);

    // drawn again, the line's end snaps onto a vessel's point under the pointer, as a dragged tip's target lights, never
    // onto the vessel just drawn; the click joins it there
    offered = await menuOn(place(64, 114));
    await pick(offered, DRAW);
    await page.mouse.click(...place(36, 114));
    const target = await pointId(52, 96), [cx, cy] = await canvas(), [qx, qy] = (await marks()).points[target];
    // the end of the line being drawn, on the page
    const end = async () => { const d = (await vascularModel(page)).drawing; return d && { onto: d.onto?.node ?? null, off: (x, y) => Math.hypot(d.end[0] + cx - x, d.end[1] + cy - y) }; };
    await page.mouse.move(qx + 5, qy + 4, { steps: 3 });
    const snap = await end();
    check(snap?.onto === target && snap.off(qx, qy) < 0.5, `over a vessel's point, the line being drawn ends on it, not at the pointer: ${snap?.onto}, ${snap?.off(qx, qy)} px off`);
    // on a whole pixel of the page: Firefox tells a page its pointer's place in whole pixels
    const mid = place(50, 114).map(Math.round);
    await page.mouse.move(...mid, { steps: 3 });
    const own = await end();
    check(own && own.onto === null && own.off(...mid) < 0.5, `over the segment just drawn, the line ends at the pointer: ${own?.onto}, ${own?.off(...mid)} px off`);
    const begun = await edges();
    await page.mouse.click(qx + 5, qy + 4);
    const { kinds } = await vascularModel(page);
    check(await edges() === begun + 1 && /-end$/.test(kinds[target]) && !(await drawing()), `the click there joins the drawn vessel to that point and ends drawing: ${begun} → ${await edges()} edges, ${kinds[target]}`);
  }

  // req/vascular/model/correct: the options that fit what was clicked, a point's on a point and a line's on a line. A curve
  // point's menu takes it out of its line, the two lines into it one; a segment's middle is split there into two tips set a
  // little apart
  {
    const place = await field(), before = await vascularModel(page), bent = await pointId(98, 96), points = Object.keys(before.kinds).length;
    let offered = await menuOn(place(98, 96));
    const remove = offered.find((x) => /^Remove this point/.test(x.label));
    check(remove && !remove.off, `a curve point's menu offers to remove it from its line: ${JSON.stringify(offered)}`);
    check(!item(offered, "Split this segment here"), "... and none of a line's options");
    await pick(offered, remove?.label);
    const without = await vascularModel(page);
    check(!without.at[bent] && without.model.edges.length === before.model.edges.length && Object.keys(without.kinds).length === points - 1, "... which takes it out, the line running on through its neighbours");

    offered = await menuOn(place(52.5, 55));
    check(item(offered, "Split this segment here")?.off === false && !!item(offered, "Delete this segment"), `a segment's menu offers Split this segment here beside Delete this segment: ${JSON.stringify(offered)}`);
    check(!offered.some((x) => /^(Remove this point|Delete this point|Delete this tip)/.test(x.label)), "... and none of a point's options");
    await pick(offered, "Split this segment here");
    const cut = await vascularModel(page), tips = Object.keys(cut.at).filter((id) => !without.at[id]);
    const gap = tips.length === 2 && Math.hypot(...[0, 1].map((k) => cut.points[tips[0]][k] - cut.points[tips[1]][k]));
    check(tips.length === 2 && tips.every((id) => /-end$/.test(cut.kinds[id])) && cut.model.edges.length === without.model.edges.length + 1 && gap > 6,
      `... which cuts it into two tips, set apart on screen: ${tips.map((id) => cut.kinds[id])}, ${gap} px apart`);
  }

  chapter("the first tile by its cards");
  // the area's doubts first (req/vascular/truth/tasks), each rejected here, then its junctions, one at a time
  check((await tasks()).step === "doubts", `the area opens on its doubts: ${(await tasks()).step}`);
  // the next doubt's card slides in over the last; with the page's animations turned off
  // (req/shell/resources-dialog/animations) it comes in at once, nothing sliding
  {
    // the cards' slides as they begin and end (page_motions.mjs): the one leaving and the one coming in, each its own
    const reject = async () => {
      const since = await scripted(page);
      const was = await act(page, () => { const k = window.vascular.tasks().key; document.querySelector("#task-card .verdict .no").click(); return k; });
      await idle(page);
      const slid = await look(page, (n) => window.scriptMotions.slice(n).length, since);
      const out = slid ? await animated(page, since, ".leaving", "transform") : { missing: true };
      const into = slid ? await animated(page, since, "#task-card > *", "transform") : { missing: true };
      await page.waitForFunction(() => !document.querySelector("#task-stage .leaving") && !$("#task-stage").getAnimations({ subtree: true }).length);
      return { moved: await look(page, (was) => window.vascular.tasks().key !== was, was), slid, out: !out.missing, in: !into.missing,
        leaving: await look(page, () => document.querySelectorAll("#task-stage .leaving").length) };
    };
    const moving = await reject();
    await act(page, () => $("#motion").click());
    const cut = await reject();
    await act(page, () => $("#motion").click());
    check(moving.moved && moving.slid === 2 && moving.out && moving.in && cut.moved && cut.slid === 0 && cut.leaving === 0,
      `a doubt's card slides in over the last, and at once with animations off: ${JSON.stringify({ moving, cut })}`);
  }
  await act(page, () => { for (let k = 0; k < 200 && window.vascular.tasks().step === "doubts"; k++) document.querySelector("#task-card .verdict .no").click(); });
  t = await tasks();
  const js = t.junctions;
  check(t.step === "junctions" && js.length > 2 && t.key === js.find((j) => !j.done).key, `the area's junctions come one at a time: ${js.length} here`);
  check(await look(page, () => $("#area-ok").hidden), "the junctions step has no button of its own");
  const j1 = Number(t.key.slice(1));
  await page.click("#task-card .verdict .yes");
  let m = await doc(); t = await tasks();
  check(!!m.checked_junctions?.includes(j1) && t.key !== "j" + j1, `Junction marks it found right and moves on: ${m.checked_junctions}`);
  const j2 = t.key, n2 = t.junctions.length;
  await page.click("#task-card .verdict .no");
  t = await tasks();
  check(!t.junctions.some((x) => x.key === j2) && t.junctions.length < n2, `They cross splits the junction: ${n2} → ${t.junctions.length} junctions here`);
  // a junction clicked on the view becomes the one to judge
  {
    await flat();
    const { points } = await marks(), now = (await tasks()).key, other = (await tasks()).junctions.find((j) => !j.done && j.key !== now);
    await page.mouse.click(...points[other.key.slice(1)]);
    check((await tasks()).key === other.key, `a junction clicked on the view is the one to judge: ${now} → ${(await tasks()).key} (wanted ${other.key})`);
  }

  // every junction judged, then the Missed step and each vessel's width, and Area done does the area
  // the rest by the cards' own buttons, clicked in the page one after another with no draw awaited between: the click
  // by hand is the one above
  await act(page, () => { for (let k = 0; k < 200 && window.vascular.tasks().step === "junctions"; k++) document.querySelector("#task-card .verdict .yes").click(); });
  check((await tasks()).step === "missed" && (await tasks()).area === 0, "every junction judged, the look for what was missed comes, in the same area");
  await act(page, () => $("#area-ok").click());
  check((await tasks()).step === "vessels", "Nothing else missing, one answer, opens the vessels");
  await act(page, () => { for (let k = 0; k < 400 && window.vascular.tasks().key; k++) document.querySelector("#task-card .verdict .yes").click(); });
  check(!(await look(page, () => $("#area-ok").disabled || $("#area-ok").hidden)), "Area done is on once every vessel there has an answer");
  await page.click("#area-ok");
  m = await doc(); t = await tasks();
  const nodeAt = new Map(m.nodes.map((n) => [n.id, n]));
  const mid = (e) => { const ps = [nodeAt.get(e.a), ...(e.via || []), nodeAt.get(e.b)]; return ps[ps.length >> 1]; };
  // (a vessel whose middle lies on the area's edge may fall either side, and a curve running past the field's edge is in
  // the area at that edge)
  const clear = (e) => { const p = mid(e); return Math.abs(p.x - TILE) > 5 && Math.abs(p.y - TILE) > 5; };
  const inQuarter = (p) => p.x < TILE && p.y < TILE;
  const there = m.edges.filter((e) => !e.drawn && clear(e) && inQuarter(mid(e))), elsewhere = m.edges.filter((e) => !e.drawn && clear(e) && !inQuarter(mid(e)));
  check(there.length > 0 && there.every((e) => e.verdict != null) && there.some((e) => e.verdict === "accepted") && elsewhere.every((e) => e.verdict == null),
    `Area done accepts what stands in the area, its unanswered doubts too, a no given before kept, and nothing elsewhere: ${JSON.stringify({ there: there.length, open: there.filter((e) => e.verdict == null).map((e) => e.id), elsewhere: elsewhere.filter((e) => e.verdict != null).map((e) => e.id) })}`);
  check(m.reviewed_regions?.filter((g) => g.step === "area").length === 1 && t.area === 1, `... keeps the area done and moves to the next: ${JSON.stringify(m.reviewed_regions)} area ${t.area}`);
  check((await doneRows()).join() === "a0", `the first area's row is done: ${await doneRows()}`);
  mm = await mini();
  check(mm.done === 1 && mm.now === 1, `the map shows the area done and the next current: ${JSON.stringify(mm)}`);
  check(await look(page, () => { const b = $("#minimap-areas button.done"); if (!b) return false;
    // its colour laid on a clear pixel: how opaque it is, whatever the notation it is computed in
    const c = document.createElement("canvas").getContext("2d"); c.fillStyle = getComputedStyle(b).backgroundColor; c.fillRect(0, 0, 1, 1);
    const a = c.getImageData(0, 0, 1, 1).data[3]; return a > 0 && a < 0.8 * 255; }),
    "an area done is tinted, the stack still seen through it");

  // a finer choice keeps what was done over the areas it covers
  await page.selectOption("#gt-areas", "4");
  check((await doneRows()).join() === "a0,a1,a6,a7", `the top-left quarter done is four areas of 4 × 4: ${await doneRows()}`);
  await page.selectOption("#gt-areas", "2");

  // T, the shell's (req/shell/analysis/area-key), its row clicked: the whole stack kept, the map still over it, edit mode
  // kept; a click again returns
  await page.click("#area-key");
  v = await view(); t = await tasks();
  check(!t.focused && !v.clip && !v.held && v.show && !v.area.on && v.analysis === "edit" && t.area === 1,
    `the Area row clicked shows the whole stack, its row grey, still in edit mode on the same area: ${JSON.stringify({ clip: v.clip, area: v.area, analysis: v.analysis, at: t.area })}`);
  check((await mini()).shown, "the map of the areas shows over the whole stack too");
  const gl = await look(page, () => !!document.createElement("canvas").getContext("webgl2"));
  if (gl) {
    const done = await brightness();
    await page.keyboard.press("Control+z");
    const before = await brightness();
    await page.keyboard.press("Control+y");
    check(Math.abs(done - before) < 1e-6, `an area done stays in the stack: brightness ${before.toFixed(2)} → ${done.toFixed(2)}`);
  } else console.log(`not checked in this ${ENGINE}: the stack in the 3D view, which needs the WebGL2 it lacks`);
  check(await look(page, () => !/Cut out/i.test($("#model").textContent)), "the Model menu offers no Cut out what is done");
  await page.click("#area-key");
  v = await view(); t = await tasks();
  check(t.focused && !!v.clip && v.area.on && v.analysis === "edit" && t.area === 1, "clicked again it returns to the area alone, its row blue", { area: v.area, at: t.area });

  chapter("the second tile by keys and clicks");
  {
    // Edit History closed, which would lie over the vessels the view centres on
    await page.click("#eh-close");
    await flat();
    // a click on the image where nothing is, so no button keeps the focus: Space presses a focused one (req/vascular/truth/keys)
    const [vx, vy] = await canvas(), nothing = async () => { await page.mouse.click(vx + 6, vy + 6); };
    await nothing();
    t = await tasks();
    check(t.area === 1 && t.step === "doubts" && t.items === 2 && !!t.key, `the tile opens on its doubts, the two faint vessels: ${JSON.stringify(t)}`);
    check(await look(page, () => !!$("#task-card canvas") && /Keep/.test($("#task-card .verdict .yes").textContent) && /Reject/.test($("#task-card .verdict .no").textContent)),
      "... pictured in the box, Keep and Reject under it");
    let tabs = await steps();
    check(tabs.map((x) => x.step).join() === "doubts,junctions,missed,vessels" && tabs.every((x) => !x.off) && tabs[0].on,
      `the area's four tasks are listed, each open to pick, Doubts the one on: ${JSON.stringify(tabs)}`);
    // any task at any time: Vessels picked first shows a width card, and Doubts picked again its doubt
    await page.click('#gt-tasks .gt-steps button[data-step="vessels"]');
    t = await tasks();
    check(t.step === "vessels" && !!t.key && await look(page, () => !!$("#w-um")), `Vessels picked before the doubts asks a vessel's width: ${JSON.stringify(t)}`);
    // the faint vessel clicked on the image, the Vessels step on, opens the Doubts step at it (req/shell/ground-truth/selection)
    {
      const d = await doc(), P = (await marks()).points, a = P[pointAt(d, at2.doubtL)], b = P[pointAt(d, at2.doubtR)];
      await page.mouse.click(Math.round((a[0] + b[0]) / 2), Math.round((a[1] + b[1]) / 2));
      t = await tasks();
      check(t.step === "doubts" && t.key === `v${between(d, at2.doubtL, at2.doubtR).segment_ids[0]}` && await look(page, () => $("#point-menu").hidden),
        `a doubt clicked on the image is the Doubts step's item, no menu over it: ${JSON.stringify(t)}`);
    }
    await page.click('#gt-tasks .gt-steps button[data-step="vessels"]');
    await page.click('#gt-tasks .gt-steps button[data-step="doubts"]');
    await nothing();
    check((await tasks()).step === "doubts", "and Doubts picked again shows a doubt");
    // the one asked first is the first to be answered, by J, the other by F
    const faint = [[at2.doubtL, at2.doubtR], [[140, 108], [170, 112]]], verdicts = async () => { const d = await doc(); return faint.map(([a, b]) => between(d, a, b)?.verdict ?? null); };
    await press("j");
    check((await verdicts()).filter((v) => v === "rejected").length === 1 && (await tasks()).step === "doubts", "J rejects the doubt asked", await verdicts());
    await press("f");
    check(same((await verdicts()).sort(), ["accepted", "rejected"]), "F keeps the other", await verdicts());

    // Missed before the junctions: one answer, Nothing else missing, with every slice shown as before
    t = await tasks();
    check(t.step === "junctions" && /^j/.test(t.key), `with no doubt left the walk suggests the junctions: ${JSON.stringify(t)}`);
    const slab = () => look(page, () => { const S = window.shellForTests.viewer.three.S; return [S.z0, S.z1]; });
    await page.click('#gt-tasks .gt-steps button[data-step="missed"]');
    await nothing();
    t = await tasks();
    let b = await button();
    check(t.step === "missed" && b.text === "Nothing else missing" && !b.off && b.shown && JSON.stringify(await slab()) === `[0,${Z - 1}]`,
      `Missed picked: Nothing else missing on at once, every slice still shown: ${JSON.stringify({ t, b, slab: await slab() })}`);
    check(await look(page, () => !$("#slice-prev") && !$("#slice-next")), "no slice to step through");
    await press("Space");
    let d = await doc();
    const missed = d.reviewed_regions.find((g) => g.step === "missed" && g.area === 1);
    check(!!missed && missed.area === 1 && !("slices_seen" in missed) && same(missed.z, [0, Z - 1]), `Nothing else missing keeps the area's missed box: ${JSON.stringify(missed)}`);

    // the junctions: tagging one, its verdicts, the views and Panning
    t = await tasks();
    check(t.step === "junctions" && t.junctions.length === 3, `the walk goes back to the junctions, the first task not done: ${JSON.stringify(t)}`);
    check(await look(page, () => $("#task-menu").hidden), "a junction not yet judged offers no options menu: no look from the side in the task");
    // annotating, a junction to judge: its verdicts, Skip, Back, the views and Panning
    const keys = await legendKeys(page);
    check(/^(\d )+Q W E R T shift$/.test(keys), `tagging a junction, the keys legend lists only the channels, the views with the area's, and Panning, F, J, S and W on their buttons or none: ${keys}`);
    const labels = Object.fromEntries((await legend(page)).map((r) => [r.key, r.label]));
    // Panning's cap stands in line with the views' over it, its left edge on theirs (owner, 2026-12-08)
    const edges = await look(page, () => ["#v3-pan", "#alone-key"].map((id) => Math.round($(id).getBoundingClientRect().left)));
    check(edges[0] === edges[1], `Panning's cap lines up with the views' over it: ${edges}`);
    check(labels.Q === "Model" && labels.W === "Markings" && labels.E === "2D" && labels.T === "Tile", `each row says what its key does: ${JSON.stringify(labels)}`);
    await frames();
    const hints = await look(page, () => ({ yes: $("#task-card .verdict .yes kbd")?.textContent, no: $("#task-card .verdict .no kbd")?.textContent,
      unclear: $("#task-card .verdict .unclear kbd")?.textContent, skip: !!$("#task-skip"), back: !!$("#task-back") }));
    check(same(hints, { yes: "F", no: "J", unclear: "U", skip: false, back: false }), `each button shows its key, and the area walk has no Back or Skip: the minimap moves between areas (owner, 2026-11-30): ${JSON.stringify(hints)}`);

    // Ctrl does nothing
    await page.keyboard.down("Control");
    const ctrl = await mode();
    await page.keyboard.up("Control");
    check(ctrl === "overlay", `Ctrl does not show the model alone: ${ctrl}`);
    // T and E held together show the same view whichever went down first: the whole stack in 2D (owner, 2026-11-30)
    {
      const seen = async () => JSON.stringify({ view: await mode(), clip: await look(page, () => window.shellForTests.viewer.three.S.clip) });
      const both = async (first, second) => {
        await page.keyboard.down(first); await page.keyboard.down(second);
        const v = await seen();
        await page.keyboard.up(second); await page.keyboard.up(first);
        return v;
      };
      const area0 = await seen(), fourFive = await both("t", "e"), fiveFour = await both("e", "t");
      check(fourFive === fiveFour && JSON.parse(fourFive).view === "widths" && JSON.parse(fourFive).clip === null && (await seen()) === area0,
        `T and E held together show the whole stack in 2D in either order, let go the area again: T then E ${fourFive}, E then T ${fiveFour} → ${await seen()}`);
    }

    // Space with no button of its step shown: nothing, left to the page; as are S, B, . and ,
    let s0 = await state();
    check(await look(page, () => $("#area-ok").hidden), "the junctions step has no button of its own");
    check(!(await sent("Space")) && same(await state(), s0), "Space does nothing then, and is left to the page");
    check(!(await sent("KeyS")) && !(await sent("KeyB")) && !(await sent("Period")) && !(await sent("Comma")) && same(await state(), s0), "S, B, . and , are no keys, left to the page");

    // the junction of the widest vessel, clicked on the image: grey and coloured by depth, each arm's depth written
    const junction = pointAt(await doc(), at2.junction);
    await page.mouse.click(...(await marks()).points[junction].map(Math.round));
    const card = await look(page, () => ({ pictures: document.querySelectorAll("#task-card canvas").length, arms: document.querySelectorAll("#task-card .arm-z").length,
      can: /Can.t tell/.test($("#task-card .verdict").textContent) }));
    check(card.pictures === 2 && card.arms === 3 && card.can, `the junction is pictured twice, grey and by depth, its three arms' depths written, Can't tell offered: ${JSON.stringify(card)}`);
    // in the junctions step, the drawn vessel clicked on the image opens its task at it (req/shell/ground-truth/selection):
    // the Vessels step on its card, its two rims through its two points' widths, a dot at each; a dot dragged steps that
    // point's width on the card, + every point a step, and a dot clicked chooses its point, which + then widens alone; F
    // records them, each point a width set. The junction clicked on the image is then the one asked again
    {
      let d = await doc();
      const A = pointAt(d, at2.left3), B = pointAt(d, at2.right3), key = `v${between(d, at2.left3, at2.right3).segment_ids[0]}`;
      const ends = (await marks()).points, k = Math.hypot(ends[B][0] - ends[A][0], ends[B][1] - ends[A][1]) / 60;
      const mid = [(ends[A][0] + ends[B][0]) / 2, (ends[A][1] + ends[B][1]) / 2];
      const none = (await marks()).rim;
      await page.mouse.click(...mid.map(Math.round));
      const v = await marks(); t = await tasks();
      check(none === null && t.area === 1 && t.step === "vessels" && t.key === key && v.rim?.length === 2 && v.rim.every((p) => Number.isFinite(p.um)) && v.dots.filter((x) => [A, B].includes(x.id)).length === 4,
        `a click on a vessel in the junctions step opens the Vessels step at it, its rims through its points' widths, a dot on each rim at each point: ${JSON.stringify({ t, rim: v.rim })}`);
      const card = async () => (await widthCard()).now;
      const from = await card(), meant = await dragDot(A, 2, k);
      let now = await card();
      check(Math.abs(now[A] - meant) <= 0.25 && now[B] === from[B] && !widthAt(await doc(), at2.left3), `a dot dragged steps its point's width on the card alone, nothing recorded yet: ${JSON.stringify({ from, now, meant })}`);
      await press("Equal");
      const wider = await card();
      check(Math.abs(wider[A] - now[A] - 0.25) < 1e-6 && Math.abs(wider[B] - now[B] - 0.25) < 1e-6, `+ with no point chosen widens every point of the vessel a step: ${JSON.stringify(wider)}`);
      const dot = (await marks()).dots.find((x) => x.id === B);
      await page.mouse.click(...dot.at.map(Math.round));
      check((await tasks()).point === B && (await marks()).dots.filter((x) => x.chosen).every((x) => x.id === B), "a dot clicked chooses its point");
      await press("Equal");
      now = await card();
      check(now[A] === wider[A] && Math.abs(now[B] - wider[B] - 0.25) < 1e-6, `+ widens the chosen point alone: ${JSON.stringify({ wider, now })}`);
      await press("f");
      d = await doc();
      check([widthAt(d, at2.left3), widthAt(d, at2.right3)].every((w) => w?.how === "nudge") && Math.abs(widthAt(d, at2.right3).um - now[B]) < 0.001,
        `F records each point's width as stepped: ${JSON.stringify([widthAt(d, at2.left3), widthAt(d, at2.right3)])}`);
      const J = (await marks()).points[junction];
      await page.mouse.click(...J.map(Math.round));
      t = await tasks();
      check(t.step === "junctions" && t.key === `j${junction}`, `the junction clicked on the image, in the vessels step, is the one asked: ${JSON.stringify(t)}`);
    }
    await nothing();
    await press("u");
    d = await doc();
    check((d.unclear_junctions ?? []).includes(junction) && !(d.checked_junctions ?? []).includes(junction), "U keeps the junction as one nobody can tell");

    // F: Junction, the junction found right and the next one current; J: They cross, the junction split
    s0 = await state();
    const fKept = await sent("KeyF");
    let s1 = await state();
    check(fKept && s1.checked === s0.checked + 1 && s1.key !== s0.key && (await doc()).checked_junctions.includes(+s0.key.slice(1)),
      `F gives the junction Junction's verdict, kept from the page: ${JSON.stringify([s0, s1])}`);
    const jKept = await sent("KeyJ");
    check(jKept && (await state()).checked === s1.checked && !(await tasks()).junctions.some((j) => j.key === s1.key), `J gives They cross's verdict, the junction split: ${JSON.stringify([s1, await state()])}`);

    // the vessels: each live one of the tile, its width at half height beside the algorithm's
    t = await tasks();
    check(t.step === "vessels" && t.items === 10, `then the vessels, all junctions answered: ${JSON.stringify(t)}`);
    // the upper branch clicked on the image, its card then the one shown
    const clickOn = async (a, b) => { const P = (await marks()).points, d = await doc(), p = P[pointAt(d, a)], q = P[pointAt(d, b)]; await page.mouse.click(Math.round((p[0] + q[0]) / 2), Math.round((p[1] + q[1]) / 2)); };
    await clickOn(at2.junction, at2.up);
    let wc = await widthCard();
    check(!wc.profile && !wc.strip && wc.measured.length === 1 && Number.isFinite(wc.measured[0]),
      `the vessel's card: its one point's width at half height, the vessel neither straightened nor its brightness drawn: ${JSON.stringify(wc)}`);
    // on the image, the card's vessel with a dot at its one point (a tip; its other end is the junction): a dot dragged sets
    // the width the card records there, in its steps
    {
      const d = await doc(), tip = pointAt(d, at2.up), J = pointAt(d, at2.junction), P = (await marks()).points;
      const k = Math.hypot(P[tip][0] - P[J][0], P[tip][1] - P[J][1]) / Math.hypot(27, 17);
      check((await marks()).dots.every((x) => x.id === tip), "the junction has no dot: a vessel's width there is its nearest point's");
      const from = wc.measured[0], meant = await dragDot(tip, 2, k);
      const now = (await widthCard()).now[tip];
      check(Math.abs(meant - from - 4) < 0.4 && Math.abs(now - meant) <= 0.25, `a dot dragged 2 µm out widens the width the card records there by 4 µm: ${now} from ${from}, the drag meaning ${meant.toFixed(2)}`);
      await page.click("#w-reset");
    }
    // each vessel asked once: the upper branch F, the 5 µm vessel + and F, the lower branch U, the 4 µm vessel J, every other
    // F; the one a person drew has its width from the junctions step
    const answered = new Map(), keysOf = async (key) => {
      const d = await doc(), is = (a, b) => between(d, a, b)?.segment_ids.includes(+key.slice(1));
      return is(at2.left5, at2.junction) ? ["wide", "Equal", "f"] : is(at2.junction, at2.down) ? ["lower", "u"] : is(at2.left4, at2.right4) ? ["four", "j"] : is(at2.junction, at2.up) ? ["upper", "f"] : [key, "f"];
    };
    for (let k = 0; k < 40 && (await tasks()).key; k++) {
      wc = await widthCard();
      const [name, ...by] = await keysOf(wc.key);
      check(!answered.has(name), `a vessel is asked once: ${name}`);
      answered.set(name, wc);
      for (const key of by) await press(key);
    }
    d = await doc();
    const upper = widthAt(d, at2.up), wide = widthAt(d, at2.left5), lower = widthAt(d, at2.down);
    const four = between(d, at2.left4, at2.right4), drawn = [widthAt(d, at2.left3), widthAt(d, at2.right3)];
    check(upper?.how === "measured" && Math.abs(upper.um - 3) <= .8, `F records the width at half height at the vessel's point, near the true 3 µm: ${JSON.stringify(upper)}`);
    check(wide?.how === "nudge" && Math.abs(wide.um - (answered.get("wide").measured[0] + .25)) < 0.001 && Math.abs(answered.get("wide").measured[0] - 5) <= .8,
      `+ then F records the half-height width, near the true 5 µm and not the estimate's 3, a step wider: ${JSON.stringify(wide)} from ${answered.get("wide")?.measured}`);
    check(lower?.how === "unclear" && !("um" in lower), `U records can't tell, with no µm: ${JSON.stringify(lower)}`);
    check(four.verdict === "rejected" && !widthAt(d, at2.left4), `J declines the vessel: ${four.verdict}`);
    check(drawn.every((w) => w?.how === "nudge"), `the drawn vessel keeps the widths its points were set to: ${JSON.stringify(drawn)}`);
    check(!widthAt(d, at2.junction), "the junction carries no width");

    t = await tasks(); b = await button();
    check(t.step === "vessels" && b.text === "Tile done" && !b.off, `every vessel answered, Area done is on: ${JSON.stringify({ t, b })}`);

    // Space on a focused button is that button's, not the step's; then Space does the tile
    s0 = await state();
    check(!(await sent("Space", { on: "#gt-redo" })) && same(await state(), s0), "Space on a focused button is that button's");
    await nothing();
    await press("Space");
    d = await doc(); t = await tasks();
    check(d.reviewed_regions.some((g) => g.step === "area" && g.area === 1) && t.area === 2, `Space does the area and opens the next: ${JSON.stringify({ area: t.area })}`);
  }

  chapter("the third by the right-click menu");
  {
    await page.click("#history-btn");
    const inArea = (n, margin = 10) => n.x > TILE + margin && n.x < 2 * TILE - margin && n.y > TILE + margin && n.y < 2 * TILE - margin;
    await flat();
    let s = await shown();
    const ids = Object.keys(s.kinds), n0 = await actions();

    // a low-confidence vessel's curve point: Keep and Reject, no junction's answer, Area done greyed
    const bend = ids.find((k) => s.kinds[k] === "doubt-curve" && onScreen(s.points[k]) && inArea(s.at[k]));
    check(!!bend, "a low-confidence vessel's curve point in the area, on screen");
    let m = await menuAt(bend);
    check(item(m, "Keep")?.off === false && item(m, "Reject")?.off === false && !item(m, "Junction") && !item(m, "Take back the verdict") && item(m, "Tile done")?.off && !!item(m, "Tile done").why,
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
    check(item(m, "Tile done").off && !!item(m, "Tile done").why, `Area done is greyed while a step of the area is open: ${JSON.stringify(item(m, "Tile done"))}`);
    await page.keyboard.press("Escape");
    for (let k = 0; k < 200 && (await vascularTasks(page)).step === "doubts"; k++) await page.click("#task-card .verdict .no");
    for (let k = 0; k < 200 && (await vascularTasks(page)).step === "junctions"; k++) await page.click("#task-card .verdict .yes");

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
    check(d.reviewed_regions?.filter((g) => g.step === "missed" && g.area === 2).length === 1 && (await tasks()).step === "vessels" && await actions() === n1 + 1 && await latest() === "Nothing else missing in tile 3",
      `Nothing else missing is the step's button: the area's look recorded, one GT action, the walk on to the vessels: ${(await tasks()).step}, ${await latest()}`);

    // the width card's Agree and Can't tell, on the vessel it asks about as its card gives them, and on any other vessel too:
    // the three branches by their bends, and the widths a person said at an edge's bends
    const branches = [[164, 164], [196, 164], [180, 200]];
    const edgeAt = (d, [x, y]) => d.edges.find((e) => e.via.some((p) => Math.hypot(p.x - x, p.y - y) < .5)), saidOn = async (b) => edgeAt(await doc(), b).via.map((p) => p.width ?? null);
    // the branch the card asks about, the view drawn on it
    const askedOf = async () => { const { key } = await tasks(), d = await doc(); await flat(); return { key, at: branches.find((b) => edgeAt(d, b).segment_ids.includes(+key.slice(1))) }; };
    let asked = await askedOf();
    const other = branches.find((b) => b !== asked.at), otherId = await pointId(...other), mine = await pointId(...asked.at);
    m = await menuAt(mine);
    check(!item(m, "Agree with this width").off && !item(m, "Can't tell this width").off && item(m, "Nothing else missing").off,
      `on the vessel the width card asks about, Agree with this width and Can't tell this width: ${JSON.stringify(m.slice(-4))}`);
    m = await menuAt(otherId);
    check(!item(m, "Agree with this width").off && !item(m, "Can't tell this width").off, `on another vessel they are offered too: ${JSON.stringify(m.slice(-4))}`);
    n1 = await actions();
    await choose(otherId, "Can't tell this width");
    check((await saidOn(other)).every((w) => w?.how === "unclear") && await actions() === n1 + 1 && (await tasks()).key === asked.key,
      `Can't tell this width on another vessel sets that vessel's width, the card still on its own: ${(await tasks()).key}`);
    const said = await look(page, () => JSON.parse($("#w-um").dataset.um));
    n1 = await actions();
    await choose(mine, "Agree with this width");
    const got = edgeAt(await doc(), asked.at).via;
    check(got.length === 1 && got.every((p) => p.width?.um != null && Math.abs(p.width.um - said[p.id]) < 0.01) && await actions() === n1 + 1
      && /^Set (a width: |the widths at |\d+ widths$)/.test(await latest()) && (await tasks()).key !== asked.key,
      `Agree with this width is the card's Agree: the width it shows at each point set, one GT action, the walk on: ${JSON.stringify(got)} for ${JSON.stringify(said)}, ${await latest()}`);
    asked = await askedOf();
    n1 = await actions();
    await choose(await pointId(...asked.at), "Can't tell this width");
    const width = await saidOn(asked.at);
    check(width.length === 1 && width.every((w) => w?.how === "unclear") && await actions() === n1 + 1 && /^(Said can't tell of a width|Set \d+ widths)$/.test(await latest()) && (await tasks()).key !== asked.key,
      `Can't tell this width is the card's Can't tell: one GT action, the walk on: ${JSON.stringify(width)}, ${await latest()}`);
    for (let k = 0; k < 400 && (await vascularTasks(page)).key; k++) await page.click("#task-card .verdict .yes");
    check(!(await look(page, () => $("#area-ok").disabled || $("#area-ok").hidden)), "every step of the area done by its cards");
    await flat();
    s = await shown();
    const inside = ids.find((k) => s.points[k] && onScreen(s.points[k]) && s.at[k] && inArea(s.at[k]));
    const before = await actions();
    await choose(inside, "Tile done");
    d = await doc();
    check(d.reviewed_regions?.filter((g) => g.step === "area").length === 3 && (await tasks()).area === 3 && await actions() === before + 1 && await latest() === "Tile 3 done",
      `Area done does the area, as its button does, and the walk goes on: ${JSON.stringify(d.reviewed_regions?.map((g) => g.step))}, area ${(await tasks()).area}, ${await latest()}`);
  }

  chapter("one tile left, the upload says so");
  check((await doneRows()).join() === "a0,a1,a2", `the three tiles' rows are done: ${await doneRows()}`);
  await page.click("#gt-submit");
  const open = await look(page, () => $("#gt-dlg").textContent);
  check(/Tiles: 1 of 4 left/.test(open), `its checklist says how many areas are left: ${open.replace(/\s+/g, " ").slice(0, 200)}`);
  await page.click("#gt-close");

  // a file from the three steps: an area whose lines, missed and junctions boxes all cover it is done
  await look(page, () => { const m = window.vascular.model().model; window.vascular.base({ ...m, reviewed_regions: ["lines", "missed", "junctions"].map((step) => ({ x: [0, m.size_px[0] * m.um_per_px / 2], y: [0, m.size_px[1] * m.um_per_px / 2], z: [0, m.slices - 1], step })) }); });
  check((await doneRows()).join() === "a0", `an area its earlier lines, missed and junctions steps all cover is done: ${await doneRows()}`);
  await look(page, () => { const m = window.vascular.model().model; window.vascular.base({ ...m, reviewed_regions: ["lines", "missed"].map((step) => ({ x: [0, m.size_px[0] * m.um_per_px / 2], y: [0, m.size_px[1] * m.um_per_px / 2], z: [0, m.slices - 1], step })) }); });
  check(!(await doneRows()).length, "... and one missing its junctions step is not");

  chapter("opens the next image, of a single slice");
  await openFromDrive(page, drawn("acme-flat.tif", 1));
  await page.waitForFunction(() => !$("#run").disabled);
  await fromScratch(page, "#run");
  {
    const flatImage = await in2d(), keys = await legendKeys(page);
    check(flatImage.flat && !flatImage.in3d && flatImage.shown && flatImage.vessels > 0 && !keys.split(" ").includes("E"),
      `it opens in the 2D viewer with the widths over it, and no key E: ${JSON.stringify(flatImage)} ${keys}`);
  }
} catch (e) {
  check(false, "the story went on to its end", String(e?.stack ?? e));
}
await w.end();
