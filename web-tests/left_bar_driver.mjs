// Drives the page (web/) in headless Chromium on TestStudy, with a stand-in worker answering from
// ANSWERS (tests/test_study_runs.py), and checks the left bar's drawers: Load, Analysis and Summary, always there, stacked
// with no gap, with no number and no check, the open ones marked, Data Management's own drawers not among them; one
// waiting for the stage before it folded to its title and inert, opening as that stage ends; Load folding once an image
// is in; a title alone on a folded one; and another image, or Unload, starting over. Exits 1 on a failed check, 2 when
// it cannot run.
//   node web-tests/left_bar_driver.mjs ANSWERS IMAGE.png STUDIES
// How it works: it resolves the page's colour variables by painting a probe element with each, asks the engine whether it
// supports view transitions, and reads the bar's parts through a query helper of its own in the page; the rest arranges,
// acts and reads through the world.
import { fromScratch, begun, moved, played, ran, stillAt as atRest, mustHold, world, look, act, panel, until } from "./world.mjs";
import { EARLY } from "./early_messages.mjs";
import { fileURLToPath } from "node:url";
import path from "node:path";

import { record } from "./page_motions.mjs";
import { pw, launch } from "./harness.mjs";
import { serveSite } from "./site_server.mjs";
import { edgeColours } from "./left_bar_edges.mjs";

const [answers, image, studies] = process.argv.slice(2);
const repo = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");

const STAND_IN = `
const A = await (await fetch("answers.json")).json();
const bytes = (b64) => Uint8Array.from(atob(b64), (c) => c.charCodeAt(0));
postMessage({ type: "ready", info: A.ready.teststudy });
onmessage = ({ data: m }) => {
  if (m.type === "open") { const images = bytes(A.images); postMessage({ type: "opened", meta: A.opened, images }, [images.buffer]); }
  else if (m.type === "call") { const b = bytes(A.mask); postMessage({ type: "result", action: m.action, meta: A.count, bytes: b, echo: m.echo }, [b.buffer]); }
};`;
const { origin, server } = await serveSite({
  "/web/worker.js": () => EARLY + STAND_IN,
  "/web/vendor/wheels.json": "[]",
  "/web/answers.json": { file: answers },
  "/web/studies.json": { file: studies },
});

const browser = await launch(pw), w = world(browser, origin);
const done = async (code) => { await browser.close(); server.close(); process.exit(code); };

w.studies.fromThisComputer("teststudy");
const device = w.device().signedInAs(w.tagger()).withEditHistoryShown();
await record(await device.context());
const page = await device.opens("teststudy");

// the left bar's drawers as the user sees them: the title, open or folded by any of its contents shown or not, and
// "waits" for one that is inert; the drawers on show: Data Management's own are not, out of it
const bar = () => look(page, () => [...document.querySelectorAll("#left > .box.foldable")].filter((b) => b.checkVisibility()).map((b) => {
  const body = [...b.children].filter((c) => !c.matches(".sec-head, .gt-access, slot-here")), h = b.querySelector(".sec-head h2");
  return `${h.textContent.trim()} ${body.some((c) => c.offsetParent) ? "open" : "folded"}${h.getAttribute("aria-disabled") === "true" ? " waits" : ""}`;
}));
// what a drawer's header row shows beside its title
const beside = (k) => look(page, (i) => [...[...document.querySelectorAll("#left > .box.foldable")].filter((b) => b.checkVisibility())[i].querySelectorAll(":scope > .sec-head > :not(h2)")]
  .filter((e) => e.checkVisibility()).map((e) => e.id), k);
const boxes = async (want, what) => { const b = await bar(); await mustHold(b.join("|") === want.join("|"), what, b); };
// a drawer slides open or shut: read once it has
const title = async (k) => { await page.locator("#left > .box.foldable:visible > .sec-head h2").nth(k).click(); await page.waitForFunction(() => !document.documentElement.hasAttribute("data-drawers")); };
// the status line is cleared first, so the wait is for this image's load, not the last one's
const loadImage = async () => {
  await look(page, () => { document.querySelector("#status").textContent = ""; });
  await page.setInputFiles("#file", image);
  await page.waitForFunction(() => document.querySelector("#status").textContent === "Image loaded." && document.querySelector("#run")?.disabled === false);
};
const name = path.basename(image);

