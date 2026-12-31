// The saga of one slide's NoRs on the NoR Finder's page, in headless Chromium against a stand-in worker that answers from
// real results on a drawn slide (ANSWERS, written by page_answers.py): a tagger runs the finder, judges its nodes tile by
// tile, adds one it missed, saves the analysis as a file and does the rest; another device takes the work up where it was
// left, and opens the file; a published study then shows the same slide's summary. Each act is followed by what the page
// shows and what the model and its history then hold.
//   node studies/nor/web-tests/nor_tagging_saga_driver.mjs ANSWERS IMAGE
// How it works: besides a person's acts, it reads the model, the walk and the verdicts from the study's own test surface
// (window.nor), and through it decides nodes and moves the walk where a person would do so slowly; it waits for the view to
// hold still by what it last saw, kept in the page; it reads where a node is drawn from its box on the screen, measures
// every drawn canvas against its own pixels, and shows a node's card by placing the study's own card() in the selected box.
// A check that fails is told and the story goes on; a step that cannot be made ends it.
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { testWorld, fromScratch, annotateIfAsked, openFromDrive, defaultIs, download, acceptsDialogs, check, mustHold, frames, idle,
  scripted, animated, look, act } from "../../../web-tests/world.mjs";
import { pythonStandIn } from "../../../web-tests/python_stand_in.mjs";
import { keepStudyKeyListeners, studyTakes } from "../../../web-tests/keys_legend.mjs";
import { storedDrafts } from "../../../web-tests/device_storage.mjs";
import { record } from "../../../web-tests/page_motions.mjs";
import { stepsOf } from "../../../web-tests/page_steps.mjs";
import { readHistory } from "../../../web/models/truth_actions.js";
import { parseModel } from "../../../web/models/model_file.js";
import * as N from "../web/model/gt_actions.js";

const [answers, image] = process.argv.slice(2);
const chapter = (said) => console.log(`-- ${said}`);
const eq = (a, b) => JSON.stringify(a) === JSON.stringify(b);

const { detected: DETECTED } = JSON.parse(fs.readFileSync(path.join(answers, "answers.json"), "utf8"));
const MASKS = Object.fromEntries(Object.keys(DETECTED).map((finder) => [finder, fs.readFileSync(path.join(answers, `seg_${finder}.bin`)).toString("base64")]));
const STAND_IN = `
const DETECTED = ${JSON.stringify(DETECTED)}, MASKS = ${JSON.stringify(MASKS)};
postMessage({ type: "ready", info: {}, secs: 0 });
onmessage = ({ data: m }) => {
  if (m.type === "open") {
    postMessage({ type: "held", secs: 0 });
  } else if (m.type === "call" && m.action === "run") {
    const finder = m.args.algorithm, bytes = Uint8Array.from(atob(MASKS[finder]), (c) => c.charCodeAt(0));
    postMessage({ type: "result", action: "run", meta: DETECTED[finder], bytes });
  } else if (m.type === "call") {
    // the page asks Python for nothing but a run (req/nor/find/nors-only)
    postMessage({ type: "error", text: "the page asked Python for " + m.action + ", not a run" });
  }
};`;

const w = await testWorld({ serves: { "/web/python_worker.js": pythonStandIn(STAND_IN) } });
const tagger = w.tagger("nor");
const FROM_HERE = { from: ["local"], accept: ".tif" };
// a device of the tagger's; study: what its study.json says otherwise
function deviceOf(study, { viewport = { width: 1200, height: 700 }, keeps = {} } = {}) {
  tagger.savedSettings(null);
  return w.device().signedInAs(tagger).withEditHistoryShown().with({ viewport }).withStudy("nor", study).keeps(keeps);
}
async function studyOn(device) {
  const page = await device.opens("nor", { until: "none" });
  await page.waitForFunction(() => !!document.querySelector("#run") && document.querySelector("#status").textContent.startsWith("Ready"));
  return page;
}
// what the page kept in the browser before GT actions, and the summary's mask lassoed on this image before
const OLD = { "nor-marks-v1:old.tif|ridge": JSON.stringify({ "10,20": "in" }), "nor-edits-v1:old.tif|ridge": JSON.stringify({ "1,2": { length: 20 } }),
  "nor-added-v1:old.tif": "[]", "nor-missing-v1:old.tif": "[]", "nor-areas-v1:old.tif": "[3]", "nor-filter-settings-v1": JSON.stringify({ values: {}, off: [] }) };
const MASK = { ["nor-mask-v1:" + path.basename(image)]: JSON.stringify([[[0, 0], [60, 0], [60, 60], [0, 60]]]) };
const NARROW = { "rauntruth-bars-v1": JSON.stringify({ left: 200, right: 200 }) };

// ---- what the page shows and holds; `page` is the one on show ----
let page;
const shown = (sel) => look(page, (s) => { const e = document.querySelector(s); return !!e && e.getClientRects().length > 0 && getComputedStyle(e).visibility !== "hidden"; }, sel);
// Edit History's rows, newest first, and how many of the user's actions it counts
const rows = () => page.$$eval("#eh-list .what", (h) => h.map((x) => x.textContent.trim()));
const latest = async () => (await rows())[0];
const actions = () => look(page, () => +(/\d+/.exec($("#eh-count").textContent)?.[0] ?? 0));
const verdicts = () => look(page, () => ({ forced: [...nor.state.forced].sort((a, b) => a[0] - b[0]), edits: [...nor.state.edits.keys()].sort((a, b) => a - b), added: nor.state.added.map((a) => [a.id, a.verdict]) }));
// the state the Upload button shows: the one icon on display beside its text
const colour = () => page.$eval("#gt-submit", (b) => {
  const on = [...b.querySelectorAll(".gt-ico svg")].filter((v) => getComputedStyle(v).display !== "none");
  return on.length === 1 ? on[0].getAttribute("class") : `${on.length} icons`;
});
const crumbs = async () => await stepsOf(page) + " | " + await look(page, () => [...document.querySelectorAll(".shine")].map((e) => "#" + e.id).sort().join());
const settle = () => page.waitForFunction(() => !document.activeViewTransition && !document.querySelector("button.working"));
// while a card slides in, the one leaving still holds its own buttons and handles
const cardAtRest = () => page.waitForFunction(() => !document.querySelector("#task-stage .leaving") && !$("#task-stage").getAnimations({ subtree: true }).length);
const goTo = async (k) => { await look(page, (k) => nor.goTo(k), k); await frames(page); await cardAtRest(); };
const answer = async (which) => { await page.click(`#task-card .verdict .${which}`); await settle(); };
const walk = () => look(page, () => nor.walk().map((x) => ({ key: x.key, a: x.a, t: x.t, done: x.done, cy: x.c?.cy, cx: x.c?.cx })));
const nextOpen = async (key) => {
  const xs = await walk(), k = xs.findIndex((x) => x.key === key);
  return [...xs.slice(k + 1), ...xs.slice(0, Math.max(k, 0))].find((x) => !x.done)?.key ?? null;
};
const now = () => look(page, () => ({ cur: nor.state.cur, task: nor.state.task, sel: nor.state.sel, shell: window.shellForTests.tasks.current(), card: document.querySelector("#task-card .card")?.dataset.i,
  rows: [...document.querySelectorAll("#gt-tasks > li[data-task]:not([data-task=edits])")].filter((l) => l.getClientRects().length).map((l) => l.querySelector(".task-head .t, .task-head #gt-submit").textContent.replace(/\s+/g, " ").trim()),
  open: document.querySelector("#gt-tasks > li.now")?.dataset.task, back: !$("#task-back").disabled,
  steps: [...document.querySelectorAll("#gt-tasks > li.now .gt-steps button")].map((b) => b.textContent.trim()),
  step: document.querySelector('#gt-tasks > li.now .gt-steps button[aria-pressed="true"]')?.dataset.step ?? null,
  finalists: nor.walk().filter((x) => x.t === "pass" && x.done).length, checked: nor.state.areas.size,
  bar: [...document.querySelectorAll("#gt-bar > span")].map((b) => ({ grow: +getComputedStyle(b).flexGrow, fill: +b.style.getPropertyValue("--done") })) }));
const numOf = (i) => look(page, (i) => nor.numOf(nor.nodeOf(i)), i);
const linesOf = (i) => look(page, (i) => nor.linesOf(nor.nodeOf(i)), i);
const taskKeys = () => page.$$eval("#gt-tasks > li[data-task]:not([data-task=edits])", (li) => li.map((l) => l.dataset.task));

