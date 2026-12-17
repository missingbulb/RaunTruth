// req/checks/store-matrix: Study Setup's Images & Models (web/study-management/data_mode.js) claiming the cells of the places it
// settles a store answer (store_cells.mjs's covering), in headless Chromium on TestStudy against the stand-in Google of
// stand_in_drive.mjs: one page, each cell a change behind it, then the press that makes the place ask, then what the page says;
// the open's read ahead visited again, and last each save signed out of in another tab as it goes, then signed in again here.
// Exits 1 on a failed check, 2 when it cannot run.
//   node web-tests/data_cells_driver.mjs ANSWERS STUDIES ROOT
import { standIn } from "./stand_in_drive.mjs";
import { image } from "./images.mjs";
import { modelBytes } from "./world.mjs";
import { idle, until } from "./page_until.mjs";
import { aspect } from "./setup_page.mjs";
import { expecting, NETWORK_GONE } from "./harness.mjs";
import { held } from "./held.mjs";
import { covering } from "./store_cells.mjs";
import { unsettled } from "./page_acts.mjs";
import { modelName } from "../web/formats/image_names.js";

const [answers, studies, rootDir] = process.argv.slice(2);
const { w, root, drive, studyFile, open, visitedAgain, deviceOf, check, done, origin } = await standIn({ answers, studies, rootDir });
w.github.serves("teststudy", { schema: { title: "Fake model format", description: "The format." } });

// the study's folders: T1 to T7 each a TIFF the page makes a preview of, T3 and T6 holding a previews file of its own page's
// already; S1 to S4 each a picture Drive previews and its model, S2 holding its model summary already; and in Data, G1 to G8,
// offered to add, each of which a load of the folders adds to the study
const data = root.folder("Data");
const tiff = (name) => image.tiff(name, { width: 8, height: 8, planes: 1, value: (p, x, y) => x * 30 + y });
const [t1, t2, t3, t4, t5, t6, t7, s1, s2, s3, s4] = ["T1", "T2", "T3", "T4", "T5", "T6", "T7", "S1", "S2", "S3", "S4"].map((name) => data.folder(name));
// added first, apart from the cases: the open's listing is cut, so this add is the folders' first whole listing, and the
// summaries the page then makes once go with it
const first = data.folder("G0");
const offered = ["G1", "G2", "G3", "G4", "G5", "G6", "G7", "G8"].map((name) => data.folder(name));
const [t1Image, , t3Image] = [t1, t2, t3, t4, t5, t6, t7].map((f) => f.holds(tiff(`${f.name.toLowerCase()}.tif`)));
const [t3Previews, t6Previews] = [t3, t6].map((f) => f.holds({ name: "RaunTruth-previews.tiff", bytes: Buffer.from("not a TIFF") }, { bySite: true }));
const model = async (f, name) => f.holds({ name: modelName(name), bytes: await modelBytes({ created: "2026-11-01T10:00:00Z", image: { name }, labels: [] }) });
const [s1Model, s2Model, s3Model] = await Promise.all([s1, s2, s3, s4].map(async (f, k) => { f.holds(image.png(`${f.name.toLowerCase()}.png`, { width: 8, height: 8, seed: k + 1 })); return model(f, `${f.name.toLowerCase()}.png`); }));
const s2Summary = s2.holds({ name: "RaunTruth-models.json", bytes: Buffer.from("{}") }, { bySite: true });
studyFile({ data: data.id, folders: [t1, t2, t3, t4, t5, t6, t7, s1, s2, s3, s4].map((f) => f.id) });
const settings = root.studyFile();

// the next call Drive gets that pred picks, and every one after it, kept unanswered as the network is cut under them: what
// the page asked of Drive fails as offline. act: what makes the page ask. The network stays off; let() lets the calls go,
// once the cell is over.
let letGo = () => {};
async function cutAt(pred, act) {
  const h = held();
  let caught = false;
  drive.hold = (call) => (caught || pred(call) ? (caught = true, h.hold()) : null);
  letGo = () => { drive.hold = () => null; h.release(); };
  await act();
  await h.asked;
  await page.context().setOffline(true, { cutting: true });
  await until(page, () => window.shellForTests.work.pending === 0);
}
const online = async () => { letGo(); await page.context().setOffline(false); await page.waitForFunction(() => !document.documentElement.classList.contains("offline")); await idle(page); };
// the next call Drive gets that pred picks, kept back until the change is made: what the page asked then meets the change
async function changedAt(pred, act, change) {
  const h = held();
  drive.hold = (call) => (pred(call) ? (drive.hold = () => null, h.hold()) : null);
  await act();
  await h.asked;
  change();
  h.release();
  await idle(page);
}

