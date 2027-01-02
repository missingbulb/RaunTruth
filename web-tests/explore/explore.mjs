// The explorer: the page played with, at random but as a person would, in a world of worlds/ on the tests' fakes,
// before a feature is handed over (nor-finder's exploring-the-ui skill). Each step it reads what a person could do
// (actions.mjs), does one, waits for the page to settle, takes stock (page_look.mjs), and checks what changed
// (oracles.mjs, by effects.json, the shell-states rules through shell_oracle.py); a run writes steps.json,
// summary.md and screenshots to its folder (report.mjs). The same world, seed and arguments walk the same steps.
//   node web-tests/explore/explore.mjs --world owner --seed 3 --steps 150 [--focus '#gt-save-draft,gt-'] [--focus-diff origin/main]
//       [--out DIR] [--plant 'throw:#zoom-in'] [--plant write:3]
//   node web-tests/explore/explore.mjs --replay DIR/steps.json [--upto N] [--out DIR2]   its steps again, exactly
//   node web-tests/explore/explore.mjs --shrink DIR/steps.json --finding SIG             the fewest of its steps that still find it
//   node web-tests/explore/explore.mjs --confirm DIR/steps.json                          each finding, whether it comes again
// --confirm takes the run's steps again as they were, and again without what the walk did to the world around the page
// (the network gone, the sign-in ended, files changed behind it), and writes DIR/confirmed.json, a verdict a finding.
// --world: a name in worlds/, or a world file's path; --focus: parts of controls' keys, ancestors' ids, texts,
// families or events, weighted up; --focus-diff: the ids that the web/ and studies' web/ lines changed since a
// commit name, added to the focus. Exits 0 when the walk found nothing, 1 when it found something, 2 when it cannot run.
import { execFileSync, spawn, spawnSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { listen, expecting, NETWORK_GONE } from "../harness.mjs";
import { idle, orMissed } from "../page_until.mjs";
import { frames, viewDrawn } from "../page_frames.mjs";
import { read } from "../page_elements.mjs";
import { STEP } from "../deadlines.mjs";
import { boot } from "./world.mjs";
import { filePicker } from "../fakes/file_picker.mjs";
import { look } from "./page_look.mjs";
import { possible, choose, perform, seeded, sig, familyNow, leavesTheApp } from "./actions.mjs";
import { bookkeeping, change, ORACLES, shownByRenewal, waitsOn } from "./oracles.mjs";
import { write } from "./report.mjs";
import { studyDir } from "../repo_file.mjs";

const HERE = path.dirname(fileURLToPath(import.meta.url)), REPO = path.join(HERE, "..", "..");
const EFFECTS = JSON.parse(fs.readFileSync(path.join(HERE, "effects.json"), "utf8"));

const args = (() => {
  const a = { plant: [] }, argv = process.argv.slice(2);
  for (let i = 0; i < argv.length; i++) {
    const k = argv[i].replace(/^--/, ""), v = argv[i + 1];
    if (k === "plant") { a.plant.push(v); i++; } else if (k === "quiet") a.quiet = true; else { a[k] = v; i++; }
  }
  return a;
})();
const say = (...m) => { if (!args.quiet) console.log(...m); };

// the world file a name or a path names
const worldFile = (w) => (fs.existsSync(w) ? path.resolve(w) : path.join(HERE, "worlds", `${w}.json`));

// the ids the page's own lines changed since base: what a feature touched, to weight up
export function focusFromDiff(base, repo = REPO) {
  const diff = execFileSync("git", ["-C", repo, "diff", "-U0", base, "--", "web", ...fs.readdirSync(path.join(repo, "studies")).map((s) => `studies/${s}/web`)], { maxBuffer: 1 << 30 }).toString();
  const ids = new Set();
  for (const line of diff.split("\n")) {
    if (!/^[+-](?![+-])/.test(line)) continue;
    for (const m of line.matchAll(/\bid="([\w-]+)"|["'`]#([\w-]+)|getElementById\(["']([\w-]+)/g)) ids.add("#" + (m[1] || m[2] || m[3]));
  }
  return [...ids];
}

// the shell-states rules' answer for a state, from shell_oracle.py, one question at a time
function shellOracle() {
  const py = spawn("python3", [path.join(HERE, "shell_oracle.py")], { stdio: ["pipe", "pipe", "inherit"] });
  const waiting = [];
  let buf = "";
  py.stdout.on("data", (d) => { buf += d; for (let n; (n = buf.indexOf("\n")) >= 0; buf = buf.slice(n + 1)) waiting.shift()(JSON.parse(buf.slice(0, n))); });
  return { ask: (q) => new Promise((ok) => { waiting.push(ok); py.stdin.write(JSON.stringify(q) + "\n"); }), close: () => py.kill() };
}

// the page done with what the step set off: loaded, its own work over and drawn, its motions ended; true, or why not.
// A page not of the site at origin (the browser's own, telling the network is gone) has no work of the site's to wait on
// what a browser says of a page asked about while another takes its place
const LEFT = /Execution context was destroyed|createTreeWalker/;
async function settle(page, origin, again = 2) {
  try {
    await page.waitForLoadState("load", { timeout: STEP });
    const at = await page.evaluate(() => location.href);
    if (!at.startsWith(origin + "/")) return "not a page of the site: " + at;
    // a file of the site's opened by its own address, its data say, runs none of the page's code: there is no work to wait on
    if (await page.evaluate(() => document.contentType !== "text/html")) return true;
    await idle(page, { timeout: STEP });
    await page.waitForFunction(() => !document.documentElement.hasAttribute("data-drawers")
      && document.getAnimations().every((a) => a.playState !== "running" || a.effect?.getTiming().iterations === Infinity || a.animationName === "shine"), null, { timeout: STEP });
    if (await page.evaluate(() => !!document.querySelector("#view")?.hasAttribute("data-v3"))) await viewDrawn(page);
    else await frames(page);
    return true;
  } catch (e) {
    const said = String(e.message ?? e).split("\n")[0];
    // the page read itself afresh meanwhile, as when who is signed in changes what a study may show
    return again && LEFT.test(said) ? settle(page, origin, again - 1) : said;
  }
}

// driver: what takes the walk's steps one at a time in place of the seeded draw (session.mjs): opened({page, w, files, out})
// once the page is up; next({i, before, offered}) gives the step's action, or null to end the walk; around(go) runs the
// action and its settling; done(step) hears what the step did and what the checks found. scale: device pixels a CSS pixel.
export async function walk({ world, worldPath, seed, budget, focus, plants, out, replay, driver = null, scale = 1 }) {
  const started = Date.now();
  fs.mkdirSync(path.join(out, "shots"), { recursive: true });
  fs.mkdirSync(path.join(out, "owner"), { recursive: true });
  const prepared = JSON.parse(execFileSync("python3", [path.join(HERE, "prepare.py"), worldPath, path.join(out, "world")]).toString());
  const oracle = shellOracle();
  // the shell's expectations and each study's own (req/checks/shell-states/per-study), computed from the tracked rules
  const expects = JSON.parse(execFileSync("python3", [path.join(REPO, "dev", "tools", "build", "shell_states.py"), "--json"], { maxBuffer: 1 << 28 }).toString());
  const elementsOf = Object.assign({}, ...Object.values(expects).map((e) => e.elements));
  let heard = [];
  // the walk judges what the page says, each line by the step it came in, the boot's and a late one's included
  const stop = listen((m) => heard.push(m), { judges: true });
  // a page's uncaught error is heard as the harness says it
  const w = await boot(world, prepared, { plants, pageError: () => {}, scale, motions: !!driver });
  const { page, ctx, drive, google } = w;
  // Chromium's line for each read refused, and the page's own for a refusal it was given (the store's 404 to an account or to the site's key)
  const STUDY_REFUSED = /status of 404 .*www\.googleapis\.com\/drive\/|Your Google account cannot see this |Drive refused the [a-z ]+ \(404\)/;
  const width = page.viewportSize().width;
  let action = null;
  const outside = () => ({ writes: [], settings: [], asked: [], popups: [], downloads: [], dialogs: [], reads: 0 });
  let seen = outside();
  page.on("dialog", (d) => { seen.dialogs.push(`${d.type()}: ${d.message()}`); (action?.confirm ? d.accept() : d.dismiss()).catch((e) => seen.dialogs.push("unanswered: " + e.message)); });
  page.on("filechooser", (fc) => fc.setFiles(prepared.files[action?.file || "png"]).catch((e) => seen.dialogs.push("chooser: " + e.message)));
  page.on("download", (d) => seen.downloads.push(d.suggestedFilename()));
  // whether each study's file came in the last time the page read it: offline the site answers nothing, as the walk's device
  // keeps no copy of the site (no service worker), so a study the page mounts again then (Start New, Unload) is not back in
  const studyRead = new Map(), STUDY_FILE = /\/studies\/([\w-]+)\/study\.json$/;
  const readOf = (q) => new URL(q.url()).pathname.match(STUDY_FILE)?.[1];
  page.on("requestfinished", (q) => { const id = readOf(q); if (id) studyRead.set(id, true); });
  page.on("requestfailed", (q) => { const id = readOf(q); if (id) studyRead.set(id, false); });
  // a tab is the step's that opened it, told as the browser opens it, before its page has come in
  // the tabs opened, each until it is closed: a step ends once a sign-in window has answered
  const tabs = [];
  ctx.on("page", (p) => { if (p !== page) tabs.push(shut(p)); });
  const shut = async (p) => {
    const into = seen, k = into.popups.push(p.url()) - 1;
    await p.waitForLoadState("domcontentloaded", { timeout: STEP / 4 }).catch((e) => into.dialogs.push("popup: " + e.message));
    into.popups[k] = p.url();
    // a company's own sign-in window opens empty, answers the page and closes itself; a person lets it
    if (/^about:blank$|\/authorize\?|\/connected\?/.test(p.url())) await orMissed(p.isClosed() ? Promise.resolve() : p.waitForEvent("close", { timeout: STEP / 4 }));
    await p.close();
  };
  const rnd = seeded(seed), tried = new Map(), steps = [], findings = new Map();
  // the files steps that write have written
  const written = new Set();
  // the tabs the last step opened, whose leaving may be heard a step late
  let lastPopups = [];
  // how many tokens Google had issued when an event ended them: until it issues the page another, the page's calls
  // with the old one are refused, as Chromium's console says of each, and the page may say so too
  let tokensWhenEnded = null;
  // when the last step that renewed the sign-in of a person signed in settled: Google's window gave the page a token
  let renewedAt = null;
  // once the world has taken this person's access to the study's folder (the accessRemoved event), Drive answers every read of it
  // or of what it holds 404 and Chromium's console says so of each; the page says the folder cannot be seen
  let accessGone = false;
  // Chromium's line for a read of a file the world removed (the driveRemoved event), which a listing taken before still offers
  const removedRead = () => w.removed.size ? new RegExp(`status of 404 .*www\\.googleapis\\.com/drive/v3/files/(?:${[...w.removed].join("|")})\\b`) : null;
  // once the walk has been on Study Setup, whose listing of the study's folders runs on after the step that started it
  let onSetup = false;
  const REFUSED = /status of 40[13] |Drive refused the [a-z ]+ \(40[13]\)|refused the token|Invalid Credentials|sign-in has run out/;
  // what the page says of Google's window answering otherwise than granting, while it does (the googleAnswers event)
  const DECLINED = /sign-in window|popup_failed_to_open|popup_closed|access_denied/;
  // what the page says, offline, of a script of Google's it could not fetch: the script's load event, no network error
  // the browser's own line, offline, for a file of the site's its service worker asked the network for
  const WORKER_CUT = /net::ERR_FAILED \(http:\/\/127\.0\.0\.1/;
  const SCRIPT_GONE = /Google('s)? (sign-in|picker) did not load/;
  // each link out of the app the page shows, whether it leads somewhere, as the site serves a page at its address with
  // or without .html
  const leads = new Map();
  const deadLinks = async (now) => {
    const dead = [];
    for (const c of now.controls.filter(leavesTheApp)) {
      const p = new URL(c.href).pathname;
      if (!leads.has(p)) {
        const ok = async (q) => (await fetch(w.origin + q)).ok;
        leads.set(p, (await ok(p)) || (!/\.\w+$/.test(p) && (await ok(p + ".html"))));
        if (!leads.get(p)) dead.push({ key: c.key, text: c.text, path: p });
      }
    }
    return dead;
  };
  await settle(page, w.origin);
  await driver?.opened({ page, w, files: prepared.files, out });
  let before = await look(page);
  const allowed = [...EFFECTS.allow.map((a) => a.pattern), ...(world.allow || [])].map((p) => new RegExp(p));
  // the browser's own line for a refused load of a Drive file the world no longer holds, or holds in its bin: what a
  // change behind the page causes (Table 1's missing), not a finding; what the page says of it is still judged
  const goneFile = (line) => { const id = /status of 404 \(Not Found\).*\/files\/([^/?\s)]+)/.exec(line)?.[1]; return !!id && (!drive.get(id) || drive.binned(drive.get(id))); };
  // the browser's own line for the site's key asking whether a file is shared by link, which Drive answers 404 where it is not
  const notByLink = (line) => /status of 404 \(Not Found\).*\/files\/[^/?\s)]+\?fields=id&supportsAllDrives=true&key=/.test(line);
  // the browser's own line for a download Google throttles, its refusal lacking the header that lets the page read it, and the page's own words for it
  const THROTTLED = /Failed to load resource: net::ERR_FAILED \(https:\/\/www\.googleapis\.com\/drive\/v3\/files\/[^/?\s)]+\?alt=media|Google is throttling this site's downloads/;
  for (let i = 0; i < budget; i++) {
    const offered = possible(before, { events: w.events, world, focus, tried, effects: EFFECTS, fresh: new Set(steps.at(-1)?.change.controls.added || []) });
    if (replay) {
      action = { ...replay[i] };
    } else if (driver) {
      action = await driver.next({ i, before, offered });
      if (!action) break;
    } else {
      action = choose(offered, rnd);
    }
    const control = action.key ? before.controls.find((c) => c.key === action.key) : null;
    const fam = familyNow(EFFECTS, action, before);
    action.family = fam.family;
    tried.set(sig(action), (tried.get(sig(action)) || 0) + 1);
    seen = outside();
    for (const m of heard) m.late = true;
    const marks = { calls: drive.calls.length, writes: drive.writes.length, gcalls: google.calls.length, asked: google.asked.length, tokens: google.tokens.size };
    const offline = !before.vars.online, throttledBefore = drive.outage === "throttled";
    let error = null, said;
    // what a person offline or in this world sees the page say is not a finding of its own
    const allow = new RegExp([...allowed.map((r) => r.source), NETWORK_GONE.source, "^(warning|error): .*(offline|ERR_INTERNET_DISCONNECTED)",
      ...(tokensWhenEnded !== null ? [REFUSED.source] : []), ...(google.answer !== "grant" ? [DECLINED.source] : []), ...(accessGone ? [STUDY_REFUSED.source] : []), ...(removedRead() ? [removedRead().source] : []),
      ...(throttledBefore ? [THROTTLED.source] : [])].map((p) => `(?:${p})`).join("|"));
    // what the person picks, in the browser's own picker or its file chooser, is the action's file
    filePicker(ctx).picks(prepared.files[action.file || "png"]);
    const settled = await expecting(allow, async () => {
      const go = async () => {
        try { said = await perform(w, action, prepared.files); } catch (e) { error = String(e.message ?? e).split("\n")[0]; }
        await Promise.all(tabs.splice(0));
        return settle(page, w.origin);
      };
      return driver ? driver.around(go) : go();
    }, { maybe: true });
    if (["string", "number"].includes(typeof said)) action.said = said;
    if (action.event === "accessRemoved") accessGone = true;
    if (["expireToken", "signedOutElsewhere"].includes(action.event)) tokensWhenEnded = google.tokens.size;
    if (before.vars.signedIn && google.tokens.size > marks.tokens) renewedAt = Date.now();
    let after;
    try {
      after = await look(page).catch(async (e) => { if (!LEFT.test(e.message)) throw e; await settle(page, w.origin); return look(page); });
    } catch (e) { error = (error ? error + "; " : "") + "the page could not be read: " + e.message.split("\n")[0]; after = before; }
    const nowOffline = !after.vars.online;
    seen.writes = drive.writes.slice(marks.writes);
    if ([before.url, after.url].some((u) => /^\/web\/setup\b/.test(u))) onSetup = true;
    // what the page writes on its own, at whatever step its work ends, is no step's write (effects.json's background)
    const ownWrites = (ws) => ws.filter(([op, name]) => !EFFECTS.background.some((b) => (!b.onSetup || onSetup) && b.ops.includes(op) && b.name === name));
    seen.settings = google.calls.slice(marks.gcalls).filter((c) => /^(POST|PATCH) /.test(c));
    seen.asked = google.asked.slice(marks.asked);
    seen.reads = drive.calls.length - marks.calls - seen.writes.length;
    const refusing = tokensWhenEnded !== null;
    // signed out, a folder shared with its members alone is refused the site's key, which the page tells the person
    const shutOut = world.drive?.access === "private" && !(before.vars.signedIn && after.vars.signedIn);
    if (refusing && google.tokens.size > tokensWhenEnded) tokensWhenEnded = null;
    for (const m of heard) if (!m.expected && (allowed.some((r) => r.test(m.line)) || goneFile(m.line) || notByLink(m.line) || ((offline || nowOffline) && (NETWORK_GONE.test(m.line) || SCRIPT_GONE.test(m.line) || WORKER_CUT.test(m.line)))
      || ((accessGone || shutOut) && STUDY_REFUSED.test(m.line)) || removedRead()?.test(m.line) || (refusing && REFUSED.test(m.line)) || (google.answer !== "grant" && DECLINED.test(m.line))
      || ((throttledBefore || drive.outage === "throttled") && THROTTLED.test(m.line)))) m.allowed = true;
    // the shell-states rules, for the vars the page shows, where it settled
    let shell = null;
    // a study the address names, which the page shows only once its file has come in (offline it cannot)
    const comesIn = (id) => studyRead.get(id) !== false && after.title.endsWith(JSON.parse(fs.readFileSync(path.join(studyDir(REPO, id), "study.json"), "utf8")).title);
    if (settled === true && after.app && after.study !== null && elementsOf[after.study || "viewer"] && comesIn(after.study || "viewer")) {
      const study = after.study || "viewer";
      const expect = await oracle.ask({ study, vars: after.vars });
      const sinceRenewal = renewedAt === null ? null : Date.now() - renewedAt;
      const now = await read(page, expect);
      // what the vars cannot say, left to the person's eye (effects.json's shellStates.unread)
      const unread = EFFECTS.shellStates.unread.filter((u) => Object.entries(u.html).every(([k, v]) => after.html[k] === v)).map((u) => u.under);
      // a box the person folded or unfolded themselves shows as they left it
      const foldedByHand = (e) => e.box && ["on", "folded"].includes(e.expect) && ["on", "folded"].includes(now[e.name].seen)
        && [...steps.map((t) => t.action), action].some((a) => a.key?.startsWith(e.select + " "));
      const byHand = new Set(expect.filter(foldedByHand).map((e) => e.name));
      // an element only a person's click on another shows, which the rules say is hidden
      const clicked = new Set([...steps.map((t) => t.action), action].filter((a) => a.kind === "click").map((a) => a.key));
      const opened = (e) => now[e.name].seen === "on" && EFFECTS.shellStates.openedBy.some((o) => o.select === e.select && clicked.has(o.by));
      const waiting = (e) => waitsOn(EFFECTS, e.select, now[e.name].seen, after.facts);
      const openedByClick = new Set(expect.filter((e) => opened(e) || waiting(e)).map((e) => e.name));
      // an element shown while the pointer or the keyboard is on another, which the step left it on (effects.json's shellStates.hovered)
      const held = new Set();
      for (const h of EFFECTS.shellStates.hovered) if (await page.evaluate((w) => !!document.querySelector(`${w}:hover, ${w}:focus`), h.while)) held.add(h.select);
      const wrong = expect.filter((e) => now[e.name].seen !== e.expect && !byHand.has(e.name) && !opened(e) && !waiting(e) && !(held.has(e.select) && now[e.name].seen === "on")
        && !(now[e.name].seen === "on" && shownByRenewal(EFFECTS, e.select, sinceRenewal)) && !e.path.some((p) => byHand.has(p) || openedByClick.has(p))
        && !unread.some((u) => e.name === u || e.path.includes(u)))
        .map((e) => ({ ...e, seen: now[e.name].seen }));
      shell = { vars: after.vars, checked: expect.length, wrong };
    }
    // a click on the control clicked last, nothing a person could see having changed since, asks again what was answered
    const last = action.kind === "click" ? steps.findLastIndex((t) => t.action.kind === "click" && t.action.key === action.key) : -1;
    const quiet = (c) => c.categories.every((k) => EFFECTS.always.includes(k)) && !c.controls.added.length && !c.controls.removed.length && !c.controls.changed.length;
    const repeated = last >= 0 && steps.slice(last + 1).every((t) => quiet(t.change));
    const s = { i, action, family: fam, before, after, control, repeated, change: change(before, after, seen), heard, settled, writes: ownWrites(seen.writes), popups: [...seen.popups, ...lastPopups],
      reads: seen.reads, shell, width,
      // while its token is refused, the page renews it in the person's next click, Google's window included, whatever the click was for
      always: [...EFFECTS.always, ...bookkeeping(EFFECTS, before, after, action), ...(refusing ? ["signin", "popup", "settings", "storage.rauntruth-google-sign-in"] : [])], written, deadLinks: await deadLinks(after), previous: steps.length ? { ...steps.at(-1).full } : null };
    if (fam.writes !== 0) for (const [, name] of seen.writes) written.add(name);
    const found = [];
    for (const [name, check] of Object.entries(ORACLES)) for (const f of check(s)) found.push({ ...f, oracle: name });
    // a step that could not be done says nothing of the page but what it said meanwhile
    const real = error ? found.filter((f) => ["uncaught", "console", "leftTheMachine", "driveWrites"].includes(f.oracle)) : found;
    let shot = null, ownerShot = null;
    for (const f of real) {
      const had = findings.get(f.sig);
      if (had) { had.times++; had.steps.push(i); continue; }
      if (!shot) { shot = `shots/step-${String(i).padStart(3, "0")}.png`; await page.screenshot({ path: path.join(out, shot) }).catch((e) => { shot = null; error = "no screenshot: " + e.message; }); }
      const owners = ["call", "unfamiliar"].includes(f.class);
      if (owners && !ownerShot) ownerShot = await ownerScreenshot(page, path.join(out, `owner/step-${String(i).padStart(3, "0")}.png`)) && `owner/step-${String(i).padStart(3, "0")}.png`;
      findings.set(f.sig, { ...f, step: i, times: 1, steps: [i], shot, ownerShot: owners ? ownerShot : null });
      say(`  ${f.class}: ${f.what}`);
    }
    say(`${i} ${action.kind} ${action.key || action.event || action.press || ""}${error ? " (failed: " + error + ")" : ""} -> ${s.change.categories.join(" ")}`);
    steps.push({ i, action, offered: offered.map((o) => o.action.key || o.action.event).filter(Boolean), error, settled, change: s.change,
      writes: seen.writes, settings: seen.settings.length, asked: seen.asked.length, popups: seen.popups, downloads: seen.downloads, dialogs: seen.dialogs,
      heard: heard.map((m) => ({ line: m.line.slice(0, 400), expected: m.expected || !!m.allowed, late: !!m.late })), vars: after.vars,
      shell: shell && { checked: shell.checked, wrong: shell.wrong.map((e) => e.name) }, findings: real.map((f) => f.sig), full: { before, action, change: s.change } });
    await driver?.done({ i, action, error, settled, after, change: s.change, findings: real, seen });
    heard = [];
    lastPopups = seen.popups;
    // what the run has found so far, readable while it goes on
    if (i % 25 === 24) write(out, { world: { name: world.name, path: worldPath, about: world.about }, seed, budget, focus, plants, seconds: (Date.now() - started) / 1000,
      command: "(under way)", replayOf: args.replay || null, out, steps: steps.map(({ full, ...t }) => t), findings: [...findings.values()], finalShot: "" });
    before = after;
    if (page.isClosed()) break;
  }
  const finalShot = "shots/final.png";
  await page.screenshot({ path: path.join(out, finalShot) }).catch((e) => console.error("no final screenshot: " + e.message));
  stop();
  oracle.close();
  await w.close();
  for (const s of steps) delete s.full;
  const run = { world: { name: world.name, path: worldPath, about: world.about }, seed, budget, focus, plants, seconds: (Date.now() - started) / 1000,
    command: process.argv.slice(1).map((a) => (/^[\w./:@=,#-]+$/.test(a) ? a : `'${a}'`)).join(" ").replace(/^\S*explore\.mjs/, "node web-tests/explore/explore.mjs"),
    replayOf: args.replay || null, out, steps, findings: [...findings.values()], finalShot };
  write(out, run);
  return run;
}

// a screenshot meant for the owner: two device pixels to a CSS pixel, the page's own emulation put back after
export async function ownerScreenshot(page, file) {
  try {
    const cdp = await page.context().newCDPSession(page), { width, height } = page.viewportSize();
    await cdp.send("Emulation.setDeviceMetricsOverride", { width, height, deviceScaleFactor: 2, mobile: false });
    await frames(page);
    fs.writeFileSync(file, Buffer.from((await cdp.send("Page.captureScreenshot", { format: "png" })).data, "base64"));
    await cdp.send("Emulation.clearDeviceMetricsOverride");
    await cdp.detach();
    // the clear drops Playwright's own emulation too, which it sends afresh only for a viewport that changed
    await page.setViewportSize({ width: width + 1, height });
    await page.setViewportSize({ width, height });
    await frames(page);
    return true;
  } catch (e) {
    console.error("no owner screenshot: " + e.message.split("\n")[0]);
    return false;
  }
}

// the fewest of a run's steps that still find what it found: the steps up to the first finding of it, then as many
// as can go, half at a time, each try a replay of its own
function shrink(file, target) {
  const run = JSON.parse(fs.readFileSync(file, "utf8"));
  const f = run.findings.find((x) => x.sig === target) || run.findings[Number(target)];
  if (!f) throw new Error(`no finding ${target} in ${file}`);
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "shrink-"));
  let tries = 0;
  const fails = (actions) => {
    tries++;
    const at = path.join(dir, `try-${tries}`), plan = path.join(dir, `try-${tries}.json`);
    fs.writeFileSync(plan, JSON.stringify({ ...run, steps: actions.map((action, i) => ({ i, action })), findings: [] }));
    spawnSync(process.execPath, [fileURLToPath(import.meta.url), "--replay", plan, "--out", at, "--quiet"], { stdio: "ignore" });
    console.log(`try ${tries}: ${actions.length} step(s)`);
    try { return JSON.parse(fs.readFileSync(path.join(at, "steps.json"), "utf8")).findings.some((x) => x.sig === f.sig); } catch { return false; }
  };
  let actions = run.steps.slice(0, f.step + 1).map((s) => s.action);
  if (!fails(actions)) { console.log(`not found again by its first ${actions.length} steps: ${f.sig}`); return null; }
  for (let chunk = Math.ceil(actions.length / 2); chunk >= 1 && tries < 40; chunk = Math.floor(chunk / 2)) {
    for (let at = 0; at + chunk < actions.length && tries < 40;) {
      const fewer = [...actions.slice(0, at), ...actions.slice(at + chunk)];
      if (fails(fewer)) actions = fewer; else at += chunk;
    }
  }
  const shrunk = file.replace(/\.json$/, "") + ".shrunk.json";
  fs.writeFileSync(shrunk, JSON.stringify({ ...run, steps: actions.map((action, i) => ({ i, action })), findings: [f] }, null, 1) + "\n");
  console.log(`${actions.length} step(s) still find it (${tries} tries): node web-tests/explore/explore.mjs --replay ${shrunk}`);
  return shrunk;
}

// what a walk does to the world around the page, which a finding may be only the answer to; online undoes offline
const TROUBLES = ["offline", "expireToken", "signedOutElsewhere", "googleAnswers", "pickerAnswers", "driveThrottles", "driveAdded", "driveRemoved", "driveRenamed",
  "driveTrashed", "driveRewritten", "accessRemoved"];

// each finding of a run told by two replays of it, at once: as it was walked, and without the walk's troubles
async function confirm(file) {
  const run = JSON.parse(fs.readFileSync(file, "utf8")), dir = fs.mkdtempSync(path.join(os.tmpdir(), "confirm-"));
  if (!run.findings.length) { console.log("the run found nothing to confirm"); return []; }
  const actions = run.steps.slice(0, Math.max(...run.findings.map((f) => f.step)) + 1).map((s) => s.action);
  const troubled = actions.map((a, i) => ({ i, event: a.event })).filter((t) => TROUBLES.includes(t.event));
  const replay = (name, list) => new Promise((ok, no) => {
    const plan = path.join(dir, `${name}.json`), at = path.join(dir, name);
    fs.writeFileSync(plan, JSON.stringify({ ...run, steps: list.map((action, i) => ({ i, action })), findings: [] }));
    spawn(process.execPath, [fileURLToPath(import.meta.url), "--replay", plan, "--out", at, "--quiet"], { stdio: ["ignore", "ignore", "inherit"] }).on("exit", (code) => {
      // a replay that broke says nothing of the findings, and is not one that found none
      try { ok(new Set(JSON.parse(fs.readFileSync(path.join(at, "steps.json"), "utf8")).findings.map((f) => f.sig))); } catch (e) { no(new Error(`the replay ${name} did not finish (exit ${code}): ${e.message}`)); }
    });
  });
  const [again, calm] = await Promise.all([replay("again", actions),
    troubled.length ? replay("without-troubles", actions.filter((a) => a.event !== "online" && !TROUBLES.includes(a.event))) : null]);
  const said = run.findings.map((f) => {
    const troubles = troubled.filter((t) => t.i <= f.step).map((t) => `${t.event} (step ${t.i})`);
    return { sig: f.sig, class: f.class, what: f.what, step: f.step, troubles,
      verdict: !again.has(f.sig) ? "not found again" : !troubles.length || calm.has(f.sig) ? "holds" : "only after what the walk did to the world" };
  });
  const out = path.join(path.dirname(file), "confirmed.json");
  fs.writeFileSync(out, JSON.stringify(said, null, 1) + "\n");
  for (const f of said) console.log(`${f.verdict}: ${f.class}: ${f.what}${f.verdict.startsWith("only") ? ` [${f.troubles.join(", ")}]` : ""}`);
  console.log(out);
  return said;
}

// run as a command, and not when the walk is taken by another script
if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  if (args.shrink) {
    process.exit(shrink(args.shrink, args.finding) ? 0 : 1);
  }
  if (args.confirm) {
    await confirm(args.confirm).catch((e) => { console.error(e.message); process.exit(2); });
    process.exit(0);
  }
  let run;
  if (args.replay) {
    const plan = JSON.parse(fs.readFileSync(args.replay, "utf8"));
    const steps = plan.steps.slice(0, args.upto === undefined ? undefined : Number(args.upto) + 1).map((s) => s.action);
    const world = { name: plan.world.name, ...JSON.parse(fs.readFileSync(plan.world.path, "utf8")) };
    const out = path.resolve(args.out || path.join(path.dirname(args.replay), "replay"));
    run = await walk({ world, worldPath: plan.world.path, seed: plan.seed, budget: steps.length, focus: plan.focus, plants: plan.plants, out, replay: steps });
  } else {
    const worldPath = worldFile(args.world || "visitor"), name = path.basename(worldPath, ".json"), seed = Number(args.seed ?? 1);
    const world = { name, ...JSON.parse(fs.readFileSync(worldPath, "utf8")) };
    const focus = [...(args.focus ? args.focus.split(",").filter(Boolean) : []), ...(args["focus-diff"] ? focusFromDiff(args["focus-diff"]) : [])];
    const out = path.resolve(args.out || path.join(os.tmpdir(), "explore", `${name}-s${seed}`));
    run = await walk({ world, worldPath, seed, budget: Number(args.steps ?? 60), focus, plants: args.plant, out });
  }
  const by = (c) => run.findings.filter((f) => f.class === c).length;
  console.log(`${run.steps.length} steps, ${by("bug")} bug(s), ${by("gap")} gap(s), ${by("call")} call(s), ${by("unfamiliar")} unfamiliar: ${path.join(run.out, "summary.md")}`);
  process.exit(run.findings.length ? 1 : 0);
}
