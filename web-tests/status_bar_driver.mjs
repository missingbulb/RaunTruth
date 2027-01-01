// Drives the page (web/) in headless Chromium on TestStudy, with a stand-in worker answering from
// ANSWERS (tests/test_study_runs.py), and checks the status bar: no stage in it, the study's stage a bordered label
// on its row in the switcher, whose popup lists the stages; no breadcrumbs of the steps, the button of the step to do now shining and
// nothing else; a new image starting over; a Review study with no Save step;
// the second view's switch reading Tasks with what is left while the study makes ground truth, Items otherwise;
// a Public study with no Save step; switching study in place bringing its own stage and steps; the disk, memory, network and CPU as grey icons and
// numbers, each opening its own tab of one dialog, each rolling its changed characters to a new value, the CPU and
// the network flashing on a sharp rise and rolling nothing when reduced motion is asked for; a separator between every two items; no question-mark pointer; the four folded into one icon at first, unfolded by hovering it but not by going offline,
// a network over 250 KB/s for 5 s or a tab over 1 GB, at once with animations off, folding back 5 to 10 s after, or set always open or hidden.
// Optional SHOTS: a directory for screenshots. Exits 1 on a failed check, 2 when it cannot run.
//   node web-tests/status_bar_driver.mjs ANSWERS IMAGE.png STUDIES [SHOTS]
// How it works: an init script watches the four numbers with MutationObservers (rolled, flashed), Playwright's clock is
// installed to move past the page's timers, the stand-in worker reports memory and work as it goes, and the page's heap,
// storage and work are set in the page to make the bar's numbers move; the rest arranges, acts and reads through the world.
import { fromScratch, expecting, NETWORK_GONE, mustHold, orMissed, idle, world, stillAt as atRest, hasten, look } from "./world.mjs";
import { EARLY } from "./early_messages.mjs";
import { fileURLToPath } from "node:url";
import fs from "node:fs";
import path from "node:path";

import { pw, launch } from "./harness.mjs";
import { serveSite } from "./site_server.mjs";
import { STEP, NETWORK } from "./deadlines.mjs";
import { studyDir } from "./repo_file.mjs";


const [answers, image, studies, shots] = process.argv.slice(2);
const repo = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const MB = 2 ** 20;
const BIG = 6 * MB; // a download fast enough to flash the network

// TestStudy's answers, each saying how much memory Python holds and how long it has worked as the real worker
// does; memory: what Python holds in use after a collection. A count takes `working` ms, said as Python's working time
// once it is done, so the CPU rises in one step, and grows Python's memory by 10 MB; the stand-in itself only waits, its
// messages answered in turn. Where the CPU's flash is checked it works
// FLASHED ms, longer than the page's reading looks back and a second more, so the reading before the rise holds none of
// what the page did to start the count: on a slow machine that is long tasks enough to make the rise not a sharp one.
const WORK = 1500, FLASHED = 4000;
let working = WORK;
const standIn = (ms) => `
const A = await (await fetch("answers.json")).json();
const bytes = (b64) => Uint8Array.from(atob(b64), (c) => c.charCodeAt(0));
let ms = 0, heap = ${60 * MB};
const mem = () => ({ heap, files: ${20 * MB}, busy: { ms, since: null } });
const work = async (n) => { postMessage({ type: "progress", text: "Counting…", ...mem() }); await new Promise((ok) => setTimeout(ok, n)); ms += n; heap += ${10 * MB}; }; // waits on purpose (no event): the time Python takes to count
const first = new URL(location.href).searchParams.get("study");
if (A.ready[first]) postMessage({ type: "ready", info: A.ready[first], ...mem() });
let answered = Promise.resolve();
onmessage = ({ data: m }) => { answered = answered.then(async () => {
  if (m.type === "study") postMessage({ type: "ready", info: A.ready[m.id], ...mem() });
  else if (m.type === "open") { const images = bytes(A.images); postMessage({ type: "opened", meta: A.opened, images, ...mem() }, [images.buffer]); }
  else if (m.type === "call") { await work(${ms}); const b = bytes(A.mask); postMessage({ type: "result", action: m.action, meta: A.count, bytes: b, echo: m.echo, ...mem() }, [b.buffer]); }
}); };`;
let stage = null; // TestStudy's stage as served; null: as committed
const bytes = (n) => ({ type: "application/octet-stream", headers: { "cache-control": "no-store" }, body: Buffer.alloc(n) });
const { origin, server } = await serveSite({
  "/web/worker.js": () => EARLY + standIn(working),
  "/some/": (q, u) => bytes(Number(u.slice(6)) * 1024),
  "/big": () => bytes(BIG),
  "/web/vendor/wheels.json": "[]",
  "/web/answers.json": { file: answers },
});

const browser = await launch(pw), w = world(browser, origin);
w.studies.fromThisComputer("teststudy");
// TestStudy at the stage the test sets, and listed, as the build lists no teststudy, so its row in the switcher carries it;
// the other studies with a root listed in Develop, as their settings files say
w.studies.edit("teststudy", (m) => (stage ? { ...m, stage } : m));
w.studies.editList(() => {
  const teststudy = JSON.parse(fs.readFileSync(path.join(studyDir(repo, "teststudy"), "study.json")));
  return [...JSON.parse(fs.readFileSync(studies)).map((m) => (m.root ? { ...m, stage: "Develop" } : m)), { id: "teststudy", title: teststudy.title, stage: stage || "Develop" }];
});
const done = async (code) => { await browser.close(); server.close(); process.exit(code); };
const shot = async (page, name) => { if (shots) await page.locator("#statusbar").screenshot({ path: path.join(shots, name + ".png") }); };

// mode: the resources block's setting the visit starts with, unless the page has kept another; none: the page's own
// each two neighbouring items on show: [left, right, has a bar between, should have one]. The resources block counts
// as the items within it, the four only while unfolded and the icon only while it shows; none goes between the four.
const bars = (page) => look(page, () => {
  const clip = document.querySelector("#sb-res-items").getBoundingClientRect().width;
  const four = (e) => e.matches("#sb-res-items > *");
  const shown = [...document.querySelectorAll("#statusbar > *")].flatMap((e) => (e.id === "sb-res" ? [...e.querySelectorAll("#sb-res-items > *, #sb-res-icon")] : [e]))
    .filter((e) => e.getBoundingClientRect().width >= 1 && !e.matches(".grow, #whats-new") && (clip > 0 || !four(e)));
  return shown.slice(1).map((b, k) => { const a = shown[k];
    return [a.id, b.id, getComputedStyle(a).borderRightWidth === "1px" || getComputedStyle(b).borderLeftWidth === "1px", !(four(a) && (four(b) || b.id === "sb-res-icon")) && a.id !== "sb-log"]; });
});

