// Drives the page (web/) in headless Chromium with a stand-in worker that answers from ANSWERS (written by
// page_answers.py) and checks the ground-truth workflow: a local image warns that its ground truth cannot
// be sent; a right click adds a NoR, with measuring lines to correct on its task's card, glowing on the image
// until the user decides; the measuring ends drag freely and keep the NoR on one axis; the
// Ground truth button's colour follows the verdicts (red while an added NoR waits for one) and opens a popup that
// names what is missing; the file holds only the nodes voted on, the added NoR once approved; for an image
// from Google Drive (a stand-in Drive API), for a tagger whose sign-in lacks Drive's per-file permission, its box
// left unticked, Submit stays off and says why (web-tests/test_gt_drive_page.py submits to them). In a Review
// study, where the summary is (req/nor/layout), it checks the summary mask: lassoed areas,
// combined by exclusive or, limit the summary and the CSVs but not the ground truth. And the study's steps in the status bar: Run algorithm shines with Find Nodes until the finder has run
// chosen, then Review all items until every finalist has a verdict. Exits 1 on a failed check, 2
// when it cannot run.
//   node tests/ground_truth_page_driver.mjs ANSWERS IMAGE
import { annotateIfAsked } from "../../../web-tests/annotating.mjs";
import { EARLY } from "../../../web-tests/early_messages.mjs";
import fs from "node:fs";
import { folderImages } from "../../../web-tests/folder_index.mjs";

import { studies as studiesOf } from "../../../web-tests/fakes/studies.mjs";
import { pw, launch, mustHold } from "../../../web-tests/harness.mjs";
import { world, DRIVE_FILE } from "../../../web-tests/world.mjs";
import { serveSite } from "../../../web-tests/site_server.mjs";
import { stepsOf } from "../../../web-tests/page_steps.mjs";
import { readHistory } from "../../../web/models/truth_actions.js";
import { parseModel } from "../../../web/models/model_file.js";
import * as N from "../web/model/gt_actions.js";

const [answers, image] = process.argv.slice(2);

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
const tagger = w.tagger("nor");
const done = async (code) => { await browser.close(); server.close(); process.exit(code); };
// the image on Drive, in the study's own folder
// the tagger's listed data folder holds it, the study index saying so, which is where its model is saved
const DATA = w.studyFolder("nor").study().folders[0];
const DRIVE_ID = w.of(DATA).holds({ name: "corner.tif", mimeType: "image/tiff", bytes: fs.readFileSync(image) }).id;
w.studyFolder("nor").indexes(folderImages(w.drive.files, DATA));

// stage: the one its study file names, Develop unless given: the study file is the browser's every page's
async function open(drive, stage) {
  // Google's window answers as the tagger, the per-file box left unticked
  if (drive) tagger.without(DRIVE_FILE);
  tagger.savedSettings(null);
  const device = w.device().signedInAs(tagger).with({ acceptDownloads: true }).withStudy("nor", { groundTruth: { areas: 10 } });
  const studies = studiesOf(await device.context());
  studies.atStage("nor", stage ?? "Develop");
  // a local image: NoR Finder loads from Drive alone, the shell's handling of a local image kept tested on it
  if (!drive) studies.fromThisComputer("nor");
  const page = await device.opens("nor", { until: "none" });
  await page.waitForFunction(() => !!document.querySelector("#run") && document.querySelector("#status").textContent.startsWith("Ready"));
  if (drive) {
    await page.click("#load-remote");
    await page.dblclick(`#remote-list .item[data-id="${DRIVE_ID}"]`);
  } else {
    await page.setInputFiles("#file", image);
  }
  await page.waitForFunction(() => !document.querySelector("#run").disabled);
  await annotateIfAsked(page, "#run");
  return { device, page };
}

// the study's steps, the one to do now marked *, and what shines
const crumbs = async (page) => await stepsOf(page) + " | " + await page.evaluate(() => [...document.querySelectorAll(".shine")].map((e) => "#" + e.id).sort().join());
// a held button (busy with its action) has finished
const idle = (page) => page.waitForFunction(() => !document.querySelector("button.working"));

