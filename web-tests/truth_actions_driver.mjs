// Runs the GT action log (web/shared/truth_actions.js) under Node against TestStudy's GT actions, case by case, and
// prints each case's outcome as one JSON object for test_truth_actions.py to judge.
//   node web-tests/truth_actions_driver.mjs
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { studyDir, studyDirs, studyManifest } from "./repo_file.mjs";

const repo = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const ta = await import(path.join(repo, "web", "shared", "truth_actions.js"));
const fx = await import(path.join(studyDir(repo, "teststudy"), "web", "model", "gt_actions.js"));

const out = {};
const same = (a, b) => ta.canonical(a) === ta.canonical(b);
const runOf = (spots, threshold = 5) => ({ algorithm: { key: "count", settings: { threshold } }, output: { threshold, count: spots.length, spots } });
const TWO = [[10, 10], [50, 50]];
const fresh = (spots = TWO, study = fx) => { const log = ta.actionLog(study); log.open({ name: "a.png" }, "teststudy"); log.ran(runOf(spots)); return log; };
const types = (log) => log.actions.map((a) => a.type);
const deepFreeze = (v) => { if (v && typeof v === "object" && !Object.isFrozen(v)) { Object.freeze(v); Object.values(v).forEach(deepFreeze); } return v; };
const counting = () => { const c = { runs: 0 }; return { c, study: { ...fx, run: (m, a) => (c.runs++, fx.run(m, a)) } }; };

// 1. a replay
{
  const log = fresh();
  log.act({ type: "move-mark", mark: "m1", to: [12, 13] });
  log.act({ type: "add-mark", mark: "m3", to: [70, 70] });
  log.act({ type: "delete-mark", mark: "m2" });
  log.act({ type: "check", on: true });
  const r = ta.replay(fx, log.actions);
  out.replay = { model: r.model, live: log.model, equal: same(r.model, log.model), skipped: [...r.skipped], dead: r.dead,
    types: types(log), count: log.count, timed: log.actions.every((a) => typeof a.at === "string") };
}

// 2. undo then redo for every TestStudy action
{
  out.undoRedo = {};
  const each = {
    "move-mark": { type: "move-mark", mark: "m1", to: [20, 21] },
    "add-mark": { type: "add-mark", mark: "m3", to: [5, 6] },
    "delete-mark": { type: "delete-mark", mark: "m2" },
    check: { type: "check", on: true },
  };
  for (const [name, a] of Object.entries(each)) {
    const log = fresh(), before = log.model;
    const done = log.act(a).model;
    const moved = log.undo();
    const undone = log.model, canRedo = log.canRedo;
    const again = log.redo();
    out.undoRedo[name] = { undoneIsBefore: same(undone, before), movedType: moved?.type, canRedo, redoType: again?.type,
      redoneIsDone: same(log.model, done), changed: !same(done, before), atEnd: !log.canRedo };
  }
}

// 3. a new action forgets what was undone
{
  const log = fresh();
  log.act({ type: "check", on: true });
  log.act({ type: "delete-mark", mark: "m1" });
  log.undo();
  const before = log.undone.length;
  log.act({ type: "move-mark", mark: "m2", to: [1, 1] });
  out.forgets = { before, after: log.undone.length, canRedo: log.canRedo, types: types(log) };
}

// 4. undo stops at the first run
{
  const log = fresh(), model = log.model;
  const r = log.undo();
  out.stops = { canUndo: log.canUndo, undo: r, same: same(log.model, model), types: types(log), floor: log.floor };
  const opened = ta.actionLog(fx); opened.open({ name: "a.png" }, "teststudy");
  const can = opened.canUndo, undo = opened.undo();
  opened.goto(0);
  out.stops.opened = { can, undo, types: types(opened) };
}

// 5. a second run replays the actions after the first by id
{
  const log = fresh();
  log.act({ type: "move-mark", mark: "m1", to: [11, 11] });
  log.act({ type: "move-mark", mark: "m2", to: [52, 52] });
  const onRun1 = log.model;
  log.ran(runOf([[51, 50]]));
  const m = log.model;
  const skippedBefore = [...log.skipped];
  log.undo();
  out.second = { marks: m.marks, next: m.next, skipped: skippedBefore, types: types(log).length,
    undoneToRun1: same(log.model, onRun1), undoneMarks: log.model.marks };
}

