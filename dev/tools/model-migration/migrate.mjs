// A study's stored model files of before its new model, written again as files of now (the owner's call of 2026-12-08,
// docs/future-directions/model-format/README.md): the model alone, and what a person did on it as its history. Run once
// over a folder of downloaded files; nothing here reaches a store.
//   node dev/tools/model-migration/migrate.mjs <study> <folder of files> <folder to write> [--work-as-replayed]
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { canonical, check, modelOf, readHistory, replay, sha256, withWork, writeHistory } from "../../../web/shared/truth_actions.js";
import { modelText, parseModel, studyTag } from "../../../web/shared/model_file.js";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const byId = (books) => canonical([...books].sort((a, b) => a.id - b.id));
// the work done on a model, whatever order its items stand in
const done = (work) => canonical({ ...work, approved: [...work.approved].sort((a, b) => a - b) });

// Why two models of a study, each with the work done on it, are not the same; null when they are. A study whose items'
// ids a migration changes says it itself (`differs` of its migration).
function booksDiffer(study, ours, theirs, { work = true } = {}) {
  if (byId(study.document(ours).books) !== byId(study.document(theirs).books)) return "the books";
  return work && done(study.work(ours)) !== done(study.work(theirs)) ? "the work done on it" : null;
}
// what a file with no history says a person did on its model, as actions
const saidOf = (work) => [...work.approved.map((item) => ({ type: "approve", id: item })), ...work.checked.map((c) => ({ type: "checked", ...c }))];

// The text of the new file of one stored file's text. study: the study's GT actions. An old history is said again as
// now, by the study's migration: `upgrade(action, model)`, one action at a time, model being the study's model as it
// stood when the action was made (null before the first run or base), or `history(actions, study)`, all of them
// together. A file with a history keeps it, its model the one the history replays to, which must be the stored file's
// model with the stored file's work (`differs`); a file with none gets one session, by whoever the file names and when
// it was made, holding the model as a base and the work as actions, or beside the base's model where the
// study's actions would say more than the file does (`workInBase`). A stored file whose own history says
// other work than the file holds (an approval the page of its day gave and the page of now does not) is refused, unless
// workAsReplayed: then its model must still be the stored one, and the work is what its history says.
export async function migrate(id, study, text, { upgrade = (a) => a, history, differs = booksDiffer, workInBase = false, workAsReplayed = false } = {}) {
  const old = parseModel(text), stored = study.load(modelOf(old)), work = study.work(stored);
  const before = await readHistory(old.history);
  let model = stored, actions;
  if (before.length) {
    actions = history ? history(before, study) : before.map((a, k) => upgrade(a, replay(study, before, k).model));
    model = replay(study, actions).model;
    const why = model ? differs(study, model, stored, { work: !workAsReplayed }) : "no model";
    if (why) throw new Error(`the file's history does not replay to its model: ${why}`);
  } else {
    const at = old.created ?? new Date(0).toISOString(), stamp = { at, ...(old.tagger ? { by: old.tagger } : {}), session: at };
    const base = study.document(stored);
    actions = [{ type: "base", ...stamp, model: workInBase ? { ...base, work } : base, from: { note: "the file of before the model's new format" } },
      ...(workInBase ? [] : saidOf(work).map((a) => ({ ...a, ...stamp })))];
    model = replay(study, actions).model;
  }
  const doc = study.document(model);
  const out = await modelText({ ...doc, study: studyTag(id, doc, study.VERSION), image: { ...(old.image && typeof old.image === "object" ? old.image : {}), ...doc.image },
    history: await writeHistory(actions, { columns: study.COLUMNS }) });
  const back = parseModel(out), read = await check(study, back.history, back);
  if (read.replay !== "verified") throw new Error(`the new file's history does not replay to its model: ${read.error ?? read.replay}`);
  const again = differs(study, study.load(modelOf(await withWork(study, back))), stored, { work: !(workAsReplayed && before.length) });
  if (again) throw new Error(`the new file does not hold what the old file held: ${again}`);
  if (await sha256(back) !== await sha256(doc)) throw new Error("the new file does not read back as the model written");
  return out;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const [id, from, to, flag] = process.argv.slice(2);
  const study = await import(path.join(HERE, "..", "..", "..", "studies", id, "web", "ground-truth-tasks", "gt_actions.js"));
  const how = await import(path.join(HERE, `${id}.mjs`));
  fs.mkdirSync(to, { recursive: true });
  for (const name of fs.readdirSync(from).filter((n) => n.endsWith(".json")).sort()) {
    const text = fs.readFileSync(path.join(from, name), "utf8");
    let out, note = "";
    try { out = await migrate(id, study, text, how); } catch (e) {
      if (flag !== "--work-as-replayed") throw e;
      out = await migrate(id, study, text, { ...how, workAsReplayed: true });
      note = `, its work as its history replays it (${e.message})`;
    }
    fs.writeFileSync(path.join(to, name), out);
    console.log(`migrated ${name}${note}`);
  }
}
