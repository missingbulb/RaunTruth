// A study's Python that does not do as it should, on the study page (req/shell/study/sandbox/algorithm): a run that fails is said and the next
// one answers; one that loops or never answers leaves the page working, and ends with the image or the study it was
// asked for; one that never stops sending or never comes in is said to have stopped. Each study has a Python of its
// own, gone as the person leaves it, and after a run where they chose so.
//   node web-tests/python_stopped_driver.mjs
import { pythonStandIn } from "./python_stand_in.mjs";
import { check, expecting, fromScratch, idle, image, look, panel, testWorld, unsettled, until } from "./world.mjs";

// what the study's Python does with a run each time it is started: its answer the last time and after
const ANSWERS = `postMessage({ type: "result", meta: { threshold: 0, count: 7, above: { $bytes: [0, 4800], dtype: "uint8", shape: [4800] } }, bytes: new Uint8Array(4800) });`;
const doing = (...runs) => { let starts = 0; return { started: () => starts, script() { return stand(runs[Math.min(starts++, runs.length - 1)]); } }; };
// its file as served; run: what it does with a run, null for a file that is no code
const stand = (run) => (run === null ? "export const mount = ;" : pythonStandIn(`
postMessage({ type: "ready", info: {} });
onmessage = ({ data: m }) => { if (m.type === "open") postMessage({ type: "held" }); else { ${run} } };`));

const grey = (name, value) => { const { mimeType, bytes: buffer } = image.greyPng(name, { width: 80, height: 60, value }); return { name, mimeType, buffer }; };
// frames: of those never shown, the study's own code has one as long as it is in, its Python another
const said = (page) => look(page, () => ({ text: document.querySelector("#status").textContent, fix: document.querySelector("#status-fix").checkVisibility(),
  busy: document.querySelector("#busy").checkVisibility(), frames: document.querySelectorAll("body > iframe").length }));
const counted = (page) => until(panel(page, "tasks"), () => /^7 /.test(document.querySelector("#fx-result").textContent));

let its;
const w = await testWorld({ serves: { "/web/python_worker.js": () => its.script(), "/web/studies.json": "[]", "/web/vendor/wheels.json": "[]" } });
w.studies.editList(() => ["teststudy", "viewer"].map((id) => ({ id, title: id, stage: "Develop" })));
const device = w.device().signedInAs(w.tagger("teststudy"));
// TestStudy with an image open, its run ready to press
async function opened(page, name = "one.png") {
  await page.setInputFiles("#file", grey(name, name.length));
  await fromScratch(page, "#run", { run: false });
}
const visit = async (python) => { its = python; const page = await device.opens("teststudy"); await opened(page); return page; };
const press = (page) => unsettled(page).click("#run");
const themed = async (page) => { const now = () => look(page, () => document.documentElement.dataset.theme ?? ""), was = await now(); await unsettled(page).click("#theme"); return await now() !== was; };

// ---- a run that fails
its = doing(`self.failed ? (${ANSWERS.slice(0, -1)}) : postMessage({ type: "error", text: "it broke" }); self.failed = true;`);
let page = await visit(its);
await press(page);
await until(page, () => /it broke/.test(document.querySelector("#status").textContent)); await idle(page);
await press(page); await counted(page); await idle(page);
check(its.started() === 1, "a run that fails is said, and the same Python answers the next");
await page.close();

// ---- one that loops, and one that never answers, left for another image and for another study
for (const [what, run] of [["loops", "for (;;);"], ["never answers", ""]]) {
  page = await visit(doing(run, ANSWERS));
  // pressed twice at once, and again by the mouse and by the keyboard while it runs
  await unsettled(page).dblclick("#run");
  await until(page, () => window.shellForTests.work.doing.some((d) => /^Python run/.test(d)) && window.st.ready);
  await unsettled(page).click("#run", { force: true });
  await unsettled(page).focus("#run"); await unsettled(page).keyboard.press("Enter");
  const pressed = await look(page, () => ({ disabled: document.querySelector("#run").disabled, runs: window.shellForTests.work.doing.filter((d) => /^Python run/.test(d)).length }));
  check(pressed.disabled && pressed.runs === 1, `while a run that ${what} is under way Run is disabled, and pressing it again runs nothing more`, pressed);
  let now = await said(page);
  check(now.busy && now.frames === 2 && await themed(page), `a run that ${what} is said to be under way, the page's own controls working`, now);
  await unsettled(page).setInputFiles("#file", grey("another.png", 9));
  await until(page, () => window.st.fileName === "another.png" && document.querySelector("#annotate-scratch")?.checkVisibility());
  await unsettled(page).click("#annotate-scratch");
  await until(page, () => document.querySelector("#run").checkVisibility() && !document.querySelector("#run").disabled);
  await press(page); await counted(page); await idle(page);
  now = await said(page);
  check(its.started() === 2 && now.frames === 2 && !now.busy, `a run that ${what}, left for another image, holds back no run on it`, { ...now, started: its.started() });
  await page.close();
}
page = await visit(doing("for (;;);", ANSWERS));
await press(page);
await until(page, () => window.shellForTests.work.doing.some((d) => /^Python run/.test(d)) && window.st.ready);
await unsettled(page).dispatchEvent('#study-list a[data-id="viewer"]', "click");
await idle(page);
// the frame left is the logic of the study gone to
check((await said(page)).frames === 1, "a study left while its run loops, its Python is gone with its own code");
await page.dispatchEvent('#study-list a[data-id="teststudy"]', "click");
await idle(page); await opened(page);
await press(page); await counted(page); await idle(page);
check(its.started() === 2, "and back in it, its run starts a Python of its own");
await page.close();

// ---- one that stops
const BROKEN = { "never stops sending": doing("for (let i = 0; i < 5000; i++) shell.work.during(0);", ANSWERS), "never comes in": doing(null, ANSWERS) };
for (const [what, python] of Object.entries(BROKEN)) {
  page = await visit(python);
  await expecting(/'s Python: /, async () => {
    await press(page);
    await until(page, () => document.querySelector("#status").textContent === "This study stopped answering.");
    await idle(page);
  }, { maybe: true });
  let now = await said(page);
  check(now.fix && !now.busy && now.frames === 1, `a Python that ${what} is said to have stopped, its frame gone`, now);
  await page.click("#status-fix"); await idle(page);
  check(!(await said(page)).fix, `a Python that ${what}: restarted, nothing is said of it`);
  await press(page); await counted(page);
  await page.close();
}

// ---- gone after each run, where the person chose so
its = doing(ANSWERS);
page = await w.device().signedInAs(w.tagger("teststudy")).keeps({ "rauntruth-unload-python": "true" }).opens("teststudy");
await opened(page); await press(page); await counted(page); await idle(page);
check((await said(page)).frames === 1, "Python is gone after a run, where the person chose it");
await page.click("#annotate-clear"); await idle(page);
await fromScratch(page, "#run", { run: false });
await press(page); await counted(page); await idle(page);
check(its.started() === 2, "and the next run starts it again");
await w.end();
