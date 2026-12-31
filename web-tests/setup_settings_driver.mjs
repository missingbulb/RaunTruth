// Drives how Study Setup's settings and stage save where the study's settings file meets another change (req/checks/store-matrix) in headless
// Chromium on TestStudy, against the stand-in Google of stand_in_drive.mjs serving ROOT: a name, a look and a promotion saved as the network goes, over a
// file edited, renamed, deleted or binned elsewhere, and signed out in another tab. What each setting does is setup_study_saga_driver.mjs's.
// How it works: each case is wrapped in a covering() claim (store_cells.mjs), a save's write held by the Drive fake while the world
// changes behind the page. Exits 1 on a failed check, 2 when it cannot run.
//   node web-tests/setup_settings_driver.mjs ANSWERS STUDIES ROOT
import { standIn, check, idle, held, aspect, stageAct, unsettled, expecting, until, look } from "./world.mjs";
import { covering } from "./instruments/store_cells.mjs";

const [answers, studies, rootDir] = process.argv.slice(2);
const { w, root, ROOT, EMAIL, studyFile, open, imagesInData, done, deviceOf } = await standIn({ answers, studies, rootDir, rooted: true });

w.github.serves("teststudy", { schema: { title: "Fake model format", description: "The format, version 4 of it." } });
imagesInData(EMAIL);
studyFile({ title: "Widgets", areas_by: "owner", stage: "Develop" });

let page;
// each part runs on its own, a part that cannot go on said to have failed and the next one run
const section = async (name, run) => { try { await run(); } catch (e) { check(false, `${name}: could not go on`, String(e.message).split("\n")[0]); await (page && deviceOf(page)?.close())?.catch(() => {}); } };
const study = () => root.study();
const status = (page) => look(page, () => $("#status").textContent);
const value = (page, sel) => page.inputValue(sel);
const settingsOpen = async (options = {}) => {
  const page = await open(true, { setup: true, ...options });
  await page.waitForFunction(() => document.querySelectorAll("#setup-rail [data-folder]").length >= 1);
  await idle(page);
  return page;
};

