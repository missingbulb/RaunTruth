// Drives req/setup/sharing-check and req/setup/permissions in headless Chromium against the stand-in Google of stand_in_drive.mjs
// serving ROOT, with the fake Drive's permissions seeded per case: Study Setup reads the study's sharing, lists each
// correction its stage needs, and changes one item's sharing only when the owner presses that correction's Fix and confirms.
// Exits 1 on a failed check, 2 when it cannot run.
//   node web-tests/setup_sharing_driver.mjs ANSWERS STUDIES ROOT
import { standIn } from "./stand_in_drive.mjs";
import { expecting } from "./harness.mjs";
import { aspect } from "./setup_page.mjs";
import { idle, until } from "./page_until.mjs";
import { unsettled } from "./page_acts.mjs";
import { held } from "./held.mjs";
import { covering } from "./store_cells.mjs";

const [answers, studies, rootDir] = process.argv.slice(2);
const { w, root: studyRoot, drive, open, check, done, ROOT, studyFile, EMAIL, viewOnly } = await standIn({ answers, studies, rootDir });
// the settings page shows Folders & sources beside the sharing, which reads the model format from GitHub
w.github.serves("teststudy", { schema: { title: "Test model", description: "version 1 of the format" } });
const Y = "y@example.com", Z = "z@example.com";

// the root's Data folder, as a study keeps it, a second data folder the settings file may list, the settings file and the index file
const dataFolder = studyRoot.folder("Data"), DATA = dataFolder.id;
const moreFolder = studyRoot.folder("More images"), MORE = moreFolder.id;
const study = w.of(studyRoot.studyFile());
studyRoot.indexes([]);
const indexFile = w.of(drive.files.find((g) => g.name === "RaunTruth-images.json"));
const link = (id) => `https://drive.google.com/drive/folders/${id}?usp=sharing`;

// the sharing as a case needs it: root "named" (its members alone) or "link"; the link-readable items public or private; who writes the
// data folders; the settings file's stage, none for a study as it is today; the tester the root's manager throughout
const seed = ({ root = "named", others = "public", members = [EMAIL, Y], writers = [Y], writersMore = null, stage } = {}) => {
  studyRoot.namesNoOne().writableBy(EMAIL);
  if (root === "link") studyRoot.public(); else studyRoot.readableBy(...members);
  for (const item of [dataFolder, study, indexFile]) if (others === "public") item.public(); else item.private();
  dataFolder.namesNoOne().writableBy(...writers);
  if (writersMore) moreFolder.public().namesNoOne().writableBy(...writersMore);
  drive.refuseSharing = false;
  studyFile({ stage, folders: writersMore ? [DATA, MORE] : null });
};
// the sharing check an aspect's choice in the rail starts, ended
const checked = (page) => page.waitForFunction(() => $("#sharing-box").dataset.state === "done" && +$("#sharing-box").dataset.checks > 0);
const settled = async (page, was = 0) => check(await page.evaluate((n) => $("#sharing-box").dataset.state === "done" && +$("#sharing-box").dataset.checks > n, was),
  "the sharing check has ended, once more than before", { was, now: await page.evaluate(() => ({ ...$("#sharing-box").dataset })) });
