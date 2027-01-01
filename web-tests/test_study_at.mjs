// The study an address names (web/shell/study_at.js, req/shell/study/key-and-address, req/shell/study/code-entry): a study the site
// ships or the one a root's settings file says, and what is answered where there is none, with what each asks of the site and of Drive.
// Run: node web-tests/test_study_at.mjs
// How it works: no browser. The Drive fake under Node (fakes/google_drive_under_node.mjs) takes Node's fetch, the site's own files
// are answered by a fake server here, and only then are the page's modules imported. The cases in covering()
// (instruments/store_cells.mjs) are store-matrix claims, proven by Node's count of the calls of the place's own handler.
import { isDeepStrictEqual } from "node:util";
import { check } from "./checks.mjs";
import { answersFetch } from "./fakes/node_fetch.mjs";
import { driveUnderNode } from "./fakes/google_drive_under_node.mjs";
import { SCOPES } from "./fakes/google_sign_in.mjs";
import { covering, underNode } from "./instruments/store_cells.mjs";
import { foldersOn } from "./world.mjs";

const TOKEN = "stand-in-token", PERSON = "tagger@acme.example";
const kept = new Map();
globalThis.localStorage = { getItem: (k) => kept.get(k) ?? null, setItem: (k, v) => kept.set(k, String(v)), removeItem: (k) => kept.delete(k) };
const same = (got, want, what) => check(isDeepStrictEqual(got, want), what, got);

// the site: the study.json of each study it ships, and every one asked for
const LINK = "https://drive.google.com/drive/folders/";
const SHIPPED_ROOT = "1AcmeShippedRoot_x";
const site = { asked: [], down: false, studies: {
  nodes: { title: "Acme Nodes", stage: "Public", root: LINK + SHIPPED_ROOT },
  vessels: { title: "Acme Vessels", stage: "Setup" },
} };
answersFetch({ matches: /^\.\.\/studies\//, config: {}, respond: ({ url }) => {
  site.asked.push(url);
  const study = site.studies[url.match(/^\.\.\/studies\/([^/]+)\/study\.json$/)?.[1]];
  if (site.down) return null;
  return study ? { status: 200, contentType: "application/json", body: JSON.stringify(study) } : { status: 404, body: "" };
} });
const { drive, signIn: google } = driveUnderNode({ apiKey: "stand-in-key" });
const { systems } = await import("../web/storage/systems.js");
const { read, rootReader } = await import("../web/storage/study_root.js");
const directory = await import("../web/shell/study_directory.js");
const { studyFinder } = await import("../web/shell/study_at.js");

const folders = foldersOn(drive), store = systems.store(systems.ofKind("drive"));
let signed = false;
function signsIn(on) {
  signed = on;
  if (on) google.signedIn({ token: TOKEN, email: PERSON, scopes: SCOPES, until: Date.now() + 3600e3 });
  store.use(on ? { signedIn: () => true, whose: () => PERSON, token: () => TOKEN, forRead: async () => TOKEN, refused() {} } : null);
}
const online = (on) => Object.defineProperty(navigator, "onLine", { value: on, configurable: true });
const LISTED = Object.entries(site.studies).map(([id, s]) => ({ id, ...s }));
const madeWith = (listed) => studyFinder({ systems, listed: async () => listed, signIn: { of: () => ({ signedIn: () => signed }) }, calls: { during: (_server, _what, run) => run() } });
const at = madeWith(LISTED);

let n = 0;
// a root of its own for each case, its settings file saying keys; none: the root holds no settings file
function lab(keys) {
  const f = folders.folder(`Lab ${++n}`).public();
  return { f, id: f.id, key: `drive:${f.id}`, root: `${LINK}${f.id}?usp=sharing`, ...(keys === undefined ? {} : { said: f.saysStudy(keys) }) };
}
const nodes = { code: { builtin: "nodes" } };
// what was asked of the site and of Drive while run ran
async function asking(run) {
  const from = drive.calls.length, sites = site.asked.length, value = await run();
  return { value, drive: drive.calls.slice(from).map((c) => c.kind), site: site.asked.slice(sites) };
}
// an address's study found and opened, as a page does with no refusal between
async function opened(given, finder = at) {
  const found = await finder.find(given);
  return found.kind === "ok" ? finder.open(found.value) : found;
}
const files = (...ids) => ids.map((id) => `../studies/${id}/study.json`);
// the device's copy of what a study's settings file said
const copied = (key, entry) => directory.keep({ ...directory.kept(), [key]: entry });

