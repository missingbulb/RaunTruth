// Drives the page (web/) in headless Chromium with the stand-in worker of the layout test, answering from
// real results (ANSWERS, written by tests/test_memory.py), and checks the ground-truth tasks: in a GT study
// Ground Truth Tasks takes Summary's place and the image is the only view (req/nor/truth/tasks,
// req/shell/views/second); the tasks are one walk through the image's areas, with Back and Skip
// (req/nor/truth/order); the image marks what is reviewed, under a task-named Show menu (req/nor/truth/marks,
// req/nor/show-menu, req/shell/image/toolbar); while tagging a key gives each button's answer (req/nor/truth/keys); the summary's mask
// waits for the summary (req/nor/summary/mask); in a Review study the summary is back. Prints what it saw; exits 1
// on a failure, 2 when it cannot run.
//   node tests/truth_tasks_page_driver.mjs ANSWERS IMAGE
import { annotateIfAsked } from "../../../web-tests/annotating.mjs";
import { EARLY } from "../../../web-tests/early_messages.mjs";
import { fileURLToPath } from "node:url";
import path from "node:path";

import { world } from "../../../web-tests/world.mjs";
import { openFromDrive } from "../../../web-tests/drive_open.mjs";
import { legend, legendRows, keepStudyKeyListeners, studyTakes } from "../../../web-tests/keys_legend.mjs";
import { pw, launch, check, mustHold } from "../../../web-tests/harness.mjs";
import { serveSite } from "../../../web-tests/site_server.mjs";
import { frames } from "../../../web-tests/page_frames.mjs";
import { idle } from "../../../web-tests/page_until.mjs";
import { record, scripted, animated } from "../../../web-tests/page_motions.mjs";

const [answers, image] = process.argv.slice(2);
const repo = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "..", "..");

const STAND_IN = `
const A = await (await fetch("answers/answers.json")).json();
const bin = async (n) => new Uint8Array(await (await fetch("answers/" + n)).arrayBuffer());
let finder;
postMessage({ type: "ready", info: {}, secs: 0 });
onmessage = async ({ data: m }) => {
  if (m.type === "open") {
    postMessage({ type: "held", secs: 0 });
  } else if (m.type === "call" && m.action === "run") {
    finder = m.args.algorithm; const seg = await bin("seg_" + finder + ".bin");
    postMessage({ type: "result", action: "run", meta: A.detected[finder], bytes: seg, secs: 0 }, [seg.buffer]);
  } else if (m.type === "call") {
    // the page asks Python for nothing but a run (req/nor/find/nors-only)
    postMessage({ type: "error", text: "the page asked Python for " + m.action + ", not a run" });
  }
};`;

const { origin, server } = await serveSite({
  "/web/worker.js": () => EARLY + STAND_IN,
  "/web/answers/": { dir: answers },
});

const browser = await launch(pw), w = world(browser, origin);
// ground truth is made by someone the store lets save it (req/shell/annotate/no-save)
const tagger = w.tagger("nor");
const done = async (code) => { await browser.close(); server.close(); process.exit(code); };

// a summary mask the user lassoed on this image before, in the Viewer
const MASKED = [[[0, 0], [60, 0], [60, 60], [0, 60]]];
// the pictures off the site the page asked for
const pictures = [];
// stage: the study's as served, in place of the committed one; more: other keys of its study.json, the same way
async function open(stage, more = {}) {
  tagger.savedSettings(null);
  const device = w.device().signedInAs(tagger).withEditHistoryShown().with({ viewport: { width: 1200, height: 700 } }).withStudy("nor", { ...(stage ? { stage } : {}), ...more })
    .keeps({ ["nor-mask-v1:" + path.basename(image)]: JSON.stringify(MASKED) });
  const ctx = await device.context();
  await keepStudyKeyListeners(ctx);
  await record(ctx);
  ctx.on("request", (q) => { if (q.resourceType() === "image" && !q.url().startsWith(origin) && /^https?:/.test(q.url())) pictures.push(q.url()); });
  const page = await device.opens("nor", { until: "none" });
  await page.waitForFunction(() => !!document.querySelector("#run") && document.querySelector("#status").textContent.startsWith("Ready"));
  await openFromDrive(page, image);
  await page.waitForFunction(() => !document.querySelector("#run").disabled);
  await annotateIfAsked(page, "#run");
  await page.waitForFunction(() => window.nor?.state.passes && $("#busy").hidden);
  await page.evaluate(() => { $("#notice").hidden = true; });
  return page;
}
const shown = (page, sel) => page.evaluate((s) => { const e = document.querySelector(s); return !!e && e.getClientRects().length > 0 && getComputedStyle(e).visibility !== "hidden"; }, sel);

// ---- a GT study: the tasks in the left bar, the image alone in the main area ----
let page = await open();
mustHold(await shown(page, "#tasks-box") && await shown(page, "#summary-box"), "Ground Truth Tasks is in the left bar, beside Summary, the image carrying a model");
// req/shell/study/article: the study's article, a link in the header that opens apart from the page
const article = await page.$eval("#article-link", (a) => ({ shown: a.getClientRects().length > 0, href: a.href, target: a.target, rel: a.rel, text: a.textContent.trim() }));
mustHold(article.shown && article.href === "https://docs.google.com/document/d/1bv3iQPHhjCzYWPgaxIca8qeHcz1cdgII0L1uc7PhdbU/edit?tab=t.0" && article.target === "_blank" && /noopener/.test(article.rel) && article.text === "Article",
  "the header links to the study's article, opening in a tab of its own", article);
const tasks = await page.$$eval("#gt-tasks > li:not([data-task=edits])", (li) => li.map((l) => l.dataset.task));
mustHold(tasks.length === 101 && tasks.slice(0, 100).every((t, a) => t === "a" + a) && tasks[100] === "submit", "the tasks in order: an area each, along the walk, then Submit", tasks);
mustHold(await page.$eval("#gt-submit", (b) => !!b.closest('#gt-tasks > li[data-task="submit"]')), "Save is the last task");

