// Drives the page (web/) in headless Chromium on the fixture study, with a stand-in worker answering from
// ANSWERS (tests/test_study_runs.py), and checks the left bar's Image box and the minimap over the image:
// Load and Unload at the box's foot, a title that keeps its place folded or open, the minimap hovering over
// the image with its collapse, expand and hide, the toolbar's minimap button and its opacity, each channel's
// row (the study's words, then the file's, then red, green and blue) with its black and white points, and
// Unload clearing the page back to where it started. Exits 1 on a failed check, 2 when it cannot run.
//   node web-tests/image_box_driver.mjs ANSWERS IMAGE.png STUDIES [SHOTS]
import { fromScratch } from "./annotating.mjs";
import { EARLY } from "./early_messages.mjs";
import { fileURLToPath } from "node:url";
import path from "node:path";
import { helpTip } from "./help_tip.mjs";

import { motion, record, begun, moved } from "./page_motions.mjs";
import { pw, launch, mustHold } from "./harness.mjs";
import { world } from "./world.mjs";
import { serveSite } from "./site_server.mjs";
import { orMissed } from "./page_until.mjs";
import { STEP } from "./deadlines.mjs";
import { stepsOf } from "./page_steps.mjs";
import { areaAt } from "../web/gt_areas.js";

const [answers, image, studies, three, shots] = process.argv.slice(2);
const repo = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");

// the page reads each image itself; THREE is a file of three channels: the first the study names, the second the file
// names and colours, the third named by nothing
const STAND_IN = `
const A = await (await fetch("answers.json")).json();
const bytes = (b64) => Uint8Array.from(atob(b64), (c) => c.charCodeAt(0));
postMessage({ type: "ready", info: A.ready.fixture });
onmessage = ({ data: m }) => {
  if (m.type === "open") postMessage({ type: "held" });
  else if (m.type === "call") { const b = bytes(A.mask); postMessage({ type: "result", action: m.action, meta: A.count, bytes: b, echo: m.echo }, [b.buffer]); }
};`;
const { origin, server } = await serveSite({
  "/web/worker.js": () => EARLY + STAND_IN,
  "/web/answers.json": { file: answers },
  "/web/studies.json": { file: studies },
});

const browser = await launch(pw), w = world(browser, origin);
const done = async (code) => { await browser.close(); server.close(); process.exit(code); };

w.studies.fromThisComputer("fixture");
const device = w.device().signedInAs(w.tagger("fixture"));
await record(await device.context());
const page = await device.opens("fixture");
const shot = async (name, sel) => { if (shots) await page.locator(sel).screenshot({ path: path.join(shots, name + ".png") }); };

const loadImage = async (file = image) => {
  await page.evaluate(() => { document.querySelector("#status").textContent = ""; });
  await page.setInputFiles("#file", file);
  await mustHold(await page.textContent("#status") === "Image loaded.", "the image opens", await page.textContent("#status"));
};
const box = (sel) => page.evaluate((s) => { const e = document.querySelector(s); if (!e || !e.offsetParent) return null; const r = e.getBoundingClientRect(); return { x: r.x, y: r.y, w: r.width, h: r.height }; }, sel);
const visible = async (sel) => !!(await box(sel));
// the base canvas's pixel, red green blue
const pixel = (x, y) => page.evaluate(([x, y]) => [...testCopy(document.querySelector("#base")).getImageData(x, y, 1, 1).data].slice(0, 3), [x, y]);
const opacity = () => page.evaluate(() => Number(getComputedStyle(document.querySelector("#minimap")).opacity));
// until the page shows what the next check reads, or a few seconds pass and the check says what it shows instead
const opacityNear = (want) => orMissed(page.waitForFunction((w) => Math.abs(Number(getComputedStyle(document.querySelector("#minimap")).opacity) - w) < 1e-6, want, { timeout: STEP }));
const pixelIs = (x, y, rgb) => orMissed(page.waitForFunction(([x, y, rgb]) => [...testCopy(document.querySelector("#base")).getImageData(x, y, 1, 1).data].slice(0, 3).join() === rgb, [x, y, rgb], { timeout: STEP }));
// its red within 1 of a value, for a change made in more than one step, each of which the page may draw on its own
const redNear = (x, y, v) => orMissed(page.waitForFunction(([x, y, v]) => Math.abs(testCopy(document.querySelector("#base")).getImageData(x, y, 1, 1).data[0] - v) <= 1, [x, y, v], { timeout: STEP }));
const title = async () => { await page.click("#image-box > .sec-head h2"); await page.waitForFunction(() => !document.documentElement.hasAttribute("data-drawers")); };

