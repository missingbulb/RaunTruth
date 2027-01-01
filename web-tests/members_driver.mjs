// Drives shell/study/members, req/shell/study/visibility, shell/study/review-link and req/shell/study/own-list in headless
// Chromium against the stand-in Google of stand_in_drive.mjs: what a new visitor's switcher holds and how a study enters it; then
// four studies whose roots Drive's sharing gives to named accounts, TestStudy (D) being the one whose root is shared by link and
// whose study file says Review, which of a person's own list are offered and which open at their address. Exits 1 on a failed check,
// 2 when it cannot run.
// How it works: the address is moved as a link inside the page moves it, by the browser's history and its event, and the browser's
// own Back is pressed, since no verb of the world does either; all the rest is a person's acts and what shows.
//   node web-tests/members_driver.mjs ANSWERS ROOT
import fs from "node:fs";
import path from "node:path";
import { act, standIn, idle, keptOn, orMissed, expecting, look, timePasses } from "./world.mjs";

const [answers, rootDir] = process.argv.slice(2);
const { w, root, ROOT, settings, studyFile, open, deviceOf, check, done, origin } = await standIn({ answers, rootDir });
const X = "x@example.com", Y = "y@example.com";

const LISTED = "rauntruth-studies";
const offered = (page) => look(page, () => [...document.querySelectorAll("#study-list a")].map((a) => a.dataset.id).sort());
const listed = async (page, want) => {
  await page.waitForFunction((w) => JSON.stringify([...document.querySelectorAll("#study-list a")].map((a) => a.dataset.id).sort()) === JSON.stringify(w), [...want].sort())
    .catch(async (e) => { console.error("listed " + JSON.stringify(await offered(page)) + ", wanted " + JSON.stringify(want)); throw e; });
  await idle(page);
  return offered(page);
};
const was = () => w.driveCalls().length;
const since = (n) => w.driveCalls().slice(n);
const batches = (calls) => calls.filter((c) => c.kind === "batch");
// the batch requests among calls that ask who may read a root: each is followed by its own calls, and a study's roles are asked in a batch of their own
const memberBatches = (calls) => batches(calls).filter((b) => { const next = calls[calls.indexOf(b) + 1]; return next?.batched && next.fields === "id"; });
// the folders those batch requests ask about
const askedOf = (calls) => memberBatches(calls).map((b) => { const own = []; for (const c of calls.slice(calls.indexOf(b) + 1)) { if (!c.batched) break; if (c.fields === "id") own.push(c.id); } return own.sort(); });

// a new visitor, the studies as the site ships them: none is listed unasked, the Image Viewer and Add my Study alone are there, and a
// study opened by its address is on the list from then
{
  w.studies.listed("teststudy", { title: "TestStudy", stage: "Public", root: `https://drive.google.com/drive/folders/${ROOT}` });
  let n = was();
  const out = await open(false, { id: "viewer" });
  await out.click("#study-menu summary");
  const seen = await look(out, () => ({ rows: [...document.querySelectorAll("#study-list a")].filter((a) => a.checkVisibility()).map((a) => a.dataset.id),
    none: document.querySelector("#study-none").checkVisibility(), add: document.querySelector("#study-request").checkVisibility() }));
  await check(JSON.stringify(seen.rows) === '["viewer"]' && !seen.none && seen.add, "a new visitor's switcher holds the Image Viewer and Add my Study, no study of the site's among them, Public or not", seen);
  await check(!(LISTED in (await keptOn(out)).local), "and the Image Viewer, which has no root, is on no list kept");
  await deviceOf(out).close();

  const inn = await open(true, { id: "viewer", email: X });
  await listed(inn, ["viewer"]);
  await check(!batches(since(n)).length, "with no study listed or opened, signed in or not, Drive is asked who may read nothing", since(n).map((c) => c.kind));
  await deviceOf(inn).close();
  const setup = await open(true, { at: `${origin}/web/setup`, email: X });
  await setup.waitForFunction(() => document.querySelector("#study-menu").open);
  await idle(setup);
  const says = await look(setup, () => ({ rows: document.querySelectorAll("#study-list a").length, none: document.querySelector("#study-none").checkVisibility() && document.querySelector("#study-none").textContent }));
  await check(says.rows === 0 && says.none === "No study matches.", "Study Setup, signed in with no study, lists none", says);
  await deviceOf(setup).close();

  // opened by its address, signed in: in the switcher at once, and asked about once as it opened
  n = was();
  const first = await open(true, { email: X });
  await listed(first, ["teststudy", "viewer"]);
  await check(JSON.stringify(askedOf(since(n))) === JSON.stringify([[ROOT]]), "a study opened for the first time is in the switcher, Drive asked who may read it in one batch request", askedOf(since(n)));
  const kept = (await keptOn(first)).local;
  await deviceOf(first).close();
  const later = await open(false, { id: "viewer", seed: { [LISTED]: kept[LISTED] } });
  await listed(later, ["teststudy", "viewer"]);
  await check(true, "and a later visit of a device that kept its list lists it");
  await deviceOf(later).close();
}