// req/nor/truth/order: one walk through the areas, the rows of areas back and forth; in each its finalists, the NoRs
// added there, each top to bottom, and last the area's check
const area = (c, W, H, n = 10) => { const r = Math.min(n - 1, Math.floor((c.cy / H) * n)), k = Math.min(n - 1, Math.floor((c.cx / W) * n)); return r * n + (r % 2 ? n - 1 - k : k); };
const walk = () => page.evaluate(() => nor.walk().map((x) => ({ key: x.key, a: x.a, t: x.t, cy: x.c?.cy, cx: x.c?.cx })));
let W = await walk();
const [IW, IH] = await page.evaluate(() => [st.W, st.H]);
{
  const rank = { pass: 0, missed: 1 };
  const bad = W.findIndex((x, k) => {
    if (x.cy != null && area(x, IW, IH) !== x.a) return true;
    const p = W[k - 1]; if (!p) return false;
    if (p.a !== x.a) return p.key !== "a:" + p.a || p.a > x.a; // an area ends with its check, and the next follows
    return p.key.startsWith("a:") || rank[p.t] > rank[x.t] || (p.t === x.t && p.cy > x.cy);
  });
  const areas = W.filter((x) => x.key.startsWith("a:")).length, cands = new Set(W.filter((x) => x.cy != null).map((x) => x.a)).size;
  mustHold(bad < 0 && areas === 100 && cands > 1 && W.filter((x) => x.t === "pass").length > 2,
    `one walk through the 100 areas, ${cands} of them holding candidates: finalists, added, then the area's check`, bad < 0 ? undefined : W.slice(Math.max(0, bad - 2), bad + 2));
}
const isDone = (x) => page.evaluate((key) => nor.walk().find((y) => y.key === key)?.done, x.key);
// the walk's next item not done after key
// the walk sent to a step, as the study's drivers go to one, once what that set off is painted (the buttons' keys follow
// a frame later) and its card has come to rest: while a card slides in, the one leaving still holds its own buttons and handles
const cardAtRest = () => page.waitForFunction(() => !document.querySelector("#task-stage .leaving") && !$("#task-stage").getAnimations({ subtree: true }).length);
const goTo = async (k) => { await page.evaluate((k) => nor.goTo(k), k); await frames(page); await cardAtRest(); };
const nextOpen = async (key) => {
  const xs = await page.evaluate(() => nor.walk().map((x) => ({ key: x.key, done: x.done }))), k = xs.findIndex((x) => x.key === key);
  return [...xs.slice(k + 1), ...xs.slice(0, Math.max(k, 0))].find((x) => !x.done)?.key ?? null;
};

const now = () => page.evaluate(() => ({ cur: nor.state.cur, task: nor.state.task, sel: nor.state.sel, shell: window.shellForTests.tasks.current(), card: document.querySelector("#task-card .card")?.dataset.i,
  rows: [...document.querySelectorAll("#gt-tasks > li:not([data-task=edits])")].filter((l) => l.getClientRects().length).map((l) => l.querySelector(".task-head .t, .task-head #gt-submit").textContent.replace(/\s+/g, " ").trim()),
  open: document.querySelector("#gt-tasks > li.now")?.dataset.task, back: !$("#task-back").disabled,
  steps: [...document.querySelectorAll("#gt-tasks > li.now .gt-steps button")].map((b) => b.textContent.trim()),
  step: document.querySelector('#gt-tasks > li.now .gt-steps button[aria-pressed="true"]')?.dataset.step ?? null,
  finalists: nor.walk().filter((x) => x.t === "pass" && x.done).length, checked: nor.state.areas.size, areas: nor.walk().filter((x) => x.key.startsWith("a:")).length,
  bar: [...document.querySelectorAll("#gt-bar > span")].map((b) => ({ grow: +getComputedStyle(b).flexGrow, fill: +b.style.getPropertyValue("--done") })) }));
// an area's rectangle in whole pixels, [x, y, w, h]: a pixel is in the area its column and row fall in
const rectOf = (a, n = 10) => { const r = Math.floor(a / n), k = r % 2 ? n - 1 - (a % n) : a % n, e = (v, L) => Math.ceil(v * L / n); return [e(k, IW), e(r, IH), e(k + 1, IW) - e(k, IW), e(r + 1, IH) - e(r, IH)]; };
const same = (p, q) => !!p && !!q && p.every((v, k) => Math.abs(v - q[k]) < 1e-6);
// req/shell/ground-truth/tagging: found, annotating, the walk is open at its first item
const ring = () => page.$eval("#overlay .ring", (r) => ({ shown: r.style.display !== "none" && getComputedStyle(r).display !== "none", stroke: getComputedStyle(r).stroke })).catch(() => ({ shown: false }));
const frame = () => page.evaluate(() => { const f = document.querySelector("#overlay .area-frame"); return f && f.style.display !== "none" && getComputedStyle(f).display !== "none" ? ["x", "y", "width", "height"].map((k) => +f.getAttribute(k)) : null; });
const tagRows = () => page.evaluate(() => ["show-gt-frame"].map((id) => $("#" + id).disabled));
let s = await now();
mustHold(W[0].cy != null, "the walk's first step is a candidate's, so a card opens with it", W[0]);
mustHold(await page.evaluate(() => !document.querySelector("#gt-start")), "there is no Start GT tagging: annotating is the walk");
mustHold(s.cur === W[0].key && !s.back && s.open === "a" + W[0].a && s.step === W[0].t && (W[0].cy == null || (await ring()).shown) && same(await frame(), rectOf(W[0].a)),
  "found, annotating opens the walk's first item in its framed area (ringed when it is a candidate), with nothing to go back to", s);