const checks = (page) => page.evaluate(() => +$("#sharing-box").dataset.checks);
const shown = (page) => page.evaluate(() => ({
  state: $("#sharing-state").textContent,
  corrections: [...document.querySelectorAll("#sharing-corrections .sharing-correction")].map((li) => ({
    item: li.querySelector(".sharing-item").textContent, change: li.querySelector(".sharing-change").textContent,
    where: li.querySelector("a.sharing-where")?.href ?? null, pictures: li.querySelectorAll("img").length,
    height: li.getBoundingClientRect().height, lineHeight: parseFloat(getComputedStyle(li.querySelector("summary")).lineHeight),
    pictureShown: [...li.querySelectorAll("img")].some((i) => i.checkVisibility()),
    inSummary: li.querySelectorAll("summary :is(button, a, input, select)").length,
    fix: !!li.querySelector("button.sharing-fix"), refused: li.querySelector(".sharing-refused")?.textContent ?? null })),
}));
// the words the panel shows that are a value's own name and nothing a person wrote: a missing part drawn as text
const stray = (page) => page.evaluate(() => {
  const found = [], walk = document.createTreeWalker($("#sharing-box"), NodeFilter.SHOW_TEXT);
  for (let n = walk.nextNode(); n; n = walk.nextNode()) if (/^(false|null|undefined)$/.test(n.textContent.trim())) found.push(`${n.textContent} in ${n.parentElement.className || n.parentElement.id}`);
  return found;
});
const clean = async (page, where) => { const found = await stray(page); await check(found.length === 0, `${where}: no missing part of the panel shows as a word`, found); };
// the index file the page makes is shared by link as it is made (req/shell/study/one-file), which is no correction of the study's sharing
const permissionWrites = () => drive.writes.filter((w) => (w[0] === "share" || w[0] === "unshare") && w[1] !== "RaunTruth-images.json");
const opened = async (seeds) => { seed(seeds); const page = await open(true, { setup: true });
await aspect(page, "permissions"); await aspect(page, "permissions"); await checked(page); return page; };
const recheck = async (page) => { const n = await checks(page); await page.click("#sharing-recheck"); await settled(page, n); };
// a case on a page already open: the sharing seeded as it needs, then changed by tweak(), and Check again pressed, which reads the
// stage and the sharing anew
const reseeded = async (page, seeds, tweak = () => {}) => { await idle(page); seed(seeds); tweak(); await recheck(page); };

// a Develop root shared by link: one correction, naming the root; the pictures and the link to its sharing dialog with it
let page = await opened({ root: "link" });
let s = await shown(page);
await check(s.corrections.length === 1 && /root/i.test(s.corrections[0].item) && s.corrections[0].change === "Make it shared with named people only",
  "a Develop root shared by link: one correction, naming the root, Make it shared with named people only", s);
await check(s.corrections[0].where === link(ROOT) && s.corrections[0].pictures >= 1 && s.corrections[0].fix, "it holds a link to the root's sharing dialog, a picture and a Fix button", s.corrections[0]);
await check(s.corrections.every((c) => c.height <= 1.6 * c.lineHeight && !c.pictureShown), "each correction is one card of one line, its picture not shown while it is folded", s.corrections);
await check(s.corrections.every((c) => c.inSummary === 0), "the line that unfolds a card holds no control of its own: its Fix stands beside it", s.corrections);
await clean(page, "a card folded, the root shared by link");
await page.click("#sharing-corrections .sharing-correction summary .sharing-item");
s = await shown(page);
await check(s.corrections[0].pictureShown && s.corrections[0].height > 1.6 * s.corrections[0].lineHeight, "unfolding the card shows the picture of Drive's dialog", s.corrections[0]);
await clean(page, "a card unfolded");
await page.click("#sharing-corrections .sharing-fix");
await clean(page, "a card asking to confirm");
await page.click("#sharing-corrections .sharing-confirm-cancel");
// the Develop cases that follow run on this page, each seeded and checked again
const develop = page;

// the index file not readable by link: one correction, naming it, linking to the file's sharing
await reseeded(page, { others: "public" }, () => indexFile.private());
s = await shown(page);
await check(s.corrections.length === 1 && /index file/i.test(s.corrections[0].item) && s.corrections[0].change === "Share it by link" && s.corrections[0].where === `https://drive.google.com/file/d/${indexFile.id}/view?usp=sharing`,
  "the index file not readable by link: one correction naming it, with the link to its sharing dialog", s);

// the Data folder not readable by link: one correction, naming it
await reseeded(page, { others: "public" }, () => dataFolder.private());
s = await shown(page);
await check(s.corrections.length === 1 && /Data/.test(s.corrections[0].item) && s.corrections[0].change === "Share it by link" && s.corrections[0].where === link(DATA),
  "the Data folder not readable by link: one correction naming it, with the link to its sharing dialog", s);

