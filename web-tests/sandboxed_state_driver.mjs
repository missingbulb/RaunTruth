// TestStudy's logic in the sandbox (req/shell/study/sandbox/state, req/shell/study/sandbox/ground-truth), on the study
// page: a kept history of 200 actions taken up is one message, and an undo, a redo and a hover send what they should;
// a logic that stops answering and is started again finds the model as it stood;
// the logic has no page; and what it does wrong is said in the page's log in the approved words, its own text never.
//   node web-tests/sandboxed_state_driver.mjs ANSWERS STUDIES ROOT_DIR IMAGE
// How it works: MessagePort's send is wrapped before the page's scripts run, noting the kind, the length and the keys of
// each message the page sends the study's frame; the 200 actions are made by the act the
// study's tasks' panel is handed, each once the one before has landed, since 200 presses of the mouse would cost the test
// a minute; the
// work of one page is given to the next as the draft the first one kept; and what the logic does wrong is a line added to
// its module as served.
import { check, expecting, folderImages, fromScratch, holdImages, idle, look, openFromDrive, standIn, testStudyFile, timePasses, unsettled, until, untilModeled, panel } from "./world.mjs";
import { seedDrafts, storedDrafts } from "./device_storage.mjs";

const [answers, studies, rootDir, image] = process.argv.slice(2);
const { w, ROOT, root, studyFile, open, deviceOf, done } = await standIn({ answers, studies, rootDir, rooted: true });
const DATA = w.of(ROOT).folder("Data").public().id;
const N = 200;

// every message the page sends the study's frames, by its kind, with its size as text
const heeds = (ctx) => ctx.addInitScript(() => {
  if (window !== window.top) return;
  window.sentToStudy = [];
  const send = MessagePort.prototype.postMessage;
  MessagePort.prototype.postMessage = function (m, ...a) { if (m?.t) window.sentToStudy.push({ t: m.t, n: m.p?.actions?.length, size: JSON.stringify(m).length, keys: m.t === "snapshot" ? [...Object.keys(m.p.set), ...Object.keys(m.p.models ?? {})] : [] }); return send.call(this, m, ...a); };
});
holdImages(w.of(DATA), [image]);
studyFile({ folders: [DATA] });
root.indexes(folderImages(w.driveFiles(), DATA));

const sent = (page) => look(page, () => window.sentToStudy.splice(0));
const plays = (all) => all.filter((m) => m.t.startsWith("gt."));
const model = (page) => look(page, () => JSON.stringify(window.teststudy.model()));

const tasksModule = testStudyFile("web/ground-truth-tasks/tasks.js"), acting = tasksModule.replace("const $ = shell.$", "globalThis.acts = shell.gt.act; const $ = shell.$");
check(acting !== tasksModule, "the tasks' module, as served, gives the test its act");
let page = await open(true, { prepare: heeds, arranging: (d) => d.servesTestStudyFile("web/ground-truth-tasks/tasks.js", acting) });
const opened = async (page) => { await openFromDrive(page, image, { in: DATA }); await until(page, () => !!window.shellForTests?.page.get("image")); await idle(page); };
await opened(page);
await fromScratch(page, "#run");
await untilModeled(page, "teststudy");
// the count's tick, on and off: each an action
await panel(page, "tasks").evaluate(async (n) => { for (let k = 0; k < n; k++) await globalThis.acts({ type: "check", on: k % 2 === 0 }); }, N);
await idle(page);
const made = await model(page), drafts = await storedDrafts(page);
await deviceOf(page).close();

