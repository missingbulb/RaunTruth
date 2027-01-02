// How it works: it arranges, acts and reads through the world, the email Send opens read through the mail program's
// fake (mailed()); the summary line's hover help is read by help_tip.mjs, which the world does not hand on yet, and its
// cases wrapped in covering() are store-matrix claims (store_cells.mjs).
// Drives req/shell/study/request-form in headless Chromium against the stand-in Google of stand_in_drive.mjs:
// Study Setup's Add my Study beside the switcher and the switcher's Add my Study on the study page open the one form; its
// lines all in sight, each opening once the lines above it pass, a passed line greyed out but still editable; the root, its Data and
// Literature folders and its summary document drawn as a tree, each row pending, passing with a green check, or failing with the words
// that say what is wrong; the root checked as it is typed, the store's logo spinning while it is, listed once and asked whether it opens
// by its link, a closed root shared by Fix or the refusal said on its row; the summary a link to a document in the root; Drive asked
// nothing of a link that is no folder's; Send writes the root's study file where it has none and then opens the email, leaves one already
// there as it is, and sends nothing when Drive refuses the write; signed out, Check stands at the root's line and signs in first. Exits
// 1 on a failed check, 2 when it cannot run.
//   node web-tests/study_request_driver.mjs ANSWERS STUDIES ROOT
import { standIn, idle, expecting, held, unsettled, realWorldClock, look, mailed as mailsOf } from "./world.mjs";
import { helpTip } from "./help_tip.mjs";
import { covering } from "./instruments/store_cells.mjs";

const [answers, studies, rootDir] = process.argv.slice(2);
const { w, open, deviceOf, check, done, EMAIL } = await standIn({ answers, studies, rootDir });

// the roots a requester points at: one holding both folders (named in any case), one with no Literature folder, one Drive does not let
// them write
const ours = w.folder("Our new study"), data = ours.folder("Data"), literature = ours.folder("literature");
// what Data and Literature hold, counted two levels deep: Data three images, one a level down; Literature two articles and a folder a
// level further down, not looked into
const file = (f, name) => f.holds({ name, mimeType: "application/octet-stream", bytes: Buffer.from(name) });
file(data, "a.tif"); file(data, "b.tif"); file(data.folder("Day 2"), "c.tif");
const older = literature.folder("Older");
file(literature, "one.pdf"); file(older, "two.pdf"); older.folder("Oldest");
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
const listings = (f) => w.driveCalls().filter((c) => c.kind === "list" && c.parent === f.id).length;

