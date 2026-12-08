// A study's stored model files of before its new model, written again as files of now (the owner's call of 2026-12-08,
// docs/future-directions/model-format/README.md): the model alone, and what a person did on it as its history. Run once
// over a folder of downloaded files; nothing here reaches a store.
//   node dev/tools/model-migration/migrate.mjs <study> <folder of files> <folder to write>
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { canonical, check, modelOf, readHistory, replay, sha256, withWork, writeHistory } from "../../../web/shared/truth_actions.js";
import { modelText, parseModel, studyTag } from "../../../web/shared/model_file.js";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const byId = (books) => canonical([...books].sort((a, b) => a.id - b.id));
// the work done on a model, whatever order its items stand in
const done = (work) => canonical({ ...work, approved: [...work.approved].sort((a, b) => a - b) });

// The text of the new file of one stored file's text. study: the study's GT actions; upgrade(action, model): an action of
// an old history as it is said now, model being the study's model as it stood when the action was made (null before
// the first run or base). A file with a history keeps it, its
// model the one the history replays to, which must hold the stored file's books and work; a file with none gets one
// session, by whoever the file names and when it was made, holding the model as a base and the work as actions.
export async function migrate(id, study, text, { upgrade = (a) => a } = {}) {
  const old = parseModel(text), stored = study.load(modelOf(old)), work = study.work(stored);
  const before = await readHistory(old.history);
  let model = stored, actions;
  if (before.length) {
    actions = before.map((a, k) => upgrade(a, replay(study, before, k).model));
    model = replay(study, actions).model;
    if (!model || byId(study.document(model).books) !== byId(study.document(stored).books)) throw new Error("the file's history does not replay to its books");
    if (done(study.work(model)) !== done(work)) throw new Error("the file's history does not replay to the work the file holds");
  } else {
    const at = old.created ?? new Date(0).toISOString(), stamp = { at, ...(old.tagger ? { by: old.tagger } : {}), session: at };
    actions = [{ type: "base", ...stamp, model: study.document(stored), from: { note: "the file of before the model's new format" } },
      ...work.approved.map((item) => ({ type: "approve", id: item, ...stamp })), ...work.checked.map((c) => ({ type: "checked", ...c, ...stamp }))];
  }
  const doc = study.document(model);
  const out = await modelText({ ...doc, study: studyTag(id, doc, study.VERSION), image: { ...(old.image && typeof old.image === "object" ? old.image : {}), ...doc.image },
    history: await writeHistory(actions, { columns: study.COLUMNS }) });
  const back = parseModel(out), read = await check(study, back.history, back);
  if (read.replay !== "verified") throw new Error(`the new file's history does not replay to its model: ${read.error ?? read.replay}`);
  if (done((await withWork(study, back)).work) !== done(work)) throw new Error("the new file's history does not hold the work the old file held");
  if (await sha256(back) !== await sha256(doc)) throw new Error("the new file does not read back as the model written");
  return out;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const [id, from, to] = process.argv.slice(2);
  const study = await import(path.join(HERE, "..", "..", "..", "studies", id, "web", "ground-truth-tasks", "gt_actions.js"));
  const { upgrade } = await import(path.join(HERE, `${id}.mjs`));
  fs.mkdirSync(to, { recursive: true });
  for (const name of fs.readdirSync(from).filter((n) => n.endsWith(".json")).sort()) {
    fs.writeFileSync(path.join(to, name), await migrate(id, study, fs.readFileSync(path.join(from, name), "utf8"), { upgrade }));
    console.log("migrated", name);
  }
}
