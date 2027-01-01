// What must hold of any study's page (req/checks/every-study), played on the study named by its id alone, on its own
// sample image, a stand-in worker answering from its own Python (stand_in_drive.mjs, ANSWERS' live). CASE:
//   parts   every part the study gives the shell shows once its algorithm has run, and every control of its panels
//           has a size, a name and nothing over it; then each control, menu item and key the study offers a tagger
//           is taken, twice, and taken back; the walk's every step is answered until the ground truth is whole, and
//           all of it is taken back and made again; in view mode nothing offered changes anything
//   leaks   each thing a person does over and over keeps no more nodes or listeners: an edit undone and
//           made again, the analysis started again, the image opened again, another study and back
// and at every rest, what the page and the study's own code waited for was counted as its work (idle())
//   node web-tests/every_study_page_driver.mjs CASE STUDY ANSWERS STUDIES ROOT FILE
// Exits 1 on what does not hold, 2 when it cannot run.
// How it works: it knows nothing of the study but its id, so it reads the study's controls off the page itself (the
// explorer's page_look), and its state through the page's test surfaces: the study's own actions module, imported in
// the page from where the page loaded it, gives the file and the work a gesture leaves, and the shell's watched state
// keeps and restores the walk's place. A part is seen drawn by a screenshot of its box with its markings on and off.
// Undo, redo and the walk's answers are pressed inside the page, no frame waited for between them (studys, below),
// where a gesture is a person's own click or key; those of a tasks' panel in a frame of its own are pressed in that frame, each let
// come to rest, the study answering by message. A leak is read from the browser's own counts of nodes and listeners
// over CDP (page_counts, detached_nodes). What the study's states.json names stands in for what its page reaches off
// the site. The rest opens and acts through the world.
import fs from "node:fs";
import path from "node:path";
import { standIn, fromScratch, startAgain, idle, frames, unsettled } from "./world.mjs";
import { SOFTWARE_3D } from "./engine.mjs";
import { look } from "./explore/page_look.mjs";
import { panel, panels } from "./page_panel.mjs";
import { cdpOf, metrics, REST } from "./instruments/page_counts.mjs";
import { detached, grown } from "./instruments/detached_nodes.mjs";
import { studyDir } from "./repo_file.mjs";

const [CASE, study, answers, studies, rootDir, file] = process.argv.slice(2);
const { open, check, done } = await standIn({ answers, studies, rootDir });
const dir = studyDir(path.join(import.meta.dirname, ".."), study);
// what the study's states.json says stands in for what its page reaches off the site
const { standIn: own } = JSON.parse(fs.readFileSync(path.join(dir, "states.json"), "utf8"));
const manifest = JSON.parse(fs.readFileSync(path.join(dir, "study.json"), "utf8"));
const stood = own ? await import(path.join(dir, own)) : {};
// a window tall enough for a study's whole task, so that no control of it is scrolled out of reach
// every file the page loads stays on the browser's list, which is read below and keeps the first 250 unless told more
const listed = async (ctx) => { await ctx.addInitScript(() => performance.setResourceTimingBufferSize(5000)); await stood.prepare?.(ctx); };
const page = await open(true, { id: study, viewport: { width: 1400, height: 1500 }, scale: SOFTWARE_3D.deviceScaleFactor / 2, seed: { ...stood.seed }, prepare: listed, study: { stage: "Develop", groundTruth: { areas: 2 } } });