// ---- the box before an image: its title alone in its head, Load at its foot ----
const head = () => page.evaluate(() => { const h = document.querySelector("#image-box > .sec-head"); return [[...h.children].filter((e) => e.checkVisibility()).length, h.querySelector("h2").textContent.trim()]; });
await mustHold(JSON.stringify(await head()) === '[1,"Image"]', "the box is titled Image, with nothing else showing in its head", await head());
const order = await page.evaluate(() => [...document.querySelector("#image-box").children].map((e) => e.id || e.className));
await mustHold(order[order.length - 1] === "image-foot" && (await page.$("#image-foot #load")), "Load sits at the box's foot", order);
const loadBefore = await box("#load");
await mustHold(!(await page.$("#left canvas")), "the left bar holds no picture of the image");
await mustHold(!(await visible("#unload")), "no Unload before an image");
await mustHold(!(await visible("#minimap")) && !(await visible("#minimap-btn")), "no minimap, nor its button, before an image");
const open = await box("#image-box > .sec-head h2");
await title(); const folded = await box("#image-box > .sec-head h2"); await title();
await mustHold(open.y === folded.y && open.h === folded.h && open.x === folded.x, "folding the box leaves its title where it was", [open, folded]);

// ---- an image ----
await loadImage();
await title(); // the box folds when an image opens; open it to look inside
await mustHold(await visible("#unload"), "an image open: Unload shows");
const unload = await page.evaluate(() => { const u = document.querySelector("#unload"); return { head: u.parentElement.matches("#image-box > .sec-head"), text: u.textContent.trim(), link: u.classList.contains("link") }; });
await mustHold(unload.head && unload.text === "Unload image" && unload.link, "as a link reading unload image, on the box's header", unload);
const loadAfter = await box("#load");
// to a hundredth of a pixel: Firefox lays out in sixtieths of one and sums them in floats
const same = (a, b) => Math.abs(a - b) < 0.01;
await mustHold(same(loadAfter.x, loadBefore.x) && same(loadAfter.w, loadBefore.w) && same(loadAfter.h, loadBefore.h), "the line of controls to load with is as it was before the image", { loadBefore, loadAfter });
await title();
await mustHold(!(await visible("#unload")), "the box folded: no Unload");
await title();
await shot("image_box", "#image-box");

