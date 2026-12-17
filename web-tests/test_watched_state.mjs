// The study page's watched state (web/study/watched_state.js, req/shell/study/watched): writes drawn once at the end
// of the event, every selection made on one snapshot before anything is drawn, a watch drawn only when what it selected
// changed, a list drawn item by item, the view-state keys guarded, and the costs counted.
// Run: node web-tests/test_watched_state.mjs
import assert from "node:assert/strict";
import { watchedState, memo, shallow } from "../web/study/watched_state.js";

const tick = () => new Promise((ok) => setImmediate(ok));
// a watched state over a model the test changes by hand, as the shell's log would
function made({ declared = {}, signal } = {}) {
  let model = { items: [] };
  const page = Object.freeze({ image: null });
  const w = watchedState({ model: () => model, page: () => page, declared, signal });
  return { w, act(next, action = { type: "x" }) { model = next; w.logged("act", action); }, get model() { return model; } };
}
const cases = [];
const test = (name, fn) => cases.push([name, fn]);

test("ten writes in one task are one flush, each watch drawn at most once", async () => {
  const { w } = made({ declared: { n: 0 } });
  const drawn = [];
  w.watch("n", (s) => s.study.n, (n) => drawn.push(n));
  w.flush(); drawn.length = 0; w.stats.reset();
  for (let k = 1; k <= 10; k++) w.set({ n: k });
  assert.deepEqual(drawn, []);
  await tick();
  assert.deepEqual(drawn, [10]);
  assert.equal(w.stats.flushes, 1);
  assert.equal(w.stats.sets, 10);
});

test("a selection the same as the last draws nothing; with shallow, an equal fresh object neither", async () => {
  const { w } = made({ declared: { a: 1, b: 0 } });
  let same = 0, flat = 0;
  w.watch("same", (s) => s.study.a, () => same++);
  w.watch("flat", (s) => ({ a: s.study.a }), () => flat++, { same: shallow });
  w.flush();
  w.set({ b: 1 }); w.flush();
  assert.equal(same, 1); assert.equal(flat, 1);
  w.set({ a: 2 }); w.flush();
  assert.equal(same, 2); assert.equal(flat, 2);
});

test("every selection of a pass is made before any draw", async () => {
  const { w } = made({ declared: { a: 0, b: 0 } });
  const seen = [];
  w.watch("first", (s) => s.study.a, (a) => { if (a === 1) w.set({ b: 1 }); });
  w.watch("second", (s) => s.study.b, (b) => seen.push(b));
  w.flush(); seen.length = 0; w.stats.reset();
  w.set({ a: 1 }); w.flush();
  assert.deepEqual(seen, [1]);
  assert.equal(w.stats.flushes, 2);
});

test("flush() draws now and the queued end of the event then does nothing", async () => {
  const { w } = made({ declared: { n: 0 } });
  let drawn = 0;
  w.watch("n", (s) => s.study.n, () => drawn++);
  w.flush(); w.stats.reset();
  w.set({ n: 1 });
  w.flush();
  assert.equal(drawn, 2);
  await tick();
  assert.equal(drawn, 2);
  assert.equal(w.stats.flushes, 1);
});

test("a change to the log ends the preview, shown the model in the same snapshot", async () => {
  const m = made();
  m.w.set({ preview: { items: ["dragged"] } });
  assert.deepEqual(m.w.get().shown, { items: ["dragged"] });
  const next = { items: [1] };
  m.act(next, { type: "add" });
  const s = m.w.get();
  assert.equal(s.ui.preview, null);
  assert.equal(s.shown, next);
  assert.equal(s.model, next);
  assert.equal(s.why, "act");
  assert.deepEqual(s.action, { type: "add" });
  m.w.flush();
  assert.equal(m.w.get().why, null);
});

