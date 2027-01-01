// The keys a study has the shell delete from this browser (req/shell/ground-truth/old-stores, web/study/old_keys.js): none
// that could be the shell's or another study's. Run under Node, which has no page: node web-tests/test_old_keys.mjs
//
// How it works: it reads the shell's scripts as text for the constants the page names its stored keys by, and each
// study's study.json for the old keys it lists.
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { SHELLS, anothers } from "../web/study/old_keys.js";

const ROOT = path.join(import.meta.dirname, "..");
const scripts = ["base", "shell", "storage", "study", "study-management"].flatMap((d) => fs.readdirSync(path.join(ROOT, "web", d), { recursive: true }).filter((f) => f.endsWith(".js")).map((f) => path.join(ROOT, "web", d, f)));
const code = scripts.map((f) => fs.readFileSync(f, "utf8")).join("\n");
const named = Object.fromEntries([...code.matchAll(/\b([A-Z][A-Z_]+) = ["`]([^"`$]+)/g)].map(([, name, key]) => [name, key]));
// every key the page reads or writes in the browser's storage by a name, but those it only deletes
const keys = [...new Set([...code.matchAll(/(?:localStorage\.[gs]etItem|readJSON|writeJSON)\(([A-Z][A-Z_]+)\b/g), ...code.matchAll(/^ {2}\[([A-Z][A-Z_]+)\]: /gm)].map(([, name]) => named[name]))];
const studies = fs.readdirSync(path.join(ROOT, "studies")).filter((id) => fs.existsSync(path.join(ROOT, "studies", id, "study.json")));
const keeps = Object.fromEntries(studies.map((id) => [id, JSON.parse(fs.readFileSync(path.join(ROOT, "studies", id, "study.json"), "utf8")).keeps ?? {}]));
const whose = { own: "acme", studies: ["acme", "acme-two", "other"], shells: [SHELLS, "acme-mask-v1:"] };

const tests = {
  "each of the shell's keys begins as the shell's do"() {
    assert.ok(keys.length >= 20, `found only ${keys}`);
    assert.deepEqual(keys.filter((k) => !k?.startsWith(SHELLS)), []);
  },
  "an old key is refused where it starts like a key of the shell's, or is the start of one"() {
    for (const k of keys) for (const old of [k, k + ":", k.slice(0, 4), k.slice(0, -1)]) assert.ok(anothers(old, whose), old);
    for (const old of ["", "r", "acme-", "acme-mask-v1:", "acme-mask-v1:one.tif"]) assert.ok(anothers(old, whose), old);
  },
  "an old key is refused where it may be another study's"() {
    for (const old of ["other-marks:", "oth", "acme-two-marks:", "acme-t"]) assert.ok(anothers(old, whose), old);
  },
  "an old key is the study's own under its id, or under a name no one else's starts with"() {
    for (const old of ["acme-marks-v1:", "acme-show-v1", "mv-acme:"]) assert.ok(!anothers(old, whose), old);
    assert.ok(!anothers("acme-two-marks:", { ...whose, own: "acme-two" }), "the study of the longer name");
  },
  "no study's old keys meet a key of the shell's or of another study's"() {
    const wrong = studies.flatMap((id) => {
      const others = studies.filter((o) => o !== id).flatMap((o) => [...(keeps[o].old ?? []), ...(keeps[o].settings ? [keeps[o].settings.key] : [])]);
      return (keeps[id].old ?? []).filter((old) => anothers(old, { own: id, studies, shells: [SHELLS, id + "-mask-v1:", ...keys, ...others] })).map((old) => [id, old]);
    });
    assert.deepEqual(wrong, []);
  },
};
for (const [name, test] of Object.entries(tests)) { test(); console.log("ok: " + name); }
