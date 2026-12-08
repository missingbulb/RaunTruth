// A model's file (req/shell/extractions/file): the shell's envelope around a study's model, read and written here alone.
// In the page a model's document is flat, the study's keys beside the shell's (`study`, `image`, `history`); the file
// keeps the study's under `model`. A file of before the envelope is that flat document itself.
"use strict";
import { bare, modelOf, readHistory, writeHistory } from "./truth_actions.js";

export const MODEL_FORMAT = "rauntruth-model/2";
const [FAMILY, MAJOR] = MODEL_FORMAT.split("/");

// the envelope's `study`: the study's id and its model's version, as the study names it (`VERSION` of its GT actions),
// else the one its model's own `format` ends with, 1 where it names none
export const studyTag = (id, doc, version) => `${id}/${version ?? /\/(\d+)$/.exec(doc?.format ?? "")?.[1] ?? 1}`;

// the document a parsed file holds
export function fromFile(file) {
  const [family, major] = typeof file?.format === "string" ? file.format.split("/") : [];
  if (family !== FAMILY) return file;
  if (major !== MAJOR) throw new Error(`this file was written by a newer version of the page (${file.format})`);
  return { ...file.model, study: file.study, image: file.image, history: { lines: file.history ?? [], snapshots: file.snapshots ?? {} } };
}
export const parseModel = (text) => fromFile(JSON.parse(text));

// the history a document is written with: its own, in the form written now; for one that has none, who made it and
// when, as a session holding the model as a base
async function historyOf(doc) {
  if (Array.isArray(doc.history?.lines)) return doc.history;
  const actions = await readHistory(doc.history);
  if (actions.length || (!doc.tagger && !doc.created)) return writeHistory(actions);
  return writeHistory([{ type: "base", at: doc.created ?? new Date().toISOString(), ...(doc.tagger ? { by: doc.tagger } : {}), model: modelOf(doc),
    from: { tagger: doc.tagger, created: doc.created } }]);
}

const scalar = (v) => v === null || typeof v !== "object";
// a value on one line
function inline(v) {
  if (scalar(v)) return JSON.stringify(v);
  if (Array.isArray(v)) return `[${v.map((x) => inline(x === undefined ? null : x)).join(", ")}]`;
  return `{${Object.entries(v).filter(([, x]) => x !== undefined).map(([k, x]) => `${JSON.stringify(k)}: ${inline(x)}`).join(", ")}}`;
}
// a value whose items each take a line: a list of items, or items by their id
function lined(v, pad) {
  const items = Array.isArray(v) ? v.map((x) => inline(x)) : Object.entries(v).map(([k, x]) => `${JSON.stringify(k)}: ${inline(x)}`);
  const [open, close] = Array.isArray(v) ? "[]" : "{}";
  return items.length ? `${open}\n${items.map((x) => `${pad} ${x}`).join(",\n")}\n${pad}${close}` : open + close;
}
const isList = (v) => !scalar(v) && Object.values(v).length > 0 && Object.values(v).every((x) => !scalar(x));
function modelBlock(model) {
  const keys = Object.entries(model).filter(([, v]) => v !== undefined);
  return keys.length ? `{\n${keys.map(([k, v]) => `  ${JSON.stringify(k)}: ${isList(v) ? lined(v, "  ") : inline(v)}`).join(",\n")}\n }` : "{}";
}

// the text of the file a document is saved as: the envelope's keys in their order, each item of the model and each
// action on a line of its own, so that what did not change is written as it was
export async function modelText(doc) {
  const { lines, snapshots } = await historyOf(doc);
  const parts = [
    ["format", JSON.stringify(MODEL_FORMAT)],
    ["study", doc.study === undefined ? undefined : JSON.stringify(doc.study)],
    ["image", doc.image === undefined ? undefined : inline(doc.image)],
    ["model", modelBlock(bare(doc))],
    ["history", lined(lines, " ")],
    ["snapshots", lined(snapshots, " ")],
  ].filter(([, v]) => v !== undefined);
  return `{\n${parts.map(([k, v]) => ` ${JSON.stringify(k)}: ${v}`).join(",\n")}\n}\n`;
}
