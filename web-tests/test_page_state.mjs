// The shell's page state (web/study/page_state.js, req/shell/page-state): a control watching several of its fields is
// drawn once for one change of them, and a single field's watcher is handed its value.
// Run: node web-tests/test_page_state.mjs
import assert from "node:assert/strict";
import { pageState } from "../web/study/page_state.js";

const cases = [];
const test = (name, fn) => cases.push([name, fn]);

test("a watch over several fields runs once now, with no value, and once per set changing any of them", () => {
  const page = pageState({ a: 0, b: 0 });
  const calls = [];
  page.watch(["a", "b"], (...args) => calls.push(args));
  assert.deepEqual(calls, [[]]);
  page.set({ a: 1, b: 2 });
  assert.equal(calls.length, 2);
  page.set({ b: 3 });
  assert.equal(calls.length, 3);
});

test("one function watched under two fields by two calls is two watches, each handed its own field's value", () => {
  const page = pageState({ a: 0, b: 0 });
  const got = [];
  const fn = (v) => got.push(v);
  page.watch("a", fn);
  page.watch("b", fn);
  got.length = 0;
  page.set({ a: 1, b: 2 });
  assert.deepEqual(got, [1, 2]);
});

test("the watchers of one set run in their first order: by field as patched, each field's as registered", () => {
  const page = pageState({ a: 0, b: 0 });
  const order = [];
  page.watch("a", () => order.push("a"));
  page.watch(["a", "b"], () => order.push("ab"));
  page.watch("b", () => order.push("b"));
  order.length = 0;
  page.set({ a: 1, b: 1 });
  assert.deepEqual(order, ["a", "ab", "b"]);
});

test("an aborted watch over several fields is told of none of them", () => {
  const page = pageState({ a: 0, b: 0 });
  const stop = new AbortController();
  let n = 0;
  page.watch(["a", "b"], () => n++, { signal: stop.signal });
  n = 0;
  page.set({ a: 1 });
  assert.equal(n, 1);
  stop.abort();
  n = 0;
  page.set({ a: 2 }); page.set({ b: 2 });
  assert.equal(n, 0);
});

test("a single field's watcher is handed its value, now and on change", () => {
  const page = pageState({ a: 0 });
  const got = [];
  page.watch("a", (v) => got.push(v));
  page.set({ a: 5 });
  assert.deepEqual(got, [0, 5]);
});

test("a set changing nothing calls no watcher, nor changed", () => {
  let told = 0;
  const page = pageState({ a: 1 }, { changed: () => told++ });
  let n = 0;
  page.watch("a", () => n++); page.watch(["a"], () => n++);
  n = 0;
  page.set({ a: 1 });
  assert.equal(n, 0);
  assert.equal(told, 0);
});

let failed = 0;
for (const [name, fn] of cases) {
  try { await fn(); console.log(`ok   ${name}`); }
  catch (e) { failed++; console.log(`FAIL ${name}\n${e.stack}`); }
}
if (failed) { console.log(`${failed} of ${cases.length} failed`); process.exit(1); }
console.log(`all ${cases.length} passed`);