// clock: the page's clock made one the test can move past a wait on the page's own timers; it runs as the real one does;
// seed: browser keys kept before the page opens
async function open(study, mode, clock, seed = {}) {
  const device = w.device().with({ acceptDownloads: true }).signedInAs(w.tagger()).keepsStudyDirectory().listsStudies("teststudy", ...w.studiesOnDrive())
    .keeps({ ...(mode ? { "rauntruth-resources": JSON.stringify(mode) } : {}), ...seed });
  const ctx = await device.context();
  if (clock) await ctx.clock.install();
  // what each of the four numbers did: rolled (each changed character wrapped to roll, the rolled ones' animations
  // as computed), and flashed
  await ctx.addInitScript(() => {
    window.seen = {};
    addEventListener("DOMContentLoaded", () => {
      for (const id of ["sb-disk", "sb-memory", "sb-net", "sb-cpu"]) {
        const e = document.getElementById(id), s = (window.seen[id] = { rolled: 0, anim: [], spiked: false });
        new MutationObserver(() => {
          const r = e.querySelectorAll(".v .roll > span");
          if (r.length) { s.rolled++; s.anim.push(getComputedStyle(r[0]).animationName); s.text = e.querySelector(".v").textContent; }
          if (e.classList.contains("spike")) s.spiked = true;
        }).observe(e, { subtree: true, childList: true, attributes: true, attributeFilter: ["class"] });
      }
    });
  });
  return { ctx, page: await device.opens(study || undefined) };
}
// the one button that shines, that of the step to do now, or none once every step is done (req/shell/steps)
const shining = (page) => look(page, () => [...document.querySelectorAll(".shine")].map((e) => "#" + e.id).sort());
const shines = async (page, want) => {
  const now = await shining(page);
  await mustHold(now.join() === want.join(), `shining: ${want.join() || "nothing"}`, now);
  await mustHold(!(await page.$("#sb-steps, #statusbar .crumb")), "and the status bar holds no breadcrumbs");
};
// the stage: not in the status bar, but a bordered label on the open study's row in the switcher
// the name a person reads of each stage, the study file keeping the key (the owner, 2026-12-09)
const SHOWN = { Setup: "Initialize", Develop: "Tag & Optimize", Analyze: "Finalize & Analyze", Review: "Submitted", Public: "Published" };
const stageIs = async (page, stage) => {
  const s = await look(page, () => {
    const id = document.querySelector("#study-list a[aria-current=page]")?.dataset.id;
    const t = document.querySelector(`#study-list a[data-id="${id}"] .stage-tag`);
    return { bar: !!document.querySelector("#statusbar #sb-stage, #statusbar svg .housing"), label: t?.textContent || null, key: t?.dataset.stage || null, page: document.documentElement.dataset.stage ?? null };
  });
  await mustHold(!s.bar && s.label === (SHOWN[stage] ?? null) && (s.key || null) === stage && s.page === stage, stage ? `the stage, ${stage}, is the open study's label in the switcher, and not in the status bar` : "a study with no stage shows none, in the switcher or the status bar", s);
};
// a study of the person's list other than the test study and the Image Viewer: each is in Develop, loading from the store
const anotherStudy = (page) => look(page, () => [...document.querySelectorAll("#study-list a[data-id]")].map((a) => a.dataset.id)
  .find((id) => id !== "teststudy" && id !== "viewer"));
// hovering a study's stage label in the switcher lists the stages, that study's own highlighted
const hoverStage = async (page, id) => {
  if (!(await look(page, () => document.querySelector("#study-menu").open))) await page.click("#study-menu summary");
  await page.hover(`#study-list a[data-id="${id}"] .stage-tag`);
  await page.waitForFunction(() => document.querySelector("#stage-pop").matches(":popover-open"));
  return look(page, () => [...document.querySelectorAll("#stage-list li")].map((li) => ({
    name: li.querySelector(".name").textContent, now: li.classList.contains("now"), crossed: getComputedStyle(li.querySelector(".name")).textDecorationLine,
  })));
};
// the one dialog, open on a tab
const tabIs = async (page, tab) => {
  await mustHold(await look(page, (t) => document.querySelector("#usage-dlg").open && document.querySelector(`#usage-dlg [role=tab][data-tab=${t}]`).getAttribute("aria-selected") === "true"
    && !document.querySelector(`#usage-dlg [role=tabpanel][data-tab=${t}]`).hidden, tab), `the dialog is open on its ${tab} tab`);
  const title = await look(page, () => { const d = document.querySelector("#usage-dlg"), h = document.getElementById(d.getAttribute("aria-labelledby")); return h && d.contains(h) && h.textContent; });
  await mustHold(title === "Resources and Offline", `the dialog is open on ${tab}, titled Resources and Offline`, title);
};
const loadImage = async (page) => { await page.setInputFiles("#file", image); await page.waitForFunction(() => !!window.shellForTests?.page.get("image") && document.querySelector("#busy").hidden && document.querySelector("#run")?.disabled === false); };
// Start, and Run in its dialog: the study's Count runs
const count = async (page) => { await fromScratch(page, "#run"); await page.waitForFunction(() => /pixels/.test(document.querySelector("#fx-result").textContent)); };

