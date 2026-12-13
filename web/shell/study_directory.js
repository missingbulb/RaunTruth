// The Study Directory the switcher shows (req/shell/study/directory): the studies the release lists, each from its study.json
// alone, overlaid with what each study's own settings file said when this device last read it. The device keeps that copy
// in one browser key, which the Storage tab lists and the user may delete, whoever is signed in or none; the page reads the
// files again only when it has no copy, the list names a study the copy lacks, or the study on show says otherwise.
"use strict";
import { SETTINGS } from "../storage/study_root.js";
import { STAGES } from "./stages.js";

// {study id: {title?, stage?, description?, signedIn}}: a key a study's file did not say is absent, and a study whose file
// was asked for and not read has only signedIn
export const DIRECTORY = "nor-study-directory";
const VALUES = ["title", "stage", "description"];

const plain = (v) => (v && typeof v === "object" && !Array.isArray(v) ? v : null);
const text = (v) => (typeof v === "string" && v.trim() ? v.trim() : undefined);

// the copy this device keeps, whatever it holds that reads as an entry
export function kept() {
  let got = null;
  try { got = plain(JSON.parse(localStorage.getItem(DIRECTORY))); } catch { /* none kept, or not readable */ }
  return Object.fromEntries(Object.entries(got ?? {}).filter(([, e]) => plain(e)));
}
export function keep(copy) {
  try { localStorage.setItem(DIRECTORY, JSON.stringify(copy)); } catch { /* private mode: this page only */ }
}

// what a settings file says of a study, each key present only where the file states it
export function valuesOf(doc) {
  const d = plain(doc) ?? {};
  const out = { title: text(d.title), stage: STAGES.includes(d.stage) ? d.stage : undefined, description: text(d.description) };
  return Object.fromEntries(Object.entries(out).filter(([, v]) => v !== undefined));
}

// the entries a visitor may use: one read signed in names what its reader alone may see, so a visitor signed out has none of them
export const usable = (copy, signedIn) => Object.fromEntries(Object.entries(copy).filter(([, e]) => signedIn || !e.signedIn));

// the listed studies with what the copy says over what the list does, by title
export function overlaid(listed, copy) {
  return listed.map((s) => ({ ...s, ...Object.fromEntries(VALUES.filter((k) => copy[s.id]?.[k] !== undefined).map((k) => [k, copy[s.id][k]])) }))
    .sort((a, b) => a.title.toLowerCase().localeCompare(b.title.toLowerCase()));
}

// whether the list names a study with a root that the copy has no entry for, or, for a visitor signed in, only one read signed out
export const lacking = (listed, copy, signedIn) => listed.some((s) => s.root && (!copy[s.id] || (signedIn && !copy[s.id].signedIn)));

// whether what a settings file says of a study differs from the copy's entry for it
export const differs = (copy, id, values) => !copy[id] || VALUES.some((k) => copy[id][k] !== values[k]);

// the call that lists a root for its settings file, for a batch request
export const listing = (remote, root) => `files?${remote.namedQuery(root, [SETTINGS])}`;
// the id of the settings file a batch's answer to that call holds: null where the root holds none, undefined where it could not be read
const fileIn = (remote, answer) => (answer?.status === 200 ? remote.namedEntries(answer.body?.files ?? [], [SETTINGS]).find((f) => !f.folder)?.id ?? null : undefined);

// The copy after reading the settings files of the studies with a root: studies [{id, root}], answers the batch's answers to their
// listing calls, in order, read by the visitor's token or the site's key as remote reads them. Each entry is replaced by what its
// file says; a study whose file was not read keeps what its entry said, marked as read by this visitor. A root or file the
// reader may not see is no warning: a visitor is not let read every study.
export async function refreshed({ remote, studies, answers, copy, signedIn }) {
  const out = { ...copy };
  await Promise.all(studies.map(async (s, k) => {
    const id = fileIn(remote, answers[k]);
    let values;
    try {
      if (id === undefined) throw Object.assign(new Error(`its root could not be listed (${answers[k]?.status ?? "no answer"})`), { noAccess: [403, 404].includes(answers[k]?.status) });
      if (id === null) values = {};
      else values = valuesOf(JSON.parse(new TextDecoder().decode((await remote.file(id, SETTINGS)).bytes)));
    } catch (e) {
      if (!e.noAccess) console.warn(`study ${s.id}: its settings file was not read for the study list:`, e);
      out[s.id] = { ...out[s.id], signedIn };
      return;
    }
    out[s.id] = { ...values, signedIn };
  }));
  return out;
}
