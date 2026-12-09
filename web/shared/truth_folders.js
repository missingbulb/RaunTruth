// A study's models and what remains of its extractions folder (req/shell/extractions/model, req/shell/extractions/layout,
// req/shell/extractions/save, req/shell/extractions/list, req/shell/extractions/unique-names): each image's one model is
// `<stem>_model.json` in the image's own folder, which everyone's saves add to. The functions of a model take the image's folder.
// Study Setup still reads the extractions folder of before (files, rows, held, markNeeded) until its panels leave it; the study's
// page does not. Reading goes through `reader` (the public folders, no sign-in: all(folder) as
// [{id, name, folder, modified, properties}], named(folder, names) as the entries of those names, text(id)); writing through
// `writer` (the signed-in user's: folder(parent, name), create(parent, name, blob), replace(id, blob, {keepForever})).
"use strict";
import { lockedFile } from "./lock.js";
import { canonical, extendsHistory } from "./truth_actions.js";
import { modelText, parseModel } from "./model_file.js";
import { modelName, repeated } from "./image_names.js";

// the model in an image's subfolder of the extractions folder of before, the same file whoever saved it
export const MODEL = "model.json";
// the folder of the batch runs' records, in the extractions folder of before, and the one the owner moves the files of before to
export const RUNS = "Runs", EARLIER = "Earlier";

const stem = (name) => name.replace(/\.[^.]*$/, "");

// what the image's files are named for: its stem and the first 8 hex of its SHA-256
export const analysisName = (name, sha) => `${stem(name)}__${sha.slice(0, 8)}`;
// the image's model, beside it
export const modelFile = (image) => modelName(image.name);
// the empty file in the extractions folder of before marking the image as needing ground truth
const NEEDED = ".needs_gt";
export const neededName = (name, sha) => analysisName(name, sha) + NEEDED;
// a person's key: the first 16 hex of the SHA-256 of their lower-cased email, so a listing of the link-shared folder names
// no one (the email stays inside the file)
export async function personKey(email) {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(email.toLowerCase()));
  return [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, "0")).join("").slice(0, 16);
}
// a person's file in the image's subfolder of before
export const personFile = async (email) => `x_${await personKey(email)}.json`;
// a person's file of before, a batch run's there and an older person's; a run record's name after the image's
const PERSON = /^x_([0-9a-f]{16})\.json$/, RUN = /^run_(.+?)__(.+)\.json$/, OLDER = /^gt_(.+@.+)\.json$/, RECORD = /^(.+?)__(.+)\.json$/;

// the folder the study's extractions are in, from its root's study file (study_root.js read), null while it has none
export const folderOf = (settings) => settings?.extractions || null;

// What the image's own folder holds of its model, {model}: one request asking for its name alone; model {id, name, modified, sha, by,
// run, model: true} as files() gives it, or null where there is none
export async function lookup(reader, folder, image) {
  const got = await reader.named(folder, [modelFile(image)]), model = got.find((f) => !f.folder && f.name === modelFile(image));
  return { model: model ? { id: model.id, name: model.name, modified: model.modified, sha: model.sha ?? null, by: null, run: null, model: true } : null };
}
// What the extractions folder of before holds of the image, {model, sub, runs}, from one request asking for three names: model its
// model there, sub the id of its subfolder, runs the id of the Runs folder; each null where there is none
async function lookupBefore(reader, folder, image) {
  const name = analysisName(image.name, image.sha256), file = `${name}.json`, got = await reader.named(folder, [file, name, RUNS]);
  const model = got.find((f) => !f.folder && f.name === file);
  return { model: model ? { id: model.id, name: model.name, modified: model.modified, sha: model.sha ?? null, by: null, run: null, model: true } : null,
    sub: got.find((f) => f.folder && f.name === name)?.id ?? null, runs: got.find((f) => f.folder && f.name === RUNS)?.id ?? null };
}
// an extraction file of an image's subfolder of before, as the listing gives it, {id, name, modified, by, run}: by the person's key
// (personKey), or null for a batch run's; run {algorithm, version} for a batch run's, else null. A file that is neither is passed
// over. A file of the name before x_, gt_<email>.json, is the person's whose email it holds, passed over where they also have an
// x_ file (req/shell/extractions/list). The subfolder's model.json is {..., model: true}, by and run null.
const entry = async (f) => {
  const p = PERSON.exec(f.name), r = RUN.exec(f.name), o = OLDER.exec(f.name), m = f.name === MODEL;
  if (f.folder || !(p || r || o || m)) return null;
  const by = p ? p[1] : o ? await personKey(o[1]) : null;
  return { id: f.id, name: f.name, modified: f.modified, by, run: r ? { algorithm: r[1], version: r[2] } : null, older: !!o, ...(m ? { model: true } : {}) };
};
const entries = async (listed) => {
  const all = (await Promise.all(listed.map(entry))).filter(Boolean), current = new Set(all.filter((f) => f.by && !f.older).map((f) => f.by));
  return all.filter((f) => !(f.older && current.has(f.by))).map(({ older: _, ...f }) => f);
};
// the image's run records among the Runs folder's listing, as files() gives them
const records = (listed, image) => {
  const head = analysisName(image.name, image.sha256) + ".";
  return listed.filter((f) => !f.folder && f.name.startsWith(head)).map((f) => [f, RECORD.exec(f.name.slice(head.length))]).filter(([, r]) => r)
    .map(([f, r]) => ({ id: f.id, name: f.name, modified: f.modified, by: null, run: { algorithm: r[1], version: r[2] } }));
};

