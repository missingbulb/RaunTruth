// The owner's lock on an image's model (req/shell/extractions/lock): the study file's mark that says the model is correct, and the icon
// that shows it wherever the page shows a locked file.
"use strict";

import { LOCKED } from "../formats/marks.js";
export { LOCKED };
/** @typedef {{file: string, by: string | null, sha256?: string}} Lock */
/** @typedef {{locked?: Lock}} ImageMarks */
/** @typedef {Record<string, ImageMarks>} Marks */

// the file id the lock names in an image's marks (marksOf), or null
/**
 * @param {ImageMarks | null | undefined} marks
 * @returns {string | null}
 */
export const lockedFile = (marks) => (typeof marks?.[LOCKED]?.file === "string" ? marks[LOCKED].file : null);

// the lock icon, closed or open, as markup sized by its container's font, made by the page's markup helper
/**
 * @template M
 * @param {(strings: TemplateStringsArray, ...values: unknown[]) => M} html
 * @returns {M}
 */
export const lockIcon = (html, closed = true) =>
  html`<svg class="lock-icon" viewBox="0 0 16 16" width="1em" height="1em" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="7" width="10" height="7.5" rx="1.5"/><path d="${closed ? "M5.5 7V5a2.5 2.5 0 0 1 5 0v2" : "M5.5 7V5a2.5 2.5 0 0 1 4.9-.7"}"/></svg>`;