// one of the task card's handles for a measuring line's end, dragged; escape: let go of by Escape on the way
async function dragEnd(line, end, dx, dy, escape = false) {
  await cardAtRest();
  const h = page.locator(`#task-card .handle[data-k="${line}"][data-j="${end}"]`);
  await h.scrollIntoViewIfNeeded();
  const b = await h.boundingBox(), x = b.x + b.width / 2, y = b.y + b.height / 2;
  await page.mouse.move(x, y); await page.mouse.down();
  await page.mouse.move(x + dx, y + dy, { steps: 5 });
  if (escape) { await page.keyboard.press("Escape"); await page.mouse.move(x + dx + 10, y + dy + 10, { steps: 2 }); }
  await page.mouse.up();
  await settle();
}
// how far the ends of a node's length and red lines are from one straight line, in pixels; and how far that may be with
// the ends on the axis: a node keeps tenths of a pixel (N.toShape), so the axis and the red ends are each up to half a
// tenth off across and down, by where on the screen a drag ends
const offAxis = (L) => {
  const [A, B] = L.length, n = Math.hypot(B[0] - A[0], B[1] - A[1]);
  return Math.max(...L.red.map((p) => Math.abs((B[0] - A[0]) * (A[1] - p[1]) - (A[0] - p[0]) * (B[1] - A[1])) / n));
};
const KEPT = Math.SQRT2 * 0.1;

// the tile a node lies in, by the walk's own order, and a tile's rectangle in whole pixels
let IW, IH;
const tileOf = (c, n = 10) => { const r = Math.min(n - 1, Math.floor((c.cy / IH) * n)), k = Math.min(n - 1, Math.floor((c.cx / IW) * n)); return r * n + (r % 2 ? n - 1 - k : k); };
const rectOf = (a, n = 10) => { const r = Math.floor(a / n), k = r % 2 ? n - 1 - (a % n) : a % n, e = (v, L) => Math.ceil(v * L / n); return [e(k, IW), e(r, IH), e(k + 1, IW) - e(k, IW), e(r + 1, IH) - e(r, IH)]; };
// the first step of a walk out of its place, or -1: in each tile its finalists, then the NoRs added there, each top to
// bottom, and last the tile's check
const outOfOrder = (W, n) => W.findIndex((x, k) => {
  if (x.cy != null && tileOf(x, n) !== x.a) return true;
  const p = W[k - 1], rank = { pass: 0, missed: 1 };
  if (!p) return false;
  if (p.a !== x.a) return p.key !== "a:" + p.a || p.a > x.a;
  return p.key.startsWith("a:") || rank[p.t] > rank[x.t] || (p.t === x.t && p.cy > x.cy);
});
const same = (p, q) => !!p && !!q && p.every((v, k) => Math.abs(v - q[k]) < 1e-6);
const frame = () => look(page, () => { const f = document.querySelector("#overlay .area-frame"); return f && f.style.display !== "none" && getComputedStyle(f).display !== "none" ? ["x", "y", "width", "height"].map((k) => +f.getAttribute(k)) : null; });
const ring = () => page.$eval("#overlay .ring", (r) => ({ shown: r.style.display !== "none" && getComputedStyle(r).display !== "none", stroke: getComputedStyle(r).stroke, wide: r.getBoundingClientRect().width > 10 })).catch(() => ({ shown: false }));
const minimap = () => look(page, () => { const mm = $("#minimap"), b = [...mm.querySelectorAll(".mm-areas button")];
  return { shown: mm.checkVisibility(), inTasks: !!mm.closest("#gt-strip"), cells: b.length, now: b.filter((x) => x.classList.contains("now")).map((x) => +x.dataset.area),
    done: b.filter((x) => x.classList.contains("done")).map((x) => +x.dataset.area) }; });
const holes = () => look(page, () => document.querySelectorAll("#done-mask-clip polygon").length);
// how a node is drawn
const mark = (i) => look(page, (i) => {
  const g = document.querySelector(`#overlay g[data-i="${i}"]`), cs = getComputedStyle(g.querySelector("path:not(.red)"));
  const seen = (e) => { for (; e && e.id !== "overlay"; e = e.parentElement) if (getComputedStyle(e).display === "none") return false; return true; };
  const lines = [...g.querySelectorAll(".lines line")].filter(seen);
  return { cls: g.getAttribute("class"), stroke: cs.stroke, opacity: +cs.strokeOpacity, width: cs.strokeWidth, outline: cs.display, num: getComputedStyle(g.querySelector(".num")).display,
    cross: lines.length, red: lines.filter((l) => l.classList.contains("r")).length, glyphs: [...g.querySelectorAll("tspan")].filter(seen).length };
}, i);

// a node's middle on the screen once the view holds still and nothing covers it: covered, it is scrolled to the middle of
// the view first, and its place read when three frames running put it, uncovered, in one spot
const placeOf = async (i) => (await page.waitForFunction((i) => {
  const g = document.querySelector(`#overlay g[data-i="${i}"]`), r = (g.querySelector(".hit") ?? g).getBoundingClientRect(), at = [Math.round(r.left + r.width / 2), Math.round(r.top + r.height / 2)];
  const w = (window.heldStill ||= { at: null, n: 0 });
  if (document.elementFromPoint(...at)?.closest("g[data-i]") !== g) {
    const sc = document.querySelector("#scroller"), v = sc.getBoundingClientRect();
    sc.scrollBy({ left: at[0] - (v.left + v.width / 2), top: at[1] - (v.top + v.height / 2), behavior: "instant" });
    w.at = null; w.n = 0; return false;
  }
  w.n = w.at && w.at.join() === at.join() ? w.n + 1 : 0; w.at = at;
  if (w.n < 3) return false;
  window.heldStill = null; return at;
}, i, { polling: "raf" })).jsonValue();
// the middle of the framed tile, on the screen and on the image, once the tile is wholly in view and the view still
const tileMiddle = async () => (await page.waitForFunction(() => {
  const sc = $("#scroller"), v = sc.getBoundingClientRect(), f = $("#overlay .area-frame")?.getBoundingClientRect(), b = $("#base").getBoundingClientRect();
  const at = [sc.scrollLeft, sc.scrollTop].join(), still = window.lastScroll === at;
  window.lastScroll = at;
  if (!still || !f || f.left < v.left || f.right > v.right || f.top < v.top || f.bottom > v.bottom) return false;
  const sx = f.left + f.width / 2, sy = f.top + f.height / 2;
  return { sx, sy, x: (sx - b.left) / st.zoom, y: (sy - b.top) / st.zoom };
}, null, { polling: "raf" })).jsonValue();
const menu = () => page.$$eval("#point-menu:not([hidden]) .item", (b) => b.map((x) => x.textContent));
const menuAt = async (at) => { await page.mouse.click(...at, { button: "right" }); return menu(); };
async function choose(at, label) {
  const items = await menuAt(at);
  if (!items.includes(label)) throw new Error(`the menu offers no ${label}: ${items}`);
  await page.click(`#point-menu .item:text-is("${label}")`);
  await settle();
}

// the popup the Upload button opens, read and shut: every issue that applies, the resolved ones crossed out; what is open
async function leftToDo() {
  await page.click("#gt-submit");
  mustHold(await page.isVisible("#gt-dlg"), "the Upload button opens its popup");
  const items = await page.$$eval("#gt-problems li", (li) => li.map((l) => ({ ok: l.classList.contains("ok"), struck: getComputedStyle(l.querySelector("span")).textDecorationLine, text: l.textContent })));
  const added = await look(page, () => nor.state.added.length > 0);
  check(items.length === 4 + added && items.every((t) => (t.struck === "line-through") === t.ok), "the popup lists every issue that applies, crossing out the resolved ones", items);
  check(items.some((t) => /you added/.test(t.text)) === added && !items.some((t) => /mask/.test(t.text)), "the added NoRs are listed only when there are some, and the summary's mask never", items);
  const said = { open: items.filter((t) => !t.ok).map((t) => t.text).join(" | "), says: await page.textContent("#gt-msg"), sends: !(await page.isHidden("#gt-send") || await page.isDisabled("#gt-send")) };
  await page.click("#gt-close");
  return said;
}
// how far each drawn canvas and image strays from its pixels' own proportions (req/shell/image/proportions)
const skews = () => look(page, () => [...document.querySelectorAll("canvas, img")].filter((c) => c.offsetWidth && c.offsetHeight).map((c) => {
  const r = c.getBoundingClientRect(), w = c.naturalWidth || c.width, h = c.naturalHeight || c.height;
  return { where: c.closest("[id]").id, skew: Math.abs(r.width / r.height / (w / h) - 1) };
}));
// a pixel of rounding in a crop's width is under 1%
async function inProportion(what, card) {
  await settle(); await idle(page);
  const got = await skews(), bad = got.filter((g) => g.skew > 0.02);
  check(got.filter((g) => g.where === card).length === 1 && got.length > 1 && !bad.length, `${what}: the image, the card's crop and all else drawn keep their proportions`, got);
}