// the middle of the view, as a point on the screen and on the image
// the middle of the part of the image in view, which a wide view may leave room beside
const middle = (page) => page.evaluate(() => {
  const v = $("#scroller").getBoundingClientRect(), b = $("#base").getBoundingClientRect();
  const sx = (Math.max(v.left, b.left) + Math.min(v.right, b.right)) / 2, sy = (Math.max(v.top, b.top) + Math.min(v.bottom, b.bottom)) / 2;
  return { sx, sy, x: (sx - b.left) / st.zoom, y: (sy - b.top) / st.zoom };
});

// the state the Ground truth button shows: the one icon on display beside its text
const gtColour = (page) => page.$eval("#gt-submit", (b) => {
  const on = [...b.querySelectorAll(".gt-ico svg")].filter((v) => getComputedStyle(v).display !== "none");
  return on.length === 1 ? on[0].getAttribute("class") : `${on.length} icons`;
});
// the task card's handle for one end of a measuring line, as a point on the screen
// a handle of the task's card, once the card has come to rest: while a card slides in, the one leaving still holds its own
const handle = async (page, k, j) => {
  await page.waitForFunction(() => !document.querySelector("#task-stage .leaving") && !document.querySelector("#task-card").getAnimations({ subtree: true }).length);
  const h = page.locator(`#task-card .handle[data-k="${k}"][data-j="${j}"]`);
  await h.scrollIntoViewIfNeeded(); // the right bar may be scrolled down to the downloads
  const b = await h.boundingBox();
  return [b.x + b.width / 2, b.y + b.height / 2];
};
async function drag(page, [x, y], dx, dy) {
  await page.mouse.move(x, y); await page.mouse.down();
  await page.mouse.move(x + dx, y + dy, { steps: 5 }); await page.mouse.up();
}
// the same drag with Escape pressed before the release (req/shell/drag/escape); during() sees it under way
async function escapedDrag(page, [x, y], dx, dy, during) {
  await page.mouse.move(x, y); await page.mouse.down();
  await page.mouse.move(x + dx, y + dy, { steps: 5 });
  const seen = await during();
  await page.keyboard.press("Escape"); await page.mouse.move(x + dx + 10, y + dy + 10, { steps: 2 }); await page.mouse.up();
  return seen;
}
// how far the four ends of a node's length and red lines are from one straight line, in pixels
const offAxis = (L) => {
  const [A, B] = L.length, n = Math.hypot(B[0] - A[0], B[1] - A[1]);
  return Math.max(...L.red.map((p) => Math.abs((B[0] - A[0]) * (A[1] - p[1]) - (A[0] - p[0]) * (B[1] - A[1])) / n));
};

