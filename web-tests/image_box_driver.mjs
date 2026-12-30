// Drives the page (web/) in headless Chromium on TestStudy, with a stand-in worker answering from
// ANSWERS (tests/test_study_runs.py), and checks the left bar's Image box and the minimap of the walk's areas:
// Load and Unload at the box's foot, a title that keeps its place folded or open, the minimap in the Analysis
// Tasks with no control of its own, each channel's
// row (the study's words, then the file's, then red, green and blue) with its black and white points, and
// Unload clearing the page back to where it started. Exits 1 on a failed check, 2 when it cannot run.
//   node web-tests/image_box_driver.mjs ANSWERS IMAGE.png STUDIES [SHOTS]
// How it works: it reads the image's pixels off a copy of its canvas, picks an area through the study's own areaMap(), and
// builds the page's own channel rows a second time in the page, from its modules, to compare them with the live ones and
// hear their changes; the rest arranges, acts and reads through the world.
import { fromScratch, mustHold, unsettled, world, orMissed, idle, look } from "./world.mjs";
import { EARLY } from "./early_messages.mjs";
import { fileURLToPath } from "node:url";
import fs from "node:fs";
import path from "node:path";
import { helpTip } from "./help_tip.mjs";

import { record } from "./page_motions.mjs";
import { pw, launch } from "./harness.mjs";
import { serveSite } from "./site_server.mjs";
import { studyDir } from "./repo_file.mjs";
import { STEP } from "./deadlines.mjs";
import { stepsOf } from "./page_steps.mjs";
import { areaAt } from "../web/study/analysis/gt_areas.js";

const [answers, image, studies, three, shots] = process.argv.slice(2);
const repo = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");

