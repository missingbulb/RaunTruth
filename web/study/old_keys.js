// Which of the keys a study says it kept in this browser before (its study.json's keeps.old) the shell deletes for it
// (req/shell/ground-truth/old-stores): the browser's storage is every study's and the shell's, so a study clears its own alone.
"use strict";

// what every key of the shell's own begins with
export const SHELLS = "rauntruth-";

// one starting as the other does, so that a key could be under both
const meet = (/** @type {string} */ a, /** @type {string} */ b) => a.startsWith(b) || b.startsWith(a);

/**
 * An old key, or the start of one where it ends in ":", of study `own` that may be another's, so is never deleted.
 * @param {string} old
 * @param {{ own: string, studies: readonly string[], shells: readonly string[] }} whose studies: every study's id; shells: the
 *   shell's keys, or what they begin with
 */
export const anothers = (old, { own, studies, shells }) => [...shells, ...studies.filter((id) => id !== own && !own.startsWith(id + "-")).map((id) => id + "-")].some((k) => meet(old, k));

// whether key k is the old one
export const isOld = (/** @type {string} */ k, /** @type {string} */ old) => (old.endsWith(":") ? k.startsWith(old) : k === old);