// a box folded with the steps (req/shell/tools/ruler), opened by its title as the user would
const unfold = async (page, box) => { await page.evaluate((b) => { const e = $(b); if (e.classList.contains("folded")) e.querySelector(".sec-head h2").click(); }, box); await page.waitForFunction(() => !document.documentElement.hasAttribute("data-drawers")); };
async function markAndVote(page) {
  await unfold(page, "#analysis-box");
  const was = await page.evaluate(() => ({ zoom: st.zoom, x: $("#scroller").scrollLeft, y: $("#scroller").scrollTop }));
  await page.waitForFunction(() => window.nor?.state.passes && $("#busy").hidden);
  const ran = await crumbs(page);
  mustHold(ran === "Load image › Run algorithm › Review all items* | ", `once it has run, Review all items is: ${ran}`);
  mustHold(await gtColour(page) === "todo", "with no verdict the Ground truth button is red");
  // the walk opens once tagging starts (req/shell/ground-truth/tagging), framing its first area; the view is put back
  // as it was, the whole image, once it rests, so a right click lands on the image point it aims at
  const rest = () => page.waitForFunction(() => {
    const sc = $("#scroller"), at = [sc.scrollLeft, sc.scrollTop, st.zoom].join();
    window.still = window.lastAt === at ? (window.still || 0) + 1 : 0; window.lastAt = at;
    return window.still >= 5;
  }, null, { polling: "raf" });
  await rest();
  await page.evaluate((w) => { shellForTests.viewer.setZoom(w.zoom); $("#scroller").scrollTo({ left: w.x, top: w.y, behavior: "instant" }); }, was);
  await rest();
  const m = await middle(page);
  await page.mouse.click(m.sx, m.sy, { button: "right" });
  mustHold(await page.isVisible("#point-menu") && (await page.textContent('#point-menu [role="menuitem"]')) === "Add a NoR Here", "a right click on the image offers Add a NoR Here");
  await page.click('#point-menu [role="menuitem"]');
  const added = await page.evaluate(() => ({ sel: nor.state.sel, c: nor.nodeOf(nor.state.sel) }));
  mustHold(added.sel === "u1" && Math.hypot(added.c.cx - m.x, added.c.cy - m.y) < 1, `the added NoR is centred where clicked and selected (${added.c.cx}, ${added.c.cy})`);
  mustHold(await page.$$eval("#overlay .added .glow", (c) => c.length) === 1, "it glows on the image");
  mustHold(await page.$$eval("#task-card .card.added", (c) => c.length) === 1 && await page.$$eval("#task-card .handle", (h) => h.length) === 6,
    "its task's card shows it with six handles");
  // a green end dragged off the axis turns it; the red ends follow onto the new axis
  const cardAt = () => page.evaluate(() => { const r = document.querySelector("#task-card").getBoundingClientRect(); return [Math.round(r.x), Math.round(r.y)]; });
  const grip = await handle(page, "length", 1), before = await cardAt();
  const under = await page.evaluate(([x, y]) => { const e = document.elementFromPoint(x, y); return e && `${e.tagName.toLowerCase()}#${e.id}.${[...e.classList].join(".")}`; }, grip);
  // Dropped on one place of the image whatever size this engine draws the card: a node keeps tenths of a pixel, which alone
  // put the red ends up to a tenth off the axis, by where the drop falls; here they round to within 0.01, wherever in
  // the pointer's own rounding it lands.
  const other = await handle(page, "length", 0), scale = (grip[0] - other[0]) / (added.c.lines.length[1][0] - added.c.lines.length[0][0]);
  await drag(page, grip, -0.35 * scale, -3.95 * scale);
  let L = await page.evaluate(() => nor.nodeOf("u1").lines);
  mustHold(Math.abs(L.length[1][1] - L.length[0][1]) > 3 && offAxis(L) < 0.05, `a dragged green end turns the axis, the red ends staying on it (${offAxis(L).toFixed(3)} px off)`,
    { grip, under, card: [before, await cardAt()], lines: L.length });
  // a width end sets the width
  const w0 = await page.evaluate(() => nor.nodeOf("u1").m.width);
  await drag(page, await handle(page, "width", 0), 0, -25);
  const w1 = await page.evaluate(() => nor.nodeOf("u1").m.width);
  mustHold(w1 > w0 + 1, `a dragged width end widens the NoR (${w0.toFixed(1)} to ${w1.toFixed(1)} px)`);
  // Escape in the middle of a handle's drag puts it back, and the NoR keeps its lines
  {
    const lines = () => page.evaluate(() => JSON.stringify(nor.nodeOf("u1").lines)), kept = await lines(), at = await handle(page, "width", 0);
    const mid = await escapedDrag(page, at, 0, -25, () => handle(page, "width", 0));
    const back = await handle(page, "width", 0);
    mustHold(Math.abs(mid[1] - at[1]) > 10 && Math.hypot(back[0] - at[0], back[1] - at[1]) < 1 && await lines() === kept,
      "Escape mid-drag puts a handle back where it was, the NoR's lines unchanged", { at, mid, back });
  }
  // with another node voted on, only the added NoR keeps the button red
  await page.evaluate(() => nor.decide(nor.state.order[0].i, "approve"));
  const waiting = await page.$eval("#gt-submit", (b) => ({ state: b.dataset.state, why: b.dataset.help }));
  await page.evaluate(() => nor.decide(nor.state.order[0].i, null));
  mustHold(waiting.state === "todo" && /Approve or reject the 1 NoR you added/.test(waiting.why), `an added NoR without a verdict keeps the button red: "${waiting.why}"`);
  await page.click("#task-card .verdict .up");
  mustHold(await page.$$eval("#overlay .added .glow", (c) => c.length) === 0, "approving it stops the glow");
  // in the finalists' task, a thumbs up on the first node, a thumbs down on the third; the second, skipped, stays undecided
  await page.evaluate(() => nor.goTo(nor.walk().find((x) => x.t === "pass" && x.c && !x.done)?.key ?? null));
  await page.click("#task-card .verdict .up");
  await page.click("#task-skip");
  // the area's check may come next, so the finalists' task is asked for its next one again
  await page.evaluate(() => nor.goTo(nor.walk().find((x) => x.t === "pass" && x.c && !x.done)?.key ?? null));
  // a found node's red end dragged off the axis only slides along it: the green ends stay put
  L = await page.evaluate(() => nor.linesOf(nor.nodeOf(nor.state.sel)));
  if (L) {
    await drag(page, await handle(page, "red", 0), 15, 20);
    const M = await page.evaluate(() => nor.linesOf(nor.nodeOf(nor.state.sel)));
    const moved = Math.hypot(M.red[0][0] - L.red[0][0], M.red[0][1] - L.red[0][1]);
    mustHold(offAxis(M) < 0.05 && JSON.stringify(M.length) === JSON.stringify(L.length) && moved > 0.5,
      `a red end dragged off the axis slides along it (${moved.toFixed(1)} px), the green ends unmoved (${offAxis(M).toFixed(3)} px off)`);
  }
  await page.click("#task-card .verdict .down");
  mustHold(await gtColour(page) === "part", "with some verdicts but a finalist left the button is orange");
  return page.evaluate(() => ({ undecided: nor.state.order.length - nor.state.forced.size }));
}

