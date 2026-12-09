// Drives req/shell/study/request-form and req/setup/add-study in headless Chromium against the stand-in Google of stand_in_drive.mjs:
// Study Setup's Add my Study beside the switcher and the switcher's Submit New Study Request on the study page open the one walk; its
// name, root folder and summary steps, each with its line, a root closed to its link shared by Fix or the refusal said, the summary a link to a document in the root; Check lists the pasted root once, ticking Data and Literature, and asks
// Drive nothing of a link that is no folder's; Send writes the root's study file where it has none and then opens the email, leaves
// one already there as it is, and sends nothing when Drive refuses the write; signed out, Check signs in first. Exits 1 on a failed
// check, 2 when it cannot run.
//   node web-tests/study_request_driver.mjs ANSWERS STUDIES ROOT
import { standIn } from "./stand_in_drive.mjs";
import { idle } from "./page_until.mjs";
import { expecting } from "./harness.mjs";

const [answers, studies, rootDir] = process.argv.slice(2);
const { w, drive, open, check, done, EMAIL } = await standIn({ answers, studies, rootDir });

// the roots a requester points at: one holding both folders (named in any case), one with no Literature folder, one Drive does not let
// them write
const ours = w.folder("Our new study"), data = ours.folder("Data"), literature = ours.folder("literature");
ours.writableBy(EMAIL).public();
const half = w.folder("Half a study");
half.folder("DATA");
half.writableBy(EMAIL).public();
const theirs = w.folder("Someone else's study");
theirs.folder("Data"); theirs.folder("Literature");
theirs.writableOnlyBy("someone@else.example");
theirs.public();
// a root whole but closed to its link, which the requester may share
const closed = w.folder("A closed study");
closed.folder("Data"); closed.folder("Literature");
closed.writableBy(EMAIL).private();
// each root's summary, a document in it, and one that is in no root
const doc = (f, name) => f.holds({ name, mimeType: "application/vnd.google-apps.document", bytes: Buffer.from(name) });
const oursSummary = doc(ours, "Widget census summary"), theirsSummary = doc(theirs, "Their summary"), elsewhere = doc(w.folder("Elsewhere"), "Stray summary");
const docLink = (f) => `https://docs.google.com/document/d/${f.id}/edit?usp=sharing`;
const link = (f) => `https://drive.google.com/drive/folders/${f.id}`;
const listings = (f) => drive.calls.filter((c) => c.kind === "list" && c.parent === f.id).length;

// the email the page opens, kept where the test reads it rather than handed to the system's mail program
const mailbox = (ctx) => ctx.addInitScript(() => {
  window.mailed = [];
  const click = HTMLAnchorElement.prototype.click;
  HTMLAnchorElement.prototype.click = function () { if (this.protocol === "mailto:") window.mailed.push(this.href); else click.call(this); };
});
const step = (page) => page.evaluate(() => ({
  at: [...document.querySelectorAll("#request-dlg section[data-step]")].filter((s) => !s.hidden).map((s) => s.dataset.step).join(),
  current: document.querySelector("#request-steps [aria-current=step]")?.dataset.step,
  next: !document.querySelector("#request-next").disabled && !document.querySelector("#request-next").hidden,
  send: !document.querySelector("#request-send").hidden,
}));
const hint = (page, s) => page.evaluate((s) => document.querySelector(`#request-dlg section[data-step="${s}"] .hint`)?.textContent.trim(), s);
const ticks = (page) => page.evaluate(() => Object.fromEntries([...document.querySelectorAll("#request-folders li")].map((li) => [li.dataset.folder, li.classList.contains("found")])));

