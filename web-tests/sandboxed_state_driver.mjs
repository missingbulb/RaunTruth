// TestStudy's logic in the sandbox (req/shell/study/sandbox/state, req/shell/study/sandbox/ground-truth), on the study
// page: a kept history of 200 actions taken up is one message, and an undo, a redo and a hover send what they should;
// all that crosses between the page and the logic, and all the page refuses of it, tried by a study's own code in the
// real frame and worker, none of the sandbox's files or the page's side of it served otherwise;
// a logic that stops answering and is started again finds the model as it stood;
// the logic has no page; and what it does wrong is said in the page's log in the approved words, its own text never.
//   node web-tests/sandboxed_state_driver.mjs ANSWERS STUDIES ROOT_DIR IMAGE
// How it works: MessagePort's send is wrapped before the page's scripts run, noting the kind, the length and the keys of
// each message the page sends the study's frame; the 200 actions are made by the act the
// study's tasks' panel is handed, each once the one before has landed, since 200 presses of the mouse would cost the test
// a minute; the
// work of one page is given to the next as the draft the first one kept; and what the logic does wrong is a line added to
// its module as served. The logic of the crossings is TestStudy's with a list of tries added: the test selects "try NAME",
// which reaches the logic as any selection does, and the logic writes what came of it in its own view state.
import { check, expecting, folderImages, fromScratch, holdImages, idle, look, openFromDrive, standIn, testStudyFile, timePasses, unsettled, until, untilModeled, panel } from "./world.mjs";
import { seedDrafts, storedDrafts } from "./device_storage.mjs";
import { MODEL_FORMAT } from "../web/models/model_file.js";

const [answers, studies, rootDir, image] = process.argv.slice(2);
const { w, ROOT, root, studyFile, open, deviceOf, done } = await standIn({ answers, studies, rootDir, rooted: true });
const DATA = w.of(ROOT).folder("Data").public().id;
const N = 200;

// every message the page sends the study's frames, by its kind, with its size as text
const heeds = (ctx) => ctx.addInitScript(() => {
  if (window !== window.top) return;
  window.sentToStudy = [];
  const send = MessagePort.prototype.postMessage;
  MessagePort.prototype.postMessage = function (m, ...a) { if (/^gt\./.test(m?.t ?? "")) window.logicPort = this; if (m?.t) window.sentToStudy.push({ port: this, t: m.t, n: m.p?.actions?.length, size: JSON.stringify(m).length, model: (({ change, of } = {}) => (change === undefined ? "named" : of === undefined ? "whole" : "changed"))(m.p?.models?.model), keys: m.t === "snapshot" ? [...Object.keys(m.p.set), ...Object.keys(m.p.models ?? {})] : [] }); return send.call(this, m, ...a); };
});
holdImages(w.of(DATA), [image]);
studyFile({ folders: [DATA] });
root.indexes(folderImages(w.driveFiles(), DATA));

// what the logic was sent, the one part asked of actions; its panels' own snapshots apart
const sent = (page) => look(page, () => window.sentToStudy.splice(0).filter((m) => m.port === window.logicPort).map(({ port, ...m }) => m));
const plays = (all) => all.filter((m) => m.t.startsWith("gt."));
const model = (page) => look(page, () => JSON.stringify(window.shellForTests?.watched?.get().model));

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
  const at = await look(page, () => { const r = document.querySelector('[data-layer="study:marks"] circle').getBoundingClientRect(); return [r.x + r.width / 2, r.y + r.height / 2]; });
  await page.mouse.move(5, 5); await idle(page); await sent(page);
  await page.mouse.move(...at); await idle(page);
  const all = await sent(page);
  check(!all.some((m) => m.keys.includes("model")) && !plays(all).length, "a pointer over a mark sends the study no model", all);
}
await deviceOf(page).close();