// the settings file not readable by link, and the data folder written by no one: two corrections, the first with nothing the site can fix
await reseeded(page, { writers: [] }, () => study.private());
s = await shown(page);
await check(s.corrections.length === 2 && /settings file/i.test(s.corrections[1].item) && s.corrections[1].where === `https://drive.google.com/file/d/${study.id}/view?usp=sharing`
  && /Data/.test(s.corrections[0].item) && !s.corrections[0].fix && s.corrections[0].where === link(DATA),
  "an unreadable settings file and a data folder no one but the link may write: each its correction, the data folder's with no Fix", s);
await check(s.corrections.every((c) => c.height <= 1.6 * c.lineHeight), "the card with no Fix is one line too, its link on it", s.corrections);
await check(s.corrections.every((c) => c.inSummary === 0), "and its link stands beside the line that unfolds it, not in it", s.corrections);
await page.click("#sharing-corrections .sharing-correction summary .sharing-item");
await clean(page, "a card with no Fix, unfolded");
await check(!/Analysis/.test(JSON.stringify(s)), "no correction names an Analysis folder", s);

// everything right
await reseeded(page, {});
s = await shown(page);
await check(s.corrections.length === 0 && /Sharing is as this stage needs/.test(s.state), "everything right: Sharing is as this stage needs, and no correction", s);

// Permissions: a table of people against the three levels, a mark where a person holds one; a part of the data folders a part of Submits models
seed({ members: [EMAIL, Z, Y], writers: [Y, Z], writersMore: [Y] });
page = await open(true, { setup: true });
await aspect(page, "permissions");
await checked(page);
const table = await page.evaluate(() => ({
  heads: [...document.querySelectorAll("#people-list table thead th")].map((th) => th.textContent.trim()),
  rows: Object.fromEntries([...document.querySelectorAll("#people-list table tbody tr")].map((tr) => [tr.dataset.email,
    Object.fromEntries([...tr.querySelectorAll("td[data-level]")].map((td) => [td.dataset.level, td.textContent.trim()]))])),
  corner: document.querySelector("#people-list table thead tr").firstElementChild.tagName,
  links: [...document.querySelectorAll("#people-list a")].map((a) => a.href), anyone: document.querySelectorAll("#people-list .people-link").length }));
await check(JSON.stringify(table.heads.slice(-3)) === JSON.stringify(["Sees", "Submits models", "Manages"]), "the table has the three column heads Sees, Submits models, Manages", table.heads);
await check(JSON.stringify(Object.entries(table.rows).sort()) === JSON.stringify([
  [EMAIL, { sees: "\u2713", submits: "", manages: "\u2713" }], [Y, { sees: "\u2713", submits: "\u2713", manages: "" }], [Z, { sees: "\u2713", submits: "1 of 2", manages: "" }]].sort()),
  "one row per person holding a level, a mark where they hold it, and the number of folders for a part of Submits models", table.rows);
await check(table.links.includes(link(ROOT)) && table.links.includes(link(DATA)) && table.links.includes(link(MORE)), "and links to the sharing dialog of the root and of each data folder", table.links);
await check(table.corner === "TD", "the table's corner, over the people, is no heading", table.corner);
await clean(page, "the table of people");
await check(table.anyone === 0, "nobody is said to read the root by link where the root is named people only", table.anyone);
await page.context().close();
page = await opened({ root: "link", writers: [Y] });
await check(await page.locator("#people-list .people-link").count() === 1, "anyone with the link is said once, beside the table");
await page.context().close();
seed({ members: [EMAIL, Y], writers: [Y] });
page = await open(true, { setup: true });
await aspect(page, "permissions");
await checked(page);
await idle(page);

