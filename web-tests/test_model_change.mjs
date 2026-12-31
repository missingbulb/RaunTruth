// A model as what changed of it (web/sandbox/model_change.js), and the models two ends hold by number
// (web/sandbox/held_models.js): what is applied is what was changed, every part not named the same object as before, one
// item's edit a message of one item's size; a change that is not one, or holds what no model may, is refused with
// nothing of it taken.
//   node web-tests/test_model_change.mjs
import { check } from "./checks.mjs";
import { applied, changeOf } from "../web/sandbox/model_change.js";
import { heldModels, studyModels } from "../web/sandbox/held_models.js";

const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const crossed = (v) => structuredClone(v);
const items = Array.from({ length: 1000 }, (_, k) => ({ id: "s" + k, points: [[k, 1], [k, 2]] }));
const was = { items, name: "a", by: { a: 1, b: { c: [1, 2] } }, none: null };

const NOW = {
  "nothing": was,
  "one item": { ...was, items: items.map((m, k) => (k === 500 ? { ...m, points: [[0, 0], [9, 9]] } : m)) },
  "two items far apart": { ...was, items: items.map((m, k) => (k === 3 || k === 990 ? { ...m, id: "x" + k } : m)) },
  "an item gone": { ...was, items: items.filter((_, k) => k !== 400) },
  "an item more": { ...was, items: [...items.slice(0, 7), { id: "new" }, ...items.slice(7)] },
  "an item gone and another changed": { ...was, items: items.filter((_, k) => k !== 10).map((m) => (m.id === "s900" ? { ...m, id: "y" } : m)) },
  "the items the other way round": { ...was, items: items.toReversed() },
  "every item": { ...was, items: items.map((m) => ({ ...m, id: m.id + "!" })) },
  "no item": { ...was, items: [] },
  "a key more": { ...was, more: { deep: [1] } },
  "a key gone": { items, name: "a", none: null },
  "a key moved to the end": { items, by: was.by, none: null, name: "a" },
  "a value in a value": { ...was, by: { ...was.by, b: { c: [1, 3] } } },
  "a list for an object": { ...was, by: [1] },
  "null for a value": { ...was, name: null },
  "a value for null": { ...was, none: { a: 1 } },
};
for (const [what, now] of Object.entries(NOW)) {
  const change = crossed(changeOf(was, now)), got = applied(was, change);
  check(same(got, now), `${what}: applied, it is the model changed`, { change });
  const kept = got.items.filter((m) => items.includes(m)).length, want = now.items.filter((m) => items.includes(m)).length;
  check(kept === want, `${what}: every item not changed is the same object`, { kept, want });
}
check(changeOf(was, was) === null && changeOf(was, crossed(was)) === null && applied(was, null) === was, "a model equal to the one before is no change, and stays the same object");
check(JSON.stringify(changeOf(was, NOW["one item"])).length < 120 && JSON.stringify(changeOf(was, NOW["an item gone and another changed"])).length < 160,
  "an edit of an item is a change of that item's size", { one: changeOf(was, NOW["one item"]) });
check(same(applied(null, crossed(changeOf(null, was))), was), "a first model is handed over whole");
// at random: any two models, one from the other or not
let seed = 7;
const random = (n) => { seed = (seed * 48271) % 2147483647; return seed % n; };
const value = (deep) => [() => random(5), () => "t" + random(3), () => null, () => random(2) === 1, () => Array.from({ length: random(5) }, () => value(deep - 1)),
  () => Object.fromEntries(Array.from({ length: random(4) }, () => ["k" + random(4), value(deep - 1)]))][deep ? random(6) : random(4)]();
const edited = (v) => (random(4) === 0 ? value(2) : Array.isArray(v) ? v.flatMap((x) => (random(5) === 0 ? [] : random(5) === 0 ? [value(1), x] : [random(3) === 0 ? edited(x) : x]))
  : v && typeof v === "object" ? Object.fromEntries(Object.entries(v).flatMap(([k, x]) => (random(6) === 0 ? [] : [[k, random(3) === 0 ? edited(x) : x]]))) : v);
