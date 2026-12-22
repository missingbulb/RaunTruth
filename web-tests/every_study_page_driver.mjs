// What must hold of any study's page (req/checks/every-study), played on the study named by its id alone, on its own
// sample image, a stand-in worker answering from its own Python (stand_in_drive.mjs, ANSWERS' live). CASE:
//   parts   every part the study gives the shell shows once its algorithm has run, and every control of its panels
//           has a size, a name and nothing over it; an edit is undone and redone, the page as it was each time
//   gestures  each control, menu item and key the study offers a tagger is taken, twice, and taken back; in view mode none of them changes
//           anything
//   walk    every step is answered until the ground truth is whole, and all of it is taken back and made again
//   leaks   each thing a person does over and over keeps no more nodes or listeners: an edit undone and
//           made again, the analysis started again, the image opened again, another study and back
//   node web-tests/every_study_page_driver.mjs CASE STUDY ANSWERS STUDIES ROOT FILE
// Exits 1 on what does not hold, 2 when it cannot run.
// How it works: it knows nothing of the study but its id, so it reads the study's controls off the page itself (the
// explorer's page_look), and its state through the page's test surfaces: the study's own actions module, imported in
// the page from where the page loaded it, gives the file and the work a gesture leaves, and the shell's watched state
// keeps and restores the walk's place. A part is seen drawn by a screenshot of its box with its markings on and off; an
// edit undone is compared by a snapshot of the page's words (page_snapshot); a held Ctrl+Z is a loop of clicks a frame
// apart in the page; and a leak is read from the browser's own counts of nodes and listeners over CDP (page_counts,
// detached_nodes). What the study's states.json names stands in for what its page reaches off the site. The rest
// opens and acts through the world.
import fs from "node:fs";
import path from "node:path";
import { standIn, fromScratch, startAgain, idle, frames } from "./world.mjs";
import { SOFTWARE_3D } from "./engine.mjs";
import { look } from "./explore/page_look.mjs";
import { snapshot, differ } from "./instruments/page_snapshot.mjs";
import { cdpOf, metrics, REST } from "./instruments/page_counts.mjs";
import { detached, grown } from "./instruments/detached_nodes.mjs";
import { studyDir } from "./repo_file.mjs";

const [CASE, study, answers, studies, rootDir, file] = process.argv.slice(2);
const { open, check, done } = await standIn({ answers, studies, rootDir });
const dir = studyDir(path.join(import.meta.dirname, ".."), study);
// what the study's states.json says stands in for what its page reaches off the site
const { standIn: own } = JSON.parse(fs.readFileSync(path.join(dir, "states.json"), "utf8"));
const stood = own ? await import(path.join(dir, own)) : {};
// a window tall enough for a study's whole task, so that no control of it is scrolled out of reach
const page = await open(true, { id: study, viewport: { width: 1400, height: 1500 }, scale: SOFTWARE_3D.deviceScaleFactor, seed: { ...stood.seed }, prepare: stood.prepare, study: { stage: "Develop", groundTruth: { areas: CASE === "walk" ? 2 : 4 } } });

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
    await page.click(next.key); await idle(page);
    if (await can("undo")) return next.text;
  }
  return null;
};
// every edit taken back, or made again, by the buttons: a key goes to a text field where the task left the caret in one
const all = async (what) => {
  for (let left = 10; await can(what); left--) {
    if (!left) throw new Error(`${what} never comes to its end`);
    await page.click(`#gt-${what}`); await idle(page);
  }
};

