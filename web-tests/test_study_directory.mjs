// The study directory's reading of a settings file (web/shell/study_directory.js, req/shell/study/directory,
// req/shell/study/code-entry): the code a file names is kept beside its title and stage, and a copy naming another is out of date.
// Run: node web-tests/test_study_directory.mjs
import assert from "node:assert/strict";
import { valuesOf, differs, overlaid, refreshed } from "../web/shell/study_directory.js";
import { ok, now } from "../web/storage/outcomes.js";

const cases = [];
const test = (name, fn) => cases.push([name, fn]);

test("a file's code is the built-in study it names", () => {
  assert.deepEqual(valuesOf({ title: "Ours", stage: "Setup", code: { builtin: "acme" } }), { title: "Ours", stage: "Setup", code: "acme" });
});

test("a code in any other shape is none, and the rest of the file is read all the same", () => {
  for (const code of [undefined, null, "acme", 3, [], ["acme"], {}, { builtin: "" }, { builtin: " " }, { builtin: 3 }, { builtin: null }, { url: "https://acme.example" }, { builtin: "acme", from: "elsewhere" }]) {
    assert.deepEqual(valuesOf({ title: "Ours", code }), { title: "Ours" }, JSON.stringify(code));
  }
});

test("a copy differs from a file that names another code, gains one or loses it, and not from one naming the same", () => {
  const copy = { a: { title: "Ours", code: "acme" }, b: { title: "Ours" } };
  assert.equal(differs(copy, "a", { title: "Ours", code: "acme" }), false);
  assert.equal(differs(copy, "a", { title: "Ours", code: "other" }), true);
  assert.equal(differs(copy, "a", { title: "Ours" }), true);
  assert.equal(differs(copy, "b", { title: "Ours", code: "acme" }), true);
  assert.equal(differs(copy, "b", { title: "Ours" }), false);
});

test("a listed study carries the code its copy names", () => {
  const listed = [{ id: "a", title: "A", stage: null }, { id: "b", title: "B", stage: null }];
  assert.deepEqual(overlaid(listed, { a: { code: "acme" } }).map((s) => s.code), ["acme", undefined]);
});

test("reading the settings files puts each one's code in the copy", async () => {
  const bytes = new TextEncoder().encode(JSON.stringify({ title: "Ours", code: { builtin: "acme" } }));
  const copy = await refreshed({ remote: { file: () => now(ok({ bytes })) }, studies: [{ id: "a", root: "R" }], answers: [[{ id: "F", folder: false }]], copy: {}, signedIn: true });
  assert.deepEqual(copy, { a: { title: "Ours", code: "acme", signedIn: true } });
});

let failed = 0;
for (const [name, fn] of cases) {
  try { await fn(); console.log(`ok   ${name}`); }
  catch (e) { failed++; console.log(`FAIL ${name}\n${e.stack}`); }
}
if (failed) { console.log(`${failed} of ${cases.length} failed`); process.exit(1); }
console.log(`all ${cases.length} passed`);
