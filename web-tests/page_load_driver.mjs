// req/checks/page-loads: one load of a page, its study app or its Study Setup, with every answer from Drive and from the
// user's app folder held and released a round at a time, printed as one line "page-loads: {json}" for
// test_page_loads.py to hold to page_load_counts.json. A round is what the page asked while nothing else of it was on its
// way: the page has come to rest with every request it has out held, and they are let go together. What is printed:
//   rounds    each round's requests, by kind and what they ask for, a batch's parts under it
//   usable    after how many rounds the page could be used
//   draws     per part of the page, the batches of changes to it before then, from the end of its markup's parsing on
//   changes   per part of the page, at how many of the rests before then it showed something other than at the rest before
//   later     per part of the page, the batches of changes to it after then, until the page is idle
// How it works: the fakes of Drive and of the app folder hold every answer; when the page rests with all its requests
// held, that set is one round, released together before the next forms. A script of its own, run before the page's,
// counts the batches of DOM changes to each part by round with a mutation observer and reads what each part shows at
// every rest. The output is held to page_load_counts.json (rounds exact, draws a ceiling); a page load per case.
//   node web-tests/page_load_driver.mjs CASE
import { createHash } from "node:crypto";
import fs from "node:fs";
import { pw, launch, expecting } from "./harness.mjs";
import { serveSite } from "./site_server.mjs";
import { world, modelBytes } from "./world.mjs";
import { image } from "./images.mjs";
import { frames } from "./page_frames.mjs";
import { idle } from "./page_until.mjs";
import { STEP } from "./deadlines.mjs";
import { modelName } from "../web/formats/image_names.js";

const [CASE] = process.argv.slice(2);
const STUDY = "teststudy", TITLE = "Acme Study";
// how many rests in a row, each two frames of the page apart, must find the same requests held and none other on its way
const STEADY = 2;

const APP = { title: "#title", studyMenu: "#study-menu", userMenu: "#user-menu", imageBox: "#image-box", analysisBox: "#analysis-box",
  summaryBox: "#summary-box", toolbar: ".toolbar", imageView: "#image-view", status: "#status" };
const SETUP = { title: "#title", studyMenu: "#study-menu", userMenu: "#user-menu", stage: "#stage-box", rail: "#setup-rail",
  folders: "#rail-folders", note: "#setup-note", tags: "#tags-pane", chips: "#images-chips", rows: "#images-rows", status: "#status" };
const ready = () => /^Ready/.test(document.querySelector("#status")?.textContent || "");
const CASES = {
  "app, no study": { address: () => "/web/", regions: APP, usable: ready },
  "app, a study": { address: () => `/web/${STUDY}`, regions: APP, usable: `(${ready})() && document.title.includes(${JSON.stringify(TITLE)})` },
  "app, a study and an image": { address: ({ sha }) => `/web/${STUDY}#${sha[0].slice(0, 7)}`, regions: APP,
    usable: () => document.documentElement.dataset.gtLookup === "done" && !!window.shellForTests?.page?.get("image") },
  "app, a study, an image and its model": { address: ({ sha }) => `/web/${STUDY}#${sha[1].slice(0, 7)}+model`, regions: APP,
    usable: () => window.shellForTests?.page?.get("analysis") === "view" },
  // the user's settings file, which another device changed (its theme), answered after every read of Drive's: Google's
  // app folder slower than the study's folder, an order only a held read of the app folder can set
  "app, a study, the settings answered last": { address: () => `/web/${STUDY}`, regions: APP, settingsLast: true, elsewhere: { "rauntruth-theme": JSON.stringify("dark") },
    usable: `(${ready})() && document.title.includes(${JSON.stringify(TITLE)})` },
  "setup, no study": { address: () => "/web/setup", regions: SETUP, usable: ready },
  "setup, a study": { address: () => `/web/setup?study=${STUDY}`, regions: SETUP,
    usable: `(${ready})() && !!document.querySelector("#images-rows .img-row")` },
};
const theCase = CASES[CASE];
if (!theCase) { console.error(`usage: node web-tests/page_load_driver.mjs CASE; CASE one of ${Object.keys(CASES).join(", ")}`); process.exit(2); }