mustHold(!(await tagRows()).some(Boolean), "and the Show menu's Frame row is on", await tagRows());
// req/nor/truth/tasks: the open area's row alone, then Submit; its steps at its head, each saying how far it has come
const inFirst = W.filter((x) => x.a === W[0].a && x.t === "pass").length;
mustHold(s.rows.length === 2 && s.rows[0] === `Area ${W[0].a + 1}` && /Save|Update/.test(s.rows[1])
  && JSON.stringify(s.steps) === JSON.stringify([`Finalists 0/${inFirst}`, "Missed to do"])
  && !s.rows.some((r) => /review/i.test(r)) && await page.$$eval("#tasks-box", (b) => !/\d+ of \d+/.test(b[0].textContent)), "the open area's row, its steps Finalists and Missed, then Submit", s);
mustHold(await page.$$eval("#gt-counters > button", (c) => c.every((b) => b.hidden)), "no counter per area");
// the bar, a part per area as long as its steps, filled as far as done
const stepsIn = (a) => W.filter((x) => x.a === a).length;
mustHold(s.bar.length === 100 && s.bar.every((b, a) => b.grow === stepsIn(a)) && s.bar.every((b) => b.fill === 0), "the bar has a part per area, as long as its steps", s.bar);
const fits = await page.evaluate(() => { const b = $("#gt-bar"), r = b.getBoundingClientRect(), box = $("#analysis-box").getBoundingClientRect();
  return { over: b.scrollWidth - b.clientWidth, right: Math.round(box.right - r.right), last: Math.round(box.right - b.lastElementChild.getBoundingClientRect().right) }; });
mustHold(fits.over <= 0 && fits.right >= 0 && fits.last >= 0, "the hundred parts fit inside the Analysis box", fits);

// a step clicked goes to its first item not done in the area
await page.click('#gt-tasks > li.now .gt-steps button[data-step="missed"]');
s = await now();
mustHold(s.cur === "a:" + W[0].a && s.step === "missed" && s.open === "a" + W[0].a, "Missed goes to the area's check", s);
await page.click('#gt-tasks > li.now .gt-steps button[data-step="pass"]');
const first = W[0];
s = await now();
mustHold(s.cur === first.key && s.card === first.key.slice(2) && s.step === "pass", "Finalists goes to the area's first finalist not done", s);
// once the card it slid in over has gone
await page.waitForFunction(() => !document.querySelector("#task-stage .leaving"));
mustHold(await page.$$eval("#tasks-box .card", (c) => c.length) === 1, "one card at a time");
// the open row carries the cogwheel, Back and Skip; the card is the crop and big thumbs under it
const look = await page.evaluate(() => {
  const r = (e) => e.getBoundingClientRect(), d = $("#task-card .card"), crop = r(d.querySelector(".crop canvas")), up = r(d.querySelector(".verdict .up"));
  const head = document.querySelector("#gt-tasks > li.now .task-head");
  const box = r($("#gt-tasks")), down = r(d.querySelector(".verdict .down"));
  return { share: crop.width / box.width, under: up.top >= crop.bottom - 1 && Math.abs(up.top - down.top) < 1 && down.left > up.left, big: up.width >= 60 && up.height >= 36,
    head: !!d.querySelector(".head, .num, .state, .goto"), ticks: [...document.querySelectorAll("#gt-tasks > li:not(.done) .tick")].filter((t) => t.offsetParent).length,
    cog: !!head.querySelector("#card-menu summary svg") && !$("#card-menu summary").textContent.trim() && !$("#card-menu").open,
    skip: head.contains($("#task-skip")) && /skip/i.test($("#task-skip").textContent), back: head.contains($("#task-back")) && /back/i.test($("#task-back").textContent),
    hints: [...head.querySelectorAll("#task-skip kbd, #task-back kbd")].filter((k) => k.checkVisibility()).length };
});
mustHold(look.share >= 0.97 && look.under && look.big && !look.head && !look.ticks && look.cog && look.skip && look.back && !look.hints,
  "the open row has the cogwheel, Back and Skip, with no shortcut shown on them (owner, 2026-11-30); the crop takes the box's width, big thumbs side by side under it, no number or go-to, no marks on tasks not done", look);
await page.click("#card-menu summary");
mustHold(await page.evaluate(() => { const p = $("#card-menu .pop"), r = p.getBoundingClientRect(); return getComputedStyle(p).position === "fixed" && r.height > 40 && !!$("#opt-borders").offsetParent; }),
  "the cogwheel opens the options as a popup");
// wholly inside the window, though the cogwheel is by the left bar's left edge (req/shell/popups/placement)
const options = await page.evaluate(() => { const r = $("#card-menu .pop").getBoundingClientRect(); return { left: r.left, right: r.right, bottom: r.bottom, vw: innerWidth, vh: innerHeight }; });
check(options.left >= 8 && options.right <= options.vw - 8 && options.bottom <= options.vh - 8, "and the options open inside the window", options);
await page.click("#card-menu summary");

// req/nor/truth/marks: waiting, a faint outline and nothing else; decided, its outline gone and nothing cut out
const holes = () => page.evaluate(() => [...document.querySelectorAll("#done-mask-clip polygon")].map((p) => { const q = p.getAttribute("points").split(" ").map((v) => v.split(",").map(Number)), xs = q.map((v) => v[0]), ys = q.map((v) => v[1]); return [Math.min(...xs), Math.min(...ys), Math.max(...xs) - Math.min(...xs), Math.max(...ys) - Math.min(...ys)]; }));
const mark = (i) => page.evaluate((i) => {
  const g = document.querySelector(`#overlay g[data-i="${i}"]`), out = g.querySelector("path:not(.red)"), cs = getComputedStyle(out);
  const c = nor.candOf(i), holes = [...document.querySelectorAll("#done-mask-clip polygon")].map((p) => { const q = p.getAttribute("points").split(" ").map((v) => v.split(",").map(Number)), xs = q.map((v) => v[0]), ys = q.map((v) => v[1]); return [Math.min(...xs), Math.min(...ys), Math.max(...xs) - Math.min(...xs), Math.max(...ys) - Math.min(...ys)]; });
  const cut = holes.some(([x, y, w, h]) => x <= c.bb[0] - 2 + 1e-6 && y <= c.bb[1] - 2 + 1e-6 && x + w >= c.bb[2] + 2 - 1e-6 && y + h >= c.bb[3] + 2 - 1e-6);
  const seen = (e) => { for (; e && e.id !== "overlay"; e = e.parentElement) if (getComputedStyle(e).display === "none") return false; return true; };
  const shownLines = [...g.querySelectorAll(".lines line")].filter(seen);
  return { cls: g.getAttribute("class"), stroke: cs.stroke, opacity: +cs.strokeOpacity, width: cs.strokeWidth, outline: cs.display, num: getComputedStyle(g.querySelector(".num")).display, cut,
    cross: shownLines.length, red: shownLines.filter((l) => l.classList.contains("r")).length, glyphs: [...g.querySelectorAll("tspan")].filter(seen).length };
}, i);
const second = W.filter((x) => x.t === "pass")[1];
let m = await mark(+second.key.slice(2));
mustHold(/\btodo\b/.test(m.cls) && Math.abs(m.opacity - 0.8) < 0.01 && m.width === "1px" && !m.cut && m.num === "none" && m.stroke === "rgb(255, 255, 255)" && m.cross === 2 && !m.red && !m.glyphs,
  "a candidate waiting is a thin white outline, 80% opaque, with the cross of its length and width and no glyph", m);
