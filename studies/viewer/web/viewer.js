// The Image Viewer's page: the shell loads, shows and pans the image; the viewer brings its own image browser, the study
// having no root of its own to index (req/viewer/image-browser).
import * as imageBrowser from "./image-browser/browser.js";
/** @import { StudyHooks, StudyParts } from "../../../web/study/study_contract.js" */

/** @satisfies {StudyParts} */
export const parts = { "image-browser": imageBrowser };
// it keeps no view state of its own (req/shell/study/watched)
export const viewState = {};
/** @returns {StudyHooks} */
export function mount() {
  return {};
}
