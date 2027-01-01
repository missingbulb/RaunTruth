// A members-only address refused to someone signed out (req/shell/study/key-and-address), in headless Chromium against the fakes of
// Google, Dropbox and Drive: kept for the tab and opened, its image with it, once they sign in, in place or through the reload another
// storage system takes; tried once, refused as ever to an account that cannot read it; dropped by going to another study.
// How it works: each case makes a page refused to nobody signed in, then signs in from the avatar's menu; a mark left on the window
// tells a study opened in place from one the page was loaded again for, and the tab is reloaded to see what it kept.
//   node web-tests/refused_address_driver.mjs ANSWERS STUDIES
import { createHash } from "node:crypto";
import { testWorld, check, expecting, idle, unsettled, until, look, image, keptOn } from "./world.mjs";

const [answers, studies] = process.argv.slice(2);
const w = await testWorld({ answers, studies, serves: { "/web/vendor/wheels.json": "[]" } });
w.site.withGoogle();
const tagger = w.tagger("teststudy");
const lab = w.folder("Lab").readableBy(tagger).writableBy(tagger), data = lab.folder("Data");
lab.saysStudy({ title: "Lab", stage: "Develop", code: { builtin: "teststudy" }, folders: [data.id] });
const drawn = image.png("slide.png"), sha = createHash("sha256").update(drawn.bytes).digest("hex"), slide = data.holds(drawn);
lab.indexes([{ id: slide.id, name: "slide.png", folder: data.id, path: ["Data"], size: drawn.bytes.length, sha, modified: null }]);
const ADDRESS = `/web/?study=drive:${lab.id}`, at = (page) => page.url().slice(w.origin.length);
const noticed = (page) => look(page, () => (document.querySelector("#notice").hidden ? null : document.querySelector("#notice-text").textContent));
const titled = (page, title) => until(page, (t) => document.querySelector("#title").textContent === t, title);
const REFUSED = /status of 40[134]/;

// signs in from the avatar's menu, as whom the company's window answers
async function signsIn(page, company = "google") {
  await page.click("#user-menu > summary");
  await page.click("#sign-in");
  await page.click(`#sign-in-${company}`);
  if (company !== "google") return;
  // the page is at rest only once they have said that none of this computer's settings is theirs
  await unsettled(page).click("#guide-go");
  await until(page, () => document.querySelector("#whose-dlg").open);
  await page.click("#whose-go");
}
// a page on an address refused to nobody signed in, the Image Viewer in its place
async function refused(address, device = w.device()) {
  let page;
  await expecting(REFUSED, async () => {
    page = await device.visits(address, { until: "none" });
    await until(page, () => !document.querySelector("#notice").hidden);
    await idle(page);
  });
  await page.click("#notice-ok");
  return page;
}

// ---------- signed in, the study opens in place with its image ----------
{
  const page = await refused(`${ADDRESS}#${sha.slice(0, 7)}`);
  check(at(page) === "/web/" && await page.textContent("#title") === "Image Viewer", "signed out, the address is refused and the Image Viewer shown", at(page));
  await page.evaluate(() => { window.samePage = true; });
  await signsIn(page);
  await titled(page, "Lab");
  await page.waitForFunction(() => window.st?.fileName === "slide.png" && /^Image loaded/.test(document.querySelector("#status").textContent));
  await idle(page);
  check(at(page) === `${ADDRESS}#${sha.slice(0, 7)}` && await look(page, () => window.samePage) && !await noticed(page), "once they sign in it opens in place, with the image it names", at(page));
  check(`drive:${lab.id}` in JSON.parse((await keptOn(page)).local["rauntruth-studies"]), "and is on their list");
}
// ---------- kept over a reload of the tab ----------
{
  const page = await refused(ADDRESS);
  await page.reload(); // visits again on purpose (a reload is the subject): the address is kept with the tab
  await idle(page);
  check(at(page) === "/web/" && !await noticed(page), "a reload of the tab, still signed out, shows the Image Viewer and tries nothing", at(page));
  await signsIn(page);
  await titled(page, "Lab");
  await idle(page);
  check(at(page) === ADDRESS, "and signing in after it opens the study", at(page));
}
// ---------- another study meanwhile ----------
{
  w.studyFolder("teststudy").public();
  const page = await refused(ADDRESS, w.device().listsStudies("teststudy"));
  await page.click("#study-menu > summary");
  await page.click('#study-list a[data-id="teststudy"]');
  await until(page, () => location.pathname.endsWith("/teststudy") && document.querySelector("#status").textContent.startsWith("Ready"));
  await signsIn(page);
  await until(page, () => !document.querySelector("#sign-out").hidden);
  await idle(page);
  check(at(page) === "/web/teststudy", "going to another study drops it: signing in leaves that one on show", at(page));
}
// ---------- Study Setup ----------
{
  const page = await refused(`/web/setup?study=drive:${lab.id}`);
  // Study Setup asks whether a visitor could read the index, which Drive refuses
  await expecting(REFUSED, async () => {
    await signsIn(page);
    await titled(page, "Lab");
    await idle(page);
  });
  check(at(page).startsWith(`/web/setup?study=drive:${lab.id}`), "Study Setup opens the study it refused too", at(page));
}
// ---------- an account that cannot read it ----------
{
  const page = await refused(ADDRESS);
  w.user("cy@acme.example").named("Cy");
  const n = w.driveCalls().length;
  await signsIn(page);
  await until(page, () => !document.querySelector("#notice").hidden);
  await idle(page);
  const text = await noticed(page), asked = w.driveCalls().slice(n).filter((c) => c.id === lab.id || c.parent === lab.id);
  check(text.includes("cy@acme.example cannot open this study") && at(page) === "/web/", "an account that cannot read it is refused as ever, by its name", [text, at(page)]);
  check(asked.length === 1, "the root asked about once", asked.map((c) => [c.kind, c.fields]));
  await page.click("#notice-ok");
  await page.reload(); // visits again on purpose (a reload is the subject): the address is kept with the tab
  await idle(page);
  check(!await noticed(page) && at(page) === "/web/", "and it is not tried again", [await noticed(page), at(page)]);
}
// ---------- a study in Dropbox, which the page opens on a page of its own ----------
{
  const ADA = "ada@acme.example", root = w.dropbox.folder("Box lab").public().writableBy(ADA);
  root.saysStudy({ title: "Box lab", stage: "Develop", code: { builtin: "teststudy" } });
  const address = `/web/?study=${encodeURIComponent(w.dropbox.linkOf(root))}`;
  let page;
  await expecting(/not opened|status of 40/, async () => {
    page = await w.device().opensTabs().visits(address, { until: "none" });
    await until(page, () => document.querySelector("#needs-dlg").open && document.querySelector("#title").textContent === "Image Viewer");
    await idle(page);
  });
  const asks = await page.textContent("#needs-title");
  await page.evaluate(() => { window.samePage = true; });
  // their Dropbox holds no settings yet, which Dropbox says as a refusal
  await expecting(/409/, async () => {
    await page.click("#needs-sign-in");
    await titled(page, "Box lab");
    await idle(page);
  });
  check(asks === "This is in Dropbox" && at(page).startsWith("/web/?study=dropbox:") && !await look(page, () => window.samePage), "one in Dropbox comes in once they sign in there, the page loaded again for it", [asks, at(page)]);
}
await w.end();