// the popup the Ground truth button opens: its text, and the file its Export button downloads
async function popup(page) {
  // Save is the last of the tasks (req/nor/truth/tasks)
  await page.click("#gt-submit");
  mustHold(await page.isVisible("#gt-dlg"), "the Ground truth button opens its popup");
  // a checklist of every issue, the resolved ones crossed out: what is still open
  const items = await page.$$eval("#gt-problems li", (li) => li.map((l) => ({ ok: l.classList.contains("ok"), struck: getComputedStyle(l.querySelector("span")).textDecorationLine, text: l.textContent })));
  const has = await page.evaluate(() => ({ added: nor.state.added.length > 0 }));
  mustHold(items.length === 4 + has.added && items.every((t) => (t.struck === "line-through") === t.ok),
    `the popup lists every issue that applies, crossing out the resolved ones (${items.filter((t) => t.ok).length} of ${items.length})`);
  const line = (re) => items.find((t) => re.test(t.text));
  mustHold(!!line(/you added/) === has.added && !line(/mask/),
    `the added NoRs are listed only when there are some, and the summary's mask never (${items.map((t) => t.text).join(" | ")})`);
  return items.filter((t) => !t.ok).map((t) => t.text).join(" | ");
}
// which of the popup's buttons is blue: the next step
const blue = (page) => page.$$eval("#gt-dlg button.primary", (b) => b.map((x) => x.id).join());
// the popup read and shut, then the analysis downloaded from the Analysis box's header
async function download(page) {
  const said = await popup(page);
  mustHold(!(await page.$("#gt-export")), "the popup has no Export file");
  await page.click("#gt-close");
  await page.click("#analysis-dl");
  const offered = await page.evaluate(() => [...document.querySelectorAll("#analysis-dl-menu:not([hidden]) [role=menuitem]")].map((b) => b.textContent.trim()));
  mustHold(offered.join("|") === "Analysis (JSON)|Nodes (CSV)", `Download Analysis opens a menu of the analysis and the nodes' table (${offered.join("|")})`);
  const [dl] = await Promise.all([page.waitForEvent("download"), page.click('#analysis-dl-menu [data-key="analysis"]')]);
  mustHold(await page.isHidden("#analysis-dl-menu"), "which shuts once one is chosen");
  return { said, name: dl.suggestedFilename(), gt: parseModel(fs.readFileSync(await dl.path(), "utf8")) };
}
const csvRows = async (page, id) => {
  const [dl] = await Promise.all([page.waitForEvent("download"), page.click(id)]);
  return fs.readFileSync(await dl.path(), "utf8").trim().split("\n").slice(1);
};

