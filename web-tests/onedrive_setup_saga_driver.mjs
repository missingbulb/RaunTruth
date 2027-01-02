// The saga of a OneDrive study's Study Setup, in headless Chromium against the fakes of Google and Microsoft: the owner opens a folder of
// photos and a TIFF, and sees OneDrive's small pictures of the photos; the link the study is found by is not taken off here, and the page says
// why; moved on to Review with a link for those invited alone, a Fix makes one open to anyone, whose new address the page asks to be sent; a
// manager who is not the owner is told of themselves alone. Then Add my Study for a folder closed to its link, whose Fix gives it another.
//   node web-tests/onedrive_setup_saga_driver.mjs ANSWERS STUDIES [SHOTS]
import { testWorld, check, idle, until, look, shot, mailed, image } from "./world.mjs";

const [answers, studies, shots] = process.argv.slice(2);
const w = await testWorld({ answers, studies, serves: { "/web/vendor/wheels.json": "[]" } });
w.site.withGoogle();
const ADA = "ada@acme.example", BO = "bo@acme.example", PHOTOS = 30;

const root = w.oneDrive.folder("Acme study", { owner: ADA }).readableBy("cy@acme.example").public().writableBy(BO), data = root.folder("Data");
const photos = Array.from({ length: PHOTOS }, (_, k) => data.holds(image.png(`p${String(k + 1).padStart(2, "0")}.png`, { width: 40, height: 30, seed: k + 1 })));
data.holds(image.tiff("cells.tif", { width: 24, value: (_, x, y) => (x * y) % 200 }));
w.oneDrive.study("teststudy", root);
w.github.serves("teststudy", { schema: { title: "Fake model format" } });
w.studies.edit("teststudy", (m) => ({ ...m, files: { ...m.files, accept: ".png,.tif" } }));
root.saysStudy({ stage: "Setup", folders: [data.id] });

const calls = (match) => w.oneDrive.calls().filter((c) => match.test(`${c.method} ${c.route}`));
const pictures = () => calls(/^GET .*\/thumbnails\/0\/medium\/content$/);
const opens = async (email) => {
  const page = await w.device().signedInWithMicrosoftAs(email).opensTabs().opensSetup("teststudy", { until: "none" });
  await until(page, (n) => document.querySelectorAll("#images-rows .img-row").length === n, PHOTOS + 1);
  await idle(page);
  return page;
};
const people = async (page) => { await page.click('#setup-rail a[data-section="people"]'); await idle(page); };
const shown = (page) => look(page, () => ({ fixes: [...document.querySelectorAll("#people .sharing-fix")].map((b) => b.getAttribute("aria-label")), root: document.querySelector("#sharing-corrections .sharing-row .sharing-access").textContent,
  refused: document.querySelector("#sharing-corrections .sharing-refused")?.textContent ?? "", send: document.querySelector("#sharing-corrections .sharing-send")?.href ?? "", vouched: [...document.querySelectorAll("#sharing-corrections .sharing-row")].filter((r) => r.querySelector(".sharing-ok")).map((r) => r.querySelector(".sharing-access").textContent), moved: $("#sharing-moved").hidden ? "" : $("#sharing-moved").textContent, link: $("#sharing-moved a")?.href ?? "", all: document.querySelector("#people").innerText }));

const page = await opens(ADA);
const asked = w.oneDrive.calls().filter((c) => !c.batched).length - pictures().length;
check(pictures().length > 10 && pictures().length < PHOTOS && await look(page, () => document.querySelectorAll("#images-rows .img-row .pic img").length) === pictures().length, `of ${PHOTOS} photos, those in view and the next 10 show OneDrive's small picture of them`, pictures().length);
check(asked <= 14, `Study Setup opens in ${asked} requests beside them`, w.oneDrive.calls().filter((c) => !c.batched).map((c) => c.route));
await shot(page, shots, "pictures");
await people(page);
let now = await shown(page);
check(now.all.includes(ADA) && now.all.includes(BO), "People & sharing names who the folder is shared with in OneDrive", now.all);
check(!now.fixes.length && /find the study by this link/.test(now.refused), "the link the study is found by is not taken off here, and the page says why", now);
check(now.send.startsWith("mailto:ariel@rauntruth.com") && /New link:/.test(decodeURIComponent(now.send)), "and gives the email that sends its new link", now.send);
await page.click("#sharing-corrections details.sharing-how summary");
await shot(page, shots, "address");