// the promotion to Review with the root still members-only: the correction appears; the share seeded and Check again pressed, it clears
studyFile({ stage: "Review" });
await recheck(page);
s = await shown(page);
await check(s.corrections.length === 1 && s.corrections[0].change === "Share the root by link", "promoted to Review with the root members-only: the correction Share the root by link appears", s);
await idle(page);
studyRoot.public();
await recheck(page);
s = await shown(page);
await check(s.corrections.length === 0 && /Sharing is as this stage needs/.test(s.state), "the root shared and Check again pressed: it clears", s);
await check(permissionWrites().length === 0 && drive.shared.filter((x) => x[0] !== "RaunTruth-images.json").length === 0 && drive.unshared.length === 0, "through every case so far the log holds no change of sharing");
await check(drive.calls.some((c) => /\/permissions/.test(c.url)) && drive.calls.filter((c) => /\/permissions/.test(c.url) && c.method !== "GET").length === drive.shared.filter((x) => x[0] === "RaunTruth-images.json").length, "only permission reads, bar the index file's own share", drive.calls.filter((c) => /\/permissions/.test(c.url)).map((c) => c.method));
await page.context().close();

// Fix, then Cancel: nothing is written. Drive's refusal, below, runs on this page too, seeded and checked again
page = await opened({ stage: "Review" });
const review = page;
await page.click("#sharing-corrections .sharing-fix");
const asks = await page.evaluate(() => document.querySelector("#sharing-corrections .sharing-confirm")?.textContent);
await check(/anyone with the link/i.test(asks), "Fix asks to confirm, saying what will change", asks);
await page.click("#sharing-corrections .sharing-confirm-cancel");
s = await shown(page);
await check(permissionWrites().length === 0 && s.corrections.length === 1 && s.corrections[0].fix, "Cancel writes nothing, and the correction keeps its Fix", s);

// Fix, then Confirm: exactly one permission write, on the root, and the correction clears
const n = await checks(page);
await page.click("#sharing-corrections .sharing-fix");
await page.click("#sharing-corrections .sharing-confirm-go");
await settled(page, n);
s = await shown(page);
await check(JSON.stringify(permissionWrites()) === JSON.stringify([["share", "Study folder one"]]) && drive.shared.find((x) => x[0] === "Study folder one")?.[1].type === "anyone", "Fix then Confirm: exactly one permission write, on the root", permissionWrites());
await check(s.corrections.length === 0 && /Sharing is as this stage needs/.test(s.state), "and the correction clears", s);

// the same for a root to make members-only: the link permission is removed
page = develop;
await reseeded(page, { root: "link" });
const m = await checks(page);
await page.click("#sharing-corrections .sharing-fix");
await page.click("#sharing-corrections .sharing-confirm-go");
await settled(page, m);
s = await shown(page);
await check(JSON.stringify(drive.unshared) === JSON.stringify([["Study folder one", "anyoneWithLink"]]) && permissionWrites().length === 2, "Fix on a root shared by link removes that link permission, one write", drive.unshared);
await check(s.corrections.length === 0, "and the correction clears", s);

// anyone with the link may edit a data folder: a correction taking that off, not a writer; Fix removes that one permission, then a link that reads is offered
await reseeded(page, { writers: [EMAIL] }, () => { dataFolder.public(); drive.linkEdit.add(DATA); });
s = await shown(page);
await check(s.corrections.length === 1 && /Data/.test(s.corrections[0].item) && s.corrections[0].change === "Take off the link's edit access" && s.corrections[0].fix,
  "anyone with the link may edit the data folder: one correction, with a Fix", s);
const q = await checks(page), wrote = permissionWrites().length;
await page.click("#sharing-corrections .sharing-fix");
await check(/no longer edit/i.test(await page.textContent("#sharing-corrections .sharing-confirm p")) && permissionWrites().length === wrote, "Fix asks to confirm, saying the link will no longer edit, and writes nothing yet");
await page.click("#sharing-corrections .sharing-confirm-go");
await settled(page, q);
s = await shown(page);
await check(JSON.stringify(drive.unshared.at(-1)) === JSON.stringify(["Data", "anyoneWithLink"]) && permissionWrites().length === wrote + 1, "Confirm: exactly one permission write, taking off that link permission", drive.unshared);
await check(s.corrections.length === 1 && s.corrections[0].change === "Share it by link", "and the link that reads is offered next, as its own correction", s);
dataFolder.public();
await page.context().close();