// 6. two runs with nothing between are one
{
  const log = fresh();
  log.ran(runOf([[1, 1]], 9));
  out.twoRuns = { types: types(log), threshold: log.model.threshold, marks: log.model.marks.length, undone: log.undone.length };
}

// 6b. a run on the study's empty model with nothing marked takes its place; with a mark on it, it follows it
{
  const blank = () => { const log = ta.actionLog(fx); log.open({ name: "a.png" }, "teststudy");
    log.load([...log.actions, { type: "base", at: "t", from: { blank: true }, model: fx.document({ threshold: 128, count: 0, marks: [], checked: false }) }]); return log; };
  const bare = blank(); bare.ran(runOf(TWO));
  const marked = blank(); marked.act({ type: "add-mark", mark: "m1", to: [5, 5] }); marked.ran(runOf(TWO));
  const other = ta.actionLog(fx); other.open({ name: "a.png" }, "teststudy");
  other.load([...other.actions, { type: "base", at: "t", from: {}, model: fx.document({ threshold: 128, count: 0, marks: [], checked: false }) }]); other.ran(runOf(TWO));
  out.runOnBlank = { bare: types(bare), marked: types(marked), other: types(other) };
}

// 7. no action before a run, none for a missing item
{
  const bare = ta.actionLog(fx); bare.open({ name: "a.png" }, "teststudy");
  let threw = false; try { bare.act({ type: "check", on: true }); } catch { threw = true; }
  const log = fresh(), n = log.actions.length;
  const r = log.act({ type: "move-mark", mark: "m9", to: [0, 0] });
  const d = log.act({ type: "delete-mark", mark: "m9" });
  out.refused = { threw, none: bare.actions.length, skip: r, delSkip: d, appended: log.actions.length - n };
}

// 8. goto equals a replay
{
  const log = fresh();
  for (let i = 0; i < 6; i++) log.act({ type: "move-mark", mark: i % 2 ? "m2" : "m1", to: [i, i] });
  const all = log.actions.slice();
  log.undo(); log.undo();
  out.goto = { checks: {} };
  for (const n of [3, 5, 7, 8]) { log.goto(n); out.goto.checks[n] = { len: log.actions.length, same: same(log.model, ta.replay(fx, all.slice(0, n)).model), undone: log.undone.length }; }
  log.goto(0); out.goto.low = log.actions.length;
  log.goto(99); out.goto.high = log.actions.length;
  out.goto.highSame = same(log.model, ta.replay(fx, all).model);
}

// 9. an undo replays at most 25
{
  const { c, study } = counting();
  const log = fresh(TWO, study);
  for (let i = 0; i < 60; i++) log.act({ type: "move-mark", mark: "m1", to: [i, i] });
  out.cap = { acts: c.runs };
  const worst = { undo: 0, goto: 0 };
  for (let k = 0; k < 20; k++) { c.runs = 0; log.undo(); worst.undo = Math.max(worst.undo, c.runs); }
  for (const n of [10, 40, 55, 62]) { c.runs = 0; log.goto(n); worst.goto = Math.max(worst.goto, c.runs); }
  out.cap.worst = worst;
  out.cap.right = same(log.model, ta.replay(fx, log.actions).model);
}

