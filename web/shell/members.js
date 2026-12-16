// Who may open which study (shell/study/members, req/shell/study/visibility, shell/study/review-link): the store's sharing
// decides. A study's root is members-only until the owner shares it by link, so whoever can read the root is a member;
// the stage only says whether the study is also listed for everyone.
"use strict";
/** @import { store } from "../storage/storage.js" */
/** @import { ListedStudy } from "./study_directory.js" */
/** @import { Stage } from "./stages.js" */
/** @typedef {{ id: string, root: string }} RootedStudy a study listed with its root */

// the stages that list a study for everyone, signed in or not
/** @type {Stage[]} */
const RELEASED = ["Public"];
/** @param {string | null | undefined} stage */
export const released = (stage) => RELEASED.includes(/** @type {Stage} */ (stage));

// The ids of the studies whose root the signed-in user can read, asked of the store in one batch request.
// studies: [{id, root}], root the store's id of the study's root folder, null for a study with none (nothing to read).
/**
 * @param {Pick<typeof store, "batch">} remote
 * @param {Pick<ListedStudy, "id" | "root">[]} studies
 * @returns {Promise<string[]>}
 */
export async function members(remote, studies) {
  const asked = /** @type {RootedStudy[]} */ (studies.filter((s) => s.root));
  if (!asked.length) return [];
  // holds: listing, id, sign-in
  return remote.batch(memberCalls(asked)).settle("members.readable", {
    ok: (o) => readable(asked, o.value),
    missing: /** @returns {never} */ (o) => { throw o.error; },
    denied: /** @returns {never} */ (o) => { throw o.error; },
    unknown: /** @returns {never} */ (o) => { throw o.error; },
  });
}
// the calls that ask the store whether each study's root can be read, for a batch request, and the ids of those it answered 200
/** @param {RootedStudy[]} asked */
export const memberCalls = (asked) => asked.map((s) => `files/${encodeURIComponent(s.root)}?fields=id`);
/**
 * @param {RootedStudy[]} asked
 * @param {(number | null)[]} statuses
 */
export const readable = (asked, statuses) => asked.filter((s, k) => statuses[k] === 200).map((s) => s.id);

// Whether a study listed in the switcher is offered to a visitor: one with no root to read, a released one, and, signed
// in, one whose root they can read (ids: the studies members() gave). To manage (manages), only one with a root, where its
// settings file is kept.
/**
 * @param {Pick<ListedStudy, "id" | "root" | "stage">} study
 * @param {{ signedIn: boolean, ids: string[] | null, manages?: boolean }} who
 */
export const offers = (study, { signedIn, ids, manages = false }) => (!manages || !!study.root)
  && (!study.root || released(study.stage) || (signedIn && !!ids?.includes(study.id)));