// a study file with no link of its own would lose the root's: the root's confirmation says so, and the one Confirm shares it by link too
seed({ root: "link" }); study.sharedAsItsFolder();
page = await open(true, { setup: true });
await aspect(page, "permissions"); await aspect(page, "permissions"); await checked(page);
const both = await checks(page), wroteBefore = permissionWrites().length;
await page.click("#sharing-corrections .sharing-fix");
const foretold = await page.textContent("#sharing-corrections .sharing-confirm p");
await check(/settings file/i.test(foretold) && /shared by link/i.test(foretold), "the root's confirmation says the settings file will then be shared by link itself", foretold);
await page.click("#sharing-corrections .sharing-confirm-go");
await settled(page, both);
s = await shown(page);
await check(JSON.stringify(permissionWrites().slice(wroteBefore)) === JSON.stringify([["unshare", "Study folder one"], ["share", "rauntruth-study.json"]]),
  "the one Confirm takes the link off the root and shares the settings file by link", permissionWrites().slice(wroteBefore));
await check(s.corrections.length === 0, "and nothing is left to change", s);
await page.context().close();

// Drive refuses the change (403): that correction drops its Fix and keeps its link and its pictures, with a line saying to change it there; the other keeps its Fix
page = review;
await reseeded(page, { stage: "Review" }, () => dataFolder.private());
const before = permissionWrites().length;
drive.refuseSharing = true;
const k = await checks(page);
await page.click("#sharing-corrections .sharing-correction:first-child .sharing-fix");
await expecting(/403/, async () => {
  await page.click("#sharing-corrections .sharing-confirm-go");
  await settled(page, k);
});
s = await shown(page);
const [root, data] = s.corrections;
await check(s.corrections.length === 2 && /root/i.test(root.item) && !root.fix && root.where === link(ROOT) && root.pictures >= 1 && /change it/i.test(root.refused ?? ""),
  "Drive refusing the change: the root's correction drops its Fix, keeps its link and pictures and says to change it there", root);
