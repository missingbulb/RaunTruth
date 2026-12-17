// The name rules of a study's data folders, pure functions of names (req/shell/data/hidden-files, req/shell/extractions/model,
// req/shell/extractions/unique-names, req/shell/data/areas-file): which files the page keeps beside the images, what an image's
// model and areas file are called, and which image names share them.
"use strict";

const MODEL_SUFFIX = "_model.json";
const AREAS_SUFFIX = "_areas.json";
const KEPT = /^rauntruth-/i;

export const stemOf = (/** @type {string} */ name) => name.replace(/\.[^.]*$/, "");

// whether a file is one the page keeps beside the images, never an image itself: named RaunTruth-… in any letter case, or ending
// _model.json or _areas.json
export const kept = (/** @type {string} */ name) => KEPT.test(name) || name.endsWith(MODEL_SUFFIX) || name.endsWith(AREAS_SUFFIX);

// the name of an image's model, beside it in its folder
export const modelName = (/** @type {string} */ imageName) => stemOf(imageName) + MODEL_SUFFIX;

// the name of an image's areas file, beside it in its folder
export const areasName = (/** @type {string} */ imageName) => stemOf(imageName) + AREAS_SUFFIX;

// the names, among those of one folder's images, that another shares once the extension is dropped (letter case kept), each as given
/**
 * @param {string[]} names
 * @returns {string[]}
 */
export function repeated(names) {
  const images = names.filter((n) => !kept(n)), count = new Map();
  for (const n of images) count.set(stemOf(n), (count.get(stemOf(n)) ?? 0) + 1);
  return images.filter((n) => count.get(stemOf(n)) > 1);
}