// ---- what crosses, each way, and what is refused
const adds = (lines) => testStudyFile("web/logic.js").replace("  const w = shell.watched;\n", (m) => m + lines);
const logged = async (page) => {
  await page.click("#user-menu summary"); await page.click("#open-log");
  await until(page, () => document.querySelector("#log-dlg").open);
  await page.click('#log-dlg [role=tab][data-tab="timeline"]');
  return look(page, () => [...document.querySelectorAll('#log-dlg [data-tab="timeline"] li')].map((l) => l.textContent.trim()));
};
const TRIES = `
  const heard = [], says = (key, said) => w.set({ tried: { key, said } });
  shell.gt.on((_m, why, a) => heard.push([why, a ? { ...a } : null]));
  const tries = {
    async acts() {
      heard.length = 0;
      const m = shell.gt.model(), took = await shell.gt.act({ type: "add-mark", mark: "m" + m.next, to: [5, 6] });
      return { took, marks: shell.gt.model().marks.length - m.marks.length, heard: heard.map(([why, a]) => [why, a?.type]), by: heard.some(([, a]) => a && "by" in a) };
    },
    async nothing() { return { took: await shell.gt.act({ type: "delete-mark", mark: "m99" }) }; },
    async forbidden() { return { run: await shell.gt.act({ type: "run", output: 1 }), other: await shell.gt.act({ type: "check", on: true, by: "a@b.c" }), late: await shell.gt.act({ type: "check", on: true, at: "2020-01-01T00:00:00.000Z" }) }; },
    async unwatched() { try { return { zoom: w.get().ui.zoom }; } catch (e) { return { threw: e.message }; } },
    async preview() { const m = shell.gt.model(); w.set({ preview: { ...m, marks: m.marks.map((k, i) => (i ? k : { ...k, x: k.x + 7 })) } }); return {}; },
    async unpreview() { w.set({ preview: null }); return {}; },
    async bytes() { return { bytes: Uint8Array.of(3, 1, 4) }; },
    async writes() {
      w.set({ hover: "with it", zoom: 9 });
      w.set({ nobodys: 1 });
      shell.tell("view.set", { patch: { hover: new Date(0) } });
      shell.tell("view.set", { patch: { hover: "x".repeat(2e7) } });
      return {};
    },
    async lies() { shell.answers("gt.tried", () => ({ action: { type: "run", output: 1 }, change: null, final: null })); return {}; },
    async liesOfModel() { shell.answers("gt.tried", ({ action }) => ({ action, change: { to: [1] }, final: null })); return {}; },
    async fails() { shell.answers("gt.tried", () => { throw new TypeError("secret.tif is broken"); }); return {}; },
  };
  w.watch("tries", (s) => s.ui.selected, (key) => { const name = /^try (\\w+)$/.exec(key ?? "")?.[1]; if (name) tries[name]().then((said) => says(name, said)); });
`;
await expecting(/not recorded|not the study's|unknown kind|malformed|too long|secret/, async () => {
  page = await open(true, { prepare: heeds, arranging: (d) => d.servesTestStudyFile("web/logic.js", adds(TRIES).replace("viewState = {", "viewState = { tried: null,")) });
  await opened(page);
  await fromScratch(page, "#run");
  await untilModeled(page, "teststudy");
  await idle(page);
  const state = () => look(page, () => { const s = window.shellForTests.watched.get(); return { n: s.model.marks.length, hover: s.ui.hover, checked: s.model.checked }; });
  const tried = async (name) => {
    await look(page, (name) => window.shellForTests.watched.set({ selected: `try ${name}` }), name);
    await until(page, (name) => window.shellForTests.watched.get().study.tried?.key === name, name);
    await idle(page);
    return look(page, () => window.shellForTests.watched.get().study.tried.said);
  };
  const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);

  await sent(page);
  await look(page, () => window.shellForTests.watched.set({ selected: "m1" })); await idle(page);
  let all = await sent(page);
  check(same(all.map((m) => [m.t, m.keys]), [["snapshot", ["ui.selected"]]]), "in the real sandbox, a selection sends the logic the selection alone", all);
  await panel(page, "tasks").click("#fx-add"); await idle(page);
  all = await sent(page);
  const shots = all.filter((m) => m.keys.includes("model"));
  check(all.filter((m) => m.t === "gt.tried").length === 1 && same(shots.map((m) => [m.model, m.keys.includes("why")]), [["named", true]]), "an edit is asked once, and the model it made named to the logic, not sent back", all);

  const before = await state(), acts = await tried("acts");
  check(same(acts, { took: true, marks: 1, heard: [["act", "add-mark"]], by: false }) && (await state()).n === before.n + 1, "an action the study asks for is taken, and its model there by the answer, who acted never told", acts);
  check(same(await tried("nothing"), { took: false }) && (await state()).n === before.n + 1, "one that does nothing is not taken");
  const forbidden = await tried("forbidden"), after = await state();
  check(same(forbidden, { run: false, other: false, late: false }) && after.n === before.n + 1 && !after.checked, "a run, another's action and one of another time are refused, and the study told so", { forbidden, after });
  const { threw } = await tried("unwatched");
  check(/ui\.zoom is not among/.test(threw), "reading a key it does not watch is an error in its code", threw);

  await tried("preview");
  const shown = await look(page, () => { const { model, shown } = window.shellForTests.watched.get(); return { moved: shown.marks[0].x - model.marks[0].x, kept: shown.marks[1] === model.marks[1] }; });
  check(same(shown, { moved: 7, kept: true }), "a preview comes to the page, what it did not touch the model's own", shown);
  await tried("unpreview");
  check(await look(page, () => { const { model, shown } = window.shellForTests.watched.get(); return shown === model; }), "and goes");
  await tried("bytes");
  check(await look(page, () => { const { bytes } = window.shellForTests.watched.get().study.tried.said; return bytes instanceof Uint8Array && String(bytes) === "3,1,4"; }), "bytes of its own view state come to the page whole");

  await tried("writes");
  const { hover } = await state();
  check(hover !== "with it" && !String(hover).startsWith("x"), "a write refused changes nothing, nor what came with it", hover);
  const n = (await state()).n;
  for (const [name, what] of [["lies", "a run given for an answer"], ["liesOfModel", "a list given for a model"], ["fails", "an action the study fails at"]]) {
    await tried(name);
    await panel(page, "tasks").click("#fx-add"); await idle(page);
    check((await state()).n === n, `${what} leaves the model as it was`, await state());
  }
  const said = await logged(page), // the log says a line said again as the one line, (×N)
    times = (words) => said.filter((l) => l.includes(words)).reduce((n, l) => n + +(/\(×(\d+)\)$/.exec(l)?.[1] ?? 1), 0);
  const counts = Object.fromEntries(["not the study's to change", "unknown kind", "malformed", "too long"].map((why) => [why, times(`Ignored a message from the study: ${why}`)]));
  check(same(counts, { "not the study's to change": 5, "unknown kind": 1, malformed: 2, "too long": 1 }) && times("The study's code failed: TypeError") === 1 && !said.some((l) => l.includes("secret")), "each refusal and the failure is in the log, why and no more", { counts, said });
  await deviceOf(page).close();
});