// req/shell/ground-truth/area-map: while tagging the minimap shows the areas, the walk's own marked
const areaMap = () => page.evaluate(() => { const mm = $("#minimap"), b = [...mm.querySelectorAll(".mm-areas button")];
  return { shown: mm.checkVisibility(), inTasks: !!mm.closest("#gt-strip"), cells: b.length, now: b.filter((x) => x.classList.contains("now")).map((x) => +x.dataset.area),
    done: b.filter((x) => x.classList.contains("done")).map((x) => +x.dataset.area) }; });
let am = await areaMap();
mustHold(am.shown && am.inTasks && am.cells === 100 && am.now.length === 1 && am.now[0] === first.a && !am.done.length, "while tagging the minimap shows the 100 areas in the Analysis Tasks, the walk's own marked, none done", am);
const rung = await ring();
mustHold(rung.shown && rung.stroke === "rgb(255, 212, 0)", "the current candidate has a yellow ring", rung);
// the view come to rest where it was sent: the image's point x, y at its centre, or as near as the image's edge lets it
// the framed area wholly in view, and the scroll unmoved since the last frame: a right click then lands where the
// frame is; one that never comes says what it last saw: whether the view was still moving, and where the frame lay
const framedAtRest = () => page.waitForFunction(() => {
  const sc = $("#scroller"), v = sc.getBoundingClientRect(), f = $("#overlay .area-frame")?.getBoundingClientRect();
  const at = [sc.scrollLeft, sc.scrollTop].join(), still = window.lastScroll === at;
  window.lastScroll = at;
  const r = (b) => b && [b.left, b.top, b.right, b.bottom].map(Math.round);
  window.lastFraming = { scroll: at, still, view: r(v), frame: r(f), scrollSize: [sc.scrollWidth, sc.scrollHeight] };
  return still && f && f.left >= v.left && f.right <= v.right && f.top >= v.top && f.bottom <= v.bottom;
}, null, { polling: "raf" }).catch(async (e) => { throw new Error(`${e.message.split("\n")[0]}; last seen: ${JSON.stringify(await page.evaluate(() => window.lastFraming))}`); });
const viewAt = (x, y) => page.waitForFunction(([x, y]) => {
  const sc = $("#scroller"), v = sc.getBoundingClientRect(), p = new DOMPoint(x, y).matrixTransform($("#overlay").getScreenCTM());
  const there = (off, at, end) => Math.abs(off) <= 1.5 || (off < 0 && at <= 0) || (off > 0 && at >= end - 1);
  return there(p.x - (v.left + sc.clientLeft + sc.clientWidth / 2), sc.scrollLeft, sc.scrollWidth - sc.clientWidth)
    && there(p.y - (v.top + sc.clientTop + sc.clientHeight / 2), sc.scrollTop, sc.scrollHeight - sc.clientHeight);
}, [x, y]);
mustHold(same(await frame(), rectOf(first.a)), "the area the walk is in is framed", [await frame(), rectOf(first.a)]);
// req/nor/summary/mask: the mask shows with the summary, which shows beside the tasks while the image carries a model
mustHold(await page.evaluate(() => nor.state.mask.length === 1 && !!document.querySelector("#overlay .mask-marks")), "the summary's mask is kept and drawn, the summary showing beside the tasks");

// req/nor/show-menu, req/shell/image/toolbar: above the image the viewer's Show, with the walk's frame, and the Model
// menu, its rows named for the tasks' markings
mustHold(await shown(page, "#show") && await shown(page, "#model"), "the Show and Model menus are above the image");
const rowsOf = (menu) => page.$$eval(`${menu} .pop label`, (l) => l.filter((x) => x.offsetParent).map((x) => x.textContent.trim()));
await page.click("#show summary");
const shows = await rowsOf("#show");
mustHold(JSON.stringify(shows) === JSON.stringify(["Markings", "Frame the area"]), "Show's rows: Markings, Frame the area", shows);
await page.click("#show summary");
await page.click("#model summary");
const rows = await rowsOf("#model");
mustHold(JSON.stringify(rows) === JSON.stringify(["Finalists", "Added NoRs"]), "Model's rows: Finalists, Added NoRs", rows);
await page.click("#model summary");
// a row clicked as a person clicks it, its menu opened first and closed after
const toggle = async (label) => {
  const menu = label === "Frame the area" ? "#show" : "#model";
  await page.click(`${menu} summary`);
  await page.locator(`${menu} .pop label:visible`, { hasText: label }).locator("input").click();
  await page.click(`${menu} summary`);
};
const hidden = (sel) => page.evaluate((s) => [...document.querySelectorAll(s)].every((e) => getComputedStyle(e).display === "none"), sel);
await toggle("Frame the area");
mustHold(!(await frame()), "Frame the area off: no frame");
await toggle("Frame the area");
await toggle("Finalists");
mustHold(await hidden(`#overlay g.pass.todo[data-i="${second.key.slice(2)}"]`), "Finalists off: no outline on a waiting finalist");
await toggle("Finalists");
mustHold(!(await hidden(`#overlay g.pass.todo[data-i="${second.key.slice(2)}"]`)) && await page.evaluate(() => JSON.parse(localStorage.getItem("nor-show-v1")).gtPass === true), "and back on, remembered");

