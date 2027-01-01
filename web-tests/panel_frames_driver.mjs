// A study's panels, each in a frame of its own (req/shell/study/sandbox/panels), on the study page with TestStudy: neither
// is in the page; each is as tall as what is in it; the page's theme, keys and focus reach into them; the tasks' panel
// stands under the open task's row and is never loaded again; and what a panel asks of the page (hover help, a menu, a
// part of the image, an upload) comes as far as it may; a swipe over the image, the study's settings and the keys it kept
// before; and a key pressed before the last one's work is done.
//   node web-tests/panel_frames_driver.mjs ANSWERS STUDIES ROOT_DIR IMAGE
// How it works: TestStudy's study.json is served with an action on a control of its tasks' panel, and its tasks' module
// with a few lines more, which use what the page gives a panel; the sandbox and the page are the site's own.
import path from "node:path";
import { check, download, expecting, folderImages, frames, keptOn, fromScratch, holdImages, idle, look, openFromDrive, panel, standIn, testStudyFile, until, untilModeled } from "./world.mjs";
import { look as seenBy } from "./explore/page_look.mjs";
import { perform } from "./explore/actions.mjs";

const [answers, studies, rootDir, image] = process.argv.slice(2);
const { w, ROOT, root, studyFile, open, deviceOf, done } = await standIn({ answers, studies, rootDir, rooted: true });
const DATA = w.of(ROOT).folder("Data").public().id;
holdImages(w.of(DATA), [image]);
studyFile({ folders: [DATA] });
root.indexes(folderImages(w.driveFiles(), DATA));

const SAID = "a <b>bold</b> word & <img src=x>";
const MORE = `
export function mount(shell) {
  mounted(shell);
  globalThis.counted = shell.tasks.count;
  document.body.append(shell.nodeOf(shell.html\`<p id="more" data-help="\${${JSON.stringify(SAID)}}">more <canvas width="8" height="8"></canvas></p>\`), shell.nodeOf(shell.html\`<p id="held">held</p>\`));
  const held = shell.$("#held");
  // as a press that would select text is stopped, which keeps the press from moving the focus into the frame too
  held.onpointerdown = (e) => { e.preventDefault(); held.dataset.said = "held"; shell.drag(held, e, { move() {}, drop() { held.dataset.said = "dropped"; }, cancel() { held.dataset.said = "canceled"; } }); };
  shell.$("#more").oncontextmenu = (e) => {
    e.preventDefault();
    shell.menu({ x: e.clientX, y: e.clientY }, e.altKey ? [{ note: "only a note" }] : [{ label: ${JSON.stringify(SAID)}, run() { shell.$("#more").dataset.chosen = "yes"; } }, { label: "Never", why: "not here" }, { note: "a note" }]);
  };
  shell.$("#more").onclick = async () => {
    const part = await shell.crop([12, 12, 16, 16], { w: 8, h: 8 });
    shell.$("#more canvas").getContext("2d").drawImage(part, 0, 0);
    shell.$("#more").dataset.drawn = "yes";
  };
  document.body.append(shell.nodeOf(shell.html\`<p id="extras"><button id="slow" type="button">Slow</button><button id="then" type="button" hidden>Then</button><button id="still" type="button">Still</button><button id="set" type="button">Set</button></p>\`));
  const says = document.body.dataset;
  says.settings = JSON.stringify(shell.settings?.get() ?? null);
  // what it can press next comes only once the page has answered
  shell.$("#slow").onclick = () => { shell.$("#then").hidden = true; shell.work.during(shell.crop([0, 0, 4, 4], { w: 4, h: 4 }).then(() => shell.crop([0, 0, 4, 4], { w: 4, h: 4 })).then(() => { shell.$("#then").hidden = false; })); };
  shell.$("#then").onclick = () => { says.then = String(+(says.then ?? 0) + 1); shell.$("#then").hidden = true; };
  shell.$("#still").onclick = () => shell.tasks.areas.current([0, 0, 8, 8], 0.6, { still: true });
  shell.$("#set").onclick = () => shell.settings?.set({ wide: true });
  // the walk's tools, on the open task's row: what was pressed is kept, and the options are open or shut as the page asks
  const did = (what) => { says.did = [says.did, what].filter(Boolean).join(); };
  globalThis.tooled = (tools) => shell.tasks.tools(tools, { back: () => did("back"), skip: () => did("skip"), option: did,
    options: (open) => { did(open ? "open" : "shut"); globalThis.tooled({ ...tools, options: { ...tools.options, open } }); } });
}`;
const tasksModule = testStudyFile("web/ground-truth-tasks/tasks.js").replace("    go,\n  });", "    go, swipe: (dir) => { document.body.dataset.swiped = (document.body.dataset.swiped ?? '') + dir; },\n  });")
  .replace('empty: "Count first." }', 'empty: "Count first.", fromStore: true }').replace("export function mount(shell)", "function mounted(shell)") + MORE;
