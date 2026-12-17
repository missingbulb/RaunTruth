// Which files a study opens: those whose extension its files.accept names (".tif,.tiff,.png"), whatever their case.
"use strict";

/**
 * @param {string} accept
 * @returns {(name: string) => boolean}
 */
export function accepts(accept) {
  const opens = new Set(accept.split(",").map((e) => e.trim().toLowerCase()));
  return (name) => opens.has((name.match(/\.[^.]+$/) || [""])[0].toLowerCase());
}

// whether a file is a TIFF by its name
export const isTiff = (/** @type {string} */ name) => /\.tiff?$/i.test(name);
// whether an image is one the remote store cannot picture, which the page previews itself: a TIFF, a cellSens .vsi
export const previewedHere = (/** @type {string} */ name) => isTiff(name) || /\.vsi$/i.test(name);
export { kept as keptByPage } from "./image_names.js";