// the open's first load, the study folders' names held and the network cut under them: each folder goes by no name of its own
const names = held();
drive.hold = (call) => (call.batched && call.fields === "name" ? (drive.hold = () => names.hold(), names.hold()) : null);
const page = await open(true, { at: `${origin}/web/setup?study=teststudy`, study: { files: { from: ["drive"], accept: ".png,.tif" } } });
await expecting(NETWORK_GONE, () => covering(page, "data.folder-names", "id", "offline", async () => {
  await names.asked;
  await page.context().setOffline(true, { cutting: true });
  letGo = () => { drive.hold = () => null; names.release(); };
  await page.waitForFunction(() => document.querySelectorAll("#images-rows .folder-head").length === 11);
  await until(page, () => window.shellForTests.work.pending === 0);
  const heads = await page.evaluate(() => [...document.querySelectorAll("#images-rows .folder-head .group-name")].map((h) => h.textContent));
  await check(heads.every((h) => /Study folder/.test(h)), "the folders' names not read, offline: each folder goes by no name of its own", heads);
}), { maybe: true });
await online();

// ---------- the folders listed again, from Sources ----------
await aspect(page, "sources");
await until(page, () => document.querySelector('[data-panel="sources"][data-read="done"]'));
await idle(page);
const indexLine = () => page.evaluate(() => document.querySelector("#data-index").textContent);
// the next folder Data offers added to the study, which lists the study's folders again: unsettled, for a case holding what it
// asks; added, the folder it added
let added = null;
const addNext = (how = page) => { added = offered.find((f) => !root.study().folders.includes(f.id)); return how.click('[data-panel="sources"] [data-row="unlisted"] button:has-text("Add to study")'); };
const addHeld = () => addNext(unsettled(page));
const ROOT = root.id, SETTINGS = settings.name;
const indexRecord = () => drive.get(root.study().index_file);
// a call picked by then, once one picked by first has come
const afterOne = (first, then) => { let seen = false; return (c) => { if (seen) return then(c); seen = first(c); return false; }; };

await page.click(`[data-panel="sources"] [data-row="unlisted"][data-id="${first.id}"] button:has-text("Add to study")`);
await idle(page);
await expecting(/404/, () => covering(page, "data.listing", "listing", "deleted", async () => {
  w.removeFile(offered[0].record);
  await addNext();
  await check(/not every folder could be listed/.test(await indexLine()), "a folder deleted in Drive before it is listed: the index is not written, as not every folder could be listed", await indexLine());
}));
w.restoreFile(offered[0]);
await expecting(NETWORK_GONE, () => covering(page, "data.listing", "listing", "offline", async () => {
  await cutAt((c) => c.kind === "list" && c.parent === offered[1].id, addHeld);
  await check(/not every folder could be listed/.test(await indexLine()), "offline as a folder is listed: the index is not written", await indexLine());
}), { maybe: true });
await online();
await expecting(NETWORK_GONE, () => covering(page, "data.access", "verdict", "offline", async () => {
  await cutAt((c) => c.batched && /canAddChildren/.test(c.fields), addHeld);
  const said = await page.evaluate(() => [...document.querySelectorAll("#images-rows .folder-head .access")].map((a) => a.dataset.access));
  await check(said.length > 0 && said.every((a) => a === "offline"), "offline as the folders' access is asked: each folder says so", said);
}), { maybe: true });
await online();
// a load that writes the index, which the cells after it change
await addNext();
await check(/written now/.test(await page.evaluate(() => document.querySelector("#images-count").dataset.help)) && !!indexRecord(), "the folders listed whole, the index is written", await indexLine());
await expecting(NETWORK_GONE, () => covering(page, "data.index", "copy", "offline", async () => {
  const index = root.study().index_file;
  await cutAt((c) => c.kind === "write" && c.id === index, addHeld);
  await check(/not written/.test(await indexLine()), "offline as the index is written: the Study index line says it was not", await indexLine());
}), { maybe: true });
await online();
await covering(page, "data.index", "copy", "renamed", async () => {
  await changedAt(afterOne((c) => c.kind === "list" && c.parent === added?.id, (c) => c.kind === "list" && c.parent === ROOT), addHeld, () => w.renameFile(settings, "renamed.json"));
  await check(/not written: .*under its name/.test(await indexLine()), "the study's file renamed in Drive as the index is written: the Study index line says it is not there under its name", await indexLine());
});
w.renameFile(settings, SETTINGS);
await covering(page, "data.index", "copy", "trashed", async () => {
  w.trashFile(indexRecord());
  await addNext();
  await check(/not written/.test(await indexLine()), "the index file put in Drive's bin: the Study index line says it was not written", await indexLine());
});
w.restoreFile(indexRecord());