const COUNTS = `
export function mount(shell) {
  mounted(shell);
  const w = shell.watched, more = document.createElement("p");
  more.id = "counts";
  document.body.append(more);
  w.watch("edits", (s) => s.edits, (n) => { more.dataset.edits = JSON.stringify(n); });
  w.watch("shell's", (s) => s.page, ({ toggles, choices, mask }) => { more.dataset.toggles = JSON.stringify(toggles); more.dataset.choices = JSON.stringify(choices); more.dataset.counted = JSON.stringify([[2, 2], [9, 9], [20, 20]].map(([x, y]) => shell.isCounted(mask, x, y))); }, { same: w.shallow });
  w.watch("algorithm's", (s) => s.page.algorithm, (a) => { more.dataset.algorithm = a?.key ?? ""; });
  shell.tables.set([{ key: "points", label: "Points", suffix: "_points.csv", head: () => ["n", "said"], rows: () => [[1, 'a, "b"'], [2, null]] }, { key: "own", label: "Own", suffix: "_own.csv", linked: true, head: () => ["n"], rows: () => [[1]] }]);
  const save = document.createElement("button");
  save.id = "save-points"; save.textContent = "Points"; save.onclick = () => shell.tables.save(save.dataset.of ?? "points");
  document.body.append(save);
}`;
const summaryModule = testStudyFile("web/summary-box/summary.js").replace("export function mount(shell)", "function mounted(shell)").replace('"page.image"]', '"page.image", "edits", "page.toggles", "page.choices", "page.mask", "page.algorithm"]') + COUNTS;
const actions = [{ id: "add", label: "Add", keys: ["KeyA"], control: "#fx-add", legend: true },
  { id: "slow", keys: ["KeyG"], control: "#slow" }, { id: "then", keys: ["Space"], control: "#then" }, { id: "back", keys: ["Backspace"], control: "#task-back" }];
const modelMenu = [{ kind: "toggle", key: "fx-show-marks", label: "Marks" },
  { kind: "choice", key: "fx-side", value: "all", options: [{ value: "all", label: "All" }, { value: "near", label: "Near" }] },
  { kind: "group", when: { "fx-side": ["near"] }, items: [{ kind: "range", key: "fx-reach", label: "Reach", min: 0, max: 20, value: 5, readout: true, unit: "% wide" }] }];
const served = (module) => (d) => { d.withStudy("teststudy", { actions, modelMenu }); d.servesTestStudyFile("web/ground-truth-tasks/tasks.js", module); d.servesTestStudyFile("web/summary-box/summary.js", summaryModule); };

const page = await open(true, { arranging: served(tasksModule) }), tasks = panel(page, "tasks"), summary = panel(page, "summary");
await openFromDrive(page, image, { in: DATA });
await until(page, () => !!window.shellForTests?.page.get("image"));
await fromScratch(page, "#run");
await untilModeled(page, "teststudy");
await idle(page);
const marks = () => look(page, () => window.shellForTests?.watched?.get().model?.marks.length);
const frameOf = (which) => look(page, (which) => { const r = document.querySelector(`#${which}-panel iframe`).getBoundingClientRect(); return { top: r.top, bottom: r.bottom, left: r.left, right: r.right, height: r.height }; }, which);

