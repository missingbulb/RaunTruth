// A study's key and its addresses (web/shell/study_key.js, req/shell/study/key-and-address): the id of a study
// the site lists, or its root's store and id; the stores' own code reads the links, and no store is asked anything.
// Run: node web-tests/test_study_key.mjs
import assert from "node:assert/strict";
import { addressOf, isListed, keyOf, rootOf, setupAddressOf, studyAt } from "../web/shell/study_key.js";

// the stores' modules look for the site's settings there as they load
globalThis.window = globalThis;
const { systems } = await import("../web/storage/systems.js");
const { studyLine } = await import("../web/shell/problem_report.js");

const cases = [];
const test = (name, fn) => cases.push([name, fn]);
const HOME = "/app/";
const at = (address) => studyAt(new URL(address, "https://acme.example"), HOME);

// a folder's link as a person pastes it, its root's key, and the key as the address spells it
const ROOTS = [
  { kind: "drive", pasted: "https://drive.google.com/drive/u/1/folders/1AcmeFolder_x-y?usp=sharing",
    key: "drive:1AcmeFolder_x-y", spelled: "drive:1AcmeFolder_x-y" },
  { kind: "dropbox", pasted: "https://www.dropbox.com/scl/fo/acme/b?rlkey=k1&st=s&dl=0",
    key: "dropbox:https://www.dropbox.com/scl/fo/acme/b?rlkey=k1",
    spelled: "dropbox:https://www.dropbox.com/scl/fo/acme/b%3Frlkey%3Dk1" },
  { kind: "onedrive", pasted: "https://acme.sharepoint.com/:f:/g/personal/Ec+me?e=abc",
    key: "onedrive:https://acme.sharepoint.com/:f:/g/personal/Ec+me",
    spelled: "onedrive:https://acme.sharepoint.com/:f:/g/personal/Ec%2Bme" },
];

test("every store's root goes from a pasted link to its key, to its address, and back to the same root", () => {
  assert.deepEqual(ROOTS.map((r) => r.kind), systems.all.map((s) => s.kind), "a case for each store");
  for (const { kind, pasted, key, spelled } of ROOTS) {
    const found = rootOf(pasted, systems);
    assert.equal(found?.system.kind, kind, pasted);
    assert.equal(keyOf(found.system, found.id), key);
    assert.equal(addressOf(HOME, key), `/app/?study=${spelled}`);
    assert.equal(setupAddressOf(HOME, key), `/app/setup?study=${spelled}`);
    const addresses = [addressOf(HOME, key), setupAddressOf(HOME, key), `/app/?study=${encodeURIComponent(key)}`];
    for (const address of addresses) assert.equal(at(address), key, address);
    const again = rootOf(key, systems);
    assert.equal(again?.system.kind, kind);
    assert.equal(again.id, found.id);
    assert.deepEqual(systems.ofLink(again.link)?.link, { kind: "folder", id: found.id }, again.link);
  }
});

test("a link pasted as the address's study names its root, escaped or not", () => {
  for (const { pasted, key } of ROOTS) for (const text of [encodeURIComponent(pasted), pasted.replace("+", "%2B")]) {
    const found = rootOf(at(`/app/?study=${text}`), systems);
    assert.equal(found && keyOf(found.system, found.id), key, text);
  }
});

test("what the address's own marks are in a root comes back as it was", () => {
  const key = "dropbox:https://www.dropbox.com/scl/fo/a%2Fb%3Ac/d?rlkey=k%26%23+1";
  const address = addressOf(HOME, key);
  assert.equal(at(address + "#abcdef0"), key);
  assert.equal(new URL(address, "https://acme.example").hash, "");
});

test("a listed study keeps its id as its key and its address", () => {
  assert.equal(isListed("acme-study_2"), true);
  assert.equal(addressOf(HOME, "acme-study_2"), "/app/acme-study_2");
  assert.equal(setupAddressOf(HOME, "acme-study_2"), "/app/setup?study=acme-study_2");
  for (const address of ["/app/acme-study_2", "/app/acme-study_2.html", "/app/acme-study_2#abcdef0",
    "/app/?study=acme-study_2", "/app/index.html?study=acme-study_2", "/app/setup?study=acme-study_2",
    "/app/setup.html?study=acme-study_2"]) assert.equal(at(address), "acme-study_2", address);
  assert.equal(rootOf("acme-study_2", systems)?.link, undefined);
  // as long as a Drive id, which alone could be a file's
  assert.equal(rootOf("acme-study-of-a-long-name", systems)?.link, undefined);
});

test("a problem report, which is public, names a root by its store and code, never by what opens it", () => {
  for (const { key } of ROOTS) {
    const { system, id, link } = rootOf(key, systems);
    const line = studyLine({ id: key, code: "acme", title: "Ours", stage: "Setup", root: link }, systems);
    assert.ok(line.includes("acme") && line.includes(system.label), line);
    assert.ok(!line.includes(id) && !line.includes("rlkey") && !line.includes("http"), line);
  }
  assert.ok(studyLine({ id: "acme", code: "acme", title: "Acme" }, systems).includes("(acme)"));
});

test("an address naming no study gives none", () => {
  const none = ["/app/", "/app/index.html", "/app/?study=", "/app/setup", "/app/setup.html", "/elsewhere/"];
  for (const address of none) assert.equal(at(address), null, address);
});

test("a key that is no root of a store the page knows is refused", () => {
  const bad = ["", ":", "drive:", ":1AcmeFolder_x-y", "acmestore:1AcmeFolder_x-y", "drive:short",
    "drive:1AcmeFolder_x-y/more", "drive:1AcmeFolder_x-y ", "Drive:1AcmeFolder_x-y",
    "drive:https://drive.google.com/drive/folders/1AcmeFolder_x-y", "dropbox:acme",
    "dropbox:https://acme.example/scl/fo/acme/b", "dropbox:https://www.dropbox.com/scl/fo/acme/b?rlkey=k1&dl=0",
    "dropbox:https://www.dropbox.com/scl/fi/acme/b.png?rlkey=k1", "onedrive:https://www.dropbox.com/scl/fo/acme/b",
    "onedrive:https://1drv.ms/i/acme", "https://acme.example/folders",
    "https://drive.google.com/file/d/1AcmeFile_x-yz/view"];
  for (const key of bad) {
    assert.equal(rootOf(key, systems)?.link, undefined, key);
    assert.equal(isListed(key), false, key);
  }
});

let failed = 0;
for (const [name, fn] of cases) {
  try { fn(); console.log(`ok - ${name}`); } catch (e) { failed++; console.error(`not ok - ${name}\n${e.stack}`); }
}
process.exit(failed ? 1 : 0);
