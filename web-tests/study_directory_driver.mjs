// Drives req/shell/study/directory in headless Chromium against the Drive fake: the switcher lists the studies as the
// release's studies.json names them, overlaid with a copy this device keeps of what each study's own settings file said
// when the device last read it; the page reads those files, and only then, on a first visit or when something no longer
// matches. Exits 1 on a failed check.
//   node web-tests/study_directory_driver.mjs
import { idle, orMissed } from "./page_until.mjs";
import { unsettled } from "./page_acts.mjs";
import { held } from "./held.mjs";
import { pw, launch, check, expecting } from "./harness.mjs";
import { serveSite } from "./site_server.mjs";
import { world } from "./world.mjs";
import { STEP } from "./deadlines.mjs";

const KEPT = "nor-study-directory";
const { origin, server } = await serveSite({ "/web/worker.js": "" });
const browser = await launch(pw), w = world(browser, origin), drive = w.drive;
try {
  w.site.withGoogle();
  const ada = w.user("ada@acme.example").named("Ada");

  // three studies: what the release's studies.json says of each is its study.json's alone (the id for a title, Setup for a
  // stage); what each one's settings file says is the owner's
  const SAYS = {
    nor: { title: "Alpha renamed", stage: "Analyze", description: "What nor is." },
    shelves: { title: "Beta renamed", stage: "Develop" },
    vascular: { title: "Gamma renamed", stage: "Review" },
  };
  const roots = {};
  for (const id of Object.keys(SAYS)) roots[id] = w.folder(`Root ${id}`).readableBy(ada).saysStudy(SAYS[id]);
  const link = (id) => `https://drive.google.com/drive/folders/${roots[id].id}`;
  for (const id of Object.keys(SAYS)) {
    w.studies.edit(id, () => ({ id, title: `${id} (study.json)`, stage: "Setup", root: link(id), files: { from: ["drive"], accept: ".png" }, python: { entry: "none", packages: [], wheels: [] } }));
  }
  const LIST = Object.keys(SAYS).map((id) => ({ id, title: id, stage: "Setup", root: roots[id].id }));
  w.studies.editList(() => LIST);

  const names = (page) => page.evaluate(() => Object.fromEntries([...document.querySelectorAll("#study-list a")].map((a) => [a.dataset.id, [a.querySelector(".name").textContent, a.querySelector(".stage-tag").dataset.stage]])));
  const kept = (page) => page.evaluate((k) => JSON.parse(localStorage.getItem(k)), KEPT);
  const since = (n) => drive.calls.slice(n);
  const fileOf = (id) => roots[id].studyFile().id;
  // the requests that list a root for its settings file, in a batch, and those that read a settings file
  const listings = (calls) => calls.filter((c) => c.batched && c.kind === "list");
  const reads = (calls, id) => calls.filter((c) => c.kind === "download" && c.id === fileOf(id));
  // each batch request's parts: the calls it carries, which the fake logs after it
  const parts = (calls) => calls.map((c, k) => (c.kind === "batch" ? calls.slice(k + 1).filter((p, j, rest) => rest.slice(0, j).every((q) => q.batched) && p.batched) : null)).filter(Boolean);
  const asksWho = (part) => part.kind === "details" && part.fields === "id";

  async function visit({ signedIn = true, keeps, study = "nor" } = {}) {
    const device = w.device();
    if (signedIn) device.signedInAs(ada); else device.welcomed("anonymous");
    if (keeps) device.keeps({ [KEPT]: JSON.stringify(keeps) });
    const n = drive.calls.length;
    const page = await device.opens(study, { until: "title" });
    await idle(page);
    return { page, calls: since(n) };
  }
  const settled = async (page, want) => {
    await page.waitForFunction((w) => JSON.stringify(Object.keys(JSON.parse(localStorage.getItem("nor-study-directory") || "{}")).sort()) === JSON.stringify(w), want);
    await idle(page);
  };

  // (a) a first visit, nothing kept: the page reads each study's root for its settings file, the root listings in the one batch
  // request that asks who may read them, and each file; the switcher shows what they say, and the device keeps it
  let first;
  {
    const { page, calls } = await visit();
    await settled(page, Object.keys(SAYS));
    first = await kept(page);
    const shown = await names(page);
    check(shown.nor?.[0] === "Alpha renamed" && shown.nor[1] === "Analyze" && shown.shelves?.[0] === "Beta renamed" && shown.vascular?.[0] === "Gamma renamed" && shown.vascular[1] === "Review",
      "a first visit shows each study as its settings file names it, in the switcher", shown);
    check(first.nor?.title === "Alpha renamed" && first.nor.stage === "Analyze" && first.nor.description === "What nor is."
      && first.shelves?.title === "Beta renamed" && first.shelves.stage === "Develop" && first.vascular?.stage === "Review",
      "and keeps their titles, stages and descriptions on the device", first);
    const together = parts(calls).filter((b) => b.some(asksWho) && b.some((c) => c.kind === "list"));
    check(together.length === 1 && together[0].filter((c) => c.kind === "list").length === 3 && together[0].filter(asksWho).length === 3,
      "the three roots are listed in the one batch request that also asks who may read them", parts(calls).map((b) => b.map((c) => c.kind)));
    check(["shelves", "vascular"].every((id) => reads(calls, id).length === 1), "and each settings file is read once", ["shelves", "vascular"].map((id) => reads(calls, id).length));
    check(first.shelves && !("description" in first.shelves) && first.shelves.description === undefined, "a settings file with no description keeps none, not an empty one", first.shelves);
    await page.context().close();
  }

  // (b) a fresh device seeded with that copy: no root is listed and no other study's file is read, and the switcher shows the
  // names the device kept, whatever Drive says now
  {
    const seeded = { ...first, shelves: { ...first.shelves, title: "Beta (kept)" } };
    const { page, calls } = await visit({ keeps: seeded });
    const shown = await names(page);
    check(!listings(calls).length && !reads(calls, "shelves").length && !reads(calls, "vascular").length,
      "with the copy kept, no root is listed and no other study's settings file is read", [listings(calls).length, reads(calls, "shelves").length, reads(calls, "vascular").length]);
    check(shown.shelves?.[0] === "Beta (kept)" && shown.vascular?.[0] === "Gamma renamed", "and the switcher shows what the device kept", shown);
    check((await kept(page)).shelves.title === "Beta (kept)", "which stays as it was", (await kept(page)).shelves);
    await page.context().close();
  }

  // (c) a study the list names that the copy lacks: every study is read again, each entry replacing the one kept
  {
    const { vascular, ...without } = first;
    const { page, calls } = await visit({ keeps: { ...without, shelves: { ...first.shelves, title: "Beta (kept)" } } });
    await settled(page, Object.keys(SAYS));
    const shown = await names(page), now = await kept(page);
    check(listings(calls).length === 3 && shown.vascular?.[0] === "Gamma renamed" && now.vascular?.title === "Gamma renamed",
      "a study the list names that the copy lacks is read, and kept", [listings(calls).length, shown.vascular, now.vascular]);
    check(shown.shelves?.[0] === "Beta renamed" && now.shelves.title === "Beta renamed", "and the entries the copy had are replaced by what the files say now", [shown.shelves, now.shelves]);
    await page.context().close();
  }

  // (d) the study on show's own settings file differs from the copy: every study is read again and the switcher shows the new values
  {
    const { page, calls } = await visit({ keeps: { ...first, nor: { ...first.nor, title: "Alpha (kept)", stage: "Setup" }, vascular: { ...first.vascular, title: "Gamma (kept)" } } });
    await settled(page, Object.keys(SAYS));
    const shown = await names(page), now = await kept(page);
    check(listings(calls).length === 3, "a study on show whose settings file differs from the copy has every study read again", listings(calls).length);
    check(shown.nor?.[0] === "Alpha renamed" && shown.nor[1] === "Analyze" && now.nor.title === "Alpha renamed" && shown.vascular?.[0] === "Gamma renamed",
      "and the switcher shows the new values, which the device keeps", [shown, now.nor]);
    await page.context().close();
  }

  // (e) a settings file that cannot be read keeps the older value, never a blank one; a study never read is the list's
  {
    const was = roots.vascular.studyFile().bytes, wasBeta = roots.shelves.studyFile().bytes;
    roots.vascular.studyFile().bytes = Buffer.from("not json at all");
    roots.shelves.studyFile().bytes = Buffer.from("not json at all");
    const { shelves, ...rest } = first;
    const { page, calls } = await expecting(/not read/, () => visit({ keeps: { ...rest, nor: { ...first.nor, title: "Alpha (kept)" }, vascular: { ...first.vascular, title: "Gamma (kept)" } } }));
    await settled(page, Object.keys(SAYS));
    const shown = await names(page), now = await kept(page);
    check(listings(calls).length === 3 && shown.nor?.[0] === "Alpha renamed", "a refresh was made, and read the file that can be read", [listings(calls).length, shown.nor]);
    check(shown.vascular?.[0] === "Gamma (kept)" && now.vascular.title === "Gamma (kept)", "a file that cannot be read keeps what the copy said, not a blank", [shown.vascular, now.vascular]);
    check(shown.shelves?.[0] === "shelves" && shown.shelves[0] !== "" && !now.shelves?.title, "a study never read is listed as the list names it, and keeps no value for it", [shown.shelves, now.shelves]);
    roots.vascular.studyFile().bytes = was; roots.shelves.studyFile().bytes = wasBeta;
    await page.context().close();
  }

  // (h) a settings file that states no name, as one is until its owner names the study: the page shows the study.json's in its
  // place, and that is no difference from the copy, so a visit with the copy kept reads no root
  {
    const was = roots.shelves.studyFile().bytes;
    roots.shelves.studyFile().bytes = Buffer.from(JSON.stringify({ format: "rauntruth-study/3", stage: "Develop" }));
    const once = await visit({ study: "shelves" });
    await settled(once.page, Object.keys(SAYS));
    const copy = await kept(once.page);
    await once.page.context().close();
    check(copy.shelves && !("title" in copy.shelves) && copy.shelves.stage === "Develop", "a settings file stating no name keeps none", copy.shelves);
    const { page, calls } = await visit({ study: "shelves", keeps: copy });
    check(!listings(calls).length && !reads(calls, "nor").length, "and a visit to that study with the copy kept reads no root: the study.json's name standing in is no difference",
      [listings(calls).length, reads(calls, "nor").length]);
    check(JSON.stringify(await kept(page)) === JSON.stringify(copy), "and the copy stays as it was", await kept(page));
    roots.shelves.studyFile().bytes = was;
    await page.context().close();
  }

  // (i) while the store's wait after a throttle lasts, the settings files are not read, and who may open each study still is: the
  // switcher lists the account's studies and the study opens
  {
    const device = w.device().signedInAs(ada).keeps({ "nor-drive-throttled-until": JSON.stringify(Date.now() + 10 * 60000) });
    const n = drive.calls.length;
    const page = await device.opens("nor", { until: "title" }).catch((e) => { check(false, "a study opens while the store's wait lasts, nothing kept", String(e?.message ?? e).split("\n")[0]); return null; });
    if (page) {
      await idle(page);
      const shown = await orMissed(page.waitForFunction(() => document.querySelectorAll("#study-list a").length === 3, null, { timeout: STEP }));
      check(shown, "while the store's wait lasts, the switcher still lists the studies the account may open", await names(page));
      check(!listings(since(n)).length && !(await kept(page)), "and reads no settings file for the list", [listings(since(n)).length, await kept(page)]);
    }
    await device.context().then((c) => c.close());
  }

  // (j) the names landing while the switcher is open and a search typed: the rows drawn again are the ones the search finds
  {
    const files = held();
    drive.hold = (call) => (call.kind === "download" && ["nor", "vascular"].some((id) => fileOf(id) === call.id) ? files.hold() : null);
    const page = await w.device().signedInAs(ada).opens("shelves", { until: "title" });
    await files.asked;
    await page.waitForFunction(() => document.querySelectorAll("#study-list a").length === 3);
    await unsettled(page).click("#study-menu summary");
    await page.waitForFunction(() => document.activeElement?.id === "study-search");
    await unsettled(page).fill("#study-search", "gamma");
    const found = () => page.evaluate(() => [...document.querySelectorAll("#study-list a")].filter((a) => !a.hidden).map((a) => a.dataset.id));
    check((await found()).length === 0, "before the names land, a search for a name no row has yet finds none", await found());
    files.release(); drive.hold = () => null;
    await settled(page, Object.keys(SAYS));
    check(JSON.stringify(await found()) === JSON.stringify(["vascular"]) && await page.isHidden("#study-none"), "once they land, the open switcher shows the rows the typed search finds, and no others", await found());
    check(await page.evaluate(() => document.querySelector("#study-list a.active")?.dataset.id) === "vascular", "and marks the first of them", await page.evaluate(() => document.querySelector("#study-list a.active")?.dataset.id ?? null));
    await page.context().close();
  }

  // (f) signed out: the roots shared by link are read by the site's key, the study files Public listed to everyone, and the device keeps them
  {
    for (const id of ["nor", "shelves"]) roots[id].public().saysStudy({ stage: "Public" });
    const { page, calls } = await visit({ signedIn: false, study: "shelves" });
    await settled(page, Object.keys(SAYS));
    const shown = await names(page), now = await kept(page);
    check(shown.nor?.[0] === "Alpha renamed" && shown.shelves?.[0] === "Beta renamed" && !shown.vascular, "signed out, the switcher lists the studies Public, named by their settings files", shown);
    check(listings(calls).length === 3 && calls.filter((c) => c.batched || c.kind === "download").every((c) => c.key && !c.token),
      "which were read with the site's key and no token", calls.filter((c) => c.token).length);
    check(now?.nor?.title === "Alpha renamed", "and kept on the device for the visitor who never signs in", now);
    await page.context().close();
    const again = await visit({ signedIn: false, study: "shelves", keeps: now });
    check(!listings(again.calls).length && (await names(again.page)).nor?.[0] === "Alpha renamed",
      "a signed-out visit with that copy kept reads no root and shows the names at once", listings(again.calls).length);
    await again.page.context().close();
  }

  // (g) what was read signed in is not shown or kept once signed out: it may name a study its reader alone may see
  {
    const { page } = await visit({ signedIn: false, study: "shelves", keeps: first });
    await settled(page, Object.keys(SAYS));
    const text = JSON.stringify(await kept(page));
    check(!/Gamma renamed/.test(text), "a copy read signed in is dropped for a visitor signed out", text);
    await page.context().close();
  }

  // (h) signing in after a signed-out visit: what was read signed out is not what the account may see, so the first signed-in
  // visit reads every root again; the visit after that, with the copy it kept, reads none, a root the account cannot read included
  {
    const { page } = await visit({ signedIn: false, study: "shelves" });
    await settled(page, Object.keys(SAYS));
    const out = await kept(page);
    await page.context().close();
    check(out.vascular && !out.vascular.signedIn && !out.vascular.title, "signed out, a study whose root is not shared keeps no name", out.vascular);
    const signed = await visit({ keeps: out });
    await settled(signed.page, Object.keys(SAYS));
    const shown = await names(signed.page), now = await kept(signed.page);
    check(listings(signed.calls).length === 3 && shown.vascular?.[0] === "Gamma renamed" && now.vascular?.signedIn,
      "the first visit signed in after it reads every root, and names the study the account may read", [listings(signed.calls).length, shown.vascular, now.vascular]);
    await signed.page.context().close();
    const barred = await visit({ keeps: { ...now, shelves: { title: "Beta (signed out)", signedIn: false } } });
    await settled(barred.page, Object.keys(SAYS));
    const after = await kept(barred.page);
    await barred.page.context().close();
    const again = await visit({ keeps: after });
    check(!listings(again.calls).length, "and a visit with what that read kept reads no root", listings(again.calls).length);
    await again.page.context().close();
  }
} finally {
  await browser.close();
  server.close();
}
