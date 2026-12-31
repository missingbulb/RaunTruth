// A study whose page code runs in the sandbox, on the study page (req/shell/study/sandbox/unanswering): one that
// comes in says nothing; one that throws, floods, never comes in or loops there has the status line say it stopped,
// beside a button that starts it again, and the page's own controls work meanwhile.
//   node web-tests/sandboxed_study_driver.mjs
import { check, expecting, look, testWorld, timePasses, unsettled, until } from "./world.mjs";

// each study's code, and what must pass on the page's clock before it is said to have stopped
// (that one started again comes in is the realm's to show, sandbox_realm_driver.mjs: a study here fails each time)
const STUDIES = {
  "comes in": { text: "export const mount = () => {};" },
  throws: { text: 'export const mount = () => { throw new Error("it broke"); };', warns: /it broke/ },
  floods: { text: "export const mount = (shell) => { for (let i = 0; i < 5000; i++) shell.work.during(0); };" },
  "never comes in": { text: "export const mount = (shell) => shell.work.during(new Promise(() => {}));", passes: 11000 },
  loops: { text: "export const mount = (shell) => { shell.work.during(0); for (;;); };", passes: 11000 },
};
const STOPPED = "This study stopped answering.";
const shows = (page) => look(page, () => ({ text: document.querySelector("#status").textContent, err: document.querySelector("#status").classList.contains("err"),
  button: document.querySelector("#status-fix").checkVisibility() ? document.querySelector("#status-fix").textContent : null }));

// (one that warns has the browser to itself: its warning is waited for until every page is at rest)
for (const [what, study] of Object.entries(STUDIES).filter(([, study]) => study.warns)) await expecting(study.warns, () => tried(what, study));
await Promise.all(Object.entries(STUDIES).filter(([, study]) => !study.warns).map(([what, study]) => tried(what, study)));

async function tried(what, { text, passes = 0 }) {
  const w = await testWorld({ serves: {
    "/web/shell/sandboxed.js": 'export const SANDBOXED = new Set(["teststudy"]);',
    "/studies/teststudy/web/teststudy.js": text,
  } });
  // (a study that stops may do so before the page is ready, which its line then does not say)
  const page = await w.device().dated().opens("teststudy", { until: "title" });
  const stopped = () => until(page, (text) => document.querySelector("#status").textContent === text, STOPPED);
  if (what === "comes in") {
    await until(page, () => document.querySelector("#status").textContent.startsWith("Ready"));
    const { button, err } = await shows(page);
    check(button === null && !err, "a study that comes in has nothing said of it", { button, err });
    return w.end();
  }
  // the study's code running, which its work says: the time it has to answer is then under way
  const runs = () => until(page, () => window.shellForTests?.work.doing.includes("the study's own work"));
  if (passes) { await runs(); await timePasses(page, passes, { cutting: true }); }
  await stopped();
  const { button, err } = await shows(page);
  check(button === "Restart study" && err, `a study that ${what} is said to have stopped, with a way to start it again`, { button, err });
  check(await look(page, () => document.querySelectorAll("iframe").length) === 0, `a study that ${what}: its frame is gone`);
  const theme = () => look(page, () => document.documentElement.dataset.theme ?? "");
  const was = await theme();
  await page.click("#theme");
  check(await theme() !== was, `a study that ${what}: the page's own controls work`);
  if (passes) {
    await unsettled(page).click("#status-fix");
    await runs();
    check(!(await shows(page)).err, `a study that ${what}: started again, nothing is said of it`);
    await timePasses(page, passes, { cutting: true });
    await stopped();
    check((await shows(page)).button === "Restart study", `a study that ${what}: failing again, it is said again`);
  }
  await w.end();
}