// 10. the check
{
  const log = fresh();
  log.act({ type: "move-mark", mark: "m1", to: [11, 11] });
  const stored = { ...fx.document(log.model), tagger: "a@b.c", created: "2026-11-17T10:00:00Z", history: [], image: { name: "a.png", um_per_px: 0.5 }, accepted: true };
  const a = await ta.check(fx, log.actions, stored);
  const wrong = { ...stored, marks: [{ id: "m1", x: 99, y: 99 }, { id: "m2", x: 50, y: 50 }] };
  const b = await ta.check(fx, log.actions, wrong);
  const none = await ta.check(fx, [], wrong);
  const rb = ta.replay(fx, b.actions);
  const lg = ta.actionLog(fx); lg.load(b.actions);
  // a file in a format before the study's schema, which its load reads as the same model
  const older = await ta.check(fx, log.actions, { ...stored, marks: stored.marks.map((m) => ({ ...m, size: 3 })), legacy: true });
  const broken = await ta.check({ ...fx, run() { throw new Error("no such mark"); } }, await ta.pack(log.actions), stored, { now: () => "then" });
  out.check = { broken: { replay: broken.replay, types: broken.actions.map((x) => x.type), error: broken.error, at: broken.actions.at(-1).at, plain: Array.isArray(broken.actions[1].output.spots) },
    older: older.replay, okError: "error" in a, ok: a.replay, okSame: same(a.actions, log.actions),
    bad: b.replay, badTypes: b.actions.map((x) => x.type), badModelWins: same(fx.document(rb.model).marks, wrong.marks), badDead: rb.dead, badDeadLog: lg.dead,
    badFloor: lg.floor, badCanUndo: lg.canUndo,
    none: none.replay, noneTypes: none.actions.map((x) => x.type), noneFrom: none.actions[0]?.from, noneModel: none.actions[0]?.model };
}

// 11. a run's output packs and unpacks
{
  const spots = Array.from({ length: 300 }, (_, i) => [i * 3 % 251, i * 7 % 241]);
  const log = fresh(spots);
  log.act({ type: "check", on: true });
  const packed = await ta.pack(log.actions);
  const back = await ta.unpack(packed);
  const again = await ta.unpack(back);
  const run = packed.find((a) => a.type === "run");
  out.pack = { equal: same(back, log.actions), plainLeft: same(again, back), keys: Object.keys(run.output), smaller: JSON.stringify(run.output).length < JSON.stringify(log.actions[1].output).length,
    others: same(packed.filter((a) => a.type !== "run"), log.actions.filter((a) => a.type !== "run")), notChanged: Array.isArray(log.actions[1].output.spots) };
}

// 12. the hash ignores the shell's keys and key order
{
  const d = { labels: [{ threshold: 5, count: 2 }], marks: [{ id: "m1", x: 1, y: 2 }], checked: false };
  const h = await ta.sha256(d);
  const dressed = { checked: false, tagger: "a@b.c", marks: [{ y: 2, x: 1, id: "m1" }], history: [1], created: "x", image: {}, accepted: true, study: "teststudy/1", labels: [{ count: 2, threshold: 5 }] };
  const other = await ta.sha256({ ...d, checked: true });
  out.hash = { equal: h === await ta.sha256(dressed), differs: h !== other, hex: /^[0-9a-f]{64}$/.test(h),
    canonical: ta.canonical({ b: 1, a: { d: undefined, c: [2, { z: 1, y: 0 }] } }), bare: ta.bare(dressed) };
}

// 13. clear
{
  const log = fresh();
  log.act({ type: "check", on: true });
  log.act({ type: "move-mark", mark: "m1", to: [3, 3] });
  log.undo();
  const run = log.actions[1], first = log.model;
  log.clear();
  out.clear = { types: types(log), undone: log.undone.length, run: same(log.actions[1], run), model: same(log.model, fx.start(run.output)), marks: log.model.marks.length, first: first.marks.length };
  const b = ta.actionLog(fx); b.load([{ type: "open", at: "t" }, { type: "run", at: "t", ...runOf(TWO) }, { type: "check", at: "t", on: true },
    { type: "base", at: "t", model: fx.document(fx.start(runOf(TWO).output)) }, { type: "check", at: "t", on: true }]);
  b.clear();
  out.clear.base = types(b);
}

// 14. no model is changed in place
{
  const seen = [];
  const study = { ...fx, start: (o, p) => deepFreeze(fx.start(o, p)), run: (m, a) => { seen.push(Object.isFrozen(m)); return deepFreeze(fx.run(deepFreeze(m), deepFreeze(a))); }, load: (d) => deepFreeze(fx.load(d)) };
  let error = null;
  try {
    const log = fresh(TWO, study);
    log.act({ type: "move-mark", mark: "m1", to: [1, 1] });
    log.act({ type: "add-mark", mark: "m3", to: [9, 9] });
    log.act({ type: "delete-mark", mark: "m2" });
    log.act({ type: "check", on: true });
    log.ran(runOf([[10, 10]]));
    log.undo(); log.undo(); log.redo(); log.goto(3);
    ta.replay(study, log.actions);
  } catch (e) { error = String(e); }
  out.frozen = { error, calls: seen.length, allFrozen: seen.every(Boolean) };
}

