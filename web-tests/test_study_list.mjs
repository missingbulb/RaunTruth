// The record of a person's own list of studies (web/shell/study_list.js, req/shell/study/own-list): a study added or removed,
// two copies of the list merged into the same one whatever the order, a change winning over the entry it changes whatever
// the device's clock says, what one copy says beyond others, old removals dropped once no other copy lists the study, and a
// value that does not read as a list doing no harm.
// Run: node web-tests/test_study_list.mjs
import assert from "node:assert/strict";
import { added, listed, merged, onShow, ownOf, prunedBeside, removed } from "../web/shell/study_list.js";

const cases = [];
const test = (name, fn) => cases.push([name, fn]);
const A = "drive:acme", B = "dropbox:https://www.dropbox.com/scl/fo/acme/b?rlkey=k";
const pruned = (kept, now) => prunedBeside(kept, [], now);
const DAY = 24 * 60 * 60 * 1000, NOW = Date.UTC(2027, 0, 1);

test("a study added is listed, one removed is not, and one added again is", () => {
  const both = added(added(null, A, NOW), B, NOW + 1);
  assert.deepEqual(listed(both), [A, B]);
  const one = removed(both, A, NOW + 2);
  assert.deepEqual(listed(one), [B]);
  assert.deepEqual(listed(added(one, A, NOW + 3)), [A, B]);
});

test("adding a study already listed, or removing one already removed, changes nothing, so nothing is saved for it", () => {
  const on = added(null, A, NOW), off = removed(on, A, NOW + 1);
  assert.equal(added(on, A, NOW + DAY), on);
  assert.equal(removed(off, A, NOW + DAY), off);
});

test("a study on show is on the list over a removal from before it was opened, and not over one made since or at that moment", () => {
  const before = removed(added(null, A, NOW), A, NOW + 1), again = onShow(before, A, NOW + 2, NOW + 5);
  assert.deepEqual(listed(again), [A]);
  // wherever the removal still is
  assert.deepEqual(listed(merged(before, again)), [A]);
  for (const at of [NOW + 2, NOW + 3]) {
    const since = removed(added(null, A, NOW), A, at);
    assert.equal(onShow(since, A, NOW + 2, NOW + 5), since);
  }
  assert.deepEqual(listed(onShow(added(null, B, NOW), A, NOW + 2, NOW + 5)), [A, B]);
  // one already there is not added again, so nothing is saved for it
  const there = added(null, A, NOW);
  assert.equal(onShow(there, A, NOW + 2, NOW + 5), there);
});

test("two devices' additions both survive, and a removal beats the older add on the other device", () => {
  const start = added(null, A, NOW);
  assert.deepEqual(listed(merged(added(start, B, NOW + 1), added(start, "drive:third", NOW + 2))), [A, "drive:third", B]);
  assert.deepEqual(listed(merged(removed(start, A, NOW + 1), added(start, B, NOW + 2))), [B]);
});

test("of two changes to one study the later wins, and at the same moment the removal", () => {
  const on = (at) => added(null, A, at), off = (at) => removed(null, A, at);
  assert.deepEqual(listed(merged(on(NOW + 1), off(NOW))), [A]);
  assert.deepEqual(listed(merged(on(NOW), off(NOW + 1))), []);
  assert.deepEqual(listed(merged(on(NOW), off(NOW))), []);
});

test("a change made on a device whose clock is behind wins over the entry it changes, on every device", () => {
  const ahead = added(null, A, NOW), off = removed(ahead, A, NOW - DAY);
  assert.deepEqual(listed(merged(off, ahead)), []);
  const again = added(off, A, NOW - 2 * DAY);
  assert.deepEqual(listed(merged(again, off)), [A]);
  assert.deepEqual(listed(merged(again, ahead)), [A]);
});

test("the merge is one list, to the byte, whatever the order, the grouping and the repeats", () => {
  const states = [null, "not a list", ...[NOW, NOW + 1].flatMap((at) => [added(null, A, at), removed(null, A, at)]),
    added(added(null, B, NOW), A, NOW + 1), removed(added(null, A, NOW), B, NOW), removed(null, A, NOW - 400 * DAY)];
  for (const a of states) {
    assert.equal(merged(merged(a, a), a), merged(a, a));
    for (const b of states) {
      const ab = merged(a, b);
      assert.equal(ab, merged(b, a));
      assert.equal(merged(ab, b), ab);
      for (const c of states) assert.equal(merged(ab, c), merged(a, merged(b, c)));
    }
  }
});

