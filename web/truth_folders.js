// A study's extractions in the remote store (req/shell/extractions/file, req/shell/extractions/save, req/shell/extractions/list,
// req/shell/extractions/model, req/shell/extractions/layout): one `extractions` folder under the study's root, holding each image's
// one model, `<stem>__<sha8>.json`, which everyone's saves add to, and in its `Runs` folder each batch run's record of the image.
// The layout of before it, one subfolder per image holding its `model.json` and the files of one person and one batch run each,
// is still read until the owner has migrated it. Reading goes through `reader` (the public folders, no sign-in: all(folder) as
// [{id, name, folder, modified, properties}], named(folder, names) as the entries of those names, text(id)); writing through
// `writer` (the signed-in user's: folder(parent, name), create(parent, name, blob), replace(id, blob, {keepForever})).
"use strict";
import { canonical, extendsHistory } from "./truth_actions.js";

// the model in an image's subfolder of before, the same file whoever saved it
export const MODEL = "model.json";
// the folder of the batch runs' records, in the extractions folder, and the one the owner moves the files of before to
export const RUNS = "Runs", EARLIER = "Earlier";

const stem = (name) => name.replace(/\.[^.]*$/, "");

// what the image's files are named for: its stem and the first 8 hex of its SHA-256
export const analysisName = (name, sha) => `${stem(name)}__${sha.slice(0, 8)}`;
// the image's model in the extractions folder
export const modelFile = (image) => `${analysisName(image.name, image.sha256)}.json`;
// the empty file in the extractions folder marking the image as needing ground truth
const NEEDED = ".needs_gt";
export const neededName = (name, sha) => analysisName(name, sha) + NEEDED;
// a person's key: the first 16 hex of the SHA-256 of their lower-cased email, so a listing of the link-shared folder names
// no one (the email stays inside the file)
export async function personKey(email) {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(email.toLowerCase()));
  return [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, "0")).join("").slice(0, 16);
}
// a person's file in the image's subfolder of before, and a batch run's there: the algorithm's key and the version that ran it
export const personFile = async (email) => `x_${await personKey(email)}.json`;
export const runFile = (algorithm, version) => `run_${algorithm}__${version}.json`;
const PERSON = /^x_([0-9a-f]{16})\.json$/, RUN = /^run_(.+?)__(.+)\.json$/, OLDER = /^gt_(.+@.+)\.json$/, RECORD = /^(.+?)__(.+)\.json$/;

// the folder the study's extractions are in, from its root's study file (study_root.js read), null while it has none
export const folderOf = (settings) => settings?.extractions || null;

