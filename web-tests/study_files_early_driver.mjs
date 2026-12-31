// Drives req/shell/study/files-early in headless Chromium against the Drive fake, every answer of it held but the members
// batch's: the study's own files under its web/ (its stylesheets and icon aside) are asked for once that batch lets the
// study open, before Drive has answered any read of its storage, and once Drive answers the study opens asking for none of
// its own that it had not asked for then. Exits 1 on a failed check.
//   node web-tests/study_files_early_driver.mjs
import { testWorld, check, idle, untilHeard, look } from "./world.mjs";
import { STEP, BOOT } from "./deadlines.mjs";

const w = await testWorld();
try {
  w.site.withGoogle();
  const ada = w.user("ada@acme.example").named("Ada");
  const root = w.folder("Root").readableBy(ada).writableBy(ada), data = root.folder("Data");
  data.readableBy(ada).writableBy(ada);
  root.saysStudy({ title: "Root's own title", stage: "Develop", folders: [data.id] });
  w.studies.rootedAt("teststudy", root);
  w.studies.editList((list) => [...(Array.isArray(list) ? list.filter((m) => !m.root) : []), { id: "teststudy", title: "Test study", stage: "Develop", root: root.id }]);

  // the study's own files the visit asks for, by their path under the study's folder, heard from the device's first request;
  // a wake for each request heard and each call Drive holds
  const OWN = "/studies/teststudy/web/", ownFile = (url) => { const p = new URL(url).pathname; return p.startsWith(OWN) && !/\.css$|\/icon\.svg$/.test(p) ? p : null; };
  // its page module's parts, and what its two panels, each in a frame of its own, are made of (req/shell/study/sandbox/panels)
  const PARTS = ["model-view-layer/layer.js", "model-edit-layer/edit.js", "context-menu/menu.js", "model/count.js", "model/marks.js"];
  const PANELS = ["ground-truth-tasks/tasks.js", "ground-truth-tasks/tasks.html", "summary-box/summary.js", "summary-box/summary.html"];
  let wake = () => {};
  const next = () => new Promise((ok) => { wake = ok; });
  // true once fn holds, false past a step: what never comes is a failed check, never a hang
  const heard = (fn) => untilHeard(fn, next, { timeout: STEP });
  const visit = async (until) => {
    const asked = [], device = w.device().signedInAs(ada).hears((url) => { const p = ownFile(url); if (p && !asked.includes(p)) { asked.push(p); wake(); } });
    return { page: await device.opens("teststudy", { until }), asked };
  };

  // ---- every answer of Drive's held but the members batch's, which lets the study open: the study's own files asked for
  // before Drive answers anything more are all it asks for
  const held = [];
  w.driveHolds((call) => call.batched ? null : new Promise((ok) => { held.push({ call, release: ok }); wake(); }));
  const { page, asked } = await visit("none");
  // the members batch, asked beside the study's root listing in either order
  const batch = () => held.find((h) => h.call.kind === "batch");
  check(await heard(batch), "the page asks Drive whether Ada may open the study", held.map((h) => h.call.kind));
  check(!asked.length, "and asks for none of the study's own files before it is told", asked);
  const members = batch();
  held.splice(held.indexOf(members), 1);
  members.release();
  // the page module, its parts and the rest each come once the one naming it has: each wave asked while Drive is held
  check(await heard(() => asked.some((p) => p.endsWith("/teststudy.js")) && [...PARTS, ...PANELS].every((f) => asked.includes(OWN + f))
    && asked.some((p) => p.endsWith("/algorithms.json")) && asked.some((p) => p.endsWith("/gt_actions.js"))), "the study's page module, parts, panels, actions and algorithms are asked for while the rest of Drive is held", asked);
  const before = asked.slice().sort();
  check(w.driveCalls().filter((c) => !c.batched && c.answered != null).length === 1 && held.length > 0, "Drive has answered the members batch alone, with reads of the study's storage still held", held.map((h) => h.call.kind));
  // Drive's answers let go, those held and each to come: the study opens, asking for nothing more of its own
  w.driveHolds(null);
  for (const h of held.splice(0)) h.release();
  await page.waitForFunction(() => document.querySelector("#status")?.textContent.startsWith("Ready"), null, { timeout: BOOT });
  check(await look(page, () => document.title === "Root's own title"), "the study opens once Drive answers", await look(page, () => document.title));
  await idle(page);
  check(JSON.stringify(asked.slice().sort()) === JSON.stringify(before), "each of the study's own files it asks for was asked for before Drive answered its storage's reads",
    { after: asked.filter((p) => !before.includes(p)) });
} finally {
  await w.end();
}