// [{id, name, modified, by, run}] the image's extractions in the extractions folder of before, no file read: its model, then what its
// subfolder holds, then its run records; a listing of the subfolder and one of the Runs folder, each only where there is one. A
// model in the extractions folder wins over a subfolder's model.json, which is then an earlier file.
export async function files(reader, folder, image) {
  const at = await lookupBefore(reader, folder, image);
  const [old, runs] = await Promise.all([at.sub ? reader.all(at.sub).then(entries) : [], at.runs ? reader.all(at.runs) : []]);
  return [...(at.model ? [at.model] : []), ...old.map(({ model, ...f }) => (model && !at.model ? { ...f, model } : f)), ...records(runs, image)];
}

// An image's extractions as the list shows them, [{id, modified, label, group, locked}], mine first, then the locked one, then the
// others, which the list folds. files: files(); marks: the study file's marks for the image (marksOf); key: who looks (personKey), or
// null; member: whether they may read the study's root. Each is labelled by algorithm version or "by hand", never by a person; someone
// who is not a member is listed only the locked one. The image's model, where it has one, leads as Model, shown to everyone, and every
// other file follows it as an earlier one, in the same order among themselves (req/shell/extractions/model).
export function rows({ files, marks, key, member }) {
  const me = key || null, lock = lockedFile(marks);
  const how = (f) => (f.run ? `${f.run.algorithm} ${f.run.version}` : "by hand"), modelled = files.some((f) => f.model);
  const out = files.map((f) => {
    const locked = f.id === lock, mine = !!me && f.by === me;
    const group = f.model ? "model" : modelled ? "earlier" : mine ? "mine" : locked ? "marked" : "other";
    return { id: f.id, modified: f.modified, mine, locked, label: f.model ? "Model" : mine ? "Yours" : how(f), group, rank: f.model ? 0 : mine ? 1 : locked ? 2 : 3 };
  });
  const order = { model: 0, mine: 1, marked: 2, other: 3, earlier: 4 };
  const shown = (member ? out : out.filter((r) => r.group === "model" || r.mine || r.locked)).map(({ rank, ...r }) => ({ ...r, order: order[r.group] * 10 + rank }));
  return shown.sort((a, b) => a.order - b.order || (b.locked - a.locked) || String(b.modified).localeCompare(String(a.modified)))
    .map(({ order: _, ...r }) => r);
}

// the study file's marks for one image, by its SHA-256, {locked: {file, by}} where it is locked (lock.js)
export const marksOf = (marks, sha) => (sha && marks && typeof marks[sha] === "object" ? marks[sha] : {});