// drags a closed lasso through the image points given as fractions of its width and height
async function lasso(page, pts) {
  await page.click("#mask-add");
  const box = await page.evaluate(() => { const b = $("#base").getBoundingClientRect(); return { l: b.left, t: b.top, w: b.width, h: b.height }; });
  const at = ([fx, fy]) => [box.l + fx * box.w, box.t + fy * box.h];
  await page.mouse.move(...at(pts[0])); await page.mouse.down();
  for (const p of [...pts.slice(1), pts[0]]) await page.mouse.move(...at(p), { steps: 6 });
  await page.mouse.up();
}

async function mask(page) {
  const passes = await page.evaluate(() => nor.state.passes.length);
  // a lasso cancelled by Escape before it is let go draws no mask
  {
    const masked = await page.evaluate(() => nor.state.mask.length);
    await page.click("#mask-add");
    const box = await page.evaluate(() => { const b = $("#base").getBoundingClientRect(); return { l: b.left, t: b.top, w: b.width, h: b.height }; });
    const live = await escapedDrag(page, [box.l + box.w * 0.2, box.t + box.h * 0.2], box.w * 0.5, box.h * 0.5, async () => {
      await page.mouse.move(box.l + box.w * 0.2, box.t + box.h * 0.7, { steps: 4 });
      return page.evaluate(() => !!$("#overlay .lasso-live"));
    });
    const after = await page.evaluate(() => ({ mask: nor.state.mask.length, lassoing: $("#scroller").classList.contains("lassoing"), line: !!$("#overlay .lasso-live") }));
    mustHold(live && after.mask === masked && !after.lassoing && !after.line, "Escape mid-lasso draws no mask and ends the lasso", { live, masked, after });
  }
  await lasso(page, [[0.25, 0.25], [0.75, 0.25], [0.75, 0.75], [0.25, 0.75]]);
  const fit = await page.evaluate(() => ({ w: st.W * st.zoom, h: st.H * st.zoom, sw: $("#scroller").clientWidth, sh: $("#scroller").clientHeight }));
  mustHold(fit.w <= fit.sw + 1 && fit.h <= fit.sh + 1, `Add mask shows the whole image (${JSON.stringify(fit)})`);
  // what the summary should count: the finalists whose centre lies in the middle square
  const inside = (page) => page.evaluate(() => [...nor.addedNodes(), ...nor.state.order].filter((c) => {
    const x = c.cx / st.W, y = c.cy / st.H, mid = x > 0.25 && x < 0.75 && y > 0.25 && y < 0.75, hole = x > 0.4 && x < 0.6 && y > 0.4 && y < 0.6;
    return nor.state.mask.length > 1 ? mid && !hole : mid;
  }).map((c) => [c.i, nor.result(c.i) === null]));
  let want = await inside(page);
  const head = () => page.textContent("#summary > div");
  mustHold(want.length > 0 && want.length < (await page.evaluate(() => nor.state.order.length)), `the lasso holds some nodes and not others (${want.length})`);
  mustHold((await head()).startsWith(`${want.filter(([, p]) => p).length} NoRs inside the mask`) && passes > want.filter(([, p]) => p).length,
    `the summary counts only the finalists inside the mask: "${await head()}"`);
  mustHold(await page.isVisible("#mask-clear"), "Clear mask shows while a mask is on");
  mustHold(await page.$$eval("#overlay .mask-marks .edge:not(.under)", (e) => e.length) === 1 && !(await page.$("#overlay .mask-marks .fill")),
    "one area is drawn as its border only");
  // density: the finalists inside over the lassoed square's area, a quarter of the image, per mm²
  const n = want.filter(([, p]) => p).length, sq = await page.evaluate(() => 0.25 * st.W * st.H * st.um * st.um * 1e-6);
  // the shell's Download Summary (req/shell/summary/download): measurement, unit and value in its fourth to sixth columns
  const dens = (await csvRows(page, "#summary-dl")).map((r) => r.split(",")).find((r) => r[3] === "Density" && r[4] === "per mm²");
  const got = dens && parseFloat(dens[5]);
  mustHold(got && Math.abs(got / (n / sq) - 1) < 0.05, `the Summary CSV gives the finalists' density inside the mask (${got} vs ${(n / sq).toFixed(0)} per mm²)`);
  mustHold((await page.textContent("#summary .density")).includes(Math.round(got).toString()), `the summary shows the density: "${await page.textContent("#summary .density")}"`);
  // a second lasso inside the first cuts a hole
  await lasso(page, [[0.4, 0.4], [0.6, 0.4], [0.6, 0.6], [0.4, 0.6]]);
  want = await inside(page);
  mustHold((await head()).startsWith(`${want.filter(([, p]) => p).length} NoRs inside the mask`), `a lasso inside the mask cuts a hole: "${await head()}"`);
  mustHold(await page.$$eval("#overlay .mask-marks .edge:not(.under)", (e) => e.length) === 2 && !!(await page.$("#overlay .mask-marks .fill")),
    "a shape inside a shape is tinted inside");
}

