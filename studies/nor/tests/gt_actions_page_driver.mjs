// Drives the page (web/) in headless Chromium with the stand-in worker of the memory test and checks the NoR Finder's GT actions
// (req/nor/candidates/remembered): a thumbs down takes a candidate out and Ctrl+Z brings it back, a length end dragged and
// dropped is one GT action and Escape records none, an added NoR keeps its id, the checked areas are actions, none of it is
// written to the browser's per-file keys, Save Draft keeps it and Load draft brings it back with no Find Candidates (each
// candidate drawn from its box, no outline), what the five older keys held is offered once after Find Candidates, recorded as GT
// actions at the click and forgotten when a draft holds it, and Edit History's ring is drawn round the row's candidate in the study's colour.
//   node tests/gt_actions_page_driver.mjs ANSWERS IMAGE
import { fromScratch, defaultIs } from "../../../web-tests/annotating.mjs";
import { EARLY } from "../../../web-tests/early_messages.mjs";
import { fileURLToPath } from "node:url";
import fs from "node:fs";
import path from "node:path";
import os from "node:os";

import { pw, launch, mustHold } from "../../../web-tests/harness.mjs";
import { world } from "../../../web-tests/world.mjs";
import { serveSite } from "../../../web-tests/site_server.mjs";
import { storedDrafts } from "../../../web-tests/device_storage.mjs";
import { readHistory } from "../../../web/truth_actions.js";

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
// an annotator's, the study opening its image from this computer
const tagger = w.tagger("nor");
w.studies.fromThisComputer("nor");
const done = async (code) => { await browser.close(); server.close(); process.exit(code); };
const study = JSON.parse(fs.readFileSync(path.join(repo, "studies/nor/study.json"), "utf8"));

// start: Start pressed; false leaves the image just opened
async function open(dev, start = true) {
  const page = await dev.opens("nor", { until: "none" });
  await page.waitForFunction(() => !!document.querySelector("#run") && document.querySelector("#status").textContent.startsWith("Ready"));
  await loadImage(page, start);
  return page;
}
async function loadImage(page, start = true) {
  await page.setInputFiles("#file", image);
  await page.waitForFunction(() => !document.querySelector("#run").disabled);
  if (start) await fromScratch(page, "#run");
}
// drafts, keys: what the device keeps before the page opens; the tagger's Drive holding no settings of the site's yet
function newDevice({ drafts = [], keys = {} } = {}) {
  tagger.savedSettings(null);
  return w.device().signedInAs(tagger).keepsDrafts(drafts).keeps(keys).withEditHistoryShown();
}
const unfold = async (page, box) => { await page.evaluate((b) => { const e = $(b); if (e.classList.contains("folded")) e.querySelector(".sec-head h2").click(); }, box); await page.waitForFunction(() => !document.documentElement.hasAttribute("data-drawers")); };
// Find Candidates pressed: by the user where the runner is on show, and as the page itself would on a route that hides it
async function find(page) {
  await unfold(page, "#analysis-box");
  if (await page.isVisible("#run")) await page.click("#run"); else await page.evaluate(() => $("#run").click());
  await page.waitForFunction(() => st.passes && $("#busy").hidden && !document.querySelector("button.working"));
}
// the log as Edit History words it, newest first, the actions not yet saved, and what the page reads of the model
const rows = (page) => page.$$eval("#eh-list .what", (h) => h.map((x) => x.textContent.trim()));
const unsaved = (page) => page.evaluate(() => +(/\d+/.exec($("#gt-unsaved").textContent)?.[0] ?? 0));
const read = (page) => page.evaluate(() => ({ forced: [...st.forced].sort((a, b) => a[0] - b[0]), edits: [...st.edits.keys()].sort((a, b) => a - b), added: st.added.map((a) => [a.id, a.verdict]), areas: [...st.areas].sort((a, b) => a - b),
  count: shellForTests.page ? 0 : 0 }));