// the walk from its first step to Send, root the folder pasted
async function walk(page, { name, root, summary }) {
  await page.fill("#request-name", "");
  const first = await step(page);
  await check(first.at === "name" && first.current === "name" && !first.next, "the walk opens on its Name step, Next held while the name is empty", first);
  await check((await hint(page, "name")) === "The name the study is listed under.", "the Name step's line", await hint(page, "name"));
  await page.fill("#request-name", name);
  await page.click("#request-next");
  const second = await step(page);
  await check(second.at === "root" && !second.next, "Next leads to the Root folder step, Next held until the folders are found", second);
  await check((await hint(page, "root")) === "A Google Drive folder you can edit, holding a Data folder of images and a Literature folder.", "the Root folder step's line", await hint(page, "root"));
  await page.fill("#request-root", link(root));
  await page.click("#request-check");
  await idle(page);
  await check((await step(page)).next, "with Data and Literature found Next is offered", await ticks(page));
  await page.click("#request-next");
  await check((await step(page)).at === "summary" && !(await step(page)).next, "then the Summary step, Next held while it is empty", await step(page));
  // a document in no root the walk checked: said, Next held, Drive asked nothing
  const before = drive.calls.length;
  await page.fill("#request-summary", docLink(elsewhere));
  await check(!(await step(page)).next && /not a document in the root/.test(await page.textContent("#request-msg")) && drive.calls.length === before,
    "a summary that is not in the root says so, holds Next and asks Drive nothing", await page.textContent("#request-msg"));
  await check((await hint(page, "summary")) === "A document describing the scientific study, the hypothesis, biological manipulations, technical microscopy details, and desired numeric analysis of the images/models.",
    "the Summary step's line", await hint(page, "summary"));
  await page.fill("#request-summary", docLink(summary));
  await page.click("#request-next");
  const last = await step(page);
  await check(last.at === "send" && last.send && !last.next, "then the Send step, Send in place of Next", last);
  await check((await hint(page, "send")) === "Writes the study file into the root folder, then opens an email to ariel@rauntruth.com with these details.", "the Send step's line", await hint(page, "send"));
  const recap = await page.textContent("#request-recap");
  await check(recap.includes(name) && recap.includes(summary.name) && recap.includes(link(root)), "the Send step shows what was given", recap);
}
const mail = (href) => {
  const u = new URL(href);
  return { to: u.pathname, subject: u.searchParams.get("subject"), body: u.searchParams.get("body") };
};

// ---- Study Setup: Add my Study beside the switcher ----
let page = await open(true, { setup: true, prepare: mailbox });
await idle(page);
const button = await page.evaluate(() => {
  const b = document.querySelector("#add-study");
  return b && { text: b.textContent.trim(), after: b.previousElementSibling?.id, primary: b.classList.contains("primary"), shown: b.getBoundingClientRect().width > 0 };
});
await check(button?.text === "Add my Study" && button.after === "study-menu" && button.primary && button.shown, "Study Setup's top bar holds Add my Study, primary, beside the switcher", button);
await page.click("#add-study");
await check(await page.$eval("#request-dlg", (d) => d.open), "Add my Study opens the walk");
await page.fill("#request-name", "Widget census");
await page.click("#request-next");

// a link that is no folder's says so, asking Drive nothing
let before = drive.calls.length;
await page.fill("#request-root", "my folder");
await page.click("#request-check");
await idle(page);
await check(/does not look like a .* folder link/.test(await page.textContent("#request-msg")) && !drive.calls.slice(before).some((c) => c.kind === "list"),
  "a link that is no folder's says so and asks Drive nothing", await page.textContent("#request-msg"));
// a root with no Literature folder: Data ticked, Literature not, Next held
await page.fill("#request-root", link(half));
await page.click("#request-check");
await idle(page);
await check(JSON.stringify(await ticks(page)) === JSON.stringify({ data: true, literature: false, open: true }) && !(await step(page)).next && listings(half) === 1,
  "a root without Literature: Data ticked by name in any case, Literature not, Next held, from one listing", { ticks: await ticks(page), listings: listings(half) });
await page.click("#request-back");
await check((await step(page)).at === "name" && (await page.inputValue("#request-name")) === "Widget census", "Back returns to the step before, as it was left");
await page.click("#request-next");
await page.fill("#request-root", "");
await page.click("#request-back");
await page.keyboard.press("Escape");
await idle(page);

// a root closed to its link: unticked, Fix offered and Next held; Drive refusing the change says so, with the root's sharing in Drive;
// Fix shares it with anyone with the link, which then opens Next
await page.click("#add-study");
await page.fill("#request-name", "Closed");
await page.click("#request-next");
await page.fill("#request-root", link(closed));
await expecting(/404/, async () => { await page.click("#request-check"); await idle(page); });
const shareShown = () => page.evaluate(() => !document.querySelector("#request-share").hidden);
await check(JSON.stringify(await ticks(page)) === JSON.stringify({ data: true, literature: true, open: false }) && await shareShown() && !(await step(page)).next,
  "a root closed to its link is not ticked Anyone with the link, offers Fix and holds Next", await ticks(page));