// ---- an image from this computer ----
{
  const { device, page } = await open(false);
  const warn = await page.isVisible("#notice") && (await page.textContent("#notice-text"));
  mustHold(warn && /local files/.test(warn) && warn.split(/\s+/).length <= 15, `a local image warns its ground truth cannot be sent: "${warn}"`);
  const where = await page.evaluate(() => { const n = $("#notice").getBoundingClientRect(), v = $("#view").getBoundingClientRect(); return { top: n.top - v.top, centre: (n.left + n.right) / 2 - (v.left + v.right) / 2 }; });
  mustHold(Math.abs(where.top - 56) <= 1 && Math.abs(where.centre) <= 1, `the warning sits at the top of the view, across its middle: ${JSON.stringify(where)}`);
  await page.click("#notice-ok");
  await page.waitForFunction(() => window.nor?.state.passes && $("#busy").hidden);
  const none = await popup(page);
  mustHold(/Vote on at least one/.test(none) && /thumbs/.test(await page.textContent("#gt-msg")) && (await page.isHidden("#gt-send") || await page.isDisabled("#gt-send")), `with nothing marked the popup says how to mark and uploads nothing: "${none}"`);
  await page.click("#gt-close");
  const { undecided } = await markAndVote(page);
  const { said, gt } = await download(page);
  mustHold(/have no vote/.test(said), `the popup names the finalists left without a verdict: "${said}"`);
  // the file is the model (req/nor/downloads, req/shell/study/model-schema): the nodes there, the finalists that remain and
  // the added NoR, each a number and its shape; the one rejected absent; what a person approved is in the history alone
  const total = await page.evaluate(() => nor.state.order.length);
  const logged = await readHistory(gt.history, { columns: N.COLUMNS }), kinds = logged.map((a) => a.type), out = logged.find((a) => a.type === "run").output;
  const found = gt.nodes.filter((n) => n[0] <= out.numbered), added = gt.nodes.filter((n) => n[0] > out.numbered), miss = added[0];
  const yes = new Set();
  for (const a of logged) if (a.type === "approve" || a.type === "unapprove") for (const id of [a.id].flat()) a.type === "approve" ? yes.add(id) : yes.delete(id);
  mustHold(!("format" in gt) && found.length === total - 1 && added.length === 1 && yes.has(miss[0]) && found.filter((n) => yes.has(n[0])).length === 1
    && gt.nodes.every((n) => n.length === 9) && undecided > 0 && !/candidate|approved|checked/.test(JSON.stringify({ ...gt, history: null })),  // word-ban waived: a guard that the word is gone
    `the file lists the nodes there, the rejected one absent, and no verdict; its history says one found and the added NoR were approved (${found.length} found; ${undecided} undecided are listed like the rest)`, [...yes]);
  const gone = out.cands.filter((c) => !found.some((n) => "c" + n[0] === c.id));
  mustHold(Array.isArray(gt.history.lines) && kinds[0] === "run" && kinds.includes("add") && kinds.includes("approve") && kinds.includes("delete")
    && gone.length === 1 && logged.some((a) => a.type === "delete" && "c" + a.node === gone[0].id) && out.cands.every((c) => /^c\d+$/.test(c.id) && !("blk" in c) && !("mask" in c)),
    `the history holds the run, with no masks, and the delete of the rejected node ${gone[0]?.id} (${kinds.join(", ")})`);
  mustHold(miss[0] === out.numbered + 1 && Math.hypot(miss[3] - miss[1], miss[4] - miss[2]) > 0 && miss[5] !== miss[7], `an added NoR has the next number and its shape (${miss[0]})`);
  // one number per node, finalists and rejected alike, the added NoR after the found ones; the image and the cards
  // name a node by it, and the file each NoR by the id of the node at its place
  const nums = await page.evaluate(() => {
    const cs = [...nor.addedNodes(), ...nor.state.order], on = (c) => $(`#overlay g[data-i="${c.i}"] text`).firstChild.textContent;
    return { found: nor.state.order.length, image: cs.map(on), cards: cs.map((c) => [on(c), nor.card(c, "list").querySelector(".num").textContent]),
      at: Object.fromEntries(cs.map((c) => [on(c), [c.cx, c.cy]])), byId: Object.fromEntries(nor.state.order.map((c) => [c.id, [c.cx, c.cy]])) };
  });
  const all = Array.from({ length: nums.found + 1 }, (_, k) => String(k + 1));
  mustHold(JSON.stringify([...nums.image].sort()) === JSON.stringify([...all].sort()), `the image numbers every node once, 1 to ${nums.found}, the added NoR ${nums.found + 1}`);
  mustHold(nums.cards.every(([n, shown]) => shown === "#" + n), "each card shows its node's number");
  const mid = [(miss[1] + miss[3]) / 2, (miss[2] + miss[4]) / 2], placeOf = (n) => [(n[5] + n[7]) / 2, (n[6] + n[8]) / 2];
  mustHold(found.every((n) => nums.byId["c" + n[0]]) && Math.hypot(nums.at[nums.found + 1][0] - mid[0], nums.at[nums.found + 1][1] - mid[1]) < .11,
    `the file names each node by its node's number, the added NoR numbered ${nums.found + 1} on the image`, found.filter((n) => !nums.byId["c" + n[0]]).map(placeOf));
  mustHold(gt.image.location.source === "local", "the file says the image was local");
  mustHold(!("mask" in gt), "the file holds no mask");
  await popup(page);
  const send = await page.$eval("#gt-send", (b) => ({ off: b.disabled, why: b.dataset.help }));
  mustHold(send.off && /local files/.test(send.why), `Upload is off for a local image, and says why: "${send.why}"`);
  await page.click("#gt-close");
  await page.evaluate(() => nor.state.order.filter((c) => !nor.state.forced.has(c.i)).forEach((c) => nor.decide(c.i, "approve")));
  mustHold(await gtColour(page) === "part", "with every node voted on but the areas not checked the button is orange");
  await page.evaluate(() => nor.goTo(nor.walk().find((x) => x.key.startsWith("a:") && !x.done)?.key ?? null));
  // every area checked by its own button, clicked in the page one after another with no draw awaited between: the walk
  // by hand, area by area, is the tasks test's
  await page.evaluate(() => { for (let k = 0; k < 100; k++) $("#area-ok").click(); });
  mustHold(await gtColour(page) === "done", "with every task done the button is green");
  const all_ = await crumbs(page);
  mustHold(all_ === "Load image › Run algorithm › Review all items › Upload | ", `with every task done and the file downloaded, every step is done: ${all_}`);
  await device.close();
}

