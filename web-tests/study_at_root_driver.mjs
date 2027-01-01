// A second lab's root running TestStudy's code (req/shell/study/key-and-address, req/shell/study/code-entry), in headless Chromium
// against the fakes of Google and Drive: it opens on the study page and on Study Setup at the root's own address, asking the site for
// TestStudy's files alone, and what is done there is kept under the root's key; a shipped study's root and a pasted link go to the
// study's one address; a root this site cannot run is refused.
// How it works: a mark left on the window says whether a switch kept the page or loaded it again, the browser's own Back is pressed,
// and each section of Study Setup is reached by its address, since no verb of the world does these; all the rest is a person's acts.
//   node web-tests/study_at_root_driver.mjs ANSWERS STUDIES
import { createHash } from "node:crypto";
import { testWorld, check, mustHold, expecting, idle, until, look, image, fromScratch, untilModeled, act, storedOn } from "./world.mjs";

const [answers, studies] = process.argv.slice(2);
const w = await testWorld({ answers, studies, serves: { "/web/vendor/wheels.json": "[]" } });
w.github.serves("teststudy", { schema: { title: "TestStudy model", description: "Marks, version 1." } });
const tagger = w.tagger("teststudy"), LINK = "https://drive.google.com/drive/folders/";
w.studies.listed("teststudy", { root: LINK + w.studyFolder("teststudy").id, icon: "web/icon.svg" });

// the second lab's root, as its owner set it up; named: what its settings file says of its code
function lab(name, named) {
  const root = w.folder(name).public().writableBy(tagger), data = root.folder("Data");
  root.saysStudy({ title: name, stage: "Develop", folders: [data.id], ...named });
  return { root, data, key: `drive:${root.id}` };
}
const second = lab("Second lab", { code: { builtin: "teststudy" } });
const drawn = image.png("slide.png"), sha = createHash("sha256").update(drawn.bytes).digest("hex"), slide = second.data.holds(drawn);
second.root.indexes([{ id: slide.id, name: "slide.png", folder: second.data.id, path: ["Data"], size: drawn.bytes.length, sha, modified: null }]);

// a device signed in as the tagger, with every address its pages ask the site for
function device() {
  const asked = [], d = w.device().signedInAs(tagger).hears((url) => { const u = new URL(url); if (u.origin === w.origin) asked.push(u.pathname + u.search); });
  return { d, asked };
}
// a study's files but its icon and description, which the switcher and the copy kept for offline ask of every study on the site
const others = (asked) => asked.filter((u) => /\/studies\/(?!teststudy\/)/.test(u) && !/^\/studies\/[\w-]+\/(web\/icon\.svg|study\.json)$/.test(u));
const at = (page) => page.url().slice(w.origin.length);
const titled = (page, title) => until(page, (t) => document.querySelector("#title").textContent === t, title);
const noticed = (page) => look(page, () => (document.querySelector("#notice").hidden ? null : document.querySelector("#notice-text").textContent));

// ---------- the study page ----------
{
  const { d, asked } = device(), page = await d.visits(`/web/?study=${second.key}#${sha}`, { until: "none" });
  await titled(page, "Second lab");
  await page.waitForFunction(() => window.st?.fileName === "slide.png" && /^Image loaded/.test(document.querySelector("#status").textContent));
  await idle(page);
  check(at(page).startsWith(`/web/?study=${second.key}#`), "a second root opens at its own address, the image the address names with it", at(page));
  await fromScratch(page, "#run");
  await untilModeled(page, "teststudy");
  await until(page, () => window.shellForTests.page.get("analysis") === "edit");
  await idle(page);
  await act(page, () => window.$("#fx-add").click());
  const draft = (study) => storedOn(page, "gt-drafts", "drafts", [study, sha]);
  const [own, shipped] = [await draft(second.key), await draft("teststudy")];
  check(own?.name === "slide.png" && !shipped, "its draft is kept under the root's key, and none under TestStudy's", [own?.study, shipped?.study]);
  check(asked.some((u) => u.endsWith("worker.js?study=teststudy")), "its Python is TestStudy's", asked.filter((u) => /worker/.test(u)));
  mustHold(asked.some((u) => u.startsWith("/studies/teststudy/")) && !others(asked).length, "the site is asked for TestStudy's files and no other study's", others(asked));
}
// ---------- from the shipped study to the second root and back, in one page ----------
{
  const page = await device().d.listsStudies("teststudy").visits(`/web/?study=${second.key}`), says = async () => ({ title: await page.textContent("#title"), at: at(page), same: await look(page, () => window.samePage) });
  await act(page, () => { window.samePage = true; });
  await page.click("#study-menu > summary");
  await page.click('#study-list a[data-id="teststudy"]');
  await until(page, () => location.pathname.endsWith("/teststudy") && document.querySelector("#title").textContent !== "Second lab" && document.querySelector("#status").textContent.startsWith("Ready"));
  await idle(page);
  const there = await says();
  await page.goBack();
  await titled(page, "Second lab");
  await idle(page);
  const back = await says();
  check(there.same && there.at === "/web/teststudy" && back.same && back.at === `/web/?study=${second.key}`, "two roots of one code swap in place, each at its own address", { there, back });
}
{
  const page = await device().d.opens();
  await titled(page, "Image Viewer");
  check(at(page) === "/web/", "the page's own address still opens the Image Viewer", at(page));
}
for (const [what, given, address] of [
  ["a shipped study's root, by its key,", `drive:${w.studyFolder("teststudy").id}`, "/web/teststudy"],
  ["a shipped study's root, by a pasted link,", encodeURIComponent(`${LINK}${w.studyFolder("teststudy").id}?usp=sharing`), "/web/teststudy"],
  ["a second root, by a pasted link,", encodeURIComponent(`${LINK}${second.root.id}?usp=sharing`), `/web/?study=${second.key}`],
]) {
  const page = await device().d.visits(`/web/?study=${given}`);
  check(at(page) === address, `${what} goes to the study's one address`, at(page));
}

