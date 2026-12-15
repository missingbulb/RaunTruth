// An image's marks in the study file (req/shell/extractions/lock): {<image's SHA-256>: {locked: {file, by, sha256}}}, the lock alone.
"use strict";

export const LOCKED = "locked";

// each image's lock of the marks a study file holds, every other key left out
/** @typedef {{ [LOCKED]: { file: string, by: string | null, sha256?: string } }} Locked */
/** @type {(marks: unknown) => Record<string, Locked>} */
export const locksOf = (marks) => Object.fromEntries(Object.entries(marks && typeof marks === "object" ? marks : {})
  .filter(([, m]) => m?.[LOCKED] && typeof m[LOCKED] === "object").map(([sha, m]) => [sha, { [LOCKED]: m[LOCKED] }]));