// A: members {x}; B: members {y}; C: shared by link, its study file at Public; D: TestStudy, shared by link, Review
// A: a study of the repo's own besides TestStudy, whose page is there to open
const A = w.studiesOnDrive().find((id) => id !== "teststudy");
const ROOTS = { [A]: w.folder("Root A").readableBy(X).id, b: w.folder("Root B").readableBy(Y).id, c: w.folder("Root C").public().saysStudy({ stage: "Public" }).id };
studyFile({ stage: "Review" });

const link = (id) => `https://drive.google.com/drive/folders/${id}`;
const LIST = [{ id: A, title: "Study A", stage: "Develop", root: link(ROOTS[A]) }, { id: "b", title: "Study B", stage: "Develop", root: link(ROOTS.b) },
  { id: "c", title: "Study C", stage: "Public", root: link(ROOTS.c) }, { id: "teststudy", title: "Study D", stage: "Develop", root: link(ROOT) }];
for (const [id, title, stage] of [[A, "Study A", "Develop"], ["b", "Study B", "Develop"], ["c", "Study C", "Public"]]) {
  w.studies.edit(id, () => ({ id, title, stage, root: link(ROOTS[id]), files: { from: ["store"], accept: ".png" }, python: { entry: "none", packages: [], wheels: [] } }));
}
w.studies.editList(() => LIST);
// each device's requests kept, for the study's module fetched by none of them
const heard = [];
const arranging = (d) => { d.hears((url) => heard.push(url)); };
const moduleFetches = () => heard.filter((u) => u.includes(`/studies/${A}/web/`));
const roots = new Set(Object.values(ROOTS));

// a device whose list holds all four
const ALL = [A, "b", "c", "teststudy"];
const withAll = (d) => arranging(d.listsStudies(...ALL));

// signed in as x: A, C and D; one batch request, and no call of its own about any study's root
let n = was();
let page = await open(true, { email: X, arranging: withAll });
await listed(page, [A, "c", "teststudy"]);
let calls = since(n);
await check(memberBatches(calls).length === 1 && !calls.some((c) => !c.batched && c.kind === "details" && roots.has(c.id)),
  "signed in as x with all four listed, the switcher offers A, C and D, asked of Drive in one batch request and no call per study", calls.map((c) => [c.kind, c.id, c.batched]));
await check("b" in JSON.parse((await keptOn(page)).local[LISTED]), "and B, which x cannot read, stays on the list");
await deviceOf(page).close();

// signed in as y: B, C and D
page = await open(true, { email: Y, arranging: withAll });
await check(JSON.stringify(await listed(page, ["b", "c", "teststudy"])) === '["b","c","teststudy"]', "signed in as y, the switcher offers B, C and D");

// the studies Drive let y open, kept with the sign-in
const learned = await look(page, () => JSON.parse(localStorage.getItem("rauntruth-google-sign-in")).learned);
await check(Array.isArray(learned?.members) && learned.members.includes("b") && !learned.members.includes(A), "the page keeps the studies Drive let y open with y's sign-in", learned);
await deviceOf(page).close();

