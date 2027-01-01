// A world the explorer walks (explore.mjs): a world file of worlds/ (data: the study and its stage, the Drive tree
// and who Drive's sharing lets read and write it, the tags its images hold, who is signed in and as what, the window, the world events' weights,
// and allow: patterns of what the page says by design in this world, as a stranger refused the study's folder, and
// settings: what the study file says besides, as Study Setup set it)
// made real on the stand-in Google of stand_in_drive.mjs, its page open; and the world events, what happens to the
// person beyond the page: the network going and coming, the token running out, Drive changed elsewhere, Google's picker
// picked or closed.
// world.keptIn: "oneDrive" keeps the study there in place of Google Drive, whole, the person signed in with Microsoft; what Drive
// alone does (its files changed elsewhere, its picker, its sharing) then does not happen, and Microsoft's sign-in does as Google's would.
// world.page: "setup" opens the study's Study Setup page, in place of the study's own.
// world.lists: how many of the site's other studies are on the person's own list, as ones opened here before; none: they are new to the site.
//   const w = await boot(world, prepared, { plants, pageError });
//   w.page, w.ctx, w.drive, w.google, w.events[name].run(arg), w.close()
// plants: faults planted on purpose, for the explorer's own test: "throw:<selector>", a control that throws when
// clicked; "write:<n>", the page writing a file to the study's folder on its own at the person's nth click;
// "style:<css>", a stylesheet of the test's own added to the page. motions: the page's motions recorded (page_motions.mjs, and those its script starts).
import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { standIn } from "../stand_in_drive.mjs";
import { cdnFile } from "../fakes/cdn.mjs";
import { googlePicker } from "../fakes/google_picker.mjs";
import { microsoftIn } from "../fakes/microsoft.mjs";
import { worldOf } from "../harness.mjs";
import { record } from "../page_motions.mjs";
import { studyDirs } from "../repo_file.mjs";
import { ENGINE } from "../engine.mjs";
import { STEP } from "../deadlines.mjs";
import { orMissed } from "../page_until.mjs";
import { ownDrive } from "./own_drive.mjs";

const STUDIES = path.join(path.dirname(fileURLToPath(import.meta.url)), "..", "..", "studies");
// each file a study names to keep offline (web.offline of its study.json), which jsDelivr serves and the fake holds no
// copy of: answered with an empty file of its kind, as the page keeping it offline reads nothing of it
const offlineFiles = () => fs.readdirSync(STUDIES).flatMap((id) => {
  try { return JSON.parse(fs.readFileSync(path.join(STUDIES, id, "study.json"), "utf8")).offline || []; } catch { return []; }
});

// a person's picture as Google gives one: their initial on a colour
const portrait = (name) => "data:image/svg+xml," + encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32"><rect width="32" height="32" fill="#00796b"/><text x="16" y="22" font-family="sans-serif" font-size="17" text-anchor="middle" fill="#fff">${name[0]}</text></svg>`);

const PLANT = ([plants, root]) => {
  for (const p of plants) {
    const [kind, arg] = [p.slice(0, p.indexOf(":")), p.slice(p.indexOf(":") + 1)];
    if (kind === "style") addEventListener("DOMContentLoaded", () => document.head.append(Object.assign(document.createElement("style"), { textContent: arg })));
    if (kind === "throw") document.addEventListener("click", (e) => { if (e.target.closest?.(arg)) throw new Error("planted fault: " + arg + " throws"); }, true);
    if (kind === "write") {
      let clicks = 0;
      document.addEventListener("click", (e) => {
        if (!e.isTrusted || ++clicks !== Number(arg)) return;
        const token = JSON.parse(localStorage.getItem("rauntruth-google-sign-in") || "null")?.token, b = "planted";
        const body = `--${b}\r\nContent-Type: application/json\r\n\r\n${JSON.stringify({ name: "planted.txt", parents: [root] })}\r\n--${b}\r\nContent-Type: text/plain\r\n\r\nplanted\r\n--${b}--`;
        fetch("https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart", { method: "POST", body,
          headers: { authorization: "Bearer " + token, "content-type": `multipart/related; boundary=${b}` } });
      }, true);
    }
  }
};

