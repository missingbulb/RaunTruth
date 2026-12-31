// The log of GT actions of a study whose code is in the sandbox (req/shell/study/sandbox/ground-truth), both ends under
// Node (state_pair.mjs): a replay, an undo, a redo and an action are a message each, whatever the history's length, and
// the model comes to what it does with the study's code here; changes asked for together land in turn; a study that fails
// or answers what it may not leaves the log as it was; who acted is not told to it.
//   node web-tests/test_asked_truth.mjs
import { check } from "./checks.mjs";
import { pair } from "./state_pair.mjs";
import { actionLog, check as checked, replay, writeHistory } from "../web/models/truth_actions.js";

const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const study = {
  start: (output) => ({ marks: output.spots.map((at, k) => ({ id: k, at })), n: 0 }),
  run(model, a) {
    if (a.type === "breaks") throw new TypeError("private.tif is broken");
    if (!model.marks[a.mark]) return { skip: "its mark is gone" };
    return { ...model, n: model.n + 1, marks: model.marks.map((m, k) => (k === a.mark ? { ...m, at: a.to } : m)) };
  },
  document: (model) => ({ marks: model.marks.map((m) => m.at), n: model.n }),
  load: (doc) => ({ marks: doc.marks.map((at, k) => ({ id: k, at })), n: doc.n }),
  recorded: (_model, a) => (a.to ? { ...a, to: a.to.map(Math.round) } : a),
  final: (model) => model.n > 1,
  describe: (a, count, model) => (a.type === "move" ? `Moved ${count} of ${model.marks.length}` : ""),
  where: (a) => (a.to ? [a.to[0], a.to[1], a.to[0] + 1, a.to[1] + 1] : null),
};
const RUN = { algorithm: { key: "k" }, output: { spots: Array.from({ length: 40 }, (_, k) => [k, k]) } };
const move = (k) => ({ type: "move", mark: k % 40, to: [k + 0.4, k] });
const here = actionLog(study);
here.open({ name: "a" }, "s"); here.ran(RUN);
for (let k = 0; k < 200; k++) here.act(move(k));
const asks = (p) => p.sent("study").filter((m) => m.t.startsWith("gt."));

