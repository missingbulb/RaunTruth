// Drives req/shell/study/early-reads in headless Chromium against the Drive fake, every answer of it held and released one
// round at a time, so what is asked before what is an order the test sets rather than a time it guesses: the study's root
// is read while the members batch is still unanswered, and nothing read from it is drawn before that batch lets the study
// open; the image the address names is downloaded as soon as the index is in, the roles batch still unanswered, and its
// model looked for beside that download; and the load asks Drive for the same requests as before, none removed, the image's
// areas file looked up and downloaded the only ones added (req/shell/data/areas-file).
// Signed out, a study whose root is for its members alone draws nothing from it. Exits 1 on a failed check.
// How it works: the Drive fake holds every answer, each named by what it reads; the test releases them by name round
// by round, so the order of reads is one it sets, and asserts what each round asks for. Signed out, a script of
// its own run before the page's samples every frame for the root's title, since a title drawn and taken away again is
// a moment no state shows.
//   node web-tests/study_reads_order_driver.mjs
import { createHash } from "node:crypto";
import { testWorld, check, expecting, modelBytes, image, idle, untilHeard, orMissed } from "./world.mjs";
import { STEP, BOOT } from "./deadlines.mjs";
import { frames } from "./page_frames.mjs";
import { modelName } from "../web/formats/image_names.js";