// ---------- Images & Models: a tag, a model asked for, Update previews ----------
await aspect(page, "images");
await idle(page);
// what goes wrong offline or with a file gone, as the page says it in its console
const SAYS = new RegExp(NETWORK_GONE.source + "|40[34]|not read|could not be read|is corrupted");
const said = (sel) => page.evaluate((sel) => { const m = document.querySelector(sel); return { text: m?.textContent ?? "", err: !!m?.classList.contains("err") }; }, sel);
const head = (f) => `#images-rows .folder-head[data-id="${f.id}"]`;
const folderSays = (f) => said(`${head(f)} .folder-msg`);
const press = (f, how = page) => how.click(`${head(f)} .update-previews`);
const pressHeld = (f) => () => press(f, unsettled(page));
const upload = (c) => c.kind === "write" && c.method === "POST" && /\/upload\//.test(c.url);
const settingsWrite = (c) => c.kind === "write" && c.id === settings.id;
// the page asking whether it made a file, and its save of new bytes to it
const asksOurs = (file) => (c) => c.id === file.id && /appProperties/.test(c.fields);
const replaces = (file) => (c) => c.kind === "write" && c.id === file.id;

// a tag added to an image in its facts, and a model asked for it in the bar under the list: each one save of the study's files
await page.click(`#images-rows .img-row:has(.name:text-is("s1.png")) .label .name`);
// a tag of its own each time: a save that failed may have reached Drive all the same
let tags = 0;
const tagIt = async (how = page) => { await page.fill("#detail-pane .tags-add", `cell-tag-${++tags}`); await how.click("#detail-pane .tags-add-go"); };
const tagSays = () => said("#detail-pane .tags-msg");
// a model asked for an image of its own each time, for the same reason
const asked = ["t2.tif", "t3.tif", "t4.tif", "t5.tif"];
const askModel = async (how = page) => { await page.click(`#images-rows .img-row:has(.name:text-is("${asked.shift()}")) .label .name`); await how.click("#batch-request"); };
const batchSays = () => said("#batch-msg");
// each case's body, for a site saving through act and telling through says
const binned = (site, act, says) => async () => {
  w.trashFile(indexRecord());
  await act();
  await check((await says()).err, `${site}: the index file put in Drive's bin, the page says it was not saved`, await says());
};
const renamed = (site, act, says) => async () => {
  w.renameFile(settings, "renamed.json");
  await act();
  await check((await says()).err && /under its name/.test((await says()).text), `${site}: the study's file renamed in Drive, the page says it is not there under its name`, await says());
};
const cut = (site, act, says) => async () => {
  const index = root.study().index_file;
  await cutAt((c) => c.kind === "write" && c.id === index, () => act(unsettled(page)));
  await check((await says()).err, `${site}: offline as it is saved, the page says it was not`, await says());
};
// the offline case last: the save the network cuts may reach Drive all the same, which leaves nothing for a save after it to do
await covering(page, "data.tags", "copy", "trashed", binned("data.tags", tagIt, tagSays));
w.restoreFile(indexRecord());
await covering(page, "data.tags", "copy", "renamed", renamed("data.tags", tagIt, tagSays));
w.renameFile(settings, SETTINGS);
await expecting(SAYS, () => covering(page, "data.tags", "copy", "offline", cut("data.tags", tagIt, tagSays)), { maybe: true });
await online();
await covering(page, "data.request", "copy", "trashed", binned("data.request", askModel, batchSays));
w.restoreFile(indexRecord());
await covering(page, "data.request", "copy", "renamed", renamed("data.request", askModel, batchSays));
w.renameFile(settings, SETTINGS);
await expecting(SAYS, () => covering(page, "data.request", "copy", "offline", cut("data.request", askModel, batchSays)), { maybe: true });
await online();