test("an undeclared key, a key the shell alone writes and a declared key with a shell key's name are refused", () => {
  const { w } = made({ declared: { back: null } });
  assert.throws(() => w.set({ bak: 1 }), /view state "bak" is not declared/);
  assert.throws(() => w.set({ zoom: 2 }), /view state "zoom" is written by the shell alone/);
  w.setByShell({ zoom: 2 });
  assert.equal(w.get().ui.zoom, 2);
  assert.throws(() => made({ declared: { selected: 1 } }), /view state "selected" is the shell's/);
  assert.equal("setByShell" in w.forStudies, false);
  assert.equal("logged" in w.forStudies, false);
  assert.ok(Object.isFrozen(w.get()) && Object.isFrozen(w.get().ui) && Object.isFrozen(w.get().study));
});

test("a list is drawn item by item: one added, one changed, one taken away of 1,000", () => {
  const m = made();
  const items = Array.from({ length: 1000 }, (_, k) => ({ id: k }));
  m.act({ items });
  const calls = { enter: 0, update: 0, exit: 0, done: 0 };
  m.w.watchEach("items", (s) => s.model.items, (it) => it.id, {
    enter: () => calls.enter++, update: () => calls.update++, exit: () => calls.exit++, done: () => calls.done++ });
  m.w.flush();
  assert.deepEqual(calls, { enter: 1000, update: 0, exit: 0, done: 1 });
  Object.assign(calls, { enter: 0, update: 0, exit: 0, done: 0 }); m.w.stats.reset();
  const next = items.slice(1); next[500] = { id: next[500].id, moved: true }; next.push({ id: 1000 });
  m.act({ items: next }); m.w.flush();
  assert.deepEqual(calls, { enter: 1, update: 1, exit: 1, done: 1 });
  assert.deepEqual(m.w.stats.items.items, { enter: 1, update: 1, exit: 1 });
});

test("a list's items keep their place: an item put back between two is entered before the second", () => {
  const m = made();
  const [a, b, c, d] = ["a", "b", "c", "d"].map((id) => ({ id }));
  m.act({ items: [a, d] });
  const order = [];
  m.w.watchEach("items", (s) => s.model.items, (it) => it.id, {
    enter: (it, i) => order.splice(i, 0, it.id), update: () => {}, exit: (it) => order.splice(order.indexOf(it.id), 1) });
  m.w.flush();
  m.act({ items: [a, b, c, d] }); m.w.flush();
  assert.deepEqual(order, ["a", "b", "c", "d"]);
  m.act({ items: [d, c, b, a] }); m.w.flush();
  assert.deepEqual(order.slice().sort(), ["a", "b", "c", "d"]);
});

test("a watch whose signal ends is never drawn again; one ended before it is made is never made", () => {
  const { w } = made({ declared: { n: 0 } });
  const c = new AbortController();
  let drawn = 0;
  w.watch("n", (s) => s.study.n, () => drawn++, { signal: c.signal });
  w.flush();
  c.abort();
  w.set({ n: 1 }); w.flush();
  assert.equal(drawn, 1);
  w.watch("late", () => 1, () => drawn++, { signal: c.signal });
  w.flush();
  assert.equal(drawn, 1);
  assert.equal("late" in w.stats.draws, false);
  w.watch("n", (s) => s.study.n, () => drawn++);
});

test("a watch writing what it selects stops after 25 passes, counted and named", () => {
  const { w } = made({ declared: { n: 0 } });
  const said = [], error = console.error;
  console.error = (...a) => said.push(a);
  try {
    w.watch("runaway", (s) => s.study.n, (n) => w.set({ n: n + 1 }));
    w.flush();
  } finally { console.error = error; }
  assert.equal(w.stats.loops, 1);
  assert.equal(said.length, 1);
  assert.match(String(said[0][0]), /25 passes/);
  assert.deepEqual(said[0][1], ["runaway"]);
});

test("a draw that throws is told with its name, and the other watches still draw", () => {
  const { w } = made({ declared: { n: 0 } });
  const said = [], error = console.error;
  let other = 0;
  console.error = (...a) => said.push(a);
  try {
    w.watch("broken", (s) => s.study.n, () => { throw new Error("no"); });
    w.watch("other", (s) => s.study.n, () => other++);
    w.flush();
  } finally { console.error = error; }
  assert.equal(other, 1);
  assert.match(String(said[0][0]), /watch broken: draw failed/);
});

test("memo: the same arguments give the same object; another argument computes it again", () => {
  let runs = 0;
  const f = memo((a, b) => { runs++; return { sum: a.n + b }; });
  const a = { n: 1 };
  const one = f(a, 2);
  assert.equal(f(a, 2), one);
  assert.equal(runs, 1);
  assert.notEqual(f(a, 3), one);
  assert.equal(runs, 2);
});

test("two watches of one name are refused", () => {
  const { w } = made();
  w.watch("x", () => 1, () => {});
  assert.throws(() => w.watch("x", () => 1, () => {}), /two watches named "x"/);
});

test("standing still costs nothing: no write, no pass", async () => {
  const { w } = made({ declared: { n: 0 } });
  let selects = 0;
  w.watch("n", (s) => { selects++; return s.study.n; }, () => {});
  w.flush(); w.stats.reset(); selects = 0;
  w.set({ n: 0 });
  await tick();
  w.flush();
  assert.equal(selects, 0);
  assert.equal(w.stats.flushes, 0);
  assert.equal(w.stats.sets, 0);
});

test("the stats read as plain numbers, the names kept by a reset", () => {
  const { w } = made({ declared: { n: 0 } });
  w.watchEach("list", () => [], (x) => x, { enter() {}, update() {}, exit() {} });
  w.flush();
  const r = w.stats.read();
  assert.deepEqual(r.draws, { list: 1 });
  assert.deepEqual(r.items, { list: { enter: 0, update: 0, exit: 0 } });
  w.stats.reset();
  assert.deepEqual(w.stats.read().draws, { list: 0 });
  assert.equal(JSON.stringify(r), JSON.stringify(structuredClone(r)));
});

let failed = 0;
for (const [name, fn] of cases) {
  try { await fn(); console.log(`ok   ${name}`); }
  catch (e) { failed++; console.log(`FAIL ${name}\n${e.stack}`); }
}
if (failed) { console.log(`${failed} of ${cases.length} failed`); process.exit(1); }
console.log(`all ${cases.length} passed`);