const TITLE = "Root's own title";
const w = await testWorld(), drive = w.drive;
try {
  w.site.withGoogle();
  const ada = w.user("ada@acme.example").named("Ada");
  const root = w.folder("Root").readableBy(ada).writableBy(ada), data = root.folder("Data");
  data.readableBy(ada).writableBy(ada);
  root.saysStudy({ title: TITLE, stage: "Develop", folders: [data.id] });
  w.studies.rootedAt("teststudy", root);
  w.studies.editList((list) => [...(Array.isArray(list) ? list.filter((m) => !m.root) : []), { id: "teststudy", title: "Test study", stage: "Develop", root: root.id }]);
  const pictures = [image.png("first.png", { width: 96, seed: 1 }), image.png("second.png", { width: 96, seed: 2 })];
  const files = pictures.map((p) => data.holds(p)), sha = pictures.map((p) => createHash("sha256").update(p.bytes).digest("hex"));
  root.indexes(files.map((f, k) => ({ id: f.id, name: f.name, folder: data.id, path: ["Data"], size: f.bytes.length, sha: sha[k], modified: null })));
  const model = data.holds({ name: modelName("second.png"), bytes: await modelBytes({ created: "2026-11-01T10:00:00Z", tagger: ada.email,
    image: { name: "second.png", sha256: sha[1] }, labels: [{ threshold: 100, count: 7 }], marks: [{ id: "m1", x: 12, y: 12 }], checked: true }) }, { bySite: true });
  // its areas file beside it (req/shell/data/areas-file), read once the lookup finds it
  const areas = data.holdsAreas(files[1], { damaged: [[[4, 4], [20, 4], [20, 20], [4, 20]]] });
  const idOf = (name) => drive.files.find((f) => f.parent === root.id && f.name === name)?.id;
  const SETTINGS = idOf("rauntruth-study.json"), INDEX = idOf("RaunTruth-images.json");

  // what each call to Drive is, by what it reads; a batch is told apart by when it is asked, as the canWrite batch can only be
  // asked once the settings file has answered, and the members batch is asked before
  const named = new Map([[root.id, "root"], [data.id, "data folder"], [SETTINGS, "settings"], [INDEX, "index"], [files[1].id, "image"], [model.id, "model"], [areas.id, "areas"]]);
  const said = (id) => named.get(id) ?? id;
  let settingsAnswered = false;
  // a batch request by what it carries: who may read the study's folders, who may write them, or the questions of one moment
  const what = (c) => (c.kind === "batch" ? (c.carries.every((p) => /canAddChildren/.test(p.fields)) ? "roles batch" : c.carries.some((p) => p.fields === "id") ? "members batch" : `batch: ${c.carries.map(what).sort().join(" + ")}`)
    : c.kind === "list" ? `listing of ${said(c.parent)}${c.names ? " for " + c.names.join(",") : ""}` : `${c.kind} of ${said(c.id)}`);

  // every answer of Drive's held, each call's own (a batch's parts are answered with it); a round is released by name
  // over: the page has reached what it was opened for, and what it asks after that is named and answered at once
  const held = [];
  let wake = () => {}, over = false;
  const next = () => new Promise((ok) => { wake = ok; });
  drive.hold = (call) => {
    if (call.batched) return null;
    call.what = what(call);
    if (over) return null;
    return new Promise((ok) => { held.push({ call, ok }); wake(); });
  };
  const waiting = (name) => held.find((h) => h.call.what === name);
  // true once each call named is held, false past a step: a call that never comes is a failed check, never a hang
  const asked = (...names) => untilHeard(() => names.every(waiting), next, { timeout: STEP });
  const release = (...names) => {
    for (const h of held.filter((x) => names.includes(x.call.what))) { held.splice(held.indexOf(h), 1); if (h.call.what === "download of settings") settingsAnswered = true; h.ok(); }
  };
  const heldNow = () => held.map((h) => h.call.what).sort();
  // everything held let go, round after round, until the page has reached what it was opened for
  const drain = async (page, done) => {
    const reached = orMissed(page.waitForFunction(done, null, { timeout: BOOT }));
    reached.then(() => { over = true; wake(); });
    while (!over) {
      if (held.length) release(...heldNow());
      else await next();
    }
    release(...heldNow());
    return reached;
  };
  // the root's own title drawn anywhere: the header, the tab's title
  const drawnFromRoot = (page) => page.evaluate((t) => document.title.includes(t) || !!document.querySelector("#title")?.textContent.includes(t), TITLE);

  // ---- signed in, opening the second image's address with its model: the reads in their rounds
  const from = drive.calls.length;
  const page = await w.device().signedInAs(ada).opens(`teststudy#${sha[1].slice(0, 7)}+model`, { until: "none" });
  check(await asked("members batch", "listing of root"), "the study's root is listed while the members batch is still unanswered", heldNow());
  release("listing of root");
  check(await asked("download of settings"), "and its settings file read, the members batch still unanswered", heldNow());
  release("download of settings");
  // the root's read taken in by the page, and a frame drawn after it
  await page.waitForFunction(() => !window.shellForTests?.work.doing.includes("the study's root read"));
  await frames(page);
  check(!(await drawnFromRoot(page)), "nothing the root's settings file says is drawn before the members batch lets the study open", await page.evaluate(() => [document.title, document.querySelector("#title")?.textContent]));
  release("members batch");
  check(await asked("download of index", "roles batch"), "once the members batch lets the study open, the index and the roles batch are asked", heldNow());
  release("download of index");
  check(await asked("download of image", "batch: listing of data folder for second_model.json"),
    "the index in, the address's image is downloaded and its model looked for, the roles batch still unanswered", heldNow());
  check(!!waiting("roles batch"), "(the roles batch is still held)", heldNow());
  check(await drain(page, () => window.shellForTests?.page?.get("analysis") === "view"), "every answer let go, the image opens with its model");
  await idle(page);
  check(await drawnFromRoot(page), "and the study is drawn with what its settings file says");
  // the same requests as the load asked before (req/shell/study/early-reads), none removed, the areas file's look-up and
  // download added
  const calls = drive.calls.slice(from).filter((c) => !c.batched).map((c) => c.what).sort();
  const ASKED = ["batch: listing of data folder for second_areas.json", "batch: listing of data folder for second_model.json", "download of areas", "download of image", "download of index", "download of model",
    "download of settings", "listing of root", "members batch", "roles batch"];
  check(JSON.stringify(calls) === JSON.stringify(ASKED), "the load asks Drive for the same requests as it did, each once", calls);
  await page.context().close();
  drive.hold = () => null;

  // ---- signed out, the same study's root for its members alone: the page says it is not open, and draws nothing from the root
  const visitor = w.device();
  const ctx = await visitor.context();
  await ctx.addInitScript((t) => {
    if (window !== window.top) return;
    window.rootDrawn = false;
    const look = () => { if (document.title.includes(t) || document.querySelector("#title")?.textContent.includes(t)) window.rootDrawn = true; requestAnimationFrame(look); };
    requestAnimationFrame(look);
  }, TITLE);
  // Drive refuses the site's key the root, which the browser says of each such answer
  await expecting(/status of 404/, async () => {
    const out = await visitor.opens("teststudy", { until: "none" });
    await out.waitForFunction(() => !/teststudy/.test(location.pathname), null, { timeout: STEP });
    await idle(out);
    check(!(await out.evaluate(() => window.rootDrawn)), "signed out, a study whose root is for its members alone draws nothing from its root");
  });
  await ctx.close();
} finally {
  await w.end();
}