// ---- the logic stopped with work under way, and started again
{
  const loops = testStudyFile("web/logic.js").replace("  const w = shell.watched;\n", (m) => `${m}  shell.gt.on((_m, _why, a) => { if (a?.type === "check" && !a.on) for (;;); });\n`);
  page = await open(true, { arranging: (d) => d.servesTestStudyFile("web/logic.js", loops) });
  await opened(page);
  // the page's clock taken over before anything is asked: a deadline set on the real one could not be called off after
  await timePasses(page, 1);
  await fromScratch(page, "#run");
  await untilModeled(page, "teststudy");
  const marks = () => look(page, () => window.shellForTests?.watched?.get().model?.marks.length), n = await marks();
  const ticks = () => look(panel(page, "tasks"), () => document.querySelector("#fx-done").click());
  await panel(page, "tasks").click("#fx-add"); await ticks();
  await until(page, () => window.shellForTests?.watched?.get().model?.checked);
  await ticks();
  await until(page, () => !window.shellForTests?.watched?.get().model?.checked);
  // the logic now loops: what is asked next is not answered
  await unsettled(panel(page, "tasks")).click("#fx-add");
  await timePasses(page, 2500, { cutting: true });
  await until(page, () => document.querySelector("#status").textContent === "This study stopped answering.");
  check(await marks() === n + 1, "a logic that stops answering loses nothing marked", { n, marks: await marks(), status: await look(page, () => document.querySelector("#status").textContent) });
  // as the button goes the page looks for where the keyboard is to be (req/shell/dialogs/focus-kept), the study's new
  // frames still blank, which Firefox advises against
  await expecting(/Layout was forced/, () => page.click("#status-fix"), { maybe: true });
  await panel(page, "tasks").click("#fx-add");
  await until(page, (n) => window.shellForTests?.watched?.get().model?.marks.length === n, n + 2);
  await page.click("#gt-undo");
  check(await marks() === n + 1, "started again, it takes the model as it stands, the next edit and its undo", await marks());
  await deviceOf(page).close();
}