const opened = async () => {
  await page.setInputFiles("#file", file);
  await page.waitForFunction(() => !!shellForTests.page.get("image") && document.querySelector("#busy").hidden);
};
const run = async () => { await fromScratch(page, "#run"); await idle(page); };
const rest = async () => { await page.mouse.move(...REST); await idle(page); await frames(page); };
const can = (what) => page.evaluate((what) => !document.querySelector(`#gt-${what}`).disabled, what);
// an edit made by the controls of the task the walk is on, whichever the study's are: the first that leaves something to
// undo, from the last up, a task's verdicts standing under what only moves the walk
const edit = async () => {
  const tried = new Set();
  for (let left = 12; left; left--) {
    const next = (await look(page)).controls.findLast((c) => c.ids.includes("tasks-box") && c.tag === "button" && !c.disabled && c.reachable
      && !c.ids.includes("gt-submit") && !tried.has(c.key + c.text));
    if (!next) return null;
    tried.add(next.key + next.text);
    await (next.in ? panel(page, next.in) : page).click(next.key);
    if (await can("undo")) return next.text;
  }
  return null;
};
// What is done with the task's buttons, over what finds, presses and reads them where they are (T): in the page itself for a study
// whose tasks are there, from here for one whose panel is a frame. turn takes every edit back, or makes it again, by the button
const composed = (T) => ({
  async turn(what) {
    for (let left = 500; await T.can(what); left--) {
      if (!left) throw new Error(`${what} never comes to its end`);
      await T.click(`#gt-${what}`);
    }
    return T.read();
  },
  // an edit just made, taken back and made again, the page then back where the run left it; none made, back there
  async back() {
    const once = await T.read();
    if (!once.did) { await T.home(); return { once }; }
    const back = await T.turn("undo"), again = await T.turn("redo");
    await T.home();
    return { once, back, again };
  },
  async undone() { const back = await T.turn("undo"); await T.home(); return back; },
  // the walk answered to its end by the buttons of each step's task. An answer changes the file and brings the ground
  // truth nearer to whole or moves the walk on; what changes the file and does neither is a tool, taken back. wrong:
  // what does not hold on the way, [what, what was seen]
  async walk() {
    const left = new Set(), answered = [], wrong = [], STEPS = 150;
    const press = async (key) => { await T.click(key); return T.read(); };
    const saves = (now) => { if (now.save !== (now.final ? "done" : now.save === "part" ? "part" : "todo")) wrong.push([`Save says how finished the ground truth is, at ${now.at}`, { save: now.save, final: now.final }]); };
    let now = await T.read();
    saves(now);
    for (let n = 0; !now.final; n++) {
      if (n > STEPS) { wrong.push([`the walk ends within ${STEPS} steps`, now.at]); break; }
      await T.keep();
      let took = null, on = null;
      // what answered a step before is tried first
      for (const { key, text, pressed } of (await T.buttons()).sort((a, b) => answered.lastIndexOf(b.key) - answered.lastIndexOf(a.key))) {
        // a verdict already given is taken back by its own button; one a try before left gone or off is not pressed
        if (left.has(now.at + key) || pressed || !await T.at(key)) continue;
        const then = await press(key);
        if (then.progress < now.progress) wrong.push([`${text} at ${now.at} takes the ground truth no further from whole`, [now.progress, then.progress]]);
        if (then.file !== now.file && (then.progress > now.progress || then.at !== now.at)) { took = then; answered.push(key); break; }
        if (then.file === now.file && then.at !== now.at) on = key;
        while ((await T.read()).file !== now.file && await T.can("undo")) await press("#gt-undo");
        await T.home();
      }
      // no answer here: the last control that moves the walk, each once from each step
      if (!took && on) { left.add(now.at + on); took = await press(on); }
      if (!took) { wrong.push(["a control of each step's task answers it or leaves it", now.at]); break; }
      now = took;
      saves(now);
    }
    return { answered: answered.length, wrong };
  },
});
// The buttons of the task on show a person could press, in the document they are in, but, among the page's own, its undo, redo
// and Save; and one pressed there. finished ends the motions that end, a tile sliding open covering its own buttons until then
const finding = () => {
  // where a control takes a person's press, its middle: null for one gone, off, or with something else over it
  const middle = (el) => {
    if (!el?.checkVisibility({ visibilityProperty: true, opacityProperty: true }) || el.disabled || el.getAttribute("aria-disabled") === "true") return null;
    const r = el.getBoundingClientRect(), at = [r.left + r.width / 2, r.top + r.height / 2], hit = document.elementFromPoint(...at);
    return hit && (hit === el || el.contains(hit)) ? at : null;
  };
  // a selector that finds el again: from the nearest ancestor with an id, down by position
  const keyOf = (el) => el.id ? `#${CSS.escape(el.id)}` : el === document.body ? "body" : `${keyOf(el.parentElement)} > :nth-child(${[...el.parentElement.children].indexOf(el) + 1})`;
  return {
    at: (sel) => middle(document.querySelector(sel)),
    buttons: () => [...document.querySelectorAll(document.querySelector("#tasks-box") ? "#tasks-box button:not(#gt-submit, #gt-undo, #gt-redo)" : "button")].filter(middle)
      .map((el) => ({ key: keyOf(el), text: (el.getAttribute("aria-label") || el.innerText || el.title).replace(/\s+/g, " ").trim(), pressed: el.getAttribute("aria-pressed") === "true" })),
    // a control as an action names it: whether a person could press it, and which of these keys finds the same
    known: (sel, keys) => { const e = document.querySelector(sel); return { on: !!e?.checkVisibility() && !e.disabled, tried: keys.find((k) => document.querySelector(k) === e) ?? null }; },
    finished: () => { const moving = document.getAnimations().filter((a) => a.playState === "running" && Number.isFinite(a.effect?.getComputedTiming().endTime)); for (const a of moving) a.finish(); return moving.length; },
  };
};
// The page's own helpers, studys. What the page draws of its state it draws in the microtasks after an action
// (req/shell/study/watched), so none of them waits for a frame, which a 3D view with no GPU takes a quarter of a second
// over. read is what a gesture leaves: the file the model would be saved as with the work on it, the panels' words and the
// walk's place, which keep keeps (a study's own state may hold what does not cross to the driver) and home goes back to
const helped = async () => {
  await page.evaluate(`window.studys = (${finding})(); Object.assign(studys, (${composed})(studys)); 0`);
  await page.evaluate(async (id) => {
    const at = performance.getEntriesByType("resource").map((r) => r.name).find((n) => new URL(n).pathname.endsWith(`/${id}/web/model/gt_actions.js`));
    const G = await import(at), W = shellForTests.watched, button = (what) => document.querySelector(`#gt-${what}`);
    const sorted = (v) => v instanceof Map ? sorted(Object.fromEntries(v)) : v instanceof Set ? [...v].map(sorted) : Array.isArray(v) ? v.map(sorted)
      : v && typeof v === "object" ? Object.fromEntries(Object.keys(v).sort().map((k) => [k, sorted(v[k])])) : v;
    let place = null;
    const microtasks = async () => { for (let k = 0; k < 5; k++) await null; };
    const T = Object.assign(window.studys, {
      can: (what) => !button(what).disabled,
      // (no frame passes here to end a motion)
      async drawn() { await microtasks(); if (T.finished()) await microtasks(); },
      async click(sel) { document.querySelector(sel).click(); await T.drawn(); },
      keep() { const s = W.get(); place = { task: s.ui.task, selected: s.ui.selected, area: s.ui.area, ...s.study }; },
      async home() { W.set(place); await T.drawn(); },
      read() {
        const m = W.get().model;
        return { file: JSON.stringify(sorted({ doc: G.document(m), work: G.work(m) })), at: JSON.stringify(shellForTests.tasks.current()), did: T.can("undo"),
          summary: document.querySelector("#summary-box").innerText.replace(/\s+/g, " "), progress: G.progress(m), final: G.final(m), save: button("submit").dataset.state,
          undone: [...document.querySelectorAll('#gt-tasks > li[data-task]:not([data-task="submit"], .done)')].map((l) => l.innerText.trim()) };
      },
    });
    T.keep();
  }, study);
};
// the same of a study whose tasks are a frame's: a control there keyed by IN and its selector in the frame, its words the frames'
const IN = "tasks panel ";
const ofPage = (name, ...a) => page.evaluate(([name, a]) => window.studys[name](...a), [name, a]);
function framed(tasks, summary) {
  const inTasks = (name, ...a) => tasks.evaluate(`(${finding})().${name}(...${JSON.stringify(a)})`);
  const own = (key) => (key.startsWith(IN) ? key.slice(IN.length) : null);
  // a frame not on show, as in view mode, draws nothing and has no control to press
  const shows = () => page.locator("#tasks-panel iframe").isVisible();
  // what the page tells the panels, and they draw of it, reaches them after its own work is done
  const drawn = async () => { await idle(page); if (!await shows()) return; await frames(tasks); await inTasks("finished"); await idle(page); };
  const T = {
    drawn, can: (what) => ofPage("can", what), keep: () => ofPage("keep"),
    async at(key) {
      if (own(key) === null) return ofPage("at", key);
      if (!await shows()) return null;
      const at = await inTasks("at", own(key)), r = await page.locator("#tasks-panel iframe").boundingBox();
      return at && [r.x + at[0], r.y + at[1]];
    },
    buttons: async () => [...await ofPage("buttons"), ...(await shows() ? await inTasks("buttons") : []).map((b) => ({ ...b, key: IN + b.key }))],
    async known(sel, keys) {
      const its = await inTasks("known", sel, keys.map(own).filter((k) => k !== null));
      return its.on || its.tried ? { on: its.on, tried: its.tried && IN + its.tried } : ofPage("known", sel, keys.filter((k) => own(k) === null));
    },
    async click(key) { if (own(key) === null) await ofPage("click", key); else await tasks.evaluate((k) => document.querySelector(k).click(), own(key)); await drawn(); },
    async home() { await ofPage("home"); await drawn(); },
    async read() { await drawn(); const now = await ofPage("read"); return { ...now, summary: now.summary + (summary ? (await summary.innerText("body")).replace(/\s+/g, " ") : "") }; },
  };
  return Object.assign(T, composed(T));
}
// how the study's tasks are reached: from here, or, all of it at once, in the page
let S = null;
const reached = async () => {
  const { tasks, summary } = Object.fromEntries(await panels(page));
  S = tasks ? framed(tasks, summary) : Object.fromEntries(["at", "buttons", "known", "can", "keep", "home", "read", "turn", "back", "undone", "walk"].map((name) => [name, (...a) => ofPage(name, ...a)]));
};
const turn = (what) => S.turn(what);
const buttons = () => S.buttons();
const menu = async (at) => {
  await page.mouse.click(...at, { button: "right" });
  return page.evaluate(() => { const m = document.querySelector("#point-menu"); return m.hidden ? [] : [...m.querySelectorAll(".item")].map((i) => ({ says: i.innerText.trim(), off: i.disabled || i.getAttribute("aria-disabled") === "true" })); });
};
// a control as a person finds it: one gone or off by then is not pressed
const press = async (sel, by = page) => { const at = await S.at(sel); if (at) await by.mouse.click(...at); };
const read = () => S.read();
const home = () => S.home();
// the run's own leavings, before anything is done on it
const begin = async () => {
  await helped(); await reached();
  const start = await read();
  await check(!start.did && !start.final, "a run alone leaves nothing to undo, and is no finished ground truth");
  return start;
};

