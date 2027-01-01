// Drives req/shell/study/remembered-reads in headless Chromium against the Drive fake, every answer of it held and released
// one round at a time: a signed-in visit keeps, with the sign-in, the ids of the study's settings file and index file and of
// the common model it loaded; a later visit on a device keeping them reads all three in the first round, beside the root's
// listing that validates them, and asks Drive for nothing twice. A remembered id that no longer names the study's file
// costs its wasted read, the page then reads the right file and never draws the wrong one; one of a file since deleted
// fails quietly, Drive's logo never saying a failure; another account's ids are never used. Study Setup reads by the same
// ids in its first round, under the same checks, and a returning manager's open of files already current reads each once
// and writes nothing. Exits 1 on a failed check.
// How it works: the Drive fake holds every answer, each named by what it reads; the test releases them round by
// round and asserts what each round asks for. Scripts of its own run before the page's record, frame by frame or by a
// mutation observer, whether a stale title was ever drawn or Drive's logo ever said a failure: moments no state shows.
//   node web-tests/study_remembered_reads_driver.mjs
import { createHash } from "node:crypto";
import { testWorld, check, expecting, modelBytes, image, idle, untilHeard, orMissed } from "./world.mjs";
import { STEP, BOOT } from "./deadlines.mjs";
import { learnedOn } from "./device_storage.mjs";
import { modelName } from "../web/formats/image_names.js";