const p = await pair({ study: { truth: study, watches: { runtime: ["model", "why"] } } });
p.log.open({ name: "a" }, "s");
// ---- a stored history: checked and taken
{
  const stored = study.document(here.model), history = await writeHistory(here.actions);
  p.forget();
  const { replay: said, actions, played } = await checked(p.state.truth, history, stored);
  await p.log.load(actions, played);
  const plays = asks(p).filter((m) => m.t === "gt.play" && m.p.actions.length > 1);
  check(said === "verified" && same(p.log.model, here.model), "a stored history of 200 actions replays to its model", { said });
  check(plays.length === 1 && plays[0].p.actions.length === 201, "in one message", asks(p).map((m) => [m.t, m.p.actions?.length]));
  check(!JSON.stringify(p.sent("study")).includes("somebody@example.org") && !JSON.stringify(asks(p)).includes('"session"'), "who acted is not told to the study");
}
// ---- a stored history read before the study has said what its columns are
{
  const columns = { move: ["mark", "to"] }, history = await writeHistory(here.actions, { columns }), { truth } = p.state;
  let come = false;
  const late = { play: truth.play.bind(truth), document: truth.document, load: truth.load.bind(truth), get COLUMNS() { return come ? columns : undefined; }, ready: async () => { come = true; } };
  const { replay: said, actions } = await checked(late, history, study.document(here.model));
  check(said === "verified" && same(actions.at(-1).to, here.actions.at(-1).to), "a stored history opened before the study is in waits for its columns", { said, last: actions.at(-1) });
}
// ---- one change, one message
for (const [what, change] of Object.entries({ undo: () => p.log.undo(), redo: () => p.log.redo(), "an action": () => p.log.act(move(7)), "a jump back": () => p.log.goto(60), "a jump forward": () => p.log.goto(190) })) {
  p.forget();
  await change();
  check(asks(p).length === 1, `${what} is one message`, asks(p).map((m) => m.t));
  check(same(p.log.model, replay(study, p.log.actions).model), `${what} makes the model it should`);
}
{
  p.forget();
  await p.log.undo();
  const [ask] = asks(p), [answer] = p.sent("page");
  check(JSON.stringify(ask).length + JSON.stringify(answer).length < 3500, "an undo carries what it replays and what changed, not the model", [JSON.stringify(ask).length, JSON.stringify(answer).length]);
  const before = p.log.model, r = await p.log.act({ type: "move", mark: 3, to: [1.6, 2] });
  check(r.model === p.log.model && r.model.marks[4] === before.marks[4] && r.model.marks[3] !== before.marks[3], "an action's model keeps every item it did not touch");
  check(same(p.log.actions.at(-1).to, [2, 2]) && p.log.actions.at(-1).by === "somebody@example.org", "the action is kept as the study records it, by who acts", p.log.actions.at(-1));
}
// ---- asked for together
{
  const n = p.log.actions.length, all = [p.log.act(move(1)), p.log.act(move(2)), p.log.undo(), p.log.act(move(3)), p.log.redo()];
  check(p.log.going !== null, "a change under way is told of");
  const got = await Promise.all(all);
  await p.settles();
  check(p.log.actions.length === n + 2 && got[4] === null && p.log.going === null && same(p.log.model, replay(study, p.log.actions).model), "changes asked for together land in their turn", p.log.actions.length - n);
}
// ---- what is not one
{
  const was = p.log.model, n = p.log.actions.length;
  check(same(await p.log.act({ type: "move", mark: 99, to: [1, 1] }), { skip: "its mark is gone" }) && p.log.actions.length === n, "an action that does nothing is not kept");
  const threw = await p.log.act({ type: "breaks", mark: 1 }).then(() => null, (e) => e);
  check(threw?.said && p.failed.at(-1)?.[1].startsWith("TypeError: ") && p.log.model === was && p.log.actions.length === n, "a study that fails leaves the log as it was", p.failed.at(-1));
  for (const [what, lie] of Object.entries({ "a run of its own": { action: { type: "run", output: 1 } }, "an action by another": { action: { type: "move", by: "other@example.org" } }, "a model that is a list": { change: { to: [1] } },
    "a model with a class's object": { change: { to: { at: new Date() } } }, "a change of what is not there": { change: { keys: [["marks", { each: [[4000, { to: 1 }]] }]], gone: [] } } })) {
    const lying = await pair({ study: { truth: study } });
    lying.log.open({ name: "a" }, "s"); await lying.log.ran(RUN);
    const was = lying.log.model;
    lying.lies({ "gt.tried": { action: move(1), change: null, final: null, ...lie } });
    const e = await lying.log.act(move(1)).then(() => null, (e) => e);
    check(e?.why && lying.log.model === was && lying.log.actions.length === 2, `${what} for an answer is refused`, e?.message);
  }
}
// ---- the rest of what it says
{
  const { truth } = p.state, model = p.log.model;
  check(same(await truth.document(model), study.document(model)), "what a file holds of the model");
  p.forget();
  check(truth.final(model) === true && !p.crossed.length, "whether the model is final came with it");
  check(same(await truth.words([{ action: { ...move(1), at: "" }, count: 3 }, { action: { type: "odd", at: "" }, count: 1 }], model), ["Moved 3 of 40", "odd"]), "actions in its words, by their kind where it has none");
  check(same(await truth.where({ ...move(5), at: "" }, model), [5.4, 5, 6.4, 6]), "where an action is");
  check(asks(p).every((m) => !m.p.model || !("change" in m.p.model)), "each naming the model, never sending it", asks(p));
}