const zoomIn = async () => { for (let k = 0; k < 13; k++) await page.click("#zoom-in"); }; // the fixture is small: as near as it goes, so the view scrolls
await zoomIn();
await mustHold(!(await visible("#minimap")) && !(await visible("#minimap-btn")), "an image open with no analysis under way, even zoomed past the view: no minimap, nor its button");
// the minimap is for the areas of an analysis: the page annotating, and a study that hands the viewer its walk's areas
await fromScratch(page, "#run");
await page.waitForFunction(() => !!window.fixture.model());
await mustHold(!(await visible("#minimap")) && !(await visible("#minimap-btn")), "annotating in a study with no areas to walk: still none");
await page.evaluate(() => shellForTests.viewer.areaMap({ n: 2, state: () => ({ mark: "", title: "" }), now: 0, pick(a) { window.pickedArea = a; } }));
await mustHold((await visible("#minimap")) && (await page.getAttribute("#minimap-btn", "aria-pressed")) === "true", "the walk's areas handed over, the minimap shows with its button, pressed");
await zoomIn();
const mm = await box("#minimap"), sc = await box("#scroller");
await mustHold(mm && mm.x >= sc.x && mm.y >= sc.y && mm.x + mm.w <= sc.x + sc.w && mm.y + mm.h <= sc.y + sc.h, "the minimap hovers over the image", [mm, sc]);
await mustHold(mm.x - sc.x < 40 && mm.y - sc.y < 40, "in its top left corner", [mm, sc]);
await mustHold(await page.$eval("#minimap", (m) => { const s = getComputedStyle(m); return s.borderTopStyle === "solid" && parseFloat(s.borderTopWidth) >= 2 && s.borderTopColor === "rgb(255, 255, 255)"; }), "framed by a solid white border");
await mustHold((await page.textContent("#minimap .mm-title")) === "Areas", "its header says Areas");
await page.mouse.move(5, 5); await opacityNear(1);
await mustHold((await opacity()) === 1, "opaque at first", await opacity());
await shot("minimap", "#view");

// each of the walk's areas is a button on it: a click picks that area
const c = await box("#minimap canvas");
await page.mouse.click(c.x + c.w * 0.9, c.y + c.h * 0.9);
await mustHold(await page.evaluate(() => window.pickedArea) === areaAt(0.9, 0.9, 2), "a click on the minimap picks the area there", await page.evaluate(() => window.pickedArea));

// ^ collapses it and the same spot, now v, expands it again; an X across the title hides it
const glyph = () => page.$eval("#minimap-fold", (b) => [...b.querySelectorAll("svg")].find((g) => getComputedStyle(g).display !== "none").dataset.glyph);
const fold = await box("#minimap-fold"), hide = await box("#minimap-hide"), name = await box("#minimap .mm-title");
await mustHold(await glyph() === "up" && /collapse/i.test(await page.getAttribute("#minimap-fold", "aria-label")), "open, its button is ^, to collapse it");
await mustHold(hide && (hide.x + hide.w <= name.x) !== (fold.x + fold.w <= name.x), "its X, which hides it, is across the title from ^", [hide, name, fold]);
await page.mouse.click(fold.x + fold.w / 2, fold.y + fold.h / 2);
await mustHold(!(await visible("#minimap canvas")) && (await visible("#minimap .mm-head")), "^ collapses it to its header");
const expand = await box("#minimap-fold");
await mustHold(expand.x === fold.x && expand.y === fold.y && (await glyph()) === "down" && /expand/i.test(await page.getAttribute("#minimap-fold", "aria-label")), "^ becomes v, Expand, in the same spot", [fold, expand]);
await shot("minimap_collapsed", "#minimap");
await page.mouse.click(fold.x + fold.w / 2, fold.y + fold.h / 2);
await mustHold(await visible("#minimap canvas"), "a second click on the same spot undoes the first");
// hiding folds the minimap into its toolbar button, and showing unfolds it back out of it: each flight starts and
// lands, whatever it looks like on the way
// no flight still under way from the minimap showing, which WebKit holds a click behind
await page.waitForFunction(() => window.viewTransitions.every((v) => v.finished), null, { timeout: 15000 });
let flights = await begun(page);
await page.click("#minimap-hide", { timeout: 8000 }).catch(async () => mustHold(false, "hiding the minimap: the click never completed", await motion(page)));
const folding = await moved(page, flights, "minimap");
await mustHold(!folding.missing, "hiding flies the minimap into its toolbar button, and the flight ends", folding);
await mustHold(!(await visible("#minimap")) && (await page.getAttribute("#minimap-btn", "aria-pressed")) === "false", "hidden: the minimap goes, and its toolbar button is up");
flights = await begun(page);
await page.click("#minimap-btn");
const unfolding = await moved(page, flights, "minimap");
await mustHold(!unfolding.missing, "and showing flies it back out of the button, and the flight ends", unfolding);
await mustHold((await visible("#minimap canvas")) && (await page.getAttribute("#minimap-btn", "aria-pressed")) === "true", "the toolbar button opens it again");