// a device that kept that, its token run out: the list Drive last gave, and a line saying so
const staleNote = (pg) => look(pg, () => { const e = document.querySelector("#study-stale"); return e && !e.hidden ? e.textContent : ""; });
n = was();
page = await open(true, { email: Y, arranging: withAll, until: 1, learned });
await listed(page, ["b", "c", "teststudy"]);
let note = await staleNote(page);
await check(/as Drive last said/.test(note) && !batches(since(n)).length, "with the token run out, what Drive last said stays, with the line \"as Drive last said\" under it and no batch request", [note, batches(since(n)).length]);
await deviceOf(page).close();

// Drive refusing the batch request: the same
w.driveFails((c) => c.kind === "batch");
await expecting(/not read|ERR_FAILED/, async () => {
  page = await open(true, { email: Y, arranging: withAll, learned });
  await listed(page, ["b", "c", "teststudy"]);
});
w.driveFails(null);
note = await staleNote(page);
await check(/as Drive last said/.test(note), "with Drive refusing to say who may read them, what it last said stays too, the line under it", note);
await deviceOf(page).close();

// signed out, this computer's own list: each is offered unchecked, with no request for any not opened
n = was();
page = await open(false, { arranging: withAll, directory: { teststudy: { stage: "Review" } } });
await listed(page, ALL);
await check(!batches(since(n)).length && !since(n).some((c) => roots.has(c.id) || roots.has(c.parent)), "signed out, the switcher offers what this computer's list holds and asks Drive nothing of it", since(n).map((c) => [c.kind, c.id ?? c.parent]));
await deviceOf(page).close();

// signed out with nothing listed: a Public study never opened is not there, and D, in Review, opens at its address and is from then
page = await open(false, { arranging });
await listed(page, ["teststudy"]);
const title = await look(page, () => document.querySelector("#title").textContent.trim());
await check(title === "TestStudy", "signed out, D (Review) opens at its address and is listed once opened, C (Public), never opened, is not", title);
await deviceOf(page).close();

// signing out shows this computer's list again: none of the account's, nor the study of theirs still on show
page = await open(true, { email: X, arranging });
await listed(page, ["teststudy"]);
await page.click("#user-menu summary");
await page.click("#sign-out");
await listed(page, []);
await check(true, "signing out takes the account's list away");
await deviceOf(page).close();

// a study outside the list opened in place, its address gone back to once it was taken off elsewhere: asked about then, once
{
  page = await open(true, { email: X, id: A });
  await listed(page, [A]);
  n = was();
  await act(page, () => { history.pushState(null, "", "/web/teststudy"); dispatchEvent(new PopStateEvent("popstate")); });
  await listed(page, [A, "teststudy"]);
  await check(memberBatches(since(n)).length === 1, "a study on no list opened with no page load is asked about in one batch request, and is listed", askedOf(since(n)));
  n = was();
  await page.goBack();
  await page.waitForFunction((id) => location.pathname.endsWith(id) && document.querySelector("#study-list a[aria-current]")?.dataset.id === id, A);
  await idle(page);
  await check(!memberBatches(since(n)).length, "and going back to one on it asks nothing more", askedOf(since(n)));
  await deviceOf(page).close();
}