// ---- a Develop study: Load image, its Count, Save; the resources block always open, as it was before it could fold ----
{
  working = FLASHED;
  const { ctx, page } = await open("teststudy", "open");
  await stageIs(page, "Develop");
  // hovering the stage lists the stages, its own highlighted and the ones before it crossed out
  const stages = await hoverStage(page, "teststudy");
  await mustHold(stages.map((x) => x.name).join() === Object.values(SHOWN).join() && stages[1].now && stages.filter((x) => x.now).length === 1,
    "the stage's popup lists Setup, Develop, Analyze, Review and Public, Develop highlighted", stages);
  await mustHold(stages[0].crossed === "line-through" && stages.slice(1).every((x) => x.crossed === "none"), "the stage before it is crossed out", stages);
  await mustHold(/next|move on/i.test(await page.textContent("#stage-pop")), "and says what moves the study on", await page.textContent("#stage-pop"));
  const beside = await look(page, () => document.querySelector("#stage-pop").getBoundingClientRect().left - document.querySelector("#study-menu .pop").getBoundingClientRect().right);
  await mustHold(beside >= 0, "and opens beside the switcher, not over it", beside);
  if (shots) await page.screenshot({ path: path.join(shots, "0-stages.png") });
  await page.mouse.move(1300, 100);
  await page.waitForFunction(() => !document.querySelector("#stage-pop").matches(":popover-open"));
  await page.keyboard.press("Escape");
  await look(page, () => { document.querySelector("#study-menu").open = false; });
  await shines(page, ["#load-main"]);
  await shot(page, "1-start");
  // req/shell/waiting/visible: the waiting overlay's big spinner shows while Python loads or works, and gives way
  // to the sweeping light over an image (scan) or to the image painting in (peek)
  const looks = await look(page, () => {
    const b = document.querySelector("#busy"), s = b.querySelector(".spin.big"), was = b.hidden, seen = {};
    b.hidden = false;
    for (const look of ["", "scan", "peek"]) {
      b.classList.remove("scan", "peek"); if (look) b.classList.add(look);
      seen[look || "plain"] = { spinner: getComputedStyle(s).display !== "none" && getComputedStyle(s).visibility === "visible", light: getComputedStyle(b.querySelector("#scan-light")).display !== "none" };
    }
    b.classList.remove("scan", "peek"); b.hidden = was;
    return seen;
  });
  await mustHold(looks.plain.spinner && !looks.plain.light, "waiting shows the big spinner", looks.plain);
  await mustHold(!looks.scan.spinner && looks.scan.light, "work over an image shows the sweeping light, not the spinner", looks.scan);
  await mustHold(!looks.peek.spinner && !looks.peek.light, "an image painting in shows neither", looks.peek);
  // a held button keeps its own small spinner wherever it sits
  const held = await look(page, () => {
    const t = document.createElement("button"); t.className = "working"; t.disabled = true; t.textContent = "x"; document.body.append(t);
    const a = getComputedStyle(t, "::after").animationName; t.remove(); return a;
  });
  await mustHold(held === "spin", "a working button turns a small spinner after its label", held);
  // the right side: from the edge, version, CPU, network, memory, disk; each but the version a grey icon and its number
  const ITEMS = ["#sb-disk", "#sb-memory", "#sb-net", "#sb-cpu", "#sb-version"];
  await page.waitForFunction(() => /\d/.test(document.querySelector("#sb-disk").textContent));
  // an icon the page is flashing for a sharp rise has its own colour until the flash ends; the check is of the icons at
  // rest, read in a frame where none flashes: the page's numbers go on ticking, and a tick may start a flash again
  for (const id of ITEMS.slice(0, 4)) await hasten(page, id, "spike");
  const right = await (await page.waitForFunction((ids) => {
    if (ids.slice(0, 4).some((id) => document.querySelector(id).classList.contains("spike"))) return false;
    return ids.map((id) => {
      const e = document.querySelector(id), cs = getComputedStyle(e), svg = e.querySelector("svg");
      const grey = svg && getComputedStyle(svg).color.match(/\d+/g).slice(0, 3).map(Number);
      return { id, right: e.getBoundingClientRect().right, box: cs.borderTopWidth + " " + cs.backgroundColor, text: e.textContent, grey: grey && Math.max(...grey) - Math.min(...grey) };
    });
  }, ITEMS, { polling: "raf" })).jsonValue();
  await mustHold(right.every((e, k) => k === 0 || right[k - 1].right < e.right) && right[4].right > 1300, "disk, memory, network, CPU and version sit at the right, version at the edge", right);
  await mustHold(right.every((e) => e.box === "0px rgba(0, 0, 0, 0)"), "none has a box", right);
  await mustHold(right.slice(0, 4).every((e) => e.grey !== null && e.grey <= 12), "the four before the version each have a grey icon", right);
  await mustHold(/^\d+(\.\d)? (KB|MB|GB)$/.test(right[0].text), 'the disk reads "1.4 MB", with no word', right[0].text);
  await mustHold(/^\d+ MB$/.test(right[1].text), 'the memory reads "253 MB", with no word', right[1].text);
  await mustHold(/^\d+(\.\d)? (KB|MB|GB)\/s$/.test(right[2].text), 'the network reads "1.2 MB/s"', right[2].text);
  await mustHold(/^\d+%$/.test(right[3].text), 'the CPU reads "12%"', right[3].text);
  const left = await look(page, () => ["#sb-log", "#sb-now"].map((s) => document.querySelector(s).getBoundingClientRect().left));
  await mustHold(left[0] < 40 && left[1] > left[0], "the log's button, then what the page is doing, from the left", left);
  // a mild bar between every two items on show, but the four resources
  const seps = await bars(page);
  await mustHold(seps.length >= 5 && seps.every((x) => x[2] === x[3]), "a vertical bar between every two items on show, none between the four resources, nor the log's button and the message", seps);
  // an item that can be clicked reads as a button under the pointer
  const edge = (sel) => look(page, (s) => getComputedStyle(document.querySelector(s), "::after").borderTopColor, sel);
  const plain = await edge("#sb-version");
  await page.hover("#sb-version");
  await page.waitForFunction((was) => { const c = getComputedStyle(document.querySelector("#sb-version"), "::after"); return c.borderTopColor !== was && !document.querySelector("#sb-version").getAnimations({ subtree: true }).length; }, plain);
  await shot(page, "1-hovered");
  const hovered = await edge("#sb-version"), fade = await look(page, () => getComputedStyle(document.querySelector("#sb-version"), "::after").transitionDuration);
  await mustHold(/, 0\)$/.test(plain) && !/, 0\)$/.test(hovered) && parseFloat(fade) > 0 && parseFloat(fade) <= 0.2, "hovering a clickable item fades a button's border in around it, quickly", { plain, hovered, fade });
  await mustHold(await look(page, () => getComputedStyle(document.querySelector("#sb-now"), "::after").content === "none"), "what cannot be clicked gets no border");
  await page.mouse.move(700, 300);
  const pointers = await look(page, () => [...document.querySelectorAll("#statusbar, #statusbar *")].map((e) => getComputedStyle(e).cursor).filter((c) => c === "help"));
  await mustHold(!pointers.length, "nothing in the status bar shows a question-mark pointer", pointers);

  await loadImage(page);
  await shines(page, ["#annotate-scratch"]);
  // the page's own long task just before the count, as a slow machine gives loading the image, does not hide Python's rise:
  // once the CPU shows it (where the browser reports long tasks) and its own flash is over, the count's flash is a new one
  await look(page, () => new Promise((ok) => {
    const task = new MessageChannel();
    task.port1.onmessage = () => { const t = performance.now(); while (performance.now() - t < 1000); ok(); };
    task.port2.postMessage(null);
  }));
  await page.waitForFunction(() => !PerformanceObserver.supportedEntryTypes?.includes("longtask") || parseInt(document.querySelector("#sb-cpu").textContent) >= 30);
  await hasten(page, "#sb-cpu", "spike");
  await page.waitForFunction(() => !document.querySelector("#sb-cpu").classList.contains("spike"));
  await look(page, () => { window.seen["sb-cpu"].spiked = false; });
  await count(page);
  // Python worked through the last two seconds
  await orMissed(page.waitForFunction(() => parseInt(document.querySelector("#sb-cpu").textContent) >= 30, null, { timeout: STEP }));
  await mustHold(parseInt(await page.textContent("#sb-cpu")) >= 30, "the CPU shows Python at work", await page.textContent("#sb-cpu"));
  await orMissed(page.waitForFunction(() => window.seen["sb-cpu"].spiked, null, { timeout: STEP }));
  const cpuSeen = await look(page, () => ({ ...window.seen["sb-cpu"], color: getComputedStyle(document.querySelector("#sb-cpu svg")).color,
    warn: getComputedStyle(document.documentElement).getPropertyValue("--warn") }));
  await mustHold(cpuSeen.spiked, "the CPU's sharp rise flashes it", cpuSeen);
  await mustHold(cpuSeen.rolled > 0 && cpuSeen.anim.every((a) => a === "roll") && /^\d+%$/.test(cpuSeen.text), "the CPU rolls its changed digits, reading its number all the while", cpuSeen);
  await hasten(page, "#sb-cpu", "spike");
  await orMissed(page.waitForFunction(() => !document.querySelector("#sb-cpu").classList.contains("spike"), null, { timeout: STEP }));
  await mustHold(!(await look(page, () => document.querySelector("#sb-cpu").classList.contains("spike"))), "and the flash fades after a few seconds");
  await shines(page, ["#gt-submit"]);
  // the tasks in the shell's list (req/shell/ground-truth/tasks): a row each, a bar part each, Submit last
  const list = async () => look(page, () => {
    const rows = [...document.querySelectorAll("#gt-tasks > li:not([data-task=edits])")], part = document.querySelector('#gt-bar > span[data-task="check"]'), s = document.querySelector("#gt-submit");
    return { rows: rows.map((li) => (li.querySelector(".t") || li.querySelector("#gt-submit")).textContent.trim()), last: rows.at(-1).contains(s),
      open: rows[0].classList.contains("now"), done: rows[0].classList.contains("done"), tick: getComputedStyle(rows[0].querySelector(".tick")).display !== "none",
      body: !!document.querySelector("#fx-done").offsetParent && rows[0].querySelector(".task-body").contains(document.querySelector("#fx-done")),
      filled: +part.style.getPropertyValue("--done"), submit: !s.disabled, state: s.dataset.state || "" };
  });
  const l0 = await list();
  await mustHold(l0.rows[0] === "0/1 Count checked" && l0.rows.at(-1) === "Update Common Model" && l0.last && l0.submit && l0.state === "todo",
    "the study's first task is a row, 0 of 1 done, and Upload, on, is the last", l0);
  await mustHold(l0.open, "annotating, the study's task is open (req/shell/ground-truth/tagging)", l0);
  const lt = await list();
  await mustHold(lt.open && lt.body && !lt.done && !lt.tick && lt.filled === 0, "the open task holds what the study puts under it, its bar part empty", lt);
  await page.check("#fx-done");
  const l1 = await list();
  await mustHold(l1.rows[0] === "1/1 Count checked" && l1.done && l1.tick && !l1.open && l1.filled === 1 && l1.state === "done",
    "a done task counts, gets its check, fills its bar part, and Submit says the ground truth is done", l1);
  // done, the task stays as one ticked line, its tools folded away, and the tick takes it back (owner, 2026-11-26)
  await atRest(page, '#gt-tasks > li[data-task="check"] .task-body');
  const line = await look(page, () => {
    const li = document.querySelector('#gt-tasks > li[data-task="check"]'), tick = li.querySelector(".tick");
    return { shown: li.checkVisibility(), tools: document.querySelector("#fx-marks-tools").checkVisibility() || document.querySelector("#fx-done").checkVisibility(),
      ticked: tick.getAttribute("role") === "checkbox" && tick.getAttribute("aria-checked") === "true" && tick.checkVisibility(), words: li.querySelector(".t").textContent.trim() };
  });
  await mustHold(line.shown && !line.tools && line.ticked && line.words === "1/1 Count checked", "a done task stays as one ticked line, its tools folded away", line);
  await page.click('#gt-tasks > li[data-task="check"] .tick');
  await mustHold(await look(page, () => !window.teststudy.model().checked), "the tick unticks the study's own check");
  const back = await list();
  await mustHold(back.open && !back.done && back.body && await look(page, () => !document.querySelector("#fx-done").checked && document.querySelector("#fx-done").checkVisibility()),
    "its tick pressed, the task is open again and not done, the study's own check unticked", back);
  await page.check("#fx-done");
  await mustHold(await look(page, () => window.teststudy.model().checked), "the study's own check ticked");
  await shot(page, "2-submit");
  await page.click("#gt-submit");
  await mustHold(await look(page, () => document.querySelector("#gt-dlg").open), "Upload opens its dialog");
  await page.click("#gt-close");
  const download = page.waitForEvent("download");
  await page.click("#analysis-dl");
  await download;
  await shines(page, []);
  await shot(page, "3-done");
  // the image opened again starts over, asking nothing: the draft that kept itself leads, as Resume work (req/shell/ground-truth/save-draft)
  await loadImage(page);
  await shines(page, ["#annotate-local"]);

  // the memory opens its tab of the one dialog, with no Run GC and no essay on Python's memory
  await page.click("#sb-memory");
  await tabIs(page, "memory");
  const rows = await look(page, () => [...document.querySelectorAll("#ram-list .entry .name")].map((n) => n.textContent));
  await mustHold(["Python", "Python's files", "The image"].every((n) => rows.includes(n)), "the Memory tab lists what holds it", rows);
  await mustHold(!/reserved for its next use/.test(await page.textContent("#usage-dlg")), "with no explanation of Python's memory");
  const gc = await look(page, () => [...document.querySelectorAll("#usage-dlg button")].filter((x) => /GC|garbage/i.test(x.textContent)).length);
  await mustHold(gc === 0, "and no Run GC button", gc);
  if (shots) await page.screenshot({ path: path.join(shots, "4-memory.png") });
  // the tabs look alike: the total, then rows of a name, what it is and a size, in the same type
  const tabLook = (tab) => look(page, (t) => {
    const p = document.querySelector(`#usage-dlg [role=tabpanel][data-tab=${t}]`), cs = (x) => x && getComputedStyle(x);
    return { total: !!p.querySelector(".total")?.textContent, name: cs(p.querySelector(".entry .name")).fontSize, size: cs(p.querySelector(".entry .size")).fontSize + " " + cs(p.querySelector(".entry .size")).color,
      what: cs(p.querySelector(".entry .what"))?.fontSize };
  }, tab);
  const memLook = await tabLook("memory");
  // switching tabs leaves the dialog as it is: each tab, as it shows, the same box
  const boxes = [];
  await atRest(page, "#usage-dlg");
  for (const t of ["storage", "network", "cpu", "memory"]) {
    await page.click(`#usage-dlg [role=tab][data-tab=${t}]`);
    for (let k = 0; k < 3; k++) { boxes.push(await look(page, () => { const r = document.querySelector("#usage-dlg").getBoundingClientRect(); return [r.left, r.top, r.width, r.height].map(Math.round).join(); })); await page.waitForTimeout(150); } // waits on purpose (no event): samples the box over the tab's first redraws
  }
  await mustHold(new Set(boxes).size === 1, "switching tabs leaves the dialog the same size and place", [...new Set(boxes)]);
  // the network tab, by its tab: the page's files, Python and Google Drive, adding up to the status bar's
  await page.click("#usage-dlg [role=tab][data-tab=network]");
  await tabIs(page, "network");
  const net = await look(page, () => [...document.querySelectorAll("#net-list .entry .name")].map((n) => n.textContent));
  await mustHold(["The page", "Python", "Google Drive"].every((n) => net.includes(n)), "the Network tab splits what was downloaded", net);
  const netTotal = await page.textContent("#net-total");
  await mustHold(/downloading \d+(\.\d)? (KB|MB|GB)\/s/.test(netTotal) && /downloaded \d+(\.\d)? (KB|MB|GB) since/.test(netTotal), "it gives the speed and the total", netTotal);
  if (shots) await page.screenshot({ path: path.join(shots, "5-network.png") });
  const netLook = await tabLook("network");
  await page.click("#usage-dlg [role=tab][data-tab=cpu]");
  await tabIs(page, "cpu");
  const cpu = await look(page, () => [...document.querySelectorAll("#cpu-list .entry .name")].map((n) => n.textContent));
  await mustHold(["The page", "Python"].every((n) => cpu.includes(n)), "the CPU tab splits the page's thread from Python's", cpu);
  if (shots) await page.screenshot({ path: path.join(shots, "6-cpu.png") });
  const cpuLook = await tabLook("cpu");
  await page.keyboard.press("Escape");

  // the disk opens the Storage tab, whose total it shows, counting what was kept since
  // code no study uses, which the Shared section lists as one record
  await look(page, async () => (await caches.open("third-party-v1")).put(new URL("vendor/acme-0-py3-none-any.whl", location.href).href, new Response(new Uint8Array(300000))));
  await page.click("#sb-disk");
  await tabIs(page, "storage");
  await page.waitForFunction(() => $("#storage-bar .seg"));
  const total = (await page.textContent("#storage-total")).trim();
  await mustHold((await page.textContent("#sb-disk")) === total, "the disk is the Storage tab's total", [total, await page.textContent("#sb-disk")]);
  for (const g of await page.$$("#storage-list .group > summary")) await g.click();
  if (shots) await page.screenshot({ path: path.join(shots, "7-storage.png") });
  const storeLook = await tabLook("storage");
  await page.keyboard.press("Escape");
  // a fast download flashes the network; every one of the four has rolled to a new value by now
  await look(page, (u) => fetch(u, { cache: "no-store" }).then((r) => r.arrayBuffer()), origin + "/big");
  await orMissed(page.waitForFunction(() => window.seen["sb-net"].spiked, null, { timeout: STEP }));
  const all = await look(page, () => window.seen);
  await mustHold(all["sb-net"].spiked, "a fast download flashes the network", all["sb-net"]);
  await mustHold(Object.values(all).every((x) => x.rolled > 0 && x.anim.every((a) => a === "roll")), "the disk, memory, network and CPU each rolled to a new value", all);
  // with reduced motion asked for, a new value changes without rolling
  await page.emulateMedia({ reducedMotion: "reduce" });
  // counted once reduced motion is on: the bar rolls its values every second, so one may have rolled since `all`
  const before = await look(page, () => window.seen["sb-net"].rolled);
  await look(page, (u) => fetch(u, { cache: "no-store" }).then((r) => r.arrayBuffer()), origin + "/big");
  await orMissed(page.waitForFunction((n) => window.seen["sb-net"].rolled > n, before, { timeout: STEP }));
  const calm = await look(page, () => window.seen["sb-net"]);
  await mustHold(calm.rolled > before && calm.anim.slice(-1)[0] === "none", "with reduced motion asked for, it changes without rolling", calm);
  await page.emulateMedia({ reducedMotion: "no-preference" });
  // the CPU tab's Animations checkbox, checked at first, turns every animation off but the spinners'
  await page.click("#sb-cpu"); await tabIs(page, "cpu");
  await mustHold(await page.isChecked("#motion"), "the CPU tab's Animations checkbox is checked at first");
  // each of the tab's two checkboxes explained in a line of its own under it
  const explained = await look(page, () => ["#motion", "#unload-python"].map((sel) => {
    const box = document.querySelector(sel), hint = box.closest("[role=tabpanel] > *").querySelector(".hint");
    return { sel, text: hint?.textContent.trim() ?? "", below: !!hint && hint.getBoundingClientRect().top >= box.getBoundingClientRect().bottom };
  }));
  await mustHold(explained.every((e) => e.text && e.below), "Animations and Unload Python after each run each carry an explanation under the checkbox", explained);
  await page.uncheck("#motion"); await page.keyboard.press("Escape");
  await mustHold(await look(page, () => JSON.parse(localStorage.getItem("rauntruth-motion"))) === false, "unchecked, it is kept for the next visit");
  const still = await look(page, () => {
    const cs = (sel, pseudo) => getComputedStyle(document.querySelector(sel), pseudo);
    const b = document.createElement("button"); b.className = "shine"; document.body.append(b);
    const out = { shine: getComputedStyle(b, "::after").animationName, gt: cs("#sb-cpu svg").transitionDuration, spin: cs(".spin").animationName,
      sweep: getComputedStyle(b, "::after").display, halo: getComputedStyle(b).boxShadow };
    b.className = "working"; b.disabled = true; out.working = getComputedStyle(b, "::after").animationName; b.remove();
    return out;
  });
  await mustHold(still.shine === "none" && still.gt === "0s", "nothing shines or fades", still);
  await mustHold(still.sweep === "none" && still.halo === "none", "a button that would shine looks plain: no light frozen on it, no halo", still);
  {
    // a device no one is signed in on: the setting is its own, with no Drive of the tagger's to sync it from
    const seeded = w.device().keeps({ "rauntruth-motion": "false" });
    const kept = await (await seeded.opens("teststudy", { until: "title" })).evaluate(() => ({ box: document.querySelector("#motion").checked, motion: document.documentElement.dataset.motion }));
    await mustHold(!kept.box && kept.motion === "off", "a page opened with the animations turned off opens with them off", kept);
    await seeded.close();
  }
  await mustHold(still.spin === "spin" && still.working === "spin", "but a spinner still turns", still);
  await hasten(page, "#sb-net", "spike");
  await page.waitForFunction(() => !document.querySelector("#sb-net").classList.contains("spike"), null, { timeout: STEP });
  const net0 = await look(page, () => { const s = window.seen["sb-net"]; s.spiked = false; return s.rolled; });
  await look(page, (u) => fetch(u, { cache: "no-store" }).then((r) => r.arrayBuffer()), origin + "/big");
  await orMissed(page.waitForFunction((n) => window.seen["sb-net"].rolled > n, net0, { timeout: STEP }));
  // the number written, and whatever it does about it over
  await page.waitForFunction(() => !document.querySelector("#sb-net").getAnimations({ subtree: true }).length);
  const quiet = await look(page, () => window.seen["sb-net"]);
  await mustHold(quiet.rolled > net0 && quiet.anim.slice(-1)[0] === "none" && !quiet.spiked, "a fast download neither rolls nor flashes the network", quiet);
  const alike = (a, b) => a.total && b.total && a.name === b.name && a.size === b.size && (!a.what || !b.what || a.what === b.what);
  await mustHold([memLook, netLook, cpuLook].every((l) => alike(l, storeLook) && alike(l, memLook)), "the four tabs look alike", [storeLook, memLook, netLook, cpuLook]);
  // its settings saved first: a save still on its way would land after the next device's user is reset
  await idle(page);
  await ctx.close();
  working = WORK;
}

