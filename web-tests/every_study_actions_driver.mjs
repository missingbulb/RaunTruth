// What every study's ground-truth actions (its web/model/gt_actions.js) must do for the shell's action log, asked of the
// study named by its folder alone: `approved`, on the model its algorithm answered, by the shell's own actions; `walked`,
// on a run and the study's own actions, kept as data in its web-tests/actions.json. test_every_study_actions.py reads it.
// Run: node every_study_actions_driver.mjs GT_ACTIONS_JS ASKED.json ACTIONS.json, the first file {model, image, ids}
import { readFileSync } from "node:fs";
import { actionLog, bare, canonical, check, readHistory, withWork, writeHistory } from "../web/models/truth_actions.js";

const S = await import(process.argv[2]);
const { model: found, image, ids } = JSON.parse(readFileSync(process.argv[3], "utf8"));
const same = (a, b) => canonical(a) === canonical(b);
const plain = (v) => JSON.parse(JSON.stringify(v));
// everything the study is handed is frozen: one written in place throws
const frozen = (v) => { if (v && typeof v === "object" && !Object.isFrozen(v) && !ArrayBuffer.isView(v)) { Object.freeze(v); Object.values(v).forEach(frozen); } return v; };
// an element's id as a history's approve has it: a number as one, a name as it is, and an edge, "from-to" in the hints, as
// a list of edges' numbers, here its own alone, its place in the file's list
const native = (id) => (/^\d+$/.test(id) ? +id : /^\d+-\d+$/.test(id) ? [ids.indexOf(id) + 1 || 987654] : id);

const DAY = "2026-12-08T10:00:00Z", who = { name: "image.tif", sha256: "ab".repeat(32), ...image };
const doc = (log) => S.document(frozen(log.model)), work = (log) => plain(S.work(log.model));
const readsBack = (log) => {
  const again = S.load(plain({ ...doc(log), work: work(log) }));
  return same(S.document(again), doc(log)) && same(S.work(again), work(log)) && S.final(again) === S.final(log.model);
};

async function approved() {
  const file = frozen({ ...found, image: { ...who, ...found.image } });
  const start = frozen([{ type: "open", at: DAY, image: who, study: "a-study" }, { type: "base", at: DAY, model: file, from: { blank: false } }]);
  const log = actionLog(S, { now: () => DAY });
  log.load(start);
  const said = [], act = (a) => { frozen(log.model); const r = log.act(frozen(a)); if (!r.skip) said.push(frozen(log.actions.at(-1))); return r.skip ?? null; };

  const out = { saved: bare(plain(doc(log))), started: { work: work(log), final: S.final(log.model), progress: S.progress(log.model) }, readsBack: [readsBack(log)] };
  // a study whose runs give no hint need not name its ids
  out.ids = S.ids ? [...S.ids(file)] : ids;
  out.stray = [act({ type: "approve", id: native(ids[0].replace(/\d+/g, "987654")) }), act({ type: "no such action" })];

  const first = native(ids[0]), before = doc(log);
  out.approve = { skipped: act({ type: "approve", id: first }), work: work(log), again: act({ type: "approve", id: first }), progress: S.progress(log.model) };
  out.unapprove = { skipped: act({ type: "unapprove", id: first }), work: work(log) };
  ids.forEach((id) => act({ type: "approve", id: native(id) }));
  out.allApproved = { count: work(log).approved.length, final: S.final(log.model), progress: S.progress(log.model) };
  out.readsBack.push(readsBack(log));
  // a study keeps the areas looked over as flat boxes or as deep ones, for elements missed or as done altogether
  const { width: W, height: H } = who;
  out.progress = [];
  for (const [kind, box] of [["missed", [0, 0, W, H]], ["missed", [0, 0, 0, W, H, 10000]], ["area", [0, 0, 0, W, H, 10000]]]) {
    if (S.final(log.model)) break;
    act({ type: "checked", kind, box, area: 0 });
    out.progress.push(S.progress(log.model));
  }
  out.finished = { final: S.final(log.model), progress: S.progress(log.model), checked: work(log).checked.length };
  out.readsBack.push(readsBack(log));
  out.fileAlone = plain(S.work(S.load(plain(doc(log)))));
  out.fileUnchanged = same(before, doc(log));

  const end = plain({ doc: doc(log), work: work(log) }), actions = log.actions;
  while (log.canUndo) log.undo();
  out.undone = same(before, doc(log)) && same(work(log), out.started.work);
  while (log.canRedo) log.redo();
  out.redone = same(end, { doc: doc(log), work: work(log) });

  const history = await writeHistory(actions, { columns: S.COLUMNS });
  const stored = plain({ ...end.doc, history });
  out.history = (await check(S, stored.history, stored)).replay;
  out.workFromHistory = same((await withWork(S, stored)).work, end.work);

  out.described = [...said, start[1]].flatMap((a) => [S.describe(a, 1, log.model), S.describe(a, 3, log.model)]).concat(said.map((a) => S.describe(a)));
  out.where = ids.map((id) => S.where({ type: "approve", id: native(id) }, log.model));
  return out;
}

// the actions as done, whenever they were
const acted = (actions) => actions.filter((a) => a.type !== "open" && a.type !== "run").map(({ at: _a, session: _s, ...a }) => a);

async function walked() {
  const { output, actions, image: photo } = frozen(JSON.parse(readFileSync(process.argv[4], "utf8")));
  const image = photo ?? output.model?.image ?? output.image, log = actionLog(S, { now: () => DAY });
  log.open(image, "a-study");
  log.ran({ algorithm: { key: "x" }, output });
  const state = () => canonical({ doc: doc(log), work: work(log) }), states = [state()];
  const steps = actions.map((a) => {
    const step = { type: a.type, skipped: log.act(a).skip ?? null };
    if (step.skipped) return step;
    states.push(state());
    const as = log.actions.at(-1), again = S.run(frozen(log.model), as);
    return { ...step, as: as.type, doc: bare(plain(doc(log))), changed: states.at(-1) !== states.at(-2), readsBack: readsBack(log),
      again: "skip" in again || canonical({ doc: S.document(again), work: S.work(again) }) !== states.at(-1), saidOnce: same(S.recorded ? S.recorded(log.model, as) : as, as), says: S.describe(as, 1, log.model), saysOfThree: S.describe(as, 3, log.model), where: S.where(as, log.model) };
  });
  const back = [], forth = [];
  for (let k = states.length - 1; k > 0; k--) { log.undo(); back.push(state() === states[k - 1]); }
  for (let k = 1; k < states.length; k++) { log.redo(); forth.push(state() === states[k]); }
  const history = await writeHistory(log.actions, { columns: S.COLUMNS }), stored = plain({ ...doc(log), history });
  const read = await readHistory(plain(history), { columns: S.COLUMNS });
  // the same actions where nothing they name is there: skipped with a reason, or done, and none throws
  const empty = S.load(plain({ ...doc(log), ...Object.fromEntries(Object.entries(doc(log)).filter(([k, v]) => k !== "image" && Array.isArray(v)).map(([k]) => [k, []])) }));
  const onNothing = actions.map((a) => { const r = S.run(frozen(empty), { at: DAY, ...a }); return "skip" in r ? r.skip : !!r; });
  return { steps, onNothing, back, forth, history: (await check(S, stored.history, stored)).replay, workFromHistory: same((await withWork(S, stored)).work, work(log)),
    readAgain: same(acted(read), acted(log.actions)),
    columns: Object.keys(S.COLUMNS ?? {}), size: [image.width, image.height] };
}

console.log(JSON.stringify({ approved: await approved(), walked: await walked() }));