// Update previews. What the store kept goes as the network comes back, so a press after online() reads each folder afresh.
// A save the cut catches still reaches Drive, which leaves that folder nothing more to make: such a case comes last on its folder.
// T1: each step of making its previews file failing in turn, and last the study's file renamed as it is named there
await expecting(SAYS, () => covering(page, "data.relist", "listing", "deleted", async () => {
  w.removeFile(t1.record);
  await press(t1);
  await check((await folderSays(t1)).err, "the folder deleted in Drive: Update previews says it could not be listed", await folderSays(t1));
}), { maybe: true });
w.restoreFile(t1);
await expecting(SAYS, () => covering(page, "data.previews-create", "id", "deleted", async () => {
  await changedAt((c) => c.kind === "download" && c.id === t1Image.id, pressHeld(t1), () => w.removeFile(t1.record));
  await check((await folderSays(t1)).err, "the folder deleted in Drive as its previews are made: the folder says they were not saved", await folderSays(t1));
}), { maybe: true });
w.restoreFile(t1);
await expecting(SAYS, () => covering(page, "data.preview-image", "id", "deleted", async () => {
  w.removeFile(t1Image);
  await press(t1);
  await check((await folderSays(t1)).err, "an image deleted in Drive before its preview is made: the folder says it could not be read", await folderSays(t1));
}), { maybe: true });
w.restoreFile(t1Image);
await expecting(SAYS, () => covering(page, "data.preview-image", "id", "offline", async () => {
  await cutAt((c) => c.kind === "download" && c.id === t1Image.id, pressHeld(t1));
  await check((await folderSays(t1)).err, "offline as an image is read for its preview: the folder says so", await folderSays(t1));
}), { maybe: true });
await online();
await expecting(SAYS, () => covering(page, "data.relist", "listing", "offline", async () => {
  await cutAt((c) => c.kind === "list" && c.parent === t1.id, pressHeld(t1));
  await check((await folderSays(t1)).err, "offline as the folder is listed again: Update previews says so", await folderSays(t1));
}), { maybe: true });
await online();
await expecting(SAYS, () => covering(page, "data.name-files", "copy", "renamed", async () => {
  await changedAt(upload, pressHeld(t1), () => w.renameFile(settings, "renamed.json"));
  await check((await folderSays(t1)).err && /under its name/.test((await folderSays(t1)).text), "the study's file renamed as the previews file is named in it: the folder says it is not there under its name", await folderSays(t1));
}), { maybe: true });
w.renameFile(settings, SETTINGS);
// T2: offline as its previews file is made; T5: offline as the file made is named in the study's file
await expecting(SAYS, () => covering(page, "data.previews-create", "id", "offline", async () => {
  await cutAt(upload, pressHeld(t2));
  await check((await folderSays(t2)).err, "offline as the previews file is made: the folder says so", await folderSays(t2));
}), { maybe: true });
await online();
await expecting(SAYS, () => covering(page, "data.name-files", "copy", "offline", async () => {
  await cutAt(afterOne(upload, settingsWrite), pressHeld(t5));
  await check((await folderSays(t5)).err, "offline as the new previews file is named in the study's file: the folder says so", await folderSays(t5));
}), { maybe: true });
await online();
// T4: Drive lets the user only view it now
await expecting(SAYS, () => covering(page, "data.previews-create", "id", "unshared", async () => {
  w.of(t4).viewableOnly();
  await press(t4);
  await check((await folderSays(t4)).err, "a folder Drive lets the user only view now: the folder says its previews were not saved", await folderSays(t4));
}), { maybe: true });
// T3 and T6: a previews file their own page made, which this visit has not asked about
await expecting(SAYS, () => covering(page, "data.previews-ours", "verdict", "offline", async () => {
  await cutAt(asksOurs(t3Previews), pressHeld(t3));
  await check((await folderSays(t3)).err, "offline as the page asks whether it made the previews file: the folder says so", await folderSays(t3));
}), { maybe: true });
await online();
await expecting(SAYS, () => covering(page, "data.previews-replace", "id", "trashed", async () => {
  await changedAt((c) => c.kind === "download" && c.id === t3Image.id, pressHeld(t3), () => w.trashFile(t3Previews));
  await check((await folderSays(t3)).err, "the previews file put in Drive's bin: the folder says they were not saved", await folderSays(t3));
}), { maybe: true });
w.restoreFile(t3Previews);
await expecting(SAYS, () => covering(page, "data.previews-replace", "id", "offline", async () => {
  await cutAt(replaces(t6Previews), pressHeld(t6));
  await check((await folderSays(t6)).err, "offline as the previews file is saved: the folder says so", await folderSays(t6));
}), { maybe: true });
await online();

