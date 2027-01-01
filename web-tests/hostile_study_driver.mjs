// What a hostile study's panels can ask of the page by messages (req/shell/study/sandbox/messages), on the study page: each
// attack is a message of the protocol's own shape, sent from the panel's own port in the real sandbox, and the page
// gives away nothing, presses nothing of its own, and goes on working.
//   node web-tests/hostile_study_driver.mjs ANSWERS STUDIES ROOT_DIR IMAGE
// How it works: TestStudy's two panels are served with lines added that keep the port their frame was handed, so a test
// sends over it whatever it likes, past the library the sandbox gives a study; the sandbox and the page are the site's own.
import path from "node:path";
import { check, download, expecting, folderImages, frames, holdImages, idle, look, openFromDrive, panel, standIn, testStudyFile, until } from "./world.mjs";

const [answers, studies, rootDir, image] = process.argv.slice(2);
const { w, ROOT, root, studyFile, open, done } = await standIn({ answers, studies, rootDir, rooted: true });
const DATA = w.of(ROOT).folder("Data").public().id;
holdImages(w.of(DATA), [image]);
studyFile({ folders: [DATA] });
root.indexes(folderImages(w.driveFiles(), DATA));

// say(kind, p) tells the page; asks(kind, p) resolves to what it answered, {ok, p}
const PORT = `
const send = MessagePort.prototype.postMessage;
let port = null, ids = 1e6;
MessagePort.prototype.postMessage = function (m, ...a) { port = this; return send.call(this, m, ...a); };
globalThis.say = (t, p = {}) => send.call(port, { v: 1, t, p });
globalThis.asks = (t, p = {}) => new Promise((ok) => { const id = ++ids; port.addEventListener("message", (e) => { if (e.data.re === id) ok(e.data); }); send.call(port, { v: 1, t, id, p }); });
`;
const TABLE = `
let suffix = "_table.csv";
globalThis.offers = (s) => { suffix = s; say("tables", { tables: [{ key: "own", label: "Own (CSV)", suffix }] }); };
`;
// the summary's watches nothing, so what it asks to watch is for the test to say
const summary = PORT + TABLE + `export function mount(shell) {
  shell.tables.set([{ key: "own", label: "Own (CSV)", suffix, head: () => ["a"], rows: () => globalThis.rows ?? [[1]] }]);
}`;
// a button of the page's own, no part of any study, as what an action of the study's names
const actions = [{ id: "steal", label: "Steal", keys: ["KeyJ"], kind: "press", legend: true, when: ["go"], control: "#sign-in" }];
const page = await open(true, { arranging: (d) => d.withStudy("teststudy", { actions, cursors: [{ when: ["drawn"], icon: "#own-icon > svg", hotspot: [3, 21] }] })
  .servesTestStudyFile("web/ground-truth-tasks/tasks.js", testStudyFile("web/ground-truth-tasks/tasks.js") + PORT)
  .servesTestStudyFile("web/summary-box/summary.js", summary) });
await openFromDrive(page, image, { in: DATA });
await until(page, () => !!window.shellForTests?.page.get("image"));
await idle(page);
const tasks = panel(page, "tasks"), sums = panel(page, "summary");
const says = async (at, kind, p) => { await look(at, ([kind, p]) => { globalThis.say(kind, p); }, [kind, p]); await idle(page); };

// ---- what it may watch: the names a JavaScript object has of its own accord are no keys of the page's
await expecting(/ignored a message/, async () => {
  for (const key of ["constructor", "toString", "__proto__", "page.source", "ui", "ui.constructor"]) {
    const r = await look(sums, async (key) => { const { ok, p } = await globalThis.asks("declare", { watches: [key] }); return { ok, p: ok ? [...Object.keys(p.models ?? {}), ...Object.values(p.set)] : p }; }, key);
    check(r.ok ? r.p.every((v) => v === null) : r.p === "unknown kind", `nothing of the page is told for watching ${key}`, r);
  }
});

// ---- its tasks: none may pass for the page's own Upload row, nor be one the next list could not take away
await expecting(/ignored a message: tasks.list/, async () => {
  const rows = () => look(page, () => [...document.querySelectorAll("#gt-tasks > li[data-task]")].map((li) => li.dataset.task).join());
  await says(tasks, "tasks.list", { tasks: [{ key: "a", name: "A" }], unticks: false, items: false });
  const was = await rows();
  for (const [what, keys] of [["the page's own", ["submit"]], ["no key", [""]], ["one twice", ["b", "b"]]]) {
    await says(tasks, "tasks.list", { tasks: keys.map((key) => ({ key, name: "Update Common Model" })), unticks: false, items: false });
    check(was === "a,submit" && await rows() === was, `a list of tasks with ${what} is refused whole`, await rows());
  }
});

await page.context().close();
await done();