// 15. an action keeps its time or takes the clock
{
  let t = 0;
  const log = ta.actionLog(fx, { now: () => "T" + ++t });
  log.open({ name: "a.png" }, "teststudy");
  log.ran(runOf(TWO));
  log.act({ type: "check", on: true });
  log.act({ type: "check", on: false, at: "mine" });
  let place = null; try { log.act({ type: "check", on: true, at: [3, 4] }); } catch (e) { place = String(e); }
  out.clock = { place, ats: log.actions.map((a) => a.at), open: log.actions[0], run: { at: log.actions[1].at, algorithm: log.actions[1].algorithm } };
  const d = ta.actionLog(fx); d.open({ name: "a.png" }, "teststudy");
  out.clock.default = /^\d{4}-\d\d-\d\dT/.test(d.actions[0].at);
}

// 16. every study's GT actions load without a page
{
  const names = ["start", "run", "describe", "where", "document", "load", "final"], found = {};
  for (const { id, dir } of studyDirs(repo)) {
    const rel = studyManifest(dir).groundTruth?.actions;
    if (!rel) continue;
    const mod = await import(pathToFileURL(path.join(dir, rel)).href);
    found[id] = Object.fromEntries(names.map((n) => [n, typeof mod[n]]));
  }
  out.studies = found;
}

// 18. a run records the version that made it (req/shell/extractions/file): the site's and the study's code hash, as handed in; a run
// from a file written before has none, and says so: never a guessed one
{
  const log = ta.actionLog(fx); log.open({ name: "a.png" }, "teststudy");
  log.ran({ ...runOf(TWO), version: { site: "0.11121.154", code: "c0de".repeat(16) } });
  const old = fresh(), stored = fx.document(old.model);
  const checked = await ta.check(fx, await ta.unpack(await ta.pack(log.actions)), fx.document(log.model));
  out.version = { recorded: log.actions[1].version, label: ta.versionLabel(log.actions[1]), kept: checked.actions[1].version,
    old: old.actions[1].version ?? null, oldLabel: ta.versionLabel(old.actions[1]), notARun: ta.versionLabel(old.actions[0]),
    oldLoads: (await ta.check(fx, old.actions, stored)).replay };
}

