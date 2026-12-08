// Runs the model file's envelope (web/shared/model_file.js) under Node, case by case, and prints each case's outcome as one
// JSON object for test_model_envelope.py to judge.
//   node web-tests/model_envelope_driver.mjs
import path from "node:path";
import { fileURLToPath } from "node:url";
import { studyDir } from "./repo_file.mjs";

const repo = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const ta = await import(path.join(repo, "web", "shared", "truth_actions.js"));
const mf = await import(path.join(repo, "web", "shared", "model_file.js"));
const fx = await import(path.join(studyDir(repo, "teststudy"), "web", "ground-truth-tasks", "gt_actions.js"));
const out = {};
const same = (a, b) => ta.canonical(a) === ta.canonical(b);
const uncomma = (lines) => lines.map((l) => l.replace(/,$/, ""));

let t = Date.parse("2026-12-08T09:00:00.000Z");
const log = ta.actionLog(fx, { now: () => new Date(t += 1000).toISOString(), author: () => "a@x.org" });
log.open({ name: "a.png" }, "teststudy");
log.ran({ algorithm: { key: "count", params: { threshold: 5 } }, output: { threshold: 5, count: 2, spots: [[10, 10], [50, 50]] } });
log.act({ type: "add-mark", mark: "m3", to: [70, 70] });
const flat = { ...fx.document(log.model), study: mf.studyTag("teststudy", fx.document(log.model)), image: { name: "a.png", sha256: "ab".repeat(32), um_per_px: 0.5 },
  history: await ta.writeHistory(log.actions) };

// 1. the envelope as text: its keys in order, each item of the model and each action on a line of its own
{
  const text = await mf.modelText(flat), file = JSON.parse(text), lines = text.split("\n");
  const back = mf.parseModel(text);
  log.act({ type: "move-mark", mark: "m3", to: [71, 70] });
  const next = await mf.modelText({ ...flat, ...fx.document(log.model), history: await ta.writeHistory(log.actions) }), after = next.split("\n");
  out.envelope = { keys: Object.keys(file), format: file.format, study: file.study, image: file.image, modelKeys: Object.keys(file.model).sort(),
    history: file.history.map((l) => l[1]), snapshots: Object.keys(file.snapshots).length,
    markLines: lines.filter((l) => /^\s+\{"id": "m\d"/.test(l)).length, actionLines: lines.filter((l) => /^\s+\[\d+, "/.test(l)).length,
    imageLine: lines.filter((l) => l.startsWith(' "image": {') && l.endsWith("},")).length, endsWithNewline: text.endsWith("}\n"),
    again: text === await mf.modelText(back), back: same(back, flat), hash: await ta.sha256(back) === await ta.sha256(fx.document(ta.replay(fx, await ta.readHistory(back.history)).model)),
    check: (await ta.check(fx, back.history, back)).replay,
    // one edit: the lines it is about, and nothing else, the comma a line ends with aside (the last of a list has none)
    changed: uncomma(after).filter((l) => !uncomma(lines).includes(l)), gone: uncomma(lines).filter((l) => !uncomma(after).includes(l)) };
}

// 2. a file of before the envelope is read as it was, and written as the envelope; one with no history keeps who made
// it and when as a base's
{
  const old = { ...fx.document(log.model), tagger: "b@y.org", created: "2026-11-20T08:00:00.000Z", image: { name: "a.png", sha256: "ab".repeat(32) },
    history: { format: "rauntruth-gt-history/1", replay: "verified", actions: await ta.pack(log.actions.map(({ by, session, ...a }) => a)) } };
  const read = mf.parseModel(JSON.stringify(old)), text = await mf.modelText({ ...read, study: "teststudy/1" }), file = JSON.parse(text);
  const bare = { ...fx.document(log.model), tagger: "b@y.org", created: "2026-11-20T08:00:00.000Z", image: { name: "a.png" } };
  const fileB = JSON.parse(await mf.modelText({ ...mf.parseModel(JSON.stringify(bare)), study: "teststudy/1" })), backB = mf.parseModel(JSON.stringify(fileB));
  out.old = { read: same(read, old), keys: Object.keys(file), types: file.history.map((l) => l[1]), shellKeys: ["tagger", "created"].filter((k) => k in file || k in file.model),
    check: (await ta.check(fx, mf.parseModel(text).history, mf.parseModel(text))).replay,
    bareLines: fileB.history.map((l) => (l[1] === "base" ? [l[0], l[1], l[3]] : l)), bareCheck: (await ta.check(fx, backB.history, backB)).replay,
    bareLast: await ta.lastBy(backB.history) };
}

// 3. an envelope of a later major is refused
{
  let refused = null;
  try { mf.parseModel(JSON.stringify({ format: "rauntruth-model/3", model: {} })); } catch (e) { refused = String(e.message); }
  out.newer = { refused, minor: mf.parseModel(JSON.stringify({ format: "rauntruth-model/2", study: "teststudy/1", model: { marks: [] }, history: [], snapshots: {}, later: 1 })).marks.length };
}

// 4. the study's id and its model's version
out.tag = [mf.studyTag("vascular", { format: "vessel-model/2" }), mf.studyTag("teststudy", {}), mf.studyTag("nor", { format: "nor-model" }), mf.studyTag("shelves", {}, 2), mf.studyTag("shelves", { format: "shelves-model/1" }, undefined)];

console.log(JSON.stringify(out));
