// Reading what a study's models say of its images, for whatever lists them (req/shell/extractions/marks-shown).
"use strict";
import { analysisName } from "../models/truth_folders.js";
/** @import { studyPlace } from "../storage/study_root.js" */

// what the study's models are read through, from its place in the store: by analysis name, the images the study index says were
// requested for ground truth (req/shell/extractions/marks-shown); and the study file's marks, {<image's SHA-256>: {locked}}, as read
// in the minute
/** @param {Pick<ReturnType<typeof studyPlace>, "index" | "settings">} place */
export function truthReader(place) {
  return {
    async status() {
      const index = await place.index().catch(() => null), out = /** @type {Map<string, {needed: true}>} */ (new Map());
      for (const im of index?.images ?? []) if (im.requested && im.sha) out.set(analysisName(im.name, im.sha), { needed: true });
      return out;
    },
    async marks() { return (await place.settings().catch(() => null))?.marks || {}; },
  };
}