// the study on to Review, its link for those invited alone
root.private();
root.saysStudy({ stage: "Review" });
await page.click("#sharing-recheck");
await idle(page);
now = await shown(page);
check(now.fixes.join() === "Fix: Share the root by link", "in Review a root closed to its link has a Fix", now);
await page.click("#people .sharing-fix");
await until(page, () => document.querySelector("#sharing-dlg").open);
check(!calls(/createLink/).length, "a Fix pressed changes nothing before it is confirmed");
await page.click("#sharing-dlg-go");
await idle(page);
now = await shown(page);
const mail = decodeURIComponent(now.link);
check(calls(/^POST .*\/createLink$/).length === 1 && !now.fixes.length && /Anyone with the link/.test(now.root), "confirmed, a link open to anyone is made, and nothing is left to fix", now);
check(/New link: https:\/\/1drv\.ms\/f\//.test(mail) && mail.includes("mailto:ariel@rauntruth.com"), "its address is another, and the page asks for it by an email", mail);
await shot(page, shots, "moved");
await page.close();

const managers = await opens(BO);
await people(managers);
now = await shown(managers);
check(now.all.includes(BO) && !now.all.includes("cy@acme.example") && /only the folder's owner/.test(now.all), "a manager who is not the owner is told of themselves, and that OneDrive says no more", now.all);
check(!now.fixes.length && now.root === "Sharing not readable here", "a link they are not told of is said to be unknown, with no Fix", now);
check(now.vouched.every((t) => t !== "Sharing not readable here"), "nothing it could not read is said to be OK", now.vouched);
await shot(managers, shots, "manager");
await managers.close();

// Add my Study, for a folder of theirs closed to its link
const next = w.oneDrive.folder("Our new study", { owner: ADA }).private();
next.folder("Data").holds({ name: "a.tif", bytes: Buffer.from("a") });
next.folder("Literature").holds({ name: "one.pdf", bytes: Buffer.from("p") });
const doc = next.holds({ name: "Summary.docx", bytes: Buffer.from("s") });
const form = await w.device().signedInWithMicrosoftAs(ADA).opensTabs().opensSetup("teststudy", { until: "none" });
await idle(form);
await form.click("#study-menu > summary"); await form.click("#study-request");
const about = await look(form, () => [document.querySelector("#request-root").placeholder, document.querySelector('#request-lines [data-line="root"] use').getAttribute("href")]);
check(about[0] === "OneDrive folder link" && /onedrive/i.test(about[1]), "Add my Study asks someone signed in with Microsoft for a folder in OneDrive", about);
await form.fill("#request-name", "Our study");
await form.fill("#request-root", w.oneDrive.linkOf(next));
await form.click("#request-check");
const verdicts = () => look(form, () => Object.fromEntries([...document.querySelectorAll("#request-lines > li")].map((li) => [li.dataset.line, `${li.dataset.verdict} ${li.querySelector(".verdict").textContent}`.trim()])));
await until(form, () => document.querySelector('#request-lines [data-line="data"]').dataset.verdict === "pass");
await idle(form);
let v = await verdicts();
check(v.root === "fail Not open to anyone with the link" && v.data === "pass 1 image" && v.literature === "pass 1 article", "a new study's folder in OneDrive is checked: whole, but closed to its link", v);
await shot(form, shots, "form-closed");
await form.click("#request-share");
await until(form, () => !document.querySelector("#request-summary").disabled);
const address = await form.inputValue("#request-root");
check((await verdicts()).root === "pass" && address !== w.oneDrive.linkOf(next).split("?")[0], "its Fix makes a link open to anyone, which takes the place of the one pasted", address);
await form.fill("#request-summary", w.oneDrive.linkOf(doc));
await until(form, () => !document.querySelector("#request-send").disabled);
await shot(form, shots, "form-ready");
await form.click("#request-send");
await until(form, () => !document.querySelector("#request-dlg").open);
await idle(form);
const [sent] = await mailed(form);
check(calls(/^PUT .*rauntruth-study\.json/).length === 1 && sent?.body.includes(address), "Send writes the study file in OneDrive, and its email carries the link that opens to anyone", sent);

await w.end();