// ---------- the store matrix's cells of a settings row's save and the stage's (req/checks/store-matrix) ----------
// each change made behind the page while it rests, or under the save's write held for it
await section("Saves meeting a change", async () => {
  page = await settingsOpen();
  await aspect(page, "about");
  const file = () => root.studyFile();
  const stageSaid = () => look(page, () => ({ text: $("#stage-msg").textContent, err: $("#stage-msg").classList.contains("err") }));
  const named = (name, { held: on = false } = {}) => page.fill("#set-name", name).then(() => (on ? unsettled(page) : page).press("#set-name", "Enter"));
  const promote = async ({ held: on = false } = {}) => { await stageAct(page, "#stage-up"); await (on ? unsettled(page) : page).click("#stage-change-go"); };
  // the settings file's write held from act() on, and the network cut once it is asked; returns what lets it go and the network back
  const cutUnder = async (act, shown) => {
    const h = held(), id = file().id;
    w.driveHolds((c) => (c.kind === "write" && c.id === id ? h.hold() : null));
    await act();
    await h.asked;
    await deviceOf(page).goesOffline(page, { cutting: true });
    await shown();
    return async () => { w.driveHolds(null); h.release(); await deviceOf(page).backOnline(page); await idle(page); };
  };
  // the settings file's write held from act() on, and change() made to the world while it is
  const underWrite = async (act, change) => {
    const h = held(), id = file().id;
    w.driveHolds((c) => (c.kind === "write" && c.id === id ? h.hold() : null));
    await act();
    await h.asked;
    await change();
    w.driveHolds(null); h.release();
    await idle(page);
  };
  let back;
  await expecting(/not saved|not synced|offline|disconnected/i, async () => {
    await covering(page, "setup.settings", "copy", "offline", async () => {
      back = await cutUnder(() => named("Offline name", { held: true }), () => until(page, () => /^Not saved/.test($("#status").textContent)));
      await check(/offline|internet/i.test(await status(page)), "a name saved as the network goes: the status line says it was not saved, and why", await status(page));
    });
    await back();
    await covering(page, "setup.stage", "copy", "offline", async () => {
      back = await cutUnder(() => promote({ held: true }), () => until(page, () => $("#stage-msg").classList.contains("err")));
      const said = await stageSaid();
      await check(/offline|internet/i.test(said.text) && study().stage === "Develop", "a promotion saved as the network goes: the stage says why it did not move", said);
    });
    await back();
  });
  // the held writes, let go, went through
  studyFile({ stage: "Develop", title: "Gadgets" });
  // the looks changed elsewhere since the page showed them: a look changed here is not saved over them, the status line says why
  // and the page shows them as they are now; changed again, it is saved beside the other
  const mark = async (colour) => { await page.fill("#look-fx-mark", colour); await idle(page); };
  await aspect(page, "model-view");
  await mark("#111111");
  studyFile({ looks: { "fx-mark": { colour: "#222222", width: 4 } } });
  await expecting(/not saved/i, async () => {
    await covering(page, "setup.settings", "copy", "edited", async () => {
      await mark("#333333");
      await check(JSON.stringify(study().looks) === JSON.stringify({ "fx-mark": { colour: "#222222", width: 4 } }) && /^Not saved/.test(await status(page)) && /changed elsewhere/.test(await status(page)),
        "a look changed over looks changed elsewhere is not saved, and the status line says why", { looks: study().looks, said: await status(page) });
    });
  });
  await check(await value(page, "#look-fx-mark") === "#222222" && await value(page, "#look-fx-mark-w") === "4", "and the page shows the looks as they are now", await value(page, "#look-fx-mark"));
  await mark("#333333");
  await check(JSON.stringify(study().looks) === JSON.stringify({ "fx-mark": { colour: "#333333", width: 4 } }), "changed again, the look is saved, the width set elsewhere kept", study().looks);
  studyFile({ stage: "Setup" });
  await covering(page, "setup.stage", "copy", "edited", async () => {
    await promote();
    const said = await stageSaid();
    await check(said.err && /changed elsewhere/.test(said.text) && study().stage === "Setup", "the stage moved elsewhere: the promotion is not saved, and the stage says why", said);
  });
  studyFile({ stage: "Develop" });
  await deviceOf(page).close();
  page = await settingsOpen();
  await aspect(page, "about");
  const was = file().name;
  w.renameFile(file(), "renamed.json");
  const renamedFile = w.driveFiles().find((g) => g.parent === ROOT && g.name === "renamed.json");
  await expecting(/not saved/i, async () => {
    await covering(page, "setup.settings", "copy", "renamed", async () => {
      await named("Renamed name");
      await check(/renamed or moved/.test(await status(page)) && JSON.parse(renamedFile.bytes.toString()).title === "Gadgets", "the settings file renamed elsewhere: the name is not saved, and the status line says why", await status(page));
    });
  });
  await covering(page, "setup.stage", "copy", "renamed", async () => {
    await promote();
    const said = await stageSaid();
    await check(said.err && /renamed or moved/.test(said.text), "the settings file renamed elsewhere: the promotion is not saved, and the stage says why", said);
  });
  w.renameFile(renamedFile, was);
  // last, as they take the settings file away: deleted as a name is written, then binned as a promotion is
  await expecting(/not saved|not found|404/i, async () => {
    await covering(page, "setup.settings", "copy", "deleted", async () => {
      const gone = file();
      await underWrite(() => named("Deleted name", { held: true }), () => w.removeFile(gone));
      await check(/^Not saved/.test(await status(page)), "the settings file deleted as a name is written: the status line says it was not saved", await status(page));
    });
  });
  // a settings file there again, as Study Setup elsewhere would make it
  studyFile({ stage: "Develop", title: "Gadgets" });
  // the file the page last read, deleted since, is asked for at once with the root's listing, which names the new one
  await expecting(/404/, async () => {
    await covering(page, "setup.stage", "copy", "trashed", async () => {
      await underWrite(() => promote({ held: true }), () => w.trashFile(file()));
      const said = await stageSaid();
      await check(said.err && /bin/i.test(said.text), "the settings file binned as a promotion is written: the stage says it is in the bin", said);
    });
  });
  // last, as it signs the page out: signed out in another tab as a name is written, the write held for it
  w.restoreFile(file());
  await expecting(/signed out|not saved|webmanifest|401/i, async () => {
    // the name sent and the sign-out made before the case, which lets the write go
    const h = held(), id = file().id;
    w.driveHolds((c) => (c.kind === "write" && c.id === id ? h.hold() : null));
    await named("Signed out name", { held: true });
    await h.asked;
    await w.device().signedOutElsewhere(page, { cutting: true });
    await covering(page, "setup.settings", "copy", "signed-out", async () => {
      w.driveHolds(null); h.release();
      await idle(page);
      await check(/signed out/i.test(await status(page)) && study().title === "Gadgets", "signed out elsewhere as a name is written: the status line says it was not saved, and why", await status(page));
    });
  });
  await deviceOf(page).close();
});

studyFile({ stage: "Develop" });
// on a page of its own, as it signs the page out: signed out in another tab as a promotion is written, the write held for it
await section("A promotion meeting a sign-out", async () => {
  page = await settingsOpen();
  const stageWas = study().stage;
  const h = held(), id = root.studyFile().id;
  w.driveHolds((c) => (c.kind === "write" && c.id === id ? h.hold() : null));
  await expecting(/signed out|not saved|webmanifest|401/i, async () => {
    // the promotion sent and the sign-out made before the case, which lets the write go
    await stageAct(page, "#stage-up");
    await unsettled(page).click("#stage-change-go");
    await h.asked;
    await w.device().signedOutElsewhere(page, { cutting: true });
    await covering(page, "setup.stage", "copy", "signed-out", async () => {
      w.driveHolds(null); h.release();
      await until(page, () => $("#stage-msg").classList.contains("err"));
      await idle(page);
      const said = await look(page, () => $("#stage-msg").textContent);
      await check(/signed out/i.test(said) && study().stage === stageWas, "signed out elsewhere as a promotion is written: the stage says why it did not move", said);
    });
  });
  await deviceOf(page).close();
});

await done(0);