// ---------- a study the site ships ----------
{
  const found = await asking(() => at.find("nodes")), placed = found.value.value;
  same([placed?.id, placed?.root, placed?.stage], ["nodes", LINK + SHIPPED_ROOT, "Public"], "a shipped id is found with its root and its stage");
  const open = await asking(() => at.open(placed)), m = open.value.value;
  same([m?.id, m?.code, m?.root, m?.title, m?.page], ["nodes", "nodes", LINK + SHIPPED_ROOT, "Acme Nodes", "web/nodes.js"], "and opens as itself, its code its own");
  same([found.site, found.drive, open.site, open.drive], [files("nodes"), [], [], []], "asking for its study.json once, and nothing of the store");
  const rootless = (await opened("vessels")).value;
  same([rootless?.id, rootless?.code, rootless?.root], ["vessels", "vessels", undefined], "one with no root opens with none");
}
{
  const other = await asking(() => opened("acme-none"));
  same([other.value, other.drive], [{ kind: "none" }, []], "an id the site does not ship names no study");
  const strange = await asking(() => opened("../nodes"));
  same([strange.value, strange.site, strange.drive], [{ kind: "none" }, [], []], "what is neither an id nor a root names none, and is asked of no one");
  site.down = true;
  const down = await opened("nodes");
  site.down = false;
  same([down.kind, down.why], ["unknown", "failed"], "a shipped id the site did not answer for is not said to be none");
}

// ---------- a shipped study's root, by its key or a link ----------
for (const given of [`drive:${SHIPPED_ROOT}`, `https://drive.google.com/drive/u/1/folders/${SHIPPED_ROOT}?usp=sharing`]) {
  const r = await asking(() => opened(given));
  same([r.value.value?.id, r.value.value?.code, r.site, r.drive], ["nodes", "nodes", files("nodes"), []], `a shipped study's root opens at its id: ${given}`);
}

// ---------- any other root ----------
{
  const l = lab({ ...nodes, title: "Lab nodes" });
  const found = await asking(() => at.find(l.key));
  same([found.value.value?.id, found.value.value?.root, found.site, found.drive], [l.key, l.root, [], []], "a root is found with no request, for the page to ask whether it may open");
  const open = await asking(() => at.open(found.value.value)), m = open.value.value;
  same([m?.id, m?.code, m?.root, m?.page], [l.key, "nodes", l.root, "web/nodes.js"], "it opens under its key, running the code its settings file names");
  same([open.drive, open.site], [["list", "download"], files("nodes")], "asking for its listing, its settings file and its code's study.json");
  const later = await asking(() => read(rootReader(store), l.id).orThrow());
  same([later.value.title, later.drive], ["Lab nodes", []], "the page's own read of the settings file then asks nothing more");
  const pasted = await at.find(`https://drive.google.com/drive/folders/${l.id}?usp=sharing`);
  same(pasted.value?.id, l.key, "a pasted link of the root is found as its key");
}
for (const [what, why, keys] of [
  ["no settings file", "no-file"],
  ["a settings file naming no code", "no-code", { title: "Lab" }],
  ["code the site does not ship", "not-shipped", { code: { builtin: "acme-none" } }],
  ["code named by a path", "not-shipped", { code: { builtin: "../studies/nodes" } }],
  ["code named as an object's own member", "not-shipped", { code: { builtin: "constructor" } }],
]) {
  const r = await asking(() => opened(lab(keys).key));
  same([r.value, r.site], [{ kind: "unrunnable", why }, []], `a root with ${what} holds no study this site can run, and the site is asked for no file`);
}