// a verdict moves on along the walk, and cuts nothing out of the image
const i0 = +first.key.slice(2);
await page.click("#task-card .verdict .up");
s = await now();
let want = await nextOpen(first.key);
mustHold(s.cur === want && s.finalists === 1 && s.bar[first.a].fill > 0 && s.back, "a thumbs up moves on to the walk's next item and fills the bar", { s, want });
m = await mark(i0);
mustHold(/\byes\b/.test(m.cls) && !m.cut && m.outline === "none" && !(await holes()).length && !pictures.length, "voted up, its outline goes and nothing is cut out of the image", m);
// Back: the item before, to change a verdict
await page.click("#task-back");
s = await now();
mustHold(s.cur === first.key && s.card === String(i0) && await page.$eval("#task-card .verdict .up", (b) => b.classList.contains("on")), "Back returns to the item before, showing its verdict", s);
await page.click("#task-card .verdict .down");
m = await mark(i0);
s = await now();
mustHold(/\bno\b/.test(m.cls) && !m.cut && s.cur === want, "its verdict changed, voted down nothing is cut out either, and the walk goes on", { m, s });
// Skip: the walk's next item not done, with no verdict
const skipFrom = s.cur, slide = await page.evaluate(() => { $("#task-skip").click(); return { cur: nor.state.cur, anims: $("#task-card").getAnimations({ subtree: true }).length, leaving: document.querySelectorAll("#task-stage .leaving").length, cards: document.querySelectorAll("#task-card .card").length }; });
want = await nextOpen(skipFrom);
mustHold(slide.cur === want && (!skipFrom.startsWith("c:") || !want.startsWith("c:") || (slide.anims > 0 && slide.leaving === 1 && slide.cards === 1)), "Skip slides the next item in over the last", { slide, want });
mustHold(!(await isDone({ key: skipFrom })), "and leaves the skipped one without a verdict");
await page.click("#task-back");
mustHold((await now()).cur === skipFrom, "Back returns to the skipped one");
// another candidate's card slides in over the last; with the page's animations turned off
// (req/shell/resources-dialog/animations) it comes in at once, nothing sliding
{
  const [one, two] = W.filter((x) => x.t === "pass").slice(0, 2).map((x) => x.key);
  // the cards' slides as they begin and end (page_motions.mjs): the one leaving and the one coming in, each its own
  const goSee = async (k) => {
    const since = await scripted(page);
    await page.evaluate((k) => nor.goTo(k), k); await idle(page);
    // the cards' own: where the engine cannot transition a height, the task bodies' folds are scripted too
    const slid = await page.evaluate((n) => window.scriptMotions.slice(n).filter((m) => m.target.matches(".leaving, .card.task")).length, since);
    const out = slid ? await animated(page, since, ".leaving", "transform") : { missing: true };
    const into = slid ? await animated(page, since, "#task-card .card", "transform") : { missing: true };
    await cardAtRest();
    return { cur: await page.evaluate(() => nor.state.cur), slid, out: !out.missing, in: !into.missing, leaving: await page.evaluate(() => document.querySelectorAll("#task-stage .leaving").length) };
  };
  await goSee(one);
  const moving = await goSee(two);
  await goSee(one);
  await page.evaluate(() => $("#motion").click());
  const cut = await goSee(two), back = await goSee(skipFrom);
  await page.evaluate(() => $("#motion").click());
  mustHold(moving.cur === two && moving.slid === 2 && moving.out && moving.in && cut.cur === two && cut.slid === 0 && cut.leaving === 0 && back.cur === skipFrom,
    "a candidate's card slides in over the last, and at once with animations off", { moving, cut, back });
}

// a task's card: turned level, with the bars and the adjusters; changed, Undo takes it back, and no Reset measurements
await goTo(W.filter((x) => x.t === "pass").at(-1).key);
const rcard = await page.evaluate(() => ({ bars: document.querySelectorAll("#task-card .marks .bar").length, handles: document.querySelectorAll("#task-card .handle").length, tag: !!document.querySelector("#task-card .tag"), reset: !!document.querySelector("#task-card .reset-lines") }));
mustHold(rcard.bars === 3 && rcard.handles === 6 && !rcard.tag && !rcard.reset, "a task's card has the measurement bars and the six adjusters", rcard);
{
  const h = page.locator('#task-card .handle[data-k="length"][data-j="1"]'); await h.scrollIntoViewIfNeeded();
  const b = await h.boundingBox(); await page.mouse.move(b.x + b.width / 2, b.y + b.height / 2); await page.mouse.down();
  await page.mouse.move(b.x + b.width / 2 + 15, b.y + b.height / 2 - 10, { steps: 5 }); await page.mouse.up();
}
const changed = await page.evaluate(() => ({ edits: nor.state.edits.has(nor.state.sel), text: $("#task-card .card").textContent, reset: $("#task-card .reset-lines")?.textContent.trim() }));
mustHold(changed.edits && !changed.reset && !/Lengths adjusted/.test(changed.text), "its lengths changed, no Reset measurements button shows, and nothing else says so", changed);
await page.click("#gt-undo");
mustHold(await page.evaluate(() => !nor.state.edits.has(nor.state.sel)), "Undo puts the finder's lengths back");