// the part each panel is, where a study mounts it in the page itself
const PART_OF = { tasks: "ground-truth-tasks", summary: "summary-box" };

const CASES = {
  async parts() {
    await opened();
    if (manifest.page === false) {
      const ran = await page.evaluate((id) => performance.getEntriesByType("resource").filter((r) => r.initiatorType !== "fetch" && /\.js$/.test(new URL(r.name).pathname) && r.name.includes(`/${id}/web/`)).map((r) => r.name), study);
      await check(!ran.length, "none of its code runs in the page", ran);
    }
    // the study's own page module, the one the page loaded; one with none draws on the image and offers its menu from its logic
    const own = manifest.page === false ? ["model-view-layer", "context-menu"] : await page.evaluate(async (id) => {
      const at = performance.getEntriesByType("resource").map((r) => r.name).find((n) => new URL(n).pathname.endsWith(`/${id}/web/${id}.js`));
      return Object.keys((await import(at)).parts);
    }, study);
    // and its panels, each in a frame of its own (req/shell/study/sandbox/panels)
    const framed = Object.fromEntries(await panels(page)), parts = [...own, ...Object.keys(framed).map((k) => PART_OF[k])];
    await run(); await rest();
    const now = await look(page);
    const inside = (box) => now.controls.filter((c) => c.ids.includes(box));
    const panel = (box) => page.evaluate((box) => {
      const el = document.querySelector(box), own = el?.querySelector("[data-study-panel]");
      const r = own?.getBoundingClientRect();
      return { shown: !!el?.checkVisibility() && !!own?.checkVisibility(), wide: r?.width ?? 0, text: el?.innerText.trim() ?? "" };
    }, box);
    const words = async (k) => (framed[k] ? await framed[k].innerText("body") : "");
    const usable = async (k) => (framed[k] ? framed[k].evaluate(() => [...document.querySelectorAll("button, input, select, [data-act]")].some((c) => c.checkVisibility() && !c.disabled)) : false);
    // a part is shown by the place the shell mounts it in
    const SHOWN = {
      "summary-box": async () => { const p = await panel("#summary-box"); return p.shown && p.wide > 0 && p.text.length + (await words("summary")).length > "Summary".length; },
      "ground-truth-tasks": async () => { const p = await panel("#tasks-box"); return p.shown && p.wide > 0 && (inside("tasks-box").some((c) => !c.disabled && !c.ids.includes("gt-submit")) || await usable("tasks")); },
      // the model is drawn on the image: with the markings turned off (the keys legend's 2) it is another picture,
      // looked at above the legend, whose own tile changes
      "model-view-layer": async () => {
        const v = await page.locator("#view").boundingBox(), clip = { ...v, height: v.height * 0.75 };
        const marked = await page.screenshot({ clip });
        await page.click("#markings-key"); await rest();
        const bare = await page.screenshot({ clip });
        await page.click("#markings-key"); await rest();
        return !marked.equals(bare);
      },
      // the menu over the image offers something, each item by a name
      "context-menu": async () => {
        const v = await page.locator("#view").boundingBox();
        await page.mouse.click(v.x + v.width / 2, v.y + v.height / 2, { button: "right" }); await idle(page);
        const items = await page.evaluate(() => { const m = document.querySelector("#point-menu"); return m.hidden ? [] : [...m.querySelectorAll(".item")].map((i) => i.innerText.trim()); });
        await page.keyboard.press("Escape"); await rest();
        return items.length > 0 && items.every(Boolean);
      },
      // the edits it lets a person make are the edit below
      "model-edit-layer": async () => true,
    };
    await check(parts.length >= 4, "the study gives the shell its parts", parts);
    for (const part of parts) await check(part in SHOWN && await SHOWN[part](), `its ${part} shows`, part in SHOWN ? null : "no case here says how this part shows");
    const drawn = [...inside("tasks-box"), ...inside("summary-box")];
    await check(drawn.length > 0 && now.overflow === null, "its panels hold controls, none past the window's edge", now.overflow);
    const nameless = drawn.filter((c) => !c.text && c.tag !== "canvas").map((c) => c.key);
    await check(!nameless.length, "each has a name", nameless);
    const covered = drawn.filter((c) => !c.reachable && c.w && c.h).map((c) => c.key);
    await check(!covered.length, "and nothing drawn over it", covered);

    // the (?) beside Run: how the default version works, and how well it was measured to
    const note = await page.evaluate(() => {
      const n = document.querySelector("#algorithm-note");
      return { nested: !!n.querySelector("li > ul > li, li > ol > li"), listed: !!n.querySelector("li"), raw: /(^|\n)\s*- /.test(n.textContent), bold: n.querySelector("strong")?.textContent ?? "" };
    });
    const offered = JSON.parse(fs.readFileSync(path.join(dir, "web", "algorithms.json"), "utf8")).find((a) => a.default);
    const { versions } = JSON.parse(fs.readFileSync(path.join(dir, "web", "algorithm_metrics.json"), "utf8")), of = versions[offered.key];
    await check(note.listed && !note.raw && note.nested === [offered.about].flat().some((l) => /^\s+- /m.test(l)), "the note on how the analysis works is a list of its steps", note);
    await check(of.precision == null || of.recall == null ? !note.bold : note.bold.includes(of.precision.toFixed(2)) && note.bold.includes(of.recall.toFixed(2)), "and says in bold the precision and recall measured, nothing where none was", [note.bold, of.precision, of.recall]);

    const start = await begin();
    // a gesture from where the run left the page, then the same again; both taken back. What it leaves open, Escape shuts
    let edits = 0;
    const quick = unsettled(page), shut = async () => { await quick.keyboard.press("Escape"); await idle(page); };
    const taken = async (name, act) => {
      await act(); await shut();
      const { once, back, again } = await S.back();
      if ((once.file !== start.file) !== once.did) await check(false, `${name}: what changes the file can be undone, and nothing else`, { did: once.did, at: once.at });
      if (back && (back.file !== start.file || back.summary !== start.summary)) await check(false, `${name}: undone, the file and the summary are as they were`, [start.summary, back.summary]);
      if (again && (again.file !== once.file || again.summary !== once.summary)) await check(false, `${name}: redone, they are as it left them`, [once.summary, again.summary]);
      return once;
    };
    const undone = () => S.undone();
    const gesture = async (name, act) => {
      const once = await taken(name, act);
      if (!once.did) return once;
      edits++;
      await act(); await shut();
      if ((await undone()).file !== start.file) await check(false, `${name}: done twice, both are taken back`);
      return once;
    };
    const inTask = await buttons();
    const left = new Map();
    for (const b of inTask) left.set(b.key, await gesture(`the button ${b.text || b.key}`, () => press(b.key, quick)));
    await check(edits > 0, `each of the ${inTask.length} buttons of the task on show is taken back and made again, ${edits} of them edits`);

    const v = await page.locator("#view").boundingBox(), seen = new Set();
    const PLACES = [[0.5, 0.5], [0.25, 0.25], [0.75, 0.25], [0.25, 0.75], [0.75, 0.75]].map(([fx, fy]) => [v.x + v.width * fx, v.y + v.height * fy]);
    for (const at of PLACES) {
      const items = await menu(at);
      await shut();
      for (const { says, off } of items) {
        const kind = says.replace(/[#\d][\d.,]*/g, "#");
        if (off || seen.has(kind)) continue;
        seen.add(kind);
        await gesture(`the menu's ${says}`, async () => {
          const k = (await menu(at)).findIndex((i) => i.says === says && !i.off);
          if (k >= 0) await page.locator("#point-menu .item").nth(k).click();
        });
      }
    }
    await check(seen.size > 0, "and each item of the menu over the image", [...seen]);

    // a key does what its control does, at once or, where the key asks first, pressed again
    const { actions } = manifest;
    let keys = 0;
    for (const a of actions.filter((a) => a.control)) {
      // the button of the task it presses, tried above, or null where it is not one
      const { on, tried } = await S.known(a.control, [...left.keys()]);
      const byKeyboard = async () => { await page.evaluate(() => document.activeElement?.blur()); await page.keyboard.press(a.keys[0].replace(/^Ctrl\+/, "Control+")); };
      const pressed = async (name, act) => { await act(); await shut(); const once = await read(); if (once.did && (await undone()).file !== start.file) await check(false, `${name}: undone, the file is as it was`); else if (!once.did) await home(); return once; };
      let byKey = await pressed(`the key ${a.keys[0]}`, byKeyboard);
      if (!on) { if (byKey.file !== start.file) await check(false, `the key ${a.keys[0]} does nothing while ${a.control} is off`); continue; }
      const byControl = left.get(tried) ?? await gesture(a.control, () => press(a.control, quick));
      const asks = byKey.file === start.file && byKey.at === start.at && byControl.file !== start.file;
      if (asks) byKey = await pressed(`the key ${a.keys[0]} pressed twice`, async () => { await byKeyboard(); await byKeyboard(); });
      if (byKey.file !== byControl.file || byKey.at !== byControl.at) await check(false, `the key ${a.keys[0]} does what ${a.control} does`, [byKey.at, byControl.at]);
      keys++;
    }
    await check(keys > 0, `and each key does what its control does, ${keys} of them`);

    const { answered, wrong } = await S.walk();
    await rest(); const whole = await read();
    for (const [what, saw] of wrong) await check(false, what, saw);
    await check(whole.final && whole.progress === 1 && !whole.undone.length, `the ${answered} answers of its walk make the ground truth whole, every task done`, { progress: whole.progress, undone: whole.undone });
    const back = await turn("undo"), again = await turn("redo");
    await check(back.file === start.file && back.summary === start.summary, "all of them undone, it is the run's again", [start.summary, back.summary]);
    await check(again.file === whole.file && again.summary === whole.summary, "and redone, whole again", [whole.summary, again.summary]);
    await turn("undo"); await home();

    await press("#edit-mode"); await rest();
    const changed = async (name) => { const now = await read(); if (now.file !== start.file || now.did) await check(false, `${name} changes nothing in view mode`); };
    for (const b of await buttons()) { await press(b.key); await changed(`the button ${b.text || b.key}`); }
    for (const at of PLACES) {
      for (let k = 0; k < (await menu(at)).length; k++) {
        const item = page.locator("#point-menu .item").nth(k), says = await item.innerText();
        if (await item.isEnabled()) { await item.click(); await idle(page); await changed(`the menu's ${says}`); }
      }
      await shut();
      await page.mouse.click(...at); await changed("a click on the image");
    }
    for (const a of actions) { await page.keyboard.press(a.keys[0].replace(/^Ctrl\+/, "Control+")); await changed(`the key ${a.keys[0]}`); }
    await check(true, "in view mode no button, menu item, click or key changes the file");
  },

  async leaks() {
    const to = async (id) => {
      const was = await page.evaluate(() => document.title);
      await page.click("#study-menu summary");
      await page.click(`#study-list a[data-id="${id}"]`);
      await page.waitForFunction((was) => document.title !== was && /^(Ready|Image loaded)/.test(document.querySelector("#status").textContent), was);
      await idle(page);
    };
    const DOES = {
      // the same edit each time: another item's may be a picture the study keeps for each
      "an edit undone and made again": async () => { await turn("undo"); await turn("redo"); },
      "the analysis started again": () => startAgain(page, "#run"),
      "the image opened again": async () => { await page.evaluate(() => document.querySelector("#unload").click()); await page.waitForFunction(() => !shellForTests.page.get("image")); await opened(); await run(); },
      "another study and back": async () => { await to("viewer"); await to(study); },
    };
    await opened(); await run();
    await helped(); await reached();
    if (!await edit()) throw new Error("no control of the task on show made an edit");
    const cdp = await cdpOf(page);
    // each on its own, one after another with nothing between: a scroll or a resize has the page let go of what an
    // earlier play left, and would hide it. The first play of each loads what the page keeps for its life. What the
    // browser has yet to collect comes and goes, so a leak is what every play adds to: one that adds nothing ends the
    // plays, and PLAYS in a row that each added are a leak
    const PLAYS = 5;
    for (const [name, act] of Object.entries(DOES)) {
      await act(); await rest();
      let last = await metrics(cdp);
      const added = { listeners: [], nodes: [] }, growing = () => Object.keys(added).filter((k) => added[k].every((n) => n > 0));
      for (let k = 0; k < PLAYS && growing().length; k++) {
        await act(); await rest();
        const now = await metrics(cdp);
        for (const k of Object.keys(added)) added[k].push(now[k] - last[k]);
        last = now;
      }
      let leak = null;
      if (growing().length) {
        const before = await detached(cdp);
        await act(); await rest(); await metrics(cdp);
        leak = { "added each time": added, held: grown(before, await detached(cdp)) };
      }
      await check(!leak, `${name} keeps no more listeners or nodes`, leak);
    }
  },
};
await CASES[CASE]();
await rest();
await done(0);
