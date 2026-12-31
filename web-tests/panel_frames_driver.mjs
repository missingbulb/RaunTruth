// A study's panels, each in a frame of its own (req/shell/study/sandbox/panels), on the study page with TestStudy: neither
// is in the page; each is as tall as what is in it; the page's theme, keys and focus reach into them; the tasks' panel
// stands under the open task's row and is never loaded again; and what a panel asks of the page (hover help, a menu, a
// part of the image, an upload) comes as far as it may.
//   node web-tests/panel_frames_driver.mjs ANSWERS STUDIES ROOT_DIR IMAGE
// How it works: TestStudy's study.json is served with an action on a control of its tasks' panel, and its tasks' module
// with a few lines more, which use what the page gives a panel; the sandbox and the page are the site's own.
import path from "node:path";
import { check, download, expecting, folderImages, keptOn, fromScratch, holdImages, idle, look, openFromDrive, panel, standIn, testStudyFile, until, untilModeled } from "./world.mjs";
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
  globalThis.tooled = (key, off) => shell.tasks.tools(key, key && [{ key: "again", label: "Again ›", help: "Once more", off }], (pressed) => { shell.$("#more").dataset.tool = (shell.$("#more").dataset.tool ?? "") + pressed + ";"; });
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
}`;
const tasksModule = testStudyFile("web/ground-truth-tasks/tasks.js").replace("export function mount(shell)", "function mounted(shell)") + MORE;
const COUNTS = `
export function mount(shell) {
  mounted(shell);
  const w = shell.watched, more = document.createElement("p");
  more.id = "counts";
  document.body.append(more);
  w.watch("shell's", (s) => s.page, ({ toggles, mask }) => { more.dataset.toggles = JSON.stringify(toggles); more.dataset.counted = JSON.stringify([[2, 2], [9, 9], [20, 20]].map(([x, y]) => shell.isCounted(mask, x, y))); }, { same: w.shallow });
  shell.tables.set([{ key: "points", label: "Points", suffix: "_points.csv", head: () => ["n", "said"], rows: () => [[1, 'a, "b"'], [2, null]] }]);
}`;
const summaryModule = testStudyFile("web/summary-box/summary.js").replace("export function mount(shell)", "function mounted(shell)").replace('"page.image"]', '"page.image", "page.toggles", "page.mask"]') + COUNTS;
const actions = [{ id: "add", label: "Add", keys: ["KeyA"], control: "#fx-add", legend: true }, { id: "again", label: "Again", keys: ["KeyG"], control: "#tasks-tool-again", legend: true }];
const served = (module) => (d) => { d.withStudy("teststudy", { actions }); d.servesTestStudyFile("web/ground-truth-tasks/tasks.js", module); d.servesTestStudyFile("web/summary-box/summary.js", summaryModule); };

const page = await open(true, { arranging: served(tasksModule) }), tasks = panel(page, "tasks"), summary = panel(page, "summary");
await openFromDrive(page, image, { in: DATA });
await until(page, () => !!window.shellForTests?.page.get("image"));
await fromScratch(page, "#run");
await untilModeled(page, "teststudy");
await idle(page);
const marks = () => look(page, () => window.teststudy.model().marks.length);
const frameOf = (which) => look(page, (which) => { const r = document.querySelector(`#${which}-panel iframe`).getBoundingClientRect(); return { top: r.top, bottom: r.bottom, left: r.left, right: r.right, height: r.height }; }, which);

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
  await page.keyboard.press("Escape");
  await page.mouse.up();
  await until(tasks, () => document.querySelector("#held").dataset.said !== "held");
  const said = await look(tasks, () => document.querySelector("#held").dataset.said);
  check(said === "canceled", "Escape in the middle of a panel's drag cancels it", said);
}
// ---- the Model menu's toggles and the summary's mask reach a panel, and its table is read as it is saved
{
  const said = (key) => look(summary, (key) => JSON.parse(document.querySelector("#counts").dataset[key]), key);
  check(await said("toggles").then((t) => t["fx-show-marks"]) === true, "a panel is told the Model menu's toggles");
  check(JSON.stringify(await said("counted")) === "[true,true,true]", "and with no mask it counts everywhere", await said("counted"));
  await page.click("#model summary");
  await page.click("#fx-show-marks");
  await until(summary, () => JSON.parse(document.querySelector("#counts").dataset.toggles)["fx-show-marks"] === false);
  check(JSON.stringify(JSON.parse((await keptOn(page)).local["rauntruth-model-toggles"])) === '{"teststudy":{"fx-show-marks":false}}', "one turned off is told, and kept for the study");
  await page.keyboard.press("Escape");
  const saved = await download(page, async () => { await page.click("#analysis-dl"); await page.click('#analysis-dl-menu [data-key="points"]'); });
  check(saved.text === 'n,said\n1,"a, ""b"""\n2,' && saved.name.endsWith("_points.csv"), "a panel's own table is saved as a CSV", saved);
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
  const n = await marks();
  check(await look(page, () => !document.querySelector("#key-add").closest(".key-row").hidden), "the action on a control of the panel's is in the legend");
  check(await tasks.textContent("#fx-add kbd") === "A", "and its key on the control");
  await page.keyboard.press("a");
  await until(page, (n) => window.teststudy.model().marks.length === n + 1, n);
  await tasks.focus("#fx-add");
  check(await look(page, () => document.activeElement.localName === "iframe"), "the keyboard is in the panel");
  await page.keyboard.press("a");
  await until(page, (n) => window.teststudy.model().marks.length === n + 2, n);
  check(await marks() === n + 2, "the study's key acts from the page and from the panel, once each");
  const shown = () => look(page, () => window.shellForTests.page.get("modelShown"));
  await page.keyboard.down("w");
  await until(page, () => !window.shellForTests.page.get("modelShown"));
  await page.keyboard.up("w");
  await until(page, () => window.shellForTests.page.get("modelShown"));
  check(await shown(), "the page's own key is held and let go of with the keyboard in the panel");
}
// ---- under the open task's row, never loaded again
{
  await tasks.evaluate(() => { window.here = true; });
  const place = () => look(page, () => {
    const r = (e) => e.getBoundingClientRect(), row = document.querySelector("#gt-tasks > li.now");
    return { open: row?.dataset.task, under: r(document.querySelector("#tasks-panel")).top - r(row).bottom, above: r(document.querySelector('#gt-tasks > li[data-task="submit"]')).top - r(document.querySelector("#tasks-panel")).bottom };
  });
  for (const key of ["marks", "check"]) {
    await page.click(`#gt-bar > [data-task="${key}"]`);
    await until(page, (key) => document.querySelector("#gt-tasks > li.now")?.dataset.task === key, key);
    const at = await place();
    check(Math.abs(at.under) <= 1 && at.above >= -1, `with ${key} open the panel is under its row, over Update Common Model`, at);
  }
  // a later task done keeps its row, which the open one's panel stands over
  await tasks.evaluate(() => globalThis.counted("marks", 1, 1, true));
  await until(page, () => document.querySelector('#gt-tasks > li[data-task="marks"]').matches(".done"));
  await idle(page);
  const at = await place(), marksTop = await look(page, () => document.querySelector('#gt-tasks > li[data-task="marks"]').getBoundingClientRect().top - document.querySelector("#tasks-panel").getBoundingClientRect().bottom);
  check(at.open === "check" && Math.abs(at.under) <= 1 && marksTop >= -1, "a later task that is done stands under the open one's panel", { at, marksTop });
  check(await tasks.evaluate(() => window.here === true), "and it was not loaded again");
}
// ---- the open task's tools, drawn by the page at its row
{
  const tool = () => look(page, () => { const b = document.querySelector("#tasks-tool-again"); return b && { where: b.closest("li")?.dataset.task, head: !!b.closest(".task-head"), shown: b.checkVisibility(), off: b.disabled, help: b.dataset.help, text: b.firstChild.textContent }; });
  await tasks.evaluate(() => globalThis.tooled("check", false));
  await idle(page);
  check(JSON.stringify(await tool()) === JSON.stringify({ where: "check", head: true, shown: true, off: false, help: "Once more", text: "Again ›" }), "a tool stands at the open task's row, as the panel said it", await tool());
  await page.click("#tasks-tool-again");
  await page.keyboard.press("g");
  await tasks.focus("#fx-add");
  await page.keyboard.press("g");
  await idle(page);
  check(await tasks.evaluate(() => document.querySelector("#more").dataset.tool) === "again;again;again;", "pressed, or by its action's key from the page or the panel, the panel hears of it", await tasks.evaluate(() => document.querySelector("#more").dataset.tool));
  await tasks.evaluate(() => globalThis.tooled("check", true));
  await idle(page);
  check((await tool()).off && await look(page, () => document.querySelector("#key-again").closest(".key-row").hidden), "one said off can't be pressed, its action with it", await tool());
  await tasks.evaluate(() => globalThis.tooled(null));
  await idle(page);
  check(await tool() === null, "none said, none stands", await tool());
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
  await until(page, (n) => window.teststudy.model().marks.length === n + 1, n);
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
  await page.keyboard.press("Escape");
  await deviceOf(page).close();
  // the page says it ignored the request, which expecting() holds it to
  await expecting(/submit: not the study's to change/, async () => {
    const sly = await open(true, { arranging: served(tasksModule.replace(/}$/, '  shell.submitTruth({ count: 1, items: [], empty: "" });\n}')) });
    await idle(sly);
    check(!await look(sly, () => document.querySelector("#gt-send").checkVisibility()), "a panel that asks for an upload unasked is refused, nothing opened");
    await deviceOf(sly).close();
  });
}
// ---- another day: the toggle as it was left, and a mask of the viewer's own
{
  const again = await open(true, { arranging: (d) => { served(tasksModule)(d); d.withStudy("teststudy", { actions, summary: { mask: true } });
    d.keeps({ "rauntruth-model-toggles": '{"teststudy":{"fx-show-marks":false}}', [`teststudy-mask-v1:${path.basename(image)}`]: "[[[0,0],[12,0],[12,12],[0,12]]]" }); } });
  await openFromDrive(again, image, { in: DATA });
  await fromScratch(again, "#run");
  await untilModeled(again, "teststudy");
  await idle(again);
  const told = await look(panel(again, "summary"), () => ({ ...document.querySelector("#counts").dataset }));
  check(JSON.parse(told.toggles)["fx-show-marks"] === false && !await look(again, () => document.querySelector("#fx-show-marks").checked), "a toggle is as it was left", told);
  check(told.counted === "[true,true,false]", "and a panel counts inside the mask alone", told);
}
await done();