// a candidate clicked on the image becomes the current one; the Edit History window floats over the image's corner, where the candidate may be, so the
// tagger's own switch puts it away first
await page.evaluate(() => { if ($("#history-btn").getAttribute("aria-pressed") === "true") $("#history-btn").click(); });
// one in another area than the open one, which the click opens with it (req/shell/ground-truth/selection)
const openArea = await page.evaluate(() => nor.state.area), picked = W.find((x) => x.t === "pass" && x.a !== openArea), target = +picked.key.slice(2);
await page.evaluate((i) => nor.focusOn(nor.candOf(i)), target);
await viewAt(...await page.evaluate((i) => { const c = nor.candOf(i); return [c.cx, c.cy]; }, target));
const at = await page.evaluate((i) => { const r = document.querySelector(`#overlay g[data-i="${i}"] .hit`).getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 }; }, target);
await page.mouse.click(at.x, at.y);
s = await now();
mustHold(s.task === "pass" && s.sel === target && s.card === String(target) && s.open === "a" + picked.a && s.shell?.task === "a" + picked.a && s.shell?.item === picked.key,
  "a candidate clicked on the image, in another area, is the current task's, its area open", s);
mustHold(!(await shown(page, "#selected-box")), "no card hovers over the image");

// an area done: every candidate in it decided, then its check; nothing of it is cut out, and the walk enters the next.
// The area is one with a finalist near the image's middle, clear of what floats over the view's corners
const A = W.filter((x) => x.t === "pass").sort((p, q) => Math.hypot(p.cx - IW / 2, p.cy - IH / 2) - Math.hypot(q.cx - IW / 2, q.cy - IH / 2))[0].a, inA = W.filter((x) => x.a === A && x.key.startsWith("c:"));
await page.evaluate((ks) => { for (const k of ks.slice(1)) if (!nor.state.forced.get(+k.slice(2))) nor.decide(+k.slice(2), "reject"); }, inA.map((x) => x.key));
await goTo(inA[0].key);
await page.click("#task-card .verdict .up");
s = await now();
mustHold(s.cur === "a:" + A && s.task === "missed" && s.open === "a" + A && s.step === "missed" && same(await frame(), rectOf(A)) && !(await page.isDisabled("#area-ok")), "every candidate in the area decided, the walk comes to its check, the area framed", s);
// a NoR the finder missed, added in the area, waits for its verdict there; the view framing the area first comes to
// rest
await framedAtRest();
const fr = await page.$eval("#overlay .area-frame", (f) => { const r = f.getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 }; });
await page.mouse.click(fr.x, fr.y, { button: "right" });
await page.click('#point-menu [role="menuitem"]');
s = await now();
mustHold(s.cur === "c:u1" && s.card === "u1" && s.open === "a" + A && s.step === "missed" && await page.isDisabled("#area-ok"), "an added NoR is the current item, in the Areas task, and the area waits for it", s);
await page.click("#task-card .verdict .up");
s = await now();
mustHold(s.cur === "a:" + A, "its verdict given, the walk is back at the area's check", s);
// decided, it is still an item of the area's Missed step, picked on the image as any other (req/shell/ground-truth/selection)
await framedAtRest();
const u1 = await page.evaluate(() => { const r = document.querySelector('#overlay g[data-i="u1"] .hit')?.getBoundingClientRect(); return r?.width ? { x: r.left + r.width / 2, y: r.top + r.height / 2 } : null; });
mustHold(!!u1, "a decided added NoR keeps its place to be picked on the image", u1);
if (u1) await page.mouse.click(u1.x, u1.y);
s = await now();
mustHold(s.cur === "c:u1" && s.card === "u1" && s.step === "missed" && s.shell?.item === "c:u1", "a decided added NoR clicked on the image is the current item again", s);
// removed again, Back passes over it, once the view the verdict moved is at rest
// the NoR was added at the framed area's middle, wherever the view now has it
await framedAtRest();
const mid = await page.$eval("#overlay .area-frame", (f) => { const r = f.getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 }; });
await page.mouse.click(mid.x, mid.y, { button: "right" });
const offered = await page.textContent('#point-menu [role="menuitem"]');
const removed = /Remove/.test(offered) && await page.click('#point-menu [role="menuitem"]').then(() => true, () => false);
mustHold(/Remove/.test(offered) && removed, "a right click on the added NoR offers to remove it, and Remove removes it", offered);
await page.click("#task-back");
s = await now();
mustHold(s.cur !== null && s.cur !== "c:u1" && s.task !== "submit", "Back passes over an added NoR since removed", s);
await goTo("a:" + A);
await page.click("#area-ok");
s = await now();
mustHold(!(await holes()).length && s.checked === 1 && s.cur === await nextOpen("a:" + A),
  "No missed NoRs here checks the area, cutting nothing out, and goes on to the walk's next item", s);
am = await areaMap();
mustHold(am.done.includes(A) && am.now[0] === await page.evaluate(() => nor.state.area), "the area done is marked done on the minimap, the walk's next one current", am);
// a click on an area of the minimap opens it; the walk then goes back to where it was
{
  const was = await page.evaluate(() => nor.state.cur), far = await page.evaluate(() => nor.walk().findLast((x) => !x.done).a);
  await page.click(`#minimap .mm-areas button[data-area="${far}"]`);
  mustHold(await page.evaluate(() => nor.state.area) === far && same(await frame(), rectOf(far)) && (await areaMap()).now[0] === far, "clicking an area on the minimap opens it, framed", await now());
  await goTo(was);
}

// req/shell/ground-truth/areas: the shell's Areas menu, NoR starting at 10 × 10; another count walks again from its first
// area not done, and a check stays on the pixels it covers
mustHold(await page.$eval("#gt-areas", (m) => m.value === "10" && m.options.length === 8 && !m.closest("[hidden]")), "the Areas menu shows, at NoR's 10 × 10");
await page.selectOption("#gt-areas", "2");
s = await now();
const W2 = await walk();
mustHold(s.checked === 0 && s.bar.length === 4 && W2.filter((x) => x.key.startsWith("a:")).length === 4 && W2.every((x) => x.cy == null || area(x, IW, IH, 2) === x.a)
  && s.cur === await page.evaluate(() => nor.walk().find((x) => !x.done)?.key), "2 × 2: four areas, the candidates in the quarter they lie in, one area checked of 100 too little of any", s);