// hovering the toolbar button opens its opacity
await page.mouse.move(5, 5); await page.hover("#minimap-btn");
await page.waitForFunction(() => document.querySelector("#minimap-pop").matches(":popover-open"));
const under = await page.evaluate(() => { const p = $("#minimap-pop").getBoundingClientRect(), b = $("#minimap-btn").getBoundingClientRect(); return { gap: p.top - b.bottom, right: p.right - b.right, inside: p.left >= 0 && p.right <= innerWidth }; });
await mustHold(under.gap >= 4 && under.gap <= 8 && Math.abs(under.right) <= 1 && under.inside, "under its button, their right edges lined up", under);
await page.$eval("#minimap-opacity", (i) => { i.value = 40; i.dispatchEvent(new Event("input", { bubbles: true })); });
await page.mouse.move(5, 5); await opacityNear(0.4);
await mustHold(Math.abs((await opacity()) - 0.4) < 0.01, "its popup sets the minimap's opacity at rest", await opacity());
await page.hover("#minimap .mm-head"); await opacityNear(1);
await mustHold((await opacity()) === 1, "and it is opaque under the pointer", await opacity());
await page.mouse.move(5, 5);
await mustHold(await page.evaluate(() => JSON.parse(localStorage.getItem("nor-minimap")).opacity) === 0.4, "and the opacity is kept for the next visit");

// the minimap and its button follow the page's state, whoever changes it
await page.evaluate(() => shellForTests.page.set({ minimap: "hidden" }));
await mustHold(!(await visible("#minimap")) && (await page.getAttribute("#minimap-btn", "aria-pressed")) === "false", "the page's state hides the minimap and raises its button");
await page.evaluate(() => shellForTests.page.set({ minimap: "open" }));

// ---- Save is the last of the shell's tasks, not over the image (req/shell/ground-truth/tasks); no right bar ----
const bar = await page.evaluate(() => ({ last: document.querySelector("#gt-tasks").lastElementChild.contains(document.querySelector("#gt-submit")),
  inImage: document.querySelector("#view").contains(document.querySelector("#gt-submit")), right: !!document.querySelector("#right, #gutter-right") }));
await mustHold(bar.last && !bar.inImage && !bar.right, "Save is the last task, not over the image, and there is no right bar", bar);

// ---- the channel: the study's name and description, its black and white points, its checkbox ----
// edit mode, which Start now enters, leaves the Image box folded: opened as a person opens it
if (await page.evaluate(() => $("#image-box").classList.contains("folded"))) await page.click("#image-box");
const rows = () => page.$$eval("#channels .channel", (rs) => rs.map((r) => ({ name: r.querySelector("label").textContent, colour: r.dataset.colour,
  help: r.querySelector(".help")?.dataset.help || "", file: r.querySelector(".from-file")?.textContent || "", levels: r.querySelectorAll("input[type=range]").length })));