// a Public one opened so, which opens to everyone: who may read it is asked all the same, as the page tells a member who made what
// (req/shell/extractions/outsiders); and so is a root the site does not ship that the address names
{
  page = await open(true, { email: X, id: A });
  await listed(page, [A]);
  n = was();
  // the study is made up, so the site has no figures of its algorithm
  await expecting(/status of 404/, async () => {
    await act(page, () => { history.pushState(null, "", "/web/c"); dispatchEvent(new PopStateEvent("popstate")); });
    await listed(page, [A, "c"]);
  });
  const members = () => look(page, () => JSON.parse(localStorage.getItem("rauntruth-google-sign-in")).learned.members);
  await check(memberBatches(since(n)).length === 1 && (await members()).includes("c"), "a Public study opened with no page load is asked about in one batch request too, and its reader known for a member", [askedOf(since(n)), await members()]);
  await deviceOf(page).close();
  const lab = w.folder("Lab").readableBy(X);
  lab.saysStudy({ title: "Lab", stage: "Develop", code: { builtin: "teststudy" } });
  page = await open(true, { email: X, at: `${origin}/web/?study=drive:${lab.id}`, arranging });
  await idle(page);
  await check((await members())?.includes(`drive:${lab.id}`), "a root of the address's own, on no list, is asked about, and its reader known for a member", await members());
  await deviceOf(page).close();
}

