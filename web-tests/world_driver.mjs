// How it works: the test of the world itself, so it reaches past it on purpose: each intent is set up and then read
// back both from the page (a key, a cache entry, a database record, Drive's permissions fetched as the site's key does)
// and from the fakes' own records (Google's tokens, Drive's files and writers), the two compared. Plain tests trust what
// this one proves, so it cannot read only through the intents it is testing.
// The world a test sets up (world.mjs), as the page meets it: a device keeps the keys it was given, and opens on them;
// a user signed in on it is who the page names, its token may do only the scopes it was signed in with, what the page learned for them is kept with it, and the
// settings another device of theirs left on Drive are the ones it takes; a device with no one signed in is the
// device's own; a kept device holds the cache entries it was given, and a device the database records it was given; a public folder holds the image it was given, a file given at Drive's top is in no folder, and a folder the site made is the site's, one named by its id holding what a test puts in it; a folder's sharing said afresh is the one Drive lists; a device visits an address as given; a deploy
// with no Google client offers no sign-in; the studies a device or a user's settings file lists are, to the letter, what the page's
// own list and the plain keys say of them (req/shell/study/own-list).
//   node web-tests/world_driver.mjs
import { pw, launch, check, expecting } from "./harness.mjs";
import { serveSite } from "./site_server.mjs";
import { idle, keptOn, world } from "./world.mjs";
import { image } from "./images.mjs";
import { pressDrive } from "./drive_open.mjs";
import { STUDIES } from "../web/base/follows.js";
import { added } from "../web/shell/study_list.js";
import { keyOf, rootOf } from "../web/shell/study_key.js";

// the stores' modules look for the site's settings there as they load
globalThis.window = globalThis;
const { systems } = await import("../web/storage/systems.js");