let ch = await rows();
await mustHold(ch.length === 1 && ch[0].name === "Grey" && ch[0].colour === "#ffffff" && ch[0].levels === 2, "one row per channel, with a slider of two points", ch);
await mustHold(ch[0].help === (await page.evaluate(async () => (await (await fetch("../studies/fixture/study.json")).json()).channels[0].about)), "its (?) shows the study's description", ch[0].help);
const help = await helpTip(page, "#channels .channel .help");
await mustHold(help.text === ch[0].help && help.side === "right" && help.inside, "hovering the (?) shows the description beside it, inside the window", help);
await page.mouse.move(5, 5);
// the squares are 200 and 250 in the image, the rest 0
await mustHold((await pixel(15, 15)).join() === "200,200,200", "the image as it is at first", await pixel(15, 15));
const level = (k, which, v) => page.$eval(`#channels .channel:nth-child(${k}) input.${which}`, (i, v) => { i.value = v; i.dispatchEvent(new Event("input", { bubbles: true })); }, v);
await level(1, "white", 100); await pixelIs(15, 15, "255,255,255");
await mustHold((await pixel(15, 15)).join() === "255,255,255" && (await pixel(2, 2)).join() === "0,0,0", "a lower white point brightens the channel", await pixel(15, 15));
await level(1, "white", 255); await level(1, "black", 150); await redNear(15, 15, (200 - 150) / (255 - 150) * 255);
const dim = await pixel(15, 15);
await mustHold(dim[0] === Math.round((200 - 150) / (255 - 150) * 255) || Math.abs(dim[0] - (200 - 150) / (255 - 150) * 255) <= 1, "a higher black point darkens it", dim);
await level(1, "black", 250); await level(1, "white", 240);
const pts = await page.$eval("#channels .channel:nth-child(1)", (r) => [+r.querySelector("input.black").value, +r.querySelector("input.white").value]);
await mustHold(pts[0] < pts[1], "the black point stays below the white point", pts);
// the row is one line: its checkbox, colour, name and slider side by side
const line = await page.$eval("#channels .channel:nth-child(1)", (r) => {
  const mid = (q) => { const b = r.querySelector(q).getBoundingClientRect(); return b.top + b.height / 2; };
  const x = (q) => r.querySelector(q).getBoundingClientRect();
  return { h: r.getBoundingClientRect().height, mids: ["input[type=checkbox]", "label", ".levels", "input[type=color]"].map(mid),
    order: [x("input[type=checkbox]").right <= x("label").left, x("label").right <= x(".levels").left, x(".levels").right <= x("input[type=color]").left],
    frame: (() => { const i = r.querySelector("input[type=color]"), b = i.getBoundingClientRect(), cs = getComputedStyle(i);
      return { wide: b.width > b.height, thick: parseFloat(cs.paddingTop) + parseFloat(cs.borderTopWidth) >= 3 }; })() };
});
await mustHold(line.h <= 24 && Math.max(...line.mids) - Math.min(...line.mids) <= 4 && line.order.every(Boolean), "the row is one line: checkbox, name, slider, then the colour picker", line);
await mustHold(line.frame.wide && line.frame.thick, "the colour picker is a swatch wider than tall in a thick frame", line.frame);
// its swatch is shaded on the diagonal: lighter at the top left, darker at the bottom right, the colour at the centre
await page.$eval("#channels .channel:nth-child(1) input[type=color]", (i) => { i.value = "#808080"; i.dispatchEvent(new Event("input", { bubbles: true })); });
const swatch = await page.locator("#channels .channel:nth-child(1) input[type=color]").screenshot();
const shade = await page.evaluate(async (b64) => {
  const im = new Image(); im.src = "data:image/png;base64," + b64; await im.decode();
  const c = new OffscreenCanvas(im.width, im.height), g = c.getContext("2d", { willReadFrequently: true }); g.drawImage(im, 0, 0);
  const at = (fx, fy) => g.getImageData(Math.round(fx * (im.width - 1)), Math.round(fy * (im.height - 1)), 1, 1).data[0];
  return { topLeft: at(0.3, 0.3), centre: at(0.5, 0.5), bottomRight: at(0.7, 0.7) };
}, swatch.toString("base64"));
await mustHold(shade.topLeft > shade.centre + 4 && shade.bottomRight < shade.centre - 4 && Math.abs(shade.centre - 128) <= 8, "its colour is shaded on the diagonal, the channel's colour at the centre", shade);
await page.$eval("#channels .channel:nth-child(1) input[type=color]", (i) => { i.value = "#ffffff"; i.dispatchEvent(new Event("input", { bubbles: true })); });
// the slider's track sits in the middle of the row, its points on it
const mids = await page.$eval("#channels .channel:nth-child(1) .levels", (l) => { const b = l.getBoundingClientRect(), t = getComputedStyle(l, "::before");
  return { row: b.height / 2, track: parseFloat(t.top) + parseFloat(t.height) / 2 }; });