// ---- a Review study: the summary, its mask and CSVs ----
{
  const { device, page } = await open(false, "Review");
  await page.evaluate(() => { $("#notice").hidden = true; });
  if (await page.isVisible("#run")) await page.click("#run");
  await page.waitForFunction(() => window.nor?.state.passes && $("#busy").hidden);
  mustHold(await page.isHidden("#gt-submit"), "a Review study has no Save");
  const csvAt = await page.evaluate(() => {
    const box = $("#summary-box").getBoundingClientRect(), sum = $("#summary").getBoundingClientRect();
    return ["#summary-dl"].map((id) => { const b = $(id).getBoundingClientRect(), h = $("#summary-box > .sec-head").getBoundingClientRect(); return b.top >= h.top && b.bottom <= h.bottom && b.bottom <= sum.top && !$(id).textContent.trim() && !!$(id).querySelector("svg"); });
  });
  mustHold(!/Rejected/.test(await page.textContent("#summary")), "the summary lists no filter reasons");
  const hists = await page.evaluate(() => {
    const ss = nor.summaryRows(nor.state.passes.filter(nor.inMask)).map(([, s]) => s);
    return [...document.querySelectorAll("#summary .hist")].map((h, k) => {
      const line = h.querySelector(".mean"), x = +line.getAttribute("x1"), b = h.querySelectorAll(".bar");
      const at = (i) => +b[i].getAttribute("x"), lo = at(0), hi = at(b.length - 1) + +b[0].getAttribute("width");
      return { said: h.firstElementChild.textContent.includes(nor.fmt(ss[k].mean)), where: Math.abs((x - lo) / (hi - lo) - (ss[k].mean - ss[k].min) / (ss[k].max - ss[k].min)) < 0.02,
        axis: [...h.querySelectorAll("text")].some((t) => t.textContent === String(Math.max(...[...b].map((r) => +r.textContent)))) };
    });
  });
  mustHold(!(await page.$("#summary table")) && hists.length >= 3 && hists.every((h) => h.said && h.where && h.axis),
    `each histogram names its mean, draws it where it falls and has a count axis, and no table repeats them (${JSON.stringify(hists)})`);
  mustHold(csvAt.every(Boolean), `Download Summary is an icon on the Summary box's header (${csvAt})`);
  // a stage with no edit mode offers no edit: a right-click adds no NoR (req/nor/nodes/add-missed)
  await page.mouse.click(...(await (async () => { const m = await middle(page); return [m.sx, m.sy]; })()), { button: "right" });
  mustHold(await page.isHidden("#point-menu"), "a Review study's right-click opens no menu: Add a NoR Here is an edit, and it has no edit mode");
  await page.keyboard.press("Escape");
  await mask(page);
  const gt = await page.evaluate(() => ({ doc: nor.document(), approved: nor.model().nodes.filter((c) => c.approved).length }));
  mustHold(gt.doc.nodes.length > 0 && !gt.approved && !("mask" in gt.doc), "the ground truth ignores the mask");
  const all = await page.evaluate(() => Array.from({ length: nor.state.order.length + nor.state.added.length }, (_, k) => String(k + 1)));
  await page.click("#mask-clear");
  mustHold(await page.evaluate(() => !nor.state.mask.length) && await page.isHidden("#mask-clear") && !(await page.$("#overlay .mask-marks .edge")), "Clear mask removes the mask");
  // the nodes' table, from Download Analysis's menu
  await page.click("#analysis-dl");
  const [got] = await Promise.all([page.waitForEvent("download"), page.click('#analysis-dl-menu [data-key="nodes"]')]);
  const table = fs.readFileSync(await got.path(), "utf8").trim().split("\n"), ns = table.slice(1).map((r) => r.split(",")[0]);
  mustHold(/_nodes\.csv$/.test(got.suggestedFilename()) && table[0].startsWith("n,x_px,y_px,decision,lengths,"), "Download Analysis's Nodes (CSV) saves the nodes' table, a CSV with its columns named", [got.suggestedFilename(), table[0]]);
  mustHold(ns.length === all.length && new Set(ns).size === ns.length && ns.every((n) => all.includes(n)), "it names each node by its number", ns);
  await device.close();
}

// ---- an image from Google Drive ----
{
  const { device, page } = await open(true);
  mustHold(await page.isHidden("#notice"), "a Drive image shows no warning");
  await markAndVote(page);
  // the access to the image's folder is read first, from the study index, before the Upload dialog says what blocks it
  await page.waitForFunction(() => /^(write|view|unpermitted)$/.test(document.querySelector("#left .gt-access")?.dataset.access));
  const { said, name, gt } = await download(page);
  mustHold(!/mask/i.test(said), `with no mask the mask item is crossed out: "${said}"`);
  mustHold(gt.image.location.source === "drive" && gt.image.location.drive_id === DRIVE_ID, "the file names the image's Drive id");
  const send = await page.$eval("#gt-send", (b) => ({ off: b.disabled, why: b.dataset.help }));
  mustHold(send.off && /No permission/.test(send.why) && /sign out/i.test(send.why), `with no per-file permission, Submit is off and says to sign in again ticking its box: "${send.why}"`);
  await device.close();
}
await done(0);
