// Who may open which study (shell/study/members, req/shell/study/visibility, shell/study/review-link): the store's sharing
// decides. A study's root is members-only until the owner shares it by link, so whoever can read the root is a member;
// the stage only says whether the study is also listed for everyone.
"use strict";
/** @import { Store } from "../storage/storage.js" */
/** @import { ListedStudy } from "./study_directory.js" */
/** @import { Stage } from "./stages.js" */
/** @typedef {{ id: string, root: string }} RootedStudy a study listed with its root */

// the stages that list a study for everyone, signed in or not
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

// Whether a study listed in the switcher is offered to a visitor: one with no root to read, a released one, and, signed
// in, one whose root they can read (ids: the studies members() gave). To manage (manages), only one with a root, where its
// settings file is kept.
/**
 * @param {Pick<ListedStudy, "id" | "root" | "stage">} study
 * @param {{ signedIn: boolean, ids: string[] | null, manages?: boolean }} who
 */
export const offers = (study, { signedIn, ids, manages = false }) => (!manages || !!study.root)
  && (!study.root || released(study.stage) || (signedIn && !!ids?.includes(study.id)));