// 19. the plain history (req/shell/ground-truth/history-file): a session line names when and who, each action the whole
// seconds since the line before, a run's output and a base's model kept once as snapshots; the histories of versions 1
// and 2 are still read
{
  const inflate = async (text) => JSON.parse(new TextDecoder().decode(await new Response(new Blob([Uint8Array.from(atob(text), (c) => c.charCodeAt(0))]).stream()
    .pipeThrough(new DecompressionStream("deflate"))).arrayBuffer()));
  const deflate = async (value) => { const b = new Uint8Array(await new Response(new Blob([JSON.stringify(value)]).stream().pipeThrough(new CompressionStream("deflate"))).arrayBuffer()); return btoa(String.fromCharCode(...b)); };
  const run = { algorithm: { key: "count", params: { threshold: 5 } }, output: { threshold: 5, count: 2, spots: TWO }, version: { site: "0.11208.1", code: "c0de".repeat(16) } };
  let t = Date.parse("2026-11-29T10:00:00.000Z"), who = "a@x.org";
  const now = () => new Date(t += 1400).toISOString(), author = () => who;
  const first = ta.actionLog(fx, { now, author }); first.open({ name: "a.png" }, "teststudy"); first.ran(run);
  first.act({ type: "check", on: true });
  first.act({ type: "delete-mark", mark: "m2" });
  const h1 = await ta.writeHistory(first.actions), key = Object.keys(h1.snapshots)[0];
  const back = await ta.readHistory(h1);
  // another person, the next day, goes on from what was saved
  t += 86400000; who = "b@y.org";
  const second = ta.actionLog(fx, { now, author }); second.load(back);
  second.act({ type: "move-mark", mark: "m1", to: [11, 11] });
  const h2 = await ta.writeHistory(second.actions), back2 = await ta.readHistory(h2);
  who = null;
  const third = ta.actionLog(fx, { now, author }); third.load(back2); third.act({ type: "check", on: false });
  const h3 = await ta.writeHistory(third.actions);
  const anon = await ta.writeHistory(second.actions, { named: false });
  // a base: the model it stands for is a snapshot too
  const based = ta.actionLog(fx, { now, author: () => "a@x.org" });
  based.load([{ type: "base", at: "2026-11-30T08:00:00.000Z", model: fx.document(first.model), from: { note: "an old file" } }]);
  based.act({ type: "check", on: false });
  const hb = await ta.writeHistory(based.actions), backB = await ta.readHistory(hb);
  // the versions before: 1 as a file and as a draft's log kept it, 2 deflated whole
  const bare = first.actions.map(({ by, session, ...a }) => a);
  const v1 = { format: "rauntruth-gt-history/1", replay: "verified", actions: await ta.pack(bare) };
  const v2 = { format: "rauntruth-gt-history/2", replay: "verified", deflate: await deflate({ people: ["a@x.org"], sessions: [{ by: 0, from: "2026-11-29T10:00:01.400Z", parent: null,
    actions: [[0, "open", { image: { name: "a.png" }, study: "teststudy" }], [1.4, "run", run], [2.8, "check", { on: true }], [4.2, "delete-mark", { mark: "m2" }]] }] }) };
  const fromV2 = await ta.readHistory(v2);
  const odd = await ta.readHistory(await ta.writeHistory([{ type: "check", at: "then", on: true }, { type: "check", at: "2026-11-17T10:00:00Z", on: false }]));
  const strange = await ta.readHistory(await ta.writeHistory([{ type: "run", at: "2026-11-17T10:00:00.000Z", ...runOf(TWO), extra: 1 }]));
  out.plain = {
    keys: Object.keys(h1).sort(), lines: h1.lines, key, snapshot: await inflate(h1.snapshots[key]),
    ats: first.actions.map((a) => a.at), read: back.map((a) => [a.type, a.at, a.by, a.session]), runBack: same(back[0], first.actions[1]),
    same: same(back, first.actions.slice(1)), replays: same(ta.replay(fx, back2).model, second.model),
    lines2: h2.lines.slice(h1.lines.length), firstKept: same(h2.lines.slice(0, h1.lines.length), h1.lines), snapshotKept: h2.snapshots[key] === h1.snapshots[key],
    lines3: h3.lines.slice(h2.lines.length), unknownRead: (await ta.readHistory(h3)).at(-1).by ?? null,
    anon: anon.lines.filter((l) => typeof l[0] === "string"),
    base: hb.lines.map((l) => (l[1] === "base" ? [l[0], l[1], typeof l[2], l[3]] : l)), baseSnapshots: Object.keys(hb.snapshots).length,
    baseBack: same(backB.map(({ session, ...x }) => x), based.actions.map(({ session, ...x }) => x)),
    v1: same((await ta.readHistory(v1)).map(({ by, session, ...a }) => a), bare), v1Draft: (await ta.readHistory(v1.actions)).length,
    v1Rewritten: (await ta.writeHistory(await ta.readHistory(v1))).lines.map((l) => l[1]),
    v2Types: fromV2.map((a) => a.type), v2By: fromV2.map((a) => a.by), v2Rewritten: (await ta.writeHistory(fromV2)).lines,
    v1Check: (await ta.check(fx, v1, fx.document(first.model))).replay, v2Check: (await ta.check(fx, v2, fx.document(first.model))).replay,
    plainCheck: (await ta.check(fx, h2, fx.document(second.model))).replay,
    odd: odd.map((a) => a.at), strange: same(strange[0].algorithm, runOf(TWO).algorithm) && strange[0].extra === 1,
    none: (await ta.readHistory({ format: "something/9", actions: [] })).length,
  };
}

// 20. TestStudy's model is final once its count is checked (req/shell/ground-truth/final)
{
  const log = fresh(), before = fx.final(log.model);
  log.act({ type: "check", on: true });
  out.final = { before, after: fx.final(log.model), loaded: fx.final(fx.load({ labels: [{ threshold: 5, count: 2 }], marks: [], checked: true })) };
}