// where the walk stands, kept in the page (a study's own state may hold what does not cross to the driver), and gone back to
const keepPlace = () => page.evaluate(() => { const s = shellForTests.watched.get(); window.placeKept = { task: s.ui.task, selected: s.ui.selected, area: s.ui.area, ...s.study }; });
const home = async () => { await page.evaluate(() => shellForTests.watched.set(window.placeKept)); await rest(); };
// what a gesture leaves: the file the model would be saved as with the work on it, the panels' words, the walk's place
const read = () => page.evaluate(() => {
  const G = window.studysActions, m = shellForTests.watched.get().model;
  const sorted = (v) => v instanceof Map ? sorted(Object.fromEntries(v)) : v instanceof Set ? [...v].map(sorted) : Array.isArray(v) ? v.map(sorted)
    : v && typeof v === "object" ? Object.fromEntries(Object.keys(v).sort().map((k) => [k, sorted(v[k])])) : v;
  return { file: JSON.stringify(sorted({ doc: G.document(m), work: G.work(m) })), at: JSON.stringify(shellForTests.tasks.current()),
    summary: document.querySelector("#summary-box").innerText.replace(/\s+/g, " "), progress: G.progress(m), final: G.final(m), save: document.querySelector("#gt-submit").dataset.state,
    undone: [...document.querySelectorAll('#gt-tasks > li:not([data-task="submit"], .done)')].map((l) => l.innerText.trim()) };
});
const buttons = async () => (await look(page)).controls.filter((c) => c.ids.includes("tasks-box") && c.tag === "button" && !c.disabled && c.reachable && !/^#gt-(submit|undo|redo)$/.test(c.key));
const menu = async (at) => {
  await page.mouse.click(...at, { button: "right" }); await idle(page);
  return page.evaluate(() => { const m = document.querySelector("#point-menu"); return m.hidden ? [] : [...m.querySelectorAll(".item")].map((i) => ({ says: i.innerText.trim(), off: i.disabled || i.getAttribute("aria-disabled") === "true" })); });
};
// a control as a person finds it: one gone or off by then is not pressed
const press = async (sel) => {
  const b = page.locator(sel);
  if (await b.isVisible() && await b.isEnabled()) { await b.click(); await idle(page); }
};
// the study run on its sample, its walk's place kept, and what that left
const begin = async () => {
  await opened(); await run(); await rest();
  await page.evaluate(async (id) => {
    const at = performance.getEntriesByType("resource").map((r) => r.name).find((n) => new URL(n).pathname.endsWith(`/${id}/web/model/gt_actions.js`));
    window.studysActions = await import(at);
  }, study);
  await keepPlace();
  const start = await read();
  await check(!(await can("undo")) && !start.final, "a run alone leaves nothing to undo, and is no finished ground truth");
  return start;
};

const CASES = {
  async parts() {
    await opened();
    // the study's own page module, the one the page loaded
    const parts = await page.evaluate(async (id) => {
      const at = performance.getEntriesByType("resource").map((r) => r.name).find((n) => new URL(n).pathname.endsWith(`/${id}/web/${id}.js`));
      return Object.keys((await import(at)).parts);
    }, study);
    await run(); await rest();
    const now = await look(page);
    const inside = (box) => now.controls.filter((c) => c.ids.includes(box));
    const panel = (box) => page.evaluate((box) => {
      const el = document.querySelector(box), own = el?.querySelector("[data-study-panel]");
      const r = own?.getBoundingClientRect();
      return { shown: !!el?.checkVisibility() && !!own?.checkVisibility(), wide: r?.width ?? 0, text: el?.innerText.trim() ?? "" };
    }, box);
    // a part is shown by the place the shell mounts it in
    const SHOWN = {
      "summary-box": async () => { const p = await panel("#summary-box"); return p.shown && p.wide > 0 && p.text.length > "Summary".length; },
      "ground-truth-tasks": async () => { const p = await panel("#tasks-box"); return p.shown && p.wide > 0 && inside("tasks-box").some((c) => !c.disabled && !c.ids.includes("gt-submit")); },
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
      // its order and painter show in the channels listed, more than one of them
      "channel-display": async () => (await page.evaluate(() => shellForTests.page.get("image").channels?.length ?? 0)) > 0,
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

    const before = await snapshot(page);
    const key = await edit();
    await check(!!key, "a control of the task on show makes an edit");
    await rest(); const edited = await snapshot(page);
    await all("undo"); await rest();
    // where the walk went and what it offers to redo are not the model's: the panels' own words are compared
    const words = (lines) => lines.filter((l) => /#summary-box/.test(l) && / text=/.test(l));
    const back = differ(words(before), words(await snapshot(page)));
    await check(!back.length, "undone, the summary is as it was", back);
    await check(await can("redo"), "the edit undone can be redone");
    await all("redo"); await rest();
    const again = differ(words(edited), words(await snapshot(page)));
    await check(!again.length, "redone, it is as the edit left it", again);
  },

  async gestures() {
    const start = await begin();
    // a gesture from where the run left the page, then the same again; both taken back
    let edits = 0;
    const gesture = async (name, act) => {
      await act(); await page.keyboard.press("Escape"); await rest();
      const once = await read(), did = await can("undo");
      if ((once.file !== start.file) !== did) await check(false, `${name}: what changes the file can be undone, and nothing else`, { did, at: once.at });
      if (!did) { await home(); return once; }
      edits++;
      await all("undo"); await rest(); const back = await read();
      if (back.file !== start.file || back.summary !== start.summary) await check(false, `${name}: undone, the file and the summary are as they were`, [start.summary, back.summary]);
      await all("redo"); await rest(); const again = await read();
      if (again.file !== once.file || again.summary !== once.summary) await check(false, `${name}: redone, they are as it left them`, [once.summary, again.summary]);
      await home(); await act(); await page.keyboard.press("Escape"); await all("undo"); await home();
      if ((await read()).file !== start.file) await check(false, `${name}: done twice, both are taken back`);
      return once;
    };
    const offered = await buttons();
    for (const b of offered) await gesture(`the button ${b.text || b.key}`, () => press(b.key));
    await check(edits > 0, `each of the ${offered.length} buttons of the task on show is taken back and made again, ${edits} of them edits`);

    const v = await page.locator("#view").boundingBox(), seen = new Set();
    const PLACES = [[0.5, 0.5], [0.25, 0.25], [0.75, 0.25], [0.25, 0.75], [0.75, 0.75]].map(([fx, fy]) => [v.x + v.width * fx, v.y + v.height * fy]);
    for (const at of PLACES) {
      const items = await menu(at);
      await page.keyboard.press("Escape"); await idle(page);
      for (const { says, off } of items) {
        const kind = says.replace(/[#\d][\d.,]*/g, "#");
        if (off || seen.has(kind)) continue;
        seen.add(kind);
        await gesture(`the menu's ${says}`, async () => {
          const k = (await menu(at)).findIndex((i) => i.says === says && !i.off);
          if (k >= 0) { await page.locator("#point-menu .item").nth(k).click(); await idle(page); }
        });
      }
    }
    await check(seen.size > 0, "and each item of the menu over the image", [...seen]);

    // a key does what its control does, at once or, where the key asks first, pressed again
    const { actions } = JSON.parse(fs.readFileSync(path.join(dir, "study.json"), "utf8"));
    let keys = 0;
    for (const a of actions.filter((a) => a.control)) {
      const on = await page.evaluate((s) => { const e = document.querySelector(s); return !!e?.checkVisibility() && !e.disabled; }, a.control);
      const byKeyboard = async () => { await page.evaluate(() => document.activeElement?.blur()); await page.keyboard.press(a.keys[0].replace(/^Ctrl\+/, "Control+")); await idle(page); };
      let byKey = await gesture(`the key ${a.keys[0]}`, byKeyboard);
      if (!on) { if (byKey.file !== start.file) await check(false, `the key ${a.keys[0]} does nothing while ${a.control} is off`); continue; }
      const byControl = await gesture(a.control, () => press(a.control));
      const asks = byKey.file === start.file && byKey.at === start.at && byControl.file !== start.file;
      if (asks) byKey = await gesture(`the key ${a.keys[0]} pressed twice`, async () => { await byKeyboard(); await byKeyboard(); });
      if (byKey.file !== byControl.file || byKey.at !== byControl.at) await check(false, `the key ${a.keys[0]} does what ${a.control} does`, [byKey.at, byControl.at]);
      keys++;
    }
    await check(keys > 0, `and each key does what its control does, ${keys} of them`);

    await press("#edit-mode"); await rest();
    const changed = async (name) => { if ((await read()).file !== start.file || await can("undo")) await check(false, `${name} changes nothing in view mode`); };
    for (const b of await buttons()) { await press(b.key); await changed(`the button ${b.text || b.key}`); }
    for (const at of PLACES) {
      for (let k = 0; k < (await menu(at)).length; k++) {
        const item = page.locator("#point-menu .item").nth(k), says = await item.innerText();
        if (await item.isEnabled()) { await item.click(); await idle(page); await changed(`the menu's ${says}`); }
      }
      await page.keyboard.press("Escape"); await idle(page);
      await page.mouse.click(...at); await idle(page); await changed("a click on the image");
    }
    for (const a of actions) { await page.keyboard.press(a.keys[0].replace(/^Ctrl\+/, "Control+")); await idle(page); await changed(`the key ${a.keys[0]}`); }
    await check(true, "in view mode no button, menu item, click or key changes the file");
  },

  async walk() {
    const start = await begin();
    // the walk: an answer changes the file and brings the ground truth nearer to whole or moves the walk on; what
    // changes the file and does neither is a tool, taken back
    const saves = async (now) => { if (!["todo", "part"].includes(now.save) || now.final) await check(now.final && now.save === "done", `Save says how finished the ground truth is, at ${now.at}`, { save: now.save, final: now.final }); };
    await saves(start);
    const left = new Set(), answered = [], STEPS = 150;
    let now = await read();
    for (let n = 0; !now.final; n++) {
      if (n > STEPS) throw new Error(`the walk is at ${now.at} after ${STEPS} steps`);
      await keepPlace();
      let took = null, on = null;
      // what answered a step before is tried first
      for (const b of (await buttons()).sort((a, b) => answered.lastIndexOf(b.key) - answered.lastIndexOf(a.key))) {
        // a verdict already given is taken back by its own button
        if (left.has(now.at + b.key) || await page.locator(b.key).getAttribute("aria-pressed") === "true") continue;
        await press(b.key);
        const then = await read();
        if (then.progress < now.progress) await check(false, `${b.text} at ${now.at} takes the ground truth further from whole`, [now.progress, then.progress]);
        if (then.file !== now.file && (then.progress > now.progress || then.at !== now.at)) { took = then; answered.push(b.key); break; }
        if (then.file === now.file && then.at !== now.at) on = b;
        while ((await read()).file !== now.file) await press("#gt-undo");
        await home();
      }
      // no answer here: the last control that moves the walk, each once from each step
      if (!took && on) { left.add(now.at + on.key); await press(on.key); took = await read(); }
      if (!took) { await check(false, "a control of each step's task answers it or leaves it", now.at); break; }
      now = took;
      await saves(now);
    }
    await rest(); const whole = await read();
    await check(whole.final && whole.progress === 1 && !whole.undone.length, `the ${answered.length} answers of its walk make the ground truth whole, every task done`, { progress: whole.progress, undone: whole.undone });
    // one after another a frame apart, as a held Ctrl+Z does, and looked at once it is at rest
    const every = async (what) => {
      await page.evaluate(async (what) => {
        const b = document.querySelector(`#gt-${what}`);
        while (!b.disabled) { b.click(); await new Promise(requestAnimationFrame); }
      }, what);
      await rest(); return read();
    };
    const back = await every("undo"), again = await every("redo");
    await check(back.file === start.file && back.summary === start.summary, "all of them undone, it is the run's again", [start.summary, back.summary]);
    await check(again.file === whole.file && again.summary === whole.summary, "and redone, whole again", [whole.summary, again.summary]);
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
      "an edit undone and made again": async () => { await all("undo"); await all("redo"); },
      "the analysis started again": () => startAgain(page, "#run"),
      "the image opened again": async () => { await page.evaluate(() => document.querySelector("#unload").click()); await page.waitForFunction(() => !shellForTests.page.get("image")); await opened(); await run(); },
      "another study and back": async () => { await to("viewer"); await to(study); },
    };
    await opened(); await run();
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
await done(0);
