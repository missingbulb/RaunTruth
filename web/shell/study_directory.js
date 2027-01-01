// The Study Directory the switcher shows (req/shell/study/directory): the studies the release lists, each from its study.json
// alone, overlaid with what each study's own settings file said when this device last read it. The device keeps that copy
// in one browser key, which the Storage tab lists and the user may delete, whoever is signed in or none; the page reads the
// files again only when it has no copy, the list names a study the copy lacks, or the study on show says otherwise.
"use strict";
import { SETTINGS, codeOf } from "../storage/study_root.js";
import { STAGES } from "./stages.js";
/** @import { Store } from "../storage/storage.js" */
/** @import { RootedStudy } from "./members.js" */
/** @import { Stage } from "./stages.js" */

// a study the release lists (studies.json): root the link to its root folder in its store, none for a study with none; stage null for
// a study outside the stages; code the study of the site's whose code its settings file says it runs
/** @typedef {{ id: string, title: string, stage: Stage | null, description?: string, icon?: string, root?: string | null, code?: string }} ListedStudy */
/** @typedef {{ title?: string, stage?: Stage, description?: string, code?: string }} StudyValues */
/** @typedef {StudyValues & { signedIn?: boolean }} DirectoryEntry */
/** @typedef {Record<string, DirectoryEntry>} Directory */

// {study id: {title?, stage?, description?, code?, signedIn}}: a key a study's file did not say is absent, and a study whose file
// was asked for and not read has only signedIn
export const DIRECTORY = "rauntruth-study-directory";
/** @type {(keyof StudyValues)[]} */
const VALUES = ["title", "stage", "description", "code"];

/**
 * @param {unknown} v
 * @returns {Record<string, unknown> | null}
 */
const plain = (v) => (v && typeof v === "object" && !Array.isArray(v) ? /** @type {Record<string, unknown>} */ (v) : null);
/** @param {unknown} v */
const text = (v) => (typeof v === "string" && v.trim() ? v.trim() : undefined);

// the copy this device keeps, whatever it holds that reads as an entry
/** @returns {Directory} */
export function kept() {
  let got = null;
  try { got = plain(JSON.parse(/** @type {string} */ (localStorage.getItem(DIRECTORY)))); } catch { /* none kept, or not readable */ }
  return /** @type {Directory} */ (Object.fromEntries(Object.entries(got ?? {}).filter(([, e]) => plain(e))));
}
/** @param {Directory} copy */
export function keep(copy) {
  try { localStorage.setItem(DIRECTORY, JSON.stringify(copy)); } catch { /* private mode: this page only */ }
}

// what a settings file says of a study, each key present only where the file states it
/**
 * @param {unknown} doc
 * @returns {StudyValues}
 */
export function valuesOf(doc) {
  const d = plain(doc) ?? {};
  const out = { title: text(d.title), stage: STAGES.includes(d.stage) ? d.stage : undefined, description: text(d.description), code: codeOf(d) ?? undefined };
  return Object.fromEntries(Object.entries(out).filter(([, v]) => v !== undefined));
}

// the entries a visitor may use: one read signed in names what its reader alone may see, so a visitor its store does not know
// (known, of a study's id) has none of them
/**
 * @param {Directory} copy
 * @param {(id: string) => boolean} known
 * @returns {Directory}
 */
export const usable = (copy, known) => Object.fromEntries(Object.entries(copy).filter(([id, e]) => !e.signedIn || known(id)));

// the listed studies with what the copy says over what the list does, by title
/**
 * @param {ListedStudy[]} listed
 * @param {Directory} copy
 * @returns {ListedStudy[]}
 */
export function overlaid(listed, copy) {
  return listed.map((s) => ({ ...s, ...Object.fromEntries(VALUES.filter((k) => copy[s.id]?.[k] !== undefined).map((k) => [k, copy[s.id][k]])) }))
    .sort((a, b) => a.title.toLowerCase().localeCompare(b.title.toLowerCase()));
}

// whether the list names a study with a root that the copy has no entry for, or, for a visitor its store knows, only one read signed out
/**
 * @param {Pick<ListedStudy, "id" | "root">[]} listed
 * @param {Directory} copy
 * @param {(id: string) => boolean} known
 */
export const lacking = (listed, copy, known) => listed.some((s) => s.root && (!copy[s.id] || (known(s.id) && !copy[s.id].signedIn)));

// whether what a settings file says of a study differs from the copy's entry for it
/**
 * @param {Directory} copy
 * @param {string} id
 * @param {StudyValues} values
 */
export const differs = (copy, id, values) => !copy[id] || VALUES.some((k) => copy[id][k] !== values[k]);

// the look that finds a root's settings file, one of several asked together
/** @param {string} root */
export const listing = (root) => ({ folder: root, names: [SETTINGS] });

// The copy after reading the settings files of the studies with a root: studies [{id, root}], answers what the store found in
// each root (listing), in order, read by the visitor's token or the site's key as remote reads them. Each entry is replaced by what its
// file says; a study whose file was not read keeps what its entry said, marked as read by this visitor. A root or file the
// reader may not see is no warning: a visitor is not let read every study.
/** @typedef {{ remote: Pick<Store, "file">, studies: RootedStudy[], answers: import("../storage/store_contract.js").NamedIn["named"], copy: Directory, signedIn: boolean }} DirectoryReading */
/**
 * @param {DirectoryReading} reading
 * @returns {Promise<Directory>}
 */
export async function refreshed({ remote, studies, answers, copy, signedIn }) {
  const out = { ...copy };
  await Promise.all(studies.map(async (s, k) => {
    const found = answers[k];
    /** @param {unknown} e */
    const unread = (e) => console.warn(`study ${s.id}: its settings file was not read for the study list:`, e);
    /** @type {StudyValues | null} */
    let values = null;
    if (!Array.isArray(found)) {
      if (found.kind !== "missing" && !(found.kind === "denied" && found.why === "view")) unread(found.error);
    } else if (!found.some((f) => !f.folder)) values = {};
    else {
      values = await remote.file(/** @type {{ id: string }} */ (found.find((f) => !f.folder)).id, SETTINGS).settle("directory.settings", {
        ok: (o) => { try { return valuesOf(JSON.parse(new TextDecoder().decode(o.value.bytes))); } catch (e) { unread(e); return null; } },
        missing: () => /** @type {StudyValues | null} */ (null),
        denied: () => null,
        unknown: (o) => { unread(o.error); return null; },
      });
    }
    out[s.id] = values ? { ...values, signedIn } : { ...out[s.id], signedIn };
  }));
  return out;
}