await check(data.fix && data.refused === null, "the other correction keeps its Fix", data);
await check(root.inSummary === 0, "the refused correction's link stands beside its line", root);
await check(permissionWrites().length === before, "and nothing was changed", permissionWrites());
await page.evaluate(() => { document.querySelector("#sharing-corrections details.sharing-how").open = true; });
await recheck(page);
s = await shown(page);
await check(!s.corrections[0].fix && /change it/i.test(s.corrections[0].refused ?? ""), "Check again keeps the refused correction without its Fix", s.corrections[0]);
const again = await page.evaluate(() => ({ how: document.querySelector("#sharing-corrections details.sharing-how").open, status: document.querySelector("#status").textContent }));
await check(again.how && /^Checked the study's sharing: 2 things to change\.$/.test(again.status), "Check again leaves an opened Show how open, and the status line says the check ran and what it found", again);
// The store matrix's cells of the sharing panel (req/checks/store-matrix): one page, each change made behind it while it rests, or
// the network cut under a request held for it, and the panel's next request meeting it. A page of its own: one open a while
// syncs the settings as the network comes back, which the roles' cell would hold
await page.context().close();
page = await opened({ stage: "Review", writersMore: [Y] });
moreFolder.private();
await recheck(page);
// the calls to Drive from act() on that match held (the sharing's: its permissions, the names asked in a batch, a change), and
// the network cut once the first is asked: each meets it under way; what the page then shows awaited by shown(). Returns what
// lets the calls go and the network back
const sharingCall = (c) => c.kind === "batch" || /\/permissions/.test(c.url);
const cutUnder = async (act, shown, match = sharingCall) => {
  const h = held();
  drive.hold = (c) => (match(c) ? h.hold() : null);
  await act();
  await h.asked;
  await page.context().setOffline(true, { cutting: true });
  await shown();
  return async () => { drive.hold = () => null; h.release(); await page.context().setOffline(false); await idle(page); };
};
const recheckCut = async () => {
  const n = await checks(page);
  return cutUnder(() => unsettled(page).click("#sharing-recheck"), () => until(page, (was) => $("#sharing-box").dataset.state === "done" && +$("#sharing-box").dataset.checks > was, n));
};
// a correction's Fix pressed and confirmed; held: the confirmation ends as soon as it is pressed
const fixKey = async (key, { held: on = false } = {}) => {
  await page.click(`#sharing-corrections [data-key="${key}"] .sharing-fix`);
  await (on ? unsettled(page) : page).click(`#sharing-corrections [data-key="${key}"] .sharing-confirm-go`);
};
// a Fix confirmed, waited on until its change is answered and the check that follows it has begun
const fixedOnly = async (key) => {
  const n = await checks(page);
  await fixKey(key, { held: true });
  await until(page, (was) => $("#sharing-box").dataset.state === "checking" || +$("#sharing-box").dataset.checks > was, n);
  return n;
};
const placesSaid = () => page.evaluate(() => [...document.querySelectorAll("#people-list .people-where a")].map((a) => a.textContent));
let back;
// the network back: the account's roles asked again, and the network gone again under that read
await page.context().setOffline(true);
await expecting(/not read|not synced|offline|disconnected/i, async () => {
  await covering(page, "setup.roles", "verdict", "offline", async () => {
    back = await cutUnder(() => page.context().setOffline(false), () => idle(page), () => true);
    await check(await page.isVisible("#sharing-recheck"), "the roles not read as the network went again: the manager's controls stay as they were");
  });
  await back();
}, { maybe: true });
await expecting(/not read|not synced|offline|disconnected/i, async () => {
  await covering(page, "sharing.names", "id", "offline", async () => {
    back = await recheckCut();
    const said = await placesSaid();
    await check(said.includes("data sharing") && !said.includes("More images sharing"), "the folders' names not read, offline: a folder stands under the word data", said);
  });
  await back();
  await covering(page, "sharing.permissions", "listing", "offline", async () => {
    back = await recheckCut();
    s = await shown(page);
    await check(s.corrections.length === 5 && s.corrections.every((c) => !c.fix), "the items' sharing not read, offline: each asks to be checked in Drive, with no Fix", s);
  });
  await back();
}, { maybe: true });
await recheck(page);
await expecting(/not read|not synced|offline|disconnected/i, async () => {
  await covering(page, "sharing.fix", "id", "offline", async () => {
    back = await cutUnder(() => fixKey(`root:${ROOT}:share`, { held: true }), () => until(page, () => $("#sharing-state").classList.contains("err")));
    s = await shown(page);
    await check(/offline|internet/i.test(s.state) && s.corrections.find((c) => /root/i.test(c.item))?.fix, "the network gone under a Fix: the panel says so, and the correction keeps its Fix", s);
  });
  await back();
}, { maybe: true });
// a root shared by link whose settings file has no link of its own: the root's Fix takes the link off and then shares that file
studyFile({ stage: "Develop" });
studyRoot.public(); study.sharedAsItsFolder();
await recheck(page);
const settingsShared = (c) => c.method === "POST" && c.id === study.id && /\/permissions/.test(c.url);
await expecting(/not shared by link|not read|not synced|offline|disconnected/i, async () => {
  await covering(page, "sharing.follow", "id", "offline", async () => {
    const was = drive.shared.length;
    back = await cutUnder(() => fixKey(`root:${ROOT}:unshare`, { held: true }), () => idle(page), settingsShared);
    await check(JSON.stringify(drive.unshared.at(-1)) === JSON.stringify(["Study folder one", "anyoneWithLink"]) && !drive.shared.slice(was).some((x) => x[0] === "rauntruth-study.json"),
      "the network gone as the settings file is shared after the root: the root's link is off, the file's own not made", drive.shared);
  });
  await back();
});
// the held change, let go, went through
studyRoot.public(); study.sharedAsItsFolder();
await recheck(page);
study.viewableOnly();
let k2;
await expecting(/not shared by link|403/i, async () => {
  await covering(page, "sharing.follow", "verdict", "unshared", async () => { k2 = await fixedOnly(`root:${ROOT}:unshare`); });
  await idle(page);
  await settled(page, k2);
  s = await shown(page);
  await check(s.corrections.some((c) => /settings file/i.test(c.item) && c.change === "Share it by link"),
    "the settings file only viewable here: its link is not made, and the check that follows asks for it", s);
});
viewOnly.delete(study.id);
// a data folder's Fix, Drive letting this account only view the folder by then: refused, the correction loses its Fix
moreFolder.viewableOnly();
await expecting(/403|not saved/i, async () => {
  await covering(page, "sharing.fix", "verdict", "unshared", async () => { k2 = await fixedOnly(`data:${MORE}:share`); });
  await idle(page);
  await settled(page, k2);
  s = await shown(page);
  const more = s.corrections.find((c) => /More images/.test(c.item) && c.change === "Share it by link");
  await check(more && !more.fix && /change it/i.test(more.refused ?? ""), "a folder only viewable here: Drive's refusal takes the Fix off its correction", s);
});
viewOnly.delete(MORE);
// the Data folder deleted elsewhere before its Fix is pressed: the change finds nothing, and the correction loses its Fix
dataFolder.private();
await recheck(page);
w.removeFile(dataFolder.record);
await expecting(/404|not saved|not read/i, async () => {
  await covering(page, "sharing.fix", "id", "deleted", async () => { k2 = await fixedOnly(`data:${DATA}:share`); });
  await idle(page);
  await settled(page, k2);
  s = await shown(page);
  await check(s.corrections.some((c) => /"data" folder/i.test(c.item) && !c.fix), "a folder deleted elsewhere: its Fix finds nothing, and the correction loses its Fix", s);
  await covering(page, "sharing.permissions", "id", "deleted", async () => {
    await recheck(page);
    s = await shown(page);
    await check(s.corrections.some((c) => /"data" folder/i.test(c.item) && !c.fix && !c.refused), "a folder deleted elsewhere: its sharing is not read, and Check again asks to check it in Drive", s);
  });
});
// last, as it takes the study's settings file away: the file deleted elsewhere between the root's change and its own
studyRoot.public(); study.sharedAsItsFolder();
await expecting(/not shared by link|404|not read|could not|no study|not found/i, async () => {
  await recheck(page);
  await covering(page, "sharing.follow", "id", "deleted", async () => {
    const h = held();
    drive.hold = (c) => (settingsShared(c) ? h.hold() : null);
    await fixKey(`root:${ROOT}:unshare`, { held: true });
    await h.asked;
    w.removeFile(study.record);
    drive.hold = () => null; h.release();
    await idle(page);
    await check(!drive.files.includes(study.record) && JSON.stringify(drive.unshared.at(-1)) === JSON.stringify(["Study folder one", "anyoneWithLink"]),
      "the settings file deleted as it was to be shared: the root's change stands", drive.unshared.at(-1));
  });
}, { maybe: true });
// last, as it signs the page out: signed out in another tab as a Fix is made, its change held for it
studyFile({ stage: "Develop" });
studyRoot.public();
await recheck(page);
await expecting(/signed out|not saved|webmanifest|401/i, async () => {
  await covering(page, "sharing.fix", "id", "signed-out", async () => {
    const h = held(), was = drive.unshared.length;
    drive.hold = (c) => (c.method !== "GET" && c.id === ROOT && /\/permissions/.test(c.url) ? h.hold() : null);
    await fixKey(`root:${ROOT}:unshare`, { held: true });
    await h.asked;
    await w.device().signedOutElsewhere(page, { cutting: true });
    drive.hold = () => null; h.release();
    await until(page, () => /^Not saved/.test($("#status").textContent));
    await idle(page);
    const said = await page.textContent("#status");
    await check(/signed out/i.test(said) && drive.unshared.length === was, "signed out elsewhere as a Fix is made: the status line says why, and the root's link stays", { said, unshared: drive.unshared.slice(was) });
  });
});
await done(0);
