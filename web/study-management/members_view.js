// As members see it (req/setup/images-models/as-members): the study page's own Open Image dialog, opened over Study Setup, listing what
// a member is shown and opening nothing. It gives the dialog what it takes of the study page: the study's place in the store with its
// hidden tags answered as a member's are, the images and thumbnails kept on this device, when this person last opened each image,
// and the study's models' marks. No study whose images Setup lists brings an image browser of its own.
"use strict";
import { studyPlace } from "../storage/study_root.js";
import { RECENT } from "../base/follows.js";
import { agoWords, sizeText } from "../base/text.js";
import { agoTag } from "../base/age_tag.js";
import { imageDialog, standingOf } from "../shell/image_dialog.js";
import { imageKeeping } from "../shell/image_keeping.js";
import { truthReader } from "../shell/truth_reader.js";
/** @import { Query } from "../shell/page.js" */
/** @import { StudyStore } from "../storage/study_store.js" */
/** @import { StudyManifest } from "../study/study_contract.js" */
/** @import { DialogShell } from "../shell/image_dialog.js" */

/**
 * @param {{
 *   $: Query,
 *   remote: StudyStore,
 *   readJSON: DialogShell["readJSON"],
 *   writeJSON: DialogShell["writeJSON"],
 *   storeUser: DialogShell["storeUser"],
 *   manifest: () => StudyManifest | null,
 *   offline: () => boolean,
 * }} setup
 */
export function membersView({ $, remote, readJSON, writeJSON, storeUser, manifest, offline }) {
  const place = studyPlace(remote, manifest);
  const keeping = imageKeeping({ st: { W: 0, H: 0, pictured: null }, diskBar: () => {}, view: null, get manifest() { return manifest(); } });
  // what opens an image, which a dialog that opens nothing never calls
  const opensNothing = () => { throw new Error("As members see it opens no image"); };
  const dialog = imageDialog({ $, remote, readJSON, writeJSON, storeUser, place, sizeText, agoTag, agoWords, RECENT,
    idOf: keeping.idOf, thumbUrl: keeping.thumbUrl, keptIds: keeping.keptIds, turning: keeping.turning,
    recentHere: (list) => list.filter((r) => r.study === manifest()?.id),
    truth: truthReader(place),
    // Setup keeps no record of the models the study page saved from this device
    standing: (map, marks, id, sha) => standingOf(map, marks, id, sha, new Set()),
    peek: opensNothing, remember: opensNothing, picture: opensNothing, tip: opensNothing, openBytes: opensNothing, busy: opensNothing,
    showImage: opensNothing, page: { get: opensNothing }, view: null, opens: false,
    // the thumbnails' progress, which the study page says in its status bar, Setup's says nothing of
    say: () => {}, loading: "",
    offlineCopy: { offline },
    get manifest() { return /** @type {StudyManifest} */ (manifest()); },
    get base() { return `../studies/${manifest()?.code}/`; },
    study: null, studyIn: Promise.resolve() });
  dialog.remoteDialog();
  return {
    open: () => dialog.openRemote(),
    // the study leaving: what the dialog listed goes with it
    left: () => dialog.remoteLeft(),
  };
}