const keys = (page) => page.evaluate(() => Object.keys(localStorage).filter((k) => /^nor-(marks|edits|added|missing|areas)-/.test(k) || k.startsWith("gt-draft|")));
const handle = async (page, k, j) => {
  const h = page.locator(`#task-card .handle[data-k="${k}"][data-j="${j}"]`);
  await h.scrollIntoViewIfNeeded();
  const b = await h.boundingBox();
  return [b.x + b.width / 2, b.y + b.height / 2];
};
async function drag(page, [x, y], dx, dy, escape = false) {
  await page.mouse.move(x, y); await page.mouse.down();
  await page.mouse.move(x + dx, y + dy, { steps: 5 });
  if (escape) { await page.keyboard.press("Escape"); await page.mouse.move(x + dx + 10, y + dy + 10, { steps: 2 }); }
  await page.mouse.up();
}
const userActions = (log) => log.filter((a) => !["open", "run", "base"].includes(a.type)).length;
// Save Draft pressed: the device's one draft as the page stored it, and the page's own document and count of GT actions then
async function saveDraft(page) {
  const doc = await page.evaluate(() => nor.document()), name = await page.evaluate(() => st.fileName), actions = await unsaved(page);
  await page.click("#gt-save-draft");
  mustHold(await page.evaluate(() => $("#gt-unsaved").hidden), "Save Draft leaves nothing unsaved");
  return { stored: await storedDrafts(page), doc, name, actions };
}
// a page opened afresh on a device keeping that draft, the image opened, and the draft offered: as Continue local work before an
// analysis starts, and, started with an algorithm, as Load draft beside the tasks
// finder: the finder the study's list marks default on that device, where it is not the study's own
async function openWithDraft(drafts, start = false, finder = null) {
  const dev = newDevice({ drafts });
  if (finder) await defaultIs(await dev.context(), "nor", finder);
  const page = await open(dev, start);
  await page.waitForFunction((s) => (s ? !$("#gt-load-draft").hidden : $("#annotate-local").checkVisibility()), start);
  return { dev, page };
}
// Continue local work: annotation mode entered on the device's draft, with no run
const continueDraft = async (page) => { await page.click("#annotate-local"); mustHold(await page.evaluate(() => st.meta?.drafted && $("#busy").hidden && !document.documentElement.hasAttribute("data-held")), "Continue local work enters the draft"); };
const settle = (page) => page.waitForFunction(() => !document.activeViewTransition && !document.querySelector("button.working"));