// ---- what the logic does wrong
const told = async (line, warned, body = adds(line)) => {
  let said;
  await expecting(warned, async () => {
    const page = await open(true, { arranging: (d) => d.servesTestStudyFile("web/logic.js", body) });
    await idle(page);
    said = await logged(page);
    await deviceOf(page).close();
  });
  return said;
};
{
  const said = await told('  w.watch("breaks", () => 1, () => { throw new TypeError("secret.tif is broken"); });\n', /secret/);
  check(said.filter((l) => l.includes("The study's code failed: TypeError")).length === 1 && !said.some((l) => l.includes("secret") || /page warned/.test(l)), "an error in the logic is told once in the log by its kind alone", said);
}
{
  // a study whose code does not start: what needs its answer goes without it, the study's fault alone told
  await expecting(/no way/, async () => {
    const page = await open(true, { arranging: (d) => d.servesTestStudyFile("web/logic.js", 'throw new Error("no way");\n') });
    await opened(page);
    await page.setInputFiles("#annotate-file-input", { name: "marks.json", mimeType: "application/json", buffer: Buffer.from(JSON.stringify({ format: MODEL_FORMAT, image: {}, model: { marks: [] } })) });
    await idle(page);
    const stopped = () => look(page, () => document.querySelector("#status").textContent);
    check(await stopped() === "This study stopped answering.", "an analysis file opened on a study that did not start is not shown", await stopped());
    await page.click("#annotate-scratch"); await idle(page);
    check(await stopped() === "This study stopped answering.", "and annotating starts with no model of the study's", await stopped());
    await deviceOf(page).close();
  });
}
{
  const said = await told("  w.set({ zoom: 4 });\n", /not the study's to change/);
  check(said.filter((l) => l.includes("Ignored a message from the study: not the study's to change")).length === 1 && !said.some((l) => /page warned/.test(l)), "a write that is not the logic's is told once in the log, and why", said);
}
{
  const said = await told('  if (typeof document !== "undefined" || typeof localStorage !== "undefined") throw new RangeError("a page");\n  throw new SyntaxError("none");\n', /none|a page/);
  check(said.some((l) => l.includes("failed: SyntaxError")), "the logic has no document and no storage", said);
}
{
  const said = await told("", /not the study's to change/, testStudyFile("web/logic.js").replace("viewState = {", "viewState = { zoom: 3,"));
  check(said.some((l) => l.includes("Ignored a message from the study: not the study's to change")), "a study declaring the shell's key as its own is refused", said);
}

// ---- a panel in before the logic has said what the study's own view state is
{
  const late = `await new Promise((ok) => setTimeout(ok, 1500));\n${testStudyFile("web/logic.js").replace("viewState = {", "viewState = { early: null,")}`; // waits on purpose (a slow computer): the logic is late to say what its state is
  const writes = tasksModule.replace("const $ = shell.$", 'shell.watched.set({ early: shell.watched.get().study.truth === null ? "written" : "too soon" }); const $ = shell.$');
  check(writes !== tasksModule, "the tasks' module, as served, writes as it is mounted");
  const page = await open(true, { arranging: (d) => d.servesTestStudyFile("web/logic.js", late).servesTestStudyFile("web/ground-truth-tasks/tasks.js", writes) });
  await idle(page);
  const [early, said] = [await look(page, () => window.shellForTests.watched.get().study.early), await logged(page)];
  check(early === "written" && !said.some((l) => l.includes("Ignored a message")), "what it writes of that state as it is mounted is taken", { early, said });
  await deviceOf(page).close();
}
{
  const page = await open(true, { arranging: (d) => d.servesTestStudyFile("web/logic.js", "export function mount() {}\n") });
  await idle(page);
  check(!!await panel(page, "tasks").$("#fx-done"), "the panels of a study whose logic says nothing of its state are there all the same");
  await deviceOf(page).close();
}
await done(0);