// S1: a model read into the model summary the page makes, failing at each step; S3 and S4: the summary made as its folder goes
// away and as the network does. A folder deleted and put back drops its model from what the page will read, so that case comes last there.
const modelRead = (c) => c.kind === "download" && c.id === s1Model.id;
await expecting(SAYS, () => covering(page, "data.model", "id", "deleted", async () => {
  await changedAt(modelRead, pressHeld(s1), () => w.removeFile(s1Model));
  await check((await folderSays(s1)).err, "a model deleted in Drive as it is read: the folder says it could not be read", await folderSays(s1));
}), { maybe: true });
w.restoreFile(s1Model);
await expecting(SAYS, () => covering(page, "data.model", "id", "offline", async () => {
  await cutAt(modelRead, pressHeld(s1));
  await check((await folderSays(s1)).err, "offline as a model is read: the folder says so", await folderSays(s1));
}), { maybe: true });
await online();
await expecting(SAYS, () => covering(page, "data.summary-create", "id", "unshared", async () => {
  w.of(s1).viewableOnly();
  await press(s1);
  await check((await folderSays(s1)).err, "a folder Drive lets the user only view now: the folder says its model summary was not saved", await folderSays(s1));
}), { maybe: true });
await expecting(SAYS, () => covering(page, "data.summary-create", "id", "deleted", async () => {
  await changedAt((c) => c.kind === "download" && c.id === s3Model.id, pressHeld(s3), () => w.removeFile(s3.record));
  await check((await folderSays(s3)).err, "the folder deleted in Drive as its model summary is made: the folder says it was not saved", await folderSays(s3));
}), { maybe: true });
w.restoreFile(s3);
await expecting(SAYS, () => covering(page, "data.summary-create", "id", "offline", async () => {
  await cutAt(upload, pressHeld(s4));
  await check((await folderSays(s4)).err, "offline as the model summary is made: the folder says so", await folderSays(s4));
}), { maybe: true });
await online();
// S2: its own page's model summary, which this visit has not asked about
await expecting(SAYS, () => covering(page, "data.summary-ours", "verdict", "offline", async () => {
  await cutAt(asksOurs(s2Summary), pressHeld(s2));
  await check((await folderSays(s2)).err, "offline as the page asks whether it made the model summary: the folder says so", await folderSays(s2));
}), { maybe: true });
await online();
await expecting(SAYS, () => covering(page, "data.summary-replace", "id", "trashed", async () => {
  await changedAt((c) => c.kind === "download" && c.id === s2Model.id, pressHeld(s2), () => w.trashFile(s2Summary));
  await check((await folderSays(s2)).err, "the model summary put in Drive's bin: the folder says it was not saved", await folderSays(s2));
}), { maybe: true });
w.restoreFile(s2Summary);
await expecting(SAYS, () => covering(page, "data.summary-replace", "id", "offline", async () => {
  await cutAt(replaces(s2Summary), pressHeld(s2));
  await check((await folderSays(s2)).err, "offline as the model summary is saved: the folder says so", await folderSays(s2));
}), { maybe: true });
await online();

// T3, T6 and S2 each given an image more, which the next visit lists: Update previews then has a preview to make or a model to
// read there, and so a save to make
[t3, t6].forEach((f) => f.holds(tiff(`${f.name.toLowerCase()}b.tif`)));
s2.holds(image.png("s2b.png", { width: 8, height: 8, seed: 9 }));
await model(s2, "s2b.png");

// ---------- the open read ahead, on a second visit of a device where this account managed the study ----------
const aheadOf = (f) => (c) => c.kind === "list" && c.parent === f.id;
// the page visited again as far as its reads of the study's settings file, which it reads before it reads ahead, kept back:
// what the open reads ahead is asked once go() lets them go, and the visit is over once go()'s answer is. A case sets its own
// hold before go(), which ends this one
const visitHeld = async () => {
  const h = held();
  drive.hold = (c) => (c.id === settings.id ? h.hold() : null);
  const visit = visitedAgain(page, { until: "none" }); // visits again on purpose (the open is the subject): the open reads ahead only as the page opens
  await h.asked;
  return () => { h.release(); return visit; };
};
let go = await visitHeld();
await expecting(NETWORK_GONE, () => covering(page, "data.ahead", "listing", "offline", async () => {
  await cutAt(aheadOf(t4), go);
  await check(/not every folder could be listed/.test(await indexLine()), "offline as a folder's listing is read ahead: the index is not written", await indexLine());
}), { maybe: true });
await online();
w.removeFile(t4.record);
go = await visitHeld();
await expecting(/404|cannot see this sharing/, () => covering(page, "data.ahead", "listing", "deleted", async () => {
  const asked = new Promise((ok) => { drive.hold = (c) => (aheadOf(t4)(c) ? (drive.hold = () => null, ok(), null) : null); });
  const visit = go();
  await asked;
  await visit;
  await page.waitForFunction(() => !window.shellForTests.work.doing.includes("the study's open read ahead"));
  await check(drive.calls.some((c) => aheadOf(t4)(c) && c.status === 404), "a study folder deleted in Drive before the visit: its listing read ahead is not found");
}), { maybe: true });
w.restoreFile(t4);

