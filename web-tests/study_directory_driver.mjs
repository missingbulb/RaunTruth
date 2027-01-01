// Drives req/shell/study/directory in headless Chromium against the Drive fake: the switcher shows the studies of this computer's
// list (req/shell/study/own-list) as the release's studies.json names them, overlaid with a copy this device keeps of what each study's own settings file said
// when the device last read it; the page reads those files, and only then, where the device has no copy of a listed study or when
// something no longer matches. Exits 1 on a failed check.
//   node web-tests/study_directory_driver.mjs
import { testWorld, check, expecting, idle, orMissed, unsettled, held, look } from "./world.mjs";
import { STEP } from "./deadlines.mjs";
import { covering } from "./instruments/store_cells.mjs";

const KEPT = "rauntruth-study-directory";
const w = await testWorld();
try {
  w.site.withGoogle();
  const ada = w.user("ada@acme.example").named("Ada");

  // three studies: what the release's studies.json says of each is its study.json's alone (the id for a title, Setup for a
  // stage); what each one's settings file says is the owner's
  // two of the repo's own studies besides TestStudy, whose pages are there to open, and a made-up one, never opened
  const [A, B] = w.studiesOnDrive().filter((id) => id !== "teststudy"), C = "acme";
  const SAYS = {
    [A]: { title: "Alpha renamed", stage: "Analyze", description: "What it is." },
    [B]: { title: "Beta renamed", stage: "Develop" },
    [C]: { title: "Gamma renamed", stage: "Review" },
  };
  const roots = {};
  for (const id of Object.keys(SAYS)) roots[id] = w.folder(`Root ${id}`).readableBy(ada).saysStudy(SAYS[id]);
  const link = (id) => `https://drive.google.com/drive/folders/${roots[id].id}`;
  for (const id of Object.keys(SAYS)) {
    w.studies.edit(id, () => ({ id, title: `${id} (study.json)`, stage: "Setup", root: link(id), files: { from: ["store"], accept: ".png" }, python: { entry: "none", packages: [], wheels: [] } }));
  }
  const LIST = Object.keys(SAYS).map((id) => ({ id, title: id, stage: "Setup", root: link(id) }));
  w.studies.editList(() => LIST);

  const names = (page) => look(page, () => Object.fromEntries([...document.querySelectorAll("#study-list a")].map((a) => [a.dataset.id, [a.querySelector(".name").textContent, a.querySelector(".stage-tag").dataset.stage]])));
  const kept = (page) => look(page, (k) => JSON.parse(localStorage.getItem(k)), KEPT);
  const since = (n) => w.driveCalls().slice(n);
  const fileOf = (id) => roots[id].studyFile().id;
  // the requests that list a root for its settings file, in a batch, and those that read a settings file
  const listings = (calls) => calls.filter((c) => c.batched && c.kind === "list");
  const reads = (calls, id) => calls.filter((c) => c.kind === "download" && c.id === fileOf(id));
  // each batch request's parts: the calls it carries, which the fake logs after it
  const parts = (calls) => calls.map((c, k) => (c.kind === "batch" ? calls.slice(k + 1).filter((p, j, rest) => rest.slice(0, j).every((q) => q.batched) && p.batched) : null)).filter(Boolean);
  const asksWho = (part) => part.kind === "details" && part.fields === "id";

  async function visit({ signedIn = true, keeps, study = A, lists = Object.keys(SAYS) } = {}) {
    const device = w.device().listsStudies(...lists);
    if (signedIn) device.signedInAs(ada);
    if (keeps) device.keeps({ [KEPT]: JSON.stringify(keeps) });
    const n = w.driveCalls().length;
    const page = await device.opens(study, { until: "title" });
    await idle(page);
    return { page, calls: since(n), device };
  }
  const settled = async (page, want) => {
    await page.waitForFunction((w) => JSON.stringify(Object.keys(JSON.parse(localStorage.getItem("rauntruth-study-directory") || "{}")).sort()) === JSON.stringify(w), want);
    await idle(page);
  };

  // (0) a first visit with nothing listed: the one settings file read is the opened study's, which the page reads itself, and the
  // device keeps what it says; with that copy, a later visit to it reads no root for the list
  {
    const { page, calls, device } = await visit({ lists: [] });
    await settled(page, [A]);
    const copy = await kept(page);
    check(!listings(calls).length && reads(calls, A).length === 1 && !reads(calls, B).length && !reads(calls, C).length,
      "with nothing listed, a study opened for the first time has its own settings file read, once, and no other", [listings(calls).length, [A, B, C].map((id) => reads(calls, id).length)]);
    check(copy[A]?.title === "Alpha renamed" && copy[A].signedIn && JSON.stringify(Object.keys(await names(page))) === JSON.stringify([A]),
      "and the switcher lists that study alone, what its file says kept on the device", [copy, await names(page)]);
    await device.close();
  }

  // (a) a device whose list came from elsewhere, nothing kept: the page reads each study's root for its settings file, the root listings in the one batch
  // request that asks who may read them, and each file; the switcher shows what they say, and the device keeps it
  let first;
  {
    const { page, calls, device } = await visit();
    await settled(page, Object.keys(SAYS).sort());
    first = await kept(page);
    const shown = await names(page);
    check(shown[A]?.[0] === "Alpha renamed" && shown[A][1] === "Analyze" && shown[B]?.[0] === "Beta renamed" && shown[C]?.[0] === "Gamma renamed" && shown[C][1] === "Review",
      "a first visit with a list shows each study on it as its settings file names it, in the switcher", shown);
    check(first[A]?.title === "Alpha renamed" && first[A].stage === "Analyze" && first[A].description === "What it is."
      && first[B]?.title === "Beta renamed" && first[B].stage === "Develop" && first[C]?.stage === "Review",
      "and keeps their titles, stages and descriptions on the device", first);
    const together = parts(calls).filter((b) => b.some(asksWho) && b.some((c) => c.kind === "list"));
    check(together.length === 1 && together[0].filter((c) => c.kind === "list").length === 3 && together[0].filter(asksWho).length === 3,
      "the three roots are listed in the one batch request that also asks who may read them", parts(calls).map((b) => b.map((c) => c.kind)));
    check([B, C].every((id) => reads(calls, id).length === 1), "and each settings file is read once", [B, C].map((id) => reads(calls, id).length));
    check(first[B] && !("description" in first[B]) && first[B].description === undefined, "a settings file with no description keeps none, not an empty one", first[B]);
    await device.close();
  }

  // (b) a fresh device seeded with that copy: no root is listed and no other study's file is read, and the switcher shows the
  // names the device kept, whatever Drive says now
  {
    const seeded = { ...first, [B]: { ...first[B], title: "Beta (kept)" } };
    const { page, calls, device } = await visit({ keeps: seeded });
    const shown = await names(page);
    check(!listings(calls).length && !reads(calls, B).length && !reads(calls, C).length,
      "with the copy kept, no root is listed and no other study's settings file is read", [listings(calls).length, reads(calls, B).length, reads(calls, C).length]);
    check(shown[B]?.[0] === "Beta (kept)" && shown[C]?.[0] === "Gamma renamed", "and the switcher shows what the device kept", shown);
    check((await kept(page))[B].title === "Beta (kept)", "which stays as it was", (await kept(page))[B]);
    await device.close();
  }

  // (c) a study the list names that the copy lacks: every study is read again, each entry replacing the one kept
  {
    const { [C]: _c, ...without } = first;
    const { page, calls, device } = await visit({ keeps: { ...without, [B]: { ...first[B], title: "Beta (kept)" } } });
    await settled(page, Object.keys(SAYS).sort());
    const shown = await names(page), now = await kept(page);
    check(listings(calls).length === 3 && shown[C]?.[0] === "Gamma renamed" && now[C]?.title === "Gamma renamed",
      "a study the list names that the copy lacks is read, and kept", [listings(calls).length, shown[C], now[C]]);
    check(shown[B]?.[0] === "Beta renamed" && now[B].title === "Beta renamed", "and the entries the copy had are replaced by what the files say now", [shown[B], now[B]]);
    await device.close();
  }

  // (d) the study on show's own settings file differs from the copy: every study is read again and the switcher shows the new values
  {
    const { page, calls, device } = await visit({ keeps: { ...first, [A]: { ...first[A], title: "Alpha (kept)", stage: "Setup" }, [C]: { ...first[C], title: "Gamma (kept)" } } });
    await settled(page, Object.keys(SAYS).sort());
    const shown = await names(page), now = await kept(page);
    check(listings(calls).length === 3, "a study on show whose settings file differs from the copy has every study read again", listings(calls).length);
    check(shown[A]?.[0] === "Alpha renamed" && shown[A][1] === "Analyze" && now[A].title === "Alpha renamed" && shown[C]?.[0] === "Gamma renamed",
      "and the switcher shows the new values, which the device keeps", [shown, now[A]]);
    await device.close();
  }

  // (e) a settings file that cannot be read keeps the older value, never a blank one; a study never read is the list's
  {
    const was = roots[C].studyFile().bytes, wasBeta = roots[B].studyFile().bytes;
    w.rewriteFile(roots[C].studyFile(), "not json at all");
    w.rewriteFile(roots[B].studyFile(), "not json at all");
    const { [B]: _b, ...rest } = first;
    const { page, calls, device } = await expecting(/not read/, () => visit({ keeps: { ...rest, [A]: { ...first[A], title: "Alpha (kept)" }, [C]: { ...first[C], title: "Gamma (kept)" } } }));
    await settled(page, Object.keys(SAYS).sort());
    const shown = await names(page), now = await kept(page);
    check(listings(calls).length === 3 && shown[A]?.[0] === "Alpha renamed", "a refresh was made, and read the file that can be read", [listings(calls).length, shown[A]]);
    check(shown[C]?.[0] === "Gamma (kept)" && now[C].title === "Gamma (kept)", "a file that cannot be read keeps what the copy said, not a blank", [shown[C], now[C]]);
    check(shown[B]?.[0] === B && shown[B][0] !== "" && !now[B]?.title, "a study never read is listed as the list names it, and keeps no value for it", [shown[B], now[B]]);
    w.rewriteFile(roots[C].studyFile(), was); w.rewriteFile(roots[B].studyFile(), wasBeta);
    await device.close();
  }

  // (h) a settings file that states no name, as one is until its owner names the study: the page shows the study.json's in its
  // place, and that is no difference from the copy, so a visit with the copy kept reads no root
  {
    const was = roots[B].studyFile().bytes;
    w.rewriteFile(roots[B].studyFile(), JSON.stringify({ format: "rauntruth-study/3", stage: "Develop" }));
    const once = await visit({ study: B });
    await settled(once.page, Object.keys(SAYS).sort());
    const copy = await kept(once.page);
    await once.device.close();
    check(copy[B] && !("title" in copy[B]) && copy[B].stage === "Develop", "a settings file stating no name keeps none", copy[B]);
    const { page, calls, device } = await visit({ study: B, keeps: copy });
    check(!listings(calls).length && !reads(calls, A).length, "and a visit to that study with the copy kept reads no root: the study.json's name standing in is no difference",
      [listings(calls).length, reads(calls, A).length]);
    check(JSON.stringify(await kept(page)) === JSON.stringify(copy), "and the copy stays as it was", await kept(page));
    w.rewriteFile(roots[B].studyFile(), was);
    await device.close();
  }

  // (i) while the store's wait after a throttle lasts, the settings files are not read, and who may open each study still is: the
  // switcher lists the account's studies and the study opens
  {
    const device = w.device().listsStudies(...Object.keys(SAYS)).signedInAs(ada).keeps({ "rauntruth-drive-throttled-until": JSON.stringify(new Date().getTime() + 10 * 60000) });
    const n = w.driveCalls().length;
    const page = await device.opens(A, { until: "title" }).catch((e) => { check(false, "a study opens while the store's wait lasts, nothing kept", String(e?.message ?? e).split("\n")[0]); return null; });
    if (page) {
      await idle(page);
      const shown = await orMissed(page.waitForFunction(() => document.querySelectorAll("#study-list a").length === 3, null, { timeout: STEP }));
      check(shown, "while the store's wait lasts, the switcher still offers the studies the account may open", await names(page));
      check(!listings(since(n)).length && ![B, C].some((id) => reads(since(n), id).length), "and reads no settings file for the list", [listings(since(n)).length, await kept(page)]);
    }
    await device.close();
  }

  // (j) the names landing while the switcher is open and a search typed: the rows drawn again are the ones the search finds
  {
    const files = held();
    w.driveHolds((call) => (call.kind === "download" && [A, C].some((id) => fileOf(id) === call.id) ? files.hold() : null));
    const device = w.device().listsStudies(...Object.keys(SAYS)).signedInAs(ada), page = await device.opens(B, { until: "title" });
    await files.asked;
    await page.waitForFunction(() => document.querySelectorAll("#study-list a").length === 3);
    await unsettled(page).click("#study-menu summary");
    await page.waitForFunction(() => document.activeElement?.id === "study-search");
    await unsettled(page).fill("#study-search", "gamma");
    const found = () => look(page, () => [...document.querySelectorAll("#study-list a")].filter((a) => !a.hidden).map((a) => a.dataset.id));
    check((await found()).length === 0, "before the names land, a search for a name no row has yet finds none", await found());
    files.release(); w.driveHolds(null);
    await settled(page, Object.keys(SAYS).sort());
    check(JSON.stringify(await found()) === JSON.stringify([C]) && await page.isHidden("#study-none"), "once they land, the open switcher shows the rows the typed search finds, and no others", await found());
    check(await look(page, () => document.querySelector("#study-list a.active")?.dataset.id) === C, "and marks the first of them", await look(page, () => document.querySelector("#study-list a.active")?.dataset.id ?? null));
    await device.close();
  }

  // (f) signed out: the listed studies' roots are read by the site's key, and the device keeps what they say; one it may not read keeps
  // the list's name
  let out;
  {
    for (const id of [A, B]) roots[id].public().saysStudy({ stage: "Public" });
    const { page, calls, device } = await visit({ signedIn: false, study: B });
    await settled(page, Object.keys(SAYS).sort());
    const shown = await names(page), now = await kept(page);
    check(shown[A]?.[0] === "Alpha renamed" && shown[B]?.[0] === "Beta renamed" && shown[C]?.[0] === C, "signed out, the switcher shows the listed studies by their settings files, and one whose root is not shared by the list's name", shown);
    check(listings(calls).length === 3 && calls.filter((c) => c.batched || c.kind === "download").every((c) => c.key && !c.token),
      "which were read with the site's key and no token", calls.filter((c) => c.token).length);
    check(now?.[A]?.title === "Alpha renamed", "and kept on the device for the visitor who never signs in", now);
    await device.close();
    out = now;
    const again = await visit({ signedIn: false, study: B, keeps: now });
    check(!listings(again.calls).length && (await names(again.page))[A]?.[0] === "Alpha renamed",
      "a signed-out visit with that copy kept reads no root and shows the names at once", listings(again.calls).length);
    await again.device.close();
  }

  // (g) what was read signed in is not shown or kept once signed out: it may name a study its reader alone may see
  {
    const { page, device } = await visit({ signedIn: false, study: B, keeps: first });
    await settled(page, Object.keys(SAYS).sort());
    const text = JSON.stringify(await kept(page));
    check(!/Gamma renamed/.test(text), "a copy read signed in is dropped for a visitor signed out", text);
    await device.close();
  }

  // (h) signing in after a signed-out visit: what was read signed out is not what the account may see, so the first signed-in
  // visit reads every root again; the visit after that, with the copy it kept, reads none, a root the account cannot read included.
  // The signed-out visit is (f)'s first, a fresh device in the same world
  {
    check(out[C] && !out[C].signedIn && !out[C].title, "signed out, a study whose root is not shared keeps no name", out[C]);
    const signed = await visit({ keeps: out });
    await settled(signed.page, Object.keys(SAYS).sort());
    const shown = await names(signed.page), now = await kept(signed.page);
    check(listings(signed.calls).length === 3 && shown[C]?.[0] === "Gamma renamed" && now[C]?.signedIn,
      "the first visit signed in after it reads every root, and names the study the account may read", [listings(signed.calls).length, shown[C], now[C]]);
    await signed.device.close();
    const barred = await visit({ keeps: { ...now, [B]: { title: "Beta (signed out)", signedIn: false } } });
    await settled(barred.page, Object.keys(SAYS).sort());
    const after = await kept(barred.page);
    await barred.device.close();
    const again = await visit({ keeps: after });
    check(!listings(again.calls).length, "and a visit with what that read kept reads no root", listings(again.calls).length);
    await again.device.close();
  }

  // (k) Drive changed between the roots' listing and the settings files' reads, a cell of the store matrix each
  // (req/checks/store-matrix): what a file that cannot be read said is not shown, and the list's name stands in
  {
    // a fresh device's page, its roots' listing held until the change; then a study's settings file as its own read meets it
    const listingHeld = async (change) => {
      const batch = held();
      w.driveHolds((c) => (c.kind === "batch" ? batch.hold() : null));
      const device = w.device().listsStudies(...Object.keys(SAYS)).signedInAs(ada), page = await device.opens(A, { until: "none" });
      await batch.asked;
      w.driveHolds(null);
      return { page, device, read: async () => {
        const answered = w.nextDriveCall((c) => c.kind === "batch");
        batch.release();
        await answered;
        change();
        await settled(page, Object.keys(SAYS).sort());
      } };
    };
    const deleted = await listingHeld(() => w.removeFile(roots[C].studyFile())), { read } = deleted;
    await covering(deleted.page, "directory.settings", "id", "deleted", async () => {
      await expecting(/404/, () => read());
      const shown = await names(deleted.page), now = await kept(deleted.page);
      check(shown[C]?.[0] === C && !now[C].title && shown[B]?.[0] === "Beta renamed",
        "a settings file deleted once its root is listed shows the study as the list names it, keeping no name for it", [shown[C], now[C]]);
    });
    await deleted.device.close();
    // Google throttling the site's downloads from before a first visit: the settings files go unread, the list's names standing
    w.driveThrottles();
    await expecting(/throttl|ERR_FAILED|Cross-Origin Request Blocked/, async () => {
      const throttled = await listingHeld(() => {}), { read: readThrottled } = throttled;
      await covering(throttled.page, "directory.settings", "id", "throttled", async () => {
        await readThrottled();
        const shown = await names(throttled.page);
        check(shown[B]?.[0] === B && !(await kept(throttled.page))[B]?.title, "settings files Google throttles show their studies as the list names them", shown);
      });
      await throttled.device.close();
    });
    w.driveThrottles(false);
  }

  // (l) the network gone while a page waits for the list of studies: who may open each study, the roots' listings and whether
  // a study is open to a visitor are asked of no one, and the study opens all the same (req/checks/store-matrix)
  {
    // a device's page on study A, its list of studies held; then the network gone under it, and the list let go
    const listHeld = async (device) => {
      const list = held();
      w.studies.holdsList(() => list.hold());
      // the study's root and its settings file are read while the list is on its way, answered before the network goes
      const early = Promise.all([w.nextDriveCall((c) => c.kind === "list" && c.parent === roots[A].id), w.nextDriveCall((c) => c.kind === "download" && c.id === fileOf(A))]);
      const page = await device.opens(A, { until: "sent" });
      await list.asked;
      await early;
      w.studies.holdsList(() => null);
      return { page, cut: async () => {
        await device.goesOffline(page, { cutting: true });
        list.release();
        await page.waitForFunction(() => document.querySelector("#title")?.textContent);
        await idle(page);
      } };
    };
    // what the page says of what the network's going stopped: its study's files, Drive's reads, the settings' sync, until
    // the page closes, as a picture it draws last is asked for once its work has ended
    const OFFLINE_LOAD = /DISCONNECTED|not read|not asked|Google Drive/;
    const opened = async (page, what) => check(await look(page, (id) => !!document.querySelector("#title")?.textContent && location.pathname.endsWith(`/${id}`)
      && !document.querySelector("#notice:not([hidden])"), A), what, page.url());
    const kin = w.device().listsStudies(...Object.keys(SAYS)).signedInAs(ada).keepsStudyDirectory(), members = await listHeld(kin);
    await expecting(OFFLINE_LOAD, () => covering(members.page, "members.readable", "listing", "offline", async () => {
      await members.cut();
      await opened(members.page, "who may open which study unasked offline, the study opens");
    }).then(() => kin.close()));
    const first = w.device().listsStudies(...Object.keys(SAYS)).signedInAs(ada), listing = await listHeld(first);
    await expecting(OFFLINE_LOAD, () => covering(listing.page, "menu.directory", "listing", "offline", async () => {
      await listing.cut();
      await opened(listing.page, "the roots' listing unasked offline, the study opens");
    }).then(() => first.close()));
    const visitor = w.device(), open = await listHeld(visitor);
    await expecting(OFFLINE_LOAD, () => covering(open.page, "menu.open", "verdict", "offline", async () => {
      await open.cut();
      await opened(open.page, "whether a study is open to a visitor unasked offline, the study opens");
    }).then(() => visitor.close()));
  }
} finally {
  await w.end();
}
