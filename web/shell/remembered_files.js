// The ids of a study's files this device keeps for the signed-in account, with its sign-in (req/shell/study/remembered-reads):
// its settings file's and its index file's under the study's root, and the common model last loaded of each of a few images.
// A later visit reads them by those ids at once, beside the root's listing. The reads that follow ask for a file by the id
// the listing, the settings file or the model's lookup names, and the storage layer answers one asked for already from that
// read: a file read by a kept id is used only where it is the one they name, so nothing read on a guess is ever drawn.
"use strict";
/** @import { StoreUser } from "./account.js" */

/**
 * by: the account's key (account.js); root: the study's root they are under
 * @typedef {{ by: string, root: string, settings: string | null, index: string | null, models: Record<string, string> }} KeptFiles
 */

// how many images' models a study keeps, the last loaded
const MODELS = 20;
/** @param {string} study */
const nameOf = (study) => "files:" + study;

// the ids kept for the study under root, null where none are, or they are another account's or another root's
/** @param {StoreUser} signIn @param {string} study @param {string} root @returns {KeptFiles | null} */
function keptFor(signIn, study, root) {
  const k = /** @type {KeptFiles | null} */ (signIn.learned(nameOf(study)));
  return k && signIn.whose() && k.by === signIn.whose() && k.root === root ? k : null;
}
// whether this account opened the study under root before on this device, its ids kept
/** @param {StoreUser} signIn @param {string} study @param {string} root */
export const keepsFiles = (signIn, study, root) => !!keptFor(signIn, study, root);
/** @param {StoreUser} signIn @param {string} study @param {KeptFiles} now */
function keep(signIn, study, now) {
  if (JSON.stringify(signIn.learned(nameOf(study))) !== JSON.stringify(now)) signIn.learn(nameOf(study), now);
}

// the ids the study's settings were read from: s the settings read, {root, file, indexFile}
/** @param {StoreUser} signIn @param {string} study @param {{ root: string, file: string | null, indexFile: string | null }} s */
export function keepFiles(signIn, study, s) {
  const by = signIn.whose();
  if (!by) return;
  keep(signIn, study, { by, root: s.root, settings: s.file, index: s.indexFile, models: keptFor(signIn, study, s.root)?.models ?? {} });
}

// the id of the common model loaded for the image of SHA-256 sha
/** @param {StoreUser} signIn @param {string} study @param {string} sha @param {string} id */
export function keepModel(signIn, study, sha, id) {
  const was = /** @type {KeptFiles | null} */ (signIn.learned(nameOf(study)));
  if (!was || !signIn.whose() || was.by !== signIn.whose()) return;
  const models = Object.entries(was.models).filter(([s]) => s !== sha).slice(-(MODELS - 1));
  keep(signIn, study, { ...was, models: Object.fromEntries([...models, [sha, id]]) });
}

// The files read by the ids kept for the study under root, each with read(id), a failure no more than a guess that missed:
// its settings and index files, and with model, the start of the SHA-256 of an image whose model the address asks for, that
// model
/** @param {{ signIn: StoreUser, study: string, root: string, model?: string | null, read: (id: string) => Promise<unknown> }} asked @returns {Promise<void>} */
export async function readKept({ signIn, study, root, model = null, read }) {
  const k = keptFor(signIn, study, root);
  if (!k) return;
  const modelId = model ? Object.entries(k.models).find(([sha]) => sha.startsWith(model))?.[1] : null;
  await Promise.all([k.settings, k.index, modelId].filter((id) => !!id).map((id) => read(/** @type {string} */ (id)).catch(() => null)));
}