// What the extractions folder holds of the image, {model, sub, runs}, from one request asking for three names: model its model
// as files() gives it, sub the id of its subfolder of before, runs the id of the Runs folder; each null where there is none
export async function lookup(reader, folder, image) {
  const name = analysisName(image.name, image.sha256), got = await reader.named(folder, [modelFile(image), name, RUNS]);
  const model = got.find((f) => !f.folder && f.name === modelFile(image));
  return { model: model ? { id: model.id, name: model.name, modified: model.modified, by: null, run: null, model: true } : null,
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

// [{id, name, modified, by, run}] the image's extractions in folder, no file read: its model, then what its subfolder of before
// holds, then its run records. found: what lookup() found of the image, which spares its request; then a listing of the
// subfolder and one of the Runs folder, each only where there is one. A model in the extractions folder wins over a subfolder's
// model.json, which is then an earlier file.
export async function files(reader, folder, image, found = null) {
  const at = found || (await lookup(reader, folder, image));
  const [old, runs] = await Promise.all([at.sub ? reader.all(at.sub).then(entries) : [], at.runs ? reader.all(at.runs) : []]);
  return [...(at.model ? [at.model] : []), ...old.map(({ model, ...f }) => (model && !at.model ? { ...f, model } : f)), ...records(runs, image)];
}

// the extraction offered as the person's own (ownOf) of what lookup() found: the image's model with no listing where it has
// one, else from the one listing of its subfolder of before, or null
export async function ownFound(reader, found, key) {
  if (found?.model) return found.model;
  return found?.sub ? ownOf(await entries(await reader.all(found.sub)), key) : null;
}

// the extraction offered as the person's own among files(): the image's model where it has one, else the person's own
// file of before it, or null
export const ownOf = (all, key) => all.find((f) => f.model) || (key && all.find((f) => f.by === key)) || null;
export async function own(reader, folder, image, email) {
  return ownFound(reader, await lookup(reader, folder, image), await personKey(email));
}

// An image's extractions as the list shows them, [{id, modified, label, group, marks}], mine first, then the marked
// (GT before official), then the others, which the list folds. files: files(); marks: the study file's marks for the image,
// {gt: {file}, official: {file}} (marksOf); key: who looks (personKey), or null; member: whether they may read the study's
// root. Each is labelled by algorithm version or "by hand", never by a person; someone who is not a member is listed only
// the marked. The image's model, where it has one, leads as Model, shown to everyone, and every other file follows it as an
// earlier one, in the same order among themselves (req/shell/extractions/model).
export function rows({ files, marks, key, member }) {
  const me = key || null, tags = (f) => ["gt", "official"].filter((k) => marks?.[k]?.file === f.id);
  const how = (f) => (f.run ? `${f.run.algorithm} ${f.run.version}` : "by hand"), modelled = files.some((f) => f.model);
  const out = files.map((f) => {
    const t = tags(f), mine = !!me && f.by === me;
    const words = [f.model ? "Model" : mine ? "Yours" : how(f), ...t.map((k) => (k === "gt" ? "GT" : "official"))];
    const group = f.model ? "model" : modelled ? "earlier" : mine ? "mine" : t.length ? "marked" : "other";
    return { id: f.id, modified: f.modified, mine, marks: t, label: words.join(" · "), group, rank: f.model ? 0 : mine ? 1 : t.length ? 2 : 3 };
  });
  const order = { model: 0, mine: 1, marked: 2, other: 3, earlier: 4 };
  const shown = (member ? out : out.filter((r) => r.group === "model" || r.mine || r.marks.length)).map(({ rank, ...r }) => ({ ...r, order: order[r.group] * 10 + rank }));
  return shown.sort((a, b) => a.order - b.order || (b.marks.includes("gt") - a.marks.includes("gt")) || String(b.modified).localeCompare(String(a.modified)))
    .map(({ order: _, ...r }) => r);
}

// the study file's marks for one image, by its SHA-256: {gt, official}, each {file} or absent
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

// the subfolder for the image in folder, made when it has none: its id
async function ensure(reader, writer, folder, image) {
  return (await lookup(reader, folder, image)).sub ?? (await writer.folder(folder, analysisName(image.name, image.sha256)));
}

const json = (doc) => new Blob([JSON.stringify(doc, null, 1)], { type: "application/json" });
const modelIn = async (reader, sub) => (await reader.all(sub)).find((f) => !f.folder && f.name === MODEL) || null;
// what a document's history is, to tell whether the model on the store is still the one a page last loaded or saved
export const historyKey = (doc) => canonical(doc?.history ?? null);
// how many times the model's listing may move between the read and the write before the save gives way to it
const TRIES = 3;

// The document written as the image's model in folder (req/shell/extractions/save-safe), never over newer work: the model there
// is read first, and written over only where it is the one this page last loaded or saved (known, its historyKey, or null)
// or where doc's history holds every session of its; its listing is read again just before the write, and a model that moved
// meanwhile is judged again. The store offers no write conditional on a file's content, so this narrows the race and does not
// close it. {id, key} once written, key the historyKey of doc; {moved: {doc, id, modified}}, the model there, where it is not.
export async function saveModel({ reader, writer, folder, image, doc, known = null }) {
  const sub = await ensure(reader, writer, folder, image);
  let there = await modelIn(reader, sub);
  for (let k = 0; ; k++) {
    if (there) {
      const theirs = JSON.parse(await reader.text(there.id));
      if (historyKey(theirs) !== known && !(await extendsHistory(theirs?.history, doc.history))) return { moved: { doc: theirs, id: there.id, modified: there.modified } };
    }
    const now = await modelIn(reader, sub);
    if (now?.id === there?.id && now?.modified === there?.modified) break;
    if (k + 1 >= TRIES) return { moved: { doc: now ? JSON.parse(await reader.text(now.id)) : null, id: now?.id ?? null, modified: now?.modified ?? null } };
    there = now;
  }
  const r = there ? await writer.replace(there.id, json(doc), { keepForever: true }) : await writer.create(sub, MODEL, json(doc));
  return { id: r?.id ?? r, key: historyKey(doc) };
}

// A batch run's document written as the image's model in folder where it has none, or over the one there where over is set
// (req/setup/batch), keeping the store's old revision: {id, kept}, kept true where a model was there and left alone
export async function putModel({ reader, writer, folder, image, doc, over = false }) {
  const sub = await ensure(reader, writer, folder, image), there = await modelIn(reader, sub);
  if (there && !over) return { id: there.id, kept: true };
  const r = there ? await writer.replace(there.id, json(doc), { keepForever: true }) : await writer.create(sub, MODEL, json(doc));
  return { id: r?.id ?? r, kept: false };
}

// the batch run's document written as its extraction of the image in folder, the file runFile(algorithm, version) names, replacing
// a file of that name; the file's id
export async function saveRun({ reader, writer, folder, image, algorithm, version, doc }) {
  const sub = await ensure(reader, writer, folder, image), name = runFile(algorithm, version);
  const blob = new Blob([JSON.stringify(doc, null, 1)], { type: "application/json" });
  const there = (await reader.all(sub)).find((f) => !f.folder && f.name === name);
  return there ? writer.replace(there.id, blob) : writer.create(sub, name, blob);
}