// three boxes, apart: a gap between each and the next, each with its own border all round
const gaps = await look(page, () => { const r = [...document.querySelectorAll("#left > .box.foldable")].filter((b) => b.checkVisibility()).map((b) => b.getBoundingClientRect());
  return r.slice(1).map((x, k) => Math.round(x.top - r[k].bottom)); });
await mustHold(gaps.length === 2 && gaps.every((g) => g >= 6), "the three boxes stand apart, a gap between each", gaps);
const borders = await look(page, () => [...document.querySelectorAll("#left > .box.foldable")].filter((b) => b.checkVisibility()).map((b) => { const c = getComputedStyle(b);
  return [c.borderTopWidth, c.borderBottomWidth, c.borderTopLeftRadius, c.borderBottomLeftRadius].every((v) => parseFloat(v) > 0); }));
await mustHold(borders.every(Boolean), "each box has its own border and rounded corners, top and bottom", borders);
// each box's left edge in the colour of its state (req/shell/left-bar/edges)
const edgesAre = async (want, what) => { const e = await edgeColours(page); await mustHold(e.join() === want.join(), what, e); };

const marks = await look(page, () => document.querySelectorAll("#left .step-mark, #left .sec-head h2 img, #left .sec-head h2 canvas").length);
await boxes(["Image open", "Analysis folded waits", "Summary folded waits"], "before an image the three drawers are there: Image open, Analysis and Summary folded to their titles, waiting");
await mustHold(marks === 0, "no drawer carries a number, a check or a picture beside its title", marks);
await edgesAre(["none", "none", "none"], "with no image, no box's edge is coloured: an open box is not marked for being open");
// a drawer that folds says so by a triangle before its title, turned down while open; a waiting one keeps its room, the titles in line
const triangles = () => look(page, () => [...document.querySelectorAll("#left > .box.foldable")].filter((b) => b.checkVisibility()).map((b) => {
  const c = getComputedStyle(b.querySelector(".sec-head h2"), "::before");
  return c.display === "none" ? "gone" : c.visibility === "hidden" ? "kept room" : /^matrix\(0,/.test(c.transform) || /^matrix\(6/.test(c.transform) ? "down" : "right";
}));
const trianglesAre = async (want, what) => {
  const t = await triangles(), said = await look(page, () => [...document.querySelectorAll("#left > .box.foldable")].filter((b) => b.checkVisibility()).map((b) => b.querySelector(".sec-head h2").getAttribute("aria-expanded")));
  await mustHold(t.join() === want.join() && t.every((x, k) => said[k] === String(x === "down")), what, { t, said });
};
await trianglesAre(["down", "kept room", "kept room"], "the open drawer's triangle points down, the waiting ones show none, their titles in line with it");
// a waiting drawer is inert: a click on it, or Enter on its title, opens nothing
await page.locator("#left > .box.foldable:visible > .sec-head").nth(1).click();
await page.locator("#left > .box.foldable:visible > .sec-head").nth(2).click();
await act(page, () => document.querySelector("#summary-box h2").dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", bubbles: true })));
await boxes(["Image open", "Analysis folded waits", "Summary folded waits"], "a waiting drawer does not open when pressed");
await loadImage();
await boxes(["Image folded", "Analysis open", "Summary folded waits"], "an image open: Image folds to its title alone, Analysis opens, Summary still waits");
await page.waitForFunction(() => document.getAnimations().every((a) => a.playState !== "running" || a.effect.getComputedTiming().iterations === Infinity));
await trianglesAre(["right", "down", "kept room"], "folded, Image's triangle points right: it opens again");
await edgesAre(["red", "none", "none"], "an image from this computer: Image's edge red, kept while it is folded; Analysis and Summary, with no model, uncoloured");
await mustHold((await beside(0)).length === 0, "the folded Load drawer shows nothing beside its title", await beside(0));
// a drawer slides open or shut, and the drawers below slide to their new places: the slide starts and ends
const before = await begun(page);
await title(0);
// where the browser has the view transitions it takes; elsewhere the drawers change at once
const slides = await look(page, () => !!document.startViewTransition && CSS.supports("view-transition-group", "contain"));
const slid = slides ? await moved(page, before, /^drawer-/) : null;
await mustHold(!slides || (!slid.missing && slid.groups.filter((g) => g.startsWith("drawer-")).length >= 2), slides ? "a drawer slides open, and the drawers below it slide down" : "a browser without the view transitions the slide takes: the drawers change at once", slid);
await boxes(["Image open", "Analysis open", "Summary folded waits"], "its title opens a folded drawer");
await page.waitForFunction(() => document.getAnimations().every((a) => a.playState !== "running" || a.effect.getComputedTiming().iterations === Infinity));
await trianglesAre(["down", "down", "kept room"], "opened again, its triangle points down");
await mustHold((await beside(0)).join() === "unload,image-dl", "open, the Load drawer's header carries unload image and Download Image", await beside(0));
await title(0);
await boxes(["Image folded", "Analysis open", "Summary folded waits"], "and folds it again");
// a folded drawer opens from anywhere on it, not only its title: a click at the far end of its row; an open one folds
// from anywhere on its header row too
const rowEnd = async (k) => { const r = await page.locator("#left > .box.foldable:visible > .sec-head").nth(k).boundingBox();
  await page.mouse.click(r.x + r.width - 4, r.y + r.height / 2); await page.waitForFunction(() => !document.documentElement.hasAttribute("data-drawers")); };
await rowEnd(0);
await boxes(["Image open", "Analysis open", "Summary folded waits"], "a click anywhere on a folded drawer opens it");
await title(0);
await title(1);
await boxes(["Image folded", "Analysis folded", "Summary folded waits"], "a drawer no longer waiting folds from its title");
await rowEnd(1);
await boxes(["Image folded", "Analysis open", "Summary folded waits"], "and opens again");
await rowEnd(1);
await boxes(["Image folded", "Analysis folded", "Summary folded waits"], "an open drawer folds from a click anywhere on its header row, not only its title");
await rowEnd(1);
// Start, Run: the study's runner and its tasks are parts of the one Analysis drawer, and Summary opens with the model
await page.click("#annotate-scratch");
await page.waitForFunction(() => document.querySelector("#run")?.checkVisibility());
await edgesAre(["red", "orange", "none"], "New, nothing run or marked: Analysis's edge orange, Summary's uncoloured, nothing to count");
const early = await look(page, () => ({ why: document.querySelector("#analysis-box .edge-why").dataset.help, download: document.querySelector("#summary-dl").checkVisibility() }));
early.sum = await panel(page, "tasks").textContent("#fx-result");
await mustHold(early.why === "Nothing is analyzed yet: press Run algorithm to start." && early.sum === "Nothing counted yet." && !early.download,
  "its mark says to run the algorithm, and Summary shows no result and offers no download (req/shell/left-bar/edges, req/shell/summary/download)", early);
await page.click("#run");
await until(panel(page, "tasks"), () => /pixels/.test(document.querySelector("#fx-result").textContent));
await boxes(["Image folded", "Analysis open", "Summary open"], "the algorithm run: Analysis stays open and Summary, the image carrying a model, opens");
await edgesAre(["red", "orange", "orange"], "a model the algorithm made: Analysis orange, not final, and Summary with it, its area the study's");
// an orange or red edge carries a round mark at the box's top-left corner, in its colour; hovering it says why the edge
// has its colour and what changes it, in the page's tip box; a green edge has none, its reason on the title
// (req/shell/left-bar/edges)
const dots = () => look(page, () => [...document.querySelectorAll("#left > .box.foldable")].filter((b) => b.checkVisibility()).map((b) => {
  const d = b.querySelector(".edge-why");
  if (!d?.checkVisibility()) return "none";
  const r = d.getBoundingClientRect(), box = b.getBoundingClientRect(), c = getComputedStyle(d);
  return { colour: c.backgroundColor, round: parseFloat(c.borderTopLeftRadius) >= r.width / 2 - 0.5,
    corner: r.left < box.left + 12 && r.top < box.top + 12, help: d.dataset.help, title: d.title };
}));
const tone = (v) => look(page, (v) => { const i = document.createElement("i"); document.body.append(i); i.style.color = `var(${v})`; const c = getComputedStyle(i).color; i.remove(); return c; }, v);
const [red, orange] = [await tone("--no"), await tone("--orange")];
let d = await dots();
await mustHold(d[0]?.colour === red && d[1]?.colour === orange && d[2] === "none" && d.slice(0, 2).every((x) => x.round && x.corner && !x.title),
  "a red and an orange edge each carry a round mark of its colour at the box's top-left corner, no browser tooltip on it; Summary, orange with Analysis, none of its own", d);
const hoverWhy = async (id) => { await page.mouse.move(0, 0); await page.hover(`#${id} .edge-why`);
  await page.waitForFunction(() => !document.querySelector("#tip").hidden);
  return look(page, () => { const t = document.querySelector("#tip"); return t.checkVisibility() ? t.textContent : null; }); };
const whyImage = await hoverWhy("image-box"), whyAnalysis = await hoverWhy("analysis-box");
await mustHold(/this computer/.test(whyImage) && /Drive/.test(whyImage) && /not final/i.test(whyAnalysis) && /task/i.test(whyAnalysis),
  "hovering a box's mark shows why its edge has its colour, and how to change it, in the page's tip box", [whyImage, whyAnalysis]);
await mustHold((await look(page, () => window.shellForTests.page.get("analysis"))) === "edit" && whyAnalysis === "The model is not final yet: finish the Analysis Tasks to make it final.",
  "in edit mode, the orange mark says only what is left: the Analysis Tasks", { analysis: await look(page, () => window.shellForTests.page.get("analysis")), whyAnalysis });
await mustHold(/study's area/.test(await page.getAttribute("#summary-box > .sec-head h2", "data-help")), "what Summary counts stays on its box's title",
  await page.getAttribute("#summary-box > .sec-head h2", "data-help"));
await page.mouse.move(0, 0);
await page.waitForFunction(() => document.querySelector("#tip").hidden);
await page.click("#analysis-box .edge-why");
await mustHold(await look(page, () => { const t = document.querySelector("#tip"); return t.checkVisibility() && t.textContent; }) === whyAnalysis, "a press on the mark says its reason at once, as a (?) does");
await boxes(["Image folded", "Analysis open", "Summary open"], "a click on the mark neither folds nor opens its box");
await page.click("#image-box .edge-why");
await boxes(["Image folded", "Analysis open", "Summary open"], "nor a folded one");
await page.mouse.move(0, 0);
await title(1); await title(2);
await edgesAre(["red", "orange", "orange"], "every box folded, each edge still says its state");
d = await dots();
await mustHold(d[0]?.colour === red && d[1]?.colour === orange && d[2] === "none", "and the marks stay on the folded boxes", d);
await title(1); await title(2);
await panel(page, "tasks").check("#fx-done");
await edgesAre(["red", "green", "green"], "every task done: the model is final, and Analysis's edge turns green");
await mustHold(/final/i.test(await page.getAttribute("#analysis-box > .sec-head h2", "data-help")) && !/not final/i.test(await page.getAttribute("#analysis-box > .sec-head h2", "data-help")),
  "and its title says the model is final", await page.getAttribute("#analysis-box > .sec-head h2", "data-help"));
d = await dots();
await mustHold(d[1] === "none", "green now, the Analysis box's mark is gone", d);
await page.click("#gt-undo");
await edgesAre(["red", "orange", "orange"], "the check undone: orange again");
const parts = await look(page, () => ({ runner: document.querySelector("#run").closest(".box").id, tasks: document.querySelector("#gt-tasks").closest(".box").id,
  title: document.querySelector("#tasks-title").checkVisibility() && document.querySelector("#tasks-title").textContent.trim(), drawers: document.querySelectorAll("#left > .box.foldable").length }));
await mustHold(parts.runner === "analysis-box" && parts.tasks === "analysis-box" && parts.title === "Analysis Tasks" && parts.drawers === 3,
  "the study's runner and its tasks, titled Analysis Tasks, are in the Analysis drawer: the bar has three drawers and no more", parts);
// the tasks split by purpose (req/shell/ground-truth/tasks): progress a strip under the header, the open task alone under the
// runner, and no count of unsaved actions
const split = await look(page, () => {
  const q = (sel) => document.querySelector(sel);
  // under the header, and under the mode row the owner put there on 2026-11-29
  return { strip: !!q("#gt-strip")?.checkVisibility() && q("#gt-strip").previousElementSibling === q("#mode-row") && q("#mode-row").previousElementSibling === q("#analysis-box > .sec-head"),
    holds: ["#tasks-title", "#gt-areas-row", "#gt-bar", "#gt-counters"].filter((sel) => !q("#gt-strip")?.contains(q(sel))),
    counters: [...document.querySelectorAll("#gt-counters > button")].map((b) => b.textContent.trim().replace(/\s+/g, " ")),
    aboveRunner: !!q("#gt-strip") && !!(q("#gt-strip").compareDocumentPosition(q("#processing-box")) & Node.DOCUMENT_POSITION_FOLLOWING),
    rows: [...document.querySelectorAll("#gt-tasks > li[data-task]")].filter((li) => li.checkVisibility()).map((li) => li.dataset.task),
    tools: [...(q("#edit-tools")?.querySelectorAll(":scope > button") ?? [])].map((b) => b.id), modeRow: [...q("#mode-row").children].map((c) => c.id),
    toolsAfter: q("#edit-tools")?.previousElementSibling === q("#edit-history") && !!q("#edit-tools").closest('.dock[data-side="right"] > .dock-bottom'),
    corner: (() => { const v = q("#image-view").getBoundingClientRect(), t = q("#edit-tools")?.getBoundingClientRect(); return t && { right: Math.round(v.right - t.right), bottom: Math.round(v.bottom - t.bottom) }; })(), toolsShown: !!q("#gt-undo").checkVisibility() && !!q("#gt-redo").checkVisibility(),
    keys: [q("#gt-undo").dataset.help, q("#gt-redo").dataset.help], unsaved: !!q("#gt-unsaved") };
});
await mustHold(split.strip && !split.holds.length && split.aboveRunner, "the tasks' progress is a strip under the Analysis header and its mode row, above the runner: the title, the Areas menu, the bar and the counters", split);
await mustHold(split.counters.join() === "0/1 Count checked,2 Marks", "each task is a counter in the strip", split.counters);
await mustHold(split.rows.join() === "check,submit", "under the runner the open task alone is drawn, and Upload's row last", split.rows);
// an item of the open task brought into view, as a scroll to it or a Tab onto it does, lands above Update Common Model's row
// resting at the bar's foot, never under it
{
  const vp = page.viewportSize();
  await page.setViewportSize({ width: vp.width, height: 360 });
  const seen = await act(page, () => {
    const bar = document.querySelector("#left"), el = document.querySelector("#tasks-panel iframe");
    bar.scrollTop = 0; el.scrollIntoView({ block: "nearest" });
    const r = el.getBoundingClientRect(), at = document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2);
    return { over: bar.scrollHeight > bar.clientHeight, shown: el.checkVisibility(), hit: !!at && (at === el || el.contains(at)), at: at && `${at.tagName.toLowerCase()}#${at.id}`, y: Math.round(r.y) };
  });
  await page.setViewportSize(vp);
  await mustHold(seen.over && seen.shown && seen.hit, "an item of the open task scrolled into view lands above Update Common Model's row, not under it", seen);
}
await mustHold(split.tools.join() === "gt-undo,gt-redo,history-btn" && split.toolsAfter && split.modeRow.join() === "edit-mode" && split.corner && split.corner.right <= 24 && split.corner.bottom <= 24,
  "Undo, Redo and Edit History are a bar of their own at the image's bottom-right corner, under the Edit History window, and the mode row holds the mode button alone", split);
await mustHold(split.toolsShown && /Ctrl\+Z/.test(split.keys[0]) && /Ctrl\+Y/.test(split.keys[1]) && !split.unsaved,
  "Undo and Redo show, each naming its key, and no count of unsaved actions shows (the draft keeps itself)", split);
// the edit bar's buttons hold their icon alone, their key named in the tooltip: nothing spills past a button or the image
const spill = await look(page, () => { const box = document.querySelector("#image-view").getBoundingClientRect();
  return [...document.querySelectorAll("#edit-tools > .tool")].filter((b) => b.checkVisibility()).map((b) => ({ id: b.id, over: b.scrollWidth > b.clientWidth + 1 || b.getBoundingClientRect().right > box.right, key: [...b.querySelectorAll("kbd")].some((k) => k.checkVisibility()) })); });
await mustHold(spill.length >= 3 && spill.every((b) => !b.over && !b.key), "the edit bar's buttons hold their icon alone, nothing past their edge", spill);
// the Edit History window is its bar grown: the bar stays where it was, and the window's bottom-right corner is the bar's
const barAt = () => look(page, () => { const r = document.querySelector("#edit-tools").getBoundingClientRect(); return [r.left, r.top, r.right, r.bottom].map(Math.round); });
if (!(await page.isHidden("#edit-history"))) { await page.click("#history-btn"); await page.waitForFunction(() => !document.querySelector("#edit-history").checkVisibility()); }
const shut = await barAt();
let n = await played(page);
await page.click("#history-btn");
const grew = await ran(page, n, [{ name: "clip-path" }]);
await page.waitForFunction(() => document.querySelector("#edit-history").checkVisibility());
await atRest(page, "#edit-history");
await mustHold(!grew.missing && await look(page, () => (/^inset\((.*)\)$/.exec(getComputedStyle(document.querySelector("#edit-history")).clipPath)?.[1].split(" ").every((x) => parseFloat(x) <= 0))),
  "Edit History's growing out of its bar is a motion that starts and ends with the whole window shown", grew);
const stacked = await look(page, () => { const w = document.querySelector("#edit-history").getBoundingClientRect(), t = document.querySelector("#edit-tools").getBoundingClientRect();
  return { bottom: Math.round(t.bottom - w.bottom), right: Math.round(t.right - w.right), above: Math.round(t.top - w.top) }; });
const open = await barAt();
await mustHold(stacked.bottom === 0 && stacked.right === 0 && stacked.above > 100 && open.join() === shut.join(),
  "pressed, Edit History grows out of its bar: the bar stays put, at the window's bottom-right corner", { stacked, shut, open });
// pressed again, it shrinks back into the bar, which is left where it was
n = await played(page);
await page.click("#history-btn");
const shrank = await ran(page, n, [{ name: "clip-path" }]);
await atRest(page, "#edit-history");
await mustHold(!shrank.missing && await page.isHidden("#edit-history") && (await barAt()).join() === shut.join(),
  "pressed again, Edit History shrinks back into its bar, which stays put", { shrank, bar: await barAt() });
await page.click("#history-btn");
await page.waitForFunction(() => document.querySelector("#edit-history").checkVisibility());
await atRest(page, "#edit-history");
await mustHold((await beside(1)).join() === "annotate-clear,analysis-dl" && (await beside(2)).join() === "summary-dl", "the Analysis header carries Unload analysis and Download Analysis, the Summary header Download Summary",
  { analysis: await beside(1), summary: await beside(2) });
// the header's controls sit at its far edge, the title at its near one (row-indicators-edges)
const edges = await look(page, () => { const h = document.querySelector("#analysis-box > .sec-head").getBoundingClientRect(), t = document.querySelector("#analysis-box h2").getBoundingClientRect(),
  d = document.querySelector("#analysis-dl").getBoundingClientRect(); return { title: Math.round(t.left - h.left), icon: Math.round(h.right - d.right) }; });
await mustHold(edges.title <= 14 && edges.icon <= 14, "the title at the header's near edge, the download icon at its far one", edges);
// a control in the header is its own: pressing it folds nothing
await page.click("#analysis-dl");
await boxes(["Image folded", "Analysis open", "Summary open"], "a press on a header's control does not fold its drawer");
await page.keyboard.press("Escape");
await loadImage();
await boxes(["Image folded", "Analysis open", "Summary folded waits"], "another image starts over: Summary waits again");
await title(0); await page.click("#unload");
await mustHold(await look(page, () => document.querySelector("#unload").hidden && [...document.querySelectorAll("#left > .box.foldable")].filter((b) => b.checkVisibility()).length === 3), "Unload hides itself, the three drawers left");
await boxes(["Image open", "Analysis folded waits", "Summary folded waits"], "Unload: every drawer waits again, as at first");

// req/shell/left-bar/static: the bar stays open, with no chevron, no Steps label or strip, and the gutter only resizes it
const left = () => look(page, () => Math.round(document.querySelector("#left").getBoundingClientRect().width));
const settled = () => page.waitForFunction(() => !document.getAnimations().some((a) => a.transitionProperty === "grid-template-columns"));
const gone = await look(page, () => ({ parts: ["#left-collapse", "#left-strip", "#left-head", "#left-expand", "#left-marks"].filter((s) => document.querySelector(s)),
  steps: [...document.querySelectorAll("#left *")].filter((e) => e.children.length === 0 && e.textContent.trim() === "Steps").length }));
await mustHold(!gone.parts.length && !gone.steps, "the left bar has no chevron, no Steps label and no strip", gone);
const gutter = await look(page, () => ({ w: Math.round(document.querySelector("#gutter-left").getBoundingClientRect().width), holds: document.querySelector("#gutter-left").children.length }));
await mustHold(gutter.holds === 0 && gutter.w <= 12, "the gutter holds no tab, only the resize handle", gutter);
const drag = async (to) => { const g = await page.locator("#gutter-left").boundingBox(); await page.mouse.move(g.x + g.width / 2, g.y + 100); await page.mouse.down();
  for (const x of to) await page.mouse.move(x, g.y + 100, { steps: 4 }); await page.mouse.up(); await settled(); };
const barLeft = await look(page, () => Math.round(document.querySelector("#left").getBoundingClientRect().left));
await drag([barLeft + 150, barLeft + 20]);
await mustHold((await left()) >= 190, "dragging the gutter to the edge stops at the bar's narrowest, never collapsing it", await left());
await drag([barLeft + 280]);
await mustHold(Math.abs((await left()) - 280) <= 14, "and it drags wider again", await left());
// a drag moves the columns with the pointer, the image view beside them too: no motion lags behind it
{
  const g = await page.locator("#gutter-left").boundingBox(), y = g.y + 100;
  await page.mouse.move(g.x + g.width / 2, y); await page.mouse.down();
  await page.mouse.move(barLeft + 340, y);
  const mid = await look(page, () => ({ w: Math.round(document.querySelector("#left").getBoundingClientRect().width),
    moving: document.getAnimations().filter((a) => a.transitionProperty === "grid-template-columns").length }));
  await page.mouse.up();
  await mustHold(!mid.moving && Math.abs(mid.w - 340) <= 14, "mid-drag the bar is already where the pointer is, with nothing animating", mid);
}
await done(0);