// the top right quarter, its candidates decided, checked under 2 × 2
await page.evaluate(() => { for (const x of nor.walk()) if (x.a === 1 && x.c && !x.done) nor.decide(x.c.i, "reject"); nor.goTo("a:1"); });
await page.click("#area-ok");
await page.selectOption("#gt-areas", "10");
s = await now();
const inQuarter = (a) => { const r = Math.floor(a / 10), k = r % 2 ? 9 - (a % 10) : a % 10; return r < 5 && k >= 5; };
const quarterWant = 25 + (inQuarter(A) ? 0 : 1);
mustHold(s.checked === quarterWant,
  `back at 10 × 10, the quarter checked is its 25 areas, with the one checked before: ${quarterWant}`, s);

// everything decided and every area checked: Submit
await page.evaluate(() => { for (const x of nor.walk()) if (x.c && !x.done) nor.decide(x.c.i, "reject"); nor.goTo(nor.walk().find((x) => !x.done)?.key ?? null); });
// the clicks themselves are checked above; here each area's check only has to be made, through the same button
await page.evaluate(() => { for (let k = 0; k < 120 && nor.state.task === "missed"; k++) $("#area-ok").click(); });
s = await now();
mustHold(s.task === "submit" && s.checked === 100 && s.bar.every((b) => b.fill === 1) && (await page.$eval("#gt-submit", (b) => b.dataset.state)) === "done", "every task done: Submit, its icon a check", s);
mustHold(await page.$$eval('#gt-tasks > li:not([data-task="submit"]):not([data-task="edits"])', (l) => l.length === 100 && l.every((x) => x.classList.contains("done"))), "every area is checked done");
await page.close();

// ---- req/nor/truth/keys: a key per button while tagging, read by its place on the keyboard ----
page = await open();
await page.evaluate(() => { document.activeElement?.blur(); window.addEventListener("keydown", (e) => { window.lastKey = e.defaultPrevented; }); });
// a key pressed as a person does, or as a layout or a held key sends it; true when the page took it
const key = async (code, o = {}) => {
  if (!o.as) { await page.keyboard.press(code); return page.evaluate(() => window.lastKey); }
  return page.evaluate(([code, o]) => { const e = new KeyboardEvent("keydown", { code, key: o.as, repeat: !!o.repeat, bubbles: true, cancelable: true }); document.body.dispatchEvent(e); return e.defaultPrevented; }, [code, o]);
};
// the key a button shows at its end, while it is shown
const chip = (sel) => page.$eval(sel, (b) => b.offsetParent ? b.querySelector(":scope > kbd.key-on")?.textContent ?? null : null).catch(() => null);
// the legend's rows while tagging: the one view of the whole image, the NoRs over it shown or not, on 2; the Show menu's other rows
// have no row and no key; the buttons' keys on the buttons
const shownOn = (sel) => page.evaluate((s) => { const b = document.querySelector(s); return !!b && !b.disabled && b.checkVisibility(); }, sel);
const expectRows = async () => "Model 1, Markings 2, Area 4";
const KEYS = ["KeyF", "KeyJ", "Space", "Backspace", "KeyS", "KeyR", "Digit1", "Digit2", "Digit3", "Digit4"].map((code) => ({ code }));
const verdictNow = (i) => page.evaluate((i) => nor.state.forced.get(i) || null, i);
let took;
await page.evaluate(() => document.activeElement?.blur());
await goTo(first.key);
const chips = { up: await chip("#task-card .verdict .up"), down: await chip("#task-card .verdict .down"), skip: await chip("#task-skip"), back: await chip("#task-back") };
mustHold(chips.up === "F" && chips.down === "J" && chips.skip === "S" && (chips.back === "⌫" || !(await shownOn("#task-back"))), "each button shows its key: F on the thumbs up, J on the thumbs down, S on Skip, ⌫ on Back", chips);
mustHold(await legendRows(page) === await expectRows(), "tagging a candidate, the legend lists the shell's numbered views alone, 1 to 4, with F, J and S on their buttons", await legendRows(page));
const heard = await studyTakes(page, KEYS);
mustHold(heard.took.length === 0, "the study takes no shortcut key itself: the shell is the only one wiring them", heard);
s = await now();
took = await key("KeyF");
let s2 = await now();
mustHold(took && await verdictNow(i0) === "in" && s2.cur === await nextOpen(first.key) && s2.finalists === 1, "F is the thumbs up: the item is a NoR and the walk moves on", s2);
// the next item: a finalist
const second2 = W.filter((x) => x.t === "pass").find((x) => x.key !== first.key), j2 = +second2.key.slice(2);
await goTo(second2.key);
took = await key("KeyJ", { as: "ח", repeat: true });
mustHold(!took && await verdictNow(j2) === null && (await now()).cur === second2.key, "a key held down does not repeat its verdict", { took, verdict: await verdictNow(j2), cur: (await now()).cur, want: second2.key });
took = await key("KeyJ", { as: "ח" });
s2 = await now();
mustHold(took && await verdictNow(j2) === "out" && s2.cur !== second2.key, "J in a Hebrew layout is the thumbs down: not a NoR, and the walk moves on", s2);
took = await key("Backspace");
s2 = await now();
mustHold(took && s2.cur === second2.key && await page.$eval("#task-card .verdict .down", (b) => b.classList.contains("on")), "Backspace is Back: the item before, its verdict shown", s2);
mustHold(await legendRows(page) === await expectRows() && await chip("#task-back") === "⌫", "with an item behind, Back shows its key, off the legend", await legendRows(page));
took = await key("Alt+KeyS");
mustHold(!took && (await now()).cur === second2.key, "with Alt held, S does nothing");
await page.evaluate(() => { const f = document.createElement("input"); f.id = "typing"; document.body.append(f); f.focus(); });
took = await key("KeyS");
mustHold(!took && (await now()).cur === second2.key && await page.$eval("#typing", (f) => f.value) === "s", "typing in a field, S is a letter typed, not Skip");
await page.evaluate(() => document.querySelector("#typing").remove());
await page.click("#card-menu summary");
took = await key("KeyS");
mustHold(!took && (await now()).cur === second2.key, "with a menu open, S does nothing");
await page.click("#card-menu summary");
await page.evaluate(() => document.activeElement?.blur());
took = await key("KeyS");
s2 = await now();
mustHold(took && s2.cur === await nextOpen(second2.key) && await verdictNow(j2) === "out", "S is Skip: the walk's next item not done", s2);
// R is no key: a finalist's measurements changed stay, and Undo takes them back
await goTo(W.filter((x) => x.t === "pass").at(-1).key);
{
  const h = page.locator('#task-card .handle[data-k="length"][data-j="1"]'); await h.scrollIntoViewIfNeeded();
  const b = await h.boundingBox(); await page.mouse.move(b.x + b.width / 2, b.y + b.height / 2); await page.mouse.down();
  await page.mouse.move(b.x + b.width / 2 + 15, b.y + b.height / 2 - 10, { steps: 5 }); await page.mouse.up();
}
took = await key("KeyR");
mustHold(!took && await page.evaluate(() => nor.state.edits.has(nor.state.sel)) && await legendRows(page) === await expectRows(), "measured differently, R does nothing and the change stays", await legendRows(page));
await page.click("#gt-undo");
// Space: the area's check, even with a button focused
took = await key("Space");
mustHold(!took, "away from an area's check, Space does nothing of the page's");
const A2 = W.find((x) => x.key.startsWith("a:")).a;
await goTo("a:" + A2);
const okChip = await chip("#area-ok");
mustHold(await legendRows(page) === await expectRows() && await chip("#area-ok") === "Space", "on an area's check No missed NoRs here shows Space, off the legend", await legendRows(page));
took = await key("Space");
s2 = await now();
mustHold(okChip === "Space" && took && await page.evaluate((a) => nor.state.areas.has(a), A2) && s2.cur === await nextOpen("a:" + A2),
  "Space is No missed NoRs here, the area checked and the walk on", { okChip, s2 });
