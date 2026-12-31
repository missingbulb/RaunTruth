// What a save does where the file was edited elsewhere since the page read it (req/shell/drive/save-policy): whoever asks for
// the save says it as it asks, onEdited: one of these four, and none is assumed.
"use strict";

/**
 * Nothing is kept where what the person changed is no longer what they saw; seen: what they saw, under the keys changed.
 * writeFirst: written from the page's copy of the file with nothing read, and looked into after, as Reapply is
 * @template {Record<string, unknown>} [S=Record<string, unknown>]
 * @typedef {{ policy: "refuse", seen: S, writeFirst?: boolean }} Refuse
 */
/**
 * The change is made to the page's copy of the file, and again to what another saved meanwhile. For a change that names one thing (a tag, a folder, a mark) and is right
 * whatever else the file holds; why: what makes this one so
 * @typedef {{ policy: "reapply", why: string }} Reapply
 */
/**
 * The file is written anew from what it is made of, so nothing in it is anyone's own work; why: what it is made of
 * @typedef {{ policy: "rebuild", why: string }} Rebuild
 */
/**
 * The file is written over whatever it holds. The owner's to allow, file by file, under "overrides" in the store matrix's
 * table; why: whose word it is
 * @typedef {{ policy: "override", why: string }} Override
 */
/** @typedef {Refuse | Reapply | Rebuild | Override} SavePolicy */

/** @template {Record<string, unknown>} S @param {S} seen @param {{ writeFirst?: boolean }} [how] @returns {Refuse<S>} */
export const refuse = (seen, { writeFirst = false } = {}) => ({ policy: "refuse", seen, writeFirst });
/** @param {string} why @returns {Reapply} */
export const reapply = (why) => ({ policy: "reapply", why });
/** @param {string} why @returns {Rebuild} */
export const rebuild = (why) => ({ policy: "rebuild", why });
/** @param {string} why @returns {Override} */
export const override = (why) => ({ policy: "override", why });