// a study's address opened by someone who may not see it: signed in, naming the account and offering Sign out
{
  // the root is asked for beside the check that refuses it (req/shell/study/early-reads), and Drive knows it not to y's account
  let ctxPage = null;
  await expecting(/status of 404.*googleapis/, async () => { ctxPage = await open(true, { email: Y, id: A, arranging }); });
  const seen = await look(ctxPage, () => ({ text: document.querySelector("#notice-text").textContent, shown: !document.querySelector("#notice").hidden,
    out: !!document.querySelector("#notice-sign-out") && !document.querySelector("#notice-sign-out").hidden, title: document.querySelector("#title").textContent.trim() }));
  await check(seen.shown && seen.text.includes(Y) && seen.out && seen.title === "Image Viewer", "opened by y, study A says it is not open to y's account, offers Sign out and opens the Image Viewer", seen);
  await check(!(LISTED in (await keptOn(ctxPage)).local), "and it joins no list", (await keptOn(ctxPage)).local[LISTED]);
  await deviceOf(ctxPage).close();
}
{
  // asking whether the site's key reads the root: Drive knows it not
  let out = null;
  await expecting(/status of 404.*googleapis/, async () => { out = await open(false, { id: A, arranging }); });
  const seen = await look(out, () => ({ text: document.querySelector("#notice-text").textContent, shown: !document.querySelector("#notice").hidden,
    out: !!document.querySelector("#notice-sign-out") && !document.querySelector("#notice-sign-out").hidden }));
  await check(seen.shown && /not open right now/.test(seen.text) && !seen.out, "opened signed out, study A says it is not open right now", seen);
  await deviceOf(out).close();
}
// Open Image where the root holds no index, then with the account's access taken away while the study is open (req/shell/drive/dialog)
{
  const pg = await open(true, { email: X, id: A });
  await listed(pg, [A]);
  const says = async (want) => {
    await pg.click("#load-remote");
    await orMissed(pg.waitForFunction((t) => document.querySelector("#remote-msg").textContent.includes(t), want));
    await idle(pg);
    const said = await look(pg, () => { const m = document.querySelector("#remote-msg"); return m.textContent + (m.scrollWidth > m.clientWidth ? " (cut)" : ""); });
    await pg.click("#remote-dlg button[value=close]");
    return said;
  };
  const none = await says("no image index");
  await check(none === "This study has no image index yet: a study owner builds it in Study Setup.", "a member of a study with no index reads that it has none yet", none);
  w.of(ROOTS[A]).unsharedWith(X);
  let refused = null;
  await expecting(/status of 404.*googleapis/, async () => { refused = await says("not shared"); });
  await check(refused === `This study's images are not shared with ${X}. Ask a study owner for access.`, "an account Drive refuses reads that the images are not shared with it, not that there is no index", refused);
  await deviceOf(pg).close();
  w.of(ROOTS[A]).readableBy(X);
}
// signed out, the stage is the study file's, read by the site's key (shell/study/stage): the study.json's and the list's stand in until it answers
{
  const image = path.join(rootDir, "d photo.jpg");
  const fileSays = (stage) => studyFile({ stage });
  const listedAs = (stage) => w.studies.editList(() => LIST.map((e) => (e.id === "teststudy" ? { ...e, stage } : e)));
  const annotatable = async (pg) => {
    await pg.setInputFiles("#file", image);
    await check(await look(pg, () => !!window.shellForTests?.page.get("image") && document.querySelector("#busy").hidden), "the image opens");
    return look(pg, () => !!document.querySelector("#annotate-load")?.checkVisibility());
  };
  const stageOn = (pg, want) => pg.waitForFunction((w) => document.documentElement.dataset.stage === w, want).then(() => true, async () => look(pg, () => document.documentElement.dataset.stage));
  const reads = () => w.driveCalls().filter((c) => !c.token && c.key && c.kind !== "batch" && c.parent === ROOT || c.id === settings.id);

  // the file says Review, study.json and the list Public: shown as Review, annotating closed
  fileSays("Review");
  listedAs("Public");
  let sp = await open(false, { arranging, study: { stage: "Public" } });
  await check(await stageOn(sp, "Review") === true, "signed out, a study whose file says Review shows as Review though study.json says Public", await stageOn(sp, "Review"));
  await check(!(await annotatable(sp)), "and annotating is closed", await look(sp, () => document.documentElement.dataset.stage));
  await check(reads().length >= 1, "the study file was read signed out, by the site's key", reads().length);
  await deviceOf(sp).close();

  // the file says Public, study.json and the list Develop: shown as Public
  fileSays("Public");
  listedAs("Develop");
  sp = await open(false, { arranging, study: { stage: "Develop" } });
  await check(await stageOn(sp, "Public") === true, "signed out, a study whose file says Public shows as Public though study.json says Develop", await stageOn(sp, "Public"));
  await deviceOf(sp).close();

  // the file says Develop, study.json and the list Public: annotating open
  fileSays("Develop");
  listedAs("Public");
  sp = await open(false, { arranging, study: { stage: "Public" } });
  await check(await stageOn(sp, "Develop") === true, "signed out, a study whose file says Develop shows as Develop though study.json says Public", await stageOn(sp, "Develop"));
  await check(await annotatable(sp), "annotating is open, which the Review case had closed");
  await deviceOf(sp).close();
  fileSays("Review");
  w.studies.editList(() => LIST);
}
// Make Available Offline for a study whose file lists no data folder: no folder is listed, least of all one named undefined
{
  const { folders } = root.study();
  studyFile({ folders: [] });
  const op = await open(true, { email: X, arranging });
  await op.click("#user-menu summary");
  await op.click("#manage-storage");
  await check(await look(op, () => document.querySelector("#usage-dlg").open && !/Reading/.test(document.querySelector("#storage-list").textContent)), "Manage storage opens, its listing read");
  const n = was();
  await op.click('#storage-list .group[data-group="study:teststudy"] .make-offline');
  await check(await look(op, () => document.querySelector("#offline-dlg").open), "Make Available Offline opens its dialog");
  const parents = w.driveCalls().slice(n).filter((c) => c.kind === "list").map((c) => c.parent);
  await check(!parents.some((p) => !p || p === "undefined"), "Make Available Offline of a study whose file lists no data folder lists no folder of an undefined id", parents);
  await deviceOf(op).close();
  studyFile({ folders });
}
// a member who signs out from a study whose root is the members': the stage and the index are refused by design, and read quietly
{
  root.readableBy(X);
  const mp = await open(true, { email: X, arranging: (d) => arranging(d.dated()) });
  await mp.waitForFunction(() => document.querySelector("#status").textContent.startsWith("Ready"));
  await idle(mp);
  // the minute's copy of the study file lapsed, so signing out asks the store again, refused as the root is the members' alone
  await expecting(/status of 404/, async () => {
    await timePasses(mp, 120000);
    await mp.click("#user-menu summary");
    await mp.click("#sign-out");
    await idle(mp);
    await mp.click("#load .shine");
    await idle(mp);
  });
  await check(true, "signing out of a study whose root is the members', and opening Load, warn of no stage or index not read");
  await deviceOf(mp).close();
}
await check(!moduleFetches().length, "neither loads the study's module", moduleFetches());
await done(0);