// 2 is the shell's Markings (req/shell/image/markings-key): held, it hides the whole model over the image, the finalists
// and the added NoRs among it, the Model menu's own rows left as they are and the area's frame, a tool, still shown
const norsShown = () => page.evaluate(() => { const shows = (sel) => !!document.querySelector(sel)?.checkVisibility();
  return { model: [...document.querySelectorAll('#overlay g[data-kind="model"]')].map((g) => getComputedStyle(g).display).join(), pass: $("#show-gt-pass").checked, added: $("#show-gt-added").checked,
    frame: shows("#overlay .area-frame"), framed: $("#show-gt-frame").checked }; });
await page.keyboard.down("Digit2");
const offRow = (await legend(page))[1], hid = await norsShown();
await page.keyboard.up("Digit2");
mustHold(hid.model === "none" && hid.pass && hid.added && hid.frame && offRow.label === "Markings" && !offRow.lit && (await norsShown()).model !== "none" && (await legend(page))[1].lit,
  "2 held hides the NoRs with the whole model, its tile off, the frame of the area still shown, and let go shows them, its tile on", { hid, offRow });
await page.click("#markings-key");
const off = await norsShown();
await page.click("#markings-key");
const back = await norsShown();
mustHold(off.model === "none" && back.model !== "none" && back.pass && back.added && (await legend(page))[1].lit, "clicking its tile keeps the NoRs hidden, again shows them, its tile on", { off, back });
// 4 is the shell's (req/shell/analysis/area-key): held, the whole image fitted, and let go the area framed again; a click
// on its row keeps the whole image; the walk and the mode stay
{
  const at = () => page.evaluate(() => ({ zoom: st.zoom, area: nor.state.area, cur: nor.state.cur, analysis: window.shellForTests.page.get("analysis"),
    row: document.querySelector("#area-key")?.getAttribute("aria-pressed") }));
  await page.evaluate(() => document.activeElement?.blur());
  const framed = await at();
  await page.keyboard.down("Digit4");
  const whole = await at(), fitted = await page.evaluate(() => { const sc = $("#scroller"); return Math.min(1, sc.clientWidth / st.W, sc.clientHeight / st.H); });
  mustHold(framed.row === "true" && whole.row === "false" && Math.abs(whole.zoom - fitted) < 1e-6 && whole.zoom < framed.zoom && whole.area === framed.area && whole.cur === framed.cur && whole.analysis === "edit",
    "4 held shows the whole image, its Area row grey, the walk where it was, still in edit mode", { framed, whole, fitted });
  await page.keyboard.up("Digit4");
  const again = await at();
  mustHold(again.row === "true" && again.zoom > whole.zoom && again.cur === framed.cur, "let go, 4 frames the area again, its row blue", { framed, whole, again });
  await page.click("#area-key");
  const kept = await at();
  await page.click("#area-key");
  mustHold(kept.row === "false" && Math.abs(kept.zoom - fitted) < 1e-6 && (await at()).row === "true", "a click on Area keeps the whole image, another frames the area", { kept });
}
await page.close();

// ---- a Review study: the summary and its mask, the Show menu's viewing rows, no tasks and no item view ----
page = await open("Review", { article: null });
mustHold(!(await shown(page, "#article-link")), "a study naming no article shows no link to one");
mustHold(await shown(page, "#summary-box") && !(await shown(page, "#tasks-box")) && await shown(page, "#show") && await shown(page, "#model"),
  "a Review study has its summary and its Show and Model menus, no tasks");
mustHold(await page.evaluate(() => !!document.querySelector("#overlay .mask-marks .edge")), "the summary's mask is drawn with the summary");
await page.click("#model summary");
const vrows = await page.$$eval("#model .pop label", (l) => l.filter((x) => x.offsetParent).map((x) => x.textContent.trim()));
mustHold(JSON.stringify(vrows) === JSON.stringify(["Finalists", "Rejected by you", "candidate numbers", "measuring lines"]), "its rows: Finalists and the ones rejected by you, then the numbers and lines", vrows);
await done(0);