try {
  chapter("a tagger opens a slide and runs the finder");
  const mine = deviceOf({ stage: "Develop", files: FROM_HERE, groundTruth: { areas: 10 } }, { keeps: { ...OLD, ...MASK } });
  const ctx = await mine.context(), pictures = [];
  await keepStudyKeyListeners(ctx);
  await record(ctx);
  ctx.on("request", (q) => { if (q.resourceType() === "image" && !q.url().startsWith(w.origin) && /^https?:/.test(q.url())) pictures.push(q.url()); });
  page = await studyOn(mine);
  await page.setInputFiles("#file", image);
  await page.waitForFunction(() => !document.querySelector("#run").disabled);
  await fromScratch(page, "#run");
  if (await page.isVisible("#notice-ok")) await page.click("#notice-ok");
  await page.waitForFunction(() => window.nor?.state.passes && $("#busy").hidden);
  const left = await look(page, (ks) => ks.filter((k) => localStorage.getItem(k) !== null), Object.keys(OLD));
  check(!left.length && !(await look(page, () => [...document.querySelectorAll("button")].some((b) => /earlier edits/i.test(b.textContent)))), "the keys kept before GT actions are gone and nothing of them is offered", left);
  const total = await look(page, () => nor.state.order.length);
  check(eq(await rows(), [`Algorithm ran: ${total} nodes`, "Image opened"]) && await actions() === 0, "the run is in Edit History, and no action is the user's yet", await rows());
  check(await crumbs() === "Load image › Run algorithm › Review all items* | ", "once it has run, Review all items is the step to do", await crumbs());
  check(await colour() === "todo", "with no verdict the Upload button is red");
  let said = await leftToDo();
  check(/Vote on at least one/.test(said.open) && /thumbs/.test(said.says) && !said.sends, "with nothing marked the popup says how to mark and uploads nothing", said);

  chapter("the walk is open at its first node");
  [IW, IH] = await look(page, () => [st.W, st.H]);
  const W = await walk(), nodes = W.filter((x) => x.t === "pass"), first = W[0], i0 = +first.key.slice(2);
  mustHold(first.cy != null && nodes.length > 8, "the walk's first step is a node's, and there are nodes enough for the story", W.filter((x) => x.cy != null));
  check(await shown("#tasks-box") && await shown("#summary-box"), "Ground Truth Tasks is in the left bar, beside Summary");
  let tasks = await taskKeys();
  check(eq(tasks, [...Array.from({ length: 100 }, (_, a) => "a" + a), "submit"]) && await page.$eval("#gt-submit", (b) => !!b.closest('#gt-tasks > li[data-task="submit"]')), "the tasks in order: each tile along the walk, then Submit, with the Upload button", tasks);
  let bad = outOfOrder(W, 10);
  check(bad < 0 && W.filter((x) => x.key.startsWith("a:")).length === 100 && new Set(nodes.map((x) => x.a)).size > 1, "one walk through the 100 tiles, each with its own nodes, then its check", W.slice(Math.max(0, bad - 2), bad + 2));
  let s = await now();
  check(!(await page.$("#gt-start")) && s.cur === first.key && !s.back && s.open === "a" + first.a && s.step === "pass" && same(await frame(), rectOf(first.a)), "annotating is the walk, open at its first item in its framed tile, with nothing to go back to", s);
  check(eq(await ring(), { shown: true, stroke: "rgb(255, 212, 0)", wide: true }), "the current node has a yellow ring round it", await ring());
  const inFirst = nodes.filter((x) => x.a === first.a).length;
  check(s.rows.length === 2 && s.rows[0] === `Tile ${first.a + 1}` && /Save|Update/.test(s.rows[1]) && eq(s.steps, [`Finalists 0/${inFirst}`, "Missed to do"])
    && !s.rows.some((r) => /review/i.test(r)) && !/\d+ of \d+/.test(await page.textContent("#tasks-box")), "the open tile's row alone, its steps saying how far each has come, then Submit", s);
  check(await page.$$eval("#gt-counters > button", (c) => c.every((b) => b.hidden)), "no counter per tile");
  check(s.bar.length === 100 && s.bar.every((b, a) => b.grow === W.filter((x) => x.a === a).length && b.fill === 0), "the bar has a part per tile, as long as its steps, none filled", s.bar);
  const fits = await look(page, () => { const b = $("#gt-bar"), r = b.getBoundingClientRect(), box = $("#analysis-box").getBoundingClientRect();
    return { over: b.scrollWidth - b.clientWidth, right: Math.round(box.right - r.right), last: Math.round(box.right - b.lastElementChild.getBoundingClientRect().right) }; });
  check(fits.over <= 0 && fits.right >= 0 && fits.last >= 0, "the hundred parts fit inside the Analysis box", fits);
  let mm = await minimap();
  check(mm.shown && mm.inTasks && mm.cells === 100 && eq(mm.now, [first.a]) && !mm.done.length, "the minimap shows the 100 tiles in the Analysis Tasks, the walk's own marked, none done", mm);
  check(await look(page, () => nor.state.mask.length === 1 && !!document.querySelector("#overlay .mask-marks")), "the summary's mask lassoed before is kept and drawn");

  await page.click('#gt-tasks > li.now .gt-steps button[data-step="missed"]');
  s = await now();
  check(s.cur === "a:" + first.a && s.step === "missed" && s.open === "a" + first.a, "Missed goes to the tile's check", s);
  await page.click('#gt-tasks > li.now .gt-steps button[data-step="pass"]');
  s = await now();
  check(s.cur === first.key && s.card === String(i0) && s.step === "pass", "Finalists goes to the tile's first finalist not done", s);
  await cardAtRest();
  const card = await look(page, () => {
    const r = (e) => e.getBoundingClientRect(), d = $("#task-card .card"), crop = r(d.querySelector(".crop canvas")), up = r(d.querySelector(".verdict .up")), down = r(d.querySelector(".verdict .down"));
    const head = document.querySelector("#gt-tasks > li.now .task-head");
    return { cards: document.querySelectorAll("#tasks-box .card").length, share: crop.width / r($("#gt-tasks")).width, under: up.top >= crop.bottom - 1 && Math.abs(up.top - down.top) < 1 && down.left > up.left, big: up.width >= 60 && up.height >= 36,
      head: !!d.querySelector(".head, .num, .state, .goto, .tag, .reset-lines"), ticks: [...document.querySelectorAll("#gt-tasks > li[data-task]:not(.done) .tick")].filter((t) => t.offsetParent).length,
      cog: !!head.querySelector("#card-menu summary svg") && !$("#card-menu summary").textContent.trim() && !$("#card-menu").open,
      skip: head.contains($("#task-skip")) && /skip/i.test($("#task-skip").textContent), back: head.contains($("#task-back")) && /back/i.test($("#task-back").textContent),
      hints: [...head.querySelectorAll("#task-skip kbd, #task-back kbd")].filter((k) => k.checkVisibility()).length,
      bars: d.querySelectorAll(".marks .bar").length, handles: d.querySelectorAll(".handle").length };
  });
  check(card.cards === 1 && card.share >= 0.97 && card.under && card.big && !card.head && !card.ticks && card.cog && card.skip && card.back && !card.hints,
    "one card at a time: the open row has the cogwheel, Back and Skip, no shortcut shown on them; the crop takes the box's width, big thumbs under it, no number, no go-to, no mark on tasks not done", card);
  check(card.bars === 3 && card.handles === 6, "the card has the measuring bars and their six handles", card);
  await page.click("#card-menu summary");
  check(await look(page, () => { const p = $("#card-menu .pop"); return getComputedStyle(p).position === "fixed" && p.getBoundingClientRect().height > 40 && !!$("#opt-borders").offsetParent; }), "the cogwheel opens the options as a popup");
  await page.click("#card-menu summary");

  const waiting = +nodes[1].key.slice(2);
  let m = await mark(waiting);
  check(/\btodo\b/.test(m.cls) && Math.abs(m.opacity - 0.8) < 0.01 && m.width === "1px" && m.num === "none" && m.stroke === "rgb(255, 255, 255)" && m.cross === 2 && !m.red && !m.glyphs,
    "a node waiting is a thin white outline with the cross of its length and width and no glyph", m);
  check(!(await page.$("#show")) && await shown("#model"), "the Model menu is above the image, and no Show menu");
  const modelRows = () => page.$$eval("#model .pop label", (l) => l.filter((x) => x.offsetParent).map((x) => x.textContent.trim()));
  await page.click("#model summary");
  check(eq(await modelRows(), ["Frame the tile", "Finalists", "Added NoRs"]) && await look(page, () => !$("#show-gt-frame").disabled), "its rows: Frame the tile, Finalists, Added NoRs", await modelRows());
  const toggle = (label) => page.locator("#model .pop label:visible", { hasText: label }).locator("input").click();
  const waits = () => look(page, (i) => getComputedStyle(document.querySelector(`#overlay g[data-i="${i}"]`)).display !== "none", waiting);
  await toggle("Frame the tile");
  check(!(await frame()), "Frame the tile off: no frame");
  await toggle("Frame the tile");
  await toggle("Finalists");
  check(!(await waits()), "Finalists off: no outline on a waiting finalist");
  await toggle("Finalists");
  check(await waits() && !!(await frame()) && await look(page, () => JSON.parse(localStorage.getItem("nor-show-v1")).gtPass === true), "both back on, remembered");
  await page.click("#model summary");

  chapter("the first node: its lines moved, its verdict given and changed");
  const n = await numOf(i0);
  await dragEnd("length", 1, 0, -30, true);
  check(await actions() === 0 && !(await verdicts()).edits.length && (await rows()).length === 2, "Escape in the middle of a drag records nothing", await rows());
  await dragEnd("length", 1, 0, -30);
  check(await actions() === 1 && await latest() === `Moved the lines of #${n}` && eq((await verdicts()).edits, [i0]), "a length end dropped is one action", [await rows(), await verdicts()]);
  check(await look(page, (i) => !$("#task-card .reset-lines") && !/Lengths adjusted/.test($("#task-card .card").textContent + nor.card(nor.nodeOf(i), "selected").textContent), i0), "no card says its lines moved, nor offers to reset them");
  let was = await linesOf(i0);
  await dragEnd("red", 0, 15, 20);
  let L = await linesOf(i0);
  check(Math.hypot(L.red[0][0] - was.red[0][0], L.red[0][1] - was.red[0][1]) > 0.5 && offAxis(L) <= KEPT && eq(L.length, was.length), "a red end dragged off the axis slides along it, the green ends unmoved", { was, L, off: offAxis(L) });
  let count = await actions();
  await answer("up");
  s = await now();
  let want = await nextOpen(first.key);
  check(s.cur === want && s.finalists === 1 && s.bar[first.a].fill > 0 && s.back && await latest() === `Approved #${n}` && await actions() === count + 1, "a thumbs up is one action, moves on to the walk's next item and fills the bar", { s, want, rows: await rows() });
  m = await mark(i0);
  check(/\byes\b/.test(m.cls) && m.outline === "none" && !(await holes()) && !pictures.length, "approved, its outline goes, nothing is cut out of the image and no picture is asked of another site", { m, pictures });
  await page.click("#task-back");
  await cardAtRest();
  s = await now();
  check(s.cur === first.key && s.card === String(i0) && await page.$eval("#task-card .verdict .up", (b) => b.classList.contains("on")), "Back returns to the item before, showing its verdict", s);
  was = await linesOf(i0);
  await dragEnd("width", 1, 0, 6);
  L = await linesOf(i0);
  check(await latest() === `Moved the width line of #${n}` && await actions() === count + 2 && eq(L.length, was.length), "a width end dropped is one action, of the width line alone", [await rows(), was, L]);
  await answer("down");
  m = await mark(i0);
  s = await now();
  const model = await look(page, () => ({ deleted: nor.model().deleted.map((c) => c.i), nodes: nor.model().nodes.map((c) => c.i) }));
  check(await latest() === `Deleted #${n}` && await actions() === count + 3 && eq(model.deleted, [i0]) && !model.nodes.includes(i0), "a thumbs down is one action, and the node is no longer among those that remain", [await rows(), model]);
  check(/\bno\b/.test(m.cls) && !(await holes()) && s.cur === want, "nothing is cut out of the image either, and the walk goes on", { m, s });

  const skipped = s.cur, slide = await act(page, () => { $("#task-skip").click(); return { cur: nor.state.cur, anims: $("#task-card").getAnimations({ subtree: true }).length, leaving: document.querySelectorAll("#task-stage .leaving").length, cards: document.querySelectorAll("#task-card .card").length }; });
  want = await nextOpen(skipped);
  check(slide.cur === want && (!skipped.startsWith("c:") || !want.startsWith("c:") || (slide.anims > 0 && slide.leaving === 1 && slide.cards === 1)) && !(await walk()).find((x) => x.key === skipped).done,
    "Skip slides the next item in over the last, and leaves the skipped one without a verdict", { slide, want });
  await page.click("#task-back");
  check((await now()).cur === skipped, "Back returns to the skipped one", await now());
  {
    // the cards' own slides: where the engine cannot transition a height, the task bodies' folds are scripted too
    const goSee = async (k) => {
      const since = await scripted(page);
      await look(page, (k) => nor.goTo(k), k); await idle(page);
      const slid = await look(page, (n) => window.scriptMotions.slice(n).filter((m) => m.target.matches(".leaving, .card.task")).length, since);
      const out = slid ? await animated(page, since, ".leaving", "transform") : { missing: true }, into = slid ? await animated(page, since, "#task-card .card", "transform") : { missing: true };
      await cardAtRest();
      return { cur: await look(page, () => nor.state.cur), slid, out: !out.missing, in: !into.missing, leaving: await look(page, () => document.querySelectorAll("#task-stage .leaving").length) };
    };
    const [one, two] = nodes.slice(1, 3).map((x) => x.key);
    await goSee(one);
    const moving = await goSee(two);
    await act(page, () => $("#motion").click());
    const cut = await goSee(one);
    await act(page, () => $("#motion").click());
    check(moving.cur === two && moving.slid === 2 && moving.out && moving.in && cut.cur === one && cut.slid === 0 && cut.leaving === 0, "a node's card slides in over the last, and at once with animations off", { moving, cut });
  }

  chapter("a tile nearer the middle: a node picked on the image, and a NoR the finder missed");
  // its finalist is near the image's middle, clear of what floats over the view's corners
  const by = [...nodes].filter((x) => x.a !== first.a && x.key !== skipped).sort((p, q) => Math.hypot(p.cx - IW / 2, p.cy - IH / 2) - Math.hypot(q.cx - IW / 2, q.cy - IH / 2)), A = by[0].a, inA = nodes.filter((x) => x.a === A);
  await goTo(first.key);
  const target = +by[0].key.slice(2);
  await look(page, (i) => nor.focusOn(nor.nodeOf(i)), target);
  await page.mouse.click(...await placeOf(target));
  s = await now();
  check(s.task === "pass" && s.sel === target && s.card === String(target) && s.open === "a" + A && s.shell?.task === "a" + A && s.shell?.item === by[0].key && !(await shown("#selected-box")),
    "a node clicked on the image, in another tile, is the current task's, its tile open, and no card hovers over the image", s);
  for (const x of inA.filter((x) => x.key !== by[0].key)) await look(page, (i) => nor.decide(i, "reject"), +x.key.slice(2));
  await cardAtRest();
  await answer("up");
  s = await now();
  check(s.cur === "a:" + A && s.task === "missed" && s.step === "missed" && same(await frame(), rectOf(A)) && !(await page.isDisabled("#area-ok")), "every node in the tile decided, the walk comes to its check, the tile framed", s);

  count = await actions();
  let mid = await tileMiddle();
  let items = await menuAt([mid.sx, mid.sy]);
  check(items[0] === "Add a NoR Here", "a right click on the image offers Add a NoR Here", items);
  await page.click("#point-menu .item");
  await settle();
  s = await now();
  const added = await look(page, () => ({ ids: nor.state.added.map((a) => a.id), c: nor.nodeOf("u1"), glow: document.querySelectorAll("#overlay .added .glow").length, card: document.querySelectorAll("#task-card .card.added").length, handles: document.querySelectorAll("#task-card .handle").length }));
  check(eq(added.ids, ["u1"]) && Math.hypot(added.c.cx - mid.x, added.c.cy - mid.y) < 1 && added.glow === 1 && added.card === 1 && added.handles === 6 && /^Added a NoR at \d+, \d+$/.test(await latest()) && await actions() === count + 1,
    "the NoR added is u1, centred where clicked, glowing on the image, its card with six handles: one action", { added, mid, rows: await rows() });
  check(s.cur === "c:u1" && s.card === "u1" && s.open === "a" + A && s.step === "missed" && await page.isDisabled("#area-ok"), "it is the current item, in the tile's Missed step, and the tile waits for it", s);
  const why = await page.$eval("#gt-submit", (b) => ({ state: b.dataset.state, why: b.dataset.help }));
  check(why.state === "todo" && /Approve or reject the 1 NoR you added/.test(why.why), "without a verdict it alone keeps the Upload button red", why);
  await dragEnd("length", 1, 0, -40);
  L = await look(page, () => nor.nodeOf("u1").lines);
  check(Math.abs(L.length[1][1] - L.length[0][1]) > 3 && offAxis(L) <= KEPT, "its green end dragged turns the axis, the red ends staying on it", { L, off: offAxis(L) });
  const wide = () => look(page, () => nor.nodeOf("u1").m.width), w0 = await wide();
  await dragEnd("width", 0, 0, -25);
  check(await wide() > w0 + 1, "its width end dragged widens it", [w0, await wide()]);
  await answer("up");
  s = await now();
  check(s.cur === "a:" + A && await page.$$eval("#overlay .added .glow", (c) => c.length) === 0 && await colour() === "part", "approving it stops the glow, the walk is back at the tile's check, and the button is orange", [s, await colour()]);
  await tileMiddle();
  await page.mouse.click(...await placeOf("u1"));
  s = await now();
  check(s.cur === "c:u1" && s.card === "u1" && s.step === "missed" && s.shell?.item === "c:u1", "decided, a click on it makes it the current item again", s);
  items = await menuAt(await placeOf("u1"));
  check(/Remove/.test(items[0]), "a right click on it offers to remove it", items);
  await page.click("#point-menu .item");
  await settle();
  check(!(await verdicts()).added.length, "and removes it", await verdicts());
  await page.click("#task-back");
  s = await now();
  check(s.cur === "a:" + A, "Back returns to the tile's check, where it was picked from", s);
  await page.click("#task-back");
  s = await now();
  check(s.cur !== null && s.cur !== "c:u1" && s.task !== "submit", "the step before was its own: Back passes over it", s);
  const addHere = async () => { await goTo("a:" + A); const p = await tileMiddle(); await choose([p.sx, p.sy], "Add a NoR Here"); await cardAtRest(); };
  await addHere();
  check(eq((await verdicts()).added.map((a) => a[0]), ["u2"]), "the next one added is u2: an id removed is not given again", await verdicts());
  await answer("down");
  check(!(await verdicts()).added.length && await latest() === "Deleted an added NoR", "a thumbs down on an added NoR removes it", await rows());
  await addHere();
  await answer("up");
  await goTo("a:" + A);
  count = await actions();
  await page.click("#area-ok");
  await settle();
  s = await now();
  check(!(await holes()) && s.checked === 1 && s.cur === await nextOpen("a:" + A) && await latest() === `No missed NoRs in tile ${A + 1}` && await actions() === count + 1, "No missed NoRs here is one action: the tile is checked and the walk goes on", [s, await rows()]);
  mm = await minimap();
  check(eq(mm.done, [A]) && mm.now[0] === await look(page, () => nor.state.area), "the tile is marked done on the minimap, the walk's next one current", mm);
  {
    const cur = s.cur, far = (await walk()).findLast((x) => !x.done).a;
    await page.click(`#minimap .mm-areas button[data-area="${far}"]`);
    check(await look(page, () => nor.state.area) === far && same(await frame(), rectOf(far)) && eq((await minimap()).now, [far]), "a click on a tile of the minimap opens it, framed", await now());
    await goTo(cur);
  }
  check(!(await look(page, () => Object.keys(localStorage).filter((k) => /^nor-(marks|edits|added|missing|areas)-/.test(k) || k.startsWith("gt-draft|")))).length, "none of it is kept in the browser's per-file keys");

  chapter("looks at the whole slide, and back over what was done");
  await act(page, () => { document.activeElement?.blur(); });
  const heard = await studyTakes(page, ["KeyF", "KeyJ", "Space", "Backspace", "KeyS", "KeyQ", "KeyW", "KeyE", "KeyR", "KeyT", "Digit1"].map((code) => ({ code })));
  check(heard.took.length === 0, "the study takes no shortcut key itself: the shell alone wires them", heard);
  {
    const nors = () => look(page, () => { const g = document.querySelector('#overlay g[data-kind="model"]:has(g[data-i])'); return g && getComputedStyle(g).display !== "none"; });
    const before = await nors();
    await page.keyboard.down("KeyW");
    const held = await nors(), framed = await frame();
    await page.keyboard.up("KeyW");
    check(before && !held && !!framed && await nors(), "W held hides the NoRs, the tile's frame still shown", { before, held, framed });
    const view = () => look(page, () => ({ zoom: st.zoom, area: nor.state.area, cur: nor.state.cur, analysis: window.shellForTests.page.get("analysis"), row: document.querySelector("#area-key")?.getAttribute("aria-pressed") }));
    const tile = await view(), fitted = await look(page, () => { const sc = $("#scroller"); return Math.min(1, sc.clientWidth / st.W, sc.clientHeight / st.H); });
    const isWhole = (v) => v.row === "false" && Math.abs(v.zoom - fitted) < 1e-6 && v.zoom < tile.zoom && v.area === tile.area && v.cur === tile.cur && v.analysis === "edit";
    await page.keyboard.down("KeyT");
    const whole = await view();
    await page.keyboard.up("KeyT");
    const again = await view();
    check(tile.row === "true" && isWhole(whole) && again.row === "true" && again.zoom > whole.zoom && again.cur === tile.cur, "T held shows the whole slide, the walk where it was, still in edit mode; let go, the tile again", { tile, whole, fitted, again });
    await page.click("#area-key");
    const kept = await view();
    await page.click("#area-key");
    check(isWhole(kept) && (await view()).row === "true", "a click on its row keeps the whole slide, another frames the tile", kept);
  }
  const rowAt = await act(page, (word) => { const li = [...document.querySelectorAll("#eh-list > li")].find((l) => l.textContent.includes(word)); li.scrollIntoView({ block: "nearest" }); const r = li.getBoundingClientRect(); return [r.left + 20, r.top + r.height / 2]; }, `Approved #${await numOf(target)}`);
  await page.mouse.move(...rowAt);
  await page.waitForFunction(() => document.querySelector('#overlay g[data-layer="ring"] *'));
  const cased = await look(page, () => { const g = document.querySelector('#overlay g[data-layer="ring"]'), line = getComputedStyle(g.lastElementChild), under = getComputedStyle(g.firstElementChild);
    return { casing: under.stroke, over: parseFloat(under.strokeWidth) - parseFloat(line.strokeWidth), solid: +under.strokeOpacity }; });
  check(cased.casing === "rgb(0, 0, 0)" && cased.over >= 3 && cased.solid >= .7, "a row of Edit History pointed at rings its node on a dark casing wider than the ring", cased);
  await page.mouse.move(5, 5);
  // the selected node's card shows only outside tagging: forced on here to see the two docked down one side
  const height = await look(page, () => {
    const h = $("#edit-history").getBoundingClientRect().height;
    $("#selected-box").hidden = false; $("#selected").replaceChildren(nor.card(nor.nodeOf(nor.state.order[0].i), "selected"));
    return h;
  });
  await page.waitForFunction(() => $("#selected-box").getBoundingClientRect().height > 0);
  const docked = await look(page, () => { const w = $("#edit-history").getBoundingClientRect(), c = $("#selected-box").getBoundingClientRect(), v = $("#view").getBoundingClientRect(); return { winTop: w.top, boxBottom: c.bottom, winBottom: w.bottom, viewBottom: v.bottom, height: w.height }; });
  check(docked.winTop >= docked.boxBottom + 11 && docked.height <= height && docked.winBottom <= docked.viewBottom, "Edit History yields to the selected node's card at the top right", { docked, height });
  await look(page, () => { $("#selected-box").hidden = true; $("#selected").replaceChildren(); });
  await page.waitForFunction((h) => $("#edit-history").getBoundingClientRect().height === h, height);

  chapter("three nodes approved and taken back, then one judged from the right-click menu");
  count = await actions();
  const three = (await walk()).filter((x) => x.t === "pass" && !x.done).slice(0, 3).map((x) => +x.key.slice(2));
  for (const i of three) await look(page, (i) => nor.decide(i, "approve"), i);
  await settle();
  check(three.length === 3 && await actions() === count + 3 && await latest() === "Approved 3 nodes", "three nodes approved are three actions, in one row", [await actions(), await rows()]);
  for (let k = 0; k < 3; k++) await page.click("#gt-undo");
  await settle();
  check(await actions() === count && !(await verdicts()).forced.some(([i]) => three.includes(i)), "undone, they wait again", await verdicts());
  const other = by.find((x) => x.a !== A && x.a !== first.a && x.key !== skipped), c = +other.key.slice(2), no = await numOf(c);
  await goTo(other.key);
  items = await menuAt(await placeOf(c));
  check(eq(items, ["Add a NoR Here", `Approve #${no}`, `Reject #${no}`, "No missed NoRs here"]), "a right click on an undecided finalist offers its verdicts and its tile's check", items);
  await page.keyboard.press("Escape");
  const verdictOn = (i) => look(page, (i) => nor.state.forced.get(i) ?? null, i);
  await choose(await placeOf(c), `Approve #${no}`);
  check(await latest() === `Approved #${no}` && await actions() === count + 1 && await verdictOn(c) === "in", "Approve is the card's thumbs up: one action", await rows());
  items = await menuAt(await placeOf(c));
  check(items.includes(`Reject #${no}`) && items.includes(`Undecide #${no}`) && !items.includes(`Approve #${no}`), "an approved one offers Reject and Undecide", items);
  await page.keyboard.press("Escape");
  await choose(await placeOf(c), `Undecide #${no}`);
  check(await latest() === `Took back the verdict on #${no}` && await actions() === count + 2 && await verdictOn(c) === null, "Undecide takes the verdict back: one action", await rows());
  await choose(await placeOf(c), `Reject #${no}`);
  check(await latest() === `Deleted #${no}` && await actions() === count + 3 && await verdictOn(c) === "out", "Reject is the card's thumbs down: one action", await rows());
  await choose(await placeOf(c), "No missed NoRs here");
  check(await latest() === `No missed NoRs in tile ${other.a + 1}` && await actions() === count + 4 && await look(page, (a) => nor.state.areas.has(a), other.a), "No missed NoRs here checks the tile right-clicked: one action", await rows());
  items = await menuAt(await placeOf(c));
  check(items.length > 0 && !items.includes("No missed NoRs here"), "a tile checked is offered no check again", items);
  await page.keyboard.press("Escape");

  chapter("saves the analysis as a file, its work half done");
  said = await leftToDo();
  check(/have no vote/.test(said.open), "the popup names the finalists left without a verdict", said);
  const got = await verdicts();
  const numbers = await look(page, () => {
    const cs = [...nor.addedNodes(), ...nor.state.order], on = (c) => $(`#overlay g[data-i="${c.i}"] text`).firstChild.textContent;
    return cs.map((c) => ({ i: c.i, id: c.id, image: on(c), card: nor.card(c, "list").querySelector(".num").textContent, at: [c.cx, c.cy] }));
  });
  await page.click("#analysis-dl");
  const offered = await page.$$eval("#analysis-dl-menu:not([hidden]) [role=menuitem]", (b) => b.map((x) => x.textContent.trim()));
  check(eq(offered, ["Analysis (JSON)", "Nodes (CSV)"]), "Download Analysis offers the analysis and the nodes' table", offered);
  const [dl] = await Promise.all([page.waitForEvent("download"), page.click('#analysis-dl-menu [data-key="analysis"]')]);
  const file = path.join(fs.mkdtempSync(path.join(os.tmpdir(), "nor-analysis-")), "mine_analysis.json"), text = fs.readFileSync(await dl.path(), "utf8");
  fs.writeFileSync(file, text);
  const gt = parseModel(text), logged = await readHistory(gt.history, { columns: N.COLUMNS }), out = logged.find((a) => a.type === "run").output;
  // the file is the model: the nodes that remain, each a number and its shape; what a person approved is in its history alone
  const gone = got.forced.filter(([, v]) => v === "out").map(([i]) => i), approved = [...got.forced.filter(([, v]) => v === "in").map(([i]) => i), "u3"];
  const numbered = (is) => is.map((i) => +numbers.find((x) => x.i === i).image).sort((a, b) => a - b);
  check(eq([...numbers.map((x) => +x.image)].sort((a, b) => a - b), Array.from({ length: total + 1 }, (_, k) => k + 1)) && numbers.every((x) => x.card === "#" + x.image) && numbers.find((x) => x.i === "u3")?.image === String(total + 1),
    "the image and the cards number every node once, the added NoR after the found ones", numbers);
  const miss = gt.nodes.filter((x) => x[0] > out.numbered), found = gt.nodes.filter((x) => x[0] <= out.numbered), middle = (x) => [(x[5] + x[7]) / 2, (x[6] + x[8]) / 2];
  const placed = (x, i) => { const p = numbers.find((y) => y.i === i)?.at; return p && Math.hypot(p[0] - (x[1] + x[3]) / 2, p[1] - (x[2] + x[4]) / 2) < .11; };
  const ids = numbers.filter((x) => x.i !== "u3" && !gone.includes(x.i)).map((x) => x.id).sort();
  check(gone.length > 1 && eq(found.map((x) => "c" + x[0]).sort(), ids) && miss.length === 1 && placed(miss[0], "u3") && Math.hypot(miss[0][3] - miss[0][1], miss[0][4] - miss[0][2]) > 0 && miss[0][5] !== miss[0][7],
    "the file lists the nodes that remain by their ids, the rejected ones absent, and the added NoR where it is, with its shape", { found: found.map((x) => x[0]), ids, miss, at: numbers.find((x) => x.i === "u3"), middle: miss.map(middle) });
  check(gt.nodes.every((x) => x.length === 9) && !("format" in gt) && !("mask" in gt) && !/candidate|approved|checked/.test(JSON.stringify({ ...gt, history: null })), "it holds no verdict and no mask", Object.keys(gt));  // word-ban waived: a guard that the word is gone
  const yes = new Set();
  for (const a of logged) if (a.type === "approve" || a.type === "unapprove") for (const id of [a.id].flat()) a.type === "approve" ? yes.add(id) : yes.delete(id);
  const kept = gt.nodes.map((x) => x[0]).filter((x) => yes.has(x)), kinds = logged.map((a) => a.type);
  check(kept.length === approved.length && kept.includes(miss[0]?.[0]) && kinds[0] === "run" && ["add", "approve", "delete"].every((k) => kinds.includes(k)), "its history says which were approved, the added NoR one of them", { kept, approved, kinds });
  check(Array.isArray(gt.history.lines) && gone.every((i) => logged.some((a) => a.type === "delete" && "c" + a.node === numbers.find((x) => x.i === i).id)) && out.cands.every((x) => /^c\d+$/.test(x.id) && !("blk" in x) && !("mask" in x)), "it holds the run, with no masks, and the delete of each rejected node", [gone, kinds]);
  check(gt.image.location.source === "local", "it says the image was local", gt.image);

  chapter("the side bar dragged to its narrowest, in a narrow window and a wide one");
  await goTo(nodes[1].key);
  const barWide = () => page.$eval("#left", (b) => Math.round(b.getBoundingClientRect().width)), barWas = await barWide(), grip = await page.locator("#gutter-left").boundingBox();
  await page.mouse.move(grip.x + grip.width / 2, grip.y + 300); await page.mouse.down();
  await page.mouse.move(20, grip.y + 300, { steps: 3 }); await page.mouse.up();
  check(await barWide() < barWas && await barWide() <= 210, "the side bar is as narrow as it goes", [barWas, await barWide()]);
  for (const [width, height] of [[1000, 900], [1600, 900], [1200, 700]]) {
    await page.setViewportSize({ width, height });
    await inProportion(`${width} px wide`, "task-card");
  }

  chapter("other counts of tiles, then every task done");
  check(await page.$eval("#gt-areas", (m) => m.value === "10" && m.options.length === 8 && !m.closest("[hidden]")), "the Tiles menu shows, at NoR's 10 × 10");
  const done10 = [A, other.a];
  await page.selectOption("#gt-areas", "2");
  s = await now();
  const W2 = await walk();
  check(s.checked === 0 && s.bar.length === 4 && W2.filter((x) => x.key.startsWith("a:")).length === 4 && outOfOrder(W2, 2) < 0 && s.cur === W2.find((x) => !x.done)?.key,
    "2 × 2: four tiles, each with the nodes in it top to bottom, then the NoR added, then its check; what was checked too little of any", s);
  await look(page, () => { for (const x of nor.walk()) if (x.a === 1 && x.c && !x.done) nor.decide(x.c.i, "reject"); nor.goTo("a:1"); });
  await page.click("#area-ok");
  await page.selectOption("#gt-areas", "10");
  s = await now();
  const inQuarter = (a) => { const r = Math.floor(a / 10), k = r % 2 ? 9 - (a % 10) : a % 10; return r < 5 && k >= 5; };
  check(s.checked === 25 + done10.filter((a) => !inQuarter(a)).length, "back at 10 × 10, the quarter checked is its 25 tiles, with those checked before", [s.checked, done10]);
  await page.selectOption("#gt-areas", "4");
  await look(page, () => { for (const x of nor.walk()) if (x.c && !x.done) nor.decide(x.c.i, "reject"); });
  check(await colour() === "part", "with every node voted on but the tiles not checked the Upload button is orange", await colour());
  await look(page, () => nor.goTo(nor.walk().find((x) => !x.done)?.key ?? null));
  // each tile's check only has to be made, through its own button, with no draw awaited between
  await act(page, () => { for (let k = 0; k < 20 && nor.state.task === "missed"; k++) $("#area-ok").click(); });
  s = await now();
  check(s.task === "submit" && s.checked === 16 && s.bar.every((b) => b.fill === 1) && await colour() === "done", "every task done: Submit, its button green", [s, await colour()]);
  check(await page.$$eval('#gt-tasks > li[data-task]:not([data-task="submit"]):not([data-task="edits"])', (l) => l.length === 16 && l.every((x) => x.classList.contains("done"))), "every tile's row is done");
  check(await crumbs() === "Load image › Run algorithm › Review all items › Upload | ", "every step is done", await crumbs());

  chapter("another device takes the work up");
  const kept1 = await verdicts(), saved = await look(page, () => ({ finder: nor.state.meta.finder, checked: nor.model().checked, places: [...nor.model().nodes, ...nor.model().deleted].map((c) => `${Math.round(c.x)},${Math.round(c.y)}`).sort() }));
  await idle(page);
  const drafts = await storedDrafts(page), finder = ["tl", "rf"].find((k) => k !== saved.finder);
  await mine.close();
  // its default finder is another one, and its study names no count of tiles
  const second = deviceOf({ stage: "Develop", files: FROM_HERE, groundTruth: { areas: null } }).keepsDrafts(drafts);
  await defaultIs(await second.context(), "nor", finder);
  page = await studyOn(second);
  acceptsDialogs(page);
  await page.setInputFiles("#file", image);
  await page.waitForFunction(() => $("#annotate-local").checkVisibility());
  await page.click("#annotate-local");
  mustHold(await look(page, () => nor.state.meta?.drafted && $("#busy").hidden && !document.documentElement.hasAttribute("data-held")), "Continue local work enters the draft, with no run");
  const taken = await look(page, () => ({ finder: nor.state.meta.finder, checked: nor.model().checked, places: nor.state.order.map((c) => `${Math.round(c.cx)},${Math.round(c.cy)}`).sort(),
    votes: [...nor.state.forced.keys()].every((i) => [...nor.model().nodes, ...nor.model().deleted].some((c) => c.i === i && Math.round(c.x) === Math.round(nor.state.spots[i].cx) && Math.round(c.y) === Math.round(nor.state.spots[i].cy))) }));
  check(taken.finder === saved.finder && eq(taken.places, saved.places) && taken.votes && eq(await verdicts(), kept1), `on a device whose finder is ${finder}, the draft's nodes are ${saved.finder}'s, each vote on its own, with the lines moved and the NoR added`, { taken, saved, now: await verdicts(), kept1 });
  check(saved.checked.length > 0 && eq(taken.checked, saved.checked), "... and what was checked of the field", [taken.checked, saved.checked]);
  const drawn = await look(page, () => ({ groups: document.querySelectorAll("#overlay g[data-layer='nor'] > g[data-i] .hit").length, outlines: [...document.querySelectorAll("#overlay g[data-layer='nor'] > g[data-i] path")].filter((p) => p.getAttribute("d")).length }));
  check(drawn.groups === total && drawn.outlines === 0, "each node is drawn from its box, with no outline", drawn);
  tasks = await taskKeys();
  check(eq(tasks, ["a0", "submit"]) && !(await shown("#gt-areas")) && "its study names no count: one tile, the whole field, then Submit, and no Tiles menu", [tasks, await now()]);

  chapter("opens the file, to look at and then to edit");
  await page.click("#edit-mode");
  await page.waitForFunction(() => !document.documentElement.hasAttribute("data-annotating"));
  await page.click("#annotate-clear");
  await page.waitForFunction(() => window.shellForTests.page.get("analysis") === "none");
  await page.setInputFiles("#annotate-file-input", file);
  await page.waitForFunction(() => window.shellForTests.page.get("analysis") === "view");
  const ringed = await page.$$eval("#overlay .truth-marks circle", (c) => c.length);
  check(ringed === approved.length && ringed < gt.nodes.length, "the NoRs its history says a person approved are ringed", { ringed, approved });
  await page.click("#edit-mode");
  await page.waitForFunction(() => document.documentElement.hasAttribute("data-annotating") && $("#busy").hidden && !!nor.model());
  await settle();
  const entered = await look(page, () => ({ rings: document.querySelectorAll("#overlay .truth-marks").length, approved: [...nor.model().nodes, ...(nor.model().added ?? [])].filter((c) => c.approved).length }));
  check(!entered.rings && entered.approved === approved.length, "in edit mode the rings go, the file's verdicts the session's", entered);
  await second.close();

  chapter("the published study: the slide's summary");
  const published = deviceOf({ stage: "Review", groundTruth: { areas: 10 } }, { viewport: { width: 1000, height: 900 }, keeps: { ...MASK, ...NARROW } });
  page = await studyOn(published);
  await openFromDrive(page, image);
  await page.waitForFunction(() => !document.querySelector("#run").disabled);
  await annotateIfAsked(page, "#run");
  if (await page.isVisible("#run")) await page.click("#run");
  await page.waitForFunction(() => window.nor?.state.passes && $("#busy").hidden);
  await look(page, () => { $("#notice").hidden = true; });
  await idle(page);
  check(await look(page, () => { const at = nor.document().image.location; return at.source === "drive" && !!at.drive_id; }), "the model names where the image is on Drive");
  check(await shown("#summary-box") && !(await shown("#tasks-box")) && !(await page.$("#show")) && await shown("#model") && await page.isHidden("#gt-submit"), "it has its summary and its Model menu, no tasks and no Upload");
  check(await page.$$eval("#overlay .mask-marks .edge", (e) => e.length) > 0, "the mask lassoed before is drawn with the summary");
  await page.click("#model summary");
  check(eq(await modelRows(), ["Finalists", "Rejected by you", "node numbers", "measuring lines"]), "the Model menu's rows: the finalists and those rejected, then the numbers and lines", await modelRows());
  await page.click("#model summary");
  check(!(await page.isVisible("#selected-box")), "no card shows with nothing selected");
  const sc = await page.locator("#scroller").boundingBox();
  await page.mouse.move(sc.x + sc.width / 2, sc.y + sc.height / 2);
  await page.mouse.wheel(200, 0); // a sideways swipe steps to the first node
  await page.waitForSelector("#selected-box", { state: "visible" });
  for (const width of [1000, 1600]) {
    await page.setViewportSize({ width, height: 900 });
    await idle(page);
    const at = await look(page, () => {
      const box = (s) => { const e = document.querySelector(s); if (!e) return null; const r = e.getBoundingClientRect(); return { l: r.left, t: r.top, r: r.right, b: r.bottom }; };
      return { sel: box("#selected-box"), view: box("#image-view"), mm: box("#minimap"), crop: box("#selected .crop-wrap canvas, #selected .crop-wrap img"), prev: box("#sel-prev"), next: box("#sel-next"),
        title: document.querySelector("#selected-box h2")?.textContent || "", stepIn: !!document.querySelector("#selected .crop-wrap #sel-prev"), right: !!document.querySelector("#right"), gt: document.querySelector("#gt-submit").textContent.trim() };
    });
    check(!at.title && Math.abs(at.sel.r - at.view.r) <= 40 && Math.abs(at.sel.t - at.view.t) <= 40 && !(at.mm && at.mm.r > at.sel.l) && !at.right, `${width} px wide: the selected card is at the image's top right corner, untitled, clear of the minimap, and there is no right bar`, at);
    check(at.sel.r - at.sel.l >= at.crop.r - at.crop.l && at.crop.r - at.crop.l >= 200 && at.stepIn && at.prev.b <= at.crop.b + 1 && at.prev.t >= at.crop.t && at.next.l >= at.prev.r - 1, "... no narrower than its crop, previous and next side by side over the crop's bottom", at);
    check(at.gt === "Update Common Model", "... and the hidden Upload is worded for the common model", at.gt);
    await inProportion(`... ${width} px wide`, "selected");
  }
  check(!/Rejected/.test(await page.textContent("#summary")), "the summary lists no filter reasons");
  const middleOf = await look(page, () => { const v = $("#scroller").getBoundingClientRect(), b = $("#base").getBoundingClientRect(); return [(Math.max(v.left, b.left) + Math.min(v.right, b.right)) / 2, (Math.max(v.top, b.top) + Math.min(v.bottom, b.bottom)) / 2]; });
  check(!(await menuAt(middleOf)).length && await look(page, ([x, y]) => !!document.elementFromPoint(x, y)?.closest("#scroller"), middleOf), "a right click on the image opens no menu: adding a NoR is an edit");
  await page.keyboard.press("Escape");

  chapter("the summary's mask");
  await page.click("#mask-clear");
  const hists = await look(page, () => {
    const ss = nor.summaryRows(nor.state.passes.filter(nor.inMask)).map(([, s]) => s);
    return [...document.querySelectorAll("#summary .hist")].map((h, k) => {
      const line = h.querySelector(".mean"), x = +line.getAttribute("x1"), b = h.querySelectorAll(".bar");
      const at = (i) => +b[i].getAttribute("x"), lo = at(0), hi = at(b.length - 1) + +b[0].getAttribute("width");
      return { said: h.firstElementChild.textContent.includes(nor.fmt(ss[k].mean)), where: Math.abs((x - lo) / (hi - lo) - (ss[k].mean - ss[k].min) / (ss[k].max - ss[k].min)) < 0.02,
        axis: [...h.querySelectorAll("text")].some((t) => t.textContent === String(Math.max(...[...b].map((r) => +r.textContent)))) };
    });
  });
  check(!(await page.$("#summary table")) && hists.length >= 3 && hists.every((h) => h.said && h.where && h.axis), "each histogram names its mean, draws it where it falls and has a count axis, and no table repeats them", hists);
  // a closed lasso through points given as fractions of the image
  const lasso = async (pts) => {
    await page.click("#mask-add");
    const box = await look(page, () => { const b = $("#base").getBoundingClientRect(); return { l: b.left, t: b.top, w: b.width, h: b.height }; }), at = ([x, y]) => [box.l + x * box.w, box.t + y * box.h];
    await page.mouse.move(...at(pts[0])); await page.mouse.down();
    for (const p of [...pts.slice(1), pts[0]]) await page.mouse.move(...at(p), { steps: 6 });
    await page.mouse.up();
  };
  const square = (a, b) => [[a, a], [b, a], [b, b], [a, b]];
  // the finalists whose centre lies in the middle square, less those in the hole
  const inside = (hole) => look(page, (hole) => nor.state.order.filter((c) => {
    const x = c.cx / st.W, y = c.cy / st.H, within = (a, b) => x > a && x < b && y > a && y < b;
    return within(0.27, 0.77) && !(hole && within(0.4, 0.6)) && nor.result(c.i) === null;
  }).length, hole);
  const head = () => page.textContent("#summary > div"), edges = () => page.$$eval("#overlay .mask-marks .edge:not(.under)", (e) => e.length), passes = await look(page, () => nor.state.passes.length);
  await lasso(square(0.27, 0.77));
  const fit = await look(page, () => ({ w: st.W * st.zoom, h: st.H * st.zoom, sw: $("#scroller").clientWidth, sh: $("#scroller").clientHeight }));
  check(fit.w <= fit.sw + 1 && fit.h <= fit.sh + 1, "Add mask shows the whole image", fit);
  const n1 = await inside(false), n2 = await inside(true);
  mustHold(n1 > 0 && n1 < passes && n2 < n1, "the lasso holds some nodes and not others, and so does its hole", [n1, n2, passes]);
  check((await head()).startsWith(`${n1} NoRs inside the mask`), "the summary counts only the finalists inside the mask", await head());
  check(await edges() === 1 && !(await page.$("#overlay .mask-marks .fill")), "one area is drawn as its border only");
  // the finalists inside over the lassoed square, a quarter of the image, in mm²; the CSV's fourth to sixth columns are
  // the measurement, its unit and its value (req/shell/summary/download)
  const mm2 = await look(page, () => 0.25 * st.W * st.H * st.um * st.um * 1e-6);
  const [sheet] = await Promise.all([page.waitForEvent("download"), page.click("#summary-dl")]);
  const density = parseFloat(fs.readFileSync(await sheet.path(), "utf8").trim().split("\n").map((r) => r.split(",")).find((r) => r[3] === "Density" && r[4] === "per mm²")?.[5]);
  check(Math.abs(density / (n1 / mm2) - 1) < 0.05 && (await page.textContent("#summary .density")).includes(Math.round(density).toString()), "the Summary CSV and the summary give the finalists' density inside the mask", [density, n1 / mm2, await page.textContent("#summary .density")]);
  await lasso(square(0.4, 0.6));
  check((await head()).startsWith(`${n2} NoRs inside the mask`) && await edges() === 2 && !!(await page.$("#overlay .mask-marks .fill")), "a lasso inside the mask cuts a hole, and is tinted", [await head(), n2, await edges()]);
  const doc = await look(page, () => ({ nodes: nor.document().nodes.length, order: nor.state.order.length, mask: "mask" in nor.document(), approved: nor.model().nodes.filter((c) => c.approved).length }));
  check(doc.nodes === doc.order && !doc.approved && !doc.mask, "the ground truth ignores the mask", doc);
  const nodesTable = async () => {
    await page.click("#analysis-dl");
    const [csv] = await Promise.all([page.waitForEvent("download"), page.click('#analysis-dl-menu [data-key="nodes"]')]);
    const [head, ...rows] = fs.readFileSync(await csv.path(), "utf8").trim().split("\n");
    return { name: csv.suggestedFilename(), head, named: rows.map((r) => +r.split(",")[0]).sort((a, b) => a - b) };
  };
  const masked = await nodesTable();
  check(masked.named.length === n2, "Nodes (CSV) holds the nodes inside the mask alone", [masked.named, n2]);
  await page.click("#mask-clear");
  const table = await nodesTable();
  check(/_nodes\.csv$/.test(table.name) && table.head.startsWith("n,x_px,y_px,decision,lengths,")
    && eq(table.named, Array.from({ length: doc.order }, (_, k) => k + 1)),
    "with the mask cleared it saves every node, named by its number", table);
  await published.close();
} catch (e) {
  check(false, "the story went on to its end", String(e?.stack ?? e));
}
await w.end();