const escListed = () => look(page, () => !document.querySelector("#esc-key").closest(".key-row").hidden);

const settingsRows = async (page) => {
  await page.click("#user-menu summary"); await page.click("#open-settings");
  await until(page, () => document.querySelector("#settings-dlg").open);
  const rows = await look(page, () => [...document.querySelectorAll('#settings-dlg input')].filter((i) => /toggles-of:|teststudy/.test(i.name + i.value)).map((i) => i.closest("label").textContent.trim()));
  await page.click("#settings-cancel");
  return rows;
};

// ---- a frame each, and none of the study in the page
{
  const inPage = await look(page, () => ["#fx-check", "#fx-result", "#fx-sum", "#fx-add"].filter((s) => document.querySelector(s)));
  check(!inPage.length, "no element of a panel is in the page", inPage);
  check(await tasks.isVisible("#fx-check") && !await tasks.$("#fx-sum"), "the tasks' panel shows in its frame, and the summary's is not in it");
  await until(summary, () => /pixels/.test(document.querySelector("#fx-sum").textContent));
  check(await summary.isVisible("#fx-sum"), "the summary's shows in its own");
  check(await look(page, () => !document.querySelector("#summary-dl, #summary-download")?.hidden), "and its numbers can be downloaded");
}
// ---- a drag in a panel is let go by Escape, whatever of the page had the keyboard
{
  await page.focus("#edit-mode");
  const { x, y, width, height } = await (await tasks.$("#held")).boundingBox();
  await page.mouse.move(x + width / 2, y + height / 2);
  await page.mouse.down();
  await page.mouse.move(x + width / 2 + 5, y + height / 2);
  await until(tasks, () => document.querySelector("#held").dataset.said === "held");
  await frames(page, 3);
  check(await escListed(), "while it can be given up, the keys legend lists Esc");
  await page.keyboard.press("Escape");
  await page.mouse.up();
  await until(tasks, () => document.querySelector("#held").dataset.said !== "held");
  const said = await look(tasks, () => document.querySelector("#held").dataset.said);
  check(said === "canceled", "Escape in the middle of a panel's drag cancels it", said);
  await frames(page, 3);
  check(!await escListed(), "and no longer once it is");
}
// ---- the Model menu's toggles and the summary's mask reach a panel, and its table is read as it is saved
{
  const said = (key) => look(summary, (key) => JSON.parse(document.querySelector("#counts").dataset[key]), key);
  check(await look(summary, () => document.querySelector("#counts").dataset.algorithm) === "above", "a panel is told the algorithm chosen", await look(summary, () => ({ ...document.querySelector("#counts").dataset })));
  check(await said("toggles").then((t) => t["fx-show-marks"]) === true, "a panel is told the Model menu's toggles");
  check(JSON.stringify(await said("counted")) === "[true,true,true]", "and with no mask it counts everywhere", await said("counted"));
  await page.click("#model summary");
  await page.click("#fx-show-marks");
  await until(summary, () => JSON.parse(document.querySelector("#counts").dataset.toggles)["fx-show-marks"] === false);
  check(JSON.stringify(JSON.parse((await keptOn(page)).local["rauntruth-model-toggles"])) === '{"teststudy":{"fx-show-marks":false}}', "one turned off is told, and kept for the study");
  // its choices and its slider are told too, one that waits on a choice shown while that is made
  const reach = () => look(page, () => { const s = document.querySelector("#fx-reach"); return { shown: s.checkVisibility(), says: document.querySelector("#fx-reach-o").value }; });
  const first = { told: await said("choices"), ...await reach() };
  check(JSON.stringify(first) === '{"told":{"fx-side":"all","fx-reach":5},"shown":false,"says":"5% wide"}', "a panel is told what the menu's choices are at, a slider hidden while the choice it waits on is another", first);
  await page.click('#fx-side [data-v="near"]');
  await page.fill("#fx-reach", "7");
  await until(summary, () => JSON.parse(document.querySelector("#counts").dataset.choices)["fx-reach"] === 7);
  const then = { told: await said("choices"), ...await reach() };
  check(JSON.stringify(then) === '{"told":{"fx-side":"near","fx-reach":7},"shown":true,"says":"7% wide"}', "a choice made shows it, and both are told as they change", then);
  await page.keyboard.press("Escape");
  const saved = await download(page, async () => { await page.click("#analysis-dl"); await page.click('#analysis-dl-menu [data-key="points"]'); });
  check(saved.text === 'n,said\n1,"a, ""b"""\n2,' && saved.name.endsWith("_points.csv"), "a panel's own table is saved as a CSV", saved);
  const own = await download(page, () => summary.locator("#save-points").click());
  check(own.text === saved.text && own.name === saved.name, "and by the panel's own link to it", own);
  await summary.locator("#save-points").evaluate((b) => { b.dataset.of = "own"; });
  const linked = await download(page, () => summary.locator("#save-points").click());
  await page.click("#analysis-dl");
  const listed = await look(page, () => [...document.querySelectorAll("#analysis-dl-menu .item")].map((b) => b.dataset.key));
  await page.keyboard.press("Escape");
  check(linked.text === "n\n1" && listed.includes("points") && !listed.includes("own"), "one it alone links to is saved so, and not listed with the analysis", { linked, listed });
}
// ---- as tall as what is in it
const fits = () => look(tasks, () => ({ frame: innerHeight, body: Math.ceil(document.body.getBoundingClientRect().height), scrolls: document.scrollingElement.scrollHeight > innerHeight }));
{
  const was = await frameOf("tasks"), at = await fits();
  check(at.frame === at.body && !at.scrolls && was.height === at.frame, "the panel is as tall as its content, and scrolls nothing", { was, at });
  await tasks.evaluate(() => { document.querySelector("#more").style.height = "300px"; });
  await until(page, (h) => document.querySelector("#tasks-panel iframe").getBoundingClientRect().height > h, was.height + 100);
  check(!(await fits()).scrolls, "grown, its frame grows with it");
  await tasks.evaluate(() => { document.querySelector("#more").style.height = ""; });
  await until(page, (h) => document.querySelector("#tasks-panel iframe").getBoundingClientRect().height === h, was.height);
}
// ---- in the page's theme
{
  const colours = () => { const s = getComputedStyle(document.body); return `${s.color} ${getComputedStyle(document.documentElement).getPropertyValue("--look-fx-mark").trim()}`; };
  const was = await look(page, colours);
  check(await look(tasks, colours) === was, "the panel is in the page's colours, and the study's", was);
  await page.click("#theme");
  const now = await look(page, colours);
  await idle(page);
  check(now !== was && await look(tasks, colours) === now && await look(summary, colours) === now, "a change of theme reaches both", { was, now });
}
// ---- the keyboard, wherever the focus is
{
  await look(page, () => document.activeElement?.blur());
  const n = await marks(), counted = () => look(summary, () => JSON.parse(document.querySelector("#counts").dataset.edits)), edits = await counted();
  check(await look(page, () => !document.querySelector("#key-add").closest(".key-row").hidden), "the action on a control of the panel's is in the legend");
  check(await tasks.textContent("#fx-add kbd") === "A", "and its key on the control");
  check(await tasks.evaluate(() => !document.querySelector("#fx-add kbd").checkVisibility()), "drawn there no more than on the page's own buttons");
  await page.keyboard.press("a");
  await until(page, (n) => window.shellForTests?.watched?.get().model?.marks.length === n + 1, n);
  await tasks.focus("#fx-add");
  check(await look(page, () => document.activeElement.localName === "iframe"), "the keyboard is in the panel");
  await page.keyboard.press("a");
  await until(page, (n) => window.shellForTests?.watched?.get().model?.marks.length === n + 2, n);
  check(await marks() === n + 2, "the study's key acts from the page and from the panel, once each");
  await idle(page);
  check(await counted() === edits + 2, "a panel is told how many edits there are", { edits, now: await counted() });
  const shown = () => look(page, () => window.shellForTests.page.get("modelShown"));
  await page.keyboard.down("w");
  await until(page, () => !window.shellForTests.page.get("modelShown"));
  await page.keyboard.up("w");
  await until(page, () => window.shellForTests.page.get("modelShown"));
  check(await shown(), "the page's own key is held and let go of with the keyboard in the panel");
}
// ---- a control's key is told to those who cannot see it, and drawn on no control, as on the page
{
  const k = await look(tasks, () => { const c = document.querySelector("#slow"), k = c.querySelector("kbd.key-on"); return { told: c.getAttribute("aria-keyshortcuts"), words: k?.textContent, drawn: !!k?.checkVisibility() }; });
  check(k.told === "G" && k.words === "G" && !k.drawn, "a button of a panel shows no keycap, as none of the page's does", k);
}
// ---- a key pressed before the last one's work is done acts on what that leaves, wherever the keyboard is
{
  const thens = () => look(tasks, () => +(document.body.dataset.then ?? 0));
  for (const [where, k] of [["the page", 1], ["the panel", 2]]) {
    if (k === 2) await tasks.focus("#slow"); else await look(page, () => document.activeElement?.blur());
    await Promise.all([page.keyboard.press("g"), page.keyboard.press("Space")]);
    await idle(page);
    check(await thens() === k, `with the keyboard in ${where}, two keys struck at once both act, in turn`, await thens());
  }
  await page.keyboard.press("Space");
  await idle(page);
  check(await thens() === 2, "one with nothing under way and nothing to press does nothing", await thens());
}
// ---- the image swiped sideways, and the tile worked in named without moving the view
{
  const v = await look(page, () => { const r = document.querySelector("#scroller").getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2]; });
  await page.mouse.move(...v);
  await page.mouse.wheel(120, 0);
  await idle(page);
  check(await look(tasks, () => document.body.dataset.swiped) === "1", "a sideways swipe over the image reaches the tasks' panel", await look(tasks, () => document.body.dataset.swiped));
  const zoom = () => look(page, () => window.st.zoom), was = await zoom();
  await tasks.click("#still");
  await idle(page);
  check(await zoom() === was, "a tile named as the one worked in leaves the view as it is", [was, await zoom()]);
  await page.keyboard.press("t");
  await idle(page);
  check(await zoom() > was, "until T frames it", [was, await zoom()]);
  await page.keyboard.press("t");
  await tasks.evaluate(() => document.querySelector("#still").remove());
}
// ---- under the open task's row, never loaded again
{
  await tasks.evaluate(() => { window.here = true; });
  const place = () => look(page, () => {
    const r = (e) => e.getBoundingClientRect(), row = document.querySelector("#gt-tasks > li.now");
    return { open: row?.dataset.task, under: r(document.querySelector("#tasks-panel")).top - r(row).bottom, head: r(document.querySelector("#tasks-panel")).top - r(row?.querySelector(".task-head")).bottom, above: r(document.querySelector('#gt-tasks > li[data-task="submit"]')).top - r(document.querySelector("#tasks-panel")).bottom };
  });
  for (const key of ["marks", "check"]) {
    await page.click(`#gt-bar > [data-task="${key}"]`);
    await until(page, (key) => document.querySelector("#gt-tasks > li.now")?.dataset.task === key, key);
    const at = await place();
    check(Math.abs(at.under) <= 1 && Math.abs(at.head) <= 1 && at.above >= -1, `with ${key} open the panel is right under its row, over Update Common Model`, at);
  }
  // a later task done keeps its row, which the open one's panel stands over
  await tasks.evaluate(() => globalThis.counted("marks", 1, 1, true));
  await until(page, () => document.querySelector('#gt-tasks > li[data-task="marks"]').matches(".done"));
  await idle(page);
  const at = await place(), marksTop = await look(page, () => document.querySelector('#gt-tasks > li[data-task="marks"]').getBoundingClientRect().top - document.querySelector("#tasks-panel").getBoundingClientRect().bottom);
  check(at.open === "check" && Math.abs(at.under) <= 1 && marksTop >= -1, "a later task that is done stands under the open one's panel", { at, marksTop });
  check(await tasks.evaluate(() => window.here === true), "and it was not loaded again");
}
// ---- Back, Skip and the options' cogwheel, drawn by the page in the open task's row as the study says
{
  const tools = () => look(page, () => {
    const at = document.querySelector("#gt-tasks > li.now .task-head"), seen = (id) => { const b = at?.querySelector(id); return b?.checkVisibility() ? { on: !b.disabled, help: b.dataset.help, words: b.firstChild?.data?.trim() ?? "", open: b.getAttribute("aria-expanded") } : null; };
    return { back: seen("#task-back"), skip: seen("#task-skip"), options: seen("#task-options"), of: at?.closest("li").dataset.task, every: document.querySelectorAll("#task-back, #task-skip, #task-options").length };
  });
  const tooled = async (t) => { await look(tasks, (t) => globalThis.tooled(t), t); await idle(page); };
  const did = async () => { await idle(page); return look(tasks, () => { const was = document.body.dataset.did ?? ""; document.body.dataset.did = ""; return was; }); };
  check(!(await tools()).every, "a study that says none has no tools on its row", await tools());
  await tooled({ back: false, skip: true, options: { open: false, title: "The mark's options" } });
  let t = await tools();
  check(t.back && !t.back.on && t.back.words === "‹ Back" && t.back.help === "The one you were on before, to change your mind"
    && t.skip?.on && t.skip.words === "Skip ›" && t.skip.help === "The next one, leaving this one for later"
    && t.options?.on && t.options.help === "The mark's options" && t.options.open === "false", "Back, off with nothing before; Skip; and the cogwheel, its help in the study's words, stand in the open task's row", t);
  const line = await look(page, () => { const r = (s) => document.querySelector(`#gt-tasks > li.now ${s}`).getBoundingClientRect(), mid = (b) => b.top + b.height / 2; return { left: [".t", "#task-options", "#task-back", "#task-skip"].map((s) => r(s).left), apart: Math.max(...["#task-options", "#task-back", "#task-skip"].map((s) => Math.abs(mid(r(s)) - mid(r(".t"))))) }; });
  check(line.left.every((x, k) => !k || x > line.left[k - 1]) && line.apart <= 1, "on one line with its name, in that order", line);
  await page.click("#task-skip");
  check(await did() === "skip", "a press on Skip is told to the panel");
  await tooled({ back: true, skip: false, options: { open: false, title: "The mark's options" } });
  t = await tools();
  check(t.back.on && !t.skip.on, "each on and off as the study says", t);
  await page.keyboard.press("Backspace");
  check(await did() === "back", "its key presses Back, the page's button");
  await tasks.focus("#fx-add");
  await page.keyboard.press("Backspace");
  check(await did() === "back", "and with the keyboard in the panel, once");
  await page.click("#task-options");
  check(await did() === "open" && (await tools()).options.open === "true", "the cogwheel asks the panel to open its options, and says they are");
  await page.click("#task-options");
  check(await did() === "shut" && (await tools()).options.open === "false", "and again to shut them");
  for (const [how, away] of [["a press elsewhere on the page", () => page.mouse.click(700, 300)], ["Escape", () => page.keyboard.press("Escape")]]) {
    await page.click("#task-options"); await did();
    await tasks.click("#held");
    check(await did() === "", "a press in the panel leaves them for the panel to shut");
    await away();
    check(await did() === "shut", `${how} shuts them`);
  }
  // options that are a menu, which a frame could not open past its edge, are the page's to show
  await tooled({ back: true, options: { title: "What else", menu: [{ key: "undo", label: "Take it <i>back</i>" }] } });
  const menu = () => look(page, () => { const b = document.querySelector("#task-options"), m = document.querySelector("#panel-menu"), r = b.getBoundingClientRect(), at = m.getBoundingClientRect(); return { kind: b.getAttribute("aria-haspopup"), open: !m.hidden, says: m.textContent, by: Math.hypot(at.left - r.left, at.top - r.bottom) < 40 }; });
  await page.click("#task-options");
  check(JSON.stringify(await menu()) === JSON.stringify({ kind: "menu", open: true, says: "Take it <i>back</i>", by: true }) && await did() === "", "options said as a menu are opened by the page under the cogwheel, as words", await menu());
  await page.click("#panel-menu .item");
  check(await did() === "undo" && !(await menu()).open, "and the one chosen is told to the panel");
  await tooled({ back: true, skip: false, options: { open: false, title: "The mark's options" } });
  check((await menu()).kind === null, "options of the panel's own are no menu", await menu());
  await page.click('#gt-bar > [data-task="marks"]');
  await until(page, () => document.querySelector("#gt-tasks > li.now")?.dataset.task === "marks");
  t = await tools();
  check(t.of === "marks" && t.back && t.skip && t.every === 3, "another task open, they stand in its row", t);
  await tooled({ skip: true });
  t = await tools();
  check(!t.back && t.skip && !t.options, "what the study does not name is not there", t);
  await tooled(null);
  t = await tools();
  check(!t.back && !t.skip && !t.options, "and none of them once it says none", t);
}
// ---- help and a menu, drawn by the page as the words they are
{
  await tasks.hover("#more");
  await until(page, () => !document.querySelector("#tip").hidden);
  const f = await frameOf("tasks"), at = await look(page, () => { const t = document.querySelector("#tip"), r = t.getBoundingClientRect(); return { text: t.textContent, kids: t.childElementCount, left: r.left, top: r.top }; });
  check(at.text === SAID && !at.kids, "the panel's help is in the page's box, as plain text", at);
  check(at.left >= f.left && at.top >= f.top - 40 && at.top <= f.bottom + 40, "beside what it is of", { f, at });
  await page.mouse.move(700, 300);
  await until(page, () => document.querySelector("#tip").hidden);
  await tasks.click("#more", { button: "right" });
  const items = await look(page, () => ({ open: !document.querySelector("#panel-menu").hidden, says: [...document.querySelector("#panel-menu").children].map((e) => `${e.textContent}|${e.childElementCount}|${!!e.disabled}`) }));
  check(items.open && items.says.join() === `${SAID}|0|false,Never|0|true,a note|0|false`, "its menu is drawn by the page, as plain text", items);
  await page.click("#panel-menu .item");
  await until(tasks, () => document.querySelector("#more").dataset.chosen === "yes");
  check(await look(page, () => document.querySelector("#panel-menu").hidden), "an item chosen runs in the panel, the menu gone");
  await tasks.click("#more", { button: "right" });
  await tasks.click("#fx-counted");
  await until(page, () => document.querySelector("#panel-menu").hidden);
  // one with nothing to press leaves the keyboard in the panel, so the page hears of no press elsewhere there
  await tasks.click("#more", { button: "right", modifiers: ["Alt"] });
  await until(page, () => !document.querySelector("#panel-menu").hidden);
  await tasks.click("#fx-counted");
  await until(page, () => document.querySelector("#panel-menu").hidden);
}
// ---- a tester of the page (web-tests/explore) meets a panel's controls among the page's
{
  const now = await seenBy(page), add = now.controls.find((c) => c.key === "#fx-add"), n = await marks();
  check(add?.in === "tasks" && add.reachable && add.ids.includes("tasks-panel") && now.controls.find((c) => c.key === "#fx-pins")?.in === "summary", "the explorer sees both panels' controls", add);
  await perform({ page }, { kind: "click", key: add.key, in: add.in });
  await until(page, (n) => window.shellForTests?.watched?.get().model?.marks.length === n + 1, n);
}
// ---- a part of the image
{
  await tasks.click("#more");
  await until(tasks, () => document.querySelector("#more").dataset.drawn === "yes");
  const [mine, theirs] = [await look(tasks, () => [...document.querySelector("#more canvas").getContext("2d").getImageData(4, 4, 1, 1).data]),
    await look(page, () => [...window.st.plain.getContext("2d").getImageData(14, 14, 1, 1).data])];
  check(mine.join() === theirs.join() && mine[0] > 100, "the panel is given the part of the image it asks for", { mine, theirs });
}
// ---- an upload is the user's to ask for
{
  await page.click("#gt-submit");
  await until(page, () => document.querySelector("#gt-send").checkVisibility());
  check(true, "Update Common Model pressed, the panel's submission opens the upload");
  const says = await look(page, () => [...document.querySelectorAll("#gt-problems li")].map((e) => e.textContent.trim()));
  check(says.some((t) => /Only images from .+ can be uploaded/.test(t)), "and the shell adds that only the store's images can be, where the study asks", says);
  await page.keyboard.press("Escape");
  const rows = await settingsRows(page);
  check(!rows.length, "Settings lists nothing of a study with no words for it", rows);
  await deviceOf(page).close();
  // the page says it ignored the request, which expecting() holds it to
  await expecting(/submit: not the study's to change/, async () => {
    const sly = await open(true, { arranging: served(tasksModule.replace(/}$/, '  shell.submitTruth({ count: 1, items: [], empty: "" });\n}')) });
    await idle(sly);
    check(!await look(sly, () => document.querySelector("#gt-send").checkVisibility()), "a panel that asks for an upload unasked is refused, nothing opened");
    await deviceOf(sly).close();
  });
}
// ---- another day: the toggle and the study's settings as they were left, its keys of before gone, and a mask of the viewer's own
{
  const keeps = { settings: { key: "teststudy-panel-v1", label: "How the panel is" }, toggles: "What the menu shows", old: ["teststudy-old-v1:", "teststudy-one"] };
  const again = await open(true, { arranging: (d) => { served(tasksModule)(d); d.withStudy("teststudy", { actions, keeps, summary: { mask: true } });
    d.keeps({ "teststudy-panel-v1": '{"wide":false}', "teststudy-old-v1:a.png": "[]", "teststudy-one": "1", "teststudy-one-more": "1", "rauntruth-model-toggles": '{"teststudy":{"fx-show-marks":false}}', [`teststudy-mask-v1:${path.basename(image)}`]: "[[[0,0],[12,0],[12,12],[0,12]]]" }); } });
  await openFromDrive(again, image, { in: DATA });
  await fromScratch(again, "#run");
  await untilModeled(again, "teststudy");
  await idle(again);
  const told = await look(panel(again, "summary"), () => ({ ...document.querySelector("#counts").dataset }));
  check(JSON.parse(told.toggles)["fx-show-marks"] === false && !await look(again, () => document.querySelector("#fx-show-marks").checked), "a toggle is as it was left", told);
  check(told.counted === "[true,true,false]", "and a panel counts inside the mask alone", told);
  const own = panel(again, "tasks");
  check(await look(own, () => document.body.dataset.settings) === '{"wide":false}', "a panel begins with the study's settings", await look(own, () => document.body.dataset.settings));
  const left = Object.keys((await keptOn(again)).local).filter((k) => /^teststudy-(old|one)/.test(k));
  check(left.join() === "teststudy-one-more", "the keys the study kept before are deleted, and no other", left);
  const rows = await settingsRows(again);
  check(rows.length === 2 && rows[0].startsWith("How the panel is") && rows[1].startsWith("What the menu shows"), "Settings lists the study's own two, in its words", rows);
  await own.click("#set");
  await idle(again);
  check((await keptOn(again)).local["teststudy-panel-v1"] === '{"wide":true}', "and what the panel sets is kept");
}
await done();
