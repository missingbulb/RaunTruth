// req/shell/study/request-form for a study kept in Dropbox, in headless Chromium against the fakes of Google and Dropbox: the root
// folder's link says which storage system the new study is in; someone signed in with another company is told it was not found, and may
// switch account there; a closed root is opened by Fix;
// the summary's link is known for the root's own file; Send writes the study file in Dropbox and opens the email. And in Study
// Setup's Sources, a link of the other storage system is refused in words that say which one the study is in.
// How it works: besides a person's acts, each shared link is asked of the Dropbox fake itself, which alone makes one.
//   node web-tests/study_request_dropbox_driver.mjs ANSWERS STUDIES [SHOTS]
import { testWorld, check, idle, until, look, shot, mailed, expecting } from "./world.mjs";
import { dropboxIn } from "./fakes/dropbox.mjs";
import { worldOf } from "./harness.mjs";

const [answers, studies, shots] = process.argv.slice(2);
const w = await testWorld({ answers, studies });
w.site.withGoogle();
w.github.serves("teststudy", { schema: { title: "Fake model format" } });
const ADA = "ada@acme.example";
const root = w.dropbox.folder("Our new study").writableBy(ADA).private();
root.folder("Data").holds({ name: "a.tif", bytes: Buffer.from("a") });
root.folder("Literature").holds({ name: "one.pdf", bytes: Buffer.from("p") });
const doc = root.holds({ name: "Summary.docx", bytes: Buffer.from("s") });
const stray = w.dropbox.folder("Elsewhere").writableBy(ADA).holds({ name: "Summary.docx", bytes: Buffer.from("other") });
const opensForm = async (on) => { await on.click("#study-menu > summary"); await on.click("#study-request"); };
const page = await w.device().signedInAs(ADA).opensTabs().opensSetup("teststudy", { until: "none" });
await idle(page);
await opensForm(page);
const link = (item) => dropboxIn(worldOf(w.browser)).linkOf(item.record ?? item).replace("&dl=0", "");
const verdicts = () => look(page, () => Object.fromEntries([...document.querySelectorAll("#request-lines > li")].map((li) => [li.dataset.line, `${li.dataset.verdict} ${li.querySelector(".verdict").textContent}`.trim()])));
const logos = () => look(page, () => [...new Set([...document.querySelectorAll('#request-lines [data-line="root"] use')].map((u) => u.getAttribute("href")))].join());
check((await logos()) === "#remote-logo", "with no link yet, the root's row shows Google Drive's logo");
await page.fill("#request-name", "Our study");
await page.fill("#request-root", link(root));
await idle(page);
check((await logos()) === "#dropbox-logo", "a Dropbox folder's link turns the row to Dropbox", await logos());
const switches = (on = page) => look(on, () => { const b = document.querySelector("#request-switch"); return b.checkVisibility() ? `${b.textContent.trim()}: ${b.dataset.help}` : ""; });
check((await verdicts()).root === "fail Not found" && !w.dropbox.calls().length, "signed in with Google, a Dropbox folder is not found, and Dropbox is asked nothing", (await verdicts()).root);
check(/^Switch Account: .*private.*Google.*Dropbox/.test(await switches()), "and Switch Account is offered, saying on hover that it may be private", await switches());
await shot(page, shots, "form-check");
// their Dropbox holds no settings yet, which Dropbox says as a refusal
await expecting(/409/, async () => {
  await page.click("#request-switch");
  await until(page, () => document.querySelector('#request-lines [data-line="data"]').dataset.verdict === "pass");
  await idle(page);
});
let v = await verdicts();
check(v.root === "fail Not open to anyone with the link" && v.data === "pass 1 image" && v.literature === "pass 1 article", "the click signs in with Dropbox, and the root is checked: whole, but closed to its link", v);
check(!await switches(), "with nothing more to switch for");
await shot(page, shots, "form-closed");
await page.click("#request-share");
await until(page, () => !document.querySelector("#request-summary").disabled);
check(root.record.access === "public" && (await verdicts()).root === "pass", "Fix opens the folder's link, and the root passes", await verdicts());
await page.fill("#request-summary", link(stray));
await idle(page);
v = await verdicts();
check(v.summary === "fail Not a document in this root folder", "a file of the same name outside the root is not its summary", v);
await page.fill("#request-summary", link(doc));
await until(page, () => !document.querySelector("#request-send").disabled);
check((await verdicts()).summary === "pass", "the link of a file in the root is its summary", await verdicts());
await shot(page, shots, "form-ready");
await page.click("#request-send");
await until(page, () => !document.querySelector("#request-dlg").open);
await idle(page);
const [mail] = await mailed(page);
check(w.dropbox.calls().some((c) => c.route === "files/upload" && c.arg.path.endsWith("/rauntruth-study.json")) && mail?.body.includes(link(root)) && mail.body.includes(link(doc)),
  "Send writes the study file in Dropbox, and its email carries the Dropbox links", mail);