await mustHold(Math.abs(mids.row - mids.track) <= 0.5, "the slider's track is centred in its row", mids);
// the two points meet on the slider and each can still be dragged away from there
await level(1, "white", 255); await level(1, "black", 254);
const meet = await page.$eval("#channels .channel:nth-child(1) input.black", (i) => { const b = i.getBoundingClientRect(); return { x: b.right, y: b.top + b.height * 0.75 }; });
await page.mouse.move(meet.x - 3, meet.y); await page.mouse.down(); await page.mouse.move(meet.x - 60, meet.y, { steps: 5 });
const bubble = () => page.$eval("#channels .channel:nth-child(1) .levels", (l) => { const b = l.querySelector(".bubble"); return b && !b.hidden ? b.textContent : null; });
const held = [await bubble(), await page.$eval("#channels .channel:nth-child(1) input.black", (i) => i.value)];
await mustHold(held[0] !== null && held[0] === held[1], "while dragged, a point's value shows in a bubble", held);
await page.mouse.up();
await mustHold((await bubble()) === null, "and the bubble is gone once it is let go", await bubble());
const dragged = await page.$eval("#channels .channel:nth-child(1)", (r) => [+r.querySelector("input.black").value, +r.querySelector("input.white").value]);
await mustHold(dragged[0] < 230 && dragged[1] === 255, "the black point, left at the white one, can be dragged back", dragged);
await level(1, "black", 0);
// only the colour picker carries the channel's colour: the checkbox and the slider look the same on every row
await page.$eval("#channels .channel:nth-child(1) input[type=color]", (i) => { i.value = "#ff0000"; i.dispatchEvent(new Event("input", { bubbles: true })); });
const plain = await page.$eval("#channels .channel:nth-child(1)", (r) => ({ accent: getComputedStyle(r.querySelector("input[type=checkbox]")).accentColor,
  ramp: getComputedStyle(r.querySelector(".levels"), "::before").backgroundImage }));
await mustHold(plain.accent === "auto" && !plain.ramp.includes("255, 0, 0"), "the checkbox and the slider do not take the channel's colour", plain);
await page.$eval("#channels .channel:nth-child(1) input[type=color]", (i) => { i.value = "#ffffff"; i.dispatchEvent(new Event("input", { bubbles: true })); });
// its colour picker starts at the channel's colour and recolours it
await mustHold((await page.$eval("#channels .channel:nth-child(1) input[type=color]", (i) => i.value)) === "#ffffff", "its colour picker starts at its colour");
await page.$eval("#channels .channel:nth-child(1) input[type=color]", (i) => { i.value = "#ff0000"; i.dispatchEvent(new Event("input", { bubbles: true })); });
await pixelIs(15, 15, "200,0,0");
await mustHold((await pixel(15, 15)).join() === "200,0,0", "picking a colour recolours the channel", await pixel(15, 15));
await page.$eval("#channels .channel:nth-child(1) input[type=color]", (i) => { i.value = "#ffffff"; i.dispatchEvent(new Event("input", { bubbles: true })); });
await page.dblclick("#channels .channel:nth-child(1) .levels");
await mustHold((await pixel(15, 15)).join() === "200,200,200", "a double click puts the points back", await pixel(15, 15));
await page.click("#channels .channel:nth-child(1) input[type=checkbox]");
await mustHold((await pixel(15, 15)).join() === "0,0,0", "its checkbox hides it");