// ---------- the store not giving the root, or not answering ----------
const subject = underNode({ drive, signIn: google });
{
  const gone = await asking(() => opened("drive:1AcmeGoneRoot_xyz"));
  same([gone.value.kind, gone.drive, gone.site], ["missing", ["list"], []], "a root that is gone is missing, not one with no study");
  signsIn(true);
  const l = lab(nodes), found = (await at.find(l.key)).value;
  await covering(subject, "study-at.root", "id", "unshared", async () => {
    l.f.private().readableBy("other@acme.example");
    same((await at.open(found)).kind, "missing", "a root no longer shared with the account is missing, as Drive says it");
  });
  drive.limit = "insufficientFilePermissions";
  same((await opened(lab(nodes).key)).kind, "denied", "a root the store refuses to read is denied");
  drive.limit = null;
  signsIn(false);
}
{
  const l = lab(nodes);
  drive.outage = "down";
  const r = await asking(() => opened(l.key));
  drive.outage = null;
  same([r.value.kind, !!r.value.error, r.site], ["unknown", true, []], "the store not answering is not a root with no study");
  same((await opened(l.key)).value?.code, "nodes", "and the root opens once it answers");
}
{
  const l = lab(nodes);
  await covering(subject, "study-at.settings", "id", "throttled", async () => {
    drive.outage = "throttled";
    same((await opened(l.key)).kind, "unknown", "a settings file listed and not read is not one naming no code");
    drive.outage = null;
  });
  same((await opened(l.key)).value?.code, "nodes", "and is read when asked again");
}
{
  const l = lab(nodes);
  await covering(subject, "study-at.settings", "id", "deleted", async () => {
    await store.all(l.id).orThrow();
    folders.removeFile(l.f.studyFile());
    same(await opened(l.key), { kind: "unrunnable", why: "no-file" }, "a settings file deleted since the root was listed is none");
  });
}
{
  const l = lab(nodes);
  folders.rewriteFile(l.f.studyFile(), "{ damaged");
  const r = await opened(l.key);
  same([r.kind, r.why], ["unknown", "failed"], "a settings file that does not read is not one naming no code");
}
{
  const l = lab(nodes), unlisted = await asking(() => madeWith([]).find(`drive:${SHIPPED_ROOT}`));
  same([unlisted.value.kind, unlisted.drive], ["unknown", []], "with the site's own list not read, no root is taken for one the site does not ship");
  site.down = true;
  same((await opened(l.key)).kind, "unknown", "nor is the code said to be missing where the site did not answer for it");
  site.down = false;
}

// ---------- the device's copy ----------
{
  const l = lab(nodes), none = lab(nodes);
  copied(l.key, { title: "Lab", stage: "Develop", code: "nodes", signedIn: false });
  online(false);
  const r = await asking(() => opened(l.key));
  same([r.value.value?.id, r.value.value?.code, r.value.value?.root, r.drive], [l.key, "nodes", l.root, []], "offline, a root opens by the device's copy of its code");
  same([r.value.value?.title, r.value.value?.stage], ["Lab", "Develop"], "by its own name and stage, not those of the study whose code it runs");
  await covering(subject, "study-at.root", "id", "offline", async () => {
    const bare = await opened(none.key);
    same([bare.kind, bare.why], ["unknown", "offline"], "offline with no copy, the store could not say");
  });
  online(true);
  const on = await asking(() => opened(l.key));
  same([on.value.value?.code, on.drive], ["nodes", []], "online too the copy is taken, and the store asked nothing");
}
{
  const l = lab(nodes);
  copied(l.key, { code: "nodes", signedIn: true });
  same((await asking(() => opened(l.key))).drive, ["list", "download"], "a copy read signed in is not taken signed out");
  copied(l.key, { code: "acme-none", signedIn: false });
  same((await opened(l.key)).value?.code, "nodes", "a copy naming code the site does not ship gives way to the settings file");
}
{
  const l = lab({ code: { builtin: "vessels" }, title: "Lab vessels" });
  copied(l.key, { code: "nodes", signedIn: false });
  const mounted = (await opened(l.key)).value, doc = (await read(rootReader(store), l.id).orThrow()).doc;
  same([mounted?.code, at.moved(mounted, null)], ["nodes", false], "a copy out of date opens as it says, and a settings file not read says nothing against it");
  same(at.moved(mounted, doc), true, "the settings file naming other code says the study is to come in again");
  same(directory.kept()[l.key], { title: "Lab vessels", code: "vessels", signedIn: false }, "with the copy put right");
  const again = (await opened(l.key)).value;
  same([again?.code, at.moved(again, doc)], ["vessels", false], "so it comes in on that code, once");
  const before = kept.get(directory.DIRECTORY);
  same([at.moved((await opened("nodes")).value, { code: { builtin: "vessels" } }), kept.get(directory.DIRECTORY)], [false, before], "a shipped study stays on its own code, whatever its file says");
  const codeless = at.moved(again, { title: "Lab" });
  same([codeless, await opened(lab({ title: "Lab" }).key)], [true, { kind: "unrunnable", why: "no-code" }], "code taken out of the file is a change too");
}