drive.refuseSharing = true;
await expecting(/403/, async () => { await page.click("#request-share"); await idle(page); });
const refusal = await page.evaluate(() => ({ text: document.querySelector("#request-msg").textContent, href: document.querySelector("#request-msg a")?.href }));
await check(/refused/i.test(refusal.text) && refusal.href?.includes(closed.id) && !(await step(page)).next && closed.record.access === "private",
  "a change of sharing Drive refuses says why, links the root's sharing in Drive, and holds Next", refusal);
drive.refuseSharing = false;
await page.click("#request-share");
await idle(page);
await check(closed.record.access === "public" && (await ticks(page)).open && !(await shareShown()) && (await step(page)).next && listings(closed) === 1,
  "Fix shares the root with anyone with the link, and Next opens, the root not listed again", { access: closed.record.access, ticks: await ticks(page) });
await page.fill("#request-root", "");
await page.click("#request-back");
await page.keyboard.press("Escape");
await idle(page);

// the whole walk, to a root with no study file
await page.click("#add-study");
await walk(page, { name: "Widget census", root: ours, summary: oursSummary });
await check(listings(ours) === 1, "Check listed the root once", listings(ours));
await page.click("#request-send");
await idle(page);
const made = ours.study();
await check(made && made.format && made.data === data.id && made.stage === "Setup" && made.set_by === EMAIL && made.set_at && ours.studyFile().mine,
  "Send writes the root's study file, the page's own, with every key a new study needs", made);
let mailed = await page.evaluate(() => window.mailed);
let m = mailed.length === 1 && mail(mailed[0]);
await check(m && m.to === "ariel@rauntruth.com" && m.subject === "New study request: Widget census", "then opens one email to ariel@rauntruth.com, its subject naming the study", mailed);
await check(m && [link(ours), link(data), link(literature), "Widget census summary", `/file/d/${oursSummary.id}`, EMAIL, "Widget census"].every((s) => m.body.includes(s)) && /written/i.test(m.body),
  "its body holds the name, the root's, Data's and Literature's links, the requester, the summary document's name and link, and that the study file was written", m?.body);
await check(!(await page.$eval("#request-dlg", (d) => d.open)), "and the dialog closes");
await page.context().close();

// ---- the study page: the switcher's Submit New Study Request, to a root that already has its study file ----
page = await open(true, { prepare: mailbox });
await idle(page);
await check(!(await page.$("#add-study")), "the study page has no Add my Study button");
await page.click("#study-menu summary");
await page.click("#study-request");
await check(await page.$eval("#request-dlg", (d) => d.open) && !(await page.$eval("#study-menu", (d) => d.open)), "Submit New Study Request opens the walk in place, the switcher closing");
const kept = ours.studyFile().bytes.toString(), writes = drive.writes.length;
await walk(page, { name: "Widget census again", root: ours, summary: oursSummary });
await page.click("#request-send");
await idle(page);
await check(ours.studyFile().bytes.toString() === kept && drive.writes.length === writes, "a study file already in the root is left as it is", drive.writes.slice(writes));
mailed = await page.evaluate(() => window.mailed);
m = mailed.length === 1 && mail(mailed[0]);
await check(m && /already/i.test(m.body), "and the email says it was already there", m?.body);

// a root Drive does not let the requester write: the refusal said, nothing sent, the dialog kept open
await page.click("#study-menu summary");
await page.click("#study-request");
await walk(page, { name: "Not mine", root: theirs, summary: theirsSummary });
await expecting(/403/, async () => { await page.click("#request-send"); await idle(page); });
await check(!theirs.studyFile() && (await page.evaluate(() => window.mailed.length)) === 1 && await page.$eval("#request-dlg", (d) => d.open) && /refused/i.test(await page.textContent("#request-msg")),
  "a write Drive refuses says why and sends nothing", await page.textContent("#request-msg"));
await page.context().close();

// ---- signed out, Check signs in first ----
page = await open(false, { prepare: mailbox });
await idle(page);
await page.click("#study-menu summary");
await page.click("#study-request");
await page.fill("#request-name", "Signed out");
await page.click("#request-next");
await page.fill("#request-root", link(ours));
await page.click("#request-check");
await page.waitForSelector("#guide-dlg[open]");
await page.click("#guide-go");
await page.waitForFunction(() => document.querySelector("#request-folders li.found"));
await idle(page);
await check(JSON.stringify(await ticks(page)) === JSON.stringify({ data: true, literature: true, open: true }) && (await step(page)).next, "signed out, Check signs in first, then lists the root", await ticks(page));
await done(0);