// the page reads each image itself; THREE is a file of three channels: the first the study names, the second the file
// names and colours, the third named by nothing
const STAND_IN = `
const A = await (await fetch("answers.json")).json();
const bytes = (b64) => Uint8Array.from(atob(b64), (c) => c.charCodeAt(0));
postMessage({ type: "ready", info: A.ready.teststudy });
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

w.studies.fromThisComputer("teststudy");
const device = w.device().signedInAs(w.tagger("teststudy"));
await record(await device.context());
const page = await device.opens("teststudy");
const shot = async (name, sel) => { if (shots) await page.locator(sel).screenshot({ path: path.join(shots, name + ".png") }); };

const loadImage = async (file = image) => {
  await look(page, () => { document.querySelector("#status").textContent = ""; });
  await page.setInputFiles("#file", file);
  await mustHold(await page.textContent("#status") === "Image loaded.", "the image opens", await page.textContent("#status"));
};
const box = (sel) => look(page, (s) => { const e = document.querySelector(s); if (!e || !e.offsetParent) return null; const r = e.getBoundingClientRect(); return { x: r.x, y: r.y, w: r.width, h: r.height }; }, sel);
const visible = async (sel) => !!(await box(sel));
// the base canvas's pixel, red green blue
const pixel = (x, y) => look(page, ([x, y]) => [...testCopy(document.querySelector("#base")).getImageData(x, y, 1, 1).data].slice(0, 3), [x, y]);
// until the page shows what the next check reads, or a few seconds pass and the check says what it shows instead
const pixelIs = (x, y, rgb) => orMissed(page.waitForFunction(([x, y, rgb]) => [...testCopy(document.querySelector("#base")).getImageData(x, y, 1, 1).data].slice(0, 3).join() === rgb, [x, y, rgb], { timeout: STEP }));
// its red within 1 of a value, for a change made in more than one step, each of which the page may draw on its own
const redNear = (x, y, v) => orMissed(page.waitForFunction(([x, y, v]) => Math.abs(testCopy(document.querySelector("#base")).getImageData(x, y, 1, 1).data[0] - v) <= 1, [x, y, v], { timeout: STEP }));
const title = async () => { await page.click("#image-box > .sec-head h2"); await page.waitForFunction(() => !document.documentElement.hasAttribute("data-drawers")); };

// ---- the box before an image: its title alone in its head, Load at its foot ----
const head = () => look(page, () => { const h = document.querySelector("#image-box > .sec-head"); return [[...h.children].filter((e) => e.checkVisibility()).length, h.querySelector("h2").textContent.trim()]; });
await mustHold(JSON.stringify(await head()) === '[1,"Image"]', "the box is titled Image, with nothing else showing in its head", await head());
const order = await look(page, () => [...document.querySelector("#image-box").children].map((e) => e.id || e.className));
await mustHold(order[order.length - 1] === "image-foot" && (await page.$("#image-foot #load")), "Load sits at the box's foot", order);
const loadBefore = await box("#load");
await mustHold(!(await page.$("#left canvas:not(#minimap-canvas)")), "the left bar holds no picture of the image but the minimap's");
await mustHold(!(await visible("#unload")), "no Unload before an image");
await mustHold(!(await visible("#minimap")), "no minimap before an image");
const open = await box("#image-box > .sec-head h2");
await title(); const folded = await box("#image-box > .sec-head h2"); await title();
await mustHold(open.y === folded.y && open.h === folded.h && open.x === folded.x, "folding the box leaves its title where it was", [open, folded]);

// ---- an image ----
await loadImage();
await title(); // the box folds when an image opens; open it to look inside
await mustHold(await visible("#unload"), "an image open: Unload shows");
const unload = await look(page, () => { const u = document.querySelector("#unload"); return { head: u.parentElement.matches("#image-box > .sec-head"), text: u.textContent.trim(), link: u.classList.contains("link") }; });
await mustHold(unload.head && unload.text === "Unload image" && unload.link, "as a link reading unload image, on the box's header", unload);
const loadAfter = await box("#load");
// to a hundredth of a pixel: Firefox lays out in sixtieths of one and sums them in floats
const same = (a, b) => Math.abs(a - b) < 0.01;
await mustHold(same(loadAfter.x, loadBefore.x) && same(loadAfter.w, loadBefore.w) && same(loadAfter.h, loadBefore.h), "the line of controls to load with is as it was before the image", { loadBefore, loadAfter });
await title();
await mustHold(!(await visible("#unload")), "the box folded: no Unload");
await title();
await shot("image_box", "#image-box");

const zoomIn = async () => { for (let k = 0; k < 13; k++) await page.click("#zoom-in"); }; // TestStudy is small: as near as it goes, so the view scrolls
await zoomIn();
await mustHold(!(await visible("#minimap")) && !(await page.$("#minimap-btn, #minimap-hide, #minimap-fold, #minimap-pop")),
  "an image open with no analysis under way, even zoomed past the view: no minimap, and no control of one anywhere");
// the minimap is for the areas of an analysis: the page annotating, and a study that hands the viewer its walk's areas
await fromScratch(page, "#run");
await page.waitForFunction(() => !!window.teststudy.model());
await mustHold(!(await visible("#minimap")), "annotating in a study with no areas to walk: still none");
await look(page, () => shellForTests.viewer.areaMap({ n: 2, state: () => ({ mark: "", title: "" }), now: 0, pick(a) { window.pickedArea = a; } }));
// embedded in the Analysis Tasks, under its strip's head, not over the image, with nothing to show, hide or fold it (owner, 2026-11-30)
await mustHold(await visible("#minimap") && await look(page, () => !!$("#minimap").closest("#gt-strip") && !$("#view").contains($("#minimap"))),
  "the walk's areas handed over, the minimap shows in the Analysis Tasks, not over the image");
await zoomIn();
const mm = await box("#minimap"), strip = await box("#gt-strip");
await mustHold(mm && mm.x >= strip.x - 0.5 && mm.x + mm.w <= strip.x + strip.w + 0.5, "it takes the tasks' width, no wider", [mm, strip]);
await shot("minimap", "#gt-strip");
const outline = await look(page, () => { const c = getComputedStyle(document.querySelector("#minimap .mm-areas button.now")); return parseFloat(c.outlineOffset) + parseFloat(c.outlineWidth); });
await mustHold(outline <= 0, "the outline of the area on show stays inside its tile, whole at the map's edge", outline);

// each of the walk's areas is a button on it: a click picks that area
const c = await box("#minimap canvas");
await page.mouse.click(c.x + c.w * 0.9, c.y + c.h * 0.9);
await mustHold(await look(page, () => window.pickedArea) === areaAt(0.9, 0.9, 2), "a click on the minimap picks the area there", await look(page, () => window.pickedArea));
await mustHold(await visible("#minimap-view"), "and it outlines the part of the image in view");

// ---- Save is the last of the shell's tasks, not over the image (req/shell/ground-truth/tasks); no right bar ----
const bar = await look(page, () => ({ last: document.querySelector("#gt-tasks").lastElementChild.contains(document.querySelector("#gt-submit")),
  inImage: document.querySelector("#view").contains(document.querySelector("#gt-submit")), right: !!document.querySelector("#right, #gutter-right") }));
await mustHold(bar.last && !bar.inImage && !bar.right, "Save is the last task, not over the image, and there is no right bar", bar);

// ---- the channel: the study's name and description, its black and white points, its checkbox ----
// edit mode, which Start now enters, leaves the Image box folded: opened as a person opens it
if (await look(page, () => $("#image-box").classList.contains("folded"))) await page.click("#image-box");
const rows = () => page.$$eval("#channels .channel", (rs) => rs.map((r) => ({ name: r.querySelector("label").textContent, colour: r.dataset.colour,
  help: r.querySelector(".help")?.dataset.help || "", words: r.querySelector(".ch-name").textContent, levels: r.querySelectorAll("input[type=range]").length })));
let ch = await rows();
await mustHold(ch.length === 1 && ch[0].name === "Grey" && ch[0].colour === "#ffffff" && ch[0].levels === 2, "one row per channel, with a slider of two points", ch);
await mustHold(ch[0].help === JSON.parse(fs.readFileSync(path.join(studyDir(repo, "teststudy"), "study.json"), "utf8")).channels[0].about, "its (?) shows the study's description", ch[0].help);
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
await mustHold(line.frame.wide && line.frame.thick, "the colour picker is a button wider than tall, framed around its colour", line.frame);
// its colour is flat, with an arrow right of it saying it opens
await page.$eval("#channels .channel:nth-child(1) input[type=color]", (i) => { i.value = "#808080"; i.dispatchEvent(new Event("input", { bubbles: true })); });
// the pointer off the row, so no control's help is drawn over the swatch (req/shell/help)
await page.mouse.move(0, 0); await idle(page);
const swatch = await page.locator("#channels .channel:nth-child(1) input[type=color]").screenshot();
const shade = await look(page, async (b64) => {
  const im = new Image(); im.src = "data:image/png;base64," + b64; await im.decode();
  const c = new OffscreenCanvas(im.width, im.height), g = c.getContext("2d", { willReadFrequently: true }); g.drawImage(im, 0, 0);
  const at = (fx, fy) => g.getImageData(Math.round(fx * (im.width - 1)), Math.round(fy * (im.height - 1)), 1, 1).data[0];
  const right = Array.from({ length: 12 }, (_, k) => at(0.7 + k * 0.02, 0.5));
  return { colour: [at(0.2, 0.3), at(0.35, 0.5), at(0.5, 0.7)], arrow: Math.max(...right) - Math.min(...right) };
}, swatch.toString("base64"));
await mustHold(shade.colour.every((v) => Math.abs(v - 128) <= 2) && shade.arrow > 20, "its colour is flat, the channel's own, with an arrow beside it", shade);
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
await mustHold(ch[0].words === "Grey?", "a channel the study names shows that name alone, the file's own not beside it", ch[0]);
const channelsLine = await look(page, () => [...document.querySelectorAll("#file-info dt")].find((d) => d.textContent === "Channels")?.nextElementSibling.textContent);
const roomy = await look(page, () => {
  const box = $("#file-box"), more = $("#file-more"), was = [box.open, more.open];
  box.open = more.open = true;
  const value = [...more.querySelectorAll("dd")].find((d) => d.textContent === "seventeen"), got = value && { value: value.offsetWidth, list: value.parentElement.offsetWidth };
  [box.open, more.open] = was;
  return got;
});
await mustHold(roomy && roomy.value >= 0.4 * roomy.list, "a long name leaves the values beside it room to read (req/shell/image/file-info)", roomy);
await mustHold(/^3: Ch1, Nuclei/.test(channelsLine), "the image's properties say what the file calls each channel", channelsLine);
await mustHold((await pixel(15, 15)).join() === "255,200,255", "each channel in its colour, added", await pixel(15, 15));
await shot("channels", "#image-box");
// the eye that shows a channel: a mask on it would cut off its focus ring (req/shell/controls)
const eye = await look(page, () => { const b = document.querySelector("#channels input.eye-check"); return { own: getComputedStyle(b).maskImage, drawn: getComputedStyle(b, "::before").maskImage }; });
await mustHold(eye.own === "none" && eye.drawn !== "none", "the eye of a channel is drawn on a part of its own, its focus ring whole", eye);
// ---- the rows are one control the study page and Study Setup share (req/shell/channels/rows) ----
const shared = await look(page, async () => {
  const { channelRows } = await import(new URL("formats/channel_rows.js", document.baseURI).href);
  const { el } = await import(new URL("base/dom.js", document.baseURI).href);
  const live = [...document.querySelectorAll("#channels .channel")].slice(0, 2);
  const said = live.map((r) => ({ name: r.querySelector("label").textContent, colour: r.dataset.colour, about: r.querySelector(".help")?.dataset.help || "",
    black: +r.querySelector("input.black").value, white: +r.querySelector("input.white").value,
    on: r.querySelector("input[type=checkbox]").checked }));
  const channels = said.map((c) => ({ ...c, depth: null, base: { black: c.black, white: c.white } }));
  const host = document.createElement("div"); document.body.append(host);
  const heard = [];
  channelRows({ host, channels, el, onChange: (c) => heard.push({ ...c }) });
  const strip = (e) => e.outerHTML.replace(/ id="[^"]*"/g, "").replace(/ for="[^"]*"/g, "").replace(/ (data-help-id|aria-describedby)="[^"]*"/g, "");
  const mine = [...host.querySelectorAll(".channel")];
  const out = { same: mine.map(strip).join("") === live.map(strip).join(""), n: mine.length };
  const r = mine[0];
  const black = r.querySelector("input.black"), pick = r.querySelector("input[type=color]"), box = r.querySelector("input[type=checkbox]");
  black.value = 20; black.dispatchEvent(new Event("input", { bubbles: true }));
  box.click();
  pick.value = "#123456"; pick.dispatchEvent(new Event("input", { bubbles: true }));
  out.keys = Object.keys(heard[0] || {}).sort().join();
  out.heard = heard.map((c) => [c.k, c.shown, c.black, c.white, c.colour]);
  host.remove();
  return out;
});
await mustHold(shared.n === 2 && shared.same, "the shared rows are the study page's rows, same markup, mounted in a bare element", shared);
await mustHold(shared.keys === "black,colour,depth,k,shown,white" && shared.heard.length === 3, "they tell a change as {k, shown, black, white, colour, depth}", shared);
await mustHold(shared.heard[0][0] === 0 && shared.heard[0][2] === 20 && shared.heard[1][1] === false && shared.heard[2][4] === "#123456",
  "a dragged point, the box ticked and the colour picked each tell their change", shared.heard);
const said = await look(page, () => document.querySelector("#file-info").textContent);
await mustHold(!/microscope/i.test(said), "the details say nothing of what the file does not carry (req/shell/image/file-info)", said);
const more = await look(page, () => { const d = document.querySelector("#file-more");
  return { shown: !d.hidden, open: d.open, n: +document.querySelector("#file-more-n").textContent, rows: d.querySelectorAll("dt").length,
    names: [...d.querySelectorAll("dt")].map((t) => t.textContent) }; });
await mustHold(more.shown && !more.open && more.n === more.rows && more.names.includes("ImageJ channels"),
  "below them More details lists every other field the file carries, folded, with its count (req/shell/image/file-info)", more);

// ---- Unload, from the keyboard (a click focuses no button in Safari): the page as it was before any image ----
await page.focus("#unload");
// each time the keyboard leaves Load while the study starts over
await look(page, () => { window.leftLoad = 0; document.querySelector("#load-main").addEventListener("blur", () => { window.leftLoad++; }); });
await unsettled(page).keyboard.press("Enter");
// what Unload sets off is the page's work from the press on, which a settled press waits for
await mustHold(await look(page, () => window.shellForTests.work.pending > 0), "Unload's work is the page's from the press");
await idle(page);
await mustHold(await look(page, () => document.querySelector("#file-box").hidden && !!document.querySelector("#fx-result") && document.querySelector("#status").textContent.startsWith("Ready")), "Enter on Unload unloads the image", await page.textContent("#status"));
const clear = await look(page, () => ({ stage: document.querySelector("#stage").hidden, empty: !document.querySelector("#empty").hidden,
  minimap: !!document.querySelector("#minimap").offsetParent, unload: !!document.querySelector("#unload").offsetParent, img: !!st.img,
  shine: document.querySelector("#load-main").classList.contains("shine"), done: document.querySelector("#load").classList.contains("done"),
  fx: document.querySelector("#fx-result").textContent,
  overlay: document.querySelector("#overlay").children.length, status: document.querySelector("#status").textContent }));
await mustHold(await look(page, () => document.querySelector("#file-name").textContent === ""), "with no image, the Image box names none (req/shell/load/button)");
await mustHold(clear.stage && clear.empty && !clear.minimap && !clear.unload && !clear.img, "Unload clears the image, the minimap and itself", clear);
await mustHold(await look(page, () => document.activeElement?.id) === "load-main", "and the keyboard, which was on Unload, is on Load", await look(page, () => document.activeElement?.id || document.activeElement?.localName));
await mustHold(await look(page, () => window.leftLoad) === 0, "and stays there while the study starts over", await look(page, () => window.leftLoad));
await mustHold(clear.shine && !clear.done && await stepsOf(page) === "Load image*", "Load shines again, and the steps start over", clear);
await mustHold(clear.fx === "Nothing counted yet." && !clear.overlay && clear.status.startsWith("Ready"), "the study starts over too", clear);
await mustHold(await look(page, () => [...document.querySelectorAll("#left > .box.foldable")].filter((b) => b.checkVisibility()).map((b) => b.classList.contains("folded")).join()) === "false,true,true", "and the boxes on show fold as before any image");
await mustHold((await rows()).length === 0, "and no channel rows are left, with no image (req/shell/channels/rows)");

// ---- after Unload, the next image's tasks open again once annotation starts (req/shell/ground-truth/tasks, req/shell/ground-truth/tagging) ----
await loadImage();
await fromScratch(page, "#run");
await page.waitForFunction(() => !document.querySelector("#gt-submit").disabled);
const tasksAfter = await look(page, () => ({ open: document.querySelector('#gt-tasks > li[data-task="check"]').classList.contains("now"),
  row: document.querySelector('#gt-tasks > li[data-task="check"] .t').textContent.trim() }));
await mustHold(tasksAfter.open && tasksAfter.row === "0/1 Count checked", "after Unload, the next image's task opens again once annotation starts, nothing done", tasksAfter);
await done(0);