// ---------- a root this site cannot run ----------
const bare = lab("Bare lab", {});
{
  const { d } = device();
  await expecting(/not opened/, async () => {
    const page = await d.visits(`/web/?study=${bare.key}`, { until: "none" });
    await titled(page, "Image Viewer");
    await idle(page);
    check(!!await noticed(page) && at(page) === "/web/", "a root naming no code is refused, the Image Viewer in its place", [await noticed(page), at(page)]);
  });
}
// ---------- the code named anew since this device last read it ----------
{
  const { d, asked } = device();
  d.keeps({ "rauntruth-study-directory": JSON.stringify({ [second.key]: { title: "Second lab", code: "viewer", signedIn: true } }) });
  const page = await d.visits(`/web/?study=${second.key}`, { until: "none" });
  await titled(page, "Second lab");
  await idle(page);
  check(asked.some((u) => u.startsWith("/studies/teststudy/web/") && !u.endsWith("icon.svg")) && at(page) === `/web/?study=${second.key}`, "a root whose file names other code than this device's copy comes in on the file's", at(page));
  check((await page.getAttribute(`#study-list a[data-id="${second.key}"] img`, "src"))?.includes("/studies/teststudy/"), "and its row has that code's icon", await page.getAttribute(`#study-list a[data-id="${second.key}"] img`, "src"));
}

// ---------- Study Setup ----------
{
  const { d, asked } = device();
  // this device's copy of its settings file, from when it named other code
  d.keeps({ "rauntruth-study-directory": JSON.stringify({ [second.key]: { title: "Second lab", code: "viewer", signedIn: true } }) });
  const page = await d.visits(`/web/setup?study=${second.key}`, { until: "none" });
  await until(page, () => !document.querySelector("#setup").hidden);
  // every section read, each from the files of the study's code
  for (const id of await look(page, () => [...document.querySelectorAll("#setup-page .set-card")].map((c) => c.id).filter(Boolean))) {
    await page.evaluate((id) => { location.hash = id; }, id);
    await idle(page);
  }
  check(await page.textContent("#title") === "Second lab" && at(page).startsWith(`/web/setup?study=${second.key}`), "Study Setup opens a second root at its own address", at(page));
  check(await page.getAttribute("#open-setup", "href") === `/web/?study=${second.key}`, "and leads back to its page", await page.getAttribute("#open-setup", "href"));
  mustHold(asked.some((u) => u.startsWith("/studies/teststudy/")) && !others(asked).length, "its sections ask the site for TestStudy's files and no other study's", others(asked));
  check(w.github.calls.length > 0 && w.github.calls.every((c) => JSON.stringify(c).includes("teststudy")), "and GitHub for TestStudy's model format", w.github.calls);
}
for (const [what, given, id] of [
  ["a shipped study's root, by its key,", `drive:${w.studyFolder("teststudy").id}`, "teststudy"],
  ["a second root, by a pasted link,", encodeURIComponent(`${LINK}${second.root.id}?usp=sharing`), second.key],
]) {
  const page = await device().d.visits(`/web/setup?study=${given}`);
  check(at(page) === `/web/setup?study=${id}`, `${what} goes to the study's one Study Setup address`, at(page));
}
{
  const { d } = device();
  await expecting(/not opened/, async () => {
    const page = await d.visits(`/web/setup?study=${bare.key}`, { until: "none" });
    await titled(page, "Image Viewer");
    await idle(page);
    check(!!await noticed(page), "Study Setup refuses a root naming no code as the study page does", await noticed(page));
  });
}
await w.end();
