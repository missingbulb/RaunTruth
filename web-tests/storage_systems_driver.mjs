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
const { registry, systems } = await page("systems.js"), { storeWait } = await page("store_wait.js"), { Answer, Pending, ok } = await page("outcomes.js");

function made(kind) {
  const asked = [];
  return { kind, asked, wait: storeWait(kind, 60000), use() {},
    parse: (text) => { const m = text.match(new RegExp(`^https://${kind}\\.example/(\\w+)$`)); return m ? { kind: "folder", id: m[1] } : null; },
    name: (id) => { asked.push(id); return new Pending(Promise.resolve(new Answer(ok(`${id} at ${kind}`)))); } };
}
const acme = made("acme"), birch = made("birch"), two = registry([acme, birch]);
const kindOf = (s) => s?.kind ?? null;
const names = [];
for (const s of [acme, birch, acme, birch]) names.push(await two.store(s).name("same").orThrow());
birch.wait.begin();

console.log("storage-systems: " + JSON.stringify({
  links: ["https://acme.example/a1", "https://birch.example/b1", "https://other.example/c1", "", null].map((l) => { const at = two.ofLink(l); return at && [at.system.kind, at.link.id]; }),
  studies: [{ root: "https://birch.example/b1" }, {}, null].map((m) => kindOf(two.ofStudy(m))),
  sources: ["acme", "birch", "local", undefined].map((kind) => kindOf(two.ofSource({ kind }))),
  kept: [{ kind: "birch" }, {}, { kind: "gone" }].map((e) => kindOf(two.ofKept(e))),
  names, asked: [acme.asked, birch.asked], sameLayer: two.store(acme) === two.store(acme),
  waiting: [two.store(acme).wait.on(), two.store(birch).wait.on()],
  own: systems.all.map((s) => ({ kind: s.kind, facts: s.facts, waitKey: s.wait.key, others: systems.all.filter((o) => o !== s).map((o) => !!o.parse(s.sharing.link("folder", "0123456789abcdefghij"))),
    parsed: ["file", "folder"].map((kind) => s.parse(s.sharing.link(kind, "0123456789abcdefghij"))) })),
}));
