// What a page says of a study it found and could not open, its root holding none this site can run or its store not giving it, in
// the words it has for a study not open here.
// UNDECIDED, missingbulb/RaunTruth#1925: the words of each are the owner's to give; these stand in until then.
"use strict";
/** @import { Opened } from "./study_at.js" */
/** @import { Ok } from "../storage/outcomes.js" */

/** @param {Exclude<Opened, Ok<unknown>>} why */
export function notOpened(why) {
  console.warn("the study was not opened:", why.kind === "unrunnable" ? why.why : why.error);
  return "That study is not open right now.";
}