try {
  let dev = newDevice();
  let page = await open(dev);
  await find(page);
  await unfold(page, "#analysis-box");
  await settle(page);
  const total = await page.evaluate(() => st.order.length);
  mustHold((await rows(page)).join() === `Algorithm ran: ${total} candidates,Image opened` && await unsaved(page) === 0,
    "Find Candidates is the log's run: Edit History says it, and no GT action is yet unsaved", await rows(page));

  // a thumbs down takes the candidate out of those that remain; Ctrl+Z brings it back
  const first = await page.evaluate(() => st.sel);
  const n = await page.evaluate((i) => nor.numOf(nor.candOf(i)), first);
  await page.click("#task-card .verdict .down");
  await settle(page);
  let s = await read(page);
  const m1 = await page.evaluate(() => nor.model());
  mustHold(s.forced.some(([i, v]) => i === first && v === "out") && m1.deleted.length === 1 && !m1.cands.some((c) => c.i === first) && (await rows(page))[0] === `Deleted #${n}` && await unsaved(page) === 1,
    `thumbs down is one GT action, "Deleted #${n}", and the candidate is no longer among those that remain`, [s, await rows(page)]);
  await page.evaluate(() => document.activeElement?.blur());
  await page.keyboard.press("Control+z");
  s = await read(page);
  mustHold(!s.forced.length && (await page.evaluate(() => nor.model().deleted.length)) === 0 && await unsaved(page) === 0, "Ctrl+Z brings the candidate back", s);
  await page.keyboard.press("Control+y");
  s = await read(page);
  mustHold(s.forced.length === 1 && await unsaved(page) === 1, "and Ctrl+Y does it again", s);
  await page.click("#gt-undo");
  await page.click('#gt-counters > [data-task="pass"]');
  await settle(page);

  // a length end dragged and let go is one GT action; Escape in the middle of it records none
  const target = await page.evaluate(() => st.sel);
  const before = await unsaved(page);
  const at = await handle(page, "length", 1);
  await drag(page, at, 0, -30, true);
  await settle(page);
  mustHold(await unsaved(page) === before && !(await page.evaluate(() => st.edits.size)) && !/^Moved/.test((await rows(page))[0]),
    "Escape in the middle of a drag records nothing", [await rows(page), await unsaved(page)]);
  await drag(page, await handle(page, "length", 1), 0, -30);
  await settle(page);
  const t = await page.evaluate((i) => nor.numOf(nor.candOf(i)), target);
  mustHold(await unsaved(page) === before + 1 && (await rows(page))[0] === `Moved the lines of #${t}` && await page.evaluate((i) => st.edits.has(i), target),
    `the drop is one GT action: "${(await rows(page))[0]}"`, [await rows(page), await unsaved(page)]);
  await page.click("#gt-undo");
  mustHold(await page.evaluate((i) => !st.edits.has(i), target) && !(await page.$("#task-card .reset-lines")), "Undo puts the finder's lines back");
  await page.click("#gt-redo");
  // an approval, then Reset measurements
  await page.click("#task-card .verdict .up");
  await settle(page);
  mustHold((await rows(page))[0] === `Approved #${t}` && await unsaved(page) === before + 2, "a thumbs up is one GT action", [await rows(page), await unsaved(page)]);
  await page.click("#task-back");
  await settle(page);
  // the action holds the lines that moved and no other: a width end moves the width alone
  await drag(page, await handle(page, "width", 1), 0, 6);
  await settle(page);
  mustHold((await rows(page))[0] === `Moved the width line of #${t}` && await unsaved(page) === before + 3, "a width end dropped is one GT action, of the width line alone", [await rows(page), await unsaved(page)]);
  await page.click("#task-card .reset-lines");
  mustHold((await rows(page))[0] === "Changed lines 2 times" && await page.evaluate((i) => !st.edits.has(i) || st.edits.get(i).approved && Object.keys(st.edits.get(i)).length === 1, target) && await unsaved(page) === before + 4, "Reset measurements is one GT action, which Edit History folds with the move before it, both of one candidate", [await rows(page), await unsaved(page)]);

  // an area checked
  const area = await page.evaluate(() => { const x = nor.walk().find((y) => y.key.startsWith("a:")); nor.goTo(x.key); return x.a; });
  await settle(page);
  await page.click("#area-ok");
  mustHold((await rows(page))[0] === `No missed NoRs in area ${area + 1}` && await page.evaluate((a) => st.areas.has(a), area) && await unsaved(page) === before + 5, "No missed NoRs here is one GT action", [await rows(page), await unsaved(page)]);

  // an added NoR has an id of its own kind, and the next is never the id of one removed
  const mid = await page.evaluate(() => { const v = $("#scroller").getBoundingClientRect(), b = $("#base").getBoundingClientRect(); return [(Math.max(v.left, b.left) + Math.min(v.right, b.right)) / 2, (Math.max(v.top, b.top) + Math.min(v.bottom, b.bottom)) / 2]; });
  const addAt = async () => { await page.mouse.click(...mid, { button: "right" }); await page.click('#point-menu [role="menuitem"]'); await settle(page); };
  await addAt();
  mustHold(await page.evaluate(() => st.added.map((a) => a.id).join()) === "u1" && /^Added a NoR at \d+, \d+$/.test((await rows(page))[0]), `a NoR is added as u1: "${(await rows(page))[0]}"`, await rows(page));
  mustHold(await unsaved(page) === before + 6, "in one GT action", await unsaved(page));
  await page.click("#task-card .verdict .down");
  await settle(page);
  mustHold(await page.evaluate(() => st.added.length) === 0 && (await rows(page))[0] === "Deleted an added NoR", "thumbing an added NoR down removes it", await rows(page));
  await page.evaluate(() => document.activeElement?.blur());
  await page.keyboard.press("Control+z");
  mustHold(await page.evaluate(() => st.added.map((a) => a.id).join()) === "u1", "and Ctrl+Z brings it back");
  await page.keyboard.press("Control+Shift+z");
  await addAt();
  mustHold(await page.evaluate(() => st.added.map((a) => a.id).join()) === "u2", "the next one added is u2: an id removed is not given again", await page.evaluate(() => st.added.map((a) => a.id)));
  await page.click("#task-card .verdict .up");
  await settle(page);
  mustHold((await keys(page)).length === 0, "none of it is kept in the browser's per-file keys, nor in a draft of the study's own", await keys(page));

  // Edit History's ring: round the candidate of the row hovered, in the study's colour
  const ringColour = await page.evaluate(() => getComputedStyle($("#view")).getPropertyValue("--gt-ring").trim());
  mustHold(ringColour === study.groundTruth.ring, `the ring's colour is the study's: ${ringColour}`);
  const rowAt = await page.evaluate((word) => { const li = [...document.querySelectorAll("#eh-list > li")].find((l) => l.textContent.includes(word)); li.scrollIntoView({ block: "nearest" }); const r = li.getBoundingClientRect(); return [r.left + 20, r.top + r.height / 2]; }, `Approved #${t}`);
  await page.mouse.move(...rowAt);
  await page.waitForFunction(() => document.querySelector('#overlay g[data-layer="ring"] *'));
  const ring = await page.evaluate(() => { const g = document.querySelector('#overlay g[data-layer="ring"]'), line = getComputedStyle(g.lastElementChild), under = getComputedStyle(g.firstElementChild);
    return { box: g.dataset.box.split(",").map(Number), stroke: line.stroke, casing: under.stroke, over: parseFloat(under.strokeWidth) - parseFloat(line.strokeWidth), solid: +under.strokeOpacity }; });
  const wanted = await page.evaluate((i) => nor.candOf(i).bb, target);
  mustHold(JSON.stringify(ring.box) === JSON.stringify(wanted) && ring.stroke === "rgb(0, 255, 150)", `hovering the row of an approval rings its candidate's box in the study's colour: ${JSON.stringify(ring)}`, { wanted });
  mustHold(ring.casing === "rgb(0, 0, 0)" && ring.over >= 3 && ring.solid >= .7, "on a dark casing wider than it, so it reads over the image's own green", ring);
  await page.mouse.move(5, 5);

  // the window yields to the selected candidate's card at the top right, which shows only outside tagging: forced on here to see it
  const clear = await page.evaluate(() => {
    const win = $("#edit-history").getBoundingClientRect(), before = win.height;
    $("#selected-box").hidden = false; $("#selected").replaceChildren(nor.card(nor.candOf(st.order[0].i), "selected"));
    return before;
  });
  await page.waitForFunction(() => getComputedStyle($("#view")).getPropertyValue("--eh-yield") !== "0px" && getComputedStyle($("#view")).getPropertyValue("--eh-yield") !== "");
  const yielded = await page.evaluate(() => { const w = $("#edit-history").getBoundingClientRect(), c = $("#selected-box").getBoundingClientRect(), v = $("#view").getBoundingClientRect(); return { winTop: w.top, boxBottom: c.bottom, winBottom: w.bottom, viewBottom: v.bottom, height: w.height }; });
  mustHold(yielded.winTop >= yielded.boxBottom && yielded.height < clear && yielded.winBottom <= yielded.viewBottom, "Edit History's top yields to the selected candidate's card at the top right", { yielded, clear });
  await page.evaluate(() => { $("#selected-box").hidden = true; $("#selected").replaceChildren(); });
  await page.waitForFunction((h) => $("#edit-history").getBoundingClientRect().height === h, clear);

  // Save Draft stores the image's draft on the device; a page opened with it there: Load draft brings it all back with no Find Candidates
  const kept = await read(page);
  let draft = await saveDraft(page);
  const [rec] = draft.stored, recActions = userActions(await readHistory(rec.log));
  mustHold(draft.stored.length === 1 && rec.study === "nor" && rec.name === draft.name && rec.sha256 === draft.doc.image.sha256 && JSON.stringify(rec.model) === JSON.stringify(draft.doc)
    && recActions === draft.actions && rec.count === draft.actions && draft.actions > 0,
    `Save Draft stores the image's draft on the device: the page's document of the work and its ${draft.actions} GT actions`, { stored: draft.stored.map((r) => [r.study, r.name, r.count]), actions: recActions });
  await dev.close();
  ({ dev, page } = await openWithDraft(draft.stored));
  mustHold((await read(page)).forced.length === 0 && await page.evaluate(() => !st.meta), "a draft is offered and not loaded unasked: no candidate is shown before it", await read(page));
  await continueDraft(page);
  const back = await read(page);
  mustHold(JSON.stringify(back) === JSON.stringify({ ...kept, count: 0 }) || JSON.stringify([back.forced, back.edits, back.added, back.areas]) === JSON.stringify([kept.forced, kept.edits, kept.added, kept.areas]),
    "Load draft brings back the votes, the lengths, the added NoRs and the checked areas", { back, kept });
  const drawn = await page.evaluate(() => ({ groups: document.querySelectorAll("#overlay g[data-layer='nor'] > g[data-i] .hit").length, outlines: [...document.querySelectorAll("#overlay g[data-layer='nor'] > g[data-i] path")].filter((p) => p.getAttribute("d")).length, find: $("#run").disabled,
    rows: [...document.querySelectorAll("#gt-tasks > li:not([data-task=edits]) .t")].map((x) => x.textContent.trim()).slice(0, 3) }));
  mustHold(drawn.groups === total && drawn.outlines === 0 && !drawn.find, "each candidate is drawn from its box, with no outline, and Find Candidates is on", drawn);
  await settle(page);
  await page.evaluate(() => $("#run").click()); // the runner is not on show on the route from a draft: pressed as the page itself would
  await page.waitForFunction(() => st.passes && $("#busy").hidden && !document.querySelector("button.working") && !st.meta.drafted);
  const again = await read(page);
  mustHold(JSON.stringify([again.forced, again.edits, again.added, again.areas]) === JSON.stringify([kept.forced, kept.edits, kept.added, kept.areas]) && await page.evaluate(() => [...document.querySelectorAll("#overlay g[data-layer='nor'] > g[data-i] path")].some((p) => p.getAttribute("d"))),
    "Find Candidates again keeps every id by place, so the votes and lengths stay, and the outlines are drawn", { again, kept });

  // a draft loaded over another finder's candidates takes the page's place whole: no vote lands on a candidate that is not its own
  page.on("dialog", (d) => d.accept());
  draft = await saveDraft(page);
  const saved = await page.evaluate(() => ({ finder: st.meta.finder, places: [...nor.model().cands, ...nor.model().deleted].map((c) => `${Math.round(c.x)},${Math.round(c.y)}`).sort() }));
  mustHold(draft.stored.length === 1 && JSON.stringify(draft.stored[0].model) === JSON.stringify(draft.doc) && draft.stored[0].model.finder === saved.finder,
    `Save Draft again replaces the device's draft with the work on ${saved.finder}'s candidates`, draft.stored.map((r) => r.model.finder));
  // a session that does nothing but approve is a change worth saving: each approval is unsaved until Save Draft (req/shell/ground-truth/final)
  const undecided = await page.evaluate(() => nor.model().cands.filter((c) => !c.approved).slice(0, 3).map((c) => c.i));
  for (const i of undecided) await page.evaluate((i) => nor.decide(i, "approve"), i);
  await settle(page);
  mustHold(undecided.length === 3 && await unsaved(page) === 3 && !(await page.isDisabled("#gt-save-draft")) && (await rows(page))[0] === "Approved 3 candidates",
    "approving three candidates and nothing else leaves three unsaved actions, and Save Draft on", { undecided, unsaved: await unsaved(page), rows: (await rows(page)).slice(0, 2) });
  for (let k = 0; k < 3; k++) await page.click("#gt-undo");
  await settle(page);
  mustHold(await unsaved(page) === 0, "undone, nothing is unsaved again", await unsaved(page));
  await dev.close();
  const other = ["tl", "rf"].find((k) => k !== saved.finder);
  ({ dev, page } = await openWithDraft(draft.stored, true, other));
  const others = await page.evaluate(() => st.order.map((c) => `${Math.round(c.cx)},${Math.round(c.cy)}`).sort());
  mustHold(other !== saved.finder && JSON.stringify(others) !== JSON.stringify(saved.places), `another finder, ${other}, finds other candidates than ${saved.finder} did`, { others: others.length, saved: saved.places.length });
  await unfold(page, "#analysis-box");
  await page.click("#gt-load-draft");
  mustHold(await page.evaluate((f) => $("#gt-load-draft").hidden && st.meta?.finder === f, saved.finder), "Load draft loads it, at the finder it was made with");
  const taken = await page.evaluate(() => ({ places: st.order.map((c) => `${Math.round(c.cx)},${Math.round(c.cy)}`).sort(), finder: st.meta.finder,
    votes: [...st.forced.keys()].every((i) => [...nor.model().cands, ...nor.model().deleted].some((c) => c.i === i && Math.round(c.x) === Math.round(st.cands[i].cx) && Math.round(c.y) === Math.round(st.cands[i].cy))) }));
  mustHold(JSON.stringify(taken.places) === JSON.stringify(saved.places) && taken.finder === saved.finder && taken.votes && JSON.stringify((await read(page)).forced) === JSON.stringify(kept.forced),
    "Load draft then shows the draft's candidates, each vote on its own, and none of the other finder's", { taken: taken.places.length, votes: taken.votes });
  await dev.close();

  // what the five older keys held: offered once after Find Candidates, as a draft, and forgotten when a draft holds it
  let dev2 = newDevice();
  page = await open(dev2);
  await find(page);
  const seen = await page.evaluate(() => ({ name: st.fileName, finder: st.meta.finder, order: st.order.slice(0, 4).map((c) => [Math.round(c.cx), Math.round(c.cy)]), line: nor.linesOf(st.order[2]) }));
  const old = {
    marks: { [seen.order[0].join()]: "in", [seen.order[1].join()]: "out" },
    edits: { [seen.order[2].join()]: { length: seen.line.length.map((p) => [p[0] + 1, p[1] + 1]) }, [seen.order[0].join()]: { approved: true } },
    added: [{ lines: { length: [[10, 10], [20, 10]], red: [[12, 10], [18, 10]], width: [[15, 8], [15, 12]] }, verdict: "in" }, { lines: { length: [[30, 30], [40, 30]], red: [[32, 30], [38, 30]], width: [[35, 28], [35, 32]] }, verdict: "out" }],
    areas: [3, 7] };
  await dev2.close();
  dev2 = newDevice({ keys: {
    [`nor-marks-v1:${seen.name}|${seen.finder}`]: JSON.stringify(old.marks), [`nor-edits-v1:${seen.name}|${seen.finder}`]: JSON.stringify(old.edits),
    [`nor-added-v1:${seen.name}`]: JSON.stringify(old.added), [`nor-areas-v1:${seen.name}`]: JSON.stringify(old.areas) } });
  page = await open(dev2, false);
  mustHold(await page.evaluate(() => $("#gt-load-legacy").hidden), "what the older keys hold is not offered before Find Candidates has run");
  await fromScratch(page, "#run");
  await unfold(page, "#analysis-box");
  await page.waitForFunction(() => !$("#gt-load-legacy").hidden);
  const offer = await page.evaluate(() => ({ text: $("#gt-load-legacy").textContent.trim(), title: $("#gt-load-legacy").title }));
  mustHold(/^Load earlier edits/.test(offer.text) && /your earlier work in this browser/.test(offer.title) && (await read(page)).forced.length === 0 && (await keys(page)).length === 4,
    "it is offered once, not loaded unasked, its keys kept", { offer, keys: await keys(page) });
  mustHold(/7 actions/.test(offer.title), "saying how many GT actions it makes", offer);
  await settle(page);
  await page.click("#gt-load-legacy");
  mustHold(await page.evaluate(() => st.areas.size === 2), "the earlier edits load, two areas");
  const got = await read(page), lm = await page.evaluate(() => nor.model()), lrows = await rows(page);
  mustHold(JSON.stringify(got.forced.map(([, v]) => v).sort()) === JSON.stringify(["in", "out"]) && got.edits.length === 2 && JSON.stringify(got.added) === JSON.stringify([["u1", "in"]]) && JSON.stringify(got.areas) === "[3,7]",
    "Load earlier edits brings the votes, the lengths, the added NoR approved (the one thumbed down is gone) and the areas", got);
  mustHold(lm.deleted.length === 1 && Math.round(lm.deleted[0].x) === seen.order[1][0] && await unsaved(page) === 7 && lrows.some((r) => /^Deleted #\d+$/.test(r)) && !lrows.some((r) => /^Ground truth/.test(r))
    && await page.evaluate(() => st.order.length === nor.model().cands.length + nor.model().deleted.length),
    "each as a GT action of the log, the old thumbs down a delete of its candidate, and no candidate out of the model", { lrows, deleted: lm.deleted.map((c) => c.id) });
  mustHold((await keys(page)).length === 4, "the old keys are kept until a draft holds them", await keys(page));
  // Find Candidates again: what was loaded stays, by id
  await find(page);
  const after = await read(page);
  mustHold(JSON.stringify(after) === JSON.stringify(got) && await page.evaluate(() => nor.model().deleted.length) === 1, "Find Candidates after it runs again and keeps every earlier vote, length, added NoR and area", { after, got });
  await page.click("#gt-undo");
  await page.click("#gt-undo");
  mustHold(JSON.stringify((await read(page)).areas) === "[3]", "and Undo takes back the last of them alone", await read(page));
  await page.click("#gt-save-draft");
  mustHold(await page.evaluate(() => $("#gt-unsaved").hidden) && (await keys(page)).every((k) => k.startsWith("gt-draft|")), "Save Draft keeps it and only then forgets the old keys", await keys(page));
  await dev2.close();

  // a /2 file read as a draft with no log is a base; Find Candidates after it keeps its votes, rejections, added NoR and lengths
  let dev3 = newDevice();
  page = await open(dev3);
  await find(page);
  const file = await page.evaluate(() => {
    const [a, b] = st.order, info = nor.imageInfo(), lab = (c, label) => ({ id: nor.numOf(c), x: c.cx, y: c.cy, label, source: "user", lines: nor.linesOf(c) });
    return { format: "norfinder-ground-truth/2", image: info, finder: st.meta.finder, finder_settings: {}, filters: { values: {}, off: [] },
      labels: [lab(a, 1), lab(b, 0), { id: 99, kind: "missing", x: 40, y: 40, label: 1, source: "user", radius_px: 12, lines: { length: [[30, 40], [50, 40]], red: [[34, 40], [46, 40]], width: [[40, 36], [40, 44]] } }],
      first: [a.i, b.i] };
  });
  // the file kept as this device's draft of the image, with no history, and loaded in a page opened afresh
  const asDraft = async (f) => {
    await dev3.close();
    ({ dev: dev3, page } = await openWithDraft([{ study: "nor", sha256: f.image.sha256, name: f.image.name, saved: new Date().toISOString(), log: [], model: f, replay: "none" }]));
    await continueDraft(page);
  };
  await asDraft(file);
  const loaded = await read(page);
  mustHold(loaded.forced.length === 2 && JSON.stringify(loaded.forced.map(([, v]) => v).sort()) === JSON.stringify(["in", "out"]) && JSON.stringify(loaded.added) === JSON.stringify([["u1", "in"]]),
    "a /2 file read as a draft brings its approval, its rejection and its added NoR", loaded);
  await find(page);
  const kept2 = await read(page), lm2 = await page.evaluate(() => nor.model());
  const places = lm2.cands.filter((c) => c.approved).concat(lm2.deleted).map((c) => `${Math.round(c.x)},${Math.round(c.y)}`);
  mustHold(JSON.stringify(kept2.forced.map(([, v]) => v).sort()) === JSON.stringify(["in", "out"]) && JSON.stringify(kept2.added) === JSON.stringify(loaded.added) && lm2.deleted.length === 1 && lm2.cands.filter((c) => c.approved).length === 1
    && JSON.stringify(places) === JSON.stringify(file.labels.slice(0, 2).map((l) => `${Math.round(l.x)},${Math.round(l.y)}`)) && !(await page.evaluate(() => $("#status").textContent)).includes("left out"),
    "Find Candidates after it keeps the votes, the rejection and the added NoR: the loaded work is carried onto the new candidates", { loaded, kept2, deleted: lm2.deleted.length });
  // a vote the file holds where the finder finds nothing has no candidate to go to: the run says so, and nothing the page
  // says after the run takes that away
  await asDraft({ ...file, labels: [...file.labels, { id: 98, x: 3, y: 3, label: 1, source: "user", lines: null }] });
  await find(page);
  const leftOut = await page.evaluate(() => $("#status").textContent);
  mustHold(/no item for 1 earlier decision or edit, which was left out/.test(leftOut), "a vote with no candidate in the run is left out, and the status line says so", leftOut);
  await dev3.close();

  // req/nor/truth/menu: in edit mode a candidate's verdicts and its area's check from the right-click menu, each the GT
  // action its card or #area-ok makes, one row of Edit History; in view mode none of them, and no edit at all
  const dev4 = newDevice();
  page = await open(dev4, false);
  await fromScratch(page, "#run", { edit: false });
  await page.waitForFunction(() => st.passes && $("#busy").hidden && window.shellForTests.page.get("analysis") === "view");
  // a finalist of the finder's whose own mark is what the pointer meets at its middle, on the screen
  const spot = () => page.evaluate(() => {
    for (const g of document.querySelectorAll("#overlay g[data-i]:not(.added)")) {
      const r = g.getBoundingClientRect(), x = r.left + r.width / 2, y = r.top + r.height / 2;
      if (r.width && document.elementFromPoint(x, y)?.closest("g[data-i]") === g && !nor.result(+g.dataset.i)) return { i: +g.dataset.i, at: [x, y] };
    }
    return null;
  });
  const menuAt = async (at) => { await page.mouse.click(...at, { button: "right" }); return page.$$eval("#point-menu:not([hidden]) .item", (b) => b.map((x) => x.textContent)); };
  let c = await spot();
  mustHold(!!c, "a finalist to right-click on the image");
  const viewItems = await menuAt(c.at);
  // nor any other edit (req/nor/candidates/add-missed): no Add a NoR Here, so the page opens no menu of its own
  mustHold(!viewItems.length && await page.evaluate(() => $("#point-menu").hidden), "in view mode a right-click on a candidate offers none of its verdicts, nor its area's check, nor Add a NoR Here: the page opens no menu", viewItems);
  await page.keyboard.press("Escape");
  await page.click("#edit-mode");
  await page.waitForFunction(() => document.documentElement.hasAttribute("data-annotating") && st.passes && $("#busy").hidden && !document.querySelector("button.working"));
  await settle(page);
  c = await spot();
  const no = await page.evaluate((i) => nor.numOf(nor.candOf(i)), c.i), n0 = await unsaved(page);
  // where the candidate is on the screen now: the walk may have framed another area since
  // read once it holds still and nothing covers it: framing the next area scrolls smoothly, which no animation reports,
  // and a panel over the image (the selected candidate's card, Edit History) may lie on it, so a covered candidate is
  // scrolled to the middle of the view, and its place is read when three frames running put it, uncovered, in one spot
  const atNow = async () => (await page.waitForFunction((i) => {
    const g = document.querySelector(`#overlay g[data-i="${i}"]`), r = g.getBoundingClientRect(), at = [Math.round(r.left + r.width / 2), Math.round(r.top + r.height / 2)];
    const w = (window.heldStill ||= { at: null, n: 0 });
    if (document.elementFromPoint(...at)?.closest("g[data-i]") !== g) {
      const sc = document.querySelector("#scroller"), v = sc.getBoundingClientRect();
      sc.scrollBy({ left: at[0] - (v.left + v.width / 2), top: at[1] - (v.top + v.height / 2), behavior: "instant" });
      w.at = null; w.n = 0; return false;
    }
    w.n = w.at && w.at.join() === at.join() ? w.n + 1 : 0; w.at = at;
    if (w.n < 3) return false;
    window.heldStill = null; return at;
  }, c.i, { polling: "raf" })).jsonValue();
  const choose = async (label) => { await page.mouse.click(...(await atNow()), { button: "right" }); await page.click(`#point-menu .item:text-is("${label}")`); await settle(page); };
  const clickedAt = await atNow();
  let items = await menuAt(clickedAt);
  // what was under the pointer, for a failure to say why
  const under = () => page.evaluate(([x, y]) => { const e = document.elementFromPoint(x, y); return e ? `${e.tagName}#${e.id}.${e.getAttribute("class") || ""} in ${e.closest("[id]")?.id}` : "nothing"; }, clickedAt);
  mustHold(items.join() === `Add a NoR Here,Approve #${no},Reject #${no},No missed NoRs here`, "in edit mode a right-click on an undecided finalist offers its verdicts and its area's check",
    items.join() === `Add a NoR Here,Approve #${no},Reject #${no},No missed NoRs here` ? items : { items, at: clickedAt, under: await under() });
  await page.keyboard.press("Escape");
  await choose(`Approve #${no}`);
  mustHold((await rows(page))[0] === `Approved #${no}` && await unsaved(page) === n0 + 1 && await page.evaluate((i) => st.forced.get(i) === "in", c.i), "Approve is the card's thumbs up: one GT action", [await rows(page), await unsaved(page)]);
  items = await menuAt(await atNow());
  mustHold(items.includes(`Reject #${no}`) && items.includes(`Undecide #${no}`) && !items.includes(`Approve #${no}`), "an approved one offers Reject and Undecide", items);
  await page.keyboard.press("Escape");
  await choose(`Undecide #${no}`);
  mustHold((await rows(page))[0] === `Took back the verdict on #${no}` && await unsaved(page) === n0 + 2 && await page.evaluate((i) => !st.forced.has(i), c.i), "Undecide takes the verdict back: one GT action", [await rows(page), await unsaved(page)]);
  await choose(`Reject #${no}`);
  mustHold((await rows(page))[0] === `Deleted #${no}` && await unsaved(page) === n0 + 3 && await page.evaluate((i) => st.forced.get(i) === "out", c.i), "Reject is the card's thumbs down: one GT action", [await rows(page), await unsaved(page)]);
  await choose("No missed NoRs here");
  const checked = /^No missed NoRs in area (\d+)$/.exec((await rows(page))[0]);
  mustHold(!!checked && await unsaved(page) === n0 + 4 && await page.evaluate((a) => st.areas.has(a), +checked?.[1] - 1), "No missed NoRs here checks the area right-clicked, the action #area-ok makes", [await rows(page), await unsaved(page)]);
  items = await menuAt(await atNow());
  mustHold(!items.includes("No missed NoRs here"), "an area checked is offered no check again", items);
  await page.keyboard.press("Escape");
  // an analysis file of this computer, its NoRs ringed read-only, then Enter Edit Mode in place (req/shell/analysis/modes):
  // the rings let go, the file's model the session's, the study's panel the same node, Python and the view transitions
  // asked nothing
  const fileDoc = await page.evaluate(() => { nor.decide(st.order.find((c) => !st.forced.has(c.i)).i, "approve"); return nor.document(); });
  await dev4.close();
  const filePath = path.join(fs.mkdtempSync(path.join(os.tmpdir(), "nor-analysis-")), "mine_analysis.json");
  fs.writeFileSync(filePath, JSON.stringify(fileDoc));
  const dev5 = newDevice();
  await (await dev5.context()).addInitScript(() => {
    const W = window.Worker; window.pySent = []; window.transitions = 0;
    window.Worker = class extends W { postMessage(m, t) { window.pySent.push(m?.type); return super.postMessage(m, t); } };
    const start = Document.prototype.startViewTransition;
    if (start) Document.prototype.startViewTransition = function (change) { window.transitions++; return start.call(this, change); };
  });
  page = await open(dev5, false);
  await page.setInputFiles("#annotate-file-input", filePath);
  await page.waitForFunction(() => window.shellForTests.page.get("analysis") === "view");
  const ringed = await page.$$eval("#overlay .truth-marks circle", (c) => c.length);
  mustHold(ringed === fileDoc.candidates.filter((c) => c.approved).length + fileDoc.added.filter((a) => a.approved).length && ringed > 0, "the file's NoRs are ringed read-only", ringed);
  await page.evaluate(() => { window.sentBefore = pySent.length; window.panelBefore = $("#summary"); });
  await page.click("#edit-mode");
  await page.waitForFunction(() => document.documentElement.hasAttribute("data-annotating") && $("#busy").hidden && !!nor.model());
  await settle(page);
  const entered = await page.evaluate(() => ({ rings: document.querySelectorAll("#overlay .truth-marks").length, same: $("#summary") === window.panelBefore,
    sent: pySent.slice(window.sentBefore), transitions, approved: nor.model().cands.filter((c) => c.approved).length }));
  mustHold(!entered.rings && entered.same && !entered.sent.length && !entered.transitions && entered.approved === fileDoc.candidates.filter((c) => c.approved).length,
    "Enter Edit Mode on it is in place: the read-only rings gone, the file's verdicts in the session, the study's panel the same, nothing asked of Python, no view transition", entered);
  await dev5.close();
  await done(0);
} catch (e) { console.error(e); await done(1); }