// the animations the page's own script starts, which no CSS event tells of: what each moves, in window.scriptedMotions
const SCRIPTED = () => {
  window.scriptedMotions = [];
  const animate = Element.prototype.animate;
  Element.prototype.animate = function (frames, ...rest) {
    const moved = [...new Set([].concat(frames || []).flatMap((f) => Object.keys(f)))].filter((k) => !["offset", "easing", "composite"].includes(k));
    window.scriptedMotions.push(moved.join("+") || "animation");
    return animate.call(this, frames, ...rest);
  };
};

// the study's folder as Google Drive's fake holds it, made again in another storage system, its own files naming what is there
function keptElsewhere(store, { drive, from, study, writers, open }) {
  const top = store.folder(drive.get(from).name).writableBy(...writers), ids = new Map([[from, top.id]]), own = [];
  const walk = (id, at) => {
    for (const f of drive.files.filter((g) => g.parent === id)) {
      if (f.folder) { const made = at.folder(f.name); ids.set(f.id, made.id); walk(f.id, made); }
      else if (/^rauntruth-/i.test(f.name)) own.push([f, at]);
      else ids.set(f.id, at.holds({ name: f.name, bytes: f.bytes }).id);
    }
  };
  walk(from, top);
  if (open) top.public(); else top.private();
  // the study file last, as it names the others
  for (const [f, at] of own.sort(([a], [b]) => Number(/-study\.json$/i.test(a.name)) - Number(/-study\.json$/i.test(b.name)))) {
    const says = [...ids].reduce((t, [was, now]) => t.replaceAll(was, now), Buffer.from(f.bytes).toString());
    ids.set(f.id, at.holds({ name: f.name, bytes: Buffer.from(says) }).id);
  }
  store.study(study, top);
}