// ---- the resources block: folded into one icon at first, opened by hovering it, by what needs watching, or always ----
{
  const { ctx, page } = await open("teststudy", undefined, true);
  // from the right edge: the version, the report icon, the online icon, then the resources block, which unfolds leftward moving none
  const fixed = () => look(page, () => ["#sb-res-icon", "#sb-online", "#sb-report", "#sb-version"].map((id) => Math.round(document.querySelector(id).getBoundingClientRect().left)));
  // open: the four items take their room, once the animation is over; folded, only the icon shows
  // and what opens it, for a check to say why it was open: raised by what needs watching, hovered, or set always
  const block = () => look(page, () => ({ items: Math.round(document.querySelector("#sb-res-items").getBoundingClientRect().width),
    icon: Math.round(document.querySelector("#sb-res-icon").getBoundingClientRect().width),
    raised: document.querySelector("#sb-res").classList.contains("raised"), hovered: document.querySelector("#sb-res").matches(":hover"),
    classes: document.querySelector("#sb-res").className, mode: document.querySelector("#sb-res").dataset.mode, kept: localStorage.getItem("rauntruth-resources"),
    maxWidth: getComputedStyle(document.querySelector("#sb-res-items")).maxWidth }));
  const isOpen = async (want, what, ms = 1500) => {
    await orMissed(page.waitForFunction((w) => (document.querySelector("#sb-res-items").getBoundingClientRect().width > 150) === w, want, { timeout: ms }));
    // and its folding or unfolding over, whichever is under way: the four's and the icon's, which each run their own
    await page.waitForFunction(() => ["#sb-res-items", "#sb-res-icon"].every((id) => !document.querySelector(id).getAnimations().length));
    const b = await block();
    await mustHold((b.items > 150) === want && (want || b.items === 0), what, b);
  };
  await isOpen(false, "on opening the page, the disk, memory, network and CPU are folded into one icon");
  await shot(page, "9-resources-folded");
  const folded = await bars(page);
  await mustHold(folded.length >= 4 && folded.every((x) => x[2] === x[3]), "folded, a bar between every two items on show, the icon among them", folded);
  const before = await fixed();
  await mustHold(before.every((x, k) => k === 0 || before[k - 1] < x), "the resources icon, the online icon, the report icon, then the version, toward the right edge", before);
  const folding = await look(page, () => { const s = getComputedStyle(document.querySelector("#sb-res-items")); return { property: s.transitionProperty, ms: parseFloat(s.transitionDuration) * 1000 }; });
  await mustHold(/max-width|width|all/.test(folding.property) && folding.ms >= 150, "folding and unfolding is animated", folding);
  await page.hover("#sb-res-icon");
  await isOpen(true, "hovering the icon unfolds the four as they look always open");
  // a hundredth of a pixel apart is touching: Firefox lays out in sixtieths of a pixel, and adds them up in floats
  await mustHold((await block()).icon > 10 && await look(page, () => document.querySelector("#sb-res-items").getBoundingClientRect().right <= document.querySelector("#sb-res-icon").getBoundingClientRect().left + 0.01),
    "the icon staying, the four opening beside it", await block());
  await shot(page, "9-resources-unfolded");
  const unfolded = await bars(page);
  await mustHold(unfolded.length && unfolded.every((x) => x[2] === x[3]), "unfolded, no bar between the four nor between them and their icon, one between all else", unfolded);
  const after = await fixed();
  await mustHold(after.every((x, k) => x === before[k]), "unfolding moves neither the icon, the online icon, the report icon nor the version", { before, after });
  // too little room: what the page is doing and the four give way; the icons and version stay whole, none
  // overlapping the next, the resources icon inside its block
  await look(page, () => { document.querySelector("#status").textContent = "Loading the study's Python packages: wide enough to be cut"; });
  for (const width of [620, 520, 480]) {
    await page.setViewportSize({ width, height: 900 });
    await page.waitForFunction(() => ["#sb-res-items", "#sb-res-icon"].every((id) => !document.querySelector(id).getAnimations().length));
    const squeezed = await look(page, () => {
      const bar = document.querySelector("#statusbar").getBoundingClientRect(), box = (s) => document.querySelector(s).getBoundingClientRect();
      const whole = (e) => { const r = e.getBoundingClientRect(); return r.width >= e.scrollWidth - 1 && r.left >= bar.left && r.right <= bar.right; };
      const right = ["#sb-res-icon", "#sb-online", "#sb-report", "#sb-version"];
      return { right: right.filter((id) => !whole(document.querySelector(id))),
        overlap: right.slice(1).filter((id, k) => box(right[k]).right > box(id).left),
        outside: box("#sb-res-icon").right > box("#sb-res").right + 0.5,
        status: box("#sb-now").width < document.querySelector("#status").scrollWidth };
    });
    await mustHold(!squeezed.right.length && !squeezed.overlap.length && !squeezed.outside && squeezed.status,
      `at ${width}px the status gives way, the right-hand items stay whole and apart`, squeezed);
    await shot(page, `11-squeezed-${width}`);
  }
  await page.setViewportSize({ width: 1400, height: 900 });
  await shot(page, "10-resources-hovered");
  await page.mouse.move(700, 300);
  await isOpen(false, "and they fold again once the pointer leaves");
  await mustHold((await block()).icon > 10, "the icon coming back");
  await page.click("#sb-res-icon");
  await atRest(page, "#usage-dlg");
  if (shots) await page.screenshot({ path: path.join(shots, "12-resources-setting.png") });
  const mode = await look(page, () => { const b = document.querySelector("#res-mode"); return { type: b?.type, checked: b?.checked, label: b?.closest("label")?.textContent.trim(), row: !!b?.closest(".dlg-row.end"),
    left: b && b.closest("label").getBoundingClientRect().left - b.closest(".dlg-row").getBoundingClientRect().left, level: b && Math.abs(b.closest("label").getBoundingClientRect().bottom - [...b.closest(".dlg-row").querySelectorAll("button")].at(-1).getBoundingClientRect().bottom), selects: document.querySelectorAll("#usage-dlg .res-mode select").length }; });
  await mustHold(mode.type === "checkbox" && mode.checked && mode.label === "Autohide in statusbar" && !mode.selects, "clicking the icon opens the resources dialog, whose one setting for the block is an Autohide in statusbar checkbox, checked", mode);
  await mustHold(mode.row && mode.left < 2 && mode.level < 12, "it sits at the left of the dialog's bottom row, in line with its buttons", mode);
  await page.keyboard.press("Escape"); await page.mouse.move(700, 300);
  await isOpen(false, "closed, the block is folded again");

  // what opens it while auto-hiding, and folds it 5 to 10 seconds after it ends, on the page's clock moved on
  const foldsLater = async (what) => {
    await ctx.clock.fastForward(3000);
    await isOpen(true, `${what}: still open 3 s after it ends`, 100);
    await ctx.clock.fastForward(2000);
    await isOpen(true, `${what}: still open 5 s after it ends`, 100);
    await ctx.clock.fastForward(6000);
    await isOpen(false, `${what}: folded again 11 s after it ends`);
  };
  await look(page, () => { window.st.heapWas = window.st.heap; window.st.heap = 1.2 * 2 ** 30; });
  await isOpen(true, "the tab holding over 1 GB opens it", 2500);
  await look(page, () => { window.st.heap = window.st.heapWas; });
  await foldsLater("memory back under 1 GB");
  // downloading: kb KB each 250 ms of the page's clock, for ms of it, the clock moved on once the page can have counted each
  const download = async (kb, ms) => {
    for (let t = 0; t < ms; t += 250) {
      await look(page, async (u) => {
        const counted = new Promise((ok) => { new PerformanceObserver((l, o) => { if (l.getEntries().some((e) => e.name === u)) { o.disconnect(); ok(); } }).observe({ type: "resource" }); });
        await fetch(u, { cache: "no-store" }).then((r) => r.arrayBuffer());
        await counted;
      }, origin + "/some/" + kb);
      await ctx.clock.runFor(250);
    }
  };
  await download(25, 8000);
  await isOpen(false, "about 100 KB/s for 8 s does not open it: under 250 KB/s", 100);
  await download(200, 2500);
  await isOpen(false, "the network over 250 KB/s for 2 s does not open it yet", 100);
  await download(200, 5500);
  await isOpen(true, "over 250 KB/s for more than 5 s opens it", 2500);
  await foldsLater("the network quiet again");
  // offline, what the page still asks of the network fails as it would, when it asks anything then
  await expecting(NETWORK_GONE, async () => {
    await ctx.setOffline(true);
    await ctx.clock.fastForward(3000);
    await isOpen(false, "going offline does not open it: the online icon says so", 100);
    await ctx.setOffline(false);
  }, { maybe: true });

  // with the page's animations off, it folds and unfolds at once
  // set and read at once, so a settings sync the network's return starts cannot set it back between
  const still = await look(page, () => {
    document.documentElement.dataset.motion = "off";
    return getComputedStyle(document.querySelector("#sb-res-items")).transitionDuration;
  });
  await mustHold(still.split(",").every((d) => parseFloat(d) === 0), "with Animations off, folding and unfolding is not animated", still);
  await look(page, () => { document.documentElement.dataset.motion = "on"; });

  // always open: as before; kept for the next visit
  await page.click("#sb-res-icon"); await page.uncheck("#res-mode"); await page.keyboard.press("Escape"); await page.mouse.move(700, 300);
  await isOpen(true, "Autohide unchecked, the four show always");
  await mustHold((await block()).icon > 10, "beside their icon");
  await mustHold(await look(page, () => JSON.parse(localStorage.getItem("rauntruth-resources"))) === "open", "the choice is kept for the next visit");
  await page.click("#sb-disk"); await page.check("#res-mode"); await page.keyboard.press("Escape"); await page.mouse.move(700, 300);
  await isOpen(false, "checked again, they fold");
  await mustHold(await look(page, () => JSON.parse(localStorage.getItem("rauntruth-resources"))) === "auto", "and auto-hiding is kept");
  // offline, what the page still asks of the network fails as it would, when it asks anything then
  await expecting(NETWORK_GONE, async () => {
    await ctx.setOffline(true);
    await isOpen(false, "going offline does not unfold them", 2500);
    await mustHold(!(await page.$("#sb-res-icon .no-net")), "the icon carries no offline mark: the online icon says so");
    await shot(page, "11-resources-hidden-offline");
    await ctx.setOffline(false);
  }, { maybe: true });
  await ctx.close();
}
// ---- req/shell/status-bar/online: a Wi-Fi icon online, crossed out in red offline, opening where offline is set up ----
{
  // on a visit keeping Hidden always from before the setting became one checkbox, which reads as auto-hiding
  const { ctx, page } = await open("teststudy", "hidden");
  await page.hover("#sb-res-icon");
  await page.waitForFunction(() => document.querySelector("#sb-res-items").getBoundingClientRect().width > 50);
  await page.click("#sb-res-icon");
  await mustHold(await page.isChecked("#res-mode"), "a kept Hidden always unfolds on hover and shows Autohide checked");
  await page.keyboard.press("Escape");
  await page.mouse.move(700, 300);
  const icon = () => look(page, () => {
    const b = document.querySelector("#sb-online"), seen = (sel) => { const e = b.querySelector(sel); return !!e && e.getBoundingClientRect().width > 0; };
    return { on: seen(".on"), off: seen(".off"), word: seen(".word") ? b.querySelector(".word").textContent : "", title: b.dataset.help, colour: getComputedStyle(b.querySelector(".off")).color };
  });
  const on = await icon();
  await mustHold(on.on && !on.off && !on.word && /online/i.test(on.title) && /offline/i.test(on.title), "online, a Wi-Fi icon and no word, its tooltip saying online and that it sets up offline", on);
  await mustHold(!(await page.$("#statusbar .no-net")), "no other item in the status bar carries an offline mark");
  // offline, what the page still asks of the network fails as it would, when it asks anything then
  await expecting(NETWORK_GONE, async () => {
    await ctx.setOffline(true);
    await orMissed(page.waitForFunction(() => document.documentElement.classList.contains("offline"), null, { timeout: NETWORK }));
    const off = await icon();
    const [r, g, bl] = off.colour.match(/\d+/g).map(Number);
    await mustHold(!off.on && off.off && off.word === "Offline" && /offline/i.test(off.title) && !/^online/i.test(off.title), "offline, the Wi-Fi crossed out and the word Offline beside it, its tooltip saying offline", off);
    await mustHold(r > 150 && g < 120 && bl < 120, "in red", off.colour);
    await shot(page, "13-online-offline");
    await page.click("#sb-online");
    const tab = await look(page, () => document.querySelector("#usage-dlg").open && document.querySelector("#usage-dlg").dataset.tab);
    await mustHold(tab === "storage", "clicking it opens the Storage tab, where offline is set up", tab);
    // a clicked item is not left ringed when its dialog closes, by the keyboard or by the mouse
    const ringed = () => look(page, () => [...document.querySelectorAll("#statusbar *")].filter((e) => {
      const cs = getComputedStyle(e);
      return cs.outlineStyle !== "none" && parseFloat(cs.outlineWidth) > 0;
    }).map((e) => e.id || e.className));
    await page.keyboard.press("Escape");
    await mustHold(!(await ringed()).length, "closing its dialog with Escape leaves no ring in the status bar", await ringed());
    await page.click("#sb-online");
    await page.click('#usage-dlg button[value="close"]');
    await mustHold(!(await ringed()).length, "closing it with its Close button leaves none either", await ringed());
    await ctx.setOffline(false);
  }, { maybe: true });
  await orMissed(page.waitForFunction(() => !document.documentElement.classList.contains("offline"), null, { timeout: NETWORK }));
  const back = await icon();
  await mustHold(back.on && !back.off && !back.word, "back online, the Wi-Fi icon again, alone", back);
  await ctx.close();
}