const { origin, server } = await serveSite({ "/web/worker.js": "" });
const browser = await launch(pw), w = world(browser, origin);
try {
  w.site.withGoogle();
  // two studies the site ships, whichever they are
  const [ONE, TWO] = w.drive.studies.filter((id) => id !== "teststudy");

  const kept = w.device().keeps({ "rauntruth-motion": "false" });
  const motion = await (await kept.opens("teststudy", { until: "title" })).evaluate(() => document.documentElement.dataset.motion);
  check(motion === "off", "a device opens on the keys it keeps", motion);
  await kept.close();

  // second-visit-in-test: a second tab of the same device is the case
  const twoTabs = w.device().keeps({ "rauntruth-motion": "false" });
  await (await twoTabs.opens("teststudy", { until: "title" })).evaluate(() => localStorage.setItem("rauntruth-motion", "true"));
  const second = await (await twoTabs.opens("teststudy", { until: "title" })).evaluate(() => localStorage.getItem("rauntruth-motion"));
  check(second === "true", "a second tab of the device finds what the page kept, not the keys it was given again", second);
  await twoTabs.close();

  const ada = w.user("ada@acme.example").named("Ada Lovelace").savedSettings({ "rauntruth-theme": "dark" });
  const hers = w.device().signedInAs(ada);
  const page = await hers.opens("teststudy", { until: "title" });
  check(await page.textContent("#who-name") === "Ada Lovelace", "a user signed in on a device is who the page names", await page.textContent("#who-name"));
  await page.waitForFunction(() => document.documentElement.dataset.theme === "dark");
  check(true, "and the settings another device of theirs left on Drive are the ones it takes");
  await hers.close();

  // the token the device was signed in with, the first Google knew of after the ones before it
  const known = new Set(w.google.tokens.keys()), narrow = w.device().signedInAs(ada, { scopes: "openid email" });
  await narrow.opens("teststudy", { until: "title" });
  const held = [...w.google.tokens].find(([t]) => !known.has(t))?.[1].scopes;
  check(held === "openid email", "a device signed in with fewer scopes keeps a token that may do only those", held);
  await narrow.close();

  // what the page learned of the studies she may open, kept with her run-out sign-in
  const knowing = w.device().signedInAs(ada, { tokenLeft: -1, learned: { members: ["teststudy"] } });
  const learned = await (await knowing.opens("teststudy", { until: "title" })).evaluate(() => JSON.parse(localStorage.getItem("rauntruth-google-sign-in"))?.learned);
  check(learned?.members?.join() === "teststudy", "a device signed in with what the page learned for her keeps it with the sign-in", learned);
  await knowing.close();

  // the studies on someone's list, by their ids, or by their root folders on any system: another lab's, or a shipped study's own, which
  // is the study by its id
  {
    const lab = w.folder("Lab"), box = w.dropbox.folder("Lab"), one = w.oneDrive.folder("Lab");
    // a shipped study moved to Dropbox, whose folder is then its root
    const moved = w.dropbox.study(TWO);
    const linkKey = (link) => { const at = rootOf(link, systems); return keyOf(at.system, at.id); };
    const keys = ["teststudy", `drive:${lab.id}`, linkKey(w.dropbox.linkOf(box)), linkKey(w.oneDrive.linkOf(one)), ONE, TWO];
    const given = ["teststudy", lab, box, one, w.studyFolder(ONE), moved];
    // the list as the page makes it of the same studies, each added at the moment a list says it was
    const madeOf = (text, of) => of.reduce((list, key) => added(list, key, JSON.parse(text ?? "{}")[key]?.at ?? 0), undefined);
    const since = Date.now();
    const lister = w.device().listsStudies(...given.slice(0, 2)).listsStudies(...given.slice(2));
    // read on the Image Viewer, which joins no list
    const list = (await keptOn(await lister.opens("viewer", { until: "title" }))).local[STUDIES];
    await lister.close();
    const ats = Object.values(JSON.parse(list ?? "{}")).map((e) => e.at);
    check(list === madeOf(list, keys) && ats.length === 6 && ats.every((at) => at >= since && at <= Date.now()), "a device lists the studies it was given, as the page's own list adds them, now", [list, keys]);
    const plain = w.device().keeps({ [STUDIES]: madeOf(list, keys) });
    const same = (await keptOn(await plain.opens("viewer", { until: "title" }))).local[STUDIES];
    await plain.close();
    check(same === list, "and holds what one given the same list as a plain key holds", [same, list]);
    const none = w.device().listsStudies(), bareKeys = (await keptOn(await none.opens("viewer", { until: "title" }))).local;
    await none.close();
    check(!(STUDIES in bareKeys), "a device that lists none keeps no list", bareKeys);

    const eve = w.user("eve@acme.example").named("Eve").savedSettings({ "rauntruth-motion": "false" }).listsStudies(ONE, lab);
    const hers = eve.settingsSaved(), says = { "rauntruth-motion": "false", [STUDIES]: madeOf(hers[STUDIES], [ONE, `drive:${lab.id}`]) };
    const bo = w.user("bo@acme.example").savedSettings(says);
    check(JSON.stringify(eve.settingsSaved()) === JSON.stringify(bo.settingsSaved()), "a user's settings file lists the studies given beside what it said, as one saved with the same list does", [hers, says]);
    const first = w.device().signedInAs(eve), on = await first.opens("viewer", { until: "title" });
    await on.waitForFunction((k) => localStorage.getItem(k), STUDIES);
    const taken = (await keptOn(on)).local[STUDIES];
    check(taken === hers[STUDIES], "and a device she signs in on takes that list", [taken, hers]);
    // the page's own save says whose settings the file holds, and a page then reads the list from there
    await on.click("#theme");
    await idle(on);
    await first.close();
    check(!!eve.settingsSaved()["rauntruth-settings"], "the page saved her settings file itself", eve.settingsSaved());
    eve.listsStudies(TWO);
    const next = w.device().signedInAs(eve), onNext = await next.opens("viewer", { until: "title" });
    await onNext.waitForFunction((k) => localStorage.getItem(k), STUDIES);
    const both = (await keptOn(onNext)).local[STUDIES];
    check(both === madeOf(both, [ONE, `drive:${lab.id}`, TWO]), "a study another device lists in a file the page saved reaches her next device with those there", both);
    await next.close();
    // what the intents leave is what a person's own opening of those studies leaves, but for when: signed out on the computer, and signed
    // in in the account's settings file too
    const timed = (text, at = 0) => JSON.stringify(Object.fromEntries(Object.entries(JSON.parse(text ?? "{}")).map(([key, e]) => [key, { ...e, at }])));
    const openedBoth = async (device) => {
      await idle(await device.opens("teststudy", { until: "title" }));
      // second-visit-in-test: a second study opened on the same device is the case
      const page = await device.opens(ONE, { until: "title" });
      await idle(page);
      return (await keptOn(page)).local[STUDIES];
    };
    const listedOn = async (device) => (await keptOn(await device.opens("viewer", { until: "title" }))).local[STUDIES];
    const person = w.device(), given2 = w.device().listsStudies("teststudy", ONE);
    const byHand = await openedBoth(person), byWorld = await listedOn(given2);
    await person.close(); await given2.close();
    check(byHand && timed(byHand) === timed(byWorld), "signed out, a device that lists two studies keeps what one that opened them keeps", [byHand, byWorld]);
    for (const study of ["teststudy", ONE]) w.studyFolder(study).public();
    const cy = w.user("cy@acme.example").named("Cy"), di = w.user("di@acme.example").named("Di").listsStudies("teststudy", ONE);
    const hers2 = w.device().signedInAs(cy), kept2 = await openedBoth(hers2);
    await hers2.close();
    check(kept2 && timed(cy.settingsSaved()?.[STUDIES]) === timed(di.settingsSaved()[STUDIES]) && timed(kept2) === timed(cy.settingsSaved()?.[STUDIES]),
      "signed in, a user's settings file that lists two studies lists what opening them saves there", [kept2, cy.settingsSaved(), di.settingsSaved()]);

    let refused = null;
    try { w.device().listsStudies("viewer"); } catch (e) { refused = e.message; }
    check(!!refused, "a study with no root, which no list ever holds, is refused", refused);
  }

  const nobody = w.device();
  const own = await nobody.opens("teststudy", { until: "title" });
  check(await own.textContent("#who-where") === "On this device, not signed in", "a device no one signed in on is its own", await own.textContent("#who-where"));
  check(await own.evaluate(() => !document.querySelector("#sign-in").hidden), "and offers Sign In");
  await nobody.close();

  const profile = w.device().kept().keepsCached("acme-cache", [{ url: origin + "/acme.bin", bytes: [1, 2, 3], headers: { "x-acme": "one" } }]);
  const there = await (await profile.opens("teststudy", { until: "title" })).evaluate(async (u) => {
    await window.worldCached;
    const r = await (await caches.open("acme-cache")).match(u);
    return r && { bytes: [...new Uint8Array(await r.arrayBuffer())], header: r.headers.get("x-acme") };
  }, origin + "/acme.bin");
  check(there?.bytes.join() === "1,2,3" && there.header === "one", "a kept device holds the cache entries it was given", there);
  await profile.close();

  const holding = w.device().keepsDatabase("acme-db", "things", [["k", { n: 1 }]]);
  const held2 = await (await holding.opens("teststudy", { until: "title" })).evaluate(async () => {
    await window.worldCached;
    return await new Promise((ok) => { const q = indexedDB.open("acme-db"); q.onsuccess = () => { const g = q.result.transaction("things").objectStore("things").get("k"); g.onsuccess = () => { q.result.close(); ok(g.result); }; }; });
  });
  check(held2?.n === 1, "a device holds the database records it was given", held2);
  await holding.close();

  const visitor = w.device();
  const typed = await visitor.visits("/web/teststudy?from=typed", { until: "title" });
  check(new URL(typed.url()).search === "?from=typed" && await typed.textContent("#title"), "a device visits an address as given", typed.url());
  await visitor.close();

  w.site.withoutGoogleClient();
  const cache = w.folder("Cache").public();
  const aPng = cache.holds(image.png("a.png", { width: 64 }));
  const lister = w.device().remembersDriveLink(cache);
  // ready: the study's own image browser in place, which the Drive dialog lists through
  const shelf = await lister.opens(undefined);
  await pressDrive(shelf);
  const listed = await shelf.$$eval("#remote-list .item", (rs) => rs.map((r) => [r.dataset.id, r.textContent.trim()]));
  check(listed.length === 1 && listed[0][0] === aPng.id && listed[0][1].includes("a.png"), "a public folder holds the image it was given, and the Drive dialog lists it", listed);
  await shelf.dblclick("#remote-list .item");
  check(await shelf.evaluate(() => window.st?.fileName === "a.png"), "and opens it");
  await lister.close();
  const top = w.file(image.bytes("top.vsi", 4));
  check(top.parent === null && w.drive.get(top.id) === top && top.bytes.length === 4, "a file given at Drive's top is in no folder", top);
  const made = w.folder("Made", { bySite: true }), given = w.of(made.id).folder("Given");
  check(made.record.mine && !given.record.mine && given.record.parent === made.id, "a folder the site made is the site's, and one a test puts in it, by its id, is not", [made.record, given.record]);

  // a folder's sharing said afresh, as Drive lists it to the site's key: the link and x, then the link alone, then not the link
  const shared = w.folder("Shared").readableBy("x@acme.example").public(), asker = w.device();
  const onAsker = await asker.opens("teststudy", { until: "title" });
  const sharing = () => onAsker.evaluate((id) => fetch(`https://www.googleapis.com/drive/v3/files/${id}/permissions?key=site&fields=permissions(type,emailAddress)`)
    .then((r) => (r.ok ? r.json().then((j) => j.permissions.map((p) => p.emailAddress ?? p.type).join()) : r.status)), shared.id);
  const both = await sharing();
  const linkAlone = await (shared.namesNoOne(), sharing());
  const notLink = await expecting(/status of 404/, () => (shared.private(), sharing()));
  check(both === "anyone,x@acme.example" && linkAlone === "anyone" && notLink === 404,
    "a folder that names no one after naming x lists the link's permission alone, and made private the site's key reads it not", [both, linkAlone, notLink]);
  check(w.of(shared.record).id === shared.id, "a handle on a folder the fake holds is that folder");
  await asker.close();

  // the study's two files and where its other files are named, as a root's own folder holds them (req/shell/study/one-file)
  {
    const root = w.studyFolder("teststudy");
    const data = root.folder("Data"), more = root.folder("More");
    const pre = data.holds({ name: "RaunTruth-previews.tiff", bytes: Buffer.from("t") }), sum = more.holds({ name: "RaunTruth-models.json", bytes: Buffer.from("{}") });
    root.saysStudy({ folders: [data.id, more.id], stage: "Develop" }).namesPreviews(data, pre.id).namesSummary(more, sum);
    const images = [{ id: "I1", name: "a.png", folder: data.id, path: ["Data"], size: 1, sha: "x", modified: null }];
    root.indexes(images);
    const file = root.study(), held = JSON.parse(root.studyFile() && w.drive.get(file.index_file).bytes.toString());
    check(file.format === "rauntruth-study/3" && file.stage === "Develop" && file.previews[data.id] === pre.id && file.summaries[more.id] === sum.id,
      "a root says its study file in the format of today, naming a data folder's previews file and a folder's model summary by id", file);
    check(w.drive.get(file.index_file)?.name === "RaunTruth-images.json" && held.format === "rauntruth-images/1" && held.images.length === 1 && "index" in file === false,
      "and indexes its images in the index file, which the study file names, with no index in the study file", [file, held]);
    root.indexes(images);
    check(w.drive.files.filter((f) => f.name === "RaunTruth-images.json").length === 1, "indexing again replaces the index file, never makes a second");
    const tagger = w.user("listed@acme.example").annotates("teststudy");
    check(w.drive.writers.get(data.id)?.has(tagger.email) && w.drive.writers.get(more.id)?.has(tagger.email) && !w.drive.writers.get(root.id)?.has(tagger.email)
      && !w.drive.files.some((f) => f.parent === root.id && f.name === "Extractions"),
    "a user who annotates a study may write its listed data folders, not its root, and no Extractions folder is made", [...w.drive.writers.keys()]);
    // a rooted study whose root no step above has touched
    const bare = w.drive.studies.find((s) => s !== "teststudy"), bareRoot = w.studyFolder(bare), before = w.drive.files.length;
    const lone = w.user("alone@acme.example").annotates(bare), named = bareRoot.study()?.folders ?? [], made = w.drive.files.slice(before);
    check(named.length === 1 && w.drive.writers.get(named[0])?.has(lone.email) && !w.drive.writers.get(bareRoot.id)?.has(lone.email)
      && !made.some((f) => f.parent === bareRoot.id && f.folder),
    "a study that lists no folder is given a data folder of its own, listed in its study file, apart from its root: the root holds no Data folder and the annotator may not write it", [named, made.map((f) => [f.name, f.parent])]);
  }

  const keyOnly = w.device();
  const bare = await keyOnly.opens("teststudy", { until: "title" });
  check(await bare.evaluate(() => document.querySelector("#sign-in").hidden), "a deploy with no Google client offers no sign-in");
  await keyOnly.close();
} finally {
  await browser.close(); server.close();
}