// ---------- signed out in another tab, with a save under way: the call it sent meets the sign-in gone ----------
// Each case the page's call held, the sign-out made in another tab, the call let go; then signed in again here, which
// mounts the study afresh.
const device = deviceOf(page);
// the call pred picks once act has made the page save, kept back across the sign-out: what Drive got from it on, written
const signedOutAt = async (pred, act) => {
  const h = held();
  let call = null;
  drive.hold = (c) => (pred(c) ? (drive.hold = () => null, call = c, h.hold()) : null);
  await act();
  await h.asked;
  await device.signedOutElsewhere(page, { cutting: true });
  await page.waitForFunction(() => document.querySelector("#sign-out").hidden);
  h.release();
  await idle(page);
  return drive.calls.slice(drive.calls.indexOf(call)).filter((c) => c.kind === "write" && c.status === 200).map((c) => c.id ?? c.url);
};
const signBackIn = async () => {
  await page.click("#user-menu summary");
  await page.click("#sign-in");
  await page.waitForSelector("#guide-dlg[open]");
  await page.click("#guide-go");
  await page.waitForFunction(() => !document.querySelector("#sign-out").hidden && document.documentElement.dataset.mode === "data");
  await idle(page);
};
const status = () => page.textContent("#status");
const SIGNED_OUT = /webmanifest|401|Signed out/;
const indexWrite = (c) => c.kind === "write" && c.id === root.study().index_file;
// each case's body, for a site saving through act, its call picked by pred; says: the save tells on the status line
const signedOut = (site, pred, act, says = false) => async () => {
  const wrote = await signedOutAt(pred, act);
  await check(!wrote.length, `${site}: signed out in another tab as it saves, nothing reaches Drive`, wrote);
  if (says) await check(/Not saved.*Signed out/.test(await status()), `${site}: and the status line says it was not saved, signed out`, await status());
};

await aspect(page, "sources");
await until(page, () => document.querySelector('[data-panel="sources"][data-read="done"]'));
await idle(page);
await expecting(SIGNED_OUT, () => covering(page, "data.index", "copy", "signed-out", signedOut("data.index", indexWrite, addHeld)), { maybe: true });
await signBackIn();
await aspect(page, "images");
await idle(page);
await page.click(`#images-rows .img-row:has(.name:text-is("s1.png")) .label .name`);
await expecting(SIGNED_OUT, () => covering(page, "data.tags", "copy", "signed-out", signedOut("data.tags", indexWrite, () => tagIt(unsettled(page)), true)), { maybe: true });
await signBackIn();
await expecting(SIGNED_OUT, () => covering(page, "data.request", "copy", "signed-out", signedOut("data.request", indexWrite, () => askModel(unsettled(page)), true)), { maybe: true });
await signBackIn();
await expecting(SIGNED_OUT, () => covering(page, "data.previews-ours", "verdict", "signed-out", signedOut("data.previews-ours", asksOurs(t3Previews), pressHeld(t3))), { maybe: true });
await signBackIn();
await expecting(SIGNED_OUT, () => covering(page, "data.previews-replace", "id", "signed-out", signedOut("data.previews-replace", replaces(t6Previews), pressHeld(t6), true)), { maybe: true });
await signBackIn();
await expecting(SIGNED_OUT, () => covering(page, "data.name-files", "copy", "signed-out", signedOut("data.name-files", afterOne(upload, settingsWrite), pressHeld(t7))), { maybe: true });
await signBackIn();
await expecting(SIGNED_OUT, () => covering(page, "data.summary-ours", "verdict", "signed-out", signedOut("data.summary-ours", asksOurs(s2Summary), pressHeld(s2))), { maybe: true });
await signBackIn();
await expecting(SIGNED_OUT, () => covering(page, "data.summary-replace", "id", "signed-out", signedOut("data.summary-replace", replaces(s2Summary), pressHeld(s2), true)), { maybe: true });

await check(true, "so far");
await done(0);