// ---- the same study as Review: no ground truth to export ----
{
  stage = "Review";
  const { ctx, page } = await open("teststudy");
  await stageIs(page, "Review");
  // another study's label speaks of that study
  const other = await hoverStage(page, await anotherStudy(page));
  await mustHold(other[1]?.now && other.filter((x) => x.now).length === 1, "in a Review study, hovering a Develop study's label highlights its own stage, the Study Directory's Tag & Optimize", other);
  // with animations off, leaving it closes it all the same
  const was = await look(page, () => { const m = document.documentElement.dataset.motion; document.documentElement.dataset.motion = "off"; return m; });
  await page.mouse.move(1300, 100);
  const closed = await orMissed(page.waitForFunction(() => !document.querySelector("#stage-pop").matches(":popover-open"), null, { timeout: STEP }));
  await mustHold(closed, "with animations off, the stage's popup closes once the pointer leaves it");
  await look(page, (m) => { document.documentElement.dataset.motion = m; }, was);
  await look(page, () => { document.querySelector("#study-menu").open = false; });
  await loadImage(page);
  await count(page);
  await shines(page, []);
  await mustHold(await look(page, () => !document.querySelector("#switch") && !document.querySelector("#items-view")), "a Review study's count shows on the image, with no item view and no switch to one");
  await mustHold(await look(page, () => document.querySelector("#gt-submit").offsetParent === null), "and no Save");
  await ctx.close();
  stage = null;
}

// ---- the same study as Public: it only shows what it finds ----
{
  stage = "Public";
  const { ctx, page } = await open("teststudy");
  await stageIs(page, "Public");
  await loadImage(page); await count(page);
  await shines(page, []);
  await mustHold(await look(page, () => !document.querySelector("#switch")), "it shows what it found on the image, with no switch to an item view");
  await ctx.close();
  stage = null;
}

// ---- the Image Viewer: Load image alone ----
{
  const { ctx, page } = await open(null);
  await stageIs(page, null);
  await shines(page, ["#load-remote"]);
  await page.setInputFiles("#file", image);
  await shines(page, []);
  // switching study in place: its stage and steps come with it, and it starts with no image open
  await page.click("#study-menu summary");
  await page.click(`#study-list a[data-id="${await anotherStudy(page)}"]`);
  await page.waitForFunction(() => document.documentElement.dataset.stage === "Develop");
  // a study loading from the store (req/shell/load/from): with no image opened there yet, Drive's button is the step's
  await shines(page, ["#load-remote"]);
  await ctx.close();
}
await done(0);