// each line of the form: waiting (its field disabled), open, or passed (greyed out, its field still editable); and the tree's verdicts
const lines = (page) => look(page, () => Object.fromEntries([...document.querySelectorAll("#request-lines > li[data-state]")].filter((li) => li.querySelector("input")).map((li) => {
  const field = li.querySelector("input");
  return [li.dataset.line, li.dataset.state + (field.disabled ? ":disabled" : "")];
})));
const rows = (page) => look(page, () => Object.fromEntries([...document.querySelectorAll("#request-lines > li")].filter((li) => li.dataset.line !== "name").map((li) => [li.dataset.line, li.dataset.verdict])));
const says = (page, line) => look(page, (line) => document.querySelector(`#request-lines [data-line="${line}"] .verdict`).textContent.trim(), line);
// what stands at the root line's end: the store's logo spinning, Check, or neither
const rootEnd = (page) => look(page, () => {
  const shown = (el) => !!el && !el.hidden && el.getBoundingClientRect().width > 0;
  const logo = document.querySelector('#request-lines [data-line="root"] .checking');
  return { spinning: shown(logo) && !!logo.querySelector(`use[href="#remote-logo"]`) && getComputedStyle(logo).animationName !== "none", check: shown(document.querySelector("#request-check")) };
});
const sendOpen = (page) => look(page, () => !document.querySelector("#request-send").disabled);
// the dialog's lines of explanation text, none expected: an explanation is hover help
const textLines = (page) => look(page, () => [...document.querySelectorAll("#request-dlg .hint")].map((h) => h.textContent.trim()));
// the summary's (?) beside its name, and what it says on hover
const summaryHelp = (page) => look(page, () => {
  const q = document.querySelector('#request-lines [data-line="summary"] .line-name .help');
  return q && { mark: q.textContent.trim(), help: q.dataset.help };
});
// a row's mark: the glyph its verdict shows, standing at the row's start, left of its field or of what it says
const mark = (page, line) => look(page, (line) => {
  const li = document.querySelector(`#request-lines [data-line="${line}"]`), m = li.querySelector(".mark");
  const glyph = getComputedStyle(m, "::before").content.replace(/"/g, ""), r = m.getBoundingClientRect();
  const after = li.querySelector("input") || (li.querySelector(".verdict").textContent ? li.querySelector(".verdict") : null);
  return { glyph, start: r.left >= li.querySelector(".line-name").getBoundingClientRect().right - 1 && (!after || r.right <= after.getBoundingClientRect().left + 1), words: li.querySelector(".verdict").textContent };
}, line);
// Fix, where offered: a link right after the root's error, on its row
const fixBeside = (page) => look(page, () => {
  const f = document.querySelector("#request-share").getBoundingClientRect(), v = document.querySelector('#request-lines [data-line="root"] .verdict').getBoundingClientRect();
  return { link: document.querySelector("#request-share").classList.contains("link"), beside: f.left >= v.right && f.left - v.right < 16 && Math.abs((f.top + f.bottom) / 2 - (v.top + v.bottom) / 2) < 6 };
});
const SUMMARY_HINT = "A document describing the scientific study, the hypothesis, biological manipulations, technical microscopy details, and desired numeric analysis of the images/models.";
// how greyed a line is: 1 not at all
const opacity = (page, line) => look(page, (line) => +getComputedStyle(document.querySelector(`#request-lines [data-line="${line}"]`)).opacity, line);
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const MISSING_LIT = "Missing: add a folder named Literature, holding the papers the study builds on";

// the whole form, from its first line to Send, root the folder typed
async function walk(page, { name, root, summary }) {
  for (const f of ["#request-summary", "#request-root", "#request-name"]) if (await page.isEnabled(f)) await page.fill(f, "");
  await check(same(await lines(page), { name: "open", root: "waiting:disabled", summary: "waiting:disabled" }) && !(await sendOpen(page)),
    "every line is in sight from the start, the first open, the others waiting with their fields disabled, Send held", await lines(page));
  await check((await look(page, () => document.querySelectorAll("#request-dlg section[data-step], #request-steps, #request-next, #request-back").length)) === 0,
    "one form: no steps, no Back or Next under it");
  await check(same(await textLines(page), []), "the dialog carries no line of explanation text", await textLines(page));
  await check(same(await summaryHelp(page), { mark: "?", help: SUMMARY_HINT }), "the summary's explanation is a (?) beside its name, said on hover", await summaryHelp(page));
  const tip = await helpTip(page, '#request-lines [data-line="summary"] .help');
  await check(tip.text === SUMMARY_HINT && tip.seen && tip.inside, "hovered, the (?) shows its explanation, above the dialog", tip);
  await page.mouse.move(0, 0);
  // every row: its name, (?) and all, clear of its mark, and the mark right beside the field; no field narrowed by a control
  // beside it, each running to the form's right edge
  const layout = await look(page, () => {
    const at = (e) => e.getBoundingClientRect(), edge = at(document.querySelector("#request-lines")).right;
    return [...document.querySelectorAll("#request-lines > li")].map((li) => {
      const name = [...li.querySelector(".line-name").children, li.querySelector(".line-name")].reduce((m, e) => Math.max(m, at(e).right), 0);
      const mark = at(li.querySelector(".mark")), field = li.querySelector("input");
      return { line: li.dataset.line, clear: name <= mark.left + 0.5, beside: !field || (at(field).left - mark.right >= 0 && at(field).left - mark.right <= 10),
        full: !field || Math.abs(at(field.closest(".field") || field).right - edge) < 1 };
    }).filter((r) => !(r.clear && r.beside && r.full));
  });
  await check(same(layout, []), "every row's name stands clear of its mark, the mark right beside its field, each field running to the form's edge", layout);
  const fields = await look(page, () => {
    const at = (s) => document.querySelector(s).getBoundingClientRect();
    const inputs = ["#request-name", "#request-root", "#request-summary"].map(at);
    return { name: document.querySelector("#request-name").placeholder, root: document.querySelector("#request-root").placeholder,
      icon: !!document.querySelector('#request-lines [data-line="root"] .line-name use[href="#remote-logo"]'),
      aligned: inputs.every((r) => Math.abs(r.left - inputs[0].left) < 1 && Math.abs(r.right - inputs[0].right) < 1) };
  });
  await check(fields.name === "e.g. Retina Layer Thickness" && fields.root === "Google Drive folder link" && fields.icon,
    "the name's field reads e.g. Retina Layer Thickness, the root's Google Drive folder link beside the Drive logo", fields);
  await check(fields.aligned, "every field shares its left and right edges", fields);
  await check(await look(page, () => !document.querySelector("#request-name-next")), "the name's line has no Next: a name passes it");
  await page.fill("#request-name", name);
  const typing = await opacity(page, "name");
  await check(same(await lines(page), { name: "passed", root: "open", summary: "waiting:disabled" }) && same(await rows(page), { root: "pending", data: "pending", literature: "pending", summary: "pending" }) && typing === 1,
    "a name typed passes its line, not greyed while it is still being typed, and opens the root's line, its tree not yet checked", { lines: await lines(page), rows: await rows(page), typing });
  await page.focus("#request-root");
  await check((await opacity(page, "name")) < 1, "left, the passed name's line greys out", await opacity(page, "name"));
  // typed, the root is checked with no button pressed, the logo spinning while Drive answers
  const list = held();
  w.driveHolds((c) => (c.kind === "list" && c.parent === root.id ? list.hold() : null));
  await unsettled(page).fill("#request-root", link(root));
  // the typing rests: the root is checked only once it has rested 600 ms
  const clock = realWorldClock(page);
  await clock.tick(599);
  const resting = await clock.waiting();
  await clock.tick(1);
  await check(resting === 1 && (await clock.waiting()) === 0, "the typed root is checked once its typing has rested 600 ms, not before", { resting });
  await list.asked;
  const during = await rootEnd(page);
  w.driveHolds(null); list.release();
  await idle(page);
  await check(during.spinning && !during.check, "typed, the root is checked unasked, the store's logo spinning at the line's end while Drive answers", during);
  const marks = { name: await mark(page, "name"), root: await mark(page, "root"), data: await mark(page, "data") };
  await check(Object.values(marks).every((m) => m.glyph === "✓" && m.start), "each passed row's green check stands at its start, as an error's cross does", marks);
  if (root === ours) await check((await says(page, "data")) === "3 images" && (await says(page, "literature")) === "2+ articles",
    "Data and Literature say what they hold beside their checks, counted two levels deep, a + where a folder lies deeper", { data: await says(page, "data"), literature: await says(page, "literature") });
  await check(same(await rows(page), { root: "pass", data: "pass", literature: "pass", summary: "pending" }) && same(await lines(page), { name: "passed", root: "passed", summary: "open" }) && !(await rootEnd(page)).spinning,
    "with the root open by its link and Data and Literature found, each a green check, the root's line passes and the summary's opens", { rows: await rows(page), lines: await lines(page) });
  // a document in no root the form checked: said, Send held, Drive asked nothing
  const before = w.driveCalls().length;
  await page.fill("#request-summary", docLink(elsewhere));
  await check(!(await sendOpen(page)) && (await rows(page)).summary === "fail" && (await says(page, "summary")) === "Not a document in this root folder" && w.driveCalls().length === before,
    "a summary that is not in the root says so on its row, holds Send and asks Drive nothing", await says(page, "summary"));
  const crossed = await mark(page, "summary");
  await check(crossed.glyph === "✗" && crossed.start && !crossed.words.includes("✗"), "the failing row's cross stands at its start", crossed);
  await page.fill("#request-summary", docLink(summary));
  await check((await rows(page)).summary === "pass" && (await says(page, "summary")) === "" && (await lines(page)).summary === "passed" && await sendOpen(page),
    "a summary in the root passes, with no words beside it, and Send opens", await says(page, "summary"));
  const sendButton = await look(page, () => ({ words: document.querySelector("#request-send").textContent.trim(), help: document.querySelector("#request-send").dataset.help, line: !!document.querySelector("#request-send-hint") }));
  await check(sendButton.words === "Send Request Email" && /ariel@rauntruth\.com/.test(sendButton.help || "") && !sendButton.line,
    "Send Request Email, saying on hover what it does, with no line of its own", sendButton);
}
// ---- Study Setup: Add my Study at the end of the switcher, with no button of its own beside it ----
let page = await open(true, { setup: true });
await idle(page);
const addMyStudy = async () => { await page.click("#study-menu summary"); await page.click("#study-request"); };
await check(await look(page, () => [...document.querySelectorAll("header button, header a")].filter((b) => b.checkVisibility() && /Add my Study/.test(b.textContent)).length) === 0, "Study Setup's top bar holds no Add my Study button");
await addMyStudy();
await check(await look(page, () => document.querySelector("#request-dlg").open), "Add my Study opens the walk");
await page.fill("#request-name", "Widget census");

// a link that is no folder's says so, asking Drive nothing
let before = w.driveCalls().length;
await page.fill("#request-root", "my folder");
await check((await rows(page)).root === "fail" && /does not look like a .* folder link/.test(await says(page, "root")) && !w.driveCalls().slice(before).some((c) => c.kind === "list"),
  "a link that is no folder's says so on the root's row and asks Drive nothing", await says(page, "root"));
// a link of a storage system the page lacks is said to be that, and one click emails that it is needed (req/shell/support-requests)
const asks = (page) => look(page, () => document.querySelector('#request-lines [data-line="root"] .verdict a')?.textContent ?? null);
await check((await asks(page)) === null, "a text that is no link offers no email");
await page.fill("#request-root", "https://app.box.com/s/acme123");
await check((await rows(page)).root === "fail" && /^Box is not supported yet/.test(await says(page, "root")) && (await asks(page)) === "Tell us you need it" && !w.driveCalls().slice(before).some((c) => c.kind === "list"),
  "a Box link is said to be not supported yet, with a link to say so, and asks Drive nothing", await says(page, "root"));
await page.click('#request-lines [data-line="root"] .verdict a');
const needs = (await mailsOf(page)).splice(0);
await check(needs.length === 1 && /Box/.test(needs[0].subject) && /Box/.test(needs[0].body), "which opens an email asking for Box", needs);
await page.fill("#request-root", "https://cloud.acme.example/share/1");
await check(/does not look like a .* folder link/.test(await says(page, "root")) && /storage system/.test(await asks(page)), "a link of a service the page does not know offers to ask for it", await says(page, "root"));
// a root with no Literature folder: Data ticked, Literature not, the summary waiting; Check stands to check again
await page.fill("#request-root", link(half));
await check(same(await rows(page), { root: "pass", data: "pass", literature: "fail", summary: "pending" }) && (await says(page, "literature")) === MISSING_LIT && (await lines(page)).summary === "waiting:disabled" && listings(half) === 1,
  "a root without Literature: Data found by name in any case, Literature's row saying what to add, the summary waiting, from one listing", { rows: await rows(page), listings: listings(half) });
await check((await rootEnd(page)).check, "where the root fails, Check stands to check again", await rootEnd(page));
const again = await look(page, () => {
  const c = document.querySelector("#request-check"), at = (e) => e.getBoundingClientRect(), root = at(document.querySelector("#request-root"));
  const fields = ["#request-name", "#request-root", "#request-summary"].map((s) => at(document.querySelector(s)));
  return { words: c.textContent.trim(), icon: !!c.querySelector("svg"), help: c.dataset.help || "", inside: at(c).left >= root.left && at(c).right <= root.right && at(c).top >= root.top && at(c).bottom <= root.bottom && at(c).width > 0,
    aligned: fields.every((r) => Math.abs(r.left - fields[0].left) < 1 && Math.abs(r.right - fields[0].right) < 1), fields: fields.map((r) => [r.left, r.right]) };
});
await check(again.words === "" && again.icon && /check/i.test(again.help) && again.inside && again.aligned,
  "Check is an icon at the end of the root's field, inside it, saying on hover what it does, the fields' edges unmoved", again);
half.folder("Literature");
await page.click("#request-check");
await check(same(await rows(page), { root: "pass", data: "pass", literature: "pass", summary: "pending" }) && (await lines(page)).root === "passed" && listings(half) === 2,
  "Check lists the root again, and finds what was added since", await rows(page));
// a passed line is greyed out, not disabled: changing it checks it again, and the lines below wait while it does not pass
await page.focus("#request-summary");
const faded = { name: await opacity(page, "name"), root: await opacity(page, "root") };
await check(faded.name < 1 && faded.root < 1, "passed lines are greyed out", faded);
await page.fill("#request-name", "");
await check(same(await lines(page), { name: "open", root: "waiting:disabled", summary: "waiting:disabled" }) && (await page.inputValue("#request-root")) === link(half),
  "emptying the name, a passed line, opens it again and the lines below wait, keeping what they hold", await lines(page));
await page.fill("#request-name", "Widget census");
await check((await lines(page)).root === "passed" && listings(half) === 2, "passed again, the root's line is as it was, not listed again", await lines(page));
await page.fill("#request-root", "");
await page.keyboard.press("Escape");
await idle(page);

// a root closed to its link: unticked, Fix offered, the summary waiting; Drive refusing the change says so, with the root's sharing in
// Drive; Fix shares it with anyone with the link, which then opens the summary
await addMyStudy();
await page.fill("#request-name", "");
await page.fill("#request-name", "Closed");
await expecting(/404/, async () => { await page.fill("#request-root", link(closed)); });
const shareShown = () => look(page, () => !document.querySelector("#request-share").hidden);
await check((await rows(page)).root === "fail" && (await says(page, "root")) === "Not open to anyone with the link" && await shareShown() && (await lines(page)).summary === "waiting:disabled",
  "a root closed to its link says so on its row, offers Fix and keeps the summary waiting", await says(page, "root"));
await check(same(await fixBeside(page), { link: true, beside: true }), "Fix is a link right after the error", await fixBeside(page));
w.driveRefusesSharing(true);
await expecting(/403/, async () => { await page.click("#request-share"); });
const refusal = await look(page, () => { const v = document.querySelector('#request-lines [data-line="root"] .verdict'); return { text: v.textContent, href: v.querySelector("a")?.href }; });
await check(/refused/i.test(refusal.text) && refusal.href?.includes(closed.id) && (await lines(page)).summary === "waiting:disabled" && closed.record.access === "private" && await shareShown(),
  "a change of sharing Drive refuses says why on the root's row, links the root's sharing in Drive, and keeps Fix", refusal);
w.driveRefusesSharing(false);
await page.click("#request-share");
await check(closed.record.access === "public" && (await rows(page)).root === "pass" && !(await shareShown()) && (await lines(page)).summary === "open" && listings(closed) === 1,
  "Fix shares the root with anyone with the link, and the summary's line opens, the root not listed again", { access: closed.record.access, rows: await rows(page) });
await page.fill("#request-root", "");
await page.keyboard.press("Escape");
await idle(page);

// the whole walk, to a root with no study file
await addMyStudy();
await walk(page, { name: "Widget census", root: ours, summary: oursSummary });
await check(listings(ours) === 1, "Check listed the root once", listings(ours));
await page.click("#request-send");
await idle(page);
const made = ours.study();
await check(made && made.format && made.data === data.id && made.stage === "Setup" && made.set_by === EMAIL && made.set_at && ours.studyFile().mine,
  "Send writes the root's study file, the page's own, with every key a new study needs", made);
let mailed = (await mailsOf(page)).slice(needs.length);
let m = mailed.length === 1 && mailed[0];
await check(m && m.to === "ariel@rauntruth.com" && m.subject === "New study request: Widget census", "then opens one email to ariel@rauntruth.com, its subject naming the study", mailed);
await check(m && [link(ours), link(data), link(literature), "Widget census summary", `/file/d/${oursSummary.id}`, EMAIL, "Widget census"].every((s) => m.body.includes(s)) && /written/i.test(m.body),
  "its body holds the name, the root's, Data's and Literature's links, the requester, the summary document's name and link, and that the study file was written", m?.body);
await check(!(await look(page, () => document.querySelector("#request-dlg").open)), "and the dialog closes");
await deviceOf(page).close();

// ---- the study page: the switcher's Add my Study, to a root that already has its study file ----
page = await open(true);
await idle(page);
await page.click("#study-menu summary");
await page.click("#study-request");
await check(await look(page, () => document.querySelector("#request-dlg").open) && !(await look(page, () => document.querySelector("#study-menu").open)), "Add my Study opens the walk in place, the switcher closing");
const kept = ours.studyFile().bytes.toString(), writes = w.driveWrites().length;
await walk(page, { name: "Widget census again", root: ours, summary: oursSummary });
await page.click("#request-send");
await idle(page);
await check(ours.studyFile().bytes.toString() === kept && w.driveWrites().length === writes, "a study file already in the root is left as it is", w.driveWrites().slice(writes));
mailed = await mailsOf(page);
m = mailed.length === 1 && mailed[0];
await check(m && /already/i.test(m.body), "and the email says it was already there", m?.body);

// a root Drive does not let the requester write: the refusal said, nothing sent, the dialog kept open
await page.click("#study-menu summary");
await page.click("#study-request");
await walk(page, { name: "Not mine", root: theirs, summary: theirsSummary });
await expecting(/403/, async () => { await page.click("#request-send"); await idle(page); });
await check(!theirs.studyFile() && (await mailsOf(page)).length === 1 && await look(page, () => document.querySelector("#request-dlg").open) && /refused/i.test(await page.textContent("#request-msg")),
  "a write Drive refuses says why and sends nothing", await page.textContent("#request-msg"));

// ---- what the form shows when Drive changed behind it, a cell of the store matrix each (req/checks/store-matrix) ----
{
  const net = w.device();
  // a root whole and open to its link, or closed to it; Data with a folder a level down where sub; and its summary
  const rootOf = (name, { closedToLink = false, sub = false } = {}) => {
    const r = w.folder(name), d = r.folder("Data"), day = sub ? d.folder("Day 2") : null;
    r.folder("Literature"); file(d, "a.tif"); if (day) file(day, "b.tif");
    r.writableBy(EMAIL); if (closedToLink) r.private(); else r.public();
    return { r, d, day, summary: doc(r, `${name} summary`) };
  };
  const failed = async (what) => check((await rows(page)).root === "fail" && (await says(page, "root")) !== "", what, await says(page, "root"));
  // the root's field typed anew and checked at once, the answer to call held until the test lets it go, once asked
  async function checkedHolding(root, call) {
    const list = held();
    w.driveHolds((c) => (call(c) ? list.hold() : null));
    await page.fill("#request-root", "");
    await unsettled(page).fill("#request-root", link(root));
    await unsettled(page).press("#request-root", "Enter");
    await list.asked;
    w.driveHolds(null);
    return list;
  }
  const listOf = (f) => (c) => c.kind === "list" && c.parent === f.id;
  // a cell whose body takes the network away, and the network back after it
  const offline = async (cell) => { await cell(); await net.backOnline(page); };
  // the whole form filled for root, Send open
  async function ready(root) {
    await page.fill("#request-root", "");
    await page.fill("#request-root", link(root.r));
    await page.fill("#request-summary", docLink(root.summary));
    await check(await sendOpen(page), "the form is filled and Send open", await rows(page));
  }
  // the form left open by the case above
  await page.fill("#request-summary", "");
  await page.fill("#request-name", "Cells");

  const gone = rootOf("Gone root");
  await covering(page, "request.root", "listing", "deleted", async () => {
    w.removeFile(gone.r.record);
    await expecting(/404/, () => page.fill("#request-root", link(gone.r)));
    await failed("a root deleted elsewhere fails its row with Drive's words");
  });
  const far = rootOf("Far root");
  await offline(() => covering(page, "request.root", "listing", "offline", async () => {
    await net.goesOffline(page);
    await page.fill("#request-root", "");
    await page.fill("#request-root", link(far.r));
    await failed("offline, the root's check fails its row, saying why");
  }));

  // a folder deleted once the listing above it is answered, before the page lists it in turn
  const deletedAfter = async (list, above, gone) => {
    const answered = w.nextDriveCall(listOf(above));
    list.release();
    await answered;
    w.removeFile(gone.record);
    await expecting(/404/, () => idle(page));
  };
  const cut = rootOf("Cut root", { sub: true }), rootList = await checkedHolding(cut.r, listOf(cut.r));
  await covering(page, "request.count", "listing", "deleted", async () => {
    await deletedAfter(rootList, cut.r, cut.d);
    await failed("a Data folder deleted once the root is listed fails the root's row");
  });
  const cutBelow = rootOf("Cut below", { sub: true }), dataList = await checkedHolding(cutBelow.r, listOf(cutBelow.d));
  await covering(page, "request.count-below", "listing", "deleted", async () => {
    await deletedAfter(dataList, cutBelow.d, cutBelow.day);
    await failed("a folder in Data deleted once Data is listed fails the root's row");
  });

  // the network gone under a request of the check's the test holds back, the page done with what it met; then the network back and
  // the request let go
  const GONE = /ERR_INTERNET_DISCONNECTED|Failed to fetch|ERR_FAILED/;
  const cutUnder = async (request, cell) => {
    await expecting(GONE, cell, { maybe: true });
    await net.backOnline(page); request.release();
  };
  const cutting = async () => { await net.goesOffline(page, { cutting: true }); await idle(page); };
  // the root checked anew, every request of the check's held but the listings of the folders through, until the one call names is
  // asked: whatever the check sends meets the network the test then takes away
  async function checkedHoldingAll(root, call, through) {
    const one = held(), rest = held();
    w.driveHolds((c) => (call(c) ? one.hold() : c.kind === "list" && through.some((f) => f.id === c.parent) ? null : rest.hold()));
    await page.fill("#request-root", "");
    await unsettled(page).fill("#request-root", link(root));
    await unsettled(page).press("#request-root", "Enter");
    await one.asked;
    return { release() { w.driveHolds(null); one.release(); rest.release(); } };
  }
  const away = rootOf("Away root", { sub: true }), dataHeld = await checkedHoldingAll(away.r, listOf(away.d), [away.r]);
  await cutUnder(dataHeld, () => covering(page, "request.count", "listing", "offline", async () => {
    await cutting();
    await failed("offline as Data is counted, the root's row fails, saying why");
  }));
  const awayBelow = rootOf("Away below", { sub: true }), dayHeld = await checkedHoldingAll(awayBelow.r, listOf(awayBelow.day), [awayBelow.r, awayBelow.d]);
  await cutUnder(dayHeld, () => covering(page, "request.count-below", "listing", "offline", async () => {
    await cutting();
    await failed("offline as a folder in Data is counted, the root's row fails, saying why");
  }));
  const unasked = rootOf("Unasked root"), openHeld = await checkedHoldingAll(unasked.r, (c) => c.kind === "details" && c.id === unasked.r.id && !!c.key, [unasked.r]);
  await cutUnder(openHeld, () => covering(page, "request.open", "verdict", "offline", async () => {
    await cutting();
    await failed("offline as the root is asked whether it opens by its link, the root's row fails, saying why");
    await check((await says(page, "root")) !== "Not open to anyone with the link", "and does not call the root closed to its link", await says(page, "root"));
  }));

  // Fix, the root's sharing changed by its link, meeting a root deleted
  const shut = rootOf("Shut root", { closedToLink: true });
  const fixed = async (what) => check(!!(await page.locator('#request-lines [data-line="root"] .verdict a').count()) && (await rows(page)).root === "fail", what, await says(page, "root"));
  // and meeting the network gone under it
  const shutAway = rootOf("Shut away", { closedToLink: true });
  await page.fill("#request-root", "");
  await expecting(/404/, () => page.fill("#request-root", link(shutAway.r)));
  const sharing = held();
  w.driveHolds((c) => (c.kind === "write" ? sharing.hold() : null));
  await cutUnder(sharing, () => covering(page, "request.share", "id", "offline", async () => {
    await unsettled(page).click("#request-share");
    await sharing.asked;
    w.driveHolds(null);
    await cutting();
    await fixed("Fix offline says why on the root's row, beside the root's sharing in Drive");
  }));
  await page.fill("#request-root", "");
  await expecting(/404/, () => page.fill("#request-root", link(shut.r)));
  await covering(page, "request.share", "id", "deleted", async () => {
    w.removeFile(shut.r.record);
    await expecting(/404/, () => page.click("#request-share"));
    await fixed("Fix on a root deleted elsewhere says Drive's refusal on its row, beside the root's sharing in Drive");
  });
  // Send, its study file written into a root changed behind the form
  // read once the page is done with the Send just made, as the message a Send before it left still stands
  const sent = async (what) => { await idle(page); await check((await page.textContent("#request-msg")) !== "" && await look(page, () => document.querySelector("#request-dlg").open), what, await page.textContent("#request-msg")); };
  const lost = rootOf("Lost root");
  await ready(lost);
  await covering(page, "request.start", "copy", "deleted", async () => {
    w.removeFile(lost.r.record);
    await expecting(/404/, () => page.click("#request-send"));
    await sent("Send into a root deleted elsewhere says Drive's refusal and sends nothing");
  });
  const viewed = rootOf("Viewed root");
  await ready(viewed);
  await covering(page, "request.start", "copy", "unshared", async () => {
    viewed.r.viewableOnly();
    await expecting(/403/, () => page.click("#request-send"));
    await sent("Send into a root now shared for viewing only says Drive's refusal and sends nothing");
  });
  const unsent = rootOf("Unsent root");
  await ready(unsent);
  const starting = held();
  w.driveHolds(() => starting.hold());
  await cutUnder(starting, () => covering(page, "request.start", "copy", "offline", async () => {
    await unsettled(page).click("#request-send");
    await starting.asked;
    w.driveHolds(null);
    await cutting();
    await sent("Send offline says why and sends nothing");
  }));
  // a root whose study file the page has seen, renamed elsewhere before Send: no second study file is made
  const named = rootOf("Named root");
  named.r.saysStudy({ stage: "Setup" });
  await ready(named);
  await page.click("#request-send");
  await idle(page);
  await page.click("#study-menu summary");
  await page.click("#study-request");
  await page.fill("#request-name", "Cells");
  await ready(named);
  await covering(page, "request.start", "copy", "renamed", async () => {
    w.renameFile(named.r.studyFile(), "renamed.json");
    await page.click("#request-send");
    await sent("Send into a root whose study file was renamed elsewhere says so and sends nothing");
    await check(!named.r.studyFile(), "and writes no second study file", named.r.studyFile()?.name);
  });

  // signed out in another tab, Fix is refused before anything is sent
  const shutOut = rootOf("Shut signed out", { closedToLink: true });
  await page.fill("#request-root", "");
  await expecting(/404/, () => page.fill("#request-root", link(shutOut.r)));
  await covering(page, "request.share", "id", "signed-out", async () => {
    await expecting(/webmanifest/, () => net.signedOutElsewhere(page));
    await page.click("#request-share");
    await fixed("Fix signed out elsewhere says so on the root's row, beside the root's sharing in Drive");
  });
}
await deviceOf(page).close();

// ---- signed out, Check stands at the root's line and signs in first ----
page = await open(false);
await idle(page);
await page.click("#study-menu summary");
await page.click("#study-request");
await page.fill("#request-name", "Signed out");
before = w.driveCalls().length;
await page.fill("#request-root", link(ours));
await check((await rootEnd(page)).check && (await rows(page)).root === "pending" && w.driveCalls().length === before && !(await page.locator("#guide-dlg[open]").count()),
  "signed out, typing the root asks nobody to sign in: Check stands at its line's end", await rootEnd(page));
await page.click("#request-check");
await page.waitForSelector("#guide-dlg[open]");
await page.click("#guide-go");
await page.waitForFunction(() => document.querySelector('#request-lines [data-line="data"]').dataset.verdict === "pass");
await idle(page);
await check(same(await rows(page), { root: "pass", data: "pass", literature: "pass", summary: "pending" }) && (await lines(page)).summary === "open", "Check signs in first, then lists the root", await rows(page));
await done(0);