// 21. a save adds to the model and never replaces newer work (req/shell/extractions/save-safe): whether the history on the store
// is held by the one being saved, its lines the first of ours; what of ours it lacks, to replay on it; who saved last
{
  let t = Date.parse("2026-11-29T10:00:00.000Z"), who = "a@x.org";
  const now = () => new Date(t += 1000).toISOString(), author = () => who;
  const a = ta.actionLog(fx, { now, author }); a.open({ name: "a.png" }, "teststudy"); a.ran(runOf(TWO));
  a.act({ type: "check", on: true });
  const saved = await ta.writeHistory(a.actions);
  // the same session goes on: what was saved is held by what is saved next
  a.act({ type: "move-mark", mark: "m1", to: [12, 12] });
  const grown = await ta.writeHistory(a.actions);
  // b loads what a saved and adds a session of its own
  who = "b@y.org";
  const b = ta.actionLog(fx, { now, author }); b.load(await ta.readHistory(saved));
  b.act({ type: "add-mark", mark: "m3", to: [70, 70] });
  const theirs = await ta.writeHistory(b.actions);
  // a undoes what it had saved: nothing of the store is held any more
  const c = ta.actionLog(fx, { now, author }); c.load(await ta.readHistory(saved)); c.undo();
  const undone = await ta.writeHistory(c.actions);
  const tail = await ta.unsavedOver(theirs, grown);
  out.safeSave = {
    grown: await ta.extendsHistory(saved, grown), same: await ta.extendsHistory(saved, saved), other: await ta.extendsHistory(theirs, grown),
    onTheirs: await ta.extendsHistory(saved, theirs), undone: await ta.extendsHistory(saved, undone), empty: await ta.extendsHistory(await ta.writeHistory([]), grown),
    tail: tail.map((x) => [x.type, x.mark ?? null, x.by]), none: (await ta.unsavedOver(grown, grown)).length,
    replayed: ta.replay(fx, [...await ta.readHistory(theirs), ...tail]).model.marks.map((m) => [m.id, m.x]),
    last: await ta.lastBy(theirs), nobody: await ta.lastBy(await ta.writeHistory(a.actions, { named: false })), blank: await ta.lastBy(null),
  };
}

// 22. an action whose type has columns is written by position (req/shell/ground-truth/history-file): the study's own, and
// the shell's approve and checked; a reader without the columns keeps the values as they are written
{
  const columns = { "move-mark": ["mark", "to"], "delete-mark": ["mark"] };
  const at = (k) => new Date(Date.parse("2026-12-08T09:00:00.000Z") + k * 1000).toISOString();
  const made = [
    { type: "move-mark", mark: "m1", to: [11, 11] }, { type: "delete-mark", mark: "m2" }, { type: "move-mark", mark: "m1" },
    { type: "move-mark", mark: "m1", to: [1, 2], note: "by eye" }, { type: "move-mark", mark: "m1", note: "nowhere" },
    { type: "check", on: true },
    { type: "approve", id: "m1" }, { type: "approve", id: "m1", fields: { title: "T" } }, { type: "unapprove", id: "m1" },
    { type: "checked", kind: "missed", box: [0, 0, 640, 480] }, { type: "unchecked", kind: "missed", box: [0, 0, 5, 640, 480, 9] },
    { type: "approve", book: "b1", text: "of before" },
  ].map((a, k) => ({ ...a, at: at(k), by: "a@x.org", session: at(0) }));
  const h = await ta.writeHistory(made, { columns });
  const known = await ta.readHistory(h, { columns }), unknown = await ta.readHistory(h);
  const before = { lines: [["2026-12-08T09:00:00Z", "a@x.org"], [0, "move-mark", { mark: "m1", to: [11, 11] }], [1, "approve", { id: "m1" }], [1, "checked", { kind: "missed", box: [0, 0, 4, 4] }]], snapshots: {} };
  const tupled = { ...fx, COLUMNS: columns };
  const log = ta.actionLog(tupled, { now: () => at(20), author: () => "a@x.org" }); log.open({ name: "a.png" }, "teststudy"); log.ran(runOf(TWO));
  log.act({ type: "move-mark", mark: "m1", to: [12, 13] });
  const saved = await ta.writeHistory(log.actions, { columns }), stored = fx.document(log.model);
  log.act({ type: "delete-mark", mark: "m2" });
  const grown = await ta.writeHistory(log.actions, { columns });
  // the same saved history as a file of before held it, its fields objects
  const asBefore = await ta.writeHistory(await ta.readHistory(saved, { columns }));
  out.tuples = {
    lines: h.lines.slice(1), back: same(known, made), unknown: unknown.slice(0, 2).map(({ type, args }) => [type, args]),
    rewritten: same((await ta.writeHistory(unknown)).lines, h.lines), standardUnknown: same(unknown.slice(6, 11), made.slice(6, 11)),
    before: (await ta.readHistory(before, { columns })).map(({ at: _a, by: _b, session: _s, ...a }) => a),
    check: (await ta.check(tupled, saved, stored)).replay, checkBefore: (await ta.check(tupled, asBefore, stored)).replay,
    differ: !same(asBefore.lines, saved.lines),
    extends: await ta.extendsHistory(saved, grown), extendsBefore: await ta.extendsHistory(asBefore, grown, { columns }),
    tail: (await ta.unsavedOver(asBefore, grown, { columns })).map((a) => [a.type, a.mark]),
    last: (await ta.lastBy(h)).at,
  };
}