export async function boot(world, prepared, { plants = [], pageError, scale = 1, motions = false } = {}) {
  const d = world.drive;
  const s = await standIn({ answers: prepared.answers, studies: prepared.studies, rootDir: prepared.rootDir, gt: d.gt !== false,
    members: d.access === "private" ? d.members || [] : undefined, pageError });
  const { drive, google, w, root } = s;
  // the study walked by someone who runs it is on the list of studies with its root, as every study the site publishes is
  if (world.user && (d.writers || []).includes(world.user.email)) w.studies.editList((list) => {
    if (!Array.isArray(list)) return list;
    const own = list.find((m) => m.id === world.study) || { id: world.study, title: world.study === "teststudy" ? "TestStudy" : world.study, stage: world.stage || "Develop" };
    return [...list.filter((m) => m.id !== world.study), { ...own, root: s.ROOT }];
  });
  // the public repo holds every study's model schema, the tests' own studies' too
  for (const { id, dir } of studyDirs(path.join(STUDIES, ".."))) {
    const file = path.join(dir, "model.schema.json");
    if (fs.existsSync(file)) w.github.serves(id, { schema: fs.readFileSync(file, "utf8") });
  }
  root.writableOnlyBy(...(d.writers || []));
  // every other study's folder is its members' alone, as each study's is on the live Drive (req/shell/study/members): who
  // runs this world's study is a member of them all, and no one else is
  for (const id of drive.studies.filter((id) => id !== world.study)) w.of(drive.rootOf(id)).readableBy(...(d.writers || [])).writableOnlyBy(...(d.writers || []));
  // folders: the study file's listed data folders, by their names in the root, and the index of the images they hold
  // that the study accepts, as Study Setup writes it; taggers: who Drive lets write them besides the writers, which
  // lets them hand in models (req/shell/data/roles)
  const listed = (d.folders || []).map((n) => drive.files.find((f) => f.folder && f.parent === s.ROOT && f.name === n));
  if (listed.length || d.gt !== false) {
    const { dir } = studyDirs(path.join(STUDIES, "..")).find((x) => x.id === world.study);
    const accept = JSON.parse(fs.readFileSync(path.join(dir, "study.json"), "utf8")).files.accept.split(",").map((e) => e.trim().toLowerCase());
    const images = [], walk = (folder, at) => {
      const held = drive.files.filter((g) => g.parent === folder.id);
      for (const f of held) if (!f.folder && accept.some((e) => f.name.toLowerCase().endsWith(e))) images.push({ id: f.id, name: f.name, folder: folder.id,
        path: at, size: f.bytes.length, sha: crypto.createHash("sha256").update(f.bytes).digest("hex"), modified: f.modified || null, tags: [] });
      for (const f of held) if (f.folder) walk(f, [...at, f.name]);
    };
    // a study that lists no folders is indexed over all its root holds
    const own = { id: s.ROOT, name: drive.get(s.ROOT).name };
    if (listed.length) for (const f of listed) walk(f, [f.name]);
    else walk(own, [own.name]);
    if (listed.length) root.saysStudy({ folders: listed.map((f) => f.id) });
    if (listed.length || images.length) root.indexes(images, { folders: (listed.length ? listed : [own]).map((f) => ({ id: f.id, name: f.name })) });
    // tags: each image's tags, by its name, as the index file holds what a tagger gave it
    for (const [name, tags] of Object.entries(d.tags || {})) for (const i of images.filter((x) => x.name === name)) root.annotatedElsewhere(i.id, { tags });
  }
  for (const f of listed) w.of(f).writableBy(...(d.writers || []), ...(d.taggers || []));
  // settings: keys of the study file as its owner set them in Study Setup (who marks an image's areas, say)
  if (world.settings) root.saysStudy(world.settings);
  // what the walk's person saves is saved now, so that the page's "saved today" is the persona's today
  drive.clockAt(Date.now());
  // the study's settings file, as the page makes it when the study is set up: the site's own, which it may replace
  for (const f of drive.files) if (/^rauntruth-/.test(f.name)) f.mine = true;
  // madeBy: whose page made the study's files, where it was another manager's: the page must ask Google's picker to save
  // over them (req/shell/data/drive-access)
  if (d.madeBy) root.filesMadeBy(d.madeBy);
  // a folder made there is in the OneDrive of whoever the window signs in: here the first of its writers
  if (world.keptIn && d.writers?.length) microsoftIn(worldOf(w.browser)).account = { email: d.writers[0], name: d.writers[0], work: true };
  if (world.keptIn) keptElsewhere(w[world.keptIn], { drive, from: s.ROOT, study: world.study, writers: d.writers || [], open: d.access !== "private" });
  const account = world.user || world.signIn?.account;
  // who Microsoft's window signs in, a stranger to the site until they are asked
  if (world.keptIn && account) microsoftIn(worldOf(w.browser)).account = { ...account, work: true };
  // with a picture, as most Google accounts have one: it is how a person sees that they are signed in
  if (account) w.user(account.email).named(account.name).pictured(portrait(account.name));
  google.answer = world.signIn?.answer || "grant";
  const seed = { ...(world.seed || {}) };
  const page = await s.open(!!world.user && !world.keptIn, {
    id: world.study, setup: world.page === "setup", email: world.user?.email, name: world.user?.name, seed, scale, welcome: !!world.welcome,
    picture: world.user && portrait(world.user.name),
    // the site's service worker runs, as on the live site: without it nothing is ever kept for offline
    arranging: (device) => { device.withWorker().listsStudies(...drive.studies.filter((id) => id !== world.study).slice(0, world.lists ?? 0)); if (world.keptIn) device.opensTabs(); if (world.keptIn && world.user) device.signedInWithMicrosoftAs(world.user); },
    study: { ...(world.stage ? { stage: world.stage } : {}), ...(world.studyJson || {}) },
    ...(world.viewport ? { viewport: world.viewport } : {}),
    ...(world.token?.expired ? { until: Date.now() - 60e3 } : {}),
    prepare: plants.length || motions ? async (ctx) => { if (motions) { await record(ctx); await ctx.addInitScript(SCRIPTED); } if (plants.length) await ctx.addInitScript(PLANT, [plants, s.ROOT]); } : undefined,
  });
  const ctx = page.context();
  // offline, Firefox answers a reload of a page it kept from its cache, which a person's Chrome and Safari do not: a route over
  // the navigations keeps nothing for it to answer from, so that a reload offline leaves the app there too
  if (ENGINE === "firefox") await ctx.route((u) => true, (r) => (r.request().isNavigationRequest() ? r.continue() : r.fallback()));
  for (const u of offlineFiles()) cdnFile(ctx, u, /\.m?js$/.test(u) ? "export {};" : "", /\.m?js$/.test(u) ? "text/javascript" : "application/octet-stream");
  const png = fs.readFileSync(prepared.files.png);
  // the files a person could have in the study's folder tree, the page's own made ones and the settings file left out
  const under = (id) => { for (let f = drive.get(id); f; f = drive.get(f.parent)) if (f.id === s.ROOT) return true; return false; };
  const theirs = () => drive.files.filter((f) => !f.folder && under(f.id) && !/^rauntruth-/i.test(f.name) && f.parent && drive.get(f.parent)?.name !== "Previews");
  // the files the page keeps a copy of: the study's settings file and its models
  const kept = () => drive.files.filter((f) => !f.folder && (f.parent === s.ROOT || under(f.id)) && (/^rauntruth-/i.test(f.name) || /_model\.json$/.test(f.name)));
  const folders = () => drive.files.filter((f) => f.folder && (f.id === s.ROOT || under(f.id)) && f.name !== "Previews");
  let made = 0;
  // the ids of the files a person removed elsewhere, which Drive answers 404 for from then on
  const removed = new Set();
  // whether the world has taken the network away: off the app, on the browser's own error page, the page cannot say
  let cut = false;
  // each event: when it can happen, given the vars the page shows and the whole look, and what it does, given a number
  // drawn for it; away: one a person does off the app, where nothing else is offered
  const events = {
    offline: { when: (v) => v.online !== false && !cut, run: () => { cut = true; return ctx.setOffline(true); } },
    online: { away: true, when: (v) => v.online === false || cut, run: async () => {
      cut = false;
      await ctx.setOffline(false);
      // the page may learn it from its service worker reaching the site again, within seconds (req/shell/offline/default)
      await orMissed(page.waitForFunction(() => !document.documentElement.classList.contains("offline"), null, { timeout: STEP }));
    } },
    // a page opened while offline is the service worker's to answer, which the stand-in Google turns off: the walk
    // goes to another page online alone
    reload: { when: (v) => v.online !== false, run: async () => {
      try { await page.reload(); } catch (e) { // visits again on purpose (a reload is the subject): a person reloading is one of the walk's steps
        // a reload the browser refused leaves the app's old page standing in Playwright's WebKit, where a person's browser shows its error page
        if (await page.evaluate(() => !!window.shellForTests).catch(() => false)) await page.goto("about:blank").catch(() => {});
        throw e;
      }
    } },
    // back to the page before, never past the first one the walk opened, the browser's blank one
    back: { when: (v) => v.online !== false, run: async () => {
      await page.goBack();
      if (!page.url().startsWith(s.origin)) { await page.goForward(); return "no page before"; }
    } },
    // the app opened again, where a step left it for a page that is not the app, once the network is there to open it
    returnToApp: { away: true, when: (v, now) => !now.app && !cut, run: () => page.goto(s.origin + (world.page === "setup" ? "/web/setup?study=" : "/web/") + world.study) },
    // Google ends the token before the page's own record of it says
    expireToken: { when: () => google.tokens.size > 0, run: () => { for (const t of google.tokens.values()) t.until = Date.now() - 1; } },
    signedOutElsewhere: { when: () => google.tokens.size > 0, run: () => google.revokeAll() },
    // what Google's window answers the next time the page asks it
    googleAnswers: { when: () => true, run: (n) => { google.answer = ["grant", "deny", "closed", "blocked"][n % 4]; return google.answer; } },
    // what the person does the next time the page opens Google's picker: picks the files it shows, or closes it
    pickerAnswers: { when: () => !!d.madeBy, run: (n) => { const p = googlePicker(ctx); if (n % 2) { p.closes(); return "closes"; } p.picks(); return "picks"; } },
    driveAdded: { when: () => folders().length > 0, run: (n) => {
      const f = folders()[n % folders().length];
      w.of(f).holds({ name: `scan ${++made} added elsewhere.png`, bytes: png });
      return f.name;
    } },
    driveRemoved: { when: () => theirs().length > 0, run: (n) => {
      const f = theirs()[n % theirs().length];
      w.removeFile(f);
      removed.add(f.id);
      return f.name;
    } },
    driveRenamed: { when: () => theirs().length > 0, run: (n) => {
      const f = theirs()[n % theirs().length], was = f.name;
      w.renameFile(f, "renamed " + f.name);
      return was;
    } },
    driveTrashed: { when: () => theirs().length > 0, run: (n) => {
      const f = theirs()[n % theirs().length];
      w.trashFile(f);
      return f.name;
    } },
    // a study file or model saved anew elsewhere, another person's session, say: a key no page reads added to it
    driveRewritten: { when: () => kept().length > 0, run: (n) => {
      const f = kept()[n % kept().length];
      let doc = null;
      try { doc = JSON.parse(Buffer.from(f.bytes).toString()); } catch { /* not JSON: saved anew as it was */ }
      w.rewriteFile(f, doc && typeof doc === "object" ? JSON.stringify({ ...doc, edited_elsewhere: n }) : f.bytes);
      return f.name;
    } },
    // Google throttling the site's downloads, or no longer
    driveThrottles: { when: () => true, run: (n) => { w.driveThrottles(n % 2 === 0); return n % 2 === 0 ? "on" : "off"; } },
    // the owner stops sharing the study's folder with this person
    accessRemoved: { when: () => !!world.user && (drive.readers.get(s.ROOT)?.has(world.user.email) || !!drive.writers.get(s.ROOT)?.has(world.user.email)),
      run: () => { root.unsharedWith(world.user.email); } },
    switchStudy: { when: (v) => v.online !== false, run: (n) => {
      const to = world.switchTo || ["viewer", world.study];
      return page.goto(s.origin + (world.page === "setup" ? "/web/setup?study=" : "/web/") + to[n % to.length]).then(() => to[n % to.length]);
    } },
  };
  if (world.keptIn) {
    const there = w[world.keptIn], nobody = { when: () => false, run: () => {} };
    for (const name of Object.keys(events)) if (/^(drive|google|picker|accessRemoved|signedOut)/.test(name)) events[name] = nobody;
    events.expireToken = { when: () => !!world.user, run: () => { there.tokenRunsOut(); } };
    events.signInDayOver = { when: () => !!world.user, run: () => { there.dayRunsOut(); } };
    events.windowAnswers = { when: () => true, run: (n) => { const a = ["grant", "deny", "approval"][n % 3]; there.answers(a); return a; } };
    events.storeThrottles = { when: () => true, run: (n) => { there.throttles(n % 2 === 0); return n % 2 === 0 ? "on" : "off"; } };
  }
  // what a person does with their own hands, never drawn for a walk: on their Drive (own_drive.mjs), and an address of the
  // site's typed or followed
  const own = world.user ? ownDrive({ drive, folders: w, email: world.user.email, study: s.ROOT }) : null;
  events.ownDrive = { when: () => false, run: (n, a) => own.act(a.op) };
  events.visit = { when: () => false, run: (n, a) => page.goto(s.origin + a.to).then(() => a.to) };
  return { page, ctx, drive, google, cloud: world.keptIn ? microsoftIn(worldOf(w.browser)) : null, own, events, removed, origin: s.origin, ROOT: s.ROOT, close: s.close };
}