const TITLE = "Root's own title", STALE = "A title from before";
const w = await testWorld(), drive = w.drive;
try {
  w.site.withGoogle();
  const ada = w.user("ada@acme.example").named("Ada"), bob = w.user("bob@acme.example").named("Bob");
  const root = w.folder("Root").readableBy(ada).writableBy(ada).readableBy(bob), data = root.folder("Data");
  data.readableBy(ada).writableBy(ada).readableBy(bob);
  root.saysStudy({ title: TITLE, stage: "Develop", folders: [data.id] });
  w.studies.rootedAt("teststudy", root);
  w.studies.editList((list) => [...(Array.isArray(list) ? list.filter((m) => !m.root) : []), { id: "teststudy", title: "Test study", stage: "Develop", root: root.id }]);
  const picture = image.png("first.png", { width: 96, seed: 1 }), file = data.holds(picture), sha = createHash("sha256").update(picture.bytes).digest("hex");
  root.indexes([{ id: file.id, name: file.name, folder: data.id, path: ["Data"], size: file.bytes.length, sha, modified: null }]);
  const model = data.holds({ name: modelName("first.png"), bytes: await modelBytes({ created: "2026-11-01T10:00:00Z", tagger: ada.email,
    image: { name: "first.png", sha256: sha }, labels: [{ threshold: 100, count: 7 }], marks: [{ id: "m1", x: 12, y: 12 }], checked: true }) }, { bySite: true });
  const idOf = (name) => drive.files.find((f) => f.parent === root.id && f.name === name)?.id;
  const SETTINGS = idOf("rauntruth-study.json"), INDEX = idOf("RaunTruth-images.json");
  // the study's settings and index files as they were before being replaced: moved out of the root, the settings file's
  // title an older one
  const before = w.folder("Before").readableBy(ada);
  const oldSettings = before.holds({ name: "rauntruth-study.json", bytes: Buffer.from(JSON.stringify({ ...root.study(), title: STALE })) });
  const oldIndex = before.holds({ name: "RaunTruth-images.json", bytes: drive.get(INDEX).bytes });

  const named = new Map([[root.id, "root"], [data.id, "data folder"], [SETTINGS, "settings"], [INDEX, "index"], [file.id, "image"], [model.id, "model"],
    [oldSettings.id, "old settings"], [oldIndex.id, "old index"]]);
  const said = (id) => named.get(id) ?? id;
  let settingsAnswered = false;
  // a batch request by what it carries: who may read the study's folders, who may write them, or the questions of one moment
  const what = (c) => (c.kind === "batch" ? (c.carries.every((p) => /canAddChildren/.test(p.fields)) ? "roles batch" : c.carries.some((p) => p.fields === "id") ? "members batch" : `batch: ${c.carries.map(what).sort().join(" + ")}`)
    : c.kind === "list" ? `listing of ${said(c.parent)}${c.names ? " for " + c.names.join(",") : ""}` : `${c.kind} of ${said(c.id)}`);
  const held = [];
  let wake = () => {};
  const next = () => new Promise((ok) => { wake = ok; });
  const holding = (call) => {
    if (call.batched) return null;
    call.what = what(call);
    return new Promise((ok) => { held.push({ call, ok }); wake(); });
  };
  drive.hold = holding;
  const waiting = (name) => held.find((h) => h.call.what === name);
  const asked = (...names) => untilHeard(() => names.every(waiting), next, { timeout: STEP });
  const release = (...names) => {
    for (const h of held.filter((x) => names.includes(x.call.what))) { held.splice(held.indexOf(h), 1); if (h.call.what === "download of settings") settingsAnswered = true; h.ok(); }
  };
  const heldNow = () => held.map((h) => h.call.what).sort();
  const drain = async (page, done, arg = null) => {
    const reached = orMissed(page.waitForFunction(done, arg, { timeout: BOOT }));
    let over = false;
    reached.then(() => { over = true; wake(); });
    while (!over) {
      if (held.length) release(...heldNow());
      else await next();
    }
    return reached;
  };
  const modelShown = () => window.shellForTests?.page?.get("analysis") === "view";
  // a visit to the image's address with its model: the device, and what it asked of Drive
  const visit = async (device, { watch = false, setup = false } = {}) => {
    settingsAnswered = false;
    const ctx = await device.context();
    if (watch) await ctx.addInitScript((t) => {
      if (window !== window.top) return;
      window.staleDrawn = false;
      const look = () => { if (document.title.includes(t) || document.querySelector("#title")?.textContent.includes(t)) window.staleDrawn = true; requestAnimationFrame(look); };
      requestAnimationFrame(look);
    }, STALE);
    const from = drive.calls.length, page = setup ? await device.visits("/web/setup?study=teststudy", { until: "none" })
      : await device.opens(`teststudy#${sha.slice(0, 7)}+model`, { until: "none" });
    return { page, from, calls: () => drive.calls.slice(from).filter((c) => !c.batched).map((c) => c.what).sort() };
  };
  const firstRound = ["listing of root", "members batch"];

  // ---- ada's first visit on this device: what it keeps of the study's files
  const first = await visit(w.device().signedInAs(ada));
  check(await drain(first.page, modelShown), "a first visit opens the image with its model");
  await idle(first.page);
  const kept = await learnedOn(first.page, "files:teststudy");
  check(JSON.stringify(kept) === JSON.stringify({ by: `google:${ada.email}`, root: root.id, settings: SETTINGS, index: INDEX, models: { [sha]: model.id } }),
    "the visit keeps, with the sign-in, the ids of the study's settings and index files and of the model it loaded", kept);
  await first.page.context().close();

  // ---- a later visit on a device keeping them: the three read in the first round, beside the listing that validates them
  const later = await visit(w.device().signedInAs(ada, { learned: { "files:teststudy": kept } }));
  check(await asked(...firstRound, "download of settings", "download of index", "download of model"),
    "a later visit reads the settings file, the index file and the model by the ids it keeps, beside the root's listing and the members batch", heldNow());
  check(await drain(later.page, modelShown), "and opens the image with its model");
  await idle(later.page);
  const ASKED = ["batch: listing of data folder for first_areas.json", "batch: listing of data folder for first_model.json", "download of image", "download of index", "download of model", "download of settings",
    "listing of root", "members batch", "roles batch"];
  check(JSON.stringify(later.calls()) === JSON.stringify(ASKED), "asking Drive for the same requests as a first visit, none twice", later.calls());
  await later.page.context().close();

  // ---- ids kept from before the files were replaced: the wasted reads, then the study's own files, the old never drawn
  const stale = await visit(w.device().signedInAs(ada, { learned: { "files:teststudy": { ...kept, settings: oldSettings.id, index: oldIndex.id } } }), { watch: true });
  check(await asked(...firstRound, "download of old settings", "download of old index"), "ids that no longer name the study's files are read in the first round all the same", heldNow());
  check(await drain(stale.page, modelShown), "the image still opens with its model");
  await idle(stale.page);
  check(await stale.page.evaluate((t) => document.title.includes(t) && document.querySelector("#title").textContent.includes(t), TITLE)
    && !(await stale.page.evaluate(() => window.staleDrawn)), "the study is drawn as its own settings file says, never as the old one did");
  check(["download of settings", "download of index"].every((c) => stale.calls().includes(c)), "the study's own files read once the root's listing names them", stale.calls());
  check(JSON.stringify(await learnedOn(stale.page, "files:teststudy")) === JSON.stringify(kept), "and their ids kept in place of the old ones");
  await stale.page.context().close();

  // ---- ids of files since deleted: their reads miss, which neither Drive's logo nor the page reports as a failure
  const GONE = "deletedfile000000000001", GONE_INDEX = "deletedfile000000000002", GONE_MODEL = "deletedfile000000000003";
  named.set(GONE, "deleted settings").set(GONE_INDEX, "deleted index").set(GONE_MODEL, "deleted model");
  const deleted = w.device().signedInAs(ada, { learned: { "files:teststudy": { ...kept, settings: GONE, index: GONE_INDEX, models: { [sha]: GONE_MODEL } } } });
  await (await deleted.context()).addInitScript(() => {
    if (window !== window.top) return;
    window.driveFailed = false;
    new MutationObserver(() => { if (document.querySelector('.net-call[data-server="drive"].failed')) window.driveFailed = true; })
      .observe(document, { subtree: true, childList: true, attributes: true, attributeFilter: ["class"] });
  });
  // the browser itself logs each answer of 404 to a fetch, which no page code can keep from the console: those lines alone
  await expecting(/status of 404/, async () => {
    const gone = await visit(deleted);
    check(await asked(...firstRound, "download of deleted settings", "download of deleted index", "download of deleted model"),
      "ids of files since deleted are read in the first round all the same", heldNow());
    check(await drain(gone.page, modelShown), "and the image opens with its model");
    await idle(gone.page);
    check(await gone.page.evaluate((t) => document.querySelector("#title").textContent.includes(t), TITLE), "the study drawn as its own settings file says");
    check(!(await gone.page.evaluate(() => window.driveFailed)), "Drive's logo never says a failure for the reads that missed");
    await gone.page.context().close();
  });

  // ---- another account signed in on a device holding ada's ids: none of them read
  const other = await visit(w.device().signedInAs(bob, { learned: { "files:teststudy": kept } }));
  check(await asked(...firstRound), "another account's visit lists the root", heldNow());
  check(!["download of settings", "download of index", "download of model"].some(waiting), "and reads nothing by the ids kept for another account", heldNow());
  release(...heldNow());
  check(await drain(other.page, (t) => !!document.querySelector("#title")?.textContent.includes(t), TITLE), "and opens the study");
  // what the page asks after it goes unheld
  drive.hold = () => null;
  release(...heldNow());
  await idle(other.page);
  await other.page.context().close();

  // ---- Study Setup: the same reads by the same ids in its first round, beside the members batch, under the same checks.
  // Its sharing check asks Drive by the site's key whether the study's files are shared by link, which in this world they
  // are not: the browser's own line for each 404 is all that may come of it
  await expecting(/status of 404/, async () => {
    // a manager's visit before, which leaves the study's files as Study Setup keeps them: what a returning manager meets
    drive.hold = () => null;
    const before = w.device().signedInAs(ada);
    await idle(await before.opensSetup("teststudy", { until: "none" }));
    await before.close();
    drive.hold = holding;
    const titled = (t) => !!document.querySelector("#title")?.textContent.includes(t);
    const setup = await visit(w.device().signedInAs(ada, { learned: { "files:teststudy": kept } }), { setup: true });
    check(await asked("members batch", "download of settings", "download of index", "listing of root"), "Study Setup reads the settings and index files by the ids it keeps and lists the root, beside the members batch", heldNow());
    // the sharing a manager's open reads ahead: asked of no account the device does not remember managing the study
    check(!held.some((h) => /^details of /.test(h.call.what)), "asking nothing of the study's sharing ahead for an account not kept as its manager", heldNow());
    check(await drain(setup.page, titled, TITLE), "and opens the study");
    drive.hold = () => null;
    release(...heldNow());
    await idle(setup.page);
    // the whole open, its files already as it would write them: each read once, the root listed once, nothing written
    const sent = drive.calls.slice(setup.from).filter((c) => !c.batched), of = (kind, id) => sent.filter((c) => c.kind === kind && (c.id ?? c.parent) === id).length;
    check([SETTINGS, INDEX].every((id) => of("download", id) === 1) && of("list", root.id) === 1 && !sent.some((c) => c.kind === "write"),
      "asking for each once as it opens and writing nothing", sent.map((c) => `${c.kind} of ${said(c.id ?? c.parent)}`));
    await setup.page.context().close();
    drive.hold = holding;
    const staleSetup = await visit(w.device().signedInAs(ada, { learned: { "files:teststudy": { ...kept, settings: oldSettings.id, index: oldIndex.id } } }), { watch: true, setup: true });
    check(await asked("members batch", "download of old settings", "download of old index"), "Study Setup reads ids that no longer name the study's files all the same", heldNow());
    check(await drain(staleSetup.page, titled, TITLE), "then opens the study as its own settings file says");
    drive.hold = () => null;
    release(...heldNow());
    await idle(staleSetup.page);
    check(!(await staleSetup.page.evaluate(() => window.staleDrawn)), "never drawing what the old one said");
    await staleSetup.page.context().close();
    drive.hold = holding;
    const otherSetup = await visit(w.device().signedInAs(bob, { learned: { "files:teststudy": kept } }), { setup: true });
    check(await asked("members batch"), "another account's Study Setup asks the members batch", heldNow());
    check(!waiting("listing of root"), "and lists the root no sooner than the check says it may open the study", heldNow());
    check(!["download of settings", "download of index"].some(waiting), "and reads nothing by the ids kept for another account", heldNow());
    check(await drain(otherSetup.page, titled, TITLE), "and opens the study");
    drive.hold = () => null;
    release(...heldNow());
    await idle(otherSetup.page);
    await otherSetup.page.context().close();
  }, { maybe: true });
} finally {
  await w.end();
}