// 23. what a person approved and checked is the history's, never the model's file (req/shell/study/model-schema): the
// study says what of it its model holds, and the shell hands it with a stored model whose history replays to it
{
  const mf = await import(path.join(repo, "web", "shared", "model_file.js"));
  const working = { ...fx, work: (m) => ({ approved: m.edited ?? [], checked: [] }) };
  const log = fresh(); log.act({ type: "move-mark", mark: "m1", to: [12, 13] });
  const doc = { ...fx.document(log.model), history: await ta.writeHistory(log.actions) };
  const given = await ta.withWork(working, doc);
  const other = await ta.withWork(working, { ...doc, marks: [] });
  const text = await mf.modelText({ ...given, study: "teststudy/1" });
  const based = await ta.check(working, doc.history, { ...doc, marks: [] });
  out.work = {
    given: given.work, rest: same({ ...given, work: undefined }, doc), mismatch: "work" in other, noWork: (await ta.withWork(fx, doc)) === doc,
    noHistory: "work" in (await ta.withWork(working, fx.document(log.model))),
    written: Object.keys(JSON.parse(text).model).includes("work"), bare: "work" in ta.bare(given), base: ta.modelOf(given).work,
    sameSha: await ta.sha256(given) === await ta.sha256(doc),
    mismatchBase: [based.replay, based.actions.at(-1).type, based.actions.at(-1).model.work],
  };
}

// 24. an action is kept as its study says it (req/shell/ground-truth/history-file): the page may hand one in its own
// units, and the log holds, replays and writes the study's recorded form
{
  const rounding = { ...fx, recorded: (m, a) => (a.type === "move-mark" ? { ...a, to: a.to.map(Math.round) } : a) };
  const log = fresh(TWO, rounding);
  log.act({ type: "move-mark", mark: "m1", to: [12.4, 13.6] });
  const plain = fresh(); plain.act({ type: "move-mark", mark: "m1", to: [12.4, 13.6] });
  out.recorded = { kept: log.actions.at(-1).to,
    replayed: same(ta.replay(rounding, log.actions).model, log.model), asHanded: plain.actions.at(-1).to };
}

// 25. an undo hands back the model's items it did not touch as the same objects, from a run's model or a base's
{
  const log = fresh();
  const ran = log.model;
  log.act({ type: "move-mark", mark: "m1", to: [12, 13] });
  const moved = log.model;
  log.act({ type: "move-mark", mark: "m2", to: [52, 53] });
  log.undo();
  const one = { m2: log.model.marks[1] === moved.marks[1] };
  log.undo();
  one.whole = log.model === ran;
  const based = ta.actionLog(fx);
  based.load([{ type: "open", at: "2026-01-01T00:00:00Z" }, { type: "base", at: "2026-01-01T00:00:00Z", model: fx.document(fx.start(runOf(TWO).output)) }]);
  const loaded = based.model;
  based.act({ type: "delete-mark", mark: "m1" });
  based.undo();
  out.shares = { ...one, base: based.model === loaded };
}

console.log(JSON.stringify(out));