// in the page, before its scripts: the batches of changes to each part, by the round they came in, from the end of the
// markup's parsing (what the parser itself inserts comes in chunks as the network gives them); and what each part shows
const WATCH = (regions) => {
  if (window !== window.top || window.__load) return;
  const L = (window.__load = { round: 0, batches: {} });
  for (const k of Object.keys(regions)) L.batches[k] = {};
  L.shows = () => Object.fromEntries(Object.entries(regions).map(([k, sel]) => {
    const parts = [];
    for (const el of document.querySelectorAll(sel)) for (const n of [el, ...el.querySelectorAll("*")]) {
      if (!n.checkVisibility()) continue;
      parts.push(`${n.localName}#${n.id}.${n.className?.baseVal ?? n.className}:${n.childElementCount ? "" : n.textContent.trim()}:${n.disabled ? "off" : ""}${n.getAttribute("aria-pressed") ?? ""}${n.getAttribute("aria-checked") ?? ""}`);
    }
    return [k, parts.join("|")];
  }));
  document.addEventListener("readystatechange", () => {
    if (document.readyState !== "interactive") return;
    L.first = L.shows();
    new MutationObserver((records) => {
      const hit = new Set();
      for (const r of records) {
        const el = r.target.nodeType === 1 ? r.target : r.target.parentElement;
        if (el) for (const [k, sel] of Object.entries(regions)) if (el.closest(sel)) hit.add(k);
      }
      for (const k of hit) L.batches[k][L.round] = (L.batches[k][L.round] || 0) + 1;
    }).observe(document, { subtree: true, childList: true, attributes: true, characterData: true });
  });
};