// Map(analysisName -> {held, needed}) over every image the extractions folder holds a model or a subfolder of before for, or a
// marker of, from its one listing; held when it has either, needed the id of the image's Needs GT marker when it has one
export async function held({ all }, folder) {
  const listed = await all(folder), out = new Map();
  for (const f of listed) if (f.folder ? f.name !== RUNS && f.name !== EARLIER : f.name.endsWith(".json")) out.set(f.folder ? f.name : f.name.slice(0, -".json".length), { held: true });
  for (const f of listed) if (!f.folder && f.name.endsWith(NEEDED)) {
    const name = f.name.slice(0, -NEEDED.length);
    out.set(name, { ...(out.get(name) || {}), needed: f.id });
  }
  return out;
}

// the image marked as needing ground truth: its empty marker created in the extractions folder
export function markNeeded({ writer, folder, image }) {
  return writer.create(folder, neededName(image.name, image.sha256), new Blob([], { type: "text/plain" }));
}

const json = async (doc) => new Blob([await modelText(doc)], { type: "application/json" });
// the entry of that name in folder, or null: one request
const one = async (reader, folder, name, isFolder = false) => (await reader.named(folder, [name])).find((f) => f.name === name && !!f.folder === isFolder) || null;
const modelIn = (reader, folder, image) => one(reader, folder, modelFile(image));
// whether another image among names, those of the image's folder, shares its name once the extension is dropped (req/shell/extractions/unique-names)
export const sharesName = (names, image) => repeated(names).includes(image.name);
// remote: the store, named in the line
export const REPEATED = (remote) => `Another image in this folder has this name. Rename one in ${remote.short} so each can have its own model.`;
// what a document's history is, to tell whether the model on the store is still the one a page last loaded or saved
export const historyKey = (doc) => canonical(doc?.history ?? null);
// how many times the model's listing may move between the read and the write before the save gives way to it
const TRIES = 3;

// The document written as the image's model in its folder (req/shell/extractions/save-safe), never over newer work: the model
// there is read first, and written over only where it is the one this page last loaded or saved (known, its historyKey, or null)
// or where doc's history holds every session of its; it is asked for again just before the write, and a model that moved
// meanwhile is judged again. The store offers no write conditional on a file's content, so this narrows the race and does not
// close it. {id, key, sha} once written, key the historyKey of doc, sha the written file's SHA-256 where the store gave it, else
// null; {moved: {doc, id, modified}}, the model there, where it is not; {refused: "repeated"}, with nothing asked or written, where
// another of names, the file names of the image's folder, shares the image's name. columns: those the study writes its actions by.
export async function saveModel({ reader, writer, folder, image, names, doc, known = null, columns }) {
  if (sharesName(names, image)) return { refused: "repeated" };
  const file = await json(doc);
  let there = await modelIn(reader, folder, image);
  for (let k = 0; ; k++) {
    if (there) {
      const theirs = parseModel(await reader.text(there.id));
      if (historyKey(theirs) !== known && !(await extendsHistory(theirs?.history, doc.history, { columns }))) return { moved: { doc: theirs, id: there.id, modified: there.modified } };
    }
    const now = await modelIn(reader, folder, image);
    if (now?.id === there?.id && now?.modified === there?.modified) break;
    if (k + 1 >= TRIES) return { moved: { doc: now ? parseModel(await reader.text(now.id)) : null, id: now?.id ?? null, modified: now?.modified ?? null } };
    there = now;
  }
  const r = there ? await writer.replace(there.id, file, { keepForever: true }) : await writer.create(folder, modelFile(image), file);
  return { id: r?.id ?? r, key: historyKey(doc), sha: r?.sha256Checksum ?? null };
}

// A batch run's document written as the image's model in its folder where it has none, or over the one there where over is set
// (req/setup/batch), keeping the store's old revision: {id, kept}, kept true where a model was there and left alone; {refused:
// "repeated"}, with nothing asked or written, as saveModel says it.
export async function putModel({ reader, writer, folder, image, names, doc, over = false }) {
  if (sharesName(names, image)) return { refused: "repeated" };
  const there = (await lookup(reader, folder, image)).model?.id ?? null;
  if (there && !over) return { id: there, kept: true };
  const file = await json(doc);
  const r = there ? await writer.replace(there, file, { keepForever: true }) : await writer.create(folder, modelFile(image), file);
  return { id: r?.id ?? r, kept: false };
}
