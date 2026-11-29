// A study's extractions in the remote store (req/shell/extractions/file, req/shell/extractions/save, req/shell/extractions/list,
// req/shell/extractions/model): one `extractions` folder under the study's root, one subfolder per image and in it the image's
// one model, which everyone's saves add to, beside the files of before it: one per person, and one per batch run. Reading goes
// through `reader` (the public folders, no sign-in: all(folder) as [{id, name, folder, modified, properties}], text(id));
// writing through `writer` (the signed-in user's: folder(parent, name), create(parent, name, blob), replace(id, blob, {keepForever})).
"use strict";
import { canonical, extendsHistory } from "./truth_actions.js";

// the image's model, the same file whoever saves it
export const MODEL = "model.json";

const stem = (name) => name.replace(/\.[^.]*$/, "");

// the image's subfolder: its stem and the first 8 hex of its SHA-256
export const subfolderName = (name, sha) => `${stem(name)}__${sha.slice(0, 8)}`;
// the empty file in the extractions folder marking the image as needing ground truth
const NEEDED = ".needs_gt";
export const neededName = (name, sha) => subfolderName(name, sha) + NEEDED;
// a person's key: the first 16 hex of the SHA-256 of their lower-cased email, so a listing of the link-shared folder names
// no one (the email stays inside the file)
export async function personKey(email) {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(email.toLowerCase()));
  return [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, "0")).join("").slice(0, 16);
}
// a person's file in the image's subfolder, and a batch run's: the algorithm's key and the version that ran it
export const personFile = async (email) => `x_${await personKey(email)}.json`;
export const runFile = (algorithm, version) => `run_${algorithm}__${version}.json`;
const PERSON = /^x_([0-9a-f]{16})\.json$/, RUN = /^run_(.+?)__(.+)\.json$/, OLDER = /^gt_(.+@.+)\.json$/;

// the folder the study's extractions are in, from its root's study file (study_root.js read), null while it has none
export const folderOf = (settings) => settings?.extractions || null;

async function subfolder(reader, folder, image) {
  const name = subfolderName(image.name, image.sha256);
  return (await reader.all(folder)).find((f) => f.folder && f.name === name) || null;
}
// an extraction file as the listing gives it, {id, name, modified, by, run}: by the person's key (personKey), or null for a batch run's;
// run {algorithm, version} for a batch run's, else null. A file that is neither is passed over. A file of the name before x_,
// gt_<email>.json, is the person's whose email it holds, passed over where they also have an x_ file (req/shell/extractions/list).
// The image's model is {..., model: true}, by and run null.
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

// [{id, name, modified, by, run}] the image's extractions in folder, from two listings and no file read
export async function files(reader, folder, image) {
  const sub = await subfolder(reader, folder, image);
  return sub ? entries(await reader.all(sub.id)) : [];
}

// the id of the image's subfolder of folder, null where it has none: one request, where reader.folderNamed(folder, name) asks for it by name
export const subfolderId = (reader, folder, image) => reader.folderNamed(folder, subfolderName(image.name, image.sha256));
// the extractions in a subfolder already found, as files() gives them: its one listing
export const filesIn = async (reader, sub) => entries(await reader.all(sub));

// the extraction offered as the person's own among files(): the image's model where it has one, else the person's own
// file of before it, or null
export const ownOf = (all, key) => all.find((f) => f.model) || (key && all.find((f) => f.by === key)) || null;
export async function own(reader, folder, image, email) {
  return ownOf(await files(reader, folder, image), await personKey(email));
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

// Map(subfolder name -> {held, needed}) over every image the extractions folder holds a subfolder for, or a marker of, from its one
// listing; held when it has the subfolder, needed the id of the image's Needs GT marker when it has one
export async function held({ all }, folder) {
  const listed = await all(folder), out = new Map();
  for (const f of listed) if (f.folder) out.set(f.name, { held: true });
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
  return (await subfolder(reader, folder, image))?.id ?? (await writer.folder(folder, subfolderName(image.name, image.sha256)));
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