// ---- a file of three channels: the study's words first, then the file's, then red, green and blue ----
await loadImage(three);
await title();
ch = await rows();
await mustHold(ch.map((r) => r.name).join() === "Grey,Nuclei,Blue" && ch.map((r) => r.colour).join() === "#ffffff,#ff00ff,#0000ff", "the study names its channel; the file the next; red, green and blue the rest", ch);
await mustHold(ch[0].file.includes("Ch1"), "the file's own name for a channel the study names shows beside it", ch[0]);
await mustHold((await pixel(15, 15)).join() === "255,200,255", "each channel in its colour, added", await pixel(15, 15));
await shot("channels", "#image-box");
const said = await page.evaluate(() => document.querySelector("#file-info").textContent);
await mustHold(!/microscope/i.test(said), "the details say nothing of what the file does not carry (req/shell/image/file-info)", said);
const more = await page.evaluate(() => { const d = document.querySelector("#file-more");
  return { shown: !d.hidden, open: d.open, n: +document.querySelector("#file-more-n").textContent, rows: d.querySelectorAll("dt").length,
    names: [...d.querySelectorAll("dt")].map((t) => t.textContent) }; });
await mustHold(more.shown && !more.open && more.n === more.rows && more.names.includes("ImageJ channels"),
  "below them More details lists every other field the file carries, folded, with its count (req/shell/image/file-info)", more);

// ---- Unload, from the keyboard (a click focuses no button in Safari): the page as it was before any image ----
await page.focus("#unload");
// each time the keyboard leaves Load while the study starts over
await page.evaluate(() => { window.leftLoad = 0; document.querySelector("#load-main").addEventListener("blur", () => { window.leftLoad++; }); });
await page.keyboard.press("Enter");
await mustHold(await page.evaluate(() => document.querySelector("#file-box").hidden && !!document.querySelector("#fx-result") && document.querySelector("#status").textContent.startsWith("Ready")), "Enter on Unload unloads the image", await page.textContent("#status"));
const clear = await page.evaluate(() => ({ stage: document.querySelector("#stage").hidden, empty: !document.querySelector("#empty").hidden,
  minimap: !!document.querySelector("#minimap").offsetParent, unload: !!document.querySelector("#unload").offsetParent, img: !!st.img,
  shine: document.querySelector("#load-main").classList.contains("shine"), done: document.querySelector("#load").classList.contains("done"),
  fx: document.querySelector("#fx-result").textContent,
  overlay: document.querySelector("#overlay").children.length, status: document.querySelector("#status").textContent }));
await mustHold(await page.evaluate(() => document.querySelector("#file-name").textContent === ""), "with no image, the Image box names none (req/shell/load/button)");
await mustHold(clear.stage && clear.empty && !clear.minimap && !clear.unload && !clear.img, "Unload clears the image, the minimap and itself", clear);
await mustHold(await page.evaluate(() => document.activeElement?.id) === "load-main", "and the keyboard, which was on Unload, is on Load", await page.evaluate(() => document.activeElement?.id || document.activeElement?.localName));
await mustHold(await page.evaluate(() => window.leftLoad) === 0, "and stays there while the study starts over", await page.evaluate(() => window.leftLoad));
await mustHold(clear.shine && !clear.done && await stepsOf(page) === "Load image*", "Load shines again, and the steps start over", clear);
await mustHold(clear.fx === "Nothing counted yet." && !clear.overlay && clear.status.startsWith("Ready"), "the study starts over too", clear);
await mustHold(await page.evaluate(() => [...document.querySelectorAll("#left > .box.foldable")].filter((b) => b.checkVisibility()).map((b) => b.classList.contains("folded")).join()) === "false,true,true", "and the boxes on show fold as before any image");
await mustHold((await rows()).length === 0, "and no channel rows are left, with no image (req/shell/channels/rows)");

// ---- after Unload, the next image's tasks open again once annotation starts (req/shell/ground-truth/tasks, req/shell/ground-truth/tagging) ----
await loadImage();
await fromScratch(page, "#run");
await page.waitForFunction(() => !document.querySelector("#gt-submit").disabled);
const tasksAfter = await page.evaluate(() => ({ open: document.querySelector('#gt-tasks > li[data-task="check"]').classList.contains("now"),
  row: document.querySelector('#gt-tasks > li[data-task="check"] .t').textContent.trim() }));
await mustHold(tasksAfter.open && tasksAfter.row === "0/1 Count checked", "after Unload, the next image's task opens again once annotation starts, nothing done", tasksAfter);
await done(0);