// ---- the work taken up another day
page = await open(true, { prepare: async (ctx) => { await heeds(ctx); await seedDrafts(ctx, drafts); } });
await opened(page);
await sent(page);
await page.click("#annotate-local");
await untilModeled(page, "teststudy");
await idle(page);
{
  const all = plays(await sent(page)), whole = all.filter((m) => m.t === "gt.play" && m.n > 1);
  check(await model(page) === made && whole.length === 1 && whole[0].n === N + 1, "a history of 200 actions is replayed by one message, to the model it made", all.map((m) => [m.t, m.n]));
}
for (const [what, press] of [["an undo", "#gt-undo"], ["a redo", "#gt-redo"]]) {
  const was = await model(page);
  await page.click(press);
  await idle(page);
  const all = plays(await sent(page)).filter((m) => m.t === "gt.play" || m.t === "gt.tried");
  check(await model(page) !== was && all.length === 1, `${what} is one message`, all);
}
{
  const at = await look(page, () => { const r = document.querySelector("#fx-marks circle").getBoundingClientRect(); return [r.x + r.width / 2, r.y + r.height / 2]; });
  await page.mouse.move(5, 5); await idle(page); await sent(page);
  await page.mouse.move(...at); await idle(page);
  const all = await sent(page);
  check(!all.some((m) => m.keys.includes("model")) && !plays(all).length, "a pointer over a mark sends the study no model", all);
}
await deviceOf(page).close();

// ---- the logic stopped with work under way, and started again
{
  const loops = testStudyFile("web/logic.js").replace("  const w = shell.watched;\n", (m) => `${m}  shell.gt.on((_m, _why, a) => { if (a?.type === "check" && !a.on) for (;;); });\n`);
  page = await open(true, { arranging: (d) => d.servesTestStudyFile("web/logic.js", loops) });
  await opened(page);
  await fromScratch(page, "#run");
  await untilModeled(page, "teststudy");
  const marks = () => look(page, () => window.teststudy.model().marks.length), n = await marks();
  const ticks = () => look(panel(page, "tasks"), () => document.querySelector("#fx-done").click());
  await panel(page, "tasks").click("#fx-add"); await ticks();
  await until(page, () => window.teststudy.model().checked);
  await ticks();
  await until(page, () => !window.teststudy.model().checked);
  // the logic now loops: what is asked next is not answered
  await unsettled(panel(page, "tasks")).click("#fx-add");
  await timePasses(page, 2500, { cutting: true });
  await until(page, () => document.querySelector("#status").textContent === "This study stopped answering.");
  check(await marks() === n + 1, "a logic that stops answering loses nothing marked", { n, marks: await marks(), status: await look(page, () => document.querySelector("#status").textContent) });
  await page.click("#status-fix");
  await panel(page, "tasks").click("#fx-add");
  await until(page, (n) => window.teststudy.model().marks.length === n, n + 2);
  await page.click("#gt-undo");
  check(await marks() === n + 1, "started again, it takes the model as it stands, the next edit and its undo", await marks());
  await deviceOf(page).close();
}

// ---- what the logic does wrong
const logic = testStudyFile("web/logic.js"), broken = (line) => logic.replace("  const w = shell.watched;\n", (m) => m + line);
const told = async (line, warned) => {
  let said;
  await expecting(warned, async () => {
    const page = await open(true, { arranging: (d) => d.servesTestStudyFile("web/logic.js", broken(line)) });
    await idle(page);
    await page.click("#user-menu summary"); await page.click("#open-log");
    await until(page, () => document.querySelector("#log-dlg").open);
    await page.click('#log-dlg [role=tab][data-tab="timeline"]');
    said = await look(page, () => [...document.querySelectorAll('#log-dlg [data-tab="timeline"] li')].map((l) => l.textContent.trim()));
    await deviceOf(page).close();
  });
  return said;
};
{
  const said = await told('  w.watch("breaks", () => 1, () => { throw new TypeError("secret.tif is broken"); });\n', /secret/);
  check(said.filter((l) => l.includes("The study's code failed: TypeError")).length === 1 && !said.some((l) => l.includes("secret") || /page warned/.test(l)), "an error in the logic is told once in the log by its kind alone", said);
}
{
  const said = await told("  w.set({ zoom: 4 });\n", /not the study's to change/);
  check(said.filter((l) => l.includes("Ignored a message from the study: not the study's to change")).length === 1 && !said.some((l) => /page warned/.test(l)), "a write that is not the logic's is told once in the log, and why", said);
}
{
  const said = await told('  if (typeof document !== "undefined" || typeof localStorage !== "undefined") throw new RangeError("a page");\n  throw new SyntaxError("none");\n', /none|a page/);
  check(said.some((l) => l.includes("failed: SyntaxError")), "the logic has no document and no storage", said);
}
await done(0);