let wrong = null;
for (let k = 0; k < 5000 && !wrong; k++) { const a = value(3), b = edited(a), c = crossed(changeOf(a, b)); if (!same(applied(a, c), b)) wrong = { a, b, c }; }
check(!wrong, "5,000 changes at random, each applied as it was made", wrong);

// ---- refused
const long = (n) => { const a = []; a.length = n; return a; };
const nested = (n) => { let v = 1; for (let k = 0; k < n; k++) v = [v]; return v; };
const proto = JSON.parse('{"__proto__":{"admin":true}}');
const BAD = {
  "no change at all": 7, "an unknown kind of change": { as: 1 }, "two kinds at once": { to: 1, gone: [], keys: [] }, "a class's object": { to: new Date(0) }, "a map": { to: new Map() },
  "a big integer": { to: { n: 1n } }, "no number": { to: { n: NaN } }, "bytes in a model": { to: new Uint8Array(3) }, "a list with a gap": { to: long(3) }, "__proto__ in a model": { to: proto },
  "too deep": { to: nested(200) }, "a key of what is no object": { keys: [["name", { keys: [["x", { to: 1 }]], gone: [] }]], gone: [] }, "__proto__ as a key": { keys: [["__proto__", { to: { admin: true } }]], gone: [] },
  "an item of what is no list": { each: [[0, { to: 1 }]] }, "an item past the end": { keys: [["items", { each: [[1000, { to: 1 }]] }]], gone: [] }, "a run past the end": { keys: [["items", { runs: [[990, 20]] }]], gone: [] },
  "a run that is no run": { keys: [["items", { runs: [[0, 1.5]] }]], gone: [] }, "an order naming another key": { keys: [], gone: [], order: ["items", "name", "by", "admin"] }, "an order short of a key": { keys: [], gone: [], order: ["items"] },
};
const LONG = { "a list too long": { to: long(1e8) }, "a text too long": { to: "x".repeat(2e7) }, "one item many times over": { keys: [["items", { runs: Array.from({ length: 1e4 }, () => [0, 1000]) }]], gone: [] } };
for (const [why, list] of [["malformed", BAD], ["too long", LONG]]) for (const [what, change] of Object.entries(list)) {
  let said = null;
  try { applied(was, change); } catch (e) { said = e.why; }
  check(said === why, `${what}: refused as ${why}`, said);
}
check(same(was.items.length, 1000) && {}.admin === undefined, "what was refused changed nothing");

// ---- held at both ends: sent once, then named
{
  const shell = heldModels(3), study = studyModels();
  const give = (m) => { const p = crossed(shell.give(m)); return { p, got: study.taken(p) }; };
  const first = give(was), again = give(was), next = give(NOW["one item"]);
  check(same(first.got, was) && again.got === first.got && !("change" in again.p), "a model the study holds is named, not sent again", again.p);
  check(JSON.stringify(next.p).length < 200 && next.got.items[3] === first.got.items[3] && same(next.got, NOW["one item"]), "one close to it is sent as what changed", next.p);
  // one of the study's own making, whose number the shell gave
  const { as, drop } = shell.expect(), made = { ...next.got, name: "b" }, change = crossed(changeOf(next.got, made));
  study.letGo(drop); study.made(as, made);
  const mine = applied(NOW["one item"], change);
  shell.got(as, mine);
  const back = give(mine);
  check(back.got === made && !("change" in back.p) && mine.items[9] === items[9], "a model the study made is named to it, never sent back", back.p);
  // a preview of the study's own, made from one it was given
  const preview = { ...made, name: "dragged" }, offered = crossed(study.offer(preview, made)), took = shell.offered(offered);
  check(same(took, preview) && took.items === mine.items && give(took).got === preview, "a preview comes as what changed, and is named back", offered);
  for (let k = 0; k < 20; k++) give({ ...was, name: "n" + k });
  check(study.size <= 3 && same(give(was).got, was), "the oldest are let go at both ends, and one let go is sent again", study.size);
  const refused = (p) => { try { shell.offered(p); return null; } catch (e) { return e.why; } };
  check([{ n: 5, of: 1, change: null }, { n: -99, of: 1, change: null }, { n: -2, of: 12345, change: null }].every((p) => refused(p) === "malformed"), "a preview of a number not next, or from a model not held, is refused");
}