const { origin, server } = await serveSite({ "/web/vendor/wheels.json": "[]" });
const browser = await launch(pw), w = world(browser, origin), { drive, google } = w;
let out;
try {
  w.site.withGoogle();
  // a returning user: their settings file holds what this device holds, the site's version they last saw
  const seen = { "rauntruth-seen-version": JSON.stringify(JSON.parse(fs.readFileSync(new URL("../package.json", import.meta.url), "utf8")).version) };
  const ada = w.user("ada@acme.example").named("Ada").savedSettings({ ...seen, ...theCase.elsewhere });
  const root = w.studyFolder(STUDY).readableBy(ada).writableBy(ada), data = root.folder("Data").readableBy(ada).writableBy(ada);
  root.saysStudy({ title: TITLE, stage: "Develop", folders: [data.id] });
  const pictures = [image.png("first.png", { width: 96, seed: 1 }), image.png("second.png", { width: 96, seed: 2 })];
  const held = pictures.map((p) => data.holds(p)), sha = pictures.map((p) => createHash("sha256").update(p.bytes).digest("hex"));
  root.indexes(held.map((f, k) => ({ id: f.id, name: f.name, folder: data.id, path: ["Data"], size: f.bytes.length, sha: sha[k], modified: null })));
  const model = data.holds({ name: modelName("second.png"), bytes: await modelBytes({ created: "2026-11-01T10:00:00Z", tagger: ada.email,
    image: { name: "second.png", sha256: sha[1] }, labels: [{ threshold: 100, count: 7 }], marks: [{ id: "m1", x: 12, y: 12 }], checked: true }) }, { bySite: true });
  w.studies.editList(() => [{ id: "viewer", title: "Image Viewer", stage: null }, { id: STUDY, title: TITLE, stage: "Develop", root: root.id }]);

  // a request said by what it asks for, with no id in it
  const named = (id) => (id === root.id ? "the study's folder" : drive.get(id)?.name ?? (id ? "an unknown file" : "Drive's top"));
  const nameOf = (c) => {
    const u = new URL(c.url);
    if (c.kind === "batch") return "batch";
    if (/\/permissions/.test(u.pathname)) return `${c.method} permissions of ${named(c.id)}`;
    if (/\/revisions/.test(u.pathname)) return `revisions of ${named(c.id)}`;
    if (c.kind === "list") return `list ${c.names ? c.names.join(" | ") + " in " : ""}${named(c.parent)}${c.foldersOnly ? ", folders" : ""}`;
    if (c.kind === "download") return `download ${named(c.id)}${c.piece ? ", a piece" : ""}`;
    if (c.kind === "write") return `${c.method} ${c.id ? named(c.id) : "a new file"}`;
    return `details of ${named(c.id)} (${c.fields || "none asked"})`;
  };

  // a visit before, which leaves the study on the list in their settings file, as the page saves it; a manager's is to Study Setup, and leaves the
  // study's files as Study Setup keeps them: what a returning manager meets, rather than an index the first visit rewrites
  const before = w.device().signedInAs(ada).keeps(seen);
  // it finds the index file not yet shared by its link, which the site's key is refused, and shares it
  if (theCase.regions === SETUP) await expecting(/404/, async () => idle(await before.opensSetup(STUDY)));
  else await idle(await before.opens(STUDY));
  await before.close();
  // a device that has opened the study and the second image's model before, and kept with the sign-in the ids of their files
  // and, from Study Setup, the account's roles in it
  const kept = { "roles:teststudy": { manager: true, tagger: true }, "files:teststudy": { by: `google:${ada.email}`, root: root.id, settings: root.studyFile().id,
    index: drive.files.find((f) => f.parent === root.id && f.name === "RaunTruth-images.json").id, models: { [sha[1]]: model.id } } };
  const own = ada.settingsSaved()["rauntruth-studies"];
  const device = w.device().signedInAs(ada, { learned: kept }).knowsSettingsFile().keeps({ ...seen, "rauntruth-studies": own }).keepsStudyDirectory({ [STUDY]: { title: TITLE, stage: "Develop" } });
  const ctx = await device.context();
  await ctx.addInitScript(WATCH, theCase.regions);
  const page = await ctx.newPage();

  // what is held now: each {name, ok}; the page's requests to the site on their way
  const gate = [], parts = [], site = new Set();
  drive.hold = (call) => {
    if (call.batched) { parts.push(nameOf(call)); return null; }
    return new Promise((ok) => gate.push({ name: nameOf(call), ok }));
  };
  google.hold = ({ method }) => new Promise((ok) => gate.push({ name: `app folder: ${method} the settings file`, ok }));
  google.holdRead = ({ find }) => new Promise((ok) => gate.push({ name: `app folder: ${find ? "find" : "read"} the settings file`, ok, last: theCase.settingsLast }));
  page.on("request", (r) => { if (r.url().startsWith(origin)) site.add(r); });
  for (const ev of ["requestfinished", "requestfailed"]) page.on(ev, (r) => site.delete(r));

  // the page at rest: nothing of the site's on its way, every call it has out to another server held, the same ones over
  // STEADY looks two frames apart, and its own work begun no further
  const rest = async () => {
    let last = null, same = 0, at;
    for (let k = 0; k < 200; k++) {
      await frames(page);
      at = await page.evaluate(() => ({ wire: [...(window.callsOnTheWire ?? [])], started: window.shellForTests?.work.started ?? -1 }));
      const now = JSON.stringify([gate.length, site.size, at]);
      if (!site.size && at.wire.length === gate.length && now === last) { if (++same >= STEADY) return; } else same = 0;
      last = now;
    }
    throw new Error(`the page never came to rest: ${gate.length} held (${gate.map((g) => g.name)}), ${[...site].map((r) => r.url())} of the site's and ${at.wire.length}: ${at.wire.map((u) => u.replace(/https:..www.googleapis.com.(drive.v3.)?/, "").slice(0, 60)).join(" ; ")} on their way`);
  };
  const usable = typeof theCase.usable === "string" ? theCase.usable : `(${theCase.usable})()`;
  const rounds = [];
  let usableAt = null, shows = null, changes = null;
  await device.visits(theCase.address({ sha }), { until: "sent", in: page });
  for (;;) {
    await rest();
    // a batch's parts are asked once it is let go, before the rest after it: they are the round's
    if (rounds.length) rounds.at(-1).batched.push(...parts.splice(0).sort());
    if (usableAt === null) {
      const now = await page.evaluate(() => window.__load.shows());
      shows ??= await page.evaluate(() => window.__load.first);
      changes ??= Object.fromEntries(Object.keys(theCase.regions).map((k) => [k, 0]));
      for (const k of Object.keys(now)) if (now[k] !== shows[k]) changes[k]++;
      shows = now;
      if (await page.evaluate(usable)) usableAt = rounds.length;
    }
    if (gate.length) {
      // what is held to come last waits for a round with nothing else in it
      const first = gate.filter((r) => !r.last), round = first.length ? first : gate.slice();
      for (const r of round) gate.splice(gate.indexOf(r), 1);
      rounds.push({ asked: round.map((r) => r.name).sort(), batched: [] });
      await page.evaluate((n) => { window.__load.round = n; }, rounds.length);
      for (const r of round) r.ok();
      continue;
    }
    // nothing held and nothing on its way: the page's quiet spells let run, until it asks again or is done
    const more = await page.waitForFunction(() => (window.callsOnTheWire?.size ?? 0) > 0 || window.shellForTests?.work.pending === 0, null, { timeout: STEP })
      .then(() => page.evaluate(() => (window.callsOnTheWire?.size ?? 0) > 0));
    if (!more) { await rest(); if (!gate.length) break; }
  }
  if (usableAt === null) throw new Error("the page was never usable");
  await idle(page);
  const batches = await page.evaluate(() => window.__load.batches);
  const summed = (keep) => Object.fromEntries(Object.entries(batches).map(([k, by]) => [k, Object.entries(by).filter(([r]) => keep(+r)).reduce((n, [, b]) => n + b, 0)]));
  out = { case: CASE, rounds: rounds.map((r) => (r.batched.length ? { ...r } : { asked: r.asked })), usable: usableAt,
    draws: summed((r) => r <= usableAt), changes, later: summed((r) => r > usableAt) };
} finally {
  await browser.close();
  server.close();
}
console.log("page-loads: " + JSON.stringify(out));
