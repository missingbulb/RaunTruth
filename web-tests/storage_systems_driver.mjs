// req/shell/drive/systems: which storage system a link, a study, an image and a kept entry are of, and what two systems keep
// apart, with two made-up systems given to the page's own registry under Node; then the answers each of the page's own systems
// gives of itself.
//   node web-tests/storage_systems_driver.mjs   prints `storage-systems: {...}`, which test_storage_systems.py asserts on
// How it works: no browser and no network. The registry (web/storage/systems.js) takes a list of systems, so the case hands it two
// whose links are https://<kind>.example/<id> and whose reads answer what the case says; the browser's storage is a Map.
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { driveUnderNode } from "./fakes/google_drive_under_node.mjs";

driveUnderNode({ apiKey: "stand-in-key" });
const saved = new Map();
globalThis.localStorage = /** @type {Storage} */ (/** @type {unknown} */ ({ getItem: (k) => saved.get(k) ?? null, setItem: (k, v) => saved.set(k, String(v)), removeItem: (k) => saved.delete(k) }));
const page = (at) => import(pathToFileURL(path.join(path.dirname(fileURLToPath(import.meta.url)), "..", "web", "storage", at)).href);
const { registry, systems } = await page("systems.js"), { storeWait } = await page("store_wait.js"), { studyStore } = await page("study_store.js"), { members } = await page("../shell/members.js"), { Answer, Pending, ok } = await page("outcomes.js");

function made(kind) {
  const asked = [], wrote = [];
  let watch = () => {};
  return { kind, asked, wrote, label: kind, ready: true, wait: storeWait(kind, 60000), signedAs: null, use(s) { this.signedAs = s; }, watched: (w) => { watch = w; }, begins: () => watch(false, "a file"),
    received: () => asked.length, cite: (src) => ({ [kind]: src.id }), study: (m) => ({ root: m?.root ?? null }),
    writer: () => ({ share: (id) => { wrote.push(id); return new Pending(Promise.resolve(new Answer(ok(undefined)))); } }),
    parse: (text) => { const m = text.match(new RegExp(`^https://${kind}\\.example/(\\w+)$`)); return m ? { kind: "folder", id: m[1] } : null; },
    readable: (ids) => { asked.push(ids); return new Pending(Promise.resolve(new Answer(ok(ids.map((id) => !id.startsWith("closed")))))); },
    name: (id) => { asked.push(id); return new Pending(Promise.resolve(new Answer(ok(`${id} at ${kind}`)))); } };
}
const acme = made("acme"), birch = made("birch"), two = registry([acme, birch]);
const kindOf = (s) => s?.kind ?? null;
const names = [];
for (const s of [acme, birch, acme, birch]) names.push(await two.store(s).name("same").orThrow());
birch.wait.begin();

// the store of the study on show, everything of it held from before any study came in
const A = { root: "https://acme.example/a1" }, B = { root: "https://birch.example/b1" };
let shown = null;
const [acme2, birch2] = [made("acme"), made("birch")], follow = studyStore(registry([acme2, birch2]), () => shown);
const held = { wait: follow.wait, fresh: follow.fresh, writer: follow.writer({}) }, heard = [];
follow.use({ who: "the sign-in", signedIn: () => false }); follow.watched((sending, what, system) => { heard.push(system.kind); });
const labels = [follow.label], waits = [];
for (const m of [B, A]) {
  shown = m;
  labels.push(follow.label); waits.push(held.wait.on());
  await follow.name("n").orThrow(); await held.fresh.name("f").orThrow(); await held.writer.share("s").orThrow();
}
acme2.begins(); birch2.begins();
const opens = { onAcme: [A, B, {}].map((m) => follow.opens(m)) };
shown = B; opens.onBirch = [A, B, {}].map((m) => follow.opens(m));
const sources = { owns: ["acme", "birch", "local"].map((kind) => follow.owns({ kind })), cite: follow.cite({ kind: "acme", id: "i" }) };
// a study with no root of its own: the pasted link's system, which a rooted study never takes
shown = {};
const pasted = [follow.linked("https://birch.example/x1"), follow.label, follow.linked("https://other.example/x1"), follow.label];
shown = A;
pasted.push(follow.label);

// where a study may open from, and the one a study with no root of its own opens from once chosen
let free = null;
const chosen = studyStore(registry([made("acme"), made("birch")]), () => free), places = () => chosen.from().map((s) => s.kind);
const ways = { rootless: places(), first: chosen.kind };
chosen.pick("birch"); ways.picked = chosen.kind;
free = A; ways.rooted = places(); chosen.pick("birch"); ways.stays = chosen.kind;

// its functions taken out before the study came in, as a part of the page keeps them
let late = null;
const [acme4, birch4] = [made("acme"), made("birch")], early = studyStore(registry([acme4, birch4]), () => late), { name } = early, { share } = early.writer({});
late = B;
await name("n").orThrow(); await share("s").orThrow();
const taken = { asked: [acme4.asked, birch4.asked], wrote: [acme4.wrote, birch4.wrote] };

// the listed studies, asked each of its own system
const [acme3, birch3] = [made("acme"), made("birch")], listed = registry([acme3, birch3]).byStore([{ id: "one", root: A.root }, { id: "two", root: B.root }, { id: "none" }, { id: "three", root: "https://acme.example/closed3" }]);
const list = { members: await members(listed), asked: [acme3.asked, birch3.asked] };

// an item of each kind by the id each of the page's own systems knows it by, one of Dropbox or OneDrive read by its link being known by the link
const ids = (s) => (s.kind === "dropbox" ? { file: "https://www.dropbox.com/scl/fi/abc123/scan.png?rlkey=k1", folder: "https://www.dropbox.com/scl/fo/abc123/hash?rlkey=k1" } : s.kind === "onedrive" ? { file: "https://1drv.ms/i/c/abc123/IQabc", folder: "https://1drv.ms/f/c/abc123/IgAbc" } : { file: "0123456789abcdefghij", folder: "0123456789abcdefghij" });
console.log("storage-systems: " + JSON.stringify({
  links: ["https://acme.example/a1", "https://birch.example/b1", "https://other.example/c1", "", null].map((l) => { const at = two.ofLink(l); return at && [at.system.kind, at.link.id]; }),
  studies: [{ root: "https://birch.example/b1" }, {}, null].map((m) => kindOf(two.ofStudy(m))),
  sources: ["acme", "birch", "local", undefined].map((kind) => kindOf(two.ofSource({ kind }))),
  kept: [{ kind: "birch" }, {}, { kind: "gone" }].map((e) => kindOf(two.ofKept(e))),
  names, asked: [acme.asked, birch.asked], sameLayer: two.store(acme) === two.store(acme),
  shown: { labels, waits, opens, sources, pasted, heard, asked: [acme2.asked, birch2.asked], wrote: [acme2.wrote, birch2.wrote], signedAs: [acme2, birch2].map((s) => s.signedAs?.who), received: follow.received() },
  list, ways, taken, waiting: [two.store(acme).wait.on(), two.store(birch).wait.on()],
  own: systems.all.map((s) => ({ kind: s.kind, facts: s.facts, waitKey: s.wait.key, others: systems.all.filter((o) => o !== s).map((o) => !!o.parse(s.sharing.link("folder", ids(s).folder))),
    parsed: ["file", "folder"].map((kind) => s.parse(s.sharing.link(kind, ids(s)[kind]))) })),
}));