test("a removal is dropped once 180 days old, and a listed study never is", () => {
  const off = removed(added(null, B, NOW - 1000 * DAY), A, NOW);
  assert.equal(pruned(off, NOW + 180 * DAY - 1), off);
  assert.equal(pruned(off, NOW + 180 * DAY), added(null, B, NOW - 1000 * DAY));
});

test("an old removal still beats the add it removed until it is dropped; a device unused since then brings the study back", () => {
  const unused = added(null, A, NOW), off = removed(unused, A, NOW + 1), later = NOW + 200 * DAY;
  assert.deepEqual(listed(merged(off, unused)), []);
  assert.deepEqual(listed(merged(pruned(off, later), unused)), [A]);
  assert.deepEqual(listed(pruned(merged(off, unused), later)), []);
});

test("an old removal stays while any other copy lists the study, even one a third copy removes it from, and goes once none does", () => {
  const off = removed(added(null, B, NOW), A, NOW), lists = added(null, A, NOW - DAY), later = NOW + 180 * DAY;
  assert.equal(prunedBeside(off, [lists], later), off);
  assert.equal(prunedBeside(off, [null, removed(lists, A, NOW + 1), lists], later), off);
  assert.equal(prunedBeside(off, [null, added(null, B, NOW), removed(lists, A, NOW + 1)], later), added(null, B, NOW));
});

test("what a copy says beyond the others is its later changes alone: an entry another holds as it is, or changed later, is not its own", () => {
  const theirs = added(added(null, A, NOW), B, NOW), others = [theirs, null];
  assert.deepEqual(listed(ownOf(theirs, others)), []);
  assert.deepEqual(listed(ownOf(added(theirs, "drive:third", NOW), others)), ["drive:third"]);
  const off = removed(theirs, A, NOW);
  assert.equal(ownOf(off, others), removed(added(null, A, NOW), A, NOW));
  assert.equal(merged(ownOf(off, others), theirs), off);
  assert.deepEqual(listed(ownOf(added(off, A, NOW), [off])), [A]);
  // of one moment, the removal says more than the addition, and the addition no more than the removal
  assert.equal(ownOf(removed(null, A, NOW), [added(null, A, NOW)]), removed(null, A, NOW));
  assert.equal(ownOf(added(null, A, NOW), [removed(null, A, NOW)]), "{}");
  assert.equal(ownOf(theirs, []), theirs);
});

test("a value that does not read as a list is an empty one, and can be added to and merged", () => {
  for (const bad of [undefined, null, "", "{", "null", "7", '"x"', "[]", '[{"at":1}]']) {
    assert.deepEqual(listed(bad), [], String(bad));
    assert.deepEqual(listed(removed(bad, A, NOW)), [], String(bad));
    assert.deepEqual(listed(pruned(bad, NOW)), [], String(bad));
    assert.deepEqual(listed(added(bad, A, NOW)), [A], String(bad));
    assert.deepEqual(listed(merged(bad, added(null, A, NOW))), [A], String(bad));
    assert.deepEqual(listed(ownOf(added(null, A, NOW), [bad])), [A], String(bad));
    assert.equal(prunedBeside(removed(null, A, NOW), [bad], NOW + 180 * DAY), "{}", String(bad));
  }
});

test("an entry that does not read is left out, the others kept", () => {
  for (const bad of ["null", "5", "[]", "{}", '{"at":"5"}', '{"at":null}', '{"at":-1}', '{"at":1e999}', '{"at":1e300}', '{"gone":true}'])
    assert.deepEqual(listed(`{"bad":${bad},"${A}":{"at":5}}`), [A], bad);
});

test("a key named as an object's own machinery is a key like any other", () => {
  const odd = added(added(null, "__proto__", NOW), "constructor", NOW);
  assert.deepEqual(listed(merged(odd, null)), ["__proto__", "constructor"]);
});

let failed = 0;
for (const [name, fn] of cases) {
  try { fn(); console.log(`ok - ${name}`); } catch (e) { failed++; console.error(`not ok - ${name}\n${e.stack}`); }
}
process.exit(failed ? 1 : 0);
