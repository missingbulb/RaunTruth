// A tagger's drafts of their ground truth, kept on this device in IndexedDB (req/shell/ground-truth/save-draft): one record
// per study and image SHA-256, {study, sha256, name, saved, log, count, model, replay}: `log` the active GT actions as a
// file's `history` holds them, `count` how many of them are the tagger's, `model` the study's document of the model.
// Every method rejects when the browser's storage fails, for the caller to say.
"use strict";
import { addTips } from "../../base/tips.js";
/** @import { StoredHistory, CheckResult } from "../../models/truth_actions.js" */
/** @import { ModelDoc } from "../../models/model_file.js" */
/** @typedef {{study: string, sha256: string, name: string, saved: string, log?: StoredHistory, count?: number, model: ModelDoc, replay?: CheckResult["replay"], common?: string | null, shared?: number}} Draft */

export const DRAFTS = "gt-drafts"; // the IndexedDB database of those records
// what a page before 2026-11-17 kept of the edits in the settings' storage, which nothing reads now
// (req/shell/ground-truth/old-stores): the page's drafts, and a study's under a name of its own, which a study in the
// sandbox cannot reach
const OLD_KEPT = Object.freeze(["gt-draft|", "mv-model:"]);

export function dropOldDrafts() {
  try {
    for (const k of Object.keys(localStorage).filter((k) => OLD_KEPT.some((start) => k.startsWith(start)))) localStorage.removeItem(k);
  } catch { /* nothing kept */ }
}

export function truthDrafts() {
  /**
   * @template T
   * @param {IDBTransactionMode} mode
   * @param {(s: IDBObjectStore) => IDBRequest<T>} act
   * @returns {Promise<T | undefined>}
   */
  const through = (mode, act) => new Promise((ok, bad) => {
    /** @type {IDBOpenDBRequest} */
    let q;
    try { q = indexedDB.open(DRAFTS, 1); } catch (e) { return bad(e); }
    q.onupgradeneeded = () => q.result.createObjectStore("drafts", { keyPath: ["study", "sha256"] });
    q.onerror = () => bad(q.error);
    q.onsuccess = () => {
      const db = q.result;
      try {
        const t = db.transaction("drafts", mode), r = act(t.objectStore("drafts"));
        t.oncomplete = () => { db.close(); ok(r?.result); };
        t.onerror = t.onabort = () => { db.close(); bad(t.error); };
      } catch (e) { db.close(); bad(e); }
    };
  });
  return {
    /** @type {(study: string, sha256: string) => Promise<Draft | null>} */
    get: (study, sha256) => through("readonly", (s) => s.get([study, sha256])).then((r) => r ?? null),
    /** @type {(record: Draft) => Promise<IDBValidKey | undefined>} */
    put: (record) => through("readwrite", (s) => s.put(record)),
    /** @type {(study: string, sha256: string) => Promise<undefined>} */
    delete: (study, sha256) => through("readwrite", (s) => s.delete([study, sha256])),
    /** @type {() => Promise<Draft[]>} */
    all: () => through("readonly", (s) => s.getAll()).then((r) => r ?? []),
  };
}

// its tips in the empty viewer (req/shell/image/tips)
addTips([
  { n: 11, for: "taggers", title: "Your work keeps itself", text: "Your annotations are kept on this device a moment after each edit. Open the image again and Resume, in the Analysis box, picks up where you stopped.", needs: ["annotating"], demo: "resume" },
]);
