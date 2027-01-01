// Who may open which study (shell/study/members, req/shell/study/visibility, shell/study/review-link): the store's sharing
// decides. A study's root is members-only until the owner shares it by link, so whoever can read the root is a member;
// of the person's own list the switcher offers those whose root they can read (req/shell/study/own-list).
"use strict";
/** @import { Store } from "../storage/storage.js" */
/** @import { ListedStudy } from "./study_directory.js" */
/** @import { Stage } from "./stages.js" */
/** @typedef {{ id: string, root: string }} RootedStudy a study with its root */

// the stages that open a study to everyone, unasked
/** @type {Stage[]} */
const RELEASED = ["Public"];
/** @param {string | null | undefined} stage */
export const released = (stage) => RELEASED.includes(/** @type {Stage} */ (stage));

// The ids of the studies whose root the signed-in user can read, asked of each store in one batch request.
// held: each store with its studies (systems.js), [{store, studies: [{id, root}]}], root the store's id of the study's root folder.
/**
 * @param {readonly { store: Pick<Store, "readable">, studies: RootedStudy[] }[]} held
 * @returns {Promise<string[]>}
 */
export async function members(held) {
  // holds: listing, id, sign-in
  return (await Promise.all(held.map(({ store, studies }) => store.readable(studies.map((s) => s.root)).settle("members.readable", {
    ok: (o) => readers(studies, o.value),
    missing: /** @returns {never} */ (o) => { throw o.error; },
    denied: /** @returns {never} */ (o) => { throw o.error; },
    unknown: /** @returns {never} */ (o) => { throw o.error; },
  })))).flat();
}
// the ids of the studies asked whose root the store answered can be read
/**
 * @param {RootedStudy[]} asked
 * @param {(boolean | null)[]} answers
 */
export const readers = (asked, answers) => asked.filter((s, k) => answers[k]).map((s) => s.id);

// Whether the switcher offers a study it has: one with no root, which everyone is offered, and one of the person's list. For
// someone signed in with its store (signedIn), not one whose root said says they cannot read, nor any before the store has
// answered (said null); of one not asked about, opening it asks. To manage (manages), only one known to be theirs to read.
/**
 * @param {Pick<ListedStudy, "id" | "root">} study
 * @param {{ signedIn: boolean, said: ReadonlyMap<string, boolean> | null, manages?: boolean }} who
 */
export const offers = ({ id, root }, { signedIn, said, manages = false }) => {
  if (!root) return !manages;
  if (manages) return signedIn && !!said?.get(id);
  return !signedIn || (!!said && said.get(id) !== false);
};