// still with Dropbox, a Google Drive folder's link: read as anyone reads it, found where it is open to anyone, with nothing written there
{
  const theirs = w.folder("A study in Drive", { in: "someone" }).private();
  theirs.folder("Data").holds({ name: "a.tif", bytes: Buffer.from("a") });
  theirs.folder("Literature").holds({ name: "one.pdf", bytes: Buffer.from("p") });
  const about = theirs.holds({ name: "Summary.docx", bytes: Buffer.from("s") });
  await opensForm(page);
  await page.fill("#request-name", "A study in Drive");
  await expecting(/404/, async () => { await page.fill("#request-root", `https://drive.google.com/drive/folders/${theirs.id}`); await idle(page); });
  check((await verdicts()).root === "fail Not found" && /^Switch Account: .*private.*Dropbox.*Google/.test(await switches()), "signed in with Dropbox, a closed Google Drive folder is not found, and Switch Account is offered", { root: (await verdicts()).root, offered: await switches() });
  await shot(page, shots, "form-elsewhere");
  theirs.public();
  await page.click("#request-check");
  await until(page, () => !document.querySelector("#request-summary").disabled);
  check((await verdicts()).root === "pass" && !await switches(), "open to anyone, it is found as it is, with no switch", await verdicts());
  await page.fill("#request-summary", `https://drive.google.com/file/d/${about.id}/view`);
  await until(page, () => !document.querySelector("#request-send").disabled);
  await page.click("#request-send");
  await until(page, () => !document.querySelector("#request-dlg").open);
  await idle(page);
  const sent = (await mailed(page)).at(-1);
  check(sent?.body.includes(theirs.id) && /Study file: not written, signed in with Dropbox/.test(sent.body) && !w.driveFiles().some((f) => f.parent === theirs.id && f.name === "rauntruth-study.json"), "and Send asks for it, saying that no study file was written there", sent);
}
await page.close();

// on Study Setup of a study itself in Dropbox, signed in with Google
const old = w.dropbox.folder("Acme study").readableBy("bo@acme.example").writableBy(ADA), data = old.folder("Data");
w.dropbox.study("teststudy", old);
old.saysStudy({ stage: "Setup", folders: [data.id] });
const setup = await w.device().signedInAs(ADA).opensTabs().opensSetup("teststudy", { until: "none" });
await until(setup, () => document.querySelector("#needs-dlg").open);
await setup.click("#needs-aside");
await idle(setup);
await opensForm(setup);
await setup.fill("#request-name", "Another study");
await setup.fill("#request-root", link(root));
await setup.click("#request-switch");
await until(setup, () => !document.querySelector("#request-summary").disabled);
await idle(setup);
check(await look(setup, () => document.querySelector("#request-dlg").open && document.querySelector("#request-name").value === "Another study"), "signing in from the form leaves it open, with what was typed");
await setup.click('#request-dlg button[value="close"]');
await until(setup, () => document.querySelector('#setup-rail a[data-section="sources"]:not([hidden])') && !document.querySelector("#request-name").value);
await idle(setup);

// Sources: a link of the other storage system
await setup.click('#setup-rail a[data-section="sources"]');
await idle(setup);
await setup.fill('[data-panel="sources"] input[type=url]', "https://drive.google.com/drive/folders/1AbCdEfGhIjKlMnOpQrStUvWxYz012345");
await setup.click('[data-panel="sources"] button:has-text("Add folder")');
const said = await look(setup, () => document.querySelector('[data-panel="sources"] [role=status]').textContent);
check(said === "This study is in Dropbox: paste the link of a Dropbox folder.", "a Google Drive link pasted into a Dropbox study's folders is refused, saying where the study is", said);
await shot(setup, shots, "wrong-link");
await w.end();
